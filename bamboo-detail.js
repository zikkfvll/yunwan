/* 安吉 · 筒车。The stream carries the immersed paddles east. Split culms at the
   bank receive water from the cups, well upstream of A06's drifting leaf. */
(()=>{
'use strict'
if(!window.ModelKit||!window.Bay)return
const {T,V,make,materials:{sheet}}=ModelKit,{state:S,settings:O,smooth}=Bay
const {sin,cos,abs,sqrt,min,max,floor,PI,atan2,hypot}=Math,TAU=2*PI
const X=-3.19,Y=.668,Z=72.69,yaw=.1391,sea=-.837-Y,gravity=19.62
const count=10,pitch=TAU/count,spin=.57,rim=1.65,angle=.84,uy=cos(angle),uz=-sin(angle)
const side=-.806,left=-.685,right=3.082,fall=.127,run=1.58
const honey='#d9954b',dark='#543222',teak='#90512b',split='#f6d486',pine='#416447',tea='#798844',knot='#492f23'
const lip=x=>.896-fall*x
const water=x=>lip(x)-.097
const fallTime=(y,v)=> (v+sqrt(v*v+2*gravity*y))/gravity
const toSea=fallTime(water(right)-sea,-run*fall),splash=right+run*toSea
const phaseStart=1.019,phaseEnd=1.473,initPhase=1.291
let view,root,rotor,waterwork,surface,moving=0,last=-1,inside=false

// Segmented bent-bamboo hoops. The central washer is bored through, so the
// wheel can turn independently of the iron axle at the centre of the trestle.
function hoop(m,r,R,w,z,n,lacquer,outer=teak,inner=dark){
 const point=(a,q,d)=>[q*cos(a),q*sin(a),z+d*w*.5]
 for(let j=0;j<n;j++){
  const a=TAU*j/n,b=TAU*(j+1)/n
  for(const d of [-1,1]){
   const pts=[point(a,r,d),point(a,R,d),point(b,R,d),point(b,r,d)]
   m.face(d>0?pts:pts.reverse(),lacquer)
  }
  for(const p of [r,R]){
   const pts=[point(a,p,-1),point(b,p,-1),point(b,p,1),point(a,p,1)]
   m.face(p===R?pts:pts.reverse(),p===R?outer:inner)
  }
 }
}
function cup(m,i){
 // The lip is a real open cylinder. Positive local Y points up the cut,
 // toward the bank. The blind end is a bamboo node.
 const rind=[tea,'#718540','#8d934a','#778c44','#78925a'][i%5]
 m.group(rim,-.152,-.166,[-angle,0,0],()=>{
  const at=(j,y,r)=>[r*cos(TAU*j/10),y,r*sin(TAU*j/10)]
  const band=(lo,hi,r,R,c,reverse=false)=>{
   for(let j=0;j<10;j++){
    const q=[at(j,lo,r),at(j,hi,R),at(j+1,hi,R),at(j+1,lo,r)]
    m.face(reverse?q.reverse():q,Array.isArray(c)?c[j%3]:c)
   }
  }
  band(0,.422,.099,.105,[rind,rind,'#a1a25a'])
  band(.422,.44,.105,.109,'#c9bb61')
  band(.44,.44,.109,.082,split)
  band(.045,.44,.079,.082,'#473720',true)
  m.cyl(0,.018,0,.099,.036,'#9d8142',10)
  band(.053,.079,.103,.106,'#c3a950')
  band(.098,.134,.107,.107,i===1?'#d75b2c':knot)
  band(.248,.269,.106,.106,'#65513a')
 })
}
function runner(){
 return make('筒车 · 十片桨与斜竹筒',m=>m.using(sheet,()=>{
  for(let i=0;i<count;i++){
   const a=pitch*i
   m.group(0,0,0,[0,0,a],()=>{
    for(const s of [-1,1]){
     const z=.137*s
     m.rod([.211,0,z],[1.582,0,z],.043,s<0?'#ad6b34':'#edb659',7,.883)
     m.rod([.545,0,z],[.575,0,z],.047,teak,7)
     m.rod([1.022,0,z],[1.057,0,z],.044,'#ad6732',7)
     m.box(1.529,0,.178*s,.079,.115,.037,knot)
    }
    // Narrow scoops leave most of the view through the spokes open.
    m.box(1.648,0,0,.338,.049,.394,i%3===0?'#b67642':'#9d5c32')
    m.box(1.819,0,0,.047,.059,.409,'#774325')
    m.box(1.66,0,.205,.327,.071,.035,i===1?'#ac3524':'#cf8944')
    for(const x of [1.567,1.736])m.box(x,0,.227,.032,.076,.018,'#68442d')
    m.box(1.514,0,-.198,.124,.066,.161,teak)
    cup(m,i)
   })
  }
  for(const s of [-1,1]){
    hoop(m,1.451,1.545,.065,.137*s,50,s===1?honey:teak,'#bd763b')
    hoop(m,1.276,1.309,.031,.14*s,40,'#f2c477',honey)
  }
  hoop(m,.108,.253,.411,0,20,teak,'#713e25')
  for(const s of [-1,1])hoop(m,.109,.229,.045,.228*s,20,'#c17235','#502d20')
  hoop(m,.111,.155,.023,.261,16,'#e9b451')
 }),false)
}
function gully(m){
 // One half of a culm, split lengthways. Light pith shows inside the cut.
 const bank=(x,r,a)=>[x,lip(x)-r*cos(a),side+r*sin(a)]
 for(let j=0;j<12;j++){
  const a=PI*(j/12-.5),b=a+PI/12
  for(const radius of [.151,.183]){
   const points=[bank(left,radius,a),bank(left,radius,b),bank(right,radius,b),bank(right,radius,a)]
   m.face(radius>.16?points.reverse():points,radius>.16?(j%3===0?'#81934a':'#698041'):(j%3?'#cd9e55':'#edc376'))
  }
  for(const x of [left,right])m.face([bank(x,.151,a),bank(x,.183,a),bank(x,.183,b),bank(x,.151,b)],split)
  for(const [x,colour] of [[-.562,tea],[-.029,dark],[.041,dark],[.783,'#999747'],[1.642,tea],[2.299,knot],[2.368,knot],[2.871,tea]]){
   m.face([bank(x-.022,.194,a),bank(x-.022,.194,b),bank(x+.022,.194,b),bank(x+.022,.194,a)],colour)
  }
 }
 for(const a of [-PI/2,PI/2])m.face([bank(left,.151,a),bank(left,.183,a),bank(right,.183,a),bank(right,.151,a)],split)
 m.face(Array.from({length:13},(_,i)=>bank(left,.151,PI*(i/12-.5))),'#967035')
}
function structure(){
 return make('筒车 · 竹槽与榫架',m=>m.using(sheet,()=>{
  const stake=(x,z,top,r)=>{
   const l=sea-.42
   m.cyl(x,(l+top)/2,z,r,top-l,'#754324',10,.89)
   m.cyl(x,sea+.041,z,r*1.025,.145,'#384036',10)
   for(const [dy,c] of [[.171,dark],[.121,'#be8851'],[.069,'#94643d']])m.cyl(x,top-dy,z,r*1.02,.049,c,10)
   m.cyl(x,top+.005,z,.878*r,.01,'#d39a58',10)
  }
  for(const z of [side,.41]){
   stake(0,z,z===side?.666:-.116,z===side?.165:.132)
   if(z!==side)for(const s of [-1,1]){
    m.rod([.612*s,sea-.32,z],[.063*s,-.421,z],.074,s<0?teak:'#955532',8,.832)
    m.rod([.526*s,sea-.091,z],[.466*s,sea+.065,z],.074,'#495040',8,.979)
   }
   m.box(0,-.141,z,.466,.109,.177,dark)
  }
  // A knee brace keeps the outlet entirely off the stones and reed bed.
  m.rod([.078,-.881,side],[2.331,lip(2.331)-.272,side],.066,'#835730',8,.886)
  m.rod([.085,.46,side],[1.206,-.264,side],.048,'#996430',7)
  for(const x of [0,2.331])m.box(x,lip(x)-.237,side,.152,.088,.447,'#724729',0,[0,0,-atan2(fall,1)])
  gully(m)
  // Fixed pin and waxed end cap. The bore remains clear of the pin.
  m.rod([0,0,-.491],[0,0,.597],.098,'#543e32',18)
  m.rod([0,0,-.842],[0,0,-.491],.098,'#573923',16)
  m.rod([0,0,.336],[0,0,.502],.136,'#412d23',12)
  m.rod([0,0,.502],[0,0,.615],.127,'#a9472b',12,.88)
  m.rod([0,0,.615],[0,0,.644],.068,'#e4b55c',9)
  // A small flax hitch with two loose ends on the non-rotating bearing.
  m.rod([.032,-.109,.535],[.097,-.277,.545],.021,'#b6351b',6)
  m.rod([.062,-.100,.537],[.158,-.197,.551],.019,'#dc5331',6)
  m.gem(.103,-.302,.545,.046,.068,.037,'#da5226')
 }))
}

// Carry the velocity of the rotating lip into free flight. Gravity is in
// scene units (two units per metre). Intersect the *sloping* trough surface.
const data={},open=.44*uy-.152
function pour(a,o=data){
 const u=sin(a),v=cos(a),ax=-uy*u,ay=uy*v,h=sqrt(1-ay*ay),d=.09*ay/h
 o.x=rim*v-open*u+d*ax;o.y=rim*u+open*v-.09*h;o.z=-.166+.44*uz+d*uz
 o.dx=-spin*o.y+1.31*ax;o.dy=spin*o.x-.068;o.dz=1.47*uz
 o.t=fallTime(o.y-water(o.x),o.dy+o.dx*fall)
 o.at=o.x+o.t*o.dx
 return o
}
// A cup travels to the left over the gully. Its first drops land downstream
// and the last ones further upstream. Tabulate their arrival at each section.
// The outlet never reacts to an upstream scoop before the water gets there.
const segments=21,period=192,waves=new Float32Array((segments+1)*period)
function fill(){
 const M=192
 for(let j=0;j<M;j++){
  const u=(j+.5)/M,a=phaseStart+(phaseEnd-phaseStart)*u,o=pour(a)
  const amount=sin(PI*u)
  for(let i=0;i<=segments;i++){
   const x=left+i*(right-left)/segments
   if(x<o.at)continue
   const k=(a+spin*(o.t+(x-o.at)/run))*period/pitch
   const n=floor(k),t=k-n
   waves[i*period+n%period]+=amount*(1-t)
   waves[i*period+(n+1)%period]+=amount*t
  }
 }
}
function volume(i,a){
 const k=(a/pitch+3)*period,n=floor(k),t=k-n
 const row=i*period
 return min(1,(waves[row+n%period]*(1-t)+waves[row+(n+1)%period]*t)*1.189)
}
const wrap=(x,span)=>x-span*floor(x/span)
const c=new Map()
function colour(h){
 if(!c.has(h))c.set(h,new T.Color(h))
 return c.get(h)
}
// Both water meshes have fixed storage. No per-frame geometries or canvases.
function ribbon(name,limit,order){
 const g=new T.BufferGeometry(),mat=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,depthWrite:false,transparent:true})
 mat.forceSinglePass=true
 const p=new T.BufferAttribute(new Float32Array(3*limit),3),ink=new T.BufferAttribute(new Float32Array(4*limit),4)
 const ix=new T.BufferAttribute(new Uint16Array(3*limit),1)
 for(const a of [p,ink,ix])a.setUsage(T.DynamicDrawUsage)
 g.setAttribute('position',p);g.setAttribute('color',ink);g.setIndex(ix)
 const mesh=new T.Mesh(g,mat)
 mesh.name=name;mesh.frustumCulled=false;mesh.renderOrder=order;root.add(mesh)
 let n=0,k=0
 function point(x,y,z,col,alpha){
  const h=colour(col)
  p.setXYZ(n,x,y,z);ink.setXYZW(n,h.r,h.g,h.b,alpha);n++
 }
 function link(){
  const arr=ix.array
  arr[k++]=n-4;arr[k++]=n-3;arr[k++]=n-1;arr[k++]=n-4;arr[k++]=n-1;arr[k++]=n-2
 }
 function flush(){
  g.setDrawRange(0,k)
  p.needsUpdate=ink.needsUpdate=ix.needsUpdate=true
  n=0;k=0
 }
 return {mesh,point,link,flush}
}
const aqua=0x73cfd0,white=0xf7fff1,crest=0xb1e7dc
function fallStrip(f,x,y,z,w,opacity,j,foam=false){
 f.point(x-w,y,z+w*.44,foam?white:crest,opacity)
 f.point(x+w,y,z-w*.44,foam?crest:aqua,opacity*.95)
 if(j)f.link()
}
function current(a,rain,lite){
 const f=waterwork
 // The portion that has already left a cup is independent of the cup.
 // Bisection locates the head at the actual collision time with the gully.
 const wind=wrap(a-phaseStart,pitch)+phaseStart
 for(let n=0;n<2;n++){
  const now=wind+n*pitch
  const from=max(0,(now-phaseEnd)/spin)
  let end=min(.36,(now-phaseStart)/spin)
  if(from>=end||from>pour(now-from*spin).t)continue
  if(end>pour(now-end*spin).t){
   let lo=from,hi=end
   for(let i=0;i<12;i++){
    const t=(lo+hi)*.5
    if(t>pour(now-spin*t).t)hi=t;else lo=t
   }
   end=lo
  }
  const steps=lite?5:10
  for(let i=0;i<=steps;i++){
   const t=from+(end-from)*i/steps,theta=now-spin*t,p=pour(theta)
   const u=(theta-phaseStart)/(phaseEnd-phaseStart)
   const dose=sqrt(max(0,sin(PI*u))),w=(.043+.006*rain)*dose/(1+2.18*t)
   fallStrip(f,p.x+p.dx*t,p.y+p.dy*t-.5*gravity*t*t,p.z+p.dz*t,w,.91*dose,i,i%3===1)
  }
 }
 // Keep the water line below both split edges of the culm.
 for(let i=0;i<=segments;i++){
  const x=left+i*(right-left)/segments,y=water(x),flux=volume(i,a)
  f.point(x,y,side-.107,flux>.74?white:crest,.76+.21*flux)
  f.point(x,y,side+.107,aqua,.73+.2*flux)
  if(i)f.link()
 }
 const steps=lite?9:18
 for(let i=0;i<=steps;i++){
  const t=i*toSea/steps,flux=volume(segments,a-spin*t)
  const w=((.022+.034*flux)*(1+.18*rain)+.042*(1-smooth(0,.072,t)))/sqrt(1+t*4)
  const x=right+t*run,y=water(right)-run*fall*t-gravity*t*t*.5
  fallStrip(f,x,y,side,w,.914,i,flux>.68)
 }
 // Water on the rim leaves in the same direction as the paddle tip.
 if(!lite){
  const leave=-Math.asin(-sea/1.818)
  const age=wrap(a-leave,pitch)/spin
  const x=1.818*cos(leave),dy=spin*x
  for(let j=0;j<4;j++){
   const t=age-j*.031
   if(t<0)continue
   const h=j*.023
   const y=sea+h+(dy+.31-j*.075)*t-gravity*t*t*.5
   if(y<=sea+.005)continue
   const u=x+(spin*-sea+.09*j)*t,w=.016+.003*j,z=-.118+.078*j
   fallStrip(f,u,y-w,z,.003,.48,0)
   fallStrip(f,u,y,z,w,.84,1,true)
   fallStrip(f,u,y+w*1.45,z,.002,.33,2)
  }
  // Drops rising around the outlet inherit the time-delayed flow in the gully.
  for(let j=0;j<6;j++){
   const t=wrap(moving+.317*j,.416)
   const flux=volume(segments,a-spin*(toSea+t))
   const up=1.05+.77*flux+.16*(j%3),y=sea+t*(up-gravity*t*.5)
   if(y<sea+.009)continue
   const w=.016+.006*flux,x=splash+(1.12*cos(j*2.4)+.39)*t,z=side+sin(j*2.4)*.92*t
   fallStrip(f,x,y-w,z,.004,.71,0,true)
   fallStrip(f,x,y,z,w,.88,1,true)
   fallStrip(f,x,y+w*1.45,z,.003,.47,2,true)
  }
 }
 f.flush()
}

