// The big guns in frame: shown only while selected, a shot kicks and heats the barrel, nothing recompiles
const { test, expect } = require('./support/harness');

test('the barrels show while their weapons are enabled; a shot recoils and heats one; no new programs', async ({ wp }) => {
  await wp.boot({ query: '?hour=11&seed=11&transit=0&weapons=g25&auto=0' });
  expect(await wp.run(() => { __t.sim(1); __t.render(); return Object.values(GUNS.models).some(g => g.root.visible); }), 'no barrel with only the 25 mm').toBe(false);
  await wp.goto('?hour=11&seed=11&transit=0&weapons=g25,h105,rail&auto=0');
  const r = await wp.run(() => {
    ARMS.select('g25'); __t.sim(1); __t.render();
    const p0 = renderer.info.programs.length, both = Object.values(GUNS.models).every(g => g.root.visible), apart = GUNS.models.h105.root.position.distanceTo(GUNS.models.rail.root.position);
    const g = GUNS.models.h105, h0 = g.heat.value;
    GUNS.shot('h105'); __t.sim(0.04); __t.render(); const kick = g.rec, flash = GUNS.flash.live.length, heat = g.heat.value - h0;
    __t.sim(3); const back = g.rec;
    for (const m of ['wh', 'bh', 'nv', 'tv']) { SENSOR.set(m); GUNS.shot('h105'); GUNS.shot('rail'); __t.sim(0.04); __t.render(); }
    return { both, apart, kick, flash, heat, back, progs: renderer.info.programs.length - p0 };
  });
  expect(r.both, 'both barrels').toBe(true); expect(r.apart).toBeGreaterThan(0.4);
  expect(r.kick).toBeGreaterThan(0.3); expect(r.flash).toBeGreaterThan(0); expect(r.heat).toBeGreaterThan(0.05); expect(r.back).toBe(0);
  expect(r.progs, 'programs compiled after the start').toBe(0);
});

test('the barrels are fixed to the aircraft: the sensor looking down lifts them; a shot starts at the muzzle on the screen', async ({ wp }) => {
  await wp.boot({ query: '?hour=11&seed=11&transit=0&weapons=h105&auto=0' });
  const r = await wp.run(() => {
    const g = GUNS.models.h105, scr = () => { GUNS.pose(); return g.root.localToWorld(new THREE.Vector3(0, 0, g.muzzle)).project(GUNS.cam); };
    const slew = (m) => { const c = GUNSHIP.ctr, dx = camera.position.x - c.x, dz = camera.position.z - c.z, d = Math.hypot(dx, dz); GUNSHIP.nextWander = 1e9; GUNSHIP.vel.set(0, 0, 0); GUNSHIP.look.set(c.x + dx / d * m, 0, c.z + dz / d * m); GUNSHIP.aim.copy(GUNSHIP.look); GUNSHIP.aimS.copy(GUNSHIP.look); __t.sim(0.05); };
    __t.sim(1); slew(0); const y0 = scr().y;
    slew(100); const yDown = scr().y;
    slew(0); const m = scr(), w = GUNS.muzzleAt('h105', new THREE.Vector3(), 45).project(camera);
    CFG.zoom = 160; __t.sim(2); const zin = scr(); CFG.zoom = 100; __t.sim(2);
    return { zout: Math.hypot(m.x, m.y), zin: Math.hypot(zin.x, zin.y), y0, yDown, dx: Math.abs(w.x - m.x), dy: Math.abs(w.y - m.y), via: BATTLE.muzzle(new THREE.Vector3()).distanceTo(camera.position) };
  });
  expect(r.yDown - r.y0, 'looking down lifts the barrel in the frame (held under GUN_TOP)').toBeGreaterThan(0.1);
  expect(r.zin, 'zoomed in: the muzzle moves out towards the edge').toBeGreaterThan(r.zout * 1.3);
  expect(r.dx).toBeLessThan(0.1); expect(r.dy).toBeLessThan(0.1); expect(r.via).toBeCloseTo(45, 0);
});

