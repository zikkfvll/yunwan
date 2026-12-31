(()=>{
'use strict'
const {params,settings:O,state:S,$}=Bay
let {Nav:N,View:V,Models:M,plan}=Bay
const pausedPreview=Bay.test&&params.has('freeze')
// The first frame is the same model and orthographic crop that WebGL will
// take over. Keep the cue usable even while the larger street assets arrive.
const {earlyDot}=Bay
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
let streetsScheduled=false
function warmStreets(){
 if(streetsScheduled||S.failed||M.metered)return
 streetsScheduled=true
 const base=plan.blocks.map(b=>b.id+(b.far?'-d':''))
 const farTrees=V.plantings.map(e=>e.canopy).filter(Boolean)
 const list=[...new Set([...base,...farTrees])]
 // On the web, overlap a handful of requests while decoding just one
 // background model. The real queue and the look-ahead share Bay.load.
 // Never initiate a distant download during a journey or on a slow link.
 if(M.pipeline){
  const preload=list.slice()
  function feed(){
   if(!preload.length||S.failed)return
   if(document.hidden){document.addEventListener('visibilitychange',feed,{once:true});return}
   if(Bay.Motion?.trip||Bay.Outing?.riding||Bay.UI?.changingView){setTimeout(feed,480);return}
   let id
   while((id=preload.shift())&&M.loaded.has(id)){}
   if(id)Bay.load('blocks/'+id+'.js','low').catch(()=>{}).finally(feed)
  }
  for(let i=0;i<3;i++)feed()
 }
 let next=0
 // Prepare far pages off the visible graph. A busy network, animation
 // or phone gesture can always interrupt at a page boundary.
 function prime(slice){
  if(S.failed||next>=base.length)return
  if(document.hidden){document.addEventListener('visibilitychange',request,{once:true});return}
  if(Bay.Motion?.trip||S.paused||Bay.UI?.changingView||Bay.Outing?.active){
   setTimeout(request,360);return
  }
  if(!slice.didTimeout&&slice.timeRemaining()<3||navigator.scheduling?.isInputPending?.()){setTimeout(request,30);return}
  const id=base[next]
  if(!M.loaded.has(id)&&!M.failed.has(id)){setTimeout(request,90);return}
  next++
  try{M.primeBlock(id)}catch{}
  request()
 }
 function request(){
  if(next>=base.length)return
  if(window.requestIdleCallback)requestIdleCallback(prime,{timeout:360})
  else setTimeout(()=>prime({timeRemaining:()=>5}),32)
 }
 request()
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
// A direct link (or a skipped opening) has no paper sequence in which
// to grow the hillside. A long ride can bring it into the sun frustum
// before it enters the viewport, so use short gaps between frames.
let hillsideQueued=false
function warmHillside(){
 const field=Bay.TeaFields,r=V.renderer
 if(pausedPreview||!field?.root||field.ready||hillsideQueued)return
 hillsideQueued=true
 const idle=window.requestIdleCallback?f=>requestIdleCallback(f,{timeout:115}):
  f=>setTimeout(()=>f({timeRemaining:()=>6}),15)
 function again(){idle(slice)}
 function slice(room){
  if(S.failed||field.ready)return
  if(field.pending){setTimeout(again,42);return}
  if(document.hidden){document.addEventListener('visibilitychange',again,{once:true});return}
  if(!room.didTimeout&&room.timeRemaining()<2){again();return}
  const end=performance.now()+Math.max(1,Math.min(3.2,room.timeRemaining()-1))
  do{
   if(field.prepare()){
    // The four meshes share the active scene lights. Submit the new
    // programs without rendering the hillside or waiting for GPU linking.
    if(!field.root.visible&&r.compile&&!Bay.Motion?.trip)r.compile(field.root,V.camera,V.scene)
    return
   }
  }while(performance.now()<end&&!navigator.scheduling?.isInputPending?.())
  again()
 }
 again()
}
function textures(){
 return [...Bay.Terrain.maps,...Object.values(Bay.Climate.uniforms)
  .map(q=>q.value).filter(v=>v?.isTexture&&v.image?.data?.byteLength>600000)]
}
// Direct links have no drawing sequence in which to prepare the street.
// Submit visible materials together, leaving the driver free to link
// programs in parallel. These proxies do not own scene resources.
async function primeMirror(){
 const r=V.renderer
 if(!r.compileAsync||!Bay.Terrain?.mirrorMaterials)return
 const target=new THREE.WebGLRenderTarget(1,1,{depthBuffer:false})
 const pending=[],instances=[],saved=r.getRenderTarget()
 try{
  try{
   r.setRenderTarget(target)
   Bay.Terrain.mirrorMaterials((mesh,instanced,pass)=>{
    if(instanced){
     mesh=new THREE.InstancedMesh(mesh.geometry,mesh.material,1)
     instances.push(mesh)
    }
    pending.push(r.compileAsync(mesh,V.camera,pass))
   })
  }finally{r.setRenderTarget(saved)}
  await Promise.all(pending)
 }finally{
  for(const mesh of instances)mesh.dispose()
  target.dispose()
 }
}
async function primeView(){
 const r=V.renderer
 if(!r.compileAsync||!r.initTexture)return
 const mats=new Map(),proxies=[],depths=new Set()
 const linear=new THREE.WebGLRenderTarget(1,1,{depthBuffer:false})
 // Compile in short submissions. Preserve the environment and the
 // actual lights, without walking every street for each material group.
 const lightPass=Object.create(V.scene),dayPass=Object.create(V.scene)
 lightPass.fog=null
 const defaults=new Map()
 let treeFront=false
 function shadow(batch,o,instance=false){
  if(!o?.isMesh||!o.castShadow||!V.renderer.shadowMap.enabled)return
  let material=o.customDepthMaterial
  if(!material){
   const face=o.material.side
   const side=o.material.shadowSide??(face===THREE.FrontSide?THREE.BackSide:face===THREE.BackSide?THREE.FrontSide:face)
   if(!defaults.has(side))defaults.set(side,new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking,side}))
   material=defaults.get(side)
  }
  const key=[material.customProgramCacheKey(),material.side,instance||!!o.isInstancedMesh,!!o.isSkinnedMesh,!!o.morphTargetInfluences].join('/')
  if(depths.has(key))return
  depths.add(key)
  if(instance){
   const mesh=new THREE.InstancedMesh(o.geometry,material,1)
   proxies.push(mesh);batch.children.push(mesh)
  }else batch.children.push(Object.assign(Object.create(o),{material,children:[]}))
 }
 const matrix=new THREE.Matrix4().multiplyMatrices(V.camera.projectionMatrix,V.camera.matrixWorldInverse)
 const clip=new THREE.Frustum().setFromProjectionMatrix(matrix)
 async function collect(){
  const batch=new THREE.Group(),casters=new THREE.Group(),lights=[]
  V.scene.updateMatrixWorld()
  function visit(o,instance=false,prioritise=false){
   const mat=o?.material
   if(!mat||!mat.visible||!o.geometry||Array.isArray(mat))return
   const flag=o.isSkinnedMesh?8:o.instanceColor?4:instance||o.isInstancedMesh?2:o.morphTargetInfluences?16:1
   const prior=mats.get(mat)||0
   if((prior&flag)||!prioritise&&o.frustumCulled&&!clip.intersectsObject(o))return
   mats.set(mat,prior|flag)
   if(instance){
    const proxy=new THREE.InstancedMesh(o.geometry,mat,1)
    proxies.push(proxy);batch.children.push(proxy)
   }else{
    batch.children.push(Object.assign(Object.create(o),{children:[]}))
    if(!o.isInstancedMesh&&!o.morphTargetInfluences&&(mat===Bay.Cast.cloth||M.isFixture(o)))visit(o,true)
   }
  }
  V.scene.traverseVisible(o=>{if(o.isLight)lights.push(o)})
  // The direct path can see moving traffic, river craft, street
  // fixtures and new material variants before the first idle pass.
  // Link against their actual geometry without attaching distant pages.
  const water=Bay.Aviary?.waterShadow,dove=water?.material
  V.scene.traverse(o=>{
   if(!o.isMesh&&!o.isLine&&!o.isPoints)return
   // The nine water and post receivers share one shader. Keep any
   // visible ones. The sunlight pass below primes one hidden receiver
   // when needed, and skips the entire family after dark.
   if(!o.visible&&dove&&o.material?.vertexShader===dove.vertexShader&&o.material.fragmentShader===dove.fragmentShader)return
   visit(o,false,true)
   shadow(casters,o)
   if(M.isFixture(o))shadow(casters,o,true)
  })
  // The first click can unfold either vehicle before an idle callback
  // runs. Link their two programs in parallel with the first street.
  Bay.player?.vehicle?.root?.traverse(o=>visit(o,false,true))
  visit(Bay.Climate?.prepareCycle?.(),false,true)
  // A dove can cross the waterfront before the idle queue reaches it.
  // The water and post use one program, even on a direct street arrival.
  if(V.sun.intensity>0){
   visit(water,false,true)
   // Prepare just the bird receiver. Keep the far crowd on its own
   // schedule so its geometry is sampled at the same point in the walk.
   visit(Bay.Life?.prepareBird?.(),false,true)
  }
  // The lens can expose the tea slope while the bicycle is unfolding.
  // Take an already prepared worker parcel only. Never wait for it.
  const field=Bay.TeaFields
  if(field?.root&&!field.ready&&Bay.Scenery?.stats?.tea==='ready')field.prepare()
  if(field?.ready&&!field.root.visible)field.root.traverse(o=>visit(o,false,true))
  // A tree may enter either pass alone or as part of a grove. Prepare
  // its foreground cutaway too, before the rider takes the first step.
  for(const e of V.plantings)if(e.root.visible&&e.page?.visible){
   const body=e.page.children[0]
   visit(body,false,true);visit(body,true,true);shadow(casters,body,true)
   if(!treeFront&&e.canopy){
    treeFront=true;M.previewFront(e.page,true,o=>visit(o,false,true))
   }
  }
  // The first crowns can arrive over a slow link after the initial
  // view. Prepare the same foliage, cutout and shadow programs using
  // the real material factory. No vertices, draw or extra request.
  if(!treeFront&&V.plantings.some(e=>e.canopy&&e.need)){
   const page=M.make({key:'',geometry:new THREE.BufferGeometry(),signs:[]},1)
   const body=page.children[0]
   visit(body,false,true);visit(body,true,true)
   shadow(casters,body);shadow(casters,body,true)
   M.previewFront(page,true,o=>visit(o,false,true))
   treeFront=true
  }
  const pending=[]
  dayPass.children=lightPass.children=lights
  function* submit(){
   for(const src of [batch,casters]){
    const depth=src===casters
    for(let i=0;i<src.children.length;i+=5){
     const part=new THREE.Group()
     part.children=src.children.slice(i,i+5)
     const saved=r.getRenderTarget()
     try{
      if(depth)r.setRenderTarget(linear)
      pending.push(r.compileAsync(part,V.camera,depth?lightPass:dayPass))
     }finally{if(depth)r.setRenderTarget(saved)}
     yield
    }
   }
  }
  await assemble(submit())
  return Promise.all(pending)
 }
 try{
  const loaded=M.loaded.size,first=collect()
  // Incoming geometry may need a second material variant. Submit it
  // while the driver is still compiling the original set.
  const spacing=new Promise(resolve=>setTimeout(resolve,24))
  // Give nearby geometry up to 41 ms beyond the existing 24 ms while
  // the driver links the first batch. Late arrivals use normal streaming.
  if(!M.metered){
   // Only join requests already made by the lens. No new downloads and
   // no queue reordering, even if several trees share the same mesh.
   const incoming=new Set()
   for(const e of M.instances)if(e.need&&!e.page&&!M.failed.has(e.need))incoming.add(e.need)
   if(incoming.size){
    const ready=Promise.allSettled(Array.from(incoming,id=>M.fetchBlock(id)))
    await Promise.race([ready,new Promise(resolve=>setTimeout(resolve,65))])
   }
  }
  await spacing
  // Newly attached facades can uncover the stall steam, tree silhouettes
  // and the Xiangtan window. Reconcile those dependencies without taking
  // a simulation step, before the second batch chooses visible materials.
  if(M.loaded.size!==loaded)V.update(0)
  const pending=M.loaded.size
  await Promise.all([first,collect()])
  if(M.loaded.size!==pending){
   V.update(0);await collect()
  }
  // Populate the real scene's render state with the same light list.
  // In r160 the first shadow pass reads this state before setupLights.
  // The empty group contributes no new materials and draws no pixels.
  r.compile(new THREE.Group(),V.camera,V.scene)
  // Resolve the linked programs in short batches before the first
  // street. Keep diagnostics on, even on a direct phone visit.
  function* bindings(){
   for(const p of [...r.info.programs])if(p.program&&p.isReady?.()){
    p.getUniforms();p.getAttributes()
    yield
   }
  }
  await assemble(bindings())
  await assemble(firstBuffers(r,clip))
 }finally{linear.dispose();for(const mesh of proxies)mesh.dispose()}
}
// For direct arrivals, upload large geometry and the nearest labels
// before the first colour pass. Each invisible mesh shares the original
// BufferGeometry. No pixel is drawn and no shadow state crosses a yield.
function* firstBuffers(r,clip){
 const pages=new Set(),maps=new Set()
 V.scene.traverseVisible(o=>{
  const g=o.geometry,m=o.material
  if(!o.isMesh||!g||!m||o.frustumCulled&&!clip.intersectsObject(o))return
  if(g.attributes.position?.count>3000)pages.add(g)
  if(m.map?.image&&m.map.isTexture&&!m.map.isRenderTargetTexture)maps.add(m.map)
 })
 const mat=new THREE.MeshBasicMaterial({visible:false})
 const proxy=new THREE.Group()
 let left=pages.size
 for(const g of pages){
  const mesh=new THREE.Mesh(g,mat);mesh.frustumCulled=false
  proxy.add(mesh)
  if(--left&&proxy.children.length<12&&g.attributes.position.count<80000)continue
  const auto=r.autoClear,reset=r.info.autoReset,dirty=r.shadowMap.needsUpdate
  try{
   r.autoClear=r.info.autoReset=r.shadowMap.needsUpdate=false
   r.render(proxy,V.camera)
  }finally{r.autoClear=auto;r.info.autoReset=reset;r.shadowMap.needsUpdate=dirty}
  proxy.clear()
  yield
 }
 for(const map of maps){r.initTexture(map);yield}
}
// Upload before linking. A large texture copy during parallel linking can
// force the GPU queue to drain and hold up the whole first frame.
function* uploadMaps(){
 for(const tex of textures())if(tex?.image){
  V.renderer.initTexture(tex)
  yield
 }
}
// Each program is compiled with the same lights and defines it will use
// on the street. No mock render, readback, second camera or invisible draw.
// Queue one small job per idle slice, in the order the town becomes visible.
let warming=false,secondLook=null
function warmMaterials(){
 const r=V.renderer
 if(warming||pausedPreview||!r?.compile)return
 warming=true
 const materials=new Map(),programs=new Set(),queue=[],events=new AbortController()
 // Warming the rider, the next street and the spray first also benefits
 // visitors who arrived through a direct link or skipped the construction.
 const direct=!S.opening,known=new Set(),warmingUp=[],seenGPU=new Set()
 const asyncLink=r.extensions.has('KHR_parallel_shader_compile')
 function remember(o,instance,id){
  const props=r.properties.get(o.material),program=props.currentProgram
  if(program&&!!props.skinning===!!o.isSkinnedMesh&&!!props.morphTargets===!!o.morphTargetInfluences&&!!props.instancing===(instance||!!o.isInstancedMesh)&&!!props.instancingColor===!!o.instanceColor)known.add(id)
 }
 function reflect(){
  const program=warmingUp[0]
  if(!program||!program.isReady())return
  warmingUp.shift()
  // This walks already linked attribute tables during a gap between frames.
  // Keep the engine's shader diagnostics enabled.
  program.getUniforms();program.getAttributes()
 }
 let resume=0,passes=0,prepared=false,alternate=false,preparingTea=!!S.opening
 let crowns=false,facades=false,panels=!!S.opening,weather=true
 // A shadow pass has street lights but no fog. Use the same program
 // variant as the renderer without changing the real scene's haze.
 const samples=new THREE.Group(),depths=new Set(),lightPass=Object.create(V.scene)
 const mirrors=new WeakMap()
 const plainDepth=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking,side:THREE.DoubleSide})
 lightPass.fog=null
 // A tiny private target picks the depth pass's linear colour encoding,
 // even if the first sun map has not been allocated by the paper yet.
 const linear=new THREE.WebGLRenderTarget(1,1,{depthBuffer:false})
 function preview(o){samples.add(o);collect(o)}
 function depth(o,instance=false){
  let mat=o?.customDepthMaterial
  if(!mat&&o.material?.side===THREE.DoubleSide)mat=plainDepth
  if(!mat||!o.castShadow)return
  const key=mat.customProgramCacheKey()+'/'+instance+'/'+!!o.morphTargetInfluences
  if(depths.has(key))return
  depths.add(key)
  const mesh=new THREE.Mesh(o.geometry,mat)
  samples.add(mesh);collect(mesh,instance)
 }
 const idle=window.requestIdleCallback?f=>requestIdleCallback(f,{timeout:180}):f=>setTimeout(()=>f({timeRemaining:()=>6}),24)
 function pause(e){if(!S.opening&&(e.type!=='pointermove'||e.buttons))resume=performance.now()+74}
 for(const name of ['pointerdown','pointermove','wheel','keydown'])addEventListener(name,pause,{capture:true,passive:true,signal:events.signal})
 function finish(){events.abort();linear.dispose();secondLook=null;programs.clear();materials.clear();known.clear();seenGPU.clear();warmingUp.length=queue.length=0}
 function again(){if(!events.signal.aborted)idle(next)}
 function collect(o,instance=false){
  const mat=o.material
  if(!mat||Array.isArray(mat)||!o.geometry)return
  const kind=o.isSkinnedMesh?8:o.instanceColor?4:(instance||o.isInstancedMesh)?2:o.morphTargetInfluences?16:1
  const seen=materials.get(mat)||0
  if(seen&kind)return
  materials.set(mat,seen|kind)
  // ShaderMaterial uses its sources as part of the key, even if the hook
  // is the same. A transparent side and a batched tree have different keys.
  const key=mat.customProgramCacheKey()
  const id=[mat.type,key,kind,mat.side,mat.defines&&JSON.stringify(mat.defines),!!mat.map,!!mat.vertexColors,!!mat.transparent,!!mat.forceSinglePass,!!mat.fog,!!mat.toneMapped,!!mat.flatShading,mat.vertexColors&&o.geometry.attributes.color?.itemSize,instance||!!o.isInstancedMesh,!!o.instanceColor,mat.isShaderMaterial?mat.vertexShader+mat.fragmentShader:''].join('/')
  remember(o,instance,id)
  if(programs.has(id))return
  programs.add(id)
  const travel=/rider|longjing|vehicle/.test(key)||/impala|wheel|CAMP/.test(o.name)
  const roadside=direct&&(/boat-local|ways-|tree-front|foliage-shape|fleet-/.test(key)||mat.isMeshPhongMaterial)
  const order=(direct&&travel||roadside||mirrors.has(o)||mat.isMeshDepthMaterial&&kind===1)?-1:/^bay-lambert-.*-finish/.test(key)||mat===Bay.Cast.cloth?0:
   /^(bay-floor|bay-wet-masonry)/.test(key)||mat.isMeshStandardMaterial||mat.isMeshPhongMaterial?1:
   /^(bay-lambert|ways-)|yun-weather/.test(key)||travel?2:3
  queue.push({o,instance,order,id})
 }
 function gather(){
  Bay.Grove?.prepare?.()
  Bay.Climate?.prepareCycle?.()
  V.scene.traverse(o=>{
   // During the drawing, prepare only static attributes already decoded
   // locally. No extra model request and no clipping or LOD change.
   if(!direct&&preparedView&&passes!==1&&!M.metered&&o.isMesh){
    const map=o.material?.map
    if(map?.isCanvasTexture&&map.version===1)M.stageTexture(map)
    M.stageBuffers(o.geometry?.attributes,true,o.geometry?.index)
   }
   collect(o)
   if(M.isFixture(o)){
    collect(o,true)
    if(o.castShadow)depth(o,true)
   }
   if(o.castShadow&&o.isMesh&&!o.isInstancedMesh&&!o.isSkinnedMesh)depth(o)
  })
  if(!passes&&!preparedView&&!direct)Bay.Terrain.mirrorMaterials((o,instance,scene)=>{
   samples.add(o);mirrors.set(o,scene);collect(o,instance)
  })
  if(!facades){
   for(const e of V.buildings.values())if(e.page&&e.building?.fit){
    M.previewFront(e.page,false,preview);facades=true;break
   }
  }
  for(const e of V.plantings)if(e.page){
   const o=e.page.children[0];collect(o,true)
   if(!crowns&&e.canopy){M.previewFront(e.page,true,preview);depth(o,true);crowns=true}
  }
  for(let i=queue.length-1;i>=0;i--)if(known.has(queue[i].id))queue.splice(i,1)
  queue.sort((a,b)=>a.order-b.order)
 }
 function link({o,instance,id}){
  if(!o.parent)return
  remember(o,instance,id);if(known.has(id))return
  // Restrict compilation to this mesh. Never reparent an object being
  // animated or let a group pull all of its descendants into this slice.
  const proxy=instance?new THREE.InstancedMesh(o.geometry,o.material,1):
   o.children.length?Object.assign(Object.create(o),{children:[]}):o
  try{
   if(o.material.isMeshDepthMaterial||mirrors.has(o)){
    const saved=r.getRenderTarget()
    try{r.setRenderTarget(linear);r.compile(proxy,V.camera,mirrors.get(o)||lightPass)}
    finally{r.setRenderTarget(saved)}
   }else r.compile(proxy,V.camera,V.scene)
   const program=r.properties.get(o.material).currentProgram
   if(asyncLink&&program?.isReady&&!seenGPU.has(program)){
    seenGPU.add(program);warmingUp.push(program)
   }
  }
  finally{if(instance)proxy.dispose()}
 }
 // These jobs consume the already decoded landscape. No far page is
 // attached early, so its first visible state still belongs to the lens.
 let preparedView=false
 function prepareView(){
  const end=performance.now()+2.1
  do{
   if(Bay.Life?.prepareCrowd?.()===false)continue
   if(Bay.Drift?.queueView?.()===false)continue
   if(Bay.Scenery?.stats.status==='working')return false
   if(Bay.WestLake?.queueView?.()===false||Bay.WestGarden?.queueView?.()===false)continue
   return true
  }while(performance.now()<end&&!navigator.scheduling?.isInputPending?.())
  return false
 }
 let previousTris=0,reviewAfter=0
 const pendingTextures=direct?[]:textures()
 function next(slice){
  if(S.failed||events.signal.aborted){finish();return}
  if(document.hidden){document.addEventListener('visibilitychange',again,{once:true,signal:events.signal});return}
  const trip=Bay.Motion?.trip
  // Deep links have no construction scene to hide first-use linking.
  // Keep a small parallel queue ahead of a moving rider, but always
  // yield to a gesture, a missed budget or a synchronous shader driver.
  const moving=trip?.elapsed>.12&&trip.elapsed>trip.begin
  const blocked=moving&&(!direct||!asyncLink||slice.timeRemaining()<4)
  if(S.paused||S.busy||Bay.UI?.changingView||!S.opening&&(performance.now()<resume||blocked||Bay.player?.jump)){
   setTimeout(again,S.paused?720:65);return
  }
  // Large new groups cause the driver to allocate and link on first
  // display. Don't query a background program while those draws queue.
  if(S.opening&&!S.waiting&&S.progress<.74){
   if(V.tris-previousTris>24000&&S.frames>=reviewAfter)reviewAfter=S.frames+3
   previousTris=V.tris
   if(S.frames<reviewAfter){requestAnimationFrame(again);return}
  }
  if((!slice.didTimeout&&slice.timeRemaining()<3)||navigator.scheduling?.isInputPending?.()){setTimeout(again,14);return}
  try{
   if(pendingTextures.length){
    const tex=pendingTextures.shift()
    if(tex?.image)r.initTexture(tex)
   }else if(panels&&V.buildings.get('A1')?.page){
    panels=false;Bay.Dot.preparePanels()
   }else if(weather){
    weather=false;Bay.Climate?.prepareWeather?.()
   }else if(!prepared){
    prepared=true;gather()
   }else if(!preparedView&&(queue.length===0||queue[0].order>1)){
    preparedView=prepareView()
    if(preparedView)gather()
   }else if(direct&&asyncLink&&queue.length&&warmingUp.length<5&&(!warmingUp.length||!warmingUp[0].isReady())){
    const end=performance.now()+1.1
    do{link(queue.shift())}
    while(queue.length&&warmingUp.length<5&&performance.now()<end)
   }else if(warmingUp.length){
    // On Metal, reading one linked program can also wait on the
    // other submissions. Poll the whole batch before reading one set
    // of attributes. Opening submits one program at a time.
    if(!direct||warmingUp.every(p=>p.isReady()))reflect()
   }else if(queue.length&&(!S.opening||!preparingTea||Bay.TeaFields.pending||queue[0].order<3||alternate)){
    link(queue.shift());alternate=false
   }else if(preparingTea&&S.opening&&!Bay.TeaFields.pending){
    preparingTea=!Bay.TeaFields.prepare()
    alternate=true
   }else if(!passes&&S.opening){
    Bay.Chimes?.prepare?.()
    if(Bay.Climate?.weather==='rain')Bay.Climate.prepareWeather()
    passes++;gather()
   }else if(S.opening&&S.progress<.585){
    // No idle polling loop while a visitor is reading the opening hint.
    if(S.waiting){secondLook=again;return}
    setTimeout(again,170);return
   }else if(passes===1&&S.opening||!S.opening&&passes<2){
    passes++;gather()
   }else if(asyncLink){
    // A cached program can be acquired by a different material before
    // its first real draw. Finish introspection once for each shared key.
    for(const p of r.info.programs)if(p.isReady&&!seenGPU.has(p)){
     seenGPU.add(p);warmingUp.push(p)
    }
    if(!warmingUp.length){finish();return}
   }else{finish();return}
  }catch{finish();return}
  again()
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
 const fast=!!dest||!!Bay.Reader?.entry?.()||O.reduced||!!S.request||skipPending
 const target=params.has('p')&&+params.get('p')<1?V.homes[0]:dest||V.homes[0],player=Bay.Motion?.init(target)||{...target}
 if(!player.root){const body=YunCharacter.create({scale:1.72});player.root=body.root;player.root.position.set(target.x,0,target.z);player.root.rotation.y=target.angle||.54}
 if(!S.paper)S.progress=params.has('p')?N.clamp(+params.get('p')||0):(fast?1:0)
 S.opening=S.progress<1
 S.waiting=S.opening&&!params.has('p')&&!primed
 S.town=N.city(player);Bay.player=player;return player
}
let last=0,rate=1,impulse=0,primed=false,skipPending=false,endInput,lastWheel=-Infinity,lastSpin=0,lastDelivered=-Infinity
// Input is armed before the model bundles load. The first gesture only
// starts the clock. Subsequent strokes add a small, decaying speed change.
function stroke(distance){
 if(!primed){
  primed=true;S.waiting=false
  if(!S.paper&&!S.started&&earlyDot)earlyDot.classList.add('dot-pressed')
  document.body?.classList.remove('dot-waiting')
  last=performance.now()
  if(S.started){
   warmStreets()
   if(secondLook){secondLook();secondLook=null}
  }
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
 const handlers={}
 const on=(name,fn)=>{
  handlers[name]=fn
  addEventListener(name,fn,{capture:true,passive:false,signal:events.signal})
 }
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
  if(e.target.id==='street'&&e.isTrusted&&e.eventPhase)e.target.setPointerCapture(e.pointerId)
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
 Bay.acceptInput(handlers)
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
 warmHillside()
 if(wasWaiting){warmStreets();secondLook?.();secondLook=null}
}
// Keep the same gesture clock on paper and in the finished street. On a
// slower link, spread the survey and lane stroke across the wait instead
// of parking the cursor at the last line. Fast visits keep their timing.
let paperPace=1
function advance(dt){
 if(params.has('p'))return
 rate+=(1+.245*impulse-rate)*(1-Math.exp(-17*dt))
 impulse*=Math.exp(-3.6*dt)
 if(!S.started&&!Bay.player){
  // The plan appears at .11 and the lane at .19. Leave a little room
  // before the first masonry at .255, even if a request takes a long time.
  const sketch=Math.max(.021/rate,(.205-S.progress)/.095)
  paperPace=Math.min(1,sketch)
 }else if(paperPace<1){
  paperPace=1-(1-paperPace)*Math.exp(-10*dt)
  if(paperPace>.999)paperPace=1
 }
 // Once the player exists the scripts have arrived. Ease back up while
 // assembling the landscape, still keeping the footing on the paper.
 if(!S.started)paperPace=Math.min(paperPace,Math.max(0,.244-S.progress)*26/rate)
 S.progress=Math.min(1,S.progress+dt*rate/8.5*paperPace)
}
let lastTrip
function tick(dt){
 if(S.paused||document.hidden||pausedPreview&&S.frames>0)return
 if(S.waiting){Bay.Dot?.standby(V.renderer,dt);return}
 if(!S.started){
  if(!S.paper||skipPending)return
  const before=S.progress
  advance(dt)
  if(S.progress-before<1e-7)return
  S.seconds+=dt
  V.draw()
  return
 }
 S.resumeStage?.()
 S.seconds+=dt;S.frames++
 if(S.opening){
  advance(dt)
  if(S.progress>=1-1e-9){finish();return}
 }else{
  Bay.Motion?.step(dt)
  const trip=Bay.Motion?.trip
  if(trip!==lastTrip){
   lastTrip=trip
   if(trip?.bike&&!pausedPreview)M.ahead(trip)
  }
 }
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
// Keep expensive procedural work out of a single browser task. Yield to
// input and the compositor, without waiting a whole refresh per operation.
async function assemble(jobs){
 let until=performance.now()+5
 for(const checkpoint of jobs){
  if(checkpoint?.then)await checkpoint
  if(performance.now()<until&&!navigator.scheduling?.isInputPending?.())continue
  // Repeated boosted continuations can push animation frames back even
  // when every slice is short. Leave the paper and input at foreground priority.
  if(S.paper&&window.scheduler?.postTask)await scheduler.postTask(()=>{},{priority:'background'})
  else if(window.scheduler?.yield)await scheduler.yield()
  else await new Promise(resolve=>setTimeout(resolve,0))
  until=performance.now()+5
 }
}
function beginPaper(){
 if(!earlyDot||S.failed||S.request||skipPending||!Bay.Dot||!Bay.View)return
 try{
  ;({Nav:N,View:V,Models:M,plan}=Bay)
  S.progress=0;S.frames=0;S.waiting=!primed
  V.paper();S.paper=true
  if(S.waiting)document.body.classList.add('dot-waiting')
  releaseFrame()
  last=performance.now();requestAnimationFrame(frame)
 }catch(e){fail(e)}
}
// Leave all buffers intact when the page enters the back/forward cache.
// Only a trusted, non-persisted pagehide discards this document.
// On a real reload, release the large CPU copies of our meshes and light
// fields now instead of keeping several towns until the next major GC.
function releaseStreet(event){
 if(!event.isTrusted||event.persisted||typeof ArrayBuffer.prototype.transfer!=='function')return
 function free(a){
  if(!(a?.buffer instanceof ArrayBuffer)||a.buffer.byteLength<8192)return
  // Shared attributes become empty on the first pass. A non-detachable
  // store (for example WebAssembly memory) stays with its owner.
  try{a.buffer.transfer(0)}catch{}
 }
 function geometry(g){
  if(!g)return
  free(g.index?.array)
  for(const key in g.attributes){
   const a=g.attributes[key]
   free((a.data||a).array)
  }
 }
 if(M?.loaded)for(const page of M.loaded.values()){
  geometry(page.geometry)
  if(page.plants)for(const crown of page.plants.values()){
   free(crown.positions);free(crown.normals)
  }
 }
 for(const u of Object.values(Bay.Climate?.uniforms||{}))if(u.value?.isTexture)free(u.value.image?.data)
 for(const t of Bay.Terrain?.maps||[])free(t.image?.data)
 V?.scene?.traverse(o=>geometry(o.geometry))
}
async function main(){
 if(S.failed)return
 if(!O.reduced)endInput=watchOpening()
 $('skip').onclick=finish
 $('paper').addEventListener('load',beginPaper,{once:true})
 const resize=()=>{
  if(!V?.renderer||S.failed)return
  V.resize()
  if(S.started||S.paper)V.draw()
  if(S.started)Bay.UI?.update()
 }
 addEventListener('resize',resize)
 await new Promise(resolve=>document.addEventListener('DOMContentLoaded',resolve,{once:true}))
 if(S.failed)return
 ;({Nav:N,View:V,Models:M,plan}=Bay)
 if(!V||!window.THREE||!M||!window.MeshoptDecoder)throw Error('街景组件未能打开')
 Bay.Scenery?.begin?.()
 await Bay.Cast.ready()
 const player=prepPlayer()
 const focus=plan.blocks.filter(e=>e.city===S.town).sort((a,b)=>N.dist(a,player)-N.dist(b,player))[0]
 const district=M.fetchBlock(focus.id,true)
 // Record a failed fetch immediately even while the first terrain is being made.
 district.catch(()=>{})
 // For direct visits, use the second loading slot for a large adjacent
 // facade that the initial cull needs at full detail. Queue the main
 // block first and leave metered connections and Dot's opening alone.
 if(!S.opening&&!M.metered&&innerWidth>=innerHeight*.16&&innerWidth<=innerHeight*6){
  const large=new Set(['H3','H5','B4','X7'])
  for(const b of plan.blocks){
   if(b===focus||b.city!==S.town||!b.far||!large.has(b.id))continue
   const gap=Math.hypot(b.x-player.x,b.z-player.z)-Math.hypot(b.d,b.w)*.5
   if(gap<=23)M.fetchBlock(b.id,true).catch(()=>{})
  }
 }
 S.frames=0
 await assemble(V.populate(player))
 Bay.Life?.welcomeSpace?.(player);V.bootstrap(S.town,S.opening)
 // The school also has a large distant silhouette. When the lens
 // has already requested it for the first sun pass, move that same
 // request to the front. Never request both detail levels here.
 if(!S.opening&&!M.metered){
  const school=V.buildings.get('H3')
  if(school?.need==='H3-d')M.fetchBlock(school.need,true).catch(()=>{})
 }
 if(S.opening)document.body.classList.add('opening')
 else {document.body.classList.remove('opening');endInput?.()}
 Bay.Motion?.listen();Bay.UI?.init()
 $('street').addEventListener('webglcontextlost',e=>{e.preventDefault();S.paused=true;V.remember();fail('显卡暂时停止响应。')})
 const cancel=()=>{
  endInput?.(true);lastWheel=lastDelivered=-Infinity;lastSpin=0;impulse=0;rate=1
  Bay.Motion?.cancel();V.remember()
 }
 addEventListener('blur',cancel);addEventListener('pagehide',cancel)
 addEventListener('pagehide',releaseStreet)
 // A history restore resumes the current document. Ignore time spent frozen.
 addEventListener('pageshow',e=>{if(e.persisted)last=performance.now()})
 document.addEventListener('visibilitychange',()=>{last=performance.now();if(document.hidden)cancel();Bay.Audio?.visibility()})
 if(!S.opening){
  await Bay.Terrain.ready
  await assemble(uploadMaps())
 }
 await Promise.all([district,Bay.Terrain.ready])
 V.cull(true);V.update(0)
 if(!S.opening){
  if(window.scheduler?.yield)await scheduler.yield()
  await Promise.all([primeMirror(),primeView()])
  // Leave the initial render at a paint boundary. Otherwise the
  // compositor can deliver two zero-time steps straight after upload.
  if(!document.hidden)await new Promise(resolve=>{
   const limit=setTimeout(()=>{cancelAnimationFrame(next);resolve()},34)
   const next=requestAnimationFrame(()=>{clearTimeout(limit);resolve()})
  })
 }
 V.draw();S.started=true
 const pendingGesture=S.waiting
 if(pendingGesture)document.body.classList.add('dot-waiting')
 releaseFrame()
 const request=Bay.takeRequest()
 if((skipPending||request)&&S.opening)finish()
 else if(!S.opening)Bay.UI?.ready()
 Bay.Reader?.launch()
 if(request==='works')Bay.Reader?.open(request)
 last=performance.now();if(!S.paper)requestAnimationFrame(frame)
 if(window.requestIdleCallback)requestIdleCallback(N.prepare,{timeout:1650});else setTimeout(N.prepare,10)
 warmMaterials()
 if(!S.opening)warmHillside()
 if(!pendingGesture)warmStreets()
}
Bay.App={finish,tick,wheelTail}
main().catch(fail)
})()
