import * as T from './vendor/three.module.js';
import {RoomEnvironment} from './vendor/addons/environments/RoomEnvironment.js';
import {makeWorld} from './world.js?v=19';
import {ClipMusic} from './music.js?v=19';
import {Solids,mansionSolids,furnitureSolids,bedSolids} from './solids.js?v=19';
import {Crawler,HEIGHT,SILK_RANGE,ZIP_SPEED} from './crawler.js?v=19';
import {createLegs} from './legs.js?v=19';
import {createSilk} from './silk.js?v=19';
import {createInput} from './input.js?v=19';
import {createPipeline} from './render.js?v=19';
import {createHud,showEnding,showDeeds} from './hud.js?v=19';
import {onProgress} from './progress.js?v=19';
import {createNight} from './night.js?v=19';
import {bindSettings} from './settings.js?v=19';
import {Sfx} from './sfx.js?v=19';
import {CYCLE_SECONDS,NODES,HOME,createState,connect,birdBlocking,canFinish,formatTime,createSilkSupply,useSilk,refillSilk} from './rules.js?v=19';
const $=s=>document.querySelector(s),canvas=$('#world'),state=createState(),music=new ClipMusic(),sfx=new Sfx(),coarse=matchMedia('(pointer:coarse)').matches;
const settings={steady:matchMedia('(prefers-reduced-motion:reduce)').matches,effects:true,capture:true,sensitivity:1},reduced=()=>settings.steady,hud=createHud({reduced}),toast=hud.toast;

// ------------------------------------------------------------------ renderer
let renderer;
try{renderer=new T.WebGLRenderer({canvas,antialias:false,powerPreference:'high-performance'});}catch(e){$('#error').hidden=false;$('#intro').hidden=true;throw e}
renderer.outputColorSpace=T.SRGBColorSpace;renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=.95;
const scene=new T.Scene();scene.background=new T.Color('#172524');scene.fog=new T.FogExp2('#172122',.018);
// A tall phone would see a corridor through a fixed vertical angle, so keep some width.
const baseFov=()=>{const a=innerWidth/innerHeight;return Math.max(68,Math.min(88,2*Math.atan(Math.tan(.47)/a)*180/Math.PI));};
let FOV=baseFov();const camera=new T.PerspectiveCamera(FOV,innerWidth/innerHeight,.02,85);camera.rotation.order='YXZ';scene.add(camera);const pmrem=new T.PMREMGenerator(renderer);const room=new RoomEnvironment();scene.environment=pmrem.fromScene(room,.04).texture;scene.environmentIntensity=.19;room.dispose();pmrem.dispose();
const pipeline=createPipeline(renderer,scene,camera,{coarse,reduced}),effects=pipeline.effects;
scene.add(new T.HemisphereLight('#9aaeb1','#37271e',.2));const moonLight=new T.DirectionalLight('#9bbdce',.5);moonLight.position.set(10,16,-12);scene.add(moonLight);
const chandelier=new T.PointLight('#ffcb8d',85,25,1.6);chandelier.position.set(0,7,0);scene.add(chandelier);
const fireplace=new T.PointLight('#ffa05e',65,13,1.5);fireplace.position.set(9,1.6,-.6);scene.add(fireplace);
const stageLight=new T.SpotLight('#eedab5',145,30,.88,.5,1.35);stageLight.position.set(-4,7,0);stageLight.target.position.set(0,2,-7);stageLight.castShadow=true;stageLight.shadow.mapSize.set(1024,1024);stageLight.shadow.bias=-.0006;scene.add(stageLight,stageLight.target);
const rim=new T.PointLight('#bea682',24,11,1.8);rim.position.set(3,4,-9);scene.add(rim);
const gardenLight=new T.PointLight('#8acbd1',120,26,1.5);gardenLight.position.set(1,7,-22);scene.add(gardenLight);
const world=await makeWorld(scene).catch(e=>{$('#error-message').textContent='The mansion could not be built. Reload to try again.';$('#error').hidden=false;throw e;});scene.traverse(o=>{if(o.isMesh){o.receiveShadow=true;o.castShadow=!o.material.transparent&&!o.userData.noCast;}});

