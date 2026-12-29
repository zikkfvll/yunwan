/* 北京车间 · VEX 赛车闭环进阶实验组件（完全原创自研仿真，演示用虚构参数）
 * 接口：Bay.Control.mount(el, { onClose, onComplete, onRead })
 * 返回：{ pause, resume, cancelEdit, dispose, inspect? }
 */
(() => {
'use strict'

// ==================== 1. 虚构演示参数与纯控制/物理内核 ====================
const FIELD = { w: 460, h: 320, pad: 24 } // 桌面逻辑坐标（虚构比例：1 单位 ≈ 0.8cm）
const FIXED_DT = 0.01 // 固定 10ms（100Hz）控制节拍，跨帧率结果一致
const MAX_FRAME_DT = 0.1 // 单帧最大累计时间 100ms，防止切屏大跳帧发散
const WHEEL_TRACK = 36 // 虚构轴距（单位）
const MAX_WHEEL_SPD = 195 // 虚构满压轮速（单位/s）
const MOTOR_TAU = 0.075 // 虚构一阶电机响应时间常数（s）
const INTERLOCK_SPD = 72 // 高速机构自动收拢联锁阈值（单位/s）
const TIMEOUT_MS = 1800 // 单段闭环超时保护（ms）

// 演示用虚构默认参数（清晰边界，便于调参观察成功与失败）
const DEFAULTS = Object.freeze({
  kp: 1.55,
  ki: 0.09,
  kd: 6.2,
  maxPower: 82,
  turnThreshold: 36,
  desaturate: true,
  syncCorrect: true,
  interlock: true,
  disturbance: true,
  antiWindup: true
})

const PARAM_BOUNDS = Object.freeze({
  kp: [0, 4.0],
  ki: [0, 0.5],
  kd: [0, 16.0],
  maxPower: [25, 100],
  turnThreshold: [10, 75]
})

const PRESETS = Object.freeze({
  demo: {
    label: '示范成功',
    mode: 'auto',
    target: { x: 358, y: 112 },
    patch: { x: 192, y: 168, w: 76, h: 56 },
    params: { kp: 1.65, ki: 0.08, kd: 6.4, maxPower: 82, desaturate: true, syncCorrect: true, interlock: true, disturbance: true, antiWindup: true }
  },
  fail: {
    label: '干扰跑偏',
    mode: 'auto',
    target: { x: 358, y: 112 },
    patch: { x: 192, y: 168, w: 76, h: 56 },
    params: { kp: 1.65, ki: 0.36, kd: 0.4, maxPower: 92, desaturate: false, syncCorrect: false, interlock: true, disturbance: true, antiWindup: false }
  },
  manual: {
    label: '手动试开',
    mode: 'manual',
    target: { x: 358, y: 112 },
    patch: { x: 192, y: 168, w: 76, h: 56 },
    params: { kp: 1.65, ki: 0.08, kd: 6.4, maxPower: 85, desaturate: true, syncCorrect: true, interlock: true, disturbance: true, antiWindup: true }
  }
})

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v))
const finite = (v, fallback) => (Number.isFinite(v) ? v : fallback)
const sign = (x) => (x > 0 ? 1 : x < 0 ? -1 : 0)
const deg2rad = (d) => (d * Math.PI) / 180
const rad2deg = (r) => (r * 180) / Math.PI
const wrap360 = (a) => ((a % 360) + 360) % 360
const shortestAngle = (targetDeg, currentDeg) => {
  let d = targetDeg - currentDeg
  while (d <= -180) d += 360
  while (d > 180) d -= 360
  return d
}

function clampParams(raw = {}) {
  const out = { ...DEFAULTS }
  for (const key of Object.keys(PARAM_BOUNDS)) {
    const [lo, hi] = PARAM_BOUNDS[key]
    out[key] = clamp(finite(Number(raw[key]), DEFAULTS[key]), lo, hi)
  }
  for (const key of ['desaturate', 'syncCorrect', 'interlock', 'disturbance', 'antiWindup']) {
    if (typeof raw[key] === 'boolean') out[key] = raw[key]
  }
  return out
}

function mixDrive(fwd, rot, desaturate = true) {
  let left = finite(fwd, 0) + finite(rot, 0)
  let right = finite(fwd, 0) - finite(rot, 0)
  let saturated = false
  if (Math.abs(left) > 100 || Math.abs(right) > 100) {
    saturated = true
    if (desaturate) {
      const k = 100 / Math.max(Math.abs(left), Math.abs(right))
      left *= k
      right *= k
    } else {
      left = clamp(left, -100, 100)
      right = clamp(right, -100, 100)
    }
  }
  return { left, right, saturated }
}

class PIDController {
  constructor(opts = {}) {
    this.kp = opts.kp ?? 1
    this.ki = opts.ki ?? 0
    this.kd = opts.kd ?? 0
    this.iMax = opts.iMax ?? 22
    this.iRange = opts.iRange ?? 46
    this.errTol = opts.errTol ?? 3.5
    this.dTol = opts.dTol ?? 0.9
    this.jumpMs = opts.jumpMs ?? 70
    this.reset()
  }
  reset() {
    this.first = true
    this.prevErr = 0
    this.integral = 0
    this.P = 0
    this.I = 0
    this.D = 0
    this.out = 0
    this.settleMs = 0
    this.arrived = false
  }
  update(error, antiWindup = true) {
    const e = finite(error, 0)
    this.P = this.kp * e
    if (this.first) {
      this.first = false
      this.prevErr = e
      this.integral = 0
    }
    const dErr = e - this.prevErr
    this.prevErr = e
    this.D = this.kd * dErr

    if (antiWindup) {
      if (Math.abs(this.P) >= this.iRange) {
        this.integral = 0
      } else {
        this.integral += e
        if (this.ki > 0 && Math.abs(this.integral) * this.ki > this.iMax) {
          this.integral = sign(this.integral) * (this.iMax / this.ki)
        }
      }
      if (sign(this.integral) !== sign(e) || Math.abs(e) <= this.errTol) {
        this.integral = 0
      }
    } else {
      this.integral = clamp(this.integral + e, -420, 420)
    }
    this.I = this.ki * this.integral

    if (Math.abs(e) <= this.errTol && Math.abs(this.D) <= this.dTol) {
      this.settleMs += FIXED_DT * 1000
      if (this.settleMs >= this.jumpMs) this.arrived = true
    } else {
      this.settleMs = 0
    }
    this.out = clamp(this.P + this.I + this.D, -140, 140)
    return this.out
  }
}

function pointInPatch(x, y, patch) {
  return x >= patch.x && x <= patch.x + patch.w && y >= patch.y && y <= patch.y + patch.h
}

