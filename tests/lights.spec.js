const { test, expect } = require('./support/harness');

test('headlights and navigation lights only at night; only some windows are lit', async ({ wp }) => {
  await wp.boot({ query: '?hour=12&seed=11&weather=clear&transit=0&peace=0' });   // (no supply convoy: one far off the map of light has no lamps on it, yet moves)
  const r = await wp.run(() => {
    for (const P of ALLIES.posts) P.timer = 0; for (const h of ALLIES.helis) h.timer = 0;
    __t.sim(60);
    const day = LAMPS.n, moving = UNITS.filter(u => u.v > 0.3 && (u.kind === 'tank' || u.kind === 'apc' || u.kind === 'car')).length;
    CFG.fixedHour = 23.5; updateEnvironment(); __t.sim(5);
    let lit = 0, dark = 0; scene.traverse(o => { if (o.material === WIN_MAT) lit += o.geometry.attributes.position.count; if (o.material === WIN_DARK) dark += o.geometry.attributes.position.count; });
    const flying = UNITS.filter(u => u.kind === 'heli' && u.state !== 'pad').length;
    return { street: LAYOUT.lamps.length, map: SU.uLampMap.value === LAMPS.rt.texture, beams: LAMPS.nb, posts: LAYOUT.outposts.length, day, moving, flying, night: LAMPS.n, lit, dark, glow: WIN_MAT.emissive.r, off: WIN_DARK.emissive.r };
  });
  expect(r.street, 'street lamps').toBeGreaterThan(40); expect(r.map).toBe(true);
  expect(r.day).toBe(0); expect(r.moving).toBeGreaterThan(0);
  expect(r.night).toBeGreaterThanOrEqual(r.moving * 2 + r.flying * 2); expect(r.beams).toBeGreaterThanOrEqual(r.moving + r.posts);
  expect(r.glow).toBeGreaterThan(0.2); expect(r.off).toBe(0);
  const share = r.lit / (r.lit + r.dark); expect(share).toBeGreaterThan(0.12); expect(share).toBeLessThan(0.5);
});

test('the laser is red and casts a red glow where it hits, by day too', async ({ wp }) => {
  await wp.boot({ query: '?hour=12&seed=11&weather=clear&aa=0&weapons=las&auto=0' });
  const r = await wp.run(() => {
    __t.sim(5.5, { audio: true }); for (let i = 0; i < 3000 && !BATTLE.beam.visible; i++) __t.sim(0.05, { audio: true });
    const on = BATTLE.beam.visible, c = BATTLE.beam.material.color, h = BATTLE.lasHit, A = LAMPS.aA.array, C = LAMPS.aC.array;
    let red = false; for (let i = 0; i < LAMPS.nb; i++) if (Math.hypot(A[i * 4] - h.x, A[i * 4 + 1] - h.z) < 1 && C[i * 4] > 0.9 && C[i * 4 + 1] < 0.2) red = true;
    return { on, red, beamRed: c.r > 0.9 && c.g < 0.2 && c.b < 0.2, glow: BATTLE.beamGlow.visible };
  });
  expect(r.on, 'the laser fired').toBe(true); expect(r.beamRed).toBe(true); expect(r.glow).toBe(true); expect(r.red, 'a red light on the map at the hit').toBe(true);
});

test('illumination flares: at night in a fight only, over the sensor\'s point, lighting the map; no Math.random', async ({ wp }) => {
  await wp.boot({ query: '?hour=12&seed=11&weather=clear&aa=0&transit=0' });
  const r = await wp.run(() => {
    const rnd = Math.random; let draws = 0;
    __t.sim(30, { audio: true }); const day = ILLUM.pops;
    CFG.fixedHour = 23.5; updateEnvironment(); __t.sim(1);
    const pop0 = ILLUM.pop; let d = -1; ILLUM.pop = function () { pop0.call(this); const q = this.list[this.list.length - 1]; d = Math.max(d, Math.hypot(q.p.x - CAM_TGT.x, q.p.z - CAM_TGT.z)); };   // (how far from the sensor's point as it pops: the camera may have slewed on since)
    __t.sim(40, { audio: true }); ILLUM.pop = pop0;
    const f = ILLUM.list[ILLUM.list.length - 1], up = f ? f.p.y - groundH(f.p.x, f.p.z) : -1;
    frameFx(); const A = LAMPS.aB.array; let lit = false; for (let i = 0; i < LAMPS.nb; i++) if (A[i * 4 + 2] > 1.5) lit = true;
    // the flares' own step draws no Math.random
    Math.random = () => { draws++; return rnd(); }; const n0 = draws; ILLUM.update(0.05); ILLUM.pop(); ILLUM.update(0.05); const mine = draws - n0; Math.random = rnd;
    CFG.illum = false; ILLUM.clear(); __t.sim(30, { audio: true });
    return { day, pops: ILLUM.pops, d, up, lit, mine, off: ILLUM.list.length };
  });
  expect(r.day, 'none by day').toBe(0); expect(r.pops, 'some at night').toBeGreaterThan(1);
  expect(r.d).toBeLessThan(260); expect(r.up).toBeGreaterThan(10); expect(r.lit, 'its light on the map').toBe(true);
  expect(r.mine).toBe(0); expect(r.off, 'none with the property off').toBe(0);
});

test('the shots light the map at night only: muzzle flashes, cannon tracers, blasts; they go out; no Math.random', async ({ wp }) => {
  await wp.boot({ query: '?hour=12&seed=11&weather=clear&aa=0&transit=0&weapons=h105&auto=0' });
  const r = await wp.run(() => {
    __t.sim(30, { audio: true }); const day = GLOW.list.length;
    CFG.fixedHour = 23.5; updateEnvironment(); __t.sim(1);
    let most = 0, flash = 0, trace = 0, moved = 0;
    for (let i = 0; i < 600; i++) {
      __t.sim(0.05, { audio: true }); most = Math.max(most, GLOW.list.length);
      for (const o of GLOW.list) { if (o.it) trace++; else if (o.r > 20) flash++; }
      frameFx(); for (const o of GLOW.list) if (o.it && Math.hypot(o.x - o.it.p.x, o.z - o.it.p.z) > 0.01) moved++;   // (a frame's light where its tracer is)
    }
    const nb = LAMPS.nb, rnd = Math.random; let draws = 0; Math.random = () => { draws++; return rnd(); };
    GLOW.muzzle(CAM_TGT, 2.2); GLOW.blast(CAM_TGT, 3); frameFx(); Math.random = rnd;
    let lit = false; const A = LAMPS.aA.array; for (let i = 0; i < LAMPS.nb; i++) if (Math.hypot(A[i * 4] - CAM_TGT.x, A[i * 4 + 1] - CAM_TGT.z) < 1) lit = true;
    T += 1; frameFx(); const left = GLOW.list.filter(o => !o.it).length;
    return { day, most, flash, trace, moved, lit, draws, left, nb };
  });
  expect(r.day, 'none by day').toBe(0);
  expect(r.flash, 'muzzle flashes and blasts').toBeGreaterThan(0); expect(r.trace, 'tracers carry a light').toBeGreaterThan(0);
  expect(r.moved, 'a tracer\'s light goes with it').toBe(0); expect(r.most).toBeLessThanOrEqual(200);
  expect(r.lit, 'on the map').toBe(true); expect(r.draws).toBe(0); expect(r.left, 'gone in a second').toBe(0);
});
