/* A metre-based waterfront. Ground detail shares one baked contact and shoreline field. */
(()=>{
'use strict'
if(!window.THREE)return
const {T,make,V,materials:{sheet,bright}}=ModelKit,{plan,Nav,rng,garden,state,settings}=Bay
const {sin,cos,PI,ceil,floor,max,min,abs,hypot}=Math,half=PI/2,seed=rng(6718);
// Decode the survey as numerical data. In particular, the alpha channel
// measures distance to the kerb and must never premultiply the ground RGB.
const maps=[],pending=[],originals=new Map()
// The maps are numeric fields, including the kerb distance in alpha.
// If the native decoder does not support lossless WebP, use the same
// survey in its original PNG envelope. A file:// entry can load it too.
async function pngField(key){
 const field=key==='field',name=field?'garden':'waterAssets'
 if(!originals.has(name)){
  const original=Bay[name]
  const loaded=Bay.load(field?'garden.js':'assets/water/bay.js').then(()=>{
   const source=Bay[name];Bay[name]=original
   return source
  })
  originals.set(name,loaded)
 }
 const maps=await originals.get(name)
 return maps[key]
}
async function bitmap(payload,type){
 if(typeof createImageBitmap!=='function')return
 try{
  const blob=new Blob([Bay.bytes(payload)],{type})
  return await createImageBitmap(blob,{premultiplyAlpha:'none',colorSpaceConversion:'none',imageOrientation:'none'})
 }catch{}
}
function numericMap(payload,key){
 const texture=new T.Texture()
 maps.push(texture)
 async function read(){
  const webp=payload.startsWith('UklGR')
  texture.image=await bitmap(payload,webp?'image/webp':'image/png')
  if(!texture.image&&webp){
   payload=await pngField(key)
   texture.image=await bitmap(payload,'image/png')
  }
  if(!texture.image)texture.image=await new T.ImageLoader().loadAsync('data:image/png;base64,'+payload)
  texture.needsUpdate=true
 }
 pending.push(read())
 return texture
}
const clock={value:0},field=numericMap(garden.field,'field')
field.flipY=false;field.generateMipmaps=true;field.minFilter=T.LinearMipMapLinearFilter;field.magFilter=T.LinearFilter;
garden.field='';const mats=new Map()
const ink=`
varying vec3 groundPosition;
uniform sampler2D field;
uniform float julian;
float grain(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float fb(vec2 pos){vec2 k=floor(pos),v=fract(pos);v=v*v*(3.-2.*v);return mix(mix(grain(k),grain(k+vec2(1.,0.)),v.x),mix(grain(k+vec2(0.,1.)),grain(k+1.),v.x),v.y);}
float band(float h,float w,float u){return 1.-smoothstep(h,h+w,abs(u));}
`
// The painterly wash, refracted pebbles and ripples share world coordinates.
// All texture channels are numerical data, never sRGB. The image envelope also works on file://.
const datum=-.837
const assets=Bay.waterAssets||{}
const waterObjects=[],litMirrors={value:0}
function lanterns(level=1){
 litMirrors.value=Nav.clamp(+level||0)
 return litMirrors.value
}
const lens={value:new T.Vector4(0,0,1/96,0)},stamp={value:null},leafWake={value:new T.Vector4(-500,-500,0,0)}
const railLine={value:new T.Vector4(0,-500,1,0)},trainArc={value:new T.Vector3(0,1,0)}
const landmarks={value:new T.Vector2()},detail={value:1}
const sunHalf={value:new T.Vector3(0,.767,.641)},mirrorSun={value:new T.Vector4(-.515,.756,.411,1)}
function datumMap(name,tile){
 if(!assets[name])return {value:field}
 const sampler=numericMap(assets[name],name)
 sampler.flipY=false
 if(tile)sampler.wrapS=sampler.wrapT=T.RepeatWrapping
 sampler.magFilter=T.LinearFilter;sampler.minFilter=T.LinearMipmapLinearFilter
 delete assets[name]
 return {value:sampler}
}
const waves=datumMap('spectrum',true),shoal=datumMap('shoal',true),shelf=datumMap('depth',false)
function weatherShader(uniforms){
 const wind=Bay.Currents
 if(!wind?.glsl||!wind.uniforms)return 'vec2 reachWind(vec2 p){return vec2(.57,.351);}\n'
 Object.assign(uniforms,wind.uniforms)
 return wind.glsl+`
  vec2 reachWind(vec2 p){
    return bayMoving>.5?bayAir(vec3(p.x,.16,p.y)).xz:vec2(.57,.351);
  }
 `
}
const tidePars=`
 uniform sampler2D spectrum,shoal,shelf,mirror;
 uniform vec4 frame,leafWake,trail,railLine;
 uniform vec3 trainArc;
 uniform vec3 sunHalf;
 uniform vec2 landmarks;
 uniform float detail,litMirrors;
 // Right and back of the fixed orthographic camera. A small off-axis wind
 // keeps the short wavelets distinct from longer waves refracting into shore.
 const vec2 U=vec2(.809017,-.587785), W=vec2(.587785,.809017);
 float oval(vec2 p,vec2 c,vec2 r){return 1.-smoothstep(.46,1.,length((p-c)/r));}
 float hull(vec2 p,vec2 c,vec2 axis,float size){
   vec2 a=p-c;
   return (length(vec2(dot(a,axis)*.356,dot(a,vec2(-axis.y,axis.x))))-.594*size);
 }
 // The 36° camera faces two of the five apertures on each stone lantern.
 // Their lateral spacing and height come from the tower mesh in street.js.
 float lampImage(vec2 p,vec2 tower){
   vec2 d=p-tower;
   vec2 dw=vec2(abs(dot(d,U))-.2533,dot(d,W)-1.934);
   float cone=dot(dw*vec2(1.9,.76),dw);
   float bulb=length(dw*vec2(1.,.513));
   return .921*(1.-smoothstep(.049,.175,bulb))+.26*exp(-4.8*cone);
 }
 // The stone pagodas and moored boats displace water locally. No world-wide rings.
 float wakes(vec2 p){
   float d=5.;
   if(abs(p.x-11.)<2.&&abs(p.y-70.)<2.)d=length((p-vec2(11.,70.08))*vec2(.79,1.))-.152;
   if(landmarks.x>.5 && p.y>67. && p.x>31. && p.x<76.){
     d=min(length(p-vec2(52.,74.1)),length(p-vec2(56.3,77.03)))-.47;
     d=min(d,length(p-vec2(60.86,74.492))-.47);
     d=min(d,hull(p,vec2(43.8,73.63),vec2(.9171,.3986),1.));
     d=min(d,hull(p,vec2(70.9,74.8),vec2(.9916,-.1296),1.));
     d=min(d,hull(p,vec2(35.8,70.35),vec2(.7385,-.6743),.81));
   }
   if(landmarks.y>.5 && p.y>65. && p.x>160. && p.x<171.)
     d=min(d,hull(p,vec2(165.13,69.84),vec2(.6967,.7174),.98));
   return d;
 }
`
const water=`
 vec2 p=groundPosition.xz;
 vec2 uv=(p+vec2(60.,64.))/vec2(320.,160.);
 vec3 bed=texture2D(shelf,uv).rgb;
 float shore=texture2D(field,uv).g;
 #ifdef YUN_CLIMATE
  // Only the shadowed key penetrates to the bed. A horizon-level sun
  // loses energy at the surface, even on the unshaded side of the pier.
  float sunlight=ycIncident*(.22+.78*smoothstep(.01,.765,ycSunDir.y));
 #else
  float sunlight=smoothstep(.085,.555,reflectedLight.directDiffuse.r);
 #endif
 float creek=oval(p,vec2(23.,58.),vec2(28.,23.));
 float pool=oval(p,vec2(77.,48.78),vec2(25.,10.));
 float lake=oval(p,vec2(57.,76.),vec2(38.,22.));
 float river=oval(p,vec2(156.,40.),vec2(29.,56.));
 // The whole inland basin lies within these dry banks. Boundaries stay on land.
 float westLake=smoothstep(17.,21.,p.x)*(1.-smoothstep(76.,79.,p.x))*smoothstep(-47.,-41.,p.y)*(1.-smoothstep(-4.6,-.6,p.y));
 float autumn=(1.-smoothstep(-14.,17.,p.y))*(1.-westLake);
 float t=julian;
 // A broad warm shallows layer runs into blue water at a rate set by the bed,
 // independent of the narrow wet edge. The bed sampling bends with surface slope.
 vec2 base=vec2(dot(p,U),dot(p,W));
 vec2 wash=texture2D(shoal,p*.0108+vec2(.0017,-.0011)*t).gb-.5;
 float openSea=smoothstep(.25,1.,bed.r+.32*wash.y)*(1.-.65*pool-.41*creek);
 vec2 drift=texture2D(shoal,base*vec2(.019,.027)+vec2(.125,.373)-vec2(.0013,.0038)*t).gb-.5;
 float gust=smoothstep(-.24,.23,wash.x+.87*drift.x-.35*wash.y);
 // The same wind that bends the bamboo is attenuated behind the bridge and
 // trees. Its strength changes the short waves more than the long swell.
 vec2 localWind=detail>.5?reachWind(p):vec2(.57,.351);
 vec2 plume=localWind-vec2(.57,.351);
 float breeze=(.54+.36*openSea)*(.76+.41*gust)*(.866+.198*min(1.56,length(localWind)));
 breeze*=1.-.46*westLake;
 openSea*=1.-.87*westLake;
 float haze=smoothstep(.008,.32,wash.y+.67*drift.y);
 // The creek is sheltered behind the bamboo. Short ripples there travel
 // with the current, while open reaches carry a longer oblique swell.
 vec2 advect=vec2(-.0084,-.0113)*t;
 vec2 swellUV=(base+wash*1.27+drift*.45)*vec2(.031,.038)+advect;
 vec3 swell=texture2D(spectrum,swellUV).rgb;
 vec2 basin=vec2(wash.x*.63+wash.y*.44,wash.y*.22);
 vec2 run=vec2(.924*base.x+.383*base.y,.924*base.y-.383*base.x);
 vec3 wind=texture2D(spectrum,run*vec2(.071,.091)+basin*.065+vec2(.010,-.018)*t-.003*plume).rgb;
 vec3 capillary=vec3(swell.g,wind.r,wind.b);
 if(detail>.5){
   vec2 fine=vec2(base.x-.145*base.y,base.y+.145*base.x);
   capillary=texture2D(spectrum,fine*vec2(.107,.187)-advect*.83+basin*.039-.006*plume).rgb;
 }
 vec2 slope=((swell.rg-.5)*.79+(wind.rg-.5)*.61+(capillary.rg-.5)*.316)*breeze;
 #ifdef YUN_CLIMATE
  slope+=(capillary.rg-.5)*ycRain.x*.445;
 #endif
 vec2 bend=U*slope.x+W*slope.y;
 vec3 grit=texture2D(shoal,p*.153+bend*.032+wash*.21).rgb;
 float depth=clamp(bed.r+wash.y*.15+(grit.g-.5)*.071+slope.y*.034,.0,1.);
 float clear=1.-smoothstep(.15,.69,depth);
 vec3 deep=mix(vec3(.032,.209,.329),vec3(.049,.326,.404),.52+wash.x+.52*drift.x);
 deep=mix(deep,vec3(.082,.337,.362),river*.66+lake*.44);
 deep=mix(deep,vec3(.085,.306,.393),autumn*.53);
 vec3 green=mix(vec3(.082,.421,.408),vec3(.133,.439,.318),.69*creek+.35*river+.46*pool+.45*lake);
 vec3 sand=mix(vec3(.32,.574,.442),vec3(.39,.534,.33),creek*.65+autumn*.34);
 vec3 lagoon=mix(mix(sand,green,smoothstep(.015,.46,depth)),deep,smoothstep(.369,.998,depth));
 vec3 jade=mix(vec3(.27,.496,.365),vec3(.102,.325,.286),smoothstep(.035,.997,depth));
 lagoon=mix(lagoon,jade,.86*westLake);
 lagoon+=vec3(.023,.069,.071)*wash.y+vec3(.029,.043,.048)*drift.y;
 lagoon+=vec3(.053,.056,.052)*haze*openSea;
 // Lit gravel in the stream bed; focused light dies off quickly with depth.
 float caustic=wind.b*.61+capillary.b*.39;
 lagoon*=1.+(grit.r-.505)*clear*.874;
 lagoon+=vec3(.147,.18,.101)*(caustic-.17)*clear*sunlight*(1.-.87*bed.b);
 float boat=wakes(p);
 float margin=max(shore,bed.g);
 float obstacle=max(bed.g,1.-smoothstep(-.07,1.03,boat));
 float dock=bed.b;
 float air=1.-.82*dock;
 float sun=sunlight*air;
 // Thin, broken contact film on the water side of the masonry. Small
 // secondary ripples radiate from submerged stones and boat hulls.
 float rim=margin+.066*slope.x+.074*(grit.b-.5)+.021*sin(t*1.07+base.x*3.34);
 float filmAA=min(.15,.48*fwidth(rim));
 float tide=band(.008,.044+filmAA,rim-.795)*(.044/(.044+filmAA))*smoothstep(.36,.72,wind.b*.52+grit.g);
 float wavefront=cos(23.*obstacle+3.2*t+2.4*slope.x+wash.x*9.);
 float ring=smoothstep(.81,.985,wavefront)*smoothstep(.16,.36,obstacle)*(1.-smoothstep(.6,.88,obstacle));
 ring*=smoothstep(.28,.715,grit.g+.42*wind.b);
 float wall=smoothstep(.50,.98,margin);
 float wet=1.-smoothstep(.01,.319,boat);
 float nearMask=clamp(.54*dock+.31*wall+.39*wet,0.,.71);
 lagoon*=mix(vec3(.625,.754,.831),vec3(1.),sunlight);
 lagoon*=1.-nearMask;
 // Mirrored, depth-tested architecture. The normal displaces the reflected ray
 // more along the view direction; a second tap softens the distant reflection.
 vec2 offset=U*slope.x*.597+W*slope.y*1.55;
 vec2 refl=.5+(p-frame.xy+offset*(1.-wall*.73))*frame.z;
 vec4 r=texture2D(mirror,refl);
 if(detail>.5)r=mix(r,texture2D(mirror,refl+(.31*offset+.054*W)*frame.z),.41);
 float coverage=frame.w*(1.-smoothstep(.455,.493,max(abs(refl.x-.5),abs(refl.y-.5))));
 // The horizontal slope is measured towards the camera. On the reverse
 // face the sky reflection increases at the grazing angle, not at normal
 // incidence. Keep the underlying gravel visible in quiet shallows.
 float grazing=clamp(.441-.79*slope.y,.06,.82);
 float fresnel=clamp(.249+.74*grazing*grazing+.074*wall-.05*clear,.19,.76);
 float reflected=coverage*fresnel;
 vec3 reflectedDye=r.rgb*vec3(.91,.936,.887)+vec3(.009,.055,.066)*r.a;
 lagoon=lagoon*(1.-r.a*reflected)+reflectedDye*reflected;
 // Only the wet span between the station portals has a moving window
 // band. Both ends come from the visible carriages, not an endless line.
 if(p.x>railLine.x-2.&&p.x<railLine.y+7.&&p.y>railLine.z-8.&&p.y<railLine.w+10.){
   float q=clamp((p.x-railLine.x)/(railLine.y-railLine.x),0.,1.);
   float deckY=mix(railLine.z,railLine.w,smoothstep(0.,1.,q))-3.4*pow(max(0.,sin(3.141593*q)),2.);
   float deck=(1.-smoothstep(1.24,1.76,abs(p.y-deckY+.45)))*smoothstep(railLine.x-2.,railLine.x+.2,p.x)*(1.-smoothstep(railLine.y,railLine.y+1.,p.x));
   // The overpassing deck screens part of the sky. The extra contrast
   // from an occluded key fades with actual solar irradiance.
   lagoon*=1.-(.074+.171*sunlight)*deck;sun*=1.-.77*deck;
   float car=p.x-2.47+offset.x;
   q=clamp((car-railLine.x)/(railLine.y-railLine.x),0.,1.);
   float centre=mix(railLine.z,railLine.w,smoothstep(0.,1.,q))-3.4*pow(max(0.,sin(3.141593*q)),2.);
   float height=p.y-centre+offset.y*.74;
   float shell=smoothstep(1.85,2.58,height)*(1.-smoothstep(4.58,5.05,height));
   float windowBand=smoothstep(3.1,3.46,height)*(1.-smoothstep(4.02,4.28,height));
   float lit=smoothstep(trainArc.y-.24,trainArc.y+.44,car)*(1.-smoothstep(trainArc.z-.44,trainArc.z+.24,car));
   float glass=1.-smoothstep(.21,.465,abs(fract((car-trainArc.x)*1.28)-.5));
   vec3 train=mix(vec3(.657,.787,.703),vec3(.068,.21,.292),windowBand*(.68+.32*glass));
   #ifdef YUN_CLIMATE
    train+=ycAmber(1.81*ycSky.y*windowBand*glass);
   #endif
   lagoon=mix(lagoon,train,lit*shell*(.24+.38*slope.x));
 }
 // Warm indirect skylight and clustered flashes. Both rolls and windlets
 // shade the same light instead of adding unrelated bright flecks.
 float skyEdge=smoothstep(-.21,.29,slope.y+.31*slope.x);
 float gleam=clamp(.35+wash.x*1.33+.58*drift.x+.48*haze,0.,1.);
 float lacquer=(skyEdge-.426)*(.063+.061*openSea);
 lagoon+=vec3(.47,1.,1.)*lacquer*(.36+.64*sun)*(1.-.74*wall);
 // Keep broad cool glints from the sky. A sharp warm flash requires a
 // facet facing the halfway vector between the viewer and the real sun.
 float brightSide=slope.y+.30*slope.x+.054*(grit.b-.5);
 float facet=(sunHalf.y+1.43*dot(bend,sunHalf.xz))*inversesqrt(1.+2.045*dot(bend,bend));
 float fleck=smoothstep(.215,.34,brightSide)*(.24+.76*gleam);
 float fleckTip=smoothstep(.948,.996,facet)*smoothstep(.284,.822,gleam);
 float clearRay=(1.-.74*r.a*coverage)*(1.-nearMask);
 lagoon=mix(lagoon,vec3(.849,.943,.923),fleck*(.112+.162*sun)*clearRay);
 lagoon+=vec3(.341,.297,.204)*fleckTip*sun*clearRay;
 lagoon=mix(lagoon,vec3(.67,.846,.735),(.173*tide+.116*ring)*(.46+.54*sun));
 #ifdef YUN_CLIMATE
  // The horizon tint is reflected in the waves, while the island and rail
  // shadows still interrupt the glints. Low sun catches the steep side of a crest.
  float ycFace=smoothstep(-.155,.378,slope.y+.19*slope.x+.173*wash.x);
  float ycExposure=(1.-.75*r.a*coverage)*(1.-nearMask)*(.46+.54*air);
  vec3 ycGold=ycSky.z*vec3(.879,.302,.078)+ycSky.w*vec3(.581,.298,.254);
  lagoon*=vec3(1.,1.-ycSky.z*.335,1.-ycSky.z*.273);
  lagoon+=ycGold*ycExposure*(.059+.123*ycFace+.226*fleck+sun*(.189*ycFace+.41*fleckTip));
  lagoon=mix(lagoon,lagoon*vec3(.225,.207,.376)+vec3(.003,.008,.019),ycSky.x);
  lagoon+=vec3(.11,.19,.29)*ycSky.x*ycExposure*(.079*ycFace+.31*fleck);
  if(ycRain.x>.001){
   float grey=dot(lagoon,vec3(.241,.626,.133));
   lagoon=mix(lagoon,vec3(.628,.87,1.079)*grey,.608*ycRain.x);
   lagoon+=vec3(.013,.019,.021)*ycRain.x*(1.-.859*ycSky.x);
  }
  if(ycSky.y>.001){
   vec4 pathLight=texture2D(ycLamps,ycUV(p+offset*1.179));
   float gleams=texture2D(ycLakeGlint,ycUV(p+offset*1.179)).r*clamp(.35+1.97*slope.y+.247*wind.b,.05,1.);
   lagoon+=ycAmber(ycSky.y*(.541*gleams+pathLight.r*.053)*(1.-.6*wall));
   // Preserve the warm window strips in the baked, depth-tested reflection.
   float frameLight=max(0.,r.r-1.29*r.b-.136*r.a);
   lagoon+=ycAmber(.85*ycSky.y*frameLight*reflected);
  }
 #endif
 if(litMirrors>0. && landmarks.x>.5 && p.y>71. && p.y<84. && p.x>49. && p.x<66.){
   vec2 q=p+.824*offset;
   float beams=lampImage(q,vec2(52.,74.1))+lampImage(q,vec2(56.3,77.03))+lampImage(q,vec2(60.86,74.492));
   lagoon+=vec3(.956,.548,.142)*beams*litMirrors*(.91+.388*slope.y);
 }
 if(creek>.01&&abs(p.x-11.)<1.5&&abs(p.y-70.)<1.5){
   float jet=length((p-vec2(11.,70.077)+.196*bend)*vec2(.756,1.));
   lagoon=mix(lagoon,vec3(.738,.925,.793),(.39+.48*wind.b)*(1.-smoothstep(.08,.312,jet)));
 }
 if(leafWake.w>0.){
   vec2 dp=p-leafWake.xy;
   float along=-dot(dp,trail.xy);
   float lateral=abs(dot(dp,vec2(-trail.y,trail.x)));
   // The first impact stays where the leaf landed. Only its wake follows it.
   float ld=length(p-vec2(11.,70.434));
   float phase=ld-.118-.89*leafWake.z;
   float ripple=band(.017,.068,phase)+.48*band(.008,.047,phase+.297);
   float wake=band(.01,.065,lateral-.16-.232*along+.031*wind.x);
   wake*=smoothstep(-.37,.03,along)*(1.-smoothstep(.25,1.45,along));
   lagoon=mix(lagoon,vec3(.746,.92,.81),.39*ripple*trail.w+.21*wake*trail.z);
   float body=length(vec2(along*.411,lateral));
   lagoon*=1.-.31*(1.-smoothstep(.043,.264,body));
 }
 outgoingLight=max(vec3(.006),lagoon);
`

const turf=`
 float growth=fb(v*.49)+.33*fb(v*1.25);
 float small=fb(mat2(.739,.674,-.674,.739)*v*8.43);
 float blades=fb(v*3.4);
 diffuseColor.rgb*=.967+.195*growth+(.081*(small-.5)+.131*(blades-.5))*localDetail;
 diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.69,.85,.77),smoothstep(.655,1.12,growth));
 // Clipped lawn. Cluster the narrow leaves in the same world-space
 // patches as the older turf. Integrate across the screen footprint so
 // highlights do not shimmer or turn into a tiled pattern on zoom-out.
 vec2 lay=mat2(.873,.488,-.488,.873)*v;
 vec2 crop=lay*vec2(5.67,4.75)+vec2(.59*blades,.82*growth);
 vec2 span=fwidth(crop);
 float fibreDetail=1.-smoothstep(.151,.576,max(span.x,span.y));
 if(fibreDetail>.001){
   vec2 cell=floor(crop);
   float a=grain(cell),b=fract(a*73.771);
   vec2 q=fract(crop)-.5-.47*(vec2(a,b)-.5);
   float t=q.y+.125;
   float x=q.x-t*(.83*(a-.5)+.49*(growth-.64));
   float fan=abs(abs(x)-max(.0,t)*(.25+.38*b));
   float tip=1.-smoothstep(.03,.268+.116*b,t);
   float aa=max(.031,span.x*.63);
   float leaf=(1.-smoothstep(.012,.012+aa,fan))*smoothstep(-.068,.012,t)*tip;
   float tuft=fibreDetail*smoothstep(.31,.713,blades+.195*a)*min(1.,.165/aa);
   float duff=smoothstep(.647,.903,b+.193*(.6-growth));
   vec3 sprout=mix(vec3(.258,.223,.069),vec3(.374,.19,.016),duff);
   diffuseColor.rgb*=1.+tuft*(sprout*leaf-.163*(1.-smoothstep(.0,.205,length(vec2(x,t)))));
 }
 diffuseColor.rgb*=1.-.48*fields.r-.32*fields.b;
`
const paver=`
 vec2 face=vec2(v.x*.98,v.y*1.9);
 #ifdef SMALL
  face=vec2(1.404*v.x,2.779*v.y);
 #endif
 #ifdef BEIJING
  face=vec2(2.11*v.x,3.97*v.y);
 #endif
 #ifdef EDGING
  face=vec2(v.x*1.56,v.y*1.56);
 #endif
 face.x+=mod(floor(face.y),2.)*.5;
 vec2 u=fract(face);float randomColor=grain(floor(face));
 vec2 rim=min(u,1.-u);
 float grout=(1.-smoothstep(.002,.027,min(rim.x,rim.y*.59)))*.258;
 float bevel=(1.-smoothstep(.001,.042,min(u.x,u.y*.64)))*.21;
 float speck=grain(floor(v*55.));
 float wet=fb(v*1.84);
 diffuseColor.rgb*=.799+randomColor*.147+wet*.047+.101*speck+.088*fb(v*.42)-grout+bevel;
 diffuseColor.rgb*=1.-.465*fields.r-.26*fields.b;
 #ifdef XIANG
   float slick=smoothstep(.61,.679,.68*fb(v*vec2(.85,1.42))+.32*fb(v*3.77));
   diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.724,.893,1.)+vec3(.085,.109,.114),slick*.69);
 #endif
`
// A single-channel history of the swept tyre paths. Derive it from the
// same front and rear axles as the traffic solver, including the inward
// track of a rear wheel at a bend. No updates on the animation thread.
const polish={value:null}
function* tracks(cars){
 if(!cars?.length||polish.value)return
 const w=1024,h=640,field=new Uint8Array(w*h)
 for(const {wheels,route:{poses}} of cars){
  for(const wheel of wheels){
   for(let j=0;j<poses.length;j+=2){
    const p=poses[j],x=4*(p.x+p.v*wheel.x+p.u*wheel.z)-.5
    const y=4*(64+p.z-p.u*wheel.x+p.v*wheel.z)-.5
    const cx=floor(x+.5),cy=floor(y+.5)
    if(cx<3||cy<3||cx>=w-3||cy>=h-3)continue
    for(let b=cy-3;b<=cy+3;b++){
     const r=1-(b-y)*(b-y)*.09375
     if(r<=0)continue
     for(let a=cx-3;a<=cx+3;a++){
      const t=r-(a-x)*(a-x)*.09375
      if(t>0)field[b*w+a]=max(field[b*w+a],255*t*t*t)
     }
    }
   }
  }
  yield
 }
 const map=new T.DataTexture(field,w,h,T.RedFormat)
 map.name='街巷 · 轮迹';map.magFilter=T.LinearFilter
 map.generateMipmaps=true;map.minFilter=T.LinearMipmapLinearFilter
 map.needsUpdate=true;polish.value=map;maps.push(map)
}
// Fine mineral grains and irregular wheel polish replace the footpath
// joints on traffic lanes. Markings share the ground's rain and lamp field.
const aggregate=`
 float detail=1.-smoothstep(.018,.122,length(fwidth(v)));
 float speck=grain(floor(v*37.));
 float wet=fb(v*1.57);
 float grout=0.;
 float fibre=fb(v*2.52);
 diffuseColor.rgb*=.834+.106*fb(v*.387)+.079*fibre+.057*wet+detail*(speck-.5)*.159;
 diffuseColor.rgb*=1.-.29*fields.r-.12*fields.b;
 // Stone aggregate burnishes under repeated loads. Expose the darker
 // substrate through road paint in the same places. Leave drains intact.
 float ytPath=texture2D(ytTrack,(v+vec2(0.,64.))/vec2(256.,160.)).r;
 float ytWear=ytPath*localDetail*(.48+.34*wet+.38*fibre);
 if(ytBinder>1.5){
  float chip=smoothstep(.62,.95,speck*.52+.48*wet)*detail;
  float rubbed=ytWear*(.184+.38*chip)+.065*chip;
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.17,.192,.187),rubbed);
 }else if(ytBinder>.5){
  diffuseColor.rgb*=1.-ytWear*(.094+.05*fibre);
 }
`
// The signed distance belongs to the pavement triangle survey. All apparent
// bevels remain flush with the walkable plane, including bridge approaches.
const grassEdge=`
 float d=abs(setback);
 float seed=mix(.5,blades,localDetail);
 float verge=1.-smoothstep(.012,.46+.18*seed,d);
 float worn=verge*(.54+.46*seed);
 float bank=smoothstep(.746,.99,fields.g)*(.6+.4*seed);
 float cut=1.-smoothstep(.024-pixel,.115+pixel,d);
 diffuseColor.rgb*=1.-localDetail*(.225*cut+.188*verge+.191*bank);
 diffuseColor.rgb*=mix(vec3(1.),vec3(1.12,.937,.793),worn*localDetail);
 diffuseColor.rgb+=vec3(.011,.009,.001)*(seed-.47)*(.51+verge)*localDetail;
`
const stoneEdge=`
 float d=abs(setback);
 float inset=1.-smoothstep(.019-pixel,.046+pixel,d);
 float rim=1.-smoothstep(.06-pixel,.112+pixel,d);
 float relief=localDetail*(.179*(rim-inset)-.303*inset);
 float tint=smoothstep(.55,.997,fields.g);
 diffuseColor.rgb*=1.+relief-.076*tint;
`
const streetEdge=`
 float d=abs(setback);
 float roll=1.-smoothstep(.06,.53,d);
 float groove=1.-smoothstep(.012-pixel,.103+pixel,d);
 diffuseColor.rgb*=1.-(.236*roll+.235*groove)*localDetail;
`
function material(kind,city){
 const k=kind+city;if(mats.has(k))return mats.get(k)
 const colors={
   earth:['#849f5b','#80a667','#ab9958','#739762'],road:['#d4c8b3','#ddcfb7','#c6b39b','#bcafa5'],
   path:['#c9b9a1','#c6c1b1','#aba599','#c7b1a8'],kerb:['#9a937d','#9e9d90','#8f8676','#977d71'],
   stripe:['#d8c7a6','#f2e7ce','#ebe3d4','#ebd2b5'],water:['#ffffff'],
   asphalt:[null,'#818a88','#797f83','#747f7a'],edge:[null,'#c4bba9','#c0b6aa','#baafa0'],ivory:[null,'#f7f1d7','#faf1de','#efe7cf'],amber:[null,'#edbc67','#e5af61','#e8b25f'],drain:[null,'#3c4b4b','#374248','#374841'],metal:[null,'#85908e','#838a90','#849087']
 }
 const m=new T.MeshLambertMaterial({color:colors[kind][city],side:T.DoubleSide})
 const asphalt=kind==='asphalt',paint=['edge','ivory','amber','drain','metal'].includes(kind)
 // Inlays share the walking plane. Give the pale trim its own depth tier
 // above the kerb, even when different triangulations round depth differently.
 // A full slope unit hides one screen pixel of the passing shoe or wheel.
 // Separate coplanar layers with depth units and a small slope term instead.
 const p=kind==='metal'?8:kind==='drain'?7:kind==='amber'?6.5:paint?6:kind==='stripe'?4:asphalt||kind==='kerb'?3:kind==='path'||kind==='road'?1:0
 if(p)Object.assign(m,{polygonOffset:true,polygonOffsetFactor:-p/64,polygonOffsetUnits:-8*p})
 // Geometry, depth tier and paint stay with each mesh. Compile only the
 // distinct GLSL variants, so a new city never recompiles the same kerb,
 // tarmac or lane marking simply because its paint is a different colour.
 const paverTile=kind!=='earth'&&kind!=='water'&&!asphalt&&!paint
 const def=!paverTile?'':(kind==='kerb'||kind==='stripe'?'#define EDGING\n':
  city===2?'#define BEIJING\n':kind==='path'?'#define SMALL\n':'')+(city===3?'#define XIANG\n':'')
 const program=paverTile?'stone'+def:paint&&kind!=='edge'?'mark':kind
 m.onBeforeCompile=s=>{
  s.uniforms.field={value:field};s.uniforms.julian=clock
  if(asphalt||paint){
   s.uniforms.ytTrack=polish
   s.uniforms.ytBinder={value:asphalt?1:kind==='ivory'||kind==='amber'?2:0}
  }
  const climate=Bay.Climate,sky=climate?'#define YUN_CLIMATE\n'+climate.shared:''
  if(climate){
   Object.assign(s.uniforms,climate.uniforms)
   climate.sunlight(s,'groundPosition')
  }
  s.vertexShader='varying vec3 groundPosition;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n groundPosition=(modelMatrix*vec4(transformed,1.)).xyz;')
  if(kind==='water'){
    Object.assign(s.uniforms,{spectrum:waves,shoal,shelf,mirror:stamp,frame:lens,leafWake,trail,railLine,trainArc,landmarks,detail,litMirrors,sunHalf})
    s.fragmentShader=sky+ink+tidePars+weatherShader(s.uniforms)+s.fragmentShader.replace('#include <opaque_fragment>',water+'\n#include <opaque_fragment>')
    return
  }
  const traffic=asphalt||paint?'uniform sampler2D ytTrack; uniform float ytBinder;\n':''
  s.fragmentShader=sky+ink+traffic+s.fragmentShader.replace('#include <color_fragment>',def+`
   vec2 v=groundPosition.xz;vec4 survey=texture2D(field,(v+vec2(60.,64.))/vec2(320.,160.));
   vec3 fields=survey.rgb;
   float setback=(survey.a*255.-191.)*.01;
   float pixel=max(.008,.5*fwidth(setback));
   float localDetail=1.-smoothstep(.045,.24,length(fwidth(v)));
   ${kind==='earth'?turf:asphalt||paint?aggregate:paver}
   ${kind==='earth'?grassEdge:asphalt?streetEdge:kind==='edge'||!paint?stoneEdge:''}
   `)
  if(climate)s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',`
   outgoingLight+=ycRoad(groundPosition,diffuseColor.rgb,reflectedLight.indirectDiffuse);
   if(ycRain.y>.004){
    ${kind==='earth'?`
    outgoingLight*=mix(vec3(1.),vec3(.704,.824,.805),ycRain.y);
    `:`
    // Water pools along the gutter. Recessed joints take up the moisture
    // first, but break the mirror. Nearby planting screens reflected sky.
    float gutter=1.-smoothstep(.045,.326,abs(setback));
    float pooling=.62*wet+.38*fb(v*vec2(.806,1.57))+.104*gutter;
    float puddling=smoothstep(.405,.732,pooling);
    float wetFilm=ycRain.y*(.312+.688*puddling);
    float varnish=wetFilm*(1.-grout);
    ${asphalt||paint?'if(ytBinder>.5)varnish*=1.+.135*ytWear;':''}
    float skyOpen=1.-min(.79,.594*fields.r+.444*fields.b);
    vec3 patina=mix(vec3(.113,.175,.215),vec3(.018,.039,.065),ycSky.x);
    outgoingLight=outgoingLight*(1.-wetFilm*.386)+patina*varnish*skyOpen;
    if(ycSky.y>.002){
     vec2 displacement=vec2(.588,.809)*(.37*(wet-.5)+.102*(speck-.5)*localDetail);
     float reflection=texture2D(ycLamps,ycUV(v+displacement)).g;
     // The wet reflection loses only its direct lamp component.
     float visible=1.-ycPassing(groundPosition).r;
     outgoingLight+=ycAmber(.59*reflection*visible*ycSky.y*varnish);
    }
    ${asphalt||paint?`
    if(ycEchoCount>0){
     float ripple=clamp(.529*speck+.471*fibre,0.,1.);
     outgoingLight+=ycRoadImage(v,puddling,ripple,localDetail)*varnish;
    }`:''}
    `}
   }
   #include <opaque_fragment>`)
 }
 m.customProgramCacheKey=()=>'bay-floor-'+program;mats.set(k,m);return m
}
function plane(group,sections,type,city){
 let pts=[],index=[]
 for(const [xs,ix] of sections){const n=pts.length/3;for(let j=0;j<xs.length;j+=2)pts.push(xs[j],0,xs[j+1]);for(let j of ix)index.push(j+n)}
 if(!pts.length)return
 const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(pts,3));geo.setIndex(index);geo.computeVertexNormals()
 const surface=new T.Mesh(geo,material(type,city));surface.name=type+'-'+city;surface.receiveShadow=true;surface.renderOrder=type==='earth'?-4:type==='path'||type==='road'?-3:-2;group.add(surface)
}
// Stone-set banks stop exactly at bridge mouths. The water itself never forms a walkable plane.
const deckData=[...plan.ports,{id:'ty',a:[77,44.73],b:[77,52.83],width:3.56,length:8.1,fromCity:1,toCity:1}]
// A damp band of discoloured stone, broken by porous patches and reflected light.
const masonry=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
masonry.customProgramCacheKey=()=>'bay-wet-masonry'
masonry.onBeforeCompile=s=>{
 s.uniforms.julian=clock;s.uniforms.spectrum=waves
 s.vertexShader='varying vec3 groundPosition;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n groundPosition=position;')
 s.fragmentShader=ink+'uniform sampler2D spectrum;\n'+s.fragmentShader.replace('#include <color_fragment>',`
   #include <color_fragment>
   vec2 pt=groundPosition.xz+vec2(1.,.176)*groundPosition.y;
   float herb=fb(pt*5.12);
   float lip=groundPosition.y+.59+.224*(herb-.5);
   float damp=1.-smoothstep(-.103,.078,lip);
   float hf=1.-smoothstep(.08,.22,length(fwidth(groundPosition.xz)));
   float crack=1.-smoothstep(.006,.027,abs(groundPosition.y+.47+.024*(herb-.5)));
   float under=1.-smoothstep(.017,.093,abs(groundPosition.y+.192+.01*herb));
   float tide=1.-smoothstep(.009,.085,abs(groundPosition.y+.803+.033*(herb-.5)));
   float pore=fb(pt*16.);
   diffuseColor.rgb*=.903+.157*herb+hf*(.082*(pore-.5)+.117*tide-.103*crack-.242*under);
   diffuseColor.rgb*=mix(vec3(1.),vec3(.386,.601,.53),damp);
 `)
 if(Bay.Climate)s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',`
   // Broken caustics bounce only from illuminated water. The stone's
   // damp dark band remains when the projected sun is switched off.
   if(ycIncident>.001&&hf>.02&&damp>.01){
    float bounce=textureLod(spectrum,pt*.153+julian*vec2(.011,-.026),0.).b;
    outgoingLight+=vec3(.036,.092,.076)*bounce*damp*hf*ycIncident;
   }
   #include <opaque_fragment>`)
}