function createSimulation(config = {}) {
  const params = clampParams(config.params)
  const mode = config.mode === 'manual' ? 'manual' : 'auto'
  const start = { x: 84, y: 224, heading: 0 } // 0 deg = +X (朝右), 顺时针为正
  const target = {
    x: clamp(finite(config.target?.x, 358), 64, FIELD.w - 48),
    y: clamp(finite(config.target?.y, 112), 48, FIELD.h - 48)
  }
  const patch = config.patch
    ? {
        x: clamp(finite(config.patch.x, 184), 40, FIELD.w - 110),
        y: clamp(finite(config.patch.y, 138), 40, FIELD.h - 100),
        w: clamp(finite(config.patch.w, 78), 44, 120),
        h: clamp(finite(config.patch.h, 66), 44, 110)
      }
    : { x: 184, y: 138, w: 78, h: 66 }

  const dx = target.x - start.x
  const dy = target.y - start.y
  const targetHeading = wrap360(rad2deg(Math.atan2(dy, dx)))

  return {
    mode,
    params,
    start,
    target,
    patch,
    timeMs: 0,
    accumSec: 0,
    phase: 'idle', // idle | turn_coarse | turn_fine | drive_ramp | drive_cruise | drive_pid | grab | done | miss
    outcome: null, // null | 'success' | 'miss' | 'timeout'
    note: mode === 'manual' ? '方向键或下方摇杆驾驶，慢速贴近目标按「抓取」。' : '点「运行」观察从感知估算到双环停车抓取。',
    // Ground-truth pose
    x: start.x,
    y: start.y,
    heading: start.heading,
    vL: 0,
    vR: 0,
    wheelSpinL: 0,
    wheelSpinR: 0,
    // Odometry estimate
    estX: start.x,
    estY: start.y,
    lastEstVx: 0,
    lastEstVy: 0,
    encL: 0,
    encR: 0,
    // Actuators & interlocks
    cmdL: 0,
    cmdR: 0,
    saturated: false,
    armLocked: false,
    armOpen: 0, // 0 收拢, 1 展开抓取
    rollerAngle: 0,
    rollerSpinning: false,
    grabbed: false,
    grabTimerMs: 0,
    slipL: false,
    slipR: false,
    // Control state
    targetHeading,
    stageMs: 0,
    driveStartEncL: 0,
    driveStartEncR: 0,
    driveGoalDist: Math.hypot(dx, dy),
    pidTurn: new PIDController({ kp: 1.85, ki: 0.025, kd: 7.4, errTol: 2.2, dTol: 0.75, jumpMs: 60 }),
    pidDist: new PIDController({ kp: params.kp, ki: params.ki, kd: params.kd, errTol: 4.0, dTol: 0.9, jumpMs: 70 }),
    pidSync: new PIDController({ kp: 1.7, ki: 0.015, kd: 2.8, errTol: 0.8, dTol: 1.2, jumpMs: 50 }),
    manualInput: { fwd: 0, rot: 0, grab: false },
    // Telemetry & Trails
    truePath: [{ x: start.x, y: start.y }],
    estPath: [{ x: start.x, y: start.y }],
    refPath: Array.isArray(config.refPath) ? config.refPath : [],
    chart: [], // { distErr, angErr, cmdL, cmdR }
    maxDrift: 0,
    maxSpeed: 0,
    interlockTriggered: false,
    saturationHits: 0,
    lastDistErr: Math.hypot(dx, dy),
    lastAngErr: shortestAngle(targetHeading, start.heading)
  }
}

function stepFixed(sim) {
  if (sim.phase === 'done' || sim.phase === 'miss') return
  const p = sim.params
  sim.pidDist.kp = p.kp
  sim.pidDist.ki = p.ki
  sim.pidDist.kd = p.kd

  let fwd = 0
  let rot = 0
  let wantGrab = false
  const trueDistToTarget = Math.hypot(sim.target.x - sim.x, sim.target.y - sim.y)

  if (sim.mode === 'manual') {
    if (sim.phase === 'idle') sim.phase = 'drive_cruise'
    fwd = clamp(sim.manualInput.fwd, -1, 1) * p.maxPower
    rot = clamp(sim.manualInput.rot, -1, 1) * Math.min(72, p.maxPower)
    wantGrab = !!sim.manualInput.grab
    sim.lastDistErr = trueDistToTarget
    const dx = sim.target.x - sim.x
    const dy = sim.target.y - sim.y
    sim.lastAngErr = shortestAngle(wrap360(rad2deg(Math.atan2(dy, dx))), sim.heading)
  } else {
    // Auto state machine
    if (sim.phase === 'idle') {
      const d0 = shortestAngle(sim.targetHeading, sim.heading)
      sim.phase = Math.abs(d0) > p.turnThreshold ? 'turn_coarse' : 'turn_fine'
      sim.stageMs = 0
      sim.pidTurn.reset()
    }

    if (sim.phase === 'turn_coarse') {
      const dAng = shortestAngle(sim.targetHeading, sim.heading)
      sim.lastAngErr = dAng
      sim.lastDistErr = sim.driveGoalDist
      if (Math.abs(dAng) > p.turnThreshold) {
        rot = sign(dAng) * Math.min(78, p.maxPower)
      } else {
        sim.phase = 'turn_fine'
        sim.stageMs = 0
        sim.pidTurn.reset()
      }
    } else if (sim.phase === 'turn_fine') {
      const dAng = shortestAngle(sim.targetHeading, sim.heading)
      sim.lastAngErr = dAng
      sim.lastDistErr = sim.driveGoalDist
      const out = sim.pidTurn.update(dAng, p.antiWindup)
      rot = clamp(out, -p.maxPower, p.maxPower)
      sim.stageMs += FIXED_DT * 1000
      if (sim.pidTurn.arrived || sim.stageMs >= TIMEOUT_MS) {
        const dx = sim.target.x - sim.estX
        const dy = sim.target.y - sim.estY
        sim.driveGoalDist = Math.hypot(dx, dy)
        sim.driveStartEncL = sim.encL
        sim.driveStartEncR = sim.encR
        sim.stageMs = 0
        sim.pidDist.reset()
        sim.pidSync.reset()
        sim.phase = 'drive_ramp'
      }
    } else if (sim.phase === 'drive_ramp' || sim.phase === 'drive_cruise' || sim.phase === 'drive_pid') {
      const dL = sim.encL - sim.driveStartEncL
      const dR = sim.encR - sim.driveStartEncR
      const traveled = (dL + dR) / 2
      const rem = sim.driveGoalDist - traveled
      sim.lastDistErr = rem
      const angErr = shortestAngle(sim.targetHeading, sim.heading)
      sim.lastAngErr = angErr
      sim.stageMs += FIXED_DT * 1000

      // Lateral heading / dual-wheel sync correction
      if (p.syncCorrect) {
        const lateralErr = angErr * 1.1 + (dR - dL) * 0.25
        rot = clamp(sim.pidSync.update(lateralErr, true), -48, 48)
      }

      const rampMs = 110
      const decelStart = Math.max(66, p.maxPower * 0.92)
      if (sim.stageMs < rampMs && sim.phase === 'drive_ramp') {
        fwd = sign(rem) * p.maxPower * (sim.stageMs / rampMs)
      } else if (Math.abs(rem) > decelStart && sim.phase !== 'drive_pid') {
        sim.phase = 'drive_cruise'
        fwd = sign(rem) * p.maxPower
      } else {
        if (sim.phase !== 'drive_pid') {
          sim.phase = 'drive_pid'
          sim.stageMs = 0
        }
        const out = sim.pidDist.update(rem, p.antiWindup)
        fwd = clamp(out, -p.maxPower, p.maxPower)
        if (sim.pidDist.arrived || sim.stageMs >= TIMEOUT_MS) {
          fwd = 0
          rot = 0
          sim.phase = 'grab'
          sim.grabTimerMs = 0
        }
      }
    } else if (sim.phase === 'grab') {
      fwd = 0
      rot = 0
      wantGrab = true
      sim.grabTimerMs += FIXED_DT * 1000
      sim.lastDistErr = trueDistToTarget
    }
  }

  // Motor mixing & saturation / desaturation
  const mixed = mixDrive(fwd, rot, p.desaturate)
  sim.cmdL = mixed.left
  sim.cmdR = mixed.right
  sim.saturated = mixed.saturated
  if (mixed.saturated) sim.saturationHits++

  // Plant physics with asymmetric slip disturbance
  const rad = deg2rad(sim.heading)
  const rightX = -Math.sin(rad)
  const rightY = Math.cos(rad)
  const lx = sim.x - rightX * (WHEEL_TRACK / 2)
  const ly = sim.y - rightY * (WHEEL_TRACK / 2)
  const rx = sim.x + rightX * (WHEEL_TRACK / 2)
  const ry = sim.y + rightY * (WHEEL_TRACK / 2)

  sim.slipL = p.disturbance && pointInPatch(lx, ly, sim.patch)
  sim.slipR = p.disturbance && pointInPatch(rx, ry, sim.patch)

  const targetVL = (sim.cmdL / 100) * MAX_WHEEL_SPD
  const targetVR = (sim.cmdR / 100) * MAX_WHEEL_SPD
  // Slight left/right hardware bias (1.03x) so unsynced drive subtly drifts even without slip
  sim.vL += ((targetVL - sim.vL) * FIXED_DT) / MOTOR_TAU
  sim.vR += ((targetVR * 1.03 - sim.vR) * FIXED_DT) / MOTOR_TAU

  const gripL = sim.slipL ? 0.42 : 1.0
  const gripR = sim.slipR ? 0.42 : 1.0
  const groundL = sim.vL * gripL
  const groundR = sim.vR * gripR

  const vTrue = (groundL + groundR) / 2
  const omegaRad = (groundL - groundR) / WHEEL_TRACK // + = clockwise
  sim.maxSpeed = Math.max(sim.maxSpeed, Math.abs(vTrue))

  const midRad = rad + (omegaRad * FIXED_DT) / 2
  sim.heading = wrap360(sim.heading + rad2deg(omegaRad * FIXED_DT))
  sim.x = clamp(sim.x + vTrue * Math.cos(midRad) * FIXED_DT, FIELD.pad, FIELD.w - FIELD.pad)
  sim.y = clamp(sim.y + vTrue * Math.sin(midRad) * FIXED_DT, FIELD.pad, FIELD.h - FIELD.pad)

  sim.wheelSpinL += sim.vL * FIXED_DT
  sim.wheelSpinR += sim.vR * FIXED_DT

  // Sensor & Odometry Estimation:
  // When syncCorrect is ON, IMU + slip-aware fusion suppresses wheel-spin over-counting (small residual drift);
  // When syncCorrect is OFF, raw drive encoders over-count during slip, visibly separating estPath from truePath.
  const slipBias = p.syncCorrect ? 0.14 : 0.92
  const encVelL = groundL + (sim.vL * 1.15 - groundL) * (sim.slipL ? slipBias : 0.0)
  const encVelR = groundR + (sim.vR * 1.15 - groundR) * (sim.slipR ? slipBias : 0.0)
  sim.encL += encVelL * FIXED_DT
  sim.encR += encVelR * FIXED_DT

  const estSpeed = (encVelL + encVelR) / 2
  const estRad = deg2rad(sim.heading)
  const estVx = estSpeed * Math.cos(estRad)
  const estVy = estSpeed * Math.sin(estRad)
  sim.estX += ((estVx + sim.lastEstVx) * FIXED_DT) / 2
  sim.estY += ((estVy + sim.lastEstVy) * FIXED_DT) / 2
  sim.lastEstVx = estVx
  sim.lastEstVy = estVy

  // In auto drive with syncCorrect ON, continuously steer toward target bearing from estimated pose
  if (sim.mode === 'auto' && p.syncCorrect && (sim.phase === 'drive_cruise' || sim.phase === 'drive_pid')) {
    const remDx = sim.target.x - sim.estX
    const remDy = sim.target.y - sim.estY
    if (Math.hypot(remDx, remDy) > 18) {
      sim.targetHeading = wrap360(rad2deg(Math.atan2(remDy, remDx)))
    }
  }

  const drift = Math.hypot(sim.x - sim.estX, sim.y - sim.estY)
  if (drift > sim.maxDrift) sim.maxDrift = drift

  // Mechanism Interlock: high-speed auto-retract arm & inhibit roller
  const speedAbs = Math.abs(vTrue)
  sim.armLocked = p.interlock && speedAbs > INTERLOCK_SPD
  if (sim.armLocked) sim.interlockTriggered = true

  if (sim.armLocked) {
    sim.armOpen = Math.max(0, sim.armOpen - 0.14)
    sim.rollerSpinning = false
  } else if (wantGrab) {
    sim.armOpen = Math.min(1, sim.armOpen + 0.08)
    sim.rollerSpinning = true
    sim.rollerAngle = (sim.rollerAngle + 28) % 360
  } else {
    sim.armOpen = Math.max(0, sim.armOpen - 0.08)
    sim.rollerSpinning = false
  }

  // Grab evaluation
  const finalDist = Math.hypot(sim.target.x - sim.x, sim.target.y - sim.y)
  if (sim.mode === 'manual' && wantGrab && !sim.armLocked && finalDist <= 28 && speedAbs < 30) {
    sim.grabbed = true
    sim.phase = 'done'
    sim.outcome = 'success'
    sim.note = '手动平稳停靠并抓取成功，机构联锁全程未误触发。'
  } else if (sim.mode === 'auto' && sim.phase === 'grab' && sim.grabTimerMs >= 520) {
    if (finalDist <= 24) {
      sim.grabbed = true
      sim.phase = 'done'
      sim.outcome = 'success'
      sim.note = '到位驻车，滚筒抓取成功。可展开曲线或切换「干扰跑偏」对比轨迹。'
    } else {
      sim.grabbed = false
      sim.phase = 'miss'
      sim.outcome = 'miss'
      sim.note = `终点偏离标靶 ${finalDist.toFixed(0)} 单位，抓取脱靶。试试打开「纠偏」与「限幅」重跑对比。`
    }
  }

  sim.timeMs += FIXED_DT * 1000

  // Record path & compact chart at 20ms stride
  if (Math.round(sim.timeMs) % 20 === 0 || sim.phase === 'done' || sim.phase === 'miss') {
    sim.truePath.push({ x: sim.x, y: sim.y })
    sim.estPath.push({ x: sim.estX, y: sim.estY })
    if (sim.truePath.length > 420) sim.truePath.shift()
    if (sim.estPath.length > 420) sim.estPath.shift()
    sim.chart.push({
      distErr: clamp(sim.lastDistErr, -280, 280),
      angErr: clamp(sim.lastAngErr, -180, 180),
      cmdL: sim.cmdL,
      cmdR: sim.cmdR
    })
    if (sim.chart.length > 160) sim.chart.shift()
  }
}

