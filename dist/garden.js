import * as T from './vendor/three.module.js';
import {cycleAt} from './rules.js?v=15';

// The moonlit garden behind the salon: sky, pond, planting, statues, the veiled dancer and the crow.
// It adds no lights. The moon is an unlit term patched into every material (see moonlit) and its long
// shadows are drawn once into a ground map, so the whole garden costs about twenty draw calls.

const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z),TAU=Math.PI*2,UP=V(0,1,0);
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)),mix=(a,b,t)=>a+(b-a)*t;
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t)};
const bell=(x,w)=>Math.exp(-(x/w)*(x/w));
const stream=seed=>()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296};

export const MOON=V(-.26,.48,-.84).normalize();
export const POND={x:-2,y:.06,z:-21,r:3.8};
export const PERCH={x:10.3,y:4.02,z:6,yaw:-2.05};
const FACADE=-12.22,THREAD=[6,-21];
// Trunks keep the positions the map has always had: x, z, height.
const TREES=[[-7.65,-26.49,5.81],[3.25,-26.95,7],[-4.72,-26.34,6.97],[-6.37,-26.24,6.52],[-2.31,-26.87,5.76],[7.22,-26.88,6.58],[5.07,-28.05,4.83],[6.14,-26.14,6.33],[.52,-26.14,4.93],[-4.35,-27,5.23],[10.5,-14.58,4.84],[-10.5,-20.76,4.24],[10.5,-22.5,4.62],[-10.5,-16.59,6.55],[10.5,-21.37,4.19],[-10.5,-19.85,5.59],[10.5,-21.1,6.05],[-10.5,-20.06,5.01]];
const ROSES=[[8.34,-18.61,1.67],[7.08,-20.53,1.14],[8.8,-18.72,1.72],[8.36,-20.34,1.48],[8.48,-19.1,1.11],[7.43,-18.64,1.06],[7.62,-18.35,1.49],[8.7,-19.89,1.36],[8.22,-20.25,1.74],[7.99,-19.04,1.07],[7.91,-20.44,1.63],[8.57,-18.83,1.14]];
const FERNS=[[9.3,-14.15,1.06],[-9.25,-17.88,.62],[9.2,-14.9,1.3],[-9.7,-24.09,1],[9.6,-24.2,1.08],[-8.98,-14.82,1.36],[9.8,-24.9,1.04],[-9.16,-20.15,.81],[9.7,-23.2,.72],[-9.46,-19.07,.65],[-9.5,-21.85,.9],[9.4,-22.05,1.17],[9,-15.49,.96],[-9.05,-22.99,1.07],[-9.34,-13.25,.82],[9.47,-25.6,1.36],[-9.19,-24.9,1.07],[9.1,-17.09,.7],[-6.3,-16.6,.7],[-4.4,-16.9,.55],[1.9,-24.6,.75],[-6.1,-24.2,.6]];
const STATUES=[{x:-7,z:-25,yaw:.42},{x:8,z:-25,yaw:-.3}];
const PATH=new T.CatmullRomCurve3([V(4,0,-12.5),V(3.5,0,-14.2),V(3.9,0,-16.2),V(5.1,0,-18.2),V(5.8,0,-19.8),V(6,0,-21)]);

// ---------------------------------------------------------------- noise and textures

const TABLE=(()=>{const r=stream(7),a=new Float32Array(4096);for(let i=0;i<4096;i++)a[i]=r();return a})();
const ease=t=>t*t*(3-2*t);
function noise3(x,y,z){const X=Math.floor(x),Y=Math.floor(y),Z=Math.floor(z),u=ease(x-X),v=ease(y-Y),w=ease(z-Z);
 const h=(i,j,k)=>TABLE[((X+i)*73+(Y+j)*419+(Z+k)*1291)&4095];
 return mix(mix(mix(h(0,0,0),h(1,0,0),u),mix(h(0,1,0),h(1,1,0),u),v),mix(mix(h(0,0,1),h(1,0,1),u),mix(h(0,1,1),h(1,1,1),u),v),w)}
// Value noise that repeats after `fx` by `fy` cells, so every texture built from it tiles.
function tile(u,v,fx,fy,seed){const x=u*fx,y=v*fy,X=Math.floor(x),Y=Math.floor(y),a=ease(x-X),b=ease(y-Y);
 const h=(i,j)=>TABLE[(((X+i)%fx)*57+((Y+j)%fy)*211+seed*977)&4095];
 return mix(mix(h(0,0),h(1,0),a),mix(h(0,1),h(1,1),a),b)}
function fbm(u,v,fx,fy,octaves,seed){let s=0,a=.5,n=0;for(let o=0;o<octaves;o++){s+=a*tile(u,v,fx<<o,fy<<o,seed+o);n+=a;a*=.5}return s/n}
function dataTexture(size,pixel,srgb){const d=new Uint8Array(size*size*4),c=[0,0,0];
 for(let y=0,i=0;y<size;y++)for(let x=0;x<size;x++,i+=4){pixel(x/size,y/size,c);d[i]=c[0]*255;d[i+1]=c[1]*255;d[i+2]=c[2]*255;d[i+3]=255}
 const t=new T.DataTexture(d,size,size);t.wrapS=t.wrapT=T.RepeatWrapping;t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter;t.generateMipmaps=true;t.anisotropy=4;if(srgb)t.colorSpace=T.SRGBColorSpace;t.needsUpdate=true;return t}
const cloudNoise=()=>dataTexture(256,(u,v,c)=>{c[0]=clamp(fbm(u,v,4,4,5,1)*1.5-.25);c[1]=clamp(fbm(u,v,7,7,4,9)*1.5-.25);c[2]=clamp(fbm(u,v,19,19,2,17)*1.4-.2)});
const stoneTexture=()=>dataTexture(256,(u,v,c)=>{const grain=fbm(u,v,48,48,2,3),blotch=fbm(u,v,5,5,4,5),pit=smooth(.74,.86,tile(u,v,43,43,8))*smooth(.45,.6,blotch);
 const g=clamp(.66+.42*(blotch-.5)+.30*(grain-.5)-.22*pit);c[0]=g;c[1]=g*1.005;c[2]=g*.965},true);
const barkTexture=()=>dataTexture(256,(u,v,c)=>{const warp=fbm(u,v,4,3,3,2)*.35,r=Math.abs(tile(u+warp,v,9,2,4)-.5)*2,s=Math.abs(tile(u+warp*.7,v,21,5,6)-.5)*2,g=clamp(.2+.55*Math.pow(r,.6)+.3*s-.2*tile(u,v,40,24,3));c[0]=g;c[1]=g*.93;c[2]=g*.86},true);
function canvas(w,h,draw,srgb=true){const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);const t=new T.CanvasTexture(c);if(srgb)t.colorSpace=T.SRGBColorSpace;return t}
function blot(a,x,y,r,color,strength=1){const g=a.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,`rgba(${color},${strength})`);g.addColorStop(.55,`rgba(${color},${strength*.7})`);g.addColorStop(1,`rgba(${color},0)`);a.fillStyle=g;a.fillRect(x-r,y-r,r*2,r*2)}

// Near side of the moon: the maria sit roughly where they really are, then craters with bright rays.
const moonTexture=()=>canvas(256,256,a=>{const r=stream(5);a.fillStyle='#e9e8e0';a.fillRect(0,0,256,256);
 for(const [x,y,s,k] of [[92,78,40,.62],[146,88,24,.6],[166,116,30,.66],[198,92,13,.6],[60,122,42,.5],[52,88,30,.42],[108,168,27,.5],[72,172,17,.55],[190,140,20,.45],[158,140,16,.42],[104,120,22,.35],[128,46,30,.2]])for(let i=0;i<5;i++)blot(a,x+(r()-.5)*s*.8,y+(r()-.5)*s*.7,s*(.6+r()*.5),'92,98,104',k*.42);
 for(let i=0;i<260;i++){const x=r()*256,y=r()*256,s=1+r()*r()*7;blot(a,x,y,s,r()>.5?'255,255,250':'120,124,126',.35)}
 a.lineCap='round';for(const [x,y,n,l] of [[116,214,15,74],[88,112,9,24],[56,104,7,18]]){for(let i=0;i<n;i++){const t=r()*TAU,d=l*(.4+r()*.6);a.strokeStyle='rgba(255,255,250,.13)';a.lineWidth=1+r()*2;a.beginPath();a.moveTo(x,y);a.lineTo(x+Math.cos(t)*d,y+Math.sin(t)*d);a.stroke()}blot(a,x,y,7,'255,255,252',.8)}},false);

// Distant silhouettes, one colour channel per layer: red far trees, green near trees, blue the chapel.
const horizonTexture=()=>{const t=canvas(2048,512,(a,w,h)=>{const r=stream(31);a.fillStyle='#000';a.fillRect(0,0,w,h);a.globalCompositeOperation='lighter';a.lineCap='round';
 const branch=(x,y,ang,len,wd,depth)=>{const bend=(r()-.5)*.7,x1=x+Math.cos(ang+bend*.5)*len,y1=y-Math.sin(ang+bend*.5)*len;a.lineWidth=wd;a.beginPath();a.moveTo(x,y);a.quadraticCurveTo(x+Math.cos(ang)*len*.5,y-Math.sin(ang)*len*.5,x1,y1);a.stroke();if(depth)for(let i=0;i<(depth>3?3:2);i++)branch(x1,y1,ang+bend+(r()-.5)*1.7,len*(.58+r()*.24),wd*.62,depth-1)};
 const hills=(color,base,amp,seed)=>{a.fillStyle=color;a.beginPath();a.moveTo(0,h);for(let x=0;x<=w;x+=8)a.lineTo(x,base-amp*fbm(x/w,.3,3,3,4,seed));a.lineTo(w,h);a.fill()};
 hills('#f00',h-20,150,4);a.strokeStyle='#f00';for(let i=0;i<30;i++)branch(40+i*67+r()*30,h-40-r()*50,Math.PI/2,34+r()*30,5+r()*3,5);
 hills('#0f0',h+10,90,12);a.strokeStyle='#0f0';for(let i=0;i<9;i++)branch(70+i*225+r()*110,h-8,Math.PI/2+(r()-.5)*.3,70+r()*56,11+r()*6,6);
 // Chapel on its hill, with a broken spire; the sky shader shows this layer only once.
 a.fillStyle='#00f';const cx=1250;a.beginPath();a.moveTo(cx-330,h);a.bezierCurveTo(cx-150,h-150,cx-90,h-178,cx,h-182);a.bezierCurveTo(cx+120,h-182,cx+230,h-110,cx+380,h);a.fill();
 a.fillRect(cx-22,h-300,44,130);a.beginPath();a.moveTo(cx-28,h-298);a.lineTo(cx-2,h-452);a.lineTo(cx+28,h-298);a.fill();a.fillRect(cx-3,h-480,3,34);a.fillRect(cx-11,h-470,19,3);
 a.beginPath();a.moveTo(cx+18,h-170);a.lineTo(cx+18,h-222);a.lineTo(cx+36,h-262);a.lineTo(cx+118,h-262);a.lineTo(cx+136,h-222);a.lineTo(cx+136,h-160);a.fill();for(const s of [-20,16])a.fillRect(cx+s,h-322,4,26);
 for(let i=0;i<9;i++)a.fillRect(cx-180+i*17+r()*8,h-128-i*4,5,16)},false);t.wrapS=T.RepeatWrapping;t.minFilter=T.LinearFilter;t.generateMipmaps=false;return t};

// Dense painted foliage for the inside of the hedges, seen between the real leaves.
const foliageTexture=()=>{const t=canvas(256,256,a=>{const r=stream(14);a.fillStyle='#0b120e';a.fillRect(0,0,256,256);for(let i=0;i<900;i++){const k=i/900,x=r()*256,y=r()*256,s=7+r()*9,g=26+k*62+r()*22,turn=r()*TAU;for(const ox of [-256,0,256])for(const oy of [-256,0,256]){if(x+ox<-20||x+ox>276||y+oy<-20||y+oy>276)continue;a.setTransform(Math.cos(turn),Math.sin(turn),-Math.sin(turn),Math.cos(turn),x+ox,y+oy);a.fillStyle=`rgb(${g*.68|0},${g*.92|0},${g*.72|0})`;a.beginPath();a.moveTo(0,0);a.quadraticCurveTo(s*.45,s*.5,0,s*1.3);a.quadraticCurveTo(-s*.45,s*.5,0,0);a.fill();a.fillStyle=`rgba(0,0,0,.28)`;a.beginPath();a.moveTo(0,0);a.quadraticCurveTo(s*.45,s*.5,0,s*1.3);a.fill()}}});t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=4;return t};

// Leaded glass with candlelight behind it.
const windowTexture=()=>canvas(128,256,(a,w,h)=>{const r=stream(77);a.fillStyle='#2a1408';a.fillRect(0,0,w,h);blot(a,64,170,120,'255,176,84',1);blot(a,58,196,60,'255,222,150',.9);
 a.fillStyle='rgba(20,8,4,.5)';a.fillRect(0,0,22,h);a.fillRect(106,0,22,h);for(let y=-1;y<17;y++)for(let x=-1;x<9;x++){a.fillStyle=`rgba(${r()>.5?'255,200,120':'60,20,10'},${r()*.22})`;a.beginPath();a.moveTo(x*16+8,y*16);a.lineTo(x*16+16,y*16+8);a.lineTo(x*16+8,y*16+16);a.lineTo(x*16,y*16+8);a.fill()}
 a.strokeStyle='#0a0705';a.lineWidth=1.6;for(let i=-16;i<32;i++){a.beginPath();a.moveTo(i*16,0);a.lineTo(i*16+h,h);a.moveTo(i*16,0);a.lineTo(i*16-h,h);a.stroke()}});

// ---------------------------------------------------------------- geometry building

