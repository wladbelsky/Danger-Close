// Quiet time (js/peace.js): supply convoys, the pads' fuelers and crews, patrols dropped by helicopter, IR strobes at night
const { test, expect } = require('./support/harness');

test('in silence a supply convoy drives between outposts (or out to the edge) and is taken away out of sight', async ({ wp }) => {
  test.setTimeout(240000);
  await wp.boot({ query: '?hour=12&seed=11&transit=0' });
  const r = await wp.run(() => {
    PEACE.nextConvoy = 0; __t.sim(0.5);
    const J = PEACE.convoys[0]; if (!J) return { sent: false, ends: PEACE.endpoints().length };
    const v = J.col.u[0], p0 = v.pos.clone(), ids = J.col.u.map(u => u.spec.id), sides = J.col.u.map(u => u.side), quiet = PEACE.quiet(), post = !!(J.from.P || J.to.P);
    let moved = 0; for (let i = 0; i < 600; i++) { __t.sim(0.05); } moved = v.pos.distanceTo(p0);
    let gone = false; for (let i = 0; i < 160 && !gone; i++) { __t.sim(5); gone = !PEACE.convoys.includes(J); }
    return { sent: true, ids, sides, quiet, moved, gone, n: PEACE.stat.convoys, dist: Math.hypot(ROADNET.X[J.from.node] - ROADNET.X[J.to.node], ROADNET.Z[J.from.node] - ROADNET.Z[J.to.node]), post };
  });
  console.log(JSON.stringify(r));
  expect(r.sent, 'a convoy sent').toBe(true); expect(r.quiet).toBe(true);
  expect(r.ids.length).toBeGreaterThanOrEqual(3); expect(r.sides.every(s => s === 'ally')).toBe(true);
  expect(r.ids.slice(1, -1).every(id => id === 'hemtt' || id === 'fueler'), 'trucks between the escorts').toBe(true);
  expect(r.post, 'to or from an outpost').toBe(true);
  expect(r.moved, 'under way').toBeGreaterThan(60);
  expect(r.gone, 'taken away at the end of its way').toBe(true);
});

test('a fueler by every pad; its crew walk out to the helicopter once its rotor stops, one holds the hose, back before it lifts off', async ({ wp }) => {
  test.setTimeout(240000);
  await wp.boot({ query: '?hour=12&seed=11&transit=0' });
  const r = await wp.run(() => {
    const S = PEACE.pads[0], P = S.P, out = { pads: PEACE.pads.length, posts: ALLIES.posts.length, crew: S.crew.length };
    const h = P.heli; h.state = 'pad'; h.spin = 0; h.timer = 60; h.pos.set(P.pad.x, P.pad.y, P.pad.z); h.yaw = P.pad.a;
    let hose = 0, near = 0; for (let i = 0; i < 900; i++) { __t.sim(0.05); h.timer = Math.max(h.timer, 30); if (S.hose.visible) hose++; near = Math.max(near, S.crew.filter(m => Math.hypot(m.position.x - h.pos.x, m.position.z - h.pos.z) < 9).length); }
    out.hose = hose; out.near = near; out.served = PEACE.stat.served;
    h.timer = 10; for (let i = 0; i < 400; i++) __t.sim(0.05);   // (about to lift: back by the fueler)
    out.back = Math.max(...S.crew.map((m, i) => Math.hypot(m.position.x - S.rest[i][0], m.position.z - S.rest[i][1])));
    out.truckY = S.truck.position.y - groundH(S.truck.position.x, S.truck.position.z);
    return out;
  });
  console.log(JSON.stringify(r));
  expect(r.pads).toBe(r.posts); expect(r.crew).toBe(3);
  expect(r.near, 'all three round the helicopter').toBe(3);
  expect(r.hose, 'the hose out a while').toBeGreaterThan(40);
  expect(r.back, 'back at their spots').toBeLessThan(0.5);
  expect(Math.abs(r.truckY)).toBeLessThan(0.5);
});

