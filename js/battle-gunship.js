'use strict';
/* ===== The fight (js/battle.js): the gunship's fire on the beat — weapons, locks, missiles and bombs, splash, infantry under fire, laser, railgun, the camera in a fight, auto-switching ===== */
/* ---- splash: the blast of a bomb, a rocket or a shell hurts every enemy round it, not only the kinds the weapon is aimed at (the
   table says what a weapon is fired at, not what its blast spares): the gunship's blast radii, metres ---- */
const SPLASH = { h105: 10, hf: 8, apk: 6, gbu: 18 };
/* how far off a structure a hit still counts (from its 3 m pad): only what lands on it, but a bomb flattens what stands next to it too */
/* the CBU-97: its canister opens `open` m over the point, its `subs` submunitions come down on chutes over `fall` s to `hover` m, spread
   over a circle of `r` m (CLUSTER_PAT: three in, seven round, in its radii; turned with the line of sight from the aircraft); then one a
   sixteenth of the beat (on the kick's grid) fires its `skeets` down at once: each at the nearest enemy vehicle within `seek` m of it
   that the ones before have not already done for (`dmg` each: a car or an APC at one, a tank at two), else into the ground, its
   fragments killing the enemy's infantry within `frag.r` m */
const CLUSTER = { open: 40, subs: 10, fall: 1.0, hover: 15, r: 16, mark: 3, skeets: 4, seek: 9, dmg: 8, frag: { r: 4, dmg: 1.2 }, sub: 0.4 };
const CLUSTER_PAT = [...[0, 1, 2].map(i => [0.35 * Math.cos(i * TAU / 3 + 0.5), 0.35 * Math.sin(i * TAU / 3 + 0.5)]), ...[0, 1, 2, 3, 4, 5, 6].map(i => [0.88 * Math.cos(i * TAU / 7), 0.88 * Math.sin(i * TAU / 7)])];   // (where each submunition comes down, in CLUSTER.r)
const STRUCT_REACH = { gbu: 8 }, structReach = (w, r) => Math.min(r, STRUCT_REACH[w.id] || 4);
/* ---- the gunship's weapons' ballistics: n rounds a trigger (step apart, spread in metres), damage and its radius, the blast's
   size, the tracer; missile: seconds of flight (it lands on the next beat once past halfway, or at its deadline) ---- */
/* rounds a trigger by the beat's strength (from a weak beat to the strongest), and the light guns that fire on any beat in dense music */
const BURST = { g25: [5, 14], b40: [2, 5], apk: [2, 6] }, BURST_LET_GO = 8, LIGHT_ARMS = new Set(['g25', 'g30', 'b40']);
/* fast music: the light guns fire between the beats too, on a grid locked to the kick (subdivisions of a beat at a tempo 0..1 over it) */
const SUBDIV = { g25: [[0.2, 2], [0.6, 4]], g30: [[0.4, 2]], b40: [[0.4, 2]] };
const GUN = {
  g25:  { n: 8, step: 0.024, spread: 2.2, dmg: 0.34, r: 2.4, fx: 0.35, tw: 0.16, tl: 7, gap: 0.16 },
  g30:  { n: 1, step: 0,     spread: 1.6, dmg: 2.4,  r: 3.4, fx: 0.8,  tw: 0.28, tl: 8, gap: 0.34 },   // (single aimed rounds, three a second at most)
  b40:  { n: 4, step: 0.25,  spread: 3,   dmg: 2.2,  r: 4,   fx: 0.9,  tw: 0.3,  tl: 8, gap: 0.3 },
  h105: { n: 1, step: 0,     spread: 1.5, dmg: 17,   r: 10,  fx: 3,    tw: 0.7,  tl: 9, gap: 0.5 },
  hf:   { n: 1, step: 0,     spread: 0.5, dmg: 18,   r: 5,   fx: 2.2,  missile: 1.5, gap: 0.5 },
  apk:  { n: 4, step: 0.25,  spread: 6,   dmg: 5,    r: 5,   fx: 1.3,  missile: 1.0, gap: 0.5 },
  gbu:  { n: 1, step: 0,     spread: 1,   dmg: 22,   r: 12,  fx: 4.6,  missile: 2.2, gap: 0.5, bomb: true },
  cbu:  { n: 1, step: 0,     spread: 3,   dmg: 0,    r: 0,   fx: 1.5,  missile: 2.2, gap: 0.5, bomb: true, cluster: true },   // (to a point CLUSTER.open m over the ground, no homing: BATTLE.cluster)
  aim:  { n: 1, step: 0,     spread: 0,   dmg: 8,    r: 7,   fx: 1.6,  missile: 1.3, gap: 0.5, air: true },
  las:  { dps: 7, gap: 0 },
  rail: { dmg: 30, r: 5, len: 64, gap: 0.5 }
};
/* (what each weapon is best at, for the auto-switching, is the target's spec's `pref`, by weapon: 1 unless listed) */
/* (armour against the light guns, a factor on their damage to a vehicle (a 25 mm burst stops a car, an APC takes a long hammering), is
   the target's spec's `armor`, by weapon; so is the GBU-39's on a building) */
/* the missiles' and the bomb's bodies in flight, a scale on a 1.7 m missile (js/effects.js: missileFx) */
const MISSILE_S = { hf: 1, apk: 1.1, gbu: 1.2, cbu: 1.3, aim: 1.6 };
const CUT = [0.55, 0.93];   // the share of its way past which a missile waits for a beat, at most and at least (BATTLE.cut; was 0.55 for the beat, 0.8 for the wait)
/* the auto-switching changes weapon while the one in hand reloads longer than this (or two beats), seconds */
const RELOAD_HOP = 1.5;
const HEAVY_ARMS = new Set(['h105', 'hf', 'gbu', 'cbu', 'rail', 'apk']);
const RET_ON = 0.07, OFF_SWITCH = 3;
/* the AIM-9X's lock: the seeker takes LOCK.t s of a helicopter held under the reticle (off it, the lock slips back; off it for
   `lose` s, it is gone); then SHOOT, and the launch `fire` s on (on a strong beat if one falls between win[0] and win[1] s) */
const LOCK = { t: 1.4, fire: 0.5, lose: 0.5, win: [0.35, 0.7] };
/* the seekers that lock on before the launch, and how long they take: the AIM-9X's infrared one on a helicopter; the Hellfire's
   semi-active laser one on the spot the sensor's designator puts on a vehicle on the ground (the Hellfire then flies to that spot,
   wherever the laser holds it: BATTLE.lase, the sensor kept on the target until the hit) */
