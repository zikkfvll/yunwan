/* Streets and the life between houses. Measurements in metres. */
(()=>{
'use strict'
if(!window.THREE)return
const {T,V,make,Model,materials:{sheet,bright,glazing}}=ModelKit,{plan,Nav,rng,garden,state:S,settings:O}=Bay
const {sin,cos,PI,ceil,floor,max,min,abs,hypot}=Math,H=PI/2,R=rng(91821),choose=a=>a[floor(R()*a.length)]
const towns=[],groups=[],waters=[],scenes={},trucks={},flags=[]
function add(o,c,x=0,y=0,z=0,a=0){o.position.set(x,y,z);o.rotation.y=a;towns[c].add(o);return o}
function item(c,id,x,z,fn,y=0,a=0,cast=true){
 const object=make(id,m=>m.using(sheet,()=>fn(m)),cast)
 scenes[id]=add(object,c,x,y,z,a);return object
}
function orient(c){
 return [['#315846','#55783c','#7b9648','#92ae4e','#c2ce68'],['#377554','#629353','#719f52','#9fc05c','#c0ce6a'],['#6e673d','#889041','#a59941','#c7a74d','#b5934f'],['#395e44','#497e55','#6d9457','#8cb173','#b9c56c']][c]
}
function* earth(){
 let budget=0
 const tiles=new Map(),obtain=(x,z,c)=>{
  const key=[floor(x/14),floor(z/14),c].join('/')
  if(!tiles.has(key)){const m=new Model('岸草 '+key);m.paint=sheet;tiles.set(key,[m,c])}
  return tiles.get(key)[0]
 }
 for(const [x,z,c] of garden.grasses){
   if(++budget%400===0)yield
   const m=obtain(x,z,c),a=R()*PI*2,k=R()*.67+.21,ink=orient(c),t=choose(ink.slice(1))
   if(Bay.Shuttle?.reserve?.(x,z,.21)){for(let j=0;j<6;j++)R();continue}
   for(let i=0;i<5;i++){
    const p=a+i*2.413,dx=cos(p)*.08*k,dz=sin(p)*.08*k,bx=x+dx*1.23,bz=z+dz*1.23
    m.face([[bx-dz*.32,.001,bz+dx*.32],[bx+dx*(1.02+i*.12),k*(.08+R()*.23),bz+dz*.937],[bx+dz*.32,.001,bz-dx*.32]],i===3?ink[0]:t)
   }
   if(R()<.08)m.gem(x,.039,z,.092,.065,.12,'#99946d',0,[.3,a,.1])
 }
 for(const [c,x,z,r,n] of garden.beds){
  if(++budget%124===0)yield
  const m=obtain(x,z,c),ink=orient(c),a=R()*6.28
  // Consume exactly the same seeded values when leaving room for
  // a footbridge. Flower colours on the other islands stay put.
  if(Bay.Shuttle?.reserve?.(x,z,r*1.16)){
   const take=n<21?0:n<53?36:n>65?9:3
   for(let j=0;j<take;j++)R()
   continue
  }
  if(n<21){
    m.gem(x,r*.26,z,r*.88,r*.71,r*.69,c===0?'#7f8065':'#9b9883',0,[.13,a,.09])
    m.gem(x+r*.64,r*.156,z+r*.12,r*.44,r*.35,r*.48,'#afaa8e',0,[0,a,.05])
  }else if(n<53){
    for(let i=0;i<9;i++){
     const b=a+i*2.4,l=r*(.4+R()*.48),f=cos(b)*l,g=sin(b)*l,h=r*(.29+R()*.88),p=choose(ink)
     m.face([[x,.03,z],[x+f*.47-g*.18,h*.71,z+g*.47+f*.18],[x+f,h*.89,z+g],[x+f*.49,h*.87,z+g*.49]],p)
     m.face([[x,.03,z],[x+f*.49,h*.87,z+g*.49],[x+f,h*.89,z+g],[x+f*.47+g*.18,h*.71,z+g*.47-f*.18]],choose(ink))
    }
  }else{
    for(let i=0;i<4;i++){let b=i*2.399+a,t=i===0?0:r*.48,k=i===0?r*.64:r*(.28+R()*.34)
     m.gem(x+sin(b)*t,k*.676,z+cos(b)*t,k,k*.957,k*.91,ink[i],0,[.05,b,.13])
    }
    if(n>65){
     const col=choose([['#f5cd4b','#fffbde','#fd8e46'],['#e58b7b','#fee5d4','#f8fbef'],['#ffa239','#bf4c26','#ffe9a0'],['#fde5da','#e199ab','#d4c2eb']][c])
     for(let j=0;j<5;j++){
       const t=j*2.4+a,d=r*(j?.36:0),xx=x+sin(t)*d,zz=z+cos(t)*d,y=r*(.825+R()*.243)
       m.gem(xx,y,zz,r*.204,r*.177,r*.205,col)
       m.gem(xx+r*.041,y+r*.124,zz+r*.051,r*.087,r*.089,r*.087,'#ffce64')
     }
    }
  }
 }
 // Articulated clusters have no individual shadow-map passes. The contact field is in the paving shader.
 for(const [m,c] of tiles.values()){
  if(++budget%26===0)yield
  const g=m.finish(false);towns[c].add(g);const s=g.children[0]?.geometry?.boundingSphere
  // Grass is built directly in town coordinates. Dot still updates the
  // root explicitly when growing the opening, forcing its fixed children.
  g.matrixAutoUpdate=false
  for(const mesh of g.children)mesh.matrixAutoUpdate=false
  if(s)groups.push([g,s.center.x,s.center.z,s.radius])
 }
}
// Each tile keeps its mesh, contact field, local bounds, and exact index
// interval. Share static arrays only among neighbours that enter the first
// view together. This avoids loading a distant tile on a direct arrival.
function* packGrass(view){
 const {camera,scene}=view,clip=new T.Frustum(),pv=new T.Matrix4()
 const project=()=>clip.setFromProjectionMatrix(pv.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
 project()
 const pending=[],packets=[],changed=[]
 for(const [g,x,z,r] of groups){
  const o=g.children[0],geo=o.geometry,p=geo.boundingSphere.center
  const near=hypot(view.mid.x-x,view.mid.z-z)<r+max(view.w,view.h)*1.09&&clip.intersectsObject(o)
  pending.push({o,geo,near,u:view.right.dot(p),v:view.back.dot(p),d:view.eye.dot(p),
    n:geo.attributes.position.count,count:geo.index.count})
 }
 pending.sort((a,b)=>a.n-b.n)
 yield
 while(pending.length){
  const seed=pending.pop(),batch=[seed]
  let n=seed.n,total=seed.count
  for(let i=pending.length-1;i>=0;i--){
   const q=pending[i]
   if(q.near!==seed.near||q.o.parent.parent!==seed.o.parent.parent||n+q.n>26500)continue
   const u=q.u-seed.u,v=q.v-seed.v
   if(u*u+.25*v*v>400)continue
   n+=q.n;total+=q.count
   batch.push(q);pending.splice(i,1)
  }
  if(batch.length<2)continue
  // Opaque grass faces retain the front-to-back direction of the fixed lens.
  batch.sort((a,b)=>b.d-a.d)
  for(const key of ['position','normal','color']){
   const data=new Float32Array(n*3),attr=new T.BufferAttribute(data,3)
   let at=0
   for(const {geo,n} of batch){
    data.set(geo.attributes[key].array,at);at+=n*3
    geo.setAttribute(key,attr)
   }
  }
  const index=new Uint16Array(total),ix=new T.BufferAttribute(index,1)
  let base=0,start=0
  for(const {geo,n,count} of batch){
   const src=geo.index.array
   for(let i=0;i<count;i++)index[start+i]=base+src[i]
   geo.setIndex(ix);geo.setDrawRange(start,count)
   base+=n;start+=count
  }
  packets.push(batch)
  yield
 }
 // Only expand a visible tile over consecutive visible intervals. Restore
 // the graph after drawing, including for later Dot and alternate cameras.
 function restore(){
  for(const tile of changed){tile.o.visible=true;tile.geo.drawRange.count=tile.count}
  changed.length=0
 }
 const before=scene.onBeforeRender,after=scene.onAfterRender
 scene.onBeforeRender=function(r,s,cam,...args){
  if(changed.length)restore()
  before.call(this,r,s,cam,...args)
  if(cam!==camera||S.opening||!view.town.visible||max(view.w,view.h)<72)return
  project()
  for(const batch of packets){
   let head=null
   for(const tile of batch){
    const {o,geo}=tile
    if(!o.visible||!o.parent.visible||!o.parent.parent.visible||!o.layers.test(cam.layers)||
       o.material!==sheet||o.castShadow||!clip.intersectsObject(o)){head=null;continue}
    if(!head){head=tile;continue}
    if(head.geo.drawRange.count===head.count)changed.push(head)
    head.geo.drawRange.count+=tile.count
    o.visible=false;changed.push(tile)
   }
  }
 }
 scene.onAfterRender=function(r,s,cam,...args){
  if(changed.length)restore()
  after.call(this,r,s,cam,...args)
 }
}
function orchard(){
 // Moss, boulders and low rows behind the entrance. These are outside the walking mask.
 const wall='#786853',rail='#9b7746'
 item(0,'竹篱',0,0,m=>{
   for(const [x,z,len,a] of plan.fences){
     m.group(x,0,z,a,()=>{
      const n=ceil(len/.628)
      for(let j=0;j<=n;j++){
       const u=len*j/n,h=.784+.16*R()
       m.cyl(u,h/2,0,.061,h,j%2?wall:rail,8,.93)
       m.cyl(u,h-.065,0,.062,.023,'#65573b',9)
       m.cyl(u,h+.012,0,.052,.026,'#d5c582',8,.9)
      }
      for(let y of [.299,.624])m.rod([-.094,y,.068],[len+.092,y,.068],.039,'#aa8b55',8)
      for(let j=0;j<=n;j++)m.box(len*j/n,.625,.088,.063,.102,.073,'#4b4434')
     })
   }
   for(let [x,z] of plan.boulders){
     m.gem(x,.146,z,.522,.43,.351,'#87896f',1,[.1,R()*3,.1])
     for(let j=0;j<7;j++)m.gem(x+.387*cos(j),.21+R()*.169,z+.264*sin(j),.13,.24,.118,choose(orient(0)),0,[.55,R()*3,.44])
   }
   // A clipped tea hedge has older, denser sides and a loose spring flush.
   // Keep the original two hulls and their seed stream. A few top faces
   // split around an interior point, so the paired leaves catch the light
   // without widening the hedge or changing its baked shadow silhouette.
   const bed=m.buckets.get(m.paint),sprig=rng(81943)
   const {p,n,c,i:indices}=bed
   // The two hulls share a topology. Weld duplicate points once, then
   // keep distinct facets only for overlapping pairs of new leaves.
   const palette=['#63883f','#79963c','#6e9b43','#759a4d'].map(hex=>new T.Color(hex))
   const hedge=new T.Color('#66823d')
   const source=[],faces=[]
   function form(rx,ry,rz,angles){
    const unit=new Model()
    unit.gem(0,0,0,rx,ry,rz,hedge,1,angles)
    const shape=unit.buckets.get(unit.paint)
    if(!faces.length){
     const seen=new Map(),a=shape.p
     for(let k=0;k<a.length;k+=3){
      const key=a[k]+'/'+a[k+1]+'/'+a[k+2]
      if(!seen.has(key)){seen.set(key,source.length);source.push(k)}
      faces.push(seen.get(key))
     }
    }
    return shape
   }
   function flush(shape,x,y,z,ink,crown){
    const a=shape.p,b=shape.n,begin=indices.length,base=p.length/3
    const red=.563*ink.r+.067,lime=.563*ink.g+.135,blue=.563*ink.b+.033
    // Flatten along each clipped row. Older leaves wrap around the sides.
    for(const q of source){
     const up=b[q+1],tint=(crown?.658:.544)+.209*up+.311*(sprig()-.5)
     const nx=b[q]*(up>0?.24:.61)+.354*(sprig()-.5),ny=up+.195,nz=b[q+2]*.69+.433*(sprig()-.5)
     const f=1/Math.sqrt(nx*nx+ny*ny+nz*nz)
     p.push(a[q]+x,a[q+1]+y,a[q+2]+z)
     n.push(nx*f,ny*f,nz*f)
     c.push(red*tint,lime*tint,blue*tint)
    }
    for(const v of faces)indices.push(base+v)
    const end=indices.length
    for(let t=begin;t<end;t+=3){
     const a=indices[t]*3,b=indices[t+1]*3,d=indices[t+2]*3
     const up=(n[a+1]+n[b+1]+n[d+1])/3
     if(up<.305||sprig()>(crown?.274:.122))continue
     const k=p[a+1]<=min(p[b+1],p[d+1])?0:p[b+1]<p[d+1]?1:2
     const u=indices[t+k]*3,v=indices[t+(k+1)%3]*3,w=indices[t+(k+2)%3]*3
     const focus=.534+.156*sprig(),left=(1-focus)*(.319+.362*sprig()),right=1-focus-left,e=p.length
     for(let q=0;q<3;q++){
      p.push(focus*p[u+q]+left*p[v+q]+right*p[w+q])
      n.push(n[u+q]);c.push(c[u+q]*.814)
     }
     indices[t+k]=e/3
     // The original base point now belongs to both shoots. Keep it
     // darker, with the fold and the two distal tips facing the sky.
     const first=p.length/3,green=sprig(),one=.846+.264*green,two=.48+.353*green
     for(const q of [v,e,w]){
      const gain=q===e?.817:1.058*(q===v?one:two)
      p.push(p[q],p[q+1],p[q+2])
      n.push(n[q],n[q+1],n[q+2])
      c.push(.337*gain,.516*gain,.109*gain)
     }
     indices.push(u/3,first,first+1,u/3,first+1,first+2)
    }
    // A clipped shoulder can meet a downward-facing facet. Correct only
    // normals that have crossed its plane; keep the original shoot layout.
    for(let t=begin;t<indices.length;t+=3){
     const u=indices[t]*3,v=indices[t+1]*3,w=indices[t+2]*3
     const ax=p[v]-p[u],ay=p[v+1]-p[u+1],az=p[v+2]-p[u+2]
     const bx=p[w]-p[u],by=p[w+1]-p[u+1],bz=p[w+2]-p[u+2]
     const dx=ay*bz-az*by,dy=az*bx-ax*bz,dz=ax*by-ay*bx
     for(let j=t;j<t+3;j++){
      const q=indices[j]*3
      if(n[q]*dx+n[q+1]*dy+n[q+2]*dz>=0)continue
      const f=.625/Math.sqrt(dx*dx+dy*dy+dz*dz)
      const x=n[q]+f*dx,y=n[q+1]+f*dy,z=n[q+2]+f*dz
      const k=1/Math.sqrt(x*x+y*y+z*z)
      n[q]=x*k;n[q+1]=y*k;n[q+2]=z*k
     }
    }
   }
   for(let j=0;j<7;j++){
    const h=.36+.177*j,base=form(.6,h*.73,.683),top=form(.547,.257,.466,[.12,j,.21])
    for(let i=0;i<12;i++){
     const x=-29.22+i*.721,z=59.4-.69*j+.3*sin(i*.336)
     flush(base,x,h*.54-.171,z,hedge,false)
     flush(top,x+.123,h-.095,z-.075,choose(palette),true)
    }
   }
   for(let p of plan.trees.filter(t=>t[0]===0)){
    const [,k,x,z,s]=p
    for(let j=0;j<7;j++){
     const a=j*2.399+.7,u=.48*s*cos(a),v=.48*s*sin(a)
     m.gem(x+u,.116*s,z+v,.331*s,.29*s,.322*s,choose(orient(0)),0,[0,a,.12])
     for(let r=0;r<3;r++){
      const q=a+r*.83
      m.face([[x+u*.39,.155,z+v*.45],[x+u*.86+.258*cos(q),s*.68,z+v*.94+.172*sin(q)],[x+u+.39*cos(q),s*.46,z+v+.41*sin(q)]],choose(orient(0)))
     }
    }
   }
 })
}
function traffic(m,key){
 const van=key==='van',pickup=key==='truck',old=key==='oldcar',paint=pickup?'#7ca7a5':van?'#c5d3c7':old?'#884235':'#e7e7d9',tyre='#273340',metal='#65777b',glass='#345061',cream='#fff2d4'
 if(key==='scooter'){
  for(let s of [-1,1]){
    m.ring(s*.579,.238,0,.192,.044,tyre,[0,0,0])
    m.cyl(s*.579,.238,0,.142,.072,metal,14,1,[H,0,0])
    m.rod([s*.579,.23,0],[s*.39,.629,0],.041,metal)
  }
  m.box(0,.31,0,.986,.146,.324,paint,.048)
  m.box(-.303,.519,0,.475,.348,.355,'#5b9390',.071)
  m.box(-.303,.74,0,.556,.105,.38,tyre,.042)
  m.box(.447,.6,0,.109,.64,.384,paint,.061,[0,0,.22])
  m.rod([.38,.683,0],[.31,1.02,0],.031,metal)
  m.rod([.31,1.02,-.299],[.31,1.02,.299],.024,tyre)
  m.ball(.38,.974,0,.086,.081,.108,cream)
  m.box(-.688,.866,0,.339,.341,.384,'#df9a3e',.048)
  m.box(-.688,.996,0,.36,.03,.399,cream)
  return
 }
 for(let d of [-1,1]){
  for(let e of [-1,1]){
   m.cyl(d*1.476,.338,e*.841,.338,.185,tyre,18,1,[H,0,0])
   m.cyl(d*1.476,.338,e*.938,.218,.063,'#99a7a9',16,1,[H,0,0])
   m.cyl(d*1.476,.338,e*.973,.105,.021,metal,12,1,[H,0,0])
  }
  m.box(2.263*d,.476,0,.145,.147,1.79,metal,.06)
  m.box(2.33*d,.596,0,.029,.142,.395,'#377d80')
  m.box(2.287,.729,d*.578,.046,.196,.393,cream,.023)
  m.box(-2.287,.737,d*.627,.053,.197,.287,'#c94131',.03)
 }
 m.box(0,.639,0,4.57,.546,1.821,paint,.095)
 if(van||pickup){
   m.box(1.334,1.291,0,1.78,.94,1.779,paint,.116)
   m.box(2.164,1.438,0,.118,.55,1.608,glass,.052,[0,0,.211])
   m.box(1.304,1.81,0,1.797,.163,1.826,paint,.065)
   m.box(-.916,.74,0,2.609,.171,1.782,metal)
   if(van){
    m.cyl(-.959,1.292,0,.761,2.55,'#86afaf',20,1,[0,0,H]);m.box(-.903,2.067,0,.376,.118,.395,'#e0dec5')
    for(let d of [-1,0,1])m.ring(-.923+d*.847,1.29,0,.762,.036,cream,[0,H,0])
   }else{
    for(let j=0;j<6;j++)m.cyl(-1.65+j%3*.7,1.18,(floor(j/3)-.5)*.713,.331,.632,'#a57946',12,1.13)
    for(let j=0;j<22;j++)m.gem(-1.65+j%3*.7+.132*cos(j),1.473,(floor(j/3)%2-.5)*.713+.175*sin(j),.172,.19,.177,choose(orient(0)))
    m.box(-2.226,1.103,0,.079,.568,1.8,paint)
   }
   for(let e of [-1,1]){
    m.box(1.312,1.452,e*.887,1.204,.476,.038,glass,.031)
    m.box(1.923,1.157,e*.972,.194,.13,.138,metal,.042)
    m.box(.818,1.053,e*.906,.165,.039,.042,metal)
    if(pickup)for(let j=0;j<3;j++)m.box(-.942,.981+.178*j,e*.888,2.651,.144,.072,paint)
   }
 }else{
  m.box(.038,.906,0,4.251,.256,1.792,paint,.115)
  m.box(-.23,1.205,0,2.81,.56,1.653,glass,.167)
  m.box(-.28,1.465,0,2.413,.118,1.69,paint,.064)
  for(let d of [-1,1]){
   m.box(-.26,1.204,d*.82,.104,.481,.041,metal)
   m.box(1.17,1.061,d*.958,.198,.133,.184,paint,.042)
  }
 }
}
function poles(){
 // Use the same camera-space cutaway as the houses. Only foreground fragments
 // that cover the traveller are affected, including the lettering on a plate.
 function clearView(mat){
  mat.onBeforeCompile=shader=>{
   Object.assign(shader.uniforms,Bay.Models.common)
   shader.vertexShader='varying vec3 wayPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
    #include <begin_vertex>
    vec4 wayLocal=vec4(transformed,1.);
    #ifdef USE_INSTANCING
     wayLocal=instanceMatrix*wayLocal;
    #endif
    wayPoint=(modelMatrix*wayLocal).xyz;
   `)
   shader.fragmentShader='varying vec3 wayPoint;uniform vec3 bayFocus,bayEye;uniform float bayWidth;\n'+Bay.Models.reveal+'\n'+shader.fragmentShader.replace('#include <color_fragment>',`
    #include <color_fragment>
    vec3 offsetWay=wayPoint-bayFocus;
    float alongWay=dot(offsetWay,bayEye);
    if(alongWay>.54){
     float radWay=avatarEdge(offsetWay-bayEye*alongWay);
     float grainWay=fract(52.982*fract(dot(floor(gl_FragCoord.xy),vec2(.06711,.005838))));
     if(radWay<=0.||grainWay>smoothstep(0.,.36,radWay))discard;
    }
   `)
  }
  mat.customProgramCacheKey=()=> 'ways-2'
  return mat
 }
 const hardware=clearView(Bay.Cast.cloth.clone())
 Bay.Climate?.accent?.(hardware)
 const enamel=clearView(new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}))
 function fitting(key,mat=hardware){
  const o=Bay.Cast.part('ways.'+key,false,mat)
  o.scale.setScalar(o.geometry.userData.pivot[0]);o.castShadow=true
  return o
 }
 const {signposts,lines}=garden.ways
 for(const [c,k,x,z,s,a] of garden.spots){
  if(['scooter','oldcar','van','car','truck'].includes(k)){
    const cooked='parked-'+k,vehicle=Bay.Cast.library.has(cooked)?add(Bay.Cast.part(cooked),c,x,0,z,a):item(c,k+x,x,z,m=>traffic(m,k),0,a)
    vehicle.scale.setScalar(s);vehicle.castShadow=true;vehicle.name=cooked;scenes[k+x]=vehicle;continue
  }
  if(k==='lamp'||k==='power'||k==='post'){
   // A lamp keeps its original pole, head, animation and light-source vertex.
   // The fitted sleeve, retaining ring and footing share the surveyed yaw.
   const hardwareKey=k==='power'?'power'+c:k
   scenes[k+x]=add(fitting(hardwareKey),c,x,0,z,a)
  }
  if(k==='guide'){
   const board=signposts.find(q=>q[0]===c&&q[1]===x&&q[2]===z)
   const obj=item(c,k+x,x,z,m=>{
    m.child(fitting('guide'),0,0,0)
    const {right,back,eye}=Bay.View
    const vertical=hypot(eye.x,eye.z)
    for(let j=0;j<2;j++){
     const [word,[dx,dz]]=board[j+3],y=j===0?3.685:2.944
     // Invert foreshortening on the vertical sign, matching a step of the
     // traveller in the fixed orthographic view for all four road bearings.
     const du=dx*right.x+dz*right.z,dv=-(dx*back.x+dz*back.z)*eye.y/vertical
     const side=du<0?-1:1
     const pointer=fitting('pointer',enamel)
     pointer.castShadow=false
     m.child(pointer,side*.991,y,.229,[0,0,Math.atan2(dv,du)])
     m.text(word,-side*.241,y-.004,.218,1.899,.632,'#fff7db',null,0,750,'"PingFang SC","Microsoft YaHei"')
     const label=m.root.children[m.root.children.length-1]
     // Lettering is one flat sheet. A two-sided draw covers both
     // orientations without a separate pass for the invisible face.
     label.material=clearView(label.material.clone())
     label.material.forceSinglePass=true
     label.name=word
    }
   },0,a)
   obj.userData.directions=board.slice(3)
  }
 }
 lines.forEach(([city,x,z,a,X,Z,A,h],index)=>{
  const line=fitting('span'+index)
  line.castShadow=false
  scenes['线缆'+index]=add(line,city,(x+X)*.5,h,(z+Z)*.5)
 })
}

function props(){
 for(let [c,x,z,yaw] of [[0,-1,67.99,PI],[2,148,-4.98,PI]]){
  item(c,'凳'+c,x,z,m=>{
   if(c===0){
    m.box(0,.376,0,2.122,.113,.472,'#b8ad8c',.035)
    for(const d of [-1,1])m.box(.789*d,.167,0,.227,.333,.399,'#837f6c',.026)
   }else{
    for(let j=0;j<4;j++)m.box(0,.398,-.173+j*.113,2.144,.07,.098,j%2?'#965732':'#ad6c44',.024)
    for(let k of [-1,1]){m.box(.859*k,.202,0,.109,.398,.336,'#314c4c');m.box(.859*k,.514,-.198,.049,.66,.058,'#314c4c')}
    for(let j=0;j<2;j++)m.box(0,.646+.139*j,-.202,2.14,.11,.059,'#8e5035',.019)
   }
  },0,yaw).scale.set(1.615,2,2)
 }
 item(0,'火坑',-5.6,58.078,m=>{
  m.cyl(0,.087,0,.192,.174,'#47372f',11,1.24);m.cyl(0,.219,0,.234,.091,'#583c34',16,1.038)
  m.ring(0,.248,0,.24,.018,'#373632')
  for(let j=0;j<6;j++){const a=j*1.054;m.gem(.118*cos(a),.263,.108*sin(a),.091,.04,.065,'#892b18',0,[0,a,.2])}
  m.using(bright,()=>m.ball(0,.282,0,.147,.044,.151,'#fc8a35'))
 }).scale.setScalar(1.79)
 item(0,'火光',-5.6,58.078,m=>{m.using(bright,()=>{
  for(let i=0;i<6;i++)m.cyl(.092*cos(i*3.33),.08+.024*(i%3),.09*sin(i*3.33),.069,.171+.046*(i%3),i%2?'#ffad32':'#ffe082',5,.019,[0,1,i*.125-.3])
 })},.528,0,false).scale.setScalar(1.74)
 item(0,'箩',3.5,58.04,m=>{
  // Splayed bamboo legs, two braces and a circular seat. Both grips
  // stay outside the seat throughout the half-turn, including the lift.
  for(const d of [-1,1]){
   for(const k of [-1,1]){
    m.cyl(.266*d,.026,.168*k,.033,.052,'#593e2b',8)
    m.rod([.266*d,.038,.168*k],[.134*d,.786,.106*k],.026,'#8a5f37',8,.87)
    m.cyl(.196*d,.434,.135*k,.027,.022,'#b28850',8)
   }
   m.rod([-.233,.226,.153*d],[.233,.226,.153*d],.014,'#775334',7)
   m.rod([.177*d,.54,-.126],[.177*d,.54,.126],.015,'#775334',7)
  }
  m.cyl(0,.79,0,.212,.06,'#6b472e',18,1.075)
  m.cyl(0,.8305,0,.214,.021,'#a57945',18)
 }).scale.setScalar(2)
 item(0,'翻匾',3.5,58.04,m=>{
   m.cyl(0,0,0,.387,.058,'#b18841',20,1.062);m.ring(0,.026,0,.399,.024,'#71471d')
   for(let i=0;i<24;i++){
    const phi=i*2.3989,d=.063*Math.sqrt(i);m.cyl(cos(phi)*d,.062,sin(phi)*d,.03,.149,i%3?'#f7c760':'#e09441',7,.26,[1.435,0,phi])
   }
 },1.74,.736).scale.setScalar(2)
 item(1,'镜',58,69.17,m=>{
  m.cyl(0,.049,0,.191,.097,'#7f825d',10);m.cyl(0,.681,0,.048,1.279,'#446054',9)
  m.cyl(0,1.418,0,.129,.425,'#566b61',12,1.333,[1.36,0,0])
  for(let k of [-1,1])m.cyl(0,1.418+k*.049,k*.211,.154,.049,k===1?'#bf9154':'#344443',13,1,[1.36,0,0])
 }).scale.setScalar(1.852)
 for(let [x,z] of [[52,74.1],[56.3,77.03],[60.86,74.492]]){
  item(1,'石塔'+x,x,z,m=>{
   m.cyl(0,-.626,0,.523,.831,'#969885',13,.76)
   m.cyl(0,-.203,0,.518,.128,'#baba9e',15,1)
   m.ball(0,.268,0,.459,.548,.444,'#c6c5ab',12)
   for(let k=0;k<5;k++){
    let a=k*2*PI/5
    m.cyl(.431*sin(a),.233,.431*cos(a),.127,.077,'#414b46',12,1,[H,0,-a])
   }
   m.cyl(0,.834,0,.284,.32,'#b0af96',10,.615)
   m.cyl(0,1.03,0,.48,.13,'#999980',10,.97)
   m.cyl(0,1.229,0,.417,.267,'#b9ba9f',9,.47)
   m.ball(0,1.504,0,.173,.232,.173,'#b0b293',10)
  })
 }
 // A pair of flush brass studs at the fruit shop.
 const brass=sheet.clone()
 Object.assign(brass,{polygonOffset:true,polygonOffsetFactor:-5/64,polygonOffsetUnits:-40})
 Bay.Climate?.accent?.(brass,'ground')
 item(1,'路口',105.38,52,m=>m.using(brass,()=>{
  for(const j of [-1,1])m.face(Array.from({length:16},(_,i)=>[j*.345+.12*cos(i*PI/8),0,-.12*sin(i*PI/8)]),'#b69e7a')
 }),0,0,false)
 item(2,'控制台',144,-9.53,m=>{
   for(let k of [-1,1])m.box(.336*k,.432,0,.05,.866,.284,'#324c4b')
   m.box(0,.873,0,.919,.145,.403,'#226261',.028)
   m.box(0,.928,0,.474,.065,.255,'#28373b',.021)
   for(let k of [-1,1]){m.cyl(.128*k,1.009,0,.017,.113,'#e7c588',8);m.ball(.128*k,1.077,0,.046,.046,.046,'#eb7442')}
 }).scale.setScalar(1.93)
 item(2,'白线',0,0,m=>m.using(brass,()=>{
    // Inlaid wayfinding line, interrupted by the actual pedestrian crossing.
    for(const [x0,z0,x,z] of [[140,-19.87,140,-17.82],[140,-10.02,140,-9.515],[140,-9.515,143.32,-9.515]]){
      const n=.0465/hypot(x-x0,z-z0),dx=(z-z0)*n,dz=(x0-x)*n
      m.face([[x0-dx,0,z0-dz],[x-dx,0,z-dz],[x+dx,0,z+dz],[x0+dx,0,z0+dz]],'#fffdef')
    }
 }),0,0,false)
 item(3,'水尺',167,61.3,m=>{
   m.box(0,.819,0,.27,1.64,.109,'#784d34')
   for(let j=0;j<9;j++){
    m.box(0,.14+j*.169,.058,.165,.165,.027,j%2?'#ae4633':'#efecd4')
    m.box(-.038,.144+j*.169,.075,.087,.012,.01,'#40352b')
   }
   m.box(0,1.705,0,.86,.353,.126,'#315649',.033)
   m.text('万楼',0,1.714,.074,.68,.225,'#fff4da','#315649')
 },0,.423).scale.set(1.32,1.61,1.32)
 fitReceiver()
}
// Radio lab · two aligned rows, one physical train. The four brass standoffs
// sit on the first-floor glazing plane, behind the front edge of the reveal.
let recorder,lamps,needle,dataset=null,lastCell=-1
const sample={second:11,cycle:0,passing:false},lampMatrix=new T.Matrix4()
const ledRows=Array.from({length:34},()=>new T.Vector4())
function bezelLight(){
 const piece=recorder.children.find(o=>o.material===sheet)
 if(!piece)return
 const finish=piece.material=sheet.clone()
 finish.customProgramCacheKey=()=>'receiver-34'
 finish.onBeforeCompile=s=>{
  s.uniforms.ledRows={value:ledRows}
  s.vertexShader='varying vec3 cellPoint;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n cellPoint=position;')
  s.fragmentShader='varying vec3 cellPoint; uniform vec4 ledRows[34];\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
   if(cellPoint.z>.298&&abs(cellPoint.x)<.936){
    int column=int(clamp(floor(8.5-cellPoint.x/.105),0.,16.));
    int row=cellPoint.y<2.042?1:0;
    vec4 windowLED=ledRows[17*row+column];
    vec2 mid=vec2((8.-float(column))*.105,2.113-.142*float(row)+.5*(windowLED.w-.101));
    vec2 d=max(abs(cellPoint.xy-mid)-vec2(.036,.487*windowLED.w),vec2(0.));
    float edge=1.-smoothstep(.0,.036,length(d));
    outgoingLight+=windowLED.rgb*(edge*(.015+.087*ycSky.y));
   }
   #include <opaque_fragment>`)
 }
 Bay.Climate?.accent?.(finish)
}
const colours=['#e57349','#79e0c8','#ffb15b','#c0ffea','#633e35','#1e5a56'].map(k=>new T.Color(k))
function fitReceiver(){
 if(!Bay.Exhibits?.experiment)return
 // Project the instrument just clear of the deep right reveal. Seat each
 // standoff on the glazing at z=48.252 and brace its outer end.
 const reach=.515
 recorder=item(3,'刻度',177.16,48.252+reach,m=>{
   for(const side of [-1,1])for(const y of [1.83,2.40]){
    m.cyl(.867*side,y,.091-reach/2,.04,.182+reach,'#9c7049',10,1,[H,0,0])
    for(const z of [.159,-reach+.023])m.cyl(.867*side,y,z,.074,.046,'#d09b68',10,1,[H,0,0])
   }
   m.box(0,2.115,.223,2.007,.815,.082,'#b98a52',.029)
   m.box(0,2.115,.286,1.956,.758,.044,'#163a3e',.018)
   for(const a of [-1,1])for(const b of [-1,1])m.cyl(.939*a,2.115+.336*b,.315,.014,.014,'#ffdf94',7,1,[H,0,0])
   m.using(bright,()=>{
     for(let i=0;i<4;i++)m.box(-.836+i*.062,2.317+i*.018,.315,.038,.05+.036*i,.014,'#ffe6a5')
     for(let i=0;i<=16;i+=4)m.box((8-i)*.105,1.833,.315,.014,.039,.014,'#9ebda5')
     m.box(.153,2.315,.315,1.448,.013,.014,'#498681')
   })
   needle=make('列车位置',n=>n.using(bright,()=>{
    for(const k of [-1,1])n.box(k*.053,2.042,0,.012,.327,.006,'#fff6d2')
    for(const k of [-1,1])n.box(0,2.042+k*.161,0,.107,.01,.006,'#fff6d2')
    n.box(0,2.266,0,.015,.062,.006,'#fff6d2')
   }),false)
   m.child(needle,0,0,.344)
   lamps=new T.InstancedMesh(new T.BoxGeometry(1,1,1),new T.MeshBasicMaterial(),34)
   lamps.name='蜂窝连接 · 保持与改变偏好'
   lamps.instanceColor=new T.InstancedBufferAttribute(new Float32Array(34*3),3)
   lamps.instanceColor.setUsage(T.DynamicDrawUsage)
   m.child(lamps,0,0,0)
 },0,0,false)
 if(Bay.Climate)bezelLight()
 updateReceiver(null)
}
function updateReceiver(tr){
 if(!recorder)return
 const experiment=Bay.Exhibits.experiment(),count=experiment.seconds.length
 // Read the real cab, including the two hidden reset positions. No free-running timer.
 const u=!tr?.head||O.reduced?10.5/count:Nav.clamp((tr.bandX[1]-tr.head.x)/(tr.bandX[1]-tr.bandX[0]))
 const cell=min(count-1,floor(u*count))
 sample.second=cell+1;sample.cycle=tr?.cycle||0;sample.passing=!!tr?.onBridge
 const v=Bay.View,x1=v.buildings?.get('X1')
 recorder.visible=!S.opening&&v.w<97&&x1?.active==='X1'&&!(x1.opacity<.85)
 if(lastCell===cell&&experiment===dataset)return
 const moved=dataset!==experiment
 for(let j=0;j<2;j++)for(let i=0;i<count;i++){
  const id=j*count+i,ok=experiment.seconds[i][j?'after':'before']
  if(moved){
   // Broken service has a shorter lamp as well as a different colour.
   const h=ok?.101:.046
   lampMatrix.makeScale(.077,h,.016).setPosition((8-i)*.105,2.113-.142*j+(h-.101)*.5,.316)
   lamps.setMatrixAt(id,lampMatrix)
  }
  const colour=colours[(i===cell?2:i<cell?0:4)+Number(ok)]
  lamps.setColorAt(id,colour)
  ledRows[id].set(colour.r,colour.g,colour.b,ok?.101:.046)
 }
 if(moved){lamps.instanceMatrix.needsUpdate=true;lamps.computeBoundingSphere()}
 lamps.instanceColor.needsUpdate=true;needle.position.x=(8-cell)*.105
 lastCell=cell;dataset=experiment
}
function lake(){
 for(let [x,z,a,r] of [[43.8,73.63,-.41,1],[70.9,74.8,.13,1],[35.8,70.35,.74,.81],[165.13,69.84,-.8,.98]]){
   const c=x>145?3:1
   const boat=item(c,'船'+x,x,z,m=>{
    m.box(0,.058,0,3.386,.281,1.185,'#604331',.113)
    for(let j=0;j<12;j++)m.box(-1.54+.281*j,.202,0,.264,.045,.984,'#b48852')
    for(let d of [-1,1]){
      m.tube([[-2.326,.557,0],[-1.453,.38,d*.539],[.02,.267,d*.59],[1.431,.354,d*.56],[2.269,.478,0]],.069,'#956738')
      m.box(-.123,1.187,d*.567,2.126,.092,.118,'#704935')
      for(let k of [-1,1]){
        m.cyl(.852*k-.123,.742,d*.482,.046,.981,'#765437',8)
        m.rod([d*1.63,.267,k*.49],[d*2.293,.414,0],.105,'#674535')
      }
    }
    for(let j=-4;j<=4;j++)m.box(-.123,1.495-.02*j*j,j*.159,2.17,.093,.179,'#3b5757',0,[-j*.233,0,0])
    m.rod([1.71,.52,-.8],[1.23,-.15,1.46],.038,'#a07d4d')
    m.box(1.312,.07,1.164,.177,.035,.632,'#a07d4d',0,[.3,0,.03])
   },-.853,a)
   boat.scale.setScalar(r);waters.push(boat)
 }
}
function signs(){
 // A short waystone at the foot of the tea hill, outside the travel and
 // mounting envelope. Its face shares the orientation of the lane.
 item(1,'龙井路石',.99,22.36,m=>{
  m.ao(.04,.007,-.036,1.84,.99,.29)
  m.box(0,.107,0,1.47,.214,.71,'#817b65',.057)
  m.box(0,.251,0,1.36,.083,.65,'#b1ab91',.025)
  m.box(0,.875,0,1.19,1.17,.441,'#c6bca0',.065)
  m.box(0,1.476,0,1.284,.08,.544,'#87826f',.028)
  m.box(0,1.56,0,1.41,.1,.616,'#b6ac93',.033)
  m.box(0,.985,.224,1.048,.643,.027,'#2a5046',.012)
  m.text('龙井村',0,1.073,.2402,.94,.323,'#fff5d8',null,0,780,'"PingFang SC","Microsoft YaHei"')
  m.root.children.at(-1).material.forceSinglePass=true
  const gold='#f4c575'
  m.rod([.216,.809,.245],[-.22,.809,.245],.019,gold,6)
  for(const k of [-1,1])m.rod([-.217,.809,.245],[-.119,.809+k*.071,.245],.018,gold,6)
  for(const x of [-.471,.471])m.ball(x,1.262,.245,.025,.025,.016,'#b09d62',6)
  for(const k of [-1,1])m.gem(.838*k,.145,-.037,.156,.154,.195,'#85836d',1,.937*k)
 },0,.42)

 // The brass arrow points into the bridge. Only the lettering rotates to face
 // the fixed camera, so opposite banks always give reciprocal directions.
 const glaze=Bay.Cast.cloth.clone()
 // The paving uses a negative offset. Match its slope bias on the thin inlay
 // instead of raising the walking surface or disabling depth tests.
 Object.assign(glaze,{polygonOffset:true,polygonOffsetFactor:-3/64,polygonOffsetUnits:-24})
 const gild=glaze.clone();gild.polygonOffsetFactor=-4/64;gild.polygonOffsetUnits=-32
 Bay.Climate?.accent?.(glaze,'ground')
 Bay.Climate?.accent?.(gild,'ground')
 // A single plane of colour inlays keeps the soles level with the deck.
 const stud=make('ways.stud',m=>{
  const ray=(r,j)=>[r*cos(j*PI/24),0,-r*sin(j*PI/24)]
  m.using(glaze,()=>{
   for(const [r,R,tint] of [[.796,.841,'#40564d'],[.739,.796,'#d9a96d'],[.661,.739,'#285748'],[0,.661,'#35685a']])
    for(let k=0;k<48;k++)m.face([ray(r,k),ray(R,k),ray(R,k+1),...(r?[ray(r,k+1)]:[])],tint)
  })
  m.using(gild,()=>{
   for(let j=1;j<8;j++){
    const [x,,z]=ray(.705,j*3)
    m.face(Array.from({length:8},(_,i)=>[x+.023*cos(i*PI/4),0,z-.023*sin(i*PI/4)]),'#ffebbd')
   }
   for(let j of [-1,1]){
    const wedge=[[.492,0,.24*j],[.593,0,.24*j],[.817,0,0],[.703,0,0]]
    m.face(j>0?wedge:wedge.reverse(),'#ffe4a7')
   }
  })
 },false)
 for(const v of plan.ports){
  const ux=(v.b[0]-v.a[0])/v.length,uz=(v.b[1]-v.a[1])/v.length
  for(const j of [-1,1]){
   const [x,z]=j<0?v.a:v.b,city=j<0?v.fromCity:v.toCity
   const target=plan.towns[j<0?v.toCity:v.fromCity]
   const bearing=-Math.atan2(-j*uz,-j*ux)
   const o=item(city,'桥名'+v.id+j,x+j*1.24*ux,z+j*1.24*uz,m=>{
    m.child(stud.clone(),0,0,0,bearing)
    m.text(target,0,0,0,1.027,.651,'#fff1c9',null,[-H,0,PI/5],750,'"PingFang SC","Microsoft YaHei"')
    Object.assign(m.root.children.at(-1).material,{forceSinglePass:true,polygonOffsetFactor:-6/64,polygonOffsetUnits:-48})
   },0,0,false)
   o.userData.heading=[-j*ux,-j*uz]
  }
 }
}

// Five close-up stalls. Measurements use the local unscaled survey of each
// shop. A single Blender batch per counter shares the street lighting and
// its owner's visibility. None of these fittings occupies walking space.
const wares=[]
let steam,cook,wasClosed=false,lastPress=-8
function kitchenSteam(){
 // Light, depth-tested vapour just above the hot plate. The real awning
 // masks the rising ends. The second pair exits through the louvres above.
 // Bake both billboards into one depth-tested draw, leaving the canopy opaque.
 const material=new T.ShaderMaterial({
  transparent:true,depthWrite:false,
  uniforms:{heat:{value:new T.Vector3()}},
  vertexShader:`
   varying vec2 flow;
   void main(){
    flow=uv;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
   }
  `,
  fragmentShader:`
   uniform vec3 heat;
   varying vec2 flow;
   void main(){
    float vent=step(1.5,flow.y), h=flow.y-2.*vent;
    float t=heat.x-.63*vent, x=flow.x, jet=heat.y;
    x-=vent*h*h*(.115+.065*sin(.64*t));
    float a=t*1.71-5.45*h;
    float waviness=sin(.98*t-4.04*h)*h;
    float u=x-.289-.053*sin(a)-h*(.022+.068*waviness);
    float v=x-.606-.041*cos(.8*a+1.7)-h*(.088+.069*waviness);
    float w=.021+h*(.067+.012*jet)+vent*(.019+.084*h);
    vec2 q=vec2(u,v)/w;
    vec2 gust=exp2(-1.45*q*q)*vec2(.78+.22*sin(a),.59+.33*sin(.84*a+1.56));
    float fade=smoothstep(.0,.139,h)*(1.-smoothstep(.196,1.,h));
    float alpha=fade*(.245+.09*jet)*(gust.x+gust.y);
    alpha*=mix(1.,.51+.23*jet+.09*heat.z,vent);
    gl_FragColor=vec4(mix(vec3(1.,.95,.811),vec3(.579,.515,.401),heat.z),alpha);
    #include <colorspace_fragment>
   }
  `
 })
 const g=new T.BufferGeometry(),xyz=[],uv=[],right=Bay.View.right
 // Local metres, measured at the griddle and the upper edges of the grating.
 for(const [x,y,z,w,h,k] of [[-.33,2.69,.626,1.73,1.17,0],[-.419,5.27,-.393,1.87,1.48,2]]){
  for(const i of [0,1,2,0,2,3]){
   const u=+(i===1||i===2),v=+(i>1),d=w*(u-.5)
   xyz.push(x+right.x*d,y+h*v,z+right.z*d);uv.push(u,v+k)
  }
 }
 g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 const mesh=new T.Mesh(g,material)
 mesh.name='铁板上方的热气'
 mesh.renderOrder=2;mesh.visible=false
 return mesh
}
async function fitCounters(){
 if(!Bay.Cast?.ingest||!Bay.load)return
 try{
  await Bay.load('assets/rig-stalls.js')
  await Bay.Cast.ready()
  for(const id of ['A2','H6','H7','B3','X5']){
   const e=Bay.View.buildings.get(id),b=e?.building
   if(!b?.fit)continue
   const o=Bay.Cast.part('street.'+id,false,sheet)
   const [x,z,total]=b.fit
   o.visible=false;o.scale.set(x,b.h/total,z)
   // The breakfast cart stands on wheel treads 17 mm above its design zero.
   if(id==='H6')o.position.y=-.017*o.scale.y
   o.updateMatrix();o.matrixAutoUpdate=false
   e.root.add(o);wares.push({e,o})
   if(id==='H6'){
    steam=kitchenSteam()
    e.root.add(steam)
   }
  }
 }catch(err){
  if(Bay.test)console.warn('摊位细节未载入',err)
 }
}
function tendCounters(t){
 const v=Bay.View,lite=O.quality==='low'||O.quality==='auto'&&v.quality===0
 const near=!S.opening&&v.w<(lite?39:71),range=lite?17:27
 for(const {e,o} of wares){
  const dx=e.x-v.mid.x,dz=e.z-v.mid.z,body=e.page?.children[0]
  // Remove fittings with their kiosk when the stall fades in front of the
  // traveller, keeping the back side free of hard floating silhouettes.
  const visible=!!(near&&dx*dx+dz*dz<range*range&&e.root.visible&&e.rise===1&&
   e.active===e.kind&&body?.visible&&!(e.opacity<.85)&&!body.material.transparent)
  o.visible=visible
  if(e.kind!=='H6'||!steam)continue
  steam.visible=visible&&!lite&&!O.reduced&&v.w<54
  if(!steam.visible)continue
  cook??=Bay.Life?.locals?.find(c=>c.role==='cook')
  if(wasClosed&&!cook?.closed)lastPress=t
  wasClosed=!!cook?.closed
  steam.material.uniforms.heat.value.set(t,max(0,1-(t-lastPress)/1.45),Bay.Climate?.night||0)
 }
}

function* assemble(root){
 for(let i=0;i<4;i++){let g=new T.Group();g.name=plan.towns[i];g.matrixAutoUpdate=false;towns.push(g);root.add(g)}
 yield* earth()
 yield;orchard();yield;poles();props();yield;lake();signs();fitCounters()
 // Only freeze surveyed fittings. Keep the boats, roasting tray,
 // fire, and train indicator on their animated transforms.
 for(const district of towns)for(const o of district.children){
  if(o===scenes['翻匾']||o===scenes['火光']||o===recorder||waters.includes(o))continue
  if(o.name.startsWith('岸草 '))continue
  o.traverse(part=>{part.updateMatrix();part.matrixAutoUpdate=false})
 }
}
function init(root){for(const _ of assemble(root)){}}

function cull(mid,v){
 for(const [g,x,z,r] of groups)g.visible=hypot(mid.x-x,mid.z-z)<r+max(v.w,v.h)*1.09
}
function update(dt,p){
 const t=O.reduced?0:S.seconds
 tendCounters(t)
 for(let i=0;i<4;i++)towns[i].visible=Bay.View.arrived.has(i)
 scenes['火光'].scale.y=1.74*(.817+.166*sin(t*12.37)+.139*sin(t*33.51))
 for(const q of waters){q.rotation.z=sin(t*1.376+q.position.x)*.024;q.position.y=-.853+.036*sin(t+q.position.z)}
 Bay.Shuttle?.update(dt,p);updateReceiver(Bay.Shuttle?.trains?.[0])
}
Bay.Street={packGrass,init,assemble,sample,scenes,cull,update,towns,get trains(){return Bay.Shuttle?.trains||[]},waters}
})()
