/* Four streets, one set of controls. Screen pins are projections of the same walkable stops. */
(()=>{
'use strict'
const B=window.Bay
if(!B?.Motion)return
const {state:S,settings:O,View:V,Motion:M,plan:P,Nav:N,Content:C,svg,$,toast}=B
const {min,max,round,hypot}=Math
const stops=Object.values(P.stops),addr=id=>C.places[id],city=i=>P.towns[i],clamp=N.clamp
const iconPaths={
 close:'M5 5l14 14M5 19 19 5',next:'m9 5 7 7-7 7',prev:'m15 5-7 7 7 7',down:'m6 9 6 6 6-6',
 back:'M20 12H4m7-7-7 7 7 7',arrow:'M4 12h16m-7-7 7 7-7 7',out:'M5 19 19 5M6 5h13v13',
 map:'m3 5 6-2 6 2 6-2v16l-6 2-6-2-6 2ZM9 3v16m6-14v16',
 plus:'M5 12h14M12 5v14',minus:'M5 12h14',
 centre:'M12 2v3m0 14v3M2 12h3m14 0h3M5 12a7 7 0 1 0 14 0 7 7 0 1 0-14 0m5 0a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
 full:'M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5',
 menu:'M4 6h16M4 12h16M4 18h16',pick:'M4 12.5 9.5 18 20 6',
 mail:'M5 5h14q3 0 3 3v8q0 3-3 3H5q-3 0-3-3V8q0-3 3-3ZM3 6l9 7 9-7',
 work:'M4 7h16q2 0 2 2v9q0 2-2 2H4q-2 0-2-2V9q0-2 2-2m4 0V5q0-2 2-2h4q2 0 2 2v2M2 11q9 6 20 0m-10 1v4',
 star:'m12 2 2.6 6.9L22 12l-7.4 2.7L12 22l-2.8-7.3L2 12l7.2-3.1Z',
 audio:'M3 9h4l5-5v16l-5-5H3Zm13-1q4 4 0 8m3-11q6 7 0 14',mute:'M3 9h4l5-5v16l-5-5H3Zm13 1 5 5m-5 0 5-5',
 board:'M2 11q2 3 6 3h8q4 0 6-3m-14 7a1 1 0 1 0 .1 0m8 0a1 1 0 1 0 .1 0M8 9l5-6 3 4',
 jump:'m5 11 7-8 7 8M12 3v14m-8 4h16',
 pin:'M12 22Q4 14 4 10a8 8 0 1 1 16 0q0 4-8 12ZM9 10a3 3 0 1 0 6 0 3 3 0 1 0-6 0',
 book:'M5 3h13q2 0 2 2v14q0 2-2 2H5q-2 0-2-2V5q0-2 2-2Zm2 0v18m4-5h5m-5-5h5m-5-4h5',
 bridge:'M2 19v-4h20v4M6 19V5m12 14V5M2 11q3-2 4-6 6 11 12 0 0 3 4 6m-12-1v5m4-5v5',
 clock:'M12 2a10 10 0 1 0 .01 0M12 6v6l4 2',
 dawn:'M2 16h20M5 20h14M7 16a5 5 0 0 1 10 0m-5-8V3m-3 3 3-3 3 3M3 9l2 2m16-2-2 2',
 dusk:'M2 16h20M5 20h14M7 16a5 5 0 0 1 10 0m-5-13v5m-3-3 3 3 3-3M3 9l2 2m16-2-2 2',
 moon:'M20.6 14.2A9 9 0 0 1 9.8 3.4a9 9 0 1 0 10.8 10.8ZM17 2v5m-2.5-2.5h5',
 rain:'M6 15a4 4 0 0 1 0-8 6 6 0 0 1 11.7 1 3.5 3.5 0 0 1 .3 7m-4-1-2 5m-4-1-1 3m11-3-1 3',
 sun:'M7 12a5 5 0 1 0 10 0 5 5 0 1 0-10 0m5-10v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1',
 pause:'M8 4v16M16 4v16',play:'M6 4v16l14-8Z',leaf:'M4 20 16 8M5 16C0 5 14 5 21 3q0 19-13 15',
 bell:'M4 17h16l-2-3V9A6 6 0 0 0 6 9v5Zm6 3q2 2 4 0M12 2v1',
 person:'M8 7a4 4 0 1 0 8 0 4 4 0 1 0-8 0M4 21v-2q0-5 8-5t8 5v2',
 help:'M7.5 7a4.5 4.5 0 0 1 9 .25c0 3.6-4.5 3.8-4.5 7m0 4v.4',
 expand:'M14 4h6v6M4 14v6h6M4 20l6-6m4-4 6-6',shrink:'M14 4v6h6m-10 10v-6H4m6 0-6 6m10-10 6-6',
 paw:'M8 14c3-5 5-5 8 0l2 3q1 5-6 3-7 2-6-3Zm-4-6q4 3 1 4-4-1-1-4m16 0q-4 3-1 4 4-1 1-4M9 3q3 5 0 5-3-2 0-5m6 0q-3 5 0 5 3-2 0-5',
 food:'M2 12h20q-1 8-10 8T2 12M8 21h8M6 8l2-4m3 4 2-4m3 4 2-4',
 pinwheel:'M12 12Q7 5 11 2q6 1 1 10Zm0 0q7-5 10-1-1 6-10 1Zm0 0q5 7 1 10-6-1-1-10Zm0 0q-7 5-10 1 1-6 10-1Z'
}
const symbols=`<svg aria-hidden="true" style="position:absolute;width:0;height:0;pointer-events:none"><defs>${Object.entries(iconPaths).map(([id,path])=>`<symbol id="i-${id}" viewBox="0 0 24 24"><path d="${path}"/></symbol>`).join('')}<symbol id="i-pass" viewBox="0 0 28 32"><rect x="2.5" y="1.5" width="23" height="29" rx="3.5" fill="#b34732" stroke="#973821" stroke-width="1.2"/><g stroke="#ffe5b4" stroke-width="1.12"><path d="M6 3v26m5-5h9M10 14h10"/><circle cx="15.3" cy="14" r="5.6"/><path d="M15.3 8.5q-5 5.5 0 11 5-5.5 0-11"/></g></symbol></defs></svg>`
const marks=[],ports=P.ports.flatMap(b=>[b.a,b.b].map(([x,z],i)=>({id:'bridge-'+b.id+i,x,z,b,to:i?b.fromCity:b.toCity,city:i?b.toCity:b.fromCity,act:'过'+b.name+'去'+city(i?b.fromCity:b.toCity)})))
const liveProps=new Set(['A03','A05','A06','A07','H01','H02','H12','H13','H14','H15','B02','B07','X04','X06','X07'])
const more={H03:'control',B04:'robot',B05:'model',B06:'control',H06:'cube',H07:'flip',H09:'tree',X03:'case'}
let shown=false,built=false,current=null,verb='',note=null,until=0,arriving=null,proximity=null,pause=null,aim=null,pinTag='',lastMode='',helloUntil=0,lastTown=-1
function key(name,title,icon,cls=''){return `<button class="dock-key ${cls}" data-do="${name}" title="${title}" aria-label="${title}">${svg(icon)}</button>`}
const skies=[['local','本地时间','clock'],['dawn','日出','dawn'],['day','正午','sun'],['dusk','日落','dusk'],['night','夜晚','moon']]
const weathers=[['clear','晴','sun'],['rain','雨','rain']]
const choices=(items,key)=>items.map(([k,l,i])=>`<button type="button" data-${key}="${k}" aria-pressed="false">${svg(i)}${l}</button>`).join('')
const labels=[],anchors=[[-9,51,8],[76,39,30],[137,-22,23],[193,40,20]]
let skyState='',overview=false
function foldSky(open,focus=false){
 const panel=$('skyPicker'),button=$('skyKey')
 panel.hidden=!open;button.setAttribute('aria-expanded',String(open))
 if(open)hush()
 if(focus)(open?panel.querySelector('[aria-pressed="true"]'):button).focus({preventScroll:true})
}
function showSky(){
 const c=B.Climate,btn=$('skyKey')
 if(!c||!btn)return
 const {timeMode:mode,weather:sky,hour:h}=c,time=mode==='local'?(h<5||h>=19.5?'night':h<8.4?'dawn':h<16.65?'day':'dusk'):mode
 const state=mode+'/'+sky+'/'+time
 if(skyState===state)return
 skyState=state
 const [,title,icon]=skies.find(a=>a[0]===time)||skies[2]
 btn.innerHTML=svg(sky==='rain'?'rain':icon)
 btn.title='时间与天气 · '+(mode==='local'?'本地时间':'')+title+' · '+(sky==='rain'?'雨':'晴')
 btn.setAttribute('aria-label',btn.title)
 for(const el of $('skyPicker').querySelectorAll('button[aria-pressed]'))el.setAttribute('aria-pressed',String(el.dataset.hour===mode||el.dataset.weather===sky))
}
function setSky(timeMode,weather){
 const c=B.Climate
 c.set(timeMode,weather);O.timeMode=c.timeMode;O.weather=c.weather;B.save();showSky()
 if(S.paused||B.test&&B.params.has('freeze')){V.update(0);V.draw()}
}
function init(){
 document.body.insertAdjacentHTML('afterbegin',symbols)
 $('hud').innerHTML=`
 <div class="dock top-start identity">
  <span class="bay-mark"><img src="assets/mark.svg" alt="" draggable="false"><span>橘粉 <small>zly</small></span></span>
  <i></i><button class="dock-key" id="skyKey" data-do="sky" aria-expanded="false" aria-controls="skyPicker" aria-label="时间与天气">${svg('sun')}</button>
 </div>
 <section class="dock" id="skyPicker" aria-label="时间与天气" hidden>
  <div class="sky-title"><b>时间与天气</b>${key('foldSky','收起时间与天气','close')}</div>
  <div class="sky-hours" role="group" aria-label="时间">${choices(skies,'hour')}</div>
  <div class="sky-weather" role="group" aria-label="天气">${choices(weathers,'weather')}</div>
 </section>
 <nav class="dock top-end main-entries" aria-label="作品集">
  <button data-page="works">作品</button><button data-page="about">关于我</button>
 </nav>
 <div class="bottom-start dock-line">
  <div class="dock utilities"><button data-page="help" class="dock-key" aria-label="怎么玩与声音设置" title="怎么玩与声音设置">${svg('help')}</button><i></i>${key('sound','打开声音','mute','sound-key')}</div>
  <button data-page="passport" id="booklet" class="dock" title="打开护照">${svg('pass')}<span class="wide">护照</span><span id="counter">0 / 11</span></button>
 </div>
 <div class="bottom-end tools dock-line">
  <div class="dock zoom-box">${key('in','放大','plus')}<i></i>${key('out','缩小','minus')}<i class="fit-sep"></i>${key('fit','看四城全景','full','fit-key')}</div>
  <button class="dock dock-key" data-page="map" title="四城地图 · M" aria-label="四城地图">${svg('map')}</button>
  ${key('centre','回到人物','centre','dock centre-key')}
 </div>
 <div class="mobile-motion">
  <button id="rideKey" data-do="skate" aria-pressed="false">${svg('board')}<span>滑板</span></button>
  <button id="jumpKey" data-do="jump">${svg('jump')}<span>跳跃</span></button>
 </div>
 <div id="stick" hidden><i></i></div>
 <div id="actionKey" class="dock" hidden></div>
 <div id="welcome" class="dock" hidden role="status">
  <img src="assets/mark.svg" alt=""><span><b>你好，欢迎来云湾。</b><span class="wide">点路面走走，点图钉读作品。</span><span class="small">轻点走近，双指合拢看四城。</span></span>
  <button data-do="hush" class="dock-key" aria-label="收起欢迎">${svg('close')}</button>
 </div>
 <div id="routeChip" class="dock" hidden><span id="routeText"></span><button data-do="stop" aria-label="停下">${svg('close')}</button></div>
 <div id="speech" class="dock" hidden aria-live="polite"></div>
 <div id="outing" class="dock" hidden aria-label="杭州小景" aria-live="polite"></div>
 <div id="footmark" hidden></div>`
 $('markers').innerHTML='<span id="locate" hidden></span>'
 for(const [i,title] of P.towns.entries()){
  const el=document.createElement('button');el.className='island-name';el.type='button';el.hidden=true
  el.dataset.destination=i;el.setAttribute('aria-label','前往'+title)
  el.innerHTML='<span>'+title+'</span>'
  $('markers').appendChild(el);labels.push(el)
 }
 showSky()
 document.addEventListener('pointerdown',e=>{if(!$('skyPicker').hidden&&!e.target.closest('#skyPicker,#skyKey'))foldSky(false)},true)
 document.addEventListener('focusin',e=>{if(!$('skyPicker').hidden&&!e.target.closest('#skyPicker,#skyKey'))foldSky(false)})
 document.addEventListener('keydown',e=>{
  if($('skyPicker').hidden)return
  if(e.key==='Escape'){e.preventDefault();e.stopPropagation();foldSky(false,true)}
  else if(!e.target.closest('#skyPicker')||!['Enter','Space','Tab'].includes(e.code))foldSky(false)
 },true)
 for(const st of [...stops,...ports]){
  if(st.id==='H06'||st.id==='bridge-ah0')continue
  const doc=addr(st.id),kind=st.b||st.id==='A07'?'bridge':doc.action==='work'?'work':doc.action==='letter'?'mail':doc.action==='pet'?'paw':(['H02','H12','X07','A03'].includes(st.id)?'food':'star')
  const marker=document.createElement('button')
  marker.type='button';marker.className='pin pin-'+kind;marker.dataset.place=st.id
  const hint=st.b?st.act:kind==='work'?C.works[doc.page].title:kind==='mail'?C.letters[doc.page].title:doc.title
  marker.setAttribute('aria-label',hint);marker.innerHTML=`<span class="pin-shape">${svg(kind)}</span><span class="pin-tip">${hint}</span>`
  marker.onclick=()=>trigger(st,true)
  marker.hidden=true;$('markers').appendChild(marker)
  marks.push({st,marker,kind,rank:{work:0,mail:1,paw:2,bridge:2,food:3,star:4}[kind]})
 }
 marks.sort((a,b)=>a.rank-b.rank)
 // While a thumb steers, multi-touch does not reliably produce a click.
 // Act once on the other thumb, keeping native clicks and keyboard focus.
 const secondary=new Map()
 const motionKeys=B.q('.mobile-motion')
 motionKeys.addEventListener('pointerdown',e=>{
   if(e.pointerType!=='touch'||e.isPrimary||S.paused||S.opening)return
   const btn=e.target.closest('button')
   if(!btn||btn.disabled)return
   e.preventDefault()
   secondary.set(btn,{id:e.pointerId,when:e.timeStamp})
   if(btn.id==='jumpKey')M.requestJump()
   if(btn.id==='rideKey')M.boardToggle()
 })
 document.addEventListener('click',e=>{
  const button=e.target.closest('button')
  if(!button||button.closest('#reader')||button.disabled||!S.started)return
  const prior=secondary.get(button)
  secondary.delete(button)
  if(prior&&e.detail>0&&e.pointerType==='touch'&&(e.pointerId===prior.id||e.timeStamp-prior.when<110))return
  const d=button.dataset
  if(d.page){B.Reader.open(d.page);return}
  if(d.hour||d.weather){setSky(d.hour,d.weather);return}
  if(d.destination!=null){
   const dest=V.homes[+d.destination]
   if(dest){hush();if(N.dist(dest,M.player)<.2)flyTo(false);else if(!M.go(dest))toast('这边暂时走不过去，试试地图直达。')}
   return
  }
  if(d.outing){B.Outing?.command(d.outing);return}
  if(d.choice!=null){answer(d.choice);return}
  if(d.act){interact(d.act);return}
  if(!d.do)return
  switch(d.do){
   case 'in':zoom(1.19);break
   case 'out':zoom(1/1.19);break
   case 'centre':flyTo(false);break
   case 'fit':flyTo(!(flight?.wide??atFit()));break
   case 'sky':foldSky($('skyPicker').hidden,e.detail===0);return
   case 'foldSky':foldSky(false,true);return
   case 'sound':sound();break
   case 'skate':M.boardToggle();break
   case 'jump':M.requestJump();break
   case 'stop':M.cancel();break
   case 'hush':hush();break
   case 'quiet':dismiss();break
  }
  if(e.detail>0&&e.pointerType!=='touch')$('street').focus({preventScroll:true})
 })
 document.addEventListener('keydown',e=>{
  if(S.paused||!S.started||e.altKey||e.ctrlKey||e.metaKey)return
  if(!S.opening&&e.code==='KeyP')B.Reader.open('passport')
  if(!S.opening&&e.key==='?')B.Reader.open('help')
  if(!S.opening&&!e.repeat&&['+','=','-'].includes(e.key))zoom(e.key==='-'?1/1.19:1.19)
 })
 cameraGestures();built=true;townChanged(S.town);resize();refresh()
}
function ready(){
 if(!built||shown)return
 shown=true;townChanged(S.town)
 if(!O.state.greeted&&!B.params.has('stop')&&!B.params.has('city')&&!B.params.has('work')&&!B.params.has('card')&&!B.params.has('p')&&!location.hash){
  helloUntil=S.seconds+6.8;$('welcome').hidden=false;O.state.greeted=true;B.save()
 }
 update()
}
function hush(){if(built)$('welcome').hidden=true;helloUntil=0}
function townChanged(i){
 if(!built||i===lastTown)return
 lastTown=i
 B.q('.tools [data-page="map"]').setAttribute('aria-description','当前位置为'+city(i))
}
let flight=null,fitted=false
const atFit=()=>V.zoom<=V.minZoom+.0001
function resize(){
 if(!built)return
 document.body.classList.toggle('compact',V.mobile);document.body.classList.toggle('less-motion',!!O.reduced)
 if(S.paused)B.Reader?.position()
 else if(!flight&&fitted&&!atFit()){V.zoom=V.minZoom;V.lens()}
 buttons()
}
function homeView(){
 flight=null
 V.zoom=1;V.reset(M.player);V.lens();V.cull(true);V.update(0);V.draw();buttons();update()
}
function buttons(){
 if(!built)return
 fitted=atFit()
 const all=flight?.wide??fitted
 B.q('[data-do="out"]').disabled=fitted&&all
 const fit=B.q('[data-do="fit"]')
 const name=all?'回到街景':'看四城全景'
 if(fit.title!==name||!fit.firstElementChild){fit.title=name;fit.setAttribute('aria-label',name);fit.innerHTML=svg(all?'shrink':'full')}
 B.q('[data-do="in"]').disabled=!flight&&(V.zoom||1)>=1.835
}
// Interpolate magnification, not projected pixels. The existing lens owns
// framing, the fixed viewing direction and the extra space around a bicycle.
function flyTo(wide){
 if(S.opening||S.paused)return
 hush()
 if(O.reduced){if(wide)zoom(V.minZoom/V.zoom);else homeView();return}
 const from=V.zoom,span=Math.abs(Math.log((wide?V.minZoom:1)/from))
 flight={wide,from,elapsed:0,prev:0,duration:clamp(.31+.405*Math.sqrt(span),.31,1.08)}
 buttons()
}
function advanceLens(dt){
 if(!flight||S.paused||dt<=0)return
 const f=flight,to=f.wide?V.minZoom:1
 const t=O.reduced?1:min(1,(f.elapsed+=min(dt,.067))/f.duration)
 const k=t*t*(3-2*t)
 V.zoom=t===1?to:f.from*Math.pow(to/f.from,k)
 if(!f.wide&&!B.Outing?.active&&!M.trip?.bike){
  // Re-centre without displacing the player or overriding a moving ride.
  const p=M.picture||M.player,a=(k-f.prev)/(1-f.prev)
  V.buffer.x+=(p.x-V.buffer.x)*a;V.buffer.z+=(p.z-V.buffer.z)*a;V.buffer.y*=1-a
 }
 f.prev=k;V.lens()
 if(t===1){flight=null;buttons()}
}
function zoom(factor){
 if(S.opening||S.paused)return
 if(flight){flight=null;buttons()}
 const next=clamp((V.zoom||1)*factor,V.minZoom,1.84)
 if(Math.abs((V.zoom||1)-next)<.0001)return
 V.zoom=next;hush();V.lens();buttons()
 // The animation loop already draws the changed lens on the next frame.
 // A frozen test preview has no such loop.
 if(B.test&&B.params.has('freeze')){V.cull(true);V.update(0);V.draw();update()}
}
function cameraGestures(){
 const surface=$('street'),tips=new Map()
 let pinching=false,base=0,ratio=1,frame=0
 function resizeBy(f){
  ratio*=f
  if(!frame)frame=requestAnimationFrame(()=>{const by=ratio;ratio=1;frame=0;zoom(by)})
 }
 const span=()=>{const [a,b]=tips.values();return max(12,hypot(a.x-b.x,a.y-b.y))}
 surface.addEventListener('wheel',e=>{
  if(S.paused||S.opening||e.metaKey||e.shiftKey||Math.abs(e.deltaX)>Math.abs(e.deltaY))return
  e.preventDefault()
  if(B.App?.wheelTail(e))return
  resizeBy(Math.exp(-clamp(e.deltaY*(e.deltaMode?16:1),-245,245)*(e.ctrlKey?.014:.0026)))
 },{passive:false})
 // Only fingers on the street join the pinch. The right-hand action
 // buttons remain independent while the other thumb steers.
 surface.addEventListener('pointerdown',e=>{
  if(e.pointerType!=='touch'||S.paused||S.opening)return
  tips.set(e.pointerId,{x:e.clientX,y:e.clientY})
  if(tips.size===2){
   pinching=true;base=span()
   M.stick.x=M.stick.y=0;releaseStick()
   surface.setPointerCapture(e.pointerId)
   e.stopImmediatePropagation()
  }
 },true)
 surface.addEventListener('pointermove',e=>{
  const tip=tips.get(e.pointerId)
  if(!tip)return
  tip.x=e.clientX;tip.y=e.clientY
  if(!pinching)return
  e.stopImmediatePropagation()
  if(tips.size===2&&!S.paused){const d=span();resizeBy((d/base)**2.06);base=d}
 },true)
 function up(e){
  if(!tips.delete(e.pointerId))return
  if(pinching&&e.type==='pointerup')e.stopImmediatePropagation()
  if(!tips.size)pinching=false
  else if(tips.size===2)base=span()
 }
 for(const k of ['pointerup','pointercancel','lostpointercapture'])surface.addEventListener(k,up,true)
 addEventListener('blur',()=>{tips.clear();pinching=false})
}
function refresh(){
 if(!built)return
 const n=O.stamps.length
 $('counter').textContent=n+' / 11';$('booklet').setAttribute('aria-label','打开护照，已盖 '+n+' 枚章，共 11 枚')
 for(const b of B.all('[data-do="sound"]')){
   b.innerHTML=svg(S.silent?'mute':'audio')+(b.id==='mixToggle'?(S.silent?'打开声音':'静音'):'')
   b.title=S.silent?'打开声音':'静音';b.setAttribute('aria-label',b.title);b.setAttribute('aria-pressed',String(!S.silent))
 }
 for(const {st,marker} of marks)marker.classList.toggle('read',!!O.stamps.includes(addr(st.id)?.page))
}
let toggling=false
async function sound(){
 if(toggling)return
 toggling=true
 try{const ok=await B.Audio.toggle();if(!ok)toast('声音还没打开，再点一次试试。')
 else if(!S.paused&&!S.silent)toast('声音已打开 · 可在「？」里分别调节音量。',2250)}finally{toggling=false;refresh()}
}
function showStick(entry){
 const el=$('stick');el.hidden=false
 el.style.left=entry.x+'px';el.style.top=entry.y+'px'
 el.firstElementChild.style.transform=`translate(${M.stick.x*38}px,${M.stick.y*38}px)`
}
function releaseStick(){if(built)$('stick').hidden=true}
function destination(target,points){
 if(!built)return
 if(target)hush();else arriving=null
 aim=target;$('footmark').hidden=!target
 const chip=$('routeChip');chip.hidden=!target||N.dist(M.player,target)<12
 if(!chip.hidden){
  const to=stops.find(q=>N.dist(q,target)<.1)
  $('routeText').textContent=to?'去'+addr(to.id).title:'去'+city(N.city(target))
 }
}
function bridgeHere(){
 const p=M.player
 if(p.cycle>.01||M.route.length||p.ride>.01)return
 for(const b of ports)if(N.dist(p,b)<2.55&&N.straight(p,b))return b
}
// Local +Z looks forward. Face a person's actual standing point, a prop
// pivot, or the relevant facade instead of giving every arrival one yaw.
const vendors={A03:'aunt',H02:'cook',H12:'fruit',X07:'tea',X06:'paper'}
const glance={A01:[-12.5,57.3],A02:[-5.6,58.078],A04:[-21,59],A05:[-1,67.99],A06:[11,69.465],A07:[25,62],H01:[41.32,56.43],H11:[58,69.17],H13:[68.70,67.78],H14:[43,-21],H15:[0,17.5],B01:[117.06,-8.07],B02:[111.62,-14.42],B07:[148,-4.98],X01:[156,17.5],X02:[177.16,49.086],X04:[198.74,40.11],X08:[216.5,63.007]}
function facing(st){
 if(!st?.id)return st?.angle??.492
 const id=st.id,agent=vendors[id]&&B.garden.spots.find(([c,k])=>c===st.city&&k===vendors[id])
 const pet=B.Life?.landmarks?.[id]?.base||P.animal?.[id]
 const at=pet?[pet.x??pet[0],pet.z??pet[1]]:agent?[agent[2],agent[3]]:glance[id]
 return at?Math.atan2(at[0]-st.x,at[1]-st.z):Math.PI
}
let attention=null
function meet(s){
 const a=facing(s),p=M.player
 attention={x:s.x,z:s.z,a,last:S.seconds}
 if(O.reduced&&!p.cycle&&!p.ride&&!p.jump){p.root.rotation.y=p.angle=a;attention=null}
}
function turn(){
 if(B.Outing?.active&&B.Outing.active!=='lake'){attention=null;return}
 if(!attention)return
 const f=attention,p=M.player
 if(M.target||M.action||M.keys.size||p.jump||p.ride||p.cycle||N.dist(p,f)>.08){attention=null;return}
 const da=Math.atan2(Math.sin(f.a-p.angle),Math.cos(f.a-p.angle)),dt=Math.min(.1,S.seconds-f.last)
 f.last=S.seconds
 const step=Math.sign(da)*Math.min(Math.abs(da),dt*7.6)
 p.root.rotation.y=p.angle=p.angle+step
 if(Math.abs(da)<.001)attention=null
}
function focusStop(){
 const a=M.action
 if(a&&!a.exiting)return P.stops[a.id]
 const st=M.nearest()
 if(st||M.target)return st
 return bridgeHere()
}
// The brass window and its small street prompt both open the same comparison.
function windowAt(x,y){
 const display=B.Street?.scenes?.['刻度']
 if(S.town!==3||!display?.visible||V.w>=79||!display.parent.visible)return false
 const pos=V.project(display.position.x,2.113,display.position.z+.319)
 const unit=V.width/V.w
 if(!pos.visible||Math.abs(pos.x-x)>Math.max(18,.91*unit)||Math.abs(pos.y-y)>Math.max(15,.686*unit))return false
 return B.Reader.open('signal')
}
function traceKey(){
 const el=$('window-trace'),sample=B.Street.sample,study=B.Exhibits.experiment()
 if(!el)return
 if(el.cost!==study.lost){
  // The miniature is viewed from the same bank as the actual window.
  el.cost=study.lost
  let path=['','']
  for(let j=0;j<2;j++)for(let i=0;i<17;i++){
   const yes=study.seconds[i][j?'after':'before']
   path[Number(yes)]+='M'+(4+(16-i)*4)+' '+(j*9+10)+'v-'+(yes?7:3)+'h3v'+(yes?7:3)+'Z'
  }
  el.innerHTML='<path fill="#ff935d" d="'+path[0]+'"/><path fill="#8ce8cf" d="'+path[1]+'"/><rect x="0.6" y="1" width="5" height="20" rx="1" stroke="#fffbed" stroke-width="1.25" fill="none"/>'
  el.cell=0
 }
 if(el.cell!==sample.second){
  el.cell=sample.second
  el.lastElementChild.setAttribute('x',3+(17-sample.second)*4)
 }
}
function objectAt(q,x,y){
 let closest=null,best=Infinity
 for(const s of stops){
  if(s.city!==S.town||s.id==='H06')continue
  const at=B.Life?.landmarks?.[s.id]?.base||s
  const d=N.dist(q,at)
  if(d<(s.id==='H01'?1.45:.66)&&d<best){best=d;closest=s}
 }
 return closest
}

const talk={
 A03:['晒笋摊','这边还没晒着，帮我转半圈？',[['turn','好，我来翻'],['close','等会儿来']]],
 H02:['早餐摊','葱包烩刚压好。甜面酱，还是辣酱？',[['sweet','甜面酱'],['hot','辣酱']]],
 H12:['水果铺','挑个顺手的，带在路上吃。',[['small','小的这只'],['big','圆滚滚的']]],
 X07:['灯芯糕','尝一根？猜猜看，甜的还是辣的？',[['yes','甜的'],['spicy','辣的']]],
 X06:['窑湾伞铺','你听，雨停了，伞上还有几滴。',[['fold','把伞收好']]]
}
function chat(c,title,text){line(c,title,text,[],3.62)}
function line(st,title,body,opts=[],duration=6){
 const el=$('speech')
 hush();el.innerHTML=`<div><b>${title}</b><button class="dock-key" aria-label="收起对话" data-do="quiet">${svg('close')}</button></div><p>${body}</p>${opts.length?`<footer>${opts.map(([k,v])=>`<button data-choice="${k}">${v}</button>`).join('')}</footer>`:''}`
 el.hidden=false;note=st;until=S.seconds+duration;S.busy=true;B.Audio.levels()
}
function dismiss(){
 if(!built)return
 if(note?.id==='X06'){B.Life.react('X06',false);B.Currents?.react('X06',false)}
 note=null;S.busy=false;until=0;$('speech').hidden=true;B.Audio.levels();hush()
}
function answer(v){
 if(!note)return
 const s=note,id=s.id
 dismiss()
 if(v==='close'||v==='fold')return
 if(v==='hill'){attention=null;B.Outing?.begin('up');return}
 if(v==='lake'){B.Outing?.begin('lake');return}
 if(v==='lakeWalk'){M.go(P.stops.H14,()=>trigger(P.stops.H14));return}
 if(v==='hb'||v==='hx'){M.goBridge(v,v==='hb'?2:3);return}
 if(['A03','H02','H12','X07'].includes(id)){
   B.Life.react(id,id==='X07'?'confirm':v)
   if(id==='A03')line(s,'晒笋摊','好，剩下的交给太阳。',[],3.7)
   if(id==='H02')line(s,'早餐摊',(v==='hot'?'辣酱':'甜面酱')+'的。捏住底下，酱要流出来的。趁热吃。',[],5)
   if(id==='H12')line(s,'水果铺','去北京，顺着银杏走。去湘潭，就沿着雨廊走。',[['hb','去北京'],['hx','去湘潭']],9)
   if(id==='X07')line(s,'灯芯糕','先甜，后面有一点辣。慢点吃，别掰断了。',[],4)
 }
 
 if(v==='read')B.Reader.open('n3')
 if(v==='go')M.goBridge('ah',1)
}
function interact(code='KeyE'){
 if(!built||S.paused||S.opening)return
 if(B.Outing?.active){B.Outing.key(code);return}
 const s=focusStop()
 if(note){const choices=$('speech').querySelectorAll('[data-choice]');if(choices.length)choices[code==='KeyF'&&choices.length>1?1:0].click();else dismiss();return}
 if(!s){if(!M.target)toast('再靠近一点，或按 M 在地图上选一站。',1900);return}
 if(code==='KeyF'&&s.id==='X02'){B.Reader.open('signal');return}
 if(code==='KeyF'&&B.PausePoints?.can(s.id)){B.PausePoints.play(s.id);return}
 if(code==='KeyF'&&M.action?.id===s.id&&(s.id==='H13'||s.id==='B07'))return
 if(code==='KeyF'&&(s.id==='H05'||s.id==='H06')){B.Reader.open('cube');return}
 trigger(s.id==='H06'?P.stops.H05:s)
}
function trigger(s,direct=false){
 if(!s||S.paused||S.opening)return
 if(s.b){dismiss();M.goBridge(s.b.id,s.to);return}
 if(s.passer){dismiss();B.Life.start(s.id);return}
 const id=s.id,doc=addr(id);if(!doc)return
 hush()
 if(note)dismiss()
 if(M.action&&!M.action.exiting&&M.action.id===id){
   if(id==='H01'&&B.Life.ready(id))B.Reader.open('n3')
   else if(id!=='A03')M.unpose()
   return
 }
 if(!liveProps.has(id)&&direct&&!['A04','H04','B01'].includes(id)&&!doc.page?.startsWith('n')&&N.dist(M.player,s)<.1)direct=false
 if(id==='H04'&&(direct||M.nearest()?.id===id)){
   if(!direct)M.stopPath()
   B.Reader.open(doc.page);return
 }
 if(direct&&!liveProps.has(id)&&(doc.page||more[id])){
   if(N.dist(M.player,s)<2)B.Currents?.react(id,true)
   B.Reader.open(more[id]||doc.page);return
 }
 if(id==='A07'){M.goBridge('ah',1);return}
 if(M.player.jump)return
 if(arriving===id&&M.target)return
 const arrive=()=>{
  arriving=null
  if(S.paused||S.opening)return
  if(['H01','B02','A05','H13','B07'].includes(id)){B.Life.start(id);return}
  if(liveProps.has(id)||['A04','B01','H04'].includes(id))meet(s)
  if(id==='H14'){B.Outing?.begin('lake');return}
  if(id==='H15'){
   line(s,doc.title,doc.body,[['hill','骑上山'],['lakeWalk','先去西湖']],18);return
  }
  if(id==='A06'){
   const placed=B.Terrain.leaf()
   if(placed)B.Audio.fx('drop')
   line(s,doc.title,placed?'竹叶在石头旁边转了个弯。顺着水流，就能找到竹溪桥。':'那片缺了角的竹叶，已经往竹溪桥去了。',[['go','去杭州']],5.6)
   return
  }
  if(talk[id]){
   B.Life.react(id,id==='X06'?true:'offer');B.Currents?.react(id,true)
   line(s,...talk[id],14);return
  }
  if(id==='X04')B.Life.react(id,true)
  B.Currents?.react(id,true)
  if(id==='A02')B.Audio.fx('pop')
  if(id==='H08')B.Audio.fx('clack')
  if(more[id]||doc.page){
   if(id==='B01'){
    proximity={id,until:S.seconds+(O.reduced?0:1.62),page:doc.page}
   }else B.Reader.open(more[id]||doc.page)
   return
  }
  if(id==='H11'){B.Reader.open('moons');return}
  if(id==='X08'||id==='X01'){B.Reader.open(id);return}
  line(s,doc.title,doc.body,[],5.4)
 }
 if(N.dist(M.player,s)<.036&&!M.player.jump&&!M.player.ride&&!M.player.cycle){M.stopPath();arrive()}
 else if(M.go(s,arrive,N.dist(M.player,s)<5))arriving=id
 else toast('这里暂时走不过去，试试地图直达。')
}
function move(el,x,y){
 const pos=`translate3d(${round(x)}px,${round(y)}px,0)`
 if(el.style.transform!==pos)el.style.transform=pos
}
function showAtlas(p,foot){
 // The labels share the orthographic projection with the actual roofs.
 // A camera move during a quick ride must never open the interactive atlas.
 const world=V.baseW/V.zoom>=79&&(!flight||V.zoom<=V.minZoom*1.014)
 if(world!==overview){
  overview=world;document.body.classList.toggle('wide-bay',world)
  if(!flight)buttons()
  if(!world){for(const el of labels)el.hidden=true;$('locate').hidden=true}
 }
 if(!world)return
 const compact=V.mobile,w=compact?54:76,hw=w*.5,m=compact?33:47,halo=$('locate'),fits=[]
 for(let i=0;i<labels.length;i++){
  const el=labels[i],[x,z,h]=anchors[i],q=V.project(x,h,z)
  const active=i===S.town
  if(el.classList.contains('home')!==active)el.classList.toggle('home',active)
  let u=clamp(q.x,hw+6,V.width-hw-6),v=q.y-m*.61
  el.hidden=q.x<-4||q.x>V.width+4||q.y<-3||q.y>V.height+3
  if(el.hidden)continue
  v=clamp(v,compact?82:99,V.height-85)
  const collides=(a,b)=>fits.some(([X,Y])=>Math.abs(a-X)<w+4&&Math.abs(b-Y)<m+9)
  if(collides(u,v))v+=m+10
  if(u>V.width-68-hw&&v>V.height-300)u=V.width-70-hw
  if(u<hw+60&&v>V.height-87)v=V.height-95
  if(Math.abs(foot.x-u)<hw+4&&Math.abs(foot.y-v)<m*.55+4)v-=m
  fits.push([u,v]);move(el,u-hw,v-22)
 }
 halo.hidden=!foot.visible
 if(foot.visible)move(halo,foot.x-6,foot.y-6)
}
function relocate(){
 const p=M.player,foot=V.project(p.x,p.altitude,p.z),head=V.project(p.x,3.545+p.altitude,p.z)
 const visible=[],mob=V.mobile,action=$('actionKey')
 showAtlas(p,foot);showSky()
 const outing=!!B.Outing?.active
 let best=V.w>79||outing?null:focusStop()
 if(best?.id==='H06')best=P.stops.H05
 if(M.route.length&&(!best||N.dist(best,M.target)>.21)||p.jump||p.cycle>.02||p.ride>.02||note||proximity||M.action?.exiting||M.action?.id==='A03')best=null
 const label=best?(B.Life.hint(best.id)||best.act):''
 const extra=best&&B.PausePoints?.can(best.id)||''
 const tag=best?.id+':'+label+':'+extra
 if(verb!==tag){
  verb=tag;current=best
  if(best){
   const combo=best.id==='H05',sit=['A05','H13','B07'].includes(best.id)&&!M.action
   action.innerHTML=`<button data-act="${sit?'KeyF':'KeyE'}"><kbd>${sit?'F':'E'}</kbd>${label}</button>${combo?'<button data-act="KeyF"><kbd>F</kbd>拧魔方</button>':''}${best.id==='X02'?'<button type="button" data-act="KeyF" aria-label="F 逐秒对照两排信号灯"><kbd>F</kbd><svg id="window-trace" viewBox="0 0 75 22" aria-hidden="true"></svg>逐秒对照</button>':''}${extra?`<button data-act="KeyF"><kbd>F</kbd>${extra}</button>`:''}`
   action.hidden=false
  }else action.hidden=true
 }
 if(best){
  if(best.id==='X02')traceKey()
  // Leave signs, faces and shop counters clear. Point to the feet, keeping
  // the full hit area outside the side tools and the two thumb controls.
  const w=action.offsetWidth,h=action.offsetHeight
  const below=foot.y+18+h<=V.height-(mob?76:26)
  const top=below?foot.y+18:max(64,head.y-h-18)
  const edge=top+h>V.height-(mob?332:274)?69:10
  const x=clamp(foot.x-w*.5,10,max(10,V.width-w-edge))
  const tip=round(clamp(foot.x-x,15,w-15))+'px'
  if(action.classList.contains('below')!==below)action.classList.toggle('below',below)
  if(action.style.getPropertyValue('--tip')!==tip)action.style.setProperty('--tip',tip)
  move(action,x,top)
  visible.push([x+w*.5,top+h*.5,w*.5+18,h*.5+17]);hush()
 }
 if(aim){
  const q=V.project(aim.x,.08,aim.z)
  $('footmark').hidden=!q.visible||N.dist(p,aim)<.59
  if(q.visible)move($('footmark'),q.x-12,q.y-7)
 }
 visible.push([head.x,(head.y+foot.y)*.5,mob?29:27,(foot.y-head.y)*.5+10])
 const mainWidth=V.width,mainHeight=V.height
 for(const {st,marker,kind} of marks){
   const d=N.dist(p,st),main=kind==='work'||kind==='mail',side=kind==='bridge'
   let hide=outing||V.w>79||st.city!==S.town||!V.arrived.has(st.city)||best?.id===st.id||note?.id===st.id||d>(main?max(18,V.w*.81):side?19:st.id==='H15'||st.id==='H14'?max(32,V.w*.75):kind==='star'?6.85:11.2)||d<(side?2.69:.72)||S.labels===false
   if(!hide){
    const a=kind==='paw'?B.Life.anchor(st.id):st
    const h=kind==='work'?5.4:kind==='mail'?3.38:kind==='food'?3.95:side?2.86:kind==='paw'?a.y+.69:1.87
    const q=V.project(a.x,h,a.z),x=q.x,y=q.y-12
    hide=!q.visible||y<91||x<25||x>mainWidth-25||y>mainHeight-38||x>mainWidth-(mob?83:87)&&y>mainHeight-(mob?246:257)||x<(mob?202:246)&&y>mainHeight-90||visible.some(([u,v,w,h])=>Math.abs(x-u)<w+20&&Math.abs(y-v)<h+21)
    if(!hide){
      visible.push([x,y,21,22]);move(marker,x-22,y-22)
      const tip=x<97?'l':x>mainWidth-97?'r':'m';if(marker.dataset.tip!==tip)marker.dataset.tip=tip
    }
   }
   if(marker.hidden!==hide)marker.hidden=hide
 }
 if(note){
  const talk=$('speech'),w=talk.offsetWidth,h=talk.offsetHeight
  let x=clamp(foot.x-w*.5,10,V.width-w-10),y=head.y-h-18
  if(y<69&&V.height-foot.y>h+70)y=foot.y+21
  if(y<69&&V.width>w*1.6){x=foot.x>V.width*.5?foot.x-w-42:foot.x+43;y=clamp((foot.y+head.y-h)*.5,65,V.height-h-14)}
  move(talk,x,clamp(y,10,V.height-h-10))
 }
}
function update(){
 if(!built||!shown||S.paused||S.opening)return
 turn()
 const p=M.player
 if(helloUntil&&(S.seconds>helloUntil||S.walked>.61))hush()
 if(note&&(N.dist(note,p)>(note.passer?3.38:2.12)||S.seconds>until))dismiss()
 if(proximity){
  const a=proximity
  if(M.target||N.dist(p,P.stops[a.id])>.3)proximity=null
  else if(S.seconds>a.until){proximity=null;B.Reader.open(a.page);return}
 }
 const type=(p.cycle>.01?'bike':M.manual||p.ride>.01?'board':'walk')+(O.walkOnly?'stop':'')
 if(type!==lastMode){
  lastMode=type
  $('rideKey').setAttribute('aria-pressed',String(type==='board'))
  $('rideKey').querySelector('span').textContent=type==='board'?'下板':type==='bike'?'骑行':'滑板'
  $('rideKey').disabled=!!(p.cycle>.01||O.walkOnly);$('jumpKey').disabled=p.cycle>.01
 }
 relocate()
}
function reading(){flight=null;buttons();foldSky(false);dismiss();proximity=null;B.toast('');$('markers').inert=true}
function returnToStreet(){$('markers').inert=false;buttons();update()}
B.UI={init,ready,chat,skies,weathers,setSky,homeView,advanceLens,update,resize,meet,facing,refresh,zoom,sound,reading,returnToStreet,hush,townChanged,objectAt,windowAt,trigger,interact,showStick,releaseStick,destination,dismiss,get changingView(){return !!flight},get current(){return current}}
})()
