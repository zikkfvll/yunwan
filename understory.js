/* Regional botanical understory and layered flowerbeds across the four cities.
 * Instanced procedural geometry with veined leaves, sculpted inflorescences,
 * ground contact shadows, and breeze response. Local-only, zero network calls. */
(()=>{
'use strict'
const T=window.THREE
if(!T||!window.Bay)return
const {PI,sin,cos,abs,min,max,sqrt,hypot,floor,atan2,pow,exp}=Math
const TAU=2*PI
const clamp=(v,a=0,b=1)=>max(a,min(b,v))
const lerp=(a,b,t)=>a+(b-a)*t
const smooth=(a,b,t)=>{t=clamp((t-a)/(b-a));return t*t*(3-2*t)}
const tmpC=new T.Color(),tmpC2=new T.Color(),tmpM=new T.Matrix4(),tmpP=new T.Vector3()
const tmpQ=new T.Quaternion(),tmpS=new T.Vector3(),tmpE=new T.Euler()

function makeRng(seed=20261229){
 let s=seed>>>0
 return ()=>{s=(Math.imul(1664525,s)+1013904223)>>>0;return s/4294967296}
}
function lerpHex(h1,h2,t){
 tmpC.set(h1).lerp(tmpC2.set(h2),clamp(t))
 return '#'+tmpC.getHexString()
}

// ---------- Botanical Geometry Builder ----------
// Stores position, normal, linear vertex color, and aMeta = (flex, part, vein).
// part: 0 = leaf/stem (tinted by aLeafTint), 1 = bloom/plume (tinted by aBloomTint).
class BotMesh{
 constructor(){this.p=[];this.n=[];this.c=[];this.m=[];this.i=[]}
 vertex(x,y,z,nx,ny,nz,r,g,b,flex,part,vein){
  const idx=this.p.length/3,nl=hypot(nx,ny,nz)||1
  this.p.push(x,y,z);this.n.push(nx/nl,ny/nl,nz/nl);this.c.push(r,g,b)
  this.m.push(clamp(flex),clamp(part),clamp(vein))
  return idx
 }
 tri(a,b,c){this.i.push(a,b,c)}
 // Multi-segment curved leaf/blade with V-folded midrib, lateral vein contrast,
 // organic arch/droop, and base-to-tip pigment gradient.
 blade(o){
  const {
   ox=0,oy=0,oz=0,yaw=0,pitch=.65,roll=0,len=.55,wid=.16,
   arch=.35,droop=.22,fold=.22,segs=4,cols=2,shape='ovate',
   cBase='#2c573c',cMid='#528648',cTip='#87b058',cVein='#9fc66c',
   veinAmt=.36,flex0=.05,flex1=1,part=0,pleats=0,serrate=0
  }=o
  const cb=new T.Color(cBase),cm=new T.Color(cMid),ct=new T.Color(cTip),cv=new T.Color(cVein)
  const cy=cos(yaw),sy=sin(yaw),cr=cos(roll),sr=sin(roll)
  const stride=cols*2+1,baseIdx=this.p.length/3
  for(let s=0;s<=segs;s++){
   const t=s/segs,dist=len*t
   const spZ=dist*cos(pitch-arch*t*.52)
   const spY=dist*sin(pitch-arch*t*.58)-droop*len*t*t*.42
   let w=1
   if(shape==='linear'){
    w=pow(1-t,.68)*(.75+.25*sin(PI*min(1,t*1.6)))
   }else if(shape==='sword'){
    w=t<.12?lerp(.68,1,t/.12):pow(1-(t-.12)/.88,.56)
   }else if(shape==='lance'){
    w=sin(PI*pow(t,.72))*(1-.14*t)
   }else if(shape==='heart'){
    // Broad rounded heart-ovate hosta blade with fuller belly and gentle apex
    w=pow(sin(PI*pow(t,.52)),.78)*(1+.32*exp(-pow((t-.32)*3.2,2)))
   }else if(shape==='petal'){
    w=sin(PI*pow(t,.62))*(.62+.52*sin(PI*t))
   }else if(shape==='plume'){
    // Graceful tapered feather-spikelet silhouette
    w=sin(PI*pow(t,.6))*(1-.35*t)
   }else{ // ovate
    w=sin(PI*pow(t,.64))*(1+.16*sin(PI*t*1.12))
   }
   if(serrate>0&&t>.15&&t<.92)w*=1+serrate*sin(t*PI*7)
   const hw=max(.002,wid*.5*w)
   const tAng=pitch-arch*t*1.05-droop*t*.75
   const baseNy=cos(tAng),baseNz=-sin(tAng)
   if(t<.5)tmpC.copy(cb).lerp(cm,t*2)
   else tmpC.copy(cm).lerp(ct,(t-.5)*2)
   const ao=.72+.28*smooth(0,.35,t)
   for(let j=-cols;j<=cols;j++){
    const u=j/cols,au=abs(u),lx=u*hw
    let ly=fold*hw*(au-.35)*(1-.45*t)
    if(pleats>0)ly+=.012*cos(au*PI*pleats)*w
    const rx=lx*cr-ly*sr,ry=lx*sr+ly*cr
    const px=ox+rx*cy+spZ*sy,py=oy+spY+ry,pz=oz-rx*sy+spZ*cy
    const nTilt=u===0?0:(u>0?-.38*fold-pleats*.03:.38*fold+pleats*.03)
    const lnx=nTilt*cr,lny=baseNy*cr-nTilt*sr+.22,lnz=baseNz
    const wnx=lnx*cy+lnz*sy,wny=lny,wnz=-lnx*sy+lnz*cy
    const midrib=exp(-au*8.5)*(1-.52*t)
    const latVein=pleats>0?(.5+.5*cos(au*PI*pleats))*(1-au*.45):(.5+.5*sin((t*7.5-au*3.2)*PI))*.45*(1-au*.62)
    const vFactor=clamp(midrib*.85+latVein*.4)
    tmpC2.copy(tmpC).lerp(cv,vFactor*veinAmt)
    this.vertex(px,py,pz,wnx,wny,wnz,tmpC2.r*ao,tmpC2.g*ao,tmpC2.b*ao,lerp(flex0,flex1,pow(t,1.45)),part,vFactor)
   }
   if(s<segs){
    const r0=baseIdx+s*stride,r1=r0+stride
    for(let k=0;k<stride-1;k++){
     this.tri(r0+k,r1+k,r0+k+1);this.tri(r0+k+1,r1+k,r1+k+1)
    }
   }
  }
 }
 stem(x0,y0,z0,x1,y1,z1,r0,r1,c0,c1,flex0=0,flex1=.5,sides=5){
  const col0=new T.Color(c0),col1=new T.Color(c1)
  const dx=x1-x0,dy=y1-y0,dz=z1-z0,len=hypot(dx,dy,dz)||1
  const ux=dx/len,uy=dy/len,uz=dz/len
  const ax=abs(uy)>.9?1:0,ay=abs(uy)>.9?0:1
  let bx=-uz*ay,by=uz*ax,bz=ux*ay-uy*ax
  const bl=hypot(bx,by,bz)||1;bx/=bl;by/=bl;bz/=bl
  const cx=uy*bz-uz*by,cy=uz*bx-ux*bz,cz=ux*by-uy*bx
  const base=this.p.length/3
  for(let ring=0;ring<2;ring++){
   const rad=ring?r1:r0,col=ring?col1:col0,fl=ring?flex1:flex0
   const ox=ring?x1:x0,oy=ring?y1:y0,oz=ring?z1:z0
   for(let k=0;k<sides;k++){
    const a=k*TAU/sides,ca=cos(a),sa=sin(a)
    const nx=bx*ca+cx*sa,ny=by*ca+cy*sa,nz=bz*ca+cz*sa
    this.vertex(ox+nx*rad,oy+ny*rad,oz+nz*rad,nx,ny+.15,nz,col.r,col.g,col.b,fl,0,0)
   }
  }
  for(let k=0;k<sides;k++){
   const n=(k+1)%sides
   this.tri(base+k,base+sides+k,base+n);this.tri(base+n,base+sides+k,base+sides+n)
  }
 }
 floret(cx,cy,cz,nx,ny,nz,rad,nPetals,cCenter,cPetal,cTip,flex,part=1,cup=.25,rot=0){
  const cc=new T.Color(cCenter),cp=new T.Color(cPetal),ct=new T.Color(cTip)
  const nl=hypot(nx,ny,nz)||1,ux=nx/nl,uy=ny/nl,uz=nz/nl
  const ax=abs(uy)>.92?1:0,ay=abs(uy)>.92?0:1
  let bx=-uz*ay,by=uz*ax,bz=ux*ay-uy*ax
  const bl=hypot(bx,by,bz)||1;bx/=bl;by/=bl;bz/=bl
  const px=uy*bz-uz*by,py=uz*bx-ux*bz,pz=ux*by-uy*bx
  const centerIdx=this.vertex(cx,cy,cz,ux,uy+.35,uz,cc.r,cc.g,cc.b,flex,part,.9)
  for(let k=0;k<nPetals;k++){
   const a=rot+k*TAU/nPetals,halfW=PI/nPetals*.76
   const ca=cos(a),sa=sin(a),cL=cos(a-halfW),sL=sin(a-halfW),cR=cos(a+halfW),sR=sin(a+halfW)
   const rMid=rad*.58,hMid=rad*cup*.55,hTip=rad*cup
   const fnx=ux+(bx*ca+px*sa)*.25,fny=uy+(by*ca+py*sa)*.25+.28,fnz=uz+(bz*ca+pz*sa)*.25
   const iL=this.vertex(cx+(bx*cL+px*sL)*rMid+ux*hMid,cy+(by*cL+py*sL)*rMid+uy*hMid,cz+(bz*cL+pz*sL)*rMid+uz*hMid,fnx,fny,fnz,cp.r,cp.g,cp.b,flex,part,.2)
   const iR=this.vertex(cx+(bx*cR+px*sR)*rMid+ux*hMid,cy+(by*cR+py*sR)*rMid+uy*hMid,cz+(bz*cR+pz*sR)*rMid+uz*hMid,fnx,fny,fnz,cp.r,cp.g,cp.b,flex,part,.2)
   const iT=this.vertex(cx+(bx*ca+px*sa)*rad+ux*hTip,cy+(by*ca+py*sa)*rad+uy*hTip,cz+(bz*ca+pz*sa)*rad+uz*hTip,fnx,fny+.15,fnz,ct.r,ct.g,ct.b,flex,part,.4)
   this.tri(centerIdx,iL,iT);this.tri(centerIdx,iT,iR)
  }
 }
 // Crisp, low-poly-efficient pinnate fern frond: arched rachis + paired sculpted pinnae
 frond(ox,oy,oz,yaw,pitch,len,wid,pairs,arch,cBase,cMid,cTip,cVein){
  const cy=cos(yaw),sy=sin(yaw)
  let prevX=ox,prevY=oy,prevZ=oz
  for(let s=1;s<=3;s++){
   const t=s/3,d=len*t,a=pitch-arch*t*.52
   const spZ=d*cos(a),spY=d*sin(a)-.10*len*t*t
   const nx=ox+spZ*sy,ny=oy+spY,nz=oz+spZ*cy
   this.stem(prevX,prevY,prevZ,nx,ny,nz,.014*(1-.5*t),.014*(1-.68*t),cBase,cMid,pow((s-1)/3,1.4)*.8,pow(t,1.4)*.9,3)
   prevX=nx;prevY=ny;prevZ=nz
  }
  const cb=new T.Color(cBase),cm=new T.Color(cMid),ct=new T.Color(cTip),cv=new T.Color(cVein)
  for(let k=0;k<pairs;k++){
   const t=.14+.82*(k/(pairs-1)),d=len*t,a=pitch-arch*t*.52
   const spZ=d*cos(a),spY=d*sin(a)-.10*len*t*t
   const px=ox+spZ*sy,py=oy+spY,pz=oz+spZ*cy
   const env=sin(PI*pow(t,.66))*(1-.16*t)
   const pLen=wid*.52*env,pWid=max(.032,len/pairs*.64*(.74+.26*env))
   const f0=pow(t,1.4)*.8,f1=min(1,f0+.18)
   tmpC.copy(cb).lerp(cm,min(1,t*1.4)).lerp(ct,max(0,(t-.45)*1.6))
   tmpC2.copy(tmpC).lerp(cv,.38)
   for(const side of [-1,1]){
    // 4-vertex folded diamond leaflet (2 tris per pinna = crisp botanical silhouette & lean tri budget!)
    const ly=yaw+side*(1.14-.26*t),cl=cos(ly),sl=sin(ly)
    const lp=.26-arch*t*.28,dx=sl*cos(lp),dy=sin(lp),dz=cl*cos(lp)
    const tx=cl,tz=-sl,hw=pWid*.5
    const i0=this.vertex(px,py,pz,0,1,0,tmpC2.r*.88,tmpC2.g*.88,tmpC2.b*.88,f0,0,.6)
    const iL=this.vertex(px+dx*pLen*.46-tx*hw,py+dy*pLen*.46+.012,pz+dz*pLen*.46-tz*hw,-tx*.25,1,-tz*.25,tmpC.r,tmpC.g,tmpC.b,lerp(f0,f1,.45),0,.25)
    const iR=this.vertex(px+dx*pLen*.46+tx*hw,py+dy*pLen*.46+.012,pz+dz*pLen*.46+tz*hw,tx*.25,1,tz*.25,tmpC.r*1.04,tmpC.g*1.04,tmpC.b*1.04,lerp(f0,f1,.45),0,.25)
    const iT=this.vertex(px+dx*pLen,py+dy*pLen-.018,pz+dz*pLen,dx*.2,.95,dz*.2,tmpC2.r*1.06,tmpC2.g*1.06,tmpC2.b*1.06,f1,0,.45)
    this.tri(i0,iL,iT);this.tri(i0,iT,iR)
   }
  }
  // Terminal apex leaflet
  const dE=len*.96,aE=pitch-arch*.5
  const ax=ox+dE*cos(aE)*sy,ay=oy+dE*sin(aE)-.095*len,az=oz+dE*cos(aE)*cy
  const ap=pitch-arch*.68,adx=sy*cos(ap),ady=sin(ap),adz=cy*cos(ap),pL=wid*.26,hw=len/pairs*.26
  const c0=new T.Color(cTip),c1=new T.Color(cVein)
  const j0=this.vertex(ax,ay,az,0,1,0,c0.r,c0.g,c0.b,.9,0,.5)
  const jL=this.vertex(ax+adx*pL*.45-cy*hw,ay+ady*pL*.45,az+adz*pL*.45+sy*hw,0,1,0,c0.r,c0.g,c0.b,.95,0,.3)
  const jR=this.vertex(ax+adx*pL*.45+cy*hw,ay+ady*pL*.45,az+adz*pL*.45-sy*hw,0,1,0,c0.r,c0.g,c0.b,.95,0,.3)
  const jT=this.vertex(ax+adx*pL,ay+ady*pL-.015,az+adz*pL,0,1,0,c1.r,c1.g,c1.b,1,0,.5)
  this.tri(j0,jL,jT);this.tri(j0,jT,jR)
 }
 build(){
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(this.p,3))
  g.setAttribute('normal',new T.Float32BufferAttribute(this.n,3))
  g.setAttribute('color',new T.Float32BufferAttribute(this.c,3))
  g.setAttribute('aMeta',new T.Float32BufferAttribute(this.m,3))
  g.setIndex(this.i);g.computeBoundingBox();g.computeBoundingSphere()
  return g
 }
}

// ---------- 10 Bespoke Botanical Species Geometries ----------
function* buildSpeciesGeometries(){
 const R=makeRng(771423),geos={}

 // 1. FERN (地被凤尾蕨): lifted two-whorl arching pinnate fronds (crisp & lean ~480 tris!)
 {
  const b=new BotMesh()
  for(let i=0;i<8;i++){
   const a=i*TAU/8+R()*.18
   b.frond(cos(a)*.04,.02,sin(a)*.04,a,.92+R()*.14,.56+R()*.08,.28+R()*.04,7,.78,'#234730','#467d42','#8bb452','#acd06a')
  }
  for(let i=0;i<5;i++){
   const a=i*TAU/5+.34+R()*.18
   b.frond(cos(a)*.02,.04,sin(a)*.02,a,1.22+R()*.12,.40+R()*.07,.21+R()*.03,6,.56,'#2f5d38','#629a49','#a8ca62','#c9e280')
  }
  geos.fern=b.build()
 }

 yield
 // 2. HOSTA (玉簪阔叶地被): fuller rounded pleated heart leaves + delicate pale raceme
 {
  const b=new BotMesh()
  for(let i=0;i<7;i++){
   const a=i*TAU/7+R()*.16
   b.blade({
    ox:cos(a)*.05,oy:.03,oz:sin(a)*.05,yaw:a,pitch:.68+R()*.1,len:.48+R()*.06,wid:.31+R()*.04,
    arch:.68,droop:.34,fold:.2,segs:4,cols:2,shape:'heart',pleats:3,
    cBase:'#264f39',cMid:'#52884c',cTip:'#98be68',cVein:'#cfe390',veinAmt:.5,flex0:.06,flex1:.52
   })
  }
  for(let i=0;i<5;i++){
   const a=i*TAU/5+.34+R()*.16
   b.blade({
    ox:cos(a)*.03,oy:.06,oz:sin(a)*.03,yaw:a,pitch:1.02+R()*.12,len:.36+R()*.06,wid:.24+R()*.03,
    arch:.56,droop:.24,fold:.24,segs:4,cols:2,shape:'heart',pleats:3,
    cBase:'#305f41',cMid:'#699e56',cTip:'#b4d178',cVein:'#dff0a6',veinAmt:.54,flex0:.08,flex1:.58
   })
  }
  for(let k=0;k<2;k++){
   const a=k*2.9+.7,dx=sin(a)*.15,dz=cos(a)*.15
   b.stem(0,.04,0,dx*.5,.44,dz*.5,.016,.012,'#366541','#6d9b54',.05,.52,4)
   b.stem(dx*.5,.44,dz*.5,dx,.70,dz,.012,.008,'#6d9b54','#8cb46a',.52,.9,4)
   for(let j=0;j<4;j++){
    const f=.3+j*.2,bx=dx*(.5+f*.5),by=.44+f*.26,bz=dz*(.5+f*.5)
    b.floret(bx+sin(a+j)*.035,by,bz+cos(a+j)*.035,sin(a)*.5,.35,cos(a)*.5,.054-.004*j,5,'#e8e2be','#f4f1ea','#ffffff',.62+j*.08,1,.45,j)
   }
  }
  geos.hosta=b.build()
 }

 yield
 // 3. SEDGE (溪畔菖蒲 / 莎草): lush arching fountain of V-folded ribbon blades
 {
  const b=new BotMesh()
  for(let i=0;i<22;i++){
   const ring=i<12?0:1,a=i*2.39996+R()*.16
   const pitch=ring?1.22+R()*.16:.84+R()*.2
   const len=ring?.64+R()*.12:.52+R()*.12
   b.blade({
    ox:cos(a)*(.035+.035*(1-ring)),oy:.01,oz:sin(a)*(.035+.035*(1-ring)),
    yaw:a,pitch,len,wid:.066+R()*.015,arch:.68+R()*.2,droop:.24,fold:.45,segs:3,cols:1,shape:'linear',
    cBase:'#244e35',cMid:'#528848',cTip:'#a6c86a',cVein:'#c4de82',veinAmt:.34,flex0:.02,flex1:1
   })
  }
  geos.sedge=b.build()
 }

 yield
 // 4. HYDRANGEA (低丛绣球): broad veined ovate leaf skirt + 6 plump sculpted dome umbels
 {
  const b=new BotMesh()
  for(let k=0;k<5;k++){
   const a=k*TAU/5+.2
   b.stem(0,0,0,sin(a)*.14,.42,cos(a)*.14,.024,.014,'#534433','#47653e',0,.24,4)
  }
  for(let i=0;i<14;i++){
   const hi=i>=8,a=i*2.39996+R()*.16
   const r0=hi?.10:.15,y0=hi?.30:.12
   b.blade({
    ox:sin(a)*r0,oy:y0,oz:cos(a)*r0,yaw:a,pitch:hi?.70:.48+R()*.12,
    len:hi?.40+R()*.06:.46+R()*.07,wid:hi?.24:.27,arch:.44,droop:.18,fold:.25,segs:3,cols:2,shape:'ovate',serrate:.06,
    cBase:'#244b35',cMid:'#4a7e44',cTip:'#7ca857',cVein:'#9ec371',veinAmt:.42,flex0:.14,flex1:.56
   })
  }
  const heads=[
   [0,.86,0,.22],[.22,.74,.13,.18],[-.21,.72,.15,.18],
   [.13,.68,-.22,.17],[-.19,.64,-.18,.16],[.02,.67,.24,.16]
  ]
  for(const [hx,hy,hz,hr] of heads){
   b.stem(hx*.4,.18,hz*.4,hx,hy-.05,hz,.018,.012,'#44633c','#597d49',.1,.5,4)
   for(let j=0;j<13;j++){
    const frac=(j+.4)/13,phi=Math.acos(1-frac*.82),theta=j*2.39996+hx*5
    const nx=sin(phi)*cos(theta),ny=cos(phi),nz=sin(phi)*sin(theta)
    const inner=j<4
    b.floret(hx+nx*hr,hy+ny*hr*.85,hz+nz*hr,nx,ny+.25,nz,hr*(inner?.46:.5),4,
     inner?'#dbe4c8':'#e9ecdc',inner?'#eef1ec':'#f8f8f5','#ffffff',clamp(.45+hy*.38),1,.22,theta)
   }
  }
  geos.hydrangea=b.build()
 }

 yield
 // 5. OSMANTHUS (桂花灌木): tight connected branched evergreen crown + clustered golden 4-petal cymes
 {
  const b=new BotMesh()
  // 5 woody branching stems reaching into the crown so EVERY leaf visibly attaches to foliage
  for(let k=0;k<5;k++){
   const a=k*TAU/5+.3,r1=.14,r2=.28
   const mx=sin(a)*r1,mz=cos(a)*r1,tx=sin(a+.22)*r2,tz=cos(a+.22)*r2
   b.stem(0,0,0,mx,.50,mz,.032,.018,'#5b4635','#4f3d2e',0,.2,5)
   b.stem(mx,.50,mz,tx,.90,tz,.018,.011,'#4f3d2e','#3f5e39',.2,.46,4)
  }
  // 38 layered elliptical leaves tightly anchored to the rounded crown
  for(let i=0;i<38;i++){
   const f=(i+.4)/38,phi=Math.acos(1-f*1.08),theta=i*2.39996
   const rad=.20+.17*sin(phi),y=.36+.68*cos(phi*.88)
   const lx=sin(phi)*cos(theta)*rad,lz=sin(phi)*sin(theta)*rad
   const yaw=atan2(lx,lz)+(R()-.5)*.4
   b.blade({
    ox:lx,oy:y,oz:lz,yaw,pitch:.30+cos(phi)*.54+R()*.14,
    len:.30+R()*.06,wid:.14+R()*.025,arch:.30,droop:.12,fold:.32,segs:2,cols:1,shape:'lance',
    cBase:'#1f4431',cMid:'#3e6d3b',cTip:'#6c944a',cVein:'#8eb360',veinAmt:.38,
    flex0:clamp(y*.28),flex1:clamp(y*.62)
   })
  }
  // 22 delicate scattered clusters of tiny golden 4-petal osmanthus starlets
  for(let j=0;j<22;j++){
   const f=(j+.4)/22,phi=Math.acos(1-f*.84),theta=j*2.39996+1.1
   const rad=.38+.11*sin(phi),y=.56+.58*cos(phi*.9)
   const nx=sin(phi)*cos(theta),ny=cos(phi),nz=sin(phi)*sin(theta)
   const bx=nx*rad,bz=nz*rad
   for(let m=0;m<2;m++){
    const ox=(m-.5)*.05*nz,oz=-(m-.5)*.05*nx,oy=m*.032
    b.floret(bx+ox,y+oy,bz+oz,nx,ny+.45,nz,.064+R()*.014,4,'#fff4c4','#fff8df','#ffffff',clamp(.35+y*.48),1,.28,theta+m)
   }
  }
  geos.osmanthus=b.build()
 }

 yield
 // 6. MISCANTHUS (浅色芒草 / 银芒): compact arching fountain + graceful tapered nodding plumes (~620 tris!)
 {
  const b=new BotMesh()
  for(let i=0;i<22;i++){
   const inner=i>=12,a=i*2.39996+R()*.16
   const pitch=inner?1.28+R()*.14:.94+R()*.18
   const len=inner?.86+R()*.14:.70+R()*.12
   b.blade({
    ox:cos(a)*.04,oy:.01,oz:sin(a)*.04,yaw:a,pitch,len,wid:.058+R()*.012,
    arch:.88+R()*.22,droop:.34,fold:.42,segs:3,cols:1,shape:'linear',
    cBase:'#60663d',cMid:'#9b9856',cTip:'#d6c888',cVein:'#e7dca2',veinAmt:.38,flex0:.02,flex1:1
   })
  }
  // 7 tall nodding culms crowned with graceful tapered feathery panicle plumes
  for(let k=0;k<7;k++){
   const a=k*TAU/7+.4+R()*.22,h=1.16+(k%3)*.15+R()*.07,lean=.18+R()*.10
   const mx=sin(a)*lean*.45,mz=cos(a)*lean*.45,tx=sin(a)*lean,tz=cos(a)*lean
   b.stem(0,.02,0,mx,h*.55,mz,.014,.01,'#6a6c40','#a99e60',.04,.48,4)
   b.stem(mx,h*.55,mz,tx,h,tz,.01,.006,'#a99e60','#cfc18a',.48,.92,3)
   // Tapered silky plume: 4 tiers of narrow ascending-nodding feathery spikelets
   for(let j=0;j<4;j++){
    const f=j/3,py=h-.16+f*.24,px=lerp(mx,tx,.74+f*.34),pz=lerp(mz,tz,.74+f*.34)
    const pLen=.17-.045*f,pWid=.092-.032*f
    for(const side of [-1,0,1]){
     b.blade({
      ox:px,oy:py,oz:pz,yaw:a+side*.58+j*.32,pitch:.72-.42*f,len:pLen,wid:pWid,
      arch:.48,droop:.24,fold:.2,segs:2,cols:1,shape:'plume',
      cBase:'#dcd3ba',cMid:'#f2ede0',cTip:'#ffffff',cVein:'#ffffff',veinAmt:.2,
      flex0:.78+f*.12,flex1:1,part:1
     })
    }
   }
  }
  geos.miscanthus=b.build()
 }

 yield
 // 7. MUM (北京秋菊花境): lush full sage leaf cushion + 8 double-tiered radiant autumn chrysanthemums
 {
  const b=new BotMesh()
  for(let i=0;i<18;i++){
   const hi=i>=10,a=i*2.39996+R()*.18
   b.blade({
    ox:sin(a)*(hi?.08:.12),oy:hi?.20:.05,oz:cos(a)*(hi?.08:.12),yaw:a,pitch:hi?.70:.44+R()*.15,
    len:hi?.34:.39,wid:hi?.17:.20,arch:.44,droop:.18,fold:.26,segs:3,cols:1,shape:'ovate',serrate:.14,
    cBase:'#2d462a',cMid:'#4f6c3a',cTip:'#7c904d',cVein:'#98aa63',veinAmt:.36,flex0:.08,flex1:.48
   })
  }
  const blooms=[
   [0,.72,0,.155],[.21,.60,.13,.135],[-.20,.58,.15,.135],[.14,.56,-.20,.13],
   [-.18,.52,-.18,.125],[.25,.46,-.06,.115],[-.04,.50,.25,.12],[.02,.63,-.10,.125]
  ]
  for(const [bx,by,bz,br] of blooms){
   b.stem(bx*.35,.08,bz*.35,bx,by-.03,bz,.015,.01,'#3e5430','#59703c',.08,.55,4)
   const tiltX=bx*1.1,tiltZ=bz*1.1
   b.floret(bx,by,bz,tiltX,1,tiltZ,br,10,'#e8d49c','#f4f1ea','#ffffff',clamp(.4+by*.48),1,.16,bx*9)
   b.floret(bx,by+.025,bz,tiltX,1,tiltZ,br*.62,7,'#f3be42','#f6e29c','#fcf6dc',clamp(.42+by*.48),1,.42,bx*9+.32)
  }
  geos.mum=b.build()
 }

 yield
 // 8. BARBERRY (秋叶南天竹 / 红叶小檗): lush 3-tier autumn canes + russet/crimson/copper sprays + berries
 {
  const b=new BotMesh()
  for(let k=0;k<6;k++){
   const a=k*TAU/6+.25,h=.66+(k%3)*.17,r=.20+R()*.11
   b.stem(0,0,0,sin(a)*r*.58,h*.52,cos(a)*r*.58,.02,.013,'#4d3126','#683728',0,.26,4)
   b.stem(sin(a)*r*.58,h*.52,cos(a)*r*.58,sin(a)*r,h,cos(a)*r,.013,.008,'#683728','#853f29',.26,.6,4)
   for(let tier=0;tier<3;tier++){
    const tf=tier===0?.30:tier===1?.64:1.0
    const ty=h*tf,tr=r*tf,cx=sin(a)*tr,cz=cos(a)*tr
    const nLeaf=tier===0?4:5
    for(let j=0;j<nLeaf;j++){
     const la=a+(j-(nLeaf-1)*.5)*.62+tier*.22
     b.blade({
      ox:cx,oy:ty,oz:cz,yaw:la,pitch:.16+tier*.14+R()*.1,len:.25+R()*.05,wid:.095+R()*.02,
      arch:.28,droop:.14,fold:.26,segs:2,cols:1,shape:'lance',
      cBase:'#5d221e',cMid:'#ad4329',cTip:'#de863a',cVein:'#efa24c',veinAmt:.34,
      flex0:.15+tier*.22,flex1:.42+tier*.28,part:0
     })
    }
   }
   if(k<4){
    b.floret(sin(a)*r*.94,h+.04,cos(a)*r*.94,sin(a)*.4,1,cos(a)*.4,.058,5,'#f4d4b0','#f7e8d8','#ffffff',.68,1,.45,k)
   }
  }
  geos.barberry=b.build()
 }

 yield
 // 9. IRIS (水岸溪荪 / 鸢尾): upright sword fans + fuller sculpted 3-fall/3-standard blooms
 {
  const b=new BotMesh()
  for(let f=0;f<3;f++){
   const fa=f*TAU/3+.25,fx=sin(fa)*.06,fz=cos(fa)*.06
   for(let j=-2;j<=2;j++){
    b.blade({
     ox:fx,oy:.01,oz:fz,yaw:fa+j*.22,pitch:1.34-abs(j)*.15+R()*.06,len:.74-abs(j)*.09+R()*.06,wid:.09,
     arch:.34+abs(j)*.08,droop:.12,fold:.38,segs:3,cols:1,shape:'sword',
     cBase:'#275242',cMid:'#4d8258',cTip:'#83ae68',cVein:'#9ec47c',veinAmt:.28,flex0:.02,flex1:.86
    })
   }
  }
  for(let k=0;k<4;k++){
   const a=k*TAU/4+.55,r=.11+R()*.07,h=.82+(k%2)*.14+R()*.06
   const tx=sin(a)*r,tz=cos(a)*r
   b.stem(tx*.3,.05,tz*.3,tx,h,tz,.015,.011,'#2d5b44','#598c58',.05,.72,4)
   for(let p=0;p<3;p++){
    const pa=a+p*TAU/3
    b.blade({
     ox:tx,oy:h,oz:tz,yaw:pa,pitch:.20,len:.18,wid:.115,arch:.85,droop:.42,fold:.2,segs:3,cols:1,shape:'petal',
     cBase:'#ffe27a',cMid:'#f2f0f8',cTip:'#ffffff',cVein:'#fff2a6',veinAmt:.42,flex0:.72,flex1:.95,part:1
    })
    b.blade({
     ox:tx,oy:h+.01,oz:tz,yaw:pa+PI/3,pitch:1.18,len:.145,wid:.085,arch:.48,droop:.12,fold:.28,segs:2,cols:1,shape:'petal',
     cBase:'#e8e6f4',cMid:'#f7f6fc',cTip:'#ffffff',cVein:'#ffffff',veinAmt:.2,flex0:.74,flex1:.96,part:1
    })
   }
  }
  geos.iris=b.build()
 }

 yield
 // 10. GARDENIA (栀子 / 春樱杜鹃矮丛): glossy dark jade cupped leaves + layered star blossoms
 {
  const b=new BotMesh()
  for(let k=0;k<4;k++){
   const a=k*TAU/4+.2
   b.stem(0,0,0,sin(a)*.13,.35,cos(a)*.13,.022,.014,'#4d3e30','#3a5937',0,.2,4)
  }
  for(let i=0;i<18;i++){
   const hi=i>=10,a=i*2.39996+R()*.18
   const r0=hi?.10:.14,y0=hi?.30:.12
   b.blade({
    ox:sin(a)*r0,oy:y0,oz:cos(a)*r0,yaw:a,pitch:hi?.66:.40+R()*.15,
    len:hi?.34:.38,wid:hi?.17:.20,arch:.34,droop:.12,fold:.3,segs:3,cols:1,shape:'ovate',
    cBase:'#1c4431',cMid:'#356d42',cTip:'#649852',cVein:'#8cb86a',veinAmt:.44,flex0:.1,flex1:.52
   })
  }
  const buds=[
   [0,.72,0],[.20,.62,.12],[-.19,.60,.14],[.12,.58,-.19],[-.17,.54,-.16],[.02,.56,.22],[.23,.48,-.05]
  ]
  for(const [bx,by,bz] of buds){
   const tx=bx*1.15,tz=bz*1.15
   b.floret(bx,by,bz,tx,1,tz,.115,6,'#f6cf62','#f8f6f0','#ffffff',clamp(.36+by*.48),1,.24,bx*7)
   b.floret(bx,by+.022,bz,tx,1,tz,.072,6,'#f2bc42','#fffdf6','#ffffff',clamp(.38+by*.48),1,.45,bx*7+.52)
  }
  geos.gardenia=b.build()
 }

 return geos
}

// ---------- Soft Radial Contact Shadow DataTexture (DOM-independent, works in Node & file://) ----------
function createShadowTexture(){
 const N=64,data=new Uint8Array(N*N*4)
 for(let y=0;y<N;y++)for(let x=0;x<N;x++){
  const u=(x+.5)/N*2-1,v=(y+.5)/N*2-1,r=hypot(u,v)
  const a=r>=1?0:pow(1-r*r,1.85)*(.84+.16*exp(-r*r*4.2))
  const i=(y*N+x)*4
  data[i]=255;data[i+1]=255;data[i+2]=255;data[i+3]=Math.round(clamp(a)*255)
 }
 const tex=new T.DataTexture(data,N,N,T.RGBAFormat)
 tex.minFilter=T.LinearMipmapLinearFilter;tex.magFilter=T.LinearFilter
 tex.generateMipmaps=true;tex.needsUpdate=true
 return tex
}

// ---------- Shared Uniforms & Lit Materials ----------
const uniforms={
 uTime:{value:0},
 uWind:{value:1},
 uGust:{value:new T.Vector3(0,0,0)},
 uPlayer:{value:new T.Vector4(0,0,0,0)},
 uRain:{value:0},
 uOverview:{value:0},
 uSunLift:{value:1}
}

function createFoliageMaterial(){
 const mat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
 mat.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,uniforms)
  shader.vertexShader=`
attribute vec3 aMeta;
attribute vec3 aLeafTint;
attribute vec3 aBloomTint;
attribute float aPhase;
uniform float uTime, uWind, uRain, uOverview;
uniform vec3 uGust;
uniform vec4 uPlayer;
varying vec3 vMeta, vLeafTint, vBloomTint, vWorldPos;
`+shader.vertexShader.replace('#include <begin_vertex>',`
#include <begin_vertex>
vMeta = aMeta;
vLeafTint = aLeafTint;
vBloomTint = aBloomTint;
#ifdef USE_INSTANCING
 vec3 uOrigin = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
#else
 vec3 uOrigin = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
#endif
if(uWind > 0.001 && aMeta.x > 0.001){
 float wPhase = uTime * 1.48 - dot(uOrigin.xz, vec2(0.24, 0.15)) + aPhase;
 float primary = sin(wPhase) + 0.36 * sin(wPhase * 2.17 + aPhase * 1.7);
 float flutter = 0.22 * sin(uTime * 3.85 + aPhase * 4.3 + position.x * 5.2 + position.z * 4.7);
 float gMask = uGust.z * max(0.0, 1.0 - distance(uOrigin.xz, uGust.xy) / 11.5);
 vec2 dp = uOrigin.xz - uPlayer.xy;
 float pDist = length(dp);
 float pWake = uPlayer.z * (1.0 - smoothstep(0.9, 3.6, pDist));
 vec2 pushDir = pDist > 0.05 ? dp / pDist : vec2(0.85, 0.527);
 float amp = aMeta.x * uWind * (1.0 + 0.32 * uRain);
 vec2 worldDisp = vec2(0.85, 0.527) * (amp * (0.044 * primary + 0.014 * flutter + 0.085 * gMask))
                + vec2(-0.527, 0.85) * (amp * 0.016 * sin(wPhase * 0.79 + aPhase))
                + pushDir * (amp * 0.062 * pWake);
 #ifdef USE_INSTANCING
  vec2 ax = instanceMatrix[0].xz;
  vec2 az = instanceMatrix[2].xz;
  vec2 localDisp = vec2(dot(worldDisp, ax) / max(0.001, dot(ax, ax)),
                        dot(worldDisp, az) / max(0.001, dot(az, az)));
 #else
  vec2 localDisp = worldDisp;
 #endif
 transformed.xz += localDisp;
 transformed.y -= 0.15 * dot(localDisp, localDisp) + aMeta.x * uRain * 0.018 * (0.5 + 0.5 * sin(uTime * 5.2 + aPhase * 7.1));
}
#ifdef USE_INSTANCING
 vWorldPos = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
#else
 vWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
#endif
`)
  shader.fragmentShader=`
uniform float uRain, uSunLift;
varying vec3 vMeta, vLeafTint, vBloomTint, vWorldPos;
float uGrain(vec2 p){
 vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
 q += dot(q, q.yzx + 33.33);
 return fract((q.x + q.y) * q.z);
}
`+shader.fragmentShader.replace('#include <color_fragment>',`
#include <color_fragment>
vec3 uTint = mix(vLeafTint, vBloomTint, vMeta.y);
diffuseColor.rgb *= uTint;
float uTex = 0.965 + 0.065 * uGrain(floor(vWorldPos.xz * 26.0 + vWorldPos.y * 14.0));
diffuseColor.rgb *= uTex * (0.98 + 0.055 * vMeta.z);
diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.85, 0.91, 0.89), uRain * (1.0 - 0.5 * vMeta.y) * 0.34);
`).replace('#include <opaque_fragment>',`
// Luminous margins need an unobstructed sun ray. A wet leaf reflects
// some skylight even when direct sunlight is fully occluded.
float uKey=uSunLift;
#ifdef BAY_LOCAL_SKY
 uKey=ycIncident;
#endif
float uGlow=mix(.088,.052,vMeta.y)*uKey*(1.-.55*uRain)*(.45+.55*vMeta.x);
outgoingLight+=diffuseColor.rgb*uGlow;
if(uRain>.01){
 vec3 skyReturn=min(vec3(1.),reflectedLight.indirectDiffuse*vec3(5.,3.,7.));
 outgoingLight+=vec3(.028,.036,.042)*uRain*(1.-.6*vMeta.y)*(.35+.65*vMeta.x)*(.29*skyReturn+.71*uKey);
}
#include <opaque_fragment>
`)
 }
 mat.customProgramCacheKey=()=>'bay-understory-lambert-3'
 // Stems have zero vein weight. Preserve their solid, one-sided response.
 Bay.Climate?.accent?.(mat,'foliage','smoothstep(0.,.028,vMeta.z)*mix(.78,1.,vMeta.y)')
 return mat
}

