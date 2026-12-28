import * as T from './vendor/three.module.js';
import {Body,V,copy,turn,times,inverse,between,rotated,cross,lean,frame,clamp,mix,ease,X,Y,Z} from './anatomy.js?v=20';
// The band plays the whole song instead of a short loop. A timeline of notes,
// strokes, glances and breaths is written once, the same for every visitor,
// and each frame asks it what every limb is doing at that moment of the song.
// Nothing here is a transcription or motion capture: tempo and the singers'
// sections follow the record, the rest is arranged to look played.
export const TEMPO=110,BEAT=60/TEMPO,BAR=4*BEAT,BARS=105,SONG=BARS*BAR;
const TAU=Math.PI*2;
export const hash=(n,s=0)=>{let h=Math.imul((n|0)+1013,0x9E3779B1)^Math.imul((s|0)+77,0x85ebca6b);h^=h>>>15;h=Math.imul(h,0x2c1b3c6d);h^=h>>>12;h=Math.imul(h,0x297a2d39);h^=h>>>15;return (h>>>0)/4294967296;};
// Slow wandering in [-1,1] that never repeats within the song.
const drift=(t,seed)=>{const i=Math.floor(t),f=t-i;return mix(hash(i,seed),hash(i+1,seed),f*f*f*(f*(f*6-15)+10))*2-1;};
// Weight drops quickly into each beat and rises slowly out of it, never twice as deep.
const bob=(beat,seed)=>{const k=Math.round(beat),p=beat-k;return (.55+.75*hash(k,seed)+(k%2?0:.2))*(p<0?ease(1+p/.34):ease(1-p/.5));};
// Side to side once a bar, each swing a little different.
const swing=(beat,seed)=>Math.sin(TAU*beat/8+.7*drift(beat/7,seed))*(.72+.28*drift(beat/5,seed+1));
// A gaze as [to the side, up] and back; nobody looks further round than over his shoulder.
const angles=d=>[clamp(Math.atan2(d.x,d.z),-1.5,1.5),Math.asin(clamp(d.y,-1,1))],aim=([a,u])=>V(Math.sin(a)*Math.cos(u),Math.sin(u),Math.cos(a)*Math.cos(u));
// Like ease, with no kick at either end.
const settle=x=>{x=clamp(x);return x*x*x*(x*(x*6-15)+10);};
const between0=(t,a,b,fade=.6)=>ease((t-a)/fade)*(1-ease((t-b)/fade));

// How hard the band plays, by section of the song.
const ENERGY=[[0,.3],[17,.4],[28,.46],[60,.55],[80,.6],[113,.66],[117,.95],[149,.92],[153,.6],[168,.66],[184,.8],[188,1],[217,1],[223,.45],[SONG,.3]];
export function energy(t){let i=1;while(i<ENERGY.length-1&&ENERGY[i][0]<t)i++;const [a,x]=ENERGY[i-1],[b,y]=ENERGY[i];return mix(x,y,ease((t-a)/(b-a)));}
// Sections each man sings, as in the first version of this stage.
export const VOCALS={Bassist:[28,79],Guitarist:[80,219]};

// Events in order of time; the end of the song leads back to its start.
class Track{
 constructor(events){this.events=events.sort((a,b)=>a.t-b.t);}
 // Index of the last event at or before t.
 #last(t){const e=this.events;let lo=0,hi=e.length;while(lo<hi){const m=(lo+hi)>>1;if(e[m].t<=t)lo=m+1;else hi=m;}return lo-1;}
 around(t){const e=this.events,n=e.length,i=this.#last(t),a=e[(i+n)%n],b=e[(i+1)%n],before=e[(i-1+2*n)%n];
  return {a,b,before,since:i<0?t-a.t+SONG:t-a.t,until:i+1>=n?b.t+SONG-t:b.t-t,index:(i+n)%n};}
}
const at=(bar,beat,seed)=>bar*BAR+beat*BEAT+(hash(bar*16+Math.round(beat*4),seed)-.5)*.018;
// Off-beats sit late, as brushed grooves do.
const late=beat=>beat%1===.5?beat+.07:beat;