// -------------------------------------------------------------------- player
const SPAWN=[-1,0,9],solids=new Solids([...mansionSolids(),...furnitureSolids(),...world.solids]),crawler=new Crawler(solids),legs=createLegs(scene,solids),silk=createSilk(scene);
legs.visible=false;
const view={pitch:.03,dip:0,dipSpeed:0,stride:0,fov:FOV},checkpoint=new T.Vector3(...SPAWN),home=new T.Vector3(...HOME),nodeAt=NODES.map(n=>new T.Vector3(...n.pos));
let supply=createSilkSupply(),stale=true,last=performance.now(),demo=0,travel=null,aim=null,line=null,target=null,prey=null,senseUntil=0,reunionStart=0,blackout=null,crow=false,ending=null,slow=0;
const direction=new T.Vector3(),projected=new T.Vector3(),basis=new T.Matrix4(),pitchTurn=new T.Quaternion(),X=new T.Vector3(1,0,0),back=new T.Vector3(),spinneret=new T.Vector3();
const current=()=>NODES[state.collected.length],playing=()=>state.phase==='playing';
const night=createNight({scene,world,solids,crawler,hud,sfx,reduced,touch:coarse,
 onReward(strength){if(!reduced())effects.flash=Math.max(effects.flash,strength*.5);navigator.vibrate?.(strength>.9?[12,30,18]:10);},
 // Time holds its breath for the best moments.
 onThrill(seconds){if(!reduced())slow=Math.max(slow,seconds);},onSilk:s=>silk.dye(s.color),
 onCaught(){slow=0;navigator.vibrate?.(60);dropLine();if(travel){silk.release(travel.strand);travel=null;}blackout={time:0,done:false,action(){returnToThread();toast('She got you. Freeze when she stares, and leap aside when she crouches.',4800);}};}});
const input=createInput(canvas,{playing,onShoot:shoot,onKey:key,
 onLook(yaw,pitch){aim=null;crawler.look(yaw);view.pitch=Math.max(-1.45,Math.min(1.45,view.pitch+pitch));},
 // The confirm button of a controller presses whatever the screen offers first.
 onConfirm(){[...document.querySelectorAll('button.primary')].find(b=>!b.disabled&&b.getClientRects().length)?.click();},
 onLockLost(){if(playing())pause();}});

silk.dye(night.deeds.silk.color);bindSettings(settings,v=>{input.settings.sensitivity=v.sensitivity;input.settings.capture=v.capture;sfx.setMuted(!v.effects);});$('#capture-setting').hidden=!input.lockable;

// Turn smoothly towards a point, on whatever surface the spider is standing.
function aimAt(point,duration=1){const {yaw,pitch}=crawler.anglesTo(point);aim={time:0,duration,yaw,done:0,from:view.pitch,to:Math.max(-.9,Math.min(.9,pitch))};}
function stepAim(dt){if(!aim)return;aim.time+=dt;const u=Math.min(1,aim.time/aim.duration),e=u*u*(3-2*u);crawler.look(aim.yaw*(e-aim.done));aim.done=e;view.pitch=aim.from+(aim.to-aim.from)*e;if(u===1)aim=null;}
function tail(out){return out.copy(crawler.eye).addScaledVector(crawler.up,-.17).addScaledVector(crawler.forward,.1);}

function shoot(ndc){
 if(!playing()||travel||blackout)return;
 direction.set(ndc?.x||0,ndc?.y||0,.5).unproject(camera).sub(camera.position).normalize();
 // Fingers are blunter than a crosshair, so a tap near a moth counts as a tap on it.
 const moth=night.prey(crawler.eye,direction,coarse?.12:.06,SILK_RANGE);if(moth)direction.copy(moth).sub(crawler.eye).normalize();
 const hit=crawler.aim(direction);if(!hit&&!moth){toast(crawler.aim(direction,60)?'Too far for one line. Get a little closer.':'Nothing there to hold a thread.',1600);return;}
 if(!useSilk(supply)){toast('Out of silk. Moths refill it, and so does standing still.',1700);sfx.ui();return;}
 if(line)silk.settle(line);sfx.silkShoot();night.shoot(crawler.eye,hit?hit.point:moth);
 if(!hit){line=null;silk.open(tail(spinneret),moth,{life:1.6,wave:.08});return;}
 aim=null;crawler.shoot(hit);sfx.silkZip(true);line=silk.open(tail(spinneret),hit.point,{live:true,life:7,wave:.06});
}
function dropLine(){sfx.silkZip(false);if(line){silk.settle(line);line=null;}}

