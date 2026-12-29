/* 北京 · 一封信过拐角。One command may contain two independently checked moves. */
(() => {
'use strict'
const EXAMPLE='FLGFRTRFP', ROUTE='FGLFRTRFP', LATE='FGFLRTRFP'
const LABEL={F:'前进 1',T:'前进 2',L:'左转',R:'右转',G:'夹取',P:'放下'}
const STEPS={F:745,T:647,L:526,R:526,G:828,P:882}
const DIR=[[1,0],[0,1],[-1,0],[0,-1]], FACE=['朝右','朝下','朝左','朝上']
const TAU=Math.PI*2, quarter=Math.PI/2
const clamp=t=>Math.max(0,Math.min(1,t))
const mix=(a,b,t)=>a+(b-a)*t
function rise(a,b,t){ t=clamp((t-a)/(b-a)); return t*t*(3-2*t) }
const cardinal=n=>((n%4)+4)%4
const cell=s=>'ABCD'[s.x]+(s.z+1)
const origin=()=>({x:0,z:1,turn:0,mail:false,sent:false,distance:0,path:[[0,1]]})
const forward=op=>op==='F'||op==='T'
function attempt(s,op){
 const d=cardinal(s.turn),next={...s}
 function reject(kind,text){return {kind,text,at:cell(s)}}
 if(forward(op)){
  const [dx,dz]=DIR[d],x=s.x+dx,z=s.z+dz
  if(x<0||x>3||z<0||z>2)return reject('edge','这一步要开出桌面了。')
  if(x===2&&z===1)return reject('tool','前面是工具箱。换个地方转弯？')
  next.x=x;next.z=z;next.distance++;next.path=[...s.path,[x,z]]
 }else if(op==='L'||op==='R'){
  next.turn+=op==='L'?-1:1
 }else if(op==='G'){
  if(s.x!==1||s.z!==1||s.mail||s.sent)return reject('tray','信在 B2，停在信封旁再夹。')
  if(d!==0)return reject('face','信在'+['','左手边','身后','右手边'][d]+'。先朝着信把它夹住，再转弯。')
  next.mail=true
 }else if(op==='P'){
  if(!s.mail)return reject('empty','手里还没拿到信。')
  if(s.x!==3||s.z!==1||d!==1)return reject('pouch','邮袋在 D2，看看它旁边的小箭头。')
  next.sent=true;next.mail=false
 }
 return {next}
}
const unfinished=s=>({kind:'last',text:'信还没进邮袋。看看最后一步。',at:cell(s)})
function reorder(list,from,to){
 const copy=[...list]
 copy.splice(to,0,...copy.splice(from,1))
 return copy
}
/* The wheels share the straight-line travel and subtract the local yaw arc.
   Before an empty turn the B2 letter descends under the clear inset. */
function pose(s,motion,t){
 const op=motion?.op,end=motion?.next||s,u=rise(0,1,t)
 const startTray=!s.mail&&!s.sent&&cardinal(s.turn)===0
 const endTray=!end.mail&&!end.sent&&cardinal(end.turn)===0
 const turn=op==='L'||op==='R'
 let tray=Number(startTray),slide=u
 if(turn){
  const lower=startTray&&!endTray,raise=!startTray&&endTray
  if(lower)tray=1-rise(0,.2,t)
  if(raise)tray=rise(.8,1,t)
  slide=rise(lower?.2:0,raise?.8:1,t)
 }
 const x=mix(s.x,end.x,u),z=mix(s.z,end.z,u)
 const angle=mix(s.turn,end.turn,slide)*quarter,distance=mix(s.distance,end.distance,u)
 let grip=s.mail?1:0,height=.237,attached=s.mail
 let letterY=s.mail?.237:.034,visible=!s.sent
 if(op==='G'){
  grip=rise(.28,.49,t)
  height=.237-.203*rise(.02,.32,t)+.203*rise(.53,.95,t)
  attached=t>=.52
  tray=1-rise(.65,1,t)
  letterY=attached?height:.034
 }else if(op==='P'){
  height=.237-.2*rise(.05,.36,t)+.2*rise(.64,.98,t)
  grip=1-rise(.35,.53,t)
  letterY=t<.49?height:.037-.18*rise(.49,.81,t)
  visible=t<.8
 }
 if(!attached)letterY-=.074*(1-tray)
 const arm=angle,mailX=attached?x+.289*Math.cos(arm):1.289,mailZ=attached?z+.289*Math.sin(arm):1
 return {x,z,angle,distance,grip,height,tray,mailX,mailZ,mailY:letterY,mailAngle:attached?arm:0,visible,
  path:s.path,growing:forward(op)?u:0,heading:forward(op)?angle:0}
}
// The model and interpreter can be exercised by an offline Node test, without any browser.
if(typeof window==='undefined'&&typeof module==='object'){
 module.exports={EXAMPLE,ROUTE,LATE,LABEL,STEPS,origin,attempt,pose,cell,unfinished,reorder,cardinal,makeStage}
 return
}
const B=window.Bay
if(!B)return
let active=null
const small=()=>B.settings?.reduced??window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
const sound=name=>B.Audio?.fx?.(name)
const words=code=>[...code].map(k=>LABEL[k]).join('，')
const symbols={
 play:'M7 4l13 8-13 8z',pause:'M8 5v14M16 5v14',step:'M5 5l10 7-10 7zM19 5v14',
 reset:'M4 12a8 8 0 1 0 2-5M4 3v6h6',
 close:'M5 9l7 7 7-7',next:'M4 12h15m-6-6 6 6-6 6',
 order:'M8 6h12M8 12h12M8 18h12M4 6h.2M4 12h.2M4 18h.2',
 hint:'M9 16c0-2-3.5-3.5-3.5-7.3a6.5 6.5 0 0 1 13 0C18.5 12.5 15 14 15 16zM10 20h4',
 F:'M12 20V4M5 11l7-7 7 7',T:'M12 21V11M6 17l6-6 6 6M6 9l6-6 6 6',
 L:'M19 20v-7a5 5 0 0 0-5-5H4m5-5L4 8l5 5',R:'M5 20v-7a5 5 0 0 1 5-5h10m-5-5 5 5-5 5',
 G:'M3 5h18v14H3zM3 6l9 7 9-7',P:'M4 13v6h16v-6M12 3v11m-5-5 5 5 5-5',
 check:'M4 12l5 5L20 6',warning:'M12 4l10 16H2zM12 10v4M12 17h.1',
 pen:'M4 20l4-1L20 7l-3-3L5 16zM14 7l3 3'
}
const icon=k=>'<svg class="robot-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="'+symbols[k]+'"/></svg>'
const button=(action,title,kind='',pic='')=>'<button type="button" class="robot-key '+kind+'" data-rdo="'+action+'">'+(pic?icon(pic):'')+'<span>'+title+'</span></button>'
const px=x=>83+100*x,py=z=>77+82*z
/* A light schematic is also a complete, interactive fallback when WebGL is unavailable. */
function boardHTML(){
 const cells=Array.from({length:12},(_,i)=>{
  const x=px(i%4),y=py(Math.floor(i/4))
  return '<rect x="'+(x-49)+'" y="'+(y-40)+'" width="98" height="80" rx="2" fill="'+((i+Math.floor(i/4))%2?'#27675b':'#327364')+'"/>'
 }).join('')
 const letters=['A','B','C','D'].map((a,i)=>'<text x="'+px(i)+'" y="31">'+a+'</text>').join('')
 const numbers=[1,2,3].map((a,i)=>'<text x="20.5" y="'+(py(i)+5)+'">'+a+'</text>').join('')
 return [
 '<div class="robot-field" role="img" aria-label="四列三行。A2 小车，B2 向右取信，C2 工具箱挡路，D2 向下投进邮袋。">',
 '<canvas aria-hidden="true"></canvas>',
 '<svg class="robot-map" viewBox="0 0 466 330" aria-hidden="true">',
 '<g class="robot-plan" stroke="none"><rect x="9" y="16" width="448" height="295" rx="12" fill="#1b453b"/>',
 '<rect x="32" y="35" width="402" height="248" fill="#adc4a3" stroke="#ddb86d" stroke-width="2"/>',cells,
 '<path d="M83 159H181" stroke="#fdf9db" stroke-width="5" stroke-dasharray="8 6"/>',
 '<path class="robot-ink" fill="none" stroke="#ffe9a4" stroke-width="5"/>',
 '<g transform="translate(283 159)"><rect x="-38" y="-25" width="76" height="48" rx="5" fill="#9d3926"/><rect x="-38" y="-28" width="76" height="37" rx="4" fill="#f7783c"/>',
 '<path d="M-16 -10v-7h32v7" stroke="#243d37" fill="none" stroke-width="7"/><path d="M-24 5v12M24 5v12" stroke="#f9ce78" stroke-width="8"/></g>',
 '<g transform="translate(383 172)"><path d="M-30-23Q0-34 30-23L36 14Q40 24 21 24H-23Q-40 24-35 9Z" fill="#dc9647"/>',
 '<rect x="-29" y="0" width="58" height="18" rx="9" fill="#172921"/><rect x="-15" y="-23" width="30" height="16" fill="#fff0ce"/><path d="M-14-22 0-12 14-22" fill="none" stroke="#9d3926" stroke-width="2"/></g>',
 '<path d="M203 180v15l14-7.5zM414 158h15l-7.5 14z" fill="#ffe18e"/>',
 '<g class="robot-plan-car" transform="translate(83 159)"><rect x="-33" y="-25" width="45" height="50" rx="6" fill="#192e31"/>',
 '<rect x="-36" y="-19" width="50" height="38" rx="6" fill="#fff0ce" stroke="#e76942" stroke-width="3"/><path d="M-23-11v22L-7 0z" fill="#dc502b"/>',
 '<rect x="-1" y="-13" width="11" height="26" rx="4" fill="#182e2b"/><path d="M4-8v4M4 4v4" stroke="#91ede2" stroke-width="4"/>',
 '<path class="robot-plan-jaws" d="M14-19h23M14 19h23" stroke="#edb85f" stroke-width="5"/></g>',
 '<g class="robot-plan-mail" transform="translate(212 159)"><rect x="-12" y="-14" width="24" height="28" rx="2" fill="#fff8e2"/><path d="M10-14-2 0 10 14" stroke="#a65432" fill="none" stroke-width="2"/><circle cx="-2" cy="0" r="4" fill="#dc502b"/></g></g>',
 '<g class="robot-coords">',letters,numbers,'</g>',
 '<g class="robot-alert" style="display:none"><rect x="-46" y="-38" width="92" height="76" rx="8" fill="none" stroke="#ffce76" stroke-width="3"/>',
 '<path class="robot-stripes" d="M-38 35l6-8m8 8 6-8m8 8 6-8m8 8 6-8m8 8 6-8m8 8 6-8" stroke-width="5" stroke="#ffcb6e"/></g>',
 '<g class="robot-seal" transform="translate(383 241) rotate(-11)" style="display:none"><circle r="32" stroke="#ffe196" stroke-width="2.5" fill="#155847"/>',
 '<circle r="27" stroke="#ffe196" stroke-width="1" stroke-dasharray="3 2" fill="none"/><path d="M-9-13l6 6L8-18M-8 19H8" stroke="#ffe196" stroke-width="2"/>',
 '<text text-anchor="middle" y="12" fill="#fff0bc" font-size="16" font-weight="800">送达</text></g>',
 '</svg></div>'].join('')
}

/* Every visible 3D part, including the guide line and turning points, is authored in Blender. */
function makeStage(T,Cast,low){
 const scene=new T.Scene(),car=new T.Group()
 const camera=new T.OrthographicCamera(-2.33,2.33,1.65,-1.65,4,16)
 const az=Math.sqrt(1-.82*.82)
 camera.position.set(0,8.2-.06/az,az*10)
 camera.lookAt(0,-.06/az,0)
 camera.updateMatrixWorld()
 const sky=new T.HemisphereLight(0xfff9eb,0xf1d8c1,1.73)
 const sun=new T.DirectionalLight(0xfff2d6,2.41),bounce=new T.DirectionalLight(0xd7eefe,.41)
 sun.position.set(-3.5,6.8,-3.3);bounce.position.set(3,2,4)
 sun.castShadow=true
 Object.assign(sun.shadow.camera,{left:-2.92,right:2.92,top:2.92,bottom:-2.92,near:3,far:13})
 sun.shadow.camera.updateProjectionMatrix()
 sun.shadow.bias=-.00028;sun.shadow.normalBias=.0022
 sun.shadow.mapSize.setScalar(low?512:1024)
 scene.add(sky,sun,sun.target,bounce,car)
 const buffers=new Map()
 const enamel=new T.MeshPhongMaterial({vertexColors:true,specular:0x353332,shininess:38,side:T.DoubleSide})
 const matte=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
 const glass=new T.MeshBasicMaterial({vertexColors:true,transparent:true,opacity:.27,depthWrite:false,side:T.DoubleSide})
 function attach(key,parent=scene,mat=matte,casts=true){
  const name='rb'+key
  // Own the buffers for this short-lived renderer. The shared Cast catalogue survives closing.
  if(!buffers.has(name))buffers.set(name,Cast.library.get(name).clone())
  const mesh=new T.Mesh(buffers.get(name),mat)
  mesh.name=name
  mesh.castShadow=casts;mesh.receiveShadow=true;parent.add(mesh)
  if(parent===scene)mesh.position.fromArray(mesh.geometry.userData.pivot)
  return mesh
 }
 attach('Bench',scene,matte,false);attach('Case',scene,enamel);attach('Pouch')
 const tray=attach('Tray'),lid=attach('Glass',scene,glass,false),mail=attach('Mail')
 attach('Cart',car,enamel)
 const halves=[-1,1].map(sign=>{
  const tyres=[-.21,.021].map(x=>{
   const mesh=attach('Wheel',car)
   mesh.position.set(x,.116,.242*sign)
   return mesh
  })
  return {sign,tyres,jaw:attach(sign<0?'JawNear':'JawFar',car,enamel)}
 })
 const routes=Array.from({length:5},()=>({
  line:attach('Trail',scene,matte,false),dot:attach('Knot',scene,matte,false)
 }))
 function set(p){
  car.position.set(p.x-1.5,0,p.z-1)
  car.rotation.y=-p.angle
  for(const {sign,jaw,tyres} of halves){
   for(const wheel of tyres)wheel.rotation.z=-(p.distance-.242*sign*p.angle)/.115
   jaw.position.set(0,p.height,sign*mix(.245,.2085,p.grip))
  }
  tray.position.y=-.074*(1-p.tray)
  lid.position.x=-.211-.375*rise(0,.25,p.tray)
  lid.visible=p.tray<.25
  mail.visible=p.visible
  mail.position.set(p.mailX-1.5,p.mailY,p.mailZ-1);mail.rotation.y=-p.mailAngle
  for(let i=0;i<routes.length;i++){
   const {line,dot}=routes[i],a=p.path[i],b=p.path[i+1]
   const f=b?1:a?p.growing:0
   line.visible=f>.001
   dot.visible=!!b
   if(!line.visible)continue
   line.position.set(a[0]-1.5,0,a[1]-1)
   line.rotation.y=b?-Math.atan2(b[1]-a[1],b[0]-a[0]):-p.heading
   line.scale.x=f
   if(b)dot.position.set(b[0]-1.5,0,b[1]-1)
  }
 }
 function dispose(){
  for(const geo of buffers.values())geo.dispose()
  enamel.dispose();matte.dispose();glass.dispose();sun.shadow.dispose()
  scene.clear()
 }
 return {scene,camera,set,dispose}
}
function display(host,events){
 const $=s=>host.querySelector('.robot-'+s)
 const board=$('field'),canvas=board.querySelector('canvas'),alert=$('alert'),stripes=$('stripes'),seal=$('seal')
 const sketch=$('plan'),bot=$('plan-car'),letter=$('plan-mail'),jaws=$('plan-jaws'),ink=$('ink')
 let renderer,stage,observer,width=0,last=pose(origin(),null,0),ended=false
 const low=B.settings?.quality==='low'||B.View?.quality===0||(navigator.deviceMemory||8)<=2
 function frame(p){
  last=p
  if(renderer&&stage){
   stage.set(p);renderer.render(stage.scene,stage.camera)
   return
  }
  const translate=(x,z,a)=>'translate('+px(x)+' '+py(z)+') rotate('+a*360/TAU+')'
  bot.setAttribute('transform',translate(p.x,p.z,p.angle))
  jaws.setAttribute('transform','scale(1 '+(1-p.grip*.19)+')')
  letter.setAttribute('transform',translate(p.mailX,p.mailZ,p.mailAngle))
  letter.style.display=p.visible?'':'none'
  ink.setAttribute('d','M'+p.path.map(([x,z])=>px(x)+' '+py(z)).join('L')+'L'+px(p.x)+' '+py(p.z))
 }
 function flags(s,failure){
  const tool=failure?.kind==='tool'
  alert.style.display=failure?'':'none'
  stripes.style.display=tool?'':'none'
  if(failure)alert.setAttribute('transform','translate('+px(tool?2:s.x)+' '+py(tool?1:s.z)+')')
  seal.style.display=s.sent?'':'none'
  board.setAttribute('aria-label','四列三行。小车在 '+cell(s)+' '+FACE[cardinal(s.turn)]+'，'+(s.sent?'已投递。':s.mail?'已夹信。':'信在 B2，朝右夹取。')+'C2 是工具箱，D2 朝下放信。')
 }
 function resize(){
  if(!renderer||ended)return
  const w=Math.max(1,Math.round(board.getBoundingClientRect().width))
  if(w===width)return
  width=w
  renderer.setPixelRatio(Math.min(Math.max(1.25,window.devicePixelRatio||1),low?1.25:2.25))
  renderer.setSize(w,Math.round(w*330/466),false)
  frame(last)
 }
 function shutdown(lost){
  observer?.disconnect()
  stage?.dispose();stage=null
  renderer?.dispose()
  if(!lost)renderer?.forceContextLoss()
  renderer=null
  sketch.style.display='';canvas.style.visibility='hidden'
  if(!ended)frame(last)
 }
 async function mount(){
  if(!window.THREE||!B.Cast)return
  try{
   if(!B.Cast.library.has('rbBench'))await B.load('assets/rig-robot.js')
   await B.Cast.ready()
   if(ended||!B.Cast.library.has('rbBench'))return
   const opts={alpha:true,antialias:true,powerPreference:'low-power',stencil:false}
   const context=canvas.getContext('webgl2',opts)||canvas.getContext('webgl',opts)
   if(!context)return
   const T=window.THREE
   stage=makeStage(T,B.Cast,low)
   renderer=new T.WebGLRenderer({canvas,context,...opts})
   renderer.outputColorSpace=T.SRGBColorSpace;renderer.setClearColor(0,0)
   renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap
   resize()
   canvas.style.visibility='visible';sketch.style.display='none'
   events(canvas,'webglcontextlost',()=>shutdown(true))
   if(window.ResizeObserver){
    observer=new ResizeObserver(resize);observer.observe(board)
   }else events(window,'resize',resize)
  }catch(error){
   if(!ended){shutdown(false);if(B.test)console.warn('赛台已切换到平面图',error)}
  }
 }
 frame(last);mount()
 return {frame,flags,dispose(){ended=true;shutdown(false)}}
}

function panel(){
 const choices=button('earlier','拿到信就左转','robot-choice','L')+button('later','再走一格左转','robot-choice','L')
 const tiles=Array.from({length:9},(_,i)=>'<button type="button" class="robot-tile" data-index="'+i+'"><span class="robot-number">'+(i+1)+'</span><span class="robot-descr"></span></button>').join('')
 return [
 '<div class="robot-head"><h3>一封信过拐角</h3>',button('close','收起赛台','robot-plain','close'),'</div>',
 '<div class="robot-book"><div class="robot-view">',
 boardHTML(),
 '<div class="robot-meter"><span class="robot-loc"></span><span class="robot-letter"></span><span class="robot-progress"></span></div>',
 '<div class="robot-note" role="status" aria-atomic="true"></div>',
 '<div class="robot-repair" hidden>',button('fix','提前一格','robot-solid','L'),button('home','从头看','robot-plain','reset'),'</div>',
 '</div><div class="robot-console">',
 '<div class="robot-question"><h4>在哪一格转弯？</h4><p>到 B2 夹信，绕过工具箱，把信送进 D2 的邮袋。</p>',choices,'</div>',
 '<div class="robot-program" hidden>',
 '<div class="robot-run">',button('run','运行','robot-solid','play'),button('step','单步','','step'),button('pause','暂停','','pause'),'</div>',
 '<div class="robot-try">',button('edit','自己排一次','robot-edit','pen'),button('sequence','看动作顺序','robot-plain','order'),'</div>',
 '<div class="robot-tape" hidden><p class="robot-tips"></p>',
 '<div class="robot-tiles" role="group" aria-label="九块指令。按回车选中，左右键移动，回车放下，Esc 取消。">',tiles,'</div>',
 '<div class="robot-extras"><div class="robot-secondary">',button('restart','再来一次','robot-plain','reset'),button('restore','还原示例','robot-plain'),'</div>',
 '<div class="robot-coach">',button('hint','给一点提示','robot-plain','hint'),button('solution','看一条走法','robot-plain','order'),'</div>',
 '<div class="robot-hint" hidden>在 B2 朝右夹取，在 D2 朝下放信。左右转都是原地转 90°。</div>',
 '<div class="robot-answer" hidden><p>'+words(ROUTE)+'。</p>',button('use','按这条排','robot-plain','check'),'</div>',
 '</div></div></div></div></div>',
 '<div class="robot-foot">',button('choose','重选转弯时机','robot-plain','reset'),
 '<span class="robot-caption">原创桌面演示</span>',button('read','直接看作品','robot-plain','next'),'</div>',
 '<span class="robot-live" role="status" aria-atomic="true"></span>'
 ].join('')
}
function create(el,options){
 const outer=document.createElement('section')
 outer.className='robot-bench'
 outer.setAttribute('aria-label','一封信过拐角，原创桌面演示')
 outer.innerHTML=panel()
 el.replaceChildren(outer)
 const $=s=>outer.querySelector('.robot-'+s),key=s=>outer.querySelector('[data-rdo="'+s+'"]')
 const tile=[...outer.querySelectorAll('.robot-tile')],grid=$('tiles')
 const handlers=new AbortController()
 const listen=(obj,name,fn)=>obj.addEventListener(name,fn,{signal:handlers.signal})
 const board=display(outer,listen)
 let mode='choice',code=[...ROUTE],late=false,showSequence=false,hint=false,answer=false
 let state=origin(),cursor=0,inner=0,motion=null,progress=0,one=false,raf=0,prev=0
 let phase='idle',failure=null,disposed=false,autopause=false
 let marked=null,press=null,ghost=null,suppressUntil=0
 const isLive=()=>phase==='run'||phase==='pause'
 const play=()=>phase==='run'
 const teach=()=>mode==='demo'
 const edit=()=>mode==='edit'
 const after=()=>phase==='error'||phase==='done'
 const announce=text=>{$('live').textContent=text}
 const focus=(node,stay=true)=>node?.focus({preventScroll:stay})
 const fire=()=>{if(play()&&!disposed&&!raf)raf=requestAnimationFrame(frame)}
 function draw(){
  const t=small()&&motion&&progress<1?0:progress
  board.frame(pose(state,motion,t))
 }
 function badge(note){
  const error=phase==='error',done=phase==='done'
  const title=cell(state)+'　'+FACE[cardinal(state.turn)]
  $('loc').textContent=title
  $('letter').innerHTML=icon(done?'check':'G')+(done?'已投递':state.mail?'已夹信':'空夹爪')
  const step=phase==='done'||phase==='wait'?cursor:Math.min(cursor+1,9)
  $('progress').textContent=mode==='choice'?'':phase==='idle'?'共 9 步':'第 '+step+' 步 · '+LABEL[code[step-1]]
  const line=$('note')
  line.hidden=mode==='choice'
  if(line.hidden)return
  let text=note
  if(!text){
   if(error)text=teach()&&late?'前面是工具箱。把左转提前一格试试？':failure.text
   else if(done)text=edit()?'到了。刚才这条路，是你排出来的。':'送到了。车头拐过去以后，信也得拿稳。'
   else if(phase==='idle')text=edit()?'先运行看看，找出第一处要改的地方。':'从 A2 出发，先到 B2 取信。'
   else if(phase==='pause')text='已暂停。可以继续，也可以只走完这一步。'
   else if(phase==='wait')text='小车停在 '+cell(state)+'，'+FACE[cardinal(state.turn)]+'。下一步'+LABEL[code[cursor]]+'。'
   else text=teach()?(late?'再走一格左转':'拿到信就左转'):'小车正按你的顺序送信。'
  }
  line.dataset.kind=error?'error':done?'done':''
  if(line.dataset.copy!==text){
   line.dataset.copy=text
   line.replaceChildren()
   if(error||done){
    line.insertAdjacentHTML('beforeend',icon(error?'warning':'check'))
   }
   line.append(document.createTextNode(text))
  }
 }
 function blocks(){
  const current=after()?Math.min(8,cursor):phase==='wait'?cursor-1:isLive()?cursor:-1
  for(let i=0;i<9;i++){
   const button=tile[i],op=code[i],picked=marked?.at===i
   const hot=current===i,error=hot&&!!failure
   if(button.dataset.op!==op){
    button.dataset.op=op
    button.querySelector('.robot-descr').innerHTML=icon(op)+'<span>'+LABEL[op]+'</span>'
   }
   button.classList.toggle('robot-current',hot)
   button.classList.toggle('robot-wrong',error)
   button.classList.toggle('robot-past',i<cursor&&!error)
   button.classList.toggle('robot-picked',picked)
   if(hot)button.setAttribute('aria-current','step');else button.removeAttribute('aria-current')
   button.setAttribute('aria-pressed',String(picked))
   button.setAttribute('aria-label','第 '+(i+1)+' 步，'+LABEL[op]+(error?'，在 '+cell(state)+' 停下':'')+(picked?'，已选中，可用左右键移动':''))
   button.disabled=play()||!edit()
   button.dataset.edge=marked&&!picked&&(!ghost||press?.to===i)?(i<marked.at?'before':'after'):''
  }
  if(edit()){
   $('tips').textContent=marked?
    '选中「'+LABEL[code[marked.at]]+'」。点缝插入，或按左右键移动。':
    '拖动换位，或点一块再点缝。键盘用回车选中。'
  }else $('tips').textContent='每次转弯都是原地转 90°。'
 }
 function ui(note){
  if(disposed)return
  outer.dataset.mode=mode
  outer.dataset.phase=phase
  $('question').hidden=mode!=='choice'
  $('program').hidden=mode==='choice'
  $('repair').hidden=!(phase==='error'&&late&&teach())
  $('try').hidden=!teach()
  $('tape').hidden=!(edit()||showSequence)
  $('extras').hidden=!edit()
  $('hint').hidden=!hint;$('answer').hidden=!answer
  key('choose').hidden=mode==='choice'
  $('caption').hidden=mode!=='choice'
  key('run').disabled=play()
  key('step').disabled=play()
  key('pause').disabled=!isLive()
  key('pause').innerHTML=phase==='pause'?icon('play')+'<span>继续</span>':icon('pause')+'<span>暂停</span>'
  key('sequence').setAttribute('aria-expanded',String(showSequence))
  key('sequence').querySelector('span').textContent=showSequence?'收起顺序':'看动作顺序'
  key('hint').setAttribute('aria-expanded',String(hint))
  key('hint').querySelector('span').textContent=hint?'收起提示':'给一点提示'
  key('solution').setAttribute('aria-expanded',String(answer))
  key('solution').querySelector('span').textContent=answer?'收起走法':'看一条走法'
  $('run').classList.toggle('robot-blocked',!$('repair').hidden)
  badge(note)
  if(!$('tape').hidden)blocks()
  board.flags(state,failure);draw()
 }
 function halt(){
  if(raf)cancelAnimationFrame(raf)
  raf=prev=0
 }
 function reset(){
  halt();phase='idle';one=autopause=false
  state=origin();motion=null;progress=cursor=inner=0;failure=null
 }
 function loadMode(next,program,lateTurn=false){
  dropPress()
  marked=null;reset();mode=next;code=[...program];late=lateTurn
  showSequence=answer=hint=false
  ui()
 }
 function stop(problem){
  halt()
  const atPause=document.activeElement===key('pause')
  phase=problem?'error':'done';failure=problem
  ui()
  if(atPause)focus(teach()?(problem?key('fix'):key('edit')):key('run'))
  sound(problem?'paper':'stamp')
  if(!problem)options.onComplete?.()
 }
 function prepare(){
  if(cursor>=code.length){stop(unfinished(state));return}
  const op=code[cursor],check=attempt(state,op)
  if(check.kind){stop(check);return}
  motion={op,next:check.next}
  progress=0
  ui();fire()
 }
 function frame(now){
  raf=0
  if(disposed||!play()||!motion)return
  if(!prev)prev=now
  const dt=Math.max(0,Math.min(96,now-prev))
  prev=now
  progress=clamp(progress+dt/(small()?235:STEPS[motion.op]))
  if(progress<1){if(!small())draw();fire();return}
  const op=motion.op
  state=motion.next;motion=null;progress=0
  if(op==='G')sound('click')
  // Stop before the second cell if it is obstructed, even in single-step mode.
  if(op==='T'&&!inner){inner=1;prepare();return}
  cursor++;inner=0
  if(state.sent){stop(null);return}
  if(cursor>=code.length){stop(unfinished(state));return}
  if(one){
   const atPause=document.activeElement===key('pause')
   halt();phase='wait';ui()
   if(atPause)focus(key('step'))
  }else prepare()
 }
 function run(single=false,fromHere=false){
  if(disposed||play()||mode==='choice')return
  endMark(false)
  if(!fromHere&&(!single||after()))reset()
  const resume=phase==='pause'&&motion
  phase='run';autopause=false;one=single;prev=0
  if(resume){ui();fire()}else prepare()
  if(play())focus(key('pause'))
 }
 function pause(byTab=false){
  if(!byTab)autopause=false
  if(!play()||disposed)return false
  autopause=byTab;halt();phase='pause';ui();return true
 }
 function resume(){
  if(phase!=='pause'||disposed)return false
  autopause=false;phase='run';prev=0;ui();fire();return true
 }

 // Stable buttons retain keyboard focus while their commands change slots.
 function select(index){
  marked={at:index,source:index,was:code.slice()}
  blocks()
  focus(tile[index])
  announce(LABEL[code[index]]+'，第 '+(index+1)+' 步。左右键移动，回车放下，Esc 取消。')
 }
 function preview(to){
  if(!marked||to<0||to>=9||to===marked.at)return false
  code=reorder(code,marked.at,to)
  marked.at=to;blocks()
  focus(tile[to])
  announce(LABEL[code[to]]+'，已移到第 '+(to+1)+' 步，共 9 步。')
  return true
 }
 function endMark(putFocus=true){
  dropPress()
  if(!marked)return
  const {at,was,source}=marked,changed=code.join('')!==was.join('')
  marked=null
  if(changed){
   reset();hint=answer=false
   ui('顺序改好了。小车已回到 A2。')
   sound('click')
  }else ui()
  if(putFocus)focus(tile[at])
  announce(LABEL[code[at]]+'，'+(source===at?'留在':'已移到')+'第 '+(at+1)+' 步，共 9 步。')
 }
 function cancelEdit(){
  if(disposed||(!marked&&!press))return false
  dropPress()
  if(marked){
   code=marked.was
   const i=marked.source
   marked=null;ui()
   focus(tile[i]);announce('已取消移动，'+LABEL[code[i]]+'仍在第 '+(i+1)+' 步。')
  }
  return true
 }
 function dropPress(){
  if(ghost){ghost.remove();ghost=null;suppressUntil=performance.now()+350}
  if(!press)return
  const {pointer,index}=press
  press=null
  outer.classList.remove('robot-drag')
  const node=tile[index]
  if(node.hasPointerCapture?.(pointer))node.releasePointerCapture(pointer)
 }
 function locate(x,y){
  // A gap after the source is numbered one higher until the old tile is removed.
  const boxes=tile.map(t=>t.getBoundingClientRect()),first=boxes[0],last=boxes[8]
  if(x<first.left-24||x>last.right+24||y<first.top-21||y>last.bottom+21)return -1
  let nearest=0,score=Infinity
  for(let i=0;i<9;i++){
   const b=boxes[i],next=boxes[i+1]
   if(i%3!==2&&x>b.right&&x<next.left&&y>=b.top&&y<=b.bottom){
    return i<marked.at?i+1:i
   }
   const d=(x-b.left-b.width/2)**2+(y-b.top-b.height/2)**2
   if(d<score){nearest=i;score=d}
  }
  return nearest
 }
 function pointStart(e){
  const node=e.target.closest('[data-index]')
  if(!node||!edit()||play()||press||e.button!==0||e.isPrimary===false)return
  suppressUntil=0
  const index=Number(node.dataset.index),rect=node.getBoundingClientRect()
  press={index,x:e.clientX,y:e.clientY,pointer:e.pointerId,to:index,offsetX:e.clientX-rect.left,offsetY:e.clientY-rect.top}
  try{node.setPointerCapture(e.pointerId)}catch{}
 }
 function pointMove(e){
  if(!press||press.pointer!==e.pointerId)return
  const {index,x,y,offsetX,offsetY}=press
  if(!ghost){
   if(Math.hypot(e.clientX-x,e.clientY-y)<6)return
   if(marked&&marked.at!==index){
    code=marked.was;marked=null;blocks()
   }
   if(!marked)select(index)
   const original=tile[index],box=original.getBoundingClientRect()
   ghost=original.cloneNode(true)
   ghost.className='robot-tile robot-ghost'
   ghost.removeAttribute('data-index');ghost.removeAttribute('aria-current')
   ghost.setAttribute('aria-hidden','true');ghost.tabIndex=-1
   ghost.style.width=box.width+'px';ghost.style.height=box.height+'px'
   outer.classList.add('robot-drag');outer.append(ghost)
   blocks()
  }
  e.preventDefault()
  const bounds=outer.getBoundingClientRect()
  ghost.style.transform='translate('+(e.clientX-bounds.left-offsetX)+'px,'+(e.clientY-bounds.top-offsetY-7)+'px) rotate(-3deg)'
  const to=locate(e.clientX,e.clientY)
  if(press.to!==to){press.to=to;blocks()}
 }
 function pointEnd(e){
  if(!press||press.pointer!==e.pointerId)return
  if(!ghost){dropPress();return}
  e.preventDefault()
  const to=locate(e.clientX,e.clientY)
  if(to<0){cancelEdit();return}
  preview(to);endMark()
 }
 function close(action){
  const handle=action==='read'?(options.onRead||options.onClose):options.onClose
  dispose()
  handle?.()
 }
 function act(action){
  if(action==='close'||action==='read'){close(action);return}
  if(marked)endMark(false)
  switch(action){
   case 'earlier':case 'later':
    loadMode('demo',action==='later'?LATE:ROUTE,action==='later')
    run();break
   case 'fix':
    // Reuse B2, the already closed gripper and the first two completed commands.
    if(teach()&&late&&failure?.kind==='tool'){
     code=[...ROUTE];late=false;failure=null
     run(false,true)
    }
    break
   case 'home':case 'choose':loadMode('choice',ROUTE);focus(key('earlier'));break
   case 'edit':case 'restore':
    loadMode('edit',EXAMPLE);focus(key('run'));break
   case 'run':run();break
   case 'step':run(true);break
   case 'pause':if(play())pause();else resume();break
   case 'restart':reset();ui('小车和信都回到了起点。');focus(key('run'));break
   case 'sequence':showSequence=!showSequence;ui();break
   case 'hint':hint=!hint;ui();break
   case 'solution':answer=!answer;ui();break
   case 'use':
    loadMode('edit',ROUTE);ui('九步已经排好。可以单步看车头朝哪儿。');focus(key('run'));break
  }
 }
 function click(e){
  if(disposed||e.detail&&performance.now()<suppressUntil&&grid.contains(e.target))return
  const command=e.target.closest('[data-rdo]')
  if(command&&!command.disabled){act(command.dataset.rdo);return}
  if(!edit()||play()||!grid.contains(e.target))return
  const node=e.target.closest('[data-index]')
  if(!marked){
   if(node)select(Number(node.dataset.index))
  }else{
   const to=node?Number(node.dataset.index):locate(e.clientX,e.clientY)
   if(to>=0){preview(to);endMark()}
  }
 }
 function keydown(e){
  if(e.defaultPrevented||disposed)return
  if(e.key==='Escape'){
   e.preventDefault();e.stopPropagation()
   if(!cancelEdit())close('close')
   return
  }
  if(!edit()||play()||!e.target.closest('[data-index]'))return
  const index=Number(e.target.closest('[data-index]').dataset.index)
  if(['ArrowLeft','ArrowRight','ArrowDown','ArrowUp'].includes(e.key)){
   e.preventDefault();e.stopPropagation()
   const delta=({ArrowLeft:-1,ArrowRight:1,ArrowDown:3,ArrowUp:-3})[e.key]
   const to=(marked?.at??index)+delta
   if(marked)preview(to)
   else if(to>=0&&to<9)focus(tile[to])
  }
  if(e.key==='Enter'||e.key===' '){
   e.preventDefault();e.stopPropagation()
   if(e.repeat)return
   if(marked){
    if(marked.at!==index)preview(index)
    endMark()
   }else select(index)
  }
 }
 listen(outer,'click',click)
 listen(outer,'keydown',keydown)
 listen(grid,'pointerdown',pointStart)
 listen(grid,'pointermove',pointMove)
 listen(grid,'pointerup',pointEnd)
 listen(grid,'pointercancel',cancelEdit)
 listen(grid,'lostpointercapture',e=>{if(press?.pointer===e.pointerId)cancelEdit()})
 listen(window,'blur',()=>{if(press)cancelEdit()})
 listen(document,'visibilitychange',()=>{
  if(document.hidden){if(press)cancelEdit();pause(true)}
  else if(autopause)resume()
 })
 function dispose(){
  if(disposed)return
  disposed=true;halt();dropPress()
  handlers.abort();board.dispose();outer.remove()
  if(active===api)active=null
 }
 const api={pause,resume,cancelEdit,dispose}
 if(B.test)api.inspect=()=>({mode,phase,step:cursor,cell:cell(state),turn:state.turn,mail:state.mail,sent:state.sent,progress,
  code:code.join(''),selection:marked?.at??null,error:failure?.kind||null,render:$('plan').style.display==='none'?'3d':'map'})
 ui()
 return api
}
B.Robot={
 mount(el,options={}){
  if(!el?.replaceChildren)throw new TypeError('需要放置赛台的容器')
  active?.dispose()
  active=create(el,options)
  return active
 },
 dispose(){active?.dispose()},
 pause(){return active?.pause()??false},
 resume(){return active?.resume()??false},
 cancelEdit(){return active?.cancelEdit()??false}
}
if(B.test)B.Robot.inspect=()=>active?.inspect?.()||null
})()

