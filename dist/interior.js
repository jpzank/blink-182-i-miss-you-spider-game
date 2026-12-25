import * as T from './vendor/three.module.js';
import {CELL,SITTERS,random,portraitAtlas,nightTrees,cobwebs,webPoint,sootBricks,marble,charcoal,giltOrnament,lostPrints,printRegion} from './paintings.js?v=19';
// The living parts of the hall: flames, fireplace, window, dust, portraits,
// mirror, cobwebs, silk knots and the small lost things on the floor. No real
// lights are added here: glows are drawn by shaders that brighten what is
// already on screen, so they cost one draw call each instead of a light.
const V=(x,y,z)=>new T.Vector3(x,y,z),TAU=Math.PI*2;
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));

/* ---------- pure logic (runs in Node) ---------- */
// Multipliers for the two real point lights. Slow sines only: nothing here
// flashes, and reduced motion keeps barely a breath of it.
export function flickerAt(time,reduced=false,out={chandelier:1,fire:1}){
 const k=reduced?.22:1,s=Math.sin;
 out.chandelier=1+k*(.020*s(time*2.1)+.015*s(time*5.3+1.7)+.010*s(time*8.7+4.1));
 out.fire=1+k*(.055*s(time*3.1+.4)+.045*s(time*6.9+2.2)*s(time*1.1)+.035*s(time*10.3+5)*s(time*.7+1));
 return out;
}
// Moonlight enters by the window and runs along `ray`. Each shaft is the box
// spanned by `across` (z), `up` (y) and the ray, and ends on the surface `floor`.
export const MOONLIGHT={ray:[-1,-.62,.12],shafts:[
 {from:[11.4,6.35,3.85],across:3.3,up:2.05,reach:13.9,floor:0},
 {from:[11.4,4.05,3.85],across:3.3,up:1.85,reach:3.2,floor:4}
]};
// Where a point of the window lands on the shaft's floor.
export function moonLanding({from,across,up,floor},u,v,ray=MOONLIGHT.ray){const y=from[1]+up*v,d=(floor-y)/ray[1];return [from[0]+ray[0]*d,floor,from[2]+across*u+ray[2]*d];}
// Lost things, sized for a real spider: a coin is as wide as its body. `half` is
// the box a crawler should bump into, `tilt`/`turn` its pose.
export const LOST=[
 {id:'spool',pos:[-2.75,.27,6.15],turn:.3,half:[.2,.27,.2]},
 {id:'card',pos:[-2.62,.4,6.62],turn:-.18,tilt:-.52,half:[.36,.5,.02]},
 {id:'match',pos:[.75,.024,7.15],turn:1.05,half:[.02,.02,.33]},
 {id:'coin',pos:[1.0,.158,6.86],turn:-.5,tilt:-.2,half:[.165,.165,.018]},
 {id:'button',pos:[-5.9,.02,8.1],turn:.4,half:[.125,.02,.125]},
 {id:'ticket',pos:[-6.75,.03,9.05],turn:.35,half:[.4,.04,.19]},
 {id:'pick',pos:[1.75,.1,-2.95],turn:-.35,tilt:-1.12,half:[.2,.2,.015]},
 {id:'coin',pos:[2.35,.016,-9.6],turn:2,tilt:-Math.PI/2,half:[.165,.165,.018]},
 {id:'cardback',pos:[2.6,6.03,-9.75],turn:.8,half:[.36,.03,.5]}
];
const pose=({turn=0,tilt=0})=>new T.Quaternion().setFromEuler(new T.Euler(tilt,turn,0,'YXZ'));
export function lostColliders(){return LOST.map(l=>({type:'box',c:l.pos,h:l.half,yaw:l.turn||0,pitch:l.tilt||0,surface:'stone'}));}

/* ---------- shared shader state ---------- */
const shared=()=>({time:{value:0},calm:{value:1},chandelierLight:{value:1},fireLight:{value:1},gust:{value:V(0,0,0)},watched:{value:V(-1,1,9)},pixels:{value:720},noiseMap:{value:noiseTexture()},shaft:{value:MOONLIGHT.shafts.map(s=>shaftMatrix(s).invert())}});
function shaftMatrix({from,across,up,reach}){const r=MOONLIGHT.ray;return new T.Matrix4().set(0,0,r[0]*reach,from[0], 0,up,r[1]*reach,from[1], across,0,r[2]*reach,from[2], 0,0,0,1);}
// Four octaves of wrapping value noise; r, g and b are independent fields.
function noiseTexture(){
 const n=128,data=new Uint8Array(n*n*4);
 for(let ch=0;ch<3;ch++){const sum=new Float32Array(n*n);
  for(const [cells,amp] of [[8,.5],[16,.27],[32,.15],[64,.08]]){const rnd=random(cells*7+ch*131),g=Array.from({length:cells*cells},rnd),s=n/cells,e=f=>f*f*(3-2*f);
   for(let y=0;y<n;y++)for(let x=0;x<n;x++){const i=x/s|0,j=y/s|0,u=e(x/s-i),v=e(y/s-j),a=(p,q)=>g[(q%cells)*cells+p%cells];sum[y*n+x]+=amp*((a(i,j)*(1-u)+a(i+1,j)*u)*(1-v)+(a(i,j+1)*(1-u)+a(i+1,j+1)*u)*v);}}
  for(let i=0;i<n*n;i++)data[i*4+ch]=clamp((sum[i]-.5)*1.9+.5)*255;}
 for(let i=0;i<n*n;i++)data[i*4+3]=255;
 const t=new T.DataTexture(data,n,n);t.wrapS=t.wrapT=T.RepeatWrapping;t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;t.generateMipmaps=true;t.needsUpdate=true;return t;
}
const COMMON=`
uniform float time,calm,chandelierLight,fireLight,pixels;uniform vec3 gust,watched;uniform sampler2D noiseMap;uniform mat4 shaft[2];
float hash(float n){return fract(sin(n*91.345)*47453.545);}
// Scene fog, applied by hand because these materials do not use three's lights.
float haze(float d){return exp(-.000324*d*d);}
float sq(float v){return v*v;} // pow() of a negative base is undefined
// Rough light reaching a point from the chandelier, the hearth and the night.
vec3 lampAt(vec3 p){
 vec3 a=p-vec3(0.,7.9,0.),b=p-vec3(10.6,.8,-.6);
 return vec3(1.,.70,.40)*chandelierLight*9./(3.+dot(a,a))+vec3(1.,.42,.14)*fireLight*3.4/(1.2+dot(b,b))+(p.z<-12.?vec3(.16,.30,.33):vec3(.035,.045,.05));
}
// Cross-section of a moon shaft at window coordinates uv: soft edges, the
// mullion's shadow, and branches moving outside.
uniform sampler2D trees;
float moonMask(vec2 uv,float blur){
 vec2 e=smoothstep(vec2(0.),vec2(.05+blur*.12),uv)*smoothstep(vec2(0.),vec2(.05+blur*.12),1.-uv);
 float bar=1.-.85*exp(-sq((uv.x-.5)*mix(46.,16.,blur)));
 float twig=textureLod(trees,vec2(.18+uv.x*.42+.006*sin(time*.6+uv.y*5.),.45+uv.y*.4),2.+blur*3.).r;
 return e.x*e.y*bar*(1.-.75*twig);
}
float moonAt(vec3 p){float m=0.;for(int i=0;i<2;i++){vec3 q=(shaft[i]*vec4(p,1.)).xyz;if(q.z>0.&&q.z<1.&&q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.)m+=moonMask(q.xy,.6);}return m;}
`;
const END='\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}';
function shaderMaterial(uniforms,vertexShader,fragmentShader,options={}){
 return new T.ShaderMaterial({uniforms,vertexShader:COMMON+vertexShader,fragmentShader:COMMON+fragmentShader+(options.blendDstAlpha===T.OneFactor&&options.blendSrcAlpha===T.OneFactor?SHINE:'')+END,...options});
}
// Light is added as it is, and only what really shines raises the alpha that render.js
// reads as "this glows"; otherwise the dark corners of a quad would bloom as well.
const GLOW={transparent:true,depthWrite:false,blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneFactor,blendSrcAlpha:T.OneFactor,blendDstAlpha:T.OneFactor};
const SHINE='\ngl_FragColor.a=clamp(max(gl_FragColor.r,max(gl_FragColor.g,gl_FragColor.b))*8.,0.,1.);';
// Result = screen * (1 + source): a pool of light that keeps the grain of
// whatever surface lies under it.
const BRIGHTEN={transparent:true,depthWrite:false,blending:T.CustomBlending,blendSrc:T.DstColorFactor,blendDst:T.OneFactor,blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-4};
function canvasTexture(source,{srgb=true,repeat=0,anisotropy=4}={}){const t=new T.CanvasTexture(source);if(srgb)t.colorSpace=T.SRGBColorSpace;if(repeat){t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(repeat,repeat);}t.anisotropy=anisotropy;return t;}
// Effects that move in the shader must stay out of the SSAO normal pass, which
// would draw them unanimated, and out of the shadow map.
function effect(mesh,order=0){mesh.frustumCulled=false;mesh.userData.noSSAO=true;mesh.userData.noCast=true;mesh.renderOrder=order;return mesh;}
// Merges geometries that share the attributes of the first one. (three's own
// helper needs the browser's import map, and this module must load in Node.)
function fuse(list){
 const out=new T.BufferGeometry(),counts=list.map(g=>g.attributes.position.count),total=counts.reduce((a,b)=>a+b,0),index=[];
 for(const [name,{itemSize}] of Object.entries(list[0].attributes)){const all=new Float32Array(total*itemSize);let at=0;for(const g of list){all.set(g.attributes[name].array,at);at+=g.attributes[name].array.length;}out.setAttribute(name,new T.BufferAttribute(all,itemSize));}
 let base=0;list.forEach((g,i)=>{if(g.index)for(const k of g.index.array)index.push(base+k);else for(let k=0;k<counts[i];k++)index.push(base+k);base+=counts[i];});
 out.setIndex(index);return out;
}
function attribute(geo,name,size,values){const n=geo.attributes.position.count,a=new Float32Array(n*size);for(let i=0;i<n;i++)a.set(values,i*size);geo.setAttribute(name,new T.BufferAttribute(a,size));return geo;}
function placed(geo,x,y,z,rx=0,ry=0,rz=0,s=1){return geo.applyMatrix4(new T.Matrix4().compose(V(x,y,z),new T.Quaternion().setFromEuler(new T.Euler(rx,ry,rz,'YXZ')),typeof s==='number'?V(s,s,s):V(...s)));}
function tube(points,r,segments,sides,closed=false){return new T.TubeGeometry(new T.CatmullRomCurve3(points,closed),segments,r,sides,closed);}
function instancedQuads(count,x0,x1,y0,y1){const g=new T.InstancedBufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute([x0,y0,0,x1,y0,0,x1,y1,0,x0,y1,0],3));g.setIndex([0,1,2,0,2,3]);g.instanceCount=count;return g;}
// Upright billboard: turns to the camera about the vertical, and tips over only
// when seen from straight above or below, where it shortens like a real flame.
const BILLBOARD=`
vec4 upright(vec3 base,vec2 size,vec2 lean){
 vec4 c=viewMatrix*vec4(base,1.);vec3 up=normalize((viewMatrix*vec4(lean.x,1.,lean.y,0.)).xyz),to=normalize(-c.xyz);
 float side=length(cross(up,to));vec3 right=normalize(cross(up,to)+vec3(1e-4,0.,0.)),rise=normalize(mix(cross(to,right),up,smoothstep(.05,.5,side)));
 c.xyz+=right*size.x+rise*size.y*mix(.45,1.,smoothstep(0.,.7,side));return c;
}`;

