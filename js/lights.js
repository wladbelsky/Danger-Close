'use strict';
/* ===== Lights at night =====
   Headlights on the vehicles of both sides, navigation lights on every helicopter in the air (red on the left, green on the
   right, a white strobe on the tail), searchlights sweeping the ground round the enemy's base and the allies' outposts, lamps in
   both, street lamps along the paved roads.
   The lamps themselves are additive sprites (one pool refilled every frame). Their LIGHT is a map: every cone and pool of light is
   drawn from above into one texture round the point the sensor looks at (LAMP_HALF m each way), and every lit material adds
   albedo × that map at its place in the world (sensorHook, js/sensor.js). So the ground, the vehicle ahead, the trees and the
   walls are all lit, for one small pass and one texture read: no real lights, nothing recompiles.
   What stands in the way casts a shadow: the heights of the whole map's fixed things (the ground, buildings, walls, trees) are baked
   once from above into LAMPS.hmap, and the light pass walks from each texel to its lamp over them (14 reads): a wall or a house
   stops a beam, a roof above the lamp stays dark, a forest is lit along its edge. Vehicles are not in it (a headlight is cut at
   the vehicle ahead instead), nor is the enemy's base.
   Cold on the thermal sensor: it sees heat, not light. The lit windows are in js/structures.js (WIN_MAT / WIN_DARK).   */
const HELI_NAV = { w: [0, 1.6, 2.6], t: [-7.5, 2.6] };   // a helicopter's navigation lights if its model has none (userData.nav, js/helis.js)
const LAMP_HALF = 256, LAMP_N = 1024, HMAP_N = 2048;                                                      // the map: metres each way, texels
const LC_LASER = [1, 0.1, 0.05], LC_HEAD = [1, 0.9, 0.7], LC_STREET = [1, 0.7, 0.36], LC_SEARCH = [0.88, 0.94, 1], LC_YARD = [1, 0.86, 0.62];   // a lamp and its light: one colour
const BEAM_VS = `attribute vec4 iA; attribute vec4 iB; attribute vec4 iC; attribute vec4 iD; uniform vec3 uLampRect; varying vec2 vUv; varying vec4 vCol; varying vec2 vP; varying vec2 vW; varying vec3 vL;
  void main() {
    vUv = position.xy; vCol = iC; vP = iB.zw; vL = iD.xyz;
    vec2 dir = iA.zw, side = vec2(-dir.y, dir.x);
    float cone = step(iB.z, 0.5), along = position.x - 0.5 * (1.0 - cone), wide = mix(1.0, 0.35 + 0.65 * position.x, cone);   // (a cone starts at the lamp, narrow; a pool lies round its centre)
    vec2 xz = iA.xy + dir * along * iB.x + side * position.y * iB.y * wide;
    vW = xz;
    gl_Position = vec4((xz - uLampRect.xy) * uLampRect.z * 2.0, 0.0, 1.0);
  }`;
const BEAM_FS = `uniform sampler2D uHMap; uniform float uHK; varying vec2 vUv; varying vec4 vCol; varying vec2 vP; varying vec2 vW; varying vec3 vL;
  float H(vec2 p) { return texture2D(uHMap, vec2(p.x * uHK + 0.5, 0.5 - p.y * uHK)).r; }
  void main() {
    float f;
    if (vP.x < 0.5) { float across = 1.0 - smoothstep(0.0, 1.0, abs(vUv.y) * 2.0); f = across * across * smoothstep(0.0, 0.1, vUv.x) * pow(1.0 - vUv.x, 1.5) * (1.0 - smoothstep(vP.y - 0.08, vP.y, vUv.x)); }   // (soft edges, fading with the distance, cut at what stands in the way)
    else if (vP.x < 1.5) { float d = length(vec2(vUv.x - 0.5, vUv.y)) * 2.0; f = pow(max(0.0, 1.0 - d), 2.0); }
    else { float d = length(vec2(vUv.x - 0.5, vUv.y)) * 2.0, r = d * vP.y, hh = max(vL.z - H(vW), 1.0), q = hh * hh / (hh * hh + r * r); f = q * sqrt(q) * (1.0 - smoothstep(0.7, 1.0, d)); }   // (a flare high up: the light on flat ground below it, falling off as cos / distance², vP.y its reach in metres)
    if (f < 0.002) discard;
    float h0 = H(vW), y0 = h0 + 0.4, occ = smoothstep(4.0, 12.0, h0 - vL.z);   // (what is far above the lamp is not lit by it)
    for (int i = 1; i <= 14; i++) { float u = float(i) / 16.0, t = vP.x > 1.5 ? u * u : u; occ = max(occ, smoothstep(0.3, 1.6, H(mix(vW, vL.xy, t)) - mix(y0, vL.z, t))); }   // the way to the lamp over the heights (to a flare: closer together near the ground, where the shadows are cast)
    gl_FragColor = vec4(vCol.rgb * vCol.a * f * (1.0 - occ), 1.0);
  }`;
