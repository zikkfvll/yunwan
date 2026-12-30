/* Local air, loose leaves and water caught on the paving. +Y up, 2 units/m.
   A06 and navigable water belong to Terrain. Nothing here advances on a timer. */
(()=>{
'use strict'
const T=window.THREE
if(!T)return
const {plan,settings:O,state:S,Nav:N,smooth,rng}=Bay
const {PI,sin,cos,atan2,abs,min,max,floor,ceil,hypot,sqrt,exp}=Math
const TAU=2*PI,dt=1/90,G=19.62,random=rng(684297),U=2
const sat=x=>min(1,max(0,x)),lerp=(a,b,t)=>a+(b-a)*t
const d2=(a,b)=>(a.x-b.x)**2+(a.z-b.z)**2
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z)
const root=new T.Group(),stops=plan.stops,local={},pose=new T.Object3D(),tint=new T.Color()
const trees=[],leaves=[],nearby=[],drops=[],jobs=[],details=[],batches={},cool=new Map()
const empty=[],cells=new Map(),cell=(x,z)=>floor(x/4)+128*floor(z/4)
let town,clock=0,lag=0,low=false,reduced=false,nextRain=0,nextFall=0
let plate,water,basin,paper,bike,bell,armed=true,ringTime=-10,lastWeather='',streetX=1e3,streetZ=1e3
let lastX=1e3,lastZ=1e3,lastAngle=0,lastWheel=-1,refresh=0,needsPaint=true,activeCity=-1
const arrived=c=>!Bay.View?.arrived||Bay.View.arrived.has(c)
const built=k=>{const b=Bay.View?.buildings?.get(k);return !b||!!(b.rise>.989&&b.page&&b.root.visible)}
const held=()=>S.paused||S.opening||globalThis.document?.hidden

// Project walls, canopies and street furniture downwind. Four height slices
// share one bilinear texture with the model vertex and shadow shaders.
const W=304,H=160,ox=48,oz=64,field=new Uint8Array(W*H*4)
const screen=new T.DataTexture(field,W,H,T.RGBAFormat)
screen.minFilter=screen.magFilter=T.LinearFilter
screen.generateMipmaps=false
const front=new T.Vector4(0,0,12,0)
const uniforms={bayShelter:{value:screen},bayCurrentTime:{value:0},bayFront:{value:front},
 bayApproach:{value:0},bayMoving:{value:1}}
const glsl=`
uniform sampler2D bayShelter;
uniform vec4 bayFront;
uniform float bayCurrentTime,bayApproach,bayMoving;
vec3 bayAir(vec3 p){
 if(bayMoving<.5)return vec3(0.);
 vec4 shade=texture2D(bayShelter,(p.xz+vec2(48.,64.))/vec2(304.,160.));
 float cover=mix(mix(mix(shade.x,shade.y,clamp(p.y*.5,0.,1.)),shade.z,clamp((p.y-2.)*.25,0.,1.)),shade.w,clamp((p.y-6.)*.166667,0.,1.));
 vec2 d=p.xz-bayFront.xy;
 float a=bayFront.z-.068*dot(d,vec2(.85,.527));
 float gust=bayFront.w*(1.-smoothstep(1.3,11.4,length(d)))*smoothstep(.24,.63,a)*(1.-smoothstep(.91,2.14,a));
 float nearBike=bayApproach*(1.-smoothstep(.7,8.9,length(p.xz-vec2(116.5,-8.25))));
 float t=bayCurrentTime,phase=t*1.16-dot(p.xz,vec2(.256,.151));
 float s=(.66+.34*smoothstep(0.,4.3,p.y))*(1.05+.285*sin(phase)+.16*sin(2.31*phase+.17*p.z));
 float speed=(s+gust+nearBike)*(1.-cover);
 float turn=.56+.225*sin(.573*phase+.15*p.x)+.59*cover*sin(.64*p.z);
 return vec3(speed*cos(turn),speed*(.122*sin(phase*1.73)+.047*gust),speed*sin(turn));
}
`
function stamp(x,z,rx,rz,h,opacity){
 const reach=min(14,h*1.18+.4)
 for(let j=max(0,floor(z-rz+oz-1));j<min(H,z+rz+oz+reach*.53+1);j++)
 for(let i=max(0,floor(x-rx+ox-1));i<min(W,x+rx+ox+reach*.85+1);i++){
  const dx=i+.5-ox-x,dz=j+.5-oz-z
  const along=max(0,(dx-rx)/.85,(dz-rz)/.527)
  const lateral=max(0,abs(dx-.85*along)-rx,abs(dz-.527*along)-rz)
  const occlusion=opacity*(1-smooth(0,reach,along))*(1-smooth(0,.86+.14*along,lateral))
  if(occlusion<=0)continue
  const n=(j*W+i)*4
  for(let k=0;k<4;k++){
   const y=k===0?0:k===1?2:k===2?6:12
   field[n+k]=max(field[n+k],Math.round(occlusion*255*(1-smooth(.54*h,1.12*h,y))))
  }
 }
}
function shadeSample(i,k,fx,fz){
 return lerp(lerp(field[i+k],field[i+k+4],fx),
             lerp(field[i+k+W*4],field[i+k+W*4+4],fx),fz)/255
}
function shelter(x,z,y){
 const u=min(W-1.001,max(0,x+ox-.5)),v=min(H-1.001,max(0,z+oz-.5))
 const fx=u-floor(u),fz=v-floor(v),i=(floor(v)*W+floor(u))*4
 const k=y<2?0:y<6?1:2,t=k===0?y*.5:k===1?(y-2)*.25:(y-6)/6
 return lerp(shadeSample(i,k,fx,fz),shadeSample(i,k+1,fx,fz),sat(t))
}
// The public sampler accepts a reusable output object. Velocities in scene units/s.
function wind(x,z,y=2,out={}){
 const cover=out.shelter=shelter(x,z,y)
 if(O.reduced){out.x=out.y=out.z=out.gust=0;return out}
 const dx=x-front.x,dz=z-front.y,a=front.z-.068*(dx*.85+dz*.527)
 const gust=front.w*(1-smooth(1.3,11.4,hypot(dx,dz)))*smooth(.24,.63,a)*(1-smooth(.91,2.14,a))
 const near=uniforms.bayApproach.value*(1-smooth(.7,8.9,hypot(x-116.5,z+8.25)))
 const phase=clock*1.16-x*.256-z*.151
 const s=(.66+.34*smooth(0,4.3,y))*(1.05+.285*sin(phase)+.16*sin(2.31*phase+.17*z))
 const speed=(s+gust+near)*(1-cover),turn=.56+.225*sin(.573*phase+.15*x)+.59*cover*sin(.64*z)
 out.x=speed*cos(turn);out.y=speed*(.122*sin(phase*1.73)+.047*gust);out.z=speed*sin(turn)
 out.gust=gust*(1-cover)
 return out
}
function air(dt,p){
 if(front.w>0&&(front.z+=dt)>3.1)front.w=0
 const approach=armed?.86*(1-smooth(2,8,hypot(p.x-116.5,p.z+8.25))):0
 uniforms.bayApproach.value=lerp(uniforms.bayApproach.value,approach,1-exp(-dt*2.4))
 if(!armed&&clock-ringTime>8&&d2(p,stops.B01)>100)armed=true
 uniforms.bayCurrentTime.value=clock
 if(bell&&d2(p,bike)<1190){
  const a=wind(bell.basket.x,bell.basket.z,bell.basket.y,local)
  const target=min(1.18,.2*hypot(a.x,a.z))
  bell.rate=(bell.rate+(target-bell.tilt)*74*dt)*exp(-11*dt)
  bell.tilt+=bell.rate*dt
 }
 const gust=Bay.Models?.common?.bayGust?.value
 if(gust)gust.set(front.x,front.y,front.w*smooth(.24,.63,front.z)*(1-smooth(.91,2.14,front.z))*.47)
}

// Only test the current four-unit bin. The curb triangles are the same ones
// used by Terrain. Wheels are narrow standing discs, not solid bike boxes.
function index(o,west,north,east,south){
 for(let j=floor(north/4);j<=floor(south/4);j++)for(let i=floor(west/4);i<=floor(east/4);i++){
  const key=i+128*j
  if(!cells.has(key))cells.set(key,[])
  cells.get(key).push(o)
 }
}
function obstacle(type,x,z,rx,rz,h,yaw=0,base=0){
 const c=cos(yaw),s=sin(yaw),w=abs(c)*rx+abs(s)*rz+.23,d=abs(c)*rz+abs(s)*rx+.23
 const round=type==='bed'||type==='stem'||type==='post'&&rx===rz
 index({type,x,z,rx,rz,h,c,s,base,round},x-w,z-d,x+w,z+d)
}
function setupStreet(){
 for(const b of plan.blocks){
  const [x,z,X,Z]=b.aabb,rx=(X-x)*.5,rz=(Z-z)*.5
  stamp((x+X)*.5,(z+Z)*.5,rx,rz,b.h,.89)
  obstacle('wall',(x+X)*.5,(z+Z)*.5,rx-.12,rz-.2,b.h)
 }
 for(const e of Bay.View.plantings){
  const {kind:k,x,z,k:r,city,root}=e,yaw=root.rotation.y
  if(k==='bike'){
   if(hypot(x-116.5,z+8.25)<.25)bike=e
   for(const side of [-1,1]){
    const xx=x+side*.536*r*cos(yaw),zz=z-side*.536*r*sin(yaw)
    obstacle('wheel',xx,zz,.33*r,.022*r,.66*r,yaw)
   }
   obstacle('basket',x+.56*r*cos(yaw),z-.56*r*sin(yaw),.161*r,.162*r,.927*r,yaw,.746*r)
   stamp(x,z,.74*r,.17*r,r,.26)
  }else if(k==='lamp')obstacle('post',x,z,.106,.106,5.91)
  else{
   obstacle('stem',x,z,.13*r,.13*r,3*r)
   if(k!=='bamboo')obstacle('bed',x,z,.715*r,.715*r,.058*r)
   else obstacle('bed',x,z,.52*r,.52*r,.164*r)
   if(k==='bamboo'||k==='green'||k==='cherry'||k==='locust'||(k==='ginkgo'&&city===2))trees.push(e)
  }
 }
 for(const [c,k,x,z,s,yaw] of Bay.garden.spots){
  if(k==='truck'||k==='car'||k==='oldcar'||k==='van'||k==='scooter'){
   const small=k==='scooter',w=(small?.83:2.25)*s,d=(small?.22:.93)*s,h=(small?1.03:1.43)*s
   obstacle('parked',x,z,w,d,h,yaw);stamp(x,z,w,d,h,.74)
  }else if(k==='guide'){
   obstacle('post',x,z,.091,.091,4.04)
   // The boards sit forward of the post. Leave the space below them open.
   obstacle('post',x+.115*sin(yaw),z+.115*cos(yaw),1.345,.14,4.035,yaw,2.59)
  }else if(k==='post')obstacle('post',x,z,.34,.34,1.78)
  else if(k==='power')obstacle('post',x,z,.105,.105,Bay.garden.ways.heights[c])
 }
 for(const [x,z] of plan.boulders)obstacle('bed',x,z,.52,.35,.54)
 for(const [x,z,len,yaw] of plan.fences)obstacle('rail',x+len*.5*cos(yaw),z-len*.5*sin(yaw),len*.5,.08,.86,yaw)
 for(const [x,z] of [[-1,67.99],[148,-4.98]])obstacle('seat',x,z,1.72,.463,.866,0,.637)
 for(const [c,k,polygons] of Bay.garden.kerbs)if(k==='kerb')for(const [v,t] of polygons){
  for(let i=0;i<t.length;i+=3){
   const a=t[i]*2,b=t[i+1]*2,d=t[i+2]*2
   const x=v[a],z=v[a+1],ux=v[b]-x,uz=v[b+1]-z,vx=v[d]-x,vz=v[d+1]-z
   const det=ux*vz-uz*vx;if(abs(det)<1e-7)continue
   index({type:'kerb',x,z,ux,uz,vx,vz,inv:1/det},x+min(0,ux,vx),z+min(0,uz,vz),x+max(0,ux,vx),z+max(0,uz,vz))
  }
 }
 screen.needsUpdate=true
}
function kerb(x,z){
 for(const q of cells.get(cell(x,z))||empty){
  if(q.type!=='kerb')continue
  const u=((x-q.x)*q.vz-(z-q.z)*q.vx)*q.inv,v=((z-q.z)*q.ux-(x-q.x)*q.uz)*q.inv
  if(u>=0&&v>=0&&u+v<=1)return true
 }
 return false
}
function hit(x,z,y,r){
 for(const q of cells.get(cell(x,z))||empty){
  if(q.type==='kerb'||y>q.h||y+r<q.base)continue
  const dx=x-q.x,dz=z-q.z,u=dx*q.c-dz*q.s,v=dz*q.c+dx*q.s
  if(abs(u)>q.rx+r||abs(v)>q.rz+r)continue
  if(q.type==='wheel'&&u*u+(y-q.rx)**2>(q.rx+r)**2)continue
  if(q.round&&(u/(q.rx+r))**2+(v/(q.rz+r))**2>1)continue
  return q
 }
 return null
}
// A side impact sheds most normal speed, while preserving the motion along
// an angled sign face. Round posts use the gradient of the expanded ellipse.
function deflect(b,q,r){
 const dx=b.x-q.x,dz=b.z-q.z,u=dx*q.c-dz*q.s,v=dx*q.s+dz*q.c
 let a=0,k=0
 if(q.round){
  a=u/(q.rx+r)**2;k=v/(q.rz+r)**2
  const length=max(.0001,hypot(a,k))
  a/=length;k/=length
 }else if(abs(u)-q.rx>abs(v)-q.rz)a=u<0?-1:1
 else k=v<0?-1:1
 const nx=a*q.c+k*q.s,nz=k*q.c-a*q.s
 const impulse=1.28*min(0,b.vx*nx+b.vz*nz)
 b.vx-=impulse*nx;b.vz-=impulse*nz;b.spin*=-.37
}

// Dimensions are for the camera. Mass, wetted area and centre of pressure
// are specified separately in SI units. These are tuned, not species measurements.
const species={
 bamboo:{mass:.00063,area:.00335,cd:.87,cp:.0094,w:.106,l:.493,tones:['#826737','#baa54c','#ded77e','#ede2a6']},
 green: {mass:.000108,area:.00072,cd:1.17,cp:.0027,w:.164,l:.205,tones:['#738152','#bfd979','#f1f5b2','#fff7cd']},
 cherry:{mass:.000084,area:.00072,cd:1.15,cp:.0026,w:.145,l:.194,tones:['#a94352','#ee899c','#ffcfce','#fff2dc']},
 ginkgo:{mass:.00056,area:.0047,cd:1.04,cp:.0071,w:.328,l:.345,tones:['#955020','#e68e1b','#ffd137','#fff299']},
 locust:{mass:.00016,area:.00126,cd:.96,cp:.0046,w:.114,l:.207,tones:['#806639','#b38238','#dbaa45','#f5d173']}
}
function geometry(pos,colors,idx,channels=3){
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
 g.setAttribute('color',new T.Float32BufferAttribute(colors,channels))
 g.setIndex(idx);g.computeVertexNormals();g.computeBoundingSphere()
 return g
}
// Longitudinal creases alter both normals and contact height. The fan has
// separate lobes, a sinus, a folded blade and a narrow, tapered petiole.
function blade(kind,s){
 const xyz=[],rgb=[],ix=[],pal=s.tones.map(c=>new T.Color(c)),{w,l}=s
 function vertex(x,y,z,t){
  const u=min(2.999,max(0,t)),k=floor(u),c=tint.copy(pal[k]).lerp(pal[k+1],u-k)
  xyz.push(x,y,z);rgb.push(c.r,c.g,c.b)
 }
 function grid(rows,cols,fn){
  const start=xyz.length/3
  for(let i=0;i<=rows;i++)for(let j=0;j<=cols;j++){
   fn(i/rows,2*j/cols-1,i,j)
   if(i<rows&&j<cols){
    const a=start+i*(cols+1)+j,b=a+cols+1
    ix.push(a,b,a+1,b,b+1,a+1)
   }
  }
 }
 if(kind==='ginkgo'){
  grid(5,28,(t,u,i,j)=>{
   const a=1.068*u,r=(.018+t*.178)*(1-.224*exp(-abs(u)*17)+.035*sin(21*u)+.017*sin(48*u))
   const fold=.008*cos(7*u*PI)+.004*sin(3*PI*u)
   vertex(r*sin(a),.004+t*(.026*u*u+fold)+.008*t*t,r*cos(a)-.109,
      .39+1.47*t+.26*(j%2)+.12*sin(16*u)+(i===5?.38:0))
  })
  grid(4,2,(t,u)=>vertex(.006*u+.011*sin((1-t)*2.7),.003*(1-u*u),-.244+.156*t,.05+.56*t))
 }else{
  const bamboo=kind==='bamboo',green=kind==='green',petal=green||kind==='cherry'
  grid(petal?10:9,petal?14:6,(t,u,i,j)=>{
   const b=max(0,sin(PI*t)),edge=abs(u),vein=exp(-edge*12)
   // The outer petal row retains its width. Collapsing it into a tip would
   // cross the side triangles at the sinus and leave a black seam.
   const width=bamboo?.024+.96*b**.81*(1.22-.48*t):petal?.032+(.62+.626*t)*sin(2.73*t)**.64:.053+.94*b**.58
   const end=petal?smooth(.62,1,t):0,cup=(petal?.021:.009)*edge**1.6
   const twist=(bamboo?.02:.009)*(t-.49)*u
   const y=(cup+twist+.0029*vein)*b+.007*(t-.36)**2+(.006+.007*edge)*end
   const x=w*(.5*u*width+.109*sin(t*PI)*(t-.36)+end*.041)
   const z=l*(t-(petal?.575:.459))-end*((green?.024:.014)*exp(-7.6*edge)+.019*edge**4)
   const stria=petal?(.19+.12*cos(10*u))*(j%2)*sin(t*PI):.085*(j%2)
   const hue=petal?.18+1.62*t+.57*edge+.39*end-stria:.4+1.38*t+.65*vein+stria
   vertex(x,y,z,hue+.14*sin(t*7.11+u))
  })
 }
 const g=geometry(xyz,rgb,ix)
 s.xyz=g.attributes.position.array
 return g
}
function pearl(){
 const g=new T.SphereGeometry(1,9,7),p=g.attributes.position,colors=[]
 const top=new T.Color('#fcfff5'),dark=new T.Color('#376b7a'),edge=new T.Color('#a4dcde')
 for(let i=0;i<p.count;i++){
  const y=p.getY(i),x=p.getX(i),z=p.getZ(i)
  const k=1-.47*max(0,y)**2
  p.setXYZ(i,x*k,y+.14*y*y,z*k)
  tint.copy(dark).lerp(edge,.32+.39*y+.28*cos(y*5.84))
  if(y>.15&&x<.23&&z>.1||y<-.65)tint.lerp(top,.92)
  colors.push(tint.r,tint.g,tint.b)
 }
 g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.computeVertexNormals()
 return g
}
function contactDisc(){
 const xyz=[0,0,0],rgba=[1,1,1,.6],ix=[]
 for(let i=0;i<14;i++){
  const a=i*TAU/14
  xyz.push(cos(a),0,sin(a));rgba.push(1,1,1,0);ix.push(0,i+1,1+(i+1)%14)
 }
 return geometry(xyz,rgba,ix,4)
}
function batch(key,geo,mat,n){
 const b=new T.InstancedMesh(geo,mat,n)
 b.name=key;b.frustumCulled=false;b.receiveShadow=!mat.transparent;b.count=0
 b.instanceMatrix.setUsage(T.DynamicDrawUsage)
 batches[key]=b;root.add(b);return b
}
function put(b,x,y,z,pitch,yaw,roll,sx,sy,sz,color){
 if(b.count>=b.instanceMatrix.count)return
 pose.position.set(x,y,z);pose.rotation.set(pitch,yaw,roll,'YXZ');pose.scale.set(sx,sy,sz)
 pose.updateMatrix();b.setMatrixAt(b.count,pose.matrix)
 if(color)b.setColorAt(b.count,color)
 b.count++
}
function setupMeshes(){
 const leafMat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
 leafMat.onBeforeCompile=s=>{
  s.fragmentShader=s.fragmentShader.replace('#include <color_fragment>',`
   #include <color_fragment>
   if(!gl_FrontFacing)diffuseColor.rgb=diffuseColor.rgb*vec3(.77,.89,.93)+vec3(.086,.092,.054);
  `)
 }
 Bay.Climate?.accent?.(leafMat,'foliage','1.')
 // Declare the pigment attribute before precompiling, not on the first
 // windy frame when setColorAt would otherwise trigger a different shader.
 const white=new T.Color(0xffffff)
 for(const [k,s] of Object.entries(species))batch(k,blade(k,s),leafMat,64).setColorAt(0,white)
 batch('bead',pearl(),new T.MeshPhongMaterial({vertexColors:true,specular:0xb8ffff,shininess:24}),36)
 Bay.Climate?.accent?.(batches.bead.material)
 // Split ambient contact from the airborne shadow. A roof, the shadow
 // of a tree or a cloud only intercepts the latter. The leaf is small
 // enough for all of its vertices to share the light at its centre.
 const climate=Bay.Climate,u={solar:{value:new T.Matrix4()},depths:{value:null},texel:{value:0}}
 if(climate){u.ycLayer=climate.uniforms.ycLayer;u.ycClouds=climate.uniforms.ycClouds}
 const filter=climate?.cloudLight||'float ycTransmission(vec3 p){return 1.;}\n'
 const shade=batch('contact',contactDisc(),new T.ShaderMaterial({
  uniforms:u,vertexColors:true,transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
  vertexShader:`
   attribute vec2 leafCoverage;
   varying vec3 leafBase;
   varying vec2 leafInk;
   void main(){
    leafInk=leafCoverage*color.a;
    leafBase=(modelMatrix*instanceMatrix[3]).xyz;
    gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
   }`,
  fragmentShader:filter+`
   #include <packing>
   varying vec2 leafInk;
   varying vec3 leafBase;
   uniform sampler2D depths;
   uniform mat4 solar;
   uniform float texel;
   void main(){
    float projection=leafInk.y;
    if(projection>.0){
     projection*=ycTransmission(leafBase);
     vec3 q=(solar*vec4(leafBase+vec3(0.,.022,0.),1.)).xyz;
     if(texel>.0&&all(greaterThan(q,vec3(.001)))&&all(lessThan(q,vec3(.999)))){
      vec2 d=vec2(texel);float z=q.z-.00012;
      projection*=.25*(step(z,unpackRGBAToDepth(texture2D(depths,q.xy+d)))+
          step(z,unpackRGBAToDepth(texture2D(depths,q.xy-d)))+
          step(z,unpackRGBAToDepth(texture2D(depths,q.xy+vec2(d.x,-d.y))))+
          step(z,unpackRGBAToDepth(texture2D(depths,q.xy+vec2(-d.x,d.y)))));
     }
    }
    gl_FragColor=vec4(.048,.0296,.0212,leafInk.x+projection);
    #include <colorspace_fragment>
   }`
 }),144)
 shade.renderOrder=2
 const coverage=new T.InstancedBufferAttribute(new Uint8Array(shade.instanceMatrix.count*2),2,true)
 shade.geometry.setAttribute('leafCoverage',coverage.setUsage(T.DynamicDrawUsage))
 shade.onBeforeRender=()=>{
  const light=Bay.View?.sun,m=light?.shadow,t=light?.castShadow&&m?.map?.texture
  if(t)u.solar.value.copy(m.matrix)
  u.depths.value=t||null;u.texel.value=t ? .52/m.mapSize.x : 0
 }
 batch('basin',new T.RingGeometry(.88,1,26),new T.MeshBasicMaterial({
  color:0xd6f7f4,side:T.DoubleSide,depthWrite:false,transparent:true,opacity:.68
 }),5)
}
// Exact support of a rotated blade along the up axis (including curled tips).
function gap(b){
 const {xyz}=b.s,sp=sin(b.pitch),cp=cos(b.pitch),a=cp*sin(b.roll),c=cp*cos(b.roll)
 let bottom=0
 for(let i=0;i<xyz.length;i+=3)bottom=min(bottom,a*xyz[i]+c*xyz[i+1]-sp*xyz[i+2])
 return .009-bottom*b.scale
}
function paint(p){
 const sun=Bay.Climate?.sunOffset,direct=sun?(Bay.Climate.sunVisibility??0):0
 const slope=direct>0?1/max(1,sun.y-1):0,sx=slope*(sun?.x||0),sz=slope*(sun?.z||0)
 const shade=batches.contact,coverage=shade.geometry.attributes.leafCoverage
 for(const key in batches)batches[key].count=0
 for(const b of nearby){
  if(b.dead||b.hidden||!arrived(b.city)||d2(b,p)>1200)continue
  const q=b.scale,press=b.pinned>clock?.34:b.wet?.68:1
  const center=b.mode==='rest'?b.floor+.009+(b.y-b.floor-.009)*press:b.y
  put(batches[b.kind],b.x,center,b.z,b.pitch,b.yaw,b.roll,q,q*press,q,b.color)
  const h=max(0,center-b.floor)
  if(h<2.25&&(!low||h<.5)&&b.mode!=='held'&&shade.count<coverage.count){
   const gap=smooth(.045,.254,h),ratio=1-smooth(.16,2.25,h)
   const opacity=lerp(1,direct,gap)*ratio
   if(opacity<.004)continue
   const lift=h*gap
   coverage.setXY(shade.count,(1-gap)*ratio,gap*direct*ratio)
   put(shade,b.x-sx*lift,b.floor+.007,b.z-sz*lift,0,b.yaw,0,
    (.65*b.s.w*q+.034)*ratio,1,(.66*b.s.l*q+.022)*ratio)
  }
 }
 if(shade.count)coverage.needsUpdate=true
 for(const d of drops){
  if(d.dead||!arrived(d.city)||d2(d,p)>855)continue
  const r=d.r*(d.hold>0?sqrt(sat(1-d.hold/d.dwell)):.94)
  if(r<.002)continue
  const stretch=d.hold>0?1.14+.61*(1-d.hold/d.dwell):1+.092*abs(d.vy)
  put(batches.bead,d.x,d.y-(d.hold>0?r*stretch*.77:0),d.z,-d.vz*.064,0,d.vx*.064,r,r*stretch,r)
 }
 if(basin&&paper?.root.visible)for(const r of basin.rings){
  const a=(clock-r.t)/.37;if(a<0||a>=1)continue
  const rad=.021+.25*a
  put(batches.basin,r.x,basin.y+.008,r.z,-PI/2,0,0,rad,rad,rad)
 }
 for(const key in batches){
  const b=batches[key];b.visible=b.count>0
  if(!b.visible)continue
  b.instanceMatrix.needsUpdate=true
  if(b.instanceColor)b.instanceColor.needsUpdate=true
 }
 needsPaint=false
}

// A single atlas lookup supplies both the reflected street and its irregular
// wet edge. Sample alpha with the same texel centres as LinearFilter in GLSL.
const ripples=Array.from({length:8},()=>new T.Vector4(0,0,3,0))
const prints=Array.from({length:3},()=>new T.Vector4(0,0,3,0))
const observer=new T.Vector4()
let waveIndex=0,printIndex=0
function installPlate(data){
 if(plate||!data||!globalThis.fflate)return
 const {w,h,cols,rows,rgba,pools,tips}=data
 const raw=fflate.gunzipSync(Bay.bytes(rgba)),width=w*cols,height=h*rows
 if(raw.length!==width*height*4)return
 plate={raw,width,w,h,tips,pools:pools.map(([id,city,x,z,rx,rz],n)=>({
  id,city,x,z,rx,rz,offset:(n%cols)*w+floor(n/cols)*h*width
 }))}
 const texture=new T.DataTexture(raw,width,height,T.RGBAFormat)
 texture.magFilter=texture.minFilter=T.LinearFilter
 texture.generateMipmaps=false;texture.needsUpdate=true
 const mat=new T.ShaderMaterial({
  transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
  uniforms:{...Bay.Climate?.uniforms,pane:{value:texture},wave:{value:ripples},mark:{value:prints},walker:{value:observer}},
  vertexShader:`
   attribute vec2 zoom;
   varying vec2 street,tile,texScale;
   void main(){
    street=position.xz;tile=uv;texScale=zoom;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
   }
  `,
  fragmentShader:`
   uniform sampler2D pane,ycLamps;
   uniform vec4 ycSky,ycRain;
   uniform vec4 wave[8],mark[3],walker;
   varying vec2 street,tile,texScale;
   void main(){
    float depth=texture2D(pane,tile).a;
    if(depth<.025)discard;
    float aa=min(.115,fwidth(depth)*.54+.014);
    float film=smoothstep(.196-aa,.196+aa,depth);
    float lip=1.-smoothstep(.019,.048+aa,abs(depth-.23));
    float grain=sin(dot(street,vec2(73.,36.)))*cos(dot(street,vec2(15.,85.)));
    float crest=0.,wake=0.;
    vec2 slope=vec2(0.);
    for(int i=0;i<8;i++){
     vec4 w=wave[i];
     if(w.z>1.24||w.w<.001)continue;
     vec2 q=street-w.xy;
     float r=length(q);
     float dr=r-(.039+w.z*(1.32-.355*w.z))*(.94+.16*w.w);
     float width=.027+.022*w.z+.018*w.w;
     float a=(1.-smoothstep(.08,1.24,w.z))*w.w;
     float ring=exp(-dr*dr/(width*width));
     float echo=exp(-pow(abs(dr+.119+.041*w.z)/width,2.));
     float line=(ring+.47*echo)*a;
     slope+=q/max(r,.001)*line;
     crest+=line*(.69+.22*grain-.22*q.x/max(.03,r));
    }
    for(int i=0;i<3;i++){
     vec4 m=mark[i];
     if(m.z>1.65)continue;
     vec2 v=vec2(sin(m.w),cos(m.w));
     vec2 q=street-m.xy;
     vec2 uv=vec2(dot(q,v.yx*vec2(1.,-1.)),dot(q,v));
     uv.x+=.014*sin(uv.y*26.);
     uv/=vec2(.103+m.z*.044,.408+m.z*.04);
     wake+=exp(-dot(uv,uv)*1.72)*(1.-smoothstep(.15,1.65,m.z));
    }
    // The glassy core distorts reflections, the outer damp brick only darkens.
    vec2 wobble=vec2(sin(street.y*38.),sin(street.x*29.))*.008;
    vec3 mirror=texture2D(pane,tile+texScale*(wobble+slope*.086)).rgb;
    mirror=mirror*mirror;
    vec2 f=street-walker.xy;
    vec2 v=vec2(.588,.809);
    float len=dot(f,v)-walker.z*1.48;
    float across=dot(f,vec2(v.y,-v.x));
    float mask=(1.-smoothstep(.27,.52,abs(across+slope.x*.1)))*smoothstep(-.05,.18,len)*(1.-smoothstep(1.9,3.9,len));
    mirror=mix(mirror,vec3(.062,.1,.119),mask*.76*walker.w);
    vec3 wet=mix(vec3(.047,.08,.089),mirror*.79+vec3(.061,.112,.134),film);
    wet+=vec3(.068,.087,.092)*lip+vec3(.019)*grain;
    float shine=film*min(1.,crest+.26*wake);
    // The atlas describes reflected shapes, not their exposure. Attenuate
    // the sky after dark and break the nearby lamp rays with the same wave.
    vec4 lights=texture2D(ycLamps,(street+wobble+slope*.18+vec2(60.,64.))/vec2(320.,160.));
    vec3 exposure=mix(vec3(.84,.90,.93),vec3(.071,.122,.184),ycSky.x);
    vec3 warm=vec3(1.,.517,.204);
    float lamp=ycSky.y*(.153*lights.r+.48*lights.g+.112*lights.a);
    wet*=exposure*(1.-.085*ycRain.x);
    wet+=warm*film*(lamp*(.74+.21*grain)+.072*ycSky.z);
    wet=mix(wet,vec3(.857,.98,.945)*sqrt(exposure)+warm*lamp,shine);
    float alpha=mix(.23,.5+.108*ycRain.y,film)*smoothstep(.024,.21,depth);
    gl_FragColor=vec4(wet,min(.93,alpha+.335*shine));
    #include <colorspace_fragment>
   }
  `
 })
 water=[]
 for(const city of [1,3]){
  const pos=[],uv=[],zoom=[],ix=[]
  for(let i=0;i<pools.length;i++){
   const [,c,x,z,sx,sz]=pools[i]
   if(city!==c)continue
   const j=pos.length/3
   for(let v=0;v<=1;v++)for(let u=0;u<=1;u++){
    pos.push(x+(u*2-1)*sx,.006,z+(v*2-1)*sz)
    uv.push(((i%cols)+u)/cols,(floor(i/cols)+v)/rows)
    zoom.push(.5/(sx*cols),.5/(sz*rows))
   }
   ix.push(j,j+2,j+1,j+2,j+3,j+1)
  }
  const g=new T.BufferGeometry()
  for(const [k,a,n] of [['position',pos,3],['uv',uv,2],['zoom',zoom,2]])g.setAttribute(k,new T.Float32BufferAttribute(a,n))
  g.setIndex(ix);g.computeBoundingSphere()
  const mesh=new T.Mesh(g,mat);mesh.name=city===1?'窗沿小洼':'砖缝里的天光'
  mesh.visible=false;mesh.renderOrder=-2;root.add(mesh);water.push({city,mesh})
 }
 needsPaint=true
}
function depth(x,z){
 if(!plate)return 0
 const {raw,width,w,h,pools}=plate
 let deepest=0
 for(const q of pools){
  if(abs(x-q.x)>=q.rx||abs(z-q.z)>=q.rz)continue
  const u=((x-q.x)/q.rx+1)*w*.5-.5,v=((z-q.z)/q.rz+1)*h*.5-.5
  if(u<0||v<0||u>=w-1||v>=h-1)continue
  const i=(q.offset+floor(u)+floor(v)*width)*4+3,dx=u-floor(u),dz=v-floor(v),n=width*4
  // Adjacent puddles can share a bounding rectangle, never a dry cut-out.
  deepest=max(deepest,lerp(lerp(raw[i],raw[i+4],dx),lerp(raw[i+n],raw[i+n+4],dx),dz)/255)
 }
 return deepest
}
function ripple(x,z,amount){
 if(reduced||depth(x,z)<.196)return false
 ripples[waveIndex++%ripples.length].set(x,z,0,amount)
 return true
}
function fx(name,material,x,z,scale,range=12){
 Bay.Audio?.fx?.(name,material,{x,z,scale,refDist:3.4,maxDist:range,wetness:material==='leaves'?0:undefined})
}
function covered(x,z){
 if(paper?.tools.open>.08&&basin&&hypot(x-basin.cx,z-basin.cz)<basin.radius)return true
 for(const q of details){
  if(q.awning&&q.object.visible&&abs(x-q.x)<q.w&&abs(z-q.z)<q.d)return true
 }
 return false
}
function weather(p){
 if(!Bay.Audio?.weather||S.weather!==undefined)return
 const roof=covered(p.x,p.z),wet=depth(p.x,p.z)>=.196
 const damp=S.town===3&&!N.onBridge(p)&&!roof
 // 'sun' with residual wetness keeps the rain loop silent after the storm.
 // Never promote every damp brick into a splash.
 const level=wet?.79:damp?.095:0,key=level+(roof?2:0)
 if(key!==lastWeather){lastWeather=key;Bay.Audio.weather('sun',{wetness:level,shelter:roof,instant:true})}
}
function updateWater(p){
 if(water)for(const {city,mesh} of water)mesh.visible=arrived(city)&&plate.pools.some(k=>k.city===city&&d2(k,p)<1681)
 observer.set(p.x,p.z,p.altitude||0,1)
 weather(p)
}

// Small fixtures sit on sampled lip vertices of H1, X1 and the bike. These
// do not duplicate the moving parasol or the drops already animated by Life.
const umbrellaShop=plan.blocks.find(b=>b.id==='X4'),busShelter=plan.blocks.find(b=>b.id==='X6')
const schoolFront=plan.blocks.find(b=>b.id==='H1').z+7.135
const drains=[
 {name:'sill',block:'H1',city:1,x:50.23,y:6.043,z:schoolFront},
 {name:'chain',block:'X1',city:3,x:184.1,y:1.146,z:51.55},
 {name:'tile',block:'X4',city:3,x:umbrellaShop.x+1.5,y:4.127,z:umbrellaShop.aabb[3]+.01},
 {name:'bus',block:'X6',city:3,x:busShelter.x-2.44,y:4.214,z:busShelter.aabb[3]+.013},
 {name:'blossom',city:3,x:200.167,y:2.656,z:45.704}
]
function detail(id,x,z,block,city,draw,w=0,d=0){
 const object=ModelKit.make(id,draw,false)
 object.position.set(x,0,z);object.visible=false;root.add(object)
 details.push({object,x,z,block,city,w,d,awning:w>0})
 return object
}
function setupHardware(){
 const metal='#557471',edge='#91aaa0',old='#8a5837',bright='#d39147'
 detail('窗沿的窄水槽',50.23,schoolFront,'H1',1,m=>{
  m.rod([0,6.214,-.699],[0,6.102,0],.045,metal,8)
  m.cyl(0,6.074,0,.047,.068,edge,9)
  m.ring(0,6.045,0,.044,.008,metal)
  m.rod([0,5.927,-.71],[0,6.128,-.169],.013,metal,5)
 })
 detail('沿砖墙落下的雨链',184.1,51.55,'X1',3,m=>{
  m.rod([-.05,4.437,-.59],[0,4.397,0],.052,metal,8)
  m.ring(0,4.39,0,.063,.011,old)
  m.rod([0,4.38,0],[0,1.185,0],.012,old,6)
  for(let i=0;i<7;i++){
   const y=4.16-.488*i
   m.cyl(0,y,0,.048,.16,old,9,1.95)
   m.ring(0,y+.081,0,.094,.012,bright)
   m.cyl(0,y+.092,0,.072,.008,metal,9)
   if(i<6)m.ring(0,y-.24,0,.044,.009,old,[PI/2,i%2*PI/2,0])
  }
 })
 obstacle('chain',184.1,51.55,.08,.08,4.41,0,1.12)
 // Sheltered strips follow the actual eaves facing the street.
 for(const [block,x,z,w,d] of [['X4',umbrellaShop.x,umbrellaShop.aabb[3]-.418,3.8,.49],['X6',busShelter.x,busShelter.aabb[3]-.893,4.07,.91],['X3',202.5,25.5,18.25,1.42]]){
  const object=Bay.View.buildings?.get(block)?.root
  if(object)details.push({object,x,z,w,d,awning:true,static:true})
 }
 paper=Bay.Life?.locals?.find(c=>c.role==='paper')
 if(paper){
  const o=new T.Mesh(new T.CircleGeometry(.304,24),new T.MeshPhongMaterial({
   color:0x769ca1,specular:0xbcf3e6,shininess:56,transparent:true,opacity:.76,depthWrite:false
  }))
  Bay.Climate?.accent?.(o.material)
  o.name='搪瓷盆里的水';o.rotation.x=-PI/2;o.visible=false;root.add(o)
  basin={mesh:o,rings:[],visible:[],points:gatherPoints(paper),radius:0,x:0,y:0,z:0,cx:0,cz:0,top:0,open:0}
  // Restrict a ring to the inside of the enamel rim even for off-centre hits.
  const center=new T.Vector2()
  basin.center=center
  batches.basin.material.onBeforeCompile=s=>{
   s.uniforms.enamelCenter={value:center}
   s.vertexShader='varying vec2 enamelXZ;\n'+s.vertexShader.replace('#include <begin_vertex>',
    '#include <begin_vertex>\n enamelXZ=(modelMatrix*instanceMatrix*vec4(position,1.)).xz;')
   s.fragmentShader='varying vec2 enamelXZ; uniform vec2 enamelCenter;\n'+s.fragmentShader.replace('#include <color_fragment>',
    '#include <color_fragment>\n diffuseColor.a*=1.-smoothstep(.279,.304,distance(enamelXZ,enamelCenter));')
  }
 }
 if(!bike)return
 const k=bike.k,angle=bike.root.rotation.y,c=cos(angle),s=sin(angle)
 const anchor=(x,y,z)=>V(bike.x+(c*x+s*z)*k,y*k,bike.z+(c*z-s*x)*k)
 const stem=anchor(.372,1.051,.117),basket=anchor(.62,.919,.157)
 const cap=ModelKit.make('黄铜车铃',m=>{
  m.cyl(0,.017,0,.035,.048,'#43493e',12)
  m.cyl(0,.044,0,.065,.022,'#785836',16)
  m.ball(0,.066,0,.066,.047,.066,'#e5a847',14)
  m.ring(0,.057,0,.066,.006,'#ffdc8a')
  m.cyl(0,.114,0,.014,.012,'#8d633b',7)
  m.rod([-.043,.037,0],[-.127,.041,.016],.016,'#425057',7)
 },false)
 cap.position.copy(stem);cap.rotation.y=angle;root.add(cap)
 const leaf=makeLeaf('ginkgo',2,stem.x-.078,stem.z+.036,.82)
 Object.assign(leaf,{mode:'held',y:stem.y+.042,yaw:angle-1.08,pitch:.283,roll:-.297})
 const pos=[],rgb=[],ix=[]
 for(let i=0;i<=18;i++)for(let j=0;j<=4;j++){
  const n=i*5+j
  pos.push(0,0,0)
  const stripe=i===13||i===15
  if(stripe)rgb.push(.98,.667,.36)
  else if(j===0||j===4)rgb.push(.532,.057,.024)
  else rgb.push(.856,.182+.025*(j%2),.057)
  if(i<18&&j<4)ix.push(n,n+1,n+5,n+1,n+6,n+5)
 }
 const g=geometry(pos,rgb,ix),streamer=new T.Mesh(g,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}))
 Bay.Climate?.accent?.(streamer.material)
 streamer.position.copy(basket);streamer.frustumCulled=false;streamer.name='车筐的旧布条';root.add(streamer)
 // The centre of the first row of the petiole is trapped under the lever.
 const stalk=V().fromArray(leaf.s.xyz,leaf.s.xyz.length-14*3).multiplyScalar(leaf.scale)
 bell={cap,stem,leaf,stalk,streamer,basket,tilt:0,rate:0,shake:-8}
}
function updateBell(p){
 if(!bell)return
 const b=bell,visible=arrived(2)&&d2(p,bike)<1100&&bike.root.visible&&!!bike.page
 if(b.leaf.hidden===visible)needsPaint=true
 b.streamer.visible=b.cap.visible=visible;b.leaf.hidden=!visible
 if(!visible)return
 const t=clock-b.shake,kick=reduced||t>.7?0:exp(-8.3*t)*sin(78*t)
 b.cap.rotation.z=.131*kick;b.leaf.pitch=.283+.47*kick
 b.leaf.roll=-.297+.52*kick
 pose.rotation.set(b.leaf.pitch,b.leaf.yaw,b.leaf.roll,'YXZ')
 pose.position.copy(b.stalk).applyQuaternion(pose.quaternion)
 tmp.set(-.046,.037,.008).applyQuaternion(b.cap.quaternion).add(b.stem).sub(pose.position)
 b.leaf.x=tmp.x;b.leaf.y=tmp.y;b.leaf.z=tmp.z
 const a=wind(b.basket.x,b.basket.z,b.basket.y,local)
 const along=atan2(a.z,a.x)
 if(reduced){b.rate=0;b.tilt=.089}
 const g=b.streamer.geometry,attr=g.attributes.position
 let x=0,y=0,z=0
 for(let i=0;i<=18;i++){
  const u=i/18,sway=reduced?0:u*.196*sin(12.24*clock-6.37*u)
  const tilt=b.tilt*(.45+.88*u)+sway,az=.53+(along-.53)*u+.58*sin(5.8*u+.51)+sway
  if(i){x+=.0285*sin(tilt)*cos(az);y-=.0285*cos(tilt);z+=.0285*sin(tilt)*sin(az)}
  for(let k=0;k<=4;k++){
   const d=(k-2)*.0175,pleat=(2-abs(k-2))*.003
   const edge=i===18?(2-abs(k-2))*.012:0
   attr.setXYZ(5*i+k,x-d*sin(az)+pleat,y+d*(sway+.18)+edge,z+d*cos(az)+.045*u+.026*sin(u*PI)+pleat)
  }
 }
 attr.needsUpdate=true;g.computeVertexNormals()
}
const tmp=V()
function gatherPoints(person){return person.tools.drops.map(()=>V())}
function basinImpact(x,z,level){
 if(!basin)return
 if(basin.rings.length>=4)basin.rings.shift()
 basin.rings.push({t:clock,x,z})
 fx('water','enamel',x,z,level,10)
}
function updateBasin(p){
 if(!basin)return
 const {tools:g,root}=paper,show=root.visible&&arrived(3)&&d2(p,paper)<830
 basin.mesh.visible=show
 if(!show){basin.visible.length=0;basin.open=0;return}
 g.basin.getWorldPosition(tmp)
 basin.x=tmp.x;basin.y=tmp.y+.173;basin.z=tmp.z
 basin.center.set(basin.x,basin.z)
 basin.mesh.position.set(basin.x,basin.y,basin.z)
 g.canopy.getWorldPosition(tmp)
 basin.cx=tmp.x;basin.cz=tmp.z;basin.top=tmp.y;basin.radius=.934*(.099+.901*smooth(0,1,g.open))
 const was=basin.open
 basin.open=g.open
 if(reduced){basin.visible.length=0;return}
 // Existing drops disappear on the very frame in which they meet the bowl.
 for(let i=0;i<g.drops.length;i++){
  const o=g.drops[i]
  const last=basin.points[i]
  if(basin.visible[i]&&!o.visible&&g.open>.78&&d2(last,basin)<.31**2)basinImpact(last.x,last.z,i%3?.26:.47)
  basin.visible[i]=o.visible&&o.position.y<1.24
  if(basin.visible[i])o.getWorldPosition(last)
 }
 if(was>.58&&g.open<=.58&&clock-(cool.get('fold')??-10)>.9)fold()
}
function fold(){
 cool.set('fold',clock)
 jobs.push({type:'fold',when:clock+.034},{type:'fold',when:clock+.212})
}
function foldedTip(){
 if(!basin?.mesh.visible)return
 const o=paper.tools.canopy,p=o.geometry.attributes.position
 o.updateWorldMatrix(true,false)
 // Sample the low rim of the actually folded, tilted rib mesh.
 const m=o.matrixWorld.elements
 let best=Infinity,index=0
 for(let i=0;i<p.count;i++){
  const y=p.getX(i)*m[1]+p.getY(i)*m[5]+p.getZ(i)*m[9]+m[13]
  if(y<best){best=y;index=i}
 }
 tmp.fromBufferAttribute(p,index).applyMatrix4(o.matrixWorld)
 bead(tmp.x,tmp.y,tmp.z,3,.041,0,'fold')
}

