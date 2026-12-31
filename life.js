/* The four neighbourhoods share a metre scale. Coordinates in the map are
 * site units. Limbs and pivots inside each Blender rig are in metres. */
(()=>{
'use strict'
if(!window.ModelKit||!Bay.Cast)return
const {T,V,make}=ModelKit,{Nav:N,plan:map,state:S,settings:O,smooth:step}=Bay
const {sin,cos,abs,hypot,min,max,PI,atan2,sqrt,exp,floor}=Math
const {clamp,mix,dist}=N,TAU=2*PI,U=2,stops=map.stops
const v=(x=0,y=0,z=0)=>V(x,y,z),up=v(0,1,0),down=v(0,-1,0)
const facing=(a,b)=>atan2(b.x-a.x,b.z-a.z)
const wrap=a=>atan2(sin(a),cos(a))
const along=(p,a,d,x=0)=>({x:p.x+sin(a)*d+cos(a)*x,z:p.z+cos(a)*d-sin(a)*x})
const pulse=(t,a,b,c,d)=>step(a,b,t)*(1-step(c,d,t))
const at=(o,x,y,z)=>{o.position.set(x,y,z);return o}
const group=(name,parent,x=0,y=0,z=0,yaw=0,s=1)=>{
 const g=new T.Group();g.name=name;g.scale.setScalar(s);g.rotation.y=yaw
 parent.add(g);return at(g,x,y,z)
}
const part=(parent,key,move=false,mat)=>{
 const o=Bay.Cast.part(key,move,mat);parent.add(o);return o
}
function sound(o,name,scale=1,range=9){
 if(!Bay.Audio?.fx||S.paused||S.opening)return
 const pt=o.getWorldPosition(v())
 Bay.Audio.fx(name,'street',{x:pt.x,z:pt.z,scale,refDist:3.23,maxDist:range})
}
const shadow=(parent,w,d,z=0,alpha=.224)=>{
 const o=make('落地影',m=>m.ao(0,.008,z,w,d,alpha,'#2d2829'),false)
 // The support group can move under a flying bird. Its actual contact
 // mesh is baked at the origin and follows without a new local pose.
 for(const pad of o.children)pad.matrixAutoUpdate=false
 parent.add(o);return o
}
const landmarks=Object.create(null),locals=[],visitors=[],birds=[],seats=Object.create(null),agents=new Map()
let dog,cat,town,t=0
function visible(p,city,root,extra=0){
 const view=Bay.View
 // A hidden resident has no visible joints or contact shadow. Its next
 // pose re-enables the entire rig before world-space queries and drawing.
 return root.matrixWorldAutoUpdate=root.visible=!!view.arrived.has(city)&&dist(p,root.position)<max(view.w||47,(view.h||32)*1.3)+extra
}
function makePet(id,isDog){
 const s=stops[id],a=map.animal?.[id],x=a?.x??a?.[0]??s.x-(isDog?2.34:1.73),z=a?.z??a?.[1]??s.z+(isDog?.03:0)
 const base={x,z},yaw=facing(base,s)-(isDog?.347:.461)
 const root=group(isDog?'五零':'门边花猫',town,x,0,z,yaw,U),key=isDog?'lab/':'cat/'
 const body=part(root,key+(isDog?'body':'coat'),true)
 const head=group('头颈',root),face=part(head,key+(isDog?'head':'face'))
 const eyes=at(part(head,key+'eyes'),0,isDog?.028:.007,0)
 const ears=[-1,1].map(k=>at(part(head,key+'ear'+k),...(isDog?[k*.084,.062,.001]:[k*.046,.037,-.007])))
 const tail=part(root,key+(isDog?'tail':'curl'))
 tail.position.fromArray(tail.geometry.userData.pivot)
 const paws=isDog?[-1,1].map(k=>at(part(root,key+'paw'+k),k*.09,0,.108)):[]
 const nose=isDog?part(head,'lab/nose'):null,chin=isDog?part(head,'lab/chin'):null
 shadow(root,isDog?.84:.49,isDog?1.49:.793,-.025,.386)
 if(isDog)for(const k of [-1,1])at(shadow(root,.23,.55,.316,.244),k*.111,0,0)
 const pos=body.geometry.attributes.position,norm=body.geometry.attributes.normal
 const rest=pos.array.slice(),bind=norm.array.slice()
 const weights=new Float32Array(rest.length),gy=new Float32Array(rest.length),gz=new Float32Array(rest.length)
 const y0=isDog?.39:.231,z0=isDog?.267:.141
 // Blend the moving neck through the shoulders and the forelegs into
 // the wrists. Save the two derivatives for the inverse transpose below.
 const profile=(y,z)=>{
  const neck=isDog?step(.114,.38,y)*step(-.05,.18,z):step(.09,.202,y)*step(-.015,.112,z)
  return [neck,(1-neck)*step(.063,.196,y)*step(-.25,.071,z),isDog?step(.199,.388,z)*step(.138,.086,y):0]
 }
 const moving=[]
 for(let j=0;j<rest.length;j+=3){
  const y=rest[j+1]=max(0,rest[j+1]),z=rest[j+2],h=.0001
  pos.array[j+1]=y
  const w=profile(y,z)
  if(!w[0]&&!w[1]&&!w[2])continue
  const a=profile(y+h,z),b=profile(y-h,z),c=profile(y,z+h),d=profile(y,z-h)
  moving.push(j)
  for(let k=0;k<3;k++){
   weights[j+k]=w[k]
   gy[j+k]=(a[k]-b[k])/(2*h)
   gz[j+k]=(c[k]-d[k])/(2*h)
  }
 }
 let previous=''
 function breathe(b,shift){
  const dx=head.position.x,dy=head.position.y-y0,dz=head.position.z-z0,A=pos.array,R=norm.array
  if(O.reduced){
   const tag=[dx,dy,dz,b,shift].join()
   if(tag===previous)return
   previous=tag
  }else previous=''
  const left=.012*shift,right=-.021*shift,rise=b*.0087
  for(let i=0;i<moving.length;i++){
   const j=moving[i],x=rest[j],n=weights[j],f=weights[j+1],w=x<0?left:right
   const sx=1+f*b*.072,bx=x*b*.072
   A[j]=x*sx+dx*n
   A[j+1]=rest[j+1]+dy*n+f*rise
   A[j+2]=rest[j+2]+dz*n+w*weights[j+2]
   // The deformation is linear in x on each half. Solve Jᵀ n' = n
   // explicitly so neck lighting follows the pet without re-welding seams.
   const px=bind[j]/sx
   const sy=1+dy*gy[j]+rise*gy[j+1],sz=1+dz*gz[j]+w*gz[j+2]
   const yz=dy*gz[j]+rise*gz[j+1],zy=dz*gy[j]+w*gy[j+2]
   const u=bind[j+1]-px*(dx*gy[j]+bx*gy[j+1])
   const a=bind[j+2]-px*(dx*gz[j]+bx*gz[j+1])
   const det=max(.001,sy*sz-yz*zy),py=(u*sz-a*zy)/det,pz=(a*sy-u*yz)/det
   const inv=1/sqrt(px*px+py*py+pz*pz||1)
   R[j]=px*inv;R[j+1]=py*inv;R[j+2]=pz*inv
  }
  pos.needsUpdate=norm.needsUpdate=true
  if(isDog){paws[0].position.z=.108+left;paws[1].position.z=.108+right}
 }
 const pet={id,s,base,root,body,head,eyes,ears,nose,chin,tail,paws,face,breathe,attention:0,sleep:0,turn:0}
 landmarks[id]=pet
 return pet
}
function gesture(s){
 const M=Bay.Motion,a=M.action,id=s.id
 if(a&&!a.exiting&&a.id===id){M.unpose();return true}
 M.actAt(s,()=>{
  const animal=landmarks[id],seat=seats[id]
  const kind=animal?(id==='H01'?'dog':'cat'):'sit',angle=animal?facing(s,animal.base):seat.angle
  if(O.reduced)M.player.angle=angle
  M.pose(kind,{angle,id,asleep:animal?.sleep>.65})
 })
 return true
}
function start(id){
 id=id?.id||id
 if(landmarks[id]||seats[id])return gesture(stops[id])
 const agent=agents.get(id)
 if(agent)return talk(agent)
 return false
}
function ready(id){
 const a=Bay.Motion.action
 return !!(a&&a.id===id&&!a.exiting&&a.settled)
}
function hint(id){
 if(ready(id)){
  if(seats[id])return id==='A05'?'起来':'起身'
  if(id==='H01')return '读《五零》'
 }
 if(id==='B02'&&cat?.sleep>.65)return '蹲下看看'
 return stops[id]?.act||agents.get(id)?.act
}
function anchor(id){
 const pet=landmarks[id]
 if(pet){
  const p=ready(id)&&id==='H01'?v(...Bay.Motion.player.body.palm(1)):pet.root.localToWorld(pet.head.position.clone())
  return {x:p.x,y:p.y,z:p.z}
 }
 const at=seats[id]?.pivot||agents.get(id)||stops[id]
 return at&&{x:at.x,y:at.y??(seats[id]?.height||1.25),z:at.z}
}
function sitPose(a,p,clock,out){
 const seat=seats[a.id],d=dist(p,seat.pivot)/U
 const move=step(.09,.645,clock)*(1-step(.064,.37,out))
 const sit=step(.285,.796,clock)*(1-step(.017,.278,out))
 const lean=.421*4*sit*(1-sit)+.084*sit
 p.sit=sit;a.settled=sit>.994
 const z=-max(.31,d-.096)*move
 const feet=[-1,1].map(k=>{
  const w=step(k<0?.074:.28,k<0?.37:.539,clock)*(1-step(k<0?.206:.047,k<0?.367:.206,out))
  return {x:k*.129,y:.043*sin(w*PI),z:-d+.531+k*.039,turn:k*.101,w}
 })
 return {sit,feet,hip:[0,mix(.896,seat.height/U+.122,sit),z],torso:[lean,0,0],head:-.081-.514*lean,
  lift:clamp(1.25*move),hands:[-1,1].map(k=>({x:k*(.169+.172*(1-sit)),y:.663+.203*(1-sit),z:z+.346,w:move}))}
}
function pose(a,p){
 if(!a.id||!landmarks[a.id]&&!seats[a.id]&&a.id!=='A03')return {}
 const clock=O.reduced?(a.id==='B02'?1.574:3.1):a.exiting?a.exit:a.time,out=a.exiting?(O.reduced?1:a.elapsed):0
 if(seats[a.id]){const base=sitPose(a,p,clock,out);return Bay.PausePoints?.pose(a,p,base)||base}
 if(a.id==='A03')return helpPose(a,p,clock,out)
 const lab=a.id==='H01',pet=landmarks[a.id],d=dist(p,pet.base)/U
 const crouch=step(.217,.854,clock)*(1-step(.129,.387,out))
 const extend=step(.626,.947,clock)*(1-step(.104,.211,out))
 const weight=step(.233,.777,clock)*(1-step(.114,.357,out))
 const raise=step(.094,.443,clock)*(1-step(.275,.387,out))
 const reachArm=step(.119,.594,clock)*(1-step(.231,.384,out))
 const transfer=step(1.286,1.818,clock),contact=step(1.86,2.093,clock)
 const height=lab?mix(.224,.29,transfer)-.017*contact:.122
 const reach=lab?clamp(d-.462+.029*transfer,.664,.787):clamp(d-.248,.551,.666)
 // Make the staggered step before the full crouch. The hand approaches
 // from below the muzzle, staying clear of the jaw while the dog lifts.
 const feet=[-1,1].map(k=>{
  const w=step(k<0?.136:.331,k<0?.357:.534,clock)*(1-step(k<0?.231:.108,k<0?.39:.265,out))
  return {x:k*(k<0?.161:.204),y:.047*sin(w*PI),z:k<0?.182:.075,turn:k*.536,w}
 })
 const palmX=lab?.147:.217,h=mix(.741,height,step(.386,.805,clock)*(1-step(.128,.357,out)))
 const free=lab||!a.asleep?extend:0
 a.weight=weight;a.settled=lab?clock>=2.064:clock>1.39;a.clock=clock;a.out=out
 return {feet,hip:[0,mix(.895,.384,crouch),-.044*crouch],torso:[1.03*crouch,0,0],head:-.048-.305*crouch,
   knees:[[-.91,.01,1],[1.02,.01,1]],lift:.589*crouch,weight,crouch:1,lean:1,target:[0,0,0],
   hands:[{x:-.323-.129*(1-crouch),y:.493+.414*(1-crouch),z:.523-.214*(1-crouch),w:raise},
    {x:palmX+.217*(1-step(.034,.632,crouch))-.088*4*crouch*(1-crouch),y:h+.125*(1-free)*(1-crouch),z:mix(.513,reach,free),w:reachArm,
     elbow:[.421-.071*pulse(out,.093,.157,.211,.283),-1,-.91]}],
   palmUp:.995*free}
}
// Return a point on the actual exported mesh. Averaging only the lowest
// sub-millimetre band prevents the contact from hopping across triangles.
function support(mesh,n){
 const p=mesh.geometry.attributes.position.array
 let h=Infinity
 for(let i=0;i<p.length;i+=3)h=min(h,p[i]*n.x+p[i+1]*n.y+p[i+2]*n.z)
 let sum=0,x=0,y=0,z=0
 for(let i=0;i<p.length;i+=3){
  const d=(p[i]*n.x+p[i+1]*n.y+p[i+2]*n.z-h)
  if(d>.0016)continue
  const w=(.0016-d)**2
  x+=p[i]*w;y+=p[i+1]*w;z+=p[i+2]*w;sum+=w
 }
 const point=v(x/sum,y/sum,z/sum)
 return point.addScaledVector(n,h-point.dot(n))
}
function afterPose(a,p){
 const pet=landmarks[a.id]
 if(!pet)return
 const lab=pet===dog,clock=a.clock,out=a.out
 if(!lab&&!a.exiting&&a.time>=(O.reduced?.955:2.418))Bay.Motion.unpose()
 if(clock<.601||a.asleep)return
 const root=pet.root,palm=v(...p.body.palm(1))
 root.worldToLocal(palm)
 if(a.exiting&&a.reach)return
 if(!lab){
  const cuff=p.body.arms[1].wrist
  cuff.updateWorldMatrix(true,false)
  const pt=root.worldToLocal(v(0,-.241,.007).applyMatrix4(cuff.matrixWorld))
  const axis=pt.clone().sub(root.worldToLocal(v(0,-.317,.007).applyMatrix4(cuff.matrixWorld))).normalize()
  const n=v(.78,.38,-.7).projectOnPlane(axis).normalize()
  pt.addScaledVector(n,.1384).addScaledVector(axis,.016*sin((clock-1.261)*5.011))
  a.reach={pt,pitch:-.021,turn:-.574}
  return
 }
 const n=v(-1,0,0),wrist=p.body.arms[1].wrist
 wrist.updateWorldMatrix(true,false)
 n.transformDirection(wrist.matrixWorld).applyQuaternion(root.quaternion.clone().invert())
 const rootPoint=(mesh,pitch,turn)=>{
  const q=new T.Quaternion().setFromEuler(new T.Euler(pitch,turn,0,'YXZ'))
  const local=n.clone().applyQuaternion(q.clone().invert())
  const pt=support(mesh,local).applyQuaternion(q)
  return palm.clone().sub(pt).addScaledVector(n,mesh===dog.chin?.0013+.0048*pulse(clock,1.692,1.826,1.934,2.042):-.0011)
 }
 const transfer=step(1.351,1.763,clock)
 const nosePitch=.589,restPitch=-.158
 const sniff=rootPoint(dog.nose,nosePitch,0)
 const rest=rootPoint(dog.chin,restPitch,0)
 const lift=.046*pulse(clock,1.237,1.397,1.731,1.912)
 const pt=sniff.lerp(rest,transfer)
 pt.y+=lift+.006*(1-transfer)*sin((clock-.99)*31)**2
 a.reach={pt,pitch:mix(nosePitch,restPitch,transfer),turn:0}
}
function release(a){
 if(seats[a.id]&&Bay.Motion.player)Bay.Motion.player.sit=0
}
function animatePet(pet,dt,p){
 const {root,id,head,eyes,ears,tail,base,s}=pet,lab=pet===dog
 if(!visible(p,s.city,root))return
 const a=Bay.Motion.action?.id===id?Bay.Motion.action:null
 const r=dist(p,base),clock=a?.clock||0,out=a?.out||0
 const nearby=1-step(2.89,5.5,r)
 const f=O.reduced?1:1-exp(-dt*5.8)
 pet.attention=mix(pet.attention,nearby,f)
 pet.turn=mix(pet.turn,clamp(wrap(facing(base,p)-root.rotation.y),-.49,.49),f)
 const rest=lab?0:a?+a.asleep:O.reduced?0:pulse(t%31,12.2,13.5,21.96,23)
 pet.sleep=mix(pet.sleep,rest,f)
 const nap=pet.sleep
 const shift=lab&&!O.reduced?pulse(t%36,14.2,15.87,23.3,24.39):0
 const breath=O.reduced?0:sin(t*(lab?2.24:2.59)+.31*sin(.73*t)),blinkT=(t+.084*sin(t*.57))%(lab?4.19:3.62)
 const blink=O.reduced?0:pulse(blinkT,.665,.742,.765,.858)
 eyes.scale.y=max(.065,(1-blink)*(1-nap))
 tail.rotation.y=O.reduced?0:lab?.052*sin(t*1.47)+.149*nearby*sin(t*4.69):.117*sin(t*1.71)*(1-nap)
 const perk=lab?pet.attention:(1-nap)*pet.attention
 const sniff=lab&&a?step(.781,1.001,clock)*(1-step(.161,.38,out)):0
 const rub=!lab&&a&&!a.asleep?pulse(clock,.79,1.32,1.923,2.36)*(1-step(.006,.123,out)):0
 const contact=sniff||rub
 const lift=lab?.036*pulse(out,0,.134,.18,.364):0
 const wh=O.reduced?0:.024*sin(t*1.249)
 let pitch=lab?.163-.346*perk+wh:.179-.28*perk+.384*nap
 let turn=pet.turn*perk*(a?.28:.77)+wh,roll=O.reduced?0:.066*sin(t*.81)
 const to=lab?v(.012*shift,.293+.095*perk+.003*breath,.263+.018*perk):v(0,.213+.022*perk-.068*nap+.002*breath,.151+.023*perk+.014*nap)
 if(a?.reach){
  const g=a.reach
  to.lerp(g.pt,contact)
  if(lab){to.y+=lift;roll*=1-contact}
  else{roll=mix(roll,.119,rub)}
  pitch=mix(pitch,g.pitch,contact)
  turn=mix(turn,g.turn,contact)
 }
 head.position.copy(to);head.rotation.set(pitch,turn,roll,'YXZ')
 pet.breathe(breath,shift)
 if(a&&!a.exiting&&!a.asleep&&!a.heard&&clock>=(lab?.981:1.182)){
  sound(lab?pet.nose:pet.face,lab?'sniff':'rub',lab?.949:.927,6.61)
  a.heard=true
 }
 for(let j=0;j<2;j++){
  const k=j?1:-1,when=(t+j*.21)%(lab?7.6:5.43)
  const twitch=O.reduced?0:pulse(when,2.041,2.182,2.253,2.518)
  const asleep=a?.asleep?pulse(clock,.716,.827,.89,1.031)+pulse(clock,1.111,1.224,1.263,1.419):0
  ears[j].rotation.set(-.139*perk-.214*twitch,.127*twitch*k,(lab?.068:-.173)*k*(twitch+perk)-.46*k*asleep)
 }
}

const cast={
 aunt:['晒笋人',.961],cook:['早餐摊主',1.013],fruit:['水果铺老板',.962],fix:['修车人',1.024],
 student:['拿着书的学生',.972],paper:['伞铺掌柜',.99],tea:['糕点摊主',.952],
 walker:['背帆布包的路人',1.006],carrier:['送笋人',1.017],reader:['读书的路人',.987]
}
const stalls={A03:'aunt',H02:'cook',H12:'fruit',X04:'student',X06:'paper',X07:'tea'}
const events=new Map(),props={}
const knees=[v(-.14,.012,1),v(.14,.012,1)],elbows=[v(-.56,-.89,-.63),v(.56,-.89,-.63)]
const A=v(),C=v(),bagElbow=v(-.866,-.828,-.53)
function limb(a,b,mid,len1,len2,pole){
 const line=A.copy(b).sub(a),d=max(.001,line.length())
 line.divideScalar(d)
 if(d>len1+len2-.0001)b.copy(a).addScaledVector(line,len1+len2-.0001)
 const u=min(d,len1+len2-.0001)
 const travel=clamp((len1*len1-len2*len2+u*u)/(2*u),0,len1)
 C.copy(pole).addScaledVector(line,-pole.dot(line)).normalize()
 mid.copy(a).addScaledVector(line,travel).addScaledVector(C,sqrt(max(0,len1*len1-travel*travel)))
}
function link(mesh,a,b){
 mesh.position.copy(a)
 mesh.quaternion.setFromUnitVectors(down,A.copy(b).sub(a).normalize())
}
function citizen(role,city,x,z,angle=0){
 const [name,size]=cast[role]
 const root=group(name,town,x,0,z,angle,U*size),hip=group('胯',root),chest=group('衣',hip),head=group('面容',chest,0,.538,.004)
 // The fitted skin has no local motion. Its parent carries the joint.
 part(hip,'folk/waist').matrixAutoUpdate=false
 part(chest,role+'/coat').matrixAutoUpdate=false
 part(head,role+'/face').matrixAutoUpdate=false
 const eyes=at(part(head,'folk/blink'),0,.107,.07)
 const legs=[],arms=[],seed=(locals.length+1)*3.123
 for(const k of [-1,1]){
  const mirror=(key)=>{const m=part(root,key);m.scale.x=k;return m}
  legs.push({k,thigh:mirror('folk/thigh'),shin:mirror('folk/shin'),shoe:mirror('folk/shoe'),hip:v(),knee:v(),ankle:v()})
  arms.push({k,sleeve:mirror(role+'/sleeve'),wrist:mirror('folk/wrist'),hand:mirror('folk/palm'),shoulder:v(),elbow:v(),joint:v(),palm:v()})
 }
 shadow(root,.728,.456,.041,.307).matrixAutoUpdate=false
 const c={role,root,hip,chest,head,eyes,legs,arms,city,x,z,angle,size,seed,travel:0,pace:0,focus:0,wait:0,
          tools:{},talk:0,aim:0,turn:angle,still:true}
 locals.push(c)
 return c
}
function accessory(c,name,key){
 return c.tools[name]=part(c.root,key||'goods/'+name)
}
function place(gear,q,offset=0,turn=0,lean=0){
 gear.position.copy(q);gear.position.y+=offset
 gear.rotation.set(lean,turn,0,'YXZ')
}
// Keep the actual heel or toe fixed on the street as the shoe rolls.
// The sole is shared by all residents. Its two extreme points on the
// ground plane are sufficient for this small range of pitch angles.
function strideFoot(leg,phase,length,weight,seat){
 const {shoe,ankle,k}=leg,plant=.523,u=clamp((phase-plant)/(1-plant))
 const lift=sin(PI*u),arc=lift*lift
 // A Hermite swing matches the -1 ground velocity at both contacts.
 const run=phase<plant?plant*.5-phase:-plant*.5+u*u*(3-2*u)-(1-plant)*u
 const heel=1-step(0,.094,phase)+step(.836,.993,phase)
 const roll=step(.39,.567,phase)*(1-step(.58,.826,phase))
 const pitch=weight*(.249*roll-.168*heel)
 const turn=k*(.084+.053*seat),pivot=pitch<0?-.068115234375:.158203125
 const correct=pivot*(1-cos(pitch))
 shoe.rotation.set(pitch,turn,0,'YXZ')
 shoe.position.set(k*(.091+.032*seat)+sin(turn)*correct,
    pivot*sin(pitch)+.046*arc*weight,
    .021*k*(1-weight)+run*length*weight-.127*seat+cos(turn)*correct)
 ankle.set(0,.086,0).applyQuaternion(shoe.quaternion).add(shoe.position)
}
function perform(c,o={}){
 const {chest,head,hip,eyes,legs,arms,travel,pace,seed}=c
 const tempo=c.speed?clamp(c.speed/2.112,.765,1):1,length=.989*tempo
 const cycle=travel/(c.size*U*length),q=t+seed,gait=sin(cycle*TAU)
 const seat=o.sit||0,stance=(1-seat)*clamp(pace/tempo)
 const ttl=o.lean||0,twist=cos(cycle*TAU)*stance
 // Mid-stance carries the pelvis over the nearly straight support leg.
 // At weight transfer the hips lower, rather than dropping at mid-stance.
 let pelvis=.858-.0003*stance-(.0292-.007*gait*gait)*tempo*tempo*twist*twist-.014*ttl-(o.lower||0)
 hip.position.set(-.015*stance*gait,0,-.563*seat)
 hip.rotation.y=.054*twist
 for(let i=0;i<2;i++){
  const l=legs[i]
  strideFoot(l,(cycle+i*.5)%1,length,stance,seat)
  l.hip.set(.096*l.k,0,0).applyQuaternion(hip.quaternion).add(hip.position)
  const dx=l.ankle.x-l.hip.x,dz=l.ankle.z-l.hip.z
  if(!seat)pelvis=min(pelvis,l.ankle.y+sqrt(max(0,.7735**2-dx*dx-dz*dz)))
 }
 hip.position.y=mix(pelvis,.5476,seat)
 chest.position.y=.0035*sin(q*2.71)
 chest.rotation.set(ttl+.033*stance+.091*seat,(o.turn||0)-.134*twist,.014*gait*stance,'YXZ')
 head.rotation.set((o.look||0)+.014*sin(q*1.478)-.534*ttl,o.watch||.07*sin(q*.798),.014*sin(q*.914),'YXZ')
 const blink=(q+sin(q*.38)*.249)%4.104
 eyes.scale.y=O.reduced?1:1-.943*pulse(blink,.23,.317,.357,.434)
 for(let i=0;i<2;i++){
  const l=legs[i],k=l.k,ankle=l.ankle
  l.hip.y=hip.position.y
  limb(l.hip,ankle,l.knee,.395,.38,knees[i])
  link(l.thigh,l.hip,l.knee);link(l.shin,l.knee,ankle)
  const r=arms[i],pose=o.hands?.[i]
  r.shoulder.set(k*.182,.441,.009).applyQuaternion(chest.quaternion).add(chest.position).applyQuaternion(hip.quaternion).add(hip.position)
  r.palm.set((.228+.017*stance)*k+hip.position.x,.767+(.026+.041*twist*twist)*stance,.123+k*.182*twist)
  if(seat)r.palm.lerp(A.set(.131*k,.658,-.267),seat)
  if(pose){
   const point=C.set(...pose.slice(0,3))
   if(pose[6]==='chest')point.applyQuaternion(chest.quaternion).add(chest.position).applyQuaternion(hip.quaternion).add(hip.position)
   r.palm.lerp(point,pose[3]??1)
  }
  // Solve to the wrist, accounting for the actual wrist pivot of the
  // open palm, round grip or pinching hand. The prop follows the palm.
  const hand=r.hand,form=pose?.[4]||'palm'
  hand.geometry=Bay.Cast.library.get('folk/'+form)
  hand.name='folk/'+form
  if(pose?.[5]?.isQuaternion)hand.quaternion.copy(pose[5])
  else if(pose)hand.rotation.set(...(pose[5]||[0,0,0]),'YXZ')
  else hand.rotation.set(1.408,.034*k,-k*PI/2,'YXZ')
  if(pose?.[6]==='chest')hand.quaternion.premultiply(chest.quaternion).premultiply(hip.quaternion)
  if(pose&&pose[3]<1&&c.still===false){
   const rest=new T.Quaternion().setFromEuler(new T.Euler(1.408,.034*k,-k*PI/2,'YXZ'))
   if(seat)rest.slerp(new T.Quaternion().setFromAxisAngle(v(0,0,1),-k*PI),seat)
   hand.quaternion.slerp(rest,1-pose[3])
  }
  r.joint.fromArray(hand.geometry.userData.pivot).applyQuaternion(hand.quaternion).add(r.palm)
  limb(r.shoulder,r.joint,r.elbow,.268,.244,c.role==='walker'&&!i?bagElbow:elbows[i])
  hand.position.copy(r.joint).sub(A.fromArray(hand.geometry.userData.pivot).applyQuaternion(hand.quaternion))
  r.palm.copy(hand.position)
  link(r.sleeve,r.shoulder,r.elbow);link(r.wrist,r.elbow,r.joint)
 }
}
function installStalls(){
 const street=Bay.Street?.scenes||{}
 for(const id of ['A05','B07']){
  const s=stops[id],mesh=street['凳'+s.city],height=s.city===0?.865:.866
  seats[id]={pivot:mesh?.position||v(s.x,0,s.z+(s.city===0?1.452:1.457)),angle:mesh?.rotation.y??PI,height}
 }
 props.tray=street['翻匾']
 if(props.tray){props.initial=props.tray.rotation.y;props.origin=props.tray.position.clone()}
 for(const [city,role,x,z,,a] of Bay.garden.spots){
  if(!cast[role])continue
  const c=citizen(role,city,x,z,a)
  if(role==='student'){
   accessory(c,'book')
   c.start={x,z};prepareStudent(c)
   props.student=c
   continue
  }
  c.id=Object.keys(stalls).find(id=>stalls[id]===role)
  switch(role){
   case 'cook':
    for(const key of ['griddle','clamp'])accessory(c,key)
    c.tools.bag=part(c.root,'goods/bag',true)
    c.tools.unfolded=c.tools.bag.geometry.attributes.position.array.slice()
    break
   case 'fruit':
    for(const key of ['small','large','wrap'])accessory(c,key)
    break
   case 'tea':
    accessory(c,'tray');accessory(c,'cake')
    break
   case 'paper':setupParasol(c);break
   case 'fix':setupRepair(c);break
  }
  props[role]=c
 }
}
function setupParasol(c){
 const g=c.tools,stem=accessory(c,'shaft','paper/shaft')
 g.canopy=at(part(stem,'paper/canopy',true),0,.813,0)
 g.fold=g.canopy.geometry.attributes.position.array.slice()
 g.normal=g.canopy.geometry.attributes.normal.array.slice()
 g.rim=[]
 for(let i=0;i<g.fold.length;i+=3)if(g.fold[i]**2+g.fold[i+2]**2>.471**2)g.rim.push(i/3)
 g.basin=at(part(c.root,'paper/basin'),-.371,0,-.098)
 g.drops=Array.from({length:7},()=>part(c.root,'paper/drop'))
 g.open=0
}
function setupRepair(c){
 const rig=group('补胎架',town,c.x-.252,0,c.z+1.052,0,U)
 const bike=group('修好的车',rig),g=c.tools
 g.rig=rig;g.bike=bike
 part(bike,'repair/frame')
 g.wheels=[-.495,.526].map(x=>at(part(bike,'repair/wheel'),x,.312,0))
 g.lever=at(part(bike,'repair/lever'),.365,.963,-.132)
 at(part(rig,'repair/rack'),-.086,0,-.098)
 const pump=group('气筒',rig,.638,0,-.626,atan2(.512,-.1))
 part(pump,'repair/pump')
 g.pump=at(part(pump,'repair/handle'),0,.884,0)
 shadow(rig,2.13,.484)
 Object.assign(c,{id:'mechanic',act:'车间怎么走？',label:cast.fix[0],passer:true})
 agents.set(c.id,c)
}
let turns=0
function react(id,value){
 const role=stalls[id]
 if(!role)return false
 if(id==='A03'&&(value==='turn'||value===true)){
  const M=Bay.Motion
  if(M.action?.id===id)return true
  M.actAt(stops.A03,()=>{
   turns++
   events.set(role,{when:S.seconds,value:'turn'})
   const target=props.tray?.position||v(3.5,1.74,58.04)
   M.pose('tray',{id:'A03',angle:facing(stops.A03,target)})
  })
 }else{
  const open=!['close','off',false].includes(value)
  events.set(role,{when:S.seconds,value:open?value??'offer':'close'})
 }
 return true
}
function helpPose(a,p,clock,out){
 const active=pulse(clock,.068,.479,1.399,1.925)*(1-step(0,.38,out))
 if(!a.exiting&&a.time>=(O.reduced?.469:1.943))Bay.Motion.unpose()
 const tray=props.tray?.position||v(3.5,1.74,58.04)
 return {torso:[.384*active,0,0],head:.241*active,hip:[0,.894-.109*active,-.015*active],
  hands:[-1,1].map(k=>({x:.156*k,y:tray.y/U+.023,z:dist(p,tray)/U-.4646,w:active,grip:.407*active}))}
}
function stall(c,p,dt){
 const {role,tools:g,root,seed}=c
 const ev=events.get(role),age=ev?S.seconds-ev.when:Infinity
 const s=stops[c.id],near=!!ev&&ev.value!=='close'&&(role==='paper'||age<3.812)&&dist(p,s||c)<5.18
 const offer=near?O.reduced?+(age<2.69):pulse(age,0,.451,3.024,3.678):0
 const chosen=ev?.value!=='offer'
 const q=t+seed,idle=O.reduced?0:sin(q*1.137)
 const time=O.reduced?.846:age
 if(role==='fruit')root.rotation.y=-1.094+.073*idle
 if(role==='tea')root.rotation.y=1.923-PI+.042*idle
 if(role==='paper')root.rotation.y=PI-2.761
 const look=clamp(wrap(facing(c,p)-root.rotation.y),-.794,.794)*(1-step(2.6,6.13,dist(c,p)))
 if(role==='fix'){repair(c,dt,p);return}
 if(role==='aunt'){
  const tray=props.tray,turn=ev?.value==='turn'
  const spin=turn?(O.reduced?1:step(.458,1.457,time)):0
  const hold=turn?(O.reduced?+(age<.445):pulse(time,.041,.372,1.49,1.972)):offer
  const gather=O.reduced?0:pulse(q%14,4,5.041,6.73,7.804)
  const y=1.74+.046*hold*sin(spin*PI)
  if(tray){
   tray.rotation.y=props.initial+PI*(turns+(turn?spin-1:0))+.123*gather*(1-hold)
   const slide=turn?0:offer
   c.push=mix(c.push||0,slide,O.reduced?1:1-exp(-dt*15))
   tray.position.copy(props.origin)
   tray.position.z+=.099*c.push
   tray.position.y=y
  }
  const centre=tray?.position||v(3.5,1.74,58.04)
  root.rotation.y=facing(c,centre)
  const reach=(dist(c,centre)-.715)/(U*c.size)
  const rest=O.reduced?0:.0045*(idle-1)
  perform(c,{lean:.238+.201*max(gather,hold),watch:.24*look,look:.25,
   hands:[-1,1].map(k=>[.147*k+.042*sin(spin*PI),(y-.057)/(U*c.size)+rest*(1-hold),reach+.018*k*sin(spin*TAU),
    .56+.44*max(hold,gather)])})
 }else if(role==='cook'){
  const guest=props.traveller,order=purchaseTime(guest)
  const attend=pulse(order,.018,.502,3.169,3.804)
  const give=pulse(order,1.436,2.023,2.704,3.174)
  root.rotation.y=mix(-1.127+.093*idle,facing(c,guest),attend)
  const ready=chosen?offer:0,heat=O.reduced?0:pulse(q%9.638,1.5,1.782,2.101,2.585)
  const shut=order>=0?pulse(order,.413,.606,.863,1.174):near?(O.reduced?+(age<.449):pulse(time,.04,.295,.55,.92)):heat
  const low=.984+.012*idle-.052*shut,tilt=-(1-shut)*.651
  at(g.griddle,-.029,low,.211)
  g.clamp.rotation.x=tilt
  g.clamp.position.copy(g.griddle.position).add(v(0,.048,0)).sub(v(0,.048,0).applyQuaternion(g.clamp.quaternion))
  const handle=v(.044,.123,.105).applyQuaternion(g.clamp.quaternion).add(g.clamp.position)
  const bag=ready>=.51||order>1.178&&order<3.142
  if(shut>.89&&!c.closed&&!bag)sound(g.clamp,'clack',near?.81:.46,11.2)
  if(bag&&!c.serving)sound(g.bag,'paper',.59,7)
  c.closed=shut>.89;c.serving=bag
  const serve=order<0?[.096,1.13,.473]:[.104-.037*give,1.02+.08*give,.307+.238*give]
  perform(c,{lean:.109+.159*shut+.084*give,watch:look*(1-attend),look:.109+.22*shut,
   hands:[bag?null:[-.224,low-.024,.25,1,'grip'],bag?serve:[handle.x,handle.y,handle.z,1,'grip',[tilt,0,0]]]})
  g.griddle.visible=g.clamp.visible=!bag
  g.bag.visible=bag&&(order<0||!guest.parcel)
  place(g.bag,c.arms[1].palm,.081,order<0?.09:0)
  if(g.bag.visible){
   const fold=O.reduced?1:order<0?step(.255,.756,age):step(1.193,1.628,order)
   const pos=g.bag.geometry.attributes.position,rest=g.unfolded
   if(fold!==g.folded){
    for(let i=0;i<rest.length;i+=3){
     const f=step(.024,.065,rest[i+1])
     pos.array[i+1]=rest[i+1]+.052*f*(1-fold)
     pos.array[i+2]=rest[i+2]*(1+.34*f*(1-fold))+.025*f*sin(PI*fold)
    }
    pos.needsUpdate=true;g.bag.geometry.computeVertexNormals();g.folded=fold
   }
  }
 }else if(role==='fruit'){
  const pick=chosen?offer:0,k=ev?.value==='small'||ev?.value==='小的'?1:0
  const hands=[0,1].map(j=>[(j?1:-1)*.155,.942+.152*offer+.032*sin(q*1.384+j),.233+.124*offer+(j===k?.106*pick:0)])
  perform(c,{lean:.131*offer,watch:look,look:.079*(1-offer),hands})
  for(let j=0;j<2;j++)place(j?g.small:g.large,c.arms[j].palm,(j?.039:.052)*(-.1)-.0108+(pick>.381&&j===k?.0038:0))
  g.wrap.visible=pick>.381;place(g.wrap,c.arms[k].palm,-.009);g.wrap.position.z+=.039
 }else if(role==='tea'){
  const serve=chosen?offer:0
  perform(c,{lean:.106,watch:look,look:.174*(1-offer),
    hands:[[-.133,.984,.319],[.086+.102*offer,1.114+.118*offer,.29+.117*offer+.074*serve,1,'pinch']]})
  place(g.tray,c.arms[0].palm,0,.087);g.tray.position.z+=.072
  place(g.cake,c.arms[1].palm)
 }else if(role==='paper'){
  const open=near&&dist(p,s)<4.57
  if(ev&&!open)events.delete('paper')
  g.open=O.reduced?+open:clamp(g.open+(open?1:-1)*dt*1.653)
  parasol(c,step(0,1,g.open),look,age)
 }
}
function parasol(c,w,look,age){
 const g=c.tools,q=t+c.seed
 const turn=O.reduced?0:sin(q*1.555)
 const lean=-.087+.081*w,tip=-.071*w
 g.shaft.rotation.set(lean,0,tip,'ZXY')
 const grip=g.shaft.quaternion.clone().multiply(new T.Quaternion().setFromAxisAngle(v(0,0,1),PI/2))
 perform(c,{lean:.066*(1-w),watch:look,look:.18-.31*w,
  hands:[[-.254-.056*sin(PI*w),1.064+.188*w,.244+.069*w+.087*sin(PI*w),1,'grip',grip],[.164,.988,.272]]})
 g.shaft.position.copy(c.arms[0].palm)
 g.canopy.rotation.y=.69*w+turn*.723
 const geo=g.canopy.geometry.attributes
 if(w!==g.last){
  // Fold the ribs without shortening them. A little pleating remains
  // between each pair of bamboo spars when the paper is gathered.
  const u=.099+.901*w
  for(let i=0;i<g.fold.length;i+=3){
   const x=g.fold[i],y=g.fold[i+1],z=g.fold[i+2],r2=x*x+z*z
   const f=u+.023*(1-w)*cos(24*atan2(x,z))
   geo.position.setXYZ(i/3,x*f,w*y-(1-w)*sqrt(r2+y*y),z*f)
   const nx=g.normal[i],ny=g.normal[i+1],nz=g.normal[i+2]
   A.set(nx+(1-w)*x*ny*3.3,ny*w,nz+(1-w)*z*ny*3.3).normalize()
   geo.normal.setXYZ(i/3,A.x,A.y,A.z)
  }
  geo.position.needsUpdate=geo.normal.needsUpdate=true;g.last=w
 }
 // Start each drop on an actual moving rim vertex. Once a bead leaves
 // the paper, the rotating ribs no longer carry the water sideways.
 const bowl=g.basin.position
 for(let i=0;i<g.drops.length;i++){
  const drop=g.drops[i],ageOfDrop=age-.628-i*.147
  if(O.reduced||w<.876||ageOfDrop<0||ageOfDrop>.646){
   drop.visible=false;drop.userData.tip=null
   continue
  }
  let tip=drop.userData.tip
  if(!tip){
   const tx=bowl.x+.083*cos(i*2.4),tz=bowl.z+.029*sin(i*2.4)
   let best=Infinity
   tip=drop.userData.tip=v()
   for(const j of g.rim){
    A.fromBufferAttribute(geo.position,j).applyQuaternion(g.canopy.quaternion)
    A.add(g.canopy.position).applyQuaternion(g.shaft.quaternion).add(g.shaft.position)
    const error=(A.x-tx)**2+(A.z-tz)**2
    if(error<best){best=error;tip.copy(A)}
   }
  }
  drop.position.copy(tip)
  drop.position.y-=.5*9.81*ageOfDrop*ageOfDrop/c.size
  drop.visible=drop.position.y>.173/(U*c.size)+.026
 }
}
function repair(c,dt,p){
 const g=c.tools,rig=g.rig
 const u=O.reduced?3.154:t%18.52,height=.119*(1-pulse(u,1.083,2.461,15.411,17.103))
 const first=pulse(u,3.27,3.641,3.887,4.146),second=pulse(u,4.581,4.813,4.964,5.329)
 const test=max(first,second),pump=pulse(u,5.731,7.437,13.029,14.829)
 const press=(.5-.5*cos((u-7.69)*3.513))*pulse(u,7.608,8.012,12.69,13.021)
 g.bike.position.y=height
 g.pump.position.y=.884-.255*press
 g.lever.rotation.y=-.12*test
 if(c.braking&&test<.29&&!O.reduced)sound(g.lever,'brake',.68,10.18)
 c.braking=test>.29
 if(!O.reduced)for(let w of g.wheels)w.rotation.z-=dt*(height>.022?3.106:1.736*(1-test)*pulse(u,2.353,2.741,5.316,5.707))
 const angle=g.pump.parent.rotation.y
 c.root.rotation.y=angle*pump
 const view=clamp(wrap(facing(c,p)-c.root.rotation.y),-.86,.86)*clamp(c.talk)
 // Attach hands to actual seat, handlebar and pump in world coordinates.
 // While switching tools, lift them clear of the brake lever and turn.
 rig.updateWorldMatrix(true,true)
 c.root.updateWorldMatrix(true,false)
 const local=c.root.matrixWorld.clone().invert()
 const plane=local.clone().multiply(g.bike.matrixWorld),shaft=local.clone().multiply(g.pump.matrixWorld)
 const saddle=v(-.173,.857,0).applyMatrix4(plane)
 const handle=v(.3515,.9865,-.2095).applyMatrix4(plane)
 const open=new T.Quaternion().setFromAxisAngle(v(0,0,1),PI)
 const grip=new T.Quaternion().setFromUnitVectors(v(1,0,0),v(.035,-.001,.093).normalize())
 const rotate=c.root.quaternion.clone().invert()
 const change=sin(pump*PI),reach=step(.113,.861,pump)
 const hands=[saddle,handle].map((pt,i)=>{
  const goal=v(i?.081:-.081,0,0).applyMatrix4(shaft)
  pt.lerp(goal,reach)
  pt.y+=change*(i?.307:.37)
  const q=(i?grip:open).slerp(g.pump.parent.quaternion,reach).premultiply(rotate)
  return [pt.x,pt.y,pt.z,1,i||pump>.432?'cradle':'palm',q]
 })
 perform(c,{lean:mix(.418,.399+.224*press,pump)-.217*change,lower:.034+.168*press,
  watch:view,look:.275-.28*clamp(c.talk),hands})
}

function itinerary(c,rows,speed,start=0){
 // A resident has one root and a cyclic itinerary, including the traveller
 // who goes over Bamboo Creek. Nothing is respawned at the other landing.
 c.path=rows.map(([x,z,pause=0,task=''])=>{
  const p=N.nearest({x,z},2.3)
  return p&&{...p,pause,task}
 }).filter(Boolean)
 if(c.path.length<2)return
 const first=c.path[start]
 c.still=false;c.index=start;c.x=first.x;c.z=first.z
 c.wait=first.pause;c.task=first.task;c.speed=speed;c.hold=0;c.sit=0;c.parcel=false
 c.root.position.set(c.x,0,c.z)
 c.angle=facing(c,c.path[(start+1)%c.path.length]);c.root.rotation.y=c.angle
 visitors.push(c)
}
function backtrack(rows){
 return rows.concat(rows.slice(1,-1).reverse().map(([x,z])=>[x,z]))
}
function prepareStudent(c){
 const s=stops.X04
 const green=map.trees?.find(([city,k])=>city===3&&k==='green')
 c.flower=green?{x:green[2],z:green[3]}:s
 itinerary(c,backtrack([[s.x-3.2,s.z-9.02,2.68,'read'],[s.x-1.77,s.z-5.48],
  [s.x-1.61,s.z+1.934],[s.x+1.55,s.z+1.55],[s.x+1.53,s.z+.55,12.719,'point']]),1.986,4)
}
function installVisitors(){
 const b=map.ports.find(x=>x.id==='ah'),[x,z]=b.a,[x2,z2]=b.b,s=stops.H02
 const c=citizen('walker',0,x-11.3,z-.875,PI/2)
 Object.assign(c,{id:'traveller',act:'问个好',label:cast.walker[0],passer:true})
 accessory(c,'bag');agents.set(c.id,c);props.traveller=c
 c.tools.corner=at(part(c.tools.bag,'goods/corner'),0,.062,0)
 c.tools.corner.visible=false
 c.tools.tote=part(c.chest,'walker/tote',true)
 c.tools.woven=c.tools.tote.geometry.attributes.position.array.slice()
 const shoreX=s.x+2.33,shoreZ=stops.H11.z+3.188
 props.shore=at(part(town,'goods/shore'),shoreX,0,shoreZ)
 props.shore.scale.setScalar(U)
 itinerary(c,backtrack([[x-17,z-.65,3.4,'watch'],[x-8.86,z-.664],[x-2.14,z-1.38],[x,z-.817],[x2,z2-.678],
  [s.x-2.85,s.z+4.91],[s.x+.985,s.z+1.267,3.843,'buy'],[s.x+2.5,z2-.522],
  [shoreX,shoreZ-1.383,8.332,'shore']]),2.289,1)
 const a=stops.A04,k=stops.A03
 const carrier=citizen('carrier',0,a.x,a.z,PI/2)
 accessory(carrier,'basket')
 itinerary(carrier,backtrack([[a.x-1.175,a.z+1.18,4.157,'watch'],[a.x+6.4,a.z+1.272],
  [k.x-7.55,a.z+1.083],[k.x-1.31,k.z+1.785,5.942,'watch']]),1.741,0)
 // The strip outside the workshop is too narrow for two people abreast.
 // The reader uses the broad shaded riverside walk east of the exhibition.
 const reader=citizen('reader',2,164.38,-12.17)
 accessory(reader,'book')
 itinerary(reader,backtrack([[164.38,-12.17,4.694,'read'],[167.47,-12.12],
   [170.36,-12.16],[173.47,-12.22,7.34,'read']]),2.13,1)
 const h=stops.H03
 const pupil=citizen('student',1,h.x,h.z)
 auxiliaryCampus(pupil,h)
 for(const [id,city,role,dye,pace,start,gear,label,act,line,walk] of neighbourhoods){
  const [x,z]=walk[start]
  const walker=citizen(role,city,x,z)
  // Preserve the seams, cuffs and shadowing on each Blender garment.
  // Only recolour fabric. Hands and hair use their original vertex colours.
  const ink=new T.Color(dye),tint=new T.Color()
  const dyed=mesh=>{
   const g=mesh.geometry.clone(),col=g.attributes.color
   const cloth={reader:0x9b4642,student:0xa6aacc,walker:0x97c0c4,carrier:0x807648}[role]
   const dyeBase=new T.Color(cloth),base=max(dyeBase.r,dyeBase.g,dyeBase.b)
   for(let i=0;i<col.count;i++){
    tint.fromBufferAttribute(col,i)
    const tone=tint.getHex()
    if(tone===0xe6a47b||tone===0xffdb92||tone===0xf6f0d8||tone===0xf4e4bd||tone===0xd4bb7b)continue
    const value=.24+.76*min(1.06,max(tint.r,tint.g,tint.b)/base)
    col.setXYZ(i,ink.r*value,ink.g*value,ink.b*value)
   }
   mesh.geometry=g
  }
  dyed(walker.chest.getObjectByName(role+'/coat'))
  dyed(walker.arms[0].sleeve);walker.arms[1].sleeve.geometry=walker.arms[0].sleeve.geometry
  if(gear)accessory(walker,gear)
  Object.assign(walker,{id,act,label,line,passer:true,dye})
  walker.root.name=label;agents.set(id,walker)
  itinerary(walker,backtrack(walk),pace,start)
 }
}
// Different local errands stay clear of doors, street furniture, traffic
// and the two sides of the lakeside bench. Extra dialogue is optional.
const neighbourhoods=[
 ['creek',0,'reader',0x3b7883,1.604,1,'book','读书人','问问溪边的事','水口那儿有一片缺了角的竹叶。看它怎么绕过石头。',[[-17.6,68.92,4.3,'read'],[-11.09,69.13],[-5.18,69.02,1.79,'watch']]],
 ['breeze',0,'student',0xb56740,1.871,1,null,'散步的邻居','听听邻居说什么','站在屋檐下等一等。起风时，竹片会先碰一下。',[[2.51,66.72,2.96,'watch'],[7.32,66.29],[9.47,65.53],[13.94,65.46],[14.18,64.26,3.71,'watch']]],
 ['willow',1,'walker',0x557c57,1.806,1,null,'柳岸的路人','问问湖边的事','靠柳树的石凳还空着。扁一点的石子，能在水上多跳几下。',[[58.98,69.21,2.07,'watch'],[60.18,69.39],[61.48,69.12],[61.44,67.97],[61.09,66.95,4.32,'watch']]],
 ['library',1,'reader',0x4b747c,2.048,0,'book','抱书的同学','跟同学打招呼','机房那边有人在画搜索树。你也帮忙看看，还能剪吗？',[[53.86,52.82,2.8,'read'],[53.91,56.08],[63.18,56.08],[63.01,52.43,3.64,'read']]],
 ['practice',1,'student',0xaa6d44,2.148,1,'book','下课的同学','问问课桌在哪','课桌上那个魔方，趁下课还能拧两下。',[[100.32,36.96,2.01,'watch'],[100.46,38.36],[100.89,40.87],[101.52,42.43],[106.34,42.38,4.17,'read']]],
 ['studio',1,'reader',0x386454,1.91,1,null,'实习楼前的行人','问问实习楼','绿色挑檐那栋就是新识职路。试试连点两次提交。',[[112.28,42.48,2.8,'watch'],[117.28,42.37],[123.43,42.46,3.88,'watch']]],
 ['courier',2,'carrier',0x437889,1.988,1,null,'银杏下的路人','问问秋天的北京','树下那辆单车还有铃。按一下，看看叶子。',[[110.81,-5.84,3.1,'watch'],[114.08,-5.16],[120.49,-5.66,3.82,'watch']]],
 ['hutong',2,'walker',0xab5038,1.789,1,null,'槐树下的路人','聊聊鸽子','长椅上坐稳了再伸手，鸽子才敢过来。',[[128.18,-6.15,2.96,'watch'],[135.12,-6.08],[143.59,-6.06,4.86,'watch']]],
 ['campus',3,'student',0x29817a,2.052,1,'book','连廊里的同学','问问深窗','楼下那两排小灯，一排保持原来的接入偏好，一排换了。哪一排断得更久？',[[172.44,54.02,3.44,'read'],[179.31,54.08],[187.74,54.02],[193.61,54.26,3.87,'watch']]],
 ['awning',3,'walker',0x995367,1.659,1,null,'街坊','问问灯芯糕','灯芯糕细得像根灯芯，咬下去才知道有点辣。',[[195.73,66.38,2.76,'watch'],[197.56,66.15],[199.75,66.16],[200.18,63.78,4.58,'watch']]]
]
function auxiliaryCampus(c,s){
 accessory(c,'book')
 // Pause to read in the recess at the west gate, clear of the one-person
 // frontage between the wall and the bus' swept rear corner.
 itinerary(c,backtrack([[30.62,34.20,3.643,'read'],[31.71,34.75],
  [32.04,36.29,6.582,'read']]),1.932,1)
}
// Loading a bookmark or explicitly jumping to a stop is instantaneous.
// Leave the visitor at the requested coordinates. If that place happens
// to be occupied, give the local walker the nearest clear shoulder before
// the arrival is first drawn. Normal movement always uses giveWay().
function welcomeSpace(p){
 if(!p)return
 for(const c of visitors){
  if(dist(p,c)>=1.29)continue
  const a=facing(p,c)
  let dest=null,score=Infinity
  for(const d of [1.37,1.61,1.99,2.47,3.04])for(let j=0;j<28;j++){
   const x=along(p,a+TAU*j/28,d)
   if(!N.straight(c,x)||N.coastZone(x,.081)||!freeStep(c,x)||!c.crosswalk&&Bay.Traffic?.kerb?.(x))continue
   const cost=dist(c,x)+.15*dist(x,c.path[c.index])+.08*abs(wrap(facing(c,x)-c.angle))
   if(cost<score){score=cost;dest=x}
  }
  if(!dest)continue
  if(!c.returnTo)c.returnTo={x:c.x,z:c.z}
  c.escape=c.reserved=null;c.profile=c.pace=c.sit=c.sitT=c.laneSide=0
  c.hold=.27;c.x=dest.x;c.z=dest.z;c.angle=facing(c,p)
  c.root.position.set(c.x,0,c.z);c.root.rotation.y=c.angle
 }
}
function radius(c){
 // In a narrow passage the visitor turns in profile to let a walker by.
 return c.tucked?.915:1.181
}
function blocked(q,pad=0){
 const p=Bay.Motion.player
 for(const c of visitors){
  if(!c.root.visible&&dist(c,p)>8)continue
  const at=c.root.position,r=radius(c)+pad,dx=q.x-at.x,dz=q.z-at.z
  if(abs(dx)>=r||abs(dz)>=r)continue
  const d=dx*dx+dz*dz
  if(d>=r*r)continue
  // Loading a saved position must always allow a step out of a crowd.
  if(pad<.1&&d>(p.x-at.x)**2+(p.z-at.z)**2+1e-9)continue
  return true
 }
 return false
}
function nearest(p){
 let best=null,d=3.14
 for(const c of agents.values()){
  if(!c.root.visible)continue
  const r=dist(p,c)
  const to=c.still?c.mouth:c
  if(r>=d||!to||!N.straight(p,to))continue
  d=r;best=c
 }
 return best
}
function talk(c){
 const p=Bay.Motion.player
 if(!c.root.visible||dist(p,c)>3.31)return false
 c.talk=3.62
 Bay.Motion.stopPath()
 Bay.UI?.meet?.({x:p.x,z:p.z,angle:facing(p,c)})
 if(c.line){Bay.UI?.chat?Bay.UI.chat(c,c.label,c.line):Bay.toast(c.line,3680);return true}
 Bay.toast(c.role==='fix'?'看脚下那根白线，拐进去就到了。':'桥那头的锅，刚热。',2890)
 return true
}
function intent(p){
 const route=Bay.Motion.route
 let end=route[0],d=end?dist(p,end):0
 if(d<.14&&route.length>1){end=route[1];d=dist(p,end)}
 const a=d>.01?facing(p,end):p.angle
 const active=!!end||p.speed>.091
 const cycling=active&&!O.walkOnly&&(p.cycle>.001||N.onBridge(p,.396))
 const endSpan=end&&d<10&&route[1]&&N.onBridge(end,.046)
 const inlet=endSpan&&N.onBridge(route[1],.046)?.bridge===endSpan.bridge?endSpan.bridge:null
 // At a landing the front tyre reaches beyond the next route point.
 // Reserve both wheels until the cyclist is back on foot.
 return {x:sin(a),z:cos(a),active,inlet,tail:cycling?1.966:0,
  reach:d?min(d+(cycling?2.176:0),8.47):p.speed>.091?clamp(2.48+p.speed*.75,3.191,8.371):0}
}
function gap(q,p,way){
 const dx=q.x-p.x,dz=q.z-p.z
 const f=clamp(dx*way.x+dz*way.z,-way.tail,way.reach)
 return hypot(dx-f*way.x,dz-f*way.z)
}
function giveWay(c,p,way){
 // Prefer the nearest free shoulder on the same side of the walker.
 // Both the prediction and the actual step are checked against the map.
 const now=gap(c,p,way),distance=dist(c,p),span=N.onBridge(c,.31)
 let winner=null,score=-Infinity
 const base=atan2(way.x,way.z)
 // Stay inside the reserved strip, even during a second evasive step.
 const blocked=q=>c.crosswalk
  ?abs(q.z-c.crosswalk[0].q.z)>1.72||Bay.Traffic?.blocked(q,.24,c)
  :Bay.Traffic?.kerb?.(q)
 const tryPoint=q=>{
  if(blocked(q))return
  const d=gap(q,p,way),travel=dist(q,c),r=dist(q,p)
  if(d<now+.034||r<min(distance,1.307)-.009||!N.straight(c,q))return
  const x=q.x-c.x,z=q.z-c.z
  const closest=clamp(((p.x-c.x)*x+(p.z-c.z)*z)/(travel*travel||1))
  if(hypot(c.x+x*closest-p.x,c.z+z*closest-p.z)<min(distance,radius(c)+.018)-1e-6)return
  const value=4.1*min(d,span?1.074:c.crosswalk?1.712:1.644)-travel-.246*abs((q.x-c.x)*way.x+(q.z-c.z)*way.z)
  if(value>score){score=value;winner=q}
 }
 if(span){
  const b=span.bridge
  for(const k of [-1,1]){
   const dx=(b.b[0]-b.a[0])/b.length,dz=(b.b[1]-b.a[1])/b.length
   const f=k*(b.width*.5-.852)-span.c
   tryPoint({x:c.x+f*dz,z:c.z-f*dx})
  }
 }
 if(!winner)for(let k=0;k<14;k++){
  const a=base+PI/2+k*PI/7
  for(let r of [.57,1.055,1.614,2.064])tryPoint(along(c,a,r))
 }
 // At a concave edge, step back along free ground before moving aside.
 // Each candidate must increase the distance from the person passing by
 // continuously, including the first partial step.
 if(!winner&&way.active&&distance<1.56){
  for(let k=0;k<26;k++){
   const a=base+k*PI/13,x=sin(a),z=cos(a)
   if((c.x-p.x)*x+(c.z-p.z)*z<0)continue
   for(let r of [.093,.221,.413,.769,1.31]){
    const q=along(c,a,r)
    if(!N.straight(c,q)||blocked(q))break
    const value=3.81*(gap(q,p,way)-now)+dist(q,p)-distance-.19*r
    if(value>score){score=value;winner=q}
   }
  }
 }
 return winner
}
const shoulderTuck=.142
function bridgeYield(c,p,way,span,d){
 if(!span||c.role!=='walker')return
 const b=span.bridge,ux=(b.b[0]-b.a[0])/b.length,uz=(b.b[1]-b.a[1])/b.length
 const into=way.x*ux+way.z*uz,forward=(c.x-p.x)*way.x+(c.z-p.z)*way.z
 // Reserve the same rail before the front wheel enters the bridge.
 // A turn on the approach must not send the walker across its path.
 const west=booked?.bike&&b.id==='ah'&&c.x>=24&&abs(span.c)<1.08
 // The rail visually ends one post beyond the masked deck. Turn to face
 // the rider there too, so the bag and the actual walking root agree.
 const gate=b.id==='ah'&&c.x>24.01&&c.x<37.99
 const berth=booked&&c.reserved&&((span.t>.001||west)&&span.t<.999||gate)
 if(booked&&!berth&&(span.t<=.001||span.t>=.999))return
 const inlet=way.inlet===b,locked=c.laneSide&&d<3.471
 if(!berth&&!inlet&&!locked&&(!way.active||abs(into)<.86||forward < -1.97||forward>way.reach+2.24))return
 // Keep the walking point inside the padded navigation mesh. Once stopped,
 // turn to face the passing rider and stand side-on against the free rail.
 const lateral=span.c-((c.x-p.x)*way.z-(c.z-p.z)*way.x)/(into||1)
 let side=berth?c.laneSide||(span.c>=0?1:-1):locked?c.laneSide:!inlet&&abs(lateral)>.013?(lateral>0?-1:1):(span.c>=0?1:-1)
 if(d<1.83&&side*span.c<-.014)side=-side
 const offset=side*(b.width*.5-.852)-span.c
 let target={x:c.x+uz*offset,z:c.z-ux*offset}
 if(berth&&west&&c.x<26.02){
  const q={x:26.02,z:target.z}
  if(N.straight(c,q))target=q
 }
 // When leaving the bridge, make room beyond the end post. Only
 // start moving sideways into open ground after the elbow clears it.
 const end=span.t===1?1:span.t===0?-1:0
 // Beyond a landing the route can turn across the shoulder. If its
 // swept rear wheel still reaches the tucked berth, keep requestRoom's
 // independently checked refuge on the pavement. The approach still
 // needs the rail to guide the walker around the entrance post.
 if(berth&&end&&booked.bike){
  const cut=booked.distance-2.01
  const leaving=c.reserved.some(s=>s.d>=cut&&end*(s.fx*ux+s.fz*uz)>.86)
  const tucked={x:target.x+shoulderTuck*uz*side,z:target.z-shoulderTuck*ux*side}
  if(gapToLine(tucked,c.reserved,cut)<-.035){
   if(leaving)return
   // At the entry, make room along the same rail before the front
   // wheel turns in. Check the whole reserved bicycle sweep.
   for(const shift of [.43,.78,1.16,1.57]){
    const dx=-end*ux*shift,dz=-end*uz*shift
    const q={x:target.x+dx,z:target.z+dz}
    if(dist(q,p)<d||!N.straight(c,q)||!freeStep(c,q))continue
    if(gapToLine({x:tucked.x+dx,z:tucked.z+dz},c.reserved,cut)<.005)continue
    target=q;break
   }
  }
 }
 if(!berth&&end*into>.8&&!inlet){
  const [x,z]=end>0?b.b:b.a
  const beyond=end*((c.x-x)*ux+(c.z-z)*uz)
  if(beyond>.21){
   const step=end*(1.53-beyond)
   const q={x:target.x+ux*step,z:target.z+uz*step}
   if(N.straight(c,q))target=q
  }
 }
 if(!N.straight(c,target))return
 if(locked&&dist(c,target)<.018&&gap(target,p,way)<.901){
  // At a bridge mouth the player can turn across this shoulder. Move
  // lengthwise along the rail instead of switching through the rider.
  const base=target
  let score=gap(base,p,way)
  for(let k of [-1,1]){
   const q={x:base.x+.53*k*ux,z:base.z+.53*k*uz},value=gap(q,p,way)
   if(value>score+.045&&dist(q,p)>d&&N.straight(c,q)&&((c.x-p.x)*ux+(c.z-p.z)*uz)*k>-.001){target=q;score=value}
  }
 }
 return {target,side,rail:abs(offset)<.019,settled:dist(c,target)<.009,angle:atan2(-uz*side,ux*side),dx:uz*side,dz:-ux*side}
}
// A long ride may cover a whole block in a few frames. Reserve its swept
// lane ahead of the arrival, including the two wheels and the side on which
// the rider lifts the bag. Pedestrians step aside, then resume the same walk.
let booked=null
function neighbourhood(tr,c,r=4.9){
 const out=[]
 for(const q of tr.track){
  if(q.d<tr.distance-2.36||abs(q.x-c.x)>r||abs(q.z-c.z)>r)continue
  out.push(q)
 }
 return out
}
function margin(q,s,loose=false){
 const x=q.x-s.x,z=q.z-s.z,side=(x*s.fz-z*s.fx)*(s.side||1),along=x*s.fx+z*s.fz
 const half=s.half
 const lateral=abs(side)
 const end=max(0,abs(along)-half)
 let d=hypot(end,lateral)-s.skip
 if(s.getOn&&side<0)d=min(d,hypot(max(0,abs(along)-1.15),abs(side+.92))-.93)
 return d
}
function gapToLine(q,list,cut){
 let gap=8
 for(const s of list){
  if(s.d<cut||abs(s.x-q.x)>3.72||abs(s.z-q.z)>3.72)continue
  const d=margin(q,s)
  if(d<gap)gap=d
 }
 return gap
}
// Wait for cars that are too close to brake. Once we step off the kerb,
// drivers yield to the entire pedestrian crossing until our last step.
function crossingBusy(c,next){
 // Test the scheduled leg. Returning from a detour can leave the walker
 // a few millimetres off the stripe, which must not bypass the reservation.
 if(c.id!=='library'||c.crosswalk||abs(next.x-c.path[c.index].x)<8.9)return false
 const left=min(c.x,next.x),right=max(c.x,next.x),z=next.z
 // A person already on the stripes, or waiting at the far kerb, goes first.
 const p=Bay.player
 if(p&&abs(p.z-z)<1.57&&p.x>left-1.44&&p.x<right+1.44)return true
 for(const car of Bay.Traffic?.cars||[]){
  const reach=1.05+.2*car.speed+car.speed*car.speed/5.4
  if(abs(car.z-z)>reach+4.4||car.x<left-reach-4.4||car.x>right+reach+4.4)continue
  for(let d=0;d<=reach+.43;d+=.43){
   const p=car.route.at(car.d+d),span=(car.L+.03)*abs(p.u)+1.2*abs(p.v)+1.5
   if(p.x>left-span&&p.x<right+span&&abs(p.z-z)<(car.L+.03)*abs(p.v)+1.2*abs(p.u)+1.5)return true
  }
 }
 c.crosswalk=Array.from({length:12},(_,j)=>({q:{x:mix(left,right,j/11),z},r:1.73}))
 return false
}
function freeStep(c,q){
 if(Bay.Traffic?.blocked(q,.065,c))return false
 for(const v of visitors){
  if(v===c||abs(q.x-v.x)>1.32||abs(q.z-v.z)>1.32)continue
  if(dist(q,v)<1.18&&dist(q,v)<dist(c,v)-1e-6)return false
 }
 return true
}
function requestRoom(c,tr,p){
 if(Bay.Traffic?.crossingPriority?.(c))return
 const rows=neighbourhood(tr,c)
 if(!rows.length)return
 const old=gapToLine(c,rows,tr.distance-2.08),distance=dist(c,p)
 if(old>.52)return
 let candidate=null,best=-Infinity
 const test=q=>{
  if(!N.straight(c,q)||!freeStep(c,q)||dist(q,p)<min(distance,1.41)-.01||!c.crosswalk&&Bay.Traffic?.kerb?.(q))return
  if(c.crosswalk||distance<2.5){
   // A safe endpoint is useless if the first step cuts through the other person.
   const x=q.x-c.x,z=q.z-c.z,t=clamp(((p.x-c.x)*x+(p.z-c.z)*z)/(x*x+z*z||1))
   if(hypot(c.x+t*x-p.x,c.z+t*z-p.z)<min(distance,1.38)-1e-6)return
   if(c.crosswalk){
    // Stay inside the reserved strip, as in giveWay. A diagonal with
    // clear endpoints can still graze the corner of a turning car.
    if(abs(q.z-c.crosswalk[0].q.z)>1.72)return
    const len2=x*x+z*z
    for(const car of Bay.Traffic?.cars||[]){
     const centre=(car.x-c.x)*x+(car.z-c.z)*z
     const end=(car.L+.03)*(x*car.u+z*car.v),side=1.2*(x*car.v-z*car.u)
     // Project all four corners onto the step, including between frames.
     for(const d of [centre-end-side,centre-end+side,centre+end-side,centre+end+side]){
      if(d>0&&d<len2&&!freeStep(c,{x:c.x+x*d/len2,z:c.z+z*d/len2}))return
     }
    }
   }
  }
  const d=gapToLine(q,rows,tr.distance-2.08)
  if(d<old+.035)return
  const elbow=tr.bike&&c.id==='traveller'&&!span&&c.x>41?.478:.21
  const a=dist(q,c),m=min(elbow,d)*9-a-.07*abs(wrap(facing(c,q)-c.angle))
  if(m>best){best=m;candidate=q}
 }
 const span=N.onBridge(c,.15)
 if(span&&c.role==='walker'){
  const b=span.bridge,x=(b.b[1]-b.a[1])/b.length,z=-(b.b[0]-b.a[0])/b.length
  for(const side of [-1,1]){
   const offset=side*(b.width*.5-.852)-span.c
   test({x:c.x+x*offset,z:c.z+z*offset})
  }
 }
 if(!candidate||best<-.34)for(let k=0;k<20;k++){
  const a=PI*.1*k
  for(const r of [.36,.68,.93,1.27,1.53,1.87,2.28,2.69]){
   const q=along(c,a,r)
   if(!N.valid(q.x,q.z))break
   test(q)
  }
 }
 // At a wall return, even the shortest normal stride may not fit.
 // Check shorter side steps against the same mesh and swept clearance.
 if(!candidate&&old<.043)for(let k=0;k<32;k++){
  const a=PI*k/16
  for(const r of [.057,.118,.187,.292]){
   const q=along(c,a,r)
   if(!N.valid(q.x,q.z))break
   test(q)
  }
 }
 if(candidate){
  if(!c.returnTo)c.returnTo={x:c.x,z:c.z}
  c.escape=candidate;c.hold=.35
 }
 c.reserved=rows
}
function reserve(tr){
 booked=tr
 for(const c of visitors){c.reserved=null;c.checkAt=0}
 if(!tr)return
 const lo=tr.inset,hi=tr.length-tr.outset
 for(const q of tr.track){
  const rolling=!tr.walk&&q.d>=lo-.04&&q.d<=hi+.04
  q.half=rolling?(tr.bike?1.27:.55):0
  q.fx=sin(q.a);q.fz=cos(q.a);q.getOn=tr.bike&&rolling&&(!tr.rolling&&q.d<lo+.06||q.d>hi-.06)
  q.skip=N.onBridge(q,2.36)?.916:rolling?tr.bike?1.19:1.36:1.22
 }
 const p=Bay.Motion.player
 for(const c of visitors)requestRoom(c,tr,p)
}
function earlyYield(c,p,way){
 if(Bay.Traffic?.crossingPriority?.(c)){c.reserved=null;return false}
 const tr=booked
 if(!tr)return false
 if(!c.reserved&&c.checkAt<=S.seconds){
  c.checkAt=S.seconds+.13;requestRoom(c,tr,p)
 }
 if(!c.reserved)return false
 const d=gapToLine(c,c.reserved,tr.distance-2.01)
 if(d>1.34){c.reserved=null;return false}
 if(!c.escape&&d<.043&&c.checkAt<=S.seconds){
  c.checkAt=S.seconds+.13;requestRoom(c,tr,p)
 }
 c.hold=.22;return true
}
function clearTrip(tr,q){
 if(!booked||booked!==tr||tr.elapsed<tr.prep)return true
 const p=Bay.Motion.player
 const left=min(q.x,p.x)-3.5,right=max(q.x,p.x)+3.5,top=min(q.z,p.z)-3.5,bottom=max(q.z,p.z)+3.5
 for(const c of visitors){
  if(c.x<left||c.x>right||c.z<top||c.z>bottom)continue
  const at=c.root.position
  for(let k=tr.idx;k<=q.index+1&&k<tr.track.length;k++){
   const f=tr.track[k]
   if(f.getOn&&c.id==='traveller'&&c.reserved&&dist(f,stops.A07)<.12&&c.x>=24&&abs(c.z-62)<1.08&&dist(c,f)<2.765)return false
   if(margin(at,f)>=-.035)continue
   if(!f.getOn){
    const lane=N.onBridge(c,1.42),path=lane&&N.onBridge(f,3.6)
    if(lane&&path?.bridge===lane.bridge&&abs(lane.c)>.925&&abs(path.c)<.12&&abs(lane.c-path.c)>.897&&dist(at,f)>.91)continue
   }
   if(f.d<tr.distance+.15&&dist(q,at)>dist(p,at)+1e-4&&!f.getOn)continue
   return false
  }
 }
 return true
}
function move(c,dt,p,way){
 if(c.crosswalk&&c.index!==1&&c.index!==4)c.crosswalk=null
 const d=dist(c,p)
 c.talk=max(0,c.talk-dt);c.hold=max(0,c.hold-dt)
 // Include the first post at both ends, even when the torso has
 // cleared the landing. The free elbow is still swinging behind it.
 const near=d<(c.laneSide?10.32:9.75),span=(near||booked&&c.reserved&&c.role==='walker')&&N.onBridge(c,c.role==='walker'?1.26:.44)
 c.tucked=!!span&&d<4.67
 const shoulder=bridgeYield(c,p,way,span,d)
 c.laneSide=shoulder?.side||0
 const yieldingToGuest=!booked&&!way.active&&c.id==='traveller'&&c.x>20&&c.x<41&&d<4.67
 const clearance=c.tucked?.988:c.crosswalk?1.56:1.28
 // Leave an unhurried stride between the book and a stationary visitor.
 if(c.crosswalk&&!way.active&&!booked&&d<1.91&&abs(c.z-p.z)<1.52)c.hold=.19
 const yielding=earlyYield(c,p,way)
 const need=!yieldingToGuest&&!yielding&&near&&(d<clearance||way.active&&!Bay.Traffic?.crossingPriority?.(c)&&gap(c,p,way)<clearance+.114)
 if(shoulder){
  c.hold=.421
  if(!shoulder.settled){
   if(!c.returnTo)c.returnTo={x:c.x,z:c.z}
   c.escape=shoulder.target
  }else c.escape=null
 }else if(need){
  c.hold=.417
  if(!c.escape||gap(c.escape,p,way)<clearance){
   const goal=giveWay(c,p,way)
   if(goal){
    if(!c.returnTo)c.returnTo={x:c.x,z:c.z}
    c.escape=goal
   }
  }
 }
 if(c.escape&&dist(c,c.escape)<.008)c.escape=null
 let goal=c.escape,speed=goal?3.489:0
 const asked=c===props.student&&activeEvent('student',3.889)
 if(!goal&&!c.hold&&!c.talk&&!need&&!asked&&(!O.reduced||c.returnTo||c.crosswalk)){
  if(c.returnTo){
   if(dist(c,c.returnTo)<.009)c.returnTo=null
   else if(dist(c.returnTo,p)>1.63){
    goal=c.returnTo;speed=c.speed
    // A car waiting on a bend has an angled front corner. If the diagonal
    // back to our route clips its buffer, turn onto the stripe first.
    if(c.crosswalk&&abs(goal.z-c.z)>.032&&Bay.Traffic?.blocked(along(c,facing(c,goal),min(.093,dist(c,goal))),.065,c)){
     const stripe={x:c.x,z:goal.z}
     if(N.straight(c,stripe))goal=stripe
    }
   }
  }
  if(!goal&&!c.returnTo&&c.wait>0&&!O.reduced){
   if(c.task!=='buy'||!activeEvent('cook',3.842)||c.parcel)c.wait=max(0,c.wait-dt)
   if(c.task==='buy'&&c.wait<1.457)c.parcel=true
   if(c.task==='shore'&&c.wait<2.136)c.parcel=false
  }else if(!goal&&!c.returnTo&&!c.wait&&(!O.reduced||c.crosswalk)){
   c.task=''
   let next=c.path[(c.index+1)%c.path.length]
   // If the exit of an occupied stripe is blocked, finish at the
   // free edge of that same stripe. Do not move back into traffic.
   if(Bay.Traffic?.crossingPriority?.(c)&&dist(p,next)<1.86){
    const end={...next,z:next.z+(p.z>=next.z?-1.68:1.68)}
    if(N.straight(c,end)&&freeStep(c,end))next=end
   }
   if(dist(c,next)<.009){
    c.index=(c.index+1)%c.path.length
    c.wait=next.pause;c.task=next.task
   }else if(N.straight(c,next)){
    if(!crossingBusy(c,next)){goal=next;speed=Bay.Traffic?.crossingPriority?.(c)?max(c.speed,2.98):c.speed}
   }else{
    // Only needed when another route skirts a changed piece of furniture.
    const route=N.route(c,next)
    if(route?.length){goal=route[0];speed=c.speed}
    else c.index=(c.index+1)%c.path.length
   }
  }
 }
 const sit=c.task==='shore'&&c.wait>.658&&!c.escape&&!c.hold&&!c.returnTo&&abs(wrap(c.angle-PI))<.046&&c.pace<.147
 if(sit||c.sitT){
  c.sitT=clamp((c.sitT||0)+(sit?1:-1)*dt/(sit?.629:.427))
  c.sit=step(.014,.99,c.sitT)
 }
 const tree=asked||c===props.student&&c.task==='point'
 const angle=c.sit>.01?PI:shoulder?shoulder.angle:goal?facing(c,goal):tree?facing(c,c.flower):c.task==='buy'?facing(c,props.cook):c.task==='shore'?PI:c.talk?facing(c,p):c.angle
 c.angle=wrap(c.angle+clamp(wrap(angle-c.angle),-dt*7.81,dt*7.81))
 let distance=0
 if(goal&&speed>0&&c.sit<.011){
  // Swing the shoulder bag away from the posts before the side step.
  const turn=cos(angle-c.angle)
  const stride=shoulder?step(.22,.968,turn):c.escape?1:step(-.49,.69,turn)
  const ds=min(dist(c,goal),speed*dt*stride)
  if(ds>1e-6){
   const q=along(c,shoulder?facing(c,goal):angle,ds),next=dist(q,p)
   // A skater spreads both arms when lifting the deck. Do not swing a
   // book or a sleeve back into that space while the board is stowed.
   const bodyGap=yieldingToGuest?1.51:c.crosswalk&&p.ride>.001?1.598:radius(c)
   if((next>=bodyGap+.016||next>d)&&freeStep(c,q)&&N.straight(c,q)){
    c.x=q.x;c.z=q.z;c.travel+=ds;distance=ds
   }else if(c.escape)c.escape=null
  }
 }
 c.pace=mix(c.pace,clamp(distance/max(dt,1e-5)/2.112)*(shoulder?.32:1),1-exp(-dt*17))
 if(c===props.traveller)c.city=c.x<(map.ports[0].a[0]+map.ports[0].b[0])*.5?0:1
 c.root.position.set(c.x,0,c.z)
 if(shoulder?.rail&&abs(wrap(c.angle-shoulder.angle))<.14){
  c.profile=clamp((c.profile||0)+dt*6.83)
  c.sideX=shoulder.dx;c.sideZ=shoulder.dz
 }else c.profile=max(0,(c.profile||0)-dt*9.04)
 if(c.profile){
  const tuck=shoulderTuck*step(0,1,c.profile)
  c.root.position.x+=c.sideX*tuck;c.root.position.z+=c.sideZ*tuck
 }
 if(c.id==='traveller'&&c.x>24&&c.x<38){
  const offset=c.root.position.z-62
  const taper=step(24.04,24.32,c.x)*(1-step(37.68,37.96,c.x))
  const swing=step(.14,.58,abs(sin(c.angle)))
  c.root.position.z-=(offset<0?-1:1)*max(0,abs(offset)-.681)*swing*taper
 }
 c.root.rotation.y=c.angle
}
function activeEvent(role,duration){
 const e=events.get(role)
 return e&&e.value!=='close'&&S.seconds-e.when<duration
}
function purchaseTime(c){
 return c?.task==='buy'&&!c.escape&&!c.returnTo&&!O.reduced&&!activeEvent('cook',3.842)?3.843-c.wait:-1
}
function handOver(){
 const buyer=props.traveller,cook=props.cook,age=purchaseTime(buyer)
 if(age<2.115||age>2.67||!buyer.root.visible||!cook?.root.visible)return
 // Both people hold the same folded breakfast bag as it crosses the
 // gap between their open palms. Only one wrapper is drawn each frame.
 const from=cook.tools.bag,to=buyer.tools.bag
 const f=step(2.115,2.67,age),object=buyer.parcel?to:from
 const donor=from.getWorldPosition(v()),recipient=to.getWorldPosition(v())
 const pt=donor.lerp(recipient,f)
 pt.y+=.0019*sin(PI*f)
 object.position.copy(object.parent.worldToLocal(pt))
 object.rotation.y=buyer.parcel?-PI*(1-f):PI*f
}
function pedestrian(c,p,dt){
 const g=c.tools
 const look=clamp(wrap(facing(c,p)-c.angle),-.849,.849)*(1-step(1.55,3.67,dist(p,c)))
 const reading=c.task==='read'?step(.04,.58,c.wait):0
 const show=c===props.student&&(activeEvent('student',3.347)||c.task==='point'&&c.wait>6.451)
 c.aim=mix(c.aim,+show,O.reduced?1:1-exp(-dt*6.38))
 const read=reading*(1-c.aim)
 const seat=c.sit||0,bite=c.parcel?seat*pulse(c.wait,3.37,4.362,5.145,6.176):0
 const o={sit:seat,watch:look,look:.105*read-.322*c.aim,hands:[]}
 if(g.book){
  const handY=.925+.191*read,handZ=.258+.073*read
  o.hands[0]=[-.191+.14*read,handY,handZ]
  o.hands[1]=c.aim>.01?[.138,1.563,.489,c.aim,c.aim>.417?'point':'palm',[-.527,-.102,-1.327]]:[.051,handY,handZ,read]
 }
 if(g.basket){o.hands=[[-.096,1.04,.304],[.096,1.04,.304]];o.lean=.068}
 if(g.bag){
  const order=purchaseTime(c)
  const take=pulse(order,1.282,2.074,2.698,3.38)
  o.hands[0]=[-.247-.022*seat,.183+.055*seat,.114-.026*seat,1,'grip',[0,1.132,PI/2],'chest']
  o.hands[1]=[.155-.088*take-.141*bite,mix(.937,.727,seat)+.17*take+.196*bite,
   mix(.271,-.16,seat)+.274*take-.2013*bite,c.parcel?1:step(1.116,1.833,order)]
  o.lean=.178*take+.273*seat*(1-seat)
  o.look+=.121*take+.236*bite
 }
 perform(c,o)
 if(g.book){
  const pitch=.086+.296*read
  place(g.book,c.arms[0].palm,.038*cos(pitch)+.021*sin(pitch),-.262*(1-read),-pitch)
  g.book.position.x+=.051*read
 }
 if(g.basket){
  place(g.basket,c.arms[0].palm.clone().lerp(c.arms[1].palm,.5),.106)
  g.basket.position.z+=.095
 }
 if(g.bag){
  g.bag.visible=c.parcel
  place(g.bag,c.arms[1].palm,.081)
  const open=seat*pulse(c.wait,2.674,3.374,6.773,7.478)
  g.corner.visible=c.parcel&&open>.012
  g.corner.scale.y=open
  g.corner.rotation.x=-.238*open-.762*bite
  // The bottom of the canvas bag comes to rest beside the visitor.
  // Let the straps slacken as the bench takes its weight.
  if(g.drape!==seat){
   const pos=g.tote.geometry.attributes.position,rest=g.woven
   for(let i=0;i<rest.length;i+=3){
    const w=seat*(1-step(.249,.431,rest[i+1]))
    pos.array[i]=rest[i]-.022*w
    pos.array[i+1]=rest[i+1]+.055*w+.0048*seat*step(.416,.477,rest[i+1])
    pos.array[i+2]=rest[i+2]-.026*w
   }
   pos.needsUpdate=true;g.tote.geometry.computeVertexNormals();g.drape=seat
  }
 }
}

function flock(id,dx,dz,count,doves=false){
 const s=stops[id],key=doves?'dove/':'sparrow/'
 for(let j=0;j<count;j++){
  const seed=birds.length*1.711+.62,flightSpace=j*.771
  const home=N.nearest({x:s.x+dx+flightSpace,z:s.z+dz+.38*sin(seed)},1.37)
  if(!home||dist(home,s)<1.04)continue
  const size=doves?U*(.977+.06*cos(seed)):U*(.608+.037*sin(seed))
  const root=group(doves?'灰鸽':'麻雀',town,home.x,0,home.z,seed,size)
  const body=group('振翅',root)
  part(body,key+'body').matrixAutoUpdate=false
  const head=at(part(body,key+'head'),0,.174,.067),feet=part(root,key+'feet')
  const wings=[-1,1].map(k=>at(part(body,key+'wing'+k),k*.042,.121,.031))
  const shade=shadow(root,.325,.483,0,.28)
  birds.push({city:s.city,id,root,home,body,wings,feet,head,shade,at:home,seed,flight:null,doves})
 }
}
function installBirds(){
 flock('A04',1.714,1.529,2);flock('A05',-2.66,-1.466,1)
 flock('H01',-3.87,3.784,2);flock('H11',-5.128,-1.727,2)
 flock('H05',4.416,1.124,2)
 flock('B02',-1.694,2.717,1,true);flock('B07',-2.023,-1.674,3,true)
 flock('B03',2.606,2.851,2,true)
 flock('X04',-1.53,2.495,2);flock('X02',4.213,3.791,2)
}
function flight(b,p,bench){
 const start=b.at,away=facing(p,start)
 let end=null,score=-Infinity
 for(let j=0;j<18;j++){
  const a=away+.731*sin(b.seed)+j*2.398
  const l=bench?6.67+.78*cos(j):3.094+.854*cos(j)
  const q=along(start,a,l)
  if(!N.straight(start,q)||N.coastZone(q,.16)||dist(q,p)<2.051||dist(b.home,q)>7.65)continue
  if(birds.some(other=>other!==b&&dist(q,other.flight?.end||other.at)<.47))continue
  const value=min(4.1,dist(q,p))-.471*dist(q,b.home)+.781*cos(a-away)
  if(value>score){score=value;end=q}
 }
 if(!end)return
 const from=wrap(b.root.rotation.y),to=facing(start,end)
 b.flight={start,end,age:0,duration:(bench?1.875:.86)+.073*sin(b.seed),from,to,high:bench?5.33:2.08+.31*cos(b.seed)}
}
// The town's sun depth texture is cached. Draw the moving silhouettes against
// it, never bake a departing wing into the next several seconds of street.
// Each species shares one indexed mesh. Only five joint matrices change.
const birdShapes=new Map(),birdRims=[],birdSea=-.837,birdProbe=v()
const birdViewport=new T.Vector4(),birdInverse=new T.Matrix4()
function birdPlane(camera,viewport,height,out){
 // All overlapping parts must write exactly the same depth per pixel. Using
 // triangle-interpolated Z would paint a folded wing two or three times.
 const e=birdInverse.multiplyMatrices(camera.matrixWorld,camera.projectionMatrixInverse).elements
 const x=-e[1]/(e[9]*viewport.z),y=-e[5]/(e[9]*viewport.w)
 return out.set(x,y,.5+.5*(height-e[13]+e[1]+e[5])/e[9]-x*viewport.x-y*viewport.y)
}
for(const [,loops] of map.land)for(const loop of loops)for(let j=0;j<loop.length;j++){
 const a=loop[j],b=loop[(j+1)%loop.length]
 const [x,z]=a[1]<b[1]?a:b,[X,Z]=a[1]<b[1]?b:a
 birdRims.push({x,z,X,Z,k:Z===z?0:(X-x)/(Z-z)})
}
function birdShape(b,meshes){
 if(birdShapes.has(b.doves))return birdShapes.get(b.doves)
 const xyz=[],indices=[],bone=[],g=new T.BufferGeometry()
 for(let j=0;j<meshes.length;j++){
  const geom=meshes[j].geometry,n=bone.length
  for(const i of geom.index.array)indices.push(n+i)
  const a=geom.attributes.position
  for(let i=0;i<a.count;i++){xyz.push(a.getX(i),a.getY(i),a.getZ(i));bone.push(j)}
 }
 g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
 g.setAttribute('pinion',new T.Uint8BufferAttribute(bone,1))
 g.setIndex(indices)
 birdShapes.set(b.doves,g);return g
}
function birdProjection(b){
 const meshes=[b.body.children[0],b.head,...b.wings,b.feet],g=birdShape(b,meshes)
 const u={joints:{value:meshes.map(m=>m.matrixWorld)},tucked:{value:0},
  slope:{value:new T.Vector2()},density:{value:0},shore:{value:0},
  rims:{value:new Float32Array(64*4)},deck:{value:new T.Vector4()},
  sunlight:{value:new T.Matrix4()},depths:{value:null},texel:{value:new T.Vector2()}}
 const climate=Bay.Climate?.uniforms
 if(climate){u.ycLayer=climate.ycLayer;u.ycClouds=climate.ycClouds}
 const filter=Bay.Climate?.cloudLight||'float ycTransmission(vec3 p){return 1.;}\n'
 function receiver(y,label){
  const mat=new T.ShaderMaterial({
   uniforms:{...u,level:{value:y},plane:{value:v()}},transparent:true,side:T.DoubleSide,
   extensions:{fragDepth:true},
   depthWrite:true,depthFunc:T.LessDepth,forceSinglePass:true,
   vertexShader:`
    attribute float pinion;
    uniform mat4 joints[5],sunlight;
    uniform float level,tucked;
    uniform vec2 slope;
    varying vec2 shoreAt;
    varying vec3 shadeAt;
    void main(){
     vec3 world=(joints[int(pinion)]*vec4(position,1.)).xyz;
     shoreAt=world.xz-(world.y-level)*slope;
     vec3 p=vec3(shoreAt.x,level,shoreAt.y);
     shadeAt=(sunlight*vec4(p+vec3(0.,.026,0.),1.)).xyz;
     gl_Position=projectionMatrix*viewMatrix*vec4(p+vec3(0.,.006,0.),1.);
     if(pinion>3.5&&tucked>.5)gl_Position=vec4(2.,2.,2.,1.);
    }`,
   fragmentShader:filter+`
    #include <packing>
    uniform vec4 rims[64],deck;
    uniform vec2 slope,texel;
    uniform float shore,level,density;
    uniform vec3 plane;
    uniform sampler2D depths;
    varying vec2 shoreAt;
    varying vec3 shadeAt;
    bool dry(vec2 p){
     if(all(greaterThanEqual(p,deck.xy))&&all(lessThanEqual(p,deck.zw)))return true;
     bool land=false;
     for(int j=0;j<64;j++){
      if(float(j)>=shore)break;
      vec4 e=rims[j];
      if(p.y>=e.y&&p.y<e.w&&p.x<e.x+(p.y-e.y)*e.z)land=!land;
     }
     return land;
    }
    float lit(vec2 delta){
     float d=unpackRGBAToDepth(texture2D(depths,shadeAt.xy+texel*delta));
     return step(shadeAt.z-.00012,d);
    }
    void main(){
     if(shore>=0.){
      // A ray intercepted by the bank at street height never reaches water.
      if(level>=0.){if(!dry(shoreAt))discard;}
      else if(dry(shoreAt)||dry(shoreAt-level*slope))discard;
     }
     float amount=density*(level<0.?.64:1.)*ycTransmission(vec3(shoreAt.x,level,shoreAt.y));
     if(texel.x>0.&&all(greaterThan(shadeAt,vec3(.001)))&&all(lessThan(shadeAt,vec3(.999)))){
      float clear=(lit(vec2(-.5,-.5))+lit(vec2(.5,-.5))+lit(vec2(-.5,.5))+lit(vec2(.5,.5)))*.25;
      amount*=clear;
     }
     if(amount<.004)discard;
     #if __VERSION__ >= 300
      gl_FragDepth=dot(plane,vec3(gl_FragCoord.xy,1.));
     #elif defined(GL_EXT_frag_depth)
      gl_FragDepthEXT=dot(plane,vec3(gl_FragCoord.xy,1.));
     #endif
     gl_FragColor=vec4(.012,.017,.024,amount);
     #include <colorspace_fragment>
    }`
  })
  const o=new T.Mesh(g,mat)
  o.visible=false;o.name=label;o.renderOrder=10;o.frustumCulled=false
  // The light's shadow map may have been reallocated on this very frame.
  o.onBeforeRender=(renderer,scene,camera)=>{
   birdPlane(camera,renderer.getCurrentViewport(birdViewport),y+.006,mat.uniforms.plane.value)
   const light=Bay.View.sun,depth=light?.shadow,texture=light?.castShadow&&depth?.map?.texture
   if(texture){
    u.sunlight.value.copy(depth.matrix)
    u.texel.value.set(1/depth.mapSize.x,1/depth.mapSize.y)
    u.depths.value=texture
   }else{u.texel.value.set(0,0);u.depths.value=null}
  }
  b.shade.add(o);return o
 }
 return {u,ground:receiver(0,'飞羽 · 街面'),water:receiver(birdSea,'飞羽 · 水面')}
}
// Only the horizontal crossing segments within this small shadow footprint
// enter the shader. A footprint clear of every bank needs no clipping at all.
function birdReceivers(r,x,z,sx,sz,k){
 const u=r.u,dx=k*(.29+.242*abs(sx)),dz=k*(.29+.242*abs(sz))
 const left=x-dx+min(0,birdSea*sx),right=x+dx+max(0,birdSea*sx)
 const bottom=z-dz+min(0,birdSea*sz),top=z+dz+max(0,birdSea*sz)
 const values=u.rims.value
 let n=0,land=false,edge=false
 for(const e of birdRims){
  if(e.Z<bottom||e.z>top||max(e.x,e.X)<left)continue
  if(min(e.x,e.X)<right)edge=true
  if(e.z===e.Z)continue
  if(e.z<=z&&e.Z>z&&x<e.x+(z-e.z)*e.k)land=!land
  if(n>=values.length){r.ground.visible=r.water.visible=false;return}
  values[n++]=e.x;values[n++]=e.z;values[n++]=e.k;values[n++]=e.Z
 }
 const bounds=u.deck.value.set(1,1,-1,-1)
 for(const d of Bay.Terrain?.deckData||map.ports){
  const a=d.a,b=d.b,w=d.width*.5
  const x0=min(a[0],b[0])-(a[0]===b[0]?w:0),x1=max(a[0],b[0])+(a[0]===b[0]?w:0)
  const z0=min(a[1],b[1])-(a[1]===b[1]?w:0),z1=max(a[1],b[1])+(a[1]===b[1]?w:0)
  if(left>x1||right<x0||bottom>z1||top<z0)continue
  bounds.set(x0,z0,x1,z1);edge=true;break
 }
 u.shore.value=edge?n/4:-1
 r.ground.visible=land||edge;r.water.visible=!land||edge
}
function birdLight(b){
 const {shade,root}=b,{x,y,z}=root.position,view=Bay.View
 let r=b.projection
 const height=max(0,y),k=root.scale.x,pad=shade.children[0]
 // Keep the original contact group as the owner. PausePoints may take over,
 // land, startle or restore a bird before the next ordinary flock update.
 shade.visible=true;shade.position.set(0,-height/k,0);shade.scale.setScalar(1)
 if(r)r.ground.visible=r.water.visible=false
 pad.visible=height<.26*k
 if(height>.001&&!b.contactInk)b.contactInk=pad.material=pad.material.clone()
 if(b.contactInk)b.contactInk.opacity=.28*(1-step(.006,.26,height/k))
 if(height<=.001||S.opening||(view.overview||0)>.22)return
 const pixels=(view.width||1344)/max(1,view.w||45)
 const distance=step(2.75,8.8,k*pixels)
 const sky=Bay.Climate,night=sky?.night??0,rain=sky?.rain??0
 const strength=distance*(sky?.sunVisibility??((1-night)*(1-rain)))*step(.001,.16,height/k)
 if(strength<.014)return
 const light=view.sun,sun=sky?.sunOffset
 const dy=max(1,sun?sun.y-1:(light?light.position.y-light.target.position.y:50))
 const sx=(sun?.x??(light?light.position.x-light.target.position.x:-34))/dy
 const sz=(sun?.z??(light?light.position.z-light.target.position.z:27))/dy
 const cx=x-sx*(height+.12*k),cz=z-sz*(height+.12*k)
 if(view.camera){
  birdProbe.set(cx,0,cz).project(view.camera)
  if(abs(birdProbe.x)>1+7/view.w||abs(birdProbe.y)>1+7/view.h)return
 }
 if(!r)r=b.projection=birdProjection(b)
 r.u.tucked.value=+!b.feet.visible
 r.u.slope.value.set(sx,sz)
 r.u.density.value=strength*mix(.379,.194,step(.2,6,height))
 birdReceivers(r,cx,cz,sx,sz,k)
}
function animateBird(b,p,dt){
 const {root,id,head,body,feet,wings,seed}=b
 if(!visible(p,b.city,root))return
 if(Bay.PausePoints?.bird(b,p,dt)){birdLight(b);return}
 const q=t+seed,bench=id==='B07'&&ready('B07')
 const startled=dist(p,b.at)<(b.doves?2.712:2.416)
 if(!bench)b.woken=false
 if(!b.flight&&!O.reduced&&(startled||bench&&!b.woken)){
  flight(b,p,bench)
  if(bench)b.woken=true
 }
 let fly=0
 const f=b.flight
 if(f){
  f.age+=dt
  const a=O.reduced?1:clamp(f.age/f.duration)
  fly=sin(a*PI)
  const h=mix(step(0,1,a),a,.46)
  root.position.set(mix(f.start.x,f.end.x,h),fly*f.high,mix(f.start.z,f.end.z,h))
  root.rotation.y=f.from+step(0,.188,a)*wrap(f.to-f.from)
  if(a>=1){b.at=f.end;b.flight=null}
 }else{
  const bias=facing(b.at,p)
  const turn=sin(q*.63)*.214+.43*sin(q*1.341)+seed
  root.rotation.y+=wrap((startled?bias:turn)-root.rotation.y)*min(1,dt*3.667)
 }
 const flap=step(.003,.374,fly),peck=pulse(q%3.645,1.202,1.484,1.568,1.74)*(1-flap)
 body.rotation.x=-.117*flap+.337*peck
 head.rotation.set(.431*peck,.383*sin(q*4.38),.13*cos(q*2.851),'YXZ')
 head.position.y=.174-.016*peck+.005*sin(q*3.611)
 feet.visible=flap<.514
 for(let j=0;j<2;j++){
  const k=j?1:-1
  wings[j].rotation.set(-.23*flap,-k*1.264*flap,k*flap*(.231+.877*sin(q*(b.doves?29.118:43.1))),'ZXY')
 }
 birdLight(b)
}

// At map scale display one skinned batch. The original rigs keep all motion,
// interaction and collision state. Their joint matrices feed this drawing
// directly; the close-up models and their materials never change shape.
let distantPeople
function crowdPart(mesh,cache){
 const g=mesh.geometry
 if(cache.has(g))return cache.get(g)
 const {position:p,color:c}=g.attributes
 // Collapse subpixel detail onto existing vertices. Use a finer grid for
 // faces, hands, books and shoes. Preserve the two stance points at toe/heel.
 const shoe=mesh.name==='folk/shoe'
 const grid=shoe?25:/face|book|palm|grip|cradle|pinch|wrist/.test(mesh.name)?22:16
 const pick=[],cost=[],cells=new Map(),keys=new Uint16Array(p.count)
 for(let i=0;i<p.count;i++){
  const x=p.getX(i)*grid,y=p.getY(i)*grid,z=p.getZ(i)*grid
  const a=Math.round(x),b=Math.round(y),d=Math.round(z)
  const anchor=shoe&&y===0&&(z<-.068*grid||z>.158*grid)
  const key=(a*128+b)*128+d
  let k=cells.get(key)
  if(k===undefined){k=pick.length;cells.set(key,k);pick.push(i);cost.push(Infinity)}
  const err=anchor?-1:(x-a)**2+(y-b)**2+(z-d)**2
  if(err<cost[k]){pick[k]=i;cost[k]=err}
  keys[i]=k
 }
 const src=g.index.array,index=[],done=new Set(),count=pick.length
 for(let i=0;i<src.length;i+=3){
  const a=keys[src[i]],b=keys[src[i+1]],d=keys[src[i+2]]
  if(a===b||a===d||b===d)continue
  const lo=min(a,b,d),hi=max(a,b,d)
  const key=(lo*count+a+b+d-lo-hi)*count+hi
  if(done.has(key))continue
  done.add(key);index.push(a,b,d)
 }
 const part={pick,index}
 cache.set(g,part);return part
}
function* makeDistantPeople(){
 const cache=new WeakMap(),jobs=[],bones=[],shadows=[],entries=[]
 const xyz=[],normals=[],colors=[],indices=[],joints=[],weights=[]
 const hidden=new T.Matrix4().makeScale(0,0,0)
 for(const person of locals){
  person.root.traverse(o=>{
   if(!o.isMesh)return
   if(o.parent.name==='落地影'){
    shadows.push({person,o});entries.push({o});return
   }
   // Folding fabric and the animated shop props retain their true vertices.
   const g=o.geometry
   if(!g.index||o.material!==Bay.Cast.cloth||g.attributes.position.usage===T.DynamicDrawUsage)return
   entries.push({o})
   if(o.name==='folk/blink'||o.name==='paper/drop')return
   const {position:p,normal:n,color:c}=g.attributes
   const {pick,index}=crowdPart(o,cache)
   if(!index.length)return
   const mirrored=o.scale.x<0,start=xyz.length/3,id=bones.length,bone=new T.Bone()
   for(const i of pick){
    xyz.push(p.getX(i),p.getY(i),p.getZ(i))
    normals.push(n.getX(i),n.getY(i),n.getZ(i))
    colors.push(c.getX(i),c.getY(i),c.getZ(i))
    joints.push(id,0,0,0);weights.push(1,0,0,0)
   }
   for(let i=0;i<index.length;i+=3){
    // The near meshes use a negative X scale for one side of the body.
    // Correct the winding once, as the batch has one common object transform.
    indices.push(start+index[i],start+index[i+(mirrored?2:1)],start+index[i+(mirrored?1:2)])
   }
   bones.push(bone);jobs.push({person,o,bone})
  })
  yield
 }
 const geometry=new T.BufferGeometry()
 geometry.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
 geometry.setAttribute('normal',new T.Float32BufferAttribute(normals,3))
 geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
 yield
 geometry.setAttribute('skinIndex',new T.Uint16BufferAttribute(joints,4))
 geometry.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4))
 geometry.setIndex(indices)
 const batch=new T.SkinnedMesh(geometry,Bay.Cast.cloth)
 const skeleton=new T.Skeleton(bones,bones.map(()=>new T.Matrix4()))
 batch.bind(skeleton,new T.Matrix4())
 batch.name='远景 · 街坊';batch.frustumCulled=false;batch.receiveShadow=true
 batch.boundingSphere=new T.Sphere(v(110,2,15),180)
 const pad=shadows[0].o,contact=new T.InstancedMesh(pad.geometry,pad.material,shadows.length)
 contact.frustumCulled=false;contact.name='远景 · 脚下'
 contact.instanceMatrix.setUsage(T.DynamicDrawUsage)
 batch.visible=contact.visible=false
 town.add(batch,contact)
 return {batch,contact,entries,shadows,jobs,hidden,active:false}
}
// Build a person at a time while the paper sequence is playing. A lens
// change can finish this same job without losing any live joint matrices.
let crowdJob
function prepareCrowd(){
 if(distantPeople||!town)return true
 crowdJob??=makeDistantPeople()
 const next=crowdJob.next()
 if(!next.done)return false
 distantPeople=next.value;crowdJob=null
 prepareBird()
 return true
}
function prepareBird(){
 // All sparrows share the program. Keep both receivers hidden until
 // the first bird actually crosses the street or the water.
 const first=birds[0]
 if(!first)return
 if(!first.projection)first.projection=birdProjection(first)
 return first.projection.ground
}
function peopleScale(){
 const view=Bay.View
 const height=(view.width||0)/max(.1,view.w||45)*3.44*sqrt(max(0,1-(view.eye?.y||.559)**2))
 const manual=(view.zoom||1)<.87||(view.overview||0)>.01
 const far=!S.opening&&manual&&height>0&&height<(distantPeople?.active?24:21)
 if(!distantPeople&&!far)return
 while(!prepareCrowd()){}
 const crowd=distantPeople
 const {batch,contact,entries,jobs,shadows,hidden}=crowd
 if(far!==crowd.active){
  // Per-mesh camera layers leave root.visible untouched. It is also the
  // collision and dialogue gate for walkers, stalls and the mechanic.
  for(const item of entries){
   if(far){item.layers=item.o.layers.mask;item.o.layers.mask=0}
   else item.o.layers.mask=item.layers
  }
  crowd.active=batch.visible=contact.visible=far
 }
 if(!far)return
 // The normal scene traversal fills these exact world matrices before
 // Three updates the skeleton. No second IK pass or pose interpolation.
 for(const {person,o,bone} of jobs)bone.matrixWorld=person.root.visible&&o.visible&&o.parent.visible?o.matrixWorld:hidden
 let count=0
 for(const {person,o} of shadows)if(person.root.visible&&o.visible){
  o.updateWorldMatrix(true,false)
  contact.setMatrixAt(count++,o.matrixWorld)
 }
 contact.count=count
 contact.instanceMatrix.needsUpdate=true
}
function init(parent){
 town=parent
 dog=makePet('H01',true)
 cat=makePet('B02',false)
 installStalls();installVisitors();installBirds()
 for(const c of agents.values())if(c.still)c.mouth=N.nearest(c,3.84)
}
function update(dt,p){
 if(!p||!town)return
 if(!O.reduced)t+=dt
 if(events.has('paper')&&dist(p,stops.X06)>=4.57){
  events.delete('paper')
  if(dist(p,stops.X06)>12&&props.paper)props.paper.tools.open=0
 }
 const way=intent(p)
 for(const c of visitors){
  if(booked||c.crosswalk||!O.reduced||dist(c,p)<(way.active?10.34:4.43)){
   const n=max(1,Math.ceil(dt*27))
   for(let j=0;j<n;j++)move(c,dt/n,p,way)
  }
 }
 for(const c of locals){
  let shown=visible(p,c.city,c.root,3.6)
  if(c.tools.rig)c.tools.rig.visible=shown
  if(!shown)continue
  if(c.still){c.talk=max(0,c.talk-dt);stall(c,p,dt)}
  else pedestrian(c,p,dt)
 }
 handOver()
 props.shore.visible=Bay.View.arrived.has(1)
 animatePet(dog,dt,p);animatePet(cat,dt,p)
 for(const b of birds)animateBird(b,p,dt)
 peopleScale()
}
Bay.Life={init,update,prepareCrowd,prepareBird,reserve,clearTrip,blocked,welcomeSpace,nearest,pose,afterPose,release,start,ready,hint,anchor,react,
 landmarks,locals,visitors,birds,seats,get crowdActive(){return !!distantPeople?.active}}
})()
