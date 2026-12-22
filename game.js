'use strict';

/* ============================================================
   POCKET TANKS — DUSK DUEL
   A single-file battlefield engine: destructible terrain,
   turn-based artillery, six weapons, and a wind that lies.
   ============================================================ */

/* ----------------------------- utilities ----------------------------- */
const W = 1440;
const H = 810;
const TAU = Math.PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a = 0, b = 1) => a + Math.random() * (b - a);
const randi = (a, b) => Math.floor(rand(a, b + 1));
const pick = arr => arr[Math.floor(Math.random() * arr.length)];
const easeOutCubic = t => 1 - Math.pow(1 - t, 3);
const easeInOutCubic = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const smoothstep = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const rad = d => d * Math.PI / 180;
const dist = (x1, y1, x2, y2) => Math.hypot(x2 - x1, y2 - y1);

function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

const $ = sel => document.querySelector(sel);
const $$ = sel => Array.from(document.querySelectorAll(sel));

// Safari 在 file:// 下访问 localStorage 会抛 SecurityError，会导致整页白屏。
// 这里统一兜底，读失败返回默认值，写失败静默忽略。
const storage = {
  get(key, fallback = null) {
    try {
      const value = localStorage.getItem(key);
      return value === null ? fallback : value;
    } catch (_) {
      return fallback;
    }
  },
  set(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch (_) {}
  }
};

/* ----------------------------- dom ----------------------------- */
const dom = {
  stage: $('#stage'),
  canvas: $('#game'),
  hud: $('#hud'),
  playerCard: $('#player-card'),
  enemyCard: $('#enemy-card'),
  hpPlayer: $('#hp-player'),
  hpEnemy: $('#hp-enemy'),
  hpPlayerText: $('#hp-player-text'),
  hpEnemyText: $('#hp-enemy-text'),
  playerStatus: $('#player-status'),
  enemyStatus: $('#enemy-status'),
  windValue: $('#wind-value'),
  windArrow: $('#wind-arrow'),
  windMarker: $('#wind-marker'),
  turnChip: $('#turn-chip'),
  turnLabel: $('#turn-label'),
  roundLabel: $('#round-label'),
  angleValue: $('#angle-value'),
  powerValue: $('#power-value'),
  powerFill: $('#power-fill'),
  angleDial: $('#angle-dial'),
  weaponDock: $('#weapon-dock'),
  weaponDesc: $('#weapon-desc'),
  fireBtn: $('#fire-btn'),
  soundBtn: $('#sound-btn'),
  helpBtn: $('#help-btn'),
  shareBtn: $('#share-btn'),
  playerName: $('#pc-name-player'),
  enemyName: $('#pc-name-enemy'),
  menu: $('#screen-menu'),
  startBtn: $('#start-btn'),
  onlineBtn: $('#online-btn'),
  room: $('#screen-room'),
  roomClose: $('#room-close'),
  roomPick: $('#room-pick'),
  roomWait: $('#room-wait'),
  roomCreate: $('#room-create'),
  roomJoin: $('#room-join'),
  roomCodeInput: $('#room-code-input'),
  roomCode: $('#room-code'),
  roomUrl: $('#room-url'),
  roomCopy: $('#room-copy'),
  roomShare: $('#room-share'),
  roomStatus: $('#room-status'),
  diffBtns: $$('.diff-btn'),
  difficultyBlurb: $('#difficulty-blurb'),
  menuDiffLabel: $('#menu-diff-label'),
  result: $('#screen-result'),
  resultKicker: $('#result-kicker'),
  resultTitle: $('#result-title'),
  resultSub: $('#result-sub'),
  resultDamage: $('#stat-damage'),
  resultAccuracy: $('#stat-accuracy'),
  resultShots: $('#stat-shots'),
  resultSeries: $('#result-series'),
  rematchBtn: $('#rematch-btn'),
  menuBtn: $('#menu-btn'),
  help: $('#screen-help'),
  helpClose: $('#help-close'),
  link: $('#screen-link'),
  linkClose: $('#link-close'),
  linkKicker: $('#link-kicker'),
  linkSub: $('#link-sub'),
  linkUrl: $('#link-url'),
  linkCopy: $('#link-copy'),
  linkShare: $('#link-share'),
  turnBanner: $('#turn-banner'),
  toast: $('#toast'),
  damageVignette: $('#damage-vignette'),
};

const ctx = dom.canvas.getContext('2d');
const DPR = Math.min(window.devicePixelRatio || 1, 2);
dom.canvas.width = W * DPR;
dom.canvas.height = H * DPR;
ctx.scale(DPR, DPR);

// Portrait phones get a 560px-wide column layout (field on top, controls
// below) instead of the 1440x810 landscape stage. See "PORTRAIT LAYOUT" in
// style.css.
const PORTRAIT_W = 560;
const PORTRAIT_MIN_H = 920;
function fitStage() {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const portrait = vh > vw;
  document.body.classList.toggle('portrait', portrait);
  let scale;
  if (portrait) {
    scale = Math.min(vw / PORTRAIT_W, vh / PORTRAIT_MIN_H);
    dom.stage.style.width = `${Math.ceil(vw / scale)}px`;
    dom.stage.style.height = `${Math.ceil(vh / scale)}px`;
  } else {
    scale = Math.min(vw / W, vh / H);
    dom.stage.style.width = '';
    dom.stage.style.height = '';
  }
  dom.stage.style.transform = `translate(-50%, -50%) scale(${scale})`;
}
window.addEventListener('resize', fitStage);

// Phone browsers in landscape lose a quarter of the height to the address
// bar, which shrinks the 16:9 field into a small box. Go fullscreen on the
// first touch after turning the phone sideways (needs a user gesture).
let autoFullscreenTried = false;
function maybeEnterFullscreen() {
  const landscape = window.innerWidth > window.innerHeight;
  if (!landscape) { autoFullscreenTried = false; return; }
  if (autoFullscreenTried) return;
  if (!window.matchMedia || !window.matchMedia('(pointer: coarse)').matches) return;
  if (window.matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches) return;
  const el = document.documentElement;
  const req = el.requestFullscreen || el.webkitRequestFullscreen;
  if (!req || document.fullscreenElement || document.webkitFullscreenElement) return;
  autoFullscreenTried = true;
  try {
    const p = req.call(el, { navigationUI: 'hide' });
    if (p && p.catch) p.catch(() => {});
  } catch (_) {}
}
window.addEventListener('pointerup', maybeEnterFullscreen, true);
window.addEventListener('resize', () => {
  if (window.innerHeight > window.innerWidth) autoFullscreenTried = false;
});
document.addEventListener('fullscreenchange', fitStage);
fitStage();

/* ----------------------------- audio ----------------------------- */
const Sound = {
  ctx: null,
  master: null,
  noise: null,
  ambient: null,
  muted: storage.get('pt-muted') === '1',
  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.5;
    this.master.connect(this.ctx.destination);
    this.noise = this.makeNoise(2.2);
    this.startAmbient();
  },
  makeNoise(seconds) {
    const len = Math.floor(this.ctx.sampleRate * seconds);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  },
  tone(freq, dur, type, vol, slideTo, delay = 0) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(1, slideTo), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(this.master);
    o.start(t0); o.stop(t0 + dur + 0.05);
  },
  burst(dur, cutoff, vol, delay = 0, type = 'lowpass') {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(cutoff, t0);
    f.frequency.exponentialRampToValueAtTime(Math.max(80, cutoff * 0.28), t0 + dur);
    f.Q.value = 0.8;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start(t0); src.stop(t0 + dur + 0.05);
  },
  startAmbient() {
    if (!this.ctx || this.ambient) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 420;
    f.Q.value = 0.6;
    const g = this.ctx.createGain();
    g.gain.value = 0.016;
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start();
    this.ambient = { src, f, g };
  },
  click() { this.tone(760, 0.055, 'triangle', 0.055, 520); },
  hover() { this.tone(1100, 0.03, 'sine', 0.02, 950); },
  select() { this.tone(420, 0.07, 'triangle', 0.06, 620); this.tone(840, 0.09, 'sine', 0.03, 900, 0.03); },
  aimTick() { this.tone(300, 0.025, 'square', 0.018, 330); },
  fire(power) {
    const p = (power || 60) / 100;
    this.tone(150 + p * 55, 0.24, 'sine', 0.32, 52);
    this.burst(0.28, 1700, 0.22, 0, 'lowpass');
    this.tone(2200, 0.05, 'square', 0.04, 900);
  },
  boom(size = 1) {
    const dur = 0.55 + size * 0.45;
    this.tone(96 / Math.sqrt(size), dur, 'sine', 0.42, 30);
    this.burst(dur, 900 + size * 300, 0.42, 0, 'lowpass');
    this.burst(0.2, 3000, 0.12, 0.015, 'bandpass');
  },
  split() {
    this.tone(900, 0.08, 'triangle', 0.08, 1500);
    this.burst(0.12, 2600, 0.06, 0, 'highpass');
  },
  drill() { this.tone(160, 0.28, 'sawtooth', 0.05, 90); this.burst(0.3, 1200, 0.08); },
  fall() { this.tone(120, 0.18, 'sine', 0.1, 55); },
  victory() {
    const notes = [392, 523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => this.tone(n, 0.5, 'triangle', 0.09, n, i * 0.11));
    this.burst(1.2, 2500, 0.05, 0.15, 'highpass');
  },
  defeat() {
    [330, 294, 247, 196].forEach((n, i) => this.tone(n, 0.6, 'sine', 0.08, n * 0.98, i * 0.16));
  },
  toggle() {
    this.muted = !this.muted;
    storage.set('pt-muted', this.muted ? '1' : '0');
    if (this.master) this.master.gain.setTargetAtTime(this.muted ? 0 : 0.5, this.ctx.currentTime, 0.03);
    dom.soundBtn.classList.toggle('is-muted', this.muted);
  }
};
dom.soundBtn.classList.toggle('is-muted', Sound.muted);

/* ----------------------------- weapons ----------------------------- */
const WEAPONS = {
  shell: {
    key: 'shell', name: 'Shell', ammo: Infinity, damage: 32, blast: 68, crater: 40,
    color: '#ffd36e', desc: 'Reliable, no frills.', icon: 'shell'
  },
  heavy: {
    key: 'heavy', name: 'Heavy', ammo: 4, damage: 48, blast: 102, crater: 62,
    color: '#ff9f57', desc: 'A very loud argument.', icon: 'heavy'
  },
  cluster: {
    key: 'cluster', name: 'Cluster', ammo: 4, damage: 17, blast: 50, crater: 32,
    color: '#7ff0cd', desc: 'Five bomblets on descent.', icon: 'cluster', split: true
  },
  triple: {
    key: 'triple', name: 'Triple', ammo: 4, damage: 16, blast: 46, crater: 30,
    color: '#8ac8ff', desc: 'Three rounds, one arc.', icon: 'triple'
  },
  digger: {
    key: 'digger', name: 'Digger', ammo: 3, damage: 44, blast: 108, crater: 72,
    color: '#e0a8ff', desc: 'Bores in. Then lets go.', icon: 'digger', dig: true
  },
  nuke: {
    key: 'nuke', name: 'Nuke', ammo: 1, damage: 80, blast: 210, crater: 138,
    color: '#c8ff7b', desc: 'Once per match. Enough said.', icon: 'nuke'
  },
  bomblet: {
    key: 'bomblet', name: 'Bomblet', ammo: Infinity, damage: 15, blast: 44, crater: 28,
    color: '#7ff0cd', desc: '', icon: 'cluster'
  }
};
const WEAPON_ORDER = ['shell', 'heavy', 'cluster', 'triple', 'digger', 'nuke'];

function makeAmmo() {
  const o = {};
  WEAPON_ORDER.forEach(k => o[k] = WEAPONS[k].ammo);
  return o;
}

const weaponIcons = {
  shell: `<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
    <path d="M11 21.5c-3.6-3.6-3.4-9.4.4-12.8 3.5-3.1 8.9-2.8 12.2.6 3.3 3.4 3.4 8.7.2 12.1-3.4 3.6-9.2 3.7-12.8.1z" fill="currentColor" fill-opacity=".14"/>
    <path d="M19.7 9.7l4.1-4.1M21.5 6.5l4 4M12.1 21.4l-4.1 4.1" />
    <circle cx="14.6" cy="16.4" r="1.5" fill="currentColor" stroke="none" opacity=".8"/>
    <path d="M6.4 25.6l2.2-2.2" opacity=".5"/></svg>`,
  heavy: `<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round">
    <path d="M16 7c4.4 0 8 3.8 8 8.8 0 5.1-3.6 9.2-8 9.2s-8-4.1-8-9.2C8 10.8 11.6 7 16 7z" fill="currentColor" fill-opacity=".15"/>
    <path d="M12 8.9l-2.8-3 1.2 4M20 8.9l2.8-3-1.2 4M16 6V3.6" />
    <path d="M12.2 14.2c.6-2.1 2-3.4 3.7-3.8" opacity=".65"/></svg>`,
  cluster: `<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round">
    <circle cx="16" cy="9" r="3.1" fill="currentColor" fill-opacity=".2"/>
    <circle cx="9" cy="18" r="2.8" fill="currentColor" fill-opacity=".2"/>
    <circle cx="23" cy="18" r="2.8" fill="currentColor" fill-opacity=".2"/>
    <circle cx="12.5" cy="25" r="2.2" fill="currentColor" fill-opacity=".2"/>
    <circle cx="19.5" cy="25" r="2.2" fill="currentColor" fill-opacity=".2"/>
    <path d="M16 5.5V2.5M9 14.5v-2M23 14.5v-2" opacity=".55"/></svg>`,
  triple: `<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
    <path d="M7 26l6.7-15.7M16 26l.3-16.8M25 26l-6.2-15.7" opacity=".45"/>
    <path d="M10.5 13.2l3.2-3 3 3.2M14.8 12.3l1.4-3.1 1.5 3.1M19.5 13.2l2.9-3 3.1 3.2" fill="currentColor" fill-opacity=".14"/>
    <circle cx="7" cy="26" r="1.6" fill="currentColor"/><circle cx="16" cy="26" r="1.6" fill="currentColor"/><circle cx="25" cy="26" r="1.6" fill="currentColor"/></svg>`,
  digger: `<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
    <path d="M16 3c3 4.2 5.2 7.4 5.2 11.5L16 22l-5.2-7.5C10.8 10.4 13 7.2 16 3z" fill="currentColor" fill-opacity=".12"/>
    <path d="M11 23.5l5 5 5-5M13.5 25.5h5"/>
    <path d="M13.5 11.5l3 3 2.2-2.5" opacity=".7"/></svg>`,
  nuke: `<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
    <path d="M6 26c2.5-3.7 5.4-5.1 10-5.1s7.5 1.4 10 5.1" opacity=".5"/>
    <path d="M11 21c.8-3.2 2.5-5.2 5-5.2s4.2 2 5 5.2z" fill="currentColor" fill-opacity=".16"/>
    <circle cx="16" cy="12" r="4.2" fill="currentColor" fill-opacity=".16"/>
    <circle cx="16" cy="12" r="1.2" fill="currentColor" stroke="none"/>
    <path d="M16 4.5v2M10 7l1.4 1.4M22 7l-1.4 1.4" opacity=".65"/></svg>`
};

/* ----------------------------- state ----------------------------- */
const state = {
  mode: 'menu',
  phase: 'menu',
  time: 0,
  last: performance.now(),
  dt: 0,
  difficulty: storage.get('pt-difficulty', 'normal'),
  turn: 'player',
  round: 1,
  wind: 0,
  windDisplay: 0,
  shake: 0,
  flash: 0,
  flashColor: '255, 210, 150',
  projectiles: [],
  particles: [],
  timers: [],
  craters: [],
  player: null,
  enemy: null,
  drag: null,
  aimFlash: 0,
  ai: null,
  resolveScheduled: false,
  hudDirty: true,
  series: { player: 0, enemy: 0 },
  stats: {
    player: { shots: 0, hits: 0, damage: 0 },
    enemy: { shots: 0, hits: 0, damage: 0 }
  },
  over: false,
  hoverAngle: null,
  preview: null,
  link: false,
  seed: 0,
  pendingCode: '',
  online: null
};

const DIFFICULTIES = {
  easy: { label: 'ROOKIE', angle: 7.5, power: 8, think: 1.55, smart: 0.18, blurb: 'A loose cannon. In the most literal sense.' },
  normal: { label: 'VETERAN', angle: 3.4, power: 4, think: 1.25, smart: 0.55, blurb: 'A steady gunner. Takes the odd wild shot.' },
  hard: { label: 'ELITE', angle: 1.1, power: 1.6, think: 0.95, smart: 0.9, blurb: 'Has already calculated your funeral.' }
};

function schedule(delay, fn) {
  state.timers.push({ at: state.time + delay, fn });
}

function updateTimers() {
  if (!state.timers.length) return;
  const due = [];
  state.timers = state.timers.filter(t => {
    if (state.time >= t.at) { due.push(t); return false; }
    return true;
  });
  due.forEach(t => { try { t.fn(); } catch (err) { console.error(err); } });
}

function clearTimers() {
  state.timers.length = 0;
}

/* ============================================================
   TERRAIN — destructible, pixel-perfect
   ============================================================ */
const maskCanvas = document.createElement('canvas');
maskCanvas.width = W; maskCanvas.height = H;
const maskCtx = maskCanvas.getContext('2d', { willReadFrequently: true });

const terrainCanvas = document.createElement('canvas');
terrainCanvas.width = W; terrainCanvas.height = H;
const terrainCtx = terrainCanvas.getContext('2d');

const dirtCanvas = document.createElement('canvas');
dirtCanvas.width = W; dirtCanvas.height = H;
const dirtCtx = dirtCanvas.getContext('2d');

const dirtLayer = document.createElement('canvas');
dirtLayer.width = W; dirtLayer.height = H;
const dirtLayerCtx = dirtLayer.getContext('2d');

const grassMottle = document.createElement('canvas');
grassMottle.width = W; grassMottle.height = H;
const grassMottleCtx = grassMottle.getContext('2d');

let alphaGrid = new Uint8Array(W * H);
let heights = new Float32Array(W);
let bladeData = [];
let terrainDirty = false;
let tankAnchors = { player: 200, enemy: 1240 };

function updateAlphaFull() {
  const data = maskCtx.getImageData(0, 0, W, H).data;
  for (let i = 0, p = 3; i < W * H; i++, p += 4) {
    alphaGrid[i] = data[p] > 100 ? 1 : 0;
  }
}

function updateAlphaRegion(x, y, r) {
  const x0 = clamp(Math.floor(x - r), 0, W - 1);
  const y0 = clamp(Math.floor(y - r), 0, H - 1);
  const x1 = clamp(Math.ceil(x + r), 0, W - 1);
  const y1 = clamp(Math.ceil(y + r), 0, H - 1);
  const w = x1 - x0 + 1;
  const h = y1 - y0 + 1;
  if (w <= 0 || h <= 0) return;
  const data = maskCtx.getImageData(x0, y0, w, h).data;
  for (let row = 0; row < h; row++) {
    const gridRow = (y0 + row) * W;
    const dataRow = row * w * 4;
    for (let col = 0; col < w; col++) {
      alphaGrid[gridRow + x0 + col] = data[dataRow + col * 4 + 3] > 100 ? 1 : 0;
    }
  }
}

function isSolid(x, y) {
  const ix = x | 0;
  const iy = y | 0;
  if (ix < 0 || ix >= W || iy < 0 || iy >= H) return false;
  return alphaGrid[iy * W + ix] === 1;
}

function groundAt(x) {
  const ix = clamp(x | 0, 0, W - 1);
  for (let y = 0; y < H; y++) {
    if (alphaGrid[y * W + ix]) return y;
  }
  return H;
}