function bead(x,y,z,city,r,dwell,name,vx=0,vy=0,vz=0){
 if(drops.length>=(low?13:32))return
 drops.push({name,x,y,z,city,r,hold:dwell,dwell,vx,vy,vz})
}
function blossomTip(){
 const e=trees.find(q=>q.kind==='green'&&q.page&&q.root.visible)
 return e&&branch(e,PI/3-e.root.rotation.y)
}
function drip(source,delay=.65){
 const q=source.name==='blossom'&&blossomTip()||source
 bead(q.x,q.y-(q!==source ? .004 : 0),q.z,source.city,.042+random()*.011,delay,source.name)
}
function splash(x,z,city,amount){
 if(low||reduced)return
 const n=amount>1?4:2
 for(let i=0;i<n;i++){
  const a=(i+random()*.31)*TAU/n,v=(.43+.77*random())*amount
  bead(x,.041,z,city,.014+.01*random(),0,'spray',v*sin(a),.92+random()*1.18*amount,v*cos(a))
 }
}
function fallDrop(d,p){
 if(d.hold>0){
  if(d.name==='blossom'){
   const q=blossomTip()
   if(q){d.x=q.x;d.y=q.y-.004;d.z=q.z}
  }
  d.hold-=dt;return
 }
 const a=wind(d.x,d.z,d.y,local)
 const drag=d.name==='spray'?.092:.022
 const q=dt*drag*hypot(a.x-d.vx,a.y-d.vy,a.z-d.vz)
 d.vx=(d.vx+a.x*q)/(1+q);d.vz=(d.vz+a.z*q)/(1+q)
 d.vy=(d.vy+a.y*q-G*dt)/(1+q)
 const old=d.y
 d.y+=d.vy*dt;d.x+=d.vx*dt;d.z+=d.vz*dt
 if(d.name==='spray'){if(d.y<.016)d.dead=true;return}
 if(basin?.mesh.visible&&d.name!=='fold'&&basin.open>.15){
  const r=hypot(d.x-basin.cx,d.z-basin.cz)
  const y=basin.top-.38*r
  if(r<basin.radius&&old>=y&&d.y<=y){
   d.dead=true
   // Intercept at the canopy. Only a new bead at the downhill rim can fall.
   bead(basin.cx+basin.radius,y-.24,basin.cz,3,.036,.15,'fold')
   return
  }
 }
 const hat=(p.body?.height||3.32)+(p.altitude||0)
 if(old>=hat&&d.y<=hat&&d2(d,p)<.106){d.dead=true;return}
 const bowl=basin?.mesh.visible&&hypot(d.x-basin.x,d.z-basin.z)<.317
 if(d.y>(bowl?basin.y:.009)+.009)return
 d.dead=true
 if(bowl){basinImpact(d.x,d.z,.52);return}
 const inWater=ripple(d.x,d.z,.72)
 if(inWater)splash(d.x,d.z,d.city,.62)
 if(d2(d,p)<185)fx(d.name==='chain'?'drop':'drip',d.name,d.x,d.z,inWater?.565:.24,13.4)
}
function makeLeaf(kind,city,x,z,scale=.87+random()*.31){
 const s=species[kind],wet=city===3&&!covered(x,z)
 const tone=.825+random()*.25,variation=random(),yaw=random()*TAU
 const color=new T.Color().setRGB(tone*(.95+.117*variation),tone*(1.071-.155*variation),tone*(.76+.263*variation))
 if(wet)color.multiplyScalar(.84)
 const mass=s.mass*scale**2*(.82+.38*random())*(wet?1.58:1)
 const length=s.l*scale/U,inertia=mass*length*length/12
 const b={kind,city,x,z,y:0,yaw,pitch:0,roll:0,s,scale,color,wet,vx:0,vy:0,vz:0,
  mass,inertia,drag:.5*1.225*s.cd*s.area*scale**2/mass,spin:0,flip:0,twist:0,
  phase:variation*TAU,mode:'rest',age:0,floor:0,bounce:0,pinned:0,stuck:false}
 b.y=gap(b);leaves.push(b)
 return b
}
function scatter(){
 // A little pre-existing litter, with gaps for walking. No randomly spawned
 // particles in the air. The wedged leaf and the wheel-pinned leaf stay put.
 const sites=[
  ['bamboo',0,[[-21.4,60.62],[-21.13,60.73],[-21.03,60.5],[-19.65,61.73],[-18.03,62.41],[-18.44,62.22],[-20.22,63.05],[-11.55,59.62],[-11.25,59.7],[-7.8,60.52],[-6.93,60.32],[1.7,60.27],[5.44,59.07],[16.72,63.69]]],
  ['ginkgo',2,[[114.98,-7.39],[115.51,-7.64],[115.78,-7.45],[116.22,-7.69],[116.98,-7.43],[117.67,-7.12],[117.28,-6.72],[114.07,-6.35],[114.3,-6.27],[113.98,-6.1],[119.16,-6.62],[112.78,-5.2],[113.01,-5.41],[120.64,-9.7],[121.72,-10.24]]],
  ['locust',2,[[146.35,-5.72],[146.58,-5.92],[147.88,-5.62],[148.31,-5.77],[149.58,-5.88],[148.72,-6.93]]],
  ['green',3,[[199.44,45.67],[200.53,45.95]]],
  ['cherry',3,[[198.21,45.64],[201.46,45.28],[200.81,46.26],[177.84,65.97],[176.49,66.78],[175.61,65.75],[175.38,52.95],[174.84,53.32],[181.6,56.24],[218.43,66.28]]],
  ['cherry',1,[[38.42,54.66],[39.21,55.47],[41.39,56.84],[42.57,57.4],[42.68,57.58],[56.46,58.12],[54.99,57.18],[72.35,62.56]]]
 ]
 for(const [kind,city,points] of sites)for(const [x,z] of points){
  const b=makeLeaf(kind,city,x,z)
  if(kind==='ginkgo')b.loose=x===114.98||x===115.78||x===116.98
  if(kind==='bamboo')b.loose=x===-21.13||x===-19.65
 }
 const wedge=makeLeaf('bamboo',0,-20.29,61.12)
 wedge.stuck=true;wedge.pitch=.029;wedge.yaw=1.567;wedge.y=gap(wedge)
 const tyre=makeLeaf('ginkgo',2,115.69,-8.19)
 tyre.stuck=true;tyre.yaw=2.887
 for(const e of trees){
  if(e.kind==='green'||e.kind==='bamboo'&&e.z<49)continue
  const n=e.city===3?1:2
  for(let j=0;j<n;j++){
   const a=random()*TAU,r=e.k*(1.15+random()*1.36)
   const x=e.x+r*sin(a),z=e.z+r*cos(a)
   if(!N.valid(x,z)||hit(x,z,.03,.07))continue
   if(e.city===2&&hypot(x-116.5,z+8.25)<5)continue
   makeLeaf(e.kind,e.city,x,z)
  }
 }
}
function refreshStreet(p){
 nearby.length=0
 for(let i=leaves.length-1;i>=0;i--)if(leaves[i].dead)leaves.splice(i,1)
 for(const b of leaves)if(!b.dead&&d2(b,p)<1410)nearby.push(b)
 streetX=p.x;streetZ=p.z;activeCity=S.town;refresh=clock+.48;needsPaint=true
}
// The detailed and simplified flowers have separate topology. Resolve a
// supplied tip once per page/sector so the petal and drop rest on the
// displayed geometry even after a pinch or a change in canopy height.
const tipsByPage=new WeakMap()
function bloomPoint(e,tip,sector){
 const g=e.page?.children?.[0]?.geometry,attr=g?.attributes
 if(!attr?.position||!attr.finish||!(g.userData?.crownLift||g.userData?.trimTip))return tip
 let found=tipsByPage.get(g)
 if(!found)tipsByPage.set(g,found=[])
 if(found[sector])return found[sector]
 const [x,h,z,ref]=g.userData.trimTip?.(tip)||tip,y=h+g.userData.crownLift,p=attr.position
 const distance=i=>(p.getX(i)-x)**2+(p.getY(i)-y)**2+(p.getZ(i)-z)**2
 let best=ref<p.count&&attr.finish.getX(ref)===7?distance(ref):Infinity,id=ref
 if(best>1e-6)for(let i=0;i<p.count;i++){
  if(attr.finish.getX(i)!==7)continue
  const d=distance(i)
  if(d<best){id=i;best=d}
 }
 return found[sector]=Number.isFinite(best)?[p.getX(id),p.getY(id),p.getZ(id)]:[x,y,z]
}
function branch(e,angle){
 const tips=plate?.tips[e.kind]
 if(!tips)return
 const yaw=e.root.rotation.y,sector=(Math.round((angle+yaw)*6/PI)%12+12)%12
 const [u,y,v]=bloomPoint(e,tips[sector],sector),k=e.k
 const x=e.x+k*(u*cos(yaw)+v*sin(yaw)),z=e.z+k*(v*cos(yaw)-u*sin(yaw))
 const air=wind(x,z,y*k,local)
 const gain=smooth(.56,4.3,y)*.052
 return {x:x+gain*air.x,y:y*k,z:z+gain*air.z}
}
function release(e,angle,p){
 if(!e||!e.page||!e.root.visible||e.rise<.998||!arrived(e.city)||d2(e,p)>625)return false
 const q=branch(e,angle)
 if(!q||hit(q.x,q.z,q.y,.045))return false
 // Repeated visits retain the same patch of litter. A small local ceiling
 // also protects the lone green cherry from turning into a shower.
 const cap=e.kind==='green'?2:e.kind==='bamboo'?6:7
 let count=0
 for(const b of nearby)if(b.shed&&b.kind===e.kind&&d2(b,e)<100&&++count>=cap)return true
 if(leaves.length>=236){
  const i=leaves.findIndex(b=>b.shed&&b.mode==='rest'&&d2(b,p)>2025)
  if(i<0)return false
  leaves.splice(i,1)
 }
 const b=makeLeaf(e.kind,e.city,q.x,q.z)
 b.shed=true;b.y=q.y;b.mode='twig';b.hold=.176+.214*random();b.angle=angle;b.source=e
 b.yaw=PI/2-angle;b.pitch=.27+.4*random();b.roll=b.kind==='bamboo'?1.17:.49
 b.spin=(random()-.5)*4;b.flip=(random()-.44)*4;b.twist=(random()-.52)*6
 nearby.push(b)
 return true
}
function puff(b,x,z,lift){
 b.vx=x;b.vz=z;b.vy=lift;b.pinned=0;b.age=0;b.bounce=0
 b.mode=lift>.03?'air':'slide'
 b.flip=lift>0?2.7:0;b.twist=lift>0?(b.phase<PI?-1:1)*min(15,4.8+3.34*hypot(x,z)):0
 b.spin=lift>0?2.2:0;b.loose=false
}
function rest(b,stuck=false){
 b.mode='rest';b.stuck=stuck;b.vx=b.vy=b.vz=b.spin=b.flip=b.twist=0
 b.pitch=0;b.roll=cos(b.roll)<0?PI:0;b.y=b.floor+gap(b)
}
function ground(b){
 const pool=depth(b.x,b.z)
 if(pool>=.196){
  b.wet=true;b.floor=.008;b.vx*=.19;b.vz*=.19
  b.pitch=0;b.roll=cos(b.roll)<0?PI:0;b.y=b.floor+gap(b)
  b.mode='float';b.age=0;b.vy=0
  return
 }
 if(b.wet||b.floor>0||kerb(b.x,b.z)){
  rest(b,b.floor>0||!b.wet);return
 }
 const fast=b.vy<-.56&&b.bounce===0
 b.mode=fast?'air':'slide'
 b.vy=fast?-b.vy*.155:0;b.vx*=.67;b.vz*=.67;b.bounce++
 b.flip*=-.26;b.twist*=-.34;b.spin*=.57
}
function slide(b){
 const wet=b.wet,d=hypot(b.vx,b.vz),x=b.x+b.vx*dt,z=b.z+b.vz*dt
 if(hit(x,z,.024,b.s.w*.34)||kerb(x,z)&&!kerb(b.x,b.z)){rest(b,true);return}
 b.x=x;b.z=z
 const t=max(0,1-(wet?9.7:3.81)*dt/max(.001,d))
 b.vx*=t;b.vz*=t;b.spin*=.88;b.yaw+=b.spin*dt
 b.pitch=atan2(sin(b.pitch),cos(b.pitch))*.832
 b.roll-=atan2(sin(2*b.roll),cos(2*b.roll))*.11
 b.y=b.floor+gap(b)
 if(depth(x,z)>=.196){ground(b);return}
 if(d<.023&&abs(sin(b.pitch))+abs(sin(b.roll))<.033)rest(b)
}
function floatLeaf(b){
 const a=wind(b.x,b.z,0,local),q=depth(b.x,b.z)
 const current=.047*smooth(.19,.72,q)
 b.vx=lerp(b.vx,current*a.x,dt*4);b.vz=lerp(b.vz,current*a.z,dt*4)
 const x=b.x+b.vx*dt,z=b.z+b.vz*dt
 if(depth(x,z)<.218||b.age>5.6){rest(b);return}
 b.x=x;b.z=z;b.yaw+=dt*(b.vx-b.vz)*1.14
}

