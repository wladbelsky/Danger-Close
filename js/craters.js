'use strict';
/* ===== Road craters: a big blast on a road leaves a hole in it, and the traffic drives round it =====
   A blast of CRATER.min and up (the 105 mm, the Hellfire, the GBU-39, a helicopter coming down, a dump cooking off; not the guns,
   the rockets or the skeets) that lands on a road's surface tears a hole in it that stays CRATER.life s. It is a decal draped on the
   road and its verges (a shader, no geometry of its own: a ragged dark bowl lit on the side away from the sun, slabs of broken
   asphalt tipped up round its lip on a paved road, cracks running out through the asphalt, thrown earth and soot fading into the
   ground; warm in thermal while fresh, CRATER.heat s), all of them in one mesh, a fixed pool of slots. A hit on a live one widens it
   (merge, up to rmax). It is an obstacle for every vehicle near the frame (Vehicle.blocker: like a wreck, at once): they drive round
   it, off the road if need be (CRATER.side m aside, where no building, water or forest is), or, with no way past, the column turns off
   another way (BATTLE.unjam). Never on a bridge, nor by the water. Its own random stream (CRT_RNG). */
const CRATER = { min: 2, n: 24, life: [240, 360], fade: 25, r: s => 0.42 * s + 0.6, rmax: 3.8, merge: 0.9, grow: 1.15, K: 2.7, side: 8, heat: 70, lift: 0.08, grid: 10 };
const CRT_RNG = mulberry32(0xc4a7e5), crRand = (a, b) => a + (b - a) * CRT_RNG();
const CRATER_VS = `attribute vec2 aP; attribute vec4 aS; varying vec2 vP; varying vec4 vS;
  #include <fog_pars_vertex>
  void main() { vP = aP; vS = aS; vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
  }`;
