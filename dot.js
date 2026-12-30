/* Dot · editor tools over the orthographic town. The building shader and the
 * crew share a single normalized time. No timers or edits to the walking camera. */
(()=>{
'use strict'
if(!window.THREE||!Bay.View)return
const T=THREE,{state:S,settings:options,View:view,smooth,Nav:{clamp,mix},plan,Cast}=Bay
const {sin,cos,PI,min,max,abs,hypot,floor,round}=Math,TAU=PI*2
const blue=0x176bff,orange=0xff6021,violet=0x9147ef,magenta=0xff429f,
      white=0xfffef8,ink=0x28334a,green=0x29b882,gold=0xffb821,pink=0xf2558a
const pens=[blue,orange,violet],coats=[blue,orange,green,violet,gold,pink]
const V=(x,y,z)=>new T.Vector3(x,y,z),tmp=V(),axisX=V(1,0,0)
const offset=(p,x,y)=>({x:p.x+x,y:p.y+y})
const blend=(a,b,t)=>({x:mix(a.x,b.x,t),y:mix(a.y,b.y,t),world:a.world&&b.world?between(a.world,b.world,t):null})
const between=(a,b,t)=>a.map((x,i)=>mix(x,b[i],t))
const windowAt=(t,a,b,edge)=>smooth(a,a+edge,t)*(1-smooth(b-edge,b,t))
const camera=new T.OrthographicCamera(0,1,0,-1,.1,600),editor=new T.Scene()
const bright=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})
// The editor has its own key light. Street lamps are for the installed
// fixtures and must not alter Dot's gloves while it waits on the paper.
const felt=Cast.cloth.clone()
const part=(id,mat)=>Cast.part('dot.'+id,false,mat)
const pointers=[],workers=[],bridges=[],occupied=[],cache=new WeakMap()
const debug=Bay.test?{tips:[],hands:[],building:null}:null
let initialized=false,home,rack,stone,fern,beams,lamp,mooring,kitReady=false,worldCamera
let width=1,height=1,size=1,small=false,clock=0,visible=false,site=null
const fit=V(1,1,1),fitted=([x,y,z])=>[x*fit.x,y*fit.y,z*fit.z]
const guard=new T.Vector4(-500,-500,-500,1)
const gapFromPlayer=p=>hypot(p.x-guard.x,p.y-clamp(p.y,guard.y,guard.z))-guard.w
function project(p,matrix){
 tmp.fromArray(p)
 if(matrix)tmp.applyMatrix4(matrix)
 const world=debug?tmp.toArray():null
 tmp.project(worldCamera)
 return {x:(1+tmp.x)*width*.5,y:(1-tmp.y)*height*.5,world}
}
const local=(e,p)=>project(p,e.root.matrixWorld)
const objectPoint=(o,p)=>project(p,o.matrixWorld)
function distanceToEdge(p){
 return min(p.x,width-p.x,p.y-(S.opening?0:small?48:64),height-p.y-(S.opening?0:small?82:38))
}

// A single dynamic batch for the dot grid, guides, handles and contact shadows.
// This pass is behind the tools. A capsule masks lines passing across the player.
const limit=16384,positions=new Float32Array(limit*3),colors=new Uint8Array(limit*4)
const lines=new T.BufferGeometry()
lines.setAttribute('position',new T.BufferAttribute(positions,3).setUsage(T.DynamicDrawUsage))
lines.setAttribute('pigment',new T.BufferAttribute(colors,4,true).setUsage(T.DynamicDrawUsage))
const material=new T.ShaderMaterial({
 transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
 uniforms:{person:{value:guard}},
 vertexShader:'attribute vec4 pigment; varying vec4 tint; varying vec2 pixel; void main(){ tint=pigment; pixel=vec2(position.x,-position.y); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
 fragmentShader:'varying vec4 tint; varying vec2 pixel; uniform vec4 person; void main(){ vec2 centre=vec2(person.x,clamp(pixel.y,person.y,person.z)); float mask=smoothstep(person.w,person.w+8.,distance(pixel,centre)); gl_FragColor=vec4(tint.rgb,tint.a*mask); }'
})
const guides=new T.Mesh(lines,material)
guides.frustumCulled=false;guides.name='Dot · 放线';guides.visible=false
let n=0
function vertex(x,y,c,a){
 const i=n*3,j=n*4
 positions[i]=x;positions[i+1]=-y
 colors[j]=c>>>16;colors[j+1]=c>>>8;colors[j+2]=c;colors[j+3]=round(clamp(a)*255);n++
}
function quad(ax,ay,bx,by,cx,cy,dx,dy,c,a){
 if(a<.002||n+6>limit)return
 vertex(ax,ay,c,a);vertex(bx,by,c,a);vertex(cx,cy,c,a)
 vertex(cx,cy,c,a);vertex(dx,dy,c,a);vertex(ax,ay,c,a)
}
function square(p,r,c,a){quad(p.x-r,p.y-r,p.x+r,p.y-r,p.x+r,p.y+r,p.x-r,p.y+r,c,a)}
function mist(p,w,h,c,opacity){
 if(opacity<.002||n+54>limit)return
 let x=p.x+w,y=p.y
 for(let i=1;i<=18;i++){
  const u=TAU*i/18,b=p.x+w*cos(u),d=p.y+h*sin(u)
  vertex(p.x,p.y,c,opacity);vertex(x,y,c,0);vertex(b,d,c,0);x=b;y=d
 }
}
function segment(p,q,c,a,w=1.6,dash=0){
 const u=q.x-p.x,v=q.y-p.y,d=hypot(u,v)
 if(d<.1||a<.002||min(p.x,q.x)>width+4||max(p.x,q.x)<-4||min(p.y,q.y)>height+4||max(p.y,q.y)<-4)return
 const x=-v/d*w*.5,y=u/d*w*.5
 if(!dash){quad(p.x+x,p.y+y,q.x+x,q.y+y,q.x-x,q.y-y,p.x-x,p.y-y,c,a);return}
 for(let j=0;j<d;j+=dash*1.72){
  const l=j/d,r=min(1,(j+dash)/d),a0=p.x+u*l,b0=p.y+v*l,a1=p.x+u*r,b1=p.y+v*r
  quad(a0+x,b0+y,a1+x,b1+y,a1-x,b1-y,a0-x,b0-y,c,a)
 }
}
function poly(points,c,a,w,dash=0,closed=false){
 for(let j=closed?0:1;j<points.length;j++)segment(points[(j+points.length-1)%points.length],points[j],c,a,w,dash)
}
function circle(p,r,c,a,w=1.5){
 if(a<.002||r<=0)return
 let prev=offset(p,r,0)
 for(let i=1;i<=26;i++){
  const u=TAU*i/26,next=offset(p,r*cos(u),r*sin(u))
  segment(prev,next,c,a,w);prev=next
 }
}
function handle(p,c,a,big=false){
 const k=(big?5.1:3.95)*size
 square(p,k+1.16,white,a*.87);square(p,k,c,a);square(p,k-1.8,white,a)
 if(big)square(p,1.18,c,a)
}
function frame(points,c,a,dotted=false,corners=true){
 if(a<.006)return
 const dash=dotted?5.7*size:0
 poly(points,white,.61*a,3.6*size,dash,true)
 poly(points,c,a,1.82*size,dash,true)
 if(corners)for(const p of points)handle(p,c,a)
}
function snap(p,c,t,strength=1){
 if(t<=0||t>=1)return
 const k=size*(6+18*t),a=(1-t)**.8*strength*smooth(k+2*size,k+13*size,distanceToEdge(p))
 circle(p,k,c,a,1.8*size)
 for(let j=0;j<4;j++){
  const u=TAU*(j+.5)/4,x=cos(u),y=sin(u)
  segment(offset(p,x*(k+2),y*(k+2)),offset(p,x*(k+7),y*(k+7)),white,a,2.1*size)
 }
}
function glint(p,t){
 if(t<=0||t>=1)return
 const a=sin(t*PI),r=size*(9+t*10)
 mist(p,r*2,r*2,0xffcd52,a*.7);mist(p,r,r,0xfff8b5,a)
 for(let i=0;i<6;i++){
  const u=TAU*i/6+.24,x=cos(u),y=sin(u)
  segment(offset(p,x*r*.56,y*r*.56),offset(p,x*r,y*r),white,a,2*size)
 }
}
function sweep(pts,t,c,a,w=2,dash=0){
 const k=clamp(t)*(pts.length-1),j=min(pts.length-2,floor(k)),tip=blend(pts[j],pts[j+1],k-j)
 const path=pts.slice(0,j+1);path.push(tip)
 poly(path,white,.72*a,w+1.9,dash);poly(path,c,a,w,dash)
 return tip
}

