import * as T from './vendor/three.module.js';
import {createSpider} from './spider.js?v=18';
import {loadMusicians,loadFurniture} from './musicians.js?v=18';
import {createAlcove} from './alcove.js?v=18';
import {createGarden} from './garden.js?v=18';
import {mergeStatic} from './batch.js?v=18';
import {createInterior} from './interior.js?v=18';
import {NODES} from './rules.js?v=18';
const V=(x,y,z)=>new T.Vector3(x,y,z);
// Calf skin that has been played: darker toward the hoop, pale and scuffed where the beater lands.
function skinTexture(){const c=document.createElement('canvas');c.width=c.height=512;const a=c.getContext('2d');let seed=7;const random=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296};
 a.fillStyle='#e9e0c8';a.fillRect(0,0,512,512);const edge=a.createRadialGradient(256,256,120,256,256,256);edge.addColorStop(0,'rgba(120,92,54,0)');edge.addColorStop(.8,'rgba(120,92,54,.2)');edge.addColorStop(.95,'rgba(70,48,26,.55)');edge.addColorStop(1,'rgba(40,26,14,.8)');a.fillStyle=edge;a.fillRect(0,0,512,512);
 for(let i=0;i<60;i++){const x=random()*512,y=random()*512,r=20+random()*70,g=a.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,`rgba(${i%2?'112,84,50':'255,250,232'},.09)`);g.addColorStop(1,'rgba(128,100,60,0)');a.fillStyle=g;a.fillRect(0,0,512,512);}
 a.lineCap='round';for(let i=0;i<150;i++){const t=random()*6.283,r=random()**.6*70,x=256+Math.cos(t)*r,y=290+Math.sin(t)*r;a.strokeStyle=`rgba(70,54,36,${.05+random()*.14})`;a.lineWidth=.6+random()*2;a.beginPath();a.moveTo(x,y);a.lineTo(x+(random()-.5)*26,y+(random()-.5)*26);a.stroke();}
 for(let i=0;i<14;i++){let x=random()*512,y=random()*512,t=random()*6.283;a.strokeStyle='rgba(96,70,40,.13)';a.lineWidth=.8;a.beginPath();a.moveTo(x,y);for(let k=0;k<14;k++){t+=(random()-.5)*.7;x+=Math.cos(t)*12;y+=Math.sin(t)*12;a.lineTo(x,y);}a.stroke();}
 const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;return t;}
