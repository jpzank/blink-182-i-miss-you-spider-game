// Everything the hall shows as a flat image is painted here on 2D canvases:
// the portraits, the night outside the window, cobwebs and the lost paper props.
// Faces are sculpted first as a small height field and lit from one side, then
// repainted with brush strokes, which reads far more like oil than flat shapes.
const TAU=Math.PI*2;
export function random(seed){let s=seed>>>0;return()=>{s=s+0x6D2B79F5>>>0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v)),mix=(a,b,t)=>a+(b-a)*t,smooth=(a,b,v)=>{const t=clamp((v-a)/(b-a));return t*t*(3-2*t);};
const hex=c=>[1,3,5].map(i=>parseInt(c.slice(i,i+2),16));
export function canvas(w,h=w){const c=document.createElement('canvas');c.width=w;c.height=h;return [c,c.getContext('2d',{willReadFrequently:true})];}

// Distance to the nearest cell border of a wrapping Voronoi pattern: old varnish
// and charred wood both crack along these lines.
export function crackle(size,cells,seed=7){
 const rnd=random(seed),px=[],py=[],out=new Float32Array(size*size);for(let i=0;i<cells*cells;i++){px.push(rnd());py.push(rnd());}
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const u=x/size*cells,v=y/size*cells,cx=Math.floor(u),cy=Math.floor(v);let a=9,b=9;
  for(let j=-1;j<2;j++)for(let i=-1;i<2;i++){const k=((cy+j+cells)%cells)*cells+(cx+i+cells)%cells,d=Math.hypot(cx+i+px[k]-u,cy+j+py[k]-v);if(d<a){b=a;a=d;}else if(d<b)b=d;}
  out[y*size+x]=b-a;
 }
 return out;
}

/* ---------- oil portraits ---------- */
export const CELL={w:512,h:640};
// Sitters live in x -.8...8, y -1..1 (up). `eyes` tells the shader where to put the irises.
export const SITTERS=[
 {id:'gentleman',eyes:{x:.128,y:.262,w:.058,h:.021,r:.0245,kind:1}},
 {id:'lady',eyes:{x:.118,y:.205,w:.056,h:.026,r:.0265,kind:1}},
 {id:'cat',eyes:{x:.15,y:.165,w:.079,h:.066,r:.073,kind:2}},
 {id:'spider',eyes:null},{id:'moth',eyes:null}
];
const bump=(x,y,cx,cy,rx,ry)=>Math.exp(-(((x-cx)/rx)**2)-((y-cy)/ry)**2);
const dome=(x,y,cx,cy,rx,ry,d)=>{const e=1-((x-cx)/rx)**2-((y-cy)/ry)**2;return e>0?d*Math.sqrt(e):-1;};
const both=(x,y,cx,cy,rx,ry)=>bump(Math.abs(x),y,cx,cy,rx,ry);
const ramp=stops=>{const c=stops.map(hex);return s=>{const t=clamp(s)*(c.length-1),i=Math.min(c.length-2,Math.floor(t)),f=t-i;return c[i].map((v,k)=>mix(v,c[i+1][k],f));};};

// Lights a height field with one warm key from the upper left, with cast shadows.
function sculpt(ctx,shape,ramps,depth=.8){
 const W=256,H=320,z=new Float32Array(W*H),id=new Uint8Array(W*H),img=ctx.createImageData(W,H),step=1.6/W,L=[-.56,.52,.64];
 for(let j=0;j<H;j++)for(let i=0;i<W;i++){const [h,m]=shape((i+.5)/W*1.6-.8,1-(j+.5)/H*2);z[j*W+i]=h;id[j*W+i]=m;}
 const at=(i,j)=>z[clamp(j,0,H-1)*W+clamp(i,0,W-1)];
 for(let j=0;j<H;j++)for(let i=0;i<W;i++){
  const k=j*W+i,h=z[k],nx=at(i-1,j)-at(i+1,j),ny=at(i,j+1)-at(i,j-1),nz=2*step,len=Math.hypot(nx,ny,nz);
  let lit=clamp((nx*L[0]+ny*L[1]+nz*L[2])/len*.92+.08);
  let shade=0;for(let s=2;s<34;s+=3){const over=at(Math.round(i+L[0]*s),Math.round(j-L[1]*s))-h-L[2]*s*step;if(over>0)shade=Math.max(shade,Math.min(1,over*26));}
  lit*=1-depth*shade;
  const rim=clamp(nx/len*.8-.35)*.3; // a breath of cool window light on the far side
  const c=ramps[id[k]](lit+rim*.35,i/W*1.6-.8,1-j/H*2);
  img.data.set([c[0]-rim*18,c[1]+rim*10,c[2]+rim*26,255],k*4);
 }
 const [small,sc]=canvas(W,H);sc.putImageData(img,0,0);ctx.imageSmoothingQuality='high';ctx.drawImage(small,0,0,CELL.w,CELL.h);
}
// Umber ground with a glow behind the sitter, as in a studio portrait.
const ground=(warm='#54422c',cx=.1,cy=.25)=>{const a=hex('#0f0b08'),b=hex(warm);return(s,x,y)=>{const g=Math.exp(-(((x-cx)/.62)**2)-((y-cy)/.75)**2);return a.map((v,i)=>mix(v,b[i],g));};};

