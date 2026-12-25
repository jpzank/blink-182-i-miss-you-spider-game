import * as T from './vendor/three.module.js';
import {EffectComposer} from './vendor/addons/postprocessing/EffectComposer.js';
import {RenderPass} from './vendor/addons/postprocessing/RenderPass.js';
import {SSAOPass} from './vendor/addons/postprocessing/SSAOPass.js';
import {OutputPass} from './vendor/addons/postprocessing/OutputPass.js';
import {RoomEnvironment} from './vendor/addons/environments/RoomEnvironment.js';
import {makeWorld} from './world.js?v=9';
import {ClipMusic} from './music.js?v=7';
import {Solids,mansionSolids,furnitureSolids,bedSolids} from './solids.js?v=9';
import {Crawler,HEIGHT} from './crawler.js?v=9';
import {createLegs} from './legs.js?v=9';
import {createSilk} from './silk.js?v=9';
import {createInput} from './input.js?v=9';
import {NODES,HOME,createState,connect,cycleAt,birdBlocking,canFinish,formatTime,createSilkSupply,useSilk,refillSilk} from './rules.js?v=9';
const $=s=>document.querySelector(s),canvas=$('#world'),state=createState(),music=new ClipMusic();

// ------------------------------------------------------------------ renderer
let renderer;
try{renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});}catch(e){$('#error').hidden=false;$('#intro').hidden=true;throw e}
renderer.setPixelRatio(Math.min(devicePixelRatio,matchMedia('(pointer:coarse)').matches?1.4:1.8));renderer.setSize(innerWidth,innerHeight);renderer.outputColorSpace=T.SRGBColorSpace;renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=.95;
const scene=new T.Scene();scene.background=new T.Color('#172524');scene.fog=new T.FogExp2('#172122',.018);
const FOV=68,camera=new T.PerspectiveCamera(FOV,innerWidth/innerHeight,.02,85);camera.rotation.order='YXZ';scene.add(camera);const pmrem=new T.PMREMGenerator(renderer);const room=new RoomEnvironment();scene.environment=pmrem.fromScene(room,.04).texture;scene.environmentIntensity=.19;room.dispose();pmrem.dispose();
const composer=new EffectComposer(renderer);const ssao=new SSAOPass(scene,camera,innerWidth,innerHeight,16);ssao.kernelRadius=.5;ssao.minDistance=.001;ssao.maxDistance=.065;{const hide=ssao._overrideVisibility.bind(ssao);ssao._overrideVisibility=()=>{hide();scene.traverse(o=>{if(o.userData.noSSAO&&o.visible){o.visible=false;ssao._visibilityCache.push(o);}});};}composer.addPass(new RenderPass(scene,camera));composer.addPass(ssao);composer.addPass(new OutputPass());
scene.add(new T.HemisphereLight('#9aaeb1','#37271e',.2));const moonLight=new T.DirectionalLight('#9bbdce',.5);moonLight.position.set(10,16,-12);scene.add(moonLight);
const chandelier=new T.PointLight('#ffcb8d',85,25,1.6);chandelier.position.set(0,7,0);scene.add(chandelier);
const fireplace=new T.PointLight('#ffa05e',65,13,1.5);fireplace.position.set(9,1.6,-.6);scene.add(fireplace);
const stageLight=new T.SpotLight('#eedab5',145,30,.88,.5,1.35);stageLight.position.set(-4,7,0);stageLight.target.position.set(0,2,-7);stageLight.castShadow=true;stageLight.shadow.mapSize.set(1024,1024);stageLight.shadow.bias=-.0006;scene.add(stageLight,stageLight.target);
const rim=new T.PointLight('#bea682',24,11,1.8);rim.position.set(3,4,-9);scene.add(rim);
const gardenLight=new T.PointLight('#8acbd1',120,26,1.5);gardenLight.position.set(1,7,-22);scene.add(gardenLight);
const world=makeWorld(scene);scene.traverse(o=>{if(o.isMesh){o.receiveShadow=true;o.castShadow=!o.material.transparent&&!o.userData.noCast;}});

