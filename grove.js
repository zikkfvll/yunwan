/* 龙井山林 · 马尾松 / 枫香 / 杉 / 山樱
   Each site is [x,z,height,species,seed]. The ridge and the trail share
   Longjing.height(). All wind limits include the wet canopy's deflection. */
;(function forestScene(){
'use strict'
const B=window.Bay,T=window.THREE
if(!B||!T||B.Grove)return
const {sin,cos,PI,hypot,min,max,abs,floor}=Math
const TAU=2*PI,PHI=2.39996322973,wiggle=.12
const lerp=(a,b,t)=>a+(b-a)*t,at=(a,b,t)=>[lerp(a[0],b[0],t),lerp(a[1],b[1],t),lerp(a[2],b[2],t)]
const extend=(p,a,r,y)=>[p[0]+cos(a)*r,p[1]+y,p[2]+sin(a)*r]
const jitter=(seed)=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
const el=(list,r)=>list[floor(list.length*r())]
const ink=new Map()
function pick(hue){
 if(!ink.has(hue))ink.set(hue,new T.Color(hue).toArray())
 return ink.get(hue)
}
const species={
 pine:{reach:.318,low:.31,twig:.45,wood:0x734b36,
   leaf:[0x34684e,0x3d794c,0x4b844b,0x406e49,0x558547],edge:[0x7bab56,0x6ca15b,0x9cb857,0x70a978]},
 gum:{reach:.341,low:.27,twig:.46,wood:0x735643,
   leaf:[0x709d48,0x8ea749,0x659f56,0x84a658,0x548d49],edge:[0xc6d274,0xa4c769,0xd1d881,0xa0bd53]},
 fir:{reach:.209,low:.19,twig:.34,wood:0x694834,
   leaf:[0x346452,0x386856,0x3d7157,0x437354,0x34684b],edge:[0x5f9571,0x69a467,0x87ab76,0x74a464]},
 cherry:{reach:.354,low:.24,twig:.418,wood:0x60433c,
   leaf:[0xe5aeac,0xe2b3b4,0xe8b0b7,0xd49798],edge:[0xf6dcd0,0xffebe0,0xffd5cb,0xffded7]}
}
// Wind-pruned pines on exposed rock have a broken, lateral leader.
 // The height supplied by the planting plan also bounds the crown spread.
 // Offsets are fractions of that height, in the wind-facing frame.
// Raise the lower whorls of the wind-pruned ridge pines over the bank.
const windMast=[[0,0,0],[-.018,.112,.013],[.005,.209,-.015],[.099,.293,-.015],[.064,.412,-.012],[.166,.493,-.033],[.145,.576,-.037]]
const windPads=[
 [.208,-.186,.254,.045,.078],[.273,.191,.323,.071,.086],[.331,-.069,.361,-.066,.108],
 [.379,.09,.478,.157,.084],[.408,-.128,.49,.116,.096],[.438,.204,.494,-.082,.068],
 [.467,.016,.538,-.143,.083],[.50,.198,.592,.052,.072],[.516,.014,.603,.031,.104],
 [.576,.145,.576,-.037,.104]
]
const envelope=(height,kind)=>(species[kind]||species.pine).reach*height+wiggle
const air={value:new T.Vector4(0,0,0,0)},breeze={}
let root,view,paint,depth,clock=0,near,far,sites,showClose
function bend(shader){
 shader.uniforms.wgBreeze=air
 shader.vertexShader='attribute float wgFlex;uniform vec4 wgBreeze;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   float sway=wgBreeze.x*1.48-dot(position.xz,vec2(.331,.48));
   float drift=.061+.012*sin(sway)+.005*sin(sway*2.72+position.y*.34);
   transformed.xz+=wgFlex*drift*wgBreeze.yz;
   transformed.y-=wgFlex*(.049*wgBreeze.w+.008*abs(sin(sway)));
 `)
}
function pigment(){
 const m=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
 m.shadowSide=T.DoubleSide
 m.customProgramCacheKey=()=>'longjing-grove-light-1'
 m.onBeforeCompile=s=>{
  bend(s)
  s.vertexShader='varying float grBud;varying vec3 grSite;\n'+s.vertexShader.replace('#include <project_vertex>',`
    grBud=wgFlex;grSite=position;
    #include <project_vertex>`)
  const weather=B.Climate?.uniforms
  if(weather){
   s.uniforms.grSky=weather.ycSky
   s.uniforms.grRain=weather.ycRain
  }else{
   s.uniforms.grSky=s.uniforms.grRain={value:new T.Vector4()}
  }
  s.fragmentShader=`
   varying float grBud;varying vec3 grSite;uniform vec4 grSky,grRain;
   float grHash(vec2 p) {
    vec3 q=fract(p.xyx*vec3(.1231,.1030,.1387));
    q+=dot(q,q.yzx+33.33);
    return fract((q.x+q.y)*q.z);
   }
   vec2 grDapple(vec2 p) {
    // Broken spring tips, distributed along the grain of each crown.
    vec2 cell=floor(p),d=fract(p)-.5;
    float h=grHash(cell);
    d.y+=(h-.5)*d.x*1.68;
    float w=dot(d,d*vec2(2.7,3.59));
    return vec2(h,1.-smoothstep(.139,.345,w));
   }
  `+s.fragmentShader.replace('#include <opaque_fragment>',`
   // Soft edge transmission on spring shoots and a cool, rain-sensitive
   // veil only towards the back ridge. Preserve the shared scene fog.
   float wd=grRain.y,needles=smoothstep(.12,.81,grBud);
   float fringe=1.-abs(normal.z);
   float backSlope=1.-smoothstep(-34.,1.,grSite.z+.239*grSite.x);
   float haze=(.031+.143*wd+.089*grSky.w)*backSlope;
   vec2 uv=vec2(dot(grSite.xz,vec2(.809017,-.587785)),grSite.y*.82-dot(grSite.xz,vec2(.336,.459)));
   float detail=1.-smoothstep(.055,.129,fwidth(uv.x));
   vec2 moss=grDapple(7.94*uv+vec2(.27*grSite.y,-.69*grSite.x));
   vec2 tips=grDapple(11.4*uv+vec2(.89*grSite.y,-.48*grSite.x));
   float leaf=detail*(moss.y*(moss.x-.447)+tips.y*(tips.x-.391)*.779);
   vec3 flecks=vec3(.574,.611,.374)*leaf;
   float grain=grHash(floor(vec2(19.*uv.x+.72*uv.y,2.46*uv.y)));
   outgoingLight*=1.+detail*(1.-needles)*.291*(grain-.538);
   outgoingLight*=1.+needles*flecks;
   float glancing=1.-grSky.x;
   #ifdef BAY_LOCAL_SKY
    glancing=ycIncident;
   #endif
   outgoingLight+=vec3(.057,.063,.025)*detail*needles*glancing*tips.y*smoothstep(.598,.997,tips.x);
   outgoingLight*=mix(vec3(1.),vec3(.773,.862,.886),wd);
   outgoingLight+=diffuseColor.rgb*needles*fringe*(.097+.087*grSky.z)*glancing;
   vec3 mist=mix(vec3(.482,.617,.638),vec3(.029,.043,.072),grSky.x);
   outgoingLight=mix(outgoingLight,mist,haze);
   #include <opaque_fragment>`)
 }
 B.Climate?.accent?.(m,'foliage','needles')
 return m
}
// The silhouettes and the mast curve use a separate PRNG from the twig
// detail. They remain in place on both sides of a change in viewing range.
class Wood{
 constructor(rich){this.rich=rich;this.xyz=[];this.rgb=[];this.flex=[];this.ix=[];this.plots=[]}
 point(p,ink,gain,w=0){
  const k=this.flex.length,r=hypot(p[0],p[2]),f=r/this.width
  const s=f>.86?(1-.14/(1+(f-.86)*7.142857))/f:1
  const x=this.x+p[0]*s,z=this.z+p[2]*s,y=min(p[1],this.h)
  this.xyz.push(x,this.y+y,z)
  this.rgb.push(min(255,Math.round(255*ink[0]*gain)),min(255,Math.round(255*ink[1]*gain)),min(255,Math.round(255*ink[2]*gain)))
  this.flex.push(Math.round(255*w))
  return k
 }
 // Bent shoots use rings normal to the local tangent at each end.
 limb(path,radii,col,n){
  let from
  for(let i=0;i<path.length;i++){
   const p=path[i],a=path[max(i-1,0)],b=path[min(path.length-1,i+1)]
   const x=b[0]-a[0],y=b[1]-a[1],z=b[2]-a[2],h=hypot(x,y,z)||1
   const tx=x/h,ty=y/h,tz=z/h
   const d=hypot(tx,ty)||1,ux=ty/d,uy=-tx/d,vx=uy*tz,vy=-ux*tz,vz=ux*ty-uy*tx
   const start=this.flex.length
   for(let j=0;j<n;j++){
    const t=TAU*j/n,C=cos(t)*radii[i],S=sin(t)*radii[i]
    this.point([p[0]+C*ux+S*vx,p[1]+C*uy+S*vy,p[2]+S*vz],col,.813+.218*cos(t*2+.8)+.11*sin(t))
   }
   if(i)for(let j=0;j<n;j++){
    const f=(j+1)%n;this.ix.push(from+j,start+j,start+f,from+j,start+f,from+f)
   }
   from=start
  }
  return from
 }
 trunk(mast,col,base,r){
  const n=this.rich?7:4,phase=r()*TAU
  let start=0
  for(let i=0;i<mast.length;i++){
   const p=mast[i],k=this.flex.length,t=i/(mast.length-1)
   const radius=base*(i===0?1.32:1.061-.914*t)
   for(let j=0;j<n;j++){
    const a=phase+j*TAU/n,q=extend(p,a,radius*(1+.106*sin(3*a)),0)
    if(i===0)q[1]=this.ground(q)-.131
    this.point(q,col,(.66+.45*t)*(.87+.24*sin(5*a)+.165*cos(2*a)))
   }
   if(i)for(let j=0;j<n;j++){
    let l=(j+1)%n
    this.ix.push(start+j,k+j,k+l,start+j,k+l,start+l)
   }
   start=k
  }
  if(!this.rich)return start
  for(let j=0;j<5;j++){
   const a=phase+j*TAU/5,lead=extend(mast[0],a,base*(2.118+.87*r()),0)
   lead[1]=this.ground(lead)-.139
   const u=extend(mast[0],a-.44,1.269*base,0),v=extend(mast[0],a+.44,1.269*base,0)
   u[1]=this.ground(u)-.139;v[1]=this.ground(v)-.139
   const k=this.point(lead,col,.69)
   this.point(u,col,.47);this.point(v,col,.67);this.point(extend(mast[1],a,.754*base,-.012*this.h),col,.93)
   this.ix.push(k,k+3,k+1,k,k+2,k+3,k+1,k+3,k+2)
  }
  return start
 }
 ground(p){return B.Longjing.height(this.x+p[0],this.z+p[2])-this.y}
 // A lopsided fan. Its shoulder lifts at the outside and breaks up into
 // smaller overlapping sprays, with a low, darker underside.
 fan(p,axis,w,d,h,tilt,col,light,flex,r,n,rim,anchor){
  const ca=cos(axis),sa=sin(axis),origin=r()*.81
  const v=(x,y,z,c,t=flex)=>this.point([p[0]+x*ca-z*sa,p[1]+y+tilt*x,p[2]+x*sa+z*ca],col,c*light,t)
  const lo=v(-.096*w,-h*.695,0,.29,flex*.67),hi=v(w*(r()-.26)*.37,h,d*(r()-.47)*.63,1.308,flex*.967)
  // Anchor to the exact, wind-deformed vertex at the tip of the parent
  // shoot. The folded blade is internal to the crown in calm weather.
  const f=this.flex.length,L=rim?2:1
  for(let j=0;j<n;j++){
   const a=origin+TAU*(j+.272*(r()-.5))/n,k=.865+.329*r()+.094*sin(3*a)
   const x=w*cos(a)*k,z=d*sin(a)*k
   const y=h*(-.29+.451*r()+.139*cos(3*a))
   v(x,y,z,.594+.357*r())
   if(rim)v(x*(.51+.169*r()),h*(.468+.374*r()),z*(.49+.194*r()),.944+.31*r())
   const t=f+j*L,u=f+(j+1)%n*L
   this.ix.push(lo,t,u,hi,u+L-1,t+L-1)
   if(rim)this.ix.push(t,t+1,u+1,t,u+1,u)
  }
  this.ix.push(anchor,lo,hi)
  return f
 }
 tuft(anchor,a,size,tint,gain,seed,conifer){
  const p=[this.xyz[anchor*3]-this.x,this.xyz[anchor*3+1]-this.y,this.xyz[anchor*3+2]-this.z]
  const r=jitter(seed),n=conifer?7:4
  for(let i=0;i<n;i++){
   const b=a+(i/(n-1)-.5)*1.78+.19*r(),w=(.683+.641*r())*size
   const q=extend(p,b,w,w*(conifer?.639*r()-.389:.616*r()+.147))
   const off=extend(at(p,q,.584),b+PI*.5,w*(conifer?.076:.263),w*.107)
   const k=this.point(q,tint,1.25*gain,.97);this.point(off,tint,gain,.89)
   this.ix.push(anchor,k+1,k)
   if(!conifer){
    const back=extend(at(p,q,.47),b-PI*.5,w*.219,w*.076)
    this.point(back,tint,gain*.93,.887)
    this.ix.push(anchor,k,k+2)
   }
  }
 }
 put([x,z,h,kind,seed]){
  const type=species[kind]||species.pine
  const pine=kind==='pine',fir=kind==='fir',pink=kind==='cherry',broad=!pine&&!fir
  // Mix neighbouring plot numbers before drawing a crown colour.
  const key=Math.imul(seed^0x2a34d523,0x85ebca6b)
  const r=jitter(key^(key>>>13)),a=jitter((seed+9143919)>>>0)
  const col=pick(el(type.leaf,r)),ed=pick(el(type.edge,r)),wood=pick(type.wood)
  const start=this.flex.length,zero=this.ix.length
  this.x=x;this.z=z;this.y=B.Longjing.height(x,z);this.h=h;this.width=h*type.reach
  const lean=r()*TAU,reach=(.036+r()*.093)*(fir?.216:pine?1:.637),phase=r()*TAU
  const sculpted=pine&&seed<0,az=seed%2===0?-.629:2.513
  const crownLift=sculpted?.126:0
  const windward=([u,y,v])=>[h*(u*cos(az)-v*sin(az)),h*(y+crownLift*min(1,y/.208)),h*(u*sin(az)+v*cos(az))]
  const mast=[],thick=h*(fir?.018:pine?.025:.022)*(.9+.2*r()),peak=fir?.958:pine?.946:.898
  for(const y of [0,.103,type.low,type.twig,.641,.809,peak]){
   const p=extend([0,0,0],lean+sin(9.67*y+phase)*(pine?1.293:.721),h*(reach*y+(pine?.027:.0084)*sin(8.9*y)),y*h)
   mast.push(sculpted?windward(windMast[mast.length]):p)
  }
  const tip=this.trunk(mast,wood,thick,a)
  if(this.rich&&pine){
   // One weathered stub and its fork remain below the surviving foliage.
   const q=extend(mast[2],phase+.628,.087*h,.057*h)
   this.limb([mast[2],q,extend(q,phase+.872,.063*h,-.019*h)],[.547*thick,.346*thick,.11*thick],wood,4)
   this.limb([q,extend(q,phase+.387,.052*h,.033*h)],[.283*thick,.098*thick],wood,3)
  }
  const ax=y=>{
   for(let j=1;j<mast.length;j++)if(mast[j][1]>=y*h)return at(mast[j-1],mast[j],(y*h-mast[j-1][1])/(mast[j][1]-mast[j-1][1]))
   return mast.at(-1)
  }
  // Raise the bottom whorls over the uphill bank. Their attachments
  // are moved along the mast, so each branch still grows from the wood.
  let lift=0
  if(fir){
   for(let j=0;j<10;j++){
    const r=this.width+.12,u=j*TAU/10
    lift=max(lift,(B.Longjing.height(x+r*cos(u),z+r*sin(u))-this.y)/h)
   }
   lift=min(.164,.026+.684*lift)
  }
  const count=fir?14:broad?10:9
  const bend=(r()-.5)*.46
  for(let i=0;i<=count;i++){
   const top=i===count,t=(i+r()*.473)/count
   const angle=phase+i*PHI+.531*(r()-.5),reach=top?0:(fir?.125*(1-.667*t):pine?.223*(1-.384*t):.176*(1-.22*t))*(.71+.42*r())
   const base=top?peak:lerp(type.low+(pine?.076:lift),pine?.84:fir?.913:.745,t)
   const begin=ax(sculpted?windPads[i][0]+crownLift:base)
   const gain=(.723+.431*t)*(.816+.253*r()),edge=top?0:reach*h
   const rise=top?0:(fir?.037+.047*r():pine?.067+.058*r():.113+.085*r())*h
   let middle=extend(begin,angle+bend+.258*sin(i*1.77),edge*(.391+.231*r()),rise*(pine?.049:fir?.027:.786))
   let end=extend(begin,angle,edge,rise)
   if(sculpted){
    end=windward(windPads[i].slice(1,4))
    middle=extend(at(begin,end,.639),angle,.035*h,-.036*h)
   }
   const radial=top?(fir?.041:pine?.123:.136):fir?(.105-.049*t):pine?.079+.027*r():.097+.042*r()
   const w=h*(sculpted?windPads[i][4]:radial),d=w*(pine?1.248+.323*r():fir?.844+.182*r():.843+.29*r())
   const ht=sculpted?h*(top?.082:.044):top?h*(1-peak):max(.033*h,min(w*(fir?.44:pine?.246+.138*r():.65+.413*r()),h*.977-end[1]))
   const axis=sculpted?az+1.211+.716*r():angle+.458*(r()-.5),tilt=top?0:fir?-.596+.294*r():pine?-.078+.21*r():-.02+.482*r()
   const shapeSeed=(118781+r()*42856169)|0,spread=jitter(shapeSeed)
   const shade=pink&&i%5===2?pick(0x92a557):col
   let anchor=tip
   if(!top){
    const unit=.819*thick*(1-.637*t)
    if(this.rich)anchor=this.limb([begin,middle,end],[unit,unit*.675,unit*.254],wood,4)
    else anchor=this.limb([begin,end],[unit,unit*.32],wood,3)
   }
   const radius=this.rich?1:1.164
   const sides=this.rich?(fir?6:9):fir?5:7
   const centre=this.fan(end,axis,radius*w,radius*d,ht,tilt,shade,gain,.56,spread,sides,this.rich,anchor)
   if(!this.rich||seed>0&&(seed%3!==0&&i%3!==0||seed%3===0&&i%4===2))continue
   const lobes=fir?2:3
   for(let j=0;j<lobes;j++){
    const index=Math.floor(sides*(j+.379*a())/lobes)
    const base=centre+2*index,b=axis+TAU*index/sides,ratio=.297+.332*a()
    const hatch=[this.xyz[3*base]-this.x,this.xyz[3*base+1]-this.y,this.xyz[3*base+2]-this.z]
    const q=at(end,hatch,.83+.126*a())
    q[1]+=(.19+.237*a())*ht
    const tint=(j+i)%4===2?ed:shade
    const lead=this.fan(q,b,w*ratio,d*ratio,ht*(.373+.345*a()),tilt*.467,tint,gain*(.889+.297*a()),.86,a,4,false,base)
    this.tuft(lead,b,(fir?.497:pine?.544:.467)*w,(j+i)%2===0?ed:tint,gain,shapeSeed+j,!broad)
   }
   if(!top&&!fir&&(pine||i%5===0)){
    const stem=extend(middle,angle+1.266,.047*h,.052*h)
    const shoot=this.limb([middle,stem],[.241*thick,.092*thick],wood,3)
    const bud=this.fan(stem,angle,.298*w,.372*w,.283*ht,.017,shade,.877*gain,.58,a,5,false,shoot)
    this.tuft(bud,angle,.393*w,ed,gain,shapeSeed-1,pine)
   }
  }
  if(B.test)this.plots.push([x,z,h,kind,seed,start,this.flex.length,zero,this.ix.length,this.y])
 }
 finish(label){
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(this.xyz,3))
  g.setAttribute('color',new T.Uint8BufferAttribute(this.rgb,3,true))
  g.setAttribute('wgFlex',new T.Uint8BufferAttribute(this.flex,1,true))
  g.setIndex(this.ix);g.computeVertexNormals();g.computeBoundingSphere()
  g.boundingSphere.radius+=wiggle
  const m=new T.Mesh(g,paint)
  m.name=label;m.castShadow=m.receiveShadow=true;m.customDepthMaterial=depth
  if(B.test)m.userData.plots=this.plots
  return m
 }
}
// A mantle of overlapping evergreen and early spring crowns. Their
// upper envelope is one continuous, wind-deformed triangulation.
// The tall pines emerge through this closed understory.
const village=[[13.55,-13.95,5.2,2.6],[-16.51,-18.11,1.97,1.84]]
function* bank(rich){
 const grove=new Wood(rich),d=rich?.37:.587,dz=d*.861
 const lane=B.Longjing.loop,roof=B.Longjing.height
 const {sqrt,exp}=Math,clip=u=>max(0,min(1,u)),ease=u=>clip(u)**2*(3-2*clip(u))
 const width=1+Math.ceil(50/d),rows=1+Math.ceil(35/dz)
 const grid=new Map(),seed=jitter(229013),pal=[0x285340,0x2e5b40,0x3f7144,0x527e46,0x769749,0x96ac54,0xabc068].map(pick)
 const cell=(x,z)=>floor((z+47)*.5)*38+floor((x+31)*.5)
 for(let n=0;n<1710;n++){
  if(n%512===0)yield
  const x=-29+seed()*49,z=-43+seed()*30
  const h=roof(x,z);if(h<5)continue
  const radius=.57+1.06*seed()**1.36,drop=1.21+seed()*.97
  const ratio=.764+.523*seed(),xw=1/(radius*radius),zw=xw*ratio,base=1.56+.52*radius+seed()*.91
  const tone=.31+.19*sin(x*.82+.34*z)+.13*sin(x*.231-z*.664)+.16*seed()+.21*(1-ease((h-6)/10))
  const c=cell(x,z),it={x,z,h,xw,zw,drop,base,tone}
  for(let j=-1;j<=1;j++)for(let k=-1;k<=1;k++){
   const key=c+j*38+k
   if(!grid.has(key))grid.set(key,[])
   grid.get(key).push(it)
  }
 }
 const at=new Int32Array(width*rows).fill(-1),germ=jitter(731113)
 const lim=new Float32Array(lane.length*3)
 for(let j=0;j<lane.length;j++){lim[3*j]=lane[j][0];lim[3*j+1]=lane[j][1];lim[3*j+2]=lane[j][2]}
 for(let j=0;j<rows;j++)for(let i=0;i<width;i++){
  if(!i&&j%5===0)yield
  const x=-29+d*(i+(j%2)*.5+.312*(germ()-.5)),z=-44+dz*(j+.32*(germ()-.5))
  const y=roof(x,z)
  if(y<4.44||z>-10)continue
  const crop=-z-19.46+1.07*sin(x*.48+.32*z)+.91*sin(.776*x-.31*z)+1.03*sin(x*.292)
  let border=min((y-5.56)*.81,crop+min(4,.44*(y-8.31))+.66*sin(x*1.294+z*.68)+.44*cos(x-.716*z))
  if(border<-.88)continue
  for(const box of village){
   const a=abs(x-box[0])-box[2],b=abs(z-box[1])-box[3]
   border=min(border,max(a,b)-.64)
  }
  if(border<-.88)continue
  if(z>-25&&x<17){
   let dist=1000
   for(let m=0;m<lim.length;m+=9){
    const a=x-lim[m],b=z-lim[m+1];dist=min(dist,a*a+b*b)
   }
   border=min(border,sqrt(dist)-3.04)
  }
  if(border<-.88)continue
  const valley=.34*sin(.38*x-.17*z)+.218*cos(.73*x+.29*z)+.19*sin(.31*x+.771*z)
  let cover=.74,tone=.39,bright=.91
  for(const c of grid.get(cell(x,z))||[]){
   const a=x-c.x,b=z-c.z,r=a*a*c.xw+b*b*c.zw
   if(r>1.9)continue
   const reach=c.base+.37*(c.h-y)-c.drop*r**.79
   if(reach>cover){cover=reach;tone=c.tone;bright=1-.38*min(1,r)}
  }
  const leaf=sin(4.37*x+2.113*z)*cos(4.79*z-.826*x)+.6*sin(9.27*x-3.34*z)+.36*sin(12.1*z)
  // The thin soil over an inclined rock bed breaks the stands.
  const slope=hypot(roof(x+.5,z)-roof(x-.5,z),roof(x,z+.5)-roof(x,z-.5))
  const grit=.183*sin(.66*x+.57*z)+.16*sin(.321*x-.714*z)+.091*sin(1.344*x-.823*z)
  const cliff=ease((slope-1.134+grit)/.413)*ease((19.93-y)/6.43)
  const edge=ease((border+.13)/2.74)*(1-cliff)
  const h=-.27+edge*(.219+max(.36,.388*cover+.124*leaf+valley*.389))
  const f=clip(tone*.95+.049*leaf+.054*valley)*5.999
  const color=atColor(f),light=(.37+.68*edge)*(.62+.19*leaf+.18*cover)*bright
  const v=grove.flex.length
  at[j*width+i]=v
  grove.xyz.push(x,y+h,z)
  grove.rgb.push(...color.map(e=>roundByte(255*e*light)))
  grove.flex.push(roundByte(193*edge))
 }
 function roundByte(x){return min(255,max(0,Math.round(x)))}
 function atColor(f){const i=floor(f);return pal[i].map((v,k)=>lerp(v,pal[i+1][k],f-i))}
 function face(a,b,c){if(a>=0&&b>=0&&c>=0&&(grove.flex[a]||grove.flex[b]||grove.flex[c]))grove.ix.push(a,b,c)}
 yield
 for(let j=1;j<rows;j++)for(let i=1;i<width;i++){
  const m=j*width+i,a=at[m-width-1],b=at[m-width],c=at[m-1],e=at[m]
  if(j%2){face(a,c,b);face(b,c,e)}else{face(a,c,e);face(a,e,b)}
 }
 // Looser small domes, saddled along the lower, sun-facing edge.
 const sprouts=jitter(168544),tint=[0x4b7c52,0x577f43,0x426e3a,0x537742,0x70933d,0x97a944].map(pick)
 const stems=[]
 for(let m=0;m<at.length;m++){
  if((m&2047)===0)yield
  const t=at[m]
  if(t<0||grove.flex[t]<86)continue
  const x=grove.xyz[3*t],z=grove.xyz[3*t+2],y=grove.xyz[3*t+1],floor0=roof(x,z)
  const edge=grove.flex[t]/193,ymax=y-floor0
  if(ymax<.50||hypot(x+16.51,z+18.11)<3.44||z>-16.6||x>7.21&&z>-18.4)continue
  if(!rich&&sprouts()<.30||sprouts()>(rich?.385:.722))continue
  const rad=.475+.526*sprouts()
  if(stems.some(v=>(v[0]-x)**2+(v[1]-z)**2<.474*(rad+v[2])**2))continue
  let ok=true
  if(z>-25)for(let k=0;k<lim.length;k+=9)if((lim[k]-x)**2+(lim[k+1]-z)**2<(rad+2.7)**2){ok=false;break}
  if(!ok)continue
  stems.push([x,z,rad])
  const t0=clip(.42+.167*sin(x*.82+.34*z)+.15*sin(x*.231-z*.664)+.22*(sprouts()-.5))
  const k=5.999*t0,index=floor(k)
  const shade=tint[index],phase=sprouts()*TAU,h=rad*(.54+.43*sprouts())
  const gain=.85+.28*sprouts()
  grove.x=x;grove.z=z;grove.y=y;grove.h=6;grove.width=rad*1.39
  const top=grove.point([.084*rad,h+.24,.124*rad],shade,1.28*gain,.81)
  const n=rich?7:6
  for(let j=0;j<n;j++){
   const a=phase+(j+.224*(sprouts()-.5))*TAU/n,R=rad*(.84+.324*sprouts()),rx=cos(a)*R,rz=sin(a)*R
   const ground=roof(x+rx,z+rz)-floor0
   const rise=ground*.41+.28*h+.19*sprouts()-.094
   const Y=max(ground-ymax+.15,rise)
   const b=grove.point([rx,Y,rz],shade,(.64+.33*sprouts())*gain,.615)
   if(rich)grove.point([rx*.69,.38*Y+.683*h+.22*sprouts()+.014,rz*.66],shade,(1.03+.29*sprouts())*gain,.796)
   const next=j===n-1?top+1:b+(rich?2:1)
   grove.ix.push(t,b,next)
   if(rich)grove.ix.push(b,b+1,next+1,b,next+1,next,top,next+1,b+1)
   else grove.ix.push(top,next,b)
  }
 }
 // The apron has an independent planting mask bounded by the actual shoreline.
 const shelf=[[-31.08,7.71,0.41,1.61,0],[24.5,-35.23,0.41,0.82,1],[-30.61,-29.47,0.88,1.1,0],[24.37,-30.18,0.56,1.12,0],[-29.19,14.08,0.94,1.64,0],[-32.22,-23.11,0.54,1.52,0],[-32.3,-30.41,0.36,1.24,0],[-29.74,-33.84,0.91,0.85,0],[-30.84,-22.38,0.88,0.75,0],[22.97,-26.15,0.52,1.61,0],[20.5,-37.16,0.4,0.52,1],[22.21,-24.54,0.55,1.2,0],[-30.5,-26.67,0.47,0.84,0],[24.57,-31.26,0.41,1.02,1],[-30.4,-13.2,0.37,1.43,0],[21.86,-22.24,0.5,1.15,0],[-33.22,-27.93,0.72,0.89,0],[-31.58,10.15,1.1,0.96,0],[-30.14,11.59,0.58,0.85,0],[22.56,-29.79,0.63,1.52,0],[25.29,-32.05,0.51,1.67,0],[-29.26,-36.59,0.45,0.72,0],[-29.66,-14.81,0.34,1.02,1],[22.84,-31.5,0.47,1.23,0],[-29.91,-35.21,0.33,0.95,1],[-29.75,-16.78,0.61,1.35,0],[-29.29,-0.34,0.37,0.76,0],[-30.15,-36.77,0.38,0.87,0],[-31.46,-27.59,0.75,0.65,1],[21.92,-18.96,0.35,0.75,1],[-33.05,-25.82,0.7,0.81,1],[22.33,-35.48,0.33,1.17,0],[-30.63,-8.03,0.49,0.85,0],[-32.9,-24.15,0.57,1.41,0],[-30.72,6.43,0.45,1.31,0],[21.36,-34.53,0.34,0.79,0],[-32.98,-29.75,0.48,1.07,1],[-30.77,-10.78,0.7,1.44,0],[25.27,-33.19,0.49,1.33,0],[-31.6,-11.83,0.43,1.13,0],[-29.56,-2.2,0.52,1.5,0],[20.8,-37.99,0.34,0.6,1],[-30.72,14.78,0.33,0.85,0],[-30.05,-18.62,0.71,1.53,0],[24.98,-34.31,0.48,0.83,0],[-31.77,15.18,0.55,1.21,0],[-32.04,-31.91,0.71,1.5,0],[21.3,-36.4,0.47,0.88,0],[-30.36,-19.99,0.53,1.24,0],[-31.85,13.29,0.35,0.57,1],[-28.91,15.44,0.35,1.23,0],[-32.27,14.26,0.39,0.79,0],[-30.18,-4.05,0.35,0.52,1],[-30.84,-35.04,0.36,1.68,0],[-29.45,0.64,0.35,1.3,0],[-32.13,-29.0,0.44,1.43,0],[-29.82,12.81,0.36,1.02,0],[-30.35,5.03,0.55,1.63,0]],rnd=jitter(7924982)
 for(const [x,z,r,h,stone] of shelf){
  const hue=pick(el(stone?[0x988c77,0x838274,0x87826e]:[0x528048,0x72984b,0x467241,0x88a64e,0x78964c],rnd))
  const n=rich?8:5,base=grove.flex.length,s=rnd()*TAU
  grove.x=x;grove.y=0;grove.z=z;grove.h=2.56;grove.width=r-.08
  const start=grove.point([0,r*h,0],hue,1.22,stone?0:.5)
  for(let j=0;j<n;j++){
   const a=j*TAU/n+s,d=r*(.78+.16*rnd()),u=d*cos(a),v=d*sin(a)
   const b=grove.point([u,-.17,v],hue,.37)
   grove.point([u*.93,r*h*(.26+.22*rnd()),v*.93],hue,.67+.23*rnd(),stone?0:.16)
   grove.point([u*.64,r*h*(.67+.22*rnd()),v*.64],hue,.92+.38*rnd(),stone?0:.39)
   const c=j===n-1?start+1:b+3
   grove.ix.push(b,b+1,c+1,b,c+1,c,b+1,b+2,c+2,b+1,c+2,c+1,start,c+2,b+2)
  }
 }
 yield
 const mesh=grove.finish('龙井 · 常绿阔叶林冠')
 mesh.userData.canopy=true
 return mesh
}