function human({skull,jaw,noseLen,noseW,brow,cheek,hollow,lip,chin,neckW,shoulders,hairline,hairBulk,collar,eyeY,eyeX}){
 return(x,y)=>{
  let head=dome(x,y,0,skull.y,skull.rx,skull.ry,.42),low=dome(x,y,0,jaw.y,jaw.rx,jaw.ry,.37);
  const k=.05,d=clamp(.5+.5*(head-low)/k);head=mix(low,head,d)+k*d*(1-d);
  const tip=eyeY-noseLen,ax=Math.abs(x);
  if(head>0){
   const along=clamp((eyeY+.06-y)/(noseLen+.06)),ridge=y<eyeY+.08&&y>tip-.05?1:0;
   head+=ridge*(.035+.1*along*along)*Math.exp(-((x/(noseW*(.55+.6*along)))**2))*smooth(tip-.045,tip+.012,y)*smooth(eyeY+.08,eyeY-.02,y);
   head+=.032*bump(ax,y,noseW*1.15,tip+.012,.022,.024);
   head+=brow*bump(ax,y,eyeX+.005,eyeY+.085-ax*.06,.085,.028)-.075*bump(ax,y,eyeX-.005,eyeY+.012,.078,.05)+.052*bump(ax,y,eyeX,eyeY,.055,.034);
   head+=cheek*bump(ax,y,.215,eyeY-.14,.075,.055)-hollow*bump(ax,y,.19,eyeY-.31,.06,.1);
   const m=tip-.135;head+=lip*(bump(x,y,0,m+.022,.075,.016)+1.25*bump(x,y,0,m-.026,.062,.02))-.022*bump(x,y,0,m,.088,.007)-.012*bump(x,y,0,tip-.07,.012,.03)+chin*bump(x,y,0,m-.155,.075,.06)-.02*bump(x,y,0,m-.075,.07,.022);
   // Nasolabial folds and the lines under the eyes carry most of the age.
   head-=hollow*.22*bump(ax-(tip+.03-y)*.55,y,.075,tip-.05,.012,.07);
  }
  const neck=dome(x,Math.min(y,-.3),0,-.3,neckW,2,.2)*(y<-.05?1:0),coat=dome(x,y,0,-1.2,shoulders,.72,.42);
  let h=0,id=0;
  if(coat>0){h=coat+.02*Math.sin(ax*26+y*9)*smooth(-.45,-.8,y);id=3;}
  if(neck>h){h=neck;id=1;}
  if(collar){const c=collar(x,y);if(c>h){h=c;id=4;}}
  if(head>h){h=head;id=1;const line=hairline(ax);if(y>line||ax>skull.rx*.985){h+=hairBulk*smooth(line,line+.08,y)+.012*Math.sin((x*.8+y*.3)*95);id=2;}}
  const wave=hairBulk?dome(x,y,0,skull.y+.05,skull.rx+hairBulk*.7,skull.ry+hairBulk*.55,.3):-1;if(wave>h&&y>eyeY-.02){h=wave+.012*Math.sin((x*.9-y*.4)*80);id=2;}
  return [h,id];
 };
}
const px=x=>(x+.8)/1.6*CELL.w,py=y=>(1-y)/2*CELL.h,unit=CELL.w/1.6;
function almond(c,cx,cy,w,h){c.beginPath();c.moveTo(px(cx-w),py(cy-h*.1));c.quadraticCurveTo(px(cx),py(cy+h*2),px(cx+w),py(cy));c.quadraticCurveTo(px(cx),py(cy-h*1.8),px(cx-w),py(cy-h*.1));c.closePath();}
function humanEyes(c,{x,y,w,h},white,lid){
 for(const s of [-1,1]){
  almond(c,s*x,y,w,h);const g=c.createLinearGradient(0,py(y+h),0,py(y-h));g.addColorStop(0,'#2a1d16');g.addColorStop(.45,white);g.addColorStop(1,'#7c6450');c.fillStyle=g;c.fill();
  c.lineCap='round';c.strokeStyle=lid;c.lineWidth=5;c.beginPath();c.moveTo(px(s*x-w*1.05),py(y-h*.1));c.quadraticCurveTo(px(s*x),py(y+h*2.25),px(s*x+w*1.08),py(y));c.stroke();
  c.lineWidth=1.6;c.globalAlpha=.6;c.beginPath();c.moveTo(px(s*x-w),py(y-h*.4));c.quadraticCurveTo(px(s*x),py(y-h*2.1),px(s*x+w),py(y-h*.2));c.stroke();c.globalAlpha=1;
 }
}
function stroke(c,points,width,color,alpha=1){c.globalAlpha=alpha;c.strokeStyle=color;c.lineWidth=width;c.lineCap='round';c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(px(x),py(y)):c.moveTo(px(x),py(y)));c.stroke();c.globalAlpha=1;}
const lum=(d,k)=>d[k]*.3+d[k+1]*.6+d[k+2]*.1;
// Repaints the cell with strokes that follow the form, broad first and fine around `focus`.
function brush(c,rnd,focus,passes=[[20,900,.5],[10,2600,.55],[4.5,3600,.6]]){
 const {w,h}=CELL,d=c.getImageData(0,0,w,h).data,at=(x,y)=>(clamp(y|0,0,h-1)*w+clamp(x|0,0,w-1))*4;
 for(const [size,count,alpha] of passes)for(let i=0;i<count;i++){
  let x=rnd()*w,y=rnd()*h;const near=Math.exp(-(((x-focus[0])/focus[2])**2)-((y-focus[1])/focus[3])**2);
  if(size>8&&rnd()<near*1.15)continue;
  if(size<=8&&rnd()<.6){x=focus[0]+(rnd()+rnd()-1)*focus[2]*1.3;y=focus[1]+(rnd()+rnd()-1)*focus[3]*1.3;}
  const k=at(x,y),e=size*.7,gx=lum(d,at(x+e,y))-lum(d,at(x-e,y)),gy=lum(d,at(x,y+e))-lum(d,at(x,y-e)),a=Math.hypot(gx,gy)>5?Math.atan2(gy,gx)+Math.PI/2:.7+rnd()*.7,l=size*(1+rnd()),j=(rnd()-.5)*15;
  c.globalAlpha=alpha*(size<8?.75:1);c.strokeStyle=`rgb(${d[k]+j|0},${d[k+1]+j*.9|0},${d[k+2]+j*.7|0})`;c.lineWidth=size*(.5+rnd()*.5);c.lineCap='round';
  c.beginPath();c.moveTo(x-Math.cos(a)*l*.5,y-Math.sin(a)*l*.5);c.lineTo(x+Math.cos(a)*l*.5,y+Math.sin(a)*l*.5);c.stroke();
 }
 c.globalAlpha=1;
}
const PAINT={
 gentleman(c,rnd,eyes){
  sculpt(c,human({skull:{y:.31,rx:.275,ry:.38},jaw:{y:-.03,rx:.205,ry:.36},noseLen:.23,noseW:.036,brow:.05,cheek:.062,hollow:.062,lip:.014,chin:.045,neckW:.15,shoulders:.74,hairline:a=>.56-a*a*2.1-(a<.05?.06:0),hairBulk:.05,eyeX:eyes.x,eyeY:eyes.y,
   collar:(x,y)=>{const a=Math.abs(x);return y<-.4&&y>-.62&&a<.2&&a>.02+(-.4-y)*.35?.27-a*.2:-1;}}),
   [ground(),ramp(['#130d0a','#3d2519','#8d6844','#cfb385','#f1e2bd']),ramp(['#050404','#120e0c','#2e2520','#75644f']),ramp(['#050506','#0c0e0f','#1b1f20','#4a4e49']),ramp(['#1a1612','#6d6350','#c4b893','#f2e8cb'])]);
  // Black silk cravat with a pearl pin.
  c.fillStyle='#08080a';c.beginPath();c.moveTo(px(-.1),py(-.47));c.quadraticCurveTo(px(0),py(-.42),px(.1),py(-.47));c.lineTo(px(.17),py(-.8));c.lineTo(px(0),py(-.95));c.lineTo(px(-.17),py(-.8));c.closePath();c.fill();
  for(let i=0;i<7;i++)stroke(c,[[-.08+i*.026,-.47],[-.12+i*.04,-.82]],2,'#3b3d42',.45);
  c.fillStyle='#e9dfc4';c.beginPath();c.arc(px(0),py(-.58),6,0,TAU);c.fill();c.fillStyle='#fffdf2';c.beginPath();c.arc(px(-.006),py(-.573),2,0,TAU);c.fill();
  humanEyes(c,eyes,'#a08d72','#160d09');
  // Straight severe brows, a thin mouth line and side whiskers.
  for(const s of [-1,1])for(let i=0;i<26;i++){const t=i/25;stroke(c,[[s*(.055+t*.15),eyes.y+.062+Math.sin(t*2.6)*.022],[s*(.085+t*.15),eyes.y+.074+Math.sin(t*2.6)*.02]],2.6,'#1a110d',.75);}
  for(const s of [-1,1])for(let i=0;i<60;i++){const y=.16-rnd()*.26;stroke(c,[[s*(.255-(.2-y)*.12+rnd()*.03),y],[s*(.245-(.2-y)*.14+rnd()*.03),y-.05]],1.8,rnd()>.7?'#6b5a47':'#17100c',.6);}
  stroke(c,[[-.085,-.103],[-.03,-.098],[.03,-.099],[.085,-.108]],3,'#2b120d',.85);
  brush(c,rnd,[px(0),py(.16),95,150]);
  humanEyes(c,eyes,'#a08d72','#160d09');
 },
 lady(c,rnd,eyes){
  sculpt(c,human({skull:{y:.25,rx:.262,ry:.33},jaw:{y:.0,rx:.2,ry:.31},noseLen:.185,noseW:.03,brow:.022,cheek:.036,hollow:.012,lip:.032,chin:.034,neckW:.115,shoulders:.66,hairline:a=>.44-a*a*2.6,hairBulk:.13,eyeX:eyes.x,eyeY:eyes.y,collar:null}),
   [ground('#3d4238',-.12,.3),ramp(['#17100e','#4b3028','#a37f66','#e3cfb2','#fbf1dc']),ramp(['#070505','#1b110d','#43291c','#8f6a48']),ramp(['#050507','#0b0b10','#17171f','#43434a']),ground()]);
  humanEyes(c,eyes,'#b5a68f','#1a0f0c');
  for(const s of [-1,1])for(let i=0;i<20;i++){const t=i/19;stroke(c,[[s*(.05+t*.13),eyes.y+.066+Math.sin(t*2.8)*.026],[s*(.072+t*.13),eyes.y+.074+Math.sin(t*2.8)*.024]],1.8,'#3a241a',.6);}
  c.globalAlpha=.62;c.fillStyle='#7c2b28';c.beginPath();c.moveTo(px(-.075),py(-.113));c.quadraticCurveTo(px(-.03),py(-.078),px(0),py(-.09));c.quadraticCurveTo(px(.03),py(-.078),px(.075),py(-.113));c.quadraticCurveTo(px(0),py(-.17),px(-.075),py(-.113));c.fill();c.globalAlpha=1;
  stroke(c,[[-.075,-.113],[0,-.112],[.075,-.113]],2,'#350d0d',.8);
  brush(c,rnd,[px(0),py(.12),95,130]);
  humanEyes(c,eyes,'#b5a68f','#1a0f0c');
  // Jet choker, then a mourning veil: fine net, sprigs and a scalloped hem.
  for(let i=-5;i<6;i++){c.fillStyle='#060608';c.beginPath();c.arc(px(i*.021),py(-.4-.02*(1-(i/6)**2)),7,0,TAU);c.fill();c.fillStyle='#8a93a0';c.beginPath();c.arc(px(i*.021)-2,py(-.4-.02*(1-(i/6)**2))-2,1.6,0,TAU);c.fill();}
  const hem=x=>-.27-.16*(1-(x/.5)**2)+.018*Math.abs(Math.sin(x*22)),inside=(x,y)=>Math.abs(x)<.5-.1*Math.max(0,y)&&y>hem(x)&&y<.74-x*x*1.2;
  c.save();c.beginPath();c.moveTo(px(-.5),py(hem(-.5)));for(let x=-.5;x<=.5;x+=.01)c.lineTo(px(x),py(hem(x)));c.quadraticCurveTo(px(.47),py(.6),px(0),py(.76));c.quadraticCurveTo(px(-.47),py(.6),px(-.5),py(hem(-.5)));c.closePath();c.clip();
  c.fillStyle='rgba(7,8,12,.34)';c.fillRect(0,0,CELL.w,CELL.h);c.strokeStyle='rgba(6,6,10,.5)';c.lineWidth=1.1;
  for(let i=-60;i<120;i++){for(const s of [-1,1]){c.beginPath();c.moveTo(i*9,0);c.quadraticCurveTo(i*9+s*170,CELL.h*.5,i*9+s*300,CELL.h);c.stroke();}}
  for(let i=0;i<150;i++){const x=(rnd()-.5)*.96,y=-.42+rnd()*1.1;if(!inside(x,y)||Math.hypot(x/.24,(y-.08)/.28)<1)continue;const r=5+rnd()*4;c.fillStyle='rgba(4,4,7,.72)';for(let k=0;k<5;k++){const a=k*TAU/5+i;c.beginPath();c.ellipse(px(x)+Math.cos(a)*r*.7,py(y)+Math.sin(a)*r*.7,r*.55,r*.3,a,0,TAU);c.fill();}}
  c.restore();
  for(const [off,w] of [[0,5],[.03,2],[.055,2]]){c.strokeStyle='rgba(4,4,7,.85)';c.lineWidth=w;c.beginPath();for(let x=-.5;x<=.5;x+=.008)c.lineTo(px(x),py(hem(x)+off));c.stroke();}
  for(let x=-.48;x<.49;x+=.0355){c.strokeStyle='rgba(4,4,7,.8)';c.lineWidth=1.5;c.beginPath();c.arc(px(x),py(hem(x)+.014),5,0,TAU);c.stroke();}
  // Folds catching the light.
  for(let i=0;i<14;i++){const x=-.46+rnd()*.92,s=Math.sign(x);stroke(c,[[x*.55,.66],[x*.92,.3],[x,-.1],[x+s*.02,-.3]],1+rnd()*2.5,'#9aa4a6',.09+rnd()*.1);}
  // Black silk rose holding the veil.
  for(let k=0;k<24;k++){const a=k*2.4,r=3+k*1.35;c.fillStyle=k%3?'#0b0a0e':'#2d2a33';c.beginPath();c.ellipse(px(.2)+Math.cos(a)*r,py(.62)+Math.sin(a)*r*.8,12,7,a,0,TAU);c.fill();}
 },
 cat(c,rnd,eyes){
  const shape=(x,y)=>{
   const ax=Math.abs(x);let h=0,id=0;const body=dome(x,y,0,-1.2,.62,1.02,.34);if(body>0){h=body+.012*Math.sin(ax*22+y*5);id=3;}
   // Ears: hollow cones either side of the skull.
   const ex=(ax-.215-(y-.38)*.3)/(.155*clamp((.77-y)/.35)**.8),ear=y>.25&&y<.77&&Math.abs(ex)<1?.2*(1-ex*ex)**.5:-1;if(ear>h){h=ear-.13*bump(ex,y,.05,.48,.6,.18);id=Math.abs(ex)<.6&&y<.67?2:1;}
   let head=dome(x,y,0,.16,.37-.1*smooth(.12,-.2,y),.37,.36);
   if(head>0){head+=.05*both(x,y,.24,.02,.12,.12)+.085*bump(x,y,0,-.03,.13,.09)+.045*bump(ax,y,.07,-.065,.06,.045)+.06*bump(x,y,0,-.15,.07,.045)-.05*bump(ax,y,eyes.x,eyes.y,.09,.075)+.045*bump(ax,y,eyes.x,eyes.y+.085,.09,.028)+.05*bump(x,y,0,.12,.045,.16);if(head>h){h=head;id=1;}}
   return [h,id];
  };
  sculpt(c,shape,[ground('#5a3a28',.15,.2),ramp(['#08090b','#1b1d20','#3d4042','#7d7e78','#bfbaa8']),ramp(['#140b0b','#4a2a28','#8d5a50','#b98a78']),ramp(['#0a0405','#1d0a0d','#46181c','#7e3a34'])],.5);
  // Fur grows outwards from the nose.
  for(let i=0;i<5200;i++){const a=rnd()*TAU,r=.1+rnd()**.6*.42,x=Math.cos(a)*r,y=.12+Math.sin(a)*r*.95;if(Math.hypot(x/.37,(y-.16)/.37)>1.02)continue;
   if(Math.hypot((Math.abs(x)-eyes.x)/.085,(y-eyes.y)/.075)<1)continue;const lit=clamp(.45-x*.9+y*.35),l=.03+r*.06;stroke(c,[[x,y],[x+Math.cos(a)*l,y+Math.sin(a)*l-.006]],1.1,rnd()<lit*.55?'#8d8f8a':'#0a0b0d',.32);}
  for(const s of [-1,1]){c.fillStyle='#050505';c.beginPath();c.ellipse(px(s*eyes.x),py(eyes.y),eyes.w*unit*1.16,eyes.h*unit*1.16,s*-.18,0,TAU);c.fill();}
  brush(c,rnd,[px(0),py(.1),120,120],[[16,500,.45],[7,900,.35]]);
  for(const s of [-1,1]){c.fillStyle='#3a2c12';c.beginPath();c.ellipse(px(s*eyes.x),py(eyes.y),eyes.w*unit,eyes.h*unit,s*-.18,0,TAU);c.fill();}
  // Nose, mouth and whiskers.
  c.fillStyle='#4d2d2b';c.beginPath();c.moveTo(px(-.035),py(-.018));c.quadraticCurveTo(px(0),py(-.005),px(.035),py(-.018));c.quadraticCurveTo(px(.02),py(-.06),px(0),py(-.064));c.quadraticCurveTo(px(-.02),py(-.06),px(-.035),py(-.018));c.fill();stroke(c,[[-.018,-.022],[.004,-.02]],2.5,'#a97c73',.6);
  for(const s of [-1,1]){stroke(c,[[0,-.066],[s*.006,-.1],[s*.04,-.128],[s*.085,-.112]],2.4,'#050404',.9);for(let i=0;i<7;i++){const y=-.045-i*.012;c.globalAlpha=.75;c.strokeStyle='#d9d3bf';c.lineWidth=1.1;c.beginPath();c.moveTo(px(s*(.07+i%3*.018)),py(y));c.quadraticCurveTo(px(s*.3),py(y+.05-i*.012),px(s*(.52+rnd()*.12)),py(y-.02-i*.035+rnd()*.05));c.stroke();c.globalAlpha=1;}}
  // Starched lace ruff, far too grand for a cat.
  for(let ring=2;ring>=0;ring--){const n=30;for(let i=0;i<=n;i++){const a=Math.PI*(1.02+.96*i/n),R=.36+ring*.062,x=Math.cos(a)*R*1.18,y=-.05+Math.sin(a)*R*.86,lit=clamp(.75-x*.75-ring*.1);
   const g=c.createRadialGradient(px(x)-3,py(y)-3,1,px(x),py(y),19);const v=(110+110*lit)|0;g.addColorStop(0,`rgb(${v+24},${v+16},${v-8})`);g.addColorStop(.75,`rgb(${v-24|0},${v-34|0},${v-58|0})`);g.addColorStop(1,'rgba(20,16,12,.9)');c.fillStyle=g;c.beginPath();c.ellipse(px(x),py(y),12,21,-a+Math.PI/2,0,TAU);c.fill();c.fillStyle='rgba(12,9,8,.85)';c.beginPath();c.ellipse(px(x),py(y-.004),4.5,11,-a+Math.PI/2,0,TAU);c.fill();}}
  brush(c,rnd,[px(0),py(-.35),190,60],[[5,900,.35]]);
 },
 spider(c,rnd){
  c.drawImage(backdrop('#2c2030','#0a0709'),0,0);const cx=CELL.w/2,cy=CELL.h*.5;
  // Lace doily: rings of loops over a pale linen heart.
  c.save();c.translate(cx,cy);c.scale(1,.98);c.shadowColor='rgba(0,0,0,.8)';c.shadowBlur=22;c.shadowOffsetX=10;c.shadowOffsetY=12;
  const linen=c.createLinearGradient(-190,-190,190,200);linen.addColorStop(0,'#efe3c2');linen.addColorStop(.55,'#b7a582');linen.addColorStop(1,'#5f5038');c.fillStyle=linen;c.strokeStyle=linen;c.beginPath();c.arc(0,0,92,0,TAU);c.fill();c.shadowColor='transparent';
  for(const [r,n,size,w] of [[104,24,12,3.4],[128,24,15,3],[152,32,14,3],[176,32,16,3.4],[200,48,12,3]]){for(let i=0;i<n;i++){const a=i*TAU/n+(n===32?.1:0);c.lineWidth=w;c.beginPath();c.ellipse(Math.cos(a)*r,Math.sin(a)*r,size,size*.62,a,0,TAU);c.stroke();c.beginPath();c.arc(Math.cos(a+TAU/n/2)*r,Math.sin(a+TAU/n/2)*r,3,0,TAU);c.fill();}c.lineWidth=1.6;c.beginPath();c.arc(0,0,r+13,0,TAU);c.stroke();}
  c.fillStyle='rgba(60,44,30,.55)';for(let ring=0;ring<3;ring++)for(let i=0;i<16;i++){const a=i*TAU/16+ring*.2,r=36+ring*21;c.beginPath();c.ellipse(Math.cos(a)*r,Math.sin(a)*r,5.5,3,a,0,TAU);c.fill();}
  c.restore();
  const leg=(pts,shadow)=>{c.lineCap='round';c.lineJoin='round';for(const [w,col,o] of shadow?[[13,'rgba(20,12,8,.5)',0]]:[[12,'#070606',0],[8,'#1d1714',0],[2.6,'#8f7a62',-2]]){c.strokeStyle=col;for(let k=0;k<3;k++){c.lineWidth=w*(1-k*.27);c.beginPath();c.moveTo(pts[k][0]+o,pts[k][1]+o);c.lineTo(pts[k+1][0]+o,pts[k+1][1]+o);c.stroke();}}};
  const legs=[];for(const s of [-1,1])for(let i=0;i<4;i++){const a=-1.05+i*.66,r=[58,122,176];legs.push([[cx+s*14,cy-32+i*9],...r.map((q,k)=>[cx+s*Math.cos(a)*q*(k===1?1.06:1),cy-20+Math.sin(a+(k===1?-.16:k===2?.1:0))*q])]);}
  legs.forEach(p=>leg(p.map(([x,y])=>[x+13,y+17]),true));legs.forEach(p=>leg(p));
  for(let i=0;i<900;i++){const p=legs[i%8],k=1+(rnd()*2|0),t=rnd(),x=mix(p[k][0],p[k+1][0],t),y=mix(p[k][1],p[k+1][1],t),a=rnd()*TAU;c.strokeStyle='rgba(30,22,17,.7)';c.lineWidth=.8;c.beginPath();c.moveTo(x,y);c.lineTo(x+Math.cos(a)*9,y+Math.sin(a)*9);c.stroke();}
  for(const [x,y,rx,ry] of [[0,42,52,64],[0,-34,33,37]]){c.fillStyle='rgba(18,10,8,.5)';c.beginPath();c.ellipse(cx+x+14,cy+y+17,rx,ry,0,0,TAU);c.fill();const g=c.createRadialGradient(cx+x-rx*.42,cy+y-ry*.5,2,cx+x,cy+y,ry*1.1);g.addColorStop(0,'#e9dcc4');g.addColorStop(.12,'#7d6a58');g.addColorStop(.4,'#2b201b');g.addColorStop(1,'#050404');c.fillStyle=g;c.beginPath();c.ellipse(cx+x,cy+y,rx,ry,0,0,TAU);c.fill();}
  // A pale thread-spool mark on the abdomen, and eight beads of eyes.
  c.fillStyle='rgba(196,150,86,.75)';for(const s of [-1,1]){c.beginPath();c.moveTo(cx,cy+42);c.lineTo(cx-13,cy+42+s*26);c.quadraticCurveTo(cx,cy+42+s*20,cx+13,cy+42+s*26);c.closePath();c.fill();}
  for(let i=0;i<8;i++){const s=i%2?1:-1,k=i>>1;c.fillStyle='#050505';c.beginPath();c.arc(cx+s*(5+k*5),cy-60+k*3.4,k===0?4.6:3.2,0,TAU);c.fill();c.fillStyle='#fff3d0';c.beginPath();c.arc(cx+s*(5+k*5)-1.4,cy-61.5+k*3.4,1.1,0,TAU);c.fill();}
  brush(c,rnd,[cx,cy,180,190],[[13,320,.35],[5,1500,.35]]);
 },
 moth(c,rnd){
  c.drawImage(backdrop('#4d4a33','#100d09'),0,0);const cx=CELL.w/2,cy=CELL.h*.47;
  const wing=(s,hind)=>{c.beginPath();if(hind){c.moveTo(cx+s*8,cy+22);c.bezierCurveTo(cx+s*70,cy+10,cx+s*158,cy+58,cx+s*140,cy+118);c.bezierCurveTo(cx+s*126,cy+168,cx+s*70,cy+176,cx+s*44,cy+148);c.bezierCurveTo(cx+s*26,cy+124,cx+s*10,cy+80,cx+s*8,cy+22);}else{c.moveTo(cx+s*8,cy-34);c.bezierCurveTo(cx+s*66,cy-124,cx+s*160,cy-166,cx+s*208,cy-150);c.bezierCurveTo(cx+s*222,cy-104,cx+s*206,cy-20,cx+s*176,cy+34);c.bezierCurveTo(cx+s*120,cy+50,cx+s*56,cy+44,cx+s*8,cy+30);}c.closePath();};
  for(const s of [-1,1])for(const hind of [true,false]){
   c.save();c.shadowColor='rgba(0,0,0,.75)';c.shadowBlur=18;c.shadowOffsetX=8;c.shadowOffsetY=12;wing(s,hind);const g=c.createRadialGradient(cx,cy,10,cx,cy,hind?190:250);for(const [o,col] of hind?[[0,'#6b4f2c'],[.35,'#c49a58'],[.7,'#8f6432'],[.86,'#2b1a10'],[1,'#a57c48']]:[[0,'#2a1d14'],[.3,'#6d5434'],[.55,'#33261c'],[.72,'#a58a5f'],[.86,'#40301f'],[1,'#8f7850']])g.addColorStop(o,col);c.fillStyle=g;c.fill();c.shadowColor='transparent';wing(s,hind);c.clip();
   // Scales, veins and scalloped bands.
   for(let i=0;i<2600;i++){const a=(hind?.15+rnd()*1.35:-1.15+rnd()*1.5),r=30+rnd()*225,x=cx+s*Math.cos(a)*r,y=cy+Math.sin(a)*r;c.strokeStyle=rnd()<.5-s*.1?'rgba(238,212,160,.2)':'rgba(16,9,6,.24)';c.lineWidth=1.3;c.beginPath();c.moveTo(x,y);c.lineTo(x+s*Math.cos(a)*9,y+Math.sin(a)*9);c.stroke();}
   for(let i=0;i<8;i++){const a=hind?.2+i*.17:-1+i*.17;c.strokeStyle='rgba(22,13,8,.55)';c.lineWidth=1.8;c.beginPath();c.moveTo(cx+s*10,cy);c.quadraticCurveTo(cx+s*Math.cos(a)*120,cy+Math.sin(a)*120-6,cx+s*Math.cos(a)*250,cy+Math.sin(a)*250);c.stroke();}
   for(const r of hind?[118,140]:[150,172,206]){c.strokeStyle=r%4?'rgba(20,12,8,.6)':'rgba(231,206,155,.45)';c.lineWidth=5;c.beginPath();for(let i=0;i<=60;i++){const a=-1.3+i*.05,q=r+7*Math.sin(i*1.25);c.lineTo(cx+s*Math.cos(a)*q,cy+Math.sin(a)*q);}c.stroke();}
   const [ex,ey,er]=hind?[cx+s*92,cy+92,19]:[cx+s*122,cy-62,24];for(const [k,col] of [[1.25,'#160d09'],[1,'#d9b873'],[.72,'#3f5650'],[.5,'#090706']]){c.fillStyle=col;c.beginPath();c.ellipse(ex,ey,er*k,er*k*.92,0,0,TAU);c.fill();}c.fillStyle='#f6ecd0';c.beginPath();c.arc(ex-er*.18,ey-er*.2,er*.13,0,TAU);c.fill();c.restore();
  }
  // Furred body and feathered antennae.
  for(const [y,rx,ry,a,b] of [[62,19,74,'#a07c49','#2a1a10'],[-20,30,42,'#cdb283','#392616']]){for(let i=0;i<1500;i++){const t=rnd()*TAU,r=Math.sqrt(rnd()),x=cx+Math.cos(t)*rx*r,yy=cy+y+Math.sin(t)*ry*r,lit=clamp(.55-Math.cos(t)*r*.55);c.strokeStyle=rnd()<lit?a:b;c.globalAlpha=.75;c.lineWidth=1.6;c.beginPath();c.moveTo(x,yy);c.lineTo(x+Math.cos(t)*r*9,yy+7);c.stroke();}if(y>0)for(let k=0;k<6;k++){c.globalAlpha=.5;c.strokeStyle='#1b100a';c.lineWidth=4;c.beginPath();c.ellipse(cx,cy+22+k*19,19-k*1.8,6,0,0,Math.PI);c.stroke();}}
  c.globalAlpha=1;for(const s of [-1,1]){const p=t=>[cx+s*(8+t*74),cy-56-78*Math.sin(t*1.75)];c.strokeStyle='#c4a874';c.lineWidth=2.4;c.beginPath();for(let i=0;i<=20;i++)c.lineTo(...p(i/20));c.stroke();c.lineWidth=1;for(let i=3;i<=20;i++){const [x,y]=p(i/20),l=11*(1-i/26);for(const o of [-1,1]){c.beginPath();c.moveTo(x,y);c.lineTo(x+s*o*l*.7+s*3,y-l*.8);c.stroke();}}}
  brush(c,rnd,[cx,cy,200,140],[[12,260,.3],[4.5,1400,.35]]);
 }
};
function backdrop(light,dark){const [b,c]=canvas(CELL.w,CELL.h),g=c.createRadialGradient(CELL.w*.42,CELL.h*.4,20,CELL.w/2,CELL.h/2,CELL.h*.6);g.addColorStop(0,light);g.addColorStop(1,dark);c.fillStyle=g;c.fillRect(0,0,CELL.w,CELL.h);return b;}
// Amber varnish pooled towards the edge, then a web of fine cracks with a lit lip.
let cracks;
function varnish(c,k){
 if(!cracks){const n=256,f=crackle(n,19,21),[a,ac]=canvas(n),[b,bc]=canvas(n),dark=ac.createImageData(n,n),lip=bc.createImageData(n,n);
  for(let i=0;i<n*n;i++){const e=(1-smooth(.02,.15,f[i]))*(.18+.82*smooth(.3,.85,.5+.5*Math.sin((i%n)/n*TAU+2)*Math.sin((i/n|0)/n*TAU)));dark.data.set([18,10,5,e*150],i*4);lip.data.set([255,228,170,e*62],i*4);}ac.putImageData(dark,0,0);bc.putImageData(lip,0,0);cracks=[a,b];}
 const {w,h}=CELL,g=c.createRadialGradient(w/2,h*.46,w*.2,w/2,h/2,h*.58);g.addColorStop(0,'#fff3d6');g.addColorStop(.6,'#cfa96b');g.addColorStop(1,'#2c1a0c');
 c.globalCompositeOperation='multiply';c.fillStyle=g;c.fillRect(0,0,w,h);c.globalCompositeOperation='source-over';
 for(const [i,o] of [[1,1],[0,0]])for(let y=-(k*71%256);y<h;y+=256)for(let x=-(k*97%256);x<w;x+=256)c.drawImage(cracks[i],x+o,y+o);
}
// One atlas strip. Returned as jobs so the caller can spread the work over frames.
export function portraitAtlas(){
 const [atlas,a]=canvas(CELL.w*SITTERS.length,CELL.h);a.fillStyle='#120d09';a.fillRect(0,0,atlas.width,atlas.height);
 return {canvas:atlas,jobs:SITTERS.map((s,i)=>()=>{const [cell,c]=canvas(CELL.w,CELL.h);PAINT[s.id](c,random(91+i*17),s.eyes);varnish(c,i);a.drawImage(cell,i*CELL.w,0);})};
}

