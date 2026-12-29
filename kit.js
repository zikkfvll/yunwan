(function(){
'use strict'
const T=window.THREE
if(!T)return
const {PI,sin,cos,abs,max,min,sqrt}=Math
const Y=new T.Vector3(0,1,0), V=(x,y,z)=>new T.Vector3(x,y,z)
const cache=new Map(),ink=new Map()
const hex=x=>{if(x?.isColor)return x;if(!ink.has(x))ink.set(x,new T.Color(x));return ink.get(x)}
const geo=(key,maker)=>{if(!cache.has(key))cache.set(key,maker());return cache.get(key)}
const mass=new T.MeshStandardMaterial({vertexColors:true,roughness:.8,metalness:0,side:T.FrontSide})
const glazing=new T.MeshPhongMaterial({vertexColors:true,specular:0x9cc6dc,shininess:48})
const bright=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})
const sheet=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
function gradient(){
 const can=document.createElement('canvas');can.width=can.height=96
 const g=can.getContext('2d'),paint=g.createRadialGradient(48,48,0,48,48,48)
 ;[[0,1],[.28,.85],[.6,.32],[.86,.05],[1,0]].forEach(([f,a])=>paint.addColorStop(f,`rgba(255,255,255,${a})`))
 g.fillStyle=paint;g.fillRect(0,0,96,96)
 return new T.CanvasTexture(can)
}
const blob=gradient()
const shadowMat=new Map()
function shade(opacity,tint){
 const key=[opacity,tint].join('/')
 if(!shadowMat.has(key))shadowMat.set(key,new T.MeshBasicMaterial({map:blob,color:tint,transparent:true,opacity,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1}))
 return shadowMat.get(key)
}
function rounded(w,h,d,r){
 const param=[w,h,d,r].map(v=>+v.toFixed(4))
 return geo('round'+param,()=>{
  const g=new T.BoxGeometry(w,h,d,4,4,4),p=g.attributes.position,n=g.attributes.normal
  const f=new T.Vector3(),cl=new T.Vector3(),sides=[w*.5,h*.5,d*.5]
  for(let i=0;i<p.count;i++){
   f.fromBufferAttribute(p,i)
   for(let axis=0;axis<3;axis++){
    const l=sides[axis],a=f.getComponent(axis)
    const point=abs(a)<1e-6?0:Math.sign(a)*(abs(a)>l*.89?l:l-r)
    f.setComponent(axis,point)
    cl.setComponent(axis,max(-l+r,min(point,l-r)))
   }
   f.sub(cl).normalize()
   if(!f.lengthSq())f.fromBufferAttribute(n,i)
   n.setXYZ(i,f.x,f.y,f.z);f.multiplyScalar(r).add(cl);p.setXYZ(i,f.x,f.y,f.z)
  }return g
 })
}
function quat(rotation){
 if(rotation?.isQuaternion)return rotation
 if(Array.isArray(rotation))return new T.Quaternion().setFromEuler(new T.Euler(...rotation))
 return new T.Quaternion().setFromAxisAngle(Y,rotation||0)
}
const mat=(x=0,y=0,z=0,r=0,sx=1,sy=1,sz=1)=>new T.Matrix4().compose(V(x,y,z),quat(r),V(sx,sy,sz))
function textPlaque(word,w,h,color,bg,weight,style){
 const key=JSON.stringify([word,w,h,color,bg,weight,style])
 if(!textPlaque.store)textPlaque.store=new Map()
 if(textPlaque.store.has(key))return textPlaque.store.get(key)
 const c=document.createElement('canvas')
 c.height=144;c.width=max(100,min(2048,Math.round(144*w/h)))
 const g=c.getContext('2d')
 if(bg){g.fillStyle=bg;g.fillRect(0,0,c.width,c.height)}
 g.fillStyle=color;g.font=`${weight} 104px ${style}, "PingFang SC", sans-serif`;g.textAlign='center';g.textBaseline='middle';g.fillText(word,c.width/2,c.height*.523,c.width*.94)
 const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4
 const paint=new T.MeshBasicMaterial({map:tex,transparent:!bg,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2,depthWrite:!!bg})
 textPlaque.store.set(key,paint)
 return paint
}
const fresh=()=>({p:[],n:[],c:[],i:[]})
class Model{
 constructor(id='asset'){
  this.id=id;this.root=new T.Group();this.root.name=id
  this.matrix=new T.Matrix4();this.buckets=new Map();this.paint=mass
 }
 using(material,fn){const keep=this.paint;this.paint=material;fn(this);this.paint=keep;return this}
 group(x,y,z,rot,fn,scale=1){const before=this.matrix;this.matrix=before.clone().multiply(mat(x,y,z,rot,scale,scale,scale));fn(this);this.matrix=before;return this}
 _bucket(){
  if(!this.buckets.has(this.paint))this.buckets.set(this.paint,fresh())
  return this.buckets.get(this.paint)
 }
 add(g,local,color){
  let into=this._bucket(),off=into.p.length/3
  const trans=this.matrix.clone().multiply(local),normal=new T.Matrix3().getNormalMatrix(trans)
  const a=g.attributes.position,b=g.attributes.normal,ix=g.index?.array,c=hex(color)
  const vv=V(),nn=V()
  for(let i=0;i<a.count;i++){
    vv.fromBufferAttribute(a,i).applyMatrix4(trans)
    nn.fromBufferAttribute(b,i).applyNormalMatrix(normal)
    into.p.push(vv.x,vv.y,vv.z);into.n.push(nn.x,nn.y,nn.z)
    into.c.push(c.r,c.g,c.b)
  }
  if(ix){for(let j=0;j<ix.length;j++)into.i.push(off+ix[j])}
  else for(let j=0;j<a.count;j++)into.i.push(off+j)
  return this
 }
 box(x,y,z,w,h,d,c,r=0,rotation=0){
  r=min(r,.497*min(w,h,d))
  return r>.014?this.add(rounded(w,h,d,r),mat(x,y,z,rotation),c):this.add(geo('box',()=>new T.BoxGeometry()),mat(x,y,z,rotation,w,h,d),c)
 }
 cyl(x,y,z,r,h,c,sides=16,top=1,rotation=0){
  return this.add(geo('cyl'+sides+'/'+top,()=>new T.CylinderGeometry(top,1,1,sides)),mat(x,y,z,rotation,r,h,r),c)
 }
 ball(x,y,z,rx,ry,rz,c,detail=10,rotation=0){
  return this.add(geo('ball'+detail,()=>new T.SphereGeometry(1,detail,Math.max(5,Math.round(detail*.72)))),mat(x,y,z,rotation,rx,ry,rz),c)
 }
 gem(x,y,z,rx,ry,rz,c,detail=0,rotation=0){
  return this.add(geo('gem'+detail,()=>new T.IcosahedronGeometry(1,detail)),mat(x,y,z,rotation,rx,ry,rz),c)
 }
 ring(x,y,z,r,t,c,rotation=[PI/2,0,0],end=2*PI){
  return this.add(geo('ring'+t/r+'/'+end,()=>new T.TorusGeometry(1,t/r,7,36,end)),mat(x,y,z,rotation,r,r,r),c)
 }
 rod(a,b,r,c,sides=7,end=1){
  const start=V(...a),finish=V(...b),dir=finish.clone().sub(start),mid=start.clone().add(finish).multiplyScalar(.5)
  if(dir.lengthSq()<1e-8)return this
  return this.cyl(mid.x,mid.y,mid.z,r,dir.length(),c,sides,end,new T.Quaternion().setFromUnitVectors(Y,dir.normalize()))
 }
 tube(points,r,c,n=24){
  const line=new T.CatmullRomCurve3(points.map(p=>V(...p)))
  const g=new T.TubeGeometry(line,n,r,6,false)
  this.add(g,new T.Matrix4(),c);g.dispose();return this
 }
 face(vertices,c){
  const bucket=this._bucket(),off=bucket.p.length/3,color=hex(c)
  const a=vertices.map(p=>V(...p).applyMatrix4(this.matrix))
  const normal=a[1].clone().sub(a[0]).cross(a[2].clone().sub(a[0])).normalize()
  for(const v of a){bucket.p.push(v.x,v.y,v.z);bucket.n.push(normal.x,normal.y,normal.z);bucket.c.push(color.r,color.g,color.b)}
  for(let i=2;i<a.length;i++)bucket.i.push(off,off+i-1,off+i)
  return this
 }
 stamp(x,y,z,w,h,front,rot=0){
  const mesh=new T.Mesh(geo('rect',()=>new T.PlaneGeometry(1,1)),front)
  mesh.applyMatrix4(this.matrix.clone().multiply(mat(x,y,z,rot,w,h,1)))
  this.root.add(mesh);return this
 }
 text(word,x,y,z,w,h,color='#fff',bg=null,rot=0,weight=800,style='Arial'){
  return this.stamp(x,y,z,w,h,textPlaque(word,w,h,color,bg,weight,style),rot)
 }
 ao(x,y,z,w,d,opacity=.28,tint='#483427'){
  return this.stamp(x,y,z,w,d,shade(opacity,tint),[-PI/2,0,0])
 }
 child(obj,x,y,z,rotation=0){
  obj.applyMatrix4(this.matrix.clone().multiply(mat(x,y,z,rotation)));this.root.add(obj);return this
 }
 finish(cast=true){
  for(const [material,b] of this.buckets){
   const g=new T.BufferGeometry();for(const [name,data] of [['position',b.p],['normal',b.n],['color',b.c]])g.setAttribute(name,new T.Float32BufferAttribute(data,3))
   g.setIndex(b.i);g.computeBoundingSphere()
   const mesh=new T.Mesh(g,material);mesh.receiveShadow=true;mesh.castShadow=cast&&material!==bright
   this.root.add(mesh)
  }
  this.buckets.clear();return this.root
 }
}
function random(seed){return function(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}}
function make(id,build,cast=true){const model=new Model(id);build(model);return model.finish(cast)}
window.ModelKit={T,V,Model,make,random,materials:{mass,glazing,sheet,bright},blob,shade}
})();
