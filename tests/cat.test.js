import test from 'node:test';
import assert from 'node:assert/strict';
import {createCat,stepCat,catCanReach,homeFor,HOMES} from '../dist/cat.js';
// Plays a spider against the cat at 60 steps a second and counts what she did.
function play(night,move,seconds=30){
 const cat=createCat({night}),p={x:0,y:0,z:0,noise:0,visible:true,airborne:false,active:true},seen={};
 for(let i=0;i<seconds*60&&!seen.catch;i++){move(p,i/60,cat);for(const e of stepCat(cat,1/60,p))seen[e]=(seen[e]||0)+1;for(const v of [cat.x,cat.y,cat.z,cat.yaw,cat.level])assert.ok(Number.isFinite(v));}
 return {seen,cat};
}
const circle=(p,t,cat,speed,noise,r=2)=>{const a=t*speed/r;p.x=cat.home.x+r*Math.cos(a);p.z=cat.home.z+r*Math.sin(a);p.noise=noise;};
test('a spider that keeps still is left alone, on every night',()=>{
 for(const night of [1,3,8])assert.deepEqual(play(night,(p,t,c)=>{p.x=c.home.x+1.5;p.z=c.home.z;}).seen,{});
});
test('noise wakes her in readable steps: notice, alert, crouch, pounce',()=>{
 const cat=createCat({night:1}),p={x:0,y:0,z:0,noise:0,visible:true,airborne:false,active:true},order=[];
 for(let i=0;i<1800&&order.length<4;i++){circle(p,i/60,cat,5.4,1);order.push(...stepCat(cat,1/60,p));}
 assert.deepEqual(order.slice(0,4),['notice','alert','crouch','pounce']);
});
test('moving through her leap escapes it, freezing under it does not',()=>{
 const dodged=play(1,(p,t,c)=>circle(p,t,c,5.4,1)).seen;assert.ok(dodged.miss>0);assert.ok(!dodged.catch);
 let frozen=false;assert.equal(play(1,(p,t,c)=>{frozen||=c.state==='crouch';if(frozen)p.noise=0;else circle(p,t,c,5.4,1);}).seen.catch,1);
});
test('walls above her reach and the far side of the hall are safe',()=>{
 const cat=createCat({night:1});assert.equal(catCanReach(cat,{x:cat.x+1,y:0,z:cat.z}),true);
 assert.equal(catCanReach(cat,{x:cat.x+1,y:2,z:cat.z}),false);assert.equal(catCanReach(cat,{x:-9,y:0,z:-9}),false);
});
test('she sleeps somewhere else every night and always comes home',()=>{
 assert.equal(new Set([1,2,3,4].map(n=>homeFor(n).join())).size,HOMES.length);
 const {cat}=play(2,(p,t,c)=>{if(t<20)circle(p,t,c,5.4,1);else{p.active=false;}},60);assert.ok(Math.hypot(cat.x-cat.home.x,cat.z-cat.home.z)<.3);
});
test('hanging under the coffee table is a refuge, standing on it is not',()=>{
 const cat=createCat({night:1}),at={...cat,x:7,z:-2.4,territory:9,home:{...cat.home,x:7,z:-2.4}};
 assert.equal(catCanReach(at,{x:7,y:1.41,z:.1}),false);assert.equal(catCanReach(at,{x:7,y:1.57,z:.1}),true);
});
