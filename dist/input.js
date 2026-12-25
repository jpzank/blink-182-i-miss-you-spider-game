// Keyboard, mouse, touch and gamepad reduced to one intent per frame. A short
// tap or click that does not turn into a drag shoots silk where it lands.
const $=s=>document.querySelector(s);
const TAP_MS=260,TAP_PX=9;
export function createInput(canvas,{playing,onLook,onShoot,onKey,onConfirm,onLockLost}){
 const keys=new Set(),joystick={x:0,y:0,id:null},pointers=new Map(),pad={x:0,y:0,run:false,jump:false,held:false,buttons:[]};
 const settings={sensitivity:1,capture:true};let jump=false,touchJump=false,locked=false;
 const lockable=matchMedia('(pointer:fine)').matches&&!!canvas.requestPointerLock;
 function reset(){keys.clear();pointers.clear();joystick.x=joystick.y=0;joystick.id=null;jump=touchJump=false;$('#joystick div').style.transform='';}
 function lock(){if(!lockable||!settings.capture)return;try{const r=canvas.requestPointerLock();r?.catch?.(()=>{});}catch{/* dragging still works */}}
 document.addEventListener('pointerlockchange',()=>{const was=locked;locked=document.pointerLockElement===canvas;document.body.classList.toggle('captured',locked);if(was&&!locked)onLockLost();});
 addEventListener('keydown',e=>{if(e.code!=='Escape'&&e.target instanceof HTMLInputElement&&e.target.type!=='checkbox')return;if(e.ctrlKey||e.metaKey||e.altKey)return;
  if(playing()&&(e.key.startsWith('Arrow')||e.key===' '||e.key==='Tab'))e.preventDefault();
  if(e.repeat)return;if(onKey(e.code)||!playing())return;keys.add(e.code);if(e.code==='Space')jump=true;});
 addEventListener('keyup',e=>keys.delete(e.code));addEventListener('blur',reset);
 canvas.addEventListener('contextmenu',e=>e.preventDefault());
 canvas.addEventListener('pointerdown',e=>{if(!playing())return;if(locked){onShoot(null);return;}if(e.pointerType==='mouse'&&settings.capture&&lockable)lock();
  try{canvas.setPointerCapture(e.pointerId);}catch{/* synthetic pointers */}pointers.set(e.pointerId,{x:e.clientX,y:e.clientY,sx:e.clientX,sy:e.clientY,t:performance.now(),moved:false});});
 addEventListener('pointermove',e=>{if(!playing())return;const k=settings.sensitivity;
  if(locked){onLook(-e.movementX*.0026*k,-e.movementY*.0024*k);return;}
  const p=pointers.get(e.pointerId);if(!p)return;const dx=e.clientX-p.x,dy=e.clientY-p.y;p.x=e.clientX;p.y=e.clientY;if(!p.moved&&Math.hypot(p.x-p.sx,p.y-p.sy)<TAP_PX)return;p.moved=true;
  // Touch drags cover less glass than a mouse, so they turn a little faster.
  const f=e.pointerType==='touch'?.0056:.004;onLook(-dx*f*k,-dy*f*.8*k);});
 function end(e,cancelled){const p=pointers.get(e.pointerId);pointers.delete(e.pointerId);if(!p||cancelled||p.moved||!playing()||performance.now()-p.t>TAP_MS)return;onShoot({x:e.clientX/innerWidth*2-1,y:1-e.clientY/innerHeight*2});}
 canvas.addEventListener('pointerup',e=>end(e,false));canvas.addEventListener('pointercancel',e=>end(e,true));
 const joy=$('#joystick');function moveJoy(e){const r=joy.getBoundingClientRect(),dx=e.clientX-r.left-r.width/2,dy=e.clientY-r.top-r.height/2,s=Math.min(1,42/Math.max(1,Math.hypot(dx,dy)));joystick.x=dx*s/42;joystick.y=dy*s/42;$('#joystick div').style.transform=`translate(${dx*s}px,${dy*s}px)`;}
 joy.onpointerdown=e=>{if(!playing()||joystick.id!==null)return;e.preventDefault();joy.setPointerCapture(e.pointerId);joystick.id=e.pointerId;moveJoy(e);};joy.onpointermove=e=>{if(e.pointerId===joystick.id)moveJoy(e);};
 joy.onpointerup=joy.onpointercancel=e=>{if(e.pointerId!==joystick.id)return;joystick.x=joystick.y=0;joystick.id=null;$('#joystick div').style.transform='';};
 const jumpButton=$('#jump');jumpButton.onpointerdown=e=>{e.preventDefault();if(playing())jump=touchJump=true;};jumpButton.onpointerup=jumpButton.onpointercancel=jumpButton.onpointerleave=()=>{touchJump=false;};
 $('#shoot').onpointerdown=e=>{e.preventDefault();if(playing())onShoot(null);};
 // Runs on every frame, so that a controller can also leave the menus.
 function poll(dt){const g=[...(navigator.getGamepads?.()||[])].find(p=>p?.connected&&p.mapping==='standard');if(!g){pad.x=pad.y=0;pad.held=pad.run=false;return;}
  const axis=v=>Math.abs(v)<.16?0:v,now=g.buttons.map(b=>b.pressed),hit=i=>now[i]&&!pad.buttons[i];pad.x=axis(g.axes[0]);pad.y=axis(g.axes[1]);const lx=axis(g.axes[2]),ly=axis(g.axes[3]);
  if(!playing()){if(hit(9))onKey('Escape');else if(hit(0))onConfirm();pad.held=pad.run=false;pad.buttons=now;return;}
  if(lx||ly)onLook(-lx*Math.abs(lx)*3.2*dt*settings.sensitivity,-ly*Math.abs(ly)*2.4*dt*settings.sensitivity);
  if(hit(0))jump=true;if(hit(7)||hit(2))onShoot(null);if(hit(3))onKey('KeyE');if(hit(1))onKey('KeyQ');if(hit(9))onKey('Escape');pad.held=now[0];pad.run=now[6]||now[10];pad.buttons=now;}
 const down=(...codes)=>codes.some(c=>keys.has(c))?1:0;
 // Jump is an edge: reading the frame consumes it.
 function read(){let forward=down('KeyW','ArrowUp')-down('KeyS','ArrowDown')-joystick.y-pad.y,right=down('KeyD','ArrowRight')-down('KeyA','ArrowLeft')+joystick.x+pad.x;const n=Math.max(1,Math.hypot(forward,right));
  const out={forward:forward/n,right:right/n,run:!!down('ShiftLeft','ShiftRight')||pad.run||Math.hypot(joystick.x,joystick.y)>.93,jump,jumpHeld:!!down('Space')||touchJump||pad.held};jump=false;return out;}
 return {read,poll,reset,lock,unlock(){if(document.pointerLockElement)document.exitPointerLock();},settings,lockable,get locked(){return locked;}};
}
