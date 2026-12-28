import test from 'node:test';import assert from 'node:assert/strict';
import {createScore,catchMoth,addThread,addDodge,addCaught,tick,comboLeft,finalize,dailySeed,dayNumber,loadRecords,saveRecords,emptyRecords,applyResult,nextGoal,shareText,RANKS,POINTS,COMBO} from '../dist/score.js';

const threads=s=>{for(let i=0;i<3;i++)addThread(s);};
const night=(moments,end)=>{const s=createScore(1);threads(s);for(const [now,opts] of moments)catchMoth(s,now,opts);return finalize(s,end);};
const G={golden:true},A={airborne:true};

test('chains climb to x5, pay more in the air and end once',()=>{
 const s=createScore(2);
 assert.deepEqual(catchMoth(s,10),{points:50,combo:1,golden:false,airborne:false});
 assert.equal(catchMoth(s,14,A).points,(POINTS.moth+POINTS.airborne)*2);
 for(let i=0;i<5;i++)catchMoth(s,15+i);
 assert.equal(s.combo,COMBO.max);assert.equal(comboLeft(s,19),1);assert.ok(comboLeft(s,21.5)===.5);
 assert.equal(tick(s,24),null);assert.deepEqual(tick(s,24.01),{type:'combo-end',combo:5});assert.equal(tick(s,25),null);
 assert.equal(catchMoth(s,40,G).combo,1);assert.equal(tick(s,60),null,'a single catch is not a chain');
});

test('the cat breaks the chain and takes points, never more than you have',()=>{
 const s=createScore();catchMoth(s,1);assert.equal(addCaught(s),-50);assert.equal(s.points,0);assert.equal(s.combo,0);
 assert.equal(catchMoth(s,2).combo,1);assert.equal(addCaught(createScore()),0);
 threads(s);assert.equal(addCaught(s),-POINTS.caught);
});

test('the last chorus pays more for staying, and stops with the song',()=>{
 const s=createScore();assert.equal(catchMoth(s,198.9).points,50);assert.equal(catchMoth(s,199,A).points,75*2+POINTS.chorus);assert.equal(catchMoth(s,228.9).points,50+POINTS.chorus);assert.equal(catchMoth(s,240).points,50);
 const r=finalize(s,{elapsed:240,rescues:1});assert.equal(r.rows.find(x=>x.id==='chorus').points,2*POINTS.chorus);assert.equal(r.points,s.points);
 // Waiting for it is a choice, not a must: thirty seconds of clock are worth three moths of it.
 assert.equal(30*POINTS.second,3*POINTS.chorus);
});

test('the breakdown always adds up and shows the bonuses that were missed',()=>{
 const s=createScore();catchMoth(s,3);catchMoth(s,5,{golden:true,airborne:true});threads(s);addDodge(s);addCaught(s);
 const running=s.points,r=finalize(s,{elapsed:200.5,rescues:1,moths:2,total:20});
 assert.equal(r.points,r.rows.reduce((a,b)=>a+b.points,0));assert.equal(r.points,running+28*POINTS.second*2/POINTS.hunted,"two moths earn a fifth of the clock");
 assert.equal(r.rows.find(x=>x.id==='unseen').points,0);assert.equal(r.rows.find(x=>x.id==='all').detail,'18 left behind');
 assert.equal(finalize(createScore(),{elapsed:400}).rows.find(x=>x.id==='time').points,0);
});

// The three people the thresholds are tuned for.
const newcomer=()=>{ // walks the threads in 5:20, bumps into four breadcrumb moths, meets the cat once
 const s=createScore(1);catchMoth(s,14);addThread(s);catchMoth(s,60);catchMoth(s,150);addThread(s);addCaught(s);catchMoth(s,260);addThread(s);
 return finalize(s,{elapsed:320,rescues:1,total:20});};
const decent=()=>night([[8],[12],[25],[40],[44],[48,A],[80],[84],[110],[130,G],[133],[160],[175]],{elapsed:210,rescues:0,total:20});
const expert=()=>night([[4],[8],[12,A],[16,A],[30,A],[34],[38,G],[52],[56,A],[60],[75],[79,A],[83,A],[87],[100,A],[104,G],[120],[124,A],[128,A],[150]],{elapsed:178,rescues:0,total:20});
test('ranks fit a first-timer, a decent player and an expert',()=>{
 const a=newcomer(),b=decent(),c=expert();
 assert.equal(a.rank,'C','a first night is not an insult');
 assert.equal(b.rank,'B');assert.equal(c.rank,'S');
 // For the decent player the next rank is one more chain of three away (50+100+150).
 const gap=RANKS.find(r=>r.rank==='A').from-b.points;assert.ok(gap>0&&gap<=POINTS.moth*(1+2+3),`A is ${gap} away`);
 // Only the threads, slowly: D, so there is something to leave behind.
 const s=createScore();threads(s);assert.equal(finalize(s,{elapsed:300,rescues:1}).rank,'D');
 // A decent player cannot stumble into S with one lucky golden at full chain.
 assert.ok(b.points+(POINTS.golden+POINTS.airborne)*COMBO.max<RANKS[0].from);
 // S does not demand perfection: an expert who loses two moths and the flawless bonus still holds it.
 assert.ok(c.points-POINTS.allMoths-2*POINTS.moth>=RANKS[0].from);
});

