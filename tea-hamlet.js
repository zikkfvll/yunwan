/* 龙井山脚，两户错层茶农住宅。沿北坡背山，石台朝向南边的山路。 */
(()=>{
'use strict'
const B=window.Bay,T=window.THREE
if(!B||!T)return
let root
// Preserve the surveyed meshes and window positions. The additional byte
// identifies the material even after weathering changes its visible colour.
const surfaces=[
 [0xf5e6cb,0xf3efdf],
 [0x574e48,0x474e50,0x686960,0x525858,0x5b5d5a,0x696a65,0x505355,0x77766b],
 [0x7b786c,0xb2aa94,0x888574,0xa39b85,0x908d80,0x817f71,0x817966,0x878476,0xbdb7a3,
  0x918f80,0xa49d89,0x7d7e73,0x857f72,0xbbb59f,0xc5bca6,0xb7ae98],
 [0x425b5d,0x334f4e],
 [0xc8a676,0xceac77],
 [0xaf4228],
 [0x614232,0x453732,0x995332,0x664836,0x875432]
]
const fabric=`
 varying float teaSurface;
 float teaSeed(vec2 p){
  vec3 v=fract(vec3(p.xyx)*vec3(.108,.141,.177));
  v+=dot(v,v.yzx+23.27);return fract((v.x+v.y)*v.z);
 }
 float teaWash(vec2 p){
  vec2 i=floor(p),a=fract(p);a=a*a*(3.-2.*a);
  return mix(mix(teaSeed(i),teaSeed(i+vec2(1.,0.)),a.x),
             mix(teaSeed(i+vec2(0.,1.)),teaSeed(i+1.),a.x),a.y);
 }
`
const southernWall=`
 // Two dwellings share the draw. u is positive into the front courtyard.
 bool upper=ycAt.x<13.5;
 vec3 home=ycAt-(upper?vec3(11.14,4.47,-13.56):vec3(15.89,2.94,-12.875));
 float kind=floor(teaSurface+.5),eave=upper?4.12:3.92;
 float u=home.z,v=home.y;
 vec2 face=vec2(home.x-home.z,v);
 float px=length(fwidth(ycAt)),near=1.-smoothstep(.041,.148,px);
 float stain=teaWash(face*vec2(2.67,1.49));
 float grain=teaSeed(floor(face*31.))-.5;
 float contact=0.;
 vec3 teaEmission=vec3(0.);
 if(kind==1.){
  // Water marks at the footing, mineral flecks in limewash and a sheltered
  // strip below each overhang. The gable follows the actual pitch.
  float roof=eave+(upper?.51:.56)*(1.17-abs(u+1.17));
  float gutter=1.-smoothstep(.035,.43,roof-v);
  float porch=(1.-smoothstep(.04,.42,2.01-v))*step(v,2.04)*smoothstep(-.18,.0,u);
  float foot=1.-smoothstep(.212,.61,v+.19*(stain-.5));
  float lime=teaWash(face*vec2(8.,4.)+.27*stain);
  diffuseColor.rgb*=.931+.106*stain+near*(.074*(lime-.5)+.041*grain);
  diffuseColor.rgb*=mix(vec3(1.),vec3(.724,.764,.661),foot*(.65+.35*ycRain.y));
  contact=.386*gutter+.294*porch+.116*foot;
 }else if(kind==2.){
  // Roof ribs are real geometry. The staggered overlaps run across them.
  float rib=floor((home.x+2.22)*7.18),course=abs(u+1.17)*4.57+.084*teaSeed(vec2(rib,2.));
  float lip=fract(course),fine=1.-smoothstep(.041,.107,px);
  float bite=1.-smoothstep(.013,.119+px*1.8,min(lip,1.-lip));
  float tile=teaSeed(vec2(rib,floor(course)));
  diffuseColor.rgb*=(.918+.163*stain+fine*(.206*(tile-.5)-.257*bite+.068*grain))*(1.-.251*ycRain.y);
 }else if(kind==3.){
  vec2 block=vec2(home.x-u,v);
  float course=block.y*4.62;
  block.x+=.317*mod(floor(course),2.);
  vec2 uv=vec2(block.x*1.82,course);
  float joint=1.-smoothstep(.006,.046+px,min(fract(uv.x),1.-fract(uv.x)));
  float wear=teaWash(face*8.5+stain*.31);
  diffuseColor.rgb*=.835+.174*stain+.116*wear+near*(.102*grain-.125*joint+.119*teaSeed(floor(uv)));
  diffuseColor.rgb*=mix(vec3(1.),vec3(.681,.754,.707),ycRain.y);
  float mortar=1.-smoothstep(.011,.103,abs(fract(course)-.45));
  contact=.107*near*mortar+.092*(1.-smoothstep(.06,.49,abs(v)));
 }else if(kind==4.){
  // Reflected hill above a dark interior, deepened by the top of the reveal.
  float windowY=v>2.?eave-1.:1.104;
  float glass=smoothstep(-.47,.41,v-windowY+.073*(stain-.5));
  diffuseColor.rgb*=mix(vec3(.67,.674,.72),vec3(1.39,1.32,1.27),glass);
  teaEmission=(1.-ycSky.x)*vec3(.013,.025,.031)*glass;
 }else if(kind==5.){
  float falloff=(v>2.?v-eave+.995:v-1.167);
  float glow=clamp(1.-.79*falloff*falloff-.526*home.x*home.x,.51,1.);
  float pleat=.058*sin(46.*home.x)*near;
  teaEmission=ycSky.y*vec3(.914,.476,.157)*(glow+pleat+.094*(stain-.5));
 }else if(kind==6.){
  float fade=1.-smoothstep(.063,.111,abs(v-1.579));
  float rib=.079*cos(155.*(v-1.579))*near;
  teaEmission=ycSky.y*vec3(.792,.116,.019)*(.34+.66*fade+rib);
 }else if(kind==7.){
  float streak=teaWash(face*vec2(24.,1.36)+.48*stain);
  diffuseColor.rgb*=.887+.183*stain+near*(.204*(streak-.5)+.049*grain);
 }
`
const sillLight=`
 // Resolve the last few decimetres between a lantern and the recess:
 // the coarser street probe already carries its light beyond the facade.
 if(ycSky.y>.001&&kind!=6.&&u>-.012&&u<.54&&v>1.02&&v<1.991){
  vec3 ray=vec3(upper&&home.x<0.?-.65:.65,1.579,.17)-home;
  float r2=dot(ray,ray);
  vec3 n=inverseTransformDirection(normal,viewMatrix);
  float faceLight=max(0.,dot(n,ray))*inversesqrt(.011+r2);
  float nearby=(1.-smoothstep(.012,.276,r2))*.027/(.044+r2);
  outgoingLight+=vec3(.93,.258,.074)*ycSky.y*nearby*faceLight*(diffuseColor.rgb+.029);
 }
 outgoingLight+=teaEmission;
`
function init(view){
 const J=B.Longjing
 if(root||!J?.root)return root
 root=new T.Group();root.name='龙井 · 南窗茶舍';J.root.add(root)
 const p=[],c=[],ix=[],tags=[],cache=new Map(),cube=new T.BoxGeometry(1,1,1)
 function col(k){
  let item=cache.get(k)
  if(!item){
   item={rgb:new T.Color(k).toArray().map(x=>Math.round(x*255)),kind:1+surfaces.findIndex(row=>row.includes(k))}
   cache.set(k,item)
  }
  tags.push(item.kind)
  return item.rgb
 }
 function face(k,...a){
  const i=p.length/3
  for(const v of a){p.push(...v);c.push(...col(k))}
  ix.push(i,i+1,i+2)
  if(a.length===4)ix.push(i,i+2,i+3)
 }
 function box(x,y,z,w,h,d,k,tilt=0){
  const start=p.length/3,C=Math.cos(tilt),S=Math.sin(tilt)
  const a=cube.attributes.position.array,b=cube.index.array
  for(let i=0;i<a.length;i+=3){
   const r=a[i+1]*h,t=a[i+2]*d
   p.push(x+a[i]*w,y+r*C-t*S,z+t*C+r*S);c.push(...col(k))
  }
  for(let i=0;i<b.length;i++)ix.push(start+b[i])
 }
 function round(x,y,z,r,h,k,taper=1,n=10){
  const at=(i,t)=>[x+r*(t?taper:1)*Math.cos(2*Math.PI*i/n),y+h*t,z+r*(t?taper:1)*Math.sin(2*Math.PI*i/n)]
  for(let j=0;j<n;j++){
   face(k,at(j,0),at(j,1),at(j+1,1),at(j+1,0))
   face(k,[x,y+h,z],at(j+1,1),at(j,1))
  }
 }
 const timber=0x614232,stone=0x7b786c,beam=0x453732
 function home(x,z,y,w,d,H,warm){
  const front=z+d/2,end=x+w/2,cap=y+H
  const plaster=warm?0xf5e6cb:0xf3efdf,frame=warm?0x995332:0x664836
  const over=.25,pitch=warm?.51:.56,span=d/2+over,ridge=cap+pitch*d/2
  const shade=warm?0x574e48:0x474e50
  // The rear of the lower storey is a retaining wall. Leave it without openings.
  const base=J.height(end,front+.34)-.8
  box(x,(y+base)/2,z+.14,w+.10,y-base,d+.40,stone)
  box(x,y-.07,z+.14,w+.20,.14,d+.48,0xb2aa94)
  for(let k=1;k<=6;k++){
   const yy=y-.12-.213*k
   if(yy<=base)continue
   for(let i=0;i<7;i++){
    const a=x-w/2+(i+.5)*w/7
    if(J.height(a,front+.35)<yy+.16)
     box(a,yy,front+.343,w/7-.021,.19,.024,[0x888574,0xa39b85,0x908d80,0x817f71][(i*5+k)%4])
   }
  }
  box(x,y+H/2,z,w,H,d,plaster)
  box(x,y+.13,z,w+.025,.26,d+.026,0x817966)
  for(const s of [-1,1]){
   const a=x+s*w/2
   face(plaster,[a,cap,z-d/2],[a,ridge,z],[a,cap,front])
   box(a-s*.05,y+H/2,front+.021,.09,H,.058,frame)
   for(const q of [-.52,.52])box(a,y+H-.21,z+q,.10,.095,.15,timber)
  }
  for(const s of [-1,1]){
   const slant=s*Math.atan(pitch),length=span*Math.hypot(1,pitch)
   const h=ridge-pitch*span/2
   box(x,h,z+s*span/2,w+.44,.136,length,shade,slant)
   for(let i=0;i<32;i++){
    const a=x+(i-15.5)*(w+.4)/32
    const t=[0x686960,0x525858,0x5b5d5a,0x696a65,0x505355][(i*7+3)%5]
    box(a,h+.072,z+s*(span/2+.031),.057,.049,length+.012,t,slant)
   }
   box(x,cap-.158,z+s*(span-.022),w+.45,.12,.081,beam)
   for(const f of [-1,1])box(x+f*(w/2+.179),h-.083,z+s*span/2,.089,.133,length,timber,slant)
   for(let i=0;i<14;i++)box(x+(i-6.5)*(w-.16)/13,cap-.198,z+s*(d/2+.097),.058,.096,.212,frame)
  }
  box(x,ridge+.09,z,w+.52,.13,.22,shade)
  box(x,ridge+.17,z,w+.54,.062,.143,0x77766b)
  for(const s of [-1,1])box(x+s*(w/2+.202),ridge+.154,z,.13,.212,.224,shade)
  function opening(a,b,width,height,side=false,door=false,lit=false){
   const set=(u,v,d,w,h,t,k)=>side?box(end+d,b+v,a+u,t,h,w,k):box(a+u,b+v,front+d,w,h,t,k)
   set(0,0,.011,width+.116,height+.117,.051,beam)
   set(0,0,.043,width,height,.023,door?0x875432:lit?0xc8a676:0x425b5d)
   for(const s of [-1,1])set(width*.47*s,0,.062,.046,height+.031,.058,frame)
   set(0,0,.072,.046,height,.052,timber)
   set(0,height*.22,.07,width,.048,.048,timber)
   if(door){
    for(const s of [-1,1]){
     set(s*width*.222,.27,.065,width*.346,.61,.024,lit?0xceac77:0x334f4e)
     set(.092*s,-.046,.107,.033,.132,.059,0xdeb56d)
     set(s*width*.222,-.45,.068,width*.35,.47,.04,timber)
    }
   }else{
    set(0,-height*.5-.041,.068,width+.19,.08,.17,stone)
    for(const s of [-1,1])set(s*width*.23,0,.062,.022,height,.04,frame)
   }
  }
  for(let i=0;i<3;i++){
   const a=x+(i-1)*w*.31
   opening(a,y+H-.995,.815,.986,false,false,i===1&&warm)
   if(i===1)opening(a,y+.897,.85,1.75,false,true,true)
   else opening(a,y+1.104,.78,.93)
  }
  opening(z+.135,y+H-1.03,.82,.939,true)
  opening(z,y+H+.167,.453,.229,true)
  box(x,y+1.996,front+.085,w+.22,.124,.409,shade,.16)
  box(x,y+1.928,front+.263,w+.21,.07,.084,frame)
  if(warm){
   box(x,y+2.094,front+.179,w-.21,.094,.522,stone)
   box(x,y+2.63,front+.402,w-.23,.064,.061,timber)
   for(let i=0;i<16;i++)box(x+(i-7.5)*(w-.29)/15,y+2.365,front+.401,.038,.491,.041,timber)
   for(const s of [-1,1])box(x+s*(w/2-.141),y+2.63,front+.202,.046,.061,.403,timber)
  }
  for(const s of [-1,1]){
   const u=x+.65*s
   if(s===1||warm){
    round(u,y+1.473,front+.17,.093,.213,0xaf4228,1.08)
    round(u,y+1.682,front+.17,.039,.237,timber)
    round(u,y+1.428,front+.17,.046,.054,0xe9af45)
   }
   // Bamboo sorting baskets and the spring harvest dry on the doorstep.
   const a=x+1.28*s
   round(a,y,front+.21,.114,.193,0xb08a4b,1.34)
   round(a,y+.193,front+.21,.16,.04,0xe2b972)
   round(a,y+.232,front+.21,.131,.023,0x648437)
  }
  // A short lateral flight cuts across the grade; stepping straight
  // downslope here would leave the bottom tread high above the soil.
  const near=front+.361,far=front+.982,mid=(near+far)/2
  for(let i=0;i<=7;i++){
   const ax=i===0?x+.207:x-.316-(i-.5)*.234
   const span=i===0?1.05:.234
   const h=y-.022-Math.min(i,6)*.143,low=Math.min(...[-1,0,1].map(t=>J.height(ax+t*span/2,far)))-.095
   box(ax,(low+h)/2,mid,span,h-low,far-near+.016,0x878476)
   box(ax,h-.048,mid,span+.016,.099,far-near+.025,0xbdb7a3)
   if(i===0){
    for(let k=0;k<10;k++){
     const yy=h-.19-.219*k
     if(yy<low+.08)break
     box(ax,yy,far+.014,span,.191,.026,[0x918f80,0xa49d89,0x7d7e73][k%3])
    }
    for(const ax2 of [ax-.47,ax+.47])box(ax2,h+.298,far-.032,.058,.605,.064,timber)
    box(ax,h+.607,far-.032,1.057,.054,.071,timber)
    box(ax+.47,h+.607,mid,.054,.054,.602,timber)
    box(ax+.47,h+.298,near+.028,.058,.605,.064,timber)
   }
  }

  // Return down the slope from the landing. Each slab has a separate 
  // footing that follows the terrain while the walking surface stays level.
  const count=warm?9:10,side=x-1.728
  const run=warm?1.191:1.411,offset=warm?.615:.814
  const drop=warm?1.755:1.931
  for(let i=0;i<count;i++){
   const t=(i+.5)/count,xx=side+offset*t,zz=far+run*t
   const depth=run/count,width=.558,ht=y-.88-drop*(i+1)/count
   const base=Math.min(...[-1,0,1].map(q=>J.height(xx+q*width/2,zz+depth/2)))-.075
   if(ht<base)continue
   box(xx,(base+ht)/2,zz,width,ht-base,depth+.006,0x857f72)
   box(xx,ht-.026,zz,width+.044,.058,depth+.004,[0xbbb59f,0xc5bca6,0xb7ae98][i%3])
  }
  if(warm){
   // Follow the oblique verge around the curve. Leave its drain exposed.
   const course=(l,r,k)=>{
    const [x0,y0,z0]=l,[x1,y1,z1]=r
    const a=[x0,1.695,far+run],b=[x1,1.695,far+run]
    const A=[x0,1.39,far+run],D=[x1,1.27,far+run]
    const L=[x0,y0-.13,z0],R=[x1,y1-.13,z1]
    face(k,a,l,r,b)
    face(0x857f72,l,L,R,r)
    face(0x857f72,a,A,L,l)
    face(0x857f72,b,r,R,D)
   }
   course([9.751,1.683,-11.353],[9.997,1.607,-11.249],0xbdb7a3)
   course([9.997,1.607,-11.249],[10.262,1.517,-11.149],0xb7ae98)
  }
  // A pair of tea jars and a short run of ferns at the foot of the stone wall.
  function jar(dx,dz,r,k){
   const a=x+dx,b=front+dz,soil=J.height(a,b),lip=soil+r*1.76
   round(a,soil-r*.45,b,r*.66,r*1.57,k,1.46)
   round(a,soil+r*1.12,b,r*.96,r*.64,k,.72)
   round(a,lip,b,r*.78,r*.154,0x6b4736,1.1)
   round(a,lip+r*.14,b,r*.85,r*.21,0x664330,.32)
  }
  jar(.981,.596,.174,0x70452f)
  jar(1.32,.61,.127,0x4e665d)
  for(let i=0;i<16;i++){
   const a=x+(i<9?1.46+.07*(i-9):-.757-.042*(i-9)),b=front+1.124+.107*Math.sin(7.62*i),h=J.height(a,b)
   const r=.131+.042*Math.sin(i*13.7)
   round(a,h-.158,b,r*.81,.194+r*.44,[0x637d40,0x788f44,0x729149][i%3],1.228,7)
   round(a,h+.032+r*.44,b,r*.997,r*.741,[0x819a4d,0x99a855,0x8ea34a][i%3],.58,7)
   if(i%3===1)round(a,h+.028+r*1.185,b,.043,.044,0xffc66a,.54,6)
  }

 }
 home(11.14,-14.73,4.47,3.98,2.34,4.12,true)
 home(15.89,-14.04,2.94,4.08,2.33,3.92,false)
 cube.dispose()
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(p,3))
 g.setAttribute('color',new T.Uint8BufferAttribute(c,3,true))
 g.setAttribute('teaKind',new T.Uint8BufferAttribute(tags,1))
 g.setIndex(ix);g.computeVertexNormals();g.computeBoundingSphere();g.computeBoundingBox()
 const m=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
 B.Climate?.accent?.(m)
 if(B.Climate?.uniforms){
  const shade=m.onBeforeCompile
  m.onBeforeCompile=function(s,renderer){
   shade.call(this,s,renderer)
   s.vertexShader='attribute float teaKind; varying float teaSurface;\n'+s.vertexShader.replace(
    '#include <begin_vertex>','#include <begin_vertex>\n teaSurface=teaKind;')
   s.fragmentShader=fabric+s.fragmentShader
    .replace('#include <color_fragment>','#include <color_fragment>\n'+southernWall)
    .replace('#include <lights_fragment_end>','#include <lights_fragment_end>\n reflectedLight.indirectDiffuse*=1.-contact;')
    .replace('#include <opaque_fragment>',sillLight+'\n#include <opaque_fragment>')
  }
  m.customProgramCacheKey=()=>'tea-hamlet-windows-v2'
 }
 const house=new T.Mesh(g,m)
 house.name=g.name='茶山人家 · 粉墙黛瓦与晒青竹匾'
 house.castShadow=house.receiveShadow=true
 root.add(house)
 view?.relight?.()
 return root
}
B.TeaHamlet={init,get root(){return root}}
})()
