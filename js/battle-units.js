'use strict';
/* ===== The fight (js/battle.js): units shooting at each other — their guns, machine guns, troops out of the APCs, cook-offs, rocket runs, the BM-21, Stingers, RPGs ===== */
/* ---- how each unit shoots is its spec's `fire` (js/variants.js): range, reload, tracers per shot and their look, accuracy, damage,
   where the muzzle is, and the beat it fires on (reloaded, it waits for a beat of its band: rifles and technicals the hats, APCs and
   helicopters the snare, tanks the kick; after 1.2 s any beat will do, after 3 s with none it fires anyway) ---- */
/* a vehicle's machine gun (its spec's `mg`: the tanks' and the APCs'; the one on its roof; the Bradley's coaxial, only at a soldier within `coax` rad of where its turret
   points) at the other side's infantry within `range` m, as well as its gun at its own target: `reload` s, then a burst of `n` rounds
   `tick` s apart on a beat of its `band` (as the units' guns: any beat after 1.2 s, none after 3 s). Loosely aimed: only `acc` of the
   bursts hit (one round of it, `dmg` scaled for the sides as the units' fire), the rest kick up dust `spread` m round him. The roof gun
   turns onto him first (`wait` s at most); the gunship's AA fire has it before the infantry (AA.burst) */
const MG = { range: 120, reload: [2.5, 5], n: [4, 7], tick: 0.08, acc: 0.2, dmg: 3, spread: [1.5, 5], band: 'high', v: 600, wait: 1, coax: 0.35 };
const UNIT_BEAT_MAX = 24;   // unit shots on one beat at most (a volley)
/* a helicopter's rocket run: it dives in, and on a beat looses a salvo of unguided rockets that burst on and round the target */
const ROCKET = { n: 8, step: 0.07, v: 220, spread: 7, r: 6, dmg: 2.2, fx: 1.1, ally: 0.6, puff: 5 };   // (puff: metres between the trail's puffs)
/* a helicopter a missile is fired at throws out its flares (looks only: the missile flies on and hits as it would): `delay` s after the
   launch, `pairs` pairs `gap` s apart from its dispensers (userData.flares, js/helis.js), out to the side at `v` m/s, back and `up`,
   each burning `life` s at `s` × the gunship's own flares' size; once in `every` s at most */
const HELI_FLARE = { delay: [0.15, 0.4], pairs: [3, 5], gap: 0.12, v: [14, 22], back: [3, 7], up: [-2, 4], life: [2.2, 3], s: 2.5, every: 2 };
const _hfQ = new V3();
const HELI_FLARES = {
  list: [],
  dump(h) {
    const H = HELI_FLARE, D = h.obj && h.obj.userData.flares; if (!D || T < (h.flareT || 0)) return; h.flareT = T + H.every;
    const n = randi(H.pairs[0], H.pairs[1]), d0 = rand(H.delay[0], H.delay[1]); BATTLE.stat.heliFlares = (BATTLE.stat.heliFlares || 0) + 1;
    for (let i = 0; i < n; i++) BATTLE.after(d0 + i * H.gap, () => this.pair(h));
  },
  /* one from each dispenser, at the helicopter's own speed plus its kick out to that side */
  pair(h) {
    if (!h.alive || h.out) return;
    const H = HELI_FLARE, [x, y, z] = h.obj.userData.flares; h.obj.updateMatrixWorld(true); BATTLE.velOf(h, _hfQ);
    const c = Math.cos(h.yaw), sn = Math.sin(h.yaw);
    for (const sd of [-1, 1]) {
      const p = h.obj.localToWorld(new V3(x, y, sd * z)), ox = p.x - h.pos.x, oz = p.z - h.pos.z, side = (-sn * ox + c * oz) >= 0 ? 1 : -1, v = rand(H.v[0], H.v[1]), b = rand(H.back[0], H.back[1]);
      this.list.push({ p, v: new V3(_hfQ.x - sn * side * v - c * b, rand(H.up[0], H.up[1]), _hfQ.z + c * side * v - sn * b), life: rand(H.life[0], H.life[1]), puff: 0, s: H.s });
      FX.flash.spawn(p, { s0: 1.5 * H.s, s1: 2.5 * H.s, life: 0.08 });
    }
  },
  update(dt) { for (let i = this.list.length - 1; i >= 0; i--) if (!flareStep(this.list[i], dt, FX.fire)) this.list.splice(i, 1); }
};
/* a soldier's rocket at a vehicle (an RPG / an AT launcher; rifles do nothing to armour): `share` of the soldiers carry one (s.at), fired
   at the other side's nearest vehicle within `range` m once its `reload` is done, on the soldier's beat; `acc` of them hit, doing `dmg`
   (its target's spec's `rpg`: an APC at two, a tank at three); a flying body with a flame and a trail (missileFx at `s`), a blast where it lands */
const RPG = { share: 0.2, range: 160, min: 12, v: 140, reload: [25, 45], acc: 0.55, fx: 1.2, s: 0.5 };
/* the allies fire their spec's `allyRate` times as often (their helicopters most of all), each round doing less: their damage a second
   is only ALLY_DPS × the enemy's, so the fight looks busier without the allies clearing it before the gunship gets a word in */
