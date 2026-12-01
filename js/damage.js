'use strict';
/* ===== Damage before destruction: a vehicle or a helicopter hit but not knocked out shows it =====
   Two stages by the hit points left (`at`: the share of its spec's hp): 1 damaged, 2 badly damaged. A vehicle gets soot on its hull
   (`marks` a stage: dark blobs on its sides and deck, one InstancedMesh for all, warm in thermal), smoke from its engine deck (grey,
   then black and thick with flames: hot in thermal), drives slower (`slow`: the column waits for it), its turret turns slower
   (`turret`); at stage 2 an APC's infantry bails out and a tracked one may lose a track (`stuck` × its spec's `stuck`): it stands for
   good where it is, out of its column (BATTLE.immobile), and fights on. A helicopter trails smoke, then black smoke and flames.
   Decisions and looks draw on DMG_RNG: Math.random's sequence is not shifted by a hit. */
const DAMAGE = { at: [0.7, 0.4], slow: [0.85, 0.6], turret: [0.7, 0.35], stuck: 0.45, marks: [3, 4], max: 160, near: 180,
  smoke: [{ every: 0.4, s: [0.8, 3.5], life: [1.6, 2.6], a: 0.3, col: 0x77756f, up: [1.2, 2] }, { every: 0.17, s: [1.4, 6], life: [2.2, 3.4], a: 0.5, col: 0x1a1816, up: [2, 3.4] }],
  fire: { every: 0.16, s: [0.7, 1.6], life: 0.35 } };
/* soot: a soft, ragged dark blotch (value noise over a radial fall-off, per mark its own seed), blended over the hull; warm in thermal */
const SOOT_VS = `attribute float aSeed; varying vec2 vUv; varying float vSeed;
  #include <fog_pars_vertex>
  void main() { vUv = uv; vSeed = aSeed; vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
  }`;
const SOOT_FS = `uniform float uThermal; uniform float uHeat; uniform float uLit; varying vec2 vUv; varying float vSeed;
  #include <fog_pars_fragment>
  float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
  void main() {
    vec2 p = vUv - 0.5; float r = length(p) * 2.0, o = vSeed;
    float n = vn(p * 5.0 + o) * 0.55 + vn(p * 11.0 - o) * 0.3 + vn(p * 23.0 + o * 1.7) * 0.15;
    float a = smoothstep(1.0, 0.35, r + (n - 0.5) * 0.9) * (0.75 + 0.35 * n);
    if (a < 0.01) discard;
    gl_FragColor = vec4(uThermal > 0.5 ? vec3(uHeat) : vec3(0.018, 0.015, 0.012) * (0.6 + 0.8 * n) * uLit, min(1.0, a * 0.95));
    #include <fog_fragment>
  }`;
