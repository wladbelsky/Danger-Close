'use strict';
/* ===== Smoke screens: the smoke grenade launchers of a tank or an APC (smokers in js/armor.js: the turret's userData.smokers) =====
   A vehicle whose spec has `smoke` (js/variants.js: the chance it answers a threat) fires its grenades when a missile or a rocket is
   fired at it, or (`hitK` as likely) when a hit of `heavy` hit points or more strikes it: on the next beat (or `late` s on), one load in `reload` s. Each grenade flies out
   on an arc over the turret's front `fan` to `r` m and bursts into a white cloud that grows for `grow` s, drifts and thins out over
   `life` s; the column halts `hold` s in it (Column.update: holdT). Through the TV or night sensor a cloud hides what is in it or behind
   it on the line to the aircraft: the gunship does not pick it (BATTLE.canHit), its HUD box goes, the other side's fire at it rarely
   hits (`acc`, any sensor: theirs are on the ground). The thermal sensor sees through it: the cloud is cold and thin there (FX.screen's
   ir). Off with the `smoke` property (CFG.smoke): no new screens. Decisions and looks draw on a stream of their own (SMOKE_RNG): Math.random's sequence is not shifted by a screen. */
const SMOKE = { reload: 90, again: 4, hitK: 0.25, heavy: 1, late: 0.7, delay: [0.15, 0.4], gap: 0.07, r: [6, 13], fan: 1.6, fly: 0.75, up: 6, grow: 2.5,
  life: [16, 22], puffs: 5, s: [3, 4.5], S: [12, 17], R: 10, hold: [5, 8], acc: 0.5, near: 400, drift: 0.55, drag: 0.12, look: [1.5, 5] };
