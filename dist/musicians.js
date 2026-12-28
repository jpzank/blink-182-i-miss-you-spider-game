import * as T from './vendor/three.module.js';
import {GLTFLoader} from './vendor/addons/loaders/GLTFLoader.js';
import {skin,eye,hairCards} from './skin.js?v=20';
import {cullPosed} from './batch.js?v=20';
import {track,arrived} from './progress.js?v=20';
import {Performance,PLACES} from './performance.js?v=20';
// Strand cards share one neutral texture; each musician's hair colour is applied here.
const HAIR={'Mark Hoppus hair':'#2e2826','Tom DeLonge hair':'#2a2220','Travis Barker hair':'#262322'};
// The band: loads the three players, then follows performance.js through the
// song. `instruments` are the meshes built by instruments.js.
export function loadMusicians(scene,instruments){
 let show=null,rig={};const edges=[],stage=new T.Vector3(0,2,-7);
 const ready=new GLTFLoader().loadAsync('./models/musicians-v7.glb',track('musicians')).then(gltf=>{arrived('musicians');
  const root=gltf.scene;root.name='Mark, Tom e Travis';
  root.traverse(o=>{if(!o.isMesh)return;o.castShadow=true;o.receiveShadow=true;o.frustumCulled=false;
   const mats=Array.isArray(o.material)?o.material:[o.material];
   mats.forEach((mat,i)=>{mat.roughness=Math.max(.48,mat.roughness);if(mat.map)mat.map.anisotropy=4;
    if(mat.name.endsWith(' skin')){mat.color.set('#e6dbd0');mat.roughness=.74;skin(mat);}
    if(mat.name.endsWith(' face')){mat.color.set('#ddd1c6');mat.roughness=1;skin(mat);if(mat.normalMap)mat.normalScale.set(.42,.42);}
    if(mat.name.endsWith(' eyes')){const m=eye(mat);if(Array.isArray(o.material))o.material[i]=m;else o.material=m;}
    if(mat.name.endsWith(' hair')){hairCards(mat,HAIR[mat.name]||'#2a211c');mat.roughness=.7;}
    if(mat.name.endsWith(' hair volume')){mat.color.set(HAIR[mat.name.replace(' volume','')]||'#2a211c').multiplyScalar(1.15);mat.roughness=.72;if(mat.normalMap)mat.normalScale.set(1.4,1.4);}
    if(mat.name==='Band eyelashes'){mat.alphaTest=.35;mat.transparent=false;mat.side=T.DoubleSide;o.castShadow=false;}
    if(mat.name==='Band teeth'||mat.name==='Band tongue'){shadeMouth(o,mat);edges.push(o);}
    if(mat.name.includes('shoes'))mat.color.set('#24231f');
   });
  });
  // Strand cards: an alpha-tested core writes depth, and a blended copy
  // drawn afterwards softens the cut-out edges (the composer has no MSAA).
  // Both skip the SSAO normal pass, which would see whole card rectangles.
  const cards=[];root.traverse(o=>{if(o.isMesh&&(o.material.name.endsWith(' hair')||o.material.name==='Band eyelashes'))cards.push(o);});
  for(const o of cards){
   o.userData.noSSAO=true;o.material.alphaTest=Math.max(o.material.alphaTest,.5);
   const edge=o.clone();edge.material=o.material.clone();Object.assign(edge.material,{alphaTest:.04,transparent:true,depthWrite:false});
   edge.castShadow=false;edge.userData.noSSAO=true;o.parent.add(edge);edges.push(edge);
  }
  for(const who of Object.keys(PLACES)){rig[who]=root.getObjectByName(who);rig[who].position.set(...PLACES[who]);}
  show=new Performance(rig);show.update(0);follow(show,instruments);scene.add(root);cullPosed(root);return root;
 });
 // Soft hair edges, teeth and tongue are thinner than a pixel from across the hall.
 return {ready,get show(){return show;},update(t,camera,dt=0){if(!show)return;const near=!camera||camera.position.distanceTo(stage)<8;for(const e of edges)e.visible=near;
  show.update(t,{visitor:camera?.position,dt});follow(show,instruments);
 }};
}
// No light finds its way behind the lips: darken teeth and tongue with depth.
function shadeMouth(o,mat){
 const p=o.geometry.attributes.position,c=new Float32Array(p.count*3),box=new T.Box3().setFromBufferAttribute(p),mid=(box.min.y+box.max.y)/2,teeth=mat.name==='Band teeth';
 for(let i=0;i<p.count;i++)c.fill((teeth?p.getY(i)>mid?.60:.30:.30)*Math.exp(-1*((box.max.z-p.getZ(i))/.040)**2)+.015,i*3,i*3+3);
 o.geometry.setAttribute('color',new T.BufferAttribute(c,3));mat.vertexColors=true;o.castShadow=false;
}
// Instruments go where the performance put them.
function follow(show,{moving}){
 const put=(o,p)=>{o.position.copy(p.position);o.quaternion.copy(p.quaternion);};
 put(moving.bass,show.bass);put(moving.guitar,show.guitar);put(moving.stickL,show.sticks.L);put(moving.stickR,show.sticks.R);
 for(const k of ['hat','crash','ride'])put(moving[k],show.cymbals[k]);
 moving.beater.rotation.x=-.75+.80*show.pedal;wearStrap(show.bodies.Guitarist,moving);
}
// From the end pin, up across the back, over the left shoulder and down to the heel of the neck.
const STRAP=[['spine04',[-.45,2.36,.10]],['spine03',[-.30,2.68,-.15]],['spine02',[-.10,3.0,-.245]],['spine01',[.12,3.36,-.225]],['clavicleL',[.20,3.55,-.02]],['clavicleL',[.23,3.40,.215]],['spine01',[.22,3.10,.35]],['spine02',[.19,2.75,.385]]].map(([bone,p])=>[bone,new T.Vector3(...p)]);
const path=new T.CatmullRomCurve3(Array.from({length:STRAP.length+2},()=>new T.Vector3()),false,'centripetal'),spot=new T.Vector3(),along=new T.Vector3(),out=new T.Vector3(),side=new T.Vector3(),core=new T.Vector3();
function wearStrap(body,{strap,guitar,strapPins}){
 path.points[0].copy(strapPins[0]).applyQuaternion(guitar.quaternion).add(guitar.position);path.points.at(-1).copy(strapPins[1]).applyQuaternion(guitar.quaternion).add(guitar.position);
 STRAP.forEach(([bone,p],i)=>path.points[i+1].copy(body.carried(bone,p)));
 const pos=strap.geometry.attributes.position,nor=strap.geometry.attributes.normal,n=pos.count/2;core.copy(body.pos('spine02'));
 for(let i=0;i<n;i++){const u=i/(n-1);path.getPoint(u,spot);path.getTangent(u,along);out.copy(spot).sub(core);out.y*=.8;out.addScaledVector(along,-out.dot(along)).normalize();side.crossVectors(along,out).multiplyScalar(.052);
  pos.setXYZ(i*2,spot.x+side.x,spot.y+side.y,spot.z+side.z);pos.setXYZ(i*2+1,spot.x-side.x,spot.y-side.y,spot.z-side.z);nor.setXYZ(i*2,out.x,out.y,out.z);nor.setXYZ(i*2+1,out.x,out.y,out.z);}
 pos.needsUpdate=nor.needsUpdate=true;
}

export function loadFurniture(scene){const loader=new GLTFLoader();function add(asset,x,y,z,scale,rotation){return loader.loadAsync(`./models/${asset}/${asset}.gltf`).then(({scene:root})=>{root.scale.setScalar(scale);root.rotation.y=rotation;root.position.set(x,y,z);root.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;if(o.material.map)o.material.map.anisotropy=4;}});scene.add(root);return root;});}return Promise.all([add('sofa_03',9.1,0,4.1,2.2,-Math.PI/2),add('gothic_coffee_table',7,0,.1,2.8,0)]);}