function createShadowMaterial(){
 return new T.MeshLambertMaterial({
  map:createShadowTexture(),color:0x0a1107,transparent:true,opacity:.33,
  depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1
 })
}

// ---------- Exact Spatial Safety Validator (live Bay.plan & Bay.garden) ----------
function createValidator(){
 const plan=Bay.plan,garden=Bay.garden||{}
 function inLoops(x,z,loops){
  let ok=false
  for(const loop of loops){
   for(let i=0,j=loop.length-1;i<loop.length;j=i++){
    const ax=loop[j][0],az=loop[j][1],bx=loop[i][0],bz=loop[i][1]
    if((az>z)!==(bz>z)&&x<(bx-ax)*(z-az)/(bz-az)+ax)ok=!ok
   }
  }
  return ok
 }
 function segDistSq(px,pz,ax,az,bx,bz){
  const dx=bx-ax,dz=bz-az,l2=dx*dx+dz*dz
  const t=l2>1e-10?clamp(((px-ax)*dx+(pz-az)*dz)/l2):0
  const ex=px-(ax+dx*t),ez=pz-(az+dz*t)
  return ex*ex+ez*ez
 }
 function nearShore(x,z,loops,r){
  const d=r+1e-8,left=x-d,right=x+d,near=z-d,far=z+d
  for(const loop of loops){
   for(let i=0,j=loop.length-1;i<loop.length;j=i++){
    const a=loop[j],b=loop[i]
    if(a[0]<left&&b[0]<left||a[0]>right&&b[0]>right||
       a[1]<near&&b[1]<near||a[1]>far&&b[1]>far)continue
    if(sqrt(segDistSq(x,z,a[0],a[1],b[0],b[1]))<r)return true
   }
  }
  return false
 }
 const landByCity=[[],[],[],[]]
 for(const [c,loops] of plan.land||[])landByCity[c].push(loops)

 // Walk mask edges hashed by integer z row
 const walkRows=Object.create(null)
 for(const loop of plan.walk||[]){
  for(let i=0,j=loop.length-1;i<loop.length;j=i++){
   const e=[loop[j][0],loop[j][1],loop[i][0],loop[i][1]]
   for(let r=floor(min(e[1],e[3]));r<=floor(max(e[1],e[3]));r++)(walkRows[r]||(walkRows[r]=[])).push(e)
  }
 }
 function inWalk(x,z){
  const list=walkRows[floor(z)];if(!list)return false
  let ok=false
  for(let i=0;i<list.length;i++){
   const e=list[i],ax=e[0],az=e[1],bx=e[2],bz=e[3]
   if((az>z)!==(bz>z)&&x<(bx-ax)*(z-az)/(bz-az)+ax)ok=!ok
  }
  return ok
 }
 function nearWalk(x,z,r){
  if(inWalk(x,z))return true
  const r2=r*r
  for(let row=floor(z-r);row<=floor(z+r);row++){
   const list=walkRows[row];if(!list)continue
   for(let i=0;i<list.length;i++){
    const e=list[i],ax=e[0],az=e[1],bx=e[2],bz=e[3]
    if((ax<x-r&&bx<x-r)||(ax>x+r&&bx>x+r))continue
    if(segDistSq(x,z,ax,az,bx,bz)<r2)return true
   }
  }
  return false
 }

 // Paved triangles (road + path) in 8u bins
 const pavBins=new Map(),binKey=(ix,iz)=>ix+1024*iz
 for(const g of plan.ground||[]){
  if(g.name!=='road'&&g.name!=='path'&&g.name!=='asphalt')continue
  for(const [pts,idx] of g.tri){
   for(let k=0;k<idx.length;k+=3){
    const a=idx[k]*2,b=idx[k+1]*2,d=idx[k+2]*2
    const ax=pts[a],az=pts[a+1],bx=pts[b],bz=pts[b+1],cx=pts[d],cz=pts[d+1]
    const minx=min(ax,bx,cx),maxx=max(ax,bx,cx),minz=min(az,bz,cz),maxz=max(az,bz,cz)
    const tri=[ax,az,bx,bz,cx,cz,minx,minz,maxx,maxz]
    for(let iz=floor(minz/8);iz<=floor(maxz/8);iz++)
     for(let ix=floor(minx/8);ix<=floor(maxx/8);ix++){
      const key=binKey(ix,iz);if(!pavBins.has(key))pavBins.set(key,[]);pavBins.get(key).push(tri)
     }
   }
  }
 }
 function inTri(px,pz,ax,az,bx,bz,cx,cz){
  const v0x=cx-ax,v0z=cz-az,v1x=bx-ax,v1z=bz-az,v2x=px-ax,v2z=pz-az
  const d00=v0x*v0x+v0z*v0z,d01=v0x*v1x+v0z*v1z,d02=v0x*v2x+v0z*v2z
  const d11=v1x*v1x+v1z*v1z,d12=v1x*v2x+v1z*v2z,inv=d00*d11-d01*d01
  if(abs(inv)<1e-10)return false
  const u=(d11*d02-d01*d12)/inv,v=(d00*d12-d01*d02)/inv
  return u>=0&&v>=0&&u+v<=1
 }
 function nearPaved(x,z,r){
  const r2=r*r
  for(let iz=floor((z-r)/8);iz<=floor((z+r)/8);iz++)
   for(let ix=floor((x-r)/8);ix<=floor((x+r)/8);ix++){
    const list=pavBins.get(binKey(ix,iz));if(!list)continue
    for(let i=0;i<list.length;i++){
     const t=list[i]
     if(x+r<t[6]||x-r>t[8]||z+r<t[7]||z-r>t[9])continue
     const ax=t[0],az=t[1],bx=t[2],bz=t[3],cx=t[4],cz=t[5]
     if(inTri(x,z,ax,az,bx,bz,cx,cz))return true
     if(segDistSq(x,z,ax,az,bx,bz)<r2||segDistSq(x,z,bx,bz,cx,cz)<r2||segDistSq(x,z,cx,cz,ax,az)<r2)return true
    }
   }
  return false
 }

 // Static obstacles in 8u bins
 const obsBins=new Map()
 function pushObs(o,minx,minz,maxx,maxz){
  for(let iz=floor(minz/8);iz<=floor(maxz/8);iz++)
   for(let ix=floor(minx/8);ix<=floor(maxx/8);ix++){
    const key=binKey(ix,iz);if(!obsBins.has(key))obsBins.set(key,[]);obsBins.get(key).push(o)
   }
 }
 const addCircle=(x,z,r)=>pushObs({t:0,x,z,r},x-r,z-r,x+r,z+r)
 const addBox=(x0,z0,x1,z1)=>pushObs({t:1,x0,z0,x1,z1},x0,z0,x1,z1)
 const addObb=(x,z,hx,hz,yaw)=>{
  const c=cos(yaw),s=sin(yaw),bx=abs(c)*hx+abs(s)*hz,bz=abs(s)*hx+abs(c)*hz
  pushObs({t:2,x,z,hx,hz,c,s},x-bx,z-bz,x+bx,z+bz)
 }
 const addSeg=(ax,az,bx,bz,r)=>pushObs({t:3,ax,az,bx,bz,r},min(ax,bx)-r,min(az,bz)-r,max(ax,bx)+r,max(az,bz)+r)

 const blocks=plan.blocks||[]
 for(const b of blocks){const [x0,z0,x1,z1]=b.aabb;addBox(x0-.36,z0-.36,x1+.36,z1+.36)}
 for(const b of plan.ports||[])addSeg(b.a[0],b.a[1],b.b[0],b.b[1],b.width*.5+1.4)
 addBox(77-2.9,48.78-5.0,77+2.9,48.78+5.0)
 for(const rect of plan.reserves||[])addBox(...rect)
 addBox(77-11.7,48.78-4.0,77+11.7,48.78+4.0)
 for(const s of Object.values(plan.stops||{}))addCircle(s.x,s.z,1.32)
 for(const [,k,x,z,s] of plan.trees||[])addCircle(x,z,k==='bamboo'?1.22*s:.95*s)
 for(const [,k,x,z,s,a] of garden.spots||[]){
  if(['bamboo','cherry','peach','camphor','ginkgo','locust'].includes(k))addCircle(x,z,k==='bamboo'?1.22*s:.95*s)
  else if(['truck','car','oldcar','van','scooter','bike'].includes(k)){
   const d=k==='scooter'?[.92*s,.46*s]:k==='bike'?[.98*s,.38*s]:[2.42*s,1.05*s]
   addObb(x,z,d[0]+.4,d[1]+.4,a||0)
  }else if(['lamp','power','post','guide'].includes(k)){
   addCircle(x,z,k==='guide'?.78:.50)
  }else addCircle(x,z,.96)
 }
 addObb(116.5,-8.25,1.6,.75,0)
 for(const [x,z,L,a] of plan.fences||[])addSeg(x,z,x+L*cos(a),z-L*sin(a),.40)
 for(const [x,z] of plan.boulders||[])addCircle(x,z,.76)
 addCircle(.99,22.36,1.03)
 addBox(-30.0,54.3,-20.3,60.3) // Anji tea rows
 for(const [x,z,w,d] of [
  [-1,67.99,3.8,1.25],[148,-4.98,3.8,1.25],[-5.6,58.078,1.5,1.5],[3.5,58.04,2.2,2.0],
  [58,69.17,1.3,1.2],[144,-9.53,2.3,1.4],[167,61.3,1.2,1.2],[105.4,52,1.4,1.2],
  [106.6,-9.37,3.8,1.8],[50.33,71.018,1.25,1.25],[41.32,56.43,2.9,1.6],[111.62,-14.42,1.6,1.3]
 ])addBox(x-w*.5,z-d*.5,x+w*.5,z+d*.5)
 // Avoid existing garden.beds rocks fully & shrubs comfortably
 for(const [,x,z,r,n] of garden.beds||[])addCircle(x,z,r*(n<21?1.05:.68)+.08)

 // Camera-ray door & window facade guard for taller plants (> 0.85u)
 function blocksFacade(city,x,z,height){
  if(height<=.86)return false
  for(const b of blocks){
   if(b.city!==city)continue
   const [x0,z0,x1,z1]=b.aabb,reach=min(3.0,(height-.48)*1.35)
   if(!b.yaw){
    if(x>x0-.35&&x<x1+reach*.7&&z>z1-.1&&z<z1+reach)return true
   }else{
    if(x>x0-.35&&x<x1+.35&&z<z0+.1&&z>z0-2.1)return true
   }
  }
  return false
 }

 function hitObs(x,z,r){
  for(let iz=floor((z-r)/8);iz<=floor((z+r)/8);iz++)
   for(let ix=floor((x-r)/8);ix<=floor((x+r)/8);ix++){
    const list=obsBins.get(binKey(ix,iz));if(!list)continue
    for(let i=0;i<list.length;i++){
     const o=list[i]
     if(o.t===0){
      const dx=x-o.x,dz=z-o.z,rr=o.r+r*.85
      if(dx*dx+dz*dz<rr*rr)return true
     }else if(o.t===1){
      const cx=clamp(x,o.x0,o.x1),cz=clamp(z,o.z0,o.z1),dx=x-cx,dz=z-cz
      if(dx*dx+dz*dz<r*r)return true
     }else if(o.t===2){
      const dx=x-o.x,dz=z-o.z,u=dx*o.c-dz*o.s,v=dx*o.s+dz*o.c
      const ex=max(0,abs(u)-o.hx),ez=max(0,abs(v)-o.hz)
      if(ex*ex+ez*ez<r*r)return true
     }else{
      if(segDistSq(x,z,o.ax,o.az,o.bx,o.bz)<(o.r+r)*(o.r+r))return true
     }
    }
   }
  return false
 }

 const placedBins=new Map()
 function recordPlaced(x,z,r){
  const item=[x,z,r]
  for(let iz=floor((z-r)/4);iz<=floor((z+r)/4);iz++)
   for(let ix=floor((x-r)/4);ix<=floor((x+r)/4);ix++){
    const key=binKey(ix,iz);if(!placedBins.has(key))placedBins.set(key,[]);placedBins.get(key).push(item)
   }
 }
 function hitPlaced(x,z,r){
  for(let iz=floor((z-r)/4);iz<=floor((z+r)/4);iz++)
   for(let ix=floor((x-r)/4);ix<=floor((x+r)/4);ix++){
    const list=placedBins.get(binKey(ix,iz));if(!list)continue
    for(let i=0;i<list.length;i++){
     const [px,pz,pr]=list[i],minD=(r+pr)*.76,dx=x-px,dz=z-pz
     if(dx*dx+dz*dz<minD*minD)return true
    }
   }
  return false
 }

 // Strict margins aligned with TRUE mesh outer radius r:
 // shore >= r + 0.16, paved >= r + 0.12, walk >= r + 0.88 (beyond 0.842 player body envelope!)
 function isSafe(city,x,z,r,h){
  const parts=landByCity[city]
  let onLand=false,shoreClear=true
  for(const loops of parts){
   if(inLoops(x,z,loops)){
    onLand=true
    if(nearShore(x,z,loops,r+.18))shoreClear=false
    break
   }
  }
  if(!onLand||!shoreClear)return false
  if(city===1&&x<25&&z<23&&plan.ridge&&(inLoops(x,z,[plan.ridge])||nearShore(x,z,[plan.ridge],r+.11)))return false
  // Skip the two service walks, including the overhang of the full blossom.
  if(Bay.Shuttle?.reserve?.(x,z,r*1.08))return false
  if(nearPaved(x,z,r+.14))return false
  if(nearWalk(x,z,r+.89))return false
  if(hitObs(x,z,r))return false
  if(blocksFacade(city,x,z,h))return false
  if(hitPlaced(x,z,r))return false
  return true
 }
 return {isSafe,recordPlaced}
}