test('everyone gets the same seed on the same calendar day',()=>{
 const seed=dailySeed(new Date(2026,11,25,0,1));assert.equal(seed,dailySeed(new Date(2026,11,25,23,59)));
 const seen=new Set();for(let d=1;d<=365;d++)seen.add(dailySeed(new Date(2026,0,d,12)));assert.equal(seen.size,365);
 assert.equal(dayNumber(new Date(2026,2,1))-dayNumber(new Date(2026,1,28)),1);
});

const box=(value=null)=>({value,getItem(){return this.value},setItem(k,v){this.value=v}});
test('records survive missing, corrupt and blocked storage',()=>{
 const blank=emptyRecords(),blocked=()=>{throw new Error('SecurityError')};
 for(const s of [undefined,null,blocked,box(),box('{oops'),box('null'),box('7'),box('{"score":"lots","time":-3,"rank":"Z","nights":null,"lastDay":"x"}'),{getItem:blocked,setItem:blocked}])assert.deepEqual(loadRecords(s),blank);
 assert.equal(saveRecords(blocked,blank),false);assert.equal(saveRecords(undefined,blank),false);
 const s=box(),r={...blank,score:1200,time:201.4,rank:'B',nights:3,moths:31,streak:2,lastDay:20000};
 assert.equal(saveRecords(()=>s,r),true);assert.deepEqual(loadRecords(()=>s),r);
});

test('a result updates only the records it beats, and the day streak',()=>{
 const r=emptyRecords(),day=d=>new Date(2026,11,d,22);
 let out=applyResult(r,decent(),day(24));assert.equal(out.first,true);assert.deepEqual(out.broken,['score','time','rank']);assert.equal(out.streak,1);
 out=applyResult(r,newcomer(),day(24));assert.deepEqual(out.broken,[]);assert.equal(r.streak,1);assert.equal(r.nights,2);assert.equal(r.moths,17);
 out=applyResult(r,expert(),day(25));assert.deepEqual(out.broken,['score','time','rank']);assert.equal(out.previous.rank,'B');assert.equal(r.streak,2);
 applyResult(r,newcomer(),day(24));assert.equal(r.streak,2,'a clock moved back does not hurt');
 applyResult(r,newcomer(),day(28));assert.equal(r.streak,1);
});

test('the next goal is always the nearest one',()=>{
 const base={points:2080,rank:'B',elapsed:205,rescues:0,moths:12,total:20,golden:2},records={...emptyRecords(),time:190,score:2600};
 assert.equal(nextGoal(base),'320 points to rank A');
 assert.equal(nextGoal({...base,points:1600,moths:17}),'3 moths left behind');
 assert.equal(nextGoal({...base,points:4400,rank:'S',moths:20,elapsed:201},{...records,score:4400}),'11 s off your best');
 assert.equal(nextGoal({...base,points:4400,rank:'S',moths:20,elapsed:178},{...records,time:178,score:4400}),'Now do it all in under 2:50');
 assert.equal(nextGoal({...base,points:700,rank:'C',moths:4,golden:0,rescues:1}),'300 more if the cat never catches you');
 for(const make of [newcomer,decent,expert])assert.ok(nextGoal(make(),records).length<48);
});

test('the share card is short, spoiler free and shaped like the night',()=>{
 const text=shareText(decent(),{url:'https://example.test/',date:new Date(2026,11,25),streak:3}),lines=text.split('\n');
 assert.equal(lines[0],'Between the Threads 🕷️ 25 Dec');assert.match(lines[1],/^Rank B · [\d,]+ · 3:30$/);
 assert.equal([...lines[2]].length,10);assert.equal([...lines[3]].length,10);assert.ok(lines[3].endsWith('⬛'.repeat(7)));
 assert.equal([...text].filter(c=>c==='🌟').length,1);assert.doesNotMatch(text,/gallery|garden|window|chandelier/i);
 assert.ok([...text].reduce((n,c)=>n+(c.codePointAt(0)>0x10ff?2:1),0)<200,'fits one post');
});

test('rushing past the house pays little: the clock is worth its full price from ten moths on',()=>{
 const rush=moths=>{const s=createScore();for(let i=0;i<3;i++)addThread(s);return finalize(s,{elapsed:60,rescues:0,moths,total:20});},time=r=>r.rows.find(x=>x.id==='time').points;
 assert.equal(rush(0).rank,'C');assert.equal(time(rush(0)),0);assert.equal(time(rush(5)),Math.round(169*2.5));assert.equal(time(rush(10)),169*5);assert.equal(time(rush(20)),169*5);
});

test('a clock that was years ahead does not freeze the streak',()=>{
 const r=emptyRecords(),day=(y,d)=>new Date(y,11,d,21);applyResult(r,decent(),day(2031,24));applyResult(r,decent(),day(2026,24));assert.equal(r.streak,1);applyResult(r,decent(),day(2026,25));assert.equal(r.streak,2);
});