test('the fight fires the visible gun', async ({ wp }) => {
  await wp.boot({ query: '?hour=11&seed=11&weather=clear&weapons=h105&auto=0' });
  const r = await wp.run(() => { const h0 = GUNS.models.h105.heat.value; let kicks = 0; for (let i = 0; i < 1200 && BATTLE.stat.shots < 3; i++) { __t.sim(0.05, { audio: true }); if (GUNS.models.h105.recT != null) kicks++; } return { shots: BATTLE.stat.shots, kicks, heat: GUNS.models.h105.heat.value - h0 }; });
  expect(r.shots).toBeGreaterThan(0); expect(r.kicks).toBeGreaterThan(0); expect(r.heat).toBeGreaterThan(0);
});

test('looking far down or to the nose, the barrels stay at the bottom and never reach the lens', async ({ wp }) => {
  await wp.boot({ query: '?hour=11&seed=11&transit=0&weapons=h105,rail&auto=0' });
  const r = await wp.run(() => {
    const slew = (m, side) => { const c = GUNSHIP.ctr, dx = camera.position.x - c.x, dz = camera.position.z - c.z, d = Math.hypot(dx, dz); GUNSHIP.nextWander = 1e9; GUNSHIP.vel.set(0, 0, 0); GUNSHIP.look.set(c.x + dx / d * m - dz / d * side, 0, c.z + dz / d * m + dx / d * side); GUNSHIP.aim.copy(GUNSHIP.look); GUNSHIP.aimS.copy(GUNSHIP.look); __t.sim(0.05); };
    __t.sim(1.5); const out = [];
    for (const [m, side] of [[0, 0], [150, 0], [250, 0], [0, 150], [0, -150], [200, 150], [200, -150]]) for (const zoom of [60, 100, 160]) {
      CFG.zoom = zoom; slew(m, side); __t.sim(1.5); slew(m, side); GUNS.pose();
      let top = -9, near = 9;
      for (const g of Object.values(GUNS.models)) { if (!g.root.visible) continue; for (let z = -1.6; z <= g.muzzle; z += 0.2) {
        const p = g.root.localToWorld(new THREE.Vector3(0, 0, z)), v = p.clone().applyMatrix4(GUNS.cam.matrixWorldInverse), n = p.clone().project(GUNS.cam);
        near = Math.min(near, v.length()); if (v.z < 0 && Math.abs(n.x) < 1 && Math.abs(n.y) < 1) top = Math.max(top, n.y); } }
      out.push({ m, side, zoom, top: +top.toFixed(2), near: +near.toFixed(2) });
    }
    return out;
  });
  for (const o of r) { expect(o.top, `the barrels' highest point in the frame, ${JSON.stringify(o)}`).toBeLessThan(-0.1); expect(o.near, `the lens never inside a barrel (their radius is under 0.16), ${JSON.stringify(o)}`).toBeGreaterThan(0.3); }
});

test('the guns with no barrel in the frame fire from beside the lens: in from the right edge, low down, on the centre a step later', async ({ wp }) => {
  await wp.boot({ query: '?hour=11&seed=11&weather=clear&transit=0&weapons=g25,g30,b40,las&auto=0' });
  const r = await wp.run(() => {
    __t.sim(1); const at = {};
    for (const id of ['g25', 'g30', 'b40', 'las']) { ARMS.select(id); const p = BATTLE.muzzle(new THREE.Vector3()), d = p.distanceTo(camera.position); p.project(camera); at[id] = { x: p.x, y: p.y, d }; }
    ARMS.select('g25'); const spawn = FX.tracers.spawn, starts = [], items = [], later = [];
    FX.tracers.spawn = function (p, v, o) { const it = spawn.apply(this, arguments); if (o && o.color === 0xffc070) { starts.push(p.clone().project(camera)); items.push(it); } return it; };
    for (let i = 0; i < 1200 && starts.length < 10; i++) { const k = items.length; __t.sim(0.05, { audio: true }); for (let j = 0; j < k; j++) if (!items[j].seen) { items[j].seen = true; later.push(items[j].p.clone().project(camera)); } }
    FX.tracers.spawn = spawn;
    return { at, n: starts.length, right: starts.filter(s => s.x > 1 && s.y < 0).length, inward: later.filter(s => Math.abs(s.x) < 0.5).length, later: later.length };
  });
  for (const id in r.at) { const a = r.at[id]; expect(a.x, id).toBeGreaterThan(1); expect(a.x, id).toBeLessThan(1.2); expect(a.y, id).toBeLessThan(0); expect(a.d, id).toBeLessThan(35); }
  expect(r.n).toBeGreaterThanOrEqual(10); expect(r.right, 'the 25 mm\'s rounds from the right edge').toBe(r.n);
  expect(r.inward, 'a step on: well in towards the centre').toBe(r.later);
});

