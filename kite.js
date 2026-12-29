/* 北京 · 岸边的沙燕。裁纸轮廓、回纹与彩羽都来自下方的矢量图案。 */
(()=>{
'use strict'
const B=window.Bay
if(!B||!window.ModelKit)return
const {T,V,make}=ModelKit,{state:S,settings:O,smooth}=B
const {cos,sin,hypot,atan2,sqrt,max,min,abs,PI,exp}=Math,tau=2*PI
const clamp=(x,a,b)=>max(a,min(b,x)),mix=(a,b,q)=>a+(b-a)*q
// The line starts in the bronze fairlead above a timber reel. The base is
// in a surveyed gap between the grass and the stone coping west of B07.
const ox=141.50,oz=-1.42,top=1.212,origin=V(ox,top,oz)
const ink='#17273b',rice='#fff1c3',red='#c33224',salmon='#ff5934',gold='#ffc045',
 jade='#23b6a0',blue='#23708c',lake='#83dfcf',ochre='#d58a29',plum='#8f1e39'
let view,root,reel,stored,sail,rig,body,line,wingL,wingR,cloth,wire
let clock=0,flutter=0,launch=-1,windAngle=.452,lift=1.186,bank=0,yawV=0,liftV=0,bankV=0
const air={},anchor=V(),tip=V(),normal=V(),right=V(),up=V(),basis=new T.Matrix4()
const touch=V(0,-.053,-.633),ribbons=[]
const diagnostic=B.test?{}:null

// One batch per moving panel. Paper layers are separated in model space, so
// small strokes remain stable on mobile viewports and at steep bank angles.
function panel(name,draw){
 const p=[],c=[],idx=[]
 let z=0
 const point=(x,y,col)=>{
  const i=p.length/3
  p.push(x,y,z);c.push(col.r,col.g,col.b);return i
 }
 function paint(path,tint){
  const color=new T.Color(tint),a=p.length/3
  z+=.000184
  const loop=path.map(([x,y])=>new T.Vector2(x,y))
  const tris=T.ShapeUtils.triangulateShape(loop,[])
  for(const q of loop)point(q.x,q.y,color)
  for(const [i,j,k] of tris)idx.push(i+a,j+a,k+a)
 }
 function stroke(path,w,tint){
  const color=new T.Color(tint)
  z+=.000184
  let prev
  for(let j=0;j<path.length;j++){
   const [x,y]=path[j],a=path[max(0,j-1)],b=path[min(j+1,path.length-1)]
   const ux=x-a[0],uy=y-a[1],vx=b[0]-x,vy=b[1]-y
   const m=hypot(ux,uy)||1,n=hypot(vx,vy)||1
   const tx=ux/m+vx/n,ty=uy/m+vy/n,r=hypot(tx,ty)||1
   const span=.5*w*(j&&j<path.length-1?min(1.51,2/r):1)
   const dx=-ty*span/r,dy=tx*span/r
   const k=point(x+dx,y+dy,color);point(x-dx,y-dy,color)
   if(j)idx.push(prev,prev+1,k,prev+1,k+1,k)
   prev=k
  }
 }
 const oval=(x,y,w,h,tint,angle=0,n=20)=>{
  const a=cos(angle),b=sin(angle),path=[]
  for(let i=0;i<n;i++){
   const x0=w*cos(i*tau/n),y0=h*sin(i*tau/n)
   path.push([x+a*x0-b*y0,y+b*x0+a*y0])
  }
  paint(path,tint)
 }
 const arc=(a,b,c,n=10)=>{
  const path=[]
  for(let i=0;i<=n;i++){
   const u=i/n,d=1-u
   path.push([a[0]*d*d+b[0]*2*d*u+c[0]*u*u,a[1]*d*d+b[1]*2*d*u+c[1]*u*u])
  }
  return path
 }
 draw(paint,stroke,oval,arc)
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(p,3))
 g.setAttribute('color',new T.Float32BufferAttribute(c,3))
 g.setIndex(idx);g.computeBoundingSphere()
 const o=new T.Mesh(g,cloth)
 o.name=name;return o
}
function wing(){
 return panel('彩翅 · 回字栏与五色翎',(paint,stroke,oval,arc)=>{
  const line=x=>.567-.188*(x-.351)
  paint([[.342,.567],[1.903,.273],[2.009,.21],[2.046,.05],[2.084,-.557],[1.875,-.381],
   [1.664,-.51],[1.481,-.369],[1.273,-.485],[1.116,-.338],[.898,-.397],[.711,-.299],[.342,-.319]],ink)
  paint([[.363,.524],[1.903,.229],[1.963,.168],[1.974,.065],[.362,.376]],red)
  for(const d of [.043,.182])stroke([[.373,line(.373)-d],[1.924,line(1.924)-d]],.022,gold)
  const key=[]
  for(let i=0;i<8;i++)for(const [j,t] of [[0,.157],[0,.07],[.82,.07],[.82,.149],[.31,.149],[.31,.103],[.55,.103]]){
   const a=.397+(i+j)*.189
   key.push([a,line(a)-t])
   if(j===.55){stroke(key,.018,rice);key.length=0}
  }
  for(let i=0;i<5;i++){
   const a=.453+i*.307,h=line(a)-.21
   const b=a+.353,j=h-.529-(i%2)*.047
   const primary=[...arc([a,h],[a+.265,h+.015],[b,j],9),...arc([b,j],[a-.032,h-.354],[a,h],9).slice(1)]
   paint(primary,[jade,gold,salmon,lake,red][i])
   stroke(arc([a+.032,h-.028],[a+.153,h-.141],[b-.081,j+.098]),.028,ink)
   stroke(arc([a+.045,h-.082],[a+.062,h-.296],[b-.075,j+.084]),.017,rice)
   oval(a+.144,h-.154,.042,.081,ink,.538,12)
   oval(a+.147,h-.153,.022,.034,gold,.538,10)
  }
  stroke(arc([.398,.335],[1.028,.192],[1.936,.057]),.024,gold)
  for(let i=0;i<9;i++)oval(.514+i*.166,line(.514+i*.166)-.277,.018,.018,rice,0,8)
  stroke([[1.938,.17],[1.992,.091],[2.043,-.427]],.022,gold)
  stroke([[.399,.322],[.475,-.233]],.027,ochre)
 })
}
function breast(){
 return panel('沙燕 · 如意眉与团花',(paint,stroke,oval,arc)=>{
  for(const k of [-1,1]){
   const mirror=path=>path.map(([x,y])=>[k*x,y])
   paint(mirror([[.024,-.225],[.311,-.26],[.936,-1.242],[.488,-1.055],[.353,-1.078],[-.025,-.583]]),ink)
   paint(mirror([[.066,-.363],[.266,-.402],[.837,-1.14],[.407,-1.004]]),jade)
   paint(mirror([[.109,-.381],[.241,-.412],[.787,-1.081],[.458,-.882]]),red)
   stroke(mirror([[.181,-.504],[.562,-.92],[.716,-1.049]]),.027,gold)
   oval(k*.891,-1.201,.045,.055,red)
   oval(k*.891,-1.201,.026,.026,gold)
  }
  paint([[-.5,.541],[-.35,.656],[-.267,.931],[0,1.037],[.267,.931],[.35,.656],[.5,.541],
   [.468,.096],[.388,-.274],[.215,-.514],[0,-.618],[-.215,-.514],[-.388,-.274],[-.468,.096]],ink)
  oval(0,.749,.36,.271,ink)
  oval(0,.763,.323,.231,red)
  oval(0,.752,.291,.211,gold)
  oval(0,.778,.267,.181,ink)
  for(const k of [-1,1]){
   const mirror=path=>path.map(([x,y])=>[k*x,y])
   paint(mirror([[.0,.827],[.209,.935],[.35,.866],[.425,.974],[.39,.73],[.268,.602],[.039,.647]]),ink)
   stroke(mirror(arc([.02,.807],[.227,.982],[.327,.817])),.034,gold)
   oval(k*.187,.741,.123,.112,rice)
   oval(k*.155,.751,.077,.082,ink)
   oval(k*.126,.779,.022,.021,'#ffffff',0,12)
   stroke(mirror(arc([.073,.608],[.218,.56],[.371,.664])),.057,salmon)
   stroke(mirror(arc([.021,.402],[.314,.39],[.403,.521])),.04,rice)
   stroke(mirror(arc([.027,.332],[.312,.302],[.41,.449])),.036,jade)
   stroke(mirror(arc([.398,.271],[.371,-.242],[.101,-.451])),.036,gold)
   for(let j=0;j<4;j++)oval(k*(.333-.027*j),.161-.086*j,.029,.019,rice,k*.5,9)
  }
  paint([[-.105,.657],[0,.751],[.105,.657],[0,.502]],gold)
  paint([[-.099,.65],[.095,.65],[0,.524]],salmon)
  oval(0,-.044,.297,.302,plum)
  for(let i=0;i<8;i++){
   const theta=i*PI/4
   oval(.182*cos(theta),-.044+.182*sin(theta),.101,.056,i%2?salmon:rice,theta,14)
   oval(.177*cos(theta),-.044+.177*sin(theta),.059,.024,i%2?gold:jade,theta,10)
  }
  oval(0,-.044,.116,.116,ink);oval(0,-.044,.081,.081,gold);oval(0,-.044,.039,.039,red)
  paint([[-.109,-.434],[.109,-.434],[0,-.56]],salmon)
 })
}
function ground(){
 const wood='#805336',dark='#493426',brass='#cf923d',cotton='#ecd9a8'
 reel=make('北京 · 岸边木线车',m=>{
  m.cyl(0,.043,0,.292,.086,'#7f7861',10,.945)
  m.cyl(0,.142,0,.214,.112,dark,8)
  for(const k of [-1,1]){
   m.box(k*.187,.429,0,.066,.622,.135,wood,.02)
   m.box(k*.187,.233,0,.078,.073,.147,brass)
   m.cyl(k*.139,.617,0,.205,.034,red,18,1,[0,0,PI/2])
   m.cyl(k*.17,.617,0,.084,.026,brass,12,1,[0,0,PI/2])
  }
  m.cyl(0,.617,0,.148,.244,cotton,20,1,[0,0,PI/2])
  for(let j=-3;j<=3;j++)m.cyl(.032*j,.617,0,.15,.009,'#c7ae76',20,1,[0,0,PI/2])
  m.cyl(0,.617,0,.036,.514,dark,10,1,[0,0,PI/2])
  m.rod([.257,.617,0],[.257,.479,.104],.028,brass)
  m.cyl(.289,.479,.104,.033,.095,wood,9,1,[0,0,PI/2])
  m.rod([.181,.717,0],[.074,top-.026,-.01],.026,dark)
  const ringAxis=new T.Quaternion().setFromUnitVectors(V(0,0,1),V(.34,.912,.21).normalize())
  m.ring(0,top,0,.072,.014,brass,ringAxis)
  m.rod([0,.674,.138],[0,top,0],.01,cotton)
  m.ao(0,.009,0,1.1,.92,.49,'#342c1f')
 })
 reel.position.set(ox,0,oz);root.add(reel)
 stored=make('收起的骨架与纸筒',m=>{
  m.box(-.183,.491,-.11,.068,.041,.117,brass,.014)
  m.group(-.195,.732,-.218,[.026,0,.072],()=>{
   m.cyl(0,0,0,.081,1.147,'#725a3b',10)
   for(let i=0;i<4;i++)m.cyl(.036*cos(i*1.77),.63,.036*sin(i*1.77),.014,.141+i*.056,'#ddbd75',6)
   for(const h of [-.411,.397,.549])m.cyl(0,h,0,.088,.043,h===.397?red:brass,12)
   m.box(0,.14,.08,.078,.196,.008,rice)
   m.box(0,.079,.088,.052,.042,.009,red)
  })
 })
 stored.position.copy(reel.position);root.add(stored)
}
function structure(){
 cloth=new T.MeshBasicMaterial({side:T.DoubleSide,vertexColors:true,transparent:true,forceSinglePass:true})
 wire=new T.MeshBasicMaterial({side:T.DoubleSide,vertexColors:true,transparent:true,forceSinglePass:true})
 sail=new T.Group();sail.name='京燕 · 抱花'
 body=breast();wingR=wing();wingL=wingR.clone();wingL.scale.x=-1
 wingR.name='右翎';wingL.name='左翎'
 rig=make('竹骨 · 三股提线',m=>{
  m.using(wire,()=>{
   m.rod([0,.823,-.026],[0,-.414,-.026],.018,'#ba8940')
   m.rod([-.391,.285,-.026],[.391,.285,-.026],.017,'#ba8940')
   for(const p of [[-.302,.285,-.026],[.302,.285,-.026],[0,-.383,-.026]]){
    m.rod(touch.toArray(),p,.008,rice,5)
    m.ball(...p,.026,.026,.026,red,6)
   }
   m.ball(...touch.toArray(),.031,.031,.031,gold,7)
  })
 },false)
 sail.add(wingL,wingR,rig,body)
 root.add(sail)
 line=strip('棉线 · 铜环到提线',28,[rice],wire)
 for(const k of [-1,1]){
  const ribbon=strip(k===1?'朱砂绸尾':'青绿绸尾',28,k===1?[salmon,salmon,salmon,gold,red,red]:[lake,jade,jade,rice,blue,blue],cloth)
  ribbon.side=k;ribbons.push(ribbon)
 }
}
function strip(name,n,pattern,material){
 const geometry=new T.BufferGeometry(),indices=[],paint=[]
 const attr=new T.BufferAttribute(new Float32Array(3*2*(n+1)),3).setUsage(T.DynamicDrawUsage)
 for(let i=0;i<=n;i++){
  const s=i*2,k=new T.Color(pattern[i%pattern.length])
  paint.push(k.r,k.g,k.b,k.r*.81,k.g*.81,k.b*.81)
  if(i)indices.push(s-2,s-1,s,s-1,s+1,s)
 }
 geometry.setAttribute('position',attr)
 geometry.setAttribute('color',new T.Float32BufferAttribute(paint,3));geometry.setIndex(indices)
 const o=new T.Mesh(geometry,material)
 o.name=name;o.frustumCulled=false;root.add(o)
 return {o,n,attr,points:Array.from({length:n+1},()=>V())}
}
const segment=V(),edge=V()
function writeStrip(s,width,ribbon=false){
 const {points:a,n,attr}=s
 for(let i=0;i<=n;i++){
  const t=i/n,p=a[i]
  segment.subVectors(a[min(n,i+1)],a[max(0,i-1)]).normalize()
  edge.crossVectors(segment,view.eye).normalize()
  if(ribbon)edge.applyAxisAngle(segment,.89*sin(9*t-3.6*clock+s.side)+.27*sin(18*t-6.3*clock))
  edge.multiplyScalar(width*(ribbon?1-.27*t:1)*.5)
  attr.setXYZ(i*2,p.x-edge.x,p.y-edge.y,p.z-edge.z)
  attr.setXYZ(i*2+1,p.x+edge.x,p.y+edge.y,p.z+edge.z)
 }
 attr.needsUpdate=true
}
const radial=V(),drop=V(),leeward=V()
function thread(cx,cz,power){
 const incline=cos(lift),high=sin(lift)
 radial.set(cx*incline,high,cz*incline)
 const sag=.176/(.38+power)
 drop.set(cx*high,-incline,cz*high).multiplyScalar(sag).addScaledVector(right,.049*sin(clock*1.62))
 // The line bows under its weight. Solve the chord from the length of all
 // segments so a gust never stretches it or pulls it out of the eyelet.
 const length=13.977,n=line.n,d2=drop.lengthSq()
 let chord=length
 for(let j=0;j<2;j++){
  let current=0
  for(let i=1;i<=n;i++){
   const d=(4/n)*(1-(2*i-1)/n)
   current+=sqrt((chord/n)**2+d*d*d2)
  }
  chord+=length-current
 }
 for(let i=0;i<=n;i++){
  const t=i/n
  line.points[i].copy(origin).addScaledVector(radial,t*chord).addScaledVector(drop,4*t*(1-t))
 }
 anchor.copy(line.points[n])
 writeStrip(line,clamp(.82*view.w/view.width,.013,.038))
}
function trail(s,cx,cz,power){
 const {side:k,points:a,n}=s
 a[0].set(k*.891,-1.201,.01).applyQuaternion(sail.quaternion).add(sail.position)
 // A travelling bend is convected downstream. Each span has a fixed length.
 const d=(k===1?2.47:2.21)/n
 for(let i=1;i<=n;i++){
  const u=i/n,wave=sin(u*9.7-flutter+k*.77)
  const slack=.234*wave+.117*cos(17*u-5*clock+k*.55)
  leeward.set(cx*power*.64,-1+.22*wave,cz*power*.64).addScaledVector(right,k*(.32-.14*u)+slack)
  a[i].copy(a[i-1]).addScaledVector(leeward,d/leeward.length())
 }
 writeStrip(s,.101,true)
}
function integrate(dt,heading,speed){
 const n=max(1,Math.ceil(dt*90)),step=dt/n
 for(let i=0;i<n;i++){
  clock+=step;flutter+=step*(3.48+speed*.445)
  const aim=.442+.42*(heading-.56)+.028*sin(clock*1.72)
  const climb=1.183+.083*(speed-1)+.017*cos(clock*2.05)
  yawV=(yawV+step*(aim-windAngle)*9)*exp(-3.27*step)
  liftV=(liftV+step*(climb-lift)*12.5)*exp(-3.66*step)
  bankV=(bankV+step*(.1*sin(clock*2.134)+.028*cos(clock*4.83)-.68*yawV-bank)*22)*exp(-4.45*step)
  windAngle=clamp(windAngle+yawV*step,.321,.552)
  lift=clamp(lift+liftV*step,1.124,1.258)
  bank=clamp(bank+bankV*step,-.218,.218)
 }
}
function pose(power){
 const cx=cos(windAngle),cz=sin(windAngle)
 const pitch=.825+.19*(lift-1.18)+.021*sin(clock*2.71)
 right.set(cz,0,-cx)
 normal.set(cx*cos(pitch),sin(pitch),cz*cos(pitch))
 up.crossVectors(normal,right)
 sail.quaternion.setFromRotationMatrix(basis.makeBasis(right,up,normal))
 sail.rotateZ(bank)
 thread(cx,cz,power)
 sail.position.copy(anchor).sub(tip.copy(touch).applyQuaternion(sail.quaternion))
 // Flexible spars pivot around the same shoulder joints as wind changes.
 for(const k of [-1,1]){
  const wing=k===1?wingR:wingL
  const fold=.067+.036*power+.019*sin(clock*5.18+k*.76)+k*.14*bank
  wing.position.set(k*.348*(1-cos(fold)),0,.348*sin(fold)-.034)
  wing.rotation.y=k*fold
 }
 for(const s of ribbons)trail(s,cx,cz,power)
}
function room(q,p){
 const x=q.x-p.x,z=q.z-p.z
 const lateral=x*view.right.x+z*view.right.z
 const forward=x*view.back.x+z*view.back.z
 const height=(q.y-(p.altitude||0))*hypot(view.eye.x,view.eye.z)-forward*view.eye.y
 return hypot(lateral,height-clamp(height,.21,p.sit>.6?2.35:2.92))
}
function init(v){
 if(view||!v)return
 view=v;root=new T.Group();root.name='北京 · 风筝线车';root.visible=false
 v.town.add(root);ground();structure()
 if(diagnostic)Object.assign(diagnostic,{root,reel,stored,sail,rig,body,line,wingL,wingR,ribbons,touch,origin})
}
function update(dt,p){
 if(!view||!p||S.paused||globalThis.document?.hidden)return
 const d=hypot(ox-view.mid.x,oz-view.mid.z)
 root.visible=!S.opening&&(view.overview||0)<.45&&d<max(view.w,view.h)*1.06+18
 if(!root.visible){launch=-1;return}
 const sky=B.Climate
 const target=(1-smooth(.32,.622,sky?.night||0))*(1-smooth(.014,.42,sky?.rain||0))
 const delta=O.reduced||!Number.isFinite(dt)?0:clamp(dt,0,.16)
 if(launch<0||O.reduced||dt===0)launch=target
 else launch=clamp(target,launch-1.82*delta,launch+1.09*delta)
 stored.visible=launch<.09
 if(launch<.01){
  sail.visible=line.o.visible=false
  for(const s of ribbons)s.o.visible=false
  return
 }
 if(!O.reduced&&B.Currents?.wind)B.Currents.wind(146.1,1.13,14,air)
 else{air.x=.853;air.z=.523}
 const speed=clamp(hypot(air.x,air.z),.52,1.58)
 integrate(delta,atan2(air.z,air.x),speed)
 pose(speed)
 // The beach remains visible from the workshop. Fade the airborne assembly
 // when its projection would cover the traveller or a seated interaction.
 let gap=room(sail.position,p)-2.174
 for(const s of ribbons)for(let j=0;j<=s.n;j+=4)gap=min(gap,room(s.points[j],p)-.154)
 const alpha=launch*smooth(.67,1.49,gap)
 let stringRoom=Infinity
 for(const a of line.points)stringRoom=min(stringRoom,room(a,p))
 cloth.opacity=alpha;wire.opacity=alpha*mix(.118,1,smooth(.67,1.29,stringRoom))
 cloth.color.setRGB(1,1-.184*(sky?.night||0),1-.32*(sky?.night||0))
 sail.visible=line.o.visible=alpha>.02
 for(const s of ribbons)s.o.visible=sail.visible
 if(diagnostic)Object.assign(diagnostic,{windAngle,lift,bank,alpha,speed})
}
B.Kite={init,update}
if(diagnostic)B.Kite.inspect=()=>diagnostic
})()
