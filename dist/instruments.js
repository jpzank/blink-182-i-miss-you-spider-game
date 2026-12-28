import * as T from './vendor/three.module.js';
import {mergeStatic} from './batch.js?v=20';
import {BASS,GUITAR,KIT,STICK,MICS,PLACES} from './performance.js?v=20';
// The band's instruments, built to scale with the men who play them (one unit
// is about 47 cm). Strings, heads and cymbals sit exactly where performance.js
// expects fingers and sticks to land. Things that move with a player are their
// own small groups; stands and drums are merged and never touched again.
const V=(x,y,z)=>new T.Vector3(x,y,z),TAU=Math.PI*2;
const canvas=(w,h,draw)=>{const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;return t;};
const rng=seed=>()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
// Sunburst over straight-grained spruce, darker where the edge was sprayed.
const burst=(middle,edge,grain,seed)=>canvas(512,512,(c,w,h)=>{
 const r=rng(seed);c.fillStyle=middle;c.fillRect(0,0,w,h);
 for(let i=0;i<260;i++){c.fillStyle=`rgba(${grain},${.03+r()*.09})`;const x=r()*w;c.fillRect(x,0,.6+r()*2.4,h);}
 for(let i=0;i<50;i++){c.strokeStyle=`rgba(${grain},.05)`;c.beginPath();const y=r()*h;c.moveTo(0,y);c.bezierCurveTo(w*.3,y+r()*30-15,w*.6,y+r()*30-15,w,y);c.stroke();}
 const g=c.createRadialGradient(w/2,h/2,w*.16,w/2,h/2,w*.56);g.addColorStop(0,'rgba(0,0,0,0)');g.addColorStop(.55,edge.replace('$','.35'));g.addColorStop(1,edge.replace('$','.94'));c.fillStyle=g;c.fillRect(0,0,w,h);
 for(let i=0;i<90;i++){c.strokeStyle=`rgba(${r()>.5?'235,205,160':'10,6,4'},${r()*.16})`;c.lineWidth=.5+r();c.beginPath();const x=r()*w,y=r()*h;c.moveTo(x,y);c.lineTo(x+(r()-.5)*36,y+(r()-.5)*36);c.stroke();}
});
// Closed outline from half a profile: [half width, height] from bottom to top.
function outline(points,samples=26){
 const half=new T.CatmullRomCurve3(points.map(([x,y])=>V(x,y,0)),false,'centripetal').getPoints(points.length*7).map(p=>V(Math.max(0,p.x),p.y,0));
 return [...half,...half.slice(1,-1).reverse().map(p=>V(-p.x,p.y,0))];
}
// An arched plate over an outline: rings shrink towards a spine line while the wood rises.
function plate(points,z,arch,{rings=9,flip=false,edge=.012}={}){
 const n=points.length,ys=points.map(p=>p.y),lo=Math.min(...ys),hi=Math.max(...ys),pos=[],uv=[],index=[],cy=y=>lo+(hi-lo)*.5+(y-lo-(hi-lo)*.5);
 for(let k=0;k<=rings;k++){const s=1-k/rings;for(const p of points){const x=p.x*s,y=cy(p.y)*(1)+((lo+hi)/2-p.y)*(1-s)*.62;const rise=k===0?0:edge+arch*Math.sin(Math.min(1,(1-s)*1.25)*Math.PI/2)**1.4;pos.push(x,y,z+(flip?-1:1)*rise);uv.push(.5+x/(hi-lo),(y-lo)/(hi-lo));}}
 for(let k=0;k<rings;k++)for(let i=0;i<n;i++){const a=k*n+i,b=k*n+(i+1)%n,c=a+n,d=b+n;flip?index.push(a,c,b,b,c,d):index.push(a,b,c,b,d,c);}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(index);g.computeVertexNormals();return g;
}
function ribs(points,z0,z1,inset=.97){
 const n=points.length,pos=[],uv=[],index=[];for(const z of [z0,(z0+z1)/2,z1])points.forEach((p,i)=>{pos.push(p.x*inset,p.y,z);uv.push(i/n*6,z*2);});
 for(let k=0;k<2;k++)for(let i=0;i<n;i++){const a=k*n+i,b=k*n+(i+1)%n,c=a+n,d=b+n;index.push(a,b,c,b,d,c);}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(index);g.computeVertexNormals();return g;
}
// A bar whose half-round section changes along y: [y, half width, front z, back z].
function neckOf(sections,round=9){
 const pos=[],uv=[],index=[],m=round+3;for(const [y,w,f,b] of sections){const r=[[-w,f],[w,f]];for(let i=0;i<=round;i++){const a=Math.PI*i/round;r.push([Math.cos(a)*w,mix2(f,b,Math.sin(a)**.8)]);}for(const [x,z] of r){pos.push(x,y,z);uv.push(x*2+.5,y);}}
 for(let k=0;k<sections.length-1;k++)for(let i=0;i<m;i++){const a=k*m+i,b=k*m+(i+1)%m,c=a+m,d=b+m;index.push(a,b,c,b,d,c);}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(index);g.computeVertexNormals();return g;
}
const mix2=(a,b,u)=>a+(b-a)*u;

