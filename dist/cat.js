import * as T from './vendor/three.module.js';
import {skin,eye} from './skin.js?v=19';

// The Sphynx, in two halves that only meet through the plain `cat` object:
//  - a brain (createCat/stepCat/catHud), pure numbers, no scene needed;
//  - an actor (bindCat), which poses the model to show what the brain is doing.
// Rules the player can learn: noise and closeness wake her, freezing under her
// stare calms her, and she leaps to where you were, so sidestep the wiggle.

// ------------------------------------------------------------------ the room
const FLOOR=.025,REACH_Y=1.7;
// Things she can land on: x0,x1,z0,z1,top. Below a top a spider is sheltered.
const TOPS=[[5,9,-1.9,2.1,1.57],[8.1,10.1,1.1,7.1,.95],[6.1,11,6.4,10.4,1.22],[-6,6,-9,-5,.415]];
// Where she never lands: gallery stairs, fireplace, and on top of the band.
const NO_GO=[[-10.9,-7.2,-6,8.4],[9.6,12,-3.4,2]],KEEP_OFF=[[-2.8,-6.7,.9],[0,-7.7,1.3],[2.4,-6.2,.9]];
const within=(b,x,z)=>x>b[0]&&x<b[1]&&z>b[2]&&z<b[3];
const clamp=(v,a=0,b=1)=>v<a?a:v>b?b:v,lerp=(a,b,u)=>a+(b-a)*u,wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
export function groundAt(x,z){let y=Math.abs(x)<6&&z>-8&&z<6?FLOOR:0;for(const b of TOPS)if(within(b,x,z)&&b[4]>y)y=b[4];return y;}
// Safe floor spots with the way she faces: away from the first steps of the
// player (-1,9), the garden doorway and the foot of the gallery stairs.
export const HOMES=[[4.15,4.9,-.85],[-5.2,1.4,.5],[1.4,-2.3,-.2],[7.9,-5.2,-.75]];
export const homeFor=night=>HOMES[(Math.max(1,Math.floor(night))-1)%HOMES.length];