/* ---------- the night outside the window ---------- */
// Two silhouettes in separate colour channels, so the glass shader can slide
// them against each other: red is the bare tree by the wall, green the far park.
export function nightTrees(){
 const S=1024,[cv,c]=canvas(S),rnd=random(66);c.fillStyle='#000';c.fillRect(0,0,S,S);c.globalCompositeOperation='lighter';c.lineCap='round';
 const grow=(x,y,a,len,w,color,depth)=>{const bend=(rnd()-.5)*.5,mx=x+Math.cos(a+bend)*len*.5,my=y+Math.sin(a+bend)*len*.5,ex=x+Math.cos(a)*len,ey=y+Math.sin(a)*len;
  c.strokeStyle=color;c.lineWidth=w;c.beginPath();c.moveTo(x,y);c.quadraticCurveTo(mx,my,ex,ey);c.stroke();if(depth<=0||w<.6)return;
  const n=2+(rnd()<.55);for(let i=0;i<n;i++)grow(ex,ey,a+(rnd()-.5)*1.7+(i-.5)*.35,len*(.62+rnd()*.24),w*.62,color,depth-1);
  if(rnd()<.7)grow(mx,my,a+(rnd()<.5?-1:1)*(.7+rnd()*.5),len*.5,w*.42,color,depth-2);};
 grow(-20,900,-.75,250,34,'#f00',8);grow(1050,470,-2.75,210,20,'#f00',7);grow(1060,1010,-2.3,190,18,'#f00',7);
 for(let i=0;i<13;i++)grow(i*84+rnd()*40,1010,-1.57+(rnd()-.5)*.25,70+rnd()*80,11+rnd()*8,'#0f0',6);
 // A crooked wing of the house, its tower and the garden railing in the distance.
 c.fillStyle='#0f0';c.beginPath();for(const [x,y] of [[560,1024],[560,820],[540,820],[590,730],[640,815],[640,860],[700,860],[700,700],[688,700],[722,560],[757,700],[745,700],[745,870],[800,830],[868,880],[868,1024]])c.lineTo(x,y);c.fill();
 c.fillRect(0,985,S,40);for(let x=0;x<S;x+=13){c.fillRect(x,940,2,50);c.beginPath();c.arc(x+1,938,2.6,0,TAU);c.fill();}c.fillRect(0,952,S,2);
 return cv;
}