export function createInstruments(scene,{wood,black,gold,cream}){
 const chrome=new T.MeshStandardMaterial({color:'#a9aaa0',metalness:.9,roughness:.27}),steel=new T.MeshStandardMaterial({color:'#b9b4a4',metalness:.8,roughness:.35}),brass=new T.MeshStandardMaterial({color:'#b48d47',metalness:.5,roughness:.36,side:T.DoubleSide}),ebony=new T.MeshStandardMaterial({color:'#15110f',roughness:.42}),hole=new T.MeshStandardMaterial({color:'#050403',roughness:1}),leather=new T.MeshStandardMaterial({color:'#1a1512',roughness:.72,side:T.DoubleSide}),maple=new T.MeshStandardMaterial({color:'#b98f58',roughness:.55});
 const bassWood=new T.MeshPhysicalMaterial({color:'#ffffff',map:burst('#8a4a1e','rgba(28,12,5,$)','60,26,10',5),roughness:.42,clearcoat:.5,clearcoatRoughness:.3}),bassRibs=new T.MeshPhysicalMaterial({color:'#4a2411',roughness:.42,clearcoat:.5,clearcoatRoughness:.3});
 const lacquer=new T.MeshPhysicalMaterial({color:'#ffffff',map:burst('#4b2a17','rgba(8,6,5,$)','20,10,5',9),roughness:.46,specularIntensity:.4,clearcoat:.22,clearcoatRoughness:.24}),rim=new T.MeshPhysicalMaterial({color:'#17100c',roughness:.46,specularIntensity:.4,clearcoat:.22,clearcoatRoughness:.24});
 const shell=new T.MeshPhysicalMaterial({color:'#23201e',roughness:.42,clearcoat:.45,clearcoatRoughness:.3});
 const head=new T.MeshStandardMaterial({map:canvas(512,512,(c,w)=>{const r=rng(3);c.fillStyle='#d3cab2';c.fillRect(0,0,w,w);for(let i=0;i<700;i++){const a=r()*TAU,d=Math.sqrt(r())*w*.5;c.fillStyle=`rgba(90,74,50,${r()*.05})`;c.beginPath();c.arc(w/2+Math.cos(a)*d,w/2+Math.sin(a)*d,2+r()*9,0,7);c.fill();}
  // Brushed and beaten thin in the middle.
  for(let i=0;i<900;i++){const a=r()*TAU,d=Math.abs(r()+r()-1)*w*.3;c.strokeStyle=`rgba(62,52,40,${.03+r()*.09})`;c.lineWidth=.6+r()*1.6;c.beginPath();const x=w/2+Math.cos(a)*d,y=w/2+Math.sin(a)*d,k=r()*TAU;c.moveTo(x,y);c.lineTo(x+Math.cos(k)*22,y+Math.sin(k)*22);c.stroke();}
  const g=c.createRadialGradient(w/2,w/2,w*.36,w/2,w/2,w*.5);g.addColorStop(0,'rgba(60,46,28,0)');g.addColorStop(1,'rgba(60,46,28,.5)');c.fillStyle=g;c.fillRect(0,0,w,w);}),roughness:.8});
 const add=(geo,m,parent,x=0,y=0,z=0)=>{const o=new T.Mesh(geo,m);o.position.set(x,y,z);parent.add(o);return o;};
 const box=(x,y,z,w,h,d,m,g)=>add(new T.BoxGeometry(w,h,d),m,g,x,y,z);
 const cyl=(x,y,z,r1,r2,h,m,g,seg=28)=>add(new T.CylinderGeometry(r1,r2,h,seg),m,g,x,y,z);
 const rod=(a,b,r,m,g,seg=8)=>{const o=add(new T.CylinderGeometry(r,r,a.distanceTo(b),seg),m,g);o.position.copy(a).add(b).multiplyScalar(.5);o.quaternion.setFromUnitVectors(V(0,1,0),b.clone().sub(a).normalize());return o;};
 const tube=(points,r,m,g,{closed=false,n=48,seg=6}={})=>add(new T.TubeGeometry(new T.CatmullRomCurve3(points,closed),n,r,seg,closed),m,g);
 const ball=(x,y,z,r,m,g,s)=>{const o=add(new T.SphereGeometry(r,16,12),m,g,x,y,z);if(s)o.scale.set(...s);return o;};
 const fixed=new T.Group();fixed.name='Band stands and drums';scene.add(fixed);
 const spot=who=>{const g=new T.Group();g.position.set(...PLACES[who]);return g;};
 const moving={},bassAt=spot('Bassist'),guitarAt=spot('Guitarist'),drumsAt=spot('Drummer');scene.add(bassAt,guitarAt,drumsAt);
 const part=(name,parent)=>{const g=new T.Group();g.name=name;parent.add(g);moving[name]=g;return g;};

 // ------------------------------------------------------------- upright bass
 {
  const g=part('bass',bassAt),pts=outline([[0,.27],[.26,.29],[.50,.40],[.655,.64],[.66,.92],[.55,1.14],[.445,1.24],[.40,1.42],[.425,1.60],[.50,1.70],[.51,1.86],[.44,2.08],[.30,2.27],[.15,2.40],[.075,2.47],[0,2.48]]);
  add(plate(pts,.15,.085),bassWood,g);add(plate(pts,-.15,.05,{flip:true}),bassWood,g);add(ribs(pts,-.155,.155,.968),bassRibs,g);
  for(const z of [.157,-.157])tube(pts.map(p=>V(p.x*.985,p.y,z)),.011,ebony,g,{closed:true,n:150,seg:5});
  // f-holes with their nicks, cut either side of the bridge.
  for(const s of [-1,1]){const f=[[.20,1.50],[.235,1.545],[.265,1.50],[.245,1.38],[.265,1.20],[.300,1.03],[.285,.91],[.315,.865],[.345,.905]].map(([x,y])=>V(s*(x+.02),y,.236-Math.abs(x-.05)*.12));tube(f,.0135,hole,g,{n:40,seg:5}).scale.z=1;ball(s*.232,1.505,.219,.03,hole,g,[1,1,.35]);ball(s*.352,.90,.197,.036,hole,g,[1,1,.35]);}
  add(neckOf([[2.34,.098,BASS.boardZ(2.34)-.045,-.10],[2.52,.08,BASS.boardZ(2.52)-.045,-.10],[2.7,.068,BASS.boardZ(2.7)-.045,-.05],[3.0,.062,BASS.boardZ(3)-.045,-.02],[3.3,.055,BASS.boardZ(3.3)-.045,-.005]]),bassRibs,g);
  add(neckOf([[BASS.board,.118,BASS.boardZ(BASS.board),BASS.boardZ(BASS.board)-.05],[2.4,.092,BASS.boardZ(2.4),BASS.boardZ(2.4)-.05],[BASS.nut,.057,BASS.boardZ(BASS.nut),BASS.boardZ(BASS.nut)-.05]],5),ebony,g);
  box(0,BASS.nut+.012,BASS.boardZ(BASS.nut)-.012,.112,.024,.05,cream,g);
  // Pegbox, scroll and the four brass machines.
  add(neckOf([[3.31,.056,.10,-.03],[3.45,.066,.07,-.06],[3.62,.056,.03,-.09],[3.72,.045,0,-.10]]),bassRibs,g);
  const curl=[];for(let i=0;i<=44;i++){const a=i/44*TAU*1.7-1.2,r=.118*(1-i/58);curl.push(V(0,3.78+Math.sin(a)*r,-.045+Math.cos(a)*r));}for(const s of [-.028,.028])tube(curl.map(p=>V(s*(1+(.12-p.distanceTo(V(0,3.78,-.045)))*9),p.y,p.z)),.03,bassRibs,g,{n:70,seg:7});cyl(0,3.78,-.045,.026,.026,.2,bassRibs,g).rotation.z=Math.PI/2;
  for(let i=0;i<4;i++){const s=i%2?1:-1,y=3.42+Math.floor(i/2)*.13+(i%2)*.035;box(s*.066,y,-.005,.012,.10,.085,brass,g);cyl(s*.1,y,-.005,.013,.013,.09,brass,g,10).rotation.z=Math.PI/2;const key=cyl(s*.165,y,-.005,.042,.042,.012,brass,g,14);key.scale.z=.62;}
  // Bridge, tailpiece and strings.
  const br=new T.Shape();br.moveTo(-.16,0);br.lineTo(-.135,.13);br.bezierCurveTo(-.12,.2,-.13,.27,-.105,.285);br.quadraticCurveTo(0,.325,.105,.285);br.bezierCurveTo(.13,.27,.12,.2,.135,.13);br.lineTo(.16,0);br.lineTo(.08,0);br.quadraticCurveTo(0,.12,-.08,0);const heart=new T.Path();heart.absarc(0,.18,.03,0,TAU);br.holes.push(heart);
  const bridge=add(new T.ExtrudeGeometry(br,{depth:.035,bevelEnabled:false,curveSegments:10}),maple,g,0,BASS.bridge+.018,.212);bridge.rotation.x=Math.PI/2;bridge.scale.y=.92;bridge.scale.z=1;
  const tail=new T.Shape();tail.moveTo(-.035,.36);tail.lineTo(-.085,.88);tail.quadraticCurveTo(0,.93,.085,.88);tail.lineTo(.035,.36);tail.closePath();const tp=add(new T.ExtrudeGeometry(tail,{depth:.035,bevelEnabled:true,bevelSize:.008,bevelThickness:.012,bevelSegments:2}),ebony,g,0,0,.17);tp.rotation.x=-.115;tp.position.set(0,.02,.225);
  rod(V(0,.3,.13),V(0,.40,.27),.012,black,g);rod(V(0,.30,0),V(0,.05,0),.019,chrome,g);cyl(0,.27,0,.045,.06,.07,ebony,g,14);ball(0,.028,0,.028,black,g);
  for(let i=0;i<4;i++){const r=[.0068,.0058,.0047,.0040][i],top=V(BASS.stringX(i,BASS.nut),BASS.nut+.02,BASS.stringZ(BASS.nut)),mid=V(BASS.stringX(i,BASS.bridge),BASS.bridge,BASS.stringZ(BASS.bridge)+.012);rod(top,mid,r,steel,g,6);rod(mid,V((i-1.5)*.036,.88,.33),r,steel,g,6);rod(top,V((i%2?1:-1)*.03,3.42+Math.floor(i/2)*.13,.03),r,steel,g,5);}
 }

 // ------------------------------------------------------------ hollow guitar
 {
  const g=part('guitar',guitarAt),pts=outline([[0,-.53],[.20,-.52],[.36,-.43],[.435,-.26],[.41,-.08],[.315,.04],[.285,.13],[.31,.25],[.325,.36],[.27,.46],[.17,.50],[.08,.47],[0,.455]]);
  add(plate(pts,.052,.030),lacquer,g);add(plate(pts,-.052,.022,{flip:true}),lacquer,g);add(ribs(pts,-.056,.056,.985),rim,g);
  for(const z of [.054,-.054])tube(pts.map(p=>V(p.x*.995,p.y,z)),.0085,cream,g,{closed:true,n:150,seg:5});
  for(const s of [-1,1]){const f=[[.205,.20],[.228,.222],[.24,.19],[.222,.10],[.236,0],[.258,-.09],[.245,-.16],[.262,-.188],[.282,-.165]].map(([x,y])=>V(s*x,y,.083-Math.abs(x-.05)*.05));tube(f,.0085,hole,g,{n:36,seg:5});}
  const neckZ=.045;add(neckOf([[.42,.052,neckZ,-.045],[.56,.050,neckZ,-.030],[.85,.046,neckZ+.006,-.022],[1.16,.042,neckZ+.010,-.018]]),rim,g);
  add(neckOf([[.30,.052,GUITAR.boardZ,.07],[1.16,.042,GUITAR.boardZ-.004,.075]],4),ebony,g);box(0,1.166,GUITAR.boardZ-.004,.084,.014,.024,cream,g);
  const L=GUITAR.nut-GUITAR.bridge,fretY=n=>GUITAR.nut-L*(1-2**(-n/12));
  for(let n=1;n<=20;n++)box(0,fretY(n),GUITAR.boardZ+.001,.085+n*.001,.0045,.006,steel,g);
  for(const n of [3,5,7,9,12,15,17]){const y=(fretY(n)+fretY(n-1))/2;box(0,y,GUITAR.boardZ-.0005,.05,.028,.004,cream,g);}
  for(const s of [-1,1])rod(V(s*.053,.30,GUITAR.boardZ-.012),V(s*.043,1.16,GUITAR.boardZ-.014),.0035,cream,g,5);
  // Headstock, tuners, pickups, bridge, tailpiece and controls.
  const h=new T.Shape();h.moveTo(-.043,0);h.lineTo(-.078,.10);h.lineTo(-.095,.36);h.quadraticCurveTo(-.05,.35,0,.39);h.quadraticCurveTo(.05,.35,.095,.36);h.lineTo(.078,.10);h.lineTo(.043,0);const hs=add(new T.ExtrudeGeometry(h,{depth:.032,bevelEnabled:true,bevelSize:.004,bevelThickness:.004,bevelSegments:2}),rim,g,0,1.165,.052);hs.rotation.x=-.24;
  for(let i=0;i<6;i++){const s=i<3?-1:1,k=i%3,y=1.27+k*.085,z=.062-(y-1.165)*.245;cyl(s*.052,y,z+.022,.008,.008,.045,chrome,g,10).rotation.x=Math.PI/2-.24;rod(V(s*.078,y,z-.012),V(s*.128,y,z-.012),.006,chrome,g,6);ball(s*.142,y,z-.012,.021,cream,g,[.8,1,.55]);}
  for(const y of [.03,.255]){box(0,y,.094,.17,.082,.016,cream,g);box(0,y,.104,.145,.058,.016,chrome,g);for(let i=0;i<6;i++)cyl((i-2.5)*.0195,y,.113,.0045,.0045,.004,steel,g,8).rotation.x=Math.PI/2;}
  box(0,GUITAR.bridge,.098,.17,.028,.03,chrome,g);for(const s of [-1,1])cyl(s*.074,GUITAR.bridge,.09,.013,.013,.03,chrome,g,12).rotation.x=Math.PI/2;
  const tz=tube([V(-.05,-.30,.112),V(-.06,-.42,.10),V(-.03,-.52,.07)],.008,chrome,g,{n:16});tube([V(.05,-.30,.112),V(.06,-.42,.10),V(.03,-.52,.07)],.008,chrome,g,{n:16});box(0,-.30,.112,.14,.03,.014,chrome,g);
  const guard=new T.Shape();guard.moveTo(.07,.33);guard.lineTo(.17,.30);guard.quadraticCurveTo(.19,.12,.17,-.10);guard.lineTo(.09,-.14);guard.closePath();add(new T.ExtrudeGeometry(guard,{depth:.006,bevelEnabled:false}),black,g,.012,0,.100);
  for(let i=0;i<4;i++){const x=.25+(i%2)*.075,y=-.27-Math.floor(i/2)*.095+(i%2)*.03;cyl(x,y,.086,.021,.024,.026,ebony,g,16).rotation.x=Math.PI/2;cyl(x,y,.1005,.012,.012,.004,brass,g,12).rotation.x=Math.PI/2;}
  for(let i=0;i<6;i++){const r=[.0034,.003,.0026,.0022,.0018,.0016][i],a=V(GUITAR.stringX(i,GUITAR.nut),GUITAR.nut,GUITAR.stringZ-.016),b=V(GUITAR.stringX(i,GUITAR.bridge),GUITAR.bridge,GUITAR.stringZ);rod(a,b,r,steel,g,5);rod(b,V((i-2.5)*.02,-.30,.12),r,steel,g,5);const s=i<3?-1:1,k=i<3?2-i:i-3,y=1.27+(2-k)*.085;rod(a,V(s*.052,y,.085-(y-1.165)*.245),r,steel,g,4);}
  moving.strapPins=[V(0,-.545,0),V(-.10,.50,-.03)];
  // The strap is a ribbon laid over his shoulder every frame.
  const n=30,strap=new T.BufferGeometry();strap.setAttribute('position',new T.Float32BufferAttribute(new Float32Array(n*2*3),3));strap.setAttribute('normal',new T.Float32BufferAttribute(new Float32Array(n*2*3),3));const index=[];for(let i=0;i<n-1;i++){const a=i*2;index.push(a,a+1,a+2,a+1,a+3,a+2);}strap.setIndex(index);
  const s=new T.Mesh(strap,leather);s.name='Guitar strap';s.castShadow=s.receiveShadow=true;s.frustumCulled=false;guitarAt.add(s);moving.strap=s;
 }

 // ----------------------------------------------------------------- the kit
 {
  const g=drumsAt,still=new T.Group();still.position.copy(g.position);fixed.add(still);
  const drum=(at,r,depth,tilt,lugs,group)=>{const d=new T.Group();d.position.set(...at);d.rotation.x=-tilt;group.add(d);cyl(0,-depth/2-.012,0,r*.985,r*.985,depth,shell,d,44);const top=cyl(0,-.006,0,r*.985,r*.985,.012,head,d,44);top.name='head';for(const y of [-.022,-depth])add(new T.TorusGeometry(r*1.008,.017,8,48),chrome,d,0,y,0).rotation.x=Math.PI/2;
   for(let i=0;i<lugs;i++){const a=(i+.5)*TAU/lugs,x=Math.cos(a)*r*1.03,z=Math.sin(a)*r*1.03;rod(V(x,-.02,z),V(x,-depth+.01,z),.007,chrome,d,5);const lug=box(x*.99,-depth/2,z*.99,.03,Math.min(.16,depth*.42),.03,chrome,d);lug.rotation.y=-a;}return d;};
  const {snare,tom,floor,kick,hat,crash,ride}=KIT;
  drum(snare.at,snare.r,.27,snare.tip,10,still);drum(tom.at,tom.r,.44,tom.tip,6,still);drum(floor.at,floor.r,.78,floor.tip,8,still);
  // Bass drum on its side, with claws, spurs and a worn front head.
  const k=new T.Group();k.position.set(...kick.at);k.rotation.x=Math.PI/2;still.add(k);cyl(0,0,0,kick.r,kick.r,.62,shell,k,56);cyl(0,.318,0,kick.r*.97,kick.r*.97,.012,head,k,56);cyl(0,-.318,0,kick.r*.97,kick.r*.97,.012,head,k,56);
  for(const y of [-.30,.30])add(new T.TorusGeometry(kick.r*1.012,.034,10,60),wood,k,0,y,0).rotation.x=Math.PI/2;for(let i=0;i<10;i++){const a=(i+.5)*TAU/10,x=Math.cos(a)*kick.r*1.045,z=Math.sin(a)*kick.r*1.045;rod(V(x,-.31,z),V(x,.31,z),.009,chrome,k,6);box(x,0,z,.036,.14,.036,chrome,k).rotation.y=-a;}
  const [kx,,kz]=kick.at;for(const s of [-1,1])rod(V(kx+s*.52,.42,kz+.12),V(kx+s*.78,.02,kz+.36),.016,chrome,still);
  rod(V(kx,1.22,kz-.05),V(kx,1.44,kz-.12),.024,chrome,still);rod(V(tom.at[0],1.44,kz-.12),V(tom.at[0],1.5,tom.at[2]+.1),.02,chrome,still);
  const legs=(x,z,h,r=.42,n=3,phase=.4)=>{for(let a=0;a<n;a++){const q=phase+a*TAU/n;rod(V(x,h,z),V(x+Math.cos(q)*r,.02,z+Math.sin(q)*r),.013,chrome,still);ball(x+Math.cos(q)*r,.02,z+Math.sin(q)*r,.022,black,still);}};
  legs(snare.at[0],snare.at[2],.55,.36,3,.5);rod(V(snare.at[0],.4,snare.at[2]),V(snare.at[0],1.12,snare.at[2]),.018,chrome,still);for(let a=0;a<3;a++){const q=a*TAU/3+.2;tube([V(snare.at[0],1.08,snare.at[2]),V(snare.at[0]+Math.cos(q)*.24,1.13,snare.at[2]+Math.sin(q)*.24),V(snare.at[0]+Math.cos(q)*.40,1.22,snare.at[2]+Math.sin(q)*.40)],.012,chrome,still,{n:12,seg:5});}
  for(let a=0;a<3;a++){const q=a*TAU/3+.7;rod(V(floor.at[0]+Math.cos(q)*.455,1.05,floor.at[2]+Math.sin(q)*.455),V(floor.at[0]+Math.cos(q)*.47,.02,floor.at[2]+Math.sin(q)*.47),.012,chrome,still);}
  // Hats open and close with his left foot, the crash and the ride swing when struck.
  const [hx,hy,hz]=hat.at;legs(hx,hz,.5,.34,3,1.1);rod(V(hx,.12,hz),V(hx,hy+.20,hz),.013,chrome,still);rod(V(hx,.4,hz),V(hx,hy-.12,hz),.021,chrome,still);
  const cymbal=(r,bell,parent,flip=1)=>{const p=[];for(let i=0;i<=16;i++){const u=i/16,x=.012+u*(r-.012),y=x<bell?.055*Math.cos(Math.min(1,x/bell)*Math.PI/2)**.7:-.055*((x-bell)/(r-bell))**1.5;p.push(new T.Vector2(x,y*flip));}return add(new T.LatheGeometry(p,56),brass,parent);};
  const under=cymbal(hat.r,.10,still,-1);under.position.set(hx,hy-.075,hz);
  for(const [name,c,bell] of [['hat',hat,.10],['crash',crash,.12],['ride',ride,.15]]){const m=part(name,g);m.position.set(...c.at);cymbal(c.r,bell,m).position.y=name==='hat'?.02:.03;if(name==='hat')cyl(0,.09,0,.028,.028,.05,black,m,12);else cyl(0,.105,0,.018,.03,.05,black,m,12);}
  for(const c of [crash,ride]){const [x,y,z]=c.at;legs(x,z,.62,.46,3,.9);rod(V(x,.3,z),V(x,y-.02,z),.017,chrome,still);rod(V(x,.3,z),V(x,1.5,z),.026,chrome,still);cyl(x,1.5,z,.04,.04,.09,chrome,still,12);cyl(x,y-.02,z,.032,.032,.02,black,still,12);}
  // Pedals and a round leather seat.
  for(const [x,z,yaw] of [[-.24,1.26,0],[hx-.08,1.17,.06]]){const p=new T.Group();p.position.set(x,0,z);p.rotation.y=yaw;still.add(p);const plate2=box(0,.10,-.05,.17,.018,.56,steel,p);plate2.rotation.x=-.20;box(0,.02,-.05,.19,.025,.62,black,p);if(yaw===0){rod(V(-.12,.02,.18),V(-.12,.36,.18),.016,chrome,p);rod(V(.12,.02,.18),V(.12,.36,.18),.016,chrome,p);}}
  const beater=part('beater',g);beater.position.set(-.24,.36,1.41);rod(V(-.12,0,0),V(.12,0,0),.012,chrome,beater);rod(V(0,0,0),V(0,.34,0),.009,chrome,beater);cyl(0,.36,0,.045,.045,.075,cream,beater,16).rotation.x=Math.PI/2;
  const seat=KIT.stool;cyl(0,seat,-.04,.36,.34,.10,leather,still,36);add(new T.TorusGeometry(.35,.05,10,40),leather,still,0,seat,-.04).rotation.x=Math.PI/2;rod(V(0,.3,-.04),V(0,seat,-.04),.03,chrome,still);legs(0,-.04,.42,.33,3,.1);
  const stick=()=>{const p=[[0,-STICK.behind],[.0135,-STICK.behind+.01],[.0145,-STICK.behind+.05],[.0145,STICK.ahead-.24],[.0075,STICK.ahead-.05],[.0062,STICK.ahead-.035],[.0105,STICK.ahead-.018],[.0085,STICK.ahead-.004],[0,STICK.ahead]].map(q=>new T.Vector2(...q));return new T.LatheGeometry(p,10);};
  for(const s of ['L','R']){const m=part('stick'+s,g);add(stick(),maple,m);}
 }

 // ------------------------------------------------------------- microphones
 for(const [who,{clip,grille}] of Object.entries(MICS)){
  const g=new T.Group();fixed.add(g);const [x,y,z]=clip,floor=.42,to=V(...grille),from=V(...clip),aim=to.clone().sub(from).normalize();
  cyl(x,floor+.03,z,.30,.34,.06,black,g,36);cyl(x,floor+.075,z,.07,.12,.04,chrome,g,20);rod(V(x,floor,z),V(x,y,z),.021,chrome,g,12);rod(V(x,floor,z),V(x,floor+1.55,z),.031,chrome,g,12);cyl(x,floor+1.58,z,.042,.042,.10,black,g,14);
  ball(x,y+.02,z,.048,chrome,g);cyl(x,y+.075,z,.03,.03,.05,chrome,g,14);
  // A short arm brings a ribbed vintage capsule to the singer.
  const neck=to.clone().addScaledVector(aim,-.10);rod(from,neck,.015,chrome,g,10);
  const m=new T.Group();m.position.copy(to);m.rotation.set(-.42,Math.PI,0,'YXZ');m.scale.setScalar(.82);g.add(m);
  add(new T.CapsuleGeometry(.082,.10,8,24),chrome,m).scale.set(1,1,.82);for(let i=0;i<9;i++){const yy=(i-4)*.026,w=Math.sqrt(Math.max(.0004,.0074-Math.max(0,Math.abs(yy)-.05)**2));const r=add(new T.TorusGeometry(w,.0065,6,28),steel,m,0,yy,0);r.rotation.x=Math.PI/2;r.scale.y=.84;}
  for(const xx of [-.03,0,.03])box(xx,0,.070,.008,.19,.012,black,m);box(0,0,-.075,.05,.09,.05,black,m);
 }
 mergeStatic(fixed);for(const o of Object.values(moving))if(o.isGroup)mergeStatic(o);
 // Strings, knobs and tuners throw no shadow anyone could see; the bodies they sit on do.
 const small=new Set([steel,hole,ebony,cream,gold,black]);for(const o of [fixed,...Object.values(moving)].filter(o=>o.isObject3D))o.traverse(m=>{if(m.isMesh&&small.has(m.material))m.castShadow=false;});
 return {moving,places:{bassAt,guitarAt,drumsAt}};
}