test('in silence a transport drops a patrol in the frame, idles while it walks its loop, takes it back aboard and lifts off', async ({ wp }) => {
  test.setTimeout(300000);
  await wp.boot({ query: '?hour=12&seed=11&transit=0' });
  const r = await wp.run(() => {
    const P = ALLIES.posts[0], h = new Heli('uh60', 'ally', P.pad); h.state = 'fly'; h.pos.y += 60; h.wps = h.round(); ALLIES.helis.unshift(h);   // (the first a drop looks for)
    const cargo0 = h.cargo; PEACE.nextDrop = 0; let D = null, landed = false, inFrame = false, outN = 0, far = 0, idle = 1e9, phases = new Set();
    for (let i = 0; i < 6000; i++) {
      __t.sim(0.05); if (!D && PEACE.drop) { D = PEACE.drop; inFrame = VIEW.onScreen(new THREE.Vector3(D.L.x, groundH(D.L.x, D.L.z), D.L.z), 0); } if (!D) continue;
      if (h.lz) phases.add(h.lz.phase);
      if (h.lz && h.lz.phase === 'unload' && !landed) landed = true;
      if (h.lz && h.lz.q) { outN = Math.max(outN, h.lz.q.m.length); for (const s of h.lz.q.m) far = Math.max(far, Math.hypot(s.position.x - h.lz.x, s.position.z - h.lz.z)); }
      if (h.lz && h.lz.phase === 'wait') idle = Math.min(idle, h.spin);
      if (D && PEACE.drop !== D && !h.lz) break;   // (this drop over: not the next one)
    }
    for (let i = 0; i < 100; i++) __t.sim(0.05);
    return { sent: !!D, cargo0, cargo: h.cargo, landed, inFrame, outN, far, idle, phases: [...phases], up: h.pos.y - groundH(h.pos.x, h.pos.z), state: h.state, stat: Object.assign({}, PEACE.stat), left: PEACE.squads.reduce((n, q) => n + q.m.length, 0) };
  });
  console.log(JSON.stringify(r));
  expect(r.sent).toBe(true); expect(r.landed).toBe(true); expect(r.inFrame, 'its landing zone in the frame').toBe(true);
  expect(r.phases).toEqual(expect.arrayContaining(['in', 'down', 'unload', 'wait', 'board', 'up']));
  expect(r.outN).toBeGreaterThanOrEqual(5); expect(r.far, 'walked a loop round it').toBeGreaterThan(12);
  expect(r.idle, 'the rotor idling, no dust').toBeLessThan(15);
  expect(r.stat.boarded).toBe(r.outN); expect(r.cargo).toBe(r.cargo0); expect(r.left).toBe(0);
  expect(r.up, 'lifted off').toBeGreaterThan(20);
});

test('IR strobes at night: blinking on the allies in night vision only', async ({ wp }) => {
  test.setTimeout(180000);
  await wp.boot({ query: '?hour=0&seed=11&transit=0&mode=nv' });
  const r = await wp.run(() => {
    const L = GUNSHIP.look, q = new Squad('ally', 5, L.x, L.z, patrolLoop(L.x, L.z, 15, 40, [L.x, L.z])); PEACE.squads.push(q);
    let max = 0, min = 1e9; for (let i = 0; i < 60; i++) { __t.sim(0.05); frameFx(); const n = PEACE.strobes.live.length; max = Math.max(max, n); min = Math.min(min, n); }
    const gNV = PEACE.strobes.mesh.material.uniforms.uGain.value;
    SENSOR.set('wh'); frameFx(); const gWH = PEACE.strobes.mesh.material.uniforms.uGain.value, nWH = PEACE.strobes.live.length;
    SENSOR.set('tv'); frameFx(); const gTV = PEACE.strobes.mesh.material.uniforms.uGain.value;
    return { max, min, gNV, gWH, gTV, nWH };
  });
  console.log(JSON.stringify(r));
  expect(r.max, 'some lit').toBeGreaterThan(0); expect(r.min, 'blinking: not all at once').toBeLessThan(r.max);
  expect(r.gNV).toBe(1); expect(r.gWH).toBe(0); expect(r.gTV).toBe(0); expect(r.nWH).toBe(0);
});

test('a patrol drop still on its way in when a fight starts is called back: no landing in it, the squad stays aboard', async ({ wp }) => {
  test.setTimeout(240000);
  await wp.boot({ query: '?hour=12&seed=11&transit=0' });
  const r = await wp.run(() => {
    const P = ALLIES.posts[0], h = new Heli('uh60', 'ally', P.pad); h.state = 'fly'; h.pos.y += 60; h.wps = h.round(); ALLIES.helis.unshift(h);
    const cargo0 = h.cargo; PEACE.nextDrop = 0; let D = null;
    for (let i = 0; i < 2000 && !D; i++) { __t.sim(0.05); if (PEACE.drop && PEACE.drop.h === h) D = PEACE.drop; }
    if (!D) return null;
    let phase = null, landed = false;
    for (let i = 0; i < 600 && !(AUD.combat && !PEACE.drop); i++) { __t.sim(0.05, { audio: true }); if (h.lz === D.L) { phase = h.lz.phase; if (phase === 'unload') landed = true; } }
    for (let i = 0; i < 300; i++) __t.sim(0.05, { audio: true });
    return { combat: AUD.combat, phase, landed, drop: !!PEACE.drop, called: PEACE.stat.called, cargo0, cargo: h.cargo, out: PEACE.squads.reduce((n, q) => n + q.m.length, 0), lz: !!h.lz && h.lz === D.L && h.lz.phase !== 'up' };
  });
  console.log(JSON.stringify(r));
  expect(r, 'a drop sent').toBeTruthy();
  test.skip(r.landed, 'it landed before the fight was armed');
  expect(r.combat).toBe(true); expect(r.called).toBe(1); expect(r.drop).toBe(false); expect(r.lz).toBe(false);
  expect(r.out, 'nobody out').toBe(0); expect(r.cargo).toBe(r.cargo0);
});
