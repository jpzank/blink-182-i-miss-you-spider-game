// Comfort choices survive a reload. Each key matches the id of its control.
const KEY='between-the-threads.settings.v1';
export function bindSettings(values,apply){
 let saved={};try{saved=JSON.parse(localStorage.getItem(KEY))||{};}catch{/* private window */}
 for(const id of Object.keys(values)){
  const el=document.getElementById(id),check=el.type==='checkbox';if(typeof saved[id]===typeof values[id])values[id]=saved[id];
  if(check)el.checked=values[id];else el.value=values[id];
  el.addEventListener('input',()=>{values[id]=check?el.checked:Number(el.value);apply(values);try{localStorage.setItem(KEY,JSON.stringify(values));}catch{/* the choice still holds for tonight */}});
 }
 apply(values);return values;
}
