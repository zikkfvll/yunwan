/* 童年饭票 · 3D mini-theater inside the passport meal ticket. */
(() => {
'use strict'
const DURATION = 2.20
const T_PAUSE = 0.18
const T_PUSH = 0.65
const T_STAND = 1.15
const DESK_W = 1.42
const DESK_D = 0.70
const DESK_H = 0.73
const PC_X = -0.180
const SCREEN_CENTER = [-0.180, 0.978, 0.042]
const SCREEN_SIZE = [0.272, 0.204]
const MOUSE_CENTER = [0.115, 0.7335, 0.205]
const DISH_SPOT = [0.470, 0.730, 0.055]
const CHAIR_SEAT_Y = 0.434
const CHAIR_SIT_Z = 0.58
const CHAIR_PUSH_Z = 0.90
const CHAIR_END_Z = 1.07
const QUOTE = '小时候，我的游戏有两个暂停键。红烧肉，还有炒年糕。'
const DISHES = {
 pork: { id: 'pork', name: '红烧肉', part: 'mealPork', live: '游戏暂停了。小人起身去吃红烧肉。' },
 cake: { id: 'cake', name: '炒年糕', part: 'mealCake', live: '游戏暂停了。小人起身去吃炒年糕。' }
}

const { sin, cos, PI, min, max } = Math
const clamp = (v, a = 0, b = 1) => max(a, min(b, v))
const mix = (a, b, t) => a + (b - a) * t
const smooth = (a, b, t) => {
 const u = clamp((t - a) / (b - a))
 return u * u * (3 - 2 * u)
}

/* Gentle original patrol loop for the single pixel square on the retro CRT. */
function squarePosition(idleTime) {
 const phase = ((idleTime * 0.26) % 1 + 1) % 1
 let x, y
 if (phase < 0.35) {
  const u = phase / 0.35
  x = mix(0.20, 0.80, u)
  y = 0.62 - 0.03 * sin(u * PI * 2)
 } else if (phase < 0.50) {
  const u = (phase - 0.35) / 0.15
  x = 0.80
  y = mix(0.62, 0.36, u)
 } else if (phase < 0.85) {
  const u = (phase - 0.50) / 0.35
  x = mix(0.80, 0.20, u)
  y = 0.36 + 0.03 * sin(u * PI * 2)
 } else {
  const u = (phase - 0.85) / 0.15
  x = 0.20
  y = mix(0.36, 0.62, u)
 }
 return { x, y }
}

/* Continuous, zero-clipping choreography from seated play (t=0) through
   pause (0-0.18), push chair (0.18-0.65), stand up (0.65-1.15), and walk out (1.15-2.20). */
function evaluatePose(t, idleTime = 0) {
 const time = clamp(t, 0, DURATION)
 const pushU = smooth(0.20, T_PUSH, time)
 const nudgeU = smooth(T_PUSH, 1.05, time)
 const standU = smooth(T_PUSH, T_STAND, time)
 const shiftU = smooth(T_PUSH, 1.06, time)
 const turnU = smooth(1.04, 1.32, time)
 const walkU = clamp((time - T_STAND) / (DURATION - T_STAND))

 const chairX = PC_X
 const chairZ = mix(CHAIR_SIT_Z, CHAIR_PUSH_Z, pushU) + (CHAIR_END_Z - CHAIR_PUSH_Z) * nudgeU
 const chairYaw = -0.05 * pushU - 0.04 * nudgeU

 const seatRootZ = mix(CHAIR_SIT_Z, CHAIR_PUSH_Z, pushU)
 const standRootZ = 0.635
 const baseZ = mix(seatRootZ, standRootZ, shiftU)
 const walkDist = 2.65 * (walkU < 0.18 ? (walkU * walkU) / (2 * 0.18) : (walkU - 0.09)) / (1 - 0.09)
 const walkSpeed = time >= T_STAND && time < DURATION ? 2.18 * smooth(T_STAND, 1.33, time) : 0
 const rootX = PC_X + walkDist
 const rootZ = baseZ + 0.06 * smooth(1.18, 1.75, time)
 const rootYaw = mix(PI, PI * 0.5, turnU)

 const sit = 1 - standU
 const seatedOnly = time < T_STAND

 const footSlide = smooth(0.30, 0.66, time)
 const footWorldZ = mix(0.31, 0.58, footSlide)
 const footW = 1 - smooth(1.10, 1.16, time)

 const handLift = smooth(0.0, T_PAUSE, time)
 const handPull = smooth(T_PAUSE, 0.38, time)
 const handDrop = smooth(0.40, 0.62, time)
 const handRelease = smooth(0.68, 1.06, time)
 const handW = 1 - handRelease

 const mSwayX = time === 0 ? 0.006 * sin(idleTime * 2.1) : 0
 const mSwayZ = time === 0 ? 0.004 * cos(idleTime * 1.6) : 0

 // Right hand (k=-1): wrist target places pronated palm & index finger gently atop mouse (0.115, 0.765, 0.205).
 const rPullX = 0.05, rPullY = 0.822, rPullZ = 0.50
 const rDropX = rootX + 0.215, rDropY = 0.635 + 0.12 * standU, rDropZ = max(0.56, rootZ - 0.06)
 const rWx = mix(mix(0.135 + mSwayX, rPullX, handPull), rDropX, handDrop)
 const rWy = mix(mix(0.815 + 0.018 * handLift, rPullY, handPull), rDropY, handDrop)
 const rWz = mix(mix(0.272 + mSwayZ, rPullZ, handPull), rDropZ, handDrop)

 // Left hand (k=+1): wrist target hovers pronated fingers lightly over left keyboard.
 const lPullX = -0.34, lPullY = 0.810, lPullZ = 0.50
 const lDropX = rootX - 0.215, lDropY = 0.635 + 0.12 * standU, lDropZ = max(0.56, rootZ - 0.06)
 const lWx = mix(mix(-0.302, lPullX, handPull), lDropX, handDrop)
 const lWy = mix(mix(0.793 + 0.020 * handLift, lPullY, handPull), lDropY, handDrop)
 const lWz = mix(mix(0.280, lPullZ, handPull), lDropZ, handDrop)

 const cosY = cos(-rootYaw), sinY = sin(-rootYaw)
 const toLocal = (wx, wy, wz) => {
  const dx = wx - rootX, dz = wz - rootZ
  return { x: dx * cosY + dz * sinY, y: wy, z: -dx * sinY + dz * cosY }
 }

 const rLoc = toLocal(rWx, rWy, rWz)
 const lLoc = toLocal(lWx, lWy, lWz)
 const fRLoc = toLocal(rootX + 0.090, 0, footWorldZ)
 const fLLoc = toLocal(rootX - 0.090, 0, footWorldZ)

 const cfg = { sit }
 if (footW > 0.001) {
  cfg.feet = [
   { x: fRLoc.x, y: 0, z: fRLoc.z, turn: -0.04 * sit, w: footW },
   { x: fLLoc.x, y: 0, z: fLLoc.z, turn: 0.04 * sit, w: footW }
  ]
 }
 if (seatedOnly) {
  const hipY = mix(0.562, 0.900, standU)
  const hipZ = mix(-0.010, 0.0, standU)
  cfg.hip = [0, hipY, hipZ]
  const lean = mix(0.14, 0.0, standU) + 0.22 * sin(standU * PI)
  cfg.torso = [lean, 0, 0]
  cfg.head = mix(-0.11, -0.05, standU) - 0.18 * sin(standU * PI)
  cfg.knees = [[-0.08 * sit, 0.04, 1], [0.08 * sit, 0.04, 1]]
 }
 if (handW > 0.001) {
  const grip = 0.28 * (1 - handPull)
  const pronate = 1.48 * (1 - handDrop)
  cfg.hands = [
   { x: rLoc.x, y: rLoc.y, z: rLoc.z, w: handW, grip, twist: pronate },
   { x: lLoc.x, y: lLoc.y, z: lLoc.z, w: handW, grip, twist: -pronate }
  ]
 }

 // Turn head smoothly toward the outside of the desk (+X) before walking out.
 const headYaw = -0.58 * smooth(0.76, 1.12, time) * (1 - smooth(1.12, 1.38, time))

 // Dish arrives gracefully onto the right desk edge while the character walks out.
 const dishU = smooth(1.30, 1.75, time)
 const dishVisible = time >= 1.30
 const dishY = DISH_SPOT[1] + 0.026 * (1 - dishU)
 const dishScale = 0.92 + 0.08 * dishU
 const steamAlpha = smooth(1.55, 2.00, time)

 return {
  chair: { x: chairX, y: 0, z: chairZ, yaw: chairYaw },
  root: { x: rootX, y: 0, z: rootZ, yaw: rootYaw },
  walkSpeed,
  cfg,
  headYaw,
  dishVisible,
  dishY,
  dishScale,
  steamAlpha,
  exited: time >= DURATION - 0.001
 }
}

/* Build the 3D mini-theater scene using global THREE, Bay.Cast rig-meal parts & YunCharacter. */
function makeStage(T, Cast, YunChar, low) {
 const scene = new T.Scene()
 const camera = new T.PerspectiveCamera(34.5, 16 / 10, 0.2, 25)
 camera.position.set(1.98, 1.98, 3.24)
 camera.lookAt(-0.01, 0.72, 0.34)
 camera.updateMatrixWorld(true)
 camera.updateProjectionMatrix()

 const sky = new T.HemisphereLight(0xfff6e2, 0xebd0ae, 1.65)
 const sun = new T.DirectionalLight(0xfff0d2, 2.35)
 const fill = new T.DirectionalLight(0xdeecfb, 0.42)
 sun.position.set(-2.2, 4.4, 2.8)
 fill.position.set(2.4, 2.2, -1.6)
 sun.castShadow = true
 Object.assign(sun.shadow.camera, { left: -1.75, right: 1.75, top: 1.75, bottom: -1.75, near: 0.5, far: 10.5 })
 sun.shadow.camera.updateProjectionMatrix()
 sun.shadow.bias = -0.0003
 sun.shadow.normalBias = 0.004
 sun.shadow.mapSize.setScalar(low ? 512 : 1024)
 scene.add(sky, sun, sun.target, fill)

 // Soft shadow-catching floor plane so the warm ticket paper shows through behind the diorama.
 const floorGeo = new T.PlaneGeometry(6.0, 5.0)
 const floorMat = new T.ShadowMaterial({ color: 0x5c3c20, opacity: 0.19 })
 const floor = new T.Mesh(floorGeo, floorMat)
 floor.rotation.x = -PI / 2
 floor.receiveShadow = true
 floor.name = 'mealFloor'
 scene.add(floor)

 const buffers = new Map()
 const matte = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
 const porcelain = new T.MeshPhongMaterial({ vertexColors: true, specular: 0x3b3126, shininess: 32, side: T.DoubleSide })

 function attach(name, parent = scene, mat = matte, casts = true) {
  // Clone buffers for this short-lived stage; keep shared Bay.Cast.library intact on dispose.
  const src = Cast.library.get(name)
  if (!src) throw new Error('缺少模型部件 ' + name)
  if (!buffers.has(name)) buffers.set(name, src.clone())
  const mesh = new T.Mesh(buffers.get(name), mat)
  mesh.name = name
  mesh.castShadow = casts
  mesh.receiveShadow = true
  parent.add(mesh)
  return mesh
 }

 const desk = attach('mealDesk', scene, matte, true)
 const chairGroup = new T.Group()
 chairGroup.name = 'mealChairGroup'
 scene.add(chairGroup)
 attach('mealChair', chairGroup, matte, true)

 const dishMeshes = {
  pork: attach('mealPork', scene, porcelain, true),
  cake: attach('mealCake', scene, porcelain, true)
 }
 for (const m of Object.values(dishMeshes)) {
  m.position.set(DISH_SPOT[0], DISH_SPOT[1], DISH_SPOT[2])
  m.visible = false
 }

 // Character: YunCharacter.create({scale:1}) with indoor bag & strap removed.
 const actor = YunChar.create({ scale: 1 })
 actor.bag.visible = false
 actor.strap.visible = false
 actor.bag.removeFromParent()
 actor.strap.removeFromParent()
 actor.spot.visible = false
 actor.root.rotation.order = 'YXZ'
 actor.root.traverse(o => {
  if (o.isMesh && o.visible && o.name !== 'lenses' && o.name !== 'glassLight' && o.name !== 'eyeLight') {
   o.castShadow = true
   o.receiveShadow = true
  }
 })
 scene.add(actor.root)

 // Retro CRT dynamic screen overlay plane seated 1.2mm in front of the recessed CRT glass.
 const hasCanvas = typeof document !== 'undefined' && typeof document.createElement === 'function'
 let screenCanvas = null, screenCtx = null, screenTex = null
 if (hasCanvas) {
  screenCanvas = document.createElement('canvas')
  screenCanvas.width = 256
  screenCanvas.height = 192
  screenCtx = screenCanvas.getContext && screenCanvas.getContext('2d')
  if (screenCtx) {
   screenTex = new T.CanvasTexture(screenCanvas)
   screenTex.colorSpace = T.SRGBColorSpace
   screenTex.minFilter = T.LinearFilter
   screenTex.magFilter = T.LinearFilter
  }
 }
 const screenGeo = new T.PlaneGeometry(SCREEN_SIZE[0] - 0.002, SCREEN_SIZE[1] - 0.002)
 const screenMat = new T.MeshBasicMaterial({
  map: screenTex,
  color: screenTex ? 0xffffff : 0x173127,
  toneMapped: false
 })
 const screenMesh = new T.Mesh(screenGeo, screenMat)
 screenMesh.name = 'mealScreen'
 screenMesh.position.set(SCREEN_CENTER[0], SCREEN_CENTER[1], SCREEN_CENTER[2] + 0.0012)
 scene.add(screenMesh)

 let lastScreenKey = ''
 function drawScreen(paused, sq) {
  if (!screenCtx || !screenTex) return
  const key = paused ? 'P:' + sq.x.toFixed(3) + ',' + sq.y.toFixed(3) : 'R:' + sq.x.toFixed(3) + ',' + sq.y.toFixed(3)
  if (key === lastScreenKey) return
  lastScreenKey = key
  const w = 256, h = 192, g = screenCtx
  // Deep nostalgic ink-green CRT phosphor glow
  const grad = g.createRadialGradient(w * 0.5, h * 0.46, 12, w * 0.5, h * 0.5, w * 0.65)
  grad.addColorStop(0, '#1e4234')
  grad.addColorStop(0.7, '#152f25')
  grad.addColorStop(1, '#0d1e17')
  g.fillStyle = grad
  g.fillRect(0, 0, w, h)

  // Subtle inner playfield border & track lines (original minimal geometry)
  g.strokeStyle = 'rgba(136, 206, 168, 0.24)'
  g.lineWidth = 2
  g.strokeRect(20, 22, w - 40, h - 44)
  g.strokeStyle = 'rgba(136, 206, 168, 0.14)'
  g.lineWidth = 1.5
  g.beginPath()
  g.moveTo(42, h * 0.36); g.lineTo(w - 42, h * 0.36)
  g.moveTo(42, h * 0.62); g.lineTo(w - 42, h * 0.62)
  g.stroke()

  // Subtle scanlines
  g.fillStyle = 'rgba(0, 0, 0, 0.14)'
  for (let y = 0; y < h; y += 4) g.fillRect(0, y, w, 1)

  // Original little pixel square
  const sx = Math.round(sq.x * w)
  const sy = Math.round(sq.y * h)
  const sz = 16
  g.fillStyle = paused ? 'rgba(246, 223, 146, 0.62)' : 'rgba(248, 226, 144, 0.28)'
  g.fillRect(sx - sz / 2 - 4, sy - sz / 2 - 4, sz + 8, sz + 8)
  g.fillStyle = paused ? '#d8c582' : '#fbe390'
  g.fillRect(sx - sz / 2, sy - sz / 2, sz, sz)
  g.fillStyle = paused ? '#efe2b0' : '#fff8dc'
  g.fillRect(sx - sz / 2 + 3, sy - sz / 2 + 3, 5, 5)

  // Crisp pause symbol (two vertical bars) when paused
  if (paused) {
   g.fillStyle = 'rgba(9, 22, 17, 0.38)'
   g.fillRect(0, 0, w, h)
   g.fillStyle = '#fff5d2'
   g.fillRect(w / 2 - 22, h / 2 - 28, 13, 56)
   g.fillRect(w / 2 + 9, h / 2 - 28, 13, 56)
  }
  screenTex.needsUpdate = true
 }

 // Soft rising steam wisps above the hot porcelain dish
 let steamTex = null
 if (hasCanvas) {
  const sc = document.createElement('canvas')
  sc.width = sc.height = 64
  const sg = sc.getContext && sc.getContext('2d')
  if (sg) {
   const rg = sg.createRadialGradient(32, 32, 3, 32, 32, 30)
   rg.addColorStop(0, 'rgba(255,250,238,0.85)')
   rg.addColorStop(0.5, 'rgba(255,246,226,0.34)')
   rg.addColorStop(1, 'rgba(255,246,226,0)')
   sg.fillStyle = rg
   sg.fillRect(0, 0, 64, 64)
   steamTex = new T.CanvasTexture(sc)
   steamTex.colorSpace = T.SRGBColorSpace
  }
 }
 const steamGeo = new T.PlaneGeometry(0.11, 0.14)
 const steamWisps = Array.from({ length: 4 }, (_, i) => {
  const mat = new T.MeshBasicMaterial({
   map: steamTex,
   color: 0xfff8e6,
   transparent: true,
   opacity: 0,
   depthWrite: false
  })
  const mesh = new T.Mesh(steamGeo, mat)
  mesh.name = 'mealSteam' + i
  mesh.visible = false
  scene.add(mesh)
  return { mesh, mat, seed: i * 0.25, ox: (i - 1.5) * 0.026, oz: (i % 2 ? 0.018 : -0.016) }
 })

 function set(t, idleTime, steamTime, dishId, paused, frozenSq, reduced, dt = 0) {
  const pose = evaluatePose(t, reduced ? 0 : idleTime)

  chairGroup.position.set(pose.chair.x, pose.chair.y, pose.chair.z)
  chairGroup.rotation.y = pose.chair.yaw

  actor.root.visible = !pose.exited
  if (!pose.exited) {
   actor.root.position.set(pose.root.x, pose.root.y, pose.root.z)
   actor.root.rotation.set(0, pose.root.yaw, 0, 'YXZ')
   actor.update(dt, pose.walkSpeed, pose.cfg)
   if (pose.headYaw) actor.head.rotation.y += pose.headYaw
  }

  for (const [key, mesh] of Object.entries(dishMeshes)) {
   const show = dishId === key && pose.dishVisible
   mesh.visible = show
   if (show) {
    mesh.position.set(DISH_SPOT[0], pose.dishY, DISH_SPOT[2])
    mesh.scale.setScalar(pose.dishScale)
   }
  }

  const sq = paused && frozenSq ? frozenSq : squarePosition(reduced ? 0.18 : idleTime)
  drawScreen(paused, sq)

  const showSteam = !!dishId && pose.steamAlpha > 0.01
  for (let i = 0; i < steamWisps.length; i++) {
   const w = steamWisps[i]
   w.mesh.visible = showSteam
   if (!showSteam) continue
   const cycle = reduced ? (0.28 + i * 0.18) : ((steamTime * 0.42 + w.seed) % 1)
   const fade = sin(cycle * PI)
   const driftX = sin((reduced ? i : steamTime * 1.4) + i * 1.9) * 0.022
   const driftZ = cos((reduced ? i : steamTime * 1.1) + i * 1.3) * 0.014
   w.mesh.position.set(
    DISH_SPOT[0] + w.ox + driftX,
    DISH_SPOT[1] + 0.095 + cycle * 0.25,
    DISH_SPOT[2] + w.oz + driftZ
   )
   w.mesh.quaternion.copy(camera.quaternion)
   const sc = 0.72 + cycle * 0.65
   w.mesh.scale.set(sc * 0.85, sc * 1.15, 1)
   w.mat.opacity = pose.steamAlpha * fade * (reduced ? 0.26 : 0.34)
  }

  return pose
 }

 function dispose() {
  actor.dispose()
  for (const geo of buffers.values()) geo.dispose()
  buffers.clear()
  floorGeo.dispose(); floorMat.dispose()
  screenGeo.dispose(); screenMat.dispose()
  if (screenTex) screenTex.dispose()
  steamGeo.dispose()
  for (const w of steamWisps) w.mat.dispose()
  if (steamTex) steamTex.dispose()
  matte.dispose(); porcelain.dispose()
  sun.shadow.dispose()
  scene.clear()
 }

 return { scene, camera, desk, chairGroup, dishMeshes, actor, screenMesh, steamWisps, set, drawScreen, dispose }
}

// Offline Node test export (geometry, kinematics, collision sweep — no browser needed).
if (typeof window === 'undefined' && typeof module === 'object') {
 module.exports = {
  DURATION, T_PAUSE, T_PUSH, T_STAND, DESK_W, DESK_D, DESK_H, PC_X,
  SCREEN_CENTER, SCREEN_SIZE, MOUSE_CENTER, DISH_SPOT, CHAIR_SEAT_Y,
  CHAIR_SIT_Z, CHAIR_PUSH_Z, CHAIR_END_Z, QUOTE, DISHES,
  squarePosition, evaluatePose, makeStage
 }
 return
}

const B = window.Bay
if (!B) return
let active = null

const isReduced = () => B.settings?.reduced ?? !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
const playChairSound = () => B.Audio?.fx?.('slide', 'wood', { scale: 0.42 })

/* Inline paper-print SVG illustrations for the two dish buttons & icons. */
const PORK_SVG = [
 '<svg class="meal-dish-pic" viewBox="0 0 64 42" aria-hidden="true">',
 '<ellipse cx="32" cy="30" rx="26" ry="8.5" fill="#f7f1e0" stroke="#426588" stroke-width="1.8"/>',
 '<ellipse cx="32" cy="29.5" rx="20.5" ry="5.6" fill="none" stroke="#6a8eb0" stroke-width="0.9"/>',
 '<ellipse cx="32" cy="30" rx="16.5" ry="4.5" fill="#5c2110"/>',
 '<path d="M14 27c2-4 6-5 9-3-2 3-5 4-9 3z" fill="#5e9346"/>',
 '<g stroke="#4c1b0c" stroke-width="1">',
 '<rect x="19" y="19" width="12" height="9" rx="2.6" fill="#8b3117"/>',
 '<rect x="19.5" y="23.5" width="11" height="2.4" fill="#c78a4e" stroke="none"/>',
 '<rect x="33" y="19.5" width="12" height="9" rx="2.6" fill="#852e15"/>',
 '<rect x="33.5" y="24" width="11" height="2.3" fill="#c78a4e" stroke="none"/>',
 '<rect x="26" y="11.5" width="12" height="9.5" rx="2.8" fill="#9c391b"/>',
 '<rect x="26.5" y="16.2" width="11" height="2.4" fill="#d09456" stroke="none"/>',
 '</g>',
 '<circle cx="30" cy="14" r="1.2" fill="#68a64b"/><circle cx="34.5" cy="14.5" r="1" fill="#f5e6c2"/>',
 '</svg>'
].join('')

const CAKE_SVG = [
 '<svg class="meal-dish-pic" viewBox="0 0 64 42" aria-hidden="true">',
 '<ellipse cx="32" cy="30" rx="26" ry="8.5" fill="#f7f1e0" stroke="#b64835" stroke-width="1.8"/>',
 '<ellipse cx="32" cy="29.5" rx="20.5" ry="5.6" fill="none" stroke="#d36f5a" stroke-width="0.9"/>',
 '<ellipse cx="32" cy="30" rx="16.5" ry="4.5" fill="#8a5224"/>',
 '<g stroke="#b77f3c" stroke-width="1.1">',
 '<ellipse cx="23" cy="25" rx="8" ry="4.4" transform="rotate(-14 23 25)" fill="#f3e5c7"/>',
 '<ellipse cx="40" cy="25.5" rx="8" ry="4.4" transform="rotate(16 40 25.5)" fill="#eedbb8"/>',
 '<ellipse cx="31.5" cy="20.5" rx="8.5" ry="4.6" transform="rotate(-8 31.5 20.5)" fill="#f6ebd2"/>',
 '<ellipse cx="37" cy="16.5" rx="7.5" ry="4.1" transform="rotate(14 37 16.5)" fill="#f1e1c0"/>',
 '<ellipse cx="26" cy="16.8" rx="7.2" ry="4" transform="rotate(-18 26 16.8)" fill="#f4e6c9"/>',
 '</g>',
 '<path d="M18 22l5-2 2 3-5 2zM39 19l5 2-2 3-5-2zM29 14l4-1 1 3-4 1z" fill="#5b9144"/>',
 '<path d="M27 21c3-1 6 0 9 2" stroke="#d96a2f" stroke-width="1.6" fill="none" stroke-linecap="round"/>',
 '</svg>'
].join('')

const ICONS = {
 pause: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5.2 3v10M10.8 3v10"/></svg>',
 close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
 swap: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12a8 8 0 1 0 2.4-5.7M4 4v5h5"/></svg>',
 fold: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>'
}

/* Complete interactive 2D paper-cut fallback when WebGL is absent or context is lost. */
function fallbackSVG() {
 return [
  '<svg class="meal-fallback" viewBox="0 0 480 300" aria-hidden="true">',
  '<defs>',
  '<linearGradient id="ml-desk" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#ce9860"/><stop offset="100%" stop-color="#b47b47"/></linearGradient>',
  '<linearGradient id="ml-crt" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#ece1c8"/><stop offset="100%" stop-color="#d7c7a7"/></linearGradient>',
  '</defs>',
  // Subtle room floor shadow band
  '<ellipse cx="238" cy="252" rx="188" ry="20" fill="#8b6238" opacity="0.16"/>',
  // Desk legs & tabletop
  '<g fill="#9e6939">',
  '<rect x="78" y="168" width="11" height="84" rx="2"/><rect x="386" y="168" width="11" height="84" rx="2"/>',
  '<rect x="104" y="176" width="9" height="62" rx="2" opacity="0.72"/><rect x="364" y="176" width="9" height="62" rx="2" opacity="0.72"/>',
  '</g>',
  '<rect x="64" y="152" width="352" height="18" rx="4" fill="url(#ml-desk)" stroke="#8c5a30" stroke-width="1.4"/>',
  '<rect x="304" y="170" width="76" height="22" rx="2" fill="#a8703d" stroke="#855429" stroke-width="1.2"/>',
  '<circle cx="342" cy="181" r="3.5" fill="#dfba6b"/>',
  // Small stack of books on far left
  '<rect x="78" y="143" width="44" height="9" rx="1.5" fill="#b85846"/>',
  '<rect x="81" y="135" width="38" height="8" rx="1.5" fill="#d39f4e"/>',
  '<rect x="83" y="128" width="34" height="7" rx="1.5" fill="#52767e"/>',
  // Retro horizontal PC case + CRT monitor
  '<rect x="148" y="134" width="116" height="18" rx="3" fill="url(#ml-crt)" stroke="#a3957c" stroke-width="1.2"/>',
  '<rect x="160" y="141" width="36" height="3" fill="#5b5347"/><rect x="206" y="141" width="24" height="3" fill="#5b5347"/>',
  '<circle cx="250" cy="143" r="2.2" fill="#74d678"/>',
  '<rect x="160" y="52" width="92" height="78" rx="9" fill="url(#ml-crt)" stroke="#9d8e74" stroke-width="1.5"/>',
  '<rect x="171" y="62" width="70" height="53" rx="4" fill="#152e24" stroke="#0d1e17" stroke-width="1.2"/>',
  // Moving/frozen pixel square + pause bars on CRT
  '<rect class="meal-svg-sq" x="192" y="84" width="9" height="9" rx="1" fill="#fbe28e"/>',
  '<g class="meal-svg-pause" style="display:none"><rect x="171" y="62" width="70" height="53" rx="4" fill="#091611" opacity="0.42"/>',
  '<rect x="196" y="75" width="6" height="26" rx="1" fill="#fff5d2"/><rect x="209" y="75" width="6" height="26" rx="1" fill="#fff5d2"/></g>',
  // Keyboard & mouse on desk
  '<rect x="158" y="155" width="78" height="8" rx="2" fill="#eae0ca" stroke="#afa188" stroke-width="1"/>',
  '<rect x="246" y="155" width="34" height="9" rx="2" fill="#677e72"/>',
  '<ellipse cx="263" cy="158" rx="9" ry="5" fill="#ebe2cc" stroke="#9e917a" stroke-width="1"/>',
  // Dish slot on right desk edge (hidden until dish arrives)
  '<g class="meal-svg-dish" transform="translate(342 146)" style="display:none">',
  '<g class="meal-svg-steam" opacity="0.55" stroke="#fff9eb" stroke-width="2.2" fill="none" stroke-linecap="round">',
  '<path d="M-12-16c-3-8 4-12 1-20"/><path d="M0-20c-3-9 4-13 1-22"/><path d="M12-15c-3-8 4-12 1-19"/></g>',
  '<g class="meal-svg-pork" style="display:none">',
  '<ellipse cx="0" cy="4" rx="26" ry="7.5" fill="#f5efde" stroke="#426588" stroke-width="1.6"/>',
  '<ellipse cx="0" cy="4" rx="17" ry="4.2" fill="#571e0d"/>',
  '<rect x="-12" y="-7" width="11" height="8.5" rx="2.5" fill="#8b3117"/><rect x="2" y="-6.5" width="11" height="8.5" rx="2.5" fill="#822c14"/>',
  '<rect x="-5" y="-14" width="11" height="8.5" rx="2.5" fill="#9c391b"/>',
  '</g>',
  '<g class="meal-svg-cake" style="display:none">',
  '<ellipse cx="0" cy="4" rx="26" ry="7.5" fill="#f5efde" stroke="#b64835" stroke-width="1.6"/>',
  '<ellipse cx="0" cy="4" rx="17" ry="4.2" fill="#865022"/>',
  '<ellipse cx="-8" cy="-2" rx="8" ry="4.2" transform="rotate(-14 -8 -2)" fill="#f3e5c7" stroke="#b77f3c" stroke-width="1"/>',
  '<ellipse cx="8" cy="-1.5" rx="8" ry="4.2" transform="rotate(14 8 -1.5)" fill="#eedbb8" stroke="#b77f3c" stroke-width="1"/>',
  '<ellipse cx="0" cy="-7" rx="8.5" ry="4.4" transform="rotate(-6 0 -7)" fill="#f7ecd4" stroke="#b77f3c" stroke-width="1"/>',
  '</g></g>',
  // Character silhouette (sits, stands, walks out to right)
  '<g class="meal-svg-actor" transform="translate(204 0)">',
  '<path d="M-12 182l4 58h9l1-44h8l1 44h9l4-58z" fill="#3b5a73"/>',
  '<rect x="-16" y="118" width="32" height="66" rx="10" fill="#e68964"/>',
  '<circle cx="0" cy="96" r="18" fill="#f5d5ba"/><path d="M-18 93c0-14 36-14 36 0 0-8-8-14-18-14s-18 6-18 14z" fill="#2e2926"/>',
  '</g>',
  // Wooden chair (slides back on push)
  '<g class="meal-svg-chair" transform="translate(204 0)">',
  '<rect x="-26" y="190" width="52" height="10" rx="3" fill="#b47c48" stroke="#89592f" stroke-width="1.2"/>',
  '<ellipse cx="0" cy="189" rx="23" ry="5" fill="#dfd0b4"/>',
  '<rect x="-24" y="200" width="7" height="54" rx="2" fill="#a26c3b"/><rect x="17" y="200" width="7" height="54" rx="2" fill="#a26c3b"/>',
  '<rect x="-24" y="138" width="6" height="54" rx="2" fill="#b47c48"/><rect x="18" y="138" width="6" height="54" rx="2" fill="#b47c48"/>',
  '<rect x="-24" y="138" width="48" height="13" rx="3" fill="#c08752" stroke="#8c5c31" stroke-width="1.2"/>',
  '<rect x="-24" y="166" width="48" height="7" rx="2" fill="#b27b47"/>',
  '</g>',
  '</svg>'
 ].join('')
}

function ticketHTML() {
 return [
  '<div class="meal-sheet"><div class="meal-frame">',
  '<div class="meal-head">',
  '<span class="meal-mark" aria-hidden="true"><span class="meal-pause-glyph">', ICONS.pause, '</span><span>童年饭票</span></span>',
  '<button type="button" class="meal-x" data-mdo="close" aria-label="夹回护照">', ICONS.close, '</button>',
  '</div>',
  '<blockquote class="meal-quote">', QUOTE, '</blockquote>',
  '<div class="meal-body">',
  '<div class="meal-stage" role="img" aria-label="小人坐在复古电脑前，屏幕里一颗小方块在走。">',
  '<canvas class="meal-canvas" aria-hidden="true"></canvas>',
  fallbackSVG(),
  '</div>',
  '<div class="meal-dishes" role="group" aria-label="选一道菜暂停游戏">',
  '<button type="button" class="meal-dish" data-mdo="pork" aria-pressed="false">',
  PORK_SVG, '<span class="meal-dish-label">红烧肉</span><span class="meal-crease" aria-hidden="true"></span>',
  '</button>',
  '<button type="button" class="meal-dish" data-mdo="cake" aria-pressed="false">',
  CAKE_SVG, '<span class="meal-dish-label">炒年糕</span><span class="meal-crease" aria-hidden="true"></span>',
  '</button>',
  '</div></div>',
  '<hr class="meal-tear" aria-hidden="true">',
  '<div class="meal-stub">',
  '<p class="meal-note" data-state="idle">点一道菜，暂停这局游戏。</p>',
  '<div class="meal-actions">',
  '<button type="button" class="meal-btn meal-btn-swap" data-mdo="reset" hidden>', ICONS.swap, '<span>换一道</span></button>',
  '<button type="button" class="meal-btn meal-btn-close" data-mdo="close">', ICONS.fold, '<span>夹回护照</span></button>',
  '</div></div>',
  '</div></div>',
  '<span class="meal-live" role="status" aria-live="polite" aria-atomic="true"></span>'
 ].join('')
}

function createDisplay(outer, listen, onReady) {
 const stageEl = outer.querySelector('.meal-stage')
 const canvas = stageEl.querySelector('.meal-canvas')
 const fallback = stageEl.querySelector('.meal-fallback')
 const svgSq = fallback.querySelector('.meal-svg-sq')
 const svgPause = fallback.querySelector('.meal-svg-pause')
 const svgChair = fallback.querySelector('.meal-svg-chair')
 const svgActor = fallback.querySelector('.meal-svg-actor')
 const svgDish = fallback.querySelector('.meal-svg-dish')
 const svgPork = fallback.querySelector('.meal-svg-pork')
 const svgCake = fallback.querySelector('.meal-svg-cake')
 const svgSteam = fallback.querySelector('.meal-svg-steam')

 const low = B.settings?.quality === 'low' || B.View?.quality === 0 || (navigator.deviceMemory || 8) <= 2
 let renderer = null, stage = null, observer = null, width = 0, ended = false
 let lastArgs = [0, 0, 0, null, false, null, false, 0]

 function drawFallback(t, idleTime, steamTime, dishId, paused, frozenSq, reduced) {
  const pose = evaluatePose(t, reduced ? 0 : idleTime)
  const sq = paused && frozenSq ? frozenSq : squarePosition(reduced ? 0.18 : idleTime)
  svgSq.setAttribute('x', (174 + sq.x * 56).toFixed(1))
  svgSq.setAttribute('y', (66 + sq.y * 38).toFixed(1))
  svgPause.style.display = paused ? '' : 'none'

  const chairShift = (pose.chair.z - CHAIR_SIT_Z) * 95
  svgChair.setAttribute('transform', 'translate(' + (204 - chairShift * 0.55).toFixed(1) + ' ' + (chairShift * 0.28).toFixed(1) + ')')

  if (pose.exited) {
   svgActor.style.display = 'none'
  } else {
   svgActor.style.display = ''
   const ax = 204 + (pose.root.x - PC_X) * 145
   const standLift = (1 - pose.cfg.sit) * 26
   const azShift = (pose.root.z - CHAIR_SIT_Z) * 24
   svgActor.setAttribute('transform', 'translate(' + ax.toFixed(1) + ' ' + (-standLift + azShift).toFixed(1) + ')')
  }

  const showDish = !!dishId && pose.dishVisible
  svgDish.style.display = showDish ? '' : 'none'
  if (showDish) {
   svgPork.style.display = dishId === 'pork' ? '' : 'none'
   svgCake.style.display = dishId === 'cake' ? '' : 'none'
   const dy = 146 - (pose.dishY - DISH_SPOT[1]) * 120
   svgDish.setAttribute('transform', 'translate(342 ' + dy.toFixed(1) + ') scale(' + pose.dishScale.toFixed(3) + ')')
   const bob = reduced ? 0 : sin(steamTime * 2.2) * 3
   svgSteam.setAttribute('transform', 'translate(0 ' + bob.toFixed(1) + ')')
   svgSteam.setAttribute('opacity', (pose.steamAlpha * 0.62).toFixed(2))
  }
 }

 function render(t, idleTime, steamTime, dishId, paused, frozenSq, reduced, dt = 0) {
  lastArgs = [t, idleTime, steamTime, dishId, paused, frozenSq, reduced, 0]
  if (renderer && stage) {
   stage.set(t, idleTime, steamTime, dishId, paused, frozenSq, reduced, dt)
   renderer.render(stage.scene, stage.camera)
   return
  }
  drawFallback(t, idleTime, steamTime, dishId, paused, frozenSq, reduced)
 }

 function resize() {
  if (!renderer || !stage || ended) return
  const rect = stageEl.getBoundingClientRect()
  const w = max(1, Math.round(rect.width))
  if (w === width) return
  width = w
  const h = max(1, Math.round(w * 10 / 16))
  stage.camera.aspect = w / h
  stage.camera.updateProjectionMatrix()
  renderer.setPixelRatio(min(max(1.25, window.devicePixelRatio || 1), low ? 1.25 : 2))
  renderer.setSize(w, h, false)
  render(...lastArgs)
 }

 function shutdown(lost) {
  observer?.disconnect()
  observer = null
  stage?.dispose()
  stage = null
  if (renderer) {
   renderer.dispose()
   if (!lost) renderer.forceContextLoss?.()
   renderer = null
  }
  fallback.style.display = ''
  canvas.style.visibility = 'hidden'
  if (!ended) drawFallback(...lastArgs)
 }

 async function boot() {
  if (!window.THREE || !B.Cast || !window.YunCharacter) return
  try {
   if (!B.Cast.library.has('mealDesk')) await B.load('assets/rig-meal.js')
   await B.Cast.ready()
   if (ended || !B.Cast.library.has('mealDesk') || !B.Cast.library.has('head')) return
   const opts = { alpha: true, antialias: true, powerPreference: 'low-power', stencil: false }
   const context = canvas.getContext('webgl2', opts) || canvas.getContext('webgl', opts)
   if (!context) return
   const T = window.THREE
   stage = makeStage(T, B.Cast, window.YunCharacter, low)
   renderer = new T.WebGLRenderer({ canvas, context, ...opts })
   renderer.outputColorSpace = T.SRGBColorSpace
   renderer.setClearColor(0, 0)
   renderer.shadowMap.enabled = true
   renderer.shadowMap.type = T.PCFSoftShadowMap
   resize()
   canvas.style.visibility = 'visible'
   fallback.style.display = 'none'
   listen(canvas, 'webglcontextlost', e => { e.preventDefault?.(); shutdown(true) })
   if (window.ResizeObserver) {
    observer = new ResizeObserver(resize)
    observer.observe(stageEl)
   } else {
    listen(window, 'resize', resize)
   }
   onReady?.()
  } catch (err) {
   if (!ended) {
    shutdown(false)
    if (B.test) console.warn('饭票小剧场已切换到纸面图', err)
   }
  }
 }

 render(...lastArgs)
 boot()

 return {
  render,
  is3D: () => !!(renderer && stage),
  dispose() {
   ended = true
   shutdown(false)
  }
 }
}

function create(el, options = {}) {
 const outer = document.createElement('section')
 outer.className = 'meal-ticket'
 outer.setAttribute('aria-label', '童年饭票')
 outer.innerHTML = ticketHTML()
 el.replaceChildren(outer)

 const q = s => outer.querySelector(s)
 const btnPork = q('[data-mdo="pork"]')
 const btnCake = q('[data-mdo="cake"]')
 const btnSwap = q('[data-mdo="reset"]')
 const stageEl = q('.meal-stage')
 const noteEl = q('.meal-note')
 const liveEl = q('.meal-live')

 const handlers = new AbortController()
 const listen = (obj, name, fn) => obj.addEventListener(name, fn, { signal: handlers.signal })

 let phase = 'idle' // 'idle' | 'playing' | 'done'
 let dish = null
 let t = 0
 let idleTime = 0
 let steamTime = 0
 let frozenSq = null
 let chairSoundPlayed = false
 let raf = 0
 let prevNow = 0
 let lastIdleDraw = 0
 let pausedByUser = false
 let autoPaused = false
 let focusSwapOnDone = false
 let disposed = false

 const display = createDisplay(outer, listen, () => draw(0))

 const announce = text => { liveEl.textContent = text }
 const focusEl = node => node?.focus?.({ preventScroll: true })
 const needsLoop = () => {
  if (disposed || pausedByUser || autoPaused) return false
  if (isReduced()) return false
  return phase === 'idle' || phase === 'playing' || phase === 'done'
 }

 function halt() {
  if (raf) cancelAnimationFrame(raf)
  raf = 0
  prevNow = 0
 }

 function schedule() {
  if (needsLoop() && !raf) raf = requestAnimationFrame(tick)
 }

 function syncUI() {
  if (disposed) return
  const reduced = isReduced()
  outer.dataset.phase = phase
  outer.dataset.dish = dish || ''
  outer.dataset.reduced = String(reduced)

  const locked = phase !== 'idle'
  for (const [id, btn] of [['pork', btnPork], ['cake', btnCake]]) {
   const picked = dish === id
   btn.classList.toggle('meal-dish-picked', picked)
   btn.setAttribute('aria-pressed', String(picked))
   btn.disabled = locked
  }

  btnSwap.hidden = phase !== 'done'
  noteEl.dataset.state = phase

  if (phase === 'idle') {
   noteEl.textContent = '点一道菜，暂停这局游戏。'
   stageEl.setAttribute('aria-label', '小人坐在电脑前，食指搭在鼠标上，屏幕里一颗小方块在走。')
  } else if (phase === 'playing') {
   const name = DISHES[dish].name
   noteEl.textContent = '游戏暂停了，起身去吃' + name + '。'
   stageEl.setAttribute('aria-label', '屏幕停在暂停画面，小人推开椅子起身离开电脑，去吃' + name + '。')
  } else {
   const info = DISHES[dish]
   noteEl.textContent = info.live
   stageEl.setAttribute('aria-label', info.live + '画面里留着空椅子、暂停的电脑和一小盘热气腾腾的' + info.name + '。')
  }
 }

 function draw(dt = 0) {
  if (disposed) return
  display.render(t, idleTime, steamTime, dish, phase !== 'idle', frozenSq, isReduced(), dt)
 }

 function finishPlayback() {
  phase = 'done'
  t = DURATION
  syncUI()
  draw(0)
  announce(DISHES[dish].live)
  if (focusSwapOnDone) {
   focusSwapOnDone = false
   if (!document.activeElement || document.activeElement === document.body) focusEl(btnSwap)
  }
  if (!needsLoop()) halt()
  else schedule()
 }

 function tick(now) {
  raf = 0
  if (disposed || pausedByUser || autoPaused) return
  if (isReduced()) {
   if (phase === 'playing') finishPlayback()
   return
  }
  if (!prevNow) prevNow = now
  const dt = clamp((now - prevNow) / 1000, 0, 0.08)
  prevNow = now

  if (phase === 'idle') {
   idleTime += dt
   // Throttle idle render to ~30fps for low GPU/CPU overhead.
   if (now - lastIdleDraw >= 32) {
    lastIdleDraw = now
    draw(dt)
   }
  } else if (phase === 'playing') {
   t = min(DURATION, t + dt)
   if (t >= 1.55) steamTime += dt
   if (!chairSoundPlayed && t >= 0.20) {
    chairSoundPlayed = true
    playChairSound()
   }
   if (t >= DURATION) {
    finishPlayback()
    return
   }
   draw(dt)
  } else if (phase === 'done') {
   steamTime += dt
   // Throttle gentle done-state steam shimmer to ~24fps.
   if (now - lastIdleDraw >= 40) {
    lastIdleDraw = now
    draw(0)
   }
  }
  schedule()
 }

 function choose(dishId) {
  if (disposed || phase !== 'idle' || !DISHES[dishId]) return false
  const wasDishFocused = document.activeElement === btnPork || document.activeElement === btnCake
  dish = dishId
  frozenSq = squarePosition(isReduced() ? 0.18 : idleTime)
  chairSoundPlayed = false
  pausedByUser = false
  focusSwapOnDone = wasDishFocused
  if (isReduced()) {
   halt()
   finishPlayback()
   return true
  }
  phase = 'playing'
  t = 0
  prevNow = 0
  syncUI()
  draw(0)
  schedule()
  return true
 }

 function reset() {
  if (disposed) return false
  halt()
  phase = 'idle'
  dish = null
  t = 0
  idleTime = 0
  steamTime = 0
  frozenSq = null
  chairSoundPlayed = false
  pausedByUser = false
  syncUI()
  draw(0)
  focusEl(btnPork)
  announce('已回到坐着玩游戏的画面。可以重新选择红烧肉或炒年糕。')
  schedule()
  return true
 }

 function pause(byHidden = false) {
  if (disposed) return false
  if (byHidden) {
   if (autoPaused || pausedByUser) return false
   autoPaused = true
   halt()
   return true
  }
  if (pausedByUser) return false
  pausedByUser = true
  autoPaused = false
  halt()
  return true
 }

 function resume() {
  if (disposed || (!pausedByUser && !autoPaused)) return false
  pausedByUser = false
  autoPaused = false
  lastIdleDraw = 0
  schedule()
  return true
 }

 function close() {
  if (disposed) return
  const onClose = options.onClose
  dispose()
  onClose?.()
 }

 function onClick(e) {
  if (disposed) return
  const btn = e.target.closest('[data-mdo]')
  if (!btn || btn.disabled) return
  const act = btn.dataset.mdo
  if (act === 'pork' || act === 'cake') choose(act)
  else if (act === 'reset') reset()
  else if (act === 'close') close()
 }

 function onKeydown(e) {
  if (e.defaultPrevented || disposed) return
  if (e.key === 'Escape') {
   e.preventDefault()
   e.stopPropagation()
   close()
   return
  }
  if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && (e.target === btnPork || e.target === btnCake)) {
   e.preventDefault()
   focusEl(e.target === btnPork ? btnCake : btnPork)
  }
 }

 listen(outer, 'click', onClick)
 listen(outer, 'keydown', onKeydown)
 listen(document, 'visibilitychange', () => {
  if (document.hidden) pause(true)
  else if (autoPaused) resume()
 })

 if (B.limited?.addEventListener) {
  listen(B.limited, 'change', () => {
   if (disposed) return
   if (isReduced()) {
    halt()
    if (phase === 'playing') finishPlayback()
    else { syncUI(); draw(0) }
   } else {
    syncUI()
    schedule()
   }
  })
 }

 function dispose() {
  if (disposed) return
  disposed = true
  halt()
  handlers.abort()
  display.dispose()
  outer.remove()
  if (active === api) active = null
 }

 const api = { pause: () => pause(false), resume, reset, choose, dispose }
 if (B.test) {
  api.inspect = () => ({
   phase,
   dish,
   t: +t.toFixed(4),
   paused: pausedByUser || autoPaused,
   reduced: isReduced(),
   render: display.is3D() ? '3d' : 'svg',
   chairSoundPlayed,
   live: liveEl.textContent
  })
 }

 syncUI()
 draw(0)
 schedule()
 return api
}

B.Meal = {
 mount(el, options = {}) {
  if (!el?.replaceChildren) throw new TypeError('需要放置童年饭票的容器')
  active?.dispose()
  active = create(el, options)
  return active
 },
 dispose() { active?.dispose() },
 pause() { return active?.pause() ?? false },
 resume() { return active?.resume() ?? false }
}
if (B.test) B.Meal.inspect = () => active?.inspect?.() || null
})()
