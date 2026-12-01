// The music drives the fight: units fire on the beats of their band, at a pace set by how dense the music is (the same damage a
// second), quiet parts and drops and the AA on the beat
const { test, expect } = require('./support/harness');

test('the audio listener is registered as the page loads, before the map is built (WE can miss a late one)', async ({ wp }) => {
  await wp.boot({ query: '?hour=12&seed=11' });
  expect(await wp.run(() => typeof window.__audio === 'function' && window.__audioEarly)).toBe(true);
  await wp.sim(20, { audio: true });
  expect(await wp.run(() => AUD.combat)).toBe(true);
});

test('the units fire on the beats, mostly of their own band', async ({ wp }) => {
  await wp.boot({ query: '?hour=12&seed=11' });
  await wp.sim(90, { audio: true });
  const s = await wp.run(() => BATTLE.stat);
  expect(s.uShots).toBeGreaterThan(150);
  expect(s.uBeat / (s.uBeat + s.uLate), 'shots on a beat').toBeGreaterThan(0.9);
  expect(s.uBand / s.uBeat, 'shots on a beat of their band').toBeGreaterThan(0.6);
  expect(s.volleys).toBeGreaterThan(0);
});

test('music with no beats: the units still fire', async ({ wp }) => {
  await wp.boot({ query: '?hour=12&seed=11' });
  const s = await wp.run(() => {
    const flat = () => new Array(128).fill(0.25);   // (steady: no rise, no beat)
    __t.sim(90, { audio: true, spec: flat });
    return { combat: AUD.combat, ...BATTLE.stat };
  });
  expect(s.combat).toBe(true);
  expect(s.uBeat).toBe(0);
  expect(s.uLate).toBeGreaterThan(40);
});

test('denser music: more shots, the same damage a second', async ({ wp }) => {
  await wp.boot({ query: '?hour=12&seed=11' });
  const r = await wp.run(() => {
    const u = UNITS.find(o => o.side === 'ally' && o.kind === 'tank') || UNITS.find(o => o.side === 'ally' && o.spec.fire);
    const tgt = { alive: true, kind: 'inf', pos: CAM_TGT.clone(), ah: 1.6 };   // (in the frame: further off nobody fires, FIRE_NEAR)
    const fire0 = BATTLE.unitFire, out = {};
    for (const H of [0.1, 1]) {
      Object.defineProperty(AUD, 'heavy', { get: () => H, set() {}, configurable: true });
      let n = 0, dmg = 0; BATTLE.unitFire = (w, t, F, pace) => { if (w === u) { n++; dmg += F.dmg / (pace || 1); } };
      u.tgt = tgt; u.think = 1e9; u.cool = 0; u.ready = 0;
      for (let i = 0; i < 2400; i++) {   // 120 s, a beat in every band every half second
        T += 0.05; BATTLE.think(u, 0.05, true);
        if (i % 10 === 0) for (const b of ['low', 'mid', 'high']) BATTLE.unitsOnBeat(b, 1.2, false);
      }
      out[H] = { n, dps: dmg / 120, pace: BATTLE.pace() };
    }
    delete AUD.heavy; AUD.heavy = 0; BATTLE.unitFire = fire0; u.think = 0;
    return { kind: u.kind, out };
  });
  const lo = r.out['0.1'], hi = r.out['1'];
  expect(hi.pace).toBeCloseTo(2, 2); expect(lo.pace).toBeCloseTo(0.75, 2);
  expect(hi.n / lo.n, `${r.kind}: shots`).toBeGreaterThan(1.8);
  expect(hi.dps / lo.dps, `${r.kind}: damage a second`).toBeGreaterThan(0.8);
  expect(hi.dps / lo.dps, `${r.kind}: damage a second`).toBeLessThan(1.25);
});

test('a quiet part, then the kick back: one drop each time, a surge; the AA bursts start on beats', async ({ wp }) => {
  await wp.boot({ query: '?hour=12&seed=11' });
  const r = await wp.run(() => {
    const drops = [], calm = []; let wasCalm = false;
    for (let i = 0; i < 2400; i++) {   // 120 s of the demo loop with its quiet part and its silent bars (23 s a loop)
      __t.sim(0.05, { audio: true, pauses: true });
      if (BATTLE.stat.drops > drops.length) drops.push({ t: T, surge: BATTLE.surgeUntil - T, fighting: AUD.fighting });
      if (AUD.calm && !wasCalm) calm.push(T); wasCalm = AUD.calm;
    }
    return { drops, calm, aud: AUD.drops, combat: AUD.combat, aaBeat: AA.onBeatN, aaLate: AA.late };
  });
  expect(r.combat).toBe(true);
  expect(r.calm.length, 'quiet parts').toBeGreaterThanOrEqual(4);
  expect(r.drops.length, 'drops').toBeGreaterThanOrEqual(3);
  expect(r.drops.length).toBeLessThanOrEqual(6);
  expect(r.aud).toBe(r.drops.length);
  for (let i = 1; i < r.drops.length; i++) expect(r.drops[i].t - r.drops[i - 1].t).toBeGreaterThan(19.9);
  for (const d of r.drops) { expect(d.fighting).toBe(true); expect(d.surge).toBeGreaterThan(3.5); }
  expect(r.aaBeat).toBeGreaterThan(3);
  expect(r.aaLate, 'AA bursts that found no beat').toBeLessThanOrEqual(r.aaBeat / 4);
});

