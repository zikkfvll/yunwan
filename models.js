/* Local GLB stream. A script envelope also works on file:// in a projection room. */
(()=>{
'use strict'
const T=window.THREE;if(!T)return;
const {V}=ModelKit;
const catalog=new Map(),pending=new Map(),compressed=new Map(),jobs=new Map(),depot=new Map(),failed=new Map(),queue=[];
let running=0;const now=()=>performance.now();
// Round the shoulders of the cutout. The street no longer needs a large
// circular hole around a stationary visitor to accommodate a moving bicycle.
const reveal=`
float avatarEdge(vec3 lateral){
 float h=dot(lateral,normalize(vec3(bayEye.z,0.,-bayEye.x)));
 float v=abs(lateral.y)*1.206218;
 return length(vec2(h,max(0.,v-.91)))-bayWidth;
}`;
// Fixed orthographic camera basis matching world.js (az=36°, el=34°).
const CAM_RX=0.8090169943749475,CAM_RZ=-0.5877852522924731;
const CAM_UX=-0.3286853415797343,CAM_UY=0.8290375725550416,CAM_UZ=-0.4523965620282575;
const CAM_EX=0.4872960590665712,CAM_EY=0.5591929034707469,CAM_EZ=0.6707054851162205;
const HOUSE_SPILL=.66;
// Rasterise real triangles once in the fixed orthographic camera basis.
// Self-contained so the model worker can execute it off the main thread.
function buildOcclusionMask(pos,index,yaw=0,cell=.30){
 const RX=0.8090169943749475,RZ=-0.5877852522924731
 const UX=-0.3286853415797343,UY=0.8290375725550416,UZ=-0.4523965620282575
 const EX=0.4872960590665712,EY=0.5591929034707469,EZ=0.6707054851162205
 const vc=(pos.length/3)|0
 if(!vc||!index||index.length<3)return null
 const cy=Math.cos(yaw),sy=Math.sin(yaw)
 const U=new Float32Array(vc),V=new Float32Array(vc),D=new Float32Array(vc)
 let u0=Infinity,u1=-Infinity,v0=Infinity,v1=-Infinity,d0=Infinity,d1=-Infinity
 for(let i=0;i<vc;i++){
  const lx=pos[3*i],ly=pos[3*i+1],lz=pos[3*i+2]
  const x=cy*lx+sy*lz,z=-sy*lx+cy*lz
  const u=x*RX+z*RZ,v=x*UX+ly*UY+z*UZ,d=x*EX+ly*EY+z*EZ
  U[i]=u;V[i]=v;D[i]=d
  if(u<u0)u0=u;if(u>u1)u1=u
  if(v<v0)v0=v;if(v>v1)v1=v
  if(d<d0)d0=d;if(d>d1)d1=d
 }
 const w=Math.max(1,Math.ceil((u1-u0)/cell)+1),h=Math.max(1,Math.ceil((v1-v0)/cell)+1),inv=1/cell
 const raw=new Float32Array(w*h)
 raw.fill(-1e9)
 for(let t=0;t<index.length;t+=3){
  const ia=index[t],ib=index[t+1],ic=index[t+2]
  const au=U[ia],av=V[ia],ad=D[ia]
  const bu=U[ib],bv=V[ib],bd=D[ib]
  const cu=U[ic],cv=V[ic],cd=D[ic]
  let minU=au,maxU=au,minV=av,maxV=av
  if(bu<minU)minU=bu;if(bu>maxU)maxU=bu
  if(cu<minU)minU=cu;if(cu>maxU)maxU=cu
  if(bv<minV)minV=bv;if(bv>maxV)maxV=bv
  if(cv<minV)minV=cv;if(cv>maxV)maxV=cv
  const ix0=Math.max(0,Math.floor((minU-u0)*inv)),ix1=Math.min(w-1,Math.floor((maxU-u0)*inv))
  const iy0=Math.max(0,Math.floor((minV-v0)*inv)),iy1=Math.min(h-1,Math.floor((maxV-v0)*inv))
  if(ix0===ix1&&iy0===iy1){
   if(maxU-minU<.015&&maxV-minV<.015)continue
   const k=iy0*w+ix0,dm=ad>bd?(ad>cd?ad:cd):(bd>cd?bd:cd)
   if(dm>raw[k])raw[k]=dm
   continue
  }
  const e1u=bu-au,e1v=bv-av,e2u=cu-au,e2v=cv-av,det=e1u*e2v-e1v*e2u
  if(Math.abs(det)<1e-6)continue
  const invDet=1/det,dd1=bd-ad,dd2=cd-ad
  for(let iy=iy0;iy<=iy1;iy++){
   const pv=v0+(iy+.5)*cell-av,row=iy*w
   for(let ix=ix0;ix<=ix1;ix++){
    const pu=u0+(ix+.5)*cell-au
    const a=(pu*e2v-pv*e2u)*invDet,b=(e1u*pv-e1v*pu)*invDet
    if(a>=-1e-3&&b>=-1e-3&&a+b<=1.001){
     const d=ad+a*dd1+b*dd2
     if(d>raw[row+ix])raw[row+ix]=d
    }
   }
  }
 }
 const data=new Int16Array(w*h)
 for(let i=0;i<raw.length;i++){
  const r=raw[i]
  data[i]=r<-1e8?-32768:Math.max(-32767,Math.min(32767,Math.round(r*100)))
 }
 return {u0,v0,u1,v1,d0,d1,w,h,cell,data}
}
function maskFromObject(root,originX,originZ,cell=.30){
 root.updateWorldMatrix(true,true)
 const meshes=[]
 let totalVerts=0,totalIdx=0
 root.traverse(o=>{
  if(!o.isMesh||!o.geometry||o.material?.transparent||o.userData?.isFadePre)return
  const g=o.geometry,p=g.attributes?.position
  if(!p||p.count<3)return
  meshes.push(o)
  totalVerts+=p.count
  totalIdx+=g.index?g.index.count:p.count
 })
 if(totalIdx<3)return null
 const pts=new Float32Array(totalVerts*3)
 const idx=totalVerts>65535?new Uint32Array(totalIdx):new Uint16Array(totalIdx)
 const v=V()
 let vOff=0,iOff=0
 for(const o of meshes){
  const g=o.geometry,p=g.attributes.position,m=o.matrixWorld,base=vOff
  for(let i=0;i<p.count;i++){
   v.set(p.getX(i),p.getY(i),p.getZ(i)).applyMatrix4(m)
   const k=vOff*3
   pts[k]=v.x-originX;pts[k+1]=v.y;pts[k+2]=v.z-originZ
   vOff++
  }
  const ix=g.index
  if(ix){
   const a=ix.array
   for(let i=0;i<a.length;i++)idx[iOff++]=base+a[i]
  }else{
   for(let i=0;i<p.count;i++)idx[iOff++]=base+i
  }
 }
 return buildOcclusionMask(pts,idx,0,cell)
}
function sampleOcclusion(mask,bx,bz,player){
 if(!mask||!player)return 0
 const px=player.x-bx,pz=player.z-bz,py=player.altitude||0
 const sit=player.sit||0,ride=player.ride||0,cycle=player.cycle||0
 const yF=py+.32,yH=py+3.35-.65*sit+.12*ride+.10*cycle
 const halfW=.48+.12*ride+.15*cycle,pad=.36
 const uC=px*CAM_RX+pz*CAM_RZ
 const vBase=px*CAM_UX+pz*CAM_UZ
 const dBase=px*CAM_EX+pz*CAM_EZ
 const vF=vBase+yF*CAM_UY,vH=vBase+yH*CAM_UY
 const dF=dBase+yF*CAM_EY,dH=dBase+yH*CAM_EY
 const reach=1.25*cycle+.55*ride
 let hu=0,hv=0,hd=0,extraU=0,extraV=0,extraD=0
 if(reach>.05){
  const ang=player.angle||0,sa=Math.sin(ang),ca=Math.cos(ang)
  hu=(sa*CAM_RX+ca*CAM_RZ)*reach
  hv=(sa*CAM_UX+ca*CAM_UZ)*reach
  hd=(sa*CAM_EX+ca*CAM_EZ)*reach
  extraU=Math.abs(hu);extraV=Math.abs(hv);extraD=Math.abs(hd)
 }
 if(uC+halfW+extraU+pad<mask.u0||uC-halfW-extraU-pad>mask.u1)return 0
 if(vH+extraV+pad<mask.v0||vF-extraV-pad>mask.v1)return 0
 if(Math.min(dF,dH)-extraD-1.5>mask.d1)return 0
 const inv=1/mask.cell,data=mask.data,mw=mask.w,u0=mask.u0,v0=mask.v0,cell=mask.cell
 const ix0=Math.max(0,Math.floor((uC-halfW-pad-u0)*inv))
 const ix1=Math.min(mw-1,Math.floor((uC+halfW+pad-u0)*inv))
 const iy0=Math.max(0,Math.floor((vF-pad-v0)*inv))
 const iy1=Math.min(mask.h-1,Math.floor((vH+pad-v0)*inv))
 const vSpan=Math.max(.01,vH-vF)
 const coreV0=vF+vSpan*.12,coreHalfW=.26
 let best=0,overlapSum=0,coreTotal=0,coreHit=0
 for(let iy=iy0;iy<=iy1;iy++){
  const cv=v0+(iy+.5)*cell
  const t=cv<=vF?0:cv>=vH?1:(cv-vF)/vSpan
  const dv=cv<vF?vF-cv:cv>vH?cv-vH:0
  const dAt=dF+t*(dH-dF),row=iy*mw,inCoreV=cv>=coreV0&&cv<=vH
  for(let ix=ix0;ix<=ix1;ix++){
   const cu=u0+(ix+.5)*cell
   const inCore=inCoreV&&Math.abs(cu-uC)<=coreHalfW
   if(inCore)coreTotal++
   const q=data[row+ix]
   if(q===-32768)continue
   const gap=q*.01-dAt
   if(gap<=.22)continue
   const dw=Bay.smooth(.22,.58,gap)
   if(inCore)coreHit+=dw
   const du=Math.max(0,Math.abs(cu-uC)-halfW)
   const dist=du&&dv?Math.hypot(du,dv):du+dv
   if(dist>=pad)continue
   const ew=Bay.smooth(pad,0,dist)
   const s=dw*ew
   if(s>best)best=s
   if(dist<=.15)overlapSum+=dw
  }
 }
 // Also check front/rear bicycle or skateboard extremities with their true depths.
 if(reach>.05){
  const vWheel=vBase+(py+.58)*CAM_UY,dWheel=dBase+(py+.58)*CAM_EY,wPad=.36
  for(const dir of [-1,1]){
   const wu=uC+dir*hu,wv=vWheel+dir*hv,wd=dWheel+dir*hd
   if(wu+wPad<mask.u0||wu-wPad>mask.u1||wv+wPad<mask.v0||wv-wPad>mask.v1)continue
   const wx0=Math.max(0,Math.floor((wu-wPad-u0)*inv)),wx1=Math.min(mw-1,Math.floor((wu+wPad-u0)*inv))
   const wy0=Math.max(0,Math.floor((wv-wPad-v0)*inv)),wy1=Math.min(mask.h-1,Math.floor((wv+wPad-v0)*inv))
   for(let iy=wy0;iy<=wy1;iy++){
    const dv=Math.abs(v0+(iy+.5)*cell-wv),row=iy*mw
    for(let ix=wx0;ix<=wx1;ix++){
     const q=data[row+ix]
     if(q===-32768)continue
     const gap=q*.01-wd
     if(gap<=.22)continue
     const du=Math.abs(u0+(ix+.5)*cell-wu),dist=Math.hypot(du,dv)
     if(dist>=wPad)continue
     const dw=Bay.smooth(.22,.58,gap),ew=Bay.smooth(wPad,0,dist),s=dw*ew
     if(s>best)best=s
     if(dist<=.18)overlapSum+=dw
    }
   }
  }
 }
 if(best<=0&&coreHit<=0)return 0
 const coreRatio=coreTotal>0?coreHit/coreTotal:0
 const coreFactor=Bay.smooth(.02,.42,coreRatio)
 const edgeCap=reach>.05?.48:.32
 const edgeFactor=edgeCap*best*Bay.smooth(.15,1.5,overlapSum)
 return Math.max(coreFactor,edgeFactor)
}
const common={bayWidth:{value:.88},bayTime:{value:0},bayWind:{value:0},bayEye:{value:V(.476,.56,.68)},bayFocus:{value:V(0,-20,0)},bayGust:{value:V(0,0,0)}};
function receive(id,data){compressed.set(id,data)}
async function decompress(bytes){
 if(typeof DecompressionStream!=='undefined'){
  try{return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())}catch{}
 }
 await Bay.load('assets/lib/fflate.js');return fflate.gunzipSync(bytes)
}
function readPayload(bin){
 const view=new DataView(bin.buffer,bin.byteOffset,bin.byteLength);
 if(view.getUint32(0,true)!==0x46546c67||view.getUint32(8,true)!==bin.byteLength)throw Error('GLB 文件有误');
 const n=view.getUint32(12,true),doc=JSON.parse(new TextDecoder().decode(bin.subarray(20,20+n))),start=n+28;
 const node=doc.nodes[0];
 const [v,i]=doc.bufferViews.map(b=>{
  const e=b.extensions.EXT_meshopt_compression,bytes=new Uint8Array(b.byteLength);
  MeshoptDecoder.decodeGltfBuffer(bytes,e.count,e.byteStride,bin.subarray(start+e.byteOffset,start+e.byteOffset+e.byteLength),e.mode);return bytes
 });
 const vertexCount=v.length/16;
 const src=new Int16Array(v.buffer),pos=new Float32Array(vertexCount*3),offset=node.translation,scale=node.scale;
 for(let k=0;k<vertexCount;k++){
  pos[k*3]=offset[0]+src[k*8]*scale[0]/32767;
  pos[k*3+1]=offset[1]+src[k*8+1]*scale[1]/32767;
  pos[k*3+2]=offset[2]+src[k*8+2]*scale[2]/32767
 }
 const index=doc.accessors[5].componentType===5125?new Uint32Array(i.buffer):new Uint16Array(i.buffer)
 return {v,index,pos,node,vertexCount}
}
function unwrapPayload({v,index,pos,node,vertexCount,volume,rooms,normals,hasPanes,mask}){
 const g=new T.BufferGeometry();
 const unsigned=new T.InterleavedBuffer(v,normals?8:16)
 const signed=new T.InterleavedBuffer(normals||new Int8Array(v.buffer),normals?4:16)
 g.setAttribute('position',new T.BufferAttribute(pos,3));
 g.setAttribute('finish',new T.InterleavedBufferAttribute(unsigned,2,normals?0:6,false));
 g.setAttribute('normal',new T.InterleavedBufferAttribute(signed,3,normals?0:8,true));
 g.setAttribute('bayTint',new T.InterleavedBufferAttribute(unsigned,3,normals?4:12,true));
 g.setAttribute('occlusion',new T.InterleavedBufferAttribute(unsigned,1,normals?7:11,true));
 g.setIndex(new T.BufferAttribute(index,1))
 if(hasPanes)g.setAttribute('ycPane',new T.InterleavedBufferAttribute(unsigned,2,2,true))
 else if(rooms)g.setAttribute('ycPane',new T.BufferAttribute(rooms,2,true))
 g.boundingBox=new T.Box3(V(...node.extras.bounds[0]),V(...node.extras.bounds[1]));
 g.boundingSphere=g.boundingBox.getBoundingSphere(new T.Sphere());
 if(volume){
  const [l,y,z,r,h,d,cx,cy,cz,radius]=volume
  g.boundingBox.min.set(l,y,z);g.boundingBox.max.set(r,h,d)
  g.boundingSphere.center.set(cx,cy,cz);g.boundingSphere.radius=radius
 }
 g.userData.boundary=node.extras.bounds;
 return {geometry:g,signs:node.extras.signs,bounds:node.extras.bounds,key:node.name,vertices:vertexCount,mask:mask||null}
}
function unpack(bin){return unwrapPayload(readPayload(bin))}
// Same quantisation as the GLB attributes. Adjacent faces often reuse
// the same signed normal; the two storey scales use separate cache keys.
function shapePayload(payload,b){
 const {v,pos,node,vertexCount}=payload
 const [sx,sz,total,k,h]=b.fit,low=k?h/k:b.h/total,hi=k?(b.h-h)/(total-k):low
 const height=y=>y<=k?y*low:h+(y-k)*hi
 const signed=new Int8Array(v.buffer,v.byteOffset,v.byteLength)
 const keys=new Uint32Array(8192),cache=new Int8Array(keys.length*3)
 let L=Infinity,Y=Infinity,Z=Infinity,R=-Infinity,H=-Infinity,D=-Infinity
 for(let i=0;i<vertexCount;i++){
  const j=i*3,t=i*16+8,y=pos[j+1]
  pos[j]*=sx;pos[j+1]=height(y);pos[j+2]*=sz
  L=Math.min(L,pos[j]);R=Math.max(R,pos[j]);Y=Math.min(Y,pos[j+1]);H=Math.max(H,pos[j+1]);Z=Math.min(Z,pos[j+2]);D=Math.max(D,pos[j+2])
  const key=1+v[t]+(v[t+1]<<8)+(v[t+2]<<16)+(y<=k?0:16777216),slot=Math.imul(key,2654435761)>>>19,c=slot*3
  if(keys[slot]!==key){
   const x=Math.max(-1,signed[t]/127)/sx,ny=Math.max(-1,signed[t+1]/127)/(y<=k?low:hi),z=Math.max(-1,signed[t+2]/127)/sz,d=Math.hypot(x,ny,z)||1
   keys[slot]=key;cache[c]=Math.round(x/d*127);cache[c+1]=Math.round(ny/d*127);cache[c+2]=Math.round(z/d*127)
  }
  signed[t]=cache[c];signed[t+1]=cache[c+1];signed[t+2]=cache[c+2]
 }
 for(const sign of node.extras.signs){
  const y=sign.p[1]
  sign.p=[sign.p[0]*sx,height(y),sign.p[2]*sz];sign.w*=sx;sign.h*=y<=k?low:hi
 }
 for(const v of node.extras.bounds){v[0]*=sx;v[1]=height(v[1]);v[2]*=sz}
 const x=(L+R)*.5,y=(Y+H)*.5,z=(Z+D)*.5
 let radius2=0
 for(let j=0;j<pos.length;j+=3){
  const dx=x-pos[j],dy=y-pos[j+1],dz=z-pos[j+2]
  radius2=Math.max(radius2,dx*dx+dy*dy+dz*dz)
 }
 payload.volume=[L,Y,Z,R,H,D,x,y,z,Math.sqrt(radius2)]
 // The single tree *inside* the Beijing courtyard was authored as nine
 // contiguous green volumes. Keep that mass for occlusion. Grow a folded
 // spray from each face in the existing colour + depth mesh, not as cards
 // in front of the camera. Both LODs use the same face order and seed.
 if(b.id==='B1'){
  const ix=payload.index,shell=[]
  for(let j=0;j<ix.length;j+=3){
   const a=ix[j]
   if(v[16*a+6]===7&&pos[3*a+1]>2.7)shell.push(j)
  }
  if(!shell.length)return
  const high=vertexCount>65535,count=shell.length*(high?2:1)
  const more=vertexCount+4*count,bytes=new Uint8Array(more*16),xyz=new Float32Array(more*3)
  const tris=more>65535?new Uint32Array(ix.length+6*count):new Uint16Array(ix.length+6*count)
  bytes.set(v);xyz.set(pos);tris.set(ix)
  let seed=631,at=vertexCount,index=ix.length
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223)>>>0)/4294967296
  for(const j of shell){
   const a=ix[j],b=ix[j+1],c=ix[j+2],t=a*16
   const nx=signed[t+8]/127,ny=signed[t+9]/127,nz=signed[t+10]/127
   const dx=pos[b*3]-pos[a*3],dy=pos[b*3+1]-pos[a*3+1],dz=pos[b*3+2]-pos[a*3+2]
   const inv=1/Math.max(.0001,Math.sqrt(dx*dx+dy*dy+dz*dz))
   const x=dx*inv,y=dy*inv,z=dz*inv,u=ny*z-nz*y,w=nz*x-nx*z,h=nx*y-ny*x
   // Lower the bright shell to the value of the sheltered crown interior.
   const light=.715+.117*ny+.119*random(),old=v[t+12]===142
   for(let k=j;k<j+3;k++){
    const p=ix[k]*16
    bytes[p+12]=(old?129:87)*light;bytes[p+13]=(old?166:131)*light;bytes[p+14]=(old?74:82)*light
   }
   for(let l=0;l<2;l++){
    const angle=6.2831853*random(),s=Math.sin(angle),q=Math.cos(angle)
    const spread=.48+.36*random(),flat=Math.sqrt(1-spread*spread)
    const length=.178+.134*random(),width=.043+.057*random()
    const tone=.801+.227*random()+.08*ny,gold=random()>.855&&ny>-.18
    if(!high&&l)continue
    const ox=x*q+u*s,oy=y*q+w*s,oz=z*q+h*s
    const vx=(flat*ox+spread*nx)*length,vy=(flat*oy+spread*ny)*length,vz=(flat*oz+spread*nz)*length
    const rx=(u*q-x*s)*width,ry=(w*q-y*s)*width,rz=(h*q-z*s)*width
    const m=l?.46:.17,f=l?.28:.49
    const px=pos[3*a]+m*dx+f*(pos[3*c]-pos[3*a])
    const py=pos[3*a+1]+m*dy+f*(pos[3*c+1]-pos[3*a+1])
    const pz=pos[3*a+2]+m*dz+f*(pos[3*c+2]-pos[3*a+2])
    tris[index++]=at;tris[index++]=at+1;tris[index++]=at+2
    tris[index++]=at;tris[index++]=at+2;tris[index++]=at+3
    for(let k=0;k<4;k++,at++){
     const d=k===0?-.056:k===2?1:.472,r=k===1?-1:k===3?1:0
     const o=at*16
     xyz[3*at]=px+d*vx+r*rx;xyz[3*at+1]=py+d*vy+r*ry;xyz[3*at+2]=pz+d*vz+r*rz
     bytes[o+6]=7;bytes[o+7]=v[t+7]
     bytes[o+8]=Math.round(127*(flat*nx-spread*ox))
     bytes[o+9]=Math.round(127*(flat*ny-spread*oy))
     bytes[o+10]=Math.round(127*(flat*nz-spread*oz))
     bytes[o+11]=k===0?191:k===2?255:235
     bytes[o+12]=(gold?192:old?147:107)*tone
     bytes[o+13]=(gold?169:old?178:152)*tone
     bytes[o+14]=(gold?67:old?71:76)*tone;bytes[o+15]=255
    }
   }
  }
  payload.v=bytes;payload.pos=xyz;payload.vertexCount=more;payload.index=tris
 }
}