// -------------------------------------------------------------------- player
const SPAWN=[-1,0,9],solids=new Solids([...mansionSolids(),...furnitureSolids()]),crawler=new Crawler(solids),legs=createLegs(scene,solids),silk=createSilk(scene);
legs.visible=false;
const view={pitch:.03,dip:0,dipSpeed:0,stride:0,fov:FOV},checkpoint=new T.Vector3(...SPAWN),home=new T.Vector3(...HOME),nodeAt=NODES.map(n=>new T.Vector3(...n.pos));
let supply=createSilkSupply(),last=performance.now(),demo=0,travel=null,aim=null,line=null,target=null,senseUntil=0,toastTimer=null,cooldown=0,finishedTime=0,reunionStart=0,steady=matchMedia('(prefers-reduced-motion:reduce)').matches;
$('#steady').checked=steady;
const reduced=()=>steady,direction=new T.Vector3(),projected=new T.Vector3(),basis=new T.Matrix4(),pitchTurn=new T.Quaternion(),X=new T.Vector3(1,0,0),back=new T.Vector3(),spinneret=new T.Vector3();
const current=()=>NODES[state.collected.length],playing=()=>state.phase==='playing';
const input=createInput(canvas,{playing,onShoot:shoot,onKey:key,
 onLook(yaw,pitch){aim=null;crawler.look(yaw);view.pitch=Math.max(-1.45,Math.min(1.45,view.pitch+pitch));},
 onLockLost(){if(playing())pause();}});

// Turn smoothly towards a point, on whatever surface the spider is standing.
function aimAt(point,duration=1){const {yaw,pitch}=crawler.anglesTo(point);aim={time:0,duration,yaw,done:0,from:view.pitch,to:Math.max(-.9,Math.min(.9,pitch))};}
function stepAim(dt){if(!aim)return;aim.time+=dt;const u=Math.min(1,aim.time/aim.duration),e=u*u*(3-2*u);crawler.look(aim.yaw*(e-aim.done));aim.done=e;view.pitch=aim.from+(aim.to-aim.from)*e;if(u===1)aim=null;}
function tail(out){return out.copy(crawler.eye).addScaledVector(crawler.up,-.17).addScaledVector(crawler.forward,.1);}

function shoot(ndc){
 if(!playing()||travel)return;
 direction.set(ndc?.x||0,ndc?.y||0,.5).unproject(camera).sub(camera.position).normalize();
 const hit=crawler.aim(direction);if(!hit){toast('Nothing there to hold a thread.',1400);return;}
 if(!useSilk(supply)){toast('Out of silk. It comes back in a moment.',1500);return;}
 if(line)silk.settle(line);
 aim=null;crawler.shoot(hit);line=silk.open(tail(spinneret),hit.point,{live:true,life:7,wave:.06});
}
function dropLine(){if(line){silk.settle(line);line=null;}}

