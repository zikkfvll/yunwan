/* 安吉 · 檐下的竹声与溪边的萤火。All time comes from the town loop. */
(()=>{
'use strict'
const B=window.Bay,T=window.THREE
if(!B||!T||!window.ModelKit)return
const {make,V,materials:{sheet}}=ModelKit,{state:S,settings:O,smooth}=B
const {PI,sin,cos,sqrt,min,max,abs,asin,atan2,hypot,exp}=Math
const radius=.22,tubeR=.051,beadR=.109,contact=tubeR+beadR,cord=.508
const x=4.016,z=3.126,down=V(0,-1,0),dir=V(),wind={},tubes=[],roofs=new WeakMap()
const hub=-.394,hook=-.068,gravity=19.62
const build=(name,fn)=>make(name,m=>m.using(sheet,()=>fn(m)),false)
const point=(x,y,z)=>[x,y,z]
const breeze={x:0,z:0,vx:0,vz:0}
let view,home,chime,head,bead,vane,motes,time=0,nextHit=0,shine=0,seated=0
const debug=B.test?{strikes:0,played:0}:null

// Read the actual downward-facing eave at the fixed hanger, including its LOD.
// A single upward ray per geometry avoids a hanging line in empty air.
function underside(g){
 if(!g)return null
 if(roofs.has(g))return roofs.get(g)
 const mesh=new T.Mesh(g,sheet)
 mesh.updateMatrixWorld()
 const ray=new T.Raycaster(V(x,3.81,z),V(0,1,0),0,1.61)
 // For the fitted, double-sided house pages the hanger is inside both
 // bounds. Use the same local upward ray and intersectTriangle as Three.
 const p=g.attributes.position,ix=g.index,attr=T.BufferAttribute.prototype
 const {origin}=ray.ray
 let y
 if(g.constructor===T.BufferGeometry&&sheet.side===T.DoubleSide&&!g.morphAttributes.position&&
    p?.constructor===T.BufferAttribute&&p.itemSize===3&&!p.normalized&&p.array instanceof Float32Array&&
    p.getX===attr.getX&&p.getY===attr.getY&&p.getZ===attr.getZ&&
    ix?.constructor===T.BufferAttribute&&ix.itemSize===1&&!ix.normalized&&ix.getX===attr.getX&&
    (ix.array instanceof Uint16Array||ix.array instanceof Uint32Array)&&
    p.usage===T.StaticDrawUsage&&ix.usage===T.StaticDrawUsage&&
    g.boundingSphere?.containsPoint(origin)&&g.boundingBox?.containsPoint(origin)&&
    g.drawRange.start===0&&g.drawRange.count>=ix.count&&ix.count===ix.array.length&&
    ix.count%3===0&&p.count*3===p.array.length){
  const pos=p.array,ids=ix.array,a=V(),b=V(),c=V(),hit=V()
  // Only reject faces strictly to one side, retaining shared edges.
  const pad=1e-5,x0=x-pad,x1=x+pad,z0=z-pad,z1=z+pad
  let best=Infinity
  for(let i=0;i<ids.length;i+=3){
   const u=3*ids[i],v=3*ids[i+1],w=3*ids[i+2]
   if(pos[u]<x0&&pos[v]<x0&&pos[w]<x0||pos[u]>x1&&pos[v]>x1&&pos[w]>x1)continue
   if(pos[u+2]<z0&&pos[v+2]<z0&&pos[w+2]<z0||pos[u+2]>z1&&pos[v+2]>z1&&pos[w+2]>z1)continue
   a.fromArray(pos,u);b.fromArray(pos,v);c.fromArray(pos,w)
   if(!ray.ray.intersectTriangle(a,b,c,false,hit))continue
   const d=origin.distanceTo(hit)
   if(d>=ray.near&&d<=ray.far&&d<best){best=d;y=hit.y}
  }
 }else y=ray.intersectObject(mesh,false)[0]?.point.y
 roofs.set(g,y);return y
}
function bamboo(length,index){
 const colors=['#d6a44c','#bfc16b','#f2c966','#c29c52','#e8b557']
 return build('毛竹管 '+(index+1),m=>{
  const color=colors[index],top=-.13,bottom=top-length
  // Hollow chamfered mouths, a dark bore and an unpainted rim.
  m.rod([0,0,0],[0,top,0],.009,'#6b4228',6)
  m.cyl(0,top+.012,0,.024,.024,'#b14a2a',8)
  for(let j=0;j<12;j++){
   const a=j*PI/6,b=(j+1)*PI/6
   const p=(angle,r,y)=>point(r*cos(angle),y,r*sin(angle))
   const r=tubeR,i=.032
   const edge=t=>bottom+.019*cos(t)
   for(const [r0,u,r1,v,c] of [
    [r,()=>top,r,edge,color],
    [r,edge,i,edge,'#fce2a1'],
    [i,edge,i,()=>bottom+.124,'#674627']
   ])m.face([p(a,r0,u(a)),p(b,r0,u(b)),p(b,r1,v(b)),p(a,r1,v(a))],c)
  }
  m.cyl(0,top-.004,0,tubeR,.008,'#90602d',12)
  m.cyl(0,bottom+.124,0,.032,.004,'#362c24',12)
  m.cyl(0,top-.066,0,.054,.022,'#804621',12)
  m.cyl(0,top-.104,0,.053,.014,'#ffde8a',12)
  m.cyl(0,bottom+.078,0,.053,.016,'#9a622f',12)
 })
}
function instrument(){
 chime=build('安吉 · 竹风铃',m=>{
  m.cyl(0,-.012,0,.034,.024,'#553927',10)
  m.ring(0,-.042,0,.026,.01,'#d69938',[0,.486,0])
 })
 home.root.add(chime)
 head=build('伞盖与三股吊线',m=>{
  const y=hub-hook
  for(let j=0;j<3;j++){
   const a=j*2*PI/3
   m.rod([0,0,0],[.238*cos(a),y+.07,.238*sin(a)],.011,'#8a4b25',6)
  }
  m.ball(0,-.051,0,.044,.055,.044,'#c54528',8)
  m.cyl(0,y+.043,0,.272,.057,'#578477',18,.935)
  m.cyl(0,y+.091,0,.255,.04,'#709e86',18,.391)
  m.cyl(0,y+.008,0,.275,.016,'#f7c26e',18)
  m.cyl(0,y+.116,0,.101,.023,'#a3592b',12)
 })
 head.position.y=hook;chime.add(head)
 for(const [i,len] of [.749,.59,.668,.78,.638].entries()){
  const a=i*2*PI/5+.18,nx=cos(a),nz=sin(a)
  const o=bamboo(len,i)
  o.position.set(nx*radius,hub-hook,nz*radius)
  head.add(o)
  tubes.push({o,nx,nz,axis:V(-nz,0,nx),length:.13+len,travel:.13+len*.5,angle:0,velocity:0,touching:false})
 }
 bead=build('榉木撞子',m=>{
  m.rod([0,0,0],[0,-cord+beadR,0],.011,'#9d562a')
  m.ball(0,-cord,0,beadR,beadR,beadR,'#ab472b',14)
 })
 bead.position.y=hub-hook;head.add(bead)
 vane=build('引风笺 · 竹叶',m=>{
  m.rod([0,-beadR,0],[0,-.527,0],.011,'#993b1d')
  m.ball(0,-.502,0,.043,.041,.043,'#e48835',8)
  m.box(0,-.735,0,.204,.416,.014,'#fce2a1')
  m.box(0,-.555,0,.205,.038,.016,'#cb5533')
  m.box(.057,-.883,.008,.046,.046,.003,'#cc4d2b')
  m.rod([-.062,-.888,.012],[.016,-.601,.012],.006,'#336d57',6)
  for(const [a,b,c,d] of [[-.05,-.814,.089,-.739],[-.029,-.75,-.083,-.621],[-.011,-.686,.087,-.622]]){
   m.face([[a,b,.012],[(a+c)*.5-.018,(d+b)*.5+.011,.012],[c,d,.012],[(a+c)*.5+.018,(d+b)*.5-.011,.012]],'#358371')
  }
 })
 vane.position.y=-cord;bead.add(vane)
 chime.visible=false
 if(debug)Object.assign(debug,{chime,head,bead,vane,tubes,breeze})
}
function strike(tube,speed){
 if(time<nextHit||speed<.039)return
 nextHit=time+.87
 if(debug)debug.strikes++
 if(S.silent||S.paused||S.opening||O.reduced||O.air<=.001||globalThis.document?.hidden)return
 // Positional wooden contact uses the same attenuation, panning, mute and
 // environmental volume as the rest of the street. There is no second bus.
 const hit=B.Audio?.fx?.('wood','bamboo',{
  x:home.x+x+tube.nx*radius,z:home.z+z+tube.nz*radius,
  scale:min(.55,.217+speed*1.17),refDist:4.6,maxDist:15.2
 })
 if(hit&&debug)debug.played++
}
function physics(dt){
 time+=dt
 const b=breeze
 const pressure=.225+.082*sin(2.91*time)+.045*sin(5.04*time+.79)
 const k=gravity/cord,drag=exp(-2.97*dt)
 b.vx=(b.vx+dt*k*(wind.x*pressure-b.x))*drag
 b.vz=(b.vz+dt*k*(wind.z*pressure-b.z))*drag
 b.x+=b.vx*dt;b.z+=b.vz*dt
 const span=hypot(b.x,b.z)
 if(span>.095){
  const f=.095/span
  b.x*=f;b.z*=f
  const away=max(0,(b.x*b.vx+b.z*b.vz)/(.095**2))
  b.vx-=b.x*away;b.vz-=b.z*away
 }
 const h=sqrt(cord*cord-b.x*b.x-b.z*b.z)
 for(const t of tubes){
  const w=wind.x*t.nx+wind.z*t.nz
  t.velocity=(t.velocity+dt*(.59*w-gravity*sin(t.angle)/t.travel))*exp(-2.11*dt)
  t.angle=min(.084,max(-.035,t.angle+dt*t.velocity))
  // Resolve sphere vs tube axis in its own radial plane. A real closing
  // contact transfers momentum once. Wind alone never directly plays sound.
  const u=t.nx*b.x+t.nz*b.z-radius,v=t.nx*b.z-t.nz*b.x
  const limit=atan2(u,h)+asin(sqrt(max(0,contact*contact-v*v))/hypot(h,u))
  if(t.angle<limit){
   const speed=t.nx*b.vx+t.nz*b.vz-h*t.velocity
   t.angle=limit
   if(speed>0){
    if(!t.touching)strike(t,speed)
    t.velocity+=.47*speed/h
    b.vx-=.91*speed*t.nx;b.vz-=.91*speed*t.nz
   }
   t.touching=true
  }else if(t.angle>limit+.004)t.touching=false
 }
}
function swing(dt){
 const b=breeze
 if(O.reduced){
  Object.assign(b,{x:0,z:0,vx:0,vz:0})
  wind.x=wind.z=0
  for(const t of tubes){t.angle=t.velocity=0;t.touching=false}
 }else{
  if(B.Currents?.wind)B.Currents.wind(home.x+x,home.z+z,3.3,wind)
  else wind.x=wind.z=0
  const steps=max(1,Math.ceil(dt*120))
  for(let j=0;j<steps;j++)if(dt>0)physics(dt/steps)
 }
 head.rotation.set(-.052*wind.z,0,.052*wind.x)
 for(const t of tubes)t.o.quaternion.setFromAxisAngle(t.axis,t.angle)
 dir.set(b.x,-sqrt(cord*cord-b.x*b.x-b.z*b.z),b.z).multiplyScalar(1/cord)
 bead.quaternion.setFromUnitVectors(down,dir)
 // The lower string hangs from the moving striker, not its extension.
 vane.quaternion.copy(bead.quaternion).invert()
 vane.rotateZ(min(.118,wind.x*(.204+.083*sin(time*4.7))))
 vane.rotateX(-min(.085,wind.z*.17))
 vane.rotateY(.54+min(.91,(wind.x+wind.z)*sin(time*2.76)))
}
// Open air on either side of the bench, just above the riparian planting.
const reeds=[[-3.76,68.64],[-2.76,69.81],[2.17,68.55],[3.78,69.88],[-4.69,69.63],[3.54,68.37],[4.96,69.52]]
function fireflies(){
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.BufferAttribute(new Float32Array(reeds.length*3),3).setUsage(T.DynamicDrawUsage))
 g.setAttribute('pulse',new T.BufferAttribute(new Float32Array(reeds.length),1).setUsage(T.DynamicDrawUsage))
 const material=new T.ShaderMaterial({
  transparent:true,blending:T.AdditiveBlending,depthWrite:false,
  uniforms:{diameter:{value:14}},
  vertexShader:`
   attribute float pulse;
   uniform float diameter;
   varying float glow;
   void main(){
    glow=pulse;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    gl_PointSize=diameter*(.72+.28*pulse);
   }`,
  fragmentShader:`
   varying float glow;
   void main(){
    vec2 p=2.*gl_PointCoord-1.;
    float r=dot(p,p);
    float core=1.-smoothstep(.003,.055,r);
    float halo=max(0.,exp(-5.8*r)-.0031);
    gl_FragColor=vec4(mix(vec3(.59,.93,.156),vec3(1.,1.,.606),core),glow*(.84*core+.355*halo));
   }`
 })
 motes=new T.Points(g,material)
 motes.name='安吉 · 溪畔流萤';motes.visible=false;motes.frustumCulled=false;motes.renderOrder=14
 view.town.add(motes)
 if(debug)debug.motes=motes
}
function byWater(dt,p){
 const sky=B.Climate
 const dusk=smooth(.37,.66,sky?.lamps||0)*smooth(.075,.157,sky?.night||0)
 const clear=1-smooth(.17,.79,sky?.rain||0)
 const bench=B.plan.stops.A05
 const seatedHere=!!(dusk&&clear&&hypot(p.x-bench.x,p.z-bench.z)<2.7&&B.Life?.ready?.('A05'))
 // Keep the partial reveal during fade-out. A quick get-up may leave
 // before even the first light, and must not switch all seven on.
 if(seatedHere)seated+=dt
 else if(shine<=.009)seated=0
 const target=seatedHere?dusk*clear:0
 shine=O.reduced?target:shine+(target-shine)*(1-exp(-(target?2.15:3.16)*dt))
 motes.visible=shine>.009
 if(!motes.visible)return
 const attr=motes.geometry.attributes
 const seconds=O.reduced?0:S.seconds
 let any=false
 for(let i=0;i<reeds.length;i++){
  const [px,pz]=reeds[i],phase=i*2.399
  const u=seconds*(.694+.053*i)+phase
  const a=px+.287*sin(u)+.083*cos(2.05*u)
  const b=pz+.226*cos(u)+.108*sin(1.57*u)
  const h=1.484+.235*sin(u*1.47)+.127*cos(u*.913)
  const lit=O.reduced?.78:.19+.81*(.5+.5*sin(seconds*(1.68+.131*i)+phase))**2
  // Never drift over the seated face, even as a traveller gets up and leaves.
  const dx=a-p.x,dz=b-p.z
  const clearFace=smooth(.78,1.24,abs(dx*view.right.x+dz*view.right.z))
  const start=O.reduced?1:smooth(.18+i*.122,.815+i*.122,seated)
  const emission=shine*lit*clearFace*start
  attr.position.setXYZ(i,a,h,b);attr.pulse.setX(i,emission)
  any=any||emission>.009
 }
 motes.visible=any
 if(!any)return
 attr.position.needsUpdate=attr.pulse.needsUpdate=true
 motes.material.uniforms.diameter.value=min(46,max(11,.672*view.width/view.w))*(view.ratio||1)
}
function init(v){
 if(view||!v)return
 home=v.buildings.get('A1')
 if(!home)return
 view=v;instrument();fireflies()
}
function update(dt,p){
 if(!view||!p||S.paused||globalThis.document?.hidden)return
 const t=S.progress
 const near=home.root.visible&&home.page&&view.overview<.2&&!(home.opacity<.85)&&hypot(p.x-home.x-x,p.z-home.z-z)<24
 const y=near&&(!S.opening||t>.89)?underside(home.page.children[0]?.geometry):null
 chime.visible=Number.isFinite(y)
 const delta=Number.isFinite(dt)?min(.16,max(0,dt)):0
 if(chime.visible){
  chime.position.set(x,y,z)
  chime.scale.setScalar(S.opening?smooth(.89,.951,t):1)
  swing(S.opening?0:delta)
 }
 if(S.opening||view.overview>.18||S.town!==0){
  shine=seated=0;motes.visible=false
 }else byWater(delta,p)
}
function prepare(){
 const roof=home?.page?.children[0]?.geometry
 if(roof)underside(roof)
}
B.Chimes={init,update,prepare}
if(debug)B.Chimes.inspect=()=>debug
})()