const ALLY_DPS = 1.2;
/* the enemy's fire does this much to the allies (from cover, outnumbered as they are): they live to be seen in the fight */
const ALLY_TOUGH = 0.25, ALLY_TOUGH_K = u => u.side === 'ally' ? ALLY_TOUGH : 1;
const NO_GUN = { range: 200 };   // (a vehicle with no gun, a lorry: how near it looks for the enemy, to let its troops out: dismount)
/* (the damage factor shooter → target is the shooter's spec's `vs`, by the target's kind: 0, not a target for it) */
/* a turret's next target (a tank's, an APC's, a car's gun): by its distance times 1 + `turn` × the turn to it over 180° (one the gun
   points at first); the one it has kept unless another scores under `keep` × its; with none, the turret holds `hold` s where it was */
const TURRET_PICK = { turn: 1.5, keep: 0.65, hold: 3 };
/* the next target: rather one with an ally within MIXED.r m (in the frame with it: its ground reaches only 40–70 m from its centre), its distance × k */
const MIXED = { r: 35, k: 0.1 };
/* a knocked-out vehicle cooks off: its spec's `cook` pops, the first not before COOK.first s, each on a strong beat (or COOK.late s on), COOK.gap s apart */
const COOK = { first: 0.6, gap: 0.5, late: 1.6, toss: 0.35 };

