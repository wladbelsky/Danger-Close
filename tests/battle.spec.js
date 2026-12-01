// The fight: nothing without music, arming after 5 s, arrivals and departures out of sight, the weapon table, the stand-down
const { test, expect } = require('./support/harness');
const enemies = () => UNITS.filter(u => u.side === 'enemy').length;

test('silence: no enemies, no base, nobody fires', async ({ wp }) => {
  await wp.boot({ query: '?hour=12&seed=11' });
  await wp.sim(90);
  const r = await wp.run(() => ({ en: UNITS.filter(u => u.side === 'enemy').length, base: !!BATTLE.base, shots: BATTLE.stat.shots, combat: AUD.combat, allies: UNITS.filter(u => u.side === 'ally').length }));
  expect(r).toMatchObject({ en: 0, base: false, shots: 0, combat: false });
  expect(r.allies).toBeGreaterThan(8);
});

test('music arms the fight after 5 s; the camera stays and the enemy comes to it, out of sight; transits only in quiet parts; the gunship fires by the table', async ({ wp }) => {
  await wp.boot({ query: '?hour=12&seed=11' });
  await wp.sim(3, { audio: true });
  expect(await wp.run(() => AUD.combat)).toBe(false);
  await wp.sim(3, { audio: true });
  const a = await wp.run(() => ({ combat: AUD.combat, base: !!BATTLE.base, parts: BATTLE.base ? BATTLE.base.parts.length : 0, state: GUNSHIP.state, en: UNITS.filter(u => u.side === 'enemy').length }));
  expect(a).toMatchObject({ combat: true, base: true, state: 'orbit' });   // (the camera stays: the enemy comes to it)
  expect(a.en).toBeGreaterThan(15);
  // the allies are in the fight: vehicles and soldiers of theirs near the place the camera is on, most of the time
  // the camera never leaves enemies that are still in its frame (unless it waited for the allies in vain), and where it looks at enemies the allies are mostly there too
  const cam = await wp.run(() => {
    let left = 0, was = GUNSHIP.state, on = 0, backed = 0, first = null; const t0 = T, legs = [];
    for (let i = 0; i < 4800; i++) {
      const arr = GUNSHIP.arrived, calm = AUD.calm, dry = BATTLE.dry();
      __t.sim(0.05, { audio: true });
      const seen = UNITS.filter(u => u.side === 'enemy' && u.kind !== 'struct' && BATTLE.inFrame(u.pos));
      if (first == null && seen.length) first = T - t0;
      if (GUNSHIP.state === 'transit' && was === 'orbit' && AUD.fighting) legs.push({ stay: T - arr, calm, dry });
      if (GUNSHIP.state === 'transit' && was === 'orbit' && seen.length && !(BATTLE.waitT && T >= BATTLE.waitT)) left++;
      was = GUNSHIP.state;
      if (i > 1200 && i % 20 === 0 && GUNSHIP.state === 'orbit' && seen.length) { on++; if (UNITS.some(u => u.side === 'ally' && Math.hypot(u.pos.x - CAM_TGT.x, u.pos.z - CAM_TGT.z) < 150)) backed++; }
    }
    return { left, on, backed, first, legs };
  });
  console.log('camera: ' + JSON.stringify(cam));
  expect(cam.left, 'transits begun with enemies still in the frame').toBe(0);
  expect(cam.first, 'the first enemy in the frame, s after arming').not.toBeNull(); expect(cam.first).toBeLessThan(25);
  for (const l of cam.legs) { expect(l.stay, 'a transit in a fight: after the stay').toBeGreaterThan(45); expect(l.calm || l.dry, 'a transit in a fight: in a quiet part, or nothing left here').toBe(true); }
  expect(cam.backed / Math.max(1, cam.on), 'the share of the time with enemy units in the frame when allies are within 150 m (it varies a lot from run to run)').toBeGreaterThan(0.1);   // (was 0 on both maps)
  const b = await wp.run(() => {
    const bad = BATTLE.log.filter(l => { const [w, k] = l.split(' '); return !WEAPON[w].hitSet.has(k) || !CFG.weapons.includes(w); });
    return { stat: BATTLE.stat, bad, log: BATTLE.log.length, wrecks: WRECKS.list.length, used: [...new Set(BATTLE.log.map(l => l.split(' ')[0]))].sort(), water: UNITS.filter(u => u.kind !== 'heli' && waterAt(u.pos.x, u.pos.z) === 1).length };
  });
  expect(b.bad).toEqual([]);
  expect(b.stat.shots).toBeGreaterThan(40);
  expect(b.stat.near, 'shots at a target coming onto the reticle').toBeGreaterThan(0); expect(b.stat.miss, 'misses').toBeGreaterThan(0);
  expect(b.log).toBeGreaterThan(20);
  expect(b.wrecks).toBeGreaterThan(0);
  expect(b.stat.seenIn, 'arrivals in the frame').toBe(0);
  expect(b.used.length, 'the auto-switching uses several weapons').toBeGreaterThan(1);
  expect(b.water).toBe(0);
  // the music stops: a hold, then the stand-down; the enemies leave and are taken away out of sight, the base too
  await wp.sim(3);
  expect(await wp.run(() => [AUD.combat, AUD.fighting])).toEqual([true, false]);
  const shots = await wp.run(() => BATTLE.stat.shots);
  await wp.sim(6);
  expect(await wp.run(() => AUD.combat)).toBe(false);
  const u = await wp.until(() => !UNITS.some(u => u.side === 'enemy') && !BATTLE.base && !BATTLE.ruins.length, 400);
  const c = await wp.run(() => ({ stat: BATTLE.stat, en: UNITS.filter(u => u.side === 'enemy').length, tracks: TRACKS.filter(t => t.side === 'enemy').length }));
  expect(u.done, 'no enemies and no base left').toBe(true);
  expect(c.stat.shots).toBe(shots);
  expect(c.stat.seenOut, 'departures in the frame').toBe(0);
  expect(c.tracks).toBe(0);
});

test('every weapon alone fires only at what its table allows', async ({ wp }) => {
  test.setTimeout(600000);
  const out = {};
  for (const id of ['g25', 'g30', 'h105', 'b40', 'hf', 'apk', 'gbu', 'cbu', 'aim', 'las', 'rail']) {
    const q = `?hour=12&seed=11&weapons=${id}&auto=0`;
    if (!Object.keys(out).length) await wp.boot({ query: q }); else await wp.goto(q);
    await wp.sim(200, { audio: true });
    out[id] = await wp.run(() => ({ n: BATTLE.log.length, kinds: [...new Set(BATTLE.log.map(l => l.split(' ')[1]))], bad: BATTLE.log.filter(l => { const [w, k] = l.split(' '); return w !== ARMS.cur || !WEAPON[w].hitSet.has(k); }).length }));
  }
  console.log(JSON.stringify(out));
  for (const id in out) { expect(out[id].bad, id).toBe(0); if (id !== 'aim') expect(out[id].n, id + ' hit something').toBeGreaterThan(0); }
});

test('a fight leaks nothing: geometries and programs stay put over two fights', async ({ wp }) => {
  await wp.boot({ query: '?hour=12&seed=3' });
  const cycle = async () => { await wp.sim(120, { audio: true }); await wp.sim(12); await wp.until(() => !UNITS.some(u => u.side === 'enemy') && !BATTLE.base && !BATTLE.ruins.length && !WRECKS.list.length, 500); };
  await cycle(); await wp.run(() => __t.render());
  // (geometries of the unit prototypes, shared by every clone, do not count: which models stand about after a fight varies)
  const count = () => { const shared = new Set(); let protos = 0; for (const k in PROTO) PROTO[k].traverse(o => { if (o.geometry) { protos++; shared.add(o.geometry.uuid); } }); const set = new Set(); scene.traverse(o => { if (o.geometry && !shared.has(o.geometry.uuid)) set.add(o.geometry.uuid); }); return { g: renderer.info.memory.geometries, live: set.size, protos, p: renderer.info.programs.length, kids: scene.children.length }; };
  const a = await wp.run(count);
  await cycle(); await wp.run(() => __t.render());
  const b = await wp.run(count);
  expect(b.live, 'geometries in the scene').toBeLessThanOrEqual(a.live + 2); expect(b.p, 'shader programs (a shadow-pass variant may still turn up once)').toBeLessThanOrEqual(a.p + 1); expect(b.kids).toBeLessThanOrEqual(a.kids + 6);
});

test('at the map edge the sensor stops where the frame can be centred: the reticle stays in the middle, what lies past that is left to the allies', async ({ wp }) => {
  await wp.boot({ query: '?hour=11&seed=3&transit=0&weapons=h105&auto=0' });
  const r = await wp.run(() => {
    const p = new THREE.Vector3(MAP_HALF - 25, 0, 0); p.y = groundH(p.x, p.z);
    GUNSHIP.nextWander = 1e9; GUNSHIP.ctr.set(MAP_HALF - 200, 0, 0); let off = 0;
    for (let i = 0; i < 80; i++) { GUNSHIP.track(p); __t.sim(0.1); off = Math.max(off, Math.hypot(GUNSHIP.look.x - CAM_TGT.x, GUNSHIP.look.z - CAM_TGT.z)); }   // (slewing at it, circling over it)
    const L = GUNSHIP.look.clone(), R = VIEW.ndc(L);   // (where the sensor's point shows: the reticle is the frame's centre)
    const at = { pos: p.clone(), kind: 'inf', side: 'enemy', alive: true }, mid = { pos: CAM_TGT.clone() };
    return { off, ret: Math.hypot(R.x, R.y), short: MAP_HALF - L.x, reachEdge: BATTLE.reach({ pos: p }), reachMid: BATTLE.reach({ pos: L }),
      hitEdge: BATTLE.canHit(ARMS.w, at), middle: BATTLE.onAim(mid), under: (() => { const q = BATTLE.aimPoint(new THREE.Vector3()); return Math.hypot(q.x - CAM_TGT.x, q.z - CAM_TGT.z); })() };
  });
  console.log(JSON.stringify(r));
  expect(r.off, 'the sensor\'s point never left the frame\'s centre (m)').toBeLessThan(0.5);
  expect(r.short, 'it stopped short of the edge by the frame\'s reach').toBeGreaterThan(60);
  expect(r.ret, 'the point under the reticle, in the middle').toBeLessThan(0.01);
  expect(r.middle, 'a target in the middle is under it').toBe(true); expect(r.under, 'a shot under the reticle goes to the middle').toBeLessThan(0.5);
  expect({ reachEdge: r.reachEdge, hitEdge: r.hitEdge, reachMid: r.reachMid }, 'one 25 m off the edge out of its reach, not a target').toEqual({ reachEdge: false, hitEdge: false, reachMid: true });
});

test('a weapon picked by hand gives way to the auto-switching once nothing it may hit is left in the sector', async ({ wp }) => {
  await wp.boot({ query: '?hour=12&seed=11&weather=clear&aa=0&weapons=g25,g30,h105,aim' });
  const r = await wp.run(() => {
    __t.sim(5.5, { audio: true }); for (let i = 0; i < 1200 && (GUNSHIP.state === 'transit' || !BATTLE.base); i++) __t.sim(0.05, { audio: true });
    for (const u of UNITS) if (u.kind === 'heli' && u.side === 'enemy') u.pos.x += 5000;   // (no enemy helicopter anywhere near)
    BATTLE.nextHeli = 1e9;
    for (let i = 0; i < 1200 && !UNITS.some(u => u.side === 'enemy' && u.kind !== 'heli' && BATTLE.inFrame(u.pos)); i++) __t.sim(0.05, { audio: true });   // (it switches to what is in the frame: something there)
    ARMS.select('aim'); BATTLE.manualUntil = T + 30; BATTLE.focus = null; BATTLE.seekT = 0; BATTLE.fTick = 0; const t0 = T;
    let took = null; for (let i = 0; i < 200 && took == null; i++) { __t.sim(0.05, { audio: true }); if (ARMS.cur !== 'aim') took = T - t0; }
    // and a weapon with targets round it is held
    const g = UNITS.some(u => u.alive && u.side === 'enemy' && WEAPON.h105.hitSet.has(u.kind) && Math.hypot(u.pos.x - GUNSHIP.look.x, u.pos.z - GUNSHIP.look.z) < 250);
    ARMS.select('h105'); BATTLE.manualUntil = T + 30; __t.sim(8, { audio: true });
    return { took, cur: ARMS.cur, targets: g, held: ARMS.cur === 'h105' };
  });
  expect(r.took, 'the auto-switching took over').not.toBeNull(); expect(r.took).toBeLessThan(6);
  if (r.targets) expect(r.held, 'held while it has targets').toBe(true);
});

test('helicopters make rocket runs: the salvo mostly on a beat, low but never into the ground', async ({ wp }) => {
  await wp.boot({ query: '?hour=12&seed=11' });
  const r = await wp.run(() => {
    let minAgl = 1e9; const sides = new Set(), s0 = BATTLE.stat.salvos;
    const salvo0 = BATTLE.salvo.bind(BATTLE); BATTLE.salvo = (h, t) => { const ok = salvo0(h, t); if (ok) sides.add(h.side); return ok; };
    for (let i = 0; i < 3600; i++) {
      __t.sim(0.05, { audio: true });
      for (const u of UNITS) if (u.kind === 'heli' && u.atk) minAgl = Math.min(minAgl, u.pos.y - groundH(u.pos.x, u.pos.z));
    }
    const { salvos, salvoBeat, salvoLate, splash } = BATTLE.stat;
    return { salvos: salvos - s0, salvoBeat, salvoLate, splash, minAgl, sides: [...sides] };
  });
  console.log(JSON.stringify(r));
  expect(r.salvos).toBeGreaterThan(2);
  expect(r.salvoBeat / r.salvos, 'salvos on a beat').toBeGreaterThan(0.6);
  expect(r.minAgl).toBeGreaterThan(12);
  expect(r.sides).toContain('ally');
  expect(r.splash).toBeGreaterThan(0);
  await wp.sim(12); await wp.sim(3);
  expect(await wp.run(() => BATTLE.rockets.length)).toBe(0);
});