const LAMPS = {
  dt: 0, _v: [],
  fx: null, beams: null, rt: null, hmap: null, k: 0, n: 0, nb: 0, NB: 512, clean: false,
  init() {
    this.fx = new SpriteFX(scene, TEX.flash, THREE.AdditiveBlending, 500, false, 0); this.fx.mesh.renderOrder = 6;
    const geo = new THREE.InstancedBufferGeometry(), n = this.NB;
    geo.setAttribute('position', new THREE.Float32BufferAttribute([0, -0.5, 0, 1, -0.5, 0, 0, 0.5, 0, 1, 0.5, 0], 3)); geo.setIndex([0, 1, 2, 2, 1, 3]);
    const attr = k => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage); geo.setAttribute(k, a); return a; };
    this.aA = attr('iA'); this.aB = attr('iB'); this.aC = attr('iC'); this.aD = attr('iD'); geo.instanceCount = 0;
    const mat = new THREE.ShaderMaterial({ uniforms: { uLampRect: SU.uLampRect, uHMap: { value: null }, uHK: { value: 1 / (MAP_HALF * 2) } }, vertexShader: BEAM_VS, fragmentShader: BEAM_FS, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide });
    this.beams = new THREE.Mesh(geo, mat); this.beams.frustumCulled = false;
    this.mapScene = new THREE.Scene(); this.mapScene.add(this.beams); this.mapCam = new THREE.Camera();
    this.rt = new THREE.WebGLRenderTarget(LAMP_N, LAMP_N, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    this.hmap = new THREE.WebGLRenderTarget(HMAP_N, HMAP_N, { type: THREE.HalfFloatType, format: THREE.RedFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    mat.uniforms.uHMap.value = this.hmap.texture;
    this.hCam = new THREE.OrthographicCamera(-MAP_HALF, MAP_HALF, MAP_HALF, -MAP_HALF, 1, 1200); this.hCam.position.set(0, 600, 0); this.hCam.rotation.x = -Math.PI / 2; this.hCam.updateMatrixWorld();
    this.hMat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexShader: `varying float vY;
      void main() {
        vec4 p = vec4(position, 1.0);
        #ifdef USE_INSTANCING
          p = instanceMatrix * p;
        #endif
        vec4 mv = modelViewMatrix * p; vY = 600.0 + mv.z; gl_Position = projectionMatrix * mv;
      }`, fragmentShader: 'varying float vY; void main() { gl_FragColor = vec4(vY, 0.0, 0.0, 1.0); }' });
    SU.uLampMap.value = this.rt.texture; SU.uCamW.value = camera.matrixWorld; SU.uLampRect.value.set(0, 0, 1 / (LAMP_HALF * 2));
  },
  /* the heights of everything that stands still, seen from above (once the world is built, and again when a season reshapes the trees) */
  bake() {
    const keep = new Set([].concat(TERRAIN.chunks, TERRAIN.veg, STRUCT.meshes, STRUCT.towns)), vis = scene.children.map(o => o.visible), bg = scene.background, au = renderer.shadowMap.autoUpdate;
    scene.children.forEach(o => { o.visible = keep.has(o); }); scene.overrideMaterial = this.hMat; scene.background = null; renderer.shadowMap.autoUpdate = false;
    const col = renderer.getClearColor(new THREE.Color()), al = renderer.getClearAlpha();
    renderer.setRenderTarget(this.hmap); renderer.setClearColor(0x000000, 1); renderer.clear(); renderer.render(scene, this.hCam); renderer.setRenderTarget(null); renderer.setClearColor(col, al);
    scene.children.forEach((o, i) => { o.visible = vis[i]; }); scene.overrideMaterial = null; scene.background = bg; renderer.shadowMap.autoUpdate = au;
  },
  put(x, y, z, s, c, m, a) {
    const live = this.fx.live; if (live.length >= this.fx.n) return;
    const it = this.fx.items[live.length]; it.p.set(x, y, z); it.sc = s; it.rot = 0; it.a = a; it.col.setRGB(c[0] * m, c[1] * m, c[2] * m); live.push(it);
  },
  /* light on the map: kind 0 a cone from (x, z) along the angle a, len long and w wide at its far end, cut at the share `cut` of its
     length; kind 1 a pool len × w round (x, z); kind 2 a flare's: len × w round (x, z) under a lamp high up, `cut` its reach (len / 2) */
  light(kind, x, z, a, len, w, c, k, cut, lx, lz, ly) {
    const i = this.nb; if (i >= this.NB) return; this.nb++;
    const A = this.aA.array, B = this.aB.array, C = this.aC.array, D = this.aD.array, o = i * 4;
    A[o] = x; A[o + 1] = z; A[o + 2] = Math.cos(a); A[o + 3] = Math.sin(a);
    B[o] = len; B[o + 1] = w; B[o + 2] = kind; B[o + 3] = cut == null ? 1 : cut;
    D[o] = lx; D[o + 1] = lz; D[o + 2] = ly;   // where the lamp is (for the shadows)
    C[o] = c[0]; C[o + 1] = c[1]; C[o + 2] = c[2]; C[o + 3] = k;
  },
  near(x, z, m) { return Math.abs(x - CAM_TGT.x) < LAMP_HALF - m && Math.abs(z - CAM_TGT.z) < LAMP_HALF - m; },   // (on the map with its whole pool of light)
  /* a lamp on a pole: the lamp and the pool of light under it */
  pole(x, y, z, c, r, k) { if (!this.near(x, z, r)) return; this.put(x, y, z, 1.3, c, 2.4, k); this.light(1, x, z, 0, r * 2, r * 2, c, k, 1, x, z, y); },
  /* a searchlight on a tower at (x, z): the lamp and its spot on the ground, sweeping about the angle a */
  search(x, z, a, ph, k, h) {
    if (!this.near(x, z, -64)) return;   // (its spot reaches 47 m out: one further off lights nothing on the map, and its lamp is far out of the frame)
    const d = a + Math.sin(T * 0.22 + ph) * 0.85;
    const y = groundH(x, z) + h; this.put(x, y, z, 1.6, LC_SEARCH, 2.8, k);
    this.light(0, x + Math.cos(d) * 4, z + Math.sin(d) * 4, d, 20, 9, LC_SEARCH, k * 1.2, 1, x, z, y);            // the beam grazing the ground on its way
    this.light(1, x + Math.cos(d) * 30, z + Math.sin(d) * 30, d, 34, 20, LC_SEARCH, k * 3.2, 1, x, z, y);         // the spot
  },
  /* a step: only the time is gathered (build() makes the frame's lamps once, however many steps the frame took) */
  update(dt) { this.dt += dt; },
  build() {
    const dt = this.dt; this.dt = 0;
    const live = this.fx.live; live.length = 0; this.nb = 0;
    const k = this.k = smoothstep(0.35, 0.75, ENV.night);   // (they come on at dusk)
    if (k > 0.01) {
      const V = this._v; V.length = 0; for (const o of UNITS) if (o.alive && o.spec.lamp) V.push(o);   // (the vehicles with lamps: what a headlight may be cut at)
      for (const u of UNITS) {
        if (!u.alive) continue;
        const L = u.spec.lamp;   // (the lamps: ahead of the centre, to each side, up; js/variants.js)
        if (L) {
          if (u.stopT == null) u.stopT = u.v > 0.3 ? 0 : 99;
          u.stopT = u.v > 0.3 ? 0 : u.stopT + dt;                                   // (lights out a minute after it stops: a parked column is dark, one halted in a fight is not)
          u.lampK = clamp((u.lampK || 0) + (u.stopT < 60 ? dt / 1.5 : -dt / 3), 0, 1);
          const a = k * u.lampK; if (a < 0.02 || !this.near(u.pos.x, u.pos.z, -30)) continue;   // (off the map of light (its 22 m beam reaching in at most): its lamps are far out of the frame too)
          const c = Math.cos(u.yaw), s = Math.sin(u.yaw), y = u.pos.y, fx = u.pos.x + c * L[0], fz = u.pos.z + s * L[0];
          this.put(fx - s * L[1], y + L[2], fz + c * L[1], 1.1, LC_HEAD, 2.6, a); this.put(fx + s * L[1], y + L[2], fz - c * L[1], 1.1, LC_HEAD, 2.6, a);
          let len = 22, cut = 1;   // the light stops at whatever stands in front of it (it lights the back of the next vehicle of the column, not the road beyond)
          for (const o of V) { if (o === u) continue; const dx = o.pos.x - fx, dz = o.pos.z - fz, al = dx * c + dz * s; if (al > 0 && al < len && Math.abs(dz * c - dx * s) < 3) cut = Math.min(cut, (al + 0.5) / len); }
          this.light(0, fx, fz, u.yaw, len, 15, LC_HEAD, a * 3.2, cut, fx, fz, y + L[2]);
        } else if (u.kind === 'heli') {
          if (u.state === 'pad' || u.state === 'crash') continue;
          const c = Math.cos(u.yaw), s = Math.sin(u.yaw), N = u.obj.userData.nav || HELI_NAV, [wx, wy, wz] = N.w;   // (where the model has them: its wingtips and tail)
          this.put(u.pos.x + c * wx + s * wz, u.pos.y + wy, u.pos.z + s * wx - c * wz, 1.4, [1, 0.05, 0.03], 3, k);     // port: red
          this.put(u.pos.x + c * wx - s * wz, u.pos.y + wy, u.pos.z + s * wx + c * wz, 1.4, [0.03, 1, 0.12], 3, k);     // starboard: green
          u.strobe = u.strobe == null ? Math.random() * 1.1 : (u.strobe + dt) % 1.1;
          if (u.strobe < 0.09) this.put(u.pos.x + c * N.t[0], u.pos.y + N.t[1], u.pos.z + s * N.t[0], 2.2, [1, 1, 1], 2.5, k);   // the tail strobe
        } else if (u.kind === 'struct' && BATTLE.base) {                             // the enemy's base
          if (u.type === 'bunker' || u.type === 'mast') this.search(u.pos.x, u.pos.z, Math.atan2(u.pos.z - BATTLE.base.z, u.pos.x - BATTLE.base.x), u.pos.x * 0.37, k, u.type === 'mast' ? 14 : 3.2);   // (outwards from its bunkers and its mast)
          else if (u.type === 'hq' || u.type === 'tent' || u.type === 'fuel' || u.type === 'ammo') { const q = BASE_LAMP[u.type], ry = u.obj.rotation.y + (u.obj.parent ? u.obj.parent.rotation.y : 0), cy = Math.cos(ry), sy = Math.sin(ry); this.pole(u.pos.x + q[0] * cy + q[1] * sy, u.pos.y + 4.85, u.pos.z - q[0] * sy + q[1] * cy, LC_YARD, 13, k * 2.2); }     // (a lamp over each tent and dump: out when it is destroyed; turned as the structure is in the world, the base's own turn included)
        }
      }
      for (const o of LAYOUT.outposts) {   // the allies' outposts: a searchlight on every watchtower, looking outwards over the wall; lamps in the yard
        if (!o.lamps) {
          const c = Math.cos(o.a), sn = Math.sin(o.a), W = (u, v) => { const vz = v * o.side; return [o.x + u * c - vz * sn, o.z + u * sn + vz * c]; };
          o.lamps = o.parts.filter(p => p.type === 'tower').map(p => { const [x, z] = W(p.u, p.v); return { x, z, a: Math.atan2(z - o.z, x - o.x) }; });
          o.yard = OP_LAMPS.map(([u, v]) => { const [x, z] = W(u, v); return { x, z }; });
        }
        for (const l of o.lamps) this.search(l.x, l.z, l.a, l.x * 0.11, k, 9);
        for (const l of o.yard) this.pole(l.x, o.y + 5.85, l.z, LC_YARD, 15, k * 2.4);
      }
      for (const l of LAYOUT.lamps || []) this.pole(l.x, l.y, l.z, LC_STREET, 17, k * 2.6);   // the street lamps
    }
    for (const f of ILLUM.list) if (f.b > 0.01) {   // the illumination flares (ILLUM): day or night, their light on the map, their glare
      const R = ILLUM_FX.reach, up = Math.max(20, f.p.y - groundH(f.p.x, f.p.z)), b = f.b * Math.min(ILLUM_FX.close, (ILLUM_FX.ref / up) ** 2);
      this.put(f.p.x, f.p.y, f.p.z, ILLUM_FX.glare, ILLUM_FX.col, 7 * f.b, 1);
      if (this.near(f.p.x, f.p.z, -R)) this.light(2, f.p.x, f.p.z, 0, R * 2, R * 2, ILLUM_FX.col, ILLUM_FX.k * b, R, f.p.x, f.p.z, f.p.y);
    }
    if (BATTLE.beam && BATTLE.beam.visible) {   // the laser's hit, day or night: a red glow on the ground and on what stands round it, flickering
      const h = BATTLE.lasHit, f = 0.8 + 0.2 * Math.sin(T * 47) * Math.sin(T * 13);
      this.put(h.x, h.y + 0.4, h.z, 2.4, LC_LASER, 3.6 * f, 1);
      this.light(1, h.x, h.z, 0, 26, 26, LC_LASER, (2.4 + 2.6 * this.k) * f, 1, h.x, h.z, h.y + 2);
    }
    GLOW.build(this);   // the shots' light: muzzle flashes, tracers, blasts (dusk to dawn)
    this.n = live.length; this.fx.flush(camera);
    if (this.nb) for (const a of [this.aA, this.aB, this.aC, this.aD]) { a.needsUpdate = true; a.clearUpdateRanges(); a.addUpdateRange(0, this.nb * 4); }
    this.beams.geometry.instanceCount = this.nb;
  },
  /* the map of light for this frame (before the scene is drawn): centred on the sensor's point, snapped to its texels */
  draw() {
    if (!this.rt || (!this.nb && this.clean)) return;
    const t = LAMP_HALF * 2 / LAMP_N; SU.uLampRect.value.set(Math.round(CAM_TGT.x / t) * t, Math.round(CAM_TGT.z / t) * t, 1 / (LAMP_HALF * 2));
    const col = renderer.getClearColor(new THREE.Color()), al = renderer.getClearAlpha();
    renderer.setRenderTarget(this.rt); renderer.setClearColor(0x000000, 1); renderer.clear(); if (this.nb) renderer.render(this.mapScene, this.mapCam);
    renderer.setRenderTarget(null); renderer.setClearColor(col, al); this.clean = !this.nb;
  }
};