/* ---------- cobwebs ---------- */
// Left half: a quarter web for corners. Right half: a full orb. The same polar
// grid places real dew drops on the painted threads.
const jitter=(seed,n,amount)=>{const rnd=random(seed);return Array.from({length:n},()=>(rnd()-.5)*amount);};
const CORNER={spokes:9,rings:15,a:jitter(3,9,.07),r:jitter(4,15,.03)},ORB={spokes:19,rings:13,a:jitter(5,19,.12),r:jitter(6,13,.02)};
export function webPoint(kind,spoke,ring){
 const w=kind==='corner'?CORNER:ORB,s=(spoke+w.spokes*4)%w.spokes,a=kind==='corner'?s/(w.spokes-1)*Math.PI/2+(s%(w.spokes-1)?w.a[s]:0):s/w.spokes*TAU+w.a[s],r=.1+.88*((ring+1)/w.rings)**.9+w.r[ring];
 const q=r*(1-.05*(s%3));return kind==='corner'?[Math.cos(a)*q,Math.sin(a)*q]:[.5+Math.cos(a)*q*.49,.5+Math.sin(a)*q*.49];
}
export function cobwebs(){
 const S=512,[cv,c]=canvas(S*2,S),rnd=random(12);c.lineCap='round';
 for(const kind of ['corner','orb']){
  const w=kind==='corner'?CORNER:ORB,X=kind==='corner'?0:S,to=([x,y])=>[X+x*(S-4)+2,S-2-y*(S-4)],mid=kind==='corner'?[0,0]:[.5,.5];
  for(let s=0;s<w.spokes;s++){c.strokeStyle='rgba(255,255,255,.8)';c.lineWidth=1.5;c.beginPath();c.moveTo(...to(mid));c.lineTo(...to(webPoint(kind,s,w.rings-1)));c.stroke();}
  for(let k=0;k<w.rings;k++)for(let s=0;s<(kind==='corner'?w.spokes-1:w.spokes);s++){
   if(rnd()<.07+(k/w.rings)**4*.4)continue; // broken cells keep it old
   const a=webPoint(kind,s,k),b=webPoint(kind,s+1,k),sag=.9-rnd()*.1,m=[mid[0]+((a[0]+b[0])/2-mid[0])*sag,mid[1]+((a[1]+b[1])/2-mid[1])*sag];
   c.strokeStyle=`rgba(255,255,255,${.34+rnd()*.34})`;c.lineWidth=1.1;c.beginPath();c.moveTo(...to(a));c.quadraticCurveTo(...to(m),...to(b));c.stroke();
   if(rnd()<.5)for(let i=1;i<6;i++){const t=i/6,u=1-t,p=to([u*u*a[0]+2*u*t*m[0]+t*t*b[0],u*u*a[1]+2*u*t*m[1]+t*t*b[1]]);c.fillStyle='rgba(255,255,255,.8)';c.beginPath();c.arc(...p,.9+rnd(),0,TAU);c.fill();}
  }
  // Dust gathers where threads tangle.
  for(let i=0;i<26;i++){const p=to(webPoint(kind,rnd()*w.spokes|0,rnd()*(w.rings-2)|0));c.strokeStyle='rgba(255,255,255,.2)';c.lineWidth=.8;c.beginPath();c.moveTo(...p);c.quadraticCurveTo(p[0]+(rnd()-.5)*40,p[1]+18,p[0]+(rnd()-.5)*30,p[1]+(rnd()-.2)*46);c.stroke();}
 }
 return cv;
}