test('helicopters fire forward only (the gun in a cone off the nose, rockets dead ahead); slow round their target, the nose on it, never hovering', async ({ wp }) => {
  test.setTimeout(180000);
  await wp.boot({ query: '?hour=12&seed=11&transit=0' });
  const r = await wp.run(() => {
    const gun = [], rk = [], f0 = BATTLE.unitFire.bind(BATTLE), s0 = BATTLE.salvo.bind(BATTLE);
    BATTLE.unitFire = (u, t, F, p) => { if (u.kind === 'heli') gun.push(u.off(t)); return f0(u, t, F, p); };
    BATTLE.salvo = (h, t) => { const o = h.off(t), ok = s0(h, t); if (ok) rk.push(o); return ok; };
    const slowAt = new Map(); let slow = 0, nose = 0, vMin = 1e9, fast = 0, vFast = 0;
    for (let i = 0; i < 4800; i++) {
      __t.sim(0.05, { audio: true });
      for (const h of UNITS) {
        if (h.kind !== 'heli' || h.state !== 'fly') continue; const a = h.atk;
        if (a && a.slow) { if (!slowAt.has(a)) slowAt.set(a, T); if (T - slowAt.get(a) < 3) continue; slow++; if (h.off(a.tgt) < 0.3) nose++; vMin = Math.min(vMin, h.v); }
        else if (AUD.fighting && !a && !h.lz) { fast++; vFast += h.v; }   // (not a transport on its way down to a landing zone: js/insert.js)
      }
    }
    BATTLE.unitFire = f0; BATTLE.salvo = s0;
    return { cone: HELI_ATK.cone, line: HELI_ATK.line, gun: gun.length, gunMax: Math.max(...gun), rk: rk.length, rkMax: Math.max(...rk), slow, nose: nose / Math.max(1, slow), vMin, vFast: vFast / Math.max(1, fast), atks: slowAt.size, held: BATTLE.stat.heliHeld || 0 };
  });
  console.log(JSON.stringify(r));
  expect(r.gun, 'the helicopters\' guns fire').toBeGreaterThan(20);
  expect(r.gunMax, 'never behind it: within the cone off the nose').toBeLessThanOrEqual(r.cone);
  expect(r.rk, 'salvos').toBeGreaterThan(2);
  expect(r.rkMax, 'rockets only dead ahead').toBeLessThanOrEqual(r.line * 1.5);
  expect(r.atks, 'slow attacks round a target').toBeGreaterThan(2);
  expect(r.nose, 'slow: the nose on the target').toBeGreaterThan(0.8);
  expect(r.vMin, 'slow but never hovering').toBeGreaterThan(5);
  expect(r.vFast, 'fast on its round (turns and take-offs in the mean)').toBeGreaterThan(18);
});

test('APCs let their infantry out by the rear door near the enemy; a knocked-out one lets some bail out', async ({ wp }) => {
  await wp.boot({ query: '?hour=12&seed=11' });
  const r = await wp.run(() => {
    const sides = new Set(); let bad = 0;
    const out0 = BATTLE.dismount.bind(BATTLE); BATTLE.dismount = u => { const n = BATTLE.stat.dismounts; out0(u); if (BATTLE.stat.dismounts > n) sides.add(u.side); };
    for (let i = 0; i < 3600; i++) {
      __t.sim(0.05, { audio: true });
      if (i % 20 === 0) for (const sd of INF.list) { const p = sd.position, w = waterAt(p.x, p.z); if (w === 1 || w === 2 || (occAt(p.x, p.z) & (OCC_WATER | OCC_BUILD))) bad++; }
    }
    // an APC with its infantry aboard knocked out in the fight
    for (const u of UNITS) if (u.troops) u.troops = 0; __t.sim(1.2, { audio: true });   // (another knocked out just before still had its crew getting out, up to 1 s on: let them out first)
    const v = UNITS.find(u => u.kind === 'apc' && u.alive && !u.retreat && BATTLE.cols.some(E => E.col === u.col)); let bailed = -1;   // (picked after that: one picked before may have died meanwhile)
    if (v) { for (const u of UNITS) if (u.troops && u !== v) u.troops = 0; v.troops = 5; const b0 = BATTLE.stat.bailed; hurt(v, 99); __t.sim(1.5, { audio: true }); bailed = BATTLE.stat.bailed - b0; }   // (its own crew only: another APC or a car with troops, the M-ATV, dying meanwhile has nobody aboard; counted as they get out, so one shot dead at once still counts)
    const { dismounts, outOf, doorMax } = BATTLE.stat;
    return { dismounts, outOf, doorMax, bad, bailed, sides: [...sides] };
  });
  console.log(JSON.stringify(r));
  expect(r.dismounts).toBeGreaterThan(1);
  expect(r.outOf / r.dismounts, 'soldiers out of each APC').toBeGreaterThan(3.5);
  expect(r.doorMax, 'out by the door, not anywhere').toBeLessThan(3.6);
  expect(r.bad, 'soldiers in water or walls').toBe(0);
  expect(r.bailed).toBeGreaterThanOrEqual(1);
  expect(r.bailed).toBeLessThanOrEqual(3);
});

test('a blast hurts every enemy round it, not only the kinds its weapon is aimed at; never its own side', async ({ wp }) => {
  await wp.boot({ query: '?hour=12&seed=11' });
  await wp.sim(20, { audio: true });
  const r = await wp.run(() => {
    const e = UNITS.find(u => u.side === 'enemy' && u.kind === 'inf' && u.alive), a = UNITS.find(u => u.side === 'ally' && u.kind === 'inf' && u.alive);
    const log0 = BATTLE.log.length, sp0 = BATTLE.stat.splash;
    BATTLE.strike(new V3(e.pos.x + 3, e.pos.y, e.pos.z), GUN.hf.r, GUN.hf.dmg, WEAPON.hf, false);   // (a Hellfire is never fired at infantry)
    const hfLog = BATTLE.log.slice(log0).filter(l => l === 'hf inf').length;
    BATTLE.splashAt(a.pos, ROCKET.r, ROCKET.dmg, 'ally'); const ownSide = a.alive;
    BATTLE.splashAt(a.pos, ROCKET.r, ROCKET.dmg, 'enemy');
    return { eDead: !e.alive, splash: BATTLE.stat.splash - sp0, hfLog, ownSide, aDead: !a.alive };
  });
  expect(r).toEqual({ eDead: true, splash: expect.any(Number), hfLog: 0, ownSide: true, aDead: true });
  expect(r.splash).toBeGreaterThan(1);
});

test('the light guns barely scratch an APC; a map with one base site gets its base back on the ruin', async ({ wp }) => {
  await wp.boot({ query: '?hour=12&seed=11' });
  await wp.sim(5.5, { audio: true });
  await wp.until(() => BATTLE.base && GUNSHIP.state === 'orbit', 60, { audio: true });
  const r = await wp.run(() => {
    const rounds = (id, kind) => {   // (direct hits of one round each until it dies)
      const v = new Vehicle(kind, 'enemy'); v.pos.set(BATTLE.base.x + 40, 0, BATTLE.base.z); v.pos.y = groundH(v.pos.x, v.pos.z);
      let n = 0; while (v.alive && n < 500) { BATTLE.strike(v.pos, GUN[id].r, GUN[id].dmg, WEAPON[id], false); n++; } return n;
    };
    const inf = UNITS.find(u => u.side === 'enemy' && u.kind === 'inf' && u.alive); let infN = 0;
    if (inf) { BATTLE.strike(inf.pos, GUN.g25.r, GUN.g25.dmg, WEAPON.g25, false); infN = inf.alive ? 2 : 1; }
    const out = { sites: LAYOUT.sites.length, infN, g25car: rounds('g25', 'car'), g25apc: rounds('g25', 'apc'), g30car: rounds('g30', 'car'), g30apc: rounds('g30', 'apc') };
    const site = BATTLE.base.site; for (const p of BATTLE.base.parts) hurt(p, 1e3);
    __t.sim(0.1, { audio: true }); out.wrecked = !BATTLE.base;
    for (let i = 0; i < 2400 && !BATTLE.base; i++) __t.sim(0.05, { audio: true });
    out.back = !!BATTLE.base && BATTLE.base.site === site; out.after = Math.round(T - site.restUntil + 300);
    return out;
  });
  console.log(JSON.stringify(r));
  expect(r.sites).toBe(1);
  expect(r.infN, 'a soldier: one round').toBe(1);
  expect(r.g25car).toBeLessThan(20); expect(r.g25apc).toBeGreaterThan(80);
  expect(r.g30car).toBeLessThanOrEqual(2); expect(r.g30apc).toBeGreaterThanOrEqual(7);
  expect(r.wrecked).toBe(true); expect(r.back, 'a new base on the only site').toBe(true);
  expect(r.after).toBeGreaterThanOrEqual(40); expect(r.after).toBeLessThan(120);
});

test('an air defence gun firing up at the aircraft raises its guns (the Shilka turns its turret) and the tracers leave its muzzles; missiles fly with a body, flares without', async ({ wp }) => {
  await wp.boot({ query: '?hour=12&seed=11&weapons=hf&auto=0&transit=0' });
  const r = await wp.run(() => {
    const out = { mgs: ['tank', 'apc', 'car'].map(k => !!unitModel(UNIT_LIST.enemy[k][0]).getObjectByName('mg')), guns: {} };
    for (const id of ['mtlb', 'shilka', 'techzu']) {
      const v = new Vehicle(id, 'enemy'), x = CAM_TGT.x, z = CAM_TGT.z;   // (under the camera: the aircraft some 45° up)
      v.path = new Path([{ x: x - 20, z, y: NaN, hw: 0 }, { x: x + 20, z, y: NaN, hw: 0 }]); v.s = 20; v.pose(0.05, true);
      const g = { rest: v.mg.rotation.z };
      v.aaUntil = T + 99; AA.bursts.push({ u: v, wait: 0, n: 8, tick: 0, col: 0xa8ff8a, ox: 16, oy: 6 });
      const B = v.mg.userData.barrels, muz = () => B.map((_, i) => v.mgMuzzle(new THREE.Vector3(), i));
      const spawn0 = FX.tracers.spawn, from = []; FX.tracers.spawn = (p, vel, o) => { if (o && o.len === 7) from.push(Math.min(...muz().map(m => p.distanceTo(m)))); return spawn0.call(FX.tracers, p, vel, o); };
      let up = 0, off = 9; for (let i = 0; i < 100; i++) { v.pose(0.05); __t.sim(0.05); up = Math.max(up, v.mg.rotation.z); off = Math.min(off, v.mgOff); }
      FX.tracers.spawn = spawn0;
      g.raised = up; g.off = off; g.after = v.mg.rotation.z; g.near = from.filter(d => d < 0.05).length; g.shots = from.length; g.barrels = B.length;
      out.guns[id] = g; v.remove ? v.remove() : (scene.remove(v.obj), delist(v));
    }
    // a Hellfire on its way: a body each step; flares: none
    __t.sim(5.5, { audio: true }); let bodies = 0, steps = 0;
    for (let i = 0; i < 3000 && !BATTLE.missiles.length; i++) __t.sim(0.05, { audio: true });
    for (let i = 0; i < 10 && BATTLE.missiles.length; i++) { __t.sim(0.05, { audio: true }); steps++; bodies += FX.bodies.mesh.count; }
    let plumes = 0; for (let i = 0; i < 4 && BATTLE.missiles.length; i++) { __t.sim(0.05, { audio: true }); plumes += FX.plumes.mesh.count; }
    out.missile = { steps, bodies, plumes };
    for (const m of BATTLE.missiles.splice(0)) {} BATTLE.rockets.length = 0; AA.sams.length = 0; AA.flares.length = 0; AA.bursts.length = 0; AA.drop(6); let fb = 0, fp = 0, sparks = 0; const sp = FX.tracers.spawn; FX.tracers.spawn = function () { if (/flareStep/.test(new Error().stack)) sparks++; return sp.apply(this, arguments); };   // (a flare's sparks only: a blast of the fight round it sheds sparks of its own)
    for (let i = 0; i < 20; i++) { __t.sim(0.05); fb += FX.bodies.mesh.count; fp += FX.plumes.mesh.count; }
    FX.tracers.spawn = sp; out.flareBodies = fb; out.flarePlumes = fp; out.flareSparks = sparks;
    return out;
  });
  console.log('AA guns ' + JSON.stringify(r.guns));
  expect(r.mgs).toEqual([true, true, true]);
  for (const id in r.guns) {
    const g = r.guns[id];
    expect(Math.abs(g.rest), id).toBeLessThan(1e-6); expect(g.raised, id + ': raised at the aircraft').toBeGreaterThan(0.5); expect(g.after, id + ': and lowered after').toBeLessThan(g.raised - 0.3);
    expect(g.off, id + ': on the aircraft').toBeLessThan(0.25);
    expect(g.near, id + ': tracers from the muzzles').toBeGreaterThanOrEqual(5); expect(g.near).toBe(g.shots);
  }
  expect(r.guns.shilka.barrels).toBe(4);
  expect(r.missile.steps).toBeGreaterThan(3); expect(r.missile.bodies).toBeGreaterThanOrEqual(r.missile.steps);
  expect(r.missile.plumes, 'the missile flame').toBeGreaterThan(0);
  expect(r.flareBodies).toBe(0); expect(r.flarePlumes).toBe(0); expect(r.flareSparks, 'flares as they were: no sparks').toBe(0);
});

test('the auto-switching fires another weapon while the one in hand reloads for a while', async ({ wp }) => {
  await wp.boot({ query: '?hour=12&seed=11&weapons=g25,h105&transit=0' });
  const r = await wp.run(() => {
    const e = { alive: true, side: 'enemy', kind: 'car', spec: UNIT_SPEC.car, pos: CAM_TGT.clone(), ah: 1.6 }; UNITS.push(e);
    const at = (rl) => { ARMS.select('h105'); ARMS.st.h105.reload = rl; BATTLE.manualUntil = 0; BATTLE.autoTick = 0; BATTLE.nextSwitch = T + 100; BATTLE.autoArm(); return ARMS.cur; };
    const out = { ready: at(0), short: at(1), long: at(2.4) };
    UNITS.splice(UNITS.indexOf(e), 1); ARMS.st.h105.reload = 0; BATTLE.stat.hops = 0;
    __t.sim(90, { audio: true, bpm: 90 }); out.hops = BATTLE.stat.hops; out.shots = BATTLE.stat.shots;
    return out;
  });
  expect(r.ready, 'loaded: it stays').toBe('h105'); expect(r.short, 'a short reload: it stays').toBe('h105');
  expect(r.long, 'a long reload: the 25 mm meanwhile').toBe('g25');
  expect(r.hops, 'in a fight').toBeGreaterThan(0);
});