// Collects coloured pieces into one mesh. `paint(p,n,ao)` returns a linear [r,g,b].
class Pile{
 constructor(){this.p=[];this.n=[];this.t=[];this.c=[];this.i=[]}
 vertex(p,n,u,v,c){this.p.push(p.x,p.y,p.z);this.n.push(n.x,n.y,n.z);this.t.push(u,v);this.c.push(c[0],c[1],c[2]);return this.p.length/3-1}
 add(geo,matrix,paint){const P=geo.attributes.position,N=geo.attributes.normal,t=geo.attributes.uv,ao=geo.userData.ao,base=this.p.length/3,p=V(),n=V(),nm=matrix&&new T.Matrix3().getNormalMatrix(matrix);
  for(let i=0;i<P.count;i++){p.fromBufferAttribute(P,i);n.fromBufferAttribute(N,i);if(matrix){p.applyMatrix4(matrix);n.applyMatrix3(nm).normalize()}this.vertex(p,n,t?t.getX(i):0,t?t.getY(i):0,paint(p,n,ao?ao[i]:1))}
  if(geo.index)for(const k of geo.index.array)this.i.push(base+k);else for(let k=0;k<P.count;k++)this.i.push(base+k);geo.dispose();return this}
 // Flat convex polygon. With `from`, the winding is chosen so that it faces away from that point.
 poly(points,paint,from){const n=V();for(let k=0;k<points.length;k++){const a=points[k],b=points[(k+1)%points.length];n.x+=(a.y-b.y)*(a.z+b.z);n.y+=(a.z-b.z)*(a.x+b.x);n.z+=(a.x-b.x)*(a.y+b.y)}
  n.normalize();if(from&&n.dot(points[0].clone().sub(from))<0){points=[...points].reverse();n.negate()}
  const ax=Math.abs(n.x),ay=Math.abs(n.y),az=Math.abs(n.z),ids=points.map(p=>ay>ax&&ay>az?this.vertex(p,n,p.x*1.7,p.z*1.7,paint(p,n,1)):ax>az?this.vertex(p,n,p.z,p.y,paint(p,n,1)):this.vertex(p,n,p.x,p.y,paint(p,n,1)));
  for(let k=2;k<ids.length;k++)this.i.push(ids[0],ids[k-1],ids[k]);return this}
 build(){const g=new T.BufferGeometry();for(const [name,data,size] of [['position',this.p,3],['normal',this.n,3],['uv',this.t,2],['color',this.c,3]])g.setAttribute(name,new T.Float32BufferAttribute(data,size));g.setIndex(this.i);return g}
}
// Parametric surface; `closed` joins u=0 to u=1 with continuous normals.
function sheet(rows,cols,fn,{closed=false,tileU=1,tileV=1,flip=false}={}){const p=[],t=[],idx=[],q=V();
 for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){fn(i/cols,j/rows,q);p.push(q.x,q.y,q.z);t.push(i/cols*tileU,j/rows*tileV)}
 for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){const a=j*(cols+1)+i,b=a+1,c=a+cols+1,d=c+1;if(flip)idx.push(a,c,b,b,c,d);else idx.push(a,b,c,b,d,c)}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(t,2));g.setIndex(idx);g.computeVertexNormals();
 if(closed){const n=g.attributes.normal;for(let j=0;j<=rows;j++){const a=j*(cols+1),b=a+cols,v=V(n.getX(a)+n.getX(b),n.getY(a)+n.getY(b),n.getZ(a)+n.getZ(b)).normalize();n.setXYZ(a,...v);n.setXYZ(b,...v)}}
 return g}
// Tapered tube along a polyline. `radius(s,angle)` allows root flares and burls.
function tube(points,radius,sides,tiles=1){const frames=[],side=V(),nrm=V(),tan=V(),q=new T.Quaternion(),prev=V();let len=0;
 points.forEach((p,i)=>{tan.copy(points[Math.min(points.length-1,i+1)]).sub(points[Math.max(0,i-1)]).normalize();
  if(!i)nrm.set(Math.abs(tan.y)>.9?1:0,Math.abs(tan.y)>.9?0:1,0).cross(tan).normalize();else nrm.applyQuaternion(q.setFromUnitVectors(prev,tan));
  if(i)len+=p.distanceTo(points[i-1]);side.crossVectors(tan,nrm);frames.push([p,nrm.clone(),side.clone()]);prev.copy(tan)});
 return sheet(points.length-1,sides,(u,v,out)=>{const [p,a,b]=frames[Math.round(v*(points.length-1))],t=u*TAU,r=radius(v,t);out.copy(p).addScaledVector(a,Math.cos(t)*r).addScaledVector(b,Math.sin(t)*r)},{closed:true,tileU:tiles,tileV:len*1.4})}
const lathe=(profile,seg)=>{const g=new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),seg),u=g.attributes.uv,p=g.attributes.position,around=Math.max(1,Math.round(TAU*Math.max(...profile.map(q=>q[0]))*1.4));for(let i=0;i<u.count;i++)u.setXY(i,u.getX(i)*around,p.getY(i)*1.4);return g};
const place=(x,y,z,yaw=0,s=1)=>new T.Matrix4().compose(V(x,y,z),new T.Quaternion().setFromAxisAngle(UP,yaw),Array.isArray(s)?V(...s):V(s,s,s));
// Orientation whose local +y points along `dir`, spun around it.
const aim=(p,dir,spin,s)=>new T.Matrix4().compose(p,new T.Quaternion().setFromUnitVectors(UP,dir).multiply(new T.Quaternion().setFromAxisAngle(UP,spin)),V(s,s,s));

function chamfer(pile,c,size,b,paint,yaw=0){const half=size.map(v=>v/2),q=new T.Quaternion().setFromAxisAngle(UP,yaw),pt=(s,axis)=>V(...s.map((k,i)=>k*(i===axis?half[i]:half[i]-b))).applyQuaternion(q).add(c),S=[-1,1];
 for(let a=0;a<3;a++){const [m,n]=[(a+1)%3,(a+2)%3],at=(i,j,k,axis)=>{const s=[0,0,0];s[a]=i;s[m]=j;s[n]=k;return pt(s,axis)};
  for(const i of S){pile.poly([at(i,-1,-1,a),at(i,1,-1,a),at(i,1,1,a),at(i,-1,1,a)],paint,c);for(const j of S)pile.poly([at(i,j,-1,a),at(i,j,1,a),at(i,j,1,m),at(i,j,-1,m)],paint,c)}}
 for(const x of S)for(const y of S)for(const z of S)pile.poly([pt([x,y,z],0),pt([x,y,z],1),pt([x,y,z],2)],paint,c)}
// Moulding: a [depth,height] profile swept along a wall. The wall faces cross(u,up).
function moulding(pile,o,u,length,profile,paint,step=3){const n=u.clone().cross(UP),at=(x,[d,y])=>o.clone().addScaledVector(u,x).addScaledVector(n,d).setY(o.y+y),count=Math.max(1,Math.round(length/step));
 for(let k=0;k<count;k++)for(let i=1;i<profile.length;i++){const a=k*length/count,b=(k+1)*length/count;pile.poly([at(a,profile[i-1]),at(b,profile[i-1]),at(b,profile[i]),at(a,profile[i])],paint)}}
// Courses of separate bevelled blocks over a dark mortar bed, with rectangular openings [x0,x1,y0,y1].
function masonry(pile,o,u,width,height,course,block,paint,mortar,seed,holes=[]){const r=stream(seed),n=u.clone().cross(UP),at=(x,y,d)=>o.clone().addScaledVector(u,x).addScaledVector(n,d).setY(o.y+y),rows=Math.round(height/course);
 for(let j=0;j<rows;j++){const y0=j*course,y1=y0+course;let spans=[[0,width]];
  for(const [a,b,lo,hi] of holes)if(lo<y1-.01&&hi>y0+.01)spans=spans.flatMap(([s,e])=>[[s,Math.min(e,a)],[Math.max(s,b),e]].filter(([s,e])=>e-s>.02));
  for(const [s,e] of spans){pile.poly([at(s,y0,0),at(e,y0,0),at(e,y1,0),at(s,y1,0)],mortar);
   for(let x=s,first=j%2;x<e-.02;first=0){let w=block*(.7+r()*.6)*(first?.5:1);if(e-x-w<block*.4)w=e-x;const g=.012,d=.022+r()*.03,b=.03,x0=x+g,x1=x+w-g,a=y0+g,c=y1-g,tone=.78+r()*.4,shade=(p,m,ao)=>paint(p,m,ao*tone);
    const front=[at(x0+b,a+b,d),at(x1-b,a+b,d),at(x1-b,c-b,d),at(x0+b,c-b,d)],back=[at(x0,a,0),at(x1,a,0),at(x1,c,0),at(x0,c,0)];pile.poly(front,shade);for(let k=0;k<4;k++)pile.poly([back[k],back[(k+1)%4],front[(k+1)%4],front[k]],shade);x+=w}}}}

// Weathered stone: broad tone, rain streaks on uprights, moss where water would sit.
const lerp3=(a,b,t)=>[mix(a[0],b[0],t),mix(a[1],b[1],t),mix(a[2],b[2],t)],MOSS=[.075,.105,.040];
const stonePaint=([r,g,b],moss=1,streaks=1)=>(p,n,ao)=>{const a=noise3(p.x*1.1+9,p.y*1.1+40,p.z*1.1+70),f=noise3(p.x*4+30,p.y*4+30,p.z*4+90),drip=noise3(p.x*5+50,p.y*.6+20,p.z*5+80);
 const k=(.74+.38*a+.14*(f-.5))*(.22+.78*ao)*mix(1,.62+.55*drip,streaks*(1-Math.abs(n.y))),m=clamp(moss*(smooth(.3,.95,n.y)*.8+smooth(1.1,0,p.y)*.4)*smooth(.3,.75,a*.6+f*.4)*1.3)*.8;return lerp3([r*k,g*k,b*k],MOSS,m)};

// ---------------------------------------------------------------- sculpture

// Statues are signed-distance figures shrink-wrapped by a grid: every vertex marches inward until it
// meets the surface, which welds arms, hair and drapery together the way a single carved block would.
const blend=(a,b,k)=>{const h=Math.max(k-Math.abs(a-b),0)/k;return Math.min(a,b)-h*h*k*.25};
const carveOut=(a,b,k)=>-blend(-a,b,k);
const ell=(x,y,z,cx,cy,cz,rx,ry,rz)=>{const a=(x-cx)/rx,b=(y-cy)/ry,c=(z-cz)/rz,k=Math.hypot(a,b,c),m=Math.hypot(a/rx,b/ry,c/rz);return m<1e-6?-Math.min(rx,ry,rz):k*(k-1)/m};
const cap=(x,y,z,a,b,ra,rb)=>{const vx=b[0]-a[0],vy=b[1]-a[1],vz=b[2]-a[2],px=x-a[0],py=y-a[1],pz=z-a[2],h=clamp((px*vx+py*vy+pz*vz)/(vx*vx+vy*vy+vz*vz));return Math.hypot(px-vx*h,py-vy*h,pz-vz*h)-mix(ra,rb,h)};
const march=(sdf,ox,oy,oz,dx,dy,dz,far)=>{let t=far;for(let k=0;k<26;k++){const s=sdf(ox+dx*t,oy+dy*t,oz+dz*t);t-=s*.75;if(s<.0015)break}return Math.max(t,.001)};
const table=(rows,y)=>{let i=1;while(i<rows.length-1&&y>rows[i][0])i++;const a=rows[i-1],b=rows[i],t=clamp((y-a[0])/(b[0]-a[0]));return mix(a[1],b[1],t*t*(3-2*t))};
// Wraps a sculpted height field and stores how sunken each vertex is, which paint turns into shade.
function wrapped(rows,cols,ray,sdf,far){const o=V(),d=V(),R=new Float32Array((rows+1)*(cols+1));let k=0;
 const g=sheet(rows,cols,(u,v,out)=>{ray(u,v,o,d);const t=march(sdf,o.x,o.y,o.z,d.x,d.y,d.z,far);R[k++]=t;out.copy(o).addScaledVector(d,t)},{closed:true,tileU:3,tileV:4});
 const w=cols+1,ao=new Float32Array(R.length);for(let j=0;j<=rows;j++)for(let i=0;i<w;i++){let s=0;for(const [a,b] of [[-2,0],[2,0],[0,-2],[0,2],[-1,1],[1,-1],[1,1],[-1,-1]])s+=R[clamp(j+b,0,rows)*w+(i+a+cols)%cols];ao[j*w+i]=clamp(1-(s/8-R[j*w+i])*26,.25,1.15)}
 g.userData.ao=ao;return g}
const ROBE=[[0,.37],[.05,.36],[.3,.29],[.6,.235],[.88,.2],[1.04,.165],[1.14,.15],[1.28,.17],[1.4,.165],[1.5,.1],[1.58,.058],[1.7,.055]];
function robeSDF(pose){return (x,y,z)=>{const a=Math.atan2(x,z),side=x<0?-1:1,X=Math.abs(x);
 // Folds deepen toward the hem; an over-mantle ends in a second, scalloped edge at the thigh.
 const low=smooth(1.1,.15,y),fold=Math.pow(Math.abs(Math.sin(a*5.5+Math.sin(a*3+1)*.7+Math.sin(y*3.4)*.35)),.75),hem=.56+.1*Math.cos(a*2+pose.lean)+.035*Math.sin(a*9);
 let d=(Math.hypot(x,z/.84)-table(ROBE,y))*.86-low*.05*(fold-.45)-.022*smooth(hem-.012,hem+.012,y)*smooth(1.2,1,y)+.012*Math.cos(a*7+y*9)*smooth(.95,1.1,y)*smooth(1.36,1.2,y);
 d=blend(d,ell(x,y,z,0,1.33,.015,.155,.16,.115),.05);d=blend(d,cap(X,y,z,[0,1.45,-.01],[.16,1.43,-.01],.06,.058),.06);
 const arm=side<0?pose.left:pose.right,[elbow,wrist]=arm;
 d=blend(d,cap(X,y,z,[.17,1.42,-.005],elbow,.056,.05),.04);d=blend(d,cap(X,y,z,elbow,wrist,.052,.03),.025);
 if(arm.sleeve)d=blend(d,cap(X,y,z,[elbow[0],elbow[1]-.02,elbow[2]+.03],[elbow[0]-.02,elbow[1]-arm.sleeve,elbow[2]+.02],.045,.062)-.008*Math.sin(y*30+z*40),.03);
 if(arm[2])d=blend(d,cap(X,y,z,wrist,arm[2],.026,.013),.012);
 // Hair falls over both shoulders.
 return blend(d,cap(X,y,z,[.07,1.62,-.02],[.095,1.36,.04],.036,.02)-.004*Math.sin(y*60+x*70),.02)}}
const FACE=(x,y,z)=>{const X=Math.abs(x);let d=ell(x,y,z,0,.02,-.012,.076,.1,.09);d=blend(d,ell(x,y,z,0,-.045,.024,.053,.062,.055),.035);d=blend(d,ell(x,y,z,0,-.092,.062,.02,.016,.018),.02);
 d=carveOut(d,ell(X,y,z,.031,.006,.092,.02,.013,.02),.016);d=blend(d,ell(X,y,z,.031,.003,.07,.015,.01,.012),.004);d=blend(d,cap(X,y,z,[.008,.03,.083],[.048,.027,.066],.009,.006),.012);
 d=blend(d,cap(x,y,z,[0,.026,.084],[0,-.024,.104],.007,.0125),.012);d=blend(d,cap(X,y,z,[0,-.05,.083],[.017,-.051,.077],.0065,.004),.007);return blend(d,cap(x,y,z,[0,-.063,.079],[.001,-.0631,.079],.011,.011),.008)};
function headSDF(hood){return (x,y,z)=>{const a=Math.atan2(x,z);if(hood){const cloth=ell(x,y,z,0,.03,-.03,.118+.004*Math.sin(a*9+y*20),.135,.125),opening=ell(x,y,z,0,-.015,.13,.07,.112,.1);return blend(FACE(x,y,z),carveOut(cloth,opening,.02),.012)}
 // Centre-parted waves gathered into a low knot.
 const hair=ell(x,y,z,0,.038,-.03,.093,.105,.1)-.0045*Math.sin(Math.abs(a)*13-y*55),front=ell(x,y,z,0,-.012,.115,.066+.012*smooth(.08,.02,y),.098,.08);return blend(blend(FACE(x,y,z),carveOut(hair,front,.014),.008),ell(x,y,z,0,.0,-.125,.05,.045,.045)-.004*Math.sin(a*8+y*70),.02)}}
