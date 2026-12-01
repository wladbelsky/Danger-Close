// Road craters (js/craters.js): a big blast on a road leaves a hole that stays, none off the road or on a bridge; a column drives
// round it (off the road if need be), never through it, and gets past
const { test, expect } = require('./support/harness');

test('a big blast on a road leaves a crater; a small one, one off the road or on a bridge does not; a second hit widens it', async ({ wp }) => {
  await wp.boot({ query: '?hour=12&seed=11&transit=0' });
  const r = await wp.run(() => {
    const N = ROADNET; let on = -1, br = -1;
    for (let k = 0; k < N.n && (on < 0 || br < 0); k++) { let b = false; N.near(N.X[k], N.Z[k], 30, j => { if (N.BR[j]) b = true; }); if (N.BR[k] && br < 0) br = k; else if (!b && !waterAt(N.X[k], N.Z[k]) && on < 0 && k > 50) on = k; }
    const at = k => new V3(N.X[k], 0, N.Z[k]), n0 = CRATERS.list.length;
    blast(at(on), 1.3); const small = CRATERS.list.length - n0;   // (the guns, the rockets: no hole)
    let off = null; for (let a = 0; a < TAU && !off; a += 0.3) { const p = new V3(N.X[on] + Math.cos(a) * 40, 0, N.Z[on] + Math.sin(a) * 40); if (!(occAt(p.x, p.z) & OCC_ROAD) && !waterAt(p.x, p.z)) off = p; }
    blast(off, 3); const offRoad = CRATERS.list.length - n0;
    const bridge = br >= 0 ? (blast(at(br), 4.6), CRATERS.list.length - n0) : 0;
    blast(at(on), 3); const made = CRATERS.list.length - n0, h = CRATERS.list[CRATERS.list.length - 1], R0 = h.R;
    blast(at(on), 3); const R1 = h.R, after = CRATERS.list.length - n0;
    __t.sim(30); const still = CRATERS.list.length;
    return { small, offRoad, bridge, hadBridge: br >= 0, made, after, R0, R1, still, life: h.t };
  });
  console.log(JSON.stringify(r));
  expect(r.small, 'a small blast').toBe(0);
  expect(r.offRoad, 'a blast off the road').toBe(0);
  if (r.hadBridge) expect(r.bridge, 'a blast on a bridge').toBe(0);
  expect(r.made, 'a 105 mm on the road').toBe(1);
  expect(r.after, 'a second hit on it makes no second crater').toBe(1);
  expect(r.R1, 'it widens').toBeGreaterThan(r.R0);
  expect(r.still, 'still there half a minute on').toBe(1);
  expect(r.life, 'and for minutes yet').toBeGreaterThan(150);
});

