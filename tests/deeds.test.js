import test from 'node:test';import assert from 'node:assert/strict';
import {createDeeds,DEEDS,SILKS} from '../dist/deeds.js';
const shelf=(seed={})=>{const m=new Map(Object.entries(seed));return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),map:m};};
const spider=(o={})=>({attached:true,pos:{x:0,y:0,z:5},up:{y:1},surface:'wood',speed:5,...o}),ids=list=>list.map(r=>r.deed.id);

test('a deed is announced once, kept, and opens silk on schedule',()=>{
 const s=shelf(),d=createDeeds(s);assert.equal(d.silk.id,'moon');
 assert.deepEqual(ids(d.moth({airborne:true,combo:1},{golden:0})),['flight']);assert.deepEqual(d.moth({airborne:true,combo:1},{golden:0}),[]);
 const [second]=d.dodge(.9);assert.equal(second.count,2);assert.equal(second.silk.id,'ember');assert.equal(d.dodge(.2).length,0);
 assert.equal(d.choose('ember').id,'ember');assert.equal(d.choose('gold').id,'ember','locked silk stays locked');
 const again=createDeeds(s);assert.equal(again.done.size,2);assert.equal(again.silk.id,'ember');assert.deepEqual(again.fresh,[]);
});
test('places and distances count only where the spider really holds on',()=>{
 const d=createDeeds(shelf());
 for(let i=0;i<60*3;i++)assert.deepEqual(d.step(1/60,spider({up:{y:-1},pos:{x:5,y:9.3,z:5}})),[]);
 let got=[];for(let i=0;i<60*2;i++)got.push(...d.step(1/60,spider({up:{y:-1},pos:{x:5,y:9.3,z:5}})));assert.deepEqual(ids(got),['ceiling']);
 const seat={surface:'stone',pos:{x:2.1,y:7.9,z:.3}};assert.deepEqual(d.step(.1,spider({...seat,attached:false})),[]);assert.deepEqual(ids(d.step(.1,spider(seat))),['chandelier']);
 assert.deepEqual(d.step(.1,spider({surface:'cloth',pos:{x:1,y:2.36,z:-7.4}})),[],'a drum is not a shoulder');
 assert.deepEqual(ids(d.step(.1,spider({surface:'cloth',pos:{x:-2.5,y:3.7,z:-6.5}}))),['band']);
});
test('five moths off the ground, but the ground and the cat start the count again',()=>{
 const d=createDeeds(shelf()),fly=()=>ids(d.moth({airborne:false,combo:1},{golden:0}));
 for(let i=0;i<4;i++)fly();d.step(.1,spider());for(let i=0;i<4;i++)assert.deepEqual(fly(),[]);d.caught();
 for(let i=0;i<4;i++)assert.deepEqual(fly(),[]);assert.deepEqual(fly(),['floorless']);
});
test('finishing deeds, and a next promise until nothing is left',()=>{
 const d=createDeeds(shelf());assert.deepEqual(ids(d.finish({rescues:0,elapsed:80,moths:20,total:20})),['unseen','swift','every']);
 assert.equal(d.next().silk.id,'rose');assert.equal(d.next().missing,1);
 const all=createDeeds(shelf({'between-the-threads.deeds.v1':JSON.stringify({done:DEEDS.map(x=>x.id),silk:'gold'})}));assert.equal(all.next(),null);assert.equal(all.silk.id,'gold');assert.ok(all.silks().every(s=>s.open));
});
test('damaged or missing storage never stops a night',()=>{
 for(const bad of ['{','null','{"done":7,"silk":{}}','{"done":["nope",3],"silk":"gold"}']){const d=createDeeds(shelf({'between-the-threads.deeds.v1':bad}));assert.equal(d.done.size,0);assert.equal(d.silk.id,'moon');}
 const d=createDeeds(()=>{throw new Error('denied');});assert.equal(d.dodge(1).length,1);
 assert.equal(new Set(DEEDS.map(x=>x.id)).size,12);assert.ok(SILKS.every((s,i)=>!i||s.needs>SILKS[i-1].needs)&&SILKS.at(-1).needs<=DEEDS.length);
});