// Depth-tested reflection on the same water plane as Terrain. No second
// scene pass. Only strokes below the eye and in open water receive the wash.
const wash=0x164845,amber=0x8a5929
function surfaceLayer(a,night,rain,lite){
 const d=surface,level=sea+.012
 const eye=view.eye
 const sx=((eye?.x??.4873)*cos(yaw)-(eye?.z??.6707)*sin(yaw))/(eye?.y??.5592)
 const sz=((eye?.z??.6707)*cos(yaw)+(eye?.x??.4873)*sin(yaw))/(eye?.y??.5592)
 const opacity=(.86-.21*night-.18*rain)
 function projected(x,y,c,alpha,advance=0){
  const h=max(0,y-sea),w=.059*sin(h*29+moving*2.125)+.021*cos(x*19+moving)
  d.point(x+h*sx+w,level,h*sz+advance+.027*sin(x*13-moving),c,
     alpha*opacity*(1-smooth(.961,3.45,h))*smooth(-.025,.046,y-sea))
 }
 for(let j=0;j<=52;j++){
  const u=TAU*j/52
  projected(1.401*cos(u),1.401*sin(u),wash,.416)
  projected(1.575*cos(u),1.575*sin(u),amber,.28)
  if(j)d.link()
 }
 for(let j=0;j<count;j++){
  const u=a+j*pitch
  for(let i=0;i<=5;i++){
   const r=.18+i*.293
   projected(r*cos(u)+.046*sin(u),r*sin(u)-.046*cos(u),wash,.31)
   projected(r*cos(u)-.046*sin(u),r*sin(u)+.046*cos(u),wash,.31)
   if(i)d.link()
  }
 }
 for(let i=0;i<=14;i++){
  const x=left+(right-left)*i/14
  projected(x,lip(x)-.19,wash,.369,side)
  projected(x,lip(x),amber,.264,side)
  if(i)d.link()
 }
 for(const z of [side,.41]){
  for(let j=0;j<=5;j++){
   const y=sea+j*.295
   projected(-.119,y,wash,.37,z);projected(.119,y,wash,.37,z)
   if(j)d.link()
  }
 }
 function arc(x,z,r,w,alpha,colour,aspect,shift=0,length=TAU){
  const steps=length===TAU?22:12
  for(let j=0;j<=steps;j++){
   const u=shift+length*j/steps,c=cos(u),s=sin(u)
   const taper=length===TAU?1:sin(PI*j/steps)
   const k=r+.011*sin(4*u+7*x+moving)
   d.point(x+c*(k+w*taper),level,z+s*(k+w*taper)*aspect,colour,alpha*taper)
   d.point(x+c*(k-w*taper),level,z+s*(k-w*taper)*aspect,colour,alpha*taper)
   if(j)d.link()
  }
 }
 // The lower vanes cross the surface twice per turn. Only the side entering
 // the stream makes the upstream bow. Separate wavelets leave the lifting side.
 const depth=sqrt(1.818**2-sea*sea),flux=volume(segments,a-spin*toSea)
 const strike=PI+Math.asin(-sea/1.818)
 const input=wrap(a-strike,pitch)/pitch,output=wrap(a+Math.asin(-sea/1.818),pitch)/pitch
 arc(0,0,.58,.52,.249,wash,.419)
 arc(0,.41,.207,.105,.271,wash,.923)
 arc(0,side,.213,.11,.27,wash,.758)

 arc(-depth+.105,0,.229+.333*input,.042,.69*(1-input),white,.78,1.17,3.91)
 arc(depth+.098+.31*output,0,.209+.416*output,.032,.613*(1-output),crest,.796,-1.023,4.08)
 arc(splash,side,.081+.033*flux,.068,.54+.27*flux,white,.849)
 for(let i=0;i<(lite?1:3);i++){
  const t=wrap((moving-toSea)/1.42+i/3,1),k=volume(segments,a-spin*(toSea+1.42*t))
  // Cap rings on the shore side so they end at the stone, not on the path.
  const y=.137+.72*t
  arc(splash+t*.231,side+.064*t,y,.024,(1-t)*(.58+.21*k),i===1?white:crest,.761,-.197+i*.71,2.561)
 }
 d.flush()
}
function init(v){
 if(root||!v?.town)return
 view=v
 root=new T.Group();root.name='安吉 · 溪畔筒车'
 root.position.set(X,Y,Z);root.rotation.y=yaw;root.visible=false
 rotor=runner()
 root.add(structure(),rotor)
 waterwork=ribbon('竹筒 · 引水',244,10)
 surface=ribbon('筒车 · 倒影与回水',812,9)
 fill();v.town.add(root)
}
function update(dt=0,player){
 if(!root)return
 const mid=view.mid||player||{x:X,z:Z},dx=X-mid.x,dz=Z-mid.z
 const u=.809017*dx-.587785*dz,v=.829038*Y-.328685*dx-.452397*dz
 const width=view.w,top=view.camera?.top??view.h/2,bottom=view.camera?.bottom??-view.h/2
 root.visible=(!S.opening||S.progress>=.972)&&width<151&&abs(u)<.5*width+5.02&&v<top+5.84&&v>bottom-2.89
 if(!root.visible){inside=false;return}
 const time=O.reduced||S.paused?0:min(.16,max(0,dt))
 const lite=O.quality==='low'||O.quality==='auto'&&view.quality===0||width>70
 const night=Bay.Climate?.night??0,rain=Bay.Climate?.rain??0
 const code=night+rain*3+(lite?10:0)+(width>91?20:0)
 if(!time&&last===code&&inside)return
 if(!inside)view.relight?.()
 last=code;inside=true
 moving+=time
 const a=wrap(initPhase+spin*moving,TAU)
 rotor.rotation.z=a
 waterwork.mesh.visible=surface.mesh.visible=width<=91
 if(width>91)return
 waterwork.mesh.material.color.setRGB(1-.71*night-.138*rain,1-.596*night-.114*rain,1-.341*night-.113*rain)
 surface.mesh.material.color.setRGB(1-.64*night,1-.496*night,1-.239*night)
 current(a,rain,lite)
 surfaceLayer(a,night,rain,lite)
}
Bay.BambooDetail={init,update}
})()