// A feather plate: closed, slightly dished, with a rounded tip.
function plate(root,dir,face,length,width,thick,rows=5){const side=dir.clone().cross(face).normalize();
 return sheet(rows,6,(u,v,out)=>{const a=u*TAU,w=width*Math.sqrt(Math.max(0,1-Math.pow(Math.max(0,v-.55)/.45,2.4)))*(.62+.38*smooth(0,.4,v)),x=Math.cos(a),y=Math.sin(a);out.copy(root).addScaledVector(dir,length*v).addScaledVector(side,x*w*.5).addScaledVector(face,y*thick*(1-.5*v)-x*x*w*.1-.06*length*v*v)},{closed:true,tileU:.4,tileV:length*2,flip:true})}
function statueWing(pile,m,paint,side,broken){const lead=new T.CatmullRomCurve3([V(side*.05,1.36,-.13),V(side*.2,1.68,-.25),V(side*.33,1.92,-.28),V(side*.46,1.86,-.25),V(side*.54,1.62,-.22)]),face=V(side*.12,.05,1).normalize();
 pile.add(tube(lead.getPoints(14),v=>mix(.052,.026,v),7),m,paint);
 for(const [n,from,to,len0,len1,w,depth] of [[13,.1,1,.42,1.16,.105,-.016],[11,.12,.98,.3,.62,.1,.012],[9,.1,.93,.16,.27,.088,.034]])for(let i=0;i<n;i++){const s=i/(n-1);if(broken&&s>.62&&depth<.02)continue;
  const root=lead.getPoint(mix(from,to,s)).addScaledVector(face,depth+.004*(i%2)),dir=V(side*mix(-.12,.2,s),-1,mix(.02,.1,s)).normalize();pile.add(plate(root,dir,face,mix(len0,len1,Math.pow(s,.8)),w,.011,depth>.03?3:4),m,paint)}}
function statue(pile,{x,z,yaw},pose,paint,colliders){const S=1.36,base=1.1,m=place(x,base,z,yaw,S),at=(px,py,pz)=>{const p=V(px,py,pz).applyMatrix4(m);return [p.x,p.y,p.z]};
 for(const [y,h,w,b] of [[.11,.22,1.5,.03],[.27,.1,1.28,.04],[.6,.56,1.02,.035],[.93,.1,1.16,.04],[1.03,.14,1.3,.03]])chamfer(pile,V(x,y,z),[w,h,w],b,paint,yaw);
 for(let k=0;k<4;k++){const a=yaw+k*Math.PI/2;chamfer(pile,V(x+Math.sin(a)*.515,.6,z+Math.cos(a)*.515),[.62,.36,.03],.012,paint,a)}
 // More columns face the front, where the hands and face need them.
 const spin=u=>{const f=(u-.5)*TAU;return f-.42*Math.sin(f)};
 pile.add(wrapped(68,52,(u,v,o,d)=>{const a=spin(u),y=1.64*v;o.set(0,y,.012*y);d.set(Math.sin(a),0,Math.cos(a))},robeSDF(pose),.62),m,paint);
 const head=new T.Matrix4().makeRotationFromEuler(new T.Euler(pose.head[0],pose.head[1],pose.head[2])).setPosition(0,1.71,.035);
 pile.add(wrapped(42,44,(u,v,o,d)=>{const a=spin(u),e=(v-.5)*Math.PI,c=Math.cos(e);o.set(0,-.005,0);d.set(Math.sin(a)*c,Math.sin(e),Math.cos(a)*c)},headSDF(pose.hood),.3),m.clone().multiply(head),paint);
 for(const side of [-1,1])statueWing(pile,m,paint,side,pose.broken===side);
 colliders.push({kind:'statue',type:'box',c:[x,.55,z],h:[.6,.55,.6],yaw},{kind:'statue',type:'capsule',a:at(0,.12,0),b:at(0,.95,0),r:.36},{kind:'statue',type:'capsule',a:at(-.09,1.3,0),b:at(.09,1.3,0),r:.22},{kind:'statue',type:'sphere',c:at(0,1.72,.03),r:.15},
  ...[-1,1].map(s=>({kind:'statue',type:'box',c:at(s*.33,1.25,-.22),h:[.31,.86,.06],yaw})))}
const PRAYING={lean:.4,head:[.36,.08,0],left:[[.215,1.15,.1],[.026,1.33,.215],[.011,1.49,.2]],right:[[.215,1.15,.1],[.026,1.33,.215],[.011,1.49,.2]]};PRAYING.left.sleeve=PRAYING.right.sleeve=.3;
const MOURNING={lean:2.2,hood:true,broken:1,head:[.5,-.3,.12],left:[[.21,1.16,.07],[.0,1.3,.17],[-.06,1.35,.165]],right:[[.225,1.13,-.01],[.2,.9,.12],[.17,.8,.15]]};MOURNING.left.sleeve=.24;MOURNING.right.sleeve=.2;

// ---------------------------------------------------------------- trees and small plants

function growTree(bark,[x,z,h],k,limbs,colliders){const count=k===6||k===14||k===17?5:7;const r=stream(900+k*37),p1=r()*TAU,p2=r()*TAU,thick=.13+h*.017,tint=.8+r()*.35;
 const paint=(p,n,ao)=>{const a=noise3(p.x*3+40,p.y*1.2+9,p.z*3+90),m=smooth(1.6,0,p.y)*smooth(.35,.7,noise3(p.x*4+60,p.y*4+10,p.z*4+20))*.8;return lerp3([.30*tint*(.6+.7*a)*ao,.27*tint*(.6+.7*a)*ao,.235*tint*(.6+.7*a)*ao],MOSS,m)};
 const limb=(pts,r0,r1,sides,flare=0)=>{bark.add(tube(pts,(v,a)=>mix(r0,r1,Math.pow(v,.8))*(1+flare*Math.exp(-v*h*3.6)*(1.1+.55*Math.sin(a*5+p1)))*(1+.09*Math.sin(v*23+a*2+p2)),sides,Math.max(1,Math.round(r0*12))),null,paint);for(let i=1;i<pts.length;i++)limbs.push([pts[i-1],pts[i],mix(r0,r1,i/pts.length)])};
 const trunk=[];for(let i=0;i<=15;i++){const s=i/15;const g=smooth(0,.3,s)*.21;trunk.push(V(x+.25*s+(Math.sin(s*8.5+p1)-Math.sin(p1))*g,-.06+(h+.06)*s,z+(Math.cos(s*7.1+p2)-Math.cos(p2))*g))}
 limb(trunk,thick,.02,8,.9);for(let i=0;i<3;i++)colliders.push({kind:'trunk',type:'capsule',a:[...trunk[i*4]],b:[...trunk[i*4+4]],r:+mix(thick,.06,i*.27+.1).toFixed(3)});
 // Branches rise, tire and droop; the last joints curl in on themselves.
 const reach=(from,dir,len,r0,sides,depth,curl)=>{const n=depth===2?8:depth?4:2,pts=[from.clone()],d=dir.clone(),p=from.clone(),bend=(r()-.5)*.5,axis=V(-d.z,.4*(r()-.5),d.x).normalize();
  for(let i=1;i<=n;i++){const s=i/n;d.applyAxisAngle(UP,bend/n*4);d.y+=(depth===2?mix(.2,-.2,s):mix(.12,-.1,s))+(r()-.5)*.26;d.x+=(r()-.5)*.3;d.z+=(r()-.5)*.3;d.normalize();p.addScaledVector(d,len/n);pts.push(p.clone());if(depth===2?i>2&&i%2&&i<n+1:depth===1&&i>1&&i<n)reach(p,d.clone().applyAxisAngle(UP,(i%2?1:-1)*(.7+r()*.6)).setY(d.y+.2+r()*.35).normalize(),len*(depth===2?.42:.5)*(.75+r()*.5),r0*mix(.62,.3,s),3,depth-1,depth===2&&r()<.6)}
  if(curl)for(let i=0;i<5;i++){d.applyAxisAngle(axis,.8);p.addScaledVector(d,len*.08*(1-i*.1));pts.push(p.clone())}
  limb(pts,r0,Math.min(.007,r0*.4),sides);return pts};
 for(let b=0;b<count;b++){const y=1+b*(h-1.35)/(count-.4),a=b*2.4+k,i=(y+.06)/(h+.06)*15,at=trunk[Math.floor(i)].clone().lerp(trunk[Math.floor(i)+1],i%1),len=(1.75-b*.15)*(.85+r()*.35),pts=reach(at,V(Math.cos(a),.5,Math.sin(a)).normalize(),len,mix(.07,.04,b/count),5,2,b%2===0);
  for(const [i,j,rad] of [[0,4,.055],[4,8,.035]])colliders.push({kind:'branch',type:'capsule',a:[...pts[i]],b:[...pts[j]],r:rad})}}

// Leaf outline in the local xy plane: base at the origin, tip at y=1, folded along the midrib.
function leafShape(half,fold=.08,droop=.12){const c=V(0,.4,fold),bend=p=>p.setZ(p.z-droop*p.y*p.y),outline=[...half.map(([x,y])=>V(x,y,0)),...half.slice(1,-1).reverse().map(([x,y])=>V(-x,y,0))].map(bend),pos=[],idx=[];bend(c);pos.push(...c);outline.forEach(p=>pos.push(...p));for(let i=0;i<outline.length;i++)idx.push(0,i+1,(i+1)%outline.length+1);
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(idx);g.computeVertexNormals();return g}
// `shade(position)` bakes a grey ramp into the parts so that clusters darken toward their heart.
const merge=(parts,shade)=>{const pos=[],nor=[],idx=[];for(const g of parts){const b=pos.length/3;pos.push(...g.attributes.position.array);nor.push(...g.attributes.normal.array);for(const i of g.index.array)idx.push(b+i)}const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('normal',new T.Float32BufferAttribute(nor,3));g.setAttribute('color',new T.Float32BufferAttribute(Array.from(pos,(_,i)=>shade(pos[i-i%3],pos[i-i%3+1],pos[i-i%3+2])),3));g.setIndex(idx);return g};
const blade=(w,fold,droop)=>{const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute([0,0,0,w,.42,fold,0,1,-droop,-w,.42,fold],3));g.setAttribute('normal',new T.Float32BufferAttribute([0,.1,1,.35,.1,.93,0,.3,.95,-.35,.1,.93],3));g.setIndex([0,1,2,0,2,3]);return g};
const IVY=[[0,0],[.42,-.06],[.3,.3],[.36,.64],[0,1]],OVAL=[[0,0],[.2,.28],[.17,.66],[0,1]];
const sprigGeometry=()=>{const r=stream(3);return merge(Array.from({length:10},(_,i)=>blade(.2,.06,.22).scale(.62,.62+r()*.2,.62).rotateX(.25+i*.125+r()*.3).rotateY(i*2.4+r()*.5).translate(0,.55-i*.06,0)),(x,y,z)=>mix(.4,1.25,clamp(Math.hypot(x,z)*1.5)))};
const tuftGeometry=()=>{const r=stream(8),pos=[],nor=[],idx=[];for(let i=0;i<7;i++){const a=i*2.4+r(),lean=.10+r()*.5,w=.016+r()*.013,h=.45+r()*.55,c=Math.cos(a),s=Math.sin(a),o=.22*r(),b=pos.length/3;for(const [f,k] of [[0,1],[.55,.7]])for(const e of [-1,1])pos.push(c*(o+lean*f*f)-s*w*k*e,h*f,s*(o+lean*f*f)+c*w*k*e);pos.push(c*(o+lean),h*.96,s*(o+lean));for(let j=0;j<5;j++)nor.push(c*.35,.9,s*.35);idx.push(b,b+1,b+2,b+1,b+3,b+2,b+2,b+3,b+4)}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('normal',new T.Float32BufferAttribute(nor,3));g.setIndex(idx);return g};
// Seven arching fronds with paired leaflets that shrink toward a curled tip.
const fernGeometry=()=>{const parts=[];for(let f=0;f<6;f++){const a=f*TAU/6+(f%2)*.25,out=.8+(f%3)*.14,at=s=>V(Math.cos(a)*out*s,.85*Math.sin(s*2.25)*(1-.18*s),Math.sin(a)*out*s),side=V(-Math.sin(a),0,Math.cos(a));
  parts.push(tube([0,.3,.6,1].map(at),v=>.016*(1-v*.8),3).deleteAttribute('uv'));
  for(let i=1;i<10;i++){const s=.1+i*.094,p=at(s),t=at(s+.03).sub(p).normalize(),len=.3*Math.sin(Math.PI*(.12+s*.85));for(const e of [-1,1]){const d=side.clone().multiplyScalar(e).addScaledVector(t,.45).setY(-.12).normalize(),n=t.clone().cross(d).multiplyScalar(-e).normalize(),w=t.clone().multiplyScalar(.054),g=new T.BufferGeometry(),tip=p.clone().addScaledVector(d,len).addScaledVector(n,-.03),mid=p.clone().addScaledVector(d,len*.4);
   g.setAttribute('position',new T.Float32BufferAttribute([...p,...mid.clone().add(w),...tip,...mid.clone().sub(w)],3));g.setAttribute('normal',new T.Float32BufferAttribute([...n,...n,...n,...n],3));g.setIndex([0,1,2,0,2,3]);parts.push(g)}}}return merge(parts,(x,y,z)=>mix(.45,1.2,clamp(Math.hypot(x,z)*1.1)))};
// One rose: three whorls of cupped petals whose lips roll outward, around a closed heart.
function rose(pile,center,dir,size,open,tone,r){const m=aim(center,dir,r()*TAU,size),small=size<.3,paint=(p,n,ao)=>{const k=ao*(.82+.3*noise3(p.x*9,p.y*9,p.z*9));return [tone[0]*k,tone[1]*k*mix(.8,1,ao),tone[2]*k*mix(.76,1,ao)]};
 for(const [n,r0,len,lean,ao] of small?[[5,.06,.62,1.15,1],[4,.045,.54,.66,.88],[2,.015,.44,.18,.7]]:[[5,.07,.62,1.3,1],[5,.055,.58,.92,.96],[4,.04,.52,.56,.86],[3,.015,.44,.18,.7]]){const rad=[r0],up=[0];for(let j=0;j<4;j++){const v=(j+.5)/4,tilt=lean*open*(.3+.75*v)+smooth(.6,1,v)*.85*lean;rad.push(rad[j]+Math.sin(tilt)*len/4);up.push(up[j]+Math.cos(tilt)*len/4)}
  for(let i=0;i<n;i++){const a=i*TAU/n+n*1.3+lean*2,k=.92+r()*.16,g=sheet(4,2,(u,v,out)=>{const e=u*2-1,j=Math.round(v*4),w=.56*len*Math.pow(Math.sin(Math.PI*(.10+.68*v)),.7),cup=e*e*w*(.62-.28*lean*v);out.set(e*w,up[j]*k+cup*.22,rad[j]*k-cup).applyAxisAngle(UP,a)});g.userData.ao=Array.from({length:15},(_,j)=>ao*mix(.6,1.08,Math.floor(j/3)/4));pile.add(g,m,paint)}}
 for(let i=0;i<5;i++)pile.add(leafShape(OVAL).scale(.2,.42,.3).rotateX(1.75).rotateY(i*TAU/5),m,()=>[.03,.055,.03])}