export function writeSong(){
 const pluck=[],fret=[],stop=[],chord=[],pick=[],right=[],left=[],kick=[],heel=[];
 // Root of each bar: string and semitones above the open string.
 const ROOTS=[[0,4],[0,2],[1,2],[1,2]],WALK=[[0,4],[0,2],[1,2],[1,4]];
 let finger=2;
 for(let bar=0;bar<BARS;bar++){
  const e=energy(bar*BAR+.5),[string,base]=ROOTS[bar%4],last=bar%8===7,r=k=>hash(bar,k);
  // Bass: the root on the one, a push before the three, and a turn into the next bar.
  const line=[[0,0,0],[1.5,0,0],...(e>.5||r(1)>.4?[[2.5,1,2]]:[]),[3,WALK[bar%4][0]-string,0],...(r(2)>.55?[[3.5,1,2]]:[])];
  if(bar>1||r(3)>.5)stop.push({t:at(bar,0,3)-.31,base,string});
  for(const [beat,ds,up] of line){const t=at(bar,late(beat),4);pluck.push({t,string:string+ds,finger,hard:beat===0?1:.6+.3*hash(pluck.length,5)});fret.push({t:t-.07,string:string+ds,finger:up?5:beat===3&&bar%4===3?4:2});finger=5-finger;}
  // Guitar: one shape a bar, picked note by note until the choruses strum it.
  chord.push({t:at(bar,0,6)-.17,shape:[0,1,2,3][bar%4]});
  for(let i=0;i<8;i++)pick.push({t:at(bar,late(i/2),7),string:[0,3,2,4,3,4,2,3][(i+(bar%2)*3)%8],hard:i%4?.6:1});
  // Drums: hats and backbeat; the ride and a crash open the big sections, fills close them.
  const big=e>.8,fill=last&&r(9)>.2,crash=bar%8===0&&(big||e>.6),end=fill?2:4;
  const filled=bar>0&&hash(bar-1,9)>.2;
  for(let i=0;i<end*2;i++){const beat=i/2;if(i===0&&crash)right.push({t:at(bar,0,10),on:filled?'ride':'crash',hard:1}); // out of a fill the right hand is already over there
   else if(!big||i%2===0||r(20+i)>.35)right.push({t:at(bar,late(beat),10),on:big?'ride':'hat',hard:i%2?.38:.62});}
  for(const beat of [1,3])if(beat<end)left.push({t:at(bar,beat,11),on:'snare',hard:big?1:.78});
  for(const [beat,k] of [[1.75,30],[2.25,31],[3.75,32]])if(beat<end&&r(k)>.5)left.push({t:at(bar,beat,11),on:'snare',hard:.18});
  if(fill){const order=r(8)>.5?['snare','snare','tom','tom','floor','floor','floor','floor']:['snare','tom','snare','tom','floor','snare','floor','floor'];
   for(let i=0;i<8;i++)(i%2?left:right).push({t:at(bar,2+i/4,12),on:order[i],hard:.55+.06*i});}
  for(const beat of [0,...(r(40)>.45?[1.5]:[]),2,...(big?[2.5]:[]),...(r(41)>.7?[3.5]:[])])kick.push({t:at(bar,late(beat),13),hard:beat===0?1:.75});
  for(let i=0;i<4;i++)heel.push({t:at(bar,i,14),hard:1});
 }
 const song={pluck,fret,stop,chord,pick,right,left,kick,heel};
 // Where each man looks, and for how long. Hands and bandmates get glances, the room gets the rest.
 const LOOKS={Bassist:['room','neck','room','Guitarist','room','hand','Drummer','room','left','right'],Guitarist:['room','neck','room','Bassist','floor','room','neck','Drummer','left','right'],Drummer:['kit','room','hat','Bassist','kit','Guitarist','floor','room','kit','snare']};
 const VOICE={Bassist:1,Guitarist:2};
 for(const [who,list] of Object.entries(LOOKS)){
  const seed=60+list.length+who.length,looks=[],blinks=[],syllables=[];let t=0,i=0;
  while(t<SONG-1.2){const on=list[Math.floor(hash(i,seed)*list.length)],glance=!['room','kit','floor'].includes(on);looks.push({t,on,x:hash(i,seed+1)*2-1,y:hash(i,seed+2)*2-1,tilt:hash(i,seed+3)*2-1});t+=glance?.9+1.5*hash(i,seed+4):1.6+4.2*hash(i,seed+4);i++;}
  // Blinks come unevenly, sometimes in pairs, and often hide a change of gaze.
  for(let k=0,b=.8;b<SONG-.6;k++){blinks.push({t:b,slow:hash(k,seed+5)>.86?2.2:1});b+=hash(k,seed+6)>.88?.34:1.7+4.6*hash(k,seed+7);}
  for(const l of looks)if(hash(Math.round(l.t*10),seed+8)>.45&&!blinks.some(b=>Math.abs(b.t-l.t)<.5))blinks.push({t:l.t,slow:1});
  // Two-bar phrases: syllables on uneven eighths and sixteenths, then a breath.
  if(VOICE[who]){const [from,to]=VOCALS[who];
   for(let p=Math.ceil(from/(2*BAR));(p+1)*2*BAR<=to+1;p++){const sung=5.4+1.5*hash(p,seed+9);let b=.15+.4*hash(p,seed+10),n=0;
    while(b<sung){const long=hash(p*40+n,seed+11),d=long>.8?1:long>.35?.5:.27;syllables.push({t:p*2*BAR+b*BEAT,d:d*BEAT*(b+d>=sung-.3?1.7:.92),open:.35+.65*hash(p*40+n,seed+12),vowel:hash(p*40+n,seed+13)});b+=d+(hash(p*40+n,seed+14)>.85?.4:0);n++;}
    syllables.push({t:p*2*BAR-.32,d:.3,open:.42,vowel:.5,breath:true});}}
  song[who]={looks:new Track(looks),blinks:new Track(blinks),syllables:syllables.sort((a,b)=>a.t-b.t)};
 }
 // A hand that cannot get there in time leaves out the softer stroke, as a drummer would.
 const reach=(a,b)=>Math.hypot(...KIT.hit[a.on].map((x,i)=>x-KIT.hit[b.on][i]))/(b.t-a.t);
 for(const hand of [right,left]){hand.sort((a,b)=>a.t-b.t);for(let i=hand.length-2;i>=0;i--)if(reach(hand[i],hand[i+1])>4.2)hand.splice(hand[i].hard<=hand[i+1].hard?i:i+1,1);}
 for(const k of ['pluck','fret','stop','chord','pick','right','left','kick','heel'])song[k]=new Track(song[k]);
 return song;
}

