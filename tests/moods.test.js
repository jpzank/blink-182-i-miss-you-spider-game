import test from 'node:test';import assert from 'node:assert/strict';
import {MOODS,moodFor} from '../dist/moods.js';
import {createScore,catchMoth,addDodge,tick,comboLeft,finalize,nextGoal,POINTS} from '../dist/score.js';
import {createSwarm} from '../dist/moths.js';

test('the first night is plain, then five in a row all differ',()=>{
 assert.equal(moodFor(20812,1).name,'');
 for(const day of [-3,0,20812,20813])assert.equal(new Set([2,3,4,5,6].map(n=>moodFor(day,n).id)).size,MOODS.length);
 assert.notEqual(moodFor(20812,2).id,moodFor(20813,2).id);
 for(const m of MOODS){assert.ok(m.name&&m.say.endsWith('.'));for(const k of ['golden','window','dodge','silk','gravity'])assert.ok(m[k]>0,`${m.id}.${k}`);}
});
test('each mood keeps its promise',()=>{
 const by=id=>MOODS.find(m=>m.id===id);
 assert.equal(createSwarm(7,2,by('gilded').golden).moths.filter(m=>m.golden).length,4);assert.equal(createSwarm(7,2).moths.filter(m=>m.golden).length,2);
 const slow=createScore(2,by('waltz'));catchMoth(slow,10);assert.equal(tick(slow,17.9),null);assert.ok(comboLeft(slow,14)===.5);assert.equal(catchMoth(slow,18).combo,2);
 assert.equal(addDodge(createScore(2,by('whiskers'))),POINTS.dodge*3);assert.equal(addDodge(createScore(2)),POINTS.dodge);
});
test('the goal counts the golden moths there really were',()=>{
 const s=createScore(2,{golden:4});catchMoth(s,1,{golden:true});for(let i=0;i<18;i++)catchMoth(s,20+i*9);
 const r=finalize(s,{elapsed:200,rescues:0});assert.equal(r.goldens,4);
 assert.match(nextGoal({...r,moths:5,rank:'S'}),/3 golden moths/);
});
