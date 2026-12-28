// Every sound of the mansion, computed at run time: nothing is downloaded or sampled from a recording.
// Three layers, top to bottom: a bank of short mono takes made with plain arithmetic (testable in Node),
// a composer for the sparse original score, and Sfx, which only schedules, filters and mixes them.
// Everything tonal is in G# minor / B major so rewards stay consonant with the soundtrack.

const TAU=Math.PI*2;
const clamp=x=>x>0?Math.min(1,x):0;
const midiHz=m=>440*2**((m-69)/12);

/* ---------- synthesis helpers: each one adds into `out` at `at` seconds ---------- */

// Damped sine modes: the cheapest convincing model of a small thing being struck. [Hz, T60 s, level]
function strike(out,sr,at,modes,gain=1){
 const start=Math.floor(at*sr);
 for(const [f,t60,level] of modes){
  if(f>sr*.45)continue;
  const r=Math.exp(-6.9/(t60*sr)),w=TAU*f/sr,k=2*r*Math.cos(w),end=Math.min(out.length,start+Math.ceil(t60*1.15*sr));
  let y1=0,y2=-Math.sin(w)/r*level*gain;
  for(let i=start;i<end;i++){const y=k*y1-r*r*y2;out[i]+=y1;y2=y1;y1=y;}
 }
}
// Zero-delay state variable filter; stays stable while the cutoff moves every sample.
function filter(sr,mode='band'){
 let a=0,b=0,cutoff=-1,g=0,k=1,h=1;
 return (x,f,q=.7)=>{
  if(f!==cutoff){cutoff=f;g=Math.tan(Math.PI*Math.min(f,sr*.45)/sr);k=1/q;h=1/(1+g*(g+k));}
  const v3=x-b,v1=h*(a+g*v3),v2=b+g*v1;
  a=2*v1-a;b=2*v2-b;
  return mode==='band'?v1*k:mode==='low'?v2:x-k*v1-v2;
 };
}
// Filtered noise puff with linear attack `a` and 60 dB decay `d`; f may glide to f1.
function puff(out,sr,rand,at,{a=.001,d=.02,f=2000,f1=f,q=.8,mode='band',gain=1}){
 const start=Math.floor(at*sr),n=Math.floor((a+d)*sr),run=filter(sr,mode);let cut=f;
 for(let i=0;i<n&&start+i<out.length;i++){
  const t=i/sr,env=t<a?t/a:Math.exp(-6.9*(t-a)/d);
  if(i%16===0)cut=f*(f1/f)**(i/n);
  out[start+i]+=run(rand()*2-1,cut,q)*env*gain;
 }
}
// Gliding sine with a fast attack: a water bubble, a cricket, a squeak.
function blip(out,sr,at,{f,f1=f,a=.0015,d=.05,gain=1}){
 const start=Math.floor(at*sr),n=Math.floor((a+d)*sr);let phase=0;
 for(let i=0;i<n&&start+i<out.length;i++){
  const t=i/sr;phase+=TAU*f*(f1/f)**(i/n)/sr;
  out[start+i]+=Math.sin(phase)*(t<a?t/a:Math.exp(-6.9*(t-a)/d))*gain;
 }
}
// Throat model for the cat and the crow: glottal pulses plus breath through moving formants.
// Curves receive progress 0..1. `rough` is the depth of a fast irregular flutter at `flutter` Hz,
// `bright` tilts the source towards its upper harmonics so small speakers can carry it.
function throat(out,sr,rand,at,{dur,pitch,env,formants,breath=.15,rough=0,flutter=60,jitter=.01,bright=0,gain=1}){
 const start=Math.floor(at*sr),n=Math.floor(dur*sr),bank=formants.map(()=>filter(sr)),tuned=[];
 let phase=0,shake=0,wobble=0,last=0,held=0;
 for(let i=0;i<n&&start+i<out.length;i++){
  const u=i/n;if(i%32===0)for(let j=0;j<bank.length;j++)tuned[j]=typeof formants[j][0]==='function'?formants[j][0](u):formants[j][0];
  wobble+=(rand()*2-1-wobble)*.004;
  phase+=pitch(u)*(1+wobble*jitter*40)/sr;shake+=flutter*(1+wobble*4)/sr;
  const p=phase%1,flow=p<.46?Math.sin(Math.PI*p/.92)**2:p<.6?Math.cos(Math.PI*(p-.46)/.28):0,edge=(flow-last)*sr/900,push=edge-bright*held;last=flow;held=edge;
  const source=(push+(rand()*2-1)*breath)*(1-rough*(.5+.5*Math.sin(TAU*shake)));
  let y=0;
  for(let j=0;j<bank.length;j++)y+=bank[j](source,tuned[j],formants[j][1])*formants[j][2];
  out[start+i]+=y*env(u)*gain;
 }
}
// Remove the DC offset, normalise, and pin both ends to exactly zero so playback cannot click.
function finish(out,sr,{fadeIn=.0004,fadeOut=.006}={}){
 let low=0,peak=1e-9;const k=1-Math.exp(-TAU*18/sr);
 for(let i=0;i<out.length;i++){low+=(out[i]-low)*k;out[i]-=low;}
 const a=Math.max(1,Math.floor(fadeIn*sr)),b=Math.max(1,Math.floor(fadeOut*sr)),n=out.length;
 for(let i=0;i<a;i++)out[i]*=i/a;
 for(let i=0;i<b;i++)out[n-1-i]*=i/b;
 for(let i=0;i<n;i++)peak=Math.max(peak,Math.abs(out[i]));
 for(let i=0;i<n;i++)out[i]/=peak;
 return out;
}
const take=(seconds,sr)=>new Float32Array(Math.ceil(seconds*sr));
const pick=(rand,a,b)=>a+(b-a)*rand();

/* ---------- the bank ---------- */