function shore(city,loops){
 const tone=[['#84806c','#989782','#98937d','#787e68'],['#ada996','#998f80','#bdb6a7','#99988e'],['#938a75','#907d69','#736a67','#857b72'],['#9e897b','#967263','#86766b','#887f73']][city]
 return make('石驳 · '+city,m=>m.using(masonry,()=>{
  for(let line of loops)for(let j=0;j<line.length;j++){
    const [a,b]=line[j],[x,z]=line[(j+1)%line.length],d=hypot(x-a,z-b);if(d<.015)continue
    const ang=-Math.atan2(z-b,x-a)
    m.group((x+a)/2,0,(z+b)/2,ang,()=>{
      const n=ceil(d/1.17),len=d/n
      for(let t=0;t<n;t++){
       const dx=-d*.5+len*(t+.5),X=(a+x)*.5+dx*cos(ang),Z=(b+z)*.5-dx*sin(ang)
       if(deckData.some(v=>((abs(X-v.a[0])<.12&&abs(v.a[0]-v.b[0])>0&&abs(Z-v.a[1])<=v.width*.5+.04)||(abs(X-v.b[0])<.12&&abs(v.a[0]-v.b[0])>0&&abs(Z-v.b[1])<=v.width*.5+.04)||(abs(Z-v.a[1])<.13&&abs(v.a[1]-v.b[1])>0&&abs(X-v.a[0])<=v.width*.5+.04)||(abs(Z-v.b[1])<.13&&abs(v.a[1]-v.b[1])>0&&abs(X-v.b[0])<=v.width*.5+.04))))continue
       m.box(dx,-.613,.023,len+.012,.937,.272,tone[floor(seed()*4)])
       m.box(dx,-.552,-.049,max(.015,len-.023),.785,.201,tone[floor(seed()*4)])
       m.box(dx,-.092,.012,max(.026,len-.014),.174,.427,tone[floor(seed()*3)])
      }
    })
  }
 }),false)
}
function bridge(v){
 const {id,a,b,length:L,width:w}=v
 const wood=id==='ah'||id==='ty',red=id==='ty',rain=id==='hx',silver=id==='bx',
 color=red?'#b53e30':wood?'#805134':silver?'#d4e0dc':rain?'#3e7d77':'#335159',dark=red?'#833734':wood?'#553c2f':'#335057',cap=wood?'#a05f3a':'#af8254'
 // Keep paint and nail heads flush with the boards. A hairline physical
 // lift disappears in a long view, so use the first paving depth tier.
 let inlay
 if(wood||silver){
   const base=ModelKit.materials.mass
   inlay=base.clone()
   Object.assign(inlay,{polygonOffset:true,polygonOffsetFactor:-1/64,polygonOffsetUnits:-8})
   // Weather and contact shadows decorate the base after terrain creation.
   inlay.onBeforeCompile=(shader,renderer)=>base.onBeforeCompile(shader,renderer)
   inlay.customProgramCacheKey=()=>base.customProgramCacheKey()
 }
 const yaw=-Math.atan2(b[1]-a[1],b[0]-a[0]);const root=make(v.name||'菱格红桥',m=>{
  m.group((a[0]+b[0])/2,0,(a[1]+b[1])/2,yaw,()=>{
   const n=Math.round(L/(wood?.218:.714)),p=L/n,J=ceil(L/(red?1.1:2)),d=L/J
   m.box(0,-.225,0,L,.33,w,dark)
   for(let j=0;j<n;j++){
    const px=p*(j+.5)-L*.5
    m.box(px,-.035,0,p-.007,.07,w-.03,wood?['#c29064','#bd8759','#ac794a','#c59260'][j%4]:['#c8c8b9','#d1cabb','#c8bfae','#cdc3b8'][j%4])
    if(inlay)m.using(inlay,()=>{
      if(wood)for(const k of [-1,1]){
       const z=(w/2-.25)*k
       m.face(Array.from({length:7},(_,i)=>[px+.022*Math.cos(i*2*Math.PI/7),0,z-.022*Math.sin(i*2*Math.PI/7)]),'#63534a')
      }
      if(silver){
       const x=(p-.007)*.5
       m.face([[px-x,0,-.625],[px+x,0,-.625],[px+x,0,-.737],[px-x,0,-.737]],'#fdfbed')
      }
    })
   }
   for(let k of [-1,1]){
    const z=(w*.5-.078)*k;
    m.box(0,.064,z,L,.126,.142,dark)
    m.box(0,1.058,z,L+.101,.097,.132,cap)
    m.box(0,.254,z,L,.067,.073,color)
    m.box(0,.884,z,L,.055,.063,color)
    m.box(0,-.236,z,L,.294,.316,color)
    for(let i=0;i<=J;i++){
      const x=-L/2+i*d
      m.box(x,.536,z,.113,1.064,.12,color)
      if(i<J){
       if(red||id==='hb')for(let r of [-1,1])m.rod([x,.274+.595*(r>0),z+.026*r],[x+d,.274+.595*(r<0),z+.026*r],red?.032:.035,color,5)
       else for(let j=1;j<=5;j++)m.box(x+d*j/6,.565,z,.033,.647,.033,color)
       m.box(x+d/2,-.47,z,.34,.371,.217,color)
      }
      if(i===0||i===J||i===floor(J/2)){
       m.box(x,.565,z,.183,1.137,.188,color)
       m.box(x,1.148,z,.204,.084,.204,dark)
       m.using(bright,()=>m.box(x,1.281,z,.149,.203,.155,'#ffe2a1'))
       m.box(x,1.401,z,.228,.065,.228,color)
       if(i>0&&i<J)m.cyl(x,-.939,z*.74,.283,1.44,'#908878',9)
      }
    }
    if(id==='hb')for(const end of [-1,1]){
     const x=end*(L/2-.16);m.box(x,1.54,z,.156,3.08,.147,color)
     m.rod([x,2.85,z],[x-end*2.45,1.1,z],.071,color,5)
     m.box(x,3.136,z,.255,.15,.233,cap)
     m.using(bright,()=>m.box(x,2.59,z,.177,.56,.163,'#ffedc3'))
    }
    if(rain)for(let s of [-1,1]){
     let x=s*(L/2-1.24)
     for(let i of [-1,1]){m.box(x+i,1.55,z,.11,3.1,.12,color);m.rod([x+i,2.3,z],[x+i*.65,2.945,z],.046,dark)}
     m.box(x,3.052,z,2.83,.153,1.11,color,0,[k*.105,0,0])
     for(let i=-7;i<=7;i++)m.box(x+i*.185,3.146,z,.041,.031,1.13,dark,0,[k*.105,0,0])
     m.using(bright,()=>m.box(x,2.954,z,1.526,.065,.052,'#fff2c6'))
    }
   }
  })
 })
 // Only above-deck rails are raised. Wheels keep a single flush support plane.
 root.traverse(o=>{if(!o.isMesh)return;if(o.material===inlay){o.castShadow=false;return}const p=o.geometry.attributes.position;for(let n=0;n<p.count;n++)if(p.getY(n)>.008)p.setY(n,p.getY(n)*1.625);o.geometry.computeBoundingSphere()})
 return root
}
// A fixed orthographic view maps P above the surface to P.xz + h * eye.xz/eye.y.
// Store that ray intersection in a local, quantized world-space atlas. Nearest
// height wins; objects below the surface are clipped. It only needs refreshing
// when a neighbourhood arrives or the camera leaves the reusable region.
const mirrorVS=`
 uniform vec4 frame;
 uniform vec4 mirrorSun;
 uniform vec2 direction;
 varying vec4 stain;
 #ifdef CITY
   attribute vec3 bayTint;
   attribute float occlusion;
   attribute vec2 finish;
   uniform float evening;
 #else
   attribute vec3 color;
 #endif
 void main(){
   vec4 loc=vec4(position,1.);
   vec3 norm=normal;
   #ifdef USE_INSTANCING
     loc=instanceMatrix*loc;
     norm=mat3(instanceMatrix)*norm;
   #endif
   vec3 wp=(modelMatrix*loc).xyz;
   vec3 n=normalize(mat3(modelMatrix)*norm);
   float altitude=wp.y+.837;
   vec2 projected=wp.xz+direction*altitude;
   gl_Position=vec4(2.*(projected-frame.xy)*frame.z,altitude/18.-1.,1.);
   #ifdef CITY
     vec3 c=bayTint*bayTint*(.33+.63*occlusion);
   #else
     vec3 c=color;
   #endif
   float lit=max(0.,dot(n,mirrorSun.xyz))*mirrorSun.w;
   c*=.491+.71*lit+(.174+.086*n.y)*(1.-mirrorSun.w);
   #ifdef CITY
    // A lit pane is independent of which way its normal faces the sun.
    if(finish.x==8.||finish.x==2.||finish.x==9.)
     c+=vec3(1.,.54,.18)*evening*(finish.x==8.?1.2:.671);
   #endif
   float alpha=(1.-smoothstep(6.,23.,altitude))*(1.-.15*smoothstep(0.,5.,altitude));
   stain=vec4(c*alpha,alpha);
 }
`
const mirrorFS=`
 varying vec4 stain;
 void main(){gl_FragColor=stain;}
`
const reflections=new T.Scene(),observer=new T.OrthographicCamera(-1,1,1,-1,.1,100)
const projection={value:new T.Vector2(.87,1.20)}
const inkPass=city=>new T.ShaderMaterial({
 defines:city?{CITY:1}:{},vertexShader:mirrorVS,fragmentShader:mirrorFS,
 uniforms:{frame:lens,direction:projection,evening:{value:0},mirrorSun},side:T.DoubleSide
})
const builtInk=inkPass(true),streetInk=inkPass(false),proxies=new WeakMap()
const erase=new T.Color(),sphere=new T.Sphere(),clusters=[]
// This camera never orbits. Omit source triangles whose complete projected
// footprint lies at least 1.58 units inside dry land. The original attributes
// stay shared. A changed mesh or placement simply uses its full index buffer.
const rays=assets.rays&&globalThis.fflate?
 JSON.parse(new TextDecoder().decode(fflate.gunzipSync(Bay.bytes(assets.rays)))):{}
