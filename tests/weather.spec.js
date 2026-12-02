// Weather, clouds, night, anti-aircraft fire: what shows when, and that none of it touches the fight
const { test, expect } = require('./support/harness');

test('rain and snow fall only in their weather; fog closes in; clouds leave when a fight starts', async ({ wp }) => {
  await wp.boot({ query: '?hour=12&seed=11&weather=clear&clouds=100&transit=0' });
  await wp.sim(20);
  const clear = await wp.run(() => ({ drops: WEATHER.drops.items.filter(i => i.on).length, far: scene.fog.far, cover: WEATHER.cover, sun: sunLight.intensity }));
  expect(clear.drops).toBe(0); expect(clear.cover).toBeGreaterThan(10);
  await wp.run(() => { CFG.weather = 'rain'; }); await wp.sim(40);
  const rain = await wp.run(() => ({ drops: WEATHER.drops.items.filter(i => i.on).length, k: WEATHER.k.rain, sun: sunLight.intensity }));
  expect(rain.k).toBe(1); expect(rain.drops).toBeGreaterThan(300); expect(rain.sun).toBeLessThan(clear.sun * 0.6);
  await wp.run(() => { CFG.weather = 'fog'; }); await wp.sim(40);
  const fog = await wp.run(() => ({ drops: WEATHER.drops.items.filter(i => i.on).length, far: scene.fog.far }));
  expect(fog.drops).toBe(0); expect(fog.far).toBeLessThan(clear.far * 0.75);
  await wp.sim(12, { audio: true });
  expect(await wp.run(() => [AUD.combat, WEATHER.cover, WEATHER.fx.live.length])).toEqual([true, 0, 0]);
});

test('anti-aircraft fire and flares only in a fight, and not with the setting off', async ({ wp }) => {
  await wp.boot({ query: '?hour=12&seed=11&weather=clear' });
  await wp.sim(60);
  expect(await wp.run(() => [AA.shots, AA.launched, AA.flares.length])).toEqual([0, 0, 0]);
  const r = await wp.run(() => {
    __t.sim(6, { audio: true });
    // (over the enemy's base, where its guns are: only vehicles and those guns fire up at the aircraft, and a fight the sensor
    // follows may have none near it for minutes)
    const B = BATTLE.base; if (B) { GUNSHIP.look.set(B.x, groundH(B.x, B.z), B.z); GUNSHIP.aim.copy(GUNSHIP.look); GUNSHIP.aimS.copy(GUNSHIP.look); GUNSHIP.ctr.copy(GUNSHIP.look); GUNSHIP.vel.set(0, 0, 0); }
    AA.nextSam = 0; let flares = 0; const from = { gun: {}, sam: {} }, seenB = new Set();
    const launch0 = AA.launch; AA.launch = function (u) { const k = u.kind === 'inf' ? (u.sam ? 'manpads' : 'rifle') : u.type; from.sam[k] = (from.sam[k] || 0) + 1; return launch0.call(this, u); };
    let guns = 0, aimed = 0;
    for (let i = 0; i < 2400; i++) {
      __t.sim(0.05, { audio: true }); flares = Math.max(flares, AA.flares.length);
      for (const b of AA.bursts) if (!seenB.has(b)) { seenB.add(b); const k = b.u.type === 'aa' ? 'base' : b.u.spec.aa ? b.u.spec.id : 'other:' + (b.u.spec.id || b.u.kind); from.gun[k] = (from.gun[k] || 0) + 1; }
      for (const u of UNITS) {   // the base's guns: turned to the aircraft a few seconds after they appear
        if (u.type !== 'aa' || !u.alive) continue; u.__t0 = u.__t0 || T; if (T - u.__t0 < 4) continue;
        u.obj.updateWorldMatrix(true, false); const e = u.obj.matrixWorld.elements, dx = camera.position.x - u.pos.x, dz = camera.position.z - u.pos.z, d = Math.hypot(dx, dz);
        guns++; if ((e[0] * dx + e[2] * dz) / d / Math.hypot(e[0], e[2]) > 0.95) aimed++;   // (not every moment: the aircraft may pass right over a gun)
      }
    }
    AA.launch = launch0;
    return { base: !!B, shots: AA.shots, launched: AA.launched, flares, guns, aimed: aimed / Math.max(1, guns), from };
  });
  console.log('AA ' + JSON.stringify(r));
  expect(r.base, 'the enemy has a base').toBe(true); expect(r.shots).toBeGreaterThan(20); expect(r.launched).toBeGreaterThan(0); expect(r.flares).toBeGreaterThan(0);
  // only the air defence fires up: the base's guns, a Shilka, a ZU-23-2 (a spec's aa); missiles only from a soldier with a launcher
  for (const k in r.from.gun) expect(k, 'a burst from').not.toMatch(/^other/);
  expect(Object.keys(r.from.sam)).toEqual(['manpads']);
  expect(r.guns, 'guns seen').toBeGreaterThan(0); expect(r.aimed, 'the guns point at the aircraft').toBeGreaterThan(0.9);
  await wp.run(() => { CFG.aa = false; const a = AA.shots; __t.sim(60, { audio: true }); window.__d = AA.shots - a; });
  expect(await wp.run(() => window.__d), 'with the setting off').toBeLessThan(20);
});