/* ---------- surfaces ---------- */
export function sootBricks(){
 const [cv,c]=canvas(512),rnd=random(31);c.fillStyle='#17110e';c.fillRect(0,0,512,512);
 for(let y=0;y<16;y++)for(let x=-1;x<8;x++){const v=.55+rnd()*.6,X=x*64+(y%2)*32;c.fillStyle=`rgb(${92*v|0},${58*v|0},${44*v|0})`;c.fillRect(X+2,y*32+2,60,28);
  for(let i=0;i<24;i++){c.fillStyle=`rgba(${rnd()<.6?'12,8,6':'150,110,84'},${rnd()*.3})`;c.fillRect(X+2+rnd()*54,y*32+2+rnd()*24,1+rnd()*8,1+rnd()*4);}}
 for(let i=0;i<60;i++){const x=rnd()*512,y=rnd()*512,r=30+rnd()*80,g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,'rgba(7,5,4,.5)');g.addColorStop(1,'rgba(7,5,4,0)');c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2);}
 return cv;
}
export function marble(){
 const [cv,c]=canvas(512),rnd=random(47);c.fillStyle='#2b302e';c.fillRect(0,0,512,512);
 for(let i=0;i<90;i++){const x=rnd()*512,y=rnd()*512,r=40+rnd()*90,g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,rnd()<.5?'rgba(12,16,16,.35)':'rgba(86,96,88,.22)');g.addColorStop(1,'rgba(0,0,0,0)');c.fillStyle=g;for(const ox of [-512,0,512])for(const oy of [-512,0,512]){c.setTransform(1,0,0,1,ox,oy);c.fillRect(x-r,y-r,r*2,r*2);}}
 for(let i=0;i<34;i++){let x=rnd()*512,y=rnd()*512,a=.7+rnd()*.7;const pts=[[x,y]];for(let k=0;k<60;k++){a+=(rnd()-.5)*.7;a=mix(a,1,.08);pts.push([x+=Math.cos(a)*9,y+=Math.sin(a)*9]);}
  const main=i<9;for(const ox of [-512,0,512])for(const oy of [-512,0,512]){c.setTransform(1,0,0,1,ox,oy);for(const [w,o] of main?[[6,.04],[1.6,.13],[.7,.24]]:[[.7,.09]]){c.strokeStyle=`rgba(196,190,166,${o})`;c.lineWidth=w;c.beginPath();pts.forEach(p=>c.lineTo(...p));c.stroke();}}}
 c.setTransform(1,0,0,1,0,0);return cv;
}
// One repeat of carved frame moulding: beads, a smooth cove, acanthus leaves and
// a rope edge. Returns relief for the bump map and gilding worn by that relief.
export function giltOrnament(){
 const [relief,c]=canvas(256),blob=(x,y,rx,ry,a,v)=>{c.save();c.translate(x,y);c.rotate(a);c.scale(rx,ry);const g=c.createRadialGradient(-.2,-.2,0,0,0,1);g.addColorStop(0,`rgba(255,255,255,${v})`);g.addColorStop(.6,`rgba(190,190,190,${v})`);g.addColorStop(1,'rgba(20,20,20,0)');c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore();};
 c.fillStyle='#4a4a4a';c.fillRect(0,0,256,256);const cove=c.createLinearGradient(0,60,0,112);cove.addColorStop(0,'#8a8a8a');cove.addColorStop(.5,'#2c2c2c');cove.addColorStop(1,'#6a6a6a');c.fillStyle=cove;c.fillRect(0,58,256,56);
 for(let i=0;i<8;i++)blob(16+i*32,34,15,18,0,1);
 // Leaves: a raised midrib with lobes curling off either side, darts between.
 for(let i=-1;i<3;i++){const x=64+i*128;for(let k=0;k<5;k++)for(const m of [-1,1])blob(x+m*(14+k*7),208-k*17,26-k*3,10-k,m*(-.75-k*.1),.75);blob(x,166,13,58,0,1);blob(x+64,170,9,44,0,.7);blob(x+64,128,10,10,0,.9);
  c.strokeStyle='rgba(10,10,10,.75)';c.lineWidth=3;c.beginPath();c.moveTo(x,222);c.lineTo(x,128);c.stroke();}
 for(let i=-1;i<13;i++)blob(i*21.33+10,241,17,9,-.6,.95);
 const [gilt,g]=canvas(256),src=c.getImageData(0,0,256,256).data,img=g.createImageData(256,256),rnd=random(58),tone=ramp(['#1c0f08','#3f2712','#8a6830','#c9a45c','#efd796']);
 for(let i=0;i<65536;i++){const wear=rnd()<.012?.35:0,v=src[i*4]/255;const [a,b,d]=tone(v*.92+.06+(rnd()-.5)*.07-wear*v);img.data.set([a+wear*70,b-wear*8,d-wear*14,255],i*4);}g.putImageData(img,0,0);
 return {relief,gilt};
}
// Charred wood as raw pixels: colour in rgb, glowing crack mask in alpha.
export function charcoal(size=256){
 const a=crackle(size,9,5),b=crackle(size,23,8),rnd=random(9),data=new Uint8Array(size*size*4);
 for(let i=0;i<size*size;i++){const crack=Math.max(1-smooth(.02,.2,a[i]),.55*(1-smooth(.02,.22,b[i]))),ash=smooth(.35,.75,a[i])*rnd();const v=16+ash*34+b[i]*22;data.set([v*1.04,v,v*.95,crack*255],i*4);}
 return data;
}

