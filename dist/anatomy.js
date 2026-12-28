import * as T from './vendor/three.module.js';
// Poses a MakeHuman skeleton by where its hands, feet and eyes should be.
//
// Every rotation is authored as a change from the rest pose, along the
// player's own axes: +X is their left, +Y up, +Z in front of them. Bone roll
// never matters, and a chain can be described the way one would to a person.
const RING=8192,vectors=Array.from({length:RING},()=>new T.Vector3()),quats=Array.from({length:RING},()=>new T.Quaternion());let vi=0,qi=0;
// Scratch values. They stay valid for several thousand further calls, more than a frame needs.
export const V=(x=0,y=0,z=0)=>vectors[vi=(vi+1)%RING].set(x,y,z);
export const copy=v=>V(v.x,v.y,v.z);
const Q=()=>quats[qi=(qi+1)%RING].identity();
export const X=new T.Vector3(1,0,0),Y=new T.Vector3(0,1,0),Z=new T.Vector3(0,0,1);
export const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)),mix=(a,b,u)=>a+(b-a)*u,ease=u=>{u=clamp(u);return u*u*(3-2*u);};
export const turn=(axis,angle)=>Q().setFromAxisAngle(axis,angle);
export const times=(...q)=>q.reduce((a,b)=>a.multiply(b),Q());
export const inverse=q=>Q().copy(q).invert();
export const between=(a,b,u)=>Q().slerpQuaternions(a,b,u);
export const rotated=(q,v)=>copy(v).applyQuaternion(q);
export const cross=(a,b)=>V().crossVectors(a,b);
// Pitch leans or nods forward, yaw turns to the player's left, roll drops the right side.
export const lean=(pitch=0,yaw=0,roll=0)=>times(turn(Y,yaw),turn(X,pitch),turn(Z,roll));
const m4=new T.Matrix4();
// The orientation whose first axis is `a` and whose second leans towards `b`.
export function frame(a,b){const x=copy(a).normalize(),z=cross(x,b).normalize(),y=cross(z,x);return Q().setFromRotationMatrix(m4.makeBasis(x,y,z));}
// How far `q` spins around `axis`, ignoring its swing.
export function spin(q,axis){const d=q.x*axis.x+q.y*axis.y+q.z*axis.z,a=2*Math.atan2(d,q.w);return a>Math.PI?a-2*Math.PI:a<-Math.PI?a+2*Math.PI:a;}

const SPINE=[['spine05',.12],['spine04',.2],['spine03',.24],['spine02',.24],['spine01',.2]];
const NECK=[['neck01',.14],['neck02',.14],['neck03',.2],['head',.52]];
const FINGERS=[1,2,3,4,5];
const identity=new T.Quaternion();

