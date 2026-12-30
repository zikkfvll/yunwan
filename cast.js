/* Blender skinned parts. File-safe bundles keep local viewing independent of fetch and CORS. */
(()=>{
'use strict'
if(!window.THREE)return
const T=THREE,library=new Map(),jobs=[]
const cloth=new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true})
const metal=new T.MeshPhongMaterial({side:T.DoubleSide,vertexColors:true,specular:0x454545,shininess:42})
const linear=Array.from({length:256},(_,n)=>{const v=n/255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4})
// The packed rig keeps face neighbours together on disk. Decode directly
// into their Blender vertex slots so seams, joint indices and face order
// match the original. These buffers are the shared library geometry.
function unpack(b,n,f,order,coords,norms,colors){
 const map=Bay.bytes(order)
 if(map.length!==n*2||b.length!==n*12+f*6)throw Error('部件数据长度异常')
 const ids=new Uint16Array(map.buffer,map.byteOffset,n)
 const packed=new Uint16Array(f*3)
 let x=0,y=0,z=0,nx=0,ny=0,nz=0,r=0,g=0,t=0
 for(let i=0;i<n;i++){
  const j=ids[i]*3
  const dx=b[i]|b[n+i]<<8,dy=b[n*2+i]|b[n*3+i]<<8,dz=b[n*4+i]|b[n*5+i]<<8
  x+=(dx>>>1)^-(dx&1);y+=(dy>>>1)^-(dy&1);z+=(dz>>>1)^-(dz&1)
  coords[j]=(x<<16>>16)/8192;coords[j+1]=(y<<16>>16)/8192;coords[j+2]=(z<<16>>16)/8192
  nx+=b[n*6+i];ny+=b[n*7+i];nz+=b[n*8+i]
  norms[j]=(nx<<24>>24)/127;norms[j+1]=(ny<<24>>24)/127;norms[j+2]=(nz<<24>>24)/127
  r+=b[n*9+i];g+=b[n*10+i];t+=b[n*11+i]
  colors[j]=linear[r&255];colors[j+1]=linear[g&255];colors[j+2]=linear[t&255]
 }
 const first=n*12,count=f*3
 for(let k=0;k<3;k++){
  let index=0
  for(let i=k;i<count;i+=3){
   index=(index+b[first+i]+(b[first+count+i]<<8))&65535
   packed[i]=ids[index]
  }
 }
 return packed
}
function parse(name,bytes,n,f,pivot,order){
 const coords=new Float32Array(n*3),norms=new Float32Array(n*3),colors=new Float32Array(n*3)
 let indices
 if(order)indices=unpack(bytes,n,f,order,coords,norms,colors)
 else{
  const raw=new Int16Array(bytes.buffer,bytes.byteOffset,n*6),signed=new Int8Array(bytes.buffer,bytes.byteOffset,n*12)
  for(let j=0;j<n;j++)for(let k=0;k<3;k++){
   coords[j*3+k]=raw[j*6+k]/8192;norms[j*3+k]=signed[j*12+6+k]/127;colors[j*3+k]=linear[bytes[j*12+9+k]]
  }
  indices=new Uint16Array(bytes.buffer,bytes.byteOffset+n*12,f*3)
 }
 const shape=new T.BufferGeometry()
 for(const [key,a] of [['position',coords],['normal',norms],['color',colors]])shape.setAttribute(key,new T.BufferAttribute(a,3))
 shape.setIndex(new T.BufferAttribute(indices,1))
 shape.computeBoundingSphere();shape.name=name;shape.userData.pivot=pivot
 library.set(name,shape)
}
// The paper kit must be ready during the deferred script pass. Inflate the
// other actors using native streaming decompression, in parallel with I/O.
async function inflate(bytes){
 try{
  const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
  return new Uint8Array(await new Response(stream).arrayBuffer())
 }catch(e){
  if(!globalThis.fflate)throw e
  return fflate.gunzipSync(bytes)
 }
}
// The original PNG fallback also carries the same waterside geometry.
// A second script may arrive before an asynchronous inflate has finished.
const submitted=new Set()
function ingest(parts){
 for(const [name,[n,f,b,pivot,order]] of Object.entries(parts)){
  if(submitted.has(name))continue
  const bytes=Bay.bytes(b)
  if(globalThis.fflate&&(name.startsWith('dot.')||!window.Worker||!window.DecompressionStream)){
   parse(name,fflate.gunzipSync(bytes),n,f,pivot,order)
  }else jobs.push(inflate(bytes).then(raw=>parse(name,raw,n,f,pivot,order)))
  submitted.add(name)
 }
}
function part(name,dynamic=false,mat=cloth){
 const geo=library.get(name);if(!geo)throw Error('部件尚未装好 '+name)
 const obj=new T.Mesh(dynamic?geo.clone():geo,mat);obj.name=name;obj.receiveShadow=true
 if(dynamic){obj.frustumCulled=false;for(const key of ['position','normal'])obj.geometry.attributes[key].setUsage(T.DynamicDrawUsage)}
 return obj
}
Bay.Cast={meshOrder:1,library,part,ingest,cloth,metal,ready:()=>Promise.all(jobs)}
})()