/* ---------- lost things on the floor ---------- */
const REGION={card:[0,0,360,504],back:[370,0,360,504],ticket:[0,520,520,240],stub:[0,775,520,240],pick:[745,0,270,270],bone:[745,285,130,130],wood:[885,285,130,130],char:[745,425,130,85],leafA:[540,525,230,490],leafB:[785,525,230,490]};
export function printRegion(name){const [x,y,w,h]=REGION[name],p=2/1024;return {u:x/1024+p,v:1-(y+h)/1024+p,w:w/1024-2*p,h:h/1024-2*p};}
export function lostPrints(){
 const [cv,c]=canvas(1024),rnd=random(77);c.fillStyle='#6b5a44';c.fillRect(0,0,1024,1024);
 const at=(name,f)=>{const [x,y,w,h]=REGION[name];c.save();c.beginPath();c.rect(x,y,w,h);c.clip();c.translate(x,y);f(w,h);c.restore();};
 const aged=(w,h,a,b)=>{const g=c.createRadialGradient(w/2,h/2,h*.1,w/2,h/2,h*.75);g.addColorStop(0,a);g.addColorStop(1,b);c.fillStyle=g;c.fillRect(0,0,w,h);for(let i=0;i<700;i++){c.fillStyle=`rgba(${rnd()<.5?'92,62,34':'255,244,214'},${rnd()*.13})`;c.fillRect(rnd()*w,rnd()*h,1+rnd()*7,1+rnd()*2);}for(let i=0;i<4;i++){c.strokeStyle='rgba(96,58,28,.2)';c.lineWidth=2+rnd()*4;c.beginPath();c.arc(rnd()*w,rnd()*h,30+rnd()*50,0,TAU);c.stroke();}};
 const text=(t,x,y,size,color,style='')=>{c.fillStyle=color;c.font=`${style} ${size}px Georgia,'Times New Roman',serif`;c.textAlign='center';c.textBaseline='middle';c.fillText(t,x,y);};
 const spade=(x,y,s)=>{c.save();c.translate(x,y);c.scale(s,s);c.fillStyle='#15120f';c.strokeStyle='#15120f';c.lineCap='round';
  for(const m of [-1,1])for(let i=0;i<4;i++){const a=-.95+i*.55;c.lineWidth=.045;c.beginPath();c.moveTo(m*.2,.1+i*.05);c.lineTo(m*(.62+.1*Math.cos(a)),Math.sin(a)*.72-.12);c.lineTo(m*(.86+.12*Math.cos(a)),Math.sin(a)*1.02+.16);c.stroke();}
  c.beginPath();c.moveTo(0,-.72);c.bezierCurveTo(.1,-.42,.62,-.14,.52,.24);c.bezierCurveTo(.44,.5,.14,.46,.06,.26);c.lineTo(.17,.66);c.lineTo(-.17,.66);c.lineTo(-.06,.26);c.bezierCurveTo(-.14,.46,-.44,.5,-.52,.24);c.bezierCurveTo(-.62,-.14,-.1,-.42,0,-.72);c.fill();
  c.fillStyle='#d8c79f';for(let i=0;i<8;i++){c.beginPath();c.arc((i%4-1.5)*.1,-.2+(i>>2)*.1,i%4%3?.034:.024,0,TAU);c.fill();}c.restore();};
 at('card',(w,h)=>{aged(w,h,'#e6d9b6','#a88f63');c.strokeStyle='#6d5836';c.lineWidth=2;c.strokeRect(16,16,w-32,h-32);for(const f of [0,1]){c.save();if(f){c.translate(w,h);c.rotate(Math.PI);}text('A',44,54,54,'#15120f','bold');spade(44,108,30);c.restore();}spade(w/2,h/2,120);text('one of eight',w/2,h/2+128,19,'#5a4630','italic');});
 at('back',(w,h)=>{aged(w,h,'#6e2a2a','#3a1417');c.strokeStyle='#cdb27a';c.lineWidth=4;c.strokeRect(18,18,w-36,h-36);c.lineWidth=1.3;c.save();c.beginPath();c.rect(26,26,w-52,h-52);c.clip();for(let i=-20;i<40;i++)for(const s of [-1,1]){c.beginPath();c.moveTo(i*24,0);c.lineTo(i*24+s*h,h);c.stroke();}for(let y=26;y<h;y+=24)for(let x=0;x<w;x+=24){c.fillStyle='#cdb27a';c.beginPath();c.arc(x,y,2.6,0,TAU);c.fill();}c.restore();c.fillStyle='#4a1a1d';c.beginPath();c.ellipse(w/2,h/2,78,104,0,0,TAU);c.fill();c.lineWidth=4;c.stroke();for(let k=1;k<7;k++){c.lineWidth=1.4;c.beginPath();for(let i=0;i<=16;i++){const a=i*TAU/16;c.lineTo(w/2+Math.cos(a)*k*12*(i%2?.9:1),h/2+Math.sin(a)*k*16*(i%2?.9:1));}c.stroke();}for(let i=0;i<8;i++){const a=i*TAU/16*2;c.beginPath();c.moveTo(w/2,h/2);c.lineTo(w/2+Math.cos(a)*76,h/2+Math.sin(a)*102);c.stroke();}});
 at('ticket',(w,h)=>{aged(w,h,'#d9b679','#96703c');c.strokeStyle='#7a2a22';c.lineWidth=5;c.strokeRect(18,18,w-36,h-36);c.lineWidth=1.5;c.strokeRect(27,27,w-54,h-54);text('THE MANSION',w/2,62,34,'#5d1c18','bold');text('ADMIT ONE',w/2,122,58,'#7a2a22','bold');text('FROM MIDNIGHT UNTIL THE THREAD ENDS',w/2,170,16,'#4b2418');text('SEAT 8',86,203,20,'#4b2418','bold');text('No. 000229',w-108,203,20,'#4b2418','bold');});
 at('stub',(w,h)=>aged(w,h,'#cbb489','#8d6f45'));
 at('pick',(w,h)=>{c.fillStyle='#4b1e0d';c.fillRect(0,0,w,h);for(let i=0;i<130;i++){const x=rnd()*w,y=rnd()*h,r=8+rnd()*34,g=c.createRadialGradient(x,y,0,x,y,r);const col=rnd()<.45?'196,104,34':'22,9,6';g.addColorStop(0,`rgba(${col},.75)`);g.addColorStop(1,`rgba(${col},0)`);c.fillStyle=g;c.fillRect(x-r,y-r,2*r,2*r);}c.save();c.translate(w/2,h/2);spade(0,0,58);c.restore();});
 at('bone',(w,h)=>{aged(w,h,'#d8ccab','#a08a62');for(let i=0;i<30;i++){c.strokeStyle='rgba(104,82,52,.25)';c.lineWidth=1;c.beginPath();c.arc(w/2,h/2,6+i*2.3,rnd()*6,rnd()*6);c.stroke();}});
 at('wood',(w,h)=>{c.fillStyle='#c39a62';c.fillRect(0,0,w,h);for(let i=0;i<70;i++){c.fillStyle=`rgba(${rnd()<.6?'96,62,30':'236,202,146'},${rnd()*.4})`;c.fillRect(0,rnd()*h,w,1+rnd()*2);}});
 at('char',(w,h)=>{c.fillStyle='#120e0c';c.fillRect(0,0,w,h);for(let i=0;i<260;i++){c.fillStyle=`rgba(${rnd()<.8?'52,44,40':'132,120,108'},${rnd()*.5})`;c.fillRect(rnd()*w,rnd()*h,1+rnd()*6,1+rnd()*3);}});
 for(const [name,a,b,vein] of [['leafA','#8a4a1f','#3a1c10','#c98d4c'],['leafB','#7b6a35','#33240f','#b3a067']])at(name,(w,h)=>{const g=c.createLinearGradient(0,0,w,h);g.addColorStop(0,a);g.addColorStop(1,b);c.fillStyle=g;c.fillRect(0,0,w,h);for(let i=0;i<420;i++){c.fillStyle=`rgba(${rnd()<.6?'20,10,6':'214,148,74'},${rnd()*.25})`;c.beginPath();c.ellipse(rnd()*w,rnd()*h,1+rnd()*9,1+rnd()*5,rnd()*3,0,TAU);c.fill();}c.strokeStyle=vein;c.lineWidth=5;c.beginPath();c.moveTo(w/2,h);c.lineTo(w/2,0);c.stroke();c.lineWidth=2;for(let i=0;i<9;i++)for(const s of [-1,1]){c.beginPath();c.moveTo(w/2,h*(.95-i*.1));c.quadraticCurveTo(w/2+s*w*.25,h*(.9-i*.1),w/2+s*w*.5,h*(.78-i*.1));c.stroke();}});
 return cv;
}
