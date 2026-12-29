(()=>{
'use strict'
const params=new URLSearchParams(location.search),test=params.get('test')==='1';
const key='bay.post.4.1',query=n=>document.getElementById(n),q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const limited=matchMedia('(prefers-reduced-motion: reduce)');
const settings={reduced:limited.matches,walkOnly:false,timeMode:'local',weather:'clear',music:.52,air:.39,fx:.7,quality:'auto',stamps:[],visit:[],state:{}};
try{if(!test&&params.get('fresh')!=='1'){
 const data=JSON.parse(localStorage.getItem(key)||'{}');
 if(data&&typeof data==='object')for(const k of Object.keys(settings))if(Object.hasOwn(data,k))settings[k]=data[k]
}}catch{}
if(!Array.isArray(settings.stamps))settings.stamps=[];if(!Array.isArray(settings.visit))settings.visit=[];
if(!settings.state||typeof settings.state!=='object')settings.state={};
if(params.has('reduced'))settings.reduced=params.get('reduced')==='1';
const state={seconds:0,step:0,paused:false,town:0,shown:0,started:false,opening:true,walked:0,busy:false,shadows:true,locked:false,labels:true,silent:true,startedAt:performance.now()};
function save(){if(test||params.has('p')||params.has('fresh'))return;try{localStorage.setItem(key,JSON.stringify(settings))}catch{}}
function svg(symbol,cls=''){return '<svg class="'+cls+'" aria-hidden="true"><use href="#i-'+symbol+'"/></svg>'}
let notice=0;
function toast(s,t=2800){
 const box=query('toast');if(!box)return;clearTimeout(notice);box.textContent=s;box.hidden=!s;
 if(s)notice=setTimeout(()=>box.hidden=true,t)
}
const scripts=new Map();
function load(url){
 if(!scripts.has(url))scripts.set(url,new Promise((resolve,reject)=>{
  const el=document.createElement('script');el.src=url;el.async=true;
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
window.Bay={params,test,settings,state,save,$:query,q,all,svg,toast,load,bytes,limited,smooth,ease,rng};
})();
