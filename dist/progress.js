// How much of the house has arrived. The three character files are most of the wait, so they are
// counted by bytes; sizes are rough on purpose, since a compressed reply does not state its length.
const SIZE={musicians:10.1e6,women:5.9e6,sphynx:2.4e6},total=Object.values(SIZE).reduce((a,b)=>a+b),got={};
let tell=()=>{};
export function onProgress(fn){tell=fn;fn(portion());}
export function portion(){let sum=0;for(const k in SIZE)sum+=Math.min(1,got[k]||0)*SIZE[k];return sum/total;}
export function track(name){return e=>{got[name]=Math.max(got[name]||0,e.loaded/Math.max(e.lengthComputable?e.total:0,SIZE[name]));tell(portion());};}
export function arrived(name){got[name]=1;tell(portion());}
