import * as T from './vendor/three.module.js';
import {mergeGeometries} from './vendor/BufferGeometryUtils.js';
// The spider's own legs. Every foot is planted on the real surface and stays
// there until the body has moved too far, then swings to its next hold. Legs
// alternate in two groups of four, the gait real spiders use at any speed.
const V=(x,y,z)=>new T.Vector3(x,y,z);
let seed=911;const rnd=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296};
// right, up, forward from the body centre: hip, resting foot and bone lengths.
const PLAN=[
 {hip:[.115,-.085,.03],foot:[.27,.70],femur:.38,tibia:.42,splay:.75},
 {hip:[.125,-.085,-.02],foot:[.55,.42],femur:.36,tibia:.40,splay:.5},
 {hip:[.12,-.085,-.07],foot:[.60,-.06],femur:.33,tibia:.36,splay:.3},
 {hip:[.10,-.08,-.12],foot:[.42,-.55],femur:.36,tibia:.42,splay:.5}
];
const TARSUS=.13;

// A tapered, banded, hairy segment of unit length along +z.
function segment(r0,r1,hairs,bands){
 const tube=new T.CylinderGeometry(r1,r0,1,9,7,true).rotateX(Math.PI/2).translate(0,0,.5).toNonIndexed(),p=tube.attributes.position,color=[];
 for(let i=0;i<p.count;i++){const z=p.getZ(i),swell=1+.16*Math.sin(Math.min(1,z*1.15)*Math.PI);p.setX(i,p.getX(i)*swell);p.setY(i,p.getY(i)*swell);
  const light=Math.max(0,Math.sin(z*Math.PI*bands+.6))**2;color.push(.055+.17*light,.042+.115*light,.032+.07*light);}
 tube.setAttribute('color',new T.Float32BufferAttribute(color,3));tube.deleteAttribute('uv');
 const pos=[],nor=[],col=[];
 for(let i=0;i<hairs;i++){const a=rnd()*Math.PI*2,z=rnd()*.98,r=r0+(r1-r0)*z,n=V(Math.cos(a),Math.sin(a),0),side=V(-n.y,n.x,0).multiplyScalar(.00055),base=n.clone().multiplyScalar(r*.95).setZ(z),tip=base.clone().addScaledVector(n,.006+rnd()*.013);tip.z+=.035+rnd()*.04;
  pos.push(...base.clone().add(side),...base.clone().sub(side),...tip);for(let k=0;k<3;k++){nor.push(...n);const c=k===2?.34:.08;col.push(c,c*.78,c*.55);}}
 const fuzz=new T.BufferGeometry();fuzz.setAttribute('position',new T.Float32BufferAttribute(pos,3));fuzz.setAttribute('normal',new T.Float32BufferAttribute(nor,3));fuzz.setAttribute('color',new T.Float32BufferAttribute(col,3));
 const knee=new T.SphereGeometry(r0*1.18,10,8).toNonIndexed();knee.deleteAttribute('uv');knee.setAttribute('color',new T.Float32BufferAttribute(Array.from({length:knee.attributes.position.count*3},(_,i)=>[.045,.034,.026][i%3]),3));
 return mergeGeometries([tube,fuzz,knee],false);
}
function blobTexture(){const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d'),r=g.createRadialGradient(32,32,0,32,32,32);r.addColorStop(0,'rgba(0,0,0,.85)');r.addColorStop(.35,'rgba(0,0,0,.42)');r.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=r;g.fillRect(0,0,64,64);return new T.CanvasTexture(c);}

export function createLegs(scene,solids){
 const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.5,metalness:.05,side:T.DoubleSide});
 const parts=[segment(.0135,.0105,120,2.4),segment(.0105,.0062,150,3),segment(.0062,.0022,60,1)].map(geometry=>{const m=new T.InstancedMesh(geometry,material,8);m.frustumCulled=false;m.castShadow=true;m.receiveShadow=true;m.instanceMatrix.setUsage(T.DynamicDrawUsage);return m;});
 const shadows=new T.InstancedMesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({map:blobTexture(),transparent:true,depthWrite:false,opacity:.75,polygonOffset:true,polygonOffsetFactor:-2}),9);shadows.frustumCulled=false;shadows.userData.noSSAO=true;shadows.renderOrder=1;
 const group=new T.Group();group.name='Spider legs';group.add(...parts,shadows);scene.add(group);
 const legs=[];for(let i=0;i<4;i++)for(const side of [-1,1])legs.push({i,side,plan:PLAN[i],group:(i+(side>0?1:0))%2,foot:V(0,0,0),from:V(0,0,0),goal:V(0,0,0),up:V(0,1,0),swing:-1,duration:.12,lift:.06});
 const hip=V(0,0,0),knee=V(0,0,0),ankle=V(0,0,0),pole=V(0,0,0),d=V(0,0,0),want=V(0,0,0),m=new T.Matrix4(),q=new T.Quaternion(),s=V(0,0,0),Z=V(0,0,1),probe={d:0,n:V(0,1,0)},tmp=V(0,0,0);
 let fresh=true,idle=0,feel=0;
 const local=(c,r,u,f,out)=>out.copy(c.body).addScaledVector(c.right,r).addScaledVector(c.up,u).addScaledVector(c.forward,f);
 // Drop a point onto the nearest surface by walking down the distance field.
 function plant(point,normal){for(let k=0;k<4;k++){solids.sample(point,.03,probe);if(Math.abs(probe.d)<.004)break;point.addScaledVector(probe.n,-Math.max(-.2,Math.min(.35,probe.d)));}normal.copy(probe.n);return point;}
 function bone(mesh,index,a,b){d.copy(b).sub(a);const length=d.length()||1e-4;q.setFromUnitVectors(Z,d.divideScalar(length));m.compose(a,q,s.set(1,1,length));mesh.setMatrixAt(index,m);}
 function solve(leg,index,c){const {plan,side}=leg;local(c,plan.hip[0]*side,plan.hip[1],plan.hip[2],hip);
  // Tarsus stands off the surface, leaning back towards the body.
  tmp.copy(hip).sub(leg.foot).normalize();ankle.copy(leg.foot).addScaledVector(leg.up,TARSUS*.72).addScaledVector(tmp,TARSUS*.6);
  d.copy(ankle).sub(hip);let L=d.length();const a=plan.femur,b=plan.tibia,reach=(a+b)*.995;if(L>reach){ankle.copy(hip).addScaledVector(d,reach/L);L=reach;}
  d.normalize();const x=(L*L+a*a-b*b)/(2*L),h=Math.sqrt(Math.max(0,a*a-x*x));
  pole.copy(c.up).addScaledVector(c.right,side*plan.splay);pole.addScaledVector(d,-pole.dot(d)).normalize();
  knee.copy(hip).addScaledVector(d,x).addScaledVector(pole,h);
  bone(parts[0],index,hip,knee);bone(parts[1],index,knee,ankle);bone(parts[2],index,ankle,leg.foot);}
 // onStep(foot, side) fires when a foot comes down, for sounds and ripples.
 function update(dt,c,{line=null,onStep=null}={}){
  const speed=c.velocity.length(),moving=c.attached&&speed>.15;idle=moving||!c.attached?0:idle+dt;
  if(idle>2.4&&feel<=0&&rnd()<dt*.5)feel=1;feel=Math.max(0,feel-dt*.75);
  const airborne=!c.attached,swinging=[0,0];for(const leg of legs)if(leg.swing>=0)swinging[leg.group]++;
  legs.forEach((leg,index)=>{const {plan,side}=leg;
   if(airborne){
    // Reach along the silk with the front legs, or spread wide while falling.
    const spread=leg.i===0?[.17,.02,.55]:leg.i===1?[.42,.10,.42]:leg.i===2?[.5,.05,-.12]:[.3,-.06,-.55];local(c,spread[0]*side,spread[1]-.08,spread[2],want);
    if(line&&leg.i===0){want.copy(line).sub(c.eye).normalize().multiplyScalar(.5+side*.06).add(c.eye).addScaledVector(c.up,-.07).addScaledVector(c.right,side*.02);}
    leg.foot.lerp(want,1-Math.exp(-14*dt)).addScaledVector(c.velocity,dt*.9);leg.up.copy(c.up);leg.swing=-1;
    // Never lag so far behind that the leg would have to stretch.
    d.copy(leg.foot).sub(want);if(d.length()>.18)leg.foot.copy(want).addScaledVector(d.normalize(),.18);
   }else{
    local(c,plan.foot[0]*side,-.2,plan.foot[1],want).addScaledVector(c.velocity,.085);
    if(fresh){leg.foot.copy(plant(want,leg.up));leg.swing=-1;}
    else if(leg.swing<0){d.copy(want).sub(leg.foot);d.addScaledVector(c.up,-d.dot(c.up));const far=d.length();
     // The other group must be standing, unless this foot is overstretched.
     if(far>.13+speed*.022&&(swinging[1-leg.group]===0||far>.42)){leg.swing=0;swinging[leg.group]++;leg.from.copy(leg.foot);leg.duration=Math.max(.06,.17-speed*.021);leg.lift=.035+Math.min(.05,far*.12);}}
    if(leg.swing>=0){leg.swing=Math.min(1,leg.swing+dt/leg.duration);leg.goal.copy(plant(want,leg.up));const u=leg.swing,e=u*u*(3-2*u);leg.foot.copy(leg.from).lerp(leg.goal,e).addScaledVector(c.up,Math.sin(u*Math.PI)*leg.lift);
     if(u===1){leg.swing=-1;leg.foot.copy(leg.goal);onStep?.(leg.foot,side);}}
    // Resting spiders tap the ground ahead to feel for vibrations.
    if(feel>0&&index===0){tmp.copy(c.up).multiplyScalar(Math.abs(Math.sin(feel*9))*.055*Math.sin(feel*Math.PI));leg.foot.add(tmp);solve(leg,index,c);leg.foot.sub(tmp);return;}
   }
   solve(leg,index,c);});
  // Soft contact shadows ground the feet where the screen-space AO is too fine.
  legs.forEach((leg,index)=>{const show=c.attached&&leg.swing<0;q.setFromUnitVectors(Z,leg.up);m.compose(tmp.copy(leg.foot).addScaledVector(leg.up,.006),q,s.setScalar(show?.11:.0001));shadows.setMatrixAt(index,m);});
  q.setFromUnitVectors(Z,c.up);m.compose(tmp.copy(c.pos).addScaledVector(c.up,.012),q,s.setScalar(c.attached?.62:.0001));shadows.setMatrixAt(8,m);
  for(const part of parts)part.instanceMatrix.needsUpdate=true;shadows.instanceMatrix.needsUpdate=true;fresh=false;
 }
 return {group,update,reset(){fresh=true;},set visible(v){group.visible=v;},get visible(){return group.visible;}};
}
