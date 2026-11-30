// Troops in by helicopter (js/insert.js): a transport lands a squad by the fight and lifts off empty
const { test, expect } = require('./support/harness');

test('a transport helicopter lands its soldiers by the fight: down onto its wheels on open ground, out by both doors, off again empty', async ({ wp }) => {
  test.setTimeout(240000);
  await wp.boot({ query: '?hour=12&seed=11&transit=0' });
  await wp.sim(8, { audio: true });
  const r = await wp.run(() => {
    BATTLE.nextHeli = 1e9; INSERT.next.ally = 1e9;   // (this one only)
    const L = GUNSHIP.look, x = L.x + 350, z = L.z, h = new Heli('mi8', 'enemy', null, new THREE.Vector3(x, groundH(x, z) + 100, z)); BATTLE.helis.push(h);
    const out = { cargo0: h.cargo }; INSERT.next.enemy = 0; let lz = null, low = 1e9, sq = null, t0 = T, landT = 0, minFoe = 1e9;
    for (let i = 0; i < 1600 && !(lz && !h.lz); i++) {
      __t.sim(0.05, { audio: true }); if (!h.alive) break;
      if (h.lz) { lz = h.lz; if (lz.q) sq = lz.q; }
      if (h.lz && h.lz.phase === 'up' && sq && !out.side) { out.squad = sq.m.length; out.side = sq.m[0] ? sq.m[0].side : null; out.near = sq.m.length ? Math.max(...sq.m.map(s => Math.hypot(s.position.x - lz.x, s.position.z - lz.z))) : -1; }   // (as it lifts off: the gunship and the allies may kill them after)
      if (lz && h.lz && h.lz.phase === 'unload') { low = Math.min(low, h.pos.y - groundH(h.pos.x, h.pos.z)); if (!landT) { landT = T; for (const u of UNITS) if (u.side === 'ally' && u.alive && u.kind !== 'heli') minFoe = Math.min(minFoe, Math.hypot(u.pos.x - h.pos.x, u.pos.z - h.pos.z)); } }
    }
    out.alive = h.alive; out.sent = !!lz; out.lzDone = lz && !h.lz; out.low = low; out.took = T - t0; out.minFoe = minFoe;
    out.cargo = h.cargo; out.stat = Object.assign({}, INSERT.stat);
    for (let i = 0; i < 60; i++) __t.sim(0.05, { audio: true }); out.up = h.pos.y - groundH(h.pos.x, h.pos.z); out.state = h.state;
    return out;
  });
  console.log(JSON.stringify(r));
  expect(r.cargo0, 'a Mi-8 carries 6–8').toBeGreaterThanOrEqual(6);
  test.skip(!r.alive, 'shot down on the way (the fight goes on round it)');
  expect(r.sent).toBe(true); expect(r.lzDone, 'done and off').toBe(true);
  expect(r.low, 'on its wheels').toBeLessThan(0.1);
  expect(r.minFoe, 'out of the other side\'s way').toBeGreaterThan(40);
  expect(r.cargo).toBe(0); expect(r.stat.out).toBeGreaterThanOrEqual(5); expect(r.side).toBe('enemy');
  expect(r.near, 'the squad round where it landed').toBeLessThan(60);
  expect(r.up, 'lifted off').toBeGreaterThan(20); expect(r.state).toBe('fly');
});