// ----------------------------------------------------------------- game flow
function toast(text,ms=3800){$('#toast').textContent=text;$('#toast').classList.add('visible');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').classList.remove('visible'),ms)}
function setPhase(phase){state.phase=phase;music.setPhase(phase);document.body.dataset.phase=phase;document.body.classList.toggle('playing',phase==='playing');$('#intro').hidden=phase!=='intro';$('#intro-footer').hidden=phase!=='intro';$('#hud').hidden=phase!=='playing';$('#pause').hidden=phase!=='playing';$('#pause-screen').hidden=phase!=='paused';$('#ending').hidden=phase!=='won';legs.visible=phase==='playing'||phase==='paused';input.reset();if(phase!=='playing')input.unlock();report();}
function navigationTarget(){const n=current(),z=crawler.pos.z;if(n?.id==='garden'&&z> -11.4)return {pos:new T.Vector3(4,.6,-11),name:'Exit to the garden'};if(n?.id==='window'&&z< -11.4)return {pos:new T.Vector3(4,.6,-10),name:'Return to the hall'};return {pos:n?nodeAt[state.collected.length]:home,name:n?n.name:'Reunion'};}
function updateObjective(){const n=current();$('#objective').textContent=n?n.title:'You are no longer alone.';$('#subobjective').textContent=n?n.hint:'The other spider is waiting on the windowsill.';$('#area').textContent=n?n.area:'04 / THE REUNION';$('#count').textContent=`${state.collected.length} / 3`;document.querySelectorAll('.progress i').forEach((el,i)=>el.classList.toggle('done',i<state.collected.length));world.companion.visible=state.collected.length===3;}
function start(){state.elapsed=0;state.collected=[];state.rescues=0;supply=createSilkSupply();silk.clear();line=null;crawler.teleport(...SPAWN);legs.reset();checkpoint.set(...SPAWN);view.pitch=.03;travel=null;aim=null;cooldown=1;updateObjective();setPhase('playing');input.lock();music.start();toast('You are the spider. Walk up any wall, or click to shoot silk and fly to it.',5500);}
function pause(){if(playing())setPhase('paused');}
function resume(){setPhase('playing');input.lock();}
$('#start').onclick=start;$('#restart').onclick=start;$('#again').onclick=start;$('#pause').onclick=pause;$('#resume').onclick=resume;
$('#steady').onchange=e=>{steady=e.target.checked};$('#sound').onclick=()=>music.toggle();$('#sense').onclick=sense;$('#interact').onclick=interact;
$('#share').onclick=()=>{const url=new URL('https://twitter.com/intent/tweet');url.searchParams.set('text',`I was a spider for ${formatTime(finishedTime)} and found the other side of the thread. 🕷️\nA little adventure inside a mansion at night.`);url.searchParams.set('url',location.origin);window.open(url.toString(),'_blank','noopener,noreferrer')};
// Returns true when the key was a command, so movement ignores it.
function key(code){
 if(code==='Escape'){if(playing())pause();else if(state.phase==='paused')resume();return true;}
 if(code==='KeyV'){$('#video-toggle').click();return true;}if(code==='KeyN'){music.toggle();return true;}
 if(!playing())return false;
 if(code==='KeyE'){interact();return true;}if(code==='KeyQ'){sense();return true;}if(code==='KeyF'){shoot(null);return true;}
 return false;}
function sense(){if(!playing())return;senseUntil=state.elapsed+8;const n=current(),to=navigationTarget().pos;aimAt(to);silk.open(tail(spinneret),to,{life:3.2,opacity:.4,wave:.09,sag:.2});toast(n?`Follow the glow: ${n.name.toLowerCase()}.`:'She is nearby. Follow the thread to the windowsill.');}
function distanceToTarget(){return crawler.pos.distanceTo(current()?nodeAt[state.collected.length]:home);}
function canInteract(){if(!playing()||travel)return false;const n=current(),p=crawler.pos;return n?distanceToTarget()<=n.range&&(n.id!=='garden'||p.z< -8)&&(n.id!=='window'||(p.z> -5&&p.x>0)):canFinish(state,distanceToTarget());}
function interact(){if(!canInteract())return;const n=current();if(!n){finishedTime=state.elapsed;$('#finish-time').textContent=formatTime(finishedTime);reunionStart=demo;setPhase('reunion');return}
 if(n.id==='window'&&birdBlocking(music.clock(state.elapsed))){toast('The bird is on the windowsill. Wait a moment.');return}
 const from=crawler.body.clone(),to=new T.Vector3(...n.land),end=nodeAt[state.collected.length],mid=from.clone().lerp(to,.5);mid.y=Math.min(9,Math.max(from.y,to.y)+2.5);
 dropLine();silk.open(tail(spinneret).clone(),end,{permanent:true,opacity:.6,wave:.08,bend:new T.Vector3(0,mid.y-(from.y+end.y)/2,0)});
 crawler.zip=null;crawler.attached=false;aimAt(end,1.2);travel={curve:new T.CatmullRomCurve3([from,mid,to.clone().setY(to.y+HEIGHT)]),time:0,duration:reduced()?1.3:Math.min(3.2,1.2+from.distanceTo(to)*.13),id:n.id,to};toast('Your thread reached the other side.',3000);
}
function rescue(message){state.rescues++;dropLine();crawler.teleport(checkpoint.x,checkpoint.y,checkpoint.z);legs.reset();aimAt(navigationTarget().pos,.01);cooldown=4;toast(message,4300)}
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()});

