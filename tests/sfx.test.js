import test from 'node:test';
import assert from 'node:assert/strict';
import {Sfx,BANK,SURFACES,synth,collectNote,composePhrase} from '../dist/sfx.js';

// Repeatable noise, so a failing take can be reproduced.
const seeded=(s=7)=>()=>{s=s*16807%2147483647;return s/2147483647;};
const LOOPS=['pad','pink','brown','purr'];
const CUES=[s=>s.jump(),s=>s.land(1),s=>s.silkShoot(),s=>s.silkZip(true),s=>s.silkZip(false),s=>s.silkAttach(),s=>s.collect(1),s=>s.collect(12),s=>s.comboLost(),s=>s.thread(1),s=>s.thread(2),s=>s.thread(3),s=>s.catNotice(),s=>s.catGrowl(),s=>s.catPounce(),s=>s.caught(),s=>s.escaped(),s=>s.crow(),s=>s.reunion(),s=>s.record(),s=>s.ui(),...SURFACES.map(surface=>s=>s.step({surface,speed:1,pan:.3}))];

// Just enough WebAudio to count what is alive. advance() moves the clock and fires onended.
function fakeContext(){
 const ctx={currentTime:0,sampleRate:8000,state:'suspended',destination:{},sources:[],links:0,starts:0,
  async resume(){this.state='running';},async suspend(){this.state='suspended';},
  advance(seconds){this.currentTime+=seconds;for(const s of [...this.sources])if(s.end<=this.currentTime){this.sources.splice(this.sources.indexOf(s),1);s.onended?.();}}};
 const param=()=>{const p={value:0};for(const m of ['setValueAtTime','linearRampToValueAtTime','exponentialRampToValueAtTime','setTargetAtTime','cancelScheduledValues'])p[m]=(v,t)=>{assert.ok(Number.isFinite(v)&&(t===undefined||Number.isFinite(t)),m);if(m.startsWith('exp'))assert.ok(v>0);};return p;};
 const node=()=>{let out=0;const n={connect(to){out++;ctx.links++;return to;},disconnect(){ctx.links-=out;out=0;},end:Infinity,start(){ctx.starts++;ctx.sources.push(n);},stop(t){n.end=t;}};for(const k of ['gain','frequency','Q','pan','playbackRate','threshold','knee','ratio','attack','release'])n[k]=param();return n;};
 for(const k of ['Gain','BiquadFilter','StereoPanner','DynamicsCompressor','WaveShaper','Convolver','BufferSource','Oscillator'])ctx['create'+k]=node;
 ctx.createBuffer=(channels,length,rate)=>{const data=Array.from({length:channels},()=>new Float32Array(length));return {duration:length/rate,getChannelData:i=>data[i]};};
 return ctx;
}
const awake=t=>{const context=fakeContext(),sfx=new Sfx({context,random:seeded()});assert.equal(sfx.unlock(),true);for(let i=0;i<BANK.length;i++)t.mock.timers.tick(20);return {context,sfx};};