delete assets.rays
// A reflection has a linear target, no street fog and no scene lights.
// Submit all three variants during the paper sequence before the first
// shoreline is visible. No extra reflection is drawn.
function mirrorMaterials(visit){
 const g=waterObjects[0]?.children[0]?.geometry
 if(!g)return
 visit(new T.Mesh(g,builtInk),false,reflections)
 visit(new T.Mesh(g,streetInk),false,reflections)
 visit(new T.Mesh(g,streetInk),true,reflections)
}
function reflectedGeometry(e,g){
 if(!e||!g.index)return g
 const key=[e.active||e.kind,e.x,e.z,e.k.toFixed(4),e.root.rotation.y.toFixed(4),
   g.index.count,g.attributes.position.count,...(e.building?.fit||[])].join('/')
 const ranges=rays[key]
 if(ranges===0)return null
 if(!ranges)return g
 const input=g.index.array,indices=new input.constructor(ranges[0])
 for(let j=1,k=0;j<ranges.length;j+=2){
   const a=ranges[j],b=ranges[j+1]
   indices.set(input.subarray(a,b),k);k+=b-a
 }
 const geom=new T.BufferGeometry()
 for(const prop of ['position','normal','bayTint','occlusion','finish'])geom.setAttribute(prop,g.attributes[prop])
 geom.setIndex(new T.BufferAttribute(indices,1))
 geom.boundingSphere=g.boundingSphere;geom.name=g.name
 // Sometimes just a few leaves at the waterline enter the mirror
 // before the full tree appears in the street. Expand precisely those
 // indexed samples instead of uploading an entire off-camera crown.
 if(e.canopy&&indices.length<=1500&&g.attributes.position.count>=30000){
  const slip=geom.toNonIndexed()
  slip.boundingSphere=g.boundingSphere;slip.name=g.name
  return slip
 }
 return geom
}
// One compact instance buffer per Blender mesh. The source matrices stay fixed;
// only the neighbourhood submitted to the GPU changes on a cache refresh.
function patchMargins(x,z,halfW,halfH){
 for(const [mesh,source] of clusters){
   const target=mesh.instanceMatrix
   let n=0
   for(let off=0;off<source.length;off+=16){
     const dx=source[off+12]-x,dz=source[off+14]-z
     if(abs(dx*.809017-dz*.587785)>halfW||abs(dx*.587785+dz*.809017)>halfH)continue
     target.array.set(source.subarray(off,off+16),16*n++)
   }
   mesh.count=n;mesh.visible=n>0;target.needsUpdate=true
 }
}
// Cache regions in water coordinates. While pinching, keep the current
// footprint until the displaced reflection would leave its padded interior.
// A wide or fast crossing can use one north-fixed region for all four shores.
const coast={x0:Infinity,x1:-Infinity,z0:Infinity,z1:-Infinity}
for(const [,loops] of plan.land)for(const line of loops)for(const [x,z] of line){
 coast.x0=min(coast.x0,x);coast.x1=max(coast.x1,x)
 coast.z0=min(coast.z0,z);coast.z1=max(coast.z1,z)
}
const atlasX=.5*(coast.x0+coast.x1)+4,atlasZ=.5*(coast.z0+coast.z1)+8
const atlasSpan=ceil((max(coast.x1-coast.x0,coast.z1-coast.z0)+72)/8)*8
let atlas,signature=-1,revision=-1,nextStamp=-1,lastSize=0
let whole=false,oldWidth=0,oldHeight=0,zoomUntil=-1,cacheW=0,cacheH=0
function paintMirror(view){
 const {renderer,eye,mid,arrived}=view
 if(!renderer||!view.town)return
 const economical=settings.quality==='low'||settings.quality==='auto'&&view.quality===0
 detail.value=economical?0:1
 const size=economical?384:view.mobile?512:768
 const frozen=state.paused||Bay.test&&Bay.params?.has('freeze')
 const w=.5*view.w,h=.5*view.h/eye.y,f=lens.value
 const offset=view.planeShift?.(datum)??((datum-(view.focus?.y||0))*hypot(eye.x,eye.z)-.5*((view.camera?.top||0)+(view.camera?.bottom||0)))/eye.y
 const x=mid.x+offset*.587785,z=mid.z+offset*.809017
 const dx=x-f.x,dz=z-f.y,rx=.809017*w+.587785*h,rz=.587785*w+.809017*h
 const radius=max(rx,rz)
 if(oldWidth&&(abs(w-oldWidth)+abs(h-oldHeight)>.001))zoomUntil=state.seconds+.185
 oldWidth=w;oldHeight=h
 const cycling=view.rideWidth>view.baseW+1
 const zooming=!frozen&&(cycling||state.seconds<zoomUntil&&view.zoom!==1)
 const wide=radius>96||zooming&&whole&&radius>80||cycling&&radius>(whole?47:64)
 // The water shader fades at .455 of the atlas. Reserve extra room for
 // waves and the second tap, including when walking at intermediate zoom.
 const covered=max(abs(dx)+rx,abs(dz)+rz)<.455/f.z-1.65
 const fits=zooming&&!whole&&!wide&&1/f.z<3.8*(radius+12)&&covered&&
  abs(.809017*dx-.587785*dz)+w<cacheW+6&&abs(.587785*dx+.809017*dz)+h<cacheH+6
 const pad=zooming?1.44:1,r=radius*pad
 // Keep a six-unit walking margin even at the edge of a large local view.
 const span=wide?atlasSpan:fits?1/f.z:ceil(max((r+12)*2,(r+8)/.455)/8)*8
 const moved=lastSize!==size||whole!==wide||!wide&&!fits&&
  (!covered||max(abs(dx),abs(dz))>6||abs(1/f.z-span)>.5||abs(cacheW-w*pad)+abs(cacheH-h*pad)>1)
 const cx=wide?atlasX:moved?x:f.x,cz=wide?atlasZ:moved?z:f.y
 const halfW=wide?span:moved?w*pad:cacheW,halfH=wide?span:moved?h*pad:cacheH
 // A near/far page swap can be served entirely out of the GLB cache.
 // Follow loaded objects rather than the main camera's culling flag: an
 // offscreen roof can still appear in the water. While moving keep the same
 // silhouette, then refresh any changed level of detail when the view settles.
 const evening=Bay.Climate?.uniforms.ycSky.value.y||0
 let key=arrived.size*137+Math.round(evening*16),pages=0
 const dir=Bay.Climate?.uniforms.ycSunDir?.value,power=Bay.Climate?.sunVisibility??1
 if(dir){
  // Glints follow the light continuously. Quantize the static mirror only.
  // Rotating an extinguished key at night cannot dirty the reflection cache.
  sunHalf.value.addVectors(eye,dir).normalize()
  mirrorSun.value.set(dir.x,dir.y,dir.z,power)
  const band=Math.round(dir.x*power*24)+64*Math.round(dir.z*power*24)+4096*Math.round(power*24)
  key=Math.imul(key,262144)+band|0
 }
 for(const o of Bay.Models.instances){
   if(!o.page||o.rise<.96)continue
   key=Math.imul(key,31)+o.root.id|0
   pages=Math.imul(pages,31)+o.page.id|0
 }
 for(const tr of Bay.Shuttle?.trains||[])if(tr.fixed?.parent?.visible)key=Math.imul(key,31)+tr.fixed.id|0
 if(!moved&&(signature===key&&(zooming||revision===pages)||!frozen&&!settings.reduced&&state.seconds<nextStamp))return
 nextStamp=state.seconds+.23;signature=key;revision=pages;whole=wide;cacheW=halfW;cacheH=halfH
 builtInk.uniforms.evening.value=evening
 if(lastSize!==size){
   if(atlas)atlas.dispose()
   atlas=new T.WebGLRenderTarget(size,size,{magFilter:T.LinearFilter,minFilter:T.LinearFilter,generateMipmaps:false,depthBuffer:true,stencilBuffer:false})
   atlas.texture.name='云湾 · 岸边倒影';stamp.value=atlas.texture;lastSize=size
 }
 const pitch=span/size,snap=v=>Math.round(v/pitch)*pitch
 f.set(snap(cx),snap(cz),1/span,1)
 if(moved)patchMargins(f.x,f.y,halfW+12,halfH+12)
 projection.value.set(eye.x/eye.y,eye.z/eye.y)
 const near=span*.47
 reflections.clear()
 function mirror(obj,e=null){
   if(!obj?.visible)return
   obj.updateWorldMatrix(true,true)
   obj.traverseVisible(o=>{
     if(!o.isMesh)return
     const g=o.geometry,attr=g.attributes
     if(!attr.bayTint&&!attr.color)return
     if(!o.isInstancedMesh&&g.boundingSphere){
       sphere.copy(g.boundingSphere).applyMatrix4(o.matrixWorld)
       const {x,y,z}=sphere.center,dx=x-f.x,dz=z-f.y,r=sphere.radius
       if(abs(dx*.809017-dz*.587785)>halfW+r+11||
          abs(dx*.587785+dz*.809017+(y-datum)*1.483)>halfH+r*1.79+11)return
     }
     let clone=proxies.get(o)
     if(clone===null)return
     if(!clone){
       const geo=reflectedGeometry(e,g)
       if(!geo){proxies.set(o,null);return}
       const mat=attr.bayTint?builtInk:streetInk
       clone=o.isInstancedMesh?new T.InstancedMesh(geo,mat,o.count):new T.Mesh(geo,mat)
       if(o.isInstancedMesh)clone.instanceMatrix=o.instanceMatrix
       clone.frustumCulled=false;clone.matrixAutoUpdate=false
       proxies.set(o,clone)
     }
     if(o.isInstancedMesh)clone.count=o.count
     clone.matrix.copy(o.matrixWorld)
     reflections.add(clone)
   })
 }
 for(const o of waterObjects)mirror(o)
 for(const o of Bay.Aviary?.piles||[])mirror(o)
 for(const tr of Bay.Shuttle?.trains||[])if(tr.fixed?.parent?.visible)mirror(tr.fixed)
 for(const o of Object.values(Bay.Street?.scenes||{})){
   if(o.parent?.visible&&(o.name.startsWith('船')||o.name.startsWith('石塔')))mirror(o)
 }
 for(const o of Bay.Models.instances){
   if(!o.page||o.rise<.96)continue
   const height=(o.building?.h||7*o.k)+1
   if(o.x>f.x+near+o.radius||o.z>f.y+near+o.radius||
      o.x+height*projection.value.x+o.radius<f.x-near||o.z+height*projection.value.y+o.radius<f.y-near)continue
   mirror(o.page,o)
 }
 const previous=renderer.getRenderTarget(),alpha=renderer.getClearAlpha()
 renderer.getClearColor(erase)
 // Do not consume a pending street shadow update during this unlit pass.
 const auto=renderer.shadowMap.autoUpdate,dirty=renderer.shadowMap.needsUpdate
 try{
   renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=false
   renderer.setRenderTarget(atlas);renderer.setClearColor(0,0)
   renderer.render(reflections,observer)
 }finally{
   renderer.setRenderTarget(previous);renderer.setClearColor(erase,alpha)
   renderer.shadowMap.autoUpdate=auto;renderer.shadowMap.needsUpdate=dirty
 }
}
// A parked train is sheltered under the canopy. Do not paint an
// imaginary track or a long trail of windows outside this one inlet.
function railway(){
 const tr=Bay.Shuttle?.trains?.[0],rail=railLine.value,train=trainArc.value
 if(!tr?.fixed?.parent?.visible){rail.set(900,910,900,910);return}
 const [a,b]=tr.band,west=tr.sample(a),east=tr.sample(b)
 rail.set(west.x,east.x,west.z,east.z)
 if(tr.lit)train.set(tr.cars[0].position.x,tr.sample(tr.lit[0]).x,tr.sample(tr.lit[1]).x)
 else train.set(0,400,-400)
}
function margins(group){
 const loaded=Bay.Cast?.library
 if(!loaded)return
 function cluster(type,entries,num){
   if(!entries)return
   for(let k=0;k<num;k++){
     const geo=loaded.get(type+'-'+k)
     if(!geo)continue
     const rows=entries.filter(x=>x[0]===k)
     if(!rows.length)continue
     const object=new T.InstancedMesh(geo,sheet,rows.length),pivot=new T.Object3D()
     object.name=(type==='ebb'?'潮石 ':'水莎 ')+k
     for(let j=0;j<rows.length;j++){
       const [,x,y,z,sx,a,b,c]=rows[j]
       pivot.position.set(x,y,z)
       if(type==='ebb'){pivot.scale.set(sx,a,b);pivot.rotation.y=c}
       else{pivot.scale.setScalar(sx);pivot.rotation.y=a}
       pivot.updateMatrix();object.setMatrixAt(j,pivot.matrix)
     }
     object.receiveShadow=true;object.computeBoundingSphere()
     object.instanceMatrix.setUsage(T.DynamicDrawUsage)
     clusters.push([object,object.instanceMatrix.array.slice()])
     waterObjects.push(object);group.add(object)
   }
 }
 cluster('ebb',assets.rocks,4);cluster('sedge',assets.reeds,3)
 delete assets.rocks;delete assets.reeds
}