// ----------------------------------------------------------------- game flow
function setPhase(phase){state.phase=phase;music.setPhase(phase);document.body.dataset.phase=phase;document.body.classList.toggle('playing',phase==='playing');$('#intro').hidden=phase!=='intro';$('#intro-footer').hidden=phase!=='intro';$('#hud').hidden=phase!=='playing';$('#pause').hidden=phase!=='playing';$('#pause-screen').hidden=phase!=='paused';$('#ending').hidden=phase!=='won';$('header').inert=phase==='paused'||phase==='won';legs.visible=phase==='playing'||phase==='paused';sfx.setPaused(phase==='paused');stale=true;input.reset();if(phase!=='playing')input.unlock();report();}
function navigationTarget(){const n=current(),z=crawler.pos.z;if(n?.id==='garden'&&z> -11.4)return {pos:new T.Vector3(4,.6,-11),name:'Exit to the garden'};if(n?.id==='window'&&z< -11.4)return {pos:new T.Vector3(4,.6,-10),name:'Return to the hall'};return {pos:n?nodeAt[state.collected.length]:home,name:n?n.name:'Reunion'};}
function updateObjective(){const n=current();$('#objective').textContent=n?n.title:'You are no longer alone.';$('#subobjective').textContent=n?n.hint:'The other spider is waiting on the windowsill.';$('#area').textContent=n?n.area:'04 / THE REUNION';$('#count').textContent=`${state.collected.length} / 3`;hud.speak();document.querySelectorAll('.progress i').forEach((el,i)=>el.classList.toggle('done',i<state.collected.length));world.companion.visible=state.collected.length===3;world.greet(0);}
function start(){
 sfx.unlock();sfx.ui();dropLine();senseUntil=0;ending=null;showEnding.token=null;state.elapsed=0;state.collected=[];state.rescues=0;slow=0;supply=createSilkSupply();silk.clear();line=null;blackout=null;effects.fade=0;
 crawler.teleport(...SPAWN);legs.reset();checkpoint.set(...SPAWN);view.pitch=.03;travel=null;aim=null;night.begin();updateObjective();setPhase('playing');input.lock();clearControls();music.start();
 toast(night.opening()||`You are the spider. Walk up any wall, or ${coarse?'tap it':'click'} to shoot silk and fly to it.`,5500);
}
// On a short touch screen the video would sit on top of the Silk and Jump buttons.
// On a short phone the video would sit on the buttons; the song plays on without the picture.
function clearControls(){if(coarse&&innerHeight<700)music.setPanelVisible(false);}
clearControls();
function pause(){if(playing()){setPhase('paused');$('#tonight-mood').textContent=night.mood.name?`Night ${night.number}. ${night.mood.name}. ${night.mood.say}`:'';showDeeds(night.deeds,s=>silk.dye(s.color));$('#resume').focus({preventScroll:true});}}
function resume(){sfx.unlock();setPhase('playing');input.lock();}
$('#start').onclick=start;$('#restart').onclick=start;$('#again').onclick=start;$('#pause').onclick=pause;$('#resume').onclick=resume;
$('#sound').onclick=()=>music.toggle();$('#sense').onclick=sense;$('#interact').onclick=interact;
$('#share').onclick=async()=>{const text=night.share('');if(coarse&&navigator.share){try{await navigator.share({text,url:location.origin});return;}catch(e){if(e.name==='AbortError')return;}}
 const url=new URL('https://twitter.com/intent/tweet');url.searchParams.set('text',text);url.searchParams.set('url',location.origin);window.open(url.toString(),'_blank','noopener,noreferrer');};
// Returns true when the key was a command, so movement ignores it.
function key(code){
 if(code==='Escape'){if(playing())pause();else if(state.phase==='paused')resume();return true;}
 if(code==='KeyV'){$('#video-toggle').click();return true;}if(code==='KeyN'){music.toggle();return true;}
 if(!playing())return false;
 if(code==='KeyE'){interact();return true;}if(code==='KeyQ'){sense();return true;}if(code==='KeyF'){shoot(null);return true;}
 return false;}