// Pose in fitted mesh coordinates, then apply the model matrix. Keep these
// times in step with the shared color and shadow transform in models.js.
function pose(e,part,p,t=e.rise){
 let [x,y,z]=p
 if(t>=.99995)return [x,y,z]
 if(part===0){
  const k=smooth(.02,.27,t)
  x=mix(-.46,x,k);z=mix(-.27,z,k)
  y=y*smooth(.153,.345,t)-.62*(1-smooth(.018,.173,t))
 }else if(part===1)y=mix(-.36,y,smooth(.373,.585,t))
 else if(part===2)y=mix(-.35,y,smooth(.425,.612,t))
 else if(part===3){
  const h=e.page?.userData.bayHeight||e.building.h
  x+=h*.246*(1-smooth(.585,.687,t))
  y+=h*.31*(1-smooth(.635,.756,t))+.052*sin(3.14159*smooth(.57,.636,t))
 }else if(part===4)z+=.88*(1-smooth(.72,.881,t))
 else if(part===5)y+=.439*(1-smooth(.816,.968,t))
 else if(part>=7){
  const begin=part===7?.719:part<=10?.749+.035*(part-8):.844+.023*(part-11)
  z+=(part<=10?.789:.535)*(1-smooth(begin,begin+(part===7?.077:.059),t))
 }
 return [x,y,z]
}
function panel(x,z){
 // The two extreme X edges belong to the one-piece backing. The tread edges
 // are separated by 0.01 in the Blender source, including in the far mesh.
 if(z<2.25)return abs(x)>4.79?7:10-floor(abs(x)/1.57)
 if(x<-2.3)return 8
 return 11+clamp(round((z-(z>2.84?2.845:2.435))/.2),0,2)
}
function describe(e){
 const g=e.page?.children[0]?.geometry
 if(!g)return
 if(cache.has(g))return cache.get(g)
 const {position,finish}=g.attributes,points=position.array,phases=finish.data.array
 const buckets=[],anchors=new Map(),stride=e===home?1:max(1,floor(position.count/42000))
 let changed=false
 for(let k=0;k<position.count;k+=stride){
  const j=k*finish.data.stride+finish.offset+1
  let phase=phases[j]
  if(e===home&&phase===4){
   phase=panel(points[k*3]/fit.x,points[k*3+2]/fit.z);phases[j]=phase;changed=true
  }
  ;(buckets[phase]??=[]).push(k*3)
 }
 if(changed)finish.data.needsUpdate=true
 function find(phase,x,y,z){
  if(!buckets[phase])return null
  const key=[phase,x,y,z].join()
  if(anchors.has(key))return anchors.get(key)
  let best=Infinity,index=0
  for(const i of buckets[phase]){
   const d=(points[i]-x)**2+(points[i+1]-y)**2+(points[i+2]-z)**2
   if(d<best){best=d;index=i}
  }
  const v=[points[index],points[index+1],points[index+2]]
  anchors.set(key,v);return v
 }
 const record={find,bounds:g.boundingBox}
 cache.set(g,record);return record
}
function anchor(e,phase,pt,t=e.rise){
 const v=describe(e)?.find(phase,...pt)
 return v&&local(e,pose(e,phase,v,t))
}