// ---------------------------------------------------------------- shaders

const uniforms={uTime:{value:0},uMoon:{value:MOON},uNoise:{value:null},uHorizon:{value:null},uMoonMap:{value:null}};
const MOON_TINT='vec3(.66,.80,.90)';
// Adds the moon to a lit material: diffuse, a little light through leaves, and a silver edge when backlit.
// `dim` holds back the one real lamp so that the moon, not a teal floodlight, models the garden.
function moonlit(material,{fill=.5,rim=.5,through=0,sway=0,ground=false,upright=false,dim=.6}={}){const f=x=>x.toFixed(3);
 material.onBeforeCompile=s=>{Object.assign(s.uniforms,uniforms);if(ground)s.uniforms.uBake=ground;
  s.vertexShader=s.vertexShader.replace('#include <common>',`#include <common>\nuniform float uTime;${ground?'varying vec2 vBake;':''}`).replace('#include <begin_vertex>',`#include <begin_vertex>
${ground?'vBake=vec2((position.x+12.)/24.,(position.z+28.)/16.);':''}${sway?`{vec3 w=instanceMatrix[3].xyz;float k=position.y*position.y*${f(sway)};transformed.x+=k*(sin(uTime*1.1+w.x*.9+w.z*.7)+.4*sin(uTime*2.7+w.z*3.1));transformed.z+=k*.7*cos(uTime*.9+w.z*1.3+w.x*2.);}`:''}`);
  s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>\nuniform vec3 uMoon;${ground?'uniform sampler2D uBake;varying vec2 vBake;uniform sampler2D uNoise;':''}`);
  if(ground)s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
vec3 bake=texture2D(uBake,vBake).rgb;float tuft=texture2D(uNoise,vBake*vec2(3.,2.)).r;
diffuseColor.rgb=mix(diffuseColor.rgb,vec3(dot(diffuseColor.rgb,vec3(.35,.5,.15)))*vec3(.62,.86,.52),bake.b*smoothstep(.3,.7,tuft)*.75)*mix(.22,1.,bake.g)*mix(1.25,1.,bake.b);`);
  s.fragmentShader=s.fragmentShader.replace('#include <lights_fragment_end>',`#include <lights_fragment_end>\nreflectedLight.directDiffuse*=${f(dim)};`);
  // Grass is lit as the lawn it belongs to, not as separate blades with a dark back.
  if(upright)s.fragmentShader=s.fragmentShader.replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\nnormal=normalize(vNormal);');
  s.fragmentShader=s.fragmentShader.replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
{vec3 ml=normalize((viewMatrix*vec4(uMoon,0.)).xyz),me=normalize(vViewPosition);float lit=dot(normal,ml),edge=pow(max(0.,1.-abs(dot(normal,me))),3.)*smoothstep(-.5,.7,dot(-me,ml));
lit=(max(lit,0.)+max(-lit,0.)*${f(through)})*${f(fill)}${ground?'*bake.r':''};totalEmissiveRadiance+=diffuseColor.rgb*${MOON_TINT}*(lit+edge*${f(rim)});}`)};
 material.customProgramCacheKey=()=>`moonlit ${fill} ${rim} ${through} ${sway} ${!!ground} ${upright} ${dim}`;return material}

const SKY=`uniform float uTime;uniform vec3 uMoon;uniform sampler2D uNoise,uHorizon;const vec3 GLOW=vec3(.40,.56,.58);
vec3 skyBase(vec3 d,out float cloud){float h=max(d.y,0.),m=max(dot(d,uMoon),0.);
 vec3 c=mix(vec3(.030,.060,.064),vec3(.0030,.0085,.0150),pow(h,.5));c+=GLOW*(pow(m,4.)*.030+pow(m,30.)*.085+pow(m,260.)*.24);
 vec2 p=d.xz/(h+.24);float n=texture2D(uNoise,p*vec2(.045,.075)+vec2(uTime*.0016,uTime*.0006)).r*.6+texture2D(uNoise,p*vec2(.11,.19)+vec2(uTime*.0032,.3)).g*.4;
 cloud=smoothstep(.42,.80,n)*smoothstep(.0,.22,h);vec3 lit=vec3(.016,.030,.034)+GLOW*(pow(m,3.)*.045+pow(m,20.)*.20);return mix(c,lit,cloud*.85);}
vec3 land(vec3 d,vec3 c){float az=atan(d.x,-d.z),e=asin(clamp(d.y,-1.,1.));vec3 s=texture2D(uHorizon,vec2(az*.4774648+.5,clamp(e/.47,.004,.998))).rgb;
 float once=step(abs(az+.02),1.047);float low=1.-smoothstep(-.02,.24,e);vec3 haze=vec3(.030,.056,.058);
 c=mix(c,mix(vec3(.012,.026,.029),haze,low),s.r*.62);c=mix(c,mix(vec3(.0085,.018,.021),haze,low*.8),s.b*once*.85);c=mix(c,mix(vec3(.0035,.0085,.0095),haze*.7,low*.7),s.g*.92);
 return mix(c,haze,1.-smoothstep(-.10,.05,e));}`;
const FRAME_END='\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';
function skyMaterial(){const x=V().crossVectors(UP,MOON).normalize(),y=V().crossVectors(MOON,x);
 return new T.ShaderMaterial({side:T.BackSide,depthWrite:false,uniforms:{...uniforms,uX:{value:x},uY:{value:y}},vertexShader:'varying vec3 vD;void main(){vD=position;vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position=vec4(p.xy,p.w*.99999,p.w);}',
 fragmentShader:`varying vec3 vD;uniform vec3 uX,uY;uniform sampler2D uMoonMap;${SKY}
vec3 hash(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yxz+33.33);return fract((q.xxy+q.yzz)*q.zyx);}
// One possible star per cell, kept clear of the cell edges so neighbours need no lookup.
float stars(vec3 d,float scale,float rare){vec3 a=abs(d);vec2 p=a.y>max(a.x,a.z)?d.xz/a.y:a.x>a.z?d.zy/a.x+7.*sign(d.x):d.xy/a.z+19.*sign(d.z);p=p*scale+400.;vec3 h=hash(floor(p));float r=length(fract(p)-.25-.5*h.xy),w=max(fwidth(p.x)+fwidth(p.y),.001);w=min(w,.25);
 return step(rare,h.z)*(1.-smoothstep(w*.12,w*(.42+.5*h.x),r))*(.2+.8*h.x*h.x*h.x)*(.72+.28*sin(uTime*(1.+3.*h.y)+h.x*40.));}
void main(){vec3 d=normalize(vD);float cloud;vec3 c=skyBase(d,cloud);float veil=1.-cloud*.92;
 if(d.y>0.)c+=vec3(.82,.92,1.)*(stars(d,26.,.80)+stars(d,55.,.83)*.45)*veil*smoothstep(.05,.4,d.y);
 vec2 q=vec2(dot(d,uX),dot(d,uY))/.062;float r=length(q);
 if(r<1.1&&dot(d,uMoon)>0.){float z=sqrt(max(0.,1.-r*r)),tone=texture2D(uMoonMap,vec2(-q.x,q.y)*.5+.5).r,lit=smoothstep(-.08,.42,dot(vec3(q,z),normalize(vec3(.50,.20,.84))));
  vec3 disc=vec3(1.28,1.36,1.26)*mix(.12,1.,pow(tone,1.5))*mix(.07,1.,lit)*(.72+.28*z);c=mix(c,disc*(1.-cloud*.5)+c*.6,1.-smoothstep(1.-fwidth(r)*1.5,1.,r));}
 gl_FragColor=vec4(land(d,c),1.);${FRAME_END}}`})}

const DROPS=8;
function waterMaterial(own){return new T.ShaderMaterial({transparent:true,depthWrite:false,fog:true,uniforms:{...T.UniformsUtils.clone(T.UniformsLib.fog),...uniforms,...own},
 vertexShader:'#include <common>\n#include <fog_pars_vertex>\nvarying vec3 vW;void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;vec4 mvPosition=viewMatrix*w;gl_Position=projectionMatrix*mvPosition;\n#include <fog_vertex>\n}',
 fragmentShader:`#include <common>\n#include <fog_pars_fragment>\nvarying vec3 vW;uniform vec4 uDrops[${DROPS}];uniform vec3 uDancer;${SKY}
void main(){vec2 p=vW.xz,s=(texture2D(uNoise,p*.17+vec2(uTime*.010,uTime*.006)).rg-.5)*.10+(texture2D(uNoise,p*.46-vec2(uTime*.016,-uTime*.009)).gr-.5)*.075;
 for(int i=0;i<${DROPS};i++){vec4 k=uDrops[i];if(k.w<=0.)continue;vec2 d=p-k.xy;float r=length(d),front=k.z*.85,x=r-front;s+=d/max(r,.04)*cos(x*30.)*exp(-x*x*22.)*k.w*exp(-k.z*1.05)*.55;}
 vec2 d=p-uDancer.xy;float r=length(d);s+=d/max(r,.05)*sin(r*9.-uTime*2.6)*.10*exp(-r*.75)*uDancer.z*smoothstep(.1,.7,r);
 vec3 n=normalize(vec3(-s.x,1.,-s.y)),v=normalize(cameraPosition-vW),q=reflect(-v,n);q.y=abs(q.y)+.02;q=normalize(q);
 float f=.04+.96*pow(max(0.,1.-max(dot(n,v),0.)),4.),cloud;vec3 sky=land(q,skyBase(q,cloud));
 vec3 c=mix(vec3(.0035,.0125,.0135),vec3(.010,.032,.030),texture2D(uNoise,p*.09).g);c=mix(c,sky*1.35,f);
 // Glitter path: a tall lobe toward the moon, broken into sparks by the finest noise.
 vec2 m=normalize(uMoon.xz);float along=dot(normalize(-v.xz+s*2.4),m),lift=q.y-uMoon.y,spark=texture2D(uNoise,p*vec2(3.1,4.3)+vec2(uTime*.05,-uTime*.037)).b*texture2D(uNoise,p*vec2(5.3,7.7)-vec2(uTime*.041,uTime*.06)).b;
 c+=GLOW*(pow(max(along,0.),90.)*(.10+1.9*pow(min(spark*1.9,1.),4.)*smoothstep(.5,3.,distance(cameraPosition,vW)))*(1.-smoothstep(.0,.9,abs(lift)))+pow(max(dot(q,uMoon),0.),700.)*2.2);
 float edge=length(p-vec2(${POND.x.toFixed(1)},${POND.z.toFixed(1)})),weed=smoothstep(.60,.66,texture2D(uNoise,p*.23+.4).r*.7+texture2D(uNoise,p*1.3).b*.22+smoothstep(2.4,3.8,edge)*.16);
 c=mix(c,vec3(.020,.036,.016)*(.6+texture2D(uNoise,p*3.).b),weed*.8);c*=mix(1.,.35,smoothstep(3.25,3.8,edge));
 gl_FragColor=vec4(c,1.);${FRAME_END}#include <fog_fragment>\n}`})}

// The dancer. `part` 0 is the body, 1 the gown and 2 the veil; the last two are computed here from
// (angle, fall) so the cloth has true normals while it moves. Drawn once more, mirrored, in the pond.
function ghostMaterial(own){return new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor,uniforms:{...uniforms,...own},
 vertexShader:`attribute float part;attribute float flow;uniform float uTime,uMirror;varying vec3 vN,vE,vW;varying float vFall,vBody;
vec3 cloth(float a,float v,float k){float s=uTime*.9;
 if(k<1.5){float r=mix(.115,1.02,pow(v,1.25)),f=.5+.5*sin(a*8.+sin(a*3.+1.)*1.4),g=.5+.5*sin(a*17.+v*3.);r*=1.+(.20*f+.05*g)*smoothstep(.04,1.,v);
  r+=v*v*(.13*sin(a*2.-s+v*3.5)+.06*sin(a*5.+s*1.6-v*7.));float y=mix(1.36,-.02,v)+.06*v*v*sin(a*3.+s*1.2);a+=.55*v*v+.06*sin(s+v*3.);return vec3(cos(a)*r,y,sin(a)*r*.92);}
 float w=v*v,r=mix(.135,.30,smoothstep(0.,.32,v))+.62*w+.07*w*sin(a*7.+v*4.-s*1.8),y=mix(2.47,.30,v)+.10*w*sin(a*3.+s);if(v<.12)r*=sqrt(max(v,.0)/.12)*.98+.02;
 return vec3(sin(a)*r+.16*w*sin(s*.8+v*4.),y+.02,-cos(a)*r-.03-.42*w-.10*w*sin(s*1.3-v*6.+a));}
void main(){vec3 p=position,n=normal;vFall=0.;vBody=part<.5?1.-min(flow*2.,1.):0.;if(part>.5){float a=p.x,v=p.y,e=.02;p=cloth(a,v,part);n=normalize(cross(cloth(a+e,v,part)-p,cloth(a,v+e,part)-p));vFall=v;}
 else{float w=flow;p.x+=.10*w*sin(uTime*1.2+p.y*3.);p.z+=.08*w*cos(uTime*.9+p.y*4.);vFall=w*.7;}
 float b=smoothstep(.9,2.4,p.y);p.x+=b*.07*sin(uTime*.55);p.z+=b*.05*sin(uTime*.41+1.);
 if(uMirror>.5)p.x+=.05*sin(p.y*9.+uTime*1.9);vec4 w=modelMatrix*vec4(p,1.);vW=w.xyz;vN=normalize(mat3(modelMatrix)*n);vE=cameraPosition-w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
 fragmentShader:`uniform float uTime,uFade,uMirror;uniform vec3 uMoon;uniform sampler2D uNoise;varying vec3 vN,vE,vW;varying float vFall,vBody;
void main(){if((vW.y-${POND.y.toFixed(3)})*(1.-2.*uMirror)<0.)discard;float dist=length(vE);vec3 e=vE/dist,n=normalize(vN);float face=abs(dot(n,e)),edge=pow(max(0.,1.-face),1.7),back=pow(max(dot(-e,uMoon),0.),3.),weave=texture2D(uNoise,vW.xy*.9+vec2(0.,uTime*.03)).g;
 float a=mix(.075+.58*edge,.30+.22*edge,vBody)*(1.-.68*vFall*vFall)*(.5+.75*weave)*uFade*exp(-dist*dist*.0004)*smoothstep(.25,.9,dist);
 vec3 c=mix(vec3(.16,.22,.23),vec3(.62,.70,.68),edge)*(.72+back*.6+.3*max(dot(n,uMoon),0.));
 gl_FragColor=vec4(c*a,a*.5);${FRAME_END}}`})}
function ghostGeometry(){const pile=new Pile(),flow=[],part=[],none=()=>[1,1,1],mark=(k,w=()=>0)=>{for(let i=part.length;i<pile.p.length/3;i++){part.push(k);flow.push(w(pile.p[i*3],pile.p[i*3+1],pile.p[i*3+2]))}};
 const loft=[[1.30,.118,.095,0],[1.42,.125,.10,.005],[1.58,.155,.118,.015],[1.72,.17,.115,.012],[1.83,.185,.09,0],[1.89,.12,.07,-.005],[1.94,.056,.056,0],[2.04,.05,.052,.01],[2.09,.062,.078,.025],[2.18,.092,.112,.02],[2.28,.098,.12,.005],[2.38,.075,.095,0],[2.44,.012,.016,0]];
 const col=c=>new T.CatmullRomCurve3(loft.map(l=>V(l[c],0,0))),[ys,xs,zs,os]=[0,1,2,3].map(col);
 pile.add(sheet(30,20,(u,v,out)=>{const a=u*TAU;out.set(Math.cos(a)*Math.max(.004,xs.getPoint(v).x),ys.getPoint(v).x,Math.sin(a)*Math.max(.004,zs.getPoint(v).x)+os.getPoint(v).x)},{closed:true}),null,none);
 // One arm curves overhead, the other opens to the side; a length of sleeve trails from each.
 for(const pts of [[V(.16,1.82,0),V(.36,2.0,.05),V(.42,2.32,.10),V(.27,2.62,.13),V(.12,2.74,.14)],[V(-.16,1.82,0),V(-.42,1.76,.06),V(-.68,1.74,.17),V(-.90,1.86,.23),V(-1.03,1.89,.27)]]){const c=new T.CatmullRomCurve3(pts);pile.add(tube(c.getPoints(16),v=>table([[0,.05],[.45,.036],[.78,.021],[.88,.028],[1,.006]],v),8),null,none);mark(0);
  pile.add(sheet(8,10,(u,v,out)=>{out.copy(c.getPoint(.12+u*.7));out.y-=v*(.18+.55*Math.sin(u*Math.PI)*(.6+.4*u));out.x*=1+.06*v;out.z+=.05*Math.sin(u*14)*v-.12*v}),null,none);mark(0,(x,y)=>clamp((c.points[2].y+.1-y)*1.1))}
 // Cloth vertices carry parameters, not positions.
 for(const [k,rows,cols,a0,a1] of [[1,22,76,0,TAU],[2,20,34,-2.0,2.0]]){pile.add(sheet(rows,cols,(u,v,out)=>out.set(mix(a0,a1,u),v,0)),null,none);mark(k)}
 const g=pile.build();for(const n of ['uv','color'])g.deleteAttribute(n);g.setAttribute('part',new T.Float32BufferAttribute(part,1));g.setAttribute('flow',new T.Float32BufferAttribute(flow,1));g.boundingSphere=new T.Sphere(V(0,1.3,0),2.2);return g}

// Camera-facing cards of drifting noise that hug the ground.
function createMist(count=36){const r=stream(61),c=[],k=[],idx=[];for(let i=0;i<count;i++){const x=-10.5+r()*21,z=-15-r()*12,w=2.4+r()*2.6,h=.55+r()*.75,s=r();for(const [a,b] of [[-1,0],[1,0],[1,1],[-1,1]]){c.push(x,z,w,h);k.push(a,b,s)}idx.push(...[0,1,2,0,2,3].map(j=>i*4+j))}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(k,3));g.setAttribute('card',new T.Float32BufferAttribute(c,4));g.setIndex(idx);g.boundingSphere=new T.Sphere(V(0,.5,-21),14);
 return new T.Mesh(g,new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms,vertexShader:`attribute vec4 card;uniform float uTime;varying vec3 vK;varying float vFade;
void main(){vec3 c=vec3(card.x+sin(uTime*.05+position.z*40.)*1.2,-.02,card.y),e=cameraPosition-c;float d=length(e.xz);vec2 side=vec2(e.z,-e.x)/max(d,.001);vec3 w=c+vec3(side.x*position.x*card.z,position.y*card.w,side.y*position.x*card.z);vK=position;vFade=smoothstep(1.6,4.5,d)*smoothstep(34.,18.,d);gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
 fragmentShader:`uniform float uTime;uniform sampler2D uNoise;varying vec3 vK;varying float vFade;void main(){vec2 p=vec2(vK.x*.30+vK.z*7.,vK.y*.22+vK.z*3.);float n=texture2D(uNoise,p+vec2(uTime*.012,0.)).r*.65+texture2D(uNoise,p*2.1-vec2(uTime*.017,uTime*.004)).g*.35;
 float a=smoothstep(.28,.85,n)*smoothstep(1.,.25,abs(vK.x))*smoothstep(0.,.22,vK.y)*smoothstep(1.,.3,vK.y)*vFade*.52;gl_FragColor=vec4(vec3(.105,.165,.172),a);${FRAME_END}}`}))}

