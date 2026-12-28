import * as T from './vendor/three.module.js';
// A spider that sticks to whatever it touches. The body is a small sphere that
// rolls over the collision world (solids.js) at a fixed height; "up" is the
// blended surface normal, so walking into a wall climbs it and walking off a
// ledge wraps around it. Jumping and silk lines are the only ways to let go.
export const HEIGHT=.2,EYE=.24;
const REACH=.13,SNAP=.16,GRAVITY=9.4,WALK=3.1,RUN=5.4,JUMP=4.7;
export const SILK_RANGE=22,ZIP_SPEED=17;
const WORLD_UP=new T.Vector3(0,1,0),clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),ease=(rate,dt)=>1-Math.exp(-rate*dt);

export class Crawler{
 constructor(solids,bounds={x:11.8,y:9.9,z0:-27.6,z1:11.75}){
  this.solids=solids;this.bounds=bounds;
  this.body=new T.Vector3();this.pos=new T.Vector3();this.eye=new T.Vector3();
  this.up=new T.Vector3(0,1,0);this.normal=new T.Vector3(0,1,0);this.forward=new T.Vector3(0,0,-1);this.right=new T.Vector3(1,0,0);
  this.velocity=new T.Vector3();this.attached=true;this.weight=1;this.airTime=0;this.zip=null;this.surface='wood';this.speed=0;this.jumpWanted=0;this.lastGround=0;
  this.hit={d:0,n:new T.Vector3(0,1,0),surface:'wood',solid:null};this.a=new T.Vector3();this.b=new T.Vector3();this.before=new T.Vector3();this.q=new T.Quaternion();
  this.teleport(0,0,0,0);
 }
 // Place the feet at a point; yaw 0 looks towards -z, as the camera does.
 teleport(x,y,z,yaw=0,up=WORLD_UP){
  this.up.copy(up);this.normal.copy(up);this.forward.set(-Math.sin(yaw),0,-Math.cos(yaw));if(Math.abs(this.forward.dot(up))>.95)this.forward.set(0,1,0);
  this.velocity.set(0,0,0);this.body.set(x,y,z).addScaledVector(up,HEIGHT);this.attached=true;this.airTime=0;this.zip=null;this.speed=0;this.jumpWanted=0;this.settle();}
 look(turn){this.forward.applyAxisAngle(this.up,turn);this.settle();}
 // Keep the frame orthonormal and derive the public points from the body.
 settle(){this.forward.addScaledVector(this.up,-this.forward.dot(this.up)).normalize();this.right.crossVectors(this.forward,this.up);this.pos.copy(this.body).addScaledVector(this.up,-HEIGHT);this.eye.copy(this.pos).addScaledVector(this.up,EYE);}
 // Rotate the whole frame towards a new up without twisting the view.
 tilt(target,amount){const a=this.a.copy(this.up),dot=clamp(a.dot(target),-1,1);if(dot>.99999)return;
  if(dot<-.995)this.q.setFromAxisAngle(this.right,Math.PI*amount);
  else{const axis=this.b.crossVectors(a,target).normalize();this.q.setFromAxisAngle(axis,Math.acos(dot)*amount);}
  this.up.applyQuaternion(this.q).normalize();this.forward.applyQuaternion(this.q);this.settle();}
 // Local yaw/pitch that would look at a world point from here.
 anglesTo(target){const d=this.a.copy(target).sub(this.eye),f=d.dot(this.forward),r=d.dot(this.right),u=d.dot(this.up);return {yaw:Math.atan2(-r,f),pitch:Math.atan2(u,Math.hypot(f,r))};}
 // Can a silk line reach along this direction? Reused by the crosshair.
 aim(direction,range=SILK_RANGE){const t=this.solids.raycast(this.eye,direction,range);if(t===null||t<1.1)return null;const point=this.eye.clone().addScaledVector(direction,t);this.solids.local=this.solids.list;this.solids.sample(point,.06,this.hit);return {point,normal:this.hit.n.clone(),distance:t,surface:this.hit.surface};}
 shoot(target){this.zip={point:target.point.clone(),goal:target.point.clone().addScaledVector(target.normal,HEIGHT),normal:target.normal.clone(),time:0,best:Infinity,stuck:0};this.attached=false;this.airTime=0;}
 release(){if(!this.zip)return false;this.zip=null;this.attached=false;this.airTime=.12;return true;}
 step(dt,input){
  const events=[];this.jumpWanted=input.jump?.14:Math.max(0,this.jumpWanted-dt);
  this.solids.focus(this.body,1.2+this.velocity.length()*dt*2);
  if(this.zip)this.stepZip(dt,input,events);else if(this.attached)this.stepSurface(dt,input,events);else this.stepAir(dt,input,events);
  const b=this.bounds;this.body.set(clamp(this.body.x,-b.x,b.x),clamp(this.body.y,-4,b.y),clamp(this.body.z,b.z0,b.z1));
  this.settle();return events;
 }
 wish(input,speed,out){return out.set(0,0,0).addScaledVector(this.forward,input.forward).addScaledVector(this.right,input.right).multiplyScalar(speed);}
 stepSurface(dt,input,events){
  const want=this.wish(input,input.run?RUN:WALK,this.a),moving=want.lengthSq()>.01;
  this.velocity.lerp(want,ease(moving?14:20,dt));if(!moving&&this.velocity.lengthSq()<.0004)this.velocity.set(0,0,0);
  if(this.jumpWanted>0){this.jump(events);return;}
  const distance=this.velocity.length()*dt,steps=Math.max(1,Math.ceil(distance/.045)),hit=this.hit;
  for(let i=0;i<steps;i++){
   this.body.addScaledVector(this.velocity,dt/steps);
   // Pull back to walking height. Three rounds settle inside sharp corners.
   for(let k=0;k<3;k++){this.solids.sample(this.body,REACH,hit);const off=HEIGHT-hit.d;if(Math.abs(off)<.001)break;if(off<-SNAP){this.attached=false;this.airTime=0;events.push({type:'fall'});return;}this.body.addScaledVector(hit.n,off);}
   this.normal.copy(hit.n);const before=this.before.copy(this.up);this.tilt(hit.n,ease(input.steady?7:13,dt/steps));
   // Carry momentum around the bend instead of pushing into the wall.
   this.velocity.applyQuaternion(this.q.setFromUnitVectors(before,this.up));this.velocity.addScaledVector(this.up,-this.velocity.dot(this.up));
  }
  this.surface=hit.surface;this.speed=this.velocity.length();this.lastGround=0;
 }
 jump(events){this.jumpWanted=0;this.velocity.multiplyScalar(1.15).addScaledVector(this.normal,JUMP);
  // From a wall, push a little upwards too; from a ceiling just drop.
  if(this.normal.y<.6&&this.normal.y>-.5)this.velocity.y+=1.9;
  this.attached=false;this.airTime=0;this.leaving=.09;events.push({type:'jump'});}
 stepAir(dt,input,events){
  this.airTime+=dt;this.leaving=Math.max(0,(this.leaving||0)-dt);
  // Coyote time: a jump pressed just after slipping off still counts.
  if(this.jumpWanted>0&&this.airTime<.1&&this.leaving===0&&this.velocity.y<.5){this.velocity.y=0;this.normal.copy(WORLD_UP);this.jump(events);return;}
  const steer=this.wish(input,1,this.a);steer.y=0;this.velocity.addScaledVector(steer,7*dt);
  // Letting go of jump early makes a short hop; holding it hangs on a dragline.
  this.velocity.y-=GRAVITY*this.weight*dt*(this.velocity.y>0&&!input.jumpHeld?1.7:1);
  const drag=Math.hypot(this.velocity.x,this.velocity.z);if(drag>RUN){const k=1-ease(.7,dt)*(1-RUN/drag);this.velocity.x*=k;this.velocity.z*=k;}
  if(input.jumpHeld&&this.airTime>.35&&this.velocity.y<-2.2){this.velocity.y+=(-2.2-this.velocity.y)*ease(9,dt);this.dragline=true;}else this.dragline=false;
  this.velocity.y=Math.max(-14,this.velocity.y);
  const steps=Math.max(1,Math.ceil(this.velocity.length()*dt/.07));
  for(let i=0;i<steps;i++){this.body.addScaledVector(this.velocity,dt/steps);this.solids.sample(this.body,REACH,this.hit);
   const into=-this.velocity.dot(this.hit.n);if(this.hit.d<HEIGHT&&(this.leaving===0||into>.5)&&into>-.2){this.land(events,into);return;}}
  if(this.airTime>.22)this.tilt(WORLD_UP,ease(input.steady?3:5,dt));this.speed=this.velocity.length();
 }
 land(events,force){this.body.addScaledVector(this.hit.n,HEIGHT-this.hit.d);this.normal.copy(this.hit.n);this.surface=this.hit.surface;this.attached=true;this.dragline=false;
  this.velocity.addScaledVector(this.hit.n,-this.velocity.dot(this.hit.n));const keep=this.velocity.length();if(keep>RUN)this.velocity.multiplyScalar(RUN/keep);
  events.push({type:'land',force:clamp(force/9,0,1),surface:this.surface,air:this.airTime});}
 stepZip(dt,input,events){
  const z=this.zip;z.time+=dt;
  if(this.jumpWanted>0&&z.time>.12){this.jumpWanted=0;this.velocity.y+=2.6;this.release();events.push({type:'release'});return;}
  const to=this.a.copy(z.goal).sub(this.body),left=to.length();to.divideScalar(left||1);
  const speed=Math.min(ZIP_SPEED,5+z.time*42);this.velocity.lerp(to.multiplyScalar(speed),ease(16,dt));
  const steps=Math.max(1,Math.ceil(speed*dt/.07));
  for(let i=0;i<steps;i++){this.body.addScaledVector(this.velocity,dt/steps);this.solids.sample(this.body,REACH,this.hit);
   // Slide around whatever is in the way; arrive when the anchor is close.
   if(this.hit.d<HEIGHT*.8){this.body.addScaledVector(this.hit.n,HEIGHT*.8-this.hit.d);const into=this.velocity.dot(this.hit.n);if(into<0)this.velocity.addScaledVector(this.hit.n,-into);}
   const now=this.b.copy(z.goal).sub(this.body).length();if(now<.16||(now<.5&&this.hit.d<HEIGHT*1.05)){this.zip=null;this.airTime=z.time;this.land(events,7);events.push({type:'arrive'});return;}
   if(now<z.best-.01){z.best=now;z.stuck=0;}}
  z.stuck+=dt;if(z.stuck>.3||z.time>2.4){this.zip=null;this.airTime=.12;events.push({type:'release'});}
  this.tilt(z.normal,ease(input.steady?3:5,dt)*clamp(1.4-left/6,0,1));this.speed=this.velocity.length();
 }
}
