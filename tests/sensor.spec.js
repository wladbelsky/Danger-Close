// The sensor: vision modes, the heat term, the render target
const { test, expect } = require('./support/harness');

test('boots and renders in every mode without errors', async ({ wp }) => {
  await wp.boot({ query: '?hour=12' });
  await wp.sim(2);
  for (const m of ['tv', 'wh', 'bh', 'nv']) await wp.run((m) => { SENSOR.set(m); __t.render(); }, m);
});

test('switching the vision mode adds no shader programs', async ({ wp }) => {
  await wp.boot({ query: '?hour=12' });
  await wp.sim(2);
  const counts = await wp.run(() => {
    const out = []; __t.render(); out.push(renderer.info.programs.length);
    for (const m of ['wh', 'bh', 'nv', 'tv', 'wh']) { SENSOR.set(m); __t.render(); out.push(renderer.info.programs.length); }
    return out;
  });
  for (const c of counts) expect(c).toBe(counts[0]);
});

test('every material in the scene goes through the sensor', async ({ wp }) => {
  await wp.boot({ query: '?hour=12' });
  const raw = await wp.run(() => {
    const bad = [];
    scene.traverse(o => { if (!o.material || !o.isMesh) return; const m = o.material; if (m.onBeforeCompile !== sensorHook && !(m.isShaderMaterial && m.uniforms.uThermal)) bad.push(m.type + ':' + o.name); });
    return bad;
  });
  expect(raw).toEqual([]);
});

test('thermal shows heat: the live engine is hot, black-hot is the inverse of white-hot', async ({ wp }) => {
  await wp.boot({ query: '?hour=12&seed=11' });   // (a map of its own: with seed 0 the map came from the run's random numbers, the far sample on whatever ground)
  await wp.sim(1);
  const r = await wp.run(() => {
    for (const v of TERRAIN.veg) v.visible = false;
    const tank = buildT90(); tank.scale.setScalar(ARMOR_SCALE); tank.position.set(CAM_TGT.x, CAM_TGT.y, CAM_TGT.z); scene.add(tank);
    const [ex, ey] = __t.screenOf(CAM_TGT.x - 2, CAM_TGT.y + 1.8, CAM_TGT.z);
    const box = (x, y, s) => [x - s, y - s, x + s, y + s];
    const engine = box(ex, ey, 0.008), far = box(0.82, 0.14, 0.04);
    SENSOR.set('wh'); const we = __t.sample(...engine), wf = __t.sample(...far);
    SENSOR.set('bh'); const be = __t.sample(...engine), bf = __t.sample(...far);
    return { we, wf, be, bf };
  });
  expect(r.we).toBeGreaterThan(r.wf + 0.08);
  expect(r.be).toBeLessThan(r.bf - 0.08);
});

test('the vision mode is not persisted across a restart', async ({ wp }) => {
  await wp.boot({ query: '?hour=12' });
  await wp.run(() => SENSOR.set('nv'));
  await wp.reload();
  expect(await wp.run(() => SENSOR.mode)).toBe('tv');
});

test('auto default: TV by day, white-hot at night', async ({ wp }) => {
  await wp.boot({ query: '?hour=12&mode=auto' });
  expect(await wp.run(() => SENSOR.mode)).toBe('tv');
  await wp.goto('?hour=1&mode=auto');
  expect(await wp.run(() => SENSOR.mode)).toBe('wh');
});

test('the clickable switch changes the mode', async ({ wp }) => {
  await wp.boot({ query: '?hour=12' });
  await wp.page.click('#modes button[data-m="bh"]');
  expect(await wp.run(() => SENSOR.mode)).toBe('bh');
});

test('sensor effects: a zoom blurs for a moment, the thermal camera calibrates (frozen, NUC), none with the property off', async ({ wp }) => {
  await wp.boot({ query: '?hour=12&seed=11&transit=0' });
  const r = await wp.run(() => {
    SENSOR_FX.nucT = 0.55; __t.sim(1); const U = SENSOR.post.uniforms;
    GUNSHIP.zm *= 0.5; __t.sim(0.15); const blur = U.uBlur.value; __t.sim(2); const after = U.uBlur.value;
    (SENSOR.manual = true, SENSOR).set('wh'); __t.sim(1.0); const before = SENSOR.nucT; __t.sim(0.4);
    const during = { nuc: SENSOR.nucT > 0, frozen: !!SENSOR.frozen, fpn: U.uFpn.value }; __t.render(); __t.sim(1); const done = !SENSOR.frozen && SENSOR.nucT === 0;
    const rnd = Math.random; let draws = 0; Math.random = () => { draws++; return rnd(); }; SENSOR.update(0.05); Math.random = rnd;
    CFG.sensorFx = false; GUNSHIP.zm *= 0.5; SENSOR.nucIn = 0.01; __t.sim(0.3);
    return { blur, after, before, during, done, draws, off: { blur: U.uBlur.value, fx: U.uFx.value, nuc: SENSOR.nucT } };
  });
  expect(r.blur, 'blurred while zooming').toBeGreaterThan(0.3); expect(r.after).toBe(0);
  expect(r.before, 'not before the switch has settled').toBe(0); expect(r.during.nuc).toBe(true); expect(r.during.frozen).toBe(true); expect(r.during.fpn).toBeLessThan(0.01);
  expect(r.done).toBe(true); expect(r.draws, 'no Math.random').toBe(0);
  expect(r.off).toEqual({ blur: 0, fx: 0, nuc: 0 });
});
