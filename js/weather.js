'use strict';
/* ===== Weather and the air between the aircraft and the ground: ragged clouds drifting under the camera, rain, snow, fog; and
   the enemies' anti-aircraft fire coming up past the lens, answered with flares (looks only: nothing here hits anything) =====
   WEATHER.kind is clear / rain / snow / fog ('auto' picks one for the season every few minutes); each fades in and out
   (WEATHER.k). Overcast dims the sun and greys the haze (applied in updateEnvironment through WEATHER.light).              */
const WEATHER_ODDS = { spring: { clear: 6, rain: 3, fog: 1 }, summer: { clear: 7, rain: 2, fog: 1 }, autumn: { clear: 5, rain: 3.5, fog: 1.5 }, winter: { clear: 5, snow: 4, fog: 1 } };
const CLOUD_R = 260, CLOUD_N = 22;   // (the frame only sees ~80 m of the cloud layer: they are kept close round the sensor's point)
const _wp = new V3(), _wq = new V3(), _wr = new V3(), _wu = new V3(), _wf = new V3();
const WEATHER = {
  kind: 'clear', k: { rain: 0, snow: 0, fog: 0 }, next: 0, acc: 0, clouds: [], cover: 0, fx: null, drops: null,
  init() {
    this.fx = new SpriteFX(scene, TEX.smoke, THREE.NormalBlending, CLOUD_N * 9, true, 0.25); this.fx.mesh.renderOrder = 9;   // (over everything on the ground)
    this.drops = new Tracers(scene, 1500, 0.2); this.drops.mesh.renderOrder = 9;
    for (let i = 0; i < CLOUD_N; i++) {
      const c = { x: rand(-CLOUD_R, CLOUD_R), z: rand(-CLOUD_R, CLOUD_R), y: rand(100, 150), vis: 0, puffs: [] };
      for (let k = 0; k < randi(6, 9); k++) { const it = this.fx.items[i * 9 + k], a = rand(0, TAU), r = rand(0, 34); c.puffs.push({ it, ox: Math.cos(a) * r * 1.5, oy: rand(-5, 5), oz: Math.sin(a) * r, s: rand(22, 40), a: rand(0.3, 0.55) }); it.rot = rand(0, TAU); }
      this.clouds.push(c);
    }
    this.pick(true); CLOUD_SHADE.init();
  },
  /* the weather now: the setting, or one drawn for the season */
  pick(first) {
    let k = CFG.weather;
    if (k === 'auto') { const o = WEATHER_ODDS[seasonNow()]; let r = Math.random() * Object.values(o).reduce((a, b) => a + b, 0); for (const n in o) if ((r -= o[n]) <= 0) { k = n; break; } }
    this.kind = k; this.next = T + rand(8, 15) * 60;
    if (first) for (const n in this.k) this.k[n] = n === k ? 1 : 0;   // (at the start: already there, no fading in)
  },
  get overcast() { return Math.max(this.k.rain, this.k.snow, this.k.fog * 0.7); },
  /* the light and the haze under this weather (called by updateEnvironment before the sensor's own part) */
  light() {
    const o = this.overcast, f = this.k.fog, thermal = SU.uThermal.value > 0.5, fk = f * (thermal ? 0.45 : 1) + this.k.rain * 0.18 + this.k.snow * 0.25;   // (thermal sees further through it)
    sunLight.intensity *= lerp(1, 0.5, o); hemi.intensity *= lerp(1, 1.12, o);
    _wcol.setRGB(0.62, 0.65, 0.68, THREE.SRGBColorSpace).multiplyScalar(GAMMA(lerp(0.12, 1, ENV.day))); scene.fog.color.lerp(_wcol, Math.max(o, fk) * 0.8);
    scene.fog.near = lerp(CAM_D + 150, CAM_D * 0.35, fk); scene.fog.far = lerp(CAM_D + 1100, CAM_D + 650, fk);   // (in full fog the ground under the sensor is about a third gone, the frame's far edge more)
  },
  update(dt) {
    if (CFG.weather !== 'auto') { if (this.kind !== CFG.weather) this.kind = CFG.weather; } else if (T > this.next) this.pick();
    let moving = false;
    for (const n in this.k) { const t = n === this.kind ? 1 : 0, v = this.k[n]; if (v !== t) { this.k[n] = v + clamp(t - v, -dt / 25, dt / 25); moving = true; } }
    if (moving) envTimer = Math.min(envTimer, 0.5);   // (the light follows the change)
    this.precip(dt); this.drift(dt); CLOUD_SHADE.update(dt);
  },
  /* rain and snow: streaks falling through the air round the point the sensor is on */
  precip(dt) {
    const rain = this.k.rain, snow = this.k.snow;
    if (rain > 0.02 || snow > 0.02) {
      const RR = 520, SR = 220; this.acc += dt * (rain * RR + snow * SR); const n = Math.min(80, Math.floor(this.acc)); this.acc -= n;
      const gl = c => { const v = Math.round(255 * c); return v << 16 | v << 8 | Math.min(255, Math.round(v * 1.08)); }, rainCol = gl(lerp(0.07, 0.34, ENV.day)), snowCol = gl(lerp(0.22, 0.88, ENV.day));   // (lit by the sky: dim at night)
      for (let i = 0; i < n; i++) {
        const isRain = Math.random() * (rain * RR + snow * SR) < rain * RR, x = CAM_TGT.x + rand(-115, 115), z = CAM_TGT.z + rand(-115, 115), g = groundH(x, z);
        if (isRain) { const h = rand(25, 125); this.drops.spawn(_wp.set(x, g + h, z), _wq.set(WIND.x * 4, -50, WIND.z * 4), { life: h / 50, len: rand(4, 6.5), w: 0.055, color: rainCol }); }
        else { const h = rand(6, 60); this.drops.spawn(_wp.set(x, g + h, z), _wq.set(WIND.x * 2 + rand(-1, 1), -3.4, WIND.z * 2 + rand(-1, 1)), { life: Math.min(4.5, h / 3.4), len: 0.32, w: 0.26, color: snowCol }); }
      }
    }
    this.drops.update(dt);
  },
  /* the clouds: clusters of soft puffs on the wind, kept in a square round the sensor's point (leaving one side they come back on the
     other). None in a fight: they would hide it (they thin out as it starts and gather again afterwards) */
  drift(dt) {
    const want = AUD.combat ? 0 : Math.round(CLOUD_N * clamp(CFG.clouds / 100 * (1 + this.overcast * 1.2), 0, 1)), live = this.fx.live; live.length = 0;
    const tint = ENV.smokeTint, lum = GAMMA(lerp(0.2, 1.05, ENV.day) * lerp(1, 0.7, this.overcast));
    this.clouds.forEach((c, i) => {
      c.x += WIND.x * 2.5 * dt; c.z += WIND.z * 2.5 * dt;
      let dx = c.x - CAM_TGT.x, dz = c.z - CAM_TGT.z;
      if (dx > CLOUD_R) c.x -= 2 * CLOUD_R; else if (dx < -CLOUD_R) c.x += 2 * CLOUD_R; if (dz > CLOUD_R) c.z -= 2 * CLOUD_R; else if (dz < -CLOUD_R) c.z += 2 * CLOUD_R;
      dx = c.x - CAM_TGT.x; dz = c.z - CAM_TGT.z;
      c.vis += clamp((i < want ? 1 : 0) - c.vis, -dt / 4, dt / 8);
      const edge = smoothstep(CLOUD_R, CLOUD_R - 70, Math.max(Math.abs(dx), Math.abs(dz))) * c.vis; if (edge <= 0.01) return;
      for (const p of c.puffs) { const it = p.it; it.p.set(c.x + p.ox, CAM_TGT.y + c.y + p.oy, c.z + p.oz); it.sc = p.s; it.a = p.a * edge; it.col.setRGB(lerp(tint.r, 1, 0.6) * lum, lerp(tint.g, 1, 0.6) * lum, lerp(tint.b, 1, 0.6) * lum); live.push(it); }
    });
    this.cover = want;   // (flushed once a frame: frameFx)
  }
};
const _wcol = new THREE.Color();

