/* Four solitary visitors. World units outside the rig, metres inside.
 * The open-water corridors below are checked against the shoreline, boats,
 * bridge decks, trees and wires along each flight path. */
(()=>{
'use strict'
if(!window.ModelKit||!Bay.Cast)return
const {T,V,make,shade}=ModelKit,{state:S,settings:O,smooth}=Bay
const {sin,cos,PI,abs,min,max,atan2,hypot,exp}=Math,TAU=2*PI,sea=-.837
const mix=(a,b,t)=>a+(b-a)*t,wrap=a=>atan2(sin(a),cos(a))
const sites=[
 // From the pile outwards. Two lengths of sheltered water below the bamboo.
 {x:-8.75,z:73.52,h:.54,size:2.93,near:3.87,
  lanes:[
   [[-10.1,1.03,74],[-14,1.18,75.1],[-21,2.1,75.9],[-33,5.8,78],[-86,11,79]],
   [[-7.2,1.01,73.97],[-3,1.26,75.3],[6,1.53,76],[19,5.5,78],[34,8.3,80],[85,12,82]]
  ]},
 // Between the two moored boats, clear of the three stone lanterns.
 {x:40.25,z:71.06,h:.39,size:2.78,near:4.12,
  lanes:[
   [[40,1.07,72.54],[39.42,1.39,75.22],[35,1.53,78],[22,4.6,79],[-41,11,80]],
   [[40.19,1.45,72.6],[40.37,1.77,75.32],[45,2.05,78.6],[59,5.9,81.6],[129,12,82]]
  ]},
 // Follow the gap south of the power poles, then clear the north bank of Hangzhou.
 {x:118.42,z:.66,h:.64,size:2.95,near:5.16,
  lanes:[
   [[119.97,1.16,1.48],[124,1.52,3.02],[130,1.82,3.06],[139,3.4,4.5],[160,8,1],[202,14,-5]],
   [[119.61,1.18,1.87],[122,1.4,3.06],[128,1.56,3.21],[140,4.8,3.87],[160,10,1],[202,14,-5]]
  ]},
 // The sheltered side of the rain bridge, above the bend by the gauge.
 {x:160.89,z:62.46,h:.48,size:2.86,near:4.02,
  lanes:[
   [[159.48,1.06,62.92],[155,1.42,64.17],[149,2.54,68],[135,6.4,74],[77,11,81]],
   [[159.78,1.11,63.44],[157.3,1.32,66.71],[152,1.33,71],[140,4,75],[77,12,81]]
  ]}
]
let view,root,wing,parts,arcs,now=0,localNight=false,checkAt=-1
const visitors=[],piles=[]
function post(site,i){
 const {h}=site,r=[.318,.291,.334,.304][i],n=16
 const wood=['#694330','#57382a','#603929','#714833']
 const pile=make('系船桩 · '+Bay.plan.towns[i],m=>{
  // Each radial section runs from the wet foot to the bevel, with a flat cut.
  const pt=(j,y,w)=>[w*r*sin(TAU*j/n),y,w*r*cos(TAU*j/n)]
  for(let j=0;j<n;j++){
   const band=(y,a,Y,b,c)=>m.face([pt(j,y,a),pt(j+1,y,a),pt(j+1,Y,b),pt(j,Y,b)],c)
   const wet=k=>sea+.213+.046*sin(k*PI/2)+.018*cos(k*PI)
   m.face([pt(j,sea-.38,1.09),pt(j+1,sea-.38,1.09),pt(j+1,wet(j+1),1.044),pt(j,wet(j),1.044)],'#3c3829')
   m.face([pt(j,wet(j),1.044),pt(j+1,wet(j+1),1.044),pt(j+1,h-.034,1),pt(j,h-.034,1)],wood[(j*7+i)%4])
   band(h-.034,1,h,.905,'#956344')
   m.face([[0,h,0],pt(j,h,.905),pt(j+1,h,.905)],'#a5724e')
   if(j%3===0)m.face([pt(j,h+.001,.87),pt(j+.32,h+.001,.86),pt(j+.1,h+.001,.35)],'#64442d')
  }
  for(let j=0;j<3;j++)m.add(new T.RingGeometry((.22+j*.25)*r,(.25+j*.25)*r,20),
   new T.Matrix4().makeRotationX(-PI/2).setPosition(-.013,h+.0007,.009),'#825639')
  // Hemp binding over a dark retaining hoop. The splice sits below the rim.
  m.cyl(0,h-.192,0,r*1.043,.116,'#393431',n)
  for(let j=0;j<(i===2?1:3);j++)m.ring(0,h-.165-j*.048,0,r*1.056,.026,j===1?'#977048':'#b68c5b')
  m.rod([r*.46,h-.145,r*.978],[r*.67,h-.318,r*.819],.037,'#97724a')
  // Only the meniscus stays fixed. The actual post is in the same
  // depth-tested water reflection as the quay, and casts into the sun map.
  m.ao(0,sea+.007,0,r*4.52,r*4.52,.412,'#193e3a')
 })
 pile.position.set(site.x,0,site.z)
 return pile
}
// Two irregular, interrupted crests. Thin out at both ends of each stroke.
function crests(){
 const pos=[],ix=[]
 for(const [a,d] of [[0,1.63],[1.93,.74],[3.17,1.81],[5.4,.55]]){
  for(let j=0;j<=20;j++){
   const t=j/20,k=a+d*t,r=1+.023*sin(6*k)+.034*sin(3*k+.7),w=.035*sin(t*PI)**.63
   const n=pos.length/3
   for(const v of [r-w,r+w])pos.push(sin(k)*v,0,cos(k)*v)
   if(j)ix.push(n-2,n-1,n,n,n-1,n+1)
  }
 }
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(ix);g.computeVertexNormals()
 return g
}
function ripple(){
 const m=new T.MeshLambertMaterial({color:0xc0ebd9,transparent:true,depthWrite:false})
 Bay.Climate?.accent?.(m)
 const ring=new T.Mesh(arcs,m)
 ring.name='回水';ring.renderOrder=11;ring.receiveShadow=true;return ring
}
// Feather fans share a single geometry. Folding rolls the underside in against
// the flank, drawing the primaries aft while leaving the shoulder attached.
function pinions(){
 const g=make('覆羽',m=>{
  m.ball(.077,.002,-.011,.101,.022,.065,'#bdc6d0',14,[0,-.11,0])
  for(let j=0;j<8;j++){
   const t=j/7
   m.ball(.009+.139*t,-.004,-.064+.019*t,.017,.007,.058,'#97a5b5',8,[0,-.16+.31*t,0])
  }
  for(let j=0;j<9;j++){
   const t=j/8
   m.ball(.172+.058*t,-.004+.006*t,-.068+.099*t,.082+.026*sin(PI*t),.006,.016,
    ['#75859a','#68788e','#596978'][j%3],10,[0,.56-.62*t,0])
  }
  m.ball(.149,.005,.014,.079,.014,.035,'#b2bece',12,[0,-.17,0])
  for(const x of [.108,.142])m.ball(x,.005,-.023,.009,.018,.063,'#576877',10,[0,-.27,0])
 },false).children[0].geometry
 const p=g.attributes.position,fold=p.clone(),flex=p.clone()
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),y=p.getY(i),z=p.getZ(i),t=x/.32
  fold.setXYZ(i,.009+y*.81-.038*t*t,-.033-.33*z+.009*t,-.57*x+.108*z)
  flex.setXYZ(i,x-.048*t*t,y-.125*t*t,z-.04*t*t)
 }
 g.morphAttributes.position=[fold,flex]
 g.morphAttributes.normal=[fold,flex].map(p=>{
  const q=new T.BufferGeometry();q.setAttribute('position',p);q.setIndex(g.index);q.computeVertexNormals()
  return q.attributes.normal
 })
 g.computeBoundingSphere();return g
}
function plumage(name){
 const g=Bay.Cast.library.get('dove/'+name).clone(),c=g.attributes.color
 // Keep the copper eye rings, bill, and darker teal at the base of the neck.
 for(let i=0;i<c.count;i++){
  const r=c.getX(i),b=c.getZ(i)
  if(b>r&&b>.064)c.setXYZ(i,.7*r+.26,.7*c.getY(i)+.275,.7*b+.287)
 }
 return g
}
function bird(site,city,passing=false){
 const base=new T.Group(),body=new T.Mesh(parts.body,Bay.Cast.cloth)
 const head=new T.Mesh(parts.head,Bay.Cast.cloth),feet=Bay.Cast.part('dove/feet')
 const wings=[-1,1].map(side=>{
  const w=new T.Mesh(wing,Bay.Cast.cloth)
  w.scale.x=side;w.position.set(.041*side,.123,.03);body.add(w)
  return w
 })
 base.name='水边灰鸽 · '+Bay.plan.towns[city]
 base.scale.setScalar(site.size);base.add(body,feet);body.add(head)
 base.traverse(o=>{if(o.isMesh)o.receiveShadow=true})
 if(passing){
  root.add(base);base.visible=false;base.name='伴飞灰鸽'
  return {site,city,base,body,head,feet,wings,mode:'away'}
 }
 const contact=new T.Mesh(parts.disc,shade(.32,'#392319'))
 contact.rotation.x=-PI/2;contact.position.set(site.x,site.h+.003,site.z)
 const pile=post(site,city),rings=[ripple(),ripple()],wash=ripple()
 for(const part of pile.children)if(part.geometry?.attributes?.color)piles.push(part)
 for(const r of rings)r.position.set(site.x,sea+.014,site.z)
 wash.visible=false
 root.add(pile,base,contact,...rings,wash)
 return {site,city,base,body,head,feet,wings,contact,pile,rings,wash,
  mode:'new',yaw:1.66,age:0,phase:city*1.372,look:0,aim:0,next:0,groom:-5,
  washAge:9,beat:0,turn:0,random:Bay.test?Bay.rng(437+city):Math.random}
}
// Project the actual deformed mesh, including each moving primary, along the
// scene's sun vector. One dynamic stream per bird is shared by both receivers.
// The world's cached shadow map can stay still when the camera is stationary.
const noon=V(-34,51,27),point=V()
// The full projection is lit by the sun. Ambient occlusion belongs at
// a foot or post and survives cloudy weather, unlike the distant silhouette.
const viewport=new T.Vector4(),unproject=new T.Matrix4()
function sunlight(){
 const c=Bay.Climate
 return c?.sunVisibility??((1-(c?.night||0))*(1-.85*(c?.rain||0)))
}
// The toon figure consists of many overlapping solids. Give all faces at a
// given pixel the exact same depth, so blending happens once even on a wing.
// Sample the cached town shadow to avoid doubling the shade under an eave.
const cloudFilter=Bay.Climate?.cloudLight||'float ycTransmission(vec3 p){return 1.;}\n'
const shadePixel=cloudFilter+`
 #include <packing>
 varying vec2 at;
 varying float density;
 uniform vec3 plane,rim;
 uniform mat4 solar;
 uniform vec2 texel;
 uniform sampler2D depths;
 uniform float level;
 void main(){
  if(rim.z>0. && distance(at,rim.xy)>rim.z)discard;
  float opacity=density*ycTransmission(vec3(at.x,level,at.y));
  if(texel.x>0.){
   vec3 p=(solar*vec4(at.x,level+.027,at.y,1.)).xyz;
   if(all(greaterThan(p,vec3(.001)))&&all(lessThan(p,vec3(.999)))){
    vec2 d=texel*.52;
    float z=p.z-.00012;
    opacity*=.25*(step(z,unpackRGBAToDepth(texture2D(depths,p.xy+d)))+
                 step(z,unpackRGBAToDepth(texture2D(depths,p.xy-d)))+
                 step(z,unpackRGBAToDepth(texture2D(depths,p.xy+vec2(d.x,-d.y))))+
                 step(z,unpackRGBAToDepth(texture2D(depths,p.xy-vec2(d.x,-d.y)))));
   }
  }
  if(opacity<.005)discard;
  gl_FragDepth=dot(plane,vec3(gl_FragCoord.xy,1.));
  gl_FragColor=vec4(.011,.018,.024,opacity);
  #include <colorspace_fragment>
 }`
