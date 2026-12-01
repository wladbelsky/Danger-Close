'use strict';
/* ===== Quiet time: the allies' life between the fights (no music, no enemy left) =====
   What the wallpaper shows most of the time, so something goes on in it, none of it a fight:
   - supply convoys (`convoy`): an escort, one to three trucks (the HEMTT, the fueler), an escort, along the roads from one outpost
     to another or between an outpost and a road out at the map's edge; of a few ways drawn, the one that passes nearest the
     sensor's point. Sent out of sight, taken away out of sight at the end of their way. Only in silence: one under way when a fight
     starts drives on through it and is taken away as soon as it is out of sight.
   - the pads (`pad`): a fueler parked by every outpost's pad, a ground crew of three by it. Once the helicopter on the pad has
     stopped its rotor the crew walk out to it and work round it (a hose from the fueler's reel to it while one stands at its side),
     and back to the fueler before it lifts off. A prop: no unit, not in the fight; in a fight too.
   - patrols dropped by helicopter (`drop`): an allied transport on its round is sent to a landing zone in the frame (open, level
     ground near the sensor's point), lands, lets a squad out (js/insert.js, `peace`), idles while they walk a loop round it, takes
     them back aboard one by one at its doors and lifts off. A fight starting calls them back at once.
   - IR strobes at night (`strobe`): every allied soldier and vehicle blinks a strobe only night vision sees (an additive pool whose
     gain is 0 in any other mode: no recompile), short flashes on a period of its own each.
   Its random draws are its own (PC_RNG, pcOwn round what it makes): making them shifts nobody else's.                                                                  */