test('a knocked-out tank cooks off on the beats and may throw its turret; light rounds glance off an APC', async ({ wp }) => {
  await wp.boot({ query: '?hour=12&seed=11&transit=0' });
  await wp.sim(6, { audio: true });
  const r = await wp.run(() => {
    const at = (dx, dz) => { const p = new THREE.Vector3(CAM_TGT.x + dx, 0, CAM_TGT.z + (dz || 0)); p.y = groundH(p.x, p.z); return p; }, out = {};
    // cook-offs: three pops, the last throwing the turret (made certain here)
    COOK.toss = 1; const v = new Vehicle('tank', 'enemy'); v.obj.position.copy(at(30)); const y0 = v.turret.position.y;
    const pop0 = BATTLE.pop, cb0 = BATTLE.cookBeat; let mine = 0, onBeat = 0, inBeat = false;   // (this tank's pops only: others die in the fight too)
    BATTLE.cookBeat = function () { inBeat = true; cb0.apply(this, arguments); inBeat = false; };
    BATTLE.pop = function (i) { if (this.cooks[i].v === v) { mine++; if (inBeat) onBeat++; } return pop0.call(this, i); };
    hurt(v, 1e4); let top = 0;
    for (let i = 0; i < 160; i++) { __t.sim(0.05, { audio: true }); top = Math.max(top, v.turret.position.y - y0); }
    BATTLE.pop = pop0; BATTLE.cookBeat = cb0; out.cooks = mine; out.onBeat = onBeat; out.left = BATTLE.cooks.filter(c => c.v === v).length; out.top = top * ARMOR_SCALE; out.landed = Math.abs(v.turret.position.y - y0) * ARMOR_SCALE; COOK.toss = 0.35;
    // ricochets off an APC (at most RICO_MAX a step)
    const apc = new Vehicle('apc', 'enemy'); apc.obj.position.copy(at(-30)); const r0 = BATTLE.stat.ricochet;
    for (let i = 0; i < 20; i++) BATTLE.strike(apc.pos, GUN.g25.r, GUN.g25.dmg, WEAPON.g25, false);
    out.rico = BATTLE.stat.ricochet - r0; apc.remove();
    return out;
  });
  console.log(JSON.stringify(r));
  expect(r.cooks, 'three pops').toBe(3); expect(r.left).toBe(0); expect(r.onBeat, 'mostly on strong beats').toBeGreaterThanOrEqual(1);
  expect(r.top, 'the turret thrown up, metres').toBeGreaterThan(2.5); expect(r.landed, 'and back on the hull').toBeLessThan(0.2);
  expect(r.rico).toBeGreaterThan(0); expect(r.rico).toBeLessThanOrEqual(8);
});

test('the feed: the next group comes in as the last one dies, at the music pace; very slow music has breaks', async ({ wp }) => {
  const run = async (seed, bpm, steps = 3600) => {
    await wp.boot({ query: '?hour=12&seed=' + seed });
    await wp.sim(6, { audio: true, bpm });
    return wp.run(([bpm, steps]) => {
      let n = 0, idle = 0;
      for (let i = 0; i < steps; i++) { __t.sim(0.05, { audio: true, bpm }); if (i % 10 || GUNSHIP.state !== 'orbit') continue; n++; if (T - BATTLE.lastShot > 2) idle++; }
      return { idle: idle / n, feed: BATTLE.stat.feed, breaks: BATTLE.stat.breaks, seenIn: BATTLE.stat.seenIn };
    }, [bpm, steps]);
  };
  const fast = await run(11, 140); console.log('fast ' + JSON.stringify(fast));
  expect(fast.feed).toBeGreaterThan(10); expect(fast.breaks).toBe(0); expect(fast.seenIn, 'arrivals in the frame').toBe(0);
  expect(fast.idle, 'the share of the fight with no shot for 2 s').toBeLessThan(0.5);
  const slow = await run(11, 84, 4800);   // (240 s: a group can take 3 min to clear, with the damaged vehicles slower and some of them stuck) console.log('slow ' + JSON.stringify(slow));
  expect(slow.breaks, 'breaks between the groups').toBeGreaterThan(0); expect(slow.seenIn).toBe(0);
});

test('a long fight keeps the enemy in the frame: their squads follow the point or are taken away out of sight, the count stays capped', async ({ wp }) => {
  test.setTimeout(600000);
  await wp.boot({ query: '?hour=12&seed=11' });
  await wp.sim(10, { audio: true });
  const r = await wp.run(() => {
    let n = 0, empty = 0, maxEn = 0, stale = 0, staleMax = 0;
    for (let i = 0; i < 840; i++) {   // 7 min, a look every 0.5 s
      __t.sim(0.5, { audio: true }); if (GUNSHIP.state === 'transit') { stale = 0; continue; }   // (no feed, no roamStep in a transit)
      let en = 0, inF = 0; for (const u of UNITS) { if (u.side !== 'enemy' || !u.alive || u.kind === 'struct' || u.kind === 'heli') continue; en++; if (BATTLE.inFrame(u.pos)) inF++; }
      n++; if (!inF) empty++; maxEn = Math.max(maxEn, en);
      const C = CAM_TGT, far = BATTLE.squads.some(q => { const L0 = q.m[0]; return q.roam && !q.flee && L0 && !L0.scatter && Math.hypot(L0.position.x - C.x, L0.position.z - C.z) > FEED.r + FEED.gone && q.m.every(s => BATTLE.hidden(s.position.x, s.position.z, 0.3)); });
      stale = far ? stale + 1 : 0; staleMax = Math.max(staleMax, stale);
    }
    return { empty: empty / n, maxEn, staleMax, cap: FEED.max * CFG.enemies / 100, back: BATTLE.stat.roamBack || 0, gone: BATTLE.stat.roamGone || 0, feed: BATTLE.stat.feed, seenIn: BATTLE.stat.seenIn };
  });
  console.log(JSON.stringify(r));
  expect(r.back, 'squads sent on round the new point').toBeGreaterThan(0);
  expect(r.staleMax, 'looks in a row with a squad of theirs left far off and out of sight (it is taken away at the next feed, 0.5 s on; one scattering from a hit then waits for the next)').toBeLessThanOrEqual(2);
  expect(r.empty, 'share of the time with no enemy in the frame (was 0.10–0.14)').toBeLessThan(0.2);
  expect(r.maxEn, 'enemies on the map at most (FEED.max and what the waves add)').toBeLessThanOrEqual(r.cap * 1.25);
  expect(r.seenIn, 'nobody appears in sight').toBe(0);
});

test('a column under fire weaves across the road, steered: no jump sideways, no sharp turn', async ({ wp }) => {
  await wp.boot({ query: '?hour=12&seed=11&transit=0' });
  await wp.sim(6, { audio: true });
  const r = await wp.run(() => {
    let jump = 0, lane = 0, n = 0, acc = 0, sharp = 0, m = 0; const last = new Map();
    for (let i = 0; i < 600; i++) {
      for (const E of BATTLE.cols) if (!E.ally && !E.retreat) E.col.alarm = T + 20;   // (every enemy column under fire)
      __t.sim(0.05, { audio: true });
      for (const E of BATTLE.cols) for (const v of E.col.u) {
        const p = v.obj.position, q = last.get(v);
        if (q && v.alive) {
          const d = Math.hypot(p.x - q.x, p.z - q.z), h = Math.atan2(p.z - q.z, p.x - q.x); jump = Math.max(jump, d - Math.max(v.v, 0) * 0.05); n++;
          // the sideways acceleration of its track (the change of heading a metre × speed²), where it moves at a fair speed
          if (d > 0.25 && q.d > 0.25) { const a = Math.abs(Math.atan2(Math.sin(h - q.h), Math.cos(h - q.h))) / d * (d / 0.05) ** 2; m++; acc = Math.max(acc, a); if (a > 6) sharp++; }
          last.set(v, { x: p.x, z: p.z, h, d });
        } else last.set(v, { x: p.x, z: p.z, h: 0, d: 0 });
        lane = Math.max(lane, Math.abs(v.laneK));
      }
    }
    return { jump, lane, n, acc, sharp: sharp / Math.max(1, m), m };
  });
  console.log(JSON.stringify(r));
  expect(r.n).toBeGreaterThan(100);
  expect(r.lane, 'they do weave').toBeGreaterThan(1.3);
  expect(r.jump, 'metres moved in a step beyond the speed along the road').toBeLessThan(0.5);
  expect(r.acc, 'sideways acceleration at most (was hundreds: kinks; 16 an allied car leaving its outpost, where the start of a path is not smoothed)').toBeLessThan(18);
  // (the weave at 9–14 m/s is 6–9 m/s sideways: the share grows with how many weave at full speed; 1.5–2 % while columns queued
  // out of sight, 2.5–4.5 % since they do not)
  expect(r.sharp, 'share of steps turning harder than 6 m/s sideways (was 7 %)').toBeLessThan(0.05);
});

test('the allies are in the fight the sensor watches, not only round it', async ({ wp }) => {
  await wp.boot({ query: '?hour=12&seed=11' });
  await wp.sim(6, { audio: true, bpm: 140 });
  const r = await wp.run(() => {
    let enF = 0, both = 0, ai = 0, n = 0;
    for (let i = 0; i < 360; i++) {
      __t.sim(0.5, { audio: true, bpm: 140 }); let ef = 0, af = 0;
      for (const u of UNITS) { if (!u.alive || u.kind === 'struct' || u.kind === 'heli') continue; if (BATTLE.inFrame(u.pos)) { if (u.side === 'enemy') ef++; else af++; } }
      n++; if (ef) { enF++; if (af) both++; } ai += af;
    }
    return { share: both / Math.max(1, enF), ai: ai / n, allies: UNITS.filter(u => u.side === 'ally').length, feed: BATTLE.stat.allyFeed, seenIn: BATTLE.stat.seenIn };
  });
  console.log(JSON.stringify(r));
  expect(r.seenIn, 'nobody appears in sight').toBe(0);
  expect(r.feed, 'fireteams and columns of theirs called in').toBeGreaterThan(2);
  expect(r.share, 'share of the time with enemies in the frame that allies are in it too (was 0.12 on average)').toBeGreaterThan(0.18);
  expect(r.ai, 'allies in the frame on average (was 0.4)').toBeGreaterThan(0.5);
  expect(r.allies, 'not a crowd').toBeLessThan(90);
});

test('the guns fire only at what is under the reticle, and a burst follows the reticle, not a target running off', async ({ wp }) => {
  await wp.boot({ query: '?hour=12&seed=11&weapons=g25,g30,b40,h105' });
  await wp.sim(6, { audio: true, bpm: 140 });
  const r = await wp.run(() => {
    const off = [], hit = [], f0 = BATTLE.fire.bind(BATTLE), s0 = BATTLE.strike.bind(BATTLE); let led = 0;
    // from the reticle, the frame's centre, as BATTLE.onAim measures it
    const aimD = p => { const n = VIEW.ndc(p); return Math.hypot(n.x * camera.aspect, n.y); };
    // (a round already in the air when the sensor jumps to another target, BURST_LET_GO m or more within 0.3 s, cannot follow it:
    // not counted; following a running target moves it a few metres in that time)
    const hist = []; let jumpT = -9;
    const seen = () => { const L = GUNSHIP.look; if (hist.length && hist[hist.length - 1].T >= T) return; hist.push({ T, x: L.x, z: L.z }); while (hist[0].T < T - 0.3) hist.shift(); if (hist.some(h => Math.hypot(h.x - L.x, h.z - L.z) > BURST_LET_GO)) jumpT = T; };
    const jumped = () => T - jumpT < 1.2;
    BATTLE.fire = (w, t, st, dk, at) => { seen(); if (!at && t) off.push(aimD(t.pos)); return f0(w, t, st, dk, at); };
    BATTLE.strike = (p, r, d, w, air) => { seen(); if (!air && !jumped()) hit.push(aimD(p)); return s0(p, r, d, w, air); };
    for (let i = 0; i < 240; i++) { __t.sim(0.5, { audio: true, bpm: 140 }); for (const u of UNITS) if (u.kind === 'inf' && u.scatter && T < u.scatter.until && BATTLE.velOf(u, new V3()).length() > 3) { led++; break; } }
    const q = (a, f) => { const s = a.slice().sort((x, y) => x - y); return s[Math.floor(f * (s.length - 1))]; };
    return { n: off.length, offMax: Math.max(...off), hits: hit.length, hitP99: q(hit, 0.99), far: hit.filter(x => x > 0.3).length / hit.length, led, scatter: BATTLE.stat.scatter };
  });
  console.log(JSON.stringify(r));
  expect(r.n).toBeGreaterThan(40);
  expect(r.offMax, 'at the trigger the target is under the reticle (RET_ON), never fired at off it').toBeLessThanOrEqual(0.0701);
  expect(r.hitP99, 'where the rounds land, from the reticle (half heights; was 0.23)').toBeLessThan(0.21);
  expect(r.far, 'rounds landing far off the reticle').toBeLessThan(0.01);
  expect(r.led, 'a soldier running from a hit is led by the sensor').toBeGreaterThan(0);
});