const SMOKE_RNG = mulberry32(0x5c4ee7), smRand = (a, b) => a + (b - a) * SMOKE_RNG();
const _sg = new V3(), _sv = new V3();
const SCREEN = {
  nades: [], clouds: [], queue: [], stat: { pops: 0, nades: 0, threats: 0 },
  /* a threat to u (k: on the chance): its grenades on the next beat, if it has a load; a no now is thought over again `again` s on */
  threat(u, k = 1) {
    const p = u.spec && u.spec.smoke; if (!p || !CFG.smoke || !u.alive || u.dead || !u.turret || !u.turret.userData.smokers || T < (u.smokeT || 0)) return;
    if (!VIEW.near(u.pos, SMOKE.near)) return;   // (far from the frame: kept for later)
    this.stat.threats++;
    if (SMOKE_RNG() >= p * k) { u.smokeT = T + SMOKE.again; return; }
    u.smokeT = T + SMOKE.reload; this.queue.push({ u, at: T + smRand(...SMOKE.delay), late: T + SMOKE.late });
  },
  /* a beat: what is queued and past its reaction time fires */
  onBeat() { for (let i = this.queue.length - 1; i >= 0; i--) if (T >= this.queue[i].at) this.pop(this.queue.splice(i, 1)[0].u); },
  /* every grenade of u's launchers, one `gap` s after the other, fanned over the front of its turret */
  pop(u) {
    const S = u.turret && u.turret.userData.smokers; if (!S || !CFG.smoke || !u.alive || u.dead) return;
    u.obj.updateMatrixWorld(true); this.stat.pops++; u.holdT = T + smRand(...SMOKE.hold);
    const b = u.yaw - u.turret.rotation.y, side = { '-1': 0, 1: 0 };   // (b: where its gun points; local +z is to its left: the heading + 90°)
    for (const q of S) side[q[3]]++;
    const seen = { '-1': 0, 1: 0 };
    S.forEach(([x, y, z, s], i) => {
      const m = side[s], f = m > 1 ? seen[s]++ / (m - 1) : 0.5, a = b + s * SMOKE.fan * (0.12 + 0.88 * f), r = smRand(...SMOKE.r);
      const p0 = u.turret.localToWorld(new V3(x, y, z)), tx = u.pos.x + Math.cos(a) * r, tz = u.pos.z + Math.sin(a) * r;
      this.nades.push({ p0, to: new V3(tx, groundH(tx, tz) + smRand(1.5, 3), tz), t: -i * SMOKE.gap, dur: SMOKE.fly * smRand(0.85, 1.15), a, ux: u.pos.x, uz: u.pos.z, puff: 0 });
    });
    this.stat.nades += S.length;
  },
  /* a grenade's burst: a white pop and its cloud (sprites into FX.screen; the cloud's place and size kept for hides()) */
  burst(g) {
    const P = g.to; FX.flash.spawn(P, { s0: 1, s1: 2.5, life: 0.07 });
    const c = Math.cos(g.a), s = Math.sin(g.a), vx = WIND.x * SMOKE.drift + c * 0.5, vz = WIND.z * SMOKE.drift + s * 0.5, life = smRand(...SMOKE.life);
    for (let i = 0; i < SMOKE.puffs; i++) {
      _sg.set(P.x + smRand(-2.5, 2.5), P.y + smRand(-0.5, 2.5), P.z + smRand(-2.5, 2.5));
      FX.screen.spawn(_sg, { s0: smRand(...SMOKE.s), s1: smRand(...SMOKE.S), life: life * smRand(0.85, 1.1), a0: smRand(0.8, 0.95), color: 0xe2e2dc, v: _sv.set(vx + smRand(-0.8, 0.8), smRand(0.2, 0.6), vz + smRand(-0.8, 0.8)), drag: SMOKE.drag, rise: 0.02 });
    }
    this.clouds.push({ x: P.x, z: P.z, y: P.y, vx, vz, t0: T, life });
  },
  /* the radius a cloud hides within now: growing, then thinning away before its sprites are gone */
  radius(c) { const a = T - c.t0; return SMOKE.R * clamp(a / SMOKE.grow, 0.25, 1) * clamp((c.life * 0.85 - a) / (c.life * 0.25), 0, 1); },
  /* u is out of the TV / night sensor's sight behind or in the smoke (the thermal one sees through) */
  hides(u) { return !!u.screened && SU.uThermal.value < 0.5; },
  /* is any cloud on the line from p up to the aircraft (at `look` m over the ground) */
  covered(p) {
    const cam = camera.position, dy = Math.max(1, cam.y - p.y), kx = (cam.x - p.x) / dy, kz = (cam.z - p.z) / dy;
    for (const c of this.clouds) {
      const r = c.r; if (r < 1) continue;
      for (const h of SMOKE.look) { const y = c.y + h - p.y; if (Math.hypot(p.x + kx * y - c.x, p.z + kz * y - c.z) < r) return true; }
    }
    return false;
  },
  /* can p's line up to the aircraft pass over any cloud at all: its points at the clouds' heights lie within k × the height off p
     (k: how far it runs aside a metre up), so with the clouds' circle further off than that, none of them covers it */
  bound: { x: 0, z: 0, R: 0, y0: 0, y1: 0 },
  reach(p) {
    const B = this.bound, cam = camera.position, k = Math.hypot(cam.x - p.x, cam.z - p.z) / Math.max(1, cam.y - p.y);
    return Math.hypot(p.x - B.x, p.z - B.z) <= B.R + k * Math.max(Math.abs(B.y0 - p.y), Math.abs(B.y1 - p.y)) + 0.5;
  },
  update(dt) {
    for (let i = this.queue.length - 1; i >= 0; i--) { const q = this.queue[i]; if (!q.u.alive || q.u.dead) this.queue.splice(i, 1); else if (T >= q.late) { this.queue.splice(i, 1); this.pop(q.u); } }   // (no beat in time: it fires anyway)
    for (let i = this.nades.length - 1; i >= 0; i--) {
      const g = this.nades[i], t0 = g.t; g.t += dt; if (g.t < 0) continue;
      if (t0 < 0) { FX.flash.spawn(g.p0, { s0: 0.5, s1: 1.2, life: 0.06 }); FX.smoke.spawn(g.p0, { s0: 0.6, s1: 2.2, life: 0.9, a0: 0.5, color: 0xd8d8d0 }); }   // (out of its tube)
      const k = Math.min(1, g.t / g.dur); _sg.lerpVectors(g.p0, g.to, k); _sg.y += SMOKE.up * 4 * k * (1 - k);
      if ((g.puff -= dt) <= 0) { g.puff = 0.05; FX.smoke.spawn(_sg, { s0: 0.3, s1: 1.4, life: 0.7, a0: 0.45, color: 0xe0e0da }); }   // (a thin trail)
      if (k >= 1) { this.burst(g); this.nades.splice(i, 1); }
    }
    for (let i = this.clouds.length - 1; i >= 0; i--) {
      const c = this.clouds[i]; if (T - c.t0 > c.life) { this.clouds.splice(i, 1); continue; }
      const f = Math.max(0, 1 - SMOKE.drag * dt); c.vx *= f; c.vz *= f; c.x += c.vx * dt; c.z += c.vz * dt; c.r = this.radius(c);
    }
    const C = this.clouds, B = this.bound;
    if (C.length) {   // (a circle round every cloud and their heights: a unit whose line to the aircraft cannot reach it is not tested cloud by cloud)
      let x = 0, z = 0; for (const c of C) { x += c.x; z += c.z; } B.x = x / C.length; B.z = z / C.length; B.R = 0; B.y0 = 1e9; B.y1 = -1e9;
      for (const c of C) { B.R = Math.max(B.R, Math.hypot(c.x - B.x, c.z - B.z) + (c.r || 0)); B.y0 = Math.min(B.y0, c.y + SMOKE.look[0]); B.y1 = Math.max(B.y1, c.y + SMOKE.look[SMOKE.look.length - 1]); }
    }
    for (const u of UNITS) u.screened = C.length > 0 && u.kind !== 'heli' && u.kind !== 'struct' && this.reach(u.pos) && this.covered(u.pos);
  },
  /* (tests) everything gone at once */
  clear() { this.nades.length = this.clouds.length = this.queue.length = 0; for (const u of UNITS) u.screened = false; }
};