function shoulder(p,index){
 const arm=p.body?.arms?.[index],chest=p.body?.chest
 if(!arm||!chest)return null
 tmp.copy(arm.shoulder);tmp.y+=.069
 return chest.localToWorld(tmp)
}
function catchPetal(b,p,old){
 if(b.kind!=='cherry'||b.slipped||d2(b,p)>1.04||b.vy>=0)return false
 for(let i=0;i<2;i++){
  const q=shoulder(p,i)
  if(!q||old<q.y||b.y>q.y||d2(b,q)>.037)continue
  b.arm=i;b.mode='shoulder';b.hold=.56+.37*random();b.pitch=.19;b.roll=i?.2:-.2
  b.x=q.x;b.z=q.z;b.y=q.y;b.vx=b.vy=b.vz=0
  return true
 }
 return false
}
function slipPetal(b,p){
 const q=shoulder(p,b.arm)
 if(!q||d2(b,p)>2.4){b.mode='air';b.slipped=true;return}
 const dir=b.arm?1:-1
 b.hold-=dt*(1+.76*(p.speed||0))
 const side=dir*.251*(1-smooth(0,.24,b.hold))
 b.x=q.x+cos(p.angle)*side;b.z=q.z-sin(p.angle)*side;b.y=q.y-.29*side*side
 if(b.hold<=0){
  b.mode='air';b.slipped=true;b.vy=-.08;b.vx=(p.velocity?.x||0)+dir*.31*cos(p.angle);b.vz=(p.velocity?.z||0)-dir*.31*sin(p.angle)
 }
}
// Quasi-steady thin plate. The normal follows the same YXZ rotation used for
// rendering. Pressure acts off-centre, drag is integrated semi-implicitly.
function fly(b,p){
 const w=wind(b.x,b.z,b.y,local)
 const sp=sin(b.pitch),cp=cos(b.pitch),sr=sin(b.roll),cr=cos(b.roll),sa=sin(b.yaw),ca=cos(b.yaw)
 const nx=-ca*sr+sa*sp*cr,ny=cp*cr,nz=sa*sr+ca*sp*cr
 const rx=(w.x-b.vx)/U,ry=(w.y-b.vy+G*dt)/U,rz=(w.z-b.vz)/U
 const v=max(.001,hypot(rx,ry,rz)),normal=(nx*rx+ny*ry+nz*rz),proj=abs(normal)/v
 const rate=b.drag*v*(.083+.917*proj),weight=rate*dt/(1+rate*dt)
 const lift=.46*normal*(1-.42*proj)
 b.vx+=U*weight*(rx+lift*(nx-normal*rx/(v*v)))
 b.vy+=U*weight*(ry+lift*(ny-normal*ry/(v*v)))-G*dt
 b.vz+=U*weight*(rz+lift*(nz-normal*rz/(v*v)))
 const load=b.mass*rate*normal/(1+rate*dt)
 const torque=max(-44,min(44,load*b.s.cp*b.scale/b.inertia))
 b.phase+=dt*(4.9+2.7*v+1.6*abs(b.twist))
 const pitchMoment=.78*sin(b.phase)-.38*sp+.25*(rx*sa+rz*ca)/v
 const rollMoment=.48*cos(b.phase*.71)+.52*(rx*ca-rz*sa)/v
 const blade=b.kind==='bamboo'
 b.flip=(b.flip+dt*torque*pitchMoment)/(1+dt*2.36)
 b.twist=(b.twist+dt*torque*rollMoment*(blade?1.47:1))/(1+dt*(blade?1.38:2.07))
 b.spin=(b.spin+dt*(2.1*(rx*nz-rz*nx)+.628*b.twist))/(1+dt*.77)
 b.pitch+=b.flip*dt;b.roll+=b.twist*dt;b.yaw+=b.spin*dt
 const x=b.x+dt*b.vx,z=b.z+dt*b.vz,old=b.y
 b.y+=dt*b.vy
 const radius=min(.173,b.s.w*b.scale*.47)
 const q=hit(x,z,b.y,radius)
 if(q){
  const clearance=gap(b)
  if(old+clearance>=q.h&&b.y<=q.h+clearance&&b.vy<=0&&q.type!=='stem'){
   b.floor=q.h;rest(b,true);return
  }
  if(b.vy>0&&old+radius<=q.base){b.y=q.base-radius;b.vy*=-.12}
  else deflect(b,q,radius)
 }else{b.x=x;b.z=z}
 if(catchPetal(b,p,old))return
 if(basin?.mesh.visible&&basin.open>.24){
  const r=hypot(b.x-basin.cx,b.z-basin.cz),y=basin.top-.38*r
  if(r<basin.radius&&old>=y&&b.y<=y){
   b.mode='canopy';b.wet=true;b.y=y+gap(b);b.vy=0
   b.theta=atan2(b.z-basin.cz,b.x-basin.cx);b.distance=r;return
  }
 }
 if(b.y>b.floor+.29)return
 const h=gap(b)
 if(b.y>h+b.floor)return
 if(b.vy>0){b.y=h+b.floor;return}
 if(!N.inside(b,plan.land[b.city][1])&&!N.onBridge(b)){
  // No secondary floating leaf on the story water.
  if(b.y<-.96)b.dead=true
  return
 }
 b.y=b.floor+h
 ground(b)
}
function simulate(b,p){
 b.age+=dt
 if(b.mode==='twig'){
  const q=branch(b.source,b.angle)
  if(!q){b.dead=true;return}
  b.x=q.x;b.y=q.y;b.z=q.z
  b.roll+=dt*(1.68+.9*sin(b.phase+b.age*14));b.pitch+=dt*.78
  if((b.hold-=dt)<=0){
   const a=wind(b.x,b.z,b.y,local)
   // A gust peels the outside lobe free before the stem lets go.
   // An edge-on fan picks up angular speed while still attached.
   if(b.kind==='ginkgo')b.twist+=min(5.4,1.46*a.gust)*(.56+.44*cos(b.phase))
   b.vx=.23*a.x;b.vz=.23*a.z;b.mode='air';b.age=0;b.source=null
  }
 }else if(b.mode==='air')fly(b,p)
 else if(b.mode==='slide')slide(b)
 else if(b.mode==='float')floatLeaf(b)
 else if(b.mode==='shoulder')slipPetal(b,p)
 else if(b.mode==='canopy'){
  if(!basin?.mesh.visible||basin.open<.23||b.distance>=basin.radius){b.mode='air';b.vy=-.16;return}
  b.distance+=dt*.87;b.x=basin.cx+cos(b.theta)*b.distance;b.z=basin.cz+sin(b.theta)*b.distance
  b.y=basin.top-.38*b.distance+gap(b)
 }else if(b.loose&&!b.stuck&&b.pinned<=clock&&front.w>0&&!b.wet&&d2(b,p)>.2025){
  const air=wind(b.x,b.z,0,local)
  if(air.gust>1.63+.21*b.scale){
   const speed=.622+.095*sin(b.phase)
   puff(b,air.x*speed,air.z*speed,1.57+random()*.95)
  }
 }
}
function foot(p,side,out){
 const a=p.angle||0,c=cos(a),s=sin(a),shoe=p.body?.shoes?.[side]
 const lateral=shoe?shoe.x*(p.root?.scale.x||U):0
 const ahead=shoe?shoe.z*(p.root?.scale.z||U)+.094:0
 out.x=p.x+c*lateral+s*ahead;out.z=p.z+c*ahead-s*lateral
 return out
}
const sole={},other={}
// Optional third argument to Audio.fx('step'/'land') overrides the coarse
// material region with the actual planted shoe. It never starts a rain loop.
function contactWetness(p){
 const q=foot(p,p.body?.phase>=.5?1:0,sole)
 if(depth(q.x,q.z)>=.196)return .79
 return S.town===3&&!N.onBridge(q)&&!covered(q.x,q.z)?.095:0
}
function pressure(p,q,speed,wheel){
 const heading=p.angle||0,dx=sin(heading),dz=cos(heading)
 const width=wheel?.052:.126,length=wheel?.098:.275,wet=depth(q.x,q.z)>=.196
 let nearest=null,best=Infinity,touched=0
 // A support patch pins first. Only its nearest loose neighbour is swept.
 for(const b of nearby){
  if(b.dead||b.stuck||b.floor>.035||b.mode==='held'||b.mode==='twig'||b.y>.134||b.pinned>clock)continue
  const x=b.x-q.x,z=b.z-q.z,d=x*x+z*z
  if(d>.59)continue
  const across=x*dz-z*dx,forward=x*dx+z*dz
  const contact=abs(across)<width+b.s.w*.24&&abs(forward)<length+b.s.l*.176
  if(contact){
   if(!b.wet&&b.kind!=='cherry'&&b.kind!=='green')touched++
   rest(b);b.pinned=clock+(wheel?.139:.314);b.loose=false
  }else if(abs(across)<width+.29&&forward>-.134&&forward<length+.352&&d<best&&b.mode!=='air'){
   nearest=b;best=d
  }
 }
 if(nearest&&!reduced){
  const b=nearest,side=(b.x-q.x)*dz-(b.z-q.z)*dx<0?-1:1
  const damp=b.wet||wet||depth(b.x,b.z)>=.196
  const f=min(1.63,.32+speed*.38)*(wheel?.61:1)*(damp?.47:1)
  const lift=damp||speed<.81?0:min(2,.46+.42*speed)
  puff(b,f*(dx+.79*side*dz),f*(dz-.79*side*dx),lift)
 }
 if(touched>=2&&!wheel)fx('step','leaves',q.x,q.z,.413,5)
 if(wet&&(!wheel||clock-lastWheel>.167)){
  const mag=wheel?.54:min(1.45,.677+speed*.235)
  const ring=ripple(q.x,q.z,mag)
  if(ring&&!wheel){
   prints[printIndex++%prints.length].set(q.x,q.z,0,heading)
   splash(q.x,q.z,S.town,mag)
  }
  if(wheel)lastWheel=clock
 }
}
function step(p,speed){
 if(!town||!p||held()||O.reduced||speed<=.025||p.altitude>.006||p.air>.015||p.jump&&!p.jump.landed)return
 if((p.x-streetX)**2+(p.z-streetZ)**2>4)refreshStreet(p)
 if(p.jump?.landed&&p.board){pressWheels(p,p.x,p.z,p.angle||0,false);return}
 const side=p.body?.phase>=.5?1:0
 foot(p,side,sole)
 if(p.body?.shoes)foot(p,1-side,other)
 // Guard the other supporting foot even when the first one sweeps past.
 if(p.body?.shoes&&p.body.shoes[1-side].y<.008)for(const b of nearby){
  if(!b.stuck&&b.mode==='rest'&&d2(b,other)<.046)b.pinned=clock+.144
 }
 pressure(p,sole,speed,false)
 needsPaint=true
}
function pressWheels(p,x,z,angle,cycle){
 const s=sin(angle),c=cos(angle)
 for(let k=-1;k<=1;k+=2){
  const front=cycle?(k<0?-.822:1.172):k*.222*(p.root?.scale?.z||U)
  for(let j=cycle?0:-1;j<=1;j+=2){
   const across=j*.18
   sole.x=x+front*s+across*c;sole.z=z+front*c-across*s
   pressure(p,sole,p.speed||1,true)
  }
 }
}
function wheels(p){
 const x=p.x-lastX,z=p.z-lastZ,d=hypot(x,z)
 const board=p.board||p.ride>.64,cycle=p.cycle>.76||p.mode==='bike'
 if(!reduced&&d>.001&&d<1.42&&(board||cycle)&&!(p.air>.01||p.altitude>.005)){
  const a=(p.angle||0)-lastAngle,turn=atan2(sin(a),cos(a)),n=ceil((d+abs(turn)*.45)/.111)
  // A swept wheel track remains continuous at 30 fps. Never draw a track
  // between teleports or while the wheels are off the ground.
  for(let j=1;j<=n;j++)pressWheels(p,lastX+x*j/n,lastZ+z*j/n,lastAngle+turn*j/n,cycle)
 }
 lastX=p.x;lastZ=p.z;lastAngle=p.angle||0
}