/* how much of the picture they cover: rendered white on black (the guns' scene alone) at small and wide frames, a tall one, the zoom's
   ends, the sensor slewed every way. They covered up to 59 % of the bottom right quarter (a tall frame zoomed out: a wide lens brought
   the breech ends, close to the lens, into the picture); now a quarter of it at most */
test('the barrels never cover much of the picture, whatever the frame, the zoom and the slew', async ({ wp }) => {
  const out = [];
  for (const [w, h] of [[1280, 720], [960, 720], [720, 1280], [1600, 450]]) {
    await wp.page.setViewportSize({ width: w, height: h });
    await wp.boot({ query: '?hour=11&seed=11&transit=0&weapons=g25,h105,rail&auto=0' });
    out.push(...await wp.run(() => {
      window.dispatchEvent(new Event('resize'));
      const slew = (m, side) => { const c = GUNSHIP.ctr, dx = camera.position.x - c.x, dz = camera.position.z - c.z, d = Math.hypot(dx, dz); GUNSHIP.nextWander = 1e9; GUNSHIP.vel.set(0, 0, 0); GUNSHIP.look.set(c.x + dx / d * m - dz / d * side, 0, c.z + dz / d * m + dx / d * side); GUNSHIP.aim.copy(GUNSHIP.look); GUNSHIP.aimS.copy(GUNSHIP.look); __t.sim(0.05); };
      const W = 160, H = Math.round(W / camera.aspect), rt = new THREE.WebGLRenderTarget(W, H), px = new Uint8Array(W * H * 4), white = new THREE.MeshBasicMaterial({ color: 0xffffff });
      const cover = () => {
        GUNS.pose(); const S = GUNS.scene; S.overrideMaterial = white; renderer.setRenderTarget(rt); renderer.setClearColor(0, 1); renderer.clear(); renderer.render(S, GUNS.cam); renderer.readRenderTargetPixels(rt, 0, 0, W, H, px); renderer.setRenderTarget(null); S.overrideMaterial = null;
        let n = 0, q = 0; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (px[(y * W + x) * 4] > 128) { n++; if (x >= W / 2 && y < H / 2) q++; }
        return { all: n / (W * H), quad: q / (W * H / 4) };
      };
      __t.sim(1.5); const o = [];
      for (const zoom of [50, 100, 200]) for (const [m, side] of [[0, 0], [-150, 0], [150, 0], [0, 150], [0, -150]]) { CFG.zoom = zoom; slew(m, side); __t.sim(2); slew(m, side); o.push({ zoom, m, side, ...cover() }); }
      rt.dispose(); white.dispose(); return o;
    }).then(o => o.map(x => ({ w, h, ...x }))));
  }
  for (const o of out) { expect(o.quad, `share of the bottom right quarter, ${JSON.stringify(o)}`).toBeLessThan(0.25); expect(o.all, `share of the frame, ${JSON.stringify(o)}`).toBeLessThan(0.07); }
  expect(out.some(o => o.all > 0.005), 'they do show').toBe(true);
});
