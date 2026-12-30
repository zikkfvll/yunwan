/* West Lake · 北岸桃坞与东岸桂屿. Both gardens stay outside the walking mask.
   Coordinates are shared by the near and far meshes. No loaders or own clock. */
;(function gardenScene(){
'use strict'
const B=window.Bay,K=window.ModelKit
if(!B||!K||B.WestGarden)return
const {T,random}=K,{sin,cos,PI,hypot,abs,min,max,sqrt,floor}=Math
const tau=2*PI,rot=PI/5,C=cos(rot),S=sin(rot),pick=(r,a)=>a[floor(r()*a.length)]
const ink=new Map(),shade=(col,k=1)=>{
 if(Array.isArray(col))return k===1?col:[col[0]*k,col[1]*k,col[2]*k]
 if(!ink.has(col))ink.set(col,new T.Color(col).toArray())
 return shade(ink.get(col),k)
}
const add=(p,q,k=1)=>[p[0]+q[0]*k,p[1]+q[1]*k,p[2]+q[2]*k]
const aim=(a,r,y)=>[r*cos(a),y,r*sin(a)]
const unit=p=>{const h=hypot(...p)||1;return [p[0]/h,p[1]/h,p[2]/h]}
const cross=(p,q)=>[p[1]*q[2]-p[2]*q[1],p[2]*q[0]-p[0]*q[2],p[0]*q[1]-p[1]*q[0]]
const sky=[0,1,0],pink=[0xf8aec2,0xe17e9c,0xf7a5b7,0xf0a4bf,0xf5bfcd],pearl=[0xf9dcda,0xf5ccca,0xf2c1c6,0xf4d7d1,0xffe9df]
const laurel=[0x457446,0x56853d,0x6f9340,0x609044,0x447950],fern=[0x507139,0x769749,0x638844,0x89a645,0x476c3d]
const bark=[0x75412e,0x5e392b,0x694335,0x573c30],moss=[0x567141,0x637b47,0x758649,0x485d38]
let view,root,paint,depth,clock=0
const drift={value:new T.Vector4()},wind={}
function material(){
 // Keep the terrace at the walkable datum. A depth offset lets the flat
 // stones draw over the grass, even when moving the camera a fraction.
 const mat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,
  polygonOffset:true,polygonOffsetFactor:-1.6,polygonOffsetUnits:-4})
 mat.shadowSide=T.DoubleSide
 mat.customProgramCacheKey=()=>'west-garden:1'
 mat.onBeforeCompile=s=>{
  s.uniforms.wgBreeze=drift
  s.vertexShader='attribute float wgFlex;uniform vec4 wgBreeze;\n'+s.vertexShader.replace('#include <begin_vertex>',`
    #include <begin_vertex>
    float q=wgBreeze.x*1.52-.49*position.x-.38*position.z;
    float g=.67*sin(q)+.28*sin(1.77*q+.51*position.y);
    transformed.xz+=wgFlex*wgBreeze.yz*(.044+.028*g);
    transformed.y-=wgFlex*(.041*wgBreeze.w+.007*abs(g));
  `)
 }
 // The same vertex motion is required by the sun depth pass, including
 // when the geometry came from the scenery worker.
 depth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,side:T.DoubleSide})
 depth.onBeforeCompile=mat.onBeforeCompile
 depth.customProgramCacheKey=()=>'west-garden-wind-depth-1'
 const sway=mat.onBeforeCompile
 mat.onBeforeCompile=s=>{
  sway(s)
  s.vertexShader='varying float wgLeaf;\n'+s.vertexShader.replace('#include <project_vertex>','wgLeaf=wgFlex;\n#include <project_vertex>')
  s.fragmentShader='varying float wgLeaf;\n'+s.fragmentShader
 }
 B.Climate?.accent?.(mat,'foliage','smoothstep(.025,.68,wgLeaf)')
 return mat
}
// Each garden is drawn as a single indexed mesh. Small details can be culled
// independently without changing any branch ends or the skyline.
class Grove{
 constructor(){this.p=[];this.c=[];this.f=[];this.i=[];this.ranges=[]}
 v(p,col,flex=0){
  const i=this.f.length;this.p.push(...p);this.c.push(...shade(col));this.f.push(flex);return i
 }
 face(pts,col,flex=0){
  const j=this.f.length
  for(let k=0;k<pts.length;k++)this.v(pts[k],col,Array.isArray(flex)?flex[k]:flex)
  for(let k=2;k<pts.length;k++)this.i.push(j,j+k-1,j+k)
 }
 join(start,next,n){
  for(let k=0;k<n;k++){const z=(k+1)%n;this.i.push(start+k,next+k,next+z,start+k,next+z,start+z)}
 }
 branch(p,q,d,e,col,n=5){
  const t=unit(add(q,p,-1)),dx=unit(cross(t,abs(t[1])>.96?[0,0,1]:sky)),dz=cross(dx,t)
  const start=this.f.length
  for(const [v,r] of [[p,d],[q,e]])for(let j=0;j<n;j++){
   const a=tau*j/n
   this.v(add(add(v,dx,r*cos(a)),dz,r*sin(a)),shade(col,.87+.21*cos(a*3)+.12*sin(a)),0)
  }
  this.join(start,start+n,n)
 }
 // Asymmetric lobes. Soft crown normals, dark undersides, luminous tips.
 head(p,w,h,d,col,r,k=0,n=6){
  const b=this.v(add(p,[0,-h*.86,0]),shade(col,.47),k),start=this.f.length,turn=r()*tau
  for(let j=0;j<n;j++){
   const a=turn+tau*j/n,scale=.815+.29*r()
   this.v(add(p,[w*cos(a)*scale,h*(.37*r()-.22),d*sin(a)*scale]),shade(col,.78+.29*r()),k)
  }
  const t=this.v(add(p,[.18*w*cos(turn),h,.14*d*sin(turn)]),shade(col,1.08+.22*r()),k)
  for(let j=0;j<n;j++){
   const a=start+j,b1=start+(j+1)%n
   this.i.push(b,a,b1,t,b1,a)
  }
 }
 part(name,fn){
  const start=this.i.length;fn();this.ranges.push([name,start,this.i.length])
 }
 finish(name,cast){
  const g=new T.BufferGeometry(),f=new Uint8Array(this.f.length)
  for(let i=0;i<f.length;i++)f[i]=this.f[i]*255
  g.setAttribute('position',new T.Float32BufferAttribute(this.p,3))
  g.setAttribute('color',new T.Float32BufferAttribute(this.c,3))
  g.setAttribute('wgFlex',new T.BufferAttribute(f,1,true))
  g.setIndex(this.i);g.computeVertexNormals();g.computeBoundingSphere()
  const o=new T.Mesh(g,paint);o.name=name;o.receiveShadow=true;o.castShadow=cast
  if(cast&&depth)o.customDepthMaterial=depth
  if(B.test)o.userData.plots=this.ranges
  return o
 }
}
function blade(m,p,angle,rise,reach,width,col,t=.4){
 const d=aim(angle,reach,rise),l=aim(angle+PI/2,width,0),mid=add(add(p,d,.52),sky,abs(rise)*.14+.036)
 m.face([p,add(mid,l),add(p,d),add(mid,l,-1)],col,[t*.48,t,t,t])
}
function bloom(m,p,angle,radius,col,flex){
 const d=aim(angle,radius,0),ey=aim(angle+PI/2,radius*.69,radius*.72)
 const point=(t,r)=>add(add(p,d,r*cos(t)),ey,r*sin(t))
 for(let j=0;j<5;j++){
  const a=j*tau/5
  m.face([p,point(a-.47,.64),add(point(a,1),sky,radius*.13),point(a+.47,.64)],col,flex)
 }
 m.face([point(0,.34),point(2.1,.34),point(4.2,.34)].map(u=>add(u,sky,.008)),0xfcc565,flex)
}
function crown(m,d,p,k,col,r,seed,flowers){
 const e=random(seed),fl=flowers!==1,radius=k*(fl?.903:1.087),height=k*(fl?.557:.875)
 m.head(p,radius,height,radius*.97,col,r,.74,8)
 // Each spur starts within its parent crown. Keep irregular air gaps between
 // overlapping sprays so the forked structure is legible from the walk.
 for(let j=0;j<5;j++){
  const a=tau*(j+.31*r())/5,l=radius*(.56+.22*r())
  const q=add(p,aim(a,l,height*(r()-.42))),w=radius*(.36+.27*r())
  m.head(q,w,height*(.49+.28*r()),w,shade(col,.93+.24*r()),r,.78,5)
  if(!d)continue
  const v=add(q,aim(a,w*.58,w*.154))
  for(let t=0;t<(fl?4:3);t++){
   const b=a+2.399*t,tint=fl?pick(e,flowers===2?pearl:pink):pick(e,laurel)
   const u=add(v,aim(b,w*.32,w*(e()-.4)))
   const s=w*(.22+.26*e())
   d.head(u,s,s*.74,s,tint,e,.86,4)
   if(t===1){
    const h=add(u,aim(b,s*.52,s*.52))
    if(fl)bloom(d,h,b,.117*k*(.85+e()*.52),e()>.3?0xfff2df:0xffbbc0,.86)
    else for(let e1=0;e1<3;e1++){
     const pt=add(h,aim(e1*2.4,.06,.036))
     d.face([pt,add(pt,[.048,.045,0]),add(pt,[.052,-.019,.035])],e1?0xffc156:0xf39b31,.86)
    }
   }
   if(t!==1)blade(d,u,b,.17*k,.222*k,.049*k,fl?0xb2a74f:0x849f4f,.88)
  }
 }
}
function tree(m,d,[type,x,z,k,seed]){
 const r=random(seed),e=random(seed+2129),green=type===1,angle=r()*tau,skin=pick(r,bark),colors=green?laurel:type===2?pearl:pink
 const base=[x,-.045,z],swell=add(base,aim(angle,.16*k,.54*k)),fork=add(swell,aim(angle+.76,(green?.08:.39)*k,1.19*k))
 const elbow=add(fork,aim(angle+3.01,(green?.24:.55)*k,1.24*k)),tip=add(elbow,aim(angle-.43,.22*k,k*(green?2.466:1.649)))
 m.branch(base,swell,.316*k,.198*k,shade(skin,1.13),8);m.branch(swell,fork,.211*k,.164*k,skin,7)
 m.branch(fork,elbow,.173*k,.122*k,skin);m.branch(elbow,tip,.124*k,.047*k,skin)
 for(let i=0;i<5;i++){
  const a=angle+i*tau/5
  const boot=add(swell,sky,-.292*k)
  m.branch(boot,add(base,aim(a,(.433+r()*.171)*k,-.015)),.121*k,.043*k,shade(skin,.89),5)
 }
 crown(m,d,tip,k*.98,pick(r,colors),r,seed+2,type)
 for(let i=0;i<7;i++){
  const a=angle+i*2.399+r()*.54,d1=green?.76:1,root=i<4?fork:elbow
  const v=add(root,aim(a-.39,k*d1*(.58+.26*r()),k*(.413+r()*.64)))
  const q=add(v,aim(a+.164,k*d1*(.42+.406*r()),k*(.245+r()*.56)))
  m.branch(root,v,k*(i<4?.111:.085),.068*k,skin)
  m.branch(v,q,.076*k,.053*k,skin,4)
  const scale=k*(.776+.331*r())
  crown(m,d,q,scale,pick(r,colors),r,seed+51+i*43,type)
  if(d){
   const side=add(v,aim(a-1.12,.67*k,.56*k))
   d.branch(v,side,.041*k,.013*k,skin,4)
   d.head(side,.251*k,.206*k,.238*k,pick(e,colors),e,.64)
   for(let j=0;j<4;j++){
    const t=add(side,aim(a+j*2.4,.18*k,.034*k))
    if(green)blade(d,t,a+j,.15,.147,.046,0x9cb960,.63)
    else bloom(d,t,a+j,.107*k,pick(e,pearl),.68)
   }
  }
 }
 const buds=random(seed+9481)
 for(let i=0;i<6;i++){
  const a=i*2.399,p=add([x,.037,z],aim(a,(.433+.406*buds())*k,0))
  const size=k*(.123+.141*buds())
  m.head(p,size,size*.811,size,pick(buds,moss),buds,0,5)
  if(d)for(let j=0;j<7;j++){
   const l=a+j*2.399
   blade(d,p,l,(.188+.317*e())*k,(.19+.246*e())*k,.062*k,pick(e,fern),.49)
  }
 }
 if(d&&!green)for(let i=0;i<33;i++){
  const a=e()*tau,t=add([x,.008+.003*e(),z],aim(a,k*(.61+e()*1.78),0)),s=.022+.045*e()
  d.face([t,add(t,aim(a,s,.003)),add(t,aim(a+1.18,s*.825,.003))],pick(e,colors))
 }
}
// A pierced limestone slab, in the fixed camera basis. Separate front and
// back rims share a tilted opening, so the background shows through the rock.
function scholar(m,d,[x,z,k,seed,a=0]){
 const r=random(seed),e=random(seed+47),phi=rot+a,c=cos(phi),s=sin(phi)
 const p=(u,h,v)=>[x+k*(c*u+s*v),k*h,z+k*(c*v-s*u)]
 const stone=[0x7b8680,0x999f8d,0xa1a296,0x92978b,0x767f76]
 function rim(u,h,w,H,depth,skew,shape){
  const n=13,rand=()=>r()-.5,arr=[]
  for(let i=0;i<n;i++){
   const b=tau*i/n,q=cos(b),t=sin(b),l=1+.173*sin(b*3+shape)+.213*rand()
   const X=w*q*l,Y=H*t*(1+.105*sin(b*4+shape)+.112*rand())
   const dx=.31*w*q*(1+.24*sin(3*b+shape)),dy=.42*H*t*(1+.24*cos(2*b+shape))
   const V=depth*(.82+.24*rand()),f=.078*rand()
   const v=(x1,y1,d)=>p(u+x1+y1*skew+.047*d,h+y1+.595*d,f+d)
   arr.push([v(dx,dy,V*.59),v(dx*1.46,dy*1.33,V),v(X,Y,V*.47),v(X*.89,Y*.98,-V*.66),v(dx*1.44,dy*1.29,-V),v(dx*.91,dy*1.07,-V*.53)])
  }
  for(let j=0;j<n;j++){
   const l=arr[j],t=arr[(j+1)%n]
   for(let b=0;b<6;b++){
    const i=(b+1)%6,green=b===1&&l[b][1]>k*(h+.214*H)&&r()>.49
    const col=green?pick(r,moss):shade(pick(r,stone),b===5?.526:b===0?.836:1)
    m.face([l[b],l[i],t[i],t[b]],col)
   }
   if(d&&l[1][1]>k*(h+.42*H)){
    for(let i=0;i<3;i++)blade(d,l[1],e()*tau,.139*k,.174*k,.037*k,pick(e,fern),.38)
   }
  }
 }
 rim(-.036,1.142,.887,1.162,.413,-.24,.774)
 if(seed%3!==2)rim(-.069,2.499,.752,.856,.345,.53,3.546)
 if(seed%3!==1)rim(.815,1.765,.527,.681,.279,.33,5.125)
 for(const [u,y,v,w,h,b] of [[0,.251,0,1.02,.62,.604],[-.76,.427,.01,.51,.882,.431],[.742,.417,-.107,.543,.812,.43],[1.36,.138,.19,.362,.341,.31],[-1.162,.158,.464,.447,.413,.38]]){
  m.head(p(u,y,v),w*k,h*k,b*k,pick(r,stone),r,0,7)
 }
 for(let i=0;i<8;i++){
  const a=i*2.4,pt=p(cos(a)*(1.222+.216*r()),.078,.752*sin(a)),q=k*(.125+.234*r())
  m.head(pt,q,q*.76,.773*q,pick(r,moss),r)
 }
}
function sprig(m,p,angle,k,tint,r){
 const q=add(p,aim(angle,.032*k,k*(.58+r()*.49)))
 m.branch(p,q,.014*k,.009*k,0x617c38,3)
 for(let i=0;i<3;i++){
  const a=angle+i*2.094
  const pt=add(q,aim(a,.088*k,.023*k)),top=add(q,aim(a,.089*k,.111*k))
  m.face([q,add(pt,aim(a+PI/2,.073*k,0)),top,add(pt,aim(a-PI/2,.073*k,0))],tint,.21)
  m.face([q,add(q,aim(a,.041*k,.057*k)),add(q,aim(a+.73,.081*k,.052*k))],0xffc159,.22)
 }
}
function shrubs(m,d,[x,z,k,seed,color]){
 const r=random(seed),e=random(seed+9483)
 const n=5,tones=[0x657f39,0x597637,0x52804c,0x789a47,0x547e43],pt=[x,.014,z]
 for(let i=0;i<n;i++){
  const a=i*2.4,q=add(pt,aim(a,i?k*(.31+.615*r()):0,0)),l=k*(i?.36+.37*r():.89),h=l*(.75+.52*r())
  q[1]=h*.438
  m.head(q,l,h,.91*l,pick(r,tones),r,0,7)
  if(!d)continue
  for(let j=0;j<6;j++){
   const t=2.399*j+.437*i,b=add(q,aim(t,l*(.49+.31*e()),h*(.18+.32*e()))),s=l*(.237+.22*e())
   d.head(b,s,s*.99,s,pick(e,fern),e,.163)
   if(j%2===1)blade(d,b,t,s*1.12,s*1.245,s*.274,pick(e,fern),.456)
   if(color&&j%2===0)bloom(d,add(b,sky,s*.85),t,s*.372+.056,color,.191)
  }
 }
}
function flowers(m,d,[x,z,k,seed,tint]){
 const r=random(seed),e=random(seed+546)
 for(let j=0;j<6;j++){
  const p=add([x,-.012,z],aim(j*2.4,k*(j?.28+.73*r():0),0)),l=k*(.476+.375*r())
  for(let i=0;i<7;i++){
   const a=i*2.399+j
   blade(m,p,a,l*(.376+.676*r()),l*(.215+.524*r()),.059*k,pick(r,fern),.68)
   if(d&&i<3)sprig(d,p,a,l*(.97+e()*.637),tint,e)
  }
 }
}
const pinkBell=0xf698af,cream=0xffebcd,iris=0x9187de,azalea=0xed607b,ivory=0xfff4db
const north={
 title:'北山 · 桃坞',mid:[41,-44],u:21,v:16,
 trees:[[0,26.4,-40.4,1.06,420],[1,28.966,-46.788,1.119,551],[2,32.86,-43,.83,102],[1,36.63,-48.51,1,709],[0,40.35,-44.85,.84,644],
        [0,49.9,-47.98,.82,835],[1,54.61,-44.23,1.02,460],[2,57.54,-48.38,.78,297]],
 rocks:[[26.8,-37.35,.556,667,-.25],[34.04,-39.15,.846,571],[42.87,-42.12,.47,530,.11],[50.766,-41.99,.625,147,-.44],[58.174,-41.521,.758,357,.22]],
 shrubs:[[24.774,-44.189,1.04,457,ivory],[25.481,-46.974,.741,686],[32.34,-48.37,.862,430,cream],
         [24.084,-40.59,.538,136,pinkBell],[29.622,-40.041,1.041,241,azalea],[31.851,-39.277,.798,889],[34.238,-45.383,.884,620],
         [36.328,-40.873,.637,469,cream],[37.71,-42.363,.85,302,azalea],[40.1,-48.643,1.11,686],[43.935,-47.485,.724,713],
         [44.396,-42.3,.67,417,pinkBell],[50.716,-43.074,.513,848,azalea],[52.875,-48.404,1.07,184],[55.689,-41.446,.937,621,ivory],
         [58.311,-43.812,.89,328,azalea],[58.437,-45.763,.556,116]],
 flowers:[[24.87,-37.689,.83,407,iris],[28.46,-37.16,.656,650,cream],[30.024,-37.387,.564,381,iris],[31.349,-37.884,.63,811,iris],
          [32.652,-38.017,.449,187,ivory],[37.042,-40.18,.476,489,iris],[39.986,-41.32,.695,173,iris],[41.25,-41.53,.596,556,cream],
          [48.695,-41.532,.793,426,iris],[52.299,-41.342,.725,764,cream],[53.873,-40.553,.517,311,iris],[58.597,-40.039,.736,171,cream]]
}
const east={
 title:'南屏 · 岩桂',mid:[77,-32],u:15,v:15,
 trees:[[1,76.98,-34.5,1.04,902],[2,77.66,-27.52,.92,103],[1,77.86,-21.69,.8,295]],
 rocks:[[75.381,-41.03,.805,449,.33],[76.222,-30.32,.565,986,-.21],[76.82,-23.82,.787,649,-.24]],
 shrubs:[[75.853,-44.366,.899,438,ivory],[76.549,-38.847,.594,154,pinkBell],[77.453,-37.758,.985,821],
         [74.988,-36.378,.694,739,cream],[75.534,-32.703,.827,510,azalea],[79.535,-32.01,.912,604],
         [78.299,-30.537,.736,275,cream],[79.893,-26.112,.851,553],[75.482,-25.879,.585,419,pinkBell],
         [79.371,-24.065,.649,805,azalea],[75.875,-21.284,.897,919,cream],[78.114,-19.483,.707,627]],
 flowers:[[75.098,-42.464,.658,581,iris],[74.674,-38.782,.497,767,cream],[74.162,-34.581,.711,326,iris],
          [74.243,-31.651,.465,418,ivory],[74.711,-29.47,.407,549,iris],[77.265,-25.353,.486,818,ivory],
          [75.008,-23.31,.564,812,iris],[74.948,-22.296,.644,751,iris],[75.205,-19.642,.732,881,cream]]
}
// The folded ends of the hanging sprays remain below their anchor. Let long
// drooping willow branches frame the cove without a dense ball over the trunk.
function willow(m,d,[x,z,k,seed]){
 const r=random(seed),e=random(seed+379),tone=[0x638342,0x70974a,0x55753e,0x91a74b,0x699440]
 const base=[x,-.03,z],foot=add(base,[-.116,.63,.04]),fork=add(base,[-.381,1.951,-.125]),crown=add(fork,[.277,1.295,.183])
 m.branch(base,foot,.349,.214,0x73503b,7);m.branch(foot,fork,.219,.168,0x614730,7)
 m.branch(fork,crown,.173,.105,0x584331,6)
 for(let i=0;i<5;i++)m.branch(add(foot,sky,-.302),add(base,aim(i*2.4,.52,0)),.129,.047,0x644934,5)
 for(let i=0;i<9;i++){
  const a=i*2.399+r()*.56,b=i<4?fork:crown
  const mid=add(b,aim(a-.295,.73*k,.823+r()*.78)),span=(i<6?.76:.453)+.59*r(),elbow=add(mid,aim(a,span*k,.317+r()*.53))
  m.branch(b,mid,.091,.067,0x5d412e)
  m.branch(mid,elbow,.069,.036,0x745734)
  for(let j=0;j<3;j++){
   const u=a+.867*(j-1),edge=add(elbow,aim(u,.364+.358*r(),j===1?.235:-.159))
   m.branch(elbow,edge,.037,.017,0x71613c,4)
   const spread=(i+j)%2===0?.91:1.074
   for(let l=-2;l<=2;l++){
    const q=u+l*.568,drop=min(edge[1]-.816,spread*(1.883+1.572*r())),reach=.301+.394*r()
    const c=pick(r,tone),offset=r()*tau
    const p=t=>{
     const axis=aim(q,reach*(1-(1-t)**5),.087*sin(PI*t)-drop*t**1.617)
     axis[0]+=.119*t*t+.086*t*sin(t*6+offset)
     return add(edge,axis)
    }
    const width=.046+r()*.042
    const rail=t=>aim(-rot-.43+.56*sin(offset+t),width*(.787+.57*sin(PI*t)-.456*t),0)
    for(let h=0;h<6;h++){
     const f=h/6,t=(h+1)/6,A=p(f),Z=p(t),F=rail(f),G=rail(t)
     m.face([add(A,F),add(A,F,-1),add(Z,G,-1),add(Z,G)],shade(c,.83+t*.228),[f,f,t,t])
     if(d&&h)for(let side of (h%2?[1,-1]:[-1])){
      const l=q+side*1.51,w=.052+.103*e(),twig=aim(l,w,-.156-.107*e()),pt=add(Z,twig,.49)
      const spread=aim(-rot+.284*sin(5*t+offset),.029+.018*e(),0)
      d.face([Z,add(pt,spread),add(Z,twig),add(pt,spread,-1)],pick(e,tone),t)
     }
    }
   }
  }
 }
 for(let j=0;j<6;j++){
  const p=add(base,aim(j*2.4,.524,.109))
  m.head(p,.216,.162,.207,pick(r,moss),r)
  if(d)for(let i=0;i<6;i++)blade(d,p,i*2.399,.318*e()+.112,.272,.046,pick(e,fern),.39)
 }
}
// 石扇汀步. The inner courses are flush paving at the terrain datum. The
// freestanding seat is beyond the last walkable disc and faces the lake.
function terrace(m,d){
 const X=67,Z=-7.14,axis=.478
 const p=(r,a,h=0)=>[X+r*cos(a),h,Z-r*sin(a)],rng=random(942)
 const slate=[0x9c9e96,0xa9a998,0xb3b1a2,0xb7b2a3,0xacac9a]
 const rings=[1.539,2.093,2.726,3.364,4.055,4.736,5.497,5.876]
 for(let i=0;i<rings.length-1;i++){
  const r=rings[i]+.013,R=rings[i+1]-.013,n=[3,4,5,6,7,8,10][i]
  const h=.588,L=axis-h,gap=.012/r
  for(let j=0;j<n;j++){
   const a=L+2*h*j/n+gap,b=L+2*h*(j+1)/n-gap
   m.face([p(r,a),p(R,a),p(R,b),p(r,b)],i===6||i===0?0x848a81:pick(rng,slate))
  }
 }
 const f=(u,y,v)=>[71.028+.803*u+.596*v,y,-9.393-.596*u+.803*v]
 // Four proud edges of the bench slab, two recessed feet and a carved rail.
 function slab(cx,y,z,w,h,b,tint,cut=.05){
  const edge=[[w-cut,b],[-w+cut,b],[-w,b-cut],[-w,-b+cut],[-w+cut,-b],[w-cut,-b],[w,-b+cut],[w,b-cut]]
  const ring=(Y,k)=>edge.map(([x,v])=>f(cx+x*k,Y,z+v*k))
  const bottom=ring(y,1),top=ring(y+h-.024,1),lip=ring(y+h,.979)
  for(let i=0;i<8;i++){
   const j=(i+1)%8
   m.face([bottom[i],bottom[j],top[j],top[i]],shade(tint,i%2?.76:.877))
   m.face([top[i],top[j],lip[j],lip[i]],shade(tint,1.05))
  }
  m.face(lip.reverse(),tint)
 }
 for(const x of [-.948,.948]){
  slab(x,0,0,.227,.131,.432,0x7a8376)
  slab(x,.131,0,.156,.428,.321,0x919286)
  slab(x,.559,0,.231,.112,.366,0xa09a88)
 }
 slab(0,.671,0,1.482,.191,.434,0xc4c0ac,.116)
 if(d)for(const x of [-1.21,-.592,-.034,.676,1.048]){
  const a=f(x,.865,.133),b=add(a,[.078,.004,-.058])
  d.face([a,b,add(b,[-.027,.001,.049])],0xf7ced0)
 }
}
const south={
 title:'湖尾 · 柳汀',mid:[72,-9],u:12,v:11,
 trees:[[0,75.213,-9.785,.771,178]],
 willows:[[74.366,-14.839,.912,378]],landings:[[]],
 rocks:[],
 shrubs:[[72.447,-4.674,.715,510,pinkBell],[76.374,-11.711,.674,672],[76.384,-16.882,.665,104,cream],
         [70.666,-3.428,.631,811,ivory],[71.948,-12.375,.577,442,azalea]],
 flowers:[[73.738,-11.681,.537,550,iris],[70.44,-5.315,.407,355,cream],[72.621,-13.356,.537,411,iris],
          [74.651,-17.156,.537,992,cream],[69.125,-3.336,.478,788,iris]]
}
// 苏堤春晓 · 卵石拼花。Flush with the footpath, with a deliberate grass
// margin before the embankment. No new walkable or drivable bridge.
function lakesideFan(m){
 const r=random(63809),cx=22.974,cz=-14.094,L=.992191,N=.124721
 const p=(a,q)=>[cx+q*(L*cos(a)+N*sin(a)),0,cz+q*(-N*cos(a)+L*sin(a))]
 const radius=a=>1/hypot(cos(a)/1.454,sin(a)/2.466)
 const point=(a,t)=>p(a,.961+t*(radius(a)-.961))
 const grey=[0xb4b6a9,0xaeb1a1,0xb3b2a7,0xb6b6aa,0xbbb6aa,0xbfc0b0]
 const dark=[0x737f76,0x7a887d,0x727f79,0x838d7d]
 const amber=[0xbdae75,0xe4c47a,0xc59863,0xdaac50]
 const ivory=[0xe0dec7,0xe2e2c9,0xe1d9c0,0xdad5c7,0xc9cabc]
 // A narrow cobble line and staggered outer courses.
 for(const [lo,hi,n,f,colors] of [[.006,.407,15,.12,grey],[.407,.80,20,.28,grey],[.8,.897,28,.14,dark],[.897,1,28,.14,ivory]]){
  for(let j=0;j<n;j++){
   const a=(j+f)*tau/n+.0041,b=(j+f+1)*tau/n-.0041
   const q=pick(r,colors),h=(a+b)*.5
   for(const [a0,a1] of [[a,h],[h,b]]){
    const d=.0051/(radius(a0)-.961),D=.0051/(radius(a1)-.961)
    m.face([point(a0,lo+d),point(a1,lo+D),point(a1,hi-D),point(a0,hi-d)],q)
   }
  }
 }
 // Five curved petals and ochre stamens in a grey-green stone field.
 const lobe=a=>.287+.47*Math.pow(.5+.5*cos(5*a-1.21),.461)
 for(let j=0;j<60;j++){
  const a=j*tau/60+.004,b=(j+1)*tau/60-.004,h=(a+b)*.5
  const x=lobe(a),y=lobe(b),e=j%12
  const q=(i,t)=>p(i,t*(lobe(i)-.137)+.137)
  m.face([q(a,.02),q(b,.02),q(b,.97),q(a,.97)],e===2||e===3?0xd0cbb9:pick(r,ivory))
  m.face([p(a,x),p(b,y),p(b,.836),p(a,.836)],pick(r,dark))
  m.face([p(a,.843),p(b,.843),p(b,.907),p(a,.907)],j%3===0?0xc1b58d:0xc6b893)
  m.face([p(a,.917),p(b,.917),p(b,.96),p(a,.96)],pick(r,dark))
 }
 for(let j=0;j<10;j++)m.face([[cx,0,cz],p(j*tau/10,.13),p((j+1)*tau/10,.13)],pick(r,amber))
}
// A low, weathered waystone at the side of the landing. The plane of
// the two carved characters follows the slope of its dressed front.
function lakesideStone(m,d){
 const x=22.144,z=-18.334,c=cos(.475),s=sin(.475),r=random(64211)
 const v=(u,y,w)=>[x+.912*c*u+s*w,y,z-.912*s*u+c*w]
 const p=(u,y,w=0)=>v(u,y,.315-.092*y+w)
 const rim=[[-.903,-.092],[.807,-.092],[.892,.287],[.786,1.153],[.537,1.361],[.052,1.423],[-.307,1.488],[-.728,1.325],[-.86,.925]]
 const rings=rim.map(([a,h])=>[
   p(a,h),p(a*(1.036+r()*.082),h*(1.036+.039*r()),-.086-.04*r()),
   p(a*(.822+.16*r()),h*(.929+.139*r()),-.456-.145*r()),p(a*.737,h*.877,-.721)])
 const court=p(-.097,.736),back=p(.146,.73,-.769)
 for(let j=0;j<rings.length;j++){
  const u=rings[j],w=rings[(j+1)%rings.length]
  m.face([court,u[0],w[0]],0xbab3a0)
  m.face([back,w[3],u[3]],0x83846f)
  for(let i=0;i<3;i++){
   const y=(u[i][1]+w[i][1])*.5
   const hue=i===0?(y>1.21?0xc8c7ae:0x9f9f90):i===1?(y>1.304?0x9a9e77:0x8c8b78):0x666e5f
   m.face([u[i],u[i+1],w[i+1],w[i]],shade(hue,.923+.126*r()))
  }
 }
 // Small split bedding planes, lichen and sedge rooted around its foot.
 for(const [u,h,t,w,dy] of [[-.77,.15,.27,.329,.304],[.74,.137,.243,.298,.223],[-.511,.065,.428,.238,.176],[.955,.054,.138,.142,.126],[.33,.052,.387,.164,.121]]){
  const a=v(u,h,t)
  m.head(a,w,dy,w*.76,pick(r,[0x838775,0x929781,0x757e70,0x7d8373]),r,0,7)
  if(!d)continue
  for(let j=0;j<4;j++)d.head(add(a,aim(1.33*j,w*.37,dy*.508)),w*.305,w*.221,w*.336,pick(r,moss),r,0,5)
 }
 for(let i=0;i<13;i++){
  const a=2.399*i,b=[-.806,.725,.917][i%3]+.071*cos(a)
  const v0=v(b,-.023,.426+.053*sin(a))
  for(let j=0;j<3;j++)blade(m,v0,j*2.396+a,.22+.276*r(),.083+.174*r(),.049,pick(r,fern),.39)
 }
 // Hand-lettered seal script, dark cinnabar, in the face's own axes.
 // Every stroke is a tapering strip rather than a separate texture.
 const line=(seq,width=.044,ink=0x8d3421)=>{
  for(let i=1;i<seq.length;i++){
   const [a,b]=seq[i-1],[A,B]=seq[i],dx=A-a,dy=B-b,t=width/hypot(dx,dy)
   const u=.49*t*dy,w=-.49*t*dx
   const g=i===seq.length-1?.74:1.01
   m.face([p(a+u,b+w,.004),p(A+u*g,B+w*g,.004),p(A-u*g,B-w*g,.004),p(a-u,b-w,.004)],ink)
  }
 }
 // 苏
 line([[-.651,1.077],[-.063,1.109]],.056)
 line([[-.518,1.203],[-.491,.989]],.057)
 line([[-.247,1.213],[-.288,.983]],.055)
 line([[-.599,.892],[-.242,.913],[-.269,.597],[-.325,.535],[-.392,.598]],.061)
 line([[-.396,.989],[-.422,.826],[-.493,.667],[-.625,.552]],.057)
 line([[-.55,.815],[-.655,.672]],.05)
 line([[-.172,.836],[-.067,.678]],.056)
 // 堤
 line([[.038,.954],[.209,.969]],.046)
 line([[.123,1.149],[.123,.719]],.051)
 line([[.027,.665],[.205,.747]],.057)
 line([[.285,.951],[.282,1.151],[.571,1.159],[.56,.949],[.285,.951]],.046)
 line([[.292,1.05],[.567,1.063]],.04)
 line([[.202,.854],[.651,.876]],.049)
 line([[.427,.865],[.434,.619]],.049)
 line([[.427,.748],[.579,.767]],.041)
 line([[.315,.781],[.265,.653],[.173,.549]],.049)
 line([[.282,.697],[.4,.604],[.513,.569],[.68,.578]],.052)
 m.face([p(.629,.382,.004),p(.716,.382,.004),p(.716,.501,.004),p(.629,.501,.004)],0xb34827)
 if(!d)return
 for(let j=0;j<56;j++){
  let u=-.762+1.476*r(),h=.205+.202*r()
  if(j%3===0){u=-.472+.86*r();h=1.235+.082*r()}
  const w=.011+.041*r()
  d.face([p(u,h,.003),p(u+w,h+.013,.003),p(u+w*.47,h+.021,.003)],pick(r,[0x969580,0xd5ceb6,0xaeac91]))
 }
}