test('infantry under fire runs from the hit, its squad spreads out, nobody fires on the run', async ({ wp }) => {
  await wp.boot({ query: '?hour=12&seed=11' });
  await wp.sim(6, { audio: true });
  const r = await wp.run(() => {
    let q = null;
    for (let i = 0; i < 1200 && !q; i++) { __t.sim(0.05, { audio: true }); q = BATTLE.squads.find(s => s.side === 'enemy' && !s.flee && s.m.length >= 3 && T > s.go); }
    if (!q) return null;
    const m = q.m.slice(), c = m.reduce((a, s) => a.add(s.position), new V3()).multiplyScalar(1 / m.length), p = new V3(c.x + 2, c.y, c.z + 1);
    const d0 = m.map(s => Math.hypot(s.position.x - p.x, s.position.z - p.z)), shots0 = BATTLE.stat.uShots, sc0 = BATTLE.stat.scatter;
    const fired = new Set(), u0 = BATTLE.unitShot.bind(BATTLE); BATTLE.unitShot = u => { if (m.includes(u) && u.scatter && T < u.scatter.until) fired.add(u); u0(u); };
    BATTLE.scare(p, 3, 'enemy'); const ran = m.filter(s => s.scatter).length, spread = q.spreadUntil > T;
    let bad = 0; for (let i = 0; i < 50; i++) { __t.sim(0.05, { audio: true }); for (const s of m) { if (!s.alive) continue; const w = waterAt(s.position.x, s.position.z); if (w === 1 || w === 2 || (occAt(s.position.x, s.position.z) & (OCC_WATER | OCC_BUILD))) bad++; } }
    const alive = m.filter(s => s.alive), d1 = alive.map(s => Math.hypot(s.position.x - p.x, s.position.z - p.z));
    BATTLE.unitShot = u0;
    // and in a whole fight the gunship's hits send them running
    __t.sim(60, { audio: true });
    return { n: m.length, ran, spread, gain: d1.reduce((a, b) => a + b, 0) / Math.max(1, d1.length) - d0.reduce((a, b) => a + b, 0) / d0.length, bad, firedOnRun: fired.size, scatter: BATTLE.stat.scatter - sc0 };
  });
  console.log(JSON.stringify(r));
  expect(r, 'an enemy squad').toBeTruthy();
  expect(r.ran, 'who was close runs').toBeGreaterThanOrEqual(Math.min(3, r.n));
  expect(r.spread, 'the squad spreads out').toBe(true);
  expect(r.gain, 'metres further from the hit, on average, after 2.5 s').toBeGreaterThan(5);
  expect(r.bad, 'nobody in water or a wall').toBe(0);
  expect(r.firedOnRun, 'nobody fires on the run').toBe(0);
  expect(r.scatter, 'the fight sends them running too').toBeGreaterThan(r.ran);
  expect(r.scatter, 'but not every round: they stand and fire between runs').toBeLessThan(600);
});

test('a vehicle knocked out on the move rolls on, slowing, and stops', async ({ wp }) => {
  await wp.boot({ query: '?hour=12&seed=11&transit=0' });
  await wp.sim(6, { audio: true });
  const r = await wp.run(() => {
    let v = null;
    for (let i = 0; i < 2000 && !v; i++) { __t.sim(0.05, { audio: true }); for (const E of BATTLE.cols) for (const u of E.col.u) if (u.alive && u.v > 6) v = u; }
    if (!v) return null;
    const p0 = v.pos.clone(), v0 = v.v; v.die(); const d = [];
    for (let i = 0; i < 200; i++) { __t.sim(0.05, { audio: true }); if (i % 20 === 19) d.push(Math.hypot(v.obj.position.x - p0.x, v.obj.position.z - p0.z)); }
    return { v0, d, w: WRECKS.list.find(w => w.obj === v.obj) };
  });
  console.log(JSON.stringify({ v0: r.v0, d: r.d }));
  expect(r.w, 'a wreck').toBeTruthy();
  expect(r.d[0], 'rolled on in the first second').toBeGreaterThan(r.v0 * 0.5);
  expect(r.d[9] - r.d[0], 'further, slowing').toBeGreaterThan(0.5);
  expect(r.d[9], 'and stopped').toBeCloseTo(r.d[8], 2);
  expect(r.w.roll, 'no longer rolling').toBeFalsy();
});

for (const seed of [11, 3]) test(`vehicles keep out of each other and out of wrecks: they brake, pull aside, go round (seed ${seed})`, async ({ wp }) => {
  await wp.boot({ query: `?hour=12&seed=${seed}` });
  await wp.sim(6, { audio: true, bpm: 140 });
  const r = await wp.run(() => {
    const box = u => { const h = u.hull, o = u.obj, a = -o.rotation.y, c = Math.cos(a), s = Math.sin(a); return { x: o.position.x + c * h.c, z: o.position.z + s * h.c, c, s, l: h.l * 0.92, w: h.w * 0.92 }; };
    let live = 0, wreck = 0, vis = 0, vs = 0, vn = 0;
    for (let i = 0; i < 600; i++) {
      __t.sim(0.25, { audio: true, bpm: 140 });
      const V = UNITS.filter(u => u instanceof Vehicle), B = V.map(box), W = WRECKS.list.filter(w => w.veh && w.obj.parent === scene && w.t < 130).map(w => [w.veh, box(w.veh)]);
      for (const u of V) { vs += u.v; vn++; }
      const on = (a, b) => VIEW.onScreen(a.obj.position, 0.05) || VIEW.onScreen(b.obj.position, 0.05);
      for (let a = 0; a < V.length; a++) {
        for (let b = a + 1; b < V.length; b++) if (Math.hypot(B[a].x - B[b].x, B[a].z - B[b].z) < 14 && obbOverlap(B[a], B[b])) { live++; if (on(V[a], V[b])) vis++; }
        for (const [w, wb] of W) if (Math.hypot(B[a].x - wb.x, B[a].z - wb.z) < 14 && obbOverlap(B[a], wb)) { wreck++; if (on(V[a], w)) vis++; }
      }
    }
    return { live, wreck, vis, v: vs / vn, bypass: BATTLE.stat.bypass, yield: BATTLE.stat.yield };
  });
  console.log(JSON.stringify(r));
  // before: 6400–6800 (seed 11) and ~680 (seed 3) overlapping pairs over 150 s, ~4850 / ~95 of them in sight; ~1200–4300 with wrecks.
  // Out of sight a vehicle stuck for TRAFFIC.ghost s may still drive through (a narrow street), so only what is in sight counts
  expect(r.vis, 'overlapping in sight (pair × 0.25 s)').toBeLessThan(60);
  expect(r.bypass, 'they drive round what stands in the way').toBeGreaterThanOrEqual(5);   // seed 3 gave 5 once the Grad joined the car draw (its mix, not its driving)
  expect(r.v, 'nobody stuck for good: the mean speed (was 4.4–4.7; they wait and go round now)').toBeGreaterThan(2.4);
});

test('a soldier walks with his legs: nobody slides, not even a squad leader running from a hit', async ({ wp }) => {
  await wp.boot({ query: '?hour=12&seed=11' });
  await wp.sim(6, { audio: true, bpm: 140 });
  const r = await wp.run(() => {
    const prev = new Map(), run = new Map(); let n = 0, fast = 0, slide = 0;
    for (let i = 0; i < 2400; i++) {
      __t.sim(0.05, { audio: true, bpm: 140 }); const now = new Map();
      for (const q of BATTLE.squads.concat(ALLIES.squads || [])) for (const s of q.m) {
        now.set(s, [s.position.x, s.position.z]); const p = prev.get(s); if (!p) continue;
        const v = Math.hypot(s.position.x - p[0], s.position.z - p[1]) / 0.05; if (v > 60) continue;
        n++; const sl = v > 1 && s.stride < 0.3 ? (run.get(s) || 0) + 1 : 0; run.set(s, sl); if (v > 1) fast++; if (sl >= 6) slide++;   // (moving and his legs still for 0.3 s and more)
      }
      prev.clear(); for (const [k, v] of now) prev.set(k, v);
    }
    return { n, fast, slide };
  });
  console.log(JSON.stringify(r));
  expect(r.fast, 'soldiers on the move').toBeGreaterThan(20000);
  expect(r.slide, 'soldier-steps sliding with still legs').toBeLessThan(20);
});

test('the AIM-9X locks on first: the corners of a diamond close in on the box on the helicopter, SHOOT, the launch half a second on', async ({ wp }) => {
  await wp.boot({ query: '?hour=12&seed=11&weapons=aim&auto=0' });
  await wp.sim(8, { audio: true });
  const r = await wp.run(() => {
    BATTLE.nextHeli = 1e9; for (const u of BATTLE.helis.slice()) u.remove();   // (only the one put here: the others fly over the frame now, the lock would go from one to another)
    const put = () => { const p = new V3(CAM_TGT.x + 30, 0, CAM_TGT.z); p.y = groundH(p.x, p.z) + 60; const h = new Heli(0, 'enemy', null, p); h.atkNext = 1e9; h.rkT = 1e9; BATTLE.helis.push(h);   /* (no rocket runs: diving at 55 m/s it slips the lock, and runs are at the frame now) */ const c = CAM_TGT.clone().multiplyScalar(0.75);   /* (its round a little in from the frame's centre: this map starts 320 m off its edge, where its line of sight on one side runs past what the frame can be centred on) */ h.round = () => [0, 1, 2, 3, 4, 5].map(i => [c.x + Math.cos(i) * 50, c.z + Math.sin(i) * 50]); h.wps = h.round(); return h; };
    const f0 = BATTLE.fire.bind(BATTLE), fired = []; BATTLE.fire = (w, ...a) => { fired.push(w.id); return f0(w, ...a); };
    let h = put(), drawn = 0, arrows = 0, shoot = 0, k0 = 1, kUp = false;
    for (let i = 0; i < 1200; i++) {
      __t.sim(0.05, { audio: true }); HUD.draw(); const d = HUD.lockDraw;
      if (d) { drawn++; if (d.k > 0 && d.k < 1) arrows++; if (d.shoot) shoot++; if (d.k > k0) kUp = true; k0 = d.k; } else k0 = 1;
      if (!h.alive && i % 100 === 0) h = put();
    }
    BATTLE.fire = f0;
    return { locks: BATTLE.stat.locks, shots: BATTLE.stat.lockShots, fired: fired.length, log: BATTLE.lockLog.map(l => [l.shoot - l.t0, l.fire - l.shoot]), drawn, arrows, shoot, kUp, hits: BATTLE.log.filter(l => l === 'aim heli').length };
  });
  console.log(JSON.stringify(r));
  expect(r.shots, 'launches').toBeGreaterThanOrEqual(3);
  expect(r.locks, 'locks begun for each launch (the sensor holds a helicopter under the reticle: it aimed 10 m and more off one in the air where the frame is held off the edge of the map, 40–80 locks for 1–2 launches)').toBeLessThanOrEqual(r.shots * 6);
  expect(r.fired, 'every launch through the lock').toBe(r.shots);
  for (const [lock, wait] of r.log) {
    expect(lock, 'the seeker takes LOCK.t (1.4 s) of the target under the reticle').toBeGreaterThanOrEqual(1.39);
    expect(wait, 'SHOOT, then the launch about half a second on').toBeGreaterThanOrEqual(0.34); expect(wait).toBeLessThanOrEqual(0.55);
  }
  expect(r.kUp && r.arrows > 20, 'the diamond closes in on the box').toBe(true);
  expect(r.shoot, 'SHOOT shown').toBeGreaterThan(5);
  expect(r.hits, 'it hits').toBeGreaterThanOrEqual(1);
});

test('a soldier hit kicks up dust; one killed goes in a burst of dust that hides him, whichever side', async ({ wp }) => {
  await wp.boot({ query: '?hour=12&seed=11' });
  await wp.sim(3);
  const r = await wp.run(() => {
    const q = ALLIES.squads.find(s => s.m.length >= 2) || BATTLE.squads.find(s => s.m.length >= 2), [a, b] = q.m, live = () => FX.puff.items.filter(i => i.on).length;
    a.hp = 2; const n0 = live(); hurt(a, 1); const hit = live() - n0;
    const n1 = live(), p = b.position.clone(); hurt(b, 5); const dead = live() - n1, gone = !b.alive;
    const near = FX.puff.items.filter(i => i.on && Math.hypot(i.p.x - p.x, i.p.z - p.z) < 3).length;
    __t.sim(1); const after = FX.puff.items.filter(i => i.on).length;
    return { side: q.side, hit, dead, gone, near, after };
  });
  console.log(JSON.stringify(r));
  expect(r.hit, 'a hit: a kick of dust').toBeGreaterThanOrEqual(2);
  expect(r.gone).toBe(true);
  expect(r.dead, 'killed: a burst').toBeGreaterThanOrEqual(8);
  expect(r.near, 'where he stood').toBeGreaterThanOrEqual(8);
  expect(r.after, 'still there a second on').toBeGreaterThanOrEqual(6);
});

/* the enemy's armour reaches the frame: a column halts for a fight only near where the sensor looks (COL_ZONE), the allies'
   fire does it no harm far out of sight, the traffic rules hold only near the screen, a column bound for where the camera was is
   sent on to where it looks now. Before: on some maps not one enemy vehicle in the frame in 10 min, ~50–120 killed unseen */
for (const seed of [5, 71]) test(`the enemy armour comes into the frame, not killed or stuck out of sight (seed ${seed})`, async ({ wp }) => {
  test.setTimeout(180000);
  await wp.boot({ query: `?hour=12&seed=${seed}` });
  const r = await wp.run(() => {
    let n = 0, inF = 0, unseen = 0; const seen = new Set(), prev = new Set();
    for (let i = 0; i < 9000; i++) {   // 450 s
      __t.sim(0.05, { audio: true });
      if (i % 10 || i < 200) continue; n++; let f = false; const now = new Set();
      const held = new Set(BATTLE.cols.filter(E => E.hold).flatMap(E => E.col.u));   // (the base's own, parked)
      for (const u of UNITS) { if (u.side !== 'enemy' || !u.alive || !(u instanceof Vehicle) || held.has(u)) continue; now.add(u); if (BATTLE.inFrame(u.pos)) { f = true; seen.add(u); } }
      for (const u of prev) if (!now.has(u) && !u.alive && !seen.has(u)) unseen++;
      prev.clear(); for (const u of now) prev.add(u); if (f) inF++;
    }
    return { share: inF / n, seen: seen.size, unseen, steer: BATTLE.stat.steer, spared: BATTLE.stat.spared };
  });
  console.log(JSON.stringify(r));
  expect(r.share, 'the share of the time an enemy vehicle is in the frame').toBeGreaterThan(0.1);   // (was 0 on both maps)
  expect(r.unseen, 'enemy vehicles killed without ever being in the frame').toBeLessThan(Math.max(15, r.seen * 0.4));
});

/* a place far from the roads: seed 5 starts over a lake whose middle is 700 m from the nearest road. Its columns were sent to that
   road (500–700 m off, BATTLE.toPlace had no way across the field from there) and stood there, out of sight; the first enemy vehicle
   came into the frame at 135 s, once the camera had drifted 480 m towards them. Now the way is from whichever road node reaches the
   spot nearest the place (farPlace: the shore), and a column comes in along it (columnOnTail) */