// Offline meshoptimizer 0.24 decoder, including its MIT notice. No importScripts or external requests.
const localDecoder="// This file is part of meshoptimizer library and is distributed under the terms of MIT License.\n// Copyright (C) 2016-2025, by Arseny Kapoulkine (arseny.kapoulkine@gmail.com)\nvar MeshoptDecoder = (function () {\n\t'use strict';\n\t// Built with clang version 19.1.5-wasi-sdk\n\t// Built from meshoptimizer 0.24\n\tvar wasm_base =\n\t\t'b9H79Tebbbe8Fv9Gbb9Gvuuuuueu9Giuuub9Geueu9Giuuueuikqbeeedddillviebeoweuec:W:Odkr;leDo9TW9T9VV95dbH9F9F939H79T9F9J9H229F9Jt9VV7bb8A9TW79O9V9Wt9F9KW9J9V9KW9wWVtW949c919M9MWVbeY9TW79O9V9Wt9F9KW9J9V9KW69U9KW949c919M9MWVbdE9TW79O9V9Wt9F9KW9J9V9KW69U9KW949tWG91W9U9JWbiL9TW79O9V9Wt9F9KW9J9V9KWS9P2tWV9p9JtblK9TW79O9V9Wt9F9KW9J9V9KWS9P2tWV9r919HtbvL9TW79O9V9Wt9F9KW9J9V9KWS9P2tWVT949Wbol79IV9Rbrq:S86qdbk;jYi5ud9:du8Jjjjjbcj;kb9Rgv8Kjjjjbc9:hodnalTmbcuhoaiRbbgrc;WeGc:Ge9hmbarcsGgwce0mbc9:hoalcufadcd4cbawEgDadfgrcKcaawEgqaraq0Egk6mbaicefhxcj;abad9Uc;WFbGcjdadca0EhmaialfgPar9Rgoadfhsavaoadz1jjjbgzceVhHcbhOdndninaeaO9nmeaPax9RaD6mdamaeaO9RaOamfgoae6EgAcsfglc9WGhCabaOad2fhXaAcethQaxaDfhiaOaeaoaeao6E9RhLalcl4cifcd4hKazcj;cbfaAfhYcbh8AazcjdfhEaHh3incbhodnawTmbaxa8Acd4fRbbhokaocFeGh5cbh8Eazcj;cbfhqinaih8Fdndndndna5a8Ecet4ciGgoc9:fPdebdkaPa8F9RaA6mrazcj;cbfa8EaA2fa8FaAz1jjjb8Aa8FaAfhixdkazcj;cbfa8EaA2fcbaAz:jjjjb8Aa8FhixekaPa8F9RaK6mva8FaKfhidnaCTmbaPai9RcK6mbaocdtc:q1jjbfcj1jjbawEhaczhrcbhlinargoc9Wfghaqfhrdndndndndndnaaa8Fahco4fRbbalcoG4ciGcdtfydbPDbedvivvvlvkar9cb83bbarcwf9cb83bbxlkarcbaiRbdai8Xbb9c:c:qj:bw9:9c:q;c1:I1e:d9c:b:c:e1z9:gg9cjjjjjz:dg8J9qE86bbaqaofgrcGfag9c8F1:NghcKtc8F91aicdfa8J9c8N1:Nfg8KRbbG86bbarcVfcba8KahcjeGcr4fghRbbag9cjjjjjl:dg8J9qE86bbarc7fcbaha8J9c8L1:NfghRbbag9cjjjjjd:dg8J9qE86bbarctfcbaha8J9c8K1:NfghRbbag9cjjjjje:dg8J9qE86bbarc91fcbaha8J9c8J1:NfghRbbag9cjjjj;ab:dg8J9qE86bbarc4fcbaha8J9cg1:NfghRbbag9cjjjja:dg8J9qE86bbarc93fcbaha8J9ch1:NfghRbbag9cjjjjz:dgg9qE86bbarc94fcbahag9ca1:NfghRbbai8Xbe9c:c:qj:bw9:9c:q;c1:I1e:d9c:b:c:e1z9:gg9cjjjjjz:dg8J9qE86bbarc95fag9c8F1:NgicKtc8F91aha8J9c8N1:NfghRbbG86bbarc96fcbahaicjeGcr4fgiRbbag9cjjjjjl:dg8J9qE86bbarc97fcbaia8J9c8L1:NfgiRbbag9cjjjjjd:dg8J9qE86bbarc98fcbaia8J9c8K1:NfgiRbbag9cjjjjje:dg8J9qE86bbarc99fcbaia8J9c8J1:NfgiRbbag9cjjjj;ab:dg8J9qE86bbarc9:fcbaia8J9cg1:NfgiRbbag9cjjjja:dg8J9qE86bbarcufcbaia8J9ch1:NfgiRbbag9cjjjjz:dgg9qE86bbaiag9ca1:NfhixikaraiRblaiRbbghco4g8Ka8KciSg8KE86bbaqaofgrcGfaiclfa8Kfg8KRbbahcl4ciGg8La8LciSg8LE86bbarcVfa8Ka8Lfg8KRbbahcd4ciGg8La8LciSg8LE86bbarc7fa8Ka8Lfg8KRbbahciGghahciSghE86bbarctfa8Kahfg8KRbbaiRbeghco4g8La8LciSg8LE86bbarc91fa8Ka8Lfg8KRbbahcl4ciGg8La8LciSg8LE86bbarc4fa8Ka8Lfg8KRbbahcd4ciGg8La8LciSg8LE86bbarc93fa8Ka8Lfg8KRbbahciGghahciSghE86bbarc94fa8Kahfg8KRbbaiRbdghco4g8La8LciSg8LE86bbarc95fa8Ka8Lfg8KRbbahcl4ciGg8La8LciSg8LE86bbarc96fa8Ka8Lfg8KRbbahcd4ciGg8La8LciSg8LE86bbarc97fa8Ka8Lfg8KRbbahciGghahciSghE86bbarc98fa8KahfghRbbaiRbigico4g8Ka8KciSg8KE86bbarc99faha8KfghRbbaicl4ciGg8Ka8KciSg8KE86bbarc9:faha8KfghRbbaicd4ciGg8Ka8KciSg8KE86bbarcufaha8KfgrRbbaiciGgiaiciSgiE86bbaraifhixdkaraiRbwaiRbbghcl4g8Ka8KcsSg8KE86bbaqaofgrcGfaicwfa8Kfg8KRbbahcsGghahcsSghE86bbarcVfa8KahfghRbbaiRbeg8Kcl4g8La8LcsSg8LE86bbarc7faha8LfghRbba8KcsGg8Ka8KcsSg8KE86bbarctfaha8KfghRbbaiRbdg8Kcl4g8La8LcsSg8LE86bbarc91faha8LfghRbba8KcsGg8Ka8KcsSg8KE86bbarc4faha8KfghRbbaiRbig8Kcl4g8La8LcsSg8LE86bbarc93faha8LfghRbba8KcsGg8Ka8KcsSg8KE86bbarc94faha8KfghRbbaiRblg8Kcl4g8La8LcsSg8LE86bbarc95faha8LfghRbba8KcsGg8Ka8KcsSg8KE86bbarc96faha8KfghRbbaiRbvg8Kcl4g8La8LcsSg8LE86bbarc97faha8LfghRbba8KcsGg8Ka8KcsSg8KE86bbarc98faha8KfghRbbaiRbog8Kcl4g8La8LcsSg8LE86bbarc99faha8LfghRbba8KcsGg8Ka8KcsSg8KE86bbarc9:faha8KfghRbbaiRbrgicl4g8Ka8KcsSg8KE86bbarcufaha8KfgrRbbaicsGgiaicsSgiE86bbaraifhixekarai8Pbb83bbarcwfaicwf8Pbb83bbaiczfhikdnaoaC9pmbalcdfhlaoczfhraPai9RcL0mekkaoaC6moaimexokaCmva8FTmvkaqaAfhqa8Ecefg8Ecl9hmbkdndndndnawTmbasa8Acd4fRbbgociGPlbedrbkaATmdaza8Afh8Fazcj;cbfhhcbh8EaEhaina8FRbbhraahocbhlinaoahalfRbbgqce4cbaqceG9R7arfgr86bbaoadfhoaAalcefgl9hmbkaacefhaa8Fcefh8FahaAfhha8Ecefg8Ecl9hmbxikkaATmeaza8Afhaazcj;cbfhhcbhoceh8EaYh8FinaEaofhlaa8Vbbhrcbhoinala8FaofRbbcwtahaofRbbgqVc;:FiGce4cbaqceG9R7arfgr87bbaladfhlaLaocefgofmbka8FaQfh8FcdhoaacdfhaahaQfhha8EceGhlcbh8EalmbxdkkaATmbcbaocl49Rh8Eaza8AfRbbhqcwhoa3hlinalRbbaotaqVhqalcefhlaocwfgoca9hmbkcbhhaEh8FaYhainazcj;cbfahfRbbhrcwhoaahlinalRbbaotarVhralaAfhlaocwfgoca9hmbkara8E93aq7hqcbhoa8Fhlinalaqao486bbalcefhlaocwfgoca9hmbka8Fadfh8FaacefhaahcefghaA9hmbkkaEclfhEa3clfh3a8Aclfg8Aad6mbkaXazcjdfaAad2z1jjjb8AazazcjdfaAcufad2fadz1jjjb8AaAaOfhOaihxaimbkc9:hoxdkcbc99aPax9RakSEhoxekc9:hokavcj;kbf8Kjjjjbaok:XseHu8Jjjjjbc;ae9Rgv8Kjjjjbc9:hodnaeci9UgrcHfal0mbcuhoaiRbbgwc;WeGc;Ge9hmbawcsGgDce0mbavc;abfcFecjez:jjjjb8AavcUf9cu83ibavc8Wf9cu83ibavcyf9cu83ibavcaf9cu83ibavcKf9cu83ibavczf9cu83ibav9cu83iwav9cu83ibaialfc9WfhqaicefgwarfhldnaeTmbcmcsaDceSEhkcbhxcbhmcbhrcbhicbhoindnalaq9nmbc9:hoxikdndnawRbbgDc;Ve0mbavc;abfaoaDcu7gPcl4fcsGcitfgsydlhzasydbhHdndnaDcsGgsak9pmbavaiaPfcsGcdtfydbaxasEhDaxasTgOfhxxekdndnascsSmbcehOasc987asamffcefhDxekalcefhDal8SbbgscFeGhPdndnascu9mmbaDhlxekalcvfhlaPcFbGhPcrhsdninaD8SbbgOcFbGastaPVhPaOcu9kmeaDcefhDascrfgsc8J9hmbxdkkaDcefhlkcehOaPce4cbaPceG9R7amfhDkaDhmkavc;abfaocitfgsaDBdbasazBdlavaicdtfaDBdbavc;abfaocefcsGcitfgsaHBdbasaDBdlaocdfhoaOaifhidnadcd9hmbabarcetfgsaH87ebasclfaD87ebascdfaz87ebxdkabarcdtfgsaHBdbascwfaDBdbasclfazBdbxekdnaDcpe0mbaxcefgOavaiaqaDcsGfRbbgscl49RcsGcdtfydbascz6gPEhDavaias9RcsGcdtfydbaOaPfgzascsGgOEhsaOThOdndnadcd9hmbabarcetfgHax87ebaHclfas87ebaHcdfaD87ebxekabarcdtfgHaxBdbaHcwfasBdbaHclfaDBdbkavaicdtfaxBdbavc;abfaocitfgHaDBdbaHaxBdlavaicefgicsGcdtfaDBdbavc;abfaocefcsGcitfgHasBdbaHaDBdlavaiaPfgicsGcdtfasBdbavc;abfaocdfcsGcitfgDaxBdbaDasBdlaocifhoaiaOfhiazaOfhxxekaxcbalRbbgHEgAaDc;:eSgDfhzaHcsGhCaHcl4hXdndnaHcs0mbazcefhOxekazhOavaiaX9RcsGcdtfydbhzkdndnaCmbaOcefhxxekaOhxavaiaH9RcsGcdtfydbhOkdndnaDTmbalcefhDxekalcdfhDal8SbegPcFeGhsdnaPcu9kmbalcofhAascFbGhscrhldninaD8SbbgPcFbGaltasVhsaPcu9kmeaDcefhDalcrfglc8J9hmbkaAhDxekaDcefhDkasce4cbasceG9R7amfgmhAkdndnaXcsSmbaDhsxekaDcefhsaD8SbbglcFeGhPdnalcu9kmbaDcvfhzaPcFbGhPcrhldninas8SbbgDcFbGaltaPVhPaDcu9kmeascefhsalcrfglc8J9hmbkazhsxekascefhskaPce4cbaPceG9R7amfgmhzkdndnaCcsSmbashlxekascefhlas8SbbgDcFeGhPdnaDcu9kmbascvfhOaPcFbGhPcrhDdninal8SbbgscFbGaDtaPVhPascu9kmealcefhlaDcrfgDc8J9hmbkaOhlxekalcefhlkaPce4cbaPceG9R7amfgmhOkdndnadcd9hmbabarcetfgDaA87ebaDclfaO87ebaDcdfaz87ebxekabarcdtfgDaABdbaDcwfaOBdbaDclfazBdbkavc;abfaocitfgDazBdbaDaABdlavaicdtfaABdbavc;abfaocefcsGcitfgDaOBdbaDazBdlavaicefgicsGcdtfazBdbavc;abfaocdfcsGcitfgDaABdbaDaOBdlavaiaHcz6aXcsSVfgicsGcdtfaOBdbaiaCTaCcsSVfhiaocifhokawcefhwaocsGhoaicsGhiarcifgrae6mbkkcbc99alaqSEhokavc;aef8Kjjjjbaok:clevu8Jjjjjbcz9Rhvdnaecvfal9nmbc9:skdnaiRbbc;:eGc;qeSmbcuskav9cb83iwaicefhoaialfc98fhrdnaeTmbdnadcdSmbcbhwindnaoar6mbc9:skaocefhlao8SbbgicFeGhddndnaicu9mmbalhoxekaocvfhoadcFbGhdcrhidninal8SbbgDcFbGaitadVhdaDcu9kmealcefhlaicrfgic8J9hmbxdkkalcefhokabawcdtfadc8Etc8F91adcd47avcwfadceGcdtVglydbfgiBdbalaiBdbawcefgwae9hmbxdkkcbhwindnaoar6mbc9:skaocefhlao8SbbgicFeGhddndnaicu9mmbalhoxekaocvfhoadcFbGhdcrhidninal8SbbgDcFbGaitadVhdaDcu9kmealcefhlaicrfgic8J9hmbxdkkalcefhokabawcetfadc8Etc8F91adcd47avcwfadceGcdtVglydbfgi87ebalaiBdbawcefgwae9hmbkkcbc99aoarSEk:Lvoeue99dud99eud99dndnadcl9hmbaeTmeindndnabcdfgd8Sbb:Yab8Sbbgi:Ygl:l:tabcefgv8Sbbgo:Ygr:l:tgwJbb;:9cawawNJbbbbawawJbbbb9GgDEgq:mgkaqaicb9iEalMgwawNakaqaocb9iEarMgqaqNMM:r:vglNJbbbZJbbb:;aDEMgr:lJbbb9p9DTmbar:Ohixekcjjjj94hikadai86bbdndnaqalNJbbbZJbbb:;aqJbbbb9GEMgq:lJbbb9p9DTmbaq:Ohdxekcjjjj94hdkavad86bbdndnawalNJbbbZJbbb:;awJbbbb9GEMgw:lJbbb9p9DTmbaw:Ohdxekcjjjj94hdkabad86bbabclfhbaecufgembxdkkaeTmbindndnabclfgd8Ueb:Yab8Uebgi:Ygl:l:tabcdfgv8Uebgo:Ygr:l:tgwJb;:FSawawNJbbbbawawJbbbb9GgDEgq:mgkaqaicb9iEalMgwawNakaqaocb9iEarMgqaqNMM:r:vglNJbbbZJbbb:;aDEMgr:lJbbb9p9DTmbar:Ohixekcjjjj94hikadai87ebdndnaqalNJbbbZJbbb:;aqJbbbb9GEMgq:lJbbb9p9DTmbaq:Ohdxekcjjjj94hdkavad87ebdndnawalNJbbbZJbbb:;awJbbbb9GEMgw:lJbbb9p9DTmbaw:Ohdxekcjjjj94hdkabad87ebabcwfhbaecufgembkkk;oiliui99iue99dnaeTmbcbhiabhlindndnJ;Zl81Zalcof8UebgvciV:Y:vgoal8Ueb:YNgrJb;:FSNJbbbZJbbb:;arJbbbb9GEMgw:lJbbb9p9DTmbaw:OhDxekcjjjj94hDkalclf8Uebhqalcdf8UebhkabaiavcefciGfcetfaD87ebdndnaoak:YNgwJb;:FSNJbbbZJbbb:;awJbbbb9GEMgx:lJbbb9p9DTmbax:OhDxekcjjjj94hDkabaiavciGfgkcd7cetfaD87ebdndnaoaq:YNgoJb;:FSNJbbbZJbbb:;aoJbbbb9GEMgx:lJbbb9p9DTmbax:OhDxekcjjjj94hDkabaiavcufciGfcetfaD87ebdndnJbbjZararN:tawawN:taoaoN:tgrJbbbbarJbbbb9GE:rJb;:FSNJbbbZMgr:lJbbb9p9DTmbar:Ohvxekcjjjj94hvkabakcetfav87ebalcwfhlaiclfhiaecufgembkkk9mbdnadcd4ae2gdTmbinababydbgecwtcw91:Yaece91cjjj98Gcjjj;8if::NUdbabclfhbadcufgdmbkkk9teiucbcbyd:K1jjbgeabcifc98GfgbBd:K1jjbdndnabZbcztgd9nmbcuhiabad9RcFFifcz4nbcuSmekaehikaik;teeeudndnaeabVciGTmbabhixekdndnadcz9pmbabhixekabhiinaiaeydbBdbaiaeydlBdlaiaeydwBdwaiaeydxBdxaeczfheaiczfhiadc9Wfgdcs0mbkkadcl6mbinaiaeydbBdbaeclfheaiclfhiadc98fgdci0mbkkdnadTmbinaiaeRbb86bbaicefhiaecefheadcufgdmbkkabk:3eedudndnabciGTmbabhixekaecFeGc:b:c:ew2hldndnadcz9pmbabhixekabhiinaialBdxaialBdwaialBdlaialBdbaiczfhiadc9Wfgdcs0mbkkadcl6mbinaialBdbaiclfhiadc98fgdci0mbkkdnadTmbinaiae86bbaicefhiadcufgdmbkkabkk81dbcjwk8Kbbbbdbbblbbbwbbbbbbbebbbdbbblbbbwbbbbc:Kwkl8WNbb'; // embed! base\n\tvar wasm_simd =\n\t\t'b9H79TebbbeKl9Gbb9Gvuuuuueu9Giuuub9Geueuikqbbebeedddilve9Weeeviebeoweuec:q:6dkr;leDo9TW9T9VV95dbH9F9F939H79T9F9J9H229F9Jt9VV7bb8A9TW79O9V9Wt9F9KW9J9V9KW9wWVtW949c919M9MWVbdY9TW79O9V9Wt9F9KW9J9V9KW69U9KW949c919M9MWVblE9TW79O9V9Wt9F9KW9J9V9KW69U9KW949tWG91W9U9JWbvL9TW79O9V9Wt9F9KW9J9V9KWS9P2tWV9p9JtboK9TW79O9V9Wt9F9KW9J9V9KWS9P2tWV9r919HtbrL9TW79O9V9Wt9F9KW9J9V9KWS9P2tWVT949Wbwl79IV9RbDq;G9Mqlbzik9:evu8Jjjjjbcz9Rhbcbheincbhdcbhiinabcwfadfaicjuaead4ceGglE86bbaialfhiadcefgdcw9hmbkaec:q:yjjbfai86bbaecitc:q1jjbfab8Piw83ibaecefgecjd9hmbkk:183lYud97dur978Jjjjjbcj;kb9Rgv8Kjjjjbc9:hodnalTmbcuhoaiRbbgrc;WeGc:Ge9hmbarcsGgwce0mbc9:hoalcufadcd4cbawEgDadfgrcKcaawEgqaraq0Egk6mbaicefhxavaialfgmar9Rgoad;8qbbcj;abad9Uc;WFbGcjdadca0EhPdndndnadTmbaoadfhscbhzinaeaz9nmdamax9RaD6miabazad2fhHaxaDfhOaPaeaz9RazaPfae6EgAcsfgocl4cifcd4hCavcj;cbfaoc9WGgXcetfhQavcj;cbfaXci2fhLavcj;cbfaXfhKcbhYaoc;ab6h8AincbhodnawTmbaxaYcd4fRbbhokaocFeGhEcbh3avcj;cbfh5indndndndnaEa3cet4ciGgoc9:fPdebdkamaO9RaX6mwavcj;cbfa3aX2faOaX;8qbbaOaAfhOxdkavcj;cbfa3aX2fcbaX;8kbxekamaO9RaC6moaoclVcbawEhraOaCfhocbhidna8Ambamao9Rc;Gb6mbcbhlina5alfhidndndndndndnaOalco4fRbbgqciGarfPDbedibledibkaipxbbbbbbbbbbbbbbbbpklbxlkaiaopbblaopbbbg8Eclp:mea8EpmbzeHdOiAlCvXoQrLg8Ecdp:mea8EpmbzeHdOiAlCvXoQrLpxiiiiiiiiiiiiiiiip9og8Fpxiiiiiiiiiiiiiiiip8Jg8Ep5b9cjF;8;4;W;G;ab9:9cU1:Ngacitc:q1jjbfpbibaac:q:yjjbfRbbgapsa8Ep5e9cjF;8;4;W;G;ab9:9cU1:Nghcitc:q1jjbfpbibp9UpmbedilvorzHOACXQLpPa8Fa8Ep9spklbaaaoclffahc:q:yjjbfRbbfhoxikaiaopbbwaopbbbg8Eclp:mea8EpmbzeHdOiAlCvXoQrLpxssssssssssssssssp9og8Fpxssssssssssssssssp8Jg8Ep5b9cjF;8;4;W;G;ab9:9cU1:Ngacitc:q1jjbfpbibaac:q:yjjbfRbbgapsa8Ep5e9cjF;8;4;W;G;ab9:9cU1:Nghcitc:q1jjbfpbibp9UpmbedilvorzHOACXQLpPa8Fa8Ep9spklbaaaocwffahc:q:yjjbfRbbfhoxdkaiaopbbbpklbaoczfhoxekaiaopbbdaoRbbgacitc:q1jjbfpbibaac:q:yjjbfRbbgapsaoRbeghcitc:q1jjbfpbibp9UpmbedilvorzHOACXQLpPpklbaaaocdffahc:q:yjjbfRbbfhokdndndndndndnaqcd4ciGarfPDbedibledibkaiczfpxbbbbbbbbbbbbbbbbpklbxlkaiczfaopbblaopbbbg8Eclp:mea8EpmbzeHdOiAlCvXoQrLg8Ecdp:mea8EpmbzeHdOiAlCvXoQrLpxiiiiiiiiiiiiiiiip9og8Fpxiiiiiiiiiiiiiiiip8Jg8Ep5b9cjF;8;4;W;G;ab9:9cU1:Ngacitc:q1jjbfpbibaac:q:yjjbfRbbgapsa8Ep5e9cjF;8;4;W;G;ab9:9cU1:Nghcitc:q1jjbfpbibp9UpmbedilvorzHOACXQLpPa8Fa8Ep9spklbaaaoclffahc:q:yjjbfRbbfhoxikaiczfaopbbwaopbbbg8Eclp:mea8EpmbzeHdOiAlCvXoQrLpxssssssssssssssssp9og8Fpxssssssssssssssssp8Jg8Ep5b9cjF;8;4;W;G;ab9:9cU1:Ngacitc:q1jjbfpbibaac:q:yjjbfRbbgapsa8Ep5e9cjF;8;4;W;G;ab9:9cU1:Nghcitc:q1jjbfpbibp9UpmbedilvorzHOACXQLpPa8Fa8Ep9spklbaaaocwffahc:q:yjjbfRbbfhoxdkaiczfaopbbbpklbaoczfhoxekaiczfaopbbdaoRbbgacitc:q1jjbfpbibaac:q:yjjbfRbbgapsaoRbeghcitc:q1jjbfpbibp9UpmbedilvorzHOACXQLpPpklbaaaocdffahc:q:yjjbfRbbfhokdndndndndndnaqcl4ciGarfPDbedibledibkaicafpxbbbbbbbbbbbbbbbbpklbxlkaicafaopbblaopbbbg8Eclp:mea8EpmbzeHdOiAlCvXoQrLg8Ecdp:mea8EpmbzeHdOiAlCvXoQrLpxiiiiiiiiiiiiiiiip9og8Fpxiiiiiiiiiiiiiiiip8Jg8Ep5b9cjF;8;4;W;G;ab9:9cU1:Ngacitc:q1jjbfpbibaac:q:yjjbfRbbgapsa8Ep5e9cjF;8;4;W;G;ab9:9cU1:Nghcitc:q1jjbfpbibp9UpmbedilvorzHOACXQLpPa8Fa8Ep9spklbaaaoclffahc:q:yjjbfRbbfhoxikaicafaopbbwaopbbbg8Eclp:mea8EpmbzeHdOiAlCvXoQrLpxssssssssssssssssp9og8Fpxssssssssssssssssp8Jg8Ep5b9cjF;8;4;W;G;ab9:9cU1:Ngacitc:q1jjbfpbibaac:q:yjjbfRbbgapsa8Ep5e9cjF;8;4;W;G;ab9:9cU1:Nghcitc:q1jjbfpbibp9UpmbedilvorzHOACXQLpPa8Fa8Ep9spklbaaaocwffahc:q:yjjbfRbbfhoxdkaicafaopbbbpklbaoczfhoxekaicafaopbbdaoRbbgacitc:q1jjbfpbibaac:q:yjjbfRbbgapsaoRbeghcitc:q1jjbfpbibp9UpmbedilvorzHOACXQLpPpklbaaaocdffahc:q:yjjbfRbbfhokdndndndndndnaqco4arfPDbedibledibkaic8Wfpxbbbbbbbbbbbbbbbbpklbxlkaic8Wfaopbblaopbbbg8Eclp:mea8EpmbzeHdOiAlCvXoQrLg8Ecdp:mea8EpmbzeHdOiAlCvXoQrLpxiiiiiiiiiiiiiiiip9og8Fpxiiiiiiiiiiiiiiiip8Jg8Ep5b9cjF;8;4;W;G;ab9:9cU1:Ngicitc:q1jjbfpbibaic:q:yjjbfRbbgipsa8Ep5e9cjF;8;4;W;G;ab9:9cU1:Ngqcitc:q1jjbfpbibp9UpmbedilvorzHOACXQLpPa8Fa8Ep9spklbaiaoclffaqc:q:yjjbfRbbfhoxikaic8Wfaopbbwaopbbbg8Eclp:mea8EpmbzeHdOiAlCvXoQrLpxssssssssssssssssp9og8Fpxssssssssssssssssp8Jg8Ep5b9cjF;8;4;W;G;ab9:9cU1:Ngicitc:q1jjbfpbibaic:q:yjjbfRbbgipsa8Ep5e9cjF;8;4;W;G;ab9:9cU1:Ngqcitc:q1jjbfpbibp9UpmbedilvorzHOACXQLpPa8Fa8Ep9spklbaiaocwffaqc:q:yjjbfRbbfhoxdkaic8Wfaopbbbpklbaoczfhoxekaic8WfaopbbdaoRbbgicitc:q1jjbfpbibaic:q:yjjbfRbbgipsaoRbegqcitc:q1jjbfpbibp9UpmbedilvorzHOACXQLpPpklbaiaocdffaqc:q:yjjbfRbbfhokalc;abfhialcjefaX0meaihlamao9Rc;Fb0mbkkdnaiaX9pmbaici4hlinamao9RcK6mwa5aifhqdndndndndndnaOaico4fRbbalcoG4ciGarfPDbedibledibkaqpxbbbbbbbbbbbbbbbbpkbbxlkaqaopbblaopbbbg8Eclp:mea8EpmbzeHdOiAlCvXoQrLg8Ecdp:mea8EpmbzeHdOiAlCvXoQrLpxiiiiiiiiiiiiiiiip9og8Fpxiiiiiiiiiiiiiiiip8Jg8Ep5b9cjF;8;4;W;G;ab9:9cU1:Ngacitc:q1jjbfpbibaac:q:yjjbfRbbgapsa8Ep5e9cjF;8;4;W;G;ab9:9cU1:Nghcitc:q1jjbfpbibp9UpmbedilvorzHOACXQLpPa8Fa8Ep9spkbbaaaoclffahc:q:yjjbfRbbfhoxikaqaopbbwaopbbbg8Eclp:mea8EpmbzeHdOiAlCvXoQrLpxssssssssssssssssp9og8Fpxssssssssssssssssp8Jg8Ep5b9cjF;8;4;W;G;ab9:9cU1:Ngacitc:q1jjbfpbibaac:q:yjjbfRbbgapsa8Ep5e9cjF;8;4;W;G;ab9:9cU1:Nghcitc:q1jjbfpbibp9UpmbedilvorzHOACXQLpPa8Fa8Ep9spkbbaaaocwffahc:q:yjjbfRbbfhoxdkaqaopbbbpkbbaoczfhoxekaqaopbbdaoRbbgacitc:q1jjbfpbibaac:q:yjjbfRbbgapsaoRbeghcitc:q1jjbfpbibp9UpmbedilvorzHOACXQLpPpkbbaaaocdffahc:q:yjjbfRbbfhokalcdfhlaiczfgiaX6mbkkaohOaoTmoka5aXfh5a3cefg3cl9hmbkdndndndnawTmbasaYcd4fRbbglciGPlbedwbkaXTmdavcjdfaYfhlavaYfpbdbhgcbhoinalavcj;cbfaofpblbg8JaKaofpblbg8KpmbzeHdOiAlCvXoQrLg8LaQaofpblbg8MaLaofpblbg8NpmbzeHdOiAlCvXoQrLgypmbezHdiOAlvCXorQLg8Ecep9Ta8Epxeeeeeeeeeeeeeeeeg8Fp9op9Hp9rg8Eagp9Uggp9Abbbaladfglaga8Ea8Epmlvorlvorlvorlvorp9Uggp9Abbbaladfglaga8Ea8EpmwDqkwDqkwDqkwDqkp9Uggp9Abbbaladfglaga8Ea8EpmxmPsxmPsxmPsxmPsp9Uggp9Abbbaladfglaga8LaypmwDKYqk8AExm35Ps8E8Fg8Ecep9Ta8Ea8Fp9op9Hp9rg8Ep9Uggp9Abbbaladfglaga8Ea8Epmlvorlvorlvorlvorp9Uggp9Abbbaladfglaga8Ea8EpmwDqkwDqkwDqkwDqkp9Uggp9Abbbaladfglaga8Ea8EpmxmPsxmPsxmPsxmPsp9Uggp9Abbbaladfglaga8Ja8KpmwKDYq8AkEx3m5P8Es8Fg8Ja8Ma8NpmwKDYq8AkEx3m5P8Es8Fg8KpmbezHdiOAlvCXorQLg8Ecep9Ta8Ea8Fp9op9Hp9rg8Ep9Uggp9Abbbaladfglaga8Ea8Epmlvorlvorlvorlvorp9Uggp9Abbbaladfglaga8Ea8EpmwDqkwDqkwDqkwDqkp9Uggp9Abbbaladfglaga8Ea8EpmxmPsxmPsxmPsxmPsp9Uggp9Abbbaladfglaga8Ja8KpmwDKYqk8AExm35Ps8E8Fg8Ecep9Ta8Ea8Fp9op9Hp9rg8Ep9Ug8Fp9Abbbaladfgla8Fa8Ea8Epmlvorlvorlvorlvorp9Ug8Fp9Abbbaladfgla8Fa8Ea8EpmwDqkwDqkwDqkwDqkp9Ug8Fp9Abbbaladfgla8Fa8Ea8EpmxmPsxmPsxmPsxmPsp9Uggp9AbbbaladfhlaoczfgoaX6mbxikkaXTmeavcjdfaYfhlavaYfpbdbhgcbhoinalavcj;cbfaofpblbg8JaKaofpblbg8KpmbzeHdOiAlCvXoQrLg8LaQaofpblbg8MaLaofpblbg8NpmbzeHdOiAlCvXoQrLgypmbezHdiOAlvCXorQLg8Ecep:nea8Epxebebebebebebebebg8Fp9op:bep9rg8Eagp:oeggp9Abbbaladfglaga8Ea8Epmlvorlvorlvorlvorp:oeggp9Abbbaladfglaga8Ea8EpmwDqkwDqkwDqkwDqkp:oeggp9Abbbaladfglaga8Ea8EpmxmPsxmPsxmPsxmPsp:oeggp9Abbbaladfglaga8LaypmwDKYqk8AExm35Ps8E8Fg8Ecep:nea8Ea8Fp9op:bep9rg8Ep:oeggp9Abbbaladfglaga8Ea8Epmlvorlvorlvorlvorp:oeggp9Abbbaladfglaga8Ea8EpmwDqkwDqkwDqkwDqkp:oeggp9Abbbaladfglaga8Ea8EpmxmPsxmPsxmPsxmPsp:oeggp9Abbbaladfglaga8Ja8KpmwKDYq8AkEx3m5P8Es8Fg8Ja8Ma8NpmwKDYq8AkEx3m5P8Es8Fg8KpmbezHdiOAlvCXorQLg8Ecep:nea8Ea8Fp9op:bep9rg8Ep:oeggp9Abbbaladfglaga8Ea8Epmlvorlvorlvorlvorp:oeggp9Abbbaladfglaga8Ea8EpmwDqkwDqkwDqkwDqkp:oeggp9Abbbaladfglaga8Ea8EpmxmPsxmPsxmPsxmPsp:oeggp9Abbbaladfglaga8Ja8KpmwDKYqk8AExm35Ps8E8Fg8Ecep:nea8Ea8Fp9op:bep9rg8Ep:oeg8Fp9Abbbaladfgla8Fa8Ea8Epmlvorlvorlvorlvorp:oeg8Fp9Abbbaladfgla8Fa8Ea8EpmwDqkwDqkwDqkwDqkp:oeg8Fp9Abbbaladfgla8Fa8Ea8EpmxmPsxmPsxmPsxmPsp:oeggp9AbbbaladfhlaoczfgoaX6mbxdkkaXTmbcbhocbalcl4gl9Rc8FGhiavcjdfaYfhravaYfpbdbh8Finaravcj;cbfaofpblbggaKaofpblbg8JpmbzeHdOiAlCvXoQrLg8KaQaofpblbg8LaLaofpblbg8MpmbzeHdOiAlCvXoQrLg8NpmbezHdiOAlvCXorQLg8Eaip:Rea8Ealp:Sep9qg8Ea8Fp9rg8Fp9Abbbaradfgra8Fa8Ea8Epmlvorlvorlvorlvorp9rg8Fp9Abbbaradfgra8Fa8Ea8EpmwDqkwDqkwDqkwDqkp9rg8Fp9Abbbaradfgra8Fa8Ea8EpmxmPsxmPsxmPsxmPsp9rg8Fp9Abbbaradfgra8Fa8Ka8NpmwDKYqk8AExm35Ps8E8Fg8Eaip:Rea8Ealp:Sep9qg8Ep9rg8Fp9Abbbaradfgra8Fa8Ea8Epmlvorlvorlvorlvorp9rg8Fp9Abbbaradfgra8Fa8Ea8EpmwDqkwDqkwDqkwDqkp9rg8Fp9Abbbaradfgra8Fa8Ea8EpmxmPsxmPsxmPsxmPsp9rg8Fp9Abbbaradfgra8Faga8JpmwKDYq8AkEx3m5P8Es8Fgga8La8MpmwKDYq8AkEx3m5P8Es8Fg8JpmbezHdiOAlvCXorQLg8Eaip:Rea8Ealp:Sep9qg8Ep9rg8Fp9Abbbaradfgra8Fa8Ea8Epmlvorlvorlvorlvorp9rg8Fp9Abbbaradfgra8Fa8Ea8EpmwDqkwDqkwDqkwDqkp9rg8Fp9Abbbaradfgra8Fa8Ea8EpmxmPsxmPsxmPsxmPsp9rg8Fp9Abbbaradfgra8Faga8JpmwDKYqk8AExm35Ps8E8Fg8Eaip:Rea8Ealp:Sep9qg8Ep9rg8Fp9Abbbaradfgra8Fa8Ea8Epmlvorlvorlvorlvorp9rg8Fp9Abbbaradfgra8Fa8Ea8EpmwDqkwDqkwDqkwDqkp9rg8Fp9Abbbaradfgra8Fa8Ea8EpmxmPsxmPsxmPsxmPsp9rg8Fp9AbbbaradfhraoczfgoaX6mbkkaYclfgYad6mbkaHavcjdfaAad2;8qbbavavcjdfaAcufad2fad;8qbbaAazfhzc9:hoaOhxaOmbxlkkaeTmbaDalfhrcbhocuhlinaralaD9RglfaD6mdaPaeao9RaoaPfae6Eaofgoae6mbkaial9Rhxkcbc99amax9RakSEhoxekc9:hokavcj;kbf8Kjjjjbaokwbz:bjjjbk:TseHu8Jjjjjbc;ae9Rgv8Kjjjjbc9:hodnaeci9UgrcHfal0mbcuhoaiRbbgwc;WeGc;Ge9hmbawcsGgDce0mbavc;abfcFecje;8kbavcUf9cu83ibavc8Wf9cu83ibavcyf9cu83ibavcaf9cu83ibavcKf9cu83ibavczf9cu83ibav9cu83iwav9cu83ibaialfc9WfhqaicefgwarfhldnaeTmbcmcsaDceSEhkcbhxcbhmcbhrcbhicbhoindnalaq9nmbc9:hoxikdndnawRbbgDc;Ve0mbavc;abfaoaDcu7gPcl4fcsGcitfgsydlhzasydbhHdndnaDcsGgsak9pmbavaiaPfcsGcdtfydbaxasEhDaxasTgOfhxxekdndnascsSmbcehOasc987asamffcefhDxekalcefhDal8SbbgscFeGhPdndnascu9mmbaDhlxekalcvfhlaPcFbGhPcrhsdninaD8SbbgOcFbGastaPVhPaOcu9kmeaDcefhDascrfgsc8J9hmbxdkkaDcefhlkcehOaPce4cbaPceG9R7amfhDkaDhmkavc;abfaocitfgsaDBdbasazBdlavaicdtfaDBdbavc;abfaocefcsGcitfgsaHBdbasaDBdlaocdfhoaOaifhidnadcd9hmbabarcetfgsaH87ebasclfaD87ebascdfaz87ebxdkabarcdtfgsaHBdbascwfaDBdbasclfazBdbxekdnaDcpe0mbaxcefgOavaiaqaDcsGfRbbgscl49RcsGcdtfydbascz6gPEhDavaias9RcsGcdtfydbaOaPfgzascsGgOEhsaOThOdndnadcd9hmbabarcetfgHax87ebaHclfas87ebaHcdfaD87ebxekabarcdtfgHaxBdbaHcwfasBdbaHclfaDBdbkavaicdtfaxBdbavc;abfaocitfgHaDBdbaHaxBdlavaicefgicsGcdtfaDBdbavc;abfaocefcsGcitfgHasBdbaHaDBdlavaiaPfgicsGcdtfasBdbavc;abfaocdfcsGcitfgDaxBdbaDasBdlaocifhoaiaOfhiazaOfhxxekaxcbalRbbgHEgAaDc;:eSgDfhzaHcsGhCaHcl4hXdndnaHcs0mbazcefhOxekazhOavaiaX9RcsGcdtfydbhzkdndnaCmbaOcefhxxekaOhxavaiaH9RcsGcdtfydbhOkdndnaDTmbalcefhDxekalcdfhDal8SbegPcFeGhsdnaPcu9kmbalcofhAascFbGhscrhldninaD8SbbgPcFbGaltasVhsaPcu9kmeaDcefhDalcrfglc8J9hmbkaAhDxekaDcefhDkasce4cbasceG9R7amfgmhAkdndnaXcsSmbaDhsxekaDcefhsaD8SbbglcFeGhPdnalcu9kmbaDcvfhzaPcFbGhPcrhldninas8SbbgDcFbGaltaPVhPaDcu9kmeascefhsalcrfglc8J9hmbkazhsxekascefhskaPce4cbaPceG9R7amfgmhzkdndnaCcsSmbashlxekascefhlas8SbbgDcFeGhPdnaDcu9kmbascvfhOaPcFbGhPcrhDdninal8SbbgscFbGaDtaPVhPascu9kmealcefhlaDcrfgDc8J9hmbkaOhlxekalcefhlkaPce4cbaPceG9R7amfgmhOkdndnadcd9hmbabarcetfgDaA87ebaDclfaO87ebaDcdfaz87ebxekabarcdtfgDaABdbaDcwfaOBdbaDclfazBdbkavc;abfaocitfgDazBdbaDaABdlavaicdtfaABdbavc;abfaocefcsGcitfgDaOBdbaDazBdlavaicefgicsGcdtfazBdbavc;abfaocdfcsGcitfgDaABdbaDaOBdlavaiaHcz6aXcsSVfgicsGcdtfaOBdbaiaCTaCcsSVfhiaocifhokawcefhwaocsGhoaicsGhiarcifgrae6mbkkcbc99alaqSEhokavc;aef8Kjjjjbaok:clevu8Jjjjjbcz9Rhvdnaecvfal9nmbc9:skdnaiRbbc;:eGc;qeSmbcuskav9cb83iwaicefhoaialfc98fhrdnaeTmbdnadcdSmbcbhwindnaoar6mbc9:skaocefhlao8SbbgicFeGhddndnaicu9mmbalhoxekaocvfhoadcFbGhdcrhidninal8SbbgDcFbGaitadVhdaDcu9kmealcefhlaicrfgic8J9hmbxdkkalcefhokabawcdtfadc8Etc8F91adcd47avcwfadceGcdtVglydbfgiBdbalaiBdbawcefgwae9hmbxdkkcbhwindnaoar6mbc9:skaocefhlao8SbbgicFeGhddndnaicu9mmbalhoxekaocvfhoadcFbGhdcrhidninal8SbbgDcFbGaitadVhdaDcu9kmealcefhlaicrfgic8J9hmbxdkkalcefhokabawcetfadc8Etc8F91adcd47avcwfadceGcdtVglydbfgi87ebalaiBdbawcefgwae9hmbkkcbc99aoarSEk:SPliuo97eue978Jjjjjbca9Rhiaec98Ghldndnadcl9hmbdnalTmbcbhvabhdinadadpbbbgocKp:RecKp:Sep;6egraocwp:RecKp:Sep;6earp;Geaoczp:RecKp:Sep;6egwp;Gep;Kep;LegDpxbbbbbbbbbbbbbbbbp:2egqarpxbbbjbbbjbbbjbbbjgkp9op9rp;Kegrpxbb;:9cbb;:9cbb;:9cbb;:9cararp;MeaDaDp;Meawaqawakp9op9rp;Kegrarp;Mep;Kep;Kep;Jep;Negwp;Mepxbbn0bbn0bbn0bbn0gqp;KepxFbbbFbbbFbbbFbbbp9oaopxbbbFbbbFbbbFbbbFp9op9qarawp;Meaqp;Kecwp:RepxbFbbbFbbbFbbbFbbp9op9qaDawp;Meaqp;Keczp:RepxbbFbbbFbbbFbbbFbp9op9qpkbbadczfhdavclfgval6mbkkalaeSmeaipxbbbbbbbbbbbbbbbbgqpklbaiabalcdtfgdaeciGglcdtgv;8qbbdnalTmbaiaipblbgocKp:RecKp:Sep;6egraocwp:RecKp:Sep;6earp;Geaoczp:RecKp:Sep;6egwp;Gep;Kep;LegDaqp:2egqarpxbbbjbbbjbbbjbbbjgkp9op9rp;Kegrpxbb;:9cbb;:9cbb;:9cbb;:9cararp;MeaDaDp;Meawaqawakp9op9rp;Kegrarp;Mep;Kep;Kep;Jep;Negwp;Mepxbbn0bbn0bbn0bbn0gqp;KepxFbbbFbbbFbbbFbbbp9oaopxbbbFbbbFbbbFbbbFp9op9qarawp;Meaqp;Kecwp:RepxbFbbbFbbbFbbbFbbp9op9qaDawp;Meaqp;Keczp:RepxbbFbbbFbbbFbbbFbp9op9qpklbkadaiav;8qbbskdnalTmbcbhvabhdinadczfgxaxpbbbgopxbbbbbbFFbbbbbbFFgkp9oadpbbbgDaopmbediwDqkzHOAKY8AEgwczp:Reczp:Sep;6egraDaopmlvorxmPsCXQL358E8FpxFubbFubbFubbFubbp9op;7eawczp:Sep;6egwp;Gearp;Gep;Kep;Legopxbbbbbbbbbbbbbbbbp:2egqarpxbbbjbbbjbbbjbbbjgmp9op9rp;Kegrpxb;:FSb;:FSb;:FSb;:FSararp;Meaoaop;Meawaqawamp9op9rp;Kegrarp;Mep;Kep;Kep;Jep;Negwp;Mepxbbn0bbn0bbn0bbn0gqp;KepxFFbbFFbbFFbbFFbbp9oaoawp;Meaqp;Keczp:Rep9qgoarawp;Meaqp;KepxFFbbFFbbFFbbFFbbp9ogrpmwDKYqk8AExm35Ps8E8Fp9qpkbbadaDakp9oaoarpmbezHdiOAlvCXorQLp9qpkbbadcafhdavclfgval6mbkkalaeSmbaiczfpxbbbbbbbbbbbbbbbbgopklbaiaopklbaiabalcitfgdaeciGglcitgv;8qbbdnalTmbaiaipblzgopxbbbbbbFFbbbbbbFFgkp9oaipblbgDaopmbediwDqkzHOAKY8AEgwczp:Reczp:Sep;6egraDaopmlvorxmPsCXQL358E8FpxFubbFubbFubbFubbp9op;7eawczp:Sep;6egwp;Gearp;Gep;Kep;Legopxbbbbbbbbbbbbbbbbp:2egqarpxbbbjbbbjbbbjbbbjgmp9op9rp;Kegrpxb;:FSb;:FSb;:FSb;:FSararp;Meaoaop;Meawaqawamp9op9rp;Kegrarp;Mep;Kep;Kep;Jep;Negwp;Mepxbbn0bbn0bbn0bbn0gqp;KepxFFbbFFbbFFbbFFbbp9oaoawp;Meaqp;Keczp:Rep9qgoarawp;Meaqp;KepxFFbbFFbbFFbbFFbbp9ogrpmwDKYqk8AExm35Ps8E8Fp9qpklzaiaDakp9oaoarpmbezHdiOAlvCXorQLp9qpklbkadaiav;8qbbkk:oDllue97euv978Jjjjjbc8W9Rhidnaec98GglTmbcbhvabhoinaiaopbbbgraoczfgwpbbbgDpmlvorxmPsCXQL358E8Fgqczp:Segkclp:RepklbaopxbbjZbbjZbbjZbbjZpx;Zl81Z;Zl81Z;Zl81Z;Zl81Zakpxibbbibbbibbbibbbp9qp;6ep;NegkaraDpmbediwDqkzHOAKY8AEgrczp:Reczp:Sep;6ep;MegDaDp;Meakarczp:Sep;6ep;Megxaxp;Meakaqczp:Reczp:Sep;6ep;Megqaqp;Mep;Kep;Kep;Lepxbbbbbbbbbbbbbbbbp:4ep;Jepxb;:FSb;:FSb;:FSb;:FSgkp;Mepxbbn0bbn0bbn0bbn0grp;KepxFFbbFFbbFFbbFFbbgmp9oaxakp;Mearp;Keczp:Rep9qgxaDakp;Mearp;Keamp9oaqakp;Mearp;Keczp:Rep9qgkpmbezHdiOAlvCXorQLgrp5baipblbpEb:T:j83ibaocwfarp5eaipblbpEe:T:j83ibawaxakpmwDKYqk8AExm35Ps8E8Fgkp5baipblbpEd:T:j83ibaocKfakp5eaipblbpEi:T:j83ibaocafhoavclfgval6mbkkdnalaeSmbaiczfpxbbbbbbbbbbbbbbbbgkpklbaiakpklbaiabalcitfgoaeciGgvcitgw;8qbbdnavTmbaiaipblbgraipblzgDpmlvorxmPsCXQL358E8Fgqczp:Segkclp:RepklaaipxbbjZbbjZbbjZbbjZpx;Zl81Z;Zl81Z;Zl81Z;Zl81Zakpxibbbibbbibbbibbbp9qp;6ep;NegkaraDpmbediwDqkzHOAKY8AEgrczp:Reczp:Sep;6ep;MegDaDp;Meakarczp:Sep;6ep;Megxaxp;Meakaqczp:Reczp:Sep;6ep;Megqaqp;Mep;Kep;Kep;Lepxbbbbbbbbbbbbbbbbp:4ep;Jepxb;:FSb;:FSb;:FSb;:FSgkp;Mepxbbn0bbn0bbn0bbn0grp;KepxFFbbFFbbFFbbFFbbgmp9oaxakp;Mearp;Keczp:Rep9qgxaDakp;Mearp;Keamp9oaqakp;Mearp;Keczp:Rep9qgkpmbezHdiOAlvCXorQLgrp5baipblapEb:T:j83ibaiarp5eaipblapEe:T:j83iwaiaxakpmwDKYqk8AExm35Ps8E8Fgkp5baipblapEd:T:j83izaiakp5eaipblapEi:T:j83iKkaoaiaw;8qbbkk;uddiue978Jjjjjbc;ab9Rhidnadcd4ae2glc98GgvTmbcbheabhdinadadpbbbgocwp:Recwp:Sep;6eaocep:SepxbbjFbbjFbbjFbbjFp9opxbbjZbbjZbbjZbbjZp:Uep;Mepkbbadczfhdaeclfgeav6mbkkdnavalSmbaic8WfpxbbbbbbbbbbbbbbbbgopklbaicafaopklbaiczfaopklbaiaopklbaiabavcdtfgdalciGgecdtgv;8qbbdnaeTmbaiaipblbgocwp:Recwp:Sep;6eaocep:SepxbbjFbbjFbbjFbbjFp9opxbbjZbbjZbbjZbbjZp:Uep;Mepklbkadaiav;8qbbkk9teiucbcbydj1jjbgeabcifc98GfgbBdj1jjbdndnabZbcztgd9nmbcuhiabad9RcFFifcz4nbcuSmekaehikaikkkebcjwklz:Dbb'; // embed! simd\n\n\tvar detector = new Uint8Array([\n\t\t0, 97, 115, 109, 1, 0, 0, 0, 1, 4, 1, 96, 0, 0, 3, 3, 2, 0, 0, 5, 3, 1, 0, 1, 12, 1, 0, 10, 22, 2, 12, 0, 65, 0, 65, 0, 65, 0, 252, 10, 0, 0,\n\t\t11, 7, 0, 65, 0, 253, 15, 26, 11,\n\t]);\n\tvar wasmpack = new Uint8Array([\n\t\t32, 0, 65, 2, 1, 106, 34, 33, 3, 128, 11, 4, 13, 64, 6, 253, 10, 7, 15, 116, 127, 5, 8, 12, 40, 16, 19, 54, 20, 9, 27, 255, 113, 17, 42, 67,\n\t\t24, 23, 146, 148, 18, 14, 22, 45, 70, 69, 56, 114, 101, 21, 25, 63, 75, 136, 108, 28, 118, 29, 73, 115,\n\t]);\n\n\tif (typeof WebAssembly !== 'object') {\n\t\treturn {\n\t\t\tsupported: false,\n\t\t};\n\t}\n\n\tvar wasm = WebAssembly.validate(detector) ? unpack(wasm_simd) : unpack(wasm_base);\n\n\tvar instance;\n\n\tvar ready = WebAssembly.instantiate(wasm, {}).then(function (result) {\n\t\tinstance = result.instance;\n\t\tinstance.exports.__wasm_call_ctors();\n\t});\n\n\tfunction unpack(data) {\n\t\tvar result = new Uint8Array(data.length);\n\t\tfor (var i = 0; i < data.length; ++i) {\n\t\t\tvar ch = data.charCodeAt(i);\n\t\t\tresult[i] = ch > 96 ? ch - 97 : ch > 64 ? ch - 39 : ch + 4;\n\t\t}\n\t\tvar write = 0;\n\t\tfor (var i = 0; i < data.length; ++i) {\n\t\t\tresult[write++] = result[i] < 60 ? wasmpack[result[i]] : (result[i] - 60) * 64 + result[++i];\n\t\t}\n\t\treturn result.buffer.slice(0, write);\n\t}\n\n\tfunction decode(instance, fun, target, count, size, source, filter) {\n\t\tvar sbrk = instance.exports.sbrk;\n\t\tvar count4 = (count + 3) & ~3;\n\t\tvar tp = sbrk(count4 * size);\n\t\tvar sp = sbrk(source.length);\n\t\tvar heap = new Uint8Array(instance.exports.memory.buffer);\n\t\theap.set(source, sp);\n\t\tvar res = fun(tp, count, size, sp, source.length);\n\t\tif (res == 0 && filter) {\n\t\t\tfilter(tp, count4, size);\n\t\t}\n\t\ttarget.set(heap.subarray(tp, tp + count * size));\n\t\tsbrk(tp - sbrk(0));\n\t\tif (res != 0) {\n\t\t\tthrow new Error('Malformed buffer data: ' + res);\n\t\t}\n\t}\n\n\tvar filters = {\n\t\tNONE: '',\n\t\tOCTAHEDRAL: 'meshopt_decodeFilterOct',\n\t\tQUATERNION: 'meshopt_decodeFilterQuat',\n\t\tEXPONENTIAL: 'meshopt_decodeFilterExp',\n\t};\n\n\tvar decoders = {\n\t\tATTRIBUTES: 'meshopt_decodeVertexBuffer',\n\t\tTRIANGLES: 'meshopt_decodeIndexBuffer',\n\t\tINDICES: 'meshopt_decodeIndexSequence',\n\t};\n\n\tvar workers = [];\n\tvar requestId = 0;\n\n\tfunction createWorker(url) {\n\t\tvar worker = {\n\t\t\tobject: new Worker(url),\n\t\t\tpending: 0,\n\t\t\trequests: {},\n\t\t};\n\n\t\tworker.object.onmessage = function (event) {\n\t\t\tvar data = event.data;\n\n\t\t\tworker.pending -= data.count;\n\t\t\tworker.requests[data.id][data.action](data.value);\n\t\t\tdelete worker.requests[data.id];\n\t\t};\n\n\t\treturn worker;\n\t}\n\n\tfunction initWorkers(count) {\n\t\tvar source =\n\t\t\t'self.ready = WebAssembly.instantiate(new Uint8Array([' +\n\t\t\tnew Uint8Array(wasm) +\n\t\t\t']), {})' +\n\t\t\t'.then(function(result) { result.instance.exports.__wasm_call_ctors(); return result.instance; });' +\n\t\t\t'self.onmessage = ' +\n\t\t\tworkerProcess.name +\n\t\t\t';' +\n\t\t\tdecode.toString() +\n\t\t\tworkerProcess.toString();\n\n\t\tvar blob = new Blob([source], { type: 'text/javascript' });\n\t\tvar url = URL.createObjectURL(blob);\n\n\t\tfor (var i = workers.length; i < count; ++i) {\n\t\t\tworkers[i] = createWorker(url);\n\t\t}\n\n\t\tfor (var i = count; i < workers.length; ++i) {\n\t\t\tworkers[i].object.postMessage({});\n\t\t}\n\n\t\tworkers.length = count;\n\n\t\tURL.revokeObjectURL(url);\n\t}\n\n\tfunction decodeWorker(count, size, source, mode, filter) {\n\t\tvar worker = workers[0];\n\n\t\tfor (var i = 1; i < workers.length; ++i) {\n\t\t\tif (workers[i].pending < worker.pending) {\n\t\t\t\tworker = workers[i];\n\t\t\t}\n\t\t}\n\n\t\treturn new Promise(function (resolve, reject) {\n\t\t\tvar data = new Uint8Array(source);\n\t\t\tvar id = ++requestId;\n\n\t\t\tworker.pending += count;\n\t\t\tworker.requests[id] = { resolve: resolve, reject: reject };\n\t\t\tworker.object.postMessage({ id: id, count: count, size: size, source: data, mode: mode, filter: filter }, [data.buffer]);\n\t\t});\n\t}\n\n\tfunction workerProcess(event) {\n\t\tvar data = event.data;\n\t\tif (!data.id) {\n\t\t\treturn self.close();\n\t\t}\n\t\tself.ready.then(function (instance) {\n\t\t\ttry {\n\t\t\t\tvar target = new Uint8Array(data.count * data.size);\n\t\t\t\tdecode(instance, instance.exports[data.mode], target, data.count, data.size, data.source, instance.exports[data.filter]);\n\t\t\t\tself.postMessage({ id: data.id, count: data.count, action: 'resolve', value: target }, [target.buffer]);\n\t\t\t} catch (error) {\n\t\t\t\tself.postMessage({ id: data.id, count: data.count, action: 'reject', value: error });\n\t\t\t}\n\t\t});\n\t}\n\n\treturn {\n\t\tready: ready,\n\t\tsupported: true,\n\t\tuseWorkers: function (count) {\n\t\t\tinitWorkers(count);\n\t\t},\n\t\tdecodeVertexBuffer: function (target, count, size, source, filter) {\n\t\t\tdecode(instance, instance.exports.meshopt_decodeVertexBuffer, target, count, size, source, instance.exports[filters[filter]]);\n\t\t},\n\t\tdecodeIndexBuffer: function (target, count, size, source) {\n\t\t\tdecode(instance, instance.exports.meshopt_decodeIndexBuffer, target, count, size, source);\n\t\t},\n\t\tdecodeIndexSequence: function (target, count, size, source) {\n\t\t\tdecode(instance, instance.exports.meshopt_decodeIndexSequence, target, count, size, source);\n\t\t},\n\t\tdecodeGltfBuffer: function (target, count, size, source, mode, filter) {\n\t\t\tdecode(instance, instance.exports[decoders[mode]], target, count, size, source, instance.exports[filters[filter]]);\n\t\t},\n\t\tdecodeGltfBufferAsync: function (count, size, source, mode, filter) {\n\t\t\tif (workers.length > 0) {\n\t\t\t\treturn decodeWorker(count, size, source, decoders[mode], filters[filter]);\n\t\t\t}\n\n\t\t\treturn ready.then(function () {\n\t\t\t\tvar target = new Uint8Array(count * size);\n\t\t\t\tdecode(instance, instance.exports[decoders[mode]], target, count, size, source, instance.exports[filters[filter]]);\n\t\t\t\treturn target;\n\t\t\t});\n\t\t},\n\t};\n})();\n\n// export! MeshoptDecoder\nif (typeof exports === 'object' && typeof module === 'object') module.exports = MeshoptDecoder;\nelse if (typeof define === 'function' && define['amd'])\n\tdefine([], function () {\n\t\treturn MeshoptDecoder;\n\t});\nelse if (typeof exports === 'object') exports['MeshoptDecoder'] = MeshoptDecoder;\nelse (typeof self !== 'undefined' ? self : this).MeshoptDecoder = MeshoptDecoder;\n"
// One short-lived local decoder. The same pure payload operations are
// available synchronously on browsers with workers or blob URLs disabled.
function roomPayload(payload,id){
 if(!panes)return
 const {v,index,pos,vertexCount}=payload
 const attributes={position:{count:vertexCount,getX:i=>pos[3*i],getY:i=>pos[3*i+1],getZ:i=>pos[3*i+2]},
  finish:{offset:6,data:{array:v,stride:16}},bayTint:{offset:12}}
 panes({index:{array:index},attributes,setAttribute(k,a){if(k==='ycPane')payload.rooms=a.array}},id)
}
function packPayload(payload){
 const {v,vertexCount,rooms}=payload
 // Both window welding and the crown tools need the original GLB.
 // Pack only after those jobs. Trees keep the same aligned stride and
 // use no window attribute. Preserve the signed normal bytes verbatim.
 // Three uploads signed and unsigned interleaves separately, even when
 // they share a backing store. Copy whole words without numeric conversion.
 const paint=new Uint8Array(vertexCount*8),normals=new Int8Array(vertexCount*4)
 const src=new Uint32Array(v.buffer),dst=new Uint32Array(normals.buffer),rgb=new Uint32Array(paint.buffer)
 const kinds=new Uint16Array(v.buffer),windows=rooms&&new Uint16Array(rooms.buffer),pairs=new Uint16Array(paint.buffer)
 for(let i=0;i<vertexCount;i++){
  dst[i]=src[4*i+2]
  pairs[4*i]=kinds[8*i+3]
  if(windows)pairs[4*i+1]=windows[i]
  rgb[2*i+1]=src[4*i+3]
  paint[8*i+7]=v[16*i+11]
 }
 payload.v=paint;payload.normals=normals;payload.hasPanes=!!windows;payload.rooms=null
}
// The worker runs the same crown and silhouette functions on raw buffers.
// Only positions and normals that vary by planting need a second copy.
function forestPayload(payload,sites,eye,buffers){
 class VectorData{
  constructor(array,size=3,normalized=false){
   this.array=array;this.count=array.length/size;this.normalized=normalized
  }
  clone(){return new VectorData(this.array.slice())}
  getX(i){return this.array[3*i]}
  getY(i){return this.array[3*i+1]}
  getZ(i){return this.array[3*i+2]}
  setY(i,y){this.array[3*i+1]=y}
  setXYZ(i,x,y,z){
   if(this.normalized){x=Math.round(x*127);y=Math.round(y*127);z=Math.round(z*127)}
   const d=i*3;this.array[d]=x;this.array[d+1]=y;this.array[d+2]=z
  }
 }
 class Branch{
  setIndex(){}
  setAttribute(name,attr){this.attributes[name]=attr}
  getAttribute(name){return this.attributes[name]}
  computeBoundingBox(){
   const p=this.attributes.position.array
   let l=Infinity,r=-Infinity,b=Infinity,t=-Infinity,z=Infinity,d=-Infinity
   for(let i=0;i<p.length;i+=3){
    l=Math.min(l,p[i]);r=Math.max(r,p[i]);b=Math.min(b,p[i+1]);t=Math.max(t,p[i+1]);z=Math.min(z,p[i+2]);d=Math.max(d,p[i+2])
   }
   this.boundingBox={min:{toArray:()=>[l,b,z]},max:{toArray:()=>[r,t,d]}}
   const x=(l+r)*.5,y=(b+t)*.5,w=(z+d)*.5
   let radius=0
   for(let i=0;i<p.length;i+=3){
    const dx=x-p[i],dy=y-p[i+1],dz=w-p[i+2]
    radius=Math.max(radius,dx*dx+dy*dy+dz*dz)
   }
   this.radius=Math.sqrt(radius)
  }
  computeBoundingSphere(){}
 }
 const bytes=payload.v,n=new Int8Array(bytes.buffer,bytes.byteOffset,bytes.byteLength)
 const geometry=new Branch()
 geometry.attributes={position:new VectorData(payload.pos),finish:{getX:i=>bytes[16*i+6]},
  normal:{getX:i=>Math.max(-1,n[i*16+8]/127),getY:i=>Math.max(-1,n[i*16+9]/127),getZ:i=>Math.max(-1,n[i*16+10]/127)}}
 const source={geometry}
 payload.plants=[]
 for(const e of sites){
  const tree=streetCanopy(source,e),g=tree.geometry
  e.page={children:[tree]}
  const packet={profile:crownProfile(e,eye)}
  if(g!==geometry){
   packet.positions=g.attributes.position.array;packet.normals=g.attributes.normal.array
   packet.bounds=tree.bounds;packet.radius=g.radius;packet.lift=g.userData.crownLift;packet.trim=!!g.userData.trimTip
   buffers.push(packet.positions.buffer,packet.normals.buffer)
  }
  payload.plants.push([e.root.id,packet])
 }
}
function preparedCrown(asset,packet){
 const src=asset.geometry,g=new src.constructor(),p=src.attributes.position
 const {bounds,radius,lift,positions,normals}=packet
 g.attributes={...src.attributes,...(packet.attributes||{position:new p.constructor(positions,3),normal:new p.constructor(normals,3,true)})}
 g.setIndex(src.index)
 g.boundingBox=new T.Box3(V(...bounds[0]),V(...bounds[1]))
 g.boundingSphere=new T.Sphere(g.boundingBox.getCenter(V()),radius)
 g.userData={...src.userData,boundary:bounds,crownLift:lift}
 return {...asset,geometry:g,bounds}
}