Object.assign(BATTLE, {
  /* ---- units shooting at each other ---- */
  think(u, dt, fight) {
    if (u.spec.mlrs) this.mlrsThink(u, fight);
    const gun = u.spec.fire, F = gun || NO_GUN; if (!gun && !u.troops) { u.tgt = null; if (u.spec.mg && !u.dead && fight && !u.retreat) this.mgThink(u, dt); return; }   // (no gun: a lorry only looks for the enemy to let its troops out near)
    if (!fight || u.retreat || u.state === 'pad' || u.state === 'crash') { u.tgt = u.mgTgt = null; return; }
    if (u.tgt && !u.tgt.alive) { u.tgt = null; u.tgtGoneT = T; }   // (its turret holds where it was a while: Vehicle.pose)
    if (u.troops && T > (u.dropT || 0)) this.dismount(u);
    if ((u.think -= dt) <= 0) { u.think = rand(0.7, 1.3); const had = u.tgt; u.tgt = this.pickTarget(u, F); if (!u.tgt && had) u.tgtGoneT = T; }
    if (u.tgt && gun && (u.cool -= dt) <= 0) { if (!u.ready) u.ready = T; else if (T - u.ready > 3) { this.stat.uLate++; this.unitShot(u); } }   // (reloaded: it waits for a beat; with none, it fires anyway)
    if (u.spec.mg && !u.dead) this.mgThink(u, dt);
  },
  /* ---- a vehicle's machine gun at infantry (MG) ---- */
  mgThink(u, dt) {
    if (u.mgTgt && !u.mgTgt.alive) u.mgTgt = null;
    if ((u.mgThink -= dt) <= 0) { u.mgThink = rand(0.7, 1.3); u.mgTgt = this.mgTarget(u); }
    if (u.mgTgt && (u.mgCool -= dt) <= 0) { if (!u.mgReady) u.mgReady = T; else if (T - u.mgReady > 3) this.mgFire(u); }
  },
  /* the nearest soldier of the other side in its reach (the Bradley's coaxial: only one in front of its turret) */
  mgTarget(u) {
    const tr = !u.mg && u.turret, b = tr ? u.yaw - tr.rotation.y : 0; let best = null, bd = MG.range;
    for (const o of UNITS) {
      if (o.kind !== 'inf' || o.side === u.side || !o.alive) continue; const d = Math.hypot(o.pos.x - u.pos.x, o.pos.z - u.pos.z); if (d >= bd) continue;
      if (tr && Math.abs(angleWrap(Math.atan2(o.pos.z - u.pos.z, o.pos.x - u.pos.x) - b)) > MG.coax) continue; bd = d; best = o;
    }
    return best;
  },
  /* reloaded, on its beat: a burst at its soldier; hit or miss decided now, the round that hits (if one does) picked */
  mgFire(u) {
    const t = u.mgTgt, r = this.pace(); u.mgReady = 0; u.mgCool = rand(MG.reload[0], MG.reload[1]) / (u.side === 'ally' ? u.spec.allyRate : 1) / r;
    if (!t || !t.alive || T < u.aaUntil) return;
    if (!VIEW.near(u.pos, FIRE_NEAR) && !VIEW.near(t.pos, FIRE_NEAR)) { this.stat.quiet++; return; }
    const n = randi(MG.n[0], MG.n[1]), dmg = MG.dmg * (u.side === 'ally' ? ALLY_DPS / u.spec.allyRate : ALLY_TOUGH_K(t)) / r;
    this.mgBursts.push({ u, t, p: t.pos.clone(), n, k: randi(1, n), hit: Math.random() < MG.acc, dmg, tick: 0, wait: 0 }); u.mgUntil = T + 1.5 + n * MG.tick + MG.wait;
    this.stat.mgBursts = (this.stat.mgBursts || 0) + 1;
  },
  /* where its rounds leave: the roof gun's muzzle, else the coaxial's beside the turret's gun */
  mgMuzzle(u, out) {
    if (u.mg) return u.mgMuzzle(out);
    const b = u.turret ? u.yaw - u.turret.rotation.y : u.yaw; return out.set(u.pos.x + Math.cos(b) * 2.5, u.pos.y + u.spec.fire.mh, u.pos.z + Math.sin(b) * 2.5);
  },
  mgUpdate(dt) {
    for (let i = this.mgBursts.length - 1; i >= 0; i--) {
      const b = this.mgBursts[i], u = b.u, t = b.t;
      if (!u.alive || u.dead || b.n <= 0 || T < u.aaUntil) { this.mgBursts.splice(i, 1); continue; }
      if (t.alive) b.p.copy(t.pos);   // (gone meanwhile: the rest go where he was)
      if ((b.tick -= dt) > 0) continue; b.tick = MG.tick;
      if (u.mg && u.mgOff > 0.2 && T - u.mgAimT < 0.2 && (b.wait += MG.tick) < MG.wait) continue;   // (the gun is still turning onto him; mgOff is only fresh while it is posed: aimMG)
      const hit = b.hit && b.n === b.k && t.alive; b.n--;
      const a = rand(0, TAU), off = hit ? 0 : rand(MG.spread[0], MG.spread[1]), x = b.p.x + Math.cos(a) * off, z = b.p.z + Math.sin(a) * off, y = hit ? b.p.y + 1 : groundH(x, z);
      this.mgMuzzle(u, _bm); _bd.set(x - _bm.x, y - _bm.y, z - _bm.z); const d = _bd.length() || 1, fl = d / MG.v;
      FX.tracers.spawn(_bm, _bd.multiplyScalar(MG.v / d), { life: fl, len: 4, w: 0.15, color: u.side === 'ally' ? 0xffb060 : 0xa8ff8a, glow: TRACER_GLOW.unit });
      if (b.n % 2 === 0) FX.flash.spawn(_bm, { s0: 0.9, s1: 1.8, life: 0.05 });
      const dmg = b.dmg; this.after(fl, () => {
        if (hit) { if (t.alive) { hurt(t, dmg); this.stat.mgHits = (this.stat.mgHits || 0) + 1; if (!t.alive) this.stat.mgKills = (this.stat.mgKills || 0) + 1; } return; }
        _bp.set(x, y + 0.2, z); FX.dust.spawn(_bp, { s0: 0.5, s1: 1.8, life: rand(0.5, 0.8), a0: 0.5, color: ENV.dustTint.getHex(), v: _wv.set(rand(-1, 1), rand(1.5, 3), rand(-1, 1)), drag: 2 });   // (a spurt of dust)
      });
    }
  },
  /* ---- an APC's infantry: halted near the enemy (or at its own base), it lets them out by the rear door one by one; they run
     out in file and spread round it. If it moves off first, the rest stay aboard for the next halt ---- */
  dismount(u) {
    if (u.v > 0.5 || u.col && u.col.alarm > T) return;
    const t = u.tgt, B = this.base;
    if (!(t && Math.hypot(t.pos.x - u.pos.x, t.pos.z - u.pos.z) < 200) && !(u.side === 'enemy' && B && Math.hypot(B.x - u.pos.x, B.z - u.pos.z) < 160)) return;
    if (u.side === 'ally') { const cap = ALLY_FEED.inf * CFG.allies / 100; let n = 0; for (const s of UNITS) if (s.kind === 'inf' && s.side === 'ally' && ++n >= cap) return; }   // (enough of theirs on foot; counted, not filtered into a new array, and only once it has a reason to let them out)
    u.dropT = T + 3;
    const c = Math.cos(u.yaw), sn = Math.sin(u.yaw), x = u.pos.x - c * 3.4, z = u.pos.z - sn * 3.4;
    if (u.pos.y > groundH(u.pos.x, u.pos.z) + 0.3 || !walkable(x, z, x - c * 4, z - sn * 4)) return;   // (not off a bridge, not into a wall)
    const loop = patrolLoop(u.pos.x, u.pos.z, 18, 40, [x, z]); if (loop.length < 3) return;
    const q = new Squad(u.side, 0, x, z, loop), n = u.troops; q.from = 'door'; q.wi = 1; q.wait = 0; q.gap = 2; q.go = T + n * 0.6 + 5;
    this.squads.push(q); this.stat.dismounts++; u.dropT = T + n * 0.6 + 8; u.unload = T + n * 0.6 + 0.4;
    const out = () => {   // one through the door, facing out
      if (!u.alive || u.v > 0.5 || !u.troops || q.flee || !this.squads.includes(q)) { u.unload = 0; return false; }
      const dx = u.pos.x - Math.cos(u.yaw) * 3.4, dz = u.pos.z - Math.sin(u.yaw) * 3.4; if (!walkable(dx, dz, dx, dz)) return false;   // (the door where it is now: it may have crept on)
      const k = q.m.length; q.join(dx, dz); if (q.m.length === k) return false;
      const s = q.m[k]; s.a = u.yaw + Math.PI; u.troops--; this.stat.outOf++;
      this.stat.doorMax = Math.max(this.stat.doorMax, Math.hypot(s.position.x - u.pos.x, s.position.z - u.pos.z)); return true;
    };
    if (!out()) { this.squads.splice(this.squads.indexOf(q), 1); return; }
    for (let i = 1; i < n; i++) this.after(i * 0.6, out);
  },
  /* knocked out with its infantry aboard: one to three of them bail out round the wreck and fight on */
  bail(u) {
    const n = Math.min(u.troops, randi(1, 3)), side = u.side; u.troops = 0;
    if (!AUD.fighting) return;
    this.after(rand(0.5, 1), () => {
      const p = u.pos.clone();   // (where the wreck is now: it may have rolled on)
      let at = null;
      for (let t = 0, a0 = rand(0, TAU); t < 16; t++) {   // (all round it, then closer in: it may have rolled up to a wall)
        const a = a0 + t * TAU * 5 / 16, r = t < 8 ? 4.5 : 3.2, x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r; if (!walkable(x, z, x, z)) continue;
        const loop = patrolLoop(p.x, p.z, 15, 35, [x, z]); if (!at || loop.length > 2) at = { a, x, z, loop }; if (loop.length > 2) break;
      }
      if (!at) return;   // (a spot with a round to walk; in a lane between walls, none: they hold where they got out, not lost aboard)
      const { a, x, z, loop } = at, q = new Squad(side, n, x, z, loop); if (!q.m.length) return;
      q.from = 'bail'; q.wi = 1; q.wait = 0; q.go = T + 4; for (const s of q.m) { const jx = x + rand(-1.2, 1.2), jz = z + rand(-1.2, 1.2); if (walkable(jx, jz, jx, jz)) s.position.set(jx, groundH(jx, jz), jz); s.a = a; }
      this.squads.push(q); this.stat.bailed += q.m.length;
    });
  },
  /* the pace of the units' fire: up to twice as often in dense music, half in a quiet part, twice more in a drop's surge; each round
     does that much less, so the damage a second (and how long a fight lasts) stays the same */
  pace() { let r = (0.75 + 1.25 * AUD.drive) * (1 + 0.4 * AUD.tempo); if (AUD.calm) r /= 1.5; if (T < this.surgeUntil) r *= 2; return r; },
  unitShot(u) {
    if (u.kind === 'heli' && u.off(u.tgt) > HELI_ATK.cone) { u.think = 0; this.stat.heliHeld = (this.stat.heliHeld || 0) + 1; return false; }   // (turned off it since: holds fire, still loaded, and picks again)
    const F = u.spec.fire, r = this.pace(); u.ready = 0;
    u.cool = rand(F.reload[0], F.reload[1]) / (u.side === 'ally' ? u.spec.allyRate : 1) / r;
    if (!VIEW.near(u.pos, FIRE_NEAR) && !VIEW.near(u.tgt.pos, FIRE_NEAR)) { this.stat.quiet++; return; }   // (FIRE_NEAR: it holds fire, reloaded again)
    if (u.kind === 'inf' && u.tgt.spec.rpg && u.at && T > (u.rpgT || 0)) { this.rpg(u, u.tgt); return; }   // (a vehicle and a rocket ready: the rocket)
    if (!u.spec.vs[u.tgt.kind]) return;   // (rifles at armour: no harm, no shot)
    this.stat.uShots++; this.unitFire(u, u.tgt, F, r);
  },
  /* a beat: the units that have reloaded and whose band it is fire (any that waited 1.2 s too); a strong one (or a drop) is a volley of
     every unit in the frame that has reloaded */
  unitsOnBeat(band, st, volley) {
    const all = volley || st > 1.6; let n = 0;
    for (const u of UNITS) if (u.mgReady && u.mgTgt && (band === MG.band || all || T - u.mgReady > 1.2)) this.mgFire(u);   // (its band, a volley, or waited long enough: any beat)
    for (const h of UNITS) if (h.kind === 'heli' && h.arm && (band !== 'high' || st > 1.4) && this.salvo(h, h.arm.tgt)) this.stat.salvoBeat++;
    for (const u of UNITS) if (u.ml && !u.ml.go && T > u.ml.lay && (band === 'low' || st > 1.4)) this.ripple(u);   // (a rocket launcher laid: its ripple from this beat on)
    if (band === 'low' || st > 1.5) for (const u of UNITS) if (u.spec.sam && u.alive && !u.dead && T > (u.samT || 0)) this.sam(u);   // (air defence missiles on a kick or a strong beat)   // (a helicopter lined up on a target dead ahead: the salvo on this beat)
    for (let i = 0; i < UNITS.length && n < UNIT_BEAT_MAX; i++) {
      const u = UNITS[i]; if (!u.ready || !u.tgt || !u.tgt.alive) continue;
      const mine = u.spec.fire.band === band;
      if ((mine || T - u.ready > 1.2 || (all && this.inFrame(u.pos))) && this.unitShot(u) !== false) { this.stat.uBeat++; if (mine) this.stat.uBand++; n++; }   // (false: held, a helicopter turned off its target: no shot, no place in the volley)
    }
    if (all && n > 2) this.stat.volleys++;
  },
  pickTarget(u, F) {
    if (u.kind === 'heli') return this.heliTarget(u, F);
    if (u.at && T > (u.rpgT || 0)) { let a = null, ad = RPG.range; for (const o of UNITS) { if (o.side === u.side || !o.alive || !o.spec.rpg) continue; const d = Math.hypot(o.pos.x - u.pos.x, o.pos.z - u.pos.z); if (d > RPG.min && d < ad) { ad = d; a = o; } } if (a) return a; }   // (a rocket ready: at the nearest vehicle in reach first)
    const V = u.spec.vs, tr = u.turret, b = tr ? u.yaw - tr.rotation.y : 0;   // (b: where its gun points now)
    const score = (o, d) => tr ? d * (1 + TURRET_PICK.turn * Math.abs(angleWrap(Math.atan2(o.pos.z - u.pos.z, o.pos.x - u.pos.x) - b)) / Math.PI) : d;
    let best = null, bs = Infinity;
    for (const o of UNITS) { if (o.side === u.side || !V[o.kind]) continue; const d = Math.hypot(o.pos.x - u.pos.x, o.pos.z - u.pos.z); if (d >= F.range) continue; const s = score(o, d) / (o.kind === 'heli' && u.spec.air ? u.spec.air : 1); if (s < bs) { bs = s; best = o; } }   // (air: an air defence gun goes for a helicopter first)
    const c = u.tgt; if (tr && c && c !== best && c.alive && V[c.kind]) { const d = Math.hypot(c.pos.x - u.pos.x, c.pos.z - u.pos.z); if (d < F.range && score(c, d) / (c.kind === 'heli' && u.spec.air ? u.spec.air : 1) * TURRET_PICK.keep <= bs) return c; }   // (the one it has, unless another is much the better)
    return best;
  },
  /* a helicopter's gun: only within HELI_ATK.cone of its nose; the target it goes for first, else the nearest there */
  heliTarget(u, F) {
    const V = u.spec.vs, c = HELI_ATK.cone, a = u.atk && u.atk.tgt, ok = (o, d) => o.alive && o.side !== u.side && V[o.kind] && d < F.range && u.off(o) < c;
    if (a && ok(a, Math.hypot(a.pos.x - u.pos.x, a.pos.z - u.pos.z))) return a;
    let best = null, bd = F.range; for (const o of UNITS) { const d = Math.hypot(o.pos.x - u.pos.x, o.pos.z - u.pos.z); if (d < bd && ok(o, d)) { bd = d; best = o; } }   // (the distance first: the angle only for what is in range)
    return best;
  },
  unitFire(u, t, F, pace) {
    if (u.spec.aa && u.mg) u.mgMuzzle(_bm, this.stat.uShots); else _bm.set(u.pos.x, u.pos.y + F.mh, u.pos.z);   // (an air defence gun's: from its muzzles)
    const hit = Math.random() < F.acc * (t.screened ? SMOKE.acc : 1), off = hit ? 0.5 : rand(3, 7), a = rand(0, TAU), air = t.kind === 'heli', x = t.pos.x + Math.cos(a) * off, z = t.pos.z + Math.sin(a) * off, y = air ? t.pos.y + rand(-3, 3) : groundH(x, z) + (hit ? t.ah * 0.6 : 0);
    _bd.set(x - _bm.x, y - _bm.y, z - _bm.z); const d = _bd.length() || 1, fl = d / F.v, col = u.side === 'ally' ? 0xffb060 : 0xa8ff8a;
    _bd.multiplyScalar(F.v / d);
    for (let i = 0; i < F.n; i++) { _bt.copy(_bd); if (i) { _bt.x += rand(-6, 6); _bt.y += rand(-4, 4); _bt.z += rand(-6, 6); _bt.multiplyScalar(1 - i * 0.07); } const tr = FX.tracers.spawn(_bm, _bt, { life: fl, len: F.len, w: F.w, color: col, glow: TRACER_GLOW.unit }); if (!i) GLOW.trace(tr, F.w); }   // (the first of a burst carries a light: js/lights.js)
    if (F.flash) { FX.flash.spawn(_bm, { s0: F.flash * 2, s1: F.flash * 4, life: 0.12 }); GLOW.muzzle(_bm, F.flash); }
    const dmg = F.dmg * u.spec.vs[t.kind] * (u.side === 'ally' ? ALLY_DPS / u.spec.allyRate : ALLY_TOUGH_K(t)) / (pace || 1), side = u.side;
    this.after(fl, () => {
      if (F.blast) hitFx(x, y, z, F.blast, air);
      if (hit && side === 'ally' && t instanceof Vehicle && !this.inPlay(t.pos)) this.stat.spared++;   // (COL_ZONE: no harm out there)
      else if (hit) { hurt(t, dmg); this.stat.uDmg += dmg; }
      if (F.blast >= 1 && Math.random() < 1 / (pace || 1)) for (let i = UNITS.length - 1; i >= 0; i--) { const o = UNITS[i]; if (o.kind === 'inf' && o.side !== side && Math.hypot(o.pos.x - x, o.pos.z - z) < 5) hurt(o, ALLY_TOUGH_K(o)); }   // (at a faster pace, as deadly a second)
    });
  },

  /* ---- a knocked-out vehicle cooking off: its pops wait for strong beats ---- */
  cookOff(v) {
    const c = v.spec.cook, n = !c ? 0 : c.p != null ? (Math.random() < c.p ? c.n : 0) : c.n; if (!n || !AUD.fighting) return;
    this.cooks.push({ v, pos: v.pos, n, next: T + COOK.first, late: T + COOK.first + COOK.late });
  },
  cookBeat(band, st) { if (AUD.calm || !(st > 1.45 || band === 'low')) return; for (let i = this.cooks.length - 1; i >= 0; i--) if (T >= this.cooks[i].next) { this.stat.cookBeat = (this.stat.cookBeat || 0) + 1; this.pop(i); } },
  pop(i) {
    const c = this.cooks[i], k = c.v.kind === 'tank' ? 1 : c.v.kind === 'apc' ? 0.8 : 0.6, p = c.pos; c.n--; this.stat.cooks++;
    blast(p, rand(0.5, 1) * k);
    _bp.set(p.x, groundH(p.x, p.z) + 1.6, p.z);
    for (let j = 0, n = randi(6, 10); j < n; j++) FX.tracers.spawn(_bp, _bd.set(rand(-9, 9), rand(14, 32), rand(-9, 9)), { life: rand(0.5, 1), len: rand(1.5, 3), w: 0.14, color: 0xffd890, grav: 22 });   // (rounds and sparks thrown up)
    for (let j = 0; j < 3; j++) FX.smoke.spawn(_bp, { s0: 3 * k, s1: rand(9, 14) * k, life: rand(3, 5), a0: 0.55, color: 0x161412, rise: 0.8, v: _bd.set(rand(-1, 1) + WIND.x, rand(4, 8), rand(-1, 1) + WIND.z), drag: 0.6 });
    if (!c.n) { this.cooks.splice(i, 1); const t = c.v.turret; if (t && c.v.kind === 'tank' && Math.random() < COOK.toss) { this.stat.tosses++; this.tosses.push({ t, y0: t.position.y, x0: t.position.x, r0: t.rotation.clone(), a: 0, vy: rand(11, 13), sx: rand(-1.5, 1.5), spin: [rand(-4, 4), rand(-3, 3), rand(-4, 4)] }); } return; }
    c.next = T + COOK.gap; c.late = T + COOK.gap + COOK.late;
  },
  /* the pops past their deadline (no strong beat came); a tank's turret thrown up by the last one: up and down in about a second, it
     lands askew on the hull (in the wreck's own frame: it is scaled by ARMOR_SCALE) */
  cookUpdate(dt) {
    for (let i = this.cooks.length - 1; i >= 0; i--) if (T >= this.cooks[i].late) this.pop(i);
    for (let i = this.tosses.length - 1; i >= 0; i--) {
      const q = this.tosses[i]; q.a += dt; const h = q.vy * q.a - 10 * q.a * q.a, f = Math.min(1, q.a / (q.vy / 10));
      q.t.position.y = q.y0 + Math.max(0, h) / ARMOR_SCALE; q.t.position.x = q.x0 + q.sx * f / ARMOR_SCALE;
      q.t.rotation.set(q.r0.x + q.spin[0] * q.a * 0.25, q.r0.y + q.spin[1] * q.a, q.r0.z + q.spin[2] * q.a * 0.25);
      if (h < 0) { q.t.position.y = q.y0 + 0.02; this.tosses.splice(i, 1); }
    }
  },
  /* a blast at p of a unit's weapon (side: who fired): every unit of the other side on the ground within r */
  splashAt(p, r, dmg, side) {
    for (let i = UNITS.length - 1; i >= 0; i--) {
      const u = UNITS[i]; if (u.side === side || !u.alive || (u.kind === 'heli' && u.pos.y > groundH(u.pos.x, u.pos.z) + 8)) continue;
      const d = Math.max(0, Math.hypot(u.pos.x - p.x, u.pos.z - p.z) - (u.kind === 'struct' ? 3 : u.kind === 'inf' ? 0 : 1.5)); if (d >= (u.kind === 'struct' ? Math.min(r, 4) : r)) continue;
      if (u.col) u.col.alarm = T + 20; this.stat.splash++; hurt(u, dmg * (1 - d / r) * (u.kind === 'inf' ? 3 : 1) * ALLY_TOUGH_K(u));
    }
    this.scare(p, r, side === 'ally' ? 'enemy' : 'ally');
  },
  /* a helicopter's salvo at t (js/units.js, Heli.rockets): rockets from its pods, one side then the other, then `reload` s */
  salvo(h, t) {
    if (!h.arm) return false; h.arm = null;
    if (!h.lined(t)) return false;   // (killed, or turned off it, since it lined up: the pods keep their rockets)
    h.rkT = T + rand(...HELI_ATK.reload);
    if (!VIEW.near(h.pos, FIRE_NEAR) && !VIEW.near(t.pos, FIRE_NEAR)) { this.stat.quiet++; return false; }   // (FIRE_NEAR: out there nobody fires, as the units' guns)
    this.stat.salvos++; SCREEN.threat(t);
    const dmg = ROCKET.dmg * (h.side === 'ally' ? ROCKET.ally : 1), side = h.side, tx = t.pos.x, tz = t.pos.z;
    for (let i = 0; i < ROCKET.n; i++) this.after(i * ROCKET.step, () => {
      if (!h.alive) return;
      const c = Math.cos(h.yaw), s = Math.sin(h.yaw), sd = i % 2 ? 1.6 : -1.6, from = new V3(h.pos.x - s * sd, h.pos.y - 1, h.pos.z + c * sd);
      const a = rand(0, TAU), rr = Math.sqrt(Math.random()) * ROCKET.spread, along = rand(-5, 5), to = new V3(tx + Math.cos(a) * rr + c * along, 0, tz + Math.sin(a) * rr + s * along); to.y = groundH(to.x, to.z);
      const len = from.distanceTo(to), dur = len / ROCKET.v; this.rockets.push({ from, to, t: 0, dur, len, side, dmg, trail: 2 });
      FX.tracers.spawn(from, _bd.subVectors(to, from).multiplyScalar(1 / dur), { life: dur, len: 7, w: 0.32, color: 0xffe0a0 });   // (the motor's glare, flying itself)
      FX.flash.spawn(from, { s0: 2.2, s1: 4.5, life: 0.09 }); FX.smoke.spawn(from, { s0: 1.5, s1: 5, life: 1.2, a0: 0.35, color: 0xd8d8d8 });
    });
    return true;
  },
  /* ---- a rocket launcher (a spec's `mlrs`: the BM-21) ----
     In a fight, loaded, with the other side's units between range[0] and range[1] off: it halts, lays its pack on the thickest of them
     (lay s), and on the next kick or strong beat fires its ripple, a rocket a sixteenth; then the column goes on and it reloads. The
     rockets climb on an arc and come down round the aim point (spread), each blast hurting the other side round it (splashAt). Out where
     nobody fires (FIRE_NEAR, at it and at the aim point) it waits. The gunship's sensor goes for it first while it fires (AA.prio). */
  mlrsThink(u, fight) {
    const M = u.spec.mlrs, ml = u.ml;
    if (!fight || u.retreat || u.dead || !u.alive) { if (ml) { u.ml = null; u.aimP = null; u.holdT = 0; } return; }
    if (ml) { if (!ml.go && T > ml.lay + 4) this.ripple(u); return; }   // (no beat for long: it fires all the same)
    if (T < (u.mlrsT || 0) || AUD.calm || u.v > 6) return;
    let best = null, bs = 0;
    for (const o of UNITS) {
      if (o.side === u.side || !o.alive || o.kind === 'struct' || (o.kind === 'heli' && o.pos.y > groundH(o.pos.x, o.pos.z) + 8)) continue;
      const d = Math.hypot(o.pos.x - u.pos.x, o.pos.z - u.pos.z); if (d < M.range[0] || d > M.range[1]) continue;
      let n = 0; for (const q of UNITS) if (q.side === o.side && q.alive && Math.hypot(q.pos.x - o.pos.x, q.pos.z - o.pos.z) < 30) n += q.kind === 'inf' ? 0.5 : 1;   // (where they are thickest)
      if (n > bs) { bs = n; best = o; }
    }
    if (!best) { u.mlrsT = T + 2; return; }
    if (!VIEW.near(u.pos, FIRE_NEAR) && !VIEW.near(best.pos, FIRE_NEAR)) { u.mlrsT = T + 4; this.stat.quiet++; return; }
    const d = Math.hypot(best.pos.x - u.pos.x, best.pos.z - u.pos.z);
    u.ml = { p: best.pos.clone(), lay: T + M.lay, n: randi(M.n[0], M.n[1]), go: false }; u.aimP = u.ml.p; u.packUp = 0.25 + 0.5 * (d - M.range[0]) / (M.range[1] - M.range[0]); u.holdT = T + 99;
    this.stat.mlrsLaid = (this.stat.mlrsLaid || 0) + 1;
  },
  /* the ripple: a rocket a sixteenth of the beat (an eighth of a second with no tempo), out of its tubes in turn */
  ripple(u) {
    const M = u.spec.mlrs, ml = u.ml; ml.go = true; this.stat.ripples = (this.stat.ripples || 0) + 1;
    const step = AUD.beatP ? clamp(AUD.beatP / 4, 0.09, 0.2) : 0.125, Tb = u.pack.userData.tubes, side = u.side, dmg = M.dmg;
    for (let i = 0; i < ml.n; i++) this.after(i * step, () => {
      if (!u.alive || u.dead || u.ml !== ml) return;
      const tb = Tb[(i * 7) % Tb.length]; u.pack.updateWorldMatrix(true, false); const from = u.pack.localToWorld(new V3(tb[0], tb[1], tb[2]));
      const a = rand(0, TAU), rr = Math.sqrt(Math.random()) * M.spread, to = new V3(ml.p.x + Math.cos(a) * rr, 0, ml.p.z + Math.sin(a) * rr); to.y = groundH(to.x, to.z);
      const len = from.distanceTo(to), arc = len * rand(M.apex[0], M.apex[1]); this.rockets.push({ from, to, t: 0, dur: len * 1.25 / M.v, len, side, dmg, arc, r: M.r });
      FX.flash.spawn(from, { s0: 2.5, s1: 5, life: 0.1 }); u.aaShotT = T; this.stat.mlrsRockets = (this.stat.mlrsRockets || 0) + 1;
      if (i % 2 === 0) { u.pack.localToWorld(_bp.set(-0.5, tb[1], tb[2])); FX.smoke.spawn(_bp, { s0: 3, s1: 11, life: rand(2.5, 4), a0: 0.5, color: 0xd6d4cc, v: _bd.set(rand(-2, 2), rand(1, 3), rand(-2, 2)), drag: 0.8 }); }   // (the blast out of the back of the tubes)
      if (i === ml.n - 1) this.after(1.5, () => { if (u.ml !== ml) return; u.ml = null; u.aimP = null; u.holdT = T + 3; u.mlrsT = T + rand(...M.reload); });
    });
  },
  /* an air defence missile (a spec's `sam`: the M-SHORAD's Stingers) at the nearest of the other side's helicopters in the air in its
     reach: it homes on it, the helicopter throws out its flares (HELI_FLARES), a hit or a miss decided as it leaves */
  sam(u) {
    const S = u.spec.sam; let t = null, td = S.range;
    for (const o of UNITS) { if (o.kind !== 'heli' || o.side === u.side || !o.alive || o.pos.y < groundH(o.pos.x, o.pos.z) + 8) continue; const d = Math.hypot(o.pos.x - u.pos.x, o.pos.z - u.pos.z); if (d < td) { td = d; t = o; } }
    if (!t) return false;
    if (!VIEW.near(u.pos, FIRE_NEAR) && !VIEW.near(t.pos, FIRE_NEAR)) { u.samT = T + 4; return false; }   // (out of sight: later)
    u.samT = T + rand(...S.reload); this.stat.sams = (this.stat.sams || 0) + 1; HELI_FLARES.dump(t);
    const from = new V3(u.pos.x, u.pos.y + 2.6, u.pos.z); if (u.turret) { u.turret.updateWorldMatrix(true, false); u.turret.localToWorld(from.set(0.18, 0.2, -0.3)); }   // (out of the pod on its turret's left)
    const hit = Math.random() < S.acc, to = t.pos.clone(), len = from.distanceTo(to);
    this.rockets.push({ from, to, t: 0, dur: len / S.v, len, side: u.side, sam: true, tgt: t, hit, dmg: S.dmg * (u.side === 'ally' ? ALLY_DPS : 1), off: new V3(rand(-1, 1), rand(-0.3, 1), rand(-1, 1)).normalize().multiplyScalar(hit ? 0 : rand(12, 25)) });
    FX.flash.spawn(from, { s0: 1.5, s1: 3.5, life: 0.1 }); FX.smoke.spawn(from, { s0: 1.5, s1: 5, life: 1.6, a0: 0.4, color: 0xd8d8d0 });
    return true;
  },
  /* a soldier's rocket at a vehicle (RPG): led at where it will be, a hit or a miss decided as it leaves */
  rpg(u, t) {
    u.rpgT = T + rand(...RPG.reload); this.stat.rpg = (this.stat.rpg || 0) + 1; SCREEN.threat(t);
    const from = new V3(u.pos.x, u.pos.y + 1.5, u.pos.z), dur0 = Math.hypot(t.pos.x - from.x, t.pos.z - from.z) / RPG.v; this.velOf(t, _bd);
    const hit = Math.random() < RPG.acc, a = rand(0, TAU), off = hit ? 0 : rand(3, 7), to = new V3(t.pos.x + _bd.x * dur0 + Math.cos(a) * off, 0, t.pos.z + _bd.z * dur0 + Math.sin(a) * off);
    to.y = hit ? t.pos.y + t.ah * 0.5 : groundH(to.x, to.z); u.a = Math.atan2(to.z - from.z, to.x - from.x);   // (he turns to it)
    const len = from.distanceTo(to); this.rockets.push({ from, to, t: 0, dur: len / RPG.v, len, side: u.side, rpg: true, tgt: hit ? t : null, dmg: t.spec.rpg * (u.side === 'ally' ? 1 : ALLY_TOUGH_K(t)) });
    FX.flash.spawn(from, { s0: 1.2, s1: 2.6, life: 0.08 }); FX.smoke.spawn(from, { s0: 1, s1: 4, life: 1.4, a0: 0.4, color: 0xd8d8d0, v: _bp.set(-Math.cos(u.a) * 4, 0.5, -Math.sin(u.a) * 4) });   // (the backblast)
  },
  flyRockets(dt) {
    for (let i = this.rockets.length - 1; i >= 0; i--) {
      const m = this.rockets[i]; m.t += dt; const q = m.t / m.dur;
      if (m.sam) {   // (homing on its helicopter; a miss passes wide of it, drawn off by the flares, and bursts)
        if (m.tgt.alive) { m.to.copy(m.tgt.pos).add(m.off); m.len = m.from.distanceTo(m.to); }
        if (q >= 1) { this.rockets.splice(i, 1); hitFx(m.to.x, m.to.y, m.to.z, 1.2, true); if (m.hit && m.tgt.alive) { hurt(m.tgt, m.dmg); this.stat.samHits = (this.stat.samHits || 0) + 1; } continue; }
        const e = q * q * (3 - 2 * q) * 0.6 + q * 0.4; _bp.lerpVectors(m.from, m.to, e); _bp.y += Math.sin(q * Math.PI) * m.len * 0.08;   // (a loft, then down on it)
        missileFx(m, _bp, _bd.subVectors(m.to, _bp).normalize(), { s: 0.6 }); continue;
      }
      if (m.arc) {   // (a rocket on its arc, up and down onto the ground)
        if (q >= 1) { this.rockets.splice(i, 1); hitFx(m.to.x, m.to.y, m.to.z, 1.5); this.splashAt(m.to, m.r, m.dmg, m.side); continue; }
        _bp.lerpVectors(m.from, m.to, q); _bp.y += 4 * m.arc * q * (1 - q); _bd.subVectors(m.to, m.from); _bd.y += 4 * m.arc * (1 - 2 * q); _bd.normalize();
        missileFx(m, _bp, _bd, { s: 0.55 }); continue;
      }
      if (m.rpg) {
        if (m.tgt && m.tgt.alive) { m.to.set(m.tgt.pos.x, m.tgt.pos.y + m.tgt.ah * 0.5, m.tgt.pos.z); m.len = m.from.distanceTo(m.to); }   // (a hit: it lands on it, wherever it has got to)
        if (q >= 1) { this.rockets.splice(i, 1); hitFx(m.to.x, m.to.y, m.to.z, RPG.fx);
          if (m.tgt && m.tgt.alive) { const sp = m.side === 'ally' && !this.inPlay(m.tgt.pos); if (sp) this.stat.spared++; else { hurt(m.tgt, m.dmg); this.stat.rpgHits = (this.stat.rpgHits || 0) + 1; /* (no alarm: that is the gunship's fire, the column running and weaving) */ } }   // (COL_ZONE: no harm out there, as the allies' other fire)
          this.scare(m.to, 3, m.side === 'ally' ? 'enemy' : 'ally'); continue; }
        _bp.lerpVectors(m.from, m.to, q); missileFx(m, _bp, _bd.subVectors(m.to, m.from).normalize(), { s: RPG.s }); continue;
      }
      if (q >= 1) { this.rockets.splice(i, 1); hitFx(m.to.x, m.to.y, m.to.z, ROCKET.fx); if (m.side === 'ally' && !this.inPlay(m.to)) this.stat.spared++; else this.splashAt(m.to, ROCKET.r, m.dmg, m.side); continue; }   // (COL_ZONE: the allies' fire does no harm out there)
      for (; m.trail < m.len * q; m.trail += ROCKET.puff) { _bp.lerpVectors(m.from, m.to, m.trail / m.len); FX.smoke.spawn(_bp, { s0: 1.2, s1: 4, life: rand(1, 1.6), a0: 0.34, color: 0xd8d8d8 }); }   // (a trail of puffs every few metres, whatever the frame rate)
    }
  },
});