// ------------------------------------------------------------------ the stage
// Where each man stands, in the house. Everything below is relative to that spot:
// x to his left, y up from the boards, z towards the room.
export const PLACES={Bassist:[-2.95,.42,-6.5],Guitarist:[2.25,.42,-5.98],Drummer:[.22,.42,-8.6]};
// Upright bass: y along the strings from the end pin, z towards the strings.
export const BASS={foot:[.52,0,.97],lean:.165,turn:-.5,nut:3.3,bridge:1.2,board:1.62,play:2.0,stringZ:y=>.145+(3.3-y)*.155,boardZ:y=>.125+(3.3-y)*.127,stringX:(i,y)=>(i-1.5)*mix(.023,.058,(3.3-y)/2.1)};
// Guitar: y along the neck from the middle of the body, z towards the strings; the low string is at -x.
export const GUITAR={at:[-.06,2.36,.475],neck:-1.14,tilt:-.13,turn:-.24,nut:1.16,bridge:-.17,pick:.16,stringZ:.13,boardZ:.112,stringX:(i,y)=>(i-2.5)*mix(.0205,.0145,(y+.17)/1.33)};
const fretAt=(length,n)=>length*(1-2**(-n/12));
// Drums and cymbals: where the sticks land, and how the head is tipped.
export const KIT={
 snare:{at:[.10,1.52,1.15],r:.38,tip:.06},hat:{at:[.84,1.88,1.38],r:.37,tip:0},tom:{at:[-.16,1.84,1.65],r:.36,tip:.34},floor:{at:[-.92,1.42,1.06],r:.43,tip:.05},
 crash:{at:[1.18,2.63,1.42],r:.64,tip:.2},ride:{at:[-1.62,2.63,1.42],r:.64,tip:.2},kick:{at:[-.22,.63,1.81],r:.63},stool:1.02,
 hit:{snare:[.07,1.52,1.11],hat:[.62,1.905,1.15],tom:[-.14,1.80,1.54],floor:[-.80,1.42,1.02],crash:[.86,2.58,.98],ride:[-1.24,2.58,1.06]}};
export const STICK={ahead:.6,behind:.27};
// Microphones, in the house: the stand's clip and the grille by the singer's mouth.
export const MICS={Bassist:{clip:[-2.6,3.78,-5.45],grille:[-2.84,3.67,-5.83]},Guitarist:{clip:[2.6,3.78,-4.95],grille:[2.33,3.83,-5.32]}};
const local=(who,p)=>{const o=PLACES[who];return V(p[0]-o[0],p[1]-o[1],p[2]-o[2]);};
const SHAPES=[
 {base:4,at:{2:[0,4],3:[3,4.9],4:[1,6],5:[2,6]}},{base:2,at:{2:[0,2],3:[3,2.9],4:[1,4],5:[2,4]}},
 {base:2,at:{2:[1,2],3:[4,2.9],4:[2,4],5:[3,4]}},{base:4,at:{2:[2,4],3:[1,5],4:[1,6.1],5:[4,6]}}];