// Fireflies wander and blink; the same points draw the votive flames (seed.w = 1).
function createSparks(glow,candles){const r=stream(19),p=[],s=[],add=(x,y,z,flame)=>{p.push(x,y,z);s.push(r(),r(),r(),flame)};
 for(let i=0;i<34;i++){const q=PATH.getPoint(r());add(q.x+(r()-.5)*3.4,.25+r()*1.3,q.z+(r()-.5)*1.6,0)}
 for(let i=0;i<22;i++){const a=r()*TAU,d=2.5+r()*3;add(POND.x+Math.cos(a)*d,.3+r()*1.3,POND.z+Math.sin(a)*d,0)}for(let i=0;i<20;i++)add((r()>.5?1:-1)*(6.5+r()*3),.4+r()*2.4,-14-r()*12,0);
 for(const c of candles)add(...c,1);
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('seed',new T.Float32BufferAttribute(s,4));const own={uGlow:{value:glow},uPixels:{value:400}};
 const points=new T.Points(g,new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms:{...uniforms,...own},vertexShader:`attribute vec4 seed;uniform float uTime,uPixels;varying vec3 vC;
void main(){vec3 p=position;float f=seed.w,t=uTime*(.22+.2*seed.x);p+=(1.-f)*vec3(sin(t+seed.y*40.)*.9,sin(t*1.7+seed.z*30.)*.32,cos(t*.8+seed.x*50.)*.9);
 float blink=mix(smoothstep(.15,.95,sin(uTime*(.7+seed.y)+seed.z*40.)),.82+.10*sin(uTime*11.+seed.x*30.)+.08*sin(uTime*17.+seed.y*9.),f);vC=mix(vec3(.85,1.,.35),vec3(1.,.62,.26),f)*blink;
 vec4 m=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*m;gl_PointSize=clamp(uPixels*projectionMatrix[1][1]*mix(.12,.42,f)/max(.2,-m.z),1.5,90.)*step(.001,blink);}`,
 fragmentShader:`uniform sampler2D uGlow;varying vec3 vC;void main(){vec2 q=gl_PointCoord;float g=texture2D(uGlow,q).a;gl_FragColor=vec4(vC*g*1.3+vec3(.8,.7,.45)*smoothstep(.75,1.,g)*length(vC),g);${FRAME_END}}`}));
 const size=new T.Vector2();points.onBeforeRender=q=>{const target=q.getRenderTarget();own.uPixels.value=(target?target.height:q.getDrawingBufferSize(size).y)*.5};return points}

// ---------------------------------------------------------------- the crow

// A pose moves the same feathers; vertex order never changes, so poses become morph targets.
function crowPose(pile,{spread=0,lift=0,hand=0}){const r=stream(12),ink=(k=1,sheen=0)=>(p,n,ao)=>{const s=noise3(p.x*22+50,p.y*22+50,p.z*14+50);return [(.021+.012*s)*k*ao,(.023+.015*s+sheen*.010)*k*ao,(.031+.022*s+sheen*.024)*k*ao]};
 const spine=[[-.47,.475,.035,.03],[-.38,.49,.075,.06],[-.26,.525,.118,.105],[-.1,.565,.152,.148],[.06,.60,.168,.172],[.19,.665,.152,.160],[.28,.745,.118,.122],[.335,.825,.092,.098],[.36,.885,.07,.078]],curve=new T.CatmullRomCurve3(spine.map(s=>V(0,s[1],s[0]))),wide=new T.CatmullRomCurve3(spine.map(s=>V(s[2],s[3],0))),o=V(),t=V(),w=V();
 // Overlapping breast feathers: a scalloped ripple along the body.
 pile.add(sheet(34,20,(u,v,out)=>{curve.getPoint(v,o);curve.getTangent(v,t);wide.getPoint(v,w);const a=u*TAU,row=v*17,s=1+.045*((row%1)-.5)*Math.abs(Math.cos(a*10+Math.floor(row)*Math.PI/2))*smooth(0,.1,v)*smooth(1,.9,v),end=smooth(0,.03,v)*smooth(1.01,.97,v)*.96+.04;out.set(Math.cos(a)*w.x*s*end,o.y+Math.sin(a)*w.y*s*end*t.z,o.z-Math.sin(a)*w.y*s*end*t.y)},{closed:true,tileU:5,tileV:5}),null,ink(1.05));
 const feather=(root,dir,face,len,wd,paint,bow=.07)=>{const side=dir.clone().cross(face).normalize();pile.add(sheet(4,2,(u,v,out)=>{const e=u*2-1,k=wd*.5*(v>.7?Math.sqrt(1-Math.pow((v-.7)/.3,2)*.96):.7+.3*smooth(0,.4,v));out.copy(root).addScaledVector(dir,len*v).addScaledVector(side,e*k).addScaledVector(face,.012*(1-e*e)-bow*len*v*v)}),null,paint)};
 for(let i=0;i<11;i++){const e=(i-5)/5,a=e*mix(.13,.52,spread),len=.46-.09*Math.abs(e)**1.5;feather(V(e*.045,.492-Math.abs(e)*.012+(i%2)*.003,-.40),V(Math.sin(a),-.2,-Math.cos(a)).normalize(),V(-e*.25,1,-.2).normalize(),len,.078,ink(.9,.6),.03)}
 for(const s of [-1,1]){const turn=(v,a)=>V(v.x*Math.cos(a)-v.y*Math.sin(a),v.x*Math.sin(a)+v.y*Math.cos(a),v.z),X=v=>V(v.x*s,v.y,v.z),S=V(.125,.70,.18);
  let E,W,H,face,handFace;if(spread){E=S.clone().add(turn(V(.2,.02,-.1),lift));W=E.clone().add(turn(V(.23,.02,.09),lift+hand*.35));H=W.clone().add(turn(V(.15,0,-.03),lift+hand));face=turn(V(0,1,.1),lift+hand*.2).normalize();handFace=turn(V(0,1,.1),lift+hand).normalize()}
  else{E=V(.172,.60,-.06);W=V(.168,.625,.20);H=V(.176,.585,.06);face=V(1,.32,-.08).normalize();handFace=V(1,.18,0).normalize()}
  pile.add(tube([S,S.clone().lerp(E,.5),E,W,H].map(X),v=>mix(.052,.022,v),6),null,ink(1));
  for(let i=0;i<10;i++){const k=i/9,root=W.clone().lerp(H,1-k*.9),a=mix(.16,1.42,k),dir=spread?turn(V(Math.cos(a),0,-Math.sin(a)),lift+hand):V(-.075-.02*k,-.20-.03*k,-1).normalize();if(!spread)root.addScaledVector(handFace,-.018+.0022*i).add(V(0,-.012*i+.02,0));feather(X(root),X(dir),X(handFace).multiplyScalar(s),spread?mix(.50,.38,Math.abs(k-.25)):mix(.62,.40,k),.072,ink(.85,.7),spread?.09:.02)}
  for(let i=0;i<9;i++){const k=i/8,root=E.clone().lerp(W,k),dir=spread?turn(V(mix(-.12,.28,k),0,-1),lift).normalize():V(-.05,-.34,-1).normalize();if(!spread)root.addScaledVector(face,.012).add(V(0,-.03+.012*(8-i),-.02));feather(X(root),X(dir),X(face).multiplyScalar(s),spread?.36:.33,.082,ink(.95,1),spread?.06:.03)}
  for(let i=0;i<10;i++){const k=i/9,root=spread?S.clone().lerp(E,Math.min(1,k*2)).lerp(W,Math.max(0,k*2-1)):E.clone().lerp(W,k),dir=spread?turn(V(.05,.0,-1),lift).normalize():V(-.02,-.42,-1).normalize();root.addScaledVector(face,spread?.018:.03);if(!spread)root.y+=.035;feather(X(root),X(dir),X(face).multiplyScalar(s),spread?.2:.19,.075,ink(1.15,1),.05)}
  // Legs hang under the bird when perched and fold back in the air.
  const hip=V(s*.075,.47,.0),knee=spread?V(s*.075,.40,-.12):V(s*.088,.265,-.045),foot=spread?V(s*.07,.43,-.26):V(s*.095,.022,.03);
  pile.add(tube([hip,hip.clone().lerp(knee,.5),knee],v=>table([[0,.075],[.5,.055],[1,.016]],v),7),null,ink(1));pile.add(tube([knee,knee.clone().lerp(foot,.5),foot],()=>.0125,5),null,()=>[.016,.016,.018]);
  for(const [a,l] of [[-.5,.12],[0,.145],[.5,.12],[Math.PI,.09]]){const d=spread?V(Math.sin(a)*.4,-.25,-1).normalize():V(Math.sin(a),0,Math.cos(a)),tip=foot.clone().addScaledVector(d,l);pile.add(tube([foot,foot.clone().addScaledVector(d,l*.55).add(V(0,spread?0:.012,0)),tip,tip.clone().addScaledVector(d,.03).add(V(0,-.014,0))],v=>mix(.0115,.003,v),4),null,()=>[.016,.016,.018])}}
 return pile}
function crowHead(pile,open){const black=(k,s=0)=>(p,n,ao)=>{const a=noise3(p.x*40+9,p.y*40+9,p.z*40+9);return [(.020+.012*a)*k,(.022+.015*a+s*.008)*k,(.031+.022*a+s*.02)*k]};
 pile.add(sheet(16,18,(u,v,out)=>{const a=u*TAU,e=(v-.5)*Math.PI,c=Math.cos(e),z=Math.sin(e);out.set(Math.cos(a)*c*.079,.045+Math.sin(a)*c*(z>0?.08:.088)+.012*z,.05+z*.122)},{closed:true,tileU:4,tileV:2}),null,black(1.05,.6));
 // Throat hackles, then the heavy arched bill in two halves.
 const r=stream(4);for(let i=0;i<26;i++){const a=-Math.PI/2+(r()-.5)*2.6,z=-.03+r()*.1,p=V(Math.cos(a)*.074,.04+Math.sin(a)*.078,z),d=V(Math.cos(a)*.35,Math.sin(a)*.4-.35,-.6).normalize();pile.add(tube([p,p.clone().addScaledVector(d,.05),p.clone().addScaledVector(d,.085)],v=>mix(.014,.001,v),4),null,black(1))}
 const horn=(p,n)=>{const k=.028+.03*Math.max(0,n.y);return [k,k*1.04,k*1.1]},bill=(top,len,h0,drop,rot)=>sheet(10,10,(u,v,out)=>{const a=u*Math.PI*(top?1:-1),taper=Math.pow(1-v,.62)*.97+.03,x=Math.cos(a)*.034*taper,y=Math.sin(a)*h0*taper-(top?drop*v*v*v:-.008*v),z=.13+len*v;out.set(x,y,z-.13).applyAxisAngle(V(1,0,0),rot);out.y+=.038;out.z+=.13},{flip:!top});
 pile.add(bill(true,.235,.046,.032,-open*.16),null,horn);pile.add(bill(false,.21,.026,0,open*.34),null,horn);
 for(const s of [-1,1]){const eye=new T.SphereGeometry(.0145,10,8);pile.add(eye,place(s*.0665,.072,.105),()=>[.004,.004,.005]);pile.add(new T.SphereGeometry(.0042,6,5),place(s*.0775,.079,.114),()=>[2.2,2.4,2.3])}return pile}
