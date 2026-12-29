/* Offline WebAudio controller for Bay: four-town continuous crossfade, weather/wetness physics, spatial pedestrians & vehicles, and procedural street FX. */
(() => {
'use strict';

const root = typeof window !== 'undefined' ? window : globalThis;
const Bay = root.Bay || (root.Bay = {});
const fallbackSettings = { music: 0.52, air: 0.39, fx: 0.7 };
const fallbackState = { town: 0, silent: true };

const cfg = () => Bay.settings || fallbackSettings;
const st = () => Bay.state || fallbackState;

// Default silent until explicitly enabled via toggle(true).
st().silent = true;

const CODES = ['a', 'h', 'b', 'x'];
const AUDIO_BASE = 'assets/audio/';
const DOT_NOTES = [330, 392, 440, 494, 587, 659];
const SOUND_SPEED = 343;
const MAX_VEHICLES = 3;

const VEHICLE_PROFILES = {
  car: { refDist: 5.5, maxDist: 36, cruise: 9, bodyFreq: 115, tireFreq: 420, maxBody: 0.105, maxTire: 0.08, maxSpray: 0.13 },
  scooter: { refDist: 4.5, maxDist: 26, cruise: 7, bodyFreq: 210, tireFreq: 520, maxBody: 0.055, maxTire: 0.06, maxSpray: 0.095 },
  ebike: { refDist: 4.5, maxDist: 26, cruise: 7, bodyFreq: 210, tireFreq: 520, maxBody: 0.055, maxTire: 0.06, maxSpray: 0.095 },
  bike: { refDist: 3.8, maxDist: 22, cruise: 5, bodyFreq: 165, tireFreq: 310, maxBody: 0.014, maxTire: 0.055, maxSpray: 0.075 },
  train: { refDist: 14, maxDist: 65, cruise: 18, bodyFreq: 86, tireFreq: 260, maxBody: 0.12, maxTire: 0.075, maxSpray: 0.05 }
};

const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
const num = (v, d) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : d;
};
const townIndex = v => clamp(Math.round(num(v, 0)), 0, 3);
const isHidden = () => typeof document !== 'undefined' && !!document.hidden;
const rand = (lo, hi) => lo + Math.random() * (hi - lo);

// Asset registry & decoded buffer cache.
const raw = new Map();
const waiters = new Map();
const buffers = new Map();
const inflight = new Map();
const loadingKeys = new Set();
const failedAt = new Map();

// WebAudio graph state (created lazily on first toggle(true)).
let ctx = null;
let masterBus = null;
let musicBus = null;
let airBus = null;
let fxBus = null;
let noiseWhite = null;
let noisePink = null;

const melodyGains = [null, null, null, null];
const airGains = [null, null, null, null];
const melodySrcs = [null, null, null, null];
const airSrcs = [null, null, null, null];
const weights = [0, 0, 0, 0];

let melodyEpoch = null;
let airEpoch = null;
let gen = 0;
let dotStep = 0;

// Continuous skateboard rolling loop (body rumble + wet-surface spray).
let rollSrc = null;
let rollFilter = null;
let rollGain = null;
let rollSpraySrc = null;
let rollSprayFilter = null;
let rollSprayGain = null;
let rollSpeed = 0;
let rollMaterial = 'stone';

// Continuous bicycle tire/chain whisper + wet tire spray + freewheel ratchet state.
let cycleSrc = null;
let cycleFilter = null;
let cycleGain = null;
let cycleSpraySrc = null;
let cycleSprayFilter = null;
let cycleSprayGain = null;
let cycleSpeed = 0;
let cycleMaterial = 'stone';
let cyclePhase = 0;

// Weather & physical surface wetness state (default sunny & dry).
const weatherState = {
  kind: 'sun',
  intensity: 0,
  targetIntensity: 0,
  wetness: 0,
  targetWetness: 0,
  shelter: false
};
let lastExternalWeather = undefined;
let rainDropPhase = 0;

// Lazy rain ambient loop (created only while raining).
let rainPinkSrc = null;
let rainPinkFilter = null;
let rainPinkGain = null;
let rainWhiteSrc = null;
let rainWhiteFilter = null;
let rainWhiteGain = null;

// Spatial vehicle registry & bounded continuous voice pool.
const vehicleRegistry = new Map();
const vehicleVoices = new Map();

// Per-effect & crowd anti-spam throttle timestamps (ms).
const lastFxAt = new Map();
const lastPedAt = new Map();
let lastGlobalPedAt = -Infinity;

function nowMs() {
  return typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();
}

function setParam(param, value, timeConstant = 0.03) {
  if (!param || !ctx) return;
  const t = ctx.currentTime || 0;
  const v = Number.isFinite(value) ? value : 0;
  if (typeof param.setTargetAtTime === 'function') {
    param.setTargetAtTime(v, t, Math.max(0.004, timeConstant));
  } else if (typeof param.setValueAtTime === 'function') {
    param.setValueAtTime(v, t);
  } else {
    param.value = v;
  }
}

function parseKey(key) {
  if (typeof key !== 'string') return null;
  const m = /^(melody|air)-([ahbx])$/.exec(key);
  if (!m) return null;
  return { kind: m[1], index: CODES.indexOf(m[2]) };
}

function decodeBase64(b64) {
  if (typeof Bay.bytes === 'function') return Bay.bytes(b64);
  if (typeof Uint8Array.fromBase64 === 'function') return Uint8Array.fromBase64(b64);
  if (typeof atob === 'function') {
    const s = atob(b64);
    const out = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
    return out;
  }
  if (typeof Buffer !== 'undefined') {
    const buf = Buffer.from(b64, 'base64');
    return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
  }
  throw new Error('Base64 decoder unavailable');
}

function decodeAudio(audioCtx, bytes) {
  const copy = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  return new Promise((resolve, reject) => {
    let settled = false;
    const done = fn => val => {
      if (settled) return;
      settled = true;
      fn(val);
    };
    try {
      const p = audioCtx.decodeAudioData(copy, done(resolve), done(reject));
      if (p && typeof p.then === 'function') p.then(done(resolve), done(reject));
    } catch (err) {
      done(reject)(err);
    }
  });
}

function createNoiseBuffers(audioCtx) {
  const sr = audioCtx.sampleRate || 44100;
  const len = Math.max(1024, Math.floor(sr * 1.5));

  const white = audioCtx.createBuffer(1, len, sr);
  const wData = white.getChannelData(0);
  for (let i = 0; i < len; i++) wData[i] = Math.random() * 2 - 1;

  // Paul Kellet pink-tilted noise for warmer street, rain, and tire textures.
  const pink = audioCtx.createBuffer(1, len, sr);
  const pData = pink.getChannelData(0);
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    b0 = 0.99886 * b0 + w * 0.0555179;
    b1 = 0.99332 * b1 + w * 0.0750759;
    b2 = 0.96900 * b2 + w * 0.1538520;
    b3 = 0.86650 * b3 + w * 0.3104856;
    b4 = 0.55000 * b4 + w * 0.5329522;
    b5 = -0.7616 * b5 - w * 0.0168980;
    pData[i] = clamp((b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11, -1, 1);
    b6 = w * 0.115926;
  }

  noiseWhite = white;
  noisePink = pink;
}

function ensureContext() {
  if (ctx) return ctx;
  const Ctor = root.AudioContext || root.webkitAudioContext || globalThis.AudioContext;
  if (!Ctor) return null;
  try {
    ctx = new Ctor();
  } catch {
    return null;
  }

  masterBus = ctx.createGain();
  masterBus.gain.value = 0;

  let out = ctx.destination;
  if (typeof ctx.createDynamicsCompressor === 'function') {
    const comp = ctx.createDynamicsCompressor();
    if (comp.threshold) comp.threshold.value = -6;
    if (comp.knee) comp.knee.value = 12;
    if (comp.ratio) comp.ratio.value = 4;
    if (comp.attack) comp.attack.value = 0.005;
    if (comp.release) comp.release.value = 0.12;
    comp.connect(ctx.destination);
    out = comp;
  }
  masterBus.connect(out);

  musicBus = ctx.createGain();
  airBus = ctx.createGain();
  fxBus = ctx.createGain();
  musicBus.connect(masterBus);
  airBus.connect(masterBus);
  fxBus.connect(masterBus);

  for (let i = 0; i < 4; i++) {
    const mg = ctx.createGain();
    mg.gain.value = 0;
    mg.connect(musicBus);
    melodyGains[i] = mg;

    const ag = ctx.createGain();
    ag.gain.value = 0;
    ag.connect(airBus);
    airGains[i] = ag;
  }

  createNoiseBuffers(ctx);
  return ctx;
}

function stopLoopNode(list, index) {
  const node = list[index];
  if (!node) return;
  list[index] = null;
  try { node.stop(); } catch {}
  try { node.disconnect(); } catch {}
}

function startLoop(kind, index) {
  if (!ctx || st().silent) return;
  const key = kind + '-' + CODES[index];
  const buf = buffers.get(key);
  if (!buf) return;

  const list = kind === 'melody' ? melodySrcs : airSrcs;
  if (list[index]) return;

  const gainNode = kind === 'melody' ? melodyGains[index] : airGains[index];
  if (!gainNode) return;

  const now = ctx.currentTime || 0;
  if (kind === 'melody' && melodyEpoch === null) melodyEpoch = now;
  if (kind === 'air' && airEpoch === null) airEpoch = now;
  const epoch = kind === 'melody' ? melodyEpoch : airEpoch;

  const dur = buf.duration || 0;
  const offset = dur > 0.05 ? (((now - epoch) % dur) + dur) % dur : 0;

  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.loop = true;
  src.connect(gainNode);
  try {
    src.start(now, offset);
  } catch {
    try { src.start(0); } catch {}
  }
  list[index] = src;
}

// --- Continuous loops: skateboard roll, bicycle tire/spray, rain bed, spatial vehicles ---

function ensureRollLoop() {
  if (!ctx || rollSrc || !noisePink) return;
  const now = ctx.currentTime || 0;

  const src = ctx.createBufferSource();
  src.buffer = noisePink;
  src.loop = true;

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 320;
  filter.Q.value = 1.1;

  const gain = ctx.createGain();
  gain.gain.value = 0;

  src.connect(filter);
  filter.connect(gain);
  gain.connect(fxBus);

  try { src.start(now); } catch { try { src.start(0); } catch {} }
  rollSrc = src;
  rollFilter = filter;
  rollGain = gain;

  if (noiseWhite) {
    const sSrc = ctx.createBufferSource();
    sSrc.buffer = noiseWhite;
    sSrc.loop = true;

    const sFlt = ctx.createBiquadFilter();
    sFlt.type = 'highpass';
    sFlt.frequency.value = 2100;

    const sGain = ctx.createGain();
    sGain.gain.value = 0;

    sSrc.connect(sFlt);
    sFlt.connect(sGain);
    sGain.connect(fxBus);

    try { sSrc.start(now); } catch { try { sSrc.start(0); } catch {} }
    rollSpraySrc = sSrc;
    rollSprayFilter = sFlt;
    rollSprayGain = sGain;
  }
}

function stopRollLoop() {
  if (rollGain && ctx) setParam(rollGain.gain, 0, 0.02);
  if (rollSprayGain && ctx) setParam(rollSprayGain.gain, 0, 0.02);
  for (const node of [rollSrc, rollSpraySrc]) {
    if (!node) continue;
    try { node.stop(); } catch {}
    try { node.disconnect(); } catch {}
  }
  for (const node of [rollFilter, rollGain, rollSprayFilter, rollSprayGain]) {
    if (!node) continue;
    try { node.disconnect(); } catch {}
  }
  rollSrc = rollFilter = rollGain = null;
  rollSpraySrc = rollSprayFilter = rollSprayGain = null;
}

function ensureCycleLoop() {
  if (!ctx || cycleSrc || !noisePink) return;
  const now = ctx.currentTime || 0;

  const src = ctx.createBufferSource();
  src.buffer = noisePink;
  src.loop = true;

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 240;
  filter.Q.value = 1.6;

  const gain = ctx.createGain();
  gain.gain.value = 0;

  src.connect(filter);
  filter.connect(gain);
  gain.connect(fxBus);

  try { src.start(now); } catch { try { src.start(0); } catch {} }
  cycleSrc = src;
  cycleFilter = filter;
  cycleGain = gain;

  if (noiseWhite) {
    const sSrc = ctx.createBufferSource();
    sSrc.buffer = noiseWhite;
    sSrc.loop = true;

    const sFlt = ctx.createBiquadFilter();
    sFlt.type = 'bandpass';
    sFlt.frequency.value = 2400;
    sFlt.Q.value = 0.85;

    const sGain = ctx.createGain();
    sGain.gain.value = 0;

    sSrc.connect(sFlt);
    sFlt.connect(sGain);
    sGain.connect(fxBus);

    try { sSrc.start(now); } catch { try { sSrc.start(0); } catch {} }
    cycleSpraySrc = sSrc;
    cycleSprayFilter = sFlt;
    cycleSprayGain = sGain;
  }
}

function stopCycleLoop() {
  if (cycleGain && ctx) setParam(cycleGain.gain, 0, 0.02);
  if (cycleSprayGain && ctx) setParam(cycleSprayGain.gain, 0, 0.02);
  for (const node of [cycleSrc, cycleSpraySrc]) {
    if (!node) continue;
    try { node.stop(); } catch {}
    try { node.disconnect(); } catch {}
  }
  for (const node of [cycleFilter, cycleGain, cycleSprayFilter, cycleSprayGain]) {
    if (!node) continue;
    try { node.disconnect(); } catch {}
  }
  cycleSrc = cycleFilter = cycleGain = null;
  cycleSpraySrc = cycleSprayFilter = cycleSprayGain = null;
}

function ensureRainLoop() {
  if (!ctx || rainPinkSrc || !noisePink || !airBus) return;
  const now = ctx.currentTime || 0;

  const pSrc = ctx.createBufferSource();
  pSrc.buffer = noisePink;
  pSrc.loop = true;

  const pFlt = ctx.createBiquadFilter();
  pFlt.type = 'bandpass';
  pFlt.frequency.value = 1150;
  pFlt.Q.value = 0.65;

  const pGain = ctx.createGain();
  pGain.gain.value = 0;

  pSrc.connect(pFlt);
  pFlt.connect(pGain);
  pGain.connect(airBus);
  try { pSrc.start(now); } catch { try { pSrc.start(0); } catch {} }

  rainPinkSrc = pSrc;
  rainPinkFilter = pFlt;
  rainPinkGain = pGain;

  if (noiseWhite) {
    const wSrc = ctx.createBufferSource();
    wSrc.buffer = noiseWhite;
    wSrc.loop = true;

    const wFlt = ctx.createBiquadFilter();
    wFlt.type = 'bandpass';
    wFlt.frequency.value = 3800;
    wFlt.Q.value = 0.75;

    const wGain = ctx.createGain();
    wGain.gain.value = 0;

    wSrc.connect(wFlt);
    wFlt.connect(wGain);
    wGain.connect(airBus);
    try { wSrc.start(now); } catch { try { wSrc.start(0); } catch {} }

    rainWhiteSrc = wSrc;
    rainWhiteFilter = wFlt;
    rainWhiteGain = wGain;
  }
}

function stopRainLoop() {
  if (rainPinkGain && ctx) setParam(rainPinkGain.gain, 0, 0.03);
  if (rainWhiteGain && ctx) setParam(rainWhiteGain.gain, 0, 0.03);
  for (const node of [rainPinkSrc, rainWhiteSrc]) {
    if (!node) continue;
    try { node.stop(); } catch {}
    try { node.disconnect(); } catch {}
  }
  for (const node of [rainPinkFilter, rainPinkGain, rainWhiteFilter, rainWhiteGain]) {
    if (!node) continue;
    try { node.disconnect(); } catch {}
  }
  rainPinkSrc = rainPinkFilter = rainPinkGain = null;
  rainWhiteSrc = rainWhiteFilter = rainWhiteGain = null;
}

function createVehicleVoice() {
  if (!ctx || !noisePink || !airBus) return null;
  const now = ctx.currentTime || 0;

  const bodySrc = ctx.createBufferSource();
  bodySrc.buffer = noisePink;
  bodySrc.loop = true;
  const bodyFlt = ctx.createBiquadFilter();
  bodyFlt.type = 'lowpass';
  bodyFlt.frequency.value = 140;
  bodyFlt.Q.value = 1.4;
  const bodyGain = ctx.createGain();
  bodyGain.gain.value = 0;

  const tireSrc = ctx.createBufferSource();
  tireSrc.buffer = noisePink;
  tireSrc.loop = true;
  const tireFlt = ctx.createBiquadFilter();
  tireFlt.type = 'bandpass';
  tireFlt.frequency.value = 420;
  tireFlt.Q.value = 1.0;
  const tireGain = ctx.createGain();
  tireGain.gain.value = 0;

  let spraySrc = null, sprayFlt = null, sprayGain = null;
  if (noiseWhite) {
    spraySrc = ctx.createBufferSource();
    spraySrc.buffer = noiseWhite;
    spraySrc.loop = true;
    sprayFlt = ctx.createBiquadFilter();
    sprayFlt.type = 'bandpass';
    sprayFlt.frequency.value = 2200;
    sprayFlt.Q.value = 0.7;
    sprayGain = ctx.createGain();
    sprayGain.gain.value = 0;
  }

  const airLpf = ctx.createBiquadFilter();
  airLpf.type = 'lowpass';
  airLpf.frequency.value = 8000;
  airLpf.Q.value = 0.7;

  const panner = typeof ctx.createStereoPanner === 'function' ? ctx.createStereoPanner() : null;
  const outNode = panner || airLpf;

  bodySrc.connect(bodyFlt);
  bodyFlt.connect(bodyGain);
  bodyGain.connect(airLpf);

  tireSrc.connect(tireFlt);
  tireFlt.connect(tireGain);
  tireGain.connect(airLpf);

  if (spraySrc && sprayFlt && sprayGain) {
    spraySrc.connect(sprayFlt);
    sprayFlt.connect(sprayGain);
    sprayGain.connect(airLpf);
  }

  if (panner) {
    airLpf.connect(panner);
    panner.connect(airBus);
  } else {
    airLpf.connect(airBus);
  }

  try { bodySrc.start(now); } catch { try { bodySrc.start(0); } catch {} }
  try { tireSrc.start(now); } catch { try { tireSrc.start(0); } catch {} }
  if (spraySrc) {
    try { spraySrc.start(now); } catch { try { spraySrc.start(0); } catch {} }
  }

  return {
    bodySrc, bodyFlt, bodyGain,
    tireSrc, tireFlt, tireGain,
    spraySrc, sprayFlt, sprayGain,
    airLpf, panner, outNode
  };
}

function disposeVehicleVoice(v) {
  if (!v) return;
  for (const g of [v.bodyGain, v.tireGain, v.sprayGain]) {
    if (g && ctx) setParam(g.gain, 0, 0.02);
  }
  for (const s of [v.bodySrc, v.tireSrc, v.spraySrc]) {
    if (!s) continue;
    try { s.stop(); } catch {}
    try { s.disconnect(); } catch {}
  }
  for (const n of [v.bodyFlt, v.bodyGain, v.tireFlt, v.tireGain, v.sprayFlt, v.sprayGain, v.airLpf, v.panner]) {
    if (!n) continue;
    try { n.disconnect(); } catch {}
  }
}

function stopAllVehicles(clearRegistry = false) {
  for (const v of vehicleVoices.values()) disposeVehicleVoice(v);
  vehicleVoices.clear();
  if (clearRegistry) vehicleRegistry.clear();
}

// --- Asset loading & four-town crossfade ---

function ensureTrack(key, token) {
  const parsed = parseKey(key);
  if (!parsed || !ctx) return Promise.resolve(null);

  if (buffers.has(key)) {
    if (token === gen && !st().silent) startLoop(parsed.kind, parsed.index);
    return Promise.resolve(buffers.get(key));
  }
  if (inflight.has(key)) return inflight.get(key);
  const lastFail = failedAt.has(key) ? failedAt.get(key) : -Infinity;
  if (nowMs() - lastFail < 3000) return Promise.resolve(null);

  loadingKeys.add(key);
  const p = (async () => {
    try {
      if (!raw.has(key)) {
        if (typeof Bay.load !== 'function') return null;
        const waitData = new Promise(res => {
          const list = waiters.get(key) || [];
          list.push(res);
          waiters.set(key, list);
        });
        await Bay.load(AUDIO_BASE + key + '.js');
        if (!raw.has(key)) {
          await Promise.race([waitData, new Promise(res => setTimeout(res, 150))]);
        }
      }
      const b64 = raw.get(key);
      if (!b64 || !ctx) {
        failedAt.set(key, nowMs());
        return null;
      }
      const bytes = decodeBase64(b64);
      const audioBuf = await decodeAudio(ctx, bytes);
      buffers.set(key, audioBuf);
      failedAt.delete(key);
      if (token === gen && !st().silent) startLoop(parsed.kind, parsed.index);
      return audioBuf;
    } catch {
      failedAt.set(key, nowMs());
      return null;
    } finally {
      loadingKeys.delete(key);
      inflight.delete(key);
    }
  })();

  inflight.set(key, p);
  return p;
}

function ensureTown(index, token = gen) {
  const code = CODES[townIndex(index)];
  return Promise.all([
    ensureTrack('melody-' + code, token),
    ensureTrack('air-' + code, token)
  ]);
}

function desiredWeights() {
  const out = [0, 0, 0, 0];
  const p = Bay.player;
  const span = p && Bay.Nav && typeof Bay.Nav.onBridge === 'function' ? Bay.Nav.onBridge(p) : null;
  if (span && span.bridge) {
    const from = townIndex(span.bridge.fromCity);
    const to = townIndex(span.bridge.toCity);
    const t = clamp(num(span.t, 0), 0, 1);
    const u = t * t * (3 - 2 * t);
    if (from === to) {
      out[from] = 1;
    } else {
      out[from] = 1 - u;
      out[to] = u;
    }
    return out;
  }
  out[townIndex(st().town)] = 1;
  return out;
}

function applyTownGains(tc = 0.05) {
  if (!ctx) return;
  for (let i = 0; i < 4; i++) {
    const w = clamp(weights[i], 0, 1);
    setParam(melodyGains[i]?.gain, w, tc);
    setParam(airGains[i]?.gain, Math.sqrt(w), tc);
  }
}

// --- Weather & physical wetness logic ---

function materialWet(mat) {
  const m = String(mat || '');
  if (m === 'puddle') return 1;
  if (m === 'wet') return 0.78;
  return 0;
}

function resolveWetness(mat, opts) {
  if (opts && opts.wetness !== undefined) return clamp(num(opts.wetness, 0), 0, 1);
  const local = materialWet(mat);
  if (local > 0) return Math.max(local, weatherState.wetness);
  const sheltered = opts && opts.shelter !== undefined ? !!opts.shelter : weatherState.shelter;
  if (sheltered) return 0;
  return clamp(weatherState.wetness, 0, 1);
}

function applyRain(tc = 0.12) {
  if (!ctx || st().silent || isHidden()) {
    if (rainPinkGain && ctx) setParam(rainPinkGain.gain, 0, 0.03);
    if (rainWhiteGain && ctx) setParam(rainWhiteGain.gain, 0, 0.03);
    return;
  }
  const intensity = clamp(weatherState.intensity, 0, 1);
  if (intensity <= 0.008) {
    if (rainPinkGain) setParam(rainPinkGain.gain, 0, 0.08);
    if (rainWhiteGain) setParam(rainWhiteGain.gain, 0, 0.08);
    return;
  }
  ensureRainLoop();
  const damp = weatherState.shelter ? 0.52 : 1;
  const pinkFreq = weatherState.shelter ? 580 + intensity * 240 : 950 + intensity * 650;
  const whiteFreq = weatherState.shelter ? 1850 + intensity * 600 : 3200 + intensity * 1600;
  setParam(rainPinkFilter?.frequency, clamp(pinkFreq, 120, maxFreq()), tc);
  setParam(rainWhiteFilter?.frequency, clamp(whiteFreq, 200, maxFreq()), tc);
  setParam(rainPinkGain?.gain, (0.025 + intensity * 0.085) * damp, tc);
  setParam(rainWhiteGain?.gain, (0.006 + intensity * 0.038) * damp, tc);
}

function weather(kind, optsOrIntensity) {
  if (kind === undefined) {
    return {
      kind: weatherState.kind,
      intensity: weatherState.intensity,
      wetness: weatherState.wetness,
      shelter: weatherState.shelter
    };
  }

  let spec = typeof kind === 'object' && kind !== null ? { ...kind } : { kind };
  if (typeof optsOrIntensity === 'number') spec.intensity = optsOrIntensity;
  else if (typeof optsOrIntensity === 'object' && optsOrIntensity !== null) spec = { ...spec, ...optsOrIntensity };

  const rawKind = String(spec.kind || 'sun').toLowerCase();
  const isRain = rawKind === 'rain' || rawKind === 'rainy' || rawKind === 'drizzle' || rawKind === 'shower';

  if (spec.shelter !== undefined) weatherState.shelter = !!spec.shelter;

  if (!isRain) {
    weatherState.kind = 'sun';
    weatherState.targetIntensity = 0;
    weatherState.targetWetness = spec.wetness !== undefined ? clamp(num(spec.wetness, 0), 0, 1) : 0;
    if (spec.instant || spec.wetness !== undefined) {
      weatherState.intensity = 0;
      weatherState.wetness = weatherState.targetWetness;
    } else {
      weatherState.intensity = Math.min(weatherState.intensity, 0.15);
    }
  } else {
    weatherState.kind = 'rain';
    const defIntensity = rawKind === 'drizzle' ? 0.35 : rawKind === 'shower' ? 0.95 : 0.7;
    const defWet = rawKind === 'drizzle' ? 0.48 : rawKind === 'shower' ? 1.0 : 0.82;
    const targetI = clamp(spec.intensity !== undefined ? num(spec.intensity, defIntensity) : defIntensity, 0, 1);
    const targetW = clamp(spec.wetness !== undefined ? num(spec.wetness, defWet) : Math.max(targetI, defWet), 0, 1);
    weatherState.targetIntensity = targetI;
    weatherState.targetWetness = targetW;
    if (spec.instant || spec.wetness !== undefined) {
      weatherState.intensity = targetI;
      weatherState.wetness = targetW;
    } else {
      // Immediate light rain & initial surface sheen so rain footsteps respond naturally right away.
      weatherState.intensity = Math.max(weatherState.intensity, targetI * 0.65);
      weatherState.wetness = Math.max(weatherState.wetness, targetW * 0.55);
    }
  }

  applyRain(0.1);
  if (rollSpeed > 0.05) applyRoll(rollSpeed, rollMaterial);
  if (cycleSpeed > 0.08) applyCycle(cycleSpeed, cycleMaterial);
  return weather();
}

function syncExternalWeather() {
  const ext = st().weather;
  if (ext === undefined || ext === lastExternalWeather) return;
  lastExternalWeather = ext;
  weather(ext);
}

// --- Fixed-camera spatial acoustics (distance rolloff, air absorption, occlusion, stereo pan) ---

function listenerPos() {
  const p = Bay.player || Bay.View?.focus;
  return p && Number.isFinite(p.x) && Number.isFinite(p.z) ? { x: p.x, z: p.z } : { x: 0, z: 0 };
}

function cameraRight() {
  const r = Bay.View?.right;
  if (r && Number.isFinite(r.x) && Number.isFinite(r.z)) {
    const len = Math.hypot(r.x, r.z);
    if (len > 1e-5) return { x: r.x / len, z: r.z / len };
  }
  return { x: 1, z: 0 };
}

function spatialize(x, z, refDist, maxDist, occluded = false, panSpan = 12) {
  const l = listenerPos();
  const dx = num(x, l.x) - l.x;
  const dz = num(z, l.z) - l.z;
  const d = Math.hypot(dx, dz);
  if (d >= maxDist) return null;

  const rolloff = 1 / (1 + Math.pow(d / Math.max(0.5, refDist), 1.35));
  const fadeStart = maxDist * 0.72;
  const edge = d <= fadeStart ? 1 : clamp(1 - (d - fadeStart) / (maxDist - fadeStart), 0, 1);
  const smoothEdge = edge * edge * (3 - 2 * edge);
  const occ = occluded === true ? 0.72 : clamp(num(occluded, 0), 0, 1);
  const att = rolloff * smoothEdge * (1 - occ * 0.52);
  if (att < 0.015) return null;

  const r = cameraRight();
  const pan = clamp((dx * r.x + dz * r.z) / panSpan, -0.82, 0.82);
  const distNorm = clamp(d / maxDist, 0, 1);
  const cutoff = clamp((11000 - 9400 * Math.pow(distNorm, 0.82)) * Math.pow(1 - occ * 0.88, 1.5), 550, maxFreq());
  return { d, dx, dz, att, pan, cutoff };
}

function createSpatialBus(sp, destBus) {
  if (!ctx || !sp || !destBus) return { input: destBus, cleanup: () => {} };
  const lpf = ctx.createBiquadFilter();
  lpf.type = 'lowpass';
  lpf.frequency.value = sp.cutoff;
  lpf.Q.value = 0.7;

  const panner = typeof ctx.createStereoPanner === 'function' ? ctx.createStereoPanner() : null;
  if (panner && panner.pan) panner.pan.value = sp.pan;

  if (panner) {
    lpf.connect(panner);
    panner.connect(destBus);
  } else {
    lpf.connect(destBus);
  }
  return {
    input: lpf,
    cleanup() {
      try { lpf.disconnect(); } catch {}
      try { panner?.disconnect(); } catch {}
    }
  };
}

// --- Public lifecycle & volume controls ---

function levels() {
  const c = cfg();
  const s = st();
  const m = clamp(num(c.music, 0.52), 0, 1);
  const a = clamp(num(c.air, 0.39), 0, 1);
  const f = clamp(num(c.fx, 0.7), 0, 1);

  const readerOpen = typeof document !== 'undefined' && !!document.getElementById?.('reader')?.open;
  const workDuck = !!(s.paused || readerOpen);
  const cardDuck = !workDuck && !!s.busy;

  const musicLevel = m * (workDuck || cardDuck ? 0.5 : 1);
  const airLevel = a * (workDuck ? 0.45 : 1);
  const fxLevel = f;

  if (ctx) {
    setParam(musicBus?.gain, musicLevel, 0.08);
    setParam(airBus?.gain, airLevel, 0.08);
    setParam(fxBus?.gain, fxLevel, 0.04);
  }
  return { music: musicLevel, air: airLevel, fx: fxLevel };
}

function receive(key, base64) {
  if (typeof key !== 'string' || typeof base64 !== 'string' || !base64) return false;
  raw.set(key, base64);
  const list = waiters.get(key);
  if (list) {
    waiters.delete(key);
    for (const fn of list) fn(base64);
  }
  const parsed = parseKey(key);
  if (parsed && ctx && !st().silent && !buffers.has(key) && !inflight.has(key) && !loadingKeys.has(key)) {
    ensureTrack(key, gen);
  }
  return true;
}

async function toggle(on) {
  const s = st();
  const want = on === undefined ? !!s.silent : !!on;

  if (!want) {
    gen++;
    s.silent = true;
    rollSpeed = 0;
    cycleSpeed = 0;
    cyclePhase = 0;
    rainDropPhase = 0;
    for (let i = 0; i < 4; i++) {
      stopLoopNode(melodySrcs, i);
      stopLoopNode(airSrcs, i);
    }
    stopRollLoop();
    stopCycleLoop();
    stopRainLoop();
    stopAllVehicles(false);
    if (ctx) {
      setParam(masterBus?.gain, 0, 0.02);
      if (typeof ctx.suspend === 'function') {
        try { await ctx.suspend(); } catch {}
      }
    }
    return true;
  }

  const token = ++gen;
  const audioCtx = ensureContext();
  if (!audioCtx) {
    s.silent = true;
    return false;
  }

  try {
    if (typeof audioCtx.resume === 'function') await audioCtx.resume();
  } catch {
    if (token === gen) s.silent = true;
    return false;
  }

  if (token !== gen) return false;
  if (audioCtx.state && audioCtx.state !== 'running') {
    s.silent = true;
    return false;
  }

  s.silent = false;
  syncExternalWeather();
  const initW = desiredWeights();
  for (let i = 0; i < 4; i++) weights[i] = initW[i];

  levels();
  applyTownGains(0.04);
  ensureRollLoop();
  ensureCycleLoop();
  applyRain(0.08);

  if (isHidden()) {
    setParam(masterBus?.gain, 0, 0.01);
    if (typeof audioCtx.suspend === 'function') {
      try { await audioCtx.suspend(); } catch {}
    }
  } else {
    setParam(masterBus?.gain, 1, 0.06);
  }

  const activeTown = townIndex(s.town);
  await ensureTown(activeTown, token);
  if (token !== gen) return false;

  // Start any other already-decoded town tracks in phase, and preload remaining tracks silently.
  for (let i = 0; i < 4; i++) {
    if (i === activeTown) continue;
    ensureTown(i, token).catch(() => {});
  }
  return true;
}

function stop() {
  gen++;
  st().silent = true;
  melodyEpoch = null;
  airEpoch = null;
  rollSpeed = 0;
  cycleSpeed = 0;
  cyclePhase = 0;
  rainDropPhase = 0;
  for (let i = 0; i < 4; i++) {
    stopLoopNode(melodySrcs, i);
    stopLoopNode(airSrcs, i);
  }
  stopRollLoop();
  stopCycleLoop();
  stopRainLoop();
  stopAllVehicles(true);
  if (ctx) {
    setParam(masterBus?.gain, 0, 0.01);
    if (typeof ctx.suspend === 'function') {
      try { ctx.suspend().catch?.(() => {}); } catch {}
    }
  }
}

function visibility() {
  if (!ctx) return;
  const s = st();
  if (isHidden()) {
    cyclePhase = 0;
    rainDropPhase = 0;
    setParam(masterBus?.gain, 0, 0.015);
    if (rollGain) setParam(rollGain.gain, 0, 0.015);
    if (rollSprayGain) setParam(rollSprayGain.gain, 0, 0.015);
    if (cycleGain) setParam(cycleGain.gain, 0, 0.015);
    if (cycleSprayGain) setParam(cycleSprayGain.gain, 0, 0.015);
    if (rainPinkGain) setParam(rainPinkGain.gain, 0, 0.015);
    if (rainWhiteGain) setParam(rainWhiteGain.gain, 0, 0.015);
    for (const v of vehicleVoices.values()) {
      setParam(v.bodyGain?.gain, 0, 0.015);
      setParam(v.tireGain?.gain, 0, 0.015);
      if (v.sprayGain) setParam(v.sprayGain.gain, 0, 0.015);
    }
    if (typeof ctx.suspend === 'function') {
      try { ctx.suspend().catch?.(() => {}); } catch {}
    }
    return;
  }

  if (s.silent) return;
  if (typeof ctx.resume === 'function') {
    try { ctx.resume().catch?.(() => {}); } catch {}
  }
  levels();
  applyTownGains(0.06);
  applyRain(0.08);
  setParam(masterBus?.gain, 1, 0.06);
  if (rollSpeed > 0.05) applyRoll(rollSpeed, rollMaterial);
  if (cycleSpeed > 0.08) applyCycle(cycleSpeed, cycleMaterial);
}

// --- Procedural WebAudio FX helpers ---

function maxFreq() {
  return ((ctx && ctx.sampleRate) || 44100) * 0.44;
}

function tone(opts) {
  const dest = opts.dest || fxBus;
  if (!ctx || !dest) return;
  const t0 = (ctx.currentTime || 0) + (opts.delay || 0);
  const dur = Math.max(0.012, opts.dur || 0.06);
  const attack = Math.min(dur * 0.35, opts.attack || 0.003);
  const peak = clamp(opts.gain ?? 0.18, 0.0002, 0.9);
  const f0 = clamp(opts.freq || 300, 30, maxFreq());
  const f1 = clamp(opts.endFreq || f0, 30, maxFreq());

  const osc = ctx.createOscillator();
  osc.type = opts.type || 'sine';
  osc.frequency.setValueAtTime(f0, t0);
  if (f1 !== f0) {
    osc.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
  }

  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.linearRampToValueAtTime(peak, t0 + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

  osc.connect(g);
  g.connect(dest);
  osc.onended = () => {
    try { osc.disconnect(); } catch {}
    try { g.disconnect(); } catch {}
    if (opts.onDone) opts.onDone();
  };
  osc.start(t0);
  osc.stop(t0 + dur + 0.015);
}

function noiseBurst(opts) {
  const dest = opts.dest || fxBus;
  if (!ctx || !dest) return;
  const buf = opts.white ? noiseWhite : noisePink;
  if (!buf) return;

  const t0 = (ctx.currentTime || 0) + (opts.delay || 0);
  const dur = Math.max(0.01, opts.dur || 0.05);
  const attack = Math.min(dur * 0.4, opts.attack || 0.004);
  const peak = clamp(opts.gain ?? 0.16, 0.0002, 0.9);

  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.loop = true;

  const flt = ctx.createBiquadFilter();
  flt.type = opts.filterType || 'bandpass';
  const f0 = clamp(opts.freq || 1000, 40, maxFreq());
  const f1 = clamp(opts.endFreq || f0, 40, maxFreq());
  flt.frequency.setValueAtTime(f0, t0);
  if (f1 !== f0) flt.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
  if (flt.Q) flt.Q.value = opts.q ?? 1.2;

  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.linearRampToValueAtTime(peak, t0 + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

  src.connect(flt);
  flt.connect(g);
  g.connect(dest);
  src.onended = () => {
    try { src.disconnect(); } catch {}
    try { flt.disconnect(); } catch {}
    try { g.disconnect(); } catch {}
    if (opts.onDone) opts.onDone();
  };
  const offset = buf.duration > 0.1 ? Math.random() * (buf.duration * 0.6) : 0;
  src.start(t0, offset);
  src.stop(t0 + dur + 0.015);
}

function playPuddleSplash(wet, scale = 1, heavy = false, dest = fxBus) {
  const w = clamp(wet, 0, 1);
  if (w <= 0.12) return;
  const pitch = rand(0.92, 1.09);
  const dur = (heavy ? 0.095 : 0.062) + w * (heavy ? 0.065 : 0.048);
  const splashGain = (0.045 + w * 0.125) * scale * (heavy ? 1.25 : 1);

  // Water displacement splash (bandpass spray settling downward).
  noiseBurst({
    white: true,
    freq: (2350 + w * 1250) * pitch,
    endFreq: (1250 + w * 550) * pitch,
    q: 0.85,
    dur,
    attack: 0.005,
    gain: splashGain,
    dest
  });

  // Shallow puddle droplet ring when water film is deep enough.
  if (w > 0.42) {
    const depth = (w - 0.42) / 0.58;
    tone({
      type: 'sine',
      freq: (520 + rand(0, 140)) * pitch,
      endFreq: (980 + rand(0, 240)) * pitch,
      dur: 0.048 + depth * 0.025,
      delay: 0.012,
      attack: 0.004,
      gain: (0.022 + depth * 0.042) * scale * (heavy ? 1.15 : 1),
      dest
    });
  }
}

function playStep(mat, heavy = false, opts = null) {
  const baseScale = (heavy ? 1.35 : 1) * clamp(num(opts?.scale, 1), 0.05, 1.6);
  const dest = opts?.dest || fxBus;
  const pitch = rand(0.92, 1.08);
  const m = String(mat || 'stone');
  // Keep per-foot puddles and the dry patches under awnings. Rain on an
  // otherwise ordinary paving slab still softens the impact.
  const rainFilm = weatherState.shelter || m === 'leaves' ? 0 : (st().weather?.film || 0);
  const wet = Math.max(resolveWetness(m, opts), rainFilm);

  // Water film cushions sharp dry sole clicks slightly.
  const dryScale = baseScale * (1 - wet * 0.38);

  if (m === 'wood') {
    tone({ type: 'triangle', freq: 215 * pitch, endFreq: 112 * pitch, dur: heavy ? 0.08 : 0.055, gain: 0.19 * dryScale, dest });
    noiseBurst({ freq: (440 - wet * 90) * pitch, q: 1.5, dur: heavy ? 0.055 : 0.038, gain: 0.13 * dryScale, dest });
  } else if (m === 'deck') {
    tone({ type: 'triangle', freq: 158 * pitch, endFreq: 86 * pitch, dur: heavy ? 0.095 : 0.068, gain: 0.21 * dryScale, dest });
    noiseBurst({ freq: (590 - wet * 120) * pitch, q: 1.35, dur: heavy ? 0.06 : 0.042, gain: 0.13 * dryScale, dest });
  } else if (m === 'gravel' || m === 'dirt') {
    tone({ type: 'sine', freq: 122 * pitch, endFreq: 68 * pitch, dur: 0.038, gain: 0.12 * dryScale, dest });
    noiseBurst({ white: true, freq: (2150 - wet * 750) * pitch, q: 0.85, dur: heavy ? 0.08 : 0.058, gain: 0.14 * dryScale, dest });
  } else if (m === 'leaves' || m === 'leaf') {
    // Physically, wet leaves stick softly and do not crunch crisply like dry autumn leaves.
    if (wet > 0.3) {
      noiseBurst({ freq: 620 * pitch, endFreq: 380 * pitch, q: 0.9, dur: 0.055, gain: 0.09 * baseScale, dest });
    } else {
      noiseBurst({ white: true, freq: 3700 * pitch, endFreq: 2500 * pitch, q: 0.75, dur: heavy ? 0.11 : 0.085, gain: 0.15 * dryScale, dest });
      noiseBurst({ freq: 480 * pitch, q: 1.1, dur: 0.035, gain: 0.08 * dryScale, dest });
    }
  } else {
    // stone / wet / puddle solid substrate base
    tone({ type: 'sine', freq: 146 * pitch, endFreq: 72 * pitch, dur: heavy ? 0.058 : 0.032, gain: 0.135 * dryScale, dest });
    noiseBurst({ white: true, freq: (1180 - wet * 320) * pitch, q: 1.5, dur: heavy ? 0.048 : 0.032, gain: 0.14 * dryScale, dest });
  }

  if (wet > 0.12) {
    playPuddleSplash(wet, baseScale, heavy, dest);
  }
}

function playJoint(mat, opts = null) {
  const dest = opts?.dest || fxBus;
  const scale = clamp(num(opts?.scale, 1), 0.05, 1.5);
  const pitch = rand(0.93, 1.07);
  const m = String(mat || 'stone');
  const wet = resolveWetness(m, opts);

  if (m === 'wood') {
    tone({ type: 'triangle', freq: 315 * pitch, endFreq: 150 * pitch, dur: 0.044, gain: 0.19 * scale, dest });
    noiseBurst({ freq: 760 * pitch, q: 1.7, dur: 0.028, gain: 0.12 * scale, dest });
  } else if (m === 'deck') {
    tone({ type: 'triangle', freq: 228 * pitch, endFreq: 108 * pitch, dur: 0.052, gain: 0.21 * scale, dest });
    tone({ type: 'sine', freq: 760 * pitch, endFreq: 640 * pitch, dur: 0.04, gain: 0.065 * scale, dest });
    noiseBurst({ freq: 920 * pitch, q: 1.6, dur: 0.03, gain: 0.12 * scale, dest });
  } else {
    tone({ type: 'triangle', freq: 245 * pitch, endFreq: 120 * pitch, dur: 0.032, gain: 0.16 * scale, dest });
    noiseBurst({ white: true, freq: (1280 - wet * 260) * pitch, q: 1.8, dur: 0.026, gain: 0.14 * scale, dest });
  }

  if (wet > 0.15) {
    noiseBurst({
      white: true,
      freq: 2550 * pitch,
      endFreq: 1650 * pitch,
      q: 1.05,
      dur: 0.042 + wet * 0.025,
      gain: (0.04 + wet * 0.085) * scale,
      dest
    });
  }
}

function playFreewheelTick(speed, dest = fxBus, scale = 1) {
  const intensity = clamp(0.45 + speed * 0.08, 0.45, 0.95) * clamp(scale, 0.05, 1.2);
  const pitch = rand(0.95, 1.06);
  noiseBurst({
    white: true,
    freq: 3100 * pitch,
    q: 2.5,
    dur: 0.013,
    attack: 0.0015,
    gain: 0.095 * intensity,
    dest
  });
  tone({
    type: 'sine',
    freq: 2450 * pitch,
    endFreq: 1850 * pitch,
    dur: 0.012,
    attack: 0.0015,
    gain: 0.045 * intensity,
    dest
  });
}

function fx(name, material, opts) {
  if (!name || st().silent || !ctx || isHidden()) return false;
  const hasPos = opts && Number.isFinite(opts.x) && Number.isFinite(opts.z);
  const busGain = hasPos ? clamp(num(cfg().air, 0.39), 0, 1) : clamp(num(cfg().fx, 0.7), 0, 1);
  if (busGain <= 0.001) return false;

  let dest = fxBus;
  let scale = clamp(num(opts?.scale, 1), 0.05, 1.5);
  let cleanup = null;

  if (hasPos) {
    const sp = spatialize(opts.x, opts.z, opts.refDist || 4.5, opts.maxDist || 22, opts.occluded);
    if (!sp) return false;
    scale *= sp.att;
    const sb = createSpatialBus(sp, airBus);
    dest = sb.input;
    cleanup = sb.cleanup;
  }

  const key = String(name);
  const slot = key + ':' + String(material || '') + (hasPos ? ':sp' : '');
  const now = nowMs();
  const minGap = key === 'horn' ? 480 : key === 'joint' || key === 'tick' || key === 'ratchet' || key === 'freewheel' ? 14 : 24;
  const prev = lastFxAt.has(slot) ? lastFxAt.get(slot) : -Infinity;
  if (now - prev < minGap) {
    if (cleanup) cleanup();
    return false;
  }
  lastFxAt.set(slot, now);

  const stepOpts = opts ? { ...opts, dest, scale } : { dest, scale };

  switch (key) {
    case 'horn':
      // A pair of short, soft dual-reed taps. Use the same bus and distance
      // attenuation as every other car sound. Nothing starts while muted.
      for (const [delay, duration, level] of [[0, .157, .78], [.169, .213, .92]]) {
        for (const [freq, strength] of [[392, .147], [488, .111], [784, .034]]) {
          tone({ type: 'triangle', freq: freq * 1.013, endFreq: freq * .984, attack: .019,
            gain: scale * level * strength, delay, dur: duration, dest });
        }
        noiseBurst({ freq: 862, q: 1.69, gain: .023 * scale, delay, dur: .053, dest });
      }
      break;
    case 'step':
      playStep(material, false, stepOpts);
      break;
    case 'land':
      playStep(material, true, stepOpts);
      break;
    case 'puddle':
    case 'splash':
      playPuddleSplash(Math.max(0.75, resolveWetness(material || 'puddle', opts)), scale, !!opts?.heavy, dest);
      break;
    case 'jump':
      tone({ type: 'sine', freq: 132, endFreq: 235, dur: 0.056, gain: 0.12 * scale, dest });
      noiseBurst({ freq: 720, endFreq: 1320, q: 1.1, dur: 0.062, gain: 0.11 * scale, dest });
      break;
    case 'down':
    case 'boardDown':
      tone({ type: 'triangle', freq: 175, endFreq: 86, dur: 0.048, gain: 0.2 * scale, dest });
      noiseBurst({ freq: 520, q: 1.4, dur: 0.032, gain: 0.12 * scale, dest });
      tone({ type: 'triangle', freq: 215, endFreq: 108, dur: 0.042, delay: 0.048, gain: 0.16 * scale, dest });
      noiseBurst({ freq: 690, q: 1.5, dur: 0.028, delay: 0.048, gain: 0.1 * scale, dest });
      if (resolveWetness(material, opts) > 0.2) playPuddleSplash(resolveWetness(material, opts), scale * 0.75, false, dest);
      break;
    case 'up':
    case 'boardUp':
      tone({ type: 'triangle', freq: 345, endFreq: 180, dur: 0.044, gain: 0.18 * scale, dest });
      noiseBurst({ white: true, freq: 1220, q: 1.6, dur: 0.026, gain: 0.1 * scale, dest });
      tone({ type: 'sine', freq: 162, endFreq: 94, dur: 0.05, delay: 0.066, gain: 0.14 * scale, dest });
      noiseBurst({ freq: 330, q: 1.1, dur: 0.038, delay: 0.066, gain: 0.11 * scale, dest });
      break;
    case 'pop':
    case 'ollie':
      tone({ type: 'triangle', freq: 430, endFreq: 145, dur: 0.048, gain: 0.22 * scale, dest });
      noiseBurst({ white: true, freq: 1880, q: 1.55, dur: 0.032, gain: 0.15 * scale, dest });
      break;
    case 'push':
      playStep(material, false, stepOpts);
      noiseBurst({ freq: 920, endFreq: 620, q: 1.0, dur: 0.075, delay: 0.015, gain: 0.11 * scale, dest });
      break;
    case 'carve':
    case 'slide':
      noiseBurst({ white: true, freq: 1450, endFreq: 920, q: 1.2, dur: 0.11, attack: 0.014, gain: 0.14 * scale, dest });
      break;
    case 'deckLand':
      playStep(material, true, stepOpts);
      tone({ type: 'triangle', freq: 185, endFreq: 82, dur: 0.068, gain: 0.19 * scale, dest });
      tone({ type: 'triangle', freq: 210, endFreq: 96, dur: 0.046, delay: 0.02, gain: 0.12 * scale, dest });
      break;
    case 'joint':
      playJoint(material, stepOpts);
      break;
    case 'bell':
    case 'ring':
    case 'bikeBell': {
      const p = rand(0.985, 1.015);
      noiseBurst({ white: true, freq: 3400, q: 2.2, dur: 0.012, attack: 0.001, gain: 0.07 * scale, dest });
      tone({ type: 'sine', freq: 1760 * p, endFreq: 1752 * p, dur: 0.42, attack: 0.003, gain: 0.19 * scale, dest });
      tone({ type: 'sine', freq: 4215 * p, endFreq: 4195 * p, dur: 0.22, attack: 0.002, gain: 0.065 * scale, dest });
      break;
    }
    case 'pedal':
    case 'chain':
    case 'shift': {
      const p = rand(0.95, 1.05);
      tone({ type: 'triangle', freq: 960 * p, endFreq: 520 * p, dur: 0.024, attack: 0.002, gain: 0.11 * scale, dest });
      noiseBurst({ white: true, freq: 2450 * p, q: 2.0, dur: 0.018, attack: 0.002, gain: 0.08 * scale, dest });
      break;
    }
    case 'kickstand':
    case 'mount':
    case 'dismount':
      tone({ type: 'triangle', freq: 460, endFreq: 210, dur: 0.046, gain: 0.14 * scale, dest });
      tone({ type: 'sine', freq: 1120, endFreq: 890, dur: 0.04, delay: 0.022, gain: 0.07 * scale, dest });
      break;
    case 'sniff':
      noiseBurst({ freq: 575, endFreq: 845, q: .6, dur:.155, attack:.029, gain:.142*scale, dest });
      noiseBurst({ white:true, freq:1650, endFreq:970, q:.98, dur:.112, delay:.154, attack:.016, gain:.056*scale, dest });
      break;
    case 'rub':
      noiseBurst({freq:360, endFreq:622, q:.54, dur:.248, attack:.079, gain:.099*scale, dest });
      noiseBurst({white:true, freq:2400, endFreq:1790, q:.67, dur:.211, attack:.058, gain:.035*scale, dest });
      break;
    case 'paper':
    case 'page':
    case 'flip':
    case 'card':
    case 'letter':
      noiseBurst({ white: true, freq: 1150, endFreq: 2350, q: 1.0, dur: 0.072, attack: 0.012, gain: 0.14 * scale, dest });
      noiseBurst({ freq: 1850, endFreq: 980, q: 0.9, dur: 0.085, delay: 0.038, attack: 0.01, gain: 0.11 * scale, dest });
      break;
    case 'stamp':
    case 'seal':
    case 'passport':
      tone({ type: 'sine', freq: 138, endFreq: 62, dur: 0.072, attack: 0.004, gain: 0.26 * scale, dest });
      noiseBurst({ freq: 520, q: 1.1, dur: 0.046, attack: 0.004, gain: 0.15 * scale, dest });
      break;
    case 'dot':
    case 'wood':
    case 'build':
    case 'block':
    case 'tap': {
      const f = DOT_NOTES[dotStep++ % DOT_NOTES.length] * rand(0.985, 1.015);
      tone({ type: 'triangle', freq: f, endFreq: f * 0.94, dur: 0.064, attack: 0.002, gain: 0.17 * scale, dest });
      tone({ type: 'sine', freq: f * 2, endFreq: f * 1.92, dur: 0.028, attack: 0.002, gain: 0.045 * scale, dest });
      break;
    }
    case 'brake':
    case 'bikeBrake':
    case 'clack':
      tone({ type: 'triangle', freq: 290, endFreq: 142, dur: 0.034, gain: 0.16 * scale, dest });
      noiseBurst({ white: true, freq: 1520, endFreq: 1080, q: 1.8, dur: 0.052, gain: 0.12 * scale, dest });
      break;
    case 'drop':
    case 'drip':
    case 'water':
      tone({ type: 'sine', freq: 680 * rand(0.92, 1.08), endFreq: 1180 * rand(0.92, 1.08), dur: 0.056, attack: 0.003, gain: 0.11 * scale, dest });
      break;
    case 'tick':
    case 'ratchet':
    case 'freewheel':
      playFreewheelTick(2.5, dest, scale);
      break;
    default:
      tone({ type: 'triangle', freq: 420, endFreq: 360, dur: 0.038, gain: 0.09 * scale, dest });
      break;
  }

  if (cleanup) {
    const timer = setTimeout(cleanup, 480);
    if (typeof timer.unref === 'function') timer.unref();
  }
  return true;
}

// --- Continuous player skateboard & bicycle ---

function applyRoll(speed, material) {
  if (!ctx || !rollGain || !rollFilter) return;
  const s = Math.max(0, num(speed, 0));
  if (s <= 0.05 || st().silent || isHidden()) {
    setParam(rollGain.gain, 0, 0.045);
    if (rollSprayGain) setParam(rollSprayGain.gain, 0, 0.045);
    return;
  }
  const norm = clamp((s - 0.05) / 4.0, 0, 1);
  const m = String(material || 'stone');
  const wet = resolveWetness(m);

  let freq = 320 + norm * 420;
  let q = 1.1;
  let g = 0.03 + norm * 0.14;

  if (m === 'wood') {
    freq = 215 + norm * 250;
    q = 1.95;
    g = 0.03 + norm * 0.15;
  } else if (m === 'deck') {
    freq = 180 + norm * 220;
    q = 2.15;
    g = 0.035 + norm * 0.16;
  }

  // Wet surface slightly softens dry rumble and adds speed-coupled wheel water spray.
  const spray = wet > 0.1 ? (0.012 + norm * 0.085) * wet : 0;
  g *= 1 - wet * 0.22;

  setParam(rollFilter.frequency, clamp(freq, 60, maxFreq()), 0.05);
  if (rollFilter.Q) setParam(rollFilter.Q, q, 0.06);
  setParam(rollGain.gain, g, 0.05);
  if (rollSprayGain) {
    if (rollSprayFilter) setParam(rollSprayFilter.frequency, clamp(1950 + norm * 1200, 1200, maxFreq()), 0.05);
    setParam(rollSprayGain.gain, spray, 0.05);
  }
}

function roll(speed, material) {
  const s = Math.max(0, num(speed, 0));
  rollSpeed = s;
  if (material !== undefined) rollMaterial = String(material || 'stone');
  if (!ctx || st().silent || isHidden()) return;
  if (!rollSrc && s > 0.05) ensureRollLoop();
  applyRoll(rollSpeed, rollMaterial);
}

function applyCycle(speed, material) {
  if (!ctx || !cycleGain || !cycleFilter) return;
  const s = Math.max(0, num(speed, 0));
  if (s <= 0.08 || st().silent || isHidden()) {
    setParam(cycleGain.gain, 0, 0.05);
    if (cycleSprayGain) setParam(cycleSprayGain.gain, 0, 0.05);
    return;
  }
  const norm = clamp((s - 0.08) / 6.0, 0, 1);
  const m = String(material || 'stone');
  const wet = resolveWetness(m);

  let freq = 220 + norm * 280;
  let q = 1.5;
  let g = 0.016 + norm * 0.068;

  if (m === 'wood' || m === 'deck') {
    freq = 175 + norm * 180;
    q = 1.9;
  }

  const spray = wet > 0.1 ? (0.01 + norm * 0.062) * wet : 0;

  setParam(cycleFilter.frequency, clamp(freq, 60, maxFreq()), 0.05);
  if (cycleFilter.Q) setParam(cycleFilter.Q, q, 0.06);
  setParam(cycleGain.gain, g, 0.05);
  if (cycleSprayGain) {
    if (cycleSprayFilter) setParam(cycleSprayFilter.frequency, clamp(1850 + norm * 1550, 900, maxFreq()), 0.05);
    setParam(cycleSprayGain.gain, spray, 0.05);
  }
}

function cycle(speed, material) {
  const s = Math.max(0, num(speed, 0));
  const was = cycleSpeed;
  cycleSpeed = s;
  if (material !== undefined) cycleMaterial = String(material || 'stone');
  if (!ctx || st().silent || isHidden()) {
    if (s <= 0.08) cyclePhase = 0;
    return;
  }
  if (!cycleSrc && s > 0.08) ensureCycleLoop();
  applyCycle(cycleSpeed, cycleMaterial);
  if (s <= 0.08) {
    cyclePhase = 0;
    return;
  }
  if (was <= 0.08 && clamp(num(cfg().fx, 0.7), 0, 1) > 0.001) {
    playFreewheelTick(s);
    cyclePhase = 0;
  }
}

// --- Spatial pedestrians (sunny & rainy puddles) ---

function pedestrian(optsOrX, zArg, matArg) {
  if (st().silent || !ctx || isHidden()) return false;
  if (clamp(num(cfg().air, 0.39), 0, 1) <= 0.001) return false;

  const opts = typeof optsOrX === 'object' && optsOrX !== null
    ? optsOrX
    : { x: optsOrX, z: zArg, material: matArg };

  if (opts.speed !== undefined && num(opts.speed, 0) <= 0.05) return false;

  const x = num(opts.x, NaN);
  const z = num(opts.z, NaN);
  if (!Number.isFinite(x) || !Number.isFinite(z)) return false;

  const sp = spatialize(x, z, 3.2, 18, opts.occluded, 11);
  if (!sp) return false;

  const now = nowMs();
  const pid = opts.id !== undefined ? String(opts.id) : `${Math.round(x)}:${Math.round(z)}`;
  const prevId = lastPedAt.has(pid) ? lastPedAt.get(pid) : -Infinity;
  if (now - prevId < 160) return false;
  if (now - lastGlobalPedAt < 75) return false;
  lastPedAt.set(pid, now);
  lastGlobalPedAt = now;
  if (lastPedAt.size > 48) lastPedAt.clear();

  const mat = opts.material || (Bay.Nav && typeof Bay.Nav.floorAt === 'function' ? Bay.Nav.floorAt({ x, z }) : 'stone');
  const speedNorm = opts.speed !== undefined ? clamp(num(opts.speed, 1.4) / 1.5, 0.45, 1.35) : 1;
  // Keep passerby steps naturally softer than the player's own footsteps.
  const scale = sp.att * speedNorm * 0.62;
  const sb = createSpatialBus(sp, airBus);

  playStep(mat, !!opts.heavy, {
    dest: sb.input,
    scale,
    wetness: opts.wetness,
    shelter: opts.shelter
  });

  const timer = setTimeout(sb.cleanup, 260);
  if (typeof timer.unref === 'function') timer.unref();
  return true;
}

// --- Spatial vehicles (cars, bikes, scooters, distant trains; sunny & rainy tire spray + Doppler) ---

function vehicle(id, state) {
  if (id === undefined || id === null || id === '') return false;
  const key = String(id);

  if (!state || state.active === false) {
    vehicleRegistry.delete(key);
    if (vehicleVoices.has(key)) {
      disposeVehicleVoice(vehicleVoices.get(key));
      vehicleVoices.delete(key);
    }
    return false;
  }

  const x = num(state.x, NaN);
  const z = num(state.z, NaN);
  if (!Number.isFinite(x) || !Number.isFinite(z)) return false;

  const now = nowMs();
  const prev = vehicleRegistry.get(key);
  const dt = prev ? Math.max(0.016, (now - prev.seenAt) * 0.001) : 0;
  const vx = Number.isFinite(state.vx) ? state.vx : (prev && dt > 0 && dt < 0.6 ? (x - prev.x) / dt : 0);
  const vz = Number.isFinite(state.vz) ? state.vz : (prev && dt > 0 && dt < 0.6 ? (z - prev.z) / dt : 0);
  const inferredSpeed = Math.hypot(vx, vz);
  const speed = state.speed !== undefined ? Math.max(0, num(state.speed, 0)) : inferredSpeed;
  const kind = VEHICLE_PROFILES[state.kind] ? state.kind : 'car';

  const entry = {
    id: key,
    kind,
    x,
    z,
    vx,
    vz,
    speed,
    material: state.material,
    wetness: state.wetness,
    gain: clamp(num(state.gain, 1), 0, 1),
    occluded: state.occluded,
    shelter: state.shelter,
    seenAt: now,
    tickPhase: prev ? prev.tickPhase : 0
  };
  vehicleRegistry.set(key, entry);

  if (ctx && !st().silent && !isHidden()) {
    updateVehicles(0);
  }
  return true;
}

function updateVehicles(dt) {
  if (!ctx || st().silent || isHidden() || clamp(num(cfg().air, 0.39), 0, 1) <= 0.001) {
    for (const v of vehicleVoices.values()) {
      setParam(v.bodyGain?.gain, 0, 0.03);
      setParam(v.tireGain?.gain, 0, 0.03);
      if (v.sprayGain) setParam(v.sprayGain.gain, 0, 0.03);
    }
    return;
  }

  const now = nowMs();
  const candidates = [];

  for (const [id, entry] of vehicleRegistry.entries()) {
    // Expire stale vehicle registrations automatically so no sound ever sticks on.
    if (now - entry.seenAt > 650) {
      vehicleRegistry.delete(id);
      continue;
    }
    if (entry.speed <= 0.08) continue;

    const prof = VEHICLE_PROFILES[entry.kind] || VEHICLE_PROFILES.car;
    const sp = spatialize(entry.x, entry.z, prof.refDist, prof.maxDist, entry.occluded, entry.kind === 'train' ? 24 : 13);
    if (!sp || entry.gain <= 0.0001) continue;
    sp.att *= entry.gain;

    const speedNorm = clamp((entry.speed - 0.08) / prof.cruise, 0, 1.35);
    const score = sp.att * (0.25 + speedNorm);
    candidates.push({ entry, prof, sp, speedNorm, score });
  }

  candidates.sort((a, b) => b.score - a.score);
  const active = candidates.slice(0, MAX_VEHICLES);
  const activeIds = new Set(active.map(c => c.entry.id));

  for (const [id, voice] of vehicleVoices.entries()) {
    if (!activeIds.has(id)) {
      disposeVehicleVoice(voice);
      vehicleVoices.delete(id);
    }
  }

  for (const { entry, prof, sp, speedNorm } of active) {
    let voice = vehicleVoices.get(entry.id);
    if (!voice) {
      voice = createVehicleVoice();
      if (!voice) continue;
      vehicleVoices.set(entry.id, voice);
    }

    // Subtle physically accurate Doppler pitch shift from radial velocity.
    const vr = sp.d > 0.3 ? (sp.dx * entry.vx + sp.dz * entry.vz) / sp.d : 0;
    const doppler = clamp(SOUND_SPEED / (SOUND_SPEED + clamp(vr, -25, 25)), 0.93, 1.08);

    const mat = entry.material || (Bay.Nav && typeof Bay.Nav.floorAt === 'function' ? Bay.Nav.floorAt(entry) : 'stone');
    const wet = resolveWetness(mat, entry);

    const bodyLevel = prof.maxBody * sp.att * clamp(0.28 + speedNorm * 0.72, 0, 1.15);
    const tireLevel = prof.maxTire * sp.att * Math.pow(clamp(speedNorm, 0, 1.2), 1.15) * (1 - wet * 0.18);
    // Wet tire water-spray hiss scales physically with both road wetness and vehicle speed.
    const sprayLevel = wet > 0.1
      ? prof.maxSpray * sp.att * wet * Math.pow(clamp(speedNorm, 0, 1.25), 1.25)
      : 0;

    setParam(voice.bodyFlt.frequency, clamp(prof.bodyFreq * (0.85 + speedNorm * 0.45) * doppler, 55, maxFreq()), 0.07);
    setParam(voice.bodyGain.gain, bodyLevel, 0.07);

    setParam(voice.tireFlt.frequency, clamp(prof.tireFreq * (0.75 + speedNorm * 0.65) * doppler, 100, maxFreq()), 0.07);
    setParam(voice.tireGain.gain, tireLevel, 0.07);

    if (voice.sprayFlt && voice.sprayGain) {
      const sprayFreq = clamp((1350 + speedNorm * 1850) * doppler, 450, sp.cutoff);
      setParam(voice.sprayFlt.frequency, sprayFreq, 0.07);
      setParam(voice.sprayGain.gain, sprayLevel, 0.07);
    }

    setParam(voice.airLpf.frequency, sp.cutoff, 0.07);
    if (voice.panner && voice.panner.pan) setParam(voice.panner.pan, sp.pan, 0.06);

    // Passing bicycles also emit subtle spatial freewheel clicks.
    if (entry.kind === 'bike' && dt > 0 && sp.att > 0.12) {
      entry.tickPhase += dt * (4.5 + clamp(entry.speed, 0, 7) * 3.1);
      if (entry.tickPhase >= 1) {
        entry.tickPhase %= 1;
        playFreewheelTick(entry.speed, voice.airLpf, sp.att * 0.55);
      }
    }
  }
}

function update(dt) {
  if (st().silent || !ctx || isHidden()) return;
  const step = clamp(num(dt, 0), 0, 0.25);
  if (step <= 0) return;

  syncExternalWeather();

  // Four-town continuous crossfade.
  const target = desiredWeights();
  const k = 1 - Math.exp(-step * 1.85);
  for (let i = 0; i < 4; i++) {
    weights[i] += (target[i] - weights[i]) * k;
    if (Math.abs(target[i] - weights[i]) < 0.0005) weights[i] = target[i];
    if (target[i] > 0.01) ensureTown(i, gen).catch(() => {});
  }
  applyTownGains(0.05);
  levels();

  // Smooth weather intensity & physical ground wetting / drying.
  const prevWet = weatherState.wetness;
  const iRate = 1 - Math.exp(-step * 2.2);
  weatherState.intensity += (weatherState.targetIntensity - weatherState.intensity) * iRate;
  if (Math.abs(weatherState.targetIntensity - weatherState.intensity) < 0.002) {
    weatherState.intensity = weatherState.targetIntensity;
  }

  const wetting = weatherState.targetWetness > weatherState.wetness;
  const wRate = 1 - Math.exp(-step * (wetting ? 0.45 : 0.22));
  weatherState.wetness += (weatherState.targetWetness - weatherState.wetness) * wRate;
  if (Math.abs(weatherState.targetWetness - weatherState.wetness) < 0.002) {
    weatherState.wetness = weatherState.targetWetness;
  }

  applyRain(0.1);
  if (Math.abs(weatherState.wetness - prevWet) > 0.002) {
    if (rollSpeed > 0.05) applyRoll(rollSpeed, rollMaterial);
    if (cycleSpeed > 0.08) applyCycle(cycleSpeed, cycleMaterial);
  }

  // Sparse organic raindrops hitting eaves & puddles while raining.
  if (weatherState.intensity > 0.08 && clamp(num(cfg().air, 0.39), 0, 1) > 0.001) {
    rainDropPhase += step * (0.9 + weatherState.intensity * 3.6);
    if (rainDropPhase >= 1) {
      rainDropPhase %= 1;
      const damp = weatherState.shelter ? 0.55 : 1;
      tone({
        type: 'sine',
        freq: rand(640, 1080),
        endFreq: rand(1120, 1620),
        dur: rand(0.032, 0.052),
        attack: 0.002,
        gain: rand(0.018, 0.042) * weatherState.intensity * damp,
        dest: airBus
      });
    }
  } else {
    rainDropPhase = 0;
  }

  // Player bicycle freewheel clicks.
  if (cycleSpeed > 0.08 && clamp(num(cfg().fx, 0.7), 0, 1) > 0.001) {
    const rate = 5 + clamp(cycleSpeed, 0, 8) * 3.4;
    cyclePhase += step * rate;
    let emitted = 0;
    while (cyclePhase >= 1 && emitted < 2) {
      cyclePhase -= 1;
      emitted++;
      playFreewheelTick(cycleSpeed);
    }
    if (cyclePhase >= 1) cyclePhase %= 1;
  }

  // Spatial moving vehicles.
  updateVehicles(step);
}

Bay.Audio = {
  receive,
  toggle,
  stop,
  visibility,
  update,
  fx,
  roll,
  cycle,
  levels,
  weather,
  pedestrian,
  vehicle
};
})();
