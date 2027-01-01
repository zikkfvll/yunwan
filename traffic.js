/* Seven right-hand itineraries share three municipal street networks.
   The driver always sees the same lane as the player. */
(()=>{
'use strict'
if(!window.THREE)return
const {T,make,materials:{sheet}}=ModelKit
const {state:S,settings:O,plan:{traffic:survey}}=Bay
const {sin,cos,sqrt,PI,atan2,min,max,abs,hypot,ceil,floor}=Math,H=PI/2
const clamp=t=>max(0,min(1,t)),wrap=a=>atan2(sin(a),cos(a)),sides=[-1,1]
const cars=[],crossings=survey.junctions.map(([x,z])=>({x,z,owner:null})),cellSize=4
let view,group,sign,owner,captionTime=0,quiet=0,reservation=null
const cell=(x,z)=>floor(x/cellSize)*256+floor(z/cellSize)
const nearRoad=new Set(),laneHash=new Map()
// Build a periodic arc-length table once. Integrating the car's actual
// wheelbase keeps the rear axle aligned, even on entry to the bends.
function itinerary(c){
 let length=0
 const segments=survey.routes[c.key||c.kind].map(([x,z,b,k,len])=>{
  const s={x,z,b,k,len,d:length};length+=len;return s
 })
 const n=ceil(length/.072),ds=length/n
 function mod(s){return s-length*floor(s/length)}
 const poses=[],signals=[]
 let j=0
 for(let i=0;i<n;i++){
  const d=i*ds
  while(j+1<segments.length&&d>=segments[j+1].d)j++
  const {x,z,b,k,d:start}=segments[j],s=d-start,h=b+k*s
  poses.push({d,x:x+(k?(sin(h)-sin(b))/k:cos(b)*s),z:z+(k?(cos(b)-cos(h))/k:sin(b)*s),bearing:H-h,k})
 }
 let a=poses[0].bearing
 for(let lap=0;lap<2;lap++)for(let i=0;i<n;i++){
  const p=poses[i],prev=poses[(i+n-1)%n]
  const b=prev.bearing+.5*wrap(p.bearing-prev.bearing)
  const bend=sin(b-a)*ds/c.axle
  a=wrap(a+sin(b-a-bend*.5)*ds/c.axle)
  if(!lap)continue
  p.a=a;p.u=sin(a);p.v=cos(a);p.turn=sin(p.bearing-a)/c.axle
  p.index=i
  const tag=cell(p.x,p.z)
  // The road fringe depends on this lane tile alone. Mark it once
  // even when dozens of wheelbase samples share the same tile.
  if(!laneHash.has(tag)){
   laneHash.set(tag,[])
   for(let r=-2;r<=2;r++)for(let s=-2;s<=2;s++)nearRoad.add(tag+r*256+s)
  }
  laneHash.get(tag).push({c,p})
 }
 function at(d){
  d=mod(d)
  const k=min(n-1,floor(d/ds)),l=poses[k],r=poses[(k+1)%n],f=(d-l.d)/ds,a=wrap(l.a+wrap(r.a-l.a)*f)
  return {x:l.x+(r.x-l.x)*f,z:l.z+(r.z-l.z)*f,a,u:sin(a),v:cos(a),turn:l.turn+(r.turn-l.turn)*f}
 }
 function nearest(x,z){
  let s=0,best=Infinity
  for(const p of poses){
   const r=(x-p.x)**2+(z-p.z)**2
   if(r<best){best=r;s=p.d}
  }return {s,dist:sqrt(best)}
 }
 // Each zebra projects onto this lane at one fixed arc length. Reuse
 // the exact projection for every junction the route passes.
 const stripes=survey.crossings.map(([x,z,,,size])=>({...nearest(x,z),size})).filter(q=>q.dist<=2.54)
 const nodes=[]
 for(const junction of crossings){
  const {s,dist}=nearest(junction.x,junction.z)
  if(dist>6)continue
  // Stop before the zebra, not on the stripes. Each approach has
  // different curvature, a different crossing offset and a different bus nose.
  let stop=8.18
  for(const stripe of stripes){
   const d=mod(s-stripe.s+length*.5)-length*.5
   if(d<.6||d>15.6)continue
   stop=max(stop,d+stripe.size*.5+.94+c.L)
  }
  const node={junction,s,stop}
  const bend=wrap(at(s+8).a-at(s-8).a)
  if(abs(bend)>.85){
   const arc=segments.filter(q=>q.k).sort((a,b)=>
    abs(a.d+a.len*.5-s)-abs(b.d+b.len*.5-s))[0]
   node.indicator=bend>0?-1:1;signals.push({at:arc.d,end:arc.d+arc.len,dir:node.indicator})
  }
  nodes.push(node)
 }
 return {at,nearest,mod,length,ds,poses,n,nodes,signals}
}

// Two westbound stops for route 07. The boards fasten to an existing wall
// and a street lamp. The pavement stays level and the route graph is untouched.
let platformSet
function installPlatforms(){
 if(platformSet||!view?.buildings||!view.plantings)return
 const wall=view.buildings.get('H1'),school=Bay.plan.blocks.find(b=>b.id==='H1')
 const post=view.plantings.find(o=>o.kind==='lamp'&&abs(o.x-107.42)<.01&&abs(o.z-57.96)<.01)
 if(!wall||!school||!post)return
 const polePaint=Bay.Street?.scenes?.['lamp107.42']?.material||sheet
 // Same road finish, wet highlights, and lamp response as the existing bus lane.
 const road=view.town.getObjectByName('amber-1')?.material,paint=road||sheet.clone()
 if(!road){
  Object.assign(paint,{polygonOffset:true,polygonOffsetFactor:-6,polygonOffsetUnits:-6})
  Bay.Climate?.accent?.(paint)
 }
 // A single front-lit enamel atlas. Keep the west arrow on the +Z face of
 // both signs: viewed from the carriageway, decreasing X is to the left.
 const canvas=document.createElement('canvas');canvas.width=384;canvas.height=288
 const pen=canvas.getContext('2d')
 const names=['学堂里','果巷口']
 for(let i=0;i<2;i++){
  const y=i*144
  pen.fillStyle='#fff6d9';pen.fillRect(0,y,384,144)
  pen.fillStyle='#00624f';pen.fillRect(0,y,130,144)
  pen.fillStyle='#fff5d6';pen.textAlign='center';pen.textBaseline='middle'
  pen.font='800 91px "Avenir Next Condensed","Arial Narrow",sans-serif'
  pen.fillText('07',65,y+63,111)
  pen.fillStyle='#153f3a';pen.font='750 65px "PingFang SC","Microsoft YaHei",sans-serif'
  pen.fillText(names[i],257,y+60,212)
  pen.fillStyle='#288777';pen.fillRect(172,y+113,186,6)
  pen.fillStyle='#e6b663';pen.fillRect(276,y+106,20,20)
  if(!pen.beginPath)continue
  pen.fillStyle='#166856';pen.beginPath();pen.moveTo(151,y+116)
  pen.lineTo(180,y+100);pen.lineTo(180,y+132);pen.closePath();pen.fill()
  // A tiny three-arch bridge and a line of water, not a transit operator logo.
  pen.strokeStyle='#b4e2c2';pen.lineWidth=5
  pen.beginPath();pen.moveTo(16,y+121)
  for(let a=0;a<3;a++)pen.quadraticCurveTo(32.3+32.6*a,y+(a===1?89:99),48.6+32.6*a,y+121)
  pen.stroke();pen.fillStyle='#86c1ab';pen.fillRect(17,y+128,97,3)
 }
 const atlas=new T.CanvasTexture(canvas);atlas.colorSpace=T.SRGBColorSpace;atlas.anisotropy=4
 const enamelFace=new T.MeshLambertMaterial({map:atlas,emissiveMap:atlas,emissive:0xfff2d3,emissiveIntensity:.02})
 // Reuse the lamp's avatar cutaway, including the lettering.
 enamelFace.onBeforeCompile=polePaint.onBeforeCompile
 enamelFace.customProgramCacheKey=polePaint.customProgramCacheKey
 const ink='#163e38',green='#18705b',brass='#d7ad65',gasket='#273a36'
 const seats=[],offset=.78
 function board(i,host,x,y,z,w,roadX,roadZ){
  const h=.375*w,base=y-h*.5-.048
  const fixed=make('杭州 · 07 · '+names[i],m=>m.using(polePaint,()=>{
   if(i===0){
    // Both H1 levels of detail share the horizontal coping at this height.
    const cap=1.56122148
    for(const s of sides){
     const a=s*.5
     m.ao(a,cap,0,.617,.344,.47,'#342c21')
     m.box(a,cap+.008,0,.273,.016,.254,gasket)
     m.box(a,cap+.034,0,.219,.036,.186,green)
     m.box(a,(base+cap+.052)*.5,0,.096,base-cap-.052,.106,ink)
     m.box(a,base-.089,.055,.096,.044,.004,brass)
    }
   }else{
    // Two small U-bolts wrap the tapered mast above pedestrian headroom.
    // The back of the plate is 0.134 in front of the mast axis.
    for(const Y of [y-.236,y+.236]){
     const r=.0689-(Y-.032-4.05)*.0029
     for(const s of sides)m.box(s*.087-offset,Y,-.2,.027,.064,2*r,ink)
     m.box(-offset,Y,-.21-r,.201,.064,.02,gasket)
     m.box(-offset,Y,-.2+(r+.134)*.5,.201,.064,.134-r,green)
    }
   }
   bezel(m,0,y,0,w+.116,h+.096,.132,ink,.069)
   bezel(m,0,y,.073,w+.052,h+.041,.014,brass,.024)
   m.box(0,y+h*.5+.065,.027,w+.054,.034,.186,green)
   m.box(0,y+h*.5+.056,.124,w-.04,.016,.008,brass)
   m.stamp(0,y,.0815,w,h,enamelFace)
   const front=m.root.children.at(-1),uv=front.geometry.attributes.uv
   // ModelKit shares the unit plane. Change a private copy only.
   const plate=front.geometry.clone(),dst=plate.attributes.uv
   for(let j=0;j<dst.count;j++)dst.setY(j,(uv.getY(j)+1-i)*.5)
   front.geometry=plate;front.name='07 · '+names[i]
  }),true)
  fixed.position.set(x,0,z);fixed.visible=false;group.add(fixed)
  const bay=make('07 · 靠站线',m=>m.using(paint,()=>{
   const mark=(x,z,w,h,tint)=>m.face([[x,0,z],[x,0,z+h],[x+w,0,z+h],[x+w,0,z]],tint)
   const gold='#f5d28c'
   for(let j=0;j<8;j++)mark(-2.627+j*.684,-1.344,.466,.064,gold)
   for(const s of sides)mark(s*2.762-.033,-1.344,.066,.56,gold)
  }),false)
  bay.position.set(roadX,0,roadZ);bay.renderOrder=-2;bay.visible=false;group.add(bay)
  seats.push({host,fixed,bay})
 }
 board(0,wall,school.x-5.315,2.814,school.z+7.066,2.444,38.32,44.62)
 board(1,post,post.x+offset,4.665,post.z+.2,2.062,108.12,60.4)
 platformSet={seats,enamelFace}
 updatePlatforms()
}
function updatePlatforms(){
 if(!platformSet)return
 const {seats,enamelFace}=platformSet
 enamelFace.emissiveIntensity=.02+.726*(Bay.Climate?.lamps||0)
 for(const {host,fixed,bay} of seats){
  const ready=!S.opening&&host.root.visible&&host.rise>.96&&!!host.page
  bay.visible=ready
  fixed.visible=ready&&!(host.building&&host.opacity<.85)
 }
}

const rubber='#293034',rim='#e0dfcd',trim='#3b4949',nickel='#a3afac',dark='#293e43',pane='#3e6068'
const cream='#fff2d5',enamel='#f6f0dc',amber='#f29a36'
const fleet=[
 {key:'cab',city:1,name:'湖畔 · 出租',kind:'cab',paint:'#efb43f',shadow:'#b16f2d',roof:'#ffda70',L:2.26,w:1.02,axle:1.39,r:.394,h:2.18},
 {key:'bus',city:1,name:'青禾 · 小巴',kind:'bus',paint:'#459a81',shadow:'#27665a',roof:enamel,L:2.52,w:1.085,axle:1.54,r:.425,h:2.72},
 {key:'van',city:1,name:'橘子 · 配送',kind:'van',paint:'#db7443',shadow:'#9c4732',roof:cream,L:2.32,w:1.04,axle:1.41,r:.402,h:2.74},
 {key:'bCab',city:2,name:'北京 · 晴蓝出租',kind:'cab',paint:'#276393',shadow:'#1f4464',roof:'#4485ac',L:2.26,w:1.02,axle:1.39,r:.394,h:2.18},
 {key:'bVan',city:2,name:'北京 · 绿信邮车',kind:'van',paint:'#26735a',shadow:'#164b3d',roof:'#92b39b',L:2.32,w:1.04,axle:1.41,r:.402,h:2.74},
 {key:'xBus',city:3,name:'湘潭 · 林荫校巴',kind:'bus',paint:'#dbb051',shadow:'#966133',roof:'#fff1cb',L:2.52,w:1.085,axle:1.54,r:.425,h:2.72},
 {key:'xVan',city:3,name:'湘潭 · 校园书车',kind:'van',paint:'#a54d37',shadow:'#753b34',roof:'#e8c391',L:2.32,w:1.04,axle:1.41,r:.402,h:2.74}
]
// Parallel rings give the saloon a sloped windscreen and the shuttle a
// taller curved brow. Bands below the waist and roof supply baked shading.
function loft(m,rows){
 let previous
 for(const [y,w,rear,front,r,ink] of rows){
  const ring=[]
  for(const [x,z,a] of [[w-r,front-r,0],[w-r,rear+r,H],[r-w,rear+r,PI],[r-w,front-r,3*H]]){
   for(let j=0;j<=3;j++){const b=a+j*H/3;ring.push([x+r*sin(b),y,z+r*cos(b)])}
  }
  if(previous){
   for(let i=0;i<ring.length;i++){
    const j=(i+1)%ring.length
    m.face([previous[i],previous[j],ring[j],ring[i]],ink)
   }
  }else m.face([...ring].reverse(),ink)
  previous=ring
 }
 // The end caps use a convex fan, with a rounded corner establishing the normal.
 m.face(previous,rows.at(-1)[5])
}
// The seven bodies have the same solid paint and opaque tinted glass.
// Tag the original triangles inside the body buffer so a window can
// reflect the street without a transparent shell or a second draw.
function cabin(m,c,rows){
 const b=m.buckets.get(m.paint),first=b.p.length/3
 loft(m,rows)
 c.finishRanges=[[first,b.p.length/3,3]]
}
function blade(m,c,a,b,r,dye,n){
 const bucket=m.buckets.get(m.paint),first=bucket.p.length/3
 m.rod(a,b,r,dye,n)
 c.finishRanges.push([first,bucket.p.length/3,dye===nickel?5:4])
}
const vehiclePars=`
 varying vec4 yvPanel;
 flat varying vec2 yvStroke;
`
const vehicleVertex=`
 // Pivot existing rods in their windscreen plane. The shuttle's short
 // linkage has a body-mounted heel and a moving end under the blade.
 float role=coach.x;
 yvStroke=vec2(coach.y,0.);
 bool taxi=coach.y<.5,van=coach.y==1.,campus=coach.y>2.5;
 // Bring the outside of each rubber blade just to the glass plane.
 if(role>=4.)transformed.z+=taxi?.0036:van?.0014:campus?.0089:.0013;
 if((role>=4.||role==3.&&normal.z>.64)&&ycRain.x>.002&&ycRain.z>.0){
  float rake=taxi?.97374:van?.48237:campus?.18367:.21457;
  float cs=inversesqrt(1.+rake*rake);
  vec2 pivot=taxi?vec2(.06,1.258):van?vec2(.15,1.331):campus?vec2(.16,1.469):vec2(.17,1.498);
  float phase=fract(ycRain.z*(taxi?.877:van?.763:.692)+coach.z*.137);
  float sweep=.5-.5*cos(6.2831853*min(phase*1.27,1.));
  float angle=sweep*(taxi?1.014:van?.924:.464)*smoothstep(.01,.53,ycRain.x);
  float q=cos(angle),s=sin(angle);
  float rest=taxi?.1472:van?.2549:campus?.2011:.2149;
  yvStroke.y=(s+q*rest)/(q-s*rest);
  if(role>=4.){
   vec2 offset=vec2(abs(position.x)-pivot.x,(position.y-pivot.y)/cs);
   float strength=1.;
   if(role==5.){
    vec2 mount=campus?vec2(.424,1.456):vec2(.42,1.468);
    vec2 joint=campus?vec2(.507,1.54):vec2(.496,1.566);
    vec2 arm=joint-mount;
    strength=clamp(dot(vec2(abs(position.x),position.y)-mount,arm)/dot(arm,arm),0.,1.);
    offset=vec2(joint.x-pivot.x,(joint.y-pivot.y)/cs);
   }
   vec2 motion=(mat2(q,s,-s,q)*offset-offset)*strength;
   transformed+=vec3(sign(position.x)*motion.x,motion.y*cs,-motion.y*cs*rake);
  }
 }
 if(role>=4.)role=2.;
 else if(role==3.){
  if(abs(normal.x)>.94)role=5.;
  else if(abs(normal.x)<.12&&abs(normal.z)>.64)role=normal.z>.0?3.:4.;
  else role=6.;
 }
 yvPanel=vec4(position,role);
`
const vehicleSurface=`
 // A low-order directional probe is already occluded by the scene. Only
 // its directional energy makes a highlight, never the omnidirectional part.
 float yvGlint(vec3 incoming,vec3 n,vec3 mirror,float wet){
  float face=max(.0,dot(n,incoming));
  float t=max(0.,dot(mirror,incoming))*inversesqrt(max(.0001,dot(incoming,incoming)));
  float t2=t*t,t4=t2*t2,t8=t4*t4;
  return face*(.13*t4+.42*t8+(.62+.66*wet)*t8*t8);
 }
 vec3 yvCoat(vec3 light,vec3 n,vec3 spill,float sun){
  float role=floor(yvPanel.w+.5);
  if(role==2.)return light;
  vec3 p=yvPanel.xyz;
  bool windowPane=role>=3.,chrome=role==1.;
  vec3 eye=vec3(viewMatrix[0].z,viewMatrix[1].z,viewMatrix[2].z);
  vec3 ray=reflect(-eye,n);
  float facing=clamp(dot(n,eye),0.,1.);
  float fresnel=1.-facing;
  fresnel*=fresnel;fresnel*=fresnel;
  float top=max(0.,n.y),wet=ycRain.y,day=1.-ycSky.x;
  float evening=max(ycSky.z,ycSky.w);
  vec3 zenith=mix(vec3(.116,.178,.211),vec3(.225,.143,.085),evening)*day+vec3(.009,.018,.035);
  float height=clamp((p.y-.46)*.62,0.,1.);
  float ambient=.54+.46*height;
  vec3 clear=vec3(0.);
  if(sun>.001){
   float q=max(.0,dot(ray,ycSunDir));q*=q;q*=q;q*=q;
   float shine=q*(.167+.394*q+.671*q*q);
   clear+=mix(vec3(1.,.924,.778),vec3(1.,.518,.29),evening)*(sun*shine*max(.0,dot(n,ycSunDir)));
  }
  if(ycSky.y>.002){
   // Direction, energy and vehicle blockage come from the same pass as
   // the diffuse light, so adding the lacquer costs no extra lamp taps.
   clear+=vec3(1.,.649,.334)*(ycSky.y*yvGlint(yvLamp,n,ray,wet));
   if(windowPane)clear+=vec3(.994,.721,.489)*(.71*ycSky.y*yvGlint(yvAperture,n,ray,wet));
  }
  if(!windowPane){
   // Clear coat follows the folded shoulder. The lower skirts gather
   // road dust. Keep decals, rubber, paper bundles and wipers matte.
   float skirt=1.-smoothstep(.47,.896,p.y);
   float shoulder=1.-smoothstep(.014,.106,abs(p.y-1.153));
   float film=wet*(.37+.63*top);
   light*=1.-.116*skirt-.076*film;
   light+=zenith*ambient*(.021+.048*top+.067*fresnel+.046*shoulder+.069*film);
   light+=clear*(chrome?.66:.193+.124*film);
   if(chrome)light+=zenith*(.108+.29*fresnel);
   return light;
  }
  bool taxi=yvStroke.x<.5,van=yvStroke.x==1.,campus=yvStroke.x>2.5;
  bool front=role==3.,side=role==5.;
  float sill=taxi?1.236:van?1.297:campus?1.443:1.46;
  float head=taxi?1.731:van?1.921:2.227;
  float v=clamp((p.y-sill)/(head-sill),0.,1.);
  float x=side?p.z:p.x;
  float edge=side?1.:1.-smoothstep(.79,.922,abs(x));
  float opening=smoothstep(.0,.118,v)*(1.-smoothstep(.897,1.035,v))*edge;
  float view=.18+.82*opening;
  // A bowed screen rolls the sky into the top edge. Ray height chooses
  // between sky, foliage and the darker street below the beltline.
  float elevation=ray.y+.326*(v-.5)+.069*x;
  float horizon=smoothstep(-.394,.382,elevation);
  vec3 target=ycAt+ray*min(5.2,ycAt.y/max(.076,-ray.y));
  float covered=textureLod(ycCanopy,vec3(ycUV(target.xz),max(.042,target.y/12.)),0.).r;
  vec3 reflected=mix(vec3(.038,.053,.054)*day+vec3(.003,.007,.013),zenith,horizon);
  reflected*=1.-.639*covered;
  float cabin=1.;
  if(front||role==4.){
   float seat=abs(abs(p.x)-.418);
   float bolster=1.-smoothstep(.119,.168,seat);
   cabin-=.464*bolster*(1.-smoothstep(.214,.335,v));
   cabin-=.271*(1.-smoothstep(.068,.112,seat))*(1.-smoothstep(.353,.427,v));
   if(front){
    // A recessed rear-view mirror behind the glass, below the visor.
    float mirror=1.-smoothstep(.117,.169,abs(p.x));
    cabin*=1.-.65*mirror*(1.-smoothstep(.036,.057,abs(v-.772)));
   }
  }else if(side){
   float spacing=taxi?.964:van?1.08:1.061;
   float post=abs(fract((x+.054)/spacing)-.5);
   cabin-=.39*(1.-smoothstep(.153,.233,post))*(1.-smoothstep(.225,.35,v));
  }
  vec3 interior=light*(.358+.33*v)*cabin;
  interior+=vec3(.008,.016,.021)*(.32+.68*day)*cabin;
  float skin=.168+.639*fresnel+.419*horizon+.136*v;
  float film=wet;
  if(front&&wet>.01&&ycRain.z>.0){
   // Each blade wipes a sector measured along its own sloped glass.
   vec2 root=taxi?vec2(.06,1.258):van?vec2(.15,1.331):campus?vec2(.16,1.469):vec2(.17,1.498);
   vec2 delta=vec2(abs(p.x)-root.x,(p.y-root.y)*(taxi?1.396:van?1.11:campus?1.0167:1.0228));
   float r=length(delta),lengthArm=taxi?.633:van?.544:campus?.655:.667;
   float low=taxi?.1472:van?.2549:campus?.2011:.2149,high=taxi?2.295:van?2.387:campus?.781:.802;
   float wiped=smoothstep(-.014,.016,delta.y-low*delta.x)*(1.-smoothstep(-.014,.016,delta.y-high*delta.x));
   wiped*=1.-smoothstep(lengthArm-.012,lengthArm+.012,r);
   float trail=1.-smoothstep(.024,.32,abs(delta.y-yvStroke.y*delta.x));
   film*=1.-(.528+.427*trail)*wiped;
  }
  vec3 glass=interior+reflected*skin+clear*(.43+.21*film);
  glass+=film*(zenith*.166+.077*spill);
  return mix(light*.39,glass,view);
 }
`
let coachMaterial
function coachwork(c){
 const body=c.body.children.find(o=>o.material===sheet)
 if(!body||!Bay.Climate?.accent)return
 if(!coachMaterial){
  const m=coachMaterial=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
  Bay.Climate.accent(m)
  const base=m.onBeforeCompile,cache=m.customProgramCacheKey()
  m.onBeforeCompile=function(s,r){
   base.call(this,s,r)
   const main='void main() {',start='#include <begin_vertex>',end='#include <opaque_fragment>'
   if(!s.fragmentShader.includes('float ycIncident')||!s.fragmentShader.includes(end)||!s.vertexShader.includes(start))return
   s.vertexShader=vehiclePars+'attribute vec3 coach; uniform vec4 ycRain;\n'+s.vertexShader.replace(start,start+vehicleVertex)
   const capture='float scattered=max(0.,field.a-length(dir));'
   s.fragmentShader=vehiclePars+'vec3 yvLamp=vec3(.0),yvAperture=vec3(.0);\n'+s.fragmentShader.replace(capture,`
     vec3 reflectedBeam=dir*(face/max(.0001,facing));
     if(rim>.5)yvLamp=reflectedBeam;else yvAperture=reflectedBeam;
   `+capture).replace(main,vehicleSurface+main).replace(end,`
    vec3 spill=max(vec3(.0),outgoingLight-reflectedLight.directDiffuse-reflectedLight.indirectDiffuse);
    outgoingLight=yvCoat(outgoingLight,inverseTransformDirection(normal,viewMatrix),spill,ycIncident);
   `+end)
  }
  m.customProgramCacheKey=()=>cache+'-fleet-2'
 }
 const g=body.geometry,{position:p,color:rgb}=g.attributes
 const data=new Uint8Array(p.count*3)
 const code=c.kind==='cab'?0:c.kind==='van'?1:c.key==='xBus'?3:2
 const metal=new T.Color(nickel),tire=new T.Color(rubber),seal=new T.Color(trim)
 const same=(k,c)=>rgb.array[k]===Math.fround(c.r)&&rgb.array[k+1]===Math.fround(c.g)&&rgb.array[k+2]===Math.fround(c.b)
 for(let i=0;i<p.count;i++){
  const k=3*i
  data[k]=same(k,metal)?1:same(k,tire)||same(k,seal)||code===1&&c.key!=='bVan'&&p.getY(i)>2.478?2:0
  data[i*3+1]=code;data[i*3+2]=c.index
 }
 for(const [a,b,role] of c.finishRanges)for(let i=a;i<b;i++)data[3*i]=role
 g.setAttribute('coach',new T.BufferAttribute(data,3))
 body.material=coachMaterial
}

function wheel(c,side){
 const {r,kind}=c
 return make('车轮',m=>m.using(sheet,()=>{
  function disc(x,radius,depth,color,n=24){m.cyl(side*x,0,0,radius,depth,color,n,1,[0,0,H])}
  disc(0,r,.256,rubber,32);disc(.126,r*.93,.052,'#34383a')
  disc(.15,r*.693,.034,kind==='cab'?cream:nickel);disc(.171,r*.56,.014,trim)
  disc(.182,r*.48,.017,rim)
  for(let k=0;k<6;k++){
   const b=k*PI/3
   m.cyl(side*.192,.145*cos(b),.145*sin(b),.028,.014,trim,7,1,[0,0,H])
  }
  disc(.201,.091,.032,nickel,12);disc(.219,.058,.013,c.shadow,10)
 }),false)
}
// Small bezels use eight edges instead of 4 x 4 bevel subdivisions.
// +Z is forward, so driver-left is local +X. Keep the lenses at the
// outside of the housings, with separate tints for light and reflector.
function bezel(m,x,y,z,w,h,d,color,r=.028){
 const a=w/2,b=h/2,k=min(a,b,r)
 const ring=[[-a+k,-b],[a-k,-b],[a,-b+k],[a,b-k],[a-k,b],[-a+k,b],[-a,b-k],[-a,-b+k]]
 const face=t=>ring.map(([u,v])=>[x+u,y+v,z+t*d*.5]),back=face(-1),front=face(1)
 m.face(front,color);m.face([...back].reverse(),color)
 for(let j=0;j<8;j++){const i=(j+1)%8;m.face([back[j],back[i],front[i],front[j]],color)}
}
function strip(m,x,y,z,w,h,color){
 const a=w/2,b=h/2
 m.face([[x-a,y-b,z],[x+a,y-b,z],[x+a,y+b,z],[x-a,y+b,z]],color)
}
function sideStrip(m,x,y,z,w,h,color){
 const a=w/2,b=h/2
 m.face([[x,y-b,z-a],[x,y-b,z+a],[x,y+b,z+a],[x,y+b,z-a]],color)
}
function routeBoard(m,c){
 // The physical 07 route plate follows the windscreen rake. The three
 // amber stops and the service number stay legible without a canvas texture.
 m.group(0,2.094,2.297,[-.211,0,0],()=>{
  bezel(m,0,0,0,1.377,.279,.056,'#1e383a',.046)
  strip(m,0,-.115,.029,1.234,.009,'#668476')
  m.using(c.front,()=>{
   const gold='#ffbc42'
   for(const x of [-.521,-.365]){
    strip(m,x,.076,.031,.107,.031,gold)
    strip(m,x+.048,.002,.031,.027,.132,gold)
   }
   strip(m,-.569,.002,.031,.027,.132,gold)
   strip(m,-.521,-.071,.031,.107,.031,gold)
   strip(m,.196,.002,.031,.722,.017,'#ffd06d')
   for(const x of [-.15,.2,.554])strip(m,x,.002,.032,.072,.072,gold)
  })
 })
}
// Use the same linear-light envelope as Climate.streetLight, including
// the reduced level of daytime dipped beams in rain.
const frontOff=new T.Color(0xe9e4d8),frontOn=new T.Color(0xfff5da)
const tailOff=new T.Color(0x912c30),tailOn=new T.Color(0xd93633)
function trimLights(c,level){
 const request=c.signal===-1||c.signal===1?c.signal:0,t=S.seconds||0
 if(request!==c.turnDirection||t<c.turnStart){c.turnDirection=request;c.turnStart=t}
 // The route sets intent before steering. Always start on a bright flash,
 // including consecutive turns and a restart after a gap.
 const on=request!==0&&(O.reduced||((t-c.turnStart)%.72)<.387)
 c.port.visible=on&&request===-1;c.starboard.visible=on&&request===1
 c.stop.visible=c.brake>0
 if(c.brake>0)c.tail.color.set(0xff4933)
 else c.tail.color.lerpColors(tailOff,tailOn,level)
 c.front.color.lerpColors(frontOff,frontOn,level)
 // Dipped and rear beams are received in linear light by Climate.streetLight.
}
// The Beijing taxi keeps its blue bonnet and boot. A biscuit-coloured
// wrap follows both rounded corners and rises just below the door handles.
function capitalBelt(m,c){
 const {w,L,paint,shadow,r}=c,sand='#e9bf76'
 loft(m,[
  [max(.805,2*r+.012),w-.036,-L+.121,L-.12,.22,shadow],
  [.896,w,-L+.069,L-.063,.226,paint],
  [.919,w,-L+.070,L-.065,.223,'#e6aa50'],
  [1.132,w,-L+.081,L-.085,.219,sand],
  [1.144,w,-L+.082,L-.086,.219,cream],
  [1.22,w-.073,-L+.196,L-.196,.197,paint]
 ])
}
function capitalDoors(m,c,s){
 const x=s*1.022
 // Small fleet roundel above the forward sill, and a divided rear door.
 for(const z of [-.907,-.203,.818]){
  sideStrip(m,x,1.024,z,.013,.203,'#ae874b')
  sideStrip(m,s*1.013,.751,z,.015,.245,c.shadow)
 }
 for(const z of [-.867,.029])m.box(s*1.023,1.136,z,.024,.033,.176,nickel)
 sideStrip(m,x,1.006,-.561,.42,.021,c.shadow)
 sideStrip(m,x,1.052,-.573,.245,.019,c.shadow)
 m.cyl(s*1.027,1.021,.423,.091,.014,c.paint,10,1,[0,0,H])
 sideStrip(m,s*1.035,1.013,.423,.13,.021,cream)
 for(const j of [-1,0,1])sideStrip(m,s*1.036,1.032,.423+j*.034,.013,j===0?.069:.045,cream)
}
function capitalBeacon(m,c){
 // Wide white cab sign with separate side amber panels. The rear word
 // is turned about Y so that both outward faces read left to right.
 const z=.044
 bezel(m,0,1.934,z,1.204,.028,.396,trim,.013)
 loft(m,[[1.948,.58,z-.177,z+.177,.044,'#ebae4d'],[2.125,.512,z-.177,z+.177,.042,cream],[2.168,.465,z-.137,z+.137,.032,enamel]])
 for(const s of sides){
  m.group(0,2.04,z+s*.178,s<0?PI:0,()=>{
   m.using(c.front,()=>strip(m,0,0,0,.872,.154,'#fff6d8'))
   for(const j of sides)strip(m,j*.446,0,.002,.013,.153,'#dab46f')
   function line(a,b,x,y){
    const k=.013/hypot(a-x,b-y),u=(y-b)*k,v=(a-x)*k
    m.face([[a+u,b+v,.003],[x+u,y+v,.003],[x-u,y-v,.003],[a-u,b-v,.003]],'#183849')
   }
   line(-.344,.048,-.19,.048);line(-.267,-.06,-.267,.048)
   line(-.169,-.06,-.11,.054);line(-.11,.054,-.046,-.06);line(-.147,-.019,-.072,-.019)
   line(.013,-.057,.154,.055);line(.013,.055,.154,-.057)
   line(.264,-.05,.264,.05);line(.211,.048,.319,.048);line(.211,-.048,.319,-.048)
  })
 }
}
function taxi(m,c){
 const {paint,roof}=c
 cabin(m,c,[
  [1.092,.974,-1.89,1.49,.26,dark],[1.236,.956,-1.78,1.354,.221,dark],
  [1.731,.838,-1.285,.872,.208,pane],[1.79,.819,-1.231,.819,.2,'#709097']
 ])
 loft(m,[[1.757,.875,-1.36,.92,.205,paint],[1.845,.87,-1.341,.908,.213,paint],[1.92,.777,-1.24,.802,.228,roof]])
 for(const s of sides){
  m.rod([s*.941,1.288,-1.143],[s*.845,1.734,-.944],.027,'#718f95',5)
  m.rod([s*.941,1.288,-.994],[s*.845,1.734,-.795],.014,'#749499',5)
  m.rod([s*.963,1.16,-.234],[s*.849,1.795,-.263],.051,trim)
  m.rod([s*.92,1.177,1.293],[s*.813,1.8,.826],.054,paint)
  m.rod([s*.92,1.18,-1.722],[s*.811,1.803,-1.224],.069,paint)
  if(c.key==='bCab')capitalDoors(m,c,s)
  else{
  // Flush lacquer checks around the doors and a fine sill reveal.
  m.box(s*1.024,1.012,-.112,.016,.158,1.69,cream)
  for(let j=0;j<12;j++)sideStrip(m,s*1.035,.976+j%2*.073,-.883+j*.14,.136,.074,trim)
  sideStrip(m,s*1.034,.917,-.112,1.68,.014,c.shadow)
  for(const z of [-.937,.046])m.box(s*1.022,1.144,z,.031,.044,.188,nickel)
  for(const z of [-.858,-.237,.813])sideStrip(m,s*1.014,.741,z,.014,.263,c.shadow)
  }
  blade(m,c,[s*.06,1.258,1.345],[s*.686,1.324,1.279],.013,trim,4)
  m.rod([s*.604,1.425,1.187],[s*.279,1.709,.909],.012,'#7598a4',4)
 }
 if(c.key==='bCab')capitalBeacon(m,c)
 else{
 // A low two-tone beacon with a translucent chequer on both faces.
 bezel(m,0,1.947,-.164,.991,.054,.392,trim,.025)
 loft(m,[[1.974,.46,-.33,.002,.059,'#ffa624'],[2.13,.407,-.303,-.025,.045,cream],[2.168,.38,-.284,-.044,.037,roof]])
 for(const s of sides){
  m.group(0,2.052,-.164+s*.154,[s*-.171,0,0],()=>{
   m.using(c.front,()=>strip(m,0,0,s*.002,.72,.127,'#ffd54d'))
   for(let i=-3;i<=3;i++)strip(m,i*.087,(i%2===0?.026:-.026),s*.006,.081,.054,trim)
  })
 }
 }
 for(let j=0;j<4;j++){
  const y=1.323+.091*j
  strip(m,0,y,-1.78+y-1.236-.006,1.23,.009,'#627981')
 }
 m.group(0,1.693,-1.331,[PI/4,0,0],()=>{
  strip(m,0,0,0,.542,.063,'#702e26')
  m.using(c.stop,()=>strip(m,0,0,-.004,.488,.041,cream))
 })
}
function shuttle(m,c){
 const {w,L,paint}=c
 loft(m,[[1.129,w+.004,-L+.075,L-.075,.223,paint],[1.295,w+.004,-L+.075,L-.075,.223,cream]])
 cabin(m,c,[
  [1.27,w-.024,-L+.09,L-.091,.222,trim],[1.46,w-.035,-L+.093,L-.114,.218,dark],
  [2.229,w-.084,-L+.125,L-.279,.201,pane],[2.336,w-.089,-L+.149,L-.298,.198,'#567b83']
 ])
 loft(m,[[2.283,w-.032,-L+.075,L-.207,.212,paint],[2.397,w-.031,-L+.078,L-.219,.214,cream],[2.483,w-.121,-L+.16,L-.319,.212,enamel]])
 for(const s of sides){
  for(const z of [-2.137,-1.22,-.065,1.106,2.046]){
   m.rod([s*1.069,1.274,z],[s*1.009,2.318,z-(z>2?.118:0)],z< -2||z>2?.084:.052,cream,6)
  }
  for(let i=0;i<3;i++)m.box(s*1.095,1.017,-1.941+i*.172,.024,.123,.107,cream,0,[.34,0,0])
  m.box(s*1.095,.91,-.324,.018,.035,1.642,'#8ec49d')
  m.box(s*1.097,1.082,1.268,.038,.06,.19,trim)
  for(const z of [-1.185,-.031,1.142]){
   m.rod([s*1.054,1.512,z+.129],[s*1.012,2.175,z+.386],.018,'#678690',5)
   m.rod([s*1.054,1.512,z+.228],[s*1.012,2.175,z+.485],.009,'#709094',5)
  }
  blade(m,c,[s*.17,1.498,2.414],[s*.822,1.635,2.383],.017,trim,5)
  blade(m,c,[s*.42,1.468,2.419],[s*.496,1.566,2.398],.012,nickel,5)
  // Amber side marker and a mint pinstripe. The folding door is curbside.
  sideStrip(m,s*1.092,1.221,0,4.39,.031,'#94cc9d')
  if(s<0){
   for(const z of [-1.028,-.56,-.092]){
    m.box(-1.095,.889,z,.022,.786,.037,trim)
    m.rod([-1.061,1.29,z],[-1.003,2.28,z],.024,trim,5)
   }
   m.box(-1.106,.478,-.56,.064,.046,.992,trim)
   sideStrip(m,-1.14,.489,-.56,.885,.019,'#ffe29b')
   m.box(-1.115,1.088,-.685,.032,.193,.044,cream)
  }else{
   m.box(1.089,.805,-.203,.021,.17,.938,c.shadow)
   for(const z of [-.545,-.373,-.201,-.029,.143])sideStrip(m,1.103,.805,z,.066,.105,'#6bb499')
  }
 }
 // Recessed heat exchanger, copper intake and a ventilated return.
 bezel(m,0,2.537,-.647,1.33,.108,1.55,'#dddaca',.045)
 m.box(0,2.597,-.707,1.084,.012,1.235,'#718884')
 for(let k=0;k<7;k++)m.box(0,2.61,-1.183+k*.161,.957,.015,.063,'#c2cbc0')
 m.box(0,2.496,.79,.779,.026,.489,'#c9cdbd')
 m.box(0,2.514,.79,.659,.01,.345,'#5e807e')
 routeBoard(m,c)
 // Rear high stop below the rain gutter.
 bezel(m,0,2.297,-2.447,.843,.086,.035,trim,.022)
 strip(m,0,2.298,-2.466,.727,.051,'#8e3229')
 m.using(c.stop,()=>strip(m,0,2.298,-2.468,.727,.045,cream))
}
function delivery(m,c){
 const {paint,shadow,L}=c
 cabin(m,c,[
  [1.085,.99,.318,2.162,.17,trim],[1.297,.974,.349,2.115,.171,dark],
  [1.921,.909,.379,1.814,.156,pane],[1.99,.89,.402,1.78,.148,'#678893']
 ])
 m.box(0,2.021,1.072,1.923,.168,1.668,paint,.08)
 m.box(0,1.721,-1.021,2.089,1.228,2.509,paint,.149)
 m.box(0,2.318,-1.021,2.075,.201,2.54,cream,.092)
 for(const s of sides){
  m.rod([s*.961,1.15,2.061],[s*.876,1.979,1.761],.052,paint)
  m.rod([s*.971,1.129,.483],[s*.906,1.959,.483],.086,paint)
  m.box(s*1.045,1.094,.688,.04,.062,.188,trim)
  // Parcel wing in enamel, no lettering.
  m.cyl(s*1.05,1.596,-.824,.328,.027,cream,16,1,[0,0,H])
  for(let j=0;j<3;j++)m.box(s*1.061,1.48+.109*j,-1.35-j*.072,.029,.052,.336+j*.109,cream)
  m.box(s*1.073,1.58,-.813,.015,.272,.3,paint,0,[.16,0,0])
  m.box(s*1.087,1.582,-.807,.01,.271,.046,cream,0,[.16,0,0])
  m.box(s*.463,1.669,-L+.042,.876,1.015,.056,'#ea9359',.026)
  m.box(s*.125,1.479,-L+.01,.103,.059,.036,trim)
  for(const h of [1.198,1.898])m.box(s*.89,h,-L+.02,.132,.079,.049,nickel)
  // Roof runners are planted on the van. Both parcels bear on the deck,
  // and each strap closes around the two transverse rack rails.
  m.box(s*.706,2.44925,-1.024,.071,.0615,2.129,trim)
  for(const z of [-1.873,-.175])m.box(s*.706,2.492,z,.085,.024,.193,nickel)
  for(const z of [-2.04,.002])m.box(s*1.047,1.673,z,.026,.918,.047,'#f19d58')
  m.box(s*.795,1.676,-L+.009,.028,.949,.025,nickel)
  for(const y of [1.324,1.986])m.box(s*.795,y,-L-.002,.096,.057,.024,trim)
  blade(m,c,[s*.15,1.331,2.112],[s*.677,1.452,2.054],.014,trim,4)
 }
 for(const z of [-1.535,-.621])m.box(0,2.5,z,1.72,.04,.098,nickel)
 m.box(0,2.527,-1.078,1.468,.014,1.012,'#604538')
 for(const [x,w,tint,tape] of [[-.267,.824,'#bf824d','#efd29c'],[.426,.502,'#e2ab68','#ffdf98']]){
  m.box(x,2.6,-1.078,w,.132,1.012,tint)
  m.box(x,2.667,-1.078,w,.002,.089,tape)
  for(const s of sides)sideStrip(m,x+s*(w*.5+.001),2.599,-1.078,.089,.128,tape)
 }
 for(const x of [-.441,.434]){
  m.box(x,2.674,-1.078,.067,.012,1.036,trim)
  for(const z of [-1.59,-.566]){
   m.box(x,2.583,z,.067,.17,.012,trim)
   m.box(x,2.498,z+(z< -1?-.009:.009),.087,.029,.006,nickel)
  }
  m.box(x,2.684,-1.412,.098,.008,.074,nickel)
 }
 // The high brake light sits above, never through, the split doors.
 strip(m,0,2.32,-2.294,.586,.072,'#8f3828')
 m.using(c.stop,()=>strip(m,0,2.32,-2.297,.556,.046,cream))
}
// Shared cab, two separate fitted bodies. No extra texture or material pass.
// A contrasting chevron is made of flat enamel transfers on the cargo side.
function flank(m,s,x,y,z,pts,tint){
 m.face(pts.map(([u,v])=>[s*x,y+v,z+u]),tint)
}
function courier(m,c,s){
 const gold='#f2cd6a'
 // A folded envelope, with two streams following the direction of travel.
 for(const [w,h,y] of [[1.04,.036,1.445],[.78,.035,1.554],[.58,.033,1.663]])
  sideStrip(m,s*1.047,y,-1.086-w/2,w,h,gold)
 sideStrip(m,s*1.047,1.655,-.634,.817,.514,gold)
 sideStrip(m,s*1.048,1.655,-.634,.751,.45,cream)
 for(const d of sides)flank(m,s,1.049,1.655,-.634,[[0,-.062],[d*.377,.191],[d*.377,.143],[0,-.116]],c.paint)
 for(const d of sides)flank(m,s,1.05,1.655,-.634,[[0,-.108],[d*.31,-.224],[d*.375,-.224],[d*.072,-.064]],'#c09849')
 sideStrip(m,s*1.047,1.986,-1.029,2.166,.032,gold)
 for(let j=0;j<3;j++)sideStrip(m,s*1.047,1.292,-1.924+j*.222,.162,.053,cream)
}
function bookCart(m,c,s){
 // Front-facing spines step up towards an open-book emblem. The kerbside
 // shutter has its own runners, latch and canvas weather strip.
 const blue='#254e5a',linen='#f4d5a1'
 const X=1.047,z=-1.605
 sideStrip(m,s*X,1.669,-1.031,2.165,.916,blue)
 sideStrip(m,s*(X+.002),1.66,-1.031,2.092,.835,'#3f6466')
 for(const sign of sides){
  const left=[[0,-.212],[sign*.382,-.111],[sign*.382,.283],[sign*.086,.209],[0,.127]]
  flank(m,s,1.052,1.625,-.768,left,sign<0?cream:linen)
  flank(m,s,1.053,1.625,-.768,[[0,-.229],[sign*.394,-.132],[sign*.394,-.169],[0,-.271]],'#e4a348')
 }
 sideStrip(m,s*1.054,1.606,-.768,.015,.279,blue)
 for(const [u,h,tint] of [[-.235,.525,'#d7794a'],[-.087,.582,linen],[.064,.463,'#e8ac5b'],[.21,.49,'#9bb391']]){
  sideStrip(m,s*1.051,1.358+h*.5,z+u,.123,h,tint)
  sideStrip(m,s*1.052,1.424,z+u,.092,.023,cream)
  sideStrip(m,s*1.052,1.358+h-.075,z+u,.092,.035,blue)
 }
 for(const y of [1.188,2.155])m.box(s*1.061,y,-1.031,.034,.041,2.21,linen)
 if(s<0){
  m.box(-1.0675,1.723,-.142,.047,.368,.056,trim)
  m.box(-1.101,1.723,-.142,.02,.306,.031,nickel)
  for(let j=0;j<9;j++)sideStrip(m,-1.08,2.164,-1.978+j*.236,.231,.041,j%2?cream:'#db7f49')
 }
}
function vanRoof(m,c,mail){
 if(mail){
  // A rounded upper pod and shallow wind deflector on the cab; all seven
  // pressed ribs sit on the pod. The dark centre is the hatch gasket.
  loft(m,[[2.267,1.044,-2.29,.221,.096,'#dfaf45'],[2.3,1.043,-2.29,.221,.1,'#a8bf94'],
   [2.475,.971,-2.245,.19,.15,c.paint],[2.514,.86,-2.183,.156,.152,'#50866e']])
  for(let j=-3;j<=3;j++)m.box(j*.242,2.53,-1.279,.043,.032,1.663,'#74a489')
  m.box(0,2.533,-.168,1.32,.038,.375,trim)
  m.box(0,2.567,-.168,1.269,.03,.317,c.roof)
  for(const x of [-.455,0,.455])m.box(x,2.596,-.168,.034,.028,.297,'#6d937f')
  loft(m,[[2.105,.846,.334,1.571,.128,c.paint],[2.257,.815,.334,1.303,.121,'#3b8566'],
   [2.446,.746,.334,.677,.083,'#79a68b'],[2.479,.684,.334,.521,.056,c.roof]])
 }else{
  // Two waterproof paper bundles tied down to a shallow roof tray.
  // Rails land on the roof, cross bars on rails, packs on the tray.
  loft(m,[[2.267,1.057,-2.296,.235,.105,'#744238'],[2.318,1.047,-2.296,.235,.111,'#dec297'],
   [2.386,.957,-2.245,.202,.128,'#eed2a8']])
  for(const s of sides)m.box(s*.731,2.414,-1.023,.072,.056,2.086,trim)
  for(const z of [-1.716,-.345])m.box(0,2.463,z,1.715,.042,.108,nickel)
  m.box(0,2.502,-1.03,1.602,.036,1.48,'#905c3e')
  for(const [x,w,tint,accent] of [[-.384,.704,'#e4b47f','#af7149'],[.366,.722,'#78949a','#436773']]){
   m.box(x,2.59,-1.03,w,.14,1.355,tint)
   for(const s of sides){
    strip(m,x,2.596,-1.03+s*.679,w-.048,.017,accent)
    sideStrip(m,x+s*(w*.5+.001),2.579,-1.03,1.343,.022,accent)
   }
   m.box(x,2.663,-1.066,w*.516,.006,.461,cream)
   m.box(x,2.668,-.964,w*.437,.004,.088,accent)
   for(const z of [-1.118,-1.177])m.box(x,2.668,z,w*.361,.004,.019,trim)
  }
  for(const z of [-1.581,-.492]){
   m.box(0,2.67,z,1.58,.02,.067,'#314c53')
   for(const s of sides){
    m.box(s*.78,2.59,z,.02,.14,.067,'#314c53')
    m.box(s*.78,2.685,z,.055,.01,.095,nickel)
   }
  }
  // A narrow brow above the windscreen keeps the paper van distinct.
  m.box(0,2.119,1.427,1.67,.028,.685,c.roof)
  for(const x of [-.731,.731])m.box(x,2.149,1.427,.061,.032,.637,trim)
 }
}
function campusDelivery(m,c){
 const {paint}=c,mail=c.key==='bVan',cabColour=mail?paint:'#e3ae69'
 cabin(m,c,[
  [1.085,.99,.32,2.16,.17,trim],[1.297,.974,.349,2.115,.171,dark],
  [1.921,.909,.379,1.814,.156,mail?'#3c6161':'#355963'],[1.99,.89,.402,1.78,.148,'#678893']
 ])
 loft(m,[[1.956,.967,.273,1.905,.142,cabColour],[2.049,.961,.274,1.903,.141,cabColour],
  [2.105,.892,.295,1.823,.131,mail?'#62927a':c.roof]])
 // The vertical box walls are planar between z -2.14 and .09, matching
 // both sets of fitted door trim and the rear double doors.
 loft(m,[[1.108,1.044,-2.273,.224,.121,c.shadow],[1.161,1.044,-2.273,.224,.121,paint],
  [2.24,1.044,-2.273,.224,.121,paint],[2.267,1.044,-2.273,.224,.121,c.shadow]])
 for(const s of sides){
  m.rod([s*.961,1.15,2.061],[s*.876,1.979,1.761],.052,cabColour)
  m.rod([s*.971,1.129,.483],[s*.906,1.959,.483],.086,cabColour)
  m.box(s*1.054,1.094,.688,.028,.062,.188,trim)
  blade(m,c,[s*.15,1.331,2.112],[s*.677,1.452,2.054],.014,trim,4)
  if(mail)courier(m,c,s)
  else bookCart(m,c,s)
  for(const z of [-2.115,.087])m.box(s*1.058,1.697,z,.028,.86,.04,mail?'#407e64':'#e0b884')
  m.box(s*.456,1.675,-2.29,.872,1.02,.034,mail?'#448366':'#a65c40')
  m.box(s*.764,1.66,-2.314,.031,.895,.014,nickel)
  for(const y of [1.25,2.04])m.box(s*.84,y,-2.317,.117,.056,.02,trim)
  m.box(s*.09,1.523,-2.319,.088,.058,.024,trim)
  if(mail){
   strip(m,s*.456,1.88,-2.309,.55,.132,'#d4ac4c')
   strip(m,s*.456,1.885,-2.311,.417,.048,'#25483a')
   strip(m,s*.456,1.312,-2.309,.49,.033,cream)
  }else{
   strip(m,s*.443,1.89,-2.309,.51,.314,c.roof)
   for(let j=0;j<3;j++)strip(m,s*.443,1.978-j*.079,-2.311,.382-j*.058,.029,trim)
   for(let j=0;j<3;j++)strip(m,s*(.218+j*.176),1.307,-2.31,.137,.045,j%2?cream:'#eb9d5c')
  }
 }
 vanRoof(m,c,mail)
 const lid=mail?-2.293:-2.299
 strip(m,0,2.294,lid,.595,.052,'#842f26')
 m.using(c.stop,()=>strip(m,0,2.294,lid-.003,.556,.038,cream))
}
// A light covered shuttle, with two roof lights and a dedicated campus
// emblem. Its outward-folding door is on local -X, the driver's right.
function campusShuttle(m,c){
 const {paint,roof}=c,green='#2c6862',pine='#214c4a',leaf='#73a492',sun='#ffca58'
 loft(m,[[1.129,1.089,-2.447,2.445,.229,paint],[1.207,1.089,-2.447,2.445,.229,paint],
  [1.266,1.089,-2.447,2.445,.229,green],[1.329,1.083,-2.439,2.437,.227,roof]])
 cabin(m,c,[
  [1.329,1.061,-2.429,2.425,.221,trim],[1.443,1.061,-2.429,2.408,.213,pine],
  [2.227,1.038,-2.406,2.264,.194,'#446f73'],[2.329,1.031,-2.403,2.245,.192,'#6f999b']
 ])
 // The two green sun strips and the eaves shelter all four bays.
 loft(m,[[2.329,1.107,-2.471,2.391,.215,green],[2.375,1.109,-2.473,2.392,.215,pine],
  [2.397,1.109,-2.474,2.392,.216,'#dda753'],[2.498,1.07,-2.45,2.376,.229,roof],
  [2.559,.917,-2.306,2.209,.231,'#f5e6c4']])
 for(const s of sides){
  for(const z of [-2.149,-1.081,-.04,1.038,2.09]){
   m.rod([s*1.071,1.325,z],[s*1.046,2.333,z-(z>2?.121:0)],z< -2||z>2?.062:.042,roof,6)
  }
  for(const z of [-1.61,-.563,.49,1.524]){
   sideStrip(m,s*1.046,2.193,z,.941,.062,green)
   sideStrip(m,s*1.047,2.152,z,.941,.018,leaf)
   m.rod([s*1.063,1.527,z-.26],[s*1.047,2.061,z-.111],.014,'#709a99',4)
  }
  for(const y of [1.005,1.132])sideStrip(m,s*1.087,y,-1.584,.917,.038,roof)
  blade(m,c,[s*.16,1.469,2.409],[s*.802,1.596,2.387],.016,trim,5)
  blade(m,c,[s*.424,1.456,2.411],[s*.507,1.54,2.397],.011,nickel,4)
  // A paired timber-toned grab handle and a flush lower step.
  if(s<0){
   for(const z of [-1.029,-.56,-.091]){
    m.box(-1.097,.888,z,.024,.802,.035,pine)
    m.rod([-1.064,1.288,z],[-1.041,2.327,z],.02,pine,5)
   }
   for(const z of [-.637,-.483]){
    m.box(-1.11,1.532,z,.031,.365,.028,'#e3a43d')
    for(const y of [1.371,1.693]){
     const at=1.061-.023*max(0,y-.0215-1.443)/.784
     m.box(-(at+1.0945)*.5,y,z,1.0945-at,.043,.036,nickel)
    }
   }
   m.box(-1.112,.475,-.56,.069,.024,1.015,pine)
   sideStrip(m,-1.148,.475,-.56,.862,.017,'#ffe39c')
  }else{
   m.box(1.094,.823,-.313,.023,.254,.989,green)
   for(let j=0;j<6;j++)sideStrip(m,1.108,.821,-.661+j*.14,.062,.15,leaf)
  }
  // Trefoil growing from the page, painted at the front of the saloon.
  for(const d of sides)flank(m,s,1.088,1.006,.467,[[0,-.084],[.171*d,-.024],[.171*d,.057],[0,.017]],green)
  flank(m,s,1.089,1.006,.467,[[0,.036],[.037,.083],[0,.122],[-.037,.083]],cream)
  for(const z of [-1.089,.989]){
   m.box(s*.783,2.585,z,.069,.052,.994,'#e3ce98')
   m.box(s*.783,2.618,z,.051,.014,.926,enamel)
  }
 }
 // Two raised skylights stand on gaskets. The rear one has ventilation
 // louvres and the forward one a fine glazing bar. No rooftop AC block.
 for(const z of [-1.161,.988]){
  m.box(0,2.577,z,1.278,.036,1.364,'#9b906f')
  m.box(0,2.606,z,1.222,.022,1.315,'#d2c3a1')
  m.box(0,2.623,z,1.098,.012,1.216,z>0?'#578582':'#375d5b')
  m.box(0,2.642,z,.045,.026,1.216,roof)
  if(z<0){
   for(let j=0;j<5;j++)for(const s of sides)m.box(s*.287,2.642,z-.467+j*.23,.517,.026,.077,'#b0c6b4')
  }else{
   for(const s of sides){
    m.box(s*.284,2.642,z,.516,.026,.047,roof)
    for(const d of sides)m.box(s*.282,2.632,z+.282*d,.439,.006,.021,'#94b2a5')
   }
  }
 }
 // The route sign lies flush on the rake of the windscreen. Its own
 // campus emblem combines an open page with the morning sun.
 const rake=.144/.784
 const mount=2.408-rake*(2.104-1.443)+.0205*hypot(1,rake)
 m.group(0,2.104,mount,[-atan2(.144,.784),0,0],()=>{
  bezel(m,0,0,0,1.215,.273,.041,pine,.045)
  m.using(c.front,()=>{
   m.cyl(0,.024,.03,.073,.012,sun,12,1,[H,0,0])
   for(const d of sides){
    m.face([[0,-.098,.028],[d*.171,-.029,.028],[d*.171,.014,.028],[0,-.073,.028]],cream)
    strip(m,d*.361,.005,.028,.191,.023,sun)
    strip(m,d*.361,-.038,.028,.105,.014,cream)
   }
  })
 })
 bezel(m,0,2.367,-2.48,.748,.068,.012,green,.021)
 strip(m,0,2.366,-2.487,.667,.042,'#862c26')
 m.using(c.stop,()=>strip(m,0,2.366,-2.489,.642,.035,cream))
}
function car(spec,index){
 const c={...spec,index,root:new T.Group(),wheels:[],speed:0,wait:0,nextHorn:0,brake:0}
 const {paint,L,w,r,axle,kind,shadow,root}=c,cab=kind==='cab',bus=kind==='bus'
 root.name=c.name;group.add(root)
 c.front=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide});c.tail=new T.MeshBasicMaterial()
 c.port=new T.MeshBasicMaterial({color:0xffaf20,side:T.DoubleSide})
 c.starboard=c.port.clone();c.stop=new T.MeshBasicMaterial({color:0xff3b21,side:T.DoubleSide})
 c.body=make(c.name,m=>m.using(sheet,()=>{
  // Recess the lower skirt between the tyres and keep the hub on its own pivot.
  m.box(0,.532,0,.85,.428,2*L-.37,rubber)
  m.box(0,.661,0,2*w-.018,.514,axle*2-1.01,shadow,.061)
  for(const k of sides)m.box(0,.659,k*(axle+.514+(L-axle-.614)*.5),2*w-.062,.475,L-axle-.614,paint,.063)
  if(c.key==='bCab')capitalBelt(m,c)
  else loft(m,[
   [max(.805,2*r+.012),w-.036,-L+.121,L-.12,.22,shadow],[.896,w,-L+.069,L-.063,.226,paint],
   [1.144,w,-L+.082,L-.086,.219,paint],[1.22,w-.073,-L+.196,L-.196,.197,cab?c.roof:paint]
  ])
  for(const s of sides){
   bezel(m,0,.534,s*(L-.086),2*w-.139,.171,.185,trim,.077)
   bezel(m,0,.567,s*(L-.008),2*w-.276,.057,.046,nickel,.02)
   bezel(m,0,.644,s*(L-.014),.528,.169,.037,'#346569',.017)
   m.box(0,.681,s*(L+.01),.419,.027,.017,'#b0c6ae')
   m.box(s*(w-.024),.57,0,.049,.068,2*axle-1.056,cab?trim:cream)
   const z=cab?1.038:bus?1.94:1.752,y=bus?1.569:1.345
   m.rod([s*(w-.13),y-.126,z],[s*(w+.041),y,z],.037,trim)
   m.box(s*(w+.029),y,z,.163,bus?.248:.146,.136,paint,.047)
   m.box(s*(w+.029),y,z-.068,.132,bus?.193:.119,.026,nickel,.011)
   for(const k of sides){
    // Two concentric lips above the tyre. The paint stays fixed to the body.
    // Even a steered tyre stays inside its swept sphere. Keep the short
    // chord between neighbouring points outside that sphere.
    const x=s*(w-.043),clearance=(hypot(r,.128)+.006)/cos(PI/20)
    for(let j=0;j<10;j++){
     const a=j*PI/10,b=(j+1)*PI/10
     const rimAt=(t,d)=>[x,r+sin(t)*d,k*axle+cos(t)*d]
     m.face([rimAt(a,clearance+.043),rimAt(b,clearance+.043),rimAt(b,clearance+.096),rimAt(a,clearance+.096)],paint)
     m.face([rimAt(a,clearance),rimAt(b,clearance),rimAt(b,clearance+.043),rimAt(a,clearance+.043)],rubber)
    }
   }
   const lx=s*(w-.365)
   bezel(m,lx,.947,L-.075,.465,.277,.102,trim,.05)
   bezel(m,lx,.935,-L+.075,.423,.292,.102,shadow,.052)
   // The running lamp is separate from the amber outboard turn lens.
   bezel(m,lx+s*.163,.949,L-.01,.078,.17,.03,'#b76c23',.013)
   bezel(m,lx,.845,-L+.011,.325,.062,.031,'#ad5928',.018)
   m.using(c.front,()=>bezel(m,lx-s*.047,.97,L-.023,.289,.146,.073,'#fffdf1',.031))
   m.using(c.tail,()=>bezel(m,lx,.991,-L+.018,.328,.124,.062,cream,.029))
   m.box(s*(w+.005),1.128,axle-.51,.024,.066,.176,trim)
   sideStrip(m,s*(w+.018),1.128,axle-.51,.137,.039,'#cf8228')
   m.using(s>0?c.port:c.starboard,()=>{
    strip(m,lx+s*.163,.949,L+.008,.077,.159,amber)
    strip(m,lx,.845,-L-.008,.307,.06,amber)
    sideStrip(m,s*(w+.021),1.128,axle-.51,.143,.049,amber)
   })
   // A small reflector at the end of the bumper.
   strip(m,s*(w-.337),.528,-L-.018,.174,.041,'#bc3c28')
  }
  bezel(m,0,.932,L-.061,.734,.234,.052,trim,.032)
  for(let k=0;k<3;k++)m.box(0,.862+k*.072,L-.027,.621,.022,.021,nickel)
  m.cyl(0,.94,L-.004,.074,.034,enamel,9,1,[H,0,0])
  if(cab)taxi(m,c)
  else if(c.key==='xBus')campusShuttle(m,c)
  else if(bus)shuttle(m,c)
  else if(c.key==='bVan'||c.key==='xVan')campusDelivery(m,c)
  else delivery(m,c)
 }),false)
 coachwork(c)
 root.add(c.body)
 for(const s of sides){
  const template=wheel(c,s)
  for(const k of sides){
   const tyre=k<0?template:template.clone()
   // Ackermann steering on the front axle only. The shuttle needs a
   // slightly narrower front track at full lock to clear the valance.
   const x=s*(w-.194-(bus&&k>0?.066:0)),z=k*axle
   tyre.position.set(x,r,z);tyre.rotation.order='YXZ';root.add(tyre)
   c.wheels.push({tyre,x,z})
  }
 }
 // The static sun map is intentionally cached in world.js. A moving
 // contact shadow cannot be left in that map when the vehicle drives away.
 root.add(make('接地',m=>{
  m.ao(0,.017,-.056,3.42,L*2+1.47,.34,'#252533')
  m.ao(0,.02,0,2.95,L*2+.93,.58,'#161820')
  for(const {x,z} of c.wheels)m.ao(x,.022,z,.927,1.12,.57,'#201d23')
 },false))
 // The hull, lamp lenses and contact patches follow the chassis. Only
 // the vehicle and its four steering/rolling pivots change local pose.
 root.traverse(o=>{
  if(o===root||c.wheels.some(w=>w.tyre===o))return
  o.updateMatrix();o.matrixAutoUpdate=false
 })
 trimLights(c,0)
 return c
}