function createCrow(){const bird=new T.Group();bird.name='Crow';const material=moonlit(new T.MeshStandardMaterial({color:'#ffffff',vertexColors:true,roughness:.44,side:T.DoubleSide,emissive:'#04060a'}),{fill:1.1,rim:2.2,dim:1});
 const posed=(base,poses)=>{const g=base.build();g.deleteAttribute('uv');g.morphAttributes.position=poses.map(p=>new T.Float32BufferAttribute(p.p,3));g.morphAttributes.normal=poses.map(p=>new T.Float32BufferAttribute(p.n,3));const m=new T.Mesh(g,material);m.frustumCulled=false;return m};
 const body=posed(crowPose(new Pile(),{}),[crowPose(new Pile(),{spread:1,lift:.72,hand:.38}),crowPose(new Pile(),{spread:1,lift:-.52,hand:-.62})]),head=posed(crowHead(new Pile(),0),[crowHead(new Pile(),1)]);
 head.position.set(0,.862,.335);bird.add(body,head);return {bird,body,head}}

// In through the garden door, between the gallery post and the stage column, over to the sill; then back.
const ROUTE_IN=new T.CatmullRomCurve3([V(1,10.5,-34),V(2.4,7.6,-24),V(4.3,5.2,-15),V(5.6,4.3,-11.9),V(6.95,4.1,-9.4),V(8.3,5,-5),V(8.7,5.9,.5),V(9.5,5.5,4.2),V(PERCH.x,PERCH.y,PERCH.z)],false,'centripetal');
const ROUTE_OUT=new T.CatmullRomCurve3([V(PERCH.x,PERCH.y,PERCH.z),V(9.2,5.3,4.2),V(8.6,5.8,.2),V(7.9,5,-5.4),V(6.95,4.2,-9.4),V(5.2,4.5,-12.3),V(3.4,6.4,-17),V(-.5,10,-26),V(-7,15,-40)],false,'centripetal');
// Everything the crow does is a pure function of the cycle, so seeking the video never strands it.
export function crowFlight(cycle,out={}){const p=out.position||(out.position=V());out.visible=cycle>195&&cycle<219;out.yaw=PERCH.yaw;out.pitch=out.roll=out.flap=out.spread=out.headYaw=out.headTilt=out.headPitch=out.caw=out.hop=0;p.set(PERCH.x,PERCH.y,PERCH.z);if(!out.visible)return out;
 const coming=cycle<201.6,leaving=cycle>=211;
 if(coming||leaving){const route=coming?ROUTE_IN:ROUTE_OUT,s=coming?(cycle-195)/6.6:(cycle-211)/8,u=coming?1-Math.pow(1-s,1.45):Math.pow(s,1.25)*.97+.03*s,d=route.getTangentAt(clamp(u,.0005,.9995)),ahead=route.getTangentAt(clamp(u+.05,.001,.999));route.getPointAt(u,p);
  const bank=Math.atan2(ahead.x*d.z-ahead.z*d.x,ahead.x*d.x+ahead.z*d.z),near=coming?smooth(.9,1,s):smooth(.07,0,s),turn=Math.atan2(Math.sin(Math.atan2(d.x,d.z)-PERCH.yaw),Math.cos(Math.atan2(d.x,d.z)-PERCH.yaw));
  // Wings close for a moment to slip through the gap at z -9.4, and beat hard to land or lift off.
  const gap=1-.72*bell(p.z+9.6,1.1),effort=Math.max(near,smooth(.16,0,Math.abs(s-(coming?.88:.1))));out.yaw=PERCH.yaw+turn*(1-near);out.roll=clamp(bank*3.2,-.7,.7);out.pitch=mix(-Math.asin(clamp(d.y,-1,1))*.6+.12,-.45,effort*(coming?1:.4))*(1-near*near);
  out.spread=gap*(coming?smooth(1,.965,s):smooth(0,.022,s));out.flap=Math.sin(cycle*mix(15,25,effort))*mix(.35+.65*smooth(-.35,.35,Math.sin(cycle*1.55)),1,effort);out.headPitch=-out.pitch*.7;return out}
 // Perched: the head snaps between angles, two little hops, a shrug of the wings and two caws.
 const beat=cycle/.62,k=Math.floor(beat),f=smooth(0,.16,beat-k),at=i=>[TABLE[(i*31+7)&4095]*2-1,TABLE[(i*17+91)&4095]*2-1,TABLE[(i*53+11)&4095]*2-1],[a,b,c]=at(k-1),[x,y,z]=at(k);out.headYaw=mix(a,x,f)*.95;out.headTilt=mix(b,y,f)*.38;out.headPitch=mix(c,z,f)*.22;
 for(const [start,dx] of [[203.9,-.16],[207.4,.16]]){const s=clamp((cycle-start)/.34);p.z+=dx*smooth(0,1,s);out.hop+=Math.sin(s*Math.PI)}p.y+=.13*out.hop;out.spread=Math.max(.16*out.hop,.3*bell(cycle-209.1,.22),smooth(202,201.6,cycle)*.8);out.flap=.4;
 for(const s of [202.7,205.6,206.15,210.2])out.caw=Math.max(out.caw,Math.sin(clamp((cycle-s)/.42)*Math.PI));out.pitch=.16*out.caw-.02*Math.sin(cycle*2.2);out.headPitch=mix(out.headPitch,-.3,out.caw);out.headYaw*=1-out.caw*.8;return out}

// ---------------------------------------------------------------- the garden