export class Body{
 constructor(armature){
  this.bones=new Map();const list=[];
  armature.traverse(o=>{if(o.isBone)list.push(o);});
  for(const node of list){
   // The loader numbers repeated names, because all three players share one skeleton.
   const name=node.name.replace(/_\d+$/,''),up=node.parent?.isBone?this.bones.get(node.parent.name.replace(/_\d+$/,'')):null;
   const rest=new T.Quaternion().copy(node.quaternion),at=new T.Vector3().copy(node.position);
   if(up){rest.premultiply(up.rest);at.applyQuaternion(up.rest).add(up.at);}
   this.bones.set(name,{name,node,up,rest,at,offset:up?at.clone().sub(up.at):at.clone(),pre:up?up.rest.clone().invert():new T.Quaternion(),turn:new T.Quaternion(),pos:at.clone()});
  }
  const at=n=>this.bones.get(n).at;this.arms={};this.legs={};
  for(const s of ['L','R']){
   const u=at('lowerarm01'+s).clone().sub(at('upperarm01'+s)).normalize(),f=at('wrist'+s).clone().sub(at('lowerarm01'+s)).normalize(),hinge=u.clone().cross(f).normalize();
   const wrist=at('wrist'+s),fore=at('finger3-1'+s).clone().sub(wrist).normalize(),across=at('finger2-1'+s).clone().sub(at('finger5-1'+s));
   // The palm is the side the fingers already bend towards at rest.
   const palm=across.clone().cross(fore).normalize(),bend=at('finger3-3'+s).clone().sub(at('finger3-2'+s)).normalize().sub(at('finger3-2'+s).clone().sub(at('finger3-1'+s)).normalize());
   if(palm.dot(bend)<0)palm.negate();
   const arm={u,f,hinge,a:at('upperarm01'+s).distanceTo(at('lowerarm01'+s)),b:at('lowerarm01'+s).distanceTo(wrist),upper:frame(u,hinge).clone().invert(),lower:frame(f,hinge).clone().invert(),palm,fore,hand:frame(fore,palm).clone().invert(),fingers:{},curls:{}};
   for(const i of FINGERS){
    const p=[1,2,3].map(j=>at(`finger${i}-${j}${s}`).clone().sub(wrist)),tip=p[2].clone().sub(p[1]);tip.setLength(tip.length()*(i===1?1.05:.95)).add(p[2]);
    const dir=tip.clone().sub(p[0]).normalize();
    // Fingers close towards the palm; the thumb closes across it.
    const towards=i===1?palm.clone().multiplyScalar(.75).add(at('finger3-1'+s).clone().sub(at('finger1-2'+s)).normalize()):palm;
    arm.fingers[i]={p:[...p,tip],axis:dir.clone().cross(towards).normalize(),side:palm.clone()};arm.curls[i]=[0,0,0];
   }
   this.arms[s]=arm;
   const hip=at('upperleg01'+s),knee=at('lowerleg01'+s),ankle=at('foot'+s),thigh=knee.clone().sub(hip).normalize(),shin=ankle.clone().sub(knee).normalize();
   this.legs[s]={a:hip.distanceTo(knee),b:knee.distanceTo(ankle),upper:frame(thigh,X).clone().invert(),lower:frame(shin,X).clone().invert(),ankle:ankle.clone(),ball:at('toe3-1'+s).clone().sub(ankle)};
  }
  this.eye=at('eyeL').clone().add(at('eyeR')).multiplyScalar(.5);this.gaze={yaw:0,pitch:0};
 }
 has(name){return this.bones.has(name);}
 pos(name){return copy(this.bones.get(name).pos);}
 turnOf(name){return this.bones.get(name).turn;}
 // Where a point fixed to a bone at rest has gone.
 carried(name,restPoint){const b=this.bones.get(name);return copy(restPoint).sub(b.at).applyQuaternion(b.turn).add(b.pos);}
 // Turns a bone by `e` relative to its parent.
 bend(name,e=identity){const b=this.bones.get(name);if(!b)return;
  if(b.up){b.turn.multiplyQuaternions(b.up.turn,e);b.pos.copy(b.offset).applyQuaternion(b.up.turn).add(b.up.pos);}else b.turn.copy(e);
  b.node.quaternion.multiplyQuaternions(b.pre,e).multiply(b.rest);return b;}
 // Turns a bone to `d`, measured from the rest pose rather than from its parent.
 set(name,d){const b=this.bones.get(name);return this.bend(name,b.up?times(inverse(b.up.turn),d):d);}