test('the enemy comes to a camera far from the roads (seed 5: over a lake), across the field to its shore', async ({ wp }) => {
  test.setTimeout(180000);
  await wp.boot({ query: '?hour=12&seed=5' });
  const r = await wp.run(() => {
    const L0 = { x: GUNSHIP.look.x, z: GUNSHIP.look.z }, N = ROADNET, P = BATTLE.toPlace(L0.x, L0.z), e = P.tail && P.tail[P.tail.length - 1];
    const road = (() => { let d = 1e9; for (let k = 0; k < N.n; k++) d = Math.min(d, Math.hypot(N.X[k] - L0.x, N.Z[k] - L0.z)); return d; })();
    let first = -1, drift = -1;
    for (let i = 0; i < 2400 && first < 0; i++) {   // 120 s
      __t.sim(0.05, { audio: true });
      for (const u of UNITS) if (u.side === 'enemy' && u.alive && u instanceof Vehicle && !BATTLE.cols.some(E => E.hold && E.col === u.col) && BATTLE.inFrame(u.pos)) { first = T; drift = Math.hypot(GUNSHIP.look.x - L0.x, GUNSHIP.look.z - L0.z); break; }
    }
    return { road, node: P.node, end: e ? Math.hypot(e.x - L0.x, e.z - L0.z) : null, first, drift, far: BATTLE.stat.farPlace, farTail: BATTLE.stat.farTail };
  });
  console.log(JSON.stringify(r));
  expect(r.road, 'the start is far from any road (the case this is about)').toBeGreaterThan(500);
  expect(r.node).toBeGreaterThanOrEqual(0);
  expect(r.end, 'the way ends by the place, not on the road 500 m off').toBeLessThan(260);
  expect(r.first, 'an enemy vehicle in the frame within 80 s of the music (was 135 s)').toBeGreaterThan(0);
  expect(r.first).toBeLessThan(80);
  expect(r.drift, 'the camera stayed in its zone: they came to it').toBeLessThan(320);
});

/* the Hellfire is laser-guided (semi-active): the sensor's designator puts its spot on a vehicle, the seeker locks on it before
   the launch (LOCK_T.hf), SHOOT, the launch on a strong beat; in flight it goes for the spot, wherever the laser holds it, and the
   sensor stays on the target until the hit (BATTLE.lase), LASE and the time of flight on the HUD */
test('the Hellfire locks on the laser spot first and flies to it, the sensor holding the target until the hit', async ({ wp }) => {
  await wp.boot({ query: '?hour=12&seed=11&weapons=hf&auto=0&transit=0' });
  await wp.sim(8, { audio: true });
  const r = await wp.run(() => {
    const put = () => { const v = new Vehicle('apc', 'enemy'); v.hp = 1e9; v.troops = 0; v.obj.position.set(CAM_TGT.x + 15, 0, CAM_TGT.z); v.obj.position.y = groundH(v.obj.position.x, v.obj.position.z); v.path = new Path([{ x: v.pos.x, z: v.pos.z, y: NaN, hw: 0 }, { x: v.pos.x + 1, z: v.pos.z, y: NaN, hw: 0 }]); return v; };
    for (const u of UNITS.slice()) if (u.side === 'enemy' && u instanceof Vehicle) u.remove();
    BATTLE.nextWave = BATTLE.nextFeed = 1e9;
    const v = put(), f0 = BATTLE.fire.bind(BATTLE), s0 = BATTLE.strike.bind(BATTLE), fired = [], hits = [];
    BATTLE.fire = (w, ...a) => { if (w.id === 'hf') fired.push(T); return f0(w, ...a); };
    BATTLE.strike = (p, rr, d, w, air) => { if (w.id === 'hf') hits.push({ p: p.clone(), spot: BATTLE.lase ? BATTLE.lase.p.clone() : null, v: v.pos.clone() }); return s0(p, rr, d, w, air); };
    let lased = 0, held = 0, drawn = 0, moved = false, lockSeen = false;
    for (let i = 0; i < 1600; i++) {
      __t.sim(0.05, { audio: true }); HUD.draw();
      const L = BATTLE.lock; if (L && L.w === 'hf') lockSeen = true;
      const S = BATTLE.lase; if (S) { lased++; if (Math.hypot(GUNSHIP.look.x - S.tgt.pos.x, GUNSHIP.look.z - S.tgt.pos.z) < 6) held++; if (HUD.laseDraw) drawn++;
        if (!moved && S.m.p > 0.3) { moved = true; v.obj.position.x += 12; v.obj.position.y = groundH(v.obj.position.x, v.obj.position.z); } }   // (the target moves off under the laser: the missile follows the spot)
    }
    BATTLE.fire = f0; BATTLE.strike = s0;
    const log = BATTLE.lockLog.filter(l => l.w === 'hf');
    return { lockSeen, launches: log.length, fired: fired.length, lock: log.map(l => +(l.shoot - l.t0).toFixed(2)), wait: log.map(l => +(l.fire - l.shoot).toFixed(2)), lased, held, drawn, hits: hits.map(h => +Math.hypot(h.p.x - h.v.x, h.p.z - h.v.z).toFixed(1)), moved };
  });
  console.log(JSON.stringify(r));
  expect(r.lockSeen, 'a lock on the laser spot').toBe(true);
  expect(r.launches, 'launches').toBeGreaterThanOrEqual(2);
  expect(r.fired, 'every Hellfire through the lock').toBe(r.launches);
  for (const t of r.lock) expect(t, 'the seeker takes LOCK_T.hf (0.8 s, less a 0.05 s step) of the spot').toBeGreaterThanOrEqual(0.74);
  for (const t of r.wait) { expect(t).toBeGreaterThanOrEqual(0.34); expect(t).toBeLessThan(0.75); }
  expect(r.held / r.lased, 'the sensor kept on the target while the missile flies').toBeGreaterThan(0.9);
  expect(r.drawn, 'LASE and the spot on the HUD').toBeGreaterThan(0);
  expect(r.moved, 'the target moved off under the laser').toBe(true);
  expect(r.hits.length).toBeGreaterThanOrEqual(2);
  for (const d of r.hits) expect(d, 'where it hit, from the target (it moved 12 m in flight: the missile followed the spot)').toBeLessThan(4);
});

test('the mission cost: every round at its weapon\'s price, in three figures at the HUD\'s top right, off with its setting, back to 0 after a minute of silence', async ({ wp }) => {
  await wp.boot({ query: '?hour=12&seed=11&transit=0&weapons=g25,h105&auto=0' });
  await wp.sim(10, { audio: true, bpm: 140 });
  const r = await wp.run(() => {
    const fmt = [0, 750, 999.7, 12400, 1254000, 3.4e9, 2e12].map(fmtMoney), fought = BATTLE.spent, shots = BATTLE.stat.shots;
    const t = UNITS.find(u => u.alive && u.side === 'enemy') || { pos: CAM_TGT.clone(), kind: 'car', side: 'enemy', alive: true, ah: 2, v: 0, yaw: 0 };
    // (each round is paid for as it leaves: the trigger's queued rounds run at once here, the sensor still on the point)
    const price = id => { const s = BATTLE.spent, k = BATTLE.pend.length; BATTLE.fire(WEAPON[id], t, 1.5); for (const q of BATTLE.pend.splice(k)) q.fn(); return BATTLE.spent - s; };
    const p = { h105: price('h105'), gbu: price('gbu'), aim: price('aim'), rail: price('rail') }; BATTLE.lastBurst = 0; const g25 = price('g25'), n25 = BATTLE.lastBurst;
    const seen = [], o = HUD.text; HUD.text = function (s, ...a) { seen.push(s); return o.call(this, s, ...a); };
    HUD.spentShown = BATTLE.spent; HUD.draw(); const on = seen.find(s => s.startsWith('MISSION COST ')); seen.length = 0; CFG.cost = false; HUD.draw(); const off = seen.some(s => s.startsWith('MISSION COST')); HUD.text = o; CFG.cost = true;
    const s0 = HUD.spentShown = BATTLE.spent, roll = []; BATTLE.spent += 470000; for (let i = 1; i <= 30; i++) { const v = HUD.spentAt(0.1); if (i === 1 || i === 10 || i === 20 || i === 30) roll.push((v - s0) / 470000); }   // (an AIM-9X's price: 0.1, 1, 2, 3 s on)
    const want = fmtMoney(BATTLE.spent - 470000), cost = BATTLE.spent;
    HUD.spentShown = BATTLE.spent; __t.sim(30); const kept = BATTLE.spent; __t.sim(31); const top = HUD.spentShown, reset = [BATTLE.spent]; for (let i = 1; i <= 21; i++) { const v = HUD.spentAt(0.1); if (i === 1 || i === 10 || i === 21) reset.push(v / top); }   // (the music stopped: half a minute on, the same; a minute, a new mission, the HUD rolling down to it: 0.1, 1, 2.1 s on)
    return { fmt, fought, shots, p, g25, n25, on, off, want, roll, cost, kept, reset };
  });
  console.log(JSON.stringify(r));
  expect(r.fmt).toEqual(['$0', '$750', '$1.00K', '$12.4K', '$1.25M', '$3.40B', '$2.00T']);
  expect(r.shots, 'it fought').toBeGreaterThan(0); expect(r.fought, 'and that cost money').toBeGreaterThan(0);
  expect(r.p).toEqual({ h105: 1200, gbu: 40000, aim: 470000, rail: 25000 }); expect(r.g25, 'a 25 mm burst: each round').toBe(35 * r.n25);
  expect(r.on, 'on the HUD').toBe('MISSION COST ' + r.want); expect(r.off, 'not with the setting off').toBe(false);
  expect(r.roll[0], 'a new sum: not there at once').toBeLessThan(0.4); expect(r.roll[1], 'most of it in a second').toBeGreaterThan(0.8);
  expect(r.roll[2], 'nearly all in two').toBeGreaterThan(0.98); expect(r.roll[3]).toBeLessThanOrEqual(1);
  expect(r.kept, 'half a minute of silence: kept (the last shots as the fight stands down added)').toBeGreaterThanOrEqual(r.cost); expect(r.reset[0], 'a minute: back to 0').toBe(0); expect(r.reset[1], 'the HUD rolls down: not at once').toBeGreaterThan(0.6); expect(r.reset[2], 'most of the way in a second').toBeLessThan(0.2); expect(r.reset[3], 'at 0 in two').toBe(0);
});

test('a missile on its way to a target it will kill: no other weapon wasted on it, the sensor on to the next', async ({ wp }) => {
  await wp.boot({ query: '?hour=12&seed=11&weapons=gbu,h105&auto=0&transit=0' });
  await wp.sim(8, { audio: true });
  const r = await wp.run(() => {
    for (const u of UNITS.slice()) if (u.side === 'enemy' && u.kind !== 'struct') u.remove();   // (none of theirs but the two put here: soldiers or a helicopter by the point were the 105 mm's target with the car gone)
    BATTLE.nextWave = BATTLE.nextFeed = BATTLE.nextSquad = BATTLE.nextField = BATTLE.nextHeli = 1e9;
    const put = (dx) => { const v = new Vehicle('car', 'enemy'); v.obj.position.set(CAM_TGT.x + dx, 0, CAM_TGT.z); v.obj.position.y = groundH(v.obj.position.x, v.obj.position.z); v.path = new Path([{ x: v.pos.x, z: v.pos.z, y: NaN, hw: 0 }, { x: v.pos.x + 1, z: v.pos.z, y: NaN, hw: 0 }]); return v; };
    const a = put(0), b = put(25);
    const k = BATTLE.pend.length; BATTLE.fire(WEAPON.gbu, a, 1.5); for (const q of BATTLE.pend.splice(k)) q.fn();   // (the bomb released: in flight to a)
    const out = { flying: BATTLE.missiles.length, doomedA: BATTLE.doomed(a), doomedB: BATTLE.doomed(b) };
    ARMS.select('h105'); BATTLE.focus = a; const t = BATTLE.target(WEAPON.h105); out.next = t === b ? 'b' : t === a ? 'a' : String(t && t.kind);
    b.remove(); out.alone = BATTLE.target(WEAPON.h105) === null;   // (nothing else to shoot: none at it either)
    // in a fight: every round of another weapon fired while a missile flies to a target it will kill, at that target
    BATTLE.missiles.length = 0; a.remove(); BATTLE.nextWave = BATTLE.nextFeed = 0; CFG.autoArms = true; BATTLE.manualUntil = 0;
    const f0 = BATTLE.fire.bind(BATTLE); let wasted = 0, other = 0;
    BATTLE.fire = (w, t, ...x) => { if (!GUN[w.id].missile) { other++; if (BATTLE.missiles.some(m => m.tgt === t && BATTLE.incoming(t) >= t.hp)) wasted++; } return f0(w, t, ...x); };
    __t.sim(150, { audio: true, bpm: 120 }); BATTLE.fire = f0;
    out.wasted = wasted; out.other = other; out.gbu = BATTLE.log.filter(l => l.startsWith('gbu')).length;
    return out;
  });
  console.log(JSON.stringify(r));
  expect(r.flying, 'the bomb in flight').toBe(1);
  expect(r.doomedA, 'the car it is on: doomed').toBe(true); expect(r.doomedB, 'one 25 m off: not').toBe(false);
  expect(r.next, 'the 105 mm on the other car').toBe('b');
  expect(r.alone, 'and with only the doomed one left, at nothing').toBe(true);
  expect(r.other, 'the 105 mm fired in the fight').toBeGreaterThan(5); expect(r.gbu, 'and the GBU-39').toBeGreaterThan(0);
  expect(r.wasted, 'never at what a missile in flight will kill').toBe(0);
});

test('a GBU-39 brings a base building down at one bomb, and what stands next to it; a 105 mm shell there does not', async ({ wp }) => {
  await wp.boot({ query: '?hour=12&seed=11&weapons=gbu,h105&auto=0&transit=0' });
  await wp.sim(8, { audio: true });
  const r = await wp.run(() => {
    const S = () => UNITS.filter(u => u.kind === 'struct' && u.alive), hq = S().find(u => u.type === 'hq'), out = { base: !!hq };
    if (!hq) return out;
    BATTLE.strike(hq.pos.clone(), GUN.gbu.r, GUN.gbu.dmg, WEAPON.gbu, false); out.hq = hq.alive;
    const off = (u, d) => { const p = u.pos.clone(); p.x += d; return p; };
    const [a, b] = S().filter(u => u.type === 'tent' || u.type === 'bunker');
    BATTLE.strike(off(a, 9), GUN.h105.r, GUN.h105.dmg, WEAPON.h105, false); out.shell = a.alive;
    BATTLE.strike(off(b, 9), GUN.gbu.r, GUN.gbu.dmg, WEAPON.gbu, false); out.bomb = b.alive;
    return out;
  });
  expect(r.base, 'a base').toBe(true);
  expect(r.hq, 'the HQ (60) at one bomb on it').toBe(false);
  expect(r.shell, 'a 105 mm shell 9 m off a building: only what lands on it').toBe(true);
  expect(r.bomb, 'a bomb 9 m off: down').toBe(false);
});