/* ---------- candles ---------- */
// One melted candle, unit height: runs of wax, a dished top and a spent wick.
function candleGeometry(){
 const N=12,rows=[[0,1.9],[.02,1.55],[.07,1.12],[.24,1.03],[.45,1],[.62,1],[.86,1.01],[.97,1.05],[1,.98],[.985,.72],[.955,.3]],drips=[[.4,.55],[1.9,.3],[3.3,.7],[4.7,.12],[5.6,.62]],pos=[],col=[],idx=[];
 rows.forEach(([y,k],j)=>{for(let i=0;i<N;i++){const a=i/N*TAU;let r=.075*(j<2?1+(k-1)*(.6+.4*Math.sin(a*3+1)):k),yy=y;
  if(j>1&&j<9)for(const [at,end] of drips){const d=Math.atan2(Math.sin(a-at),Math.cos(a-at)),w=Math.exp(-((d/.24)**2));r+=w*(y>=end?.013:0)+w*.016*Math.exp(-(((y-end)/.09)**2));}
  if(j>6&&j<9)yy+=.014*Math.sin(a*2+.6);pos.push(Math.cos(a)*r,yy,Math.sin(a)*r);col.push(1,1,1);}});
 for(let j=0;j<rows.length-1;j++)for(let i=0;i<N;i++){const a=j*N+i,b=j*N+(i+1)%N;idx.push(a,a+N,b,b,a+N,b+N);}
 const top=(rows.length-1)*N;for(let i=1;i<N-1;i++)idx.push(top,top+i+1,top+i);
 const w=pos.length/3;for(let j=0;j<2;j++)for(let i=0;i<3;i++){const a=i*TAU/3;pos.push(Math.cos(a)*.006+j*.004,.94+j*.12,Math.sin(a)*.006);col.push(.03,.025,.02);}for(let i=0;i<3;i++){const b=(i+1)%3;idx.push(w+i,w+3+i,w+b,w+b,w+3+i,w+3+b);}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('color',new T.Float32BufferAttribute(col,3));g.setIndex(idx);g.computeVertexNormals();return g;
}
const FLICKER=`
// Each flame wanders on its own clock and now and then ducks.
float flame(float seed){float t=time*(.8+.4*hash(seed))+seed*17.;
 float n=sin(t*2.3)+.6*sin(t*5.1+1.)+.35*sin(t*9.2+4.);return 1.+calm*(.055*n-.16*smoothstep(.93,1.,sin(t*.61+seed)));}`;
