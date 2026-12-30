/* Continuous walk mask plus a half-metre routing grid. (x,z) is east,south. */
(()=>{
'use strict'
const {walk:boundary,ports,stops,land}=Bay.plan;
const {max,min,hypot,ceil,floor,round,abs}=Math,clamp=(a,l=0,h=1)=>max(l,min(a,h)),pt=(x,z)=>({x,z}),dist=(a,b)=>hypot(b.x-a.x,b.z-a.z),mix=(a,b,t)=>a+(b-a)*t;
const X0=-39,Z0=-58,W=594,H=293,step=.5;
const rows={},segments=[];
/* The closed walk mask is static. A metre cell without any edge has
 * constant winding parity, so cache just that result. A cell touched
 * even by a corner is always tested against the original edges. */
const span=ceil(W*step),interior=new Int8Array(span*ceil(H*step))
const cell=(x,z)=>(z-Z0)*span+x-X0
// Each 4 m tile includes the edges within a 1.5 m rim. Long sweeps
// can query several tiles or use the row index for shallow chords.
const rim=1.5,tiles=ceil(span/4),near=[],empty=[]
const tile=(x,z)=>floor((z-Z0)/4)*tiles+floor((x-X0)/4)
function localEdges(x,z){return near[tile(x,z)]||empty}
function edges(loop,fn){for(let i=0,j=loop.length-1;i<loop.length;j=i++)fn(...loop[j],...loop[i])}
for(const line of boundary)edges(line,(a,b,c,d)=>{
 const e=[a,b,c,d];segments.push(e);
 const x0=min(a,c),x1=max(a,c),z0=min(b,d),z1=max(b,d)
 for(let z=floor(z0);z<=floor(z1);z++){
  (rows[z]??=[]).push(e)
  interior.fill(-1,cell(floor(x0),z),cell(floor(x1)+1,z))
 }
 for(let j=floor((z0-Z0-rim)*.25);j<=floor((z1-Z0+rim)*.25);j++)
  for(let i=floor((x0-X0-rim)*.25);i<=floor((x1-X0+rim)*.25);i++)(near[j*tiles+i]??=[]).push(e)
});
function valid(x,z){
 const row=floor(z),list=rows[row]
 if(!list||!Number.isFinite(x)||x<X0||x>=X0+span)return false
 const id=cell(floor(x),row),cached=interior[id]
 if(cached>0)return cached===1
 const ok=contains(x,z,list)
 if(!cached)interior[id]=ok?1:2
 return ok
}
function contains(x,z,list){
 let ok=false
 for(let i=0;i<list.length;i++){
  const e=list[i],b=e[1],d=e[3]
  if((b>z)!==(d>z)&&x<(e[2]-e[0])*(z-b)/(d-b)+e[0])ok=!ok
 }
 return ok
}
function straight(a,b){
 if(!valid(a.x,a.z)||!valid(b.x,b.z))return false;
 const dx=b.x-a.x,dz=b.z-a.z;
 const lx=min(a.x,b.x),hx=max(a.x,b.x),lz=min(a.z,b.z),hz=max(a.z,b.z);
 // Each midpoint tile includes a 1.5 m border, covering the whole
 // subsegment with room for rounding. Only the candidate lists change:
 // test intersections against the original chord, never a rounded join.
 const extent=max(abs(dx),abs(dz))
 if(extent<=2*rim)return clearLine(localEdges((lx+hx)*.5,(lz+hz)*.5),a.x,a.z,dx,dz,lx,hx,lz,hz)
 const slices=ceil(extent/(2*rim-.01)),first=floor(lz),bands=floor(hz)-first+1,tiled=slices<=4*bands
 let last
 for(let t=0,n=tiled?slices:bands;t<n;t++){
  const f=(t+.5)/slices
  const row=tiled?localEdges(a.x+dx*f,a.z+dz*f):rows[first+t]||empty
  if(row===last)continue
  if(!clearLine(row,a.x,a.z,dx,dz,lx,hx,lz,hz))return false
  last=row
 }
 return true
}
function clearLine(row,ax,az,dx,dz,lx,hx,lz,hz){
 for(let i=0;i<row.length;i++){
  const e=row[i],x=e[0],z=e[1],u=e[2],v=e[3]
  if((x<lx&&u<lx)||(x>hx&&u>hx)||(z<lz&&v<lz)||(z>hz&&v>hz))continue
  const det=dx*(v-z)-dz*(u-x);if(abs(det)<1e-10)continue
  const s=((x-ax)*(v-z)-(z-az)*(u-x))/det,r=((x-ax)*dz-(z-az)*dx)/det
  if(s>=0&&s<=1&&r>=0&&r<=1)return false
 }
 return true
}
function nearest(p,r=2.4){
 if(valid(p.x,p.z)&&!coastZone(p,1e-5))return pt(p.x,p.z)
 let best=null,near=r;
 for(const [x,z,u,v] of segments){
  const dx=u-x,dz=v-z,l=dx*dx+dz*dz;if(!l)continue;
  const t=clamp(((p.x-x)*dx+(p.z-z)*dz)/l),a=x+dx*t,b=z+dz*t,d=hypot(p.x-a,p.z-b);
  if(d>=near)continue;
  const k=.068/Math.sqrt(l);
  for(const sign of [-1,1]){
    const xx=a-dz*k*sign,zz=b+dx*k*sign;
    if(!valid(xx,zz))continue
    let q=pt(xx,zz)
    // At a right-angle corner the normal to one wall lies exactly
    // on the next wall. Start a little way inside both free edges.
    if(coastZone(q,1e-5)){
     const f=(t<.5?1:-1)*k
     q=pt(xx+dx*f,zz+dz*f)
     if(!valid(q.x,q.z)||coastZone(q,1e-5))continue
    }
    near=d;best=q;break
  }
 }return best
}
let mesh;const idx=(x,z)=>z*W+x,origin=k=>{
 const x=X0+(k%W)*step,z=Z0+floor(k/W)*step;
 // The north post of the ginkgo bridge and the parked bicycles leave a
 // continuous opening between grid rows. Sample it without changing the
 // walk boundary. All edges still go through straight() below.
 // The kerb between the workshop wall and the cycle rack is centred
 // between two grid columns. The walk mask already accounts for a bag.
 if(x===110&&z>=-14.5&&z<=-12.5)return pt(110.2235,z)
 return pt(x,z===-7&&(x===109||x===109.5)?-6.875:z)
};
const offsets=[1,-1,W,-W,W+1,W-1,1-W,-1-W];
function prepare(){
 if(mesh)return
 // Four byte planes, baked from this same mask and the actual road faces.
 // Unpack once instead of blocking the first walk with 174,042 grid tests.
 if(Bay.pavements&&window.fflate&&Bay.bytes){
  try{
   const data=fflate.gunzipSync(Bay.bytes(Bay.pavements)),n=W*H
   if(data.length===4*n){
    mesh={cells:data.subarray(0,n),links:data.subarray(n,2*n),room:data.subarray(2*n,3*n),street:data.subarray(3*n)}
    Bay.pavements=null
    return
   }
  }catch{}
 }
 mesh={cells:new Uint8Array(H*W),links:new Uint8Array(H*W)};
 const {cells,links}=mesh;
 for(let z=1;z<H-1;z++)for(let x=1;x<W-1;x++){const k=idx(x,z),q=origin(k);cells[k]=valid(q.x,q.z)?1:0}
 for(let k=W;k<cells.length-W;k++)if(cells[k]){
  const a=origin(k);
  for(const t of [0,2,4,5]){
   const n=k+offsets[t];
   if(cells[n]&&straight(a,origin(n))){links[k]|=1<<t;links[n]|=1<<[1,0,3,2,7,6,5,4][t]}
  }
 }
}
function gridpoint(a,street=false){
 const shoulder=street===2
 let index=-1,r=Infinity,x0=round((a.x-X0)/step),z0=round((a.z-Z0)/step);
 for(let j=z0-2;j<=z0+2;j++)for(let i=x0-2;i<=x0+2;i++){
  const k=idx(i,j),v=origin(k),d=dist(a,v);
  if(mesh.cells[k]&&d<r&&(!street||mesh.street[k]||shoulder&&mesh.cells[k]!==3&&d<.84)&&
    ((street?Bay.Trips.campusClear:straight)(a,v)||shoulder&&d<.84&&straight(a,v))){r=d;index=k}
 }// A thin, open service path can have no sample in the first square.
 if(index<0&&!street)for(let j=z0-5;j<=z0+5;j++)for(let i=x0-5;i<=x0+5;i++){
  const k=idx(i,j),v=origin(k),d=dist(a,v)
  if(mesh.cells[k]&&d<r&&straight(a,v)){r=d;index=k}
 }
 return index
}
// A tyre has a longer footprint than a walking avatar. Prefer the centre
// of a lane, and test shortcuts along the whole chord, not just its ends.
function corridor(a,b,r){
 if(!straight(a,b))return false
 if(!r)return true
 const n=ceil(dist(a,b)/.36)
 for(let j=1;j<n;j++)if(coastZone(pt(mix(a.x,b.x,j/n),mix(a.z,b.z,j/n)),r))return false
 return true
}
function clearance(k){
 const room=mesh.room||(mesh.room=new Uint8Array(W*H))
 if(!room[k]){
  const q=origin(k)
  room[k]=coastZone(q,.35)?1:coastZone(q,.68)?2:coastZone(q,.93)?3:coastZone(q,1.26)?4:5
 }
 return room[k]
}
// Cell 4 is pavement swept by the corner of a bus or van. Don't slice
// through that strip when removing waypoints on the near side of the road.
function streetRoom(a,b,r){
 prepare()
 const span=dist(a,b),n=ceil(span/.34)
 for(let i=1;i<n;i++){
  const f=i/n,x=mix(a.x,b.x,f),z=mix(a.z,b.z,f)
  if(mesh.cells[idx(round((x-X0)/step),round((z-Z0)/step))]===4||r&&coastZone({x,z},r))return false
 }
 return true
}
const vergePrices=[0,1.38,1.065,1.009,1,1],footPrices=[0,9,2.8,1.36,1.14,1]
let searchId=0,work
// The primary layers use the whole walkable mask (3) or favour
// clear verges along long, busy stretches (4). The marked-only layer
// and its short kerb extension (2) remain available as fallbacks.
// Sample the baked shoulder mask cheaply. A long diagonal along the
// centre of a busy road is often only centimetres shorter than using
// its clear side, and can put both wheels in the path of an oncoming bus.
function verge(q){
 return mesh.cells[idx(round((q.x-X0)/step),round((q.z-Z0)/step))]===1
}
function exposure(a,b){
 prepare()
 const d=dist(a,b),n=max(1,ceil(d/.42))
 let road=0
 for(let i=0;i<n;i++){
  const t=(i+.5)/n,k=idx(round((mix(a.x,b.x,t)-X0)/step),round((mix(a.z,b.z,t)-Z0)/step))
  const type=mesh.cells[k]
  if(type>1)road++
 }
 return d*road/n
}
function route(a,b,wide=0,street=false){
 const free=street===3||street===4,side=street===4
 if(corridor(a,b,wide)&&(!street||free||Bay.Trips.campusClear(a,b))&&(!side||exposure(a,b)<11))return [pt(b.x,b.z)];
 prepare()
 if(street&&!free&&!mesh.street)return null
 const src=gridpoint(a,!free&&street),end=gridpoint(b,!free&&street);if(src<0||end<0)return null
 const shoulder=street===2,links=street&&!shoulder&&!free?mesh.street:mesh.links
 // Keep the frontier alongside the other A* scratch arrays. Entries
 // can repeat when their cost improves, so grow on demand rather than
 // assuming a fixed frontier size. Equal scores retain the same order.
 if(!work)work={cost:new Float64Array(W*H),prev:new Int32Array(W*H),seen:new Uint32Array(W*H),visited:new Uint32Array(W*H),
  keys:new Int32Array(1024),scores:new Float64Array(1024)}
 const {cost,prev,seen,visited}=work,pass=++searchId,endX=end%W,endZ=floor(end/W)
 const {cells,room}=mesh
 let {keys,scores}=work,size=0
 cost[src]=0;visited[src]=pass
 function push(k,score){
  if(size===keys.length){
   work.keys=new Int32Array(size*2);work.keys.set(keys);keys=work.keys
   work.scores=new Float64Array(size*2);work.scores.set(scores);scores=work.scores
  }
  let i=size++
  while(i>0){
   const j=(i-1)>>1
   if(scores[j]<=score)break
   keys[i]=keys[j];scores[i]=scores[j];i=j
  }
  keys[i]=k;scores[i]=score
 }
 function pop(){
  const k=keys[0],last=keys[--size],score=scores[size]
  let j=0
  while(j*2+1<size){
   let i=j*2+1
   if(i+1<size&&scores[i]>scores[i+1])i++
   if(score<=scores[i])break
   keys[j]=keys[i];scores[j]=scores[i];j=i
  }
  keys[j]=last;scores[j]=score
  return k
 }
 push(src,0)
 while(size){
  const k=pop();if(seen[k]===pass)continue;seen[k]=pass;
  if(k===end)break;
  const mask=links[k],base=cost[k]
  for(let i=0;i<8;i++)if(mask&(1<<i)){
   const n=k+offsets[i];if(seen[n]===pass)continue
   const type=cells[n]
   if(shoulder&&type===3)continue
   const stepCost=i<4?1:Math.SQRT2
   // All surface multipliers are at least one. A cheaper or equal
   // earlier visit cannot improve by looking up this cell's verge.
   if(visited[n]===pass&&cost[n]<=base+stepCost)continue
   let price
   if(free)price=(side&&type>1?1.21:type===3?1.08:1)*(wide?vergePrices[room?.[n]||clearance(n)]:1)
   else if(street)price=type===5?4.5:type===4?(shoulder?1.7:6.2):wide?vergePrices[room?.[n]||clearance(n)]:1
   else price=wide?footPrices[room?.[n]||clearance(n)]:1
   const s=base+stepCost*price
   if(visited[n]===pass&&cost[n]<=s)continue;
   cost[n]=s;prev[n]=k;visited[n]=pass;
   const dx=abs(n%W-endX),dz=abs(floor(n/W)-endZ);push(n,s+max(dx,dz)+min(dx,dz)*.4142)
  }
 }
 if(seen[end]!==pass)return null;
 const raw=[pt(b.x,b.z)];for(let v=end;v!==src;v=prev[v])raw.push(origin(v));raw.push(origin(src));raw.reverse();
 const out=[];let from=a;
 const clear=street&&!free?Bay.Trips.campusClear:straight
 const connect=street&&!free?(s,t)=>clear(s,t)&&streetRoom(s,t,wide):(s,t)=>corridor(s,t,wide)&&(!side||exposure(s,t)<10.8)
 for(let j=0;j<raw.length;){
  let k=j
  // Test a long clear stretch logarithmically. Keep the near samples
  // around each bend for the narrow approach between pillars.
  if(street){
   let jump=2
   while(k<raw.length-1){
    const next=min(raw.length-1,k+jump)
    if(!connect(from,raw[next])){
     let r=next-1
     while(k<r){const m=(k+r+1)>>1;if(connect(from,raw[m]))k=m;else r=m-1}
     for(let v=k+1;v<min(raw.length,k+6);v++)if(connect(from,raw[v]))k=v
     break
    }
    k=next;jump*=2
   }
  }else for(let v=j+1;v<raw.length;v++){if(connect(from,raw[v]))k=v;else if(v-k>6)break}
  if(!clear(from,raw[k])&&!(shoulder&&dist(from,raw[k])<.86&&straight(from,raw[k])))return null;
  from=raw[k];if(!out.length||dist(from,out.at(-1))>.01)out.push(from);j=k+1
 }
 return out
}
const bridgeAxes=ports.map(b=>({b,x:b.a[0],z:b.a[1],ux:(b.b[0]-b.a[0])/b.length,uz:(b.b[1]-b.a[1])/b.length}))
function onBridge(p,pad=0){
 const px=p.x,pz=p.z
 for(let i=0;i<bridgeAxes.length;i++){
  const {b,x,z,ux,uz}=bridgeAxes[i],dx=px-x,dz=pz-z
  const t=dx*ux+dz*uz,c=dx*uz-dz*ux
  if(t>=-pad&&t<=b.length+pad&&abs(c)<b.width*.5+pad)return {bridge:b,t:clamp(t/b.length),c}
 }return null
}
const islands=new Map()
for(const [,loops] of land){
 const table={}
 for(const ring of loops)edges(ring,(a,b,c,d)=>{
  const e=[a,b,c,d]
  for(let z=floor(min(b,d));z<=floor(max(b,d));z++)(table[z]??=[]).push(e)
 })
 islands.set(loops,table)
}
function inside(p,loops){
 const table=islands.get(loops)
 if(table)return contains(p.x,p.z,table[floor(p.z)]||empty)
 let yes=false;for(const line of loops)edges(line,(a,b,c,d)=>{if((b>p.z)!==(d>p.z)&&p.x<(c-a)*(p.z-b)/(d-b)+a)yes=!yes});return yes
}
function city(p){
 const span=onBridge(p);if(span)return span.t<.5?span.bridge.fromCity:span.bridge.toCity;
 if(p.x>75&&p.x<79&&p.z>44&&p.z<53)return 1;
 for(const [i,loops] of land)if(inside(p,loops))return i;
 let radius=Infinity,n=0;for(const s of Object.values(stops)){const d=dist(s,p);if(d<radius){radius=d;n=s.city}}return n
}
function objective(p){
 let d=Infinity,offer=null;
 for(const b of ports)for(const pos of [b.a,b.b]){const q=pt(...pos),r=dist(p,q);if(r<d){offer=b;d=r}}
 return offer
}
function coastZone(p,r=.39){
 const local=r<=rim?localEdges(p.x,p.z):null
 const end=local?floor(p.z-r):floor(p.z+r)
 for(let j=floor(p.z-r);j<=end;j++){
  const list=local||rows[j]||empty
  for(let i=0;i<list.length;i++){
   const e=list[i],a=e[0],b=e[1],c=e[2],d=e[3]
   if(a<p.x-r&&c<p.x-r||a>p.x+r&&c>p.x+r)continue
   const u=c-a,v=d-b,s=clamp(((p.x-a)*u+(p.z-b)*v)/(u*u+v*v||1))
   if((p.x-a-u*s)**2+(p.z-b-v*s)**2<r*r)return true
  }
 }return false
}
const slowIds=['A01','A02','A03','A05','H01','H02','H12','B01','B02','B04','X04','X06','X07'];
function safeBoard(p,margin=0){
 if(coastZone(p,.16+margin))return false;
 return !slowIds.some(k=>dist(p,stops[k])<(k==='H01'?3:1.95)+margin)
}
function floorAt(p){
 const s=onBridge(p);if(s)return s.bridge.id==='ah'?'wood':'deck';
 if(abs(p.x-77)<1.8&&abs(p.z-48.78)<4.05)return 'wood';
 if(p.x>165&&p.x<228&&p.z>46&&p.z<55)return 'wet';
 return 'stone'
}
function walk(a,dx,dz,allow=()=>true){
 const b=pt(a.x+dx,a.z+dz);if(straight(a,b)&&allow(b))return b;
 for(const v of abs(dx)>abs(dz)?[pt(b.x,a.z),pt(a.x,b.z)]:[pt(a.x,b.z),pt(b.x,a.z)]){
  if(dist(a,v)>1e-6&&straight(a,v)&&allow(v))return v
 }return pt(a.x,a.z)
}
Bay.Nav={verge,exposure,pt,streetRoom,valid,nearest,city,onBridge,inside,objective,straight,route,prepare,walk,safeBoard,coastZone,floorAt,dist,clamp,mix,corridor}
})();