// ------------------------------------------------------------------- the loop
function stepTravel(dt){travel.time+=dt;const t=Math.min(1,travel.time/travel.duration),e=t*t*(3-2*t);back.copy(crawler.body);travel.curve.getPoint(e,crawler.body);crawler.velocity.copy(crawler.body).sub(back).divideScalar(Math.max(dt,.001));crawler.settle();
 if(t<1)return;const {id,to}=travel;checkpoint.copy(to);crawler.teleport(to.x,to.y,to.z,Math.atan2(-crawler.forward.x,-crawler.forward.z));legs.reset();connect(state,id);travel=null;updateObjective();aimAt(navigationTarget().pos,1.4);toast(state.collected.length===3?'Three threads connected. Approach her and press E.':`Thread ${state.collected.length} of 3 connected.`,4500);cooldown=3;}
function stepPlayer(dt){
 const wish=input.read(dt);wish.steady=reduced();stepAim(dt);
 if(travel){stepTravel(dt);return;}
 for(const e of crawler.step(dt,wish)){
  if(e.type==='land'){view.dipSpeed-=(.5+e.force*1.6)*(reduced()?.3:1);dropLine();}
  if(e.type==='release')dropLine();
 }
 if(line)silk.follow(line,tail(spinneret));
 refillSilk(supply,dt,crawler.attached);
 cooldown-=dt;if(cooldown<0&&crawler.pos.y<1&&Math.hypot(crawler.pos.x-world.cat.position.x,crawler.pos.z-world.cat.position.z)<1.05)rescue('The cat spotted you. Back to your last thread, progress saved.');
 // The fire pushes back before it can hurt.
 if(crawler.pos.x>9.55&&crawler.pos.x<10.5&&crawler.pos.y<1.7&&Math.abs(crawler.pos.z+.6)<1.35){crawler.zip=null;dropLine();crawler.attached=false;crawler.airTime=0;crawler.velocity.set(-5,3.4,0);toast('Too hot!',1200);}
 if(crawler.pos.y< -3)rescue('Your safety thread brought you back.');
}
function placeCamera(dt){
 const speed=crawler.attached?crawler.speed:0;view.stride+=speed*dt;
 view.dipSpeed+=(-view.dip*190-view.dipSpeed*19)*dt;view.dip+=view.dipSpeed*dt;
 const bob=reduced()?0:Math.sin(view.stride*7.5)*.007*Math.min(1,speed/3),sway=reduced()?0:Math.sin(view.stride*3.75)*.006*Math.min(1,speed/3);
 camera.position.copy(crawler.eye).addScaledVector(crawler.up,Math.max(-.12,view.dip*.1)+bob).addScaledVector(crawler.right,sway);
 basis.makeBasis(crawler.right,crawler.up,back.copy(crawler.forward).negate());camera.quaternion.setFromRotationMatrix(basis).multiply(pitchTurn.setFromAxisAngle(X,view.pitch));
 const rush=reduced()?0:crawler.zip?15:Math.max(0,crawler.velocity.length()-3.3)*2.1,fov=FOV+Math.min(16,rush);view.fov+=(fov-view.fov)*(1-Math.exp(-7*dt));if(Math.abs(camera.fov-view.fov)>.02){camera.fov=view.fov;camera.updateProjectionMatrix();}
}
function report(){$('#game-state').textContent=JSON.stringify({phase:state.phase,collected:state.collected,position:crawler.pos.toArray().map(n=>+n.toFixed(2)),up:crawler.up.toArray().map(n=>+n.toFixed(2)),attached:crawler.attached,elapsed:Math.round(state.elapsed),travel:!!travel,canInteract:canInteract(),rescues:state.rescues,silk:+supply.amount.toFixed(1)});}
function updateHUD(){music.report();const n=current(),nav=navigationTarget(),dist=crawler.pos.distanceTo(nav.pos);projected.copy(nav.pos).applyMatrix4(camera.matrixWorldInverse);const behind=projected.z>0,side=projected.x;projected.copy(nav.pos).project(camera);
 let sx=(projected.x*.5+.5)*innerWidth,sy=(-projected.y*.5+.5)*innerHeight;if(behind){sx=side<0?20:innerWidth-20;sy=innerHeight*.48;}sx=Math.max(75,Math.min(innerWidth-75,sx));sy=Math.max(180,Math.min(innerHeight-180,sy));
 const mark=$('#waypoint');mark.style.left=`${sx}px`;mark.style.top=`${sy}px`;mark.style.opacity=senseUntil>state.elapsed?'1':'.72';$('#waypoint span').textContent=behind?(side<0?'‹':'›'):'◇';$('#distance').textContent=`${nav.name} · ${Math.ceil(dist)} m`;
 $('#interact').hidden=!canInteract();$('#action-label').textContent=n?(n.id==='window'&&birdBlocking(music.clock(state.elapsed))?'Wait for the bird to pass':'Weave and cross'):'Find the other spider';
 const clock=cycleAt(music.clock(state.elapsed));$('#clock').textContent=`${formatTime(clock)} / 3:49`;$('#cycle-fill').style.width=`${clock/229*100}%`;
 camera.getWorldDirection(direction);target=travel||crawler.zip?null:crawler.aim(direction);$('.crosshair').classList.toggle('ready',!!target);
 document.querySelectorAll('#silk i').forEach((el,i)=>el.style.setProperty('--fill',Math.max(0,Math.min(1,supply.amount-i))));report();}
