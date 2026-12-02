'use strict';
/* ===== Shared utils, settings, ground & seasons, sun position, textures ===== */
/* Colour: three.js's colour management is on (its default). Every colour here is authored in sRGB (hex) and converted to the linear
   working space when set; the scene is lit and blended in linear light into a half-float target, and the sensor's post pass
   turns that into the picture (js/sensor.js). GAMMA: a display-space factor (a brightness tuned by eye) into linear light. */
const GAMMA = x => Math.pow(x, 2.2);
const TAU = Math.PI * 2;
const V3 = THREE.Vector3;
const DEG = Math.PI / 180;
const rand = (a, b) => a + Math.random() * (b - a);
const randi = (a, b) => Math.floor(rand(a, b + 1));
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
function angleWrap(a) { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; }
function approachAngle(cur, target, maxStep) { const d = angleWrap(target - cur); return cur + clamp(d, -maxStep, maxStep); }
const pick = arr => arr[Math.floor(Math.random() * arr.length)];
/* seeded PRNG for everything that must repeat for a map seed (Math.random is consumed by three.js UUIDs) */
function mulberry32(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/* Settings (overridden by Wallpaper Engine user properties) */
const CFG = {
  zoom: 100,          // %
  livery: true,       // vehicles in liveries of their own: tint, camouflage, mud and dust (js/livery.js; ?livery=0 without)
  timeMode: 'real',
  fixedHour: 12,
  lat: 41.5,          // sun latitude (fixed, not a user setting)
  lon: -new Date().getTimezoneOffset() / 4,   // longitude estimated from the PC time zone (15 deg per hour)
  sens: 100,          // audio sensitivity, %
  season: 'auto',     // auto (PC date) / spring / summer / autumn / winter
  vision: 'auto',     // default vision mode: auto (TV by day, white-hot at night) / autonv (TV by day, night vision at night) / tv / wh / bh / nv
  shadows: true,
  seed: 0,            // map seed, 0 = a new map on each launch
  msaa: 4,            // render target samples (0 = off)
  weapons: ['g25', 'g30', 'h105'],   // the enabled weapons (js/weapons.js)
  callsign: 'GHOSTRIDER 31',
  hudScale: 1,
  cost: true,         // the money spent, at the HUD's top right
  hudBottom: 48,      // px kept free at the bottom for the Windows taskbar (a wallpaper lies under it)
  orbit: 100,         // orbit speed, %
  transitMin: 4,      // minutes between transits to another district (in silence)
  fire: 100,          // how often the gunship fires on a fitting beat, %
  enemies: 100,       // how many enemies come, %
  intensity: 'normal', // the fight's intensity preset: calm / normal / chaos (INTENSITY)
  weather: 'auto',    // auto (drawn for the season every few minutes) / clear / rain / snow / fog
  clouds: 35,         // cloud cover under the aircraft, %
  planeShadow: true,  // the gunship's own shadow crossing the ground once an orbit (js/gunship.js: PLANE_SHADOW)
  sensorFx: true,     // the sensor's own character: a zoom's refocus, blooming, the tube's brightness control (js/sensor.js)
  illum: true,        // illumination flares over the fight at night (js/lights.js: ILLUM)
  aa: true,           // enemy anti-aircraft fire and the flares in reply (looks only)
  smoke: true,        // the tanks' and APCs' smoke screens (js/smoke.js)
  allies: 100,        // how many allied reinforcements come, %
  quality: 'high',    // high (antialiasing, pixel ratio up to 1.5) / medium (antialiasing, 1) / low (none, 0.75)
  autoArms: true      // switch the weapon to suit the targets and the music (a click on one holds it for 30 s)
};

/* the intensity preset (property `intensity`, ?intensity=): one setting over several: `foes` × the enemy's share (how many come and
   how often: columns, squads, field fights, the feed's caps), `feed` × how many the feed keeps by the frame (FEED.want), `heli` × the
   enemy's helicopters (how many and how often), `aa` × how often the anti-aircraft fire comes up. normal is all 1 (as before it) and the default.
   calm also spares the CPU: fewer units, a cheaper step. */
const INTENSITY = {
  calm:   { foes: 0.6, feed: 0.55, heli: 0.5, aa: 0.5 },
  normal: { foes: 1, feed: 1, heli: 1, aa: 1 },
  chaos:  { foes: 1.35, feed: 1.4, heli: 1.75, aa: 1.6 }
};
function INT() { return INTENSITY[CFG.intensity] || INTENSITY.normal; }

/* ===== Ground & wind =====
   groundH / groundN are in js/mapgen.js; WIND is the drift of smoke and dust. 1 unit = 1 m. */
const WIND = new V3(-1.6, 0, 0.6);

/* ===== Seasons: auto from the PC date (northern hemisphere) or fixed in the settings =====
   ground = base colour of the terrain texture, grass = its speckles, hg = hemisphere bounce from the ground,
   roof = flat roof colour (snow in winter), veg = vegetation set (terrain.js), leaf = crown tints              */
const SEASONS = {
  spring: { ground: 0x5f7d3a, grass: [0x6f8f44, 0x52702e, 0x7a9a4c, 0x8aa858], hg: 0x343c22, roof: 0x5d636a, veg: 'leaf', leaf: [0x5c8a34, 0x6c9a3c, 0x4f7a2c, 0xd9b8c8, 0x7aa848] },
  summer: { ground: 0x6f7c3a, grass: [0x7f8c44, 0x5f6c30, 0x8f9a50, 0x9a9858], hg: 0x383c22, roof: 0x6a6660, veg: 'leaf', leaf: [0x3f6a28, 0x4c7a30, 0x365e22, 0x5a8638, 0x44702a] },
  autumn: { ground: 0x7a6a3a, grass: [0x8a7440, 0x6a5a30, 0x948048, 0x5e6a32], hg: 0x3a3020, roof: 0x5d636a, veg: 'leaf', leaf: [0xd8a028, 0xc8661e, 0xe0c040, 0xa8401c, 0x8a8a30] },
  winter: { ground: 0xdfe6ee, grass: [0xeef2f6, 0xccd6e0, 0xf6f8fa, 0xb8c4d0], hg: 0x5a6270, roof: 0xe8eef4, veg: 'fir' }
};
function seasonNow() {
  if (CFG.season && CFG.season !== 'auto') return CFG.season;
  const m = getNow().getMonth();
  return m === 11 || m < 2 ? 'winter' : m < 5 ? 'spring' : m < 8 ? 'summer' : 'autumn';
}

/* ===== Sun position (simplified algorithm, ~0.5 deg accuracy) ===== */
function sunPosition(date, lat, lon) {
  const rad = DEG;
  const d = date.getTime() / 86400000 - 10957.5; // days since J2000
  const g = (357.529 + 0.98560028 * d) * rad;
  const q = 280.459 + 0.98564736 * d;
  const L = (q + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g)) * rad;
  const e = (23.439 - 0.00000036 * d) * rad;
  const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L));
  const dec = Math.asin(Math.sin(e) * Math.sin(L));
  let gmst = (18.697374558 + 24.06570982441908 * d) % 24; if (gmst < 0) gmst += 24;
  const H = (gmst * 15 + lon) * rad - ra;
  const la = lat * rad;
  const elev = Math.asin(Math.sin(la) * Math.sin(dec) + Math.cos(la) * Math.cos(dec) * Math.cos(H));
  const az = Math.atan2(-Math.sin(H), Math.tan(dec) * Math.cos(la) - Math.sin(la) * Math.cos(H));
  return { elev: elev / rad, az: az / rad };
}
function getNow() {
  const d = new Date();
  if (CFG.timeMode === 'fixed') {
    const h = CFG.fixedHour % 24;
    d.setHours(Math.floor(h), Math.round((h % 1) * 60), 0, 0);
  }
  return d;
}

