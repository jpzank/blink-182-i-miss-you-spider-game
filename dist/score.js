// Scoring, nightly records and the share card. Pure on purpose: no DOM, and both
// storage and dates are passed in, so every rule here is covered by node --test.
import {CYCLE_SECONDS,formatTime} from './rules.js?v=16';

// The clock pays in full only from `hunted` moths on, so that rushing past the house is not the best plan.
export const POINTS={hunted:10,moth:50,golden:200,airborne:25,thread:200,dodge:40,chorus:50,caught:100,second:5,unseen:300,allMoths:500};
export const COMBO={window:5,max:5};
// Tuned against three simulated players in tests/score.test.js: threads alone reach C at best,
// a first curious night reaches C, and S needs chains plus nearly every bonus.
export const RANKS=[{rank:'S',from:4000},{rank:'A',from:2400},{rank:'B',from:1500},{rank:'C',from:650},{rank:'D',from:0}];
export const MOTHS_PER_NIGHT=20;
// The last chorus: the clock pays less and less for leaving, so the moths pay more for staying.
export const CHORUS=30;
export function inChorus(now){return now>=CYCLE_SECONDS-CHORUS&&now<CYCLE_SECONDS;}

/* ---------- during the night ---------- */

export function createScore(night=1,{window=COMBO.window,dodge=1,golden=2}={}){
 return {night,window,brave:dodge,goldens:golden,points:0,moths:0,golden:0,threads:0,dodges:0,caught:0,combo:0,bestCombo:0,comboUntil:0,
  parts:{moths:0,combo:0,threads:0,dodges:0,caught:0,chorus:0},catches:[]};
}
function add(score,part,points){score.parts[part]+=points;score.points+=points;return points;}

// `now` is game time in seconds. The multiplier climbs one step per catch inside the window.
export function catchMoth(score,now,{golden=false,airborne=false}={}){
 score.combo=now<=score.comboUntil?Math.min(COMBO.max,score.combo+1):1;
 score.comboUntil=now+score.window;
 score.bestCombo=Math.max(score.bestCombo,score.combo);
 score.moths++;if(golden)score.golden++;
 score.catches.push(golden?'g':score.combo);
 const base=golden?POINTS.golden:POINTS.moth,total=(base+(airborne?POINTS.airborne:0))*score.combo,extra=inChorus(now)?add(score,'chorus',POINTS.chorus):0;
 add(score,'moths',base);add(score,'combo',total-base);
 return {points:total+extra,combo:score.combo,golden,airborne};
}
export function addThread(score){score.threads++;return add(score,'threads',POINTS.thread);}
export function addDodge(score){score.dodges++;return add(score,'dodges',POINTS.dodge*score.brave);}
// Being caught ends the chain and costs points, but never pushes the night into debt.
export function addCaught(score){
 score.caught++;score.combo=0;score.comboUntil=0;
 return add(score,'caught',0-Math.min(score.points,POINTS.caught));
}
// 1 just after a catch, 0 when the chain is over: the width of a HUD combo bar.
export function comboLeft(score,now){return score.combo?Math.max(0,Math.min(1,(score.comboUntil-now)/score.window)):0;}
// Call every frame. Reports the end of a chain once; a single catch was never a chain.
export function tick(score,now){
 if(!score.combo||now<=score.comboUntil)return null;
 const combo=score.combo;score.combo=0;score.comboUntil=0;
 return combo>1?{type:'combo-end',combo}:null;
}

/* ---------- the morning after ---------- */

export function rankFor(points){return RANKS.find(r=>points>=r.from).rank;}
const rankIndex=rank=>RANKS.findIndex(r=>r.rank===rank);
const better=(a,b)=>rankIndex(a)>=0&&(rankIndex(b)<0||rankIndex(a)<rankIndex(b));
const plural=(n,one)=>`${n} ${one}${n===1?'':'s'}`;

// The three bonus rows are always listed, even at 0: seeing what was missed is the point.
export function finalize(score,{elapsed,rescues=score.caught,moths=score.moths,total=MOTHS_PER_NIGHT}){
 const left=Math.max(0,Math.floor(CYCLE_SECONDS-elapsed)),all=total>0&&moths>=total,p=score.parts,paid=Math.min(1,moths/POINTS.hunted);
 const rows=[
  {id:'moths',label:'Moths',detail:`${moths} of ${total}`,points:p.moths},
  {id:'combo',label:'Chains and air',detail:score.bestCombo>1?`best chain x${score.bestCombo}`:'',points:p.combo},
  {id:'chorus',label:'The last chorus',detail:'',points:p.chorus},
  {id:'threads',label:'Threads',detail:`${score.threads} of 3`,points:p.threads},
  {id:'dodges',label:'Close calls',detail:plural(score.dodges,'dodge'),points:p.dodges},
  {id:'caught',label:'Caught by the cat',detail:plural(score.caught,'time'),points:p.caught}
 ].filter(row=>row.points!==0);
 rows.push(
  {id:'time',label:'Before the song ends',detail:left?`${formatTime(left)} to spare${paid<1?`, paid ${Math.round(paid*100)}% for ${plural(moths,'moth')}`:''}`:'the song was over',points:Math.round(left*POINTS.second*paid)},
  {id:'unseen',label:'Unseen',detail:rescues?'the cat knows you':'never caught',points:rescues?0:POINTS.unseen},
  {id:'all',label:'Every moth',detail:all?'not one left':`${total-moths} left behind`,points:all?POINTS.allMoths:0});
 const points=rows.reduce((sum,row)=>sum+row.points,0);
 return {night:score.night,points,rank:rankFor(points),rows,elapsed,rescues,moths,total,golden:score.golden,goldens:score.goldens,bestCombo:score.bestCombo,catches:score.catches.slice()};
}

