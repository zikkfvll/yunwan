(()=>{
'use strict'
const {params,test,key,settings}=Bay
const query=n=>document.getElementById(n),q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)]
function save(){if(test||params.has('p')||params.has('fresh'))return;try{localStorage.setItem(key,JSON.stringify(settings))}catch{}}
function svg(symbol,cls=''){return '<svg class="'+cls+'" aria-hidden="true"><use href="#i-'+symbol+'"/></svg>'}
let notice=0;
function toast(s,t=2800){
 const box=query('toast');if(!box)return;clearTimeout(notice);box.textContent=s;box.hidden=!s;
 if(s)notice=setTimeout(()=>box.hidden=true,t)
}
const scripts=new Map();
function load(url,priority){
 if(!scripts.has(url))scripts.set(url,new Promise((resolve,reject)=>{
  const el=document.createElement('script');el.src=url;el.async=true;
  if(priority)el.fetchPriority=priority
  el.onload=()=>{el.remove();resolve()};el.onerror=()=>{el.remove();scripts.delete(url);reject(new Error('载入失败 '+url))};document.head.appendChild(el)
 }));
 return scripts.get(url)
}
function bytes(s){
 if(Uint8Array.fromBase64)return Uint8Array.fromBase64(s);
 const raw=atob(s),a=new Uint8Array(raw.length);for(let i=0;i<raw.length;i++)a[i]=raw.charCodeAt(i);return a
}
const smooth=(a,b,t)=>{t=Math.max(0,Math.min(1,(t-a)/(b-a)));return t*t*(3-2*t)};
const ease=v=>1-(1-Math.min(1,Math.max(0,v)))**3;
const rng=(seed=407)=>()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
Object.assign(Bay,{save,$:query,q,all,svg,toast,load,bytes,smooth,ease,rng})
})();