function generateTerrain(seed, pX, eX) {
  const rnd = mulberry32(seed);
  const style = (rnd() * 7) | 0;
  const flip = rnd() < 0.5;
  const gauss = (x, cx, w) => Math.exp(-Math.pow((x - cx) / w, 2));
  const superGauss = (x, cx, w, p) => Math.exp(-Math.pow(Math.abs(x - cx) / w, p));

  const ph = [];
  for (let i = 0; i < 8; i++) ph.push(rnd() * TAU);

  // Randomized multi-octave wave parameters so no two maps share the same cadence.
  const f1 = 0.0022 + rnd() * 0.0026;
  const f2 = 0.0062 + rnd() * 0.0055;
  const f3 = 0.015 + rnd() * 0.011;
  const f4 = 0.032 + rnd() * 0.022;
  const a1 = 26 + rnd() * 44;
  const a2 = 14 + rnd() * 24;
  const a3 = 6 + rnd() * 11;
  const a4 = 2.5 + rnd() * 5;
  const ridgeAmt = style === 5 ? 8 + rnd() * 12 : 16 + rnd() * 26;
  const ridgeFreq = 0.007 + rnd() * 0.009;

  // Extra random localized hills & gullies layered onto every archetype.
  const features = [];
  const featCount = 2 + ((rnd() * 3) | 0);
  for (let i = 0; i < featCount; i++) {
    features.push({
      cx: W * (0.14 + rnd() * 0.72),
      h: (rnd() < 0.52 ? -1 : 1) * (35 + rnd() * 75),
      w: 55 + rnd() * 115
    });
  }

  // Style-specific macro geometry.
  let base = 540 + rnd() * 65;
  const cfg = {};
  if (style === 0) {
    // Towering central spire / mountain barrier.
    base = 580 + rnd() * 65;
    cfg.cx = W * (0.37 + rnd() * 0.26);
    cfg.h = 225 + rnd() * 110;
    cfg.w = 105 + rnd() * 115;
    cfg.crown = 38 + rnd() * 52;
    cfg.cx2 = cfg.cx + (rnd() < 0.5 ? -1 : 1) * (150 + rnd() * 130);
    cfg.h2 = 85 + rnd() * 95;
    cfg.w2 = 70 + rnd() * 80;
    cfg.dipX = W * (0.2 + rnd() * 0.6);
    cfg.dipH = 45 + rnd() * 60;
  } else if (style === 1) {
    // Deep canyon between opposing high bluffs, optional central pillar.
    base = 405 + rnd() * 75;
    cfg.cx = W * (0.41 + rnd() * 0.18);
    cfg.depth = 235 + rnd() * 105;
    cfg.w = 195 + rnd() * 135;
    cfg.pow = 2.1 + rnd() * 0.9;
    cfg.pillar = rnd() < 0.55;
    cfg.px = cfg.cx + (rnd() - 0.5) * 90;
    cfg.ph = 120 + rnd() * 150;
    cfg.pw = 40 + rnd() * 52;
  } else if (style === 2) {
    // Twin or triple jagged peaks with deep saddles.
    base = 585 + rnd() * 65;
    const count = rnd() < 0.55 ? 2 : 3;
    cfg.peaks = [];
    for (let i = 0; i < count; i++) {
      const slot = (i + 0.5) / count;
      cfg.peaks.push({
        cx: W * clamp(0.18 + slot * 0.64 + (rnd() - 0.5) * 0.1, 0.18, 0.82),
        h: 175 + rnd() * 145,
        w: 75 + rnd() * 95,
        sharp: 0.7 + rnd() * 0.7
      });
    }
    cfg.valleyX = W * (0.42 + rnd() * 0.16);
    cfg.valleyD = 65 + rnd() * 75;
  } else if (style === 3) {
    // Asymmetric high-ground cliff / terraced escarpment.
    cfg.highY = 335 + rnd() * 75;
    cfg.lowY = 570 + rnd() * 70;
    cfg.split = 0.36 + rnd() * 0.28;
    cfg.steep = 8 + rnd() * 10;
    cfg.terrace = rnd() < 0.5;
    cfg.split2 = clamp(cfg.split + 0.15 + rnd() * 0.12, 0.25, 0.78);
    cfg.coverX = cfg.split + 0.16 + rnd() * 0.16;
    cfg.coverH = 65 + rnd() * 80;
    cfg.coverW = 55 + rnd() * 65;
  } else if (style === 4) {
    // Jagged alpine / sawtooth ridge range.
    base = 545 + rnd() * 65;
    cfg.rf1 = 0.0036 + rnd() * 0.003;
    cfg.rf2 = 0.0085 + rnd() * 0.0065;
    cfg.rf3 = 0.018 + rnd() * 0.012;
    cfg.ra1 = 155 + rnd() * 85;
    cfg.ra2 = 68 + rnd() * 48;
    cfg.ra3 = 26 + rnd() * 24;
    cfg.tilt = (rnd() - 0.5) * 140;
  } else if (style === 5) {
    // Stepped mesas & steep canyon walls.
    const count = 3 + ((rnd() * 3) | 0);
    cfg.levels = [];
    cfg.cuts = [];
    for (let i = 0; i < count; i++) cfg.levels.push(330 + rnd() * 365);
    // Guarantee strong vertical contrast between adjacent mesas.
    let spread = Math.max(...cfg.levels) - Math.min(...cfg.levels);
    if (spread < 210) {
      cfg.levels[0] = 350 + rnd() * 60;
      cfg.levels[count - 1] = 590 + rnd() * 70;
    }
    for (let i = 1; i < count; i++) {
      cfg.cuts.push({
        u: (i / count) + (rnd() - 0.5) * 0.07,
        steep: 20 + rnd() * 18
      });
    }
  } else {
    // Wild rolling mountains / caldera basin.
    base = 505 + rnd() * 80;
    cfg.swellA = 115 + rnd() * 70;
    cfg.swellF = 0.003 + rnd() * 0.0035;
    cfg.bowl = rnd() < 0.5 ? 1 : -1;
    cfg.bowlA = 85 + rnd() * 95;
    cfg.extra = [];
    for (let i = 0; i < 4; i++) {
      cfg.extra.push({
        cx: W * (0.15 + rnd() * 0.7),
        h: (rnd() < 0.5 ? -1 : 1) * (85 + rnd() * 95),
        w: 65 + rnd() * 95
      });
    }
  }

  for (let x = 0; x < W; x++) {
    const u = x / W;
    const s = flip ? 1 - u : u;
    let y = base;

    if (style === 0) {
      y -= cfg.h * gauss(x, cfg.cx, cfg.w);
      const tent = Math.max(0, 1 - Math.abs(x - cfg.cx) / (cfg.w * 0.95));
      y -= cfg.crown * tent * tent;
      y -= cfg.h2 * gauss(x, cfg.cx2, cfg.w2);
      y += cfg.dipH * gauss(x, cfg.dipX, 150);
    } else if (style === 1) {
      y += cfg.depth * superGauss(x, cfg.cx, cfg.w, cfg.pow);
      if (cfg.pillar) y -= cfg.ph * gauss(x, cfg.px, cfg.pw);
    } else if (style === 2) {
      for (const pk of cfg.peaks) {
        y -= pk.h * Math.pow(gauss(x, pk.cx, pk.w), pk.sharp);
      }
      y += cfg.valleyD * gauss(x, cfg.valleyX, 140);
    } else if (style === 3) {
      if (cfg.terrace) {
        const t1 = 0.5 + 0.5 * Math.tanh((s - cfg.split) * cfg.steep);
        const t2 = 0.5 + 0.5 * Math.tanh((s - cfg.split2) * (cfg.steep * 0.9));
        y = cfg.highY + (cfg.lowY - cfg.highY) * (t1 * 0.55 + t2 * 0.45);
      } else {
        const t = 0.5 + 0.5 * Math.tanh((s - cfg.split) * cfg.steep);
        y = lerp(cfg.highY, cfg.lowY, t);
      }
      y -= cfg.coverH * gauss(s * W, cfg.coverX * W, cfg.coverW);
    } else if (style === 4) {
      const r1 = 1 - Math.abs(Math.sin(x * cfg.rf1 + ph[5]));
      const r2 = 1 - Math.abs(Math.sin(x * cfg.rf2 + ph[6]));
      const r3 = 1 - Math.abs(Math.sin(x * cfg.rf3 + ph[7]));
      y += (0.52 - r1) * cfg.ra1 * 1.45;
      y += (0.5 - r2) * cfg.ra2 * 1.3;
      y += (0.5 - r3) * cfg.ra3;
      y += (s - 0.5) * cfg.tilt;
    } else if (style === 5) {
      y = cfg.levels[0];
      for (let i = 0; i < cfg.cuts.length; i++) {
        const t = 0.5 + 0.5 * Math.tanh((s - cfg.cuts[i].u) * cfg.cuts[i].steep);
        y = lerp(y, cfg.levels[i + 1], t);
      }
    } else {
      y += cfg.swellA * Math.sin(x * cfg.swellF + ph[5]);
      y += cfg.bowl * cfg.bowlA * Math.cos((u - 0.5) * Math.PI * 1.85);
      for (const ex of cfg.extra) y += ex.h * gauss(x, ex.cx, ex.w);
    }

    // Organic multi-scale detail on top of the macro silhouette.
    const detailScale = style === 5 ? 0.42 : 1;
    y += detailScale * (
      a1 * Math.sin(x * f1 + ph[0]) +
      a2 * Math.sin(x * f2 + ph[1]) +
      a3 * Math.sin(x * f3 + ph[2]) +
      a4 * Math.sin(x * f4 + ph[3])
    );
    y -= ridgeAmt * (1 - Math.abs(Math.sin(x * ridgeFreq + ph[4])) - 0.5);
    for (const ft of features) y += ft.h * gauss(x, ft.cx, ft.w);
    y += (rnd() - 0.5) * 2.6;

    heights[x] = clamp(y, 248, 750);
  }

  // Compact, trustworthy perch for each tank — keeps surrounding cliffs and valleys dramatic.
  function flatten(cx, halfFlat, feather) {
    let sum = 0, count = 0;
    for (let x = Math.max(0, cx - 28) | 0; x <= Math.min(W - 1, cx + 28); x++) { sum += heights[x]; count++; }
    const target = clamp(sum / Math.max(1, count), 315, 646);
    for (let x = Math.max(0, cx - halfFlat - feather) | 0; x <= Math.min(W - 1, cx + halfFlat + feather); x++) {
      const d = Math.abs(x - cx);
      const t = 1 - smoothstep((d - halfFlat) / feather);
      heights[x] = lerp(heights[x], target, t);
    }
    // Keep immediate muzzle clearance from clipping into an overhanging cliff face.
    for (let x = Math.max(0, cx - 76) | 0; x <= Math.min(W - 1, cx + 76); x++) {
      const d = Math.abs(x - cx);
      if (d <= halfFlat) continue;
      const minY = target - 18 - (d - halfFlat) * 1.45;
      if (heights[x] < minY) heights[x] = minY;
    }
  }
  flatten(pX, 34, 48);
  flatten(eX, 34, 48);

  // Build the solid mask.
  maskCtx.clearRect(0, 0, W, H);
  maskCtx.fillStyle = '#ffffff';
  maskCtx.beginPath();
  maskCtx.moveTo(-2, H + 2);
  for (let x = 0; x <= W; x += 2) maskCtx.lineTo(x, heights[Math.min(x, W - 1)]);
  maskCtx.lineTo(W + 2, heights[W - 1]);
  maskCtx.lineTo(W + 2, H + 2);
  maskCtx.closePath();
  maskCtx.fill();

  alphaGrid.fill(0);
  updateAlphaFull();

  state.craters.length = 0;
  bladeData = [];
  for (let x = 4; x < W; x += 8) {
    const r = mulberry32(seed + x * 37);
    const count = 1 + ((r() * 3) | 0);
    for (let j = 0; j < count; j++) {
      bladeData.push({
        x: x + (r() - 0.5) * 6,
        h: 2.5 + r() * 6,
        lean: (r() - 0.5) * 6,
        shade: r(),
        warm: r()
      });
    }
  }

  buildDirtTexture(seed);
  terrainDirty = true;
  rebuildTerrain(true);
}