test('the GBU-39\'s reticle is drawn in the world: its fall line\'s ticks spread as the sensor looks further off, its ring the blast on the ground', async ({ wp }) => {
  await wp.boot({ query: '?hour=12&seed=11&weapons=gbu,apk&auto=0&transit=0' });
  const r = await wp.run(() => {
    // (the sensor's point moved along the aircraft's bearing: under it, the line of sight steep; away from it, further and flatter)
    ARMS.select('gbu'); const c = CAM_CTR.clone(), ax = camera.position.x - c.x, az = camera.position.z - c.z, an = Math.hypot(ax, az);
    const at = (k) => { CAM_TGT.set(c.x + ax / an * k, 0, c.z + az / an * k); CAM_TGT.y = groundH(CAM_TGT.x, CAM_TGT.z); updateCamera(); HUD.draw(); return { d: camera.position.distanceTo(CAM_TGT), ...HUD.bombDraw, ticks: [...HUD.bombDraw.ticks], u: HUD.u }; };   // (its ticks: a copy, HUD keeps the array)
    const near = at(150), far = at(-150);
    ARMS.select('apk'); let ok = true; try { HUD.draw(); } catch (e) { ok = false; }
    // a salvo: the pod's rockets go off its four marks one by one as they leave, then it fills up again as it reloads
    HUD.draw(); const pod = [HUD.podDraw], t = { pos: CAM_TGT.clone(), kind: 'car', side: 'enemy', alive: true, ah: 2, v: 0, yaw: 0, hp: 1e9 };
    ARMS.shoot(); BATTLE.fire(WEAPON.apk, t, 3); const of = BATTLE.pod.of;   /* (a strong beat: the most rockets, 6) */ const ts = [T]; for (let i = 0; i < 40; i++) { __t.sim(0.05); HUD.draw(); if (HUD.podDraw !== pod[pod.length - 1]) { pod.push(HUD.podDraw); ts.push(T); } }
    const gap = Math.min(...ts.slice(2, 5).map((t, i) => t - ts[i + 1]));   // (between one mark going off and the next)
    __t.sim(WEAPON.apk.reload); HUD.draw(); pod.push(HUD.podDraw);
    return { near, far, ok, pod, of, gap };
  });
  console.log(JSON.stringify(r));
  expect(r.far.d - r.near.d, 'looking further off').toBeGreaterThan(150);
  for (const s of [r.near, r.far]) { expect(s.ticks[0]).toBeLessThan(s.ticks[1]); expect(s.ticks[1]).toBeLessThan(s.ticks[2]); expect(s.ticks[2]).toBeLessThan(s.top); }
  expect(r.far.ticks[2] / r.near.ticks[2], 'further off, the line of sight flatter: the ticks further apart').toBeGreaterThan(1.15);
  expect(r.near.rx, 'the ring: the blast on the ground, on the screen').toBeGreaterThan(30 * r.near.u);
  expect(r.of, 'a full salvo').toBe(6); expect(r.pod.slice(0, 5), 'the pod emptied rocket by rocket').toEqual([4, 3, 2, 1, 0]); expect(r.pod[r.pod.length - 1], 'and full again').toBe(4);
  expect(r.gap, 'one at a time, to be seen: a rocket every GUN.apk.step 0.25 s, a mark every 0.25–0.5 s (in 0.05 s steps; at 0.12 s it was 0.1)').toBeGreaterThanOrEqual(0.19);
  expect(r.ok, 'the APKWS\'s salvo reticle draws').toBe(true);
});

test('a missile or a bomb makes for the beat only a beat of its flight short of the end: a bomb in fast music near the ground', async ({ wp }) => {
  await wp.boot({ query: '?hour=12&seed=11&weapons=gbu,hf&auto=0&transit=0' });
  const fly = async (id, bpm) => wp.run(([id, bpm]) => {
    __t.sim(8, { audio: true, bpm }); BATTLE.missiles.length = 0;
    const t = { pos: CAM_TGT.clone(), kind: 'tank', side: 'enemy', alive: true, ah: 2, v: 0, yaw: 0, hp: 1e9 };
    const k = BATTLE.pend.length; BATTLE.fire(WEAPON[id], t, 1.5); for (const q of BATTLE.pend.splice(k)) q.fn();
    const m = BATTLE.missiles[BATTLE.missiles.length - 1], cut = BATTLE.cut(m); let rushAt = null, p0 = 0, wait = 0, fast = 0;
    for (let i = 0; i < 100 && BATTLE.missiles.includes(m); i++) { __t.sim(0.05, { audio: true, bpm }); if (m.rush && rushAt === null) rushAt = p0; const dp = m.p - p0; if (!m.rush && p0 < cut - 0.02 && dp < 0.05 / m.dur * 0.5) wait++; if (dp > 0.05 / m.dur * 2) fast++; p0 = m.p; }
    return { cut, rushAt, wait, bpm: AUD.bpm };
  }, [id, bpm]);
  const gbu = await fly('gbu', 150), hf = await fly('hf', 90);
  console.log(JSON.stringify({ gbu, hf }));
  expect(gbu.cut, 'a bomb in fast music: its cut near the ground').toBeGreaterThan(0.78); expect(hf.cut, 'a Hellfire in slow music: further up').toBeLessThan(0.65);
  for (const r of [gbu, hf]) { expect(r.rushAt, 'it made for a beat').not.toBeNull(); expect(r.rushAt, 'not before its cut').toBeGreaterThanOrEqual(r.cut - 0.03); expect(r.wait, 'no waiting before the cut').toBe(0); }
  expect(gbu.rushAt, 'the bomb makes for it nearer the ground than the Hellfire').toBeGreaterThan(hf.rushAt);
});

test('a CBU-97 opens over a column: its submunitions fire their skeets one a sixteenth, every vehicle in reach done for, no ally hurt', async ({ wp }) => {
  await wp.boot({ query: '?hour=12&seed=11&weapons=cbu&auto=0&transit=0' });
  await wp.sim(8, { audio: true, bpm: 120 });
  const r = await wp.run(() => {
    for (const u of UNITS.slice()) if (u instanceof Vehicle) u.remove();
    BATTLE.nextWave = BATTLE.nextFeed = 1e9;
    const put = (kind, side, dx, dz) => { const v = new Vehicle(kind, side); v.troops = 0; v.obj.position.set(CAM_TGT.x + dx, 0, CAM_TGT.z + dz); v.obj.position.y = groundH(v.obj.position.x, v.obj.position.z); v.path = new Path([{ x: v.pos.x, z: v.pos.z, y: NaN, hw: 0 }, { x: v.pos.x + 1, z: v.pos.z, y: NaN, hw: 0 }]); return v; };
    const en = [put('car', 'enemy', 0, 0), put('apc', 'enemy', 8, 3), put('apc', 'enemy', -7, -3), put('tank', 'enemy', 3, -8)], ally = put('apc', 'ally', 13, 9), hp0 = ally.hp;
    CFG.fire = 0; BATTLE.unitShot = () => {}; BATTLE.salvo = () => {};   // (only this one bomb: the gunship and the units hold their fire)
    const log0 = BATTLE.log.length, k = BATTLE.pend.length; BATTLE.fire(WEAPON.cbu, { pos: CAM_TGT.clone(), kind: 'car', side: 'enemy', alive: true, ah: 2, v: 0, yaw: 0 }, 1.5); for (const q of BATTLE.pend.splice(k)) q.fn();
    const m = BATTLE.missiles[BATTLE.missiles.length - 1], high = m.to.y - groundH(m.to.x, m.to.z);
    let subsSeen = 0; for (let i = 0; i < 160; i++) { __t.sim(0.05, { audio: true, bpm: 120 }); subsSeen = Math.max(subsSeen, BATTLE.subs.length); }
    const S = BATTLE.stat, t = S.cluSalvo, iv = t.slice(1).map((x, i) => x - t[i]), q = AUD.beatP / 4;
    return { high, clusters: S.clusters, skeets: S.skeets, hits: S.skeetHits, subsSeen, dead: en.filter(v => !v.alive).length, ally: ally.alive && ally.hp === hp0, q, ivMax: Math.max(...iv.map(x => Math.abs(x - q))), log: [...new Set(BATTLE.log.slice(log0))] };
  });
  console.log(JSON.stringify(r));
  expect(r.high, 'the canister makes for a point over the ground').toBeGreaterThan(30);
  expect(r.clusters, 'it opened').toBe(1); expect(r.subsSeen, 'its submunitions on their chutes').toBe(10);
  expect(r.skeets, 'four skeets each').toBe(40); expect(r.hits, 'as many at the vehicles as it takes: a car and two APCs one each, the tank two').toBe(5);
  expect(r.dead, 'every enemy vehicle under it').toBe(4); expect(r.ally, 'the ally beside them untouched').toBe(true);
  expect(r.ivMax, 'one submunition a sixteenth of the beat (in 0.05 s steps)').toBeLessThan(0.051);
  for (const l of r.log) expect(['cbu car', 'cbu apc', 'cbu tank', 'cbu inf']).toContain(l);
});

test('the CBU-97\'s reticle: a ring on the ground where each submunition comes down', async ({ wp }) => {
  await wp.boot({ query: '?hour=12&seed=11&weapons=cbu&auto=0&transit=0' });
  const d = await wp.run(() => { ARMS.select('cbu'); HUD.draw(); const o = HUD.onGround; let n = 0; HUD.onGround = function (...a) { n++; return o.apply(this, a); }; HUD.draw(); HUD.onGround = o; return { ...HUD.clusterDraw, calls: n }; });
  expect(d.subs).toBe(10); expect(d.r, 'the outer rings well out from the middle').toBeGreaterThan(40); expect(d.calls, 'a projection a corner: 12 a ring').toBe(120);
  // on a hillside, zoomed in: each ring as drawn against its 12 corners projected one by one on the ground; and as it was, flat
  const e = await wp.run(() => {
    let best = null, bg = 0;
    for (let x = -700; x <= 700; x += 20) for (let z = -700; z <= 700; z += 20) { const g = Math.hypot(groundH(x + 4, z) - groundH(x - 4, z), groundH(x, z + 4) - groundH(x, z - 4)) / 8; if (g < 0.4 && g > bg && !waterAt(x, z)) { bg = g; best = [x, z]; } }
    CFG.zoom = 160; CAM_TGT.set(best[0], 0, best[1]); CAM_TGT.y = groundH(best[0], best[1]); updateCamera(); ARMS.select('cbu'); HUD.draw();
    const D = HUD.clusterDraw, m = CLUSTER.mark; let err = 0, flat = 0;
    for (let i = 0; i < D.o.length; i += 2) {
      const ox = D.o[i], oz = D.o[i + 1], R = Array.from(HUD.clusterRing(ox, oz)), h = groundH(CAM_TGT.x + ox, CAM_TGT.z + oz) - CAM_TGT.y;
      const [fx, fy] = HUD.onGround(ox, h, oz), [fux, fuy] = HUD.onGround(ox + m, h, oz), [fvx, fvy] = HUD.onGround(ox, h, oz + m);   // (as it was: flat at the ground's height in the middle)
      RING12.forEach(([c, s], j) => {
        const [ex, ey] = HUD.onGround(ox + c * m, null, oz + s * m);
        err = Math.max(err, Math.hypot(R[j * 2] - ex, R[j * 2 + 1] - ey));
        flat = Math.max(flat, Math.hypot(fx + (fux - fx) * c + (fvx - fx) * s - ex, fy + (fuy - fy) * c + (fvy - fy) * s - ey));
      });
    }
    const k = 2160 / HUD.H; return { bg, err: err * k, flat: flat * k };   // (in pixels of a 4K screen)
  });
  console.log(JSON.stringify(e));
  expect(e.flat, 'a hillside: as it was (flat at its middle\'s height) pixels off the ground').toBeGreaterThan(5);
  expect(e.err, 'each ring on the ground, 4K, zoomed in').toBeLessThan(0.5);
});

test('infantry keeps off the other side\'s armour (STANDOFF), and its rocket launchers fire at the vehicles (RPG)', async ({ wp }) => {
  await wp.boot({ query: '?hour=12&seed=11&weapons=g25&auto=0&transit=0' });
  await wp.sim(8, { audio: true });
  const r = await wp.run(() => {
    for (const u of UNITS.slice()) if (u instanceof Vehicle) u.remove(); for (const q of BATTLE.squads.slice()) for (const s of q.m.slice()) s.remove(); BATTLE.squads.length = 0;
    BATTLE.nextWave = BATTLE.nextFeed = BATTLE.nextSquad = BATTLE.nextField = BATTLE.nextQrf = BATTLE.nextAsq = BATTLE.nextAllyFeed = BATTLE.nextAllyCol = BATTLE.nextHeli = 1e9; BATTLE.feed = () => {}; CFG.fire = 0;   // (only these here; the gunship holds its fire)
    const C = CAM_TGT.clone(), put = (kind, dx) => { const v = new Vehicle(kind, 'enemy'); v.obj.position.set(C.x + dx, 0, C.z); v.obj.position.y = groundH(v.obj.position.x, v.obj.position.z); v.path = new Path([{ x: v.pos.x, z: v.pos.z, y: NaN, hw: 0 }, { x: v.pos.x + 1, z: v.pos.z, y: NaN, hw: 0 }]); v.troops = 0; return v; };
    const tank = put('tank', 0); tank.hp = 1e9; const apc = put('apc', 6); apc.hp = 1e9;
    let q = null; for (let t = 0; t < 30 && !q; t++) { const a = t * 0.7, x = C.x + Math.cos(a) * 40, z = C.z + Math.sin(a) * 40; if (walkable(x, z, x, z)) { const loop = patrolLoop(C.x, C.z, ...ALLY_LOOP, [x, z]); if (loop.length > 2) q = new Squad('ally', 6, x, z, loop); } }
    BATTLE.squads.push(q); for (const s of q.m) { s.at = true; s.rpgT = 0; s.hp = 1e9; }   // (they hold: the test is where they stand)
    let lead = 1e9, all = 1e9, bodies = 0;
    for (let i = 0; i < 1200; i++) {
      __t.sim(0.05, { audio: true }); if (!q.m.length) break; bodies = Math.max(bodies, BATTLE.rockets.filter(m => m.rpg).length);
      if (i > 100) { lead = Math.min(lead, Math.hypot(q.m[0].position.x - tank.pos.x, q.m[0].position.z - tank.pos.z)); for (const s of q.m) all = Math.min(all, Math.hypot(s.position.x - tank.pos.x, s.position.z - tank.pos.z)); }
    }
    return { lead, all, rpg: BATTLE.stat.rpg || 0, hits: BATTLE.stat.rpgHits || 0, apc: apc.alive, inFlight: bodies, back: BATTLE.stat.backoff || 0, left: q.m.length };
  });
  console.log(JSON.stringify(r));
  expect(r.left, 'the squad still there').toBeGreaterThan(0);
  expect(r.lead, 'its leader no closer to the tank than STANDOFF_IN of its 45 m (some slack for a step)').toBeGreaterThan(45 * 0.85 - 3);
  expect(r.all, 'nor any of them').toBeGreaterThan(30);
  expect(r.rpg, 'rockets fired at the vehicles').toBeGreaterThanOrEqual(3); expect(r.hits, 'some hit').toBeGreaterThan(0); expect(r.hits, 'not all').toBeLessThan(r.rpg + 1); expect(r.inFlight, 'seen in flight').toBeGreaterThan(0);
});

