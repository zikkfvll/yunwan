/* 云湾 · 湘潭往杭州。The riverside line is scenery for the connectivity study.
   The train runs west. Track coordinates increase eastwards for the water shader. */
(()=>{
'use strict'
if(!window.ModelKit||!window.Bay)return
const {T,V,make,materials:{sheet}}=ModelKit,{state:S,settings:O,smooth}=Bay
const {PI,cos,sin,min,max,ceil,hypot,atan2,floor}=Math,H=PI/2
const west=106.8,east=210.2,gateH=132.4,gateX=184.6,railY=1.14
const side=[-1,1],half=3.1,pitch=6.5,axle=2.08,portal=[gateH,gateX]
const slate='#38586a',ink='#273a43',gold='#d49548'
const trains=[],coach=sheet.clone(),bulbs=sheet.clone()
let view,world,elapsed=0,hearing=false
// Only the open railway receives these moving lights. Keep the covered
// sections, stairs and water out of the receiver set. Pose.zw is local +X.
const trackSteel=sheet.clone(),railPose={value:Array.from({length:3},()=>new T.Vector4())}
const railPower={value:V()}
function railLighting(){
 const hook=trackSteel.onBeforeCompile,key=trackSteel.customProgramCacheKey()
 trackSteel.customProgramCacheKey=()=>key+'-open-rail-lights-1'
 trackSteel.onBeforeCompile=function(s,renderer){
  hook.call(this,s,renderer)
  Object.assign(s.uniforms,{rtPose:railPose,rtPower:railPower})
  s.vertexShader='varying vec3 rtSite,rtRail;\n'+s.vertexShader.replace('#include <project_vertex>',`
   #include <project_vertex>
   rtSite=(modelMatrix*vec4(transformed,1.)).xyz;
   // Section tangent and lateral coordinate at each sleeper. Use the same
   // curve as route(), rather than extending the cab's tangent round a bend.
   float rtT=clamp((rtSite.x-132.4)/52.2,0.,1.);
   float rtSin=sin(3.14159265*rtT);
   float rtSlope=(31.8*rtT*(1.-rtT)-21.36283*rtSin*cos(3.14159265*rtT))/52.2;
   vec2 rtAxis=normalize(vec2(-rtSlope,1.));
   float rtMid=79.9+5.3*rtT*rtT*(3.-2.*rtT)-3.4*rtSin*rtSin;
   rtRail=vec3((rtSite.z-rtMid)*rtAxis.y,rtAxis);`)
  s.fragmentShader=`
   varying vec3 rtSite,rtRail;
   uniform vec4 rtPose[3];
   uniform vec3 rtPower;
   float rtFace(vec3 d,vec3 n){
    float d2=dot(d,d)+.147;
    return max(0.,dot(d,n))*inversesqrt(d2)/d2;
   }
   // Intersect the ray with the top of each rail. The rails mask the
   // sleepers below them but must never darken their own upper surfaces.
   float rtClear(vec3 d,vec2 ex,vec2 ez,float y){
    if(y>-.003)return 1.;
    float hit=rtRail.x-dot(rtRail.yz,ex*d.x+ez*d.z)*y/max(.01,d.y);
    return 1.-.9*smoothstep(.003,.071,-y)*(1.-smoothstep(.038,.099,abs(abs(hit)-.451)));
   }
   float rtCone(vec3 d,vec3 n,vec2 ex,vec2 ez,float y){
    vec2 radial=vec2(d.z/(.44+.17*d.x),(d.y-.213*d.x)/(.385+.114*d.x));
    float focus=max(0.,1.-dot(radial,radial));
    return focus*focus*rtFace(d,n)*rtClear(d,ex,ez,y);
   }
   vec3 rtCoach(vec4 pose,float power,float endCap,vec3 normalW){
    if(power<.001)return vec3(0.);
    vec2 v=rtSite.xz-pose.xy,ex=pose.zw,ez=vec2(-ex.y,ex.x);
    float along=dot(v,ex);
    if(along< (endCap<0.?-10.92:-3.21)||along> (endCap>0.?4.93:3.21))return vec3(0.);
    vec3 q=vec3(along,rtSite.y-1.14,dot(v,ez));
    vec3 n=vec3(dot(normalW.xz,ex),normalW.y,dot(normalW.xz,ez));
    vec3 warm=vec3(0.);
    if(endCap<0.&&q.x< -2.71){
     float f=-q.x-2.701;
     vec3 d=vec3(f,.810032-q.y,.4945-q.z);
     float white=rtCone(d,n,ex,ez,q.y);
     d.z-=.989;
     white+=rtCone(d,n,ex,ez,q.y);
     // The nose is at -3.1. Keep the two recessed beams out of its shadow.
     float exitLight=smoothstep(.34,.638,f)*(1.-smoothstep(5.9,8.19,f));
     exitLight*=smoothstep(132.24,132.78,pose.x-2.701*ex.x);
     warm+=vec3(1.,.883,.637)*(9.6*white*exitLight);
    }
    if(endCap>0.&&q.x>3.04){
     vec3 d=vec3(2.701-q.x,.810032-q.y,.4945*sign(q.z)-q.z);
     float red=.135*rtFace(d,n)*rtClear(d,ex,ez,q.y)*smoothstep(3.04,3.32,q.x)*(1.-smoothstep(3.48,4.92,q.x));
     warm+=vec3(1.,.074,.024)*red;
    }
    // Nearest opening on this side of the carriage. The chassis screens
    // the opposite side. Door glass follows a different height and pitch.
    if(abs(q.z)>.813&&abs(q.x)<3.12&&q.y<1.68){
     float s=endCap==0.?1.:endCap,x=s*q.x;
     bool centre=endCap==0.,door=centre?abs(x)>2.083:x< -2.1695;
     float first=centre?-1.671:-1.805,stepX=centre?.557:.514;
     float ix=clamp(floor((x-first)/stepX+.5),0.,centre?6.:5.);
     float pane=door?(centre?sign(x)*2.495:-2.534):first+stepX*ix;
     float gap=abs(x-pane),outside=abs(q.z)-(door?.848:.814);
     vec3 d=vec3(pane*s-q.x,(door?1.173:1.117)-q.y,-sign(q.z)*outside);
     float glass=rtFace(d,n)*smoothstep(.0,.452,outside)*(1.-smoothstep(.39,1.,gap));
     glass*=1.-smoothstep(2.731,3.12,abs(x));
     warm+=vec3(.632,.449,.243)*(.304*glass);
    }
    return power*warm;
   }
  `+s.fragmentShader.replace('#include <opaque_fragment>',`
   if(rtSite.y>.926&&rtSite.y<2.83&&dot(rtPower,rtPower)>.000001){
    vec3 rtN=inverseTransformDirection(normal,viewMatrix);
    vec3 rtSum=rtCoach(rtPose[0],rtPower.x,-1.,rtN)
              +rtCoach(rtPose[1],rtPower.y,0.,rtN)+rtCoach(rtPose[2],rtPower.z,1.,rtN);
    outgoingLight+=rtSum*(diffuseColor.rgb+.019);
   }
   #include <opaque_fragment>`)
 }
 // The two tail lenses use a different colour ID than the front pair.
 const cabHook=coach.onBeforeCompile,cabKey=coach.customProgramCacheKey()
 coach.customProgramCacheKey=()=>cabKey+'-running-tail-1'
 coach.onBeforeCompile=function(s,renderer){
  cabHook.call(this,s,renderer)
  s.uniforms.rtPower=railPower
  s.fragmentShader='uniform vec3 rtPower;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
    if(rtPower.z>.001&&distance(diffuseColor.rgb,vec3(.6105,.0409,.0343))<.005)
     outgoingLight+=vec3(.391,.017,.005)*rtPower.z;
    #include <opaque_fragment>`)
 }
}
function passRailLights(tr){
 const power=railPower.value,level=Bay.Climate?.lamps||0
 power.set(0,0,0)
 if(level<.001||S.opening||!world.visible||!tr.lit)return
 const range=1.4*max(view.w||0,view.h||0)+16
 for(let i=0;i<3;i++){
  const car=tr.cars[i],{x,z}=car.position,a=car.rotation.y
  if(!car.visible||view.mid&&hypot(view.mid.x-x,view.mid.z-z)>range)continue
  const visible=smooth(gateH-half-.11,gateH-half+.51,x)*(1-smooth(gateX+half-.51,gateX+half+.11,x))
  railPose.value[i].set(x,z,cos(a),-sin(a))
  power.setComponent(i,visible*level)
 }
}
function route(){
 const path=new T.Curve()
 path.getPoint=(t,q=V())=>{
   const x=west+(east-west)*t,u=min(1,max(0,(x-gateH)/(gateX-gateH)))
   const z=79.9+5.3*u*u*(3-2*u)-3.4*sin(PI*u)**2
   return q.set(x,railY,z)
 }
 path.arcLengthDivisions=1024;path.updateArcLengths()
 const length=path.getLength(),sample=(s,out)=>path.getPointAt(min(1,max(0,s/length)),out)
 const az=s=>{const a=sample(s-.08),b=sample(s+.08);return -atan2(b.z-a.z,b.x-a.x)}
 const band=[gateH-west,length-(east-gateX)]
 return {path,length,sample,az,band,bandX:portal,lit:null,half,progress:0,cycle:0,head:V(),onBridge:false,cars:[],gangways:[],near:Infinity,far:false}
}
// Continuous cross sections avoid gaps between short tangent boxes in curves.
function viaduct(tr){
 const {sample,az,band:[a,b]}=tr
 return make('听雨桥外 · 单线梁桥',m=>m.using(trackSteel,()=>{
  const spans=7,step=(b-a)/spans,n=spans*9
  function section(d){
   // Match the straight covered rails exactly at both expansion joints.
   const p=sample(d),r=d<=a+1e-6||d>=b-1e-6?0:az(d)
   return (y,z)=>[p.x+sin(r)*z,railY+y,p.z+cos(r)*z]
  }
  function strip(y,z,w,h,top,wall,under=wall){
   let last
   for(let i=0;i<=n;i++){
    const v=section(a+(b-a)*i/n),f=[v(y,z-w*.5),v(y,z+w*.5),v(y-h,z+w*.5),v(y-h,z-w*.5)]
    if(last)for(let k=0;k<4;k++){
     const j=(k+1)%4
     m.face([last[k],last[j],f[j],f[k]],k===0?top:k===2?under:wall)
    }
    last=f
   }
  }
  strip(-.208,0,2.808,.224,'#8c9892','#c8c4b2','#7d8885')
  strip(-.432,0,2.394,.384,'#a2aaa1','#899793','#657779')
  for(const k of side){
   strip(0,k*.451,.105,.107,'#b7c0bb','#545f5c')
   strip(-.097,k*.451,.18,.03,'#526669','#46555a')
   strip(-.033,k*1.316,.177,.255,'#edefda','#397780')
   strip(-.25,k*1.389,.049,.086,'#eed597','#d09455')
   strip(.296,k*1.332,.043,.044,'#e6d4bb','#587279')
  }
  for(let j=0;j<n;j++){
   const d=a+(j+.5)*(b-a)/n,q=sample(d)
   m.group(q.x,q.y,q.z,az(d),()=>{
    m.box(0,-.168,0,.184,.084,1.83,j%3?'#bbbcb2':'#adae9d')
    if(j%2===1)for(const k of side)m.box(0,.126,k*1.332,.05,.344,.043,'#748c8b')
   })
  }
  const anchor=[]
  for(let i=0;i<=spans;i++){
   const d=a+i*step,q=sample(d),r=az(d)
   if(i&&i<spans)m.group(q.x,q.y,q.z,r,()=>{
    m.box(0,-.936,0,1.215,.238,2.329,'#c6c1ad',.052)
    m.box(0,-1.108,0,.936,.106,1.965,'#82918b')
    m.box(0,-1.667,0,.894,1.038,1.538,'#b4b5a5',.092)
    m.box(0,-1.882,0,.934,.214,1.592,'#637e78',.043)
    for(const k of side)m.box(0,-1.434,k*.769,.37,.536,.04,'#9ea792')
   })
   // Put gantries on the far edge, keeping the car windows unobstructed.
   const v=section(d)
   anchor.push(v(2.887,0))
   if(i===0||i===spans)continue
   const z=-1.28
   m.group(q.x,q.y,q.z,r,()=>{
    m.box(0,1.435,z,.089,3.123,.11,'#53666b')
    m.box(0,.102,z,.189,.354,.19,'#8c9b94')
    m.rod([0,2.272,z],[0,2.768,-.422],.035,'#798e8b')
    m.rod([0,2.768,z],[0,2.768,.248],.039,'#53666b')
    m.rod([0,2.934,z],[0,2.887,0],.026,'#6d817d')
    m.cyl(0,2.672,.043,.059,.156,'#ad7852',6)
   })
  }
  // The lower contact wire is level. The messenger takes the sag.
  strip(2.598,0,.024,.022,'#485c60','#53686d')
  for(let i=1;i<anchor.length;i++){
   const d=a+(i-.5)*step,p=sample(d)
   m.tube([anchor[i-1],[p.x,railY+2.813,p.z],anchor[i]],.014,'#486575',7)
  }
 }),true)
}
const approaches=[
 {x:121.15,start:68.51,gate:69.89,foot:70.39,half:1.134},
 {x:199.115,start:67.90,gate:70.32,foot:77.267,half:.925}
]
// Only loose stones and short grass are omitted under these two narrow walks.
// Both access points are in surveyed gaps between existing flower groups.
function reserve(x,z,r=0){
 return approaches.some(a=>Math.abs(x-a.x)<a.half+r+.126&&z>=a.start-r&&z<=a.foot+r+1.04)
}
// Low access walks lead to the service side of the noise barriers. There
// are no ticket signs, passenger platforms or markers inviting boarding.
const shoreEdge=2.187,deck=1.56
function passage(m,hz,cx,cz){
 const {x,start,gate,foot}=approaches[hz?0:1]
 const w=hz?.731:.688,end=cz-shoreEdge,n=10,rise=deck/n
 const rim=hz?'#6c8988':'#7f9092',bar='#bdc7c2'
 const step=(end-foot)/n,q=ceil((foot-start)/.624),l=(foot-start)/q
 m.group(x-cx,0,-cz,0,()=>{
  for(let i=0;i<q;i++){
   m.box(0,.009,start+(i+.5)*l,w*2,.018,l-.008,i%3?'#b9bdb1':'#bec4b7')
  }
  for(const k of side){
   m.box(k*(w-.046),.018,(foot+start)*.5,.092,.036,foot-start,'#85938a')
   // First post stays clear of the reachable street.
   const X=k*(w-.054)
   const spans=hz?2:4
   for(let i=0;i<=spans;i++){
    const z=gate+(foot-gate)*i/spans
    m.box(X,.287,z,.035,.554,.037,rim)
   }
   for(const y of [.204,.542])m.box(X,y,(gate+foot)/2,.032,.032,foot-gate,bar)
  }
  for(let i=0;i<n;i++){
   const z=foot+(i+.5)*step,y=(i+1)*rise
   m.box(0,y-.069,z,2*w,.138,step,'#b5bdb7')
   m.box(0,y-.029,z-step*.493,2*w,.03,.018,'#d2d7cc')
  }
  for(const k of side){
   const X=k*(w-.054)
   for(let j=1;j<=5;j++){
    const z=foot+(end-foot)*j/5,h=.11+deck*j/5
    m.box(X,h+.214,z,.046,.564,.043,rim)
   }
   m.rod([X,.542,foot],[X,.542+deck,end],.026,bar)
   m.rod([X,.204,foot],[X,.204+deck,end],.015,rim)
   m.rod([X,.064,foot],[X,deck-.056,end],.068,slate)
  }
  m.box(0,-.174,(foot+end)*.5,1.118,1.634,.496,'#919d91')
 })
}
// A small acoustic cover screens the parked consist from the fixed
// camera. Keep the continuous skin on both sides, including the low
// running gear, and leave the entire pantograph envelope unobstructed.
function terminal(hz){
 const cx=hz?(west+gateH)/2:(east+gateX)/2,cz=hz?79.9:85.2
 const end=hz?-1:1,door=approaches[hz?0:1].x-cx
 const rim=hz?'#658486':'#7c8d90',roof=hz?'#a5bdbb':'#b7c2c3',frame='#cbd3ce'
 const shade=hz?'#638084':'#737f84',L=12.8
 const station=make((hz?'杭州':'湘潭')+'岸 · 隔声棚',m=>m.using(sheet,()=>{
  m.box(0,.564,-.274,25.6,.568,3.392,'#859590')
  m.box(0,.916,-.32,25.6,.16,3.734,'#bcc4ba')
  for(let i=-2;i<=2;i++){
   m.box(i*5.67,-.418,-.18,1.016,1.396,1.83,'#95a198',.076)
   m.box(i*5.67,-.746,-.18,1.086,.312,1.93,'#617b77',.052)
  }
  m.box(0,1.278,-1.593,25.6,.564,1.188,'#a2ada7')
  m.box(0,1.278,1.259,25.6,.564,.509,'#a2ada7')
  m.box(0,1.465,-2.173,25.6,.098,.044,rim)
  for(const k of side){
   m.box(0,1.066,k*.451,25.6,.148,.105,'#697375')
   m.box(0,2.396,k*1.17,25.6,1.672,.136,roof)
   m.box(0,2.611,k*1.241,25.55,.533,.021,shade)
   m.box(0,2.317,k*1.257,25.58,.041,.048,rim)
   m.box(0,2.891,k*1.257,25.58,.044,.048,frame)
   for(let j=0;j<=12;j++){
    const x=(j-6)*2.122
    m.box(x,2.4,k*1.254,.059,1.697,.067,frame)
    if(j===12)continue
    for(const y of [2.538,2.684])m.box(x+1.061,y,k*1.257,2.062,.021,.019,roof)
    if(j===2||j===9)m.using(bulbs,()=>m.box(x+1.061,2.182,k*1.252,.396,.039,.042,'#e6e1cd'))
   }
  }
  // Maintenance railing opens solely towards the low access stair.
  const gap=hz?.731:.688
  for(const [a,b] of [[-L,door-gap],[door+gap,L]]){
   const n=ceil((b-a)/2)
   for(let i=0;i<=n;i++)m.box(a+(b-a)*i/n,deck+.271,-2.134,.036,.542,.036,rim)
   for(const y of [.204,.542])m.box((a+b)/2,deck+y,-2.134,b-a,.03,.03,frame)
  }
  // The shallow rounded roof follows the clearance profile. Continuous
  // longitudinal seams and fine cross ribs catch the grazing light.
  const arc=[[-1.238,3.192],[-1.223,3.397],[-1.146,3.559],[-1.007,3.701],
   [-.792,3.812],[-.454,3.88],[.454,3.88],[.792,3.812],[1.007,3.701],
   [1.146,3.559],[1.223,3.397],[1.238,3.192]]
  for(let j=1;j<arc.length;j++){
   const [z,y]=arc[j-1],[Z,Y]=arc[j]
   m.face([[-L,y,z],[L,y,z],[L,Y,Z],[-L,Y,Z]],j===6?frame:roof)
   if(j===5||j===8)m.box(0,y+.011,z,25.6,.023,.034,'#96a8a7')
  }
  for(let j=-6;j<=6;j++){
   const x=j*2.122
   m.tube(arc.map(([z,y])=>[x,y,z]),j%6?.021:.036,frame,5)
  }
  // Only the outer end is closed. The bridge entrance remains open.
  const cap=end*12.783
  m.box(cap,2.097,0,.034,2.207,2.477,rim)
  m.face(arc.map(([z,y])=>[cap,y,z]),roof)
  for(const k of side)m.box(cap+end*.019,2.099,k*.981,.039,2.194,.056,frame)
  for(let j=-2;j<=2;j++)m.box(cap+end*.027,2.504+j*.092,0,.061,.034,1.357,shade)
  passage(m,hz,cx,cz)
 }),true)
 station.position.set(cx,0,cz)
 return station
}
// A swept, tapered cab rather than a sphere intersecting a square coach.
// The leading and trailing windscreens follow the curved skin itself.
function carriage(i){
 const nose=i===0?-1:i===2?1:0,sign=nose||1
 return make(['湘潭 → 杭州 · 流线车头','云湾 · 受电弓车','云湾 · 尾车'][i],m=>m.using(coach,()=>{
  const white='#f6f2e6',belt='#19516e',teal='#0d8296',rubber='#343d42',glass='#1d3f50'
  const stations=[[-3.052,.812,.312,1.696]]
  if(nose)stations.push([1.291,.812,.312,1.696],[1.505,.797,.315,1.68],
   [1.771,.759,.327,1.606],[2.043,.694,.345,1.46],[2.293,.617,.365,1.255],
   [2.475,.569,.384,1.134],[2.737,.508,.425,1.016],[2.927,.42,.464,.948],
   [3.038,.31,.52,.872],[3.087,.161,.59,.819],[3.1,.066,.644,.758])
  else stations.push([3.052,.812,.312,1.696])
  let last
  for(let j=0;j<stations.length;j++){
   const [x,w,b,t]=stations[j],r=t-b
   const points=[[-.79,0],[-.957,.041],[-1,.17],[-1,.224],[-1,.371],[-1,.79],
    [-.98,.881],[-.91,.946],[-.743,.987],[0,1],[.743,.987],[.91,.946],
    [.98,.881],[1,.79],[1,.371],[1,.224],[1,.17],[.957,.041],[.79,0]]
    .map(([z,y])=>[sign*x,b+r*y,z*w])
   if(j===0||j===stations.length-1)m.face(points,white)
   if(last)for(let k=0;k<points.length;k++){
    const index=(k+1)%points.length,sideIndex=min(k,17-k)
    let color=sideIndex===2?teal:sideIndex===4&&j<=3?belt:white
    if(nose&&j>=3&&j<=6&&sideIndex>=5)color=glass
    if(nose&&j>=7&&j<=8&&sideIndex===4)color=i===0?'#fff1aa':'#cd3934'
    m.face([last[k],last[index],points[index],points[k]],color)
   }
   last=points
  }
  const c=nose?-.648*nose:0,w=nose?4.49:5.953
  m.box(c,.289,0,w,.27,1.394,'#636f72',.051)
  for(const k of side){
   for(let j=0;j<(nose?6:7);j++){
    const x=nose?sign*(-1.805+j*.514):(j-3)*.557
    m.box(x,1.117,k*.814,.413,.443,.021,j%3?'#50727c':'#65949b')
    m.box(x,.887,k*.814,.45,.029,.03,'#161f2b')
   }
   for(const x of nose?[-2.534*sign]:[-2.495,2.495]){
    m.box(x,.972,k*.823,.576,1.204,.042,'#dde4df')
    m.box(x,1.173,k*.848,.367,.426,.014,'#355469')
    m.box(x,.575,k*.852,.574,.034,.021,teal)
    m.box(x,.358,k*.825,.591,.035,.082,slate)
   }
   for(const d of side){
    const x=d*axle
    m.cyl(x,.183,k*.452,.183,.142,rubber,14,1,[H,0,0])
    m.cyl(x,.183,k*.531,.103,.048,'#65716f',10,1,[H,0,0])
    m.box(x,.241,k*.711,.818,.135,.09,'#3b4348',.037)
   }
   if(nose)m.box(-sign*2.917,1.15,k*.818,.059,.342,.019,gold)
  }
  m.box(c,1.725,0,nose?1.877:3.648,.121,.916,'#b0bbb8',.044)
  for(let k=-3;k<=3;k++)m.box(c+k*.149,1.792,0,.039,.022,.743,'#78898b')
  if(!nose){
   for(const k of side){
    m.cyl(-.814,1.842,k*.211,.076,.154,'#97523e',7)
    m.rod([-.814,1.916,k*.211],[.245,2.254,k*.225],.041,slate)
    m.rod([.245,2.254,k*.225],[-.414,2.507,k*.192],.033,ink)
   }
   m.box(-.414,2.539,0,.104,.066,1.059,ink)
  }
 }),false)
}
// The two ends of a bellows are tied to the two actual end walls. Each
// rib interpolates its own corners; an outside bend never opens a gap.
function bellows(){
 const g=new T.BufferGeometry(),a=new T.BufferAttribute(new Float32Array(9*4*3),3)
 a.setUsage(T.DynamicDrawUsage);g.setAttribute('position',a)
 const ix=[]
 for(let i=0;i<8;i++)for(let k=0;k<4;k++){
  const j=i*4+k,l=i*4+(k+1)%4
  ix.push(j,l,l+4,j,l+4,j+4)
 }
 g.setIndex(ix)
 const o=new T.Mesh(g,new T.MeshBasicMaterial({color:'#343e44',side:T.DoubleSide}))
 g.boundingSphere=new T.Sphere(V(0,1,0),1.624)
 o.name='折棚风挡'
 return o
}
function flex(mesh,A,B){
 const a=mesh.geometry.attributes.position
 const ca=cos(A.rotation.y),sa=sin(A.rotation.y),cb=cos(B.rotation.y),sb=sin(B.rotation.y)
 const u=A.position.x+3.052*ca,v=A.position.z-3.052*sa
 const x=B.position.x-3.052*cb,y=B.position.z+3.052*sb
 mesh.position.set((u+x)/2,railY,(v+y)/2)
 for(let i=0;i<=8;i++){
  const t=i/8,w=i%2?.665:.595
  for(let k=0;k<4;k++){
   const z=k<2?-w:w,h=k===1||k===2?1.472:.482
   a.setXYZ(i*4+k,(u+z*sa)*(1-t)+(x+z*sb)*t-mesh.position.x,h,(v+z*ca)*(1-t)+(y+z*cb)*t-mesh.position.z)
  }
 }
 a.needsUpdate=true
}
const a=V(),b=V(),speaker=V(),runTime=7.36,layover=2.42,ramp=.216
function fraction(u){
 if(u>1-ramp)return 1-fraction(1-u)
 if(u>=ramp)return (u-ramp*.5)/(1-ramp)
 return (u-ramp*sin(PI*u/ramp)/PI)*.5/(1-ramp)
}
function velocity(u){
 const t=min(u,1-u)
 return (t>=ramp?1:.5-.5*cos(PI*t/ramp))/(1-ramp)
}
function service(tr,p){
 const exposed=world.visible&&!S.opening,km=tr.length-24.8
 const u=min(1,elapsed/runTime)
 tr.progress=fraction(u)
 const d=tr.length-12.4-km*tr.progress
 const speed=km*velocity(u)/runTime,inMotion=exposed&&!O.reduced&&!S.paused
 let lo=Infinity,hi=-Infinity
 for(let i=0;i<tr.cars.length;i++){
  const s=d+(i-1)*pitch,m=tr.cars[i]
  tr.sample(s-axle,a);tr.sample(s+axle,b)
  m.position.copy(a).add(b).multiplyScalar(.5)
  m.rotation.y=-atan2(b.z-a.z,b.x-a.x)
  // Beyond this point the side screen AND the roof block all sight lines.
  m.visible=world.visible&&s+half>tr.band[0]-2.56&&s-half<tr.band[1]+2.56
  lo=min(lo,s-half);hi=max(hi,s+half)
 }
 for(let i=0;i<2;i++){
  const joint=tr.gangways[i],A=tr.cars[i],B=tr.cars[i+1]
  joint.visible=A.visible&&B.visible
  if(joint.visible)flex(joint,A,B)
 }
 // Public study coordinates always refer to the physical tip of the cab.
 // Progress uses the full run including both covered sections, frozen at
 // 1 until the next (zero-based) cycle. The point is reused each frame.
 const cab=tr.cars[0],yaw=cab.rotation.y
 tr.head.set(cab.position.x-half*cos(yaw),railY+.701,cab.position.z+half*sin(yaw))
 tr.onBridge=exposed&&tr.head.x>=gateH&&tr.head.x<=gateX
 tr.centre=d;tr.speed=inMotion?speed:0
 const start=max(lo,tr.band[0]),end=min(hi,tr.band[1])
 tr.lit=world.visible&&start<end?[start,end]:null
 passRailLights(tr)
 tr.near=Infinity
 const marker=Bay.plan.stops.X02
 const distance=tr.lit&&inMotion&&!S.silent&&p&&marker?hypot(p.x-marker.x,p.z-marker.z):Infinity
 if(distance<26&&Bay.Nav.city(p)===3){
  const mid=tr.cars[1],dx=p.x-mid.position.x,dz=p.z-mid.position.z
  const near=min(end,max(start,d+dx*cos(mid.rotation.y)-dz*sin(mid.rotation.y)))
  tr.sample(near,speaker)
  tr.near=hypot(p.x-speaker.x,p.z-speaker.z)
  if(tr.near>.001&&tr.near<65){
   // The train is audible only near the Xiangtan study. Fade the source
   // as it clears the portal, while preserving its true position and speed.
   const angle=tr.az(near),gain=(1-smooth(14,26,distance))*smooth(0,3.5,end-start)
   Bay.Audio?.vehicle?.('yun-shuttle',{kind:'train',x:speaker.x,z:speaker.z,gain,
    speed,vx:-speed*cos(angle),vz:speed*sin(angle),maxDist:65,
    wetness:Bay.Climate?.uniforms?.ycRain?.value.x||0,occluded:end-start<2})
   hearing=true;return
  }
 }
 if(hearing){Bay.Audio?.vehicle?.('yun-shuttle',null);hearing=false}
}
function init(v){for(const _ of assemble(v)){}}
function* assemble(v){
 if(view||!v?.town)return
 view=v
 Bay.Climate?.accent?.(coach,'train')
 Bay.Climate?.accent?.(trackSteel)
 railLighting()
 const tr=route()
 world=new T.Group();world.name='湘潭开往杭州的列车'
 const fixed=tr.fixed=new T.Group();fixed.name='云湾 · 滨水铁路'
 fixed.add(terminal(true));yield
 fixed.add(viaduct(tr));yield
 fixed.add(terminal(false));world.add(fixed);yield
 for(let i=0;i<3;i++){
  const car=carriage(i)
  yield
  world.add(car);tr.cars.push(car)
  if(i===0)continue
  const joint=bellows()
  world.add(joint);tr.gangways.push(joint)
 }
 trains.push(tr);view.town.add(world)
 elapsed=O.reduced?.5*runTime:0
 update(0)
}
function update(dt=0,p=Bay.player||view?.mid){
 if(!view)return
 world.visible=!S.opening||(S.progress||0)>.816
 if(!S.opening&&!O.reduced&&!S.paused){
  const next=elapsed+max(0,dt),period=runTime+layover
  trains[0].cycle+=floor(next/period)
  elapsed=next%period
 }
 bulbs.emissive.setRGB(1,.486,.146).multiplyScalar(.031+.975*(Bay.Climate?.lamps||0))
 service(trains[0],p)
}
Bay.Shuttle={init,assemble,update,trains,reserve}
})()