export class Performance{
 constructor(rigs){
  this.song=writeSong();this.bodies={};for(const who of Object.keys(PLACES))if(rigs[who])this.bodies[who]=new Body(rigs[who]);
  const g=()=>({position:new T.Vector3(),quaternion:new T.Quaternion()});
  // Poses of the things they hold, for the meshes to follow.
  this.bass=g();this.guitar=g();this.sticks={L:g(),R:g()};this.cymbals={hat:g(),crash:g(),ride:g()};this.pedal=0;this.pickPoint=new T.Vector3();
  this.hold={Bassist:{},Guitarist:{},Drummer:{}};this.touch={};this.guest={Bassist:0,Guitarist:0,Drummer:0};
 }
 // `t` is the song's clock and may jump; nothing here remembers the last frame except the glance at a visitor.
 update(time,{visitor=null,dt=0}={}){
  const t=((time%SONG)+SONG)%SONG,e=energy(t),beat=t/BEAT;
  for(const [who,play] of [['Bassist',this.#mark],['Guitarist',this.#tom],['Drummer',this.#travis]])if(this.bodies[who]){play.call(this,this.bodies[who],t,beat,e);this.#head(who,t,beat,e,visitor,dt);}
 }
 // 0..1 of the voice, plus the shape of the vowel.
 voice(who,t){
  const list=this.song[who].syllables;let open=0,round=0,singing=0;if(!VOCALS[who])return {open,round,wide:0,singing};
  singing=between0(t,VOCALS[who][0]-1.2,VOCALS[who][1]+.4,1.2);
  let lo=0,hi=list.length;while(lo<hi){const m=(lo+hi)>>1;if(list[m].t<t-1.6)lo=m+1;else hi=m;}
  let wide=0;for(let i=lo;i<list.length&&list[i].t<t+.12;i++){const s=list[i],u=t-s.t,k=ease((u+.07)/.11)*(1-ease((u-s.d+.05)/.12))*s.open;if(k>open){open=k;round=k*ease((s.vowel-.55)/.3);wide=k*ease((.45-s.vowel)/.3);}}
  return {open,round,wide,singing};
 }
 #point(who,on,x,y){
  const b=this.bodies[who],from=b.carried('head',b.eye);let p;
  if(on==='room')p=V(x*3.6,3.0+y*.9,11);
  else if(on==='left')p=V(9,3.3+y,6+x);else if(on==='right')p=V(-9,3.3+y,6+x);
  else if(on==='floor')p=V(x*1.2,.2,3.2);
  else if(on==='kit')p=V(x*.5,1.5,1.3);
  else if(on==='snare'||on==='hat')p=V(...KIT[on].at);
  else if(on==='neck')p=who==='Bassist'?this.toBass(V(0,2.95,.15)):this.toGuitar(V(0,.95,.1));
  else if(on==='hand')p=this.toBass(V(0,BASS.play,.3));
  else if(on==='mic'){p=local(who,MICS[who].grille);p.z+=2.2;p.y+=.12;}
  else{const o=PLACES[on],me=PLACES[who];p=V(o[0]-me[0],(on==='Drummer'?2.75:3.65),o[2]-me[2]);}
  return p.sub(from).normalize();
 }
 // Gaze is blended as angles to the side and up, so a turn takes the short way past the front.
 #head(who,t,beat,e,visitor,dt){
  const b=this.bodies[who],{a,before,since,until}=this.song[who].looks.around(t),v=this.voice(who,t);
  const now=angles(this.#point(who,a.on,a.x,a.y)),was=angles(this.#point(who,before.on,before.x,before.y)),blend=(p,q,k)=>[mix(p[0],q[0],k),mix(p[1],q[1],k)];
  // Eyes jump first and the head follows, longer for a wider turn; small darts keep a held gaze alive.
  const wide=Math.hypot(now[0]-was[0],now[1]-was[1]);let eyes=blend(was,now,ease(since/.13)),head=blend(was,now,settle((since-.05)/Math.min(.34+.42*wide+.15*hash(Math.round(a.t*7),1),since+until-.06)));
  const dart=Math.floor(t*1.7);eyes[0]+=(hash(dart,81+who.length)-.5)*.035;eyes[1]+=(hash(dart,82+who.length)-.5)*.02;
  // A singer keeps his face to the microphone and only his eyes wander far.
  let mic=0;if(VOCALS[who]){mic=v.singing*.82;head=blend(head,angles(this.#point(who,'mic',0,0)),mic);eyes=blend(eyes,head,mic*.45);}
  // Whoever climbs up close gets looked at.
  const face=b.carried('head',b.eye);let k=0;
  if(visitor){const o=PLACES[who],d=V(visitor.x-o[0],visitor.y-o[1],visitor.z-o[2]).sub(face),far=d.length();d.normalize();const front=ease((d.z+.15)/.4);k=(1-ease((far-1.5)/1.3))*front*(1-.75*v.singing)*(.5+.5*ease((drift(t*.31,90+who.length)+.35)/.4));this.guest[who]+=(k-this.guest[who])*(1-Math.exp(-dt*5));const at=angles(d);eyes=blend(eyes,at,clamp(this.guest[who]*1.5));head=blend(head,at,this.guest[who]*.75);}else this.guest[who]*=Math.exp(-dt*5);
  const nodBeat=beat-.11/BEAT*.6,nod=(bob(nodBeat,31+who.length)-.45)*(who==='Drummer'?.05+.10*e:.025+.075*e)*(1-.6*mic),was2=before.tilt,roll=mix(was2,a.tilt,ease((since-.1)/.8))*(who==='Guitarist'?.10:.07)+drift(t*.4,33+who.length)*.03;
  b.look(aim(eyes),aim(head),{roll:roll+(who==='Guitarist'?v.singing*.09*drift(t*.23,35):0),nod:nod-(v.singing*v.open*.05),follow:.82});
  const bl=this.song[who].blinks.around(t),u=bl.since/bl.a.slow,blink=ease(u/.07)*(1-ease((u-.09)/.13));
  // Long notes close a singer's eyes halfway.
  const feel=v.singing*ease((drift(t*.45,40+who.length)-.05)/.5)*.55*ease(v.open*2+.2);
  b.face({blink:Math.max(blink,feel),open:v.open*(who==='Guitarist'?1:.82)+(who==='Drummer'?.10*ease(drift(t*.5,44))*e:.03),round:v.round,wide:Math.max(v.wide,who==='Guitarist'?v.open*.35:0),brow:clamp(v.singing*(.10+.45*v.open)+.3*ease(drift(t*.3,46+who.length)))});
 }
 toBass(p){return p.applyQuaternion(this.bass.quaternion).add(this.bass.position);}
 toGuitar(p){return p.applyQuaternion(this.guitar.quaternion).add(this.guitar.position);}
 // Puts several fingertips on their marks: the hand goes to the average, each finger closes the rest.
 // `give` lets the hand fall in line with the forearm instead of breaking the wrist.
 #grip(who,b,s,fore,palm,marks,pole,{shape,shrug=0,offset=null,give=0}){
  let hand;const place=()=>{hand=times(frame(fore,palm),b.arms[s].hand);const goal=V();let n=0;
   for(const [i,m] of Object.entries(marks))if(m.lead){goal.add(copy(m.at).sub(rotated(hand,b.tip(s,+i,shape[i]))));n++;}
   goal.multiplyScalar(1/n);if(offset)goal.add(offset);b.arm(s,goal,fore,palm,pole,shrug);};
  place();if(give){fore=copy(fore).normalize().multiplyScalar(1-give).addScaledVector(b.forearm(s),give).normalize();place();}
  const w=b.pos('wrist'+s),back=inverse(hand),held=this.hold[who][s]||={};
  for(const [i,m] of Object.entries(marks)){const c=held[i]=b.press(s,+i,rotated(back,copy(m.at).sub(w)),shape[i]);b.finger(s,+i,c);}
  return w;
 }

 // ------------------------------------------------------- Mark, upright bass
 #mark(b,t,beat,e){
  const song=this.song,v=this.voice('Bassist',t),side=swing(beat,1)*(.018+.03*e)+drift(t*.12,2)*.035,dip=bob(beat+.05,3)*(.006+.018*e);
  b.torso(V(-.035+side,-.03-dip,-.02+drift(t*.1,4)*.03),[.03,.13+drift(t*.14,5)*.05+side*.5,side*.8],
   [.05+.05*v.singing+.025*e*bob(beat-.05,3)+.02*drift(t*.2,6),.14+.06*drift(t*.17,7)-side*.6,-side*1.3+.02*drift(t*.19,8)],Math.sin(t*TAU*.27)*.02);
  // The bass leans on him and rocks with him, turning a little on its pin.
  this.bass.position.set(...BASS.foot);this.bass.quaternion.copy(times(turn(Z,-side*.32+.012*drift(t*.21,9)),turn(X,-BASS.lean+dip*.35+.012*drift(t*.16,10)),turn(Y,BASS.turn+.05*drift(t*.13,11)+side*.35)));
  const bx=rotated(this.bass.quaternion,X),by=rotated(this.bass.quaternion,Y),bz=rotated(this.bass.quaternion,Z);
  // Left hand: the thumb behind the neck, one finger to a semitone, sliding between positions.
  const st=song.stop.around(t),slide=settle(st.since/.30),semis=mix(st.before.base,st.a.base,slide),fr=song.fret.around(t),L=BASS.nut-BASS.bridge;
  const shake=.0075*Math.sin(TAU*5.1*t)*ease((fr.since-.3)/.25)*ease(fr.until/.16),yAt=n=>BASS.nut-fretAt(L,n)+.02+shake,marks={};
  const travel=Math.sin(Math.PI*clamp(st.since/.30))*(st.before.base===st.a.base&&st.before.string===st.a.string?0:1);
  for(const [i,up] of [[2,0],[3,.75],[4,1.3],[5,2]]){const y=yAt(semis+up),down=mix(+(fr.before.finger>=i),+(fr.a.finger>=i),ease(fr.since/.08)),lift=(1-down)*(.045+.02*hash(fr.index,i))+travel*.02,str=mix(fr.before.string,fr.a.string,ease(fr.since/.09));
   marks[i]={at:this.toBass(V(BASS.stringX(clamp(str,0,3),y)+lift*.4,y,mix(BASS.boardZ(y)+.012,BASS.stringZ(y)+.01,1-down)+lift)),lead:i<5};}
  marks[1]={at:this.toBass(V(.035,yAt(semis+.9)-.02,BASS.boardZ(3)-.215))};
  const foreL=copy(bz).multiplyScalar(.80).addScaledVector(by,.42).addScaledVector(bx,.10),palmL=copy(bx).multiplyScalar(-.94).addScaledVector(bz,-.05).addScaledVector(by,.22);
  this.#grip('Bassist',b,'L',foreL,palmL,marks,V(.95,-.42+.10*drift(t*.2,12),-.35),{shape:{1:[.1,.2,0],2:[.75,1.0,0],3:[.78,1.0,0],4:[.78,1.0,0],5:[.72,.9,0]},shrug:.03});
  // Right hand: two fingers take turns pulling the string sideways off the end of the board.
  const pl=song.pluck.around(t),m2={},far=pl.until>.22?1:0;
  const walk=(k,i)=>{const mine=pl.a.finger===i,next=pl.b.finger===i,u=pl.since,go=mine?ease(u/.055)*(1-ease((u-.07)/.2)):0,set=next?1-ease((pl.until-.05)/.12):0,str=mix(pl.a.string,pl.b.string,ease(1-pl.until/.18)),y=BASS.play+(i===3?-.03:.03);
   return this.toBass(V(BASS.stringX(str,y)-go*.10*(.6+.4*pl.a.hard)+(1-set)*(1-go)*.018,y-go*.03,BASS.stringZ(y)+.012+(1-set)*.028*(mine?ease((u-.05)/.12):1)-go*.012));};
  m2[2]={at:walk(0,2),lead:true};m2[3]={at:walk(1,3),lead:true};
  const heavy=bob(beat-.06,14)*.012*e,arc=Math.exp(-pl.since*9)*pl.a.hard*.02;
  const foreR=copy(by).multiplyScalar(-.80).addScaledVector(bx,.60).addScaledVector(bz,-.10-arc),palmR=copy(bz).multiplyScalar(-.80).addScaledVector(bx,.55).addScaledVector(by,.18);
  m2[1]={at:this.toBass(V(-.075,BASS.play+.23,BASS.boardZ(2.2)-.01))};m2[4]={at:walk(0,2).add(V(-.03,-.005,.05))};m2[5]={at:walk(0,2).add(V(-.05,.02,.10))};
  this.#grip('Bassist',b,'R',foreR,palmR,m2,V(-.95,.05,-.35),{shape:{1:[0,.2,0],2:[.35,.5,0],3:[.38,.5,0],4:[.5,.6,0],5:[.55,.7,0]},shrug:-.02,offset:copy(bx).multiplyScalar(-arc*.8).addScaledVector(bz,heavy)});
  this.touch.Bassist={left:[2,3,4,5].map(i=>[i,copy(marks[i].at)]),right:[2,3].map(i=>[i,copy(m2[i].at)])};
  // The weight sits on one leg; the other keeps time from the knee.
  const free=1-ease((side+.03)/.06),tap=bob(beat+.04,15)*(.10+.16*e);
  b.leg('L',V(.33,.161,-.10),.42,tap*free*.7,V(.34,0,1));b.leg('R',V(-.31,.161,.06),-.26,tap*(1-free)*.8,V(-.16,0,1));
 }

 // ------------------------------------------------------------- Tom, guitar
 #tom(b,t,beat,e){
  const song=this.song,v=this.voice('Guitarist',t),big=ease((e-.72)/.16),side=swing(beat+2,21)*(.022+.04*e)+drift(t*.11,22)*.05,dip=bob(beat+.05,23)*(.008+.024*e),back=ease((drift(t*.09,24)-.2)/.4)*(1-v.singing);
  b.torso(V(side,-.035-dip-.02*big,.03+.05*v.singing-.06*back),[.04+.04*big-.04*back,-.10+drift(t*.13,25)*.08-side*.4,side*.75],
   [.05+.10*v.singing-.13*back+.05*e*bob(beat-.05,23),-.02+.09*drift(t*.16,26)+side*.7,-side*1.4+.03*drift(t*.21,27)],Math.sin(t*TAU*.29)*.02);
  // The guitar hangs from his shoulder: it goes where the ribs go, a moment later.
  const lag=.09,sideL=swing(beat+2-lag/BEAT,21)*(.022+.04*e),chest=b.turnOf('spine04'),hang=between(new T.Quaternion(),chest,.72);
  this.guitar.position.copy(b.carried('spine04',V(...GUITAR.at))).add(V(sideL*.2,.012*Math.sin(TAU*beat/2),0));
  this.guitar.quaternion.copy(times(hang,turn(Y,GUITAR.turn+.05*drift(t*.15,28)),turn(X,GUITAR.tilt),turn(Z,GUITAR.neck+.05*drift(t*.12,29)+.05*back-sideL*.35)));
  const gx=rotated(this.guitar.quaternion,X),gy=rotated(this.guitar.quaternion,Y),gz=rotated(this.guitar.quaternion,Z),L=GUITAR.nut-GUITAR.bridge;
  // Fretting hand: lifts, slides and lands together, a little before the bar.
  const ch=song.chord.around(t),go=ease(ch.since/.2),A=SHAPES[ch.before.shape],B=SHAPES[ch.a.shape],same=ch.before.shape===ch.a.shape,hop=same?0:Math.sin(Math.PI*clamp(ch.since/.2)),marks={};
  for(const i of [2,3,4,5]){const [s0,f0]=A.at[i],[s1,f1]=B.at[i],own=ease((ch.since-.012*(i-2)-.02*hash(ch.index,i))/.19),y=GUITAR.nut-fretAt(L,mix(f0,f1,own)-.35),mute=i===3?.018:0,release=.010*Math.max(0,Math.sin(TAU*(beat/2+.1*i)))*(1-big)*(i>3?1:0);
   marks[i]={at:this.toGuitar(V(GUITAR.stringX(mix(s0,s1,own),y),y,GUITAR.boardZ+.012+mute+hop*.045+release)),lead:i!==3};}
  const y0=GUITAR.nut-fretAt(L,mix(A.base,B.base,go)+.6);marks[1]={at:this.toGuitar(V(-.005,y0,-.035))};
  const foreL=copy(gx).multiplyScalar(-.78).addScaledVector(gz,.50).addScaledVector(gy,-.12),palmL=copy(gz).multiplyScalar(-.86).addScaledVector(gx,-.50).addScaledVector(gy,-.05);
  this.#grip('Guitarist',b,'L',foreL,palmL,marks,V(.42,-.95,.05+.08*drift(t*.18,30)),{shape:{1:[.1,.15,0],2:[.75,1.15,0],3:[.8,1.05,0],4:[.85,1.05,0],5:[.85,.95,0]},give:.22});
  // Picking hand: small strokes across one string, or the whole forearm once the song opens up.
  const pk=song.pick.around(t),toNext=ease(1-pk.until/(.62*(pk.since+pk.until))),str=mix(pk.a.string,pk.b.string,toNext),dir=pk.index%2?-1:1,swipe=dir*(ease((pk.since+.03)/.06)-.5)*2*(1-toNext)-dir*toNext,small=GUITAR.stringX(str,GUITAR.pick)+swipe*.012;
  const pulse=TAU*(beat+.02*Math.sin(TAU*beat)),wide=.055+.05*hash(Math.round(beat),16)+.02*(Math.round(beat)%2),strum=Math.sin(pulse)*wide,across=mix(small,strum,big),clear=mix(.006,.022*(1-Math.cos(pulse))*.5,big);
  const px=this.toGuitar(V(across,GUITAR.pick+.02*drift(t*.3,17)-across*.18,GUITAR.stringZ+.012+clear)),roll=across*2.2*big;
  const foreR=copy(gy).multiplyScalar(.80).addScaledVector(gx,.50+roll*.8).addScaledVector(gz,.10),palmR=copy(gz).multiplyScalar(-.93).addScaledVector(gx,-.25+roll).addScaledVector(gy,.2);
  const shape={1:[.25,.25,0],2:[.75,1.05,0],3:[.8,1.05,0],4:[.72,.95,0],5:[.62,.85,0]},hand=times(frame(foreR,palmR),b.arms.R.hand),pinch=b.tip('R',2,shape[2]),wrist=copy(px).addScaledVector(gz,.035).sub(rotated(hand,pinch));
  b.arm('R',wrist,foreR,palmR,V(-1,-.05,-.42));for(const i of [2,3,4,5])b.finger('R',i,shape[i].map((c,k)=>k<2?c+.05*drift(t*.8,50+i):c));
  b.finger('R',1,b.press('R',1,b.tip('R',2,b.arms.R.curls[2]).addScaledVector(b.arms.R.palm,.028).addScaledVector(b.arms.R.fore,-.012),[.3,.2,0]));
  this.pickPoint.copy(px);this.touch.Guitarist={left:[2,3,4,5].map(i=>[i,copy(marks[i].at)]),right:[[2,copy(px)]]};
  // One foot forward; he shifts between them and gives at the knees on the beat.
  const lead=ease((side+.04)/.08),tap=bob(beat+.04,18)*(.08+.2*e);
  b.leg('L',V(.34,.168,.22),.30,tap*(1-lead),V(.22,0,1));b.leg('R',V(-.34,.168,-.12),-.40,tap*lead*.9,V(-.26,0,1));
 }

 // ------------------------------------------------------------ Travis, drums
 // One stroke to the next: rebound, travel, and a fall that arrives at speed.
 #stick(b,s,t){
  const {a,b:next,since,until}=this.song[s==='L'?'left':'right'].around(t),span=since+until,u=clamp(since/span),sign=s==='L'?1:-1;
  const P=V(...KIT.hit[a.on]),N=V(...KIT.hit[next.on]),spread=(ev,p)=>{p.x+=(hash(Math.round(ev.t*20),s==='L'?51:52)-.5)*.07;p.z+=(hash(Math.round(ev.t*20),53)-.5)*.06;return p;};
  spread(a,P);spread(next,N);
  // Long gaps hold the stick low and lift it just before the stroke.
  const wait=Math.max(0,span-1.1),w=span>1.1?clamp((since-wait)/1.1):u,rise=Math.min(.60,.13+.56*next.hard*Math.min(1,span/.45)),bounce=.10*a.hard*Math.exp(-since*7)*ease(since/.05);
  const up=w<=0?.05:w<.62?mix(.05,1,ease(w/.62)):1-((w-.62)/.38)**2.1,height=Math.max(0,(up*rise+bounce)*(1-Math.exp(-since*34))*(until<.004?0:1)),travel=ease((w-.06)/.72);
  const point=P.lerp(N,travel);if(a.on!==next.on)height&&point.add(V(0,.10*Math.sin(Math.PI*travel),0));
  const reach=clamp(point.y-1.5,0,1.2),anchor=V(sign*.42,0,-.15),yaw=Math.atan2(point.x-anchor.x,point.z-anchor.z),pitch=mix(-.22,.30,clamp(reach/1.1)),p=Math.min(pitch+height*1.3,.95);
  const dir=(q)=>V(Math.sin(yaw)*Math.cos(q),Math.sin(q),Math.cos(yaw)*Math.cos(q)),flat=dir(pitch),d=dir(p),grip=copy(point).addScaledVector(flat,-STICK.ahead).add(V(0,height*.34,-height*.06));
  return {grip,d,yaw,p,height,hit:a,next,since,until,on:a.on,point,travel};
 }
 #travis(b,t,beat,e){
  const R=this.#stick(b,'R',t),L=this.#stick(b,'L',t),pull=(k,o)=>(k.on===o?1-k.travel:0)+(k.next.on===o?k.travel:0);
  // He turns and leans into whatever he is about to hit, and the shoulders drop with the backbeat.
  const right=pull(R,'ride')+pull(R,'floor')*.8+pull(L,'floor')*.6,left=pull(R,'crash'),low=pull(R,'floor')+pull(L,'floor'),blow=ev=>ev.hard*(ev.on==='snare'?1:.4),snap=Math.max(Math.exp(-L.since*6)*blow(L.hit),ease(1-L.until/.16)*blow(L.next)),dip=bob(beat+.03,61)*(.012+.03*e);
  b.torso(V(drift(t*.13,62)*.02-.03*right+.02*left,KIT.stool+.30-b.bones.get('root').at.y-dip*.35,-.07),[-.10,.05*left-.10*right,-.02*right],
   [.13+.04*e+.07*low+.05*snap+dip*.9+.02*drift(t*.2,63)-.05*left,.03+.16*left-.24*right+.05*drift(t*.16,64),-.05*right+.03*left+.035*snap+.03*swing(beat,65)],Math.sin(t*TAU*.42)*.02);
  for(const [s,k] of [['R',R],['L',L]]){
   const sign=s==='L'?1:-1,shape={1:[.3,.25,0],2:[.78,1.12,0],3:[.95,1.25,0],4:[1.02,1.3,0],5:[1.02,1.3,0]},loose=clamp(k.height*.9),out=.30*sign;
   // The forearm comes from outside; the stick crosses the palm and points inwards.
   const fore=V(Math.sin(k.yaw+out)*Math.cos(k.p*.7),Math.sin(k.p*.7),Math.cos(k.yaw+out)*Math.cos(k.p*.7)),across=cross(Y,fore).normalize(),palm=copy(Y).multiplyScalar(-1).addScaledVector(across,-sign*.42),hand=times(frame(fore,palm),b.arms[s].hand);
   for(const i of [2,3,4,5])shape[i]=[shape[i][0]-loose*.10*i*.4,shape[i][1]-loose*.12*i*.5,0];
   const pinch=b.tip(s,2,shape[2],2).addScaledVector(b.arms[s].palm,.03),wrist=copy(k.grip).sub(rotated(hand,pinch));
   const elbow=V(sign*.95,-.70,-.30+.2*k.height);b.arm(s,wrist,fore,palm,elbow);
   {const easy=copy(fore).multiplyScalar(.5).addScaledVector(b.forearm(s),.5).normalize(),turned=times(frame(easy,palm),b.arms[s].hand);b.arm(s,copy(k.grip).sub(rotated(turned,pinch)),easy,palm,elbow);}
   for(const i of [2,3,4,5])b.finger(s,i,shape[i]);
   b.finger(s,1,b.press(s,1,copy(pinch).addScaledVector(b.arms[s].palm,.02).addScaledVector(b.arms[s].fore,.01),[.3,.3,0]));
   // The stick goes from the pinch towards its mark, whatever the wrist had to do.
   const held=rotated(b.turnOf('wrist'+s),pinch).add(b.pos('wrist'+s)),st=this.sticks[s];st.position.copy(held);st.quaternion.setFromUnitVectors(Y,k.d);
   this.touch[s]={tip:copy(held).addScaledVector(k.d,STICK.ahead),mark:copy(k.point),since:k.since,until:k.until,on:k.on};
  }
  // Feet: the right one works the bass drum from the ankle, the left keeps the hats breathing.
  const kick=this.song.kick.around(t),press=Math.max(Math.exp(-kick.since*11)*ease(1-kick.since/.35),1-ease(kick.until/.11)),hat=this.song.heel.around(t),chick=bob(beat+.02,66);
  this.pedal=press*kick.a.hard;b.leg('R',V(-.27,.215,1.02),-.10,.30-.27*press,V(-.38,.25,1));b.leg('L',V(.74,.215,.96),.16,.10+.16*chick*(.5+.5*e),V(.45,.25,1));
  // Struck metal swings and settles.
  const ring=(name,track,s)=>{let i=track.around(t).index,since=99,hard=0;for(let n=0;n<14;n++){const ev=track.events[(i-n+track.events.length)%track.events.length];if(ev.on===name){since=t-ev.t;if(since<0)since+=SONG;hard=ev.hard;break;}}
   const w=Math.exp(-since*1.7)*hard,k=this.cymbals[name];k.quaternion.copy(times(turn(X,-KIT[name].tip+w*s*.16*Math.sin(since*15)),turn(Z,w*s*.10*Math.sin(since*12.3))));k.position.set(...KIT[name].at);};
  ring('crash',this.song.right,1);ring('ride',this.song.right,.35);ring('hat',this.song.right,.12);this.cymbals.hat.position.y+=.012*chick;
 }
}
