// Everything the player reads while moving: score, chain, moths, silk and the
// cat's attention. DOM writes happen only when a value actually changed.
const $=s=>document.querySelector(s),number=n=>Math.round(n).toLocaleString('en-US');
export function createHud({reduced}){
 const shown=new Map(),el={score:$('#score'),moths:$('#moths'),combo:$('#combo'),comboValue:$('#combo b'),comboBar:$('#combo i'),cat:$('#cat-eye'),catLabel:$('#cat-eye span'),pops:$('#pops'),toast:$('#toast'),chapter:$('.chapter'),silk:[...document.querySelectorAll('#silk i')],supply:$('#silk')};
 let points=0,toastTimer=null,quiet=0;
 function put(key,value,apply){if(shown.get(key)===value)return;shown.set(key,value);apply(value);}
 function toast(text,ms=3800){el.toast.textContent=text;el.toast.classList.add('visible');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.toast.classList.remove('visible'),ms);}
 // A reward floats up from the crosshair and is gone before the next one lands.
 function pop(text,kind=''){const n=document.createElement('span');n.className=`pop ${kind}`;n.textContent=text;n.style.setProperty('--x',`${(Math.random()-.5)*70}px`);el.pops.append(n);setTimeout(()=>n.remove(),1100);while(el.pops.children.length>5)el.pops.firstChild.remove();}
 function update(dt,{score,combo,comboLeft,moths,total,silk,cat}){
  points=reduced()?score:points+(score-points)*Math.min(1,dt*9);if(Math.abs(score-points)<1)points=score;
  put('score',number(points),v=>{el.score.textContent=v;});put('moths',`${moths} / ${total}`,v=>{el.moths.textContent=v;});
  put('chain',combo>1,v=>{el.combo.hidden=!v;});if(combo>1){put('combo',combo,v=>{el.comboValue.textContent=`×${v}`;el.combo.classList.remove('bump');void el.combo.offsetWidth;el.combo.classList.add('bump');});put('left',Math.round(comboLeft*60),v=>{el.comboBar.style.transform=`scaleX(${v/60})`;});}
  el.silk.forEach((bar,i)=>put(`silk${i}`,Math.round(Math.max(0,Math.min(1,silk-i))*20),v=>bar.style.setProperty('--fill',v/20)));put('full',silk>2.98,v=>el.supply.classList.toggle('full',v));
  const level=Math.round((cat?.level||0)*24);put('cat',level>0,v=>{el.cat.hidden=!v;});if(level>0){put('catLevel',level,v=>el.cat.style.setProperty('--level',v/24));put('catState',cat.state,v=>{el.cat.dataset.state=v;});put('catLabel',cat.label||'',v=>{el.catLabel.textContent=v;});}
  // The objective steps back once it has been read.
  quiet+=dt;put('quiet',quiet>9,v=>el.chapter.classList.toggle('quiet',v));
 }
 return {toast,pop,update,speak(){quiet=0;},reset(){points=0;quiet=0;el.pops.replaceChildren();}};
}
// The morning after: rows appear one by one, the total counts up, then the rank.
export function showEnding(result,{outcome,goal,records,deeds=[],next=null,tomorrow=null,reduced,onRow=()=>{},onRank=()=>{}}){
 const list=$('#breakdown'),total=$('#final-score'),rank=$('#rank'),badge=$('#record');let token=showEnding.token=Symbol(),sum=0;
 const wait=ms=>new Promise(r=>setTimeout(r,reduced?0:ms)),live=()=>token===showEnding.token;
 list.replaceChildren();total.textContent='0';rank.textContent=result.rank;rank.className='';badge.hidden=true;$('#goal').textContent=goal;$('#finish-time').textContent=`${Math.floor(result.elapsed/60)}:${String(Math.floor(result.elapsed%60)).padStart(2,'0')}`;
 $('#streak').textContent=outcome.streak>1?`${outcome.streak} nights in a row`:records.nights>1?`Best ${number(records.score)} · rank ${records.rank}`:'Your first night in the house';
 $('#tomorrow').textContent=tomorrow?.name?`Next: ${tomorrow.name}. ${tomorrow.say}`:'';
 $('#deed-news').textContent=deeds.length?`New ${deeds.length>1?'deeds':'deed'}: ${deeds.map(d=>d.name).join(', ')}`:next?`Try this: ${next.deed.how}${next.silk?` ${next.missing===1?'One more deed':`${next.missing} more deeds`} for ${next.silk.name.toLowerCase()} silk.`:''}`:'';
 return (async()=>{await wait(500);
  for(const [i,row] of result.rows.entries()){if(!live())return;const li=document.createElement('li');for(const [tag,text] of [['span',row.label],['small',row.detail],['b',`${row.points>0?'+':''}${number(row.points)}`]]){const n=document.createElement(tag);n.textContent=text;li.append(n);}if(!row.points)li.className='missed';list.append(li);sum+=row.points;total.textContent=number(sum);if(row.points)onRow(i);await wait(row.points?230:90);}
  await wait(260);if(!live())return;total.textContent=number(result.points);rank.classList.add('shown');const record=outcome.broken.includes('score')&&!outcome.first;badge.hidden=!record;onRank(result.rank,record);})();
}
showEnding.token=null;
// The pause screen keeps the list of deeds and the silk they have dyed so far.
export function showDeeds(deeds,onSilk){
 const list=deeds.list(),silks=deeds.silks(),box=$('#silks'),make=(tag,text,name)=>{const n=document.createElement(tag);n.textContent=text;if(name)n.className=name;return n;};
 $('#deed-count').textContent=`${list.filter(d=>d.done).length} of ${list.length}`;
 $('#deeds').replaceChildren(...list.map(d=>{const li=make('li','',d.done?'done':'');li.append(make('b',d.name),make('span',d.how));if(d.done)li.append(make('span','Done.','sr-only'));return li;}));
 box.replaceChildren(...silks.map(s=>{const b=make('button','','silk');b.type='button';b.disabled=!s.open;b.style.setProperty('--dye',s.color);b.setAttribute('aria-pressed',String(s.chosen));b.setAttribute('aria-label',s.open?`${s.name} silk`:`${s.name} silk, after ${s.needs} deeds`);b.title=s.open?s.name:`${s.name}: ${s.needs} deeds`;
  b.onclick=()=>{onSilk(deeds.choose(s.id));for(const other of box.children)other.setAttribute('aria-pressed',String(other===b));};return b;}));
}