/* vP: metres from the centre over the bowl's radius (1 at the lip); vS: seed, k (1 → 0 as it fades), warmth (1 fresh → 0), paved */
const CRATER_FS = `uniform float uThermal; uniform float uLit; uniform float uAmb; uniform vec2 uSun; uniform vec3 uSoil; uniform vec3 uAsph; varying vec2 vP; varying vec4 vS;
  #include <fog_pars_fragment>
  float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
  float fbm(vec2 p) { return vn(p) * 0.55 + vn(p * 2.1 + 3.7) * 0.3 + vn(p * 4.3 - 1.3) * 0.15; }
  /* cells (the slabs, the crack network): x the distance to the nearest cell edge, y the cell's own number */
  vec2 cells(vec2 p) {
    vec2 i = floor(p), f = fract(p); float d1 = 9.0, d2 = 9.0, id = 0.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(float(x), float(y)), o = vec2(h2(i + g), h2(i + g + 17.3)) * 0.8 + 0.1, r = g + o - f; float d = dot(r, r);
      if (d < d1) { d2 = d1; d1 = d; id = h2(i + g + 41.0); } else if (d < d2) d2 = d; }
    return vec2(sqrt(d2) - sqrt(d1), id);
  }
  void main() {
    float sd = vS.x, k = vS.y, warm = vS.z, paved = vS.w;
    float cs = cos(sd), sn = sin(sd); vec2 p = mat2(cs, -sn, sn, cs) * vP;   // (its noise turned its own way; the sun's side stays the world's)
    float r = length(vP), a = atan(p.y, p.x), n = fbm(p * 1.6 + sd);
    float lip = 1.0 + (vn(vec2(a * 2.2 + sd, sd)) - 0.5) * 0.32 + (n - 0.5) * 0.22, q = r / lip;   // (a ragged lip)
    vec3 col = vec3(0.0); float al = 0.0;
    // thrown earth and soot round it, thinning out and broken up
    float ej = smoothstep(${CRATER.K.toFixed(2)}, 1.0, q + (fbm(p * 2.7 - sd) - 0.5) * 1.1);
    float streak = vn(vec2(a * 7.0 + sd * 3.0, r * 0.6)) * 0.6 + 0.4;
    al = ej * ej * streak * 0.85; col = mix(uSoil * 0.55, vec3(0.02, 0.018, 0.016), smoothstep(0.4, 0.8, n)) ;
    // clods: speckles of earth and asphalt, thinner further out
    vec2 cg = floor(p * 5.0); float ch = h2(cg + sd), cr = length(fract(p * 5.0) - 0.5 - (vec2(h2(cg + 7.1), h2(cg + 3.3)) - 0.5) * 0.5);
    float clod = step(cr, 0.12 + 0.18 * ch) * step(ch, 0.75 - 0.33 * q) * step(1.0, q);
    col = mix(col, ch < 0.4 && paved > 0.5 ? uAsph * (0.7 + 0.6 * ch) : uSoil * (0.6 + 0.5 * ch), clod); al = max(al, clod * 0.92);
    // cracks out through the asphalt (the cells' edges, sparse and fading out)
    vec2 ck = cells(p * 0.9 + sd); float crack = (1.0 - smoothstep(0.02, 0.07, ck.x)) * step(0.35, vn(p * 1.3 - sd)) * (1.0 - smoothstep(1.4, 2.4, q)) * step(1.0, q) * paved;
    col = mix(col, vec3(0.012), crack); al = max(al, crack * 0.85);
    // slabs of asphalt tipped up round the lip, each lit by how it leans towards the sun
    vec2 sl = cells(p * 2.0 + sd * 1.7); float ring = smoothstep(0.88, 0.98, q) * (1.0 - smoothstep(1.15, 1.45, q + (sl.y - 0.5) * 0.4));
    float slab = ring * step(0.06, sl.x) * step(sl.y, 0.85) * paved;
    vec2 tip = normalize(vP + 1e-4); float lean = 0.55 + 0.7 * max(0.0, dot(tip, uSun)) * (0.5 + sl.y) + 0.25 * (sl.y - 0.5);
    col = mix(col, uAsph * lean * 1.5, slab); al = max(al, slab * 0.97);
    // the bowl: dark earth, deeper in the middle; its far wall lit where it faces the sun, the near one in shade
    float bowl = 1.0 - smoothstep(0.9, 1.0, q);
    float wall = smoothstep(0.25, 0.95, q), face = -dot(normalize(vP + 1e-4), uSun);
    vec3 earth = uSoil * mix(0.16, 0.42, wall) * (1.0 + 0.9 * wall * face) * (0.75 + 0.5 * n);
    col = mix(col, earth, bowl); al = max(al, bowl * 0.96);
    // the rim of turned-up earth just outside the lip on an earth road (no slabs)
    float rim = smoothstep(0.92, 1.0, q) * (1.0 - smoothstep(1.0, 1.3, q)) * (1.0 - paved * 0.7);
    col = mix(col, uSoil * (0.7 + 0.5 * max(0.0, dot(normalize(vP + 1e-4), uSun))), rim); al = max(al, rim * 0.9);
    al *= k; if (al < 0.01) discard;
    // thermal: the fresh hole hot in its middle, cooling; the earth turned up a little warmer than the road for good
    float heat = uAmb * mix(1.0, 0.78, bowl) * (1.0 - 0.12 * clod) + warm * (0.6 * bowl * (1.0 - 0.5 * q) + 0.25 * (1.0 - bowl) * ej);   // (the turned-up earth cooler than the sun-warmed asphalt for good)
    gl_FragColor = vec4(uThermal > 0.5 ? vec3(heat) : col * uLit, min(1.0, al));
    #include <fog_fragment>
  }`;
