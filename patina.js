/* Bay · receiver-side shade and material response. Load after climate.js.
 * init(view) after Climate.init, update(dt,player) after Life and Traffic.
 * No additional mesh, scene render, shadow camera or render target. */
(()=>{
'use strict'
const B=window.Bay,T=window.THREE
if(!T||!B||B.Patina)return
const off=B.params?.get('patina')==='0'
const {min,max,abs,floor,ceil,round,sin,cos}=Math
const clamp=x=>max(0,min(1,x))
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t)}
const faults=new Set(),hooks=new Map(),lights=[]
const sun={value:new T.Vector4()},region={value:new T.Vector4()},mask={value:null}
const lightPars='uniform vec4 ypSun;\n'
const receive=lightPars+'uniform sampler2D ypInk;\nuniform vec4 ypRegion;\n'
const endLight='#include <lights_fragment_end>',lambert='#include <lights_lambert_fragment>'
let view,finishBase,finishHook,finishSettings,lastTune=-1
const wheels={value:new T.Vector4(999,999,999,999)},roadInk={value:0}

// Preserve existing defines, uniforms, cutouts, weather and program variants.
// If a shader no longer provides the required anchors, keep its original code.
function layer(m,kind,patch){
 if(!m||hooks.has(m))return
 const before=m.onBeforeCompile,cache=m.customProgramCacheKey,key=cache.call(m)
 function compile(s,renderer){
  before.call(this,s,renderer)
  const fs=patch(s.fragmentShader)
  if(!fs){faults.add(kind+': '+key);return}
  s.fragmentShader=fs;s.uniforms.ypSun=sun
  if(kind==='foothill'){s.uniforms.ypWheels=wheels;s.uniforms.ypTyre=roadInk}
  if(fs.includes('uniform sampler2D ypInk;')){
   s.uniforms.ypInk=mask;s.uniforms.ypRegion=region
  }
 }
 const program=()=>key+'-bay-patina-1-'+kind
 hooks.set(m,{before,cache,compile,program})
 m.onBeforeCompile=compile;m.customProgramCacheKey=program;m.needsUpdate=true
}