const shallows={
 title:'曲汀 · 溪荪',mid:[26.3,-13.3],u:12.6,v:11,
 fans:[[]],markers:[[22.144,-18.334,1]],
 trees:[],rocks:[],
 shrubs:[[22.09,-20.261,.592,148,cream],[21.961,-22.26,.411,647],[22.171,-23.71,.437,171,ivory],
         [19.075,-4.707,.22,457,cream],[28.679,-8.271,.149,471,pinkBell],[30.682,-7.147,.37,113,pinkBell],[32.178,-6.595,.316,117]],
 flowers:[[21.913,-17.139,.253,315,iris],[23.292,-17.426,.362,616,cream],[22.779,-19.454,.369,391,iris],
          [22.286,-21.235,.328,251,iris],[21.572,-21.414,.198,187,cream],[22.181,-22.99,.298,686,ivory],
          [19.267,-5.587,.18,447,iris],[18.426,-3.38,.237,713,ivory],[28.001,-8.917,.145,212,iris],[29.506,-7.635,.33,974,iris],[30.015,-7.497,.272,671,cream],[31.531,-6.843,.27,590,iris],[33.172,-6.181,.333,708,iris],[33.816,-5.941,.315,318,cream]]
}

function grounding(){
 const ps=[],cs=[],ix=[]
 for(const group of [north,east,south,shallows]){
  for(const [family,w,h,alpha] of [['trees',1.79,1.61,.41],['rocks',1.93,1.57,.35],['shrubs',1.64,1.45,.32],['flowers',1.48,1.41,.215],['willows',1.61,1.55,.399],['markers',1.353,1.071,.45]]){
   for(const plot of group[family]||[]){
    const [x,z,k]=family==='trees'?plot.slice(1):plot
    const start=ps.length/3
    ps.push(x,.006,z);cs.push(.021,.043,.011,alpha)
    for(let j=0;j<12;j++){
     const a=j*tau/12
     ps.push(x+w*k*cos(a),.006,z+h*k*sin(a));cs.push(.021,.043,.011,0)
     ix.push(start,start+1+(j+1)%12,start+1+j)
    }
   }
  }
 }
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(ps,3));g.setAttribute('color',new T.Float32BufferAttribute(cs,4));g.setIndex(ix)
 const mat=new T.MeshBasicMaterial({vertexColors:true,side:T.FrontSide,transparent:true,depthWrite:false})
 const m=new T.Mesh(g,mat);m.name='湖岸 · 树根与石脚';m.renderOrder=-1
 return m
}
function compose(zone,detail){
 const stock=B.Scenery?.take(zone.title+detail,paint,depth)
 if(stock){
  if(!zone.base){
   zone.base=stock[0]
   if(zone===south||zone===shallows)zone.base.renderOrder=1
   root.add(zone.base)
  }
  if(detail){zone.detail=stock[1];root.add(zone.detail)}
  return
 }
 const m=new Grove(),d=detail?new Grove():null
 for(const [key,fn] of [['trees',tree],['rocks',scholar],['shrubs',shrubs],['flowers',flowers],['willows',willow],['landings',terrace],['fans',lakesideFan],['markers',lakesideStone]]){
  const plots=zone[key]||[]
  for(let i=0;i<plots.length;i++){
   const prev=d?.i.length
   m.part(key+i,()=>fn(m,d,plots[i]))
   if(d)d.ranges.push([key+i,prev,d.i.length])
  }
 }
 if(!zone.base){zone.base=m.finish(zone.title,true);if(zone===south||zone===shallows)zone.base.renderOrder=1;root.add(zone.base)}
 if(d){zone.detail=d.finish(zone.title+' · 花信',false);root.add(zone.detail)}
}
function init(v){
 if(root||!v?.town)return
 view=v;root=new T.Group();root.name='杭州 · 湖岸花境';root.visible=false
 paint=material();root.add(grounding());view.town.add(root)
}
function update(dt=0,player=B.player){
 if(!root)return
 const s=B.state||{},o=B.settings||{},mid=view.mid||player
 if(!mid||s.opening){root.visible=false;return}
 const w=view.w||45,h=view.h||27,top=view.camera?.top??h*.5,bottom=view.camera?.bottom??-h*.5
 const lite=o.quality==='low'||o.quality==='auto'&&view.quality===0
 const k=B.Climate?.sunOffset,f=k&&view.sun?.intensity>0?9/max(1,k.y-1):0
 const du=f?-(C*k.x-S*k.z)*f:0,dv=f?.559193*(S*k.x+C*k.z)*f:0
 let visible=false
 root.children[0].visible=w<141
 for(const z of [north,east,south,shallows]){
  const dx=z.mid[0]-mid.x,dz=z.mid[1]-mid.z,ux=C*dx-S*dz,vy=-.559193*(S*dx+C*dz)+2.7
  const show=abs(ux+du*.5)<w*.5+z.u+abs(du)*.5&&
   vy+min(0,dv)<top+z.v+3.5&&vy+max(0,dv)>bottom-z.v
  if(!show){if(z.base)z.base.visible=false;if(z.detail)z.detail.visible=false;continue}
  const fine=w<(lite?37:view.mobile?57:98)*(z.detail?.visible?1.11:1)
  if(!z.base||fine&&!z.detail)compose(z,fine)
  if(!root.visible||!z.base.visible)view.relight?.()
  z.base.visible=visible=true
  if(z.detail)z.detail.visible=fine
 }
 root.visible=visible
 if(!visible||o.reduced||s.paused)return
 clock+=max(0,min(.16,dt))
 const a=B.Currents?.wind?.(42,-43,4,wind)
 drift.value.set(clock,a?.x??.51,a?.z??.28,B.Climate?.rain||0)
}
if(B.jobs){
 B.jobs.garden=post=>{
  root=new T.Group()
  for(const detail of [false,true])for(const zone of [north,east,south,shallows]){
   zone.base=null
   compose(zone,detail)
   post(zone.title+detail,detail?[zone.base,zone.detail]:[zone.base])
  }
 }
 return
}
B.Scenery?.add(gardenScene)
function queueView(){
 if(!root||B.Scenery?.stats.status!=='ready')return true
 for(const z of [north,east,south,shallows])if(!z.base){
  compose(z,false);z.base.visible=false;return false
 }
 return true
}
B.WestGarden={init,update,queueView}
})()