function builder(i){
 const root=new T.Group(),body=new T.Group(),shell=part(i,felt),eyes=part('eyes',bright)
 root.name='Dot · '+['木窗','踏步','蕨叶','系船环','桥灯','檐灯'][i]
 root.add(body);body.add(shell,eyes);editor.add(root);root.visible=false
 const sides=[-1,1].map(side=>{
  const shoe=part('shoe',felt),glove=part('mitten',felt),arm=part('sleeve',felt)
  root.add(shoe,glove,arm)
  return {side,shoe,glove,arm}
 })
 return {root,body,eyes,sides}
}
function makeKit(){
 if(kitReady||!Cast?.library.has('dot.0'))return
 kitReady=true
 for(let i=0;i<3;i++){
  const arrow=part('pointer'+i,bright)
  arrow.visible=false;editor.add(arrow);pointers.push(arrow)
 }
 for(let i=0;i<6;i++)workers.push(builder(i))
 const mount=(id,root)=>{
  const o=part(id)
  o.castShadow=true;o.visible=false;root.add(o);return o
 }
 if(home){
  const b=home.building
  rack=new T.Group()
  if(b.fit)fit.set(b.fit[0],b.h/b.fit[2],b.fit[1])
  rack.name='Dot · 竹园';rack.scale.copy(fit);home.root.add(rack)
  stone=mount('stone',rack);fern=mount('fern',rack)
  beams=[mount('bamboo',rack),mount('bamboo',rack)]
  const bank=plan.land.find(([city])=>city===0)?.[1][0]
  const moor=bank?.reduce((v,p)=>hypot(p[0]+8,p[1]-72)<hypot(v[0]+8,v[1]-72)?p:v)
  if(moor){
   mooring=mount('ring',view.town)
   mooring.position.set(moor[0],-.316,moor[1]+.136);mooring.castShadow=false
  }
 }
 for(const span of plan.ports){
  const ring=mount('ring',view.town);ring.visible=false;ring.castShadow=false
  bridges.push(bridgeRig(span,ring))
 }
}
function init(){
 if(view.plantings.length){
  lamp=view.plantings.filter(e=>e.kind==='lamp'&&e.city===0).sort((a,b)=>a.x-b.x)[0]
 }
 if(initialized)return
 initialized=true;home=view.buildings.get('A1')
 camera.position.z=300
 const light=new T.DirectionalLight(0xfff1d7,2.18)
 light.position.set(-3,6,5)
 editor.add(light,new T.HemisphereLight(0xfffbfa,0xc9ddff,1.9),guides)
 makeKit()
}
function resize(){
 width=view.width;height=view.height;small=view.mobile
 size=clamp(Math.sqrt(min(width/1220,height/760)),.79,1.22)
 camera.right=width;camera.bottom=-height;camera.updateProjectionMatrix()
}
// Group the tool anchors once while the paper is still flat. A quick
// skip or an early gesture can always resolve them on first use.
function preparePanels(){if(home?.page&&fit.x&&fit.z)describe(home)}
function prepareHouse(){
 const t=home.rise
 if(t>0&&t<1)describe(home)
 const haul=smooth(.066,.25,t),lift=smooth(.011,.052,t)
 stone.visible=t<.33&&lift>0
 if(stone.visible){
  stone.position.set(mix(-6.92,-4.262,haul),mix(-.21,.177,lift)+.699*sin(PI*haul)-.071*haul,mix(1.63,2.106,haul))
  stone.rotation.y=-.234*(1-haul)
 }
 // Two long structural poles stay in the lintel. The short visitor's cane is
 // part 6 of the house itself, with a separate pivot and never a drag target.
 beams.forEach((o,k)=>{
  const d=k?1:-1,u=smooth(.341+.016*k,.508+.017*k,t),a=smooth(.205,.293,t)
  o.visible=a>0
  o.position.set(d*(2.384+.313*(1-u)),mix(-.235,.49,a)+2.405*u+.081*sin(PI*u),mix(3.24,2.651,u))
  o.rotation.set(0,d*.097*(1-u),d*.066*(1-u)-d*.082*sin(PI*u))
 })
 if(mooring){
  mooring.visible=t>.645
  mooring.scale.setScalar(.974*smooth(.645,.687,t))
  mooring.position.y=-.316+.891*(1-smooth(.669,.75,t))
 }
 const up=smooth(.842,.944,t)
 fern.visible=t>=.814
 fern.position.set(4.656,.654+.439*(1-smooth(.816,.968,t)),2.829)
 fern.rotation.z=-1.218*(1-up)+.16*sin(PI*up)
 fern.scale.setScalar(.854*smooth(.814,.847,t))
}
function bridgePoint(v,u,k,y,out=0){
 const [x,z]=v.a,dx=(v.b[0]-x)/v.length,dz=(v.b[1]-z)/v.length
 const cross=(v.width*.5-.078+out)*k
 return [x+u*v.length*dx-cross*dz,y,z+u*v.length*dz+cross*dx]
}

