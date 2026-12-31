/* The reader is local. Opening an entry stops street physics and never changes the
   player's coordinates. Travel requires an explicit "walk" or "go to" action. */
(()=>{
'use strict'
const B=window.Bay
if(!B||!B.Motion)return
const {Content:C,plan:P,settings:O,state:S,View:V,Motion:M,Nav:N,params,$,q,all,svg}=B
const {letters,works,stamps,places,about}=C
const booklet=$('reader'),towns=P.towns,cityIds='ahbx',keys=Object.keys(works)
const {round,max,min}=Math
const stampIDs=new Set(stamps.map(t=>t.id)),isStamp=k=>stampIDs.has(k)
O.stamps=[...new Set(O.stamps.filter(isStamp))]
const own=(table,key)=>Object.hasOwn(table,key)
const no=i=>String(i).padStart(2,'0'),idCity=s=>P.stops[s].city
const where=id=>towns[idCity((works[id]||letters[id]).stop)]
const art=id=>`assets/plates/${id}.webp`
// Drop the preview as soon as the opaque WebP takes over. This also
// avoids painting the antialiased boundary of a rounded cover twice.
booklet.addEventListener('load',({target})=>{
 if(target.matches?.('img[src^="assets/plates/"]'))target.classList.add('plate-ready')
},true)
const ink=(id,cls='')=>`<img class="imprint ${cls}" alt="" src="assets/stamps/${id}.svg">`
const link=({label,url})=>`<a class="out-link" href="${url}" target="_blank" rel="noopener noreferrer">${label}${svg('out')}</a>`
const text=p=>p.map(v=>`<p>${v}</p>`).join('')
const page=(id,label,cls='paper-btn',icon='')=>`<button type="button" class="${cls}" data-page="${id}">${label}${icon?svg(icon):''}</button>`
const visit=(id,label='去街上看看',walk=false)=>`<button class="paper-btn ${walk?'soft':'subtle'}" ${walk?'data-walk':'data-visit'}="${id}">${svg(walk?'arrow':'pin')}${label}</button>`
const clip=(k,label,icon,cls='')=>`<button class="round-key ${cls}" data-op="${k}" title="${label}" aria-label="${label}">${svg(icon)}</button>`
const blockNames={w1:'新识职路',w2:'红砖教学楼',w3:'竞赛作品馆',w4:'转角工作室'}
const playNames={w1:'试着连点两次提交',w2:'试试何时值得切换',w3:'打开机器人控制台',w4:'试着改两个字'}
const chapters=['我的一段实习','在研项目','机器人、建模与算法','团队原型']
const sub={w1:'report',w2:'signal',w3:'control',w4:'compare'}
const mini={report:'w1',signal:'w2',compare:'w4',model:'model',algo:'algo',tree:'tree',cube:'cube',flip:'flip'}
const titles={works:'作品',map:'四城地图',passport:'护照',path:'经历',about:'关于我',help:'怎么玩',meal:'童年饭票',menu:'菜单',case:'5G 终端机壳',robot:'试送一封信',control:'机器人控制台',model:'数学建模馆',algo:'算法竞赛',tree:'搜索树',cube:'课桌上的魔方',flip:'倒计时牌',moons:'三潭望灯镜',report:'新识职路',signal:'断流与切换',compare:'PrismAgent',X08:'一页韶山',X01:'江对岸的万楼'}
const keyTitles=id=>works[id]?.title||letters[id]?.title||titles[id]||''
const valid=id=>typeof id==='string'&&(isStamp(id)||own(titles,id)||/^photo-w[234]-[0-3]$/.test(id)&&!!works[id.split('-')[1]].photos[+id.at(-1)])
const citySubs=['竹园与溪流','校园、实习与骑行','机器人与竞赛','研究与工程']
const feat=['A01','H10','B03','X02']
const placesName={A01:'外公的竹竿',A02:'年三十的火坑',A03:'晒笋摊',A04:'茶坡竹林',A05:'院前石凳',A06:'溪边小水口',A07:'竹溪桥',H01:'树荫里的五零',H02:'早餐摊',H03:'初中训练窗',H04:'初中外廊',H05:'天元公学 · 课桌',H06:'课桌上的魔方',H07:'高三倒计时牌',H08:'天元公学 · 机房',H09:'机房 · 搜索树',H10:'新识职路',H11:'三潭望灯镜',H12:'水果铺',H13:'柳岸石凳',H14:'西湖岸边',H15:'龙井山路',B01:'秋天的单车',B02:'门边花猫',B03:'竞赛作品馆',B04:'机器人赛台',B05:'数学建模馆',B06:'机器人控制台',B07:'槐树长凳',X01:'万楼与水尺',X02:'高铁通信研究',X03:'5G 机壳维修台',X04:'绿樱',X05:'PrismAgent',X06:'窑湾伞铺',X07:'灯芯糕摊',X08:'公交亭 · 韶山'}
const scenePages={H03:'control',H06:'cube',H07:'flip',H09:'tree',B04:'robot',B05:'model',B06:'control',X03:'case',X01:'X01',X08:'X08'}
let current='',stack=[],module=null,returnFocus=null,mapCity=0,epoch=0,updating=false,expanding=false
let scrollBook={},fresh=false,installed=false,locationBase='',baseHash='',pending=null
const sourceTag=String(performance.timeOrigin)
function initial(){
 const hash=location.hash.slice(1)
 if(hash)return valid(hash)?hash:''
 const id=params.has('work')?'w'+params.get('work').replace(/^w/,''):params.has('card')?'n'+params.get('card').replace(/^n/,''):''
 return valid(id)?id:''
}
function startStop(){
 const id=initial(),entry=works[id]||letters[id]||works[id.split('-')[1]]
 return P.stops[entry?.stop||({tree:'H09',flip:'H07',cube:'H05',moons:'H11',report:'H10',model:'B05',robot:'B04',algo:'B03',control:'B06',signal:'X02',case:'X03',compare:'X05',X01:'X01',X08:'X08'})[id]]
}
const previous=()=>stack.at(-2)?.id
function header(label,{back=stack.length>1,wide=false,work='',extra=''}={}){
 const i=keys.indexOf(work)
 return `<div class="read-bar">
  ${back?clip('back','返回上一页','back','back-one'):''}
  ${i>=0?`<nav class="work-sequence" aria-label="切换作品">${clip('prev','上一篇','prev')}<span>${no(i+1)}<em> / </em>04</span>${clip('next','下一篇','next')}</nav>`:`<span class="bar-title">${label}</span>`}
  <span class="bar-fill"></span>${extra}
  ${wide?clip('expand','展开阅读','expand','expand-read'):''}
  ${clip('close',back?'回到街上':'关闭，回到街上','close','to-street')}
 </div>`
}
function shell(title,html,opts={}){
 return `<section class="paper-panel ${opts.cls||''}">${header(title,opts)}<div class="scroll-page" tabindex="0">${html}</div></section>`
}
function heading(kicker,title,detail=''){
 return `<div class="intro-head"><small>${kicker}</small><h1 id="leaf-title">${title}</h1>${detail?`<p>${detail}</p>`:''}</div>`
}
function counter(){
 return `<div class="seal-row"><button data-page="passport">${svg('pass')}打开护照</button><span>已盖 ${O.stamps.length} / 11</span></div>`
}
function letterPage(id){
 const a=letters[id],city=where(id),name=placesName[a.stop]
 return `<article class="paper-panel postcard">
 <div class="letter-head"><span>${city}　/　${name}</span>${clip('back','合上这张明信片','close')}</div>
 <div class="letter-text scroll-page" tabindex="0">
 <h1 id="leaf-title">${a.title}</h1>${ink(id,fresh?'fresh':'')}<p>${a.body}</p>
 </div>${counter()}</article>`
}
function passport(){
 const group=(kind,title,tag)=>{
  const rows=stamps.filter(s=>s.id.startsWith(kind)),total=rows.filter(s=>O.stamps.includes(s.id)).length
  return `<section class="seal-group"><div><h2>${title}</h2><span>${total} / ${rows.length}</span></div><div class="seal-grid ${tag}">${rows.map(({id,title})=>{
   const hit=O.stamps.includes(id)
   return `<button class="seal-tile ${hit?'posted':''}" data-page="${id}" aria-label="${title}，${hit?'已盖章':'未盖章'}">${ink(id)}<span>${id==='w2'?'高铁与终端':title}</span>${hit?svg('pick'):''}</button>`
  }).join('')}</div></section>`
 }
 return shell('云湾护照',`<div class="pass-heading"><div>${svg('pass')}<div><h1 id="leaf-title">四城护照</h1><p>橘粉　/　云湾邮局</p></div></div>
 <strong>${no(O.stamps.length)}<small> / 11</small></strong></div>
 <p class="pass-note">${O.stamps.length===11?'四座城的信都到了。谢谢你一路逛到这里。':'翻开一项作品或一张明信片，就盖一枚章。点浅色印记也能直接读。'}</p>
 ${group('w','四项作品','project-seals')}${group('n','七张明信片','note-seals')}
 <button class="meal-slip" data-page="meal"><b>童年饭票</b><span>红烧肉　/　炒年糕</span>${svg('next')}</button>
 <p class="fine-print">印章留在这台设备里。饭票是夹页，不计入印章。</p>`,{cls:'passport-paper'})
}
function workList(){
 return shell('作品目录',`${heading('橘粉　/　作品选集','我做过的四件事')}
 <div class="work-list">${keys.map((id,i)=>{
 const w=works[id]
 return `<button data-page="${id}" class="work-cover"><img alt="" src="${art(id)}"><span><small>${no(i+1)}　 ${where(id)} · ${chapters[i]}</small><strong>${w.title}</strong><span>${w.question}</span></span>${svg('next')}</button>`}).join('')}</div>
 <div class="paper-actions">${page('path','读经历','paper-btn soft','next')}<a class="paper-btn subtle" href="作品索引.html">${svg('book')}一页文字版</a></div>`,{cls:'library'})
}
function workSide(id){
 const w=works[id]
 return `<div class="street-plate"><img src="${art(id)}" alt="${where(id)}的${blockNames[id]}街景">
 <button class="plate-caption" data-visit="${w.stop}">${svg('pin')}<span><small>${where(id)}　/　${no(keys.indexOf(id)+1)}</small><b>去${blockNames[id]}</b></span>${svg('next')}</button>
 </div>`
}
function photos(id){
 const w=works[id];if(!w.photos.length)return ''
 return `<section class="work-photos"><h2>${id==='w2'?'五件式机壳':id==='w3'?'车架与控制':'参赛原型'}</h2><div class="photo-grid ${w.photos.length===4?'even':''}">${w.photos.map((o,i)=>`<button data-page="photo-${id}-${i}" aria-label="放大，${o.alt}"><img src="${o.src}" alt="${o.alt}"><span>${o.caption.split(' · ')[0]}${svg('expand')}</span></button>`).join('')}</div></section>`
}
function competition(){
 return `<div class="choice-strip">${[['control','机器人控制台','手柄、定位、纠偏与执行'],['robot','试送一封信','排好转向、夹取与放下'],['model','数学建模','企鹅声学与吉隆灾害链'],['algo','算法竞赛','三道题，改条件再试一次']].map(([key,name,info])=>`<button data-page="${key}"><span>${name}<small>${info}</small></span>${svg('next')}</button>`).join('')}</div>`
}
function workPage(id){
 const i=keys.indexOf(id),w=works[id]
 const article=`<div class="work-body">
 <div class="work-top">${ink(id,fresh?'fresh':'')}<small>${where(id)}　/　作品 ${no(i+1)}</small>
 <h1 id="leaf-title">${id==='w2'?w.title.replace('与 5G 终端','<wbr><span>与 5G 终端</span>'):w.title}</h1><p>${w.role}</p></div>
 <div class="work-question"><h2>${w.question}</h2>${text(w.intro)}</div>
 ${id==='w3'?competition():`<div class="paper-actions">${page(sub[id],playNames[id],'paper-btn primary','arrow')}${id==='w2'?page('case','看机壳','paper-btn soft','next'):''}</div>`}
 <p class="work-limit">${w.caption}</p>
 ${photos(id)}
 <div class="method">${w.sections.map((s,j)=>`<section><h2><span>${no(j+1)}</span>${s.title}</h2>${text(s.body)}</section>`).join('')}</div>
 ${w.links.length?`<section class="sources"><h2>资料与代码</h2>${w.links.map(link).join('')}</section>`:''}
 <div class="paper-actions">${visit(w.stop,'去'+blockNames[id])}${page('works','全部作品','paper-btn soft')}</div>
 ${counter()}</div>`
 return workSide(id)+shell(w.title,article,{cls:'work-paper',work:id,wide:true})
}
function photoPage(id){
 const [,k,j]=id.split('-'),list=works[k].photos,o=list[+j]
 return `<div class="light-table"><div class="read-bar">${clip('pic-prev','上一张图','prev')}<b>${+j+1} / ${list.length}</b>${clip('pic-next','下一张图','next')}<span class="bar-fill"></span>${clip('magnify','放大或还原图片','expand')}${clip('back','合上图片','close')}</div>
 <div class="photo-pan" tabindex="0"><img data-op="magnify" src="${o.src}" alt="${o.alt}"></div><p>${o.caption}</p></div>`
}
function detail(id){
 if(id==='case'){
  const s=works.w2.sections[1]
  return shell('湘潭 · 维修台',`${heading('5G 便携终端','拆开底托，留下主板')}${text(s.body)}${photos('w2')}<div class="part-captions">${text(works.w2.photos.map(m=>m.caption))}</div><p class="work-limit">${works.w2.sections[2].body[1]}</p>${parentWork('w2')}`,{cls:'example-shell',wide:true})
 }
 const owner={report:'w1',signal:'w2',compare:'w4',model:'w3',control:'w3',robot:'w3',algo:'w3'}[id]
 const miniCity=['cube','flip','tree'].includes(id)?'杭州 · 天元公学':id==='meal'?'护照夹页':owner?where(owner)+' · '+works[owner].title:'云湾'
 const extra={signal:'列车经过时，窗边的灯跟着车头逐格亮起。上排保持原偏好，下排改变接入偏好，橙色短灯表示断流。试试切换和恢复多花几秒，结论会怎样变。',tree:'六年级，我被 DFS 劝退了。后来写起搜索，我追着问的却是「还能剪吗？」',cube:'最早想学编程，是因为想自己做游戏玩。',control:'我在杭州开始练机器人，既拿过手柄，也给自动阶段写过程序。这里把两种方式放在同一辆示意车上。',model:'同样的数据，换一道门槛，结论还站得住吗？'}[id]
 return shell(miniCity,`<div class="example-contents">${id!=='meal'&&id!=='control'&&id!=='robot'&&id!=='cube'&&id!=='tree'&&id!=='flip'?`<h1 id="leaf-title">${keyTitles(id)}</h1>`:''}${extra?`<p class="example-intro">${extra}</p>`:''}<div id="demo"></div>${owner&&id!=='robot'?parentWork(owner):''}</div>`,{cls:'example-shell ex-'+id+'-shell',wide:id!=='meal'})
}
function parentWork(id){
 return `<div class="paper-actions">${previous()===id?' <button class="paper-btn soft" data-op="back">返回作品</button>':page(id,'读《'+works[id].title+'》','paper-btn soft','next')}</div>`
}
function aboutPage(){
 const a=about.signature,github=about.links[0]
 const mail=about.email?`<span class="bio-mail"><a href="mailto:${about.email}" aria-label="给橘粉写信，${about.email}" title="${about.email}">给我写信</a>
 <button type="button" class="copy-mail" title="复制邮箱" aria-label="复制邮箱"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M15 5V4a1 1 0 0 0-1-1H4a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h1"/></svg></button></span>`:''
 return `<section class="paper-panel bio-paper">
 <div class="read-bar">${stack.length>1?clip('back','返回上一页','back','back-one'):''}<span class="bio-drag" aria-hidden="true"></span><span class="bar-fill"></span>${clip('close','关闭，回到街上','close','to-street')}</div>
 <div class="scroll-page" tabindex="0">
 <div class="bio-copy"><img class="bio-cover" src="${art('a')}" alt="安吉的竹园与溪流">
 <h1 id="leaf-title">${about.greeting}</h1>
 <div class="autograph"><details><summary><code>${a.code}</code>${svg('down')}</summary>
 <div><code>${a.define}</code>${a.steps.slice(0,3).map(s=>`<p>${s.note}</p><code>${s.code}</code>`).join('')}<p>${a.steps[3].note}</p></div></details></div>
 <div class="bio-contact">${mail}<a href="${github.url}" target="_blank" rel="noopener noreferrer" aria-label="${github.label}">GitHub${svg('out')}</a>
 <span role="status" class="mail-state"></span></div>
 ${text(about.intro)}
 <div class="paper-actions">${page('works','看作品','paper-btn soft','next')}${page('path','读经历','paper-btn subtle','next')}</div>
 </div></div></section>`
}
function aboutStreet(){
 const panel=booklet.querySelector('.bio-paper'),grip=panel.querySelector('.read-bar')
 const hud=$('hud'),home=hud.parentNode,next=hud.nextSibling,tab=hud.querySelector('[data-page="about"]')
 // Keep the real navigation available inside the dialog's focus boundary.
 booklet.append(hud);tab.setAttribute('aria-current','page')
 if(O.reduced)panel.classList.add('no-motion')
 const hello=B.Greeting.mount(panel),tip=panel.querySelector('.mail-state')
 let drag=null,feedback=0
 panel.querySelector('.copy-mail')?.addEventListener('click',async()=>{
  clearTimeout(feedback)
  try{
   await navigator.clipboard.writeText(about.email)
   if(!tip.isConnected)return
   tip.textContent='已复制邮箱';feedback=setTimeout(()=>{tip.textContent=''},1850)
  }catch{
   if(!tip.isConnected)return
   tip.textContent='请复制邮箱'
   const input=document.createElement('input')
   input.readOnly=true;input.value=about.email;input.setAttribute('aria-label','邮箱地址')
   tip.append(input);input.focus();input.select()
  }
 })
 grip.addEventListener('pointerdown',e=>{
  if(e.target.closest('button')||e.button!==0||getComputedStyle(panel).getPropertyValue('--sheet').trim()!=='1')return
  grip.setPointerCapture(e.pointerId)
  drag={id:e.pointerId,y:e.clientY,at:e.timeStamp}
  // A short pull settles back without running the entry animation again.
  panel.classList.add('arrived','dragging')
 })
 grip.addEventListener('pointermove',e=>{
  if(drag?.id===e.pointerId)panel.style.setProperty('--pull',max(0,e.clientY-drag.y)+'px')
 })
 function release(e){
  if(drag?.id!==e.pointerId)return
  const dy=e.clientY-drag.y,dt=e.timeStamp-drag.at
  drag=null;panel.classList.remove('dragging');panel.style.removeProperty('--pull')
  if(e.type==='pointerup'&&(dy>min(102,panel.offsetHeight*.22)||dy>34&&dy>dt*.58))back()
 }
 for(const event of ['pointerup','pointercancel','lostpointercapture'])grip.addEventListener(event,release)
 return {dispose(){
  clearTimeout(feedback);tab.removeAttribute('aria-current')
  home.insertBefore(hud,next);hello.dispose()
 }}
}
function pathPage(){
 return shell('经历',`${heading('橘粉　/　从训练窗到实验窗','一路上，我在做什么？')}<div class="timeline">${about.chapters.map((it,i)=>`<section><span class="timeline-no">${no(i+1)}</span><small>${towns[idCity(it.stop)]}　/　${placesName[it.stop]}</small><h2>${it.title}</h2><p>${it.body}</p><div class="paper-actions">${page(it.target,keyTitles(it.target),'paper-btn soft','next')}${visit(it.stop,'到这里')}</div></section>`).join('')}</div>
 <div class="paper-actions">${page('works','作品目录','paper-btn primary')}<a class="paper-btn subtle" href="作品索引.html#chapters">可打印的文字版 ${svg('out')}</a></div>`,{cls:'path-paper'})
}

function atlas(){
 const c=mapCity,p=M.player,t=S.town
 const coast=paths=>paths.map(poly=>'M'+poly.map(([x,z])=>x.toFixed(1)+' '+z.toFixed(1)).join('L')+'Z').join('')
 const polys=P.land.map(([i,paths])=>`<path class="isle land-${i} ${i===c?'chosen':''}" data-island="${i}" d="${coast(paths)}" fill-rule="evenodd"/>`).join('')
 const points=[[-4,41],[46,26],[127,-36],[213,28]]
 const push=(x,z)=>'left:'+((x+44)*100/305)+'%;top:'+((z+64)*100/153)+'%'
 const links=P.ports.map(({a,b})=>{const d=`M${a.join(' ')}L${b.join(' ')}`;return `<path d="${d}" stroke="#7b5536" stroke-width="4.1"/><path d="${d}" stroke="#dda975" stroke-width="2.7"/><path d="${d}" stroke="#8b603f" stroke-width="2.7" stroke-dasharray=".36 1.7"/>`}).join('')
 // Miniature print of the actual street network, tree species and footprints.
 const roads=P.streets.map(({path,w})=>`<path d="M${path.map(a=>a.join(' ')).join('L')}" stroke-width="${w*.74}" />`).join('')
 const wood=P.trees.map(([town,k,x,z,s],i)=>{
   const tone=k==='green'?'#93b44e':k==='cherry'?'#d6887d':k==='ginkgo'?'#c08727':k==='bamboo'?'#467553':k.startsWith('willow')?'#7e9a47':'#50886a'
   const r=1.045+min(1.8,s)*.53
   return `<g transform="translate(${x} ${z})"><ellipse cy="1.1" rx="${r}" ry="${r*.69}" fill="#40564645"/><circle cy="-.25" r="${r}" fill="${tone}"/><circle cx="-.54" cy="-.87" r="${r*.54}" fill="#fff8c15e"/></g>`
 }).join('')
 const mountains=B.Longjing&&P.ridge?`<path d="${coast([P.ridge])}" fill="#8ea96b" opacity=".89"/>
  <g fill="none" stroke="#688559" stroke-width=".93" stroke-linecap="round"><path d="M-25 -18Q-31 -44 -4 -40T18 -22M-22 -19Q-24 -42 -7 -36T14 -22M-18 -22Q-17 -36 -9 -33T9 -24M-14 -25Q-14 -33 -8 -30T3 -25M-11 8Q-7 3 -4 -7M-14 7Q-10 3 -7 -7"/></g>
  <path d="M${B.Outing.track.filter((a,i)=>!(i%6)||i===B.Outing.track.length-1).map(p=>[p.x,p.z]).map(([x,z])=>x.toFixed(1)+' '+z.toFixed(1)).join('L')}" fill="none" stroke="#fff5d3" stroke-width="2.12" stroke-linecap="round"/>
  <path d="M24.48 -16.23L47.36 -39.59" stroke="#e0d5b1" stroke-width="2.8"/><path d="M24.48 -16.23L47.36 -39.59" stroke="#7f9570" stroke-width=".85" stroke-dasharray="1.6 1.8"/>
  <g fill="#f4e8b3" stroke="#977452" stroke-width=".58"><circle cx="45.61" cy="-18.12" r="1.27"/><circle cx="52.48" cy="-16.3" r="1.27"/><circle cx="53.45" cy="-22.21" r="1.27"/></g>
  <g transform="translate(67.65 -42.06)" stroke-linejoin="round"><circle r="4.3" fill="#ac5940"/><path fill="#586663" stroke="#f5ce98" stroke-width=".6" d="M-4 -1.65L-1.65 -4H1.65L4 -1.65V1.65L1.65 4H-1.65L-4 1.65Z"/><circle r="1.13" fill="#f2c366"/></g>
  <path d="M100 -41h14" stroke="#536963" stroke-width="4.8"/><path d="M100 -41h14" stroke="#f1d797" stroke-width=".7"/>`:''
 const placesDrawing=P.blocks.map(({x,z,w,d,city,id})=>{
  const color=({A1:'#4d6a67',H3:'#ae6451',H5:'#2f7470',B2:'#3b6060',X7:'#7d4431'})[id]||['#7c725a','#648772','#b47544','#a45e43'][city]
  const ridge=min(w*.24,d*.42),slot=id==='H3'?`<rect x="${w*.25}" y="${d*.23}" width="${w*.5}" height="${d*.54}" rx="1" fill="#f5e7ba" stroke="#874837" stroke-width="1"/>`:''
  return `<g transform="translate(${x-w*.5} ${z-d*.5})"><rect y="1.38" width="${w}" height="${d}" rx="1" fill="#61543888"/><rect width="${w}" height="${d}" rx="1" fill="${color}"/><path d="M0 0H${w}L${w-ridge} ${d/2}H${ridge}Z" fill="#fff5dd6b"/><path d="M${w} 0v${d}l${-ridge} ${-d/2}Z" fill="#22180f42"/>${slot}</g>`
 }).join('')
 const wash=`<defs><pattern id="tide-hatch" width="44" height="23" patternUnits="userSpaceOnUse"><path d="M5 5q2 2 4 0t4 0 M26 17q2 2 4 0t4 0t4 0" fill="none" stroke="#f6ffff" opacity=".56" stroke-width=".88" stroke-linecap="round"/></pattern></defs><rect x="-44" y="-64" width="305" height="153" fill="url(#tide-hatch)"/>`
 const rose=`<g transform="translate(-33 -52) scale(.69)" opacity=".8" fill="none" stroke="#2a695d"><circle r="8.5" stroke-width=".55"/><path d="M0 -12L2 0L0 11L-2 0Z" fill="#fff7df" stroke-width=".5"/><path d="M0 -12L2 0H-2Z" fill="#245848"/><path stroke-width=".45" d="M-12 0H-4M12 0H4M-5 -5L-7 -7M5 5L7 7M5 -5L7 -7M-5 5L-7 7"/></g>`
 const pin=`<g transform="translate(${p.x} ${p.z})"><circle r="5.3" fill="#88362745"/><circle r="3.7" fill="#be4824" stroke="#fff8ec" stroke-width="1.4"/><path transform="rotate(${-p.angle*180/Math.PI})" d="M-2.1 4.6L0 8.1L2.1 4.6Z" fill="#9b351b" stroke="#fff8ec" stroke-width=".6"/></g>`
 const walking=P.ports.filter(b=>b.fromCity===t||b.toCity===t)
 const road=walking.map(b=>{
  const to=b.toCity===t?b.fromCity:b.toCity
  return `<button data-bridge="${b.id}" data-to="${to}">${svg('bridge')}<span>过${b.name}<b>去${towns[to]}</b></span>${svg('next')}</button>`
 }).join('')
 const rows=Object.values(P.stops).filter(s=>s.city===c).map((s,i)=>{
  const id=s.id,addr=places[id],target=scenePages[id]||addr.page
  return `<div class="stop-line"><span class="stop-count">${no(i+1)}</span><div><b>${placesName[id]}</b><small>${addr.prompt}</small></div><div class="stop-actions">${target?page(target,isStamp(target)?'阅读':'试试','stop-act'):''}<button data-walk="${id}" aria-label="走去${placesName[id]}">走去</button><button data-visit="${id}" aria-label="直达${placesName[id]}">直达</button></div></div>`
 }).join('')
 return shell('四城地图',`<div class="atlas-grid">
  <div class="atlas-left"><div class="atlas-print"><svg class="atlas-polys" aria-hidden="true" viewBox="-44 -64 305 153" preserveAspectRatio="none">${wash}${polys}<g pointer-events="none"><g fill="none" stroke="#fff8dc" stroke-linecap="round" stroke-linejoin="round">${roads}</g>${mountains}${wood}${placesDrawing}${links}${rose}${pin}</g></svg>
  ${points.map(([x,z],i)=>`<button style="${push(x,z)}" data-city="${i}" aria-pressed="${i===c}">${towns[i]}</button>`).join('')}</div>
  <div class="atlas-key"><span>现在在${towns[t]}</span><small>点岛屿看站点</small></div>
  <div class="routes-from">${road}</div>
  <p class="fine-print">四座城市按回忆相连。桥和街道是为这次漫游设计的。</p></div>
  <div class="atlas-right"><div class="city-line">${ink(cityIds[c])}<div><h1 id="leaf-title">${towns[c]}</h1><small>${citySubs[c]}</small></div><button class="paper-btn primary" data-home="${c}">去${towns[c]}${svg('arrow')}</button></div>
  ${c===1?'<div class="lake-route"><button data-ramble="H14">看西湖</button><button data-ramble="H15">骑去龙井村</button></div>':''}
  <div class="list-stops">${rows}</div></div></div>`,{cls:'atlas-paper'})
}
function climateRow(title,setting,choices){
 const val=B.Climate?.[setting]||O[setting]
 return `<label>${title}<select data-setting="${setting}">${choices.map(([key,n])=>`<option value="${key}" ${val===key?'selected':''}>${n}</option>`).join('')}</select></label>`
}
function help(){
 const hints=V.mobile?[['轻点','点路面走过去，点图钉读作品，点信封读手记。'],['拖动','按住街面拖动，松开就停。'],['双指','双指合拢看四城，张开回到街道。点地名可以出发。']]:
 [['方向键','也可以用 W、A、S、D 走动，或点路面自动走过去。'],['E / F','点图钉或信封读正文，走近也可按 E。长椅旁按 F 坐下。'],['Shift','在开阔处按住滑行，松开会刹停收板。'],['空格','原地小跳，或滑着板轻跳。'],['滚轮','缩小到四城全景。点右下角准星回到人物。'],['M / P','M 打开地图，P 打开护照。Esc 返回上一层或停下。']]
 return shell('怎么玩',`<div class="guide"><div class="guide-keys">${hints.map(([k,v])=>`<p><b><kbd>${k}</kbd></b><span>${v}</span></p>`).join('')}</div>
 <p class="guide-note">点路面出发，近处走，稍远滑板，长途骑车。途中再点别处就能改道。窄路不方便上车时就步行。点人物可以跟我打个招呼。</p>
 <p class="guide-note">在四城地图选杭州，点「骑去龙井村」。沿西坡上山，在茶园上方的山口停一会儿，选「沿东坡下山」就能从山的另一边下到苏堤步道。路上可以放慢速度，也能直达。</p>
 <p class="guide-note">${V.mobile?'在杭州柳岸或北京槐树下坐稳后，点提示打水漂或喂鸽子。':'杭州柳岸可以打水漂，北京槐树下可以喂鸽子。坐稳后按 F 试试，按 E 起身。'}</p>
 <div class="guide-section options"><div><h2>时间与天气</h2></div>
 ${climateRow('光线','timeMode',B.UI.skies)}${climateRow('天气','weather',B.UI.weathers)}
 <p class="guide-note">默认跟随设备时间。雨景可手动切换，无需定位。</p></div>
 <div class="guide-section"><div><h2>声音</h2><button id="mixToggle" class="paper-btn soft" data-do="sound"></button></div>
 <p class="guide-note">${towns[S.town]}　·　《${['竹露','柳浪来信','车铃过胡同','樱花连廊'][S.town]}》　过桥后会换一首。</p>
 ${[['music','音乐'],['air','街声'],['fx','动作']].map(([id,title])=>`<label class="mix">${title}<input type="range" data-level="${id}" min="0" max="100" value="${round(100*O[id])}"><output>${round(100*O[id])}%</output></label>`).join('')}</div>
 <div class="guide-section options"><div><h2>漫游</h2></div>
 ${[['walkOnly','只走路'],['reduced','减少动态']].map(([id,label])=>`<label>${label}<input type="checkbox" data-setting="${id}" ${O[id]?'checked':''}></label>`).join('')}
 <label>街景画质<select data-setting="quality">${[['auto','自动'],['high','精细'],['low','轻量']].map(([key,n])=>`<option value="${key}" ${O.quality===key?'selected':''}>${n}</option>`).join('')}</select></label></div>
 <div class="paper-actions">${page('map','四城地图','paper-btn soft','map')}<a href="作品索引.html" class="paper-btn subtle">文字版 ${svg('out')}</a></div></div>`,{cls:'guide-paper'})
}
function menu(){
 return shell('云湾　/　橘粉',`<nav class="page-menu" aria-label="云湾菜单">${[['about','person'],['works','work'],['path','book'],['passport','pass'],['map','map'],['help','help']].map(([id,ic])=>page(id,svg(ic)+(id==='help'?'怎么玩与声音设置':titles[id]),'menu-item','next')).join('')}<a href="作品索引.html" class="menu-item">${svg('book')}一页文字版${svg('out')}</a></nav>`,{cls:'menu-paper'})
}
function placeNote(id){
 const moon=id==='moons'
 const entry=places[moon?'H11':id]
 return `<aside class="paper-panel field-note"><div class="letter-head"><span>${moon?'杭州':'湘潭'}　/　${entry.title}</span>${clip('back','回到街上','close')}</div><div class="scroll-page" tabindex="0"><h1 id="leaf-title">${moon?'湖里有几个月亮？':titles[id]}</h1><p>${entry.body}</p>${moon?' <button class="paper-btn soft" data-op="moon" aria-pressed="true">熄灯看看</button>':''}</div></aside>`
}
function view(id){
 if(own(works,id))return workPage(id)
 if(own(letters,id))return letterPage(id)
 if(id.startsWith('photo-'))return photoPage(id)
 switch(id){
  case 'about':return aboutPage()
  case 'works':return workList()
  case 'path':return pathPage()
  case 'map':return atlas()
  case 'help':return help()
  case 'menu':return menu()
  case 'passport':return passport()
  case 'X01':case 'X08':case 'moons':return placeNote(id)
  default:return detail(id)
 }
}
function mountMoon(){
 const T=window.THREE,A=B.Street.scenes
 const savedFocus=V.buffer.clone(),prior=V.zoom||1,oldSky=V.sky.intensity,oldSun=V.sun.intensity
 const geometry=new T.CircleGeometry(.114,18),material=new T.MeshBasicMaterial({color:0xfff5b6}),lamps=[]
 const group=new T.Group()
 for(const x of [52,56.3,60.86]){
  const obj=A['石塔'+x];if(!obj)continue
  for(let k=0;k<5;k++){
   const m=new T.Mesh(geometry,material),a=k*Math.PI*.4
   m.position.set(obj.position.x+.478*Math.sin(a),.233,obj.position.z+.478*Math.cos(a));m.rotation.y=a
   group.add(m)
  }
 }
 V.town.add(group)
 function frame(){
  V.zoom=1;V.resize()
  V.zoom=V.w/max(17.45,min(27,V.width/31))
  V.resize();V.reset({x:56.13,z:74.61});V.cull(true);V.relight();B.Terrain.update(0);V.draw()
 }
 function lights(on){
  group.visible=on;B.Terrain.lanterns(on)
  V.sky.intensity=oldSky*.61;V.sun.intensity=oldSun*.33
  V.draw()
 }
 function dispose(){
  V.town.remove(group);geometry.dispose();material.dispose();B.Terrain.lanterns(0)
  V.sun.intensity=oldSun;V.sky.intensity=oldSky;V.zoom=prior;V.resize();V.reset(savedFocus);V.cull(true);V.relight();B.Terrain.update(0);V.draw()
  removeEventListener('resize',frame)
 }
 frame();lights(true);addEventListener('resize',frame)
 return {lights,dispose}
}
function position(){
 if(!booklet.open)return
 const card=booklet.querySelector('.postcard,.field-note')
 if(!card)return
 card.style.removeProperty('max-height')
 // Reserve the strip below the hero for longer mobile letters.
 if(innerWidth<=650&&innerHeight>=485&&own(letters,current)){
  const foot=V.project(M.player.x,M.player.altitude,M.player.z)
  card.style.maxHeight=max(236,innerHeight-foot.y-26)+'px'
 }
 if(innerWidth<=650||innerHeight<485||current==='moons'||!own(letters,current)){
  card.style.removeProperty('left');card.style.removeProperty('top');card.classList.remove('pinned','leftpin')
  return
 }
 const st=P.stops[letters[current].stop],at=N.dist(M.player,st)<4?M.player:null
 if(!at){card.style.removeProperty('left');card.style.removeProperty('top');card.classList.remove('pinned','leftpin');return}
 const point=V.project(at.x,2.24,at.z),w=card.offsetWidth,h=card.offsetHeight,margin=18
 const right=innerWidth-point.x>w+68||point.x<innerWidth*.5
 const l=right?point.x+54:point.x-54-w,t=N.clamp(point.y-.45*h,margin,innerHeight-h-margin)
 card.classList.add('pinned');card.classList.toggle('leftpin',!right)
 card.style.setProperty('--tail',N.clamp(point.y-t,30,h-34)+'px')
 card.style.left=N.clamp(l,margin,innerWidth-w-margin)+'px';card.style.top=t+'px'
}
function attach(id){
 if(id==='about')return aboutStreet()
 if(id==='moons')return mountMoon()
 const host=$('demo')
 if(!host)return
 const opt={onClose:back,onRead:()=>previous()==='w3'?back():open('w3'),onComplete:()=>{O.state[id]=true;B.save()}}
 if(id==='robot')return B.Robot.mount(host,opt)
 if(id==='meal')return B.Meal.mount(host,opt)
 if(id==='control')return B.Control.mount(host,opt)
 if(own(mini,id))return B.Exhibits.mount(host,mini[id],{reduced:O.reduced,fromStreet:id==='signal'&&!previous()})
}
function keepPosition(){
 if(!current)return
 const el=booklet.querySelector('.scroll-page'),node=stack[stack.length-1]
 if(el&&node)node.y=scrollBook[current]=el.scrollTop
 if(node&&current==='map')node.city=mapCity
 if(node&&booklet.contains(document.activeElement))node.focus=[...booklet.querySelectorAll('button,a,input,summary,select')].indexOf(document.activeElement)
 if(node&&current==='about')node.explain=!!q('.autograph details')?.open
}
function display(node,restoring=false){
 const id=node.id
 if(module)module.dispose?.()
 module=null;current=id;epoch++
 if(id==='map')mapCity=node.city??S.town
 fresh=isStamp(id)&&!O.stamps.includes(id)
 if(fresh){O.stamps.push(id);B.save();B.UI.refresh()}
 B.Audio.fx(fresh?'stamp':'paper')
 booklet.className=own(works,id)?'work-open':own(letters,id)?'card-open':id.startsWith('photo-')?'photo-open':id==='moons'?'moon-open':id==='X01'||id==='X08'?'landmark-open':'sheet-open'
 booklet.dataset.view=id;booklet.setAttribute('aria-label',id.startsWith('photo-')?'作品大图':keyTitles(id));booklet.innerHTML=view(id)
 if(!booklet.open)booklet.showModal()
 if(id==='about'&&node.explain)q('.autograph details').open=true
 if(id==='help')B.UI.refresh()
 module=attach(id)||null
 const scroll=booklet.querySelector('.scroll-page'),saved=node.y??(isStamp(id)?scrollBook[id]:0)??0
 const target=restoring&&node.focus>=0?booklet.querySelectorAll('button,a,input,summary,select')[node.focus]:null
 ;(target||scroll||booklet.querySelector('button'))?.focus({preventScroll:true})
 if(scroll)scroll.scrollTop=saved
 position()
 B.Audio.levels()
 document.title=(keyTitles(id)||'作品图')+' · 云湾'
}
function serial(){return {bay:true,sourceTag,items:stack.map(({id,city,y,focus,explain})=>({id,city,y,focus,explain}))}}
function route(mode){
 // Coalesce any second action during the browser's async traversal.
 if(pending){pending.changed=true;return}
 try{
  const path=locationBase+(current?'#'+current:baseHash)
  const own=history.state?.sourceTag===sourceTag
  const depth=current?(own?history.state.depth:0)+(mode==='push'?1:0):0
  history[mode+'State']({...serial(),depth},'',path)
 }catch{/* Local file viewers can disable the history API. */}
}
function unwind(all){
 const prev=history.state
 if(pending||!prev?.depth||prev.sourceTag!==sourceTag){route('replace');return}
 const n=all?prev.depth:1
 // Don't leave this visit when a browser prunes or throttles session history.
 // Display state still works in a local viewer without the Navigation API.
 const nav=window.navigation
 if(nav?.currentEntry&&typeof nav.entries==='function'){
  const target=nav.entries()[nav.currentEntry.index-n]
  if(!target?.sameDocument||target.url?.split('#')[0]!==locationBase){route('replace');return}
 }
 const op=pending={changed:false}
 try{
  history.go(-n)
  setTimeout(()=>{if(pending===op){pending=null;route('replace')}},400)
 }catch{pending=null;route('replace')}
}
function freeze(id){
 if(S.opening)B.App.finish()
 if(S.paused)return
 returnFocus=document.activeElement
 if(id==='about'||id==='map'&&(M.trip?.board||M.trip?.bike||M.player.ride)){
  M.keys.clear();M.stick.x=M.stick.y=0;B.UI.releaseStick()
 }else M.cancel()
 B.UI.reading();S.paused=true;document.body.classList.add('is-reading')
 V.remember();V.draw()
}
function open(id,replace=false,extra={}){
 if(!valid(id)||!S.started)return false
 if(id==='moons'&&(S.town!==1||N.dist(M.player,P.stops.H11)>3)){M.teleport(P.stops.H11,.07)}
 if(current===id)return true
 if(!current)freeze(id)
 else {keepPosition();route('replace')}
 if(replace&&stack.length)stack.pop()
 const node={id,...extra};stack.push(node)
 if(stack.length>19)stack.splice(1,1)
 display(node);route(replace?'replace':'push')
 return true
}
function leave(){
 keepPosition();module?.dispose?.();module=null;stack=[];current='';epoch++
 if(booklet.open)booklet.close()
 booklet.innerHTML='';booklet.className='';delete booklet.dataset.view
 document.body.classList.remove('is-reading')
 document.title='云湾 · 橘粉的四城邮册'
 S.paused=false;B.Audio.levels();B.UI.returnToStreet()
 const focus=returnFocus?.isConnected&&returnFocus!==document.body&&returnFocus.getClientRects().length?returnFocus:$('street')
 focus.focus({preventScroll:true});returnFocus=null
}
function back(){
 if(!current)return
 keepPosition()
 if(stack.length<=1){close();return}
 stack.pop();display(stack.at(-1),true);unwind(false)
}
function close(){
 if(!current)return
 leave();unwind(true)
}
function launch(){
 if(installed)return
 installed=true
 const entry=initial()
 locationBase=location.href.split('#')[0]
 baseHash=params.has('card')||params.has('work')?'#street':''
 route('replace')
 if(valid(entry))open(entry)
}
addEventListener('popstate',e=>{
 if(!S.started)return
 const id=location.hash.slice(1)
 if(pending){
  const changed=pending.changed;pending=null
  if(changed||id===current||!current&&!valid(id)){
   if(changed)route(current?'push':'replace')
   return
  }
 }
 if(!valid(id)){if(current)leave();return}
 if(current===id)return
 if(!current)freeze(id)
 else keepPosition()
 const items=e.state?.bay&&Array.isArray(e.state.items)?e.state.items.filter(n=>valid(n.id)):[]
 stack=items.at(-1)?.id===id?items:[{id}]
 display(stack.at(-1),true)
})
function navigate(d){
 close()
 if((d.home!=null||d.visit)&&V.baseW/V.zoom>=79){V.zoom=1;V.lens()}
 if(d.home!=null){
  const dest=V.homes[+d.home];M.teleport(dest,dest.angle);return
 }
 if(d.bridge){M.goBridge(d.bridge,+d.to);return}
 const st=P.stops[d.walk||d.visit]
 if(!st)return
 if(d.walk){if(!M.go(st,()=>B.UI.meet(st)))B.toast('这里走不过去，可以从地图直达。');return}
 const angle=B.UI.facing(st)
 if(!M.teleport(st,angle))B.toast('这里暂时不能落脚，先在旁边走走。')
}
function stepWork(d){
 const i=keys.indexOf(current)
 if(i>=0)open(keys[(i+keys.length+d)%keys.length],true,{y:0})
 else if(current.startsWith('photo-')){
  const [,id,n]=current.split('-'),length=works[id].photos.length
  open('photo-'+id+'-'+((+n+d+length)%length),true)
 }
}
booklet.addEventListener('cancel',e=>{e.preventDefault();if(!B.Control?.cancelEdit()&&!B.Robot?.cancelEdit())back()})
booklet.addEventListener('click',e=>{
 if(e.target===booklet){back();return}
 const island=e.target.closest('[data-island]')
 if(island){booklet.querySelector('[data-city="'+island.dataset.island+'"]')?.click();return}
 const b=e.target.closest('button,[data-op]')
 if(!b||b.disabled||!booklet.contains(b)||b.closest('#demo'))return
 const d=b.dataset
 if(d.page){
  if(b.closest('#hud')){e.stopPropagation();if(d.page===current){back();return}}
  open(d.page);return
 }
 if(d.ramble){
  const stop=P.stops[d.ramble]
  navigate({visit:stop.id})
  if(N.dist(stop,M.player)<.035)B.UI.trigger(stop)
  return
 }
 if(d.home!=null||d.visit||d.walk||d.bridge){navigate(d);return}
 if(d.city!=null){
   mapCity=+d.city;stack.at(-1).city=mapCity;booklet.innerHTML=atlas()
   const list=q('.atlas-right')
   if(list&&innerWidth<760&&list.getBoundingClientRect().top>innerHeight*.63)list.scrollIntoView({block:'start',behavior:O.reduced?'instant':'smooth'})
   booklet.querySelector('[data-city="'+mapCity+'"]').focus({preventScroll:true})
   route('replace');return
 }
 if(d.do==='sound'){B.UI.sound();return}
 switch(d.op){
  case 'prev':case 'pic-prev':stepWork(-1);break
  case 'next':case 'pic-next':stepWork(1);break
  case 'expand':{
   const full=booklet.classList.toggle('expanded')
   b.innerHTML=svg(full?'shrink':'expand');b.title=full?'还原阅读':'展开阅读';b.setAttribute('aria-label',b.title);break
  }
  case 'moon':{const on=b.getAttribute('aria-pressed')!=='true';b.setAttribute('aria-pressed',String(on));b.textContent=on?'熄灯看看':'再点一次灯';module?.lights?.(on);break}
  case 'magnify':q('.photo-pan')?.classList.toggle('magnified');break
  case 'back':back();break
  case 'close':close();break
 }
})
booklet.addEventListener('keydown',e=>{
 if(e.defaultPrevented||e.altKey||e.metaKey||e.ctrlKey)return
 if(e.key==='Escape'){
  e.preventDefault()
  if(!B.Control?.cancelEdit()&&!B.Robot?.cancelEdit())back()
  return
 }
 if(e.target.closest('#demo,input,select,textarea')||!current.startsWith('photo-')&&!own(works,current))return
 if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();stepWork(e.key==='ArrowLeft'?-1:1)}
})
booklet.addEventListener('input',e=>{
 const el=e.target,k=el.dataset.level
 if(!['air','fx','music'].includes(k))return
 O[k]=+el.value/100;el.nextElementSibling.value=el.value+'%';B.Audio.levels();B.save()
})
booklet.addEventListener('change',e=>{
 const el=e.target,k=el.dataset.setting
 if(k==='timeMode'||k==='weather'){B.UI.setSky(k==='timeMode'?el.value:undefined,k==='weather'?el.value:undefined);return}
 if(!['walkOnly','quality','reduced'].includes(k))return
 O[k]=k==='quality'?el.value:el.checked;B.save()
 if(k==='quality'){V.quality=O.quality==='low'?0:1;V.resize();V.draw()}
 if(k==='reduced'){B.UI.resize();if(O.reduced)B.Dot?.clear()}
})
B.Reader={open,close,back,launch,position,startStop,entry:initial,get pending(){return !!pending},get id(){return current},get depth(){return stack.length}}
})()