function buildCandles(scene,U,candles){
 const wax=new T.MeshStandardMaterial({color:'#d9c9a4',roughness:.48,vertexColors:true}),mesh=new T.InstancedMesh(candleGeometry(),wax,candles.length),m=new T.Matrix4(),q=new T.Quaternion();
 candles.forEach((c,i)=>mesh.setMatrixAt(i,m.compose(V(c.x,c.y,c.z),q.setFromAxisAngle(V(0,1,0),i*2.4),V(1,c.h,1))));
 // Light soaks into the top few centimetres of wax.
 wax.onBeforeCompile=s=>{Object.assign(s.uniforms,U);
  s.vertexShader=s.vertexShader.replace('#include <common>',`#include <common>\n${COMMON}${FLICKER}\nvarying vec2 vWax;`).replace('#include <begin_vertex>',`#include <begin_vertex>
   vWax=vec2((1.-position.y)*length(instanceMatrix[1].xyz),flame(instanceMatrix[3].x*3.+instanceMatrix[3].z));`);
  s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec2 vWax;').replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
   totalEmissiveRadiance+=vColor.rgb*vWax.y*(vec3(1.,.40,.11)*.95*exp(-max(vWax.x,0.)*11.)+vec3(1.,.72,.38)*.9*exp(-max(vWax.x,0.)*42.));`);};
 mesh.userData.noCast=true;mesh.name='Candles';scene.add(mesh);
 const geo=instancedQuads(candles.length,-1.7,1.7,-1.25,2.2);geo.setAttribute('spot',new T.InstancedBufferAttribute(new Float32Array(candles.flatMap(c=>[c.x+.004,c.y+c.h*1.045,c.z,c.x*3+c.z])),4));
 scene.add(effect(new T.Mesh(geo,shaderMaterial(U,`${BILLBOARD}${FLICKER}
 attribute vec4 spot;varying vec2 q;varying float power,bend,mist;
 void main(){q=position.xy;power=flame(spot.w);vec3 rush=cameraPosition-spot.xyz;
  // Air dragged along by the spider pulls nearby flames after it.
  float near=smoothstep(1.7,.2,length(rush));vec2 lean=gust.xz*near*.16+vec2(sin(time*1.3+spot.w),cos(time*1.1+spot.w*2.))*.035*calm;
  vec4 mv=upright(spot.xyz,q*.26*vec2(1.,mix(1.,power,.8)),lean);bend=sin(time*3.1+spot.w*5.)*.05*calm;mist=haze(length(mv.xyz));gl_Position=projectionMatrix*mv;}`,`
 varying vec2 q;varying float power,bend,mist;
 void main(){float h=q.y,x=q.x-bend*h*h;
  float k=clamp((h+.06)/1.06,0.,1.),w=.40*sqrt(k)*pow(1.-k,.78)+1e-4,d=abs(x)/w,body=step(-.06,h)*step(h,1.)*smoothstep(1.,.62,d);
  float core=smoothstep(.95,.1,d)*smoothstep(.12,.42,h)*smoothstep(1.02,.55,h);
  vec3 c=body*mix(vec3(1.5,.42,.06),vec3(2.6,1.35,.42),smoothstep(.1,.5,h))+core*vec3(3.2,2.5,1.35);
  c*=1.-.72*exp(-sq((h-.07)/.13)-sq(x/.055));               // dark zone hugging the wick
  c=mix(c,vec3(.05,.17,1.05)*body,.8*smoothstep(.24,-.02,h));        // blue where the air feeds it
  c+=vec3(2.2,.5,.1)*exp(-(sq((h-.02)*14.)+sq(x*26.)));      // glowing wick tip
  float r=length(vec2(q.x,(h-.45)*.85));c+=vec3(1.,.50,.17)*(.20*exp(-r*2.9)+.10*exp(-r*r*2.4))*smoothstep(1.62,.9,r);
  gl_FragColor=vec4(c*power*mist,1.);`,GLOW)),5));
}

/* ---------- fireplace ---------- */
const HEARTH=V(11.15,.62,-.6);
// Lets a normal PBR surface be lit by the hearth (and glow along its cracks).
function kindle(material,U,gain,cracks=0){
 material.onBeforeCompile=s=>{Object.assign(s.uniforms,U);
  s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vHere;').replace('#include <project_vertex>','#include <project_vertex>\nvHere=(modelMatrix*vec4(transformed,1.)).xyz;');
  s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>\n${COMMON}\nvarying vec3 vHere;`).replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
   {float reach=distance(vHere,vec3(${HEARTH.x},.7,clamp(vHere.z,-1.5,.3)));float lick=texture2D(noiseMap,vec2(vHere.z*.16+time*.05,vHere.y*.16-time*.22)).r;
   totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.36,.09)*fireLight*${gain.toFixed(2)}*(.45+1.1*lick)/(.1+reach*reach)*(.25+.95*max(0.,dot(normal,normalize((viewMatrix*vec4(vec3(11.15,1.05,clamp(vHere.z,-1.4,.2))-vHere,0.)).xyz))));
   ${cracks?`float crack=texture2D(map,vMapUv).a,breath=texture2D(noiseMap,vHere.zx*.35+vec2(time*.021,-time*.013)).g;
   float low=smoothstep(.72,.12,vHere.y),heat=smoothstep(.46,.86,texture2D(noiseMap,vHere.zx*vec2(.23,.31)+vHere.y*.4).r*.7+breath*.45-.12+low*.12);
   totalEmissiveRadiance+=(vec3(1.,.17,.018)*crack*crack+vec3(1.,.50,.12)*pow(crack,6.)*heat)*heat*(.22+low)*${cracks.toFixed(2)}*fireLight+vec3(.9,.10,.01)*heat*heat*low*low*.35;`:''}}`);};
 material.customProgramCacheKey=()=>`kindle${gain}/${cracks}`;return material;
}
function logGeometry(length,r,seed){
 const g=new T.CylinderGeometry(r,r*.93,length,11,7),p=g.attributes.position,rnd=random(seed),k=[rnd()*6,rnd()*6,rnd()*6];
 for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i),a=Math.atan2(z,x),s=1+.1*Math.sin(a*3+k[0]+y*2)+.07*Math.sin(a*5+y*7+k[1]);p.setXYZ(i,x*s+.05*Math.sin(y*2.2+k[2]),y,z*s+.03*Math.cos(y*3+k[0]));}
 g.computeVertexNormals();return g;
}
function buildFireplace(scene,U,{architecture,wood,black,gold,wall}){
 const stone=kindle(new T.MeshStandardMaterial({color:'#b8b4a4',map:canvasTexture(marble(),{repeat:.42}),roughness:.38}),U,.035);
 const brick=kindle(new T.MeshStandardMaterial({color:'#c0a896',map:canvasTexture(sootBricks(),{repeat:.55}),roughness:.95}),U,.95);
 const charMap=new T.DataTexture(charcoal(),256,256);charMap.colorSpace=T.SRGBColorSpace;charMap.wrapS=charMap.wrapT=T.RepeatWrapping;charMap.magFilter=T.LinearFilter;charMap.minFilter=T.LinearMipmapLinearFilter;charMap.generateMipmaps=true;charMap.needsUpdate=true;
 const char=kindle(new T.MeshStandardMaterial({color:'#ffffff',map:charMap,roughness:.97}),U,.16,2.6);
 const add=(geo,mat,x,y,z,rx=0,ry=0,rz=0)=>{const o=new T.Mesh(geo,mat);o.position.set(x,y,z);o.rotation.set(rx,ry,rz,'YXZ');architecture.add(o);return o;};
 const box=(x,y,z,w,h,d,mat)=>add(new T.BoxGeometry(w,h,d),mat,x,y,z);
 // Marble surround with an arched mouth; the chamber behind is wider than it.
 const face=new T.Shape();face.moveTo(-2.4,0);face.lineTo(2.4,0);face.lineTo(2.4,3.03);face.lineTo(-2.4,3.03);face.closePath();
 const mouth=new T.Path();mouth.moveTo(-1.45,.1);mouth.lineTo(-1.45,1.5);mouth.bezierCurveTo(-1.4,2.0,-.7,2.22,0,2.24);mouth.bezierCurveTo(.7,2.22,1.4,2.0,1.45,1.5);mouth.lineTo(1.45,.1);mouth.closePath();face.holes.push(mouth);
 add(new T.ExtrudeGeometry(face,{depth:.4,bevelEnabled:true,bevelSize:.035,bevelThickness:.03,bevelSegments:2,curveSegments:14}),stone,10.88,0,-.6,0,-Math.PI/2);
 const rim=mouth.getPoints(12).map(p=>V(p.x,p.y,0));for(const [r,out] of [[.05,1.05],[.022,1.115]])add(tube(rim.map(p=>V(p.x*out,p.y>.2?p.y*out:.1,0)),r,36,5),stone,10.45,0,-.6,0,-Math.PI/2);
 for(const s of [-1,1]){box(11.36,1.515,-.6+s*2.2,.95,3.03,.44,stone);
  const z=-.6+s*2.02;box(10.4,.2,z,.24,.4,.62,stone);box(10.43,1.42,z,.12,2.1,.44,stone);box(10.38,2.56,z,.26,.16,.6,stone);
  for(let i=-1;i<2;i++)add(new T.CylinderGeometry(.045,.045,1.85,6),stone,10.37,1.42,z+i*.13);
  // Scrolled corbels carry the mantel.
  const curl=[];for(let i=0;i<22;i++){const a=i/21*Math.PI*3.2,r=.16*(1-i/27);curl.push(V(-Math.cos(a)*r,Math.sin(a)*r,0));}
  for(const o of [-.12,.12])add(tube(curl,.034,26,4),stone,10.28,2.82,z+o);add(new T.CylinderGeometry(.13,.13,.24,12),stone,10.28,2.82,z,Math.PI/2);}
 add(new T.CylinderGeometry(.16,.24,.55,6),stone,10.44,2.5,-.6);add(new T.SphereGeometry(.11,12,8),stone,10.32,2.52,-.6);
 for(const s of [-1,1])for(let i=0;i<4;i++){const leaf=add(new T.SphereGeometry(.12,8,6),stone,10.42,2.62+Math.sin(i*.9)*.05,-.6+s*(.32+i*.24));leaf.scale.set(.35,.55,1.25);leaf.rotation.x=s*(.35-i*.1);}
 box(10.02,.05,-.6,1.95,.1,4.5,stone);box(10.8,3.2,-.6,2,.35,5.3,wood);box(10.82,3.0,-.6,1.75,.1,5,wood);box(11.6,5.5,-.6,.5,4.3,3.4,wall);
 // Firebox: splayed, sooty, leaning into the flue.
 const ring=[[10.86,.1,-2.22],[10.86,.1,1.02],[11.57,.1,.5],[11.57,.1,-1.68]],lid=[[10.86,2.62,-2.22],[10.86,2.62,1.02],[11.36,2.62,.42],[11.36,2.62,-1.6]],quads=[[ring[0],ring[1],ring[2],ring[3]],[ring[3],ring[2],lid[2],lid[3]],[ring[2],ring[1],lid[1],lid[2]],[ring[0],ring[3],lid[3],lid[0]],[lid[3],lid[2],lid[1],lid[0]]];
 const fp=[],fu=[],fi=[];quads.forEach((q,i)=>{q.forEach(p=>{fp.push(...p);fu.push(...(i===0||i===4?[p[2],p[0]]:i===1?[p[2],p[1]]:[p[0],p[1]]));});fi.push(i*4,i*4+1,i*4+2,i*4,i*4+2,i*4+3);});
 const chamber=new T.BufferGeometry();chamber.setAttribute('position',new T.Float32BufferAttribute(fp,3));chamber.setAttribute('uv',new T.Float32BufferAttribute(fu,2));chamber.setIndex(fi);chamber.computeVertexNormals();brick.side=T.DoubleSide;add(chamber,brick,0,0,0);
 // Grate, andirons, ember bed and logs.
 for(let i=0;i<8;i++)box(11.12,.36,-1.55+i*.27,.78,.035,.04,black);for(const x of [10.78,11.46])box(x,.33,-.6,.04,.04,2.1,black);
 for(const s of [-1,1]){const z=-.6+s*1.08;add(new T.CylinderGeometry(.035,.05,.75,8),black,10.72,.47,z);add(new T.SphereGeometry(.085,12,8),gold,10.72,.92,z);add(new T.TorusGeometry(.05,.016,5,12),black,10.72,.82,z,Math.PI/2);box(11.1,.24,z,.75,.045,.05,black);add(tube([V(0,.05,0),V(-.1,.0,0),V(-.14,-.1,0),V(-.08,-.14,0)],.025,10,5),black,10.7,.24,z);}
 const bed=new T.PlaneGeometry(.8,2.3,6,14),bp=bed.attributes.position,rnd=random(5);for(let i=0;i<bp.count;i++){const e=Math.min(1,(1.15-Math.abs(bp.getY(i)))*3,(.4-Math.abs(bp.getX(i)))*6);bp.setZ(i,e*(.05+rnd()*.12));}bed.computeVertexNormals();add(bed,char,11.12,.105,-.6,-Math.PI/2);
 for(const [len,r,x,y,z,rx,ry,rz,seed] of [[2.05,.15,10.96,.52,-.62,Math.PI/2,.04,0,3],[1.8,.15,11.28,.54,-.55,Math.PI/2,-.07,0,4],[1.75,.13,11.14,.77,-.72,Math.PI/2,.16,.06,8],[1.15,.1,11.05,.92,.02,1.05,-.5,.2,11],[.9,.085,11.25,.95,-1.12,2.1,.35,0,12]])add(logGeometry(len,r,seed),char,x,y,z,rx,ry,rz);
 // Flame sheets at different depths; noise tears each one into tongues.
 const sheets=[[11.3,.5,-1.15,.62,1.15],[11.33,.5,-.55,.8,1.55],[11.3,.5,.05,.6,1.2],[11.12,.55,-.85,.62,1.3],[11.1,.55,-.25,.66,1.25],[10.96,.45,-1.3,.4,.62],[10.94,.45,-.6,.55,.8],[10.96,.45,.15,.4,.6]];
 const geo=instancedQuads(sheets.length,-1,1,0,1);geo.setAttribute('spot',new T.InstancedBufferAttribute(new Float32Array(sheets.flatMap(([x,y,z],i)=>[x,y,z,i*.37+.13])),4));geo.setAttribute('span',new T.InstancedBufferAttribute(new Float32Array(sheets.flatMap(s=>[s[3],s[4]])),2));
 scene.add(effect(new T.Mesh(geo,shaderMaterial(U,`${BILLBOARD}
 attribute vec4 spot;attribute vec2 span;varying vec2 q;varying vec3 s;
 void main(){q=position.xy;s=vec3(spot.w,span);vec2 lean=gust.xz*.04*smoothstep(2.5,.5,distance(cameraPosition,spot.xyz));gl_Position=projectionMatrix*upright(spot.xyz,q*span*vec2(1.,.94+.08*fireLight),lean);}`,`
 varying vec2 q;varying vec3 s;
 void main(){float y=q.y,t=time*mix(.55,1.,calm);vec2 p=vec2(q.x*s.y*.30+s.x,y*s.z*.21-t*(.30+.06*s.x));
  float big=texture2D(noiseMap,p).r,fine=texture2D(noiseMap,p*vec2(3.1,1.5)+vec2(big*.22,-t*.21)).g;
  float x=q.x+(big-.5)*.9*y;
  float form=1.-pow(abs(x),1.7)*(1.+y*1.5)-y*(.92+.35*s.x);        // a rounded mass that narrows upwards
  float f=form+(big-.5)*1.05*(.35+y)+(fine-.5)*.62*(.4+y);
  float body=smoothstep(.12,.72,f)*smoothstep(0.,.07,y)*smoothstep(1.,.8,y),heat=smoothstep(.45,1.15,f);
  vec3 c=mix(vec3(.85,.10,.008),vec3(1.7,.56,.07),smoothstep(.15,.6,body))*body+vec3(1.5,1.05,.42)*heat*body;
  c+=vec3(.02,.06,.32)*smoothstep(.16,.02,y)*body;
  gl_FragColor=vec4(c*.62*fireLight,1.);`,GLOW)),4));
}

/* ---------- night window, moon shafts and pools of light ---------- */
// What a polished surface in the hall sees when it looks along r from p: the
// box of the room with its real wall and floor textures, its lamps, and you.
const ROOM=`
uniform sampler2D wallTex,floorTex;
vec3 roomSeen(vec3 p,vec3 r){
 r+=vec3(equal(r,vec3(0.)))*1e-4;vec3 k=max((vec3(-11.8,0.,-11.8)-p)/r,(vec3(11.8,9.7,11.8)-p)/r);float t=min(k.x,min(k.y,k.z));vec3 q=p+r*t,c;
 if(t==k.y){if(q.y<1.){vec2 f=abs(vec2(q.x,q.z+1.)/vec2(6.,7.));c=texture2D(floorTex,vec2(q.x/12.+.5,.5-(q.z+1.)/14.)).rgb*step(max(f.x,f.y),1.)*.9+vec3(.16,.09,.05)*step(1.,max(f.x,f.y));}
  else c=vec3(.10,.035,.02)*(.35+.65*smoothstep(.12,.2,abs(fract(q.z/2.5)-.5)));}
 else if(t==k.x)c=texture2D(wallTex,vec2(q.z/12.,q.y/10.)).rgb*.62;else c=texture2D(wallTex,vec2(q.x/12.,q.y/10.)).rgb*.62;
 c*=lampAt(q)*2.2+.05;
 if(t==k.x&&q.x>0.){vec2 w=abs(vec2(q.z-5.5,q.y-6.)/vec2(2.2,2.5));float pane=smoothstep(1.,.96,max(w.x,w.y))*smoothstep(.02,.05,abs(q.z-5.5))*smoothstep(.02,.05,abs(q.y-6.));c=mix(c,vec3(.13,.24,.27)*(.5+.5*w.y),pane);
  vec2 h=vec2((q.z+.6)/1.4,(q.y-1.1)/1.1);c+=vec3(2.,.72,.14)*fireLight*smoothstep(1.,.2,length(h));}
 if(t==k.z&&q.z<0.&&q.x>1.&&q.x<7.&&q.y<7.8)c=vec3(.02,.05,.055);
 // Twelve flames on the ring, each a point the ray may pass close to.
 for(int i=0;i<12;i++){float a=float(i)*.5236;vec3 v=vec3(cos(a)*2.2,8.27,sin(a)*2.2)-p;float b=dot(v,r);if(b>0.&&b<t){float d=dot(v,v)-b*b;c+=vec3(1.,.62,.26)*chandelierLight*(.010/(d+.006)+.02/(d+.35));}}
 return c;
}`;
const GLASS=`
varying vec3 here;
float cellHash(vec2 c){return fract(sin(dot(c,vec2(127.1,311.7)))*43758.545);}
// xy: refraction, z: coverage. Beads cling; heavier ones run and leave a trail.
vec3 beads(vec2 p){
 vec2 q=p*7.,c=floor(q),f=fract(q)-.5;float r=cellHash(c),life=fract(time*.02+r*7.);
 vec2 d=f-(vec2(r,cellHash(c+7.))-.5)*.55;float s=.13*step(.45,r)*smoothstep(0.,.3,life)*smoothstep(1.,.85,life)*(.5+r),m=smoothstep(s,s*.55,length(d))*step(.001,s);
 vec3 o=vec3(d/max(s,.01)*m,m);
 q=p*vec2(2.6,.8);float col=floor(q.x),h=cellHash(vec2(col,3.));q.x+=.10*sin(p.y*5.+h*20.)+.05*sin(p.y*13.+h*9.);
 float y=q.y+time*(.035+.07*h)+h*8.;f=vec2(fract(q.x)-.5-(h-.5)*.4,fract(y)-.12);d=f*vec2(1.,3.1);
 m=smoothstep(.055,.03,length(d))*step(.35,h);o+=vec3(d/.055*m,m);
 float trail=smoothstep(.034,.0,abs(f.x))*smoothstep(0.,.05,f.y)*smoothstep(.75,.1,f.y)*step(.35,h);o+=vec3(f.x*9.*trail,0.,trail*.55);
 return o;
}
vec3 night(vec3 p,vec3 d){
 vec3 moon=normalize(vec3(1.,.62,-.12));float m=max(dot(normalize(d),moon),0.);vec2 s=d.zy/max(d.x,.05);
 float cloud=texture2D(noiseMap,s*vec2(.16,.24)+vec2(time*.0035,0.)).r*.65+texture2D(noiseMap,s*.5+vec2(time*.006,.3)).g*.35;
 vec3 c=mix(vec3(.022,.055,.066),vec3(.007,.02,.03),smoothstep(-.1,1.1,s.y));
 c+=vec3(.30,.44,.46)*(pow(m,9.)*.5+pow(m,70.)*1.1)*(.35+1.1*smoothstep(.75,.25,cloud));c+=vec3(.05,.08,.085)*smoothstep(.45,.8,cloud)*(.4+m);
 vec3 far=p+d*(22./max(d.x,.05));vec2 u=vec2((far.z-5.5)/44.+.5,(far.y+5.)/36.);
 if(u.y<1.){c=mix(c,vec3(.010,.022,.026)+c*.10,texture2D(trees,u).g*.94);c=mix(c,vec3(.05,.085,.09),.5*smoothstep(.26,.0,u.y+cloud*.08));
  vec2 lamp=abs(u-vec2(.7055,.235));c+=vec3(1.1,.52,.14)*smoothstep(.0042,.0028,lamp.x)*smoothstep(.0072,.0058,lamp.y)*(.8+.2*sin(time*2.7));}
 vec3 by=p+d*(2.6/max(d.x,.05));vec2 n=vec2((by.z-5.5)/9.+.5,(by.y-1.7)/9.);n.x+=.005*sin(time*.55+n.y*5.)*n.y*(.4+calm);
 if(n.x>0.&&n.x<1.&&n.y>0.&&n.y<1.)c=mix(c,vec3(.004,.008,.010),texture2D(trees,n).r*.96);
 return c;
}
void main(){
 vec3 V=normalize(here-cameraPosition);vec2 m=vec2(here.z-3.3,here.y-3.5);
 // Hand-blown panes: each quarter bends the view a little differently.
 vec2 pane=floor(m/vec2(2.2,2.5)),bend=vec2(texture2D(noiseMap,m*vec2(.10,.07)+pane*.37).r,texture2D(noiseMap,m*vec2(.08,.11)+pane*.61+.5).g)-.5;
 vec3 drop=beads(m);vec3 d=V+vec3(0.,bend.y*.07-drop.y*.5,bend.x*.07-drop.x*.5);d.x=max(d.x,.03);
 vec3 c=night(here,d);
 float rain=texture2D(noiseMap,vec2(m.x*2.3+m.y*.12,m.y*.055+time*.55)).b*texture2D(noiseMap,vec2(m.x*5.1+m.y*.2,m.y*.09+time*.9)).r;c+=vec3(.10,.14,.15)*smoothstep(.42,.7,rain)*.5;
 // Breath of the house on the cold glass, thickest low and in the corners.
 vec2 e=min(mod(m,vec2(2.2,2.5)),vec2(2.2,2.5)-mod(m,vec2(2.2,2.5)));float edge=min(e.x,e.y*.8),mistN=texture2D(noiseMap,m*.16).r;
 float mist=smoothstep(.55,0.,edge+(mistN-.5)*.7)*.6*smoothstep(5.4,.4,m.y)*(1.-min(drop.z,1.));c=mix(c,vec3(.055,.085,.09)*(1.+lampAt(here)),mist);
 c+=drop.z*vec3(.10,.15,.16)*max(0.,drop.y*.8+.1);
 vec3 N=normalize(vec3(-1.,bend.y*.10,bend.x*.10));float F=.045+.955*pow(max(0.,1.-abs(dot(V,N))),5.);
 c+=roomSeen(here-vec3(.02,0.,0.),reflect(V,N))*F*(1.-mist*.7)*.9;
 gl_FragColor=vec4(mix(vec3(.0086,.0152,.016),c,haze(distance(here,cameraPosition))),1.);`;
const HERE='varying vec3 here;varying vec2 vUv;void main(){vec4 w=modelMatrix*vec4(position,1.);here=w.xyz;vUv=uv;gl_Position=projectionMatrix*viewMatrix*w;}';
function buildWindow(scene,U,textures){
 const pane=new T.Mesh(new T.PlaneGeometry(4.4,5),shaderMaterial({...U,...textures},HERE,ROOM+GLASS));pane.position.set(11.47,6,5.5);pane.rotation.y=-Math.PI/2;pane.userData.noCast=true;pane.name='Night window';scene.add(pane);
 // Shafts: the ray is walked through each slanted box, so they hold up from
 // inside as well as from across the room.
 const beam=new T.InstancedMesh(new T.BoxGeometry(1,1,1).translate(.5,.5,.5),shaderMaterial(U,`
 varying vec3 eye,at,world;varying float ground;
 void main(){mat4 back=inverse(instanceMatrix);eye=(back*vec4(cameraPosition,1.)).xyz;at=position;world=(instanceMatrix*vec4(position,1.)).xyz;ground=instanceMatrix[3].y>6.?0.:4.;gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);}`,`
 varying vec3 eye,at,world;varying float ground;
 void main(){bool inside=all(greaterThan(eye,vec3(0.)))&&all(lessThan(eye,vec3(1.)));if(inside==gl_FrontFacing)discard;
  vec3 r=at-eye;r+=vec3(equal(r,vec3(0.)))*1e-5;vec3 a=-eye/r,b=(1.-eye)/r,lo=min(a,b),hi=max(a,b);float t0=max(max(lo.x,lo.y),max(lo.z,0.)),t1=min(hi.x,min(hi.y,hi.z));
  vec3 w=world-cameraPosition;if(w.y<0.)t1=min(t1,(ground+.02-cameraPosition.y)/w.y);if(t1<=t0)discard;
  float len=(t1-t0)*length(w),j=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584)))),sum=0.;
  for(int i=0;i<6;i++){float t=mix(t0,t1,(float(i)+j)/6.);vec3 q=eye+r*t,p=cameraPosition+w*t;
   float dust=texture2D(noiseMap,p.xy*.09+vec2(p.z*.07+time*.006,-time*.004)).r;sum+=moonMask(q.xy,.35+q.z*.65)*exp(-q.z*1.1)*(.35+1.2*dust*dust);}
  gl_FragColor=vec4(vec3(.36,.60,.66)*sum/6.*(1.-exp(-len*.20))*.36*haze(length(w)*.6),1.);`,{...GLOW,side:T.DoubleSide}),MOONLIGHT.shafts.length);
 MOONLIGHT.shafts.forEach((s,i)=>beam.setMatrixAt(i,shaftMatrix(s)));beam.name='Moonbeams';scene.add(effect(beam,3));
}
// Fake light pools. kind 0 is a round glow, kind 1 the projected window.
function buildPools(scene,U,candles){
 const parts=[],quad=(corners,kind,tint)=>{const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(corners.flat(),3));g.setAttribute('uv',new T.Float32BufferAttribute([0,0,1,0,1,1,0,1],2));g.setIndex([0,1,2,0,2,3]);parts.push(attribute(g,'tint',4,[...tint,kind]));};
 for(const s of MOONLIGHT.shafts){const lift=s.floor+(s.floor?.012:.036);quad([[0,0],[1,0],[1,1],[0,1]].map(([u,v])=>{const [x,,z]=moonLanding(s,u,v);return [Math.min(x,11.3),lift,z];}),1,s.floor?[.8,2.7,3.8]:[.75,2.6,3.7]);}
 quad([[7.6,.03,1.9],[11.2,.03,1.9],[11.2,.03,-3.1],[7.6,.03,-3.1]],2,[1.5,.5,.1]);
 quad([[9.05,.108,1.6],[10.9,.108,1.6],[10.9,.108,-2.8],[9.05,.108,-2.8]],2,[3.4,1.2,.28]);
 for(const {x,y,z,h} of candles){if(Math.abs(x)<10.5)continue;const s=Math.sign(x),X=s*11.47,Y=y+h+.05,r=1.35;if(z>6.2&&z<10.6&&x>0&&y<2)continue;quad([[X,Y-r,z+s*r],[X,Y-r,z-s*r],[X,Y+r*1.15,z-s*r],[X,Y+r*1.15,z+s*r]],0,[5.5,2.9,1.0]);}
 for(const {x,y,z} of candles.filter(c=>c.x===7)){const r=.85,Y=y+.004;quad([[x-r,Y,z+r],[x+r,Y,z+r],[x+r,Y,z-r],[x-r,Y,z-r]],0,[2.2,1.1,.4]);}
 scene.add(effect(new T.Mesh(fuse(parts),shaderMaterial(U,`attribute vec4 tint;varying vec4 c;varying vec2 q;varying vec3 here;void main(){c=tint;q=uv;here=position;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,`
 varying vec4 c;varying vec2 q;varying vec3 here;
 void main(){float g;if(c.w>.5&&c.w<1.5)g=moonMask(q,.22)*(.85+.3*texture2D(noiseMap,here.xz*.2+time*.004).r);
  else{float r=length(q-.5)*2.;g=pow(max(0.,1.-r),1.6);if(c.w>1.5)g=smoothstep(1.,.1,abs(q.y-.5)*2.)*q.x*q.x*fireLight*(.75+.6*texture2D(noiseMap,vec2(here.z*.09,time*.13)).r);else g*=1.+calm*.10*sin(time*4.3+here.z*3.);}
  gl_FragColor=vec4(c.rgb*g*haze(distance(here,cameraPosition)),1.);`,{...BRIGHTEN,side:T.DoubleSide})),1));
}

