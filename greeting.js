/* A greeting on the street. Only pose the visible joints. In particular the
   physics, feet, pedals, bicycle, planted bag strap and street clock stay put. */
(()=>{
'use strict'
const B=window.Bay,T=window.THREE
if(!B||!T)return
const {smooth,View:V}=B,{sin,cos,PI,min,max,atan2}=Math
const V3=(...args)=>new T.Vector3(...args),mix=(a,b,k)=>a+(b-a)*k
function mount(panel){
 const p=B.player,rig=p.body,{root,chest,head}=rig,still=B.settings.reduced
 const pivot=atan2(V.eye.x,V.eye.z)-root.rotation.y,turn=atan2(sin(pivot),cos(pivot))
 // Wave on the side facing the lens. The near shoulder can open while the
 // far arm remains within reach of the brake hood. Do not swap during a wave.
 const side=p.cycle>.905&&turn<-.35?-1:1
 const waving=rig.arms[side===1?1:0]
 const {wrist,sleeve,tip,fingers,rest,lastGrip}=waving
 const lid=rig.eyes,initialBlink=lid.scale.y
 const supported=!!(p.sit||p.cycle||p.ride||p.jump||B.Motion.action)
 const base=root.rotation.clone(),body=chest.rotation.clone(),eyes=head.rotation.clone()
 const originals=[sleeve,wrist].map(o=>({o,pos:o.position.clone(),q:o.quaternion.clone(),s:o.scale.clone()}))
 const closed=lastGrip?fingers.array.slice():null
 const home=V.buffer.clone(),zoom=V.zoom,rideWidth=V.rideWidth,wide=zoom<=V.minZoom+.0001
 const supporting=p.cycle>.06?rig.arms[side===1?0:1]:null
 const brace=supporting?[supporting.sleeve,supporting.wrist].map(o=>({o,pos:o.position.clone(),q:o.quaternion.clone(),s:o.scale.clone()})):[]
 const frozenChest=chest.quaternion.clone(),delta=new T.Quaternion(),dir=V3(),aimQ=new T.Quaternion()
 const gaze=V3(),inv=new T.Quaternion(),elbow=V3(),hand=V3(),axis=V3(),pole=V3(),down=V3(0,-1,0)
 const at=root.position.clone(),aim=V3(),pitch=Math.asin(V.eye.y)
 let frame=0,done=false,last=performance.now(),clock=still?1.22:0
 let sheet=false,pixels,x,y,top
 function layout(){
  sheet=getComputedStyle(panel).getPropertyValue('--sheet').trim()==='1'
  const w=V.width,h=V.height,room=sheet?h-panel.offsetHeight:h
  const nav=document.querySelector('.main-entries').getBoundingClientRect().bottom
  pixels=sheet?min(49,max(18,(room-nav-17)/3.85)):min(72,h*.076,(w-panel.offsetWidth)*.11)
  x=sheet?.5:(w-panel.offsetWidth)*.5/w
  y=sheet?(nav+room)*.5/h:.507
  top=w/h<.8?.535:w/h>2?.58:.628
 }
 function frameStreet(k){
  V.rideWidth=rideWidth?rideWidth*(1-k):0
  V.zoom=zoom*Math.pow(V.baseW*pixels/V.width/zoom,k)
  // Keep the diagonal viewpoint. The camera translates along its right and
  // vertical axes, leaving the original world position and height untouched.
  const scale=max(1/V.zoom,(V.rideWidth||0)/V.baseW)
  aim.copy(at);aim.y+=rig.height*.5-(p.sit||0)*.435
  aim.addScaledVector(V.right,(.5-x)*V.baseW*scale)
  aim.y+=(y-top)*V.baseH*scale/cos(pitch)
  V.buffer.copy(home).lerp(aim,k);V.lens();V.cull()
 }
 function bind(piece,from,to,length){
  axis.subVectors(to,from)
  piece.position.copy(from);piece.scale.y=axis.length()/length
  piece.quaternion.setFromUnitVectors(down,axis.normalize())
 }
 function solve(arm){
  const a=arm.shoulder
  axis.subVectors(hand,a)
  const d=min(.598,max(.025,axis.length()))
  axis.normalize();hand.copy(a).addScaledVector(axis,d)
  const along=(.291**2-.307**2+d*d)/(2*d)
  pole.addScaledVector(axis,-pole.dot(axis)).normalize()
  elbow.copy(a).addScaledVector(axis,along).addScaledVector(pole,Math.sqrt(max(0,.291**2-along**2)))
  bind(arm.sleeve,a,elbow,.291);bind(arm.wrist,elbow,hand,.307)
 }
 function keepGrip(lift,turn){
  // The other hand stays on its hood. Limit the torso twist at the rider's
  // reach, then reconstruct the elbow and retain the grip's axial rotation.
  const {shoulder,tip,wrist}=supporting
  if(!lift){chest.rotation.copy(body);restore(brace);return}
  // Seek the highest comfortable chest position for this turn. Separating
  // pitch from yaw keeps the head looking back and avoids stepped shoulders.
  const tilt=body.z-.036*side*lift
  function reachable(yaw,rise){
   chest.rotation.set(mix(body.x,-.025,rise),mix(body.y,turn,yaw),tilt,'YXZ')
   delta.copy(chest.quaternion).invert().multiply(frozenChest)
   hand.copy(tip).applyQuaternion(delta)
   return hand.distanceToSquared(shoulder)<=.596**2
  }
  let yaw=lift
  if(!reachable(yaw,lift)){
   let low=0,high=lift
   const pivot=reachable(yaw,0)
   for(let i=0;i<11;i++){
    const mid=(low+high)*.5
    if(pivot?reachable(yaw,mid):reachable(mid,0))low=mid
    else high=mid
   }
   if(pivot)reachable(yaw,low)
   else reachable(low,0)
  }
  pole.copy(supporting.elbow).applyQuaternion(delta).sub(shoulder)
  solve(supporting)
  aimQ.copy(delta).multiply(brace[1].q)
  dir.copy(down).applyQuaternion(aimQ)
  wrist.quaternion.setFromUnitVectors(dir,axis).multiply(aimQ)
 }
 function wave(t){
  const face=smooth(.04,.64,t),look=smooth(0,.42,t),lift=smooth(.395,.93,t)*(1-smooth(2.116,2.721,t))
  const swing=sin((t-.946)*10.41)*smooth(.82,1.04,t)*(1-smooth(1.956,2.231,t))
  const limit=p.cycle>.905?.998:.84
  const chestTurn=supported?max(-limit,min(limit,turn*.54)):0
  // Keep a seated or mounted character planted. Turn over a shoulder then
  // look up, instead of pivoting the bicycle or lifting both feet off a seat.
  root.rotation.y=base.y+(supported?0:turn-.095)*face
  if(supporting)keepGrip(lift,chestTurn)
  else chest.rotation.set(mix(body.x,-.025,face),mix(body.y,chestTurn,face),body.z-.043*lift,'YXZ')
  gaze.copy(V.eye).applyQuaternion(chest.getWorldQuaternion(inv).invert())
  // Derive the gaze in the pitched torso's own coordinates. Using the
  // street camera's world pitch here would leave a rider staring downhill.
  let heading=atan2(gaze.x,gaze.z)
  if(supported&&Math.abs(turn)>2.8&&heading*turn<0)heading=turn
  const yaw=max(-1.33,min(1.33,heading))
  const tilt=supported?max(-.895,min(.47,-Math.asin(max(-1,min(1,gaze.y))))): -pitch
  lid.scale.y=mix(initialBlink,1,smooth(0,.092,t))-.90*(1-smooth(.006,.084,Math.abs(t-1.807)))
  rig.fitPose()
  head.rotation.set(mix(eyes.x,tilt+.047+.04*sin(PI*lift),look),mix(eyes.y,yaw,look),eyes.z-.047*side*lift,'YXZ')
  if(lift>0){
   // The shoulder and elbow have fixed lengths. Swing the elbow out first,
   // trace two small forearm arcs, and rotate the palm toward the camera.
   // On the drops the shoulders sit lower. Raise the wrist beside the
   // temple and leave the glasses clear when looking back over an arm.
   const arc=sin(PI*lift),angle=Math.abs(turn),ride=supporting?smooth(.38,.86,p.cycle):0
   const back=angle>2.24,wide=smooth(.36,2.19,angle)
   const x=mix(.433+.081*swing,(back?.35:.442)+.069*swing,ride)
   const y=mix(.716,back?.96:.902-.070*wide,ride)+.011*swing
   const z=mix(.191,back?.245-.193*smooth(2.24,3.14,angle):.093-.215*wide,ride)
   hand.set(side*x,y,z).lerp(tip,1-lift)
   hand.x+=side*.19*arc;hand.z+=.167*arc
   pole.set(side*(.45-.18*lift),-1,-.54+.61*lift)
   solve(waving)
   gaze.copy(V.eye).applyQuaternion(wrist.getWorldQuaternion(inv).invert())
   wrist.rotateY(atan2(gaze.z*side,-gaze.x*side)*smooth(.34,.82,lift))
   for(const {o,q} of originals)o.quaternion.slerp(q,1-smooth(0,.23,lift))
   if(closed){
    const open=smooth(.06,.65,lift)
    for(let i=0;i<closed.length;i++)fingers.array[i]=mix(closed[i],rest[i],open)
    fingers.needsUpdate=true
   }
  }else restoreArm()
  if(B.test)B.Greeting.sample={t,lift,look,side,hand:wrist.localToWorld(gaze.set(0,-.307,0)).toArray(),head:head.rotation.toArray().slice(0,3)}
 }
 function restore(list){
  for(const {o,pos,q,s} of list){o.position.copy(pos);o.quaternion.copy(q);o.scale.copy(s)}
 }
 function restoreArm(){
  restore(originals)
  if(closed){fingers.array.set(closed);fingers.needsUpdate=true}
 }
 function contactFrame(){
  B.Motion.contacts?.()
  B.Climate?.streetLight?.(p)
  B.Patina?.update(0,p)
  if(B.Outing?.riding||B.Outing?.active==='top')V.relight()
  V.draw()
 }
 function paint(){
  frameStreet(smooth(0,.779,clock))
  wave(clock);contactFrame()
 }
 function tick(time){
  frame=0
  if(done||document.hidden||still)return
  clock+=max(0,min((time-last)*.001,.088));last=time
  paint()
  if(clock<2.83)frame=requestAnimationFrame(tick)
 }
 function visibility(){
  if(!document.hidden&&!still&&clock<2.83&&!done&&!frame){last=performance.now();frame=requestAnimationFrame(tick)}
 }
 function resized(){
  if(done)return
  layout();paint()
 }
 function dispose(){
  done=true;cancelAnimationFrame(frame);observer.disconnect()
  document.removeEventListener('visibilitychange',visibility);removeEventListener('resize',resized)
  restoreArm();restore(brace);root.rotation.copy(base);chest.rotation.copy(body);head.rotation.copy(eyes);lid.scale.y=initialBlink;rig.fitPose()
  V.buffer.copy(home);V.zoom=wide?V.minZoom:zoom;V.rideWidth=rideWidth;V.lens();V.cull(true);V.relight();contactFrame()
 }
 const observer=new ResizeObserver(resized);observer.observe(panel)
 addEventListener('resize',resized);document.addEventListener('visibilitychange',visibility)
 resized();visibility()
 return {dispose}
}
B.Greeting={mount}
})()
