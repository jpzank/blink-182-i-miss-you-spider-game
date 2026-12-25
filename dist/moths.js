import * as T from './vendor/three.module.js';
// Moths: the prey that turns one crossing into a hunt. The top half of this file is pure
// (where they live, which ones come tonight, how they behave) and runs in Node; the bottom
// half draws them. The whole swarm is six instanced draw calls and casts no shadows.

/* ---------- where they live ---------- */

const UP=[0,1,0],DOWN=[0,-1,0],EAST=[1,0,0],WEST=[-1,0,0],SOUTH=[0,0,1],SLOPE=[0,.917,.399];
// `room` is the free radius around `pos`, measured against the real meshes (skinned ones at
// several song times) minus half a wingspan. Flight never leaves that ball, and the line to
// `perch` was measured as clear, so no moth can end up inside a wall. perch null = hovers only.
// `trail` marks the easy ones that line the way to an objective.
const spot=(id,zone,tier,pos,room,perch,normal=UP,trail=null)=>({id,zone,tier,pos,room,perch,normal,trail});
export const ANCHORS=[
 spot('rug-ahead','hall',1,[-1.3,.75,5.4],.5,[-1.3,.03,5.4],UP,'start'),
 spot('floor-left','hall',1,[-4.6,.75,7],.51,[-4.6,0,7],UP,'gallery'),
 spot('stage-foot','stage',1,[.3,.8,-3.6],.55,[.3,.03,-3.6],UP,'start'),
 spot('steps-low','stairs',1,[-8.2,1.75,6.2],.67,[-8.2,.92,5.86],SLOPE,'gallery'),
 spot('steps-middle','stairs',1,[-9.5,4.1,1.1],.79,[-9.5,3.18,.7],SLOPE,'gallery'),
 spot('steps-high','stairs',1,[-8.2,6,-3.6],.66,[-8.2,5.21,-3.95],SLOPE,'gallery'),
 spot('gallery-landing','gallery',1,[-7.3,6.8,-7],.58,[-7.3,6,-7],UP,'gallery'),
 spot('gallery-mirror','gallery',2,[-10.4,7.3,-7],.64,[-11.26,7.3,-7],EAST),
 spot('gallery-rail-west','gallery',2,[-2.8,8.35,-8.8],.56,[-2.8,7.565,-8.8]),
 spot('gallery-rail-east','gallery',2,[8.7,8.5,-8.8],.71,[8.7,7.565,-8.8]),
 spot('gallery-corridor','gallery',2,[.8,6.95,-10.3],.73,[.8,6,-10.3]),
 spot('gallery-far-end','gallery',3,[10.3,7.1,-10.3],.88,[10.3,6,-10.3]),
 spot('west-candle','stairs',2,[-10.3,4.4,2],.69,[-11.41,4.4,2],EAST),
 spot('portrait-frame','stairs',2,[-10.7,6.9,5],.7,[-11.5,6.1,5]),
 spot('north-west-candle','stage',2,[-10.7,4.3,-8.4],.56,[-11.49,4.3,-8.4],EAST),
 spot('north-east-candle','stage',2,[10.7,4.3,-8.4],.56,[11.49,4.3,-8.4],WEST),
 spot('bass-microphone','stage',2,[-2.6,4.7,-5.2],.58,[-2.6,3.93,-5.45]),
 spot('guitar-microphone','stage',2,[2.6,4.7,-4.7],.59,[2.6,3.93,-4.95]),
 spot('left-cymbal','stage',2,[-1.7,3.9,-7.2],.6,[-1.55,3.09,-7.3]),
 spot('right-cymbal','stage',3,[1.7,3.9,-7.2],.61,[1.55,3.09,-7.3]),
 spot('curtain-column','stage',2,[5.8,4.2,-8],.58,[5.8,4.2,-8.8],SOUTH),
 spot('lintel-crown','stage',3,[0,8.6,-8.3],.67,[0,9.44,-8.6],DOWN),
 spot('chandelier-east','chandelier',3,[2.8,8.6,.75],.74,[2.125,7.88,.57]),
 spot('chandelier-west','chandelier',3,[-2.8,8.6,-.75],.74,[-2.125,7.88,-.57]),
 spot('chandelier-heart','chandelier',3,[0,6.6,0],.9,null),
 spot('ceiling-beam-south','ceiling',3,[-4,8.5,5],.64,[-4,9.36,5],DOWN),
 spot('ceiling-beam-east','ceiling',3,[7.2,8.5,-2.5],.64,[7.2,9.36,-2.5],DOWN),
 spot('mantel-south','hearth',2,[10.3,4.2,1.2],.61,[10.3,3.375,1.2]),
 spot('mantel-north','hearth',2,[10.3,4.2,-2.6],.61,[10.3,3.375,-2.6]),
 spot('hearth','hearth',1,[9.55,.8,-3],.58,[9.55,0,-3],UP,'window'),
 spot('table-candle','hearth',1,[7.75,2.4,.6],.65,[7.75,1.475,.6],UP,'window'),
 spot('sofa-canopy','hearth',2,[8.4,2.8,4.5],.68,[8.4,3.7,4.5],DOWN),
 spot('cat-crown','hall',3,[3.7,2.5,4.5],.55,null),
 spot('cat-books','hall',2,[6,1.1,5],.64,[5.95,.24,5]),
 spot('bed-cover','alcove',1,[4.4,.85,8.5],.63,[4.4,0,8.5],UP,'window'),
 spot('bed-post','alcove',2,[6.05,2.2,10.4],.58,[6.05,1.35,10.45]),
 spot('headboard','alcove',3,[10.3,4.5,9.1],.64,[10.9,3.515,8.6]),
 spot('window-ledge','window',1,[8.8,4.8,4.2],.58,[8.8,4,4.2],UP,'window'),
 spot('window-glass','window',2,[10.4,6.8,4.6],.73,[11.46,6.8,4.6],WEST),
 spot('window-crown','window',3,[10.35,8,6.3],.74,[11.46,8,6.3],WEST),
 spot('doorway','garden',1,[4,.8,-11.2],.58,[4,0,-11.2],UP,'garden'),
 spot('doorway-lintel','garden',3,[4,6.9,-12.3],.69,[4,7.8,-12.1],DOWN),
 spot('garden-path','garden',1,[4.6,.8,-14.6],.6,[4.6,-.02,-14.6],UP,'garden'),
 spot('garden-thread','garden',1,[4.9,.8,-18],.6,[4.9,-.02,-18],UP,'garden'),
 spot('rose-stems','garden',2,[7.9,2.4,-19.6],.74,null),
 spot('pond-rim','pond',2,[3.1,1.05,-21.2],.72,[3.1,-.02,-21.2]),
 spot('pond-middle','pond',3,[.2,1.1,-20],.78,null),
 spot('west-statue','garden',2,[-7.4,4.5,-24.4],.6,[-7,3.64,-25]),
 spot('east-statue','garden',3,[8.45,4.6,-24.3],.8,[8,3.67,-25]),
 spot('west-railing','garden',3,[-10.9,5.9,-13.2],.78,[-11.7,5.15,-13.8]),
 spot('east-railing','garden',3,[11,5.9,-18.2],.73,[11.7,5.15,-18.2]),
];