function buildDirtTexture(seed) {
  const rnd = mulberry32(seed ^ 0x9e3779b9);
  dirtCtx.clearRect(0, 0, W, H);
  grassMottleCtx.clearRect(0, 0, W, H);

  const g = dirtCtx.createLinearGradient(0, 220, 0, H + 80);
  g.addColorStop(0, '#a3744d');
  g.addColorStop(0.2, '#8a5c3b');
  g.addColorStop(0.5, '#68462d');
  g.addColorStop(0.76, '#48301f');
  g.addColorStop(1, '#2b1a11');
  dirtCtx.fillStyle = g;
  dirtCtx.fillRect(0, 0, W, H);

  // Sun-side warmth across the soil.
  const wash = dirtCtx.createLinearGradient(0, 0, W, 0);
  wash.addColorStop(0, 'rgba(22, 12, 16, .07)');
  wash.addColorStop(0.45, 'rgba(22, 12, 16, 0)');
  wash.addColorStop(1, 'rgba(255, 164, 98, .055)');
  dirtCtx.fillStyle = wash;
  dirtCtx.fillRect(0, 0, W, H);

  // Broad, soft colour blooms break up the gradient.
  for (let i = 0; i < 160; i++) {
    const x = rnd() * W;
    const y = 230 + rnd() * (H - 210);
    const r = 50 + rnd() * 180;
    const light = rnd() > 0.4;
    const rg = dirtCtx.createRadialGradient(x, y, 0, x, y, r);
    rg.addColorStop(0, light
      ? `rgba(206, 150, 99, ${0.04 + rnd() * 0.06})`
      : `rgba(25, 14, 9, ${0.04 + rnd() * 0.07})`);
    rg.addColorStop(1, 'rgba(0, 0, 0, 0)');
    dirtCtx.fillStyle = rg;
    dirtCtx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // Broad sediment bands, gently undulating and broken up.
  for (let b = 0; b < 8; b++) {
    const yBase = 260 + b * 66 + rnd() * 22;
    const phase = rnd() * TAU;
    dirtCtx.beginPath();
    dirtCtx.moveTo(-20, H);
    for (let x = -20; x <= W + 20; x += 32) {
      const yy = yBase + Math.sin(x * 0.003 + phase) * (10 + b * 2) + Math.sin(x * 0.009 + b) * 4;
      dirtCtx.lineTo(x, yy);
    }
    dirtCtx.lineTo(W + 20, H);
    dirtCtx.closePath();
    dirtCtx.fillStyle = b % 2
      ? 'rgba(31, 18, 11, .045)'
      : 'rgba(214, 160, 108, .035)';
    dirtCtx.fill();
  }

  // Fine mineral grain.
  for (let i = 0; i < 20000; i++) {
    const x = (rnd() * W) | 0;
    const y = (230 + rnd() * (H - 225)) | 0;
    const s = rnd() < 0.8 ? 1 : (rnd() < 0.75 ? 2 : 3);
    const light = rnd() > 0.5;
    dirtCtx.fillStyle = light
      ? `rgba(238, 192, 138, ${0.03 + rnd() * 0.07})`
      : `rgba(20, 10, 6, ${0.04 + rnd() * 0.08})`;
    dirtCtx.fillRect(x, y, s, s);
  }

  // Mica flecks catch the last of the light.
  for (let i = 0; i < 300; i++) {
    dirtCtx.fillStyle = `rgba(255, 226, 182, ${0.12 + rnd() * 0.2})`;
    dirtCtx.fillRect((rnd() * W) | 0, (240 + rnd() * (H - 250)) | 0, 1.4, 1.4);
  }

  // Wandering sediment veins — irregular, low contrast.
  for (let i = 0; i < 10; i++) {
    const y0 = 260 + i * 52 + rnd() * 26;
    const phase = rnd() * TAU;
    const amp = 4 + rnd() * 10;
    dirtCtx.beginPath();
    for (let x = -20; x <= W + 20; x += 24) {
      const yy = y0 + Math.sin(x * 0.0045 + phase) * amp + Math.sin(x * 0.013 + i) * 2.5 + (rnd() - 0.5) * 3;
      if (x === -20) dirtCtx.moveTo(x, yy);
      else dirtCtx.lineTo(x, yy);
    }
    dirtCtx.strokeStyle = `rgba(26, 15, 9, ${0.035 + rnd() * 0.035})`;
    dirtCtx.lineWidth = 5 + rnd() * 10;
    dirtCtx.lineCap = 'round';
    dirtCtx.stroke();
  }

  // Fine roots reaching down from the grass line.
  for (let i = 0; i < 48; i++) {
    const x = rnd() * W;
    const y = heights[clamp(x | 0, 0, W - 1)] + 10 + rnd() * 26;
    const len = 22 + rnd() * 70;
    dirtCtx.beginPath();
    dirtCtx.moveTo(x, y);
    dirtCtx.bezierCurveTo(
      x + rnd() * 26 - 13, y + len * 0.3,
      x + rnd() * 30 - 15, y + len * 0.72,
      x + (rnd() - 0.5) * 44, y + len
    );
    dirtCtx.strokeStyle = `rgba(204, 157, 108, ${0.055 + rnd() * 0.06})`;
    dirtCtx.lineWidth = 0.8 + rnd() * 1;
    dirtCtx.stroke();
    if (rnd() > 0.55) {
      const bx = x + (rnd() - 0.5) * 18;
      const by = y + len * (0.45 + rnd() * 0.3);
      dirtCtx.beginPath();
      dirtCtx.moveTo(bx, by);
      dirtCtx.quadraticCurveTo(bx + 8 + rnd() * 10, by + 8, bx + 12 + rnd() * 14, by + 16);
      dirtCtx.strokeStyle = 'rgba(204, 157, 108, .045)';
      dirtCtx.lineWidth = 0.8;
      dirtCtx.stroke();
    }
  }

  // Angular embedded stones with a sun-side highlight.
  for (let i = 0; i < 105; i++) {
    const x = rnd() * W;
    const y = 240 + rnd() * (H - 230);
    const r = 3 + rnd() * 11;
    const sides = 5 + ((rnd() * 3) | 0);
    const rot = rnd() * TAU;
    dirtCtx.save();
    dirtCtx.translate(x, y);
    dirtCtx.beginPath();
    for (let j = 0; j < sides; j++) {
      const a = rot + (j / sides) * TAU;
      const rr = r * (0.68 + rnd() * 0.5);
      const px = Math.cos(a) * rr;
      const py = Math.sin(a) * rr * 0.66;
      if (j === 0) dirtCtx.moveTo(px, py);
      else dirtCtx.lineTo(px, py);
    }
    dirtCtx.closePath();
    dirtCtx.fillStyle = `rgba(35, 20, 13, ${0.42 + rnd() * 0.26})`;
    dirtCtx.fill();
    dirtCtx.strokeStyle = 'rgba(18, 9, 6, .28)';
    dirtCtx.lineWidth = 0.9;
    dirtCtx.stroke();
    dirtCtx.beginPath();
    dirtCtx.ellipse(-r * 0.2, -r * 0.28, r * 0.5, r * 0.24, -0.5, 0, TAU);
    dirtCtx.fillStyle = 'rgba(218, 168, 118, .16)';
    dirtCtx.fill();
    dirtCtx.restore();
  }

  // A few hairline cracks.
  for (let i = 0; i < 24; i++) {
    let x = rnd() * W;
    let y = 260 + rnd() * 510;
    dirtCtx.beginPath();
    dirtCtx.moveTo(x, y);
    for (let j = 0; j < 4; j++) {
      x += (rnd() - 0.5) * 22;
      y += 6 + rnd() * 13;
      dirtCtx.lineTo(x, y);
    }
    dirtCtx.strokeStyle = 'rgba(16, 9, 6, .2)';
    dirtCtx.lineWidth = 1;
    dirtCtx.stroke();
  }

  // Depth shadow near the bottom of the frame.
  const depth = dirtCtx.createLinearGradient(0, 690, 0, H);
  depth.addColorStop(0, 'rgba(16, 10, 7, 0)');
  depth.addColorStop(1, 'rgba(12, 7, 5, .3)');
  dirtCtx.fillStyle = depth;
  dirtCtx.fillRect(0, 690, W, H - 690);

  // Mottling for the green ribbon the dirt layer leaves exposed.
  const gr = mulberry32(seed ^ 0x85ebca6b);
  for (let i = 0; i < 520; i++) {
    const x = gr() * W;
    const y = 230 + gr() * (H - 230);
    const r = 8 + gr() * 46;
    const warm = gr() > 0.5;
    const rg = grassMottleCtx.createRadialGradient(x, y, 0, x, y, r);
    rg.addColorStop(0, warm
      ? `rgba(172, 201, 100, ${0.1 + gr() * 0.13})`
      : `rgba(20, 52, 24, ${0.1 + gr() * 0.14})`);
    rg.addColorStop(1, 'rgba(0, 0, 0, 0)');
    grassMottleCtx.fillStyle = rg;
    grassMottleCtx.fillRect(x - r, y - r, r * 2, r * 2);
  }
}

function rebuildTerrain(force = false) {
  if (!terrainDirty && !force) return;
  terrainDirty = false;
  const tctx = terrainCtx;

  tctx.save();
  tctx.globalCompositeOperation = 'source-over';
  tctx.clearRect(0, 0, W, H);

  // Grass silhouette
  tctx.drawImage(maskCanvas, 0, 0);
  tctx.globalCompositeOperation = 'source-in';
  const grass = tctx.createLinearGradient(0, 240, 0, H);
  grass.addColorStop(0, '#96bd68');
  grass.addColorStop(0.18, '#739f4f');
  grass.addColorStop(0.48, '#517b3d');
  grass.addColorStop(0.76, '#3a5a30');
  grass.addColorStop(1, '#283f26');
  tctx.fillStyle = grass;
  tctx.fillRect(0, 0, W, H);

  // Organic mottling in the exposed green ribbon.
  tctx.globalCompositeOperation = 'source-atop';
  tctx.drawImage(grassMottle, 0, 0);

  // Dirt body, shifted down to reveal a ribbon of grass on every surface.
  dirtLayerCtx.clearRect(0, 0, W, H);
  dirtLayerCtx.globalCompositeOperation = 'source-over';
  dirtLayerCtx.drawImage(dirtCanvas, 0, 0);
  dirtLayerCtx.globalCompositeOperation = 'destination-in';
  dirtLayerCtx.drawImage(maskCanvas, 0, 0);
  dirtLayerCtx.globalCompositeOperation = 'source-over';

  tctx.globalCompositeOperation = 'source-over';
  tctx.drawImage(dirtLayer, 0, 13);

  // A dark seam where grass meets soil.
  tctx.globalCompositeOperation = 'source-atop';
  tctx.drawImage(dirtLayer, 0, 11);
  tctx.globalAlpha = 0.08;
  tctx.fillStyle = '#1a2b14';
  tctx.fillRect(0, 0, W, H);
  tctx.globalAlpha = 1;

  // Occasional scuffed soil breaking up the green ribbon.
  {
    const br = mulberry32(991);
    for (let x = 70; x < W; x += 90 + br() * 190) {
      const y = groundAt(x);
      if (y >= H - 8) continue;
      const rw = 7 + br() * 17;
      const rh = 3 + br() * 3.4;
      tctx.save();
      tctx.globalCompositeOperation = 'source-atop';
      tctx.beginPath();
      tctx.ellipse(x, y + 1, rw, rh, 0, 0, TAU);
      tctx.clip();
      tctx.drawImage(dirtCanvas, 0, 13);
      tctx.restore();
    }
  }

  // Grass blades and surface highlight
  tctx.globalCompositeOperation = 'source-over';
  for (const b of bladeData) {
    const y = groundAt(b.x);
    if (y >= H - 1) continue;
    const bright = b.shade > 0.55;
    const alpha = bright ? 0.22 + b.shade * 0.28 : 0.24 + b.shade * 0.3;
    tctx.strokeStyle = bright
      ? (b.warm > 0.55 ? `rgba(176, 205, 112, ${alpha})` : `rgba(136, 175, 92, ${alpha})`)
      : `rgba(29, 56, 25, ${alpha})`;
    tctx.lineWidth = 0.9 + b.shade * 0.6;
    tctx.beginPath();
    tctx.moveTo(b.x + 0.4, y + 1);
    tctx.quadraticCurveTo(b.x + b.lean * 0.5, y - b.h * 0.55, b.x + b.lean, y - b.h);
    tctx.stroke();
    if (bright) {
      tctx.strokeStyle = `rgba(207, 226, 148, ${alpha * 0.35})`;
      tctx.lineWidth = 0.6;
      tctx.beginPath();
      tctx.moveTo(b.x + 0.4, y + 0.5);
      tctx.quadraticCurveTo(b.x + b.lean * 0.5, y - b.h * 0.55, b.x + b.lean, y - b.h);
      tctx.stroke();
    }
  }

  // Rim light on sun-facing slopes, shade on the lee side.
  for (const mode of ['light', 'shade']) {
    tctx.beginPath();
    let open = false;
    for (let x = 1; x < W; x += 3) {
      const y = groundAt(x);
      if (y >= H) { open = false; continue; }
      const slope = groundAt(x + 3) - groundAt(x - 3);
      const use = mode === 'light' ? slope > -1.5 : slope <= -1.5;
      if (!use) { open = false; continue; }
      if (!open) { tctx.moveTo(x, y + 0.5); open = true; }
      else tctx.lineTo(x, y + 0.5);
    }
    tctx.strokeStyle = mode === 'light' ? 'rgba(214, 232, 163, .22)' : 'rgba(25, 43, 21, .22)';
    tctx.lineWidth = mode === 'light' ? 1.2 : 1.3;
    tctx.stroke();
  }

  // A few tiny wildflowers for a little life along the ridge.
  {
    const fr = mulberry32(4242);
    for (let x = 90; x < W; x += 150 + fr() * 190) {
      const y = groundAt(x);
      if (y >= H - 3) continue;
      if (Math.abs(groundAt(x + 3) - groundAt(x - 3)) > 3.2) continue;
      tctx.strokeStyle = 'rgba(52, 82, 40, .4)';
      tctx.lineWidth = 0.8;
      tctx.beginPath();
      tctx.moveTo(x + 0.5, y + 1);
      tctx.quadraticCurveTo(x + 1, y - 3, x + fr() * 2 - 1, y - 5);
      tctx.stroke();
      tctx.fillStyle = fr() > 0.4 ? 'rgba(244, 225, 165, .6)' : 'rgba(232, 178, 191, .5)';
      const fxp = x + 0.5;
      const fyp = y - 5.5;
      tctx.beginPath();
      tctx.arc(fxp, fyp, 0.9, 0, TAU);
      tctx.fill();
      tctx.globalAlpha = 0.5;
      tctx.beginPath();
      tctx.arc(fxp - 1.4, fyp + 0.7, 0.65, 0, TAU);
      tctx.arc(fxp + 1.3, fyp + 0.5, 0.65, 0, TAU);
      tctx.fill();
      tctx.globalAlpha = 1;
    }
  }

  // Scorched lips
  tctx.globalCompositeOperation = 'source-atop';
  for (const c of state.craters) {
    const sg = tctx.createRadialGradient(c.x, c.y, c.r * 0.25, c.x, c.y, c.r * 1.35);
    sg.addColorStop(0, 'rgba(20, 12, 8, 0)');
    sg.addColorStop(0.55, 'rgba(28, 18, 12, 0)');
    sg.addColorStop(0.76, 'rgba(45, 27, 17, .48)');
    sg.addColorStop(0.9, 'rgba(22, 13, 9, .55)');
    sg.addColorStop(1, 'rgba(0, 0, 0, 0)');
    tctx.fillStyle = sg;
    tctx.beginPath();
    tctx.arc(c.x, c.y, c.r * 1.35, 0, TAU);
    tctx.fill();
  }

  tctx.restore();
}

function carveTerrain(x, y, radius) {
  const r = radius;
  maskCtx.save();
  maskCtx.globalCompositeOperation = 'destination-out';
  maskCtx.fillStyle = '#000';
  const rnd = mulberry32((x * 19 + y * 53 + r * 7) | 0);

  for (let lobe = 0; lobe < 2; lobe++) {
    maskCtx.beginPath();
    const ox = (rnd() - 0.5) * r * 0.16;
    const oy = (rnd() - 0.5) * r * 0.12;
    const points = 26;
    for (let i = 0; i <= points; i++) {
      const a = i / points * TAU;
      const rr = r * (0.84 + rnd() * 0.15) * (lobe ? 0.72 : 1);
      const px = x + ox + Math.cos(a) * rr;
      const py = y + oy + Math.sin(a) * rr;
      if (i === 0) maskCtx.moveTo(px, py);
      else maskCtx.lineTo(px, py);
    }
    maskCtx.closePath();
    maskCtx.fill();
  }
  // A central pass guarantees a clean bowl.
  maskCtx.beginPath();
  maskCtx.arc(x, y, r * 0.82, 0, TAU);
  maskCtx.fill();
  maskCtx.restore();

  updateAlphaRegion(x, y, r * 1.12);
  state.craters.push({ x, y, r });
  // Every hole must survive for link duels to rebuild the same field.
  if (state.craters.length > 140) state.craters.shift();
  terrainDirty = true;
}

/* ============================================================
   SCENERY
   ============================================================ */
let scenery = null;

function makeCloudSprite(seed) {
  const c = document.createElement('canvas');
  c.width = 380; c.height = 150;
  const g = c.getContext('2d');
  const rnd = mulberry32(seed);
  const puffs = 12;
  for (let i = 0; i < puffs; i++) {
    const x = 70 + rnd() * 240;
    const y = 72 + (rnd() - 0.5) * 34;
    const r = 28 + rnd() * 45;
    const grd = g.createRadialGradient(x, y, 0, x, y, r);
    const warm = rnd();
    grd.addColorStop(0, warm > 0.6 ? 'rgba(255, 214, 196, .24)' : 'rgba(214, 204, 240, .22)');
    grd.addColorStop(0.55, 'rgba(205, 197, 230, .1)');
    grd.addColorStop(1, 'rgba(205, 197, 230, 0)');
    g.fillStyle = grd;
    g.beginPath();
    g.arc(x, y, r, 0, TAU);
    g.fill();
  }
  return c;
}

function makeMountainLayer(seed, opts) {
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  const rnd = mulberry32(seed);
  const pts = [];
  const step = opts.step;
  let y = opts.base;
  for (let x = -40; x <= W + 40; x += step) {
    y += (rnd() - 0.5) * opts.rough;
    y = clamp(y, opts.base - opts.amp, opts.base + 20);
    // occasional sharper peaks
    if (rnd() < 0.1) y -= rnd() * opts.amp * 0.4;
    pts.push({ x, y });
  }
  // smooth once
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 1; i < pts.length - 1; i++) {
      pts[i].y = (pts[i - 1].y + pts[i].y * 2 + pts[i + 1].y) / 4;
    }
  }

  const traceRidge = (offset = 0) => {
    g.beginPath();
    g.moveTo(-40, pts[0].y + offset);
    for (const p of pts) g.lineTo(p.x, p.y + offset);
    g.lineTo(W + 40, pts[pts.length - 1].y + offset);
  };

  g.save();
  traceRidge();
  g.lineTo(W + 40, H + 10);
  g.lineTo(-40, H + 10);
  g.closePath();
  const grd = g.createLinearGradient(0, opts.base - opts.amp, 0, H);
  grd.addColorStop(0, opts.top);
  grd.addColorStop(0.5, opts.mid);
  grd.addColorStop(1, opts.bottom);
  g.fillStyle = grd;
  g.fill();
  g.clip();

  // atmospheric haze at the feet
  const haze = g.createLinearGradient(0, opts.base - 30, 0, H);
  haze.addColorStop(0, 'rgba(255, 187, 143, 0)');
  haze.addColorStop(0.55, 'rgba(255, 173, 132, .05)');
  haze.addColorStop(1, 'rgba(38, 24, 40, .18)');
  g.fillStyle = haze;
  g.fillRect(0, 0, W, H);

  // sun-side warm wash, so the silhouettes feel lit from the right
  const warm = g.createLinearGradient(W * 0.32, 0, W, 0);
  warm.addColorStop(0, 'rgba(255, 180, 133, 0)');
  warm.addColorStop(0.65, 'rgba(255, 184, 132, .028)');
  warm.addColorStop(1, 'rgba(255, 194, 138, .075)');
  g.fillStyle = warm;
  g.fillRect(0, 0, W, H);

  // soft internal ridge bands give each layer some depth
  const bandRnd = mulberry32(seed ^ 0x51ed);
  for (let i = 0; i < 3; i++) {
    const off = 46 + i * 58 + bandRnd() * 26;
    traceRidge(off);
    g.strokeStyle = `rgba(10, 8, 18, ${0.055 - i * 0.012})`;
    g.lineWidth = 18 + i * 8;
    g.stroke();
  }
  g.restore();

  // Rim light along the crest — strongest on the sun-facing side.
  const rim = g.createLinearGradient(0, 0, W, 0);
  rim.addColorStop(0, 'rgba(255, 198, 158, .015)');
  rim.addColorStop(0.45, 'rgba(255, 194, 150, .09)');
  rim.addColorStop(0.72, 'rgba(255, 202, 158, .22)');
  rim.addColorStop(1, 'rgba(255, 186, 144, .06)');
  g.save();
  traceRidge();
  g.strokeStyle = rim;
  g.lineWidth = 1.5;
  g.stroke();
  g.globalAlpha = 0.35;
  g.lineWidth = 4;
  g.stroke();
  g.restore();
  return c;
}

function buildScenery(seed) {
  const rnd = mulberry32(seed * 3 + 17);
  const stars = [];
  for (let i = 0; i < 85; i++) {
    stars.push({
      x: rnd() * W,
      y: rnd() * 390,
      r: 0.5 + rnd() * 1.4,
      a: 0.18 + rnd() * 0.5,
      ph: rnd() * TAU,
      speed: 0.3 + rnd() * 1.1
    });
  }

  const clouds = [];
  for (let i = 0; i < 7; i++) {
    clouds.push({
      x: rnd() * (W + 500) - 250,
      y: 100 + rnd() * 300,
      scale: 0.55 + rnd() * 0.9,
      alpha: 0.28 + rnd() * 0.32,
      speed: 2 + rnd() * 5,
      sprite: makeCloudSprite((seed + i * 931) | 0),
      flip: rnd() > 0.5
    });
  }

  const motes = [];
  for (let i = 0; i < 44; i++) {
    motes.push({
      x: rnd() * W,
      y: rnd() * H,
      r: 0.5 + rnd() * 1.7,
      a: 0.04 + rnd() * 0.16,
      ph: rnd() * TAU,
      speed: 3 + rnd() * 9
    });
  }

  const streaks = [];
  for (let i = 0; i < 18; i++) {
    streaks.push({
      x: rnd() * W,
      y: 120 + rnd() * 500,
      len: 20 + rnd() * 70,
      a: 0.03 + rnd() * 0.09,
      speed: 0.35 + rnd() * 0.8,
      wob: rnd() * TAU
    });
  }

  const birds = [];
  for (let i = 0; i < 4; i++) {
    birds.push({
      x: rnd() * W,
      y: 190 + rnd() * 150,
      ph: rnd() * TAU,
      speed: 8 + rnd() * 10,
      scale: 0.6 + rnd() * 0.7
    });
  }

  scenery = {
    stars,
    clouds,
    motes,
    streaks,
    birds,
    mountains: [
      makeMountainLayer(seed + 11, { step: 46, rough: 42, base: 612, amp: 165, top: '#67506f', mid: '#4b3b5a', bottom: '#352c46', rim: 'rgba(255, 190, 150, .1)' }),
      makeMountainLayer(seed + 29, { step: 54, rough: 54, base: 662, amp: 150, top: '#493854', mid: '#322741', bottom: '#251d34', rim: 'rgba(255, 184, 145, .08)' }),
      makeMountainLayer(seed + 47, { step: 62, rough: 48, base: 708, amp: 118, top: '#342741', mid: '#221a30', bottom: '#171122', rim: 'rgba(255, 179, 140, .06)' })
    ]
  };
}

function updateScenery(dt) {
  if (!scenery) return;
  const wind = state.mode === 'battle' ? state.windDisplay : 1.2;
  for (const c of scenery.clouds) {
    c.x += (c.speed + wind * 1.4) * dt;
    if (c.x > W + 300) c.x = -450;
    if (c.x < -480) c.x = W + 300;
  }
  for (const s of scenery.streaks) {
    s.x += (wind * 6 + 12) * s.speed * dt;
    if (s.x > W + 100) s.x = -80;
    if (s.x < -100) s.x = W + 80;
  }
  for (const b of scenery.birds) {
    b.x += b.speed * dt;
    if (b.x > W + 50) b.x = -50;
  }
  for (const m of scenery.motes) {
    m.x += (wind * 2 + Math.sin(state.time * 0.3 + m.ph) * 4) * dt;
    m.y += Math.sin(state.time * 0.5 + m.ph) * 2 * dt;
    if (m.x > W + 10) m.x = -10;
    if (m.x < -10) m.x = W + 10;
  }
}

function drawBackground() {
  const t = state.time;

  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#12142b');
  sky.addColorStop(0.24, '#262544');
  sky.addColorStop(0.46, '#50415d');
  sky.addColorStop(0.62, '#93615f');
  sky.addColorStop(0.72, '#d18a6c');
  sky.addColorStop(0.8, '#f4b984');
  sky.addColorStop(0.9, '#c48368');
  sky.addColorStop(1, '#5c4050');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  // Low sun — a soft atmospheric bloom with a warmer, layered core.
  const sunX = 1070, sunY = 468;
  const glow = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, 430);
  glow.addColorStop(0, 'rgba(255, 219, 167, .5)');
  glow.addColorStop(0.18, 'rgba(255, 195, 137, .3)');
  glow.addColorStop(0.45, 'rgba(244, 150, 110, .12)');
  glow.addColorStop(1, 'rgba(240, 142, 102, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(sunX - 450, sunY - 450, 900, 900);

  // thin lens bloom across the sun disc
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  ctx.translate(sunX, sunY + 6);
  ctx.scale(1, 0.06);
  const streak = ctx.createRadialGradient(0, 0, 0, 0, 0, 300);
  streak.addColorStop(0, 'rgba(255, 225, 180, .22)');
  streak.addColorStop(0.42, 'rgba(255, 208, 156, .08)');
  streak.addColorStop(1, 'rgba(255, 200, 150, 0)');
  ctx.fillStyle = streak;
  ctx.beginPath();
  ctx.arc(0, 0, 300, 0, TAU);
  ctx.fill();
  ctx.restore();

  const sunDisc = ctx.createRadialGradient(sunX - 14, sunY - 16, 2, sunX, sunY, 55);
  sunDisc.addColorStop(0, '#fffdf3');
  sunDisc.addColorStop(0.42, '#fff0c7');
  sunDisc.addColorStop(0.78, '#ffdda4');
  sunDisc.addColorStop(1, 'rgba(255, 196, 132, .72)');
  ctx.fillStyle = sunDisc;
  ctx.beginPath();
  ctx.arc(sunX, sunY, 53, 0, TAU);
  ctx.fill();
  ctx.globalAlpha = 0.38;
  ctx.fillStyle = '#fffdf0';
  ctx.beginPath();
  ctx.arc(sunX - 11, sunY - 13, 30, 0, TAU);
  ctx.fill();
  ctx.globalAlpha = 1;

  // Stars
  for (const s of scenery.stars) {
    const tw = 0.55 + 0.45 * Math.sin(t * s.speed + s.ph);
    ctx.globalAlpha = s.a * tw * (1 - s.y / 500);
    ctx.fillStyle = '#fff4dd';
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, TAU);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Clouds
  for (const c of scenery.clouds) {
    ctx.save();
    ctx.globalAlpha = c.alpha;
    ctx.translate(c.x, c.y);
    ctx.scale(c.flip ? -c.scale : c.scale, c.scale);
    ctx.drawImage(c.sprite, -190, -75);
    ctx.restore();
  }

  // Birds
  ctx.strokeStyle = 'rgba(42, 30, 44, .45)';
  ctx.lineWidth = 1.5;
  for (const b of scenery.birds) {
    const flap = Math.sin(t * 2.2 + b.ph) * 3;
    ctx.save();
    ctx.translate(b.x, b.y + Math.sin(t * 0.4 + b.ph) * 6);
    ctx.scale(b.scale, b.scale);
    ctx.beginPath();
    ctx.moveTo(-7, flap);
    ctx.quadraticCurveTo(-3, -2, 0, 0);
    ctx.quadraticCurveTo(3, -2, 7, flap);
    ctx.stroke();
    ctx.restore();
  }

  // Mountain layers
  scenery.mountains.forEach((layer, i) => {
    ctx.save();
    ctx.globalAlpha = [0.92, 0.95, 1][i];
    ctx.drawImage(layer, Math.sin(t * 0.02 + i * 2) * (2 + i), 0);
    ctx.restore();
  });

  // Warm horizon haze — fades in fully transparent so there is never a seam.
  const haze = ctx.createLinearGradient(0, 330, 0, 780);
  haze.addColorStop(0, 'rgba(255, 183, 132, 0)');
  haze.addColorStop(0.24, 'rgba(255, 183, 132, .05)');
  haze.addColorStop(0.46, 'rgba(255, 172, 120, .035)');
  haze.addColorStop(0.7, 'rgba(48, 30, 46, .02)');
  haze.addColorStop(1, 'rgba(20, 14, 27, .16)');
  ctx.fillStyle = haze;
  ctx.fillRect(0, 330, W, 450);

  // Wind streaks
  ctx.lineWidth = 1;
  for (const s of scenery.streaks) {
    ctx.strokeStyle = `rgba(255, 230, 201, ${s.a})`;
    ctx.beginPath();
    const bend = Math.sin(t * 0.6 + s.wob) * 4;
    ctx.moveTo(s.x, s.y);
    ctx.quadraticCurveTo(s.x + s.len * 0.5, s.y + bend, s.x + s.len, s.y);
    ctx.stroke();
  }

  // Dust motes
  for (const m of scenery.motes) {
    const a = m.a * (0.6 + 0.4 * Math.sin(t * 0.7 + m.ph));
    ctx.fillStyle = `rgba(255, 221, 174, ${a})`;
    ctx.beginPath();
    ctx.arc(m.x, m.y, m.r, 0, TAU);
    ctx.fill();
  }
}

/* ============================================================
   TANKS
   ============================================================ */
const GRAVITY = 540;

function makeTank(side, x) {
  return {
    side,
    x,
    y: groundAt(x) + 2,
    hp: 100,
    maxHp: 100,
    aimAngle: side === 'player' ? 42 : 138,
    power: 62,
    weapon: 'shell',
    ammo: makeAmmo(),
    recoil: 0,
    muzzleT: 0,
    tilt: 0,
    vy: 0,
    falling: false,
    fallStart: 0,
    alive: true,
    deathT: 0,
    smokeTimer: rand(0.3, 1.2),
    lastWeapon: 'shell',
    displayAngle: side === 'player' ? 42 : 138
  };
}

function placeTanks(pX, eX) {
  state.player = makeTank('player', pX);
  state.enemy = makeTank('enemy', eX);
}

function turretPos(t) {
  return {
    x: t.x + Math.sin(t.tilt) * 48,
    y: t.y - Math.cos(t.tilt) * 48
  };
}