/* ===== The shadows of clouds high overhead sliding over the land (drawn in every lit material: CLOUD_SHADE_FS, js/sensor.js) =====
   A tiling noise (CS_N² texels, equalised: its values spread evenly over 0..1) read at two scales that drift on the wind at slightly
   different speeds and headings, so the shapes change as they pass. The cover is the share of the land in shadow (property
   `cloudshadows`, %), the threshold for it measured once on the two layers' mix (`cut`). They fade out under overcast and fog (the sky is
   one cloud then) and are as deep in moonlight as in sunlight. Its own random stream: the map's draws are untouched. */
const CS_N = 256, CS_CFG = { depth: 0.72, speed: 11, edge: 0.045 };   // how much of the direct light a cloud takes; the clouds' speed, m/s
const CLOUD_SHADE = {
  tex: null, q: null, a: [0, 0, 0, 0],
  init() {
    const rng = mulberry32(0xc10d5ade), N = CS_N, v = new Float32Array(N * N);
    for (const [g, w] of [[4, 1], [8, 0.5], [16, 0.27], [32, 0.13], [64, 0.06]]) {   // value noise on periodic lattices: it tiles
      const L = new Float32Array(g * g).map(() => rng()), c = N / g;
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const fx = x / c, fy = y / c, x0 = Math.floor(fx), y0 = Math.floor(fy), tx = smoothstep(0, 1, fx - x0), ty = smoothstep(0, 1, fy - y0), x1 = (x0 + 1) % g, y1 = (y0 + 1) % g;
        v[y * N + x] += w * lerp(lerp(L[y0 * g + x0], L[y0 * g + x1], tx), lerp(L[y1 * g + x0], L[y1 * g + x1], tx), ty);
      }
    }
    const ord = Array.from(v.keys()).sort((i, j) => v[i] - v[j]), d = new Uint8Array(N * N * 4), e = new Float32Array(N * N);
    ord.forEach((k, r) => { e[k] = r / (N * N - 1); d[k * 4] = Math.round(e[k] * 255); d[k * 4 + 3] = 255; });   // (equalised)
    const t = this.tex = new THREE.DataTexture(d, N, N, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
    const q = this.q = new Float32Array(4096); for (let i = 0; i < q.length; i++) q[i] = e[(rng() * N * N) | 0] * 0.68 + e[(rng() * N * N) | 0] * 0.32; q.sort();
    SU.uCloudMap.value = t; for (let i = 0; i < 4; i++) this.a[i] = rng();
  },
  cut(cover) { return this.q[clamp(Math.round((1 - cover) * (this.q.length - 1)), 0, this.q.length - 1)]; },   // the threshold that leaves `cover` of the land in shadow
  update(dt) {
    const cover = clamp(CFG.cloudShadows / 100, 0, 1), k = CS_CFG.depth * (1 - Math.max(WEATHER.overcast, WEATHER.k.fog)) * (cover > 0 ? 1 : 0), B = SU.uCloudB.value;
    const wl = Math.hypot(WIND.x, WIND.z) || 1, ux = -WIND.x / wl, uz = -WIND.z / wl, sp = CS_CFG.speed * dt, a = this.a, r = 0.21;   // (the offsets go against the wind: the pattern moves with it; the upper layer a little off its heading)
    a[0] = (a[0] + ux * sp / CS_TILE[0]) % 1; a[1] = (a[1] + uz * sp / CS_TILE[0]) % 1;
    a[2] = (a[2] + (ux * Math.cos(r) - uz * Math.sin(r)) * sp * 0.8 / CS_TILE[1]) % 1; a[3] = (a[3] + (ux * Math.sin(r) + uz * Math.cos(r)) * sp * 0.8 / CS_TILE[1]) % 1;
    SU.uCloudA.value.set(a[0], a[1], a[2], a[3]);
    const sy = Math.max(SUN_DIR.y, 0.25); B.set(k, this.cut(cover), -SUN_DIR.x / sy, -SUN_DIR.z / sy);
  }
};