function stepSimulation(sim, deltaSec) {
  const dt = clamp(finite(deltaSec, 0), 0, MAX_FRAME_DT)
  sim.accumSec += dt
  let steps = 0
  while (sim.accumSec >= FIXED_DT - 1e-9 && steps < 12) {
    sim.accumSec = Math.max(0, sim.accumSec - FIXED_DT)
    stepFixed(sim)
    steps++
    if (sim.phase === 'done' || sim.phase === 'miss') {
      sim.accumSec = 0
      break
    }
  }
  return steps
}

function summarizeRun(sim) {
  const err = Math.hypot(sim.target.x - sim.x, sim.target.y - sim.y)
  const drift = Math.hypot(sim.x - sim.estX, sim.y - sim.estY)
  return {
    phase: sim.phase,
    outcome: sim.outcome,
    timeMs: Math.round(sim.timeMs),
    finalError: Number(err.toFixed(1)),
    odomDrift: Number(drift.toFixed(1)),
    maxDrift: Number(sim.maxDrift.toFixed(1)),
    interlockTriggered: sim.interlockTriggered,
    saturationHits: sim.saturationHits,
    grabbed: sim.grabbed
  }
}

function classifyWidth(width) {
  const w = finite(width, 640)
  if (w < 540) return 'compact'
  if (w < 720) return 'drawer'
  return 'wide'
}

// ==================== 2. 轻量合成听觉反馈（零依赖、可静音） ====================
function createAudio(bayRef, isReduced) {
  let ctx = null
  let muted = false
  function beep(freq, dur, gain = 0.035, type = 'triangle', freqEnd = freq) {
    if (muted || isReduced()) return
    const bayFx = bayRef?.Audio?.fx
    if (bayFx) {
      if (freq > 600) { bayFx('stamp'); return }
      if (freq < 240) { bayFx('paper'); return }
      bayFx('click'); return
    }
    const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext)
    if (!AC) return
    try {
      if (!ctx) ctx = new AC()
      if (ctx.state === 'suspended') ctx.resume?.().catch(() => {})
      const now = ctx.currentTime
      const osc = ctx.createOscillator()
      const g = ctx.createGain()
      osc.type = type
      osc.frequency.setValueAtTime(freq, now)
      if (freqEnd !== freq) osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + dur)
      g.gain.setValueAtTime(gain, now)
      g.gain.exponentialRampToValueAtTime(0.0005, now + dur)
      osc.connect(g)
      g.connect(ctx.destination)
      osc.start(now)
      osc.stop(now + dur + 0.01)
    } catch {}
  }
  return {
    get muted() { return muted },
    toggle() { muted = !muted; return !muted },
    click() { beep(440, 0.045, 0.028, 'triangle', 520) },
    lock() { beep(310, 0.06, 0.024, 'sine', 240) },
    grab() { beep(520, 0.09, 0.035, 'triangle', 740) },
    success() {
      beep(523, 0.09, 0.035, 'triangle', 659)
      if (!muted && !isReduced() && !bayRef?.Audio?.fx) {
        setTimeout(() => beep(784, 0.14, 0.032, 'triangle', 880), 85)
      }
    },
    miss() { beep(220, 0.14, 0.035, 'sawtooth', 150) },
    dispose() {
      try { ctx?.close?.() } catch {}
      ctx = null
    }
  }
}

