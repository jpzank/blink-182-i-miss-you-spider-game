// Analytic collision world: signed distances to simple shapes. The crawler asks
// "how far is the nearest surface, and which way is out?", which works the same
// on floors, walls, ceilings, chandeliers and round table legs. It costs a few
// thousand multiplications per frame, where raycasting the meshes cost 36 ms.
const {abs,max,min,sqrt,cos,sin}=Math;
// Math.hypot guards against overflow and is ten times slower than this.
const len2=(a,b)=>sqrt(a*a+b*b),len3=(a,b,c)=>sqrt(a*a+b*b+c*c);

// Every shape: {type, surface, ...}. `surface` names the footstep sound.
export const box=(c,h,o={})=>({type:'box',c,h,...o});
export const capsule=(a,b,r,o={})=>({type:'capsule',a,b,r,...o});
export const sphere=(c,r,o={})=>({type:'sphere',c,r,...o});
// Flat-ended cylinder; axis is 0 (x), 1 (y) or 2 (z).
export const cylinder=(c,r,half,axis=1,o={})=>({type:'cylinder',c,r,half,axis,...o});
// Horizontal ring.
export const ring=(c,R,r,o={})=>({type:'ring',c,R,r,...o});
export const plane=(n,d,o={})=>({type:'plane',n,d,...o});
// Height field over x0..x0+nx*cell, z0..z0+nz*cell: soft things such as the bed.
export const field=(x0,z0,cell,nx,nz,heights,o={})=>({type:'field',x0,z0,cell,nx,nz,heights,...o});

function boxDistance(x,y,z,h){const a=abs(x)-h[0],b=abs(y)-h[1],c=abs(z)-h[2];return len3(max(a,0),max(b,0),max(c,0))+min(max(a,b,c),0);}
function fieldHeight(s,x,z){const u=min(s.nx-1.001,max(0,(x-s.x0)/s.cell)),v=min(s.nz-1.001,max(0,(z-s.z0)/s.cell)),i=u|0,j=v|0,f=u-i,g=v-j,k=j*s.nx+i,H=s.heights;
 return (H[k]*(1-f)+H[k+1]*f)*(1-g)+(H[k+s.nx]*(1-f)+H[k+s.nx+1]*f)*g;}