export async function createGarden(scene,{glow,earth,breathe=()=>{}}={}){
 const group=new T.Group();group.name='Garden';scene.add(group);const colliders=[],limbs=[],candles=[],r=stream(42);
 uniforms.uNoise.value=cloudNoise();uniforms.uHorizon.value=horizonTexture();uniforms.uMoonMap.value=moonTexture();
 const stone=new Pile(),bark=new Pile(),flora=new Pile(),iron=new Pile();
 // Transparent and shader-only pieces stay out of the ambient-occlusion pass (see noSSAO in game.js).
 const add=(geometry,material,{ssao=true,order=0}={})=>{const o=new T.Mesh(geometry,material);o.userData.noSSAO=!ssao;o.renderOrder=order;group.add(o);return o};
 const scatter=(geometry,material,items,ssao=false)=>{const o=new T.InstancedMesh(geometry,material,items.length);items.forEach(([m,c],i)=>{o.setMatrixAt(i,m);o.setColorAt(i,c)});o.userData.noSSAO=!ssao;o.computeBoundingSphere();group.add(o);return o};
 const granite=stonePaint([.47,.46,.44]),marble=stonePaint([.80,.79,.74],.55,.7),dark=()=>[.035,.042,.036],slate=stonePaint([.56,.56,.55],.45);

 // --- walls, piers and coping. Blocks are real geometry because the spider climbs them.
 const west=V(-11.45,-.02,-12.2),north=V(-11.6,-.02,-27.3),X=V(1,0,0),Z=V(0,0,1),coping=[[-.62,0],[-.62,.1],[-.3,.24],[-.2,.24],[.1,.1],[.1,0],[0,-.03]];
 for(const [o,u,w,seed] of [[west,Z.clone().negate(),15.3,3],[V(11.45,-.02,-27.5),Z,15.3,4],[north,X,23.2,5]])masonry(stone,o,u,w,2.31,.33,.72,granite,dark,seed);
 for(const s of [-1,1])stone.poly([V(s*11.95,0,-12),V(s*11.95,0,-27.8),V(s*11.95,2.3,-27.8),V(s*11.95,2.3,-12)],granite,V());stone.poly([V(-12,0,-27.72),V(12,0,-27.72),V(12,2.3,-27.72),V(-12,2.3,-27.72)],granite,V());
 for(const [o,u,w] of [[west,Z.clone().negate(),15.4],[V(11.45,-.02,-27.6),Z,15.4],[north.clone().setX(-11.9),X,23.8]])moulding(stone,o.clone().setY(2.29),u,w,coping,granite,1.2);
 for(const s of [-1,1])colliders.push({kind:'wall',type:'box',c:[s*11.7,1.25,-20],h:[.27,1.27,7.8],yaw:0},{kind:'railing',type:'box',c:[s*11.7,3.75,-20],h:[.03,1.3,7.6],yaw:0});
 colliders.push({kind:'wall',type:'box',c:[0,1.25,-27.51],h:[11.9,1.27,.23],yaw:0},{kind:'railing',type:'box',c:[0,3.75,-27.51],h:[11.7,1.3,.03],yaw:0});
 const piers=[];for(const s of [-1,1])for(const z of [-12.75,-17.6,-22.5,-27.45])piers.push([s*11.7,z]);for(const x of [-7,-2.3,2.3,7])piers.push([x,-27.5]);
 for(const [x,z] of piers){chamfer(stone,V(x,1.5,z),[.66,3.04,.66],.05,granite);chamfer(stone,V(x,3.1,z),[.84,.16,.84],.04,granite);stone.add(lathe([[.52,3.18],[.2,3.42],[.12,3.5],[.12,3.56],[.2,3.62],[.27,3.76],[.23,3.95],[.1,4.04],[.0,4.12]],12),place(x,0,z,Math.PI/4),granite);colliders.push({kind:'pier',type:'box',c:[x,1.6,z],h:[.36,1.62,.36],yaw:0},{kind:'pier',type:'sphere',c:[x,3.8,z],r:.27})}

 // --- railings: instanced spearhead bars, with merged rails and scrolls.
 const bars=[],barTone=new T.Color('#ffffff'),bar=lathe([[.021,2.45],[.021,4.72],[.05,4.76],[.022,4.8],[.022,4.84],[.062,4.93],[.0,5.2]],5);
 const run=(from,to)=>{const d=to.clone().sub(from),n=Math.round(d.length()/.3),yaw=Math.atan2(-d.z,d.x);for(let i=1;i<n;i++){const p=from.clone().lerp(to,i/n);if(piers.some(([x,z])=>Math.hypot(p.x-x,p.z-z)<.4))continue;bars.push([place(p.x,i%2?-.16:0,p.z,yaw),barTone]);
   if(i%4===1)for(const s of [-1,1]){const pts=Array.from({length:8},(_,j)=>{const a=j/7*4.6,q=.19*(1-j*.07);return V((.018+q-Math.cos(a)*q)*s,Math.sin(a)*q*1.35,0).applyAxisAngle(UP,yaw).add(V(p.x,4.17,p.z))});iron.add(tube(pts,()=>.0095,3),null,()=>[1,1,1])}}
  for(const y of [2.66,3.82,4.56]){const c=from.clone().lerp(to,.5).setY(y);chamfer(iron,c,[d.length(),.045,.045],.008,()=>[1,1,1],yaw)}};
 for(const s of [-1,1])run(V(s*11.7,0,-12.6),V(s*11.7,0,-27.45));run(V(-11.7,0,-27.5),V(11.7,0,-27.5));
 const ironMaterial=moonlit(new T.MeshStandardMaterial({color:'#20262a',roughness:.5,metalness:.55,vertexColors:true}),{fill:1.3,rim:2.4});scatter(bar.deleteAttribute('uv'),moonlit(new T.MeshStandardMaterial({color:'#20262a',roughness:.5,metalness:.55}),{fill:1.3,rim:2.4}),bars);add(iron.build(),ironMaterial,{ssao:false});

 // --- the mansion seen from outside: coursed stone, lit lancets, a pointed portal and a gable.
 const left=X.clone().negate(),panes=[[-3.6,3.6],[-8.6,3.6],[9.45,3.6]],glassPile=new Pile(),W=1.7,face=o=>V(12-o,0,0);
 masonry(stone,V(12,-.02,FACADE),left,24,10.5,.42,1.05,granite,dark,12,[[4.95,11.05,0,7.98],...panes.map(([x,y])=>[12-x-W/2,12-x+W/2,y-.24,y+3.96])]);
 const lancet=(w,h,rise)=>{const s=new T.Shape();s.moveTo(-w,0);s.lineTo(-w,h);s.quadraticCurveTo(-w*.95,h+rise*.62,0,h+rise);s.quadraticCurveTo(w*.95,h+rise*.62,w,h);s.lineTo(w,0);s.closePath();return s};
 const extrude=(shape,depth,x,y,z,paint)=>stone.add(new T.ExtrudeGeometry(shape,{depth,bevelEnabled:true,bevelSize:.035,bevelThickness:.035,bevelSegments:1,curveSegments:9}),place(x,y,z,Math.PI),paint);
 for(const [x,y] of panes){const frame=lancet(1.1,2.9,1.45);frame.holes.push(lancet(.72,2.55,1.15));extrude(frame,.2,x,y-.2,FACADE-.02,marble);
  for(const [ox,w] of [[-.37,.05],[.37,.05]])chamfer(stone,V(x+ox*0,y+1.2,FACADE-.13),[.08,2.9,.1],.02,marble);for(const h of [1.1,2.2])chamfer(stone,V(x,y+h,FACADE-.13),[1.5,.07,.09],.02,marble);
  chamfer(stone,V(x,y-.3,FACADE-.2),[2.5,.16,.46],.04,marble);const g=new T.ShapeGeometry(lancet(.76,2.55,1.15),9),u=g.attributes.uv,p=g.attributes.position;for(let i=0;i<p.count;i++)u.setXY(i,p.getX(i)/1.52+.5,p.getY(i)/3.8);glassPile.add(g,place(x,y-.17,FACADE-.05,Math.PI),()=>[1,1,1]);colliders.push({kind:'facade',type:'box',c:[x,y-.3,FACADE-.2],h:[1.25,.08,.23],yaw:0})}
 // Portal: clustered shafts, a pointed hood, and a tympanum kept clear of the opening.
 for(const s of [-1,1]){const x=4+s*3.32;for(const [dx,dz,rr] of [[0,.13,.16],[s*.27,.09,.12],[s*.48,.06,.1]])stone.add(lathe([[rr*1.9,0],[rr*1.9,.2],[rr*1.45,.28],[rr*1.5,.36],[rr,.44],[rr,7.2],[rr*1.35,7.26],[rr*1.1,7.34],[rr*1.75,7.62],[rr*1.9,7.66],[rr*1.9,7.82],[0,7.82]],12),place(x+dx,-.02,FACADE-dz),marble);colliders.push({kind:'facade',type:'capsule',a:[x+s*.12,.1,FACADE-.1],b:[x+s*.12,7.6,FACADE-.1],r:.2})}
 const hood=lancet(3.9,.02,2.35);hood.holes.push(lancet(3.02,.02,1.72));extrude(hood,.3,4,7.8,FACADE-.02,marble);extrude(lancet(3.05,.02,1.76),.1,4,7.8,FACADE-.0,granite);
 const quatre=new T.Shape();for(let i=0;i<=48;i++){const a=i/48*TAU,q=.36+.13*Math.abs(Math.cos(a*2));quatre[i?'lineTo':'moveTo'](Math.cos(a)*q,Math.sin(a)*q)}glassPile.add(new T.ShapeGeometry(quatre,1).scale(.95,.95,1),place(4,8.5,FACADE-.145,Math.PI),()=>[.85,.85,.85]);
 moulding(stone,V(12.1,10.35,FACADE),left,24.2,[[0,0],[.1,.02],[.16,.14],[.3,.2],[.34,.34],[.34,.44],[0,.5]],marble);moulding(stone,V(12.1,3.02,FACADE),left,4.55,[[0,0],[.1,.05],[.1,.12],[0,.2]],marble);moulding(stone,V(.45,3.02,FACADE),left,12.55,[[0,0],[.1,.05],[.1,.12],[0,.2]],marble);
 const gable=new T.Shape();gable.moveTo(-12.1,0);gable.lineTo(-12.1,.7);gable.lineTo(-7.2,1.2);gable.lineTo(0,7.6);gable.lineTo(7.2,1.2);gable.lineTo(12.1,.7);gable.lineTo(12.1,0);const ringHole=new T.Path();ringHole.absarc(0,3.1,1.15,0,TAU);gable.holes.push(ringHole);extrude(gable,.4,0,10.8,-11.9,granite);
 stone.add(new T.TorusGeometry(1.2,.13,6,28),place(0,13.9,-12.36),marble);for(let i=0;i<4;i++){const a=i*Math.PI/4;stone.add(new T.BoxGeometry(2.3,.07,.07),new T.Matrix4().makeRotationZ(a).setPosition(0,13.9,-12.32),marble)}{const g=new T.CircleGeometry(1.18,20),u=g.attributes.uv;for(let i=0;i<u.count;i++)u.setXY(i,u.getX(i),u.getY(i)*.55+.1);glassPile.add(g,place(0,13.9,-12.2,Math.PI),()=>[.9,.8,.7])}
 const finial=[[.2,0],[.2,.16],[.12,.24],[.07,.7],[.17,.82],[.07,.94],[.05,1.3],[0,1.75]];for(const [x,y] of [[-11.8,11.5],[-7.2,12],[0,18.35],[7.2,12],[11.8,11.5]])stone.add(lathe(finial,8),place(x,y,-12.15),marble);
 for(const s of [-1,1])for(let i=1;i<8;i++){const f=i/8;stone.add(new T.OctahedronGeometry(.17),place(s*mix(7.2,.3,f),mix(12.05,18.35,f),-12.15,0,[1,1.3,1]),marble)}
 add(glassPile.build(),new T.MeshBasicMaterial({map:windowTexture(),vertexColors:true,color:new T.Color(1.5,1.35,1.15)}),{ssao:false});

 // --- pond rim, flagstone path and the round paving that marks the thread.
 const boulder=(x,y,z,size,seed,paint)=>{const g=new T.SphereGeometry(1,12,7),p=g.attributes.position,v=V();for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i);const k=.86+.32*noise3(v.x*1.4+seed*3.1+50,v.y*1.4+50,v.z*1.4+seed+50);v.multiplyScalar(k);v.y=Math.sign(v.y)*Math.pow(Math.abs(v.y),.72);p.setXYZ(i,v.x*size[0],v.y*size[1],v.z*size[2])}g.computeVertexNormals();const u=g.attributes.uv;for(let i=0;i<u.count;i++)u.setXY(i,u.getX(i)*2,u.getY(i));stone.add(g,place(x,y,z,seed*2.4),paint)};
 for(let i=0;i<32;i++){const a=i*Math.PI/16,x=POND.x+Math.cos(a)*4,z=POND.z+Math.sin(a)*4,s=.42+.12*TABLE[i*7],h=.2+.12*TABLE[i*13];boulder(x,.05,z,[s,h,s*.88],i,slate);colliders.push({kind:'rim',type:'sphere',c:[x,+(h+.02-.46).toFixed(3),z],r:.46})}
 const flag=(x,z,size,seed)=>{const q=stream(seed+5),n=7+Math.floor(q()*3),turn=q()*TAU,ring=(k,y)=>Array.from({length:n},(_,i)=>{const a=turn+(i+.55*TABLE[(seed*19+i*7)&4095])*TAU/n,d=size*k*(.86+.26*TABLE[(seed*11+i*5)&4095]);return V(x+Math.cos(a)*d,y,z+Math.sin(a)*d)}),top=ring(.93,.022),lip=ring(1,.008),foot=ring(1.02,-.04),tone=.75+.45*q(),paint=(p,m,ao)=>slate(p,m,ao*tone),mid=V(x,-.2,z);stone.poly(top,paint,mid);for(let i=0;i<n;i++){const j=(i+1)%n;stone.poly([lip[i],lip[j],top[j],top[i]],paint,mid);stone.poly([foot[i],foot[j],lip[j],lip[i]],paint,mid)}};
 chamfer(stone,V(4,-.03,-12.5),[6.3,.08,.62],.02,slate);
 for(let i=0,s=.04;s<.93;i++,s+=.052){const p=PATH.getPointAt(s),t=PATH.getTangentAt(s),wide=mix(.52,.2,smooth(0,.8,s));for(const e of s<.62?[-1,1]:[i%2?-.6:.6])flag(p.x-t.z*e*wide+(r()-.5)*.12,p.z+t.x*e*wide+(r()-.5)*.14,mix(.44,.35,s)*(.86+r()*.24),i*5+(e>0?2:0))}
 flag(THREAD[0],THREAD[1],.46,71);for(let i=0;i<9;i++){const a=i*TAU/9+.2;flag(THREAD[0]+Math.cos(a)*.98,THREAD[1]+Math.sin(a)*.98,.36,80+i*3)}
 statue(stone,STATUES[0],PRAYING,marble,colliders);statue(stone,STATUES[1],MOURNING,marble,colliders);

 await breathe();
 // --- trees, hedges and ivy.
 TREES.forEach((t,k)=>growTree(bark,t,k,limbs,colliders));
 const hedges=[];for(const s of [-1,1])for(let i=0;i<8;i++){const z=-13.5-i*1.9;hedges.push([s*(10.55+r()*.2),.35+r()*.25,z,.82+r()*.3,.85+r()*.75,1.15])}
 for(let i=0;i<11;i++){const x=-10.4+i*2.08;if(Math.abs(x-8)>.9&&Math.abs(x+7)>.9)hedges.push([x,.2,-26.85+r()*.15,1.2,.55+r()*.6,.5])}hedges.push([-1.5,.3,-12.75,1.3,.75,.45],[-5.6,.3,-12.8,1.6,.9,.5],[-9.9,.3,-12.9,1.3,1.1,.6],[9.4,.3,-12.85,1.5,.95,.5]);
 const cores=new Pile(),sprigs=[],leaves=[],greens=['#33473e','#3f5744','#54674e','#2b4038','#5f6d52'].map(c=>new T.Color(c)),tone=(k=1)=>greens[Math.floor(r()*5)].clone().multiplyScalar(k*(.75+r()*.6));
 for(const [x,y,z,rx,ry,rz] of hedges){const core=new T.SphereGeometry(1,12,7),cp=core.attributes.position,cu=core.attributes.uv;for(let i=0;i<cp.count;i++){const k=.64+.2*noise3(cp.getX(i)*2.3+x+60,cp.getY(i)*2.3+50,cp.getZ(i)*2.3+z+60);cp.setXYZ(i,cp.getX(i)*k*rx,cp.getY(i)*k*ry,cp.getZ(i)*k*rz);cu.setXY(i,cu.getX(i)*6,cu.getY(i)*3)}core.computeVertexNormals();cores.add(core,place(x,y,z),p=>{const k=mix(.45,1.15,smooth(0,1.5,p.y));return [k,k,k]});const n=Math.round((rx*ry+ry*rz+rz*rx)*22),inward=Math.abs(x)>10.3?[-Math.sign(x),0]:z<-20?[0,1]:[0,-1];
  for(let i=0;i<n;i++){const a=r()*TAU,h=-.35+r()*1.35,q=Math.sqrt(Math.max(0,1-h*h)),bump=.9+.22*noise3(a*1.6+x+50,h*2+20,z+50),d=V(Math.cos(a)*q,h,Math.sin(a)*q),p=V(x+d.x*rx*bump,y+d.y*ry*bump,z+d.z*rz*bump);if(d.x*inward[0]+d.z*inward[1]<-.25||p.y<.03||Math.abs(p.x)>11.42||p.z<-27.3||p.z>-12.3)continue;d.set(d.x/rx+(r()-.5)*.9,d.y/ry+.35+(r()-.5)*.5,d.z/rz+(r()-.5)*.9).normalize();sprigs.push([aim(p.addScaledVector(d,-.05),d,r()*TAU,.25+r()*.15),tone(mix(.55,1.3,smooth(0,1.4,p.y)))])}
  
  // Two stacked capsules along the hedge, as deep as its leaves really are.
  const deep=Math.min(rx,rz)*.95,half=Math.max(0,Math.max(rx,rz)-deep),top=y+ry-deep,[hx,hz]=rx>rz?[half,0]:[0,half];for(const h of [Math.min(top,deep*.6),top])colliders.push({kind:'hedge',type:'capsule',a:[x-hx,h,z-hz],b:[x+hx,h,z+hz],r:deep})}
 // Ivy climbs by a random walk that prefers up, thinning as it goes.
 const ivy=(o,u,x0,length,width=1,lo=-1e3,hi=1e3)=>{const n=u.clone().cross(UP),at=(x,y,d)=>o.clone().addScaledVector(u,x).addScaledVector(n,d).setY(y),stem=[];let x=x0,y=0,h=Math.PI/2+(r()-.5)*.6;const steps=Math.round(length/.1);
  for(let i=0;i<steps;i++){h+=(r()-.5)*.55+(Math.PI/2-h)*.05;x+=Math.cos(h)*.1;if(x<lo||x>hi){x=clamp(x,lo,hi);h=Math.PI-h}y+=Math.sin(h)*.1;if(i%3===0)stem.push(at(x,y,.055));const fade=1-i/steps*.45;
   for(let k=0;k<2;k++){const off=(r()-.5)*.36*width*fade,p=at(x+off,y+(r()-.5)*.14,.075+r()*.06),turn=(r()-.5)*1.7,q=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(u,UP,n)).multiply(new T.Quaternion().setFromEuler(new T.Euler(-.3-r()*.5,(r()-.5)*.8,Math.PI+turn))),s=(.11+r()*.12)*fade;leaves.push([new T.Matrix4().compose(p,q,V(s,s,s)),tone(1.1)])}}
  if(stem.length>2)bark.add(tube(stem,v=>.014*(1-v*.75),3),null,()=>[.12,.10,.075])};
 const wallW=[west,Z.clone().negate()],wallE=[V(11.45,0,-27.5),Z],wallN=[north,X],front=[V(12,0,FACADE),left];
 for(const x of [1.2,1.7,4.2,4.8,5.3,9.6,10.2,13.4])ivy(...wallW,x,2+r()*1.3);for(const x of [.9,2.1,5.2,5.7,8.8,9.2,12.6,14.2])ivy(...wallE,x,2+r()*1.3);for(const x of [1.8,3.4,3.9,8.6,9.2,14.2,14.9,17.3,20.8,21.4])ivy(...wallN,x,1.8+r()*1.4);
 for(const [x,l] of [[4.2,8.6],[4.5,7.4],[4.05,5.6],[3.8,4],[11.7,9.2],[11.95,8],[12.3,6.4],[12.7,4.6],[11.5,5],[18.4,5.5],[18.9,3.6],[22.9,7.5],[23.3,6.2],[.6,6.8],[1.1,4.8]])ivy(...front,x,l,1.25,x<11?0:11.35,x<11?4.6:24);
 const leafMaterial=({map=null,shaded=false,...opts})=>moonlit(new T.MeshLambertMaterial({map,vertexColors:shaded,side:T.DoubleSide}),{fill:1.1,rim:.5,through:.6,dim:.5,...opts});
 add(cores.build(),leafMaterial({map:foliageTexture(),shaded:true}),{ssao:false});scatter(sprigGeometry(),leafMaterial({sway:.03,shaded:true}),sprigs);scatter(leafShape(IVY,.09,.18),leafMaterial({sway:.05}),leaves);

 await breathe();
 // --- grass, reeds and ferns, kept off the paving and out of the water.
 const tufts=[],course=PATH.getSpacedPoints(24),free=(x,z)=>Math.hypot(x-POND.x,z-POND.z)>4.55&&Math.hypot(x-THREAD[0],z-THREAD[1])>1.5&&course.every((p,i)=>Math.hypot(x-p.x,z-p.z)>mix(1.05,.55,i/24))&&STATUES.every(s=>Math.hypot(x-s.x,z-s.z)>.95);
 for(let i=0;i<5200&&tufts.length<800;i++){const x=-11.2+r()*22.4,z=-12.7-r()*14.4,wild=noise3(x*.55+30,5,z*.55+60),edge=smooth(7,10,Math.abs(x))+smooth(-24.5,-26.5,z);if(r()<smooth(.38,.72,wild)*.55+edge*.6&&free(x,z)){const s=.13+r()*.17+edge*.12;tufts.push([place(x,-.03,z,r()*TAU,[s,s*(1+r()*.7),s]),tone(1.1)])}}
 for(let i=0;i<130;i++){const a=(i%5)*1.31+.5+(r()-.5)*.62,d=4.32+r()*.5,s=.5+r()*.55;tufts.push([place(POND.x+Math.cos(a)*d,-.03,POND.z+Math.sin(a)*d,r()*TAU,[s*.62,s*1.45,s*.62]),tone(.9)])}
 scatter(tuftGeometry(),leafMaterial({sway:.16,upright:true}),tufts);scatter(fernGeometry(),leafMaterial({sway:.05,shaded:true}),FERNS.map(([x,z,s])=>[place(x,-.04,z,r()*TAU,s*.95),tone(1.35)]));

 // --- roses, lilies and votive candles share one vertex-coloured mesh.
 const leafTone=()=>{const c=tone(1.25);return ()=>[c.r,c.g,c.b]},IVORY=[.66,.61,.55],BLUSH=[.62,.47,.45],twig=()=>[.055,.065,.04];
 const spray=(p,d,size)=>{for(let k=0;k<5;k++){const a=(k-2)*.62,q=d.clone().applyAxisAngle(UP,a).setY(d.y+.15-Math.abs(a)*.1).normalize();flora.add(leafShape(OVAL,.05,.1).scale(1.5,1,1),aim(p.clone().addScaledVector(d,k===2?size*.55:size*.12*k),q,r()*.6,size*(k===2?1:.8)),leafTone())}};
 for(const [x,z,h] of ROSES){const lean=r()*TAU,top=V(x+Math.cos(lean)*.16,h,z+Math.sin(lean)*.16),cane=new T.CatmullRomCurve3([V(x,-.03,z),V(x-Math.cos(lean)*.1,h*.35,z-Math.sin(lean)*.1),V(x+.02,h*.75,z),top]);flora.add(tube(cane.getPoints(9),v=>mix(.026,.011,v),5),null,twig);rose(flora,top,V(Math.cos(lean)*.45,1,Math.sin(lean)*.45+.25).normalize(),.36+r()*.1,.75+r()*.35,r()>.35?IVORY:BLUSH,r);
  for(let i=0;i<6;i++){const s=.1+i*.14,p=cane.getPoint(s),a=i*2.4+lean;spray(p,V(Math.cos(a),.35,Math.sin(a)).normalize(),.15+r()*.07);flora.add(new T.ConeGeometry(.011,.045,4),aim(p.clone().add(V(-Math.cos(a)*.03,.03,-Math.sin(a)*.03)),V(-Math.cos(a),-.3,-Math.sin(a)).normalize(),0,1),twig)}
  for(let i=0;i<2;i++){const a=lean+2+i*2.2,s=.45+i*.2,from=cane.getPoint(s),end=from.clone().add(V(Math.cos(a)*.34,.24+r()*.2,Math.sin(a)*.34));flora.add(tube([from,from.clone().lerp(end,.55).add(V(0,.05,0)),end],v=>mix(.014,.008,v),4),null,twig);rose(flora,end,V(Math.cos(a)*.7,.8,Math.sin(a)*.7).normalize(),.2+r()*.12,.45+r()*.5,r()>.4?IVORY:BLUSH,r);spray(from.lerp(end,.5),V(Math.cos(a+1.5),.3,Math.sin(a+1.5)).normalize(),.13)}}
 // A climbing rose shares the portal with the ivy; petals have blown onto the path.
 for(let i=0;i<16;i++){const s=i%2?1:-1,x=4+s*(3.62+r()*.5),y=.9+i*.42+r()*.3;rose(flora,V(x,y,FACADE-.3),V((r()-.5)*.8,.25,-1).normalize(),.2+r()*.1,.6+r()*.4,IVORY,r)}
 for(let i=0;i<44;i++){const a=i<30,x=a?6.9+(r()-.4)*2.6:3.5+r()*3,z=a?-19.6+(r()-.5)*3.6:-13-r()*5,s=.05+r()*.035,c=BLUSH.map((v,j)=>mix(v,IVORY[j],r())*.8);flora.add(leafShape(OVAL,.12,.2).rotateX(-1.5).scale(2,1,1),place(x,.03,z,r()*TAU,s),()=>c)}
 const pads=[];for(let i=0;i<60&&pads.length<19;i++){const a=.4+r()*TAU,d=1.5+r()*1.75,s=.17+r()*.2,x=POND.x+Math.cos(a)*d,z=POND.z+Math.sin(a)*d;if(pads.some(p=>Math.hypot(p[0]-x,p[1]-z)<p[2]+s)||Math.hypot(x+3,z-POND.z)<1.2)continue;pads.push([x,z,s]);const c=tone(1.35),notch=.22;let spoke=0;
  flora.add(sheet(2,16,(u,v,out)=>{const q=notch+u*(TAU-notch*2),k=v*(1+.03*Math.sin(q*5+i));out.set(Math.cos(q)*k,v>.6?.07*Math.abs(Math.sin(q*1.5+i))*(v-.6)*2+.012:.012,Math.sin(q)*k)}),place(x,POND.y,z,r()*TAU,s),(p,n)=>{const k=.62+.4*noise3(p.x*14,3,p.z*14)+(spoke++%2)*.3;return [c.r*k,c.g*k,c.b*k]});if(pads.length%3===1)rose(flora,V(x+.05,POND.y+.05,z),V(.1,1,.1).normalize(),.21,1.2,[.74,.72,.70],r)}
 for(const {x,z,yaw} of STATUES)for(const [dx,dz,h] of [[-.42,.98,.2],[-.2,1.12,.13],[.08,1.02,.28],[.36,1.1,.17]]){const q=V(dx,0,dz).applyAxisAngle(UP,yaw).add(V(x,0,z));flora.add(lathe([[.075,0],[.05,.012],[.045,h-.03],[.042,h],[.0,h-.012]],9),place(q.x,-.02,q.z),p=>{const k=smooth(-.1,h,p.y);return [.5+.45*k,.4+.28*k,.25+.10*k]});candles.push([q.x,h+.035,q.z])}

 await breathe();
 // --- surfaces.
 const stoneMap=stoneTexture(),barkMap=barkTexture();
 add(stone.build(),moonlit(new T.MeshStandardMaterial({map:stoneMap,bumpMap:stoneMap,bumpScale:.9,roughness:.93,vertexColors:true}),{fill:.9,rim:.8,dim:.62}));
 add(bark.build(),moonlit(new T.MeshStandardMaterial({map:barkMap,bumpMap:barkMap,bumpScale:2.2,roughness:.95,vertexColors:true}),{fill:.9,rim:1.5,dim:.7}));
 add(flora.build(),moonlit(new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}),{fill:.95,rim:.4,through:.6,dim:.62}),{ssao:false});
 const bake={value:groundMap(limbs,hedges,piers)},plot=new T.Shape();plot.moveTo(-12,12);plot.lineTo(12,12);plot.lineTo(12,28);plot.lineTo(-12,28);const hole=new T.Path();hole.absarc(POND.x,-POND.z,POND.r+.05,0,TAU,true);plot.holes.push(hole);
 const soil=new T.ShapeGeometry(plot,40).rotateX(-Math.PI/2),su=soil.attributes.uv,sp=soil.attributes.position;for(let i=0;i<su.count;i++)su.setXY(i,sp.getX(i)/12,-sp.getZ(i)/12);
 const ground=add(soil,moonlit(new T.MeshStandardMaterial({color:'#8d918a',roughness:.96,map:earth?.map||null,normalMap:earth?.normalMap||null,roughnessMap:earth?.roughnessMap||null}),{fill:2.3,rim:0,ground:bake,dim:.42}));ground.position.y=-.02;
 const dome=add(new T.SphereGeometry(70,32,20),skyMaterial(),{ssao:false,order:-10});dome.position.set(0,0,-20);dome.frustumCulled=false;

 // --- pond, dancer, mist and lights.
 const drops=Array.from({length:DROPS},()=>new T.Vector4(0,0,0,0)),dancerAt={value:V(-3,-21,1)};
 const water=add(new T.CircleGeometry(POND.r,64),waterMaterial({uDrops:{value:drops},uDancer:dancerAt}),{ssao:false,order:1});water.rotation.x=-Math.PI/2;water.position.set(POND.x,POND.y,POND.z);
 const fade={value:1},reflected={value:.3},veil=ghostGeometry(),dancer=new T.Group();dancer.name='Veiled dancer';dancer.position.set(-3,.1,POND.z);dancer.scale.setScalar(1.12);group.add(dancer);
 const ghost=new T.Mesh(veil,ghostMaterial({uFade:fade,uMirror:{value:0}}));ghost.userData.noSSAO=true;ghost.renderOrder=3;dancer.add(ghost);
 const image=add(veil,ghostMaterial({uFade:reflected,uMirror:{value:1}}),{ssao:false,order:2}),flip=new T.Matrix4().makeScale(1,-1,1).setPosition(0,POND.y*2,0);image.matrixAutoUpdate=false;
 const mist=createMist();mist.userData.noSSAO=true;mist.renderOrder=4;group.add(mist);const sparks=createSparks(glow,candles);sparks.renderOrder=5;group.add(sparks);
 const {bird,body,head}=createCrow();scene.add(bird);

 // --- per-frame work. Nothing below allocates.
 const flight={},frustum=new T.Frustum(),view=new T.Matrix4(),door=new T.Box3(V(.7,-.3,-12.8),V(7.3,8.1,-11.4));let clock=0,lastT=null,next=0,settled=false,rain=0;
 function disturb(x,z,strength=1){if(Math.hypot(x-POND.x,z-POND.z)>POND.r)return false;const d=drops[next];next=(next+1)%DROPS;d.set(x,z,0,clamp(strength,0,2));return true}
 // From inside the hall the only view of the garden is through its doorway.
 function inView(camera){if(!camera||camera.position.z<-11.6)return true;view.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);return frustum.setFromProjectionMatrix(view).intersectsBox(door)}
 // From deep inside the salon a few hundred leaves are smaller than a pixel.
 const foliage=group.children.filter(o=>o.isInstancedMesh&&o.material.isMeshLambertMaterial);
 function update(t,dt,{camera}={}){
  if(!settled){settled=true;group.traverse(o=>{o.castShadow=false})} // the baked ground map already holds the shadows
  const step=Number.isFinite(dt)?dt:lastT===null?0:clamp(t-lastT,0,.1);lastT=t;clock+=step;uniforms.uTime.value=clock;
  const cycle=cycleAt(t);crowFlight(cycle,flight);bird.visible=flight.visible;
  if(flight.visible){bird.position.copy(flight.position);bird.rotation.set(flight.pitch,flight.yaw,flight.roll,'YXZ');const m=body.morphTargetInfluences;m[0]=flight.spread*(.5+.5*flight.flap);m[1]=flight.spread*(.5-.5*flight.flap);head.rotation.set(flight.headPitch,flight.headYaw,flight.headTilt,'YXZ');head.morphTargetInfluences[0]=flight.caw}
  group.visible=inView(camera);if(!group.visible)return;
  const close=!camera||camera.position.z<1;for(const o of foliage)o.visible=close;
  // She turns slowly over the water, thins away and returns, and sinks to the shoulders at 58..76.
  const sink=smooth(58,61,cycle)*smooth(76,73,cycle),pulse=smooth(-1.05,-.2,Math.sin(clock*.19+1.2));dancer.rotation.z=Math.sin(t*.7)*.05;dancer.rotation.y=t*.15;dancer.position.y=mix(.1,-1.75+.2*Math.sin(t),sink);dancer.position.x=-3+Math.sin(t*.14)*.8;fade.value=Math.max(sink,pulse)*(.92+.08*Math.sin(clock*1.7));reflected.value=fade.value*.42;
  dancer.updateMatrixWorld(true);image.matrix.multiplyMatrices(flip,dancer.matrixWorld);image.matrixWorldNeedsUpdate=true;dancerAt.value.set(dancer.position.x,dancer.position.z,fade.value*(1+sink));
  for(const d of drops)if(d.w>0){d.z+=step;if(d.z>4)d.w=0}rain-=step;if(rain<0){rain=1.6+Math.sin(clock*7.3)*.9;const a=clock*2.4,q=1.2+Math.abs(Math.sin(clock*3.1))*2.2;disturb(POND.x+Math.cos(a)*q,POND.z+Math.sin(a)*q,.35)}
 }
 return {group,update,disturb,colliders,bird,dancer,walkables:[ground,water],pond:POND,flight};
}