// ==================== 3. SVG 图标与界面模板 ====================
const ICONS = {
  play: 'M7 4l13 8-13 8z',
  pause: 'M8 5v14M16 5v14',
  replay: 'M4 12a8 8 0 1 0 2-5M4 3v6h6',
  reset: 'M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5',
  close: 'M6 6l12 12M18 6L6 18',
  soundOn: 'M4 9v6h4l5 4V5L8 9H4zm12.5-1.5a5 5 0 0 1 0 9',
  soundOff: 'M4 9v6h4l5 4V5L8 9H4zm11 2l5 5m0-5l-5 5',
  check: 'M4 12l5 5L20 6',
  warn: 'M12 4l9 15H3zM12 10v3.5M12 16.5h.1',
  info: 'M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16zm0-11h.1M12 12v4'
}
const ico = (k) => `<svg class="ct-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[k]}"/></svg>`

function arenaSVG() {
  const tiles = []
  const cols = 6, rows = 4
  const cw = (FIELD.w - 32) / cols
  const ch = (FIELD.h - 32) / rows
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const fill = (r + c) % 2 ? '#27675b' : '#307264'
      tiles.push(`<rect x="${(16 + c * cw).toFixed(1)}" y="${(16 + r * ch).toFixed(1)}" width="${cw.toFixed(1)}" height="${ch.toFixed(1)}" fill="${fill}"/>`)
    }
  }
  return `
<svg class="ct-svg" viewBox="0 0 ${FIELD.w} ${FIELD.h}" role="img" aria-label="赛车闭环实验赛台">
  <rect x="6" y="6" width="${FIELD.w - 12}" height="${FIELD.h - 12}" rx="12" fill="#173e35"/>
  <g stroke="#21584d" stroke-width="1">${tiles.join('')}</g>
  <rect x="16" y="16" width="${FIELD.w - 32}" height="${FIELD.h - 32}" rx="4" fill="none" stroke="#d8b265" stroke-width="2"/>

  <!-- 干扰带（单侧低摩擦） -->
  <g class="ct-patch" transform="translate(192 168)">
    <rect class="ct-patch-bg" x="0" y="0" width="76" height="56" rx="6" fill="#c34d2c36" stroke="#f09266" stroke-width="1.8" stroke-dasharray="5 4"/>
    <path class="ct-patch-hatch" d="M8 48l16-16m10 16l30-30m-6 30l12-12" stroke="#f5b78966" stroke-width="2"/>
    <text class="ct-patch-lbl" x="38" y="32" text-anchor="middle" fill="#ffdfc2" font-size="11.5" font-weight="700">干扰带</text>
  </g>

  <!-- 理想连线与三次轨迹对比 -->
  <line class="ct-ideal" x1="84" y1="224" x2="358" y2="112" stroke="#fff7dc44" stroke-width="1.5" stroke-dasharray="4 5"/>
  <path class="ct-ref-path" fill="none" stroke="#a6d6c388" stroke-width="2.4" stroke-dasharray="3 4"/>
  <path class="ct-est-path" fill="none" stroke="#f08054" stroke-width="2.3" stroke-dasharray="6 4"/>
  <path class="ct-true-path" fill="none" stroke="#ffe9a4" stroke-width="3.2"/>

  <!-- 标靶与待抓取方块（可拖拽改点） -->
  <g class="ct-target" transform="translate(358 112)" style="cursor:grab">
    <circle class="ct-beacon-ring" r="22" fill="none" stroke="#ffe49e" stroke-width="1.8"/>
    <circle r="15" fill="#17473c99" stroke="#f6ce78" stroke-width="2"/>
    <rect class="ct-cube" x="-8" y="-8" width="16" height="16" rx="3" fill="#e76942" stroke="#fff4d6" stroke-width="1.8"/>
    <text y="-22" text-anchor="middle" fill="#fff4d2" font-size="11" font-weight="700">标靶</text>
  </g>

  <!-- 估算位姿虚影 -->
  <g class="ct-ghost" transform="translate(84 224)">
    <rect x="-19" y="-17" width="38" height="34" rx="5" fill="none" stroke="#f08054aa" stroke-width="1.6" stroke-dasharray="3 3"/>
  </g>

  <!-- 俯视赛车：四轮 + 左右动力条 + 奶油橘车身 + 车头方向 + 滚筒与机械臂 -->
  <g class="ct-car" transform="translate(84 224)">
    <!-- 四个轮子（带滚动花纹） -->
    <g class="ct-wheels" fill="#142925" stroke="#2c4b44" stroke-width="1">
      <rect x="-17" y="-22" width="14" height="7" rx="2"/>
      <rect x="3" y="-22" width="14" height="7" rx="2"/>
      <rect x="-17" y="15" width="14" height="7" rx="2"/>
      <rect x="3" y="15" width="14" height="7" rx="2"/>
      <line class="ct-tread-l" x1="-14" y1="-18.5" x2="14" y2="-18.5" stroke="#85a89d" stroke-width="2" stroke-dasharray="3 4"/>
      <line class="ct-tread-r" x1="-14" y1="18.5" x2="14" y2="18.5" stroke="#85a89d" stroke-width="2" stroke-dasharray="3 4"/>
    </g>
    <!-- 左右电机限幅输出指示条 -->
    <rect x="-16" y="-27" width="32" height="3" rx="1.5" fill="#0d221e"/>
    <rect class="ct-bar-l" x="0" y="-27" width="0" height="3" rx="1.5" fill="#7be2d1"/>
    <rect x="-16" y="24" width="32" height="3" rx="1.5" fill="#0d221e"/>
    <rect class="ct-bar-r" x="0" y="24" width="0" height="3" rx="1.5" fill="#f6c768"/>

    <!-- 主底盘与方向车头 -->
    <rect x="-21" y="-16" width="42" height="32" rx="6" fill="#fff0ce" stroke="#16493e" stroke-width="2.2"/>
    <rect x="-18" y="-13" width="36" height="26" rx="4" fill="none" stroke="#c34d2c" stroke-width="1.6"/>
    <!-- 车头方向三角 -->
    <path d="M-7 -8 L10 0 L-7 8 Z" fill="#c34d2c"/>
    <!-- 中控核心与高速联锁锁标 -->
    <circle cx="-11" cy="0" r="4.2" fill="#16493e"/>
    <circle class="ct-lock-dot" cx="-11" cy="0" r="2.2" fill="#7be2d1"/>

    <!-- 前置机械臂 + 吸取滚筒 -->
    <g class="ct-arm">
      <path class="ct-arm-l" d="M18 -13 L29 -13" stroke="#d8b265" stroke-width="3.6"/>
      <path class="ct-arm-r" d="M18 13 L29 13" stroke="#d8b265" stroke-width="3.6"/>
      <rect class="ct-roller" x="26" y="-11" width="5.5" height="22" rx="2.5" fill="#21796f" stroke="#fff4d6" stroke-width="1.2"/>
      <line class="ct-roller-spoke" x1="28.7" y1="-9" x2="28.7" y2="9" stroke="#ffe9a4" stroke-width="1.6" stroke-dasharray="3 3"/>
      <!-- 抓到后的方块 -->
      <rect class="ct-held" x="29" y="-6.5" width="13" height="13" rx="2.5" fill="#e76942" stroke="#fff4d6" stroke-width="1.6" style="display:none"/>
    </g>
  </g>
</svg>`
}

