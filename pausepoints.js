/* Sitting gestures. Rig coordinates are metres, street coordinates are half metres. */
(()=>{
'use strict'
const {T,V,make}=ModelKit,{Nav:N,state:S,settings:O,smooth}=Bay
const {sin,cos,atan2,PI,sqrt,max,min}=Math,{mix,clamp,dist}=N
const lake='H13',bench='B07',water=-.837,g=19.62
const facing=(a,b)=>atan2(b.x-a.x,b.z-a.z)
const turn=(a,b,k)=>a+atan2(sin(b-a),cos(b-a))*k
const pulse=(t,a,b,c,d)=>smooth(a,b,t)*(1-smooth(c,d,t))
const places={B07:'喂鸽子',H13:'打水漂'}
const events=new Map(),flock=new Map(),grains=[],rings=[]
let view,seat,stone,mirror,throws=0
function add(o,name){
 o.name=name;o.visible=false;view.town.add(o)
 return o
}
function fx(pt,key,scale){
 if(!S.paused&&!S.opening)Bay.Audio?.fx?.(key,'street',{x:pt.x,z:pt.z,scale,refDist:4.6,maxDist:15})
}
function init(v){
 if(view)return
 view=v
 // An oval limestone stool on the verge beyond the eastern walk boundary.
 // The smaller foot clears both the bed behind it and the two clumps of grass.
 seat=add(make('柳岸坐石',m=>{
  m.ao(0,.009,0,1.55,1.59,.43,'#383d32')
  m.cyl(0,.055,0,.384,.11,'#73796e',24,.97)
  m.cyl(0,.137,0,.371,.054,'#919581',24,.893)
  m.cyl(0,.388,0,.329,.448,'#858d81',24,.927)
  m.cyl(0,.639,0,.305,.054,'#646f68',24,1.16)
  m.cyl(0,.693,0,.367,.054,'#a9a992',24,1.21)
  m.cyl(0,.778,0,.444,.116,'#b7b7a2',24)
  m.cyl(0,.851,0,.444,.03,'#cfccb1',24,.941)
  const rand=Bay.rng(713)
  for(let j=0;j<26;j++){
   const a=j*2.4,d=.39*sqrt(rand())
   m.gem(d*sin(a),.866,d*cos(a),.008+.017*rand(),.0018,.008,j%3?'#b2b199':'#ddd9c0',0,a)
  }
 }),'柳岸坐石')
 seat.scale.x=1.32;seat.position.set(68.7,0,67.78)
 seat.rotation.y=facing(seat.position,Bay.plan.stops[lake]||{x:67.45,z:68.64})
 Bay.Life.seats[lake]={pivot:seat.position,angle:seat.rotation.y,height:.866}
 const grainGeo=new T.IcosahedronGeometry(1,0)
 const corn=['#f6be50','#ffdb86','#e99c37'].map(color=>new T.MeshLambertMaterial({color}))
 for(const mat of corn)Bay.Climate?.accent?.(mat)
 for(let j=0;j<12;j++){
  const o=add(new T.Mesh(grainGeo,corn[j%3]),'粟米')
  o.scale.set(.039,.026,.052);o.receiveShadow=true
  grains.push(o)
 }
 stone=add(make('扁石',m=>{
  m.gem(0,0,0,.126,.045,.092,'#77776a',1)
  m.gem(.006,.022,0,.103,.026,.076,'#e2d3ad',1,.21)
 },false),'扁石')
 mirror=add(new T.Mesh(new T.CircleGeometry(1,16),new T.MeshBasicMaterial({
  color:0x243f3e,transparent:true,depthWrite:false
 })),'石影')
 mirror.rotation.x=-PI/2
 const circle=new T.RingGeometry(.943,1,48)
 circle.rotateX(-PI/2)
 for(let j=0;j<4;j++){
  const waves=[0,1].map(()=>{
   const o=add(new T.Mesh(circle,new T.MeshLambertMaterial({
    color:0xd7f7eb,transparent:true,depthWrite:false
   })),'湖纹')
   Bay.Climate?.accent?.(o.material)
   o.renderOrder=11;return o
  })
  const splash=add(make('水珠',m=>{
   for(let i=0;i<5;i++)m.gem(.29*cos(2.4*i),.09*sin(i),.24*sin(2.4*i),.035,.055,.032,'#daeee3')
  },false),'水珠')
  rings.push({waves,splash})
 }
}
function can(id){
 if(!view||S.opening||S.paused||events.has(id)||!Bay.Life.ready(id))return ''
 return places[id]||''
}
function play(id){
 if(!can(id))return false
 const skip=id===lake
 events.set(id,{action:Bay.Motion.action,id,time:0,reduced:O.reduced,release:skip?.68:.64,
  hand:skip?1:-1,skip,launched:false})
 return true
}
// Drive a reach, forearm sweep and recovery in the seated hip frame. The
// wrist solver still owns the final palm, including shoulder and grip limits.
function pose(a,p,base){
 const e=events.get(a.id)
 if(!e||a!==e.action)return base
 const {time:t,skip,reduced}=e
 const easeOut=a.exiting?1-smooth(0,.22,a.elapsed):1
 const w=pulse(t,0,.35,.91,1.43)*easeOut
 if(!w)return base
 const wind=smooth(.12,.46,t),swing=smooth(skip?.507:.435,.79,t)
 const reach=smooth(.28,.76,t),follow=smooth(.685,.893,t)
 const arm=base.hands[skip?1:0],support=base.hands[skip?0:1]
 const lift=reduced?.64:1
 const x=skip?.345-.078*wind+.248*swing+.046*follow:-.347-.128*wind+.112*swing
 const y=skip?.79+.142*wind-.104*swing+.05*follow:.704+.064*wind+.225*swing-.047*follow
 const z=skip?.283-.052*wind+.309*swing+.033*follow:.217-.083*wind+.456*reach
 arm.x=mix(arm.x,x,w);arm.y=mix(arm.y,y,w*lift)
 arm.z=mix(arm.z,base.hip[2]+z,w)
 arm.grip=w*(skip?.54:.38)*(1-smooth(e.release-.084,e.release+.018,t))
 if(skip){
  arm.down=w*smooth(.134,.52,t)*.85
  arm.elbow=[.421+.77*w,-1+.47*w,-.91]
 }else arm.twist=-1.33*w*(1-.46*follow)
 support.z-=.038*w;support.x+=(skip?-.027:.027)*w
 base.torso[0]+=(.032+.079*swing)*w*lift
 base.torso[1]+=(skip?.074-.373*wind+.614*swing:.18*wind-.354*swing)*w*lift
 base.torso[2]+=(skip?-.098:.087)*w*lift*(1-.76*swing)
 base.head+=(skip?.116:.237)*w
 return base
}
function handPoint(e,p){
 return V(...p.body.palm(e.hand))
}
// The impact lane lies between the eastern pagoda and the moored boat.
// Each arc loses both horizontal and vertical speed at contact.
function cast(e,from){
 const n=e.reduced?2:[3,4,3,2][throws++%4],a=-.307+.033*sin(throws*2.43)
 const dx=sin(a),dz=cos(a),path=[]
 let start=from,begin=0,duration=.515,length=(73.05-start.z)/dz
 for(let i=0;i<n;i++){
  const end=V(start.x+dx*length,water+.039,start.z+dz*length)
  path.push({begin,start,end,duration})
  start=end;begin+=duration
  duration=i===0?.391:duration*.749
  length=i===0?2.267:length*.604
 }
 e.path=path;e.until=begin+1.31
}
function skipStone(e,t){
 const leg=e.path.find(k=>t<k.begin+k.duration)
 stone.visible=!!leg;mirror.visible=false
 if(leg){
  const u=clamp((t-leg.begin)/leg.duration)
  stone.position.lerpVectors(leg.start,leg.end,u)
  stone.position.y+=g*.5*leg.duration**2*u*(1-u)
  stone.rotation.set(.103*cos(19*t),t*19,.086,'YXZ')
  // Project the virtual image back onto the water along the fixed view ray.
  const h=stone.position.y-water,ray=view.eye
  if(ray&&stone.position.z>71.99){
   mirror.visible=true;mirror.position.copy(stone.position).addScaledVector(ray,h/ray.y)
   mirror.position.y=water+.008
   mirror.material.opacity=.49*(1-smooth(.09,.89,h))
   mirror.scale.set(.138+.052*h,1,.117+.092*h)
  }
 }
 for(let i=0;i<e.path.length;i++){
  const leg=e.path[i],{waves,splash}=rings[i],age=t-leg.begin-leg.duration
  if(age<0)continue
  if(!leg.heard){
   leg.heard=true;fx(leg.end,'splash',.54*.785**i);fx(leg.end,'drop',.39*.827**i)
  }
  waves.forEach((wave,j)=>{
   const u=(age-.131*j)/(1.14-.062*i)
   wave.visible=u>=0&&u<1&&(!j||!e.reduced)
   if(!wave.visible)return
   wave.position.set(leg.end.x,water+.013,leg.end.z)
   wave.scale.setScalar(.091+(.943-.094*i)*(1-(1-u)**2))
   wave.material.opacity=(j?.45:.79)*(1-u**1.46)*smooth(0,.059,u)
  })
  const u=age/(.288-.019*i)
  splash.visible=!e.reduced&&u<1
  if(splash.visible){
   splash.position.set(leg.end.x-.114*u,water+.04+1.19*u*(1-u),leg.end.z+.39*u)
   splash.scale.setScalar(.266+u*.707)
   splash.rotation.y=i*2.348
  }
 }
}
// A loose fan to the open side of the bench. Four grains per bird form
// a short arc under the bill, using the scale of that particular dove.
function scatter(e,from){
 const s=Bay.plan.stops[bench]
 const birds=Bay.Life.birds.filter(b=>b.id===bench&&b.doves)
 const place=b=>b.flight?.end||b.at
 birds.sort((a,b)=>place(a).x-place(b).x)
 e.seeds=[];e.until=10
 for(let i=0;i<birds.length;i++){
  const b=birds[i],a=[1.876,.245,-1.612][i]
  const end={x:s.x+[.067,1.077,2.05][i],z:s.z-[2.09,2.889,2.176][i]}
  const leave={x:s.x+[-1.47,1.13,4.34][i],z:s.z-[5.16,6.246,4.575][i]}
  const seeds=[]
  for(let j=0;j<4;j++){
   const angle=a+[-.414,.016,.461,-.793][j],r=.1353*b.root.scale.x
   const target=V(end.x+r*sin(angle),.028,end.z+r*cos(angle))
   const o=grains[4*i+j],duration=.59+.048*sin(2.86*i+j*2.2)
   const seed={o,from,target,angle,duration}
   seeds.push(seed);e.seeds.push(seed)
  }
  flock.set(b,{e,i,a,end,leave,seeds})
 }
 fx(from,'paper',.29)
}
function feed(e,t){
 for(const seed of e.seeds){
  const {o,from,target,duration}=seed,u=clamp(t/duration)
  if(seed.eaten){o.visible=false;continue}
  o.visible=true;o.position.lerpVectors(from,target,u)
  o.position.y+=.5*g*duration**2*u*(1-u)
  o.rotation.set(PI*u,seed.angle+u*8,0)
 }
}
function restore(b){
 b.body.position.set(0,0,0);b.body.rotation.x=0
 b.head.position.set(0,.174,.067);b.head.rotation.set(0,0,0)
 b.feet.visible=b.shade.visible=true
 b.shade.position.set(0,0,0);b.shade.scale.setScalar(1)
 for(const wing of b.wings)wing.rotation.set(0,0,0)
 flock.delete(b)
}
function articulate(b,flap,peck,bob,t,reduced){
 const {root,body,head,wings,feet,shade}=b
 // Pitch around the ankle, not around the ground origin. At full bow
 // the lowest beak vertex is 6.7 mm up, the breast remains above it.
 const lean=.72*peck-.117*flap
 body.position.set(0,.054*(1-cos(lean)),-.054*sin(lean))
 body.rotation.x=lean
 head.position.set(0,.174-.019*peck+bob,.067+.014*peck)
 head.rotation.set(.64*peck,(1-peck)*.17*sin(3.31*t+b.seed),0,'YXZ')
 const height=root.position.y,scale=root.scale.x
 feet.visible=flap<.51
 shade.visible=true
 const light=view.sun
 const fade=light?clamp(light.intensity*.49):1
 const h=height/scale,yaw=root.rotation.y
 // The ground shadow belongs to the bird rig; undo root yaw and scale
 // before projecting along the same sunlight as the street.
 const slope=light?h*fade/max(1,light.position.y-light.target.position.y):0
 const x=light?(light.target.position.x-light.position.x)*slope:0
 const z=light?(light.target.position.z-light.position.z)*slope:0
 shade.position.set(x*cos(yaw)-z*sin(yaw),-h,x*sin(yaw)+z*cos(yaw))
 shade.scale.setScalar(1+.115*height)
 for(let j=0;j<2;j++){
  const k=j?1:-1,beat=reduced?0:.847*sin(t*29.1+b.seed)
  wings[j].rotation.set(-.23*flap,-k*1.264*flap,k*flap*(.231+beat),'ZXY')
 }
}
function bird(b,p,dt){
 const c=flock.get(b)
 // Let the original startle flight land, even if F followed E immediately.
 if(!c||b.flight)return false
 const {e,i,end,seeds,leave}=c,{reduced}=e,pt=b.root.position
 const time=e.time-e.release
 if(!c.start){
  c.start=pt.clone();c.yaw=b.root.rotation.y;c.base=max(time+.171,.37)+.212*(2-i)
  c.approach=V(end.x-.525*sin(c.a),0,end.z-.525*cos(c.a))
  c.distance=dist(c.start,c.approach);c.arrive=.627+.121*c.distance
  c.lift=reduced?.316:min(4.78,.49+.59*c.distance)+.31*i
  // Keep clear of the seated traveller if returning from behind the bench.
  if(c.start.z>p.z-.38&&Math.abs(c.start.x-p.x)<5.8)c.lift=max(4.12,c.lift)
 }
 const t=time-c.base,a=clamp(t/c.arrive),walk=clamp((t-c.arrive)/.532)
 const meal=t-c.arrive-.532,period=.474+i*.019
 const finish=period*4+.376
 // Standing up never cancels an airborne handful. A walker moving into
 // the feeding patch, however, flushes each bird from its current pose.
 if(!c.alarm&&meal<finish&&!Bay.Life.ready(bench)&&dist(p,pt)<1.69){
  c.alarm={at:time,from:pt.clone(),yaw:b.root.rotation.y,lean:b.body.rotation.x/.72}
 }
 let flap=0,peck=0,bob=0,angle=c.yaw
 if(c.alarm){
  const f=c.alarm,u=clamp((time-f.at)/1.18),fly=sin(PI*u)
  pt.set(mix(f.from.x,leave.x,u),f.from.y*(1-u)+3.42*fly,mix(f.from.z,leave.z,u))
  angle=turn(f.yaw,facing(f.from,leave),smooth(0,.17,u))
  flap=smooth(.005,.265,fly)
  peck=clamp(f.lean)*(1-smooth(0,.079,u))
  if(u>=1){b.at=leave;b.woken=true;restore(b);return true}
 }else if(meal<0){
  const flight=sin(PI*a)
  pt.lerpVectors(c.start,c.approach,mix(a,smooth(0,1,a),.462))
  pt.y=flight*c.lift
  flap=smooth(.008,.34,flight)
  angle=turn(angle,facing(c.start,c.approach),smooth(-.18,.162,t))
  angle=turn(angle,seeds[0].angle,smooth(.67,1,a))
  if(walk>0){
   const d=.525*(1-walk)
   pt.set(end.x-d*sin(c.a),0,end.z-d*cos(c.a))
   bob=.008*sin(6*PI*walk)
  }
 }else if(meal<finish){
  pt.set(end.x,0,end.z)
  const j=min(3,Math.floor(meal/period)),f=meal/period-j
  angle=turn(seeds[max(0,j-1)].angle,seeds[j].angle,smooth(0,.26,f))
  peck=pulse(f,.18,.445,.643,.883)
  for(let k=0;k<4;k++)if(meal/period>=k+.464){
   seeds[k].eaten=true;seeds[k].o.visible=false
  }
  if(meal>period*4)angle=turn(angle,facing(end,leave),smooth(period*4,finish,meal))
 }else{
  const u=clamp((meal-finish)/(1.136+.067*i)),fly=sin(PI*u)
  const h=mix(u,smooth(0,1,u),.529)
  angle=facing(end,leave)
  pt.set(mix(end.x,leave.x,h),fly*(reduced?.51:1.963+.271*i),mix(end.z,leave.z,h))
  flap=smooth(.005,.347,fly)
  if(u>=1){b.at=leave;b.woken=true;restore(b);return true}
 }
 c.at??={};c.at.x=pt.x;c.at.z=pt.z;b.at=c.at;b.root.rotation.y=angle
 articulate(b,flap,peck,bob,t,reduced)
 return true
}
function clear(e){
 if(e.skip){
  stone.visible=mirror.visible=false
  for(const {waves,splash} of rings){
   splash.visible=false;for(const wave of waves)wave.visible=false
  }
 }else{
  for(const o of grains)o.visible=false
  for(const [b,c] of flock){
   if(c.start){b.root.position.set(c.leave.x,0,c.leave.z);b.at=c.leave}
   restore(b)
  }
 }
 events.delete(e.id)
}
function update(dt,p){
 if(!view)return
 seat.visible=!S.opening&&view.arrived.has(1)&&dist(seat.position,p)<max(view.w||46,1.3*(view.h||31))
 if(S.paused)return
 for(const e of events.values()){
  let t=e.time-e.release
  if(S.opening||dist(p,Bay.plan.stops[e.id])>38){clear(e);continue}
  if(!e.launched){
   if(Bay.Motion.action!==e.action||e.action.exiting){
    if(e.skip)stone.visible=false
    else for(const o of grains)o.visible=false
    if(Bay.Motion.action!==e.action||e.action.elapsed>=.22)clear(e)
    continue
   }
   const from=handPoint(e,p)
   if(t<0){
    const k=smooth(.109,.27,e.time)
    if(e.skip){
     stone.visible=k>0;stone.position.copy(from)
     stone.scale.setScalar(k);stone.rotation.set(.08,.63,-.17)
    }else for(let j=0;j<grains.length;j++){
     const o=grains[j],r=.013*sqrt(j)
     o.visible=k>0;o.position.set(from.x+cos(j*2.4)*r,from.y+.018*k,from.z+sin(j*2.4)*r)
    }
   }else{
    e.launched=true;e.release=e.time;t=0
    if(e.skip)cast(e,from)
    else scatter(e,from)
   }
  }
  if(e.launched){
   if(e.skip)skipStone(e,t)
   else feed(e,t)
   if(t>=e.until||!e.skip&&!flock.size)clear(e)
  }
  e.time+=dt
 }
}
Bay.PausePoints={init,can,play,update,pose,bird}
})()