/* ---------- dust and embers ---------- */
function buildMotes(scene,U){
 const dust=560,embers=54,seeds=new Float32Array((dust+embers)*4),kind=new Float32Array(dust+embers),rnd=random(18);for(let i=0;i<seeds.length;i++)seeds[i]=rnd();for(let i=dust;i<dust+embers;i++)kind[i]=1;
 const geo=new T.BufferGeometry();geo.setAttribute('position',new T.BufferAttribute(new Float32Array((dust+embers)*3),3));geo.setAttribute('seed',new T.BufferAttribute(seeds,4));geo.setAttribute('kind',new T.BufferAttribute(kind,1));
 const motes=effect(new T.Points(geo,shaderMaterial(U,`
 attribute vec4 seed;attribute float kind;varying vec4 c;
 void main(){vec3 p;float size,a=1.;
  if(kind<.5){
   // Dust lives in a box that wraps around the camera, so few motes fill any room.
   const vec3 box=vec3(12.,7.,12.);vec3 d=seed.xyz*box+vec3(sin(time*.11+seed.w*40.)*.5+time*.03,sin(time*.17+seed.x*50.)*.35-time*.012,cos(time*.13+seed.y*30.)*.5);
   p=cameraPosition+mod(d-cameraPosition,box)-box*.5;p+=gust*.05*smoothstep(1.5,.2,distance(p,cameraPosition));
   vec3 q=abs(p-vec3(0.,4.9,0.));a=step(q.x,11.7)*step(q.y,4.86)*step(q.z,11.7);a*=smoothstep(6.,4.2,length(p-cameraPosition));
   float moon=moonAt(p),turn=pow(.5+.5*sin(time*(.8+seed.w)+seed.x*60.),10.);
   c.rgb=lampAt(p)*vec3(.55,.5,.45)*.55+vec3(.42,.66,.72)*moon*1.1;c.rgb*=.35+2.4*turn;size=mix(.007,.02,seed.w*seed.w)*(1.+moon*.5);
  }else{
   float life=fract(time*(.10+.14*seed.x)*mix(.6,1.,calm)+seed.y);float up=life*life*.6+life*.9;
   p=vec3(11.12-seed.z*.25-life*life*(.25+.7*step(.86,seed.w)),.6+up*(1.+seed.w*.8),-.6+(seed.x-.5)*1.7*(1.-life*.45));
   p.xz+=vec2(sin(time*3.+seed.w*30.),cos(time*2.6+seed.z*30.))*.07*life;
   a=smoothstep(0.,.08,life)*smoothstep(1.,.45,life);c.rgb=mix(vec3(6.,2.4,.5),vec3(2.4,.35,.03),life)*(.6+.4*sin(time*13.*calm+seed.x*40.));size=.011+.012*seed.z;
  }
  vec4 mv=viewMatrix*vec4(p,1.);float px=size*projectionMatrix[1][1]*pixels/max(-mv.z,.05);gl_PointSize=clamp(px,1.6,26.);c.a=a*min(1.,px*px/2.56)*smoothstep(.08,.35,-mv.z);gl_Position=a>0.?projectionMatrix*mv:vec4(2.,2.,2.,1.);}`,`
 varying vec4 c;void main(){float r=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(c.rgb*c.a*exp(-r*r*3.2)*smoothstep(1.,.7,r),1.);`,GLOW)),6);
 motes.name='Dust and embers';scene.add(motes);return motes;
}