function getMuzzle(t) {
  const turret = turretPos(t);
  const a = rad(t.aimAngle);
  const back = (t.recoil || 0) * 9;
  return {
    x: turret.x + Math.cos(a) * (62 - back),
    y: turret.y - Math.sin(a) * (62 - back),
    turret
  };
}

function roundRect(c, x, y, w, h, r) {
  const rr = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  c.beginPath();
  c.moveTo(x + rr, y);
  c.arcTo(x + w, y, x + w, y + h, rr);
  c.arcTo(x + w, y + h, x, y + h, rr);
  c.arcTo(x, y + h, x, y, rr);
  c.arcTo(x, y, x + w, y, rr);
  c.closePath();
}

function updateTanks(dt) {
  for (const t of [state.player, state.enemy]) {
    if (!t) continue;
    const groundY = groundAt(t.x) + 2;

    if (t.alive) {
      if (t.y < groundY - 1.5) {
        if (!t.falling) { t.falling = true; t.fallStart = t.y; }
        t.vy += 1500 * dt;
        t.y += t.vy * dt;
        if (t.y >= groundY) {
          const drop = t.y - t.fallStart;
          t.y = groundY;
          t.vy = 0;
          if (t.falling && drop > 45) {
            t.falling = false;
            const dmg = t.noFallDamage ? 0 : Math.round((drop - 45) * 0.28);
            if (dmg > 0) {
              if (drop > 80) {
                spawnDustBurst(t.x, t.y, 12);
                Sound.fall();
              }
              applyDamage(t, dmg, null, false);
            }
          }
          t.falling = false;
          t.noFallDamage = false;
        }
      } else {
        t.y = groundY;
        t.vy = 0;
        t.falling = false;
        t.noFallDamage = false;
      }
    }

    // settle tilt into the slope
    const gl = groundAt(t.x - 26);
    const gr = groundAt(t.x + 26);
    let slope = Math.atan2(gr - gl, 52);
    if (Math.abs(gr - gl) > 140) slope = 0;
    slope = clamp(slope, -0.3, 0.3);
    t.tilt += (slope - t.tilt) * Math.min(1, dt * 7);
    t.recoil = Math.max(0, t.recoil - dt * 3.6);
    t.muzzleT = Math.max(0, t.muzzleT - dt);

    if (t.alive && t.hp < 55) {
      t.smokeTimer -= dt;
      if (t.smokeTimer <= 0) {
        t.smokeTimer = rand(0.18, 0.55) * (t.hp < 25 ? 0.6 : 1);
        spawnSmoke(t.x + rand(-16, 16), t.y - rand(36, 58), rand(6, 12), rand(9, 20), 0.5);
      }
    }
    if (!t.alive) {
      t.deathT += dt;
      if (Math.random() < dt * 7) {
        spawnSmoke(t.x + rand(-22, 22), t.y - rand(6, 32), rand(6, 15), rand(12, 26), 0.7);
      }
      if (Math.random() < dt * 3) {
        spawnSpark(t.x + rand(-20, 20), t.y - rand(2, 20), rand(-20, 20), rand(-50, -10), '#ffb066', 0.5, 2);
      }
    }
  }
}