// ------------------------------------------------------------------ the brain
const NOTICE=.3,ALERT=.65,TURN={curious:1.5,alert:2.6,crouch:4.5,return:3.4};
export function createCat({home,territory,night=1}={}){
 const n=Math.min(5,Math.max(0,Math.floor(night)-1)),[x,z,yaw=Math.atan2(-1-x,9-z)]=home||homeFor(night),y=groundAt(x,z);
 return {x,y,z,yaw,state:'groom',time:0,level:0,home:{x,z,yaw},territory:territory??Math.min(5.6,4.5+.22*n),
  // Gentle difficulty: keener ears, a shorter stare, a slightly wider swipe.
  keen:2*(1+.12*n),calm:.32-.02*n,stare:1-.09*n,crouchTime:.62-.022*n,swipe:.62+.03*n,tries:n<2?2:3,
  tx:x+Math.sin(yaw),ty:.3,tz:z+Math.cos(yaw),                      // what she is attending to
  blocked:false,vulnerable:false,misses:0,sulk:0,near:0,                  // near: 0..1, how narrow the last dodge was
  step:0,turning:0,hop:0,leap:{x0:0,y0:0,z0:0,x1:0,y1:0,z1:0,h:0,t:1,T:1},
  events:[],hud:{level:0,state:'groom',label:'Grooming'}};
}
// Can she get at a spider standing here? Walls above her reach, the underside
// of furniture and anything beyond her territory are safe.
export function catCanReach(cat,p){
 const x=p.x,y=p.y||0,z=p.z;if(y>=REACH_Y||Math.hypot(x-cat.home.x,z-cat.home.z)>cat.territory||Math.hypot(x-cat.x,z-cat.z)>4.8)return false;
 for(const b of NO_GO)if(within(b,x,z))return false;
 return !sheltered(x,y,z);
}
function sheltered(x,y,z){for(const b of TOPS)if(b[4]>.6&&within(b,x,z)&&y<b[4]-(b[0]===5?.1:.55))return true;return false;}
// Cheap line of sight against the big furniture, for callers without a raycast.
export function catSees(cat,p){
 const ex=cat.x+Math.sin(cat.yaw)*.3,ez=cat.z+Math.cos(cat.yaw)*.3,ey=cat.y+1.35;
 for(const b of TOPS){if(b[4]<.6||within(b,ex,ez))continue;
  for(let i=1;i<12;i++){const u=i/12,y=lerp(ey,(p.y||0)+.12,u);if(y<b[4]-.03&&y>b[4]-(b[0]===5?.35:2)&&within(b,lerp(ex,p.x,u),lerp(ez,p.z,u)))return false;}}
 return true;
}
function enter(cat,state,event){cat.state=state;cat.time=0;cat.vulnerable=state==='recover';if(event)cat.events.push(event);}
function sense(cat,dt,p){
 if(cat.sulk>0)cat.sulk-=dt;
 if(!p){cat.level=Math.max(0,cat.level-.6*dt);return;}
 const dx=p.x-cat.x,dz=p.z-cat.z,flat=Math.hypot(dx,dz),d=Math.hypot(flat,Math.max(0,(p.y||0)-.9)*.7);
 const facing=(dx*Math.sin(cat.yaw)+dz*Math.cos(cat.yaw))/Math.max(.01,flat),seen=p.visible!==false&&(facing>-.35||d<.8);
 const noise=clamp(p.noise||0),still=noise<.05,heard=Math.max(0,1-d/(cat.territory+2))*noise*(seen?1:.4);
 if(seen||heard>.05){cat.tx=p.x;cat.ty=(p.y||0)+.15;cat.tz=p.z;}
 // A frozen spider fades from her attention, except right under her nose.
 const gain=cat.keen*heard+(seen&&d<1.05?.3:0),loss=(still?cat.calm:.1)+(seen?0:.12);
 cat.level=clamp(cat.level+(gain-loss)*dt,0,cat.sulk>0?.25:cat.blocked?.9:1);
}
// Turning on her haunches comes in little shuffles rather than a smooth spin.
function turnTo(cat,dt,yaw,rate){
 const d=wrap(yaw-cat.yaw),a=Math.abs(d);if(a<.03)return a;
 cat.step+=dt*8;cat.turning=1;cat.yaw=wrap(cat.yaw+Math.sign(d)*Math.min(a,rate*dt*(.3+1.4*Math.sin(cat.step)**2)));return a;
}
const bearing=(cat,x,z)=>Math.hypot(x-cat.x,z-cat.z)<.12?cat.yaw:Math.atan2(x-cat.x,z-cat.z);
function launch(cat,x,y,z,T,h){const l=cat.leap;l.x0=cat.x;l.y0=cat.y;l.z0=cat.z;l.x1=x;l.y1=y;l.z1=z;l.t=0;l.T=T;l.h=h;}
function fly(cat,dt){const l=cat.leap;l.t=Math.min(l.T,l.t+dt);const u=l.t/l.T;cat.x=lerp(l.x0,l.x1,u);cat.z=lerp(l.z0,l.z1,u);cat.y=lerp(l.y0,l.y1,u)+4*l.h*u*(1-u);return u>=1;}
function settle(cat){cat.misses=0;const away=Math.hypot(cat.x-cat.home.x,cat.z-cat.home.z)>.15;enter(cat,away?'return':'groom','calm');}
// The leap is fixed the moment it starts: paws land where the spider was.
function pounce(cat,p){
 const y0=p.y||0,ground=groundAt(p.x,p.z),y=!p.airborne&&Math.abs(y0-ground)<.75?Math.max(y0,ground):ground;
 const yaw=bearing(cat,p.x,p.z),d=Math.hypot(p.x-cat.x,p.z-cat.z),back=Math.min(d,y>.6?.12:.45);
 let x=p.x-Math.sin(yaw)*back,z=p.z-Math.cos(yaw)*back;
 for(const o of KEEP_OFF){const q=Math.hypot(x-o[0],z-o[1]);if(q<o[2]){const k=o[2]/Math.max(.01,q);x=o[0]+(x-o[0])*k;z=o[1]+(z-o[1])*k;}}
 cat.yaw=yaw;cat.aim={x:p.x,y,z:p.z};
 launch(cat,clamp(x,-11.1,11.1),y,clamp(z,-11.2,11.1),.36+.045*d,.3+.13*d);enter(cat,'pounce','pounce');
}
function land(cat,p){
 cat.level=.8;if(!p)return settle(cat);
 const d=Math.hypot(p.x-cat.aim.x,p.z-cat.aim.z),up=(p.y||0)-cat.aim.y;
 if(d<cat.swipe&&up<(p.airborne?.55:1.4)&&up>-.6){cat.level=0;cat.misses=0;cat.sulk=3;return enter(cat,'gloat','catch');}
 cat.near=clamp(1-(d-cat.swipe)/1.2);cat.misses++;enter(cat,'recover','miss');
}
const THINK={
 groom(cat,dt){if(cat.level>NOTICE)enter(cat,'curious','notice');else if(cat.time>.6)turnTo(cat,dt,cat.home.yaw,1.2);},
 curious(cat,dt){
  const a=Math.abs(wrap(bearing(cat,cat.tx,cat.tz)-cat.yaw));if(a>1||(cat.turning>.3&&a>.35))turnTo(cat,dt,bearing(cat,cat.tx,cat.tz),TURN.curious);
  if(cat.level>ALERT&&cat.time>.35)enter(cat,'alert','alert');else if(cat.level<.1&&cat.time>1.4)settle(cat);
 },
 alert(cat,dt,p){
  const a=turnTo(cat,dt,bearing(cat,cat.tx,cat.tz),TURN.alert);cat.blocked=!!p&&!catCanReach(cat,p);
  if(p&&!cat.blocked&&cat.level>=1&&cat.time>cat.stare&&a<.35)enter(cat,'crouch','crouch');
  else if(cat.level<.35){cat.blocked=false;enter(cat,'curious');}
 },
 crouch(cat,dt,p){
  if(!p)return settle(cat);
  turnTo(cat,dt,bearing(cat,p.x,p.z),TURN.crouch);
  if(!catCanReach(cat,p)){cat.level=.85;cat.blocked=true;return enter(cat,'alert');}
  if(cat.time>=cat.crouchTime)pounce(cat,p);
 },
 pounce(cat,dt,p){if(fly(cat,dt))land(cat,p);},
 // Head-shake: the window in which she cannot strike.
 recover(cat){if(cat.time<1.2)return;if(cat.misses>=cat.tries){cat.sulk=5;settle(cat);}else if(cat.level>ALERT)enter(cat,'alert','alert');else enter(cat,'curious');},
 gloat(cat){if(cat.time>2.6)settle(cat);},
 // There is no walk cycle on this rig, so she goes home in dignified hops.
 return(cat,dt){
  const h=cat.home,l=cat.leap,dx=h.x-cat.x,dz=h.z-cat.z,d=Math.hypot(dx,dz);
  if(l.t<l.T){if(fly(cat,dt))cat.hop=0;return;}
  if(cat.level>ALERT)return enter(cat,'alert','alert');
  if(d<.05){if(turnTo(cat,dt,h.yaw,TURN.return)<.1)enter(cat,'groom');return;}
  cat.hop+=dt;if(turnTo(cat,dt,Math.atan2(dx,dz),TURN.return)>.12||cat.hop<.16)return;
  const s=Math.min(1,.85/d),x=cat.x+dx*s,z=cat.z+dz*s,y=groundAt(x,z);launch(cat,x,y,z,.4+.12*Math.abs(y-cat.y),.16+.3*Math.max(0,y-cat.y));
 }
};
// p: {x,y,z,noise,visible,airborne,active}. The returned list is reused, so
// read it before the next step.
export function stepCat(cat,dt,p){
 cat.events.length=0;const q=p&&p.active!==false?p:null;
 cat.time+=dt;cat.turning=Math.max(0,cat.turning-dt*5);
 if(cat.state!=='crouch'&&cat.state!=='pounce'&&cat.state!=='gloat')sense(cat,dt,q);else if(q&&cat.state==='crouch'){cat.tx=q.x;cat.ty=(q.y||0)+.15;cat.tz=q.z;}
 THINK[cat.state](cat,dt,q);return cat.events;
}
const LABEL={groom:'Grooming',curious:'Listening',alert:'Watching you',crouch:'About to pounce',pounce:'Pouncing',recover:'Missed',gloat:'Smug',return:'Heading home'};
export function catHud(cat){const h=cat.hud;h.level=cat.state==='crouch'||cat.state==='pounce'?1:cat.level;h.state=cat.state;h.label=cat.state==='alert'&&cat.blocked?'Out of her reach':LABEL[cat.state];return h;}
// Keeps the spider from walking through her: returns the push along x,z.
export function catPush(cat,x,y,z,out={x:0,z:0}){
 out.x=out.z=0;const dx=x-cat.x,dz=z-cat.z,d=Math.hypot(dx,dz),r=.52;
 if(cat.state!=='pounce'&&d<r&&y<cat.y+1.4&&y>cat.y-.3){const k=d>.01?(r-d)/d:0;out.x=k?dx*k:r;out.z=dz*k;}return out;
}