const distances={
 box(s,x,y,z){x-=s.c[0];y-=s.c[1];z-=s.c[2];
  if(s.cy!==1){const t=x*s.cy-z*s.sy;z=x*s.sy+z*s.cy;x=t;}
  if(s.cp!==1){const t=y*s.cp+z*s.sp;z=z*s.cp-y*s.sp;y=t;}
  const d=boxDistance(x,y,z,s.h);return s.cut?max(d,x*s.cut[0]+y*s.cut[1]+z*s.cut[2]-s.cut[3]):d;},
 capsule(s,x,y,z){const a=s.a,b=s.b,dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2];x-=a[0];y-=a[1];z-=a[2];const t=max(0,min(1,(x*dx+y*dy+z*dz)/s.lengthSq));return len3(x-dx*t,y-dy*t,z-dz*t)-s.r;},
 sphere(s,x,y,z){return len3(x-s.c[0],y-s.c[1],z-s.c[2])-s.r;},
 cylinder(s,x,y,z){x-=s.c[0];y-=s.c[1];z-=s.c[2];const along=s.axis===0?x:s.axis===1?y:z,a=len2(s.axis===0?y:x,s.axis===2?y:z)-s.r,b=abs(along)-s.half;return len2(max(a,0),max(b,0))+min(max(a,b),0);},
 ring(s,x,y,z){return len2(len2(x-s.c[0],z-s.c[2])-s.R,y-s.c[1])-s.r;},
 plane(s,x,y,z){return x*s.n[0]+y*s.n[1]+z*s.n[2]-s.d;},
 field(s,x,y,z){const e=s.cell,x1=s.x0+(s.nx-1)*e,z1=s.z0+(s.nz-1)*e,cx=min(x1,max(s.x0,x)),cz=min(z1,max(s.z0,z)),h=fieldHeight(s,cx,cz),gx=(fieldHeight(s,cx+e,cz)-fieldHeight(s,cx-e,cz))/(2*e),gz=(fieldHeight(s,cx,cz+e)-fieldHeight(s,cx,cz-e))/(2*e),d=(y-h)/sqrt(1+min(9,gx*gx+gz*gz)),out=len2(x-cx,z-cz);
  return out>0?len2(out,max(0,d)):d;}
};
// Bounding sphere, so distant shapes are skipped with one square root.
function prepare(s){
 s={surface:'wood',...s};s.fn=distances[s.type];if(!s.fn)throw new Error('Unknown solid '+s.type);
 if(s.type==='box'){s.cy=cos(s.yaw||0);s.sy=sin(s.yaw||0);s.cp=cos(s.pitch||0);s.sp=sin(s.pitch||0);s.bc=s.c;s.br=len3(...s.h);}
 else if(s.type==='capsule'){s.lengthSq=max(1e-9,(s.b[0]-s.a[0])**2+(s.b[1]-s.a[1])**2+(s.b[2]-s.a[2])**2);s.bc=s.a.map((v,i)=>(v+s.b[i])/2);s.br=sqrt(s.lengthSq)/2+s.r;}
 else if(s.type==='sphere'){s.bc=s.c;s.br=s.r;}
 else if(s.type==='cylinder'){s.bc=s.c;s.br=len2(s.r,s.half);}
 else if(s.type==='ring'){s.bc=s.c;s.br=s.R+s.r;}
 else if(s.type==='field'){const top=s.heights.reduce((a,b)=>max(a,b),0),hx=(s.nx-1)*s.cell/2,hz=(s.nz-1)*s.cell/2;s.bc=[s.x0+hx,top/2,s.z0+hz];s.br=len3(hx,top/2,hz);}
 else {s.bc=[0,0,0];s.br=Infinity;}
 return s;
}
const E=.004;
export class Solids{
 constructor(list=[]){this.list=[];this.local=[];this.near=[];this.dist=[];this.add(list);}
 add(list){for(const s of list)this.list.push(prepare(s));this.local=this.list;return this;}
 // The body and eight feet ask about the same corner of the house many times
 // per frame, so they only look at the shapes within `radius` of the spider.
 focus(p,radius=2.2){const near=[];for(const s of this.list)if(len3(p.x-s.bc[0],p.y-s.bc[1],p.z-s.bc[2])-s.br<radius)near.push(s);this.local=near;return this;}
 // Exact distance up to `limit`; beyond it only "at least limit" is promised.
 distance(x,y,z,limit=Infinity,list=this.list){let d=limit;for(const s of list){const c=s.bc;if(s.br!==Infinity){const lower=len3(x-c[0],y-c[1],z-c[2])-s.br;if(lower>=d)continue;}const v=s.fn(s,x,y,z);if(v<d)d=v;}return d;}
 // Nearest distance plus an outward normal blended over every surface within
 // `reach` of the nearest one. The blend is what rounds inner corners, so the
 // spider walks from floor to wall instead of bumping into it.
 sample(p,reach,out){const {x,y,z}=p,near=this.near,dist=this.dist;let n=0,d=Infinity;
  for(const s of this.local){const c=s.bc;if(s.br!==Infinity&&len3(x-c[0],y-c[1],z-c[2])-s.br>=d+reach)continue;const v=s.fn(s,x,y,z);if(v<d)d=v;near[n]=s;dist[n++]=v;}
  let nx=0,ny=0,nz=0,best=Infinity,surface='wood',solid=null;
  for(let i=0;i<n;i++){const over=dist[i]-d;if(over>=reach)continue;const s=near[i],w=(1-over/reach)**2,f=s.fn;
   const gx=f(s,x+E,y,z)-f(s,x-E,y,z),gy=f(s,x,y+E,z)-f(s,x,y-E,z),gz=f(s,x,y,z+E)-f(s,x,y,z-E),l=len3(gx,gy,gz)||1;
   nx+=w*gx/l;ny+=w*gy/l;nz+=w*gz/l;if(dist[i]<best){best=dist[i];surface=s.surface;solid=s;}}
  const l=len3(nx,ny,nz);out.d=d;out.surface=surface;out.solid=solid;if(l>1e-4)out.n.set(nx/l,ny/l,nz/l);return out;}
 // Sphere tracing. Starts slightly free of the surface the spider stands on.
 raycast(o,dir,limit){let t=.06;for(let i=0;i<120&&t<limit;i++){const d=this.distance(o.x+dir.x*t,o.y+dir.y*t,o.z+dir.z*t,4);if(d<.012)return t;t+=max(.012,d*.96);}return null;}
}