// ---------- Species Physical Footprint (matched to true mesh maxR!) ----------
const SPEC={
 fern:      {r:.62,h:.50,sh:1.08},
 hosta:     {r:.50,h:.72,sh:1.12},
 sedge:     {r:.56,h:.56,sh:1.02},
 gardenia:  {r:.52,h:.78,sh:1.16},
 hydrangea: {r:.64,h:1.05,sh:1.22},
 osmanthus: {r:.66,h:1.25,sh:1.28},
 iris:      {r:.48,h:1.08,sh:.96},
 mum:       {r:.52,h:.78,sh:1.14},
 barberry:  {r:.60,h:1.08,sh:1.18},
 miscanthus:{r:.68,h:1.56,sh:1.06}
}

const PALETTES={
 0:{ // 安吉: misty celadon-blue & ivory hydrangea, warm cream gardenia, lakeside iris
  leaf:['#edf5e4','#f4f8e8','#e2f0db','#f7f6df'],
  hydrangea:['#8ebad8','#a9c9e4','#edece0','#b6bddc'],
  gardenia:['#fffbe8','#f6f3dc','#fff5d6'],
  hosta:['#ebe9f4','#f5f4ee'],
  iris:['#7d8fd2','#9ab0e4','#dfe5f5'],
  osmanthus:['#f6c954','#fae08c']
 },
 1:{ // 杭州: golden/apricot osmanthus, West Lake indigo iris, periwinkle/lilac hydrangea
  leaf:['#eff6e4','#f7f7e6','#e4f2de','#f4f3da'],
  osmanthus:['#f6b638','#f3962e','#fbd35e','#eaa134'],
  hydrangea:['#94aadf','#b5b2e2','#f1efe4','#98c4dc'],
  iris:['#6676cc','#8896df','#7b6ec4'],
  miscanthus:['#f3ebd4','#ebe0c2','#f7f2e4'],
  hosta:['#e6e4f4','#f4f2ec'],
  gardenia:['#fff8e2','#f8efe4']
 },
 2:{ // 北京: silver-wheat miscanthus, ochre/terracotta/ivory autumn mums, crimson barberry
  leaf:['#f5edd6','#eee5c6','#f7f0de','#e6dec2'],
  miscanthus:['#f5eed8','#e9d7ac','#f7f4e8','#dfc696'],
  mum:['#f0aa2e','#cf5934','#f7edd2','#e28230','#b34438'],
  barberry:['#d44432','#e46438','#c4382c'],
  hosta:['#f2ebd6']
 },
 3:{ // 湘潭: green-cherry mint-ivory & blush hydrangea, coral-cream azalea, spring lilac iris
  leaf:['#eef6e6','#f4f9ea','#e6f2e2','#f8f6e4'],
  hydrangea:['#dcecd0','#f3d8de','#f4efe8','#c5d2e8'],
  gardenia:['#f4b8c4','#fceef0','#e8f0d4','#f6cbd2'],
  iris:['#8f90d4','#b4a8e2','#d8ccee'],
  miscanthus:['#f3ebe2','#eed9d8','#f6f2e8'],
  hosta:['#ece8f6','#f5f4ee']
 }
}