// Three or four legs landing within 60 ms. Eight legs never land in one hit, so neither does a step.
function patter(sr,rand,leg,legs=3,seconds=.1){
 const out=take(seconds,sr);
 for(let i=0;i<legs;i++)leg(out,i/legs*.052+rand()*.011,(i?pick(rand,.3,.75):1),pick(rand,.82,1.22));
 return finish(out,sr);
}
const STEPS={
 wood:(sr,r)=>patter(sr,r,(o,at,g,p)=>{strike(o,sr,at,[[390*p,.024,.5],[1120*p,.014,.55],[2350*p,.009,.4],[3900*p,.005,.2]],g);puff(o,sr,r,at,{d:.005,f:2600*p,gain:g*.5});}),
 stone:(sr,r)=>patter(sr,r,(o,at,g,p)=>{strike(o,sr,at,[[980*p,.009,.25],[2700*p,.013,.45],[4400*p,.009,.45],[6600*p,.006,.25]],g);puff(o,sr,r,at,{d:.004,f:4200*p,gain:g*.45});}),
 cloth:(sr,r)=>patter(sr,r,(o,at,g,p)=>{puff(o,sr,r,at,{a:.004,d:.034,f:620*p,q:.6,gain:g});strike(o,sr,at,[[210*p,.03,.12]],g);},3,.12),
 leaf:(sr,r)=>patter(sr,r,(o,at,g,p)=>{for(let k=0;k<4;k++)puff(o,sr,r,at+r()*.03,{d:pick(r,.006,.02),f:pick(r,2000,5200)*p,q:1.4,gain:g*pick(r,.3,1)});},3,.14),
 water:(sr,r)=>patter(sr,r,(o,at,g,p)=>{blip(o,sr,at,{f:620*p,f1:1250*p,d:.04,gain:g*.7});puff(o,sr,r,at,{a:.003,d:.04,f:1500*p,q:.6,gain:g*.5});},2,.13)
};
// Karplus-Strong string. The loop length is an integer, so the true pitch is returned with the take.
// It starts from the shape of a string pulled aside by a fingertip, not from noise: noise makes the
// fundamental a lottery, and some visits would get a buzzy harp that sounds an octave off.
function pluck(sr,rand,midi,seconds,t60){
 const n=Math.round(sr/midiHz(midi)-.5),hz=sr/(n+.5),out=take(seconds,sr),line=new Float32Array(n),keep=10**(-3/(hz*t60));
 for(let h=1;h<Math.min(28,n/2);h++){const amp=Math.sin(Math.PI*h*.23)/h,phase=(rand()-.5)*.8;for(let i=0;i<n;i++)line[i]+=amp*Math.sin(TAU*h*i/n+phase);}
 for(let i=0;i<n;i++)line[i]+=(rand()*2-1)*.09;
 let last=0;
 for(let i=0,j=0;i<out.length;i++){const x=line[j];out[i]=x;line[j]=keep*(.5*x+.5*last);last=x;j=j+1===n?0:j+1;}
 return Object.assign(finish(out,sr,{fadeIn:.0012,fadeOut:.12}),{hz});
}
// A loop whose partials all complete whole cycles, so it repeats without a seam. Reads as bowed strings.
function bowed(sr,rand){
 const seconds=3,out=take(seconds,sr),base=Math.round(midiHz(56)*seconds)/seconds;
 for(let h=1;h<=9;h++)for(let k=-2;k<=2;k++){
  const w=TAU*(Math.round(base*h*seconds)+k*(h>3?2:1))/seconds/sr,level=(h%2?1:.7)/h**1.25*Math.exp(-k*k/2.4),c=2*Math.cos(w),phase=rand()*TAU;
  let y1=Math.sin(phase)*level,y2=Math.sin(phase-w)*level;
  for(let i=0;i<out.length;i++){out[i]+=y1;const y=c*y1-y2;y2=y1;y1=y;}
 }
 return Object.assign(level(out),{hz:base});
}
function level(out){let peak=1e-9;for(const x of out)peak=Math.max(peak,Math.abs(x));for(let i=0;i<out.length;i++)out[i]/=peak;return out;}
// Coloured noise run twice over the same input: the second pass starts where it ends, so the loop is seamless.
function noise(sr,rand,colour){
 const out=take(4,sr),white=out.map(()=>rand()*2-1);let a=0,b=0,c=0;
 for(let pass=0;pass<2;pass++)for(let i=0;i<out.length;i++){
  const w=white[i];
  if(colour==='brown'){a+=(w-a)*.018;b+=(a-b)*.5;out[i]=b;}
  else{a=.99765*a+w*.099;b=.963*b+w*.2965;c=.57*c+w*1.0527;out[i]=a+b+c+w*.1848;}
 }
 let mean=0;for(const x of out)mean+=x/out.length;for(let i=0;i<out.length;i++)out[i]-=mean;
 return level(out);
}
// Stick-slip: wood fibres catching and letting go, each slip ringing the same plank.
function creak(sr,rand){
 const dur=pick(rand,.7,1.15),out=take(dur+.15,sr),p=pick(rand,.75,1.25);
 for(let t=.02;t<dur;){const u=t/dur;strike(out,sr,t,[[290*p,.07,.8],[530*p,.05,.6],[870*p,.035,.45],[1530*p,.02,.2]],Math.sin(Math.PI*u)**1.5*pick(rand,.5,1));t+=pick(rand,.8,1.25)/(14+46*Math.sin(Math.PI*u**.7));}
 return finish(out,sr,{fadeOut:.05});
}
function crackle(sr,rand){
 const out=take(.07,sr),pops=1+Math.floor(rand()*2.6),p=pick(rand,.6,1.5);
 for(let i=0;i<pops;i++){const at=i?pick(rand,.004,.04):0,g=i?pick(rand,.2,.6):1;strike(out,sr,at,[[720*p,.018,.5],[1900*p,.008,.6],[4300*p,.004,.35]],g);puff(out,sr,rand,at,{d:pick(rand,.003,.012),f:3000*p,q:.6,gain:g});}
 return finish(out,sr);
}
function drip(sr,rand){
 const out=take(.26,sr),f=pick(rand,620,1150);
 puff(out,sr,rand,0,{d:.008,f:3800,gain:.12});blip(out,sr,.006,{f,f1:f*pick(rand,1.7,2.3),d:.1,gain:1});
 if(rand()<.6)blip(out,sr,pick(rand,.07,.11),{f:f*1.6,f1:f*2.9,d:.07,gain:.35});
 return finish(out,sr);
}
function cricket(sr,rand){
 const out=take(.17,sr),pulses=3+Math.floor(rand()*2);
 for(let k=0;k<pulses;k++)for(let i=0,n=Math.floor(.019*sr),s=Math.floor(k*.036*sr);i<n;i++)out[s+i]+=Math.sin(TAU*4350*i/sr)*Math.sin(Math.PI*i/n)**2*(.6+.4*k/pulses);
 return finish(out,sr);
}
// One breath in, one breath out; silent between them, which is also where the loop closes.
function purr(sr,rand){
 const out=take(4.2,sr);
 for(const [from,dur,rate,g] of [[.08,1.5,27,.75],[1.85,2.05,23.5,1]]){
  for(let t=0;t<dur;t+=pick(rand,.93,1.07)/rate)strike(out,sr,from+t,[[92,.055,1],[188,.045,.8],[345,.03,.6],[640,.016,.3]],Math.sin(Math.PI*t/dur)**.6*g*pick(rand,.75,1));
  puff(out,sr,rand,from,{a:dur*.5,d:dur*.8,f:420,q:.6,gain:.05*g});
 }
 return finish(out,sr,{fadeOut:.04});
}
const hill=(rise,fall)=>u=>Math.min(1,u/rise,(1-u)/fall)**1.4;
const RECIPES={
 harpLow:{sr:32000,make:(sr,r)=>pluck(sr,r,48,3.4,5.5)},
 harpMid:{sr:44100,make:(sr,r)=>pluck(sr,r,64,2.8,4.2)},
 harpHigh:{sr:44100,make:(sr,r)=>pluck(sr,r,79,1.8,3)},
 // Clamped steel comb: the 6.27 ratio is what makes it read as a music box and not as an organ.
 tine:{sr:44100,make:(sr,r)=>{const out=take(1.7,sr),f=midiHz(80);strike(out,sr,.0008,[[f,1.65,1],[f*2.003,.8,.16],[f*3.01,.35,.07],[f*6.27,.13,.16],[f*1.003,1.1,.25]]);puff(out,sr,r,0,{d:.005,f:4200,gain:.12});return Object.assign(finish(out,sr,{fadeOut:.1}),{hz:f});}},
 pad:{sr:16000,make:bowed},
 pink:{sr:32000,make:(sr,r)=>noise(sr,r,'pink')},
 brown:{sr:22050,make:(sr,r)=>noise(sr,r,'brown')},
 creak:{sr:22050,takes:3,make:creak},
 crackle:{sr:32000,takes:6,make:crackle},
 drip:{sr:32000,takes:4,make:drip},
 cricket:{sr:32000,takes:2,make:cricket},
 purr:{sr:16000,make:purr},
 thud:{sr:22050,make:(sr,r)=>{const out=take(.3,sr);blip(out,sr,0,{f:150,f1:72,a:.003,d:.19});strike(out,sr,.002,[[265,.06,.35],[430,.035,.18]]);puff(out,sr,r,0,{a:.002,d:.05,f:380,q:.6,gain:.5});return finish(out,sr);}},
 heart:{sr:16000,make:(sr,r)=>{const out=take(.3,sr);blip(out,sr,0,{f:88,f1:46,a:.01,d:.24});strike(out,sr,.004,[[128,.1,.4],[205,.07,.5],[410,.045,.4],[640,.03,.16]]);puff(out,sr,r,0,{a:.006,d:.05,f:240,q:.6,gain:.15});return finish(out,sr);}},
 // Cat: "mrrp?" (curious, rising, rolled), a chest growl, and the hiss that comes with the leap.
 chirp:{sr:32000,takes:2,make:(sr,r)=>{const out=take(.36,sr),p=pick(r,.94,1.06);throat(out,sr,r,0,{dur:.34,pitch:u=>(330+250*u**1.6)*p,env:u=>hill(.12,.3)(u)*(u<.62?.45+.55*Math.sin(TAU*u*.34*27)**2:1),formants:[[u=>620+520*u,4,1],[u=>1500+500*u,6,.7],[2900,7,.3]],breath:.12});return finish(out,sr,{fadeOut:.03});}},
 growl:{sr:22050,make:(sr,r)=>{const out=take(1.7,sr);throat(out,sr,r,0,{dur:1.65,pitch:u=>64+22*Math.sin(Math.PI*u)+9*Math.sin(TAU*u*2.3),env:hill(.22,.4),formants:[[210,2,.8],[u=>420+190*Math.sin(Math.PI*u),4,1],[u=>980+260*u,5,.5],[2300,5,.2]],breath:.1,rough:.55,flutter:29,jitter:.05,bright:.93});return finish(out,sr,{fadeOut:.08});}},
 hiss:{sr:32000,make:(sr,r)=>{const out=take(.75,sr);puff(out,sr,r,0,{a:.025,d:.62,f:4200,f1:2600,q:.9,gain:1});puff(out,sr,r,.01,{a:.02,d:.4,f:7200,q:1.2,gain:.5});throat(out,sr,r,.02,{dur:.42,pitch:u=>640-260*u,env:hill(.1,.6),formants:[[u=>1150-350*u,4,1],[2100,5,.8],[3300,6,.4]],breath:.5,rough:.5,flutter:46,jitter:.03,gain:.3});return finish(out,sr,{fadeOut:.05});}},
 caw:{sr:32000,takes:2,make:(sr,r)=>{const out=take(.42,sr),p=pick(r,.94,1.06);throat(out,sr,r,0,{dur:.4,pitch:u=>(455+60*Math.sin(Math.PI*Math.min(1,u*1.6))-130*u)*p,env:hill(.07,.5),formants:[[u=>1000+250*Math.sin(Math.PI*u),5,1],[1750*p,7,1],[2900,7,.6]],breath:.3,rough:.75,flutter:74,jitter:.04,bright:.9});return finish(out,sr,{fadeOut:.05});}}
};
for(const [name,make] of Object.entries(STEPS))RECIPES[name]={sr:44100,takes:5,make};
export const SURFACES=Object.keys(STEPS),BANK=Object.keys(RECIPES);
export function synth(name,rand=Math.random){const {sr,make}=RECIPES[name];const data=make(sr,rand);return {sr,data,hz:data.hz||0};}

