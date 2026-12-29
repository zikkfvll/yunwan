/* 曲院荷风 · One small clump in the sheltered pocket east of 柳岸石凳.
   The drifting barge passes on the lake side. H13 casts west, away from the pads. */
(()=>{
'use strict'
if(!window.ModelKit||!window.Bay)return
const {T,V,make,random}=ModelKit,{state:S,settings:O,smooth}=Bay
const {sin,cos,max,min,hypot,PI,abs,floor,pow}=Math,tau=PI*2
const sea=-.837,origin=V(76.16,sea,73.94),rand=random(76167338)
const pads=[
 // x, z, radius, petiole height above water, turn
 [74.171,73.55,.406,.068,.61],[74.434,74.47,.388,.048,1.69],
 [75.34,73.335,.527,.155,4.32],[75.52,74.598,.451,.068,3.71],
 [76.36,73.80,.455,.271,2.76],[76.59,74.95,.439,.072,.49],
 [77.68,74.53,.579,.153,5.59],[77.084,73.416,.274,.053,5.03],
 [78.684,73.674,.469,.055,2.31],[79.45,73.21,.347,.097,4.77]
].map(([x,z,r,h,a])=>({x:x-origin.x,z:z-origin.z,r,h,a}))
const flowers=[
 {x:75.074-origin.x,z:74.03-origin.z,r:.465,h:.973,turn:.41},
 {x:77.57-origin.x,z:73.48-origin.z,r:.402,h:.883,turn:1.93},
 {x:76.51-origin.x,z:73.088-origin.z,r:.264,h:1.073,turn:1.27,bud:true}
]
const pod=V(78.57-origin.x,.853,74.70-origin.z)
const ink=(a,b,t)=>new T.Color(a).lerp(new T.Color(b),max(0,min(1,t)))
const lambert=()=>new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
const blades=lambert(),blossom=lambert()
let view,root,openForm,closedForm,display,dew,reflection,insect,wing=[],ripples=[]
let lastOpen=-1,time=0,shown=false
// A pair of opposite icosahedron vertices. Align the lower one to the leaf.
const beadSeats=[],beadAxis=V(1,(1+Math.sqrt(5))/2,0).normalize()
function blade(m,d,i){
 const {x,z,h,r,a}=d,n=30
 const base=[0x3f8873,0x6d9f49,0x458667,0x65965c,0x7ca04d][i%5]
 const shade=ink(base,0x164755,.379),light=ink(base,0xc9db72,.464)
 // Lotus leaves are peltate. The veins radiate from the central attachment,
 // and the rim lifts in small scallops without a water-lily cutout.
 const rings=[.0,.154,.505,.846,1.]
 const pt=(s,j)=>{
  const b=tau*j/n+a
  const w=r*s*(1+.027*sin(5*b-a)+.013*sin(9*b))
  const y=h+r*(.073*s+.166*s*s+s*s*.124*sin(3*b+a)+.035*s*sin(2*b)+.073*s**5*cos(6*b))
  return [x+w*cos(b),y,z+.95*w*sin(b)]
 }
 const vertices=rings.map(s=>Array.from({length:n},(_,j)=>pt(s,j)))
 const vein=(p,q,w)=>[p[0]*(1-w)+q[0]*w,p[1]*(1-w)+q[1]*w+.003,p[2]*(1-w)+q[2]*w]
 for(let j=0;j<n;j++){
  const k=(j+1)%n
  for(let l=0;l<4;l++){
   const u=vertices[l],v=vertices[l+1],t=.146+.171*l+.119*sin(j*1.687+a)
   const dye=ink(shade,light,t)
   if(l===0)m.face([u[j],v[k],v[j]],dye)
   else m.face([u[j],u[k],v[k],v[j]],dye)
   if(l&&j%2===0){
    const width=.136-.031*l
    m.face([vein(u[j],u[k],0),vein(u[j],u[k],width*1.44),vein(v[j],v[k],width),vein(v[j],v[k],0)],ink(dye,0xdce48e,.423))
   }
  }
 }
 m.cyl(x,h+.005,z,.044,.014,'#b9ca65',8,.762)
 m.rod([x-.033,-.114,z+.026],[x,h,z],.021,'#496849',6,.77)
 // A bead rests on a real facet. Use its outward normal, also on curled leaves.
 for(let j=0;j<(r>.4?4:2);j++){
  const k=(floor(7.36*i)+7*j)%n,l=1+(j%2)
  const u=V(...vertices[l][k]),v=V(...vertices[l+1][(k+1)%n]),w=V(...vertices[l+1][k])
  const axis=v.clone().sub(u).cross(w.clone().sub(u)).normalize()
  const size=(j===0?.037:.021)+.008*rand()
  const center=u.add(v).add(w).multiplyScalar(1/3).addScaledVector(axis,size)
  beadSeats.push({center,size,rotation:new T.Quaternion().setFromUnitVectors(beadAxis,axis)})
 }
}
function stems(m){
 for(const f of flowers){
  const {x,z,h,r,bud}=f
  m.tube([[x-.046,-.09,z+.025],[x+.055,h*.52,z+.018],[x,h,z]],.021,'#50744b',8)
  // The cone supports the three whorls at their actual attachment radii.
  m.cyl(x,h-.041*r,z,.086*r,.082*r,'#568245',24,2.891)
  if(!bud)m.cyl(x,h+.063*r,z,.248*r,.126*r,'#b18336',24,.646)
  m.cyl(x,h+.031,z,r*.108,.111,'#698640',9,1.48)
  if(bud)continue
  m.cyl(x,h+.129*r,z,.089*r,.203*r,'#f0b92f',11,1.61)
  for(let j=0;j<13;j++){
   const a=tau*j/13,q=.196*r
   const end=[x+q*cos(a),h+r*(.26+.052*sin(j*2.69)),z+q*sin(a)]
   m.rod([x,h+.038,z],end,.0078,'#f9ba45',4,.72)
   m.gem(...end,.019,.023,.018,j%3?'#ffe588':'#f39642')
  }
 }
 const {x,y,z}=pod
 m.tube([[x+.102,-.061,z-.067],[x-.031,y*.46,z+.041],[x,y-.151,z]],.019,'#608046',8)
 m.cyl(x,y-.099,z,.063,.198,'#8f9a39',13,2.79)
 m.cyl(x,y-.007,z,.179,.014,'#bcc455',13,.98)
 for(let j=0;j<8;j++){
  const q=j?j*tau/7:0,k=j?.129:0,px=x+k*cos(q),pz=z+k*sin(q)
  m.cyl(px,y+.003,pz,.029,.006,'#545c31',7)
  m.gem(px,y+.01,pz,.019,.023,.019,'#81782e')
 }
}
function petals(open){
 const pos=[],ix=[],color=[]
 for(const f of flowers){
  const {x,z,r,h,turn,bud}=f
  const layers=bud?1:3
  for(let layer=0;layer<layers;layer++){
   const n=bud?6:10-2*layer,bloom=bud?.07:open
   for(let i=0;i<n;i++){
    const az=turn+tau*(i+.492*layer)/n,bias=.025*sin(3.828*i+.82*layer)
    const base=pos.length/3
    for(let v=0;v<=6;v++){
     const t=v/6,bend=sin(PI*t),width=.049+.928*pow(bend,.659)
     for(let u=0;u<=4;u++){
      const q=(u-2)*.5,b=az+q*width*PI/n
      const fan=.213+.11*layer
      const foot=.247-layer*.029
      const closed=foot+(.239-.019*layer)*bend-.139*t
      const reach=foot+(1-.208*layer+bias-foot)*pow(t,.816)
      const out=closed*(1-bloom)+bloom*reach
      const tall=(1.056-.093*layer+.42*bias)*(1-bloom)+(.417+fan+bias)*bloom
      const y=t*tall+bend*(.043*q*q-.052*bloom)+layer*.042
      pos.push(x+r*out*cos(b),h+r*y,z+r*out*sin(b))
      const pink=ink(0xffeedb,layer===2?0xffcac9:0xffb4c8,t*.86+.12*q*q)
      const edge=ink(pink,0xda406b,(.43+.28*q*q)*smooth(.63,1,t))
      const c=bud?ink(edge,0x75a15e,.81*(1-smooth(.03,.643,t))):edge
      color.push(c.r,c.g,c.b)
      if(v&&u){
       const k=base+v*5+u
       ix.push(k-6,k-1,k,k-6,k,k-5)
      }
     }
    }
   }
  }
 }
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
 g.setAttribute('color',new T.Float32BufferAttribute(color,3))
 g.setIndex(ix);g.computeVertexNormals();return g
}
// Keep only a contact ring under leaves floating on the surface. The
// elevated petals, pods and stems now use their own geometry in the sun map.
function shade(){
 const points=[],rgba=[],indices=[]
 for(const {x,z,r,h} of pads){
  const weight=1-smooth(.04,.32,h)
  const k=points.length/3,n=18
  points.push(x,.006,z);rgba.push(.013,.061,.046,.69*weight)
  for(let i=0;i<n;i++){
   const a=i*tau/n,u=cos(a)*r,v=sin(a)*r*.94
   points.push(x+.91*u,.006,z+.91*v,x+1.285*u,.006,z+1.285*v)
   rgba.push(.021,.066,.057,.389*weight,.035,.093,.071,0)
   const p=k+1+i*2,q=k+1+2*((i+1)%n)
   indices.push(k,q,p,p,q,q+1,p,q+1,p+1)
  }
 }
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(points,3));g.setAttribute('color',new T.Float32BufferAttribute(rgba,4));g.setIndex(indices)
 const m=new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,side:T.DoubleSide})
 m.forceSinglePass=true
 const o=new T.Mesh(g,m);o.name='荷影';o.renderOrder=4;return o
}
function plants(){
 Bay.Climate?.accent?.(blades)
 Bay.Climate?.accent?.(blossom,'foliage','1.')
 root.add(make('莲蓬和卷边荷叶',m=>m.using(blades,()=>{pads.forEach((d,i)=>blade(m,d,i));stems(m)}),true))
 openForm=petals(1);closedForm=petals(0)
 display=new T.Mesh(openForm,blossom)
 display.castShadow=display.receiveShadow=true
 display.name='晨开暮合 · 两朵花和一支新苞'
 openForm.morphAttributes.position=[closedForm.attributes.position]
 openForm.morphAttributes.normal=[closedForm.attributes.normal]
 display.updateMorphTargets()
 reflection=shade();root.add(display,reflection)
 const glass=new T.MeshPhongMaterial({color:0xc5f6fc,specular:0xffffff,shininess:101,transparent:true,depthWrite:false})
 Bay.Climate?.accent?.(glass)
 dew=make('叶心滚珠',m=>m.using(glass,()=>{
  for(const {center,size,rotation} of beadSeats)m.gem(center.x,center.y,center.z,size,size,size,'#dff9ff',0,rotation)
 }),false)
 dew.children[0].renderOrder=6;dew.visible=false;root.add(dew)
}
// The abdomen has nine segments. Local +Z looks forward. In flight the last
// segment is the anchor for the dip. At rest the tarsi meet the seed head.
const tip=V(0,-.023,-.331),tail=V(),tipRadius=.014
const climbPitch=.047,approachPitch=.139,dipPitch=.545
const kneeX=.078,kneeDrop=.033,footX=.051,footDrop=.073,footRadius=.004
// The outside edge of each angled leg touches the level seed head.
const footEdge=footRadius*(kneeX-footX)/hypot(kneeX-footX,footDrop-kneeDrop)
const rest=V(pod.x,pod.y+footDrop+footEdge,pod.z)
const dabs=[
 {start:3.744,x:75.426-origin.x,z:75.676-origin.z},
 {start:4.566,x:75.164-origin.x,z:75.606-origin.z}
]
const rate=15.932
function dragonfly(){
 insect=make('一只红蜻蜓',m=>m.using(blades,()=>{
  const black='#402d29'
  m.ball(0,.004,.047,.039,.041,.068,'#d95b38',7)
  m.ball(0,.021,.119,.046,.034,.031,'#623c2c',7)
  for(const side of [-1,1]){
   m.gem(side*.033,.025,.133,.026,.025,.025,'#3f7e71',1)
   m.gem(side*.043,.043,.142,.011,.007,.012,'#ffe7ad')
   for(let j=0;j<3;j++){
    const z=-.043+.054*j
    const knee=[side*kneeX,-kneeDrop,z]
    m.rod([side*.02,0,.031+j*.015],knee,.0048,black,4)
    m.rod(knee,[side*footX,-footDrop,z],footRadius,black,4)
   }
  }
  for(let i=0;i<9;i++){
   const p=i/9,q=(i+1)/9,r=.021-.008*p
   m.rod([0,tip.y*p,tip.z*p],[0,tip.y*q,tip.z*q],r,i%3?'#eb5934':'#9d3623',6,.91)
  }
  // Align a pole of the faceted tail with the surface at full dip.
  m.ball(tip.x,tip.y,tip.z,tipRadius,tipRadius,tipRadius,black,7,[climbPitch+approachPitch+dipPitch,0,0])
 }),false)
 root.add(insect)
 const film=new T.MeshPhongMaterial({vertexColors:true,transparent:true,opacity:.58,shininess:79,
  specular:0xe5fcff,side:T.DoubleSide,depthWrite:false})
 film.forceSinglePass=true
 Bay.Climate?.accent?.(film)
 for(const s of [-1,1]){
  const o=make('薄翅',m=>m.using(film,()=>{
   for(let j=0;j<2;j++){
    const z=.09-.073*j,edge=j?.381:.411,shift=j?-.084:.044
    const start=[0,0,z],elbow=[s*edge*.53,.016,z+.03+shift*.5]
    const end=[s*edge,.008,z+shift],side=[s*edge*.71,.014,z+shift-.032]
    const inner=[s*edge*.279,.009,z+(j?-.074:-.031)]
    m.face([start,elbow,end,side,inner],'#c6e8df')
    m.rod(start,elbow,.0047,'#a78551',4,.67)
    m.rod(elbow,end,.0031,'#675b4b',4)
    m.rod(start,side,.0036,'#f8ead2',4,.66)
    m.gem(s*edge*.817,.011,z+shift*.81,.027,.005,.009,'#773624')
   }
  }),false)
  o.position.set(s*.033,.02,0);o.children[0].renderOrder=8
  insect.add(o);wing.push(o)
 }
 for(let i=0;i<2;i++){
  const o=new T.Mesh(new T.RingGeometry(.904,1,32),new T.MeshBasicMaterial({color:0xcef9fc,transparent:true,depthWrite:false}))
  o.name='点水 · 第'+(i+1)+'圈';o.rotation.x=-PI/2;o.visible=false;o.renderOrder=6
  root.add(o);ripples.push(o)
 }
}
function flight(dt,dry,night,reduced){
 const quiet=reduced||!dry||night>.58
 if(!shown){time=quiet?10.6:.156;shown=true}
 if(reduced)time=10.6
 else if(!quiet||time<9.68)time=(time+dt*(quiet?1.394:1))%rate
 const t=time,lift=smooth(.197,.94,t)*(1-smooth(8.743,9.55,t))
 const reach=smooth(.593,3.13,t)*(1-smooth(5.341,8.975,t))
 const flutter=smooth(.027,.403,t)*(1-smooth(9.339,9.665,t))
 const approach=smooth(2.637,3.52,t)*(1-smooth(4.876,5.803,t))
 const tipOver=smooth(3.935,4.467,t),turn=smooth(.778,2.548,t)*(1-smooth(5.537,6.791,t))
 let touch=0
 for(let i=0;i<dabs.length;i++){
  const d=dabs[i],age=t-d.start,wave=ripples[i]
  touch=max(touch,smooth(-.319,0,age)*(1-smooth(max(dt,.057),.355,age)))
  wave.visible=age>=0&&age<.954&&dry&&!reduced
  if(wave.visible){
   wave.position.set(d.x,.011,d.z);wave.scale.setScalar(.047+.597*age)
   wave.material.opacity=.735*(1-smooth(.03,.925,age))
  }
 }
 const pitch=-climbPitch*lift-approachPitch*approach-dipPitch*touch
 const heading=1.96+2.538*turn+.261*sin(4.6*t)*lift*(1-approach)
 const bank=.177*sin(t*3.5)*lift*(1-approach)
 insect.rotation.set(pitch,heading,bank,'YXZ')
 tail.copy(tip).applyEuler(insect.rotation)
 const x=dabs[0].x+(dabs[1].x-dabs[0].x)*tipOver
 const z=dabs[0].z+(dabs[1].z-dabs[0].z)*tipOver
 const arc=sin(PI*reach)
 const y=rest.y+lift*(.768+.159*sin(3.808*t))
 const up=y+approach*(.588-y)
 insect.position.set(
  rest.x+(x-tail.x-rest.x)*reach+.492*arc*sin(3.288*t),
  up+(tipRadius-tail.y-up)*touch,
  rest.z+(z-tail.z-rest.z)*reach+(t<5.?-.891:.197)*arc
 )
 const tilt=.145+.363*sin(2*PI*12.13*t)*flutter
 wing[0].rotation.z=-tilt;wing[1].rotation.z=tilt
}
function init(v){
 if(root||!v?.town)return
 view=v;root=new T.Group();root.name='杭州 · 曲院荷风';root.position.copy(origin)
 root.visible=false;v.town.add(root)
 plants();dragonfly()
}
function update(dt){
 if(!root)return
 const wasVisible=root.visible,dx=origin.x-view.mid.x,dz=origin.z-view.mid.z
 const horizontal=dx*.809017-dz*.587785,vertical=-.328685*dx-.452397*dz
 const top=view.camera?.top??view.h/2,bottom=view.camera?.bottom??-view.h/2
 root.visible=!S.opening&&abs(horizontal)<view.w*.5+4.58&&vertical>bottom-3.87&&vertical<top+3.73&&view.w<159
 if(!root.visible){shown=false;return}
 if(!wasVisible)view.relight?.()
 const sky=Bay.Climate?.uniforms?.ycSky?.value
 const night=sky?.x??0,rain=Bay.Climate?.rain??0
 const open=(1-smooth(.056,.833,night))*(1-.279*rain)*(1-.12*(sky?.z??0))
 if(abs(open-lastOpen)>.002){
  display.morphTargetInfluences[0]=1-open;lastOpen=open
 }
 const lite=O.quality==='low'||O.quality==='auto'&&view.quality===0||view.w>76
 dew.visible=!lite&&rain>.027
 if(dew.visible)dew.children[0].material.opacity=.813*rain
 reflection.material.opacity=.818-.392*night
 const detailed=view.w<91
 insect.visible=detailed
 if(detailed)flight(min(.14,max(0,dt)),rain<.238,night,O.reduced||lite)
 else for(const wave of ripples)wave.visible=false
}
Bay.Lotus={init,update}
})()