const DMG_RNG = mulberry32(0xda3a9e), dmRand = (a, b) => a + (b - a) * DMG_RNG();
const _dinv = new THREE.Matrix4(), _dray = new THREE.Raycaster(), _dhits = [], _dn = new V3(), _dz = new V3(0, 0, 1), _dq2 = new THREE.Quaternion();
const _dq = new V3(), _dv = new V3(), _dm = new THREE.Matrix4(), _dp = new V3(), _dr = new THREE.Quaternion(), _ds = new V3(), _de = new THREE.Euler();
const DAMAGED = {
  list: [], marks: [], mesh: null, stat: { hits: 0, st1: 0, st2: 0, stuck: 0, bailed: 0 },
  init() {
    const geo = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1, 1)); this.seed = new THREE.InstancedBufferAttribute(new Float32Array(DAMAGE.max), 1).setUsage(THREE.DynamicDrawUsage); geo.setAttribute('aSeed', this.seed);
    const uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog]); uniforms.uThermal = SU.uThermal; uniforms.uHeat = { value: 0.62 }; uniforms.uLit = SU.uLit;
    const mat = new THREE.ShaderMaterial({ uniforms, vertexShader: SOOT_VS, fragmentShader: SOOT_FS, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, fog: true });
    this.mesh = new THREE.InstancedMesh(geo, mat, DAMAGE.max); this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.renderOrder = 2;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(this.mesh);
  },
  /* u was hit and lives: its stage from the hit points it has left; a new stage's marks and effects */
  hit(u) {
    if (!u.alive || u.dead || !u.spec.hp) return; this.stat.hits++;
    const f = u.hp / u.spec.hp, st = f <= DAMAGE.at[1] ? 2 : f <= DAMAGE.at[0] ? 1 : 0, was = u.dmgSt || 0; if (st <= was) return;
    u.dmgSt = st; if (!was) { this.list.push(u); u.dmgPuff = 0; u.dmgFire = 0; }
    this.stat['st' + st]++;
    if (u instanceof Vehicle) {
      u.vmax = Math.min(u.vmax, u.spec.speed * DAMAGE.slow[st - 1]); u.turK = DAMAGE.turret[st - 1];
      for (let i = 0; i < DAMAGE.marks[st - 1] && this.marks.length < DAMAGE.max; i++) this.mark(u);
      if (st === 2) {
        if (u.troops && AUD.fighting) { this.stat.bailed++; BATTLE.bail(u); }   // (its infantry out before it burns: the knocked-out APC's bail-out)
        if (u.spec.stuck && DMG_RNG() < DAMAGE.stuck * u.spec.stuck && this.immobile(u)) this.stat.stuck++;
      }
    }
  },
  /* a soot mark on its hull, where a ray from outside meets it (a side or the deck; not the turret, which turns): a decal laid on that
     face in the model's frame */
  mark(u) {
    const o = u.obj, H = u.hull; o.updateMatrixWorld(true); _dinv.copy(o.matrixWorld).invert();
    for (let t = 0; t < 4; t++) {
      const top = DMG_RNG() < 0.65, x = H.c + dmRand(-0.8, 0.8) * H.l, c = Math.cos(u.yaw), sn = Math.sin(u.yaw), P = u.pos;
      if (top) { const z = dmRand(-0.7, 0.7) * H.w; _dray.ray.origin.set(P.x + c * x - sn * z, P.y + 8, P.z + sn * x + c * z); _dray.ray.direction.set(0, -1, 0); }
      else { const sd = DMG_RNG() < 0.5 ? -1 : 1, y = u.spec.ah * dmRand(0.25, 0.6), d = H.w + 3; _dray.ray.origin.set(P.x + c * x - sn * sd * d, P.y + y, P.z + sn * x + c * sd * d); _dray.ray.direction.set(sn * sd, 0, -c * sd); }
      _dray.far = 12; _dhits.length = 0; _dray.intersectObject(o, true, _dhits);
      const h = _dhits.find(q => q.face && !this.onTurret(q.object, o)); if (!h) continue;
      _dp.copy(h.point).applyMatrix4(_dinv); _dn.copy(h.face.normal).transformDirection(h.object.matrixWorld).transformDirection(_dinv).normalize();
      _dr.setFromUnitVectors(_dz, _dn); _dr.multiply(_dq2.setFromAxisAngle(_dz, dmRand(0, TAU)));
      const s = dmRand(1.2, 2.3) / ARMOR_SCALE; _ds.set(s * dmRand(1, 1.5), s, 1);
      this.marks.push({ u, m: new THREE.Matrix4().compose(_dp, _dr, _ds), seed: DMG_RNG() * 100 }); return;
    }
  },
  onTurret(m, root) { for (let p = m; p && p !== root; p = p.parent) if (p.name === 'turret' || p.name === 'mg') return true; return false; },
  /* a lost track: it stands for good where it is, out of its column (a column of its own that holds: the rest drive round it as
     round one standing) and fights on; false: not one of the fight's columns (an outpost's patrol), it only drives slower */
  immobile(u) {
    const c = u.col, E = c && BATTLE.cols.find(e => e.col === c); if (!E) return false;
    u.stuck = true; u.vmax = 0;
    if (c.u.length > 1) { c.drop(u); const n = new Column([u]); n.path = c.path; BATTLE.cols.push({ col: n, hold: true, retreat: E.retreat, ally: E.ally }); }
    else E.hold = true;
    return true;
  },
  /* knocked out (the wreck is soot all over) or taken away: its marks and effects go */
  drop(u) {
    for (let i = this.marks.length - 1; i >= 0; i--) if (this.marks[i].u === u) this.marks.splice(i, 1);
    const i = this.list.indexOf(u); if (i >= 0) this.list.splice(i, 1);
  },
  update(dt) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const u = this.list[i]; if (!u.alive || u.dead) { this.drop(u); continue; }
      if (!VIEW.near(u.pos, DAMAGE.near)) continue;   // (out of sight: no smoke made)
      const S = DAMAGE.smoke[u.dmgSt - 1], air = u.kind === 'heli', c = Math.cos(u.yaw), sn = Math.sin(u.yaw);
      const E = u.obj.userData.engine;   // (where its model has its engine: mark() in js/armor-kit.js, js/helis.js)
      if (E) { u.obj.updateWorldMatrix(false, false); u.obj.localToWorld(_dq.set(E[0], E[1], E[2])); }
      else if (air) _dq.set(u.pos.x - c * 2, u.pos.y + 1, u.pos.z - sn * 2);   // (over its engines)
      else { const H = u.hull, b = H.c - H.l * 0.6; _dq.set(u.pos.x + c * b, u.pos.y + u.spec.ah * 0.9, u.pos.z + sn * b); }   // (the engine deck at its back)
      if ((u.dmgPuff -= dt) <= 0) {
        u.dmgPuff = S.every * dmRand(0.7, 1.3);
        FX.smoke.spawn(_dq, { s0: S.s[0], s1: S.s[1] * dmRand(0.8, 1.2), life: dmRand(...S.life), a0: S.a, color: S.col, v: _dv.set(WIND.x + dmRand(-0.4, 0.4), dmRand(...S.up), WIND.z + dmRand(-0.4, 0.4)), drag: 0.3 });
      }
      if (u.dmgSt === 2 && (u.dmgFire -= dt) <= 0) { const F = DAMAGE.fire; u.dmgFire = F.every * dmRand(0.6, 1.4); FX.fire.spawn(_dq, { s0: F.s[0], s1: F.s[1], life: F.life, a0: 0.7, v: _dv.set(dmRand(-0.5, 0.5), 2, dmRand(-0.5, 0.5)) }); }
    }
  },
  /* the marks onto their vehicles, once a frame */
  flush() {
    const M = this.mesh, L = this.marks; let n = 0;
    for (const k of L) { const o = k.u.obj; if (!o.visible || !o.parent) continue; o.updateMatrix(); this.seed.array[n] = k.seed; M.setMatrixAt(n++, _dm.multiplyMatrices(o.matrix, k.m)); }
    M.count = n; if (n) { M.instanceMatrix.needsUpdate = true; this.seed.needsUpdate = true; }
  },
  clear() { for (const u of this.list) u.dmgSt = 0; this.list.length = this.marks.length = 0; }
};
