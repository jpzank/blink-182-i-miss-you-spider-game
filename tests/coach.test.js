import test from 'node:test';import assert from 'node:assert/strict';
import {createCoach,HINTS} from '../dist/coach.js';
const shelf=()=>{const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)};};
const calm={time:3,cat:'groom',moths:0,flights:0,shots:0,climbed:false,falling:0,silk:3,threads:0,sensed:false};
const listen=(coach,states)=>states.map(s=>coach.step(1,{...calm,...s})).filter(Boolean);

test('nothing is said while there is nothing to say',()=>{assert.deepEqual(listen(createCoach(shelf()),[{},{},{}]),[]);});
test('hints wait their turn, danger does not',()=>{
 const c=createCoach(shelf());c.hush(5);assert.equal(c.step(1,{...calm,moths:1}),null);
 assert.match(c.step(1,{...calm,moths:1,cat:'alert'}),/Stand still/);assert.match(c.step(.1,{...calm,cat:'crouch'}),/leap/);
 let said=null,waited=0;while(!said&&waited<20){said=c.step(1,{...calm,moths:1});waited++;}assert.match(said,/counts double/);assert.ok(waited>=5);
});
test('each hint is given once, also after a reload, and speaks the right language of controls',()=>{
 const s=shelf(),lost={time:60},a=createCoach(s);assert.match(a.step(1,{...calm,...lost}),/^Click/);
 const b=createCoach(s,{touch:true});b.told.add('wall');assert.match(b.step(1,{...calm,...lost}),/Sense the thread/);assert.equal(b.step(100,{...calm,...lost}),null);
});
test('a player who already knows is left alone',()=>{
 assert.deepEqual(listen(createCoach(shelf()),Array(200).fill({time:80,shots:5,climbed:true,moths:9,flights:2,threads:1})),[]);
 assert.equal(new Set(HINTS.map(h=>h.id)).size,HINTS.length);assert.equal(createCoach(()=>{throw new Error('denied');}).step(1,{...calm,cat:'crouch'}).length>0,true);
});