// ---------- Curated Four-City Landscape Flowerbed Drifts (花境组团) ----------
const DRIFTS=[
 // ===== CITY 0: 安吉 · 竹林院落 (First shot + Creek walk to 竹溪桥) =====
 // Opening shot LEFT BANK LAWN (hero focal lawn in first frame!)
 [0,'安吉·西岸茶坡绣球境',-26.2,63.2,3.4,2.8,.1,[['hydrangea',4,.84,1.06,'mid'],['fern',6,.82,1.1,'front'],['hosta',4,.8,1.02,'front'],['gardenia',3,.82,1.0,'mid']]],
 [0,'安吉·西岸溪角水韵丛',-26.0,68.6,3.2,2.0,.2,[['iris',3,.8,1.0,'back'],['sedge',4,.8,1.04,'front'],['hydrangea',3,.82,1.02,'mid'],['fern',4,.8,1.04,'front']]],
 [0,'安吉·茶坡南缘蕨带',-23.2,60.6,2.0,1.6,.0,[['fern',4,.84,1.08,'mid'],['hosta',2,.8,1.0,'front'],['gardenia',2,.82,.96,'back']]],
 // Opening shot FRONT COURTYARD ISLAND (directly below A1!)
 [0,'安吉·院前廊心花境',-12.1,65.3,2.6,.95,.0,[['hydrangea',2,.74,.88,'mid'],['gardenia',2,.74,.86,'mid'],['fern',3,.74,.92,'front'],['hosta',2,.74,.88,'front']]],
 // Opening shot WEST BAMBOO & BOULDER BORDER (between A1 & A3)
 [0,'安吉·竹石阴生蕨境',-19.4,54.2,2.8,3.6,.12,[['fern',6,.88,1.16,'mid'],['hosta',4,.84,1.06,'front'],['hydrangea',3,.84,1.04,'back']]],
 [0,'安吉·制茶间南角绣球',-12.6,49.7,2.4,.85,.0,[['fern',3,.84,1.06,'front'],['hydrangea',2,.84,1.02,'mid'],['hosta',2,.8,.96,'front']]],
 // Opening shot SOUTH CREEK VERGE (around stone bench A05)
 [0,'安吉·石凳溪畔花境',.3,69.8,3.1,.95,.0,[['iris',2,.74,.88,'mid'],['sedge',3,.74,.92,'front'],['fern',3,.74,.92,'front'],['gardenia',2,.74,.88,'mid']]],
 // EAST COURTYARD & BAMBOO CREEK BRIDGE APPROACH
 [0,'安吉·晒笋篷东侧花境',9.8,57.2,2.4,1.5,.0,[['gardenia',3,.8,1.0,'mid'],['hydrangea',2,.82,1.0,'back'],['fern',4,.8,1.04,'front'],['hosta',2,.8,.96,'front']]],
 [0,'安吉·晾台畔竹林花境',22.4,56.5,2.8,2.2,-.1,[['hydrangea',3,.84,1.08,'mid'],['fern',4,.84,1.08,'front'],['hosta',3,.82,1.02,'front'],['osmanthus',2,.84,.98,'back']]],
 [0,'安吉·竹溪桥头水岸丛',19.5,66.6,3.4,2.0,-.15,[['iris',3,.78,.98,'mid'],['sedge',4,.78,1.02,'front'],['hydrangea',3,.8,1.0,'back'],['fern',4,.78,1.0,'front']]],
 [0,'安吉·后院东坡竹下蕨',2.2,51.6,5.2,2.2,.0,[['fern',6,.88,1.14,'mid'],['hosta',4,.84,1.06,'front'],['hydrangea',3,.86,1.08,'back']]],

 // ===== CITY 1: 杭州 · 西湖与校园 =====
 [1,'杭州·竹溪桥头迎客桂',33.4,50.8,3.4,4.6,.12,[['osmanthus',2,.88,1.1,'back'],['hydrangea',3,.84,1.06,'mid'],['fern',4,.84,1.1,'front'],['hosta',2,.82,1.02,'front']]],
 [1,'杭州·教学翼西坡花境',32.0,39.5,3.6,4.4,.0,[['osmanthus',2,.9,1.1,'back'],['hydrangea',3,.86,1.1,'mid'],['fern',4,.86,1.12,'front']]],
 // Campus courtyard lawns between H1, H6, H3 & canal
 [1,'杭州·初中外廊桂花境',54.2,52.8,4.6,4.2,.0,[['osmanthus',2,.82,1.0,'back'],['hydrangea',3,.8,1.0,'mid'],['hosta',3,.78,.98,'front'],['fern',4,.8,1.02,'front']]],
 [1,'杭州·学堂松径绣球带',58.3,35.4,3.4,3.0,.0,[['hydrangea',3,.86,1.08,'mid'],['osmanthus',2,.86,1.04,'back'],['fern',4,.84,1.08,'front'],['hosta',2,.82,1.02,'front']]],
 // Front lawn islands south of H5 新识职路 & east of H7 水果铺
 [1,'杭州·水果铺东桂香岛',104.3,50.7,2.6,1.6,.0,[['osmanthus',1,.82,.94,'back'],['hydrangea',2,.76,.92,'mid'],['hosta',2,.76,.92,'front'],['fern',2,.76,.92,'front']]],
 [1,'杭州·新识职路前花境',117.8,50.5,4.6,1.8,.0,[['osmanthus',2,.84,1.02,'back'],['hydrangea',3,.78,.96,'mid'],['hosta',3,.78,.96,'front'],['fern',3,.78,.98,'front']]],
 // West Lake south promenade & shoreline
 [1,'杭州·西湖柳岸西段鸢尾',73.5,64.8,6.2,4.4,.04,[['iris',4,.86,1.06,'front'],['hydrangea',3,.86,1.08,'mid'],['sedge',4,.84,1.08,'front'],['osmanthus',2,.88,1.08,'back']]],
 [1,'杭州·西湖中段丹桂花境',91.5,65.2,7.6,4.4,.0,[['osmanthus',3,.88,1.12,'back'],['hydrangea',4,.86,1.1,'mid'],['iris',4,.86,1.06,'front'],['hosta',3,.84,1.06,'front'],['sedge',3,.84,1.06,'front']]],
 [1,'杭州·西湖东段绣球水岸',111.5,65.5,8.0,4.4,-.04,[['hydrangea',4,.88,1.12,'mid'],['iris',4,.86,1.06,'front'],['miscanthus',3,.84,1.04,'back'],['fern',4,.84,1.08,'front'],['osmanthus',2,.88,1.08,'back']]],
 [1,'杭州·听雨桥西水岸芒草',131.0,63.2,7.0,3.8,-.12,[['miscanthus',3,.84,1.06,'back'],['iris',4,.84,1.06,'front'],['sedge',4,.84,1.08,'front'],['hydrangea',3,.84,1.06,'mid']]],
 [1,'杭州·新识职路东坪桂境',133.2,44.2,7.2,6.5,.0,[['osmanthus',3,.9,1.14,'back'],['hydrangea',4,.86,1.1,'mid'],['fern',5,.86,1.12,'front'],['miscanthus',2,.84,1.04,'back']]],
 [1,'杭州·银杏桥南路东桂林',107.2,23.5,6.8,9.5,.0,[['osmanthus',3,.9,1.14,'back'],['hydrangea',4,.86,1.1,'mid'],['fern',5,.86,1.12,'front'],['miscanthus',2,.84,1.04,'back']]],
 [1,'杭州·银杏桥南路西花坡',89.2,9.8,3.8,3.2,.0,[['osmanthus',2,.88,1.08,'back'],['miscanthus',2,.84,1.04,'back'],['hydrangea',2,.86,1.04,'mid'],['fern',3,.84,1.08,'front']]],

 // ===== CITY 2: 北京 · 秋天北京 (Autumn Miscanthus, Chrysanthemums & Barberry) =====
 [2,'北京·银杏桥西银芒坡',96.2,-10.2,5.8,4.4,.15,[['miscanthus',5,.9,1.14,'back'],['mum',6,.84,1.08,'front'],['barberry',4,.86,1.1,'mid']]],
 [2,'北京·灰砖院西秋菊境',97.5,-19.8,5.4,4.6,-.08,[['miscanthus',4,.9,1.14,'back'],['barberry',4,.88,1.12,'mid'],['mum',5,.86,1.1,'front']]],
 [2,'北京·院门南侧秋菊带',114.2,-13.8,3.8,1.5,.0,[['mum',5,.74,.94,'front'],['barberry',2,.74,.92,'back'],['miscanthus',1,.74,.88,'back']]],
 [2,'北京·双院之间红叶花境',121.6,-23.6,3.6,4.6,.0,[['barberry',3,.86,1.08,'mid'],['mum',4,.84,1.06,'front'],['miscanthus',3,.86,1.08,'back']]],
 // South autumn waterfront promenade (compact scales cleanly fit the 2.4u riverfront verge!)
 [2,'北京·南岸西段秋菊境',117.6,-2.5,4.6,.95,.0,[['mum',5,.72,.90,'front'],['barberry',2,.72,.88,'mid'],['miscanthus',2,.72,.88,'back']]],
 [2,'北京·南岸中段银芒花境',136.5,-2.75,11.5,1.15,.0,[['mum',9,.74,.94,'front'],['miscanthus',6,.74,.92,'back'],['barberry',4,.74,.92,'mid']]],
 [2,'北京·南岸东段秋色坡',162.8,-6.2,10.2,3.6,-.14,[['miscanthus',6,.86,1.12,'back'],['barberry',5,.86,1.1,'mid'],['mum',7,.84,1.08,'front']]],
 [2,'北京·作品馆东秋芒花境',166.5,-22.2,10.5,4.6,.05,[['miscanthus',6,.9,1.14,'back'],['barberry',5,.88,1.12,'mid'],['mum',6,.86,1.1,'front']]],

 // ===== CITY 3: 湘潭 · 校园旁绿樱 =====
 [3,'湘潭·听雨桥南水岸花境',167.2,68.2,5.6,4.8,.2,[['iris',4,.82,1.02,'front'],['miscanthus',4,.82,1.04,'back'],['hydrangea',4,.82,1.04,'mid'],['fern',5,.82,1.06,'front']]],
 [3,'湘潭·教学楼西樱畔花境',163.8,48.2,3.2,3.8,.0,[['hydrangea',3,.84,1.04,'mid'],['gardenia',2,.82,1.0,'mid'],['fern',4,.82,1.06,'front'],['iris',2,.82,1.0,'front']]],
 // Central campus islands right by X04 绿樱 & X2 (hero view!)
 [3,'湘潭·绿樱南岛春花境',201.5,56.0,3.0,2.5,.0,[['hydrangea',3,.78,.96,'mid'],['gardenia',3,.78,.94,'mid'],['iris',3,.78,.94,'front'],['hosta',3,.76,.94,'front'],['fern',3,.78,.96,'front']]],
 [3,'湘潭·决策室南中心花岛',215.8,57.8,5.6,4.2,.0,[['hydrangea',5,.82,1.04,'mid'],['gardenia',4,.82,1.0,'mid'],['iris',4,.82,1.0,'front'],['hosta',4,.8,1.0,'front'],['fern',5,.82,1.04,'front']]],
 [3,'湘潭·连廊樱林阴生花境',197.5,35.2,10.4,6.4,.0,[['fern',8,.86,1.12,'front'],['hosta',6,.84,1.08,'front'],['hydrangea',5,.84,1.06,'mid'],['gardenia',4,.82,1.02,'mid']]],
 [3,'湘潭·窑湾南岸水韵花带',196.5,73.2,13.5,2.6,.0,[['iris',5,.84,1.06,'front'],['hydrangea',4,.84,1.06,'mid'],['sedge',5,.84,1.08,'front'],['miscanthus',3,.84,1.04,'back']]],
 [3,'湘潭·候车亭东樱畔花坪',233.5,54.8,6.8,10.0,.0,[['hydrangea',4,.88,1.1,'mid'],['gardenia',3,.86,1.06,'mid'],['miscanthus',4,.86,1.08,'back'],['fern',5,.86,1.12,'front']]],
 [3,'湘潭·白线桥南西侧花坡',176.2,24.8,4.8,7.6,.0,[['hydrangea',3,.86,1.08,'mid'],['miscanthus',3,.86,1.08,'back'],['fern',5,.84,1.1,'front'],['iris',3,.84,1.02,'front']]],
 [3,'湘潭·白线桥南东侧樱境',192.5,14.8,7.0,7.6,.0,[['gardenia',3,.86,1.06,'mid'],['hydrangea',4,.86,1.1,'mid'],['miscanthus',3,.86,1.08,'back'],['fern',5,.86,1.12,'front']]],
 // Plant the verges uncovered by the new through streets last, so a change to
 // this block never shuffles the planted gardens in the other cities.
 [1,'杭州·西校门香樟下',34.9,17.45,5.85,5.55,-.18,[['osmanthus',3,.88,1.14,'back'],['hosta',5,.79,1.04,'front'],['hydrangea',6,.86,1.14,'mid'],['fern',8,.82,1.08,'front']]],
 [1,'杭州·训练楼西墙',32.36,28.42,1.78,4.52,.08,[['osmanthus',2,.84,1.02,'back'],['fern',5,.76,.93,'front'],['hydrangea',4,.76,.96,'mid'],['hosta',3,.78,.95,'front']]],
 [1,'杭州·桂花巷校墙',73.62,12.96,10.37,.81,.002,[['osmanthus',4,.78,.95,'back'],['hydrangea',6,.76,.94,'mid'],['hosta',5,.78,.91,'front'],['fern',3,.72,.90,'front']]],
 [1,'杭州·东桥头桂花坡',118.05,11.86,5.98,4.42,-.12,[['osmanthus',5,.95,1.18,'back'],['hydrangea',8,.85,1.08,'mid'],['hosta',5,.86,1.05,'front'],['fern',6,.82,1.06,'front']]],
 [1,'杭州·桥下鸢尾滩',130.71,14.01,5.36,5.18,-.32,[['iris',6,.87,1.11,'mid'],['miscanthus',5,.88,1.12,'back'],['sedge',7,.85,1.04,'front'],['hydrangea',4,.83,1.02,'mid']]],
 [1,'杭州·东堤转弯',137.21,30.14,1.72,8.89,-.11,[['iris',5,.85,1.04,'front'],['hydrangea',4,.84,1.04,'mid'],['sedge',6,.82,1.04,'front'],['osmanthus',2,.86,1.04,'back']]],
 [1,'杭州·果巷南岸',109.84,71.17,10.73,1.05,-.008,[['iris',6,.78,.98,'mid'],['hydrangea',4,.77,.93,'mid'],['miscanthus',4,.85,.99,'back'],['sedge',7,.77,.93,'front']]],
 [1,'杭州·柳影南岸',90.72,70.89,9.31,.62,0,[['iris',3,.7,.85,'mid'],['sedge',7,.65,.86,'front'],['hosta',4,.64,.84,'front']]],
 [1,'杭州·曲栏东坡',138.23,59.72,1.42,3.36,-.2,[['osmanthus',1,.85,1.02,'back'],['hydrangea',2,.86,.95,'mid'],['fern',3,.78,.94,'front']]]
]

