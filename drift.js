/* 云湾 · 海风。模型均在本地生成，沿用街景的正交相机和湖面标高。 */
(()=>{
'use strict'
if(!window.ModelKit||!window.Bay)return
const {T,V,make,random}=ModelKit,{state:S,settings:O,smooth}=Bay
const {sin,cos,PI,min,max,abs,hypot,floor,ceil,sqrt,atan2}=Math
const sea=-.837,TAU=PI*2,az=PI/5,rx=cos(az),rz=-sin(az),pitch=sin(34*PI/180),lift=cos(34*PI/180)
const vessels=[],banks=[],sky={value:new T.Vector4()},rain={value:0},clock={value:0}
const light=V(),sun={value:light},solarPower={value:1},weather={sky,rain,clock,sun,solarPower}
let view,world,mist

// Closed, disjoint corridors inside the southern viaduct. The centre lane
// turns before the leaf stream at 竹溪桥. Bow points along local +X.
const lanes=[
 [[-18,77.3],[-5,77],[6,75.5],[11,75],[14.2,76.3],[15.2,79],[14,81.9],[10,83.2],[-6,83.6],[-25,83.4],[-33,81.9],[-38,78.8],[-41,73],[-40,69],[-36,68],[-32,71.4],[-27,75.3]],
 [[38.6,77.4],[36.4,78.4],[35.9,80.5],[37.9,82.4],[44,83.1],[60,83.9],[78,84.9],[92,85],[97,83.5],[98.4,80.3],[96.6,77.6],[91,76.5],[81,77.3],[70,79.5],[57,81.1],[47,79.6]],
 [[26.5,70.8],[22.2,73.7],[21.3,78],[22.3,81.5],[25.1,82.7],[29,80.2],[30.8,75.5],[30.6,71],[29.2,69.9]]
]
const navy='#1a4965',blue='#287eab',cream='#fff6dd',teak='#ae6c3c',red='#ea5833',brass='#dfac59',ink='#51382d'
function hull(m,length,beam,cap,body,strake,deck){
 const sections=[[-1,.54,.08],[-.91,.85,.035],[-.62,.99,0],[-.26,1,0],[.29,1,.005],[.57,.92,.03],[.78,.68,.087],[.93,.33,.16],[1,.015,.22]]
 const pt=(i,s,y,w)=>{const [x,b,a]=sections[i];return [x*length*(.966+.034*(y+.24)/(cap+.24)),y+a*(y+.23),s*b*beam*w]}
 for(const s of [-1,1])for(let i=0;i<sections.length-1;i++){
  const quad=(a,b,c,d,tint)=>m.face(s>0?[a,b,c,d]:[a,d,c,b],tint)
  const band=(y,w,Y,W,tint)=>quad(pt(i,s,y,w),pt(i+1,s,y,w),pt(i+1,s,Y,W),pt(i,s,Y,W),tint)
  band(-.24,.68,.087,.89,navy);band(.087,.89,cap-.125,1,body)
  band(cap-.125,1,cap-.066,1.014,strake);band(cap-.066,1.014,cap,1,body)
  quad(pt(i,s,cap,1),pt(i+1,s,cap,1),pt(i+1,s,cap,0),pt(i,s,cap,0),deck)
  if(i===0||i===sections.length-2){
   const j=i===0?0:i+1
   for(const [y,w,Y,W,tint] of [[-.24,.68,.087,.89,navy],[.087,.89,cap-.125,1,body],[cap-.125,1,cap-.066,1.014,strake],[cap-.066,1.014,cap,1,body]]){
    const q=[pt(j,s,y,0),pt(j,s,y,w),pt(j,s,Y,W),pt(j,s,Y,0)]
    quad(...(j?q.reverse():q),tint)
   }
  }
 }
}
function rails(m,xs,width,y,h,metal){
 for(const sign of [-1,1]){
  let prev
  for(const [x,w=1,a=0] of xs){
   const p=[x,y+h+a,width*sign*w]
   m.rod([x,y+a,width*sign*w],p,.022,metal,6)
   if(prev)m.rod(prev,p,.027,metal,6)
   prev=p
  }
 }
}
function pennant(m,x,y,z,color){
 m.rod([x,y,z],[x,y+.78,z],.025,ink)
 m.using(ModelKit.materials.sheet,()=>{
  m.face([[x,y+.75,z],[x-.32,y+.7,z+.088],[x-.32,y+.43,z+.088],[x,y+.472,z]],color)
  m.face([[x-.32,y+.7,z+.088],[x-.72,y+.53,z-.04],[x-.32,y+.43,z+.088]],color)
 })
}
function ferry(m,lit){
 hull(m,3.32,1.12,.62,cream,blue,'#d5a672')
 rails(m,[[-3.04,.82],[-2.39,.96],[-1.8],[1.53],[2.16,.82,.06],[2.69,.56,.12],[3.14,.19,.19]],1,.634,.42,cream)
 m.box(-.16,1.154,0,3.82,1.076,1.706,cream,.092)
 m.box(-.16,.795,0,3.85,.242,1.726,blue,.042)
 for(const s of [-1,1]){
  for(let i=0;i<6;i++){
   const x=-1.715+i*.618
   m.box(x,1.325,s*.854,.565,.594,.046,navy)
   m.using(lit,()=>m.box(x,1.327,s*.882,.501,.486,.026,'#578f9e'))
   m.box(x,1.521,s*.9,.45,.026,.014,'#b7dbd8')
  }
  for(const x of [-2.4,2.22]){
   m.rod([x-.09,1,s*.868],[x,.54,s*1.002],.027,cream)
   m.cyl(x,.535,s*1.035,.097,.413,navy,9)
  }
  m.ring(-1.78,.91,s*.977,.202,.055,red,[0,0,0])
  for(const a of [-1,1])m.box(-1.78+.207*a,.91,s*.98,.096,.086,.11,cream)
  m.using(lit,()=>m.box(s*1.754-.01,1.344,0,.049,.537,1.414,'#47879c'))
  m.box(1.79,1.337,.263*s,.043,.606,.049,cream)
 }
 m.box(-.147,1.748,0,4.267,.181,2.006,blue,.081)
 m.box(-.147,1.845,0,4.138,.093,1.925,cream,.042)
 m.box(.87,2.111,0,1.361,.527,1.452,cream,.078)
 m.using(lit,()=>m.box(.87,2.158,0,1.395,.317,1.481,'#346580',.056))
 m.box(.87,2.417,0,1.564,.172,1.623,blue,.07)
 for(const s of [-1,1])m.box(1.559,2.149,s*.324,.024,.371,.045,cream)
 m.box(-1.064,2.16,0,.47,.59,.602,red,.09,[0,0,.17])
 m.box(-1.122,2.454,0,.498,.15,.63,navy,.055,[0,0,.17])
 m.rod([.55,2.49,0],[.55,2.97,0],.03,navy)
 m.using(lit,()=>m.ball(.55,2.98,0,.086,.086,.086,'#fff2b3',7))
 pennant(m,-2.83,.67,0,red)
}
function barge(m,lit){
 hull(m,3.62,1.075,.59,'#7c4028',brass,'#ca8c4c')
 rails(m,[[-3.23,.79,.04],[-2.58,.95],[-1.98],[-1.17],[-.42],[.42],[1.17],[1.98],[2.58,.8,.068],[3.23,.32,.143]],1,.598,.406,'#823f26')
 m.box(0,.75,0,4.259,.363,1.754,teak)
 m.using(lit,()=>m.box(0,1.427,0,4.122,1.056,1.589,'#bd8b53'))
 for(const s of [-1,1]){
  for(let j=-3;j<=3;j++){
   m.box(.7*j,1.349,s*.836,.086,1.534,.11,ink)
   m.box(.7*j,1.925,s*.846,.165,.172,.16,'#97442b')
   if(j<3)m.box(.7*j+.35,1.475,s*.817,.03,1.04,.047,teak)
  }
  for(const y of [1.02,1.706,1.884])m.box(0,y,s*.836,4.21,.054,.063,ink)
  m.box(0,2.008,s*.89,4.587,.165,.196,'#95452b')
  for(const j of [-1,1]){
   const x=2.235*j,z=.957*s
   m.rod([x,1.56,z],[x,2.149,z],.022,ink)
   m.using(lit,()=>m.ball(x,1.687,z,.123,.182,.123,'#ff6224',8))
   m.cyl(x,1.471,z,.058,.144,brass,6)
  }
 }
 // Flared corners and the lifted ceramic ridge of the cabin.
 const tile=(j,k,s)=>[j*.452,2.555-.487*k+.21*(abs(j)/6)**5*(.55+k),s*k*1.188]
 for(const s of [-1,1]){
  for(let j=-6;j<6;j++){
   const q=[tile(j,1,s),tile(j+1,1,s),tile(j+1,0,s),tile(j,0,s)]
   m.face(s>0?q:q.reverse(),'#304c4c')
   m.rod(tile(j,1,s),tile(j+1,1,s),.066,brass,7)
  }
  for(let j=-6;j<=6;j++)m.rod(tile(j,0,s),tile(j,1,s),j%6===0?.062:.036,'#4c7167',7)
 }
 for(let j=-6;j<6;j++)m.rod(tile(j,0,1),tile(j+1,0,1),.083,'#53796a')
}
function cutter(m,lit){
 hull(m,2.26,.731,.413,cream,'#327f8a','#ce9960')
 m.box(-.035,.539,0,1.41,.274,.956,cream,.083)
 m.box(-.035,.605,0,1.43,.111,.967,navy,.04)
 m.box(-.035,.693,0,1.49,.091,1.015,cream,.044)
 m.rod([.23,.58,0],[.23,4.695,0],.039,ink,8,.57)
 m.rod([.23,1.03,0],[-1.9,1.19,.416],.034,teak)
 m.rod([.23,4.426,0],[2.142,.613,0],.012,ink,5)
 // The two sails have different draft, seam lines and foot angles.
 m.using(ModelKit.materials.sheet,()=>{
  for(const jib of [false,true]){
   const rows=12,N=6
   function fabric(i,j){
    const u=i/N,v=j/rows,t=u*(1-v)
    return [(jib?.431:.13)+(jib?1.584:-2.006)*t,
     (jib?.874:1.086)+(jib?3.055:3.314)*v+(jib?-.155:.161)*t,
     (jib?-.048:.04)+t*(jib?.025:.186)+(jib?.169:.319)*sin(PI*u)*(1-v)]
   }
   for(let j=0;j<rows;j++)for(let i=0;i<N;i++){
    const patch=[fabric(i,j),fabric(i+1,j),fabric(i+1,j+1)]
    if(j<rows-1)patch.push(fabric(i,j+1))
    m.face(patch,j===1&&!jib?'#4293aa':j===0?'#f3bc68':jib?'#fffcf4':j%3===0?'#fbedd3':'#fff9e8')
   }
  }
 })
 pennant(m,.23,4.014,0,red)
 m.using(lit,()=>m.ball(.23,4.82,0,.061,.061,.061,'#fff3b4',7))
 m.ring(-1.553,.466,0,.174,.051,red)
}

// Dynamic water detail lives on a depth-tested patch. The static reflection
// atlas is cached by Terrain, so a moving boat must never be baked into it.
const waterVS=`
 varying vec2 p,lake;
 void main(){
  p=position.xz;
  lake=(modelMatrix*vec4(position,1.)).xz;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
 }`
const waterFS=`
 varying vec2 p,lake;
 uniform vec2 solar,mirror,halfSize;
 uniform float solarPower;
 uniform vec4 sky;
 uniform float rain,clock,fade;
 uniform mat3 heel;
 // Project a lamp through its actual roll and heave. Test the reflected
 // ray at the deck before adding a broken highlight to this boat's patch.
 uniform float dkHeave;
 float dkImage(vec2 q,vec3 local,vec2 axis,float width){
  vec3 src=heel*local;
  float h=src.y+dkHeave;
  vec2 offset=q-src.xz-mirror*h;
  vec2 hit=src.xz+mirror*(h-.607);
  float visible=1.;
  #ifdef WOOD
   visible=smoothstep(.922,1.051,max(abs(hit.y),abs(hit.x)*.316));
  #elif defined(FERRY)
   vec2 pilot=src.xz+mirror*(h-2.503)-vec2(.87,0.);
   visible=smoothstep(.719,.859,max(abs(pilot.y),abs(pilot.x)));
   visible*=smoothstep(.951,1.117,max(abs(hit.y),abs(hit.x)*.359));
  #endif
  vec2 d=vec2(dot(offset,vec2(axis.y,-axis.x)),.41*dot(offset,axis))/width;
  return visible*(1.-smoothstep(.083,1.,dot(d,d)));
 }
 float wedge(vec2 a,vec2 b){return a.x*b.y-a.y*b.x;}
 float edge(vec2 p,vec2 a,vec2 b){return wedge(b-a,p-a)/max(.001,length(b-a));}
 float triangle(vec2 q,vec2 a,vec2 b,vec2 c,float w){
  float s=sign(wedge(b-a,c-a));
  float d=min(min(s*edge(q,a,b),s*edge(q,b,c)),s*edge(q,c,a));
  return smoothstep(-w,w,d);
 }
 vec2 projectToLake(vec3 v,vec2 dir){
  vec3 a=heel*v;
  return a.xz+dir*a.y;
 }
 #ifdef SAIL
 float canvas(vec2 q,vec2 d,float w){
  vec2 a=projectToLake(vec3(.13,1.09,.04),d),b=projectToLake(vec3(-1.88,1.25,.41),d);
  vec2 c=projectToLake(vec3(.13,4.4,.04),d),j=projectToLake(vec3(.43,.87,-.05),d);
  vec2 k=projectToLake(vec3(2.015,.72,-.02),d),l=projectToLake(vec3(.43,3.93,-.05),d);
  return max(triangle(q,a,b,c,w),triangle(q,j,k,l,w));
 }
 #endif
 float oval(vec2 q,vec2 span,float w){
  float d=length(q/span);
  return 1.-smoothstep(1.-w,1.+w,d);
 }
 float cabin(vec2 q,vec2 d,vec2 box,float h,float w){
  float t=clamp(dot(q/box,d/box)/max(dot(d/box,d/box),.0001),.5,h);
  vec2 r=abs(q-d*t)-box;
  return 1.-smoothstep(-w,w,max(r.x,r.y));
 }
 void main(){
  // Wave phase stays fixed to the lake as the boat turns. A second set of
  // shorter cross-waves breaks up both edges of the reflected sail.
  float u=dot(lake,vec2(.587785,.809017)),v=dot(lake,vec2(.809017,-.587785));
  float swell=sin(7.86*u+1.71*clock+.71*v+1.47*sin(v*2.55-u*.71));
  float crossWave=sin(16.4*u-2.11*clock-1.13*v+1.21*sin(2.9*v+.47*clock));
  float ripple=.079*swell+.045*crossWave;
  float comb=sin(22.8*u+.99*clock+1.41*v+1.84*swell+.75*crossWave);
  float wave=(.093*crossWave+.055*comb+.044*swell)*(1.+rain*.26);
  vec2 q=p+ripple*mirror+wave*vec2(mirror.y,-mirror.x);
  float ao=oval(p,halfSize*vec2(1.08,1.38),.36);
  float umbra=oval(p-.29*solar,halfSize,.12);
  float hull=oval(q-.42*mirror,halfSize,.09);
  float reflection,glints=0.;
  vec3 tint;
  #ifdef SAIL
    umbra=max(umbra,canvas(p+.34*ripple*mirror,solar,.092));
    reflection=canvas(q,mirror,.117);
    float trough=smoothstep(.36,1.12,.76*comb+.34*crossWave-.29*swell);
    reflection*=1.-.82*trough;
    tint=mix(vec3(.14,.39,.44),vec3(.91,.934,.866),reflection);
  #else
    #ifdef WOOD
     vec2 box=vec2(2.15,.87);
     float height=2.27;
     tint=vec3(.211,.214,.181);
    #else
     vec2 box=vec2(1.94,.862);
     float height=1.78;
     tint=vec3(.69,.81,.81);
    #endif
    umbra=max(umbra,cabin(p,solar,box,height,.133));
    reflection=cabin(q,mirror,box,height,.14);
    vec2 door=q-1.36*mirror;
    glints=oval(door,vec2(2.37,1.25),.14)*smoothstep(.06,.21,abs(fract(door.x*1.47)-.5));
    tint=mix(tint,mix(vec3(.134,.27,.32),vec3(1.,.664,.258),sky.y),glints);
  #endif
  float transmission=ycTransmission(vec3(lake.x,-.837,lake.y));
  float shade=max(ao*(.49-.105*sky.x),umbra*.46*solarPower*transmission);
  float r=max(.39*hull,.505*reflection)*(.85+1.25*ripple+.108*comb);
  tint*=1.-sky.x*(.52-.45*glints);
  float a=r+shade*(1.-r);
  vec3 color=mix(vec3(.046,.182,.206)*(1.-.57*sky.x),tint,r/max(.001,a));
  if(sky.y>.001&&fade>.02){
   vec2 axis=normalize(mirror);
   float lamp=0.;
   #ifdef WOOD
    lamp=dkImage(q,vec3(2.235,1.687,.957),axis,.193)+dkImage(q,vec3(2.235,1.687,-.957),axis,.193)
        +dkImage(q,vec3(-2.235,1.687,.957),axis,.193)+dkImage(q,vec3(-2.235,1.687,-.957),axis,.193);
    vec3 amber=vec3(1.,.361,.086);
   #elif defined(FERRY)
    lamp=.63*dkImage(q,vec3(.55,2.98,0.),axis,.132);
    vec3 amber=vec3(1.,.756,.364);
   #else
    lamp=.44*dkImage(q,vec3(.23,4.82,0.),axis,.119);
    vec3 amber=vec3(1.,.756,.364);
   #endif
   float shine=clamp(lamp*sky.y*fade*(.327+.189*comb+.083*crossWave),0.,.68);
   if(shine>.0001){
    float alpha=a+(1.-a)*shine;
    color=(color*a*(1.-shine)+amber*shine)/max(.0001,alpha);
    a=alpha;
   }
  }
  gl_FragColor=vec4(color,a*fade);
 }`
function waterline(i,extent){
 const uniforms={...weather,solar:{value:new T.Vector2()},mirror:{value:new T.Vector2()},halfSize:{value:extent},heel:{value:new T.Matrix3()},dkHeave:{value:0},fade:{value:1}}
 const climate=Bay.Climate
 if(climate)Object.assign(uniforms,{ycLayer:climate.uniforms.ycLayer,ycClouds:climate.uniforms.ycClouds})
 const filter=climate?.cloudLight||'float ycTransmission(vec3 p){return 1.;}\n'
 const material=new T.ShaderMaterial({uniforms,vertexShader:waterVS,fragmentShader:filter+waterFS,
  transparent:true,depthWrite:false,defines:[{FERRY:1},{WOOD:1},{SAIL:1}][i]})
 const g=new T.PlaneGeometry(1,1).rotateX(-PI*.5)
 g.attributes.position.setUsage(T.DynamicDrawUsage)
 const mesh=new T.Mesh(g,material)
 mesh.renderOrder=3;mesh.name='船底 · 日影与倒影';mesh.frustumCulled=false
 return mesh
}
function footprint(b,c,s,t){
 const {contact,extent,model}=b,u=contact.material.uniforms,eye=view.eye
 const lightDir=u.solar.value,ref=u.mirror.value
 lightDir.set(-(light.x*c+light.z*s)/light.y,(light.x*s-light.z*c)/light.y)
 ref.set((eye.x*c+eye.z*s)/eye.y,(-eye.x*s+eye.z*c)/eye.y)
 model.updateMatrix();u.heel.value.setFromMatrix4(model.matrix);u.dkHeave.value=model.position.y;u.fade.value=t
 const a=contact.geometry.attributes.position,h=b.i===2?4.9:2.58
 const x0=h*min(0,ref.x,lightDir.x)-extent.x*1.53,x1=h*max(0,ref.x,lightDir.x)+extent.x*1.53
 const z0=h*min(0,ref.y,lightDir.y)-extent.y*2.34,z1=h*max(0,ref.y,lightDir.y)+extent.y*2.34
 a.setXYZ(0,x0,0,z0);a.setXYZ(1,x1,0,z0);a.setXYZ(2,x0,0,z1);a.setXYZ(3,x1,0,z1);a.needsUpdate=true
}
// Bow wave, diverging feathers and the narrow screw wash share a curved
// strip, sampled in metres along the actual track behind the stern.
const slices=32
function trail(i){
 const g=new T.BufferGeometry(),idx=[],uv=[]
 for(let j=0;j<=slices;j++){
  const k=2*j
  uv.push(-1,j/slices,1,j/slices)
  if(j<slices)idx.push(k,k+1,k+2,k+2,k+1,k+3)
 }
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 g.setAttribute('position',new T.BufferAttribute(new Float32Array(6*(slices+1)),3).setUsage(T.DynamicDrawUsage));g.setIndex(idx)
 const material=new T.ShaderMaterial({uniforms:{...weather,fade:{value:1},beam:{value:[1.12,1.075,.731][i]},lengths:{value:[3.32,3.62,2.26][i]}},
  defines:i===2?{SAIL:1}:{},transparent:true,depthWrite:false,
  vertexShader:`
   varying vec2 mark;
   void main(){
    mark=uv;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
   }`,
  fragmentShader:`
   varying vec2 mark;
   uniform float clock,fade,beam,lengths;
   uniform vec4 sky;
   void main(){
    float j=mark.y,dist=j*lengths*4.22;
    float film=sin(dist*6.5-clock*3.3+mark.x*4.4)*.027+.021*sin(dist*13.-clock*2.3);
    float r=abs(mark.x)*(beam*1.86+.204*dist);
    float edge=beam*(.12+.85*smoothstep(0.,.72,dist/lengths))+.166*dist+film;
    float d=abs(r-edge);
    float soft=max(.037,.64*fwidth(r-edge));
    float line=1.-smoothstep(.021,.079+soft,d);
    float foam=1.-smoothstep(.0,.31+soft,d);
    float trail=1.-smoothstep(.014,.076+soft,abs(r-edge*.73+film*2.));
    float alpha=.71*line+.197*foam+.326*trail*smoothstep(.17,.39,j);
    #ifndef SAIL
     float prop=1.-smoothstep(.04,.43+.65*j,abs(r+.11*sin(4.*dist-3.3*clock)));
     alpha+=prop*smoothstep(.428,.51,j)*(.36+film*5.);
    #endif
    alpha*=(.86+film*4.)*smoothstep(0.,.057,j)*(1.-smoothstep(.28,1.,j));
    gl_FragColor=vec4(mix(vec3(.94,1.,.963),vec3(.52,.72,.79),sky.x),alpha*fade);
   }`})
 const mesh=new T.Mesh(g,material)
 mesh.name='船艉 · 细浪';mesh.frustumCulled=false;mesh.renderOrder=4
 return mesh
}
const point=V(),before=V(),after=V()
// The three boats are rigid in model space. Shade just the hull, rails,
// wrappings and sails. No per-frame world list, scene light or extra draw.
const deckShader=`
 varying vec3 dkSite,dkNorm;
 uniform vec2 dkPower;
 float dkLight(vec3 d,vec3 n,float reach){
  float r2=dot(d,d),r=r2+.111;
  return max(0.,dot(d,n))*inversesqrt(r)/r*(1.-smoothstep(.44,1.,r2/(reach*reach)));
 }
 float dkCabin(vec3 origin,vec3 target){
  // The warm paper panels transmit their own light. They also screen a
  // hanging lamp on the other side of the cabin.
  vec3 path=target-origin;
  vec3 inv=(2.*step(vec3(0.),path)-1.)/max(abs(path),vec3(.0001));
  vec3 d=vec3(0.,1.427,0.)-origin,ext=vec3(2.061,.528,.7945);
  vec3 a=(d-ext)*inv,b=(d+ext)*inv;
  vec3 lo=min(a,b),hi=max(a,b);
  float t0=max(0.,max(lo.x,max(lo.y,lo.z)));
  float t1=min(.99,min(hi.x,min(hi.y,hi.z)));
  return 1.-smoothstep(.0,.118,(t1-t0)*length(path));
 }
 vec3 dkGlow(vec3 p,vec3 n){
  vec3 soft=vec3(1.,.558,.199);
  vec2 side=step(vec2(0.),p.xz)*2.-1.;
  if(dkPower.x<.5){
   // Ferry. Windows radiate outwards. The two roofs cut off the spaces
   // above and below them. Only the exposed top catches the mast light.
   float e=0.;
   if(p.y>.595&&p.y<1.674){
    float i=clamp(floor((p.x+1.715)/.618+.5),0.,5.);
    vec3 windowRay=vec3(-1.715+i*.618,1.327,.895*side.y)-p;
    float sideBeam=smoothstep(.858,.96,abs(p.z));
    e+=.191*sideBeam*dkLight(windowRay,n,1.254);
    vec3 endRay=vec3(1.7785*side.x-.01,1.344,clamp(p.z,-.633,.633))-p;
    e+=.176*smoothstep(1.747,1.917,abs(p.x+.01))*dkLight(endRay,n,1.57);
   }else if(p.y>=1.882&&p.y<=2.34){
    vec2 rel=p.xz-vec2(.87,0.);
    vec2 q=clamp(rel,vec2(-.698,-.741),vec2(.698,.741))-rel;
    e+=.108*smoothstep(.0,.12,length(q))*dkLight(vec3(q.x,2.158-p.y,q.y),n,1.347);
   }else if(p.y>2.439){
    e+=.066*dkLight(vec3(.55,2.98,0.)-p,n,1.165);
   }
   return e*soft;
  }
  if(dkPower.x<1.5){
   // Closest pair of corner lamps. The other end is farther than their
   // falloff radius, even on the centre line. No rays through the roof.
   if(p.y<.572||p.y>2.401)return vec3(0.);
   vec3 lamp=vec3(2.235*side.x,1.687,.957);
   float corner=dkLight(lamp-p,n,1.78)*dkCabin(lamp,p);
   lamp.z=-.957;
   corner+=dkLight(lamp-p,n,1.78)*dkCabin(lamp,p);
   float clear=1.-smoothstep(1.927,2.092,p.y)*smoothstep(-.19,.31,n.y);
   vec2 q=clamp(p.xz,vec2(-2.061,-.7945),vec2(2.061,.7945))-p.xz;
   float outward=smoothstep(.0,.158,length(q))*(1.-smoothstep(1.884,2.018,p.y));
   float paper=dkLight(vec3(q.x,1.427-p.y,q.y),n,1.359)*outward;
   return vec3(1.,.254,.043)*(.292*clear*corner)+vec3(1.,.437,.126)*(.167*paper);
  }
  // A tiny high mast lamp grazes the folded canvas. A slight transmission
  // is possible through a thin sail, never down at the hull.
  if(p.y<3.33)return vec3(0.);
  vec3 d=vec3(.23,4.82,0.)-p;
  return soft*.094*(dkLight(d,n,1.49)+.18*dkLight(d,-n,1.49));
 }
`
function deckLight(model,i,lit){
 const level={value:new T.Vector2(i,0)}
 model.traverse(o=>{
  if(!o.isMesh||o.material===lit)return
  const base=o.material
  if(base!==ModelKit.materials.mass&&base!==ModelKit.materials.sheet)return
  const mat=base.clone(),hook=base.onBeforeCompile,key=base.customProgramCacheKey()
  mat.customProgramCacheKey=()=>key+'-boat-local-1'
  mat.onBeforeCompile=function(s,renderer){
   hook.call(this,s,renderer)
   s.uniforms.dkPower=level
   s.vertexShader='varying vec3 dkSite,dkNorm;\n'+s.vertexShader.replace('#include <begin_vertex>',`
    #include <begin_vertex>
    dkSite=position;dkNorm=normal;`)
   s.fragmentShader=deckShader+s.fragmentShader.replace('#include <opaque_fragment>',`
    if(dkPower.y>.001){
     vec3 dkN=dkNorm*inversesqrt(max(.0001,dot(dkNorm,dkNorm)));
     #ifdef DOUBLE_SIDED
      dkN*=gl_FrontFacing?1.:-1.;
     #endif
     outgoingLight+=dkGlow(dkSite,dkN)*dkPower.y*(diffuseColor.rgb+.024);
    }
    #include <opaque_fragment>`)
  }
  o.material=mat
 })
 return level
}
function makeBoat(i){
 const curve=new T.CatmullRomCurve3(lanes[i].map(([x,z])=>V(x,0,z)),true)
 curve.arcLengthDivisions=1200;curve.updateArcLengths()
 const length=curve.getLength(),samples=curve.getSpacedPoints(800)
 const extent=new T.Vector2([3.32,3.62,2.26][i],[1.12,1.075,.731][i])
 const lit=new T.MeshLambertMaterial({vertexColors:true})
 const model=make(['青屿 · 渡轮','湖心 · 画舫','白鹭 · 单桅帆船'][i],m=>[ferry,barge,cutter][i](m,lit),false)
 const root=new T.Group(),contact=waterline(i,extent),foam=trail(i),localGlow=deckLight(model,i,lit)
 root.name=model.name+' · 航线';root.add(contact,model);world.add(root,foam)
 contact.position.y=.014;foam.position.y=sea+.023
 const sample=(d,target)=>{
  let f=(d/length%1+1)%1*800,k=floor(f)
  return target.lerpVectors(samples[k],samples[k+1],f-k)
 }
 vessels.push({i,model,root,contact,lit,foam,extent,sample,length,localGlow,speed:[1.58,1.26,1.09][i]})
}
function cruise(b,t){
 const {i,model,root,lit,foam,extent,sample,speed}=b,now=clock.value,d=now*speed
 sample(d,point)
 const x=point.x,z=point.z
 const dx=x-view.mid.x,dz=z-view.mid.z,up=-pitch*(dx*-rz+dz*rx)
 const visible=abs(dx*rx+dz*rz)<view.w*.5+15&&up<view.camera.top+15&&up>view.camera.bottom-15
 root.visible=foam.visible=visible
 b.localGlow.value.y=visible?sky.value.y*t:0
 if(!visible)return
 sample(d-1.25,before);sample(d+1.25,after)
 const angle=atan2(after.z-before.z,after.x-before.x),c=cos(angle),s=sin(angle)
 const heel=((before.x+after.x-2*x)*s-(before.z+after.z-2*z)*c)*.09
 root.position.set(x,sea,z);root.rotation.y=-angle
 const wave=now*1.713+2.43*i
 model.rotation.set(.032*sin(wave)+heel,.0,.012*sin(.76*wave+.8))
 model.position.y=.031*sin(wave*.878)-.22*(1-t)
 model.scale.setScalar(t)
 lit.emissive.setHex(i===1?0xff7624:0xffb851).multiplyScalar((i===1?.204:.027)+sky.value.y*.98)
 footprint(b,c,s,t)
 foam.material.uniforms.fade.value=t
 const a=foam.geometry.attributes.position,L=extent.x
 for(let j=0;j<=slices;j++){
  const dist=L*4.22*j/slices,q=L-dist
  let cx=x+c*q,cz=z+s*q,tx=c,tz=s
  if(q<0){
   // Use the swept path at the stern. Blend into the tangent under the hull.
   sample(d+q,point);sample(d+q-.6,before);sample(d+q+.6,after)
   const k=smooth(0,L*1.4,-q),u=after.x-before.x,v=after.z-before.z,r=1/hypot(u,v)
   tx+=(u*r-c)*k;tz+=(v*r-s)*k;cx+=(point.x-cx)*k;cz+=(point.z-cz)*k
  }
  const w=extent.y*1.86+.204*dist
  a.setXYZ(2*j,cx-tz*w,0,cz+tx*w);a.setXYZ(2*j+1,cx+tz*w,0,cz-tx*w)
 }
 a.needsUpdate=true
}

// Keep the original procedural sequence independent of the camera. The same
// ellipsoids drive both the distant cloud mesh and the local light footprint.
function cloudProfile(id,rand){
 const parts=[]
 const puff=(...shape)=>parts.push(shape)
 // The profiles range from a low split shelf to two offset towers.
 const count=3+id%3,peak=1+floor(rand()*(count-2)),lean=(rand()-.5)*.37
 const shelf=15+rand()*3.6
 if(id===3||id===5){
  puff(-5,-.43,-1.7,13.9,2.15,4.16)
  puff(7,.64,1.36,11.53,1.46,3.67)
 }else puff(0,-.62,0,shelf,id===2?1.59:2.59,5.04)
 for(let j=0;j<count;j++){
  const x=(j/(count-1)-.5)*26+(rand()-.5)*2.61
  const h=(j===peak?6.87+rand()*2.34:3.09+rand()*2.75)*(id===2?.74:1)
  const w=4.37+rand()*1.92+(j===peak?2.56:0)
  const z=lean*x+rand()*2.8-1.6,d=4.3+rand()*2.8
  const fx=x-1.27+rand()*3,fy=.56+rand()*2,fz=3.9+rand()*2.18,fd=3.05+rand()*1.34
  if(id===1){
   const r=[3.48,5.64,8.29,4.98][j]
   puff(x,r*.93-1,z,1.13*w,r,d)
   puff(fx,fy-1.35,fz,w*.84,3.45,fd)
   if(j===2)puff(x+3,9.77,z+1,4.89,5.73,4.14)
  }else if(id===2){
   // A wind-combed, asymmetric shelf with a broken, trailing lower edge.
   puff(x,1.02+2.36*sin(j*1.21),z,w*1.1,2.49+.72*sin(j*1.4),d*.76)
   if(j<3)puff(fx,-1.16,fz,w*.77,1.83,fd)
  }else if(id===3){
   puff(x*.78,1.48+j,1.35*z,5.14+j,3.93+.85*j,d)
   if(j===2)puff(13,6.3,-2,5.5,4.16,5.69)
   if(j>0)puff(fx,fy-2.15,fz+1,4.28,3.09,fd)
  }else if(id===4){
   const tower=j===1||j===3
   puff(x,tower?5.94:.97,z,w*.86,tower?7.31:3.98,d)
   puff(fx,fy-1.71,fz,w*.79,j===2?5.66:2.87,fd*1.19)
  }else if(id===5){
   if(j!==3)puff(x,1.31,z,w*.91,2.67+.7*sin(j*1.4),d*.8)
   if(j===1)puff(-8.25,3.74,-1.36,5.27,4.1,4.2)
   if(j>2)puff(fx,-2.41,fz,3.26,1.88,fd*.59)
  }else{
   puff(x,h*.79-1,z,w,h,d)
   puff(fx,fy,fz,w*.697,h*.52+1,fd)
  }
 }
 for(let j=0;j<4;j++){
  const x=rand()*33-16.5
  puff(x,-.61+rand(),4+rand()*3.45,2.42+rand()*2.6,1.4+rand()*1.17,1.69+rand()*1.54)
 }
 const side=id%2?1:-1
 if(id!==4&&id!==1&&id!==5)puff(side*20.7,-.71,1.81,2.67,1.46,2.08)
 if(id===3)puff(1,-2.43,8.06,3.27,1.78,2.39)
 if(id===5)puff(-17.18,-2.63,5.84,4.26,1.59,2.12)
 if(id%3===1)puff(-side*20.82,-1.54,5.05,2.22,1.22,1.63)
 return parts
}
// Surface nets on a small scalar field. Each crown, shelf and torn-off wisp
// contributes an ellipsoid to one continuous skin, including the underside.
// Sample the gradient and local sky clearance once, never in the frame loop.
function cloudData(parts){
 const grid=1.5,X=38,Y=23,Z=22,plane=X*Y,N=plane*Z
 const field=new Float32Array(N).fill(4),ids=new Uint16Array(N)
 const step=[1,X,plane],corners=[0,1,X,X+1,plane,plane+1,plane+X,plane+X+1]
 function puff(x,y,z,w,h,d){
  x=19+x/grid;y=7+y/grid;z=11+z/grid
  w/=grid;h/=grid;d/=grid
  const margin=2.7,scale=grid*min(w,h,d),reach=1+margin/scale
  const lo=(a,r)=>max(1,ceil(a-r*reach)),hi=(a,r,n)=>min(n-2,floor(a+r*reach))
  const x1=hi(x,w,X),y1=hi(y,h,Y),z1=hi(z,d,Z),x0=lo(x,w),y0=lo(y,h),z0=lo(z,d)
  for(let k=z0;k<=z1;k++)for(let j=y0;j<=y1;j++){
   const b=((k-z)/d)**2+((j-y)/h)**2
   for(let i=x0;i<=x1;i++){
    const n=i+j*X+k*plane,v=scale*(sqrt(((i-x)/w)**2+b)-1),u=field[n]
    const a=max(0,1-abs(v-u)/1.74)
    field[n]=min(v,u)-.435*a*a
   }
  }
 }
 for(const part of parts)puff(...part)
 // Resolve diagonal-only contacts so two puffs cannot share one edge.
 for(let sweep=0;sweep<2;sweep++)for(let n=plane;n<N-plane-X-1;n++)if(abs(field[n])<3.5){
  for(let axis=0;axis<3;axis++){
   const a=n+step[axis],b=n+step[(axis+1)%3],c=a+b-n
   if((field[n]<0)===(field[c]<0)&&(field[a]<0)===(field[b]<0)&&(field[n]<0)!==(field[a]<0)){
    const j=field[n]<0?(field[a]<field[b]?a:b):(field[n]<field[c]?n:c)
    field[j]=-.11
   }
  }
 }
 const pos=[],norm=[],open=[],tri=[]
 const span=(a,b)=>(pos[3*a]-pos[3*b])**2+(pos[3*a+1]-pos[3*b+1])**2+(pos[3*a+2]-pos[3*b+2])**2
 function read(x,y,z){
  x=max(0,min(x,X-1.001));y=max(0,min(y,Y-1.001));z=max(0,min(z,Z-1.001))
  const i=floor(x),j=floor(y),k=floor(z),n=i+j*X+k*plane
  const u=x-i,v=y-j,w=z-k
  const row=a=>field[a]*(1-u)+field[a+1]*u
  return (row(n)*(1-v)+row(n+X)*v)*(1-w)+(row(n+plane)*(1-v)+row(n+plane+X)*v)*w
 }
 for(let z=1;z<Z-2;z++)for(let y=1;y<Y-2;y++)for(let x=1;x<X-2;x++){
  const n=x+y*X+z*plane
  let mask=0
  for(let k=0;k<8;k++)if(field[n+corners[k]]<0)mask|=1<<k
  if(!mask||mask===255)continue
  let u=0,v=0,w=0,hits=0
  for(let k=0;k<7;k++)for(let ax=0;ax<3;ax++){
   const bit=1<<ax
   if(k&bit)continue
   const a=field[n+corners[k]],b=field[n+corners[k]+step[ax]]
   if((a<0)===(b<0))continue
   const f=a/(a-b)
   u+=ax===0?f:k&1;v+=ax===1?f:(k>>1)&1;w+=ax===2?f:k>>2;hits++
  }
  const i=x+.035+.93*u/hits,j=y+.035+.93*v/hits,k=z+.035+.93*w/hits
  const a=ids[n]=pos.length/3
  pos.push((i-19)*grid,(j-7)*grid,(k-11)*grid)
  const nx=read(i+.86,j,k)-read(i-.86,j,k),ny=read(i,j+.86,k)-read(i,j-.86,k),nz=read(i,j,k+.86)-read(i,j,k-.86)
  const l=1/max(.0001,hypot(nx,ny,nz))
  norm.push(nx*l,ny*l,nz*l)
  open.push(smooth(-.73,2.12,read(i+nx*l*1.69,j+ny*l*1.35+1.73,k+nz*l*1.69)))
  for(let ax=0;ax<3;ax++){
   if((mask&1)===((mask>>(1<<ax))&1))continue
   const r=step[(ax+1)%3],s=step[(ax+2)%3]
   const b=ids[n-r],c=ids[n-r-s],d=ids[n-s]
   // Use the shorter diagonal at a narrow seam.
   if(span(a,c)>span(b,d)){
    if(mask&1)tri.push(a,b,d,b,c,d)
    else tri.push(a,d,b,b,d,c)
   }else if(mask&1)tri.push(a,b,c,a,c,d)
   else tri.push(a,d,c,a,c,b)
  }
 }
 return [new Float32Array(pos),new Float32Array(norm),new Float32Array(open),new Uint16Array(tri)]
}
// The same profiles feed the sun projection and the visible sky. Send the
// scalar fields to a short-lived worker before the camera leaves the kerb.
// Local files, reduced motion and blocked blob URLs keep a synchronous path.
let skyJob
function prepareSky(){
 const idle=window.requestIdleCallback?f=>requestIdleCallback(f,{timeout:350}):f=>setTimeout(f,35)
 let timer=0
 function fallback(){
  if(!skyJob){
   const f=forms.find(f=>!f.mesh&&!f.buffers)
   if(!f)return
   f.buffers=cloudData(f.parts)
   idle(fallback)
  }
 }
 function stop(){
  clearTimeout(timer);skyJob?.terminate();skyJob=null
  if(forms.some(f=>!f.mesh&&!f.buffers))idle(fallback)
 }
 idle(()=>{if(!shores.length)cloudEdges()})
 if(typeof Worker==='undefined'){idle(fallback);return}
 try{
  const code=['"use strict";const {min,max,abs,hypot,floor,ceil,sqrt}=Math,smooth=',smooth.toString(),';\n',
   cloudData.toString(),';\nself.onmessage=({data})=>{for(const parts of data){const b=cloudData(parts);self.postMessage(b,b.map(a=>a.buffer))}}']
  const url=URL.createObjectURL(new Blob(code,{type:'text/javascript'}))
  try{skyJob=new Worker(url,{name:'Yunwan clouds'})}finally{URL.revokeObjectURL(url)}
  let index=0
  skyJob.onmessage=({data})=>{
   const f=forms[index++]
   if(!f.mesh)f.buffers=data
   if(index===forms.length)stop()
  }
  skyJob.onerror=skyJob.onmessageerror=e=>{e.preventDefault?.();stop()}
  timer=setTimeout(stop,16000)
  skyJob.postMessage(forms.map(f=>f.parts))
 }catch{stop()}
}
function cumulus(form){
 const [pos,norm,open,tri]=form.buffers||cloudData(form.parts)
 form.buffers=null
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.BufferAttribute(pos,3))
 g.setAttribute('normal',new T.BufferAttribute(norm,3))
 g.setAttribute('openness',new T.BufferAttribute(open,1))
 g.setIndex(new T.BufferAttribute(tri,1));g.computeBoundingSphere()
 return g
}
const cloudVS=`
 attribute float openness;
 varying float fade;
 varying vec3 n;
 varying vec2 form;
 void main(){
  mat3 basis=mat3(instanceMatrix);
  vec3 scales=vec3(dot(basis[0],basis[0]),dot(basis[1],basis[1]),dot(basis[2],basis[2]));
  n=normalMatrix*basis*(normal/scales);
  fade=instanceColor.x;
  form=vec2(openness,position.y);
  gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
  // Some foreground wisps cross the near plane when zooming. This camera
  // is orthographic. Limit depth alone to preserve the entire silhouette.
  gl_Position.z=max(gl_Position.z,-.998*gl_Position.w);
 }`
const cloudFS=`
 uniform vec4 sky;
 uniform vec3 sun;
 uniform float rain,solarPower;
 varying float fade;
 varying vec3 n;
 varying vec2 form;
 void main(){
  vec3 unit=normalize(n),lit=normalize(mat3(viewMatrix)*sun);
  float height=smoothstep(-2.8,11.,form.y);
  float key=dot(unit,lit);
  // With no beam, skylight and the exposed upper surface shape the cloud.
  float diffuse=.382+.24*dot(unit,mat3(viewMatrix)[1]);
  float scattering=mix(diffuse,smoothstep(-.55,.92,key),solarPower);
  float lightness=clamp(.32*form.x+.48*scattering+.27*height,.0,1.);
  float rim=pow(1.-clamp(unit.z,.0,1.),2.);
  vec3 shade=mix(vec3(.699,.669,.811),vec3(.516,.592,.704),rain);
  vec3 cream=mix(vec3(1.,.989,.923),vec3(.845,.883,.914),rain);
  vec3 cloud=mix(shade,cream,smoothstep(.02,.951,lightness));
  cloud+=vec3(.045,.036,.016)*rim;
  cloud=mix(cloud,vec3(1.,.663,.454),sky.z*(.42+.26*key*solarPower));
  cloud=mix(cloud,vec3(1.,.789,.754),sky.w*.47);
  vec3 moon=mix(vec3(.193,.246,.388),vec3(.574,.659,.775),lightness)+.065*rim;
  gl_FragColor=vec4(mix(cloud,moon,sky.x),fade*(1.-.29*rim));
 }`
// Wind bands use a fixed world origin. Sliding the camera never resets the
// cloud deck or its random seed. Horizontal/vertical here are projected metres.
const ox=108,oz=14
const horizontal=(x,z)=>(x-ox)*rx+(z-oz)*rz
const vertical=(x,z)=>((x-ox)*rz-(z-oz)*rx)*pitch
const shores=[],crossings=[],batches=[],pivot=new T.Object3D(),opacity=new T.Color()
const forms=[]
let cloudMaterial
function batch(geometry,material,count,order,name){
 const mesh=new T.InstancedMesh(geometry,material,count)
 mesh.setColorAt(0,opacity)
 mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
 mesh.instanceColor.setUsage(T.DynamicDrawUsage)
 mesh.count=0;mesh.renderOrder=order;mesh.name=name;mesh.frustumCulled=false
 world.add(mesh);batches.push(mesh)
 return mesh
}
function push(mesh,a){
 pivot.updateMatrix()
 mesh.setColorAt(mesh.count,opacity.setScalar(a))
 mesh.setMatrixAt(mesh.count++,pivot.matrix)
}
function atmosphere(){
 const rand=random(Bay.test?614519:floor(Math.random()*4294967296))
 cloudMaterial=new T.ShaderMaterial({uniforms:weather,vertexShader:cloudVS,fragmentShader:cloudFS,transparent:true,depthWrite:false})
 for(let i=0;i<7;i++)forms.push({parts:cloudProfile(i,rand),mesh:null})
 if(Bay.Climate?.uniforms.ycClouds){
  const t=new T.DataTexture(shadowBytes,skyW,skyH,T.RedFormat)
  t.name='海风 · 积云透光';t.magFilter=t.minFilter=T.LinearFilter
  t.generateMipmaps=false;t.needsUpdate=true
  Bay.Climate.uniforms.ycClouds.value=t
 }
 // Strata with unequal pitch keep the gaps between cloud streets irregular.
 for(let j=-9;j<=9;j++){
  const outer=abs(j)>4,step=outer?122:74,count=outer?6:10
  const start=rand()*step,rate=.53+rand()*.47
  for(let i=0;i<count;i++){
   const form=forms[(i+j*3+70+floor(rand()*3))%forms.length]
   const size=(outer?1.52:1)*(.39+.574*rand()),height=34+rand()*34
   const yaw=az+(rand()-.5)*1.03,scale=V(size,size*(.63+.55*rand()),size*(.83+.41*rand()))
   const y=j*31+(outer?Math.sign(j)*(abs(j)-4)*27:0)+(rand()-.5)*(outer?39:23)
   banks.push({form,yaw,scale,size,y,x:i*step+start+(rand()-.5)*32,span:step*count,rate,height,phase:rand()*TAU})
  }
 }
}
function cloudEdges(){
 // A soft exclusion strip above each island also accounts for roofs and trees.
 for(const [c,[loop]] of Bay.plan.land){
  const points=loop.map(([x,z])=>[horizontal(x,z),vertical(x,z)])
  const left=floor(min(...points.map(p=>p[0]))),right=ceil(max(...points.map(p=>p[0])))
  // Traverse the columns crossed by each shore edge only. The half-open
  // interval matches the former per-column ray test even at a shared tip.
  const low=new Float64Array(right-left+1).fill(Infinity),high=new Float64Array(low.length).fill(-Infinity)
  for(let j=0;j<points.length;j++){
   const [a,b]=points[j],[u,v]=points[(j+1)%points.length]
   for(let i=floor(min(a,u)+.5);i<=max(a,u)-.5;i++){
    const y=b+(i+.5-a)*(v-b)/(u-a),k=i-left
    low[k]=min(low[k],y);high[k]=max(high[k],y)
   }
  }
  for(let i=left;i<=right;i++){
   const x=i+.5
   let lo=low[i-left],hi=high[i-left]
   for(const b of Bay.plan.blocks)if(b.city===c&&abs(horizontal(b.x,b.z)-x)<.5*(b.w*rx-b.d*rz)){
    hi=max(hi,vertical(b.x,b.z)+b.h*lift-6)
   }
   low[i-left]=lo-3.9;high[i-left]=hi+9
  }
  shores.push({left,low,high})
 }
 for(const {a,b} of Bay.plan.ports){
  const x=horizontal(...a),y=vertical(...a)
  crossings.push([x,y,horizontal(...b)-x,vertical(...b)-y])
 }
}
function clearance(x,y,size){
 let d=45
 for(const {left,low,high} of shores){
  const a=x-left
  for(let i=max(0,floor(a-26*size));i<=min(low.length-1,ceil(a+26*size));i+=2){
   d=min(d,max(y-high[i],low[i]-y,abs(i-a)-13.5*size))
  }
 }
 for(const [u,v,a,b] of crossings){
  const t=max(0,min(1,((x-u)*a+(y-v)*b)/(a*a+b*b)))
  d=min(d,hypot((x-u-t*a)*.72,y-v-t*b)-6)
 }
 return smooth(-1.5*size,13*size,d)
}
// Project each ellipsoid onto the ground, shearing the two axes by sun
// elevation. P = [1,-sx,0; 0,-sz,1], covariance P R diag(r²) Rᵀ Pᵀ.
// A small penumbra suppresses crisp silhouettes at cloud altitude. The
// bounded optical union leaves enough skylight through overlapping wisps.
const skyW=192,skyH=128,shadowBytes=new Uint8Array(skyW*skyH)
let shadowTime=-Infinity
function castCloud(b,cx,cz,sx,sz,edge){
 const c=cos(b.yaw),s=sin(b.yaw),{scale}=b
 const soft=(1.61+.026*b.height)**2
 for(const part of b.form.parts){
  const u=part[0]*scale.x,v=part[1]*scale.y,w=part[2]*scale.z
  const x=(cx+c*u+s*w-sx*v+84)*.5-.5,z=(cz-s*u+c*w-sz*v+114)*.5-.5
  const a=(part[3]*scale.x)**2,h=(part[4]*scale.y)**2,d=(part[5]*scale.z)**2
  const xx=.556*(c*c*a+s*s*d+sx*sx*h)+soft,zz=.556*(s*s*a+c*c*d+sz*sz*h)+soft
  const xz=.556*(s*c*(d-a)+sx*sz*h),det=xx*zz-xz*xz
  const wx=sqrt(xx),wz=sqrt(zz)
  const x0=max(1,ceil(x-wx)),x1=min(skyW-2,floor(x+wx))
  const z0=max(1,ceil(z-wz)),z1=min(skyH-2,floor(z+wz))
  const depth=edge*min(.69,.19+.089*sqrt(h))
  const a00=zz/det,a01=-2*xz/det,a11=xx/det
  for(let j=z0;j<=z1;j++){
   const dz=j-z,t=1-a11*dz*dz,k=a01*dz
   for(let i=x0,n=j*skyW+x0;i<=x1;i++,n++){
    const dx=i-x,q=t-dx*(a00*dx+k)
    if(q>0)shadowBytes[n]+=depth*q*q*(255-shadowBytes[n])+.5
   }
  }
 }
}
function cloudHeight(b,x,t){
 return b.y+sin(b.phase+t*.064)*2.8+4.7*sin(.035*x+.68*b.y)
}
function overcast(reveal){
 const env=Bay.Climate?.uniforms
 if(!env?.ycClouds.value)return
 const layer=env.ycLayer.value
 if(reveal===0||solarPower.value<=0){layer.z=0;return}
 const time=clock.value,sx=light.x/light.y,sz=light.z/light.y
 const change=max(abs(layer.x-sx),abs(layer.y-sz))
 layer.z=.343*reveal
 // In still weather and a frozen clock there is no texture upload. During
 // a time change refine the rate so even a low sun stays on its own ray.
 if(time-shadowTime<.125&&change<.004)return
 shadowTime=time;layer.x=sx;layer.y=sz
 shadowBytes.fill(0)
 for(const b of banks){
  const x=(b.x+b.rate*time)%b.span-b.span*.5,y=cloudHeight(b,x,time)
  const front=(b.height*lift-y)/pitch
  const cx=ox+rx*x-rz*front-sx*b.height,cz=oz+rz*x+rx*front-sz*b.height
  const r=(36+22*max(abs(sx),abs(sz)))*b.size+9
  if(cx< -84-r||cx>300+r||cz< -114-r||cz>142+r)continue
  // The reveal around the walker is solely a camera cutaway. It must not
  // move the sun shadow as the visitor pans or approaches a building.
  castCloud(b,cx,cz,sx,sz,smooth(.51,.395,abs(x)/b.span))
 }
 env.ycClouds.value.needsUpdate=true
}
function clouds(reveal,player){
 overcast(reveal)
 const span=max(view.w,view.h*.84),zoom=smooth(50,101,span),wide=smooth(102,221,span)
 // Local visits need only the profiles. Warm one surface net per zoom
 // frame, before the clouds become opaque enough to see in the overview.
 if(reveal>0&&batches.length<forms.length&&(zoom>0||view.zoom<.999)){
  if(!shores.length)cloudEdges()
  const count=zoom>.34?forms.length:batches.length+1
  while(batches.length<count){
   const f=forms[batches.length]
   if(skyJob&&!f.buffers&&zoom<.34&&!O.reduced)break
   f.mesh=batch(cumulus(f),cloudMaterial,96,16,'海风 · 积云')
  }
 }
 for(const mesh of batches){mesh.count=0;mesh.visible=false}
 if(zoom===0||reveal===0)return
 const midX=horizontal(view.mid.x,view.mid.z),midY=vertical(view.mid.x,view.mid.z)
 const planeX=horizontal(player.x,player.z),planeY=vertical(player.x,player.z)
 const time=clock.value
 const {top,bottom}=view.camera
 for(const b of banks){
  const {form,size,height}=b
  if(!form.mesh)continue
  const x=(b.x+b.rate*time)%b.span-b.span*.5,y=cloudHeight(b,x,time)
  const dx=x-midX,dy=y-midY
  if(abs(dx)>view.w*.5+size*31||dy>top+size*18||dy<bottom-size*24)continue
  const space=clearance(x,y,size)
  const edge=max(abs(dx)/view.w,abs((dy-.5*(top+bottom))/view.h))
  const limit=wide+(1-wide)*smooth(.19,.48,edge)
  const visibility=zoom*limit*reveal*smooth(.51,.395,abs(x)/b.span)*smooth(8,24,hypot(x-planeX,y-planeY)/size)
  const centre=smooth(17,39,abs(x))+smooth(35,56,abs(y))
  const alpha=visibility*space*.966*min(1,centre)
  if(alpha<.016)continue
  const front=(height*lift-y)/pitch
  pivot.position.set(ox+rx*x-rz*front,height,oz+rz*x+rx*front)
  pivot.rotation.set(0,b.yaw,0);pivot.scale.copy(b.scale)
  push(form.mesh,alpha)
 }
 for(const mesh of batches){
  mesh.visible=mesh.count>0
  if(mesh.visible)mesh.instanceMatrix.needsUpdate=mesh.instanceColor.needsUpdate=true
 }
}

// A ray through each corner meets the lake plane. Reconstruct the same
// footprint here so the sea, the viaduct ends and the clear colour merge
// before the edge of the map, even with an asymmetrical portrait frustum.
function vapour(){
 const material=new T.ShaderMaterial({
  uniforms:{...weather,centre:{value:new T.Vector2()},size:{value:new T.Vector3()},amount:{value:0},reveal:{value:1},
   haze:{value:new T.Color()},horizon:{value:new T.Color()}},
  transparent:true,depthWrite:false,depthTest:false,
  vertexShader:`
   varying vec2 box,ground;
   uniform vec3 size;
   uniform vec2 centre;
   void main(){
    box=position.xy;
    float x=box.x*.5*size.x;
    float z=(-.69391-box.y*.5*size.y-size.z)/.559193;
    ground=centre+vec2(.809017*x+.587785*z,-.587785*x+.809017*z);
    gl_Position=vec4(box,0.,1.);
   }`,
  fragmentShader:`
   varying vec2 box,ground;
   uniform float amount,clock,rain,reveal;
   uniform vec3 haze,horizon;
   void main(){
    vec2 p=abs(ground-vec2(108.,14.));
    vec2 d=max(vec2(0.),(p-vec2(135.,69.))/vec2(54.,118.));
    float farSea=length(d);
    float cloud=.5+.27*sin(ground.x*.053+ground.y*.019-.053*clock)
                  +.23*sin(ground.y*.087-ground.x*.032+.037*clock);
    float veil=smoothstep(.015,1.,farSea+.102*cloud);
    float skyLine=smoothstep(.85,2.32,farSea);
    vec2 uv=abs(box);
    float edge=smoothstep(.74,1.29,length(uv*uv));
    float alpha=mix(veil,1.,edge*(.082+.142*amount+.071*rain))*reveal;
    vec3 tint=mix(haze,horizon,.13+.66*skyLine+.14*cloud);
    gl_FragColor=vec4(tint,alpha);
   }`
 })
 const mesh=new T.Mesh(new T.PlaneGeometry(2,2),material)
 mesh.name='云湾 · 海雾';mesh.frustumCulled=false;mesh.renderOrder=15
 return mesh
}
function init(v){for(const _ of assemble(v)){}}
function* assemble(v){
 if(view||!v?.town)return
 view=v
 world=new T.Group();world.name='海风与行舟'
 mist=vapour();world.add(mist)
 for(let i=0;i<lanes.length;i++){yield;makeBoat(i)}
 yield
 atmosphere();prepareSky()
 view.town.add(world)
 update(0)
}
function update(dt=0,player=Bay.player||view?.mid){
 if(!view)return
 const stage=S.opening?smooth(.806,1,S.progress||0):1
 if(!O.reduced&&!S.paused)clock.value+=max(0,dt)*stage
 mist.visible=stage>0
 const climate=Bay.Climate,env=climate?.uniforms
 if(env?.ycSky)sky.value.copy(env.ycSky.value)
 else{
  const mode=climate?.timeMode,night=mode==='night'?1:0
  sky.value.set(night,night,mode==='dusk'?1:0,mode==='dawn'?1:0)
 }
 rain.value=env?.ycRain?.value.x??(climate?.weather==='rain'?1:0)
 solarPower.value=climate?.sunVisibility??1
 if(climate?.sunOffset){light.copy(climate.sunOffset);light.y-=1}
 else light.set(-34,51,27)
 const u=mist.material.uniforms
 u.reveal.value=stage
 u.centre.value.set(view.mid.x,view.mid.z)
 u.size.value.set(view.w,view.h,(view.camera.top+view.camera.bottom)*.5)
 u.amount.value=stage*(view.overview??smooth(50,148,max(view.w,view.h*.84)))
 u.haze.value.set(view.scene.fog?.color??0xe0e9da).convertLinearToSRGB()
 u.horizon.value.set(view.scene.background?.isColor?view.scene.background:0xc3e5d8).convertLinearToSRGB()
 for(const b of vessels){
  if(stage>.001)cruise(b,stage)
  else{b.root.visible=b.foam.visible=false;b.localGlow.value.y=0}
 }
 clouds(stage,player||view.mid)
}
function queueView(){
 const f=forms[batches.length]
 if(!f||!f.buffers)return true
 f.mesh=batch(cumulus(f),cloudMaterial,96,16,'海风 · 积云')
 f.mesh.visible=false
 return batches.length===forms.length
}
Bay.Drift={init,assemble,update,queueView}
})()
