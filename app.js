(()=>{
'use strict'
const {params,settings:O,state:S,$}=Bay
let {Nav:N,View:V,Models:M,plan}=Bay
const pausedPreview=Bay.test&&params.has('freeze')
// The first frame is the same model and orthographic crop that WebGL will
// take over. Keep the cue usable even while the larger street assets arrive.
const earlyDot=!O.reduced&&!location.hash&&!['p','work','card','city','stop'].some(k=>params.has(k))&&document.documentElement
if(earlyDot){
 earlyDot.style.setProperty('--dot-base',17*Math.max(.79,Math.min(1.22,Math.sqrt(Math.min(innerWidth/1220,innerHeight/760))))+'px')
 earlyDot.classList.add('dot-first')
}
function releaseFrame(){
 if(earlyDot){
  earlyDot.classList.remove('dot-first','dot-pressed')
  earlyDot.style.removeProperty('--dot-base')
 }
}
function fail(e){releaseFrame();console.error(e);S.failed=String(e);endInput?.();$('fallback').hidden=false;document.body.classList.remove('opening','dot-waiting');Bay.Audio?.stop()}
// Decode one lightweight district at a time after the first useful frame.
// A requested building always jumps to the front. On metered connections
// keep the previous on-demand behaviour.
function warmStreets(){
 if(navigator.connection?.saveData||S.failed)return
 warmMaterials()
 const base=plan.blocks.map(b=>b.id+(b.far?'-d':''))
 const farTrees=V.plantings.map(e=>e.canopy).filter(Boolean)
 const list=[...new Set([...base,...farTrees])]
 function warm(){
  if(S.failed||!list.length)return
  if(document.hidden){document.addEventListener('visibilitychange',again,{once:true});return}
  if(Bay.Motion?.trip||Bay.Outing?.riding){again();return}
  if(!M.queue.length){
   let id
   while((id=list.shift())&&M.loaded.has(id)){}
   if(!id)return
   M.fetchBlock(id).catch(()=>{}).finally(again)
  }else again()
 }
 function again(){
  if(!list.length)return
  if(window.requestIdleCallback)requestIdleCallback(warm,{timeout:480})
  else setTimeout(warm,72)
 }
 again()
}
// Queue only existing, uncompiled materials. Do not draw, touch the camera,
// request models or wait for GPU compilation on a frame that needs input.
let warming=false
function warmMaterials(){
 const r=V.renderer
 if(warming||pausedPreview||!window.requestIdleCallback||!r?.compileAsync||!r.extensions.has('KHR_parallel_shader_compile'))return
 warming=true
 const queue=[],events=new AbortController()
 let resume=performance.now()+450,prepared=false
 function pause(e){if(e.type!=='pointermove'||e.buttons)resume=performance.now()+640}
 for(const name of ['pointerdown','pointermove','wheel','keydown'])addEventListener(name,pause,{capture:true,passive:true,signal:events.signal})
 function finish(){events.abort()}
 function again(){if(!events.signal.aborted)requestIdleCallback(next)}
 function next(idle){
  if(S.failed){finish();return}
  if(document.hidden){document.addEventListener('visibilitychange',again,{once:true});return}
  const p=Bay.player,m=Bay.Motion
  if((S.opening&&!S.waiting)||S.paused||S.busy||m?.trip||m?.action||m?.keys.size||m?.stick.x||m?.stick.y||p.speed||p.jump||Bay.Outing?.active||Bay.UI?.changingView||performance.now()<resume){
   setTimeout(again,S.paused?1100:220);return
  }
  if(idle.timeRemaining()<4||navigator.scheduling?.isInputPending?.()){setTimeout(again,100);return}
  if(!prepared){
   const seen=new Set(),materials=new Set()
   V.scene.traverse(o=>{
    const mat=o.material
    if(!mat||o.children.length||Array.isArray(mat)||materials.has(mat))return
    materials.add(mat)
    // A representative per family suffices. The renderer still chooses the
    // actual program when a previously unseen material variant is drawn.
    const id=[mat.type,mat.customProgramCacheKey(),mat.side,!!mat.map,!!mat.vertexColors,!!mat.transparent,!!o.isInstancedMesh].join('/')
    if(seen.has(id))return
    seen.add(id)
    if(!r.properties.get(mat).currentProgram)queue.push(o)
   })
   prepared=true;again();return
  }
  while(queue.length){
   const o=queue.shift()
   if(!o.parent||!o.material||o.children.length||Array.isArray(o.material)||r.properties.get(o.material).currentProgram)continue
   try{r.compileAsync(o,V.camera,V.scene).then(again,finish)}catch{finish()}
   return
  }
  finish()
 }
 again()
}
function prepPlayer(){
 let dest=plan.stops[params.get('stop')],where=plan.towns.indexOf(params.get('city'))
 if(where<0)where='ahbx'.indexOf(params.get('city')||'?')
 if(!dest&&where>=0)dest=V.homes[where]
 if(!dest)dest=Bay.Reader?.startStop()
 if(dest?.id)dest={...dest,angle:Bay.UI.facing(dest)}
 // A normal launch always starts with Dot. Only an explicit destination or
 // reduced motion goes directly to the street, even for returning visitors.
 const fast=!!dest||!!Bay.Reader?.entry?.()||O.reduced
 const target=params.has('p')&&+params.get('p')<1?V.homes[0]:dest||V.homes[0],player=Bay.Motion?.init(target)||{...target}
 if(!player.root){const body=YunCharacter.create({scale:1.72});player.root=body.root;player.root.position.set(target.x,0,target.z);player.root.rotation.y=target.angle||.54}
 S.progress=params.has('p')?N.clamp(+params.get('p')||0):(fast?1:0);S.opening=S.progress<1
 S.waiting=S.opening&&!params.has('p')&&!primed
 S.town=N.city(player);Bay.player=player;return player
}
let last=0,rate=1,impulse=0,primed=false,skipPending=false,endInput,lastWheel=-Infinity,lastSpin=0,lastDelivered=-Infinity
// Input is armed before the model bundles load. The first gesture only
// starts the clock. Subsequent strokes add a small, decaying speed change.
function stroke(distance){
 if(!primed){
  primed=true;S.waiting=false
  if(!S.started&&earlyDot)earlyDot.classList.add('dot-pressed')
  document.body?.classList.remove('dot-waiting')
  if(S.started){last=performance.now();warmStreets()}
 }else impulse=Math.min(1,impulse+Math.min(.42,distance*.006))
}
// Compare both event and delivery times. Displaying the first street frame
// can stall delivery, then dispatch the rest of a fling in a tight group.
// Reversals, pinch and new gestures always belong to the map.
function wheelStamp(e){return e?.timeStamp>0?e.timeStamp:performance.now()}
function wheelSpin(e){return (e?.deltaY||0)*(e?.deltaMode?16:1)}
function wheelTail(e){
 const now=wheelStamp(e),spin=wheelSpin(e),delivered=performance.now()
 const fling=Math.abs(spin)>=300&&Math.abs(lastSpin)>=300&&spin*lastSpin>0
 const gap=fling?Math.min(now-lastWheel,delivered-lastDelivered):now-lastWheel
 if(e?.ctrlKey||spin*lastSpin<0||gap>=(fling?760:165)){
  lastWheel=lastDelivered=-Infinity;lastSpin=0;return false
 }
 lastWheel=now;lastSpin=spin;lastDelivered=delivered;return true
}
function watchOpening(){
 const events=new AbortController(),held=new Set()
 const on=(name,fn)=>addEventListener(name,fn,{capture:true,passive:false,signal:events.signal})
 const active=()=>S.opening&&!S.failed&&!S.paused&&!document.hidden&&!params.has('p')&&!O.reduced
 const control=e=>e.target.closest?.('a,button,textarea,input,select,summary,[contenteditable]')
 let drag=null
 function release(reset=false){
  drag=null
  if(reset)held.clear()
  if(S.failed||!S.opening&&!held.size){events.abort();endInput=null}
 }
 on('keydown',e=>{
  const k=e.code
  if(held.has(k)&&e.repeat){e.preventDefault();return}
  if(!S.opening||S.failed||e.defaultPrevented||e.ctrlKey||e.altKey||e.metaKey)return
  if(k==='Escape'){
   e.preventDefault();held.add(k)
   if(S.started)finish()
   else skipPending=true
   return
  }
  if(!active()||control(e)||!['Space','Enter','NumpadEnter','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','KeyW','KeyA','KeyS','KeyD'].includes(k))return
  e.preventDefault();held.add(k)
  if(!e.repeat)stroke(44)
 })
 on('keyup',e=>{held.delete(e.code);if(!S.opening)release()})
 on('wheel',e=>{
  if(!active()||control(e)||e.ctrlKey||e.altKey||e.shiftKey||e.metaKey||!e.deltaY||Math.abs(e.deltaX)>Math.abs(e.deltaY))return
  e.preventDefault();lastWheel=wheelStamp(e);lastSpin=wheelSpin(e);lastDelivered=performance.now()
  stroke(Math.abs(lastSpin))
 })
 on('pointerdown',e=>{
  if(!active()||control(e)||!e.isPrimary||e.button!==0)return
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,threshold:e.pointerType==='mouse'?10:8}
  if(e.target.id==='street'&&e.isTrusted)e.target.setPointerCapture(e.pointerId)
 })
 function move(e){
  if(!drag||drag.id!==e.pointerId||!active())return
  const d=Math.hypot(e.clientX-drag.x,e.clientY-drag.y)
  if(d<drag.threshold)return
  drag.x=e.clientX;drag.y=e.clientY;drag.threshold=2
  stroke(d)
 }
 on('pointermove',move)
 for(const name of ['pointerup','pointercancel','lostpointercapture'])on(name,e=>{
  if(!drag||drag.id!==e.pointerId)return
  // A quick flick can coalesce into a single release sample.
  if(name==='pointerup'&&drag.threshold>2)move(e)
  drag=null
 })
 on('blur',e=>{if(e.target===window)release(true)})
 return release
}
// The opening is longer than the old 170-frame test. Observe full streets
// throughout the visit, with hysteresis so a single model load never drops
// quality. Explicit quality selections belong to the visitor.
let slow=0,steady=0,cooldown=0
function adapt(dt){
 if(O.quality!=='auto'||S.opening||S.paused||document.hidden||Bay.test||dt<=0){
  slow=steady=0
  return
 }
 if(cooldown>0){cooldown-=dt;return}
 if(V.quality){
  slow=Math.max(0,slow+(dt>.027?Math.min(.05,dt):-.034))
  if(slow<.94)return
  V.quality=0;cooldown=8
 }else{
  steady=dt<.021?steady+dt:Math.max(0,steady-.23)
  if(steady<10||Bay.Motion?.trip||V.w>68||Bay.Outing?.active)return
  V.quality=1;cooldown=3
 }
 steady=slow=0
 V.resize()
}
function finish(){
 if(!S.opening)return
 if(!S.started){skipPending=true;return}
 const wasWaiting=S.waiting
 S.progress=1;S.waiting=false;V.finish();endInput?.()
 document.body.classList.remove('opening','dot-waiting')
 if(document.activeElement===$('skip'))$('street').focus({preventScroll:true})
 Bay.Motion?.cancel();V.update(0);V.draw()
 if(wasWaiting)warmStreets()
}
function tick(dt){
 if(S.paused||document.hidden||pausedPreview&&S.frames>0)return
 if(S.waiting){Bay.Dot?.standby(V.renderer,dt);return}
 S.seconds+=dt;S.frames++
 if(S.opening){
  if(!params.has('p')){
   rate+=(1+.245*impulse-rate)*(1-Math.exp(-17*dt))
   impulse*=Math.exp(-3.6*dt)
   S.progress=Math.min(1,S.progress+dt*rate/8.5)
  }
  if(S.progress>=1-1e-9){finish();return}
 }else Bay.Motion?.step(dt)
 V.update(dt);Bay.UI?.update();Bay.Audio?.update(dt);V.draw()
}
function frame(t){
 if(S.failed)return
 const dt=Math.min(.126,Math.max(0,(t-last)*.001));last=t
 try{
  tick(dt)
  adapt(dt)
 }catch(e){fail(e);return}
 requestAnimationFrame(frame)
}
async function main(){
 if(!O.reduced)endInput=watchOpening()
 // This small script is first, so early input survives deferred asset loads.
 if(document.readyState==='loading'){
  await new Promise(resolve=>document.addEventListener('DOMContentLoaded',resolve,{once:true}))
  ;({Nav:N,View:V,Models:M,plan}=Bay)
 }
 if(!V||!window.THREE||!M||!window.MeshoptDecoder)throw Error('街景组件未能打开')
 await Bay.Cast.ready()
 const player=prepPlayer()
 S.frames=0;V.init(player);Bay.Scenery?.prepare();Bay.Life?.welcomeSpace?.(player);V.bootstrap(S.town,S.opening)
 const focus=plan.blocks.filter(e=>e.city===S.town).sort((a,b)=>N.dist(a,player)-N.dist(b,player))[0]
 if(S.opening)document.body.classList.add('opening')
 else {document.body.classList.remove('opening');endInput?.()}
 Bay.Motion?.listen();Bay.UI?.init()
 const resize=()=>{V.resize();V.draw();Bay.UI?.update()}
 addEventListener('resize',resize)
 $('skip').onclick=finish
 $('street').addEventListener('webglcontextlost',e=>{e.preventDefault();S.paused=true;V.remember();fail('显卡暂时停止响应。')})
 const cancel=()=>{
  endInput?.(true);lastWheel=lastDelivered=-Infinity;lastSpin=0;impulse=0;rate=1
  Bay.Motion?.cancel();V.remember()
 }
 addEventListener('blur',cancel);addEventListener('pagehide',cancel)
 // A history restore resumes the current document. Ignore time spent frozen.
 addEventListener('pageshow',e=>{if(e.persisted)last=performance.now()})
 document.addEventListener('visibilitychange',()=>{last=performance.now();if(document.hidden)cancel();Bay.Audio?.visibility()})
 await Promise.all([M.fetchBlock(focus.id,true),Bay.Terrain.field.image?null:new Promise(r=>{const i=setInterval(()=>{if(Bay.Terrain.field.image||Date.now()-start>1800){clearInterval(i);r()}},10);const start=Date.now()})])
 V.cull(true);V.update(0);V.draw();S.started=true
 const pendingGesture=S.waiting
 if(pendingGesture)document.body.classList.add('dot-waiting')
 releaseFrame()
 if(skipPending&&S.opening)finish()
 else if(!S.opening)Bay.UI?.ready()
 Bay.Reader?.launch()
 last=performance.now();requestAnimationFrame(frame)
 ;if(window.requestIdleCallback)requestIdleCallback(N.prepare,{timeout:1650});else setTimeout(N.prepare,10)
 if(!pendingGesture)warmStreets()
 else if(!navigator.connection?.saveData)warmMaterials()
}
Bay.App={finish,tick,wheelTail}
main().catch(fail)
})()