function bridgeRig(span,ring){
 // Bridge furniture stays at its final anchors. It never starts a second
 // construction sequence when the player enters a different island.
 ring.position.fromArray(bridgePoint(span,.5,1,.884*1.625,.061))
 ring.rotation.y=-Math.atan2(span.b[1]-span.a[1],span.b[0]-span.a[0])
 ring.scale.setScalar(.96)
 ring.visible=true
 return {span,ring}
}
function update(){
 if(!kitReady)makeKit()
 if(!kitReady)return
 if(home){
  rack.visible=!!home.page&&home.rise>.004
  if(S.opening||site!==home.rise){prepareHouse();site=home.rise}
 }
}
// The paper, its tools and the real house share one coordinate system. The
// paper is temporary. At no point do we mutate the walking camera or its target.
const sheet={left:-9.2,right:9.2,back:-6.65,front:8.95}
const sheetWidth=sheet.right-sheet.left,sheetDepth=sheet.front-sheet.back
const board=t=>smooth(.046,.157,t)
const hinge=t=>smooth(.267,.468,t)
const toolsCamera=new T.OrthographicCamera(),forward=V(),right=V(),up=V(),basis=new T.Matrix4()
const paperInk={
 phase:{value:0},pull:{value:0},pitch:{value:0},beam:{value:new T.Vector2()},
 extent:{value:new T.Vector4(sheet.left,sheet.back,sheet.right,sheet.front)}
}
const pageMaterial=new T.ShaderMaterial({
 // Lay paper over the road and curb passes, even where sloped projection
 // and polygon offsets would otherwise bring the lane markings through it.
 depthFunc:T.AlwaysDepth,uniforms:paperInk,
 vertexShader:`
  varying vec2 desk;
  void main(){
   desk=vec2(position.x,-position.y);
   gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  }`,
 fragmentShader:`
  varying vec2 desk;
  uniform float phase,pull,pitch;
  uniform vec2 beam;
  uniform vec4 extent;
  float seed(vec2 x){
   vec3 p=fract(vec3(x.xyx)*vec3(.1031,.1030,.0973));
   p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);
  }
  float mask(vec2 q,vec2 lo,vec2 hi,float aa){
   vec2 d=max(lo-q,q-hi);
   return 1.-smoothstep(-aa,aa,max(d.x,d.y));
  }
  void main(){
   vec2 q=desk,lo=extent.xy,hi=mix(lo,extent.zw,pull);
   vec2 tile=(q-lo)/vec2(1.15,1.2);
   vec2 cell=floor(tile);
   float rand=seed(cell),aa=max(.001,.65*max(length(dFdx(q)),length(dFdy(q))));
   // Erase the drafting mat tile by tile, starting beneath the house.
   if(phase>.482){
    vec2 centre=lo+(cell+.5)*vec2(1.15,1.2)-vec2(0.,.7);
    float wave=(phase-.482)/.184;
    float radius=length(centre*vec2(.95,1.09));
    float onset=.79*min(radius/20.,1.)+.055*rand;
    vec2 box=abs(fract(tile)-.5);
    if(max(box.x,box.y)<.505*smoothstep(onset,onset+.148,wave))discard;
   }
   vec3 color=vec3(242.,244.,241.)/255.;
   float drag=smoothstep(.042,.068,phase);
   float shade=mask(q-vec2(.11,.16),lo,hi,aa+.66);
   color-=vec3(.095,.083,.064)*shade*drag;
   // In the tilted view each fragment on the visible apron maps to its
   // corresponding upper edge along the camera ray.
   vec2 ray=max(beam,vec2(.0001)),edge=(q-hi)/ray;
   float h=max(edge.x,edge.y);
   vec2 cap=q-ray*h;
   if(h>0.&&h<.76*pitch&&min(cap.x-lo.x,cap.y-lo.y)>=-.0001){
    bool east=edge.x>edge.y;
    float v=east?(cap.y-lo.y)/1.2:(cap.x-lo.x)/1.15;
    float seam=1.-smoothstep(.003,.018,abs(fract(v+.5)-.5));
    vec3 side=east?vec3(.639,.548,.412):vec3(.76,.67,.522);
    side+=.032*seed(vec2(floor(v),east?1.:2.))-.055*seam;
    if(h<.125)side+=.127;
    if(h>.653)side-=.07;
    color=side;
   }
   float top=drag*mask(q,lo,hi,aa);
   if(top>0.){
    vec3 page=vec3(1.,.999,.99);
    vec2 s=abs(fract(tile+.5)-.5);
    float line=1.-smoothstep(.001,.004+aa,min(s.x,s.y));
    float dotInk=1.-smoothstep(aa*.84,aa*1.84,length(fract(tile*2.+.5)-.5)*.58);
    page-=dotInk*vec3(.206,.169,.102)*(1.-pitch);
    vec3 porcelain=vec3(.94,.91,.843)+.073*(rand-.5)-.038*line;
    color=mix(color,mix(page,porcelain,pitch),top);
   }
   gl_FragColor=vec4(color,1.);
  }`
})
const paper=new T.Mesh(new T.PlaneGeometry(360,360),pageMaterial)
paper.name='Dot · 绘图纸';paper.rotation.x=-PI*.5;paper.frustumCulled=false;paper.renderOrder=-1
function prepareOpening(t){
 if(options.reduced)t=1
 const u=clamp((t-.255)/.745),rise=u*(1.24-.24*u)
 // Only A1 has individually registered tool contacts. Other buildings are
 // complete, grounded miniatures with one scale for furniture, roof and frame.
 for(const e of view.buildings.values())Bay.Models.raise(e,e===home?rise:1)
}
function paperCamera(t,cam){
 if(t>=.994)return cam
 const tilt=hinge(t)*Math.acos(view.eye.y)
 const yaw=smooth(.273,.449,t)*Math.atan2(view.eye.x,view.eye.z)
 const align=smooth(.721,.994,t),q=board(t),aspect=width/height
 forward.set(sin(yaw)*sin(tilt),cos(tilt),cos(yaw)*sin(tilt))
 right.set(cos(yaw),0,-sin(yaw))
 up.crossVectors(forward,right)
 const w=mix(max(22.4,20.7*aspect),max(21.85,19.7*aspect),hinge(t))
 const h=w/aspect,k=1-align
 const lens=toolsCamera
 lens.copy(cam,false)
 lens.left=-.5*w*k+cam.left*align;lens.right=.5*w*k+cam.right*align
 lens.top=.5*h*k+cam.top*align;lens.bottom=-.5*h*k+cam.bottom*align
 lens.position.copy(forward).multiplyScalar(115)
 lens.position.x+=home.x+sheet.left+q*sheetWidth*.5
 lens.position.z+=home.z+sheet.back+q*sheetDepth*.5
 lens.position.y+=1.02*hinge(t)+1.7*smooth(.48,.61,t)
 lens.position.lerp(cam.position,align)
 lens.quaternion.setFromRotationMatrix(basis.makeBasis(right,up,forward))
 lens.updateProjectionMatrix();lens.updateMatrixWorld(true)
 paperInk.beam.value.set(forward.x/forward.y,forward.z/forward.y)
 return lens
}
const faded=[],growing=[]
function hide(o){
 if(o?.visible){o.visible=false;faded.push(o)}
}
function sprout(o,k,whole=false){
 if(!o?.visible||k===1)return
 if(k<.004){hide(o);return}
 growing.push(o,o.scale.x,o.scale.y,o.scale.z,o.position.y)
 if(whole)o.scale.multiplyScalar(k)
 else o.scale.y*=k
 o.position.y*=k
 // Static roots normally keep their baked transform. The construction
 // pass temporarily borrows them, including their fixed GLB children.
 if(!o.matrixAutoUpdate)o.updateMatrix()
}
const lampScale=t=>smooth(.676,.785,t)
function streets(t){
 const standard=smooth(.64,.768,t),lamps=lampScale(t)
 for(const e of view.buildings.values()){
  if(e===home||!e.root.visible)continue
  const at=e.kind==='A3'?.542:e.kind==='A2'?.606:.666
  sprout(e.root,smooth(at,at+.171,t),true)
 }
 for(const e of view.plantings){
  if(!e.root.visible)continue
  const start=.542+min(.142,.005*hypot(e.x-home.x,e.z-home.z))
  sprout(e.root,e.kind==='lamp'?lamps:smooth(start,start+.154,t),true)
 }
 for(const [i,town] of (Bay.Street?.towns||[]).entries()){
  if(i!==0){if(t<.735)hide(town);continue}
  for(const o of town.children){
   const name=o.name
   // Wires are fitted to two separate supports in world coordinates. Seat
   // them only when both pole tops are at the surveyed height.
   if(name.startsWith('ways.span')){if(t<.77)hide(o);continue}
   if(name.startsWith('岸草')||name==='竹篱'){sprout(o,smooth(.559,.728,t));continue}
   const k=name==='ways.lamp'?lamps:name==='箩'||name==='翻匾'?smooth(.698,.79,t):standard
   sprout(o,k,true)
  }
 }
 for(const o of view.town.children){
  if(o.name==='移动投影'&&t<.905)hide(o)
  if(o.name.startsWith('远轨')||o.name.startsWith('动车'))if(t<.743)hide(o)
 }
}
function beginOpening(renderer,scene,cam){
 if(!S.opening||!home)return
 const t=clamp(S.progress),lens=paperCamera(t,cam)
 if(typeof document!=='undefined'&&document.body?.style){
  const style=document.body.style
  style.setProperty('--dot-surface','1')
  if(options.reduced)return
  style.setProperty('--dot-city',String(.57*smooth(.526,.784,t)))
  style.setProperty('--dot-title',String(smooth(.756,.866,t)*(1-smooth(.951,.999,t))))
 }
 if(options.reduced)return
 // Only borrow nodes for the colour and shadow passes. Model culling, LOD,
 // navigation and the next frame must see the exact original transforms.
 if(t<.666){
  paperInk.phase.value=t;paperInk.pull.value=board(t);paperInk.pitch.value=hinge(t)
  paper.position.set(home.x,.039,home.z)
  scene.add(paper)
 }
 if(t<.255)hide(view.town)
 else if(t<.955){
  if(t<.482){
   for(const o of view.town.children)if(o!==home.root)hide(o)
  }else{
   streets(t)
   for(const c of Bay.Life?.locals||[])sprout(c.root,smooth(.786,.915,t),true)
   for(const c of Bay.Life?.birds||[])sprout(c.root,smooth(.784,.931,t),true)
   sprout(Bay.player?.root,smooth(.819,.931,t),true)
  }
 }
 function restore(){
  if(paper.parent)paper.removeFromParent()
  for(const o of faded)o.visible=true
  for(let i=0;i<growing.length;i+=5){
   const o=growing[i]
   o.scale.set(growing[i+1],growing[i+2],growing[i+3])
   o.position.y=growing[i+4]
   if(!o.matrixAutoUpdate)o.updateMatrix()
   o.updateMatrixWorld(true)
  }
  faded.length=growing.length=0
 }
 restore.camera=lens
 return restore
}

