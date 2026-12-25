// One hint at a time, at the moment it matters, and never the same one twice.
// Pure: it reads a plain description of the night and answers with a line of text.
const KEY='between-the-threads.hints.v1',GAP=6;
const open=storage=>typeof storage==='function'?storage():storage;
// Urgent hints interrupt; the others wait for a quiet moment.
export const HINTS=[
 {id:'leap',urgent:true,when:s=>s.cat==='crouch',say:()=>'She is about to leap. Move, now!'},
 {id:'freeze',urgent:true,when:s=>s.cat==='alert',say:()=>'She heard you. Stand still and she forgets.'},
 {id:'chain',when:s=>s.moths===1,say:()=>'Catch the next one within five seconds and it counts double.'},
 {id:'silk',when:s=>s.time>9&&!s.shots,say:t=>`${t?'Tap a wall':'Click'} to shoot silk. You fly to wherever it lands.`},
 {id:'wall',when:s=>s.time>20&&!s.climbed,say:()=>'Walk straight into a wall. You will climb it.'},
 {id:'air',when:s=>s.moths>=4&&!s.flights,say:()=>'Moths caught in mid-air pay more. Leap at one, or fly through it.'},
 {id:'float',when:s=>s.falling>.5,say:t=>`Hold ${t?'Jump':'Space'} while falling to float down on a thread.`},
 {id:'low',when:s=>s.silk<1,say:()=>'Silk running low. Every moth refills it.'},
 {id:'sense',when:s=>s.time>50&&!s.threads&&!s.sensed,say:t=>`Lost? ${t?'Sense the thread':'Press Q'} to face the next one.`}
];
export function createCoach(storage,{touch=false}={}){
 const told=new Set();try{const raw=JSON.parse(open(storage).getItem(KEY));if(Array.isArray(raw))for(const id of raw)told.add(id);}catch{/* first visit, or a private window */}
 let quiet=0;
 return {told,
  // Something else was just said; give it time to be read.
  hush(seconds=GAP){quiet=Math.max(quiet,seconds);},
  step(dt,night){
   quiet-=dt;const hint=HINTS.find(h=>!told.has(h.id)&&(h.urgent||quiet<=0)&&h.when(night));if(!hint)return null;
   told.add(hint.id);quiet=GAP;try{open(storage).setItem(KEY,JSON.stringify([...told]));}catch{/* it will be said again next time */}
   return hint.say(touch);
  }};
}