function glowTexture(){const c=document.createElement('canvas');c.width=c.height=64;const a=c.getContext('2d'),g=a.createRadialGradient(32,32,0,32,32,32);g.addColorStop(0,'rgba(255,243,199,1)');g.addColorStop(.14,'rgba(255,210,131,.8)');g.addColorStop(.45,'rgba(234,158,83,.14)');g.addColorStop(1,'rgba(220,150,90,0)');a.fillStyle=g;a.fillRect(0,0,64,64);return new T.CanvasTexture(c)}
// Lets the page breathe between two long stretches of building.
const breathe=()=>new Promise(r=>setTimeout(r));
export async function makeWorld(scene){
 const band=loadMusicians(scene),furniture=loadFurniture(scene);const architecture=new T.Group();scene.add(architecture);const walkables=[],candles=[],glow=glowTexture();
 const mat=(color,roughness=.85,metalness=0)=>new T.MeshStandardMaterial({color,roughness,metalness});
 const wood=mat('#5a4130'),dark=mat('#182321'),gold=mat('#8e784f',.43,.7),stone=mat('#6c7265'),cream=mat('#c0bca2'),black=mat('#171e1f'),red=mat('#5b252b');
 const floorMat=mat('#a99e80');
 const wallMat=mat('#8b9989');
 const rugMat=mat('#bfb396'),stoneMat=mat('#778d80');
 const loader=new T.TextureLoader();
 // Materials that share an image share its upload, whatever their tiling.
 const sheets=new Map(),sheet=url=>{let s=sheets.get(url);if(!s){s={copies:[]};s.first=loader.load(url,()=>s.copies.forEach(t=>{t.needsUpdate=true;}));sheets.set(url,s);}const t=s.first.clone();s.copies.push(t);if(s.first.image)t.needsUpdate=true;return t;};
 function pbr(material,name,repeat=[1,1],strength=.7){for(const [channel,slot] of [['Diffuse','map'],['nor_gl','normalMap'],['rough','roughnessMap']]){const tex=sheet(`./textures/${name}_${channel}.jpg`);tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.repeat.set(...repeat);tex.anisotropy=4;if(channel==='Diffuse')tex.colorSpace=T.SRGBColorSpace;material[slot]=tex;}material.normalScale=new T.Vector2(strength,strength);material.needsUpdate=true;}
 pbr(floorMat,'wood_floor_worn',[5,5],.85);floorMat.color.set('#a59881');floorMat.roughness=.92;
 pbr(wood,'wood_floor_worn',[1,2],.35);wood.color.set('#6b4b32');
 pbr(stoneMat,'forest_floor',[5,5],.85);stoneMat.color.set('#8d9785');
 pbr(red,'quatrefoil_jacquard_fabric',[2,2],.4);red.color.set('#663635');
 pbr(cream,'quatrefoil_jacquard_fabric',[3,3],.25);cream.color.set('#c3bba7');cream.map=null;
 const panelling=loader.load('./textures/manor-panelling-v4.jpg');panelling.colorSpace=T.SRGBColorSpace;panelling.wrapS=T.RepeatWrapping;panelling.repeat.set(2,1);panelling.anisotropy=8;wallMat.map=panelling;wallMat.color.set('#b9b7a6');wallMat.bumpMap=panelling;wallMat.bumpScale=.025;
 const carpet=loader.load('./textures/persian-rug-v4.jpg');carpet.colorSpace=T.SRGBColorSpace;carpet.anisotropy=8;rugMat.map=carpet;rugMat.color.set('#cdc5b8');
 rugMat.normalMap=red.normalMap;rugMat.normalScale=new T.Vector2(.3,.3);rugMat.roughness=1;
 const silkMat=new T.MeshBasicMaterial({color:'#d4d0bc',transparent:true,opacity:.46,depthWrite:false});
 const mesh=(geo,m,x,y,z,parent=architecture)=>{const o=new T.Mesh(geo,m);o.position.set(x,y,z);parent.add(o);return o};
 const box=(x,y,z,w,h,d,m,parent)=>mesh(new T.BoxGeometry(w,h,d),m,x,y,z,parent);
 const ball=(x,y,z,r,m,parent,s=[1,1,1])=>{const seg=r<.06?8:r<.16?12:24,o=mesh(new T.SphereGeometry(r,seg,Math.round(seg*.66)),m,x,y,z,parent);o.scale.set(...s);return o};
 const cyl=(x,y,z,rt,rb,h,m,parent)=>mesh(new T.CylinderGeometry(rt,rb,h,Math.max(rt,rb)<.03?6:Math.max(rt,rb)<.1?10:Math.max(rt,rb)<.4?24:56),m,x,y,z,parent);
 const link=(a,b,r,m,parent=architecture)=>{const dir=b.clone().sub(a),o=cyl(0,0,0,r,r,dir.length(),m,parent);o.position.copy(a).add(b).multiplyScalar(.5);o.quaternion.setFromUnitVectors(V(0,1,0),dir.normalize());return o};
 const torus=(x,y,z,r,t,m,parent=architecture)=>mesh(new T.TorusGeometry(r,t,6,32),m,x,y,z,parent);
 function floor(x,y,z,w,d,m){const o=mesh(new T.PlaneGeometry(w,d),m,x,y,z);o.rotation.x=-Math.PI/2;walkables.push(o);return o}
 floor(0,0,0,24,24,floorMat);
 // The spider crawls at x, z = 11.5, so that is where the plaster is. Behind the
 // fireplace the wall steps back to make room for the hearth.
 const wall=(x,y,z,w,h,d)=>{const o=box(x,y,z,w,h,d,wallMat),u=o.geometry.attributes.uv,along=Math.max(w,d);for(let i=0;i<u.count;i++)u.setXY(i,((w>d?x:z)+12+(u.getX(i)-.5)*along)/24,(y+(u.getY(i)-.5)*h)/10);};
 wall(-11.85,5,0,.7,10,24);wall(0,5,11.85,23.6,10,.7);wall(11.85,5,-7.5,.7,10,9);wall(11.85,5,6.9,.7,10,10.2);wall(11.85,6.65,-.6,.7,6.7,4.8);wall(12,1.65,-.6,.35,3.3,4.8);
 box(-5.5,5,-12,13,10,.4,wallMat);box(9.5,5,-12,5,10,.4,wallMat);box(4,8.9,-12,6,2.2,.4,wallMat);
 box(0,9.735,0,24,.35,24,wood);
 // Dark timber ceiling, moulded coffers and the curved gallery lintel from the salon.
 for(let z=-10;z<=10;z+=2.5){box(0,9.7,z,24,.5,.22,wood);box(0,9.4,z,23,.08,.34,dark);}
 for(let x=-10;x<=10;x+=4)box(x,9.7,0,.32,.5,24,wood);
 const arch=new T.EllipseCurve(0,0,5.8,2.2,0,Math.PI,false,0);
 const archPts=arch.getPoints(40).map(p=>V(p.x,7.4+p.y,-8.6));
 mesh(new T.TubeGeometry(new T.CatmullRomCurve3(archPts),48,.16,8,false),wood,0,0,0);
 for(let side of [-1,1]){box(side*5.85,7.5,-8.6,.35,3,.5,wood);for(let k=0;k<3;k++)box(side*5.85,6.35+k*.14,-8.6,.6-k*.1,.1,.65,wood);}

 // Panelling, pilasters and cornices make the room readable at spider scale.
 for(let side of [-1,1]){for(let z=-10;z<=10;z+=4){box(side*11.6,4.7,z,.38,9.4,.4,wood);box(side*11.4,8.8,z,.7,.28,.8,gold)}for(let y of [.15,1.65,8.6,9.6]){if(side>0&&y<2){box(11.56,y,-7.5,.24,.12,9,gold);box(11.56,y,6.9,.24,.12,10.2,gold);}else box(side*11.56,y,0,.24,.12,24,gold);}}
 for(let y of [.15,1.65,8.6,9.6])box(0,y,11.56,24,.12,.24,gold);
 for(let x=-10;x<=10;x+=4){box(x,4.7,11.6,.4,9.4,.4,wood)}
 floor(0,.025,-1,12,14,rugMat);box(0,.2,-7,12,.4,4,wood);floor(0,.415,-7,12,4,wood);
 for(let x of [-5.8,5.8]){box(x,4.5,-9,.35,8.2,.4,gold);for(let i=0;i<9;i++){const o=cyl(x+(i-4)*.32,4.45,-9.5,.25,.25,8.3,red);o.scale.z=.65}}
 // Gallery and an accessible ramp, disguised as a folded runner beside the stairs.
 floor(-9,6,-7,5.5,3.5,wood);box(-9,5.83,-7,5.5,.34,3.5,wood);floor(2.75,6,-10.2,17.5,2.8,wood);box(2.75,5.83,-10.2,17.5,.34,2.8,wood);
 for(let x=-10.8;x<=10.8;x+=.75){if(x< -7.5)continue;cyl(x,6.75,-8.8,.045,.045,1.5,gold)}link(V(-7.5,7.5,-8.8),V(11.3,7.5,-8.8),.065,wood);
 for(let x of [-8,8]){box(x,3,-10.3,.25,6,.25,wood);box(x,5.2,-10.3,.55,.3,.5,wood)}
 const ramp=floor(-9,3,1.1,3.2,Math.sqrt(13.8**2+6**2),rugMat);ramp.rotation.x=-Math.PI/2+Math.atan2(6,13.8);
 // Boards carry the runner, so it can be crawled from below as well.
 const boards=box(-9,2.935,1.07,3.2,.1,15.04,wood);boards.rotation.x=Math.atan2(6,13.8);
 for(let i=0;i<20;i++){const y=(i+.5)*.3,z=8-i*.69;box(-10.9,y/2,z,1.2,y,.72,wood);cyl(-11.3,y+1,z,.04,.04,1.5,gold)}link(V(-11.3,1.2,8),V(-11.3,7.2,-5.8),.065,wood);
 // Carved wall panels and iron scrollwork, with depth at floor level.
 for(let side of [-1,1])for(let z=-9;z<11;z+=2){if(side>0&&Math.abs(z)===1)continue;for(let yy of [.25,1.4])box(side*11.49,yy,z,.12,.07,1.65,wood);for(let zz of [-.8,.8])box(side*11.49,.83,z+zz,.12,1.15,.06,wood);}
 for(let x=-7;x<11;x+=.75){for(let sign of [-1,1]){const scroll=torus(x+sign*.11,6.8,-8.8,.18,.017,black);scroll.scale.y=1.7;}ball(x,7.45,-8.8,.085,gold);}
 // Window balcony.
 floor(9.5,4,5.5,4,5,wood);box(9.5,3.85,5.5,4,.3,5,wood);box(11.68,6,5.5,.1,5.5,4.8,gold);
 for(let z of [3.3,5.5,7.7])box(11.35,6,z,.15,5,.09,wood);box(11.35,6,5.5,.15,.09,4.5,wood);
 function curtain(x,y,z,width,height,rotation=0,material=cream){const geo=new T.PlaneGeometry(width,height,36,28),p=geo.attributes.position;for(let i=0;i<p.count;i++){const xx=p.getX(i),yy=p.getY(i),f=(yy+height/2)/height;p.setZ(i,Math.sin(xx/width*Math.PI*14)*(.08+.15*(1-f))+Math.sin(f*4+xx)*.08);p.setY(i,yy+Math.cos(xx*4)*.05*(1-f));}geo.computeVertexNormals();const m=material.clone();m.side=T.DoubleSide;const c=mesh(geo,m,x,y,z);c.rotation.y=rotation;return c;}
 curtain(10.94,6,3.2,1.25,5.6,Math.PI/2);curtain(10.94,6,7.8,1.25,5.6,Math.PI/2);
 curtain(-5.3,4.9,-9.3,1.4,8.1,0,red);curtain(5.3,4.9,-9.3,1.4,8.1,0,red);
 // Candle dishes; the wax, the flames and the fireplace live in interior.js.
 function candle(x,y,z,height=.55){cyl(x,y-.06,z,.18,.22,.12,gold);candles.push({x,y,z,h:height})}
 candle(7,1.59,.1);
 // Suspended chandelier with long strands and crystal drops.
 const ring=torus(0,7.8,0,2.2,.08,gold);ring.rotation.x=Math.PI/2;const small=torus(0,8.8,0,1,.06,gold);small.rotation.x=Math.PI/2;link(V(0,8,0),V(0,10,0),.055,gold);
 for(let i=0;i<12;i++){const a=i*Math.PI/6,x=Math.cos(a)*2.2,z=Math.sin(a)*2.2;link(V(x,7.8,z),V(Math.cos(a),8.8,Math.sin(a)),.025,gold);candle(x,7.8,z,.35);link(V(x,7.7,z),V(x,7.15,z),.015,gold);mesh(new T.OctahedronGeometry(.15),cream,x,7.1,z)}
 // Cascading crystal chains catch candlelight as the spider moves below.
 const crystal=new T.MeshStandardMaterial({color:'#fff3d6',metalness:.35,roughness:.08,flatShading:true,envMapIntensity:7,emissive:'#6b4a22',emissiveIntensity:.35}),bead=new T.IcosahedronGeometry(.047,0);
 for(let tier=0;tier<3;tier++){const radius=2.2-tier*.62,yy=7.7+tier*.45;
  for(let i=0;i<24;i++){const a=i*Math.PI/12,b=(i+1)*Math.PI/12;for(let j=0;j<7;j++){const u=j/6,ang=a+(b-a)*u,cy=yy-Math.sin(u*Math.PI)*.45;mesh(bead,crystal,Math.cos(ang)*radius,cy,Math.sin(ang)*radius);}
   const len=.3+.25*(i%3);link(V(Math.cos(a)*radius,yy,Math.sin(a)*radius),V(Math.cos(a)*radius,yy-len,Math.sin(a)*radius),.007,gold);const drop=mesh(new T.OctahedronGeometry(.09),crystal,Math.cos(a)*radius,yy-len,Math.sin(a)*radius);drop.scale.y=2.2;
  }
 }
 for(let z of [-8,2,9])for(let x of [-10.8,10.8]){box(x,2.9,z,.3,.2,.5,gold);box(Math.sign(x)*11.2,2.87,z,.7,.1,.14,gold);box(Math.sign(x)*11.44,2.75,z,.12,.7,.34,gold);candle(x,3,z,.6)}
 await breathe();const garden=await createGarden(scene,{glow,earth:stoneMat,breathe});await breathe();walkables.push(...garden.walkables);
 let seed=42;const rand=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296};
 // Small domestic detail: books, glass and floor fibres.
 for(let i=0;i<8;i++){const o=box(5.4+i*.12,.12,5,.09,.24,.4,i%2?red:wood);o.rotation.z=.15*i}
 for(let i=0;i<90;i++){const x=(rand()-.5)*10,z=rand()*9+1;link(V(x,.03,z),V(x+.03,.035+rand()*.025,z+.05),.002,i%2?wood:gold)}
 const varnish=new T.MeshPhysicalMaterial({color:'#552912',map:wood.map,roughness:.64,clearcoat:.18,clearcoatRoughness:.5});const chrome=new T.MeshStandardMaterial({color:'#9b9d91',metalness:.85,roughness:.3});const drumSkin=new T.MeshStandardMaterial({color:'#c9bfa6',map:skinTexture(),roughness:.86});
 const bandProps=new T.Group();scene.add(bandProps);
 function instruments(x,z,role){const g=new T.Group();bandProps.add(g);g.position.set(x,.42,z);
 function instrument(cx,cy,cz,scale){const outline=new T.Shape();outline.moveTo(0,1.1);outline.bezierCurveTo(-.6,1.15,-.67,.65,-.34,.36);outline.bezierCurveTo(-.25,.2,-.5,.05,-.61,-.2);outline.bezierCurveTo(-1,-1.1,1,-1.1,.61,-.2);outline.bezierCurveTo(.5,.05,.25,.2,.34,.36);outline.bezierCurveTo(.67,.65,.6,1.15,0,1.1);const geo=new T.ExtrudeGeometry(outline,{depth:.2,bevelEnabled:true,bevelSize:.055,bevelThickness:.04,bevelSegments:3,steps:1,curveSegments:20});const inst=mesh(geo,varnish,cx,cy,cz,g);inst.scale.setScalar(scale);return inst;}
 if(role==='guitar'){
 const guitar=new T.Group();g.add(guitar);guitar.position.set(0,1.9,.4);guitar.rotation.z=-1.27;
 const lacquer=new T.MeshPhysicalMaterial({color:'#151914',roughness:.42,clearcoat:.3,clearcoatRoughness:.42});
 const outline=new T.Shape();outline.moveTo(0,.52);
 outline.bezierCurveTo(-.14,.43,-.2,.91,-.37,.64);outline.bezierCurveTo(-.60,.43,-.25,.12,-.34,-.06);
 outline.bezierCurveTo(-.82,-.75,.82,-.75,.34,-.06);outline.bezierCurveTo(.25,.12,.60,.43,.37,.64);outline.bezierCurveTo(.2,.91,.14,.43,0,.52);
 mesh(new T.ExtrudeGeometry(outline,{depth:.16,bevelEnabled:true,bevelSize:.022,bevelThickness:.02,bevelSegments:3,curveSegments:24}),lacquer,0,0,0,guitar);
 const binding=new T.CatmullRomCurve3(outline.getPoints(70).map(p=>V(p.x,p.y,.181)),true);mesh(new T.TubeGeometry(binding,160,.008,5,true),cream,0,0,0,guitar);
 box(0,1.18,.17,.115,1.5,.08,wood,guitar);box(0,1.16,.219,.105,1.48,.022,black,guitar);box(0,1.99,.17,.18,.3,.065,lacquer,guitar);
 box(0,-.25,.207,.3,.045,.035,chrome,guitar);box(0,-.36,.207,.25,.035,.035,chrome,guitar);
 for(const y of [.1,.36]){box(0,y,.201,.29,.083,.035,cream,guitar);box(0,y,.224,.25,.058,.021,chrome,guitar);for(let j=0;j<6;j++)ball((j-2.5)*.039,y,.238,.008,black,guitar,[1,1,.3]);}
 for(const side of [-1,1]){const c=new T.CatmullRomCurve3([V(side*.28,.26,.185),V(side*.24,.15,.185),V(side*.33,.03,.185),V(side*.3,-.10,.185)]);mesh(new T.TubeGeometry(c,18,.012,6,false),black,0,0,0,guitar);}
 for(let i=0;i<4;i++){const knob=cyl(.25+(i%2)*.12,-.26-Math.floor(i/2)*.13,.205,.022,.026,.025,cream,guitar);knob.rotation.x=Math.PI/2;}
 for(let j=0;j<15;j++){const yy=.46+j*.087;link(V(-.052,yy,.239),V(.052,yy,.239),.004,chrome,guitar);}
 for(let j=0;j<6;j++){const xx=(j-2.5)*.012;link(V(xx,-.27,.244),V(xx,2.11,.244),.0018,chrome,guitar);const side=j%2?-1:1,yy=1.89+Math.floor(j/2)*.09;link(V(side*.07,yy,.17),V(side*.135,yy,.17),.013,chrome,guitar);ball(side*.14,yy,.17,.025,cream,guitar,[1,1,.65]);}
 }
 if(role==='bass'){box(.65,1.12,.75,.18,.65,.06,black,g);box(.65,1.62,.76,.34,.06,.05,cream,g);for(let j=0;j<4;j++){link(V(.65,4.03+j*.09,.55),V(.85,4.03+j*.09,.55),.014,chrome,g);ball(.86,4.03+j*.09,.55,.04,black,g,[1,.6,1]);}instrument(.65,1.6,.4,1);link(V(.65,.05,.55),V(.65,4.3,.55),.045,gold,g);box(.65,3.3,.65,.12,2.1,.08,black,g);for(let k=0;k<4;k++)link(V(.605+k*.03,.6,.71),V(.605+k*.03,4.25,.71),.003,gold,g);for(let side of [-1,1]){const a=.65+side*.3,curve=new T.CatmullRomCurve3([V(a+side*.045,1.94,.705),V(a-side*.04,1.78,.705),V(a+side*.04,1.56,.705),V(a-side*.04,1.41,.705)]);mesh(new T.TubeGeometry(curve,18,.019,6,false),black,0,0,0,g);ball(a+side*.045,1.94,.706,.035,black,g,[1,1,.1]);ball(a-side*.04,1.41,.706,.034,black,g,[1,1,.1]);}}
 if(role==='drummer'){const drum=cyl(0,.75,1,.8,.8,.7,wood,g);drum.rotation.x=Math.PI/2;const skin=cyl(0,.75,1.37,.76,.76,.035,drumSkin,g);skin.rotation.x=Math.PI/2;for(let s of [-1,1]){cyl(s*1.05,1.7,.7,.45,.45,.45,wood,g);cyl(s*1.05,1.94,.7,.44,.44,.025,drumSkin,g);cyl(s*1.4,1.3,.8,.025,.025,2.6,gold,g);const profile=[new T.Vector2(0,.07),new T.Vector2(.12,.07),new T.Vector2(.2,.01),new T.Vector2(.62,-.03),new T.Vector2(.65,-.035)];mesh(new T.LatheGeometry(profile,40),gold,s*1.4,2.6,.8,g);for(let a=0;a<3;a++){const k=a*Math.PI*2/3;link(V(s*1.4,.15,.8),V(s*1.4+Math.cos(k)*.45,.025,.8+Math.sin(k)*.45),.02,chrome,g);}if(s===1){cyl(0,.7,0,.035,.035,1.4,chrome,g);cyl(0,1.4,0,.4,.4,.16,black,g)}}}
 else{cyl(.2,1.5,1.15,.025,.025,3,gold,g);const mic=ball(.2,3.32,1.15,.115,chrome,g,[.72,1.65,1]);for(let i=0;i<7;i++){const ring=torus(.2,3.19+i*.04,1.15,.091,.009,black,g);ring.rotation.x=Math.PI/2;}for(let a=0;a<3;a++){const k=a*Math.PI*2/3;link(V(.2,.18,1.15),V(.2+Math.cos(k)*.4,.015,1.15+Math.sin(k)*.4),.02,chrome,g);}}return g}
 for(let i=0;i<10;i++){const a=i*Math.PI/5;link(V(Math.cos(a)*.77,1.17+Math.sin(a)*.77,-7.55),V(Math.cos(a)*.77,1.17+Math.sin(a)*.77,-6.75),.016,gold);};
 instruments(-2.8,-6.6,'bass');instruments(2.4,-6.1,'guitar');instruments(0,-8.1,'drummer');mergeStatic(bandProps);await breathe();
 const alcove=createAlcove(scene,{wood,red,gold,cream},walkables,(x,y,z)=>candles.push({x,y:y-.62,z,h:.59})),cat=alcove.cat;
 function spider(x,y,z,size=.2){const g=createSpider(size/.2);g.position.set(x,y,z);scene.add(g);return g;}
 const companion=spider(10,4.02,7,.18);companion.visible=false;
 // She keeps to her web until you are there; then she turns, and lifts both forelegs to you.
 const AWAY=2.5,TOWARD=.845,ease=u=>{u=Math.max(0,Math.min(1,u));return u*u*(3-2*u);};
 function greet(since){const turn=ease((since-.35)/1.3),rise=ease((since-1.5)/.6);companion.rotation.y=AWAY+(TOWARD-AWAY)*turn+Math.sin(since*1.3)*.03;
  if(since>0)companion.userData.animate(since,turn>0&&turn<1);const {limbs}=companion.userData;limbs[0].rotation.x=rise*(.6+.17*Math.sin(since*5.2));limbs[4].rotation.x=rise*(.6+.17*Math.sin(since*5.2+1.1));companion.rotation.x=rise*.05;}
 greet(0);
 function thread(points,parent=architecture,material=silkMat){const curve=new T.CatmullRomCurve3(points);return mesh(new T.TubeGeometry(curve,30,.0015,4,false),material,0,0,0,parent)}
 for(let i=0;i<12;i++){const a=i*Math.PI/6;thread([V(10,4.3,7),V(10+Math.cos(a)*.65,4.3+Math.sin(a)*.65-.06,7.1),V(10+Math.cos(a)*1.2,4.3+Math.sin(a)*1.2,7.4)]);}
 for(let ring=1;ring<=7;ring++){const points=[];for(let i=0;i<=48;i++){const a=i*Math.PI/24,r=ring*.145;points.push(V(10+Math.cos(a)*r,4.3+Math.sin(a)*r-.035*Math.sin(a*6)**2,7+.32*r*r));}thread(points);}
 await breathe();const interior=createInterior(scene,{architecture,wood,black,gold,wall:wallMat,rug:rugMat,candles,nodes:NODES}),nodes=interior.nodes;
 await breathe();
 // Broken route, visible against the dark wall.
 thread([V(-8,.15,8),V(-9,2,5),V(-9,4.8,-2),V(-9,6.25,-7)]);
 // Merge static architecture by material to keep mobile draw calls down.
 mergeStatic(architecture,{keep:new Set(walkables),zone:c=>c.z< -12.3?'garden':c.z< -4.4&&c.y<8.6?'stage':'hall',noCast:zone=>zone!=='stage'});
 scene.updateMatrixWorld(true);
 // What the spider can stand on out there and beside the fire, in the shape solids.js expects.
 const {x,y,z,r}=garden.pond,solids=[{type:'cylinder',c:[x,y-.2,z],r,half:.2,axis:1,surface:'water'},...garden.colliders.filter(c=>!['wall','railing'].includes(c.kind)).map(c=>({...c,surface:{trunk:'wood',branch:'wood',hedge:'leaf'}[c.kind]||'stone'})),...interior.colliders];
 return {solids,ready:Promise.all([band.ready,furniture,alcove.ready]),bedField:alcove.bedField,nodes,interior,garden,companion,greet,cat,bird:garden.bird,thread,spider,
  // t follows the song and may jump; dt is always the real frame time.
  update(t,collected,{dt=0,camera,reduced=false}={}){band.update(t,camera);garden.update(t,dt,{camera});alcove.update(t);companion.userData.animate(t);interior.update(t,dt,{cameraPos:camera?.position,collected,reduced});}};
}