/* A planned journey owns one vehicle from the departure to the destination.
 * Each rounded corner is sampled in world space. Arc length, ground contact,
 * wheel spin, turn lean and the path preview all use the same samples. */
(()=>{
'use strict'
const {Nav:N,plan}=Bay,{pt,dist,mix,clamp,onBridge,straight,valid,coastZone}=N
const {PI,abs,max,min,hypot,atan2,cos,sin,ceil,sqrt}=Math
const wrap=a=>atan2(sin(a),cos(a))
const point=(p,q,t)=>pt(mix(p.x,q.x,t),mix(p.z,q.z,t))
const along=(p,a,z,x=0)=>pt(p.x+sin(a)*z+cos(a)*x,p.z+cos(a)*z-sin(a)*x)
const heading=(a,b)=>atan2(b.x-a.x,b.z-a.z)
const cache=new Map()
function leg(a,b,wide){
 const id=[a.x,a.z,b.x,b.z,wide].join('/')
 if(cache.has(id))return cache.get(id)
 const path=N.route(a,b,wide)
 if(cache.size>=224)cache.delete(cache.keys().next().value)
 cache.set(id,path)
 return path
}
// The workshop doors open onto three separate zebra crossings. Stay on the
// outer pavement until reaching the correct door. The covered walkway in
// Xiangtan likewise has a pavement on its south side leading to the crossing.
const campusLines=[
 [
  [[107,-6.15],[109.3,-6.7],[114.2,-5.6],[116.5,-6.76],[120.62,-7.25],[130.01,-7.47],[140,-7.42],[144,-7.43],[148,-7.59],[150.28,-8.32],[154.99,-9.51],[157.61,-9.77],[159.38,-11.15],[163.47,-13.47],[168,-13.9],[181,-13.95]],
  [[113.35,-14.42],[116.42,-13.56],[119.88,-11.43],[120.62,-7.25]],
  [[130.01,-7.47],[130,-18.9]],[[140,-7.42],[140,-18.9]],[[150.28,-8.32],[150,-18.9]],
  [[144,-7.43],[144,-8.087]],[[148,-7.59],[148,-6.437]]
 ],[
  [[181,6.12],[181.91,9.14],[185.95,9.95],[185.95,20.42],[182.57,20.42],[181.49,21.75],[181.53,25.49],[184.44,26.23],[196.21,26.23],[196.21,36.55],[197.08,37.68],[197.08,39.78],[195.69,42.08],[195.69,45.36],[195.69,47.75],[195.69,55.66]],
  [[166.2,56],[170.12,55.92],[176,55.82],[185,55.82],[195.69,55.66],[200.22,55.98],[210.46,55.98]],
  [[167,60],[169.2,59.26],[170.12,55.92]],[[176,52.55],[176,55.82]],[[185,52.55],[185,55.82]],
  [[195.69,45.36],[199,45.55],[210.37,45.73],[218,45.2]],
  [[185,55.82],[185.14,60.14],[185.14,66.85],[192,66.85],[195.3,66.94],[198.4,64.94],[210.4,64.94],[212.63,66.45],[216.44,66.46],[217,65.5]],
  [[178,65.5],[178.54,66.87],[185.14,66.85]],[[192,66.85],[192,65.5]],
  [[195.69,55.66],[196.74,60.49],[196.77,64.18],[198.4,64.94]],
  [[199,45.55],[198.05,48.76],[195.69,55.66]],
  [[218,45.2],[225.12,45.87],[225.12,56.71],[225.12,61.66],[224.05,65.87],[221.33,65.87],[216.44,66.46]]
 ]
]
const campusGraph=campusLines.map(lines=>{
 const nodes=[],byKey=new Map()
 for(const line of lines){
  let last
  for(const [x,z] of line){
   const key=x+' '+z
   if(!byKey.has(key)){const q={x,z,idx:nodes.length,edges:[]};nodes.push(q);byKey.set(key,q)}
   const n=byKey.get(key)
   if(last){const d=dist(last,n);last.edges.push([n,d]);n.edges.push([last,d])}
   last=n
  }
 }
 return nodes
})
function campusArea(s,t){
 return min(s.x,t.x)>86&&max(s.z,t.z)<=-2||min(s.x,t.x)>146&&min(s.z,t.z)>=3.98
}
function campusCrossing(p){
 return p.z< -3.8&&p.x>100&&p.x<165||p.x>175&&p.z>4&&p.z<44||p.x>195&&p.z>=44&&p.z<70
}
// The artwork includes isolated strips beside lamp posts and the back of
// the arcade. An unrestricted mesh path can reach them only via a lane.
// Index the same asphalt triangles that are rendered, including flared
// junction corners that cannot be inferred from the centre lines.
const campusLanes=new Map(),campusCell=(x,z)=>Math.floor(x/5)*128+Math.floor(z/5)
for(const sec of plan.ground){
 if(sec.name!=='asphalt')continue
 for(const [vertices,indices] of sec.tri)for(let i=0;i<indices.length;i+=3){
  const a=2*indices[i],b=2*indices[i+1],c=2*indices[i+2]
  const x=vertices[a],z=vertices[a+1],u=vertices[b],v=vertices[b+1],r=vertices[c],s=vertices[c+1]
  const face=[x,z,u-x,v-z,r-x,s-z,(u-x)*(s-z)-(v-z)*(r-x)]
  const sign=face[6]<0?-1:1
  const side=(x,z,u,v)=>[sign*(z-v),sign*(u-x),sign*(x*v-z*u)]
  face.sides=[side(x,z,u,v),side(u,v,r,s),side(r,s,x,z)]
  for(let j=Math.floor(min(x,u,r)/5);j<=Math.floor(max(x,u,r)/5);j++)
   for(let k=Math.floor(min(z,v,s)/5);k<=Math.floor(max(z,v,s)/5);k++){
    const id=j*128+k
    if(!campusLanes.has(id))campusLanes.set(id,[])
    campusLanes.get(id).push(face)
   }
 }
}
function campusDry(x,z,crossing=true){
 const faces=campusLanes.get(campusCell(x,z))
 if(!faces)return true
 for(const [a,b,u,v,r,s,det] of faces){
  const k=(x-a)*s-(z-b)*r,l=(z-b)*u-(x-a)*v
  if(det>0?k<0||l<0||k+l>det:k>0||l>0||k+l<det)continue
  return crossing&&plan.traffic.crossings.some(([h,n,dx,dz,w])=>abs((x-h)*dx+(z-n)*dz)<w*.41&&abs((z-n)*dx-(x-h)*dz)<5)
 }
 return true
}
// Intersect the complete segment with each lane triangle. A passage
// over asphalt must lie in one marked stripe, including its two ends.
let campusProbe=0
function campusClear(a,b){
 if(!straight(a,b))return false
 const mark=++campusProbe
 for(let i=Math.floor(min(a.x,b.x)/5);i<=Math.floor(max(a.x,b.x)/5);i++)
  for(let j=Math.floor(min(a.z,b.z)/5);j<=Math.floor(max(a.z,b.z)/5);j++){
   const faces=campusLanes.get(i*128+j)
   if(!faces)continue
   for(const f of faces){
    if(f.mark===mark)continue
    f.mark=mark
    let lo=0,hi=1
    for(const [x,z,d] of f.sides){
     const m=a.x*x+a.z*z+d,n=b.x*x+b.z*z+d
     if(m<0&&n<0){hi=-1;break}
     if(m<0)lo=max(lo,m/(m-n))
     if(n<0)hi=min(hi,m/(m-n))
    }
    if(lo>hi)continue
    const p=point(a,b,lo),q=point(a,b,hi)
    const inside=(p,h,n,dx,dz,w)=>abs((p.x-h)*dx+(p.z-n)*dz)<w*.45&&abs((p.z-n)*dx-(p.x-h)*dz)<5
    if(!plan.traffic.crossings.some(([x,z,u,v,w])=>inside(p,x,z,u,v,w)&&inside(q,x,z,u,v,w)))return false
   }
  }
 return true
}
// Clicking a lane selects the closest available kerb. A pedestrian
// steering manually into traffic must also have a way back to the pavement.
function campusLanding(p,departing=false){
 if(!p||!campusArea(p,p)||campusDry(p.x,p.z,false))return p
 const graph=campusGraph[p.z<0?0:1],backup=[]
 for(let pass=departing?0:1;pass<=1;pass++)for(let i=1;i<=(departing?23:18);i++){
  if(i===19){const found=backup.find(q=>campusApproach(q,graph).length);if(found)return found}
  const r=.35*i
  for(let j=0;j<32;j++){
   const q=along(p,j*PI/16,r)
   if(!campusDry(q.x,q.z,false)||coastZone(q,.085)||Bay.Traffic?.kerb?.(q)||!straight(p,q))continue
   if(departing&&Bay.Traffic?.exitClear?.(p,q,pass===0?1.30:0)===false)continue
   if(graph.some(t=>dist(q,t)<14&&campusClear(q,t)))return q
   if(backup.length<4&&backup.every(t=>dist(q,t)>2.3))backup.push(q)
  }
 }
 return backup.find(q=>campusApproach(q,graph).length)||null
}
const campusAccessCache=new Map()
function campusApproach(p,graph){
 const key=p.x+' '+p.z
 if(campusAccessCache.has(key))return campusAccessCache.get(key)
 const result=campusSearch(p,graph)
 if(campusAccessCache.size>64)campusAccessCache.clear()
 campusAccessCache.set(key,result)
 return result
}
// Only used when a tree, bench or a shop corner hides every direct
// approach to the main walkway. Reuse the same clearances at each step.
function campusSearch(p,graph){
 const origin={x:p.x,z:p.z,i:0,j:0},list=[origin],seen=new Set([0])
 for(let i=0;i<list.length&&i<6000;i++){
  const q=list[i]
  if(i){
   let best,d=8
   for(const k of graph){
    if(abs(q.x-k.x)>=d||abs(q.z-k.z)>=d)continue
    const span=dist(q,k)
    if(span>=d||!campusClear(q,k))continue
    best=k;d=span
   }
   if(best){
    const steps=[]
    for(let r=q;r.prev;r=r.prev)steps.push(r)
    const path=[]
    let a=p,length=0
    while(steps.length){
     let j=0
     while(j+1<steps.length&&!campusClear(a,steps[j]))j++
     const b=steps[j]
     path.push(pt(b.x,b.z));length+=dist(a,b);a=b
     steps.length=j
    }
    return [[best,length+d,path]]
   }
  }
  for(let u=-1;u<=1;u++)for(let v=-1;v<=1;v++){
   const r=q.i+u,s=q.j+v,k=1024*r+s
   if(seen.has(k))continue
   const b={x:p.x+.42*r,z:p.z+.42*s,i:r,j:s,prev:q}
   if(!valid(b.x,b.z)||!campusDry(b.x,b.z)){seen.add(k);continue}
   if(!campusClear(q,b))continue
   seen.add(k);list.push(b)
  }
 }
 return []
}

function campusSpine(s,t){
 if(dist(s,t)<4.1&&campusClear(s,t))return
 if(!campusDry(t.x,t.z))return false
 if(!campusDry(s.x,s.z,false)){
  const q=campusLanding(s,true)
  if(!q)return false
  const rest=campusSpine(q,t)
  return rest===false?false:[q,...rest||[]]
 }
 const graph=campusGraph[s.z<0?0:1]
 const access=p=>{
  const list=graph.map(q=>[q,dist(p,q)]).sort((a,b)=>a[1]-b[1])
  if(list[0][1]<.32)return [list[0]]
  const out=[]
  for(const [q,d] of list){
   if(d>14||out.length>=3)break
   if(!campusClear(p,q)||out.length&&d>out[0][1]+2)continue
   out.push([q,d])
  }
  return out.length?out:campusApproach(p,graph)
 }
 const start=access(s),end=access(t)
 if(!start.length||!end.length)return false
 const cost=new Float64Array(graph.length).fill(Infinity),prev=[],open=[]
 for(const [q,d] of start){cost[q.idx]=d;open.push(q)}
 for(let i=0;i<open.length;i++){
  const q=open[i]
  for(const [next,d] of q.edges){
   const c=cost[q.idx]+d
   if(c>=cost[next.idx]-.00001)continue
   cost[next.idx]=c;prev[next.idx]=q;open.push(next)
  }
 }
 let last,price=Infinity
 for(const [q,d] of end)if(cost[q.idx]+d<price){last=q;price=cost[q.idx]+d}
 const way=[],suffix=end.find(([q])=>q===last)?.[2]||[]
 let first
 while(last){first=last;way.unshift(pt(last.x,last.z));last=prev[last.idx]}
 if(way.length&&dist(way[0],s)<.32)way.shift()
 if(way.length&&dist(way.at(-1),t)<.32)way.pop()
 const prefix=start.find(([q])=>q===first)?.[2]||[]
 return prefix.concat(way,suffix.slice().reverse())
}

// Routes between the school gates, lake and bridge landings. Cross asphalt
// at an actual zebra instead of smoothing a long ride along a traffic lane.
const promenades=[
 [[43.67,42.23],[38.78,42.08],[34.29,40.54],[33.06,37.63],[33.23,28.38],[33.24,24.25],[35.36,21.84],[35.54,17.21],[35.34,9.93],[35.34,-1.94],[32.44,-2.13]],
 [[35.34,9.93],[18.54,9.91],[15.14,12.84],[14.78,19.38],[10.64,19.38],[5.37,18.447],[1.38,17.743]],
 [[5.37,18.447],[5.81,11.38],[7.48,6.84],[10.66,3.03],[15.12,0.93],[20.55,0.12],[29,-1.2],[32.44,-2.13],[42,-2.37],[52.1,-2.36],[60,-3.5],[67,-7.14]],
 [[32.44,-2.13],[28.06,-4.44],[24,-8.8],[23.34,-11.24],[22.98,-14.1]],
 [[20.55,0.12],[22.39,-3.84],[24,-8.8]],
 [[39.21,62],[44.4,59.52],[49.15,58.19],[54.48,56.08],[63.14,56.08],[68.49,56.08],[77,56.08],[91.12,56.08],[100.18,56.08],[104.27,56.08],[109.85,56.08],[125.21,55.93],[133.78,55.93],[141.79,56]],
 [[44.4,59.52],[44.18,56.72],[43.68,51.34],[43.67,42.23],[53.89,41.46],[63.14,42.89],[77,42.89],[91.12,42.89],[102.03,42.89],[109.85,42.89]],
 [[63.14,42.89],[63.14,56.08]],[[77,42.89],[77,56.08]],[[91.12,42.89],[91.12,56.08]],
 [[109.85,42.89],[109.85,56.08]],
 [[107,9.1],[107.48,13.63],[107.48,28.36],[102.40,28.42],[102.40,39.83],[102.03,42.89]],
 [[68.49,56.08],[68.49,65.32],[65.82,67.43],[65.47,69.21]],
 [[44.4,59.52],[42.63,63.03],[42.66,67.65],[48.37,68.18],[58,67.83],[60.66,68.16],[62.7,69.53],[65.47,69.21],[67.45,68.64]],
 [[49.15,58.19],[48,56.47],[46.4,57.18],[44.18,56.72]],[[104.27,56.08],[104.56,52.74],[103.76,51.96],[103.01,51.55]],
 [[44.4,59.52],[48,56.47]],
 [[65.82,67.43],[67.45,68.64]]
]
const grid=[],byPoint=new Map()
for(const path of promenades){
 let prev
 for(const [x,z] of path){
  const id=x+' '+z
  if(!byPoint.has(id)){const n={x,z,links:[],index:grid.length};grid.push(n);byPoint.set(id,n)}
  const n=byPoint.get(id)
  if(prev){const w=dist(prev,n);prev.links.push([n,w]);n.links.push([prev,w])}
  prev=n
 }
}
function region(p){
 if(p.z<1.16&&p.x<83)return 'bank'
 if(p.z<26&&p.x<35)return 'mountain'
 if(p.z<25&&p.x<=55.8)return 'west'
 if(p.x<54.4)return p.z<44?'school':'deli'
 if(p.z>65.8)return p.x<63?'deli':'seats'
 if(p.x<61)return 'alley'
 if(p.x<=92)return p.z<45?'high':'canal'
 if(p.x>130.75)return 'port'
 if(p.z<23.65)return 'north'
 return 'studio'
}
function spine(s,t){
 if(campusArea(s,t))return campusSpine(s,t)
 if(s.x>144.1||t.x>144.1||s.z>71||t.z>71)return
 const inside=p=>p.x>=36.88&&p.z>=6.75||p.x>=.01&&p.x<81&&p.z<27&&p.z>=-12
 if(!inside(s)||!inside(t))return
 const r=region(s),v=region(t)
 if((dist(s,t)<5.2||r===v&&r!=='alley'&&dist(s,t)<22)&&straight(s,t))return
 const connect=p=>{
  const a=grid.map(q=>[q,dist(p,q)])
  a.sort((a,b)=>a[1]-b[1])
  if(a[0][1]<.41)return [a[0]]
  const r=region(p),out=[]
  for(const [q,d] of a){
   if(d>11.5||d>a[0][1]+9||out.length>=4)break
   if(r!==region(q)&&d>4.39||!straight(p,q))continue
   out.push([q,d+.1*d*d])
  }
  return out.length?out:[a[0]]
 }
 // The narrow shore path beside the stone seat fits a walker or a board.
 // Arrive on a bicycle from the broad side of the crossing instead.
 const bikeAccess=dist(s,t)>17&&(dist(s,{x:67.45,z:68.64})<.65||dist(t,{x:67.45,z:68.64})<.65)
 const links=connect(t),cost=new Float32Array(grid.length).fill(Infinity),prev=[],queue=[]
 for(const [n,w] of connect(s)){cost[n.index]=w;queue.push(n)}
 while(queue.length){
  const n=queue.shift()
  for(const [m,w] of n.links){
   if(bikeAccess&&(n.x===65.47||m.x===65.47))continue
   const d=cost[n.index]+w
   if(d>=cost[m.index]-.0001)continue
   cost[m.index]=d;prev[m.index]=n;queue.push(m)
  }
 }
 let last,price=Infinity
 for(const [n,w] of links){
  const d=cost[n.index]+w
  if(d<price){price=d;last=n}
 }
 const way=[]
 while(last){way.unshift(pt(last.x,last.z));last=prev[last.index]}
 // Do not add a short backtrack at a doorway lying on the pavement.
 const trim=(a,b)=>dist(a,b)<.36
 if(way.length&&trim(s,way[0]))way.shift()
 if(way.length&&trim(t,way.at(-1)))way.pop()
 for(const side of [false,true]){
  if(way.length<2)break
  if(side)way.reverse()
  const p=side?t:s
  const [a,b]=way
  if(straight(p,b)&&dist(p,a)<5.35&&dist(p,b)+.18<dist(a,b))way.shift()
  if(side)way.reverse()
 }
 return way
}
function atCrossing(p){
 if(campusCrossing(p))return true
 if(p.x<36&&p.z<24&&(abs(p.x-35.34)<.11||abs(p.z-19.38)<.21||abs(p.z-18.447)<.07))return true
 return p.x>=39&&p.x<=140&&p.z>=9&&p.z<=70&&(
 abs(p.z-56.04)<.35||abs(p.z-42.55)<.72||abs(p.x-107.48)<.06||
 abs(p.x-68.49)<.06||abs(p.x-43.67)<.06)
}

// A click halfway along a pavement can snap to the junction behind the
// player. Erase only the reversing stub. Check both the walking polygon
// and actual asphalt triangles before changing sides at a junction.
function untangle(points){
 for(let j=1;j<points.length-1;j++){
  const a=points[j-1],b=points[j],c=points[j+1]
  const u=dist(a,b),v=dist(b,c),dot=(b.x-a.x)*(c.x-b.x)+(b.z-a.z)*(c.z-b.z)
  if(dot>=-.665*u*v||onBridge(a,.1)||onBridge(b,.4)||onBridge(c,.1))continue
  if(campusClear(a,c)){points.splice(j,1);j=Math.max(0,j-2);continue}
  // At a corner the diagonal may cross a wall. Join the longer arm
  // where it first becomes visible along the player's direction.
  const from=u<v?a:c,far=u<v?c:a
  const span=max(u,v),foot=-dot/span
  for(const offset of [2.45,1.29,.68,0,-.46,-.95]){
   const t=(foot+offset)/span
   if(t<=.06||t>=.982)continue
   const q=point(b,far,t)
   if(!campusClear(from,q)||!campusClear(q,far))continue
   const dx=q.x-from.x,dz=q.z-from.z
   if(dx*(far.x-q.x)+dz*(far.z-q.z)<-.48*dist(from,q)*dist(q,far))continue
   points[j]=q;break
  }
 }
 return points
}
// The walk graph contains the entire pavement, including the strips
// between adjacent doors. Search by the total walk to and from every
// possible crossing. Connecting only the nearest named junction sends
// people to the other side of the street to visit the next door.
const footpaths=new Map()
function streetPath(s,t,room,layer=true){
 if(campusClear(s,t)&&(layer!==4||N.exposure(s,t)<11))return [t]
 const key=[s.x,s.z,t.x,t.z,room,layer].join('/')
 if(footpaths.has(key))return footpaths.get(key)
 const route=N.route(s,t,room,layer)
 if(footpaths.size>280)footpaths.delete(footpaths.keys().next().value)
 footpaths.set(key,route)
 return route
}
// A short kerb-to-kerb crossing is allowed where there is no nearby
// zebra. There must be a single clear street with two actual pavements,
// no junction and no lengthwise running in the road. Cars still arbitrate
// the full swept path before either the player or a wheel can move.
function localCrossing(s,t,span){
 if(span<7.4||span>26||!campusDry(s.x,s.z,false)||!campusDry(t.x,t.z,false)||!straight(s,t))return false
 let a=-1,b=-1
 for(let d=.12;d<span;d+=.12){
  const x=mix(s.x,t.x,d/span),z=mix(s.z,t.z,d/span)
  if(campusDry(x,z,false))continue
  if(a<0)a=d
  if(b>=0&&d-b>.19)return false
  b=d
 }
 if(b-a<7.23||b-a>8.08||min(a,span-b)<.25)return false
 const mid=point(s,t,(a+b)*.5/span),angle=heading(s,t)
 for(const [x,z] of plan.traffic.crossings)if(hypot(x-mid.x,z-mid.z)<6.8)return false
 for(const sign of [-1,1]){
  const side=along(mid,angle,0,sign*2)
  if(campusDry(side.x,side.z,false))return false
  for(const u of [-1,1]){
   const q=along(side,angle,u*4.8)
   if(!campusDry(q.x,q.z,false))return false
  }
 }
 return Bay.Traffic?.exitClear?.(s,t)!==false
}
// Enumerate simple links only. The straight spans between portals are
// a lower bound, so a longer alternative need not run a grid search.
function connections(start,end){
 const from=N.city(start),to=N.city(end),routes=[]
 function visit(q,ids,length){
  const here=ids.at(-1)
  if(here===to){
   routes.push({ids,min:length+dist(q,end)})
   return
  }
  for(const bridge of plan.ports){
   if(bridge.fromCity!==here&&bridge.toCity!==here)continue
   const forward=bridge.fromCity===here,next=forward?bridge.toCity:bridge.fromCity
   if(ids.includes(next))continue
   const a=pt(...(forward?bridge.a:bridge.b)),b=pt(...(forward?bridge.b:bridge.a))
   const first=ids.length===1&&onBridge(start)?.bridge===bridge
   const last=next===to&&onBridge(end)?.bridge===bridge
   const before=first?q:a,after=last?end:b
   visit(after,[...ids,next],length+dist(q,before)+dist(before,after))
  }
 }
 visit(start,[from],0)
 return routes.sort((a,b)=>a.min-b.min)
}
function raw(start,end,mode,wide,street=false,via){
 const output=[pt(start.x,start.z)],append=t=>{if(dist(output.at(-1),t)>.004)output.push(pt(t.x,t.z))}
 const from=N.city(start),to=N.city(end)
 const a=onBridge(start,.002),b=onBridge(end,.002)
 const shortSpan=a&&b&&a.bridge===b.bridge
 const links=via||[from]
 if(!via&&from!==to){
  if(from===0&&to>=2||to===0&&from>=2)links.push(1)
  links.push(to)
 }
 const segment=t=>{
  const prev=output.at(-1)
  if(dist(prev,t)<.004)return true
  if(campusArea(prev,t)&&straight(prev,t)){append(t);return true}
  if((min(prev.x,t.x)>=36.88&&max(prev.x,t.x)<=144.1&&min(prev.z,t.z)>=6.75&&max(prev.z,t.z)<=71||min(prev.x,t.x)>=0&&max(prev.x,t.x)<68&&max(prev.z,t.z)<=43)&&straight(prev,t)){append(t);return true}
  const steps=leg(prev,t,wide)
  if(!steps)return false
  for(const s of steps)append(s)
  return true
 }
 const join=t=>{
  const origin=output.at(-1)
  if(street&&dist(origin,t)>.01){
   const path=streetPath(origin,t,wide,street)
   if(path){for(const s of path)append(s);return true}
  }
  const way=spine(origin,t)
  if(way===false)return false
  if(way)for(const g of way)if(!segment(g))return false
  return segment(t)
 }
 const onLine=(br,t)=>point(pt(...br.a),pt(...br.b),t)
 if(mode==='bike'&&shortSpan){
  append(onLine(a.bridge,a.t));append(onLine(b.bridge,b.t))
 }else{
  const spans=links.slice(1).map((c,k)=>plan.ports.find(v=>v.fromCity===links[k]&&v.toCity===c||v.toCity===links[k]&&v.fromCity===c))
  if(a&&a.bridge!==spans[0]&&mode==='bike'){
   append(onLine(a.bridge,a.t));append(onLine(a.bridge,from===a.bridge.fromCity?0:1))
  }
  for(const [k,v] of spans.entries()){
   if(!v)return null
   const f=links[k]===v.fromCity,sign=f?1:-1
   const pos=d=>onLine(v,(f?0:1)+sign*d/v.length)
   const startOn=a?.bridge===v&&k===0,endOn=b?.bridge===v&&k===spans.length-1
   if(startOn)append(onLine(v,a.t))
   else{
    const apron=pos(v.id==='hb'?-2.27:v.id==='bx'&&!f?-2:-2.19)
    if(dist(output.at(-1),pos(0))>3.2&&straight(apron,pos(0))&&!join(apron))return null
    if(!join(pos(0)))return null
   }
   if(endOn)append(onLine(v,b.t))
   else{
    append(pos(v.length))
    const apron=pos(v.length+(v.id==='hb'?2.24:2.21))
    if((k<spans.length-1||dist(end,pos(v.length))>3.2)&&straight(pos(v.length),apron))append(apron)
   }
  }
  if(b&&b.bridge!==spans.at(-1)&&mode==='bike'){
   if(!join(onLine(b.bridge,to===b.bridge.fromCity?0:1)))return null
   append(onLine(b.bridge,b.t))
  }
 }
 if(!join(end))return null
 if(dist(output.at(-1),end)>.00000001){
   if(!straight(output.at(-1),end))return null
   if(output.length>1&&dist(output.at(-1),end)<.03&&straight(output.at(-2),end))output.pop()
   output.push(pt(end.x,end.z))
 }
 // Trim grid stubs at doors. The turn is made on the wide part of the
 // landing rather than at a rounded A* cell immediately next to a wall.
 for(let i=output.length-2;i>0;i--){
  const l=output[i-1],c=output[i],r=output[i+1],short=min(dist(l,c),dist(r,c))
  if(onBridge(c,.01)||atCrossing(c))continue
  if((short<.67||short<1.32&&max(dist(l,c),dist(r,c))<3.3)&&(campusArea(l,r)?campusClear:straight)(l,r))output.splice(i,1)
 }
 return untangle(output)
}
function curve(source,mode,reach=mode==='bike'?1.03:.62){
 const track=[],step=.19
 let length=0
 function put(q){
  const prev=track.at(-1),gap=prev?dist(prev,q):0
  if(prev&&gap<.00001)return
  length+=gap;track.push({x:q.x,z:q.z,d:length})
 }
 function line(q){
  const start=track.at(-1)
  if(!start)return put(q)
  const n=ceil(dist(start,q)/step)
  for(let i=1;i<=n;i++)put(point(start,q,i/n))
 }
 for(let i=0;i<source.length;i++){
  const b=source[i],a=source[i-1],c=source[i+1]
  if(!a||!c||onBridge(b,.01)){line(b);continue}
  const left=dist(a,b),right=dist(b,c)
  const turn=abs(wrap(heading(b,c)-heading(a,b)))
  const keepOut=atCrossing(b)
  const exit=i===1&&!campusDry(a.x,a.z,false)
  const cut=min(left*.49,right*.49,exit?.18:keepOut?1.78:mode==='bike'?4.86:2.63)
  let rounded=false
  if(turn>.024)for(let k of [1,.73,.45,.24]){
   const start=point(b,a,cut*k/left),end=point(b,c,cut*k/right)
   const count=max(4,ceil(cut*k*2/step)),arc=[]
   for(let j=0;j<=count;j++){
    const u=j/count,q=point(point(start,b,u),point(b,end,u),u)
    if(!valid(q.x,q.z)||j&&!(campusArea(q,q)?campusClear:straight)(arc[j-1],q))break
    arc.push(q)
   }
   if(arc.length!==count+1)continue
   line(start);for(const q of arc)put(q)
   rounded=true;break
  }
  if(!rounded)line(b)
 }
 const last=track.length-1
 let lo=0,hi=0
 for(let i=0;i<=last;i++){
  const q=track[i],span=onBridge(q)
  while(lo<i&&q.d-track[lo].d>reach)lo++
  while(hi<last&&track[hi].d-q.d<reach)hi++
  q.a=heading(track[lo],track[hi])
  if(span&&abs(span.c)<.015&&mode==='bike'){
   const v=span.bridge,h=heading(pt(...v.a),pt(...v.b))
   q.a=cos(q.a-h)>0?h:wrap(h+PI)
  }
 }
 return track
}
// A radius of .842 has already been inset in the survey mask. Check
// the two small wheel disc extensions and the dismount side separately.
function corridor(q,mode,mount=false,side=q.side||1){
 const a=q.a
 if(mode==='walk')return true
 if(mode==='board'){
  // Automatic lines already know both ends of the manoeuvre. Keep the
  // board on the pavement, clear of the dog, the shop fronts and rails.
  // Axles on the live rig are at ±.222 m, shown at 2x here.
  if(onBridge(q)||coastZone(q,.16)||hypot(q.x-plan.animal.H01[0],q.z-plan.animal.H01[1])<1.84||!straight(along(q,a,-.444),along(q,a,.444)))return false
  return !mount||straight(along(q,a,-.41,-.5),along(q,a,.44,-.5))
 }
 const u=sin(a),v=cos(a)
 const front=pt(q.x+u*1.18,q.z+v*1.18),rear=pt(q.x-u*.873,q.z-v*.873)
 if(!straight(front,rear))return false
 if(mount){
  const l=along(q,a,-1.294,-.937*side),r=along(q,a,1.171,-.945*side)
  if(!straight(l,r)||!straight(r,front)||!straight(l,rear))return false
 }
 return true
}
// Fast path on one pavement or an already aligned crossing. Further
// shortcuts away from the stripes are checked in planTrip.
function direct(a,b){
 if(campusClear(a,b))return true
 // Permit a short, one-way escape from the asphalt the visitor is
 // already standing on. Check the rest of this marked option separately.
 const d=dist(a,b)
 if(d>19||campusDry(a.x,a.z,false)||!straight(a,b))return false
 if(!campusArea(a,b))return true
 if(!campusDry(b.x,b.z,false)||Bay.Traffic?.exitClear?.(a,b)===false)return false
 for(let s=.21;s<d;s+=.21){
  if(s>8.06)return false
  const q=point(a,b,s/d)
  if(campusDry(q.x,q.z,false))return campusClear(q,b)
 }
 return d<=8.06
}
function simplify(nodes,mode,free=false){
 const last=nodes.length-1
 if(last<=1)return nodes
 const result=[nodes[0]]
 let i=0
 while(i<last){
  const a=nodes[i]
  let end=i+1
  // Never cut a bridge mouth, even where a diagonal also fits on its deck.
  if(!onBridge(a,.04)){
   while(end<last&&!onBridge(nodes[end],.04))end++
   if(onBridge(nodes[end],.04)&&end>i+1)end--
  }
  for(;end>i+1;end--){
   const b=nodes[end]
   if(free?!straight(a,b):!campusClear(a,b)||!N.streetRoom(a,b,0))continue
   if(free===4&&N.exposure(a,b)>10.8)continue
   const d=dist(a,b),u=heading(a,b),pad=mode==='walk'?0:mode==='bike'?.57:.31
   let safe=true
   if(pad)for(let s=.75;s<d-.75;s+=.39){
    if(coastZone(along(a,u,s),pad)){safe=false;break}
   }
   if(safe)break
  }
  result.push(nodes[end]);i=end
 }
 return result
}
// A rider may mount from either kerb. Test the full width of the stationary
// bike and the bag on that side. The wheel track itself is unchanged.
function park(track,mode,reverse){
 const last=track.length-1,from=reverse?last:0,dir=reverse?-1:1
 const range=mode==='bike'?1.8:.85
 for(let i=from;i>=0&&i<=last;i+=dir){
  const q=track[i],d=abs(q.d-track[from].d)
  if(d>range)break
  if(!straight(q,track[from]))continue
  if(corridor(q,mode,true))return {i,side:1}
  if(mode==='bike'&&corridor(q,mode,true,-1))return {i,side:-1}
 }
 // At a narrow verge, set out with the bars turned and straighten them
 // during the first wheelbase. Check the whole sweep before accepting it.
 if(mode==='bike'&&!onBridge(track[from],1.9)){
  for(const delta of [.13,-.13,.25,-.25,.38,-.38,.46,-.46]){
   for(let i=from;i>=0&&i<=last;i+=dir){
    const start=track[i]
    if(abs(start.d-track[from].d)>range)break
    if(!straight(start,track[from]))continue
    const temp={...start,a:start.a+delta}
    const side=corridor(temp,mode,true,1)?1:corridor(temp,mode,true,-1)?-1:0
    if(!side)continue
    const edits=[]
    let clear=true
    for(let k=i;k>=0&&k<=last;k+=dir){
     const q=track[k],d=abs(q.d-start.d)
     if(d>=1.72)break
     const a=q.a+delta*(1-Bay.smooth(0,1.72,d))
     if(!corridor({...q,a},mode)){clear=false;break}
     edits.push([q,a])
    }
    if(clear){for(const [q,a] of edits)q.a=a;return {i,side}}
   }
  }
 }
 return null
}
function survey(track,mode,rolling=false){
 const last=track.length-1
 let i=0,j=last,unsafe=0
 if(mode!=='walk'){
  const a=rolling?{i:0,side:1}:park(track,mode,false),b=park(track,mode,true)
  if(!a||!b||b.i<=a.i)unsafe++
  else {
   i=a.i;j=b.i
   for(let k=0;k<=i;k++)track[k].side=a.side
   for(let k=j;k<=last;k++)track[k].side=b.side
   for(let k=i+1;k<j;k++)if(!corridor(track[k],mode,false)){unsafe++;break}
   // Reject sideways slips and turns tighter than one truck pivot before
   // choosing the route. Check both ends of every ridden chord, including
   // tiny grid stubs that a low frame rate would otherwise jump across.
   if(mode==='board')for(let k=i+1;k<=j;k++){
    const u=track[k-1],v=track[k],h=heading(u,v)
    if(abs(wrap(v.a-u.a))*.444>v.d-u.d||max(abs(wrap(u.a-h)),abs(wrap(v.a-h)))>PI/4){
     // A final grid stub can double back into a doorway. Stop on the
     // last straight sample and step off within the normal kerb limit.
     if(rolling&&k>1&&track[last].d-u.d<=.85&&straight(u,track[last])&&corridor(u,mode,true)){
      j=k-1;u.side=1
     }else unsafe++
     break
    }
   }
  }
 }
 return {i,j,unsafe,inset:track[i].d,outset:track[last].d-track[j].d}
}
// A shortest path can graze the outer stripe right where a turning bus
// swings past the kerb. When both pavements have room, straighten that
// crossing through its centre. No change of crossing or forced backtrack.
function centreStripes(nodes){
 if(nodes.length<3)return nodes
 const out=nodes.slice()
 for(const [x,z,dx,dz,w] of plan.traffic.crossings){
  const axis=p=>(p.x-x)*dz-(p.z-z)*dx,side=p=>(p.x-x)*dx+(p.z-z)*dz
  for(let k=1;k<out.length;k++){
   const a=out[k-1],b=out[k],u=axis(a),v=axis(b)
   if(u*v>0||abs(u-v)<.001||abs(mix(side(a),side(b),u/(u-v)))>w*.46)continue
   const sign=u<v?1:-1,edge=4.34
   let i=k-1,j=k
   while(i>0&&axis(out[i])*sign> -3.83)i--
   while(j<out.length-1&&axis(out[j])*sign<3.83)j++
   if(axis(out[i])*sign> -3.81||axis(out[j])*sign<3.81)break
   const near=pt(x-sign*edge*dz,z+sign*edge*dx),far=pt(x+sign*edge*dz,z-sign*edge*dx)
   if(!campusClear(near,far))break
   const start=i>0&&dist(out[i],near)<2.44&&campusClear(out[i-1],near)?i-1:i
   const end=j<out.length-1&&dist(out[j],far)<2.44&&campusClear(far,out[j+1])?j+1:j
   const left=out[start],right=out[end]
   if(!campusClear(left,near)||!campusClear(far,right))break
   if((axis(left)*sign> -edge+.14||axis(right)*sign<edge-.14))break
   let old=0
   for(let n=start;n<end;n++)old+=dist(out[n],out[n+1])
   if(dist(left,near)+edge*2+dist(right,far)>old+1.94)break
   const insert=[]
   if(dist(left,near)>.065)insert.push(near)
   if(dist(far,right)>.065)insert.push(far)
   out.splice(start+1,end-start-1,...insert)
   break
  }
 }
 return out
}
// If the visitor and the destination can see the two ends of a
// crossing, compare that actual walk with the grid result. A lamp or
// parked bike next to a centre point need not close the whole crossing.
function nearbyStripes(s,t,limit){
 const edges=[]
 for(const [x,z,u,v,width] of plan.traffic.crossings){
  const h=(s.x-x)*v-(s.z-z)*u,k=(t.x-x)*v-(t.z-z)*u
  if(h*k>=0||min(abs(h),abs(k))<3.72)continue
  if(hypot(s.x-x,s.z-z)+hypot(t.x-x,t.z-z)>limit+2)continue
  for(const shift of [0,width*.29,-width*.29]){
   const side=Math.sign(h)*4.34,g=x+u*shift,j=z+v*shift
   const a=pt(g+v*side,j-u*side),b=pt(g-v*side,j+u*side)
   const length=dist(s,a)+dist(b,t)+8.68
   if(length>=limit||!campusClear(s,a)||!campusClear(a,b)||!campusClear(b,t))continue
   edges.push({length,nodes:[s,a,b,t]})
   break
  }
 }
 return edges.sort((a,b)=>a.length-b.length)
}
// A painted crossing is a tie breaker, never a required waypoint.
// Use one only if its entrance is beside the natural line of travel
// and it adds at most about one step to the entire trip.
function closeStripe(a,b,length){
 const maxExtra=min(1.12,.087*length)
 for(const {nodes} of nearbyStripes(a,b,length+maxExtra)){
  const dx=b.x-a.x,dz=b.z-a.z
  const off=q=>abs((q.x-a.x)*dz-(q.z-a.z)*dx)/length
  if(max(off(nodes[1]),off(nodes[2]))<2.1)return nodes
 }
}
function planTrip(start,end,mode){
 let best=null,score=Infinity
 function consider(nodes,reach){
  if(!nodes||nodes.length<2)return false
  const track=curve(nodes,mode,reach),length=track.at(-1).d
  const fit=survey(track,mode)
  // On a tight S bend, try aiming down the next two samples before rerouting.
  if(fit.unsafe&&mode==='board'&&!reach)return consider(nodes,.4)
  const price=fit.unsafe*10000+length+.38*(fit.inset+fit.outset)
  if(price<score){best={mode,nodes,track,length,...fit};score=price}
  return !fit.unsafe
 }
 const same=N.city(start)===N.city(end),span=dist(start,end)
 // These alternatives are for someone already on asphalt. The dry
 // approach and ordinary zebra routes keep their usual constraints.
 const onRoad=same&&!campusDry(start.x,start.z,false),campus=onRoad&&campusArea(start,end)
 const kerb=(from,q,room=0)=>campusDry(q.x,q.z,false)&&!coastZone(q,.085)&&
  !Bay.Traffic?.kerb?.(q)&&straight(from,q)&&Bay.Traffic?.exitClear?.(from,q,room)!==false
 const first=pt(start.x,start.z),last=pt(end.x,end.z)
 // Leave a stopped car's path before following a cached crossing.
 if(onRoad&&Bay.Traffic?.exitClear?.(start,end)===false){
  if(mode==='walk'){
   Bay.Traffic.aroundCar?.(start,(corners,clear)=>{
    const nodes=[first,...corners,last]
    for(let i=1;i<nodes.length;i++)if(!straight(nodes[i-1],nodes[i]))return
    const track=curve(nodes,mode)
    if(clear(track))consider(nodes)
   })
   if(best)return best
  }
  if(campus){
   const q=campusLanding(start,true),way=q&&streetPath(q,end,0,3)
   if(way&&consider([first,q,...way])&&best.length<=span*1.32+2)return best
  }else{
   for(let j=1;j<=18;j++)for(let k=0;k<32;k++){
    const q=along(start,k*PI/16,j*.35)
    if(kerb(start,q,1.53)&&straight(q,end)&&consider([first,q,last]))return best
   }
  }
 }
 const visible=same&&!onBridge(start)&&!onBridge(end)&&direct(start,end)
 if(visible){
  consider([pt(start.x,start.z),pt(end.x,end.z)])
  // A nearby alternative can fit the board on the other shoulder of
  // the very same path. It must not send it around the block.
  if(!best.unsafe||mode==='walk')return best
  const path=streetPath(start,end,mode==='bike'?.36:.22)
  if(path&&path.length>1&&path.reduce((d,q,i)=>d+dist(i?path[i-1]:start,q),0)<=span*1.06+.32)consider([pt(start.x,start.z),...path])
  return best
 }
 // Compare continuous shortcuts first. The collision mask is absolute,
 // the zebra preference is small. Reserve vehicles on unmarked crossings
 // in the very same way as on marked ones. Routes across islands still
 // pass through the actual bridge portals, never across water.
 const openStart=!onRoad||Bay.Traffic?.exitClear?.(start,end)!==false
 if(openStart){
  if(same&&straight(first,last)&&(!onBridge(start)&&!onBridge(end)||mode==='walk')){
   const stripe=span>7.2&&span<46&&closeStripe(first,last,span)
   if(stripe&&consider(stripe))return best
   if(consider([first,last]))return best
  }else{
   const choices=same?[{ids:null,min:span}]:connections(start,end)
   for(const option of choices){
    if(best&&!best.unsafe&&option.min>best.length+.25)break
    const tryLine=(wide,reverse)=>{
     const path=reverse?raw(end,start,mode,wide,3,option.ids?.slice().reverse()):raw(start,end,mode,wide,3,option.ids)
     if(!path||path.length<2)return false
     const nodes=simplify(path,mode,true)
     if(reverse){nodes.reverse();if(path!==nodes)path.reverse()}
     return consider(nodes)||nodes.length!==path.length&&consider(path)
    }
    if(mode==='walk')tryLine(0,false)
    else if(mode==='bike'){
     // Grid corners differ by at most a cell depending on which end
     // seeded the search. A second approach can provide room to park.
     if(!tryLine(.36,false)&&!tryLine(.74,false)&&!tryLine(.36,true))tryLine(0,true)
    }else if(!tryLine(.22,false))tryLine(.47,false)
   }
   if(best&&!best.unsafe)return best
  }
 }
 // We have a clear local line but the wheels or the mount do not
 // fit. Let book() try a walk before committing to a distant zebra
 // or traversing the old landmark graph in search of a parking space.
 if(same&&openStart&&best&&best.unsafe&&!onBridge(start)&&!onBridge(end)){
  if(straight(first,last)){
   const local=streetPath(start,end,mode==='bike'?.36:.22,3)
   if(local?.length>1&&local.reduce((d,q,i)=>d+dist(i?local[i-1]:start,q),0)<span+1.12)consider([first,...local])
  }
  if(best.unsafe&&mode==='bike'&&span>25){
   const path=streetPath(start,end,0,3)
   if(path?.length>1)consider([first,...path])
  }
  return best
 }
 const offBridge=(!same||N.city(start)!==0)&&!onBridge(start)&&!onBridge(end)
 if(offBridge){
  const nodes=raw(start,end,mode,mode==='walk'?0:mode==='bike'?.36:.22,true)
  let safe=false
  if(nodes&&nodes.length>1){
   const slim=centreStripes(simplify(nodes,mode))
   safe=consider(slim)||slim.length!==nodes.length&&consider(centreStripes(nodes))
  }
  if(same&&!onRoad&&campusDry(end.x,end.z,false)){
   const limit=best&&!best.unsafe?best.length:Infinity
   if(span<44&&span+1.08<limit){
    for(const alt of nearbyStripes(first,last,min(limit-.22,span*1.75+4))){
     if(consider(alt.nodes)){safe=true;break}
    }
   }
   // A pair of pavement pieces can meet around a post at the very
   // edge of the carriageway. No shortcut across a live traffic lane.
   if(mode==='walk'&&(!best||best.length>span*1.48+2.4)){
    const detour=streetPath(start,end,0,2)
    if(detour&&consider(simplify([first,...detour],mode)))safe=true
   }
  }
  if(best){

   if(same&&best.length>span*1.34+4&&localCrossing(start,end,span)){
    if(consider([pt(start.x,start.z),pt(end.x,end.z)]))return best
   }
   // A nearby kerb can lead into a disconnected block. Compare
   // short exits facing the tap before accepting a long trip around it.
   if(safe&&campus&&best.length>span*1.8+5){
    for(let k=-8;k<=8;k++){
     const a=heading(start,end)+k*PI/32
     for(let j=1;j<=23;j++){
      const q=along(start,a,j*.35)
      if(!kerb(start,q)||!campusClear(q,end))continue
      consider([first,q,last]);break
     }
    }
   }
   // A short exit on the far side of a bend can connect to the tap
   // through a zebra even when it has no clear sightline to the tap.
   if(safe&&campus&&span<26&&best.length>span*2.10+5){
    const aim=heading(start,end)
    for(let k=-8;k<=8;k++){
     const a=aim+k*PI/32
     let edge
     for(let j=1;j<=31;j++){
      const q=along(start,a,j*.35)
      if(!campusDry(q.x,q.z,false)){if(edge)break;continue}
      edge??=q
      if(!kerb(start,q))continue
      if(edge!==q&&!campusClear(edge,q))break
      const way=streetPath(q,end,0)
      if(way)consider([first,q,...way])
      break
     }
    }
   }
   if(safe)return best
   if(mode!=='walk'&&same){
    const lean=streetPath(start,end,0)
    if(lean&&consider([pt(start.x,start.z),...lean]))return best
   }
  }
 }
 for(const width of (mode==='walk'?[0]:mode==='bike'?[.84,.67,1.02,.46]:[.54,.28,.83,.16])){
  const nodes=raw(start,end,mode,width)
  if(!nodes||nodes.length<2)continue
  const shorter=simplify(nodes,mode)
  if(consider(shorter)||shorter.length!==nodes.length&&consider(nodes))break
 }
 // A verge beside the player may be disconnected from the requested
 // pavement by a crossing. Only if the ordinary plan has failed, look
 // for a safe one-way exit with a dry or zebra continuation to the tap.
 if(!best&&campus){
  let attempts=0
  outer:for(let j=1;j<=23;j++)for(let k=0;k<64;k++){
   const q=along(start,k*PI/32,j*.35)
   if(!kerb(start,q))continue
   const rest=streetPath(q,end,0,3)
   if(rest&&consider([first,q,...rest])||++attempts>=12)break outer
  }
 }
 // When trapped beside a vehicle, walk around the rear to reach
 // the only connected verge. Never thread a route in front of it.
 if(!best&&campus&&mode==='walk'){
  for(const c of Bay.Traffic?.cars||[]){
   if(dist(start,c)>3.5)continue
   const side=(start.x-c.x)*c.v-(start.z-c.z)*c.u
   if(abs(side)<2.03)continue
   const rear=along(c,c.a,-c.L-1.29,side+Math.sign(side)*.20)
   if(!straight(start,rear)||!Bay.Traffic.exitClear(start,rear))continue
   for(let j=1;j<=19;j++){
    const q=along(rear,c.a,0,-Math.sign(side)*j*.35)
    if(!kerb(rear,q)||!campusClear(q,end))continue
    if(consider([first,rear,q,last]))return best
   }
  }
 }
 return best
}
// A crossing is short. If a shortcut would ride along a live lane
// instead, try the adjoining pavement. Keep it only while the total
// length is still competitive, never to satisfy a remote crosswalk.
function parallelLane(nodes){
 let total=0,longest=0,slice=0
 for(let i=1;i<nodes.length;i++){
  const d=N.exposure(nodes[i-1],nodes[i])
  if(d<.12)slice=0
  else{slice+=d;longest=max(longest,slice)}
  total+=d
 }
 return {total,longest}
}
// Probe just the verges beside a long straight. Between successive
// samples, keep the original line or the first clear strip on either
// side. A pole can interrupt a verge for a few metres without sending
// the rider to the opposite pavement for the whole block.
function vergePath(nodes){
 const out=[nodes[0]]
 const cost=(a,b)=>dist(a,b)+.17*N.exposure(a,b)
 for(let i=1;i<nodes.length;i++){
  const a=nodes[i-1],b=nodes[i],d=dist(a,b)
  if(d<12||N.exposure(a,b)<8||onBridge(a)&&onBridge(b)){out.push(b);continue}
  const count=ceil(d/3.8),h=heading(a,b)
  let row=[{q:a,value:0}]
  for(let j=1;j<=count;j++){
   const p=j===count?b:point(a,b,j/count),pts=[p],next=[]
   if(j<count)for(const side of [-1,1]){
    for(let k=1;k<=10;k++){
     const q=along(p,h,0,side*k*.5)
     if(!valid(q.x,q.z))break
     if(!N.verge(q)||coastZone(q,.21))continue
     pts.push(q);break
    }
   }
   for(const q of pts){
    let value=Infinity,prev
    for(const r of row){
     const v=r.value+cost(r.q,q)
     if(v<value&&straight(r.q,q)){prev=r;value=v}
    }
    if(prev)next.push({q,prev,value})
   }
   row=next
  }
  const detour=[]
  for(let r=row[0];r?.prev;r=r.prev)detour.push(r.q)
  if(!detour.length){out.push(b);continue}
  detour.push(a);detour.reverse()
  // Merge adjacent clear spans, retaining a bend only if taking it
  // actually saves riding in the lane.
  for(let k=detour.length-2;k>0;k--){
   const l=detour[k-1],q=detour[k],r=detour[k+1]
   if(cost(l,r)<=cost(l,q)+cost(q,r)+.062&&straight(l,r))detour.splice(k,1)
  }
  out.push(...detour.slice(1))
 }
 return out
}
function journey(start,end,mode){
 const best=planTrip(start,end,mode)
 if(!best||best.unsafe||best.length<17||!campusDry(start.x,start.z,false)||!campusDry(end.x,end.z,false))return best
 const main=parallelLane(best.nodes)
 if(main.longest<16)return best
 let candidate=best,price=best.length+.105*main.total
 function compare(nodes){
  const t=parallelLane(nodes)
  if(t.total>main.total-4)return
  const track=curve(nodes,mode),length=track.at(-1).d
  if(length>best.length+min(3.25,.045*best.length)||length+.105*t.total>=price)return
  const fit=survey(track,mode)
  if(fit.unsafe)return
  price=length+.105*t.total
  candidate={mode,nodes,track,length,...fit}
 }
 compare(vergePath(best.nodes))
 if(candidate!==best&&parallelLane(candidate.nodes).longest<16)return candidate
 const via=[N.city(start)]
 for(const q of best.nodes){
  const c=N.city(q)
  if(via.at(-1)!==c)via.push(c)
 }
 const source=raw(start,end,mode,mode==='walk'?0:mode==='bike'?.36:.22,4,via)
 if(source)compare(simplify(source,mode,4))
 // On a narrow landing a half-cell shift at the other end can
 // make the near shoulder visible in the reverse search only.
 if(parallelLane(candidate.nodes).longest>24){
  const opposite=raw(end,start,mode,mode==='walk'?0:mode==='bike'?.36:.22,4,via.slice().reverse())
  if(opposite)compare(simplify(opposite,mode,4).reverse())
 }
 return candidate
}
// Where the final grid cell hugs a wall, try the free side of the
// entrance. The deck must fit there and the last footstep must be clear.
function boardLanding(path){
 const nodes=path.nodes,n=nodes.length
 if(n<2)return null
 const end=nodes[n-1],last=nodes[n-2],h=heading(last,end)
 const corner=n>2&&dist(last,end)<2.8
 for(const side of [-.56,.56,-.76,.76]){
  const dock=along(end,h,-.19,side)
  if(!straight(dock,end)||coastZone(dock,.16))continue
  const next=nodes.slice(0,corner?n-2:n-1)
  if(corner){
   const bend=along(last,h,0,side)
   if(!straight(next.at(-1),bend))continue
   next.push(bend)
  }
  if(!straight(next.at(-1),dock))continue
  next.push(dock)
  for(const reach of [.62,.83]){
   const track=curve(next,'board',reach),fit=survey(track,'board',true)
   if(!fit.unsafe&&fit.j===track.length-1)return {track,...fit,foot:dist(dock,end)}
  }
 }
 return null
}
// A nearby car and the front wheel can obstruct one another when
// changing destination just after mounting. Move a short stretch of
// the proposed line onto the clear verge, retaining both end tangents.
function passVehicle(tr,pinch){
 const {first,last,side,gap}=pinch,line=tr.track,track=[]
 const limit=last+5
 let length=0
 for(const q of line){
  const d=q.d,t=Bay.smooth(0,max(3,first-.4),d)*(1-Bay.smooth(last+.4,limit,d))
  if(t&&onBridge(q,1.5))return null
  const v=t?along(q,q.a,0,side*.92*t):pt(q.x,q.z),prev=track.at(-1)
  if(prev){
   if(!straight(prev,v))return null
   const step=dist(prev,v)
   if(step<1e-6)return null
   length+=step
  }
  v.d=length;v.a=q.a;track.push(v)
 }
 for(let i=1;i<tr.j&&line[i-1].d<limit;i++){
  const q=track[i],prev=track[i-1]
  if(line[i].d<limit)q.a=heading(prev,track[i+1])
  const turn=wrap(q.a-prev.a)
  if(onBridge(q,1.5)||abs(turn)>.25)return null
  for(let j=1;j<=4;j++){
   const p=point(prev,q,j/4);p.a=prev.a+turn*j/4
   if(gap(p)<.14||!corridor(p,'bike'))return null
  }
 }
 const fit=survey(track,'bike',true)
 if(fit.unsafe||fit.j!==tr.j||length>tr.length+min(1.12,.087*dist(track[0],track.at(-1))))return null
 return {...tr,track,length,...fit}
}
// A moving rider already occupies a valid wheelbase. Merge the current
// tangent into the new surveyed line, without looking for a mounting bay
// at the point where the visitor happened to tap.
function rejoin(start,end,mode){
 const bike=mode==='bike',sourceSpan=onBridge(start)
 if(!bike&&N.city(start)!==N.city(end))return null
 const from={x:start.x,z:start.z,a:start.angle,d:0}
 if(!corridor(from,mode))return null
 const lead=[from],turn=cos(heading(from,end)-from.a)
 function add(list,q){
  const a=list.at(-1),d=dist(a,q)
  if(d<1e-6)return true
  if(!straight(a,q)||!corridor(q,mode))return false
  q.d=a.d+d;list.push(q)
  return true
 }
 function coast(d){
  const n=ceil(d/.16)
  for(let k=1;k<=n;k++){
   const q=along(from,from.a,d*k/n);q.a=from.a
   if(onBridge(q,.6)||!add(lead,q))break
  }
  return lead.at(-1).d
 }
 // Brake on the current tangent before a hard turn. If there is no
 // room on this shoulder, try the same turn from the present contact.
 if(!sourceSpan&&start.speed>4&&turn<(bike?.5:.3)){
  const extra=bike&&turn<-.85?1.82:0
  const d=min(dist(from,end)*.32,bike?3.2+extra:1.75,start.speed*start.speed/(bike?80:44)+extra)
  if(coast(d)>.49){
   const tr=connect()
   if(tr)return tr
  }
  lead.length=1
 }
 const path=journey(from,end,mode),joined=connect(path)
 if(joined&&bike&&!sourceSpan&&start.speed<1.5&&joined.length>7){
  const pinch=Bay.Traffic?.pinch?.(joined)
  if(pinch)return passVehicle(joined,pinch)||joined
 }
 if(!joined&&!sourceSpan&&path){
  const gap=dist(from,end)
  // A tap back to the start can fall within one normal step off the
  // deck. Brake on the current tangent and step back just once.
  if(!bike&&start.speed<=4&&gap<.81&&turn<0){
   const brake=max(.04,start.speed*start.speed/44)
   if(coast(brake)>=brake-1e-6){
    const q=lead.at(-1),foot=dist(q,end),j=lead.length-1
    if(foot<=.85&&straight(q,end)&&corridor(q,mode,true)){
     q.side=1
     const n=ceil(foot/.16)
     for(let k=1;k<=n;k++){
      const v=point(q,end,k/n);v.d=q.d+foot*k/n;v.a=q.a;v.side=1;lead.push(v)
     }
     return {mode,track:lead,nodes:[pt(from.x,from.z),pt(end.x,end.z)],length:lead.at(-1).d,
      runIn:0,i:0,j,unsafe:0,inset:0,outset:foot}
    }
   }
   lead.length=1
  }
  // Just after mounting, both immediate turns can clip the kerb. Roll
  // out on the current tangent until there is room to steer the bike.
  if(bike&&start.speed<=4&&gap>2)for(const d of [.75,1.8]){
   lead.length=1
   if(coast(d)<d-1e-6)continue
   const tr=connect()
   if(tr)return tr
  }
  // A board can enter a hairpin with a shallow carve to either side.
  // Keep the contact heading, then check both axles along the bend.
  if(!bike&&turn<0&&gap>2){
   const side=sin(path.track[0].a-from.a)<0?-1:1
   for(const dir of [side,-side]){
    lead.length=1
    const d=1.35,n=ceil(d/.12),step=dir*.34/n
    for(let k=1;k<=n;k++){
     const a=from.a+k*step,q=along(lead.at(-1),a-step*.5,d/n)
     q.a=a
     if(onBridge(q,.6)||!add(lead,q))break
    }
    if(lead.length!==n+1)continue
    const tr=connect()
    if(tr)return tr
   }
  }
  lead.length=1
 }
 if(joined||sourceSpan||!bike||turn>=0||!path)return joined
 // The front tyre may have entered the bridge before the rider's hips.
 // Use its landing only if the wheel is already following the centreline.
 const front=onBridge(along(from,from.a,1.18))
 if(front&&abs(front.c)<.06){
  const {a,b}=front.bridge
  if(abs(sin(heading(pt(...a),pt(...b))-from.a))<.04)return connect(path,front)
 }
 // A narrow lane can open just beyond the braking zone. Try one more
 // tangent within the next half-wheelbase, never beyond a blocked tyre.
 if(turn<-.85&&start.speed>4){
  const d=min(dist(from,end)*.36,5.95,start.speed*start.speed/80+2.8)
  if(coast(d)>=d-1e-6)return connect()
 }
 return null
 function connect(path=journey(lead.at(-1),end,mode),span=sourceSpan){
  if(!path||path.track.length<2)return null
  if(path.unsafe&&!bike)path=boardLanding(path)||path
  let line=path.track
  // A U-turn on a narrow bridge would put the front tyre through the
  // rail. Continue to the landing and turn there, in either direction.
  if(span&&cos(path.track[0].a-from.a)<0){
   const b=span.bridge,a=pt(...b.a),z=pt(...b.b)
   const way=cos(heading(a,z)-from.a)>0?z:a
   // Leave a complete wheelbase beyond the posts. Reverse this checked
   // centreline once, keeping the original route home after the bridge.
   const landing=along(way,from.a,2.2),count=ceil(dist(from,landing)/.16)
   for(let k=1;k<=count;k++){
    const q=point(from,landing,k/count);q.a=from.a
    if(!add(lead,q))break
   }
   const tip=lead.at(-1)
   if(tip.d<dist(from,way)+1.2)return null
   // If only the front wheel was on the bridge, blend the turn out
   // onto the bank; otherwise the route already contains that bend.
   if(!sourceSpan)line=curve([tip,...path.nodes],mode)
   else{
    const back=[]
    for(let k=lead.length-1;k>=0;k--){
     const q=lead[k]
     back.push({x:q.x,z:q.z,a:wrap(q.a+PI),d:tip.d-q.d})
    }
    for(let k=1;k<line.length;k++){
     const q=line[k]
     back.push({x:q.x,z:q.z,a:q.a,d:tip.d+q.d})
    }
    line=back
   }
  }
  const origin=lead.at(-1)
  function finish(list,k){
   // The remaining chords came from the ordinary path planner. Rebase
   // distance only, then validate both axles and the final dismount.
   for(let i=k+1;i<line.length;i++){
    const q=line[i],last=list.at(-1)
    list.push({x:q.x,z:q.z,a:q.a,d:last.d+dist(last,q)})
   }
   const fit=survey(list,mode,true)
   if(fit.unsafe||fit.j<=0)return null
   if(path.foot){
    if(fit.j!==list.length-1)return null
    const dock=list.at(-1),steps=ceil(path.foot/.16)
    for(let i=1;i<=steps;i++){
     const q=point(dock,end,i/steps)
     q.d=dock.d+path.foot*i/steps;q.a=dock.a;q.side=dock.side
     list.push(q)
    }
    fit.outset=path.foot
   }
   return {mode,track:list,nodes:[pt(start.x,start.z),pt(end.x,end.z)],length:list.at(-1).d,runIn:span?0:origin.d,...fit}
  }
  if(abs(wrap(line[0].a-origin.a))<.023){
   const tr=finish(lead.slice(),0)
   if(tr)return tr
  }
  // A shallow aim correction needs no hairpin. Spread the change of
  // bearing across the next stretch and arrive tangent to the new line.
  if(!span&&abs(wrap(line[0].a-origin.a))<1.48){
   const reach=(bike?4.7:2.7)+min(start.speed*.23,6.5)
   let k=1
   // The final step from the parked wheels to the doorway is on foot.
   // Never aim a rolling curve into that last, narrower piece of kerb.
   while(k<path.j&&line[k].d<reach)k++
   const goal=line[k],gap=dist(origin,goal),h=heading(origin,goal)
   if(gap>.22&&abs(wrap(h-origin.a))<1.48&&abs(wrap(h-goal.a))<.59&&straight(origin,goal)){
    const u=along(origin,origin.a,gap*.46),v=along(goal,goal.a,-gap*.31)
    const result=lead.slice(),steps=max(4,ceil(gap/.105))
    let ok=true
    for(let i=1;i<=steps;i++){
     const t=i/steps,mid=point(u,v,t)
     const left=point(point(origin,u,t),mid,t),right=point(mid,point(v,goal,t),t)
     const q=point(left,right,t);q.a=heading(left,right)
     if(abs(wrap(q.a-result.at(-1).a))>.42||!add(result,q)){ok=false;break}
    }
    if(ok){const tr=finish(result,k);if(tr)return tr}
   }
  }
  // Follow a tangent arc, then a quadratic whose last tangent agrees
  // with the route. Try the other shoulder when a wall blocks the turn.
  const atTurn=sqrt(max(2.25,start.speed*start.speed-(bike?76:42)*origin.d))
  const reach=min(line.at(-1).d,(bike?2.8:1.8)+min(atTurn*.11,2.4))
  const first=lead.length===1&&span?.bridge
  for(const factor of [1,.61,.34,1.55]){
   // Even at walking speed, turn the deck around the trucks. A smaller
   // arc than one half-wheelbase can never pass the axle sweep below.
   const compact=!bike&&factor===.34
   const distance=compact?max(1.75,reach*.67):reach*factor
   let k=1
   while(k<line.length-1&&line[k].d<distance)k++
   const goal=line[k],gap=dist(origin,goal)
   if(gap<.04||!straight(origin,goal)&&factor>1)continue
   const aim=along(goal,goal.a,-min(gap*.28,1.7))
   const bearing=wrap(heading(origin,aim)-origin.a),side=bearing<0?-1:1
   for(const dir of [side,-side]){
    const radius=min(compact?.462:(bike?1.94:1.17)*factor,dist(origin,aim)*.409)
    if(radius<.032)continue
    const centre=along(origin,origin.a,0,dir*radius)
    const h=heading(centre,aim)+dir*Math.asin(min(1,radius/dist(centre,aim)))
    let arc=dir*wrap(h-origin.a)
    if(arc<-.00001)arc+=PI*2
    if(arc>PI*1.57||first&&arc>PI*.52)continue
    const result=lead.slice(),n=ceil(max(arc*radius/.13,arc/.112))
    let ok=true
    for(let i=1;i<=n;i++){
     const a=wrap(origin.a+dir*arc*i/n),q=along(centre,a,0,-dir*radius)
     q.a=a
     if(!add(result,q)){ok=false;break}
    }
    if(!ok)continue
    const edge=result.at(-1),steps=max(3,ceil(2*max(dist(edge,aim),dist(aim,goal))/.15))
    for(let i=1;i<=steps;i++){
     const t=i/steps,left=point(edge,aim,t),right=point(aim,goal,t)
     const q=point(left,right,t);q.a=heading(left,right)
     if(abs(wrap(q.a-result.at(-1).a))>.42||!add(result,q)){ok=false;break}
    }
    if(!ok)continue
    const tr=finish(result,k)
    if(tr)return tr
   }
  }
  return null
 }
}

Bay.Trips={rejoin,campusClear,campusDry,localCrossing,plan:journey,direct,campusLanding,campusArea,along,corridor,heading}
})()
