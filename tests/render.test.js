import test from 'node:test';import assert from 'node:assert/strict';
import {TIERS,pixelRatio,decideTier,createGovernor} from '../dist/render.js';
const fresh=(tier,extra={})=>({tier,top:3,age:60000,falls:[0,0,0,0],capped:false,...extra});
const frames=(ms,total)=>Array(Math.ceil(total/ms)).fill(ms);
// Plays `seconds` on a device whose frame time depends on the tier; returns every tier change with its time.
function play(governor,cost,seconds){let clock=0,tier=governor.state.tier;const changes=[];while(clock<seconds*1000){const ms=cost(tier,clock);clock+=ms;const next=governor.push(ms);if(next!==tier){changes.push({at:clock,from:tier,to:next});tier=next;}}return {changes,tier};}
const vsync=ms=>Math.ceil(ms/16.7)*16.7;

test('tiers only get cheaper as they go down',()=>{for(let i=1;i<TIERS.length;i++){const a=TIERS[i-1],b=TIERS[i];assert.ok(a.ratio<b.ratio&&a.pixels<b.pixels&&a.samples<=b.samples&&a.ao<b.ao&&a.shadowEvery>=b.shadowEvery);}});
test('pixel ratio follows the tier, never exceeds the screen, and caps huge windows',()=>{
 assert.equal(pixelRatio(3,1280,720,1),1);assert.equal(pixelRatio(3,1280,720,3),1.8);assert.equal(pixelRatio(2,390,844,3),1.5);
 const r=pixelRatio(3,3840,2160,2);assert.ok(r*r*3840*2160<=TIERS[3].pixels*1.001);
});
test('a slow median drops at once, a very slow one drops two tiers',()=>{
 assert.equal(decideTier(frames(28,1600),fresh(3)).tier,2);assert.equal(decideTier(frames(60,1600),fresh(3)).tier,1);
 assert.equal(decideTier(frames(60,1600),fresh(0)).tier,0);
});
test('decideTier waits for enough evidence and does not mutate its input',()=>{
 const state=fresh(3),copy=structuredClone(state);decideTier(frames(40,1600),state);assert.deepEqual(state,copy);
 assert.equal(decideTier(frames(40,900),state),state);assert.equal(decideTier(frames(40,1600),fresh(3,{age:700})).tier,3);
});
test('scattered slow frames inside a fast stream change nothing',()=>{const mixed=frames(16.7,5000).map((ms,i)=>i%4?ms:70);assert.equal(decideTier(mixed,fresh(3)).tier,3);});
test('climbing takes a long calm stretch, longer after a fall, and stops after two falls',()=>{
 const calm=frames(16.7,5000);
 assert.equal(decideTier(calm,fresh(2,{age:15000})).tier,2);assert.equal(decideTier(calm,fresh(2,{age:21000})).tier,3);
 assert.equal(decideTier(calm,fresh(2,{age:21000,falls:[0,0,0,1]})).tier,2);assert.equal(decideTier(calm,fresh(2,{age:61000,falls:[0,0,0,1]})).tier,3);
 assert.equal(decideTier(calm,fresh(2,{age:1e7,falls:[0,0,0,2]})).tier,2);
});
test('an overloaded device settles within seconds',()=>{const {changes,tier}=play(createGovernor(3),t=>vsync([10,15,24,45][t]),12);assert.equal(tier,1);assert.ok(changes[0].at<4000);assert.ok(changes.at(-1).at<9000);});
test('a device on the edge of a tier never swings back and forth',()=>{
 const {changes,tier}=play(createGovernor(3),t=>vsync(t===3?20:12),3600);assert.equal(tier,2);assert.ok(changes.length<=3,JSON.stringify(changes));
});
test('a tab switch or loading hitches are ignored, a steady crawl is not',()=>{
 const g=createGovernor(3);play(g,()=>16.7,10);g.push(45000);g.push(900);g.push(400);assert.equal(play(g,()=>16.7,10).tier,3);
 assert.ok(play(createGovernor(3),()=>600,20).tier<3);
});
test('a brief stutter costs one tier at most and is won back',()=>{
 const g=createGovernor(3),stutter=play(g,(t,clock)=>clock>6000&&clock<8200?33:16.7,30);assert.ok(stutter.changes.length<=1);assert.equal(play(g,()=>16.7,90).tier,3);
});
test('a 30 fps cap (battery saver) settles above the lowest tier and stays there',()=>{
 const g=createGovernor(2),a=play(g,()=>33.3,60);assert.equal(a.tier,1);assert.equal(play(g,()=>33.3,600).changes.length,0);
 assert.equal(play(g,()=>16.7,200).tier,3); // the cap goes away
});
