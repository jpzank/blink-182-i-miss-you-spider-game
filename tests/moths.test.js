import test from 'node:test';import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.js';
import {ANCHORS,PER_NIGHT,GOLDEN,TOUCH,SILK,pickMoths,createSwarm} from '../dist/moths.js';
import {NODES} from '../dist/rules.js';

const V=(x,y,z)=>new T.Vector3(x,y,z),DT=1/60,far=V(0,-50,0);
// The world map as boxes: [min, max]. Skinned bodies and foliage were measured in the running game instead.
const SOLIDS={floor:[[-12,-1,-12],[12,0,12]],west:[[-13,0,-12],[-11.83,10,12]],east:[[11.83,0,-12],[13,10,12]],south:[[-12,0,11.83],[12,10,13]],northWest:[[-12,0,-12.2],[1,10,-11.8]],northEast:[[7,0,-12.2],[12,10,-11.8]],lintel:[[1,7.8,-12.2],[7,10,-11.8]],
 ceiling:[[-12,9.36,-12],[12,11,12]],stage:[[-6,0,-9],[6,.415,-5]],galleryWest:[[-11.75,5.66,-8.75],[-6.25,6,-5.25]],gallery:[[-6,5.66,-11.6],[11.5,6,-8.8]],balcony:[[7.5,3.7,3],[11.5,4,8]],glass:[[11.45,3.5,3.3],[11.6,8.5,7.7]],
 chimney:[[10.5,0,-3],[11.9,3.38,1.8]],table:[[5,1.4,-1.9],[9,1.471,2.1]],bed:[[6.1,.5,6.4],[11,1.2,10.4]],garden:[[-12,-1,-27.5],[12,-.02,-12]],cat:[[3.3,0,4.2],[4.9,1.7,5.7]],hedgeWall:[[-12,0,-28],[12,2.4,-27.3]]};
const boxes=Object.entries(SOLIDS).map(([name,[a,b]])=>[name,new T.Box3(V(...a),V(...b))]);

test('forty-odd hand-placed spots, all inside the map, light every objective',()=>{
 assert.ok(ANCHORS.length>=40&&ANCHORS.length<=55);assert.equal(new Set(ANCHORS.map(a=>a.id)).size,ANCHORS.length);
 for(const a of ANCHORS){const [x,y,z]=a.pos;assert.ok(Math.abs(x)<11.7&&z<11.7&&z>-27&&y>.5&&y<9.2,a.id);assert.ok([1,2,3].includes(a.tier));assert.ok(a.room>=.45&&a.room<=.9,a.id);}
 for(const [node,trail] of [[NODES[0],'gallery'],[NODES[1],'garden'],[NODES[2],'window']])assert.ok(ANCHORS.some(a=>a.trail===trail&&V(...a.pos).distanceTo(V(...node.pos))<4),trail);
});

test('flight room and the way to each perch stay clear of walls',()=>{
 for(const a of ANCHORS){const pos=V(...a.pos),dome=new T.Sphere(pos,a.room);
  for(const [name,box] of boxes)assert.ok(!box.intersectsSphere(dome),`${a.id} touches ${name}`);
  if(!a.perch)continue;const perch=V(...a.perch),n=V(...a.normal);assert.ok(n.dot(pos.clone().sub(perch))>0,`${a.id} rests on the wrong side`);
  for(let f=.1;f<.95;f+=.1){const p=pos.clone().lerp(perch,f);for(const [name,box] of boxes)assert.ok(!box.containsPoint(p),`${a.id} goes through ${name}`);}}
});

test('the ramp to the gallery is under its moths, not around them',()=>{
 for(const a of ANCHORS.filter(a=>a.id.startsWith('steps')))assert.ok((a.pos[1]-(8-a.pos[2])*6/13.8)*.917>a.room,a.id);
});

test('every night has 20 moths, a trail to each objective and two golden ones in hard places',()=>{
 for(let seed=0;seed<400;seed++){const night=pickMoths(seed*7919),of=f=>night.filter(f).length;
  assert.equal(night.length,PER_NIGHT);assert.equal(new Set(night.map(p=>p.anchor.id)).size,PER_NIGHT);
  const golden=night.filter(p=>p.golden);assert.equal(golden.length,GOLDEN);assert.ok(golden.every(p=>p.anchor.tier===3));assert.notEqual(golden[0].anchor.zone,golden[1].anchor.zone);
  assert.ok(night.some(p=>p.anchor.id==='rug-ahead'),'something to catch in the first steps');
  assert.ok(of(p=>p.anchor.trail==='gallery')>=3&&of(p=>p.anchor.trail==='garden')>=2&&of(p=>p.anchor.trail==='window')>=2);assert.equal(of(p=>p.anchor.tier===3),4);}
 assert.deepEqual(pickMoths(42),pickMoths(42));
 const seen=new Set();for(let seed=0;seed<60;seed++)pickMoths(seed).forEach(p=>seen.add(p.anchor.id));assert.equal(seen.size,ANCHORS.length,'no spot is ever wasted');
});

