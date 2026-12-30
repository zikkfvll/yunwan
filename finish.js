/* 云湾 · 建筑表面。The two static projections are baked on the fitted Blender
 * meshes independently for each LOD. Keep raised parts, signs and shadow depth live.
 * Install once on the body in Models.make, after assigning customDepthMaterial. */
(()=>{
'use strict'
const T=window.THREE,B=window.Bay
if(!T||!B)return
const mode=B.params?.get('finish'),bundle=new Map(),waiting=new Map(),applied=new WeakSet()
const faults=new Map(),catalog=new Map((B.plan?.blocks||[]).map(b=>[b.id,b]))
const knobs=new T.Vector4(1,1,1,1)
const variants={A1:1,H3:2,B1:3,B2:4,B4:5,X1:6,B3:7,A3:8,X2:9,H5:10,H1:11,H2:11,X3:11,X4:12,X7:13,A2:14,A4:15,H7:16,X5:17}
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n))
function lite(){
 if(mode==='lite')return true
 if(mode==='1')return false
 return B.settings?.quality==='low'||B.settings?.quality==='auto'&&B.View?.quality===0
}
function set(values={}){
 for(const [index,key] of ['ao','detail','glass','color'].entries()){
  if(Number.isFinite(values[key]))knobs.setComponent(index,clamp(values[key],0,1.6))
 }
 return {ao:knobs.x,detail:knobs.y,glass:knobs.z,color:knobs.w}
}
// GPU data are linear, never sRGB. With R8 the entire set of 36 AO maps plus
// levels stays under 10 MiB, and only buildings already streamed in get textures.
function texture(bytes,w,h,repeat=false){
 const tex=new T.DataTexture(bytes,w,h,repeat?T.RGBAFormat:T.RedFormat)
 tex.unpackAlignment=1
 if(repeat)tex.wrapS=tex.wrapT=T.RepeatWrapping
 tex.minFilter=T.LinearMipmapLinearFilter
 tex.magFilter=T.LinearFilter
 tex.generateMipmaps=true
 tex.needsUpdate=true
 return tex
}
let grain,blank
function receive(data){
 for(const key of Object.keys(data))bundle.set(key,data[key])
}
async function unpack(raw){
 if(typeof DecompressionStream!=='undefined'){
  try{
   const stream=new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))
   return new Uint8Array(await new Response(stream).arrayBuffer())
  }catch{}
 }
 // The site's existing fallback is optional. Missing finish data leaves the original AO.
 if(window.fflate?.gunzipSync)return window.fflate.gunzipSync(raw)
 throw Error('gzip unavailable')
}
function load(key,b){
 if(waiting.has(key))return waiting.get(key)
 const p=(async()=>{
  if(!bundle.has(key))await B.load('assets/finish/'+(b?key[0]:'grain')+'.js')
  const row=bundle.get(key)
  if(!row)throw Error('missing map')
  const [w,h]=row
  if(b){
   const match=[...b.fit,b.h,b.yaw?-1:1]
   if(!match.every((n,i)=>Math.abs(n-row[3][i])<.0001))throw Error('fit changed')
  }
  const bytes=await unpack(B.bytes(row[row.length-1]))
  if(bytes.length!==w*h*(b?1:4))throw Error('invalid map length')
  bundle.delete(key)
  const map=texture(bytes,w,h,!b)
  map.name='Bay.Finish/'+key
  return {map,frame:row[2]}
 })().catch(error=>{faults.set(key,String(error));return null})
 waiting.set(key,p)
 return p
}
function resources(asset,b){
 if(!blank)blank=texture(new Uint8Array([210]),1,1)
 if(!grain){
  grain={value:texture(new Uint8Array([128,128,128,0]),1,1,true)}
  load('grain').then(x=>{if(x){grain.value.dispose();grain.value=x.map}})
 }
 const variant=variants[b.id]||0
 const recipe=new T.Vector4(b.yaw?-1:1,variant,(b.x*.337+b.z*.473)%1,b.h)
 const frame=new T.Vector4(0,0,.5,.5),matte={value:blank},present={value:0}
 // The reduced GLBs keep the original node name. Resolve the catalog entry by geometry.
 const far=b.id+'-d'
 const key=b.far&&B.Models?.loaded?.get(far)?.geometry===asset.geometry?far:asset.key
 load(key,b).then(x=>{
  if(!x)return
  frame.fromArray(x.frame);matte.value=x.map;present.value=1
  B.Models?.stageTexture?.(x.map)
 })
 return {
  yfGrain:grain,yfMatte:matte,yfFrame:{value:frame},yfPresent:present,yfDistant:{value:key===far?1:0},
  yfRecipe:{value:recipe},yfTune:{value:knobs},yfLite:{get value(){return lite()?1:0}}
 }
}
// Pack the two atlas coordinates into the spare components of the local frame.
// The projection uses the same 36° azimuth and 34° elevation as World. Its origin
// is the object, so walking, resizing and assembly never slide grain over a face.
const shared=`
 varying vec4 yfPoint,yfFace;
 uniform vec4 yfRecipe;
 uniform float yfDistant;
`
const vertex=`
 vec3 yfObj=position*vec3(yfRecipe.x,1.,yfRecipe.x);
 vec2 yfUv=vec2(dot(yfObj,vec3(.809016994,0.,-.587785252)),
                dot(yfObj,vec3(-.328685342,.829037573,-.452396562)));
 yfUv=yfUv*yfFrame.xy+yfFrame.zw;
 yfPoint=vec4(position,yfUv.x);
 yfFace=vec4(abs(normal),yfUv.y);
 // A few paints in the approved designs predate the shared surface palette.
 // Classify these per vertex without touching GLB bytes or the animation stages.
 float yfModel=yfRecipe.y;
 vec3 yfDye=floor(bayTint*255.+.5);
 // Every triangle has a single original paint and flat normal. Avoid selecting
 // families from vertex height: a tall panel would interpolate through unrelated IDs.
 if(finish.x<.5){
  if(yfModel==2.){
   if(bayTint.b>bayTint.g && bayTint.r<.32)bayKind=2.;
   else if(bayTint.r>bayTint.g*1.47 && bayTint.g<.49)bayKind=13.;
  }
  if(yfModel==4. && all(equal(yfDye,vec3(182.,83.,49.))))bayKind=1.;
  if(yfModel==7.){
   if(all(equal(yfDye,vec3(66.,108.,112.))))bayKind=11.;
   if(all(equal(yfDye,vec3(129.,91.,63.))))bayKind=4.;
  }
  if(yfModel==6. && all(equal(yfDye,vec3(152.,169.,164.))))bayKind=11.;
  if(yfModel==9. && abs(normal.y)>.75 && all(equal(yfDye,vec3(64.,82.,98.))))bayKind=11.;
  if(yfModel==5. && all(equal(yfDye,vec3(121.,120.,108.))))bayKind=12.;
  if(yfModel==13. && all(equal(yfDye,vec3(180.,172.,146.))))bayKind=12.;
  if(yfModel==14. && abs(normal.y)>.7 && (yfDye.r==203.||yfDye.r==53.))bayKind=14.;
  if(yfModel==15. && all(equal(yfDye,vec3(64.,103.,92.))))bayKind=11.;
  if(yfModel==16. && (yfDye.r==172.||yfDye.r==211.))bayKind=4.;
  if(yfModel==17. && all(equal(yfDye,vec3(163.,106.,68.))))bayKind=4.;
 }else if(finish.x==3.){
  if(yfModel==5. && all(equal(yfDye,vec3(61.,83.,81.))))bayKind=6.;
  if(yfModel==4. && all(equal(yfDye,vec3(55.,103.,113.))))bayKind=11.;
  if(yfModel==11. && abs(normal.y)>.9 && all(equal(yfDye,vec3(49.,98.,87.))))bayKind=11.;
 }else if(finish.x==6.){
  if(yfModel==3. && abs(normal.y)<.05 && yfDye.r==82.)bayKind=10.;
  if(yfModel==8. && all(equal(yfDye,vec3(66.,86.,82.))))bayKind=11.;
 }
 // Recover the cap-tile grid from the approved profiles, including the narrowing
 // at the hip. The coarse mesh discards physical ribs, so the two detail levels
 // share these coordinates. Reuse the horizontal normal slots only on tile faces.
 if(bayKind==13. && yfDistant>.5){
  // The long roof of H3 is four mitred wings. The original red glaze remains.
  vec2 q=position.xz/vec2(.911,.906);
  bool lateral=abs(normal.x)>abs(normal.z);
  float run=lateral?15.374-abs(q.x):14.638-abs(q.y);
  yfFace.xz=abs(normal.y)>.83?vec2((lateral?q.y:q.x)/.212,run/.325+.08):vec2(.41);
 }
 if(bayKind==6.){
  vec2 q=position.xz;
  float height=position.y/yfRecipe.w;
  vec3 roof=vec3(0.);
  if(yfModel==1.){q.x/=1.19;roof=vec3(10.56,6.39,0.);}
  if(yfModel==3.){
   if(q.y>0.){q.y-=3.68;roof=vec3(5.827,4.25,.016);}
   else{q.y+=4.252;roof=vec3(13.33,3.212,0.);}
  }
  if(yfModel==5.){
   q/=.955;
   roof=height>.737?vec3(16.719,11.655,.596):vec3(18.69,13.68,.251);
  }
  if(yfModel==12.)roof=vec3(7.717,5.283,0.);
  if(yfModel==13.){
   q/=.923;
   if(yfDye.r==53.){q.x=abs(q.x)-9.747;roof=vec3(4.437,8.283,.31);}
   else if(height>.852)roof=vec3(12.389*1.178,8.931*1.15,.676);
   else if(height>.696)roof=vec3(13.736*1.178,9.836*1.15,.386);
   else if(height>.54)roof=vec3(15.416*1.178,10.672*1.15,.386);
   else if(height>.38)roof=vec3(17.552*1.178,11.75*1.15,.386);
   else roof=vec3(19.662*1.178,12.82*1.15,.386);
  }
  yfFace.xz=vec2(.41);
  if(roof.x>.1){
   float t=2.*abs(q.y)/roof.y;
   float x=q.x/(roof.x*(1.-roof.z*(1.-t)))+.5;
   yfFace.xz=vec2(x*(min(76.,floor(roof.x/.21+.5))-1.),t*max(4.,floor(roof.y/.58)));
  }
 }
`
const surface=`
 uniform sampler2D yfGrain,yfMatte;
 uniform vec4 yfTune;
 uniform float yfPresent,yfLite,raising;
 // Use an analytic footprint on sheet folds. Small repeats are filtered by mipmaps.
 float yfBand(float t,float halfWidth,float aa){
  return 1.-smoothstep(halfWidth-aa,halfWidth+aa,abs(fract(t+.5)-.5));
 }
 // The world normal has its sign, unlike the unsigned texture basis. In
 // particular the underside of a roof sees the ground and stays dry.
 vec3 yfSurface(vec3 paint,float kind,vec3 face,out vec3 sheen,out vec3 key){
  sheen=vec3(0.);key=vec3(0.);
  vec3 p=yfPoint.xyz,n=yfFace.xyz;
  float up=n.y,side=step(n.z,n.x);
  float top=max(0.,face.y),skyLight=1.;
  #ifdef YUN_CLIMATE
   skyLight=1.-.907*ycSky.x;
  #endif
  vec2 front=vec2(mix(p.x,-p.z,side),p.y);
  vec2 plane=up>.626?p.xz:front;
  float y=p.y/max(yfRecipe.w,.1);
  bool brick=kind==1.||kind==10.||kind==12.;
  // Bed joints wrap the corner. Timber is sawn along the posts or deck boards.
  vec2 st=plane*vec2(.35,.391);
  if(brick)st=vec2(p.x+p.z,p.y)*vec2(.3106,.3698);
  if(kind==12.)st=vec2(p.x+p.z,p.y)*vec2(.129,.163);
  if(kind==4.)st=(up>.6?p.xz:front.yx)*vec2(.232,.649);
  if(kind==6.||kind==13.)st=p.xz*vec2(.271,.42);
  if(kind==11.)st=plane*vec2(.087,.528);
  vec4 finishTex=texture2D(yfGrain,st+vec2(yfRecipe.z,.0));
  float lightmap=texture2D(yfMatte,vec2(yfPoint.w,yfFace.w)).r;
  float coarse=finishTex.b-.50;
  if(yfLite<.5)coarse=texture2D(yfGrain,plane*vec2(.087,.102)+yfRecipe.z).b-.5;
  // Never project the completed facade onto an exposed interior during construction.
  float aligned=smoothstep(.9990,.99994,dot(bayEye,vec3(.487296059,.559192903,.670705485)));
  float ready=yfPresent*aligned*smoothstep(.864,.997,raising);
  float detail=yfTune.y*mix(1.,.78,yfLite);
  float weather=finishTex.b-.499;
  float foot=(1.-smoothstep(.005,.54+coarse*.31,p.y))*(1.-.69*up);
  float occluded=mix((1.-bayAO)*.62,(.82353-lightmap)*1.12+.058*(1.-bayAO),ready);
  float shade=clamp(1.055-yfTune.x*(occluded+.235*foot),.29,1.26);
  float shelter=clamp(shade*shade,.12,1.);
  float sheetCoord=yfRecipe.y==4.?p.z*1.49:p.x*1.32;
  if(yfRecipe.y==6.)sheetCoord=p.x*.875;
  if(yfRecipe.y==11.)sheetCoord=p.x*1.078;
  if(kind==14.)sheetCoord=p.x*2.893;
  if(kind==4.)sheetCoord=front.x*2.39;
  float overlap=p.z*.414;
  float lapAA=clamp(.62*fwidth(overlap),.002,.39);
  float aa=clamp(.58*fwidth(sheetCoord),.003,.38);
  vec2 tileAA=clamp(.53*fwidth(yfFace.xz),vec2(.002),vec2(.47));
  float phase=dot(p,vec3(.153,-.109,-.169))+yfRecipe.z;
  float glassAA=clamp(fwidth(phase)*.55,.002,.06);
  #ifdef YUN_CLIMATE
   vec2 bayAA=clamp(fwidth(yfBay.yz)*.625,vec2(.008),vec2(.32));
  #endif
  // Common palette grade in linear space. Pale signs are separate unmodified meshes.
  float grey=dot(paint,vec3(.2126,.7152,.0722));
  paint=max(vec3(.001),paint+(paint-grey)*(.081*yfTune.w));
  vec3 bounce=mix(vec3(.95,1.004,1.055),vec3(1.041,1.006,.972),clamp(.28+up*.62+y*.23,0.,1.));
  paint*=mix(vec3(1.),bounce,yfTune.w);
  if(brick){
   float joint=finishTex.a;
   float body=finishTex.r-.485;
   vec3 lime=kind==10.?vec3(.245,.251,.219):vec3(.423,.205,.126);
   if(kind==12.){lime=paint*.45;body*=.57;}
   paint*=1.+detail*(1.24*body+.28*coarse+.12*weather);
   paint=mix(paint,lime,clamp(joint*detail*.56,0.,.85));
   // Porous mortar and plinths hold moisture longer than fired faces.
   #ifdef YUN_CLIMATE
    paint*=1.-ycRain.y*(.156*joint+.21*foot)*(1.-.7*up);
   #endif
   paint*=mix(vec3(1.),vec3(.88,.819,.735),foot);
  }else if(kind==2.||kind==9.){
   // The winter garden already has an interior transmission matte.
   float clearPane=step(8.5,kind);
   float pane=mix(.69,lightmap,ready);
   float view=clamp((pane-.26)*1.66,0.,1.);
   vec3 glass=mix(paint*.67,vec3(.048,.129,.15),.34);
   if(clearPane>.5){
    glass=mix(vec3(.018,.058,.067),vec3(.173,.385,.349),view);
    glass+=vec3(.055,.105,.117)*up;
    float room=smoothstep(.826,.965,pane);
    sheen+=vec3(.56,.404,.19)*room*ready;
   }
   float within=clamp(.32+pane*.93,.39,1.);
   glass*=mix(.81,1.13,clamp(.31+.44*y+.37*up+.082*side,0.,1.));
   glass*=1.+.30*coarse*detail;
   float sky=yfBand(phase+.003,.216,.168+glassAA);
   float gloss=.018+.049*sky;
   float roomLight=1.;
   #ifdef YUN_CLIMATE
    vec3 reflection=reflect(-bayEye,face);
    float grazing=clamp(1.-dot(face,bayEye),0.,1.);
    float fresnel=grazing*grazing;fresnel*=fresnel*grazing;
    vec3 street=vec3(0.);
    float openView=1.;
    float ycRoom=yfBay.x;
    vec2 uv=yfBay.yz;
    float variation=fract(ycRoom*7.612);
    float circuit=smoothstep(.15,.28,ycRoom);
    float lamp=(.045+circuit*mix(.27,.91,variation))*(.965-.49*up);
    vec3 paperLight=mix(vec3(1.,.463,.194),vec3(.998,.79,.512),ycRoom);
    if(ycRoom>.941)paperLight=vec3(.556,.759,.849);
    if(clearPane<.5&&up<.38){
     // A recessed reveal receives less skylight near the lintel and jambs.
     float u=uv.x,v=uv.y;
     float jamb=min(u,1.-u);
     float inset=.47+.53*smoothstep(-.01,.105,jamb);
     float header=1.-.54*smoothstep(.72,1.01,v);
     float sill=smoothstep(-.018,.118,v);
     float reveal=header*(.59+.41*sill)*inset;
     float openSky=smoothstep(.14,.89,v+.17*coarse);
     glass*=vec3(.68,.72,.79)*(.84+.35*openSky);
     // At this elevation an upright pane reflects down towards the street.
     // Sample the surveyed sky obstruction halfway along that ray and at its
     // foot. It belongs to the world, not to the UVs of each window bay.
     if(yfLite<.5&&yfDistant<.5&&reflection.y<-.19){
      vec3 span=reflection*min(44.,max(0.,bayWorld.y)/-reflection.y);
      vec3 mid=bayWorld+.54*span,ground=bayWorld+span;
      float canopy=textureLod(ycCanopy,vec3(ycUV(mid.xz),mid.y/12.),0.).r;
      float cover=textureLod(ycCanopy,vec3(ycUV(ground.xz),.046),0.).r;
      openView=1.-.84*smoothstep(.055,.632,max(canopy,.84*cover));
      if(ycSky.y>.002){
       vec4 passing=ycPassing(ground);
       float pool=textureLod(ycDiffusers,vec3(ycUV(ground.xz),.043),0.).a;
       street=(vec3(1.,.601,.26)*(.14*pool*(1.-passing.r))+
          vec3(.23,.176,.116)*passing.g+vec3(.156,.009,.002)*passing.b)*ycSky.y;
      }
     }
     // The long sawtooth roof and curved atrium take broad reflections.
     // Classroom drapes only fit rectilinear, occupied rooms.
     float curtain=0.,objects=0.,foldLight=0.,ledge=0.;
     bool occupied=yfRecipe.y==2.||yfRecipe.y==6.||yfRecipe.y==9.||yfRecipe.y==0.;
     if(occupied){
      float edge=mix(u,1.-u,step(.5,variation));
      float draw=fract(ycRoom*13.51);
      float split=.085+.286*draw+.19*(v-.53)*(v-.53);
      float cloth=(1.-smoothstep(split-bayAA.x,split+bayAA.x,edge))*step(.34,ycRoom);
      float fold=abs(fract((edge-split)*10.4+coarse*.06)-.5)*2.;
      float shadeEnd=.48+.33*draw;
      float roll=step(.71,variation)*smoothstep(shadeEnd-bayAA.y,shadeEnd+bayAA.y,v);
      foldLight=(fold-.5)*(1.-smoothstep(.027,.065,bayAA.x))*cloth*(1.-roll);
      curtain=max(roll*.9,cloth*.85)+.39*foldLight;
      if(yfLite<.5&&yfDistant<.5){
       // The weighted bar ends the blind. Diffuse daylight can pass the
       // cloth above it, but the hem and small objects are opaque.
       float hem=step(.71,variation)*(1.-smoothstep(.013,.017+bayAA.y,abs(v-shadeEnd)));
       // One sill per room. A few have a leaning folder against a short
       // run of books. Filter vertical edges as well as tops, before the
       // room dissolves into a single warm reflection at long range.
       float shelf=.052+.066*fract(8.73*ycRoom);
       float ink=1.-smoothstep(shelf-bayAA.y,shelf+bayAA.y,v);
       float book=0.;
       float desk=fract(ycRoom*23.714);
       if(desk>.668){
        float at=edge-(.387+.346*fract(9.275*ycRoom));
        float y=v-shelf;
        float w=.038+.043*draw;
        vec3 x=vec3(at,at-w*1.15,at+w*1.03+.203*y);
        vec3 top=vec3(.116+.072*draw,.086+.044*variation,.142+.063*variation);
        vec3 strip=1.-smoothstep(w*vec3(.48,.67,.411)-bayAA.x,
          w*vec3(.48,.67,.411)+bayAA.x,abs(x));
        vec3 shape=strip*(1.-smoothstep(top-bayAA.y,top+bayAA.y,vec3(y)));
        book=max(max(shape.x,shape.y),shape.z*step(.79,desk));
       }
       float fine=1.-smoothstep(.042,.103,max(bayAA.x,bayAA.y));
       objects=max(.83*hem,max(.83*ink,.88*book))*fine;
       ledge=(1.-smoothstep(.008,.013+bayAA.y,abs(v-shelf)))*(1.-book)*fine;
      }
     }else{
      // Soft internal transom shadows continue around the rounded corner.
      float rail=1.-smoothstep(.012,.026+bayAA.y,abs(v-.235));
      objects=.36*(1.-smoothstep(.10,.35,v))+.38*rail;
     }
     float pool=clamp(1.-1.8*(u-.52)*(u-.52)-1.27*(v-.51)*(v-.51),0.,1.);
     roomLight=reveal*(.54+.72*pool)*(1.-.44*curtain)*(1.-.76*objects);
     // Cloth catches a warm bounce by day. The outside glass still reflects
     // the overcast sky, even in an unlit classroom.
     vec3 fabric=mix(vec3(.297,.346,.345),vec3(.411,.348,.235),variation);
     glass=mix(glass,fabric,curtain*.62*(1.-ycSky.x));
     glass*=reveal*(1.-.64*objects);
     sheen+=reveal*skyLight*(fabric*max(0.,.101*curtain+.096*foldLight)+vec3(.099,.081,.058)*ledge);
     // A closed blind is behind the reflection. Past the frame a bright
     // street returns more light than a covered passage or a dense tree.
     gloss=max(.003,.034+.081*openSky+.024*coarse+.021*variation)*reveal;
     gloss*=(.86+.42*y)*(.31+.97*openView)*(.86+7.3*fresnel);
     street*=reveal*(.51+.49*openView);
     if(!occupied)gloss*=1.28;
     sheen+=vec3(.112,.071,.035)*roomLight*(.05+.36*circuit*variation)*(1.-ycSky.x);
    }else{
     float stroke=yfBand(phase,.063,.028+glassAA);
     float glint=yfBand(phase-.102,.011,.007+glassAA);
     gloss=(.014+sky*.056+stroke*.077+glint*.072)*(.80+.34*up+.175*side);
     if(clearPane>.5)lamp=(.084+smoothstep(.09,.24,ycRoom)*mix(.18,.817,variation))*(.933-.39*up);
    }
    sheen+=mix(vec3(.51,.674,.614),vec3(.61,.9,1.),openView)*gloss*within;
    sheen*=1.-ycSky.x*.844;
    sheen+=street*within;
    sheen+=paperLight*ycSky.y*lamp*roomLight*(.75+.25*within)*mix(1.,view*view*.82,clearPane);
    sheen+=vec3(1.,.511,.192)*gloss*(1.36*ycSky.z+ycSky.w)*within;
   #else
    sheen+=vec3(.61,.9,1.)*gloss*within;
   #endif
   sheen*=yfTune.z;
   shade=mix(shade,clamp(.67+.47*view,.56,1.14),clearPane*ready);
   paint=glass;
  }else if(kind==4.){
   float board=0.;
   if(yfRecipe.y==17.||yfRecipe.y==16.||yfRecipe.y==7.)board=yfBand(sheetCoord,.014,aa)*(1.-up);
   paint*=1.+detail*((finishTex.g-.48)*.93+.20*coarse-.24*board);
   paint*=mix(vec3(1.),vec3(1.115,.982,.874),.70*yfTune.w);
   paint*=mix(vec3(1.),vec3(.867,.823,.768),foot);
  }else if(kind==6.||kind==13.){
   float crest=0.,valley=0.,course=0.;
   float redTile=step(12.5,kind);
   if(kind==6.||yfDistant>.5){
    vec2 visible=1.-smoothstep(vec2(.175),vec2(.415),tileAA);
    float slope=smoothstep(.1,.55,up);
    crest=yfBand(yfFace.x,.104,tileAA.x)*visible.x*slope;
    valley=yfBand(yfFace.x-.157,.095,tileAA.x)*visible.x*slope;
    course=yfBand(yfFace.z-.08,.045,tileAA.y)*visible.y*slope;
   }
   float ribs=(.12*crest-.194*valley-.212*course)*mix(.54,1.22,yfDistant)*(1.-.28*redTile);
   // The cadence follows the actual hip and taper of the tile field.
   // Fade the fired variation before a row is smaller than a pixel.
   float fired=0.;
   if(kind==6.||yfDistant>.5){
    vec2 tile=floor(yfFace.xz+vec2(.5,-.08));
    fired=(fract(dot(tile,vec2(.61803,.34771))+yfRecipe.z)-.5)*
      (1.-smoothstep(.16,.43,max(tileAA.x,tileAA.y)))*top;
   }
   paint*=1.+detail*(.27*weather+.21*coarse+.133*fired+ribs);
   paint*=mix(vec3(.903,1.047,1.091),vec3(1.085,.987,.927),redTile);
   sheen+=mix(vec3(.012,.023,.034),vec3(.019,.009,.006),redTile)*top*top*
          (.51+.61*crest+clamp(1.7*coarse+.22,0.,.79))*shelter*skyLight;
   key=vec3(.044,.052,.056)*(.68+.74*crest-.24*valley-.29*course)*top;
  }else if(kind==14.){
   float hem=yfBand(sheetCoord,.038,aa);
   paint*=1.+detail*(.10*weather+.21*(finishTex.g-.5)-.151*hem);
  }else if(kind==3.||kind==11.){
   float folded=0.;
   if(kind==11.){
    folded=(yfBand(sheetCoord,.021,aa)-.94*yfBand(sheetCoord-.052,.027,aa))*(1.-smoothstep(.16,.34,aa));
    if(yfRecipe.y==6.||yfRecipe.y==11.){
     folded-=.533*yfBand(overlap,.009,lapAA)*(1.-smoothstep(.11,.26,lapAA));
    }
   }
   float metal=clamp(top*.78+.12*side,.0,1.);
   float brass=step(paint.b*1.4,paint.r);
   paint*=1.+detail*(.27*weather+.21*coarse+.216*folded);
   vec3 alloy=mix(vec3(.017,.035,.044),vec3(.074,.038,.009),brass);
   sheen+=alloy*metal*max(.02,.68+1.72*coarse+.36*folded)*shelter*skyLight;
   key=(mix(vec3(.073,.086,.093),vec3(.127,.079,.032),brass))*(1.+.38*folded);
  }else{
   // Limestone, painted plaster and canvas. Leave tiny coloured props legible.
   float rough=kind==5.?.34:.16;
   paint*=1.+detail*(rough*weather+.23*coarse);
  }
  // A porous plinth takes rain splash and retains a narrow irregular tide
  // mark. Work in fitted metres so a tall tower and a low shop agree at
  // their shared kerb. Do not stain glazing, signs or upward-facing treads.
  if(p.y<.57&&up<.44&&(brick||kind==4.||kind==5.||(kind==0.&&grey>.19))){
   float cap=.116+.13*coarse+.063*weather;
   float base=1.-smoothstep(cap-.062,cap+.071,p.y);
   float splash=1.-smoothstep(.02,.423+.195*coarse,p.y);
   float wet=0.;
   #ifdef YUN_CLIMATE
    wet=ycRain.y;
   #endif
   paint*=1.-detail*(vec3(.157,.136,.102)*base+vec3(.061,.071,.088)*splash+
      vec3(.144,.121,.084)*(wet*splash));
  }
  #ifdef YUN_CLIMATE
   // Traditional timber has separate paper panels and red lanterns. Leave
   // solid wood, plaster, stones and the tile field unlit.
   if(yfRecipe.y==1. && kind==0.){
    vec3 dye=floor(bayRGB*255.+.5);
    if(dye.r==213.||dye.r==217.&&dye.g==152.)
     sheen+=vec3(.705,.327,.088)*ycSky.y*(.69+.23*y);
    if(dye.r==215.&&dye.g==64.||dye.r==238.&&dye.g==83.)
     sheen+=vec3(.854,.099,.012)*ycSky.y;
   }
   if(yfRecipe.y==5.||yfRecipe.y==13.){
    if(kind==0.&&abs(bayRGB.r-.898)<.005&&abs(bayRGB.g-.831)<.005)
     sheen+=vec3(.356,.147,.029)*ycSky.y;
    if(kind==4.&&bayRGB.r>.79)
     sheen+=vec3(.238,.079,.013)*ycSky.y*(1.-.61*up);
   }
   if(kind!=2.&&kind!=9.&&ycRain.y>0.){
    float exposed=ycRain.y*top*top*shelter;
    paint*=1.-exposed*.157;
    sheen+=exposed*vec3(.027,.045,.064)*(.93+coarse)*skyLight;
    key+=vec3(.089,.099,.114)*exposed;
   }
  #endif
  return max(vec3(0.),paint*shade);
 }
`
// Retain the existing crop around the visitor, sRGB conversion and luminous accents.
// Identical leaf response for street trees and planters in the fitted GLBs.
const tint=`
 vec3 yfSheen=vec3(0.),yfKey=vec3(0.);
 float yfKind=floor(bayKind+.5);
 if(yfKind==7.||yfKind==8.){
  if(yfKind==7.)pigment*=vec3(.957,1.032,.951)*(.84+.193*bayAO);
  diffuseColor.rgb*=pigment*(.25+.81*bayAO);
 }else{
  diffuseColor.rgb*=yfSurface(pigment,yfKind,inverseTransformDirection(normal,viewMatrix),yfSheen,yfKey);
 }
`
// Gloss follows the same sun visibility as the diffuse pass. There is no
// second shadow lookup, light or material pass, even under a moving cloud.
const specular=`
 if(ycIncident>.001&&yfKey.r>.0){
  vec3 f=inverseTransformDirection(normal,viewMatrix);
  float nl=max(.0,dot(f,ycSunDir));
  float lobe=max(.0,dot(f,normalize(ycSunDir+bayEye)));
  lobe*=lobe;lobe*=lobe;lobe*=lobe;lobe*=lobe;
  vec3 tintSun=mix(vec3(1.,.941,.811),vec3(1.,.523,.255),max(ycSky.z,ycSky.w));
  yfSheen+=yfKey*tintSun*ycIncident*nl*(.087+.913*lobe);
 }
`
function apply(body,asset){
 const key=asset?.key,b=key&&catalog.get(key.replace(/-d$/,''))
 const m=body?.material
 if(mode==='0'||!b?.fit||!m?.isMeshLambertMaterial||applied.has(m))return false
 const base=m.onBeforeCompile,cacheKey=m.customProgramCacheKey(),uniforms=resources(asset,b)
 B.Climate?.panes(asset.geometry,b.id)
 const start=/float\s+ao\s*=\s*bayAO\s*;[\s\S]*?diffuseColor\.rgb\s*\*=\s*pigment\s*\*\s*\(\.25\s*\+\s*\.81\s*\*\s*ao\)\s*;/
 const project='#include <project_vertex>',opaque='#include <opaque_fragment>',main='void main() {',lambert='#include <lights_lambert_fragment>'
 m.onBeforeCompile=function(s,renderer){
  base.call(this,s,renderer)
  const vs=s.vertexShader,fs=s.fragmentShader
  if(!start.test(fs)||!vs.includes(project)||!fs.includes(opaque)||!fs.includes(main)||!fs.includes(lambert)){
   faults.set(key,'shader anchors changed');return
  }
  Object.assign(s.uniforms,uniforms)
  s.vertexShader=shared+'uniform vec4 yfFrame;\n'+vs.replace(project,vertex+project)
  const direct=fs.includes('float ycIncident')&&fs.includes('uniform vec3 ycSunDir')?specular:''
  s.fragmentShader=shared+fs.replace(main,surface+main).replace(start,'').replace(lambert,tint+lambert)
   .replace(opaque,direct+'outgoingLight+=yfSheen;\n'+opaque)
  if(B.Climate){
   s.vertexShader='attribute vec2 ycPane; varying vec3 yfBay;\n'+s.vertexShader.replace(project,
    'float yfPair=floor(ycPane.y*255.+.5); yfBay=vec3(ycPane.x,floor(yfPair*.0625)/15.,mod(yfPair,16.)/15.);\n'+project)
   s.fragmentShader='varying vec3 yfBay;\n'+s.fragmentShader
  }
 }
 m.customProgramCacheKey=()=>cacheKey+'-bay-finish-5'
 applied.add(m);return true
}
B.Finish={apply,receive,set,lite,faults,ready:()=>Promise.all(waiting.values()).then(()=>faults.size===0)}
})()