function caption(){
 const canvas=document.createElement('canvas');canvas.width=704;canvas.height=180
 const g=canvas.getContext('2d')
 g.font='900 113px "Arial Rounded MT Bold", "Avenir Next", "Arial Black", sans-serif'
 g.textAlign='center';g.textBaseline='middle';g.lineJoin='round'
 g.shadowBlur=12;g.shadowColor='#fff4d9';g.lineWidth=14;g.strokeStyle='#fff8e6'
 g.strokeText('beep beep!',352,92,653)
 g.shadowBlur=0;g.strokeStyle=g.fillStyle='#303437';g.lineWidth=2.4
 g.strokeText('beep beep!',352,92,653);g.fillText('beep beep!',352,92,653)
 const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace
 const o=new T.Sprite(new T.SpriteMaterial({map:tex,depthTest:false,depthWrite:false,fog:false,toneMapped:false}))
 o.name='beep beep!';o.renderOrder=110;o.visible=false;group.add(o);return o
}
function announce(c,dt){
 quiet=max(0,quiet-dt)
 if(!c||view.overview||S.opening||S.paused||reservation||document.hidden){
  owner=null;sign.visible=false;return
 }
 // The caption and the driver's patience have separate clocks. Leave
 // longer gaps on a prolonged stop, with a shared floor across the fleet.
 if(c!==owner||captionTime>=1.74){
  sign.visible=false;owner=null
  if(quiet||c.wait<max(1.25,c.nextHorn))return
  owner=c;captionTime=0;quiet=4.25
  c.nextHorn=c.wait+min(16,4.15+c.wait*.5)+.14*((3*c.index)%5)
  if(!S.silent&&O.air!==0){
   const nose=c.L*.72
   Bay.Audio?.fx?.('horn','car',{scale:.8,x:c.x+c.u*nose,z:c.z+c.v*nose})
  }
 }
 const t=captionTime;captionTime+=dt
 const jump=O.reduced?0:sin(PI*clamp(t/.157))+.76*sin(PI*clamp((t-.169)/.213))
 const width=max(3.86,min(6.87,119*view.w/view.width))*(1+jump*.065)
 sign.position.set(c.x,c.h+.977+jump*.265,c.z)
 sign.scale.set(width,width*180/704,1)
 sign.material.opacity=clamp((1.74-t)/.289)
 sign.visible=true
}