/* ---------- notes ---------- */

// Major pentatonic on B, one step per pickup. Past the 11th it cycles its top five so it keeps climbing in waves.
const PENTA=[0,2,4,7,9];
export function collectNote(index){const i=index<=10?Math.max(0,index):6+(index-6)%5;return 71+12*Math.floor(i/5)+PENTA[i%5];}

// The score: a slow waltz in G# minor for music box, bowed strings and a sub pulse.
// Chords lean on the flat second and the raised seventh; each phrase grows one small motif over them.
const CHORDS={i:[32,56,59,63],iv:[37,56,61,64],VI:[40,56,59,64],bII:[33,57,61,64],V:[39,55,58,63]};
const PHRASES=[['i','i','iv','i','VI','bII','V','i'],['i','iv','bII','i','VI','iv','V','V'],['i','bII','i','VI','iv','bII','V','i']];
const RHYTHMS=[[0,1.5],[0,1,2],[.5,2],[0,2,2.5],[0,1.5,2]],SHAPES=[[0,2,1],[2,1,0],[1,0,2],[0,1,3]];
const BEAT=.92;
export function composePhrase(number=0,rand=Math.random){
 const chords=PHRASES[number%PHRASES.length],rhythm=RHYTHMS[Math.floor(rand()*RHYTHMS.length)],shape=SHAPES[Math.floor(rand()*SHAPES.length)],low=Math.floor(rand()*3),notes=[];
 chords.forEach((name,bar)=>{
  const [root,...triad]=CHORDS[name],at=bar*3*BEAT,ladder=[...triad.map(m=>m+12),...triad.map(m=>m+24)];
  notes.push({part:'sub',at,midi:root,gain:1});if(bar%4===3)notes.push({part:'sub',at:at+2*BEAT,midi:root,gain:.5});
  if(bar%2===0||name!==chords[bar-1])for(const midi of triad)notes.push({part:'pad',at,midi,gain:1});
  // Bars 4 and 8 breathe: one high answer, or nothing at all.
  if(bar%4===3){if(rand()<.7)notes.push({part:'box',at:at+BEAT,midi:ladder[3+Math.floor(rand()*2)],gain:.55});return;}
  rhythm.forEach((beat,i)=>{if(i&&rand()<.18)return;notes.push({part:'box',at:at+beat*BEAT+rand()*.02,midi:ladder[Math.min(5,low+shape[i%3]+(bar>3?1:0))],gain:i?pick(rand,.5,.8):1});});
 });
 return {notes:notes.sort((a,b)=>a.at-b.at),seconds:chords.length*3*BEAT};
}

