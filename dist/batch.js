import * as T from './vendor/three.module.js';
import {mergeGeometries} from './vendor/BufferGeometryUtils.js';
// Static props are authored one piece at a time and drawn as a few merged
// meshes. Splitting by zone keeps frustum culling (and the stage shadow map)
// from paying for the garden while the spider is in the hall, and vice versa.
const ATTRIBUTES=['position','normal','uv'];
function normalized(mesh,toRoot){
 const geo=mesh.geometry.clone();for(const name of Object.keys(geo.attributes))if(!ATTRIBUTES.includes(name))geo.deleteAttribute(name);
 const count=geo.attributes.position.count;geo.morphAttributes={};
 if(!geo.attributes.normal)geo.computeVertexNormals();
 if(!geo.attributes.uv)geo.setAttribute('uv',new T.BufferAttribute(new Float32Array(count*2),2));
 if(!geo.index)geo.setIndex(Array.from({length:count},(_,i)=>i));
 return geo.applyMatrix4(toRoot.multiply(mesh.matrixWorld));
}
export function mergeStatic(root,{keep=new Set(),zone=()=>'',noCast=()=>false}={}){
 root.updateMatrixWorld(true);const inverse=root.matrixWorld.clone().invert(),batches=new Map(),gone=[],center=new T.Vector3();
 root.traverse(o=>{if(!o.isMesh||o.isSkinnedMesh||o.isInstancedMesh||keep.has(o)||Array.isArray(o.material))return;
  const geo=normalized(o,inverse.clone());geo.computeBoundingBox();geo.boundingBox.getCenter(center);const key=zone(center);
  if(!batches.has(o.material))batches.set(o.material,new Map());const zones=batches.get(o.material);
  if(!zones.has(key))zones.set(key,[]);zones.get(key).push(geo);gone.push(o);});
 for(const [material,zones] of batches)for(const [key,geos] of zones){
  const mesh=new T.Mesh(mergeGeometries(geos,false),material);mesh.name=`static ${key}`.trim();mesh.castShadow=!noCast(key)&&!material.transparent;mesh.receiveShadow=true;
  mesh.userData.noCast=noCast(key);root.add(mesh);geos.forEach(g=>g.dispose());}
 gone.forEach(o=>o.removeFromParent());return root;
}
// Skinned characters are culled by the sphere around their current pose, padded
// for the small performance loops. Without it they are drawn from every room.
export function cullPosed(root,padding=1.25){root.updateMatrixWorld(true);root.traverse(o=>{if(!o.isSkinnedMesh)return;o.computeBoundingSphere();o.boundingSphere.radius*=padding;o.frustumCulled=true;});}
