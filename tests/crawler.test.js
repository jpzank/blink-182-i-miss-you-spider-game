import test from 'node:test';import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.js';
import {Crawler,HEIGHT} from '../dist/crawler.js';
import {Solids,mansionSolids,furnitureSolids,bedSolids,fieldFromTriangles} from '../dist/solids.js';
import {NODES,HOME} from '../dist/rules.js';
import {MOODS,moodFor} from '../dist/moods.js';
const house=new Solids([...mansionSolids(),...furnitureSolids(),...bedSolids()]),DT=1/60;
const still={forward:0,right:0,run:false,jump:false,jumpHeld:false};
function drive(c,seconds,input=()=>({})){const events=[];for(let t=0;t<seconds;t+=DT)events.push(...c.step(DT,{...still,...input(t)}).map(e=>e.type));return events;}
const clearance=c=>house.distance(c.body.x,c.body.y,c.body.z);

test('walking into a wall climbs it, crosses the ceiling and comes down the other side',()=>{
 const c=new Crawler(house),seen=new Set();c.teleport(-9,0,9.8,Math.PI/2);
 const events=drive(c,8.6,()=>{if(c.up.x>.95)seen.add('left wall');if(c.up.y< -.95)seen.add('ceiling');if(c.up.x< -.95)seen.add('right wall');assert.ok(Math.abs(clearance(c)-HEIGHT)<.03,'feet stay on the surface');return {forward:1,run:true};});
 assert.deepEqual([...seen],['left wall','ceiling','right wall']);assert.deepEqual(events,[]);
});
test('ledges are wrapped, not fallen from',()=>{
 const c=new Crawler(house);c.teleport(3,6,-9.6,Math.PI);let under=false;
 assert.deepEqual(drive(c,3,()=>{under||=c.up.y< -.95;return {forward:1};}),[]);assert.ok(under,'reaches the underside of the gallery');
});
test('jumping from the ceiling drops to the floor and turns upright',()=>{
 const c=new Crawler(house);c.teleport(3,9.36,6,0,new T.Vector3(0,-1,0));const events=drive(c,3,t=>({jump:t<DT}));
 assert.deepEqual(events,['jump','land']);assert.ok(c.attached&&c.up.y>.99&&c.pos.y<.1);
});
test('holding jump while falling descends slowly on a dragline',()=>{
 const time=held=>{const c=new Crawler(house);c.teleport(3,9.36,6,0,new T.Vector3(0,-1,0));let t=0;while(t<9){t+=DT;if(c.step(DT,{...still,jump:t<DT*1.5,jumpHeld:held}).some(e=>e.type==='land'))return t;}return t;};
 assert.ok(time(true)>time(false)*2);
});
test('a feather night doubles the height of a jump, and the spider still lands',()=>{
 const top=weight=>{const c=new Crawler(house);c.weight=weight;c.teleport(3,0,6,0);let y=0;const events=drive(c,5,t=>{y=Math.max(y,c.pos.y);return {jump:t<DT,jumpHeld:true};});assert.deepEqual(events,['jump','land']);return y;};
 const plain=top(1),light=top(moodFor(0,4).gravity);assert.equal(moodFor(0,4).id,'spindle');assert.equal(light,plain);
 const ratio=top(MOODS.find(m=>m.id==='feather').gravity)/plain;assert.ok(ratio>1.85&&ratio<2.15,`x${ratio}`);
});
test('a silk line pulls the spider to the surface it was aimed at',()=>{
 const c=new Crawler(house);c.teleport(0,0,6,0);const hit=c.aim(new T.Vector3(1,.8,.2).normalize());assert.ok(hit);c.shoot(hit);const events=drive(c,2);
 assert.ok(events.includes('arrive'));assert.ok(c.attached);assert.ok(c.pos.distanceTo(hit.point)<.5);assert.ok(Math.abs(clearance(c)-HEIGHT)<.03);
 c.teleport(4,0,-18,0);assert.equal(c.aim(new T.Vector3(0,1,.15).normalize()),null,'nothing to hold in the open sky');
});
test('letting go of the line keeps the momentum',()=>{
 const c=new Crawler(house);c.teleport(0,0,3,0);c.shoot(c.aim(new T.Vector3(0,.9,-1).normalize()));drive(c,.3);const events=drive(c,.05,t=>({jump:t<DT}));
 assert.ok(events.includes('release'));assert.equal(c.zip,null);assert.ok(c.velocity.length()>6);
});
test('objective landings and the reunion are standable places',()=>{
 for(const p of [...NODES.map(n=>n.land),HOME]){const c=new Crawler(house);c.teleport(p[0],p[1],p[2]);drive(c,1.5);assert.ok(c.attached,String(p));assert.ok(c.pos.distanceTo(new T.Vector3(...p))<1.1,String(p));}
});
test('random play never leaves the house, falls out of the world or ends inside a wall',()=>{
 let seed=7;const rnd=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
 for(let run=0;run<60;run++){const c=new Crawler(house);c.teleport(-1,0,run%2?9:-15,rnd()*6.28);let plan={...still,forward:1};
  for(let i=0;i<60*25;i++){
   if(i%24===0){plan={forward:rnd()<.85?1:-1,right:rnd()*2-1,run:rnd()<.5,jumpHeld:rnd()<.4,jump:false};c.look((rnd()-.5)*2);if(!c.zip&&rnd()<.16){const hit=c.aim(new T.Vector3(rnd()-.5,rnd()-.4,rnd()-.5).normalize());if(hit)c.shoot(hit);}}
   c.step(DT,{...plan,jump:rnd()<.02});
   const p=c.body;assert.ok(Number.isFinite(p.x+p.y+p.z+c.up.x+c.forward.x),`finite, run ${run}`);
   assert.ok(p.y>.1,`above ground, run ${run} step ${i}: ${p.toArray()}`);assert.ok(clearance(c)>.1,`outside solids, run ${run} step ${i}: ${p.toArray()} ${clearance(c)}`);
   assert.ok(Math.abs(c.up.length()-1)<1e-3&&Math.abs(c.up.dot(c.forward))<1e-3,'orthonormal frame');}}
});
test('triangles seen from above become a walkable height field',()=>{
 const f=fieldFromTriangles(v=>{v(0,1,0,2,1,0,0,1,2);v(2,1,0,2,1,2,0,1,2);},{x0:0,z0:0,x1:2,z1:2,cell:.1}),s=new Solids([f]);
 assert.ok(Math.abs(s.distance(1,1.5,1)-.5)<.01);assert.ok(s.distance(4,.5,1)>1.9);assert.ok(s.distance(1,.5,1)<0);
});