// [upward run, held chord, music-box tail] for the first, second and third thread.
const THREADS=[
 [[56,59,63,66,68,71,75],[44,56,63,71],[75,80]],
 [[52,56,59,64,66,68,71,76,78,80],[40,56,63,68,71],[78,83,87]],
 [[47,54,59,61,63,66,71,73,75,78,83,85,87],[35,54,59,66,71,75],[83,87,90,95]]
];

/* ---------- playback ---------- */

const LIMITS=[22,46,72];   // voices allowed by priority: patter and ambience give way first, rewards last
const BED_TAKES=['pink','brown','purr'];
const HARP=[['harpLow',56],['harpMid',72],['harpHigh',200]];

export class Sfx{
 constructor({context=null,random=Math.random}={}){
  this.given=context;this.random=random;this.ctx=null;this.failed=this.offline=this.muted=this.paused=this.music=false;this.voices=0;
  this.samples=new Map();this.lastStep=-1;this.side=1;this.zip=null;this.beds=null;this.score=null;this.sleep=null;this.wakeUntil=0;
 }
 // Call from any user gesture, as often as you like: iOS may suspend the context again after a phone call.
 unlock(){
  if(!this.ctx){
   const Context=globalThis.AudioContext||globalThis.webkitAudioContext;
   if(this.failed||!this.given&&!Context)return false;
   try{this.ctx=this.given||new Context();this.offline=typeof this.ctx.startRendering==='function';this.#graph();}
   catch{this.failed=true;this.ctx=null;return false;}
   this.#prime([...new Set([...BED_TAKES,...BANK])]);
  }
  this.#settle();return true;
 }
 setMuted(on){if(this.muted!==!!on){this.muted=!!on;this.#settle();}}
 setPaused(on){if(this.paused!==!!on){this.paused=!!on;this.#settle();}}
 setMusicPlaying(on){this.music=!!on;}

 #graph(){
  const c=this.ctx,gain=(value,to)=>{const g=c.createGain();g.gain.value=value;g.connect(to);return g;};
  // The shaper is a hard ceiling: whatever is stacked on top, the output never reaches full scale.
  const ceiling=c.createWaveShaper(),curve=new Float32Array(1025);
  for(let i=0;i<1025;i++){const x=i/512-1,s=Math.abs(x);curve[i]=Math.sign(x)*(s<.6?s:.6+.35*Math.tanh((s-.6)/.35));}
  ceiling.curve=curve;ceiling.connect(c.destination);
  this.out=gain(this.muted||this.paused?0:1,ceiling);
  const squeeze=c.createDynamicsCompressor();for(const [k,v] of Object.entries({threshold:-16,knee:10,ratio:5,attack:.004,release:.16}))squeeze[k].value=v;
  squeeze.connect(this.out);
  this.bus={fx:gain(.8,squeeze)};
  this.dip=gain(1,squeeze);               // ambience and score step back while a big cue speaks
  this.bus.amb=gain(1,this.dip);this.bus.score=gain(0,this.dip);
  const hall=c.createConvolver();hall.buffer=this.#hall();hall.connect(gain(.9,squeeze));this.bus.hall=hall;
 }
 // Large room with drapes: bright early on, dull later.
 #hall(){
  const c=this.ctx,sr=c.sampleRate,buffer=c.createBuffer(2,Math.ceil(1.9*sr),sr);
  for(let ch=0;ch<2;ch++){const data=buffer.getChannelData(ch),pre=Math.floor((.011+ch*.004)*sr);let low=0;
   for(let i=pre;i<data.length;i++){const u=(i-pre)/(data.length-pre);low+=(this.random()*2-1-low)*(.5*(1-u)**2+.06);data[i]=low*10**(-3.1*u)*(1-u)*Math.min(1,(i-pre)/(.004*sr));}}
  return buffer;
 }
 // Build one take per timer tick after the first gesture, so starting the game does not hitch.
 #prime(names){if(this.offline||!names.length)return;setTimeout(()=>{this.#sample(names[0]);this.#prime(names.slice(1));},12);}
 #sample(name){
  let takes=this.samples.get(name);
  if(!takes){
   takes=Array.from({length:RECIPES[name].takes||1},()=>{const {sr,data,hz}=synth(name,this.random),buffer=this.ctx.createBuffer(1,data.length,sr);buffer.getChannelData(0).set(data);return {buffer,hz};});
   this.samples.set(name,takes);
  }
  return takes[Math.floor(this.random()*takes.length)];
 }
 #settle(){
  const c=this.ctx;if(!c)return;
  const quiet=this.muted||this.paused;clearTimeout(this.sleep);
  this.out.gain.setTargetAtTime(quiet?0:1,c.currentTime,quiet?.03:.05);
  if(this.offline)return;
  // Suspending also stops the audio thread, which matters for a phone's battery.
  if(quiet)this.sleep=setTimeout(()=>c.suspend?.().catch(()=>{}),190);
  else if(c.state!=='running'){this.wakeUntil=Date.now()+1200;c.resume?.().catch(()=>{});}
 }
 // While a resume is pending a few sounds may queue; if the browser refuses it, nothing piles up.
 #ready(){return !!this.ctx&&!this.muted&&!this.paused&&(this.offline||this.ctx.state==='running'||Date.now()<this.wakeUntil);}

 // One source, optional filter sweep, envelope, pan, bus and reverb send; everything is freed when it ends.
 // length = natural length of the source. d = 60 dB decay after attack a and hold.
 #emit(src,length,{at=0,gain=1,a=.0005,hold=0,d=0,pan=0,send=0,bus='fx',prio=1,sweep=null}={}){
  if(this.voices>=LIMITS[prio]||gain<1e-4)return;
  const c=this.ctx,t=c.currentTime+.005+at,g=c.createGain(),nodes=[src,g],end=d?Math.min(length,a+hold+d):length;let head=src;
  if(sweep){const [type,f0,f1=f0,q=.7]=sweep,f=c.createBiquadFilter();f.type=type;f.Q.value=q;f.frequency.setValueAtTime(f0,t);if(f1!==f0)f.frequency.exponentialRampToValueAtTime(f1,t+end);head.connect(f);nodes.push(head=f);}
  g.gain.value=0;g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(gain,t+a);
  // A take shorter than its envelope is cut where the decay has got to; events must stay in time order.
  if(d&&end>a+hold){if(hold)g.gain.setValueAtTime(gain,t+a+hold);g.gain.exponentialRampToValueAtTime(gain*10**(-3*(end-a-hold)/d),t+end);}
  else g.gain.setValueAtTime(gain,t+Math.max(a,end-.006));
  g.gain.linearRampToValueAtTime(0,t+end+.004);
  head.connect(g);let tail=g;
  if(pan&&c.createStereoPanner){tail=c.createStereoPanner();tail.pan.value=Math.max(-1,Math.min(1,pan));g.connect(tail);nodes.push(tail);}
  tail.connect(this.bus[bus]);
  if(send){const wet=c.createGain();wet.gain.value=send;tail.connect(wet);wet.connect(this.bus.hall);nodes.push(wet);}
  this.voices++;src.onended=()=>{this.voices--;for(const node of nodes)node.disconnect();};
  src.start(t);src.stop(t+end+.02);
 }
 #play(name,{rate=1,loop=false,length,...options}={}){
  const {buffer}=this.#sample(name),src=this.ctx.createBufferSource();src.buffer=buffer;src.playbackRate.value=rate;src.loop=loop;
  this.#emit(src,loop?length:buffer.duration/rate,options);
 }
 #tone({f,f1=f,type='sine',...options}){
  const src=this.ctx.createOscillator(),t=this.ctx.currentTime+.005+(options.at||0),span=(options.a||0)+(options.hold||0)+options.d;
  src.type=type;src.frequency.setValueAtTime(f,t);if(f1!==f)src.frequency.exponentialRampToValueAtTime(f1,t+span);
  this.#emit(src,span,options);
 }
 #hiss(options){this.#play('pink',{loop:true,length:9,rate:.9+this.random()*.2,...options});}
 #harp(midi,options){const [name]=HARP.find(([,top])=>midi<=top);this.#play(name,{rate:midiHz(midi)/this.#sample(name).hz,send:.35,...options});}
 #tine(midi,options){this.#play('tine',{rate:midiHz(midi)/this.#sample('tine').hz,send:.3,...options});}
 #bow(notes,{gain=.1,a=.5,hold=.5,d=2,...options}={}){notes.forEach((midi,i)=>this.#play('pad',{loop:true,length:20,rate:midiHz(midi)/this.#sample('pad').hz*(1+(i-1)*.0012),gain,a,hold,d,pan:(i-(notes.length-1)/2)*.35,send:.4,sweep:['lowpass',900],...options}));}
 #duck(depth,seconds){const g=this.dip.gain,t=this.ctx.currentTime;g.cancelScheduledValues(t);g.setTargetAtTime(depth,t,.04);g.setTargetAtTime(1,t+seconds,.5);}

 /* ---------- one-shots ---------- */

 // Safe to call every frame: patter is thinned to 20/s and thins its own level as it gets denser.
 step({surface='wood',speed=.5,pan=0}={}){
  if(!this.#ready())return;
  const t=this.ctx.currentTime,gap=t-this.lastStep;if(this.lastStep>=0&&gap>=0&&gap<.05)return;
  this.lastStep=t;this.side=-this.side;
  const name=STEPS[surface]?surface:'wood',r=this.random,dense=gap<.12?Math.sqrt(gap/.12):1,trim={wood:.15,stone:.2,cloth:.11,leaf:.1,water:.11}[name];
  this.#play(name,{rate:pick(r,.88,1.16)*(.95+.12*clamp(speed)),gain:trim*(.45+.55*clamp(speed))*dense*pick(r,.6,1),pan:pan+this.side*pick(r,.08,.24),send:.05,prio:0});
 }
 jump(){
  if(!this.#ready())return;
  this.#hiss({gain:.42,a:.03,d:.2,sweep:['bandpass',600,2400,1.1],send:.08});
  this.#tone({f:190,f1:470,gain:.13,a:.006,d:.15});
  this.#play('wood',{gain:.18,rate:1.15});
 }
 land(force=.5){
  if(!this.#ready())return;const f=clamp(force);
  this.#play('thud',{gain:.06+.42*f,rate:1.25-.35*f,send:.06+.14*f});
  this.#play('wood',{gain:.1+.28*f,rate:.8,pan:-.15});this.#play('wood',{gain:.08+.24*f,rate:.92,pan:.18,at:.018});
  if(f>.45)this.#hiss({gain:.3*f,a:.004,d:.24,sweep:['bandpass',1500,380,.7],send:.1});
 }
 silkShoot(){
  if(!this.#ready())return;
  this.#hiss({gain:1.3,a:.004,d:.22,sweep:['bandpass',1100,5600,1.6],send:.16});
  this.#tone({f:620,f1:2300,gain:.07,a:.004,d:.17,send:.2});
  this.#tone({f:300,f1:120,gain:.12,a:.002,d:.06});
 }
 // A reel winding in: airy band and a fluttering string that both climb while the pull lasts.
 silkZip(on){
  if(!on){
   if(!this.zip)return;
   const {fade,sources,nodes}=this.zip,t=this.ctx.currentTime;this.zip=null;fade.gain.setTargetAtTime(0,t,.035);
   sources[0].onended=()=>{this.voices-=sources.length;for(const node of nodes)node.disconnect();};
   for(const s of sources)s.stop(t+.3);return;
  }
  if(this.zip||!this.#ready())return;
  const c=this.ctx,t=c.currentTime+.005,air=c.createBufferSource(),string=c.createOscillator(),flutter=c.createOscillator(),depth=c.createGain(),wing=c.createGain(),band=c.createBiquadFilter(),dull=c.createBiquadFilter(),airGain=c.createGain(),gain=c.createGain(),fade=c.createGain();
  const rise=(param,from,to)=>{param.setValueAtTime(from,t);param.exponentialRampToValueAtTime(to,t+1.5);};
  air.buffer=this.#sample('pink').buffer;air.loop=true;band.type='bandpass';band.Q.value=2.2;rise(band.frequency,620,2900);airGain.gain.value=1.5;
  string.type='sawtooth';rise(string.frequency,104,312);dull.type='lowpass';dull.Q.value=3;rise(dull.frequency,500,1700);
  rise(flutter.frequency,17,44);depth.gain.value=.055;wing.gain.value=.075;flutter.connect(depth).connect(wing.gain);
  gain.gain.value=0;gain.gain.setValueAtTime(0,t);gain.gain.linearRampToValueAtTime(.2,t+.09);gain.gain.linearRampToValueAtTime(.33,t+1.5);
  // A whirr that is never switched off would be unbearable, so it also dies by itself.
  gain.gain.setValueAtTime(.33,t+6);gain.gain.linearRampToValueAtTime(0,t+7);
  air.connect(band).connect(airGain).connect(gain);string.connect(dull).connect(wing).connect(gain);gain.connect(fade).connect(this.bus.fx);
  const wet=c.createGain();wet.gain.value=.12;fade.connect(wet).connect(this.bus.hall);
  const sources=[air,string,flutter];this.voices+=sources.length;for(const s of sources)s.start(t);
  this.zip={fade,sources,nodes:[air,string,flutter,depth,wing,band,dull,airGain,gain,fade,wet]};
 }
 silkAttach(){
  if(!this.#ready())return;
  this.#tone({f:1500,f1:420,gain:.18,a:.001,d:.05});this.#play('stone',{gain:.2});
  this.#harp(68,{gain:.24,d:.34,send:.25});this.#harp(56,{gain:.2,d:.4,at:.012});
 }
 // The reward: a wet pop, a glassy note, and its answer a third above. Combos add octaves, harp, then strings.
 collect(combo=1){
  if(!this.#ready())return;
  const n=Math.max(0,Math.round(combo)-1),note=collectNote(n),rich=Math.min(1,n/9),side=n%2?1:-1,r=this.random,soft=2**(-(note-71)/40);
  this.#tone({f:midiHz(note)*.5,f1:midiHz(note),gain:.14,a:.003,d:.075,prio:2});
  this.#tine(note,{gain:(.28+.05*rich)*soft,d:.85,pan:side*.08,send:.18+.25*rich,prio:2});
  this.#tine(collectNote(n+2),{gain:(.16+.05*rich)*soft,d:.6+.3*rich,at:.068,pan:-side*(.15+.3*rich),send:.25+.25*rich,prio:2});
  if(n>0)this.#harp(note-12,{gain:.13+.12*rich,d:1.1,prio:1});
  if(n>2)for(let k=0;k<2+Math.floor(rich*3);k++)this.#tine(Math.min(100,collectNote(n+k)+12),{gain:.07*soft,d:.4,at:.12+k*.052+r()*.008,pan:pick(r,-.7,.7),send:.5,prio:0});
  if(n>5)this.#bow([note-24,note-12],{gain:.05+.05*rich,a:.05,hold:.1,d:1,sweep:['lowpass',1500],prio:0});
 }
 comboLost(){
  if(!this.#ready())return;
  [[68,0],[63,.12],[59,.25]].forEach(([m,at],i)=>this.#harp(m,{gain:.24-.03*i,d:.5,at,sweep:['lowpass',1300,450],send:.3}));
  this.#hiss({gain:.07,a:.08,d:.4,sweep:['bandpass',900,300,.8]});
 }
 // Harp sweep that lands on a held chord. The three together travel from G# minor home to B major.
 thread(index=1){
  if(!this.#ready())return;
  const i=Math.max(1,Math.min(3,Math.round(index)||1)),[run,chord,box]=THREADS[i-1],gap=.085-.013*i,size=.55+.135*i;
  this.#duck(.45,1.6+i*.5);
  run.forEach((m,k)=>{const u=k/(run.length-1);this.#harp(m,{at:k*gap*(1+.35*u*u),gain:(.17+.13*u)*size,pan:(u-.5)*.9,d:2.4,send:.45,prio:2});});
  const land=run.length*gap*1.2+.05;
  chord.forEach((m,k)=>this.#harp(m,{at:land+k*.016,d:5,gain:.24*size,pan:(k/chord.length-.4)*.7,send:.5,prio:2}));
  box.forEach((m,k)=>this.#tine(m,{at:land+.05+k*.13,gain:.17*size,pan:k%2?.35:-.35,send:.6,prio:2}));
  this.#bow(chord.slice(1),{at:land*.35,gain:.085*size,a:land*.7,hold:.35*i,d:1.6+.5*i,sweep:['lowpass',700,1500]});
  const root=chord[0]>=44?chord[0]-12:chord[0]; // an octave down only while speakers can still carry it
  this.#tone({f:midiHz(root),gain:.13*size,at:land,a:.02,d:1.1+.4*i});
 }
 catNotice(){
  if(!this.#ready())return;
  this.#play('chirp',{gain:.21,send:.22,prio:2});
  this.#harp(44,{gain:.26,d:.6,at:.1,prio:2});this.#harp(45,{gain:.26,d:1.2,at:.27,prio:2});
 }
 catGrowl(){if(!this.#ready())return;this.#play('growl',{gain:.52,rate:pick(this.random,.93,1.05),send:.16,prio:2});}
 catPounce(){
  if(!this.#ready())return;this.#duck(.4,.9);
  this.#play('hiss',{gain:.42,send:.18,prio:2});
  this.#hiss({gain:.4,a:.09,d:.25,sweep:['bandpass',300,1500,.9],prio:2});
  this.#play('thud',{gain:.55,rate:.72,at:.2,send:.2,prio:2});
 }
 caught(){
  if(!this.#ready())return;this.#duck(.15,1.7);
  this.#play('thud',{gain:.48,rate:.6,send:.3,prio:2});
  this.#tone({f:110,f1:41,gain:.26,a:.004,d:1.3,prio:2});
  [44,50,57,62].forEach((m,k)=>this.#harp(m,{gain:.42,at:k*.03,d:1.7,sweep:['lowpass',3400,420],pan:(k-1.5)*.3,send:.5,prio:2}));
  this.#bow([50,56,57],{gain:.17,a:.03,hold:.15,d:1.5,sweep:['lowpass',2200,300]});
 }
 escaped(){
  if(!this.#ready())return;
  this.#hiss({gain:.13,a:.16,d:.6,sweep:['bandpass',1100,380,.7],send:.15});
  [[59,.05],[63,.16],[68,.27]].forEach(([m,at])=>this.#harp(m,{gain:.2,at,d:1.3,prio:2}));this.#tine(75,{gain:.12,at:.4,send:.5});
 }
 crow(){
  if(!this.#ready())return;const r=this.random,calls=2+(r()<.5?1:0),pan=pick(r,-.4,.4);
  for(let k=0;k<calls;k++)this.#play('caw',{gain:.4*(1-.14*k),at:k*pick(r,.43,.5),rate:1-.035*k,pan,send:.4,prio:2});
 }
 // Two music boxes start far apart, step towards each other and finish on the same note.
 reunion(){
  if(!this.#ready())return;this.#duck(.35,5);
  [71,73,75,78,80,83].forEach((m,k)=>{this.#tine(m,{at:.25+k*.36,gain:.15+.012*k,pan:-.75+.14*k,send:.45,prio:2});this.#tine([99,95,92,90,87,83][k],{at:.43+k*.36*(1-.02*k),gain:.08+.015*k,pan:.75-.14*k,send:.5,prio:2});});
  [[35,47,54,59],[40,47,56,59],[35,54,63,66]].forEach((chord,k)=>{const at=[0,1.35,2.6][k];chord.forEach((m,j)=>this.#harp(m,{at:at+j*.045,gain:.145,pan:(j-1.5)*.25,d:3,prio:2}));this.#bow(chord.slice(1),{at,gain:.085+.02*k,a:.6,hold:.8+.6*k,d:1.8+.6*k,sweep:['lowpass',750,1300]});});
  [71,75,78,83,87].forEach((m,k)=>this.#harp(m,{at:2.75+k*.07,gain:.14,pan:(k-2)*.3,send:.6,prio:2}));
 }
 record(){
  if(!this.#ready())return;
  [71,75,78,83,87].forEach((m,k)=>this.#tine(m,{at:k*.062,gain:.2,pan:(k-2)*.22,d:.9,send:.35,prio:2}));
  for(let k=0;k<6;k++)this.#tine(k%2?90:87,{at:.36+k*.055,gain:.11-.01*k,d:.4,pan:k%2?.4:-.4,send:.5});
  [47,59,66,71].forEach((m,k)=>this.#harp(m,{at:.31+k*.014,gain:.21,pan:(k-1.5)*.25,prio:2}));
 }
 ui(){if(!this.#ready())return;this.#play('wood',{gain:.12,rate:1.3});this.#tine(83,{gain:.09,d:.16,send:.08});}

 /* ---------- beds ---------- */

 // Call every frame in every phase after unlock(). Levels are 0..1 and are smoothed here.
 update(dt,{fire=0,garden=0,water=0,cat=0,danger=0,speed=0}={}){
  if(!this.#ready()){this.score=null;return;}
  // The long loops are the slowest takes, so the beds wait for the timers in #prime to have built them.
  if(!this.beds&&!this.offline&&!BED_TAKES.every(name=>this.samples.has(name)))return;
  const t=this.ctx.currentTime,b=this.beds??=this.#makeBeds(t);
  if(t>=b.next){b.next=t+.07;this.#mixBeds(t,clamp(fire),clamp(garden),clamp(cat),clamp(danger),clamp(speed));}
  this.#scatter(t,Math.min(.1,Math.max(0,dt||0)),clamp(fire),clamp(garden),clamp(water),clamp(danger));
  this.#playScore(t);
 }
 #makeBeds(t){
  const c=this.ctx,bed=(name,type,frequency,q,boost=0)=>{
   const src=c.createBufferSource(),f=c.createBiquadFilter(),g=c.createGain();
   src.buffer=this.#sample(name).buffer;src.loop=true;f.type=type;f.frequency.value=frequency;f.Q.value=q;f.gain.value=boost;g.gain.value=0;
   src.connect(f).connect(g).connect(this.bus.amb);src.start(t,this.random()*src.buffer.duration);return {gain:g.gain,tint:f.frequency};
  };
  return {next:0,sent:new Map(),flame:.5,beat:0,creak:t+pick(this.random,4,9),chirps:[-.7,.25,.8].map((pan,i)=>({pan,at:t+this.random(),gap:[.78,.99,1.37][i]})),
   room:bed('brown','lowpass',190,.6),fire:bed('pink','bandpass',420,.6),wind:bed('pink','bandpass',420,1.1),rush:bed('pink','bandpass',800,.8),purr:bed('purr','peaking',430,.7,10)};
 }
 #mixBeds(t,fire,garden,cat,danger,speed){
  const b=this.beds,to=(param,value,time=.18)=>{
   const was=b.sent.get(param)??-1;if(Math.abs(value-was)<=.015*Math.abs(was))return; // steady levels must not pile up automation events
   b.sent.set(param,value);param.setTargetAtTime(value,t,time);
  };
  const gust=.5+.28*Math.sin(t*.41)+.22*Math.sin(t*.173+2.1);
  b.flame+=(this.random()-b.flame)*.35;
  to(this.bus.amb.gain,this.music?.55:1,.6);
  to(b.room.gain,.035*(1-.75*garden));
  to(b.fire.gain,.12*fire*(.6+.8*b.flame),.1);to(b.fire.tint,240+240*b.flame,.15);
  to(b.wind.gain,garden*(.03+.13*gust),.5);to(b.wind.tint,290+430*gust,.5);
  to(b.purr.gain,.165*cat*(1-danger)**2,.4);
  to(b.rush.gain,.2*speed*speed,.12);to(b.rush.tint,500+1500*speed,.15);
 }
 // Small random events that keep the loops from sounding like loops.
 #scatter(t,dt,fire,garden,water,danger){
  const b=this.beds,r=this.random,amb={bus:'amb',prio:0};
  if(r()<fire*7*dt){const burst=r()<.22?3:1;for(let k=0;k<burst;k++)this.#play('crackle',{...amb,at:k*pick(r,.03,.09),rate:pick(r,.7,1.35),gain:fire*(.07+.34*r()**3),pan:pick(r,-.3,.3),send:.06});}
  if(r()<water*1.5*dt)this.#play('drip',{...amb,rate:pick(r,.75,1.3),gain:water*pick(r,.05,.15),pan:pick(r,-.6,.6),send:.35});
  // Real crickets fall silent when something is hunting nearby.
  const night=garden*(1-danger);
  for(const c of b.chirps)if(t>=c.at){c.at=t+c.gap*pick(r,.93,1.1)+(r()<.12?pick(r,1.5,4):0);if(night>.04)this.#play('cricket',{...amb,gain:.07*night*(1-.25*Math.abs(c.pan)),rate:1+.05*c.pan,pan:c.pan,send:.08});}
  if(t>=b.creak){b.creak=t+pick(r,9,24);if(garden<.5)this.#play('creak',{...amb,gain:pick(r,.05,.11),rate:pick(r,.7,1.15),pan:pick(r,-.9,.9),send:.6});}
  if(danger<.06)b.beat=t;
  else if(t>=b.beat){
   const period=60/(54+92*danger),gain=.07+.36*danger;b.beat=Math.max(b.beat+period,t+period*.5);
   this.#play('heart',{gain,prio:1});this.#play('heart',{gain:gain*.62,rate:1.18,at:Math.min(.24,period*.32),prio:1});
  }
 }

 /* ---------- score ---------- */

 // Waits a moment before entering, so a buffering video or a loop restart does not trigger it.
 #playScore(t){
  const g=this.bus.score.gain;
  if(this.music){if(this.score){this.score=null;g.cancelScheduledValues(t);g.setTargetAtTime(0,t,.5);}return;}
  const s=this.score??={next:t+2.5,start:0,number:Math.floor(this.random()*3),notes:[],open:false};
  if(!s.notes.length&&t>s.next-.4){
   const {notes,seconds}=composePhrase(s.number++,this.random);s.notes=notes;s.start=Math.max(s.next,t+.05);s.next=s.start+seconds;
   if(!s.open){s.open=true;g.cancelScheduledValues(t);g.setTargetAtTime(1,t,1.6);}
  }
  // Notes missed during a long hitch are dropped instead of being played all at once.
  while(s.notes.length&&s.start+s.notes[0].at<t+.35){const n=s.notes.shift(),wait=s.start+n.at-t;if(wait>-.3)this.#scoreNote(n,Math.max(0,wait));}
 }
 #scoreNote({part,midi,gain},at){
  const bus='score',r=this.random;
  if(part==='box')this.#tine(midi,{bus,at,gain:.125*gain,pan:pick(r,-.35,.35),send:.16});
  else if(part==='sub'){this.#tone({bus,at,f:midiHz(midi),gain:.1*gain,a:.06,d:1.5});this.#tone({bus,at,f:midiHz(midi+12),gain:.045*gain,a:.05,d:1});}
  else this.#play('pad',{bus,at,loop:true,length:20,rate:midiHz(midi)/this.#sample('pad').hz,gain:.043,a:1.5,hold:1.4,d:3.2,pan:(midi-59)*.06,send:.1,sweep:['lowpass',520,760]});
 }
}
