import * as T from './vendor/three.module.js';
// The picture, from scene to screen: one multisampled scene pass, half-resolution
// ambient occlusion read from its depth buffer (the scene is never drawn twice),
// a small bloom pyramid, and one grade pass that also does the tone mapping.

// 0 = phone, low … 3 = desktop, high. `pixels` caps the buffer on huge screens.
export const TIERS=[
 {ratio:1.1,pixels:1.1e6,samples:0,ao:0,bloom:false,fringe:false,shadowEvery:3},
 {ratio:1.25,pixels:1.8e6,samples:2,ao:6,bloom:true,fringe:false,shadowEvery:3},
 {ratio:1.5,pixels:3.2e6,samples:2,ao:8,bloom:true,fringe:true,shadowEvery:2},
 {ratio:1.8,pixels:6e6,samples:4,ao:12,bloom:true,fringe:true,shadowEvery:1}
];
export const pixelRatio=(tier,width,height,dpr=1)=>Math.min(dpr,TIERS[tier].ratio,Math.sqrt(TIERS[tier].pixels/Math.max(1,width*height)));

// ---- Adaptive quality -------------------------------------------------------
const WINDOW=1500,HITCH=250,SLOW=24,CALM=20000,TRIES=2;
const sorted=list=>[...list].sort((a,b)=>a-b);
const at=(list,q)=>list[Math.min(list.length-1,Math.floor(list.length*q))];
// The newest frames that together cover `ms`.
function newest(history,ms){let i=history.length,sum=0;while(i>0&&sum<ms)sum+=history[--i];return {frames:sorted(history.slice(i)),sum};}
// history: frame times in ms since the last change, newest last, hitches removed.
// state: {tier, top, age (ms since the last change), falls (times each tier proved too heavy), capped}.
// Drops within a second and a half; climbs one step after a long calm stretch, three times longer
// after a fall, and stops trying a tier that failed twice, so it cannot swing back and forth.
export function decideTier(history,state){
 const {tier,top,age,falls,capped}=state,{frames,sum}=newest(history,WINDOW);
 if(age<WINDOW||sum<WINDOW||frames.length<4)return state;
 const mid=at(frames,.5),steady30=mid>31.5&&mid<35.5&&at(frames,.9)-at(frames,.1)<3;
 // A metronomic 30 fps even at the lowest tier is a cap (battery saver), not load: settle one step up.
 if(tier===0&&steady30&&!capped&&top>0)return {...state,tier:1,age:0,capped:true};
 if(mid>(capped?SLOW*1.75:SLOW)&&tier>0)return {...state,tier:Math.max(0,tier-(mid>45?2:1)),age:0,falls:falls.map((n,i)=>n+(i===tier))};
 if(tier<top&&falls[tier+1]<TRIES&&age>=CALM*3**falls[tier+1]){
  const long=newest(history,WINDOW*3);if(long.sum>=WINDOW*3&&at(long.frames,.9)<18.5)return {...state,tier:tier+1,age:0,capped:false};
 }
 return state;
}
// Feeds decideTier: drops lone hitches (tab switches, uploads) but not a steady crawl, and rests after every change.
export function createGovernor(tier,top=TIERS.length-1){
 let state={tier,top,age:0,falls:TIERS.map(()=>0),capped:false},history=[],burst=0,rest=1500,due=0;
 return {get state(){return state},get median(){return history.length?at(sorted(history.slice(-60)),.5):0},
  push(ms){
   if(!(ms>0))return state.tier;
   if(ms>HITCH){if(++burst<4)return state.tier;ms=HITCH;}else burst=0;
   if(rest>0){rest-=ms;return state.tier;}
   history.push(ms);state.age+=ms;due+=ms;if(due<500)return state.tier;due=0;
   if(history.length>900)history=history.slice(-600);
   const next=decideTier(history,state);if(next!==state){if(next.tier!==state.tier){history=[];rest=500;}state=next;}
   return state.tier;
  }};
}