const _crq = new V3(), CRATER_EARTH = new THREE.Color(0x5b4631);
const CRATERS = {
  list: [], slots: [], mesh: null, stat: { made: 0, merged: 0, off: 0, bridge: 0 },
  init() {
    const N = CRATER.n, G = CRATER.grid, V = (G + 1) * (G + 1), geo = new THREE.BufferGeometry(), idx = [];
    for (let c = 0; c < N; c++) for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) { const a = c * V + j * (G + 1) + i, b = a + 1, d = a + G + 1, e = d + 1; idx.push(a, d, b, b, d, e); }
    geo.setIndex(idx);
    this.pos = new THREE.BufferAttribute(new Float32Array(N * V * 3), 3).setUsage(THREE.DynamicDrawUsage); geo.setAttribute('position', this.pos);
    this.aP = new THREE.BufferAttribute(new Float32Array(N * V * 2), 2).setUsage(THREE.DynamicDrawUsage); geo.setAttribute('aP', this.aP);
    this.aS = new THREE.BufferAttribute(new Float32Array(N * V * 4), 4).setUsage(THREE.DynamicDrawUsage); geo.setAttribute('aS', this.aS);
    const uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog]);
    Object.assign(uniforms, { uThermal: SU.uThermal, uLit: SU.uLit, uAmb: SU.uAmbHeat, uSun: { value: new THREE.Vector2(0, 1) }, uSoil: { value: new THREE.Color(0x4a3d2c) }, uAsph: { value: new THREE.Color(0x343537) } });
    const mat = new THREE.ShaderMaterial({ uniforms, vertexShader: CRATER_VS, fragmentShader: CRATER_FS, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, fog: true });
    this.mesh = new THREE.Mesh(geo, mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 2.8; this.mesh.name = 'craters';   // (over the asphalt and its markings, under the smoke and dust)
    this.mesh.visible = false; scene.add(this.mesh); this.dirty = false;
    for (let c = 0; c < N; c++) this.slots.push({ on: false, c, pos: new V3(), obj: null, hull: { l: 1, w: 1, c: 0 }, yaw: 0, dead: true, hole: true, ph: 0, R: 1, t: 0, max: 1, born: 0, seed: 0, paved: 1, k: 0 });
    for (const h of this.slots) h.obj = { position: h.pos };   // (as a wreck's: the traffic reads o.obj.position)
  },
  /* a blast of size s at p: a crater if it landed on a road (none on a bridge or by the water); a hit on a live one widens it */
  spawn(p, s) {
    if (!this.mesh || s < CRATER.min) return null;
    const rd = LAYOUT.snapRoad(p.x, p.z, 12); if (!rd || Math.hypot(rd.x - p.x, rd.z - p.z) > rd.w / 2 + 0.6) { this.stat.off++; return null; }
    let br = false; ROADNET.near(p.x, p.z, 24, k => { if (ROADNET.BR[k]) br = true; });
    if (br || waterAt(p.x, p.z)) { this.stat.bridge++; return null; }
    const R0 = Math.min(CRATER.r(s), CRATER.rmax);
    let h = this.list.find(o => Math.hypot(o.pos.x - p.x, o.pos.z - p.z) < CRATER.merge * (o.R + R0));
    if (h) {   // (on a live one: it grows a little, its centre a little toward the hit, fresh again)
      const w = 0.3 * R0 / (h.R + R0); h.pos.x += (p.x - h.pos.x) * w; h.pos.z += (p.z - h.pos.z) * w; h.R = Math.min(Math.max(h.R, R0) * CRATER.grow, CRATER.rmax);
      h.t = h.max = Math.max(h.t, crRand(...CRATER.life)); h.born = T; this.stat.merged++;
    } else {
      h = this.slots.find(o => !o.on) || this.list.reduce((a, b) => (a.t < b.t ? a : b));   // (no free slot: the one nearest its end makes way)
      if (!h.on) this.list.push(h); else this.forget(h);   // (a live one moved: nobody goes on round it where it was)
      Object.assign(h, { on: true, R: R0, t: crRand(...CRATER.life), born: T, seed: crRand(0, 100), paved: ROAD_KINDS[rd.kind].dirt ? 0 : 1, ph: CRT_RNG() }); h.max = h.t; h.pos.set(p.x, 0, p.z);
      this.stat.made++;
    }
    h.pos.y = groundH(h.pos.x, h.pos.z); h.hull.l = h.hull.w = h.R + 0.3;   // (the bowl and its lip: what a wheel or a track can't take)
    this.lay(h); return h;
  },
  /* a slot taken over by a new crater elsewhere: out of the traffic's bypasses, its view of what is in its way, its given-up obstacles */
  forget(h) {
    for (const u of UNITS) {
      if (!(u instanceof Vehicle)) continue;
      if (u.byp && u.byp.o === h) u.byp = null;
      if (u.blk && u.blk.o === h) { u.blk = null; u.tk = 0; }
      if (u.ghosts) u.ghosts.delete(h);
    }
  },
  /* its patch of the mesh draped on the ground: on the road's surface just over the asphalt, off it just over the ground */
  lay(h) {
    const G = CRATER.grid, V = (G + 1) * (G + 1), K = CRATER.K, P = this.pos.array, A = this.aP.array, o = h.c * V;
    for (let j = 0; j <= G; j++) for (let i = 0; i <= G; i++) {
      const u = (i / G * 2 - 1) * K, v = (j / G * 2 - 1) * K, x = h.pos.x + u * h.R, z = h.pos.z + v * h.R, m = o + j * (G + 1) + i;
      const onRoad = occAt(x, z) & OCC_ROAD, rd = onRoad && LAYOUT.snapRoad(x, z, 8), y = Math.max(groundH(x, z) + CRATER.lift, rd && Math.hypot(rd.x - x, rd.z - z) < rd.w / 2 + 0.6 ? roadY(x, z) + 0.03 : -1e9);
      P[m * 3] = x; P[m * 3 + 1] = y; P[m * 3 + 2] = z; A[m * 2] = u; A[m * 2 + 1] = v;
    }
    this.pos.needsUpdate = true; this.aP.needsUpdate = true; this.dirty = true;
  },
  /* a slot off: its patch folded to a point (nothing drawn) */
  fold(h) {
    const G = CRATER.grid, V = (G + 1) * (G + 1), P = this.pos.array; for (let m = h.c * V; m < (h.c + 1) * V; m++) P[m * 3] = P[m * 3 + 1] = P[m * 3 + 2] = 0;
    this.pos.needsUpdate = true;
  },
  /* craters age; fading out at their end (k), cooling (warm) */
  update(dt) {
    if (!this.mesh) return;
    for (let i = this.list.length - 1; i >= 0; i--) { const h = this.list[i]; h.t -= dt; h.k = clamp(h.t / CRATER.fade, 0, 1); if (h.t <= 0) { h.on = false; this.list.splice(i, 1); this.fold(h); this.dirty = true; } }
    if (!this.list.length && !this.dirty) return;
    const G = CRATER.grid, V = (G + 1) * (G + 1), S = this.aS.array;
    for (const h of this.list) { const w = clamp(1 - (T - h.born) / CRATER.heat, 0, 1); for (let m = h.c * V; m < (h.c + 1) * V; m++) { S[m * 4] = h.seed; S[m * 4 + 1] = h.k; S[m * 4 + 2] = w * w; S[m * 4 + 3] = h.paved; } }
    this.aS.needsUpdate = true; this.dirty = false; this.mesh.visible = this.list.length > 0;
    const U = this.mesh.material.uniforms; _crq.copy(SUN_DIR); U.uSun.value.set(_crq.x, _crq.z); if (U.uSun.value.lengthSq() > 1e-6) U.uSun.value.normalize();
    U.uSoil.value.copy(ENV.dustTint).lerp(CRATER_EARTH, 0.55).multiplyScalar(0.7);   // (the season's dust, browner: earth turned up from under the road)
  },
  clear() { for (const h of this.list) { h.on = false; this.fold(h); } this.list.length = 0; this.dirty = true; }
};
