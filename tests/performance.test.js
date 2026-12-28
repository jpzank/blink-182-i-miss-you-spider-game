import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from '../dist/vendor/three.module.js';
import {Performance,writeSong,energy,SONG,PLACES,KIT,VOCALS} from '../dist/performance.js';
import {Solids,furnitureSolids} from '../dist/solids.js';
// The musicians' skeletons, straight from the shipped file; no renderer needed.
function skeletons(){
 const b=readFileSync(new URL('../dist/models/musicians-v7.glb',import.meta.url)),model=JSON.parse(b.subarray(20,20+b.readUInt32LE(12)).toString()),joints=new Set(model.skins.flatMap(s=>s.joints));
 const nodes=model.nodes.map((n,i)=>{const o=joints.has(i)?new T.Bone():new T.Object3D();o.name=(n.name||'').replace(/[[\].:/]/g,'');if(n.translation)o.position.fromArray(n.translation);if(n.rotation)o.quaternion.fromArray(n.rotation);if(n.scale)o.scale.fromArray(n.scale);return o;});
 model.nodes.forEach((n,i)=>n.children?.forEach(c=>nodes[i].add(nodes[c])));
 return Object.fromEntries(model.scenes[0].nodes.map(i=>[nodes[i].name,nodes[i]]));
}
const show=new Performance(skeletons()),step=1/60;
test('the written song is in order, repeats nothing at once and stays inside its length',()=>{
 const song=writeSong();
 for(const k of ['pluck','fret','stop','chord','pick','right','left','kick','heel']){const e=song[k].events;assert.ok(e.length>50,k);assert.ok(e.every((x,i)=>Number.isFinite(x.t)&&x.t>-1&&x.t<SONG+.1&&(!i||x.t>=e[i-1].t)),k);}
 for(const hand of ['right','left'])for(const e of song[hand].events)assert.ok(KIT.hit[e.on],`${hand} hits ${e.on}`);
 assert.ok(energy(130)>energy(40)&&energy(40)>energy(5),'the choruses are played harder');
 assert.deepEqual(writeSong().pluck.events,song.pluck.events,'every visitor sees the same show');
});
test('hands stay on their strings and sticks land where they aim',()=>{
 const far={fret:0,pluck:0,stick:0};let strokes=0;
 for(let t=0;t<SONG;t+=.05){show.update(t);
  for(const [i,mark] of [...show.touch.Bassist.left,...show.touch.Guitarist.left.map(m=>[...m,'Guitarist'])].map(([i,m,who='Bassist'])=>[i,show.bodies[who].fingertip('L',i).distanceTo(m)]))far.fret=Math.max(far.fret,mark);
  for(const [i,m] of show.touch.Bassist.right)far.pluck=Math.max(far.pluck,show.bodies.Bassist.fingertip('R',i).distanceTo(m));
 }
 for(const [hand,track] of [['R',show.song.right],['L',show.song.left]])for(const e of track.events){if(e.t<0||e.t>SONG)continue;show.update(e.t+.001);const k=show.touch[hand];strokes++;far.stick=Math.max(far.stick,k.tip.distanceTo(k.mark));}
 // One unit is about 47 cm, so .1 is the width of a hand.
 assert.ok(strokes>500);assert.ok(far.fret<.08,`fretting ${far.fret}`);assert.ok(far.pluck<.1,`plucking ${far.pluck}`);assert.ok(far.stick<.14,`sticks ${far.stick}`);
});
test('nobody twitches: every joint stays finite and within human speed',()=>{
 const limits={head:[1.6,7],spine01:[.8,5],lowerarm01L:[7,11],lowerarm01R:[7,11],wristL:[7,12],wristR:[7,12],lowerleg01L:[2.6,4],lowerleg01R:[2.6,4]},last={};
 for(let t=1;t<SONG;t+=step){show.update(t,{dt:step});
  for(const who in PLACES)for(const bone in limits){const b=show.bodies[who],p=b.pos(bone).clone(),q=b.turnOf(bone).clone(),k=who+bone,was=last[k];assert.ok(Number.isFinite(p.x+p.y+p.z+q.x+q.y+q.z+q.w),k+' at '+t);
   if(was){const speed=p.distanceTo(was.p)/step,turn=q.angleTo(was.q)/step;assert.ok(speed<limits[bone][0]&&turn<limits[bone][1],`${who} ${bone} at ${t.toFixed(2)}: ${speed.toFixed(2)} units/s, ${turn.toFixed(1)} rad/s`);}
   last[k]={p,q};}
 }
});
test('mouths open only in the sung sections, and a close visitor is noticed',()=>{
 for(const [who,[from,to]] of Object.entries(VOCALS)){let sung=0;for(let t=0;t<SONG;t+=.1){const v=show.voice(who,t);if(t<from-3||t>to+3)assert.ok(v.open<.05,`${who} at ${t}`);sung=Math.max(sung,v.open);}assert.ok(sung>.8);}
 const [x,y,z]=PLACES.Drummer,visitor={x:x+.9,y:y+2.9,z:z+1.2};let k=0;for(let t=100;t<112;t+=step){show.update(t,{visitor,dt:step});k=Math.max(k,show.guest.Drummer);}
 assert.ok(k>.5);show.update(10,{dt:10});assert.ok(show.guest.Drummer<.01);
});
test('the spider can stand on the kit where the sticks land',()=>{
 const solids=new Solids(furnitureSolids()),[x,y,z]=PLACES.Drummer;
 for(const [name,p] of Object.entries(KIT.hit)){const d=solids.distance(x+p[0],y+p[1],z+p[2]);assert.ok(Math.abs(d)<.1,`${name}: ${d.toFixed(3)}`);}
});