function sense(){if(!playing())return;senseUntil=state.elapsed+8;const n=current(),to=navigationTarget().pos;aimAt(to);silk.open(tail(spinneret),to,{life:3.2,opacity:.4,wave:.09,sag:.2});const moth=night.sense(),near=moth&&moth.distance<14?` A ${moth.golden?'golden ':''}moth flutters ${Math.ceil(moth.distance)} m away.`:'';sfx.ui();toast((n?`Follow the glow: ${n.name.toLowerCase()}.`:'She is nearby. Follow the thread to the windowsill.')+near);}
function distanceToTarget(){return crawler.pos.distanceTo(current()?nodeAt[state.collected.length]:home);}
function canInteract(){if(!playing()||travel||blackout)return false;const n=current(),p=crawler.pos;return n?distanceToTarget()<=n.range&&(n.id!=='garden'||p.z< -8)&&(n.id!=='window'||(p.z> -5&&p.x>0)):canFinish(state,distanceToTarget());}
function interact(){if(!canInteract())return;const n=current();if(!n){dropLine();reunionStart=demo;ending=night.finish(state.elapsed);sfx.reunion();setPhase('reunion');return}
 if(n.id==='window'&&birdBlocking(music.clock(state.elapsed))){toast('The bird is on the windowsill. Wait a moment.');return}
 const from=crawler.body.clone(),to=new T.Vector3(...n.land),end=nodeAt[state.collected.length],mid=from.clone().lerp(to,.5);mid.y=Math.min(9,Math.max(from.y,to.y)+2.5);
 dropLine();const strand=silk.open(tail(spinneret).clone(),end,{permanent:true,opacity:.6,wave:.08,bend:new T.Vector3(0,mid.y-(from.y+end.y)/2,0)});
 crawler.zip=null;crawler.attached=false;aimAt(end,1.2);travel={strand,curve:new T.CatmullRomCurve3([from,mid,to.clone().setY(to.y+HEIGHT)]),time:0,duration:reduced()?1.3:Math.min(3.2,1.2+from.distanceTo(to)*.13),id:n.id,to};sfx.silkShoot();sfx.silkZip(true);toast('Your thread reached the other side.',3000);
}
function returnToThread(){state.rescues++;dropLine();crawler.teleport(checkpoint.x,checkpoint.y,checkpoint.z);legs.reset();view.pitch=0;aimAt(navigationTarget().pos,.01);night.spare(3);}
function won(){setPhase('won');$('#night-label').textContent=`NIGHT ${night.number} · YOU FOUND EACH OTHER`;
 showEnding(ending.result,{...ending,reduced:reduced(),onRow:()=>sfx.ui(),onRank(rank,record){if(record)sfx.record();else sfx.collect(3);$('#again').focus({preventScroll:true});}});}
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()});

// ------------------------------------------------------------------- the loop
function stepTravel(dt){travel.time+=dt;const t=Math.min(1,travel.time/travel.duration),e=t*t*(3-2*t);back.copy(crawler.body);travel.curve.getPoint(e,crawler.body);crawler.velocity.copy(crawler.body).sub(back).divideScalar(Math.max(dt,.001));crawler.settle();
 if(t<1)return;const {id,to}=travel;checkpoint.copy(to);crawler.teleport(to.x,to.y,to.z,Math.atan2(-crawler.forward.x,-crawler.forward.z));legs.reset();connect(state,id);travel=null;sfx.silkZip(false);sfx.thread(night.thread());updateObjective();aimAt(navigationTarget().pos,1.4);toast(state.collected.length===3?'Three threads connected. She is on the windowsill. Finish now, or hunt a little longer.':`Thread ${state.collected.length} of 3 connected.`,4500);night.spare(3);}