function panelHTML() {
  return `
<div class="ct-head">
  <div class="ct-title-group">
    <h3>整车控制台</h3>
    <span class="ct-tag">演示用虚构参数</span>
  </div>
  <div class="ct-head-acts">
    <button type="button" class="ct-plain" data-act="sound" aria-pressed="true" aria-label="声音开关">${ico('soundOn')}<span>音效</span></button>
    <button type="button" class="ct-plain" data-act="close" aria-label="收起实验台">${ico('close')}<span>收起</span></button>
  </div>
</div>

<div class="ct-book">
  <div class="ct-stage-col">
    <div class="ct-arena">
      ${arenaSVG()}
      <span class="ct-drag-hint">可拖标靶改点 · 实线真实 / 虚线估算</span>
      <span class="ct-edit-banner" hidden>拖拽改点中 · Esc 取消</span>
    </div>

    <div class="ct-pipe" role="list" aria-label="控制链路阶段">
      <span class="ct-step" role="listitem" data-pipe="mode">1 模式</span>
      <span class="ct-step" role="listitem" data-pipe="sense">2 估算</span>
      <span class="ct-step" role="listitem" data-pipe="loop">3 双环</span>
      <span class="ct-step" role="listitem" data-pipe="limit">4 限幅</span>
      <span class="ct-step" role="listitem" data-pipe="lock">5 联锁</span>
      <span class="ct-step" role="listitem" data-pipe="grab">6 抓取</span>
    </div>

    <div class="ct-note" role="status" aria-atomic="true">${ico('info')}<span class="ct-note-txt"></span></div>
  </div>

  <div class="ct-side-col">
    <div class="ct-seg" role="group" aria-label="场景与模式">
      <button type="button" class="ct-key ct-on" data-act="preset" data-preset="demo">示范成功</button>
      <button type="button" class="ct-key" data-act="preset" data-preset="fail">干扰跑偏</button>
      <button type="button" class="ct-key" data-act="preset" data-preset="manual">手动试开</button>
    </div>

    <div class="ct-transport">
      <button type="button" class="ct-key ct-solid" data-act="toggleRun">${ico('play')}<span>运行</span></button>
      <button type="button" class="ct-key" data-act="replay">${ico('replay')}<span>回放对比</span></button>
      <button type="button" class="ct-key" data-act="reset">${ico('reset')}<span>重置</span></button>
    </div>

    <div class="ct-quick">
      <button type="button" class="ct-key ct-on" data-act="toggleSync" aria-pressed="true">纠偏：开</button>
      <button type="button" class="ct-key ct-warn-on" data-act="toggleDist" aria-pressed="true">干扰：开</button>
    </div>

    <div class="ct-pad" hidden aria-label="手动驾驶触控键">
      <span></span>
      <button type="button" class="ct-key" data-pad="fwd">前进 W</button>
      <span></span>
      <button type="button" class="ct-key" data-pad="left">左转 A</button>
      <button type="button" class="ct-key ct-accent" data-pad="grab">抓取 G</button>
      <button type="button" class="ct-key" data-pad="right">右转 D</button>
      <span></span>
      <button type="button" class="ct-key" data-pad="back">后退 S</button>
      <span></span>
      <span class="ct-pad-hint">方向键 / WASD 驾驶，低速靠近标靶按 G 抓取</span>
    </div>

    <details class="ct-fold ct-fold-read">
      <summary>工程读数与曲线</summary>
      <div class="ct-fold-body">
        <div class="ct-metrics">
          <div class="ct-metric"><span>真实偏差 / 估算漂移</span><strong class="ct-m-err">0 / 0</strong></div>
          <div class="ct-metric"><span>航向 / 耗时</span><strong class="ct-m-head">0° · 0ms</strong></div>
          <div class="ct-metric"><span>左右限幅输出</span><strong class="ct-m-out">0% / 0%</strong></div>
          <div class="ct-metric"><span>机构联锁状态</span><strong class="ct-m-lock">就绪</strong></div>
        </div>
        <div class="ct-chart-box">
          <div class="ct-chart-cap">
            <span>误差收敛（墨绿距 / 橘角）</span>
            <span>左右轮出力（青 / 金）</span>
          </div>
          <svg class="ct-chart" viewBox="0 0 280 94" aria-hidden="true">
            <line x1="0" y1="24" x2="280" y2="24" stroke="#dce1d2" stroke-width="1"/>
            <line x1="0" y1="70" x2="280" y2="70" stroke="#dce1d2" stroke-width="1"/>
            <line x1="0" y1="47" x2="280" y2="47" stroke="#c34d2c44" stroke-width="1" stroke-dasharray="3 3"/>
            <path class="ct-ch-dist" fill="none" stroke="#16493e" stroke-width="1.8"/>
            <path class="ct-ch-ang" fill="none" stroke="#c34d2c" stroke-width="1.5"/>
            <path class="ct-ch-l" fill="none" stroke="#21796f" stroke-width="1.5"/>
            <path class="ct-ch-r" fill="none" stroke="#bd8d39" stroke-width="1.5"/>
          </svg>
        </div>
      </div>
    </details>

    <details class="ct-fold ct-fold-tune">
      <summary>进阶调参与标定复盘</summary>
      <div class="ct-fold-body">
        <div class="ct-sliders">
          <div class="ct-sl-row">
            <label for="ct-kp">比例 Kp</label>
            <input id="ct-kp" type="range" min="0" max="4" step="0.05" value="1.55" data-param="kp"/>
            <output data-out="kp">1.55</output>
          </div>
          <div class="ct-sl-row">
            <label for="ct-ki">积分 Ki</label>
            <input id="ct-ki" type="range" min="0" max="0.5" step="0.01" value="0.09" data-param="ki"/>
            <output data-out="ki">0.09</output>
          </div>
          <div class="ct-sl-row">
            <label for="ct-kd">微分 Kd</label>
            <input id="ct-kd" type="range" min="0" max="16" step="0.2" value="6.2" data-param="kd"/>
            <output data-out="kd">6.2</output>
          </div>
        </div>
        <div class="ct-toggles">
          <button type="button" class="ct-key ct-on" data-act="toggleDesat" aria-pressed="true">等比例限幅：开</button>
          <button type="button" class="ct-key ct-on" data-act="toggleLock" aria-pressed="true">高速联锁：开</button>
        </div>
        <div class="ct-review">
          <span class="ct-review-txt">我们把整条控制链放进桌面沙盒，运行后可点此复盘标定。</span>
          <button type="button" class="ct-key" data-act="calibrate">一键标定归位</button>
        </div>
        <div class="ct-disclaimer">以上均为演示用虚构参数，仅用于直观体验闭环控制链路。</div>
      </div>
    </details>
  </div>
</div>

<div class="ct-foot">
  <span>我们整理的桌面闭环演示 · 演示用虚构参数</span>
  <span class="ct-foot-tip">Space 启停 · R 重置 · Esc 取消</span>
</div>
<span class="ct-live" role="status" aria-atomic="true"></span>`
}