// ------------------------------------------------------------------ the body
// The sculpt was posed once, mid-lick: the raised paw is welded to the cheek,
// the forelegs to the chest, and there are no hind-leg bones. limber() cuts
// those welds, heals the skin behind them and adds feet and upper-arm bones.
const SPINE=['body','spine','neck','head'],EXTRA=['footL','footR','upperL','upperR'];
const HEEL=[.19,.085,-.37],ANKLE=[.18,.046,-.12],TOES=[.175,.036,.10];
const V=(x,y,z)=>new T.Vector3(x,y,z),smooth=(a,b,v)=>{const u=clamp((v-a)/(b-a));return u*u*(3-2*u);};
function coneDistance(x,y,z,a,b,r1,r2){const bx=b[0]-a[0],by=b[1]-a[1],bz=b[2]-a[2],px=x-a[0],py=y-a[1],pz=z-a[2],h=clamp((px*bx+py*by+pz*bz)/(bx*bx+by*by+bz*bz));return Math.hypot(px-bx*h,py-by*h,pz-bz*h)-lerp(r1,r2,h);}
function ellDistance(x,y,z,c,r){const px=(x-c[0])/r[0],py=(y-c[1])/r[1],pz=(z-c[2])/r[2],k=Math.hypot(px,py,pz);return k*(k-1)/Math.max(1e-6,Math.hypot(px/r[0],py/r[1],pz/r[2]));}
// Growable copy of a geometry: new skin is always cloned from existing skin so
// colour, thinness and weights stay consistent.
function clay(g){
 const data={},size={};for(const k of ['position','normal','uv','thin']){size[k]=g.attributes[k].itemSize;data[k]=[];const a=g.attributes[k];for(let v=0;v<a.count;v++)for(let c=0;c<size[k];c++)data[k].push(a.getComponent(v,c));}
 size.skinIndex=size.skinWeight=4;data.skinIndex=[];data.skinWeight=[];size.color=3;data.color=Array(g.attributes.position.count*3).fill(1); // tint, to match grafts
 return {data,size,index:[],get count(){return data.position.length/3;},get:(v,k='position')=>V(...data[k].slice(v*3,v*3+3)),
  copy(v,p,n){for(const k in data)for(let c=0;c<size[k];c++)data[k].push(data[k][v*size[k]+c]);const i=this.count-1;p.toArray(data.position,i*3);n.toArray(data.normal,i*3);return i;}};
}
function limber(mesh,scene){
 const bones=[...mesh.skeleton.bones],inverses=[...mesh.skeleton.boneInverses],id=n=>bones.findIndex(b=>b.name===n);
 const at=n=>V().setFromMatrixPosition(inverses[id(n)].clone().invert());
 for(const name of EXTRA){const s=name.endsWith('L')?1:-1,b=new T.Bone();b.name=name;scene.add(b);bones.push(b);
  inverses.push(name.startsWith('foot')?new T.Matrix4().makeTranslation(-s*HEEL[0],-HEEL[1],-HEEL[2]):inverses[id(s>0?'armL':'armR')].clone());}
 const g=mesh.geometry,I=g.index.array,n=g.attributes.position.count,c=clay(g),J=g.attributes.skinIndex,W=g.attributes.skinWeight,w=new Float32Array(bones.length),limb=new Uint8Array(n),weld=new Float32Array(n);
 const ids=l=>l.map(id),arm=ids(['armL','armR']),low=ids(['forearmL','handL','forearmR','paw']),torso=ids(SPINE),tip=ids(['tail002','tail003','tail004']),body=id('body'),spine=id('spine'),foot=id('footL');
 for(let v=0;v<n;v++){
  w.fill(0);for(let k=0;k<4;k++)w[J.getComponent(v,k)]+=W.getComponent(v,k);
  const x=g.attributes.position.getX(v),y=g.attributes.position.getY(v),z=g.attributes.position.getZ(v),ax=Math.abs(x);
  let a=0,b=0,u=0;for(const i of low)a+=w[i];for(const i of torso)b+=w[i];for(const i of arm)u+=w[i];
  let e=0;for(const i of tip)e+=w[i];
  limb[v]=(a>0&&a>=b)||(u>0&&b<.02)?1:e>b?2:b>0?0:3;weld[v]=limb[v]===3?0:limb[v]?b:a+e+(x<0?u*.7:0);
  if(limb[v]===1||limb[v]===2)for(const i of torso)w[i]=0;else{for(const i of arm){w[spine]+=w[i];w[i]=0;}for(const i of low)w[i]=0;}
  if(limb[v]!==2&&b>0)for(const i of tip)w[i]=0;
  // A wider waist blend than the sculpt's, so crouching bends rather than folds.
  const waist=w[body]+w[spine];if(waist>0&&limb[v]===0){w[spine]=waist*smooth(-.17,.17,(y-.42)*.83+(z+.16)*.2);w[body]=waist-w[spine];}
  if(w[body]>.01){
   const f=Math.min(coneDistance(ax,y,z,HEEL,ANKLE,.052,.054),coneDistance(ax,y,z,ANKLE,TOES,.055,.046),ellDistance(ax,y,z,[.175,.03,.125],[.064,.034,.045]));
   const r=Math.min(ellDistance(ax,y,z,[.165,.25,-.27],[.13,.2,.24]),ellDistance(ax,y,z,[0,.3,-.36],[.215,.25,.235]),ellDistance(ax,y,z,[0,.34,-.12],[.2,.23,.23])),k=1/(1+Math.exp((f-r)/.02));
   w[foot+(x<0?1:0)]=w[body]*k;w[body]*=1-k;
  }
  const top=[...w.keys()].sort((a,b)=>w[b]-w[a]).slice(0,4),sum=top.reduce((s,i)=>s+w[i],0);
  for(const i of top){c.data.skinIndex.push(i);c.data.skinWeight.push(w[i]/sum);}
 }
 for(let v=0;v<n;v++)if(limb[v]===0&&weld[v]>.2)limb[v]=4;
 heal(c,I,n,limb,weld,swatch(mesh.material.map));
 for(const s of ['L','R'])capsule(c,at('arm'+s),at('forearm'+s),at(s==='L'?'handL':'paw'),id('upper'+s),id('forearm'+s),n,charts(I,n));
 const geo=new T.BufferGeometry();for(const k in c.data)geo.setAttribute(k,k==='skinIndex'?new T.Uint16BufferAttribute(c.data[k],4):new T.Float32BufferAttribute(c.data[k],c.size[k]));
 geo.setIndex(c.index);g.dispose();mesh.geometry=geo;mesh.bind(new T.Skeleton(bones,inverses),mesh.bindMatrix);
}
// Vertex kinds: 0 trunk, 1 foreleg, 2 tail tip, 3 root of the tail (joined to
// both), 4 trunk skin pulled out of shape by a weld, which is discarded.
const welded=(a,b)=>a===b?a===4:a!==3&&b!==3;
// Drops the triangles that weld limb to body, then closes every hole they leave
// with a cap and, on the trunk, a mirror image of her untouched other side.
function swatch(map){
 const S=128,x=Object.assign(document.createElement('canvas'),{width:S,height:S}).getContext('2d',{willReadFrequently:true});x.drawImage(map.image,0,0,S,S);const d=x.getImageData(0,0,S,S).data,at=v=>Math.min(S-1,Math.max(0,Math.floor(v*S)));
 return (c,v)=>{const i=(at(c.data.uv[v*2+1])*S+at(c.data.uv[v*2]))*4;return [0,1,2].map(k=>(d[i+k]/255)**2.2+.01);}; // small on purpose: averages out the pores
}
function heal(c,I,n,limb,weld,colour){
 const seen=new Map(),can=new Uint32Array(n),P=c.data.position,E=1e6,q=V(),clean=[];
 for(let v=0;v<n;v++){const k=P.slice(v*3,v*3+3).map(x=>Math.round(x*1e5)).join();if(!seen.has(k))seen.set(k,v);can[v]=seen.get(k);if(weld[v]<.005)clean.push([limb[v],v,c.get(v)]);} // UV seams duplicate vertices
 const nearest=(kind,p)=>{let best=9,hit=clean[0];for(const o of clean)if(o[0]===kind){const d=o[2].distanceToSquared(p);if(d<best){best=d;hit=o;}}return hit;};
 // Welds also puffed up the skin around them; ease it back to the chest.
 for(let v=0;v<n;v++)if(limb[v]===0&&weld[v]>.03&&P[v*3+1]<.9&&P[v*3+1]>.15){const p=c.get(v),h=.002,d=trunkDistance(p.x,p.y,p.z),k=smooth(.02,.2,weld[v])*Math.max(0,d-.002)/h;q.set(trunkDistance(p.x+h,p.y,p.z)-d,trunkDistance(p.x,p.y+h,p.z)-d,trunkDistance(p.x,p.y,p.z+h)-d);p.addScaledVector(q,-k).toArray(P,v*3);}
 const open=new Map(),have=new Set(),next=new Map();
 for(let i=0;i<I.length;i+=3){const t=[I[i],I[i+1],I[i+2]],whole=!welded(limb[t[0]],limb[t[1]])&&!welded(limb[t[1]],limb[t[2]])&&!welded(limb[t[2]],limb[t[0]]);if(whole)c.index.push(...t);
  for(let k=0;k<3;k++){const a=t[k],b=t[(k+1)%3];if(whole)have.add(can[a]*E+can[b]);else if(!welded(limb[a],limb[b]))open.set(can[a]*E+can[b],[a,can[b]]);}}
 for(const [e,[v,to]] of open)if(!have.has(e)&&have.has(to*E+can[v]))next.set(can[v],[v,to]);
 const kept=c.index.length;
 while(next.size){
  let [at]=next.keys();const loop=[];while(next.has(at)){const [v,to]=next.get(at);next.delete(at);loop.push(v);at=to;}if(loop.length<3)continue;
  const p=loop.map(v=>c.get(v)),mid=p.reduce((s,o)=>s.add(o),V()).divideScalar(p.length),kind=limb[loop[0]],face=V();
  p.forEach((o,i)=>face.add(q.copy(o).sub(mid).cross(p[(i+1)%p.length].clone().sub(mid))));face.normalize();
  if(!kind){const seam=loop.map((v,i)=>{const a=colour(c,v),b=colour(c,nearest(0,q.copy(p[i]).setX(-p[i].x))[1]);return [p[i],a.map((x,k)=>x/b[k]),b];}),like=nearest(0,q.copy(mid).setX(-mid.x))[1];graft(c,kept,p,mid,face,limb,seam,like,colour(c,like));continue;}
  const like=nearest(kind,mid)[1],rim=loop.map((v,i)=>paint(c,c.copy(v,p[i],p[i].clone().sub(mid).normalize().multiplyScalar(.7).add(face).normalize()),like));
  while(rim.length>2){let best=9,b=0;const L=rim.length;for(let i=0;i<L;i++){const d=c.get(rim[(i+L-1)%L]).distanceTo(c.get(rim[(i+1)%L]));if(d<best){best=d;b=i;}}c.index.push(rim[(b+L-1)%L],rim[b],rim[(b+1)%L]);rim.splice(b,1);}
 }
}
// Plain skin read from around one clean spot of the map (never a single texel:
// normal mapping needs the coordinates to vary).
function paint(c,i,like){const p=c.get(i).sub(c.get(like));c.data.uv[i*2]=c.data.uv[like*2]+.08*(p.x+p.z);c.data.uv[i*2+1]=c.data.uv[like*2+1]+.08*p.y;return i;}
const trunkDistance=(x,y,z)=>Math.min(ellDistance(x,y,z,[0,.66,.06],[.17,.22,.18]),ellDistance(x,y,z,[0,.34,-.12],[.2,.23,.23]),coneDistance(x,y,z,[0,.42,-.3],[0,.8,-.02],.215,.185));
function graft(c,kept,loop,mid,face,limb,seam,like,base){
 const e1=loop[0].clone().sub(mid).projectOnPlane(face).normalize(),e2=face.clone().cross(e1),ring=loop.map(o=>o.clone().sub(mid)).map(o=>[o.dot(e1),o.dot(e2)]),made=new Map(),q=V();
 const inside=(p,k)=>{q.copy(p).sub(mid);if(Math.abs(q.dot(face))>.09)return false;const x=q.dot(e1)/k,y=q.dot(e2)/k;let odd=false;for(let i=0,j=ring.length-1;i<ring.length;j=i++){const [ax,ay]=ring[i],[bx,by]=ring[j];if(ay>y!==by>y&&x<(bx-ax)*(y-ay)/(by-ay)+ax)odd=!odd;}return odd;};
 // Shading was baked into the skin, so the graft is tinted to agree with its rim.
 const tint=(p,v,plain)=>{let sum=0;const t=[0,0,0];for(const [o,ratio,rim] of seam){const w=1/(p.distanceToSquared(o)+1e-4);sum+=w;for(let i=0;i<3;i++)t[i]+=(plain?rim[i]/base[i]:ratio[i])*w;}t.forEach((x,i)=>c.data.color[v*3+i]=clamp(x/sum,.4,1.6));};
 // The mirror image's margin dives under the surrounding skin, so no seam or flicker shows.
 const flip=v=>{if(!made.has(v)){const p=c.get(v),m=c.get(v,'normal');p.x*=-1;m.x*=-1;const i=c.copy(v,p.addScaledVector(m,inside(p,.98)?0:-.005),m);tint(p,i);made.set(v,i);}return made.get(v);},w=V();
 for(let i=0;i<kept;i+=3){const t=c.index.slice(i,i+3);if(limb[t[0]])continue;
  w.set(0,0,0);for(const v of t)w.add(c.get(v));w.divideScalar(3).setX(-w.x);if(inside(w,1.15))c.index.push(flip(t[1]),flip(t[0]),flip(t[2]));}
 // Where both sides were welded there is nothing to mirror: underlay the chest
 // and belly shapes the sculpt was built from.
 const G=36,R=.26,row=[],n=V();if(mid.y>.9||mid.z<-.2)return;
 for(let j=0;j<=G;j++)for(let i=0;i<=G;i++){
  w.copy(mid).addScaledVector(e1,(i/G*2-1)*R).addScaledVector(e2,(j/G*2-1)*R);const ok=inside(w,1.5);w.addScaledVector(face,.12);let d=1;
  for(let s=0;ok&&s<40&&d>.0008;s++){d=trunkDistance(w.x,w.y,w.z);w.addScaledVector(face,-d);}
  if(d>.0008){row.push(-1);continue;}
  const h=.002;d=trunkDistance(w.x,w.y,w.z);n.set(trunkDistance(w.x+h,w.y,w.z)-d,trunkDistance(w.x,w.y+h,w.z)-d,trunkDistance(w.x,w.y,w.z+h)-d).normalize();
  const v=paint(c,c.copy(like,w.addScaledVector(n,-.004),n),like);tint(w,v,true);row.push(v);
 }
 for(let j=0;j<G;j++)for(let i=0;i<G;i++){const a=j*(G+1)+i,q=[row[a],row[a+1],row[a+G+2],row[a+G+1]];if(q.every(v=>v>=0))c.index.push(q[0],q[1],q[2],q[0],q[2],q[3]);}
}
// Which UV island each vertex belongs to (islands never share vertices).
function charts(I,n){const up=new Uint32Array(n).map((_,i)=>i),find=v=>{while(up[v]!==v)v=up[v]=up[up[v]];return v;};for(let i=0;i<I.length;i+=3){up[find(I[i+1])]=find(I[i]);up[find(I[i+2])]=find(I[i]);}return up.map((_,i)=>find(i));}
// A whole upper arm, tucked inside the chest until she reaches out. Each strip
// borrows its skin from one UV island of the forearm below it.
function capsule(c,a,b,wrist,bone,forearm,n,chart){
 const axis=b.clone().sub(a),len=axis.length(),S=12,rows=[[-1,0],[-.7,.7],[0,1],[.33,1],[.66,1],[1,1],[1.7,.7],[2,0]],pool=[],w=V();axis.divideScalar(len);
 const e1=V(1,0,0).projectOnPlane(axis).normalize(),e2=axis.clone().cross(e1),low=wrist.clone().sub(b),round=s=>e1.clone().multiplyScalar(Math.cos(s/S*Math.PI*2)).addScaledVector(e2,Math.sin(s/S*Math.PI*2));
 for(let v=0;v<n;v++)if(c.data.skinIndex[v*4]===forearm&&c.data.skinWeight[v*4]>.8)pool.push([v,c.get(v)]);
 const nearest=(u,out,island)=>{w.copy(b).addScaledVector(low,.25+.6*u).addScaledVector(out,.045);let hit=pool[0][0],best=9;for(const [v,p] of pool)if(island===undefined||chart[v]===island){const d=p.distanceToSquared(w);if(d<best){best=d;hit=v;}}return hit;};
 for(let s=0;s<S;s++){const island=chart[nearest(.5,round(s+.5))],first=c.count;
  for(const [h,k] of rows)for(const out of [round(s),round(s+1)]){
   const u=clamp(h),r=lerp(.058,.05,u),cap=h<0?h:h>1?h-1:0,p=a.clone().addScaledVector(axis,u*len+cap*r).addScaledVector(out,r*k),m=out.clone().multiplyScalar(k).addScaledVector(axis,cap).normalize();
   const i=c.copy(nearest(u,out,island),p,m);for(let j=0;j<4;j++){c.data.skinIndex[i*4+j]=j?0:bone;c.data.skinWeight[i*4+j]=j?0:1;}
  }
  for(let r=0;r<rows.length-1;r++){const i=first+r*2;c.index.push(i,i+1,i+2,i+1,i+3,i+2);}
 }
}