const PEACE_CFG = {
  convoy: { every: [70, 140], first: [15, 35], min: 450, tries: 14, gone: 0.3, life: 900, edge: 110, linger: 20 },   // (linger: s at its end in sight before it drives on elsewhere)
  pad: { at: [16, 19.6], rest: [[11.5, 16.4], [14.5, 16.2], [19.5, 16.4]], work: [[[0.5, 2.6], [6, 0.8]], [[0, -2.8], [-7, 0.6]], [[-3, 2.7], [3.5, -2.4]]], v: 1.25, stay: [5, 12], back: 14 },   // (work: each man's two spots round the helicopter, forward / right of it; the first's first: its fuel point)
  drop: { every: [90, 170], first: [25, 50], r: [0.1, 0.75], lz: 9, clear: 30, lap: [45, 80], back: 40, v: 2.4, door: 2.4, tries: 30 },
  strobe: { period: [1.1, 1.6], on: 0.07, size: 2.2, k: 5, col: [0.9, 1, 0.9] }
};
const PC_RNG = mulberry32(0x9eace), pcRand = (a, b) => a + (b - a) * PC_RNG(), pcPick = a => a[Math.floor(PC_RNG() * a.length)];
function pcOwn(fn) { const r = Math.random; Math.random = PC_RNG; try { return fn(); } finally { Math.random = r; } }   // (what it makes draws on its own stream too: the soldiers', the vehicles' own draws as they are made)
const CONVOY_MIX = { lead: ['jltv', 'matv', 'humvee'], truck: ['hemtt', 'fueler', 'hemtt'], tail: ['jltv', 'humvee', 'matv'] };
const _pq = new V3(), _pr = new V3(), _py = new V3(0, 1, 0);
const PEACE = {
  convoys: [], pads: [], squads: [], drop: null, nextConvoy: 0, nextDrop: 0, ends: null, strobes: null, hoseGeo: null, irN: 0,
  stat: { convoys: 0, arrived: 0, drops: 0, called: 0, landed: 0, boarded: 0, strobes: 0, served: 0 },
  init() {
    this.on = QS.get('peace') !== '0';   // (?peace=0: none of it, not even the pads' fuelers and crews)
    this.nextConvoy = T + pcRand(...PEACE_CFG.convoy.first); this.nextDrop = T + pcRand(...PEACE_CFG.drop.first);
    this.strobes = new SpriteFX(scene, TEX.flash, THREE.AdditiveBlending, 256, false, 0); this.strobes.mesh.renderOrder = 6;
    const g = this.hoseGeo = new THREE.CylinderGeometry(0.05, 0.05, 1, 5); g.translate(0, 0.5, 0);
    const hm = sensorMat(new THREE.MeshPhongMaterial({ color: 0x141412, shininess: 6 }), 0.1);
    pcOwn(() => { for (const P of this.on ? ALLIES.posts : []) {
      const o = P.o, C = PEACE_CFG.pad, [x, z] = o.at(...C.at), yaw = Math.atan2(o.uz, o.ux);
      const truck = unitModel('fueler'); truck.scale.setScalar(ARMOR_SCALE); truck.position.set(x, groundH(x, z), z); truck.rotation.y = -yaw; scene.add(truck);
      TRACKS.push({ obj: truck, side: 'ally', inf: false, h: UNIT_SPEC.fueler.trackH });
      const hose = new THREE.Mesh(g, hm); hose.visible = false; hose.castShadow = true; scene.add(hose);
      const rest = C.rest.map(q => o.at(...q)), crew = rest.map(([rx, rz]) => { const s = INF.add('ally', rx, rz); if (s) { s.a = Math.atan2(P.pad.z - rz, P.pad.x - rx); s.goal = null; s.stay = 0; } return s; }).filter(Boolean);
      this.pads.push({ P, truck, yaw, hose, rest, crew, served: null });
    } });
  },
  /* silence: no music and nobody of the enemy's left */
  quiet() { return !AUD.combat && !UNITS.some(u => u.side === 'enemy' && u.alive); },
  update(dt) {
    const q = this.on && this.quiet();
    pcOwn(() => { this.convoyStep(dt, q); this.drops(dt, q);
    for (const p of this.pads) this.padStep(p, dt);
    this.sweep();
    for (let i = this.squads.length - 1; i >= 0; i--) { const s = this.squads[i]; if (!s.boarding) s.update(dt); if (!s.m.length) this.squads.splice(i, 1); } });   // (all of it on its own stream: what goes on in silence shifts none of the fights' draws)
  },

  /* ---- supply convoys ---- */
  /* where a convoy may start or end: the outposts' gates and the roads' ends at the map's edge */
  endpoints() {
    if (!this.ends) {
      const N = ROADNET, E = MAP_HALF - PEACE_CFG.convoy.edge; this.ends = [];
      for (let k = 0; k < N.X.length; k++) if (N.adj[k].length === 1 && !N.BR[k] && Math.max(Math.abs(N.X[k]), Math.abs(N.Z[k])) > E) this.ends.push({ node: k, P: null });
    }
    return ALLIES.posts.filter(P => P.gateNode >= 0).map(P => ({ node: P.gateNode, P })).concat(this.ends);
  },
  hidden(e) { if (e.P) return !ALLIES.seen(e.P.o); const N = ROADNET; _pq.set(N.X[e.node], groundH(N.X[e.node], N.Z[e.node]), N.Z[e.node]); return !VIEW.onScreen(_pq, 0.3); },
  convoyStep(dt, quiet) {
    const C = PEACE_CFG.convoy;
    if (quiet && T > this.nextConvoy && !this.convoys.length) { this.nextConvoy = T + 5; if (this.send()) this.nextConvoy = T + pcRand(...C.every); }
    for (let i = this.convoys.length - 1; i >= 0; i--) {
      const J = this.convoys[i], c = J.col;
      if (!c.u.length) { this.convoys.splice(i, 1); continue; }
      const war = AUD.combat || BATTLE.base; c.update(dt, J.state === 'go' && (war || !c.engaged));   // (in a fight it drives on: not a party to it)
      if (J.state === 'go' && c.done) { J.state = 'end'; J.endT = T; this.stat.arrived++; }
      if (J.state === 'end' && T - J.endT > C.linger && T - J.t0 < C.life) {   // (still in sight at its end: on elsewhere, out of the way of the gate)
        const nx = this.endpoints().filter(e => e.node !== J.to.node && this.hidden(e)); const e = nx.length && pcPick(nx);
        if (e && c.reroute(e.node)) { J.state = 'go'; J.to = e; } else J.endT = T;
      }
      if ((J.state === 'end' || war || T - J.t0 > C.life) && c.u.every(v => !VIEW.onScreen(v.pos, C.gone))) { for (const v of c.u.slice()) v.remove(); this.convoys.splice(i, 1); }   // (at the end of its way, or lost on it, out of sight: gone)
    }
  },
  /* a convoy on its way, from out of sight; of the ways drawn, the one nearest the sensor's point; false: none */
  send() {
    const C = PEACE_CFG.convoy, N = ROADNET, E = this.endpoints(); if (E.length < 2) return false;
    let best = null;
    for (let t = 0; t < C.tries; t++) {
      const a = pcPick(E), b = pcPick(E); if (a === b || (!a.P && !b.P) || !this.hidden(a)) continue;
      if (Math.hypot(N.X[a.node] - N.X[b.node], N.Z[a.node] - N.Z[b.node]) < C.min) continue;
      const nodes = ROADNET.route(a.node, b.node); if (!nodes || nodes.length < 60) continue;
      let d = Infinity; for (let i = 0; i < nodes.length; i += 4) d = Math.min(d, Math.hypot(N.X[nodes[i]] - CAM_TGT.x, N.Z[nodes[i]] - CAM_TGT.z));
      if (!best || d < best.d) best = { d, nodes, a, b };
    }
    if (!best) return false;
    const ids = [pcPick(CONVOY_MIX.lead)]; for (let n = Math.floor(pcRand(1, 4)); n > 0; n--) ids.push(pcPick(CONVOY_MIX.truck)); ids.push(pcPick(CONVOY_MIX.tail));
    const col = new Column(pcOwn(() => ids.map(id => new Vehicle(id, 'ally'))));
    col.place(Path.fromNodes(best.nodes.slice(0, -3)));   // (it stops short of the gate: the garrison drives out through it)
    this.convoys.push({ col, state: 'go', t0: T, from: best.a, to: best.b }); this.stat.convoys++;
    return true;
  },

  /* ---- the pads: the fueler and its crew ---- */
  padStep(S, dt) {
    const C = PEACE_CFG.pad, h = S.P.heli, on = h && h.alive && h.state === 'pad' && h.spin < 1.5 && h.timer > C.back;   // (on the pad, the rotor stopped; back to the fueler before it lifts off)
    if (on && S.served !== h) { S.served = h; this.stat.served++; }
    const c = Math.cos(h ? h.yaw : 0), s = Math.sin(h ? h.yaw : 0);
    S.crew.forEach((m, i) => {
      if (!m.goal || (on !== !!m.work)) { m.work = on; m.stay = 0; m.until = 0; m.slot = 0; m.goal = on ? null : S.rest[i]; }
      if (on && !m.goal) { const w = C.work[i % C.work.length][m.slot]; m.goal = [h.pos.x + c * w[0] - s * w[1], h.pos.z + s * w[0] + c * w[1]]; }
      const dx = m.goal[0] - m.position.x, dz = m.goal[1] - m.position.z, d = Math.hypot(dx, dz); m.px = m.position.x; m.pz = m.position.z;
      if (d > 0.15) { const mv = Math.min(d, C.v * dt); m.position.x += dx / d * mv; m.position.z += dz / d * mv; m.a = approachAngle(m.a, Math.atan2(dz, dx), dt * 5); m.position.y = groundH(m.position.x, m.position.z); }
      else {
        if (on) { m.a = approachAngle(m.a, Math.atan2(h.pos.z - m.position.z, h.pos.x - m.position.x), dt * 3); if ((m.stay += dt) > (m.until || (m.until = pcRand(...C.stay) * (i === 0 && !m.slot ? 2.5 : 1)))) { m.stay = 0; m.until = 0; m.slot = 1 - m.slot; m.goal = null; } }   // (between his two spots; the first holds the hose at the fuel point longer)
        else if (h && h.alive) m.a = approachAngle(m.a, Math.atan2(h.pos.z - m.position.z, h.pos.x - m.position.x), dt * 2);
      }
      Squad.prototype.legs(m, dt);
    });
    const f = S.crew[0], fuel = on && f && f.work && f.slot === 0 && f.goal && Math.hypot(f.goal[0] - f.position.x, f.goal[1] - f.position.z) < 0.3;
    S.hose.visible = !!fuel;
    if (fuel) {   // (from the fueler's reel on its side towards the pad, to the helicopter's side by the man holding it)
      const t = S.truck.position, ty = S.yaw, rc = Math.cos(ty), rs = Math.sin(ty), side = ((h.pos.x - t.x) * -rs + (h.pos.z - t.z) * rc) > 0 ? 1 : -1;
      _pq.set(t.x + rc * -1.6 * ARMOR_SCALE - rs * side * 0.48 * ARMOR_SCALE, t.y + 0.66 * ARMOR_SCALE, t.z + rs * -1.6 * ARMOR_SCALE + rc * side * 0.48 * ARMOR_SCALE);
      _pr.set(f.position.x + Math.cos(f.a) * 0.6, f.position.y + 1.1, f.position.z + Math.sin(f.a) * 0.6);
      S.hose.position.copy(_pq); _pr.sub(_pq); const L = _pr.length() || 0.01; S.hose.quaternion.setFromUnitVectors(_py, _pr.multiplyScalar(1 / L)); S.hose.scale.set(1, L, 1);
    }
  },

  /* ---- patrols dropped by helicopter ---- */
  drops(dt, quiet) {
    const C = PEACE_CFG.drop;
    if (!this.drop) {
      if (!quiet || T < this.nextDrop) return;
      this.nextDrop = T + 4;
      const h = ALLIES.helis.find(h => h.alive && h.spec.cargo && h.cargo > 0 && h.state === 'fly' && !h.lz);
      if (!h) { const p = ALLIES.helis.find(h => h.alive && h.spec.cargo && h.state === 'pad' && h.timer > 25); if (p) p.timer = 25; return; }   // (a transport on its pad: up a little sooner, its crew's work seen first)
      const lz = this.pickLZ(); if (!lz) return;
      h.lz = { x: lz.x, z: lz.z, phase: 'in', t: 0, peace: true }; h.atk = h.arm = null;
      this.drop = { h, L: h.lz, until: 0, back: 0 }; this.stat.drops++; this.nextDrop = T + pcRand(...C.every);
      return;
    }
    const D = this.drop, h = D.h, L = D.L, q = L.q;
    if (!h.alive || h.out || h.state === 'crash' || h.lz !== L) {   // (shot down, or its landing given up: whoever got out walks on round where they were, taken away once out of sight)
      if (q) { q.boarding = false; q.orphan = true; } this.drop = null; return;
    }
    if (AUD.combat && (L.phase === 'in' || L.phase === 'down')) {   // (a fight starting before it is down: no landing in it; on its way, back on its round; on its way down, up again, the squad aboard)
      if (L.phase === 'in') { h.lz = null; h.wps = h.round(); } else L.phase = 'up';
      this.stat.called++; this.drop = null; return;
    }
    if (L.phase === 'unload' && !D.landed) { D.landed = true; this.stat.landed++; }
    if (L.phase === 'wait') {
      if (!q || !q.m.length) { L.phase = 'up'; this.drop = null; return; }
      if (!D.until) D.until = T + pcRand(...C.lap);
      if ((T > D.until || AUD.combat) && !D.back) { D.back = T; q.wps = [q.home]; q.wi = 0; q.wait = 0; q.go = AUD.combat ? T + 30 : 0; }   // (back to the helicopter; running, called back to a fight)
      if (D.back && (Math.hypot(q.m[0].position.x - q.home[0], q.m[0].position.z - q.home[1]) < 2.5 || T - D.back > C.back)) { L.phase = 'board'; q.boarding = true; }
    } else if (L.phase === 'board') {
      const c = Math.cos(h.yaw), s = Math.sin(h.yaw);
      for (const m of q.m.slice()) {
        const sd = ((m.position.x - h.pos.x) * -s + (m.position.z - h.pos.z) * c) > 0 ? 1 : -1, x = h.pos.x - s * sd * C.door, z = h.pos.z + c * sd * C.door;
        const dx = x - m.position.x, dz = z - m.position.z, d = Math.hypot(dx, dz); q.mark(m);
        if (d < 0.6) { q.lose(m); h.cargo++; this.stat.boarded++; continue; }
        const mv = Math.min(d, C.v * dt); m.position.x += dx / d * mv; m.position.z += dz / d * mv; m.position.y = groundH(m.position.x, m.position.z); m.a = approachAngle(m.a, Math.atan2(dz, dx), dt * 6); q.legs(m, dt);
      }
      if (!q.m.length) { L.phase = 'up'; this.drop = null; }
    }
  },
  /* open, level ground in the frame near the sensor's point (r: a share of the frame's half diagonal), nobody within `clear` m */
  pickLZ() {
    const C = PEACE_CFG.drop;
    for (let t = 0; t < C.tries; t++) {
      const a = pcRand(0, TAU), r = pcRand(...C.r) * VIEW.frameR, x = CAM_TGT.x + Math.cos(a) * r, z = CAM_TGT.z + Math.sin(a) * r;
      if (!VIEW.onScreen(_pq.set(x, groundH(x, z), z), -0.3) || fieldBlocked(x, z, C.lz) || (occAt(x, z) & OCC_ROAD)) continue;
      if (Math.abs(groundH(x + 6, z) - groundH(x - 6, z)) > 2 || Math.abs(groundH(x, z + 6) - groundH(x, z - 6)) > 2) continue;
      if (UNITS.some(u => u.alive && u.kind !== 'heli' && Math.hypot(u.pos.x - x, u.pos.z - z) < C.clear)) continue;
      return { x, z };
    }
    return null;
  },
  /* a dropped squad left on its own (its helicopter lost): taken away once out of sight */
  sweep() {
    for (const q of this.squads) if (q.orphan && q.m.length && q.m.every(s => !VIEW.near(s.position, 40))) for (const s of q.m.slice()) q.lose(s);
  },

  /* ---- IR strobes: night vision only (the frame's lamps and sprites are built once a frame: from frameFx) ---- */
  build() {
    const F = this.strobes, live = F.live; live.length = 0;
    const nv = SENSOR.mode === 'nv', k = smoothstep(0.35, 0.75, ENV.night); F.mesh.material.uniforms.uGain.value = nv ? 1 : 0;
    if (nv && k > 0.01) {
      const S = PEACE_CFG.strobe, put = (o, x, y, z) => {
        if (live.length >= F.n) return;
        if (o.irP == null) { const n = this.irN++; o.irP = lerp(S.period[0], S.period[1], (n * 0.618) % 1); o.irPh = (n * 0.382) % 1; }   // (a period and a phase of its own: no random draw)
        if (((T / o.irP + o.irPh) % 1) * o.irP > S.on) return;
        const it = F.items[live.length]; it.p.set(x, y, z); it.sc = S.size; it.rot = 0; it.a = k; it.col.setRGB(S.col[0] * S.k, S.col[1] * S.k, S.col[2] * S.k); live.push(it);
      };
      for (const s of INF.list) if (s.side === 'ally' && s.visible && VIEW.near(s.position, 5)) put(s, s.position.x, s.position.y + 1.85, s.position.z);
      for (const u of UNITS) if (u.side === 'ally' && u.alive && u.kind !== 'inf' && u.kind !== 'heli' && VIEW.near(u.pos, 10)) put(u, u.pos.x, u.pos.y + (u.spec.trackH || 2) + 0.3, u.pos.z);
      this.stat.strobes = Math.max(this.stat.strobes, live.length);
    }
    F.flush(camera);
  }
};