// Recessed joints and a separate light-facing edge. Take the footprint before
// staggering the stones so derivatives never span an offset between two rows.
const stone=`
 vec2 ypWidth=max(fwidth(face),vec2(.0001));
 float ypFine=1.-smoothstep(.11,.34,max(ypWidth.x,ypWidth.y));
 face.x+=mod(floor(face.y),2.)*.5;
 vec2 u=fract(face);
 float randomColor=grain(floor(face));
 vec2 ypRim=min(u,1.-u)*vec2(1.,.59);
 vec2 ypAA=min(ypWidth*vec2(.57,.34),vec2(.32));
 vec2 ypJoint=1.-smoothstep(vec2(.014)-ypAA,vec2(.014)+ypAA,ypRim);
 vec2 ypSide=mix(u,1.-u,step(vec2(0.),ypSun.xy))*vec2(1.,.59);
 vec2 ypLip=1.-smoothstep(vec2(.033)-ypAA,vec2(.033)+ypAA,ypSide);
 vec2 ypCover=ypFine*min(vec2(1.),.037/ypAA);
 float grout=.397*max(ypCover.x*ypJoint.x,ypCover.y*ypJoint.y);
 float bevel=.318*ypSun.w*dot(ypCover*max(ypLip-ypJoint,vec2(0.)),abs(ypSun.xy));
 float speck=grain(floor(v*55.));
 float wet=fb(v*1.84);
 diffuseColor.rgb*=.919+.233*(randomColor-.5)*(.59+.41*ypFine)+wet*.058+
    .083*fb(v*.42)+.043*(speck-.5)*ypFine-grout+bevel;
 diffuseColor.rgb*=vec3(1.036,1.007,.947)+vec3(.039,.013,-.043)*(randomColor-.5)*ypFine;
`
const contact=`
 if(ypRegion.w>.001){
  vec2 ypUV=(groundPosition.xz-ypRegion.xy)*ypRegion.z+.5;
  float ypShape=texture2D(ypInk,ypUV).r;
  reflectedLight.directDiffuse*=1.-ypRegion.w*ypShape;
 }
`
function land(fs){
 if(!fs.includes('vec3 fields=')||!fs.includes(endLight)||!fs.includes(lambert))return
 const paver=fs.includes('vec2 face='),lawn=fs.includes('float growth=')
 if(paver){
  const start=fs.indexOf('face.x+=mod('),end=fs.indexOf('diffuseColor.rgb*=1.-.465*fields.r',start)
  if(start<0||end<0)return
  fs=fs.slice(0,start)+stone+fs.slice(end)
 }else if(!lawn){
  fs=fs.replace('detail*(speck-.5)*.159','detail*(speck-.5)*.092')
 }
 const paint=lawn?`
    float ypGrass=dot(diffuseColor.rgb,vec3(.213,.715,.072));
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(ypGrass),.09*ypSun.z);
    diffuseColor.rgb*=mix(vec3(1.),vec3(.951,.859,.83),ypSun.z);`
 :paver?`
    diffuseColor.rgb*=mix(vec3(1.),vec3(1.051,.991,.916),ypSun.z);`
 :`diffuseColor.rgb*=mix(vec3(1.),vec3(.983,.964,.931),ypSun.z);`
 // The field's red and blue channels are surveyed wall and planting distances.
 return receive+fs.replace(lambert,paint+`
   float ypShelter=max(fields.r*.215,fields.b*.209);
   diffuseColor.rgb*=1.-ypShelter*(.66+.34*ypSun.z);
   `+lambert).replace(endLight,endLight+contact)
}
function bridge(fs){
 if(!fs.includes('varying vec3 ycAt;')||!fs.includes(endLight))return
 // The deck shares its material with railings. Receive at deck height only.
 return receive+fs.replace(endLight,endLight+contact
   .replace('ypRegion.w>.001','ypRegion.w>.001 && abs(ycAt.y)<.0035')
   .replace('groundPosition.xz','ycAt.xz').replace('texture2D(ypInk,ypUV)','textureLod(ypInk,ypUV,0.)'))
}
// At each access road the tarmac is coplanar with the city. Once on a
// slope the actual cyclist silhouette is rendered by the moving sun map.
function foothill(fs){
 if(!fs.includes('varying vec3 ljWorld;')||!fs.includes(endLight))return
 // Unlike a floating quad, this projects onto the road triangles themselves.
 return receive+'uniform vec4 ypWheels; uniform float ypTyre;\n'+fs.replace('#include <opaque_fragment>',`
   if(ypTyre>.001){
    vec2 axis=ypWheels.zw-ypWheels.xy;
    vec2 forward=axis/max(length(axis),.01);
    vec2 v=ljWorld.xz-ypWheels.xy;
    float side=dot(v,vec2(-forward.y,forward.x));
    float along=dot(v,forward);
    float d=min(abs(along),abs(along-length(axis)));
    float wheel=side*side*93.+d*d*17.;
    outgoingLight*=1.-ypTyre*(1.-smoothstep(.02,1.28,wheel));
   }
   #include <opaque_fragment>`).replace(endLight,endLight+contact
   .replace('ypRegion.w>.001','ypRegion.w>.001 && abs(ljWorld.y)<.004')
   .replace('groundPosition.xz','ljWorld.xz').replace('texture2D(ypInk,ypUV)','textureLod(ypInk,ypUV,0.)'))
}
function water(fs){
 const body='lagoon*=1.-nearMask;',shine='float lacquer=',flecks='float fleck='
 if(!fs.includes(body)||!fs.includes(shine)||!fs.includes(flecks))return
 // Temper open-water cyan before the depth-tested reflection. Lamp streaks,
 // wakes, mirror, train and weather all keep their own compositing rules.
 return lightPars+fs.replace(body,body+`
   float ypSea=ypSun.z*(.54+.46*smoothstep(.16,.86,depth));
   float ypGrey=dot(lagoon,vec3(.213,.715,.072));
   lagoon=mix(lagoon,ypGrey*vec3(.867,.88,.821),.395*ypSea);
   lagoon*=mix(vec3(1.),vec3(1.026,.949,.867),ypSea);
   lagoon*=1.-.101*ypSun.z*wall;
  `).replace(shine,shine+'(1.-.53*ypSun.z)*')
    .replace(flecks,flecks+'(1.-.45*ypSun.z)*')
    .replace('float fleckTip=','float fleckTip=(1.-.30*ypSun.z)*')
}
function finish(fs){
 if(!fs.includes(lambert)||!fs.includes('varying float bayKind'))return
 return lightPars+fs.replace(lambert,`
   float ypKind=floor(bayKind+.5);
   if(ypKind==7.){
    float ypGreen=smoothstep(.0,.12,diffuseColor.g-diffuseColor.b)*
                  (1.-smoothstep(.0,.12,diffuseColor.r-diffuseColor.g));
    diffuseColor.rgb*=mix(vec3(1.),vec3(.856,.811,.873),ypGreen*ypSun.z);
   }else if(ypKind!=8. && ypKind!=2. && ypKind!=9.){
    float ypClay=smoothstep(.07,.28,diffuseColor.r-diffuseColor.g);
    diffuseColor.rgb*=mix(vec3(1.),vec3(.907,.996,1.012),ypClay*ypSun.z);
   }
   `+lambert)
}
function surfaces(v){
 for(const o of v.town.children){
  if(!o.material?.isMeshLambertMaterial)continue
  if(o.name==='云湾 · 湖海')layer(o.material,'water',water)
  else if(/^(?:earth|road|path|stripe|kerb|asphalt|edge|amber|ivory|drain|metal)-\d+$/.test(o.name))layer(o.material,'land',land)
 }
 layer(B.Longjing?.road?.material,'foothill',foothill)
 if(B.Climate)layer(window.ModelKit?.materials.mass,'deck',bridge)
 const F=B.Finish
 if(!F)return
 if(F.set)finishSettings=F.set()
 // Combine with the existing material decorator for future streamed LODs.
 // Do not alter the depth shader, geometry or separate sign materials.
 finishBase=F.apply
 if(typeof finishBase!=='function')return
 finishHook=F.apply=function(body,asset){
  const result=finishBase.call(this,body,asset)
  if(body?.material?.isMeshLambertMaterial)layer(body.material,'paint',finish)
  return result
 }
 for(const e of B.Models?.instances||[])for(const page of [e.page,e[e.kind],e[e.kind+'-d']]){
  const body=page?.children[0]
  if(body?.material?.isMeshLambertMaterial&&!body.material.transparent)layer(body.material,'paint',finish)
 }
}
function tuneFinish(daylight){
 if(!finishSettings||lastTune===daylight)return
 const f=finishSettings
 // Return to the original window and surface strengths for rain and night.
 B.Finish.set({ao:f.ao*(1+.17*daylight),detail:f.detail*(1-.068*daylight),
    glass:f.glass*(1-.122*daylight),color:f.color*(1-.51*daylight)})
 lastTune=daylight
}

