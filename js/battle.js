'use strict';
/* ===== The fight: it starts when the music has armed it (js/audio.js) and ends when the music stops =====
   On arming an enemy base is built on one of the map's sites, out of sight, with a garrison; the camera goes to it, the
   allies' columns and helicopters too. While the fight lasts, enemy columns, squads and helicopters keep arriving (always out
   of sight). Both sides shoot at each other on timers; the gunship fires the selected weapon on the beat, only at what its
   table allows (WEAPONS.hits). Vehicles die into wrecks that cool and sink, soldiers into a puff of dust, base structures
   into rubble. When the music stops everybody holds fire; after the hold the enemies leave the frame and are taken away out of
   sight, the base too.                                                                                              */

/* tracers brighter than white, so that they bloom (SENSOR's over(): what is over 1.9 at the exposure); a unit's / the gunship's */
const TRACER_GLOW = { unit: 6, gun: 3 };
const ABANDON = 5;   // seconds after the stand-down a vehicle that lost a track is left by its crew (js/damage.js: immobile)
const COST_RESET = 60;   // seconds of silence (no music) after which the mission cost on the HUD starts again from 0: a new mission
/* the fight is where the camera looks: a column halts for a fight only within COL_ZONE m past the frame (VIEW.near), further off it
   fires on the move and drives on, and the allies' fire does an enemy vehicle out there no harm, so it comes into the frame. Nobody
   fires at all unless the shooter or its target is within FIRE_NEAR m past the frame: out there nobody sees it */
const COL_ZONE = 60, FIRE_NEAR = 150;

/* ---- wrecks: burnt, smoking, cooling in four stages on the thermal sensor, then sinking into the ground (keep: base rubble stays
   until the base goes) ---- */