async function runPayload(event){
 const {id,body,block,sites,eye,compact}=event.data
 try{
  const stream=new Blob([bytes(body)]).stream().pipeThrough(new DecompressionStream('gzip'))
  const bin=new Uint8Array(await new Response(stream).arrayBuffer())
  await MeshoptDecoder.ready
  const payload=readPayload(bin)
  if(block){
   shapePayload(payload,block)
   roomPayload(payload,block.id)
   payload.mask=buildOcclusionMask(payload.pos,payload.index,block.yaw||0)
  }
  const buffers=[payload.index.buffer,payload.pos.buffer]
  if(payload.mask)buffers.push(payload.mask.data.buffer)
  if(sites?.length)forestPayload(payload,sites,eye,buffers)
  if(compact&&(!block||payload.rooms))packPayload(payload)
  buffers.push(payload.v.buffer)
  if(payload.normals)buffers.push(payload.normals.buffer)
  else if(payload.rooms)buffers.push(payload.rooms.buffer)
  paintBlock(payload,buffers)
  self.postMessage({id,payload},buffers)
 }catch{self.postMessage({id})}
}
let modelWorker=null,modelTimer=0,modelDisabled=false
const callbacks=new Map()
function closeModelWorker(broken=false){
 if(broken)modelDisabled=true
 if(modelWorker){modelWorker.terminate();modelWorker=null}
 clearTimeout(modelTimer)
 for(const fn of callbacks.values())fn(null)
 callbacks.clear()
}
function retireModelWorker(){
 clearTimeout(modelTimer)
 modelTimer=setTimeout(()=>closeModelWorker(callbacks.size>0),callbacks.size?12000:6500)
}
function loadPayload(id,body,compact=false){
 if(modelDisabled||typeof Worker==='undefined'||typeof DecompressionStream==='undefined'||typeof URL?.createObjectURL!=='function')return null
 try{
  if(!modelWorker){
   const code=Bay.Climate?.panes?.toString()||''
   const source=['"use strict";\n',localDecoder,'\nconst T={BufferAttribute:class{constructor(array){this.array=array}}}, {sin,min,max,floor}=Math;\n',
    'const panes=',code.startsWith('function panes(')?code:'null',';\nconst bytes=',Bay.bytes.toString(),';\n',
    streetCanopy.toString(),'\n',trimCrown.toString(),'\n',crownProfile.toString(),'\n',forestPayload.toString(),'\n',
    'const printed=new Set();\n',plateKey.toString(),'\n',paintPlate.toString(),'\n',paintBlock.toString(),'\n',
    buildOcclusionMask.toString(),'\n',readPayload.toString(),'\n',shapePayload.toString(),'\n',roomPayload.toString(),'\n',packPayload.toString(),'\nself.onmessage=',runPayload.toString(),';']
   const url=URL.createObjectURL(new Blob(source,{type:'text/javascript'}))
   try{modelWorker=new Worker(url,{name:'Yunwan GLB'})}finally{URL.revokeObjectURL(url)}
   const local=modelWorker
   local.onerror=local.onmessageerror=e=>{e.preventDefault?.();if(modelWorker===local)closeModelWorker(true)}
   local.onmessage=({data})=>{
    if(modelWorker!==local)return
    const cb=callbacks.get(data.id)
    callbacks.delete(data.id)
    if(!data.payload)closeModelWorker(true)
    else retireModelWorker()
    cb?.(data.payload||null)
   }
  }
  const b=Bay.plan?.blocks.find(o=>o.id===id.replace(/-d$/,''))
  const block=b?.fit?{id:b.id,h:b.h,fit:b.fit,yaw:b.yaw?Math.PI:0}:null
  const response=new Promise(resolve=>callbacks.set(id,resolve))
  const sites=[],eye=Bay.View?.eye
  if(!block&&eye)for(const e of Bay.View.plantings||[]){
   if(!e.canopy||e.kind!==id&&e.canopy!==id)continue
   const {city,x,z,k,kind,root}=e
   sites.push({city,x,z,k,kind,root:{id:root.id,rotation:{y:root.rotation.y}}})
  }
  modelWorker.postMessage({id,body,block,sites,compact,eye:sites.length?{x:eye.x,y:eye.y,z:eye.z}:null});retireModelWorker()
  return response
 }catch{closeModelWorker(true);return null}
}