test('without WebAudio every call is a silent no-op',()=>{
 const s=new Sfx();assert.equal(s.unlock(),false);
 for(const cue of CUES)cue(s);
 s.setMuted(true);s.setPaused(true);s.setPaused(false);s.setMusicPlaying(true);s.update(.016,{fire:1,danger:1});s.update(.016);
});
test('every take is finite, normalised and starts and ends in silence or loops without a seam',()=>{
 for(const name of BANK){
  const {data}=synth(name,seeded());let peak=0;
  for(const x of data){assert.ok(Number.isFinite(x),name);peak=Math.max(peak,Math.abs(x));}
  assert.ok(Math.abs(peak-1)<1e-6,`${name} peak ${peak}`);
  if(LOOPS.includes(name)){let widest=0;for(let i=1;i<data.length;i++)widest=Math.max(widest,Math.abs(data[i]-data[i-1]));assert.ok(Math.abs(data[0]-data.at(-1))<=widest,`${name} seam`);}
  else{assert.ok(Math.abs(data[0])<.01,name+' start');assert.ok(Math.abs(data.at(-1))<.01,name+' end');}
 }
});
test('pitched takes report the pitch they really have',()=>{
 for(const name of ['harpLow','harpMid','harpHigh','tine','pad']){
  const {data,hz,sr}=synth(name,seeded());
  const energy=f=>{let re=0,im=0;const n=Math.min(data.length,sr);for(let i=0;i<n;i++){const w=2*Math.PI*f*i/sr;re+=data[i]*Math.cos(w);im+=data[i]*Math.sin(w);}return re*re+im*im;};
  assert.ok(energy(hz)>8*energy(hz*1.02)&&energy(hz)>8*energy(hz/1.02),name);
 }
});
test('pickups climb a pentatonic scale and stay in a comfortable range at any combo',()=>{
 for(let i=1;i<=10;i++)assert.ok(collectNote(i)>collectNote(i-1));
 for(let i=0;i<200;i++){const n=collectNote(i);assert.ok(n>=71&&n<=95);assert.ok([0,2,4,7,9].includes((n-71)%12));}
});
test('the original score stays sparse, ordered and in its own mode',()=>{
 const mode=new Set([8,9,10,11,1,3,4,7]); // G# minor with its raised seventh and flat second
 for(let n=0;n<12;n++){
  const {notes,seconds}=composePhrase(n,seeded(n+3));let last=0;
  for(const {at,midi,part} of notes){assert.ok(at>=last&&at<seconds);last=at;assert.ok(mode.has(midi%12),`${part} ${midi}`);}
  const box=notes.filter(x=>x.part==='box').length;assert.ok(box>=6&&box/seconds<1.2,`${box} notes in ${seconds}s`);
 }
});
test('nothing sounds before the first gesture, while muted or while paused',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});
 const context=fakeContext(),s=new Sfx({context});for(const cue of CUES)cue(s);s.update(.016,{fire:1});assert.equal(context.starts,0);
 s.unlock();assert.equal(context.state,'running');s.ui();assert.ok(context.starts>0);
 for(const quiet of ['setPaused','setMuted']){
  const before=context.starts;s[quiet](true);for(const cue of CUES)cue(s);s.update(.016,{fire:1});assert.equal(context.starts,before);
  t.mock.timers.tick(200);assert.equal(context.state,'suspended');s[quiet](false);assert.equal(context.state,'running');
 }
 // A quick pause and resume must not leave a suspend waiting to fire.
 s.setPaused(true);s.setPaused(false);t.mock.timers.tick(1000);assert.equal(context.state,'running');
});
test('voices are capped, rewards get through a crowd, and every finished node is disconnected',t=>{
 t.mock.timers.enable({apis:['setTimeout']});
 const {context,sfx}=awake(t),idle=context.links;
 for(const cue of CUES){cue(sfx);context.advance(.06);}
 context.advance(30);assert.equal(sfx.voices,0);assert.equal(context.links,idle);
 for(let i=0;i<40;i++)sfx.land(1);const crowd=sfx.voices;assert.ok(crowd<=46);sfx.collect(3);assert.ok(sfx.voices>crowd);
 for(let i=0;i<40;i++)sfx.thread(3);assert.ok(sfx.voices<=72);
 context.advance(30);assert.equal(sfx.voices,0);assert.equal(context.links,idle);
});
test('patter is thinned when called every frame, and the zip whirr never stacks',t=>{
 t.mock.timers.enable({apis:['setTimeout']});
 const {context,sfx}=awake(t);
 for(let i=0;i<60;i++){sfx.step({surface:'nonsense',speed:.7});context.advance(1/60);}
 assert.ok(context.starts>=10&&context.starts<=20,`${context.starts} steps in a second`);
 const before=context.starts;sfx.silkZip(true);sfx.silkZip(true);assert.equal(context.starts,before+3);
 sfx.silkZip(false);sfx.silkZip(false);context.advance(2);assert.equal(sfx.voices,0);
});
test('the score fills the silence only while the song is not playing',t=>{
 t.mock.timers.enable({apis:['setTimeout']});
 const {context,sfx}=awake(t),run=seconds=>{const from=context.starts;for(let i=0;i<seconds*20;i++){sfx.update(.05,{});context.advance(.05);}return context.starts-from;};
 sfx.setMusicPlaying(true);run(1);const quiet=run(20);sfx.setMusicPlaying(false);
 assert.equal(run(2),0,'waits out a short buffering gap');const scored=run(20);
 assert.ok(quiet<=3&&scored>20,`${quiet} vs ${scored}`);
 sfx.setMusicPlaying(true);run(1);assert.ok(run(20)<=3);
});
test('danger speeds up the heartbeat',t=>{
 t.mock.timers.enable({apis:['setTimeout']});
 const beats=danger=>{const {context,sfx}=awake(t);sfx.setMusicPlaying(true);sfx.update(.05,{});const from=context.starts;for(let i=0;i<200;i++){sfx.update(.05,{danger});context.advance(.05);}return context.starts-from;};
 assert.ok(beats(0)<=2);assert.ok(beats(1)>1.8*beats(.2));
});