/* ===== The shots' light =====
   A shot lights what is round it, from dusk to dawn: a muzzle flash (a unit's, by its spec's `fire.flash`: a tank's gun the most) a
   pool of light for a blink, a cannon's tracer (`fire.w` from SHOT_LIGHT.minW: tanks, APCs' cannons; the gunship's guns) a small
   pool that flies with it, fading as it climbs off the ground; a hit and a blast (hitFx, blast()) a flash round them. Light on the
   lamps' map (LAMPS.light, kind 1, shadowed by the walls and the trees as any lamp), nothing new to draw; the muzzle and the
   tracer themselves are already sprites and bloom. Nothing in daylight (no cost: the map pass is skipped), nothing on the thermal
   sensor. No random numbers (the tests' scenarios hang on their draws). */
const SHOT_LIGHT = {
  night: [0.2, 0.6],                        // ENV.night: from no light to full
  nv: 0.35,                                 // in night vision (the tube amplifies it: the full flash would blind it)
  max: 200,                                 // lights alive at most (the rest wait for room: a burst of the 25 mm fills it)
  col: [1, 0.66, 0.32], trace: [1, 0.76, 0.46], hot: [1, 0.58, 0.26],   // a muzzle's flash, a tracer's, a blast's
  muzzle: { r: [8, 9], k: [2.5, 4], life: [0.08, 0.06] },    // a muzzle: radius m, strength, life s = a + b × fire.flash (a tank's 2.2: 28 m, 11.3, 0.21 s)
  tracer: { r: [3, 12], k: [2, 8], up: 7, minW: 0.25 },       // a tracer: radius, strength = a + b × its width (a tank's 0.4: 7.8 m, 5.2), halved every `up` m it climbs
  hit: { r: [5, 10], k: [3, 4], life: [0.1, 0.08] },         // a hit (hitFx under 1): a + b × its size
  blast: { r: [8, 8], k: [2.5, 1.5], life: [0.2, 0.07] }     // a blast (blast(), a 105 mm's 3: 32 m, 7, 0.41 s)
};
const GLOW = {
  list: [],
  /* a flash at p: radius r, strength k, gone in `life` s (fading as the square of the time left) */
  flash(p, r, k, life, col) { if (this.list.length < SHOT_LIGHT.max && ENV.night > SHOT_LIGHT.night[0]) this.list.push({ x: p.x, y: p.y, z: p.z, r, k, t0: T, life, it: null, end: 0, col: col || SHOT_LIGHT.col }); },
  /* a light flying with a tracer (an item of FX.tracers) to its end */
  trace(it, w) { if (!it || w < SHOT_LIGHT.tracer.minW || this.list.length >= SHOT_LIGHT.max || ENV.night <= SHOT_LIGHT.night[0]) return; const R = SHOT_LIGHT.tracer; this.list.push({ x: 0, y: 0, z: 0, r: R.r[0] + R.r[1] * w, k: R.k[0] + R.k[1] * w, t0: T, life: it.max, it, end: T + it.life, col: SHOT_LIGHT.trace }); },
  muzzle(p, f) { const M = SHOT_LIGHT.muzzle; this.flash(p, M.r[0] + M.r[1] * f, M.k[0] + M.k[1] * f, M.life[0] + M.life[1] * f); },
  hit(p, s) { const H = SHOT_LIGHT.hit; this.flash(p, H.r[0] + H.r[1] * s, H.k[0] + H.k[1] * s, H.life[0] + H.life[1] * s, SHOT_LIGHT.hot); },
  blast(p, s) { const B = SHOT_LIGHT.blast; this.flash(p, B.r[0] + B.r[1] * s, B.k[0] + B.k[1] * s, B.life[0] + B.life[1] * s, SHOT_LIGHT.hot); },
  /* the frame's lights onto the lamps' map */
  build(L) {
    const g = smoothstep(SHOT_LIGHT.night[0], SHOT_LIGHT.night[1], ENV.night) * (SENSOR.mode === 'nv' ? SHOT_LIGHT.nv : 1), up = SHOT_LIGHT.tracer.up;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const o = this.list[i], it = o.it;
      if (it ? (!it.on || T >= o.end) : T - o.t0 >= o.life) { this.list[i] = this.list[this.list.length - 1]; this.list.pop(); continue; }
      if (g < 0.01) continue;
      let k = o.k * g;
      if (it) { o.x = it.p.x; o.y = it.p.y; o.z = it.p.z; const h = Math.max(0, o.y - groundH(o.x, o.z)); k *= Math.pow(0.5, h / up); }   // (one high up lights nothing below)
      else { const f = 1 - (T - o.t0) / o.life; k *= f * f; }
      if (k < 0.03 || !L.near(o.x, o.z, -o.r)) continue;
      L.light(1, o.x, o.z, 0, o.r * 2, o.r * 2, o.col, k, 1, o.x, o.z, o.y + 0.5);
    }
  }
};