const _wk = new V3(), _wv = new V3();
const WRECKS = {
  list: [],
  add(obj, s, keep, pos, roll) {
    toWreck(obj, 0); this.list.push({ obj, pos: pos || obj.position, t: 0, stage: 0, s, puff: 0, keep: !!keep, y0: obj.position.y, roll, veh: obj.userData.veh });   // (roll: a vehicle knocked out on the move, still rolling; veh: a vehicle's wreck, in the way of the traffic)
    let n = 0; for (const w of this.list) if (!w.keep) n++;
    if (n > 22) { const o = this.list.find(w => !w.keep && w.t < 130); if (o) o.t = 130; }   // (too many: the oldest sinks now)
  },
  dropUnder(root) { this.list = this.list.filter(w => w.obj.parent !== root); },
  update(dt) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const w = this.list[i]; w.t += dt;
      if (w.roll && (w.t > 130 || !w.roll.coast(dt))) { w.roll = null; w.y0 = w.obj.position.y; }
      const st = w.t < 25 ? 0 : w.t < 60 ? 1 : w.t < 100 ? 2 : 3; if (st !== w.stage) { w.stage = st; toWreck(w.obj, st); }
      if (w.t < 45 && (w.puff -= dt) <= 0) {
        w.puff = lerp(0.12, 0.7, w.t / 45); _wk.set(w.pos.x, w.pos.y + 1.4, w.pos.z);
        FX.smoke.spawn(_wk, { s0: 2 * w.s, s1: 7 * w.s, life: rand(2.5, 4.5), a0: 0.42 * (1 - w.t / 60), color: 0x1c1a18, v: _wv.set(WIND.x * 1.5 + rand(-0.5, 0.5), rand(2, 3.5), WIND.z * 1.5 + rand(-0.5, 0.5)), drag: 0.3 });
        if (w.t < 14) FX.fire.spawn(_wk, { s0: 1.8 * w.s, s1: 3.2 * w.s, life: 0.4, a0: 0.75, v: _wv.set(rand(-1, 1), 3, rand(-1, 1)) });
      }
      if (!w.keep && w.t > 130) { w.obj.position.y -= 0.35 * dt; if (w.obj.position.y < w.y0 - 4) { scene.remove(w.obj); this.list.splice(i, 1); } }
    }
  }
};
/* a soldier gone: a burst of dust that hides him as he goes (lighter than the ground, so it shows from above), a wisp of smoke in it */
const _pc = new THREE.Color(), PUFF_MAX = 12;   // (hit puffs a step at most; a death always puffs)
function puffDust(p) {
  _pc.copy(ENV.dustTint).lerp(ENV.smokeTint, 0.35); const c = _pc.getHex();
  for (let i = 0; i < 8; i++) { _wk.set(p.x + rand(-0.6, 0.6), p.y + rand(0.3, 1.4), p.z + rand(-0.6, 0.6)); FX.puff.spawn(_wk, { s0: rand(1.6, 2.4), s1: rand(5, 7), life: rand(1.2, 2), a0: 0.8, color: c, v: _wv.set(rand(-2.5, 2.5), rand(0.8, 2.6), rand(-2.5, 2.5)), drag: 2.2 }); }
  _wk.set(p.x, p.y + 1, p.z); FX.smoke.spawn(_wk, { s0: 2, s1: 6, life: rand(1.6, 2.4), a0: 0.35, color: 0x3a3632, v: _wv.set(WIND.x, rand(1, 2), WIND.z), drag: 0.6 });
}
/* a soldier hit and still up: a small kick of dust where the round struck */
function hitPuff(p) {
  if (BATTLE.puffN >= PUFF_MAX) return; BATTLE.puffN++;
  _pc.copy(ENV.dustTint).lerp(ENV.smokeTint, 0.35); const c = _pc.getHex();
  for (let i = 0; i < 3; i++) { _wk.set(p.x + rand(-0.4, 0.4), p.y + rand(0.2, 1.1), p.z + rand(-0.4, 0.4)); FX.puff.spawn(_wk, { s0: rand(0.8, 1.2), s1: rand(2.5, 3.5), life: rand(0.6, 1), a0: 0.7, color: c, v: _wv.set(rand(-1.5, 1.5), rand(1, 2.5), rand(-1.5, 1.5)), drag: 2.5 }); }
}
/* a hit of size s: a full blast from 1 up, else a light one (many a second); air: no ground, no crater */
function hitFx(x, y, z, s, air) {
  if (s >= 1 && !air) { blast(_wk.set(x, 0, z), s); return; }
  _wk.set(x, air ? y : groundH(x, z) + 0.3, z);
  FX.flash.spawn(_wk, { s0: s * 5, s1: s * 10, life: 0.14 }); if (!air) GLOW.hit(_wk, s);
  FX.fire.spawn(_wk, { s0: s * 2.5, s1: s * 5, life: 0.25, a0: 0.8 });
  for (let i = 0; i < (s >= 1 ? 4 : 1); i++) FX.smoke.spawn(_wk, { s0: s * 3, s1: s * 9, life: rand(1.2, 2.4), a0: 0.36, color: 0x2c2823, v: _wv.set(rand(-2, 2) * s, rand(1, 3), rand(-2, 2) * s), drag: 1.2 });
  if (air) return;
  FX.dust.spawn(_wk, { s0: s * 3, s1: s * 10, life: rand(0.9, 1.6), a0: 0.5, color: ENV.dustTint.getHex(), v: _wv.set(rand(-3, 3), rand(0.5, 2), rand(-3, 3)), drag: 2 });
  if (Math.random() < 0.25) FX.scorch.spawn(_wk, s * 2.2, 15);
}

