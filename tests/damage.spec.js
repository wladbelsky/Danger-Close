// Damage before destruction (js/damage.js): soot, smoke, fire, slower, a lost track; a helicopter trails smoke
const { test, expect } = require('./support/harness');

test('a vehicle hit shows it: soot and grey smoke, then black smoke and flames, slower; badly damaged it may lose a track and stands out of its column, the rest drive on', async ({ wp }) => {
  test.setTimeout(240000);
  await wp.boot({ query: '?hour=12&seed=11&transit=0' });
  await wp.sim(6, { audio: true });
  const r = await wp.run(() => {
    let v = null;   // (a moving vehicle in a column of two or more, in the fight's columns)
    for (let i = 0; i < 2000 && !v; i++) { __t.sim(0.05, { audio: true }); for (const E of BATTLE.cols) if (E.col.u.length > 1) for (const u of E.col.u) if (u.alive && u.v > 4 && u.spec.stuck && VIEW.near(u.pos, 50)) v = u; }
    if (!v) return null;
    const out = { kind: v.kind }, n0 = DAMAGED.marks.length, smoke = () => FX.smoke.items.filter(it => it.on && it.col.r < 0.6).length;
    v.hp = v.spec.hp * 1e3; v.spec = Object.assign({}, v.spec, { hp: v.spec.hp * 1e3, stuck: 1 }); DAMAGE.stuck = 1;   // (nobody else kills it here; the track made certain)
    hurt(v, v.spec.hp * 0.35); out.st1 = v.dmgSt; out.marks1 = DAMAGED.marks.length - n0; out.vmax1 = v.vmax / v.spec.speed;
    __t.sim(1.5, { audio: true }); out.drawn = DAMAGED.mesh.count; out.stuck1 = !!v.stuck;
    const col = v.col; hurt(v, v.spec.hp * 0.3); out.st2 = v.dmgSt; out.marks2 = DAMAGED.marks.length - n0; out.stuck = !!v.stuck; out.alone = v.col !== col && v.col.u.length === 1 && !col.u.includes(v);
    out.held = BATTLE.cols.some(E => E.col === v.col && E.hold); out.turK = v.turK;
    let fire = 0, dark = 0; const look = () => { dark = Math.max(dark, smoke()); fire = Math.max(fire, FX.fire.items.filter(it => it.on && it.p.distanceTo(v.pos) < 8).length); };
    for (let i = 0; i < 60; i++) { __t.sim(0.05, { audio: true }); look(); }   // (it rolls to a stop first)
    const p0 = v.pos.clone(), q = col.u[0], q0 = q && q.pos.clone();
    for (let i = 0; i < 60; i++) { __t.sim(0.05, { audio: true }); look(); }
    out.moved = Math.hypot(v.pos.x - p0.x, v.pos.z - p0.z); out.others = q && q.alive ? Math.hypot(q.pos.x - q0.x, q.pos.z - q0.z) : -1; out.dark = dark; out.fire = fire;
    v.die(); __t.sim(0.1); out.after = DAMAGED.marks.filter(k => k.u === v).length; out.list = DAMAGED.list.includes(v);
    return out;
  });
  console.log(JSON.stringify(r));
  expect(r, 'a vehicle in a column').toBeTruthy();
  expect(r.st1).toBe(1); expect(r.marks1, 'soot on it').toBeGreaterThanOrEqual(2); expect(r.vmax1).toBeLessThan(1); expect(r.drawn).toBeGreaterThanOrEqual(2);
  expect(r.stuck1, 'not at stage 1').toBe(false);
  expect(r.st2).toBe(2); expect(r.marks2).toBeGreaterThan(r.marks1); expect(r.turK).toBeLessThan(1);
  expect(r.stuck, 'a lost track').toBe(true); expect(r.alone, 'out of its column').toBe(true); expect(r.held).toBe(true);
  expect(r.moved, 'it stands').toBeLessThan(0.5);
  expect(r.dark, 'black smoke').toBeGreaterThan(5); expect(r.fire, 'flames').toBeGreaterThan(0);
  expect(r.after, 'a wreck: its marks gone').toBe(0); expect(r.list).toBe(false);
});