function stepPlayer(dt){
 const wish=input.read();wish.steady=reduced();stepAim(dt);
 if(blackout){blackout.time+=dt;const u=blackout.time/.3;effects.fade=u<1?u:Math.max(0,1-(u-1)/1.8);if(u>=1&&!blackout.done){blackout.done=true;blackout.action();}if(u>=2.8)blackout=null;if(u<1)return;}
 if(travel){stepTravel(dt);return;}
 const floating=crawler.dragline;
 for(const e of crawler.step(dt,wish)){
  if(e.type==='land'){view.dipSpeed-=(.5+e.force*1.6)*(reduced()?.3:1);dropLine();sfx.land(e.force);night.thump(e.force);if(e.surface==='water')world.garden.disturb(crawler.pos.x,crawler.pos.z,.6+e.force);}
  if(e.type==='arrive')sfx.silkAttach();if(e.type==='release')dropLine();if(e.type==='jump')sfx.jump();
 }
 if(crawler.dragline&&!floating)sfx.silkShoot();
 if(line)silk.follow(line,tail(spinneret));
 refillSilk(supply,dt*night.mood.silk,crawler.attached);
 // The fire pushes back before it can hurt.
 if(crawler.pos.x>10.35&&crawler.pos.y<1.9&&Math.abs(crawler.pos.z+.6)<1.45){crawler.zip=null;dropLine();crawler.attached=false;crawler.airTime=0;crawler.velocity.set(-5,3.4,0);toast('Too hot!',1200);}
 if(crawler.pos.y< -3){returnToThread();toast('Your safety thread brought you back.');}
}
// What the house sounds and looks like from here.
let mix=0;const near=(x,y,z,radius)=>Math.max(0,1-Math.hypot(crawler.pos.x-x,crawler.pos.y-y,crawler.pos.z-z)/radius);
function ambience(dt){
 const live=playing(),danger=live?night.danger:0,rush=live?(crawler.zip||travel?Math.min(1,crawler.velocity.length()/ZIP_SPEED):crawler.attached?0:Math.min(.5,crawler.velocity.length()/20)):0,outside=Math.max(0,Math.min(1,(-9.5-crawler.pos.z)/4));
 effects.danger=danger;effects.speed=live&&(crawler.zip||travel)?rush*.8:0;effects.focus=live&&senseUntil-state.elapsed>6.2?.7:0;
 sfx.update(dt,{fire:near(10.4,.8,-.6,8),garden:outside,water:near(-2,0,-21,8),cat:live?night.purr:0,danger,speed:rush});
 if(live&&world.bird.visible&&!crow&&crawler.pos.distanceTo(world.bird.position)<18)sfx.crow();crow=world.bird.visible;
 if((mix-=dt)<0){mix=.25;sfx.setMusicPlaying(music.running);music.setPresence(near(0,2,-7,26)*(1-.35*outside));}
}
function placeCamera(dt){
 const speed=crawler.attached?crawler.speed:0;view.stride+=speed*dt;
 view.dipSpeed+=(-view.dip*190-view.dipSpeed*19)*dt;view.dip+=view.dipSpeed*dt;
 const bob=reduced()?0:Math.sin(view.stride*7.5)*.007*Math.min(1,speed/3),sway=reduced()?0:Math.sin(view.stride*3.75)*.006*Math.min(1,speed/3);
 camera.position.copy(crawler.eye).addScaledVector(crawler.up,Math.max(-.12,view.dip*.1)+bob).addScaledVector(crawler.right,sway);
 basis.makeBasis(crawler.right,crawler.up,back.copy(crawler.forward).negate());camera.quaternion.setFromRotationMatrix(basis).multiply(pitchTurn.setFromAxisAngle(X,view.pitch));
 const rush=reduced()?0:crawler.zip?15:Math.max(0,crawler.velocity.length()-3.3)*2.1,fov=FOV+Math.min(16,rush);view.fov+=(fov-view.fov)*(1-Math.exp(-7*dt));if(Math.abs(camera.fov-view.fov)>.02){camera.fov=view.fov;camera.updateProjectionMatrix();}
}
function report(){$('#game-state').textContent=JSON.stringify({phase:state.phase,collected:state.collected,position:crawler.pos.toArray().map(n=>+n.toFixed(2)),up:crawler.up.toArray().map(n=>+n.toFixed(2)),attached:crawler.attached,elapsed:Math.round(state.elapsed),travel:!!travel,canInteract:canInteract(),rescues:state.rescues,silk:+supply.amount.toFixed(1),night:night.number,score:night.score.points,moths:night.score.moths,cat:night.cat.state});}
function updateHUD(){music.report();const n=current(),nav=navigationTarget(),dist=crawler.pos.distanceTo(nav.pos);projected.copy(nav.pos).applyMatrix4(camera.matrixWorldInverse);const behind=projected.z>0,side=projected.x;projected.copy(nav.pos).project(camera);
 let sx=(projected.x*.5+.5)*innerWidth,sy=(-projected.y*.5+.5)*innerHeight;if(behind){sx=side<0?20:innerWidth-20;sy=innerHeight*.48;}sx=Math.max(75,Math.min(innerWidth-75,sx));sy=Math.max(180,Math.min(innerHeight-180,sy));
 const mark=$('#waypoint');mark.style.left=`${sx}px`;mark.style.top=`${sy}px`;mark.style.opacity=senseUntil>state.elapsed?'1':'.72';$('#waypoint span').textContent=behind?(side<0?'‹':'›'):'◇';$('#distance').textContent=`${nav.name} · ${Math.ceil(dist)} m`;
 $('#interact').hidden=!canInteract();$('#action-label').textContent=n?(n.id==='window'&&birdBlocking(music.clock(state.elapsed))?'Wait for the bird to pass':'Weave and cross'):'Find the other spider';
 const clock=Math.min(CYCLE_SECONDS,state.elapsed);$('#cycle-label').textContent=night.chorus?'THE LAST CHORUS':clock<CYCLE_SECONDS?'UNTIL THE SONG ENDS':'THE SONG IS OVER';document.body.classList.toggle('chorus',night.chorus);$('#clock').textContent=`${formatTime(clock)} / 3:49`;$('#cycle-fill').style.width=`${clock/CYCLE_SECONDS*100}%`;
 camera.getWorldDirection(direction);prey=travel?null:night.prey(crawler.eye,direction,.06,SILK_RANGE);target=travel||crawler.zip?null:crawler.aim(direction);$('.crosshair').classList.toggle('ready',!!target);$('.crosshair').classList.toggle('prey',!!prey);report();}
