/* Travel is integrated in fixed steps. The camera and the soundscape consume the same contacts. */
(()=>{
'use strict'
if(!window.THREE)return
const {T,V}=ModelKit,{Nav:N,state:S,settings:O,plan:map,View:view,smooth,toast,$}=Bay
const {sin,cos,PI,abs,atan2,hypot,min,max,sign,sqrt,exp}=Math
const p={x:0,z:0,angle:.48,speed:0,travel:0,ride:0,cycle:0,crank:0,gearing:1,balance:0,vy:0,jump:null,altitude:0,air:0,foot:'stone',sit:0,velocity:{x:0,z:0},board:false}
const keys=new Set(),stick={x:0,y:0},wrap=x=>atan2(sin(x),cos(x)),stepTo=(a,b,c)=>a+N.clamp(b-a,-c,c)
let body,vehicle,spot,route=[],wish=null,auto=false,autoLength=0,manual=false,noAuto=false,target=null,atGoal=null,markTime=0,prevPlants=0,startedBoard=0,freezeUntil=0,sub=0,hot=null,wasKey=false
let approach=null,action=null,walkCycle=0,prevSegment=[],awaitLand=false,ignore=false
const rev=PI/2,forward=(angle=p.angle)=>({x:sin(angle),z:cos(angle)}),next=(pos,d,a=p.angle)=>({x:pos.x+sin(a)*d,z:pos.z+cos(a)*d})
function init(start){
 body=YunCharacter.create({scale:2,shadows:false})
 p.root=body.root;p.body=body;p.root.rotation.order='YXZ'
 vehicle=Bay.Rides.create(2);vehicle.root.rotation.order='YXZ';p.deck=vehicle.board;p.vehicle=vehicle;view.town.add(vehicle.root)
 body.spot.removeFromParent()
 spot=contactMesh()
 view.town.add(spot)
 assign(start,start.angle??.492)
 return p
}
// The street has one short-range occlusion pass for both soles and all
// visible tyres. A mounting rider can have a shoe and wheels on the ground
// at the same instant. The prop used by the paper diorama stays independent.
const sole=V(),heel=V(),toe=V(),localContact=V()
let marks=0
function contactMesh(){
 const g=new T.BufferGeometry(),uv=[],ix=[]
 for(let j=0;j<6;j++){
  const i=j*4
  uv.push(0,0,0,1,1,1,1,0);ix.push(i,i+1,i+2,i,i+2,i+3)
 }
 g.setIndex(ix);g.setDrawRange(0,0);g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 for(const [name,n] of [['position',3],['color',4]])
  g.setAttribute(name,new T.BufferAttribute(new Float32Array(24*n),n).setUsage(T.DynamicDrawUsage))
 const m=new T.MeshBasicMaterial({map:ModelKit.blob,vertexColors:true,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1})
 const o=new T.Mesh(g,m)
 o.name='移动投影';o.frustumCulled=false
 return o
}
function mark(x,z,yaw,width,depth,alpha){
 if(alpha<.006)return
 const {position,color}=spot.geometry.attributes,c=cos(yaw),s=sin(yaw)
 for(let j=0;j<4;j++){
  const i=4*marks+j,u=j<2?-width:width,v=j===0||j===3?-depth:depth
  position.setXYZ(i,x+c*u+s*v,.008,z+c*v-s*u)
  color.setXYZW(i,.0075,.0086,.0144,alpha)
 }
 marks++
}
function contacts(){
 if(!spot||!body)return
 const hill=!!(Bay.Outing?.riding||Bay.Outing?.active==='top')
 // The mountain material owns both tyre contacts on graded triangles.
 // The boarding points and the summit have level paving.
 const r=p.root,level=r.position.y,flat=hill?level:0
 spot.visible=r.visible&&level-flat<.35&&(!hill||abs(p.grade)<.0001&&p.cycle<1)
 if(!spot.visible)return
 spot.position.set(r.position.x,flat,r.position.z);spot.rotation.y=r.rotation.y
 marks=0
 for(const {shoe} of body.legs){
  // Endpoints measured on the sole mesh. As a heel lifts, contact moves
  // towards the toe without sliding a single oval across the two feet.
  heel.set(0,0,-.082).applyQuaternion(shoe.quaternion).add(shoe.position)
  toe.set(0,0,.184).applyQuaternion(shoe.quaternion).add(shoe.position)
  const a=1-smooth(.012,.174,2*heel.y+level-flat),b=1-smooth(.012,.174,2*toe.y+level-flat)
  if(a+b<.015)continue
  sole.lerpVectors(heel,toe,.5+.34*(b-a))
  mark(2*sole.x,2*sole.z,shoe.rotation.y,.19,.193+.175*min(a,b),.417*max(a,b))
 }
 if(!hill&&vehicle.bike.visible){
  const b=vehicle.bike.position
  for(const wheel of [vehicle.back,vehicle.front])
   mark(2*b.x,2*(b.z+wheel.position.z),0,.14,.308,.531*smooth(.025,.191,p.cycle))
 }else if(!hill&&vehicle.board.visible){
  const deck=vehicle.board
  for(const wheel of vehicle.rollers){
   localContact.copy(wheel.position).applyQuaternion(deck.quaternion).add(deck.position)
   const gap=level+2*(localContact.y-.033)
   mark(2*localContact.x,2*localContact.z,0,.134,.163,.507*(1-smooth(.007,.154,gap)))
  }
 }
 spot.visible=marks>0
 if(!marks)return
 const g=spot.geometry
 g.setDrawRange(0,6*marks);g.attributes.position.needsUpdate=g.attributes.color.needsUpdate=true
}
function assign(b,a){
 heldDock=null;picture=null;previous=null
 resetManual()
 p.mountSide=1;p.grade=0;p.x=b.x;p.z=b.z;p.angle=Number.isFinite(a)?a:.46;p.ride=0;p.cycle=0;p.crank=0;p.altitude=0;p.jump=null;p.speed=0;p.air=0;p.sit=0;p.balance=0
 p.velocity.x=p.velocity.z=0;p.foot=N.floorAt(p)
 p.push=0;p.phase=0;p.kickWait=0;queuedJump=0;sub=0;p.board=false;manual=false;prevSegment=[];noAuto=false;freezeUntil=0;S.locked=false
 Bay.Life?.welcomeSpace?.(p)
 if(body){for(let j=0;j<5;j++)present(.08);prevPlants=body.plants}
}
function teleport(b,a){
 if(!b||!N.valid(b.x,b.z))return false
 if(Bay.Outing?.active)Bay.Outing.exit(false)
 if(S.opening)Bay.App.finish()
 cancel(true);assign(b,a);const city=N.city(p)
 view.reveal(city);S.town=city;S.shown=city;view.reset(p);view.cull(true);view.relight()
 Bay.UI?.townChanged(city);view.update(0);view.draw();view.remember();return true
}
let heldDock=null
function stopPath(){
 picture=null
 if(trip){
  // Do not sample the replacement trip when a second click arrives
  // during stowage. The first parked vehicle still owns its contact.
  if(trip.entered){
   heldDock=(p.cycle||p.ride)?dockOffset():null
   if(heldDock)heldDock.phase=p.cycle||p.ride
  }
  // Do not hand the old trajectory or its compressed velocity to the
  // next input. Settle on the current contact before turning or remounting.
  stationary();resetManual();stow=!!(p.cycle||p.ride)
  Bay.Traffic?.reserve(null);Bay.Life?.reserve?.(null);trip=null
 }
 queuedJump=0
 if(!p.ride)p.push=0
 route.length=0;target=null;auto=false;noAuto=false;wish=null;atGoal=null;autoLength=0;Bay.UI?.destination(null)
}
function unpose(force=false){
 if(action){
  if(force){Bay.Life?.release(action);action=null;p.sit=0}
  else if(!action.exiting){action.exit=action.time;action.exiting=true;action.elapsed=0}
 }
}
function cancel(force=false){
 resetManual();stow=!!(p.cycle||p.ride)
 keys.clear();stick.x=stick.y=0
 p.speed=0;p.velocity.x=p.velocity.z=0;manual=false;awaitLand=false
 stopPath();Bay.UI?.releaseStick();Bay.Audio?.roll(0);Bay.Audio?.cycle(0)
 if(force)unpose(true)
}
function readControl(){
 let x=(+keys.has('KeyD')||+keys.has('ArrowRight'))-(+keys.has('KeyA')||+keys.has('ArrowLeft'))+stick.x
 let y=(+keys.has('KeyS')||+keys.has('ArrowDown'))-(+keys.has('KeyW')||+keys.has('ArrowUp'))+stick.y
 const length=hypot(x,y)
 if(length<.078)return null
 return {a:atan2(x*view.right.x+y*view.back.x,x*view.right.z+y*view.back.z),amount:min(1,length)}
}
// One tap, one mode. The boarding animation starts on the selected spot.
// A kerb offset is limited to one step and is part of getting on or off.
let trip=null,queuedJump=0
p.push=0;p.phase=0;p.kickWait=0
function pace(mode,L){
 return mode==='walk'?5.24:mode==='board'?(O.reduced?8.8:10.2):min(37,13.2+32*L/(L+136))*(O.reduced?.85:1)
}
function book(destination,exact=false,prefer=null){
 const span=N.dist(p,destination)
 const walking=O.walkOnly||!prefer&&span<=7.35
 let mode=walking?'walk':prefer==='board'?'board':span>25?'bike':'board'
 let tr=Bay.Trips.plan(p,destination,mode)
 let onFoot=mode==='walk'?tr:null
 const fitVehicle=(cand,m,base)=>cand&&!cand.unsafe&&cand.j>cand.i&&
  cand.length-cand.inset-cand.outset>=(m==='board'?4.12:5.6)&&
  cand.length<=base+(m==='bike'?min(3.25,.2+.045*base):min(1.12,.075*base))&&
  Bay.Traffic?.departure?.(cand)!==false
 const allowance=(m,d)=>m==='bike'?min(3.25,.2+.045*d):min(1.12,.075*d)
 // Compare against actual walkable distance before choosing or upgrading
 // a vehicle. Never let city borders, bridges, or a small vehicle detour
 // near the 7.35 m / 25 m thresholds force a mode switch.
 if(mode!=='walk'&&tr&&!tr.unsafe&&(tr.length>span+allowance(mode,span)||mode==='board'&&tr.length>25&&!prefer)){
  onFoot=Bay.Trips.plan(p,destination,'walk')
  if(onFoot&&tr.length>onFoot.length+allowance(mode,onFoot.length)){
   tr=onFoot;mode='walk'
  }
 }
 if(!O.walkOnly&&!exact&&prefer!=='board'){
  if(!onFoot&&(mode==='walk'||mode==='board'&&(!tr||tr.unsafe||tr.length>25))){
   onFoot=Bay.Trips.plan(p,destination,'walk')
  }
  const base=onFoot?.length??(tr&&!tr.unsafe?tr.length:span)
  if(base>25&&mode!=='bike'){
   const longer=Bay.Trips.plan(p,destination,'bike')
   if(fitVehicle(longer,'bike',base)){tr=longer;mode='bike'}
  }else if(base>7.35&&base<=25&&mode==='walk'&&span<=7.35){
   const rolled=Bay.Trips.plan(p,destination,'board')
   if(fitVehicle(rolled,'board',base)){tr=rolled;mode='board'}
  }
 }
 if(mode!=='walk'&&(!tr||tr.unsafe||tr.j<=tr.i||tr.length-tr.inset-tr.outset<(mode==='board'?4.12:5.6)||Bay.Traffic?.departure?.(tr)===false)){
  mode='walk';tr=onFoot||Bay.Trips.plan(p,destination,mode)
 }
 if(!tr)return null
 const bike=mode==='bike',board=mode==='board',walk=mode==='walk'
 const {track,i,j,inset,outset,length}=tr,L=length-inset-outset
 const facing=track[i].a
 const turn=abs(wrap(facing-p.angle))
 const prep=O.reduced?0:min(.245,turn/10.6)
 const mount=walk?0:(O.reduced?.22:bike?.673:.56)+inset*(O.reduced?.054:.121)
 const alight=walk?0:(O.reduced?.20:bike?.554:.472)+outset*(O.reduced?.054:.14)
 const launch=prep,aboard=launch+mount,begin=board?aboard-.20*(O.reduced?.35:1):aboard
 // Make the clock follow the surveyed path. Cost only increases in bends.
 // A longer straight takes longer; there is no deadline or catch-up burst.
 let cost=0
 for(let k=0;k<track.length;k++){
  const q=track[k],prev=track[k-1]
  if(k>i&&k<=j){
   const ds=q.d-prev.d
   cost+=ds+min(ds*(bike?1.65:board?.92:.26),abs(wrap(q.a-prev.a))*(bike?1.14:board?.6:.12))
  }
  q.cost=cost
 }
 // On long rides use the wider view and a bounded cruising speed. The
 // same gear schedule is used in both directions and at every frame rate.
 const cruise=pace(mode,L)
 const moving=walk?max(.16,cost/cruise+.18):bike?max(1.05,cost/cruise+.59):max(1.04,cost/cruise+.535)
 const brake=begin+moving,duration=brake+alight
 const stroke=board&&!O.reduced&&L>=4.12
 Object.assign(tr,{bike,board,walk,prep,mount,alight,duration,launch,aboard,brake,begin,
   moving,stroke,L,angle:p.angle,elapsed:0,idx:0,distance:0,cost,cruise,blocked:0,recheck:0,wait:0,
   revolutions:max(1,Math.round(moving*1.065)),start:{x:p.x,z:p.z},destination,entered:false})
 if(stroke){
  tr.kick=min(.451,(brake-aboard)*.724)
  tr.cut=aboard+.58*tr.kick
  tr.heel=.885+tr.kick*.32*5.15
  tr.release=tr.heel+.89675
  // A tight turn may sweep the rear wheels through the road foot. Check
  // the planted ankle across the kick before we lift it off the board.
  // Keep the same distance clock through the bend, with both feet aboard.
  const heel=pointAt(tr,inset+tr.heel)
  const ankle=Bay.Trips.along(heel,heel.a,.28,.462)
  for(let k=1;k<=12;k++){
   const q=pointAt(tr,inset+tr.heel+.89675*k/12)
   const side=(ankle.x-q.x)*cos(q.a)-(ankle.z-q.z)*sin(q.a)
   if(!N.valid(ankle.x,ankle.z)||abs(side-.462)>.035||abs(wrap(q.a-heel.a))>.16){tr.coastKick=true;break}
  }
 }
 return tr
}
// Carry speed through a changed destination. Corner limits and braking
// propagate back along the new wheel track, so a very short correction
// can slow down without replaying the initial push or pedal stroke.
function rollingTrip(dest,mode){
 const tr=Bay.Trips.rejoin(p,dest,mode)
 if(!tr)return null
 const {track,j,length,outset}=tr,L=track[j].d
 const bike=mode==='bike',board=!bike,cruise=pace(mode,L)
 if(!(L>.018))return null
 // Keep the rider's entry speed even if a nearer target lowers the
 // cruising speed. A short correction may need stronger final braking.
 const entry=p.speed*p.speed,accel=bike?30:16
 const decel=max(bike?max(32,p.speed*1.86,cruise*1.82):22,entry/(2*L))
 const initialBrake=tr.runIn?max(decel,entry/(2*tr.runIn)):decel
 for(let i=0;i<=j;i++){
  const q=track[i]
  q.pace=i===j?0:sqrt(max(cruise*cruise,entry-2*decel*q.d))
  if(i){
   const prev=track[i-1],turn=abs(wrap(q.a-prev.a)),d=q.d-prev.d
   if(turn>.0001){
    const limit=max(1.45,(bike?3.65:4.33)*d/turn)
    q.pace=min(q.pace,limit);prev.pace=min(prev.pace,limit)
   }
  }
 }
 for(let k=j-1;k>=0;k--){
  const a=track[k],b=track[k+1]
  const brake=a.d<tr.runIn?initialBrake:decel
  a.pace=min(a.pace,sqrt(b.pace*b.pace+2*brake*(b.d-a.d)))
 }
 track[0].pace=min(max(.46,p.speed),track[0].pace)
 track[0].at=0
 for(let k=1;k<=j;k++){
  const a=track[k-1],b=track[k],d=b.d-a.d
  b.pace=min(b.pace,sqrt(a.pace*a.pace+2*accel*d))
  b.at=a.at+2*d/(a.pace+b.pace)
 }
 const moving=track[j].at,alight=(O.reduced?.2:bike?.554:.472)+outset*(O.reduced?.054:.14)
 // On a short correction there may be no time for a full revolution.
 // Leave the pedals where the rider coasts instead of snapping the crank
 // to an upright position in the last few frames.
 const turns=max(0,Math.round(moving*1.065+p.crank/(2*PI)))
 const work=moving-.5*min(.28*moving,.45),stroke=turns*2*PI-p.crank
 const spin=stroke<4*work||stroke>9.4*work?work*2*PI*1.065:stroke
 Object.assign(tr,{bike,board,walk:false,rolling:true,stroke:false,prep:0,mount:0,aboard:0,launch:0,begin:0,
  angle:p.angle,start:{x:p.x,z:p.z},destination:dest,elapsed:0,distance:0,idx:0,blocked:0,wait:0,
  cruise,L,cost:L,moving,brake:moving,alight,duration:moving+alight,entered:true,span:trip?.span,
  crankFrom:p.crank,spin,revolutions:turns})
 return tr
}
function alongClock(tr,time){
 const list=tr.track
 let lo=0,hi=tr.j
 while(hi-lo>1){const k=(lo+hi)>>1;if(list[k].at<=time)lo=k;else hi=k}
 const a=list[lo],b=list[hi],t=time-a.at
 const d=t*(a.pace+.5*(b.pace-a.pace)*t/(b.at-a.at))
 const f=N.clamp(d/(b.d-a.d))
 return {x:N.mix(a.x,b.x,f),z:N.mix(a.z,b.z,f),a:wrap(a.a+wrap(b.a-a.a)*f),d:a.d+d,index:lo}
}
function redirect(dest,arrival,mode){
 const next=rollingTrip(dest,mode)
 if(!next||Bay.Traffic?.reserve(next)===false)return false
 // Reserve the complete replacement before publishing its first frame.
 // Never pass through stopPath: it parks both feet and resets velocity.
 Bay.Life?.reserve?.(next)
 trip=next;target=next.nodes.at(-1);route.length=0;route.push(target)
 atGoal=arrival;autoLength=next.length;auto=next.board;noAuto=!auto
 keys.clear();stick.x=stick.y=0;resetManual();manual=false;heldDock=null
 Bay.UI?.destination(target,route)
 return true
}

function follow(points,arrival=null,exact=false){
 if(!points?.length)return false
 if(Bay.Outing?.active)Bay.Outing.exit()
 const dest=points.at(-1)
 if(N.dist(p,dest)<.005){stopPath();if(arrival)arrival();return true}
 let activeBoard=false
 if(!action&&!p.jump&&!O.walkOnly){
  const moving=trip?.entered&&!trip.walk&&trip.elapsed<trip.brake
  if(moving&&N.dist(dest,target)<.005){
   trip.pending=null;atGoal=arrival;Bay.UI?.destination(target,route);return true
  }
  if(moving&&trip.elapsed<trip.aboard+(trip.stroke?trip.kick:0)){
   // Complete the weight transfer on the current foot. Multiple taps
   // during a push replace only the pending destination.
   trip.pending={dest,arrival,exact};atGoal=null
   Bay.UI?.destination(dest,[dest]);return true
  }
  const mode=moving?trip.mode:!trip&&p.ride===1&&!stow?'board':null
  activeBoard=mode==='board'
  if(mode&&redirect(dest,arrival,mode))return true
 }
 const tr=book(dest,exact,activeBoard?'board':null)
 if(!tr)return false
 unpose();stopPath();manual=false
 trip=tr;route=tr.nodes.slice(1);target=route.at(-1)
 atGoal=arrival;autoLength=tr.length;auto=tr.board;noAuto=!auto
 if(!p.ride&&!p.cycle&&!p.jump&&!action){
  tr.entered=Bay.Traffic?.reserve(tr)!==false
  if(tr.entered)Bay.Life?.reserve?.(tr)
 }
 Bay.UI?.destination(target,route)
 return true
}
function go(point,after=null,exact=false){
 return !!point&&follow([point],after,exact)
}
function goBridge(id,to){
 const b=map.ports.find(q=>q.id===id)
 if(!b)return
 const [a,z]=to===b.toCity?[b.a,b.b]:[b.b,b.a],dx=(z[0]-a[0])/b.length,dz=(z[1]-a[1])/b.length
 const end=N.pt(...z),landing=N.nearest(N.pt(z[0]+dx*3.5,z[1]+dz*3.5),3.6)||end
 if(go(landing))toast(b.name+' · 去'+map.towns[to]+'，可以随时接手。',1750)
}
function pointAt(tr,d,byCost=false){
 const list=tr.track,key=byCost?'cost':'d'
 const hi=byCost?tr.j:list.length-1,lo=byCost?tr.i:0
 let a=lo,b=hi
 while(b-a>1){const m=(a+b)>>1;if(list[m][key]<=d)a=m;else b=m}
 const u=list[a],v=list[b],f=N.clamp((d-u[key])/(v[key]-u[key]||1))
 return {x:N.mix(u.x,v.x,f),z:N.mix(u.z,v.z,f),d:N.mix(u.d,v.d,f),a:wrap(u.a+wrap(v.a-u.a)*f),index:a}
}
// Integral of an acceleration, cruise and braking envelope, normalised to
// have an exact end. The front and rear wheels share this arc-length clock.
function coast(t,r=.2,s=.26){
 const k=1-(r+s)*.5
 return t<=0?0:t>=1?1:t<r?t*t/(2*r*k):t>1-s?1-(1-t)**2/(2*s*k):(t-r*.5)/k
}
function positionAt(tr,time){
 const {prep,aboard,begin,brake,moving,alight,cost,inset,outset,length,track,i,j}=tr
 if(time<=prep)return {...track[0],a:track[i].a,index:0}
 if(time<begin){
   const t=smooth(.223,.612,(time-prep)/tr.mount),q=pointAt(tr,inset*t)
   q.a=track[i].a;return q
 }
 if(time>=brake){
   const t=alight?smooth(.388,.777,(time-brake)/alight):1,q=pointAt(tr,length-outset+outset*t)
   q.a=track[j].a;return q
 }
 let u=N.clamp((time-begin)/moving)
 if(tr.rolling)return alongClock(tr,time)
 if(tr.stroke){
  const {kick,heel,release,cut}=tr
  const a=aboard+.32*kick
  if(time<aboard){
   const q=N.clamp((time-begin)/(aboard-begin))
   return pointAt(tr,inset+.885*q*q*(1.86-.86*q))
  }
  if(time<a)return pointAt(tr,inset+.885+5.15*(time-aboard))
  if(time<=cut){
   const phase=(time-aboard)/kick
   const slope=(smooth(.27,.648,phase)-smooth(.27,.648,.32))/(smooth(.27,.648,.58)-smooth(.27,.648,.32))
   return pointAt(tr,inset+heel+.89675*slope)
  }
  const fraction=pointAt(tr,inset+release),q=tr.track[fraction.index],r=tr.track[fraction.index+1]
  const prior=q.cost+(r.cost-q.cost)*(inset+release-q.d)/(r.d-q.d)
  // Leave the kick continuously, glide, then brake to rest. The push
  // curve still pins the rear sole to its actual contact on the ground.
  const span=brake-cut,d=cost-prior,off=time-cut
  const ramp=min(.28,.31*span),stop=min(.48,.39*span)
  const start=min(5.8,1.45*d/span)
  const peak=(d-.5*start*ramp)/(span-.5*(ramp+stop))
  const run=off<ramp?start*off+.5*(peak-start)*off*off/ramp:
   off>span-stop?d-.5*peak*(span-off)**2/stop:
   .5*(start-peak)*ramp+peak*off
  return pointAt(tr,prior+run,true)
 }
 const r=tr.walk?.16:tr.bike?.59:.48
 u=coast(u,min(.29,r/moving),min(.3,r/moving))
 return pointAt(tr,cost*u,true)
}
function transitionSounds(oldBoard,oldBike,oldPush){
 if(oldBoard<.412&&p.ride>=.412)Bay.Audio?.fx('down')
 if(oldBoard<.694&&p.ride>=.694||oldPush<.32&&p.push>=.32)Bay.Audio?.fx('push',p.foot)
 if(oldBoard>.422&&p.ride<=.422)Bay.Audio?.fx('up')
 if(oldBike<.301&&p.cycle>=.301)Bay.Audio?.fx('mount')
 if(oldBike<.824&&p.cycle>=.824)Bay.Audio?.fx('pedal')
 if(oldBike>.891&&p.cycle<=.891)Bay.Audio?.fx('brake')
 if(oldBike>.319&&p.cycle<=.319)Bay.Audio?.fx('dismount')
 p.board=p.ride>.443
}
function stationary(){p.speed=0;p.velocity.x=p.velocity.z=0}
function driveTrip(dt){
 const tr=trip
 if(!tr.entered){
  stationary()
  tr.wait+=dt
  if(tr.wait>=tr.recheck){
   tr.recheck=tr.wait+.061
   tr.entered=Bay.Traffic?.reserve(tr)!==false
   if(tr.entered)Bay.Life?.reserve?.(tr)
   else if(tr.wait>3.18){stopPath();toast('前面有车，等它开过去再走。',1700)}
  }
  return
 }
 // Waits do not create time debt. Resume at the planned cruising pace.
 const now=min(tr.duration,tr.elapsed+dt),pos=positionAt(tr,now)
 const {track,bike,board,walk,launch,aboard,brake,alight,prep}=tr
 // Sweep every crossed sample even on a slow phone. No skipping over
 // a pedestrian or a vehicle just because a frame took longer to draw.
 const nextDistance=pos.d
 if(Bay.Traffic?.clearTrip&&now>prep&&!Bay.Traffic.clearTrip(tr,pos)){
  tr.trafficDelay=(tr.trafficDelay||0)+dt;tr.yielding=(tr.yielding||0)+dt;stationary()
  if(tr.yielding>=.62&&tr.yielding-dt<.62)toast('等车过去，再继续。',1750)
  if(tr.yielding>5.6){stopPath();toast('前面暂时过不去，换个落点试试。',2300)}
  return
 }
 if(Bay.Life?.clearTrip&&now>prep&&(tr.rolling||!walk&&now>launch+(bike&&N.dist(tr.start,map.stops.A07)<.12?0:.095)||pos.d>1e-5)&&!Bay.Life.clearTrip(tr,pos)){
  tr.blocked+=dt;stationary()
  if(tr.blocked>2.14){stopPath();toast('前面有人，稍等一下。',1800)}
  return
 }
 tr.yielding=0;tr.blocked=0;tr.elapsed=now;tr.distance=nextDistance;tr.idx=pos.index
 const oldBoard=p.ride,oldBike=p.cycle,oldPush=p.push
 const t=walk?0:min(tr.rolling?1:smooth(launch,aboard,now),1-smooth(brake,brake+alight,now))
 const stage=walk?0:N.clamp(min(tr.rolling?1:(now-launch)/tr.mount,1-(now-brake)/alight))
 p.cycle=bike?stage:0;p.ride=board?stage:0
 p.push=tr.stroke&&!tr.coastKick&&now>aboard&&now<aboard+tr.kick?(now-aboard)/tr.kick:0
 const roll=N.clamp((now-aboard)/max(.001,brake-aboard))
 if(tr.rolling){
  p.crank=bike?wrap(tr.crankFrom+tr.spin*coast(roll,0,min(.28,.45/tr.moving))):0
  if(board&&oldPush>0){p.push=oldPush+dt/.45;if(p.push>=1)p.push=0}
 }else p.crank=bike?wrap(2*PI*tr.revolutions*coast(roll,min(.24,.49/tr.moving),min(.27,.54/tr.moving))):0
 const a=prep&&now<prep?wrap(tr.angle+wrap(pos.a-tr.angle)*smooth(0,prep,now)):pos.a
 const bend=wrap(track[min(track.length-1,pos.index+6)].a-a)
 p.balance=N.mix(p.balance,board?N.clamp(bend*.58,-.18,.18)*t:0,1-exp(-dt*12))
 p.angle=a
 p.velocity.x=(pos.x-p.x)/dt;p.velocity.z=(pos.z-p.z)/dt
 const travel=hypot(p.velocity.x,p.velocity.z)*dt
 p.speed=travel/dt;p.x=pos.x;p.z=pos.z;p.foot=N.floorAt(p)
 p.travel+=travel;S.walked+=travel
 if(!walk&&now>tr.begin&&now<=brake+dt)vehicle.advance(tr.mode,travel*.5)
 if(bike)p.mountSide=track[now<aboard?tr.i:tr.j].side||1
 if(tr.clock===undefined)tr.clock=now
 if(tr.distance>0&&tr.distance<tr.length){
  const handoff=N.onBridge(pos)
  const boardId=handoff?.bridge.id||''
  if(boardId!==tr.span&&(tr.span||boardId))Bay.Audio?.fx('joint',p.foot)
  tr.span=boardId
 }
 transitionSounds(oldBoard,oldBike,oldPush)
 if(queuedJump&&!p.push){
  queuedJump=0
  if(p.ride>.995){requestJump();if(trip!==tr)return}
 }
 if(nextDistance<tr.length-.02){
   const q=pointAt(tr,min(tr.length,nextDistance+min(12,max(2.8,p.speed*.36))))
   route[0]=q;route.length=1
   if(q.d<tr.length-.02)route.push(target)
 }else{route[0]=target;route.length=1}
 if(tr.pending&&now>=aboard+(tr.stroke?tr.kick:0)){
  const {dest,arrival,exact}=tr.pending;tr.pending=null
  if(go(dest,arrival,exact))return
  Bay.UI?.destination(target,route)
 }
 if(now>=tr.duration-1e-8){
  const done=atGoal
  p.x=target.x;p.z=target.z;stationary();p.push=p.ride=p.cycle=p.crank=p.balance=0;p.board=false
  stopPath();if(done)done()
 }
}
function stroke(dt,active){
 const old=p.push
 if(p.ride<1||p.jump||O.reduced){p.push=0;queuedJump=0;p.kickWait=.054;return}
 if(old>0){
  p.push+=dt/(queuedJump||!active?.146:.45)
  if(p.push>=1){p.push=0;p.kickWait=.727}
 }else if(active){
  p.kickWait-=dt
  if(p.kickWait<=0)p.push=.0001
 }
 if(old<.32&&p.push>=.32&&!queuedJump)Bay.Audio?.fx('push',p.foot)
 if(queuedJump&&!p.push){queuedJump=0;requestJump()}
}
function tap(x,y){
 if(S.paused||!S.started||S.opening)return
 if(p.jump)return
 const face=view.project(p.x,1.76+p.altitude,p.z),size=max(20,view.width/view.w*.68)
 if(view.baseW/view.zoom<79&&abs(face.x-x)<size*.88&&abs(face.y-y)<view.width/view.w*1.62){Bay.Reader?.open('about');return}
 if(Bay.Outing?.pickLane?.(x,y))return
 if(Bay.Outing?.active){
  if(Bay.Outing.active==='lake')Bay.Outing.exit()
  return
 }
 if(Bay.UI?.windowAt?.(x,y))return
 const q=view.unproject(x,y)
 if(!q)return
 const found=Bay.UI?.objectAt(q,x,y);if(found){Bay.UI.trigger(found,true);return}
 const hit=N.nearest(q,2.18)
 const to=Bay.Trips.campusLanding(hit)
 if(to&&N.dist(to,p)>.025&&go(to))return
 if(hit&&Bay.Trips.campusArea(hit,hit)&&(!to||N.dist(to,p)>.025)){
  stopPath();unpose()
  toast('这里落不了脚，试试旁边的空地。',2100)
  return
 }
 if(to){stopPath();unpose();return}
 const b=N.objective(p),side=[b.a,b.b].map(a=>N.pt(...a)).sort((a,b)=>N.dist(a,p)-N.dist(b,p))[0]
 const bridge=view.project(side.x,.12,side.z)
 const direction=abs(bridge.x-face.x)>abs(bridge.y-face.y)?(bridge.x>face.x?'右边':'左边'):(bridge.y>face.y?'下方':'上方')
 const dry=map.land.some(([,paths])=>N.inside(q,paths))
 toast(dry?'这里走不进去，试试旁边的路面。':'这边是水。'+b.name+'在画面'+direction+'。',2300)
}
// One held gesture may set out on a board once. If the verge stops it,
// do not change to walking, resume unasked, or remount on the far side.
let blockedHeading=null,shiftBlocked=false,stow=false
function resetManual(){blockedHeading=null;shiftBlocked=stow=false}
const shiftHeld=()=>keys.has('ShiftLeft')||keys.has('ShiftRight')
const boardLimit=()=>O.reduced?8.8:10.2
function boardGround(q,a=p.angle,mount=false){
 // The 2× rig has axles at ±.444. Share the exact 5-deck (4 ports + ty)
 // wheel, rail, and 1.05 m end-post clearance check with automatic routes.
 if(!N.valid(q.x,q.z)||!N.safeBoard(q,.425))return false
 return Bay.Trips.boardDeckClear(q,a,mount)
}
function boardToggle(){
 if(Bay.Outing?.active||p.jump)return
 if(p.cycle>0)return
 if(trip)stopPath()
 if(p.ride>0||manual){
  manual=false;shiftBlocked=shiftHeld();blockedHeading=null;stow=p.ride>0
  return
 }
 if(O.walkOnly){toast('已选「只走路」，可在「怎么玩」里更改。');return}
 if(!boardGround(p,p.angle,true)||!safeLife(p,.46)){toast('这里不够宽，走到开阔处再上板。',1800);return}
 manual=true;stow=shiftBlocked=false;blockedHeading=null;unpose()
}
function requestJump(){
 if(Bay.Outing?.active)return
 if(S.opening||S.paused||p.jump||action||p.cycle>0||p.ride>.015&&p.ride<.995)return
 if(p.push>0){queuedJump=1;return}
 let velocity=min(p.ride>0?boardLimit():5.5,p.speed),angle=p.angle
 const high=p.ride>.9?.1:.14,up=sqrt(19.62*high),duration=2*up/9.81
 const reach=(duration+.11)*velocity
 for(let j=0;j<=12;j++){
   let q=next(p,reach*j/12,angle)
   if(!N.valid(q.x,q.z)||N.coastZone(q,.158)||!N.safeBoard(q,.067)||!safeLife(q,.21)||p.ride>.9&&!boardGround(q,angle,false)){toast('这里太挤，换块开阔的地面。',1500);return}
 }
 if(trip){if(trip.length-trip.distance<reach+.18)return;stopPath();if(p.ride>.9){manual=true;stow=false}}
 p.jump={clock:0,velocity,angle,up,duration,lift:.105,landed:false,high}
}
function safeLife(q,r=0){return !Bay.Traffic?.blocked(q,r,p)&&!Bay.Life?.blocked(q,r)}
function jumping(dt){
 const j=p.jump;if(!j)return
 j.clock+=dt
 const t=j.clock-j.lift,f=N.clamp(t/j.duration)
 if(t>0&&t<j.duration){
  p.altitude=2*max(0,j.up*t-4.905*t*t);p.air=sin(f*PI);p.vy=j.up-9.81*t
  if(!j.heard){Bay.Audio?.fx(p.ride>.9?'pop':'jump');j.heard=true}
 }else{p.altitude=0;p.air=0;p.vy=0}
 if(t>=j.duration&&!j.landed){j.landed=true;Bay.Audio?.fx(p.ride>.9?'deckLand':'land',p.foot,{wetness:Bay.Currents?.contactWetness?.(p)})}
 if(t>j.duration+.165)p.jump=null
}
function pose(kind,options={}){
 stopPath();p.speed=0;p.velocity.x=p.velocity.z=0;manual=false
 if(action?.kind===kind){unpose();return}
 action={kind,time:0,exiting:false,elapsed:0,weight:0,...options}
}
function nearest(){
 let best=null,distance=Infinity
 for(const s of Object.values(map.stops)){
  const d=N.dist(p,s)
  if(d>(s===hot?1.96:1.59)||!N.straight(p,s))continue
  const preference=d-(s===hot?.338:0)-(s===map.stops.H06?-.179:0)
  if(preference<distance){best=s;distance=preference}
 }
 const wh=Bay.Life?.nearest(p)
 if(wh&&N.dist(p,wh)<distance)best=wh
 hot=best;return best
}
function actAt(s,fn){
 if(!s||S.opening||S.paused)return
 const dx=s.x-p.x,dz=s.z-p.z
 if(p.jump)return
 if(hypot(dx,dz)<.041){p.speed=0;stopPath();manual=false;fn();return}
 if(!go(s,fn,true))toast('往门口再走两步试试。')
}
// Keep the small angular correction for the four diagonal-key crossings.
// The route array is an indicator for UI/residents, never a manual input.
function bridgeAim(ctl){
 if(!ctl||p.jump||action||p.cycle)return ctl
 const span=p.ride?Bay.Trips.boardDeckAt(p,5.6):N.onBridge(p,.18)
 if(!span)return ctl
 const {bridge:b,c}=span,ux=(b.b[0]-b.a[0])/b.length,uz=(b.b[1]-b.a[1])/b.length
 const along=sin(ctl.a)*ux+cos(ctl.a)*uz
 if(abs(along)<.94)return ctl
 const dir=sign(along)
 if(p.ride){
  const t=span.rawT
  if(t<0&&(dir<0||abs(c)>=b.width*.5-.05)||t>b.length&&(dir>0||abs(c)>=b.width*.5-.05))return ctl
 }
 const correction=abs(c)<.018?0:p.ride?N.clamp(c/1.1,-.28,.28):N.clamp(c/.69,-.59,.59)
 return {...ctl,a:atan2(dir*ux-uz*correction,dir*uz+ux*correction)}
}
// Shorten the last stride toward a rail or end post. A full forward step
// at scale two extends beyond the walking mask's shoulder allowance.
function bridgePace(a,pace){
 const span=N.onBridge(p,1.52)
 if(!span)return pace
 const {bridge:b,t,c}=span,ux=(b.b[0]-b.a[0])/b.length,uz=(b.b[1]-b.a[1])/b.length
 const side=sign(c)*(b.width*.5-.078)
 const x=b.a[0]+ux*t*b.length+uz*side-p.x,z=b.a[1]+uz*t*b.length-ux*side-p.z
 const d=hypot(x,z)
 if(!side||d>1.52||x*sin(a)+z*cos(a)<.37*d)return pace
 return min(pace,.88+3.65*max(0,d-.76))
}
// Bound the speed with the braking distance to the first forbidden step.
// The final move below is still swept against the walk mask and live traffic.
function boardRoom(a,launch=false){
 // Once v²/(2a) plus the toe margin is clear, any farther probe would
 // return the same clamped speed. Mounting only needs the first 1.36.
 const step=.17,speed=boardLimit()
 const count=launch?8:Math.ceil((.16+speed*speed/(2*15.8))/step)
 const x=sin(a),z=cos(a),q={x:0,z:0}
 for(let i=1;i<=count;i++){
  q.x=p.x+x*(step*i);q.z=p.z+z*(step*i)
  if(!boardGround(q,a,false)||!safeLife(q,.46))return step*(i-1)
 }
 return step*count
}
function holdBoard(a){
 if(blockedHeading!==null)return
 blockedHeading=a
 toast(manual?'松开方向下板，或转向继续滑。':'松开 Shift 步行，或转向继续滑。',2050)
}
function drive(dt){
 if(!p.ride&&!p.cycle)heldDock=null
 let ctl=readControl()
 if(ctl){
  if(trip||route.length)stopPath()
  if(action)unpose()
 }
 if(trip&&!action&&!p.jump&&(trip.entered||!p.ride&&!p.cycle)){
  stow=false;driveTrip(dt);return
 }
 // A replacement trip has no permission to translate while the old
 // vehicle is still present. The same contact is held on key takeover.
 if(trip||action)ctl=null
 if(p.cycle){
  stationary()
  const old=p.cycle
  if(p.cycle>.937&&abs(p.crank)>.0001)p.crank=stepTo(p.crank,0,dt*(O.reduced?33:21))
  else p.cycle=stepTo(old,0,dt/(O.reduced?.19:.526))
  if(!p.cycle){p.crank=0;stow=false;prevSegment=[]}
  transitionSounds(0,old,0)
  return
 }
 if(action){
  if(p.ride<.01)action.time+=dt
  if(action.exiting)action.elapsed+=dt
  if(action.exiting&&action.elapsed>(O.reduced?.025:.394)){Bay.Life?.release(action);action=null}
  if(action&&Number.isFinite(action.angle)&&p.ride<.01)p.angle+=wrap(action.angle-p.angle)*min(1,dt*15)
 }
 const j=p.jump
 if(j&&!j.landed)ctl={a:j.angle,amount:1,air:true}
 else ctl=bridgeAim(ctl)
 const active=!!ctl,a=ctl?.a??p.angle,delta=wrap(a-p.angle),bend=abs(delta),was=p.ride
 const shift=shiftHeld()
 if(!shift)shiftBlocked=false
 if(!active&&blockedHeading!==null){
  blockedHeading=null;manual=false;shiftBlocked=shift
 }
 if(blockedHeading!==null&&abs(wrap(a-blockedHeading))>.42)blockedHeading=null
 const held=manual||shift&&!shiftBlocked&&active
 let can=held&&!stow&&!O.walkOnly&&!action&&!trip
 if(can&&!was&&(!boardGround(p,a,true)||!safeLife(p,.46)||active&&boardRoom(a,true)<1.36)){
  if(manual)toast('前方太窄，换个方向再上板。',1600)
  manual=false;can=false
 }
 if(j)can=was>.5
 if(!can&&was&&!j)stow=true
 // Brake first, then stay planted throughout the dismount. Never swap
 // stance on a turn; stop the board before rotating to a new heading.
 const settling=stow&&was===1&&(p.speed>.012||p.push>0)
 p.ride=settling?was:stepTo(was,can?1:0,dt/(O.reduced?.16:can?.56:.462))
 if(!p.ride){stow=false;blockedHeading=null}
 if(was<.412&&p.ride>=.412)Bay.Audio?.fx('down')
 if(was<.709&&p.ride>=.709)Bay.Audio?.fx('push',p.foot)
 if(was>.422&&p.ride<=.422)Bay.Audio?.fx('up')
 p.board=p.ride>.443
 let desired=0
 const board=!!(was||p.ride)
 if(board){
  const ahead=can&&active&&blockedHeading===null&&bend<.32?boardRoom(p.angle):0
  if(ahead<=.17&&can&&active&&!j&&bend<.32&&!boardGround(next(p,.17,p.angle),p.angle,false))holdBoard(a)
  if(can&&active&&blockedHeading===null&&bend<.32){
   desired=min(boardLimit(),sqrt(2*15.8*max(0,ahead-.16)))*ctl.amount*smooth(.64,.838,p.ride)
   if(p.push&&p.push<.32)desired=min(desired,max(5.5,p.speed))
  }
  stroke(dt,active&&can&&desired>1.7&&ahead>1.45&&bend<.19)
 }else if(active){
  desired=bridgePace(a,(stick.x||stick.y?5.22:4.98)*ctl.amount)
  if(bend>.75)desired=min(.437,desired)
 }
 const accel=desired>p.speed?(board?p.push>.32&&p.push<.68?36:17.7:24.4):(board?20.46:29.8)
 p.speed=stepTo(p.speed,desired,accel*dt)
 if(j&&!j.landed)p.speed=j.velocity
 p.balance=N.mix(p.balance,N.clamp(delta,-.18,.18),1-exp(-dt*10))
 const turn=board?(p.speed>2.04?4.27/p.speed:3.96):11.8
 if(!stow&&(!was||p.ride)&&(!j||j.landed))p.angle=wrap(p.angle+N.clamp(delta,-turn*dt,turn*dt))
 const angle=j&&!j.landed?j.angle:p.angle
 let d=p.speed*dt
 if(trip||action||board&&p.ride<.64||stow&&!settling||board&&!can&&!settling)d=0
 const old={x:p.x,z:p.z}
 let pos=old
 if(d>1e-6){
  if(board){
   const q=next(p,d,angle)
   if(boardGround(q,angle,false)&&N.straight(p,q)&&safeLife(q,.41))pos=q
   else if(can&&active&&!j&&bend<.32&&(!boardGround(q,angle,false)||!N.straight(p,q)))holdBoard(a)
  }else pos=N.walk(p,d*sin(angle),d*cos(angle),q=>safeLife(q,.004))
 }
 const travel=N.dist(old,pos)
 if(travel<1e-7&&d>1e-6)p.speed=0
 p.velocity.x=(pos.x-p.x)/dt;p.velocity.z=(pos.z-p.z)/dt
 p.x=pos.x;p.z=pos.z;p.travel+=travel;S.walked+=travel;p.foot=N.floorAt(p)
 if(p.ride>.404)vehicle.advance('board',travel*.5)
}
// Last steps at a rail. Project the shoe and hip onto the nearest
// point of the finite rail, including the post at each bridge end.
// Parallel strides still use the full length, even along the edge.
function railStride(){
 const span=N.onBridge(p,1.45)
 if(!span){
  // A shoe reaches beyond the centre mask when walking into a trunk,
  // low wall or a post. Shorten the final step along the approach only.
  // Keep parallel strides and the route's timed gait unchanged.
  if(trip||Bay.Outing?.active)return 1
  const u=sin(p.angle),v=cos(p.angle),reach=.64
  if(N.valid(p.x+u*reach,p.z+v*reach))return 1
  let lo=0,hi=reach
  for(let i=0;i<5;i++){
   const d=(lo+hi)*.5
   if(N.valid(p.x+u*d,p.z+v*d))lo=d
   else hi=d
  }
  return .32+.68*smooth(.023,.62,(lo+hi)*.5)
 }
 const {bridge:b,t,c}=span,x=b.b[0]-b.a[0],z=b.b[1]-b.a[1]
 const side=(c<0?-1:1)*(b.width*.5-.078)/b.length
 const dx=b.a[0]+x*t+z*side-p.x,dz=b.a[1]+z*t-x*side-p.z,d=hypot(dx,dz)
 if(d>=1.45||!d)return 1
 const f=(sin(p.angle)*dx+cos(p.angle)*dz)/d
 const across=abs(cos(p.angle)*dx-sin(p.angle)*dz)/d
 // End-cap radius; hip and boot breadth; toe or heel; full half-stride.
 const room=d-.15-.32*across-(f>0?.414:.19)*abs(f)
 return .15+.85*smooth(.18,1.13,room/max(.1,.582*abs(f)))
}
// The kick can finish early when braking or queuing a jump. Pin the
// actual frontmost sole vertex to its first on-road position instead of
// assuming that the board always travels the nominal .45-second sweep.
let rearContact=null
function plantRearToe(leg){
 const q=p.push
 if(!leg||p.jump||p.ride<.9999||q<=0||q>=.795){rearContact=null;return}
 // A low-speed turn can carry the front wheel towards the planted foot.
 // Open the free leg before touchdown, then narrow the stance in the air.
 if(!trip)leg.x+=.094*(smooth(.087,.308,q)-smooth(.58,.795,q))
 if(q<.32){rearContact=null;return}
 if(q<=.58){
  const c=cos(p.angle),s=sin(p.angle),toe=.178955078125*cos(leg.pitch||0)
  if(!rearContact){
   const x=leg.x+toe*sin(leg.turn),z=leg.z+toe*cos(leg.turn)
   rearContact={x:p.x+2*(x*c+z*s),z:p.z+2*(z*c-x*s),heading:p.angle+leg.turn}
  }
  const f=rearContact,x=(f.x-p.x)*.5,z=(f.z-p.z)*.5
  f.turn=wrap(f.heading-p.angle-leg.turn)
  f.xShift=x*c-z*s-toe*sin(leg.turn+f.turn)-leg.x
  f.zShift=z*c+x*s-toe*cos(leg.turn+f.turn)-leg.z
 }
 if(!rearContact)return
 const w=1-smooth(.58,.795,q)
 leg.x+=rearContact.xShift*w;leg.z+=rearContact.zShift*w
 leg.turn+=rearContact.turn*w
}
// During the single step onto/off a parked vehicle the tyres stay at
// their surveyed contact and the planted foot stays at the doorway.
function dockOffset(){
 if(heldDock&&!trip?.entered&&stow){
  // The old wheels retain their world-space offset. Return the lifting
  // foot near the hip before it carries weight on the new standing spot.
  const t=p.cycle||p.ride
  const w=smooth(0,min(heldDock.phase,p.cycle?.54:.34),t)
  return {x:heldDock.x,z:heldDock.z,sx:heldDock.sx*w,sz:heldDock.sz*w}
 }
 if(!trip?.entered||trip.walk)return null
 const start=trip.elapsed<trip.begin
 if(!start&&trip.elapsed<=trip.brake||!(start?trip.inset:trip.outset))return null
 const a=trip.track[start?trip.i:trip.j],b=start?trip.start:trip.destination
 const u=sin(p.angle)*.5,v=cos(p.angle)*.5
 const dx=a.x-p.x,dz=a.z-p.z,x=b.x-p.x,z=b.z-p.z
 return {x:dx*v-dz*u,z:dx*u+dz*v,sx:x*v-z*u,sz:x*u+z*v}
}
function present(dt){
 p.phase=(p.phase+dt*(3.65+min(p.speed*.148,2.44)))%(PI*2)
 jumping(0)
 const j=p.jump,t=j?j.clock-j.lift:0
 let press=j?t<0?sin((t+j.lift)/j.lift*PI*.89):t>j.duration?sin((t-j.duration)/.165*PI)*.737:0:0
 const lean=j&&p.ride>.77?-.161*sin(N.clamp(t/j.duration)*2*PI):0
 const rise=p.altitude
 p.root.position.set(p.x,rise,p.z);p.root.rotation.set(lean+(p.grade||0),p.angle,0,'YXZ')
 spot.visible=!Bay.Outing?.active||rise<.01;spot.position.set(p.x,0,p.z)
 vehicle.root.position.copy(p.root.position);vehicle.root.rotation.copy(p.root.rotation)
 const velocity=hypot(p.velocity.x,p.velocity.z)
 let extra={}
 if(p.cycle>.00001)extra=vehicle.bicycle(p.cycle,p.crank*smooth(.937,1,p.cycle),0,p.mountSide||1,dockOffset())
 else if(p.ride>.00001)extra=vehicle.skate(p.ride,p.phase,-p.balance,press,min(6,velocity*.5),j?0:p.push,dockOffset())
 else{
  vehicle.hide()
  if(!action)extra.stride=railStride()
  if(action)extra=Bay.Life?.pose(action,p,dt)||{}
 }
 plantRearToe(extra.feet?.[1])
 if(Bay.Outing?.riding)Bay.Outing.support()
 body.update(dt,velocity*.5,{air:p.air,board:p.ride,press,bank:-p.balance,...extra})
 if(action&&!p.ride&&!p.cycle)Bay.Life?.afterPose(action,p)
 if(prevPlants!==body.plants){
  if(p.ride<.02&&p.cycle<.01&&!j&&velocity>.072&&!action){
    Bay.Currents?.step(p,velocity);Bay.Audio?.fx('step',p.foot,{wetness:Bay.Currents?.contactWetness?.(p)})
  }
  prevPlants=body.plants
 }
 if(j?.landed&&!j.traced){Bay.Currents?.step(p,2.3);j.traced=true}
 Bay.Audio?.roll(p.ride>.64&&p.air<.003?velocity*.5:0,p.foot)
 Bay.Audio?.cycle(p.cycle>.79?velocity*.5:0,p.foot)
}
// Keep the 90 Hz physical contacts and render the portion between the
// last two ticks. At 60 Hz the old 1 / 2 / 1 / 2 tick cadence was visible
// on the bridge paving. Never interpolate a teleport, a mount or a jump.
let previous=null,picture=null
function pictureAt(){
 if(Bay.Outing?.active||p.jump||action||!p.speed||!previous)return null
 // A new destination can arrive between two physics steps on a
 // high-refresh display. Finish drawing that last step on its original
 // tangent before sampling the new path. The body and wheels stay in sync.
 const joining=trip?.rolling&&trip.elapsed===0
 if(trip?.entered&&!joining){
  if(trip.blocked||trip.yielding||trip.elapsed<trip.begin||trip.elapsed>=trip.brake)return null
  const time=max(trip.begin,trip.elapsed+sub-1/90)
  const now=positionAt(trip,time)
  now.time=time
  return now
 }
 // Keyboard and touch walkers use the same 90 Hz contacts as an
 // automatic trip. Interpolate only the pose between two clear steps.
 if(joining||manual||!trip&&!p.ride&&!p.cycle){
  const t=N.clamp(sub*90)
  return {x:N.mix(previous.x,p.x,t),z:N.mix(previous.z,p.z,t),a:wrap(previous.a+t*wrap(p.angle-previous.a))}
 }
 return null
}
function step(dt){
 if(S.paused||S.opening||S.locked)return
 sub+=dt
 let n=0
 while(sub>=1/90-1e-9&&n++<18){
  previous={x:p.x,z:p.z,a:p.angle}
  sub-=1/90
  if(!Bay.Outing?.advance(1/90)){drive(1/90);jumping(1/90)}
  if(S.paused){sub=0;break}
 }
 picture=pictureAt()
 if(!S.paused){
  present(dt)
  // An anchored rear toe and a parked wheel must keep their exact contact.
  if(picture&&!p.push&&(!p.ride||p.ride>=1)&&(!p.cycle||p.cycle>=1)){
   for(const obj of [p.root,vehicle.root,spot]){obj.position.x=picture.x;obj.position.z=picture.z}
   p.root.rotation.y=vehicle.root.rotation.y=picture.a
  }
 }
}
const moveCodes=['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','ShiftLeft','ShiftRight']
function listen(){
 const surface=$('street')
 addEventListener('keydown',e=>{
  if(S.paused||e.ctrlKey||e.metaKey||e.altKey||e.defaultPrevented)return
  if(e.target.closest('textarea,input,select,[contenteditable]'))return
  const k=e.code
  if(S.opening)return
  if(e.target.closest('button,a,summary')&&['Enter','Space'].includes(k))return
  if(Bay.Outing?.active&&(e.repeat&&['KeyE','KeyF','Escape'].includes(k)||Bay.Outing.key(k))){e.preventDefault();return}
  if(moveCodes.includes(k)){e.preventDefault();keys.add(k);if(!k.startsWith('Shift')){if(trip||route.length)stopPath();unpose()}return}
  if(e.repeat)return
  if(k==='Space'){e.preventDefault();requestJump()}
  if(k==='KeyE'||k==='KeyF'){e.preventDefault();Bay.UI?.interact(k)}
  if(k==='KeyM')Bay.Reader?.open('map')
  if(k==='Escape'){unpose();cancel();Bay.UI?.dismiss()}
 })
 addEventListener('keyup',e=>{keys.delete(e.code);if(!shiftHeld())shiftBlocked=false})
 let down=null
 surface.addEventListener('pointerdown',e=>{if(S.opening||S.paused||!e.isPrimary||e.button>0)return;down={x:e.clientX,y:e.clientY,id:e.pointerId,t:performance.now(),touch:e.pointerType!=='mouse'};surface.setPointerCapture(e.pointerId)})
 surface.addEventListener('pointermove',e=>{
  if(!down||down.id!==e.pointerId||S.paused)return
  const dx=e.clientX-down.x,dy=e.clientY-down.y,d=hypot(dx,dy)
  if(d>11||down.moving){
   down.moving=true
   if(down.touch&&!Bay.Outing?.active){stick.x=dx/max(46,d);stick.y=dy/max(46,d);Bay.UI?.showStick(down)}
  }
 })
 function release(e){
  if(down?.id!==e.pointerId)return
  if(!down.moving&&e.type==='pointerup')tap(e.clientX,e.clientY)
  stick.x=stick.y=0;down=null;Bay.UI?.releaseStick()
 }
 for(const k of ['pointerup','pointercancel','lostpointercapture'])surface.addEventListener(k,release)
 addEventListener('blur',()=>{down=null})
}
Bay.Motion={init,assign,teleport,contacts,step,get remainder(){return sub},get picture(){return picture},pointAt,positionAt,listen,tap,go,follow,goBridge,keys,stick,stopPath,requestJump,boardToggle,pose,unpose,cancel,nearest,actAt,player:p,get trip(){return trip},get route(){return route},get target(){return trip?.pending?.dest||target},get action(){return action},get manual(){return manual},get auto(){return auto}}
})()