// ---- Shaders ----------------------------------------------------------------
const VERTEX=`precision highp float;in vec3 position;out vec2 vUv;void main(){vUv=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}`;
const HEAD=`precision highp float;precision highp int;precision highp sampler2D;in vec2 vUv;layout(location=0) out vec4 o;\n`;
const DEPTH=`uniform sampler2D tDepth;uniform vec2 clip;
float metres(ivec2 p){float d=texelFetch(tDepth,clamp(p,ivec2(0),textureSize(tDepth,0)-1),0).r;return clip.x*clip.y/(clip.y-d*(clip.y-clip.x));}
`;
// Occlusion is kept with its distance (16 bits over 40 m) so the blur and the upsample can respect edges.
const PACK=`vec4 pack(float ao,float z){float v=min(z/40.,1.)*255.;return vec4(ao,floor(v)/255.,fract(v),1.);}
float unpackZ(vec4 t){return (t.g+t.b/255.)*40.;}
`;
// Scalable ambient obscurance (McGuire et al., 2012) with normals rebuilt from depth.
const AO=HEAD+DEPTH+PACK+`uniform vec2 lens;uniform int taps;uniform float radius;
vec3 view(ivec2 p){vec2 ndc=(vec2(p)+.5)/vec2(textureSize(tDepth,0))*2.-1.;float z=metres(p);return vec3(ndc*lens*z,-z);}
void main(){
 ivec2 c=ivec2(gl_FragCoord.xy)*2;vec3 p=view(c);float z=-p.z;
 if(z>34.){o=pack(1.,z);return;}
 vec3 r=view(c+ivec2(1,0))-p,l=p-view(c-ivec2(1,0)),u=view(c+ivec2(0,1))-p,d=p-view(c-ivec2(0,1));
 // The nearer neighbour on each axis keeps silhouettes from bending the normal.
 vec3 n=normalize(cross(abs(r.z)<abs(l.z)?r:l,abs(u.z)<abs(d.z)?u:d));
 float height=float(textureSize(tDepth,0).y),pixels=height*.5/(lens.y*z);
 float reach=min(radius,.17*height/pixels),r2=reach*reach;
 float turn=6.2832*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))),sum=0.;
 for(int i=0;i<taps;i++){
  float a=(float(i)+.5)/float(taps),t=float(i)*2.3999632+turn;
  vec3 v=view(c+ivec2(round(vec2(cos(t),sin(t))*a*reach*pixels)))-p;
  float vv=dot(v,v),f=max(r2-vv,0.)/r2;
  sum+=f*f*f*max(dot(v,n)-.004-z*.004,0.)*reach/(vv+.0004);
 }
 float ao=1./(1.+sum*3.4/float(taps));
 o=pack(mix(ao,1.,smoothstep(20.,34.,z)),z);
}`;
const BLUR=HEAD+PACK+`uniform sampler2D tMap;uniform ivec2 along;
void main(){
 ivec2 c=ivec2(gl_FragCoord.xy),top=textureSize(tMap,0)-1;vec4 m=texelFetch(tMap,c,0);float z=unpackZ(m),sum=m.r,total=1.;
 for(int i=-3;i<=3;i++){if(i==0)continue;vec4 s=texelFetch(tMap,clamp(c+along*i,ivec2(0),top),0);
  float w=exp(-float(i*i)*.05)*max(0.,1.-abs(unpackZ(s)-z)/(.03+z*.035));sum+=s.r*w;total+=w;}
 o=vec4(sum/total,m.gba);
}`;
// What glows: anything drawn additively (it pushes the half-float alpha above 1: flames, halos, silk)
// and opaque glints far above what stage light reaches on skin, shirts or the drum head.
const BRIGHT=HEAD+`uniform sampler2D tMap;
vec4 pick(vec2 uv){vec4 s=texture(tMap,uv);float l=max(s.r,max(s.g,s.b));if(!(l<1e4))return vec4(0.,0.,0.,1.);
 vec3 c=min(s.rgb,vec3(6.))*max(clamp((s.a-1.)*1.4,0.,1.),smoothstep(2.6,5.5,l));
 return vec4(c,1.)/(1.+max(c.r,max(c.g,c.b)));} // weighted so one hot pixel cannot sparkle
void main(){vec2 t=1./vec2(textureSize(tMap,0));vec4 s=pick(vUv+t*vec2(-1.,-1.))+pick(vUv+t*vec2(1.,-1.))+pick(vUv+t*vec2(-1.,1.))+pick(vUv+t*vec2(1.,1.));o=vec4(s.rgb/s.a,1.);}`;
const DOWN=HEAD+`uniform sampler2D tMap;
void main(){vec2 t=1./vec2(textureSize(tMap,0));vec3 c=texture(tMap,vUv).rgb*4.;
 c+=texture(tMap,vUv-t).rgb+texture(tMap,vUv+t).rgb+texture(tMap,vUv+vec2(t.x,-t.y)).rgb+texture(tMap,vUv+vec2(-t.x,t.y)).rgb;o=vec4(c/8.,1.);}`;