// ------------------------------------------------------------------ skin and eyes
// One material for both eyes: pupils that open from slit to round, lids, a
// small independent gaze, and the green-gold shine of light coming back out.
const EYE_R=.0322,GLSL_AXIS='vec3 eyeForward(float side){return vec3(side*.287,.038,.957);}';
function catEye(material){
 const m=eye(material),u=m.userData.eye={pupil:{value:.3},lid:{value:.2},shine:{value:0},gaze:{value:new T.Vector2()}};m.roughness=.35;
 m.onBeforeCompile=s=>{
  Object.assign(s.uniforms,u);
  s.vertexShader=s.vertexShader.replace('#include <common>',`#include <common>
attribute vec4 ball;uniform vec2 gaze;varying vec4 vBall;varying vec3 vLid;varying vec3 vEyeAxis;mat3 eyeTurn;${GLSL_AXIS}`)
   .replace('#include <beginnormal_vertex>',`#include <beginnormal_vertex>
{float a=gaze.x,b=gaze.y;eyeTurn=mat3(cos(a),0.,-sin(a),0.,1.,0.,sin(a),0.,cos(a))*mat3(1.,0.,0.,0.,cos(b),-sin(b),0.,sin(b),cos(b));}
objectNormal=eyeTurn*objectNormal;vBall=ball;vLid=eyeTurn*ball.xyz;`)
   .replace('#include <skinnormal_vertex>',`#include <skinnormal_vertex>
vEyeAxis=normalize(normalMatrix*mat3(skinMatrix)*eyeTurn*eyeForward(ball.w));`)
   .replace('#include <begin_vertex>',`#include <begin_vertex>\ntransformed+=(vLid-ball.xyz)*${EYE_R};`);
  s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>
uniform float pupil,lid,shine;varying vec4 vBall;varying vec3 vLid;varying vec3 vEyeAxis;${GLSL_AXIS}`)
   .replace('#include <map_fragment>',`vec3 ax=eyeForward(vBall.w),rt=normalize(cross(vec3(0.,1.,0.),ax));vec2 iris=vec2(dot(vBall.xyz,rt),dot(vBall.xyz,cross(ax,rt)));
float r=length(iris/mix(vec2(.15,.74),vec2(.5,.66),pupil)),hole=step(0.,dot(vBall.xyz,ax))*(1.-smoothstep(.94,1.04,r));
float fold=max(smoothstep(-.05,.05,vLid.y-mix(1.1,-.25,lid)),smoothstep(-.05,.05,mix(-1.1,-.25,lid*lid)-vLid.y));
diffuseColor.rgb=mix(diffuseColor.rgb*texture2D(map,vec2(.5)+vec2(iris.x,-iris.y)*.48).rgb,vec3(.004),hole);
diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.42,.24,.19),fold);`)
   .replace('#include <lights_physical_fragment>','#include <lights_physical_fragment>\nmaterial.clearcoat*=1.-fold;material.roughness=mix(material.roughness,.75,fold);')
   .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
totalEmissiveRadiance+=vec3(.62,.74,.30)*shine*hole*(1.-fold)*(1.-.35*r)*pow(max(0.,dot(normalize(vEyeAxis),normalize(vViewPosition))),7.);`);
 };
 m.customProgramCacheKey=()=>'sphynx eye';return m;
}
// Two charts of the baked albedo overlap, which left dark flecks on the chin and
// one wrist. Smudge those texels; the boxes are fractions of the atlas.
const FLECKS=[[.426,.858,.068,.05],[.497,.74,.032,.105]];
function mend(map){
 const im=map.image,W=im.width,H=im.height,make=(w,h)=>Object.assign(document.createElement('canvas'),{width:w,height:h}),big=make(W,H),x=big.getContext('2d'),dab=make(4,4),y=dab.getContext('2d');x.drawImage(im,0,0);
 for(const [u,v,w,h] of FLECKS){y.drawImage(im,u*W,v*H,w*W,h*H,0,0,4,4);for(let k=0;k<5;k++){const m=k*.05;x.globalAlpha=.45+.1*k;x.drawImage(dab,(u+w*m)*W,(v+h*m)*H,w*W*(1-2*m),h*H*(1-2*m));}}
 map.image=big;map.needsUpdate=true;return map;
}
function eyeBall(g){
 const p=g.attributes.position,b=new T.Box3().setFromBufferAttribute(p),c=b.getCenter(V()),a=new Float32Array(p.count*4),q=V();
 for(let i=0;i<p.count;i++){q.fromBufferAttribute(p,i).sub(c).divideScalar(EYE_R);a.set([q.x,q.y,q.z,Math.sign(c.x)],i*4);}g.setAttribute('ball',new T.BufferAttribute(a,4));
}
// Velvet sheen of the fine down, red-shifted light bleed, and ears that glow
// when a lamp is behind them (the exported 'Thin' mask).
function dress(scene){
 const parts={eyes:null,skin:null};let eyes=null;
 scene.traverse(o=>{if(!o.isMesh)return;
  if(o.material.name==='Sphynx skin'){
   const old=o.material,m=new T.MeshPhysicalMaterial({name:old.name,map:mend(old.map),normalMap:old.normalMap,roughnessMap:old.roughnessMap,roughness:1,vertexColors:true,sheen:.35,sheenRoughness:.75,sheenColor:new T.Color('#f3c9b6'),envMapIntensity:.8});
   o.geometry.setAttribute('thin',o.geometry.getAttribute('color'));o.geometry.deleteAttribute('color');
   o.material=skin(m,{thin:'thin',wrap:[.5,.24,.18],glow:'#f07a66',strength:.4});old.dispose();parts.skin=o;
  }else if(o.material.name==='Sphynx eyes'){eyes??=catEye(o.material);o.material=eyes;eyeBall(o.geometry);o.castShadow=false;}
 });
 parts.eyes=eyes.userData.eye;return parts;
}