/* ===== Time-of-day palette keyed by sun elevation ===== */
const SKY_KEYS = [
  { e: -90, sun: 0x7a90c0, si: 0.45, hs: 0x44557e, hg: 0x141a26, hi: 0.85, fog: 0x0b1424, smoke: 0x3a4250 },
  { e: -10, sun: 0x7a90c0, si: 0.45, hs: 0x44557e, hg: 0x141a26, hi: 0.85, fog: 0x0b1424, smoke: 0x3a4250 },
  { e: -4,  sun: 0x7080a8, si: 0.45, hs: 0x4a5078, hg: 0x161820, hi: 0.80, fog: 0x1c2240, smoke: 0x4a4e5c },
  { e: 0,   sun: 0xff7a40, si: 0.80, hs: 0x9a7a96, hg: 0x2a2024, hi: 0.85, fog: 0xb86a54, smoke: 0x6e6262 },
  { e: 6,   sun: 0xffa860, si: 0.95, hs: 0xaeb2c8, hg: 0x2c2622, hi: 0.72, fog: 0xcf9a7c, smoke: 0x9a9090 },
  { e: 20,  sun: 0xfff2dc, si: 1.05, hs: 0xc4dcf0, hg: 0x3a3a36, hi: 0.62, fog: 0x9fc0da, smoke: 0xb8b8b8 },
  { e: 90,  sun: 0xfff6e8, si: 1.10, hs: 0xc8e0f4, hg: 0x3a3a36, hi: 0.62, fog: 0x9fc0da, smoke: 0xbcbcbc }
];
const _ca = new THREE.Color(), _cb = new THREE.Color();
function skyAt(elev) {
  let i = 0; while (i < SKY_KEYS.length - 2 && elev > SKY_KEYS[i + 1].e) i++;
  const a = SKY_KEYS[i], b = SKY_KEYS[i + 1];
  const t = clamp((elev - a.e) / (b.e - a.e), 0, 1);
  const out = {};
  for (const k of ['sun', 'hs', 'hg', 'fog', 'smoke']) {
    _ca.setHex(a[k]); _cb.setHex(b[k]); out[k] = _ca.clone().lerp(_cb, t);
  }
  out.si = GAMMA(lerp(a.si, b.si, t)); out.hi = GAMMA(lerp(a.hi, b.hi, t));   // (the keys are tuned in display space)
  return out;
}