const _bm = new V3(), _bla = new V3(), _bt = new V3(), _bd = new V3(), _bp = new V3(), _bx = new V3(1, 0, 0), _br = new V3(), _bd2 = new V3(), _wobs = [];
const BATTLE = {
  base: null, spent: 0, silent: 0, silentRT: 0, ruins: [], cols: [], squads: [], helis: [], focus: null, chase: null, log: [], stat: { in: 0, out: 0, abandoned: 0, seenIn: 0, seenOut: 0, shots: 0, uShots: 0, uBeat: 0, uBand: 0, uLate: 0, volleys: 0, drops: 0, uDmg: 0, splash: 0, salvos: 0, salvoBeat: 0, salvoLate: 0, subShots: 0, subOff: 0, rush: 0, hops: 0, near: 0, miss: 0, feed: 0, breaks: 0, cooks: 0, tosses: 0, ricochet: 0, dismounts: 0, outOf: 0, bailed: 0, doorMax: 0, allyFeed: 0, scatter: 0, refocus: 0, yield: 0, bypass: 0, ghost: 0, bump: 0, locks: 0, lockShots: 0, spared: 0, steer: 0, shove: 0, quiet: 0, unjam: 0, assaults: 0, deploys: 0, scatterV: 0, rescat: 0, farPlace: 0, farTail: 0, lased: 0, clusters: 0, skeets: 0, skeetHits: 0, cluSalvo: [] }, surgeUntil: 0, rockets: [], forceUntil: 0,
  pend: [], missiles: [], mgBursts: [], was: false, downT: -99, nextWave: 0, nextHeli: 0, nextSquad: 0, nextBase: 0, nextQrf: 0, nextAsq: 0, nextField: 0, spots: [], wantGo: null, waitT: 0, nextCall: 0, autoTick: 0, seekT: 0, fTick: 0, lastShot: -9, shotRT: -9, fedT: 0, rushT: 0, gridN: -1, manualUntil: 0, nextSwitch: 0, laserUntil: 0, lasTick: 0, beam: null, offT: 0, cooks: [], tosses: [], nextFeed: 0, nextAllyFeed: 0, nextAllyCol: 0, allyFrameT: 0, feedT: 0, breakUntil: 0, armT: -99, ricoN: 0, puffN: 0, lock: null, lase: null, pod: null, subs: [], lockLog: [], atP: new V3(),
  init() {
    const geo = new THREE.BoxGeometry(1, 1, 1); geo.translate(0.5, 0, 0);
    this.beam = new THREE.Mesh(geo, sensorMat(new THREE.MeshBasicMaterial({ color: 0xff4a36, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }), 1));   // the laser: a red core
    this.beam.frustumCulled = false; this.beam.renderOrder = 8; this.beam.visible = false; scene.add(this.beam);
    this.beamGlow = new THREE.Mesh(geo, sensorMat(new THREE.MeshBasicMaterial({ color: 0xff1808, transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }), 0.8));   // and a wide red haze round it
    this.beamGlow.frustumCulled = false; this.beamGlow.renderOrder = 8; this.beamGlow.visible = false; scene.add(this.beamGlow); this.lasHit = new V3();
    for (const id in UNIT_VARIANTS) unitModel(id);   // (every model built now, under the splash)
    for (const type in BASE_MODELS) baseModel(type);
    for (const site of LAYOUT.sites) baseLane(site);   // (the ruts from each site's gate to its road: hidden till a base stands there)
  },
  after(d, fn) { this.pend.push({ t: T + d, fn }); },
  /* an enemy came (in) or was taken away (out) at p: counted, and whether that was in the frame (it never should be) */
  seen(kind, p) { this.stat[kind]++; if (VIEW.onScreen(p, 0)) this.stat[kind === 'in' ? 'seenIn' : 'seenOut']++; },
  inFrame(p) { const n = VIEW.ndc(p); return n.z < 1 && Math.abs(n.x) < 0.9 && Math.abs(n.y) < 0.85; },
  /* can the sensor bring it under the reticle? Not by the map's edge, where the frame cannot be centred on it (VIEW.fits; a few
     metres of slack: the reticle's width); the gunship leaves those to the allies */
  reach(u) { return VIEW.fits(u.pos.y - groundH(u.pos.x, u.pos.z) > 3 ? this.behind(_br.copy(u.pos)) : u.pos, 4); },
  /* the ground point behind one in the air, on the camera's line of sight through it (p: where it is; set to that point) */
  behind(p) {
    const y = p.y; _bd2.subVectors(p, camera.position).normalize(); let t = 0;
    for (let i = 0; i < 3; i++) t = (groundH(p.x + _bd2.x * t, p.z + _bd2.z * t) - y) / Math.min(-0.05, _bd2.y);   // (metres along it, down to the ground)
    p.x += _bd2.x * t; p.z += _bd2.z * t; p.y = 0; return p;
  },
  inPlay(p) { return VIEW.near(p, COL_ZONE) || this.slow(); },   // (COL_ZONE; very slow music fights group by group with breaks: anywhere then)

  /* ---- arming and standing down ---- */
  start() {
    if (!this.base) { const s = this.pickSite(); if (s) this.buildBase(s); }
    this.nextWave = T + rand(3, 8); this.nextHeli = T + rand(3, 8); this.nextSquad = T + rand(8, 16); this.fedT = 0; this.seekT = T + 1; this.nextQrf = T + 3; this.nextAsq = T + 6; this.nextField = T + rand(6, 12); this.spots = []; this.waitT = 0; this.armT = T; this.nextFeed = T + 2; this.breakUntil = 0; this.allyFrameT = T; this.nextAllyFeed = T + 6; this.nextAllyCol = T + 20;
    this.wantGo = this.base ? { n: 'obj', x: this.base.x, z: this.base.z } : null;   // (the camera stays: the base is where it goes on its next allowed transit)
    this.firstWave();
  },
  /* the first arrivals: a column on a road into the camera's zone from just out of sight (150–250 m), the allies to meet it */
  firstWave() {
    const node = this.toPlace(GUNSHIP.look.x, GUNSHIP.look.z); if (node.node < 0) return;
    if (this.columnTo('enemy', node, pick(UNIT_MIX.wave), true)) this.stat.first = T; else this.columnTo('enemy', node, pick(UNIT_MIX.wave));
    this.columnTo('ally', node, pick(UNIT_MIX.qrf));
  },
  standDown() {
    this.downT = T; this.focus = this.chase = null;
    for (const E of this.cols) if (!E.retreat) this.retreatCol(E);
    for (const s of this.squads) { s.flee = true; for (const m of s.m) m.retreat = true; }
    for (const h of this.helis) h.retreat = true;
    for (const c of this.cooks) c.n = 1;   // (what was still to pop goes up once more, then it is over)
    if (CFG.transitMin > 0 && this.base && Math.hypot(this.base.x - GUNSHIP.look.x, this.base.z - GUNSHIP.look.z) < ZONE.r) GUNSHIP.nextTransit = Math.min(GUNSHIP.nextTransit, T + rand(12, 20));   // (the camera leaves the base, which goes once out of sight)
  },
  /* a column drives off towards a road far from the camera */
  retreatCol(E) {
    E.retreat = true; E.hold = false; for (const v of E.col.u) { v.retreat = true; v.tgt = null; }
    if (!E.col.u.length) return;
    const N = ROADNET, c = []; for (let i = 0; i < 12; i++) { const k = randi(0, N.n - 1); c.push([k, Math.hypot(N.X[k] - CAM_TGT.x, N.Z[k] - CAM_TGT.z)]); }
    c.sort((a, b) => b[1] - a[1]); for (const [k] of c) if (E.col.reroute(k)) return;
  },


  update(dt) {
    updateArming();
    const war = AUD.combat, fight = AUD.fighting;
    if (war && !this.was) this.start();
    if (!war && this.was) this.standDown();
    this.was = war;
    const now = RT(); this.silent = AUD.active ? now - AUD.lastActive : this.silent + clamp(now - (this.silentRT || now), 0, 0.5); this.silentRT = now;   // (silence counted only while running: a paused wallpaper, music on, is no silence)
    if (this.spent && this.silent > COST_RESET) this.spent = 0;   // (the mission is over: the next one's cost from 0; the HUD rolls it down, HUD.spentAt)
    for (let i = this.pend.length - 1; i >= 0; i--) if (T >= this.pend[i].t) { const p = this.pend[i]; this.pend.splice(i, 1); p.fn(); }
    this.ricoN = 0; this.puffN = 0; this.flyMissiles(dt); this.flySubs(dt); this.flyRockets(dt); HELI_FLARES.update(dt); this.mgUpdate(dt); this.laser(dt); this.subBeat(); this.cookUpdate(dt);
    for (let i = UNITS.length - 1; i >= 0; i--) this.think(UNITS[i], dt, fight);
    for (let i = this.cols.length - 1; i >= 0; i--) {
      const E = this.cols[i], c = E.col;
      if (!c.u.length) { this.cols.splice(i, 1); continue; }
      if (!E.retreat) {   // under the gunship's fire a column does not stand still: it drives on, and from where it was halted, off down the road
        const lead = c.u[0], moving = E.move && c.path.L - lead.s > 3; if (!moving) E.move = false;
        if (E.scatHold && moving) { E.slowT = lead.v < 0.5 ? (E.slowT || 0) + dt : 0; if (E.slowT > 2 && (E.rescat || 0) < 3) { E.slowT = 0; E.rescat = (E.rescat || 0) + 1; if (this.spread(E, this.scatSpot(E.scatP, null, true), 140, (F, v) => this.scatGo(F, v, E.scatP), { clear: true })) this.stat.rescat++; } }   // (stuck on its dash behind a wreck or another vehicle: off another way, from where it stands)
        if (E.scatHold && !moving) { E.scat = T + E.scatHold; E.scatHold = 0; lead.dashUntil = 0; }   // (scattered: the hold starts once it is there, the dash over)
        const scat = E.scat > T, run = c.alarm > T && !scat;
        if (E.wasScat && !scat && !E.scatHold) { E.wasScat = false; if (!run) this.retask(E); }   // (held long enough: off at once, alone)   // (scat: scattered, holding where it got to; move: on its own way off the road, a fight or not)
        if (E.assault && (!E.assault.tgt.alive || T - E.assault.t > OFFROAD.assaultT || run)) E.assault = null;
        if (!E.ally && !run && !E.hold && !E.assault && !scat && !moving && T > (E.asT || 0)) { E.asT = T + rand(...OFFROAD.every); if (!this.slow()) this.assault(E); }
        if (!run && !E.hold && !E.dep && !moving && !scat && !E.assault && c.engaged && VIEW.near(lead.pos, 0) && (occAt(lead.pos.x, lead.pos.z) & OCC_ROAD)) this.deploy(E);
        if (run && T > (E.weave || 0)) { E.weave = T + rand(1.8, 2.6); for (const v of c.u) if (v.v > 2) { v.laneT = (v.laneK > 0 ? -1 : 1) * rand(1.5, 2.1); v.weaveUntil = T + 2.8; } }   // (under fire: they weave across the road, kerb to kerb)
        if (!E.ally && !run && !E.hold && !E.assault && !moving && !scat && T > (E.steerT || 0)) { E.steerT = T + rand(6, 10); if (!this.slow()) this.steer(E); }   // (not one on its own errand across a field)   // (very slow music fights group by group, with breaks: none sent on then)
        if (run && c.done && T > (E.runT || 0)) { E.hold = false; E.runT = T + 2; for (let k = 0; k < 6; k++) { const n = randi(0, ROADNET.n - 1); if (Math.hypot(ROADNET.X[n] - c.u[0].pos.x, ROADNET.Z[n] - c.u[0].pos.z) > 300 && c.reroute(n)) break; } }   // (no way found: tried again in 2 s, not every step)
        if (c.done && !c.engaged && !E.hold && !run && !scat) { if (!E.idle) E.idle = T + rand(8, 15); else if (T > E.idle) { E.idle = 0; this.retask(E); } } else E.idle = 0;   // (arrived and nothing to do: on to the next fight)
        c.update(dt, run || moving || (!E.hold && !(c.engaged && this.inPlay(lead.pos)))); continue;
      }
      c.update(dt, true);
      for (const v of c.u) if (v.stuck && v.alive && v.side === 'enemy' && T > this.downT + ABANDON) { delist(v); untrack(v.obj); this.stat.abandoned++; }   // (a lost track cannot drive off: its crew leaves it, no unit any more (no box, the quiet can start); the hull goes once out of sight)
      for (const v of c.u.slice()) if (!VIEW.onScreen(v.pos, 0.3)) { this.seen('out', v.pos); v.remove(); }
      if (c.u.length && c.done) this.retreatCol(E);
    }
    for (let i = this.squads.length - 1; i >= 0; i--) { const s = this.squads[i]; s.update(dt); if (!s.m.length) this.squads.splice(i, 1); }
    for (let i = this.helis.length - 1; i >= 0; i--) { const h = this.helis[i]; h.update(dt); if (h.out) this.helis.splice(i, 1); }
    WRECKS.update(dt);
    if (fight) { this.waves(); this.aimCamera(dt); this.autoArm(); this.lockStep(dt); } else { this.focus = this.chase = null; this.lock = null; }
    // the base: wrecked, it is left as a ruin and another is built elsewhere; a ruin, or the base after the fight, goes once out of sight
    const B = this.base;
    if (B && war && !B.parts.some(p => p.alive)) { this.ruins.push(B); this.base = null; this.nextBase = T + rand(12, 20); B.site.restUntil = T + 300; }   // (no base on that site again for five minutes)
    else if (B && !war && T > this.downT + 3 && !this.baseSeen(B)) this.removeBase(B);
    else if (!B && fight && T > this.nextBase && GUNSHIP.state !== 'transit') { const s = this.pickSite(); if (s) { this.buildBase(s); this.wantGo = { n: 'obj', x: s.x, z: s.z }; } else this.nextBase = T + 5; }
    for (const R of this.ruins.slice()) if (!this.baseSeen(R)) this.removeBase(R);
  }
};