/* ---------- one night per calendar day ---------- */

// Days since 1970 on the player's own calendar, immune to daylight saving.
export function dayNumber(date=new Date()){return Math.round(Date.UTC(date.getFullYear(),date.getMonth(),date.getDate())/864e5);}
// The same calendar day gives every player the same moths; neighbouring days share nothing.
export function dailySeed(date=new Date()){
 let h=dayNumber(date)^0x5bd1e995;
 h=Math.imul(h^h>>>16,0x45d9f3b);h=Math.imul(h^h>>>16,0x45d9f3b);
 return (h^h>>>16)>>>0;
}

/* ---------- records ---------- */

const KEY='between-the-threads.records.v1';
export function emptyRecords(){return {score:0,time:null,rank:null,nights:0,moths:0,streak:0,lastDay:null};}
const count=v=>Number.isFinite(v)&&v>0?Math.floor(v):0;
// Private windows can throw on the mere mention of localStorage, so a getter is accepted too:
// loadRecords(()=>localStorage).
const open=storage=>typeof storage==='function'?storage():storage;
export function loadRecords(storage){
 const records=emptyRecords();let raw;
 try{raw=JSON.parse(open(storage).getItem(KEY));}catch{return records;}
 if(!raw||typeof raw!=='object')return records;
 for(const k of ['score','nights','moths','streak'])records[k]=count(raw[k]);
 if(Number.isFinite(raw.time)&&raw.time>0)records.time=raw.time;
 if(rankIndex(raw.rank)>=0)records.rank=raw.rank;
 if(Number.isInteger(raw.lastDay))records.lastDay=raw.lastDay;
 return records;
}
export function saveRecords(storage,records){
 try{open(storage).setItem(KEY,JSON.stringify(records));return true;}catch{return false;}
}
// Updates `records` in place. `broken` lists what fell tonight; on a first night everything
// is trivially a record, so `first` lets the screen say "first night" instead of shouting.
export function applyResult(records,result,date=new Date()){
 const previous={...records},first=records.nights===0,broken=[],today=dayNumber(date);
 if(result.points>records.score){records.score=result.points;broken.push('score');}
 if(records.time===null||result.elapsed<records.time){records.time=result.elapsed;broken.push('time');}
 if(better(result.rank,records.rank)){records.rank=result.rank;broken.push('rank');}
 records.nights++;records.moths+=result.moths;
 // Flying west repeats a day at most; a clock that was years ahead must not freeze the streak.
 const gap=records.lastDay===null?Infinity:today-records.lastDay;
 if(gap===1)records.streak++;else if(gap>1||gap<-1)records.streak=1;
 if(gap>0||gap<-1)records.lastDay=today;
 return {first,broken,previous,streak:records.streak};
}

/* ---------- why play again ---------- */

// Every open goal is priced in rough "effort"; the cheapest one is the one worth dangling.
export function nextGoal(result,records=emptyRecords()){
 const goals=[],offer=(effort,text)=>goals.push({effort,text}),n=v=>v.toLocaleString('en-US');
 const above=RANKS[rankIndex(result.rank)-1];
 if(above)offer((above.from-result.points)/100,`${n(above.from-result.points)} points to rank ${above.rank}`);
 const left=result.total-result.moths;
 if(left>0)offer(left*.9,left===1?'One moth left behind':`${left} moths left behind`);
 if(result.rescues>0)offer(2.5+result.rescues,`${POINTS.unseen} more if the cat never catches you`);
 const gold=(result.goldens??2)-result.golden;if(left>0&&gold>0)offer(4,gold===1?'One golden moth got away':`${gold===2?'Two':gold} golden moths got away`);
 const slower=records.time===null?0:Math.ceil(result.elapsed-records.time);
 if(slower>0)offer(.6+slower/8,`${slower} s off your best`);
 const short=records.score-result.points;
 if(short>0)offer(.8+short/100,`${n(short)} points off your best night`);
 if(goals.length)return goals.reduce((a,b)=>b.effort<a.effort?b:a).text;
 // A flawless night still has the clock.
 return `Now do it all in under ${formatTime(Math.max(10,Math.ceil(result.elapsed/10)*10-10))}`;
}

/* ---------- share card ---------- */

const MONTHS=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
// One square per moth in the order they fell: brown alone, orange chained, yellow at full
// chain, star for gold, black for the ones that got away. It tells the shape of the night
// without saying where anything was.
function strip(result){
 const cell=c=>c==='g'?'🌟':c>=4?'🟨':c>=2?'🟧':'🟫',cells=result.catches.map(cell);
 while(cells.length<result.total)cells.push('⬛');
 const rows=[];for(let i=0;i<cells.length;i+=10)rows.push(cells.slice(i,i+10).join(''));
 return rows.join('\n');
}
export function shareText(result,{url='',date=new Date(),streak=0}={}){
 const facts=[`🦋 ${result.moths}/${result.total}`];
 if(!result.rescues)facts.push('🐈 never saw me');
 if(streak>1)facts.push(`🔥 ${streak} nights`);
 return [`Between the Threads 🕷️ ${date.getDate()} ${MONTHS[date.getMonth()]}`,
  `Rank ${result.rank} · ${result.points.toLocaleString('en-US')} · ${formatTime(result.elapsed)}`,
  strip(result),facts.join(' · '),url].filter(Boolean).join('\n');
}
