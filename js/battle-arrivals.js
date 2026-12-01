'use strict';
/* ===== The fight (js/battle.js): arrivals — the feed round the sensor's point, waves, columns and their ways, off the road, squads, helicopters ===== */
/* a column's way to a place off the roads (BATTLE.toPlace): a tail across the field to `short` m short of it when the nearest road
   is over `road` m off (straight from the node, else turned by `turn`); with no way from there (BATTLE.farPlace), from the `nodes`
   nearest road nodes within `far` m (`apart` m apart at least) to `back` m short of it, the nearest spot any of them reaches;
   `calls`: field routes at most; cached `keep` s per `cell` m square */
const PLACE = { road: 70, short: 25, turn: [0, 0.4, -0.4], back: [25, 60, 110, 170, 240], nodes: 4, apart: 60, far: 1000, calls: 8, cell: 60, keep: 20 };
/* off the road (BATTLE.assault / deploy / scatterNear): an assault from within `near` m past the frame at allies `reach` m off, to
   `short` m of them, at most `assaults` at once, given up after `assaultT` s, looked for every `every` s; positions `deploy` m off
   the road; a scatter within `scatterR` m of the hit, `scatter` m off (SCAT_BREAK), holding `hold` s */
const OFFROAD = { near: 100, tgtNear: 40, reach: [60, 250], short: 40, assaults: 2, assaultT: 60, every: [6, 10], deploy: [15, 35], scatterR: 30, scatter: [25, 50], hold: [10, 20] };
/* a vehicle's scatter is an evasive break, not a flight: from where it can turn off at its speed (Vehicle.ahead; standing: where it
   is, as it faces), off forward and to one side `turn` rad off its way: [0] first; where none of those is clear (a town) [1] after
   `at[0]` tries (on ahead out of it, or across: a side street will do then), [2] after `at[1]` (a little back at most: never turning
   round). The hit ahead of it: `across` the road instead, and no nearer the hit than `clear` m (not up beside the blast); its way
   ahead `boxed` in (a wreck or a vehicle standing within `box` m ahead, or stuck): `boxed`, off to the side, at last back out of it.
   The column's vehicles break every other one to the other side (a herringbone), one with the hit `side` m or more to one side of
   it away from it; `scatter` m off (OFFROAD), `near` m once the first 8 tries have failed */
const SCAT_BREAK = { turn: [[0.6, 1.1], [0.5, 1.6], [0.15, 1.9]], across: [[1.1, 1.6], [0.6, 1.8], [0.2, 1.9]], boxed: [[1, 1.8], [0.8, 2.5], [0.5, 3.14]], at: [6, 12], side: 4, clear: 25, box: 12, boxV: 3, near: [20, 32] };
/* fewer enemies on the ground than this (× the enemies' share) within ZONE.r of the camera's point: the next arrivals are called at once */
const ZONE_FILL = 12;
/* the feed: the next group already coming in from just off the frame as the last one dies. Enemies on the ground within r of the
   sensor's point that an enabled weapon may hit are kept up to want (× the enemies' share), a group at most every `every` s, both
   from the music's pace (slow → fast); music slower than `slow` bpm has a break of brk s once the ground round the point is clear.
   cap: no feeding past that many enemies on the ground */
const FEED = { r: 220, want: [5, 14], every: [6, 2], slow: 92, brk: [8, 14], cap: 90, max: 130, sq: 0.6, past: 40, gone: 120 };
/* the enemy's squads that count against the arrivals' cap are the ones by the fight (within `r` m of the sensor's zone), the rest
   (drifted off, at the base, at a fight elsewhere) only against a total of `squads`: 10 minutes in, the cap was full of what
   nobody could see and no squad came in any more. `FEED.cap` counts only those within `r` too (and `max` all of them on the map: what nobody sees must not stop the feed, nor grow without end); `past`: how far past the frame the enemy counts as "here" for the feed (the
   frame shows 40-70 m of ground; 220 m of fighting out of it counted as a full frame); `gone`: how far past `r` a squad sent in to
   the fight is taken away, out of sight */
const WAVE = { r: 450, squads: 18 };
/* the allies in the sensor's frame: when fewer than `min` of theirs have been in it for ALLY_FEED.gap s, a fireteam of theirs runs in from its
   edge (every `every` s at most, while fewer than near + k × the enemies are round the point, FEED.r);
   their fireteams with nobody to shoot get a new loop round the point when it has moved on `move` m, and one far out of the fight
   and out of sight is taken away; at most `inf` × the allies' share of their infantry (an APC of theirs lets nobody out past it);
   with no vehicle of theirs round the
   point, a column of theirs drives in from just out of sight (every `col` s at most) */
/* the allies' loops round the sensor's point: inside the frame */
const ALLY_LOOP = [8, 28];
const ALLY_FEED = { gap: 3, every: 4, col: 25, near: 6, k: 0.8, inf: 45, move: 40, min: 3 };

