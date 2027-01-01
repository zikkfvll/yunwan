/* 北京 · 临街胡同小建筑（双开间：西侧布棚卷帘报刊铺、东侧门廊红木门与投信口）
 * 世界包围盒严格约束在 x[98.8, 115.6] z[-44.26, -38.05] y[0, 6.5] 内，正面朝 +z。
 * 挂接接口：Bay.Hutong.init(view)、Bay.Hutong.update(dt, player)
 */
(()=>{
'use strict'
const T=window.THREE,B=window.Bay,K=window.ModelKit
if(!T||!B||!K)return
const {V,make,blob}=K
const {PI,sin,cos,abs,min,max,hypot,atan2,exp}=Math
const H=PI/2,TAU=PI*2
const clamp=(v,a,b)=>max(a,min(b,v))

// 场地原点与硬边界（单位与云湾四城一致）
const CX=107.2,CZ=-41.155
const BOUNDS={minX:98.8,maxX:115.6,minZ:-44.26,maxZ:-38.05,minY:0,maxY:6.5}
const RADIUS=9.5

// 京味克制色板（衔接 B1 灰砖院门、B3 修车铺与北京绿信邮车 #26735a / #164b3d / #dfaf45）
const P={
 stone:'#898f8d',stoneD:'#6c7271',stoneL:'#a0a6a3',stoneStep:'#7c8280',
 brick:'#7b8181',brickD:'#63696b',brickL:'#909593',brickM:'#6f7576',mortar:'#a8a498',
 plaster:'#cfc8b8',plasterD:'#beb7a7',plasterS:'#b3ac9c',
 tile:'#475358',tileD:'#364146',tileL:'#5c696e',tileHi:'#6e7b7e',ridge:'#505d62',ridgeCap:'#738083',
 wood:'#784932',woodD:'#563424',woodL:'#986241',rafter:'#653e2b',
 redDoor:'#a33324',redDoorD:'#7f251b',redDoorL:'#b9402e',redFrame:'#692119',
 brass:'#d4a251',brassD:'#9e7333',iron:'#363f42',ironL:'#546064',
 shutter:'#8f9b9a',shutterL:'#a2aeac',shutterD:'#6d797a',shutterBox:'#5e6b6d',
 awningA:'#e3d6ba',awningB:'#3a6757',awningTrim:'#2b4e42',
 postGreen:'#26735a',postDark:'#164b3d',postSage:'#8eb099',postGold:'#dfaf45',
 glassDay:'#35525d',glassDeep:'#233b44',glassLit:'#ffdca0',
 paperA:'#f2ead7',paperB:'#e2d6bc',paperC:'#d39647',paperD:'#bd5a3e',paperE:'#3d7c64',
 pot:'#a75538',potD:'#7c3d28',leafA:'#4a7048',leafB:'#628647',mumA:'#de7a35',mumB:'#edb44c',
 doveBody:'#8f9ba5',doveWing:'#58646f',doveNeck:'#4d726b',doveChest:'#d8d5ca',doveBeak:'#d68c45',
 lanternPaper:'#f8ebd0',lanternCap:'#4d2c20',
 zhaoRed:'#b33728',zhaoGold:'#dfb052',zhaoWood:'#703224'
}

let hostView=null,root=null
let bodyMat=null,roofMat=null,glassMat=null,lanternMat=null,haloMat=null,aoMats=[]
let zhaoPivot=null,pigeonHead=null,pigeonBody=null,haloMesh=null
let fadeMask=null,fadeCtrl=null,fadeDrop=0,fadeQueued=false,lastFadeX=NaN,lastFadeZ=NaN
let clock=0,swayAngle=0,swayVel=0,swaySide=0,swaySideVel=0
const air={}
const tmpColor=new T.Color()

// 四边形辅助（按逆时针外部法线排列，保证 FrontSide / 阴影法线一致）
function quad(m,a,b,c,d,col){m.face([a,b,c,d],col)}

// 局部灰砖浮雕块（克制点缀，避免整墙碎面，兼顾砖垛与勒脚质感）
function brickPatch(m,x0,y0,z,faceAxis,dir,cols,rows,bw,bh,bd,seed=1){
 const tones=[P.brick,P.brickD,P.brickL,P.brickM]
 let s=seed>>>0
 const next=()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296}
 for(let r=0;r<rows;r++){
  const stagger=(r%2)*(bw*.5)
  for(let c=0;c<cols;c++){
   if(next()<.28)continue
   const u=x0+c*(bw+.024)+stagger
   const y=y0+r*(bh+.022)
   const col=tones[(r*3+c*5+seed)%tones.length]
   const jut=bd*(.75+.35*next())
   if(faceAxis==='z')m.box(u,y,z+dir*jut*.5,bw,bh,jut,col)
   else m.box(z+dir*jut*.5,y,u,jut,bh,bw,col)
  }
 }
}

// 砖垛（含石勒脚、砖身、顶部叠涩冰盘檐）
function brickPier(m,cx,cz,w,d,y0,y1,corbel=true){
 const h=y1-y0
 m.box(cx,y0+h*.5,cz,w,h,d,P.brick)
 // 下部石质/深砖勒脚
 m.box(cx,y0+.22,cz,w+.06,0.44,d+.06,P.stoneD)
 m.box(cx,y0+.46,cz,w+.03,0.05,d+.03,P.stoneL)
 // 砖垛竖向砖纹层带
 for(let y=y0+.72;y<y1-.42;y+=.46){
  m.box(cx,y,cz,w+.02,0.055,d+.02,P.brickD)
 }
 if(corbel){
  // 三层叠涩墀头砖线，承托檐口
  m.box(cx,y1-.22,cz,w+.06,0.08,d+.06,P.brickM)
  m.box(cx,y1-.13,cz,w+.12,0.08,d+.12,P.brickL)
  m.box(cx,y1-.04,cz,w+.18,0.08,d+.18,P.brickD)
 }
}

// 硬山双坡灰瓦屋顶（含真实物理瓦垄、瓦当、正脊、博风垂脊与翘头）
// 辅助函数：求屋面在任意局部 z 处的准确坡面高度（带 0.075 举折微凹）
function roofSurfaceY(cfg,z){
 const {zBack,zFront,zRidge,yEave,yRidge}=cfg
 const side=z>=zRidge?1:-1
 const run=side>0?(zFront-zRidge):(zRidge-zBack)
 const t=clamp(abs(z-zRidge)/run,0,1)
 const sag=.075
 const yMid=(yEave+yRidge)*.5-sag
 return t<=.5?yRidge+(yMid-yRidge)*(t*2):yMid+(yEave-yMid)*((t-.5)*2)
}

function buildPitchedRoof(m,cfg){
 const {x0,x1,zBack,zFront,zRidge,yEave,yRidge,rafterZ,rafterY,hasLeftCap=true,hasRightCap=true}=cfg
 const len=x1-x0,cx=(x0+x1)*.5
 const runF=zFront-zRidge,runB=zRidge-zBack
 const rise=yRidge-yEave
 const deckT=.12

 // 1. 屋面厚底板（双坡折面 + 略微凹曲举折感，两侧局部 +Y 均朝天）
 function slopedDeck(side){
  const run=side>0?runF:runB,sag=.075
  const zMid=zRidge+side*run*.5,yMid=yEave+rise*.5-sag
  const zEnd=side>0?zFront:zBack
  for(const [za,ya,zb,yb] of [[zRidge,yRidge,zMid,yMid],[zMid,yMid,zEnd,yEave]]){
   const dz=abs(zb-za),dy=ya-yb,sl=hypot(dz,dy)
   const rotX=side*atan2(dy,dz)
   const zm=(za+zb)*.5,ym=(ya+yb)*.5
   m.box(cx,ym,zm,len,deckT,sl+.03,P.tileD,0,[rotX,0,0])
   m.box(cx,ym-deckT*.55,zm,len-.08,.035,sl-.02,P.woodD,0,[rotX,0,0])
  }
 }
 slopedDeck(1)
 slopedDeck(-1)

 // 2. 物理瓦垄（筒瓦长条 + 檐口瓦当与滴水）
 const pitch=.32
 const count=Math.max(4,Math.floor((len-.28)/pitch))
 const step=(len-.32)/count
 for(let i=0;i<=count;i++){
  const rx=x0+.16+i*step
  const tileCol=i%3===0?P.tileL:i%2===0?P.tile:P.tileHi
  for(const side of [1,-1]){
   const run=side>0?runF:runB,sag=.075
   const zMid=zRidge+side*run*.5,yMid=yEave+rise*.5-sag
   const zEnd=side>0?zFront:zBack
   for(const [za,ya,zb,yb] of [[zRidge,yRidge,zMid,yMid],[zMid,yMid,zEnd,yEave]]){
    const dz=abs(zb-za),dy=ya-yb,sl=hypot(dz,dy)
    const rotX=side*atan2(dy,dz)
    m.box(rx,(ya+yb)*.5+.072,(za+zb)*.5,.092,.072,sl+.01,tileCol,0,[rotX,0,0])
   }
   m.cyl(rx,yEave+.058,zEnd-side*.02,.054,.058,P.tileHi,7,1,[H,0,0])
   if(i<count){
    m.box(rx+step*.5,yEave-.01,zEnd-side*.015,step-.11,.045,.04,P.tileD)
   }
  }
 }

 // 3. 前檐椽头（支撑屋檐的实木圆椽）
 const rCount=Math.floor((len-.5)/.48)
 const rStep=(len-.6)/rCount
 for(let i=0;i<=rCount;i++){
  const rx=x0+.30+i*rStep
  m.cyl(rx,rafterY,rafterZ,.042,.42,P.rafter,6,1,[H,0,0])
 }
 m.box(cx,yEave-.05,zFront-.09,len-.06,.075,.075,P.woodD)
 m.box(cx,yEave-.05,zBack+.09,len-.06,.075,.075,P.woodD)

 // 4. 正脊（多层青灰瓦脊 + 脊腰阴影 + 脊顶亮边 + 端头翘头吻兽）
 m.box(cx,yRidge+.08,zRidge,len-.04,.13,.22,P.ridge)
 m.box(cx,yRidge+.16,zRidge,len-.08,.07,.16,P.tileD)
 m.box(cx,yRidge+.22,zRidge,len+.04,.075,.24,P.ridgeCap)
 for(let x=x0+.35;x<x1-.3;x+=.56){
  m.box(x,yRidge+.16,zRidge,.04,.075,.185,P.tileL)
 }
 const caps=[]
 if(hasLeftCap)caps.push([x0+.08,-1])
 if(hasRightCap)caps.push([x1-.08,1])
 for(const [ex,dir] of caps){
  m.box(ex,yRidge+.29,zRidge,.22,.13,.24,P.ridge)
  m.box(ex+dir*.04,yRidge+.35,zRidge,.16,.075,.22,P.ridgeCap)
 }

 // 5. 山墙博风垂脊（压住两坡边瓦，防止薄片感）
 const verges=[]
 if(hasLeftCap)verges.push(x0+.06)
 if(hasRightCap)verges.push(x1-.06)
 for(const vx of verges){
  for(const side of [1,-1]){
   const run=side>0?runF:runB,sag=.075
   const zMid=zRidge+side*run*.5,yMid=yEave+rise*.5-sag
   const zEnd=side>0?zFront:zBack
   for(const [za,ya,zb,yb] of [[zRidge,yRidge,zMid,yMid],[zMid,yMid,zEnd,yEave]]){
    const dz=abs(zb-za),dy=ya-yb,sl=hypot(dz,dy)
    const rotX=side*atan2(dy,dz)
    m.box(vx,(ya+yb)*.5+.105,(za+zb)*.5,.16,.13,sl+.06,P.ridge,0,[rotX,0,0])
    m.box(vx,(ya+yb)*.5+.175,(za+zb)*.5,.18,.045,sl+.08,P.ridgeCap,0,[rotX,0,0])
   }
   m.box(vx,yEave+.12,zEnd-side*.06,.17,.11,.15,P.ridgeCap)
  }
 }
}

// 精准贴合举折屋面的硬山山墙上部填充（杜绝屋顶与墙体间的三角形缝隙或穿模）
function gableFill(m,x,z0,z1,yBase,thick,roofCfg,col){
 const xL=x-thick*.5,xR=x+thick*.5
 const zMidB=(roofCfg.zBack+roofCfg.zRidge)*.5
 const zMidF=(roofCfg.zFront+roofCfg.zRidge)*.5
 const zs=[z0]
 for(const z of [zMidB,roofCfg.zRidge,zMidF])if(z>z0+.04&&z<z1-.04)zs.push(z)
 zs.push(z1)
 const top=zs.map(z=>roofSurfaceY(roofCfg,z)-.03)
 for(let i=0;i<zs.length-1;i++){
  const za=zs[i],zb=zs[i+1],ya=top[i],yb=top[i+1]
  // +X 外表面（朝右正交相机）
  quad(m,[xR,yBase,zb],[xR,yb,zb],[xR,ya,za],[xR,yBase,za],col)
  // -X 外表面
  quad(m,[xL,yBase,za],[xL,ya,za],[xL,yb,zb],[xL,yBase,zb],col)
  // 顶斜边封闭
  quad(m,[xL,ya,za],[xR,ya,za],[xR,yb,zb],[xL,yb,zb],P.brickD)
 }
 // 前后立边封口（当墙端高于檐口时严密闭合）
 quad(m,[xL,yBase,z1],[xR,yBase,z1],[xR,top[top.length-1],z1],[xL,top[top.length-1],z1],P.brickD)
 quad(m,[xR,yBase,z0],[xL,yBase,z0],[xL,top[0],z0],[xR,top[0],z0],P.brickD)
}

const WEST_ROOF={
 x0:-8.00,x1:.24,
 zBack:-2.92,zFront:2.02,zRidge:-.45,
 yEave:3.94,yRidge:5.96,
 rafterZ:1.78,rafterY:3.86,
 hasLeftCap:true,hasRightCap:true
}
const EAST_ROOF={
 x0:.08,x1:7.88,
 zBack:-2.88,zFront:2.22,zRidge:-.33,
 yEave:3.56,yRidge:5.52,
 rafterZ:1.96,rafterY:3.49,
 hasLeftCap:false,hasRightCap:true
}

function buildArchitecture(m){
 // =========================================================================
 // A. 台基与石台阶（坐实于 y=0，所有墙体与构件均受力落于台基上）
 // =========================================================================
 m.using(roofMat,()=>{
  // 西侧铺面台基 x[-7.76, +0.10] z[-2.46, +2.46]
  m.box(-3.83,.08,0,7.86,.16,4.92,P.stoneD)
  m.box(-3.83,.19,0,7.90,.06,4.96,P.stone)
  // 西侧前置青石台阶 z[+2.46, +2.84]
  m.box(-3.78,.055,2.65,6.88,.11,.38,P.stoneStep)
  // 石阶分缝细线
  for(let x=-6.4;x<=-1.0;x+=1.35)m.box(x,.112,2.65,.02,.006,.37,P.stoneD)

  // 东侧门廊台基 x[+0.10, +7.60] z[-2.46, +2.14]
  m.box(3.85,.08,-.16,7.50,.16,4.60,P.stoneD)
  m.box(3.85,.19,-.16,7.54,.06,4.64,P.stone)
  // 东侧门廊宽台阶 z[+2.14, +2.60]
  m.box(3.55,.055,2.37,5.48,.11,.46,P.stoneStep)
  for(let x=1.7;x<=5.4;x+=1.22)m.box(x,.112,2.37,.02,.006,.45,P.stoneD)
  // 东前角绿邮筒石垫台 x[+6.50, +7.36] z[+2.14, +2.80]
  m.box(6.93,.06,2.47,.86,.12,.66,P.stone)
  m.box(6.93,.03,2.47,.90,.06,.70,P.stoneD)
  // 东山墙落水管下散水石块
  m.box(7.68,.03,-2.24,.28,.06,.32,P.stoneL)
 })

 // =========================================================================
 // B. 西侧开间：胡同老铺（灰砖砖垛 + 局部灰砖 + 卷帘 + 报刊窗 + 布棚）
 //    范围 x[-7.70, +0.08], z[-2.40, +1.56], 檐口 y=3.92
 // =========================================================================
 m.using(bodyMat,()=>{
  // 实心主体背墙、西山墙与隔墙
  m.box(-3.81,2.08,-2.24,7.78,3.74,.32,P.plasterD) // 背墙
  m.box(-7.54,2.08,-.42,.32,3.74,3.96,P.plaster)   // 西山墙
  m.box(-.04,2.08,-.42,.30,3.74,3.96,P.plasterD)   // 东西中隔山墙（实心）

  // 西铺前后及西山墙砖碱（勒脚）y=0.22..1.04
  m.box(-7.56,.63,-.42,.36,.82,4.02,P.brick)
  m.box(-7.56,1.06,-.42,.40,.06,4.06,P.stoneL)
  m.box(-3.81,.63,-2.26,7.84,.82,.36,P.brickD)

  // 西铺硬山山墙上部精确贴合举折屋面（西端与中隔高出东屋面的山墙）
  gableFill(m,-7.54,-2.40,1.56,3.92,.32,WEST_ROOF,P.plaster)
  gableFill(m,-.04,-2.40,1.56,3.92,.30,WEST_ROOF,P.brickM)
  // 中隔高出东屋面的暴露东侧山墙局部灰砖肌理（正交相机清晰可见！）
  brickPatch(m,-1.75,4.18,.11,'x',1,7,4,.36,.12,.025,11)
  brickPatch(m,-1.15,4.88,.11,'x',1,4,3,.34,.12,.025,17)

  // 三个主要立面砖垛（西角砖垛、中柱砖垛、东西分界大砖垛）
  brickPier(m,-7.40,1.52,.64,.44,.22,3.94,true)
  brickPier(m,-5.27,1.50,.42,.36,.22,3.92,false)
  brickPier(m,-.17,1.52,.70,.48,.22,3.94,true)
  // 西后角砖垛
  brickPier(m,-7.42,-2.26,.60,.36,.22,3.94,true)

  // 西铺正面上檐砖线与过梁带 y=3.54..3.94
  m.box(-3.81,3.74,1.46,7.74,.40,.28,P.plaster)
  m.box(-3.81,3.88,1.54,7.80,.10,.34,P.brickD)
  m.box(-3.81,3.95,1.58,7.84,.08,.38,P.brickL)
  // 局部灰砖点缀（前立面砖垛旁与西山墙）
  brickPatch(m,-7.02,3.56,1.60,'z',1,5,2,.28,.10,.024,23)
  brickPatch(m,-2.15,3.56,1.60,'z',1,4,2,.28,.10,.024,29)

  // --- 西侧小木门（铺面边门 x[-7.08, -5.48]）---
  m.box(-6.28,1.90,1.38,1.60,3.36,.22,P.plasterS) // 门洞内衬墙
  m.box(-6.28,.28,1.48,1.58,.12,.26,P.stoneStep)  // 门石阶槛
  m.box(-6.28,3.44,1.50,1.64,.16,.28,P.brickD)    // 灰砖过梁
  // 深木门框与门扇
  m.box(-7.01,1.86,1.49,.12,3.06,.18,P.woodD)
  m.box(-5.55,1.86,1.49,.12,3.06,.18,P.woodD)
  m.box(-6.28,3.34,1.49,1.58,.12,.18,P.woodD)
  m.box(-6.28,1.16,1.45,1.34,1.64,.08,P.wood)     // 下半实木门板
  m.box(-6.28,1.16,1.49,1.08,1.28,.04,P.woodL)    // 门芯浮板
  m.box(-6.28,2.04,1.47,1.34,.09,.10,P.woodD)     // 中腰木横档
  // 上半木格窗框
  for(const mx of [-6.62,-6.28,-5.94])m.box(mx,2.67,1.48,.045,1.20,.06,P.woodD)
  for(const my of [2.46,2.88])m.box(-6.28,my,1.48,1.34,.045,.06,P.woodD)
  m.cyl(-5.76,1.66,1.53,.032,.07,P.brass,8,1,[H,0,0]) // 门把手

  // --- 主铺面：半开卷帘门 + 柜台窗 + 街边报刊架（x[-5.06, -0.52]）---
  // 柜台下矮砖墙与木台面 y=0.22..1.40
  m.box(-2.79,.76,1.44,4.54,1.08,.24,P.brick)
  brickPatch(m,-4.72,.38,1.56,'z',1,11,3,.30,.12,.02,37)
  m.box(-2.79,1.36,1.48,4.56,.09,.38,P.woodL) // 售卖木窗台
  // 屋内暗底背墙（防止玻璃透空穿帮）
  m.box(-2.79,2.35,1.06,4.54,2.10,.14,P.woodD)
  // 窗台内侧简朴货架物件（陶瓷罐与纸包，增添生活气息）
  m.cyl(-4.22,1.55,1.44,.11,.28,P.postSage,10,.88)
  m.cyl(-4.22,1.70,1.44,.085,.05,P.woodD,10)
  m.cyl(-3.86,1.52,1.45,.095,.22,P.pot,10,.92)
  m.box(-1.55,1.49,1.44,.42,.16,.24,P.paperB)
  m.box(-1.55,1.60,1.44,.38,.06,.22,P.paperA)
  // 售卖窗木竖梃
  for(const wx of [-3.54,-2.04])m.box(wx,1.94,1.38,.07,1.10,.10,P.woodD)
  m.box(-2.79,2.44,1.38,4.54,.07,.10,P.woodD)

  // 卷帘门盒（上方镀锌铁盒）y=3.36..3.74
  m.box(-2.79,3.55,1.67,4.62,.38,.34,P.shutterBox)
  m.box(-2.79,3.38,1.67,4.64,.04,.36,P.iron)
  m.box(-2.79,3.73,1.67,4.64,.035,.36,P.shutterD)
  // 两侧垂直钢滑槽（从卷帘盒直落至 y=0.22 台基，严格接触）
  for(const gx of [-5.03,-.55]){
   m.box(gx,1.80,1.62,.07,3.16,.10,P.iron)
   m.box(gx,1.80,1.66,.04,3.16,.04,P.ironL)
  }
  // 半降波形金属卷帘（10 片压纹横条 y=2.44..3.36）
  const slats=10,sTop=3.35,sBot=2.43,sH=(sTop-sBot)/slats
  for(let i=0;i<slats;i++){
   const sy=sBot+(i+.5)*sH
   m.box(-2.79,sy,1.62,4.42,sH-.012,.042,i%2?P.shutter:P.shutterL)
   m.box(-2.79,sy-sH*.44,1.638,4.42,.014,.02,P.shutterD)
  }
  // 卷帘底梁 + 两个拉手 + 锁孔片
  m.box(-2.79,2.41,1.63,4.44,.065,.085,P.ironL)
  for(const hx of [-3.95,-1.63])m.box(hx,2.41,1.68,.24,.035,.035,P.iron)
  m.box(-2.79,2.41,1.68,.14,.055,.025,P.brassD)

  // --- 临街双层报刊架（坐实于台基 y=0.22，紧贴矮墙前侧 z[+1.58, +2.06]）---
  const rackX0=-4.58,rackX1=-1.18,rackCX=(rackX0+rackX1)*.5,rackW=rackX1-rackX0
  // 3 组受力支撑脚（前低后高，底落 y=0.22）
  for(const lx of [rackX0+.12,rackCX,rackX1-.12]){
   m.box(lx,.66,1.62,.055,.88,.055,P.iron)     // 后立柱
   m.box(lx,.46,2.00,.055,.48,.055,P.iron)     // 前立柱
   m.rod([lx,.42,1.62],[lx,.42,2.00],.022,P.iron,6)
   m.rod([lx,1.06,1.62],[lx,.68,2.02],.024,P.iron,6)
  }
  // 下层与上层倾斜木报刊托板
  m.box(rackCX,.71,1.86,rackW,.04,.34,P.wood,0,[.38,0,0])
  m.box(rackCX,.66,2.02,rackW,.07,.035,P.woodL) // 前挡条
  m.box(rackCX,1.06,1.72,rackW,.04,.28,P.wood,0,[.34,0,0])
  m.box(rackCX,1.02,1.85,rackW,.065,.035,P.woodL)
  // 报刊与杂志折页色块（纯几何色条，绝不加任何文字或商标，随倾角严格贴合无穿模）
  const pubs=[P.paperA,P.paperB,P.paperE,P.paperA,P.paperC,P.paperD,P.paperB,P.paperA]
  for(let i=0;i<8;i++){
   const px=rackX0+.24+i*.415
   // 下层对折报纸
   m.group(px,.79,1.88,[-.45,0,0],()=>{
    m.box(0,0,0,.34,.22,.042,pubs[i])
    m.box(0,.065,.024,.26,.04,.008,i%3===0?P.postGreen:P.paperD)
   })
   // 上层杂志
   if(i<7){
    const qx=rackX0+.36+i*.445
    m.group(qx,1.14,1.74,[-.42,0,0],()=>{
     m.box(0,0,0,.28,.24,.038,pubs[(i+3)%pubs.length])
     m.box(0,.06,.022,.22,.045,.008,i%2?P.postGold:P.paperE)
    })
   }
  }

  // --- 西铺传统条纹帆布布棚（受力支杆直连两侧砖垛，避开卷帘无穿模，前端 z=+2.84）---
  const awnX0=-5.30,awnX1=-0.28,awnW=awnX1-awnX0,awnCX=(awnX0+awnX1)*.5
  const awnZ0=1.70,awnY0=3.68,awnZ1=2.84,awnY1=3.06
  const awnSpan=hypot(awnZ1-awnZ0,awnY0-awnY1),awnAng=atan2(awnY0-awnY1,awnZ1-awnZ0)
  // 墙面固定铁横管与前滚轴
  m.cyl(awnCX,awnY0-.02,awnZ0,.032,awnW+.04,P.iron,8,1,[0,0,H])
  m.cyl(awnCX,awnY1,awnZ1-.03,.030,awnW+.02,P.iron,8,1,[0,0,H])
  // 中间棚下斜撑铁肋（藏于布棚底面，增强大跨度力学真实感，不挡卷帘）
  m.rod([awnCX,awnY0-.03,awnZ0],[awnCX,awnY1-.01,awnZ1-.04],.020,P.iron,6)
  // 14 道交替米白/京绿条纹帆布（与北京绿信邮车色彩呼应）
  const stripes=14,stW=awnW/stripes
  for(let i=0;i<stripes;i++){
   const sx=awnX0+(i+.5)*stW,col=i%2?P.awningB:P.awningA
   m.box(sx,(awnY0+awnY1)*.5+.025,(awnZ0+awnZ1)*.5,stW-.004,.042,awnSpan+.03,col,0,[awnAng,0,0])
   // 前缘下垂荷叶边（垂帘）
   m.box(sx,awnY1-.11,awnZ1,stW-.008,.21,.028,col)
   // 垂帘底端细滚边
   m.box(sx,awnY1-.22,awnZ1,stW-.016,.024,.032,P.awningTrim)
  }
  // 两侧三角防晒侧布帘（正交视角极富立体感）
  for(const [sx,side] of [[awnX0+.015,-1],[awnX1-.015,1]]){
   const a=[sx,awnY0,awnZ0],b=[sx,awnY1,awnZ1],c=[sx,awnY1,awnZ0]
   if(side>0)m.face([a,c,b],P.awningB);else m.face([a,b,c],P.awningB)
   m.box(sx,awnY1-.11,(awnZ0+awnZ1)*.5,.026,.20,awnZ1-awnZ0,P.awningTrim)
  }
  // 两组受力熟铁斜撑杆（上接前滚轴，下钉入左右砖垛正面，完全避开卷帘门片）
  for(const [bx,wallZ] of [[-5.22,1.67],[-.36,1.74]]){
   m.box(bx,2.58,wallZ,.09,.14,.05,P.iron)
   m.rod([bx,2.58,wallZ],[bx,awnY1,awnZ1-.04],.024,P.iron,6)
   m.rod([bx,awnY1,wallZ],[bx,awnY1,awnZ1-.04],.020,P.ironL,6)
  }

  // --- 西铺生活小品：红陶花盆（秋菊/石榴小景）+ 低矮木方凳 ---
  // 陶盆坐实于西角台基 y=0.22
  const px=-7.24,pz=2.14
  m.cyl(px,.40,pz,.21,.36,P.pot,12,1.18)
  m.cyl(px,.59,pz,.255,.06,P.potD,12,1.02)
  m.cyl(px,.57,pz,.21,.03,P.woodD,10) // 盆土
  m.gem(px,.78,pz,.24,.22,.22,P.leafA,1,[.1,.4,0])
  m.gem(px+.11,.85,pz+.06,.18,.17,.18,P.leafB,1,[0,1.2,.1])
  m.gem(px-.10,.88,pz-.05,.16,.18,.15,P.leafA,1,[.2,.7,0])
  for(const [dx,dy,dz,c] of [[.08,.96,.12,P.mumA],[-.09,.98,.08,P.mumB],[.16,.84,-.04,P.mumB],[-.02,1.02,-.06,P.mumA]]){
   m.gem(px+dx,dy,pz+dz,.065,.058,.065,c,0)
  }
  // 报刊架西侧小木凳（坐实于 y=0.22）
  const sx=-5.26,sz=2.08
  m.box(sx,.57,sz,.44,.055,.32,P.woodL)
  for(const dx of [-.16,.16])for(const dz of [-.10,.10]){
   m.rod([sx+dx,.55,sz+dz],[sx+dx*1.12,.22,sz+dz*1.12],.024,P.wood,6)
  }
  for(const dz of [-.10,.10])m.rod([sx-.16,.37,sz+dz],[sx+.16,.37,sz+dz],.016,P.woodD,6)

  // =========================================================================
  // C. 东侧开间：门廊 + 红木双开门 + 墙面投信口 + 格扇木窗 + 砖垛山墙 + 绿邮筒
  //    范围 x[+0.08, +7.56], 屋檐 y=3.54, 门廊深 z[+0.68, +1.82]
  // =========================================================================
  // 背墙、东山墙（收至 z=+1.22 使门廊东前角通透，从 +x,+y,+z 清晰看见红木门！）
  m.box(3.82,1.89,-2.24,7.48,3.36,.32,P.plasterD)  // 东背墙
  m.box(3.82,.60,-2.26,7.54,.76,.36,P.brickD)      // 东背勒脚
  m.box(7.38,1.89,-.58,.36,3.36,3.64,P.plaster)    // 东山墙（z[-2.40, +1.24]）
  m.box(7.40,.62,-.58,.40,.80,3.70,P.brick)        // 东山墙灰砖勒脚
  m.box(7.40,1.04,-.58,.44,.055,3.74,P.stoneL)     // 勒脚滴水砖线
  // 东山墙上部精确贴合举折屋面（涵盖门廊连系梁上方至 z=+1.82，无缝闭合）
  gableFill(m,7.38,-2.40,1.82,3.54,.36,EAST_ROOF,P.plaster)
  // 东山墙局部灰砖（勒脚过渡、山尖花砖与角部马牙搓）
  brickPatch(m,-1.90,1.28,7.56,'x',1,7,3,.34,.12,.026,41)
  brickPatch(m,-.85,3.82,7.56,'x',1,5,3,.32,.11,.026,47)
  brickPatch(m,-.45,4.55,7.56,'x',1,3,2,.30,.11,.024,53)
  // 东山墙高处透风花砖格窗（x=7.56 面）
  m.box(7.57,4.24,-.33,.06,.56,.72,P.brickD)
  m.box(7.58,4.24,-.33,.05,.44,.58,P.woodD)
  for(const vz of [-.48,-.33,-.18])m.box(7.60,4.24,vz,.03,.42,.035,P.woodL)
  m.box(7.60,4.24,-.33,.03,.035,.56,P.woodL)

  // 东山墙前后砖垛（后角砖垛 + 门廊东侧山墙砖垛）
  brickPier(m,7.34,-2.26,.54,.38,.22,3.58,true)
  brickPier(m,7.34,1.12,.54,.44,.22,3.58,true)

  // 东山墙后角锌铁落水管（接檐口、钉墙卡箍、直下散水石）
  m.cyl(7.66,1.88,-2.24,.048,3.26,P.ironL,8)
  m.box(7.66,3.48,-2.24,.13,.12,.14,P.iron) // 集水斗
  m.rod([7.66,.26,-2.24],[7.72,.08,-2.24],.045,P.ironL,8) // 弯头出水口
  for(const cy of [.85,1.85,2.85])m.box(7.62,cy,-2.24,.13,.04,.12,P.iron)

  // 门廊后缩正墙 z=+0.68（实心封闭）
  m.box(3.72,1.89,.68,7.14,3.36,.28,P.plaster)
  m.box(3.72,.62,.71,7.14,.80,.28,P.brick) // 门廊内墙灰砖碱
  // 门廊实木顶棚（封闭檐底，防止仰角露空）
  m.box(3.86,3.52,1.26,7.32,.10,1.22,P.woodD)
  // 门廊前檐木大梁（檐枋）与廊柱连接
  m.box(3.88,3.40,1.78,7.34,.22,.20,P.wood)
  m.box(3.88,3.53,1.80,7.40,.08,.24,P.woodD)

  // 3 根门廊红木/深胡桃木圆廊柱（石鼓柱础坐实于 y=0.22，上承檐枋 y=3.34）
  for(const cx of [.62,4.16,7.24]){
   // 青石方垫 + 鼓形柱础
   m.box(cx,.26,1.78,.36,.08,.36,P.stoneD)
   m.cyl(cx,.35,1.78,.15,.11,P.stoneL,12,.86)
   // 实木廊柱
   m.cyl(cx,1.86,1.78,.115,2.94,P.redDoorD,12)
   // 顶部木箍与雀替托木
   m.cyl(cx,3.26,1.78,.135,.06,P.woodD,12)
   for(const dir of [-1,1]){
    if(cx===.62&&dir<0)continue
    if(cx===7.24&&dir>0)continue
    m.box(cx+dir*.26,3.24,1.78,.32,.14,.11,P.woodL)
    m.box(cx+dir*.18,3.15,1.78,.18,.09,.09,P.brassD)
   }
  }
  // 东侧廊柱与东山墙砖垛间连系短枋（确保受力闭环）
  m.box(7.28,3.40,1.46,.18,.20,.64,P.wood)
  // 门廊右端低矮石坐栏（坐实于 y=0.22，通透不遮挡红木门）
  m.box(7.26,.54,1.46,.22,.64,.56,P.brickM)
  m.box(7.26,.88,1.46,.28,.06,.62,P.stoneL)

  // --- 京味红木双开门（门廊左侧 x[+1.30, +3.46], z=+0.76）---
  const dCX=2.38
  // 石门槛 + 木门槛 + 一对石门枕（抱鼓石简形）
  m.box(dCX,.27,.84,2.32,.10,.30,P.stoneL)
  m.box(dCX,.35,.82,2.08,.09,.16,P.woodD)
  for(const side of [-1,1]){
   m.box(dCX+side*1.12,.42,.92,.22,.40,.34,P.stone)
   m.cyl(dCX+side*1.12,.62,.96,.105,.18,P.stoneL,10,1,[0,0,H])
  }
  // 厚重暗红门框与过梁
  m.box(dCX-1.08,1.82,.82,.14,3.16,.20,P.redFrame)
  m.box(dCX+1.08,1.82,.82,.14,3.16,.20,P.redFrame)
  m.box(dCX,2.78,.83,2.30,.14,.22,P.redFrame)
  m.box(dCX,3.38,.82,2.30,.10,.20,P.redFrame)
  // 京式门头四枚圆木门簪（核心京味识别细节）
  for(const dx of [-.78,-.26,.26,.78]){
   m.cyl(dCX+dx,2.79,.96,.058,.14,P.redDoorL,10,1,[H,0,0])
   m.cyl(dCX+dx,2.79,1.03,.042,.02,P.brass,10,1,[H,0,0])
  }
  // 两扇朱漆红木门扇（带中缝、边框、芯板与铜铺首门环）
  for(const side of [-1,1]){
   const lx=dCX+side*.505
   m.box(lx,1.55,.78,.97,2.32,.08,P.redDoor)
   m.box(lx,1.55,.825,.74,1.94,.03,P.redDoorL)
   m.box(lx,1.55,.84,.64,1.78,.02,P.redDoor)
   // 门扇上下横向穿带木条
   for(const dy of [.72,2.36])m.box(lx,dy,.835,.78,.07,.03,P.redDoorD)
   // 铜铺首底座与圆门环
   const kx=dCX+side*.20
   m.box(kx,1.62,.85,.12,.14,.02,P.brassD)
   m.ring(kx,1.56,.88,.055,.014,P.brass,[0,0,0])
  }
  // 中缝门压条
  m.box(dCX,1.55,.83,.035,2.32,.04,P.redFrame)
  // 门上方亮子格扇木棂（y=2.85..3.33）
  for(const gx of [1.62,1.98,2.38,2.78,3.14])m.box(gx,3.09,.82,.04,.48,.06,P.redFrame)
  m.box(dCX,3.09,.82,2.04,.04,.06,P.redFrame)

  // --- 墙面嵌入式投信口（呼应北京绿信邮车，坐落门廊右半灰砖墙 x=+4.82）---
  const slotX=4.86
  m.box(slotX,1.68,.84,.62,.68,.12,P.postGreen) // 邮绿铁框
  m.box(slotX,1.68,.89,.54,.60,.04,P.postDark)  // 内嵌面
  m.box(slotX,1.68,.91,.50,.56,.02,P.postGreen) // 邮绿面板
  m.box(slotX,1.88,.93,.44,.045,.06,P.postGold) // 投信口上方金边雨檐
  m.box(slotX,1.82,.92,.40,.065,.04,P.iron)     // 暗色投信开口槽
  m.box(slotX,1.54,.925,.38,.12,.02,P.postSage) // 几何徽记底条（无文字）
  m.box(slotX,1.54,.938,.30,.025,.01,P.postGold)

  // --- 门廊右侧木格窗（x[+5.30, +6.52]，正交视角完全不被东角柱遮挡）---
  const winCX=5.91
  m.box(winCX,1.30,.84,1.34,.08,.24,P.stoneL)  // 窗台石板
  m.box(winCX,2.88,.84,1.34,.10,.22,P.brickD)  // 砖过梁
  m.box(winCX-.62,2.09,.82,.08,1.50,.12,P.woodD)
  m.box(winCX+.62,2.09,.82,.08,1.50,.12,P.woodD)
  m.box(winCX,2.09,.82,.06,1.50,.10,P.woodD)
  for(const wy of [1.62,2.09,2.56])m.box(winCX,wy,.82,1.20,.045,.08,P.wood)
  for(const wx of [5.60,6.22])m.box(wx,2.09,.82,.04,1.46,.07,P.wood)
  // 门廊内墙上缘砖檐线
  brickPatch(m,4.35,2.98,.82,'z',1,6,2,.30,.10,.02,61)

  // --- 东前角落地北京绿色邮筒（坐实于石垫台 y=0.12，完全呼应绿信邮车）---
  const mbX=6.93,mbZ=2.47
  m.cyl(mbX,.25,mbZ,.245,.26,P.postDark,14,.95)  // 底座铸铁裙座 y=0.12..0.38
  m.cyl(mbX,1.12,mbZ,.215,1.48,P.postGreen,16)   // 邮绿主筒身 y=0.38..1.86
  m.cyl(mbX,1.28,mbZ,.222,.075,P.postGold,16)    // 经典邮政黄环带
  m.cyl(mbX,1.20,mbZ,.220,.045,P.postSage,16)    // 浅绿辅带
  // 正面投信口雨眉与开口（朝 +z 临街）
  m.box(mbX,1.62,mbZ+.21,.26,.12,.06,P.postDark)
  m.box(mbX,1.61,mbZ+.23,.21,.055,.04,P.iron)
  m.box(mbX,1.68,mbZ+.23,.27,.035,.07,P.postGold)
  // 邮筒圆顶雨帽与小顶珠
  m.cyl(mbX,1.90,mbZ,.255,.09,P.postDark,16,.92)
  m.ball(mbX,1.96,mbZ,.235,.15,.235,P.postGreen,12)
  m.cyl(mbX,2.13,mbZ,.04,.06,P.postGold,10,.6)

  // --- 门廊檐下宫灯铁杆与木骨架（灯芯用 lanternMat 单独发光）---
  const lX=2.38,lZ=1.52
  m.cyl(lX,3.41,lZ,.018,.22,P.iron,6)           // 吊杆接门廊顶棚 y=3.52
  m.cyl(lX,3.28,lZ,.15,.055,P.lanternCap,6,.55) // 六角灯盖
  m.cyl(lX,2.94,lZ,.13,.045,P.lanternCap,6,1.1) // 六角灯底
  m.cyl(lX,2.87,lZ,.03,.11,P.zhaoRed,6,.4)      // 灯下小红穗
  for(let i=0;i<6;i++){
   const a=i*PI/3
   m.rod([lX+.125*cos(a),3.26,lZ+.125*sin(a)],[lX+.115*cos(a),2.96,lZ+.115*sin(a)],.011,P.lanternCap,5)
  }

  // --- 京式招幌墙面锻铁挑臂（固定于东前廊柱，挂件部分独立随风轻摆）---
  const zX=7.24,zY=3.26,zZ=1.78
  m.box(zX,zY,zZ+.11,.08,.22,.05,P.iron)
  m.rod([zX,zY+.04,zZ+.10],[zX,zY+.04,zZ+.72],.020,P.iron,6)   // 横挑臂至 z=2.50
  m.rod([zX,zY-.34,zZ+.10],[zX,zY+.03,zZ+.60],.017,P.ironL,6)  // 斜撑
  m.ball(zX,zY+.04,zZ+.73,.032,.032,.032,P.brass,8)            // 挑尖铜珠
  m.ring(zX,zY-.01,zZ+.68,.032,.009,P.brass,[0,H,0])           // 挂环 (7.24, 3.25, 2.46)

  // --- 东屋面靠中隔山墙的小鸽架（落脚精确落在东屋面后坡表面上，栖木带左右托臂无悬空）---
  const cX=.82,cZ=-.76
  const yFrontLeg=roofSurfaceY(EAST_ROOF,cZ+.16)-.02
  const yBackLeg=roofSurfaceY(EAST_ROOF,cZ-.16)-.02
  m.rod([cX-.26,yFrontLeg,cZ+.16],[cX-.26,5.66,cZ+.16],.028,P.woodD,6)
  m.rod([cX+.26,yFrontLeg,cZ+.16],[cX+.26,5.66,cZ+.16],.028,P.woodD,6)
  m.rod([cX-.26,yBackLeg,cZ-.16],[cX-.26,5.66,cZ-.16],.028,P.woodD,6)
  m.rod([cX+.26,yBackLeg,cZ-.16],[cX+.26,5.66,cZ-.16],.028,P.woodD,6)
  // 木条小鸽棚盒与栖木横杆（加左右支耳连接鸽棚侧板，杜绝悬空）
  m.box(cX,5.68,cZ,.68,.045,.42,P.wood)
  m.box(cX,5.84,cZ-.17,.66,.30,.04,P.woodL)
  for(const sx of [-.31,.31]){
   m.box(cX+sx,5.84,cZ,.04,.30,.38,P.wood)
   m.rod([cX+sx,5.74,cZ+.17],[cX+sx,5.74,cZ+.26],.018,P.woodD,6)
  }
  m.box(cX,6.01,cZ,.76,.05,.48,P.tileL,0,[-.16,0,0])
  m.rod([cX-.34,5.74,cZ+.26],[cX+.34,5.74,cZ+.26],.018,P.woodL,6)
  // 一只静立于东屋脊上的北京灰鸽（带迷你竹/铜鸽哨尾饰，静态合批零开销）
  m.group(1.92,5.77,-.33,.48,()=>{
   // 双足落于正脊顶面 y=0
   for(const s of [-.035,.035])m.rod([s,0,0],[s,.07,-.01],.01,P.doveBeak,5)
   m.ball(0,.12,0,.078,.072,.13,P.doveBody,9)
   m.ball(0,.115,.045,.068,.062,.085,P.doveChest,8)
   for(const s of [-1,1])m.ball(s*.068,.125,-.01,.026,.052,.11,P.doveWing,8,[0,s*.1,0])
   m.box(0,.10,-.14,.07,.022,.12,P.doveWing,0,[-.24,0,0]) // 尾羽
   // 迷你葫芦铜鸽哨（贴于尾根）
   m.cyl(0,.135,-.12,.018,.045,P.brass,7,.8,[.4,0,0])
   m.cyl(0,.185,.075,.044,.07,P.doveNeck,8,.88)
   m.ball(0,.235,.095,.044,.042,.048,P.doveBody,8)
   m.cyl(0,.225,.148,.012,.048,P.doveBeak,6,.2,[H,0,0])
  })
 })

 // =========================================================================
 // D. 两座高低错落的硬山灰瓦屋顶（roofMat，雨天微润反光）
 // =========================================================================
 m.using(roofMat,()=>{
  buildPitchedRoof(m,WEST_ROOF)
  buildPitchedRoof(m,EAST_ROOF)
 })

 // =========================================================================
 // E. 窗玻璃与门亮子（glassMat：白天冷青微反光，入夜/雨天泛出暖黄室内灯火）
 // =========================================================================
 m.using(glassMat,()=>{
  // 西铺半开卷帘下的宽玻璃橱窗
  m.box(-2.79,1.93,1.34,4.46,1.08,.04,P.glassDay)
  // 西边木门上部格窗玻璃
  m.box(-6.28,2.67,1.482,1.30,1.18,.03,P.glassDeep)
  // 东门廊红木门上方亮子玻璃
  m.box(2.38,3.09,.815,2.04,.46,.03,P.glassDay)
  // 东门廊右侧木格窗玻璃（与 winCX=5.91 同步对齐）
  m.box(5.91,2.09,.815,1.18,1.46,.03,P.glassDay)
 })

 // =========================================================================
 // F. 门廊宫灯暖光芯与橱窗内顶灯条（lanternMat：日夜自动切换暖光）
 // =========================================================================
 m.using(lanternMat,()=>{
  m.cyl(2.38,3.11,1.52,.112,.30,P.lanternPaper,6)
  // 铺面窗内上方一条克制的暖色日光灯/屋顶暖光带（仅在门帘下隐约可见）
  m.box(-2.79,2.34,1.26,3.80,.05,.08,P.lanternPaper)
 })

 // =========================================================================
 // G. 地面柔和接触 AO（仅两张，尺寸严守场地边界）
 // =========================================================================
 m.ao(-3.80,.005,.06,7.92,5.38,.26,'#3f352c')
 m.ao(3.86,.005,-.02,7.58,5.28,.25,'#3f352c')
}

// 独立轻摆挂件：传统京式招幌（无文字，朱漆木顶盖 + 铜环 + 三条红金布穗）
function buildZhaohuang(){
 return make('京式招幌',m=>m.using(bodyMat,()=>{
  m.rod([0,0,0],[0,-.10,0],.010,P.brass,5)
  // 顶部朱漆六角小伞盖与铜饰环
  m.cyl(0,-.15,0,.155,.075,P.zhaoRed,8,.55)
  m.cyl(0,-.20,0,.165,.026,P.zhaoGold,8)
  m.ring(0,-.34,0,.125,.018,P.zhaoGold,[0,0,0])
  m.ring(0,-.34,0,.072,.014,P.zhaoRed,[0,0,0])
  // 下垂三条克制的传统红金布幌带（纯几何色块，无字）
  m.box(0,-.67,0,.085,.44,.018,P.zhaoRed)
  m.box(0,-.87,0,.090,.055,.022,P.zhaoGold)
  for(const s of [-1,1]){
   m.box(s*.095,-.62,0,.042,.36,.016,P.zhaoGold)
   m.box(s*.095,-.79,0,.044,.045,.018,P.zhaoRed)
  }
  m.ball(0,-.94,0,.028,.034,.028,P.brass,7)
 }),true)
}

// 第二只栖于鸽架横杆上的灰鸽（头部偶有克制微转，增添胡同生气）
function buildPerchedPigeon(){
 const g=new T.Group()
 g.name='屋檐灰鸽'
 const body=make('鸽身',m=>m.using(bodyMat,()=>{
  for(const s of [-.032,.032])m.rod([s,0,0],[s,.068,0],.01,P.doveBeak,5)
  m.ball(0,.115,0,.074,.068,.125,P.doveBody,9)
  m.ball(0,.11,.042,.064,.058,.082,P.doveChest,8)
  for(const s of [-1,1])m.ball(s*.064,.12,-.01,.025,.048,.105,P.doveWing,8,[0,s*.08,0])
  m.box(0,.095,-.135,.066,.02,.115,P.doveWing,0,[-.22,0,0])
 }),true)
 const head=make('鸽首',m=>m.using(bodyMat,()=>{
  m.cyl(0,.03,0,.042,.066,P.doveNeck,8,.88)
  m.ball(0,.078,.018,.042,.040,.046,P.doveBody,8)
  m.cyl(0,.068,.068,.011,.044,P.doveBeak,6,.2,[H,0,0])
 }),true)
 head.position.set(0,.155,.068)
 g.add(body,head)
 pigeonBody=g;pigeonHead=head
 return g
}

function createMaterials(){
 bodyMat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
 roofMat=new T.MeshStandardMaterial({vertexColors:true,roughness:.86,metalness:0,side:T.DoubleSide})
 glassMat=new T.MeshPhongMaterial({
  vertexColors:true,specular:new T.Color(0x9ec4d8),shininess:52,
  emissive:new T.Color(0xffb454),emissiveIntensity:0,side:T.DoubleSide
 })
 lanternMat=new T.MeshLambertMaterial({
  vertexColors:true,emissive:new T.Color(0xffad42),emissiveIntensity:0,side:T.DoubleSide
 })
 haloMat=new T.MeshBasicMaterial({
  map:blob,color:0xffb85c,transparent:true,opacity:0,
  depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide
 })
 // 接入云湾气候系统：同步路灯漫反射池与昼夜雨天色调
 B.Climate?.accent?.(bodyMat)
 B.Climate?.accent?.(roofMat)
 B.Climate?.accent?.(glassMat)
}

function init(view){
 if(root||!view?.town)return root
 hostView=view
 createMaterials()

 root=new T.Group()
 root.name='北京 · 胡同临街小建筑'
 root.position.set(CX,0,CZ)
 root.visible=false // 开头搭建时默认隐藏

 const main=make('胡同双门面主体',buildArchitecture,true)
 // 记录两张地面 AO 材质，以便夜间/雨天柔和压低浓度
 aoMats=[]
 main.traverse(o=>{
  if(o.isMesh&&o.material&&o.material.transparent&&o.material.depthWrite===false){
   const mat=o.material.clone()
   o.material=mat
   aoMats.push({mat,base:mat.opacity})
  }
 })
 root.add(main)

 // 挂接可轻摆的京式招幌（挂点精确对接铁挑臂铜环）
 zhaoPivot=new T.Group()
 zhaoPivot.name='京式招幌摆轴'
 zhaoPivot.position.set(7.24,3.25,2.46)
 zhaoPivot.add(buildZhaohuang())
 root.add(zhaoPivot)

 // 挂接屋顶鸽架栖木上的动态灰鸽
 const dove=buildPerchedPigeon()
 dove.position.set(.82,5.75,-.50)
 dove.rotation.y=.35
 root.add(dove)

 // 门廊宫灯柔和夜光晕（仅1张面片，白天自动隐藏）
 haloMesh=new T.Mesh(new T.PlaneGeometry(1.18,1.18),haloMat)
 haloMesh.name='门廊灯晕'
 haloMesh.position.set(2.38,3.11,1.66)
 haloMesh.renderOrder=11
 haloMesh.visible=false
 root.add(haloMesh)

 view.town.add(root)
 return root
}

function update(dt,player){
 if(!root||!hostView)return
 const S=B.state||{},O=B.settings||{},C=B.Climate
 if(S.opening){root.visible=false;return}

 const arrived=!hostView.arrived||hostView.arrived.has(2)
 let inRange=true
 if(hostView.mid&&Number.isFinite(hostView.mid.x)&&Number.isFinite(hostView.mid.z)){
  const d=hypot(CX-hostView.mid.x,CZ-hostView.mid.z)-RADIUS
  const span=max(hostView.w||45,hostView.h||25)
  inRange=d<max(44,span*1.35+26)
 }
 root.visible=arrived&&inRange
 if(!root.visible){
  if(fadeDrop>0){fadeDrop=0;fadeCtrl?.(1)}
  return
 }

 // 1. 昼夜与雨天材质联动（兼容无 Climate 的独立测试环境）
 const night=clamp(C?.night??0,0,1)
 const lamps=clamp(C?.lamps??night,0,1)
 const rain=clamp(C?.rain??0,0,1)
 const wet=clamp(C?.wetness??rain,0,1)

 // 雨天灰瓦与青石台基湿润微光，砖墙略微深润
 roofMat.roughness=.86-.42*wet
 roofMat.metalness=.08*wet
 const roofShade=1-.13*wet
 roofMat.color.setRGB(roofShade,roofShade,roofShade)
 const wallShade=1-.07*wet
 bodyMat.color.setRGB(wallShade,wallShade,wallShade)

 // 窗玻璃：入夜或雨天透出温暖克制的室内灯火
 const warmWin=clamp(lamps*.78+rain*.14,0,.88)
 glassMat.emissiveIntensity=warmWin
 glassMat.shininess=52+34*wet
 tmpColor.setHex(0xffb85c).lerp(new T.Color(0xffcf82),lamps*.4)
 glassMat.emissive.copy(tmpColor)

 // 门廊宫灯与柔和雾晕
 const lampGlow=clamp(lamps*1.12+rain*.18,0,1.18)
 lanternMat.emissiveIntensity=lampGlow
 const baseHalo=clamp((lamps*.46+rain*.08)*(1+.18*rain),0,.56)

 // 1.5 人物走到胡同小建筑后方时顺滑整栋半透明（复用 Models 投影深度缓存与预深度通道）
 // 首次进京远离胡同时不阻塞当帧：仅在靠近后方遮挡包络或空闲切片中构建一次深度网格
 let fadeOpacity=1
 if(player&&B.Models?.buildingOcclusion){
  const inZone=player.z<-36&&player.x>88&&player.x<120
  if(!fadeMask&&B.Models.maskFromObject){
   if(inZone)fadeMask=B.Models.maskFromObject(root,CX,CZ,.30)
   else if(!fadeQueued&&typeof window.requestIdleCallback==='function'){
    fadeQueued=true
    window.requestIdleCallback(()=>{if(!fadeMask&&root)fadeMask=B.Models.maskFromObject(root,CX,CZ,.30)},{timeout:800})
   }
  }
  const target=inZone&&fadeMask?B.Models.buildingOcclusion(fadeMask,CX,CZ,player,hostView.w||40):0
  const jumped=Number.isFinite(lastFadeX)&&hypot(player.x-lastFadeX,player.z-lastFadeZ)>3.5
  const fdt=Number.isFinite(dt)?clamp(dt,0,.1):0
  if(fdt===0||jumped||O.reduced)fadeDrop=target
  else{
   const rate=target>fadeDrop?11.5:8.5
   const step=(target-fadeDrop)*(1-exp(-fdt*rate))
   if(target<fadeDrop&&target<.002){
    const floor=min(fadeDrop,fdt*1.15)
    fadeDrop=max(0,fadeDrop+min(step,-floor))
   }else fadeDrop+=step
   if(fadeDrop<.004&&target<.004)fadeDrop=0
   else if(abs(target-fadeDrop)<.001)fadeDrop=target
  }
  lastFadeX=player.x;lastFadeZ=player.z
  fadeOpacity=1-fadeDrop
  if(fadeDrop>.001&&!fadeCtrl&&B.Models.attachFade)fadeCtrl=B.Models.attachFade(root)
  fadeCtrl?.(fadeOpacity)
 }

 haloMat.opacity=baseHalo*fadeOpacity
 haloMesh.visible=haloMat.opacity>.015
 if(haloMesh.visible&&hostView.camera){
  haloMesh.quaternion.copy(hostView.camera.quaternion)
 }

 // 地面接触影夜间与雨天适当变淡
 const aoScale=(1-.36*night)*(1-.22*rain)
 for(const a of aoMats)a.mat.opacity=a.base*aoScale

 // 2. 克制的微动（招幌随风轻摆 + 屋顶灰鸽偶有转头；减弱动效时静止）
 const step=O.reduced||S.paused||!Number.isFinite(dt)?0:clamp(dt,0,.1)
 if(O.reduced){
  zhaoPivot.rotation.set(0,0,0)
  pigeonHead.rotation.set(0,0,0)
  return
 }
 if(step>0){
  clock+=step
  let wx=.32,wz=.18
  if(B.Currents?.wind){
   B.Currents.wind(CX+7.24,CZ+2.46,3.25,air)
   wx=clamp(air.x??.32,-1.6,1.6)
   wz=clamp(air.z??.18,-1.6,1.6)
  }
  const gust=1+.35*sin(clock*1.9)+.18*sin(clock*3.4+1.1)
  const targetX=clamp((wz*.055+.018*sin(clock*2.1))*gust,-.11,.11)
  const targetZ=clamp((-wx*.065+.022*cos(clock*1.7))*gust,-.12,.12)
  const k=22,damp=exp(-3.4*step)
  swayVel=(swayVel+k*(targetX-swayAngle)*step)*damp
  swayAngle=clamp(swayAngle+swayVel*step,-.12,.12)
  swaySideVel=(swaySideVel+k*(targetZ-swaySide)*step)*damp
  swaySide=clamp(swaySide+swaySideVel*step,-.13,.13)
  zhaoPivot.rotation.set(swayAngle,0,swaySide)

  // 屋顶灰鸽极克制的抬头张望（约每 6 秒轻转一次，防抖动）
  const phase=(clock*.48)%3.2
  const glance=phase<1?sin(phase*PI)*.28:phase<1.6?-.16*sin((phase-1)*PI/.6):0
  pigeonHead.rotation.y=glance
  pigeonHead.rotation.x=-abs(glance)*.18
 }
}

B.Hutong={
 init,update,
 get root(){return root},
 bounds:BOUNDS
}
})()