/* ===== Anti-aircraft fire and flares =====
   In a fight the enemy's air defence near the sensor's point fires up at the aircraft: bursts of tracers from the guns that are made
   for it (the base's guns, a Shilka, a ZU-23-2 on an MT-LB or a technical: a spec's `aa`, js/variants.js) and now and then a missile on a
   smoke trail from a soldier with a launcher on his shoulder (`s.sam`, AA_SRC.manpads of the enemy's soldiers; one in the base's
   garrison). Nothing else fires up: no rifle, no roof machine gun. They all pass the lens: the tracers wide of it, the missile drawn off
   by the flares the aircraft drops (bright, falling away below it). Its own random stream (AA_RNG): a new source shifts no other draw.  */
const AA_SRC = { r: 350, manpads: 0.12, prio: 0.4, hot: 6 };   // reach round the sensor's point, m; the share of the enemy's soldiers with a launcher; the gunship's pick: an air defence unit's distance × prio, × prio again for `hot` s after it fired up
const AA_RNG = mulberry32(self.__uuidRandom ? 3 : (Date.now() ^ 0x5bd1e995) >>> 0);
const AA_SPRAY = mulberry32(self.__uuidRandom ? 5 : (Date.now() ^ 0x2f6b1c3d) >>> 0);   // (the scatter of a volley's other rounds: a stream of its own, so they shift nothing else)
const aar = (a, b) => a + AA_RNG() * (b - a), aai = (a, b) => Math.floor(aar(a, b + 1));
const AA = {
  nextGun: 0, nextSam: 0, bursts: [], sams: [], flares: [], shots: 0, launched: 0, gunDue: 0, samDue: 0, nextFlare: 0, onBeatN: 0, late: 0, none: 0,
  basis() { const e = camera.matrixWorld.elements; _wr.set(e[0], e[1], e[2]); _wu.set(e[4], e[5], e[6]); _wf.set(-e[8], -e[9], -e[10]); },
  /* a gun of the air defence (sam: a soldier with a launcher) near the sensor's point: the base's guns and a Shilka before the rest */
  source(sam) {
    let best = null, bs = 0;
    for (const u of UNITS) {
      if (u.side !== 'enemy' || !u.alive || u.retreat || Math.hypot(u.pos.x - CAM_TGT.x, u.pos.z - CAM_TGT.z) > AA_SRC.r) continue;
      const w = sam ? (u.sam ? 1 : 0) : u.type === 'aa' ? 8 : u.spec.aa && !u.dead ? u.spec.aa.w : 0; if (!w) continue;
      const s = w * aar(0.5, 1); if (s > bs) { bs = s; best = u; }
    }
    return best;
  },
  /* is u one the gunship's sensor goes for first: a gun or a launcher of the air defence, more so while it fires (BATTLE.target) */
  prio(u) { return u.type === 'aa' || u.spec.aa || u.sam || u.spec.mlrs ? AA_SRC.prio * (T < (u.aaShotT || -99) + AA_SRC.hot ? AA_SRC.prio : 1) : 1; },
  update(dt) {
    /* the base's guns turn after the aircraft (the model's barrels point along its +x) */
    for (const u of UNITS) {
      if (u.type !== 'aa' || !u.alive || !u.obj || !u.obj.parent) continue;
      const want = Math.atan2(u.pos.z - camera.position.z, camera.position.x - u.pos.x) - u.obj.parent.rotation.y;
      const d = ((want - u.obj.rotation.y + Math.PI) % TAU + TAU) % TAU - Math.PI;
      u.obj.rotation.y += clamp(d, -1.4 * dt, 1.4 * dt); u.aimOff = Math.abs(d);
    }
    // (the timers only make a burst or a missile due: it goes on the next beat, or 1.5 s later in music with no beats; none in a quiet part)
    if (CFG.aa && AUD.fighting && GUNSHIP.state === 'orbit') {
      if (T > this.nextGun && !this.gunDue && !AUD.calm) { this.nextGun = T + aar(2.5, 6) / (0.6 + AUD.heavy) / INT().aa; this.gunDue = T; }
      if (T > this.nextSam && !this.samDue && !AUD.calm) { this.nextSam = T + aar(18, 36) / INT().aa; this.samDue = T; }
      if (this.gunDue && T - this.gunDue > 1.5) { this.late++; this.burst(); }
      if (this.samDue && T - this.samDue > 1.5) this.sam();
    } else this.gunDue = this.samDue = 0;
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const b = this.bursts[i]; if (!b.u.alive || b.u.dead || b.n <= 0) { if (b.u.mg) b.u.aaUntil = T + 1.5; this.bursts.splice(i, 1); continue; }   // (the machine gun stays up a moment, then comes down)
      if ((b.tick -= dt) > 0) continue; b.tick = b.u.spec.aa ? 0.06 : 0.07; b.n--; this.shots++; b.u.aaShotT = T;
      const gap = Math.min(T - (b.last != null ? b.last : T - dt), 0.15); b.last = T;   // (the time since its last volley: the volley's rounds spread over it)
      if (((b.u.type === 'aa' && b.u.aimOff > 0.25) || (b.u.mg && b.u.mgOff > 0.2)) && (b.wait += 0.07) < 2.5) { b.tick = 0; b.n++; this.shots--; continue; }   // (the gun is still turning up at the aircraft: the burst waits)
      this.basis(); _wp.set(b.u.pos.x, b.u.pos.y + 2.2, b.u.pos.z);
      if (b.u.mg) b.u.mgMuzzle(_wp, b.n * (b.u.spec.aa && b.u.spec.aa.vol || 1));   // (a vehicle's: from its guns' muzzles, barrel by barrel)
      else if (b.u.type === 'aa') { const k = 2.2 / (Math.hypot(camera.position.x - _wp.x, camera.position.z - _wp.z) || 1); _wp.x += (camera.position.x - _wp.x) * k; _wp.z += (camera.position.z - _wp.z) * k; _wp.y += 1; }   // (from the muzzles)
      const A = b.u.spec.aa, V = A && A.vol || 1, sp = A && A.spread || 3;   // (aa.vol: rounds a volley, the Shilka one from each of its four guns)
      for (let j = 0; j < V; j++) {
        if (j && b.u.mg) b.u.mgMuzzle(_wp, b.n * V + j);   // (the next barrel's muzzle)
        const jx = j ? (AA_SPRAY() * 2 - 1) * sp : aar(-sp, sp), jy = j ? (AA_SPRAY() * 2 - 1) * sp : aar(-sp, sp);   // (the first round draws as a single shot did: AA_RNG as before)
        _wq.copy(camera.position).addScaledVector(_wr, b.ox + jx).addScaledVector(_wu, b.oy + jy).sub(_wp); const d = _wq.length();
        const it = FX.tracers.spawn(_wp, _wq.multiplyScalar(430 / d), { life: d / 430, len: 7, w: 0.34, color: b.col }), ad = gap * j / V;
        if (ad > 0) { it.p.addScaledVector(it.v, ad); it.life -= ad; }   // (fired earlier in the volley: already on its way)
      }
      if (b.n % 3 === 0) FX.flash.spawn(_wp, b.u.mg ? { s0: 1.1, s1: 2.2, life: 0.06 } : { s0: 2, s1: 4, life: 0.08 });
    }
    for (let i = this.sams.length - 1; i >= 0; i--) {
      const m = this.sams[i]; m.p += dt / m.dur;
      if (!m.flared && m.p > 0.3) { m.flared = true; this.drop(6); }
      const q = m.p, a = (1 - q) * (1 - q), b = 2 * q * (1 - q), c = q * q; _wp.set(m.a.x * a + m.c.x * b + m.b.x * c, m.a.y * a + m.c.y * b + m.b.y * c, m.a.z * a + m.c.z * b + m.b.z * c);   // (a curve: it turns after the flares)
      if (m.p >= m.end) { this.sams.splice(i, 1); if (m.end < 1) hitFx(_wp.x, _wp.y, _wp.z, 1.6, true); continue; }
      _wq.set(m.c.x - m.a.x + q * (m.a.x + m.b.x - 2 * m.c.x), m.c.y - m.a.y + q * (m.a.y + m.b.y - 2 * m.c.y), m.c.z - m.a.z + q * (m.a.z + m.b.z - 2 * m.c.z)).normalize();   // (the curve's heading)
      missileFx(m, _wp, _wq, { s: 1.1, pool: FX.flare });
    }
    for (let i = this.flares.length - 1; i >= 0; i--) {
      const f = this.flares[i]; if ((f.wait -= dt) > 0) continue;
      if (!flareStep(f, dt, FX.flare)) this.flares.splice(i, 1);
    }
  },
  /* a beat in a fight (js/battle.js): a due burst starts, a due missile goes on a kick or a strong beat; flares on some strong beats */
  onBeat(band, st) {
    if (!CFG.aa) return;
    if (this.gunDue) { this.onBeatN++; this.burst(); }
    if (this.samDue && (band === 'low' || st > 1.5)) this.sam();
    if (st > 1.7 && T > this.nextFlare && GUNSHIP.state === 'orbit' && AA_RNG() < 0.3) { this.nextFlare = T + 5; this.drop(3); }
  },
  /* a burst of tracers from a gun of the air defence near the sensor's point (big: a longer one); none there, none fired */
  burst(big) {
    this.gunDue = 0; const u = this.source(false); if (!u) { this.none++; return; }
    if (this.bursts.some(b => b.u === u)) return;   // (still firing its last)
    if (u.mg) u.aaUntil = T + 99;   // (its guns turn up at the aircraft first)
    const N = u.spec.aa ? u.spec.aa.n : [10, 16];
    this.basis(); this.bursts.push({ u, wait: 0, n: aai(N[0], N[1]) + (big ? 6 : 0), tick: 0, col: AA_RNG() < 0.6 ? 0xa8ff8a : 0xff8850, ox: aar(9, 24) * (AA_RNG() < 0.5 ? -1 : 1), oy: aar(-12, 14) });
    if (AA_RNG() < 0.15) this.drop(3);
  },
  sam() { this.samDue = 0; const u = this.source(true); if (u) { u.aaShotT = T; this.launch(u); } },
  /* a missile from u: up towards the aircraft, then off to one side after the flares; some burst in the air on the way */
  launch(u) {
    this.basis(); this.launched++;
    const a = new V3(u.pos.x, u.pos.y + 1.6, u.pos.z), side = AA_RNG() < 0.5 ? -1 : 1, b = camera.position.clone().addScaledVector(_wr, side * aar(28, 46)).addScaledVector(_wu, aar(-12, 18));
    const c = a.clone().lerp(camera.position, 0.55).addScaledVector(_wr, -side * aar(4, 10));
    if (u.kind === 'inf') u.a = Math.atan2(camera.position.z - a.z, camera.position.x - a.x);   // (he turns to it)
    this.sams.push({ a, b, c, p: 0, dur: aar(2.6, 3.4), end: AA_RNG() < 0.4 ? aar(0.7, 0.85) : 1, flared: false, puff: 0 });
    FX.flash.spawn(a, { s0: 3, s1: 7, life: 0.2 }); for (let i = 0; i < 4; i++) FX.smoke.spawn(a, { s0: 2, s1: 8, life: aar(1.5, 2.5), a0: 0.45, color: 0xd0d0d0, v: _wq.set(aar(-3, 3), aar(0.5, 2), aar(-3, 3)), drag: 1.5 });
    _wq.subVectors(a, camera.position).setY(0).normalize(); FX.smoke.spawn(a, { s0: 1.5, s1: 6, life: 1.6, a0: 0.4, color: 0xd8d8d0, v: _wq.multiplyScalar(6), drag: 1.5 });   // (the backblast, away from the aircraft)
  },
  /* flares: thrown out to both sides just ahead of the lens, falling away towards the ground */
  drop(n) {
    this.basis();
    for (let i = 0; i < n; i++) {
      const side = i % 2 ? 1 : -1, p = camera.position.clone().addScaledVector(_wf, aar(34, 42)).addScaledVector(_wr, side * aar(1.5, 4)).addScaledVector(_wu, aar(-3.5, -1.5));
      const v = new V3().addScaledVector(_wf, aar(38, 52)).addScaledVector(_wr, side * aar(5, 12)).addScaledVector(_wu, aar(-5, 2));
      this.flares.push({ p, v, life: aar(2.6, 3.4), wait: i * 0.14, puff: 0 });
    }
  }
};
