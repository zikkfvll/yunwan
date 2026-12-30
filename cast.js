/* Blender skinned parts. File-safe bundles keep local viewing independent of fetch and CORS. */
(()=>{
'use strict'
if(!window.THREE)return
const T=THREE,library=new Map(),jobs=[]
const cloth=new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true})
const metal=new T.MeshPhongMaterial({side:T.DoubleSide,vertexColors:true,specular:0x454545,shininess:42})
const linear=Array.from({length:256},(_,n)=>{const v=n/255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4})
function parse(name,bytes,n,f,pivot){
 const raw=new Int16Array(bytes.buffer,bytes.byteOffset,n*6),signed=new Int8Array(bytes.buffer,bytes.byteOffset,n*12)
 const coords=new Float32Array(n*3),norms=new Float32Array(n*3),colors=new Float32Array(n*3)
 for(let j=0;j<n;j++)for(let k=0;k<3;k++){
  coords[j*3+k]=raw[j*6+k]/8192;norms[j*3+k]=signed[j*12+6+k]/127;colors[j*3+k]=linear[bytes[j*12+9+k]]
 }
 const shape=new T.BufferGeometry()
 for(const [key,a] of [['position',coords],['normal',norms],['color',colors]])shape.setAttribute(key,new T.BufferAttribute(a,3))
 shape.setIndex(new T.BufferAttribute(new Uint16Array(bytes.buffer,bytes.byteOffset+n*12,f*3),1))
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
function ingest(parts){
 for(const [name,[n,f,b,pivot]] of Object.entries(parts)){
  const bytes=Bay.bytes(b)
  if(globalThis.fflate&&(name.startsWith('dot.')||!window.Worker||!window.DecompressionStream)){
   parse(name,fflate.gunzipSync(bytes),n,f,pivot)
  }else jobs.push(inflate(bytes).then(raw=>parse(name,raw,n,f,pivot)))
 }
}
function part(name,dynamic=false,mat=cloth){
 const geo=library.get(name);if(!geo)throw Error('部件尚未装好 '+name)
 const obj=new T.Mesh(dynamic?geo.clone():geo,mat);obj.name=name;obj.receiveShadow=true
 if(dynamic){obj.frustumCulled=false;for(const key of ['position','normal'])obj.geometry.attributes[key].setUsage(T.DynamicDrawUsage)}
 return obj
}
Bay.Cast={library,part,ingest,cloth,metal,ready:()=>Promise.all(jobs)}
})()