// A06. One notched bamboo leaf and one world-space path, parameterized by arc
// length. The eddy is on the downstream side of the first bridge support.
const bends=[[11,70.434],[12.25,70.82],[13.28,71.46],[14.75,72.4],[16.32,71.85],
 [18.9,70.4],[21.63,69.08],[24.27,67.4],[27,66.4],[29.44,65.75],[30.96,65.66],
 [31.79,65.42],[32.12,64.93],[31.88,64.49],[31.13,64.27],[30.17,63.8],[30.04,62.8],[31.5,62],[33,61],[32.86,59.35],
 [32.75,58.14],[32.96,57.24]]
const stream=new T.CatmullRomCurve3(bends.map(([x,z])=>V(x,0,z)))
stream.arcLengthDivisions=640;stream.updateArcLengths()
const total=stream.getLength(),point=V(),heading=V(),flight=.66
const trail={value:new T.Vector4()},leafAir={}
let oneLeaf=null,drift=0,elapsed=0,yaw=0
function attachLeaf(group){
 if(Bay.Cast?.library.has('spring-sill')){
   const sill=Bay.Cast.part('spring-sill')
   sill.position.set(11,0,69.465);sill.rotation.y=-.005
   group.add(sill);waterObjects.push(sill)
   const flow=new T.MeshBasicMaterial({side:T.DoubleSide,vertexColors:true})
   flow.customProgramCacheKey=()=>'bay-spring'
   flow.onBeforeCompile=s=>{
     s.uniforms.julian=clock
     s.vertexShader='varying vec3 localFall;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n localFall=position;')
     s.fragmentShader='varying vec3 localFall;uniform float julian;\n'+s.fragmentShader.replace('#include <color_fragment>',`
       #include <color_fragment>
       float pulse=sin(localFall.y*25.+julian*5.3+localFall.x*6.);
       diffuseColor.rgb*=.926+.108*pulse;
       diffuseColor.rgb+=.121*smoothstep(.81,.996,pulse);
     `)
   }
   const spill=Bay.Cast.part('spring-fall',false,flow)
   spill.position.copy(sill.position);spill.rotation.copy(sill.rotation);group.add(spill)
 }
 if(!Bay.Cast?.library.has('bamboo-notch'))return
 oneLeaf=Bay.Cast.part('bamboo-notch');oneLeaf.name='A06 · 缺角竹叶'
 oneLeaf.visible=false;oneLeaf.castShadow=false;oneLeaf.scale.set(1.081,1,1.317);group.add(oneLeaf)
 if(settings.state.bambooLeaf){
   drift=min(total,max(0,+settings.state.bambooLeaf||0)*total)
   elapsed=flight+2;floatLeaf(0)
 }
}
function leaf(){
 if(!oneLeaf||settings.state.bambooLeaf)return false
 drift=settings.reduced?total:0;elapsed=settings.reduced?flight:0;yaw=-.36
 settings.state.bambooLeaf=settings.reduced?1:.00001
 floatLeaf(0);Bay.save();return true
}
function floatLeaf(dt){
 if(!oneLeaf||!settings.state.bambooLeaf)return
 elapsed+=dt
 if(settings.reduced){drift=total;elapsed=max(elapsed,flight);settings.state.bambooLeaf=1}
 const t=settings.reduced?0:clock.value,landed=elapsed>=flight,s=drift/total
 const air=settings.reduced?null:Bay.Currents?.wind?.(oneLeaf.position.x,oneLeaf.position.z,.16,leafAir)
 const wx=(air?.x??.57)-.57,wz=(air?.z??.351)-.351
 const push=Nav.clamp(wx*heading.x+wz*heading.z,-1,1)
 const twist=Nav.clamp(wx*heading.z-wz*heading.x,-1,1)
 if(landed&&drift<total){
   const eddy=Bay.smooth(.596,.688,s)*(1.-Bay.smooth(.812,.894,s))
   const speed=(1.97-.795*eddy+.15*sin(t*1.31)+.142*push)*min(1.,.22+(total-drift)*.52)
   drift=min(total,drift+speed*dt*Bay.smooth(0,.63,elapsed-flight))
   settings.state.bambooLeaf=drift===total?1:max(.00001,drift/total)
   if(drift===total)Bay.save()
 }
 stream.getPointAt(drift/total,point);stream.getTangentAt(drift/total,heading)
 const angle=-Math.atan2(heading.z,heading.x)+.23*sin(t*.87)+.231*twist
 const err=angle-yaw
 yaw+=Math.atan2(sin(err),cos(err))*(dt&&!settings.reduced?1-Math.exp(-dt*3.25):1)
 const slosh=landed?.046*sin(t*.92+point.x*.47)+.037*twist:0
 const u=min(1,elapsed/flight)
 point.x+=.206*sin(PI*u)+heading.z*slosh
 point.z-=.93*(1-u)*(1-u)+heading.x*slosh
 // The stream is nearly planar. The leaf's lowest edge stays on the meniscus.
 point.y=datum+.007+.003*sin(t*2.23)+(1-u)*(1.186+1.57*u)
 oneLeaf.visible=true;oneLeaf.position.copy(point)
 oneLeaf.rotation.set(.034*sin(t*2.68)+.014*twist+.352*(1-u),yaw+.64*sin(PI*u),.022*sin(t*1.824)-.15*(1-u),'YXZ')
 const age=elapsed-flight
 leafWake.value.set(point.x,point.z,age,landed?1:0)
 const motion=settings.reduced?0:Bay.smooth(0,.7,age)*Bay.smooth(0,1.22,total-drift)
 trail.value.set(heading.x,heading.z,motion,settings.reduced?0:1-Bay.smooth(.52,1.56,age))
}
function update(dt){
 const v=Bay.View
 if(!v)return
 landmarks.value.set(v.arrived.has(1)?1:0,v.arrived.has(3)?1:0)
 floatLeaf(dt)
 railway(v)
 // The paper hides the entire shoreline through 48.2% of the opening.
 // Keep its first reflection separate from the raised house and actors.
 if(!state.opening||state.progress>=.321)paintMirror(v)
}

