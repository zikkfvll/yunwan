/* Two real contact rigs. Metres, +Y up, forward +Z. Chassis transforms and
   limbs use the same state, including when the user changes their mind. */
(()=>{
'use strict'
if(!window.THREE)return
const {T,V}=ModelKit,{smooth:s,Cast:{part,metal}}=Bay
const {min,max,sin,cos,PI,abs,hypot,sqrt}=Math
const lerp=(x,y,t)=>x+(y-x)*t,pt=(x,y,z)=>({x,y,z}),mix=(a,b,f)=>pt(lerp(a.x,b.x,f),lerp(a.y,b.y,f),lerp(a.z,b.z,f))
const sides=[-1,1],foot=k=>pt(.103*k,0,.022*k)
function group(p,n){const g=new T.Group();p.add(g);g.name=n;return g}
function create(scale=1){
 const root=new T.Group(),bike=group(root,'CAMP · IMPALA X'),board=group(root,'枫木 · 双翘板')
 root.scale.setScalar(scale);root.name='在路上'
 // Only the bicycle uses the rising inlay. The board appears all at once
 // in the rider's hand, already full-sized, with a brief warm glint.
 const cut={value:4},flat=metal.clone(),maple=metal.clone()
 maple.transparent=true;maple.forceSinglePass=true
 flat.onBeforeCompile=p=>{
   p.uniforms.uCut=cut
   p.vertexShader='varying float bayHeight;\n'+p.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\n bayHeight = (modelMatrix * vec4(transformed,1.)).y;')
   p.fragmentShader='uniform float uCut;varying float bayHeight;\n'+p.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\nif(bayHeight > uCut) discard; diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.99,.68,.22),.85*smoothstep(uCut-.056,uCut,bayHeight));')
 }
 Bay.Climate?.accent?.(flat,'rider')
 Bay.Climate?.accent?.(maple,'rider')
 const attach=(parent,id)=>{
   const m=part(id,false,parent===board?maple:flat);m.position.fromArray(m.geometry.userData.pivot)
   parent.add(m);return m
 }
 const frame=attach(bike,'impala'),front=attach(bike,'wheelFront'),back=attach(bike,'wheelBack'),crank=attach(bike,'crank'),pedals=sides.map(k=>attach(bike,'pedal'+k))
 front.position.set(0,.34,.586);back.position.set(0,.34,-.411);crank.position.set(0,.277,0)
 // Both tyres share the same 72 centreline vertices. Between successive
 // tread points a rotating polygon needs slightly less than its nominal
 // radius. Move the entire bike and its contact targets as one rigid unit.
 const tyre=front.geometry.attributes.position,tread=[]
 for(let i=0;i<tyre.count;i++){
  const y=tyre.getY(i),z=tyre.getZ(i)
  if(hypot(y,z)>.339)tread.push(y,z)
 }
 function bearing(spin){
  const u=cos(spin),v=sin(spin)
  let r=0
  for(let i=0;i<tread.length;i+=2)r=max(r,v*tread[i+1]-u*tread[i])
  return r||.34
 }
 const deck=attach(board,'maple'),rollers=[]
 for(const k of sides)for(const j of sides){const m=attach(board,'roller');m.position.set(k*.09,.033,j*.222);rollers.push(m)}
 let spinning=0,rolling=0
 function advance(mode,dist){
    if(mode==='bike')spinning=(spinning+dist/.34)%(PI*2)
    else rolling=(rolling+dist/.033)%(PI*2)
 }
 function hide(){root.visible=board.visible=bike.visible=false}
 function bicycle(t,theta=0,bank=0,side=1,dock=null){
   board.visible=false;root.visible=bike.visible=t>0
   // Mount from the free side of the kerb. One hand lifts the cross-body strap,
   // the other takes the hood. The frame stays at the surveyed parking point.
   const lift=s(.092,.278,t),lean=s(.133,.498,t),mount=s(.344,.747,t),seat=s(.662,.981,t),reach=s(.258,.53,t)
   const bx=(dock?.x||0)+side*(-.495+.19*s(.361,.622,t)+.305*s(.593,.855,t)),bz=(dock?.z||0)-.263+.257*s(.01,.337,t)+.006*mount
   const az=-side*.062*s(.12,.32,t)*(1-s(.37,.536,t))+bank*seat*.22
   const spin=spinning-.257*(1-s(.01,.337,t))/.34
   const fx=cos(az),fy=sin(az),roadY=fx*(bearing(spin)-.34)
   const pos=(x,y,z)=>pt(bx+x*fx-y*fy,roadY+x*fy+y*fx,bz+z)
   bike.position.set(bx,roadY,bz);bike.rotation.z=az
   front.rotation.x=back.rotation.x=spin
   crank.rotation.x=theta
   cut.value=root.position.y+(t>=.285?3:-.045+s(.008,.285,t)*1.195)*scale
   const hip=[side*(-.016*sin(PI*mount)-.01*sin(PI*lean)),.9-.057*sin(PI*lean)+.129*s(.449,.622,t)-.027*seat,-.018*lean-.16*seat+.049*sin(PI*mount)]
   hip[0]+=-fy*seat;hip[1]+=roadY*s(.447,.591,t)-(1-fx)*seat
   const feet=[],hands=[],knees=[]
   for(let i=0;i<=1;i++){
     const k=sides[i],pedal=pedals[i]
     pedal.position.set(k*.138,.277-k*.17*cos(theta),-k*.17*sin(theta))
     const tip=pos(.134*k,.979,.471)
     if(k===1){
       const grasp=pt(.028,1.166+.101*lift,.192+.261*lean)
       const hand=mix(grasp,tip,reach);hand.y+=.077*sin(PI*reach)+.125*reach*(1-s(.806,.944,t));hand.x+=.119*sin(PI*reach)+.115*reach*(1-s(.61,.858,t))+.061*sin(PI*s(0,.152,t));hand.z+=.063*(1-s(.1,.18,t))+.034*sin(PI*lift)
       hands.push({...hand,w:s(.003,.158,t),grip:.43*s(.093,.187,t)*(1-reach)+.713*reach,down:reach,elbow:[.715,-1,-.055]})
     }else hands.push({...tip,y:tip.y+.21*sin(PI*s(.062,.412,t))+.052*(1-s(.416,.823,t)),z:tip.z,w:s(.058,.423,t),grip:.713*s(.317,.435,t),down:lean,elbow:[-.562,-1,-.23]})
     const end=pos(k*.156,pedal.position.y+.010986828125,pedal.position.z-.085)
     let shoe=foot(k),direction=[k*.182,.08,1]
     if(k===-side){
       const raise=s(.388,.604,t),across=s(.566,.742,t),drop=s(.712,.918,t)
       shoe=mix(shoe,pt(-.088*side,1.009,-.772),raise);shoe.z-=.206*sin(PI*raise)
       shoe.x-=side*.299*across;shoe.x+=side*.009*sin(PI*raise);shoe.z+=.076*across;shoe.y-=.052*across
       shoe=mix(shoe,end,drop)
       shoe.pitch=-.343*sin(PI*drop)-.527*sin(PI*raise)
       shoe.turn=side*(.673*sin(PI*raise)-.49*sin(PI*drop))
       const swing=sin(PI*s(.372,.92,t)),turn=s(.454,.622,t),turnIn=s(.697,.83,t)
       direction=[side*(-.085-.916*s(.502,.613,t)*(1-s(.749,.886,t))),.01-.38*swing+.533*turn*(1-turnIn),1-.805*turn*(1-turnIn)]
     }else{
       const weight=s(.447,.591,t)
       shoe=mix(shoe,end,weight)
       shoe.y+=.105*sin(PI*weight);shoe.x+=side*.046*sin(PI*weight)
     }
     if(dock){const grounded=1-s(k===-side?.385:.447,k===-side?.607:.591,t);shoe.x+=dock.sx*grounded;shoe.z+=dock.sz*grounded}
     feet.push({...shoe,w:s(.001,.169,t)});knees.push(direction)
   }
   return {cycle:t,lift,hip,feet,hands,knees,saddle:{x:bx,z:bz,bank:fy,weight:s(.724,.811,t)},torso:[.615*lean+.248*seat,-.013-.25*sin(PI*lean)+.013*seat,.056*sin(PI*mount)+az*seat],head:-.064-.502*lean-.159*seat}
 }
 const balance=V(),spine=new T.Euler(0,0,0,'YXZ')
 function skate(t,phase=0,bank=0,press=0,speed=0,push=0,dock=null){
   bike.visible=false;root.visible=board.visible=t>.038
   const lower=s(.123,.414,t),sole=s(.429,.64,t),finish=s(.697,.987,t),shift=s(.494,.956,t)
   const a=-1.519*(1-lower),c=cos(a),u=sin(a),hold=1-s(.18,.314,t)
   // First set the kicktail down. Pivot onto the rear axle and then all
   // four tyres. The support points come from the exported maple mesh.
   // Quantised tyres have a maximum radius of 33.036 mm.
   const y=max(-.407959*u-.1435547*c,-.222*u+.033*(1-c)+.00004,0)+.104*(1-s(.065,.235,t))
   const x=(dock?.x||0)-.372+.131*s(.158,.349,t)+.055*s(.315,.455,t)+.186*s(.439,.622,t)
   const z=(dock?.z||0)+.064*(1-lower)+.044*sin(PI*lower)
   board.position.set(x,y,z);board.rotation.set(a,0,0)
   for(const m of rollers)m.rotation.x=rolling
   maple.opacity=s(.038,.117,t)
   maple.emissive.setRGB(.14,.06,.017).multiplyScalar(1-s(.07,.18,t))
   const reach=1-s(.243,.333,t)
   const grab={x:min(x+.117+.032*(1-s(0,.073,t)),-.233),
     y:y+.129*c-.353*u+.116*s(.172,.268,t),z:z+.129*u+.353*c,
     w:hold*s(.005,.063,t),grip:.225*hold*s(.016,.067,t),elbow:[-.421-.084*reach,-1,-.91+.326*reach]}
   // Shift support from the front shoe to the road foot, then onto the
   // deck at .64. The other foot cannot lift until that weight transfer.
   const prep=s(.061,.173,t),kick=s(.64,.814,t),rear=s(.722,.993,t),stance=s(.60,.83,t)
   // The two sole angles meet the curved grip tape at different heights.
   const feet=[
    {x:-.103+.053*s(.178,.31,t)+.088*sole,y:.181*s(.173,.381,t)-.0649*sole,
      z:lerp(-.022,.135,sole),turn:lerp(-.09,-.908,sole),w:s(.002,.061,t)},
    {x:lerp(.103,.235,prep)-.188*rear,
      y:.025*sin(PI*prep)+.11515*rear+.121*sin(PI*rear)+.073*s(.64,.71,t)*(1-s(.795,.86,t)),
      z:.022+.066*prep-.357*kick+.098*rear,turn:.088-1.349*rear,w:s(.001,.093,t)}
   ]
   // The front foot stays bolted to the tape. The rear shoe clears the
   // rail, plants from .32 to .58, rolls off its toe, and comes back over
   // the deck. Motion can cancel the stroke by running this phase backwards.
   const p=t>=.9999?max(0,min(1,push)):0
   const out=s(.007,.168,p)-s(.76,.987,p),load=s(.012,.367,p)-s(.48,.91,p)
   const stroke=s(.233,.622,p)-s(.622,.98,p),recovery=s(.58,.729,p)-s(.729,.984,p)
   if(p>0&&p<1){
     const leg=feet[1],toe=.406*(s(.464,.623,p)-s(.623,.813,p))
     const sweep=s(.27,.648,p)
     leg.x+=.16*out+.024*(s(.011,.145,p)-s(.58,.68,p))
     leg.z+=.335*s(.104,.27,p)-.506*sweep+.171*s(.648,.99,p)
     leg.turn+=1.285*(s(.011,.246,p)-s(.749,.983,p))
     leg.pitch=toe
     // The foremost flat outsole vertex is 178.955 mm ahead of its pivot.
     leg.y=.11515*(1-s(.144,.32,p)+s(.58,.763,p))+.064*sin(PI*s(0,.296,p))+.071*recovery+.178955078125*sin(toe)
   }
   if(dock)for(let j=0;j<2;j++){
    const f=feet[j],move=j?s(.601,.809,t):s(.18,.453,t)
    f.x+=lerp(dock.sx,dock.x,move);f.z+=lerp(dock.sz,dock.z,move)
   }
   const moving=s(0,5.6,speed),sway=.34+.66*moving
   const rhythm=sin(phase)*sway,follow=cos(phase+.29)*sway,turn=bank/.18
   const hip=[.043*sin(shift*PI)-.025*load,
    .9-.021*prep-.059*sin(PI*lower)+.091*s(.63,.909,t)-.037*sin(PI*s(.515,.79,t))-.111*press-.134*load-.047*stroke,
    .041*sole-.041*kick-.039*press+.046*load]
   const torso=[.018+.315*sin(PI*lower)+.193*sole+.19*press+.168*load+.075*stroke+.021*follow*finish,
    -.013-.62*shift+.055*rhythm*finish+.22*load-.086*stroke,
    .149*sin(PI*lower)-.068*sin(PI*kick)+bank*shift+.021*follow*finish+.042*load]
   // One arm leads, the other counters the push. Weight transfers into the
   // outside arm in a turn. Targets use chest space, transformed for IK.
   spine.set(...torso,'YXZ')
   const hands=[grab],swing=sin(PI*kick)+stroke-.67*load,tuck=s(.581,.724,t)-s(.806,.968,t)
   for(let i=0;i<2;i++){
     const k=sides[i],outer=max(0,k*turn),wave=k<0?-rhythm:sin(phase-.51)*sway
     balance.set(k*(.343+.044*outer+.032*wave+.014*press+.009*stroke),
       -.028+.09*wave+.075*outer+.044*press+.044*stroke+.016*load,
       .026+k*.129+.064*follow+.081*k*swing-.024*load+.027*press)
     balance.applyEuler(spine)
     if(i===0&&t<.333)continue
     // The near wrist must pass outside the rising knee, even when
     // steering into the free leg on the opposite arm beat.
     const free=i?s(.018,.179,p)-s(.413,.606,p):0
     const hx=hip[0]+balance.x+max(0,.316-hip[0]-balance.x)*free,hz=hip[2]+balance.z
     const limit=min(1,.409/hypot(hx,hz)),w=s(i ? .104 : .333,i ? .715 : .632,t)
     hands[i]={x:hx*limit,y:hip[1]+balance.y+.041*free,z:hz*limit,
       w,grip:w*(.081+.046*wave+.11*load),
       elbow:[k*lerp(.421,i ? .886-.101*tuck-.026*free : .58,w),lerp(-1,i?-.47:-1.14,w),lerp(-.91,i?-.82:-.73,w)]}
   }
   return {board:t,feet,hands,bank,press,hip,torso,
    knees:[[lerp(-.129,-.58,stance)+.079*(s(.142,.26,t)-s(.452,.595,t))+.209*load,.026,1],
           [lerp(-.236,.12,stance)+.316*(s(.136,.218,t)-s(.676,.806,t))+.084*out,.023,1]]}
 }
 hide()
 function dispose(){root.removeFromParent();flat.dispose();maple.dispose()}
 return {root,bike,frame,board,deck,rollers,front,back,crank,pedals,bicycle,skate,advance,hide,dispose}
}
Bay.Rides={create}
})()