function receiverMesh(g,y,uniforms,vertexShader,label){
 const u={level:{value:y},plane:{value:V()},rim:{value:V()},solar:{value:new T.Matrix4()},
  slope:{value:new T.Vector2()},texel:{value:new T.Vector2()},depths:{value:null},...uniforms}
 const climate=Bay.Climate?.uniforms
 if(climate){u.ycLayer=climate.ycLayer;u.ycClouds=climate.ycClouds}
 const mat=new T.ShaderMaterial({side:T.DoubleSide,transparent:true,depthWrite:true,depthFunc:T.LessDepth,
  forceSinglePass:true,uniforms:u,vertexShader,fragmentShader:shadePixel})
 const mesh=new T.Mesh(g,mat)
 mesh.name=label;mesh.visible=false;mesh.frustumCulled=false;mesh.renderOrder=10
 mesh.onBeforeRender=(renderer,scene,camera)=>{
  const w=renderer.getCurrentViewport(viewport)
  const e=unproject.multiplyMatrices(camera.matrixWorld,camera.projectionMatrixInverse).elements
  const a=-e[1]/(e[9]*w.z),b=-e[5]/(e[9]*w.w)
  u.plane.value.set(a,b,.5+.5*(y-e[13]+e[1]+e[5])/e[9]-a*w.x-b*w.y)
  const light=view.sun,m=light?.shadow,texture=light?.castShadow&&m?.map?.texture
  if(texture){
   u.solar.value.copy(m.matrix);u.texel.value.set(1/m.mapSize.x,1/m.mapSize.y);u.depths.value=texture
  }else{u.texel.value.set(0,0);u.depths.value=null}
 }
 root.add(mesh);return mesh
}
function silhouette(b){
 const meshes=[b.body,b.head,...b.wings,b.feet],g=new T.BufferGeometry(),ix=[]
 let count=0
 for(const m of meshes){
  for(const i of m.geometry.index.array)ix.push(i+count)
  count+=m.geometry.attributes.position.count
 }
 const p=new T.BufferAttribute(new Float32Array(count*3),3).setUsage(T.DynamicDrawUsage)
 g.setAttribute('position',p);g.setIndex(ix)
 const {x,z,h}=b.site
 function receiver(y,r){
  return receiverMesh(g,y,{amount:{value:0},rim:{value:V(x,z,r)}},`
   uniform vec2 slope;
   uniform float level,amount;
   varying vec2 at;
   varying float density;
   void main(){
    at=position.xz-(position.y-level)*slope;
    density=amount;
    gl_Position=projectionMatrix*viewMatrix*vec4(at.x,level,at.y,1.);
   }`,r?'桩顶鸽影':'水上鸽影')
 }
 return {meshes,g,p,water:receiver(sea+.005,0),top:b.pile?receiver(h+.0035,[.28,.256,.294,.267][b.city]):null}
}
// The dove rig uses packed XYZ positions and two absolute wing poses.
// Read them once per part, applying the same morph deltas and affine world
// transform as the visible meshes. Both receivers share this vertex stream.
function projectPart(mesh,out,at){
 const g=mesh.geometry,src=g.attributes.position.array,m=mesh.matrixWorld.elements
 const poses=g.morphAttributes.position,weights=mesh.morphTargetInfluences
 const fold=poses?.[0].array,flex=poses?.[1].array
 const a=weights?.[0],b=weights?.[1]
 for(let i=0;i<src.length;i+=3){
  let x=src[i],y=src[i+1],z=src[i+2]
  if(fold){
   x+=(fold[i]-x)*a+(flex[i]-x)*b
   y+=(fold[i+1]-y)*a+(flex[i+1]-y)*b
   z+=(fold[i+2]-z)*a+(flex[i+2]-z)*b
  }
  out[at++]=m[0]*x+m[4]*y+m[8]*z+m[12]
  out[at++]=m[1]*x+m[5]*y+m[9]*z+m[13]
  out[at++]=m[2]*x+m[6]*y+m[10]*z+m[14]
 }
 return at
}
function projectShadow(b,wide){
 const {meshes,g,p,water,top}=b.shadow
 const sun=Bay.Climate?.sunOffset||noon,strength=sunlight()
 const {x,y,z}=b.base.position,dx=sun.x/max(1,sun.y-1),dz=sun.z/max(1,sun.y-1)
 const active=!wide&&strength>.021&&b.mode!=='away'&&b.mode!=='new'
 water.visible=active&&inFrame(point.set(x-dx*(y-sea),sea,z-dz*(y-sea)),2.5)
 if(top)top.visible=active&&b.pile.visible&&hypot(x-b.site.x,z-b.site.z)<2.6
 if(!water.visible&&!top?.visible)return
 const light=water.material.uniforms
 light.slope.value.set(dx,dz);light.amount.value=strength*mix(.44,.16,smooth(0,9,y-sea))
 if(top){top.material.uniforms.slope.value.set(dx,dz);top.material.uniforms.amount.value=.56*strength}
 b.base.updateMatrixWorld(true)
 let at=0,n=0
 for(const m of meshes){
  if(!m.visible)break // feet are last
  at=projectPart(m,p.array,at)
  n+=m.geometry.index.count
 }
 g.setDrawRange(0,n);p.needsUpdate=true
}
// Anji: the second dove keeps going when its neighbour brakes for the post.
// A different wing cadence and the brief glide keep them out of lockstep.
let companion
function pair(b,dir){
 const f=b.f,c=companion
 c.mode='pass';c.dir=dir;c.age=0;c.speed=f.speed;c.phase=b.random()*TAU
 c.until=f.until;c.beat=1.72;c.rate=b.rate*.94
 c.lag=2.48+b.random()*.85
}
function pass(dt,wide,fixed){
 const c=companion
 if(c.mode!=='pass')return
 c.age+=dt
 const s=c.speed*(c.age-c.until+.34)
 const x=c.site.x+c.dir*(s-c.lag),z=76.18+.016*s*s/(1+.008*s*s)+.31*sin(s*.28+c.phase)
 const y=1.21+.095*abs(s+3)+.25*sin(s*.27+c.phase)
 c.base.position.set(x,y,z)
 c.yaw=c.dir*(1.57-.116*sin(.29*s+c.phase));c.beat+=dt*c.rate
 const glide=smooth(-7,-4,s)*(1-smooth(-2,1,s))
 plumagePose(c,1,.16+(.86-.75*glide)*sin(c.beat),1,s< -3?.18:.06,.008*cos(c.beat),.11*cos(.26*s))
 c.base.visible=inFrame(c.base.position,1.5)
 if(fixed||s>8&&!inFrame(c.base.position,6)||s>79){
  c.mode='away';c.base.visible=false
 }
 projectShadow(c,wide)
}
// Flight is parameterised by distance from the perch. A short acceleration
// phase reverses into a flare on arrival. The paths never close on themselves.
const probe=V(),tangent=V(),ahead=V()
function inFrame(p,margin){
 probe.copy(p).project(view.camera)
 return abs(probe.x)<1+2*margin/view.w&&abs(probe.y)<1+2*margin/view.h
}
function route(b,out){
 const {site:s,random:r}=b
 const first=b.city===0&&!out&&!b.visited
 const lane=s.lanes[first?(view.w<29?1:0):(r()<.5?0:1)],drift=(r()-.5)*.68
 const speed=7.7+2.3*r(),p=[V(s.x,s.h,s.z)]
 for(let j=0;j<lane.length;j++){
  const [x,y,z]=lane[j]
  // Clear the gunwales before gliding down, and stay low only over open water.
  const low=out&&(j===2||j===1&&b.city!==1)
  p.push(V(x+drift*.47,low?-.31+.16*r():y+(.28*r()-.09)*(j+1),z+drift))
 }
 const curve=new T.CatmullRomCurve3(p)
 const length=curve.getLength()
 // Start a little beyond the frame. Camera changes can't make a bird spring
 // up beside its perch or disappear at the edge of the first screen.
 let distance=0
 while(distance<length&&inFrame(curve.getPointAt(distance/length,ahead),3.7))distance+=1
 const until=min(length,distance+1.8)/speed+.34
 b.f={curve,speed,until,length,out,skim:false}
 b.age=0;b.mode=out?'push':'in';b.turn=b.yaw
 curve.getTangent(0,tangent);b.target=atan2(tangent.x,tangent.z)
 b.rate=TAU*(4.26+r()*.76)
 if(!out){
  if(first||b.city===0&&r()<.45)pair(b,lane===s.lanes[0]?1:-1)
  b.visited=true
 }
}
function settle(b,landed){
 b.age=0;b.mode='rest';b.f=null;b.landed=landed
 b.groom=-5;b.next=.54+b.random();b.wait=16+b.random()*30
 b.face=b.random()<.58?1.76:-.56
 if(!landed)b.yaw=b.face
}
function plumagePose(b,spread,stroke,tuck,pitch,lift,bank){
 const {body,head,feet,wings,base}=b
 base.rotation.y=b.yaw
 body.rotation.set(pitch,0,bank,'ZXY')
 body.position.set(0,.096*(1-cos(pitch))+lift,-.096*sin(pitch))
 // Only the legs retract. When planted their lowest toe is exactly at y=0.
 feet.position.set(0,-parts.toe+.067*tuck,-.044*tuck)
 feet.rotation.x=-.94*tuck;feet.visible=tuck<.93
 for(let k=0;k<2;k++){
  const w=wings[k]
  w.rotation.z=(k?1:-1)*stroke
  w.morphTargetInfluences[0]=1-spread
  w.morphTargetInfluences[1]=max(0,cos(b.beat))*spread*.81
 }
 head.position.set(0,.174,.067+.013*tuck)
 head.rotation.set(-.76*pitch,0,-.58*bank,'YXZ')
}
function fly(b,dt){
 const {curve,length,out,until,speed}=b.f,age=b.age
 if(age>=until){
  if(out){b.mode='away';b.age=0;b.wait=6+b.random()*22;b.f=null}
  else settle(b,true)
  return
 }
 const t=out?age:until-age,d=speed*(t<.68?t*t/1.36:t-.34),u=min(1,d/length)
 curve.getPointAt(u,b.base.position);curve.getTangentAt(u,tangent)
 curve.getTangentAt(min(1,u+1.46/length),ahead)
 b.yaw=atan2(tangent.x,tangent.z)+(out?0:PI)
 const bank=wrap(atan2(tangent.x,tangent.z)-atan2(ahead.x,ahead.z))
 const flare=1-smooth(.05,.72,t),tuck=smooth(.14,.53,t)
 const skim=1-smooth(.16,1.25,b.base.position.y)
 const glide=max(skim,.92*smooth(1.2,1.69,t)*(1-smooth(2.16,2.49,t)))
 b.beat+=dt*b.rate*(1+.14*flare)
 const spread=.56+.44*smooth(0,.21,t)
 const stroke=mix(.16+(.86-.73*glide)*sin(b.beat),.59,1-smooth(0,.19,t))
 const pitch=-.26*flare+(.12-(out?1:-1)*tangent.y*.68)*(1-flare)
 plumagePose(b,spread,stroke,tuck,pitch,.009*cos(b.beat)*tuck*(1-glide),max(-.4,min(.4,bank))*tuck)
 if(out&&!b.f.skim&&skim>.89){
  b.f.skim=true;b.washAge=0;b.wash.position.copy(b.base.position);b.wash.position.y=sea+.014
 }
}
function perch(b,dt,quiet,fixed,near){
 const {age,site:s,head,random:r}=b,push=b.mode==='push'
 const t=fixed?0:now+b.phase
 b.base.position.set(s.x,s.h,s.z)
 if(!push&&!fixed){
  if(age>b.next){
   b.aim=(r()-.5)*(quiet?.43:1.87)
   b.next=age+(quiet?3:.36)+r()*1.81
   if(!quiet&&age>2&&age-b.groom>5&&r()<.32)b.groom=age
  }
  const a=smooth(.55,1.16,age)
  if(b.landed&&a>0)b.yaw+=wrap(b.face-b.yaw)*(1-exp(-dt*6*a))
  if(age>.48&&!quiet&&(near||age>b.wait))route(b,true)
 }
 const fold=b.landed&&!push?1-smooth(0,.32,age):0
 const launch=push?smooth(0,.33,age):0
 if(push)b.yaw=b.turn+wrap(b.target-b.turn)*smooth(0,.27,age)
 const g=quiet||push||fixed?-1:age-b.groom
 const preen=smooth(0,.36,g)*(1-smooth(1,1.39,g))
 const dip=preen*(.5+.5*sin(14*g))
 const bounce=push?sin(PI*launch):b.landed?sin(min(1,age/.29)*PI):0
 const pitch=-.26*(fold+launch)+.18*preen+.12*bounce
 const lift=-.012*bounce-.008*preen+.0023*sin(3.8*t)
 plumagePose(b,.56*(launch+fold),.59*(launch+fold),0,pitch,lift,0)
 b.look+=wrap(b.aim-b.look)*(1-exp(-11*dt))
 head.rotation.y=mix(b.look,(b.face>0?-1:1)*(2.17+.22*dip),preen)*(1-launch-fold)
 head.rotation.x+=preen*(.5+.36*dip)+.074*sin(t*3.12)+(quiet?.24:0)
 head.rotation.z+=.148*sin(2.39*t)+.27*preen
 head.position.x+=(b.face>0?-.023:.023)*preen
 head.position.y-=.018*dip+(quiet?.008:0)
 if(push&&age>=.33){b.mode='out';b.age=0}
}
function water(b,dt,quiet,fixed){
 const q=(fixed?0:now)*(.259+.024*b.city)+b.phase
 for(let j=0;j<2;j++){
  const ring=b.rings[j],a=(q+j*.5)%1
  const r=.34+.99*a
  ring.scale.set(r,1,r*.939);ring.rotation.y=b.phase+j*2.4+.28*sin(q)
  ring.material.opacity=(quiet?.16:.39)*sin(PI*a)
 }
 b.washAge+=dt
 b.wash.visible=!fixed&&b.washAge<1.08
 if(b.wash.visible){
  const a=b.washAge/1.08
  b.wash.scale.setScalar(.18+.94*a);b.wash.material.opacity=.37*sin(a*PI)
 }
}
// Blender 5.3 | local indexed panels, lossless colour and bone pivots.
Bay.Cast.ingest({"pie/body":[343,614,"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",[0,0,0]],"pie/head":[274,508,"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",[0,0.209,0.063]],"pie/tail":[115,210,"H4sIAAAAAAAA/x2We0yV5x3Hv0cOIAcUEFAUvHGxskPxCmpFDiJF5SKIUBGhKuIF0YNiZJuzEC9h6daSiP8tvZjYNFlWl8wlW7o2zUSX7o8u3dY161pT00QFylJrJ0c9l/e3zzn55ffJ93nyvN/39z7P8z7vK0lvhO18oOjkMalL74RtyIOOs2w1hh4Mj88vrY+zTrWExs+F0DO1VMHwkEIFNbVJ9pVtc25eNvo9tkQNzi1/GjrVtUaHIr4Ts9Fpru9sX6TyShidLp+GQxddU4VbazNcrfooVHY6gf5MlSjeuelPKnhxW6YrTe+H1o08pj9LkyZn7PKT4tY9y7VHT0JjfW7GFClDP4TGRv9Hv1df22ZNBV5ZVtuwQj/SDaesP5X6V2iDRoJlI49ielBXgmWn3TF9z95zyl4PRzX36o4MycO9VppPI6ELrsc811pXpVJDA+5/0r9RmWq08bPZBTXbN+pTq7WJi27uu9HuWlvEOR9gTDkV7I9oKOpTpRP6w7MB99/xr9K0vWoD4ZV5HW21lqYbodKR/zKm1lr1R57dQdcpVW+GfaNPGF+nFl0L+/xJ6HoF7G3nvM3MKvbVW5wGnIuWRW1NlsE83ByNzkmTVSo+5Hf/mTFNtkdh5ieJ/ma7bUds4lIS/rssScft27O5md6KDvvctuhpYHBuSVWXmjUjwlozvkvfWzCs8wF0t5XI44z5Z8X0pMUz/2H0YevWB8+mPBfRR1mv94KTww9i+rR+F5x4JYg+plW6yt5QXmfbMXXr/WfTngv092mJtrC+idTQp69sE57T1HZGnzPr9wPnsko2D3Df68Hx4QnG/9hO6wae0fsOyqvk8CXXPZ5xSAt1h/VNp39IX9i/WUdDD9t31hLxXfkBz5/bGu2JVJ5wc69fWLrMWdefEtOfWJDxQcb8UlP2tvWH1zOfrylJx+zB2flZxRWv6bZ12/ileMaMqkanwjf7XFx7hXekN3xr9Hv637LovCk2b29ZdN4sNm9XWd8K54Kl5nXsvhodw156xDxcU4Hy2c/RvXpNPSpi3eOj2j61OvZSAvody1STTZ5dwB57F58W9mSA533Xvma9pgOD7O3f2Df2a/ZSCf3XtUXuiM+fzLW/lWNOuHI0Ov9/sgItDpWNPER/YD0q5F4u9Ie2TD/hfZlmX31o5fo4MuZPjuleDbJnEmP6iY1Fxi4/Q3+k3eoKDrj/wbW3HK8WhM+7nvLstxXd505sn/9F0f2v2P7/2HarM9jv/ivz+TfOhxnUH4/+TOlKtNL+TMb8S5+Yy8pen4H+Ut/Y780frswqrryjbNWHvh2+R/8ddao5NHHuCfquLdR/WLtZvO937Qv7jLULUc991etM8KnnAmMeONKZ8M3RZzFdo5+Fx/qS0RN2Ts7TR54LPMuEjVuVHgUG8w90TDKbzJU/Ac9Jc+wp7900nlNOvX4avO+5xLUPbbHW2sTZbNbxIeNTghPDE/g8tFeVHt2TMf2llUTPAfRj3k0/657C8047AbvuXLJcfII2Zb9ivVbQv5Gad2gjWUHsUBEs0nNEkU7BU4onTqkNtukQ0aZe2KsZRK8KYaEWEYU4LSKjjuXaBDfhtwMuh8vxK4IJMAG/U/AwPIxfG4yDcfj1wsVwMX6FsByW47UA3wrl4FaOrqCyHNw2oZ+jshzclqPjqSwHtwT0ISrLwe0wegaV5eAWh16EUw4ui3VMbvXDfh0k+tUAG1RLNCgf5ut5Il9z4VzelQJYAktURpRoL9yrncRenHaSUccevlRusp/oUh2sw68BFsNi/PLhMrgMv7lwHVyHXwlshs347YU9sAevF/E9qGrcetAHqawaty50LZVV41aHfp7KqnErRhdQWTVuy9BlVFaN2zr0TpyqcWnm1FvFibWEzCQW6ig8qj7iKKdLH/kSUaOtcKt2EVt1BB7hG3IC5sJczSFycZpDRh2X8latIhcS6ToOj+N3FLbAFvxqYCtsxW8r9EM/fkdgBszALxcuhUvxEr6ZcuG2FJ1JZS7c0tF9VObC7Tj6JSpz4daC3kVlLtxa0SeozIWbHz0HJxcuGWpSB1/7JvIFwqc0mKb5RJpOwpOaRZzk9J1FphJJWg1XawWxmhNoBbmN2I3TNjLq2MhXvYP0ERs4OXxkGpGtZJiM30k4G87GLwmuhCvxWw23w+347YaNsBEvL74v8N+wgZYXNR+dTcuLmoVOpuVFpaJn0/Kiov8ZK2l5UdvQ22l5UU3oRlozlaV9cJ9eJvapFJZydm6GeTBPa4k8rYfrOcu3wG7Yrf1Et+bBeUoh5uGUQkYdEzkds8h9RKcqYSV+pXANXINfHqyCVfithwfgAfy6oQd68JsHE2EiXu34vsx/VSetdtRmdCWtdtRa9Bpa7agt6Cpa7aj96AO02lEpaA+tdtRMdCKt/wPWC1jQUAoAAA==",[0,0.147,-0.09]],"pie/feet":[168,136,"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",[0,0,0]],"pie/wing-1":[455,846,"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",[-0.04,0.162,0.026]],"pie/wing1":[455,846,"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",[0.04,0.162,0.026]]});