test('the tempo from the kicks; faster music, the guns fire faster: between the beats on the kick\'s grid, the 105 mm reloads sooner', async ({ wp }) => {
  await wp.boot({ query: '?hour=12&seed=11&weapons=g25,h105&auto=0&transit=0' });
  const r = await wp.run(() => {
    const out = {}, dummy = { alive: true, kind: 'inf', side: 'enemy', pos: new THREE.Vector3(), ah: 1.1 };
    __t.sim(8, { audio: true, bpm: 90 }); for (let i = 0; i < 1200 && GUNSHIP.state !== 'orbit'; i++) __t.sim(0.05, { audio: true, bpm: 90 });
    BATTLE.target = () => { dummy.pos.copy(CAM_TGT); return dummy; }; BATTLE.onReticle = () => true; BATTLE.near = () => true;   // (always something under the reticle: the rate is the music's)
    for (const bpm of [90, 160]) {
      __t.sim(6, { audio: true, bpm });   // (the tempo settles)
      ARMS.select('g25'); const s0 = BATTLE.stat.shots, b0 = BATTLE.stat.subShots;
      __t.sim(40, { audio: true, bpm });
      const shots = BATTLE.stat.shots - s0, subs = BATTLE.stat.subShots - b0;
      ARMS.select('h105'); ARMS.st.h105.reload = 0; ARMS.st.h105.mag = 1; ARMS.shoot();
      out[bpm] = { bpm: AUD.bpm, tempo: AUD.tempo, shots, subs, rate: (shots + subs) / 40, rl: ARMS.st.h105.rl };
    }
    out.subOff = BATTLE.stat.subOff;
    return out;
  });
  console.log(JSON.stringify(r));
  const slow = r['90'], fast = r['160'];
  expect(Math.abs(slow.bpm - 90)).toBeLessThan(8); expect(Math.abs(fast.bpm - 160)).toBeLessThan(12);   // (the spectrum comes 20 times a second here: the beats' times are rounded to 50 ms)
  expect(slow.tempo).toBeLessThan(0.05); expect(fast.tempo).toBeGreaterThan(0.9);
  expect(slow.subs).toBe(0); expect(fast.subs).toBeGreaterThan(fast.shots);
  expect(fast.rate / slow.rate, 'the 25 mm\'s triggers a second').toBeGreaterThan(2.5);
  expect(r.subOff, 'between the beats, on the grid').toBeLessThan(0.06);
  expect(fast.rl).toBeLessThan(slow.rl * 0.6);
});

test('a song fading out: the gunship fires less and less, and not at all at its end (every weapon on the same rule; the 105 mm here)', async ({ wp }) => {
  test.setTimeout(120000);
  await wp.boot({ query: '?hour=11&seed=11&transit=0&weapons=h105&auto=0' });
  const r = await wp.run(() => {
    let t0 = 0; const fade = t => t < 40 ? 1 : t < 70 ? 1 - (t - 40) / 30 * 0.9 : 0.1;   // (40 s of music, a 30 s fade to a tenth, 5 s there: over 15 s it was one or two shots in its second half, a draw of the fight's away from failing)
    const spec = rt => { if (!t0) t0 = rt; const k = fade(rt - t0); return demoSpectrum(rt, 128, false).map(v => v * k); };
    const S = BATTLE.stat, at = []; __t.sim(10, { audio: true, spec });
    for (const sec of [30, 15, 15, 5]) { const s0 = S.shots; __t.sim(sec, { audio: true, spec }); at.push((S.shots - s0) / sec); }
    return { loud: at[0], early: at[1], late: at[2], end: at[3], fadeNow: AUD.fade };   // (the fade's first half: down a quarter at most, as a quieter verse)
  });
  console.log(JSON.stringify(r));
  expect(r.loud, 'shots a second while it plays').toBeGreaterThan(0.3);
  expect(r.late, 'fewer in the second half of the fade').toBeLessThan(r.loud * 0.5);
  expect(r.end, 'none at a tenth of its loudness').toBe(0); expect(r.fadeNow).toBe(0);
});