/* ---------- frames, portraits and the mirror ---------- */
// Moulding between an oval opening and a scalloped rectangle. The broad profile
// and the crest are geometry; beads and leaves come from the ornament's relief.
function frameGeometry(w,h,{border,depth,crest,round=2}){
 const N=72,M=8,pos=[],uv=[],idx=[],pow=(v,e)=>Math.sign(v)*Math.abs(v)**(2/e),repeats=Math.round((w+h)*2/(border*2.1));
 for(let j=0;j<=M;j++){const v=j/M;for(let i=0;i<=N;i++){
  const a=(i%N)/N*TAU,c=Math.cos(a),s=Math.sin(a),top=Math.exp(-(((a-Math.PI/2)/.26)**2)),foot=Math.exp(-(((a-Math.PI*1.5)/.22)**2)),corner=Math.exp(-(((Math.abs(Math.sin(2*a))-1)/.14)**2));
  const ox=pow(c,4.5)*(w/2+border)*(1+.035*corner),oy=pow(s,4.5)*(h/2+border)*(1+.035*corner)+crest*top-crest*.35*foot,ix=pow(c,round)*w/2,iy=pow(s,round)*h/2,roll=x=>Math.exp(-(((v-x)/.17)**2));
  const z=j===M?0:j===0?depth*.1:depth*(.3+.35*roll(.14)-.12*roll(.36)+.8*roll(.72)*(1+.25*corner+.35*top));
  pos.push(ix+(ox-ix)*v,iy+(oy-iy)*v,z);uv.push(i/N*repeats,1-v);}}
 for(let j=0;j<M;j++)for(let i=0;i<N;i++){const a=j*(N+1)+i,b=a+1;idx.push(a,a+N+1,b,b,a+N+1,b+N+1);}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();
 // The strip closes on itself, so its first and last columns share a normal.
 const n=g.attributes.normal;for(let j=0;j<=M;j++){const a=j*(N+1),b=a+N,k=V(n.getX(a)+n.getX(b),n.getY(a)+n.getY(b),n.getZ(a)+n.getZ(b)).normalize();n.setXYZ(a,...k);n.setXYZ(b,...k);}return g;
}
function giltMaterial(){const {relief,gilt}=giltOrnament();return new T.MeshStandardMaterial({color:'#e2cfa6',map:canvasTexture(gilt,{repeat:1}),bumpMap:canvasTexture(relief,{srgb:false,repeat:1}),bumpScale:5,metalness:.62,roughness:.42,envMapIntensity:1.6});}
// Where each sitter hangs; the stair wall climbs past three of them.
// `tone` evens them out: the fireplace floods one wall and hardly reaches the other.
const HANGING={gentleman:[11.33,5.5,-.6,-1,2.35,.55],lady:[-11.48,5.25,4,1,1.85,1.9],cat:[-11.48,6.75,0,1,1.7,1.5],moth:[-11.48,7.6,-4,1,1.05,1.5],spider:[11.48,5.1,-4.15,-1,1.55,.7]};
function buildPortraits(scene,U,{architecture,gilt}){
 const parts=SITTERS.map((s,i)=>{const [x,y,z,facing,h,tone]=HANGING[s.id],w=h*CELL.w/CELL.h,ry=facing*Math.PI/2;
  const f=new T.Mesh(frameGeometry(w,h,{border:h*.16,depth:h*.085,crest:h*.07}),gilt);f.position.set(x,y,z);f.rotation.y=ry;architecture.add(f);
  const g=new T.PlaneGeometry(w*1.03,h*1.03),uv=g.attributes.uv,cell=[];for(let k=0;k<4;k++){cell.push((uv.getX(k)-.5)*1.648,(uv.getY(k)-.5)*2.06);uv.setXY(k,(i+uv.getX(k))/SITTERS.length,uv.getY(k));}g.setAttribute('cell',new T.Float32BufferAttribute(cell,2));
  const e=s.eyes||{x:0,y:0,w:0,h:0,r:0,kind:0};attribute(g,'eyeBox',4,[e.x,e.y,e.w,e.h]);attribute(g,'eyeKind',4,[e.r,e.kind,i,tone]);attribute(g,'centre',3,[x,y,z]);
  return placed(g,x+facing*.012,y,z,0,ry);});
 const {canvas,jobs}=portraitAtlas(),map=canvasTexture(canvas);
 const oil=new T.MeshStandardMaterial({map,roughness:.5,emissive:'#ffffff',emissiveMap:map,emissiveIntensity:.16,envMapIntensity:.7});
 oil.onBeforeCompile=s=>{Object.assign(s.uniforms,U);
  s.vertexShader=s.vertexShader.replace('#include <common>',`#include <common>\n${COMMON}
   attribute vec2 cell;attribute vec4 eyeBox,eyeKind;attribute vec3 centre;varying vec2 vCell;varying vec4 vEye,vKind;varying vec3 vGaze;`).replace('#include <begin_vertex>',`#include <begin_vertex>
   vCell=cell;vEye=eyeBox;vKind=eyeKind;vec3 to=watched-centre;float far=length(to);to/=far;vGaze=vec3(dot(to,cross(vec3(0.,1.,0.),normal)),to.y,smoothstep(7.,1.5,far));`);
  s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>\nuniform float time;varying vec2 vCell;varying vec4 vEye,vKind;varying vec3 vGaze;`).replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance=emissive*diffuseColor.rgb;').replace('#include <map_fragment>',`#include <map_fragment>
   if(vKind.y>.5){
    // Irises are painted live so that they can follow the visitor.
    float side=sign(vCell.x);vec2 e=vec2(abs(vCell.x),vCell.y)-vEye.xy;float u=e.x/vEye.z,lid=vEye.w*max(0.,1.-u*u),blur=fwidth(vCell.y)+.002,r=vKind.x;
    float blink=vKind.y<1.5?smoothstep(.985,.995,sin(time*.41+vKind.z*2.)):smoothstep(.98,.995,sin(time*.23));
    float roof=lid*mix(1.08,-.9,blink),open=smoothstep(-blur,blur,roof-e.y)*smoothstep(-blur,blur,e.y+lid*.98);
    vec2 look=vec2(vGaze.x*side,vGaze.y)*vec2(vEye.z*.46,vEye.w*.4);if(vKind.y>1.5)look*=.45;
    vec2 q=e-look;float d=length(q)/r;vec3 iris,ink;
    if(vKind.y<1.5){iris=mix(vec3(.30,.36,.33),vec3(.10,.13,.12),smoothstep(.3,1.,d))*(.8+.3*sin(atan(q.y,q.x)*17.));iris=mix(iris,vec3(.006),smoothstep(.50,.42,d));iris*=1.-.75*smoothstep(.82,1.,d);
     diffuseColor.rgb=mix(diffuseColor.rgb,iris,open*smoothstep(1.06,.96,d));diffuseColor.rgb*=1.-open*.6*smoothstep(.35,1.1,e.y/max(lid,1e-3));
     float shut=smoothstep(-blur,blur,e.y-roof)*smoothstep(-blur,blur,lid*1.08-e.y)*blink;diffuseColor.rgb=mix(diffuseColor.rgb,texture2D(map,vMapUv+vec2(0.,-.028)).rgb*.7,shut);}
    else{iris=mix(vec3(.85,.62,.10),vec3(.28,.17,.02),smoothstep(.25,1.05,d))*(.85+.25*sin(atan(q.y,q.x)*23.));float slit=length(vec2(q.x/(r*mix(.13,.52,vGaze.z)),q.y/(r*.86)));iris=mix(iris,vec3(.004),smoothstep(1.08,.92,slit));
     float oval=length(e/vEye.zw);open=smoothstep(1.02,.94,oval)*smoothstep(-blur,blur,vEye.w*mix(1.,-1.1,blink)-e.y);diffuseColor.rgb=mix(diffuseColor.rgb,iris*(1.-.5*smoothstep(.0,1.,e.y/vEye.w)),open);diffuseColor.rgb*=1.-.8*smoothstep(1.02,.94,oval)*(1.-open);}
    float glint=smoothstep(.24,.12,length((vec2(vCell.x-side*vEye.x,vCell.y-vEye.y)-vec2(look.x*side,look.y))/r-vec2(-.32,.36)));diffuseColor.rgb+=glint*open*vec3(.85,.8,.62);
   }diffuseColor.rgb*=vKind.w;`);};
 const mesh=new T.Mesh(fuse(parts),oil);mesh.userData.noCast=true;mesh.name='Portraits';scene.add(mesh);
 // One canvas per frame while the page loads, instead of one long stall.
 return ()=>{if(jobs.length){jobs.shift()();map.needsUpdate=true;}};
}
function buildMirror(scene,U,textures,{architecture,gilt}){
 const at=V(-11.47,7.25,-8),w=1.62,h=1.86,f=new T.Mesh(frameGeometry(w,h,{border:.27,round:3,depth:.17,crest:.08}),gilt);f.position.copy(at);f.rotation.y=Math.PI/2;architecture.add(f);
 const glass=new T.Mesh(new T.PlaneGeometry(w*1.03,h*1.03),shaderMaterial({...U,...textures},HERE,`${ROOM}
 varying vec3 here;varying vec2 vUv;
 float limb(vec2 p,vec2 a,vec2 b){vec2 d=b-a;return length(p-a-d*clamp(dot(p-a,d)/dot(d,d),0.,1.));}
 void main(){vec2 m=vUv*vec2(1.62,1.86);float ripple=texture2D(noiseMap,m*.13).r-.5,sway=texture2D(noiseMap,m*.11+.4).g-.5;
  vec3 V=normalize(here-cameraPosition),r=reflect(V,normalize(vec3(1.,ripple*.035,sway*.035)));vec3 c=roomSeen(here+vec3(.02,0.,0.),r);
  // The visitor: a small eight-legged shape exactly where you stand.
  vec3 to=cameraPosition-here;float along=dot(to,r);
  if(along>0.){vec3 x=normalize(cross(vec3(0.,1.,0.),r)),off=r*along-to;vec2 s=vec2(dot(off,x),dot(off,cross(r,x)));float d=length((s+vec2(0.,.05))/vec2(.155,.12))*.12-.12;d=min(d,length((s+vec2(0.,.0))/vec2(.19,.155))*.15-.15);
   vec2 l=vec2(abs(s.x),s.y);for(int i=0;i<4;i++){float k=float(i),lift=.03*sin(time*1.6+k*2.+step(0.,s.x)*1.3);vec2 knee=vec2(.30+.045*k,.10-.075*k+lift);d=min(d,limb(l,vec2(.1,-.06),knee)-.022);d=min(d,limb(l,knee,vec2(.42+.07*k,-.25-.01*k))-.013);}
   c=mix(c,vec3(.010,.008,.007)+c*.12,smoothstep(.012,-.006,d)*.94);
   for(int i=0;i<4;i++){float k=float(i);vec2 eye=l-vec2(.026+.03*k,.0+.012*k);c+=vec3(1.,.78,.45)*1.2*smoothstep(.013-.0018*k,.004,length(eye+vec2(0.,.03)));}}
  // Foxed silvering: spots creep in from the edge and the metal has warmed.
  vec2 e=min(m,vec2(1.62,1.86)-m);float edge=min(e.x,e.y),spots=texture2D(noiseMap,m*.9).b,cloud=texture2D(noiseMap,m*.3).r;
  float fox=smoothstep(.50,.78,spots*.55+cloud*.35+.42*exp(-edge*5.)),bloom=smoothstep(.35,.75,cloud)*.5+exp(-edge*7.)*.6;
  c=c*vec3(1.9,1.85,1.6)+lampAt(here)*vec3(.030,.027,.020)*bloom;c=mix(c,vec3(.018,.012,.007)*(1.+lampAt(here)*3.),fox*.92);
  c+=lampAt(here)*.05*smoothstep(.012,.0,abs(edge-.055));                 // bevel
  gl_FragColor=vec4(mix(vec3(.0086,.0152,.016),c,haze(distance(here,cameraPosition))),1.);`));
 glass.position.copy(at).x+=.012;glass.rotation.y=Math.PI/2;glass.userData.noCast=true;glass.name='Antique mirror';scene.add(glass);
}

/* ---------- cobwebs and dew ---------- */
const dewMaterial=U=>shaderMaterial(U,`varying vec3 n,here;varying float id;attribute float drop;void main(){vec4 w=modelMatrix*vec4(position,1.);here=w.xyz;n=mat3(modelMatrix)*normal;id=drop;gl_Position=projectionMatrix*viewMatrix*w;}`,`
 varying vec3 n,here;varying float id;uniform float pulse;
 void main(){vec3 N=normalize(n),V=normalize(cameraPosition-here),lamp=lampAt(here)+vec3(1.,.72,.36)*pulse*.5;
  // A drop shows the room upside down: the lamps gather at its lower edge, the
  // floor darkens its crown, and the middle stays clear.
  float F=pow(max(0.,1.-max(dot(N,V),0.)),2.5),low=smoothstep(.1,-.95,N.y+.25*dot(N,V));
  vec3 L=normalize(here.z<-12.?vec3(-.1,.8,.2):vec3(0.,7.9,0.)-here);float s=pow(max(dot(reflect(-V,N),L),0.),48.),spark=1.+2.*pow(.5+.5*sin(time*1.7+id),12.);
  vec3 c=lamp*(1.3*low*low+.45*F)+(lamp*3.+.5)*s*spark;
  gl_FragColor=vec4(c*haze(distance(here,cameraPosition)),clamp(.16+.55*F+low*.5+s,0.,1.));`,{transparent:true,depthWrite:false});
// Shared low-poly beads; `drop` offsets each one's twinkle.
function dewGeometry(spots){return fuse(spots.map(([p,r],i)=>attribute(new T.SphereGeometry(r,6,4).scale(1,1.18,1).translate(p.x,p.y,p.z),'drop',1,[i*1.7])));}
function buildCobwebs(scene,U){
 const parts=[],dew=[],rnd=random(40);
 // Sheet from corner `c` along two edges, sagging between them.
 const web=(kind,c,a,b,sag,drops)=>{
  const C=V(...c),A=V(...a),B=V(...b),g=new T.PlaneGeometry(1,1,6,6),p=g.attributes.position,uv=g.attributes.uv,point=(s,t)=>C.clone().addScaledVector(A,s).addScaledVector(B,t).addScaledVector(V(...sag),kind==='orb'?16*s*(1-s)*t*(1-t):4*s*t*(1-Math.min(1,s*t*.6)));
  const loose=[];for(let i=0;i<p.count;i++){const s=uv.getX(i),t=uv.getY(i);p.setXYZ(i,...point(s,t));loose.push(kind==='orb'?16*s*(1-s)*t*(1-t):Math.min(1,4*s*t));uv.setXY(i,(kind==='orb'?.5:0)+s*.5,t);}
  g.setAttribute('loose',new T.Float32BufferAttribute(loose,1));g.computeVertexNormals();parts.push(g);
  for(let i=0;i<drops;i++){const [s,t]=webPoint(kind,rnd()*(kind==='orb'?19:9)|0,3+(rnd()*9|0));if(s<0||t<0||s>1||t>1)continue;const q=point(s,t),r=.006+rnd()**3*.012;q.y-=r;dew.push([q,r]);}
 };
 for(const x of [-1,1])for(const z of [-1,1]){const X=x*11.48,Z=z>0?11.47:-11.75,s=1.7+rnd()*.7;web('corner',[X,9.53,Z],[-x*s,0,0],[0,-s*1.05,-z*.25],[0,-.1,-z*.3],7);web('corner',[X,9.5,Z],[-x*s*.8,.05,0],[0,-.15,-z*s*1.1],[0,-.35,0],5);}
 for(const k of [6,9,12,17,20,24])web('orb',[-10.8+.75*k+.03,6.18+rnd()*.12,-8.86],[.69,rnd()*.06,0],[rnd()*.05,1.12,0],[0,-.03,-.07],7);
 // Post heads under the gallery, the lintel, stair foot, mantel and beams.
 web('corner',[-7.88,5.9,-10.2],[1.2,-.05,.1],[0,-1.25,0],[0,-.06,.22],6);web('corner',[7.9,5.9,-10.2],[-1.2,-.02,.1],[0,-1.2,0],[0,-.06,.22],6);
 web('corner',[-5.66,8.85,-8.6],[1.25,.1,0],[0,-1.1,0],[0,-.05,.16],5);web('corner',[5.66,8.85,-8.6],[-1.2,.1,0],[0,-1.2,0],[0,-.05,.16],5);
 web('corner',[-7.41,.02,7.85],[0,.95,-2.2],[0,.02,-1.9],[.1,-.03,0],8);web('corner',[10.5,3.02,1.75],[-.5,-.02,0],[0,-.85,0],[0,0,-.08],4);web('corner',[-2.16,9.42,2.5],[1.1,0,0],[0,.05,-1.1],[0,-.22,0],3);
 const silk=shaderMaterial({...U,web:{value:canvasTexture(cobwebs(),{srgb:false})}},`
 attribute float loose;varying vec2 vUv;varying vec3 light;varying float edge;
 void main(){vUv=uv;vec3 p=position;float breeze=sin(time*.7+p.x*1.3+p.z)*.6+sin(time*1.9+p.y*3.)*.25;p+=normal*loose*(breeze*.028*calm+dot(gust,normal)*.03*smoothstep(1.6,.3,distance(p,cameraPosition)));
  light=lampAt(p);vec3 to=normalize(cameraPosition-p);edge=mix(1.6,1.,abs(dot(to,normal)))*haze(distance(p,cameraPosition));gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,`
 uniform sampler2D web;varying vec2 vUv;varying vec3 light;varying float edge;
 void main(){float a=texture2D(web,vUv).a;if(a<.02)discard;gl_FragColor=vec4((light*.95+.03)*edge*a,1.);`,{...GLOW,side:T.DoubleSide});
 const mesh=effect(new T.Mesh(fuse(parts),silk),2);mesh.name='Cobwebs';scene.add(mesh);
 const beads=new T.Mesh(dewGeometry(dew),dewMaterial({...U,pulse:{value:0}}));beads.userData.noSSAO=beads.userData.noCast=true;beads.name='Dew';scene.add(beads);
}

/* ---------- objective knots ---------- */
// A ball of silk wound on a wandering great circle and tied out by loose
// threads. Tube tangents drive a fibre highlight, `along` carries the pulse.
function knotGeometry(){
 const rnd=random(63),wound=[],strands=[],dew=[];for(let i=0;i<150;i++){const t=i/150*TAU,tilt=7*t,turn=11*t,r=.125+.032*Math.sin(5*t+1);wound.push(V(Math.cos(tilt)*Math.cos(turn)-.4*Math.sin(tilt)*Math.sin(turn),Math.sin(tilt)*.95,Math.cos(tilt)*Math.sin(turn)+.4*Math.sin(tilt)*Math.cos(turn)).normalize().multiplyScalar(r));}
 const add=(points,r,seg,closed)=>{const g=tube(points,r,seg,3,closed),n=g.attributes.position.count,tan=new Float32Array(n*3);for(let i=0;i<n;i++)g.tangents[Math.min(seg,Math.floor(i/4))].toArray(tan,i*3);g.setAttribute('fibre',new T.BufferAttribute(tan,3));strands.push(g);return g;};
 add(wound,.0044,340,true);
 // A soft cocoon under the windings, so the ball has a body.
 const body=new T.SphereGeometry(.112,14,9),bp=body.attributes.position,bt=new Float32Array(bp.count*3);for(let i=0;i<bp.count;i++){const x=bp.getX(i),y=bp.getY(i),z=bp.getZ(i),k=1+.05*Math.sin(y*60+x*30);bp.setXYZ(i,x*k,y*k,z*k);V(-z,.05,x).normalize().toArray(bt,i*3);}body.setAttribute('fibre',new T.BufferAttribute(bt,3));body.attributes.uv.array.fill(0);strands.push(body);
 for(let i=0;i<9;i++){const y=1-(i+.5)/4.5,a=i*2.4,k=Math.sqrt(1-y*y),d=V(Math.cos(a)*k,y*.85+.12,Math.sin(a)*k).normalize(),len=.42+rnd()*.24,p=t=>d.clone().multiplyScalar(.12+len*t).add(V(0,-.09*Math.sin(Math.PI*Math.min(1,t*1.1))*len*2,0));
  add([p(0),p(.33),p(.66),p(1)],.0026,8,false);for(const t of [.3+rnd()*.15,.55+rnd()*.12,.8+rnd()*.12]){const r=.011+rnd()*.015,q=p(t);q.y-=r*.9;dew.push([q,r]);}}
 for(let i=0;i<13;i++){const q=wound[(i*31+4)%150].clone().multiplyScalar(1.06);dew.push([q,.011+rnd()*.013]);}
 return {silk:fuse(strands),dew:dewGeometry(dew)};
}
function buildNodes(scene,U,positions){
 const {silk,dew}=knotGeometry(),halo=canvasTexture((()=>{const c=document.createElement('canvas');c.width=c.height=64;const a=c.getContext('2d'),g=a.createRadialGradient(32,32,0,32,32,32);g.addColorStop(0,'rgba(255,232,180,.9)');g.addColorStop(.16,'rgba(255,210,130,.34)');g.addColorStop(.4,'rgba(240,180,100,.06)');g.addColorStop(1,'rgba(220,160,90,0)');a.fillStyle=g;a.fillRect(0,0,64,64);return c;})());
 return positions.map(({pos})=>{
  const g=new T.Group();g.position.set(...pos);g.name='Silk knot';scene.add(g);const u={...U,pulse:{value:0}};
  const m=shaderMaterial(u,`attribute vec3 fibre;varying vec3 T,here,N;varying float along;void main(){vec4 w=modelMatrix*vec4(position,1.);here=w.xyz;T=normalize(mat3(modelMatrix)*fibre);N=mat3(modelMatrix)*normal;along=uv.x;gl_Position=projectionMatrix*viewMatrix*w;}`,`
  varying vec3 T,here,N;varying float along;uniform float pulse;
  void main(){vec3 t=normalize(T),V=normalize(cameraPosition-here),L=normalize(here.z<-12.?vec3(.2,.9,.1):vec3(0.,7.9,0.)-here),H=normalize(L+V),lamp=lampAt(here);
   float th=dot(t,H),sheen=pow(sqrt(max(0.,1.-th*th)),42.),tl=dot(t,L),soft=sqrt(max(0.,1.-tl*tl)),shade=.55+.45*dot(normalize(N),V);
   vec3 c=vec3(.86,.80,.66)*shade*(lamp*.55*soft+.05)+lamp*1.7*sheen+.14*sheen;
   float wave=pow(.5+.5*sin(along*18.85-time*2.6),8.);c+=vec3(1.,.74,.34)*pulse*(.30*shade+1.7*wave);          // light runs along the thread
   gl_FragColor=vec4(c*haze(distance(here,cameraPosition)),1.);`);
  const core=new T.Mesh(silk,m),drops=new T.Mesh(dew,dewMaterial(u)),light=new T.Sprite(new T.SpriteMaterial({map:halo,color:'#ffdca0',transparent:true,depthWrite:false,blending:T.AdditiveBlending}));
  light.scale.set(1.35,1.35,1);
  // Depth is taken half a metre nearer, or the floor would cut the glow in two.
  light.material.onBeforeCompile=s=>{s.vertexShader=s.vertexShader.replace('#include <logdepthbuf_vertex>','#include <logdepthbuf_vertex>\nvec4 nearer=projectionMatrix*vec4(mvPosition.xyz*max(.2,1.-.6/length(mvPosition.xyz)),1.);gl_Position.z=nearer.z/nearer.w*gl_Position.w;');};for(const o of [core,drops,light]){o.userData.noSSAO=o.userData.noCast=true;g.add(o);}
  return {g,core,halo:drops,m,light,pulse:u.pulse};
 });
}
function pulseNodes(nodes,time,collected,calm){nodes.forEach((n,i)=>{const now=i===collected,beat=now?.55+.45*calm*Math.sin(time*2):0;n.g.visible=i>=collected;n.pulse.value+=(beat-n.pulse.value)*.2;n.core.rotation.y=n.halo.rotation.y=Math.sin(time*.4+i)*.35;n.light.material.opacity=now?.28+.24*beat:.09;});}

/* ---------- lost things ---------- */
const region=(geo,name,fit)=>{const r=printRegion(name),uv=geo.attributes.uv,p=geo.attributes.position;for(let i=0;i<uv.count;i++){const [a,b]=fit?fit(p.getX(i),p.getY(i)):[uv.getX(i),uv.getY(i)];uv.setXY(i,r.u+clamp(a)*r.w,r.v+clamp(b)*r.h);}return geo;};
// Thin bent sheet with a printed front (facing +z) and back.
function sheet(w,h,nx,ny,front,back,shape){return [front,back].map((name,side)=>{const g=new T.PlaneGeometry(w,h,nx,ny),p=g.attributes.position;region(g,name);for(let i=0;i<p.count;i++){const [x,y,z]=shape(p.getX(i),p.getY(i));p.setXYZ(i,x,y,z+(side?-.002:.002));}if(side){const idx=g.index.array;for(let i=0;i<idx.length;i+=3){const t=idx[i];idx[i]=idx[i+1];idx[i+1]=t;}}g.computeVertexNormals();return g;});}
function leafGeometry(rnd){const L=.42+rnd()*.42,W=L*.5,curl=.1+rnd()*.22,twist=(rnd()-.5)*.8,name=rnd()<.6?'leafA':'leafB';
 return fuse(sheet(W,L,4,7,name,name,(x,y)=>{const f=clamp(y/L+.5),lobe=Math.sin(Math.PI*f**.8)**.7*(1+.3*Math.abs(Math.sin(f*11))-.12);const X=x*lobe;return [X,y,curl*L*((f-.45)**2*2.6+(X/W)**2*2.2)+X*twist*(f-.5)];}));}
const LOST_GEOMETRY={
 spool(){const profile=[[0,-.27],[.2,-.27],[.2,-.235],[.17,-.215],[.1,-.18],[.1,.18],[.17,.215],[.2,.235],[.2,.27],[.045,.27],[.045,.2]].map(p=>new T.Vector2(...p)),wood=region(new T.LatheGeometry(profile,20),'wood'),rows=[];for(let i=0;i<=12;i++)rows.push(new T.Vector2(.152+.012*(i%2)+.012*Math.sin(i),-.185+i*.031));return [wood,region(new T.LatheGeometry(rows,18),'stub',()=>[.4,.45])];},
 card(){return sheet(.72,1,6,7,'card','back',(x,y)=>[x,y,.10*(x*x*2.2)+.05*Math.sin(y*2.4)+.03*x*y]);},
 cardback(){return sheet(.72,1,6,7,'back','card',(x,y)=>[x,y,.10*(x*x*1.6)+.06*(y+.5)**3]).map(g=>g.rotateX(-Math.PI/2));},
 match(){const stick=region(new T.BoxGeometry(.028,.028,.42).translate(0,0,.1),'wood'),burnt=region(new T.BoxGeometry(.024,.024,.17,1,1,4),'char'),p=burnt.attributes.position;for(let i=0;i<p.count;i++)p.setY(i,p.getY(i)+(p.getZ(i)-.085)**2*.9);burnt.translate(0,0,-.19);return [stick,burnt,region(new T.SphereGeometry(.03,8,6).scale(1,1,1.4).translate(0,.028,-.29),'char')];},
 button(){const s=new T.Shape();s.absarc(0,0,.105,0,TAU);for(const [x,y] of [[-1,-1],[1,-1],[1,1],[-1,1]]){const h=new T.Path();h.absarc(x*.031,y*.031,.013,0,TAU,true);s.holes.push(h);}
  const disc=region(new T.ExtrudeGeometry(s,{depth:.012,bevelEnabled:true,bevelSize:.018,bevelThickness:.012,bevelSegments:2,curveSegments:9}).rotateX(-Math.PI/2),'bone',(x)=>[x/.25+.5,.5]),uv=disc.attributes.uv,p=disc.attributes.position,r=printRegion('bone');for(let i=0;i<uv.count;i++)uv.setY(i,r.v+clamp(p.getZ(i)/.25+.5)*r.h);
  const loose=region(tube([V(-.031,.02,-.031),V(0,.045,0),V(.031,.02,.031),V(.12,.004,.1),V(.3,-.012,.02),V(.42,-.012,.2),V(.3,-.012,.34)],.005,24,3),'char',()=>[.5,.5]);return [disc,loose];},
 ticket(){return sheet(.8,.38,9,3,'ticket','stub',(x,y)=>[x>.38?x-.03-.028*Math.abs(Math.sin(y*31)):x,y,.34*Math.max(0,-x-.12)**1.7+.035*Math.max(0,x-.1)+.012*Math.sin(x*9+y*6)]).map(g=>g.rotateX(-Math.PI/2));},
 pick(){const s=new T.Shape();s.moveTo(0,-.2);s.bezierCurveTo(.05,-.2,.2,.05,.19,.13);s.bezierCurveTo(.18,.21,-.18,.21,-.19,.13);s.bezierCurveTo(-.2,.05,-.05,-.2,0,-.2);return [region(new T.ExtrudeGeometry(s,{depth:.006,bevelEnabled:true,bevelSize:.008,bevelThickness:.006,bevelSegments:2,curveSegments:10}),'pick',(x,y)=>[x/.42+.5,y/.42+.5])];}
};
// The coin shares the hall's gilt metal; its spider is raised relief.
function coinGeometry(){
 const rim=new T.LatheGeometry([[0,-.009],[.15,-.009],[.155,-.014],[.165,-.012],[.165,.012],[.155,.014],[.15,.009],[0,.009]].map(p=>new T.Vector2(...p)),28).rotateX(Math.PI/2),parts=[rim];
 for(let i=0;i<26;i++){const a=i*TAU/26;parts.push(new T.SphereGeometry(.006,4,2).translate(Math.cos(a)*.138,Math.sin(a)*.138,.008));}
 for(const s of [-1,1]){parts.push(new T.SphereGeometry(.03,10,4).scale(.85,1.15,.3).translate(0,-.03,s*.009),new T.SphereGeometry(.02,8,4).scale(.95,1,.35).translate(0,.018,s*.009));for(const m of [-1,1])for(let i=0;i<4;i++){const a=1.0-i*.62;parts.push(tube([V(m*.014,.012-i*.007,s*.009),V(m*.062,.02+Math.sin(a)*.058,s*.011),V(m*(.088+.012*Math.cos(a*1.4)),Math.sin(a)*.1-.008,s*.009)],.0042,5,3));}}
 return fuse(parts);
}
function buildLostThings(scene,U,{architecture,gold}){
 const parts=[],rnd=random(29),matrix=l=>new T.Matrix4().compose(V(...l.pos),pose(l),V(1,1,1));
 for(const l of LOST){if(l.id==='coin'){const o=new T.Mesh(coinGeometry(),gold);o.applyMatrix4(matrix(l));architecture.add(o);}else for(const g of LOST_GEOMETRY[l.id]())parts.push(g.applyMatrix4(matrix(l)));}
 // The spool's thread runs to the stair trail: a hint for anyone who follows it.
 parts.push(region(tube([V(-2.9,.1,6.2),V(-3.2,.012,6.5),V(-4.1,.012,6.3),V(-4.9,.012,7.2),V(-5.6,.012,7.5),V(-6.4,.012,7.0),V(-7.2,.012,7.7),V(-8,.15,8)],.0055,80,3),'bone',()=>[.5,.5]));
 // Leaves blown in from the garden, drifted against the wall beside the door.
 for(let i=0;i<19;i++){const f=rnd(),x=i<13?1.3+rnd()*5.6:i<17?-8.6+rnd()*9:8.2+rnd()*1.6,z=i<13?-11.5+f*f*3:i<17?-3+rnd()*13:4.2+rnd()*2.4;parts.push(placed(leafGeometry(rnd),x,(i>16?4:Math.abs(x)<6&&z<6&&z>-8?.026:0)+.012,z,-Math.PI/2+(rnd()-.5)*.35,rnd()*TAU,0));}
 const paper=new T.MeshStandardMaterial({map:canvasTexture(lostPrints(),{anisotropy:8}),roughness:.72,envMapIntensity:1.2});
 paper.onBeforeCompile=s=>{Object.assign(s.uniforms,U);
  s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vHere;').replace('#include <project_vertex>','#include <project_vertex>\nvHere=transformed;');
  s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>\n${COMMON}\nvarying vec3 vHere;`).replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance+=diffuseColor.rgb*vec3(.26,.52,.60)*moonAt(vHere)*1.3*max(0.,dot(normal,normalize((viewMatrix*vec4(1.,.62,-.12,0.)).xyz)));');};
 const mesh=new T.Mesh(fuse(parts),paper);mesh.userData.noCast=true;mesh.name='Lost things';scene.add(mesh);
}
// Solid furniture of this module, in the shapes solids.js expects.
export function solidColliders(){
 const box=(x,y,z,w,h,d,surface='stone')=>({type:'box',c:[x,y,z],h:[w/2,h/2,d/2],surface}),log=(a,b,r)=>({type:'capsule',a,b,r,surface:'wood'});
 return [box(10.02,.05,-.6,1.95,.1,4.5),box(10.8,3.2,-.6,2,.35,5.3,'wood'),box(11.6,5.5,-.6,.5,4.3,3.4),box(11.15,1.5,-2.53,1.4,3,.95),box(11.15,1.5,1.33,1.4,3,.95),box(11.15,2.62,-.6,1.4,.78,2.9),box(11.85,1.4,-.6,.56,2.6,3.2),
  log([10.98,.52,-1.65],[10.98,.52,.42],.17),log([11.32,.54,-1.45],[11.32,.54,.45],.17),log([11.14,.77,-1.5],[11.14,.77,.1],.14),
  // Frames stand a little proud of the wall.
  ...SITTERS.map(s=>{const [x,y,z,facing,h]=HANGING[s.id];return box(x+facing*.05,y,z,.12,h*1.3,h*1.3*CELL.w/CELL.h,'wood');}),box(-11.42,7.25,-8,.12,2.4,2.16,'wood'),
  ...lostColliders()];
}

/* ---------- assembly ---------- */
// `candles` is [{x,y,z,h}] (foot and height), `nodes` the objective positions.
export function createInterior(scene,{architecture,wood,black,gold,wall,rug,candles,nodes:positions}){
 const U=shared();U.trees={value:canvasTexture(nightTrees(),{srgb:false})};
 const materials={architecture,wood,black,gold,wall,gilt:giltMaterial()},textures={wallTex:{value:wall.map},floorTex:{value:rug.map}};
 buildCandles(scene,U,candles);buildFireplace(scene,U,materials);buildWindow(scene,U,textures);buildPools(scene,U,candles);
 const motes=buildMotes(scene,U),paintNext=buildPortraits(scene,U,materials);buildMirror(scene,U,textures,materials);buildCobwebs(scene,U);buildLostThings(scene,U,materials);
 const nodes=buildNodes(scene,U,positions),flicker={chandelier:1,fire:1},seen=V(-1,.24,9),last=seen.clone(),size=new T.Vector4(),step=V(0,0,0);let clock=0,previous=0;
 // The renderer tells us where the camera is and how tall the target is, which
 // keeps point sizes right through the composer and covers a missing cameraPos.
 motes.onBeforeRender=(renderer,_,camera)=>{renderer.getCurrentViewport(size);U.pixels.value=size.w*.5;seen.setFromMatrixPosition(camera.matrixWorld);};
 return {nodes,flicker,colliders:solidColliders(),
  // `t` may jump with the song, so motion runs on its own clock.
  update(t,dt,{cameraPos=seen,collected=0,reduced=false}={}){
   dt=dt??clamp(t-previous,0,.1);previous=t;clock=(clock+dt)%3600;U.time.value=clock;U.calm.value=reduced?.25:1;
   flickerAt(clock,reduced,flicker);U.chandelierLight.value=flicker.chandelier;U.fireLight.value=flicker.fire;
   if(dt>0){step.copy(cameraPos).sub(last);if(step.lengthSq()>4)step.set(0,0,0);step.divideScalar(dt).clampLength(0,6);U.gust.value.lerp(step,1-Math.exp(-dt*5));last.copy(cameraPos);}
   U.watched.value.lerp(cameraPos,1-Math.exp(-dt*1.6));pulseNodes(nodes,clock,collected,U.calm.value);paintNext();
  }};
}