function clear(){
 n=0;occupied.length=0;visible=false;guides.visible=false
 for(const o of pointers)o.visible=false
 for(const w of workers)w.root.visible=false
 if(debug){debug.tips.length=0;debug.hands.length=0;debug.building=null}
}
function arrow(i,p,pressure,amount=1,dir=1,scale=1){
 if(!p||amount<.025||distanceToEdge(p)<-7||pointers[i].visible)return
 const c=pens[i],o=pointers[i],r=size*scale*40
 const near=gapFromPlayer(p),a=amount*smooth(-1,9,near)*smooth(-5,2,distanceToEdge(p))
 if(a<.08)return
 const reach=r*(1-pressure*.089)*a
 // Turn about the tip as it approaches the edge instead of flipping its tail.
 const space=dir===1?width-p.x:p.x
 const danger=gapFromPlayer(offset(p,dir*reach*.35,reach*.64))
 const dodge=(guard.x-p.x)*dir>0?1-smooth(-.2*reach,.57*reach,danger):0
 const turn=max(1-smooth(0,reach*1.14,space),dodge)
 const twist=(.066*(1-pressure)-1.14*turn)*dir
 o.scale.set(reach*dir,reach,reach);o.rotation.z=twist
 o.position.set(p.x,-p.y,72);o.visible=visible=true
 const cx=reach*(.34*dir*cos(twist)+.63*sin(twist)),cy=reach*(.63*cos(twist)-.34*dir*sin(twist))
 mist(offset(p,cx,cy+2*size),reach*.56,reach*.52,ink,.32*a)
 if(pressure>.01){
  const radius=(15.5-3*pressure)*size
  circle(p,radius,white,.76*pressure,3*size)
  circle(p,radius,c,pressure,1.75*size)
  handle(p,c,pressure,true)
 }
 occupied.push([p.x+cx,p.y+cy,reach*.51])
 if(debug)debug.tips.push({i,x:p.x,y:p.y,pressure,world:p.world})
}
function mitten(side,glove,arm,x,y,z){
 glove.position.set(x,y,z)
 arm.position.set(.741*side,-.216,.34)
 tmp.copy(glove.position).sub(arm.position)
 arm.scale.x=tmp.length();arm.quaternion.setFromUnitVectors(axisX,tmp.normalize())
 glove.rotation.z=Math.atan2(y+.216,x-.741*side)
}
// Keep the same blue builder, shoes and gloves from the window scene.
// The waiting clock never advances the street or the construction clock.
const blank=new T.Color(0xf2f4f1)
let waitingTime=0,paintedAt=-1
function firstMark(t){
 const {root,body,eyes,sides}=workers[0]
 const step=smooth(0,.026,t),press=windowAt(t,.008,.045,.012),leave=smooth(.035,.071,t)
 const radius=mix(clamp(min(width,height)*.072,25,45),22*size,step)
 const r=radius*(1-leave)
 if(r<.45)return
 const time=waitingTime+8.5*t,cycle=time%4.9
 const lift=windowAt(cycle,.81,2.19,.42)*(1-step)
 const breath=sin(time*2.36),turn=.07*sin(time*1.42)+.11*lift
 const x=width*.5-radius*1.27*step-31*size*leave
 const ground=height*.5-mix(17*size,.406*radius,step)
 const y=ground-radius*(.34*sin(PI*step)+.43*sin(PI*leave))
 root.position.set(x,-y,83);root.scale.setScalar(r);root.visible=visible=true
 body.rotation.set(-.035+.024*breath+.152*press,mix(turn,.35,step),.027*breath-.086*lift-.119*press)
 eyes.position.set(.024*sin(time*1.59)+.036*step,-.043-.034*press,.994)
 eyes.scale.y=.096+.904*smooth(.012,.094,abs((time%3.87)-2.66))
 mist({x,y:ground+1.017*radius},1.42*r,.326*r,ink,.265*(1-leave))
 for(const {side,shoe,glove,arm} of sides){
  const stride=side*sin(PI*step)
  shoe.position.set(side*.393,-.887+.128*stride,.276+.156*stride)
  shoe.rotation.set(.142*stride,.15*step,.082*side)
  const wave=side>0?lift:0,a=sin((cycle-.88)*9.6)*wave
  const gx=side*(1.065+.087*wave+.158*a+.022*breath)
  const gy=-.409+.034*side*breath+.864*wave-.046*a
  const reach=side>0?press:0
  mitten(side,glove,arm,mix(gx,1.27,reach),mix(gy,-.406,reach),.478+.192*reach)
 }
}
function work(i,p,dir,amount,grip=1,arc=0,scale=1,reach=1.52){
 if(!p||amount<.024||workers[i].root.visible||distanceToEdge(p)<0)return
 const {root,body,eyes,sides}=workers[i]
 const radius=19.8*size*scale
 const stride=sin(clock*17+i*1.54)
 let x=p.x+dir*radius*reach*(1+.207*(1-grip)),y=p.y-radius*(.45+arc+.085*abs(stride))
 // Put the body on the free side, then reach back to the projected contact.
 if(x<radius||x>width-radius){dir=-dir;x=p.x+dir*radius*reach}
 const place={x,y}
 let free=min(distanceToEdge(place)-3,gapFromPlayer(place)-2)
 for(const [a,b,r] of occupied)free=min(free,hypot(x-a,y-b)-r)
 const u=amount*smooth(.39,1.22,free/radius),r=radius*u
 if(u<.087)return
 root.position.set(x,-y,83);root.scale.setScalar(r);root.visible=visible=true
 occupied.push([x,y,r*1.21])
 body.rotation.set(-.077+.052*grip,-.224*dir,.075*stride+.102*dir*grip)
 eyes.position.set(-.048*dir,-.043,.994)
 const blink=(clock*1.09+i*.376)%2.29
 eyes.scale.y=.105+.895*smooth(.002,.075,abs(blink-.817))
 mist(offset(place,1,r*1.04),r*1.35,r*.396,ink,.492)
 const active=grip*smooth(.69,.96,u)
 for(const {side,shoe,glove,arm} of sides){
  shoe.position.set(side*.393,-.887+side*stride*.098,.276+side*stride*.114)
  shoe.rotation.set(.104*side*stride,-.22*dir,.082*side)
  const g=side===-dir?active:0
  const gx=mix(side*1.04,(p.x-x)/r,g),gy=mix(-.413-.116*side*stride,(y-p.y)/r,g)
  mitten(side,glove,arm,gx,gy,.468+g*.219)
  if(debug&&side===-dir)debug.hands.push({i,x,y,r,g,tx:p.x,ty:p.y,gx:x+gx*r,gy:y-gy*r,world:p.world})
 }
 if(active>.2)mist(p,r*.642,r*.642,coats[i],active*.6)
}
function pickup(i,p,t,from,grab,release,to,direction=1,scale=1){
 if(!p||t<=from||t>=to)return
 const before=1-smooth(from,grab,t),after=smooth(release,to,t)
 const k=min(52*size*scale,max(0,(direction>0?width-p.x:p.x)-14*size)/1.17)
 const tip=before||after?offset(p,k*direction*(before+after*1.17),k*(before-.68*after)):p
 const pressure=windowAt(t,grab-.005,release+.009,.009)
 const show=windowAt(t,from,to,min(.022,(to-from)*.19))
 arrow(i,tip,pressure,show,direction,scale)
 snap(p,pens[i],(t-release)/.04)
}