test('the auto vision follows day and night until a mode is clicked; windows light up at night; nothing recompiles', async ({ wp }) => {
  await wp.boot({ query: '?hour=12&seed=11&mode=auto&weather=rain&spot=town&transit=0' });
  await wp.run(() => __t.render());
  const p0 = await wp.run(() => renderer.info.programs.length);
  expect(await wp.run(() => SENSOR.mode)).toBe('tv');
  const night = await wp.run(() => { CFG.fixedHour = 0; updateEnvironment(); __t.render(); return { mode: SENSOR.mode, win: WIN_MAT.emissive.r, progs: renderer.info.programs.length }; });
  expect(night.mode).toBe('wh'); expect(night.win).toBeGreaterThan(0.2); expect(night.progs).toBe(p0);
  await wp.page.click('#modes button[data-m=nv]');
  const day = await wp.run(() => { CFG.fixedHour = 12; updateEnvironment(); __t.render(); return { mode: SENSOR.mode, win: WIN_MAT.emissive.r, progs: renderer.info.programs.length }; });
  expect(day.mode).toBe('nv'); expect(day.win).toBe(0); expect(day.progs).toBe(p0);
  // the other auto: night vision at night
  const nv = await wp.run(() => { SENSOR.manual = false; CFG.vision = 'autonv'; SENSOR.set(SENSOR.initial()); const a = SENSOR.mode; CFG.fixedHour = 0; updateEnvironment(); __t.render(); const n = SENSOR.mode; CFG.fixedHour = 12; updateEnvironment(); __t.render(); return { a, n, d: SENSOR.mode, progs: renderer.info.programs.length }; });
  expect(nv).toEqual({ a: 'tv', n: 'nv', d: 'tv', progs: p0 });
});

/* the shadows of clouds overhead: a share of the land near the setting, sliding with the wind; none under fog or with the setting at 0 */
test('cloud shadows cover their share of the land, drift on the wind, fade in fog, and go with the setting', async ({ wp }) => {
  await wp.boot({ query: '?hour=12&seed=11&weather=clear&transit=0&cshade=40' });
  const r = await wp.run(() => {
    __t.sim(2); const B = SU.uCloudB.value, A0 = SU.uCloudA.value.clone(), cover = CLOUD_SHADE.q.filter(v => v > B.y).length / CLOUD_SHADE.q.length;
    __t.sim(10); const moved = SU.uCloudA.value.clone().sub(A0);
    const out = { depth: B.x, cover, dx: moved.x * CS_TILE[0], wx: WIND.x, map: !!SU.uCloudMap.value };
    CFG.weather = 'fog'; __t.sim(40); out.fog = SU.uCloudB.value.x;
    CFG.weather = 'clear'; __t.sim(40); out.back = SU.uCloudB.value.x;
    CFG.cloudShadows = 0; __t.sim(1); out.off = SU.uCloudB.value.x;
    return out;
  });
  expect(r.map).toBe(true); expect(r.depth).toBeGreaterThan(0.5); expect(r.cover).toBeGreaterThan(0.35); expect(r.cover).toBeLessThan(0.45);
  expect(Math.sign(r.dx)).toBe(-Math.sign(r.wx)); expect(Math.abs(r.dx)).toBeGreaterThan(50);   // (the offset goes against the wind: the shadows move with it, ~11 m/s)
  expect(r.fog).toBe(0); expect(r.back).toBeGreaterThan(0.5); expect(r.off).toBe(0);
});