/* ===== Canvas-generated textures ===== */
function srgbTex(t) { t.colorSpace = THREE.SRGBColorSpace; return t; }
function radialTex(stops, size) {
  size = size || 64;
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  stops.forEach(s => gr.addColorStop(s[0], s[1]));
  g.fillStyle = gr; g.fillRect(0, 0, size, size);
  return srgbTex(new THREE.CanvasTexture(c));
}
function smokeTex() {
  const s = 64, c = document.createElement('canvas'); c.width = c.height = s;
  const g = c.getContext('2d');
  for (let i = 0; i < 7; i++) {
    const x = s / 2 + rand(-10, 10), y = s / 2 + rand(-10, 10), r = rand(12, 22);
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, s, s);
  }
  return new THREE.CanvasTexture(c);
}
const TEX = {
  glow: radialTex([[0, 'rgba(255,255,255,1)'], [0.15, 'rgba(255,255,255,0.9)'], [0.4, 'rgba(255,255,255,0.25)'], [1, 'rgba(255,255,255,0)']]),
  flash: radialTex([[0, 'rgba(255,255,240,1)'], [0.25, 'rgba(255,220,120,0.9)'], [0.6, 'rgba(255,120,30,0.3)'], [1, 'rgba(255,80,0,0)']]),
  soft: radialTex([[0, 'rgba(255,255,255,1)'], [0.5, 'rgba(255,255,255,0.5)'], [1, 'rgba(255,255,255,0)']]),
  smoke: smokeTex()
};