const UP=HEAD+`uniform sampler2D tMap;uniform float gain;
void main(){vec2 t=.5/vec2(textureSize(tMap,0));vec3 c=vec3(0.);
 c+=texture(tMap,vUv+vec2(-2.*t.x,0.)).rgb+texture(tMap,vUv+vec2(2.*t.x,0.)).rgb+texture(tMap,vUv+vec2(0.,2.*t.y)).rgb+texture(tMap,vUv+vec2(0.,-2.*t.y)).rgb;
 c+=2.*(texture(tMap,vUv+vec2(-t.x,t.y)).rgb+texture(tMap,vUv+t).rgb+texture(tMap,vUv+vec2(t.x,-t.y)).rgb+texture(tMap,vUv-t).rgb);
 o=vec4(c/12.*gain,1.);}`;
const GRADE=HEAD+DEPTH+PACK+`#include <tonemapping_pars_fragment>
#include <colorspace_pars_fragment>
uniform sampler2D tScene,tAO,tBloom;uniform bool hasAO,hasBloom,fringe,smoothing;
uniform float bloom,time,grain,cell,danger,beat,speed,flash,focus,fade;
const vec3 INK=vec3(.0275,.051,.055);
// pcg3d (Jarzynski & Olano, 2020): the same grain on every GPU, unlike sin() hashes.
float hash(uvec3 v){v=v*1664525u+1013904223u;v.x+=v.y*v.z;v.y+=v.z*v.x;v.z+=v.x*v.y;v^=v>>16u;v.x+=v.y*v.z;return float(v.x>>8u)/16777215.;}
float occlusion(){
 // Four nearest half-size texels, weighted towards the ones on this pixel's surface.
 ivec2 c=ivec2(gl_FragCoord.xy);vec2 h=vec2(c)*.5,f=fract(h);ivec2 b=ivec2(h),top=textureSize(tAO,0)-1;float z=min(metres(c),40.),sum=0.,total=0.;
 for(int i=0;i<4;i++){ivec2 k=ivec2(i&1,i>>1);vec4 s=texelFetch(tAO,min(b+k,top),0);
  vec2 g=mix(1.-f,f,vec2(k));float w=(g.x*g.y+.02)/(.02+abs(unpackZ(s)-z)/(z*.05+.02));sum+=s.r*w;total+=w;}
 return sum/total;
}
// FXAA (Lottes, console variant) for the one tier without multisampling. Squashing the
// range first stops a candle from dragging its whole edge to white.
vec3 squash(vec2 uv){vec3 c=texture(tScene,uv).rgb;return c/(1.+max(c.r,max(c.g,c.b)));}
float tone(vec3 c){return sqrt(dot(c,vec3(.299,.587,.114)));}
vec3 antialias(vec2 uv){
 vec2 t=1./vec2(textureSize(tScene,0));float m=tone(squash(uv)),nw=tone(squash(uv-t)),se=tone(squash(uv+t)),ne=tone(squash(uv+vec2(t.x,-t.y))),sw=tone(squash(uv+vec2(-t.x,t.y)));
 float low=min(m,min(min(nw,ne),min(sw,se))),high=max(m,max(max(nw,ne),max(sw,se)));
 vec2 d=vec2(sw+se-nw-ne,nw+sw-ne-se);d=clamp(d/(min(abs(d.x),abs(d.y))+max((nw+ne+sw+se)*.03125,.0078)),-6.,6.)*t;
 vec3 a=.5*(squash(uv-d/6.)+squash(uv+d/6.)),b=a*.5+.25*(squash(uv-d*.5)+squash(uv+d*.5));float l=tone(b);vec3 c=l<low||l>high?a:b;
 return c/max(1.-max(c.r,max(c.g,c.b)),.02);
}
void main(){
 vec2 off=vUv-.5;float r=length(off)*1.41421;
 vec4 s=texture(tScene,vUv);if(smoothing)s.rgb=antialias(vUv);
 if(speed>.004){ // the edges smear towards the point the silk is pulling to
  vec2 pull=off*speed*.10*smoothstep(.12,1.,r);float j=hash(uvec3(gl_FragCoord.xy,7u));
  for(int i=0;i<7;i++)s+=texture(tScene,vUv-pull*(float(i)+j)/7.);s/=8.;
 }else if(fringe&&r>.5){vec2 split=off*.0022*smoothstep(.5,1.05,r);s.r=texture(tScene,vUv+split).r;s.b=texture(tScene,vUv-split).b;}
 vec3 c=s.rgb;
 // Occlusion belongs to reflected light, not to flames.
 if(hasAO)c*=mix(occlusion(),1.,clamp((s.a-1.)*2.+smoothstep(1.5,5.,max(c.r,c.g)),0.,1.));
 if(hasBloom)c+=texture(tBloom,vUv).rgb*bloom*(1.+flash*1.4+focus*.5);
 if(speed>.004){float ray=floor((atan(off.y,off.x)+3.1416)*22.),lane=hash(uvec3(ray,uint(time*9.+hash(uvec3(ray,3u,5u))*9.),1u));
  c+=vec3(.55,.62,.6)*speed*.2*smoothstep(.95,1.,lane)*smoothstep(.5,1.1,r);}
 c*=1.+flash*.55;c+=vec3(1.,.62,.28)*flash*.07*(1.15-r);
 // Lens falloff, a little tighter while focusing or flying.
 c*=1.-min(.95,.62*smoothstep(.34,1.08,r)*(1.+.7*focus+.2*speed));
 c=sRGBTransferOETF(vec4(ACESFilmicToneMapping(max(c,0.)),1.)).rgb;
 float l=dot(c,vec3(.299,.587,.114)),low=(1.-l)*(1.-l);
 // Split tone: moonlit teal in the shadows, candle amber in the lights.
 c+=vec3(-.008,.005,.010)*low*smoothstep(0.,.15,l)+INK*.42*low*low;
 c*=mix(vec3(1.),vec3(1.022,1.002,.968),smoothstep(.3,.85,l)*smoothstep(0.,.25,c.r-c.b));
 c=mix(c,vec3(l)*vec3(.9,1.,1.03),focus*.6*smoothstep(.2,.9,r)+danger*.38);
 float dread=danger*(.62+.38*beat);c=mix(c,vec3(.19,.012,.016)*(.55+l),clamp(dread*smoothstep(.30,1.02,r)*.92,0.,1.));
 float n=hash(uvec3(uvec2(gl_FragCoord.xy/cell),uint(grain)))-.5;c+=n*(.010+.030*sqrt(max(l,0.))*(1.-l));
 o=vec4(mix(c,INK,fade),1.);
}`;