// Separate transfer from decoding. The local file version and data
// saving clients keep their two regular loading slots.
const online=typeof location!=='undefined'&&location.protocol==='https:'
const metered=online&&(!!navigator.connection?.saveData||/2g/.test(navigator.connection?.effectiveType||''))
const pipeline=online&&!metered
async function read(id){
 const t=now();
 const path='blocks/'+id+'.js'
 const file=Bay.load(path)
 // A speculative download may have raced a network change. Bay.load
 // releases its failed promise, so the visible request can try once more.
 await Promise.all([online?file.catch(()=>Bay.load(path,'high')):file,MeshoptDecoder.ready]);
 const body=compressed.get(id);if(!body)throw Error('缺少街景模型 '+id);
 let payload=await loadPayload(id,body,true)
 if(!payload){
  payload=readPayload(await decompress(Bay.bytes(body)))
  const b=Bay.plan?.blocks.find(o=>o.id===id.replace(/-d$/,''))
  if(b?.fit){
   shapePayload(payload,b)
   payload.mask=buildOcclusionMask(payload.pos,payload.index,b.yaw?Math.PI:0)
  }
 }
 compressed.delete(id)
 const asset=unwrapPayload(payload)
 if(payload.plates)for(const [key,bitmap] of payload.plates){
  if(signArt.has(key)||plateBitmaps.has(key))bitmap.close()
  else plateBitmaps.set(key,bitmap)
 }
 if(payload.plants)asset.plants=new Map(payload.plants)
 asset.ms=now()-t;catalog.set(id,asset);
 if(!metered&&!Bay.test&&Bay.state?.started&&id.endsWith('-d')&&asset.plants?.size)stageCrown(asset)
 return asset
}
function processQueue(){
 while(running<2&&queue.length){
  const task=queue.shift();running++;
  read(task.id).then(task.resolve).catch(e=>{failed.set(task.id,String(e));task.reject(e)}).finally(()=>{running--;processQueue()})
 }
}
function fetchBlock(id,priority=false){
 if(catalog.has(id))return Promise.resolve(catalog.get(id));
 if(pending.has(id)){
  if(priority){const at=queue.findIndex(t=>t.id===id);if(at>0)queue.unshift(...queue.splice(at,1))}
  return pending.get(id)
 }
 const p=new Promise((resolve,reject)=>{queue[priority?'unshift':'push']({id,resolve,reject});processQueue()});
 pending.set(id,p)
 if(pipeline&&queue.length>0&&(priority||queue.length<=3)){
  Bay.load('blocks/'+id+'.js',priority?'high':'auto').catch(()=>{})
 }
 return p
}
const defs=`
 attribute vec2 finish;
 attribute vec3 bayTint;
 attribute float occlusion;
 uniform float bayTime, bayWind, raising, bayHeight;
 uniform vec3 bayGust;
 varying vec3 bayWorld, bayRGB;
 varying float bayKind, bayAO;
 float curve(float a,float b,float v){return smoothstep(a,b,v);}
`;
const assembly=`
 vec3 transformed=position;
 bayKind=finish.x;bayAO=occlusion;bayRGB=bayTint;
 if(raising<.99995){
  // A1 uses 7–13 for the backing, three window pairs and three stone treads.
  // Dot assigns whole panels before the first frame. The depth pass shares this code.
  float part=finish.y;
  float stage=part>6.5?4.:part;
  float e=curve(.02,.27,raising),y=curve(.373,.585,raising);
  if(stage<.5){
    transformed.x= mix(-.46,position.x,e);
    transformed.z=mix(-.27,position.z,e);
    transformed.y*=curve(.153,.345,raising);
    transformed.y-=.62*(1.-curve(.018,.173,raising));
  }else if(stage<1.5){
    transformed.y=position.y*y-(1.-y)*.36;
  }else if(stage<2.5){
    float q=curve(.425,.612,raising);
    transformed.y=position.y*q-(1.-q)*.35;
  }else if(stage<3.5){
    float q=curve(.57,.636,raising);
    transformed.y+=bayHeight*.31*(1.-curve(.635,.756,raising));
    transformed.x+=bayHeight*.246*(1.-curve(.585,.687,raising));
    transformed.y-=bayHeight*100.*(1.-step(.566,raising));
    transformed.y+=.052*sin(3.14159*q);
  }else if(stage<4.5){
    float start=.72,end=.881,travel=.88;
    if(part>6.5){
      start=part<7.5?.719:part<10.5?.749+.035*(part-8.):.844+.023*(part-11.);
      end=start+(part<7.5?.077:.059);
      travel=part<10.5?.789:.535;
    }
    transformed.z+=travel*(1.-curve(start,end,raising));
    transformed.y-=bayHeight*100.*(1.-step(start-.003,raising));
  }else if(stage<5.5){
    float q=curve(.816,.968,raising);
    transformed.y+=.439*(1.-q)-bayHeight*100.*(1.-step(.815,raising));
  }else{
    transformed.y-=bayHeight*100.*(1.-step(.471,raising));
  }
 }
 mat4 bayFrame=modelMatrix;
 #ifdef USE_INSTANCING
  bayFrame=bayFrame*instanceMatrix;
 #endif
 vec3 loc=(bayFrame*vec4(transformed,1.)).xyz;
 if(abs(finish.x-7.)<.5){
   float freq=bayTime*1.28+loc.x*.23+loc.z*.143;
   float exposed=smoothstep(.56,4.3,position.y);
   float v=(sin(freq)+.368*sin(freq*2.23+loc.z))*bayWind;
   float impulse=bayGust.z*max(0.,1.-distance(loc.xz,bayGust.xy)/10.);
   transformed.x+=exposed*(.054*v+.093*impulse);
   transformed.z+=exposed*(.022*v+.027*impulse);
 }
 bayWorld=(bayFrame*vec4(transformed,1.)).xyz;
`;
const ink=`varying vec3 bayWorld,bayRGB;
 varying float bayKind,bayAO;
 uniform vec3 bayFocus,bayEye; uniform float bayWidth,baySlender;
 ${reveal}
 float grain(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
 float paper(vec2 x){vec2 p=floor(x),u=fract(x);u=u*u*(3.-2.*u);return mix(mix(grain(p),grain(p+vec2(1.,0.)),u.x),mix(grain(p+vec2(0.,1.)),grain(p+1.),u.x),u.y);}
`;
const tintBody=`
 vec3 pigment=mix(bayRGB/12.92,pow((bayRGB+.055)/1.055,vec3(2.4)),step(vec3(.04045),bayRGB));
 float ao=bayAO;
 vec2 uv=vec2(bayWorld.x+bayWorld.z,bayWorld.y);
 float fine=grain(floor((uv+bayWorld.zx*.472)*66.));
 float kind=floor(bayKind+.5);
 if(kind==1.){
   vec2 cell=uv*vec2(3.75,9.64);
   cell.x+=.5*mod(floor(cell.y),2.);
   vec2 inset=min(fract(cell),1.-fract(cell));
   vec2 aa=min(vec2(.45),fwidth(cell));
   vec2 edge=smoothstep(vec2(.012,.028)-aa*.35,vec2(.012,.028)+aa*.45,inset);
   float grout=(1.-min(edge.x,edge.y))*(1.-smoothstep(.16,.51,aa.y));
   pigment*=.865+.218*grain(floor(cell))+.085*fine;
   pigment=mix(pigment,vec3(.30,.195,.148),grout*.57);
 }else if(kind==4.){
   pigment*=.81+.36*paper(uv*vec2(2.,39.)+3.*paper(uv*2.3));
 }else if(kind==5.||kind==6.){
   pigment*=.869+.107*fine+.127*paper(uv*3.47+bayWorld.zx);
 }else if(kind==2.||kind==9.){
   float glow=smoothstep(.21,.815,paper(uv*vec2(.571,.211)+.11*bayWorld.xz));
   pigment=mix(pigment*.68,vec3(.272,.491,.509),.11+glow*.31);
   pigment+=.045*pow(abs(sin(dot(uv,vec2(.373,.615)))),8.);
   ao=mix(ao,1.,.316);
 }else if(kind==7.){
   pigment*=vec3(.957,1.032,.951)*(.84+.193*bayAO);
 }
 diffuseColor.rgb*=pigment*(.25+.81*ao);
`;
const tint=`
 vec3 delta=bayWorld-bayFocus;
 float along=dot(delta,bayEye);
 if(along>.72){
    vec3 lateral=delta-bayEye*along;
    // A thin lamp post only needs to clear the silhouette itself.
    float edge=avatarEdge(lateral)+baySlender*.243;
    float feather=mix(.56,.078,baySlender);
    if(edge<=0.||(edge<feather&&grain(floor(gl_FragCoord.xy))>smoothstep(0.,feather,edge)))discard;
 }
`+tintBody;
// Transmitted sun is strongest when the visible side of a thin leaf faces
// away from the sun. Opaque stems get no transmission. Use the same PCF and
// cloud term as Lambert, so a shaded inner branch cannot light itself.
const leafLight=`
 if(tissue>.0&&ycIncident>.001){
  float back=max(.0,-dot(normal,mat3(viewMatrix)*ycSunDir));
  float through=(.046+.29*back)*ycIncident*tissue*bayAO;
  outgoingLight+=through*diffuseColor.rgb*mix(vec3(1.08,1.,.76),vec3(1.17,.74,.49),max(ycSky.z,ycSky.w));
 }
`;
function finish(id,uniforms,depth=false,house=false){
 const m=depth?new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,side:T.DoubleSide}):new T.MeshLambertMaterial({side:T.DoubleSide});
 m.onBeforeCompile=s=>{
  const air=Bay.Currents?.glsl||''
  Object.assign(s.uniforms,common,uniforms,Bay.Currents?.uniforms||{});
  const motion=air?assembly.replace('transformed.x+=exposed*(.054*v+.093*impulse);','transformed.xz+=exposed*.052*(inverse(mat3(bayFrame))*bayAir(loc)).xz;').replace('transformed.z+=exposed*(.022*v+.027*impulse);',''):assembly
  s.vertexShader=defs+air+s.vertexShader.replace('#include <begin_vertex>',motion);
  if(depth)return;
  s.fragmentShader=ink+s.fragmentShader.replace('#include <color_fragment>',house?tintBody:tint).replace('#include <opaque_fragment>',`
   if(bayKind>7.5&&bayKind<8.5)outgoingLight+=.36*diffuseColor.rgb;
   #include <opaque_fragment>`);
  Bay.Climate?.model(s);
  const through=s.fragmentShader.includes('float ycIncident')&&s.fragmentShader.includes('float tissue=0.;')&&s.fragmentShader.includes('uniform vec3 ycSunDir')
  if(through)s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',leafLight+'#include <opaque_fragment>')
 };
 m.customProgramCacheKey=()=>depth?'bay-depth-2':house?'bay-lambert-4':'bay-lambert-3';m.shadowSide=T.DoubleSide;return m
}
// Near and far blocks carry the same lettering. The plane and texture
// are immutable. Keep separate materials for the foreground fade.
const signArt=new Map(),plateBitmaps=new Map()
function plateKey(d){return JSON.stringify([d.txt,d.w,d.h,!!d.vertical,d.bg,d.ink])}
function paintPlate(d,bitmap){
 const text=d.txt,ctx=bitmap.getContext('2d');
 const ratio=Math.min(1550/d.w,900/d.h,458);
 bitmap.width=Math.max(52,Math.round(d.w*ratio));bitmap.height=Math.max(54,Math.round(d.h*ratio));
 const w=bitmap.width,h=bitmap.height;ctx.fillStyle=d.bg;ctx.fillRect(0,0,w,h);ctx.fillStyle=d.ink;
 ctx.textAlign='center';ctx.textBaseline='middle';const font=s=>'700 '+s+'px "PingFang SC","Microsoft YaHei",sans-serif';
 if(d.vertical){let f=Math.min(w*.79,h/(text.length+.45));ctx.font=font(f);[...text].forEach((c,i)=>ctx.fillText(c,w*.5,h*.51+(i-(text.length-1)*.5)*f*1.053))}
 else{ctx.font=font(h*.694);ctx.font=font(h*.694*Math.min(1,.875*w/ctx.measureText(text).width));ctx.fillText(text,w*.5,h*.54)}
}
// Rasterise lettering on the existing model worker. A street can have
// several large plaques. Sending the finished bitmaps avoids rasterising
// a whole facade in the middle of Dot's animation or a camera flight.
function paintBlock(payload,buffers){
 const signs=payload.node.extras.signs
 if(!signs?.length||typeof OffscreenCanvas==='undefined')return
 for(const d of signs){
  const key=plateKey(d)
  if(printed.has(key))continue
  try{
   const canvas=new OffscreenCanvas(1,1)
   paintPlate(d,canvas)
   const bitmap=canvas.transferToImageBitmap()
   ;(payload.plates??=[]).push([key,bitmap])
   buffers.push(bitmap);printed.add(key)
  }catch{return}
 }
}
function plaque(d){
 const artKey=plateKey(d)
 const cached=signArt.get(artKey)
 if(cached){
  const sign=new T.Mesh(cached.geometry,cached.material.clone())
  sign.position.fromArray(d.p);sign.quaternion.fromArray(d.q);return sign
 }
 let bitmap=document.createElement('canvas')
 const ready=plateBitmaps.get(artKey)
 let drawn=false
 if(ready){
  plateBitmaps.delete(artKey)
  try{
   bitmap.width=ready.width;bitmap.height=ready.height
   bitmap.getContext('bitmaprenderer').transferFromImageBitmap(ready)
   drawn=true
  }catch{bitmap=document.createElement('canvas')}
  finally{ready.close()}
 }
 if(!drawn)paintPlate(d,bitmap)
 const texture=new T.CanvasTexture(bitmap);texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=4;
 const sign=new T.Mesh(new T.PlaneGeometry(d.w,d.h),new T.MeshBasicMaterial({map:texture,polygonOffset:true,polygonOffsetFactor:-2}));
 signArt.set(artKey,{geometry:sign.geometry,material:sign.material})
 sign.position.fromArray(d.p);sign.quaternion.fromArray(d.q);return sign
}
function make(asset,h,house=false){
 const isHouse=!!house||!!(asset.key&&Bay.plan?.blocks?.some(b=>b.id===asset.key.replace(/-d$/,'')));
 const group=new T.Group(),uniforms={baySlender:{value:asset.key==='lamp'?1:0},raising:{value:1},bayHeight:{value:h||asset.bounds[1][1]}};
 group.userData.bayHeight=uniforms.bayHeight.value;
 const body=new T.Mesh(asset.geometry,finish(asset.key,uniforms,false,isHouse));body.customDepthMaterial=finish(asset.key,uniforms,true,isHouse);
 body.castShadow=true;body.receiveShadow=true;Bay.Finish?.apply(body,asset);group.add(body);group.name=asset.key;
 const signs=new T.Group();for(const s of asset.signs)signs.add(plaque(s));group.add(signs);
 group.userData.rise=t=>{uniforms.raising.value=t;signs.visible=t>=.935;group.visible=t>.004};
 return group
}
const instances=[];
// Each distant tree is a separate bake of its own branching seed, with
// the same origin, tint, wind attributes and bounds as the street mesh.
const hasCanopy=/^(?:bamboo|camphor|cherry|ginkgo|green|locust|willow(?:[1-9]|1[01]))$/;
function install(kind,x,z,k=1,yaw=0,city=-1,building=null,y=0){
 const root=new T.Group();root.position.set(x,y,z);root.scale.setScalar(k);root.rotation.y=yaw;root.name=kind;
 root.updateMatrix();root.matrixAutoUpdate=false
 const entry={root,kind,city,building,x,z,k,active:'',need:'',page:null,rise:1,shown:false,alphaDrop:0,opacity:1,radius:building?Math.hypot(building.d,building.w)/2:3.8*k};
 if(!building&&hasCanopy.test(kind)){
  // Stagger the switch across the grove. Tall specimens hold detail a
  // little longer, and reversing a pinch does not flip the same page back.
  const shape=kind==='ginkgo'?1.12:kind==='bamboo'?.92:1;
  entry.canopy=kind+'-d';entry.distantCrown=false
  entry.spread=.68+.32*k*shape+.102*Math.sin(x*1.73+z*3.192)
 }
 instances.push(entry);return entry
}
function streetCanopy(asset,e){
 const packet=asset.plants?.get(e.root.id)
 if(packet?.positions&&!packet.trim)return preparedCrown(asset,packet)
 if(e.city===1&&e.kind==='camphor'&&e.x===31.92&&e.z===18.65)return trimCrown(asset,e,-1,0,.235,.79)
 if(e.city===2&&e.kind==='ginkgo'&&e.x===100.15&&e.z===-23.41)return trimCrown(asset,e,1,0,.315,.73,5.23,2.05,true)
 if(e.city===3&&e.kind==='camphor'&&e.x===216.04&&e.z===58.61)return trimCrown(asset,e,0,1,1.34,.405,5.23,1.42)
 if(e.city!==1&&e.city!==3||!e.k)return asset
 const willow=e.kind.startsWith('willow')
 const rise=e.city===3?(e.kind==='green'&&e.x===199?2.68:e.kind==='cherry'&&e.x===198.74?1.45:e.kind==='cherry'&&e.x===195.2?2.22:e.kind==='cherry'&&e.x===224.91?.98:0)
  :willow?({willow1:3.83,willow2:.96,willow3:3.22,willow4:4.19,willow5:3.94,willow6:4.04,willow7:3.98,willow8:3.72,willow9:3.56,willow10:3.98,willow11:3.72})[e.kind]
  :e.kind==='cherry'&&e.x===51.33?2.56:e.kind==='camphor'&&e.x===89.72?2.44:0
 if(!rise)return asset
 // Extend the central trunk above the buttress, below the branching fork.
 // Keep each drooping strand the same length down to its lowest tip.
 // The broadleaf trees keep their original flowers and mulch rings.
 const src=asset.geometry,g=new src.constructor(),p=src.attributes.position.clone()
 g.attributes={...src.attributes,position:p};g.setIndex(src.index)
 const normal=src.attributes.normal,f=src.attributes.finish
 const n=new p.constructor(new Int8Array(p.count*3),3,true)
 g.setAttribute('normal',n)
 // Lift the path-facing sprays through a smooth band, leaving the
 // strands over water low. Both levels and the shadow use this mesh.
 const band=willow&&({
  willow1:[.534,-.846,1.86,2.32],
  willow3:[0,-1,2.36,2.45],
  willow8:[.72,-.694,3.235,2.45],
  willow11:[-.5,-.866,2.66,2.45]
 })[e.kind]
 const start=willow?.48:.37,end=willow?1.39:1.68,k=e.k
 for(let i=0;i<p.count;i++){
  const y=p.getY(i)*k,t=willow&&f.getX(i)===7?1:Math.max(0,Math.min(1,(y-start)/(end-start)))
  let lift=rise,dx=0,dz=0
  if(band){
   const q=(band[0]*p.getX(i)+band[1]*p.getZ(i))*k
   const u=Math.max(0,Math.min(1,(q+band[2])/band[3])),slope=rise*t*6*u*(1-u)/band[3]
   lift*=u*u*(3-2*u);dx=slope*band[0];dz=slope*band[1]
  }
  p.setY(i,(y+t*lift)/k)
  let nx=normal.getX(i),ny=normal.getY(i),nz=normal.getZ(i)
  if(t>0&&t<1||dx||dz){
   if(t>0&&t<1)ny/=1+lift/(end-start)
   nx-=ny*dx;nz-=ny*dz
   const d=Math.hypot(nx,ny,nz)||1;nx/=d;ny/=d;nz/=d
  }
  n.setXYZ(i,nx,ny,nz)
 }
 g.computeBoundingBox();g.computeBoundingSphere()
 const bounds=[g.boundingBox.min.toArray(),g.boundingBox.max.toArray()]
 g.userData={...src.userData,boundary:bounds,crownLift:willow?0:rise/k}
 return {...asset,geometry:g,bounds}
}
// Form a rounded, one-sided crown at the wall. The trunk, verge and
// street-facing limbs keep their positions. Branches above the eaves
// fan out again, as do the tips beyond the corner of the Beijing gate.
function trimCrown(asset,e,wx,wz,start,pull,eaves=12,span=2,corner=false){
 const k=e.k,c=Math.cos(e.root.rotation.y),s=Math.sin(e.root.rotation.y)
 const ax=wx*c-wz*s,az=wx*s+wz*c
 const ready=asset.plants?.get(e.root.id)
 const cached=ready?.trim?preparedCrown(asset,ready):null,src=asset.geometry
 const g=cached?.geometry||new src.constructor(),p=cached?g.attributes.position:src.attributes.position.clone()
 const normal=src.attributes.normal,n=cached?g.attributes.normal:new p.constructor(new Int8Array(p.count*3),3,true)
 if(!cached){g.attributes={...src.attributes,position:p,normal:n};g.setIndex(src.index)}
 const clamp=t=>Math.max(0,Math.min(1,t)),fall=t=>1-t*t*(3-2*t)
 function bend(x,y,z,i){
  const h=y*k,d=(ax*x+az*z)*k-start
  const t=clamp((h-eaves)/span),v=corner?clamp(((-az*x+ax*z)*k+.8)/1.5):0
  if(h<=1.6||d<=0||t===1||v===1){
   if(i===undefined)return [x,y,z]
   n.setXYZ(i,normal.getX(i),normal.getY(i),normal.getZ(i));return
  }
  const a=fall(t),b=fall(v),f=pull*d*d/(d+.28),shift=f*a*b/k
  x-=ax*shift;y+=.08*shift;z-=az*shift
  if(i===undefined)return [x,y,z]
  p.setXYZ(i,x,y,z)
  // Inverse transpose of the local bend preserves the baked leaf normals.
  const du=pull*d*(d+.56)*a*b/((d+.28)*(d+.28))
  const dv=-f*a*6*v*(1-v)/1.5,dh=-f*b*6*t*(1-t)/span
  let nx=normal.getX(i),ny=normal.getY(i),nz=normal.getZ(i)
  const q=(.08*ny-ax*nx-az*nz)/(1-du+.08*dh)
  nx-=q*(ax*du-az*dv);ny-=q*dh;nz-=q*(az*du+ax*dv)
  const len=Math.hypot(nx,ny,nz)||1
  n.setXYZ(i,nx/len,ny/len,nz/len)
 }
 if(!cached){
  for(let i=0;i<p.count;i++)bend(p.getX(i),p.getY(i),p.getZ(i),i)
  g.computeBoundingBox();g.computeBoundingSphere()
 }
 const bounds=[g.boundingBox.min.toArray(),g.boundingBox.max.toArray()]
 const trimTip=([x,y,z,ref])=>[...bend(x,y,z),ref]
 g.userData={...src.userData,boundary:bounds,crownLift:0,trimTip}
 return {...asset,geometry:g,bounds}
}
// Keep pages detached until ordinary culling admits them. This lets a
// distant facade, its lettering and its lightmap be made between frames.
function pageFor(entry,name,asset){
 if(entry[name])return entry[name]
 const copy=make(streetCanopy(asset,entry),entry.building?.h,!!entry.building)
 if(asset.mask)copy.userData.mask=asset.mask
 const plant=asset.plants?.get(entry.root.id)
 if(plant){copy.userData.profile=plant.profile;asset.plants.delete(entry.root.id)}
 entry[name]=copy
 return copy
}
// Reserve the next large facade before the lens reaches its near LOD.
// Use the destination and a few points along the actual surveyed route.
// A redirect replaces the prediction. The street never waits for this job.
let forecast
function ahead(trip){
 forecast=trip
 if(metered||!trip.destination||trip.length<14)return
 const idle=window.requestIdleCallback?f=>requestIdleCallback(f,{timeout:125}):f=>setTimeout(f,12)
 idle(()=>{
  if(forecast!==trip||Bay.Motion?.trip!==trip||document.hidden||Bay.state.failed)return
  const targets=[]
  for(const e of Bay.View.buildings.values()){
   if(!e.building?.far||e[e.kind]||failed.has(e.kind))continue
   for(let i=1;i<=6;i++){
    const q=i===6?trip.destination:trip.track[Math.floor((trip.track.length-1)*i/6)]
    if(Math.hypot(q.x-e.x,q.z-e.z)<e.radius+23){targets.push([i,e.kind]);break}
   }
  }
  targets.sort((a,b)=>a[0]-b[0])
  for(const [,id] of targets.slice(0,4))fetchBlock(id).then(()=>{
   if(forecast===trip)idle(()=>{if(forecast===trip)primeBlock(id)})
  }).catch(()=>{})
 })
}
// Three caches static buffers by attribute identity. Transfer already loaded
// data in idle slices. A reserved street takes precedence over distant views.
const uploads=[],pictures=[],distant=[],staged=new WeakSet()
let staging,indexStage,indexLink,indexFirst,indexLimit,scheduled=false,lastStage=-1
function reserve(source,background,kind){
 if(!source)return
 const ref=source.data||source
 if(staged.has(ref))return
 if(kind!=='texture'&&(ref.usage!==T.StaticDrawUsage||!ref.array||ref.array.byteLength<(kind==='index'?42000:18500)))return
 staged.add(ref)
 const queue=!background?uploads:kind==='texture'?pictures:distant
 queue.push({source,kind,bytes:ref.array?.byteLength||0})
 if(!scheduled){scheduled=true;scheduleStage()}
}
function stageCrown(asset){
 const g=asset.geometry
 // A shaped willow has its own vertices but shares its tint and index.
 // The fitted page will reuse these wrappers around the worker's arrays.
 let original=false
 for(const packet of asset.plants.values()){
  if(!packet.positions){original=true;continue}
  packet.attributes={position:new T.BufferAttribute(packet.positions,3),
   normal:new T.BufferAttribute(packet.normals,3,true)}
  stageBuffers({...packet.attributes,finish:g.attributes.finish},true,g.index)
 }
 if(original)stageBuffers(g.attributes,true,g.index)
}
function stageBuffers(attributes,background=false,index=null){
 if(!Bay.View?.renderer||Bay.test||!attributes?.position||attributes.position.count<1550)return
 for(const a of Object.values(attributes))reserve(a,background,'vertex')
 if(T.REVISION==='160'&&T.InstancedBufferGeometry&&Bay.View.renderer.capabilities?.isWebGL2)reserve(index,background,'index')
}
function stageTexture(map,background=true){
 const image=map?.image
 if(!Bay.View?.renderer?.initTexture||Bay.test||metered||!image||!map.isTexture||map.isRenderTargetTexture)return
 // At most one existing plate or matte per idle slot. Large sheets use
 // their own loading path. Never request an image from this queue.
 if(image.width*image.height>1048576||!image.width||!image.height)return
 reserve(map,background,'texture')
}
// A parked queue is woken by the normal simulation clock. The paper
// can wait for input indefinitely without posting timers in the background.
function canStage(){
 return !Bay.state.waiting&&!Bay.state.paused&&!Bay.UI?.changingView&&
  (uploads.length||!Bay.Motion?.trip&&!Bay.Outing?.active)
}
function resumeStage(){
 if(!canStage())return
 Bay.state.resumeStage=null
 scheduleStage()
}
function scheduleStage(){
 if(window.requestIdleCallback)requestIdleCallback(runStage,{timeout:160})
 else requestAnimationFrame(()=>setTimeout(()=>runStage({timeRemaining:()=>4}),0))
}
function runStage(room){
 const {View:view,state}=Bay,r=view?.renderer
 if(!r||state.failed||r.getContext().isContextLost()){
  scheduled=false;uploads.length=pictures.length=distant.length=0;return
 }
 if(document.hidden){document.addEventListener('visibilitychange',scheduleStage,{once:true});return}
 if(!canStage()){state.resumeStage=resumeStage;return}
 const pending=uploads.length?uploads:pictures.length?pictures:distant
 if(!room.didTimeout&&room.timeRemaining()<3||navigator.scheduling?.isInputPending?.()){scheduleStage();return}
 if(state.frames!=null&&state.frames===lastStage){requestAnimationFrame(scheduleStage);return}
 lastStage=state.frames
 const job=pending[0]
 if(job.kind==='texture'){
  pending.shift()
  r.initTexture(job.source)
 }else{
  const indexed=job.kind==='index'
  if(indexed&&!indexStage){
   // In WebGL an index must first bind as ELEMENT_ARRAY_BUFFER. Three
   // r160 binds the real index before testing instanceCount in the
   // indexed renderer. Zero instances means zero drawElements calls.
   const g=new T.InstancedBufferGeometry()
   g.boundingSphere=new T.Sphere();g.instanceCount=0;g.setDrawRange(0,0)
   g.setAttribute('position',new T.BufferAttribute(new Float32Array(3),3))
   const mat=new T.MeshBasicMaterial({colorWrite:false,depthWrite:false,depthTest:false})
   indexStage=new T.Mesh(g,mat);indexStage.frustumCulled=false
   // The first index has its own tiny program. Let it link before
   // binding an element array, without delaying the visible renderer.
   if(state.opening&&state.progress<.7&&r.compile&&r.extensions.has('KHR_parallel_shader_compile')){
    r.compile(indexStage,view.camera)
    indexLink=r.properties.get(mat).currentProgram
    indexFirst=state.frames+3;indexLimit=indexFirst+4
    scheduleStage();return
   }
  }else if(!indexed&&!staging){
   const g=new T.BufferGeometry(),mat=new T.MeshBasicMaterial({visible:false})
   g.boundingSphere=new T.Sphere()
   staging=new T.Mesh(g,mat);staging.frustumCulled=false
  }
  if(indexed&&indexLink){
   if(state.opening&&state.frames<indexLimit&&(state.frames<indexFirst||indexLink.isReady&&!indexLink.isReady())){
    scheduleStage();return
   }
   indexLink=null
  }
  const mesh=indexed?indexStage:staging,g=mesh.geometry
  const auto=r.autoClear,reset=r.info.autoReset,dirty=r.shadowMap.needsUpdate
  try{
   if(indexed)g.setIndex(pending.shift().source)
   else{
    let bytes=0
    for(let i=0;i<12&&pending.length;i++){
     const {kind,bytes:size}=pending[0]
     if(kind!=='vertex'||i&&bytes+size>512000)break
     g.setAttribute(i?'stage'+i:'position',pending.shift().source);bytes+=size
    }
   }
   r.autoClear=r.info.autoReset=r.shadowMap.needsUpdate=false
   r.render(mesh,view.camera)
  }finally{
   if(indexed)g.setIndex(null)
   else g.attributes={}
   r.autoClear=auto;r.info.autoReset=reset;r.shadowMap.needsUpdate=dirty
  }
 }
 if(uploads.length||pictures.length||distant.length)scheduleStage()
 else scheduled=false
}
function primeBlock(id){
 const entry=Bay.View?.buildings.get(id.replace(/-d$/,'')),asset=catalog.get(id)
 if(!entry||!asset||entry[id])return
 const page=pageFor(entry,id,asset)
 const g=page.children[0].geometry,background=!entry.building?.far||id.endsWith('-d')
 stageBuffers(g.attributes,background,g.index)
 for(const sign of page.children[1].children)stageTexture(sign.material.map,background)
 return page
}
function updateModel(entry,name,priority){
 if(entry.need===name)return;
 entry.need=name;
 if(!name)return;
 fetchBlock(name,priority).then(asset=>{
  if(entry.need!==name)return;
  const copy=pageFor(entry,name,asset)
  // A large facade can enter the water reflection a few frames before
  // its first street draw. Stage the shared vertex buffers in idle time.
  // The mirror has a separate, shorter index. Do not upload the street
  // index until the street itself needs it.
  if(entry.building?.far&&name===entry.kind&&asset.vertices>200000&&Bay.state?.started&&!metered){
   stageBuffers(copy.children[0].geometry.attributes)
  }
  const sameCrown=!!entry.page&&!!entry.canopy
  const prevPage=entry.page
  if(prevPage){prevPage.userData.cover?.(0);entry.root.remove(prevPage)}
  entry.page=copy;entry.root.add(copy);entry.active=name;copy.userData.rise(entry.rise)
  // Only freeze the GLB page. Chimes, steam and Dot are live siblings.
  // Raising, leaf sway and the street cutaway use shader uniforms.
  copy.updateWorldMatrix(true,true);copy.matrixWorldAutoUpdate=false
  if(entry.building){
   if(!entry.shown&&Bay.player)entry.alphaDrop=targetHouseDrop(entry,Bay.player,Bay.View?.w||40)
   entry.opacity=1-entry.alphaDrop
   if(entry.alphaDrop>.001){
    if(!copy.userData.cover)copy.userData.cover=coverLayer(copy,1,false)
    copy.userData.cover(entry.alphaDrop)
   }
  }
  entry.shown=true;Bay.View?.relight(sameCrown)
 }).catch(()=>{
  if(entry.need!==name)return;
  entry.need='';
  if(name===entry.canopy&&!failed.has(entry.kind)){updateModel(entry,entry.kind,priority);return}
  if(!failed.has(entry.kind+'!')){failed.set(entry.kind+'!',true);Bay.toast('有一处模型没能打开，可从「作品」直接阅读。')}})
}
function cull(x,z,width,city){
 // Orthographic projection makes apparent size a function of the lens,
 // not distance to the player. On phones 'width' can include extra height.
 const v=Bay.View,span=v?.baseW?v.w:width;
 const scale=Math.min(103,Math.max(56,(v?.width||1440)/16));
 const street=(v?.baseW||44.68)*1.17;
 // A canopy beyond the frame can still shade visible paving in low sun.
 const sun=Bay.Climate?.sunOffset,inv=sun&&v?.sun?.intensity>0?1/Math.max(1,sun.y-1):0
 const dx=inv?sun.x*inv:0,dz=inv?sun.z*inv:0
 const offset=v?.camera?(v.camera.top+v.camera.bottom)*.5/v.eye.y:0
 const hw=(v?.w||width)*.5,hh=(v?.h||width)*.5/(v?.eye?.y||1)
 const du=dx*.809-dz*.588,dv=dx*.588+dz*.809
 // The animated lens crosses many off-screen boundaries between two
 // settled views. Stream the candidate trees in strips during the flight.
 const flying=!!(Bay.UI?.changingView&&v?.sun?.intensity>0&&!Bay.Outing?.active)
 // A tall phone can see a long way ahead. Its enclosing circle reaches
 // entire streets to the side, where a close tree would never appear
 // before the moving lens switched to the distant version. Water reflects
 // along the eye direction and keeps the same horizontal screen position.
 const sweepRight=Bay.UI?.changingView&&!Bay.Outing?.active&&!Bay.Motion?.trip&&
  !Bay.player?.speed&&v?.buffer&&v?.centre&&v?.right
 const travel=sweepRight?(v.centre.x-v.buffer.x)*sweepRight.x+(v.centre.z-v.buffer.z)*sweepRight.z:0
 const expanded=sweepRight&&v.expanded
 const scaleAfter=expanded?Math.min(103,Math.max(56,expanded.width/16)):0
 const shadeRight=sweepRight?dx*sweepRight.x+dz*sweepRight.z:0
 const cu=x*.809-z*.588,cv=x*.588+z*.809-offset,step=32
 const l=Math.floor((cu-hw)/step)*step,r=Math.ceil((cu+hw)/step)*step
 const a=Math.floor((cv-hh)/step)*step,b=Math.ceil((cv+hh)/step)*step
 for(const e of instances){
  const d=Math.hypot(e.x-x,e.z-z)-e.radius;
  const front=e.x*.0+(e.x-x)*.588+(e.z-z)*.809;
  const reach=Math.max(22,width*.92)+(e.building?Math.min(e.building.h*1.52,77):7);
  const shield=width<86&&e.building&&e.city!==city&&front>14&&e.building.h>12;
  let visible=!shield&&d<reach&&front<width*.72+e.radius+9;
  if((!visible||flying)&&e.canopy&&v?.eye){
   const u=(e.x-x)*.809-(e.z-z)*.588,depth=front+offset
   // Conservative height incl. raised street crowns, measured from the fitted GLBs.
   const h=e.kind==='bamboo'?5.7*e.k:e.kind==='ginkgo'?9.4*e.k:e.kind.startsWith('willow')?12:10.6*e.k
   const pad=5.4*e.k+4.8
   if(flying)visible=u+cu-Math.max(du,0)*h<r+pad&&u+cu-Math.min(du,0)*h>l-pad&&
     depth+cv-Math.max(dv,1.49)*h<b+pad&&depth+cv-Math.min(dv,0)*h>a-pad
   else visible=Math.abs(u-du*h*.5)<hw+pad+Math.abs(du)*h*.5&&
     depth<hh+pad+Math.max(dv,1.49)*h&&depth>-hh-pad+Math.min(dv,0)*h
  }
  if(visible&&!e.root.visible&&e.canopy&&e.page&&v?.sun?.intensity>0)v.relight?.()
  e.root.visible=visible;
  let name='';
  if(visible&&e.rise>0||e.building&&d<width+14){
   name=e.kind;
   if(e.building?.far&&(width>118||d>(e.active===name?27:23)))name+='-d'
   if(e.canopy&&!failed.has(e.canopy)){
    const limit=Math.min(125,Math.max(1.17*street,scale*e.spread))
    // Retain hysteresis for the intended detail, independent of an
    // off-screen substitute. A rotation or interruption may expose it.
    e.distantCrown=span>street&&span>limit*(e.distantCrown?.852:1)
    if(e.distantCrown)name=e.canopy
    else if(sweepRight&&e.need!==name&&!catalog.has(name)&&!pending.has(name)){
     // Bound the entire near-detail part of the flight, including camera
     // drift, wind, and the swept shadow of the tallest possible branch.
     const u=(e.x-v.buffer.x)*sweepRight.x+(e.z-v.buffer.z)*sweepRight.z
     const sunReach=shadeRight*Math.max(12,10.6*e.k)
     const pad=5.4*e.k+4.8
     const treeMax=u-Math.min(sunReach,0)+pad,treeMin=u-Math.max(sunReach,0)-pad
     const shift=travel*Bay.smooth(1.27,1/v.minZoom,limit/v.baseW)
     let lo=-.5*limit+Math.min(shift,0),hi=.5*limit+Math.max(shift,0)
     if(expanded){
      const end=Math.min(125,Math.max(1.17*(expanded.baseW*1.17),scaleAfter*e.spread))
      const drift=travel*Bay.smooth(1.27,1/expanded.minZoom,end/expanded.baseW)
      lo=Math.min(lo,-.5*end+Math.min(drift,0))
      hi=Math.max(hi,.5*end+Math.max(drift,0))
     }
     if(treeMax<lo||treeMin>hi)name=e.canopy
    }
   }
  }
  if(name&&!failed.has(name))updateModel(e,name,d<11)
 }
}
function raise(e,v){
 if(!e||e.rise===v)return;e.rise=v;e.page?.userData.rise(v)
}
// Share position/finish/index without bayTint so terrain.js water mirror skips
// the invisible depth-prepass mesh and never duplicates building triangles.
function depthGeometry(src){
 const g=new T.BufferGeometry()
 if(src.attributes?.position)g.setAttribute('position',src.attributes.position)
 if(src.attributes?.finish)g.setAttribute('finish',src.attributes.finish)
 if(src.index)g.setIndex(src.index)
 g.boundingBox=src.boundingBox;g.boundingSphere=src.boundingSphere
 return g
}
let signMaskMat=null
// A foreground building or tree reads as a single, clean translucent plane.
// A depth prepass keeps only the frontmost surface, preventing interior faces,
// rear wings and double-sided surfaces from stacking over the character.
function coverLayer(page,spill=.68,tree=false,preview){
 const [body,signs]=page.children,solid=body.material
 const mask=new T.MeshBasicMaterial({transparent:true,side:T.DoubleSide,colorWrite:false,depthWrite:true})
 // Keep wind sway (incl. courtyard trees/planters in buildings) and raising
 // bit-exact between depth prepass and translucent color pass.
 if(body.customDepthMaterial?.onBeforeCompile){
  mask.onBeforeCompile=body.customDepthMaterial.onBeforeCompile
  mask.customProgramCacheKey=()=>body.customDepthMaterial.customProgramCacheKey()+'-foliage-shape-1'
 }
 mask.forceSinglePass=true
 const pre=new T.Mesh(depthGeometry(body.geometry),mask)
 pre.raycast=()=>{};pre.name='前景深度';pre.visible=false
 pre.castShadow=false;pre.receiveShadow=false
 pre.renderOrder=3
 const soft=solid.clone()
 soft.transparent=true;soft.forceSinglePass=true;soft.depthWrite=false
 if(tree){
  soft.onBeforeCompile=function(s,r){
   solid.onBeforeCompile.call(this,s,r)
   s.fragmentShader=s.fragmentShader.replace(
    /if\(along>\.72\)\{[^}]+\}/,
    'if(along>.2){float margin=avatarEdge(delta-bayEye*along);diffuseColor.a*=mix(1.,.032+.968*smoothstep(-.075,2.31,margin),1.-smoothstep(.455,.915,opacity));}'
   )
  }
  soft.customProgramCacheKey=()=>solid.customProgramCacheKey()+'-tree-front-1'
 }else{
  soft.onBeforeCompile=function(s,r){
   solid.onBeforeCompile.call(this,s,r)
   s.fragmentShader=s.fragmentShader.replace(/if\(along>\.72\)\{[^}]+\}/,'')
  }
  soft.customProgramCacheKey=()=>solid.customProgramCacheKey()+'-house-front-1'
 }
 if(preview){
  preview(pre);preview(new T.Mesh(body.geometry,soft))
  if(!tree&&signs.children.length){
   if(!signMaskMat){
    signMaskMat=new T.MeshBasicMaterial({transparent:true,colorWrite:false,depthWrite:true,polygonOffset:true,polygonOffsetFactor:-2})
    signMaskMat.forceSinglePass=true
   }
   const s0=signs.children[0],sm=s0.material.clone()
   sm.transparent=true;sm.depthWrite=false
   preview(new T.Mesh(s0.geometry,signMaskMat));preview(new T.Mesh(s0.geometry,sm))
  }
  return
 }
 page.add(pre);pre.updateMatrix();pre.updateWorldMatrix(true,false);pre.matrixWorldAutoUpdate=false
 const plates=signs.children.map(sign=>{
  const old=sign.material,m=old.clone()
  m.transparent=true;m.depthWrite=false
  return {sign,old,m}
 })
 let signPreGroup=null
 if(!tree&&plates.length){
  if(!signMaskMat){
   signMaskMat=new T.MeshBasicMaterial({transparent:true,colorWrite:false,depthWrite:true,polygonOffset:true,polygonOffsetFactor:-2})
   signMaskMat.forceSinglePass=true
  }
  signPreGroup=new T.Group();signPreGroup.name='招牌前景深度';signPreGroup.visible=false
  for(const {sign} of plates){
   const sp=new T.Mesh(sign.geometry,signMaskMat)
   sp.position.copy(sign.position);sp.quaternion.copy(sign.quaternion);sp.scale.copy(sign.scale)
   sp.raycast=()=>{};sp.castShadow=false;sp.receiveShadow=false;sp.renderOrder=3
   signPreGroup.add(sp)
  }
  page.add(signPreGroup);signPreGroup.updateMatrix();signPreGroup.updateWorldMatrix(true,true);signPreGroup.matrixWorldAutoUpdate=false
 }
 let last=0
 return fade=>{
  if(!last&&!fade)return
  last=fade
  const active=fade>.001
  const opacity=Math.max(0,1-spill*fade)
  const draw=active&&opacity>.005
  pre.visible=draw
  body.visible=!active||draw
  body.renderOrder=draw?4:0
  soft.opacity=opacity
  body.material=active?soft:solid
  if(signPreGroup)signPreGroup.visible=draw&&signs.visible
  for(const {sign,old,m} of plates){
   sign.visible=!active||draw
   sign.material=active?m:old
   sign.renderOrder=draw?5:0
   m.opacity=tree?(1-fade):opacity
  }
 }
}
// Reusable whole-object translucent fade (with depth prepass) for building
// attachments (stalls, chimes, bus boards, radio lab receiver, hutong shop).
function attachFade(root){
 const items=[],clones=new Map()
 let last=1
 function cloneMat(orig){
  if(clones.has(orig))return clones.get(orig)
  const soft=orig.clone()
  soft.transparent=true;soft.depthWrite=false;soft.forceSinglePass=true
  if(orig.onBeforeCompile){
   const hook=orig.onBeforeCompile,key=orig.customProgramCacheKey?.()||''
   if(key.startsWith('ways-')){
    soft.onBeforeCompile=function(s,r){
     hook.call(this,s,r)
     s.fragmentShader=s.fragmentShader.replace(/if\(alongWay>\.54\)\{[^}]+\}/,'')
    }
    soft.customProgramCacheKey=()=>key+'-attach-front-1'
   }else{
    soft.onBeforeCompile=hook
    if(orig.customProgramCacheKey)soft.customProgramCacheKey=orig.customProgramCacheKey
   }
  }
  clones.set(orig,soft)
  return soft
 }
 function build(){
  if(items.length||!root)return
  const found=[]
  root.traverse(o=>{
   if(!o.isMesh||!o.geometry||!o.material||Array.isArray(o.material))return
   if(o.userData?.isFadePre||o.material.transparent)return
   found.push(o)
  })
  for(const o of found){
   const orig=o.material,soft=cloneMat(orig)
   const mask=new T.MeshBasicMaterial({
    transparent:true,side:orig.side,colorWrite:false,depthWrite:true,
    polygonOffset:!!orig.polygonOffset,polygonOffsetFactor:orig.polygonOffsetFactor||0,
    polygonOffsetUnits:orig.polygonOffsetUnits||0
   })
   mask.forceSinglePass=true
   const pre=o.isInstancedMesh
    ?new T.InstancedMesh(o.geometry,mask,o.instanceMatrix.count)
    :new T.Mesh(o.geometry,mask)
   if(o.isInstancedMesh){pre.instanceMatrix=o.instanceMatrix;pre.count=o.count}
   pre.position.copy(o.position);pre.quaternion.copy(o.quaternion);pre.scale.copy(o.scale)
   pre.matrixAutoUpdate=o.matrixAutoUpdate
   if(!o.matrixAutoUpdate)pre.matrix.copy(o.matrix)
   pre.raycast=()=>{};pre.castShadow=false;pre.receiveShadow=false;pre.visible=false
   pre.renderOrder=3;pre.userData={isFadePre:true}
   o.parent?.add(pre)
   pre.updateMatrix();pre.updateWorldMatrix(true,false)
   items.push({mesh:o,orig,soft,pre,origOrder:o.renderOrder||0})
  }
 }
 return opacity=>{
  const alpha=Math.max(0,Math.min(1,opacity))
  if(last>=.999&&alpha>=.999)return
  if(!items.length)build()
  last=alpha
  const active=alpha<.999,draw=active&&alpha>.005
  if(active){
   for(const [orig,soft] of clones){
    if(orig.color&&soft.color)soft.color.copy(orig.color)
    if(orig.emissive&&soft.emissive)soft.emissive.copy(orig.emissive)
    if(orig.emissiveIntensity!==undefined)soft.emissiveIntensity=orig.emissiveIntensity
    if(orig.roughness!==undefined)soft.roughness=orig.roughness
    if(orig.metalness!==undefined)soft.metalness=orig.metalness
    if(orig.shininess!==undefined)soft.shininess=orig.shininess
    soft.opacity=alpha
   }
  }
  for(const it of items){
   const {mesh,orig,soft,pre,origOrder}=it
   if(mesh.isInstancedMesh)pre.count=mesh.count
   if(!mesh.matrixAutoUpdate){pre.matrix.copy(mesh.matrix);pre.matrixWorld.copy(mesh.matrixWorld)}
   else{pre.position.copy(mesh.position);pre.quaternion.copy(mesh.quaternion);pre.scale.copy(mesh.scale)}
   pre.visible=draw&&mesh.visible
   mesh.material=active?soft:orig
   mesh.renderOrder=draw?(orig.polygonOffset?5:4):origOrder
  }
 }
}
function ensureBuildingMask(entry){
 const page=entry.page
 if(!page)return null
 if(page.userData.mask)return page.userData.mask
 const g=page.children[0]?.geometry,p=g?.attributes?.position,ix=g?.index
 if(!p?.array||!ix?.array)return null
 const mask=buildOcclusionMask(p.array,ix.array,entry.building?.yaw?Math.PI:0)
 page.userData.mask=mask
 return mask
}
function targetHouseDrop(e,player,width){
 if(!e.page||!e.root.visible||!e.building)return 0
 let houseDrop=0
 if(e.rise>.999&&!Bay.state.opening){
  const viewScale=Bay.smooth(96,68,width)
  if(viewScale>0){
   const mask=ensureBuildingMask(e)
   const occ=sampleOcclusion(mask,e.x,e.z,player)
   houseDrop=HOUSE_SPILL*occ*viewScale
  }
 }
 let lakeDrop=0
 if((e.kind==='H4'||e.kind==='H3')&&Bay.Outing?.active==='lake'){
  lakeDrop=Bay.smooth(123,94,width)
 }
 return Math.max(houseDrop,lakeDrop)
}
function buildingOcclusion(mask,bx,bz,player,width){
 if(!mask||!player||Bay.state.opening)return 0
 const viewScale=Bay.smooth(96,68,width||40)
 return viewScale>0?HOUSE_SPILL*sampleOcclusion(mask,bx,bz,player)*viewScale:0
}
// Fade a foreground tree as one crown instead of punching a round opening
// through the leaves. Sample its projected profile once, in the fixed camera
// basis. The same cached profile works as the player moves or the lens zooms.
function crownProfile(e,eye){
 const page=e.page,attr=page.children[0].geometry.getAttribute('position')
 const ax=eye.x,az=eye.z,l=Math.hypot(ax,az),sx=az/l,sz=-ax/l
 const bands=[],yaw=e.root.rotation.y,c=Math.cos(yaw)*e.k,s=Math.sin(yaw)*e.k
 for(let i=0;i<attr.count;i++){
  const x=c*attr.getX(i)+s*attr.getZ(i),z=c*attr.getZ(i)-s*attr.getX(i)
  const u=sx*x+sz*z,d=sx*z-sz*x,v=attr.getY(i)*e.k*l-eye.y*d
  const k=Math.floor(v/.52)
  const bin=bands[k]||(bands[k]={left:Infinity,right:-Infinity,front:-Infinity,v:k*.52+.26})
  bin.left=Math.min(bin.left,u);bin.right=Math.max(bin.right,u);bin.front=Math.max(bin.front,d)
 }
 return Object.values(bands)
}
function softenTrees(player,eye,width){
 const focus=common.bayFocus.value,l=Math.hypot(eye.x,eye.z)
 const sx=eye.z/l,sz=-eye.x/l,w=common.bayWidth.value
 const level=Bay.smooth(110,65,width)
 for(const e of Bay.View.plantings||[]){
  if(!e.canopy||!e.page||!e.root.visible)continue
  const tag=e.page.userData,dx=focus.x-e.x,dz=focus.z-e.z
  const u=sx*dx+sz*dz,d=sx*dz-sz*dx
  let shade=0
  if(level>0&&e.rise>.999&&!Bay.state.opening&&d<e.radius&&d>-(e.k*18+6)&&Math.abs(u)<e.radius+3.4){
   const v=focus.y*l-eye.y*d
   const profile=tag.profile||(tag.profile=crownProfile(e,eye))
   let margin=Infinity
   for(const b of profile){
    if(b.front<d+.03)continue
    const side=Math.max(b.left-u,u-b.right,0),up=Math.max(0,Math.abs(v-b.v)-1.17)
    const edge=Math.sqrt(side*side+up*up)-w
    margin=Math.min(margin,Math.max(edge,(d+.74-b.front)*1.5))
   }
   shade=level*Bay.smooth(1.17,-.23,margin)
  }
  if(shade>.001&&!tag.waft)tag.waft=coverLayer(e.page,.565,true)
  if(tag.waft)tag.waft(shade>.001?shade:0)
 }
}
// Compile from the very same hooks as the live cutaway. Keep the meshes
// detached so the first use still decides when a sign or tree can fade.
function previewFront(page,tree,visit){coverLayer(page,tree?.565:1,tree,visit)}
let lastFadeTime=-1,lastFadeX=NaN,lastFadeZ=NaN
function foreground(player,eye,t){
 if(!Bay.View?.buildings)return
 const width=Bay.View.w||40
 softenTrees(player,eye,width)
 const dt=lastFadeTime<0||t==null?0:Math.max(0,Math.min(.1,t-lastFadeTime))
 const jumped=Number.isFinite(lastFadeX)&&Math.hypot(player.x-lastFadeX,player.z-lastFadeZ)>3.5
 const snap=dt===0||jumped||!!Bay.settings?.reduced||!!Bay.state?.opening
 if(t!=null)lastFadeTime=t
 lastFadeX=player.x;lastFadeZ=player.z
 for(const e of Bay.View.buildings.values()){
  if(!e.page||!e.root.visible||!e.building){
   if(e.alphaDrop){e.alphaDrop=0;e.opacity=1;e.page?.userData.cover?.(0)}
   continue
  }
  const target=targetHouseDrop(e,player,width)
  let cur=e.alphaDrop||0
  if(snap)cur=target
  else{
   const rate=target>cur?11.5:8.5
   const step=(target-cur)*(1-Math.exp(-dt*rate))
   if(target<cur&&target<.002){
    const floor=Math.min(cur,dt*1.15)
    cur=Math.max(0,cur+Math.min(step,-floor))
   }else cur+=step
   if(cur<.004&&target<.004)cur=0
   else if(Math.abs(target-cur)<.001)cur=target
  }
  e.alphaDrop=cur;e.opacity=1-cur
  if(cur>.001&&!e.page.userData.cover)e.page.userData.cover=coverLayer(e.page,1,false)
  e.page.userData.cover?.(cur>.001?cur:0)
 }
}