// ---------- Drift Layout Generator (adaptive multi-pass sampling for narrow pockets) ----------
// A planting plan records the selected trial per slot in DRIFTS order.
// '-' leaves a gap. Replay exactly the random draws of rejected trials,
// then validate every actual plant against the live paths and neighbours.
// If an accepted position no longer fits, rerun the full layout.
const trialCodes='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz01'
const plantingPlan=[
 'FDNJDCPntrwXBK-ax','hgW--j--------','--------','--Ar---K-','o-t----P-----',
 'CY----b','AMS-------','l-r-------S','-1-lt--j-1--','AGA--BJ--s----',
 'GYE--oeAu----','-----------','---------','------------','-----------',
 '-------','q--k-------','-------------','-----------------','-----------------',
 'hLjAKIlx-F----','KjdOIlQQoKaB-r','--------------','---------','DOMLnBEBAHDc-VH',
 'HEPMJUCLcBAOP','--------','----------','---------','FAhANqHJtsM-ol-----',
 'CxGMCfCJNJQQ----R-','oqvxu1zyn-x1---C-','DBAK--eEx-i---w-y','DBAAAJDBAEA','---------------',
 '----------------------','-----------------------','BAMJFEALGHCSWHENs','----------------','--------------',
 '---------------','LyvPFAAAvQ0xl--N----t-','--------------','AAAAAFGCGCKEDFMIBA','AABAAABABCAAAAKFACBAJEBB',
 'AAAAAAAADDCBBAAAAACBBB','AAAAAAADAAABBACAG','AACBCBADGIXNCgRADJABX','HJRgql-1y1ZGYO','AD1H--',
]
function* generatePlacements(validator,plan=plantingPlan){
 const R=makeRng(20260407),placements=[],pick=arr=>arr[floor(R()*arr.length)]
 let trials=0
 yield
 for(let dIdx=0;dIdx<DRIFTS.length;dIdx++){
  const choices=plan?.[dIdx]
  let slot=0
  const [city,name,cx,cz,rx,rz,dyaw,recipe]=DRIFTS[dIdx]
  const pal=PALETTES[city],cd=cos(dyaw),sd=sin(dyaw)
  for(const [species,count,sMin,sMax,ringMode] of recipe){
   const spec=SPEC[species],bloomList=pal[species]||['#ffffff']
   for(let k=0;k<count;k++){
    let scale=lerp(sMin,sMax,R()),chosen=null
    // Up to 54 structured + spiral candidates; slightly tighten scale on late attempts for narrow strips
    let first=0
    if(plan){
     const code=choices?.[slot++]
     first=code==='-'?54:trialCodes.indexOf(code)
     if(first<0)return yield* generatePlacements(createValidator(),null)
     // Trials 0–6 draw twice, 7–17 draw three times. The remaining
     // points use a deterministic spiral and consume no random values.
     for(let j=2*min(first,18)+max(0,min(first,18)-7);j>0;j--)R()
    }
    for(let attempt=first;attempt<54;attempt++){
     if(++trials===32){trials=0;yield}
     const sc=attempt>36?max(sMin*.92,scale*.88):scale
     const r=spec.r*sc,h=spec.h*sc
     let u,v
     if(attempt<18){
      const angle=(k/max(1,count))*TAU+R()*(TAU/max(2,count))+attempt*.39
      let radF=ringMode==='back'?lerp(.05,.55,R()):ringMode==='mid'?lerp(.18,.78,R()):lerp(.45,1.0,R())
      if(attempt>6)radF=lerp(.02,1.08,R())
      u=cos(angle)*rx*radF;v=sin(angle)*rz*radF
     }else{
      // Systematic phyllotaxis scan across the entire drift ellipse
      const f=(attempt-18)/36,ang=(attempt-18)*2.39996+k*1.31+dIdx*.7
      const rad=sqrt(f+.03)*1.12
      u=cos(ang)*rx*rad;v=sin(ang)*rz*rad
     }
     const x=+(cx+u*cd-v*sd).toFixed(3),z=+(cz+u*sd+v*cd).toFixed(3)
     if(validator.isSafe(city,x,z,r,h)){chosen={x,z,scale:sc,r};break}
     if(plan)return yield* generatePlacements(createValidator(),null)
    }
    if(!chosen)continue
    validator.recordPlaced(chosen.x,chosen.z,chosen.r)
    placements.push({
     city,species,drift:name,x:chosen.x,z:chosen.z,
     scale:+chosen.scale.toFixed(3),yaw:+(R()*TAU).toFixed(3),
     leafHex:pick(pal.leaf),bloomHex:pick(bloomList),phase:+(R()*TAU).toFixed(3)
    })
   }
  }
  if(plan&&slot!==choices?.length)return yield* generatePlacements(createValidator(),null)
 }
 return placements
}

