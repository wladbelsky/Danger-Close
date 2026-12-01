// Smoke screens (js/smoke.js): a tank's or an APC's grenades out of its launchers, the cloud that hides it from the TV sensor, not the thermal one
const { test, expect } = require('./support/harness');

test('a tank fires its smoke grenades at a missile: a white cloud that hides it in TV (no target, no box), not in thermal; it halts in it, then it all clears', async ({ wp }) => {
  test.setTimeout(240000);
  await wp.boot({ query: '?hour=12&seed=11&transit=0&mode=tv' });
  await wp.sim(1);
  const r = await wp.run(() => {
    const out = {}, x = CAM_TGT.x + 20, z = CAM_TGT.z, v = new Vehicle('t90', 'enemy'); v.obj.position.set(x, groundH(x, z), z); v.yaw = 0.4; v.obj.rotation.set(0, -v.yaw, 0);
    out.tubes = v.turret.userData.smokers.length;
    const bare = f => { const fl = FX.screen.flush; FX.screen.flush = () => {}; FX.screen.mesh.visible = false; const r = f(); FX.screen.flush = fl; return r; };   // (the same moment without the screen's sprites)
    const lum = () => { const [sx, sy] = __t.screenOf(v.pos.x, v.pos.y + 1.5, v.pos.z); return __t.sample(sx - 0.03, sy - 0.03, sx + 0.03, sy + 0.03); };
    SENSOR.set('tv'); __t.sim(0.1);
    out.seen0 = BATTLE.canHit(WEAPON.h105, v);
    v.spec = Object.assign({}, v.spec, { smoke: 1 });   // (made certain here)
    const th0 = SCREEN.threat, af0 = BATTLE.after; let asked = 0; SCREEN.threat = function (u) { if (u === v) asked++; }; BATTLE.after = () => {};
    BATTLE.fire(WEAPON.hf, v, 2); SCREEN.threat = th0; BATTLE.after = af0; out.asked = asked;   // (a missile's launch is a threat to it; the missile itself never leaves)
    SCREEN.threat(v);
    out.queued = SCREEN.queue.length; out.again = (SCREEN.threat(v), SCREEN.queue.length);   // (a second threat: one load)
    let far = 0; for (let i = 0; i < 24; i++) { __t.sim(0.1); for (const g of SCREEN.nades) if (g.t > 0) far = Math.max(far, Math.hypot(g.to.x - v.pos.x, g.to.z - v.pos.z)); }
    out.pops = SCREEN.stat.pops; out.nades = SCREEN.stat.nades; out.clouds = SCREEN.clouds.length; out.far = far; out.hold = v.holdT - T;
    __t.sim(1.5);
    out.screened = v.screened; out.seenTV = BATTLE.canHit(WEAPON.h105, v); out.tv1 = lum(); out.tvBare = bare(lum);
    out.box = (HUD.brackets(), HUD.boxes.length);
    SENSOR.set('wh'); out.seenWH = BATTLE.canHit(WEAPON.h105, v); out.wh1 = lum(); out.whBare = bare(lum); out.boxWH = (HUD.brackets(), HUD.boxes.length); SENSOR.set('tv');
    __t.sim(40);
    out.left = SCREEN.clouds.length + SCREEN.nades.length + SCREEN.queue.length; out.live = FX.screen.live.length; out.after = v.screened;
    v.remove(); return out;
  });
  console.log(JSON.stringify(r));
  expect(r.tubes, 'four tubes a side on the T-90').toBe(8);
  expect(r.seen0).toBe(true); expect(r.asked, 'a missile fired at it is a threat').toBe(1);
  expect(r.queued, 'the launch makes it pop smoke').toBe(1); expect(r.again, 'once').toBe(1);
  expect(r.pops).toBe(1); expect(r.nades).toBe(8); expect(r.clouds).toBe(8);
  expect(r.far, 'grenades land round it, not off somewhere').toBeGreaterThan(8); expect(r.far).toBeLessThan(26);
  expect(r.hold, 'the column halts in it').toBeGreaterThan(1);
  expect(r.screened).toBe(true); expect(r.seenTV, 'no target for the TV sensor').toBe(false); expect(r.seenWH, 'the thermal one sees it').toBe(true);
  expect(r.boxWH, 'its box back in thermal').toBe(r.box + 1);
  expect(r.tv1 - r.tvBare, 'a white cloud over it in TV').toBeGreaterThan(0.03);
  expect(Math.abs(r.wh1 - r.whBare), 'hardly anything in thermal').toBeLessThan(0.04);
  expect(r.left, 'all gone').toBe(0); expect(r.live).toBe(0); expect(r.after).toBe(false);
});

test('the smoke property turns the screens off', async ({ wp }) => {
  await wp.boot({ query: '?hour=12&seed=11&transit=0&smoke=0' });
  await wp.sim(1);
  const r = await wp.run(() => {
    const x = CAM_TGT.x + 20, z = CAM_TGT.z, v = new Vehicle('t90', 'enemy'); v.obj.position.set(x, groundH(x, z), z); v.spec = Object.assign({}, v.spec, { smoke: 1 });
    SCREEN.threat(v); const q = SCREEN.queue.length; SCREEN.pop(v); __t.sim(2); const out = { q, cfg: CFG.smoke, nades: SCREEN.stat.nades, clouds: SCREEN.clouds.length };
    window.wallpaperPropertyListener.applyUserProperties({ smoke: { value: true } }); SCREEN.threat(v); out.on = SCREEN.queue.length; v.remove(); return out;
  });
  expect(r.cfg).toBe(false); expect(r.q).toBe(0); expect(r.nades).toBe(0); expect(r.clouds).toBe(0);
  expect(r.on, 'the URL wins over the property').toBe(0);
});

/* the quick check before the clouds are tried one by one (SCREEN.reach) never turns away a point a cloud covers, and turns away the far ones */
test('the smoke cover check skips only points no cloud can cover', async ({ wp }) => {
  await wp.boot({ query: '?hour=12&seed=11&transit=0&mode=tv' });
  await wp.sim(1);
  const r = await wp.run(() => {
    const x = CAM_TGT.x + 20, z = CAM_TGT.z, v = new Vehicle('t90', 'enemy'); v.obj.position.set(x, groundH(x, z), z); v.spec = Object.assign({}, v.spec, { smoke: 1 });
    SCREEN.pop(v); __t.sim(3);
    let covered = 0, missed = 0, skipped = 0, n = 0; const p = new V3();
    for (let i = -60; i <= 60; i++) for (let j = -60; j <= 60; j++) {
      p.set(x + i * 5, 0, z + j * 5); p.y = groundH(p.x, p.z) + (i + j) % 3; n++;
      const c = SCREEN.covered(p), q = SCREEN.reach(p); if (c) covered++; if (c && !q) missed++; if (!q) skipped++;
    }
    const out = { clouds: SCREEN.clouds.length, covered, missed, skipped, n, screened: v.screened }; v.remove(); return out;
  });
  console.log(JSON.stringify(r));
  expect(r.clouds).toBeGreaterThan(0); expect(r.covered, 'some points under the clouds').toBeGreaterThan(20);
  expect(r.missed, 'none of them turned away').toBe(0); expect(r.skipped / r.n, 'most of the map turned away at once').toBeGreaterThan(0.8);
  expect(r.screened).toBe(true);
});