// Collect only identical rigid meshes after the pose and world matrices have
// settled. Originals stay in the graph for picking, collision, LOD and albums.
const fixturePattern=/^(?:ways\.(lamp|guide|pointer|post|power\d)|parked-[a-z]+)$/
function isFixture(o){return !!o.isMesh&&fixturePattern.test(o.geometry?.name)}
let drawnScene
function installDrawGroups(view){
 const scene=view.scene
 if(!scene||scene===drawnScene)return
 drawnScene=scene
 const layer=new T.Group(),active=[],byGeometry=new Map()
 layer.name='街景 · 同形实例';layer.visible=false;scene.add(layer)
 const clip=new T.Frustum(),pv=new T.Matrix4()
 let cam
 function collect(o,tree=false){
  if(!o.isMesh||!o.visible||!o.layers.test(cam.layers)||!o.material.visible||o.material.transparent||o.renderOrder!==0)return
  if(!tree&&(o.material!==Bay.Cast.cloth||o.isInstancedMesh||o.isSkinnedMesh||o.castShadow||o.geometry.attributes.position.usage===T.DynamicDrawUsage))return
  if(o.frustumCulled&&!clip.intersectsObject(o))return
  const m=o.matrixWorld,a=m.elements
  // Instanced normals support orthogonal axes with non-uniform scale.
  // A joint with shear falls through to its original inverse transpose.
  if(!tree&&(Math.abs(a[0]*a[4]+a[1]*a[5]+a[2]*a[6])>1e-6||
     Math.abs(a[0]*a[8]+a[1]*a[9]+a[2]*a[10])>1e-6||
     Math.abs(a[4]*a[8]+a[5]*a[9]+a[6]*a[10])>1e-6))return
  const mirrored=!tree&&m.determinant()<0
  const id=o.geometry.id*8+(tree?4:0)+(o.receiveShadow?2:0)+(mirrored?1:0)
  let bin=byGeometry.get(id)
  if(!bin){
   bin={items:[],masks:[],mirrored,tree,mesh:null}
   byGeometry.set(id,bin)
  }
  if(!bin.items.length)active.push(bin)
  bin.items.push(o)
 }
 // Only the identical fitted parts repeat. Keep direction labels, light
 // sources, animated details and off-camera shadow casters independent.
 const fixtures=[]
 for(const group of Bay.Street?.towns||[])group.traverse(o=>{
  if(isFixture(o))fixtures.push(o)
 })
 const rigid=o=>collect(o,false)
 function submit(bin){
  const {items,masks,mirrored,tree}=bin,n=items.length
  if(n<2)return
  const first=items[0]
  let mesh=bin.mesh
  if(!mesh||mesh.instanceMatrix.count<n){
   if(mesh){layer.remove(mesh);mesh.dispose()}
   mesh=bin.mesh=new T.InstancedMesh(first.geometry,first.material,Math.max(8,T.MathUtils.ceilPowerOfTwo(n)))
   if(tree)bin.slots=[]
   mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
   mesh.receiveShadow=first.receiveShadow;mesh.frustumCulled=false
   if(tree){
    mesh.castShadow=first.castShadow
    mesh.customDepthMaterial=first.customDepthMaterial
   }
   mesh.name=tree?first.geometry.name?'同形 · 街具':'同形 · 林木':'同形 · 街坊'
   // Three adjusts front-face winding for a mirrored object, not for
   // individual instances. Keep every instance positively oriented.
   mesh.scale.x=mirrored?-1:1
   mesh.updateMatrix();mesh.matrixWorld.copy(mesh.matrix)
   mesh.matrixAutoUpdate=false;mesh.matrixWorldAutoUpdate=false
   layer.add(mesh)
  }
  mesh.visible=true;mesh.count=n
  // Tree pages and surveyed fixtures have fixed world transforms. LOD
  // swaps replace the mesh. Wind and growth stay in the vertex shader.
  const values=mesh.instanceMatrix.array,slots=bin.slots
  let dirty=false
  for(let i=0;i<n;i++){
   const o=items[i],dst=i*16
   if(!slots||slots[i]!==o){
    o.matrixWorld.toArray(values,dst)
    if(mirrored)for(let k=dst;k<dst+16;k+=4)values[k]=-values[k]
    if(slots)slots[i]=o
    dirty=true
   }
   masks[i]=o.layers.mask;o.layers.mask=0
  }
  if(dirty)mesh.instanceMatrix.needsUpdate=true
 }
 // The bevels of a long embankment, the side of the Longjing ridge and
 // leafy roofs can be well off screen while their enclosing sphere still
 // crosses a corner. Cache the exact two support intervals of static
 // geometry in the fixed lens axes, amortizing scans across frames.
 const strips=[],trimmed=[],saved=[],support=new WeakMap(),mv=new T.Matrix4()
 const inspect=o=>{
  if(!o.isMesh||o.isInstancedMesh||o.isSkinnedMesh||!o.frustumCulled)return
  const g=o.geometry,p=g?.attributes?.position
  if(!p||p.isInterleavedBufferAttribute||p.itemSize!==3||p.normalized||p.usage!==T.StaticDrawUsage)return
  if((g.index?.count??p.count)>8100)strips.push(o)
 }
 for(const group of view.town.children){
  if(group===Bay.Longjing?.root||group===Bay.Hutong?.root||group.name==='杭州 · 西湖春水'||group.name==='杭州 · 湖岸花境')group.traverse(inspect)
  else if(/^(石驳 · |岸草 |竹篱)/.test(group.name))inspect(group)
 }
 let credit=0
 function beyondLens(o){
  const p=o.geometry.attributes.position
  const a=mv.multiplyMatrices(cam.matrixWorldInverse,o.matrixWorld).elements
  let q=support.get(o)
  if(!q||q.attr!==p||q.version!==p.version||
   Math.abs(a[0]-q.xx)+Math.abs(a[4]-q.xy)+Math.abs(a[8]-q.xz)+
   Math.abs(a[1]-q.yx)+Math.abs(a[5]-q.yy)+Math.abs(a[9]-q.yz)>1e-8){
   if(!credit)return false
   q={attr:p,version:p.version,start:0,xx:a[0],xy:a[4],xz:a[8],yx:a[1],yy:a[5],yz:a[9],l:Infinity,r:-Infinity,b:Infinity,t:-Infinity}
   support.set(o,q)
  }
  if(q.start<p.count){
   if(!credit)return false
   const end=Math.min(p.count,q.start+credit),v=p.array
   credit-=end-q.start
   let {l,r,b,t,xx,xy,xz,yx,yy,yz}=q
   for(let i=3*q.start;i<3*end;i+=3){
    const x=v[i],y=v[i+1],z=v[i+2],u=x*xx+y*xy+z*xz,w=x*yx+y*yy+z*yz
    l=Math.min(l,u);r=Math.max(r,u);b=Math.min(b,w);t=Math.max(t,w)
   }
   q.start=end;q.l=l;q.r=r;q.b=b;q.t=t
   if(end<p.count)return false
  }
  // Gust and shader sway are <0.35 m. Allow a full metre for edge detail.
  return q.r+a[12]<cam.left-1||q.l+a[12]>cam.right+1||
   q.t+a[13]<cam.bottom-1||q.b+a[13]>cam.top+1
 }
 function trim(o,shadow){
  if(!o.visible||!o.layers.test(cam.layers)||o.material.transparent||!clip.intersectsObject(o))return
  for(let p=o.parent;p;p=p.parent)if(!p.visible)return
  if(!beyondLens(o)||shadow&&o.castShadow&&shadow.intersectsObject(o))return
  trimmed.push(o);saved.push(o.layers.mask);o.layers.mask=0
 }
 function trimScenery(shadow){
  if(!cam.isOrthographicCamera||cam.zoom!==1||cam.view?.enabled)return
  credit=20000
  for(const mesh of strips)trim(mesh,shadow)
  for(const e of view.buildings.values())if(e.root.visible&&e.page?.visible&&e.rise===1)trim(e.page.children[0],shadow)
 }

 function restore(){
  for(let i=0;i<trimmed.length;i++)trimmed[i].layers.mask=saved[i]
  trimmed.length=0;saved.length=0
  for(const bin of active){
   const {items,masks,mesh}=bin
   if(items.length>1)for(let i=0;i<items.length;i++)items[i].layers.mask=masks[i]
   if(mesh)mesh.visible=false
   items.length=0
  }
  layer.visible=false;active.length=0
 }
 const before=scene.onBeforeRender,after=scene.onAfterRender
 scene.onBeforeRender=function(renderer,s,camera,...tail){
  before.call(this,renderer,s,camera,...tail)
  if(active.length||trimmed.length)restore()
  // The last few construction frames already use the street camera,
  // after every temporary scale and visibility override has ended.
  if(camera!==view.camera||!view.town.visible||Bay.state.opening&&Bay.state.progress<.994)return
  Bay.Understory?.fitBeds?.(camera)
  cam=camera;clip.setFromProjectionMatrix(pv.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse))
  const people=Bay.Life
  if(people){
   // At distance the crowd owns all rigid parts. Loose cloth and
   // animated props keep their original draws and never enter a bin.
   if(!people.crowdActive)for(const c of people.locals)c.root.traverseVisible(rigid)
   for(const b of people.birds)b.root.traverseVisible(rigid)
  }
  // Visible trees share the instanced depth pass as well as the colour
  // pass. Off-screen trees remain independent casters in the sun frustum.
  let shadow=null
  if(renderer.shadowMap.enabled&&(renderer.shadowMap.autoUpdate||renderer.shadowMap.needsUpdate)&&view.sun.castShadow){
   view.sun.shadow.updateMatrices(view.sun)
   shadow=view.sun.shadow.getFrustum()
  }
  trimScenery(shadow)
  for(const o of fixtures){
   if(!o.parent?.visible||!o.parent.parent?.visible)continue
   collect(o,true)
  }
  for(const e of view.plantings){
   if(!e.root.visible||!e.page?.visible||e.rise!==1)continue
   const body=e.page.children[0]
   collect(body,true)
  }
  layer.visible=active.length>0
  for(const bin of active)submit(bin)
 }
 scene.onAfterRender=function(renderer,s,camera,...tail){
  if(camera===view.camera&&(active.length||trimmed.length))restore()
  after.call(this,renderer,s,camera,...tail)
 }
}

function wind(t,player,eye){
 if(Bay.View?.scene!==drawnScene)installDrawGroups(Bay.View)
 common.bayTime.value=t;common.bayWind.value=Bay.settings.reduced?0:1;
 common.bayEye.value.copy(eye);common.bayFocus.value.set(player.x,1.74+(player.altitude||0)-.37*(player.sit||0),player.z)
 common.bayWidth.value=.895+.23*(player.ride||0)+.94*(player.cycle||0)+.115*(player.jump?1:0)
 foreground(player,eye,t)
}
Bay.Models={receive,installDrawGroups,isFixture,previewFront,buildOcclusionMask,maskFromObject,sampleOcclusion,buildingOcclusion,attachFade,metered,pipeline,ahead,primeBlock,stageBuffers,stageTexture,fetchBlock,install,instances,cull,wind,common,reveal,unpack,failed,loaded:catalog,make,raise,queue};
})();