// ---------- Runtime Module State ----------
let root=null,hostView=null,cityGroups=[],shadowMat=null,foliageMat=null
let geos=null,placements=[],stats=null,inited=false,clock=0

function dispose(){
 if(root&&root.parent)root.parent.remove(root)
 if(root){
  root.traverse(o=>{
   if(o.isInstancedMesh&&o.geometry&&o.geometry!==geos?.[o.userData?.species])o.geometry.dispose()
  })
 }
 if(geos){for(const g of Object.values(geos))g.dispose();geos=null}
 if(foliageMat){foliageMat.dispose();foliageMat=null}
 if(shadowMat){shadowMat.map?.dispose();shadowMat.dispose();shadowMat=null}
 root=null;cityGroups=[];placements=[];stats=null;inited=false
}

function* assemble(view){
 if(inited)dispose()
 hostView=view&&view.town?view:Bay.View
 const parent=view?.town||view||Bay.View?.town
 if(!parent)return null

 const validator=createValidator()
 placements=yield* generatePlacements(validator)
 yield
 geos=yield* buildSpeciesGeometries()
 yield
 foliageMat=createFoliageMaterial()
 shadowMat=createShadowMaterial()

 const shadowGeo=new T.PlaneGeometry(1,1)
 shadowGeo.rotateX(-PI/2)

 root=new T.Group();root.name='花境';cityGroups=[]
 const byCity=[0,1,2,3].map(()=>new Map()),shadowsByCity=[[],[],[],[]]
 for(const p of placements){
  const m=byCity[p.city];if(!m.has(p.species))m.set(p.species,[])
  m.get(p.species).push(p);shadowsByCity[p.city].push(p)
 }

 let totalDrawCalls=0,totalTris=0
 const cityCounts=[0,0,0,0],speciesCounts={}

 for(let c=0;c<4;c++){
  yield
  const cg=new T.Group()
  cg.name='花境-'+((Bay.plan?.towns?.[c])||c)
  for(const [sp,list] of byCity[c].entries()){
   const baseGeo=geos[sp]
   const g=new T.BufferGeometry()
   for(const key of ['position','normal','color','aMeta'])g.setAttribute(key,baseGeo.attributes[key])
   g.setIndex(baseGeo.index)
   g.boundingBox=baseGeo.boundingBox.clone();g.boundingSphere=baseGeo.boundingSphere.clone()

   const n=list.length
   const leafArr=new Float32Array(n*3),bloomArr=new Float32Array(n*3),phaseArr=new Float32Array(n)
   const mesh=new T.InstancedMesh(g,foliageMat,n)
   mesh.name='花境·'+sp+'·'+c
   mesh.receiveShadow=true;mesh.castShadow=false;mesh.userData={species:sp,city:c}

   for(let i=0;i<n;i++){
    const item=list[i]
    tmpP.set(item.x,0,item.z);tmpE.set(0,item.yaw,0);tmpQ.setFromEuler(tmpE)
    const sxy=item.scale*(.96+.08*((i*37)%11)/10)
    tmpS.set(sxy,item.scale,sxy);tmpM.compose(tmpP,tmpQ,tmpS)
    mesh.setMatrixAt(i,tmpM)
    tmpC.set(item.leafHex);leafArr[i*3]=tmpC.r;leafArr[i*3+1]=tmpC.g;leafArr[i*3+2]=tmpC.b
    tmpC.set(item.bloomHex);bloomArr[i*3]=tmpC.r;bloomArr[i*3+1]=tmpC.g;bloomArr[i*3+2]=tmpC.b
    phaseArr[i]=item.phase
   }
   g.setAttribute('aLeafTint',new T.InstancedBufferAttribute(leafArr,3))
   g.setAttribute('aBloomTint',new T.InstancedBufferAttribute(bloomArr,3))
   g.setAttribute('aPhase',new T.InstancedBufferAttribute(phaseArr,1))
   mesh.instanceMatrix.needsUpdate=true
   if(mesh.computeBoundingSphere)mesh.computeBoundingSphere()
   prepareBed(mesh)
   cg.add(mesh)

   totalDrawCalls++;totalTris+=(baseGeo.index.count/3)*n
   cityCounts[c]+=n;speciesCounts[sp]=(speciesCounts[sp]||0)+n
  }

  const sList=shadowsByCity[c]
  if(sList.length){
   const sm=new T.InstancedMesh(shadowGeo,shadowMat,sList.length)
   sm.name='花境影·'+c;sm.receiveShadow=false;sm.castShadow=false;sm.renderOrder=-1
   for(let i=0;i<sList.length;i++){
    const item=sList[i],spec=SPEC[item.species],diam=spec.r*2*spec.sh*item.scale
    tmpP.set(item.x,.012,item.z);tmpE.set(0,item.yaw,0);tmpQ.setFromEuler(tmpE)
    tmpS.set(diam*1.04,1,diam*.96);tmpM.compose(tmpP,tmpQ,tmpS);sm.setMatrixAt(i,tmpM)
   }
   sm.instanceMatrix.needsUpdate=true
   if(sm.computeBoundingSphere)sm.computeBoundingSphere()
   cg.add(sm);totalDrawCalls++
  }
  cg.visible=!hostView?.arrived||hostView.arrived.has(c)
  root.add(cg);cityGroups.push(cg)
 }

 root.visible=!Bay.state?.opening
 parent.add(root);inited=true
 stats={totalPlants:placements.length,cityCounts,speciesCounts,totalDrawCalls,totalTris:Math.round(totalTris)}
 return root
}