// Ground light, drawn once: red is moonlight (with every shadow cast by the trees, walls and statues),
// green is contact shade and blue separates planted soil from trodden earth.
function groundMap(limbs,hedges,piers){const S=1024/24,W=1024,H=Math.round(16*S),px=x=>(x+12)*S,pz=z=>(z+28)*S,sx=-MOON.x/MOON.y,sz=-MOON.z/MOON.y;
 const t=canvas(W,H,a=>{a.fillStyle='#fff';a.fillRect(0,0,W,H);a.globalCompositeOperation='multiply';a.lineCap='round';
  const shade='rgb(30,255,255)',cast=(p,q,w)=>{a.lineWidth=Math.max(1.2,w*S);a.beginPath();a.moveTo(px(p.x+p.y*sx),pz(p.z+p.y*sz));a.lineTo(px(q.x+q.y*sx),pz(q.z+q.y*sz));a.stroke()},quad=(...pts)=>{a.fillStyle=shade;a.beginPath();pts.forEach(([x,y,z],i)=>a[i?'lineTo':'moveTo'](px(x+y*sx),pz(z+y*sz)));a.fill()};
  a.strokeStyle=shade;quad([-12,0,-27.5],[12,0,-27.5],[12,2.55,-27.5],[-12,2.55,-27.5]);quad([-11.7,0,-12],[-11.7,0,-28],[-11.7,2.55,-28],[-11.7,2.55,-12]);
  a.strokeStyle='rgb(168,255,255)';for(let x=-11.7;x<11.7;x+=.6)cast(V(x,2.5,-27.5),V(x,5,-27.5),.13);a.strokeStyle='rgb(120,255,255)';for(const [x,z] of piers)cast(V(x,2.4,z),V(x,3.9,z),.5);
  a.strokeStyle='rgb(70,255,255)';for(const [p,q,w] of limbs)if(w>.012)cast(p,q,w*2.1);for(const {x,z} of STATUES){cast(V(x,0,z),V(x,1.1,z),1.05);cast(V(x,1.1,z),V(x,2.9,z),.7);cast(V(x,3.3,z),V(x,3.4,z),.3);for(const s of [-1,1])cast(V(x+s*.45,2.4,z),V(x+s*.5,3.6,z),.4)}
  const dim=(x,z,q,k)=>{const g=a.createRadialGradient(px(x),pz(z),0,px(x),pz(z),q*S);g.addColorStop(0,`rgba(255,${k},255,1)`);g.addColorStop(1,'rgba(255,255,255,0)');a.fillStyle=g;a.fillRect(px(x)-q*S,pz(z)-q*S,q*S*2,q*S*2)};
  for(const [x,,z,rx] of hedges)dim(x,z,rx*1.9,30);for(const [x,z] of TREES)dim(x,z,.8,20);for(const s of STATUES)dim(s.x,s.z,1.5,20);for(const [x,z] of ROSES)dim(x,z,.7,90);for(let i=0;i<32;i++){const b=i*Math.PI/16;dim(POND.x+Math.cos(b)*4.05,POND.z+Math.sin(b)*4.05,.85,110)}for(let x=-11.5;x<12;x+=.8)dim(x,-12.2,1,70);
  // Trodden earth along the path, softened by stacking wide faint strokes.
  a.strokeStyle='rgb(255,255,176)';const course=PATH.getSpacedPoints(30);for(const w of [2.6,2.1,1.7,1.35]){a.lineWidth=w*S;a.beginPath();course.forEach((p,i)=>a[i?'lineTo':'moveTo'](px(p.x),pz(p.z)));a.stroke();a.fillStyle=a.strokeStyle;a.beginPath();a.arc(px(THREAD[0]),pz(THREAD[1]),(w*.35+.95)*S,0,TAU);a.fill()}},false);t.flipY=false;t.anisotropy=4;return t}
