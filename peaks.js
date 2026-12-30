/* 云湾 · 湖山烟岚
   A folded, continuous watershed. Survey coordinates are along the shore
   and into the hills, aligned to the fixed 36° viewing direction. */
(()=>{
'use strict'
const T=window.THREE,B=window.Bay
if(!T||!B)return
const {max,min,sin,cos,abs,floor,imul,pow,PI}=Math
const C=cos(PI/5),S=sin(PI/5),sea=-.837
const sat=t=>min(1,max(0,t))
const smooth=(l,h,x)=>{const t=sat((x-l)/(h-l));return t*t*(3-2*t)}
const mix=(a,b,t)=>a+(b-a)*t
function hash(x,y){
 let n=imul(x,0x1f1f1f1f)^imul(y,0x45d9f3b)
 n=imul(n^(n>>>16),0x7feb352d);n=imul(n^(n>>>15),0x846ca68b)
 return ((n^(n>>>16))>>>0)/4294967296
}
function noise(x,y){
 const i=floor(x),j=floor(y),a=smooth(0,1,x-i),b=smooth(0,1,y-j)
 return mix(mix(hash(i,j),hash(i+1,j),a),mix(hash(i,j+1),hash(i+1,j+1),a),b)*2-1
}
function stroke(knots){
 return x=>{
  let j=0
  while(j<knots.length-4&&x>knots[j+2])j+=2
  const a=knots[j+1],b=knots[j+3],t=sat((x-knots[j])/(knots[j+2]-knots[j]))
  return mix(a,b,t*t*(3-2*t))+t*(1-t)*.42*((b-(knots[j-1]??a))*(1-t)+((knots[j+5]??b)-a)*-t)
 }
}
// The first low headland curls in from the west. A sheltered inlet opens
// towards the tea ridge, then the shore recedes behind the lake garden.
const shore=stroke([-94,26,-69,41,-49,38,-39,32,-32,37,-21,50,-17,51,-13,54,-6,60,-1,63.7,5,59.1,8,58.4,11,58,14,59.7,18,62.9,22,65.3,25,64.1,29,59.3,34,51.3,40,46.5,44,49,52,51,56,46,63,36,72,40,84,32,102,40,125,44])
const fore=stroke([-94,3,-60,5,-51,2,-42,3.7,-37,4.7,-31,3,-21,4.8,-16,3,-8,1.46,-2,2.8,4,3.76,7,3,13,.6,16,.2,19,.6,22,1.1,28,2.1,31,3.5,35,5.2,43,2,47,1.1,57,1,65,4.4,75,3.1,83,3,95,5,105,2,125,1])
const middle=stroke([-94,5,-66,15,-45,13,-40,8,-28,14,-18,15.7,-8,6.7,1,8,10,13.1,15,11.8,22,14.2,25,10.6,33,6.5,42,10.5,49,16.8,69,7,85,13,100,9,125,12])
const third=stroke([-94,16,-64,9,-51,12,-27,19,-14,17,-3,19,3,17,17,13,29,20,34,19.6,43,11,48,12,58,10,73,20,97,14,125,8])
function contour(u){
 const coast=shore(u)+.74*noise(.198*u,5)+.26*noise(.412*u,7)+.128*sin(u*1.75)
 const bench=.24*shore(u-5)+.24*shore(u+5)+.52*shore(u)
 return {coast,bench,h1:fore(u),h2:middle(u),h3:third(u)}
}
// At a watershed the face towards the valley is long; the sheltered back
// falls quickly enough for the more distant saddle to appear above it.
function fold(delta,front,back){
 const t=sat(1-(delta>0?delta/back:-delta/front))
 return t*(1.12-.12*t)+t*(t-.73)*(1-t)*.74
}
function altitude(u,d,info){
 const t=d-info.coast
 if(t<0)return sea+t*.42
 const broad=noise(.098*u,.094*d),crag=noise(.236*u+.079*d,.194*d)
 const little=noise(.55*u-.14*d,.577*d),grit=noise(u*1.217,d*1.052)
 const ridge=1-abs(noise(.12*u+.058*d,.214*d))
 const warp=broad*1.2+crag*.47+little*.216
 const a=3.7+.43*info.h1+1.28*sin(.17*u+.28)+.89*sin(.31*u-1.4)+warp*.57
 const b=14.6+4.4*sin(.126*u+1.72)-1.4*cos(.104*u)+warp*1.35
 const c=30.7+5.6*sin(.167*u)+3.3*cos(.089*u)+warp*1.69
 // The inlets meander around the foot of the ridge. The crest itself is
 // broader, so a sharp turn in the shoreline cannot grow into a vertical fin.
 const l=t+(info.coast-info.bench)*smooth(0,8,t)
 const near=fold(l-a,a+1.37,3.43+.98*sin(.161*u))*info.h1*.744
 const mid=fold(l-b,11.7,6.33)*info.h2*.655
 const far=fold(l-c,18.7,9.1)*info.h3*.77
 const crest=max(near,max(mid,far))+.166*(near+mid+far-max(near,max(mid,far)))
 const rug=.77*broad+.45*crag+.281*little+.091*grit+.72*ridge
 const foothill=.98+1.38*smooth(3.4,14.,t)+.54*noise(.122*u,.092*d)
 const toe=1-pow(1-sat(t/5.41),1.29)
 const mass=max(.36,crest+foothill+rug*(.31+.042*crest))*toe
 return sea+(mass<12?mass:12+3.47*Math.tanh((mass-12)/3.47))
}
function* hills(){
 const p=[],uv=[],co=[],faces=[]
 const at=(u,d,y,t,kind,seed,light)=>{
  p.push(C*u-S*d,y,-S*u-C*d)
  uv.push(t,kind);co.push(seed,light,u)
 }
 const triangle=(a,b,c)=>faces.push(a,b,c)
 const quads=(i,j,k,l)=>faces.push(i,j,k,k,j,l)
 // More cross sections close to the tea garden. The distant folds become
 // broader; they stay part of the same mesh with no LOD cracks.
 const xs=[],ts=[-3.7,-2.3,-1.26,-.63,-.21,0]
 for(let x=-67;x<=93;x+=(.48+.56*smooth(25,67,abs(x-12))))xs.push(x)
 for(let t=.36;t<65;t+=.50+1.96*smooth(3,49,t))ts.push(t)
 const n=xs.length
 for(let j=0;j<ts.length;j++)for(let i=0;i<n;i++){
  if(!i&&j%6===0)yield
  const u=xs[i]+(hash(i,j+235)-.5)*.188,info=contour(u)
  const t=ts[j]+(j<=5?0:(hash(i+47,j+73)-.5)*.205)
  const d=info.coast+t,h=altitude(u,d,info),k=p.length/3
  // Wet shoreline and its reflection are one continuous, narrow apron.
  at(u,d,t<=0?sea+.012:h,t,0,noise(.149*u,.222*d),noise(.61*u,.368*d))
  if(j&&i){
   const a=k-n-1,b=k-n,c=k-1
   if(hash(i-12,j)>.5)quads(a,b,c,k)
   else {triangle(a,b,k);triangle(a,k,c)}
  }
 }
 // Low forest has grouped broad crowns interspersed with slim conifers.
 // Samples lie directly inside surveyed triangles, including on steep banks.
 const count=faces.length
 for(let k=0;k<count;k+=3){
  if(k%4608===0)yield
  const a=faces[k],b=faces[k+1],c=faces[k+2]
  const t=(uv[2*a]+uv[2*b]+uv[2*c])/3
  if(t<.025||t>25)continue
  const u=(co[3*a+2]+co[3*b+2]+co[3*c+2])/3
  const patch=noise(u*.223+t*.086,t*.246)
  const coast=t<.78
  const density=coast ? .155+.178*patch : (.229+.242*patch)*(1-.78*smooth(5,22,t))
  if(hash(k,19)>density)continue
  const x=(p[3*a]+p[3*b]+p[3*c])/3,y=(p[3*a+1]+p[3*b+1]+p[3*c+1])/3,z=(p[3*a+2]+p[3*b+2]+p[3*c+2])/3
  const diff=max(p[3*a+1],p[3*b+1],p[3*c+1])-min(p[3*a+1],p[3*b+1],p[3*c+1])
  if(diff>1.07)continue
  const d=-S*x-C*z,rnd=hash(k,31),fir=hash(k,67)>.762
  const stone=coast||y<-.43||(patch<-.12&&rnd>.851)
  const r=(.29+.482*hash(k,71))*(stone ? .812 : fir ? .842 : 1)
  const h=min(15.36-y,r*(stone ? .714 : fir ? 4.14 : 1.7)*(.836+.51*rnd)*(.72+.28*smooth(0,2.,t)))
  const seed=noise(.15*u,.156*d)+rnd*.88-.45,base=p.length/3,ang=hash(k,69)*6.28
  const kind=stone?2:fir?3:1,sides=5
  if(h<.11)continue
  if(fir&&!stone&&t<15.5){
   // Two overlapping, slightly swept tiers make the pines legible against
   // round laurel crowns without requiring alpha cards or a foliage pass.
   const shift=.076*h
   const ring=(offset,yi,ri,ao)=>{
    for(let j=0;j<5;j++){
     const phi=ang+2*PI*j/5+offset,R=ri*r*(.86+.32*hash(k,j))
     const level=yi+.086*hash(k,j+27)
     at(u+shift*level+cos(phi)*R,d+sin(phi)*R,y+h*level,t,kind,seed,ao+.14*hash(k,j+21))
    }
   }
   at(u,d,y-.26,t,kind,seed,-1)
   ring(.06,.14,1.14,-.64);ring(.17,.49,.554,.195)
   ring(.19,.475,.823,-.328)
   at(u+shift,d+.1*r*cos(ang),y+h,t,kind,seed,.95)
   for(let j=0;j<5;j++){
    const m=base+1+j,n=base+1+(j+1)%5
    triangle(base,n,m);quads(m,n,m+5,n+5);quads(m+5,n+5,m+10,n+10);triangle(base+16,m+10,n+10)
   }
   for(const v of [a,b,c])co[3*v+1]=max(-1.91,co[3*v+1]-1.26)
   continue
  }
  at(u,d,y-.48,t,kind,seed,-1)
  for(let j=0;j<sides;j++){
   const phi=ang+2*PI*j/sides,rad=r*(.83+.33*hash(k,j))
   at(u+cos(phi)*rad*(stone?1.22:1),d+sin(phi)*rad,y+h*((stone ? .14 : .402)+hash(k,j+12)*.25),t,kind,seed,-.43+hash(k,j+21)*.38)
  }
  at(u+.21*r*sin(ang),d+.2*r*cos(ang),y+h,t,kind,seed,.96)
  for(let j=0;j<sides;j++){
   const m=base+1+j,n=base+1+(j+1)%sides
   triangle(base,n,m);triangle(base+sides+1,m,n)
  }
  if(!stone&&t<10.4&&hash(k,231)>.397){
   const v0=p.length/3,a0=ang+1.4
   const su=u+.668*r*cos(a0),sd=d+.64*r*sin(a0)
   at(u,d,y-.16,t,kind,seed,-1)
   for(let j=0;j<5;j++){
    const a1=a0+2*PI*j/5,rad=r*(.58+.16*hash(k,j+39))
    at(su+cos(a1)*rad,sd+sin(a1)*rad,y+h*(.244+.179*hash(k,j+41)),t,kind,seed+.126,-.395)
   }
   at(su,sd,y+h*(.74+.118*rnd),t,kind,seed+.213,.838)
   for(let j=0;j<5;j++){
    const m=v0+1+j,n=v0+1+(j+1)%5
    triangle(v0,n,m);triangle(v0+6,m,n)
   }
  }
  for(const v of [a,b,c])co[3*v+1]=max(-1.86,co[3*v+1]-.87)
 }
 yield
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(p,3))
 g.setAttribute('ljSurface',new T.Float32BufferAttribute(uv,2))
 g.setAttribute('color',new T.Float32BufferAttribute(co,3))
 g.setIndex(faces);g.computeVertexNormals();g.computeBoundingBox();g.computeBoundingSphere()
 g.name='重峦 · 岩层与林带'
 return g
}
const vertexShader=`
 attribute vec2 ljSurface;
 varying vec2 shore;
 varying vec3 leaf,loc,nor;
 void main(){
  leaf=color;
  loc=position;
  nor=normal;
  shore=ljSurface;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
 }`
const fragmentShader=`
 varying vec2 shore;
 varying vec3 leaf,loc,nor;
 uniform vec4 ycSky,ycRain;
 uniform vec3 ridgeSun,ridgeFog;
 uniform float ycSun;
 uniform float reveal;
 float seed(vec2 p){
  vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
  q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);
 }
 float haze(vec2 p){
  vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(seed(i),seed(i+vec2(1.,0.)),f.x),mix(seed(i+vec2(0.,1.)),seed(i+1.),f.x),f.y);
 }
 void main(){
  float t=shore.x,wood=shore.y;
  float h=loc.y+.837,u=leaf.z,rain=ycRain.x,tm=ycRain.z;
  float night=ycSky.x,warm=ycSky.z,early=ycSky.w;
  float alpha=reveal*(1.-smoothstep(46.,77.,abs(u-13.)))*(1.-smoothstep(33.,61.,t));
  if(alpha<.002)discard;
  // One projected field bridges the shore and its reflection. Wind moves
  // a few low ribbons across the coves, never an opaque ring of mist.
  vec2 q=vec2(.809017*loc.x-.587785*loc.z,.587785*loc.x+.809017*loc.z);
  float level=.829038*h-.559193*q.y;
  float vapour=0.;
  vec3 vapourTint=mix(mix(vec3(.786,.903,.917),vec3(.213,.347,.432),night),ridgeFog,.23+.35*warm);
  if(t<8.&&h<4.3){
   vec2 wind=vec2(.072*u-.009*tm,.454*level+.047*u);
   float plume=.68*haze(wind)+.32*haze(wind*2.24+vec2(-.022*tm,0.));
   float basin=.228+.772*smoothstep(.247,.764,haze(vec2(.112*u-.006*tm,.055*q.y)));
   float belt=smoothstep(-3.62,-.52,t)*(1.-smoothstep(.14,2.94,.719*h+.218*t));
   vapour=belt*basin*(.082+(.419+.094*rain+.088*early)*smoothstep(.29,.733,plume));
  }
  if(t<0.){
   float wave=.113*sin(8.*u-6.2*t+tm*.49)+.075*sin(2.4*u+t*17.+.813*tm);
   float rippled=t+.21*wave+.21*(haze(loc.xz*vec2(9.,7.)+.13*tm)-.5);
   float glow=.171+.216*haze(loc.xz*.66);
   vec3 shade=mix(vec3(.087,.295,.306),vec3(.069,.141,.221),night);
   vec3 glint=mix(vec3(.65,.794,.65),vec3(.296,.471,.499),night);
   float lip=1.-smoothstep(.019,.141,abs(rippled+.136));
   float dark=smoothstep(-3.68,-.1,rippled)*(glow+.23*lip)*(1.-vapour);
   float cover=dark+vapour;
   vec3 bank=mix(shade,glint,.48*lip);
   gl_FragColor=vec4((bank*dark+vapourTint*vapour)/max(.001,cover),alpha*cover);
   return;
  }
  vec3 n=normalize(nor),sun=normalize(ridgeSun);
  float distant=.27*smoothstep(2.1,8.53,t)+.43*smoothstep(6.3,17.,t)+.30*smoothstep(12.,37.,t);
  float incident=dot(n,sun);
  float light=mix(.22+.31*max(0.,n.y),smoothstep(-.18,.96,incident),ycSun);
  float v=haze(.292*loc.xz+.092*h);
  float moss=haze(1.672*loc.xz+vec2(h*.432,h*.154));
  float twig=haze(4.62*loc.xz+h*.772);
  float field=clamp(.441+.31*leaf.x+.12*leaf.y+.262*(moss-.5)+.201*(v-.5),0.,1.);
  vec3 pine=mix(vec3(.107,.294,.242),vec3(.328,.501,.323),field);
  vec3 shoot=mix(vec3(.271,.502,.348),vec3(.595,.682,.358),field);
  vec3 col=mix(pine,shoot,light*.795);
  col+=(moss-.5)*.043+(twig-.5)*.052;
  if(wood>2.5){
   col=mix(vec3(.076,.204,.193),vec3(.346,.551,.349),.47*light+.27*field+.16*(1.+leaf.y));
   col+=.064*leaf.y+.035*(twig-.5);
  }else if(wood>1.5){
   col=mix(vec3(.236,.301,.271),vec3(.619,.584,.461),light*.8+.141*field);
   col+=.1*leaf.y+.097*(twig-.5);
  }else if(wood>.5){
   float sprays=haze(q*7.1+vec2(h*.73,h*2.3));
   col+=.078*leaf.y-.021+.064*(sprays-.5);
   col=mix(col,vec3(.68,.732,.389),.34*smoothstep(.24,1.1,leaf.x));
   col=mix(col,vec3(.061,.277,.256),.45*(1.-smoothstep(-1.,-.45,leaf.x)));
  }else{
   float tilted=h+q.x*.192-.236*q.y+.81*(v-.5)+.23*(moss-.5);
   float crack=abs(fract(tilted*.79+moss*.145+v*.37)-.5)*2.;
   float layer=.62*haze(vec2(q.x*.44,tilted*4.8))+.38*twig;
   float vein=smoothstep(.771,.978,crack);
   float exposure=(1.-n.y)+.144*leaf.y+.18*(v-.5)+.29*(moss-.5);
   float rock=max(smoothstep(.476,.816,exposure),1.-smoothstep(.022,.272,h));
   vec3 stone=mix(vec3(.205,.302,.283),vec3(.67,.658,.513),light*.82+layer*.18);
   stone+=(layer-.5)*.092-.045*vein;
   col=mix(col,vec3(.573,.642,.39),(.28+.19*field)*(1.-distant));
   col=mix(col,stone,rock*.88);
   col*=1.-.192*(1.-smoothstep(-1.84,-.21,leaf.y));
   col*=.78+.22*smoothstep(.01,1.05,h);
  }
  // The long gullies collect colder light. Thin veils settle at different
  // heights and broaden in rain. The key light rotates with the local clock.
  float speckle=haze(11.69*loc.xz+vec2(2.373*h,4.68*h))-.5;
  col+=.053*speckle*(1.-distant);
  float chill=.86+.14*smoothstep(.0,2.4,h);
  col*=chill;
  float luma=dot(col,vec3(.213,.715,.072));
  vec3 azurite=vec3(luma*.756,luma*.992,luma*.987)+vec3(.011,.044,.081);
  col=mix(col,azurite,.435+.267*distant);
  col=mix(col,col*vec3(1.173,.865,.604)+vec3(.048,.009,.001),warm*(.49+.44*light));
  col=mix(col,col*vec3(1.084,.97,.895),early);
  col=mix(col,vec3(.084,.163,.217)+col*vec3(.092,.139,.15),night);
  col=mix(col,col*.74+vec3(.059,.1,.125)*(1.-night*.66),rain*.91);
  vec2 arc=vec2(u*.062-tm*.006,h*.186-.019*t);
  float air=haze(arc)+.35*haze(arc*2.43-vec2(tm*.014,0.));
  float gully=(1.-smoothstep(.89,5.6,h))*.17*smoothstep(3.2,7.3,t);
  float cloud=smoothstep(.68,1.17,air)*(.129+.189*rain+.145*early);
  float inlet=smoothstep(54.,67.,-q.y)*(.07+.138*(1.-smoothstep(0.,5.8,h)));
  float veil=.241+inlet+.604*distant+.088*rain+gully+cloud+.037*(1.-smoothstep(0.,2.4,h));
  vec3 jade=mix(vec3(.598,.788,.833),vec3(.192,.313,.403),night);
  vec3 fog=mix(jade,ridgeFog,.245+.27*distant+.29*warm);
  gl_FragColor=vec4(mix(mix(col,fog,clamp(veil,.03,.958)),vapourTint,vapour),alpha);
 }`
let view,root
const L=cos(34*PI/180),H=sin(34*PI/180),rows=[]
// Fixed orthographic view: sort the single index buffer into horizontal
// strips once. Clip whole strips at the camera edge using conservative bounds
// of every projected triangle, including trees and the transparent shore.
function strips(g){
 const p=g.attributes.position.array,ix=g.index.array
 const u=new Float32Array(p.length/3),y=new Float32Array(u.length)
 for(let i=0;i<u.length;i++){
  u[i]=C*p[i*3]-S*p[i*3+2]
  y[i]=L*p[i*3+1]-H*(S*p[i*3]+C*p[i*3+2])
 }
 const key=new Uint8Array(ix.length/3)
 for(let i=0;i<ix.length;i+=3){
  const a=ix[i],b=ix[i+1],c=ix[i+2],k=key[i/3]=floor(min(y[a],y[b],y[c]))
  const r=rows[k]??={l:Infinity,r:-Infinity,upper:-Infinity,n:0}
  r.l=min(r.l,u[a],u[b],u[c]);r.r=max(r.r,u[a],u[b],u[c])
  r.upper=max(r.upper,y[a],y[b],y[c]);r.n+=3
 }
 let start=0
 for(const r of rows)if(r){r.start=r.end=start;start+=r.n}
 const sorted=new ix.constructor(ix.length)
 for(let i=0;i<ix.length;i+=3){
  const b=rows[key[i/3]]
  sorted[b.end++]=ix[i];sorted[b.end++]=ix[i+1];sorted[b.end++]=ix[i+2]
 }
 ix.set(sorted)
}
function frame(){
 const camera=view.camera,p=view.focus
 if(!camera||!p||!camera.isOrthographicCamera)return true
 const x=C*p.x-S*p.z,y=L*p.y-H*(S*p.x+C*p.z)
 const l=x+camera.left-.25,r=x+camera.right+.25,top=y+camera.top+.25,bottom=y+camera.bottom-.25
 let begin=-1,end=0
 for(let i=0;i<rows.length&&i<=top;i++){
  const b=rows[i]
  if(!b||l>b.r||r<b.l||bottom>b.upper)continue
  if(begin<0)begin=b.start
  end=b.end
 }
 if(begin<0)return false
 root.geometry.setDrawRange(begin,end-begin)
 return true
}
function init(v){for(const _ of assemble(v)){}return root}
function* assemble(v){
 if(root||!v?.town)return root
 view=v
 const env=B.Climate?.uniforms
 const uniforms={
  ycSky:env?.ycSky||{value:new T.Vector4()},ycRain:env?.ycRain||{value:new T.Vector4()},
  ycSun:env?.ycSun||{value:1},ridgeSun:{value:B.Climate?.sunOffset||new T.Vector3(-34,51,27)},
  ridgeFog:{value:new T.Color()},reveal:{value:1}}
 const m=new T.ShaderMaterial({uniforms,vertexShader,fragmentShader,vertexColors:true,
  transparent:true,depthWrite:true,side:T.FrontSide,toneMapped:false})
 const g=yield* hills()
 yield
 root=new T.Mesh(g,m);strips(g);root.name='杭州 · 湖山烟岚'
 root.renderOrder=-3;view.town.add(root);update(0)
 return root
}
function update(){
 if(!root)return
 const u=root.material.uniforms,width=max(view.w,view.h*.735)
 const amount=1-smooth(145,221,width)
 root.visible=!B.state?.opening&&amount>.002&&frame()
 if(!root.visible)return
 u.ridgeFog.value.set(view.scene?.fog?.color??0xe0e9da).convertLinearToSRGB()
 u.reveal.value=amount
}
B.Peaks={init,assemble,update,get root(){return root}}
})()