 // Hips move and turn first; the chest then turns by its own angles on top.
 torso(shift,hips,chest,breath=0){
  const r=this.bones.get('root');r.pos.copy(r.at).add(shift);r.node.position.copy(r.pos);this.bend('root',lean(...hips));this.bend('pelvisL');this.bend('pelvisR');
  for(const [name,share] of SPINE)this.bend(name,lean(chest[0]*share-(name==='spine02'?breath*.6:0),chest[1]*share,chest[2]*share));
 }
 // Two bones and a direction for the joint between them.
 #limb(from,to,a,b,pole){
  const line=V().subVectors(to,from),d=clamp(line.length(),Math.abs(a-b)+.01,(a+b)*.9985);line.normalize();
  const out=V().subVectors(pole,line.clone().multiplyScalar(pole.dot(line))).normalize(),along=(a*a-b*b+d*d)/(2*d),h=Math.sqrt(Math.max(0,a*a-along*along));
  const joint=copy(from).addScaledVector(line,along).addScaledVector(out,h),end=copy(from).addScaledVector(line,d);
  return {joint,end,hinge:cross(out,line).normalize()};
 }
 // The wrist goes to `at`; the fingers point along `fore`, the palm looks along `palm`.
 arm(s,at,fore,palm,elbow,shrug=0){
  const A=this.arms[s],sign=s==='L'?1:-1,wrist=copy(at),hand=times(frame(fore,palm),A.hand),clav='clavicle'+s,sh='shoulder01'+s,u1='upperarm01'+s,f1='lowerarm01'+s;
  this.bend(clav);this.bend(sh);const S=this.bones.get(u1);this.bend(u1);
  // The collarbone follows the upper arm a little: up when it lifts, forward when it reaches.
  let k=this.#limb(S.pos,wrist,A.a,A.b,elbow);const chest=inverse(this.turnOf('spine01')),u=rotated(chest,V().subVectors(k.joint,S.pos).normalize());
  const lift=clamp((u.y-A.u.y)*.24,-.09,.36)+shrug,reach=clamp((u.z-A.u.z)*.2,-.14,.24);
  this.bend(clav,times(turn(Y,-sign*reach*.7),turn(Z,sign*lift*.6)));this.bend(sh,times(turn(Y,-sign*reach*.3),turn(Z,sign*lift*.4)));
  const goal=copy(wrist);
  for(let pass=0;pass<3;pass++){
   this.bend(u1);k=this.#limb(S.pos,goal,A.a,A.b,elbow);
   const dir=V().subVectors(k.joint,S.pos).normalize(),full=times(frame(dir,k.hinge),A.upper);
   // Half of the twist stays at the shoulder, so the sleeve wrings along its length instead of at the seam.
   const swing=times(Q().setFromUnitVectors(rotated(S.up.turn,A.u),dir),S.up.turn),twist=spin(times(full,inverse(swing)),dir);
   this.set(u1,times(turn(dir,twist*.5),swing));this.set('upperarm02'+s,full);
   const E=this.bones.get(f1);this.bend(f1);const fdir=V().subVectors(goal,E.pos).normalize(),lower=times(frame(fdir,k.hinge),A.lower),roll=clamp(spin(times(hand,inverse(lower)),fdir),-2.2,2.2);
   this.set(f1,times(turn(fdir,roll*.18),lower));this.set('lowerarm02'+s,times(turn(fdir,roll*.62),lower));this.set('wrist'+s,hand);
   goal.add(wrist).sub(this.bones.get('wrist'+s).pos);
  }
  for(let i=1;i<5;i++)this.bend(`metacarpal${i}${s}`);
  return hand;
 }
 // Which way the forearm points once the arm is posed.
 forearm(s){return V().subVectors(this.bones.get('wrist'+s).pos,this.bones.get('lowerarm01'+s).pos).normalize();}
 // Fingertip relative to the wrist, before the hand is turned. `c` is [knuckle, middle joint, spread].
 tip(s,i,c,part=3){
  const F=this.arms[s].fingers[i],[p1,p2,p3,end]=F.p,e1=times(turn(F.side,c[2]),turn(F.axis,c[0])),e2=times(e1,turn(F.axis,c[1])),e3=times(e2,turn(F.axis,c[1]*(i===1?.8:.62)));
  const out=copy(p1).add(rotated(e1,V().subVectors(p2,p1)));if(part>1)out.add(rotated(e2,V().subVectors(p3,p2)));if(part>2)out.add(rotated(e3,V().subVectors(end,p3)));return out;
 }
 // Closes one finger until its tip rests on `goal` (relative to the wrist, hand unturned).
 // Three joint angles, three coordinates: a few damped Newton steps settle it.
 press(s,i,goal,from,steps=5){
  const c=[...from],lo=i===1?[-.7,-.5,-.8]:[-.35,0,-.3],hi=i===1?[1,1.1,.9]:[1.5,1.75,.3],h=.02;
  for(let n=0;n<steps;n++){
   const p=this.tip(s,i,c),r=V().subVectors(goal,p);if(r.lengthSq()<1e-6)break;
   const J=[0,1,2].map(k=>{const d=[...c];d[k]+=h;return this.tip(s,i,d).sub(p).multiplyScalar(1/h);});
   // Solve (JᵀJ + λI) x = Jᵀr by Cramer's rule.
   const l=.0009,a=J[0].dot(J[0])+l,b=J[0].dot(J[1]),d=J[0].dot(J[2]),e=J[1].dot(J[1])+l,f=J[1].dot(J[2]),g=J[2].dot(J[2])+l,x=J[0].dot(r),y=J[1].dot(r),z=J[2].dot(r);
   const det=a*(e*g-f*f)-b*(b*g-d*f)+d*(b*f-d*e)||1e-9;
   c[0]=clamp(c[0]+clamp((x*(e*g-f*f)-b*(y*g-z*f)+d*(y*f-z*e))/det,-.5,.5),lo[0],hi[0]);
   c[1]=clamp(c[1]+clamp((a*(y*g-z*f)-x*(b*g-d*f)+d*(b*z-d*y))/det,-.5,.5),lo[1],hi[1]);
   c[2]=clamp(c[2]+clamp((a*(e*z-f*y)-b*(b*z-d*y)+x*(b*f-d*e))/det,-.3,.3),lo[2],hi[2]);
  }
  return c;
 }
 finger(s,i,c){const F=this.arms[s].fingers[i];this.arms[s].curls[i]=c;
  this.bend(`finger${i}-1${s}`,times(turn(F.side,c[2]),turn(F.axis,c[0])));this.bend(`finger${i}-2${s}`,turn(F.axis,c[1]));this.bend(`finger${i}-3${s}`,turn(F.axis,c[1]*(i===1?.8:.62)));}
 // World-free position of a fingertip after the pose, for contact checks.
 fingertip(s,i){const w=this.bones.get('wrist'+s);return this.tip(s,i,this.arms[s].curls[i]).applyQuaternion(w.turn).add(w.pos);}

 // The sole stays where it is put; `heel` lifts the heel while the ball of the foot holds.
 leg(s,ankle,yaw,heel=0,knee=Z){
  const L=this.legs[s],hip=this.bend('upperleg01'+s),flat=turn(Y,yaw),foot=times(flat,turn(X,heel));
  const ball=copy(ankle).add(rotated(flat,L.ball)),at=ball.sub(rotated(foot,L.ball));
  const k=this.#limb(hip.pos,at,L.a,L.b,knee),up=V().subVectors(k.joint,hip.pos).normalize(),thigh=times(frame(up,k.hinge),L.upper);
  this.set('upperleg01'+s,thigh);this.set('upperleg02'+s,thigh);this.bend('lowerleg01'+s);
  const shin=V().subVectors(k.end,this.bones.get('lowerleg01'+s).pos).normalize(),low=times(frame(shin,k.hinge),L.lower);
  this.set('lowerleg01'+s,low);this.set('lowerleg02'+s,low);this.set('foot'+s,foot);
  for(let i=1;i<=5;i++)this.bend(`toe${i}-1${s}`,turn(X,-heel));
 }
 // The head follows `head`, the eyes are already on `eyes`; both are directions.
 look(eyes,head,{roll=0,nod=0,follow=.8}={}){
  const chest=inverse(this.turnOf('spine01')),h=rotated(chest,head).normalize();
  const yaw=clamp(Math.atan2(h.x,h.z),-1.25,1.25)*follow,pitch=clamp(-Math.asin(clamp(h.y,-1,1)),-.55,.56)*follow+nod;
  for(const [name,share] of NECK)this.bend(name,lean(pitch*share,yaw*share,roll*share));
  const e=rotated(inverse(this.turnOf('head')),eyes).normalize();this.gaze.yaw=clamp(Math.atan2(e.x,e.z),-.38,.38);this.gaze.pitch=clamp(-Math.asin(clamp(e.y,-1,1)),-.3,.36);
 }
 // Lids, eyes, brows and mouth. `blink`, `open`, `round`, `wide` and `brow` run from 0 to 1.
 face({blink=0,open=0,round=0,wide=0,brow=0}){
  const {yaw,pitch}=this.gaze;
  for(const s of ['L','R']){
   const sign=s==='L'?1:-1;this.bend('special05'+s);this.bend('special06'+s);this.bend('eye'+s,lean(pitch,yaw,0));
   this.bend('orbicularis03'+s,turn(X,clamp(blink*.62+pitch*.55,-.12,.66)));this.bend('orbicularis04'+s,turn(X,-blink*.16+pitch*.25));
   this.bend('temporalis01'+s);this.bend('oculi02'+s,turn(X,-brow*.10));this.bend('oculi01'+s,turn(X,-brow*.13));
   this.bend('temporalis02'+s);this.bend('risorius02'+s,turn(Y,sign*(wide*.05-round*.09)));this.bend('risorius03'+s,turn(Y,sign*(wide*.09-round*.16)));
  }
  this.bend('jaw',turn(X,open*.27));this.bend('special04');this.bend('oris02');this.bend('oris01',turn(X,open*.05));this.bend('oris05',turn(X,-open*.10-wide*.05));
  this.bend('tongue00',turn(X,open*.10));
 }
}