// ------------------------------------------------------------------ the actor
// A pose is a handful of numbers; every state names the ones it changes and the
// actor eases towards them, so any state can cut into any other.
const SIT={rate:4,pitch:0,lift:0,air:0,squash:1,long:1,spine:0,sway:0,wiggle:0,paw:.17,wide:0,reach:0,trail:0,lick:0,look:1,nod:0,tilt:0,shake:0,ear:0,perk:0,tail:.0,tailUp:0,lash:0,tip:0,hz:1,pupil:.3,lid:.12,shine:0,breath:1};
const pose=o=>({...SIT,...o});
const POSES={
 groom:pose({rate:3,lick:1,look:0,lid:.42,pupil:.2,tip:.35,hz:.5}),
 curious:pose({rate:7,lick:.8,tilt:.2,perk:1,pupil:.45,lid:.02,shine:.35,tip:.5,hz:.8}),
 alert:pose({rate:7,spine:-.05,perk:.7,ear:.12,tail:.45,tip:1,hz:1.3,pupil:.85,lid:0,shine:.8,breath:.5}),
 crouch:pose({rate:13,pitch:.24,spine:.98,squash:.94,paw:.46,wide:.035,wiggle:1,ear:.8,tail:1,tailUp:.12,lash:.55,tip:.6,hz:3.2,pupil:1,lid:.06,shine:1,breath:.4}),
 pounce:pose({rate:24,air:1,spine:.35,long:1.08,squash:.95,reach:1,trail:1,ear:1,tail:1,tailUp:.25,pupil:1,shine:.9,lid:0}),
 land:pose({rate:20,pitch:.3,spine:.8,squash:.8,paw:.46,wide:.05,ear:.8,tail:.9,tailUp:.5,pupil:.9}),
 recover:pose({rate:9,spine:.12,shake:1,look:.25,nod:.25,ear:.5,tail:.7,lash:.35,tip:.5,hz:2,pupil:.4,lid:.75}),
 gloat:pose({rate:4,lick:1,look:0,lid:.62,pupil:.1,tail:.3,tip:.6,hz:.6}),
 home:pose({rate:12,spine:.4,paw:.34,look:.6,tail:1,tailUp:1.15,tip:.5,hz:1.2,pupil:.3,lid:.25}),
 hop:pose({rate:18,air:1,pitch:.35,spine:.5,reach:.55,trail:.2,lift:.07,look:.6,tail:1,tailUp:.9,pupil:.3,lid:.2})
};
const KEYS=Object.keys(SIT).filter(k=>k!=='rate'),SIZE=1.18,X=V(1,0,0),Y=V(0,1,0),Z=V(0,0,1);
const SOLE=[V(0,0,0),V(0,-.049,.47)];
const TAIL=['tail','tail001','tail002','tail003','tail004'];
// clip: the grooming loop. The actor owns every bone, so no mixer is needed.
export function bindCat(group,scene,clip){
 const {eyes,skin:mesh}=dress(scene);limber(mesh,scene);
 // Bones hang flat from the scene and are placed absolutely: stretching a leg
 // then never shears the paw below it.
 const B={};mesh.skeleton.bones.forEach((bone,i)=>{const m=mesh.skeleton.boneInverses[i].clone().invert(),M=new T.Quaternion(),p0=V();m.decompose(p0,M,V());scene.add(bone);B[bone.name]={bone,M,p0,D:new T.Quaternion(),p:p0.clone(),R:new T.Quaternion()};});
 const link=(name,parent)=>{const b=B[name];b.up=B[parent];b.off=b.p0.clone().sub(b.up.p0);};
 link('spine','body');link('neck','spine');link('head','neck');link('earL','head');link('earR','head');link('tail','body');TAIL.slice(1).forEach((n,i)=>link(n,TAIL[i]));
 for(const [s,hand] of [['L','handL'],['R','paw']]){link('arm'+s,'spine');link('forearm'+s,'arm'+s);link(hand,'forearm'+s);link('foot'+s,'body');}
 const groom=grooming(clip,B),q1=new T.Quaternion(),q2=new T.Quaternion(),e=new T.Euler(),v1=V(),v2=V(),m4=new T.Matrix4(),Q=new T.Quaternion(),S=V(1,1,1);
 const now={...POSES.groom},head={yaw:0,pitch:.1,vy:0,vp:0,holdY:0,holdP:0},legs=['L','R'].map(s=>foreleg(s,B));
 const euler=(q,x,y,z)=>q.setFromEuler(e.set(x,y,z,'YXZ')),chain=b=>{b.D.multiplyQuaternions(b.up.D,b.R);b.p.copy(b.off).applyQuaternion(b.up.D).add(b.up.p);};
 let clock=0,blink=2,shuffle=0;
 function choose(cat){const s=cat.state,l=cat.leap;if(s==='recover'&&cat.time<.22)return POSES.land;if(s==='return')return l.t<l.T?POSES.hop:POSES.home;return POSES[s];}
 function update(cat,dt,t){
  api.driven=true;const goal=choose(cat),k=1-Math.exp(-goal.rate*dt),l=cat.leap,u=clamp(l.t/l.T);
  for(const key of KEYS)now[key]+=(goal[key]-now[key])*k;
  if(cat.state==='pounce')now.pitch+=(lerp(-.15,1,smooth(.05,.95,u))-now.pitch)*k;       // nose up, then over the top
  shuffle+=((cat.turning>.4?1:0)-shuffle)*Math.min(1,dt*10);
  clock=(clock+dt*clamp(now.lick*5-4))%8;                                                  // freezes mid-lick when she notices
  group.position.set(cat.x,cat.y+.012,cat.z);group.rotation.y=cat.yaw;
  aim(cat,dt);body(cat,t);limbs(cat);face(cat,dt,t);
  for(const name in B){const b=B[name];b.bone.position.copy(b.p);b.bone.quaternion.multiplyQuaternions(b.D,b.M);}
 }
 // Head and eyes: quick saccades and holds, on a critically damped spring.
 function aim(cat,dt){
  const dx=cat.tx-cat.x,dz=cat.tz-cat.z,flat=Math.hypot(dx,dz),yaw=clamp(wrap(Math.atan2(dx,dz)-cat.yaw),-1.3,1.3),pitch=clamp(Math.atan2(cat.ty-cat.y-(1.32-now.spine*.6),Math.max(.25,flat-.3)),-1,.85);
  const loose=cat.state==='crouch'||cat.state==='pounce'?.01:.1;if(Math.hypot(yaw-head.holdY,pitch-head.holdP)>loose){head.holdY=yaw;head.holdP=pitch;}
  const w=cat.state==='curious'?8:13,h=Math.min(dt,.04);
  head.vy+=((head.holdY-head.yaw)*w*w-2*w*head.vy)*h;head.yaw+=head.vy*h;head.vp+=((head.holdP-head.pitch)*w*w-2*w*head.vp)*h;head.pitch+=head.vp*h;
  // The eyes arrive first and pull the head after them.
  eyes.gaze.value.set(clamp(head.holdY-head.yaw,-.35,.35)*now.look,clamp(head.holdP-head.pitch,-.25,.25)*now.look);
 }
 function body(cat,t){
  const n=now,w=n.wiggle*smooth(.12,.3,cat.state==='crouch'?cat.time:0)*Math.sin(cat.time*24);
  // The whole cat pivots on her toes, or around her middle once airborne.
  Q.setFromEuler(e.set(n.pitch,w*.13,w*.08,'YXZ'));S.set(1/Math.sqrt(n.squash*n.long),n.squash,n.long);
  v1.set(0,lerp(.02,.36,n.air),lerp(.12,-.1,n.air));v2.copy(v1).multiply(S).applyQuaternion(Q);
  scene.position.set(v1.x-v2.x+w*.05,v1.y-v2.y+n.lift+shuffle*.03*Math.abs(Math.sin(cat.step)),v1.z-v2.z).multiplyScalar(SIZE);scene.quaternion.copy(Q);scene.scale.copy(S).multiplyScalar(SIZE);
  Q.invert();
  const L=n.lick,b=B.body,sp=B.spine,ne=B.neck,he=B.head,breath=Math.sin(t*2.4)*n.breath;
  groom.sample(clock);
  b.D.copy(b.R.copy(groom.R.body));b.p.copy(b.p0);
  sp.R.copy(euler(q1,n.spine-.012*breath,-w*.15,-w*.09)).slerp(groom.R.spine,L);chain(sp);sp.bone.scale.set(1+.012*breath,1,1+.018*breath);
  // The head is aimed in the room, the neck shares the bend with the chest.
  const shake=n.shake*Math.sin(cat.time*38)*smooth(.2,.35,cat.time)*(1-smooth(.75,1.05,cat.time)),bob=cat.state==='crouch'?Math.sin(cat.time*13)*.05:0;
  euler(q1,-head.pitch*n.look+n.nod,head.yaw*n.look+shake*.55,n.tilt*Math.sign(head.yaw||1)+shake*.35+bob).premultiply(Q);
  q2.copy(sp.D).slerp(q1,.5);ne.R.copy(sp.D).invert().multiply(q2).slerp(groom.R.neck,1-n.look);chain(ne);
  q2.copy(ne.D).invert().multiply(q1);he.R.copy(q2).slerp(groom.R.head,1-n.look);chain(he);
  tail(cat,t);
 }
 // At rest the tail wraps her feet; `tail` unrolls it behind her.
 function tail(cat,t){
  const n=now,open=[.98,1.94,2.72,3.23,3.6];
  TAIL.forEach((name,i)=>{const b=B[name],r=i/4,wave=(n.lash*(.35+r)*.9+n.tip*r*r*.9)*Math.sin(t*n.hz*3.1-i*.75)*(cat.state==='alert'?Math.max(0,Math.sin(t*1.7))+.25:1);
   euler(q1,0,open[i]*n.tail+wave,0);q2.setFromAxisAngle(X,n.tail*(n.tailUp*(.55+.45*r)+.03)).multiply(q1);
   const keep=n.tail*smooth(0,.5,n.pitch+n.air);q1.identity().slerp(Q,keep);q2.premultiply(q1);                      // stays level while her rump rises
   b.R.copy(b.up.D).invert().multiply(q2);chain(b);});
 }
 function limbs(cat){
  const n=now,l=cat.leap,u=l.t/l.T,air=smooth(.04,.35,4*l.h*u*(1-u)),step=shuffle*Math.sin(cat.step);
  legs.forEach((leg,i)=>{const s=i?-1:1;leg.place(n,Q,scene,i?n.lick:0,Math.max(0,step*s)*.07,groom);});
  for(const s of ['L','R']){const b=B['foot'+s];chain(b);                                                             // feet stay flat until she leaves the floor
   v1.copy(b.p0).multiplyScalar(SIZE).sub(scene.position).applyQuaternion(Q).divide(scene.scale);const f=1-smooth(.05,.6,n.air);
   b.p.lerp(v1,f*.8);b.D.copy(B.body.D).multiply(euler(q1,n.trail*1.75*air,0,0)).slerp(q2.copy(Q),f);
   // Whatever the pose asks, neither heel nor toes go through the floor.
   let low=9;for(const o of SOLE){v1.copy(o).applyQuaternion(b.D).add(b.p).multiply(scene.scale).applyQuaternion(scene.quaternion).add(scene.position);low=Math.min(low,v1.y);}
   const dip=.05-4*l.h*u*(1-u)-low;if(dip>0)b.p.addScaledVector(v1.set(0,dip/SIZE,0).applyQuaternion(Q),1);}
 }
 function face(cat,dt,t){
  const n=now,flick=Math.exp(-((((t*.37)%1-.5)/.012)**2))*(1-n.ear);
  for(const s of [1,-1]){const b=B[s>0?'earL':'earR'];euler(b.R,-.45*n.ear+.10*n.perk,s*(-.12*n.perk+.75*n.ear)+(s>0?.35*flick:0),-s*(.62*n.ear-.05*n.perk)+n.shake*.3*Math.sin(cat.time*38+s));b.R.slerp(groom.R[s>0?'earL':'earR'],n.lick*(1-n.perk));chain(b);}
  blink-=dt;if(blink<-.2)blink=2.2+2.6*(.5+.5*Math.sin(t*7.7));const shut=blink<0&&n.shine<.6?Math.sin(clamp(-blink/.2)*Math.PI):0;       // she never blinks while staring
  eyes.pupil.value=n.pupil;eyes.lid.value=Math.max(n.lid,shut);eyes.shine.value=n.shine*.1;
 }
 // Until a brain drives her (title screen) she simply grooms at home.
 const rest=createCat();let last=0;const api={group,update,driven:false,idle(t){if(!api.driven)update(rest,clamp(t-last,0,.05),t);last=t;api.driven=false;}};
 return api;
}
// The authored loop, resampled as rotations about the model's own axes.
function grooming(clip,B){
 const N=240,R={},frames={};for(const name in B){R[name]=new T.Quaternion();const b=B[name],track=clip.tracks.find(t=>t.name===name+'.quaternion');if(!track||!b)continue;
  const at=track.createInterpolant(),up=b.up?b.up.M:new T.Quaternion(),inv=b.M.clone().invert(),q=new T.Quaternion();frames[name]=[];for(let i=0;i<=N;i++){q.fromArray(at.evaluate(1/30+i/30));frames[name].push(up.clone().multiply(q).multiply(inv));}}
 return {R,sample(time){const f=time*30%N,i=Math.floor(f);for(const name in frames)R[name].copy(frames[name][i]).slerp(frames[name][i+1],f-i);}};
}
// Two-bone foreleg: the paw is planted (or thrown forward) and the joints follow.
function foreleg(s,B){
 const side=s==='L'?1:-1,arm=B['arm'+s],fore=B['forearm'+s],hand=B[s==='L'?'handL':'paw'],upper=B['upper'+s],model={hand:B.handL,fore:B.forearmL,arm:B.armL};
 const frame=(q,d,h,m=new T.Matrix4(),x=V(),z=V())=>{x.copy(h).addScaledVector(d,-h.dot(d)).normalize();z.crossVectors(x,d);return q.setFromRotationMatrix(m.makeBasis(x,d,z));};
 const dir=(a,b)=>b.p0.clone().sub(a.p0).normalize(),inv=(d,h)=>frame(new T.Quaternion(),d,h).invert(),armInv=inv(dir(arm,fore),X);
 // The raised foreleg was sculpted palm to face: it has to roll over to be planted.
 const palm=V(side,0,0),foreInv=inv(dir(fore,hand),palm);
 // Both legs work with the left leg's proportions; the raised one was sculpted short.
 const L1=model.fore.off.length(),L2=model.hand.off.length(),short=arm.p0.distanceTo(fore.p0),toe=V(0,1,0).applyQuaternion(hand.M),flat=frame(new T.Quaternion(),V(0,1,0).applyQuaternion(B.handL.M),X).multiply(inv(toe,palm));
 const S=V(),W=V(),D=V(),H=V(),E=V(),a=new T.Quaternion(),q=new T.Quaternion(),mx=new T.Matrix4(),mz=V(),m2=V();
 return {place(n,Q,scene,lick,up,groom){
  S.copy(arm.off).applyQuaternion(arm.up.D).add(arm.up.p);
  // Wrist on the floor in front of her, or thrown out ahead of the shoulder.
  W.set(side*(.115+n.wide),.12+up,n.paw).multiplyScalar(SIZE).sub(scene.position).applyQuaternion(Q).divide(scene.scale);
  E.set(side*.02,-.16,.62).applyQuaternion(Q).add(S);W.lerp(E,n.reach);
  D.subVectors(W,S);const d=clamp(D.length(),.16,(L1+L2)*1.12),fit=Math.max(1,d/((L1+L2)*.995)),l1=L1*fit,l2=L2*fit;D.normalize();
  const c=clamp((l1*l1+d*d-l2*l2)/(2*l1*d),-1,1),sn=Math.sqrt(1-c*c);H.set(1,0,-side*.25).applyQuaternion(arm.up.D);H.addScaledVector(D,-H.dot(D)).normalize();
  E.crossVectors(H,D).multiplyScalar(sn).addScaledVector(D,c);frame(arm.D,E,H,mx,mz,m2).multiply(armInv);arm.p.copy(S);fore.p.copy(S).addScaledVector(E,l1);
  E.copy(D).multiplyScalar(d).add(S);hand.p.copy(E);E.sub(fore.p).normalize();frame(fore.D,E,H,mx,mz,m2).multiply(foreInv);
  hand.D.copy(Q).multiply(q.setFromAxisAngle(X,-.5*n.reach+up*4)).multiply(flat);
  if(lick>.001){ // ease back to the authored lick
   a.multiplyQuaternions(arm.up.D,groom.R['arm'+s]);arm.D.slerp(a,lick);E.copy(fore.off).applyQuaternion(a).add(S);fore.p.lerp(E,lick);
   a.multiply(groom.R['forearm'+s]);fore.D.slerp(a,lick);m2.copy(hand.off).applyQuaternion(a).add(E);hand.p.lerp(m2,lick);a.multiply(groom.R.paw);hand.D.slerp(a,lick);}
  // Unless she is reaching, the upper arm sinks into the chest it was sculpted from.
  const tuck=(1-n.reach)*(1-lick),thin=1-.36*tuck;m2.set(-side*.035*tuck,0,0).applyQuaternion(arm.up.D);arm.p.addScaledVector(m2,.4);arm.bone.scale.set(1-.12*tuck,1,1-.12*tuck);
  upper.p.copy(S).add(m2);upper.D.copy(arm.D);upper.bone.scale.set(thin,fore.p.distanceTo(S)/short,thin);
 }};
}