const width=1.2
function distance(p,q,l=p.L+.03){return distanceXY(p,q.x,q.z,l)}
function distanceXY(p,qx,qz,l){
 const dx=qx-p.x,dz=qz-p.z
 const x=abs(dx*p.v-dz*p.u)-width,z=abs(dx*p.u+dz*p.v)-l
 return x<=0||z<=0?max(x,z):sqrt(x*x+z*z)
}
// Side steps must end on the pavement even if there is no car in view.
function kerb(q){
 const k=cell(q.x,q.z)
 if(!nearRoad.has(k))return false
 for(let x=-1;x<=1;x++)for(let z=-1;z<=1;z++){
  const group=laneHash.get(k+x*256+z)
  if(!group)continue
  for(let i=0;i<group.length;i+=3){
   const {p,c}=group[i]
   if(abs(p.x-q.x)<4&&abs(p.z-q.z)<4&&distance(p,q,c.L+.15)<1.16)return true
  }
 }
 return false
}
function blocked(q,pad=0,from=Bay.player){
 if(!q||!nearRoad.has(cell(q.x,q.z)))return false
 for(const c of cars){
  const gap=distance(c,q)
  if(gap>=.825+pad)continue
  // A saved player or one already at the kerb must be able to step away.
  if(from&&gap>distance(c,from)+1e-7)continue
  return true
 }
 return false
}
// Separating axes of both car bodies, including mirrors.
function clearance(a,b,l=a.L+.03){
 const dx=b.x-a.x,dz=b.z-a.z,cs=abs(a.u*b.u+a.v*b.v),sn=abs(a.u*b.v-a.v*b.u),w=width,h=b.L+.03
 return max(abs(dx*a.u+dz*a.v)-l-cs*h-sn*w,abs(dx*a.v-dz*a.u)-w-sn*h-cs*w,
  abs(dx*b.u+dz*b.v)-h-cs*l-sn*w,abs(dx*b.v-dz*b.u)-w-sn*l-cs*w)
}
function travellerMargin(p,q,tr,l=p.L+.03,extra=0){
 const r=(tr.walk?.843:.82)+extra
 if(abs(p.x-q.x)>6||abs(p.z-q.z)>6)return 5
 let d=distance(p,q,l)-r
 if(!tr.walk){
  const long=tr.bike?1.26:.54,u=q.u??sin(q.a),v=q.v??cos(q.a)
  for(const delta of [long,-long])d=min(d,distance(p,{x:q.x+u*delta,z:q.z+v*delta},l)-r)
  if(tr.bike&&(!tr.rolling&&abs(q.d-tr.inset)<.15||abs(q.d-tr.length+tr.outset)<.15)){
   const side=q.side||1
   d=min(d,distance(p,{x:q.x-.96*v*side,z:q.z+.96*u*side},l)-.92-extra)
  }
 }
 return d
}
// Pick a mode before the trip clock starts. A driver stopped for a person
// cannot pull through them to make room for the tail of a new board or bike.
// If the mounting sweep is occupied, the caller books a walking trip instead.
// A car passing across the kerb may leave while the visitor waits on
// foot. Check its actual swept body (including mirrors and rear axle
// swing) at the route sampling pitch, not just its current heading.
function canPass(c,start,gap=1.10){
 const {n,poses,ds}=c.route,first=floor(c.d/ds)
 const l=c.L+.03
 if(distance(c,start)<gap)return false
 for(let j=1;j*ds<11;j++){
  const q=poses[(first+j)%n]
  if(distance(q,start,l)<gap)return false
 }
 return true
}
// A person who is already on asphalt must not be sent back through
// the car waiting for them. This filters candidate exits only. Normal
// reservation and dynamic collision processing still run on the trip.
const departureRadius=4.25 // include both lanes when stopped between two cars
function exitClear(a,b,refuge=0){
 const ex=b.x-a.x,ez=b.z-a.z
 for(const c of cars){
  const d=distance(c,a)
  if(d>departureRadius)continue
  if(refuge&&!canPass(c,b,refuge))return false
  const dx=a.x-c.x,dz=a.z-c.z
  const x=dx*c.v-dz*c.u,z=dx*c.u+dz*c.v
  const u=ex*c.v-ez*c.u,v=ex*c.u+ez*c.v,l=c.L+.03
  const ox=x-max(-width,min(width,x)),oz=z-max(-l,min(l,z))
  // A non-negative directional derivative means this whole straight
  // segment preserves or increases distance to the oriented car body.
  if(ox*u+oz*v>=-1e-8)continue
  if(d<.883)return false
  // Separating axes for the segment and a conservative padded car.
  const w=width+.905,h=l+.905
  if(min(x,x+u)>w||max(x,x+u)<-w||min(z,z+v)>h||max(z,z+v)<-h||
     abs(x*v-z*u)>w*abs(v)+h*abs(u))continue
  if(!canPass(c,a))return false
 }
 return true
}
function departure(tr){
 if(!tr?.track?.length||tr.mode==='walk'||!cars.length)return true
 const rig={bike:tr.mode==='bike',inset:tr.inset,outset:tr.outset,length:tr.length}
 const start=tr.track[0],limit=(tr.inset||0)+.38
 for(const c of cars){
  const gap=distance(c,start)
  if(gap>max(departureRadius,limit+2.35))continue
  const inLane=gap<=departureRadius&&!canPass(c,start)
  for(const q of tr.track){
   if(q.d>limit&&!inLane)break
   if(travellerMargin(c,q,rig)>=.04)continue
   if(inLane||!canPass(c,start))return false
   break
  }
 }
 return true
}
// A walker may already be inside the extra reservation cushion. Hold
// this car, and allow only a continuous departure that never reduces
// the physical clearance the manual controller had when they clicked.
function walkingExit(c,tr){
 if(!tr.walk)return -1
 let d=distance(c,tr.track[0])
 if(d<.825-1e-7||d>=.883)return -1
 let last=0
 for(let j=1;j<tr.track.length;j++){
  const a=tr.track[j-1],b=tr.track[j]
  // The distance to a convex body is convex on each line segment.
  // Its outward derivative is non-negative iff the segment is departing.
  const dx=a.x-c.x,dz=a.z-c.z,ex=b.x-a.x,ez=b.z-a.z
  const x=dx*c.v-dz*c.u,z=dx*c.u+dz*c.v
  const u=x-max(-width,min(width,x)),v=z-max(-c.L-.03,min(c.L+.03,z))
  if(u*(ex*c.v-ez*c.u)+v*(ex*c.u+ez*c.v)<-1e-8)return -1
  last=b.d
  if(distance(c,b)>=.883)break
 }
 return last
}
// Someone standing by a stopped car can be blocking its only exit.
// Test the two flanks of the body in its own frame. A corner alone
// suffices from the bonnet. From the doors we may need two corners.
// Check the *rounded* walk before assigning priority to either actor.
function aroundCar(a,offer){
 const near=cars.filter(c=>distance(c,a)<=departureRadius&&!canPass(c,a))
 if(!near.length)return
 const clear=track=>{
  for(const c of near){
   const exit=walkingExit(c,{track,walk:true})
   for(const q of track)if(q.d>exit&&distance(c,q)<.884)return false
  }
  return true
 }
 for(const c of near){
  const corner=(z,x)=>({x:c.x+c.u*z+c.v*x,z:c.z+c.v*z-c.u*x})
  const from=(a.x-c.x)*c.v-(a.z-c.z)*c.u
  const side=from<0?-1:1
  for(const end of [-1,1]){
   const z=end*(c.L+.03+1.28),x=side*(width+1.28)
   const one=corner(z,x),other=corner(z,-x)
   offer([one],clear)
   offer([other],clear)
   offer([one,other],clear)
  }
 }
}
function conflicts(tr){
 if(!tr?.track?.length)return false
 for(const q of tr.track){
  if(q.d<(tr.distance||0)-.3||!nearRoad.has(cell(q.x,q.z)))continue
  if(cars.some(c=>travellerMargin(c,q,tr)<.04))return true
 }
 return false
}
// A stationary rider's wheel may already occupy an approaching
// driver's only exit. If that car is also in the proposed line, the
// two would have to wait for each other. Measure its current footprint
// before making the ordinary reservation, including both bicycle tyres.
function pinch(tr){
 const start=tr.track[0],u=sin(start.a)*1.275,v=cos(start.a)*1.275
 const front={x:start.x+u,z:start.z+v},rear={x:start.x-u,z:start.z-v}
 const rig={...tr,bike:true,rolling:true}
 for(const c of cars){
  if(abs(c.x-start.x)>16||abs(c.z-start.z)>16)continue
  if(canPass(c,front,.86)&&canPass(c,rear,.86))continue
  let first=-1,last=-1,side=0,closest=.10
  const gap=q=>travellerMargin(c,q,rig)
  for(const q of tr.track){
   if(q.d>17)break
   const d=gap(q)
   if(d>=.5)continue
   if(first<0)first=q.d
   last=q.d
   if(d<closest){
    closest=d;side=(q.x-c.x)*cos(q.a)-(q.z-c.z)*sin(q.a)>0?1:-1
   }
  }
  if(side&&first>1.5&&last+5<tr.track[tr.j].d)return {first,last,side,gap}
 }
}
// Reserve the swept lane at each upcoming crossing. If a vehicle is already
// driving through, let it clear the crossing before the visitor reaches it.
// This avoids freezing a car on a distant crossing during the whole trip.
// When a manual walker is already in a motor lane, the safe route
// can start by stepping out of a car's way and later double back over
// the same strip at a zebra. Let the walker reach the kerb before
// waiting for the car. The driver remains stopped until that kerb.
function firstRefuge(c,tr,release,exit){
 if(!tr.walk||distance(c,tr.track[0])>departureRadius)return null
 const {poses,ds,n}=c.route,first=floor(c.d/ds)
 const l=c.L+.03,span=release-c.odometer
 let start=-1
 for(const q of tr.track){
  if(q.d>9)break
  const gap=distance(c,q)
  if(gap<.883&&q.d>exit)break
  let clear=gap>1.12
  if(clear)for(let j=1;j*ds<span+.25;j++){
   if(distance(poses[(first+j)%n],q,l)<1.12){clear=false;break}
  }
  if(!clear){start=-1;continue}
  if(start<0)start=q.d
  if(q.d>start+.24)return {start,stop:q.d}
 }
 return null
}
// Give a vehicle already inside the junction enough time to move
// out before stopping the incoming trip. A second car can otherwise
// occupy the trip while it waits for this holder to clear the junction.
function letThrough(b,c){
 const events=b.events[c.index]
 if(!events?.length||events[0].at-c.odometer>31||events[0].forCar)return
 let end=0
 while(end+1<events.length&&events[end+1].at-events[end].at<.81)end++
 const release=events[end].at+.44,span=release-c.odometer
 if(span>39)return
 const {poses,n,ds}=c.route,start=floor(c.d/ds)
 let hold=Infinity
 for(const k of b.tr.track){
  if(abs(k.x-c.x)>span+7||abs(k.z-c.z)>span+7)continue
  for(let j=0;j*ds<span+.47;j+=3){
   const a=j?poses[(start+j)%n]:c
   if(travellerMargin(a,k,b.tr,c.L+.03)<.58){hold=k.d;break}
  }
  if(hold<Infinity)break
 }
 if(hold<1.4)return
 events.splice(0,end+1)
 if(!isFinite(hold))return
 const prev=b.clearing.find(h=>h.car===c)
 if(prev){prev.release=max(prev.release,release);prev.hold=min(prev.hold,max(0,hold-.5))}
 else b.clearing.push({car:c,release,hold:max(0,hold-.5)})
 return true
}
// A stationary owner on its way out can stand aside if the
// other driver can pass its full footprint through the crossing.
function roomToPass(h,c){
 if(c.speed>.01)return false
 const a=h.car,l=a.L+.03,{poses,n,ds}=a.route,start=floor(a.d/ds)
 for(let j=0;j*ds<h.release-a.odometer+.5;j++){
  const q=j?poses[(start+j)%n]:a
  // Match drive's directional spacing with an extra sampling buffer.
  if(clearance(q,c,l)<(q.u*c.u+q.v*c.v>.36?.91:.37))return false
 }
 return true
}
// Queue discipline. A lead vehicle must not be stopped at a place
// that the follower itself has to reach to leave the rider's path.
// The two straight lanes of a T can run together when their swept
// footprints have a separating axis. Project the actual car bodies,
// including axle swing and mirrors, for the whole passage once per pair.
function divided(a,b){
 if(!b||a===b||a.indicator||b.indicator)return false
 if(a.pairs?.has(b))return a.pairs.get(b)
 const base=a.car.route.at(a.s)
 function extent(node){
  const c=node.car,r=c.route
  let lo=Infinity,hi=-Infinity
  for(let d=-node.stop-.4;d<12;d+=r.ds){
   const q=r.at(node.s+d)
   const z=(q.x-base.x)*base.v-(q.z-base.z)*base.u
   const h=(c.L+.03)*abs(q.u*base.v-q.v*base.u)+width*abs(q.u*base.u+q.v*base.v)
   lo=min(lo,z-h);hi=max(hi,z+h)
  }
  return {lo,hi}
 }
 const x=extent(a),y=extent(b)
 const clear=max(x.lo-y.hi,y.lo-x.hi)>1.09
 ;(a.pairs??=new Map()).set(b,clear)
 ;(b.pairs??=new Map()).set(a,clear)
 return clear
}
function queue(booking){
 for(const h of booking.clearing){
  const b=h.car,end=b.route.at(b.d+h.release-b.odometer)
  for(const c of cars){
   if(c===b)continue
   const stop=booking.events[c.index]?.[0]
   if(!stop||stop.forCar)continue
   const s=c.route.at(c.d+max(0,stop.at-c.odometer-.51))
   if(end.u*s.u+end.v*s.v<.8||clearance(end,{...s,L:c.L},b.L+.03)>.85)continue
   if((s.x-end.x)*end.u+(s.z-end.z)*end.v< -1)continue
   if(!letThrough(booking,c))continue
   for(const j of b.route.nodes){
    if(j.junction.owner!==j)continue
    const other=c.route.nodes.find(n=>n.junction===j.junction)
    if(other&&relative(c,other.s)>0&&relative(c,other.s)<relative(b,j.s))j.junction.owner=other
   }
  }
 }
}
// The same wheel contact is checked against hundreds of car poses.
// Project each tyre and the dismount side just once for this reservation.
// Keep these scratch coordinates out of the trip shared with the renderer.
function laneSamples(tr){
 const bins=new Map(),reach=tr.bike?1.26:.54
 for(const q of tr.track){
  const x=q.x,z=q.z,k=cell(x,z)
  if(!nearRoad.has(k))continue
  let bin=bins.get(k)
  if(!bin){
   bin={loX:x,hiX:x,loZ:z,hiZ:z,reachX:0,reachZ:0,points:[],end:0}
   bins.set(k,bin)
  }
  bin.loX=min(bin.loX,x);bin.hiX=max(bin.hiX,x)
  bin.loZ=min(bin.loZ,z);bin.hiZ=max(bin.hiZ,z)
  const u=tr.walk?0:q.u??sin(q.a),v=tr.walk?0:q.v??cos(q.a)
  const mount=tr.bike&&(!tr.rolling&&abs(q.d-tr.inset)<.15||abs(q.d-tr.length+tr.outset)<.15)
  const side=q.side||1
  bin.reachX=max(bin.reachX,abs(u*reach),mount?abs(.96*v*side):0)
  bin.reachZ=max(bin.reachZ,abs(v*reach),mount?abs(.96*u*side):0)
  bin.points.push({x,z,d:q.d,fx:x+u*reach,fz:z+v*reach,rx:x+u*(-reach),rz:z+v*(-reach),
    mount,sx:x-.96*v*side,sz:z+.96*u*side})
  bin.end=q.d
 }
 return bins
}
function laneMargin(p,q,l,walk){
 if(walk)return distanceXY(p,q.x,q.z,l)-.843
 let d=min(distanceXY(p,q.x,q.z,l),distanceXY(p,q.fx,q.fz,l),distanceXY(p,q.rx,q.rz,l))-.82
 if(q.mount)d=min(d,distanceXY(p,q.sx,q.sz,l)-.92)
 return d
}
function reserve(tr){
 if(!tr){reservation=null;return true}
 const booking={tr,events:[],clearing:[],exits:[]}
 const track=tr.track,bins=laneSamples(tr)
 for(const c of cars){
  const {poses,mod,ds,n}=c.route,reach=min(n,ceil((max(tr.duration||3,3)*9.6+18)/ds))
  const range=reach*ds+7,l=c.L+.03
  let intersects=false
  for(const bin of bins.values()){
   if(bin.loX-c.x>range||c.x-bin.hiX>range||bin.loZ-c.z>range||c.z-bin.hiZ>range)continue
   if(bin.points.some(q=>abs(q.x-c.x)<=range&&abs(q.z-c.z)<=range)){intersects=true;break}
  }
  if(!intersects)continue
  const exit=walkingExit(c,tr)
  let exiting=true,hold=Infinity,release=0
  const start=floor(c.d/ds),events=booking.events[c.index]=[],nearby=[]
  let lastCell
  for(let j=0;j<reach;j+=exiting?2:4){
   const a=j?poses[(start+j)%n]:c,k=cell(a.x,a.z)
   let until=-1,atKerb=-1,clearHere=true
   // Consecutive poses share a 4 m tile. Reuse only its candidate lists,
   // never the previous pose's clearance, heading, or release distance.
   if(k!==lastCell){
    lastCell=k;nearby.length=0
    for(let x=-2;x<=2;x++)for(let z=-2;z<=2;z++){
     const bin=bins.get(k+x*256+z)
     if(bin)nearby.push(bin)
    }
    nearby.sort((x,y)=>y.end-x.end)
   }
   // Conservative projection of the oriented car plus the largest
   // rider radius (.92), conflict margin (.70) and .01 rounding room.
   // Each bin also encloses every wheel and dismount offset in it.
   const rx=abs(a.u)*l+abs(a.v)*width+1.63,rz=abs(a.v)*l+abs(a.u)*width+1.63
   for(const bin of nearby){
    if(!exiting&&bin.end<=until)break
    const bx=min(5.84,rx+bin.reachX),bz=min(5.84,rz+bin.reachZ)
    if(bin.loX-a.x>bx||a.x-bin.hiX>bx||bin.loZ-a.z>bz||a.z-bin.hiZ>bz)continue
    const points=bin.points
    for(let i=points.length-1;i>=0;i--){
     const q=points[i]
     if(!exiting&&q.d<=until)break
     if(abs(q.x-a.x)>bx||abs(q.z-a.z)>bz||abs(q.x-c.x)>range||abs(q.z-c.z)>range)continue
     const margin=laneMargin(a,q,l,tr.walk)
     if(margin<(exiting?(j?.22:.10):.62))until=max(until,q.d)
     if(!j&&margin<.7){
      atKerb=max(atKerb,q.d)
      if(margin<.04&&q.d>exit)clearHere=false
     }
     if(exiting&&margin<.52)hold=min(hold,q.d)
    }
   }
   // The starting pose is already clear of the entire trip, but lies
   // inside the extra approach buffer. Hold the car at its current pose
   // instead of telling both actors to wait for the other to pass.
   if(!j&&clearHere&&until>=0&&travellerMargin(c,track[0],tr)<.7){
    until=-1
    if(exit>=0)booking.exits[c.index]={end:exit,at:c.odometer}
   }
   if(!j&&until<0&&atKerb>=0)events.push({at:c.odometer,until:atKerb+2.32})
   if(until<0)exiting=false
   else if(exiting)release=c.odometer+j*ds+ds*2
   else if(!release||c.odometer+j*ds>release+1.13)events.push({at:c.odometer+mod(a.d-c.d),until:until+2.32})
  }
  // Keep the visitor off the whole swept turn while this vehicle leaves,
  // including its rear wheels. Waiting on the centre line would lock both.
  if(release>0){
   const refuge=hold<.32&&firstRefuge(c,tr,release,exit)
   if(refuge){
    events.push({at:c.odometer,until:refuge.start})
    if(exit>=0)booking.exits[c.index]={end:exit,at:c.odometer}
   }
   booking.clearing.push({car:c,release,hold:refuge?refuge.stop:max(0,hold-.31)})
  }
 }
 queue(booking)
 for(const h of booking.clearing){
  for(const a of h.car.route.nodes){
   const d=relative(h.car,a.s)
   if(d<0||d>a.stop+h.release-h.car.odometer+.4)continue
   for(const c of cars){
    // Two drivers already clearing the same junction must never
    // reserve each other to stop. Their ordinary right of way applies.
    if(booking.clearing.some(k=>k.car===c))continue
    const q=c.route.nodes.find(n=>n.junction===a.junction)
    if(!q||divided(a,q))continue
    const ahead=relative(c,q.s),at=booking.events[c.index]?.[0]?.at-c.odometer
    if(ahead>-10.76&&ahead-at<6&&ahead-at> -11){
     if(ahead<0&&a.junction.owner===q&&roomToPass(h,c)){
      booking.events[c.index].unshift({at:c.odometer,until:Infinity,forCar:h})
      a.junction.owner=a
     }else if(ahead>6){
      booking.events[c.index].unshift({at:c.odometer+max(0,ahead-q.stop),until:Infinity,forCar:h})
     }else letThrough(booking,c)
    }
   }
  }
 }
 reservation=booking;return true
}
// On a long shared stretch, do not keep the original stop line after
// a bus has driven away from it. Re-check the remaining swept path,
// including the wheels and mounting side, before following the bus.
function pastTail(h,tr,q){
 const c=h.car,{poses,n,ds}=c.route,l=c.L+.03,first=floor(c.d/ds)
 for(let j=0;j*ds<h.release-c.odometer+.23;j+=2){
  const a=j?poses[(first+j)%n]:c
  for(let k=tr.idx;k<=min(q.index+1,tr.track.length-1);k++){
   if(travellerMargin(a,tr.track[k],tr,l)<.51)return false
  }
 }
 return true
}
function clearTrip(tr,q){
 if(!reservation||reservation.tr!==tr)return true
 for(const h of reservation.clearing){
  if(h.car.odometer>=h.release||h.hold>0&&q.d<=h.hold+1e-5)continue
  // A driver may already have stopped short for someone else. If the
  // remaining path is clear, hold the driver here and let the visitor go.
  const c=h.car
  if(!h.protected?.crosswalk&&pastTail(h,tr,q))continue
  if(c.speed>.11)return false
  let until=-1
  for(let i=tr.idx;i<tr.track.length;i++){
   const k=tr.track[i]
   const gap=travellerMargin(c,k,tr)
   if(gap<.04)return false
   if(gap<1.25)until=k.d
  }
  if(until>0)reservation.events[c.index].push({at:c.odometer,until:until+2.31})
  h.release=c.odometer
 }
 for(let j=tr.idx;j<=min(q.index+1,tr.track.length-1);j++){
  const k=tr.track[j]
  if(!nearRoad.has(cell(k.x,k.z)))continue
  for(const c of cars){
   if(travellerMargin(c,k,tr)>=.02)continue
   const exit=reservation.exits[c.index]
   if(exit&&c.odometer===exit.at&&k.d<=exit.end&&distance(c,q)>=distance(c,Bay.player)-1e-7)continue
   if(k.d<=tr.distance+.21&&distance(c,q)>distance(c,Bay.player)+1e-5)continue
   return false
  }
 }
 return true
}
function place(c,d){
 const r=c.route
 c.d=r.mod(d);Object.assign(c,r.at(c.d))
 c.root.position.set(c.x,0,c.z);c.root.rotation.y=c.a
}
function relative(c,s){
 const L=c.route.length
 return c.route.mod(s-c.d+L*.5)-L*.5
}
const starts={bus:[127.47,38.2],cab:[37.16,48.29],van:[74.2,64.07],bCab:[146,-15.86],bVan:[119.56,-25],xBus:[229,69.8],xVan:[214,52.72]}
const limits={bus:6.82,cab:8.12,van:7.23,bCab:8.43,bVan:7.09,xBus:6.96,xVan:7.59}
function start(c,p){
 c.route=itinerary(c);c.odometer=0;c.tour=0;c.signal=0
 c.stops=({bus:[[38.32,44.62,1.34],[108.12,60.40,1.5]],van:[[107.2,64.07,.78]],xBus:[[216.5,69.80,2.10]]}[c.key]||[])
  .map(([x,z,long])=>({at:c.route.nearest(x,z).s,long,done:-Infinity}))
 const d=c.route.nearest(...starts[c.key]).s
 for(let i=0;i<92;i++){
  place(c,d+i*2.21)
  if((!p||distance(c,p)>2.1)&&cars.every(b=>clearance(c,b)>1.25)&&
    !(Bay.Life?.visitors||[]).some(k=>distance(c,k)<1.32))break
 }
}
// An occupied crossing stays reserved edge to edge. The pedestrian
// already crossing must not stop midway to wait for a rider who is
// waiting for these same drivers to clear the next lane.
function crossingPriority(c){
 return !!(c.crosswalk&&reservation?.clearing.some(h=>h.car.odometer<h.release&&c.crosswalk.some(o=>distance(h.car,o.q)<o.r+8)))
}
function obstacles(p){
 const people=[]
 if(p&&nearRoad.has(cell(p.x,p.z))){
  // Only a stopped visitor directly blocking the lane can be prompted.
  // Crossing reservations and the whole marked zebra stay protected.
  const person={q:p,r:1,player:!reservation&&!Bay.Motion?.trip&&!view.overview&&!document.hidden&&!(p.speed>.34)&&
   (!view.mid||hypot(view.mid.x-p.x,view.mid.z-p.z)<max(view.w,view.h)*.65+3)}
  people.push(person)
  // Keep both exits of an occupied crossing open. A car already passing
  // over the stripes must finish clearing them before the whole row is held.
  if(!Bay.Motion?.trip)for(const [x,z,u,v,size] of survey.crossings){
   const along=(p.x-x)*u+(p.z-z)*v,across=(p.x-x)*v-(p.z-z)*u
   if(abs(along)>size*.5+.14||abs(across)>4.11)continue
   person.player=false
   const queue=[]
   for(let j=-5;j<=5;j++){
    const q={x:x+v*j*.84+u*along,z:z-u*j*.84+v*along}
    queue.push({q,r:1.22})
   }
   if(!cars.some(car=>queue.some(o=>distance(car,o.q)<1.06)))people.push(...queue)
  }
  if(p.ride>.013||p.cycle>.013){
   const d=p.cycle>.013?1.275:.58
   for(const k of sides)people.push({q:{x:p.x+sin(p.angle)*d*k,z:p.z+cos(p.angle)*d*k},r:.86,player:person.player})
  }
 }
 for(const c of Bay.Life?.visitors||[]){
  if(crossingPriority(c)){
   for(const h of reservation.clearing){
    if(h.release<=h.car.odometer||h.protected?.crosswalk)continue
    if(!c.crosswalk.some(o=>distance(h.car,o.q)<o.r+8))continue
    h.protected=c
    for(const m of reservation.tr.track){
     if(m.d>=h.hold)break
     if(c.crosswalk.some(o=>hypot(m.x-o.q.x,m.z-o.q.z)<3.56)){h.hold=max(0,m.d-.35);break}
    }
   }
  }
  if(c.crosswalk)people.push(...c.crosswalk)
  const q=c.root?.position||c
  if(nearRoad.has(cell(q.x,q.z)))people.push({q,r:1.049})
 }
 return people
}
// At each T give priority to traffic already in it, then to the first
// arrival, with the through lane winning a tie. Release after the tail clears.
function junctions(dt){
 for(const j of crossings){
  if(j.owner&&relative(j.owner.car,j.owner.s)<-10.76)j.owner=null
  // Admit a driver clearing the rider's lane when the junction
  // is free or its holder can still stop safely outside it.
  let priority=null
  if(reservation)for(const h of reservation.clearing){
   const remaining=h.release-h.car.odometer
   if(remaining<=0)continue
   const node=h.car.route.nodes.find(n=>n.junction===j)
   if(!node)continue
   const d=relative(h.car,node.s)
   if(d<=0||d>=node.stop+min(remaining+.4,11.37))continue
   priority=node
   if(!j.owner||j.owner===node)break
   const c=j.owner.car,ahead=relative(c,j.owner.s)
   if(ahead<-max(6,c.L+3.7)){j.owner=node;break}
   for(const e of reservation.events[c.index]||[]){
    if(e.until<reservation.tr.distance||e.forCar&&e.forCar!==h)continue
    const r=e.at-c.odometer
    if((e.forCar&&ahead>6.25+c.speed*c.speed/10.94)||(c.speed<.15&&abs(ahead)>6&&r<.68&&r>=-.22)){
     j.owner=node
     break
    }
   }
   break
  }
  let best=null,cost=Infinity
  for(const c of cars)for(const node of c.route.nodes){
   if(node.junction!==j)continue
   const d=relative(c,node.s)
   if(d< -10.76||d>node.stop+11.37){node.held=0;continue}
   node.held=(node.held||0)+dt
   const score=d/max(2.76,c.speed)+(node.indicator?.33:0)-node.held*1.36
   if(score<cost){best=node;cost=score}
  }
  if(!j.owner&&best)j.owner=priority&&relative(best.car,best.s)>best.stop-.05?priority:best
 }
}
function drive(c,people,dt){
 const {route:r}=c
 let room=Infinity,driver=null,player=false
 const rain=Bay.Climate?.weather==='rain',speedLimit=limits[c.key]*(rain?.81:1)
 let cruise=O.reduced?min(6.24,speedLimit):speedLimit
 c.signal=0
 for(const s of r.signals){
  const enter=relative(c,s.at),exit=relative(c,s.end)
  if(enter<max(5.75,c.speed*1.15)&&exit>-.11){c.signal=s.dir;break}
 }
 for(const a of r.nodes){
  const d=relative(c,a.s)
  if(a.junction.owner!==a&&d>-1&&d<a.stop+11.6&&!(reservation&&divided(a,a.junction.owner)&&reservation.clearing.some(h=>h.car===c&&h.release>c.odometer)))room=min(room,max(0,d-a.stop))
 }
 let platform=null
 for(const stop of c.stops){
  const d=relative(c,stop.at)
  if(c.odometer-stop.done<18||d<-.26||d>13)continue
  if(d<room){room=max(0,d);platform=stop}
 }
 if(c.dwell>0){c.dwell-=dt;room=0}
 for(const hit of reservation?.events[c.index]||[]){
  if(hit.until<reservation.tr.distance||hit.forCar&&hit.forCar.car.odometer>=hit.forCar.release)continue
  // The last reserved sample of a long trip can be almost one lap
  // ahead. A signed shortest-arc distance would mistake that event for
  // the current stop and prevent this car from clearing the crossing.
  const d=hit.at-c.odometer
  if(d>=-.22&&d<=12)room=min(room,max(0,d-.47))
 }
 const close=people.filter(({q})=>abs(q.x-c.x)<16&&abs(q.z-c.z)<16)
 const others=cars.filter(b=>c!==b&&abs(c.x-b.x)<18&&abs(c.z-b.z)<18)
 const first=floor(c.d/r.ds)+1
 let bend=.0
 for(let k=first;k*r.ds-c.d<12;k+=5){
  const p=r.poses[k%r.n],d=k*r.ds-c.d
  bend=max(bend,abs(p.k)*clamp(1.51-.143*d))
 }
 cruise=min(cruise,sqrt(3.21/max(.001,bend))*(rain?.91:1))
 if(close.length||others.length){
  const l=c.L+.03
  for(let j=first;j*r.ds-c.d<=min(room+.21,11.7);j+=2){
   const t=j*r.ds-c.d,q=r.poses[j%r.n]
   let hit=false
   for(const b of others){
    if(abs(b.x-q.x)>6.9||abs(b.z-q.z)>6.9)continue
    const spacing=clearance(q,b,l)
    const following=q.u*b.u+q.v*b.v>.36,allowance=following?.72:.182
    if(spacing>allowance||clearance(c,b)<allowance&&spacing>clearance(c,b)+.00001)continue
    hit=true;driver=b;break
   }
   if(!hit)for(const o of close){
    if(abs(q.x-o.q.x)>4.16||abs(q.z-o.q.z)>4.16)continue
    const gap=distance(q,o.q,l)
    if(gap>o.r||distance(c,o.q,l)<o.r&&gap>distance(c,o.q,l)+1e-7)continue
    hit=true
    // A platform, a junction hold or a queue can independently stop
    // the driver. Do not honk at someone walking alongside the mirrors.
    const dx=o.q.x-c.x,dz=o.q.z-c.z
    player=!!o.player&&room>.24&&dx*c.u+dz*c.v>c.L-.08&&abs(dx*c.v-dz*c.u)<width+.58
    break
   }
   if(hit){room=min(room,max(0,t-2*r.ds));break}
  }
 }
 if(driver&&room>1)cruise=min(cruise,driver.speed+room*.65)
 const wanted=min(cruise,sqrt(2*(rain?3.1:3.94)*max(0,room-.049)))
 const before=c.speed
 c.speed=max(0,min(before+(rain?2.34:3.16)*dt,max(before-5.47*dt,wanted)))
 const travel=max(0,min(room,(before+c.speed)*dt*.5))
 if(travel<.00001&&room<.06)c.speed=0
 if(platform&&room<.072&&c.speed<.048&&relative(c,platform.at)<.075){
  c.dwell=platform.long;platform.done=c.odometer
 }
 c.wait=player&&room<.135&&c.speed<.07?c.wait+dt:0
 if(!c.wait)c.nextHorn=0
 c.brake=wanted<before-.052||room<.155?.25:max(0,c.brake-dt)
 if(travel>0){
  const a=c.a
  if(c.d+travel>=r.length)c.tour++
  c.odometer+=travel
  place(c,c.d+travel)
  const turn=wrap(c.a-a)
  const rear=travel*sqrt(max(0,1-(c.turn*c.axle)**2))
  for(const {tyre,x,z} of c.wheels){
   const forward=rear-turn*x,lateral=turn*(z+c.axle)
   tyre.rotation.x=(tyre.rotation.x+hypot(forward,lateral)/c.r)%(2*PI)
  }
 }
}
function show(c,level,rain){
 const rear=sqrt(max(0,1-(c.turn*c.axle)**2))
 for(const {tyre,x,z} of c.wheels){
  tyre.rotation.y=z<0?0:atan2((z+c.axle)*c.turn,rear-x*c.turn)
 }
 trimLights(c,level)
 if(!S.silent&&Bay.Audio?.vehicle&&(!view.mid||hypot(view.mid.x-c.x,view.mid.z-c.z)<36)){
  Bay.Audio.vehicle('street-'+c.key,{kind:'car',x:c.x,z:c.z,vx:c.u*c.speed,vz:c.v*c.speed,speed:c.speed,wetness:rain?.84:0})
 }
}
function update(dt,p=Bay.player){
 if(!group)return
 updatePlatforms()
 if(S.opening||S.paused){sign.visible=false;return}
 const people=obstacles(p),n=max(1,ceil(dt/.0334))
 if(dt>0)for(let j=0;j<n;j++){
  junctions(dt/n)
  for(const c of cars)drive(c,people,dt/n)
 }
 const climate=Bay.Climate,level=max(climate?.lamps||0,.322*(climate?.rain||0))
 let front=null
 for(const c of cars){
  c.root.matrixWorldAutoUpdate=c.root.visible=!!(!view.mid||view.overview||hypot(view.mid.x-c.x,view.mid.z-c.z)<max(view.w,view.h)*1.301+12)
  if(c.root.visible)show(c,level,climate?.weather==='rain')
  if(c.wait>0&&(!front||front.wait<c.wait))front=c
 }
 announce(front,dt)
}
function init(v){for(const _ of assemble(v)){}}
function* assemble(v){
 if(group)return
 view=v;group=new T.Group();group.name='街区交通';group.matrixAutoUpdate=false;v.town.add(group)
 sign=caption();installPlatforms()
 for(const [i,spec] of fleet.entries()){
  yield
  const c=car(spec,i);start(c,Bay.player);cars.push(c)
  for(const node of c.route.nodes)node.car=c
 }
 update(0)
}
Bay.Traffic={init,assemble,pinch,update,aroundCar,crossingPriority,blocked,kerb,conflicts,exitClear,departure,reserve,clearTrip,cars,clearance,get caption(){return sign}}
})()