const scenery=dt=>({dt,camera,reduced:reduced()});
function foot(at,side){sfx.step({surface:crawler.surface,speed:crawler.speed/5.4,pan:side*.35});if(crawler.surface==='water')world.garden.disturb(at.x,at.z,.45);}
let frameCount=0,fpsFrames=0,fpsTime=performance.now();
function frame(now){requestAnimationFrame(frame);const elapsed=now-last;let dt=Math.max(0,Math.min(.05,elapsed/1000));last=now;
 input.poll(dt);
 // A paused house does not need to be drawn sixty times a second.
 if(state.phase==='paused'&&!stale){sfx.update(dt);return;}stale=false;
 if(slow>0){slow-=dt;dt*=.3;}
 fpsFrames++;if(now-fpsTime>1000){canvas.dataset.fps=String(Math.round(fpsFrames*1000/(now-fpsTime)));fpsFrames=0;fpsTime=now;}demo+=dt;
 if(playing()){state.elapsed+=dt;stepPlayer(dt);if(playing())night.step(dt,demo,state.elapsed,supply);world.update(music.clock(state.elapsed),state.collected.length,scenery(dt));placeCamera(dt);legs.update(dt,crawler,{line:crawler.zip?.point||null,onStep:foot});silk.update(dt,demo);hud.update(dt,{...night.hud(),silk:supply.amount});pipeline.sample(elapsed);}
 else if(state.phase==='reunion'||state.phase==='won'){night.idle(dt,demo);world.update(music.clock(state.elapsed+demo-reunionStart),3,scenery(dt));silk.update(dt,demo);camera.position.lerp(back.set(9.1,4.55,6.2),Math.min(1,dt*2));camera.up.set(0,1,0);camera.lookAt(10,4.2,7);world.greet(demo-reunionStart);if(state.phase==='reunion'&&demo-reunionStart>3.8)won();}
 else if(state.phase==='intro'){night.idle(dt,demo);world.update(demo,0,scenery(dt));camera.position.set(2+Math.sin(demo*.08)*.4,1.25,9.7);camera.lookAt(-1,4.2,-5.3);}
 ambience(dt);const {flicker}=world.interior;fireplace.intensity=65*flicker.fire;chandelier.intensity=85*flicker.chandelier;pipeline.render(dt);if(playing()&&++frameCount%3===0)updateHUD();}
function resize(){FOV=view.fov=baseFov();camera.fov=FOV;camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();pipeline.setSize(innerWidth,innerHeight);stale=true;input.reset();if(playing())clearControls();}window.addEventListener('resize',resize);
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();pause();$('#error-message').textContent='The graphics connection was lost. Reopen the mansion to continue.';$('#error').hidden=false});
onProgress(p=>{const b=$('#start');if(!b.disabled)return;b.style.setProperty('--loaded',p);b.firstElementChild.textContent=p<1?`Preparing the mansion ${Math.round(p*100)}%`:'Lighting the candles';});
world.ready.then(async()=>{solids.add(bedSolids(world.bedField()));await pipeline.compile();$('#start').disabled=false;$('#start span:first-child').textContent='Enter the mansion';}).catch(e=>{console.error(e);$('#error-message').textContent='The characters could not load. Reload to try again.';$('#error').hidden=false;});{const best=night.greeting();if(best)$('#tonight').textContent=best;}
updateObjective();setPhase('intro');requestAnimationFrame(frame);