Object.assign(BATTLE, {
  /* ---- arrivals: always out of sight ---- */
  hidden(x, z, m) { return !VIEW.onScreen(_bp.set(x, groundH(x, z), z), m) && Math.hypot(x - CAM_TGT.x, z - CAM_TGT.z) > 300; },
  /* out of sight, but close: well off the frame and 1.6 × its half diagonal on the ground away, 150 m at least (arrivals in the zone) */
  hiddenNear(x, z) {
    const vh = camera.position.distanceTo(CAM_TGT) * Math.tan(camera.fov * DEG / 2), hd = Math.hypot(vh * camera.aspect, vh * 1.42);
    return !VIEW.onScreen(_bp.set(x, groundH(x, z), z), 0.5) && Math.hypot(x - CAM_TGT.x, z - CAM_TGT.z) > Math.max(150, 1.6 * hd);
  },
  /* nothing left round the camera's zone that an enabled weapon may hit */
  dry() { const en = ARMS.enabled(); return !UNITS.some(u => u.alive && u.side === 'enemy' && en.some(w => w.hitSet.has(u.kind)) && Math.hypot(u.pos.x - GUNSHIP.look.x, u.pos.z - GUNSHIP.look.z) < ZONE.r && this.reach(u)); },   // (what the sensor cannot reach by the map's edge is the allies': it keeps nobody here)
  /* the music's pace for the feed, 0..1: the tempo (95–150 bpm), how hard it drives, half in a quiet part */
  /* (shadowed: BATTLE.pace is the units' one in js/battle-units.js, loaded after this, as it was when both sat in one object literal; feed() calls that one) */
  pace() { return clamp(0.15 + 0.75 * AUD.tempo + 0.25 * AUD.drive, 0, 1) * (AUD.calm ? 0.5 : 1); },
  /* very slow music (its kicks under FEED.slow bpm) */
  slow() { return AUD.bpm > 0 && AUD.bpm < FEED.slow && AUD.tempo < 0.05 && T - this.armT > 8; },
  /* keeps the next group coming in round the sensor's point (FEED); true while slow music has its break */
  feed(k) {
    if (T < this.feedT) return T < this.breakUntil; this.feedT = T + 0.5;
    const F = FEED, C = CAM_TGT, en = ARMS.enabled(); let n = 0, nf = 0, all = 0, allG = 0, ev = false;
    let an = 0, av = false, ain = 0;
    for (const u of UNITS) {
      if (u.side === 'ally') { if (u.kind === 'heli' || !u.alive) continue; const d = Math.hypot(u.pos.x - C.x, u.pos.z - C.z); if (d < F.r) { an++; if (u.kind !== 'inf') av = true; } if (this.inFrame(u.pos)) ain++; continue; }
      if (u.side !== 'enemy' || !u.alive || u.kind === 'struct' || u.kind === 'heli') continue; allG++; const d = Math.hypot(u.pos.x - C.x, u.pos.z - C.z); if (d < WAVE.r) all++; if (d < F.r && u.kind !== 'inf') ev = true; if (en.some(w => w.hitSet.has(u.kind)) && d < F.r) { n++; if (VIEW.near(u.pos, F.past)) nf++; }
    }
    this.roamStep(C);
    if (ain >= ALLY_FEED.min) this.allyFrameT = T;
    if (CFG.allies > 0 && n > 0) {   // the allies come where the camera looks: a fireteam in from the frame's edge, a column from just out of sight
      if (T - this.allyFrameT > ALLY_FEED.gap && T > this.nextAllyFeed && an < ALLY_FEED.near + ALLY_FEED.k * n && this.edgeSquad('ally')) { this.nextAllyFeed = T + ALLY_FEED.every; this.stat.allyFeed++; }
      for (let i = this.squads.length - 1; i >= 0; i--) {   // a fireteam of theirs (fighting or not), its loop round where the point was: a new loop round where it is now, running there
        const q = this.squads[i], L0 = q.m[0]; if (q.side !== 'ally' || q.flee || !L0 || T < (q.feed ? q.reT || 0 : q.go) || L0.scatter || q.moved) continue;   // (a fireteam fed in, running in too: they ran on to where the sensor had been, 100–150 m off by the time they got there; any other, an APC's still coming out of its door, only once it is off)
        const dl = Math.hypot(L0.position.x - C.x, L0.position.z - C.z);
        if (dl > F.r + 120) { if (q.m.every(s => this.hidden(s.position.x, s.position.z, 0.3))) { for (const s of q.m.slice()) { this.seen('out', s.position); s.remove(); } this.squads.splice(i, 1); } continue; }   // (far out of the fight, out of sight: gone)
        const c = q.loopC || q.wps[0]; if (Math.hypot(c[0] - C.x, c[1] - C.z) < ALLY_FEED.move || dl > F.r) continue;
        const loop = patrolLoop(C.x, C.z, ...ALLY_LOOP, [L0.position.x, L0.position.z]); if (loop.length < 3) continue;
        const on = loopOn(loop); if (on) { q.wps = on; q.wi = 0; } else { q.wps = loop; q.wi = 1; } q.wait = 0; q.go = T + 10; q.reT = T + 4; q.feed = true; q.loopC = [C.x, C.z]; this.stat.regroup = (this.stat.regroup || 0) + 1;   // (round the point only, not back out to where they were)
      }
      if (!av && T > this.nextAllyCol) { this.nextAllyCol = T + ALLY_FEED.col; if (this.columnTo('ally', this.toPlace(C.x, C.z, 200), pick(UNIT_MIX.qrf), true)) this.stat.allyFeed++; }
    }
    if (this.slow()) {   // group by group: the ground round the point cleared, a break, then the next group
      const clear = n <= 2 && !UNITS.some(u => u.side === 'enemy' && u.alive && u.kind !== 'struct' && this.inFrame(u.pos));   // (the group gone: a straggler or two out of the frame do not count)
      if (!clear && T > this.breakUntil) this.breakUntil = 0;
      if (clear && !this.breakUntil) { this.breakUntil = T + rand(...F.brk); this.stat.breaks++; }
      if (T < this.breakUntil) return true;
      if (!clear) return false;
    } else this.breakUntil = 0;
    const p = this.pace(); if (nf >= Math.round(lerp(F.want[0], F.want[1], p) * k * INT().feed) || T < this.nextFeed || all >= F.cap * k || allG >= F.max * k) return false;   // (nf: by the frame, not the 220 m round it)
    if (ev && Math.random() < F.sq ? this.edgeSquad() :   /* (no armour of theirs round the point: a column) */ this.columnTo('enemy', this.toPlace(C.x, C.z, 200), pick(UNIT_MIX.wave), true) || this.edgeSquad()) { this.nextFeed = T + lerp(F.every[0], F.every[1], p); this.stat.feed++; }
    return false;
  },
  /* the enemy's squads sent in to the fight (`roam`: edgeSquad, squadAt near the zone) as the allies' fireteams: the sensor's point
     moves on, they go on round it (a new loop where it is, one squad every 0.5 s, running: `reT` 4 s apart); one far out of the fight
     and out of sight is taken away */
  roamStep(C) {
    let re = false;   // (one new loop a tick; the far ones are taken away all the same, from 10 m short of the limit: the sensor's point drifts between two feeds)
    for (let i = this.squads.length - 1; i >= 0; i--) {
      const q = this.squads[i], L0 = q.m[0]; if (!q.roam || q.flee || !L0 || L0.scatter) continue;
      const dl = Math.hypot(L0.position.x - C.x, L0.position.z - C.z);
      if (dl > FEED.r + FEED.gone - 10) { if (q.m.every(s => this.hidden(s.position.x, s.position.z, 0.3))) { for (const s of q.m.slice()) { this.seen('out', s.position); s.remove(); } this.squads.splice(i, 1); this.stat.roamGone = (this.stat.roamGone || 0) + 1; } continue; }
      if (re || T < (q.reT || 0) || q.moved) continue;
      const c = q.loopC || q.wps[0]; if (Math.hypot(c[0] - C.x, c[1] - C.z) < ALLY_FEED.move || dl < 40) continue;
      const loop = patrolLoop(C.x, C.z, 15, 45, [L0.position.x, L0.position.z]); if (loop.length < 3) continue;
      q.wps = loop; q.wi = 1; q.wait = 0; q.go = T + 10; q.reT = T + 4; q.loopC = [C.x, C.z]; this.stat.roamBack = (this.stat.roamBack || 0) + 1; re = true;
    }
  },
  /* a squad of a side (the enemy's by default) just off the frame (10–30 m past its edge), running in to a loop round the sensor's point */
  edgeSquad(side = 'enemy') {
    const C = CAM_TGT;
    for (let t = 0; t < 16; t++) {
      const a = rand(0, TAU), dx = Math.cos(a), dz = Math.sin(a); let d = 30;
      while (d < 400 && VIEW.onScreen(_bp.set(C.x + dx * d, groundH(C.x + dx * d, C.z + dz * d), C.z + dz * d), 0.15)) d += 8;
      d += rand(10, 30); const x = C.x + dx * d, z = C.z + dz * d;
      if (Math.abs(x) > MAP_HALF - 40 || Math.abs(z) > MAP_HALF - 40 || VIEW.onScreen(_bp.set(x, groundH(x, z), z), 0.1) || !walkable(x, z, x, z) || UNITS.some(u => u.side !== side && Math.hypot(u.pos.x - x, u.pos.z - z) < 50)) continue;
      const loop = patrolLoop(C.x, C.z, ...(side === 'ally' ? ALLY_LOOP : [15, 45]), [x, z]); if (loop.length < 3) continue;
      const own = side === 'ally' && loopOn(loop), s = new Squad(side, randi(4, 6), x, z, own || loop); if (!s.m.length) return null;   // (the allies' loop without the spot they start from out of the frame: they came back out to it every lap)
      s.wait = 0; s.wi = own ? 0 : 1; s.go = T + (side === 'ally' ? rand(14, 18) : rand(6, 10)); s.feed = side === 'ally'; if (side === 'enemy') { s.roam = true; s.loopC = [C.x, C.z]; }   // (wi 1: straight on, no halt at the spot it starts from; loopC: its loop's centre, not wps[0], the spot it starts from)
      this.squads.push(s); for (const m of s.m) this.seen('in', m.position); return s;   // (the allies run in further: into the frame)
    }
    return null;
  },
  /* the next arrivals now (at most every 12 s; the caps still hold) */
  rush() { if (T <= this.rushT) return; this.rushT = T + 12; this.stat.rush++; this.nextWave = this.nextSquad = this.nextField = 0; this.nextBase = Math.min(this.nextBase, T + 2); },
  waves() {
    const I = INT(), k = CFG.enemies / 100 * I.foes; if (k <= 0 || GUNSHIP.state === 'transit') return;   // (the intensity preset: INTENSITY)
    // nothing of the enemy's in the frame for 6 s: the next arrivals (and a new base, if there is none) are called now (at most every 12 s; the caps still hold)
    let seen = false; for (const u of UNITS) if (u.side === 'enemy' && u.kind !== 'struct' && this.inFrame(u.pos)) { seen = true; break; }
    if (this.feed(k)) return;   // (a break between the groups in slow music: no arrivals at all)
    if (seen || !this.fedT || this.slow()) this.fedT = T; else if (T - this.fedT > 6) this.rush();   // (slow music waits for its groups)
    // few of them left round the camera's zone (outside a quiet part): the next arrivals now too
    const L = GUNSHIP.look; let zn = 0; for (const u of UNITS) if (u.side === 'enemy' && u.kind !== 'struct' && u.kind !== 'heli' && Math.hypot(u.pos.x - L.x, u.pos.z - L.z) < ZONE.r) zn++;
    if (zn < Math.round(ZONE_FILL * k) && !AUD.calm && !this.slow()) this.rush();
    if (T > this.nextWave) { this.nextWave = T + rand(6, 12) / k; let n = 0; for (const E of this.cols) if (!E.retreat && !E.ally) n += E.col.u.length; if (n < Math.round(14 * k)) this.spawnColumn(); }   // (all of them: more columns by the fight, more of them in each other's way; the feed sends one in when no armour of theirs is by the point)
    if (T > this.nextSquad) {   // squads: running into the camera's zone from just out of sight, else round the base
      this.nextSquad = T + rand(8, 16) / k; const sq = this.squads.filter(s => !s.flee && s.side === 'enemy'), inZ = sq.filter(s => s.m[0] && Math.hypot(s.m[0].position.x - L.x, s.m[0].position.z - L.z) < ZONE.r).length;
      const sqN = sq.filter(s => s.m[0] && Math.hypot(s.m[0].position.x - L.x, s.m[0].position.z - L.z) < WAVE.r).length;
      if (sqN < Math.round(9 * k) && sq.length < Math.round(WAVE.squads * k) && !(inZ < Math.round(4 * k) && this.squadAt('enemy', L.x, L.z, 150, 240, 25, 70, true)) && this.base) this.squadAt('enemy', this.base.x, this.base.z, 95, 170, 60, 150);
    }
    if (T > this.nextField) { this.nextField = T + rand(25, 45) / k; this.spots = this.spots.filter(s => this.hot(s, 200)); if (this.spots.length < 3) this.spawnField(); }
    if (T > this.nextHeli) { this.nextHeli = T + rand(40, 70) / (k * I.heli); if (this.helis.filter(h => h.alive && !h.retreat).length < Math.round(2 * k * I.heli)) this.spawnHeli(); }   // (with a base or without, whatever the allies' share)
    // the allies' quick reaction force: a column and fireteams into the camera's zone (where the fight is), so there are always some of them in it
    const ka = CFG.allies / 100; if (ka <= 0) return;   // (the allies' share: how many and how often)
    if (T > this.nextQrf) { this.nextQrf = T + rand(20, 35) / ka; let n = 0; for (const u of UNITS) if (u.side === 'ally' && u.col && Math.hypot(u.pos.x - L.x, u.pos.z - L.z) < ZONE.r) n++; if (n < Math.round(4 * ka)) this.columnTo('ally', this.toPlace(L.x, L.z), pick(UNIT_MIX.qrf), true); }
    if (T > this.nextAsq) { this.nextAsq = T + rand(15, 30) / ka; if (this.squads.filter(s => !s.flee && s.side === 'ally').length < Math.max(1, Math.round(2 * ka))) this.squadAt('ally', L.x, L.z, 150, 240, 25, 70, true); }
  },
  spawnColumn() {
    const N = ROADNET, h = this.toPlace(GUNSHIP.look.x, GUNSHIP.look.z); let k = -1;
    if (h.node >= 0 && Math.random() < 0.6 && this.columnTo('enemy', h, pick(UNIT_MIX.wave))) { this.columnTo('ally', h, pick(UNIT_MIX.qrf)); return; }   // (mostly from 180–420 m down a road into the camera's zone, the allies meeting it there)
    for (let t = 0; t < 40 && k < 0; t++) { const c = randi(0, N.n - 1), x = N.X[c], z = N.Z[c]; if (!N.BR[c] && this.hidden(x, z, 0.8) && !UNITS.some(u => u.side === 'ally' && Math.hypot(u.pos.x - x, u.pos.z - z) < 160)) k = c; }
    if (k < 0) return;
    const opts = this.dests(); if (!opts.length) return;
    const dest = pick(opts), nodes = N.route(k, dest.node); if (!nodes || nodes.length < 30) return;
    const path = Path.fromNodes(nodes, null, dest.tail); if (!this.hidden(path.p[Math.min(path.p.length - 1, 14)].x, path.p[Math.min(path.p.length - 1, 14)].z, 0.8) || !this.roadFree(path, 3)) return;
    const col = new Column(pick(UNIT_MIX.wave).map(t => new Vehicle(t, 'enemy'))); col.place(path);
    for (const v of col.u) this.seen('in', v.pos);
    this.cols.push({ col, hold: false, retreat: false });
    // the allies meet it: a column of theirs some 350 m down its road, driving towards it (the fight starts within seconds, wherever that is)
    if (!(nodes.length > 110 && this.allyRoom() && this.columnOn('ally', nodes.slice(50, 90).reverse(), pick(UNIT_MIX.qrf)))) this.columnTo('ally', dest, pick(UNIT_MIX.qrf));
  },
  /* a column of a side driving to a road node from 180–420 m away (out of sight, not next to the other side) */
  columnTo(side, dest, types, near) {
    const N = ROADNET, D = typeof dest === 'number' ? { node: dest, tail: null } : dest, node = D.node; if (node < 0) return false;   // (dest: a node, or a place: toPlace)
    if (side === 'ally' && !this.allyRoom()) return false;
    if (D.tail && D.tail.length > 1 && this.columnOnTail(side, D.tail, types, near)) return true;   // (a place far off the road: in along the way across the field, not from the road 500 m off)
    for (let t = 0; t < 80; t++) {
      const c = randi(0, N.n - 1), x = N.X[c], z = N.Z[c], d = Math.hypot(x - N.X[node], z - N.Z[node]);
      if (d < (near ? 150 : 180) || d > (near ? 250 : 420) || N.BR[c] || !(near ? this.hiddenNear(x, z) : this.hidden(x, z, 0.8)) || UNITS.some(u => u.side !== side && Math.hypot(u.pos.x - x, u.pos.z - z) < 110)) continue;
      const nodes = N.route(c, node); if (!nodes || nodes.length < (near ? 20 : 30) || nodes.length > 220) continue;
      if (this.columnOn(side, nodes, types, near, D.tail)) return true;
    }
    return false;
  },
  /* a column of a side placed on a place's way across the field (toPlace's tail), 150–250 m (near) or 180–420 m before its end and
     out of sight there, when the way is that long: a column sent from the road node had the whole of it to drive (up to 1 km) */
  columnOnTail(side, tail, types, near) {
    const lo = near ? 150 : 180, hi = near ? 250 : 420, c = []; let s = 0;
    for (let i = tail.length - 1; i > 0; i--) { s += Math.hypot(tail[i].x - tail[i - 1].x, tail[i].z - tail[i - 1].z); if (s > hi) break; if (s >= lo) c.push(i - 1); }
    for (let t = 0; t < 6 && c.length; t++) {
      const i = c.splice(randi(0, c.length - 1), 1)[0], q = tail[i];
      if (UNITS.some(u => u.side !== side && Math.hypot(u.pos.x - q.x, u.pos.z - q.z) < 110)) continue;
      if (this.columnPath(side, new Path(tail.slice(i)), types, near)) return true;
    }
    return false;
  },
  /* is the start of a path clear for a column of n (no vehicle or wreck on it: a new one would stand inside it) */
  roadFree(path, n) {
    for (let s = 0; s <= (n - 1) * GAP + 8; s += 4) { path.at(s, 1, _bp); for (const u of UNITS) if (u instanceof Vehicle && Math.hypot(u.pos.x - _bp.x, u.pos.z - _bp.z) < 9) return false; for (const w of WRECKS.list) if (w.veh && w.obj.parent === scene && Math.hypot(w.obj.position.x - _bp.x, w.obj.position.z - _bp.z) < 9) return false; }
    return true;
  },
  /* a column of a side placed at the start of a run of road nodes, if that is out of sight */
  columnOn(side, nodes, types, near, tail) { return this.columnPath(side, Path.fromNodes(nodes, null, tail), types, near); },
  columnPath(side, path, types, near) {
    const q = path.p[Math.min(path.p.length - 1, 14)], H = near ? (x, z) => this.hiddenNear(x, z) : (x, z) => this.hidden(x, z, 0.8); if (!H(path.p[0].x, path.p[0].z) || !H(q.x, q.z) || !this.roadFree(path, types.length)) return false;
    const col = new Column(types.map(k => new Vehicle(k, side))); col.place(path);
    for (const v of col.u) this.seen('in', v.pos);
    this.cols.push({ col, hold: false, retreat: false, ally: side === 'ally' }); return true;
  },
  /* room for another of the allies' columns? At most seven: one standing idle out of sight is taken away to make room */
  allyRoom() {
    if (CFG.allies <= 0) return false;   // (no allied reinforcements at all)
    const mine = this.cols.filter(E => E.ally && !E.retreat && E.col.u.length); if (mine.length < 7) return true;   // (a column emptied this step is gone, not idle)
    const E = mine.find(E => E.col.done && !E.col.engaged && E.col.u.every(v => this.hidden(v.pos.x, v.pos.z, 0.5))); if (!E) return false;
    for (const v of E.col.u.slice()) { this.seen('out', v.pos); v.remove(); } return true;
  },
  /* a vehicle stuck nose to nose (or before a wreck with no way round it) in sight for TRAFFIC.ghost s: its column turns off to a
     road 150–400 m away on the side away from what blocks it (the one that gives way first; the other then has the road) */
  unjam(v, o) {
    const E = this.cols.find(e => e.col === v.col); if (!E || E.hold || E.move || E.scatHold) return false;   // (not one on its own way across a field: it waits, or gives up looking at that one)
    const N = ROADNET, p = v.pos, ox = o.pos ? o.pos.x : o.obj.position.x, oz = o.pos ? o.pos.z : o.obj.position.z;
    for (let t = 0; t < 16; t++) { const k = randi(0, N.n - 1), dx = N.X[k] - p.x, dz = N.Z[k] - p.z, d = Math.hypot(dx, dz); if (d < 150 || d > 400 || dx * (ox - p.x) + dz * (oz - p.z) > 0) continue; if (E.col.reroute(k)) { this.stat.unjam++; E.idle = 0; return true; } }
    return false;
  },
  /* off the road (OFFROAD): an enemy column near the frame goes across the field at the allies' infantry or vehicles there
     (`assault`: to 40 m short of the nearest one off the road, 60–250 m away); a column halted for a fight on the road in the frame
     takes positions off it (`deploy`: each vehicle 15–35 m out towards the enemy, 15 m apart); a column the gunship hits in the frame
     scatters (`scatterNear`: each vehicle breaks off forward and to one side, SCAT_BREAK, and holds there 10–20 s, then goes on alone) */
  assault(E) {
    const c = E.col, v = c.u[0]; if (!v || !VIEW.near(v.pos, OFFROAD.near) || this.cols.filter(e => e.assault).length >= OFFROAD.assaults) return false;
    let best = null, bd = OFFROAD.reach[1];
    for (const u of UNITS) { if (u.side !== 'ally' || !u.alive || u.kind === 'heli' || u.kind === 'struct' || !VIEW.near(u.pos, OFFROAD.tgtNear)) continue; const d = Math.hypot(u.pos.x - v.pos.x, u.pos.z - v.pos.z);   // (at allies in the picture: an assault to be seen)
      if (d < OFFROAD.reach[0] || d > bd || ROADNET.nearest(u.pos.x, u.pos.z, 25) >= 0) continue; bd = d; best = u; }
    if (!best) return false;
    const dx = (v.pos.x - best.pos.x) / bd, dz = (v.pos.z - best.pos.z) / bd;
    for (const a of [0, 0.44, -0.44]) {
      const ca = Math.cos(a), sa = Math.sin(a), qx = best.pos.x + (dx * ca - dz * sa) * OFFROAD.short, qz = best.pos.z + (dx * sa + dz * ca) * OFFROAD.short;
      if (fieldBlocked(qx, qz)) continue; const A = v.ahead(), r = fieldRoute(A.x, A.z, qx, qz, 320); if (!r || 4 * r.length > 1.8 * Math.hypot(qx - A.x, qz - A.z) + 60) continue;   // (no long way round a forest or a river: straight at them or not at all)
      c.goField(r, A.via); E.assault = { tgt: best, t: T }; E.move = true; E.idle = 0; this.stat.assaults++; return true;
    }
    return false;
  },
  /* each of the column's vehicles a column of its own, on its own way (spot(v, placed) → { x, z } or null; route length max;
     opt.clear: the way kept off other vehicles and wrecks for the first tries, wayClear; a spot's `from`: where its way starts, else
     where it can turn off at its speed) */
  spread(E, spot, max, after, opt) {
    const gone = new Set(), parts = [E.col].concat(E.col.split()), placed = this.cols.filter(o => o.spotQ && o.col !== E.col && (o.move || T < (o.scat || 0))).map(o => o.spotQ); let n = 0;   // (placed: other columns' spots still being driven to or held, kept clear too; gone: the column's ones already off on their own way, out of the next one's: one left on the road is not)
    for (const col of parts) {
      const F = col === E.col ? E : { col, hold: false, retreat: false, ally: E.ally }; if (F !== E) this.cols.push(F);
      const v = col.u[0]; if (!v) continue;
      for (let t = 0; t < 20; t++) { const q = spot(v, placed, t); if (!q || fieldBlocked(q.x, q.z) || placed.some(p => Math.hypot(p.x - q.x, p.z - q.z) < q.gap)) continue; const A = q.from || v.ahead(),   /* (q.from: where the spot was laid off from, the way's start) */ r = fieldRoute(A.x, A.z, q.x, q.z, max); if (!r || 4 * r.length > 1.5 * Math.hypot(q.x - A.x, q.z - A.z) + 20) continue; if (opt && opt.clear && t < 14 && !this.wayClear(v, A.via.concat(r), gone)) continue; col.goField(r, A.via); /* (no long way round) */ placed.push(q); F.spotQ = q; gone.add(v); F.move = true; after(F, v); n++; break; }
    }
    return n;
  },
  deploy(E) {
    const t = (E.col.u.find(v => v.tgt) || {}).tgt; E.dep = T; if (!t) return;
    const n = this.spread(E, (v, placed, k) => {
      const hd = v.dirAt(v.s), nx = -Math.sin(hd), nz = Math.cos(hd), sd = Math.sign(nx * (t.pos.x - v.pos.x) + nz * (t.pos.z - v.pos.z)) || 1, off = rand(...OFFROAD.deploy) * (k > 5 ? -1 : 1), al = rand(-10, 10);
      return { x: v.pos.x + nx * sd * off + Math.cos(hd) * al, z: v.pos.z + nz * sd * off + Math.sin(hd) * al, gap: 15 };
    }, 90, F => { F.dep = T; });
    if (n) this.stat.deploys++;
  },
  /* is a way (its points) for v clear of the other vehicles and the wrecks: none of its points within 9 m of one (what traffic() would go round), unless further off
     it than v is now (out of the way of one it stands by)? A scattering column's wreck lay on the road ahead, the way's start */
  wayClear(v, pts, mates) {
    const C = 9, obs = _wobs; obs.length = 0;
    for (const u of UNITS) if (u !== v && u.alive && u instanceof Vehicle && !(mates && mates.has(u))) obs.push(u.pos);
    for (const w of WRECKS.list) if (w.veh && w.veh !== v && w.obj.parent === scene && w.obj.position.y > w.y0 - 2) obs.push(w.obj.position);
    for (const o of obs) { const d0 = Math.hypot(o.x - v.pos.x, o.z - v.pos.z); for (const q of pts) { const d = Math.hypot(q.x - o.x, q.z - o.z); if (d < C && d < d0 + (d0 < C ? 1 : -0.5) && Math.hypot(q.x - v.pos.x, q.z - v.pos.z) > 3) return false; } }   // (one it stands by: every point near it further off than it is now, not along it)
    return true;
  },
  scatterNear(p) {
    for (const E of this.cols.slice()) {
      if (E.retreat || E.hold || E.scatHold || T < (E.scT || 0)) continue; const c = E.col;   // (on its dash: not again; holding where it got to, hit again 15 s on: off again)
      if (!c.u.some(v => Math.hypot(v.pos.x - p.x, v.pos.z - p.z) < OFFROAD.scatterR && VIEW.near(v.pos, 0))) continue;
      E.scT = T + 15; const idx = new Map(c.u.map((v, i) => [v, i]));   // (its place in the column: the herringbone)
      const n = this.spread(E, this.scatSpot(p, idx), 140, (F, v) => { F.rescat = 0; this.scatGo(F, v, p); }, { clear: true });
      if (n) this.stat.scatterV += n;
    }
  },
  /* a scattering vehicle on its way: until its hold, then on alone (retask); it dashes there */
  scatGo(F, v, p) { F.scatHold = rand(...OFFROAD.hold); F.scat = T + 40; F.wasScat = true; F.scT = T + 15; F.dep = T; F.assault = null; F.scatP = p; F.slowT = 0; v.dashUntil = T + 30; },
  /* where one scatters to from a hit at p (SCAT_BREAK; idx: each vehicle's place in the column hit, for the herringbone: one already
     broken off is a column of its own, place 0; here: from where it stands, stuck on its dash) */
  scatSpot(p, idx, here) {
    const s0 = Math.random() < 0.5 ? 1 : -1, B = SCAT_BREAK;   // (s0: the way the column's first breaks)
    let cv = null, boxed, A, along, lat;   // (the same for each of a vehicle's tries: once)
    return (v, placed, k) => {   // (the first tries only off the road)
        if (v !== cv) {
          cv = v; boxed = here || (v.blk && v.blk.still && v.blk.al < B.box && v.v < B.boxV) || (v.v < 0.5 && T - (v.bumpT || 0) < 2);   // (boxV: at speed it breaks off from where it can turn, not from where it is: a sharp turn at 9 m/s; still boxed in once it has braked, it breaks off again: rescat)
          A = boxed || v.v < 1 ? { x: v.pos.x, z: v.pos.z, via: [], hd: v.yaw } : v.ahead(); const fx = Math.cos(A.hd), fz = Math.sin(A.hd);
          along = (p.x - v.pos.x) * fx + (p.z - v.pos.z) * fz; lat = (p.z - v.pos.z) * fx - (p.x - v.pos.x) * fz;   // (the hit from where it is, not its turn-off: one between them is ahead of it; lat to the right, as po)
        }
        const hd = A.hd, i = idx?.get(v) ?? 0;
        let sd = Math.abs(lat) > B.side && Math.abs(along) < B.clear ? -Math.sign(lat) : i % 2 ? -s0 : s0; if (k % 4 >= 2) sd = -sd;   // (away from a hit beside it, else every other one the other way; that side not clear: the other)
        const st = k < B.at[0] ? 0 : k < B.at[1] ? 1 : 2, tab = boxed ? B.boxed : along > B.side && Math.abs(lat) < B.clear ? B.across : B.turn;
        const a = hd + sd * rand(...tab[st]), r = k < 8 ? rand(...OFFROAD.scatter) : rand(...B.near);
        const q = { x: A.x + Math.cos(a) * r, z: A.z + Math.sin(a) * r, gap: 20, from: A };
        if (st < 2 && Math.hypot(q.x - p.x, q.z - p.z) < B.clear) return null;   // (not up beside the blast)
        if (k < 9 && !this.inFrame(_bp.set(q.x, groundH(q.x, q.z), q.z))) return null;   // (it stays in the picture if it can)
        return k < 5 && ROADNET.nearest(q.x, q.z, 12) >= 0 ? null : q;   // (later, a road will do: in a town, down a side street)
    };
  },
  /* an idle column's next errand: the allies' to the enemies nearest to where the camera looks, the enemies' to the base, an outpost or the camera's district */
  retask(E) {
    const N = ROADNET, c = E.col; E.dep = 0; E.assault = null;
    if (E.ally) { let best = null, bd = 1e9; for (const u of UNITS) { if (u.side !== 'enemy' || u.kind === 'heli') continue; const d = Math.hypot(u.pos.x - GUNSHIP.look.x, u.pos.z - GUNSHIP.look.z); if (d < bd) { bd = d; best = u; } } if (best) { const P = this.toPlace(best.pos.x, best.pos.z); if (P.node >= 0) c.reroute(P.node, P.tail); } return; }
    const opts = this.dests(); if (opts.length) { const d = pick(opts); c.reroute(d.node, d.tail); }
  },
  /* an enemy column far off on its way to where the camera was (it drifts with the fight): out of sight, on to where it looks now.
     One bound for the base or an outpost keeps its errand */
  steer(E) {
    const c = E.col, L = GUNSHIP.look, v = c.u[0], P = c.path, e = P.p[P.p.length - 1], N = ROADNET, R = 300;
    if (Math.hypot(e.x - L.x, e.z - L.z) < R || Math.hypot(v.pos.x - L.x, v.pos.z - L.z) < R || c.u.some(u => VIEW.onScreen(u.pos, 0.3))) return;
    const at = n => n >= 0 && Math.hypot(N.X[n] - e.x, N.Z[n] - e.z) < 40;
    if ((this.base && at(this.base.node)) || ALLIES.posts.some(P => at(P.gateNode))) return;
    const h = this.toPlace(L.x, L.z); if (h.node >= 0 && !(at(h.node) && !h.tail) && c.reroute(h.node, h.tail)) this.stat.steer++;   // (already bound for that road: on)
  },
  /* where a column goes for a place: { node: the road node (ROADNET.toward), tail: the way on across the field (fieldRoute) to 25 m
     short of it, when the road is over 70 m away; null where there is no way } (cached a few seconds per 20 m square). With no way
     from that node, or no road within 700 m (a lake, a forest: seed 5 starts over a lake 700 m from the nearest road), farPlace.
     Before, the column was sent to that road node alone, 500–700 m off, and stood there out of sight until the camera drifted to it */
  toPlace(x, z, r = 250) {
    const C = this.placeC || (this.placeC = new Map()), key = Math.round(x / 20) + ',' + Math.round(z / 20) + ',' + r, c = C.get(key); if (c && T < c.t) return c.P;
    if (C.size > 64) C.clear();
    const N = ROADNET, k = N.toward(x, z, r); let tail = null;
    if (k >= 0) { const d = Math.hypot(N.X[k] - x, N.Z[k] - z); if (d > PLACE.road) { const f = (d - PLACE.short) / d; for (const a of PLACE.turn) { const ca = Math.cos(a), sa = Math.sin(a), dx = (x - N.X[k]) * f, dz = (z - N.Z[k]) * f, p = fieldRoute(N.X[k], N.Z[k], N.X[k] + dx * ca - dz * sa, N.Z[k] + dx * sa + dz * ca, 700); if (p) { tail = p.slice(1); break; } } } }
    const P = k >= 0 && (tail || Math.hypot(N.X[k] - x, N.Z[k] - z) <= PLACE.road) ? { node: k, tail } : this.farPlace(x, z, k);
    C.set(key, { t: T + 5, P }); return P;
  },
  /* toPlace with no way from the nearest road (PLACE): from the `nodes` nearest nodes within `far` m, to the spot nearest the place
     each can reach (`back` m short of it on the line from the node: the shore, the forest's edge); cached `keep` s per `cell` m */
  farPlace(x, z, k0) {
    const C = this.farC || (this.farC = new Map()), Q = PLACE, key = Math.round(x / Q.cell) + ',' + Math.round(z / Q.cell), c = C.get(key); if (c && T < c.t) return c.P;
    if (C.size > 32) C.clear();
    const N = ROADNET, cand = [], dist = j => Math.hypot(N.X[j] - x, N.Z[j] - z); N.near(x, z, Q.far, j => { if (!N.BR[j] && dist(j) > Q.road) cand.push(j); }); cand.sort((a, b) => dist(a) - dist(b));
    const nodes = []; for (const j of cand) { if (nodes.length >= Q.nodes) break; if (!nodes.some(i => Math.hypot(N.X[i] - N.X[j], N.Z[i] - N.Z[j]) < Q.apart)) nodes.push(j); }
    let P = { node: k0, tail: null }, calls = 0;
    out: for (const s of Q.back) for (const j of nodes) {   // (the nearest spot first, from whichever node reaches it)
      if (calls >= Q.calls) break out; const d = dist(j); if (d - s < Q.road) continue; const f = (d - s) / d, tx = N.X[j] + (x - N.X[j]) * f, tz = N.Z[j] + (z - N.Z[j]) * f;
      if (fieldBlocked(tx, tz)) continue; calls++; const p = fieldRoute(N.X[j], N.Z[j], tx, tz, Q.far + 100);
      if (p) { P = { node: j, tail: p.slice(1) }; break out; }
    }
    this.stat.farPlace++; if (P.tail) this.stat.farTail++;
    C.set(key, { t: T + Q.keep, P }); return P;
  },
  dests() {
    const opts = [], h = this.toPlace(GUNSHIP.look.x, GUNSHIP.look.z); if (h.node >= 0) opts.push(h, h, h);   // (mostly into the camera's zone: they come to the aircraft, across the field if it is there)
    if (this.base && this.base.node >= 0) opts.push({ node: this.base.node, tail: null });
    const posts = ALLIES.posts.filter(P => P.gateNode >= 0); if (posts.length) opts.push({ node: pick(posts).gateNode, tail: null });
    return opts;
  },
  /* a squad of a side appearing r0–r1 from a point (out of sight) and walking a loop l0–l1 round it */
  squadAt(side, cx, cz, r0, r1, l0, l1, near) {
    for (let t = 0; t < 20; t++) {
      const a = rand(0, TAU), r = rand(r0, r1), x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
      if (!(near ? this.hiddenNear(x, z) : this.hidden(x, z, 0.5)) || !walkable(x, z, x, z)) continue;
      const loop = patrolLoop(cx, cz, l0, l1, [x, z]); if (loop.length < 3) continue;
      const s = new Squad(side, randi(4, 6), x, z, loop); if (near) { s.go = T + 60; s.wait = 0; s.wi = 1; if (side === 'enemy') { s.roam = true; s.loopC = [cx, cz]; } } this.squads.push(s); for (const m of s.m) this.seen('in', m.position); return s;
    }
  },
  /* a fight out in the country, away from the base: enemies at a district (a squad or two, a column driving in) and allies coming for them */
  spawnField() {
    const L = GUNSHIP.look, zone = !this.spots.some(s => Math.hypot(L.x - s.x, L.z - s.z) < 300);   // (the first one in the camera's zone: its squads come in, running, from just out of sight)
    const B = this.base, c = zone ? [{ x: L.x, z: L.z }] : GUNSHIP.list.filter(d => d.n !== 'outpost' && this.hidden(d.x, d.z, 0.9) && (!B || Math.hypot(d.x - B.x, d.z - B.z) > 350) && !this.spots.some(s => Math.hypot(d.x - s.x, d.z - s.z) < 300));
    if (!c.length) return;
    const d = pick(c), node = ROADNET.nearest(d.x, d.z, 160); this.spots.push({ x: d.x, z: d.z });
    const [r0, r1] = zone ? [150, 240] : [10, 60];
    this.squadAt('enemy', d.x, d.z, r0, r1, 25, 70, zone); if (Math.random() < 0.6) this.squadAt('enemy', d.x, d.z, r0, r1, 25, 70, zone);
    this.columnTo('enemy', node, pick(UNIT_MIX.wave)); this.columnTo('ally', node, pick(UNIT_MIX.qrf));
    if (CFG.allies > 0) this.squadAt('ally', d.x, d.z, zone ? 150 : 70, zone ? 240 : 130, 50, 110, zone);
  },
  /* are there allied vehicles within 200 m of p? */
  /* any of the allies on the ground within 80 m of p (a fight with both sides in one frame)? */
  /* how far the nearest of the allies on the ground is from p (within MIXED.r: in the frame with it; 80 m: both sides in one fight) */
  allyD(p) { let d = Infinity; for (const u of UNITS) if (u.side === 'ally' && u.kind !== 'heli' && u.alive) d = Math.min(d, Math.hypot(u.pos.x - p.x, u.pos.z - p.z)); return d; },
  backed(p) { return UNITS.some(u => u.side === 'ally' && u.kind !== 'inf' && u.kind !== 'heli' && Math.hypot(u.pos.x - p.x, u.pos.z - p.z) < 200); },
  hot(p, r) { return UNITS.some(u => u.side === 'enemy' && Math.hypot(u.pos.x - p.x, u.pos.z - p.z) < r); },
  spawnHeli() {
    const L = GUNSHIP.look; let p = null;   // (in from some 700 m off the fight, out of sight: it is over the frame within half a minute)
    for (let t = 0; t < 12 && !p; t++) { const a = rand(0, TAU), x = clamp(L.x + Math.cos(a) * 700, -MAP_HALF + 60, MAP_HALF - 60), z = clamp(L.z + Math.sin(a) * 700, -MAP_HALF + 60, MAP_HALF - 60); if (this.hidden(x, z, 0.3)) p = new V3(x, groundH(x, z) + 140, z); }
    if (!p) { const a = rand(0, TAU); p = new V3(Math.cos(a) * 1500, 140, Math.sin(a) * 1500); }
    const h = new Heli(randi(0, UNIT_LIST.enemy.heli.length - 1), 'enemy', null, p); this.helis.push(h); this.seen('in', p);
  },

});