// Small single-channel coverage map around the walker. Project the live limb
// endpoints and vehicle profiles onto the street. Union coverage at each joint.
let bytes,N=0,scale,ox,oz,dx,dz,pen
const a=new T.Vector3(),b=new T.Vector3(),h=new T.Vector3(),k=new T.Vector3(),joint=new T.Vector3()
function allocate(n){
 if(n===N)return
 N=n;bytes=new Uint8Array(n*n)
 const tex=new T.DataTexture(bytes,n,n,T.RedFormat)
 tex.name='Bay.Patina';tex.magFilter=tex.minFilter=T.LinearFilter
 tex.generateMipmaps=false;tex.unpackAlignment=1
 mask.value?.dispose();mask.value=tex
}
// Leave the outside texel zero; clamp-to-edge then returns zero off the map.
function stroke(x,z,u,v,r,amount){
 const q=r+pen,l=max(1,floor(min(x,u)-q)),t=max(1,floor(min(z,v)-q))
 const right=min(N-2,ceil(max(x,u)+q)),bottom=min(N-2,ceil(max(z,v)+q))
 const sx=u-x,sz=v-z,inv=1/max(.0001,sx*sx+sz*sz),inner=max(0,r-pen)
 const q2=q*q,slope=amount/max(.01,q2-inner*inner)
 for(let j=t;j<=bottom;j++){
  const y=j-z
  for(let i=l;i<=right;i++){
   const w=i-x,f=clamp((w*sx+y*sz)*inv)
   const du=w-sx*f,dv=y-sz*f,d=q2-du*du-dv*dv
   if(d>0){
    const at=j*N+i
    bytes[at]=max(bytes[at],min(amount,d*slope))
   }
  }
 }
}
// Use the same animated joints for sunlight, windows and local lamps.
// Capture in world coordinates before the sun projection. No additional IK.
let record=null
function segments(actor,kind,fn){
 const unit=scale
 record=fn;scale=1
 try{
  if(kind==='rider'){person(actor?.body);if(actor?.vehicle)ride(actor)}
  else if(kind==='walker')person(actor)
  else if(kind==='bird')bird(actor)
  else animal(actor,kind==='dog')
 }finally{record=null;scale=unit}
}
function line(p,q,r,opacity){
 if(record)record(p,q,r,opacity)
 else stroke(p.x,p.z,q.x,q.z,r,opacity)
}
function project(out,pos,root){
 out.copy(pos).multiply(root.scale).applyQuaternion(root.quaternion).add(root.position)
 if(record)return out
 out.x=(out.x+out.y*dx)*scale-ox
 out.z=(out.z+out.y*dz)*scale-oz
 return out
}
function fade(o,height,radius){
 if(record)return 1
 const pos=o.position,x=pos.x-region.value.x,z=pos.z-region.value.y
 const y=height+pos.y
 // Fade the entire caster before either end of its projected span can be
 // clipped. At sunrise, a head may project eight units away from its feet.
 const extent=max(abs(x),abs(z),abs(x+dx*y),abs(z+dz*y))
 return smooth(0,2.7,.5*N/scale-radius-extent)
}
function upper(out,pos,c,hip){
 out.copy(pos).applyQuaternion(c.chest.quaternion).add(c.chest.position)
 out.applyQuaternion(hip.quaternion).add(hip.position)
 return project(out,out,c.root)
}
function person(c){
 const root=c?.root,hip=c?.hips||c?.hip
 if(!root?.visible||!hip||!c.legs?.length||!c.head)return
 const weight=fade(root,1.72*root.scale.y,1.48)
 if(weight<=0)return
 const m=scale*root.scale.y,ink=weight*242
 project(h,hip.position,root)
 upper(k,a.set(0,.413,0),c,hip)
 line(h,k,(c.hips?.155:.163)*m,ink)
 upper(b,c.head.position,c,hip)
 line(k,b,.106*m,ink)
 // Follow the actual head tilt, including the crown above the hairline.
 // A vertical cylinder would leave a flat, short patch at grazing angles.
 upper(k,a.set(0,c.hips?.126:.11,-.009).applyQuaternion(c.head.quaternion).add(c.head.position),c,hip)
 line(b,k,.138*m,ink)
 upper(b,a.set(0,c.hips?.201:.194,-.014).applyQuaternion(c.head.quaternion).add(c.head.position),c,hip)
 line(k,b,.086*m,ink)
 if(c.bag?.visible&&c.hips){
  // The bag is set back from the body. Its lift and swing change its
  // silhouette beside the hip when the rider pushes off or climbs.
  const bag=c.bag
  a.set(-.14,.049,-.169).applyQuaternion(bag.quaternion).add(bag.position)
  b.set(.006,.065,-.169).applyQuaternion(bag.quaternion).add(bag.position)
  upper(a,a,c,hip);upper(b,b,c,hip);line(a,b,.083*m,ink)
 }
 for(let i=0;i<c.legs.length;i++){
  const l=c.legs[i]
  project(a,l.hip,root);project(b,l.knee,root);line(a,b,.097*m,ink)
  project(a,l.ankle,root);line(b,a,.08*m,ink)
  project(b,l.shoe.position,root);line(a,b,.087*m,ink)
  a.set(0,.048,-.062).applyQuaternion(l.shoe.quaternion).add(l.shoe.position)
  project(a,a,root);line(a,b,(c.hips?.062:.054)*m,ink)
  a.set(0,.038,.134).applyQuaternion(l.shoe.quaternion).add(l.shoe.position)
  project(a,a,root);line(b,a,.068*m,ink)
  const arm=c.arms?.[i]
  if(!arm)continue
  if(c.hips){
   upper(a,arm.shoulder,c,hip)
   // Greeting poses the live sleeves and wrists without disturbing the IK
   // targets used when the reader closes. Sample those rendered transforms.
   if(arm.wrist){
    upper(joint,arm.wrist.position,c,hip)
    b.set(0,-.307*arm.wrist.scale.y,0).applyQuaternion(arm.wrist.quaternion).add(arm.wrist.position)
    upper(b,b,c,hip)
   }else{upper(joint,arm.elbow,c,hip);upper(b,arm.tip,c,hip)}
  }else{
   project(a,arm.shoulder,root);project(joint,arm.elbow,root);project(b,arm.palm,root)
  }
  line(a,joint,(c.hips?.081:.067)*m,ink*.97);line(joint,b,.048*m,ink*.96)
 }
}
// Ground birds have a separate sun silhouette. For a nearby local light,
// sample the moving body and both wing roots instead of leaving a dark
// contact spot behind when the feet lift.
function bird(bird){
 const {root,body,head,wings}=bird
 if(!root.visible||!body.visible)return
 const m=root.scale.x
 onRig(a.set(0,.102,-.087),body,root)
 onRig(b.set(0,.134,.043),body,root)
 line(a,b,.054*m,222)
 onRig(h.copy(head.position),body,root)
 line(b,h,.041*m,222)
 for(let i=0;i<2;i++){
  const wing=wings[i]
  if(!wing.visible)continue
  onRig(a.copy(wing.position),body,root)
  b.set(i?.017:-.017,-.016,-.14).applyQuaternion(wing.quaternion).add(wing.position)
  onRig(b,body,root);line(a,b,.027*m,180)
 }
}
function animal(p,dog){
 if(!p?.root?.visible||!p.head)return
 const root=p.root,m=scale*root.scale.y,ink=fade(root,dog?1.02:.68,1.19)*219
 if(!ink)return
 const y=dog?.147:.113
 a.set(0,y,dog?-.251:-.122);b.set(0,y,dog?.157:.108)
 project(a,a,root);project(b,b,root);line(a,b,(dog?.163:.112)*m,ink)
 project(a,p.head.position,root);line(b,a,(dog?.111:.079)*m,ink)
 b.set(0,0,dog?.13:.052).applyQuaternion(p.head.quaternion).add(p.head.position)
 project(b,b,root);line(a,b,(dog?.097:.078)*m,ink)
}
// Read only the transforms used by the existing board and bicycle. A projected
// tyre stays hollow; no solid ellipse appears in the gap between its spokes.
const rim=Array.from({length:17},(_,i)=>[.34*sin(i*Math.PI/8),.34*cos(i*Math.PI/8)])
function onRig(out,part,root){
 out.applyQuaternion(part.quaternion).add(part.position)
 return project(out,out,root)
}
function ride(p){
 const v=p.vehicle
 if(!v?.root?.visible)return
 const {root,bike,board}=v,m=scale*root.scale.y,ink=fade(root,2.21,2.09)*226
 if(!ink)return
 if(board?.visible){
  onRig(a.set(0,.109,-.32),board,root);onRig(b.set(0,.109,.32),board,root)
  line(a,b,.095*m,ink*smooth(.038,.117,p.ride))
 }
 if(!bike?.visible||!v.front||!v.back||!v.crank)return
 const opacity=ink*smooth(.109,.285,p.cycle)
 if(!opacity)return
 onRig(k.copy(v.crank.position),bike,root)
 onRig(h.set(0,.789,-.144),bike,root)
 line(h,k,.026*m,opacity)
 for(let j=0;j<2;j++){
  const wheel=j?v.front:v.back
  onRig(joint.copy(wheel.position),bike,root)
  for(let i=0;i<rim.length;i++){
   b.set(0,rim[i][0],rim[i][1]).add(wheel.position);onRig(b,bike,root)
   if(i)line(a,b,.019*m,opacity*.85)
   a.copy(b)
  }
  if(j){
   onRig(a.set(0,.934,.451),bike,root)
   line(joint,a,.024*m,opacity);line(a,h,.023*m,opacity);line(a,k,.026*m,opacity)
  }else{
   line(joint,h,.022*m,opacity);line(joint,k,.022*m,opacity)
  }
 }
}
function vehicle(c){
 if(!c.root?.visible)return
 const weight=fade(c.root,c.h,c.L+.58)
 if(weight<=0)return
 const x=c.x*scale-ox,z=c.z*scale-oz,ux=sin(c.a),uz=cos(c.a)
 const w=c.w*scale,length=(c.L-.25)*scale,ink=weight*242
 for(let j=0;j<=4;j++){
  const f=j*.25,y=(.34+(c.h-.34)*f)*scale
  const cx=x+dx*y,cz=z+dz*y
  const half=length-(c.kind==='cab'?f*f*.73*scale:0)
  const radius=w*(1.-.16*f)
  const end=max(0,half-.62*radius)
  stroke(cx-ux*end,cz-uz*end,cx+ux*end,cz+uz*end,radius,ink)
 }
}
function coverage(p){
 const low=B.settings.quality==='low'||B.settings.quality==='auto'&&view.quality===0
 allocate(low?160:view.mobile?256:384)
 const span=max(view.w,view.h)
 const weight=(1-smooth(56,102,span))*sun.value.w*
   (B.state.opening?smooth(.924,.996,B.state.progress):1)
 const reg=region.value
 if(!p||weight<=0){reg.w=0;return}
 scale=low?7:view.mobile?9:10
 pen=.45+.034*scale
 const mid=view.mid||p
 // Snap world texels rather than the actor. A moving camera cannot shift the
 // pattern underneath stationary objects. Teleports rebuild it immediately.
 const cx=round((mid.x+dx*1.6)*scale),cz=round((mid.z+dz*1.6)*scale)
 ox=cx-N*.5+.5;oz=cz-N*.5+.5
 reg.set(cx/scale,cz/scale,scale/N,weight*.875)
 bytes.fill(0)
 if(!view.sun.castShadow||!B.Outing?.riding&&B.Outing?.active!=='top'){person(p.body);ride(p)}
 const pets=B.Life?.landmarks
 animal(pets?.H01,true);animal(pets?.B02,false)
 for(const c of B.Life?.locals||[])person(c)
 for(const c of B.Traffic?.cars||[])vehicle(c)
 mask.value.needsUpdate=true
}
function update(dt,p=B.player){
 if(!view)return
 const C=B.Climate,sky=C?.uniforms?.ycSky.value
 const key=C?.sunOffset||view.sun.position
 const night=sky?.x||0,rain=C?.rain||0
 const clear=(1-smooth(.035,.83,night))*(1-rain)
 const daylight=clear*clamp(1-.80*(sky?.z||0)-.54*(sky?.w||0))
 const direct=C?.sunVisibility??((1-smooth(.075,.925,night))*(1-smooth(.055,.966,rain)))
 const inv=1/max(1,Math.hypot(key.x,key.z))
 sun.value.set(key.x*inv,key.z*inv,daylight,direct)
 dx=-key.x/max(1,key.y-1);dz=-key.z/max(1,key.y-1)
 // Climate only writes when its clock or transition changes. Never apply
 // the light ratio twice to a held frame or force a shadow-map refresh.
 for(const s of lights){
  if(s.light.intensity!==s.out)s.base=s.light.intensity
  s.out=s.base*(1+s.factor*daylight)
  s.light.intensity=s.out
 }
 roadInk.value=0
 if((B.Outing?.riding||B.Outing?.active==='top')&&p?.vehicle?.bike.visible){
  const {bike,root,front,back}=p.vehicle
  const contactPoint=(target,wheel)=>{
   // Project the tread, not the raised axle, along the current road normal.
   target.copy(wheel.position);target.y-=.34
   target.applyQuaternion(bike.quaternion).add(bike.position)
   target.multiply(root.scale).applyQuaternion(root.quaternion).add(root.position)
  }
  contactPoint(a,back);contactPoint(b,front)
  wheels.value.set(a.x,a.z,b.x,b.z);roadInk.value=.54*smooth(.076,.28,p.cycle)
 }
 tuneFinish(daylight);coverage(p)
}
function init(v){
 if(off||!v?.town||!v.sun||!v.sky)return false
 if(view===v)return true
 if(view)dispose()
 view=v
 const fill=v.scene.children.find(o=>o.isDirectionalLight&&o!==v.sun)
 for(const [light,factor] of [[v.sun,.095],[v.sky,-.153],[fill,-.095]])if(light)lights.push({light,factor})
 surfaces(v);update(0)
 return true
}
function dispose(){
 for(const s of lights)if(s.light.intensity===s.out)s.light.intensity=s.base
 lights.length=0
 if(B.Finish&&finishHook&&B.Finish.apply===finishHook)B.Finish.apply=finishBase
 if(finishSettings)B.Finish?.set(finishSettings)
 for(const [m,s] of hooks){
  if(m.onBeforeCompile===s.compile)m.onBeforeCompile=s.before
  if(m.customProgramCacheKey===s.program)m.customProgramCacheKey=s.cache
  m.needsUpdate=true
 }
 hooks.clear();mask.value?.dispose();mask.value=null;bytes=null;N=0;view=null
 finishBase=finishHook=finishSettings=null;lastTune=-1;region.value.w=0
}
B.Patina={init,update,dispose,faults,segments}
})()
