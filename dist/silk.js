import * as T from './vendor/three.module.js';
// Every strand the spider leaves behind: the line it zips along, the dragline
// it falls on and the three story threads. Strands are camera-facing ribbons a
// few pixels wide, so they never disappear into sub-pixel shimmer.
const SEGMENTS=20;
const vertex=`uniform vec3 from;uniform vec3 to;uniform vec3 bend;uniform float sag;uniform float wave;uniform float time;uniform float width;varying float vAlong;varying float vSide;
#include <fog_pars_vertex>
vec3 at(float u){float w=sin(u*3.14159);vec3 p=mix(from,to,u)+bend*w;p.y-=sag*w;vec3 d=normalize(to-from+vec3(.0001));vec3 n=normalize(cross(d,vec3(.13,.97,.21)));return p+n*sin(u*38.-time*46.)*wave*w;}
void main(){vAlong=position.x;vSide=position.y;vec3 p=at(position.x),q=at(min(1.,position.x+.02)),r=at(max(0.,position.x-.02));vec4 mvPosition=viewMatrix*vec4(p,1.);vec3 t=(viewMatrix*vec4(q-r,0.)).xyz;vec3 s=normalize(cross(normalize(t),normalize(-mvPosition.xyz)));mvPosition.xyz+=s*position.y*max(width,-mvPosition.z*.0011);gl_Position=projectionMatrix*mvPosition;
#include <fog_vertex>
}`;
const fragment=`uniform vec3 color;uniform float opacity;uniform float time;varying float vAlong;varying float vSide;
#include <fog_pars_fragment>
void main(){float core=1.-abs(vSide);float glint=pow(.5+.5*sin(vAlong*90.+time*2.),12.);gl_FragColor=vec4(color*(.75+glint*1.4),opacity*(.35+.65*core)*(.8+glint*.6));
#include <fog_fragment>
}`;
function ribbon(){const p=[],idx=[];for(let i=0;i<=SEGMENTS;i++){p.push(i/SEGMENTS,-1,0,i/SEGMENTS,1,0);if(i<SEGMENTS)idx.push(i*2,i*2+1,i*2+2,i*2+1,i*2+3,i*2+2);}const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setIndex(idx);return g;}
export function createSilk(scene,capacity=14){
 const geometry=ribbon(),strands=[];
 function strand(){const m=new T.ShaderMaterial({vertexShader:vertex,fragmentShader:fragment,transparent:true,depthWrite:false,side:T.DoubleSide,fog:true,uniforms:T.UniformsUtils.merge([T.UniformsLib.fog,{from:{value:new T.Vector3()},to:{value:new T.Vector3()},bend:{value:new T.Vector3()},sag:{value:0},wave:{value:0},time:{value:0},width:{value:.0022},opacity:{value:0},color:{value:new T.Color('#efe9d2')}}])});
  const mesh=new T.Mesh(geometry,m);mesh.frustumCulled=false;mesh.visible=false;mesh.userData.noSSAO=true;mesh.name='silk';scene.add(mesh);return {mesh,u:m.uniforms,life:0,fade:0,permanent:false,live:false};}
 for(let i=0;i<capacity;i++)strands.push(strand());
 let turn=0;const tint=new T.Color('#efe9d2');
 // Reuse the oldest strand that is not part of the story.
 function take(){for(let k=0;k<capacity;k++){const s=strands[(turn+k)%capacity];if(!s.permanent&&!s.live){turn=(turn+k+1)%capacity;return s;}}return null;}
 function open(from,to,{permanent=false,live=false,life=9,sag=0,wave=.05,opacity=.75,bend=null}={}){const s=take();if(!s)return null;Object.assign(s,{permanent,live,life,fade:1.6,targetSag:0,strength:opacity});s.u.from.value.copy(from);s.u.to.value.copy(to);s.u.bend.value.copy(bend||new T.Vector3());s.u.sag.value=sag;s.u.wave.value=wave;s.u.opacity.value=opacity;s.u.color.value.copy(tint);s.mesh.visible=true;return s;}
 return {open,dye(color){tint.set(color);},
  // A live strand is still held: its near end follows the spider; settle() leaves the strand hanging.
  follow(s,point){if(s)s.u.from.value.copy(point);},
  settle(s,sag=.12){if(s){s.live=false;s.targetSag=sag;}},
  // A story thread that never arrived fades like any other.
  release(s){if(s){s.permanent=false;s.life=s.fade;s.strength=s.u.opacity.value;}},
  update(dt,t){for(const s of strands){if(!s.mesh.visible)continue;s.u.time.value=t;s.u.wave.value*=Math.exp(-5*dt);if(s.targetSag)s.u.sag.value+=(s.targetSag-s.u.sag.value)*(1-Math.exp(-4*dt));
   if(s.permanent||s.live)continue;s.life-=dt;if(s.life<s.fade)s.u.opacity.value=s.strength*Math.max(0,s.life/s.fade);if(s.life<=0){s.mesh.visible=false;s.targetSag=0;}}},
  clear(){for(const s of strands){s.permanent=s.live=false;s.life=0;s.targetSag=0;s.mesh.visible=false;}}};
}