/* ===== Illumination flares =====
   At night in a fight, now one side, now the other, hangs a flare on a parachute over the fight (fired from a mortar out of sight: a
   pop and a puff of smoke high up, on a strong beat). It drifts down with the wind for some 40 s, swinging under its chute, burning
   white with a flicker, and lights the ground round the sensor's point through the lamps' map (kind 2 in LAMPS.light): as it comes
   down and drifts the light swings and the shadows of the houses, walls and trees stretch and turn. White-hot on the thermal sensor
   (it sees no light: only the flare itself); night vision is blinded by it (the tube's own brightness control, SENSOR_FX, turns the
   frame down). Its own random numbers, its sprites turned without Math.random (the tests' scenarios hang on its draws). The property "Illumination flares at night". */
const ILLUM_FX = {
  every: [10, 24], wait: 2.5, max: 2, ahead: 9, far: 150,   // s between flares (from the last pop), the most a beat is waited for; at most 2 burning, the next one when the last has `ahead` s left or is `far` m off the sensor's point
  off: [40, 130], pop: [100, 135], fall: 2,         // where it pops: metres from the sensor's point, metres up; how fast it comes down (m/s)
  life: [38, 50], fade: 4, swing: [0.6, 0.35],        // how long it burns, the last seconds dimming; the swing under the chute (m, Hz)
  reach: 220, k: 0.6, ref: 110, close: 2.5,           // its light: metres round, the strength at `ref` m up (stronger as it comes down, at most `close` x)
  col: [1, 0.95, 0.84], glare: 9                      // magnesium white; the glare's size (m)
};
const ILL_RNG = mulberry32(0x1f1a);
const ILLUM = {
  list: [], next: 0, due: 0, pops: 0,
  /* a step: the flares burn and fall; one is due when the last is burning out */
  update(dt) {
    const F = ILLUM_FX;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const f = this.list[i]; f.t += dt;
      if (f.t >= f.life) { this.list.splice(i, 1); continue; }
      f.c.x += WIND.x * dt; f.c.z += WIND.z * dt; f.c.y -= F.fall * dt;
      const sw = Math.sin(f.t * F.swing[1] * 6.283 + f.ph) * F.swing[0]; f.p.set(f.c.x + sw * f.sx, f.c.y - 0.6 * Math.abs(sw) * 0.2, f.c.z + sw * f.sz);
      if (f.p.y < groundH(f.p.x, f.p.z) + 2) { this.list.splice(i, 1); continue; }
      if (f.life - f.t > F.fade && !VIEW.near(f.p, F.reach)) f.life = f.t + F.fade;   // (left behind by the fight, its light off the frame: it burns out, unseen, and makes room for the next)
      const fl = 0.95 + 0.03 * Math.sin(T * 11 + f.ph) + 0.02 * Math.sin(T * 29 + f.ph * 3);   // (a magnesium flame flickers, a little: its light on the whole frame would pump the night vision's brightness)
      f.b = smoothstep(0, 0.8, f.t) * (1 - smoothstep(f.life - F.fade, f.life, f.t)) * fl;
      FX.fire.spawn(f.p, { s0: 2.6 * f.b, s1: 2.2 * f.b, life: 0.09, rot: f.t * 7 });                     // the flame itself: hot on the thermal sensor
      if ((f.puff -= dt) <= 0) { f.puff = 0.35; FX.smoke.spawn(f.p, { s0: 1.2, s1: 6, life: 5, a0: 0.16, rise: 0.6, color: 0xd8d8d8, rot: f.t * 3 }); }   // (a thin trail of smoke over it)
    }
    if (!CFG.illum || !AUD.fighting || ENV.night < 0.6 || GUNSHIP.state === 'transit') { this.due = 0; return; }
    const last = this.list[this.list.length - 1];
    const far = !last || Math.hypot(last.p.x - CAM_TGT.x, last.p.z - CAM_TGT.z) > F.far;   // (the fight has moved on from under it: the next one without waiting `every`)
    if (!this.due && (T > this.next || far) && this.list.length < F.max && (far || last.life - last.t < F.ahead)) this.due = T;
    if (this.due && T - this.due > F.wait) this.pop();
  },
  /* a strong beat: a due flare pops (BATTLE.onBeat) */
  onBeat(band, st) { if (this.due && st > 1.3) this.pop(); },
  pop() {
    const F = ILLUM_FX, r = () => ILL_RNG(), a = r() * 6.283, d = lerp(F.off[0], F.off[1], r());
    const x = clamp(CAM_TGT.x + Math.cos(a) * d, -MAP_HALF + 60, MAP_HALF - 60), z = clamp(CAM_TGT.z + Math.sin(a) * d, -MAP_HALF + 60, MAP_HALF - 60), y = groundH(x, z) + lerp(F.pop[0], F.pop[1], r()), sa = r() * 6.283;
    const f = { c: new V3(x, y, z), p: new V3(x, y, z), t: 0, life: lerp(F.life[0], F.life[1], r()), ph: r() * 6.283, sx: Math.cos(sa), sz: Math.sin(sa), b: 0, puff: 0, side: this.pops % 2 ? 'enemy' : 'ally' };
    this.list.push(f); this.pops++; this.due = 0; this.next = T + lerp(F.every[0], F.every[1], r());
    FX.flash.spawn(f.p, { s0: 6, s1: 10, life: 0.25, rot: 0 });                                              // the shell's burst
    for (let i = 0; i < 3; i++) FX.smoke.spawn(f.p, { s0: 4, s1: 14, life: 7, a0: 0.3, rise: 0.4, color: 0xcfcfcf, rot: i * 2.1 });
  },
  /* all gone at once (a new map, the tests) */
  clear() { this.list.length = 0; this.due = 0; }
};