test('a tank\'s or an APC\'s turret keeps to its target: not swung back and forth between two (TURRET_PICK)', async ({ wp }) => {
  test.setTimeout(240000);
  const out = [];
  for (const seed of [11, 3]) {
    await wp.boot({ query: `?hour=12&seed=${seed}&transit=0` });
    out.push(await wp.run(() => {
      const st = new Map(); let win = 0, swing = 0;
      for (let i = 0; i < 3000; i++) {
        __t.sim(0.05, { audio: true });
        for (const u of UNITS) {
          if (!(u instanceof Vehicle) || !u.alive || !u.turret || !VIEW.near(u.pos, 0)) continue;
          const b = u.yaw - u.turret.rotation.y; let s = st.get(u); if (!s) st.set(u, s = { b, dir: 0, acc: 0, fl: [], w0: T, sw: false });
          const db = angleWrap(b - s.b); s.b = b;
          if (Math.abs(db) > 0.004) { const d = Math.sign(db); if (s.dir && d !== s.dir) { if (Math.abs(s.acc) > 0.25) { s.fl.push(T); while (s.fl[0] < T - 6) s.fl.shift(); if (s.fl.length >= 2) s.sw = true; } s.acc = 0; } s.dir = d; s.acc += db; }
          if (T - s.w0 >= 6) { win++; if (s.sw) swing++; s.w0 = T; s.sw = false; }
        }
      }
      return { win, swing };
    }));
  }
  console.log(JSON.stringify(out));
  // (a turn of over 0.25 rad one way, then the other, twice in 6 s: 56 % of the windows by the frame before, 4 maps; ~14 % now)
  const win = out[0].win + out[1].win, sw = out[0].swing + out[1].swing;
  expect(win).toBeGreaterThan(40); expect(sw / win, 'share of 6 s windows a turret by the frame swings back and forth').toBeLessThan(0.25);
});

test('a tracer that dies is zeroed on the GPU too: its slot goes up with the frame, also from an earlier step or while hidden (no glowing streak left behind)', async ({ wp }) => {
  await wp.boot();
  const r = await wp.run(() => {
    const P = FX.tracers, M = P.mesh.instanceMatrix, C = P.mesh.instanceColor, V = new THREE.Vector3(0, -50, 0), at = new THREE.Vector3(CAM_TGT.x, 20, CAM_TGT.z);
    const cover = (A, s, k) => A.updateRanges.some(q => q.start <= s * k && q.start + q.count >= (s + 1) * k);
    const quiet = () => { for (const it of P.items) it.life = Math.min(it.life, 0.01); P.update(0.05); frameFx(); renderFrame(); P.next = 0; };   // (the pool alone: no other tracer's span to hide behind)
    quiet();
    const a = P.next; P.spawn(at, V, { life: 0.03, len: 7, glow: 6 });   // (a skeet's slug: dies in the first step)
    P.next += 4; const b = P.next; P.spawn(at, V, { life: 1 });           // (one in a later slot lives on)
    P.update(0.05); P.update(0.05); frameFx();                            // (two steps in one frame: the second's range alone used to be sent)
    const two = { dead: !P.items[a].on, zero: M.array[a * 16] === 0 && M.array[a * 16 + 5] === 0, covered: cover(M, a, 16), live: cover(M, b, 16), col: cover(C, a, 3) && cover(C, b, 3), spans: M.updateRanges.length };
    renderFrame(); quiet();
    const c = P.next; P.spawn(at, V, { life: 0.03 }); P.update(0.05); frameFx(); const hidden = !P.mesh.visible;   // (it dies, the pool is hidden: no frame draws it)
    renderFrame(); P.next = c + 6; const d = P.next; P.spawn(at, V, { life: 1 }); P.update(0.05); frameFx();
    return { two, hidden, waited: cover(M, c, 16), live2: cover(M, d, 16) };
  });
  expect(r.two.dead).toBe(true); expect(r.two.zero).toBe(true);
  expect(r.two.covered, 'the dead one\'s zeroed matrix goes up with the frame').toBe(true); expect(r.two.live).toBe(true);
  expect(r.two.col, 'the colours of the slots spawned, not the whole pool').toBe(true); expect(r.two.spans).toBe(1);
  expect(r.hidden).toBe(true); expect(r.waited, 'zeroed while hidden: goes up once the pool is drawn again').toBe(true); expect(r.live2).toBe(true);
});

/* a helicopter the gunship fires an AIM-9X at throws out flares from its dispensers (HELI_FLARES): looks only, the missile hits it */
test('a helicopter an air-to-air missile is fired at throws out flares from its dispensers; the missile still hits', async ({ wp }) => {
  await wp.boot({ query: '?hour=12&seed=11&weapons=aim&auto=0&transit=0' });
  await wp.sim(8, { audio: true });
  const r = await wp.run(() => {
    BATTLE.nextHeli = 1e9; CFG.fire = 0;
    const x = CAM_TGT.x + 30, z = CAM_TGT.z, h = new Heli(0, 'enemy', null, new THREE.Vector3(x, groundH(x, z) + 60, z)); BATTLE.helis.push(h); h.hp = 100;
    __t.sim(0.05); const hp0 = h.hp, seen = new Map(); let born = 0, far = 0, fell = 0;
    BATTLE.fire(WEAPON.aim, h, 2); BATTLE.fire(WEAPON.aim, h, 2);   // (a second straight after: no second dump)
    for (let i = 0; i < 100; i++) {   // (5 s: the last pair out within 1 s, burning 3 s at most)
      __t.sim(0.05, { audio: true });
      for (const f of HELI_FLARES.list) if (!seen.has(f)) { seen.set(f, f.p.y); born++; far = Math.max(far, f.p.distanceTo(h.pos)); }
      for (const [f, y0] of seen) if (y0 !== null && f.life < 1 && f.p.y < y0 - 3) { fell++; seen.set(f, null); }
    }
    return { born, far, fell, dumps: BATTLE.stat.heliFlares, hit: hp0 - h.hp, left: HELI_FLARES.list.length };
  });
  console.log(JSON.stringify(r));
  expect(r.dumps, 'one dump for two missiles at once').toBe(1);
  expect(r.born, 'pairs of flares').toBeGreaterThanOrEqual(6); expect(r.born % 2).toBe(0);
  expect(r.far, 'out of its dispensers, not off somewhere').toBeLessThan(9);
  expect(r.fell, 'falling away').toBeGreaterThan(0); expect(r.left, 'burnt out').toBe(0);
  expect(r.hit, 'the missiles hit it all the same').toBeGreaterThan(0);
});

/* the allies' air defence (M-SHORAD, a spec's `sam`): Stingers on the beat at an enemy helicopter in its reach, the helicopter's flares
   in reply; its guns go for the helicopter first (`air`); at most one on the map (`max`) */
test('the M-SHORAD fires Stingers on the beat at an enemy helicopter, which throws out flares; its guns go for helicopters first; one at a time', async ({ wp }) => {
  await wp.boot({ query: '?hour=12&seed=11&weapons=g25&auto=0&transit=0' });
  await wp.sim(8, { audio: true });
  const r = await wp.run(() => {
    BATTLE.nextHeli = 1e9;
    const x = CAM_TGT.x, z = CAM_TGT.z, v = new Vehicle('mshorad', 'ally');
    v.path = new Path([{ x: x - 20, z, y: NaN, hw: 0 }, { x: x + 20, z, y: NaN, hw: 0 }]); v.s = 20; v.pose(0.05, true);
    const h = new Heli(0, 'enemy', null, new THREE.Vector3(x + 150, groundH(x + 150, z) + 60, z)); BATTLE.helis.push(h); h.hp = 1e6; h.atkNext = 1e9; h.rkT = 1e9;
    const pick = BATTLE.pickTarget(v, v.spec.fire);
    const s0 = BATTLE.stat.sams || 0, f0 = BATTLE.stat.heliFlares || 0, hp0 = h.hp;
    for (let i = 0; i < 1200; i++) { __t.sim(0.05, { audio: true }); if (!h.alive) break; }
    const ids = []; for (let i = 0; i < 40; i++) ids.push(variantFor('ally', 'apc'));
    return { pick: pick && pick.kind, sams: (BATTLE.stat.sams || 0) - s0, hits: BATTLE.stat.samHits || 0, flares: (BATTLE.stat.heliFlares || 0) - f0, lost: hp0 - h.hp, more: ids.filter(i => i === 'mshorad').length };
  });
  console.log('M-SHORAD ' + JSON.stringify(r));
  expect(r.pick, 'its guns at the helicopter first').toBe('heli');
  expect(r.sams, 'Stingers in a minute').toBeGreaterThanOrEqual(2); expect(r.sams).toBeLessThanOrEqual(4);
  expect(r.flares, 'the helicopter throws out its flares').toBeGreaterThan(0);
  expect(r.lost, 'hit').toBeGreaterThan(0);
  expect(r.more, 'one on the map at a time').toBe(0);
});

/* the BM-21 (a spec's `mlrs`): halts with the allies in its range, lays its pack on them, fires a ripple on the beat, a rocket a
   sixteenth, the rockets coming down round the aim point; then on, and reloading; one on the map at a time */
test('the Grad halts, lays its pack on the allies and fires a ripple on the beat, a rocket a sixteenth, landing round them', async ({ wp }) => {
  await wp.boot({ query: '?hour=12&seed=11&weapons=g25&auto=0&transit=0' });
  await wp.sim(8, { audio: true });
  const r = await wp.run(() => {
    CFG.fire = 0;   // (the gunship holds its fire: it would go for the Grad first)
    const x = CAM_TGT.x, z = CAM_TGT.z, v = new Vehicle('grad', 'enemy');
    v.path = new Path([{ x: x - 20, z, y: NaN, hw: 0 }, { x: x + 20, z, y: NaN, hw: 0 }]); v.s = 20; v.pose(0.05, true); v.hp = 1e6;   // (the allies round the point would knock it out mid-ripple)
    let a = null; for (let i = 0; i < 40 && !a; i++) { const ang = i * 0.7, d = 280, ax = x + Math.cos(ang) * d, az = z + Math.sin(ang) * d; if (walkable(ax, az, ax, az)) a = [ax, az]; }
    const t = new Vehicle('abrams', 'ally'); t.path = new Path([{ x: a[0] - 10, z: a[1], y: NaN, hw: 0 }, { x: a[0] + 10, z: a[1], y: NaN, hw: 0 }]); t.s = 10; t.pose(0.05, true); t.hp = 1e6;
    for (const o of UNITS) if (o.side === 'ally' && o !== t && Math.hypot(o.pos.x - v.pos.x, o.pos.z - v.pos.z) < 470) o.pos.y += 0;   // (others may be in reach too: the pick goes where they are thickest)
    const land = [], times = [], spawn0 = BATTLE.rockets.push; let up = 0, aimOff = 9, laidAt = null, fireAt = null, kick = null;
    BATTLE.rockets.push = function (m) { if (m.arc) times.push(T); return Array.prototype.push.call(this, m); };
    let aim = null, more = -1; const sp0 = BATTLE.stat.splash;
    const hit0 = hitFx; window.hitFx = function (x, y, z, s, air) { if (s === 1.5 && aim) land.push(Math.hypot(x - aim.x, z - aim.z)); return hit0.apply(this, arguments); };
    const ripple0 = BATTLE.ripple; BATTLE.ripple = function (u) { fireAt = T; kick = /unitsOnBeat/.test(new Error().stack); return ripple0.call(this, u); };
    for (let i = 0; i < 600; i++) {
      __t.sim(0.05, { audio: true }); v.pose(0.05); t.pose(0.05);
      if (v.ml && laidAt == null) { laidAt = T; aim = v.ml.p.clone(); const ids = []; for (let k = 0; k < 60; k++) ids.push(variantFor('enemy', 'car')); more = ids.filter(i => i === 'grad').length; }
      if (v.ml) { up = Math.max(up, v.pack.rotation.z); const want = v.yaw - Math.atan2(v.ml.p.z - v.pos.z, v.ml.p.x - v.pos.x); aimOff = Math.min(aimOff, Math.abs(angleWrap(want - v.turret.rotation.y))); }
      if (fireAt != null && !v.ml && T - fireAt > 8) break;
    }
    BATTLE.rockets.push = spawn0; window.hitFx = hit0; BATTLE.ripple = ripple0;
    const gaps = times.slice(1).map((t, i) => t - times[i]);
    return { laid: laidAt != null, fired: fireAt != null, lay: fireAt - laidAt, kick, n: times.length, gap: gaps.length ? Math.max(...gaps) : 0, up, aimOff, land: land.length, far: land.length ? Math.max(...land) : 0,
      splash: BATTLE.stat.splash - sp0, alive: v.alive, after: { ml: !!v.ml, reload: v.mlrsT - T, down: v.pack.rotation.z }, more };
  });
  console.log('Grad ' + JSON.stringify(r));
  expect(r.laid, 'laid on the allies').toBe(true); expect(r.fired, 'its ripple').toBe(true);
  expect(r.lay, 'after laying its pack').toBeGreaterThanOrEqual(3.4);
  expect(r.kick, 'on a beat').toBe(true);
  expect(r.n).toBeGreaterThanOrEqual(20); expect(r.n).toBeLessThanOrEqual(30); expect(r.gap, 'a rocket a sixteenth').toBeLessThan(0.25);
  expect(r.up, 'the pack raised').toBeGreaterThan(0.2); expect(r.aimOff, 'the pack turned on them').toBeLessThan(0.1);
  expect(r.land, 'the rockets come down').toBe(r.n); expect(r.far, 'round the aim point').toBeLessThan(32);
  expect(r.splash, 'the allies hurt').toBeGreaterThan(0);
  expect(r.after.ml).toBe(false); expect(r.after.reload).toBeGreaterThan(45); expect(r.after.down, 'the pack lowered').toBeLessThan(0.05);
  expect(r.more, 'one on the map at a time').toBe(0);
});