const cottage=(phase,p,t=home.rise)=>anchor(home,phase,fitted(p),t)
// Draft the actual A1 footing on the paper. Coordinates here are in fitted
// metres, so the drawing and the first masonry course coincide through tilt.
const spanX=4.97*1.19,backZ=-2.97,frontZ=2.55
const desk=(x,z,y=.046)=>local(home,[x,y,z])
function fill(points,c,a){
 const [p,q,r,s]=points
 quad(p.x,p.y,q.x,q.y,r.x,r.y,s.x,s.y,c,a)
}
function planView(t){
 const move=smooth(.145,.243,t),give=1-move
 const k=mix(.344,1,move),left=mix(4.8,7.7,smooth(1,1.4,width/height))*give
 const depth=mix(-.21,mix(-6.5,-4.65,smooth(1,1.4,width/height)),give)
 const p=(x,z)=>desk(x*k+left,z*k+depth+.21*k,.049+sin(PI*move)*.47)
 const rect=(x1,z1,x2,z2)=>[p(x1,z1),p(x2,z1),p(x2,z2),p(x1,z2)]
 const style=0x376bb3,rule=0x719abe
 const target=[desk(-spanX,backZ),desk(spanX,backZ),desk(spanX,frontZ),desk(-spanX,frontZ)]
 const appear=smooth(.109,.139,t),opacity=appear*(1-smooth(.361,.435,t))
 const hint=windowAt(t,.121,.248,.019),stroke=clamp(size*k,.49,1.3)
 if(hint>0){
  frame(target,rule,hint*.58,true,false)
  for(let i=0;i<4;i++){
   const a=target[i],b=target[(i+1)%4],c=target[(i+3)%4]
   poly([blend(a,b,.049),a,blend(a,c,.091)],style,hint*.86,2*size)
  }
  const q=desk(0,-.21)
  segment(offset(q,-7,0),offset(q,7,0),rule,hint,1.15)
  segment(offset(q,0,-7),offset(q,0,7),rule,hint,1.15)
 }
 if(opacity>.002){
  const paper=rect(-spanX,backZ,spanX,frontZ)
  const rise=sin(move*PI)
  for(let j=1;j<=5;j++){
   const a=stroke*(j*1.64+rise*6.4)
   fill(paper.map(q=>offset(q,a*.53,a)),0x493e33,(.047+.03*rise)*opacity)
  }
  fill(paper,0xffedb9,opacity)
  poly(paper,0xa68a57,.93*opacity,1.46*stroke,0,true)
  const mat=rect(-5.65,-2.716,5.65,2.296)
  fill(mat,0xe2f3fb,opacity);poly(mat,style,.81*opacity,1.35*stroke,0,true)
  for(let i=-17;i<=17;i++)segment(p(i*.311,-2.696),p(i*.311,2.276),rule,opacity*(i%4?.23:.39),stroke*.89)
  for(let i=-7;i<=7;i++)segment(p(-5.63,i*.311-.21),p(5.63,i*.311-.21),rule,opacity*(i%4?.23:.39),stroke*.89)
  // A timber veranda, side rooms and swing arcs make the plan legible even
  // as the drawing rotates and recedes. No readable caption before 安吉.
  const wall=(a,b,c,d,w=2.27)=>segment(p(a,b),p(c,d),style,opacity*.89,stroke*w)
  poly(rect(-5.327,-2.416,5.327,1.989),style,opacity,stroke*2,0,true)
  for(const x of [-5.327,-3.55,-1.78,0,1.78,3.55,5.327]){
   for(const z of [-2.416,1.989])square(p(x,z),stroke*2.25,0x225484,opacity)
  }
  wall(-5.327,1.292,-.617,1.292);wall(.617,1.292,5.327,1.292)
  for(const d of [-1,1]){
   const x=d*3.54
   wall(x,-2.416,x,-.681);wall(x,.297,x,1.292);wall(x,-.68,x+d*.96,-.68,1.5)
   const arc=[]
   for(let j=0;j<=9;j++)arc.push(p(x+d*.968*cos(j*PI/18),-.68+.968*sin(j*PI/18)))
   poly(arc,style,opacity*.82,stroke*1.16)
  }
  for(let j=0;j<8;j++)wall(3.78,-2.175+.197*j,5.106,-2.175+.197*j,1.38)
  for(let j=0;j<5;j++)wall(-5.02,-2.138+.238*j,-3.855,-2.138+.238*j,1.38)
  poly(rect(-1.93,-1.696,1.93,-.287),style,opacity*.7,stroke*1.33,0,true)
  wall(-.617,1.292,-.617,1.989,1.32);wall(.617,1.292,.617,1.989,1.32)
  const stick=p(-.56,-.51),tip=p(.55,-1.456)
  segment(stick,tip,style,opacity,1.96*stroke)
  for(let j=0;j<3;j++){
   const q=blend(stick,tip,.29+.269*j),x=-.505+j*.296,z=-.89-j*.231
   for(const d of [-1,1]){
    const a=p(x+.28+d*.362,z+d*.116),b=p(x+.506+d*.435,z+d*.263)
    quad(q.x,q.y,a.x,a.y,b.x,b.y,(q.x+b.x)*.5,(q.y+b.y)*.5,style,opacity*.83)
   }
  }
  const grip=paper[3]
  frame(paper,orange,windowAt(t,.125,.265,.014),false,true)
  const magnet=windowAt(t,.212,.287,.02)
  if(magnet>0){
   segment(desk(-10.04,-.21),desk(10.04,-.21),magenta,magnet*.77,1.36*size)
   segment(desk(0,-7.22),desk(0,8.7),magenta,magnet*.77,1.36*size)
   handle(desk(0,-.21),magenta,magnet*.79)
  }
  pickup(1,grip,t,.111,.144,.244,.274,-1,.97)
 }
}
function draft(t){
 if(t<=.01)return
 const a=desk(sheet.left,sheet.back),k=board(t)
 const x=mix(sheet.left,sheet.right,k),z=mix(sheet.back,sheet.front,k)
 const corner=desk(x,z),tip=desk(spanX,frontZ)
 const show=smooth(.011,.027,t),hold=windowAt(t,.027,.167,.016)
 if(t<.422){
  const light=show*(1-smooth(.296,.422,t))
  if(k>.002){
   const edges=[a,desk(x,sheet.back),corner,desk(sheet.left,z)]
   const edgeLight=smooth(4*size,15*size,min(...edges.map(distanceToEdge)))
   frame(edges,blue,light*edgeLight,false,k>.036)
  }
  handle(a,blue,light,true);snap(a,blue,(t-.014)/.054)
 }
 if(t>.108&&t<.442)planView(t)
 if(t>.175&&t<.42){
  // The stop and the elbow both come from the actual lane centre lines.
  const s=plan.stops.A01,z=plan.streets.find(r=>r.city===0&&r.main).path[0][1]
  const path=[[s.x,s.z],[s.x,z],[-10,z],[-6,z],[-1.3,z]].map(([x,z])=>project([x,.052,z]))
  const fraction=smooth(.19,.296,t),alpha=windowAt(t,.176,.42,.039)
  const front=sweep(path,fraction,violet,alpha,2.19*size,7.4*size)
  for(let i=0;i<path.length;i++)if(i===0||i===1||i===4)if(fraction*4>=i)handle(path[i],violet,alpha)
  pickup(2,front,t,.165,.189,.298,.343,-1,.86)
 }
 if(home.rise<.27){
  let grip=corner
  if(t<.032)grip=offset(a,22*size*(1-smooth(.015,.032,t)),17*size*(1-smooth(.015,.032,t)))
  if(t>.167){
   const q=smooth(.167,.256,t)
   grip=q===1?tip:offset(blend(corner,tip,q),11*size*sin(q*PI),-23*size*sin(q*PI))
  }
  if(t>.259){
   const y=max(.046,pose(home,0,[spanX,.291*fit.y,frontZ])[1])
   grip=desk(spanX,frontZ,y)
   frame([desk(-spanX,backZ,y),desk(spanX,backZ,y),grip,desk(-spanX,frontZ,y)],blue,smooth(.259,.282,t))
  }
  arrow(0,grip,hold+smooth(.254,.267,t),smooth(.014,.03,t))
  snap(corner,blue,(t-.157)/.039)
 }
}
function plinth(t){
 const corners=[[4.97,.291,2.55],[-4.97,.291,2.55],[-4.97,.291,-2.97],[4.97,.291,-2.97]]
 const footprint=corners.map(p=>local(home,pose(home,0,fitted(p),t)))
 frame(footprint,blue,1-smooth(.27,.305,t))
 const beam=describe(home)?.find(1,...fitted([1.346,3.22,2.835]))||fitted([1.346,3.22,2.835])
 const top=pose(home,1,beam,t),seat=.291*fit.y
 top[1]=max(seat,top[1])
 const pull=local(home,top),foot=local(home,[beam[0],seat,beam[2]])
 let point=footprint[0]
 if(t>=.27&&t<.413){
  const [right,left,backLeft,backRight]=footprint
  const spine=local(home,[beam[0],seat,-2.97*fit.z])
  const edge=width-9*size
  const clip=backRight.x>edge?blend(right,backRight,clamp((edge-right.x)/(backRight.x-right.x))):backRight
  const u=smooth(.27,.356,t),alpha=1-smooth(.373,.413,t)
  // Two strokes close the perimeter together. The active tip then marks the post.
  sweep([right,left,backLeft,spine],u*1.5,blue,alpha*.77,1.78*size)
  const trace=sweep([right,clip,spine,foot],u,blue,alpha,2.25*size)
  point=t<.356?trace:foot
 }
 if(t>=.371){
  point=pull
  const a=windowAt(t,.371,.601,.018)
  const posts=[[-4.6,2.44],[4.6,2.44],[4.825,-2.905],[-4.825,-2.905]]
  const rim=posts.map(([x,z])=>local(home,[x*fit.x,top[1],z*fit.z]))
  frame(rim,blue,a)
  for(let i=0;i<4;i++){
   const [x,z]=posts[i]
   segment(local(home,[x*fit.x,seat,z*fit.z]),rim[i],blue,a*.83,1.45*size,5.3*size)
  }
  segment(foot,pull,blue,a,1.5*size,4.4*size)
  if(t>.585)point=offset(pull,-37*size*smooth(.585,.629,t),-13*size*smooth(.585,.629,t))
  snap(pull,blue,(t-.585)/.043)
 }
 const pressure=windowAt(t,.016,.278,.008)+windowAt(t,.28,.591,.009)
 arrow(0,point,pressure,1-smooth(.598,.629,t))
 snap(footprint[0],blue,(t-.27)/.043)
}
function pattern(t){
 if(t>.286)return
 const stonePoint=objectPoint(stone,[-.46,.181,.09])
 if(t>.025){
  frame([[-.687,.181,.431],[.687,.181,.431],[.687,.181,-.431],[-.687,.181,-.431]].map(p=>objectPoint(stone,p)),orange,windowAt(t,.025,.273,.018))
  pickup(1,stonePoint,t,.025,.063,.252,.282,-1,.95)
 }
}
function raiseBamboo(t){
 for(let i=0;i<2;i++){
  const o=beams[i],dir=i?1:-1,pen=i?1:2
  const grip=objectPoint(o,[dir*1.822,.061,.062])
  const start=.336+i*.008,release=.508+i*.017
  if(t>start-.029&&t<release+.018){
   const a=windowAt(t,start-.029,release+.018,.018)
   const ends=[-1,1].map(d=>objectPoint(o,[d*2.378,0,0]))
   poly(ends,pens[pen],a*.68,1.22*size,4.6*size)
   for(const v of ends)handle(v,pens[pen],a*.88)
   const dest=local(home,fitted([dir*(2.384+1.822),2.966,2.713]))
   segment(grip,dest,pens[pen],a*.64,1.5*size,5*size)
  }
  if(!i||t<=release)pickup(pen,grip,t,.28+i*.022,start-.002,release,release+.044,dir,.92)
  else{
   const roof=cottage(3,[3.79,3.3,3.23])||grip,q=smooth(release,.579,t)
   const cursor=offset(blend(grip,roof,q),34*size*sin(q*PI),-22*size*sin(q*PI))
   arrow(pen,cursor,1-smooth(release,release+.009,t),1,dir,.92+.08*q)
   snap(grip,orange,(t-release)/.035)
  }
 }
}
function roof(t){
 const grip=cottage(3,[3.79,3.3,3.23])
 if(!grip)return
 const corners=[[-5.28,3.4,3.2],[5.28,3.4,3.2],[5.28,3.4,-3.2],[-5.28,3.4,-3.2]]
 const at=corners.map(v=>cottage(3,v)),rest=corners.map(v=>cottage(3,v,1))
 const a=windowAt(t,.539,.778,.021)
 frame(at,orange,a,t<.566,t>.563)
 const align=windowAt(t,.609,.771,.022)
 if(align>0){
  frame(rest,magenta,align*.82,true,false)
  for(let i=0;i<4;i++){
   segment(at[i],rest[i],magenta,align,1.65*size,4.3*size)
   handle(rest[i],magenta,align)
  }
 }
 if(t>=.578){
  const after=smooth(.758,.801,t)
  arrow(1,after?offset(grip,after*size*52,-after*size*16):grip,windowAt(t,.578,.766,.008),1-after)
 }
 snap(grip,orange,(t-.756)/.039)
}
function finishHome(t){
 // A pair of hands settles the outermost frames, then moves inwards by one bay
 // at a time. Each glove is locked at the mesh vertex throughout contact.
 if(t>.726&&t<.908){
  for(let i=0;i<2;i++){
   const side=i?1:-1
   const pane=j=>cottage(8+j,[(3.925-1.57*j)*side,1.78,1.48])
   let p=pane(0),grip=smooth(.732,.76,t)
   for(let j=0;j<2;j++){
    const start=.808+j*.035,q=smooth(start,start+.017,t),next=pane(j+1)
    if(q>0){p=q===1?next:blend(p,next,q);grip*=1-sin(PI*q)}
   }
   if(i&&t>.877){
    const q=smooth(.877,.897,t),top=cottage(11,[1.2,.286,2.845])
    p=blend(p,top,q);grip*=1-sin(PI*q)
   }
   if(p&&(!i||t<.897))work(i,p,side,windowAt(t,.741+.022*i,i?.927:.909,.026),grip,i?mix(.073,-.31,smooth(.877,.897,t)):.073)
   for(let j=0;j<3;j++)snap(pane(j),coats[i],(t-.808-j*.035)/.027,.81)
  }
 }
 if(t>=.897&&t<.984){
  const step=i=>cottage(11+i,[1.28,.286-.093*i,2.845+.2*i])
  let p=step(0),grip=1
  for(let i=0;i<2;i++){
   const u=.903+i*.023,q=smooth(u,u+.013,t),next=step(i+1)
   if(q>0){p=q===1?next:blend(p,next,q);grip*=1-sin(q*PI)}
  }
  work(1,p,1,1-smooth(.951,.984,t),grip,-.31)
  for(let j=0;j<3;j++)snap(step(j),orange,(t-.903-.023*j)/.023,.86)
 }
 if(t>.638&&t<.787&&mooring){
  const p=objectPoint(mooring,[0,-.054,.19])
  work(3,p,-1,windowAt(t,.638,.787,.03),windowAt(t,.669,.759,.015),.11,.93)
  snap(p,violet,(t-.75)/.033)
 }
 if(t>.806&&t<.975){
  const p=objectPoint(fern,[.134,.578,.065])
  work(2,p,1,windowAt(t,.806,.975,.032),windowAt(t,.838,.961,.017),-1.64,1,.951)
  snap(p,green,(t-.944)/.029)
 }
 if(t>.889&&t<.994){
  const p=cottage(5,[-3.83,2.53,2.55])
  if(p){
   work(5,p,-1,windowAt(t,.889,.994,.026),windowAt(t,.912,.965,.015),.04)
   glint(p,(t-.949)/.05)
  }
 }
 if(t>.721&&t<.855&&lamp?.page){
  // The main pass has already restored the lamp. Track its temporary
  // on-screen scale while the worker approaches the shade.
  const k=lampScale(S.progress),p=local(lamp,[.72*k,3.69*k,0])
  work(4,p,-1,windowAt(t,.721,.855,.028),windowAt(t,.752,.827,.015),-1.84,.93,.61)
  glint(p,(t-.804)/.051)
 }
}
function opening(){
 if(!home)return
 const t=home.rise
 clock=S.progress*8.5
 if(debug)debug.building='A1'
 if(S.progress<.071&&!Bay.params.has('p'))firstMark(S.progress)
 if(S.progress<.442)draft(S.progress)
 if(!home.page)return
 if(t>=.27&&t<.629)plinth(t)
 if(t<.286)pattern(t)
 if(t>.28&&t<.578)raiseBamboo(t)
 if(t>.539&&t<.801)roof(t)
 if(t>.638)finishHome(t)
}

