/* A single orthographic camera. No orbit, no coupling to head bob, steering or jump height. */
(()=>{
'use strict'
if(!window.THREE)return
const {T,V,make}=ModelKit,{plan,Nav,Models:M,state:S,settings:O,$,params,smooth,rng}=Bay
const {PI,sin,cos,abs,min,max,exp,hypot}=Math
const az=36*PI/180,el=34*PI/180,eye=V(sin(az)*cos(el),sin(el),cos(az)*cos(el)),right=V(cos(az),0,-sin(az)),back=V(sin(az),0,cos(az))
const focus=V(),buffer=V(),proj=V(),pickRay=new T.Raycaster(),mouse=new T.Vector2(),floor=new T.Plane(V(0,1,0),0)
const buildings=new Map(),plantings=[],stages=[],arrived=new Set([0,1,2,3])
const scene=new T.Scene(),town=new T.Group(),camera=new T.OrthographicCamera(-16,16,10,-10,.1,330),haze=new T.Color('#c3e5d8')
const basis=[0,0],homes=[
 {x:-9.5,z:60.74,angle:.44},{x:43.25,z:59.41,angle:-.44},{x:116.77,z:-5.62,angle:-.48},{x:179.57,z:55.61,angle:1.2}
]
const mid={x:0,z:0},sun=new T.DirectionalLight('#ffeed2',2.44),sky=new T.HemisphereLight('#e1f2ff','#f5d8c2',1.69)
let renderer,player,shiftY=.625,shadowDue=true,shadowX=-400,shadowZ=-400,culled={x:800,z:800},partialTime=0,visitsDirty=false
const view={zoom:1,overview:0,minZoom:.05,width:1,height:1,w:30,h:17,mobile:false,ratio:1,quality:1,shadowSize:1536,scene,town,camera,eye,right,back,focus,buffer,buildings,arrived,stages,plantings,homes,sun,sky,mid}
// Dot, the paper and the street share one renderer. The paper needs only
// A1's surveyed transform. Avoid walking the street graph on a blank page.
const sheetScene=new T.Scene()
function stage(){
 if(renderer)return
 renderer=new T.WebGLRenderer({canvas:$('street'),alpha:false,antialias:true,stencil:false,powerPreference:'high-performance'})
 view.renderer=renderer
 renderer.outputColorSpace=T.SRGBColorSpace;renderer.setClearColor(haze);renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap
 renderer.shadowMap.autoUpdate=false
 // These two coordinate systems never move. A forced root update would
 // otherwise recompose even the distant, static streets on every frame.
 scene.matrixAutoUpdate=false;town.matrixAutoUpdate=false
 scene.background=haze;scene.fog=new T.Fog('#e0e9da',127,192);scene.add(town,sky,sun,sun.target)
 sun.castShadow=true;sun.shadow.normalBias=.026;sun.shadow.bias=-.00012;sun.shadow.radius=2
 Object.assign(sun.shadow.camera,{left:-31,right:31,bottom:-31,top:31,near:.2,far:158});sun.shadow.camera.updateProjectionMatrix()
 const fill=new T.DirectionalLight('#d6e9ff',.365);fill.position.set(5.6,3,-1.84);scene.add(fill)
 for(const b of plan.blocks){
   const entry=M.install(b.id,b.x,b.z,1,b.yaw?PI:0,b.city,b);M.raise(entry,1);entry.root.visible=false;town.add(entry.root);buildings.set(b.id,entry)
 }
 buildings.get('A1').root.updateWorldMatrix(true,false)
}
function paper(){
 stage()
 Bay.Dot.init()
 resize();reset(homes[0]);Bay.Dot.prepareOpening(0)
 draw()
}
function* populate(body){
 player=body;stage()
 for(const [c,k,x,z,s,a] of plan.trees)addTree(c,k,x,z,s,a)
 for(const [c,k,x,z,s,a] of Bay.garden.spots)if(['bamboo','cherry','peach','camphor','ginkgo','locust','bike','lamp'].includes(k))addTree(c,k==='peach'?'cherry':k,x,z,s,a)
 addTree(2,'bike',116.5,-8.25,1.51,0)
 yield
 yield* Bay.Terrain.assemble(town);yield
 yield* Bay.Street.assemble(town);yield
 Bay.Life?.init(town);yield
 Bay.Currents?.init(town);yield
 Bay.Dot?.init()
 if(player?.root)town.add(player.root)
 resize();reset(player)
 if(Bay.Street?.packGrass)yield* Bay.Street.packGrass(view)
 Bay.WestLake?.init(view)
 // Decode irradiance concurrently with the roads and actors. This is
 // the first point where a texture actually depends on those bytes.
 yield Bay.Climate?.ready?.()
 Bay.Climate?.init(view);yield
 Bay.WestGarden?.init(view)
 yield
 if(Bay.Longjing)yield* Bay.Longjing.assemble(view)
 Bay.Scenery?.prepare();yield
 if(Bay.Peaks)yield* Bay.Peaks.assemble(view)
 yield
 Bay.Outing?.init()
 if(Bay.TeaFields?.init(view,true)){
  while(!Bay.TeaFields.prepare())yield
  Bay.TeaFields.update(0,player)
 }
 if(Bay.Grove?.arrive)yield* Bay.Grove.arrive(view)
 else Bay.Grove?.init(view,Bay.HillTrees)
 Bay.TeaHamlet?.init(view);yield
 Bay.Hutong?.init(view);yield
 Bay.BambooDetail?.init(view);Bay.Patina?.init(view);yield
 if(Bay.Shuttle)yield* Bay.Shuttle.assemble(view)
 yield
 Bay.Chimes?.init(view);Bay.PausePoints?.init(view)
 if(Bay.Traffic){
  yield* Bay.Traffic.assemble(view)
  yield* Bay.Terrain.tracks(Bay.Traffic.cars)
 }
 yield
 Bay.Aviary?.init(view);yield
 if(Bay.Drift)yield* Bay.Drift.assemble(view)
 yield
 yield* Bay.Understory.assemble(view)
 Bay.Lotus?.init(view);yield
 Bay.Kite?.init(view)
 // Set up the street before the first house needs its shadow pass.
 if(S.opening&&S.progress<.255&&!O.reduced){
  yield
  M.installDrawGroups(view)
 }
}
function init(body){
 for(const _ of populate(body)){}
 return view
}
function addTree(c,k,x,z,s,a){
 s*=k==='lamp'?1.55:k.startsWith('willow')?1.146:['cherry','camphor','locust','green','ginkgo'].includes(k)?1.143:k==='bamboo'?1.16:1
 const e=M.install(k,x,z,s,a,c);town.add(e.root);plantings.push(e);M.raise(e,1);return e
}
// Fit the real coastlines and the tallest roofs in the fixed camera basis.
const centre=V(),extents={left:Infinity,right:-Infinity,top:Infinity,bottom:-Infinity}
function include(x,z,y=0){
 const u=x*right.x+z*right.z,v=(x*back.x+z*back.z)*eye.y-y*cos(el),b=extents
 b.left=min(b.left,u);b.right=max(b.right,u);b.top=min(b.top,v);b.bottom=max(b.bottom,v)
}
for(const [,loops] of plan.land)for(const ring of loops)for(const [x,z] of ring)include(x,z)
for(const {aabb:[l,t,r,b],h} of plan.blocks)for(const x of [l,r])for(const z of [t,b])include(x,z,h)
centre.addScaledVector(right,(extents.left+extents.right)*.5).addScaledVector(back,(extents.top+extents.bottom)*.5/eye.y)
const range=()=>max(view.w,min(365,view.h*.98))
function framing(width,height){
 const aspect=width/height
 let w=aspect<.8?min(23.9,max(17.7,aspect*37.4)):aspect<1.13?31.6:aspect<1.34?38:aspect>2.05?49.4:44.68
 let h=w/aspect
 if(h<19.6){h=19.6;w=h*aspect}
 const minZoom=min(w/(extents.right-extents.left+26),h/(extents.bottom-extents.top+32)*Nav.clamp(1-109/height,.66,.97))
 return {baseW:w,baseH:h,minZoom,width}
}
function lens(){
 const {baseW:w,baseH:h,minZoom:m}=view
 view.zoom=max(m,view.zoom||1)
 const k=min(1/m,max(1/view.zoom,view.rideWidth/w||0))
 view.w=w*k;view.h=h*k
 view.overview=smooth(1.27,1/m,1/view.zoom)
 const pitch=shiftY+(.5-shiftY)*view.overview
 camera.left=-view.w/2;camera.right=view.w/2;camera.top=view.h*pitch;camera.bottom=-view.h*(1-pitch)
 view.distance=max(115,view.h*1.03+48)
 camera.far=max(330,view.distance*2.35+50)
 scene.fog.near=view.distance+max(12,(range()-38)*.32);scene.fog.far=view.distance+max(77,range()*1.12)
 camera.updateProjectionMatrix();place()
}
function resize(){
 view.width=innerWidth;view.height=innerHeight;view.mobile=innerWidth<=740||innerHeight<=515
 const aspect=innerWidth/innerHeight
 Object.assign(view,framing(innerWidth,innerHeight))
 // A phone can turn midway through a flight. A narrow desktop window can
 // likewise fill its display. Include that second footprint in prefetch.
 const display=globalThis.screen
 view.expanded=display?.availWidth>innerWidth*1.5&&display.availHeight>0?
  framing(display.availWidth,display.availHeight):
  aspect<1?framing(innerHeight,innerWidth):null
 shiftY=aspect<.8?.535:aspect>2?.58:.628
 const low=O.quality==='low'||O.quality==='auto'&&view.quality===0
 const px=min(devicePixelRatio||1,view.mobile?2:1.62,Math.sqrt((view.mobile?1370000:2620000)/(innerWidth*innerHeight)))
 view.ratio=max(.6,low?min(1,px*.78):px)
 if(renderer.getPixelRatio()!==view.ratio)renderer.setPixelRatio(view.ratio)
 const canvas=renderer.domElement
 if(canvas.width!==Math.floor(view.width*view.ratio)||canvas.height!==Math.floor(view.height*view.ratio))
  renderer.setSize(view.width,view.height,false)
 S.shadows=true
 sun.castShadow=S.shadows;renderer.shadowMap.enabled=S.shadows
 const shadow=low?1024:O.quality==='high'?2048:view.mobile?1280:1792
 if(shadow!==view.shadowSize&&sun.shadow.map){sun.shadow.map.dispose();sun.shadow.map=null}
 sun.shadow.mapSize.set(shadow,shadow);view.shadowSize=shadow
 lens();culled.x=800;relight()
 Bay.Dot?.resize();Bay.UI?.resize()
}
function place(){
 focus.copy(buffer).lerp(centre,view.overview);camera.position.copy(eye).multiplyScalar(view.distance).add(focus);camera.lookAt(focus);camera.updateMatrixWorld(true)
 mid.x=focus.x;mid.z=focus.z
}
function reset(p){
 if(view.rideWidth){view.rideWidth=0;lens()}
 buffer.set(p.x,Bay.Outing?.active?p.altitude||0:0,p.z);place();relight();culled.x=800
}
function follow(p,dt){
 if(Bay.Outing?.follow())return
 const motion=Bay.Motion,journey=motion?.trip
 const rendered=motion?.picture||p
 if(journey?.bike&&journey.length>32&&!O.reduced&&journey.entered){
   const {begin,brake,duration,length}=journey
   const elapsed=rendered.time??journey.elapsed
   // Interpolate by metres, not sample indices. A bend has a different
   // sample density from a straight. Both use the same continuous clock.
   const lift=smooth(0,min(1.58,begin+.74),elapsed)*(1-smooth(max(begin,brake-.81),duration,elapsed))
   const initial=view.baseW/view.zoom
   const wide=max(initial,min(view.mobile?65:108,initial+max(0,length-32)*(view.mobile?.21:.358)))
   const d=rendered.d??journey.distance,win=min(12,length*.12)*lift
   const a=motion.pointAt(journey,max(0,d-win)),b=motion.pointAt(journey,min(length,d+win))
   const mix=Nav.mix
   if(!journey.origin){journey.origin=buffer.clone();journey.width=view.rideWidth||initial}
   const x=mix(rendered.x,(a.x+b.x)*.5,.32*lift),z=mix(rendered.z,(a.z+b.z)*.5,.32*lift)
   const lead=smooth(0,begin+.16,elapsed)
   let target
   if(journey.rolling){
    // Continue at road speed on a redirect. Preserve the previous framing
    // error, then ease it out, instead of freezing the lens at a new start.
    const fade=1-smooth(0,min(.74,brake*.65),elapsed)
    buffer.set(x+(journey.origin.x-journey.start.x)*fade,0,z+(journey.origin.z-journey.start.z)*fade)
    target=initial+(journey.width-initial)*fade+lift*(wide-initial)
   }else{
    buffer.set(mix(journey.origin.x,x,lead),0,mix(journey.origin.z,z,lead))
    target=mix(journey.width,initial,lead)+lift*(wide-initial)
   }
   if(abs(target-(view.rideWidth||initial))<.0001)place()
   else {view.rideWidth=target;lens()}
   return
 }
 if(view.rideWidth){
  const w=view.baseW/view.zoom
  view.rideWidth=view.rideWidth<=w+.2||O.reduced?0:w+(view.rideWidth-w)*exp(-dt*6.3)
  lens()
 }
 const dx=rendered.x-buffer.x,dz=rendered.z-buffer.z,lateral=(dx*right.x+dz*right.z),long=(dx*back.x+dz*back.z),
 lx=min(view.w,view.baseW)*(view.mobile?.093:.097),lz=min(min(view.h,view.baseH)/sin(el)*.086,min(view.w,view.baseW)*.166)
 const a=lateral-Nav.clamp(lateral,-lx,lx),b=long-Nav.clamp(long,-lz,lz)
 const rate=O.reduced?1:1-exp(-dt*(p.ride>.2||p.cycle>.2?10.4:6.4))
 if(abs(a)+abs(b)>.001){
  buffer.addScaledVector(right,a*rate).addScaledVector(back,b*rate);place()
 }
}
function project(x,y,z){
 proj.set(x,y,z).project(camera)
 return {x:(proj.x+1)*.5*view.width,y:(1-proj.y)*.5*view.height,visible:abs(proj.x)<=1&&abs(proj.y)<=1}
}
function unproject(x,y,h=0){
 mouse.set(2*x/view.width-1,1-2*y/view.height);pickRay.setFromCamera(mouse,camera);floor.constant=-h
 const p=pickRay.ray.intersectPlane(floor,V());return p?{x:p.x,z:p.z}:null
}
// Ground intersection of the ray through the centre of the viewport.
 // Orthographic framing is asymmetric. When the camera follows a climber,
 // a lower receiver moves away from the eye along -back, never towards it.
function planeShift(y=0){
 return ((y-focus.y)*cos(el)-.5*(camera.top+camera.bottom))/eye.y
}
function relight(crown=false){shadowDue=crown?(shadowDue||1):2}
let shadowDepth=0
function shadow(){
 if(!S.shadows||sun.intensity===0&&sun.shadow.map)return
 const light=Bay.Climate?.sunOffset
 const dx=light?.x??-34,dy=(light?.y??51)-1,dz=light?.z??27
 // Bound the lens footprint, including its intentional off-centre horizon,
 // in the sun's coordinate system. The ground sits on either side of this axis.
 const r=hypot(dx,dz)||1,l=hypot(r,dy),s=dy/l,u=dz/r,v=-dx/r
 // Cover the valley and the cyclist's height, including both extremes of
 // a moving camera on the ascent. On flat ground the interval collapses.
 const bottom=planeShift(),top=planeShift(focus.y)
 const w=view.w*.5,h=view.h*.5/eye.y+abs(top-bottom)*.5,offset=(bottom+top)*.5
 const x=mid.x+back.x*offset,z=mid.z+back.z*offset
 const a=u*x+v*z,b=u*z-v*x,along=abs(u*right.x+v*right.z),across=abs(u*back.x+v*back.z)
 const du=w*along+h*across,dv=w*across+h*along
 // Avoid spending texels on the open ocean when zooming out on tall phones.
 // Includes the shore and islands between (-47,-68) and (263,92).
 const A=108*u+12*v,B=12*u-108*v,ru=155*abs(u)+80*abs(v),rv=155*abs(v)+80*abs(u)
 // A low sun can carry a high ridge crown past the coastline onto water.
 const mountain=Bay.Grove?.root?.visible&&Bay.Longjing?.root?.visible
 const low=mountain?min(B-rv,4*v-12*u-30*abs(v)-35*abs(u)-31*r/dy):B-rv
 const au=max(a-du,A-ru),bu=min(a+du,A+ru),av=max(b-dv,low),bv=min(b+dv,B+rv)
 const {camera:c,mapSize}=sun.shadow
 const hu=(bu-au)*.5,hv=(bv-av)*.5
 const flying=!!Bay.UI?.changingView,pad=flying?.4:.12,detail=flying?1.53:1.22
 const border=focus.y>0?14:5 // The raised Longjing lens can see both the ridge and the valley.
 const rx=max(31,Math.ceil((hu+max(border,hu*pad))/4)*4)
 const ry=max(31,Math.ceil((hv*s+max(border,hv*s*pad))/4)*4)
 // Cache until the receiving footprint leaves the safe margin or gains a
 // finer scale. A crown LOD swap keeps the same trunk and canopy seed;
 // coalesce these swaps during the animated zoom, then refresh on landing.
 if((!shadowDue||shadowDue===1&&flying)&&rx*detail>=c.right&&ry*detail>=c.top&&
    max(shadowX-au,bu-shadowX)<c.right-1&&
    max(shadowZ-av,bv-shadowZ)<min(shadowDepth-1,(c.top-1)/s))return
 shadowDue=false
 // Move the frustum by whole texels. Pull the light back along the same
 // direction in a wide view so the near plane cannot slice the canopies.
 const sx=rx*2/mapSize.x,sz=ry*2/(s*mapSize.y)
 const U=shadowX=Math.round((au+bu)*.5/sx)*sx,V=shadowZ=Math.round((av+bv)*.5/sz)*sz
 const depth=shadowDepth=hv+max(6,hv*pad)
 const dist=max(1,(depth*r/l+max(40,(mountain?31:15)/s))/l)
 const far=max(158,Math.ceil((dist*l+depth*r/l+7)/16)*16)
 if(c.right!==rx||c.top!==ry||c.far!==far){
  c.left=-rx;c.right=rx;c.bottom=-ry;c.top=ry;c.far=far;c.updateProjectionMatrix()
 }
 const tx=u*U-v*V,tz=v*U+u*V
 sun.target.position.set(tx,1,tz);sun.position.set(tx+dx*dist,1+dy*dist,tz+dz*dist)
 sun.target.updateMatrixWorld();renderer.shadowMap.needsUpdate=true
}
function reveal(city){
 arrived.add(city)
 if(!O.visit.includes(city)){O.visit.push(city);visitsDirty=true}
}
function bootstrap(city,opening){
 reveal(city)
 if(opening)Bay.Dot?.prepareOpening(S.progress)
 S.town=city;S.shown=city;reset(player);cull(true)
}
function cull(force=false){
 const extent=range(),key=Bay.Climate?.sunOffset,lit=sun.intensity>0
 const inv=key&&lit?1/max(1,key.y-1):0,sx=inv?key.x*inv:0,sz=inv?key.z*inv:0
 const flying=!!Bay.UI?.changingView
 if(force||flying!==culled.flying||lit!==culled.lit||abs(sx-culled.sx)>.1||abs(sz-culled.sz)>.1||hypot(mid.x-culled.x,mid.z-culled.z)>1.88||abs(extent-culled.extent)>1.34){
   M.cull(mid.x,mid.z,extent,S.town);culled={x:mid.x,z:mid.z,extent,lit,sx,sz,flying}
   Bay.Street?.cull(mid,view)
 }
}
function prepare(p){
 const town=Nav.city(p)
 if(S.town!==town){S.town=town;reveal(town);culled.x=800;Bay.UI?.townChanged(town)}
}
function finish(){
 for(const e of buildings.values())M.raise(e,1)
 S.opening=false;stages.length=0;relight();Bay.Dot?.clear();S.started=true;Bay.UI?.ready();Bay.save()
}
let residentsReady=false
function update(dt){
 if(S.opening){
   Bay.Dot?.prepareOpening(S.progress)
   if(S.progress<.255&&!O.reduced){
    // Fit the initial poses while the rider and the street are still
    // behind the blueprint. No walk, flight or crossing time advances.
    if(!residentsReady&&S.progress>.048){
     residentsReady=true;Bay.Life?.update(0,player)
    }
    return
   }
   if(S.seconds-partialTime>.114){partialTime=S.seconds;relight()}
 }else{
   if(!S.locked){Bay.UI?.advanceLens?.(dt);follow(player,dt)}
   prepare(player)
 }
 cull();Bay.Terrain.clock.value=O.reduced?0:S.seconds
 Bay.Climate?.update(dt,player);Bay.Drift?.update(dt,player);Bay.Understory?.update(dt,player)
 M.wind(S.seconds,player,eye);Bay.Motion?.contacts?.()
 Bay.Street?.update(dt,player);Bay.Terrain.update?.(dt,player);Bay.PausePoints?.update(dt,player);Bay.Life?.update(dt,player)
 Bay.Traffic?.update(dt,player);Bay.Climate?.streetLight?.(player);Bay.WestGarden?.update(dt,player);Bay.WestLake?.update(dt,player);Bay.Longjing?.update(dt,player);Bay.Peaks?.update(dt,player);Bay.Grove?.update(dt,player);Bay.TeaFields?.update(dt,player);Bay.Hutong?.update(dt,player);Bay.BambooDetail?.update(dt,player);Bay.Patina?.update(dt,player);Bay.Aviary?.update(dt,player);Bay.Chimes?.update(dt,player);Bay.Lotus?.update(dt,player);Bay.Kite?.update(dt,player)
 Bay.Currents?.update(dt,player);Bay.Dot?.update?.(dt)
 if(!S.opening&&visitsDirty)remember()
}
function remember(){
 // Stamps and preferences survive a visit. A position belongs only to this walk.
 if(!visitsDirty||S.opening||params.has('p'))return
 visitsDirty=false;Bay.save()
}
// The surveyed roots keep their transforms through LOD swaps. Each
// replacement page installs its own world matrices in Models.updateModel.
// Let Three initialize the entire street once, and restore automatic
// traversal before Dot borrows any of these transforms for construction.
let surveyed=false
function survey(fixed){
 surveyed=fixed
 for(const e of plantings)e.root.matrixWorldAutoUpdate=!fixed
 for(const district of Bay.Street.towns)for(const o of district.children){
  if(!o.matrixAutoUpdate)o.matrixWorldAutoUpdate=!fixed
 }
}
function draw(){
 if(!renderer)return
 if(surveyed&&S.opening)survey(false)
 const draft=S.opening&&S.progress<.255&&!O.reduced
 const target=draft?sheetScene:scene
 const restore=S.opening&&Bay.Dot?.beginOpening(renderer,target,camera),cam=restore?.camera||camera
 try{
  if(!draft)shadow()
  renderer.render(target,cam)
  if(!surveyed&&!S.opening&&player)survey(true)
 }finally{if(restore)restore()}
 view.tris=renderer.info.render.triangles;view.calls=renderer.info.render.calls
 Bay.Dot?.draw(renderer,cam)
}
Object.assign(view,{init,paper,populate,lens,centre,draw,reset,project,unproject,planeShift,follow,relight,resize,bootstrap,update,finish,prepare,reveal,cull,remember})
Bay.View=view
})()