const LOCK_T = { aim: LOCK.t, hf: 0.8 };   // the reticle is "on" a target within this of the frame's centre (in half frame heights): no shot before that
/* a gun already fires at a target this near the reticle (half frame heights): its rounds land under the reticle and walk onto the
   target as the sensor comes round; the missiles, the laser and the railgun wait for it to be on */
const RET_NEAR = 0.4, NEAR_ARMS = new Set(['g25', 'g30', 'b40', 'h105']);
/* a trigger on target that lands off it anyway: [chance, metres off from, to] (the 25 mm sprays as it is) */
const MISS = { g30: [0.25, 3, 7], b40: [0.2, 3, 8], h105: [0.2, 5, 12] };
/* a light gun's round glancing off armour: the chance of a ricochet per hit is the target's spec's `rico`; at most RICO_MAX of them a step */
const RICO_MAX = 8;
/* infantry under fire: soldiers within max(r0, k × the blast's radius) of a hit run 8–16 m away from it for 2.5–4 s, not firing;
   their squad keeps twice its spacing for `spread` s. Once he has run, a soldier stands his ground for `rest` s (and fires) */
const SCATTER = { r0: 10, k: 3, d: [8, 16], t: [2.5, 4], v: 3.6, spread: 10, rest: 4 };

Object.assign(BATTLE, {
  /* ---- the gunship ---- */
  /* where the rounds come from: the gun's barrel in the frame, else its mount on the same side of the fuselage just out of the frame
     (js/guns.js); side: a missile off a pylon, metres to the side under the lens */
  muzzle(out, side) {
    this.barrel = !side && !!GUNS.muzzleAt(ARMS.cur, out, 45); if (this.barrel) return out;
    if (!side) return GUNS.sideAt(ARMS.cur, out, GUN_SIDE_D);
    const e = camera.matrixWorld.elements; return out.copy(camera.position).addScaledVector(_bt.set(e[4], e[5], e[6]), -5.5).addScaledVector(_bt.set(e[0], e[1], e[2]), side);
  },
  /* the target for a weapon: the one it is on while that is alive and in the frame, else the nearest to the frame's centre */
  target(w) {
    const f = this.focus; if (f && f.alive && w.hitSet.has(f.kind) && this.inFrame(f.pos) && this.reach(f) && !SCREEN.hides(f) && !this.doomed(f)) return f;
    let best = null, bs = 1e9;
    for (const u of UNITS) { if (!this.canHit(w, u) || this.doomed(u)) continue; const d = Math.hypot(u.pos.x - CAM_TGT.x, u.pos.z - CAM_TGT.z) * (u.kind === 'struct' && u.type !== 'aa' ? 1.6 : 1) * AA.prio(u); if (d < bs) { bs = d; best = u; } }   // (the air defence first: AA.prio)
    if (best) { this.offT = 0; this.focus = best; } return best;
  },
  /* the damage the gunship's missiles in flight will do to u, as strike() deals it: a homing one's in full, the rest by where they land */
  incoming(u) {
    let s = 0; const S0 = this.lase, fly = u.kind === 'heli' && u.pos.y > groundH(u.pos.x, u.pos.z) + 8;
    for (const m of this.missiles) {
      const G = m.G, w = m.w, S = G.air ? 0 : SPLASH[w.id] || 0, r = Math.max(G.r, S); if (G.cluster || (!w.hitSet.has(u.kind) && !S) || fly !== !!G.air) continue;
      const on = m.tgt === u || (m.laser && S0 && S0.m === m && S0.tgt === u), d = on ? 0 : Math.max(0, Math.hypot(u.pos.x - m.to.x, u.pos.z - m.to.z) - (u.kind === 'struct' ? 3 : u.kind === 'inf' ? 0 : 1.5)); if (d >= (u.kind === 'struct' ? structReach(w, r) : r)) continue;
      s += m.dmg * (1 - d / r) * (u.kind === 'inf' ? 3 : 1) * (u.spec.armor[w.id] || 1);
    }
    return s;
  },
  /* a missile on its way will kill it: no other weapon is wasted on it meanwhile (a 105 mm shell gets there first, and one is as dead
     from either), the sensor goes on to the next */
  doomed(u) { return this.missiles.length > 0 && u.hp > 0 && this.incoming(u) >= u.hp; },
  /* an enemy in the frame that weapon w may hit (and the sensor sees: not in a smoke screen in TV, js/smoke.js) */
  canHit(w, u) { return u.side === 'enemy' && w.hitSet.has(u.kind) && this.inFrame(u.pos) && this.reach(u) && !SCREEN.hides(u); },
  /* the target in the frame nearest the reticle other than x (null: none) */
  nearestTo(w, x) {
    let best = null, bs = 1e9;
    for (const u of UNITS) { if (u === x || !this.canHit(w, u) || this.doomed(u)) continue; const n = VIEW.ndc(u.pos), d = Math.hypot(n.x * camera.aspect, n.y); if (d < bs) { bs = d; best = u; } }
    return best;
  },
  onBeat(band, st) {
    if (!ready || !AUD.fighting || paused) return;
    this.unitsOnBeat(band, st, false); AA.onBeat(band, st); ILLUM.onBeat(band, st); this.cookBeat(band, st); SCREEN.onBeat();
    for (const m of this.missiles) if (m.p > this.cut(m)) m.rush = true;               // what is in flight and near enough lands on this beat (cut)
    this.gunOnBeat(band, st, false);
  },
  /* a song fading out: the share of the gunship's shots it still fires (AUD.fade); a drop's surge at full (the loudness over ~2 s lags behind its return) */
  fadeK() { return T < this.surgeUntil ? 1 : AUD.fade; },
  /* the gunship on a beat: the selected weapon, if the beat suits it (force: a drop, at once) */
  gunOnBeat(band, st, force) {
    if (GUNSHIP.state !== 'orbit' || T < GUNSHIP.settled) return;                     // (flying to another place, or just arrived: the sensor is not on anything yet)
    const w = ARMS.w, f = CFG.fire / 100; if (!w || f <= 0) return;
    force = force || T < this.forceUntil;   // (a drop's shot waits up to 1.5 s for the reticle to come onto a target)
    const fv = force ? 1 : this.fadeK();   // (a song fading out: fewer shots, none at its end; FADE)
    if (fv < 1 && Math.random() > fv) return;
    if (w.band === 'hold') { const t = this.target(w); if (t && this.onReticle(t)) { this.laserUntil = T + (force ? 1.5 : 0.5); if (force) this.forceUntil = 0; } return; }
    if (LOCK_T[w.id]) { const L = this.lock; if (L && L.shootT && T - L.shootT >= LOCK.win[0] && st > 1.2) this.launch(w, L); return; }   // (the AIM-9X and the Hellfire only through their lock: SHOOT, then on a strong beat or LOCK.fire s on)
    const idle = T - this.lastShot, strong = st > 1.45 || (band === 'low' && AUD.heavy > 0.45), any = fv >= 1;
    let ok = w.band === 'strong' ? (strong || (any && band === 'low' && idle > w.reload + 2.5)) : (w.band === band || (any && idle > 1.4 / Math.min(2, f)) || (LIGHT_ARMS.has(w.id) && AUD.drive > 0.6));   // (music with no such beats: any beat will do after a while, not in a fading song; dense music: any beat for the light guns)
    if (AUD.calm && st <= 1.45) ok = false;                                            // (a quiet part: only the strong beats)
    if (!force && (!ok || idle < GUN[w.id].gap || (f < 1 && Math.random() > f))) return;
    const t = this.target(w), k = t ? this.shotAt(w, t) : 0; if (!k || !ARMS.shoot()) return;   // (at what the reticle is on, or a gun's at what it is coming onto)
    this.noteShot(k);
    if (force) this.forceUntil = 0;
    if (ARMS.st[w.id].reload > 0) this.autoTick = Math.min(this.autoTick, T + 0.3);   // (it has to reload: another weapon may take over meanwhile)
    this.lastShot = T; this.shotRT = RT(); this.stat.shots++; this.fire(w, t, st, 1, k > 1 ? this.atP : null);
  },
  /* the lock of the weapon in hand (LOCK_T: the AIM-9X on a helicopter, the Hellfire on the laser's spot on a vehicle) on what it has
     (each step, in a fight); none while a Hellfire is still flying to the spot (the designator is busy: lase) */
  lockStep(dt) {
    const w = ARMS.w, LT = w && LOCK_T[w.id]; let L = this.lock;
    if (!LT || GUNSHIP.state !== 'orbit' || T < GUNSHIP.settled || CFG.fire <= 0 || this.lase) { this.lock = null; return; }
    if (L && L.w !== w.id) L = this.lock = null;
    if (L && L.shootT) { if (!L.t.alive || !this.canHit(w, L.t)) this.lock = null; else if (T >= L.fireT) { const fv = this.fadeK(); if (fv < 1 && Math.random() > fv) L.fireT = T + LOCK.fire; else this.launch(w, L); } return; }   // (SHOOT: the launch is coming; a song fading out: held, tried again LOCK.fire s on)
    const t = this.target(w);
    if (!t || (t.kind === 'heli') !== (w.id === 'aim') || !ARMS.ready(w)) { if (L && (L.k -= dt / LT * 2) <= 0) this.lock = null; return; }
    if (!L || L.t !== t) { L = this.lock = { w: w.id, t, t0: T, k: 0, off: 0, shootT: 0, fireT: 0 }; this.stat.locks++; }
    if (this.onAim(t)) { L.off = 0; L.k = Math.min(1, L.k + dt / LT); }
    else { L.off += dt; L.k = Math.max(0, L.k - dt / LT); if (L.off > LOCK.lose) { this.lock = null; return; } }
    if (L.k >= 1) { L.shootT = T; L.fireT = T + LOCK.fire; }
  },
  launch(w, L) {
    this.lock = null; if (!ARMS.shoot()) return;
    this.lockLog.push({ w: L.w, t0: L.t0, shoot: L.shootT, fire: T }); if (this.lockLog.length > 40) this.lockLog.shift();
    if (ARMS.st[w.id].reload > 0) this.autoTick = Math.min(this.autoTick, T + 0.3);
    this.lastShot = T; this.shotRT = RT(); this.stat.shots++; this.stat.lockShots++; this.fire(w, L.t, 1.6, 1, null);
  },
  /* between the beats: on each point of the grid (the kick's beat split in 2 or 4 by the tempo) the light gun fires a short burst
     unless a shot went within most of a step before (no ammunition taken: the rate is the music's, the store cosmetic) */
  subBeat() {
    const w = ARMS.w, S = w && SUBDIV[w.id]; if (!S || !AUD.beatP || AUD.calm || !AUD.fighting) { this.gridN = -1; return; }
    let n = 1; for (const [t, k] of S) if (AUD.tempo > t) n = k; if (n < 2) { this.gridN = -1; return; }
    const q = AUD.beatP / n, now = RT(), g = Math.floor((now - AUD.kickT) / q); if (g === this.gridN || now - AUD.kickT > AUD.beatP * 2) return;
    const fresh = this.gridN < 0; this.gridN = g; if (fresh) return;   // (just back on the grid: wait for its next point, not fire off it)
    const f = CFG.fire / 100, fv = this.fadeK(); if (GUNSHIP.state !== 'orbit' || T < GUNSHIP.settled || now - this.shotRT < q * 0.6 || !ARMS.ready(w) || (f < 1 && Math.random() > f) || (fv < 1 && Math.random() > fv)) return;   // (a fading song: fewer, FADE)
    const t = this.target(w), k = t ? this.shotAt(w, t) : 0; if (!k) return;
    this.noteShot(k); this.shotRT = now; this.stat.subShots++; this.stat.subOff = Math.max(this.stat.subOff, Math.abs((now - AUD.kickT) - g * q));
    this.fire(w, t, 1.15, 0.5, k > 1 ? this.atP : null);   // (half the damage: faster music, more fire, not a quicker fight)
  },
  /* a drop (js/audio.js): for 4 s everybody fires twice as often; a volley now, the AA and the flares, and the heaviest weapon there is */
  onDrop() {
    if (!ready || !AUD.fighting || paused) return;
    this.surgeUntil = T + 4; this.stat.drops++;
    for (const u of UNITS) if (u.tgt && !u.ready && u.cool > 0.6) u.cool = rand(0, 0.6);
    this.unitsOnBeat('low', 3, true);
    if (CFG.aa && GUNSHIP.state === 'orbit') { AA.burst(true); AA.drop(6); }
    if (CFG.autoArms && T >= this.manualUntil) {   // (a weapon picked by hand stays)
      let best = null, bs = 0;
      for (const w of ARMS.enabled()) {
        if (!HEAVY_ARMS.has(w.id) || !ARMS.ready(w)) continue;
        let s = 0; for (const u of UNITS) if (this.canHit(w, u)) s += u.spec.pref[w.id] || 1;
        if (s > bs) { bs = s; best = w; }
      }
      if (best && best.id !== ARMS.cur) { ARMS.select(best.id); this.focus = null; HUD.markArms(); this.nextSwitch = T + rand(7, 12); }
    }
    this.forceUntil = T + 1.5; this.gunOnBeat('low', 3, true);
  },
  /* is the target under the reticle (RET_ON)? Never a shot off it: one the sensor cannot bring there in OFF_SWITCH s is given up
     for the one nearest the reticle (aimCamera) */
  onReticle(u) { return this.onAim(u); },
  /* is it under the reticle: the frame's centre (at the map's edge the sensor's point stays there too, GUNSHIP.update) */
  onAim(u, r = RET_ON) { const n = VIEW.ndc(u.pos); return Math.hypot(n.x * camera.aspect, n.y) < r; },
  /* near the reticle: a gun may already fire */
  near(u) { return this.onAim(u, RET_NEAR); },
  /* the ground under the reticle: the sensor's point, the frame's centre */
  aimPoint(out) { const L = GUNSHIP.look; return out.set(L.x, groundH(L.x, L.z), L.z); },
  /* where a trigger at t goes: 0 no shot, 1 the target, 2 off it (MISS), 3 under the reticle while the target is only near it;
     2 and 3 put the point in atP */
  shotAt(w, t) {
    if (this.onReticle(t)) {
      const M = MISS[w.id]; if (!M || Math.random() >= M[0]) return 1;
      const a = rand(0, TAU), r = rand(M[1], M[2]), x = t.pos.x + Math.cos(a) * r, z = t.pos.z + Math.sin(a) * r; this.atP.set(x, groundH(x, z), z); return 2;
    }
    if (!NEAR_ARMS.has(w.id) || !this.near(t)) return 0;
    this.aimPoint(this.atP); return 3;
  },
  noteShot(k) { if (k === 2) this.stat.miss++; else if (k === 3) this.stat.near++; },
  /* the camera onto a unit: a little ahead of a moving one, so the slew's lag leaves the reticle on it */
  lookAt(u) {
    this.velOf(u, _bd); const lead = 2 / (SLEW_LOCK * GUNSHIP.slewK) + 0.125; _bp.set(u.pos.x + _bd.x * lead, 0, u.pos.z + _bd.z * lead);
    if (u.pos.y - groundH(u.pos.x, u.pos.z) > 3) { _bp.y = u.pos.y; this.behind(_bp); }   // (one in the air: the ground point behind it on its own line of sight; the line to the frame's centre missed it by 10 m and more)
    GUNSHIP.track(_bp);
  },
  velOf(u, out) {
    if (u.kind === 'inf') { const S = u.scatter; if (!S || T >= S.until) return out.set(0, 0, 0); const dx = S.x - u.pos.x, dz = S.z - u.pos.z, d = Math.hypot(dx, dz); return d < 0.3 ? out.set(0, 0, 0) : out.set(dx / d * SCATTER.v, 0, dz / d * SCATTER.v); }   // (a soldier running from a hit: the sensor leads him)
    const v = u.v || 0, a = u.cv != null ? u.cv : u.yaw || 0; return out.set(Math.cos(a) * v, 0, Math.sin(a) * v);   // (cv: a helicopter's course, sliding sideways)
  },
  /* a trigger pull at t; the beat's strength st sets how many rounds (BURST) and how big the blasts look (not their damage); at: a point
     to put them on instead (a miss, or the ground under the reticle: no lead) */
  fire(w, t, st, dk = 1, at = null) {
    const G = GUN[w.id], A = at && at.clone(); GUNS.shot(w.id);
    if (w.id === 'rail') { this.spent += w.cost; this.rail(w, G, t); return; }
    const k = clamp(((st || 1.5) - 1) / 1.5, 0, 1), B = BURST[w.id], n = B ? Math.round(lerp(B[0], B[1], k)) : G.n, fx = G.fx * (0.85 + 0.35 * k), dmg = G.dmg * G.n / n * dk;   // (a trigger does the same damage, in more or fewer rounds)
    this.lastBurst = n; if (G.missile && w.use > 1) this.pod = { id: w.id, n: 0, of: n };
    if (G.missile && !G.air && !A) SCREEN.threat(t);   // (a missile or a bomb on its way: its smoke, js/smoke.js)   // (a salvo of n (BURST: 2–6 by the beat): its rockets counted as they go, the HUD's salvo reticle)
    // a gun's burst goes where the sensor points: the point at the trigger (the target, led, or `at`) kept as an offset from the
    // sensor's point, so later rounds follow the reticle, not a target running off under it (a missile flies to its target);
    // once the aircraft is off to another place (a transit) the rest stay on the trigger's point
    const P0 = A || t.pos, fl = G.missile || 0.28; let px = P0.x, pz = P0.z;
    if (!A && !G.missile) { this.velOf(t, _bd); px += _bd.x * fl; pz += _bd.z * fl; }
    let mx = P0.x, mz = P0.z; if (!A && G.cluster) { this.velOf(t, _bd); const L = G.missile + CLUSTER.fall + 4 * (AUD.beatP ? AUD.beatP / 4 : 0.125); mx += _bd.x * L; mz += _bd.z * L; }   // (the CBU-97 has no homing: it opens where a moving target will be once its skeets fire, not where it was at release)
    const ox = px - GUNSHIP.look.x, oz = pz - GUNSHIP.look.z, lx = GUNSHIP.look.x, lz = GUNSHIP.look.z, tx = t.pos.x, tz = t.pos.z;
    for (let i = 0; i < n; i++) this.after(i * G.step, () => {
      if (i && !G.missile && GUNSHIP.state === 'orbit' && Math.hypot(GUNSHIP.look.x - lx - (t.pos.x - tx), GUNSHIP.look.z - lz - (t.pos.z - tz)) > BURST_LET_GO) return;   // (the sensor off to another target, not following this one: the trigger let go, not a line of hits across the ground between them)
      this.spent += w.cost;   // (the money: every round of the burst fired, every rocket of the salvo; none the trigger let go of)
      const a = rand(0, TAU), r = Math.sqrt(Math.random()) * G.spread, c = Math.cos(a) * r, s = Math.sin(a) * r, L = GUNSHIP.state === 'orbit' ? GUNSHIP.look : null;
      const to = G.missile ? new V3(mx + c, 0, mz + s) : L ? new V3(L.x + ox + c, 0, L.z + oz + s) : new V3(px + c, 0, pz + s);
      to.y = G.air ? t.pos.y + t.ah : groundH(to.x, to.z) + (G.cluster ? CLUSTER.open : 0);
      if (G.missile && G.air && t.kind === 'heli') HELI_FLARES.dump(t);   // (it sees the missile coming: flares, for the look)
      if (G.missile) { if (this.pod && this.pod.id === w.id) this.pod.n++; this.missiles.push({ w, G, tgt: G.spread < 2 && !A ? t : null, from: this.muzzle(new V3(), rand(-1, 1) > 0 ? rand(8, 14) : rand(-14, -8)).addScaledVector(_bt.set(camera.matrixWorld.elements[4], camera.matrixWorld.elements[5], camera.matrixWorld.elements[6]), -3), to, p: 0, t: 0, dur: G.missile, rush: false, puff: 0, fx, dmg, laser: w.id === 'hf' });
        if (w.id === 'hf') { this.lase = { tgt: t, p: t.pos.clone(), m: this.missiles[this.missiles.length - 1] }; this.stat.lased++; }   // (the designator holds the spot on it until the hit)
        return; }
      this.muzzle(_bm); _bt.subVectors(to, _bm); const d = _bt.length();
      GLOW.trace(FX.tracers.spawn(_bm, _bt.multiplyScalar(1 / fl), { life: fl, len: G.tl, w: G.tw, color: 0xffc070, glow: TRACER_GLOW.gun }), G.tw);   // (a cannon's carries a light: js/lights.js)
      FX.tracers.spawn(_bm, _bt, this.barrel ? { life: 0.08, len: 45, w: G.tw * 2.5, color: 0xffd090 } : { life: 0.06, len: 20, w: G.tw * 1.3, color: 0xffd090 });   // (out of the barrel in the frame, or in from its edge: a streak back to the muzzle for the first frames)
      this.after(fl, () => { hitFx(to.x, to.y, to.z, fx); this.strike(to, G.r, dmg, w, false); });
    });
  },
  /* how far along its way a missile or a bomb waits for a beat and makes for it on one: about a beat of its own flight short of the
     end (the faster the music and the slower it flies, the nearer the ground: a bomb no longer hangs high, then drops at 6x) */
  cut(m) { return clamp(1 - (AUD.beatP || 0.5) / m.dur, CUT[0], CUT[1]); },
  flyMissiles(dt) {
    for (let i = this.missiles.length - 1; i >= 0; i--) {
      const m = this.missiles[i], G = m.G; m.t += dt;
      const S = this.lase;
      if (m.laser) { if (S && S.m === m) { if (S.tgt.alive) S.p.copy(S.tgt.pos); m.to.copy(S.p); } }   // (a Hellfire: to the laser's spot, where the sensor holds it; its target dead meanwhile: the spot stays where it was)
      else if (m.tgt && m.tgt.alive) { m.to.copy(m.tgt.pos); m.to.y += G.air ? m.tgt.ah : 0; }
      if (m.t > m.dur * 1.5) m.rush = true;                                         // (no beat came: the deadline)
      m.p += dt / m.dur * (m.rush ? 6 : m.p < this.cut(m) ? 1 : 0.25);   // (past its cut it waits for a beat, then makes for it)
      if (m.p >= 1 && G.cluster) { this.missiles.splice(i, 1); this.cluster(m.to, m.w); continue; }
      if (m.p >= 1) { this.missiles.splice(i, 1); if (S && S.m === m) this.lase = null; hitFx(m.to.x, m.to.y, m.to.z, m.fx, G.air); this.strike(m.to, G.r, m.dmg, m.w, G.air); continue; }
      _bp.lerpVectors(m.from, m.to, m.p); missileFx(m, _bp, _bd.subVectors(m.to, m.from).normalize(), { s: MISSILE_S[m.w.id] || 1, motor: !G.bomb });
    }
  },
  /* the CBU-97's canister opens at p (CLUSTER): its submunitions spread out and down, and fire their skeets one a sixteenth */
  cluster(p, w) {
    const C = CLUSTER, ax0 = p.x - camera.position.x, az0 = p.z - camera.position.z, an = Math.hypot(ax0, az0) || 1, ax = ax0 / an, az = az0 / an;
    FX.flash.spawn(p, { s0: 5, s1: 12, life: 0.16 }); FX.smoke.spawn(p, { s0: 2, s1: 7, life: 1.6, a0: 0.4, color: 0xc8c8c0, v: _wv.set(0, -1, 0), drag: 1 }); this.stat.clusters++;
    const subs = CLUSTER_PAT.map(([s, t]) => { const x = p.x + (ax * s - az * t) * C.r + rand(-1, 1), z = p.z + (az * s + ax * t) * C.r + rand(-1, 1); return { from: p.clone(), p: p.clone(), at: new V3(x, groundH(x, z) + C.hover, z), t: 0, spin: rand(0, TAU), fired: 0 }; });
    this.subs.push(...subs);
    const q = AUD.beatP ? AUD.beatP / 4 : 0.125, ph = AUD.beatP ? (((RT() + C.fall - AUD.kickT) % q) + q) % q : 0, d0 = C.fall + (q - ph) % q, hit = new Map();   // (the first on the grid once they are down; hit: what each vehicle has coming)
    subs.forEach((s, i) => this.after(d0 + i * q, () => this.skeets(s, hit, w)));
  },
  /* a submunition fires its skeets down: each at the nearest enemy vehicle in reach not yet done for, else into the ground */
  skeets(s, hit, w) {
    const C = CLUSTER; s.fired = T; this.stat.cluSalvo.push(RT()); if (this.stat.cluSalvo.length > 40) this.stat.cluSalvo.shift();
    for (let k = 0; k < C.skeets; k++) {
      this.stat.skeets++; let best = null, bd = C.seek;
      for (const u of UNITS) { if (u.side !== 'enemy' || !u.alive || u.kind === 'inf' || !w.hitSet.has(u.kind) || (hit.get(u) || 0) >= u.hp) continue; const d = Math.hypot(u.pos.x - s.at.x, u.pos.z - s.at.z); if (d < bd) { bd = d; best = u; } }
      const to = best ? _bp.set(best.pos.x, best.pos.y + best.ah * 0.8, best.pos.z) : _bp.set(s.at.x + rand(-4, 4), 0, s.at.z + rand(-4, 4)); if (!best) to.y = groundH(to.x, to.z);
      FX.tracers.spawn(s.p, _bd.subVectors(to, s.p).multiplyScalar(1 / 0.06), { life: 0.06, len: 7, w: 0.32, color: 0xfff0c0, glow: TRACER_GLOW.unit });   // (the slug of molten copper, down)
      const x = to.x, y = to.y, z = to.z;
      if (best) { hit.set(best, (hit.get(best) || 0) + C.dmg); this.stat.skeetHits++; const v = best; this.after(0.06, () => { hitFx(x, y, z, 0.7); hit.set(v, hit.get(v) - C.dmg); if (v.alive) { this.note(w, v); hurt(v, C.dmg); } }); }   // (hit: the damage still on its way; once it lands it is in hp)
      else this.after(0.06, () => { hitFx(x, y, z, 0.45); for (let i = UNITS.length - 1; i >= 0; i--) { const u = UNITS[i]; if (u.side === 'enemy' && u.kind === 'inf' && u.alive && Math.hypot(u.pos.x - x, u.pos.z - z) < C.frag.r) { this.note(w, u); hurt(u, C.frag.dmg); } } });
    }
    FX.flash.spawn(s.p, { s0: 1.2, s1: 2.4, life: 0.06, color: 0xfff4e0 });
    const g = new V3(s.at.x, s.at.y - C.hover, s.at.z); this.scare(g, C.frag.r, 'enemy'); this.scatterNear(g);
  },
  /* the submunitions on their chutes: out and down from the canister, easing in, then drifting down a little as they spin */
  flySubs(dt) {
    const C = CLUSTER;
    for (let i = this.subs.length - 1; i >= 0; i--) {
      const s = this.subs[i]; s.t += dt; const k = Math.min(1, s.t / C.fall), e = 1 - (1 - k) * (1 - k);
      s.p.lerpVectors(s.from, s.at, e); if (k >= 1) s.p.y = s.at.y - Math.min(4, (s.t - C.fall) * 1.5);
      s.spin += dt * 14; _bd.set(Math.cos(s.spin) * 0.3, -1, Math.sin(s.spin) * 0.3).normalize(); FX.bodies.add(s.p, _bd, C.sub);
      if (s.fired && T - s.fired > 0.35) this.subs.splice(i, 1);
    }
  },
  /* the damage of a hit at p: every enemy the weapon is allowed to hit within r, falling off with the distance */
  strike(p, r, dmg, w, air) {
    const S = air ? 0 : SPLASH[w.id] || 0; r = Math.max(r, S);   // (a blast: every enemy on the ground within its radius, of any kind)
    for (let i = UNITS.length - 1; i >= 0; i--) {
      const u = UNITS[i], aimed = w.hitSet.has(u.kind); if (u.side !== 'enemy' || (!aimed && !S)) continue;
      const fly = u.kind === 'heli' && u.pos.y > groundH(u.pos.x, u.pos.z) + 8; if (fly !== !!air) continue;
      const d = Math.max(0, Math.hypot(u.pos.x - p.x, u.pos.z - p.z, air ? u.pos.y - p.y : 0) - (u.kind === 'struct' ? 3 : u.kind === 'inf' ? 0 : 1.5)); if (d >= (u.kind === 'struct' ? structReach(w, r) : r)) continue;   // (a structure: only what lands on it, STRUCT_REACH)
      if (aimed) this.note(w, u); else this.stat.splash++;   // (the weapon's log keeps to its table: what it was fired at)
      hurt(u, dmg * (1 - d / r) * (u.kind === 'inf' ? 3 : 1) * (u.spec.armor[w.id] || 1));
      const ri = aimed && u.alive && u.spec.rico[w.id]; if (ri && Math.random() < ri) this.ricochet(u);
    }
    if (!air) { this.scare(p, r, 'enemy'); this.scatterNear(p); }
  },
  /* infantry of a side under fire at p (a blast of radius r): who is close runs from it (SCATTER), his squad spreads out */
  scare(p, r, side) {
    const R = Math.max(SCATTER.r0, SCATTER.k * r);
    for (const q of this.squads) {
      if (q.side !== side || q.flee || !q.m.length) continue; let hit = false;
      for (const s of q.m) { const d = Math.hypot(s.position.x - p.x, s.position.z - p.z); if (d < R && s.alive && this.scatter(s, p, d)) hit = true; }
      if (hit) q.spreadUntil = T + SCATTER.spread;
    }
  },
  /* one soldier off to a walkable spot 8–16 m away from p (the way away from it, give or take 60°) */
  scatter(s, p, d) {
    if (T < (s.scareT || 0)) return false;   // (running, or just stopped)
    const away = d > 0.5 ? Math.atan2(s.position.z - p.z, s.position.x - p.x) : rand(0, TAU);
    for (let t = 0; t < 6; t++) {
      const a = away + rand(-1.05, 1.05), r = rand(...SCATTER.d) * (1 - t * 0.12), x = s.position.x + Math.cos(a) * r, z = s.position.z + Math.sin(a) * r;
      if (!walkable(s.position.x, s.position.z, x, z)) continue;
      const dur = rand(...SCATTER.t); s.scatter = { x, z, ox: s.position.x, oz: s.position.z, until: T + dur }; s.scareT = T + dur + SCATTER.rest; s.cool = Math.max(s.cool, dur + rand(0.3, 1)); s.ready = 0; this.stat.scatter++; return true;
    }
    return false;
  },
  /* a round of a light gun glancing off armour: a spark and one to three bright streaks bouncing up and away */
  ricochet(u) {
    if (this.ricoN >= RICO_MAX) return; this.ricoN++; this.stat.ricochet++;
    const p = new V3(u.pos.x + rand(-1, 1), u.pos.y + u.ah * rand(0.4, 0.9), u.pos.z + rand(-1, 1)); _bd.subVectors(p, camera.position).normalize();
    FX.flash.spawn(p, { s0: 1.4, s1: 2.6, life: 0.05, color: 0xfff4e0 });
    for (let i = 0, n = randi(1, 3); i < n; i++) { _bt.set(_bd.x + rand(-0.7, 0.7), Math.abs(_bd.y) * 0.5 + rand(0.3, 1), _bd.z + rand(-0.7, 0.7)).normalize().multiplyScalar(rand(45, 90)); FX.tracers.spawn(p, _bt, { life: rand(0.15, 0.35), len: rand(2, 4), w: 0.12, color: 0xfff0c8, grav: 9.8 }); }
  },
  note(w, u) { if (u.col) u.col.alarm = T + 20; this.log.push(w.id + ' ' + u.kind); if (this.log.length > 600) this.log.shift(); },
  /* the laser: a beam kept up by the beats, burning its target */
  laser(dt) {
    const w = ARMS.w; let t = w && w.band === 'hold' && T < this.laserUntil && AUD.fighting && GUNSHIP.state === 'orbit' ? this.target(w) : null; if (t && !this.onReticle(t)) t = null;
    this.beam.visible = this.beamGlow.visible = !!t; if (!t) return; this.spent += w.cost * dt;
    this.muzzle(_bm); _bt.set(t.pos.x, t.pos.y + t.ah * 0.7, t.pos.z); _bd.subVectors(_bt, _bm); const d = _bd.length(), k = rand(0.16, 0.26);
    this.beam.position.copy(_bm); this.beam.quaternion.setFromUnitVectors(_bx, _bd.multiplyScalar(1 / d)); this.beam.scale.set(d, k, k);
    this.beamGlow.position.copy(_bm); this.beamGlow.quaternion.copy(this.beam.quaternion); this.beamGlow.scale.set(d, k * 4, k * 4);
    this.lasHit.copy(_bt);   // (the red glow round it: js/lights.js)
    if ((this.lasTick -= dt) <= 0) { this.lasTick = 0.06; this.note(w, t); FX.fire.spawn(_bt, { s0: 1.4, s1: 3.2, life: 0.22, a0: 0.85, color: 0xff3a1c }); FX.smoke.spawn(_bt, { s0: 1.5, s1: 5, life: 1.4, a0: 0.3, color: 0x2c2823, rise: 1.5 }); }
    hurt(t, GUN.las.dps * dt * (t.kind === 'inf' ? 4 : 1));
  },
  /* the railgun: the slug goes through everything on a line (along the column it hits) */
  rail(w, G, t) {
    this.muzzle(_bm); _bt.set(t.pos.x, t.pos.y + t.ah * 0.5, t.pos.z); _bd.subVectors(_bt, _bm); const d = _bd.length();
    FX.tracers.spawn(_bm, _bd.multiplyScalar(1 / 0.1), { life: 0.1, len: d * 0.6, w: 0.5, color: 0xcfe4ff });
    const air = t.kind === 'heli' && t.pos.y > groundH(t.pos.x, t.pos.z) + 8, a = t.col || air ? (t.yaw || 0) : rand(0, TAU), cx = Math.cos(a), cz = Math.sin(a), x0 = t.pos.x, z0 = t.pos.z, y0 = t.pos.y;
    if (air) { hitFx(x0, y0 + t.ah, z0, 1.4, true); this.note(w, t); hurt(t, G.dmg); return; }
    for (let k = -8; k <= 8; k++) this.after(Math.abs(k) * 0.012, () => hitFx(x0 + cx * k * 8, 0, z0 + cz * k * 8, k ? 0.6 : 1.6));
    for (let i = UNITS.length - 1; i >= 0; i--) {
      const u = UNITS[i]; if (u.side !== 'enemy' || !w.hitSet.has(u.kind) || (u.kind === 'heli' && u.pos.y > groundH(u.pos.x, u.pos.z) + 8)) continue;
      const dx = u.pos.x - x0, dz = u.pos.z - z0, al = dx * cx + dz * cz; if (Math.abs(al) > G.len || Math.abs(dx * cz - dz * cx) > G.r) continue;
      this.note(w, u); hurt(u, G.dmg);
    }
  },
  /* the camera: onto the target; with nothing to shoot at in the frame for a while, to the nearest enemy there is */
  aimCamera(dt) {
    const S = this.lase; if (S && GUNSHIP.state === 'orbit') { if (S.tgt.alive) { this.focus = S.tgt; this.lookAt(S.tgt); } return; }   // (a Hellfire on its way: the laser stays on its target until the hit)
    if ((this.fTick -= dt) > 0) { if (this.focus && this.focus.alive && GUNSHIP.state === 'orbit') this.lookAt(this.focus); return; }
    this.fTick = 0.4; if (GUNSHIP.state === 'transit') { this.offT = 0; this.focus = this.chase = null; return; }
    const w0 = ARMS.w;   // a weapon picked by hand: the auto-switching takes over again after 30 s, or 3 s after the click once nothing it may hit is left round here
    if (CFG.autoArms && T < this.manualUntil && T > this.manualUntil - 27 && w0 && !UNITS.some(u => u.alive && u.side === 'enemy' && w0.hitSet.has(u.kind) && Math.hypot(u.pos.x - GUNSHIP.look.x, u.pos.z - GUNSHIP.look.z) < 250)) { this.manualUntil = 0; this.autoTick = 0; }
    const man = !CFG.autoArms || T < this.manualUntil; let here = null, dm = null;
    for (const u of UNITS) if (u.side === 'enemy' && this.inFrame(u.pos) && this.reach(u)) { if (!this.doomed(u)) here = here || u; else dm = dm || u; }   // (never away from enemies still in the frame; dm: one a missile is on its way to)
    // away from the zone only when the gunship may leave it (a quiet part, past its stay and its timer) and no enemy is in the frame
    const go = !here && !dm && GUNSHIP.mayLeave(this.dry());
    if (this.wantGo && go) { const d = this.wantGo; this.wantGo = null; this.focus = null; GUNSHIP.goTo(d); return; }
    if (go && !man) {   // to another fight: the base, or one out in the country
      const c = this.spots.filter(s => this.hot(s, 160) && UNITS.some(u => u.side === 'ally' && Math.hypot(u.pos.x - s.x, u.pos.z - s.z) < 130)); if (this.base && this.hot(this.base, 120)) c.push(this.base);   // (only where both sides already are)
      const far = c.filter(s => Math.hypot(s.x - GUNSHIP.look.x, s.z - GUNSHIP.look.z) > ZONE.r); if (far.length) { const s = pick(far); this.focus = null; GUNSHIP.goTo({ n: 'tgt', x: s.x, z: s.z }); return; }
    }
    const w = ARMS.w, f = w ? this.target(w) : null;
    let t = f; if (f && this.offT > OFF_SWITCH) { const g = this.nearestTo(w, f); if (g) { this.focus = t = g; this.offT = 0; this.stat.refocus++; } }   // (it got away from the reticle: the one nearest it now)
    if (t) { this.chase = null; this.seekT = T + 0.8; this.lookAt(t); this.offT = this.onAim(t) ? 0 : this.offT + 0.4; return; }
    if (dm) { this.focus = dm; this.offT = 0; this.chase = null; this.lookAt(dm); return; }   // (nothing else for the weapon in hand here: the sensor follows the missile's target to the hit, every frame as its focus; target() skips it)
    this.focus = null; this.offT = 0; if (T < this.seekT) { if (this.chase && this.chase.alive) this.lookAt(this.chase); return; }   // (on the way to the next one: it is followed)
    this.chase = null;
    if (here && !man) {   // enemies here that no enabled weapon may hit: the sensor stays on them and the allies are called in to finish them
      this.lookAt(here);
      if (!this.waitT) { this.waitT = T + 40; if (!this.backed(here.pos)) this.columnTo('ally', this.toPlace(here.pos.x, here.pos.z), pick(UNIT_MIX.qrf)); }
      if (T < this.waitT) return;
    } else this.waitT = 0;
    const en = man && w ? [w] : ARMS.enabled(); let best = null, bd = 1e9;   // (a weapon chosen by hand: to what it can hit)
    for (const u of UNITS) { if (u.side !== 'enemy' || !en.some(q => q.hitSet.has(u.kind)) || !this.reach(u) || this.doomed(u)) continue; let d = Math.hypot(u.pos.x - GUNSHIP.look.x, u.pos.z - GUNSHIP.look.z); const ad = this.allyD(u.pos); if (ad < MIXED.r) d *= MIXED.k; else if (ad < 80) d *= 0.25; else if (d * 0.4 < bd && this.backed(u.pos)) d *= 0.4; if (d < bd) { bd = d; best = u; } }   // (rather where the allies are in the frame with them (MIXED), then where they are near; backed() only for one that could win)
    if (best) bd = Math.hypot(best.pos.x - GUNSHIP.look.x, best.pos.z - GUNSHIP.look.z);
    if (best && !this.backed(best.pos) && T > this.nextCall) { this.nextCall = T + 25; this.columnTo('ally', this.toPlace(best.pos.x, best.pos.z), pick(UNIT_MIX.qrf)); }   // (nobody of ours there: a column is called in)
    if (!best) { if (man) this.manualUntil = 0; return; }   // (nothing anywhere for the chosen weapon: the auto-switching takes over)
    this.seekT = T + (man ? 2.5 : 5);
    if (bd < ZONE.r) { this.lookAt(best); this.chase = best; } else if (!GUNSHIP.mayLeave(this.dry())) this.rush(); else GUNSHIP.goTo(VIEW.clampIn({ n: 'tgt', x: best.pos.x, z: best.pos.z }));
  },
  /* how much the auto-switching wants weapon `id` for these units of a kind: their specs' `pref`, averaged (1 unless listed) */
  prefOf(L, id) { const p0 = L[0].spec.pref[id] || 1; let s = 0, same = true; for (const u of L) { const p = u.spec.pref[id] || 1; s += p; if (p !== p0) same = false; } return same ? p0 : s / L.length; },
  /* the auto-switching: the enabled weapon that suits what is in the frame and how heavy the music is */
  autoArm() {
    if (!CFG.autoArms || T < this.manualUntil || T < this.autoTick || this.lock || this.lase) return;   // (never in the middle of a lock, nor with a Hellfire on its way)
    const P = this.pod; if (P && P.id === ARMS.cur && P.n < P.of) return;   // (nor mid-salvo: its rockets ripple off for up to 1.25 s, the pod's marks with them; pending ones are not yet `incoming`)
    this.autoTick = T + 1;
    const w0 = ARMS.w, s0 = w0 && ARMS.st[w0.id], hop = w0 && w0.mag && s0.reload > Math.max(RELOAD_HOP, 2 * (AUD.beatP || 0.5));   // (the weapon in hand reloads for a while: one that is ready fires meanwhile)
    const cnt = {}, by = this._byKind || (this._byKind = {}); for (const k in by) by[k].length = 0; let any = false; for (const u of UNITS) if (u.side === 'enemy' && this.inFrame(u.pos) && this.reach(u) && !this.doomed(u)) { cnt[u.kind] = (cnt[u.kind] || 0) + 1; (by[u.kind] || (by[u.kind] = [])).push(u); any = true; }
    if (!any) return;
    let best = null, bs = 0, cur = 0, alt = null, as = 0;   // (switching at once if the one in hand has nothing to do here, else after its dwell)
    for (const w of ARMS.enabled()) {
      let s = 0; for (const k of w.hitSet) if (cnt[k]) s += Math.min(4, cnt[k]) * this.prefOf(by[k], w.id);
      s *= (HEAVY_ARMS.has(w.id) ? 0.6 + 0.8 * AUD.heavy : 1.2 - 0.4 * AUD.heavy) * (ARMS.ready(w) ? 1 : 0.5);
      if (w.id === ARMS.cur) cur = s; if (s > bs) { bs = s; best = w; }
      if (w.id !== ARMS.cur && ARMS.ready(w) && s > as) { as = s; alt = w; }
    }
    if (hop && alt) { ARMS.select(alt.id); this.focus = null; HUD.markArms(); this.stat.hops++; this.nextSwitch = T + s0.reload + rand(0.5, 2); return; }   // (the reloaded one may win it back soon after)
    if (best && best.id !== ARMS.cur && (cur === 0 || (T > this.nextSwitch && bs > cur * 1.2))) { ARMS.select(best.id); this.focus = null; HUD.markArms(); this.nextSwitch = T + rand(7, 12); }
  },
});
