/* 西湖与龙井。An optional scenic trip with the same person, bicycle, clock and
   camera as the street. Only the mountain lane supplies elevation and pitch. */
(()=>{
'use strict'
const B=window.Bay
if(!B?.Motion||!B.Longjing)return
const {Motion:M,Nav:N,Longjing:J,View:V,state:S,settings:O,plan:P,smooth,$}=B
const {min,max,abs,cos,sin,PI,atan2,hypot,exp}=Math
const p=M.player,H=P.stops.H15,shore=P.stops.H14,wrap=t=>atan2(sin(t),cos(t))
// Index the uphill and downhill in the same direction. The flat exit
// curves into the lakeside promenade, with a short apron at either end.
const lane=J.loop,peakIndex=J.summitIndex+1
const track=[[H.x,H.z,0],...lane].map(([x,z,y])=>({x,z,y}))
const easternEdge=track.length-1
const landing={x:shore.x,z:shore.z}
for(let i=1;i<=32;i++){
 const t=i/32
 track.push({x:N.mix(lane.at(-1)[0],landing.x,t),y:0,z:N.mix(lane.at(-1)[1],landing.z,t*t*(1.44-.44*t))})
}
let length=0,cost=0
for(let i=0;i<track.length;i++){
 const a=track[i],before=track[max(0,i-1)]
 const b=track[max(0,i-3)],c=track[min(track.length-1,i+3)]
 a.a=atan2(c.x-b.x,c.z-b.z)
 if(i)length+=hypot(a.x-before.x,a.y-before.y,a.z-before.z)
 a.d=length
}
const summit=track[peakIndex]
// Work in 3D arc length. The hill is compressed, so all velocities below
// use scene units. Speed is zero at each of the three places we dismount.
const flatSpeed=8.4,gravity=15.6
for(let i=0;i<track.length;i++){
 const a=track[i],b=track[max(0,i-6)],c=track[min(track.length-1,i+6)]
 const span=c.d-b.d,g=a.slope=(c.y-b.y)/span
 const bend=abs(wrap(c.a-b.a))/span
 // Limited climbing power, downhill freewheel, lateral acceleration cap.
 const desired=flatSpeed*(1+1.43*max(0,-g))/(1+2.55*max(0,g))
 a.v=min(desired,13.8,Math.sqrt(11.6/max(bend,.001)))
 if(!i||i===peakIndex||i===track.length-1){a.v=0;continue}
 const prev=track[i-1],ds=a.d-prev.d
 // Push off from rest. As we leave the pass, gravity replaces the rider.
 const push=i<peakIndex?7.8:7.8*(1-smooth(4.8,8.4,a.d-summit.d))
 const accel=push-gravity*g-.16-.018*prev.v*prev.v
 a.v=min(a.v,Math.sqrt(max(0,prev.v*prev.v+2*ds*accel)))
}
// Look ahead from a bend or a stop, leaving more braking distance on
// the descent. This is done once, independently of the render frame rate.
for(let i=track.length-2;i>0;i--){
 const a=track[i],b=track[i+1],brake=7.3+10*a.slope
 a.v=min(a.v,Math.sqrt(b.v*b.v+2*(b.d-a.d)*brake))
}
track[0].cost=0
for(let i=1;i<track.length;i++){
 const a=track[i-1],b=track[i]
 cost+=2*(b.d-a.d)/(a.v+b.v)
 b.cost=cost
}
// Integrate the linearly varying speed within each interval. Interpolating
// position linearly in time would make the bike jerk at push-off and rest.
function at(s){
 let i=0,j=track.length-1
 s=N.clamp(s,0,cost)
 while(j-i>1){const k=(i+j)>>1;if(track[k].cost<=s)i=k;else j=k}
 const a=track[i],b=track[j],t=s-a.cost
 const v=N.mix(a.v,b.v,t/(b.cost-a.cost))
 const f=N.clamp(t*(a.v+v)*.5/(b.d-a.d))
 return {x:N.mix(a.x,b.x,f),z:N.mix(a.z,b.z,f),y:N.mix(a.y,b.y,f),d:N.mix(a.d,b.d,f),a:a.a+f*wrap(b.a-a.a),v}
}
const contact={},saved=new Map()
let active='',elapsed=0,distance=0,turn=0,holding=false,speed=1,frame=null,screenKey='',tread=[],wasShaded=false
const route=()=>active==='up'||active==='down'
// Both junctions share the exact end cross-sections of the mountain
// mesh. Keep the whole taper flat where it meets the paved footpath.
function init(){
 if(!J.root||J.root.userData.junction)return
 const g=J.road.geometry,src=g.attributes.position.array
 const geo=new THREE.BufferGeometry(),coords=[],uv=[],idx=[]
 const row=(i,span,metres,start=false)=>{
  const a=track[i],left=-cos(a.a),north=sin(a.a)
  for(let k=0;k<3;k++){
   const w=span*(k-1),at=coords.length/3
   if(i===1||i===easternEdge){
    const j=((i-1)*3+k)*3
    coords.push(src[j],src[j+1],src[j+2])
   }else coords.push(a.x+w*left,0,a.z+w*north)
   uv.push((k-1)*1.65,metres)
   if(k&&!start)idx.push(at-4,at-3,at-1,at-1,at-3,at)
  }
 }
 // The vertex rows run from the cyclist's left to right.
 const u=cos(PI/18),v=sin(PI/18)
 for(let k=0;k<3;k++){
  coords.push(src[k*3]+3.64*u,0,src[k*3+2]+3.64*v)
  uv.push(1.65*(k-1),-3.64)
 }
 row(1,1.65,0)
 let s=g.attributes.ljSurface.getY((lane.length-1)*3)
 for(let i=easternEdge;i<track.length;i++){
  
  if(i>easternEdge)s+=track[i].d-track[i-1].d
  row(i,1.65,s,i===easternEdge)
 }
 geo.setAttribute('position',new THREE.Float32BufferAttribute(coords,3))
 geo.setAttribute('ljSurface',new THREE.Float32BufferAttribute(uv,2))
 geo.setIndex(idx);geo.computeVertexNormals()
 const o=new THREE.Mesh(geo,J.road.material);o.receiveShadow=true;o.name='龙井 · 东西两处山口';o.renderOrder=-1
 J.root.add(o);J.root.userData.junction=o
}
function shadow(enable){
 if(enable===wasShaded)return
 wasShaded=enable
 if(enable){
  for(const root of [p.root,p.vehicle.root])root.traverse(o=>{
   if(o.isMesh&&!o.material?.transparent&&!o.material?.isMeshBasicMaterial){
    saved.set(o,o.castShadow);o.castShadow=true
   }
  })
 }else{for(const [o,v] of saved)o.castShadow=v;saved.clear()}
 V.relight()
}
// Both wheels have the same 72-edge centre tread. The nearest contact
// can lie between vertices, at a change of grade. Intersect the bicycle
// centre plane with the actual diagonals and seams of the two lane strips.
const cuts=[],cutHeights=[]
function support(){
 if(!route()||p.cycle<.99999||p.altitude===0||p.altitude===summit.y)return
 const rig=p.vehicle,front=rig.front,back=rig.back
 if(!tread.length){
  const v=front.geometry.attributes.position
  for(let i=0;i<v.count;i++){
   const y=v.getY(i),z=v.getZ(i)
   if(y*y+z*z>.339*.339)tread.push({y,z,a:atan2(z,-y)})
  }
  tread.sort((a,b)=>a.a-b.a)
  tread.push(tread[0])
 }
 const u=sin(p.angle),v=cos(p.angle),spin=front.rotation.x,cs=cos(spin),ss=sin(spin),bx=rig.bike.position
 const road=J.road.geometry.attributes.position.array
 let count=0
 const edge=(i,j)=>{
  const x=road[i]-p.x,z=road[i+2]-p.z,X=road[j]-p.x,Z=road[j+2]-p.z
  const a=v*x-u*z,b=v*X-u*Z
  if((a<0)===(b<0))return
  const t=a/(a-b),s=u*(x+t*(X-x))+v*(z+t*(Z-z))
  if((s<-.41&&s> -1.24)||(s>.76&&s<1.59)){
   cuts[count]=s
   cutHeights[count++]=road[i+1]+(road[j+1]-road[i+1])*t
  }
 }
 let a=1,b=track.length-1
 while(a<b){const k=(a+b)>>1;if(track[k].d<distance-2.43)a=k+1;else b=k}
 for(let j=a;j<=easternEdge&&track[j].d<=distance+2.43;j++){
  const k=(j-1)*9
  edge(k,k+3);edge(k+3,k+6)
  if(j<easternEdge){edge(k+3,k+12);edge(k+3,k+9);edge(k+6,k+12)}
 }
 function wheel(centre,cp,sp){
  let offset=-10,s0=0,h0=0,low=false
  for(const r of tread){
   const yy=cs*r.y-ss*r.z
   if(yy>-.30){low=false;continue}
   const y=2*(centre.y+bx.y+yy)
   const z=2*(centre.z+bx.z+ss*r.y+cs*r.z)
   const h=cp*y-sp*z,s=sp*y+cp*z
   offset=max(offset,J.height(p.x+u*s,p.z+v*s)-h)
   if(low)for(let j=0;j<count;j++){
    const q=cuts[j]
    if((q-s0)*(q-s)<0)offset=max(offset,cutHeights[j]-h0-(h-h0)*(q-s0)/(s-s0))
   }
   s0=s;h0=h;low=true
  }
  return offset
 }
 let angle=p.grade
 for(let k=0;k<5;k++){
  const cp=cos(angle),sp=sin(angle),f=wheel(front.position,cp,sp),r=wheel(back.position,cp,sp)
  p.altitude=max(f,r)+.000001
  if(abs(f-r)<2e-9||k===4)break
  angle+=(r-f)*cp/1.994
 }
 p.grade=angle
 for(const o of [p.root,rig.root]){o.position.y=p.altitude;o.rotation.x=p.grade}
}

function controls(){
 const el=$('outing')
 if(!el)return
 const state=active+(holding?'Hold':'')
 if(screenKey===state)return
 screenKey=state;el.hidden=!active
 document.body.classList.toggle('on-outing',!!active)
 el.setAttribute('role','group')
 if(!active){el.replaceChildren();return}
 const items=active==='lake'?[['ride','去龙井村'],['exit','回到岸边']]:
   active==='top'?[['down','沿东坡下山'],['land','直达湖边']]:
   [[holding?'resume':'hold',holding?'正常骑':'慢一点'],['finish',active==='up'?'直达山口':'直达湖边']]
 const title=active==='lake'?'西湖':active==='top'?'龙井山口':active==='up'?'西坡上山':'东坡下山'
 el.innerHTML='<span>'+title+'</span>'+items.map(([k,l],i)=>'<button data-outing="'+k+'"><kbd>'+(i?'F':'E')+'</kbd>'+l+'</button>').join('')
}
function clear(){
 const was=active
 active='';holding=false;screenKey=was||screenKey
 p.grade=0;p.altitude=0;shadow(false);frame=null;elapsed=0;speed=1
 M.keys.clear();M.stick.x=M.stick.y=0
 controls()
}
function exit(resetView=true,finishLoop=false){
 if(!active)return
 const lake=active==='lake',t=lake?shore:finishLoop?landing:H,angle=lake?B.UI.facing(shore):finishLoop?track.at(-1).a:wrap(track[0].a+PI)
 clear();M.cancel(true);M.assign(t,angle)
 if(!resetView){V.rideWidth=0;V.buffer.set(p.x,0,p.z);V.lens()}
 if(resetView){V.reset(p);V.relight()}
 B.Audio?.cycle(0);B.UI?.update()
}
function use(a){
 active=a;turn=p.angle;elapsed=0;distance=a==='down'||a==='top'?summit.d:0;holding=false;speed=1
 M.keys.clear();M.stick.x=M.stick.y=0
 shadow(a!=='lake');controls()
}
function begin(a){
 if(active||S.paused||S.opening||p.jump||p.cycle||p.ride||M.action)return false
 const anchor=a==='lake'?shore:H
 if(N.dist(p,anchor)>.09)return false
 M.cancel(true);B.UI.dismiss()
 frame={x:V.buffer.x,y:V.buffer.y,z:V.buffer.z}
 p.x=anchor.x;p.z=anchor.z
 if(V.baseW/V.zoom>=79)B.UI.homeView()
 use(a)
 if(O.reduced&&a==='up'){end('up');M.step(0);V.follow(p,0)}
 return true
}
function end(direction){
 p.speed=0;p.velocity.x=p.velocity.z=0;p.ride=p.cycle=p.crank=p.balance=p.grade=0
 if(direction==='down'){exit(true,true);return}
 const last=summit
 p.x=last.x;p.z=last.z;p.altitude=last.y;p.angle=last.a
 use('top');V.relight()
}
// Use the road triangles themselves. Projecting onto sea level would put a
// touch on the ridge several metres behind the visible bend.
let picker
function pickLane(x,y){
 if(S.opening||S.paused||!J.root?.visible||V.w>170||route())return false
 const junction=J.root.userData.junction
 if(!junction||!J.road||!J.ground)return false
 const ndc={x:2*x/V.width-1,y:1-2*y/V.height}
 picker??=new THREE.Raycaster()
 picker.setFromCamera(ndc,V.camera)
 const [hit]=picker.intersectObjects([J.road,junction,J.ground],false)
 if(!hit||hit.object===J.ground)return false
 const q=hit.point
 // Don’t let a tap on a shop in front of the hill pass through its roof.
 for(const entry of V.buildings.values()){
  if(!entry.root.visible||!entry.page||entry.rise<.89)continue
  const {aabb}=entry.building
  const f=V.unproject(x,y,entry.building.h)
  if(!f||q.y>=entry.building.h)continue
  if(f.x>aabb[2]||f.z>aabb[3]||q.x<aabb[0]||q.z<aabb[1])continue
  const face=entry.page.children[0]
  if(face?.isMesh&&face.material?.opacity>.2&&picker.intersectObject(face,false)[0]?.distance<hit.distance-.03)return false
 }
 if(active==='top')return command('down')
 if(active==='lake')return command('ride')
 if(active||p.jump)return false
 if(N.dist(p,H)<.1&&!M.action&&!p.cycle&&!p.ride){
  if(S.busy)B.UI.dismiss()
  if(begin('up'))return true
 }
 B.UI.trigger(H)
 return true
}
function command(c){
 if(!active||S.paused)return false
 if(c==='exit'){exit();return true}
 if(c==='ride'&&active==='lake'){
   exit()
   M.go(H,()=>B.UI.trigger(H));return true
 }
 if(c==='land'&&active==='top'){exit(true,true);return true}
 if(c==='down'&&active==='top'){if(O.reduced)exit(true,true);else use('down');return true}
 if(!route())return false
 if(c==='finish'){
  const dir=active;end(dir)
  if(dir==='up'&&active){M.step(0);V.follow(p,0);V.relight()}
  return true
 }
 if(c==='hold'||c==='resume'){
  holding=c==='hold';controls()
  if(O.reduced)speed=holding?.41:1
  return true
 }
 return false
}
function key(code){
 if(!active)return false
 if(code==='Escape')return command('exit')
 if(active==='top'&&['ArrowDown','ArrowRight','KeyD','KeyS'].includes(code))return command('down')
 if(code==='KeyE'||code==='KeyF'){
  const i=code==='KeyE'?0:1
  const c=$('outing')?.querySelectorAll('button')[i]?.dataset.outing
  if(c)command(c)
  return true
 }
 return code==='Space'||code.startsWith('Arrow')||['KeyW','KeyA','KeyS','KeyD','ShiftLeft','ShiftRight'].includes(code)
}
function advance(dt){
 if(!active)return false
 if(active==='lake'){elapsed+=dt;return true}
 if(active==='top'){
  elapsed+=dt
  p.angle=wrap(summit.a+wrap(.82-summit.a)*smooth(.065,.708,elapsed))
  return true
 }
 speed+=((holding?.38:1)-speed)*(1-exp(-dt*6.72))
 const down=active==='down',prep=.34,mount=.686,aboard=prep+mount,begin=aboard-.048
 const moving=down?cost-summit.cost:summit.cost,brake=begin+moving,alight=.58,stop=brake+alight
 const before=p.cycle
 elapsed=min(elapsed+dt*speed,stop)
 const now=elapsed,spot=at((down?summit.cost:0)+N.clamp(now-begin,0,moving))
 const direction=spot.a
 p.angle=wrap(turn+wrap(direction-turn)*smooth(0,prep,now))
 const rank=N.clamp(min((now-prep)/mount,1-(now-brake)/alight))
 p.cycle=rank;p.ride=0;p.balance=0;p.push=0;p.air=0
 // A lower gear keeps the pedals turning uphill. On the descent push
 // off, hold both pedals level while coasting, then set up to unclip.
 const kick=N.clamp((spot.d-summit.d)/8.4)
 const turns=down?1.25*kick*(1+kick*(1-kick))+.75*smooth(length-8.3,length,spot.d)
                  :10*(spot.d+1.58*spot.y)/(summit.d+1.58*summit.y)
 p.crank=wrap(2*PI*turns)
 const dx=spot.x-p.x,dz=spot.z-p.z,travel=abs(spot.d-distance)
 p.x=spot.x;p.z=spot.z;p.speed=travel/dt;p.velocity.x=dx/dt;p.velocity.z=dz/dt;p.travel+=travel;S.walked+=travel
 if(rank>.5)p.vehicle.advance('bike',travel*.5)
 p.foot='stone';distance=spot.d
 J.contact(p.x,p.z,p.angle,contact);p.altitude=contact.y;p.grade=contact.pitch
 if(before<.52&&rank>=.52)B.Audio?.fx('joint','stone')
 if(before>.08&&rank<=.08)B.Audio?.fx('step','stone')
 if(now>=stop-1e-8)end(active)
 return true
}
function follow(){
 if(!active)return false
 // Otherwise the cached shadow lags behind both wheels on switchbacks.
 if(route()||active==='top'&&elapsed<1.02)V.relight()
 const aspect=V.baseW/V.baseH,k=V.baseW/V.zoom
 if(active==='lake'){
  const t=O.reduced?1:smooth(0,1.12,elapsed)
  V.buffer.set(N.mix(frame.x,46.2,t),0,N.mix(frame.z,-18.54,t))
  V.rideWidth=N.mix(k,max(k,74,42*aspect),t)
 }else{
  const m=active==='top'?1:1-smooth(.15,18,abs(distance-summit.d))
  const focusX=p.x+V.right.x*1.88*m,focusZ=p.z+V.right.z*1.88*m
  const start=active==='up'?smooth(0,.84,elapsed):1
  const targetY=p.altitude+m*(aspect<1?1.56:3.29)
  V.buffer.set(N.mix(frame.x,focusX,start),N.mix(frame.y,targetY,start),N.mix(frame.z,focusZ,start))
  const width=N.mix(max(k,aspect*19.6),max(k,29,aspect*28.4),m)
  V.rideWidth=N.mix(k,width,start)
 }
 V.lens()
 return true
}
B.Outing={init,begin,pickLane,advance,support,follow,exit,key,command,controls,at,track,length,cost,flatSpeed,summit,landing,peakIndex,
 get active(){return active},get riding(){return route()},get holding(){return holding},get elapsed(){return elapsed},get distance(){return distance}}
})()