test('moths flutter, land and take off without ever leaving their room',()=>{
 const swarm=createSwarm(11,1),states=new Set(),reach=m=>m.perch?m.reach:m.room;let travelled=0;const before=swarm.moths.map(m=>m.pos.clone());
 for(let i=0;i<60*45;i++){swarm.step(i%7?DT:.05,far);for(const m of swarm.moths){states.add(m.state);assert.ok(m.pos.distanceTo(m.home)<=Math.max(m.room,reach(m))+1e-6);assert.ok(Number.isFinite(m.quat.x));}travelled+=swarm.moths[0].pos.distanceTo(before[0]);before[0].copy(swarm.moths[0].pos);}
 for(const s of ['flutter','landing','rest'])assert.ok(states.has(s),s);assert.ok(travelled>8);assert.equal(swarm.remaining,PER_NIGHT);
});

// A spider on the floor (eyes .24 m up) walks straight at the first moth on the rug.
function approach(speed,night,seed){
 const swarm=createSwarm(seed,night),m=swarm.moths.find(m=>m.id==='rug-ahead'),p=V(0,0,0),gap=V(0,0,0);for(let i=0;i<30;i++)swarm.step(DT,null);
 p.set(m.home.x+4*Math.cos(seed),.24,m.home.z+4*Math.sin(seed));let startled=false;
 for(let i=0;i<60*12;i++){gap.copy(m.pos).sub(p).setY(0);p.add(gap.setLength(Math.min(speed*DT,gap.length())));if(swarm.step(DT,p).includes(m))return {time:i*DT,startled};startled||=m.state==='startled';}
 return {time:Infinity,startled};
}
test('stalking works, stamping does not, and later nights are more nervous',()=>{
 const nights=(speed,night)=>Array.from({length:40},(_,s)=>approach(speed,night,s*31+1)),scared=list=>list.filter(r=>r.startled).length/list.length,median=list=>list.map(r=>r.time).sort((a,b)=>a-b)[20];
 assert.equal(scared(nights(1.2,1)),0,'slow feet are never heard');assert.equal(scared(nights(1.2,10)),0,'not even on night ten');
 const first=nights(2.8,1),late=nights(2.8,8);
 assert.ok(scared(first)<.5,'on the first night walking up to them mostly works');assert.ok(scared(late)>.9);
 assert.ok(median(late)-median(first)>1,'a startled moth costs a good second of a five second chain');
 for(const r of [...first,...late])assert.ok(r.time<6,'startled is delayed, never lost');
 assert.ok(scared(nights(20,1))<.1,'a zip arrives before the moth reacts');
});

test('touch is swept along fast moves and silk catches along its whole line',()=>{
 const swarm=createSwarm(5,1),m=swarm.moths[0];swarm.step(DT,m.pos.clone().add(V(-2,0,0)));
 let got=swarm.step(DT,m.pos.clone().add(V(2,0,0)));assert.ok(got.includes(m));assert.equal(m.by,'touch');assert.equal(swarm.remaining,PER_NIGHT-1);
 assert.equal(swarm.step(DT,m.pos).length,0,'only once');
 const k=swarm.moths.find(x=>x.zone!==m.zone),at=k.pos.clone(),stand=at.clone().add(V(0,-9,0));swarm.step(DT,stand);
 got=swarm.step(DT,stand,at.clone().add(V(SILK*.8,-4,0)),at.clone().add(V(SILK*.8,3,0)));assert.ok(got.includes(k));assert.equal(k.by,'silk');
 for(let i=0;i<70;i++)swarm.step(DT,stand);assert.equal(k.state,'gone');assert.notEqual(swarm.nearest(at),k);
 const all=createSwarm(5,1);for(const x of all.moths)all.step(DT,x.pos);for(let i=0;i<70;i++)all.step(DT,null);
 assert.ok(all.remaining===0,`${all.remaining} left`);assert.equal(all.nearest(at),null);assert.ok(TOUCH<.8);
});
