// Twelve small deeds that ask for a different kind of night, and the silk they
// dye. Pure on purpose, like score.js: no DOM, and storage is passed in.
export const DEEDS=[
 {id:'flight',name:'On the wing',how:'Catch a moth in mid-air.'},
 {id:'chain',name:'Five on one thread',how:'Build a full ×5 chain.'},
 {id:'whisker',name:'Whisker close',how:'Leap aside at the very last moment.'},
 {id:'ceiling',name:'The other way up',how:'Crawl 20 metres upside down in one night.'},
 {id:'chandelier',name:'Seat with a view',how:'Rest on the chandelier.'},
 {id:'band',name:'Front row',how:'Climb onto a musician’s shoulder.'},
 {id:'pond',name:'Skater',how:'Walk 6 metres across the pond.'},
 {id:'floorless',name:'The floor can wait',how:'Catch five moths without touching the ground.'},
 {id:'gold',name:'Two of gold',how:'Catch both golden moths in one night.'},
 {id:'unseen',name:'Nobody’s supper',how:'Finish a night without being caught.'},
 {id:'swift',name:'Straight to her',how:'Find her in under 90 seconds.'},
 {id:'every',name:'An empty house',how:'Catch all twenty moths.'}
];
export const SILKS=[
 {id:'moon',name:'Moonlight',color:'#efe9d2',needs:0},
 {id:'ember',name:'Ember',color:'#ff9d52',needs:2},
 {id:'rose',name:'Rose',color:'#ff7f95',needs:4},
 {id:'pond',name:'Pond glass',color:'#7fe0d2',needs:6},
 {id:'violet',name:'Nightshade',color:'#b99cff',needs:8},
 {id:'gold',name:'Gold',color:'#ffd45c',needs:11}
];
const KEY='between-the-threads.deeds.v1',GROUND=.12,known=new Set(DEEDS.map(d=>d.id));
const open=storage=>typeof storage==='function'?storage():storage;
export function createDeeds(storage){
 const done=new Set();let silk='moon',night=null;
 try{const raw=JSON.parse(open(storage).getItem(KEY));for(const id of Array.isArray(raw?.done)?raw.done:[])if(known.has(id))done.add(id);if(typeof raw?.silk==='string')silk=raw.silk;}catch{/* first visit, or a private window */}
 const unlocked=s=>done.size>=s.needs,find=id=>SILKS.find(s=>s.id===id&&unlocked(s))||SILKS[0];silk=find(silk).id;
 // Another tab may have done deeds of its own since this one was opened.
 const save=()=>{try{for(const id of JSON.parse(open(storage).getItem(KEY))?.done||[])if(known.has(id))done.add(id);}catch{/* nothing there yet */}try{open(storage).setItem(KEY,JSON.stringify({done:[...done],silk}));}catch{/* they still count for tonight */}};
 // Returns the deed the first time it is done, together with any silk it unlocks.
 function award(id,when){if(!when||done.has(id))return null;done.add(id);night.fresh.push(id);save();return {deed:DEEDS.find(d=>d.id===id),count:done.size,silk:SILKS.find(s=>s.needs===done.size)||null};}
 const some=list=>list.filter(Boolean);
 function begin(){night={fresh:[],under:0,skated:0,floating:0};}
 begin();
 return {begin,done,
  // `c` is the crawler: pos, up, attached, surface and speed.
  step(dt,c){
   if(!c.attached)return [];const {x,y,z}=c.pos,up=c.up.y;
   if(up>.7&&y<GROUND)night.floating=0;
   if(up<-.7)night.under+=c.speed*dt;
   if(c.surface==='water')night.skated+=c.speed*dt;
   return some([award('ceiling',night.under>=20),award('pond',night.skated>=6),
    award('chandelier',c.surface==='stone'&&Math.hypot(x,z)<2.7&&y>7.4&&y<9.2),
    award('band',c.surface==='cloth'&&Math.abs(x)<4&&z<-5&&z>-8.95&&y>2.9)]);
  },
  caught(){night.floating=0;},
  moth({airborne,combo},score){night.floating++;return some([award('flight',airborne),award('chain',combo>=5),award('floorless',night.floating>=5),award('gold',score.golden>=2)]);},
  dodge(near){return some([award('whisker',near>.6)]);},
  finish(result){return some([award('unseen',result.rescues===0),award('swift',result.elapsed<90),award('every',result.total>0&&result.moths>=result.total)]);},
  get fresh(){return night.fresh.map(id=>DEEDS.find(d=>d.id===id));},
  list(){return DEEDS.map(d=>({...d,done:done.has(d.id)}));},
  silks(){return SILKS.map(s=>({...s,open:unlocked(s),chosen:s.id===silk}));},
  get silk(){return find(silk);},
  choose(id){const s=find(id);if(s.id===id){silk=id;save();}return find(silk);},
  // The cheapest promise to make before the next night.
  next(){const s=SILKS.find(s=>!unlocked(s)),d=DEEDS.find(d=>!done.has(d.id));return d?{deed:d,silk:s||null,missing:s?s.needs-done.size:0}:null;}
 };
}
