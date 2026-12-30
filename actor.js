/* Orange · live two-bone solve for a Blender-built, metre-scale figure. */
(()=>{
'use strict'
if(!window.ModelKit||!Bay.Cast)return
const {T,V,make}=ModelKit,{part}=Bay.Cast
const {sin,cos,PI,hypot,max,min,sqrt,abs,exp,atan2}=Math
const mix=(a,b,t)=>a+(b-a)*t,clamp=(t,a=0,b=1)=>max(a,min(b,t)),step=Bay.smooth
const down=V(0,-1,0),up=V(0,1,0),Q=()=>new T.Quaternion()
const goal=V(),pole=V(),mid=V(),axis=V()
function joint(a,b,target,l,r,forward){
 const line=axis.copy(b).sub(a);let d=max(.001,line.length());line.divideScalar(d)
 const t=clamp((l*l-r*r+d*d)/(2*d),0,l)
 pole.copy(forward).addScaledVector(line,-forward.dot(line)).normalize()
 return target.copy(a).addScaledVector(line,t).addScaledVector(pole,sqrt(max(0,l*l-t*t)))
}
function bind(ob,start,end,length){
 ob.position.copy(start);axis.copy(end).sub(start);ob.scale.y=axis.length()/length
 ob.quaternion.setFromUnitVectors(down,axis.normalize())
}
// Defer Float32 rounding until after saddle clearance and the seam.
function contact(x,d,dz,later,sw,k){
 let r
 if(d<=.582){
  r=.072
  if(d<.535&&abs(dz)<.273)r=max(r,.094*step(.535,.458,d)*step(.273,.195,abs(dz)))
 }else{
  const cap=step(.978,.938,d)
  r=max(.036*cap*step(.95,.85,d),.072*step(.69,.582,d))
  if(d>.778&&dz<.119)r=max(r,.081*step(.119,-.046,dz)*cap*step(.778,.862,d))
  if(d<.922&&dz<.091)r=max(r,.057*step(.922,.856,d)*step(.091,-.03,dz))
 }
 if(later<r+.015){
  const amount=max(r-later,0)+.00325*max(0,1-abs(r-later)/.015)**2
  return x+k*amount*sw
 }
 return x
}
function trouser(k,mesh){
 const geo=mesh.geometry,coords=geo.attributes.position,normals=geo.attributes.normal
 const A=coords.array.slice(),B=normals.array.slice()
 // Seams may duplicate a vertex. Share work only for six identical Float32
 // bit patterns, including signed zero. The mesh retains every original index.
 const aa=new Uint32Array(A.buffer),bb=new Uint32Array(B.buffer)
 const seen=new Uint32Array(2**Math.ceil(Math.log2(2*coords.count))),mask=seen.length-1
 const repeat=[],shin=[],kneeBlend=[],thigh=[]
 for(let i=0;i<coords.count;i++){
  const j=i*3
  const key=Math.imul(aa[j],33)^Math.imul(aa[j+1],257)^aa[j+2]^bb[j]
  let h=(key^(key>>>16))&mask
  let p
  while(seen[h]){
   p=seen[h]-1
   if(aa[j]===aa[p]&&aa[j+1]===aa[p+1]&&aa[j+2]===aa[p+2]&&
      bb[j]===bb[p]&&bb[j+1]===bb[p+1]&&bb[j+2]===bb[p+2])break
   h=(h+1)&mask
  }
  if(seen[h]){repeat.push(j,p);continue}
  seen[h]=j+1
  // The original knee weight is rounded to Float32 before blending.
  const w=Math.fround(step(.413,.578,A[j+1]))
  if(w===0)shin.push(j)
  else if(w===1)thigh.push(j)
  else kneeBlend.push(j)
 }
 // The three ranges use disjoint sets of weights. Store each vertex's
 // coefficients together, in traversal order, with no per-frame allocation.
 const copied=Uint32Array.from(repeat),order=Uint32Array.from(shin.concat(kneeBlend,thigh))
 const lo=shin.length,hi=lo+kneeBlend.length,weights=new Float64Array(3*order.length)
 for(let q=0;q<order.length;q++){
  const y=A[order[q]+1],t=q*3
  if(q<lo){
   weights[t]=step(.389,.102,y)*.74
   weights[t+1]=step(.4,.106,y)
  }else if(q<hi){
   const w=Math.fround(step(.413,.578,y))
   weights[t]=1-w
   weights[t+1]=.32*w*(1-w)
  }else{
   weights[t]=step(.69,.88,y)
   weights[t+1]=step(.721,.879,y)
   weights[t+2]=step(.649,.715,y)
  }
 }
 const top=Q(),bottom=Q(),upper=V(),lower=V()
 const U=new T.Matrix3(),L=new T.Matrix3(),rotation=new T.Matrix4()
 const lastH=V(),lastK=V(),lastA=V()
 let lastTwist,lastWeight,lastX,lastZ,lastBank
 function skin(hip,knee,ankle,twist,saddle){
  // Reuse only exactly equal local poses, never approximate a moving leg.
  const sw=saddle?.weight||0
  if(lastTwist===twist&&lastWeight===sw&&(!sw||lastX===saddle.x&&lastZ===saddle.z&&lastBank===saddle.bank)&&
     lastH.equals(hip)&&lastK.equals(knee)&&lastA.equals(ankle))return
  lastTwist=twist;lastWeight=sw;lastH.copy(hip);lastK.copy(knee);lastA.copy(ankle)
  if(sw){lastX=saddle.x;lastZ=saddle.z;lastBank=saddle.bank}
  deform(hip,knee,ankle,twist)
  if(sw)seat(sw,lastX,lastZ,lastBank)
  finish(hip.x-k*(.085+.018*sw))
 }
 // The two-bone solve is shared by walking and riding. Saddle constraints
 // run only while seated. Preserve doubles through the seam and final cast.
 const cloth=new Float64Array(order.length*3)
 function seat(sw,sx,sz,bank){
  for(let t=0;t<cloth.length;t+=3){
   const py=cloth[t+1]
   if(py<.978){
    const px=cloth[t],later=k*(px-sx+bank*py)
    if(later<.109)cloth[t]=contact(px,py,cloth[t+2]-sz,later,sw,k)
   }
  }
 }
 function finish(centre){
  const pos=coords.array,nor=normals.array
  for(let q=0;q<order.length;q++){
   const j=order[q],t=q*3
   let px=cloth[t]
   if(q>=hi&&A[j+1]>.649){
    const gap=k*(px-centre)
    if(gap<.0024)px+=k*weights[t+2]*(.00019+.5*(gap-.00019+sqrt((gap-.00019)**2+.00000023))-gap)
   }
   pos[j]=px;pos[j+1]=cloth[t+1];pos[j+2]=cloth[t+2]
  }
  for(let i=0;i<copied.length;i+=2){
   const j=copied[i],t=copied[i+1]
   pos[j]=pos[t];pos[j+1]=pos[t+1];pos[j+2]=pos[t+2]
   nor[j]=nor[t];nor[j+1]=nor[t+1];nor[j+2]=nor[t+2]
  }
  coords.needsUpdate=normals.needsUpdate=true
 }
 function deform(hip,knee,ankle,twist){
  top.setFromUnitVectors(down,axis.copy(knee).sub(hip).normalize())
  bottom.setFromUnitVectors(down,axis.copy(ankle).sub(knee).normalize())
  // Both rest positions and normals use the same two rotations. A weighted
  // matrix is equivalent to interpolating their rotated vectors.
  const up=U.setFromMatrix4(rotation.makeRotationFromQuaternion(top)).elements
  const low=L.setFromMatrix4(rotation.makeRotationFromQuaternion(bottom)).elements
  upper.copy(hip).sub(knee).add(axis.set(0,-.412,0).applyQuaternion(top))
  lower.copy(ankle).sub(knee).add(axis.set(0,.41,0).applyQuaternion(bottom))
  const lean=sin(twist*.5),flat=cos(twist*.5),twisted=abs(twist)>.003
  const flex=1-abs(top.dot(bottom))
  const nor=normals.array
  lowerLeg(low,knee,ankle,twisted,lean,flat,nor)
  bendJoint(up,low,knee,flex,nor)
  upperLeg(up,knee,hip,nor)
 }
 function lowerLeg(low,knee,ankle,twisted,lean,flat,nor){
  // Each range applies only the constraints active at its rest heights.
  // Keep positions in double precision through contact and seam adjustment.
  // Shin
  for(let q=0;q<lo;q++){
   const j=order[q],t=q*3
   const x=A[j],y=A[j+1],z=A[j+2]
   let ax=x,az=z
   if(y<.389&&twisted){
    const l=weights[t]
    ax=x+(x*(flat-1)+z*lean)*l;az=z+(z*(flat-1)-x*lean)*l
   }
   const ay=y-.49
   let px=(low[0]*ax+low[3]*ay+low[6]*az)+knee.x
   let py=(low[1]*ax+low[4]*ay+low[7]*az)+knee.y
   let pz=(low[2]*ax+low[5]*ay+low[8]*az)+knee.z
   if(y<.4){
    const r=weights[t+1]
    px+=lower.x*r;py+=lower.y*r;pz+=lower.z*r
    if(y<.143)py=max(ankle.y-.011,py)
   }
   cloth[t]=px;cloth[t+1]=py;cloth[t+2]=pz
   const nx=B[j],ny=B[j+1],nz=B[j+2]
   const dx=low[0]*nx+low[3]*ny+low[6]*nz
   const dy=low[1]*nx+low[4]*ny+low[7]*nz
   const dz=low[2]*nx+low[5]*ny+low[8]*nz
   const r=1/(sqrt(dx*dx+dy*dy+dz*dz)||1)
   nor[j]=dx*r;nor[j+1]=dy*r;nor[j+2]=dz*r
  }
 }
 function bendJoint(up,low,knee,flex,nor){
  // Knee blend
  for(let q=lo;q<hi;q++){
   const j=order[q],t=q*3
   const x=A[j],y=A[j+1],z=A[j+2],h=weights[t]
   const m0=up[0]+(low[0]-up[0])*h,m1=up[1]+(low[1]-up[1])*h,m2=up[2]+(low[2]-up[2])*h
   const m3=up[3]+(low[3]-up[3])*h,m4=up[4]+(low[4]-up[4])*h,m5=up[5]+(low[5]-up[5])*h
   const m6=up[6]+(low[6]-up[6])*h,m7=up[7]+(low[7]-up[7])*h,m8=up[8]+(low[8]-up[8])*h
   const ay=y-.49,factor=1+weights[t+1]*flex
   let px=(m0*x+m3*ay+m6*z)*factor+knee.x
   const py=(m1*x+m4*ay+m7*z)*factor+knee.y
   const pz=(m2*x+m5*ay+m8*z)*factor+knee.z
   cloth[t]=px;cloth[t+1]=py;cloth[t+2]=pz
   const nx=B[j],ny=B[j+1],nz=B[j+2]
   const dx=m0*nx+m3*ny+m6*nz
   const dy=m1*nx+m4*ny+m7*nz
   const dz=m2*nx+m5*ny+m8*nz
   const r=1/(sqrt(dx*dx+dy*dy+dz*dz)||1)
   nor[j]=dx*r;nor[j+1]=dy*r;nor[j+2]=dz*r
  }
 }
 function upperLeg(up,knee,hip,nor){
  // Thigh
  for(let q=hi;q<order.length;q++){
   const j=order[q],t=q*3
   const x=A[j],y=A[j+1],z=A[j+2],pinned=weights[t+1]
   const ay=y-.49
   let px=(up[0]*x+up[3]*ay+up[6]*z)+knee.x
   let py=(up[1]*x+up[4]*ay+up[7]*z)+knee.y
   let pz=(up[2]*x+up[5]*ay+up[8]*z)+knee.z
   if(y>.69){
    const r=weights[t]
    px+=upper.x*r;py+=upper.y*r;pz+=upper.z*r
   }
   if(pinned>0){
    px+=(x+hip.x-px)*pinned;py+=(y-.902+hip.y-py)*pinned;pz+=(z+hip.z-pz)*pinned
   }
   cloth[t]=px;cloth[t+1]=py;cloth[t+2]=pz
   const nx=B[j],ny=B[j+1],nz=B[j+2]
   let dx=up[0]*nx+up[3]*ny+up[6]*nz
   let dy=up[1]*nx+up[4]*ny+up[7]*nz
   let dz=up[2]*nx+up[5]*ny+up[8]*nz
   let r=1/(sqrt(dx*dx+dy*dy+dz*dz)||1)
   if(pinned>0){
    dx*=r;dy*=r;dz*=r
    dx+=(nx-dx)*pinned;dy+=(ny-dy)*pinned;dz+=(nz-dz)*pinned
    r=1/(sqrt(dx*dx+dy*dy+dz*dz)||1)
   }
   nor[j]=dx*r;nor[j+1]=dy*r;nor[j+2]=dz*r
  }
 }
 return skin
}
const lensMat=new T.MeshPhongMaterial({color:0xc7dce5,transparent:true,opacity:.13,depthWrite:false,shininess:94,specular:0xfff4ce,side:T.DoubleSide})
function create({scale=1,headSize=.708}={}){
 const root=new T.Group(),hips=new T.Group(),chest=new T.Group(),head=new T.Group()
 root.name='橘粉';root.scale.setScalar(scale);root.add(hips);hips.add(chest);chest.add(head)
 const face=part('head',false,ModelKit.materials.mass),eyes=part('blink',false,ModelKit.materials.mass),shirt=part('shirt',true),bag=part('bag'),strap=part('strap',true)
 chest.add(shirt,bag,strap);hips.add(part('waist'));head.add(face,eyes,part('lenses',false,lensMat),part('glassLight',false,ModelKit.materials.bright));eyes.add(part('eyeLight',false,ModelKit.materials.bright));eyes.position.set(0,.073,0);head.scale.setScalar(headSize)
 const blouse=shirt.geometry.attributes.position,cloth=blouse.array.slice(),web=strap.geometry.attributes.position,ribbon=web.array.slice()
 const hem=[],loop=[]
 for(let i=0;i<blouse.count;i++)if(cloth[i*3+1]<.171)hem.push(i)
 // Lay the woven band toward the neck where it crosses the sleeve cap.
 for(let i=0;i<web.count;i++){
   const j=3*i,y=ribbon[j+1]
   if(y<.41)loop.push(i)
   if(y>.354&&ribbon[j]>.06){
    const shoulder=step(.354,.431,y)*step(.06,.107,ribbon[j])
    ribbon[j]-=.0093*shoulder;ribbon[j+1]+=.0016*shoulder;ribbon[j+2]+=.0031*shoulder*step(.05,.091,ribbon[j+2])
    web.setXYZ(i,ribbon[j],ribbon[j+1],ribbon[j+2])
   }
 }
 const rel=V(),smoothShift=V()
 // The shirt and strap blend masks depend on the sewn garment, not on
 // the animation. Keep them in double precision until the final upload.
 const hemWeight=Float64Array.from(hem,i=>1-step(.028,.171,cloth[i*3+1]))
 const tape=new Float64Array(loop.length*9)
 for(let j=0;j<loop.length;j++){
  const i=loop[j]*3,t=j*9
  const x=ribbon[i],y=ribbon[i+1],z=ribbon[i+2]
  tape[t]=x;tape[t+1]=y;tape[t+2]=z
  if(x<-.149&&z<.076){
   const back=step(.068,-.142,z)
   tape[t+3]=-.004*(1-back);tape[t+4]=.052+.081*back
   tape[t+5]=back*.021;tape[t+2]-=back*.005
  }else if(z<0){
   tape[t+4]=.141*clamp((.405-y)/.247)
   tape[t+2]=min(z,-.119+abs(x)*.048)
   tape[t+3]=.031*step(.41,.173,y)
  }else{
   const weight=step(.33,.168,y)
   tape[t+3]=-.006*weight;tape[t+4]=.052*weight;tape[t+5]=.006*weight
  }
  tape[t+6]=.0079*step(-.15,-.175,x)*step(-.119,-.058,z)*step(.246,.177,y)
  tape[t+7]=step(.025,-.084,z)*step(.366,.194,y)
  tape[t+8]=.002*step(.012,-.113,z)*step(.336,.21,y)
 }
 const lastChest=V(),lastRotation=Q()
 let lastLift,lastRetreat,lastBounce,shirtReady=false
 function refit(lift,bounce){
   if(!shirtReady||!lastChest.equals(chest.position)||!lastRotation.equals(chest.quaternion)){
    inv.copy(chest.quaternion).invert()
    for(let i=0;i<hem.length;i++){
     const j=hem[i]*3
     rel.fromArray(cloth,j)
     target.copy(rel).sub(chest.position).applyQuaternion(inv)
     rel.lerp(target,hemWeight[i])
     blouse.array[j]=rel.x;blouse.array[j+1]=rel.y;blouse.array[j+2]=rel.z
    }
    lastChest.copy(chest.position);lastRotation.copy(chest.quaternion)
    shirtReady=blouse.needsUpdate=true
   }
   const retreat=.027*step(.36,.608,abs(chest.rotation.y))+.002*abs(bounce)
   if(lift===lastLift&&retreat===lastRetreat&&bounce===lastBounce)return
   lastLift=lift;lastRetreat=retreat;lastBounce=bounce
   bag.position.set(.008*lift,.149*lift+.002*bounce,-.022+.037*lift-retreat)
   bag.rotation.set(-.017*lift,-.158-.113*lift,.016*bounce-.079*lift)
   const data=web.array
   for(let i=0,t=0;i<loop.length;i++,t+=9){
    const j=loop[i]*3
    data[j]=tape[t]+tape[t+3]*lift+tape[t+6]
    data[j+1]=tape[t+1]+tape[t+4]*lift+tape[t+8]*bounce
    data[j+2]=tape[t+2]+tape[t+5]*lift-tape[t+7]*(retreat+.0015)
   }
   web.needsUpdate=true
 }
 const spot=make('鞋底影',m=>m.ao(0,.009,.017,.687,.424,.417,'#282526'),false)
 root.add(spot)
 const legs=[],arms=[],plants2=[]
 for(const k of [-1,1]){
  const trousers=part('jeans'+k,true),shoe=part('shoe'+k)
  root.add(trousers,shoe)
  legs.push({k,shoe,trousers,bend:trouser(k,trousers),hip:V(),knee:V(),ankle:V(),foot:V(),dir:V()})
  const sleeve=part('sleeve'+k),wrist=part('wrist'+k,true)
  chest.add(sleeve,wrist)
  const fingers=wrist.geometry.attributes.position
  arms.push({k,sleeve,wrist,fingers,rest:fingers.array.slice(),lastGrip:0,shoulder:V(.188*k,.465,.001),elbow:V(),tip:V(),palm:V()})
 }
 let phase=.25,clock=0,motion=0,plants=0
 const inv=Q(),target=V(),dq=Q()
 const hands=[V(),V()],shoes=legs.map(({foot})=>foot)
 const hand=(k=1)=>hands[k<0?0:1].toArray()
 const palm=(k=1)=>arms[k<0?0:1].palm.toArray()
 function poseFeet(leg,i,anim){
   const {k,shoe,ankle,foot}=leg
   const f=(phase+i*.5)%1,t=clamp((f-.5)*2),swing=sin(t*PI)
   const stride=.291*motion*(anim.stride??1),walk=(f<.5?1-4*f:-cos(t*PI))
   const A=anim.board||0,seat=anim.sit||0,reach=anim.crouch||0,air=anim.air||0
   const on=k<0?step(.052,.584,A):step(.526,1,A)
   const push=k>0?sin(A*PI):0
   let z=mix(.022*k*(1-motion)+stride*walk,-k*.189,on)-.146*push+.194*seat+.072*k*reach
   let x=mix(k*(.092+.011*(1-motion)),.012*k,on)+.17*push+.048*k*reach
   // An explicit vehicle foot track owns the lift. Mixing in a second
   // take-off curve here could float both shoes during a cancelled mount.
   const deckLift=anim.feet?.[i]?0:.113*(k<0?step(.048,.356,A):step(.55,.833,A))+.134*sin(on*PI)
   let y=deckLift+.093*swing*motion+.033*air*(k>0?1:.19)
   let angle=mix(k*(1-motion)*.089,k<0?-.863:-1.193,on)
   let pitch=.111*swing*motion+.085*air
   const opts=anim.feet?.[i]
   if(opts){
    const wt=opts.w??1
    x=mix(x,opts.x,wt);y=mix(y,opts.y,wt);z=mix(z,opts.z,wt)
    angle=mix(angle,opts.turn||0,wt);pitch=mix(pitch,opts.pitch||0,wt)
   }
   foot.set(x,y,z)
   shoe.rotation.set(pitch,angle,opts?.roll||0,'YXZ')
   shoe.position.copy(foot)
   ankle.set(0,.08,0).applyQuaternion(shoe.quaternion).add(foot)
   return ankle.y+sqrt(max(0,.823**2-(x-.085*k)**2-z*z))
 }
 function update(dt=0,speed=0,config={}){
  const a=config||{}
  dt=clamp(dt,0,.13);clock+=dt
  const ride=a.board||0,jump=a.air||0,sit=a.sit||0,press=a.press||0
  const effort=a.target?clamp(a.weight??1):0,crouch=(a.crouch||0)*effort,reach=(a.lean||0)*effort
  const aim=(1-ride)*(1-jump)*(1-effort)*(1-sit)*(1-(a.cycle||0))*clamp(speed/1.207)
  motion=mix(motion,aim,1-exp(-dt*26));if(a.feet)motion*=.33
  const old=phase
  if(speed>.006&&jump<.01&&ride<.07&&sit<.02&&!a.feet)phase+=speed*dt/(1.164*max(.43,motion*(a.stride??1)))
  if(Math.floor(old*2)!==Math.floor(phase*2))plants++
  phase%=1
  const gait=sin(phase*PI*2)
  let y=min(poseFeet(legs[0],0,a),poseFeet(legs[1],1,a))-.0018-.006*motion
  y-=.243*crouch+.045*ride+.116*press+.042*jump
  y=mix(y,.511,sit)
  hips.position.set(0,y,-.128*crouch-.06*press-.174*sit+.069*effort)
  if(a.hip)hips.position.set(...a.hip)
  chest.rotation.set(.054*motion+.674*reach+.286*press+.192*ride+.097*sit,-.072*gait*motion-.013-.61*ride,(a.bank||0)*ride,'YXZ')
  if(a.torso)chest.rotation.set(...a.torso,'YXZ')
  chest.position.y=.0035*sin(clock*2.65)*(1-motion)*(1-effort)*(1-(a.cycle||0))
  head.position.set(0,.544+.073*headSize,.017)
  head.rotation.y=-chest.rotation.y*.81+(1-motion)*.074*sin(clock*.947)
  head.rotation.x=-.064+.021*sin(clock*1.46)-chest.rotation.x*.656+.123*crouch
  if(a.head)head.rotation.x=a.head
  const blink=clock%3.926;eyes.scale.y=1-.932*max(0,1-abs(blink-3.735)/.087)
  refit(a.lift??(a.cycle||0),motion*sin(phase*PI*2+.46))
  spot.visible=jump<.013;spot.position.x=hips.position.x
  for(let i=0;i<2;i++){
   const leg=legs[i],{hip,knee,ankle,k}=leg
   hip.copy(hips.position);hip.x+=(.085+.018*(a.saddle?.weight||0))*k
   leg.dir.set(k*(.094+.274*crouch+.137*ride),.023,1)
   if(a.knees?.[i])leg.dir.set(...a.knees[i])
   joint(hip,ankle,knee,.413,.411,leg.dir)
   leg.bend(hip,knee,ankle,leg.shoe.rotation.y,a.saddle)
   const {shoulder,elbow,tip,sleeve,wrist}=arms[i]
   const arm=k*motion*cos(phase*2*PI)*(k<0?.24:.415)
   const sway=.059*motion*cos(phase*PI*2+.733)
   const f=clamp(.65*ride+.76*jump+.429*press)
   const wristZ=.059
   tip.set(k*(.231+(a.feet?.length?.018:0)+.195*f),.465-.581+.109*f+.186*sit+.16*crouch,wristZ+.458*sin(arm)+.163*sit+.225*crouch+.136*f*k)
   const posed=a.hands?.[i];let influence=posed?posed.w??1:effort&&k===(a.hand<0?-1:1)?effort:0
   if(influence){
    if(posed)target.set(posed.x,posed.y,posed.z)
    else target.set(...a.target).sub(root.position).applyQuaternion(inv.copy(root.quaternion).invert()).divide(root.scale)
    target.sub(hips.position).sub(chest.position).applyQuaternion(inv.copy(chest.quaternion).invert())
    tip.lerp(target,influence)
   }
   const length=tip.distanceTo(shoulder)
   if(length>.595)tip.sub(shoulder).normalize().multiplyScalar(.595).add(shoulder)
   joint(shoulder,tip,elbow,.291,.307,posed?.elbow?goal.set(...posed.elbow):goal.set(k*(.421+.19*f),-1,-.91))
   bind(sleeve,shoulder,elbow,.291);bind(wrist,elbow,tip,.307)
   if(posed?.twist)wrist.rotateY(posed.twist)
   if(posed?.down){
    const n=axis.copy(tip).sub(elbow).normalize()
    goal.set(-k*.17,-1,-.12).applyQuaternion(inv.copy(chest.quaternion).invert())
    goal.addScaledVector(n,-goal.dot(n)).normalize()
    pole.set(-k,0,0).applyQuaternion(wrist.quaternion)
    wrist.rotateY(-atan2(mid.crossVectors(pole,goal).dot(n),pole.dot(goal))*posed.down)
   }
   if(k===1&&a.palmUp){
    const n=axis.copy(tip).sub(elbow).normalize()
    goal.set(0,1,0).applyQuaternion(inv.copy(chest.quaternion).invert())
    goal.addScaledVector(n,-goal.dot(n)).normalize()
    pole.set(-1,0,0).applyQuaternion(wrist.quaternion)
    wrist.rotateY(-atan2(mid.crossVectors(pole,goal).dot(n),pole.dot(goal))*a.palmUp)
   }
   const grip=clamp(posed?.grip||0),A=arms[i]
   if(abs(grip-A.lastGrip)>.001){
    const {rest,fingers}=A
    for(let j=0;j<fingers.count;j++){
     const q=j*3,y=rest[q+1],z=rest[q+2]
     if(y>-.309||z>.047)continue
     const l=-.31-y,r=min(1,l/.075)*2.475*grip
     fingers.setXYZ(j,rest[q]-k*l*sin(r*.61),-.31-l*cos(r*.62),z)
    }
    fingers.needsUpdate=true;A.lastGrip=grip
   }
   A.palm.set(-.0215*k,-.307,.008).multiply(wrist.scale).applyQuaternion(wrist.quaternion).add(elbow).applyQuaternion(chest.quaternion).add(chest.position).add(hips.position).multiply(root.scale).applyQuaternion(root.quaternion).add(root.position)
   hands[i].copy(tip).applyQuaternion(chest.quaternion).add(chest.position).add(hips.position).multiply(root.scale).applyQuaternion(root.quaternion).add(root.position)
  }
 }
 function dispose(){root.removeFromParent();for(const l of legs)l.trousers.geometry.dispose();for(const l of arms)l.wrist.geometry.dispose();shirt.geometry.dispose();strap.geometry.dispose()}
 update()
 // Posing for a greeting may turn the chest while the legs are paused.
 // Reuse the live lift and bounce and keep the lower hem sewn to the hips.
 function fitPose(){refit(lastLift,lastBounce)}
 return {root,update,dispose,hand,palm,eyes,fitPose,height:(1.446+.379*headSize)*scale,head,bag,strap,shirt,legs,shoes,arms,hips,chest,spot,get plants(){return plants},get phase(){return phase}}
}
window.YunCharacter={create}
})()