// ==================== 4. 组件挂载与完整生命周期 ====================
function createMount(el, options = {}, bayRef = null) {
  const outer = document.createElement('section')
  outer.className = 'ctrl-bench'
  outer.tabIndex = -1
  outer.setAttribute('aria-label', '赛车闭环进阶实验台')
  outer.innerHTML = panelHTML()
  el.replaceChildren(outer)

  const $ = (sel) => outer.querySelector(sel)
  const $$ = (sel) => Array.from(outer.querySelectorAll(sel))
  const ac = new AbortController()
  const on = (obj, evt, fn, opts) => obj.addEventListener(evt, fn, { signal: ac.signal, ...opts })

  const reducedQuery = typeof window !== 'undefined' ? window.matchMedia?.('(prefers-reduced-motion: reduce)') : null
  const isReduced = () => Boolean(bayRef?.settings?.reduced ?? reducedQuery?.matches)
  const audio = createAudio(bayRef, isReduced)

  let presetKey = 'demo'
  let sim = createSimulation({
    mode: PRESETS.demo.mode,
    target: PRESETS.demo.target,
    patch: PRESETS.demo.patch,
    params: PRESETS.demo.params
  })
  let lastSavedPath = []
  let running = false
  let paused = false
  let autoPaused = false
  let rafId = 0
  let lastTs = 0
  let disposed = false
  let prevLocked = false
  let dragState = null // { pointerId, origTarget }
  const keysHeld = new Set()
  const padHeld = new Set()

  const nodes = {
    arena: $('.ct-arena'),
    svg: $('.ct-svg'),
    editBanner: $('.ct-edit-banner'),
    patchGroup: $('.ct-patch'),
    patchBg: $('.ct-patch-bg'),
    patchLbl: $('.ct-patch-lbl'),
    ideal: $('.ct-ideal'),
    refPath: $('.ct-ref-path'),
    estPath: $('.ct-est-path'),
    truePath: $('.ct-true-path'),
    target: $('.ct-target'),
    cube: $('.ct-cube'),
    ghost: $('.ct-ghost'),
    car: $('.ct-car'),
    treadL: $('.ct-tread-l'),
    treadR: $('.ct-tread-r'),
    barL: $('.ct-bar-l'),
    barR: $('.ct-bar-r'),
    lockDot: $('.ct-lock-dot'),
    armL: $('.ct-arm-l'),
    armR: $('.ct-arm-r'),
    roller: $('.ct-roller'),
    rollerSpoke: $('.ct-roller-spoke'),
    held: $('.ct-held'),
    note: $('.ct-note'),
    noteTxt: $('.ct-note-txt'),
    live: $('.ct-live'),
    pad: $('.ct-pad'),
    foldRead: $('.ct-fold-read'),
    foldTune: $('.ct-fold-tune'),
    mErr: $('.ct-m-err'),
    mHead: $('.ct-m-head'),
    mOut: $('.ct-m-out'),
    mLock: $('.ct-m-lock'),
    chDist: $('.ct-ch-dist'),
    chAng: $('.ct-ch-ang'),
    chL: $('.ct-ch-l'),
    chR: $('.ct-ch-r'),
    reviewTxt: $('.ct-review-txt'),
    btnRun: $('[data-act="toggleRun"]'),
    btnSound: $('[data-act="sound"]'),
    btnSync: $('[data-act="toggleSync"]'),
    btnDist: $('[data-act="toggleDist"]'),
    btnDesat: $('[data-act="toggleDesat"]'),
    btnLock: $('[data-act="toggleLock"]'),
    pipes: $$('[data-pipe]'),
    presets: $$('[data-preset]'),
    sliders: $$('[data-param]')
  }

  function announce(msg) {
    if (nodes.live) nodes.live.textContent = msg
  }

  function updateLayout() {
    const w = el.clientWidth || outer.clientWidth || 640
    outer.dataset.layout = classifyWidth(w)
    outer.dataset.reduced = String(isReduced())
  }

  function toPathD(pts) {
    if (!pts || pts.length < 2) return ''
    let d = `M${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`
    for (let i = 1; i < pts.length; i++) {
      d += `L${pts[i].x.toFixed(1)} ${pts[i].y.toFixed(1)}`
    }
    return d
  }

  function renderChart() {
    const data = sim.chart
    if (!data.length) {
      nodes.chDist.setAttribute('d', '')
      nodes.chAng.setAttribute('d', '')
      nodes.chL.setAttribute('d', '')
      nodes.chR.setAttribute('d', '')
      return
    }
    const n = data.length
    const dx = 280 / Math.max(n - 1, 1)
    const build = (fn, mid, amp, scale) => {
      let s = ''
      for (let i = 0; i < n; i++) {
        const y = mid - clamp(fn(data[i]) / scale, -1, 1) * amp
        s += (i === 0 ? 'M' : 'L') + (i * dx).toFixed(1) + ' ' + y.toFixed(1)
      }
      return s
    }
    nodes.chDist.setAttribute('d', build((p) => p.distErr, 24, 19, 260))
    nodes.chAng.setAttribute('d', build((p) => p.angErr, 24, 19, 180))
    nodes.chL.setAttribute('d', build((p) => p.cmdL, 70, 19, 105))
    nodes.chR.setAttribute('d', build((p) => p.cmdR, 70, 19, 105))
  }

  function renderPipes() {
    const ph = sim.phase
    const states = {
      mode: 'done',
      sense: ph === 'idle' ? '' : 'done',
      loop: ph.startsWith('turn_') || ph.startsWith('drive_') ? 'active' : ph === 'grab' || ph === 'done' || ph === 'miss' ? 'done' : '',
      limit: sim.saturated ? 'warn' : ph.startsWith('drive_') || ph.startsWith('turn_') ? 'done' : '',
      lock: sim.armLocked ? 'warn' : sim.interlockTriggered ? 'done' : '',
      grab: ph === 'grab' ? 'active' : ph === 'done' ? 'done' : ph === 'miss' ? 'warn' : ''
    }
    if (sim.mode === 'manual' && ph !== 'done') states.mode = 'active'
    if (ph === 'idle') states.mode = 'active'
    for (const elStep of nodes.pipes) {
      elStep.dataset.state = states[elStep.dataset.pipe] || ''
    }
  }

  function render() {
    if (disposed) return
    // Field & disturbance
    nodes.patchGroup.style.display = sim.params.disturbance ? '' : 'none'
    nodes.patchGroup.setAttribute('transform', `translate(${sim.patch.x} ${sim.patch.y})`)
    nodes.patchBg.setAttribute('width', sim.patch.w)
    nodes.patchBg.setAttribute('height', sim.patch.h)
    nodes.patchLbl.setAttribute('x', sim.patch.w / 2)
    nodes.patchLbl.setAttribute('y', sim.patch.h / 2 + 4)

    nodes.ideal.setAttribute('x1', sim.start.x)
    nodes.ideal.setAttribute('y1', sim.start.y)
    nodes.ideal.setAttribute('x2', sim.target.x)
    nodes.ideal.setAttribute('y2', sim.target.y)

    nodes.refPath.setAttribute('d', toPathD(sim.refPath))
    nodes.estPath.setAttribute('d', toPathD(sim.estPath))
    nodes.truePath.setAttribute('d', toPathD(sim.truePath))

    nodes.target.setAttribute('transform', `translate(${sim.target.x.toFixed(1)} ${sim.target.y.toFixed(1)})`)
    nodes.cube.style.display = sim.grabbed ? 'none' : ''

    nodes.ghost.setAttribute('transform', `translate(${sim.estX.toFixed(1)} ${sim.estY.toFixed(1)}) rotate(${sim.heading.toFixed(1)})`)
    nodes.car.setAttribute('transform', `translate(${sim.x.toFixed(1)} ${sim.y.toFixed(1)}) rotate(${sim.heading.toFixed(1)})`)

    // Wheels tread & power bars
    nodes.treadL.setAttribute('stroke-dashoffset', String((-sim.wheelSpinL * 0.45).toFixed(1)))
    nodes.treadR.setAttribute('stroke-dashoffset', String((-sim.wheelSpinR * 0.45).toFixed(1)))
    const setBar = (node, pct) => {
      const len = (Math.abs(clamp(pct, -100, 100)) / 100) * 16
      node.setAttribute('x', pct >= 0 ? '0' : String((-len).toFixed(1)))
      node.setAttribute('width', len.toFixed(1))
      node.setAttribute('fill', Math.abs(pct) >= 99 ? '#f08054' : pct >= 0 ? '#7be2d1' : '#f6c768')
    }
    setBar(nodes.barL, sim.cmdL)
    setBar(nodes.barR, sim.cmdR)

    // Arm extension & roller spin & interlock color
    const reach = 25 + sim.armOpen * 9
    const jawY = 13 - sim.armOpen * 3.5
    nodes.armL.setAttribute('d', `M18 -13 L${reach.toFixed(1)} ${(-jawY).toFixed(1)}`)
    nodes.armR.setAttribute('d', `M18 13 L${reach.toFixed(1)} ${jawY.toFixed(1)}`)
    nodes.roller.setAttribute('x', (reach - 3).toFixed(1))
    nodes.rollerSpoke.setAttribute('x1', (reach - 0.3).toFixed(1))
    nodes.rollerSpoke.setAttribute('x2', (reach - 0.3).toFixed(1))
    nodes.rollerSpoke.setAttribute('stroke-dashoffset', String((sim.rollerAngle * 0.18).toFixed(1)))
    nodes.lockDot.setAttribute('fill', sim.armLocked ? '#f08054' : '#7be2d1')
    nodes.held.style.display = sim.grabbed ? '' : 'none'

    // Status note
    const kind = sim.outcome === 'success' ? 'ok' : sim.outcome === 'miss' || sim.armLocked ? 'warn' : ''
    nodes.note.dataset.kind = kind
    const noteIco = nodes.note.querySelector('.ct-ico')
    if (noteIco) noteIco.innerHTML = `<path d="${ICONS[kind === 'ok' ? 'check' : kind === 'warn' ? 'warn' : 'info']}"/>`
    const liveMsg = sim.armLocked && running
      ? '高速行驶中，机构联锁已自动收拢机械臂防撞。'
      : sim.note
    nodes.noteTxt.textContent = liveMsg

    // Controls state
    nodes.btnRun.innerHTML = running ? `${ico('pause')}<span>暂停</span>` : `${ico('play')}<span>${paused ? '继续' : '运行'}</span>`
    nodes.pad.hidden = sim.mode !== 'manual'

    for (const b of nodes.presets) {
      b.classList.toggle('ct-on', b.dataset.preset === presetKey)
    }

    nodes.btnSync.setAttribute('aria-pressed', String(sim.params.syncCorrect))
    nodes.btnSync.classList.toggle('ct-on', sim.params.syncCorrect)
    nodes.btnSync.textContent = `纠偏：${sim.params.syncCorrect ? '开' : '关'}`

    nodes.btnDist.setAttribute('aria-pressed', String(sim.params.disturbance))
    nodes.btnDist.classList.toggle('ct-warn-on', sim.params.disturbance)
    nodes.btnDist.textContent = `干扰：${sim.params.disturbance ? '开' : '关'}`

    nodes.btnDesat.setAttribute('aria-pressed', String(sim.params.desaturate))
    nodes.btnDesat.classList.toggle('ct-on', sim.params.desaturate)
    nodes.btnDesat.textContent = `等比例限幅：${sim.params.desaturate ? '开' : '关'}`

    nodes.btnLock.setAttribute('aria-pressed', String(sim.params.interlock))
    nodes.btnLock.classList.toggle('ct-on', sim.params.interlock)
    nodes.btnLock.textContent = `高速联锁：${sim.params.interlock ? '开' : '关'}`

    for (const sl of nodes.sliders) {
      const k = sl.dataset.param
      sl.value = String(sim.params[k])
      const out = outer.querySelector(`[data-out="${k}"]`)
      if (out) out.textContent = Number(sim.params[k]).toFixed(k === 'kd' ? 1 : 2)
    }

    // Metrics
    const summary = summarizeRun(sim)
    nodes.mErr.textContent = `${summary.finalError} / ${summary.odomDrift}`
    nodes.mHead.textContent = `${sim.heading.toFixed(0)}° · ${summary.timeMs}ms`
    nodes.mOut.textContent = `${Math.round(sim.cmdL)}% / ${Math.round(sim.cmdR)}%`
    nodes.mLock.textContent = sim.armLocked ? '高速锁定' : sim.grabbed ? '已抓取' : '待命解锁'
    if (sim.outcome) {
      nodes.reviewTxt.textContent = sim.outcome === 'success'
        ? `本次用时 ${summary.timeMs}ms，终点偏差 ${summary.finalError}，最大估算漂移 ${summary.maxDrift}。`
        : `本次脱靶 ${summary.finalError}，限幅触发 ${summary.saturationHits} 次；点「一键标定归位」恢复推荐参数对比。`
    }

    renderPipes()
    renderChart()
  }

  function syncManualInput() {
    let fwd = 0, rot = 0
    if (keysHeld.has('ArrowUp') || keysHeld.has('KeyW') || padHeld.has('fwd')) fwd += 1
    if (keysHeld.has('ArrowDown') || keysHeld.has('KeyS') || padHeld.has('back')) fwd -= 1
    if (keysHeld.has('ArrowLeft') || keysHeld.has('KeyA') || padHeld.has('left')) rot -= 1
    if (keysHeld.has('ArrowRight') || keysHeld.has('KeyD') || padHeld.has('right')) rot += 1
    sim.manualInput.fwd = fwd
    sim.manualInput.rot = rot
    sim.manualInput.grab = keysHeld.has('KeyG') || padHeld.has('grab')
  }

  function haltRaf() {
    if (rafId && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(rafId)
    rafId = 0
    lastTs = 0
  }

  function tick(now) {
    rafId = 0
    if (disposed || !running) return
    if (!lastTs) lastTs = now
    const rawDt = Math.max(0, (now - lastTs) / 1000)
    lastTs = now
    syncManualInput()
    const prevOutcome = sim.outcome
    stepSimulation(sim, rawDt)
    if (sim.armLocked && !prevLocked) audio.lock()
    prevLocked = sim.armLocked
    if (!prevOutcome && sim.outcome) {
      running = false
      paused = false
      lastSavedPath = sim.truePath.slice()
      if (sim.outcome === 'success') {
        audio.success()
        options.onComplete?.(summarizeRun(sim))
      } else {
        audio.miss()
      }
    }
    render()
    if (running && !disposed && typeof requestAnimationFrame === 'function') {
      rafId = requestAnimationFrame(tick)
    }
  }

  function startRun() {
    if (disposed) return false
    if (sim.phase === 'done' || sim.phase === 'miss') {
      resetRun(true)
      return true
    }
    running = true
    paused = false
    autoPaused = false
    lastTs = 0
    render()
    if (typeof requestAnimationFrame === 'function') rafId = requestAnimationFrame(tick)
    return true
  }

  function pause(byVisibility = false) {
    if (!byVisibility) autoPaused = false
    if (disposed || !running) return false
    running = false
    paused = true
    autoPaused = Boolean(byVisibility)
    haltRaf()
    render()
    return true
  }

  function resume() {
    if (disposed || !paused) return false
    paused = false
    autoPaused = false
    return startRun()
  }

  function resetRun(keepRef = false, autoStart = false) {
    haltRaf()
    running = false
    paused = false
    prevLocked = false
    const ref = keepRef ? (sim.truePath.length > 2 ? sim.truePath.slice() : lastSavedPath) : []
    sim = createSimulation({
      mode: sim.mode,
      target: sim.target,
      patch: sim.patch,
      params: sim.params,
      refPath: ref
    })
    render()
    if (autoStart) startRun()
  }

  function replayRun() {
    audio.click()
    resetRun(true, true)
    announce('已保留上一条参考轨并开始回放对比。')
  }

  function loadPreset(key, autoStart = true) {
    const preset = PRESETS[key]
    if (!preset) return
    presetKey = key
    const ref = sim.truePath.length > 2 ? sim.truePath.slice() : lastSavedPath
    haltRaf()
    running = false
    paused = false
    prevLocked = false
    sim = createSimulation({
      mode: preset.mode,
      target: preset.target,
      patch: preset.patch,
      params: preset.params,
      refPath: key === 'manual' ? [] : ref
    })
    render()
    if (autoStart) startRun()
  }

  function cancelEdit() {
    if (disposed) return false
    if (dragState) {
      sim.target = { ...dragState.origTarget }
      if (nodes.target.hasPointerCapture?.(dragState.pointerId)) {
        try { nodes.target.releasePointerCapture(dragState.pointerId) } catch {}
      }
      dragState = null
      nodes.arena.classList.remove('ct-editing')
      nodes.editBanner.hidden = true
      resetRun(false, false)
      announce('已取消改点，标靶回到原位。')
      return true
    }
    if (nodes.foldTune?.open) {
      nodes.foldTune.open = false
      announce('已收起进阶调参。')
      return true
    }
    return false
  }

  // Event bindings
  on(outer, 'click', (e) => {
    if (disposed) return
    const btn = e.target.closest?.('[data-act]')
    if (!btn || btn.disabled) return
    const act = btn.dataset.act
    if (act === 'close') {
      const cb = options.onClose
      dispose()
      cb?.()
      return
    }
    if (act === 'sound') {
      const enabled = audio.toggle()
      btn.setAttribute('aria-pressed', String(enabled))
      btn.innerHTML = `${ico(enabled ? 'soundOn' : 'soundOff')}<span>${enabled ? '音效' : '静音'}</span>`
      if (enabled) audio.click()
      return
    }
    if (act === 'preset') {
      audio.click()
      loadPreset(btn.dataset.preset, true)
      return
    }
    if (act === 'toggleRun') {
      audio.click()
      if (running) pause(false)
      else if (paused) resume()
      else startRun()
      return
    }
    if (act === 'replay') {
      replayRun()
      return
    }
    if (act === 'reset') {
      audio.click()
      lastSavedPath = []
      resetRun(false, false)
      return
    }
    if (act === 'toggleSync') {
      audio.click()
      sim.params.syncCorrect = !sim.params.syncCorrect
      resetRun(true, sim.mode === 'auto')
      return
    }
    if (act === 'toggleDist') {
      audio.click()
      sim.params.disturbance = !sim.params.disturbance
      resetRun(true, sim.mode === 'auto')
      return
    }
    if (act === 'toggleDesat') {
      audio.click()
      sim.params.desaturate = !sim.params.desaturate
      render()
      return
    }
    if (act === 'toggleLock') {
      audio.click()
      sim.params.interlock = !sim.params.interlock
      render()
      return
    }
    if (act === 'calibrate') {
      audio.grab()
      presetKey = 'demo'
      sim.params = clampParams(PRESETS.demo.params)
      resetRun(true, true)
      announce('已恢复推荐演示参数并重新标定运行。')
    }
  })

  // Sliders
  on(outer, 'input', (e) => {
    const sl = e.target.closest?.('[data-param]')
    if (!sl || disposed) return
    const next = clampParams({ ...sim.params, [sl.dataset.param]: Number(sl.value) })
    sim.params = next
    render()
  })

  // Manual touch pad press/release
  const releasePads = () => { padHeld.clear(); syncManualInput() }
  on(outer, 'pointerdown', (e) => {
    const pbtn = e.target.closest?.('[data-pad]')
    if (!pbtn || disposed) return
    e.preventDefault()
    padHeld.add(pbtn.dataset.pad)
    if (!running) startRun()
    syncManualInput()
  })
  on(outer, 'pointerup', releasePads)
  on(outer, 'pointercancel', releasePads)

  // Dragging target marker inside SVG arena
  function clientToSvg(evt) {
    const rect = nodes.svg.getBoundingClientRect?.()
    if (!rect || !rect.width || !rect.height) return { x: sim.target.x, y: sim.target.y }
    return {
      x: clamp(((evt.clientX - rect.left) / rect.width) * FIELD.w, 64, FIELD.w - 48),
      y: clamp(((evt.clientY - rect.top) / rect.height) * FIELD.h, 48, FIELD.h - 48)
    }
  }
  on(nodes.target, 'pointerdown', (e) => {
    if (disposed || (e.button !== undefined && e.button !== 0)) return
    e.preventDefault()
    pause(false)
    dragState = { pointerId: e.pointerId, origTarget: { ...sim.target } }
    nodes.arena.classList.add('ct-editing')
    nodes.editBanner.hidden = false
    try { nodes.target.setPointerCapture?.(e.pointerId) } catch {}
  })
  on(nodes.arena, 'pointermove', (e) => {
    if (!dragState || (dragState.pointerId !== undefined && e.pointerId !== dragState.pointerId)) return
    e.preventDefault()
    sim.target = clientToSvg(e)
    render()
  })
  on(nodes.arena, 'pointerup', (e) => {
    if (!dragState) return
    if (nodes.target.hasPointerCapture?.(dragState.pointerId)) {
      try { nodes.target.releasePointerCapture(dragState.pointerId) } catch {}
    }
    dragState = null
    nodes.arena.classList.remove('ct-editing')
    nodes.editBanner.hidden = true
    audio.click()
    resetRun(false, sim.mode === 'auto')
  })

  // Keyboard support
  on(outer, 'keydown', (e) => {
    if (disposed || e.defaultPrevented) return
    if (e.key === 'Escape') {
      e.preventDefault()
      if (!cancelEdit()) {
        const cb = options.onClose
        dispose()
        cb?.()
      }
      return
    }
    if (e.target?.tagName === 'INPUT') return
    if ((e.code === 'Space' || e.key === ' ') && e.target?.tagName !== 'BUTTON') {
      e.preventDefault()
      if (running) pause(false)
      else if (paused) resume()
      else startRun()
      return
    }
    if (e.code === 'KeyR' || e.key === 'r' || e.key === 'R') {
      e.preventDefault()
      resetRun(false, false)
      return
    }
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyG'].includes(e.code || e.key)) {
      e.preventDefault()
      keysHeld.add(e.code || e.key)
      if (sim.mode !== 'manual') loadPreset('manual', true)
      else if (!running) startRun()
      syncManualInput()
    }
  })
  on(outer, 'keyup', (e) => {
    keysHeld.delete(e.code || e.key)
    syncManualInput()
  })

  // Container width observer + visibility + reduced-motion sync
  let ro = null
  if (typeof ResizeObserver === 'function') {
    ro = new ResizeObserver(updateLayout)
    ro.observe(el)
  } else if (typeof window !== 'undefined') {
    on(window, 'resize', updateLayout)
  }
  if (typeof document !== 'undefined') {
    on(document, 'visibilitychange', () => {
      if (document.hidden) {
        cancelEdit()
        pause(true)
      } else if (autoPaused) {
        resume()
      }
    })
  }
  if (reducedQuery?.addEventListener) {
    on(reducedQuery, 'change', updateLayout)
  }

  function dispose() {
    if (disposed) return
    disposed = true
    running = false
    paused = false
    dragState = null
    keysHeld.clear()
    padHeld.clear()
    haltRaf()
    ro?.disconnect()
    ro = null
    ac.abort()
    audio.dispose()
    outer.remove()
  }

  const api = {
    pause: () => pause(false),
    resume,
    cancelEdit,
    dispose,
    // Step hook for deterministic testing / external clock
    _step(dtSec) {
      syncManualInput()
      stepSimulation(sim, dtSec)
      render()
    },
    inspect() {
      return {
        presetKey,
        mode: sim.mode,
        running,
        paused,
        disposed,
        editing: Boolean(dragState) || Boolean(nodes.foldTune?.open),
        layout: outer.dataset.layout,
        reduced: outer.dataset.reduced === 'true',
        params: { ...sim.params },
        target: { ...sim.target },
        refPathLen: sim.refPath.length,
        summary: summarizeRun(sim)
      }
    }
  }

  updateLayout()
  render()
  return api
}

// ==================== 5. 浏览器全局挂载 + Node 离线测试导出 ====================
const exportedCore = {
  FIELD,
  FIXED_DT,
  DEFAULTS,
  PARAM_BOUNDS,
  PRESETS,
  clampParams,
  mixDrive,
  PIDController,
  createSimulation,
  stepSimulation,
  summarizeRun,
  classifyWidth,
  createMount
}

if (typeof window !== 'undefined') {
  window.Bay = window.Bay || {}
  let active = null
  window.Bay.Control = {
    mount(el, options = {}) {
      if (!el?.replaceChildren) throw new TypeError('需要放置赛车闭环实验台的容器')
      active?.dispose()
      active = createMount(el, options, window.Bay)
      return active
    },
    dispose() { active?.dispose(); active = null },
    pause() { return active?.pause() ?? false },
    resume() { return active?.resume() ?? false },
    cancelEdit() { return active?.cancelEdit() ?? false },
    inspect() { return active?.inspect?.() ?? null }
  }
}

if (typeof module === 'object' && module.exports) {
  module.exports = exportedCore
}
})()
