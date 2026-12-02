// Review sheets for the current stage → test-results/: layout-maps.png (top-down maps of 4 seeds), layout-spots-<seed>.png
// (stills of the town, a village, the station, a bridge, a lake, fields, a farm, the line), layout-town.png (the town in
// four modes, day and night), layout-metrics.json (generation time, draw calls)
// A mode set here is set as by a click ((SENSOR.manual = true, SENSOR).set): else the auto vision turns it back at the next step (white-hot at night).
const { test } = require('../tests/support/harness');
const fs = require('fs'), path = require('path');
const OUT = path.join(__dirname, '..', 'test-results');
const save = (name, url) => { fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(path.join(OUT, name), Buffer.from(url.split(',')[1], 'base64')); };
const SEEDS = [11, 23, 47, 71];
const Q = s => `?hour=11&hud=0&seed=${s}&az=135&season=summer`;

/* a top-down map of the current world (2 m occupancy, 4 m heights) */
function drawMap(N) {
  const c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'), im = g.createImageData(N, N);
  let lo = 1e9, hi = -1e9; for (const v of MAP.h) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
  const lu = LAYOUT.landuse.getContext('2d').getImageData(0, 0, OCC_N, OCC_N).data;
  for (let j = 0, k = 0; j < N; j++) for (let i = 0; i < N; i++, k += 4) {
    const x = -MAP_HALF + (i + 0.5) / N * 2 * MAP_HALF, z = -MAP_HALF + (j + 0.5) / N * 2 * MAP_HALF, h = (groundH(x, z) - lo) / (hi - lo), sh = 1 + (groundH(x - 6, z - 6) - groundH(x + 6, z + 6)) * 0.12;
    const o = occAt(x, z), w = waterAt(x, z), f = MAP.sample(MAP.forest, x, z), li = (Math.floor((z + MAP_HALF) / 2) * OCC_N + Math.floor((x + MAP_HALF) / 2)) * 4;
    let r = (90 + 80 * h) * 0.78 * sh, gg = (90 + 80 * h) * sh, b = (90 + 80 * h) * 0.5 * sh;
    if (f > 0.5) { r = 30; gg = 62 + 20 * h; b = 34; }
    if (lu[li] > 128) { const cb = lu[li + 2] / 255; [r, gg, b] = cb < 0.25 ? [200, 176, 92] : cb < 0.5 ? [110, 150, 60] : cb < 0.75 ? [170, 160, 100] : [130, 100, 70]; }
    if (o & OCC_YARD) { r = r * 0.6 + 70; gg = gg * 0.6 + 64; b = b * 0.6 + 50; }
    if (w === 1 || w === 2 || (o & OCC_WATER)) { r = 40; gg = 80; b = 120; }
    if (o & OCC_RAIL) { r = 70; gg = 50; b = 40; }
    if (o & OCC_ROAD) { r = gg = b = 235; }
    if (o & OCC_BUILD) { r = 200; gg = 60; b = 50; }
    im.data[k] = r; im.data[k + 1] = gg; im.data[k + 2] = b; im.data[k + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  g.font = '600 13px Consolas, monospace'; g.fillStyle = '#000'; g.fillRect(4, 4, 330, 20); g.fillStyle = '#fff';
  g.fillText(`seed ${MAP.seed}: ${LAYOUT.towns.length} towns, ${LAYOUT.buildings.length} bldg, ${LAYOUT.lakes.length} lakes${LAYOUT.rivers.length ? ', river' : ''}, ${LAYOUT.fields.length} fields`, 9, 18);
  return c.toDataURL('image/png');
}

test('maps', async ({ wp }) => {
  const tiles = [];
  for (const s of SEEDS) { if (!tiles.length) await wp.boot({ query: Q(s) }); else await wp.goto(Q(s)); tiles.push(await wp.run(`(${drawMap})(720)`)); }
  save('layout-maps.png', await wp.run(async (tiles) => {
    const c = document.createElement('canvas'); c.width = c.height = 1440; const g = c.getContext('2d');
    for (let i = 0; i < tiles.length; i++) { const im = new Image(); im.src = tiles[i]; await im.decode(); g.drawImage(im, (i % 2) * 720, (i >> 1) * 720); }
    return c.toDataURL('image/png');
  }, tiles));
});

for (const s of [11, 47]) test(`spots ${s}`, async ({ wp }) => {
  await wp.boot({ query: Q(s) });
  save(`layout-spots-${s}.png`, await wp.run(() => {
    const W = 640, H = 360, spots = LAYOUT.spots(), names = ['town', 'village', 'station', 'bridge', 'lake', 'fields', 'farm', 'rail'].filter(n => spots[n]);
    const c = document.createElement('canvas'); c.width = W * 3; c.height = H * Math.ceil(names.length / 3); const g = c.getContext('2d');
    names.forEach((n, i) => {
      const [x, z] = spots[n]; CAM_TGT.set(x, groundH(x, z), z); CFG.zoom = n === 'town' || n === 'fields' ? 60 : 100; updateCamera(); renderFrame();
      g.drawImage(renderer.domElement, (i % 3) * W, Math.floor(i / 3) * H, W, H);
      g.font = '600 15px Consolas, monospace'; g.fillStyle = '#000'; g.fillRect((i % 3) * W + 8, Math.floor(i / 3) * H + 8, 110, 24); g.fillStyle = '#fff'; g.fillText(n.toUpperCase(), (i % 3) * W + 14, Math.floor(i / 3) * H + 25);
    });
    return c.toDataURL('image/png');
  }));
});

test('junctions', async ({ wp }) => {
  await wp.boot({ query: Q(11) });
  save('layout-junctions.png', await wp.run(() => {
    const W = 640, H = 360, T0 = LAYOUT.towns[0], J = LAYOUT.junctions.filter(j => j.paved).sort((a, b) => Math.hypot(a.x - T0.x, a.z - T0.z) - Math.hypot(b.x - T0.x, b.z - T0.z));
    const pick = [J[0], J[3], J[7], J[12], J[J.length >> 1], J[J.length - 1]].filter(Boolean), c = document.createElement('canvas'); c.width = W * 3; c.height = H * 2; const g = c.getContext('2d');
    CFG.zoom = 220; updateCamera();
    pick.forEach((j, i) => { CAM_TGT.set(j.x, groundH(j.x, j.z), j.z); CAM_CTR.copy(CAM_TGT); updateCameraPose(); renderFrame(); g.drawImage(renderer.domElement, (i % 3) * W, (i / 3 | 0) * H, W, H); });
    return c.toDataURL('image/png');
  }));
});

test('crossings', async ({ wp }) => {
  await wp.boot({ query: Q(11) });
  save('layout-crossings.png', await wp.run(() => {
    const W = 640, H = 360, R = LAYOUT.rail, hits = [];
    for (const r of LAYOUT.roads) { if (r.kind === 'track') continue; for (const p of r.pts) if (R.pts.some(q => Math.hypot(q[0] - p[0], q[1] - p[1]) < 3) && !hits.some(h => Math.hypot(h[0] - p[0], h[1] - p[1]) < 40)) hits.push(p); }
    const c = document.createElement('canvas'); c.width = W * 3; c.height = H * 2; const g = c.getContext('2d'); CFG.zoom = 220; updateCamera();
    hits.slice(0, 6).forEach(([x, z], i) => { CAM_TGT.set(x, groundH(x, z), z); CAM_CTR.copy(CAM_TGT); updateCameraPose(); renderFrame(); g.drawImage(renderer.domElement, (i % 3) * W, (i / 3 | 0) * H, W, H); });
    g.font = '600 15px Consolas, monospace'; g.fillStyle = '#000'; g.fillRect(8, 8, 160, 24); g.fillStyle = '#fff'; g.fillText(`${hits.length} crossings`, 14, 25);
    return c.toDataURL('image/png');
  }));
});

test('town in four modes', async ({ wp }) => {
  await wp.boot({ query: Q(11) });
  save('layout-town.png', await wp.run(() => {
    const W = 960, H = 540, c = document.createElement('canvas'); c.width = W * 2; c.height = H * 2; const g = c.getContext('2d'), [x, z] = LAYOUT.spots().town;
    CAM_TGT.set(x + 40, groundH(x + 40, z + 30), z + 30); CFG.zoom = 80; updateCamera();
    [['tv', 11], ['wh', 11], ['nv', 23.5], ['tv', 23.5]].forEach(([m, h], i) => {
      CFG.fixedHour = h; (SENSOR.manual = true, SENSOR).set(m); updateEnvironment(); renderFrame(); g.drawImage(renderer.domElement, (i % 2) * W, (i >> 1) * H, W, H);
      g.font = '600 18px Consolas, monospace'; g.fillStyle = '#000'; g.fillRect((i % 2) * W + 12, (i >> 1) * H + 12, 170, 30); g.fillStyle = '#fff'; g.fillText(`${SENSOR_LABEL[m]} ${h < 20 ? 'DAY' : 'NIGHT'}`, (i % 2) * W + 22, (i >> 1) * H + 33);
    });
    return c.toDataURL('image/png');
  }));
});

test('metrics', async ({ wp }) => {
  const out = [];
  for (const s of SEEDS) {
    if (!out.length) await wp.boot({ query: Q(s) }); else await wp.goto(Q(s));
    out.push(await wp.run(() => {
      const res = { seed: MAP.seed, genMs: Math.round(MAP.genMs), layoutMs: Math.round(LAYOUT.ms), buildings: LAYOUT.buildings.length, trees: TERRAIN.trees };
      renderer.info.autoReset = false; const [x, z] = LAYOUT.spots().town; CAM_TGT.set(x, groundH(x, z), z);
      for (const zm of [55, 100]) {
        CFG.zoom = zm; updateCamera(); renderer.info.reset(); renderer.shadowMap.autoUpdate = false; renderFrame();
        const main = { calls: renderer.info.render.calls - 1, tris: renderer.info.render.triangles - 2 }; renderer.shadowMap.autoUpdate = true; renderer.info.reset(); renderFrame();
        res['town_z' + zm] = { main, shadow: { calls: renderer.info.render.calls - 1 - main.calls, tris: renderer.info.render.triangles - 2 - main.tris } };
      }
      renderer.info.autoReset = true; return res;
    }));
  }
  fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(path.join(OUT, 'layout-metrics.json'), JSON.stringify(out, null, 1));
});

/* stage 4: the HUD over the town with the dummies' brackets, in four modes (whole-page screenshots: the HUD is canvas + DOM) */
async function sheet(wp, shots, cols, name) {
  save(name, await wp.run(async ([shots, cols]) => {
    const ims = []; for (const s of shots) { const im = new Image(); im.src = 'data:image/png;base64,' + s; await im.decode(); ims.push(im); }
    const W = ims[0].width, H = ims[0].height, c = document.createElement('canvas'); c.width = W * cols; c.height = H * Math.ceil(ims.length / cols);
    const g = c.getContext('2d'); ims.forEach((im, i) => g.drawImage(im, (i % cols) * W, Math.floor(i / cols) * H)); return c.toDataURL('image/png');
  }, [shots, cols]));
}
const aimAtDummies = () => {
  const d = o => Math.hypot(o.obj.position.x - GUNSHIP.home.x, o.obj.position.z - GUNSHIP.home.z), near = TRACKS.filter(o => d(o) < 300);   // (the nearest track to the start, an ally first; none within 300 m: the nearest at all)
  const t = (near.length ? near.sort((a, b) => (a.side === 'enemy') - (b.side === 'enemy')) : TRACKS.slice().sort((a, b) => d(a) - d(b)))[0];
  const e = TRACKS.find(o => o.side === 'enemy' && Math.hypot(o.obj.position.x - t.obj.position.x, o.obj.position.z - t.obj.position.z) < 160);
  const p = e ? t.obj.position.clone().lerp(e.obj.position, 0.5) : t.obj.position;
  GUNSHIP.look.copy(p); GUNSHIP.aim.copy(p); GUNSHIP.aimS.copy(p); GUNSHIP.vel.set(0, 0, 0); GUNSHIP.nextWander = 1e9; CFG.zoom = e ? 60 : 100; __t.sim(2);
};
test('hud in four modes', async ({ wp }) => {
  await wp.page.setViewportSize({ width: 1600, height: 900 });
  await wp.boot({ query: '?hour=11&seed=11&spot=town&transit=0&season=summer&weapons=all' });
  await wp.run(`(${aimAtDummies})()`);
  const shots = [];
  for (const [m, h, wpn] of [['tv', 11, 'g25'], ['wh', 11, 'h105'], ['nv', 23.5, 'hf'], ['bh', 23.5, 'rail']]) {
    await wp.run(([m, h, wpn]) => { CFG.fixedHour = h; (SENSOR.manual = true, SENSOR).set(m); HUD.markModes(); ARMS.select(wpn); HUD.markArms(); updateEnvironment(); __t.sim(3); HUD.domT = 0; __t.render(); }, [m, h, wpn]);
    shots.push((await wp.page.screenshot()).toString('base64'));
  }
  await sheet(wp, shots, 2, 'hud-modes.png');
});
test('transit', async ({ wp }) => {
  await wp.page.setViewportSize({ width: 1280, height: 720 });
  await wp.boot({ query: '?hour=15&seed=11&spot=town&transit=0&season=summer' });
  await wp.run(() => { GUNSHIP.startTransit(); });
  const shots = [];
  for (let i = 0; i < 6; i++) { await wp.run((i) => { if (i) __t.sim(GUNSHIP.tr ? GUNSHIP.tr.dur / 5 : 3); __t.render(); }, i); shots.push((await wp.page.screenshot()).toString('base64')); }
  await sheet(wp, shots, 3, 'hud-transit.png');
});
test('stations', async ({ wp }) => {
  const tiles = [];
  for (const s of [5, 8, 13, 21, 34, 55]) {
    if (!tiles.length) await wp.boot({ query: Q(s) + '&transit=0' }); else await wp.goto(Q(s) + '&transit=0');
    tiles.push(await wp.run(() => {
      const S = LAYOUT.station; if (!S) return null; let bend = 0; for (const g of S.segs) bend = Math.max(bend, Math.abs(angleWrap(g.a - S.a)));
      GUNSHIP.look.set(S.x, 0, S.z); GUNSHIP.aim.copy(GUNSHIP.look); GUNSHIP.ctr.copy(GUNSHIP.look); GUNSHIP.aimS.copy(GUNSHIP.look); GUNSHIP.nextWander = 1e9; CFG.zoom = 120; __t.sim(3); renderFrame();
      const c = document.createElement('canvas'); c.width = 640; c.height = 360; const g = c.getContext('2d'); g.drawImage(renderer.domElement, 0, 0, 640, 360);
      g.font = '600 15px Consolas, monospace'; g.fillStyle = '#000'; g.fillRect(8, 8, 230, 24); g.fillStyle = '#fff'; g.fillText(`seed ${MAP.seed} bend ${(bend / DEG).toFixed(1)}°`, 14, 25);
      return c.toDataURL('image/png');
    }));
  }
  save('stations.png', await wp.run(async (tiles) => {
    const c = document.createElement('canvas'); c.width = 1920; c.height = 720; const g = c.getContext('2d');
    for (let i = 0; i < tiles.length; i++) if (tiles[i]) { const im = new Image(); im.src = tiles[i]; await im.decode(); g.drawImage(im, (i % 3) * 640, (i / 3 | 0) * 360); }
    return c.toDataURL('image/png');
  }, tiles));
});

/* stage 5: every model of both sides in a row along a street next to the houses (the scale), in TV and white-hot */
const lookAt = (x, z, zoom) => { GUNSHIP.look.set(x, groundH(x, z), z); GUNSHIP.aim.copy(GUNSHIP.look); GUNSHIP.ctr.copy(GUNSHIP.look); GUNSHIP.aimS.copy(GUNSHIP.look); GUNSHIP.vel.set(0, 0, 0); GUNSHIP.nextWander = 1e9; CFG.zoom = zoom; __t.sim(2.5); };
test('units lineup', async ({ wp }) => {
  await wp.page.setViewportSize({ width: 1600, height: 900 });
  await wp.boot({ query: '?hour=11&seed=11&spot=town&transit=0&season=summer&az=120' });
  await wp.run(`(${lookAt.toString()}, 0)`);
  await wp.run(() => {
    ALLIES.update = () => {};
    const T0 = LAYOUT.towns[0], r = LAYOUT.roads.filter(r => r.kind === 'street').sort((a, b) => Math.hypot(a.pts[0][0] - T0.x, a.pts[0][1] - T0.z) - Math.hypot(b.pts[0][0] - T0.x, b.pts[0][1] - T0.z))[0];
    const P = r.pts, i0 = Math.min(6, P.length - 1), list = [];
    for (const side of ['ally', 'enemy']) for (const k of ['tank', 'apc', 'car', 'heli']) for (const id of UNIT_LIST[side][k]) list.push([side, k, UNIT_VARIANTS[id].build]);
    window.__L = { pts: P.slice(i0, i0 + list.length * 3 + 6) };
    list.forEach(([side, k, b], n) => {
      const p = P[Math.min(P.length - 2, i0 + n * 3)], q = P[Math.min(P.length - 1, i0 + n * 3 + 1)], g = b(); if (k !== 'heli') g.scale.setScalar(ARMOR_SCALE);
      const nx = -(q[1] - p[1]), nz = q[0] - p[0], L = Math.hypot(nx, nz), off = side === 'ally' ? 2 : -2;
      g.position.set(p[0] + nx / L * off * (k === 'heli' ? 4 : 1), 0, p[1] + nz / L * off * (k === 'heli' ? 4 : 1)); g.position.y = groundH(g.position.x, g.position.z); g.rotation.y = -Math.atan2(q[1] - p[1], q[0] - p[0]); scene.add(g); TRACKS.push({ obj: g, side, inf: false, h: 2 });
    });
    const e = P[Math.min(P.length - 1, i0 + list.length * 3)];
    for (let i = 0; i < 8; i++) { const s = INF.add(i < 4 ? 'ally' : 'enemy', e[0] + (i % 4) * 1.2, e[1] + (i < 4 ? 3 : -3)); s.a = 0.6; }
    const m = P[Math.min(P.length - 1, i0 + Math.floor(list.length * 1.5))]; window.__L.c = m;
  });
  const shots = [];
  for (const [m, zoom] of [['tv', 70], ['wh', 70], ['tv', 220], ['wh', 220]]) {
    await wp.run(([m, zoom]) => { const c = window.__L.c; (SENSOR.manual = true, SENSOR).set(m); HUD.markModes(); updateEnvironment(); GUNSHIP.look.set(c[0], groundH(c[0], c[1]), c[1]); GUNSHIP.aim.copy(GUNSHIP.look); GUNSHIP.ctr.copy(GUNSHIP.look); GUNSHIP.aimS.copy(GUNSHIP.look); GUNSHIP.vel.set(0, 0, 0); CFG.zoom = zoom; __t.sim(2.5); __t.render(); }, [m, zoom]);
    shots.push((await wp.page.screenshot()).toString('base64'));
  }
  await sheet(wp, shots, 2, 'units-lineup.png');
});
/* stage 5: the patrols — an outpost, a column on the road, a helicopter up, the fireteam, night vision and white-hot */
test('patrols', async ({ wp }) => {
  await wp.page.setViewportSize({ width: 1280, height: 720 });
  await wp.boot({ query: '?hour=11&seed=11&spot=outpost&transit=0&season=summer' });
  const shots = [], at = async (fn, arg) => { await wp.run(fn, arg); shots.push((await wp.page.screenshot()).toString('base64')); };
  const follow = (o) => { const p = o.position || o; GUNSHIP.look.set(p.x, groundH(p.x, p.z), p.z); GUNSHIP.aim.copy(GUNSHIP.look); GUNSHIP.ctr.copy(GUNSHIP.look); GUNSHIP.aimS.copy(GUNSHIP.look); GUNSHIP.vel.set(0, 0, 0); GUNSHIP.nextWander = 1e9; };
  await wp.run(`window.__follow = ${follow.toString()}`);
  await at(() => { CFG.zoom = 70; const o = LAYOUT.outposts[0]; __follow({ x: o.x, z: o.z }); __t.sim(2); __t.render(); });
  await at(() => { const P = ALLIES.posts[0]; P.timer = 0; __t.sim(40, {}); CFG.zoom = 100; __follow(P.col.u[0].obj); __t.sim(0.05); __t.render(); });
  await at(() => { const h = ALLIES.helis[0]; h.timer = 0; for (let i = 0; i < 200 && h.state !== 'fly'; i++) __t.sim(0.5); __t.sim(4); CFG.zoom = 90; const up = h.pos.y - groundH(h.pos.x, h.pos.z); __follow({ x: h.pos.x - Math.cos(camAz) * up, z: h.pos.z - Math.sin(camAz) * up }); __t.sim(0.05); __t.render(); });
  await at(() => { const s = ALLIES.squads[0].m[1]; CFG.zoom = 230; __follow(s); __t.sim(0.05); __t.render(); });
  await at(() => { CFG.fixedHour = 23.5; (SENSOR.manual = true, SENSOR).set('nv'); HUD.markModes(); updateEnvironment(); const o = LAYOUT.outposts[0]; CFG.zoom = 80; __follow({ x: o.x, z: o.z }); __t.sim(0.05); __t.render(); });
  await at(() => { (SENSOR.manual = true, SENSOR).set('wh'); HUD.markModes(); updateEnvironment(); const P = ALLIES.posts[0]; CFG.zoom = 110; __follow(P.col.u[0].obj); __t.sim(0.05); __t.render(); });
  await sheet(wp, shots, 3, 'units-patrols.png');
});

/* stage 6: the fight as the camera sees it (the music armed it; the frames are whatever the gunship looks at) */
const afterShot = () => { const n = BATTLE.stat.shots; for (let i = 0; i < 400 && BATTLE.stat.shots === n; i++) __t.sim(0.05, { audio: true }); __t.sim(0.4, { audio: true }); __t.render(); };
test('battle', async ({ wp }) => {
  await wp.page.setViewportSize({ width: 1280, height: 720 });
  await wp.boot({ query: '?hour=11&seed=11&season=summer' });
  const shots = [], snap = async () => shots.push((await wp.page.screenshot()).toString('base64')), at = async (fn, arg) => { await wp.run(fn, arg); await snap(); };
  await wp.run(`window.__shot = ${afterShot.toString()}`);
  await at(() => { __t.sim(5.5, { audio: true }); if (BATTLE.base) GUNSHIP.goTo({ n: 'obj', x: BATTLE.base.x, z: BATTLE.base.z }); for (let i = 0; i < 600 && GUNSHIP.state === 'transit'; i++) __t.sim(0.05, { audio: true }); __t.sim(1.5, { audio: true }); __shot(); });
  await at(() => { __t.sim(8, { audio: true }); (SENSOR.manual = true, SENSOR).set('wh'); HUD.markModes(); updateEnvironment(); __shot(); });
  await at(() => { __t.sim(25, { audio: true }); (SENSOR.manual = true, SENSOR).set('tv'); HUD.markModes(); updateEnvironment(); __shot(); });
  await at(() => { __t.sim(60, { audio: true }); (SENSOR.manual = true, SENSOR).set('bh'); HUD.markModes(); updateEnvironment(); __shot(); });
  await at(() => { __t.sim(40, { audio: true }); CFG.fixedHour = 23.5; (SENSOR.manual = true, SENSOR).set('nv'); HUD.markModes(); updateEnvironment(); __shot(); });
  await at(() => { CFG.fixedHour = 11; (SENSOR.manual = true, SENSOR).set('tv'); HUD.markModes(); updateEnvironment(); __t.sim(30, { audio: true }); __t.sim(9); __t.render(); });   // the music has stopped: they leave
  await sheet(wp, shots, 3, 'battle.png');
});
/* tracers: a moment with the most of the ground units' tracers in the frame, by day (TV), at night (NV) and in white-hot; the
   whole frame, and under it a close look round them (unit: the ones FIRE spawns, TRACER_GLOW.unit) */
test('tracers', async ({ wp }) => {
  await wp.page.setViewportSize({ width: 1280, height: 720 });
  await wp.boot({ query: '?hour=11&seed=11&season=summer&transit=0' });
  await wp.run(() => { const sp = FX.tracers.spawn.bind(FX.tracers); FX.tracers.spawn = (p, v, o) => { const it = sp(p, v, o); it.unit = o.glow === TRACER_GLOW.unit; return it; }; });
  const full = [], close = [];
  for (const [mode, hour] of [['tv', 11], ['nv', 23.5], ['wh', 11]]) {
    const at = await wp.run(([mode, hour]) => {
      CFG.fixedHour = hour; (SENSOR.manual = true, SENSOR).set(mode); HUD.markModes(); updateEnvironment(); __t.sim(8, { audio: true });
      const mine = () => FX.tracers.items.filter(it => it.on && it.unit && BATTLE.inFrame(it.p));
      for (let i = 0; i < 2400; i++) { __t.sim(0.05, { audio: true }); if (mine().length >= 4) break; }
      __t.render(); const m = mine(); let x = 0, y = 0; for (const it of m) { const n = VIEW.ndc(it.p); x += n.x; y += n.y; }
      return m.length ? { x: (x / m.length + 1) / 2, y: (1 - y / m.length) / 2, n: m.length } : { x: 0.5, y: 0.5, n: 0 };
    }, [mode, hour]);
    full.push((await wp.page.screenshot()).toString('base64'));
    const cx = Math.min(Math.max(at.x * 1280 - 213, 0), 1280 - 427), cy = Math.min(Math.max(at.y * 720 - 120, 0), 720 - 240);
    close.push((await wp.page.screenshot({ clip: { x: cx, y: cy, width: 427, height: 240 } })).toString('base64'));
    console.log('tracers', mode, JSON.stringify(at));
  }
  await sheet(wp, full, 3, 'tracers.png'); await sheet(wp, close, 3, 'tracers-close.png');
});
test('weapons firing', async ({ wp }) => {
  await wp.page.setViewportSize({ width: 960, height: 540 });
  const shots = [];
  for (const id of ['g25', 'g30', 'h105', 'b40', 'hf', 'apk', 'gbu', 'aim', 'las', 'rail']) {
    const q = `?hour=11&seed=11&season=summer&weapons=${id}&auto=0`;
    if (!shots.length) await wp.boot({ query: q }); else await wp.goto(q);
    await wp.run((id) => {
      __t.sim(5.5, { audio: true }); if (BATTLE.base) GUNSHIP.goTo({ n: 'obj', x: BATTLE.base.x, z: BATTLE.base.z }); for (let i = 0; i < 600 && GUNSHIP.state === 'transit'; i++) __t.sim(0.05, { audio: true });
      const hit = () => id === 'las' ? BATTLE.beam.visible : BATTLE.missiles.some(m => m.p > 0.5) || BATTLE.stat.shots > (window.__n || 0);
      window.__n = 0; for (let k = 0; k < (id === 'aim' ? 1 : 3); k++) { window.__n = BATTLE.stat.shots; for (let i = 0; i < 3000 && !hit(); i++) __t.sim(0.05, { audio: true }); }
      __t.sim(BATTLE.missiles.length || id === 'las' ? 0.1 : 0.35, { audio: true }); __t.render();
    }, id);
    shots.push((await wp.page.screenshot()).toString('base64'));
  }
  await sheet(wp, shots, 5, 'battle-weapons.png');
});

/* stage 7: clouds, weather, night, anti-aircraft fire and flares */
test('weather', async ({ wp }) => {
  await wp.page.setViewportSize({ width: 1280, height: 720 });
  const shots = [], snap = async () => shots.push((await wp.page.screenshot()).toString('base64'));
  const view = async (q, fn) => { const url = '?seed=11&transit=0&spot=town&' + q; if (!shots.length) await wp.boot({ query: url }); else await wp.goto(url); await wp.run(fn || (() => { __t.sim(20); __t.render(); })); await snap(); };
  await view('hour=11&season=summer&weather=clear&clouds=70', () => { __t.sim(20); const c = WEATHER.clouds[0], d = new THREE.Vector3().subVectors(camera.position, CAM_TGT).normalize(); c.x = CAM_TGT.x + d.x * 150 + 25; c.z = CAM_TGT.z + d.z * 150; __t.sim(0.05); __t.render(); });   // (a cloud drifting across the frame)
  await view('hour=11&season=summer&weather=rain');
  await view('hour=11&season=winter&weather=snow');
  await view('hour=9&season=autumn&weather=fog&clouds=0');
  await view('hour=9&season=autumn&weather=fog&clouds=0&mode=wh');
  await view('hour=23&season=summer&weather=clear&clouds=0');
  const fight = () => { __t.sim(5.5, { audio: true }); if (BATTLE.base) GUNSHIP.goTo({ n: 'obj', x: BATTLE.base.x, z: BATTLE.base.z }); for (let i = 0; i < 600 && GUNSHIP.state === 'transit'; i++) __t.sim(0.05, { audio: true }); __t.sim(4, { audio: true }); };
  await wp.goto('?seed=11&hour=11&season=summer&weather=clear'); await wp.run(`(${fight})()`);
  await wp.run(() => { AA.nextGun = 0; for (let i = 0; i < 400 && !AA.bursts.length; i++) __t.sim(0.05, { audio: true }); __t.sim(0.75, { audio: true }); __t.render(); }); await snap();
  await wp.run(() => { const u = AA.source(true) || AA.source(false); AA.launch(u); __t.sim(1.5, { audio: true }); __t.render(); }); await snap();
  await wp.run(() => { __t.sim(0.9, { audio: true }); (SENSOR.manual = true, SENSOR).set('wh'); HUD.markModes(); updateEnvironment(); __t.render(); }); await snap();
  await sheet(wp, shots, 3, 'weather.png');
});

/* stage 8: the look of the light and the colours (compared before / after the change to r187's own lighting and colour management) */
test('lighting', async ({ wp }) => {
  await wp.page.setViewportSize({ width: 960, height: 540 });
  const shots = [], snap = async () => shots.push((await wp.page.screenshot()).toString('base64'));
  const view = async (q) => { const url = '?seed=11&transit=0&hud=0&weather=clear&clouds=0&az=135&' + q; if (!shots.length) await wp.boot({ query: url }); else await wp.goto(url); await wp.run(() => { __t.sim(2); __t.render(); }); await snap(); };
  await view('spot=town&hour=12&season=summer');
  await view('spot=town&hour=19.6&season=summer');
  await view('spot=town&hour=23.5&season=summer');
  await view('spot=fields&hour=12&season=autumn');
  await view('spot=town&hour=12&season=winter');
  await view('spot=outpost&hour=10&season=spring&zoom=80');
  await view('spot=town&hour=12&season=summer&mode=wh');
  await view('spot=town&hour=23.5&season=summer&mode=bh');
  await view('spot=town&hour=23.5&season=summer&mode=nv');
  await wp.goto('?seed=11&hud=0&weather=clear&clouds=0&hour=12&season=summer');
  await wp.run(() => { __t.sim(5.5, { audio: true }); if (BATTLE.base) GUNSHIP.goTo({ n: 'obj', x: BATTLE.base.x, z: BATTLE.base.z }); for (let i = 0; i < 600 && GUNSHIP.state === 'transit'; i++) __t.sim(0.05, { audio: true }); const n = BATTLE.stat.shots; for (let i = 0; i < 400 && BATTLE.stat.shots < n + 2; i++) __t.sim(0.05, { audio: true }); __t.sim(0.4, { audio: true }); __t.render(); }); await snap();
  await wp.run(() => { CFG.fixedHour = 23.5; updateEnvironment(); const n = BATTLE.stat.shots; for (let i = 0; i < 400 && BATTLE.stat.shots < n + 1; i++) __t.sim(0.05, { audio: true }); __t.sim(0.4, { audio: true }); __t.render(); }); await snap();
  await wp.run(() => { (SENSOR.manual = true, SENSOR).set('wh'); updateEnvironment(); const n = BATTLE.stat.shots; for (let i = 0; i < 400 && BATTLE.stat.shots < n + 1; i++) __t.sim(0.05, { audio: true }); __t.sim(0.4, { audio: true }); __t.render(); }); await snap();
  await sheet(wp, shots, 3, 'lighting.png');
});

/* stage 9: night lights (windows, headlights, the helicopters' navigation lights) */
test('night lights', async ({ wp }) => {
  await wp.page.setViewportSize({ width: 1280, height: 720 });
  const shots = [], at = async (fn, arg) => { await wp.run(fn, arg); shots.push((await wp.page.screenshot()).toString('base64')); };
  await wp.boot({ query: '?hour=23.5&seed=11&spot=town&transit=0&season=summer&weather=clear&clouds=0&mode=tv' });
  const follow = (o) => { const p = o.position || o; GUNSHIP.look.set(p.x, groundH(p.x, p.z), p.z); GUNSHIP.aim.copy(GUNSHIP.look); GUNSHIP.ctr.copy(GUNSHIP.look); GUNSHIP.aimS.copy(GUNSHIP.look); GUNSHIP.vel.set(0, 0, 0); GUNSHIP.nextWander = 1e9; };
  await wp.run(`window.__follow = ${follow.toString()}`);
  await at(() => { CFG.zoom = 70; __t.sim(2); __t.render(); });
  await at(() => { const P = ALLIES.posts[0]; P.timer = 0; __t.sim(40, {}); CFG.zoom = 110; __follow(P.col.u[0].obj); __t.sim(0.05); __t.render(); });
  await at(() => { (SENSOR.manual = true, SENSOR).set('nv'); HUD.markModes(); updateEnvironment(); CFG.zoom = 150; __t.sim(0.05); __t.render(); });
  await at(() => { (SENSOR.manual = true, SENSOR).set('tv'); HUD.markModes(); updateEnvironment(); const h = ALLIES.helis[0]; h.timer = 0; for (let i = 0; i < 200 && h.state !== 'fly'; i++) __t.sim(0.5); __t.sim(4); h.strobe = 0; CFG.zoom = 110; const up = h.pos.y - groundH(h.pos.x, h.pos.z); __follow({ x: h.pos.x - Math.cos(camAz) * up, z: h.pos.z - Math.sin(camAz) * up }); __t.sim(0.05); __t.render(); });
  await at(() => { const o = LAYOUT.outposts[0]; CFG.zoom = 60; __follow({ x: o.x, z: o.z }); __t.sim(0.05); __t.render(); });
  await wp.goto('?hour=23.5&seed=11&season=summer&weather=clear&clouds=0&mode=tv&aa=0');
  await wp.run(`window.__follow = ${follow.toString()}`);
  await at(() => { __t.sim(5.5, { audio: true }); if (BATTLE.base) GUNSHIP.goTo({ n: 'obj', x: BATTLE.base.x, z: BATTLE.base.z }); for (let i = 0; i < 600 && GUNSHIP.state === 'transit'; i++) __t.sim(0.05, { audio: true }); __t.sim(1, { audio: true }); CFG.zoom = 70; if (BATTLE.base) __follow(BATTLE.base); __t.sim(0.5, { audio: true }); __t.render(); });
  await sheet(wp, shots, 3, 'night-lights.png');
});

/* stage 10: the big guns in frame (the 105 mm and the railgun on the aircraft): both at rest, their shots, the sensor slewed down
   and up off the orbit's centre, thermal after a series, night, a fight with the tracer out of the barrel */
test('big guns', async ({ wp }) => {
  await wp.page.setViewportSize({ width: 1280, height: 720 });
  const shots = [], at = async (fn, arg) => { await wp.run(fn, arg); shots.push((await wp.page.screenshot()).toString('base64')); };
  await wp.boot({ query: '?hour=11&seed=11&spot=town&transit=0&season=summer&weather=clear&clouds=0&mode=tv&weapons=h105,rail&auto=0' });
  await wp.run(() => { window.__slew = (m) => { const c = GUNSHIP.ctr, dx = camera.position.x - c.x, dz = camera.position.z - c.z, d = Math.hypot(dx, dz); GUNSHIP.nextWander = 1e9; GUNSHIP.vel.set(0, 0, 0); GUNSHIP.look.set(c.x + dx / d * m, 0, c.z + dz / d * m); GUNSHIP.aim.copy(GUNSHIP.look); GUNSHIP.aimS.copy(GUNSHIP.look); }; });
  await at(() => { __t.sim(1.5); __t.render(); });
  await at(() => { GUNS.shot('h105'); __t.sim(0.03); __t.render(); });
  await at(() => { __t.sim(0.6); GUNS.shot('rail'); __t.sim(0.03); __t.render(); });
  await at(() => { __t.sim(1.5); __slew(110); __t.sim(0.05); __t.render(); });
  await at(() => { __slew(-120); __t.sim(0.05); __t.render(); });
  await at(() => { __slew(0); CFG.zoom = 60; __t.sim(2); __t.render(); });
  await at(() => { CFG.zoom = 150; __t.sim(2); __t.render(); CFG.zoom = 100; __t.sim(2); });
  await at(() => { __slew(0); for (let i = 0; i < 5; i++) { GUNS.shot('h105'); __t.sim(0.6); } (SENSOR.manual = true, SENSOR).set('wh'); HUD.markModes(); updateEnvironment(); __t.sim(0.05); __t.render(); });
  await at(() => { (SENSOR.manual = true, SENSOR).set('tv'); HUD.markModes(); CFG.fixedHour = 23.5; updateEnvironment(); GUNS.shot('rail'); __t.sim(0.03); __t.render(); });
  for (const id of ['h105', 'rail']) {
    await wp.goto(`?hour=11&seed=11&season=summer&weather=clear&clouds=0&mode=tv&weapons=${id}&auto=0&aa=0`);
    await at((id) => {
      __t.sim(5.5, { audio: true }); if (BATTLE.base) GUNSHIP.goTo({ n: 'obj', x: BATTLE.base.x, z: BATTLE.base.z }); for (let i = 0; i < 600 && GUNSHIP.state === 'transit'; i++) __t.sim(0.05, { audio: true });
      const n = BATTLE.stat.shots + 1; for (let i = 0; i < 4000 && BATTLE.stat.shots < n; i++) __t.sim(0.05, { audio: true });
      __t.render();
    }, id);
  }
  await sheet(wp, shots, 3, 'big-guns.png');
});

/* ===== stage 11: the Workshop preview (preview.gif: animated, 256x256, < 1 MB) and the README screenshots (screenshots/*.jpg)
   -g gif → test-results/gif-<seed>.gif (+ gif-<seed>-sheet.png, four of its frames); -g screens → test-results/shot-*.jpg.
   Copy the best ones over preview.gif / screenshots/. The HUD canvas is drawn over the picture (the DOM buttons are not). */
const GIF = { size: 256, render: 768, frames: 40, fps: 10, colors: 64 };
const FIGHT = (q) => `?seed=${q.seed}&hour=${q.hour}&season=${q.season}&weather=clear&clouds=0&mode=${q.mode}&transit=0&aa=0`;
async function intoFight(wp) {   // music until the gunship is over the enemy and has fired a few times
  await wp.run(() => { __t.sim(5.5, { audio: true }); if (BATTLE.base) GUNSHIP.goTo({ n: 'obj', x: BATTLE.base.x, z: BATTLE.base.z }); for (let i = 0; i < 1200 && (GUNSHIP.state === 'transit' || BATTLE.stat.shots < 6); i++) __t.sim(0.05, { audio: true }); });
}
const grab = (size) => {   // the picture with the HUD over it, downscaled in halving steps (in the task of the render: the WebGL buffer is still there)
  __t.render();
  const C = window.__shotC || (window.__shotC = {}), src0 = renderer.domElement, W = src0.width, H = src0.height;
  const full = C.full || (C.full = document.createElement('canvas')); full.width = W; full.height = H;
  const g = full.getContext('2d'); g.drawImage(src0, 0, 0); if (HUD.cv) g.drawImage(HUD.cv, 0, 0, W, H);
  let src = full, w = W, h = H;
  while (w > size[0]) { w = Math.max(size[0], w >> 1); h = Math.round(w * H / W); const c = C[w] || (C[w] = document.createElement('canvas')); c.width = w; c.height = h; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(src, 0, 0, w, h); src = c; }
  return src;
};
test.describe('gif', () => {
  test.use({ viewport: { width: GIF.render, height: GIF.render } });
  for (const q of [{ seed: 11, hour: 23, season: 'summer', mode: 'wh' }, { seed: 29, hour: 23, season: 'autumn', mode: 'wh' }, { seed: 11, hour: 15, season: 'summer', mode: 'tv' }]) test(`gif, ${q.mode} seed ${q.seed}`, async ({ wp }) => {
    test.setTimeout(6 * 60 * 1000);
    await wp.boot({ query: FIGHT(q) + '&weapons=g25&auto=0&enemies=200' });   // (the 25 mm: a stream of tracers on every beat)
    await intoFight(wp); await wp.run(() => {
      GUNSHIP.nextLeave = 1e9; CFG.zoom = 135; __t.sim(1.5, { audio: true });   // (closer; no hop to another fight while it records)
      const at = []; for (let i = 0, n = BATTLE.stat.shots; i < 2400; i++) { __t.sim(0.05, { audio: true }); if (BATTLE.stat.shots > n) { n = BATTLE.stat.shots; at.push(T); } if (at.filter(t => T - t < 1.6).length >= 4 && ARMS.st.g25.reload <= 0 && ARMS.st.g25.mag >= 200) break; }   // (start in a burst: four volleys in the last 1.6 s, a full magazine)
      for (const u of UNITS) if (u.side === 'enemy' && u.kind !== 'struct') u.hp = 1e6;   // (staged for the preview: the targets outlast the clip, the 25 mm keeps firing at them)
      window.__s0 = BATTLE.stat.shots;
    });
    const frames = [];
    for (let i = 0; i < GIF.frames; i++) {
      await wp.sim(1 / GIF.fps, { audio: true });
      const b64 = await wp.run(([size, i, n, grabSrc]) => {
        const src = (0, eval)('(' + grabSrc + ')')([size, size]), C = window.__shotC;
        const sheet = C.sheet || (C.sheet = Object.assign(document.createElement('canvas'), { width: size * 2, height: size * 2 }));
        const k = [0, n / 3, 2 * n / 3, n - 1].map(Math.floor).indexOf(i); if (k >= 0) sheet.getContext('2d').drawImage(src, (k % 2) * size, (k >> 1) * size);
        const d = src.getContext('2d').getImageData(0, 0, size, size).data;
        let s = ''; for (let j = 0; j < d.length; j += 0x8000) s += String.fromCharCode.apply(null, d.subarray(j, j + 0x8000));
        return btoa(s);
      }, [GIF.size, i, GIF.frames, grab.toString()]);
      frames.push(new Uint8Array(Buffer.from(b64, 'base64')));
    }
    console.log(`${q.mode} ${q.seed}: ${await wp.run(() => BATTLE.stat.shots - __s0)} volleys while recording`);
    const { GIFEncoder, quantize, applyPalette } = require('gifenc'), name = `gif-${q.mode}-${q.seed}`;
    save(`${name}-sheet.png`, await wp.run(() => __shotC.sheet.toDataURL('image/png')));
    const all = new Uint8Array(frames[0].length * Math.ceil(frames.length / 2)); frames.filter((f, i) => i % 2 === 0).forEach((f, i) => all.set(f, i * f.length));
    const palette = quantize(all, GIF.colors), gif = GIFEncoder();
    frames.forEach((f, i) => gif.writeFrame(applyPalette(f, palette), GIF.size, GIF.size, i ? { delay: 1000 / GIF.fps } : { palette, delay: 1000 / GIF.fps, repeat: 0 }));
    gif.finish(); const bytes = gif.bytes(); fs.writeFileSync(path.join(OUT, name + '.gif'), bytes);
    console.log(`${name}.gif: ${(bytes.length / 1024).toFixed(0)} KB`);
    if (bytes.length >= 1024 * 1024) throw new Error('Wallpaper Engine takes previews under 1 MB');
  });
});
test('screens', async ({ wp }) => {
  test.setTimeout(8 * 60 * 1000);
  await wp.page.setViewportSize({ width: 1280, height: 720 });
  const shot = async (name) => save(`shot-${name}.jpg`, await wp.run((g) => (0, eval)('(' + g + ')')([1280, 720]).toDataURL('image/jpeg', 0.88), grab.toString()));
  await wp.boot({ query: '?seed=11&hour=10.5&season=summer&weather=clear&clouds=20&mode=tv&spot=town&transit=0' }); await wp.sim(3); await shot('day-tv');
  await wp.goto('?seed=47&hour=8&season=winter&weather=clear&clouds=40&mode=tv&transit=0'); await wp.sim(3); await shot('winter-tv');
  await wp.goto(FIGHT({ seed: 11, hour: 23, season: 'summer', mode: 'wh' }) + '&weapons=g25,h105'); await intoFight(wp); await shot('fight-wh');
  await wp.goto(FIGHT({ seed: 29, hour: 22, season: 'autumn', mode: 'nv' }) + '&weapons=g30,h105,rail'); await intoFight(wp); await shot('fight-nv');
  await wp.goto(FIGHT({ seed: 23, hour: 16, season: 'summer', mode: 'tv' }) + '&weapons=h105,rail'); await intoFight(wp); await shot('fight-tv');
  await wp.goto('?seed=11&hour=23.5&season=summer&weather=clear&clouds=0&mode=tv&spot=town&transit=0'); await wp.sim(3); await shot('night-tv');
});

/* the settings drawer of the browser preview, open; and the splash screen */
test('settings panel', async ({ wp }) => {
  await wp.page.setViewportSize({ width: 1280, height: 720 });
  await wp.boot({ we: false, query: '?seed=11&hour=10.5&season=summer&weather=clear&mode=tv&spot=town&transit=0&cfg=1' });
  await wp.run(() => { __t.sim(2); __t.render(); document.getElementById('cfg').classList.add('open'); });
  await wp.page.waitForTimeout(400);
  save('settings-panel.png', 'x,' + (await wp.page.screenshot()).toString('base64'));
  await wp.run(() => { document.getElementById('cfg').classList.remove('open'); const s = document.createElement('div'); s.id = 'splash'; s.innerHTML = '<div class="t">DANGER CLOSE</div><div class="s">ACQUIRING SENSOR FEED</div>'; s.style.animation = 'none'; document.body.append(s); });
  save('splash.png', 'x,' + (await wp.page.screenshot()).toString('base64'));
});

/* stage 12: the red laser and its red glow where it hits — by day, at dusk, at night, night vision, white-hot */
test('laser', async ({ wp }) => {
  await wp.page.setViewportSize({ width: 1280, height: 720 });
  const shots = [];
  for (const [hour, mode] of [[12, 'tv'], [19.6, 'tv'], [23, 'tv'], [23, 'nv'], [23, 'wh'], [12, 'tv']]) {
    const q = `?seed=11&hour=${hour}&season=summer&weather=clear&clouds=0&mode=${mode}&transit=0&aa=0&weapons=las&auto=0`;
    if (!shots.length) await wp.boot({ query: q }); else await wp.goto(q);
    await wp.run((zoom) => {
      __t.sim(5.5, { audio: true }); if (BATTLE.base) GUNSHIP.goTo({ n: 'obj', x: BATTLE.base.x, z: BATTLE.base.z }); for (let i = 0; i < 1200 && (GUNSHIP.state === 'transit' || BATTLE.stat.out < 1); i++) __t.sim(0.05, { audio: true });
      for (let i = 0; i < 2400 && !BATTLE.beam.visible; i++) __t.sim(0.05, { audio: true });
      __t.sim(0.3, { audio: true }); for (let i = 0; i < 200 && !BATTLE.beam.visible; i++) __t.sim(0.05, { audio: true });
      if (zoom) { CFG.zoom = zoom; __t.sim(1.5, { audio: true }); for (let i = 0; i < 400 && !BATTLE.beam.visible; i++) __t.sim(0.05, { audio: true }); }
      __t.render();
    }, shots.length === 5 ? 190 : 0);
    shots.push((await wp.page.screenshot()).toString('base64'));
  }
  await sheet(wp, shots, 3, 'laser.png');
});

/* stage 13: the music drives it — a fight on a kick and just before the next one (TV by day, white-hot at night), a drop's surge */
test('music', async ({ wp }) => {
  await wp.page.setViewportSize({ width: 1280, height: 720 });
  await wp.boot({ query: '?hour=11&seed=11&season=summer&weather=clear&clouds=0&transit=0' });
  const shots = [], at = async (fn) => { await wp.run(fn); shots.push((await wp.page.screenshot()).toString('base64')); };
  const onKick = () => { for (let i = 0; i < 60; i++) { const was = BANDS.low.last; __t.sim(0.05, { audio: true }); if (BANDS.low.last !== was && BANDS.low.last - was > 0.4) break; } __t.render(); };
  await wp.run(`window.__kick = ${onKick.toString()}`);
  await at(() => { __t.sim(5.5, { audio: true }); if (BATTLE.base) GUNSHIP.goTo({ n: 'obj', x: BATTLE.base.x, z: BATTLE.base.z }); for (let i = 0; i < 1200 && GUNSHIP.state === 'transit'; i++) __t.sim(0.05, { audio: true }); __t.sim(12, { audio: true }); __kick(); });
  await at(() => { __t.sim(0.4, { audio: true }); __t.render(); });
  await at(() => { CFG.fixedHour = 23.5; (SENSOR.manual = true, SENSOR).set('wh'); HUD.markModes(); updateEnvironment(); __t.sim(3, { audio: true }); __kick(); });
  await at(() => { __t.sim(0.4, { audio: true }); __t.render(); });
  await at(() => { CFG.fixedHour = 11; (SENSOR.manual = true, SENSOR).set('tv'); HUD.markModes(); updateEnvironment(); const n = BATTLE.stat.drops; for (let i = 0; i < 1600 && BATTLE.stat.drops === n; i++) __t.sim(0.05, { audio: true, pauses: true }); __t.sim(0.3, { audio: true, pauses: true }); __t.render(); });
  await at(() => { __t.sim(0.9, { audio: true, pauses: true }); __t.render(); });
  console.log('music stat', JSON.stringify(await wp.run(() => BATTLE.stat)));
  await sheet(wp, shots, 2, 'music.png');
});

/* the helicopters' rocket runs: lined up and diving in, the salvo in flight, the rockets bursting round the target (by day, white-hot at night) */
test('rocket run', async ({ wp }) => {
  await wp.page.setViewportSize({ width: 1280, height: 720 });
  const shots = [], snap = async () => shots.push((await wp.page.screenshot()).toString('base64'));
  for (const [hour, mode] of [[11, 'tv'], [23, 'wh']]) {
    const q = `?seed=11&hour=${hour}&season=summer&weather=clear&clouds=0&mode=${mode}&transit=0`;
    if (!shots.length) await wp.boot({ query: q }); else await wp.goto(q);
    const ok = await wp.run(() => {
      window.__look = (x, z) => { GUNSHIP.look.set(x, groundH(x, z), z); GUNSHIP.aim.copy(GUNSHIP.look); GUNSHIP.aimS.copy(GUNSHIP.look); GUNSHIP.vel.set(0, 0, 0); GUNSHIP.ctr.copy(GUNSHIP.look); GUNSHIP.nextWander = 1e9; };
      __t.sim(5.5, { audio: true }); if (BATTLE.base) GUNSHIP.goTo({ n: 'obj', x: BATTLE.base.x, z: BATTLE.base.z }); for (let i = 0; i < 1200 && GUNSHIP.state === 'transit'; i++) __t.sim(0.05, { audio: true });
      BATTLE.aimCamera = () => {}; CFG.zoom = 45;
      let h = null; for (let i = 0; i < 6000 && !h; i++) { __t.sim(0.05, { audio: true }); h = UNITS.find(u => u.kind === 'heli' && u.arm); }
      if (!h) return false;
      window.__h = h; window.__tg = h.arm.tgt; __look(h.pos.x * 0.6 + __tg.pos.x * 0.4, h.pos.z * 0.6 + __tg.pos.z * 0.4); __t.sim(0.05, { audio: true }); __t.render(); return true;
    });
    if (!ok) { console.log('no run found'); continue; }
    await snap();
    await wp.run(() => {
      const h = __h, t = __tg;
      for (let i = 0; i < 60 && h.arm; i++) { __look((h.pos.x + t.pos.x) / 2, (h.pos.z + t.pos.z) / 2); __t.sim(0.05, { audio: true }); }
      __t.sim(0.3, { audio: true }); __look(t.pos.x * 0.7 + h.pos.x * 0.3, t.pos.z * 0.7 + h.pos.z * 0.3); __t.sim(0.05, { audio: true }); __t.render();
    });
    await snap();
    await wp.run(() => { __t.sim(1.3, { audio: true }); __t.render(); });
    await snap();
  }
  await sheet(wp, shots, 3, 'rocket-run.png');
});

/* an APC lets its infantry out: the first through the rear door, the file running out, the squad spread round it (by day, white-hot at night) */
test('dismount', async ({ wp }) => {
  await wp.page.setViewportSize({ width: 1280, height: 720 });
  const shots = [], snap = async () => shots.push((await wp.page.screenshot()).toString('base64'));
  for (const [hour, mode] of [[11, 'tv'], [23, 'wh']]) {
    const q = `?seed=11&hour=${hour}&season=summer&weather=clear&clouds=0&mode=${mode}&transit=0`;
    if (!shots.length) await wp.boot({ query: q }); else await wp.goto(q);
    const ok = await wp.run(() => {
      window.__look = (x, z) => { GUNSHIP.look.set(x, groundH(x, z), z); GUNSHIP.aim.copy(GUNSHIP.look); GUNSHIP.aimS.copy(GUNSHIP.look); GUNSHIP.vel.set(0, 0, 0); GUNSHIP.ctr.copy(GUNSHIP.look); GUNSHIP.nextWander = 1e9; };
      __t.sim(5.5, { audio: true }); if (BATTLE.base) GUNSHIP.goTo({ n: 'obj', x: BATTLE.base.x, z: BATTLE.base.z }); for (let i = 0; i < 1200 && GUNSHIP.state === 'transit'; i++) __t.sim(0.05, { audio: true });
      BATTLE.aimCamera = () => {}; CFG.zoom = 170; CFG.fire = 10;
      let v = null; const d0 = BATTLE.dismount.bind(BATTLE); BATTLE.dismount = u => { const n = BATTLE.stat.dismounts; d0(u); if (BATTLE.stat.dismounts > n && !v) v = u; };
      for (let i = 0; i < 6000 && !v; i++) __t.sim(0.05, { audio: true });
      if (!v) return false;
      window.__v = v; const c = Math.cos(v.yaw), s = Math.sin(v.yaw); window.__lk = [v.pos.x - c * 8, v.pos.z - s * 8];
      __look(...__lk); __t.sim(1.2, { audio: true }); __look(...__lk); __t.render(); return true;
    });
    if (!ok) { console.log('no dismount found'); continue; }
    await snap();
    await wp.run(() => { for (let i = 0; i < 50; i++) { __look(...__lk); __t.sim(0.05, { audio: true }); } __t.render(); });
    await snap();
    await wp.run(() => { CFG.zoom = 110; for (let i = 0; i < 100; i++) { __look(...__lk); __t.sim(0.05, { audio: true }); } __t.render(); });
    await snap();
  }
  await sheet(wp, shots, 3, 'dismount.png');
});

/* stage 18: the vehicles close up (the zoom setting's top end and closer), their roof machine guns raised at the aircraft */
test('vehicles close', async ({ wp }) => {
  await wp.page.setViewportSize({ width: 1200, height: 675 });
  await wp.boot({ query: '?hour=10&seed=11&transit=0&season=summer&hud=0&weather=clear&clouds=0' });
  await wp.run(() => {
    ALLIES.update = () => {}; const S = LAYOUT.sites[0], list = [['enemy', 'tank'], ['enemy', 'apc'], ['enemy', 'car'], ['ally', 'tank'], ['ally', 'apc'], ['ally', 'car']];
    window.__V = list.map(([side, k], i) => {
      const g = UNIT_VARIANTS[UNIT_LIST[side][k][0]].build(); g.scale.setScalar(ARMOR_SCALE);
      const x = S.x + ((i % 3) - 1) * 11, z = S.z + (i < 3 ? -6 : 6); g.position.set(x, groundH(x, z), z); g.rotation.y = 0.5 + i * 0.4; scene.add(g);
      const t = g.getObjectByName('turret'); if (t) t.rotation.y = -0.6;
      return g;
    });
    window.__raise = () => { for (const g of window.__V) { const m = g.getObjectByName('mg'); if (!m || g !== window.__V[0] && g !== window.__V[1] && g !== window.__V[2]) continue; m.parent.updateWorldMatrix(true, false); const v = m.parent.worldToLocal(camera.position.clone()).sub(m.position); m.rotation.y = Math.atan2(-v.z, v.x); m.rotation.z = Math.atan2(v.y, Math.hypot(v.x, v.z)); } };
  });
  const shots = [];
  const look = async (i, zoom, mode) => { await wp.run(([i, zoom, mode]) => { const S = LAYOUT.sites[0], p = i < 0 ? { x: S.x, z: S.z } : window.__V[i].position; (SENSOR.manual = true, SENSOR).set(mode); HUD.markModes(); updateEnvironment(); GUNSHIP.look.set(p.x, groundH(p.x, p.z), p.z); GUNSHIP.aim.copy(GUNSHIP.look); GUNSHIP.ctr.copy(GUNSHIP.look); GUNSHIP.aimS.copy(GUNSHIP.look); GUNSHIP.vel.set(0, 0, 0); GUNSHIP.nextWander = 1e9; CFG.zoom = zoom; __t.sim(2.5); window.__raise(); __t.render(); }, [i, zoom, mode]); shots.push((await wp.page.screenshot()).toString('base64')); };
  await look(-1, 250, 'tv'); await look(-1, 250, 'wh');
  for (let i = 0; i < 6; i++) await look(i, 700, 'tv');
  // a BTR firing up at the aircraft from its roof machine gun (a real unit: the gun turns up, the tracers leave its muzzle)
  await wp.run(() => {
    for (const g of window.__V) g.visible = false; const S = LAYOUT.sites[0], v = new Vehicle('apc', 'enemy'); window.__btr = v;
    v.obj.position.set(S.x + 4, groundH(S.x + 4, S.z), S.z); v.yaw = 2.2; v.obj.rotation.set(0, -v.yaw, 0, 'YZX'); v.turret.rotation.y = 0.8;
    v.aaUntil = T + 99; AA.bursts.push({ u: v, wait: 0, n: 400, tick: 0, col: 0xa8ff8a, ox: 16, oy: 6 }); window.__raise = () => {};
  });
  const fire = async (zoom, mode) => { await wp.run(([zoom, mode]) => { const v = window.__btr; (SENSOR.manual = true, SENSOR).set(mode); HUD.markModes(); updateEnvironment(); GUNSHIP.look.copy(v.pos); GUNSHIP.aim.copy(v.pos); GUNSHIP.ctr.copy(v.pos); GUNSHIP.aimS.copy(v.pos); CFG.zoom = zoom; for (let i = 0; i < 40; i++) { v.aimMG(0.05); __t.sim(0.05); } __t.render(); }, [zoom, mode]); shots.push((await wp.page.screenshot()).toString('base64')); };
  await fire(250, 'tv'); await fire(700, 'tv'); await fire(250, 'wh'); await fire(700, 'bh');
  await sheet(wp, shots, 4, 'vehicles-close.png');
});
/* the helicopters close up: on the ground side by side, one by one, on the thermal sensor; one in the air */
test('helis close', async ({ wp }) => {
  await wp.page.setViewportSize({ width: 1200, height: 675 });
  await wp.boot({ query: '?hour=10&seed=11&transit=0&season=summer&hud=0&weather=clear&clouds=0' });
  await wp.run(() => {
    ALLIES.update = () => {}; const S = LAYOUT.sites[0], list = ['enemy', 'ally'].flatMap(side => UNIT_LIST[side].heli.map((id, k) => [side, k]));   // (every model: a row of the enemy's, one of the allies')
    window.__V = list.map(([side, k], i) => {
      const g = UNIT_VARIANTS[UNIT_LIST[side].heli[k]].build(), n = list.length / 2, x = S.x + ((i % n) - (n - 1) / 2) * 24, z = S.z + (i < n ? -13 : 13); g.position.set(x, groundH(x, z), z); g.rotation.y = 0.6 + i * 0.5; scene.add(g);   // (24 m apart: the Mi-8's rotor is 21 m)
      g.traverse(o => { if (o.name === 'rotor' || o.name === 'rotor2') o.rotation.y = 0.3 + i; });
      return g;
    });
  });
  const shots = [];
  const look = async (i, zoom, mode) => { await wp.run(([i, zoom, mode]) => { const S = LAYOUT.sites[0], p = i < 0 ? { x: S.x, z: S.z } : window.__V[i].position; (SENSOR.manual = true, SENSOR).set(mode); HUD.markModes(); updateEnvironment(); GUNSHIP.look.set(p.x, groundH(p.x, p.z), p.z); GUNSHIP.aim.copy(GUNSHIP.look); GUNSHIP.ctr.copy(GUNSHIP.look); GUNSHIP.aimS.copy(GUNSHIP.look); GUNSHIP.vel.set(0, 0, 0); GUNSHIP.nextWander = 1e9; CFG.zoom = zoom; __t.sim(2.5); __t.render(); }, [i, zoom, mode]); shots.push((await wp.page.screenshot()).toString('base64')); };
  await look(-1, 160, 'tv'); await look(-1, 160, 'wh');   // (all six: two rows of three)
  const nV = await wp.run(() => window.__V.length); for (let i = 0; i < nV; i++) await look(i, 520, 'tv');
  await look(0, 520, 'wh'); await look(2, 520, 'bh');
  await sheet(wp, shots, 4, 'helis-close.png');
});
/* every enemy vehicle on the ground (js/armor-enemy.js and the T-90, the BTR): all of them in TV and white-hot, then each one
   close, two in thermal → enemy-vehicles.png */
test('enemy vehicles', async ({ wp }) => {
  await wp.page.setViewportSize({ width: 1200, height: 675 });
  await wp.boot({ query: '?hour=10&seed=11&transit=0&season=summer&hud=0&weather=clear&clouds=0' });
  await wp.run(() => {
    ALLIES.update = () => {}; const S = LAYOUT.sites[0], ids = ['tank', 'apc', 'car'].flatMap(k => UNIT_LIST.enemy[k]), n = Math.ceil(ids.length / 3);
    window.__V = ids.map((id, i) => {
      const g = unitModel(id); g.scale.setScalar(ARMOR_SCALE);
      const x = S.x + ((i % n) - (n - 1) / 2) * 11, z = S.z + (Math.floor(i / n) - 1) * 11; g.position.set(x, groundH(x, z), z); g.rotation.y = 0.5; scene.add(g);
      const t = g.getObjectByName('turret'); if (t) t.rotation.y = -0.5;
      return g;
    });
  });
  const shots = [];
  const look = async (i, zoom, mode) => { await wp.run(([i, zoom, mode]) => { const S = LAYOUT.sites[0], p = i < 0 ? { x: S.x, z: S.z } : window.__V[i].position; (SENSOR.manual = true, SENSOR).set(mode); HUD.markModes(); updateEnvironment(); GUNSHIP.look.set(p.x, groundH(p.x, p.z), p.z); GUNSHIP.aim.copy(GUNSHIP.look); GUNSHIP.ctr.copy(GUNSHIP.look); GUNSHIP.aimS.copy(GUNSHIP.look); GUNSHIP.vel.set(0, 0, 0); GUNSHIP.nextWander = 1e9; CFG.zoom = zoom; __t.sim(2.5); __t.render(); }, [i, zoom, mode]); shots.push((await wp.page.screenshot()).toString('base64')); };
  await look(-1, 130, 'tv'); await look(-1, 130, 'wh');
  const nV = await wp.run(() => window.__V.length); for (let i = 0; i < nV; i++) await look(i, 650, 'tv');
  await look(0, 650, 'wh'); await look(nV - 1, 650, 'bh');
  await sheet(wp, shots, 4, 'enemy-vehicles.png');
});
/* the AIM-9X's lock: the corners of the box and of the diamond shrinking onto it, both closed with the dot, SHOOT */
test('aim lock', async ({ wp }) => {
  await wp.page.setViewportSize({ width: 1200, height: 675 });
  await wp.boot({ query: '?hour=11&seed=11&weapons=aim&auto=0&weather=clear&clouds=0' });
  await wp.sim(8, { audio: true });
  await wp.run(() => {
    BATTLE.nextHeli = 1e9; const p = new V3(CAM_TGT.x + 30, 0, CAM_TGT.z); p.y = groundH(p.x, p.z) + 60;
    const h = new Heli(1, 'enemy', null, p); BATTLE.helis.push(h); const c = CAM_TGT.clone().multiplyScalar(0.75); h.round = () => [0, 1, 2, 3, 4, 5].map(i => [c.x + Math.cos(i) * 50, c.z + Math.sin(i) * 50]); h.wps = h.round(); window.__h = h;
  });
  const shots = [];
  for (const want of ['k0.2', 'k0.6', 'got', 'shoot']) {   // (got: locked, SHOOT blinked off: k reaches 1 and SHOOT comes in the same step)
    const ok = await wp.run(want => { for (let i = 0; i < 1200; i++) { __t.sim(0.05, { audio: true }); HUD.draw(); const L = BATTLE.lock, d = HUD.lockDraw;
      if (want === 'shoot' || want === 'got' ? d && d.shoot && Math.floor((T - L.shootT) * 8) % 2 === (want === 'shoot' ? 0 : 1) : d && !d.shoot && Math.abs(d.k - +want.slice(1)) < 0.04 && Math.abs(d.x - 0.5) < 0.3) { __t.render(); HUD.draw(); return true; } } return false; }, want);
    if (ok) shots.push((await wp.page.screenshot()).toString('base64'));
  }
  await sheet(wp, shots, 2, 'aim-lock.png');
});

test('hellfire lase', async ({ wp }) => {
  await wp.page.setViewportSize({ width: 1200, height: 675 });
  await wp.boot({ query: '?hour=11&seed=11&weapons=hf&auto=0&weather=clear&clouds=0&transit=0' });
  await wp.sim(8, { audio: true });
  await wp.run(() => {
    for (const u of UNITS.slice()) if (u.side === 'enemy' && u instanceof Vehicle) u.remove();
    BATTLE.nextWave = BATTLE.nextFeed = 1e9;
    const v = new Vehicle('tank', 'enemy'); v.hp = 1e9; v.obj.position.set(CAM_TGT.x + 15, 0, CAM_TGT.z); v.obj.position.y = groundH(v.obj.position.x, v.obj.position.z); v.path = new Path([{ x: v.pos.x, z: v.pos.z, y: NaN, hw: 0 }, { x: v.pos.x + 1, z: v.pos.z, y: NaN, hw: 0 }]);
  });
  const shots = [];
  for (const want of ['k0.5', 'shoot', 'lase0.4', 'lase0.8']) {
    const ok = await wp.run(want => { for (let i = 0; i < 1200; i++) { __t.sim(0.05, { audio: true }); HUD.draw(); const L = BATTLE.lock, d = HUD.lockDraw, S = BATTLE.lase;
      const hit = want.startsWith('lase') ? S && S.m.p > +want.slice(4) : want === 'shoot' ? d && d.shoot && Math.floor((T - L.shootT) * 8) % 2 === 0 : d && !d.shoot && Math.abs(d.k - +want.slice(1)) < 0.07;
      if (hit) { __t.render(); HUD.draw(); return true; } } return false; }, want);
    if (ok) shots.push((await wp.page.screenshot()).toString('base64'));
  }
  await sheet(wp, shots, 2, 'hellfire-lase.png');
});
/* the CBU-97 over a column: its reticle on it, the canister opened and the submunitions coming down, their skeets striking, after;
   and the weapon selector with all eleven weapons */
test('cluster', async ({ wp }) => {
  await wp.page.setViewportSize({ width: 1200, height: 675 });
  await wp.boot({ query: '?hour=11&seed=11&weapons=all&auto=0&weather=clear&clouds=0&transit=0' });
  await wp.sim(8, { audio: true, bpm: 120 });
  await wp.run(() => {
    for (const u of UNITS.slice()) if (u instanceof Vehicle) u.remove();
    BATTLE.nextWave = BATTLE.nextFeed = 1e9; CFG.fire = 0; ARMS.select('cbu'); HUD.markArms();
    const put = (kind, dx, dz) => { const v = new Vehicle(kind, 'enemy'); v.troops = 0; v.obj.position.set(CAM_TGT.x + dx, 0, CAM_TGT.z + dz); v.obj.position.y = groundH(v.obj.position.x, v.obj.position.z); v.path = new Path([{ x: v.pos.x, z: v.pos.z, y: NaN, hw: 0 }, { x: v.pos.x + 1, z: v.pos.z, y: NaN, hw: 0 }]); };
    put('car', 0, 0); put('apc', 8, 3); put('apc', -7, -3); put('tank', 3, -8);
  });
  const shots = [], snap = async () => { await wp.run(() => { __t.render(); HUD.draw(); }); shots.push((await wp.page.screenshot()).toString('base64')); };
  await snap();
  await wp.run(() => { const k = BATTLE.pend.length; BATTLE.fire(WEAPON.cbu, { pos: CAM_TGT.clone(), kind: 'car', side: 'enemy', alive: true, ah: 2, v: 0, yaw: 0 }, 1.5); for (const q of BATTLE.pend.splice(k)) q.fn(); for (let i = 0; i < 200 && !BATTLE.stat.clusters; i++) __t.sim(0.05, { audio: true, bpm: 120 }); __t.sim(0.5, { audio: true, bpm: 120 }); });
  await snap();
  await wp.run(() => { for (let i = 0; i < 100 && BATTLE.stat.cluSalvo.length < 5; i++) __t.sim(0.05, { audio: true, bpm: 120 }); });
  await snap();
  await wp.run(() => __t.sim(4, { audio: true, bpm: 120 }));
  await snap();
  await sheet(wp, shots, 2, 'cluster.png');
});
/* a Hellfire on its way down beside a string of flares; a SAM coming up; a BTR firing up from its roof machine gun */
test('missiles and flares', async ({ wp }) => {
  await wp.page.setViewportSize({ width: 1200, height: 675 });
  await wp.boot({ query: '?hour=10&seed=11&season=summer&weapons=hf&auto=0&transit=0&weather=clear&clouds=0' });
  const shots = [], snap = async () => { await wp.run(() => __t.render()); shots.push((await wp.page.screenshot()).toString('base64')); };
  await wp.run(() => {
    SENSOR.manual = true; __t.sim(5.5, { audio: true }); if (BATTLE.base) GUNSHIP.goTo({ n: 'obj', x: BATTLE.base.x, z: BATTLE.base.z }); for (let i = 0; i < 1200 && (GUNSHIP.state !== 'orbit' || T < GUNSHIP.settled); i++) __t.sim(0.05, { audio: true });
    CFG.aa = false; for (let i = 0; i < 3000 && !BATTLE.missiles.length; i++) __t.sim(0.05, { audio: true });
    AA.drop(6); __t.sim(0.25, { audio: true });
  });
  await snap();
  await wp.run(() => __t.sim(0.25, { audio: true })); await snap();
  await wp.run(() => { (SENSOR.manual = true, SENSOR).set('wh'); HUD.markModes(); AA.drop(6); for (let i = 0; i < 3000 && !BATTLE.missiles.length; i++) __t.sim(0.05, { audio: true }); __t.sim(0.4, { audio: true }); }); await snap();
  await wp.run(() => { (SENSOR.manual = true, SENSOR).set('tv'); HUD.markModes(); const u = UNITS.find(o => o.side === 'enemy' && o.alive && o.kind !== 'struct' && o.kind !== 'heli' && o.kind !== 'inf') || UNITS.find(o => o.side === 'enemy' && o.alive && o.kind === 'inf'); AA.launch(u); __t.sim(1.2, { audio: true }); }); await snap();
  await wp.run(() => { (SENSOR.manual = true, SENSOR).set('nv'); HUD.markModes(); for (let i = 0; i < 3000 && !BATTLE.missiles.length; i++) __t.sim(0.05, { audio: true }); __t.sim(0.5, { audio: true }); }); await snap();
  await wp.run(() => { (SENSOR.manual = true, SENSOR).set('tv'); HUD.markModes(); CFG.zoom = 200; for (let i = 0; i < 3000 && !BATTLE.missiles.some(m => m.p > 0.45 && m.p < 0.7); i++) __t.sim(0.05, { audio: true }); }); await snap();   // (zoomed in: the body and its flame)
  await sheet(wp, shots, 2, 'missiles-flares.png');
});

/* the guns with no barrel drawn fire from the frame's right edge, beside the 105 mm's barrel: a frame just after a shot of each */
test('side guns', async ({ wp }) => {
  await wp.page.setViewportSize({ width: 960, height: 540 });
  const shots = [];
  for (const id of ['g25', 'g30', 'b40', 'las']) {
    const q = `?hour=11&seed=11&season=summer&weather=clear&clouds=0&weapons=${id},h105&auto=0`;
    if (!shots.length) await wp.boot({ query: q }); else await wp.goto(q);
    await wp.run((id) => {
      ARMS.select(id); __t.sim(5.5, { audio: true }); if (BATTLE.base) GUNSHIP.goTo({ n: 'obj', x: BATTLE.base.x, z: BATTLE.base.z }); for (let i = 0; i < 600 && GUNSHIP.state === 'transit'; i++) __t.sim(0.05, { audio: true });
      const sp = FX.tracers.spawn; let streak = false; FX.tracers.spawn = function (p, v, o) { if (o && o.color === 0xffd090) streak = true; return sp.apply(this, arguments); };   // (the streak in from the edge: one step old)
      for (let k = 0; k < 3; k++) { streak = false; for (let i = 0; i < 3000 && (id === 'las' ? !BATTLE.beam.visible : !streak); i++) __t.sim(0.05, { audio: true }); }
      FX.tracers.spawn = sp; __t.sim(0.05, { audio: true }); __t.render();
    }, id);
    shots.push((await wp.page.screenshot()).toString('base64'));
  }
  await sheet(wp, shots, 2, 'side-guns.png');
});

/* what the hits do: a wreck cooking off on a beat, a tank's turret thrown up, 25 mm rounds glancing
   off an APC; TV then white-hot */
test('reactions', async ({ wp }) => {
  await wp.page.setViewportSize({ width: 960, height: 540 });
  await wp.boot({ query: '?hour=11&seed=11&season=summer&weather=clear&clouds=0&transit=0&aa=0&weapons=g25&auto=0' });
  const shots = [], snap = async () => { await wp.run(() => { INF.update(); __t.render(); }); shots.push((await wp.page.screenshot()).toString('base64')); };
  await wp.run(() => {
    SENSOR.manual = true; __t.sim(6, { audio: true }); CFG.fire = 0; CFG.zoom = 170; GUNSHIP.nextWander = 1e9; GUNSHIP.nextLeave = 1e9; BATTLE.aimCamera = () => {};
    for (const u of UNITS.slice()) if (u.kind !== 'struct' && Math.hypot(u.pos.x - CAM_TGT.x, u.pos.z - CAM_TGT.z) < 120) u.remove();   // (a clear stage)
    window.__at = (dx, dz) => { const p = new THREE.Vector3(CAM_TGT.x + dx, 0, CAM_TGT.z + dz); p.y = groundH(p.x, p.z); return p; };
    window.__steps = (n) => { for (let i = 0; i < n; i++) { __t.sim(0.05, { audio: true }); INF.update(); } };
    __t.sim(1);
  });
  const scene = async (mode) => {
    await wp.run((mode) => { (SENSOR.manual = true, SENSOR).set(mode); HUD.markModes(); const v = new Vehicle('apc', 'enemy'); v.obj.position.copy(__at(-6, 4)); window.__v = v; let n = BATTLE.stat.cooks; hurt(v, 1e4); for (let i = 0; i < 200 && BATTLE.stat.cooks === n; i++) __steps(1); __steps(2); }, mode); await snap();   // a pop
    if (mode === 'tv') {
      await wp.run(() => { COOK.toss = 1; const v = new Vehicle('tank', 'enemy'); v.obj.position.copy(__at(10, -6)); const y0 = v.turret.position.y; hurt(v, 1e4); for (let i = 0; i < 300 && !(v.turret.position.y - y0 > 0.9); i++) __steps(1); COOK.toss = 0.35; }); await snap();   // the turret thrown up
    }
    await wp.run(() => { for (const u of UNITS.slice()) if (u.kind === 'apc' && u.alive) u.remove(); const v = new Vehicle('apc', 'enemy'); v.obj.position.copy(__at(-10, -8)); for (let k = 0; k < 3; k++) { BATTLE.ricoN = 0; for (let i = 0; i < 6; i++) BATTLE.strike(v.pos, GUN.g25.r, GUN.g25.dmg * 0.01, WEAPON.g25, false); __steps(1); } }); await snap();   // ricochets
  };
  await scene('tv'); await scene('wh');
  await sheet(wp, shots, 3, 'reactions.png');
});
/* the sensor's own character (SENSOR_FX): sharp / refocusing after a zoom (TV), blooming along the row and the fixed pattern before a
   (white-hot), night vision's brightness control */
test('sensor effects', async ({ wp }) => {
  await wp.page.setViewportSize({ width: 1280, height: 720 });
  const shots = [], at = async (fn, arg) => { await wp.run(fn, arg); shots.push((await wp.page.screenshot()).toString('base64')); };
  await wp.boot({ query: '?hour=11&seed=11&season=summer&transit=0&weather=clear&clouds=0' });
  await wp.run(() => { __t.sim(30, { audio: true }); });
  await at(() => { __t.render(); });
  await at(() => { GUNSHIP.zm *= 0.55; __t.sim(0.2, { audio: true }); __t.render(); });
  await at(() => { __t.sim(3, { audio: true }); (SENSOR.manual = true, SENSOR).set('wh'); HUD.markModes(); updateEnvironment(); __t.sim(3, { audio: true }); __t.render(); });
  await at(() => { CFG.fixedHour = 23.5; (SENSOR.manual = true, SENSOR).set('nv'); HUD.markModes(); updateEnvironment(); __t.sim(1, { audio: true }); __t.render(); });
  await sheet(wp, shots, 3, 'sensor-fx.png');
});
/* illumination flares (ILLUM): night, TV / NV / white-hot, the light round the sensor's point with the shadows; a flare in the frame */
test('illumination flares', async ({ wp }) => {
  await wp.page.setViewportSize({ width: 1280, height: 720 });
  const shots = [], at = async (fn, arg) => { await wp.run(fn, arg); shots.push((await wp.page.screenshot()).toString('base64')); };
  await wp.boot({ query: '?hour=23.5&seed=11&spot=town&season=summer&transit=0&weather=clear&clouds=0&mode=tv&aa=0' });
  await at(() => { CFG.illum = false; CFG.zoom = 60; __t.sim(8, { audio: true }); __t.render(); });
  await at(() => { CFG.illum = true; ILLUM.next = 0; for (let i = 0; i < 200 && !ILLUM.list.length; i++) __t.sim(0.05, { audio: true }); const f = ILLUM.list[0]; f.c.set(CAM_TGT.x + 60, CAM_TGT.y + 60, CAM_TGT.z - 30); __t.sim(4, { audio: true }); __t.render(); });
  await at(() => { __t.sim(20, { audio: true }); __t.render(); });
  await at(() => { (SENSOR.manual = true, SENSOR).set('nv'); HUD.markModes(); updateEnvironment(); __t.sim(0.5, { audio: true }); __t.render(); });
  await at(() => { (SENSOR.manual = true, SENSOR).set('wh'); HUD.markModes(); updateEnvironment(); __t.sim(0.5, { audio: true }); __t.render(); });
  await at(() => { (SENSOR.manual = true, SENSOR).set('tv'); HUD.markModes(); updateEnvironment(); const f = ILLUM.list[0] || ILLUM.list[ILLUM.list.length - 1]; const up = 70; f.c.set(CAM_TGT.x + Math.cos(camAz) * up, CAM_TGT.y + up, CAM_TGT.z + Math.sin(camAz) * up); __t.sim(0.1, { audio: true }); __t.render(); });
  await sheet(wp, shots, 3, 'illum-flares.png');
});

/* trees.png: a forest's edge with hedgerows and lone trees, close and far, TV / white-hot by day, summer / autumn / winter, NV at night */
test('trees', async ({ wp }) => {
  await wp.boot({ query: '?hour=10&hud=0&seed=11&az=135&season=summer&weather=clear&clouds=0' });
  save('trees.png', await wp.run(async () => {
    const W = 960, H = 540, c = document.createElement('canvas'); c.width = W * 2; c.height = H * 4; const g = c.getContext('2d');
    let best = null;   // a forest's edge: forest on one side, open ground on the other, not on a road
    for (let z = -700; z <= 700 && !best; z += 20) for (let x = -700; x <= 700; x += 20) {
      const f = MAP.sample(MAP.forest, x, z), f2 = MAP.sample(MAP.forest, x + 40, z);
      if (f > 0.8 && f2 < 0.05 && !(occAt(x + 30, z) & (OCC_ROAD | OCC_BUILD | OCC_WATER))) { best = [x + 20, z]; break; }
    }
    const [x, z] = best;
    const shots = [['tv', 10, 'summer', 100], ['tv', 10, 'summer', 400], ['wh', 10, 'summer', 100], ['wh', 23, 'summer', 400], ['tv', 16, 'autumn', 200], ['nv', 23.5, 'summer', 200], ['tv', 10, 'winter', 200], ['bh', 14, 'summer', 200]];
    for (let i = 0; i < shots.length; i++) {
      const [m, h, s, zm] = shots[i];
      CFG.season = s;
      CAM_CTR.set(x, groundH(x, z), z); CAM_TGT.set(x, groundH(x, z), z); CFG.zoom = zm; CFG.fixedHour = h; (SENSOR.manual = true, SENSOR).set(m); updateCamera(); updateEnvironment(); renderFrame(); renderFrame();
      g.drawImage(renderer.domElement, (i % 2) * W, (i >> 1) * H, W, H);
      g.font = '600 18px Consolas, monospace'; g.fillStyle = '#000'; g.fillRect((i % 2) * W + 12, (i >> 1) * H + 12, 300, 30); g.fillStyle = '#fff'; g.fillText(`${SENSOR_LABEL[m]} ${h}h ${s} zoom ${zm}`, (i % 2) * W + 22, (i >> 1) * H + 33);
    }
    return c.toDataURL('image/png');
  }));
});

/* the enemies' base (built on its site with no fight): the whole compound and a closer look by day in TV, white-hot and black-hot,
   at night in white-hot and night vision; an allied outpost in white-hot beside it → enemy-base.png */
test('enemy base', async ({ wp }) => {
  await wp.page.setViewportSize({ width: 960, height: 540 });
  const shots = [], at = async (fn, arg) => { await wp.run(fn, arg); shots.push((await wp.page.screenshot()).toString('base64')); };
  await wp.boot({ query: '?hour=11&seed=11&transit=0&season=summer&weather=clear&clouds=0&mode=tv&aa=0&hud=0' });
  await wp.run(() => {
    window.__follow = (p) => { GUNSHIP.look.set(p.x, groundH(p.x, p.z), p.z); GUNSHIP.aim.copy(GUNSHIP.look); GUNSHIP.ctr.copy(GUNSHIP.look); GUNSHIP.aimS.copy(GUNSHIP.look); GUNSHIP.vel.set(0, 0, 0); GUNSHIP.nextWander = 1e9; };
    window.__view = (m, h, z, p) => { CFG.fixedHour = h; (SENSOR.manual = true, SENSOR).set(m); updateEnvironment(); CFG.zoom = z; __follow(p || __B); __t.sim(0.6); __t.render(); };
    const st = LAYOUT.sites[0]; CFG.zoom = 55; __follow(st); __t.sim(3); window.__B = BATTLE.buildBase(st); __t.sim(3);
  });
  for (const [m, h, z] of [['tv', 11, 55], ['wh', 11, 55], ['bh', 11, 55], ['tv', 11, 110], ['wh', 11, 110], ['wh', 23.5, 55], ['nv', 23.5, 55], ['bh', 23.5, 110]]) await at(([m, h, z]) => __view(m, h, z), [m, h, z]);
  await at(() => __view('wh', 11, 55, LAYOUT.outposts[0]));
  await sheet(wp, shots, 3, 'enemy-base.png');
});
/* liveries (js/livery.js): a line-up of the vehicles, the same models several times over, without and with their liveries; in TV,
   white-hot and night vision; summer and winter (snow on what faces up) */
test('liveries', async ({ wp }) => {
  await wp.page.setViewportSize({ width: 1200, height: 675 });
  const shots = [];
  for (const [liv, season, hour] of [[0, 'summer', 10], [1, 'summer', 10], [1, 'autumn', 10], [1, 'winter', 10]]) {
    await wp.boot({ query: `?hour=${hour}&seed=11&transit=0&season=${season}&hud=0&weather=clear&clouds=0&livery=${liv}` });
    await wp.run(() => {
      ALLIES.update = () => {}; const S = LAYOUT.sites[0];
      const ids = ['t90', 't90', 't90', 't90', 'bmp2', 'bmp2', 'technical', 'techzu', 'abrams', 'abrams', 'stryker', 'stryker', 'humvee', 'humvee', 'jltv', 'tigr'];
      window.__L = ids.map((id, i) => { const g = unitModel(id, i % LIVERY.pool); g.scale.setScalar(ARMOR_SCALE); const x = S.x + ((i % 4) - 1.5) * 12, z = S.z + (Math.floor(i / 4) - 1.5) * 9; g.position.set(x, groundH(x, z), z); g.rotation.y = 0.35; scene.add(g); return g; });
    });
    const modes = liv ? (season === 'summer' ? ['tv', 'wh', 'nv'] : ['tv']) : ['tv', 'wh', 'nv'];
    for (const [zoom, mode] of modes.map(m => [260, m]).concat(season === 'summer' || season === 'winter' ? [[650, 'tv']] : [])) {
      await wp.run(([zoom, mode]) => { const S = LAYOUT.sites[0], p = zoom > 400 ? window.__L[1].position : { x: S.x, z: S.z }; (SENSOR.manual = true, SENSOR).set(mode); HUD.markModes(); updateEnvironment(); GUNSHIP.look.set(p.x, groundH(p.x, p.z), p.z); GUNSHIP.aim.copy(GUNSHIP.look); GUNSHIP.ctr.copy(GUNSHIP.look); GUNSHIP.aimS.copy(GUNSHIP.look); GUNSHIP.vel.set(0, 0, 0); GUNSHIP.nextWander = 1e9; CFG.zoom = zoom; __t.sim(2.5); __t.render(); }, [zoom, mode]);
      shots.push((await wp.page.screenshot()).toString('base64'));
    }
  }
  await sheet(wp, shots, 2, 'liveries.png');
});

/* road craters: a 105 mm, a Hellfire and a GBU-39 on a paved road and on a dirt track, fresh (TV, white-hot) and a minute on (the
   ground's own craters gone, the road's holes stay), at night (TV, night vision); a column driving round them */
test('road craters', async ({ wp }) => {
  const shots = [];
  for (const [hour, mode, wait] of [[11, 'tv', 6], [11, 'wh', 6], [11, 'tv', 70], [11, 'wh', 70], [22, 'tv', 70], [22, 'nv', 70]]) {
    const q = `?seed=11&hour=${hour}&season=summer&weather=clear&clouds=0&mode=${mode}&transit=0&aa=0&hud=0`;
    if (!shots.length) await wp.boot({ query: q }); else await wp.goto(q);
    await wp.run((wait) => {
      const pick = dirt => { for (const r of LAYOUT.roads) { if (!!ROAD_KINDS[r.kind].dirt !== dirt || r.br.some(Boolean) || r.pts.length < 30) continue; const i = r.pts.length >> 1, [x, z] = r.pts[i], [x2, z2] = r.pts[i + 4]; if (Math.abs(x) < 700 && Math.abs(z) < 700) return { x, z, dx: (x2 - x) / 16, dz: (z2 - z) / 16 }; } };
      const P = pick(false), D = pick(true), C = new V3(P.x, 0, P.z);
      blast(new V3(P.x, 0, P.z), 3); blast(new V3(P.x + P.dx * 14, 0, P.z + P.dz * 14), 4.6); blast(new V3(P.x - P.dx * 12 + P.dz * 1.5, 0, P.z - P.dz * 12 - P.dx * 1.5), 2.2);
      if (D && Math.hypot(D.x - P.x, D.z - P.z) < 60) blast(new V3(D.x, 0, D.z), 3);
      for (const g of [GUNSHIP]) { g.look.copy(C); g.aim.copy(C); g.aimS.copy(C); g.ctr.copy(C); g.vel.set(0, 0, 0); g.nextWander = 1e9; }
      CFG.zoom = 400; __t.sim(wait); __t.render();
    }, wait);
    shots.push((await wp.page.screenshot()).toString('base64'));
  }
  // a column going round a GBU-39's crater in its lane (seed 11's long paved road), three moments
  await wp.goto('?seed=11&hour=11&season=summer&weather=clear&clouds=0&mode=tv&transit=0&aa=0&hud=0');
  const det = [];
  for (let k = 0; k < 3; k++) {
    await wp.run((k) => {
      if (!k) {
        let base = 0, P = null;
        for (const rd of LAYOUT.roads) { const n = rd.pts.length; if (!P && !ROAD_KINDS[rd.kind].dirt && n > 80 && !rd.br.some(Boolean)) { const p = Path.fromNodes(Array.from({ length: n }, (_, i) => base + i)); if (p.L > 300) P = p; } base += n; }
        const V = ['tank', 'apc', 'car'].map(t => new Vehicle(t, 'ally')), col = new Column(V); col.place(P); V[0].setPath(P, 120, true); for (let i = 1; i < V.length; i++) V[i].setPath(P, 120 - i * 14, true);
        const c = new V3(); P.at(170, 1, c); blast(c, 4.6); window.__det = col;
        for (const g of [GUNSHIP]) { g.look.copy(c); g.aim.copy(c); g.aimS.copy(c); g.ctr.copy(c); g.vel.set(0, 0, 0); g.nextWander = 1e9; } CFG.zoom = 260; __t.sim(4);
      }
      for (let i = 0; i < 90; i++) { window.__det.update(0.05, true); __t.sim(0.05); }
      __t.render();
    }, k);
    det.push((await wp.page.screenshot()).toString('base64'));
  }
  await sheet(wp, shots.concat(det.slice(1)), 2, 'road-craters.png');
});

/* ===== the gunship's shadow (PLANE_SHADOW, js/gunship.js) =====
   -g "plane shadow" → test-results/plane-shadow.png (the aircraft down-sun, its shadow through the frame: TV at 11, 8 and 18 h,
   white-hot at 11, night vision by moonlight) and plane-shadow.gif (TV, the orbit ×PS_GIF.fast so the shadow crosses in the clip). */
const PS_GIF = { w: 480, h: 270, frames: 64, fps: 10, colors: 64, fast: 4 };
const PS_Q = '?seed=11&season=summer&weather=clear&clouds=0&transit=0&hud=0&peace=0&weapons=g25';
const downSun = (lead) => { GUNSHIP.nextWander = 1e9; camAz = Math.atan2(SUN_DIR.z, SUN_DIR.x) + lead; };   // (the aircraft between the sun and the sensor's point)
test('plane shadow', async ({ wp }) => {
  await wp.page.setViewportSize({ width: 960, height: 540 });
  await wp.boot({ query: PS_Q + '&hour=11' });
  const shots = [];
  for (const [m, h, on] of [['tv', 11, 1], ['tv', 11, 0], ['wh', 11, 1], ['tv', 8, 1], ['tv', 18, 1], ['nv', 23.5, 1]]) {
    await wp.run(([m, h, on, ds]) => { CFG.fixedHour = h; CFG.planeShadow = !!on; (SENSOR.manual = true, SENSOR).set(m); updateEnvironment(); (0, eval)('(' + ds + ')')(0.04); __t.sim(0.5); __t.render(); }, [m, h, on, downSun.toString()]);
    shots.push((await wp.page.screenshot()).toString('base64'));
  }
  await sheet(wp, shots, 2, 'plane-shadow.png');
});
test('plane shadow gif', async ({ wp }) => {
  test.setTimeout(6 * 60 * 1000);
  await wp.page.setViewportSize({ width: 960, height: 540 });
  await wp.boot({ query: PS_Q + '&hour=10.5' });
  await wp.run(([k, ds]) => { CFG.orbit *= k; (0, eval)('(' + ds + ')')(0.45); }, [PS_GIF.fast, downSun.toString()]);
  const frames = [];
  for (let i = 0; i < PS_GIF.frames; i++) {
    await wp.sim(1 / PS_GIF.fps);
    const b64 = await wp.run(([w, h]) => {
      __t.render(); const c = window.__psC || (window.__psC = Object.assign(document.createElement('canvas'), { width: w, height: h })), g = c.getContext('2d');
      g.imageSmoothingQuality = 'high'; g.drawImage(renderer.domElement, 0, 0, w, h);
      const d = g.getImageData(0, 0, w, h).data; let s = ''; for (let j = 0; j < d.length; j += 0x8000) s += String.fromCharCode.apply(null, d.subarray(j, j + 0x8000));
      return btoa(s);
    }, [PS_GIF.w, PS_GIF.h]);
    frames.push(new Uint8Array(Buffer.from(b64, 'base64')));
  }
  const { GIFEncoder, quantize, applyPalette } = require('gifenc');
  const all = new Uint8Array(frames[0].length * Math.ceil(frames.length / 3)); frames.filter((f, i) => i % 3 === 0).forEach((f, i) => all.set(f, i * f.length));
  const palette = quantize(all, PS_GIF.colors), gif = GIFEncoder();
  frames.forEach((f, i) => gif.writeFrame(applyPalette(f, palette), PS_GIF.w, PS_GIF.h, i ? { delay: 1000 / PS_GIF.fps } : { palette, delay: 1000 / PS_GIF.fps, repeat: 0 }));
  gif.finish(); fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(path.join(OUT, 'plane-shadow.gif'), gif.bytes());
});