// Street magpies. Six articulated Blender parts share one near-view draw.
// Both ends of a short flight are real surfaces. A wire follows the same
// 28 chords as the baked cables, including the two cross-arm bearings.
const magpies=[],countLimit=5
let birds,shadeBatch,bones,perches,flightShadow
const amounts=new Float32Array(countLimit)
const gauge=.0145,rail=1.1065*1.625
function wire(index,t,k=1){
 const [,x,z,a,X,Z,A,h,sag]=Bay.garden.ways.lines[index]
 const u=Math.floor(28*t)/28,v=u+1/28
 const y=h-4*sag*mix(u*(1-u),v*(1-v),(t-u)*28)+gauge
 const p=V(mix(x,X,t)+k*.474*mix(sin(a),sin(A),t),y,mix(z,Z,t)+k*.474*mix(cos(a),cos(A),t))
 // The line must run across both claws, not parallel to the beak.
 p.wireYaw=atan2(z-Z+k*.474*(cos(a)-cos(A)),X-x+k*.474*(sin(A)-sin(a)))
 return p
}
function streetFlock(){
 if(!Bay.Cast.library.has('pie/body')||!Bay.garden?.ways?.lines)return
 const pieces=['body','head','tail','feet','wing-1','wing1'].map(s=>Bay.Cast.library.get('pie/'+s))
 perches=pieces.map(g=>V(...g.userData.pivot))
 const joints=[],pos=[],fold=[],norm=[],color=[],indices=[]
 for(const [j,g] of pieces.entries()){
  const {position:p,normal:n,color:c}=g.attributes,offset=joints.length
  for(const i of g.index.array)indices.push(i+offset)
  for(let i=0;i<p.count;i++){
   const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
   pos.push(x,y,z);joints.push(j)
   if(j<4)fold.push(x,y,z)
   else{
    const t=abs(x)/.29,side=j===4?-1:1
    fold.push(side*(.015+.92*y-.043*t*t),-.014+.62*z+.021*t,-.58*abs(x)+.12*z)
   }
  }
  norm.push(...n.array);color.push(...c.array)
 }
 const attr=(a,n=3)=>new T.Float32BufferAttribute(a,n)
 const g=new T.InstancedBufferGeometry()
 g.setIndex(indices);g.setAttribute('position',attr(fold));g.computeVertexNormals()
 g.setAttribute('foldNormal',g.attributes.normal)
 g.setAttribute('foldPosition',g.attributes.position);g.setAttribute('joint',attr(joints,1))
 g.setAttribute('position',attr(pos));g.setAttribute('normal',attr(norm));g.setAttribute('color',attr(color))
 bones=Array.from({length:countLimit*6},()=>new T.Matrix4())
 const open=new Float32Array(countLimit)
 const plumage=new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true})
 plumage.onBeforeCompile=s=>{
  s.uniforms.pieJoints={value:bones};s.uniforms.pieFlight={value:open}
  s.vertexShader=`
    attribute vec3 foldNormal,foldPosition;
    attribute float joint;
    uniform mat4 pieJoints[${bones.length}];
    uniform float pieFlight[${countLimit}];
  `+s.vertexShader.replace('#include <beginnormal_vertex>',`
    mat4 pose=pieJoints[gl_InstanceID*6+int(joint+.5)];
    float spread=pieFlight[gl_InstanceID];
    vec3 objectNormal=mat3(pose)*mix(foldNormal,normal,spread);
  `).replace('#include <begin_vertex>',`
    vec3 transformed=(pose*vec4(mix(foldPosition,position,spread),1.)).xyz;
  `)
 }
 plumage.customProgramCacheKey=()=>'bay-magpie-1'
 Bay.Climate?.accent?.(plumage)
 birds=new T.Mesh(g,plumage);birds.name='檐下与桥栏 · 喜鹊';birds.userData.open=open
 birds.frustumCulled=false;birds.receiveShadow=true;birds.visible=false
 // The same six joint matrices drive the lit mesh and its moving wing tips.
 // Do not put this motion in the static, lazily refreshed world shadow map.
 flightShadow=receiverMesh(g,.006,{
  pieJoints:{value:bones},pieFlight:{value:open},amount:{value:amounts}
 },`
  attribute vec3 foldPosition;
  attribute float joint;
  uniform mat4 pieJoints[${bones.length}];
  uniform float pieFlight[${countLimit}],amount[${countLimit}],level;
  uniform vec2 slope;
  varying vec2 at;
  varying float density;
  void main(){
   density=amount[gl_InstanceID];
   if(density<.005){gl_Position=vec4(2.,2.,2.,1.);return;}
   mat4 pose=pieJoints[gl_InstanceID*6+int(joint+.5)];
   vec3 q=(pose*vec4(mix(foldPosition,position,pieFlight[gl_InstanceID]),1.)).xyz;
   at=q.xz-(q.y-level)*slope;
   gl_Position=projectionMatrix*viewMatrix*vec4(at.x,level,at.y,1.);
  }`,'喜鹊 · 日照投影')
 const spots=new T.BufferGeometry(),uv=[],ix=[]
 for(let j=0;j<countLimit;j++){
  const k=j*4
  uv.push(0,0,1,0,1,1,0,1);ix.push(k,k+1,k+2,k,k+2,k+3)
 }
 spots.setIndex(ix);spots.setAttribute('uv',attr(uv,2))
 for(const [name,n] of [['position',3],['color',4]])spots.setAttribute(name,new T.BufferAttribute(new Float32Array(countLimit*4*n),n).setUsage(T.DynamicDrawUsage))
 shadeBatch=new T.Mesh(spots,new T.MeshBasicMaterial({map:ModelKit.blob,vertexColors:true,transparent:true,depthWrite:false,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-.093,polygonOffsetUnits:-64}))
 shadeBatch.material.forceSinglePass=true;shadeBatch.frustumCulled=false;shadeBatch.visible=false;shadeBatch.name='喜鹊 · 落地影'
 root.add(birds,shadeBatch)
 // No road, wire, pedestrian, perch or perch shadow is a navigation target.
 function visit(city,a,b,yaw,scale,high=false){
  const i=magpies.length,random=Bay.rng(971+177*i)
  magpies.push({city,points:[a,b],yaw,scale,pos:V(),random,high,seen:false,land:-2,
   phase:random()*TAU,id:i,look:0,turn:0,next:0,groom:-4,feed:-5,hop:-2,f:0,leg:0})
 }
 visit(0,V(-8.71,0,61.21),wire(0,.723),-1.17,2.16)
 visit(0,wire(0,.365),wire(0,.526),1.26,2.05,true)
 visit(1,V(48.21,0,42.17),wire(3,.70,-1),-1.08,2.16)
 visit(1,wire(3,.198,-1),wire(3,.4,-1),1.45,1.98,true)
 visit(1,V(75.298,rail,46.16),V(78.702,rail,50.98),-.87,2.08)
 visit(1,V(23.12,0,-12.39),V(22.87,0,-15.14),-1.27,2.12)
 visit(1,V(.99,1.61,22.36),V(3.55,0,18.95),2.16,2.02)
 visit(1,V(114.3,0,43.38),wire(4,.56,-1),-1.11,2.12)
 visit(2,V(119.68,0,-6.37),wire(6,.505,-1),-1.29,2.2)
 visit(2,V(143.74,0,-17.94),V(135.88,0,-17.76),-1.02,2.14)
 visit(3,V(170.63,0,56.41),wire(8,.148,-1),-.93,2.13)
 visit(3,V(183.47,0,53.44),wire(8,.474,-1),2.01,2.04)
 visit(3,V(214.76,0,65.83),wire(9,.465,1),-1.24,2.12)
}
const boneLocal=new T.Matrix4(),turnLocal=new T.Euler(),basePose=new T.Matrix4(),adjust=V()
let marks=0
function footprint(x,z,a,w,d,alpha){
 if(alpha<.019)return
 const {position:p,color:c}=shadeBatch.geometry.attributes,u=cos(a),v=sin(a)
 for(let j=0;j<4;j++){
  const X=j===1||j===2?w:-w,Z=j<2?-d:d,i=marks*4+j
  p.setXYZ(i,x+u*X+v*Z,.006,z-v*X+u*Z)
  c.setXYZW(i,.036,.031,.033,alpha)
 }
 marks++
}
function hazard(q,p,r){
 if(q.y>3)return false
 if(hypot(p.x-q.x,p.z-q.z)<r+min(8,(p.speed||0)*.48))return true
 if(q.y>1)return false
 for(const c of Bay.Traffic?.cars||[]){
  const dx=q.x-c.x,dz=q.z-c.z
  if(abs(dx)>18||abs(dz)>18)continue
  const along=dx*c.u+dz*c.v
  if(abs(dx*c.v-dz*c.u)<2.23&&along>-c.L-.5&&along<c.L+1.25+.79*c.speed)return true
 }
 for(const c of Bay.Life?.locals||[]){
  if(!c.root?.visible)continue
  const a=c.root.position
  if(abs(a.x-q.x)<1.8&&abs(a.z-q.z)<1.8)return true
 }
 for(const c of Bay.Life?.birds||[]){
  const a=c.root.position
  if(a.y<1&&abs(a.x-q.x)<.73&&abs(a.z-q.z)<.73)return true
 }
 return false
}
function landingAngle(b,i){
 const yaw=b.facing*(i?-1:1),line=b.points[i].wireYaw
 return line==null?yaw:line+(cos(yaw-line)<0?PI:0)
}
function restAt(b,i){
 b.at=i;b.f=0;b.pos.copy(b.points[i]);b.yaw=landingAngle(b,i)
 b.leave=now+10+b.random()*16
 b.hop=-3;b.groom=-3;b.feed=-3;b.hopTo=null
}
function takeOff(b){
 const q=b.points[1-b.at],d=b.pos.distanceTo(q)
 b.from.copy(b.pos);b.before=b.yaw
 b.heading=atan2(q.x-b.pos.x,q.z-b.pos.z)
 b.duration=.65+d*.085;b.f=.0001;b.arc=min(5.9,2.58+d*.322)
}
function sing(b,dt,p,quiet,fixed,slot){
 const {pos,points,random:r}=b
 if(!b.from){b.facing=b.yaw;b.from=V()}
 if(!b.seen||fixed!==b.fixed){
  const high=points[1].y>points[0].y?1:0
  const far=points[0].distanceToSquared(adjust.set(p.x,0,p.z))<points[1].distanceToSquared(adjust)?1:0
  restAt(b,fixed||quiet?(points[high].y>0?high:far):hazard(points[0],p,2.67)?1:0)
  b.seen=true;b.fixed=fixed
 }
 let tilt=0,bank=0,lift=0,tuck=0,stroke=0,spread=0,turn=0,nod=0,roll=0,tail=0
 const t=(fixed?0:now)+b.phase
 if(!fixed&&!b.f){
  const other=1-b.at,threat=hazard(pos,p,2.69)
  if((threat||quiet&&points[other].y>pos.y||!quiet&&now>b.leave)&&!hazard(points[other],p,3.31)){
   takeOff(b)
  }else if(now>b.next){
   b.turn=(r()-.5)*(quiet?.66:2.37)
   b.next=now+(quiet?2.5:1.04)+r()*2.541
   const s=r()
   if(!quiet&&s<.32&&pos.y<.02)b.feed=now
   else if(!quiet&&s<.55&&now-b.groom>6.6)b.groom=now
   else if(!quiet&&pos.y<.02&&now-b.hop>2.3){
    b.hop=now;b.origin=pos.clone()
    const goal=points[b.at],side=pos.z===goal.z?1:-1
    b.hopTo=side===1?V(goal.x+.428*sin(b.yaw),0,goal.z+.428*cos(b.yaw)):goal
    b.hopAngle=atan2(b.hopTo.x-pos.x,b.hopTo.z-pos.z)
    b.hopStart=b.yaw
   }
  }
 }
 if(b.f){
  b.f+=dt
  const dest=points[1-b.at],u=min(1,max(0,(b.f-.097)/b.duration))
  const v=smooth(0,1,u),rise=4*u*(1-u),edge=min(u,1-u)
  const flare=smooth(.65,.99,u),turnIn=smooth(0,.224,b.f)
  const angle=b.before+wrap(b.heading-b.before)*turnIn
  const yaw=landingAngle(b,1-b.at)
  b.yaw=angle+wrap(yaw-angle)*smooth(.68,1,u)
  pos.lerpVectors(b.from,dest,v)
  pos.y+=rise*b.arc
  const bend=sin(PI*v)*.58*(b.id%2?1:-1)
  pos.x+=bend*cos(b.heading);pos.z-=bend*sin(b.heading)
  tuck=smooth(.022,.164,edge)
  spread=smooth(0,.21,b.f)*(1-smooth(.944,1,u))
  const glide=.73*smooth(.28,.42,u)*(1-smooth(.60,.78,u))
  stroke=spread*(.29+(1-glide)*.936*sin(b.f*TAU*5.35-.656))
  tilt=(-.28+.46*v-.486*flare)*smooth(0,.116,b.f)*(1-smooth(.915,1,u))
  bank=.21*sin(TAU*v)*rise
  tail=.158*sin(PI*u)-.162*flare*(1-smooth(.915,1,u))
  if(u===1){restAt(b,1-b.at);b.land=now}
 }else{
  const q=now-b.feed,g=now-b.groom
  const peck=quiet||fixed?0:smooth(0,.128,q)*(1-smooth(.18,.337,q))+.86*smooth(.404,.524,q)*(1-smooth(.56,.721,q))
  const preen=quiet||fixed?0:smooth(0,.29,g)*(1-smooth(.91,1.239,g))
  const hop=fixed?2:(now-b.hop)/.234
  if(hop<=1&&b.hopTo){
   const v=smooth(.16,.94,hop)
   pos.lerpVectors(b.origin,b.hopTo,v);pos.y+=.193*4*v*(1-v)
   b.yaw=b.hopStart+wrap(b.hopAngle-b.hopStart)*smooth(0,.6,hop)
   tail=.37*sin(PI*v)
  }
  const bob=fixed?0:sin(PI*smooth(0,.263,now-b.land))
  const breath=fixed?0:sin(3.742*t)
  b.look+=wrap((fixed?0:b.turn)-b.look)*(1-exp(-16*dt))
  tilt=.75*peck+.141*preen+.074*bob
  lift=.0026*breath-.011*bob-.014*peck
  turn=(fixed?0:b.look)*(1-peck)*(1-preen)+preen*(2.12+.16*sin(g*14))*(b.id%2?1:-1)
  nod=.543*peck+.42*preen+.19*preen*sin(g*15)+.044*breath+(quiet?.24:0)
  roll=.182*sin(t*1.683)+preen*.26
  tail+=.07+(.039+.047*cos(t*.648))*sin(t*2.47)-.35*peck
 }
 const id=slot*6
 basePose.makeRotationY(b.yaw).scale(adjust.setScalar(b.scale)).setPosition(pos)
 const torso=bones[id].makeRotationFromEuler(turnLocal.set(tilt,0,bank,'ZXY'))
 torso.setPosition(0,lift+.117*(1-cos(tilt)),-.117*sin(tilt)).premultiply(basePose)
 for(let j=1;j<6;j++){
  let m=bones[id+j]
  if(j===1)turnLocal.set(nod-.54*tilt*(b.f?1:0),turn,roll,'YXZ')
  else if(j===2)turnLocal.set(tail,0,0)
  else if(j===3)turnLocal.set(-.922*tuck,0,0)
  else turnLocal.set(0,0,j===4?-stroke:stroke)
  const a=perches[j]
  m.makeRotationFromEuler(turnLocal)
  if(j===3)m.setPosition(0,.088*tuck,-.052*tuck).premultiply(basePose)
  else m.setPosition(a).premultiply(torso)
 }
 birds.userData.open[slot]=spread
 if(!inFrame(pos,1.22))return false
 const sun=Bay.Climate?.sunOffset||noon
 const sx=sun.x/max(1,sun.y-1),sz=sun.z/max(1,sun.y-1)
 flightShadow.material.uniforms.slope.value.set(sx,sz)
 // These short flights either stay on land or cross the west-lake footbridge.
 // Avoid a false ground receiver over water or raised tea fields.
 const height=pos.y+.266,x=pos.x-sx*height,z=pos.z-sz*height
 const bridge=b.id===4,clear=bridge?abs(x-77)<1.64&&abs(z-48.78)<3.92:
   height<3||Bay.Nav.valid(x,z)&&!Bay.Nav.coastZone({x,z},.56)
 amounts[slot]=clear?sunlight()*.345*(1-smooth(.45,6.1,height)):0
 if(pos.y<.39)footprint(pos.x,pos.z,b.yaw,.194,.276,.34*(1-smooth(.01,.34,pos.y)))
 return true
}
function magpieStep(dt,p,wide,fixed,quiet){
 if(!birds)return
 let count=0
 marks=0;amounts.fill(0)
 const low=O.quality==='low'||O.quality==='auto'&&view.quality===0
 if(!wide&&view.w<74)for(const b of magpies){
  if(b.high&&low||count>=countLimit||!inFrame(b.points[0],1.5)&&!inFrame(b.points[1],1.5)&&!inFrame(b.pos,1.5)){
   b.seen=false;continue
  }
  if(sing(b,dt,p,quiet,fixed,count))count++
 }
 birds.visible=count>0;birds.geometry.instanceCount=count
 flightShadow.visible=count>0&&amounts.some(a=>a>.005)
 shadeBatch.visible=marks>0
 if(marks){
  const g=shadeBatch.geometry
  g.setDrawRange(0,marks*6);g.attributes.position.needsUpdate=g.attributes.color.needsUpdate=true
 }
}