function drawTank(t) {
  if (!t) return;
  const isP = t.side === 'player';
  const alive = t.alive;
  const accent = isP ? '#5ce9c8' : '#ff8065';
  const accentDim = isP ? '#258f7a' : '#b9483d';
  const hullTop = alive ? (isP ? '#62e6c5' : '#ff957b') : '#4d4a4d';
  const hullMid = alive ? (isP ? '#2aa88e' : '#d45a4b') : '#333033';
  const hullLow = alive ? (isP ? '#155f59' : '#8f332f') : '#221f22';
  const metalTop = alive ? '#cfd8d3' : '#555158';
  const metalLow = alive ? '#5e6c70' : '#2c292e';
  const active = alive && state.turn === t.side && (state.phase === 'aim' || state.phase === 'enemyAim');

  // active ring
  if (active) {
    const pulse = 0.5 + 0.5 * Math.sin(state.time * 3.2);
    ctx.save();
    ctx.strokeStyle = isP ? `rgba(92, 233, 200, ${0.16 + pulse * 0.17})` : `rgba(255, 128, 101, ${0.16 + pulse * 0.17})`;
    ctx.lineWidth = 1.4;
    ctx.setLineDash([9, 9]);
    ctx.lineDashOffset = -state.time * 22;
    ctx.beginPath();
    ctx.ellipse(t.x, t.y + 3, 58, 14, 0, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  // shadow
  ctx.save();
  ctx.fillStyle = 'rgba(4, 5, 10, .38)';
  ctx.beginPath();
  ctx.ellipse(t.x + 4, t.y + 6, 46, 8.5, 0, 0, TAU);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.translate(t.x, t.y);
  ctx.rotate(t.tilt + (alive ? 0 : 0.1));

  const rec = (t.recoil || 0);

  // ---- treads ----
  const treadGrad = ctx.createLinearGradient(0, -32, 0, -8);
  treadGrad.addColorStop(0, alive ? '#3b414c' : '#2a272b');
  treadGrad.addColorStop(0.45, alive ? '#1d2129' : '#181619');
  treadGrad.addColorStop(1, alive ? '#0d0f14' : '#0b0a0c');
  roundRect(ctx, -44, -31, 88, 23, 11);
  ctx.fillStyle = treadGrad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(0, 0, 0, .55)';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  // tread notches
  ctx.save();
  ctx.beginPath();
  roundRect(ctx, -44, -31, 88, 23, 11);
  ctx.clip();
  ctx.strokeStyle = 'rgba(255, 255, 255, .07)';
  ctx.lineWidth = 1;
  for (let x = -40; x < 44; x += 6.5) {
    ctx.beginPath(); ctx.moveTo(x, -31); ctx.lineTo(x + 2, -8); ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(0,0,0,.4)';
  for (let x = -38; x < 44; x += 13) {
    ctx.beginPath(); ctx.moveTo(x, -31); ctx.lineTo(x, -8); ctx.stroke();
  }
  ctx.restore();

  // road wheels
  for (let i = 0; i < 5; i++) {
    const wx = -30 + i * 15;
    const wy = -19;
    const wg = ctx.createRadialGradient(wx - 2, wy - 2, 0, wx, wy, 7);
    wg.addColorStop(0, alive ? '#7c8790' : '#4e4a50');
    wg.addColorStop(0.6, alive ? '#39414c' : '#2a272b');
    wg.addColorStop(1, alive ? '#14171e' : '#121013');
    ctx.fillStyle = wg;
    ctx.beginPath();
    ctx.arc(wx, wy, 6.6, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,.5)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.25)';
    ctx.beginPath();
    ctx.arc(wx, wy, 1.4, 0, TAU);
    ctx.fill();
  }
  // skirt highlight
  ctx.strokeStyle = 'rgba(255, 255, 255, .08)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-37, -26);
  ctx.lineTo(37, -26);
  ctx.stroke();

  // ---- hull ----
  ctx.beginPath();
  ctx.moveTo(-35, -28);
  ctx.lineTo(-30, -43);
  ctx.quadraticCurveTo(-27, -48, -18, -48);
  ctx.lineTo(19, -48);
  ctx.quadraticCurveTo(28, -48, 31, -43);
  ctx.lineTo(35, -28);
  ctx.closePath();
  const hullGrad = ctx.createLinearGradient(0, -48, 0, -26);
  hullGrad.addColorStop(0, hullTop);
  hullGrad.addColorStop(0.42, hullMid);
  hullGrad.addColorStop(1, hullLow);
  ctx.fillStyle = hullGrad;
  ctx.fill();
  ctx.strokeStyle = alive ? 'rgba(255, 255, 255, .22)' : 'rgba(255,255,255,.06)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // hull shading
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(-35, -28);
  ctx.lineTo(-30, -43);
  ctx.quadraticCurveTo(-27, -48, -18, -48);
  ctx.lineTo(19, -48);
  ctx.quadraticCurveTo(28, -48, 31, -43);
  ctx.lineTo(35, -28);
  ctx.closePath();
  ctx.clip();
  ctx.fillStyle = 'rgba(8, 10, 14, .22)';
  ctx.fillRect(-40, -35, 80, 14);
  ctx.fillStyle = 'rgba(255, 255, 255, .09)';
  ctx.fillRect(-34, -47, 68, 2);
  if (!alive) {
    ctx.fillStyle = 'rgba(6, 5, 8, .35)';
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.arc(-24 + i * 10, -38 + (i % 3) * 4, 5 + i, 0, TAU);
      ctx.fill();
    }
  }
  ctx.restore();

  // stencil & details
  ctx.save();
  ctx.globalAlpha = alive ? 0.4 : 0.18;
  ctx.fillStyle = '#f7f1e4';
  ctx.font = '700 8px "Avenir Next", sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(isP ? 'P-07' : 'X-13', 23, -32);
  ctx.restore();

  ctx.fillStyle = accent;
  ctx.globalAlpha = alive ? 0.9 : 0.35;
  ctx.fillRect(-32, -39, 13, 2);
  ctx.globalAlpha = 1;

  // headlight
  const lampG = ctx.createRadialGradient(30, -36, 0, 30, -36, 5);
  lampG.addColorStop(0, alive ? 'rgba(255, 236, 170, .95)' : 'rgba(120, 110, 100, .3)');
  lampG.addColorStop(1, 'rgba(255, 236, 170, 0)');
  ctx.fillStyle = lampG;
  ctx.beginPath(); ctx.arc(30, -36, 5.5, 0, TAU); ctx.fill();
  ctx.fillStyle = alive ? '#ffe1a1' : '#5b5550';
  ctx.beginPath(); ctx.arc(30, -36, 1.7, 0, TAU); ctx.fill();

  // vents
  ctx.strokeStyle = 'rgba(0,0,0,.3)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.moveTo(-26 + i * 4, -34);
    ctx.lineTo(-24 + i * 4, -30);
    ctx.stroke();
  }

  // ---- barrel ----
  const aim = rad(t.aimAngle);
  const turretY = -48;
  ctx.save();
  ctx.translate(0, turretY);
  ctx.rotate(-aim - t.tilt);

  const back = -rec * 8;
  const barrelLen = alive ? 55 : 50;
  const barrelGrad = ctx.createLinearGradient(0, -7, 0, 6);
  barrelGrad.addColorStop(0, metalTop);
  barrelGrad.addColorStop(0.45, alive ? '#7e8b88' : '#49454c');
  barrelGrad.addColorStop(1, metalLow);
  roundRect(ctx, back - 5, -5.5, barrelLen + 10, 11, 5.5);
  ctx.fillStyle = barrelGrad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(0, 0, 0, .45)';
  ctx.lineWidth = 1;
  ctx.stroke();

  if (alive) {
    ctx.fillStyle = accentDim;
    roundRect(ctx, back + 35, -6.5, 7, 13, 2);
    ctx.fill();
    // muzzle brake
    roundRect(ctx, back + 46, -7.5, 13, 15, 4);
    ctx.fillStyle = '#242a2d';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.14)';
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,.12)';
    ctx.beginPath(); ctx.moveTo(back + 3, -3.2); ctx.lineTo(back + 40, -3.2); ctx.stroke();
    // muzzle glow
    if (t.muzzleT > 0) {
      const m = t.muzzleT / 0.12;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = m;
      const mg = getGlowSprite('#ffcf82');
      ctx.drawImage(mg, back + 52 - 30, -30, 60, 60);
      ctx.restore();
    }
  } else {
    // bent barrel
    ctx.strokeStyle = 'rgba(8, 8, 10, .6)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(back + 20, 1); ctx.lineTo(back + 40, 7); ctx.stroke();
  }
  ctx.restore();

  // ---- turret ----
  const tg = ctx.createRadialGradient(-5, turretY - 7, 0, 0, turretY, 18);
  tg.addColorStop(0, alive ? (isP ? '#8cf7db' : '#ffc0a8') : '#5a555a');
  tg.addColorStop(0.45, alive ? hullMid : '#39353a');
  tg.addColorStop(1, alive ? hullLow : '#201d21');
  ctx.fillStyle = tg;
  ctx.beginPath();
  ctx.arc(0, turretY, 16, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = alive ? 'rgba(255, 255, 255, .24)' : 'rgba(255,255,255,.05)';
  ctx.lineWidth = 1.1;
  ctx.stroke();

  // turret ring
  ctx.strokeStyle = 'rgba(0,0,0,.35)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(0, turretY, 11.5, 0.15, Math.PI - 0.15);
  ctx.stroke();

  // hatch
  ctx.fillStyle = alive ? 'rgba(10, 24, 28, .35)' : 'rgba(10,8,10,.4)';
  ctx.beginPath();
  ctx.ellipse(-4, turretY - 5, 6, 3.4, -0.3, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.11)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // antenna + pennant
  ctx.strokeStyle = alive ? 'rgba(220, 230, 220, .5)' : 'rgba(120,120,120,.25)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-13, turretY - 10);
  ctx.quadraticCurveTo(-18, turretY - 25, -16 + Math.sin(state.time * 1.4 + t.x) * 2, turretY - 36);
  ctx.stroke();
  if (alive) {
    const fx = -16 + Math.sin(state.time * 1.4 + t.x) * 2;
    const fy = turretY - 36;
    ctx.fillStyle = accent;
    ctx.globalAlpha = 0.8;
    ctx.beginPath();
    ctx.moveTo(fx, fy);
    ctx.lineTo(fx - 10, fy + 3.5);
    ctx.lineTo(fx, fy + 7);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  // impact marks when damaged
  if (t.alive && t.hp < 70) {
    ctx.fillStyle = `rgba(18, 14, 14, ${clamp((70 - t.hp) / 110, 0.1, 0.55)})`;
    const marks = t.hp < 40 ? 3 : 1;
    for (let i = 0; i < marks; i++) {
      ctx.beginPath();
      ctx.arc(-18 + i * 17, -37 + (i % 2) * 3, 3.5 + i, 0, TAU);
      ctx.fill();
    }
  }

  ctx.restore();

  // ---- world-space HP pip ----
  if (t.alive) {
    const barW = 62;
    const bx = t.x - barW / 2;
    const by = t.y - 98;
    ctx.save();
    ctx.globalAlpha = 0.92;
    roundRect(ctx, bx - 1, by - 1, barW + 2, 6, 3);
    ctx.fillStyle = 'rgba(4, 6, 11, .66)';
    ctx.fill();
    const frac = clamp(t.hp / t.maxHp, 0, 1);
    if (frac > 0) {
      ctx.shadowColor = frac < 0.3 ? 'rgba(255, 112, 86, .55)' : (isP ? 'rgba(92,233,200,.45)' : 'rgba(255,128,101,.4)');
      ctx.shadowBlur = 7;
      roundRect(ctx, bx, by, (barW) * frac, 4, 2);
      ctx.fillStyle = frac < 0.3 ? '#ff7056' : accent;
      ctx.fill();
      ctx.shadowBlur = 0;
    }
    // pointer
    ctx.fillStyle = 'rgba(4,6,11,.55)';
    ctx.beginPath();
    ctx.moveTo(t.x - 3, by + 6);
    ctx.lineTo(t.x + 3, by + 6);
    ctx.lineTo(t.x, by + 9);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

/* ============================================================
   SPRITES & PARTICLES
   ============================================================ */
const glowCache = new Map();
function getGlowSprite(color) {
  if (glowCache.has(color)) return glowCache.get(color);
  const c = document.createElement('canvas');
  c.width = c.height = 96;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(48, 48, 0, 48, 48, 48);
  grd.addColorStop(0, color);
  grd.addColorStop(0.22, color);
  grd.addColorStop(0.48, hexToRgba(color, 0.45));
  grd.addColorStop(0.78, hexToRgba(color, 0.08));
  grd.addColorStop(1, hexToRgba(color, 0));
  g.fillStyle = grd;
  g.fillRect(0, 0, 96, 96);
  glowCache.set(color, c);
  return c;
}

function hexToRgba(hex, a) {
  if (hex.startsWith('rgba') || hex.startsWith('rgb')) return hex;
  let h = hex.replace('#', '');
  if (h.length === 3) h = h.split('').map(x => x + x).join('');
  const n = parseInt(h, 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

const smokeSprite = (() => {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, 'rgba(198, 190, 198, .55)');
  grd.addColorStop(0.35, 'rgba(150, 143, 156, .32)');
  grd.addColorStop(0.7, 'rgba(110, 104, 118, .1)');
  grd.addColorStop(1, 'rgba(90, 85, 96, 0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  return c;
})();

function addParticle(p) {
  const life = p.life !== undefined ? p.life : 1;
  state.particles.push({
    type: 'smoke', x: 0, y: 0, vx: 0, vy: 0,
    life, maxLife: life, size: 6, color: '#ffffff', alpha: 0.4,
    gravity: 0, drag: 0.2, grow: 0, rot: rand(0, TAU), vr: rand(-1, 1),
    text: '', font: 16, shape: 'circle', lift: 0,
    ...p,
    maxLife: life
  });
  if (state.particles.length > 720) state.particles.splice(0, 60);
}

function spawnSmoke(x, y, size, life, alpha = 0.35, vx = 0, vy = 0) {
  addParticle({
    type: 'smoke', x, y, vx: vx + rand(-12, 12), vy: vy + rand(-18, -4),
    size, life, alpha, grow: rand(8, 18), gravity: -6, rot: rand(0, TAU), vr: rand(-0.5, 0.5)
  });
}

function spawnDustBurst(x, y, count = 14) {
  for (let i = 0; i < count; i++) {
    addParticle({
      type: 'dirt', x: x + rand(-20, 20), y: y - rand(0, 8),
      vx: rand(-110, 110), vy: rand(-230, -50), size: rand(1.5, 5),
      color: pick(['#7c5335', '#60402a', '#946641', '#4d3424']),
      gravity: 900, drag: 0.1, life: rand(0.4, 1.1), shape: 'rect'
    });
  }
  for (let i = 0; i < Math.ceil(count * 0.6); i++) {
    spawnSmoke(x + rand(-18, 18), y - rand(0, 12), rand(6, 14), rand(0.35, 0.8), 0.25);
  }
}

function spawnSpark(x, y, vx, vy, color = '#ffdda2', life = 0.5, size = 2) {
  addParticle({
    type: 'spark', x, y, vx, vy, size, color, life,
    gravity: 380, drag: 0.6, alpha: 1
  });
}

function spawnText(x, y, text, color = '#ffe6b4', size = 20, life = 1.2) {
  addParticle({
    type: 'text', x, y, vx: rand(-8, 8), vy: -36, text, color, font: size,
    life, alpha: 1, gravity: 0, drag: 0
  });
}

function spawnMuzzle(x, y, ang) {
  addParticle({
    type: 'fireball', x, y, size: 22, life: 0.14, color: '#ffdba3', grow: 60, alpha: 0.9
  });
  for (let i = 0; i < 16; i++) {
    const a = ang + rand(-0.35, 0.35);
    const s = rand(120, 460);
    spawnSpark(x, y, Math.cos(a) * s, -Math.sin(a) * s, pick(['#ffe4a8', '#ffc275', '#fff3cf']), rand(0.15, 0.45), rand(1, 2.6));
  }
  for (let i = 0; i < 6; i++) {
    spawnSmoke(x + rand(-5, 5), y + rand(-5, 5), rand(5, 10), rand(0.4, 0.9), 0.28, Math.cos(ang) * rand(30, 80), -Math.sin(ang) * rand(20, 60));
  }
}

function spawnExplosionVisuals(x, y, radius, color = '#ffb267') {
  const scale = radius / 48;
  const smokeCount = Math.min(40, Math.round(10 + scale * 9));
  const dirtCount = Math.min(50, Math.round(13 + scale * 11));
  const sparkCount = Math.min(55, Math.round(16 + scale * 12));

  for (let i = 0; i < 3; i++) {
    addParticle({
      type: 'fireball',
      x: x + rand(-radius * 0.08, radius * 0.08),
      y: y + rand(-radius * 0.08, radius * 0.08),
      size: radius * (0.28 + i * 0.12),
      life: 0.24 + i * 0.1,
      color: i === 0 ? '#fff4d4' : color,
      grow: radius * (2.2 - i * 0.3),
      alpha: 0.95
    });
  }
  addParticle({ type: 'ring', x, y, size: radius * 0.3, grow: radius * 4.2, life: 0.45, color: '#ffd9a0', alpha: 0.55 });
  addParticle({ type: 'ring', x, y, size: radius * 0.2, grow: radius * 2.6, life: 0.7, color: '#ff9e66', alpha: 0.28, delay: 0.05 });

  for (let i = 0; i < smokeCount; i++) {
    const a = rand(0, TAU);
    const s = rand(8, 90) * scale;
    addParticle({
      type: 'smoke', x: x + rand(-radius * 0.25, radius * 0.25), y: y + rand(-radius * 0.2, radius * 0.2),
      vx: Math.cos(a) * s, vy: Math.sin(a) * s - rand(20, 70),
      size: rand(9, 26) * Math.sqrt(scale), life: rand(0.6, 1.6),
      alpha: rand(0.18, 0.42), grow: rand(10, 30), gravity: -14, color: '#958b8d'
    });
  }
  for (let i = 0; i < dirtCount; i++) {
    const a = rand(-Math.PI, 0);
    const s = rand(80, 520) * Math.sqrt(scale);
    addParticle({
      type: 'dirt', x: x + rand(-radius * 0.3, radius * 0.3), y: y + rand(-radius * 0.2, radius * 0.2),
      vx: Math.cos(a) * s, vy: Math.sin(a) * s,
      size: rand(1.5, 6) * Math.min(scale, 1.7),
      color: pick(['#7c5335', '#5d3d28', '#93633e', '#402b1e', '#a2764b']),
      gravity: 850, drag: 0.12, life: rand(0.5, 1.5), shape: 'rect'
    });
  }
  for (let i = 0; i < sparkCount; i++) {
    const a = rand(0, TAU);
    const s = rand(140, 700) * Math.sqrt(scale);
    spawnSpark(
      x + rand(-radius * 0.1, radius * 0.1), y + rand(-radius * 0.1, radius * 0.1),
      Math.cos(a) * s, Math.sin(a) * s,
      pick(['#fff0c0', '#ffd383', '#ffab5c', '#ff8a50']),
      rand(0.25, 0.8), rand(1, 3.2)
    );
  }
  // dark debris
  for (let i = 0; i < Math.round(4 + scale * 3); i++) {
    const a = rand(-Math.PI, 0);
    const s = rand(100, 380);
    addParticle({
      type: 'debris', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s,
      size: rand(2, 6), length: rand(5, 16), gravity: 900, drag: 0.1,
      life: rand(0.7, 1.6), color: '#242128', rot: rand(0, TAU), vr: rand(-9, 9)
    });
  }
}

function spawnConfetti() {
  const colors = ['#5ce9c8', '#ffcb73', '#ff8065', '#f5f0e6', '#8d7dff'];
  for (let i = 0; i < 130; i++) {
    addParticle({
      type: 'confetti',
      x: rand(0, W), y: rand(-160, -10),
      vx: rand(-40, 40), vy: rand(30, 150),
      size: rand(3, 7), color: pick(colors),
      gravity: 70, drag: 0.35, life: rand(2.5, 5), alpha: 1,
      rot: rand(0, TAU), vr: rand(-7, 7), shape: 'rect', wob: rand(0, TAU)
    });
  }
}

function updateParticles(dt) {
  const arr = state.particles;
  let w = 0;
  for (let i = 0; i < arr.length; i++) {
    const p = arr[i];
    if (p.delay && p.delay > 0) { p.delay -= dt; arr[w++] = p; continue; }
    p.life -= dt;
    if (p.life <= 0) continue;
    p.vx -= p.vx * p.drag * dt;
    p.vy += p.gravity * dt;
    if (p.type === 'confetti') {
      p.vx += Math.sin(state.time * 3 + p.wob) * 26 * dt;
      p.vy = Math.min(p.vy, 130);
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.rot += p.vr * dt;
    if (p.grow) p.size += p.grow * dt;
    arr[w++] = p;
  }
  arr.length = w;
}

function particleAlpha(p) {
  const t = clamp(p.life / p.maxLife, 0, 1);
  if (p.type === 'smoke') return p.alpha * Math.pow(t, 0.65);
  if (p.type === 'fireball') return p.alpha * Math.pow(t, 0.5);
  if (p.type === 'ring') return p.alpha * t;
  if (p.type === 'text') return Math.min(1, t * 2.2) * Math.min(1, (p.maxLife - p.life) * 7);
  return p.alpha * Math.min(1, t * 2.2);
}

function drawParticles() {
  const arr = state.particles;
  ctx.save();

  // soft smoke & ground debris
  for (const p of arr) {
    if (p.delay && p.delay > 0) continue;
    if (p.type === 'smoke') {
      const a = particleAlpha(p);
      if (a <= 0.002) continue;
      ctx.globalAlpha = a;
      const s = p.size;
      ctx.drawImage(smokeSprite, p.x - s, p.y - s, s * 2, s * 2);
    } else if (p.type === 'dirt') {
      const a = particleAlpha(p);
      if (a <= 0.002) continue;
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      if (p.shape === 'rect') ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.7);
      else {
        ctx.beginPath(); ctx.arc(0, 0, p.size, 0, TAU); ctx.fill();
      }
      ctx.restore();
    } else if (p.type === 'debris') {
      const a = particleAlpha(p);
      ctx.globalAlpha = a;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.length / 2, p.size, p.length);
      ctx.restore();
    } else if (p.type === 'confetti') {
      const a = particleAlpha(p);
      ctx.globalAlpha = a;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.scale(1, Math.sin(state.time * 5 + p.wob) * 0.6 + 0.4);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
      ctx.restore();
    }
  }
  ctx.globalAlpha = 1;

  // additive fire, sparks, shockwaves
  ctx.globalCompositeOperation = 'lighter';
  for (const p of arr) {
    if (p.delay && p.delay > 0) continue;
    const a = particleAlpha(p);
    if (a <= 0.002) continue;
    if (p.type === 'fireball') {
      const gs = getGlowSprite(p.color);
      ctx.globalAlpha = a;
      ctx.drawImage(gs, p.x - p.size, p.y - p.size, p.size * 2, p.size * 2);
      if (p.size > 30) {
        ctx.globalAlpha = a * 0.45;
        const core = getGlowSprite('#fff7e2');
        ctx.drawImage(core, p.x - p.size * 0.4, p.y - p.size * 0.4, p.size * 0.8, p.size * 0.8);
      }
    } else if (p.type === 'spark') {
      const speed = Math.hypot(p.vx, p.vy);
      ctx.globalAlpha = a;
      ctx.strokeStyle = p.color;
      ctx.lineWidth = p.size;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - p.vx * 0.018, p.y - p.vy * 0.018);
      ctx.stroke();
      if (speed > 100) {
        ctx.globalAlpha = a * 0.5;
        const gs = getGlowSprite(p.color);
        const s = p.size * 5;
        ctx.drawImage(gs, p.x - s, p.y - s, s * 2, s * 2);
      }
    } else if (p.type === 'ring') {
      ctx.globalAlpha = a;
      ctx.strokeStyle = p.color;
      ctx.lineWidth = Math.max(1, (1 - p.life / p.maxLife) * 4);
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, TAU);
      ctx.stroke();
    }
  }
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;

  // floating text
  for (const p of arr) {
    if (p.type !== 'text' || (p.delay && p.delay > 0)) continue;
    const a = particleAlpha(p);
    if (a <= 0.002) continue;
    ctx.globalAlpha = a;
    ctx.font = `800 ${p.font}px "Avenir Next Condensed", "Avenir Next", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(8, 7, 12, .72)';
    ctx.strokeText(p.text, p.x, p.y);
    ctx.fillStyle = p.color;
    ctx.fillText(p.text, p.x, p.y);
  }
  ctx.restore();
}

/* ============================================================
   DAMAGE & DESTRUCTION
   ============================================================ */
function applyDamage(t, amount, owner, showNumber = true) {
  if (!t || !t.alive || amount <= 0) return;
  const before = t.hp;
  t.hp = Math.max(0, Math.round(t.hp - amount));
  const applied = before - t.hp;
  if (owner && state.stats[owner]) state.stats[owner].damage += applied;

  if (showNumber && applied > 0) {
    spawnText(
      t.x + rand(-10, 10),
      t.y - 118 - rand(0, 10),
      `−${applied}`,
      t.side === 'player' ? '#ff9c86' : '#ffe0a1',
      21,
      1.25
    );
  }

  syncHealthUI();
  const card = t.side === 'player' ? dom.playerCard : dom.enemyCard;
  card.classList.remove('is-hit');
  void card.offsetWidth;
  card.classList.add('is-hit');

  if (t.side === 'player') {
    dom.damageVignette.classList.remove('hit');
    void dom.damageVignette.offsetWidth;
    dom.damageVignette.classList.add('hit');
  }

  if (t.hp <= 0 && t.alive) killTank(t);
}

function killTank(t) {
  if (!t.alive) return;
  t.alive = false;
  t.deathT = 0;
  t.hp = 0;
  syncHealthUI();

  spawnExplosionVisuals(t.x, t.y - 32, 105, '#ffae6c');
  for (let i = 0; i < 14; i++) {
    const a = rand(-Math.PI, 0);
    const s = rand(180, 640);
    addParticle({
      type: 'debris', x: t.x, y: t.y - 30,
      vx: Math.cos(a) * s, vy: Math.sin(a) * s,
      size: rand(2, 7), length: rand(8, 24),
      gravity: 850, drag: 0.1, life: rand(1, 2),
      color: pick(['#23232b', '#3c3e45', t.side === 'player' ? '#2aa88e' : '#b9483d']),
      rot: rand(0, TAU), vr: rand(-10, 10)
    });
  }
  spawnText(t.x, t.y - 128, 'KNOCKED OUT', '#ffd9a1', 22, 2);
  state.shake = Math.max(state.shake, 30);
  state.flash = Math.max(state.flash, 0.28);
  Sound.boom(2.2);
  schedule(0.25, () => {
    if (!t.alive) {
      spawnExplosionVisuals(t.x + rand(-18, 18), t.y - rand(10, 35), 48, '#ff995f');
      Sound.boom(1.2);
    }
  });
}

function explodeAt(x, y, weaponKey, owner, directTank = null) {
  const def = WEAPONS[weaponKey];
  if (!def) return;

  carveTerrain(x, y, def.crater);
  const isNuke = weaponKey === 'nuke';
  state.shake = Math.max(state.shake, clamp(def.crater * 0.32, 8, isNuke ? 40 : 26));
  state.flash = Math.max(state.flash, isNuke ? 0.72 : clamp(def.blast / 560, 0.06, 0.44));
  state.flashColor = isNuke ? '236, 255, 214' : '255, 216, 162';
  spawnExplosionVisuals(x, y, def.blast * (isNuke ? 0.72 : 0.6), def.color);

  if (!isNuke) {
    Sound.boom(clamp(def.blast / 55, 0.7, 2.3));
  } else {
    Sound.boom(3);
    schedule(0.22, () => Sound.boom(2.2));
    schedule(0.48, () => Sound.boom(1.5));
    for (let i = 0; i < 26; i++) {
      addParticle({
        type: 'smoke', x: x + rand(-34, 34), y: y - rand(0, 30),
        vx: rand(-40, 40), vy: rand(-170, -50),
        size: rand(16, 38), life: rand(1.2, 2.6), alpha: rand(0.18, 0.38),
        grow: rand(8, 24), gravity: -22
      });
    }
    schedule(0.3, () => spawnExplosionVisuals(x + rand(-50, 50), y - rand(20, 60), 72, '#ffbb77'));
    schedule(0.65, () => spawnExplosionVisuals(x + rand(-70, 70), y - rand(30, 80), 54, '#ff9f60'));
  }

  for (const t of [state.player, state.enemy]) {
    if (!t || !t.alive) continue;
    const d = dist(x, y, t.x, t.y - 32);
    let raw = 0;
    if (t === directTank) {
      raw = def.damage * 1.15;
    } else if (d < def.blast) {
      raw = def.damage * Math.pow(1 - d / def.blast, 0.7);
    }
    if (isNuke && raw > 0) {
      // A nuke never takes more than 80% of a full health bar: no direct-hit
      // bonus, and the drop into its own crater does no extra damage.
      raw = Math.min(raw, t.maxHp * 0.8);
      t.noFallDamage = true;
    }
    if (raw >= 1) {
      if (t === directTank) {
        if (owner && state.stats[owner]) state.stats[owner].hits++;
        spawnText(x, y - 58, 'DIRECT HIT', '#ffe8b0', 16, 1.3);
      }
      applyDamage(t, raw, owner);
    }
  }

  // little flash on the score bar
  syncTurnUI();
}

/* ============================================================
   PROJECTILES
   ============================================================ */
function makeProjectile(x, y, vx, vy, weapon, owner) {
  return {
    x, y, vx, vy, weapon, owner, age: 0,
    trail: [], dead: false, split: false,
    digging: false, digTime: 0, smokeT: 0,
    spin: rand(0, TAU), directTank: null
  };
}

function fireWeapon(actor, opts) {
  const remote = !!(opts && opts.remote);
  if (state.mode !== 'battle') return;
  if (!remote) {
    if (state.turn !== actor) return;
    if (state.online) {
      if (state.phase !== 'aim' || actor !== state.online.side) return;
    } else if (state.link) {
      if (state.phase !== 'aim') return;
    } else {
      if (actor === 'player' && state.phase !== 'aim') return;
      if (actor === 'enemy' && state.phase !== 'enemyAim') return;
    }
  }

  const t = actor === 'player' ? state.player : state.enemy;
  if (!t || !t.alive) return;

  let key = t.weapon;
  if (!WEAPONS[key] || t.ammo[key] <= 0) key = 'shell';
  const def = WEAPONS[key];
  if (Number.isFinite(t.ammo[key])) t.ammo[key] = Math.max(0, t.ammo[key] - 1);
  t.weapon = key;
  t.lastWeapon = key;
  t.recoil = 1;
  t.muzzleT = 0.13;

  const muzzle = getMuzzle(t);
  const baseAngle = rad(t.aimAngle);
  const speed = 180 + t.power * 9.5;
  state.stats[actor].shots++;

  const spawnOne = (offsetDeg = 0) => {
    const a = baseAngle + rad(offsetDeg);
    const m = getMuzzle(t);
    const p = makeProjectile(
      m.x + Math.cos(a) * 7, m.y - Math.sin(a) * 7,
      Math.cos(a) * speed, -Math.sin(a) * speed,
      key, actor
    );
    state.projectiles.push(p);
  };

  if (key === 'triple') {
    spawnOne(-3.4);
    spawnOne(0);
    spawnOne(3.4);
  } else {
    spawnOne(0);
  }

  spawnMuzzle(muzzle.x, muzzle.y, baseAngle);
  state.shake = Math.max(state.shake, 3.5);
  Sound.fire(t.power);

  state.phase = 'flying';
  state.resolveScheduled = false;
  state.drag = null;
  state.ai = null;

  if (state.online && !remote) {
    // Tell the rival a shell is in the air so they can watch it fly.
    state.online.myShot = true;
    state.online.pending = null;
    state.online.baseCode = state.online.code;
    onlinePush({
      code: state.online.code,
      by: state.online.side,
      fire: { a: Math.round(t.aimAngle * 10) / 10, p: Math.round(t.power * 10) / 10, w: key }
    });
  }
  syncAllUI();
}

function splitProjectile(p) {
  p.dead = true;
  p.split = true;
  const a = Math.atan2(p.vy, p.vx);
  const speed = Math.hypot(p.vx, p.vy);
  Sound.split();
  addParticle({ type: 'fireball', x: p.x, y: p.y, size: 10, life: 0.2, color: '#baffdf', grow: 38, alpha: 0.65 });
  addParticle({ type: 'ring', x: p.x, y: p.y, size: 6, grow: 65, life: 0.35, color: '#8cffd6', alpha: 0.5 });
  for (let i = 0; i < 5; i++) {
    const aa = a + (i - 2) * 0.17 + rand(-0.04, 0.04);
    const s = speed * rand(0.68, 0.88);
    state.projectiles.push(makeProjectile(
      p.x + rand(-4, 4), p.y + rand(-4, 4),
      Math.cos(aa) * s, Math.sin(aa) * s + 28,
      'bomblet', p.owner
    ));
  }
  for (let i = 0; i < 15; i++) {
    const aa = rand(0, TAU);
    spawnSpark(p.x, p.y, Math.cos(aa) * rand(50, 230), Math.sin(aa) * rand(50, 230), '#abffda', rand(0.2, 0.5), rand(1, 2));
  }
}

function beginDig(p) {
  p.digging = true;
  p.digTime = 0;
  p.vx *= 0.22;
  p.vy = Math.max(p.vy * 0.2, 70);
  Sound.drill();
  spawnDustBurst(p.x, p.y, 8);
}

function updateProjectiles(dt) {
  if (!state.projectiles.length) return;

  for (const p of state.projectiles.slice()) {
    if (p.dead) continue;
    p.age += dt;
    p.smokeT -= dt;

    const def = WEAPONS[p.weapon];
    if (!def) { p.dead = true; continue; }

    if (def.split && !p.split && p.vy >= 0 && p.age > 0.16) {
      splitProjectile(p);
      continue;
    }

    if (p.digging) {
      p.digTime += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.digTime > 0.3) {
        explodeAt(p.x, p.y, p.weapon, p.owner, null);
        p.dead = true;
      } else if (Math.random() < dt * 30) {
        spawnSmoke(p.x + rand(-6, 6), p.y - 14, rand(4, 9), rand(0.3, 0.6), 0.25, 0, -30);
        spawnSpark(p.x + rand(-8, 8), p.y - rand(0, 12), rand(-80, 80), rand(-120, -20), '#d5b6ff', rand(0.2, 0.5), 1.5);
      }
      continue;
    }

    const speed = Math.hypot(p.vx, p.vy);
    const steps = Math.max(1, Math.min(12, Math.ceil(speed * dt / 5)));
    const h = dt / steps;

    for (let s = 0; s < steps; s++) {
      p.vy += GRAVITY * h;
      p.vx += state.wind * 12 * h;
      const nx = p.x + p.vx * h;
      const ny = p.y + p.vy * h;

      if (nx < -160 || nx > W + 160 || ny > H + 180) {
        p.dead = true;
        break;
      }

      let hitTank = null;
      for (const t of [state.player, state.enemy]) {
        if (!t || !t.alive) continue;
        if (dist(nx, ny, t.x, t.y - 32) < 27) { hitTank = t; break; }
      }
      if (hitTank) {
        p.directTank = hitTank;
        explodeAt(nx, ny, p.weapon, p.owner, hitTank);
        p.dead = true;
        break;
      }

      if (isSolid(nx, ny)) {
        if (def.dig && !p.digging) {
          p.x = nx; p.y = ny;
          beginDig(p);
          break;
        }
        explodeAt(nx, ny, p.weapon, p.owner, null);
        p.dead = true;
        break;
      }

      p.x = nx;
      p.y = ny;
    }

    if (!p.dead) {
      p.trail.push({ x: p.x, y: p.y });
      if (p.trail.length > 18) p.trail.shift();
      if (p.smokeT <= 0) {
        p.smokeT = 0.028;
        spawnSmoke(p.x + rand(-3, 3), p.y + rand(-2, 2), rand(3, 6), rand(0.25, 0.55), 0.18, -p.vx * 0.02, -p.vy * 0.02);
      }
    }
  }

  state.projectiles = state.projectiles.filter(p => !p.dead);
}

function drawProjectiles() {
  if (!state.projectiles.length) return;
  ctx.save();

  for (const p of state.projectiles) {
    const def = WEAPONS[p.weapon];
    if (!def) continue;

    // luminous trail
    ctx.globalCompositeOperation = 'lighter';
    const trail = p.trail;
    for (let i = 0; i < trail.length; i++) {
      const f = (i + 1) / trail.length;
      const a = f * f * 0.22;
      const s = 2 + f * 8;
      ctx.globalAlpha = a;
      ctx.drawImage(getGlowSprite(def.color), trail[i].x - s, trail[i].y - s, s * 2, s * 2);
    }
    ctx.globalAlpha = 0.5;
    const halo = 19 + Math.sin(state.time * 12) * 2;
    ctx.drawImage(getGlowSprite(def.color), p.x - halo, p.y - halo, halo * 2, halo * 2);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;

    ctx.save();
    ctx.translate(p.x, p.y);
    const ang = Math.atan2(p.vy, p.vx);
    ctx.rotate(p.weapon === 'triple' || p.weapon === 'digger' ? ang : p.spin + p.age * 5);

    if (p.weapon === 'triple') {
      ctx.fillStyle = '#1b2a3a';
      roundRect(ctx, -9, -3.5, 18, 7, 3.5);
      ctx.fill();
      ctx.strokeStyle = '#bde5ff';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = '#8ac8ff';
      ctx.beginPath();
      ctx.moveTo(9, 0); ctx.lineTo(3, -3); ctx.lineTo(3, 3);
      ctx.closePath(); ctx.fill();
    } else if (p.weapon === 'digger') {
      ctx.fillStyle = '#2a1b30';
      ctx.strokeStyle = '#e6b6ff';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(11, 0);
      ctx.lineTo(1, -5.5);
      ctx.lineTo(-8, -4);
      ctx.lineTo(-8, 4);
      ctx.lineTo(1, 5.5);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.strokeStyle = 'rgba(230, 182, 255, .65)';
      ctx.beginPath();
      ctx.moveTo(6, -2.5); ctx.lineTo(-2, 0); ctx.lineTo(6, 2.5);
      ctx.stroke();
    } else {
      const r = p.weapon === 'nuke' ? 10 : p.weapon === 'heavy' ? 8.5 : p.weapon === 'bomblet' ? 5 : p.weapon === 'cluster' ? 6.5 : 6;
      const grd = ctx.createRadialGradient(-r * 0.35, -r * 0.35, 0, 0, 0, r);
      grd.addColorStop(0, '#fff8e2');
      grd.addColorStop(0.25, def.color);
      grd.addColorStop(0.72, p.weapon === 'nuke' ? '#4d7234' : '#6f4a2a');
      grd.addColorStop(1, '#241a13');
      ctx.fillStyle = grd;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.35)';
      ctx.lineWidth = 0.8;
      ctx.stroke();
      if (p.weapon === 'cluster' || p.weapon === 'bomblet') {
        ctx.strokeStyle = 'rgba(20, 60, 48, .8)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(-r, 0); ctx.lineTo(r, 0);
        ctx.stroke();
      }
      if (p.weapon === 'nuke') {
        ctx.fillStyle = 'rgba(30, 45, 20, .55)';
        ctx.beginPath(); ctx.arc(-2, 1, 3.4, 0, TAU); ctx.fill();
        ctx.fillStyle = 'rgba(205, 255, 140, .7)';
        ctx.beginPath(); ctx.arc(-3, 0, 1.1, 0, TAU); ctx.fill();
      }
    }
    ctx.restore();
  }

  ctx.restore();
}

/* ============================================================
   WEAPON DOCK & HUD
   ============================================================ */
const weaponCards = {};

function buildWeaponDock() {
  dom.weaponDock.innerHTML = WEAPON_ORDER.map((key, i) => {
    const w = WEAPONS[key];
    return `<button class="weapon-card" type="button" data-weapon="${key}" aria-label="${w.name}" aria-pressed="false">
      <span class="wc-key">${i + 1}</span>
      <span class="wc-ammo">${w.ammo === Infinity ? '∞' : w.ammo}</span>
      <span class="wc-icon">${weaponIcons[w.icon]}</span>
      <span class="wc-name">${w.name.toUpperCase()}</span>
    </button>`;
  }).join('');

  WEAPON_ORDER.forEach(key => {
    const btn = dom.weaponDock.querySelector(`[data-weapon="${key}"]`);
    weaponCards[key] = btn;
    btn.addEventListener('click', () => selectWeapon(key));
  });
}

function ammoLabel(t, key) {
  const a = t.ammo[key];
  return a === Infinity ? '∞' : a;
}

function selectWeapon(key) {
  const t = controlledTank();
  if (!t || state.mode !== 'battle') return;
  if (state.phase !== 'aim' || state.turn !== controlledSide()) return;
  if (!WEAPONS[key] || t.ammo[key] <= 0) {
    if (WEAPONS[key] && t.ammo[key] <= 0) showToast('OUT OF AMMUNITION');
    return;
  }
  if (t.weapon === key) return;
  t.weapon = key;
  Sound.select();
  syncWeaponUI();
  syncTurnUI();
}

function syncWeaponUI() {
  const t = controlledTank();
  if (!t) return;
  for (const key of WEAPON_ORDER) {
    const btn = weaponCards[key];
    if (!btn) continue;
    const n = t.ammo[key];
    const ammoEl = btn.querySelector('.wc-ammo');
    if (ammoEl) ammoEl.textContent = n === Infinity ? '∞' : n;
    const selected = t.weapon === key;
    btn.classList.toggle('is-selected', selected);
    btn.setAttribute('aria-pressed', selected ? 'true' : 'false');
    const canSelect = state.mode === 'battle' && state.phase === 'aim' && state.turn === controlledSide() && t.alive;
    btn.disabled = !canSelect || n <= 0;
  }
  const def = WEAPONS[t.weapon];
  if (def) dom.weaponDesc.textContent = def.desc;
}

function syncHealthUI() {
  if (!state.player || !state.enemy) return;
  for (const t of [state.player, state.enemy]) {
    const fill = t.side === 'player' ? dom.hpPlayer : dom.hpEnemy;
    const text = t.side === 'player' ? dom.hpPlayerText : dom.hpEnemyText;
    const pct = clamp(t.hp / t.maxHp, 0, 1) * 100;
    fill.style.width = pct + '%';
    fill.classList.toggle('is-low', t.hp <= 30);
    text.textContent = Math.max(0, Math.round(t.hp));
    text.style.color = t.hp <= 30 ? '#ff8672' : '';
  }
}

function syncTurnUI() {
  if (!state.player || !state.enemy) return;
  const isPlayer = state.turn === 'player';
  const pAlive = state.player.alive;
  const eAlive = state.enemy.alive;
  const actor = controlledSide();
  const local = controlledTank();
  const live = !!state.online;

  dom.playerCard.classList.toggle('is-active', isPlayer && pAlive && state.phase !== 'over' && state.phase !== 'pass');
  dom.enemyCard.classList.toggle('is-active', !isPlayer && eAlive && state.phase !== 'over' && state.phase !== 'pass');
  dom.turnChip.classList.toggle('is-enemy', !isPlayer);

  let label = 'YOUR TURN';
  if (state.mode === 'menu') label = 'STANDBY';
  else if (state.phase === 'over') label = 'MATCH OVER';
  else if (live) {
    if (state.phase === 'flying') label = state.online.myShot ? 'SHOT AWAY' : 'INCOMING';
    else if (actor) label = 'YOUR TURN';
    else label = 'RIVAL TURN';
  }
  else if (state.phase === 'flying') label = state.link ? 'ROUND AWAY' : (isPlayer ? 'SHOT AWAY' : 'INCOMING');
  else if (state.phase === 'pass') label = 'SHOT SENT';
  else if (!state.link && state.phase === 'enemyAim') label = 'CPU TURN';
  else if (!state.link && !isPlayer) label = 'CPU TURN';
  dom.turnLabel.textContent = label;
  dom.roundLabel.textContent = 'R' + state.round;

  const ammoText = t => {
    const w = WEAPONS[t.weapon];
    const a = t.ammo[t.weapon];
    return w ? `${w.name.toUpperCase()} ${a === Infinity ? 'READY' : '· ' + a + ' LEFT'}` : 'READY';
  };

  const statusFor = (t) => {
    if (!t.alive) return 'KNOCKED OUT';
    if (state.phase === 'flying' && t.side === state.turn) return 'ROUND AWAY';
    if (state.phase === 'pass') return 'LINK READY';
    if (live) {
      if (state.turn === t.side) return ammoText(t);
      return state.phase === 'flying' ? 'INCOMING' : 'WAITING';
    }
    if (!state.link) {
      const w = WEAPONS[t.weapon];
      if (t.side === 'player') return ammoText(t);
      if (state.phase === 'enemyAim') return w ? `${w.name.toUpperCase()} — AIMING` : 'AIMING';
      return isPlayer ? 'STANDBY' : 'READY';
    }
    if (state.turn === t.side) return ammoText(t);
    return 'STANDBY';
  };
  dom.playerStatus.textContent = statusFor(state.player);
  dom.enemyStatus.textContent = statusFor(state.enemy);

  const canFire = state.mode === 'battle' && state.phase === 'aim' && state.turn === actor && !!local && local.alive;
  dom.fireBtn.disabled = !canFire;
  dom.fireBtn.classList.toggle('is-ready', canFire);
  dom.shareBtn.classList.toggle('is-hidden', !(state.link && state.phase === 'pass') && !live);
}

function syncAimUI() {
  const t = controlledTank();
  if (!t) return;
  dom.angleValue.textContent = Math.round(t.aimAngle);
  dom.powerValue.textContent = Math.round(t.power);
  dom.powerFill.style.width = t.power + '%';
  dom.angleDial.style.transform = `rotate(${t.aimAngle}deg)`;
}

function syncWindUI() {
  const v = state.wind;
  dom.windValue.textContent = Math.abs(v).toFixed(1);
  dom.windArrow.style.transform = `rotate(${v < 0 ? 180 : 0}deg)`;
  dom.windMarker.style.left = `${50 + clamp(v / 10, -1, 1) * 44}%`;
}

function syncAllUI() {
  syncHealthUI();
  syncWeaponUI();
  syncTurnUI();
  syncAimUI();
  syncWindUI();
}

/* ============================================================
   DUEL LINKS — two humans, one link per shot, no server
   ============================================================ */
function controlledSide() {
  if (state.online) return state.turn === state.online.side ? state.turn : null;
  return state.link ? state.turn : 'player';
}

// Whoever opened the link controls whichever tank is up.
function controlledTank() {
  if (state.online) {
    if (state.turn !== state.online.side) return null;
    return state.turn === 'enemy' ? state.enemy : state.player;
  }
  if (state.link && state.turn === 'enemy') return state.enemy;
  return state.player;
}

function b64urlEncode(str) {
  return btoa(str).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function b64urlDecode(code) {
  let s = code.replace(/-/g, '+').replace(/_/g, '/');
  while (s.length % 4) s += '=';
  return atob(s);
}

function duelCode() {
  const ammoOf = t => WEAPON_ORDER.map(k => (t.ammo[k] === Infinity ? -1 : Math.max(0, Math.round(t.ammo[k]))));
  const payload = {
    v: 1,
    s: state.seed,
    x: [tankAnchors.player, tankAnchors.enemy],
    w: Math.round(state.wind * 10),
    t: state.turn === 'enemy' ? 1 : 0,
    r: state.round,
    h: [Math.max(0, Math.round(state.player.hp)), Math.max(0, Math.round(state.enemy.hp))],
    a: [state.player.alive ? 1 : 0, state.enemy.alive ? 1 : 0],
    m: [ammoOf(state.player), ammoOf(state.enemy)],
    k: [Math.max(0, WEAPON_ORDER.indexOf(state.player.weapon)), Math.max(0, WEAPON_ORDER.indexOf(state.enemy.weapon))],
    // One decimal keeps both screens carving the exact same hole.
    c: state.craters.map(c => `${Math.round(c.x * 10) / 10},${Math.round(c.y * 10) / 10},${Math.round(c.r * 10) / 10}`).join(';')
  };
  return b64urlEncode(JSON.stringify(payload));
}

function duelUrl(code) {
  return location.href.split('#')[0] + '#duel=' + code;
}

function parseDuelCode(code) {
  if (typeof code !== 'string' || code.length < 16 || code.length > 6000) return null;
  if (!/^[A-Za-z0-9_-]+$/.test(code)) return null;
  let data;
  try { data = JSON.parse(b64urlDecode(code)); } catch (_) { return null; }
  const int = (n, lo, hi) => Number.isInteger(n) && n >= lo && n <= hi;
  if (!data || data.v !== 1) return null;
  if (!int(data.s, 0, 2147483647)) return null;
  if (!Array.isArray(data.x) || data.x.length !== 2 || !int(data.x[0], 0, W) || !int(data.x[1], 0, W)) return null;
  if (!int(data.w, -92, 92) || !int(data.t, 0, 1) || !int(data.r, 1, 999)) return null;
  if (!Array.isArray(data.h) || data.h.length !== 2 || !int(data.h[0], 0, 100) || !int(data.h[1], 0, 100)) return null;
  if (!Array.isArray(data.a) || data.a.length !== 2 || !int(data.a[0], 0, 1) || !int(data.a[1], 0, 1)) return null;
  const ammoOk = m => Array.isArray(m) && m.length === WEAPON_ORDER.length && m.every(n => int(n, -1, 99));
  if (!Array.isArray(data.m) || data.m.length !== 2 || !ammoOk(data.m[0]) || !ammoOk(data.m[1])) return null;
  if (!Array.isArray(data.k) || data.k.length !== 2 || !int(data.k[0], 0, 5) || !int(data.k[1], 0, 5)) return null;

  const craters = [];
  if (typeof data.c === 'string' && data.c.length) {
    const parts = data.c.split(';');
    if (parts.length > 140) return null;
    for (const part of parts) {
      const bits = part.split(',').map(Number);
      if (bits.length !== 3) return null;
      if (!bits.every(n => Number.isFinite(n))) return null;
      // A digger can detonate a little outside the field; that is still a valid hole.
      if (bits[0] < -400 || bits[0] > W + 400 || bits[1] < -400 || bits[1] > H + 400) return null;
      if (bits[2] < 4 || bits[2] > 220) return null;
      craters.push(bits);
    }
  }

  return {
    seed: data.s, pX: data.x[0], eX: data.x[1],
    wind: data.w / 10,
    turn: data.t ? 'enemy' : 'player',
    round: data.r,
    hp: data.h,
    alive: data.a,
    ammo: data.m,
    weapon: data.k,
    craters
  };
}

function applyDuelState(data) {
  state.round = data.round;
  state.wind = data.wind;
  state.windDisplay = data.wind;

  [state.player, state.enemy].forEach((t, i) => {
    t.hp = data.hp[i];
    t.alive = data.alive[i] === 1 && data.hp[i] > 0;
    t.deathT = t.alive ? 0 : 6;
    t.vy = 0;
    t.falling = false;
    t.recoil = 0;
    t.muzzleT = 0;
    t.tilt = 0;
    WEAPON_ORDER.forEach((key, j) => {
      t.ammo[key] = data.ammo[i][j] === -1 ? Infinity : data.ammo[i][j];
    });
    const key = WEAPON_ORDER[data.weapon[i]] || 'shell';
    t.weapon = t.ammo[key] > 0 ? key : 'shell';
    t.lastWeapon = t.weapon;
  });

  state.craters.length = 0;
  for (const c of data.craters) carveTerrain(c[0], c[1], c[2]);
  terrainDirty = true;

  // HP in the link already paid for any fall; drop the tanks straight onto the
  // rebuilt ground so they don't take the same fall damage twice.
  for (const t of [state.player, state.enemy]) {
    t.y = groundAt(t.x) + 2;
    t.vy = 0;
    t.falling = false;
  }
}

function beginLinkTurn(actor) {
  if (!state.player || !state.enemy) return;
  state.turn = actor;
  state.drag = null;
  state.resolveScheduled = false;
  state.phase = 'aim';
  const t = controlledTank();
  if (t && t.alive && t.ammo[t.weapon] <= 0) t.weapon = 'shell';
  syncAllUI();
  showBanner(actor, 'YOUR TURN');
}

function setSideLabels() {
  const dual = state.link || !!state.online;
  dom.playerName.textContent = dual ? 'P1' : 'YOU';
  dom.enemyName.textContent = dual ? 'P2' : 'CPU';
}

function beginLinkArena(data) {
  state.link = true;
  state.mode = 'battle';
  state.phase = 'setup';
  state.series = { player: 0, enemy: 0 };
  state.pendingCode = '';
  if (data) {
    generateWorld({ seed: data.seed, pX: data.pX, eX: data.eX, wind: data.wind });
    applyDuelState(data);
  } else {
    generateWorld();
    clearDuelHash();
  }
  dom.menu.classList.add('is-hidden');
  dom.result.classList.add('is-hidden');
  dom.help.classList.add('is-hidden');
  closeLinkPanel();
  document.body.classList.remove('menu-open', 'result-open');
  setSideLabels();
  beginLinkTurn(data ? data.turn : 'player');
}

function openLinkPanel() {
  if (!state.pendingCode) state.pendingCode = duelCode();
  const mover = state.turn === 'enemy' ? 'P2' : 'P1';
  dom.linkUrl.value = duelUrl(state.pendingCode);
  dom.linkKicker.textContent = `ROUND ${state.round} · ${mover} TO MOVE`;
  dom.linkSub.textContent = `Your shot is locked in. Whoever opens this link takes ${mover} — same field, same damage, same wind.`;
  dom.linkShare.style.display = navigator.share ? '' : 'none';
  dom.link.classList.remove('is-hidden');
  document.body.classList.add('link-open');
}

function closeLinkPanel() {
  dom.link.classList.add('is-hidden');
  document.body.classList.remove('link-open');
}

function copyDuelLink() {
  const url = duelUrl(state.pendingCode);
  const done = ok => showToast(ok ? 'LINK COPIED — PASTE IT IN WECHAT' : 'LONG-PRESS THE LINK TO COPY', 2600);
  // execCommand first: WeChat / iOS only allow a copy inside the click itself.
  try {
    dom.linkUrl.focus();
    dom.linkUrl.setSelectionRange(0, url.length);
    if (document.execCommand('copy')) { done(true); return; }
  } catch (_) { /* fall through */ }
  if (navigator.clipboard && window.isSecureContext) {
    navigator.clipboard.writeText(url).then(() => done(true)).catch(() => done(false));
  } else {
    done(false);
  }
}

function shareDuelLink() {
  const url = duelUrl(state.pendingCode);
  if (navigator.share) {
    navigator.share({ title: 'Pocket Tanks — duel', text: 'Your turn. Open this and fire.', url }).catch(() => {});
  } else {
    copyDuelLink();
  }
}

/* ============================================================
   LIVE DUEL — one room id, two phones, polling both ways
   The server stores a single snapshot per room; each client
   publishes with optimistic concurrency and polls for the rest.
   ============================================================ */
const ROOM_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const sleepMs = ms => new Promise(r => setTimeout(r, ms));

function makeRoomId() {
  const buf = new Uint8Array(6);
  if (window.crypto && crypto.getRandomValues) crypto.getRandomValues(buf);
  else for (let i = 0; i < 6; i++) buf[i] = Math.floor(Math.random() * 256);
  let out = '';
  for (let i = 0; i < 6; i++) out += ROOM_ALPHABET[buf[i] % ROOM_ALPHABET.length];
  return out;
}

function roomLink(id) {
  return location.href.split('#')[0] + '#room=' + id;
}

// Every room request carries a deadline. A phone that hops networks (or a
// backgrounded tab) can leave a fetch hanging forever, and a hung poll used
// to stop the whole duel dead.
function roomFetch(id, opts) {
  const init = Object.assign({ cache: 'no-store' }, opts || {});
  if (typeof AbortController === 'function') {
    const ac = new AbortController();
    init.signal = ac.signal;
    // Left running after the headers arrive so it also covers the body.
    // Aborting a finished request does nothing.
    setTimeout(() => ac.abort(), 8000);
  }
  return fetch('/api/room/' + encodeURIComponent(id), init);
}

function localSide() {
  return state.online ? state.online.side : 'player';
}

function onlineLive() {
  return !!(state.online && !state.online.stopped);
}

function onlinePollDelay() {
  if (!state.online) return 0;
  if (document.hidden) return 2600;
  // Someone is holding a shot: watch the room closely.
  if (state.mode === 'battle' && state.turn !== state.online.side) return 900;
  return 2200;
}

function onlineSchedulePoll(ms) {
  const o = state.online;
  if (!o || o.stopped) return;
  clearTimeout(o.pollTimer);
  o.pollTimer = setTimeout(onlinePoll, ms);
}

async function onlinePoll() {
  const o = state.online;
  if (!o || o.stopped) return;
  o.pollTimer = null;
  // Only the newest poll may keep the loop going, so loops never pile up.
  const seq = o.pollSeq = (o.pollSeq || 0) + 1;

  let delay = onlinePollDelay();
  try {
    const res = await roomFetch(o.id);
    if (res.status === 404) {
      if (!o.missing) {
        o.missing = true;
        showToast('ROOM EXPIRED — START A NEW ONE', 3200);
      }
      delay = 4000;
    } else if (res.ok) {
      const data = await res.json();
      if (data && typeof data.v === 'number') {
        o.missing = false;
        if (data.v > o.rev) {
          onlineReceive(data);
          delay = onlinePollDelay();
        }
      }
    }
  } catch (_) {
    delay = 2200;
  }
  if (state.online !== o || o.stopped) return;
  if (o.waitSince && Date.now() - o.waitSince > 15000) onlineRecover();
  if (state.online !== o || o.stopped) return;
  if (seq !== o.pollSeq || o.pollTimer) return;
  o.pollTimer = setTimeout(onlinePoll, delay);
}

// The rival's shot was announced but the real board never arrived (tab died
// mid-flight). Take the turn back rather than hanging on a dead room.
function onlineRecover() {
  const o = state.online;
  if (!o || state.phase !== 'wait' || state.turn !== o.side) { if (o) o.waitSince = 0; return; }
  o.waitSince = 0;
  state.phase = 'aim';
  syncAllUI();
  showToast('RIVAL\'S SHOT WAS LOST — PLAY ON', 3200);
  o.code = duelCode();
  onlinePush({ code: o.code, st: state.stats, sr: state.series, by: o.side }, { board: true });
}

function onlineReceive(data) {
  const o = state.online;
  if (!o) return;
  o.rev = Math.max(o.rev, data.v);
  o.lastChange = Date.now();

  if (data.join) {
    o.peerSeen = true;
    if (!dom.room.classList.contains('is-hidden')) closeRoomPanel();
    showToast(state.round > 1 ? 'RIVAL IS BACK' : 'RIVAL JOINED', 3000);
    Sound.select();
    // The room keeps one document, so a rival who fired and then reloaded
    // hides their new board behind this ping. Only skip boards we know.
    if (data.fire || data.code === o.code) return;
  }

  if (data.fire) {
    // The rival's shot: replay it so both screens show the same flight,
    // then the authoritative board arrives and corrects anything.
    if (data.by !== o.side && state.mode === 'battle' && state.phase !== 'flying') {
      onlineReplayShot(data.fire, data.by);
    }
    return;
  }

  // Never rebuild the field mid-flight; the board lands after the shot does.
  if (state.phase === 'flying') { o.pending = data; return; }
  applyOnlinePayload(data);
}

function onlineReplayShot(fire, by) {
  const t = by === 'enemy' ? state.enemy : state.player;
  if (!t || !t.alive) return;
  const key = WEAPONS[fire.w] ? fire.w : 'shell';
  t.weapon = key;
  t.aimAngle = clamp(Number(fire.a) || 45, 3, 177);
  t.power = clamp(Number(fire.p) || 60, 10, 100);
  if (Number.isFinite(t.ammo[key]) && t.ammo[key] < 1) t.ammo[key] = 1;
  fireWeapon(by, { remote: true });
}

function onlineHydrate(parsed) {
  // Rebuilding the world throws the tanks away; keep the dials where they were.
  const keep = {};
  for (const side of ['player', 'enemy']) {
    const t = state[side];
    if (t) keep[side] = [t.aimAngle, t.power, t.weapon];
  }
  state.phase = 'setup';
  generateWorld({ seed: parsed.seed, pX: parsed.pX, eX: parsed.eX, wind: parsed.wind });
  applyDuelState(parsed);
  for (const side of ['player', 'enemy']) {
    const t = state[side];
    const k = keep[side];
    if (!t || !k) continue;
    t.aimAngle = k[0];
    t.power = k[1];
    if (t.ammo[k[2]] > 0) t.weapon = k[2];
  }
  state.round = parsed.round;
  state.turn = parsed.turn;
  terrainDirty = true;
}

function applyOnlinePayload(data) {
  const o = state.online;
  if (!o) return false;
  o.rev = Math.max(o.rev, data.v || 0);
  o.code = data.code;

  // We already watched the killing shot land locally — don't rebuild the
  // field and don't count the series twice.
  if (data.over && state.phase === 'over') return true;

  const parsed = parseDuelCode(data.code);
  if (!parsed) return false;
  if (data.sr) state.series = { player: data.sr.player | 0, enemy: data.sr.enemy | 0 };

  onlineHydrate(parsed);

  if (data.st && data.st.player && data.st.enemy) {
    state.stats = {
      player: { shots: data.st.player.shots | 0, hits: data.st.player.hits | 0, damage: Number(data.st.player.damage) || 0 },
      enemy: { shots: data.st.enemy.shots | 0, hits: data.st.enemy.hits | 0, damage: Number(data.st.enemy.damage) || 0 }
    };
  }

  if (data.over || !state.player.alive || !state.enemy.alive) {
    endMatch();
    return true;
  }
  beginOnlineTurn(parsed.turn);
  return true;
}

function beginOnlineTurn(actor) {
  const o = state.online;
  if (!o) return;
  // A fresh turn means the verdict panel is stale news.
  dom.result.classList.add('is-hidden');
  dom.result.classList.remove('is-loss', 'is-draw');
  document.body.classList.remove('result-open');
  state.drag = null;
  state.resolveScheduled = false;
  o.pending = null;
  o.myShot = false;
  o.waitSince = 0;

  if (actor === o.side) {
    state.phase = 'aim';
    syncAllUI();
    showBanner(actor, 'YOUR TURN');
  } else {
    state.phase = 'wait';
    syncAllUI();
    showBanner(actor, 'RIVAL TURN');
  }
  onlineSchedulePoll(onlinePollDelay());
}

// Writes go out one at a time, in order. The "fire" packet and the board
// that follows it used to race: the board went out with a stale revision,
// got a 409, and was silently dropped — leaving both players waiting.
function onlinePush(payload, opts) {
  const o = state.online;
  if (!o || o.stopped) return Promise.resolve(false);
  const run = () => onlinePushNow(o, payload, !!(opts && opts.board)).catch(() => false);
  o.pushChain = (o.pushChain || Promise.resolve()).then(run, run);
  return o.pushChain;
}

// `board` pushes carry the result of a turn and must not be lost: they are
// retried until they land or a newer board from the rival replaces them.
async function onlinePushNow(o, payload, board) {
  const live = () => state.online === o && !o.stopped && (!board || o.code === payload.code);
  const tries = board ? Infinity : 4;

  for (let attempt = 0; attempt < tries; attempt++) {
    if (!live()) return false;
    const body = Object.assign({}, payload, { prev: o.rev });
    let res;
    try {
      res = await roomFetch(o.id, {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body)
      });
    } catch (_) {
      await sleepMs(Math.min(500 * (attempt + 1), 3000));
      continue;
    }
    if (!live()) return false;

    if (res.status === 409) {
      if (!board) {
        // Someone moved first. Drop our copy and take theirs.
        onlineSchedulePoll(150);
        return false;
      }
      // See what beat us. Our own "fire" packet or a "join" ping is not a
      // board: step past it and publish again.
      let doc = null;
      try {
        const cur = await roomFetch(o.id);
        if (cur.ok) doc = await cur.json();
      } catch (_) {}
      if (!live()) return false;
      if (doc && typeof doc.v === 'number' && doc.v > o.rev) {
        const notABoard = (doc.fire && doc.by === o.side) || (doc.join && doc.code === o.baseCode);
        if (notABoard) { o.rev = doc.v; continue; }
        onlineReceive(doc);
        return false;
      }
      await sleepMs(400);
      continue;
    }
    if (!res.ok) {
      // 4xx means the room refused it for good; only server trouble is worth retrying.
      if (!board || (res.status < 500 && res.status !== 429)) break;
      await sleepMs(Math.min(700 * (attempt + 1), 3000));
      continue;
    }

    let j = {};
    try { j = await res.json(); } catch (_) {}
    if (typeof j.v === 'number') o.rev = Math.max(o.rev, j.v);
    return true;
  }
  if (live()) showToast('COULD NOT SYNC THE MOVE — RELOAD THE PAGE', 3200);
  return false;
}

function beginOnlineArena(setup) {
  state.online = {
    id: setup.id,
    side: setup.side,
    rev: setup.rev,
    code: setup.code,
    pollTimer: null,
    pending: null,
    myShot: false,
    waitSince: 0,
    peerSeen: setup.rev > 1,
    missing: false,
    stopped: false,
    lastChange: Date.now()
  };
  state.link = false;
  state.pendingCode = '';
  state.mode = 'battle';
  state.phase = 'setup';
  state.series = { player: 0, enemy: 0 };

  if (setup.parsed) onlineHydrate(setup.parsed);
  else { generateWorld(); state.turn = 'player'; }

  // A reload must not wipe the scorecard.
  const doc = setup.doc;
  if (doc && doc.st && doc.st.player && doc.st.enemy) {
    state.stats = {
      player: { shots: doc.st.player.shots | 0, hits: doc.st.player.hits | 0, damage: Number(doc.st.player.damage) || 0 },
      enemy: { shots: doc.st.enemy.shots | 0, hits: doc.st.enemy.hits | 0, damage: Number(doc.st.enemy.damage) || 0 }
    };
  }
  if (doc && doc.sr) state.series = { player: doc.sr.player | 0, enemy: doc.sr.enemy | 0 };

  dom.menu.classList.add('is-hidden');
  dom.result.classList.add('is-hidden');
  dom.help.classList.add('is-hidden');
  closeLinkPanel();
  closeRoomPanel();
  document.body.classList.remove('menu-open', 'result-open');

  setSideLabels();
  syncAllUI();

  // Reopening a finished match shows the verdict instead of a dead field.
  if (setup.parsed && (!state.player.alive || !state.enemy.alive)) {
    endMatch();
  } else {
    beginOnlineTurn(setup.parsed ? setup.parsed.turn : 'player');
  }
  onlineSchedulePoll(400);
}

async function createRoom() {
  if (location.protocol === 'file:') {
    showToast('LIVE DUEL NEEDS THE WEB VERSION OF THE GAME', 3200);
    return;
  }
  Sound.init();
  Sound.click();

  const id = makeRoomId();
  state.online = {
    id, side: 'player', rev: 0, code: '', pollTimer: null, pending: null,
    myShot: false, waitSince: 0, peerSeen: false, missing: false, stopped: false, lastChange: Date.now()
  };
  state.link = false;
  state.pendingCode = '';
  state.mode = 'battle';
  state.phase = 'aim';
  state.series = { player: 0, enemy: 0 };
  generateWorld();
  state.turn = 'player';
  state.phase = 'aim';
  state.online.code = duelCode();

  dom.menu.classList.add('is-hidden');
  dom.result.classList.add('is-hidden');
  dom.help.classList.add('is-hidden');
  document.body.classList.remove('menu-open', 'result-open');
  try { history.replaceState(null, '', '#room=' + id + '&p=1'); } catch (_) {}

  setSideLabels();
  syncAllUI();
  showBanner('player', 'YOUR TURN');

  const ok = await onlinePush({ code: state.online.code, st: state.stats, sr: state.series, by: 'player' });
  if (!ok || !state.online) {
    state.online = null;
    dom.menu.classList.remove('is-hidden');
    document.body.classList.add('menu-open');
    clearRoomHash();
    showToast('COULD NOT OPEN A ROOM — CHECK YOUR CONNECTION', 3400);
    return;
  }

  openRoomPanel(id);
  onlineSchedulePoll(onlinePollDelay());
}

async function joinRoom(raw) {
  if (location.protocol === 'file:') {
    showToast('LIVE DUEL NEEDS THE WEB VERSION OF THE GAME', 3200);
    return;
  }
  const id = String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (id.length < 4) {
    showToast('THAT ROOM CODE IS TOO SHORT', 2200);
    return;
  }
  Sound.init();
  Sound.select();
  dom.roomJoin.disabled = true;

  let data;
  try {
    const res = await roomFetch(id);
    if (!res.ok) throw new Error('missing');
    data = await res.json();
  } catch (_) {
    dom.roomJoin.disabled = false;
    showToast('NO LIVE ROOM WITH THAT CODE', 2600);
    return;
  }
  dom.roomJoin.disabled = false;

  const parsed = parseDuelCode(data.code);
  if (!parsed) {
    showToast('THAT ROOM IS DAMAGED — ASK FOR A NEW LINK', 3000);
    return;
  }

  beginOnlineArena({ id, side: 'enemy', rev: data.v, code: data.code, parsed, doc: data });
  try { history.replaceState(null, '', '#room=' + id); } catch (_) {}
  showToast('YOU ARE P2 — IT IS P1\'S MOVE', 2800);

  // Tell the host somebody is on the other end.
  const o = state.online;
  if (o) onlinePush({ code: o.code, st: state.stats, sr: state.series, by: 'enemy', join: 1 });
}

function openRoomPicker() {
  dom.roomPick.classList.remove('is-hidden');
  dom.roomWait.classList.add('is-hidden');
  dom.roomCodeInput.value = '';
  dom.room.classList.remove('is-hidden');
  document.body.classList.add('room-open');
}

function openRoomPanel(id) {
  dom.roomCode.textContent = id;
  dom.roomUrl.value = roomLink(id);
  dom.roomPick.classList.add('is-hidden');
  dom.roomWait.classList.remove('is-hidden');
  dom.roomShare.style.display = navigator.share ? '' : 'none';
  dom.roomStatus.classList.remove('is-live');
  dom.roomStatus.querySelector('span').textContent = 'WAITING FOR RIVAL';
  dom.room.classList.remove('is-hidden');
  document.body.classList.add('room-open');
}

function closeRoomPanel() {
  dom.room.classList.add('is-hidden');
  document.body.classList.remove('room-open');
}

function copyRoomLink() {
  const id = state.online && state.online.id;
  if (!id) return;
  const url = roomLink(id);
  const done = ok => showToast(ok ? 'LINK COPIED — PASTE IT IN WECHAT' : 'LONG-PRESS THE LINK TO COPY', 2600);
  try {
    dom.roomUrl.focus();
    dom.roomUrl.setSelectionRange(0, url.length);
    if (document.execCommand('copy')) { done(true); return; }
  } catch (_) { /* fall through */ }
  if (navigator.clipboard && window.isSecureContext) {
    navigator.clipboard.writeText(url).then(() => done(true)).catch(() => done(false));
  } else {
    done(false);
  }
}

function shareRoomLink() {
  const id = state.online && state.online.id;
  if (!id) return;
  const url = roomLink(id);
  if (navigator.share) {
    navigator.share({ title: 'Pocket Tanks — live duel', text: 'Join my room and fire back.', url }).catch(() => {});
  } else {
    copyRoomLink();
  }
}

function onlineStop() {
  const o = state.online;
  if (o) {
    o.stopped = true;
    clearTimeout(o.pollTimer);
  }
  state.online = null;
}

function clearRoomHash() {
  if (!/[#&]room=/.test(location.hash || '')) return;
  try { history.replaceState(null, '', location.pathname + location.search); } catch (_) {}
}

function bootFromHash() {
  const rm = /[#&]room=([A-Za-z0-9]{4,16})/.exec(location.hash || '');
  if (rm) {
    bootFromRoom(rm[1].toUpperCase(), /[#&]p=1(&|$)/.test(location.hash || ''));
    return true;
  }
  const m = /[#&]duel=([A-Za-z0-9_-]+)/.exec(location.hash || '');
  if (!m) return false;
  const data = parseDuelCode(m[1]);
  if (!data) {
    showToast('THIS DUEL LINK IS DAMAGED — START A NEW ONE', 3600);
    return false;
  }
  beginLinkArena(data);
  showToast(data.turn === 'enemy' ? 'YOU ARE P2 — FIRE WHEN READY' : 'YOU ARE P1 — FIRE WHEN READY', 2600);
  return true;
}

async function bootFromRoom(id, asPlayer) {
  let data;
  try {
    const res = await roomFetch(id);
    if (!res.ok) throw new Error('missing');
    data = await res.json();
  } catch (_) {
    clearRoomHash();
    showToast('THAT ROOM HAS EXPIRED — START A NEW ONE', 3400);
    return false;
  }
  const parsed = parseDuelCode(data.code);
  if (!parsed) {
    clearRoomHash();
    showToast('THAT ROOM IS DAMAGED — START A NEW ONE', 3200);
    return false;
  }

  beginOnlineArena({ id, side: asPlayer ? 'player' : 'enemy', rev: data.v, code: data.code, parsed, doc: data });

  if (asPlayer) {
    showToast('ROOM RESTORED — YOU ARE P1', 2400);
  } else {
    showToast('YOU ARE P2 — WAITING FOR P1', 2400);
    const o = state.online;
    if (o) onlinePush({ code: o.code, st: state.stats, sr: state.series, by: 'enemy', join: 1 });
  }
  return true;
}

let toastToken = 0;
let toastTimeout = null;
function showToast(text, ms = 1700) {
  const token = ++toastToken;
  dom.toast.textContent = text;
  dom.toast.classList.add('show');
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => {
    if (token === toastToken) dom.toast.classList.remove('show');
  }, ms);
}

let bannerToken = 0;
function showBanner(actor, text) {
  const token = ++bannerToken;
  dom.turnBanner.className = 'turn-banner';
  dom.turnBanner.querySelector('span').textContent = text;
  void dom.turnBanner.offsetWidth;
  dom.turnBanner.classList.add(actor, 'show');
  setTimeout(() => {
    if (token === bannerToken) dom.turnBanner.classList.remove('show');
  }, 1850);
}

/* ============================================================
   AIMING
   ============================================================ */
function drawAimGuide() {
  if (state.mode !== 'battle' || state.phase !== 'aim' || state.turn !== controlledSide()) return;
  const t = controlledTank();
  if (!t || !t.alive) return;

  const m = getMuzzle(t);
  const a = rad(t.aimAngle);
  const speed = 180 + t.power * 9.5;
  let x = m.x, y = m.y;
  let vx = Math.cos(a) * speed;
  let vy = -Math.sin(a) * speed;
  const dt = 1 / 60;
  const points = [];
  let hit = false;

  for (let i = 0; i < 70; i++) {
    vy += GRAVITY * dt;
    vx += state.wind * 12 * dt;
    x += vx * dt;
    y += vy * dt;
    if (x < -20 || x > W + 20 || y > H + 20) break;
    if (isSolid(x, y)) { hit = true; break; }
    if (i > 5 && i % 3 === 0) points.push({ x, y, f: i / 70 });
  }

  ctx.save();
  // dark underdots for readability
  for (const p of points) {
    const f = p.f;
    const r = 3.1 - f * 1;
    ctx.globalAlpha = 0.4 * (1 - f * 0.55);
    ctx.fillStyle = '#04100f';
    ctx.beginPath(); ctx.arc(p.x, p.y, r + 1.6, 0, TAU); ctx.fill();
  }
  // luminous dotted arc
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    const f = p.f;
    const alpha = (1 - f * 0.72) * 0.9;
    const r = 2.5 - f * 1.1;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = i < 4 ? '#d9fff4' : '#8dffdf';
    ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, TAU); ctx.fill();
    if (i % 4 === 0) {
      const gs = getGlowSprite('#5ce9c8');
      const s = 9 - f * 4;
      ctx.globalAlpha = alpha * 0.4;
      ctx.drawImage(gs, p.x - s, p.y - s, s * 2, s * 2);
    }
  }
  if (points.length) {
    const last = points[points.length - 1];
    ctx.globalAlpha = 0.85;
    ctx.strokeStyle = '#a6ffe8';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(last.x, last.y, hit ? 8 : 5, 0, TAU);
    ctx.stroke();
    ctx.globalAlpha = 0.5;
    ctx.beginPath();
    ctx.arc(last.x, last.y, hit ? 3.4 : 1.8, 0, TAU);
    ctx.fillStyle = '#d9fff4';
    ctx.fill();
  }
  ctx.restore();

  // aim origin ticks
  const turret = turretPos(t);
  ctx.save();
  ctx.globalAlpha = 0.4;
  ctx.strokeStyle = '#5ce9c8';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(turret.x, turret.y, 70, -rad(t.aimAngle) - 0.18, -rad(t.aimAngle) + 0.18);
  ctx.stroke();
  ctx.restore();
}

function pointerPos(e) {
  const r = dom.canvas.getBoundingClientRect();
  return {
    x: (e.clientX - r.left) * (W / r.width),
    y: (e.clientY - r.top) * (H / r.height)
  };
}

function aimAtPoint(px, py) {
  const t = controlledTank();
  if (!t) return;
  const turret = turretPos(t);
  const dx = px - turret.x;
  const dy = py - turret.y;
  const mirrored = t.side === 'enemy';
  // The right-hand tank aims left: mirror the pointer, then flip the angle back.
  const mx = mirrored ? -dx : dx;
  let deg = Math.atan2(-dy, mx) * 180 / Math.PI;
  if (deg < 0) deg = mx < 0 ? 176 : 4;
  deg = clamp(deg, 3, 177);
  const d = Math.hypot(dx, dy);
  const power = clamp(10 + (d - 40) / 2.9, 10, 100);
  t.aimAngle = mirrored ? 180 - deg : deg;
  t.power = power;
  syncAimUI();
}

function onPointerDown(e) {
  if (state.mode !== 'battle' || state.phase !== 'aim' || state.turn !== controlledSide()) return;
  if (!helpHidden()) return;
  Sound.init();
  const p = pointerPos(e);
  state.drag = { id: e.pointerId };
  aimAtPoint(p.x, p.y);
  try { dom.canvas.setPointerCapture(e.pointerId); } catch (_) {}
  e.preventDefault();
}

function onPointerMove(e) {
  if (!state.drag || state.drag.id !== e.pointerId) return;
  if (state.phase !== 'aim' || state.turn !== controlledSide()) return;
  const p = pointerPos(e);
  aimAtPoint(p.x, p.y);
}

function onPointerUp(e) {
  if (!state.drag) return;
  if (state.drag.id === e.pointerId) {
    state.drag = null;
    try { dom.canvas.releasePointerCapture(e.pointerId); } catch (_) {}
  }
}

/* ============================================================
   THE OPPOSING GUNNER
   ============================================================ */
function simulateCandidate(shooter, target, angle, power) {
  const turret = turretPos(shooter);
  const a = rad(angle);
  const speed = 180 + power * 9.5;
  let x = turret.x + Math.cos(a) * 62;
  let y = turret.y - Math.sin(a) * 62;
  let vx = Math.cos(a) * speed;
  let vy = -Math.sin(a) * speed;
  let best = Infinity;
  const dt = 1 / 60;
  for (let i = 0; i < 420; i++) {
    vy += GRAVITY * dt;
    vx += state.wind * 12 * dt;
    x += vx * dt;
    y += vy * dt;
    if (x < -180 || x > W + 180 || y > H + 40) break;
    const d = Math.hypot(x - target.x, y - (target.y - 32));
    if (d < best) best = d;
    if (d < 22) break;
    if (isSolid(x, y)) break;
  }
  return best;
}

function findAiSolution(weaponKey) {
  const t = state.enemy;
  const target = state.player;
  let best = { angle: 132, power: 62, score: Infinity };

  for (let angle = 86; angle <= 176; angle += 6) {
    for (let power = 24; power <= 100; power += 6) {
      const score = simulateCandidate(t, target, angle, power);
      if (score < best.score) best = { angle, power, score };
    }
  }
  const center = { ...best };
  for (let angle = center.angle - 5; angle <= center.angle + 5; angle += 1.25) {
    for (let power = center.power - 5; power <= center.power + 5; power += 1.5) {
      if (angle < 84 || angle > 177 || power < 18) continue;
      const score = simulateCandidate(t, target, angle, power);
      if (score < best.score) best = { angle, power, score };
    }
  }
  return best;
}

function pickAiWeapon() {
  const t = state.enemy;
  const options = WEAPON_ORDER.filter(k => t.ammo[k] > 0);
  const diff = DIFFICULTIES[state.difficulty];
  if (!options.length) return 'shell';
  if (state.player.hp <= 42 && options.includes('nuke') && Math.random() < 0.2 + diff.smart * 0.32) {
    return 'nuke';
  }
  if (Math.random() > diff.smart) return 'shell';
  const nice = options.filter(k => k !== 'shell');
  if (!nice.length) return 'shell';
  // Prefer the heavy when a finish is in sight.
  if (state.player.hp <= 55 && nice.includes('heavy') && Math.random() < 0.55) return 'heavy';
  return pick(nice);
}

function planAiShot() {
  const key = pickAiWeapon();
  const t = state.enemy;
  t.weapon = key;
  const sol = findAiSolution(key);
  const diff = DIFFICULTIES[state.difficulty];
  const angle = clamp(sol.angle + rand(-diff.angle, diff.angle), 88, 176);
  const power = clamp(sol.power + rand(-diff.power, diff.power), 14, 100);
  const now = state.time;
  const duration = key === 'nuke' ? 0.85 : 0.5 + rand(-0.06, 0.1);
  const delay = 0.12;
  state.ai = {
    start: now,
    delay,
    duration,
    fireAt: now + delay + duration + (key === 'nuke' ? 0.3 : 0.05),
    fromAngle: t.aimAngle,
    toAngle: angle,
    fromPower: t.power,
    toPower: power,
    fired: false
  };
  return state.ai;
}

function updateAiAim() {
  if (state.phase !== 'enemyAim' || !state.ai) return;
  const ai = state.ai;
  const t = state.enemy;
  const elapsed = state.time - ai.start;
  const u = clamp((elapsed - ai.delay) / ai.duration, 0, 1);
  const e = easeInOutCubic(u);
  t.aimAngle = lerp(ai.fromAngle, ai.toAngle, e);
  t.power = lerp(ai.fromPower, ai.toPower, e);
  if (state.time >= ai.fireAt && !ai.fired) {
    ai.fired = true;
    if (t.weapon === 'nuke') {
      showToast('INCOMING — NUKE', 1800);
    }
    fireWeapon('enemy');
  }
}

/* ============================================================
   MATCH FLOW
   ============================================================ */
function generateWorld(opts) {
  const o = opts || {};
  clearTimers();
  state.projectiles = [];
  state.particles = [];
  state.craters = [];
  state.drag = null;
  state.ai = null;
  state.over = false;
  state.resolveScheduled = false;
  state.shake = 0;
  state.flash = 0;
  state.round = 1;
  state.turn = 'player';
  state.stats = {
    player: { shots: 0, hits: 0, damage: 0 },
    enemy: { shots: 0, hits: 0, damage: 0 }
  };

  const seed = Number.isInteger(o.seed) ? o.seed : ((Math.random() * 1e9) | 0);
  const pX = Number.isInteger(o.pX) ? o.pX : Math.round(145 + rand(0, 175));
  const eX = Number.isInteger(o.eX) ? o.eX : Math.round(W - 145 - rand(0, 175));
  state.seed = seed;
  tankAnchors = { player: pX, enemy: eX };

  generateTerrain(seed, pX, eX);
  buildScenery(seed);
  placeTanks(pX, eX);

  state.wind = Number.isFinite(o.wind) ? o.wind : Math.round(rand(-9.2, 9.2) * 10) / 10;
  state.windDisplay = state.wind;
  terrainDirty = true;
  syncAllUI();
}

function beginTurn(actor) {
  if (!state.player || !state.enemy) return;
  state.turn = actor;
  state.drag = null;
  state.resolveScheduled = false;
  state.phase = actor === 'player' ? 'aim' : 'enemyAim';

  if (actor === 'player') {
    if (state.player.ammo[state.player.weapon] <= 0) state.player.weapon = 'shell';
    syncAllUI();
    showBanner('player', 'YOUR TURN');
  } else {
    planAiShot();
    syncAllUI();
    showBanner('enemy', 'CPU TURN');
    if (state.enemy.weapon === 'nuke') {
      schedule(0.55, () => showToast('WARNING — NUKE IN THE FIELD', 2000));
    }
  }
}

function tanksSettled() {
  return !(state.player && state.player.falling) && !(state.enemy && state.enemy.falling);
}

function resolveSalvo() {
  if (state.phase !== 'flying' || state.mode !== 'battle') return;
  // Let knocked-off tanks finish falling before the turn is handed over,
  // otherwise the HP recorded into a duel link drifts from what players see.
  if (!tanksSettled()) { schedule(0.3, resolveSalvo); return; }
  state.resolveScheduled = false;
  dom.damageVignette.classList.remove('hit');

  const over = !state.player.alive || !state.enemy.alive;
  const online = state.online;
  const myShot = online ? online.myShot : false;

  if (!over) {
    state.turn = state.turn === 'player' ? 'enemy' : 'player';
    state.round += 1;
    // Wind drifts a little each turn instead of being re-rolled from scratch.
    state.wind = Math.round(clamp(state.wind + rand(-1.5, 1.5), -9.2, 9.2) * 10) / 10;
    syncWindUI();
  }

  if (online) {
    const pending = online.pending;
    online.pending = null;
    online.myShot = false;

    // A board that landed mid-flight on our own shot means the rival gave up
    // waiting and played on; theirs is the newer truth.
    if (pending && (!myShot || pending.by !== online.side) && applyOnlinePayload(pending)) {
      if (over) endMatch();
      return;
    }
    if (myShot) {
      // Only the shooter publishes; the rival is watching, not writing.
      state.phase = over ? state.phase : 'wait';
      syncAllUI();
      online.code = duelCode();
      onlinePush({ code: online.code, st: state.stats, sr: state.series, by: online.side, over: over ? 1 : 0 }, { board: true });
      if (over) endMatch();
      return;
    }
    if (over) { endMatch(); return; }
    state.phase = 'wait';
    state.drag = null;
    state.ai = null;
    // Our replay of their shot is done but the real board has not landed.
    // If it never does, stop waiting forever.
    online.waitSince = Date.now();
    syncAllUI();
    onlineSchedulePoll(500);
    return;
  }

  if (over) { endMatch(); return; }

  if (state.link) {
    state.phase = 'pass';
    state.drag = null;
    state.ai = null;
    syncAllUI();
    state.pendingCode = duelCode();
    openLinkPanel();
    return;
  }

  beginTurn(state.turn);
}

function endMatch() {
  if (state.phase === 'over') return;
  state.phase = 'over';
  state.drag = null;
  state.ai = null;

  const localSide = state.online
    ? state.online.side
    : state.link ? (state.turn === 'enemy' ? 'enemy' : 'player') : 'player';
  const otherSide = localSide === 'player' ? 'enemy' : 'player';
  const humanDuel = !!(state.link || state.online);
  const localDead = !state[localSide].alive;
  const otherDead = !state[otherSide].alive;
  let outcome;
  if (localDead && otherDead) outcome = 'draw';
  else if (otherDead) outcome = 'win';
  else outcome = 'loss';

  if (outcome === 'win') state.series[localSide]++;
  else if (outcome === 'loss') state.series[otherSide]++;

  syncAllUI();

  const mine = state.stats[localSide] || { shots: 0, hits: 0, damage: 0 };
  const shots = mine.shots;
  const acc = shots > 0 ? Math.min(100, Math.round(mine.hits / shots * 100)) : 0;
  dom.resultDamage.textContent = Math.round(mine.damage);
  dom.resultAccuracy.textContent = acc + '%';
  dom.resultShots.textContent = shots;
  dom.resultSeries.textContent = state.online
    ? `LIVE DUEL · ROOM ${state.online.id}`
    : state.link
      ? 'LINK DUEL · ONE SHOT AT A TIME'
      : `SERIES · YOU ${state.series.player} — ${state.series.enemy} CPU`;
  dom.rematchBtn.textContent = humanDuel ? 'NEW DUEL' : 'REMATCH';
  dom.result.classList.toggle('is-loss', outcome === 'loss');
  dom.result.classList.toggle('is-draw', outcome === 'draw');

  if (outcome === 'win') {
    dom.resultKicker.textContent = humanDuel ? 'DUEL COMPLETE' : 'MATCH COMPLETE';
    dom.resultTitle.textContent = 'VICTORY';
    dom.resultSub.textContent = humanDuel ? 'Your rival is out of tanks.' : 'The field is yours. For now.';
    Sound.victory();
    schedule(0.25, spawnConfetti);
    schedule(1.0, spawnConfetti);
    schedule(1.9, spawnConfetti);
  } else if (outcome === 'loss') {
    dom.resultKicker.textContent = humanDuel ? 'DUEL COMPLETE' : 'MATCH COMPLETE';
    dom.resultTitle.textContent = 'DEFEAT';
    dom.resultSub.textContent = humanDuel ? 'Their shot landed. Yours did not.' : 'The field belongs to the machine.';
    Sound.defeat();
  } else {
    dom.resultKicker.textContent = humanDuel ? 'DUEL COMPLETE' : 'MATCH COMPLETE';
    dom.resultTitle.textContent = 'STALEMATE';
    dom.resultSub.textContent = 'Two smoking craters. No winner.';
    Sound.defeat();
  }

  schedule(1.35, () => {
    if (state.mode !== 'battle') return;
    dom.result.classList.remove('is-hidden');
    document.body.classList.add('result-open');
  });
}

function clearDuelHash() {
  if (!/[#&]duel=/.test(location.hash || '')) return;
  try { history.replaceState(null, '', location.pathname + location.search); } catch (_) {}
}

function startMatch() {
  Sound.init();
  onlineStop();
  state.link = false;
  state.pendingCode = '';
  state.mode = 'battle';
  state.phase = 'setup';
  state.series = state.series || { player: 0, enemy: 0 };
  generateWorld();
  dom.menu.classList.add('is-hidden');
  dom.result.classList.add('is-hidden');
  dom.help.classList.add('is-hidden');
  closeLinkPanel();
  closeRoomPanel();
  document.body.classList.remove('menu-open', 'result-open');
  setSideLabels();
  clearDuelHash();
  clearRoomHash();
  beginTurn('player');
  dom.result.classList.remove('is-loss', 'is-draw');
}

function rematch() {
  Sound.init();
  Sound.click();
  dom.result.classList.add('is-hidden');
  document.body.classList.remove('result-open');

  if (state.online) { onlineRematch(); return; }
  if (state.link) {
    beginLinkArena(null);
    return;
  }
  state.mode = 'battle';
  state.phase = 'setup';
  generateWorld();
  beginTurn('player');
}

function onlineRematch() {
  const o = state.online;
  if (!o) return;
  state.mode = 'battle';
  state.phase = 'setup';
  state.series = { player: 0, enemy: 0 };
  generateWorld();
  state.turn = 'player';
  o.pending = null;
  o.myShot = false;
  o.code = duelCode();
  syncAllUI();
  beginOnlineTurn('player');

  // Whoever taps first resets the board for both; the other side's write
  // loses the race and simply adopts the new field.
  onlinePush({ code: o.code, st: state.stats, sr: state.series, by: o.side, restart: 1 }, { board: true });
}

function goToMenu() {
  clearTimers();
  onlineStop();
  state.mode = 'menu';
  state.phase = 'menu';
  state.link = false;
  state.pendingCode = '';
  state.series = { player: 0, enemy: 0 };
  dom.result.classList.add('is-hidden');
  dom.help.classList.add('is-hidden');
  dom.menu.classList.remove('is-hidden');
  document.body.classList.remove('result-open');
  document.body.classList.add('menu-open');
  closeLinkPanel();
  closeRoomPanel();
  setSideLabels();
  clearDuelHash();
  clearRoomHash();
  generateWorld();
  state.mode = 'menu';
  state.phase = 'menu';
  syncAllUI();
  Sound.click();
}

function helpHidden() {
  return dom.help.classList.contains('is-hidden');
}

function openHelp() {
  Sound.init();
  if (state.mode !== 'battle') return;
  if (state.phase !== 'aim' || state.turn !== controlledSide()) {
    showToast('FIELD MANUAL IS AVAILABLE ON YOUR TURN');
    return;
  }
  dom.help.classList.remove('is-hidden');
  Sound.click();
}

function closeHelp() {
  dom.help.classList.add('is-hidden');
  Sound.click();
}

function setDifficulty(key) {
  if (!DIFFICULTIES[key]) key = 'normal';
  state.difficulty = key;
  storage.set('pt-difficulty', key);
  dom.diffBtns.forEach(b => b.classList.toggle('is-active', b.dataset.difficulty === key));
  dom.difficultyBlurb.textContent = DIFFICULTIES[key].blurb;
  dom.menuDiffLabel.textContent = DIFFICULTIES[key].label + ' CPU';
}

/* ============================================================
   INPUT
   ============================================================ */
dom.canvas.addEventListener('pointerdown', onPointerDown);
dom.canvas.addEventListener('pointermove', onPointerMove);
window.addEventListener('pointerup', onPointerUp);
window.addEventListener('pointercancel', onPointerUp);
dom.canvas.addEventListener('contextmenu', e => e.preventDefault());

// Fine-aim buttons (portrait layout): tap for one step, hold to repeat.
function nudgeAim(kind, dir) {
  if (state.mode !== 'battle' || state.phase !== 'aim' || state.turn !== controlledSide()) return;
  const t = controlledTank();
  if (!t) return;
  if (kind === 'angle') {
    // "+" always raises the barrel towards vertical-and-beyond for either side.
    const side = t.side === 'enemy' ? -1 : 1;
    t.aimAngle = clamp(t.aimAngle + dir * side, 3, 177);
  } else {
    t.power = clamp(t.power + dir, 10, 100);
  }
  syncAimUI();
}
document.querySelectorAll('.nudge-btn').forEach(btn => {
  let timer = null;
  const stop = () => { clearTimeout(timer); clearInterval(timer); timer = null; };
  btn.addEventListener('pointerdown', e => {
    e.preventDefault();
    Sound.init();
    const kind = btn.dataset.nudge;
    const dir = Number(btn.dataset.dir);
    stop();
    nudgeAim(kind, dir);
    timer = setTimeout(() => { timer = setInterval(() => nudgeAim(kind, dir), 45); }, 320);
  });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(ev => btn.addEventListener(ev, stop));
  btn.addEventListener('contextmenu', e => e.preventDefault());
});

dom.fireBtn.addEventListener('click', () => {
  if (state.mode !== 'battle' || state.phase !== 'aim' || state.turn !== controlledSide()) return;
  Sound.init();
  fireWeapon(controlledSide());
});

dom.startBtn.addEventListener('click', () => {
  Sound.init();
  Sound.select();
  startMatch();
});

dom.onlineBtn.addEventListener('click', () => {
  Sound.init();
  Sound.select();
  openRoomPicker();
});

dom.roomCreate.addEventListener('click', createRoom);
dom.roomJoin.addEventListener('click', () => joinRoom(dom.roomCodeInput.value));
dom.roomCodeInput.addEventListener('keydown', e => {
  if (e.key === 'Enter') { e.preventDefault(); joinRoom(dom.roomCodeInput.value); }
  e.stopPropagation();
});
dom.roomCopy.addEventListener('click', copyRoomLink);
dom.roomShare.addEventListener('click', shareRoomLink);
dom.roomClose.addEventListener('click', () => {
  closeRoomPanel();
  Sound.click();
});
dom.room.addEventListener('click', e => {
  if (e.target === dom.room) closeRoomPanel();
});

dom.shareBtn.addEventListener('click', () => {
  if (state.online) { openRoomPanel(state.online.id); return; }
  if (state.pendingCode) openLinkPanel();
});

dom.linkCopy.addEventListener('click', copyDuelLink);
dom.linkShare.addEventListener('click', shareDuelLink);
dom.linkClose.addEventListener('click', closeLinkPanel);
dom.link.addEventListener('click', e => {
  if (e.target === dom.link) closeLinkPanel();
});

dom.diffBtns.forEach(btn => {
  btn.addEventListener('click', () => {
    Sound.init();
    Sound.click();
    setDifficulty(btn.dataset.difficulty);
  });
});

dom.soundBtn.addEventListener('click', () => {
  Sound.init();
  Sound.toggle();
  if (!Sound.muted) Sound.click();
});

dom.helpBtn.addEventListener('click', openHelp);
dom.helpClose.addEventListener('click', closeHelp);
dom.help.addEventListener('click', e => {
  if (e.target === dom.help) closeHelp();
});

dom.rematchBtn.addEventListener('click', rematch);
dom.menuBtn.addEventListener('click', goToMenu);

window.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    if (!helpHidden()) closeHelp();
    return;
  }
  if (!helpHidden()) return;
  if (state.mode !== 'battle') return;
  if (state.phase !== 'aim' || state.turn !== controlledSide()) {
    if (e.code === 'Space') e.preventDefault();
    return;
  }
  const t = controlledTank();
  if (!t) return;
  const step = e.shiftKey ? 0.25 : 1.5;
  const dir = t.side === 'enemy' ? -1 : 1;
  if (e.code === 'ArrowLeft') {
    e.preventDefault();
    t.aimAngle = clamp(t.aimAngle - step * dir, 3, 177);
    syncAimUI();
  } else if (e.code === 'ArrowRight') {
    e.preventDefault();
    t.aimAngle = clamp(t.aimAngle + step * dir, 3, 177);
    syncAimUI();
  } else if (e.code === 'ArrowUp') {
    e.preventDefault();
    t.power = clamp(t.power + (e.shiftKey ? 0.5 : 1.5), 10, 100);
    syncAimUI();
  } else if (e.code === 'ArrowDown') {
    e.preventDefault();
    t.power = clamp(t.power - (e.shiftKey ? 0.5 : 1.5), 10, 100);
    syncAimUI();
  } else if (e.code === 'Space') {
    e.preventDefault();
    Sound.init();
    fireWeapon(controlledSide());
  } else if (/^Digit[1-6]$/.test(e.code)) {
    const idx = Number(e.code.slice(5)) - 1;
    if (WEAPON_ORDER[idx]) selectWeapon(WEAPON_ORDER[idx]);
  }
});

/* ============================================================
   RENDER
   ============================================================ */
function render() {
  ctx.clearRect(0, 0, W, H);
  drawBackground();

  ctx.save();
  if (state.shake > 0.2) {
    ctx.translate(rand(-state.shake, state.shake), rand(-state.shake, state.shake));
  }

  if (terrainDirty) rebuildTerrain();
  ctx.drawImage(terrainCanvas, 0, 0);

  if (state.player) drawTank(state.player);
  if (state.enemy) drawTank(state.enemy);

  drawAimGuide();
  drawProjectiles();
  drawParticles();
  ctx.restore();

  if (state.flash > 0.004) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = clamp(state.flash, 0, 0.88);
    ctx.fillStyle = `rgb(${state.flashColor})`;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }
}

function tick(now) {
  // 计时/AI 走真实时间：低帧率设备上回合不会被人为拉长（旧版每帧最多 0.1s）
  const raw = Math.min((now - state.last) / 1000, 1);
  state.last = now;
  state.time += raw;
  const dt = Math.min(raw, 0.05);

  updateTimers();
  updateScenery(dt);

  if (state.mode === 'battle') {
    if (state.phase === 'flying') {
      // 物理按 1/60 固定步长补帧，掉帧时炮弹仍是真实速度
      let remaining = Math.min(raw, 0.5);
      while (remaining > 1e-4) {
        const step = Math.min(remaining, 1 / 60);
        updateProjectiles(step);
        remaining -= step;
      }
    }
    if (state.phase === 'enemyAim') updateAiAim();
    updateTanks(dt);
    updateParticles(dt);

    if (state.phase === 'flying' && state.projectiles.length === 0 && !state.resolveScheduled) {
      state.resolveScheduled = true;
      schedule(0.5, () => {
        if (state.phase === 'flying') resolveSalvo();
      });
    }

    state.shake = Math.max(0, state.shake - (state.shake * 5.5 + 2.5) * dt);
    state.flash = Math.max(0, state.flash - dt * 2.1);
    state.windDisplay += (state.wind - state.windDisplay) * Math.min(1, dt * 2.4);
  } else {
    updateTanks(dt);
    updateParticles(dt);
    state.shake = 0;
    state.flash = 0;
    state.windDisplay += (state.wind - state.windDisplay) * Math.min(1, dt * 2.4);
  }

  render();
  requestAnimationFrame(tick);
}

window.addEventListener('hashchange', () => {
  // Pasting (or tapping) a room link inside an already-open tab must boot it,
  // not silently no-op because only the fragment changed.
  const m = /[#&]room=([A-Za-z0-9]{4,16})/.exec(location.hash || '');
  if (!m) return;
  const id = m[1].toUpperCase();
  if (state.online && state.online.id === id) return;
  bootFromRoom(id, /[#&]p=1(&|$)/.test(location.hash || ''));
});

/* ============================================================
   BOOT
   ============================================================ */
buildWeaponDock();
setDifficulty(DIFFICULTIES[state.difficulty] ? state.difficulty : 'normal');
dom.soundBtn.classList.toggle('is-muted', Sound.muted);

state.mode = 'menu';
state.phase = 'menu';
generateWorld();
state.mode = 'menu';
state.phase = 'menu';
syncAllUI();
document.body.classList.add('menu-open');
bootFromHash();

requestAnimationFrame(tick);