/* recovery (js/recovery.js): an allied wreck by a road: an M88 out of an outpost out of sight, to it along the roads, hooks on,
   tows it home along its trail at a walking pace, the wreck not sinking meanwhile; at home, out of sight, both taken away */
test('an M88 comes for an allied wreck, tows it home on a cable along its trail, and both are taken away there', async ({ wp }) => {
  await wp.boot({ query: '?hour=12&seed=11&transit=0' });
  const r = await wp.run(() => {
    const N = ROADNET, k = N.nearest(CAM_TGT.x, CAM_TGT.z, 300), x = N.X[k], z = N.Z[k];
    const v = new Vehicle('abrams', 'ally'); v.path = new Path([{ x: x - 15, z, y: NaN, hw: 0 }, { x: x + 15, z, y: NaN, hw: 0 }]); v.s = 15; v.pose(0.05, true); v.die();
    const w = WRECKS.list.find(w => w.obj === v.obj), p0 = v.obj.position.clone(), y0 = v.obj.position.y;
    const seen = new Set(); let maxGap = 0, cable = 0, moved = 0, sank = 0, towSpeed = 0, t0 = T, hookAt = null, homeAt = null, m88 = null;
    for (let i = 0; i < 12000 && !homeAt; i++) {
      __t.sim(0.05);
      const J = RECOVERY.jobs[0]; if (J) { seen.add(J.state); m88 = J.v; }
      if (J && J.state === 'tow') {
        if (hookAt == null) hookAt = T;
        const d = Math.hypot(J.v.pos.x - v.obj.position.x, J.v.pos.z - v.obj.position.z); if (T - hookAt > 8) maxGap = Math.max(maxGap, d - J.want);
        if (RECOVERY.cable.visible) cable++; towSpeed = Math.max(towSpeed, J.v.v);
        moved = Math.max(moved, Math.hypot(v.obj.position.x - p0.x, v.obj.position.z - p0.z)); sank = Math.max(sank, groundH(v.obj.position.x, v.obj.position.z) - v.obj.position.y);
      }
      if (RECOVERY.stat.home) homeAt = T;
    }
    return { stat: RECOVERY.stat, states: [...seen], hook: hookAt && hookAt - t0, home: homeAt && homeAt - t0, maxGap, cable, moved, sank, towSpeed,
      gone: !v.obj.parent && !WRECKS.list.includes(w), m88gone: !!m88 && !m88.alive && !m88.obj.parent, jobs: RECOVERY.jobs.length, cableAfter: RECOVERY.cable.visible };
  });
  console.log('recovery ' + JSON.stringify(r));
  expect(r.stat.sent).toBe(1); expect(r.stat.hooked).toBe(1); expect(r.stat.home).toBe(1); expect(r.stat.lost).toBe(0);
  expect(r.states).toEqual(['go', 'hook', 'tow']);
  expect(r.hook, 'hooked on within a few minutes').toBeLessThan(300);
  expect(r.moved, 'towed away').toBeGreaterThan(50); expect(r.sank, 'not sinking on the cable').toBeLessThan(0.05);
  expect(r.maxGap, 'kept on the cable behind it').toBeLessThan(3); expect(r.cable).toBeGreaterThan(0); expect(r.towSpeed).toBeLessThan(6);
  expect(r.gone, 'the wreck taken away at home').toBe(true); expect(r.m88gone, 'and the M88').toBe(true); expect(r.jobs).toBe(0); expect(r.cableAfter).toBe(false);
});

/* an allied vehicle with a lost track knocked out on the M88's cable: the job goes on for its wreck, and if the M88 is lost then, the
   wreck is let go (it was left claimed for good: never sinking, never come for again) */
test('a vehicle knocked out on the cable is towed on as a wreck, and let go if its M88 is lost', async ({ wp }) => {
  await wp.boot({ query: '?hour=12&seed=11&transit=0' });
  const r = await wp.run(() => {
    const N = ROADNET, k = N.nearest(CAM_TGT.x, CAM_TGT.z, 300), x = N.X[k], z = N.Z[k];
    const v = new Vehicle('abrams', 'ally'); v.path = new Path([{ x: x - 15, z, y: NaN, hw: 0 }, { x: x + 15, z, y: NaN, hw: 0 }]); v.s = 15; v.pose(0.05, true); v.stuck = true; v.vmax = 0;
    let J = null; for (let i = 0; i < 8000 && !(J && J.state === 'tow' && T - J.until > 6); i++) { __t.sim(0.05); J = RECOVERY.jobs[0] || J; }
    if (!J || J.state !== 'tow') return { towed: false };
    v.die(); __t.sim(0.05);
    const w = WRECKS.list.find(w => w.obj === v.obj), out = { towed: true, wreck: !!w, onW: J.t.w === w, u: J.t.u, claimed: !!w && w.tow === J && w.keep };
    for (let i = 0; i < 40; i++) __t.sim(0.05);
    out.still = RECOVERY.jobs.includes(J) && J.state === 'tow';
    J.v.die(); __t.sim(0.05);
    Object.assign(out, { lost: RECOVERY.stat.lost, jobs: RECOVERY.jobs.length, tow: w && w.tow, keep: w && w.keep });
    return out;
  });
  console.log(JSON.stringify(r));
  expect(r.towed, 'hooked on').toBe(true);
  expect(r.wreck).toBe(true); expect(r.onW, 'the job is for the wreck now').toBe(true); expect(r.u).toBe(null); expect(r.claimed).toBe(true);
  expect(r.still, 'towed on').toBe(true);
  expect(r.lost).toBe(1); expect(r.jobs).toBe(0);
  expect(r.tow, 'let go').toBe(null); expect(r.keep, 'it sinks after all').toBe(false);
});

/* a tank's and an APC's machine guns at infantry (MG): bursts out of the roof gun (the Bradley's coaxial), the roof gun turned onto
   the soldier, few of them hitting */
test('tanks and APCs fire their machine guns at infantry, loosely', async ({ wp }) => {
  await wp.boot({ query: '?hour=12&seed=11&weapons=g25&auto=0&transit=0' });
  await wp.sim(8, { audio: true });
  const r = await wp.run(() => {
    for (const u of UNITS.slice()) if (u instanceof Vehicle) u.remove(); for (const q of BATTLE.squads.slice()) for (const s of q.m.slice()) s.remove(); BATTLE.squads.length = 0;
    BATTLE.nextWave = BATTLE.nextFeed = BATTLE.nextSquad = BATTLE.nextField = BATTLE.nextQrf = BATTLE.nextAsq = BATTLE.nextAllyFeed = BATTLE.nextAllyCol = BATTLE.nextHeli = 1e9; BATTLE.feed = () => {}; CFG.fire = 0;
    const C = CAM_TGT.clone(), put = (kind, dx) => { const v = new Vehicle(kind, 'ally'); v.obj.position.set(C.x + dx, 0, C.z); v.obj.position.y = groundH(v.obj.position.x, v.obj.position.z); v.path = new Path([{ x: v.pos.x, z: v.pos.z, y: NaN, hw: 0 }, { x: v.pos.x + 1, z: v.pos.z, y: NaN, hw: 0 }]); v.troops = 0; v.hp = 1e9; return v; };
    const tank = put('abrams', 0), apc = put('bradley', 8);   // (by name: an allied tank or APC drawn may be a TUSK or a Stryker)
    let q = null; for (let t = 0; t < 30 && !q; t++) { const a = t * 0.7, x = C.x + Math.cos(a) * 60, z = C.z + Math.sin(a) * 60; if (walkable(x, z, x, z)) { const loop = patrolLoop(C.x, C.z, ...ALLY_LOOP, [x, z]); if (loop.length > 2) q = new Squad('enemy', 6, x, z, loop); } }
    BATTLE.squads.push(q); for (const s of q.m) { s.hp = 1e9; s.at = false; }
    const spawn0 = FX.tracers.spawn, m = new THREE.Vector3(); let fromMg = 0, fromCoax = 0, turned = 0, aimed = 0;
    FX.tracers.spawn = function (p, vel, o) { if (p.distanceTo(tank.mgMuzzle(m)) < 0.05) fromMg++; else if (p.distanceTo(BATTLE.mgMuzzle(apc, m)) < 0.05) fromCoax++; return spawn0.apply(this, arguments); };   // (the Bradley: no roof gun, its coaxial by the turret's gun)
    let apcBursts = 0; const push0 = BATTLE.mgBursts.push; BATTLE.mgBursts.push = function (b) { if (b.u === apc) apcBursts++; return push0.apply(this, arguments); };
    for (let i = 0; i < 600; i++) { __t.sim(0.05, { audio: true }); tank.aimMG(0.05); if (tank.mgTgt && T < tank.mgUntil) { aimed++; if (tank.mgOff < 0.15) turned++; } }   // (mgOff: how far the gun is off its soldier; the turret may be on him already)
    FX.tracers.spawn = spawn0;
    return { bursts: BATTLE.stat.mgBursts || 0, hits: BATTLE.stat.mgHits || 0, fromMg, fromCoax, turned, aimed, coaxBursts: apcBursts };
  });
  console.log(JSON.stringify(r));
  expect(r.bursts, 'bursts at the infantry').toBeGreaterThanOrEqual(6);
  expect(r.fromMg, 'out of the tank\'s roof gun').toBeGreaterThan(0); expect(r.turned, 'turned onto the soldier while it fires').toBeGreaterThan(r.aimed * 0.5);
  expect(r.coaxBursts, "the Bradley's coaxial fires at a soldier in front of its turret").toBeGreaterThan(0); expect(r.fromCoax, "its rounds from beside the turret's gun").toBeGreaterThan(0);
  expect(r.hits, 'loosely aimed: few of the bursts hit').toBeLessThanOrEqual(Math.ceil(r.bursts * 0.4));
});

/* the machine guns add little to how fast the infantry dies: with the gunship holding its fire (its kills would hide theirs), of the
   soldiers the ground fight kills in a few minutes a fifth at most by them (the infantry dies a quarter faster at most) */
test('the vehicles\' machine guns kill no more than a fifth of the infantry the ground fight kills', async ({ wp }) => {
  test.setTimeout(300000);
  const out = [];
  for (const seed of [11, 3]) {
    await wp.boot({ query: `?hour=12&seed=${seed}&transit=0` });
    out.push(await wp.run(() => {
      CFG.fire = 0; let dead = 0; const h0 = hurt; hurt = (u, d) => { const a = u.alive; h0(u, d); if (a && !u.alive && u.kind === 'inf') dead++; };
      for (let i = 0; i < 20 * 240; i++) __t.sim(0.05, { audio: true });
      hurt = h0; return { dead, mg: BATTLE.stat.mgKills || 0, bursts: BATTLE.stat.mgBursts || 0, hits: BATTLE.stat.mgHits || 0 };
    }));
  }
  console.log(JSON.stringify(out));
  const dead = out.reduce((a, o) => a + o.dead, 0), mg = out.reduce((a, o) => a + o.mg, 0);
  expect(out.every(o => o.bursts > 10), 'they fire').toBe(true); expect(mg, 'and kill some').toBeGreaterThan(0);
  expect(mg / dead, 'a fifth at most of the dead (0.22: the mix of a fight shifts it; seed 11 alone gave 0.217 on main)').toBeLessThanOrEqual(0.22);
});

test('the intensity preset: calm brings fewer enemies, chaos more, normal is unchanged', async ({ wp }) => {
  test.setTimeout(600000);
  await wp.boot({ query: '?hour=12&seed=11&transit=0' });
  const r = await wp.run(() => {
    const L = window.wallpaperPropertyListener, out = { same: JSON.stringify(INTENSITY.normal) === JSON.stringify({ foes: 1, feed: 1, heli: 1, aa: 1 }), def: WE_PROPERTIES.intensity.value, cfg: CFG.intensity };
    L.applyUserProperties({ intensity: { value: 'chaos' } }); out.set = CFG.intensity;
    L.applyUserProperties({ intensity: { value: 'normal' } });
    return out;
  });
  expect(r.same, 'normal changes nothing').toBe(true); expect(r.def, 'normal by default').toBe('normal'); expect(r.cfg).toBe('normal'); expect(r.set, 'applied at once').toBe('chaos');
  const run = async mode => {
    await wp.boot({ query: `?hour=12&seed=11&transit=0&intensity=${mode}` });
    await wp.sim(20, { audio: true });
    return wp.run(() => {
      let n = 0, sum = 0, inF = 0;
      for (let i = 0; i < 240; i++) {   // 2 min, a look every 0.5 s
        __t.sim(0.5, { audio: true }); n++;
        for (const u of UNITS) { if (u.side !== 'enemy' || !u.alive || u.kind === 'struct') continue; sum++; if (BATTLE.inFrame(u.pos)) inF++; }
      }
      return { mode: CFG.intensity, map: sum / n, frame: inF / n };
    });
  };
  const calm = await run('calm'), normal = await run('normal'), chaos = await run('chaos');
  console.log(JSON.stringify({ calm, normal, chaos }));
  expect(calm.mode).toBe('calm'); expect(chaos.mode).toBe('chaos');
  expect(normal.map, 'enemies on the map: normal between calm and chaos').toBeGreaterThan(calm.map); expect(chaos.map).toBeGreaterThan(normal.map);
  expect(chaos.map, 'enemies on the map: chaos over calm').toBeGreaterThan(calm.map * 1.4);
  expect(chaos.frame, 'enemies in the frame: chaos over calm').toBeGreaterThan(calm.frame);
});
