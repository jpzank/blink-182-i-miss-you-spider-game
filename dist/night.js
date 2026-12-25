import * as T from './vendor/three.module.js';
import {createScore,catchMoth,addThread,addDodge,addCaught,comboLeft,tick,finalize,dayNumber,dailySeed,loadRecords,saveRecords,applyResult,nextGoal,shareText,inChorus,CHORUS,POINTS} from './score.js?v=17';
import {createMoths} from './moths.js?v=17';
import {createCat,stepCat,catHud,catPush} from './cat.js?v=17';
import {createDeeds} from './deeds.js?v=17';
import {createCoach} from './coach.js?v=17';
import {moodFor} from './moods.js?v=17';
import {CYCLE_SECONDS,refillSilk} from './rules.js?v=17';
// One night in the house: what the spider hunts, what hunts the spider, and
// what is remembered in the morning. Movement and the three threads live in game.js.
const storage=()=>localStorage,DODGES=6,clamp=v=>Math.max(0,Math.min(1,v));
export function createNight({scene,world,solids,crawler,hud,sfx,reduced,touch,onReward,onCaught,onThrill,onSilk}){
 const records=loadRecords(storage),deeds=createDeeds(storage),coach=createCoach(storage,{touch}),told={},moths=createMoths(scene,{seed:dailySeed()});
 const spider={x:0,y:0,z:0,noise:0,visible:true,airborne:false,active:true},stare=new T.Vector3(),sight=new T.Vector3(),push={x:0,z:0},toMoth=new T.Vector3(),best=new T.Vector3();
 let number=0,finished=true,score=createScore(),cat=createCat(),now=0,rustle=0,glance=0,grace=0,shot=null,leading=false,last=null,hurried=false,date=new Date(),shots=0,climbed=false,flights=0,sensed=false,mood=moodFor(0,1),swell=0;

 // Tonight's first house is the same for everyone; every finished night after it is new and a little harder.
 function begin(){
  deeds.begin();shots=flights=0;climbed=sensed=false;coach.hush(5.5);
  // After midnight there is a new first house. A night belongs to the evening it began.
  if(finished){const today=new Date();if(dayNumber(today)!==dayNumber(date))number=0;date=today;number++;}finished=false;mood=moodFor(dayNumber(date),number);score=createScore(number,mood);crawler.weight=mood.gravity;swell=0;cat=createCat({night:number});moths.reset((dailySeed(date)+(number-1)*0x9e3779b1)>>>0,number,mood.golden);
  now=rustle=glance=0;grace=3;shot=null;leading=hurried=false;last=null;hud.reset();
 }
 // Silk that flies past a moth takes it along.
 function shoot(from,to){shots++;shot={from:from.clone(),to:to.clone(),time:.12};rustle=Math.max(rustle,.18);}
 function thump(force){rustle=Math.max(rustle,.2+.6*force);}
 function reward(m,supply){
  const airborne=m.by==='touch'&&!crawler.attached,r=catchMoth(score,now,{golden:m.golden,airborne});refillSilk(supply,0,true,m.golden?3:1);if(airborne)flights++;
  hud.pop(`+${r.points}${r.combo>1?`  ×${r.combo}`:''}${airborne?'  in flight':''}${inChorus(now)?'  last chorus':''}`,m.golden?'gold':'');sfx.collect(r.combo);onReward(m.golden?1:.35+.1*r.combo);if(m.golden||r.combo===5&&score.catches.at(-2)!==5)onThrill(.5);celebrate(deeds.moth(r,score));
  if(moths.remaining===0)hud.toast('Not one moth left in the house.',4200);
 }
 // A new silk is worn at once; the pause screen changes it back.
 function celebrate(list){if(list.length)coach.hush();for(const {deed,count,silk} of list){hud.pop(deed.name,'gold');hud.toast(`Deed ${count} of ${deeds.list().length}: ${deed.name.toLowerCase()}.${silk?` You now spin ${silk.name.toLowerCase()} silk.`:''}`,4600);sfx.record();if(silk)onSilk(deeds.choose(silk.id));}}
 function loudness(){return Math.max(rustle,crawler.zip?.5:crawler.attached?Math.min(1,crawler.speed/5.4)**1.3:.2);}
 function stepCatBrain(dt,t){
  const c=crawler,p=spider;p.x=c.pos.x;p.y=c.pos.y;p.z=c.pos.z;p.noise=loudness();p.airborne=!c.attached;p.active=grace<=0;
  if((glance-=dt)<0){glance=.14;stare.set(cat.x+Math.sin(cat.yaw)*.3,cat.y+1.3,cat.z+Math.cos(cat.yaw)*.3);sight.copy(c.eye).sub(stare);const d=sight.length();p.visible=d>9?false:solids.raycast(stare,sight.divideScalar(d||1),d-.3)===null;}
  for(const event of stepCat(cat,dt,p)){
   if(event==='notice')sfx.catNotice();else if(event==='alert')sfx.catGrowl();else if(event==='pounce')sfx.catPounce();
   else if(event==='miss'){sfx.escaped();if(score.dodges<DODGES){const n=addDodge(score);hud.pop(`+${n}  ${cat.near>.6?'whisker close':'dodged'}`,'gold');}onReward(.3);if(cat.near>.6)onThrill(.6);celebrate(deeds.dodge(cat.near));}
   else if(event==='catch'){const n=addCaught(score);grace=4;sfx.caught();deeds.caught();if(n)hud.pop(`−${-n}`,'bad');onCaught();}
  }
  world.cat.userData.actor?.update(cat,dt,t);
  catPush(cat,c.pos.x,c.pos.y,c.pos.z,push);if(push.x||push.z){c.body.x+=push.x;c.body.z+=push.z;c.settle();}
 }
 function step(dt,t,elapsed,supply){
  now=elapsed;grace=Math.max(0,grace-dt);rustle=Math.max(0,rustle-dt*1.8);
  for(const m of moths.update(dt,t,crawler.body,{silkFrom:shot?.from,silkTo:shot?.to,reduced:reduced()}))reward(m,supply);
  if(shot&&(shot.time-=dt)<=0)shot=null;
  if(tick(score,now))sfx.comboLost();
  if(!hurried&&now>=CYCLE_SECONDS-CHORUS){hurried=true;coach.hush();hud.toast(moths.remaining?`The last chorus! ${POINTS.chorus} more for every moth until the song ends.`:'Thirty seconds of song left. After that, no time bonus.',4600);sfx.record();}
  // In the last chorus every moth left in the house burns brighter.
  if(inChorus(now)&&(swell-=dt)<=0){swell=3.1;moths.flare();}
  if(!leading&&records.nights&&score.points>records.score){leading=true;hud.pop('New best night','gold');sfx.record();}
  celebrate(deeds.step(dt,crawler));stepCatBrain(dt,t);
  climbed||=crawler.attached&&crawler.up.y<.4;
  const hint=coach.step(dt,Object.assign(told,{time:now,cat:cat.blocked?'':cat.state,moths:score.moths,flights,shots,climbed,falling:crawler.attached||crawler.zip||crawler.dragline?0:crawler.airTime,silk:supply.amount,threads:score.threads,sensed}));if(hint)hud.toast(hint,4400);
 }
 // The moth closest to where the player is pointing, if silk could reach it.
 function prey(eye,direction,spread,range){
  let found=null,limit=spread;for(const p of moths.positions()){toMoth.copy(p).sub(eye);const d=toMoth.length();if(d>range||d<.4)continue;const angle=Math.acos(Math.min(1,toMoth.dot(direction)/d));if(angle<limit&&solids.raycast(eye,toMoth.divideScalar(d),d-.15)===null){limit=angle;found=best.copy(p);}}
  return found;
 }
 function thread(){coach.hush();const n=addThread(score);hud.pop(`+${n}  thread`,'gold');return score.threads;}
 function finish(elapsed){
  finished=true;const stored=loadRecords(storage);if(stored.nights>=records.nights)Object.assign(records,stored);const result=finalize(score,{elapsed,moths:score.moths,total:moths.total}),outcome=applyResult(records,result,date);saveRecords(storage,records);celebrate(deeds.finish(result));
  last={result,outcome,records,goal:nextGoal(result,records),deeds:deeds.fresh,next:deeds.next(),tomorrow:moodFor(dayNumber(date),number+1)};return last;
 }
 return {deeds,begin,step,shoot,thump,prey,thread,finish,
  // Nobody is hunting on the title screen or the ending, but the moths still fly.
  idle(dt,t){moths.update(dt,t,null,{reduced:reduced()});},
  sense(){sensed=true;coach.hush();moths.flare();const near=moths.nearest(crawler.body);return near;},
  spare(seconds){grace=Math.max(grace,seconds);},
  hud(){return {score:score.points,combo:score.combo,comboLeft:comboLeft(score,now),moths:score.moths,total:moths.total,cat:catHud(cat)};},
  share(url){return shareText(last.result,{url,date,streak:last.outcome.streak});},
  // What to say when the lights go down.
  opening(){return number>1?`${mood.name}. ${mood.say}${records.score?` ${records.score.toLocaleString('en-US')} points to beat.`:''}`:null;},
  // What the title screen says about earlier nights.
  greeting(){if(!records.nights)return null;const alive=records.lastDay>=dayNumber()-1,parts=[`BEST ${records.score.toLocaleString('en-US')}`,`RANK ${records.rank}`];if(alive&&records.streak>1)parts.push(`${records.streak} NIGHTS IN A ROW`);return parts.join(' · ');},
  get danger(){const s=cat.state;return s==='crouch'||s==='pounce'?1:s==='alert'?(cat.blocked?.15:.25+.45*cat.level):s==='curious'?.15*cat.level:0;},
  get purr(){const calm=['groom','gloat','return'].includes(cat.state);return calm?clamp(1-Math.hypot(crawler.pos.x-cat.x,crawler.pos.y-cat.y,crawler.pos.z-cat.z)/5):0;},
  get mood(){return mood;},get chorus(){return inChorus(now);},get number(){return number;},get score(){return score;},get cat(){return cat;},get left(){return moths.remaining;},moths};
}