function draw(renderer,sceneCamera){
 clear()
 if(!kitReady||options.reduced||!S.opening)return
 worldCamera=sceneCamera
 const player=Bay.player
 guard.set(-500,-500,-500,1)
 if(player&&S.progress>.819){
  const base=player.root?.position||player,scale=player.root?.scale.y||2
  const y=base.y||0,feet=project([base.x,y,base.z]),head=project([base.x,y+1.74*scale,base.z])
  const r=clamp((feet.y-head.y)*.27,10,46)
  guard.set(feet.x,head.y+r*.58,feet.y-r*.31,r)
 }
 opening()
 paint(renderer,false)
}
function standby(renderer,dt){
 if(!kitReady||!S.waiting)return
 waitingTime+=dt
 if(waitingTime-paintedAt<1/24-.0001)return
 paintedAt=waitingTime
 clear();guard.set(-500,-500,-500,1)
 firstMark(0);paint(renderer,true)
}
function paint(renderer,alone){
 if(!visible&&!n)return
 guides.visible=n>0
 if(n){
  lines.setDrawRange(0,n)
  for(const attr of Object.values(lines.attributes)){
   attr.clearUpdateRanges();attr.addUpdateRange(0,n*attr.itemSize);attr.needsUpdate=true
  }
 }
 const saved=renderer.autoClear
 try{
  renderer.autoClear=alone
  if(alone)editor.background=blank
  else renderer.clearDepth()
  renderer.render(editor,camera)
 }finally{editor.background=null;renderer.autoClear=saved}
}
Bay.Dot={init,preparePanels,resize,update,draw,standby,clear,prepareOpening,beginOpening}
if(debug)Bay.Dot.debug=debug
})()