for (const seed of [11, 3]) test(`a column drives round a crater in its road in sight, never through it, and gets past (seed ${seed})`, async ({ wp }) => {
  await wp.boot({ query: `?hour=12&seed=${seed}&transit=0` });
  const r = await wp.run(() => {
    let base = 0, P = null;
    for (const rd of LAYOUT.roads) {   // (a paved road, no bridge, long enough)
      const n = rd.pts.length;
      if (!P && !ROAD_KINDS[rd.kind].dirt && n > 80 && !rd.br.some(Boolean)) { const p = Path.fromNodes(Array.from({ length: n }, (_, i) => base + i)); if (p.L > 300) P = p; }
      base += n;
    }
    if (!P) return null;
    const V = ['tank', 'apc', 'car'].map(t => new Vehicle(t, 'ally')), col = new Column(V); col.place(P); V[0].setPath(P, 100, true);
    for (let i = 1; i < V.length; i++) V[i].setPath(P, 100 - i * 14, true);
    const c = new V3(); P.at(170, 1, c); const h = CRATERS.spawn(c, 4.6);   // (a GBU-39's in its lane, 70 m ahead)
    for (const g of [GUNSHIP]) { g.look.copy(c); g.aim.copy(c); g.aimS.copy(c); g.ctr.copy(c); g.vel.set(0, 0, 0); g.nextWander = 1e9; } __t.sim(0.5);
    const seen = VIEW.onScreen(c, 0.5), b0 = BATTLE.stat.bypass; let into = 0, wet = 0, close = 1e9;
    for (let i = 0; i < 1200; i++) {
      col.update(0.05, true); __t.sim(0.05);
      for (const v of V) {
        const H = v.hull, a = v.yaw, cs = Math.cos(a), sn = Math.sin(a), dx = h.pos.x - (v.pos.x + cs * H.c), dz = h.pos.z - (v.pos.z + sn * H.c);
        const lx = Math.max(0, Math.abs(dx * cs + dz * sn) - H.l), lz = Math.max(0, Math.abs(-dx * sn + dz * cs) - H.w), d = Math.hypot(lx, lz);   // (the crater's centre to the hull's box)
        close = Math.min(close, d); if (d < h.R * 0.85) into++;
        if (occAt(v.pos.x, v.pos.z) & (OCC_BUILD | OCC_WATER)) wet++;
      }
    }
    const past = V.filter(v => v.s > 190).length;
    return { seen, R: h.R, into, wet, close, past, bypass: BATTLE.stat.bypass - b0 };
  });
  console.log(JSON.stringify(r));
  expect(r, 'a long paved road').not.toBeNull();
  expect(r.seen, 'in sight').toBe(true);
  expect(r.bypass, 'they went round it').toBeGreaterThanOrEqual(3);
  expect(r.into, 'samples of a hull over the bowl').toBe(0);
  expect(r.wet, 'samples in a building or water').toBe(0);
  expect(r.past, 'all three got past').toBe(3);
});

/* all the slots taken: a new crater takes the one nearest its end and moves it; a vehicle going round that one forgets it */
test('a crater slot taken over by a new one is forgotten by the traffic going round it', async ({ wp }) => {
  await wp.boot({ query: '?hour=12&seed=11&transit=0' });
  const r = await wp.run(() => {
    const N = ROADNET; let made = 0, k = 60;
    for (; k < N.n && CRATERS.list.length < CRATER.n; k += 9) { let b = false; N.near(N.X[k], N.Z[k], 30, j => { if (N.BR[j]) b = true; }); if (!b && !waterAt(N.X[k], N.Z[k]) && CRATERS.spawn(new V3(N.X[k], 0, N.Z[k]), 3)) made++; }
    if (CRATERS.list.length < CRATER.n) return { full: false };
    const h = CRATERS.list[3]; h.t = 1; const at = h.pos.clone();
    const v = new Vehicle('abrams', 'ally'); v.byp = { o: h, po: 3, d: 1, S: 8 }; v.blk = { o: h }; v.ghosts = new Set([h]);
    let p = null; for (; k < N.n && !p; k += 9) { let b = false; N.near(N.X[k], N.Z[k], 30, j => { if (N.BR[j]) b = true; }); const q = new V3(N.X[k], 0, N.Z[k]); if (!b && !waterAt(q.x, q.z) && CRATERS.list.every(o => Math.hypot(o.pos.x - q.x, o.pos.z - q.z) > 20)) p = q; }
    const n = CRATERS.spawn(p, 3), out = { full: true, same: n === h, moved: Math.hypot(h.pos.x - at.x, h.pos.z - at.z), byp: v.byp, blk: v.blk, ghost: v.ghosts.has(h), count: CRATERS.list.length };
    v.remove(); return out;
  });
  console.log(JSON.stringify(r));
  expect(r.full, 'every slot taken').toBe(true);
  expect(r.same, 'the one nearest its end makes way').toBe(true); expect(r.moved).toBeGreaterThan(20); expect(r.count).toBe(24);
  expect(r.byp, 'no longer going round it').toBe(null); expect(r.blk).toBe(null); expect(r.ghost).toBe(false);
});