function create(group){for(const _ of assemble(group)){}}
function* assemble(group){
 Bay.Climate?.accent?.(masonry)
 const sea=new T.Mesh(new T.PlaneGeometry(2600,2600),material('water',0))
 sea.rotation.x=-half;sea.position.set(105,datum,18);sea.receiveShadow=true
 // Shade only visible water, after the opaque city has filled the depth buffer.
 sea.name='云湾 · 湖海';sea.renderOrder=9;group.add(sea)
 for(const o of plan.ground){plane(group,o.tri,o.name,o.city);yield}
 for(const [type,tris] of plan.traffic.patches)plane(group,tris,type,1)
 for(const [city,patches] of plan.traffic.districts||[])for(const [type,tris] of patches)plane(group,tris,type,city)
 for(const [c,type,tris] of garden.kerbs)plane(group,tris,type,c)
 yield
 for(const [c,loops] of plan.land){waterObjects.push(shore(c,loops));yield}
 for(const b of deckData){waterObjects.push(bridge(b));yield}
 group.add(...waterObjects);margins(group);attachLeaf(group)
}
Bay.Terrain={create,assemble,mirrorMaterials,tracks,clock,deckData,field,maps,ready:Promise.all(pending).finally(()=>originals.clear()),update,leaf,lanterns}
})()