function emitAt(kind,stop,delay,offset=0){
 jobs.push({type:'leaf',kind,stop,when:clock+delay,offset})
}
function react(id,value){
 if(!town||!['A04','B01','X04','X06'].includes(id))return false
 const closed=value===false||value==='close'||value==='off'||value==='fold'||value==='收伞'
 if(closed&&id!=='X06')return true
 if(O.reduced){
  // The visual clock is frozen, but intentional feedback stays available.
  if(id==='B01')fx('bell','brass',bell?.stem.x??117.06,bell?.stem.z??-8.07,1,19)
  return true
 }
 if(id==='B01'){
  if(clock-(cool.get('bell')??-1)>.158){
   cool.set('bell',clock)
   if(bell)bell.shake=clock
   fx('bell','brass',bell?.stem.x??117.06,bell?.stem.z??-8.07,1,19)
  }
  // A second press may vibrate the trapped blade, never the whole street.
  if(!armed)return true
  ringTime=clock;armed=false
 }
 if(id==='X06'){
  if(closed&&basin&&basin.open>.01&&basin.open<=.58&&clock-(cool.get('fold')??-10)>.9)fold()
  return true
 }
 const last=cool.get(id)??-100
 if(clock-last<4)return true
 cool.set(id,clock)
 const p=stops[id]
 if(id==='A04'){
  front.set(p.x-2.08,p.z-2.7,0,3.58)
  emitAt('bamboo',p,.23);if(!low)emitAt('bamboo',p,.754,.49)
 }else if(id==='B01'){
  front.set(116.43,-8.31,0,4.42)
  emitAt('ginkgo',p,.32,-.1);if(!low)emitAt('ginkgo',p,.862,.49)
 }else if(id==='X04'){
  emitAt('green',p,.173,-.56)
  jobs.push({type:'drip',source:drains[4],when:clock+.08,dwell:.41})
 }
 return true
}
function processJobs(p){
 for(let i=jobs.length-1;i>=0;i--){
  const j=jobs[i]
  if(j.when>clock)continue
  if(j.type==='fold'){foldedTip();jobs.splice(i,1);continue}
  if(j.type==='drip'){
   const s=j.source
   if(d2(s,p)>542||!arrived(s.city)){jobs.splice(i,1);continue}
   if((s.block?built(s.block):trees.some(e=>e.kind==='green'&&e.page&&e.root.visible))&&plate){
    drip(s,j.dwell);jobs.splice(i,1);continue
   }
  }else{
   if(d2(j.stop,p)>576){jobs.splice(i,1);continue}
   let best=Infinity,chosen
   for(const e of trees){
    if(e.kind!==j.kind||!e.page||!e.root.visible||e.rise<.998)continue
    const d=d2(j.stop,e)
    if(d<best&&d<128){best=d;chosen=e}
   }
   if(chosen){
    const angle=atan2(j.stop.z-chosen.z,j.stop.x-chosen.x)+j.offset
    if(release(chosen,angle,p)){jobs.splice(i,1);continue}
   }
  }
  if(clock-j.when>2.9)jobs.splice(i,1)
 }
}
function ambient(p){
 if(clock>nextRain){
  nextRain=clock+2.59+random()*3.57+(low?3.5:0)
  let choice=null,best=Infinity
  if(plate)for(const q of drains){
   const d=d2(p,q)
   if(d>225||!arrived(q.city)||q.block&&!built(q.block)||q.name==='blossom'&&!trees.some(e=>e.kind==='green'&&e.page))continue
   if(q.name==='sill'&&!(Bay.Climate?.rain>.04))continue
   if(q.name==='blossom'&&clock-(cool.get('X04')??-10)<3.6)continue
   const score=d*(.66+.63*random())
   if(score<best){choice=q;best=score}
  }
  if(choice)drip(choice,.794+random()*.617)
 }
 if(clock>nextFall){
  nextFall=clock+5.89+random()*6.88+(low?7:0)
  if(!plate||nearby.some(b=>b.mode==='twig'||b.mode==='air'))return
  let best=Infinity,tree
  for(const e of trees){
   if(!e.page||!e.root.visible||e.rise<.998||!arrived(e.city)||e.kind==='green')continue
   const r=d2(e,p)
   if(r>250||e.city===2&&d2(p,stops.B01)<46&&clock-ringTime<9)continue
   const score=(r+4)*(.5+random())
   if(score<best){tree=e;best=score}
  }
  if(tree&&nearby.filter(b=>b.shed&&d2(b,p)<406).length<(low?4:10)){
   release(tree,atan2(p.z-tree.z,p.x-tree.x)+random()*.86-.43,p)
  }
 }
}
function settle(){
 jobs.length=drops.length=0
 if(basin)basin.rings.length=0
 for(const r of [...ripples,...prints])r.z=3
 for(const b of leaves){
  if(b.mode==='rest'||b.mode==='held')continue
  if(b.mode==='twig'||b.mode==='canopy'||b.mode==='shoulder'||b.y>.31)b.dead=true
  else rest(b)
 }
 front.w=0;uniforms.bayApproach.value=0
 if(Bay.Models?.common?.bayGust)Bay.Models.common.bayGust.value.z=0
 if(bell){bell.tilt=bell.rate=0;bell.shake=-10}
 needsPaint=true
}
function advance(p){
 clock+=dt
 for(const r of ripples)if(r.z<2)r.z+=dt
 for(const r of prints)if(r.z<2)r.z+=dt
 air(dt,p)
 if(jobs.length)processJobs(p)
 ambient(p)
 for(const b of nearby)if(!b.dead&&b.mode!=='held'&&(b.mode!=='rest'||b.loose&&front.w>0)){
  simulate(b,p);needsPaint=true
 }
 if(drops.length)needsPaint=true
 for(let i=drops.length-1;i>=0;i--){
  const d=drops[i]
  if(d2(d,p)<1024)fallDrop(d,p)
  else d.dead=true
  if(d.dead)drops.splice(i,1)
 }
}
function init(parent){
 if(town)return root
 town=parent;root.name='叶背与檐水';parent.add(root)
 setupStreet();setupMeshes();setupHardware();scatter()
 if(Bay.petalPlate)installPlate(Bay.petalPlate)
 else if(Bay.load)Promise.resolve(Bay.load('assets/rig-petals.js')).then(()=>installPlate(Bay.petalPlate)).catch(()=>{
  // A missing local envelope should never interrupt navigation or reading.
  if(Bay.test)console.warn('倒影与枝端采样尚未载入')
 })
 nextRain=.46;nextFall=1.28
 return root
}
function update(delta,p){
 if(!town||!p||S.paused||globalThis.document?.hidden)return
 const elapsed=Number.isFinite(delta)&&delta>0&&delta<=.2?delta:0
 low=O.quality==='low'||O.quality==='auto'&&Bay.View?.quality===0
 const now=!!O.reduced
 if(now!==reduced){reduced=now;lag=0;if(now)settle();needsPaint=true}
 uniforms.bayMoving.value=reduced?0:1
 if(S.opening){root.visible=false;return}
 root.visible=true
 const moved=(p.x-streetX)**2+(p.z-streetZ)**2
 if(activeCity!==S.town||moved>2.25||clock>=refresh)refreshStreet(p)
 for(const q of details)if(!q.static)q.object.visible=arrived(q.city)&&built(q.block)&&d2(q,p)<978
 updateBasin(p)
 if(!reduced){
  lag+=elapsed
  while(lag>=dt-1e-9){lag-=dt;advance(p)}
  if(bell&&clock-bell.shake<.85||basin?.rings.length&&clock-basin.rings.at(-1).t<.56)needsPaint=true
 }
 wheels(p)
 updateBell(p)
 updateWater(p)
 if(needsPaint)paint(p)
}
Bay.Currents={init,update,step,react,wind,glsl,uniforms,depth,covered,contactWetness}
if(Bay.test)Bay.Currents.inspect=()=>({root,clock,plate,leaves,nearby,drops,trees,front,armed,
 bell,basin,ripples,prints,jobs,batches,drains,low,reduced,kerb,hit,branch})
})()