/* ---------- which ones come tonight ---------- */

export const PER_NIGHT=20,GOLDEN=2;
const TRAILS={start:2,gallery:3,garden:2,window:2},SPECIES={silk:0,tiger:1,ghost:2,gold:3};
const COOL=new Set(['garden','pond','window']);
function randomFrom(seed){let a=seed>>>0;return ()=>{a=a+0x6d2b79f5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296;};}
function shuffled(list,rnd){const a=list.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(rnd()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}

// Same seed, same night: breadcrumbs along each trail, four hard places in four different
// zones (two of them golden), and middling ones spread out to fill the twenty.
export function pickMoths(seed,golden=GOLDEN){
 const rnd=randomFrom(seed),picked=[],perZone={};
 const take=(list,n,limit)=>{for(const a of list){if(!n)return;if(picked.some(p=>p.anchor===a)||(perZone[a.zone+a.tier]||0)>=limit)continue;perZone[a.zone+a.tier]=(perZone[a.zone+a.tier]||0)+1;picked.push({anchor:a,golden:false});n--;}};
 const tier=n=>shuffled(ANCHORS.filter(a=>a.tier===n),rnd);
 for(const [trail,n] of Object.entries(TRAILS))take(shuffled(ANCHORS.filter(a=>a.trail===trail),rnd),n,9);
 take(tier(3),4,1);
 picked.slice(-golden).forEach(p=>{p.golden=true;});
 take(tier(2),PER_NIGHT-picked.length,2);
 for(const p of picked){const r=rnd(),cool=COOL.has(p.anchor.zone);
  p.species=p.golden?SPECIES.gold:r<(cool?.6:.25)?SPECIES.ghost:r<(cool?.75:.62)?SPECIES.tiger:SPECIES.silk;}
 return picked;
}

/* ---------- how they behave ---------- */

export const TOUCH=.68,SILK=.45;
const STRIDE=1.4,CATCH_TIME=.95,V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const goal=V(),step=V(),away=V(),closest=V(),axis=V(),fwd=V(),up=V(),side=V(),turn=new T.Quaternion(),basis=new T.Matrix4(),line=new T.Line3(),shot=new T.Line3();
const clamp01=v=>Math.max(0,Math.min(1,v)),smooth=v=>{const x=clamp01(v);return x*x*(3-2*x);};

export function createSwarm(seed=1,night=1,gold=GOLDEN){
 const rnd=randomFrom(seed^0x9e3779b9),nerve=1+.07*Math.min(night-1,9);
 const moths=pickMoths(seed,gold).map(({anchor,golden,species},index)=>{
  const home=V(...anchor.pos),perch=anchor.perch&&V(...anchor.perch).addScaledVector(V(...anchor.normal),.045);
  const m={index,id:anchor.id,zone:anchor.zone,tier:anchor.tier,golden,species,scale:golden?1.16:.92+rnd()*.16,warmth:COOL.has(anchor.zone)&&!golden?.12:1,
   home,room:anchor.room,reach:perch?perch.distanceTo(home):anchor.room,perch,normal:V(...anchor.normal),
   pos:home.clone(),vel:V(),quat:new T.Quaternion(),heading:V(rnd()-.5,0,rnd()-.5).normalize(),limit:anchor.room,jink:V(),jinkIn:0,
   state:'flutter',timer:2+rnd()*8,fear:0,angle:rnd()*6.28,way:rnd()<.5?-1:1,seed:rnd()*6.28,
   phase:rnd()*6.28,rate:50,beat:.9,lift:.3,fold:0,blur:1,u:0,by:null,from:V(),drift:V(),distance:0};
  if(perch&&rnd()<.45){m.state='rest';m.pos.copy(perch);m.limit=m.reach;}
  return m;
 });
 const last=V(),caught=[];let known=false,speed=0;

 // Slow feet are not heard. The faster the spider, the further away it is noticed.
 function alarm(m){const f=clamp01((speed-STRIDE)/2.9);return f?(.9+1.2*f)*nerve*(m.golden?1.15:1)*(m.state==='rest'?.75:1):0;}
 function listen(m,dt,spider){
  const scared=spider&&speed>STRIDE&&spider.distanceTo(m.pos)<alarm(m);
  m.fear=scared?m.fear+dt*nerve*nerve/(m.state==='rest'?.42:.33):Math.max(0,m.fear-dt);
  if(m.fear>1&&m.state!=='startled')startle(m,spider);
 }
 // Off and up, out of the reach of legs on the floor (or down, from a spider on the ceiling).
 function startle(m,from){m.state='startled';m.timer=1.2+.1*Math.min(night,8);m.fear=1;away.copy(m.pos).sub(from).normalize();away.y+=away.y>-.3?.9:-.9;m.drift.copy(away.normalize());}
 function calm(m){m.state='flutter';m.timer=5+rnd()*8;m.fear=.2;}

 function fly(m,dt){
  const startled=m.state==='startled',landing=m.state==='landing';
  if((m.jinkIn-=dt)<0){m.jinkIn=.25+rnd()*.5;m.jink.set(rnd()-.5,(rnd()-.5)*.7,rnd()-.5).multiplyScalar(m.room*.75);if(rnd()<.18)m.way*=-1;}
  if(landing)goal.copy(m.perch);
  else{const ring=m.room*(startled?.3:.5+.16*Math.sin(m.angle*.37+m.seed));
   m.angle+=m.way*dt*(startled?8:(m.golden?1.05:1.3)/ring);
   goal.set(Math.cos(m.angle)*ring,Math.sin(m.angle*1.7+m.seed)*m.room*.3,Math.sin(m.angle)*ring);
   if(startled)goal.addScaledVector(m.drift,m.room*.75);else goal.add(m.jink);
   goal.clampLength(0,m.room*.95).add(m.home);}
  // A stiff, critically damped spring: quick corrections, no overshoot into a wall.
  const k=startled?110:landing?22:55;step.copy(goal).sub(m.pos).multiplyScalar(k).addScaledVector(m.vel,-2*Math.sqrt(k));
  m.vel.addScaledVector(step,dt);m.pos.addScaledVector(m.vel,dt);
  m.limit=landing?m.reach:Math.max(m.room,m.limit-dt*1.6);
  step.copy(m.pos).sub(m.home);if(step.length()>m.limit)m.pos.copy(m.home).add(step.setLength(m.limit));
  if(landing&&m.pos.distanceToSquared(m.perch)<.0012){m.state='rest';m.timer=(m.golden?2.5:4)+rnd()*5;m.vel.set(0,0,0);m.pos.copy(m.perch);}
 }
 // Flying moths carry the head high and bank into turns; resting ones lie flat on the surface, head up on walls.
 function face(m,dt){
  if(m.state==='rest'||(m.state==='landing'&&m.pos.distanceTo(m.perch)<.3)){up.copy(m.normal);fwd.copy(Math.abs(up.y)>.8?m.heading:axis.set(.35*Math.sin(m.seed),1,.35*Math.cos(m.seed)));}
  else{step.copy(m.vel);step.y*=.4;if(step.lengthSq()>.02)m.heading.lerp(step.normalize(),1-Math.exp(-dt*6)).normalize();
   fwd.copy(m.heading);fwd.y+=.45;side.set(-m.heading.z,0,m.heading.x);up.set(0,1,0).addScaledVector(side,Math.max(-.6,Math.min(.6,m.vel.dot(side)*.7)));}
  side.crossVectors(fwd,up);if(side.lengthSq()<1e-4)side.set(1,0,0);side.normalize();fwd.crossVectors(up,side).normalize();
  basis.makeBasis(side,axis.crossVectors(side,fwd),fwd.negate());m.quat.slerp(turn.setFromRotationMatrix(basis),1-Math.exp(-dt*9));
 }
 function wings(m,dt){
  const rest=m.state==='rest',end=m.state==='caught',e=1-Math.exp(-dt*(rest?4:10));
  const rate=end?30:rest?1.7:m.state==='startled'?68:m.golden?40:54;
  m.rate+=(rate-m.rate)*e;m.phase+=m.rate*dt;
  m.beat+=((end?0:rest?.36:m.state==='startled'?1.1:.92)-m.beat)*e;m.lift+=((end?1.4:rest?.5:.24)-m.lift)*e;
  m.fold+=((end?1.9:rest?.42:0)-m.fold)*e;m.blur+=((rest||end?0:1)-m.blur)*e;
 }

 return {moths,caught,
  get speed(){return speed;},
  get remaining(){let n=0;for(const m of moths)if(m.state!=='caught'&&m.state!=='gone')n++;return n;},
  // spider: where its eyes are, or null while nobody is hunting. Returns the moths caught in
  // this step in one reused array: read it before the next step.
  step(dt,spider=null,silkFrom=null,silkTo=null){
   caught.length=0;
   if(!spider)known=false;
   else{const moved=known?last.distanceTo(spider):0;if(!known||moved>5)last.copy(spider);
    // Zips cross metres per frame, so touch is tested along the whole stretch travelled.
    speed+=((moved>5||dt<=0?0:moved/dt)-speed)*Math.min(1,dt*12);line.start.copy(last);line.end.copy(spider);}
   for(const m of moths){
    if(m.state==='gone')continue;
    if(m.state==='caught'){m.u+=dt/CATCH_TIME;m.pos.copy(m.from).addScaledVector(m.drift,smooth(m.u));m.pos.y+=.38*Math.sin(clamp01(m.u)*2.2);wings(m,dt);if(m.u>=1)m.state='gone';continue;}
    if(spider){
     line.closestPointToPoint(m.pos,true,closest);let by=closest.distanceTo(m.pos)<TOUCH?'touch':null;
     if(!by&&silkFrom&&silkTo){shot.start.copy(silkFrom);shot.end.copy(silkTo);shot.closestPointToPoint(m.pos,true,closest);
      const miss=closest.distanceTo(m.pos);if(miss<SILK)by='silk';else if(miss<1.1&&m.state!=='startled')startle(m,closest);}
     if(by){m.state='caught';m.by=by;m.u=0;m.from.copy(m.pos);m.drift.copy(spider).sub(last).setY(0).multiplyScalar(dt>0?.22/dt:0).clampLength(0,.7);caught.push(m);continue;}
    }
    listen(m,dt,spider);
    if(m.state==='rest'){if((m.timer-=dt)<0){calm(m);m.vel.copy(m.normal).multiplyScalar(.8);}}
    else{fly(m,dt);if(m.state!=='landing'&&(m.timer-=dt)<0){if(m.state==='startled')calm(m);else if(m.perch)m.state='landing';else calm(m);}}
    face(m,dt);wings(m,dt);
   }
   if(spider){last.copy(spider);known=true;}
   return caught;
  },
  // Nearest free moth, with `distance` filled in, or null when the night is empty.
  nearest(pos){let best=null;for(const m of moths){if(m.state==='caught'||m.state==='gone')continue;m.distance=m.pos.distanceTo(pos);if(!best||m.distance<best.distance)best=m;}return best;}
 };
}

/* ---------- wings, drawn once into a single atlas ---------- */

// Outlines of the right wings, seen from above, in metres (x out, z back): matching stations
// along the leading and trailing edge of the forewing, and along the inner and outer edge of
// the hindwing. The golden species has hooked forewings and long tails.
const FORE=[[[.01,-.012],[.07,-.062],[.14,-.108],[.205,-.135],[.252,-.14],[.274,-.122]],[[.01,.03],[.07,.05],[.135,.057],[.196,.043],[.246,-.028],[.276,-.116]]];
const HIND=[[[.01,-.012],[.012,.04],[.018,.08],[.034,.115],[.058,.14],[.082,.153],[.1,.156],[.104,.157]],[[.135,-.04],[.184,-.008],[.195,.044],[.183,.094],[.158,.13],[.13,.15],[.11,.156],[.106,.157]]];
const GOLD_FORE=[[[.01,-.012],[.07,-.066],[.145,-.118],[.215,-.146],[.262,-.146],[.288,-.122]],[[.01,.03],[.065,.047],[.122,.044],[.176,.012],[.228,-.05],[.286,-.114]]];
const GOLD_HIND=[[[.01,-.012],[.012,.04],[.018,.084],[.036,.124],[.064,.168],[.084,.22],[.094,.272],[.126,.322]],[[.135,-.036],[.174,-.004],[.177,.04],[.158,.084],[.13,.126],[.116,.186],[.128,.246],[.138,.322]]];
const ATLAS=1024,TILE=[512,384],PX=1000,FORE_AT=[4,154],HIND_AT=[304,46];
const pen=([ox,oy])=>([x,z])=>[ox+x*PX,oy+z*PX];
const spline=(points,n)=>new T.CatmullRomCurve3(points.map(([x,z])=>new T.Vector3(x,0,z)),false,'centripetal').getPoints(n).map(p=>[p.x,p.z]);
const mix=(a,b,f)=>a+(b-a)*f,mix2=(a,b,f)=>[mix(a[0],b[0],f),mix(a[1],b[1],f)];

const COATS=[
 {ground:'#a98258',base:'#4e3022',margin:'#dcc49b',band:'#5a3626',accent:'#ead9b6',vein:'rgba(60,34,22,.4)',fur:'#8d6a4a',furTip:'#d9bd92',eye:.021,hindEye:.026,ring:'#c98f3e'},
 {ground:'#3c241b',base:'#2a1712',margin:'#ecdcc0',band:'#ecdcc0',accent:'#ecdcc0',vein:'rgba(236,220,192,.22)',fur:'#4a2c20',furTip:'#a4714c',hind:'#bb5228',abdomen:'#b4592c'},
 {ground:'#d3cbb9',base:'#a59b88',margin:'#f0ebdc',band:'#6f685c',accent:'#8c8475',vein:'rgba(84,78,70,.34)',fur:'#b3a990',furTip:'#ded5c1',speckle:true},
 {ground:'#dfbf6c',base:'#f1e2ae',margin:'#a9762b',band:'#b98838',accent:'#f7efcf',vein:'rgba(150,108,44,.38)',fur:'#c4a35c',furTip:'#ecd493',eye:.014,hindEye:.018,ring:'#8a4034',costa:'#7b3a31'}
];
function paintWing(c,coat,kind,[lead,trail],at,rnd){
 const p=pen(at),fore=kind===0,root=[.012,.008],curve=(pts,width,color)=>{c.strokeStyle=color;c.lineWidth=width*PX;c.lineJoin=c.lineCap='round';c.beginPath();pts.forEach((q,i)=>c[i?'lineTo':'moveTo'](...p(q)));c.stroke();};
 // The margin runs from the wing tip around to the body; everything is laid out between it and the root.
 const edge=spline(fore?[lead[2],lead[3],lead[4],trail[5],trail[4],trail[3],trail[2]]:[trail[0],trail[1],trail[2],trail[3],trail[4],trail[5],lead[4],lead[3]],48);
 const band=(f,wave=0,k=9,from=0,to=1)=>edge.slice(Math.floor(from*48),Math.ceil(to*48)+1).map((q,i,a)=>mix2(root,q,f+wave*Math.sin((from+(to-from)*i/a.length)*k*Math.PI)));
 const outline=[...spline(trail,60),...spline(lead,60).reverse()],[x,y]=p(root),wash=c.createRadialGradient(x,y,4,x,y,270);wash.addColorStop(0,coat.base);wash.addColorStop(.34,fore?coat.ground:coat.hind||coat.ground);wash.addColorStop(.8,fore?coat.ground:coat.hind||coat.ground);wash.addColorStop(1,coat.base);
 c.save();c.beginPath();const [bx,by]=at;c.rect(fore?bx-4:bx-6,fore?by-152:by-46,fore?298:212,fore?226:TILE[1]);c.clip();c.fillStyle=wash;c.fillRect(bx-8,by-160,520,540);
 if(coat===COATS[1]){ // tiger: cream network over chocolate, dark drops on a rusty hindwing
  if(fore){for(const [f,w,k] of [[.3,.05,3],[.52,.06,4],[.76,.05,5]])curve(band(f,w,k),.0085,coat.accent);
   for(const [a,b,k] of [[.3,.52,.25],[.52,.3,.72],[.52,.76,.12],[.76,.52,.42],[.52,.76,.62],[.76,.52,.86],[.76,1.02,.3],[.76,1.02,.62]])curve([band(a)[Math.round(k*48)],band(b)[Math.round(Math.min(1,k+.12)*48)]],.007,coat.accent);}
  else for(const [f,k,r] of [[.42,.2,.014],[.45,.55,.012],[.74,.1,.017],[.76,.32,.019],[.75,.54,.017],[.72,.76,.013]]){const [ex,ey]=p(band(f)[Math.round(k*48)]);c.fillStyle='#1a1b26';c.beginPath();c.ellipse(ex,ey,r*PX,r*820,k*4,0,7);c.fill();c.strokeStyle='rgba(240,190,110,.35)';c.lineWidth=2;c.stroke();}
 }else{
  curve(band(.34,.03,5),.012,coat.band);curve(band(.36,.03,5),.004,coat.accent);
  c.globalAlpha=.5;curve(band(.62,.025,9),.02,coat.band);c.globalAlpha=1;curve(band(.7,.02,13),.0045,coat.accent);curve(band(.73,.02,13),.004,coat.band);
  c.globalAlpha=.45;curve(band(.86,.012,17),.014,coat.accent);c.globalAlpha=1;
 }
 for(let i=0;i<9;i++){const tip=edge[Math.round((i+.5)/9*48)],bend=mix2(root,tip,.45);bend[1]-=(fore?.012:-.004)*(1-i/9);curve(spline([root,bend,tip],14),.0018,coat.vein);}
 curve(fore?spline([lead[4],trail[5],trail[4],trail[3]],24):outline.slice(0,61),.022,coat.margin);curve(band(.925,.006,18),.003,coat.band);
 if(coat.costa&&fore)curve(spline(lead,30),.016,coat.costa);
 const eye=fore?coat.eye:coat.hindEye;
 if(eye){const [ex,ey]=p(band(.55)[fore?22:15]);for(const [r,color] of [[1,'#1d1410'],[.82,coat.ring],[.58,'#efe2bd'],[.46,'#15131a']]){c.fillStyle=color;c.beginPath();c.ellipse(ex,ey,eye*r*PX,eye*r*860,.4,0,7);c.fill();}
  c.strokeStyle='rgba(200,214,222,.85)';c.lineWidth=2.4;c.beginPath();c.arc(ex,ey,eye*330,3.5,5.4);c.stroke();}
 // Scale dust: short strokes that follow the wing from root to margin.
 for(let i=0;i<5200;i++){const q=mix2(root,edge[Math.floor(rnd()*48)],.06+rnd()*.97),[dx,dy]=p(q),a=Math.atan2(dy-y,dx-x),l=2+rnd()*4,dark=rnd()<(coat.speckle?.42:.5);c.strokeStyle=dark?`rgba(24,15,10,${.05+rnd()*(coat.speckle?.4:.2)})`:`rgba(255,240,208,${.04+rnd()*.15})`;c.lineWidth=.8+rnd()*1.3;c.beginPath();c.moveTo(dx,dy);c.lineTo(dx+Math.cos(a)*l,dy+Math.sin(a)*l);c.stroke();}
 c.restore();
 return outline.map(p);
}
// Below the forewing of each tile: the body wrapped flat, a tuft of hair and a feathered antenna.
const BODY=[4,236,100,140],TUFT=[110,236,86,140],FEATHER=[204,236,88,140];
function paintParts(color,mask,coat,rnd){
 const [x,y,w,h]=BODY;color.fillStyle=coat.fur;color.fillRect(x-4,y-4,w+8,h+8);
 if(coat.abdomen){color.fillStyle=coat.abdomen;color.fillRect(x-4,y+66,w+8,h);}
 for(let i=0;i<6;i++){color.fillStyle=coat.abdomen?'rgba(20,12,12,.85)':'rgba(40,24,16,.3)';color.fillRect(x-4,y+72+i*11,w+8,coat.abdomen?5:3);}
 color.lineWidth=1.2;for(let i=0;i<1500;i++){color.strokeStyle=rnd()<.5?`rgba(20,12,8,${rnd()*.3})`:`rgba(255,240,214,${rnd()*.28})`;const a=x+rnd()*w,b=y+rnd()*h;color.beginPath();color.moveTo(a,b);color.lineTo(a+rnd()*3-1.5,b+5+rnd()*7);color.stroke();}
 color.fillStyle='#120e0d';color.fillRect(x-4,y-6,w+8,9); // eyes and legs sample this strip
 mask.fillStyle='#fff';mask.fillRect(x-4,y-6,w+8,h+10);
 // Hair is painted strand by strand, longest in the middle, so a tuft ends in a soft point.
 const [tx,ty,tw,th]=TUFT;color.fillStyle=coat.fur;color.fillRect(tx-4,ty-4,tw+8,th+8);mask.strokeStyle='#fff';mask.lineCap='round';
 for(let i=0;i<120;i++){const f=rnd()*2-1,a=tx+tw/2+f*tw*.4,end=ty+th*(.42+.55*(1-f*f)*(.55+.45*rnd())),b=a+f*5+rnd()*12-6;
  for(const [c,style,w] of [[mask,'#fff',3.2],[color,rnd()<.45?coat.fur:rnd()<.5?coat.furTip:coat.base,3.4]]){c.strokeStyle=style;c.lineWidth=w;c.globalAlpha=c===color?.55:1;c.beginPath();c.moveTo(a,ty);c.quadraticCurveTo(a,mix(ty,end,.5),b,end);c.stroke();c.globalAlpha=1;}}
 mask.fillStyle='#fff';mask.fillRect(tx+tw*.16,ty,tw*.68,th*.34);
 const [ax,ay,aw,ah]=FEATHER;color.fillStyle=coat.furTip;color.fillRect(ax-4,ay-4,aw+8,ah+8);color.fillStyle=coat.fur;color.fillRect(ax+aw/2-4,ay,8,ah);
 mask.strokeStyle='#fff';mask.lineWidth=6;mask.beginPath();mask.moveTo(ax+aw/2,ay);mask.lineTo(ax+aw/2,ay+ah);mask.stroke();mask.lineWidth=2.6;
 for(let i=0;i<24;i++){const v=ay+6+i*5.4,reach=aw*.46*Math.sin(Math.min(1,(i+2)/9)*1.57)*(1-Math.max(0,i-12)/16);for(const s of [-1,1]){mask.beginPath();mask.moveTo(ax+aw/2,v);mask.quadraticCurveTo(ax+aw/2+s*reach*.6,v+4,ax+aw/2+s*reach,v+15);mask.stroke();}}
}
function paintAtlas(){
 const layer=()=>{const e=document.createElement('canvas');e.width=e.height=ATLAS;return e.getContext('2d',{willReadFrequently:true});},color=layer(),mask=layer(),rnd=randomFrom(77);
 mask.fillStyle='#000';mask.fillRect(0,0,ATLAS,ATLAS);
 COATS.forEach((coat,i)=>{const gold=i===3;for(const c of [color,mask])c.setTransform(1,0,0,1,(i%2)*TILE[0],Math.floor(i/2)*TILE[1]);
  for(const [kind,shape,at] of [[0,gold?GOLD_FORE:FORE,FORE_AT],[1,gold?GOLD_HIND:HIND,HIND_AT]]){const outline=paintWing(color,coat,kind,shape,at,rnd);mask.fillStyle='#fff';mask.beginPath();outline.forEach((q,k)=>mask[k?'lineTo':'moveTo'](...q));mask.closePath();mask.fill();}
 });
 // Alpha is a blurred silhouette: the 50% line cuts the wing, and the slope inside it says
 // how close the edge is, which the shader turns into the lit rim.
 const size=ATLAS*ATLAS,alpha=new Float32Array(size),shape=mask.getImageData(0,0,ATLAS,ATLAS).data;for(let i=0;i<size;i++)alpha[i]=shape[i*4]/255;
 blur(alpha,4);blur(alpha,4);
 COATS.forEach((coat,i)=>{for(const c of [color,mask])c.setTransform(1,0,0,1,(i%2)*TILE[0],Math.floor(i/2)*TILE[1]);mask.fillStyle='#000';mask.fillRect(0,230,297,TILE[1]-230);paintParts(color,mask,coat,rnd);});
 for(const c of [color,mask])c.setTransform(1,0,0,1,0,2*TILE[1]);
 color.fillStyle='#ded6c1';color.fillRect(0,0,256,256);mask.fillStyle='#000';mask.fillRect(0,0,256,256);
 mask.save();mask.beginPath();mask.rect(0,0,256,256);mask.clip();mask.strokeStyle='#fff';for(let i=0;i<60;i++){mask.lineWidth=2+rnd()*3;const y=rnd()*256,s=(rnd()-.5)*150;for(const o of [-256,0,256]){mask.beginPath();mask.moveTo(-4,y+o);mask.lineTo(260,y+s+o);mask.stroke();}}mask.restore();
 const sharp=mask.getImageData(0,0,ATLAS,ATLAS).data,out=color.getImageData(0,0,ATLAS,ATLAS),px=out.data;
 for(let i=0;i<size;i++){const x=i%ATLAS,y=i/ATLAS|0,local=y%TILE[1],parts=y>=2*TILE[1]||(x%TILE[0]<297&&local>=230);px[i*4+3]=parts?sharp[i*4]:alpha[i]*255;}
 const map=new T.DataTexture(new Uint8Array(px.buffer),ATLAS,ATLAS);map.colorSpace=T.SRGBColorSpace;map.generateMipmaps=true;map.minFilter=T.LinearMipmapLinearFilter;map.magFilter=T.LinearFilter;map.anisotropy=4;map.needsUpdate=true;return map;
}
// Separable box blur by running sums; canvas filters are missing in Safari.
function blur(a,r){const n=ATLAS,row=new Float32Array(n),w=1/(2*r+1);
 for(const [stride,next] of [[1,n],[n,1]])for(let j=0;j<n;j++){const o=j*next;let sum=0;for(let i=-r;i<=r;i++)sum+=a[o+Math.max(0,i)*stride];
  for(let i=0;i<n;i++){row[i]=sum*w;sum+=a[o+Math.min(n-1,i+r+1)*stride]-a[o+Math.max(0,i-r)*stride];}for(let i=0;i<n;i++)a[o+i*stride]=row[i];}
}

/* ---------- one moth, as instanced geometry ---------- */

const HINGE=[.014,-.004,.018,.034]; // fore x,z and hind x,z
function builder(){
 const data={position:[],normal:[],uv:[],aPart:[],aLuna:[]},index=[];
 const vert=(p,n,uv,part=[0,0,0,0],luna=[0,0])=>{data.position.push(...p);data.normal.push(...n);data.uv.push(uv[0]/ATLAS,uv[1]/ATLAS);data.aPart.push(...part);data.aLuna.push(...luna);return data.position.length/3-1;};
 const grid=(rows,cols,at,flip=false)=>{const ids=[];for(let i=0;i<rows;i++)for(let j=0;j<cols;j++)ids.push(at(i,j));for(let i=0;i<rows-1;i++)for(let j=0;j<cols-1;j++){const a=ids[i*cols+j],b=ids[i*cols+j+1],c=ids[(i+1)*cols+j],d=ids[(i+1)*cols+j+1];if(flip)index.push(a,c,b,b,c,d);else index.push(a,b,c,b,d,c);}};
 return {vert,grid,index,build(){const g=new T.BufferGeometry();for(const [k,n] of [['position',3],['normal',3],['uv',2],['aPart',4],['aLuna',2]])g.setAttribute(k,new T.Float32BufferAttribute(data[k],n));g.setIndex(index);return g;}};
}
function addWings(b,stations,chords,lag=0){
 for(const side of [-1,1])for(const kind of [1,2]){const fore=kind===1,plain=fore?FORE:HIND,gold=fore?GOLD_FORE:GOLD_HIND,p=pen(fore?FORE_AT:HIND_AT),rows=fore?stations:stations+1;
  // The mesh reaches a few millimetres past the painted wing, so no polygon ever cuts the alpha edge.
  const smoothed=shape=>shape.map(side=>spline(side,rows-1)),plainAt=smoothed(plain),goldAt=smoothed(gold),at=([lead,trail],i,v)=>{const l=lead[i],t=trail[i],out=.009/Math.max(.03,Math.hypot(t[0]-l[0],t[1]-l[1])),q=mix2(l,t,mix(-out,1+out,v));if(i===rows-1)q[fore?0:1]+=.01;return q;};
  b.grid(rows,chords,(i,j)=>{const v=j/(chords-1),q=at(plainAt,i,v),g=at(goldAt,i,v),dome=.006*Math.sin(v*3.14)*Math.sin(Math.min(1,q[0]/.27)*3.14)+(fore?.004:0);
   return b.vert([side*q[0],dome+.018,q[1]],[0,1,0],p(q),[side*HINGE[fore?0:2],HINGE[fore?1:3],side*kind,lag],[side*(g[0]-q[0]),g[1]-q[1]]);},side<0);
 }
}
function mothGeometry(){
 const b=builder(),rnd=randomFrom(5),bodyUv=(u,v)=>[BODY[0]+u*BODY[2],BODY[1]+v*BODY[3]],DARK=[BODY[0]+50,BODY[1]-3];
 addWings(b,7,4);
 // Body along z: head, thick furry thorax, tapering abdomen.
 const rings=[[-.078,.003],[-.074,.014],[-.06,.019],[-.048,.017],[-.036,.026],[-.012,.033],[.014,.031],[.034,.024],[.06,.024],[.09,.019],[.118,.011],[.136,.002]];
 const surface=(k,a)=>{const i=Math.min(rings.length-2,Math.floor(k)),f=k-i,z=mix(rings[i][0],rings[i+1][0],f),r=mix(rings[i][1],rings[i+1][1],f),slope=(rings[i+1][1]-rings[i][1])/(rings[i+1][0]-rings[i][0]),n=new T.Vector3(Math.sin(a),Math.cos(a),-slope).normalize();return {p:new T.Vector3(Math.sin(a)*r,Math.cos(a)*r*.94-.002,z),n,r};};
 b.grid(rings.length,9,(i,j)=>{const s=surface(i,j/8*Math.PI*2);return b.vert(s.p.toArray(),s.n.toArray(),bodyUv(j/8,i/(rings.length-1)));},true);
 // Hair: alpha-cut tufts in overlapping rings, longest around the collar, combed back.
 for(const [k,count,length,width,lift] of [[1.4,7,.022,.02,1],[2.9,11,.038,.028,.85],[4.1,12,.046,.03,.6],[5.1,12,.046,.03,.42],[6.1,11,.044,.028,.3],[7.2,9,.034,.022,.2],[8.3,8,.03,.019,.16],[9.3,7,.028,.016,.14],[10.2,5,.03,.014,.08]])
  for(let i=0;i<count;i++){const a=(i+(k*2%1))/count*Math.PI*2+rnd()*.2,{p,n}=surface(k,a),l=length*(.8+rnd()*.45),tip=n.clone().multiplyScalar(lift).add(new T.Vector3(rnd()*.3-.15,0,1)).normalize().multiplyScalar(l).add(p),across=new T.Vector3(Math.cos(a),-Math.sin(a),0).multiplyScalar(width/2),u0=TUFT[0]+(i%2)*4,u1=TUFT[0]+TUFT[2]-(i%3)*3;p.addScaledVector(n,-.002);
   b.grid(2,2,(r,s)=>b.vert((r?tip:p).clone().addScaledVector(across,s?1:-1).toArray(),n.toArray(),[s?u1:u0,TUFT[1]+(r?TUFT[3]:2)]),true);}
 for(const s of [-1,1]){
  b.grid(4,5,(i,j)=>{const v=i/3*Math.PI,a=j/4*Math.PI*2,n=[Math.sin(v)*Math.cos(a),Math.cos(v),Math.sin(v)*Math.sin(a)];return b.vert([s*.0155+n[0]*.0075,.003+n[1]*.0085,-.066+n[2]*.0075],n,DARK);});
  // Feathered antennae sweep out and up like two little ferns.
  b.grid(5,2,(i,j)=>{const u=i/4,x=.009+.075*u,y=.014+.03*Math.sin(u*1.9),z=-.072-.055*Math.sin(u*2.2),w=(j?.5:-.5)*.036;return b.vert([s*(x-w*.45),y+w*.25,z-w*.85],[0,.9,-.4],[FEATHER[0]+(j?FEATHER[2]:0),FEATHER[1]+u*FEATHER[3]]);},s>0);
  for(let i=0;i<3;i++){const z=-.03+i*.018,out=[.062,.074,.066][i],reach=z+[-.034,.004,.05][i];
   b.grid(3,2,(k,j)=>{const [x,y,zz]=[[.014,-.022,z],[out*.72,-.012,mix(z,reach,.6)],[out,-.043,reach]][k];return b.vert([s*x,y,zz+(j?.004:-.004)*(k===2?.5:1)],[s*.5,.8,0],DARK);},s<0);}
 }
 return b.build();
}

/* ---------- materials ---------- */

const POSE=`
attribute vec4 aPart;attribute vec2 aLuna;attribute vec4 iPose;attribute vec4 iLook;varying vec4 vLook;varying float vWing;
vec3 wingAt=vec3(0.);
void poseWing(inout vec3 n){
 float kind=abs(aPart.z),side=sign(aPart.z),gold=step(2.5,iPose.w);
 wingAt=position;wingAt.xz+=aLuna*gold;vWing=min(1.,kind);vLook=iLook;
 if(kind<.5)return;
 vec3 hinge=vec3(aPart.x,.018,aPart.y);wingAt-=hinge;
 wingAt*=1.-.86*clamp(iLook.z-1.,0.,1.); // crumples when the silk closes
 float span=min(1.2,length(wingAt.xz)/.27),ph=iPose.x-aPart.w-(kind-1.)*.35;
 // Hindwings follow the forewings, and tips trail behind the roots.
 float ang=iPose.z+iPose.y*sin(ph)*(1.-.14*(kind-1.))-iPose.y*.42*cos(ph)*span*span,sweep=min(iLook.z,1.)*(kind<1.5?.62:-.12);
 float c=cos(sweep),s=side*sin(sweep);wingAt.xz=vec2(wingAt.x*c-wingAt.z*s,wingAt.x*s+wingAt.z*c);
 wingAt.y+=wingAt.z*.5*iPose.y*cos(ph)*vLook.w; // leading edge cuts the air first
 c=cos(ang);s=side*sin(ang);wingAt.xy=vec2(wingAt.x*c-wingAt.y*s,wingAt.x*s+wingAt.y*c);n.xy=vec2(n.x*c-n.y*s,n.x*s+n.y*c);
 wingAt+=hinge;
}`;
const TILE_UV=`#include <uv_vertex>
 vMapUv+=vec2(mod(iPose.w,2.)*${(TILE[0]/ATLAS).toFixed(4)},floor(iPose.w*.5)*${(TILE[1]/ATLAS).toFixed(4)})+vec2(aLuna.x*sign(aPart.z),aLuna.y)*step(2.5,iPose.w)*${(PX/ATLAS).toFixed(4)};`;
const LAMBERT='reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseContribution ) * ( 1.0 - F );';
function mothMaterial(map,ghost){
 const m=new T.MeshStandardMaterial({map,color:'#cdc3b8',roughness:.92,side:T.DoubleSide,alphaTest:.5,transparent:ghost,depthWrite:!ghost});
 m.onBeforeCompile=shader=>{
  shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>'+POSE).replace('#include <uv_vertex>',TILE_UV)
   .replace('#include <beginnormal_vertex>','#include <beginnormal_vertex>\nposeWing(objectNormal);').replace('#include <begin_vertex>','vec3 transformed=wingAt;');
  // Thin wings let light through from behind. A little of the candle they circle stays on
  // them, more with distance, so they read against dark walls without looking like lamps.
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec4 vLook;varying float vWing;')
   .replace('#include <lights_physical_pars_fragment>',T.ShaderChunk.lights_physical_pars_fragment.replace(LAMBERT,LAMBERT+'\nreflectedLight.directDiffuse+=vWing*.4*saturate(-dot(geometryNormal,directLight.direction))*directLight.color*BRDF_Lambert(material.diffuseContribution);'))
   .replace('#include <emissivemap_fragment>',`{
 vec3 lamp=mix(vec3(.5,.8,.86),vec3(1.,.64,.33),vLook.x);float away=length(vViewPosition),far=smoothstep(1.5,9.,away);
 float graze=pow(max(0.,1.-abs(dot(normal,normalize(vViewPosition)))),3.),edge=vWing*(1.-smoothstep(.52,.95,sampledDiffuseColor.a));
 totalEmissiveRadiance+=lamp*vLook.y*(diffuseColor.rgb*mix(.3,.75,far)+edge*mix(.12,.4,far)+graze*(1.-vWing*.6)*.22);
}`+(ghost?'\ndiffuseColor.a=.26*vLook.w;':''));
 };
 m.customProgramCacheKey=()=>'moth'+ghost;return m;
}
// Alpha follows the light, so the unlit corners of the quad do not count as glowing in render.js.
function haloMaterial(){return new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneFactor,blendSrcAlpha:T.OneFactor,blendDstAlpha:T.OneFactor,
 vertexShader:`varying vec2 vAt;varying vec3 vTint;void main(){vec4 c=modelViewMatrix*instanceMatrix*vec4(0.,0.,0.,1.);float d=length(c.xyz);
 // Far away the glow sits in front of the moth, never smaller than a glint and a little
 // stronger: across the hall it is what catches the eye. Close by it stays behind the wings.
 float far=smoothstep(1.5,6.,d);vAt=position.xy*2.;vTint=instanceColor*smoothstep(.3,1.6,d)*(1.+far*1.3);c.xyz*=1.-.3*far/d;c.xy+=position.xy*max(instanceMatrix[0][0],d*.045);gl_Position=projectionMatrix*c;}`,
 fragmentShader:`varying vec2 vAt;varying vec3 vTint;void main(){float r=max(0.,1.-length(vAt));vec3 c=vTint*(r*r*.55+pow(r,7.)*.6);gl_FragColor=vec4(c,clamp(max(c.r,max(c.g,c.b))*8.,0.,1.));
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`});}
function dustMaterial(){return new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{scale:{value:500}},
 vertexShader:`attribute vec4 aTint;attribute float aSize;uniform float scale;varying vec4 vTint;void main(){vTint=aTint;vec4 p=modelViewMatrix*vec4(position,1.);gl_PointSize=clamp(aSize*scale/max(.05,-p.z),1.,34.);gl_Position=projectionMatrix*p;}`,
 fragmentShader:`varying vec4 vTint;void main(){float r=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(vTint.rgb,vTint.a*(1.-smoothstep(.15,1.,r)));if(gl_FragColor.a<.01)discard;
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`});}
function cocoonMaterial(map){const m=new T.MeshStandardMaterial({map,color:'#fff6e0',emissive:'#8a7a5c',emissiveIntensity:.35,roughness:.7,alphaTest:.4,side:T.DoubleSide});
 // Wound from tail to head: everything past the current turn has not been spun yet.
 m.onBeforeCompile=s=>{s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute float iWrap;varying vec2 vSpun;').replace('#include <begin_vertex>','#include <begin_vertex>\nvSpun=vec2(position.z*.5+.5+.06*sin(atan(position.x,position.y)),iWrap);');
  s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec2 vSpun;').replace('#include <alphatest_fragment>','if(vSpun.x>vSpun.y)discard;\n#include <alphatest_fragment>');};
 m.customProgramCacheKey=()=>'moth-cocoon';return m;}

/* ---------- the swarm on screen ---------- */

const DUST=200,COCOONS=4,DUST_TINT=[[.78,.6,.4],[.8,.52,.34],[.82,.8,.74],[1,.84,.5]];
export function createMoths(scene,{seed=1,night=1}={}){
 const group=new T.Group();group.name='moths';scene.add(group);
 const map=paintAtlas(),n=PER_NIGHT,moth=mothGeometry(),trail=builder();addWings(trail,4,2,.5);addWings(trail,4,2,1);const ghosts=trail.build();
 const pose=new T.InstancedBufferAttribute(new Float32Array(n*4),4),look=new T.InstancedBufferAttribute(new Float32Array(n*4),4);
 for(const g of [moth,ghosts]){g.setAttribute('iPose',pose);g.setAttribute('iLook',look);}
 // Never raycast (silk and feet pass through), never culled as a block, and left out of the
 // SSAO normal pass, which knows nothing about flapping wings.
 const add=o=>{o.raycast=()=>{};o.frustumCulled=false;o.castShadow=o.receiveShadow=false;o.userData.noSSAO=true;group.add(o);return o;};
 const bodies=add(new T.InstancedMesh(moth,mothMaterial(map,false),n)),blurs=add(new T.InstancedMesh(ghosts,mothMaterial(map,true),n)),halos=add(new T.InstancedMesh(new T.PlaneGeometry(1,1),haloMaterial(),n));
 blurs.instanceMatrix=bodies.instanceMatrix;halos.instanceColor=new T.InstancedBufferAttribute(new Float32Array(n*3),3);blurs.renderOrder=1;halos.renderOrder=2;
 const shell=new T.SphereGeometry(1,10,7);shell.rotateX(Math.PI/2);{const uv=shell.attributes.uv;for(let i=0;i<uv.count;i++)uv.setXY(i,(2+uv.getX(i)*252)/ATLAS,(2*TILE[1]+2+uv.getY(i)*252)/ATLAS);}
 const wrap=new T.InstancedBufferAttribute(new Float32Array(COCOONS),1);shell.setAttribute('iWrap',wrap);const cocoons=add(new T.InstancedMesh(shell,cocoonMaterial(map),COCOONS));
 const dustGeo=new T.BufferGeometry(),dPos=new T.BufferAttribute(new Float32Array(DUST*3),3),dTint=new T.BufferAttribute(new Float32Array(DUST*4),4),dSize=new T.BufferAttribute(new Float32Array(DUST),1),dVel=new Float32Array(DUST*3),dLife=new Float32Array(DUST),dAlpha=new Float32Array(DUST);
 dustGeo.setAttribute('position',dPos).setAttribute('aTint',dTint).setAttribute('aSize',dSize);const dust=add(new T.Points(dustGeo,dustMaterial()));
 for(const a of [pose,look,wrap,bodies.instanceMatrix,halos.instanceMatrix,halos.instanceColor,cocoons.instanceMatrix,dPos,dTint,dSize])a.setUsage(T.DynamicDrawUsage);
 const matrix=new T.Matrix4(),scale=new T.Vector3(),spin=new T.Quaternion(),spun=new T.Quaternion(),axisZ=new T.Vector3(0,0,1),point=new T.Vector3(),NONE={};
 let swarm=createSwarm(seed,night),next=0,shed=0,clock=0,flare=0,alive=0;

 function mote(m,speed,size,life,alpha){const i=next;next=(next+1)%DUST;const a=Math.random()*6.28,y=Math.random()*2-1,r=Math.sqrt(1-y*y),k=speed*(.35+Math.random());
  dVel[i*3]=Math.cos(a)*r*k;dVel[i*3+1]=y*k+speed*.5;dVel[i*3+2]=Math.sin(a)*r*k;dPos.setXYZ(i,m.pos.x+Math.cos(a)*r*.1,m.pos.y+y*.07,m.pos.z+Math.sin(a)*r*.1);
  const c=DUST_TINT[m.species],dim=(.55+Math.random()*.45)*(m.warmth<.5?.8:1);dTint.setXYZW(i,c[0]*dim,c[1]*dim,c[2]*dim,0);dSize.setX(i,size*(.6+Math.random()*.9));dLife[i]=life*(.7+Math.random()*.6);dAlpha[i]=alpha;}
 function driftDust(dt){alive=0;const drag=Math.exp(-dt*3.2);
  for(let i=0;i<DUST;i++){if(dLife[i]<=0)continue;dLife[i]-=dt;alive++;const j=i*3;dVel[j]*=drag;dVel[j+2]*=drag;dVel[j+1]=dVel[j+1]*drag-dt*.42; // terminal fall of about .13 m/s
   dPos.setXYZ(i,dPos.getX(i)+(dVel[j]+.05*Math.sin(clock*1.7+i))*dt,dPos.getY(i)+dVel[j+1]*dt,dPos.getZ(i)+(dVel[j+2]+.05*Math.cos(clock*1.3+i))*dt);dTint.setW(i,dAlpha[i]*clamp01(dLife[i]*1.3));}
  dust.visible=alive>0;if(alive)dPos.needsUpdate=dTint.needsUpdate=dSize.needsUpdate=true;}

 function draw(t,reduced){
  // One breath every two bars of the song (110 BPM), so the house seems to breathe with it.
  const breath=t*Math.PI*2*110/60/8;let k=0,h=0,w=0;
  for(const m of swarm.moths){
   if(m.state==='gone')continue;
   const end=m.state==='caught',u=m.u,shrink=end?1-smooth((u-.72)/.28):1;spun.copy(m.quat);
   if(end)spun.multiply(spin.setFromAxisAngle(axisZ,smooth(u*1.15)*(reduced?3:26)));
   point.copy(m.pos);if(!end&&m.state!=='rest')point.y-=.014*Math.sin(m.phase)*m.beat;
   const s=m.scale*(end?mix(1,.9,smooth(u*3)):1)*shrink;matrix.compose(point,spun,scale.setScalar(Math.max(1e-4,s)));
   bodies.instanceMatrix.array.set(matrix.elements,k*16);pose.setXYZW(k,m.phase,m.beat,m.lift,m.species);look.setXYZW(k,m.warmth,(m.golden?1.5:1)*(1+flare*.8),m.fold,m.blur);k++;
   if(end&&w<COCOONS&&u>.08){const r=smooth((u-.08)/.3);matrix.compose(point,spun,scale.set(.05*r,.046*r,.125).multiplyScalar(m.scale*shrink+1e-4));cocoons.instanceMatrix.array.set(matrix.elements,w*16);wrap.setX(w++,smooth((u-.08)/.5)*1.1);}
   const light=(.1+.035*Math.sin(breath+m.index*.35))*(m.golden?2.4:1)*(1+flare*2.2)*(end?1-u:1);
   matrix.compose(point,spun.identity(),scale.setScalar((m.golden?1.4:.85)*(1+.06*Math.sin(breath+m.index*.35))));halos.instanceMatrix.array.set(matrix.elements,h*16);
   halos.instanceColor.setXYZ(h++,light*mix(.55,1,m.warmth),light*mix(.86,.68,m.warmth),light*mix(.95,.34,m.warmth));
  }
  bodies.count=blurs.count=k;halos.count=h;cocoons.count=w;bodies.visible=blurs.visible=halos.visible=k>0;cocoons.visible=w>0;
  for(const a of [pose,look,bodies.instanceMatrix,halos.instanceMatrix,halos.instanceColor])a.needsUpdate=true;if(w)wrap.needsUpdate=cocoons.instanceMatrix.needsUpdate=true;
 }
 function resize(renderer,_,camera){dust.material.uniforms.scale.value=renderer.domElement.height*camera.projectionMatrix.elements[5]*.5;}
 dust.onBeforeRender=resize;

 const api={
  // seed: dailySeed(date), so everyone hunts the same moths today. night: 1 upwards, more nervous each time.
  reset(seed,night=1,gold=GOLDEN){swarm=createSwarm(seed,night,gold);dLife.fill(0);dTint.array.fill(0);flare=0;draw(0,false);},
  // Call once per frame. playerPos: the spider's eyes, or null when nobody is hunting (intro,
  // ending). silkFrom/silkTo only while a line is being shot. Returns the moths caught this
  // frame ({id,zone,golden,pos,by:'touch'|'silk'}); the array is reused, so read it at once.
  update(dt,t,playerPos=null,{silkFrom=null,silkTo=null,reduced=false}=NONE){
   clock+=dt;flare=Math.max(0,flare-dt*.3);const caught=swarm.step(dt,playerPos,silkFrom,silkTo);
   // A soft cloud of wing dust hangs for a moment while the finer scales drift down.
   for(const m of caught){for(let i=0;i<9;i++)mote(m,.45,.075,.75,.2);for(let i=0;i<(m.golden?60:42);i++)mote(m,m.golden?1.2:.85,.011,2,.85);}
   if((shed-=dt)<0){shed=.14;for(const m of swarm.moths)if(m.golden&&m.state!=='caught'&&m.state!=='gone'&&(m.state!=='rest'||clock%1<.3))mote(m,.14,.013,1.7,.85);}
   driftDust(dt);draw(t,reduced);return caught;
  },
  // "Sense the thread" can call this: every glow swells for about three seconds.
  flare(){flare=1;},
  nearest(pos){return swarm.nearest(pos);},
  positions(){return swarm.moths.filter(m=>m.state!=='caught'&&m.state!=='gone').map(m=>m.pos);},
  get remaining(){return swarm.remaining;},total:PER_NIGHT,group
 };
 draw(0,false);return api;
}