function init(v){
 if(root)return
 view=v;root=new T.Group();root.name='桩上来客';root.visible=false
 v.town.add(root)
 const feet=Bay.Cast.library.get('dove/feet')
 feet.computeBoundingBox()
 parts={body:plumage('body'),head:plumage('head'),toe:feet.boundingBox.min.y,disc:new T.PlaneGeometry(.49,.59)}
 wing=pinions();arcs=crests()
 sites.forEach((s,i)=>visitors.push(bird(s,i)))
 companion=bird({...sites[0],size:2.73},0,true)
 for(const b of [...visitors,companion])b.shadow=silhouette(b)
 streetFlock()
}
function update(dt,p){
 if(!root)return
 root.visible=!S.opening
 if(!root.visible||S.paused)return
 const fixed=!!O.reduced,wide=(view.overview||0)>.5
 if(!fixed)now+=dt
 if(now>checkAt){
  const h=new Date().getHours();localNight=h<6||h>=19;checkAt=now+30
 }
 const mode=Bay.Climate?.timeMode||O.timeMode
 const quiet=(Bay.Climate?.weather||O.weather)==='rain'||mode==='night'||mode==='local'&&localNight
 for(const b of visitors){
  const {site:s,base,pile,contact}=b,dist=hypot(p.x-s.x,p.z-s.z)
  const visible=inFrame(pile.position,3)
  const first=b.mode==='new',near=dist<s.near
  pile.visible=visible
  if(first){
   if(!visible||wide||dist>26){
    base.visible=contact.visible=b.wash.visible=false
    for(const r of b.rings)r.visible=false
    continue
   }
   if(quiet||fixed||near||b.city===2)settle(b,false)
   else{b.mode='away';b.wait=.34+b.random()*1.63}
  }
  if(fixed&&(b.mode!=='rest'||b.landed))settle(b,false)
  if(!wide&&visible&&dist<29&&b.mode==='away'&&!quiet&&!near&&b.age>=b.wait)route(b,false)
  const flying=b.mode==='in'||b.mode==='out',active=!wide||flying||b.mode==='push'
  if(!fixed&&active)b.age+=dt
  if(flying)fly(b,dt)
  if(b.mode==='rest'||b.mode==='push')perch(b,fixed||!active?0:dt,quiet||wide,fixed,near)
  base.visible=b.mode!=='away'&&inFrame(base.position,1.5)
  contact.visible=visible&&base.visible&&(b.mode==='rest'||b.mode==='push')
  for(const r of b.rings)r.visible=visible&&!wide
  if(visible&&!wide||b.wash.visible)water(b,dt,quiet,fixed)
  projectShadow(b,wide)
 }
 pass(dt,wide,fixed)
 magpieStep(dt,p,wide,fixed,quiet)
}
Bay.Aviary={init,update,piles,get waterShadow(){return visitors[0]?.shadow?.water}}
})()