test('a helicopter hit trails smoke; at the second stage black and on fire', async ({ wp }) => {
  await wp.boot({ query: '?hour=12&seed=11&transit=0' });
  await wp.sim(1);
  const r = await wp.run(() => {
    const x = CAM_TGT.x + 30, z = CAM_TGT.z, h = new Heli(0, 'enemy', null, new THREE.Vector3(x, groundH(x, z) + 60, z)); BATTLE.helis.push(h);
    const near = () => FX.smoke.items.filter(it => it.on && it.p.distanceTo(h.pos) < 25).length, fire = () => FX.fire.items.filter(it => it.on && it.p.distanceTo(h.pos) < 10).length;
    __t.sim(1); const s0 = near(); hurt(h, h.spec.hp * 0.4); __t.sim(1); const s1 = near(), f1 = fire(); hurt(h, h.spec.hp * 0.3); let f2 = 0; for (let i = 0; i < 20; i++) { __t.sim(0.05); f2 = Math.max(f2, fire()); }
    const out = { s0, s1, f1, f2, st: h.dmgSt, marks: DAMAGED.marks.filter(k => k.u === h).length }; h.remove(); return out;
  });
  console.log(JSON.stringify(r));
  expect(r.s1, 'smoke').toBeGreaterThanOrEqual(r.s0 + 2); expect(r.f1, 'no fire yet').toBe(0); expect(r.f2, 'on fire').toBeGreaterThan(0);
  expect(r.st).toBe(2); expect(r.marks, 'no soot on a helicopter').toBe(0);
});

test('an enemy that lost a track is left by its crew after the stand-down: no unit, no box, the quiet can start', async ({ wp }) => {
  test.setTimeout(240000);
  await wp.boot({ query: '?hour=12&seed=11&transit=0' });
  await wp.sim(6, { audio: true });
  const r = await wp.run(() => {
    let v = null;
    for (let i = 0; i < 2000 && !v; i++) { __t.sim(0.05, { audio: true }); for (const E of BATTLE.cols) if (!E.ally) for (const u of E.col.u) if (u.alive && u.spec.stuck && VIEW.onScreen(u.pos, -0.4)) v = u; }
    if (!v) return null;
    v.spec = Object.assign({}, v.spec, { hp: v.spec.hp * 1e3, stuck: 1 }); v.hp = v.spec.hp; DAMAGE.stuck = 1; GUNSHIP.track(v.pos);
    hurt(v, v.spec.hp * 0.65); const stuck = !!v.stuck;
    for (let i = 0; i < 260; i++) __t.sim(0.05);   // (silence: the hold, the stand-down, ABANDON s on)
    return { stuck, down: !AUD.combat, inUnits: UNITS.includes(v), tracked: TRACKS.some(t => t.obj === v.obj), abandoned: BATTLE.stat.abandoned, shown: !!v.obj.parent };
  });
  console.log(JSON.stringify(r));
  expect(r, 'an enemy vehicle near the frame').toBeTruthy();
  expect(r.stuck).toBe(true); expect(r.down).toBe(true);
  if (r.shown) expect(r.abandoned, 'left while still in sight').toBeGreaterThanOrEqual(1);
  expect(r.inUnits, 'no unit any more').toBe(false); expect(r.tracked, 'no HUD box').toBe(false);
});

test('a column counts as engaged only with a live target', async ({ wp }) => {
  await wp.boot({ query: '?hour=12&seed=11&transit=0' });
  const r = await wp.run(() => {
    const a = new Vehicle(UNIT_LIST.enemy.apc[0], 'enemy'), b = new Vehicle(UNIT_LIST.ally.apc[0], 'ally'), c = new Column([a]);
    a.pos.set(0, 0, 0); b.pos.set(20, 0, 0); b.alive = true; a.tgt = b; const live = c.engaged; b.alive = false; const dead = c.engaged;
    a.remove(); b.remove(); return { live, dead };
  });
  expect(r.live).toBe(true); expect(r.dead).toBe(false);
});