// Each flower bed spans an entire district. Preserve the immutable instance
// data and upload a compact, stable subsequence only when the view changes.
const bedFrustum=new T.Frustum(),bedProjection=new T.Matrix4()
const bedData=new WeakMap()
function prepareBed(mesh){
 const n=mesh.count,slots=new Int32Array(n),bounds=[]
 const local=new T.Matrix4()
 for(let i=0;i<n;i++){
  mesh.getMatrixAt(i,local)
  const sphere=mesh.geometry.boundingSphere.clone().applyMatrix4(local)
  // World-space gusts, rain, foot wake and generous slack for edge petals.
  sphere.radius+=.65+.1*local.getMaxScaleOnAxis()
  bounds.push(sphere);slots[i]=i
 }
 const channels=[mesh.instanceMatrix,...['aLeafTint','aBloomTint','aPhase'].map(k=>mesh.geometry.attributes[k])].map(attr=>{
  attr.setUsage(T.DynamicDrawUsage)
  return {attr,source:attr.array.slice()}
 })
 mesh.boundingSphere.radius+=1
 bedData.set(mesh,{slots,bounds,channels})
}
function fitBeds(camera){
 if(!camera)return
 bedFrustum.setFromProjectionMatrix(bedProjection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
 for(const city of cityGroups)if(city.visible)for(const mesh of city.children){
  const data=bedData.get(mesh)
  if(!data)continue
  const {slots,bounds,channels}=data
  let count=0,changed=false
  for(let i=0;i<bounds.length;i++){
   if(!bedFrustum.intersectsSphere(bounds[i]))continue
   if(slots[count]!==i){
    slots[count]=i;changed=true
    for(const {attr,source} of channels){
     const n=attr.itemSize,dest=attr.array
     for(let k=0;k<n;k++)dest[count*n+k]=source[i*n+k]
    }
   }
   count++
  }
  mesh.count=count;mesh.visible=count>0
  if(changed)for(const {attr} of channels)attr.needsUpdate=true
 }
}

function detectRain(){
 const S=Bay.state,C=Bay.Climate
 if(C&&typeof C.rain==='number')return clamp(max(C.rain,(C.wetness||0)*.72))
 if(S&&typeof S.rain==='number')return clamp(S.rain)
 if(S&&typeof S.weather==='string')return S.weather==='rain'||S.weather==='storm'?1:S.weather==='drizzle'?.5:0
 if(S&&S.weather&&typeof S.weather.rain==='number')return clamp(S.weather.rain)
 return 0
}

function update(dt,player){
 if(!inited||!root)return
 const S=Bay.state||{},O=Bay.settings||{},V=hostView||Bay.View,C=Bay.Climate
 // Reveal the banks after Dot has restored the town transforms.
 // Fit the grass to the same final lens before the rider takes control.
 if(S.opening&&!(S.progress>=.958)){root.visible=false;return}
 if(S.opening&&!root.visible)fitBeds(V.camera)
 root.visible=true

 const overview=clamp(+(V?.overview??Bay.View?.overview??0)||0)
 uniforms.uOverview.value=overview
 for(let c=0;c<cityGroups.length;c++){
  const arrived=!V?.arrived||V.arrived.has(c)
  const streetVisible=Bay.Street?.towns?.[c]?.visible===true
  cityGroups[c].visible=arrived||streetVisible
 }

 const sunInt=V?.sun?.intensity??2.44,skyInt=V?.sky?.intensity??1.69,rain=detectRain()
 const night=C&&typeof C.night==='number'?clamp(C.night):0
 uniforms.uRain.value=rain
 uniforms.uSunLift.value=clamp((sunInt-.22)/2.15)*(1-night)
 if(shadowMat){
  const dayFactor=clamp((sunInt+skyInt*.5)/3.2,.35,1.05)
  shadowMat.opacity=lerp(.20,.34,dayFactor)*(1-.22*rain)
 }

 if(O.reduced){
  uniforms.uWind.value=0;uniforms.uGust.value.set(0,0,0);uniforms.uPlayer.value.set(0,0,0,0)
  return
 }

 const step=Number.isFinite(dt)?clamp(dt,0,.12):0
 if(!S.paused)clock+=step
 uniforms.uTime.value=Number.isFinite(S.seconds)&&S.seconds>0?S.seconds:clock
 uniforms.uWind.value=lerp(1,.42,overview)

 const gust=Bay.Models?.common?.bayGust?.value
 if(gust)uniforms.uGust.value.copy(gust)
 else uniforms.uGust.value.set(0,0,0)

 if(player&&Number.isFinite(player.x)&&Number.isFinite(player.z)){
  const spd=clamp((player.speed||0)/5.5)*(1-overview)
  uniforms.uPlayer.value.set(player.x,player.z,spd,0)
 }else uniforms.uPlayer.value.set(0,0,0,0)
}

function init(view){for(const _ of assemble(view)){};return root}
Bay.Understory={
 init,assemble,update,dispose,fitBeds,
 get root(){return root},
 get stats(){return stats},
 get placements(){return placements},
 get uniforms(){return uniforms},
 get geometries(){return geos}
}
})()
