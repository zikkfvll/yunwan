/* 杭州 · 西湖春水。The water, route graph and camera belong to the town.
   One local scene, no loaders, timers, picking, colliders or global material edits. */
;(function lakeScene(){
'use strict'
const B=window.Bay,K=window.ModelKit
if(!B||!K||B.WestLake)return
const {T,V,random}=K
const {abs,cos,sin,sqrt,hypot,pow,floor,min,max,atan2,PI}=Math
const TAU=2*PI, SEA=-.837, AZ=PI/5, U=cos(AZ), W=sin(AZ), DYKE=Math.acos(.7)
const STONES=[[45.61,-18.12],[52.48,-16.30],[53.45,-22.21]], ISLE=[54.70,-33.93], TOWER=[67.65,-42.06]
const clamp=(v,a=0,b=1)=>max(a,min(b,v)),mix=(a,b,t)=>a+(b-a)*t
const ease=t=>(t=clamp(t),t*t*(3-2*t))
const plus=(a,b,s=1)=>[a[0]+b[0]*s,a[1]+b[1]*s,a[2]+b[2]*s]
const diff=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]]
const lerp=(a,b,t)=>[mix(a[0],b[0],t),mix(a[1],b[1],t),mix(a[2],b[2],t)]
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
const unit=a=>{const r=1/(hypot(...a)||1);return [a[0]*r,a[1]*r,a[2]*r]}
const up=[0,1,0],right=[1,0,0],polar=(r,y,a)=>[r*sin(a),y,r*cos(a)]
const colors=new Map()
function ink(c){
 if(typeof c!=='number')return c
 let rgb=colors.get(c)
 if(!rgb){const v=new T.Color(c);colors.set(c,rgb=[v.r,v.g,v.b])}
 return rgb
}
function dye(c,k){const a=ink(c);return [a[0]*k,a[1]*k,a[2]*k]}
const stone=1,wood=2,tile=3,leaf=4,lamp=5,silk=6,metal=7
const jade=0x497972,patina=0x326359,gilt=0xd8a35e,oxide=0xa4422b,teak=0x844428,soot=0x472b23
let view,root,paint,far,near,water,boat,distantBoat,clock=0,chop=0,lastDetail=false
const sun={value:new T.Vector4()},air={value:new T.Vector3()},visitor={value:new T.Vector4(0,-100,0,.895)}
const windSample={},lantern={value:V()},cabinBasis={value:null}
const willowWind=`
   if(craft.x==4.&&craft.y>0.&&wlWind.z>.0){
     float q=wlSky.x*1.64-position.x*.57-position.z*.32;
     float w=(.057*sin(q)+.029*sin(q*1.83+position.y*.91))*wlWind.z;
     transformed.xz+=craft.y*(wlWind.xy*.063+vec2(w,.42*w));
     transformed.y-=craft.y*(wlSky.z*.037+.014*abs(w));
   }
`
let willowDepth
function enamel(){
 willowDepth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,side:T.DoubleSide})
 willowDepth.customProgramCacheKey=()=>'west-lake-willow-depth-1'
 willowDepth.onBeforeCompile=s=>{
  Object.assign(s.uniforms,{wlSky:sun,wlWind:air})
  s.vertexShader='attribute vec2 craft; uniform vec4 wlSky; uniform vec3 wlWind;\n'+s.vertexShader.replace(
   '#include <begin_vertex>','#include <begin_vertex>\n'+willowWind)
 }
 const mat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
 mat.customProgramCacheKey=()=>'westlake:timber-and-tile:4'
 mat.shadowSide=T.DoubleSide
 mat.onBeforeCompile=s=>{
  Object.assign(s.uniforms,{wlSky:sun,wlWind:air,wlWalker:visitor,wlLamp:lantern,wlCabin:cabinBasis})
  const both=`
   varying vec3 wlPoint,wlWorld;
   varying vec2 wlFinish;
   uniform vec4 wlSky;
  `
  s.vertexShader=both+`
   attribute vec2 craft;
   uniform vec3 wlWind;
  `+s.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   wlPoint=position;wlFinish=craft;
   ${willowWind}
   wlWorld=(modelMatrix*vec4(transformed,1.)).xyz;
  `)
  s.fragmentShader=both+`
   uniform vec4 wlWalker;
   uniform vec3 wlLamp;
   uniform mat3 wlCabin;
   float wlPaperShadow(vec3 q){
    // Transform into the same rocking frame as the real lamp. The reed
    // roof is an elliptical arch, not a flat horizontal shadow plane.
    vec3 lamp=vec3(1.627,1.852,.67),delta=q-lamp;
    float lip=1.905+.654*sqrt(max(0.,1.-q.z*q.z/ (.993*.993)));
    float roof=1.-smoothstep(-.045,.031,q.x-1.623);
    roof*=1.-smoothstep(.95,1.033,abs(q.z));
    float clear=1.-roof*smoothstep(-.006,.048,q.y-lip);
    // Front stanchion. Grow the penumbra with blocker-to-receiver distance.
    float t=clamp(dot(vec2(1.498,.879)-lamp.xz,delta.xz)/max(.0001,dot(delta.xz,delta.xz)),0.,1.);
    vec3 hit=lamp+t*delta;
    float pen=.012+.097*(1.-t);
    float span=smoothstep(.47,.55,hit.y)*(1.-smoothstep(1.88,1.951,hit.y));
    clear*=1.-.94*span*(1.-smoothstep(.73,.99,t))*(1.-smoothstep(.056-pen,.056+pen,length(hit.xz-vec2(1.498,.879))));
    if(q.y<.841){
     // Wicker scatters a little transmitted light. The seat is opaque.
     vec2 basket=lamp.xz+delta.xz*min(1.,1.011/max(.01,-delta.y));
     float cover=1.-smoothstep(.378,.516,length(basket-vec2(2.329,.036)));
     clear*=1.-.81*cover*(1.-smoothstep(.756,.841,q.y));
     vec2 seat=lamp.xz+delta.xz*min(1.,1.174/max(.01,-delta.y));
     float bench=1.-smoothstep(.194,.262,abs(seat.x-1.241));
     bench*=1.-smoothstep(.795,.901,abs(seat.y));
     clear*=1.-.95*bench*(1.-smoothstep(.601,.677,q.y));
    }
    return clear*smoothstep(.091,.229,q.y);
   }
   float wlSkirt(vec3 q,vec3 n,float side){
    vec3 d=vec3(side*.697,1.874,1.691)-q;
    float r2=dot(d,d);
    if(r2>5.92||d.y<=.016)return 0.;
    float cosIn=max(0.,dot(d,n))*inversesqrt(r2+.01);
    float escape=smoothstep(.02,.49,d.y*inversesqrt(r2+.01));
    float t=clamp(dot(vec2(.984*side,1.704)-q.xz,d.xz)/max(.0001,dot(d.xz,d.xz)),.0,1.);
    float gap=length(q.xz+t*d.xz-vec2(.984*side,1.704));
    float clear=mix(1.,smoothstep(.083,.158,gap),smoothstep(.016,.076,t));
    return .514*cosIn*escape*clear*(1.-smoothstep(3.97,5.92,r2))/(.416+r2);
   }
   float wlPaperLight(vec3 p,vec3 n){
    vec3 d=wlLamp-p;
    float r2=dot(d,d);
    if(r2>6.25)return 0.;
    float reach=1.-smoothstep(2.92,6.25,r2);
    float cosine=max(0.,dot(d,n))*inversesqrt(r2+.034);
    vec3 q=vec3(1.627,1.852,.67)-wlCabin*d;
    return .36*cosine*reach*wlPaperShadow(q)/(r2+.417);
   }
   float wlHash(vec2 p){
     vec3 v=fract(p.xyx*vec3(.1137,.1499,.1297));
     v+=dot(v,v.zxy+27.31);
     return fract((v.x+v.y)*v.z);
   }
   float wlGrain(vec2 p){
     vec2 q=floor(p),v=fract(p);
     v=v*v*(3.-2.*v);
     return mix(mix(wlHash(q),wlHash(q+vec2(1.,0.)),v.x),
                mix(wlHash(q+vec2(0.,1.)),wlHash(q+1.),v.x),v.y);
   }
  `+s.fragmentShader.replace('#include <color_fragment>',`
   #include <color_fragment>
   // The same narrow portrait cutaway as the street meshes on the far bank.
   vec3 eye=vec3(.487304,.559193,.670706);
   vec3 d=wlWorld-wlWalker.xyz;
   float depth=dot(d,eye);
   if(depth>.72){
     vec3 lat=d-depth*eye;
     float x=dot(lat,vec3(.809017,0.,-.587785));
     float gap=length(vec2(x,max(0.,abs(lat.y)*1.20622-.91)))-wlWalker.w;
     if(gap<.0||(gap<.56&&wlHash(floor(gl_FragCoord.xy))>smoothstep(.0,.56,gap)))discard;
   }
   float part=wlFinish.x;
   vec2 p=vec2(wlPoint.x+.73*wlPoint.z,wlPoint.y+.41*wlPoint.z-.227*wlPoint.x);
   float grain=wlGrain(p*4.52);
   float closeUp=1.-smoothstep(.028,.129,max(fwidth(p.x),fwidth(p.y)));
   float speck=(wlHash(floor(p*51.))-.5)*closeUp;
   if(part==1.){
     float wet=1.-smoothstep(-.82,-.47,wlWorld.y+.21*(grain-.5));
     diffuseColor.rgb*=(.892+.19*grain+.174*speck)*mix(vec3(1.),vec3(.31,.51,.44),wet);
   }else if(part==2.){
     float fibre=wlGrain(vec2(p.x*2.8,(wlPoint.y+.069*wlPoint.z)*39.)+grain*1.85);
     diffuseColor.rgb*=.81+.23*grain+(.077+.159*closeUp)*fibre;
   }else if(part==3.)diffuseColor.rgb*=.876+.189*grain+.094*speck;
   else if(part==4.)diffuseColor.rgb*=.865+.21*grain+.111*speck;
   if(part<4.)diffuseColor.rgb*=1.-wlSky.z*.105;
   // Local shade underneath the moving woven canopy and behind the basket.
   if(part==2.&&abs(wlPoint.x)<3.79&&wlPoint.y<.89){
    float cover=1.-smoothstep(.86,1.62,abs(wlPoint.x-.27));
    float basket=1.-smoothstep(.33,.619,length(wlPoint.xz-vec2(2.329,.036)));
    diffuseColor.rgb*=1.-.286*cover-.35*basket*(1.-smoothstep(.528,.6,wlPoint.y));
   }
  `).replace('#include <opaque_fragment>',`
   if(part==4.)outgoingLight+=.099*(1.-wlSky.w)*diffuseColor.rgb;
   if(part==5.)outgoingLight+=vec3(1.14,.524,.123)*wlSky.y*wlFinish.y;
   if(part==6.)outgoingLight+=vec3(.78,.291,.042)*wlSky.y*wlFinish.y;
   if(part==7.)outgoingLight+=diffuseColor.rgb*(.061+.21*wlSky.y);
   if(wlSky.y>.001&&part!=6.){
    vec3 wlN=inverseTransformDirection(normal,viewMatrix);
    float paperLux=wlPaperLight(wlWorld,wlN);
    vec3 q=wlWorld-vec3(54.70,0.,-33.93);
    if(q.y>.087&&q.y<1.874&&dot(q.xz,q.xz)<10.84){
     mat2 invIsle=mat2(0.68417930,0.72931385,-0.72931385,0.68417930);
     q.xz=invIsle*q.xz;wlN.xz=invIsle*wlN.xz;
     paperLux+=wlSkirt(q,wlN,1.)+wlSkirt(q,wlN,-1.);
    }
    outgoingLight+=vec3(1.,.426,.112)*(diffuseColor.rgb+.025)*wlSky.y*paperLux;
   }
   if(part==3.)outgoingLight+=vec3(.043,.052,.057)*wlSky.z*max(.0,normal.z);
   #include <opaque_fragment>
  `)
 }
 B.Climate?.accent?.(mat,'foliage','(part==4.?smoothstep(0.,.104,wlFinish.y):0.)')
 return mat
}

// Joined profiles, sweeps and folded surfaces are batched by scenery, not by
// every baluster, rafter or petal. The two scales use identical anchor points.
class Work {
 constructor(fine){this.fine=fine;this.p=[];this.c=[];this.i=[];this.f=[];this.frame=[0,0,0,1,0,1]}
 at(x,y,z,yaw,fn,k=1){
  const q=this.frame,[X,Y,Z]=this.world([x,y,z]),co=cos(yaw),si=sin(yaw)
  this.frame=[X,Y,Z,q[3]*co-q[4]*si,q[4]*co+q[3]*si,q[5]*k]
  fn();this.frame=q
 }
 world([x,y,z]){
  const [X,Y,Z,c,s,k]=this.frame
  return [X+k*(x*c+z*s),Y+k*y,Z+k*(z*c-x*s)]
 }
 v(pt,color,kind=0,weight=0){
  const p=this.world(pt),a=ink(color),i=this.p.length/3
  this.p.push(...p);this.c.push(...a);this.f.push(kind,weight);return i
 }
 face(q,c,k=0,w=0){
  const j=this.p.length/3
  for(let i=0;i<q.length;i++)this.v(q[i],c,k,Array.isArray(w)?w[i]:w)
  for(let i=2;i<q.length;i++)this.i.push(j,j+i-1,j+i)
 }
 // Vertex sharing on a continuous surface keeps curved highlights intact.
 stitch(a,b,n,loop=true){
  for(let j=0;j<n-(loop?0:1);j++){
   const h=(j+1)%n
   this.i.push(a+j,a+h,b+h,a+j,b+h,b+j)
  }
 }
 box(x,y,z,w,h,d,c,k=0,a=0,glow=0){
  const co=cos(a),si=sin(a),q=[]
  for(const yy of [-h/2,h/2])for(const [X,Z] of [[-w,-d],[-w,d],[w,d],[w,-d]])
   q.push([x+(X*co+Z*si)/2,y+yy,z+(Z*co-X*si)/2])
  for(const r of [[4,5,6,7],[3,2,1,0],[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7]])
   this.face(r.map(i=>q[i]),c,k,glow)
 }
 turn(x,y,z,profile,n,c,k=0,a=0,cap=true,glow=0){
  let first,last,prev
  for(const [dy,r,tone=c,rz=r,twist=0] of profile){
   const row=this.p.length/3,ring=[]
   for(let j=0;j<n;j++){
    const t=TAU*j/n+a+twist,v=[x+r*sin(t),y+dy,z+rz*cos(t)]
    this.v(v,tone,k,glow);ring.push(v)
   }
   if(prev!==undefined)this.stitch(prev,row,n)
   if(!first)first=ring
   last=ring;prev=row
  }
  if(cap){this.face(first.reverse(),profile[0][2]??c,k,glow);this.face(last,profile[profile.length-1][2]??c,k,glow)}
 }
 drum(x,y,z,r,h,c,n=8,ratio=1,k=0,a=0,glow=0){
  this.turn(x,y,z,[[-h/2,r],[h/2,r*ratio]],n,c,k,a,true,glow)
 }
 oval(x,y,z,rx,ry,rz,c,n=8,k=0,glow=0){
  const steps=max(4,floor(n*.68)),profile=[]
  for(let j=0;j<=steps;j++){
   const a=(j/steps-.5)*3.02
   profile.push([sin(a)*ry,cos(a)*rx,c,cos(a)*rz])
  }
  this.turn(x,y,z,profile,n,c,k,0,true,glow)
 }
 pipe(q,r,c,n=6,k=0,cap=false){
  let ax,first,last,prev
  for(let i=0;i<q.length;i++){
   const t=unit(diff(q[min(q.length-1,i+1)],q[max(0,i-1)])),row=this.p.length/3
   const side=unit(cross(t,ax||(abs(t[1])>.91?right:up)))
   ax=cross(side,t)
   const rad=Array.isArray(r)?r[i]:r,ring=[]
   for(let j=0;j<n;j++){
    const a=TAU*j/n,v=plus(plus(q[i],ax,rad*cos(a)),side,rad*sin(a))
    this.v(v,c,k);ring.push(v)
   }
   if(prev!==undefined)this.stitch(prev,row,n)
   if(!first)first=ring
   prev=row;last=ring
  }
  if(cap){this.face(first.reverse(),c,k);this.face(last,c,k)}
 }
 rod(a,b,r,c,n=5,k=0,end=r){this.pipe([a,b],[r,end],c,n,k)}
 mesh(name,cast=true){
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(this.p,3))
  g.setAttribute('color',new T.Float32BufferAttribute(this.c,3))
  g.setAttribute('craft',new T.Float32BufferAttribute(this.f,2))
  g.setIndex(this.i);g.computeVertexNormals();g.computeBoundingSphere()
  g.boundingSphere.radius+=.27
  const o=new T.Mesh(g,paint);o.name=name
  o.castShadow=cast;o.receiveShadow=true
  return o
 }
}
function sculpt(name,fine,build,cast=true){
 const m=new Work(fine)
 build(m)
 return m.mesh(name,cast)
}


// 苏堤。The two skew end cuts follow the actual straight shoreline segments.
// Only the ends of the stone footings meet land, at the existing ground datum.
function stonework(m){
 const fine=m.fine,rand=random(610618),gray=[0xb9b8a7,0xb5b4a7,0xc5bdac,0xa6aca2,0xcac7b3]
 const ash=()=>gray[floor(rand()*gray.length)]
 const wing=5.85,width=1.28,R=3.04
 const crown=x=>.044+2.11*pow(max(0,cos(x*PI/(2*wing))),1.63)
 const end=(s,z)=>s<0?-16.46-.648*z:16.205+.849*z
 for(const s of [-1,1]){
  // A slightly wider meadow shoulder on each approach.
  const wall=(z,y,t)=>[mix(s*wing,end(s,z),t),mix(y,y-.05,t**4),z]
  for(const [z,b,c] of [[-1.55,-.99,0x7c9955],[-.99,.99,0x9d9782],[.99,1.55,0x82995c]]){
   m.face([wall(z,.034,0),wall(z,.034,1),wall(b,.034,1),wall(b,.034,0)],c,stone)
  }
  const n=fine?19:7
  for(let j=0;j<n;j++){
   const a=(j+.014)/n,b=(j+.986)/n
   for(let r=0;r<(fine?2:1);r++){
    const z=fine?r*.98-.981:-.98,h=fine?.961:1.96
    m.face([wall(z,.048,a),wall(z,.048,b),wall(z+h,.048,b),wall(z+h,.048,a)],ash(),stone)
   }
  }
  for(const side of [-1,1]){
   const z=1.54*side,h=1.39*side,zz=1.58*side,L=fine?12:5
   m.face([wall(z,-1.09,0),wall(z,-1.09,1),wall(z,.024,1),wall(z,.024,0)],0x646f61,stone)
   for(let i=0;i<L;i++){
    const t=i/L,b=(i+.986)/L
    const off=(rand()-.5)*.049
    const y=.091+off,base=-.276+off
    m.face([wall(h,y,t),wall(zz,y,t),wall(zz,y,b),wall(h,y,b)],ash(),stone)
    m.face([wall(zz,y,t),wall(zz,y,b),wall(zz,base,b),wall(zz,base,t)],dye(ash(),.79),stone)
    if(fine){
     const w=zz+side*(rand()-.5)*.09
     m.face([wall(w,base,t),wall(w,base,b),wall(w,-.96,b),wall(w,-.96,t)],dye(ash(),.63),stone)
     m.face([wall(zz,base,t),wall(w,base,t),wall(w,base,b),wall(zz,base,b)],0x818277,stone)
    }
   }
  }
 }
 const key=(t,out,z)=>[(R+.315*out)*sin(t),-.707+(2.092+.374*out)*cos(t),z]
 const spans=fine?29:13
 for(let i=0;i<spans;i++){
  const a=(i/spans-.5)*PI,b=((i+1)/spans-.5)*PI
  m.face([key(a,0,-width),key(b,0,-width),key(b,0,width),key(a,0,width)],dye(ash(),.57),stone)
  for(const s of [-1,1]){
   const z=s*width,w=(width+.073)*s,D=(width+.118)*s
   const A=key(a,1,z),C=key(b,1,z)
   m.face([A,C,[C[0],crown(C[0])-.057,z],[A[0],crown(A[0])-.057,z]],dye(ash(),.795),stone)
   const c=i===(spans-1)/2?0xe6ddc3:ash(),gap=fine?.004:.0
   m.face([key(a,0,z),key(b,0,z),key(b,1,z),key(a,1,z)],0x858479,stone)
   const k=i===(spans-1)/2?D:w
   m.face([key(a+gap,0,k),key(b-gap,0,k),key(b-gap,1,k),key(a+gap,1,k)],c,stone)
   for(const edge of [0,1])m.face([key(a,edge,z),key(b,edge,z),key(b,edge,k),key(a,edge,k)],dye(c,.84),stone)
  }
 }
 for(const side of [-1,1]){
  const z=side*width
  for(const s of [-1,1]){
   const a=s*(R+.315)
   const n=fine?5:2
   for(let j=0;j<n;j++){
    const t=j/n,b=(j+1)/n,x=mix(a,s*wing,t),X=mix(a,s*wing,b)
    const q=z+side*.256*t,r=z+side*.256*b
    const h=crown(x)-.062,H=crown(X)-.062
    m.face([[x,-1,q],[X,-1,r],[X,H,r],[x,h,q]],dye(ash(),.77),stone)
    if(fine){
     for(const y of [-.49,-.13,.19,.5]){
      if(H>y+.04)m.face([[x,y,q+.005*side],[X,y,r+.005*side],[X,y+.019,r+.005*side],[x,y+.019,q+.005*side]],0x777e73,stone)
     }
    }
   }
   m.face([[s*R,-.707,z],[a,-.707,z],[a,-1,z],[s*R,-1,z]],0x737967,stone)
  }
 }
 const N=fine?38:16
 for(let j=0;j<N;j++){
  const x=wing*(2*j/N-1),X=wing*(2*(j+1)/N-1),h=crown(x),H=crown(X)
  const w=width+.064+max(0,(abs(x)-R-.315)/(wing-R-.315))*.234
  const v=width+.064+max(0,(abs(X)-R-.315)/(wing-R-.315))*.234
  m.face([[x,h,-w],[x,h,w],[X,H,v],[X,H,-v]],dye(ash(),1.064),stone)
  for(const s of [-1,1]){
   m.face([[x,h,s*w],[X,H,s*v],[X,H-.136,s*v],[x,h-.136,s*w]],0xbab6a6,stone)
   if(fine)m.face([[x,h+.005,s*w],[x,h+.005,0],[x+.014,mix(h,H,.045)+.005,0],[x+.014,mix(h,H,.045)+.005,s*w]],0x928f7c,stone)
  }
 }
 // A continuous stone parapet slopes with the path. Slotted panels let light through.
 for(const s of [-1,1]){
  const z=1.183*s,n=12
  for(let i=0;i<=n;i++){
   const x=wing*(2*i/n-1),h=crown(x),X=x+2*wing/n,H=crown(X)
   const tint=i%3?0xd6d0b9:0xdcd6c3
   m.box(x,h+.444,z,.169,.971,.175,tint,stone)
   m.box(x,h+.927,z,.213,.094,.207,0xe3ddcc,stone)
   if(fine){
    m.box(x,h+.095,z,.26,.234,.252,0xb4b4a2,stone)
    m.turn(x,h,z,[[.964,.053],[1.021,.098],[1.086,.083],[1.15,.022]],7,tint,stone)
   }
   if(i===n)continue
   for(const [y,t] of [[.161,.132],[.782,.119]]){
    const p=(a,b,c)=>[a?X:x,(a?H:h)+b+y,z+c]
    m.face([p(0,t/2,-.077),p(0,t/2,.077),p(1,t/2,.077),p(1,t/2,-.077)],0xe9e4cf,stone)
    for(const q of [-.077,.077])m.face([p(0,-t/2,q),p(1,-t/2,q),p(1,t/2,q),p(0,t/2,q)],tint,stone)
   }
   if(fine){
    for(const a of [.28,.72])m.box(mix(x,X,a),mix(h,H,a)+.47,z,.082,.533,.094,tint,stone)
    m.rod([x,h+.608,z],[X,H+.608,z],.032,0xb7b6a3,5,stone)
   }
  }
 }
}
function rock(m,x,y,z,rx,ry,rz,c,seed,n=7){
 const q=[]
 for(let j=0;j<n;j++){
  const a=TAU*j/n,v=.79+.23*seed(),r=.34+seed()*.37
  const pt=(u,h,t)=>[x+rx*(u*sin(a+t)+.114*h),y+ry*h,z+rz*(u*cos(a+t)-.084*h)]
  q.push([pt(v*.87,-.79,0),pt(v,.16+seed()*.23,.08),pt(r,.67+.33*seed(),.2)])
 }
 for(let j=0;j<n;j++){
  const a=q[j],b=q[(j+1)%n]
  for(let h=0;h<2;h++)m.face([a[h],b[h],b[h+1],a[h+1]],dye(c,.684+.169*h+.266*seed()),stone)
 }
 m.face(q.map(r=>r[2]),c,stone)
}
function rush(m,x,y,z,h,rand,bright=false){
 const n=m.fine?12:5
 for(let i=0;i<n;i++){
  const a=TAU*rand(),r=(.18+.65*rand())*h,l=h*(.48+.56*rand())
  const p=[x,y,z],d=[sin(a),0,cos(a)],q=[d[2],0,-d[0]]
  const b=plus([x,y+l*.65,z],d,r*.35),t=plus([x,y+l*(1.1-.32*r/h),z],d,r)
  const w=h*(.031+.049*rand()),c=bright?0xa7b752:[0x798b39,0x638347,0x80a349,0x4c7f54][i%4]
  m.face([p,plus(b,q,-w),t,plus(b,q,w)],c,leaf,[0,.09,.24,.09])
  if(bright&&m.fine&&i%4===0)m.rod(t,plus(t,[0,.116,.018]),.024,0xbd8549,4)
 }
}
// Each long willow spray hangs from an actual fork. A bent ribbon carries
// individual lanceolate leaves, with stiffer weights nearest the branch.
function willow(m,x,z,scale,rot,seed){
 const fine=m.fine
 // The root collar meets a raised bed of moss along the stone verge.
 m.turn(x,.039,z,[[0,.574,0x516337,.286],[.076,.46,0x708443,.244],[.105,.296,0x798e40,.202]],9,0x56693c,leaf)
 if(fine){
  const under=random(seed+9462)
  for(let i=0;i<13;i++){
   const a=TAU*i/13
   rush(m,x+.487*sin(a),.072,z+.224*cos(a),.131+.242*under(),under,i%8===0)
  }
 }
 m.at(x,.014,z,rot,()=>{
  const bark=0x5c4430
  const trunk=[[0,-.17,0],[.092,.41,.048],[.024,1.54,.098],[-.237,2.45,.193],[-.132,3.53,.116],[.267,4.32,-.095],[.437,5.18,-.144]]
  m.pipe(trunk,[.348,.232,.187,.164,.119,.08,.038],bark,fine?10:6,wood,true)
  if(fine)for(let j=0;j<7;j++){
   const a=TAU*j/7
   m.rod(plus(trunk[1],polar(.143,0,a)),polar(.46,-.01,a),.107,bark,5,wood,.043)
   m.pipe(trunk.slice(1,5).map((p,i)=>plus(p,polar(.215-.031*i,.0,a+.24*i))),[.024,.019,.016,.009],j%2?0x86633e:0x463624,4,wood)
  }
  const count=11
  for(let i=0;i<count;i++){
   if(!fine&&i%3===1)continue
   const rng=random(seed*31+i*1331),a=i*2.39996+rng()*.54,base=trunk[3+floor(i/3.7)]
   const r=(1.62+.83*rng())*(1-.039*i)
   const tip=polar(r,4.44+i*.187+.6*rng(),a)
   const shoulder=plus(lerp(base,tip,.41),polar(.222,.61,a+.8))
   const elbow=plus(lerp(shoulder,tip,.62),[0,.51,0])
   m.pipe([base,shoulder,elbow,tip],[.103,.058,.032,.014],bark,fine?6:4,wood)
   for(let side=-1;side<=1;side++){
    const f=plus(side?elbow:tip,polar(side?.66+.48*rng():.127,.22-rng()*.57,a+side*1.02))
    const b=side?shoulder:elbow,c=plus(lerp(b,f,.68),[0,.34,.041])
    if(fine)m.pipe([b,c,f],[.039,.02,.007],0x735134,4,wood)
    // New growth curls over the branch before falling, breaking up the bare forks.
    const tuft=random(seed+49*i+393*(side+1))
    for(let j=0;j<(fine?11:4);j++){
     const w=tuft(),root=lerp(c,f,w),az=a+side*1.32+(tuft()-.5)*3.72
     const length=.268+.473*tuft(),height=.147+.27*tuft()
     const knee=plus(root,polar(length*.42,height,az))
     const end=plus(root,polar(length,.018-.338*tuft(),az))
     const edge=polar((fine?.053:.119)+.039*tuft(),.058,az+PI*.5)
     const tone=[0x6e9c3b,0x819f44,0x589040,0x91ae4e,0x81ad48][j%5]
     m.face([root,plus(knee,edge),end,plus(knee,edge,-1)],tone,leaf,[0,.14,.28,.14])
    }
    const strands=fine?4:2
    for(let j=0;j<strands;j++){
     const rnd=random(seed*545+i*191+(side+1)*813+j*67)
     const tone=[0x638a39,0x75a54a,0x58883f,0x86a73e,0x759045,0x8fb34a][floor(rnd()*6)]
     const head=j===0?f:lerp(c,f,rnd()),hang=min(head[1]-.63,1.49+2.625*rnd())
     const direction=a+side*.86+(rnd()-.5)*1.54,drift=.154+rnd()*.46
     const phase=rnd()*TAU,span=fine?.013+.015*rnd():.097+.064*rnd(),angle=AZ-rot-DYKE+.69*(rnd()-.5)
     const edge=[cos(angle),0,-sin(angle)],steps=fine?9:4
     let prev
     for(let l=0;l<=steps;l++){
      const t=l/steps
      const p=plus(head,polar(drift*(1-Math.exp(-t*5.4))+.059*sin(6*t+phase)*t,.182*sin(PI*t)-hang*pow(t,1.42),direction))
      p[0]+=.136*t*t+.066*sin(phase+7*t)*t
      const c=dye(tone,(.77+.42*t+.24*rnd())*(j===0?1:.956))
      const w=span*(.65+.75*sin(PI*t))*(l===steps?.19:1),bend=t**1.38
      const first=m.v(plus(p,edge,-w),c,leaf,bend)
      m.v(plus(p,edge,w),c,leaf,bend)
      if(prev!==undefined)m.stitch(prev,first,2,false)
      prev=first
      if(fine&&l>0){
       const q=polar(.074+.158*rnd(),-.136-rnd()*.19,direction+(l%2?1.46:-1.48)+.66*rnd())
       const joint=plus(plus(p,q,.39),[0,.046,0])
       const width=.028+.023*rnd(),axis=unit([q[1]*edge[0],-q[0]*edge[0]-q[2]*edge[2],q[1]*edge[2]])
       m.face([p,plus(joint,axis,width),plus(p,q),plus(joint,axis,-width)],dye(c,1.09),leaf,bend)
      }
     }
    }
   }
  }
 },scale)
}
function causeway(m){
 const rand=random(4603)
 m.at(36,0,-28,DYKE,()=>{
  stonework(m)
  for(const [x,z,k,a,r] of [[-11.58,-1.083,.839,.7,339],[-7.86,1.107,1.024,3.308,159],[7.72,-.976,1.093,1.432,45],[11.69,.92,.827,2.79,645]])
   willow(m,x,z,k,a,r)
  for(const side of [-1,1])for(const s of [-1,1]){
   for(let j=0;j<17;j++){
    const x=s*(6.04+rand()*7.72),z=side*(1.113+rand()*.3)
    if(m.fine||j%3===0)rush(m,x,.048,z,.136+.412*rand(),rand)
    if(j%4===0)rock(m,x,-.639,side*1.59,.35+.277*rand(),.56,.338,0x869179,rand,5)
   }
  }
 })
}


// Octagonal galleries and the smaller six-sided pavilion share a roof section.
// Each hip has its own rising curve. A second folded edge closes the soffit.
function roof(m,n,r,y,inner,rise,upturn,pavilion=false){
 const fine=m.fine,b=PI/n,sh=sin(b),ch=cos(b),N=fine?(pavilion?14:10):4,M=fine?6:3
 const verdigris=pavilion?0x495d60:0x50685e
 for(let i=0;i<n;i++)m.at(0,0,0,i*2*b,()=>{
  const p=(u,t,h=0,out=0)=>{
   const R=mix(inner,r,t)+out
   const loft=upturn*pow(abs(u),3.24)*pow(t,2.17)
   return [R*sh*u,y+rise*pow(1-t,1.78)+loft+h,R*ch]
  }
  let prev
  for(let j=0;j<=M;j++){
   const t=j/M,row=m.p.length/3
   for(let h=0;h<=N;h++){
    const u=h*2/N-1
    const k=.61+.412*t+.048*sin(3.61*h)+.073*abs(u)+.109*(j%2)
    m.v(p(u,t),dye(verdigris,k),tile)
   }
   if(prev!==undefined)m.stitch(prev,row,N+1,false)
   prev=row
  }
  // A straight chord from the drip to the ridge would breach the concave tiles.
  // Keep the underside below the sampled surface, including the lifted corners.
  let underside
  if(fine)for(const t of [0,.36,.716,1]){
   const row=m.p.length/3
   for(let j=0;j<=N;j++)m.v(p(2*j/N-1,t,t===1?-.134:-.174),0x593325,wood)
   if(underside!==undefined)m.stitch(underside,row,N+1,false)
   underside=row
  }
  for(let j=0;j<N;j++){
   const u=2*j/N-1,v=2*(j+1)/N-1
   const a=p(u,1),b=p(v,1),c=p(v,1,-.134),d=p(u,1,-.134)
   m.face([a,b,c,d],pavilion?0x384341:0x4c5244,tile)
   if(!fine)continue
   m.face([p(u,1,-.084,.012),p(v,1,-.084,.012),p(v,1,-.116,.012),p(u,1,-.116,.012)],pavilion?0x9c7454:0xbc874a,metal)
   // The roll tiles converge toward the ridge, widening at the drip edge.
   for(let h=0;h<M;h++){
    const t=h/M,l=(h+1)/M,w=(v-u)*(pavilion?.195:.173)
    m.face([p(u,t,.012),p(u+w,t,.021),p(u+w,l,.021),p(u,l,.012)],j%2?0x6a7b73:0x68746a,tile)
   }
   const q=(u+v)*.5
   m.face([p(q-.033,1,-.007,.018),p(q+.033,1,-.007,.018),p(q+.028,1,-.057,.018),p(q,1,-.073,.018),p(q-.028,1,-.057,.018)],pavilion?0x62706c:0x82765a,metal)
  }
  const arr=Array.from({length:M+1},(_,j)=>p(1,j/M,.037))
  const tip=plus(arr[M],[.104*sh,upturn*.235,.104*ch])
  const trim=pavilion?0x688281:0x9a8c62
  if(fine)m.pipe([...arr,tip],Array.from({length:M+2},(_,j)=>j===M+1?.034:.063),trim,5,tile,true)
  else for(let j=1;j<=M;j++){
   const end=j===M?tip:arr[j],edge=[.044,0,-.044]
   m.face([plus(arr[j-1],edge),plus(end,edge),plus(end,edge,-1),plus(arr[j-1],edge,-1)],trim,tile)
  }
  if(fine){
   // Bronze corner bells hang under the swept eave, on a real pendant.
   const [x,h,z]=p(1,1,-.117,-.152)
   m.rod([x,h,z],[x,h-.193,z],.012,0x51442f,4,metal)
   m.turn(x,h-.216,z,[[-.064,.073],[-.021,.052],[.055,.033]],6,0xb8954b,metal)
   m.rod([x,h-.251,z],[x,h-.336,z],.012,gilt,4,metal)
   m.face([[x,h-.329,z],[x-.036,h-.394,z],[x,h-.47,z],[x+.036,h-.394,z]],0xa98741,metal)
  }
 })
}
function column(m,x,z,base,h,r){
 if(!m.fine){m.rod([x,base,z],[x,base+h,z],r,oxide,4,wood);return}
 const n=8
 m.drum(x,base+h/2,z,r,h,oxide,n,.921,wood)
 m.turn(x,base,z,[[0,r*1.55],[.082,r*1.53],[.136,r*1.24],[.179,r*1.19]],n,0xb3ada0,stone)
 m.drum(x,base+.224,z,r*1.094,.053,0x683223,n,1,wood)
 m.drum(x,base+h-.17,z,r*1.195,.081,0xd19a58,n,1,metal)
}
function gallery(m,n,r,base,h,pavilion=false){
 const b=PI/n,Z=r*cos(b),L=r*sin(b),fine=m.fine
 for(let j=0;j<n;j++)m.at(0,base,0,j*2*b,()=>{
  const elaborate=fine&&(pavilion||j<3||j>5)
  if(!elaborate){
   m.rod([L,0,Z],[L,h,Z],.112,oxide,4,wood)
   m.face([[-L,h-.269,Z],[L,h-.269,Z],[L,h,Z],[-L,h,Z]],patina,wood)
   if(j!==0||(!pavilion&&base>=1.2))m.face([[-L,.248,Z],[L,.248,Z],[L,pavilion?.61:.47,Z],[-L,pavilion?.61:.47,Z]],0x944122,wood)
   return
  }
  column(m,L,Z,0,h,pavilion?.115:.099)
  m.box(0,h-.21,Z,L*2+.119,.183,.175,pavilion?0x2b5c55:0x793624,wood)
  m.box(0,h-.072,Z+.076,L*2+.179,.128,.29,patina,wood)
  if(fine){
   m.box(0,h-.268,Z+.094,L*2-.082,.023,.037,gilt,metal)
   for(const s of [-1,1]){
    m.rod([L*s,h-.635,Z],[(L-.37)*s,h-.23,Z],.067,0x933b29,5,wood)
    m.box(L*s,h-.111,Z+.081,.326,.111,.37,oxide,wood)
    m.box(L*s,h-.032,Z+.135,.488,.077,.29,0xbc6e39,wood)
   }
   m.box(0,h-.17,Z+.069,.312,.117,.126,0x466862,wood)
   m.box(0,h-.17,Z+.136,.177,.054,.025,0xe2af63,metal)
  }
  // Leave an open bay facing the steps.
  if(j===0&&(pavilion||base<1.2))return
  const y=pavilion?.751:.456
  m.box(0,y,Z,2*L,.067,.09,pavilion?0x97412f:0xb4512c,wood)
  m.box(0,.157,Z,2*L,.082,.107,soot,wood)
  if(pavilion)m.box(0,.37,Z-.122,2*L,.094,.381,0x9f5534,wood)
  if(!fine)return
  for(let s=1;s<=5;s++){
   const u=L*(s/3-1)
   m.box(u,y/2+.084,Z,.044,y-.143,.058,pavilion?0x953321:0xac492b,wood)
  }
  if(!pavilion)m.box(0,y-.097,Z,2*L,.024,.048,gilt,metal)
 })
}
function pagoda(m){
 const fine=m.fine,n=8,b=PI/n
 m.at(TOWER[0],0,TOWER[1],AZ-.272,()=>{
  m.turn(0,0,0,[[0,4.12],[.128,4.12],[.16,3.825],[.376,3.77],[.48,3.64],[.51,3.35],[.724,3.246],[.77,3.41],[.914,3.42]],8,0xbab6a4,stone,b)
  for(let j=0;j<8;j++)m.at(0,0,0,j*PI/4,()=>{
   if(j===0||j===4){
    for(let k=0;k<6;k++)m.box(0,.075+k*.151,4.163-.214*k,1.61,.15,.263,0xd1c9b3,stone)
    for(const s of [-1,1])m.rod([s*.861,.233,4.259],[s*.861,1.087,3.045],.112,0xcac7b6,6,stone)
   }else if(fine){
    m.box(0,.59,3.105,2.438,.102,.12,0x8a8e83,stone)
    for(const q of [-1,0,1])m.box(q*.856,.596,3.148,.66,.156,.09,0xd2cba9,stone)
   }
  })
  // Five progressively recessed storeys. The top roof converges to the finial.
  for(let i=0;i<5;i++){
   const base=.937+2.338*i,R=3.132-.198*i,h=i===0?1.818:1.792
   const r=R-.546,d=r*cos(b),w=2*r*sin(b),outer=R+.905
   m.drum(0,base-.061,0,R+.136,.119,i?0x86472a:0xb2af99,8,1,i?wood:stone,b)
   m.drum(0,base+h*.5,0,r,h,0x843a26,n,1,wood,b)
   for(let j=0;j<n;j++)m.at(0,base,0,TAU*j/n,()=>{
    const l=w*.817,tone=.497+.241*(.5+.5*sin(i*6.14+j*2.04))
    // Paired lacquered doors below the galleries, including the brass pulls.
    if(!i&&!j){
     m.box(0,.725,d+.035,l,1.469,.061,0x47271f,wood)
     for(const side of [-1,1]){
      const x=side*l*.25
      m.box(x,.691,d+.089,l*.439,1.287,.078,0x8e3524,wood)
      m.box(x,1.073,d+.139,l*.356,.363,.044,0xbd8950,lamp,0,.546)
      if(fine){
       for(const k of [-1,0,1])m.box(x+.156*k,1.063,d+.173,.031,.442,.048,0x5e2d22,wood)
       m.box(x,1.064,d+.176,l*.39,.037,.048,soot,wood)
       m.box(x,.362,d+.137,l*.343,.45,.032,0x702c21,wood)
       m.box(side*.121,.683,d+.151,.092,.171,.044,0xc69354,metal)
       const loop=Array.from({length:11},(_,q)=>[side*.121+.058*cos(q*TAU/10),.639+.059*sin(q*TAU/10),d+.19])
       m.pipe(loop,.013,gilt,4,metal)
      }
     }
     m.box(0,1.399,d+.089,l+.123,.12,.179,0xaa6c34,wood)
     return
    }
    if(!fine||j===3||j===4||j===5){
     for(const sign of [-1,1]){
      const a=.056*sign,b=.47*l*sign,Z=d+.032
      m.face([[a,.354,Z],[b,.354,Z],[b,1.395,Z],[a,1.395,Z]],0x916740,lamp,tone)
     }
     return
    }
    m.box(0,.821,d+.014,l,1.176,.049,0x946a41,lamp,0,tone)
    m.box(0,.213,d+.079,w*.947,.35,.101,0x9b482e,wood)
    for(const s of [-1,1]){
     m.box(s*l*.503,.886,d+.065,.103,1.46,.139,0x6d3021,wood)
     m.box(s*l*.248,.886,d+.047,.051,1.121,.073,0x663522,wood)
    }
    m.box(0,.836,d+.065,.081,1.16,.122,0x64321f,wood)
    for(const y of [.466,1.116,1.38])m.box(0,y,d+.084,l,.042,.077,soot,wood)
    m.box(0,1.492,d+.054,w*.93,.134,.148,0xa27439,metal)
    for(const s of [-1,1])m.box(s*w*.377,1.481,d+.133,.253,.086,.094,jade,wood)
   })
   gallery(m,n,R,base,h)
   roof(m,n,outer,base+h,i===4?.143:R-.117,i===4?1.578:2.253-h,i===4?.52:.382)
  }
  const y=.937+4*2.338+1.792+1.578
  m.turn(0,y-.082,0,[[0,.37],[.092,.32],[.196,.217],[.295,.244],[.394,.188],[.511,.089],[1.64,.028]],12,0xc5914a,metal)
  for(let i=0;i<6;i++)m.drum(0,y+.58+.136*i,0,.271-.024*i,.065,0xdbab62,10,.876,metal)
  m.oval(0,y+1.453,0,.105,.142,.105,0xedc379,9,metal)
 })
}
function islet(m){
 const rand=random(6201),b=PI/6,n=6
 m.at(ISLE[0],SEA,ISLE[1],AZ+.189,()=>{
  // Low rock shelves sit behind the plinth so the space between columns stays open.
  m.turn(0,0,0,[[-.23,2.392],[.226,2.249],[.682,2.167]],12,0x707b69,stone)
  for(let i=0;i<21;i++){
   const a=i*TAU/21,r=2.259+rand()*.255,X=r*sin(a),Z=r*cos(a)
   if(i<2||i>19)continue
   rock(m,X,.099,Z,.471+.32*rand(),.477+rand()*.352,.463+rand()*.24,[0x949885,0xb1ac95,0x7c8577,0xa49f89][i%4],rand,m.fine?7:5)
   if(a<.59||a>5.67)continue
   const k=m.fine?4:1
   for(let j=0;j<k;j++)rush(m,X+rand()*.521-.3,.326,Z+rand()*.53-.27,.48+rand()*.686,rand,i%3===0)
  }
  m.drum(0,.589,0,2.246,.521,0xa39980,6,1,stone,b)
  m.drum(0,.89,0,2.343,.17,0xc9c5b2,6,1,stone,b)
  for(let j=0;j<5;j++)m.box(0,.797-.164*j,2.081+.215*j,1.296,.285,.239,0xb9b4a1,stone)
  gallery(m,n,1.968,.966,2.638,true)
  m.drum(0,3.598,0,2.06,.172,0x7b3828,6,1,wood,b)
  roof(m,n,2.957,3.638,.116,1.661,.67,true)
  m.turn(0,5.22,0,[[0,.248],[.105,.204],[.226,.092],[.319,.145],[.466,.11],[.589,.021]],9,0xae8c52,metal)
  for(const s of [-1,1]){
   const x=s*.697,z=1.691
   m.rod([x,3.409,z],[x,3.066,z],.017,0x52362a)
   m.turn(x,2.864,z,[[-.197,.101],[-.124,.166],[.087,.175],[.198,.119]],9,0xd4542f,silk,0,true,1.261)
   m.drum(x,2.649,z,.088,.063,0x64452d,7,1,wood)
   m.drum(x,2.54,z,.026,.179,0xc7492b,6,1.48)
  }
 })
}


// 三潭印月。Each of the five round apertures has a raised stone rim,
// a short tunnel and a dark inset. Two openings face the 36-degree camera.
function moon(m,x,z){
 const fine=m.fine,limestone=0xcac7ae,n=fine?20:10
 m.at(x,SEA,z,0,()=>{
  if(!fine){
   m.turn(0,0,0,[[-.182,.64],[.158,.607],[.396,.458],[.53,.564],[.716,.35],
    [1.064,.555],[1.28,.556],[1.519,.438],[1.77,.217],[1.941,.244],
    [2.069,.548],[2.173,.553],[2.551,.153],[2.718,.217],[2.956,.022]],10,limestone,stone)
   for(let j=0;j<5;j++){
    const a=j*TAU/5
    m.face(Array.from({length:8},(_,k)=>polar(.572,1.187+.138*sin(k*TAU/8),a+.268*cos(k*TAU/8))),0x383c35,lamp,1.275)
   }
   return
  }
  m.turn(0,0,0,[[-.26,.654],[.071,.617],[.15,.593],[.224,.516],[.41,.477],[.473,.548],[.555,.564],[.613,.482],[.722,.345]],n,limestone,stone,0,false)
  const center=1.182,h=.46
  const rad=y=>.565*sqrt(1-(y/.581)**2)
  for(let i=0;i<5;i++)m.at(0,center,0,i*TAU/5,()=>{
   const profile=(u,v,r=0)=>polar(rad(v)+r,v,u)
   const ring=(a,r,k)=>profile(Math.asin(r*cos(a)/rad(r*sin(a))),r*sin(a),k)
   const N=16,shade=0x454339
   let prev
   const disc=[]
   for(let j=0;j<N;j++){
    const t=TAU*j/N+PI/4,ca=cos(t),sa=sin(t),g=1/max(abs(ca),abs(sa))
    const u=ca*g*PI/5,v=sa*g*h
    const hole=ring(t,.143,-.088),rim=ring(t,.185,.022)
    const a=lerp(rim,profile(u,v),.49),r=rad(a[1])
    const mid=polar(r,a[1],atan2(a[0],a[2]))
    const curve=[hole,ring(t,.143,.021),ring(t,.162,.041),rim,mid,profile(u,v)]
    const row=m.p.length/3
    for(let k=0;k<curve.length;k++)m.v(curve[k],k===0?shade:k===2?0xe2dfc7:limestone,stone)
    if(prev!==undefined)m.stitch(prev,row,curve.length,false)
    if(j===N-1)m.stitch(row,row-(N-1)*curve.length,curve.length,false)
    prev=row;disc.push(hole)
   }
   m.face(disc,0x383c35,lamp,1.287)
  })
  m.turn(0,0,0,[[1.636,.37],[1.74,.235],[1.851,.212],[1.905,.277],[1.972,.273],[2.012,.413],[2.069,.558],[2.153,.549],[2.218,.427],[2.402,.264],[2.513,.197],[2.571,.138]],n,limestone,stone)
  m.drum(0,1.912,0,.283,.041,0xa3a290,n,1,stone)
  m.drum(0,2.123,0,.565,.054,0xb2b09c,n,1,stone)
  m.turn(0,2.577,0,[[-.047,.123],[.015,.16],[.136,.201],[.239,.157],[.306,.062],[.374,.019]],n,0xccc7aa,stone)
  if(fine)for(let j=0;j<10;j++){
   const a=TAU*j/10
   m.pipe([polar(.458,2.192,a),polar(.319,2.355,a),polar(.162,2.546,a)],[.028,.042,.018],0xdad3ba,5,stone)
   m.rod(polar(.516,.564,a),polar(.362,.72,a),.039,0xb5b397,4,stone,.016)
  }
 })
}
function pods(m,x,y,z,k,angle=0){
 m.at(x,y,z,angle,()=>{
  m.turn(0,0,0,[[0,.052],[.107,.136],[.177,.181],[.216,.176]],11,0x8aa249,leaf)
  m.drum(0,.221,0,.166,.016,0xc3c35a,12,1,leaf)
  if(m.fine)for(let i=0;i<8;i++){
   const a=i*TAU/7,r=i===7?0:.111
   m.drum(r*sin(a),.235,r*cos(a),.026,.016,0x51602d,6,.93)
  }
 },k)
}
function lotuses(m,x,z,k,seed){
 const rand=random(seed)
 m.at(x,SEA,z,AZ,()=>{
  const pads=[[-1.71,.186,.282],[-1.057,.33,.397],[-.814,-.404,.463],[-.478,.777,.291],[.058,.235,.54],[.731,-.418,.428],[1.052,.48,.469],[1.647,.023,.26],[.172,-.62,.274],[.65,1.057,.236]]
  for(const [u,v,r] of pads){
   const h=.047+.194*rand(),a=TAU*rand(),N=m.fine?16:8
   const q=[u,h,v],tint=[0x558a56,0x72974c,0x568e71,0x61934b][floor(4*rand())]
   const tip=t=>[u+r*cos(t),h+r*(.208+.087*sin(3*t+a)+.073*sin(5*t)),v+r*.91*sin(t)]
   for(let j=0;j<N;j++){
    const t=TAU*j/N+a,d=TAU/N
    m.face([q,tip(t+d),tip(t)],dye(tint,.79+.221*abs(sin(5*t))),leaf)
    if(m.fine&&j%2===0)m.face([[u,h+.006,v],plus(tip(t+d*.085),[0,.006,0]),plus(tip(t),[0,.006,0])],0x91aa66,leaf)
   }
   m.rod([u-.024,-.077,v+.031],q,.021,0x456c49,4)
  }
  for(const [u,v,h,r] of [[-.48,.027,.981,.426],[.78,.262,1.143,.218]]){
   m.rod([u-.11,-.091,v+.015],[u,h,v],.024,0x647d3f,5)
   const N=m.fine?9:6
   for(let l=0;l<(m.fine?2:1);l++)for(let j=0;j<N;j++){
    const a=TAU*(j+l*.47)/N,reach=r*(1-.29*l)
    const pt=(t,w,b)=>plus([u,h,v],polar(t*reach,b*r*(r<.3?1.91:1),a+w))
    const b=pt(.053,0,-.057),e=pt(.51,-.365,.122),f=pt(.51,.365,.122)
    const tip=pt(.966,0,.612+.246*l)
    m.face([b,f,e],0xffd8d4)
    m.face([e,f,tip],l?0xffbbca:0xe77f98)
   }
   m.oval(u,h+.093,v,.099,.064,.099,0xf6be43,6)
  }
  m.rod([1.306,-.09,.217],[1.535,.691,.11],.021,0x587447)
  pods(m,1.535,.684,.11,.93)
 },k)
}
function watermarks(m){
 for(const [x,z] of STONES)moon(m,x,z)
 lotuses(m,31.77,-18.68,.939,81)
 lotuses(m,44.62,-31.54,.796,100)
}


// 手划船。+X is the bow. The yuloh is a single continuous spar on a pin
// above the transom. The blade stays in the water across both reversals.
const pin=[-3.249,1.047,.012],grip=[.716,1.007]
const indigo=0x284657,linen=0xd9d4bc,skin=0xb8754e,hair=0x312420
const stations=[
 [-3.34,.627,.868,.036],[-3.058,.742,.76,-.164],[-2.317,.897,.636,-.284],
 [-1.524,1.024,.555,-.344],[-.648,1.077,.521,-.374],[.48,1.072,.516,-.367],
 [1.44,1.008,.551,-.331],[2.135,.929,.606,-.298],[2.754,.753,.679,-.218],
 [3.21,.492,.793,-.061],[3.543,.243,.935,.143],[3.752,.032,1.063,.371]
]
function section(x){
 let i=1
 while(i<stations.length-1&&x>stations[i][0])i++
 const A=stations[i-1],C=stations[i],t=clamp((x-A[0])/(C[0]-A[0]))
 return [x,mix(A[1],C[1],t),mix(A[2],C[2],t),mix(A[3],C[3],t)]
}
function basket(m){
 const n=16
 if(!m.fine){
  m.drum(0,.192,0,.359,.387,0xc09147,8,1.289,wood)
  for(let i=0;i<3;i++){const a=i*TAU/3;m.drum(.194*sin(a),.452,.194*cos(a),.104,.216,0xb2b54e,6,1.639,leaf)}
  return
 }
 m.turn(0,0,0,[[0,.342],[.099,.417],[.277,.474],[.337,.467],[.333,.407],[.079,.327]],n,0xb78242,wood,0,false)
 for(let i=0;i<5;i++){
  const t=i/4
  m.drum(0,.077+.252*t,0,.416+.067*t,.032,i%2?0x9e6e35:0xd7aa60,n,1,wood)
 }
 if(m.fine){
  for(let i=0;i<n;i++){
   const a=i*TAU/n
   m.rod(polar(.39,.036,a),polar(.474,.33,a+.098),.016,0xdeaf67,4,wood)
  }
  const h=Array.from({length:13},(_,j)=>[.458*cos(j*PI/12),.253+.639*sin(j*PI/12),.06*sin(j*PI/12)])
  m.pipe(h,.029,0xc18b44,5,wood)
 }
 for(let j=0;j<5;j++){
  const a=j*TAU/5,p=polar(.257,.287+.061*(j%2),a)
  m.rod([0,.105,0],p,.027,0x6c7f35)
  pods(m,...p,.89+.147*(j%2),a)
 }
 pods(m,0,.494,-.058,.981)
}
function hull(m){
 const fine=m.fine
 const ribs=([x,w,h,l],s)=>[
  [x,l,0],[x,l+.051,w*.585*s],[x,mix(l,h,.42),w*.89*s],
  [x,h-.201,w*.982*s],[x,h-.102,w*s],[x,h,w*s],
  [x,h,w*.899*s],[x,mix(l,h,.39),w*.767*s],[x,l+.111,0]
 ]
 for(const s of [-1,1]){
  const tones=[0x442929,0x513329,0x784329,0xb3743a,0x734027,0xf0b369,0x885332,0x5c3928]
  for(let i=1;i<stations.length;i++){
   const A=ribs(stations[i-1],s),C=ribs(stations[i],s)
   for(let j=0;j<tones.length;j++){
    m.face([A[j],A[j+1],C[j+1],C[j]],dye(tones[j],.945+.053*sin(17.12*i)),wood)
   }
  }
  m.pipe(stations.map(([x,w,h])=>[x,h+.011,s*w*.962]),.059,0xb1743d,fine?7:4,wood)
  if(fine){
   m.pipe(stations.map(([x,w,h])=>[x,h-.161,s*w]),.019,0xe0ab57,5,metal)
   for(const [x,w,h] of stations.slice(1,-1))
    m.rod([x,.171,w*s*.716],[x,h-.031,w*s*.886],.038,soot,5,wood)
  }
 }
 for(const i of [0,stations.length-1]){
  const a=stations[i]
  const q=ribs(a,1).slice(0,6).concat(ribs(a,-1).slice(1,6).reverse())
  m.face(q,teak,wood)
 }
 for(const [a,b,N] of [[-3.32,-1.189,9],[-1.19,1.75,11],[1.75,3.729,9]]){
  for(let j=0;j<N;j++){
   const deck=x=>{
    const [,r,h]=section(x)
    return [x,a< -2?.361+max(0,-x-2.68)*.654:a>1?h-.128:.194,r*(a===-1.19?.788:.896)]
   }
   const [x,y,w]=deck(mix(a,b,j/N)),[X,Y,L]=deck(mix(a,b,(j+.992)/N))
   m.face([[x,y,-w],[x,y,w],[X,Y,L],[X,Y,-L]],[0xb77c41,0xc38b51,0xbd8149,0xab703f][j%4],wood)
  }
 }
 for(const x of [-1.231,1.774]){
  const [,r,h]=section(x)
  m.box(x,(.181+h)/2,0,.061,h-.181,r*1.684,0x7a472b,wood)
 }
 for(const x of [-.654,1.241]){
  m.box(x,.554,0,.518,.111,1.777,0x8a462c,wood)
  m.box(x,.642,0,.442,.073,1.662,0x6f9690)
  for(const s of [-1,1])m.box(x,.37,s*.579,.324,.341,.094,soot,wood)
 }
 m.box(.281,.753,0,.581,.066,.903,0x9b6036,wood)
 m.drum(.281,.469,0,.084,.534,teak,7,1,wood)
 if(fine){
  m.oval(.239,.887,.061,.132,.094,.119,0xaed1b1)
  m.drum(.239,.972,.061,.066,.03,0x89b497,8)
  for(const s of [-1,1])m.drum(.28,.841,.274*s,.059,.107,0xe6e2c7,8,1.26)
 }
 // The arch is bent over wooden ribs, with a woven reed skin and indigo binding.
 const p=(x,a,h=0)=>[x,1.905+(.654+h)*cos(a),(.993+h)*sin(a)]
 const N=fine?18:8
 for(let j=0;j<N;j++){
  const a=PI*(j/N-.5),b=PI*((j+1)/N-.5)
  m.face([p(-1.071,a),p(-1.071,b),p(1.623,b),p(1.623,a)],j%2?0xc49855:0xd1a566,wood)
  if(fine)m.face([p(-1.071,a,.007),p(-1.071,a+.036,.008),p(1.623,a+.036,.008),p(1.623,a,.007)],0xe0b773,wood)
 }
 for(const x of fine?[-1.057,-.392,.26,.948,1.609]:[-1.057,.26,1.609]){
  const q=Array.from({length:N+1},(_,j)=>p(x,PI*(j/N-.5),.006))
  m.pipe(q,abs(x-.26)>1?.054:.031,indigo,5,wood)
 }
 for(const s of [-1,1]){
  const z=.879*s
  m.box(.27,1.916,z,2.779,.111,.123,teak,wood)
  m.box(.27,1.867,.994*s,2.747,.168,.037,indigo)
  for(const x of [-.94,1.498]){
   m.drum(x,1.218,z,.056,1.418,teak,7,1,wood)
   m.rod([x,1.594,z],[x+(x>0?-.277:.277),1.889,z],.034,0x754127,5,wood)
   m.drum(x,.641,z,.081,.12,gilt,6,1,metal)
  }
  const L=fine?12:6
  for(let i=0;i<L;i++){
   const x=2.704*i/L-1.071,w=2.704/L
   m.face([[x,1.803,s*.997],[x+w,1.803,s*.997],[x+w*.78,1.729,s*1.009],[x+w*.24,1.729,s*1.009]],0x345d60)
  }
  if(fine)m.box(.27,1.818,1.017*s,2.704,.029,.023,0xf2d4a1)
 }
 // One paper lamp is hung from the front hoop. Reflected and bounced
 // light share its transformed centre, without adding another scene light.
 m.rod([1.61,2.392,.67],[1.627,2.069,.67],.016,soot,4)
 m.turn(1.627,1.852,.67,[[-.198,.087],[-.12,.153],[.112,.153],[.196,.087]],fine?10:6,0xd85627,silk,0,true,1.47)
 for(const s of [-1,1])m.drum(1.627,1.852+.201*s,.67,.092,.053,0x6a3420,7,1,wood)
 m.drum(1.627,1.534,.67,.022,.199,0xb63727,6,1.55)
 if(fine)for(let i=0;i<6;i++){
  const a=i*TAU/6
  m.rod([1.627+.151*sin(a),1.732,.67+.151*cos(a)],[1.627+.151*sin(a),1.964,.67+.151*cos(a)],.008,0x8c3322,4,wood)
 }
 m.at(2.329,.504,.036,.227,()=>basket(m))
 m.rod([3.049,.682,0],[3.049,.918,0],.072,soot,6,wood)
 if(fine)for(let j=0;j<3;j++){
  const q=Array.from({length:15},(_,i)=>[3.049+.179*cos(TAU*i/14),.749+.031*j,.144*sin(TAU*i/14)])
  m.pipe(q,.02,0xcab179,4,wood)
 }
 // The oarsman's seat and legs live in the boat's own frame.
 m.box(-1.788,.671,0,.479,.126,1.53,teak,wood)
 for(const s of [-1,1]){
  m.box(-1.788,.476,s*.576,.267,.242,.053,soot,wood)
  const knee=[-2.393,.966,s*.281],foot=[-2.584,.497,s*.331]
  m.pipe([[-1.722,.841,s*.152],[-2.057,.891,s*.217],knee,[-2.422,.826,s*.294],foot],[.183,.168,.149,.158,.103],indigo,8)
  m.oval(-2.662,.448,s*.331,.232,.094,.109,0x372722,7)
  m.rod([-3.227,.685,s*.304],pin,.057,teak,5,wood)
 }
 m.drum(...pin,.094,.115,0x9a6e39,7,1,metal)
}
function oarsman(m){
 const fine=m.fine,n=fine?12:6
 // Local origin is the seated hip. The figure faces aft, away from the canopy.
 m.turn(0,0,0,[[-.092,.207,indigo,.307],[.119,.253,indigo,.326],[.227,.216,linen,.284],[.613,.243,linen,.346],[.838,.198,linen,.359],[.951,.142,linen,.198]],n,linen)
 m.drum(0,.989,0,.127,.243,skin,8)
 m.turn(-.057,1.218,0,[[-.221,.107,skin,.12],[-.103,.206,skin,.192],[.086,.226,skin,.207],[.211,.157,skin,.145],[.236,.067,skin,.059]],n,skin)
 m.oval(.029,1.297,0,.213,.218,.211,hair,9)
 m.oval(-.267,1.184,0,.052,.051,.037,skin,6)
 m.turn(-.035,1.374,0,[[-.056,.564],[.004,.586],[.158,.374],[.351,.091],[.368,.041]],fine?22:12,0xd9ac62,wood)
 m.drum(-.035,1.35,0,.589,.029,0x815635,18,1,wood)
 m.drum(-.035,1.639,0,.201,.044,0x735638,14,.78,wood)
 if(fine){
  for(let i=0;i<16;i++){
   const a=i*TAU/16
   m.rod([-.035+.544*sin(a),1.417,.544*cos(a)],[-.035+.125*sin(a),1.706,.125*cos(a)],.009,0xba8644,4,wood)
  }
  for(const s of [-1,1]){
   m.oval(-.076,1.182,.191*s,.041,.069,.032,skin,6)
   m.oval(-.252,1.224,.086*s,.014,.018,.013,hair,5)
   m.rod([-.124,1.363,.236*s],[-.126,.988,.101*s],.011,soot,4)
   m.rod([-.074,.951,.196*s],[-.232,.671,0],.029,indigo,4)
  }
  for(let i=0;i<4;i++)m.box(-.236,.319+.112*i,0,.025,.021,.134,indigo)
 }
}
function yuloh(m){
 m.rod([-2.283,0,0],[1.083,0,0],.065,0xaf7541,8,wood,.042)
 for(const s of [-1,1]){
  const q=[[-1.684,.046],[-2.181,.125],[-2.668,.167],[-2.843,.108]]
  for(let j=0;j<q.length-1;j++){
   const [x,w]=q[j],[X,b]=q[j+1],a=[x,.0,w*s],c=[X,.0,b*s]
   for(const t of [-1,1])m.face([a,c,[X,.043*t,0],[x,.043*t,0]],j===2?0x914629:0xa86233,wood)
  }
 }
 m.drum(-2.842,0,0,.055,.042,0x965334,5)
 for(let i=0;i<2;i++){
  m.oval(grip[i],0,0,.102,.082,.089,skin,m.fine?8:5)
  if(m.fine)m.oval(grip[i]-.024,.062,.029*(2*i-1),.063,.026,.039,0xd3976b,6)
 }
}


const stroke=TAU/2.27,period=28*2.27,Y=V(0,1,0)
function course(t,out){
 const beat=stroke*t
 // Slight acceleration after each sweep. The ellipse naturally eases into its turns.
 const a=TAU*t/period+.00242*sin(beat*2-.72),s=sin(a),c=cos(a)
 const u=53.1+13.1*s-2.35*c,d=15.03+3.8*s+7.05*c
 const du=13.1*c+2.35*s,dd=3.8*c-7.05*s
 const v=hypot(du,dd)
 out.x=u*U+d*W;out.z=d*U-u*W
 out.c=(du*U+dd*W)/v;out.s=(du*W-dd*U)/v
 return out
}
function craft(fine){
 const frame=new T.Group(),o={}
 frame.userData.detail=fine
 frame.name='采莲 · 摇橹船'
 const stock=B.Scenery?.take('boat'+fine,paint)
 const piece=(name,fn)=>{const mesh=stock?.shift()||sculpt(name,fine,fn,false);frame.add(mesh);return mesh}
 o.frame=frame
 o.hull=piece('杉木舟 · 箬篷 · 莲蓬筐',hull)
 o.mate=piece('船家 · 竹笠',oarsman)
 o.oar=piece('橹身 · 榫销与双手',yuloh)
 o.oar.position.fromArray(pin)
 o.arms=[-1,1].map(side=>{
  const arm=piece('卷袖',m=>{
   m.turn(0,0,0,[[-.131,.046],[.02,.139],[.315,.135],[.906,.103],[1.087,.113]],fine?8:5,linen)
   m.drum(0,.968,0,.118,.17,0xb6bca8,7,1)
  })
  const fore=piece('执橹',m=>m.turn(0,0,0,[[-.101,.069],[0,.099],[.226,.107],[.916,.067],[1.045,.058]],fine?8:5,skin))
  return {arm,fore,side}
 })
 return o
}
const motion={},A=V(),E=V(),wrist=V(),reach=V(),elbow=V(),along=V()
function bone(mesh,a,b){
 along.subVectors(b,a);mesh.position.copy(a);mesh.scale.y=along.length()
 mesh.quaternion.setFromUnitVectors(Y,along.normalize())
}
function sail(o,t,chop){
 const pos=course(t,motion),phase=t*stroke,wave=sin(phase),drive=cos(phase),osc=1+.36*chop
 const {frame,mate,oar}=o
 frame.position.set(pos.x,SEA+osc*(.025*sin(t*1.63)+.011*sin(2*phase)),pos.z)
 frame.rotation.set(.023*wave+.009*sin(2.3*t)*osc,atan2(pos.s,pos.c),.0087*sin(1.65*t+.6)+.005*drive,'YZX')
 // Feather the blade through the change of side. It does not hinge at the hands.
 oar.rotation.set(.722*drive,.421*wave,.498+.031*cos(2*phase+.19),'YZX')
 lantern.value.set(1.627,1.852,.67).applyQuaternion(frame.quaternion).add(frame.position)
 frame.updateMatrix()
 cabinBasis.value.setFromMatrix4(frame.matrix).transpose()
 mate.position.set(-1.769,.837,-.082*wave)
 mate.rotation.set(-.011*wave,.102*wave,.157+.046*drive,'YZX')
 for(let i=0;i<2;i++){
  const {arm,fore,side}=o.arms[i]
  A.set(-.013,.736,side*.296).applyQuaternion(mate.quaternion).add(mate.position)
  wrist.set(grip[i],0,0).applyQuaternion(oar.quaternion).add(oar.position)
  reach.subVectors(wrist,A)
  const len=reach.length(),r=.565,s=.553,l=(len*len+r*r-s*s)/(2*len)
  reach.normalize()
  E.set(.132,-.293,side*.962)
  E.addScaledVector(reach,-reach.dot(E)).normalize()
  elbow.copy(A).addScaledVector(reach,l).addScaledVector(E,sqrt(max(0,r*r-l*l)))
  bone(arm,A,elbow);bone(fore,elbow,wrist)
 }
}
// A fixed orthographic reflection of the distant meshes, rasterised once into
// a local colour field. Reuses no host render target and never dirties the street
// shadow pass. Closest positive height wins along each reflected camera ray.
const border=[[28.739,-33.875],[23.47,-23.076],[23.45,-22.281],[25.264,-14.265],[28.681,-9.831],[29.434,-9.178],[40.055,-5.312],[52.506,-5.27],[53.383,-5.412],[64.135,-8.996],[65.131,-9.584],[71.597,-17.04],[71.894,-17.845],[73.516,-26.499],[72.975,-27.916],[68.374,-34.052],[67.257,-34.93],[54.947,-38.715],[41.437,-39.686],[40.441,-39.474],[30.14,-35.183],[29.425,-34.748]]
function tintMap(scene){
 const w=512,h=352,stock=B.Scenery?.take('reflection')
 const data=stock||new Uint8Array(w*h*4)
 if(!stock){
 const depth=new Float32Array(w*h)
 depth.fill(1e3)
 for(const o of scene.children){
  const g=o.geometry,a=g.attributes.position,c=g.attributes.color,f=g.attributes.craft,b=g.attributes.normal,ix=g.index.array
  const X=new Float32Array(a.count),Y=new Float32Array(a.count),H=new Float32Array(a.count)
  for(let j=0;j<a.count;j++){
   const q=H[j]=a.getY(j)-SEA
   X[j]=(a.getX(j)+q*.8714-23)*w/51-.5;Y[j]=(a.getZ(j)+q*1.1994+40)*h/35-.5
  }
  for(let j=0;j<ix.length;j+=3){
   const l=ix[j],m=ix[j+1],r=ix[j+2],x=X[l],y=Y[l]
   const x0=max(0,Math.ceil(min(x,X[m],X[r]))),x1=min(w-1,floor(max(x,X[m],X[r])))
   const y0=max(0,Math.ceil(min(y,Y[m],Y[r]))),y1=min(h-1,floor(max(y,Y[m],Y[r])))
   if(x1<x0||y1<y0||max(H[l],H[m],H[r])<0)continue
   const u=X[m]-x,v=Y[m]-y,s=X[r]-x,t=Y[r]-y,det=u*t-v*s
   if(abs(det)<1e-6)continue
   const q=1/det,light=.658+.42*abs(-.51*b.getX(l)+.75*b.getY(l)+.418*b.getZ(l))
   const red=min(255,light*255*c.getX(l)),green=min(255,light*255*c.getY(l)),blue=min(255,light*255*c.getZ(l))
   const alpha=f.getX(l)===4?169:242
   for(let row=y0;row<=y1;row++)for(let col=x0;col<=x1;col++){
    const a=((col-x)*t-(row-y)*s)*q,b=((row-y)*u-(col-x)*v)*q
    if(a<0||b<0||a+b>1)continue
    const z=H[l]*(1-a-b)+a*H[m]+b*H[r],i=row*w+col
    if(z<.003||z>=depth[i])continue
    depth[i]=z
    data[4*i]=red;data[4*i+1]=green;data[4*i+2]=blue;data[4*i+3]=alpha*(1-.605*ease((z-1)/9))
   }
  }
 }
 }
 const map=new T.DataTexture(data,w,h,T.RGBAFormat)
 map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter
 map.generateMipmaps=true;map.needsUpdate=true;return map
}


// Only a thin clipped reflection and contact layer. Colour, ripples, shoreline
// and depth everywhere else come straight through from Terrain's water.
const track=new T.Vector4(),tip=new T.Vector4(),trail=Array.from({length:6},()=>new T.Vector4())
const strikes=Array.from({length:6},()=>new T.Vector4(-300,-300,-5,0))
let hit=0,previous=-1000
function film(scene){
 const xyz=[],ix=[]
 for(const [x,z] of border)xyz.push(x,SEA+.011,z)
 for(let i=2;i<border.length;i++)ix.push(0,i-1,i)
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));g.setIndex(ix)
 const mat=new T.ShaderMaterial({
  transparent:true,side:T.DoubleSide,depthWrite:false,forceSinglePass:true,fog:true,
  uniforms:{...T.UniformsUtils.clone(T.UniformsLib.fog),wlSky:sun,wlImage:{value:tintMap(scene)},wlBoat:{value:track},wlOar:{value:tip},
   wlLamp:lantern,wlTrail:{value:trail},wlStrikes:{value:strikes},wlPiers:{value:STONES.map(p=>new T.Vector2(...p))}},
  vertexShader:`
   #include <fog_pars_vertex>
   varying vec2 wlUV;
   void main(){
    wlUV=position.xz;
    vec4 mvPosition=modelViewMatrix*vec4(position,1.);
    gl_Position=projectionMatrix*mvPosition;
    #include <fog_vertex>
   }
  `,
  fragmentShader:`
   #include <fog_pars_fragment>
   uniform vec4 wlSky,wlBoat,wlOar,wlTrail[6],wlStrikes[6];
   uniform vec2 wlPiers[3];
   uniform vec3 wlLamp;
   uniform sampler2D wlImage;
   varying vec2 wlUV;
   const vec2 east=vec2(.809017,-.587785),south=vec2(.587785,.809017);
   const vec2 ray=vec2(.8714,1.1994);
   float disk(vec2 p,vec2 r){vec2 v=p/r;return 1.-smoothstep(.16,1.,dot(v,v));}
   float line(float x,float w){return 1.-smoothstep(w*.28,w,abs(x));}
   // Premultiplied accumulation in linear light before display conversion.
   void wash(inout vec4 dest,vec3 tint,float a){
    a=clamp(a,0.,1.);
    dest.xyz=dest.xyz*(1.-a)+tint*a;dest.a+=(1.-dest.a)*a;
   }
   void main(){
    float t=wlSky.x,n=wlSky.w,rain=wlSky.z;
    vec2 xz=wlUV,uv=vec2(dot(xz,east),dot(xz,south));
    float sw=sin(uv.y*11.74-2.314*t+1.47*sin(uv.x*3.1-t));
    float chop=sin(uv.x*5.47+uv.y*18.83+3.857*t);
    float swell=cos(3.44*uv.y-.73*uv.x+1.37*t+sw*.436);
    vec2 noise=(1.+.44*rain)*(east*(.051*sw+.043*swell)+south*(.19*sw+.102*chop+.14*swell));
    vec2 st=(xz-vec2(23.,-40.))/vec2(51.,35.);
    vec4 refl=texture2D(wlImage,st+noise/vec2(51.,35.));
    refl=mix(refl,texture2D(wlImage,st+noise*.29/vec2(51.,35.)),.31);
    vec3 dim=mix(vec3(1.),vec3(.208,.271,.478),n);
    vec4 col=vec4(0.);
    wash(col,(refl.rgb*vec3(.81,.84,.79)+vec3(.009,.047,.055))*dim,
     refl.a*(.368+.057*sw+.038*chop)*(1.-.163*rain));
    float contact=length(xz-vec2(54.7,-33.93))-2.58;
    vec2 d=xz-vec2(36.,-28.);
    vec2 ca=abs(vec2(dot(d,vec2(.7,-.714143)),dot(d,vec2(.714143,.7))));
    contact=min(contact,max(3.026-ca.x,ca.y-1.558));
    float splash=0.,light=0.;
    vec2 paper=xz-wlLamp.xz-ray*(wlLamp.y+.837)+noise*.792;
    light+=.742*disk(vec2(dot(paper,east),dot(paper,south)),vec2(.263,.616));
    for(int i=0;i<3;i++){
     vec2 q=xz-wlPiers[i];
     contact=min(contact,length(q)-.594);
     if(wlSky.y>.002){
      vec2 h=q-ray*1.182+noise*.779;
      vec2 c=vec2(abs(dot(h,east))-.266,dot(h,south)-.38);
      light+=disk(c,vec2(.194,.377))+.234*disk(c,vec2(.476,.912));
     }
    }
    vec2 illum=(xz-vec2(54.70,-33.93)-ray*2.87+noise);
    light+=.39*disk(vec2(abs(dot(illum,east)-.317)-.683,dot(illum,south)-1.66),vec2(.412,1.02));
    if(contact<.98){
     wash(col,vec3(.018,.084,.069)*dim,.426*(1.-smoothstep(-.062,.35,contact+.021*sw)));
     splash+=.124*smoothstep(-.58,.55,chop+.26*sw)*line(sin(12.35*contact-2.87*t+.71*sw),.41)*smoothstep(.016,.19,contact)*(1.-smoothstep(.41,.946,contact));
    }
    d=xz-wlBoat.xy;
    if(dot(d,d)<110.){
     vec2 fore=wlBoat.zw,across=vec2(-fore.y,fore.x);
     vec2 q=vec2(dot(d,fore),dot(d,across));
     vec2 bend=d-ray*2.244+noise;
     vec2 canopy=vec2(dot(bend,fore)-.276,dot(bend,across));
     float f=1.-smoothstep(.71,1.06,max(abs(canopy.x)*.689,abs(canopy.y)*.931));
     wash(col,vec3(.317,.188,.078)*dim,(.239+.045*sw)*f);
     vec2 boatman=d-ray*2.46+fore*1.966+noise;
     wash(col,vec3(.272,.187,.108)*dim,.287*disk(boatman,vec2(.726,.704)));
     float hull=length((q-vec2(-.133,.0))*vec2(.314,1.))-.926;
     wash(col,vec3(.025,.054,.047)*dim,.654*(1.-smoothstep(-.1,.389,hull+.021*chop)));
     float run=wlOar.w;
     if(run>.0){
      splash+=.271*line(hull-.144+.035*sw,.058)*smoothstep(-3.3,2.94,q.x);
      splash+=wlOar.z*.49*disk(xz-wlOar.xy,vec2(.273,.244));
      // Disturbances are left in world coordinates as the scull travels on.
      for(int i=0;i<6;i++){
       vec4 e=wlStrikes[i];float age=t-e.z;
       if(age>=0.&&age<2.27){
        vec2 local=xz-e.xy;
        float r=length(local)+.025*sw+.012*chop;
        float edge=r-.097-age*.69;
        float exposed=.26+.74*smoothstep(-.41,.68,swell+.58*chop+dot(local,east));
        splash+=(line(edge,.047)+.39*line(edge+.159,.037))*
                 (1.-smoothstep(.056,2.19,age))*exposed*e.w*.513;
       }
       if(i<5){
        vec4 a=wlTrail[i],b=wlTrail[i+1];
        vec2 seg=b.xy-a.xy,off=xz-a.xy;
        float along=dot(off,seg)/max(.00001,dot(seg,seg));
        if(along>=0.&&along<1.){
         float dist=length(off-seg*along),l=(float(i)+along)*.2;
         float edge=dist-(.736+l*1.33)+.047*chop;
         splash+=(.245*line(edge,.074)+.149*line(edge+.285,.039))*(1.-l);
        }
       }
      }
     }
    }
    wash(col,vec3(.613,.861,.846)*dim,splash*(.77+.19*swell));
    wash(col,vec3(1.,.551,.161),min(.938,light*.824)*wlSky.y);
    if(col.a<.002)discard;
    gl_FragColor=vec4(col.rgb/col.a,col.a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
   }
  `
 })
 const o=new T.Mesh(g,mat)
 o.name='花港水镜 · 船迹与月影';o.renderOrder=5
 return o
}
const wakePoint={},D=V(),pivot=V()
function disturb(o,t,running){
 track.set(motion.x,motion.z,motion.c,-motion.s)
 // Intersect the true shaft with the lake after pitch, roll and heave.
 pivot.copy(o.oar.position).applyQuaternion(o.frame.quaternion).add(o.frame.position)
 D.set(-1,0,0).applyQuaternion(o.oar.quaternion).applyQuaternion(o.frame.quaternion)
 const dist=(SEA-pivot.y)/D.y
 pivot.addScaledVector(D,dist)
 const power=clamp((2.843-dist)*1.59)*(.339+.661*abs(cos(t*stroke)))
 tip.set(pivot.x,pivot.z,power,running?1:0)
 if(!running)return
 if(t-previous>.448||t<previous){
  previous=t;strikes[hit].set(pivot.x,pivot.z,t,power);hit=(hit+1)%strikes.length
 }
 for(let j=0;j<trail.length;j++){
  const a=course(t-.79*j,wakePoint)
  trail[j].set(a.x-2.436*a.c,a.z+2.436*a.s,0,0)
 }
}
const stills=[['苏堤春晓 · 石拱与垂柳',causeway],['湖心洲 · 六角水榭',islet],
 ['三潭印月 · 荷花',watermarks],['雷峰夕照 · 八角五层',pagoda]]
function fill(g,fine,early){
 while(g.children.length<stills.length){
  const [name,build]=stills[g.children.length]
  const stock=B.Scenery?.take('lake'+fine+g.children.length,paint)
  const mesh=stock?.[0]||sculpt(name,fine,build)
  if(build===causeway&&willowDepth)mesh.customDepthMaterial=willowDepth
  g.add(mesh)
  if(early)return false
 }
 return true
}
// On approach build one piece per frame while still outside the view.
// A direct camera jump synchronously fills any missing pieces.
function prepare(detail,early){
 if(!far){far=new T.Group();far.name='湖山 · 远眺';root.add(far)}
 if(!fill(far,false,early))return
 if(!water){water=film(far);root.add(water);if(early)return}
 if(detail&&!boat){boat=craft(true);root.add(boat.frame);if(early)return}
 if(!detail&&!distantBoat){distantBoat=craft(false);root.add(distantBoat.frame);if(early)return}
 if(detail){
  if(!near){near=new T.Group();near.name='湖山 · 近观';root.add(near)}
  fill(near,true,early)
 }
}
function init(v){
 if(root||!v?.town)return
 view=v;root=new T.Group();root.name='杭州 · 西湖春水';root.visible=false
 // Only the renderer needs the boat light transform. Geometry workers
 // use the smaller geometry library and never run this initializer.
 cabinBasis.value=new T.Matrix3()
 paint=enamel()
 v.town.add(root)
}
function update(dt=0,player=B.player){
 if(!root)return
 const {settings:O={},state:S={},Climate:L}=B
 const mid=view.mid||view.focus||player||{x:48,z:-22},w=view.w||45,h=view.h||30
 const u=U*mid.x-W*mid.z,d=.559193*(W*mid.x+U*mid.z)
 const bottom=view.camera?.bottom??-h*.5,top=view.camera?.top??h*.5
 const show=u+w*.5>25&&u-w*.5<86&&top>d-21&&bottom<d+15
 const moving=!O.reduced&&!S.paused
 if(moving&&Number.isFinite(dt))clock+=max(0,dt)
 const low=O.quality==='low'||O.quality==='auto'&&view.quality===0
 const detail=w<(low?34:lastDetail?108:92)
 if(!show){
  root.visible=false;sun.value.y=0;lantern.value.set(0,-80,0)
  // Offscreen warm-up can wait for the worker, avoiding a duplicate
  // build of the same causeway and reflection on the main thread.
  if(B.Scenery?.stats.status!=='working'&&u+w*.5>13&&u-w*.5<98&&top>d-29&&bottom<d+23)prepare(detail,true)
  return
 }
 prepare(detail,false)
 if(boat)boat.frame.visible=detail
 if(distantBoat)distantBoat.frame.visible=!detail
 if(!root.visible||lastDetail!==detail)view.relight?.()
 lastDetail=detail;root.visible=true
 if(near)near.visible=detail
 far.visible=!detail
 const night=L?.night??0,rain=L?.rain??0
 sun.value.set(clock,L?.lamps??night,rain,night)
 if(player&&Number.isFinite(player.x)&&Number.isFinite(player.z))visitor.value.set(player.x,1.74+(player.altitude||0)-.37*(player.sit||0),player.z,
  .895+.23*(player.ride||0)+.94*(player.cycle||0)+.115*(player.jump?1:0))
 const breeze=moving?B.Currents?.wind?.(36,-28,4,windSample):null
 air.value.set(breeze?.x??.37,breeze?.z??.24,moving?1:0)
 water.visible=w<163
 const current=detail?boat:distantBoat
 if(moving)chop=rain
 sail(current,clock,chop)
 if(water.visible)disturb(current,clock,moving)
}
if(B.jobs){
 B.jobs.lake=post=>{
  for(const fine of [false,true]){
   const g=new T.Group()
   fill(g,fine,false)
   if(!fine)post('reflection',[],tintMap(g).image.data)
   for(let i=0;i<g.children.length;i++)post('lake'+fine+i,[g.children[i]])
   post('boat'+fine,craft(fine).frame.children)
  }
 }
 return
}
B.Scenery?.add(lakeScene)
function queueView(){
 if(!root||distantBoat||root.visible||B.Scenery?.stats.status!=='ready')return true
 prepare(false,true)
 return !!distantBoat
}
B.WestLake={init,update,queueView}
})()