// ---------------------------------------------------------------- the mansion
const W={surface:'wood'},C={surface:'cloth'},S={surface:'stone'};
const both=f=>[-1,1].flatMap(f);
// The staircase and the runner share a slope: 6 m up over 13.8 m.
const RISE=Math.atan2(6,13.8);
export function mansionSolids(){
 const arch=[];for(let i=0;i<10;i++){const p=k=>{const a=Math.PI*k/10;return [5.8*cos(a),7.4+2.2*sin(a),-8.6];};arch.push(capsule(p(i),p(i+1),.17));}
 const spokes=[];for(let i=0;i<12;i++){const a=i*Math.PI/6;spokes.push(capsule([cos(a)*2.2,7.8,sin(a)*2.2],[cos(a),8.8,sin(a)],.03));}
 return [
  plane([0,1,0],.012,W),
  // Shell of the house. Inner faces sit where the pilasters and panels are.
  box([-11.95,5,-.2],[.45,5,12],W),box([11.95,5,-7.6],[.45,5,4.6],W),box([11.95,5,6.8],[.45,5,5],W),box([11.95,6.65,-.6],[.45,3.35,2.4],W),box([0,5,11.95],[12,5,.45],W),box([0,9.86,-.2],[12,.5,12],W),
  box([-5.5,5,-12],[6.5,5,.2],W),box([9.5,5,-12],[2.5,5,.2],W),box([4,8.9,-12],[3,1.1,.2],W),
  // Stage, curtains, gilded columns and the curved lintel.
  box([0,.2,-7],[6,.215,2],W),...both(s=>[box([s*5.8,4.5,-9],[.175,4.1,.2],W),box([s*5.95,4.45,-9.47],[1.42,4.15,.2],C),box([s*5.85,7.5,-8.6],[.18,1.5,.25],W)]),...arch,
  // Gallery, balustrade and its posts.
  box([-9,5.83,-7],[2.75,.17,1.75],W),box([2.75,5.83,-10.2],[8.75,.17,1.4],W),box([1.9,6.76,-8.8],[9.4,.76,.05],W),...both(s=>box([s*8,2.85,-10.3],[.125,2.85,.125],W)),
  // Stairs along the wall, and the carpeted runner beside them.
  box([-10.9,3.02,1.44],[.6,3.02,6.91],{...W,cut:[0,cos(RISE),sin(RISE),.03]}),
  box([-9,2.94,1.07],[1.6,.06,7.52],{...C,pitch:RISE}),
  // Window balcony and drapes.
  box([9.5,3.85,5.5],[2,.15,2.5],W),...[3.2,7.8].map(z=>box([10.94,6,z],[.14,2.8,.6],C)),
  // Wall candles on their brackets, and the row of books on the floor.
  ...both(s=>[-8,2,9].flatMap(z=>[box([s*10.8,2.92,z],[.18,.1,.25],S),box([s*11.2,2.87,z],[.35,.05,.07],S),capsule([s*10.8,3,z],[s*10.8,3.55,z],.055,S)])),box([5.82,.12,5],[.47,.12,.2],W),
  // The chimney piece and the lost things on the floor come from interior.js, and
  // everything in the garden from garden.js: both measure themselves.
  // Chandelier: two rings, spokes and the rod to the ceiling.
  ring([0,7.8,0],2.2,.1,S),ring([0,8.8,0],1,.07,S),capsule([0,8,0],[0,10,0],.06,S),...spokes,
  // Garden walls and railings. They continue outwards far past the player's
  // bounds, so the top is a ledge to sit on rather than a way out.
  ...both(s=>[box([s*11.7,1.2,-20],[.25,1.2,8.2],S),box([s*13.65,2.55,-21],[2,2.55,10],S)]),box([0,1.2,-27.5],[12,1.2,.2],S),box([0,2.55,-29.45],[14,2.55,2],S)
 ];
}
// Sofa, coffee table, instruments and the band, fitted to the models' bounds.
export function furnitureSolids(){
 const table=both(i=>both(j=>[capsule([7+i*1.78,0,.1+j*1.78],[7+i*1.78,1.45,.1+j*1.78],.17,W)]).flat());
 // Limbs are capsules between the joints of each man's average pose over the song.
 const player=(legs,torso,shoulders,head,arms)=>[
  ...legs.flatMap(([a,b,c])=>[capsule(a,b,.17,C),capsule(b,c,.13,C)]),capsule(...torso,.29,C),capsule(...shoulders,.15,C),sphere([head[0],head[1]+.16,head[2]+.02],.21,C),
  ...arms.flatMap(([a,b,c])=>[capsule(a,b,.1,C),capsule(b,c,.075,C)])];
 return [
  box([9.05,.65,4.1],[.93,.53,2.6],C),box([9.62,1.35,4.1],[.48,.85,2.45],C),box([9.97,1.5,4.1],[.12,.94,1.3],W),...[1.5,6.7].map(z=>box([8.98,1.02,z],[.88,.85,.4],C)),
  box([7,1.49,.1],[1.96,.075,1.96],W),...table,capsule([7,1.5,.1],[7,2.12,.1],.08,S),
  // Drum kit: kick, snare, rack tom, floor tom, stool, then the metal on its stands.
  cylinder([0,1.05,-6.79],.66,.33,2,C),cylinder([.32,1.8,-7.45],.39,.14,1,C),cylinder([.06,2.05,-6.88],.37,.24,1,C),cylinder([-.7,1.45,-7.54],.44,.39,1,C),cylinder([.22,1.42,-8.64],.38,.07,1,C),capsule([.22,.4,-8.64],[.22,1.4,-8.64],.05,S),
  cylinder([1.06,2.27,-7.22],.37,.05,1,S),capsule([1.06,.4,-7.22],[1.06,2.42,-7.22],.035,S),...both(s=>[cylinder([s*1.4,3.05,-7.18],.64,.03,1,S),capsule([s*1.4,.4,-7.18],[s*1.4,3,-7.18],.035,S)]),
  // Microphones: round base, stand, and the arm that carries the capsule to the singer.
  ...[[[-2.6,3.78,-5.45],[-2.84,3.67,-5.83]],[[2.6,3.78,-4.95],[2.33,3.83,-5.32]]].flatMap(([clip,grille])=>[cylinder([clip[0],.45,clip[2]],.32,.04,1,S),capsule([clip[0],.4,clip[2]],clip,.04,S),capsule(clip,grille,.03,S),sphere(grille,.11,S)]),
  // Upright bass: two wide bouts, waist, neck and scroll. Then the guitar on his strap.
  capsule([-2.78,.89,-5.87],[-2.78,1.35,-5.94],.22,W),capsule([-2.03,.96,-5.45],[-2.03,1.41,-5.52],.22,W),capsule([-2.42,.89,-5.63],[-2.42,2.59,-5.91],.2,W),capsule([-2.66,1.48,-5.88],[-2.66,2.37,-6.03],.2,W),capsule([-2.16,1.52,-5.6],[-2.16,2.41,-5.75],.2,W),capsule([-2.44,2.69,-5.88],[-2.44,3.98,-6.08],.06,W),capsule([-2.42,3.99,-6.13],[-2.41,4.16,-6.18],.09,W),
  capsule([1.68,2.8,-5.6],[2.01,2.95,-5.49],.13,W),capsule([1.89,2.25,-5.49],[2.22,2.4,-5.38],.13,W),capsule([1.73,2.5,-5.56],[2.49,2.85,-5.32],.13,W),capsule([2.03,2.85,-5.48],[2.34,3,-5.38],.12,W),capsule([2.17,2.49,-5.41],[2.49,2.63,-5.31],.12,W),capsule([2.47,2.85,-5.24],[3.4,3.27,-5],.05,W),
  ...player([[[-2.73,2.46,-6.57],[-2.6,1.54,-6.35],[-2.62,.59,-6.6]],[[-3.21,2.46,-6.5],[-3.27,1.54,-6.23],[-3.26,.59,-6.44]]],[[-2.99,2.45,-6.6],[-2.94,3.3,-6.42]],[[-2.58,3.5,-6.47],[-3.27,3.47,-6.27]],[-2.91,3.93,-6.3],[[[-2.52,3.52,-6.49],[-2.05,3.21,-6.37],[-2.38,3.24,-5.88]],[[-3.33,3.48,-6.25],[-3.21,3.03,-5.93],[-2.98,2.62,-5.58]]]),
  ...player([[[2.48,2.52,-5.89],[2.59,1.6,-5.55],[2.59,.61,-5.75]],[[1.97,2.53,-5.96],[1.87,1.56,-5.76],[1.91,.6,-6.1]]],[[2.24,2.52,-6],[2.2,3.38,-5.8]],[[2.55,3.56,-5.66],[1.83,3.56,-5.74]],[2.17,4.02,-5.56],[[[2.62,3.57,-5.65],[2.86,3.03,-5.66],[2.95,2.87,-5.09]],[[1.76,3.57,-5.75],[1.59,3.04,-5.56],[1.94,2.68,-5.22]]]),
  ...player([[[.42,1.76,-8.67],[.81,1.57,-7.86],[.96,.68,-7.62]],[[-.02,1.76,-8.69],[-.23,1.58,-7.81],[-.05,.71,-7.55]]],[[.21,1.73,-8.74],[.21,2.55,-8.68]],[[.52,2.73,-8.59],[-.11,2.74,-8.62]],[.21,3.15,-8.49],[[[.58,2.74,-8.59],[.97,2.4,-8.63],[.62,2.29,-8.22]],[[-.17,2.75,-8.63],[-.4,2.37,-8.48],[-.13,2.58,-8.14]]])
 ];
}
// Headboard and turned posts; the mattress, cover and sleepers are a height field.
export function bedSolids(heights){
 return [box([11.03,1.75,8.4],[.12,1.4,2.05],W),capsule([11.05,3.1,8.4],[11.05,3.3,8.4],.16,W),
  ...[6.35,10.45].flatMap(z=>[capsule([6.05,0,z],[6.05,1.3,z],.14,W),capsule([11.08,0,z],[11.08,3.5,z],.14,W)]),...(heights?[heights]:[])];
}
// Rasterises triangles seen from above into a height field. `triangles` calls
// visit(ax,ay,az,bx,by,bz,cx,cy,cz) once per world-space triangle.
export function fieldFromTriangles(triangles,{x0,z0,x1,z1,cell},o={}){
 const nx=Math.ceil((x1-x0)/cell)+1,nz=Math.ceil((z1-z0)/cell)+1,H=new Float32Array(nx*nz);
 triangles((ax,ay,az,bx,by,bz,cx,cy,cz)=>{
  const det=(bz-cz)*(ax-cx)+(cx-bx)*(az-cz);if(abs(det)<1e-9)return;
  const i0=max(0,Math.ceil((min(ax,bx,cx)-x0)/cell)),i1=min(nx-1,Math.floor((max(ax,bx,cx)-x0)/cell)),j0=max(0,Math.ceil((min(az,bz,cz)-z0)/cell)),j1=min(nz-1,Math.floor((max(az,bz,cz)-z0)/cell));
  for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){const x=x0+i*cell,z=z0+j*cell,u=((bz-cz)*(x-cx)+(cx-bx)*(z-cz))/det,v=((cz-az)*(x-cx)+(ax-cx)*(z-cz))/det,w=1-u-v;if(u<-.001||v<-.001||w<-.001)continue;const y=u*ay+v*by+w*cy,k=j*nx+i;if(y>H[k])H[k]=y;}});
 // Two light blurs round cloth folds and close single-cell gaps.
 for(let pass=0;pass<2;pass++){const src=H.slice();for(let j=1;j<nz-1;j++)for(let i=1;i<nx-1;i++){const k=j*nx+i;H[k]=(src[k]*4+(src[k-1]+src[k+1]+src[k-nx]+src[k+nx])*2+src[k-nx-1]+src[k-nx+1]+src[k+nx-1]+src[k+nx+1])/16;}}
 return field(x0,z0,cell,nx,nz,H,{surface:'cloth',...o});
}