// ---- Pipeline ---------------------------------------------------------------
const settle=(value,goal,dt,up,down)=>value+(goal-value)*(1-Math.exp(-dt*(goal>value?up:down)));
// Lub-dub at about 66 beats a minute, slow enough never to read as flashing.
const heartbeat=t=>{const p=t*1.1%1;return Math.exp(-p*9)+.6*Math.exp(-Math.max(0,p-.26)*9)*(p>.26);};
const target=(options={})=>new T.WebGLRenderTarget(4,4,{type:T.HalfFloatType,depthBuffer:false,...options});

export function createPipeline(renderer,scene,camera,{coarse=false,reduced=false,shadowFocus=new T.Sphere(new T.Vector3(0,2.5,-7),8)}={}){
 const calm=typeof reduced==='function'?reduced:()=>reduced;
 const governor=createGovernor(coarse?2:3);let tier=governor.state.tier,pinned=null,width=innerWidth,height=innerHeight,ratio=1,time=0,frame=0;
 const effects={danger:0,speed:0,flash:0,focus:0,fade:0},eased={danger:0,speed:0,focus:0};
 renderer.info.autoReset=false; // one total per frame, all passes included

 const quad=new T.Mesh(new T.BufferGeometry(),null),lens=new T.OrthographicCamera(-1,1,1,-1,0,1);quad.frustumCulled=false;
 quad.geometry.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3)); // one oversized triangle: no diagonal seam
 const shader=(fragmentShader,uniforms,options)=>new T.RawShaderMaterial({glslVersion:T.GLSL3,vertexShader:VERTEX,fragmentShader,uniforms,depthTest:false,depthWrite:false,blending:T.NoBlending,...options});
 const draw=(material,to,clear=true)=>{quad.material=material;renderer.autoClear=clear;renderer.setRenderTarget(to);renderer.render(quad,lens);renderer.autoClear=true;};

 const depth=new T.DepthTexture(4,4,T.UnsignedIntType),view=target({depthBuffer:true,depthTexture:depth});
 const nearest={type:T.UnsignedByteType,minFilter:T.NearestFilter,magFilter:T.NearestFilter},shade=target(nearest),shadeSwap=target(nearest),mips=[0,1,2,3].map(()=>target());
 const U=value=>({value}),clip=U(new T.Vector2()),tDepth=U(depth),tMap=()=>({tMap:U(null)});
 const ao=shader(AO,{tDepth,clip,lens:U(new T.Vector2()),taps:U(8),radius:U(.5)}),blur=shader(BLUR,{...tMap(),along:U(new T.Vector2())});
 const bright=shader(BRIGHT,{tMap:U(view.texture)}),down=shader(DOWN,tMap()),up=shader(UP,{...tMap(),gain:U(.85)},{blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneFactor,transparent:true});
 const g={tDepth,clip,tScene:U(view.texture),tAO:U(shade.texture),tBloom:U(mips[0].texture),toneMappingExposure:U(1),hasAO:U(true),hasBloom:U(true),fringe:U(true),smoothing:U(false),bloom:U(.16),time:U(0),grain:U(0),cell:U(1),danger:U(0),beat:U(0),speed:U(0),flash:U(0),focus:U(0),fade:U(0)};
 const grade=shader(GRADE,g);

 function applySize(){
  ratio=pixelRatio(tier,width,height,devicePixelRatio);renderer.setPixelRatio(ratio);renderer.setSize(width,height);
  const {x:w,y:h}=renderer.getDrawingBufferSize(new T.Vector2()),samples=TIERS[tier].samples;
  if(view.samples!==samples){view.dispose();view.samples=samples;}
  view.setSize(w,h);const hw=Math.ceil(w/2),hh=Math.ceil(h/2);shade.setSize(hw,hh);shadeSwap.setSize(hw,hh);
  mips.forEach((m,i)=>m.setSize(Math.max(2,w>>i+2),Math.max(2,h>>i+2)));g.cell.value=Math.max(1,ratio);
 }
 const change=n=>{n=Math.max(0,Math.min(TIERS.length-1,Math.round(n)));if(n!==tier){tier=n;applySize();}};

 // The stage light's map redraws every band mesh, so refresh it only as often as the tier allows,
 // and rarely while the stage is out of sight (nothing else inside its cone moves).
 const frustum=new T.Frustum(),matrix=new T.Matrix4();
 function scheduleShadows(){
  camera.updateMatrixWorld();frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
  const every=TIERS[tier].shadowEvery*(frustum.intersectsSphere(shadowFocus)?1:8);
  renderer.shadowMap.autoUpdate=false;if(frame%every===0)renderer.shadowMap.needsUpdate=true;
 }
 function occlude(taps){
  const P=camera.projectionMatrix.elements;ao.uniforms.lens.value.set(1/P[0],1/P[5]);ao.uniforms.taps.value=taps;draw(ao,shade);
  blur.uniforms.tMap.value=shade.texture;blur.uniforms.along.value.set(1,0);draw(blur,shadeSwap);
  blur.uniforms.tMap.value=shadeSwap.texture;blur.uniforms.along.value.set(0,1);draw(blur,shade);
 }
 function glow(){
  draw(bright,mips[0]);
  for(let i=1;i<mips.length;i++){down.uniforms.tMap.value=mips[i-1].texture;draw(down,mips[i]);}
  for(let i=mips.length-1;i>0;i--){up.uniforms.tMap.value=mips[i].texture;draw(up,mips[i-1],false);}
 }
 function ease(dt){
  const still=calm();
  for(const k in eased)eased[k]=settle(eased[k],T.MathUtils.clamp(effects[k]||0,0,1),dt,9,3.5);
  g.danger.value=eased.danger*(still?.75:1);g.beat.value=still?.4:heartbeat(time);
  // Reduced motion: no smear or streaks, the flight only narrows the view.
  g.speed.value=still?0:eased.speed;g.focus.value=still?Math.max(eased.focus,eased.speed*.6):eased.focus;g.fade.value=T.MathUtils.clamp(effects.fade||0,0,1);
  g.flash.value=T.MathUtils.clamp(effects.flash||0,0,1)*(still?.3:1);effects.flash=Math.max(0,(effects.flash||0)-dt/.9);
  g.time.value=time%1000;g.grain.value=still?0:Math.floor(time*24)%4096;
 }
 function render(dt=1/60){
  time+=dt;const t=TIERS[tier];renderer.info.reset();ease(dt);clip.value.set(camera.near,camera.far);
  scheduleShadows();renderer.setRenderTarget(view);renderer.render(scene,camera);
  if(t.ao)occlude(t.ao);if(t.bloom)glow();
  g.hasAO.value=!!t.ao;g.hasBloom.value=t.bloom;g.fringe.value=t.fringe;g.smoothing.value=!t.samples;g.toneMappingExposure.value=renderer.toneMappingExposure;
  draw(grade,null);frame++;
 }
 // Builds every shader against the buffer it will be used with, then draws the whole scene once into a
 // few pixels so geometry, textures and the shadow map are on the GPU before the first step is taken.
 async function compile(root=scene){
  renderer.setRenderTarget(view);const ready=renderer.compileAsync(root,camera,scene);renderer.setRenderTarget(null);await ready;
  const textures=new Set();root.traverse(o=>{for(const m of [o.material].flat())if(m)for(const k in m)if(m[k]?.isTexture&&m[k].image)textures.add(m[k]);});
  let slice=performance.now();for(const texture of textures){renderer.initTexture(texture);if(performance.now()-slice>8){await new Promise(r=>setTimeout(r));slice=performance.now();}}
  const culled=[];root.traverse(o=>{if(o.frustumCulled){culled.push(o);o.frustumCulled=false;}});
  const hidden=[];root.traverse(o=>{if(!o.visible){let lit=false;o.traverse(c=>{lit||=c.isLight;});if(!lit){hidden.push(o);o.visible=true;}}});
  view.scissorTest=true;view.scissor.set(0,0,4,4);renderer.shadowMap.needsUpdate=true;renderer.setRenderTarget(view);renderer.render(scene,camera);renderer.setRenderTarget(null);
  view.scissorTest=false;view.scissor.set(0,0,view.width,view.height);culled.forEach(o=>{o.frustumCulled=true;});hidden.forEach(o=>{o.visible=false;});
 }
 applySize();
 return {effects,render,compile,targets:{view,shade,bloom:mips[0]},
  get tier(){return tier},
  // A number pins the tier (a quality setting); null hands it back to the governor.
  setTier(n){pinned=n;change(n??governor.state.tier);},
  setSize(w,h){width=w;height=h;applySize();},
  sample(ms){const n=governor.push(ms);if(pinned===null)change(n);},
  info:()=>({...governor.state,tier,pinned:pinned!==null,medianMs:+governor.median.toFixed(1),ratio:+ratio.toFixed(2),width:view.width,height:view.height,samples:view.samples,calls:renderer.info.render.calls,triangles:renderer.info.render.triangles}),
  dispose(){for(const r of [view,shade,shadeSwap,...mips])r.dispose();for(const m of [ao,blur,bright,down,up,grade])m.dispose();quad.geometry.dispose();}};
}