let frameCount=0,fpsFrames=0,fpsTime=performance.now();
function frame(now){requestAnimationFrame(frame);const dt=Math.min(.05,(now-last)/1000);last=now;fpsFrames++;if(now-fpsTime>1000){canvas.dataset.fps=String(Math.round(fpsFrames*1000/(now-fpsTime)));fpsFrames=0;fpsTime=now;}demo+=dt;
 if(playing()){state.elapsed+=dt;stepPlayer(dt);world.update(music.clock(state.elapsed),state.collected.length);placeCamera(dt);legs.update(dt,crawler,{line:crawler.zip?.point||null});silk.update(dt,demo);}
 else if(state.phase==='reunion'){camera.position.lerp(back.set(9.5,4.5,6.1),Math.min(1,dt*2));camera.up.set(0,1,0);camera.lookAt(10,4.2,7);world.companion.rotation.y=Math.sin(demo*2)*.08;if(demo-reunionStart>3.4)setPhase('won');}
 else if(state.phase==='intro'){world.update(demo,0);camera.position.set(2+Math.sin(demo*.08)*.4,1.25,9.7);camera.lookAt(-1,4.2,-5.3)}
 fireplace.intensity=65+Math.sin(demo*7)*4;composer.render();if(playing()&&++frameCount%3===0)updateHUD();}
function resize(){camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);composer.setSize(innerWidth,innerHeight);input.reset()}window.addEventListener('resize',resize);
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();pause();$('#error-message').textContent='The graphics connection was lost. Reopen the mansion to continue.';$('#error').hidden=false});
world.ready.then(()=>{solids.add(bedSolids(world.bedField()));$('#start').disabled=false;$('#start span:first-child').textContent='Enter the mansion';}).catch(e=>{console.error(e);$('#error-message').textContent='The characters could not load. Reload to try again.';$('#error').hidden=false;});updateObjective();setPhase('intro');requestAnimationFrame(frame);