function prepare(){
 if(!root||near||B.Scenery?.stats?.status!=='ready')return null
 const stock=B.Scenery.take('foresttrue',paint,depth)
 if(!stock)return null
 near=new T.Group();near.visible=false;near.add(...stock);root.add(near)
 return near
}
// One generator supplies the worker, a synchronous first view and the
// time-sliced fallback. Do not add a half-finished canopy to the scene.
function* grow(rich){
 const g=new T.Group(),bins=new Map()
 const stock=B.Scenery?.take('forest'+rich,paint,depth)
 if(stock){g.add(...stock);root.add(g);return g}
 let count=0
 for(const plot of sites){
  const [x,z]=plot,key=rich?Number(x>=-4)+2*Number(z>=-28):0
  let bin=bins.get(key)
  if(!bin){bin=new Wood(rich);bins.set(key,bin)}
  bin.put(plot)
  if(++count%5===0)yield
 }
 for(const [k,bin] of bins){
  g.add(bin.finish(rich?'龙井 · 松风与香枫 '+(k+1):'龙井 · 远岫'))
  yield
 }
 const canopy=yield* bank(rich)
 g.add(canopy)
 root.add(g);return g
}
function build(rich){
 const job=grow(rich)
 let step
 do{step=job.next()}while(!step.done)
 return step.value
}
// Fixed layout is measured offline against this pass's road and terrain.
const planting=[[-14.49,-30.25,5.83,"pine",-352949851],[-10.35,-30.94,5.07,"pine",-622243079],[2.07,-30.94,6.29,"pine",-423604490],[-2.07,-30.25,5.04,"pine",-1287048778],[-18.63,-20.59,6.42,"pine",-262210218],[-19.32,-16.45,4.65,"pine",-1454770442],[-2.677,-26.051,5.09,"fir",589538481],[-7.64,-26.656,6.06,"fir",597655266],[1.217,-24.874,5.66,"fir",311508366],[-0.865,-35.96,4.78,"gum",342777776],[-7.059,-29.53,6.27,"fir",209879677],[3.622,-23.162,5.34,"fir",475489736],[-5.532,-23.287,5.35,"fir",300865227],[-17.281,-24.6,4.98,"pine",-289343605],[-15.295,-19.859,4.89,"fir",204441700],[-11.547,-27.976,5.54,"fir",725330967],[-21.479,-12.436,6.27,"fir",255016471],[-12.206,-22.71,3.79,"gum",259820234],[-8.919,-21.098,4.36,"gum",264868508],[-13.833,-26.924,4.53,"fir",723173272],[-1.296,-23.241,4.25,"pine",632539012],[-14.383,-24.224,4.51,"fir",568070174],[-22.286,-5.531,5.17,"fir",39005616],[-0.155,-6.936,3.85,"fir",57751848],[6.235,-20.802,5.01,"fir",625706785],[2.144,-37.646,4.86,"fir",532777292],[-20.06,-6.838,3.75,"pine",261256209],[4.086,-39.148,4.67,"fir",809409478],[3.489,-20.104,4.84,"fir",781648062],[6.286,-23.441,4.25,"fir",730111294],[11.74,-18.479,4.18,"pine",47372306],[-22.097,-1.769,4.63,"pine",393983151],[8.915,-18.343,3.98,"fir",202449362],[9.889,-20.718,2.83,"gum",227921301],[13.821,-20.547,4.84,"fir",105319219],[-5.382,-31.835,4.4,"fir",460020750],[-4.074,-28.217,3.79,"fir",255085967],[-20.061,-4.227,3.82,"fir",572021368],[-5.063,-26.248,4.72,"fir",317724039],[-2.812,-20.538,4,"fir",183809008],[-13.228,-18.699,3.95,"fir",436935235],[-9.15,-24.067,5.24,"fir",38139101],[-22.161,-8.722,4.79,"fir",321181741],[-15.993,-27.536,4.43,"fir",577838966],[-2.77,-8.339,3.89,"fir",736922055],[3.519,-26.589,4.89,"fir",385015916],[-0.526,-20.378,5.16,"fir",632648111],[-19.805,-10.088,3.87,"fir",289907774],[-11.512,-25.46,3.66,"fir",38691028],[0.638,-27.669,3.58,"gum",221082667],[-4.923,-20.52,4.53,"fir",281326457],[-1.857,-6.694,2.59,"fir",798802688],[-10.14,-12.116,2.47,"gum",73309961],[-17.034,-32.233,2.85,"fir",135296448],[8.195,-22,3.03,"fir",130205536],[-0.825,-8.95,2.39,"pine",148109354],[-17.457,-14.361,3.47,"fir",818053297],[-12.399,-37.331,3.02,"fir",233230555],[-15.188,-22.535,2.43,"fir",575071828],[6.44,-35.117,3.32,"fir",320295462],[-18.642,-11.656,3.59,"fir",367508506],[11.876,-21.337,1.91,"gum",409708796],[5.337,-32.221,2.98,"fir",162876487],[-11.224,-19.078,2.56,"fir",774024469],[-11.699,-35.62,2.36,"fir",519316847],[-3.207,-22.485,1.9,"fir",331712384],[-13.342,-5.972,1.84,"fir",266198874],[-3.651,-34.147,2.08,"gum",299991312],[-2.311,-9.88,1.89,"fir",502569520],[1.723,-21.662,2.5,"fir",679915670],[-12.647,-8.295,2.05,"fir",333223882],[-20.705,-14.686,2.11,"fir",481819296],[-2.566,-27.966,1.75,"fir",489978469],[0.253,-38.099,1.99,"fir",508051115],[-11.673,-11.215,2.23,"fir",142304853],[-13.495,-20.899,1.99,"fir",60255949],[7.618,-32.244,2.29,"fir",174301713],[-9.765,-26.223,2.55,"fir",232212032],[-9.21,-28.248,2.9,"fir",610417721],[15.18,-36.46,3.16,"gum",348023539],[15.18,-33.7,3.67,"pine",473226212],[14.49,-24.73,3.38,"gum",719693364],[11.73,-26.11,2.99,"cherry",764809915],[12.42,-37.84,4.06,"gum",696041035],[17.25,-35.08,2.97,"gum",383880671],[17.94,-24.73,3.28,"pine",370120012],[8.28,-40.6,4.08,"fir",716252904],[11.04,-40.6,3.97,"pine",167235348],[-30.17,-31.37,3.49,"fir",406440148],[23,-33.7,2.5,"gum",479846114],[21.75,-20.43,3.75,"fir",48228196],[23.44,-37,3.9,"gum",143664776],[-31.74,-6.03,3.81,"pine",532939580],[-30.77,-24.92,3.41,"fir",334402044],[22.91,-27.87,3.2,"fir",323429076],[-31.43,12.26,2.78,"fir",192506263],[-32.02,-9.57,4.02,"fir",22817355]]
B.HillTrees=planting
function mount(v){
 const locations=planting
 if(!B.Longjing?.root||!v||!locations.length)return
 view=v;sites=locations.filter(([x,z,h,k])=>Number.isFinite(x+z+h)&&h>0&&species[k])
 root=new T.Group();root.name='杭州 · 龙井混交林'
 paint=pigment()
 depth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,side:T.DoubleSide})
 depth.customProgramCacheKey=()=>'longjing-grove-depth-1';depth.onBeforeCompile=bend
 B.Longjing.root.add(root)
 return root
}
function init(v){
 if(!root&&mount(v))update(0,B.player)
 return root
}
function* arrive(v){
 if(root||!mount(v))return root
 const wanted=update(0,B.player,true)
 if(wanted){
  if(wanted>0)near=yield* grow(true)
  else far=yield* grow(false)
  update(0,B.player)
 }
 return root
}
// The ridge is up to 30 m above the lake. Keep its off-camera crowns
// available when the low key projects through the visible water.
function reachesView(){
 const c=view?.mid,k=B.Climate?.sunOffset
 if(!c||!k||!(view.sun?.intensity>0))return false
 const f=31/max(1,k.y-1)
 const du=(.809*k.x-.588*k.z)*f,dv=-.5592*(.588*k.x+.809*k.z)*f
 const x=c.x+4,z=c.z+12,u=.809*x-.588*z,v=-.5592*(.588*x+.809*z)
 return abs(u+du*.5)<view.w*.5+44+abs(du)*.5&&abs(v-16+dv*.5)<view.h*.84+56+abs(dv)*.5
}
// Measured support of each seeded grove, in the order used by build().
// Keep the group order and geometry intact for the rain grid and worker.
const wood=[-36,42,1,42,1,28,-15],cover=[-36,41,1,40,1,26,-15]
const crowns=[
 [-7,16,23,42,13,28,20],[14,42,7,36,7,26,21],
 [-34,13,4,40,4,27,-12],[1,36,1,30,1,21,4],cover
],horizon=[[-34,42,1,42,1,28,-12],cover]
function update(dt=0,p=B.player,defer=false){
 if(!root)return
 const s=B.state||{},settings=B.settings||{},c=view.mid||p,w=view.w||45
 const range=settings.quality==='low'||settings.quality==='auto'&&view.quality===0?43:view.mobile?61:93
 const rich=w<range*(showClose?1.1:1)
 if(c){
  const x=c.x+4,z=c.z+12,u=.809*x-.588*z,v=-.5592*(.588*x+.809*z)
  if((abs(u)>w*.5+44||abs(v-16)>(view.h||28)*.84+56)&&!reachesView()){root.visible=false;return}
 }
 const J=B.Longjing
 if(s.opening){root.visible=false;return}
 if(!J.root.visible){showClose=rich;root.visible=false;return}
 const group=rich?near:far
 if(!J.reaches(wood,true,group?.visible)){
  // The terrain still uses the full mountain shadow-camera depth.
  root.visible=true;showClose=rich
  if(near)near.visible=false
  if(far)far.visible=false
  return
 }
 if(!root.visible||rich!==showClose||!group?.visible){
  if(defer){root.visible=false;return rich?1:-1}
  if(rich){if(!near)near=build(true)}else if(!far)far=build(false)
  if(near)near.visible=rich
  if(far)far.visible=!rich
  showClose=rich;root.visible=true;view.relight?.()
 }
 const beds=(rich?near:far).children,bounds=rich?crowns:horizon
 for(let i=0;i<beds.length;i++)J.fit(beds[i],bounds[i])
 if(settings.reduced||s.paused)return
 clock+=min(.16,max(0,dt))
 const a=B.Currents?.wind?.(-9,-28,5,breeze)
 air.value.set(clock,a?.x??.74,a?.z??.41,B.Climate?.rain||0)
}
if(B.jobs){
 B.jobs.forest=post=>{
  root=new T.Group();sites=planting
  for(const rich of [false,true])post('forest'+rich,build(rich).children)
 }
 return
}
B.Scenery?.add(forestScene)
B.Grove={init,arrive,prepare,update,reachesView,envelope,planting,get root(){return root}}
})()
