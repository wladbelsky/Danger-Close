'use strict';
/* ===== Troops in by helicopter: a transport (spec `cargo`: the UH-60, the Mi-8) lands a squad by the fight =====
   In a fight (not in a quiet part) a side's transport flying its round with soldiers aboard is sent, once in `every` s a side, to a
   landing zone (`pick`): open ground `r` m from one of the other side's units by the frame, nobody of theirs within `clear` m. It
   flies in fast, slows over the last `brake` m, comes down and sets its wheels on the ground (dust under its rotor below `dust` m),
   lets its soldiers out by both side doors (one every `gap` s, the squad runs out and patrols round), waits `wait` s, lifts off and
   flies on its round empty. An ally's fills up again on its pad. Shot down on the way: its soldiers go down with it. Choices draw on
   INS_RNG (the soldiers themselves on Squad.join's). */
const INSERT_CFG = { every: [30, 50], first: [12, 25], r: [70, 130], clear: 55, brake: 140, fast: 30, low: 35, gap: 0.45, wait: 1.5, side: 2.4, dust: 9, lz: 9, tries: 24 };
const INS_RNG = mulberry32(0x1a5e27), inRand = (a, b) => a + (b - a) * INS_RNG();
const _insQ = new V3();
const INSERT = {
  next: { ally: 0, enemy: 0 }, stat: { sent: 0, landed: 0, out: 0, lost: 0, aborted: 0, moved: 0 },
  update(dt) {
    if (!AUD.fighting || AUD.calm) { for (const s of ['ally', 'enemy']) this.next[s] = Math.max(this.next[s], T + inRand(...INSERT_CFG.first)); return; }
    for (const side of ['ally', 'enemy']) {
      if (T < this.next[side]) continue; this.next[side] = T + 3;   // (none ready, or no landing zone: looked for again in 3 s)
      const h = UNITS.find(u => u.side === side && u instanceof Heli && u.alive && u.cargo > 0 && u.state === 'fly' && !u.lz && !u.retreat);
      if (!h) continue;
      const lz = this.pick(side); if (!lz) continue;
      h.lz = lz; h.atk = h.arm = null; this.stat.sent++; this.next[side] = T + inRand(...INSERT_CFG.every);
    }
  },
  /* open ground near the other side by the frame, out of their way */
  pick(side) {
    const I = INSERT_CFG, foes = UNITS.filter(u => u.side !== side && u.alive && u.kind !== 'heli' && u.kind !== 'struct' && VIEW.near(u.pos, 60)); if (!foes.length) return null;
    for (let t = 0; t < I.tries; t++) {
      const f = foes[Math.floor(INS_RNG() * foes.length)], a = inRand(0, TAU), r = inRand(...I.r), x = f.pos.x + Math.cos(a) * r, z = f.pos.z + Math.sin(a) * r;
      if (!VIEW.near(_insQ.set(x, 0, z), 40) || fieldBlocked(x, z, I.lz) || (occAt(x, z) & OCC_ROAD)) continue;
      if (Math.abs(groundH(x + 6, z) - groundH(x - 6, z)) > 2 || Math.abs(groundH(x, z + 6) - groundH(x, z - 6)) > 2) continue;   // (level enough to land on)
      if (UNITS.some(u => u.side !== side && u.alive && Math.hypot(u.pos.x - x, u.pos.z - z) < I.clear)) continue;
      return { x, z, phase: 'in', t: 0 };
    }
    return null;
  },
  /* a transport's step on its way to a landing zone, on it and off it (from Heli.update; false: its normal round again) */
  step(h, dt) {
    const I = INSERT_CFG, L = h.lz, p = h.pos, g = groundH(L.x, L.z);
    if (h.retreat || (!AUD.fighting && L.phase === 'in' && !L.peace)) { h.lz = null; this.stat.aborted++; h.wps = h.round(); return false; }
    const dx = L.x - p.x, dz = L.z - p.z, d = Math.hypot(dx, dz), agl = p.y - groundH(p.x, p.z);
    if (L.phase === 'in' && !L.peace && T > (L.chk || 0)) {   // (a fight's drop on the way in, once a second: one of theirs come up to the spot, it lands elsewhere, or not at all)
      L.chk = T + 1;
      if (UNITS.some(u => u.side !== h.side && u.alive && u.kind !== 'heli' && u.kind !== 'struct' && Math.hypot(u.pos.x - L.x, u.pos.z - L.z) < I.clear)) {
        const n = this.pick(h.side); if (!n) { h.lz = null; this.stat.aborted++; h.wps = h.round(); return false; }
        L.x = n.x; L.z = n.z; this.stat.moved++; return true;
      }
    }
    if (L.phase === 'in') {
      const want = Math.atan2(dz, dx), turn = clamp(angleWrap(want - h.yaw), -0.6 * dt, 0.6 * dt); h.yaw += turn; h.cv = approachAngle(h.cv, h.yaw, HELI_ATK.course * dt);
      const vt = Math.min(I.fast, Math.max(1.5, d * I.fast / I.brake)) * clamp(1.2 - Math.abs(angleWrap(want - h.yaw)), 0.2, 1);
      h.v += clamp(vt - h.v, -6 * dt, 4 * dt); h.bankTo(turn / dt, dt);
      p.x += Math.cos(h.cv) * h.v * dt; p.z += Math.sin(h.cv) * h.v * dt;
      const yt = d > I.brake ? h.agl(p.x, p.z) + I.low : g + Math.max(0, (d - 4) * I.low / I.brake); p.y += clamp(yt - p.y, -5 * dt, 4 * dt);
      if (d < 4) { L.phase = 'down'; }
    } else if (L.phase === 'down') {   // (over the spot: down onto its wheels)
      h.v = Math.max(0, h.v - 4 * dt); h.bank *= 1 - Math.min(1, dt * 2);
      p.x += dx * Math.min(1, dt); p.z += dz * Math.min(1, dt);
      p.y = Math.max(g, p.y - Math.max(0.8, Math.min(4, (p.y - g) * 0.4)) * dt);
      if (p.y <= g + 0.01) { L.phase = 'unload'; L.t = 0; L.k = 0; this.stat.landed++; }
    } else if (L.phase === 'unload') {
      L.t += dt; h.v = 0;
      if (h.cargo > 0 && L.t >= L.k * I.gap) { this.out(h, L); L.k++; }
      else if (h.cargo <= 0 && L.t > L.k * I.gap + I.wait) L.phase = L.peace ? 'wait' : 'up';   // (a patrol dropped in silence: waited for, js/peace.js)
    } else if (L.phase === 'wait' || L.phase === 'board') { h.v = 0;   // (idling on the ground while they walk their loop, then taking them back aboard: PEACE.drops)
    } else if (L.phase === 'up') {
      p.y += Math.min(5, 1.5 + (p.y - g) * 0.3) * dt;
      if (p.y > g + 25) { h.lz = null; h.wps = h.round(); h.atkNext = T + inRand(...HELI_ATK.every); return false; }
    }
    if (agl < I.dust && h.spin > 15 && (L.puff = (L.puff || 0) - dt) <= 0) {   // (the rotor's downwash raising dust)
      L.puff = 0.06; const a = inRand(0, TAU), r = inRand(4, 9); _insQ.set(p.x + Math.cos(a) * r, groundH(p.x, p.z) + 0.5, p.z + Math.sin(a) * r);
      FX.dust.spawn(_insQ, { s0: 2, s1: 6, life: inRand(0.8, 1.4), a0: 0.35 * (1 - agl / I.dust), color: 0xa89878, smoke: true, v: _insQ.set(Math.cos(a) * 9, 0.6, Math.sin(a) * 9), drag: 2 });
    }
    return true;
  },
  /* one soldier out of a side door (each side in turn), into the squad it lands */
  out(h, L) {
    const I = INSERT_CFG, sd = L.k % 2 ? 1 : -1, c = Math.cos(h.yaw), s = Math.sin(h.yaw), x = h.pos.x - s * sd * I.side, z = h.pos.z + c * sd * I.side;
    h.cargo--;
    if (!walkable(x, z, x, z)) return;
    if (!L.q) {
      const loop = patrolLoop(h.pos.x, h.pos.z, 20, 45, [x, z]); if (loop.length < 3) { h.cargo = 0; return; }
      const q = L.q = new Squad(h.side, 0, x, z, loop); q.from = 'heli'; q.wi = 1; q.wait = 0; q.gap = 2; q.go = T + h.cargo * I.gap + 5; q.home = [x, z]; (L.peace ? PEACE.squads : BATTLE.squads).push(q);
    }
    const q = L.q; if (!(L.peace ? PEACE.squads : BATTLE.squads).includes(q) || q.flee) { h.cargo = 0; return; }
    const k = q.m.length; q.join(x, z); if (q.m.length === k) return;
    q.m[k].a = h.yaw + sd * Math.PI / 2; this.stat.out++;
  }
};
