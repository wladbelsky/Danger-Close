'use strict';
/* ===== The fight (js/battle.js): the enemy's base — its yard, its structures, where it is built and taken away ===== */
/* the base's ground: a worn dirt yard laid on the levelled site (a decal, PAD.w × PAD.d m, its edge frayed into the grass), drawn
   once into a canvas: gravel, patches, the vehicles' ruts from the gate, footpaths, oil and puddles; and a heat map of its own for
   the thermal sensor (a vehicle's warm spot where it stood, the generator's exhaust, heat leaking round the tents, cold puddles).
   Its heat follows the ground's (TERRAIN.uHeat) so it is no darker than the grass round it. In winter (TERRAIN.uSnow) snow lies over
   it in the shader, the ground's own snow colour (TERRAIN.u.uA), patchy, but not in the ruts, on the footpaths, where the vehicles
   stand or in the puddles: a mask of its own (r bare ground), trodden in by how worn each track is (PAD.snow) */
const PAD = { w: 64, d: 54, core: [29, 24], fray: 3, px: 16, hpx: 4, heatK: 0.55, spx: 8, snow: { wet: 0.18 } };
let PAD_MAT = null;
function padMat() {
  if (PAD_MAT) return PAD_MAT;
  const rng = mulberry32(0xBA5E), W = PAD.w * PAD.px, H = PAD.d * PAD.px, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const hc = document.createElement('canvas'); hc.width = PAD.w * PAD.hpx; hc.height = PAD.d * PAD.hpx;
  const sc = document.createElement('canvas'); sc.width = PAD.w * PAD.spx; sc.height = PAD.d * PAD.spx;   // (the snow's mask)
  const g = cv.getContext('2d'), h = hc.getContext('2d'), sn = sc.getContext('2d'), r = (a, b) => a + (b - a) * rng();
  sn.fillStyle = '#000'; sn.fillRect(0, 0, sc.width, sc.height);
  for (const [c, k] of [[g, PAD.px], [h, PAD.hpx], [sn, PAD.spx]]) c.setTransform(k, 0, 0, k, PAD.w / 2 * k, PAD.d / 2 * k);   // (both in the model's metres: u across, v down)
  const blob = (c, x, z, rad, col, a) => { const gr = c.createRadialGradient(x, z, 0, x, z, rad); gr.addColorStop(0, `rgba(${col},${a})`); gr.addColorStop(1, `rgba(${col},0)`); c.fillStyle = gr; c.fillRect(x - rad, z - rad, rad * 2, rad * 2); };
  /* a pair of ruts (or a footpath: one line) along a smooth curve through pts */
  const curve = (pts, n) => { const out = []; for (let i = 0; i < pts.length - 1; i++) for (let k = 0; k < n; k++) { const t = k / n, p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)], t2 = t * t, t3 = t2 * t;
    out.push([0, 1].map(j => 0.5 * (2 * p1[j] + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t3))); } out.push(pts[pts.length - 1]); return out; };
  const line = (c, pl, off, w, style) => { c.beginPath(); pl.forEach((p, i) => { const q = pl[Math.min(i + 1, pl.length - 1)], o = pl[Math.max(i - 1, 0)], dx = q[0] - o[0], dz = q[1] - o[1], L = Math.hypot(dx, dz) || 1, x = p[0] - dz / L * off, z = p[1] + dx / L * off; i ? c.lineTo(x, z) : c.moveTo(x, z); }); c.lineWidth = w; c.strokeStyle = style; c.lineCap = 'round'; c.lineJoin = 'round'; c.stroke(); };
  const ruts = (pts, gauge, w, a, heat) => { const pl = curve(pts, 12); for (const s of [-1, 1]) { line(g, pl, s * gauge / 2, w * 1.6, `rgba(70,62,48,${a * 0.5})`); line(g, pl, s * gauge / 2, w, `rgba(52,46,36,${a})`); line(h, pl, s * gauge / 2, w * 1.4, `rgba(255,255,255,${heat})`);
    line(sn, pl, s * gauge / 2, w * 2.4, `rgba(255,255,255,${Math.min(1, a * 0.9)})`); line(sn, pl, s * gauge / 2, w * 1.3, `rgba(255,255,255,${Math.min(1, a * 1.8)})`); } };   // (snow: trodden wider than the dirt shows, bare in the middle)
  // the ground: dirt, patches of dust, darker earth, the last of the grass
  g.fillStyle = '#5b5444'; g.fillRect(-PAD.w / 2, -PAD.d / 2, PAD.w, PAD.d); h.fillStyle = 'rgb(128,128,128)'; h.fillRect(-PAD.w / 2, -PAD.d / 2, PAD.w, PAD.d);
  for (let i = 0; i < 420; i++) { const x = r(-32, 32), z = r(-27, 27), k = rng(); blob(g, x, z, r(0.8, 6), k < 0.4 ? '112,102,80' : k < 0.75 ? '70,64,50' : '78,82,52', r(0.12, 0.35)); }
  for (let i = 0; i < 140; i++) { const x = r(-32, 32), z = r(-27, 27), e = Math.max(Math.abs(x) / 29, Math.abs(z) / 24); if (e > 0.75) blob(g, x, z, r(0.6, 2.4), '74,84,48', r(0.3, 0.6)); }   // (grass creeping in from the edge)
  // the ruts: in at the gate (v = -27), round the drive where the garrison's tank and car stand, out to the trucks, a turning loop
  ruts([[0, -30], [0.4, -20], [0, -10], [0, 7]], 2.6, 0.55, 0.55, 0.05);
  ruts([[0, -30], [-0.5, -18], [-5, -6], [-9.5, 1], [-12, 7]], 1.9, 0.32, 0.45, 0.04);
  ruts([[0, -30], [1, -17], [6, -7], [9, -1], [11, 4]], 1.9, 0.32, 0.45, 0.04);
  ruts([[-2, -12], [-10, -9], [-15, -2], [-14, 6], [-6, 9], [4, 7], [12, 2], [14, -6], [8, -12], [1, -14]], 2.2, 0.3, 0.28, 0.03);
  ruts([[1, -16], [12, -12], [19, -8], [21, -3]], 1.9, 0.3, 0.3, 0.03);   // (to the fuel)
  // footpaths: the HQ, the tents, the dumps, the bunkers and the guns
  const paths = [[[-16, 9], [-8, 12], [2, 13.5], [12, 13.5], [22, 13.5]], [[-16, 9], [-18, 1], [-21, -3], [-21, -10]], [[-12, 8], [-9, -6], [-9, -16]], [[4, 12], [8, -6], [9, -16]], [[-10, 15], [-7, 20]], [[20, 13], [24, 10]], [[-20, 12], [-25, 17]]];
  for (const p of paths) { const pl = curve(p.map(([x, z]) => [x + r(-0.6, 0.6), z + r(-0.6, 0.6)]), 10); line(g, pl, 0, 1.4, 'rgba(118,108,86,0.35)'); line(g, pl, 0, 0.7, 'rgba(124,114,92,0.4)'); line(h, pl, 0, 1, 'rgba(255,255,255,0.03)'); line(sn, pl, 0, 1.1, 'rgba(255,255,255,0.5)'); }
  // oil under the trucks and the generator, a spill by the fuel, puddles in the ruts
  for (const [x, z, rad] of [[-9, 3, 1.6], [9, -1, 1.6], [-22, 13, 1.2], [0, 2, 2], [21, -3, 2.6]]) for (let i = 0; i < 4; i++) { blob(g, x + r(-1, 1), z + r(-1, 1), rad * r(0.5, 1.1), '30,28,24', 0.45); blob(sn, x + r(-1, 1), z + r(-1, 1), rad * r(0.9, 1.5), '255,255,255', 0.5); }
  for (const [x, z, rad] of [[1.3, -19, 1.4], [-1.2, -23, 1], [-6, -6, 1.2], [23, -1, 2.4]]) { blob(g, x, z, rad, '38,40,38', 0.85); blob(h, x, z, rad * 1.2, '0,0,0', 0.5); blob(sn, x, z, rad * 1.3, '255,255,255', 0.9); }
  // heat: where the vehicles stand (the engine's warmth in the ground), the generator's exhaust downwind, round the tents and the HQ
  for (const [x, z, rad, a] of [[0, 3, 4, 0.35], [0, -4, 3.5, 0.3], [-9, 3, 3, 0.35], [9, -1, 3, 0.35], [-22, 12, 2.5, 0.6], [-24, 10, 3.5, 0.3], [-16, 14, 8, 0.12]]) { blob(h, x, z, rad, '255,255,255', a); blob(sn, x, z, rad * 0.9, '255,255,255', Math.min(1, a * 1.6)); }   // (melted where it is warm)
  for (const x of [2, 12, 22]) { h.fillStyle = 'rgba(255,255,255,0.1)'; h.fillRect(x - 5, 15, 10, 6.5); }
  // gravel, and the frayed edge (alpha): the yard fades into the grass over PAD.fray m, the line broken by noise
  const im = g.getImageData(0, 0, W, H), d = im.data, s = 1 / PAD.px;
  for (let j = 0, k = 0; j < H; j++) for (let i = 0; i < W; i++, k += 4) {
    const x = (i + 0.5) * s - PAD.w / 2, z = (j + 0.5) * s - PAD.d / 2, n = (rng() - 0.5) * 22 + (vnoise(x * 1.7, z * 1.7, 3) - 0.5) * 18;
    d[k] += n; d[k + 1] += n * 0.95; d[k + 2] += n * 0.85;
    const out = Math.max(Math.abs(x) - PAD.core[0], Math.abs(z) - PAD.core[1]) + (vnoise(x * 0.35, z * 0.35, 9) - 0.5) * 4 + (vnoise(x * 1.3, z * 1.3, 4) - 0.5) * 1.6;
    d[k + 3] = 255 * (1 - smoothstep(-PAD.fray, 0.5, out));
  }
  g.putImageData(im, 0, 0);
  // the snow's mask: r bare ground (the tracks drawn above, broken by noise: drifts and thin spots), g the grain of the snow
  const sm = sn.getImageData(0, 0, sc.width, sc.height), q = sm.data, ss = 1 / PAD.spx;
  for (let j = 0, k = 0; j < sc.height; j++) for (let i = 0; i < sc.width; i++, k += 4) {
    const x = (i + 0.5) * ss - PAD.w / 2, z = (j + 0.5) * ss - PAD.d / 2;
    q[k] = clamp(q[k] + (vnoise(x * 0.45, z * 0.45, 21) - 0.5) * 150 + (vnoise(x * 2.2, z * 2.2, 22) - 0.5) * 60, 0, 255);
    q[k + 1] = clamp(128 + (vnoise(x * 0.9, z * 0.9, 23) - 0.5) * 140 + (rng() - 0.5) * 50, 0, 255); q[k + 3] = 255;
  }
  sn.putImageData(sm, 0, 0);
  const tex = srgbTex(new THREE.CanvasTexture(cv)); tex.anisotropy = 4; const htx = new THREE.CanvasTexture(hc), stx = new THREE.CanvasTexture(sc); stx.anisotropy = 4;
  const m = PAD_MAT = sensorMat(new THREE.MeshPhongMaterial({ map: tex, transparent: true, depthWrite: false, shininess: 0, specular: 0, polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: -6 }));
  m.userData.shared = true;
  m.userData.extend = sh => {
    const U = TERRAIN.u; Object.assign(sh.uniforms, { uMatHeat: TERRAIN.uHeat, tPadHeat: { value: htx }, tPadSnow: { value: stx }, uPadSnow: TERRAIN.uSnow, tMask: U.tMask, tDet: U.tDet, uA: U.uA, uB: U.uB, uFld: U.uFld, uFrs: U.uFrs });
    sh.vertexShader = 'varying vec2 vPadW;\n' + sh.vertexShader.replace('#include <begin_vertex>', 'vPadW = (modelMatrix * vec4(position, 1.0)).xz;\n#include <begin_vertex>');
    /* the snow: the ground's own colour at this place in the world, worked out as the ground's shader does (js/terrain.js, without
       the yard under the base), so the yard's edge does not show; in thermal it takes the ground's albedo weight too */
    sh.fragmentShader = 'uniform sampler2D tPadHeat, tPadSnow, tMask, tDet; uniform float uPadSnow; uniform vec3 uA, uB, uFld, uFrs; varying vec2 vPadW;\n' + sh.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
      float padCov = uPadSnow * (1.0 - smoothstep(0.3, 0.7, texture2D(tPadSnow, vMapUv).r));
      diffuseColor.rgb *= 1.0 - ${PAD.snow.wet.toFixed(2)} * uPadSnow * (1.0 - padCov);   // (wet, churned earth in the tracks)
      if (padCov > 0.0) {
        vec4 mk = texture2D(tMask, (vPadW + ${MAP_HALF.toFixed(1)}) / ${(MAP_N * MAP_CELL).toFixed(1)} * ${(MAP_N / MAP_V).toFixed(6)} + ${(0.5 / MAP_V).toFixed(6)});
        vec4 d0 = texture2D(tDet, vPadW / 41.0), d1 = texture2D(tDet, vPadW / 133.0), d2 = texture2D(tDet, vPadW / 23.0);
        vec3 sg = mix(uA, uB, smoothstep(0.34, 0.66, d1.g)); sg = mix(sg, uFld, mk.r * 0.75); sg = mix(sg, uFrs, mk.g);
        sg *= pow(0.74 + d0.r * 0.34 + d2.b * 0.18 + (d1.r - 0.5) * 0.14, 2.2);
        diffuseColor.rgb = mix(diffuseColor.rgb, sg, padCov);
      }`)
      .replace('(alb - 0.35) * uAlbK', '(alb - 0.35) * mix(uAlbK, 1.0, padCov)')
      .replace('uMatHeat + vHeat * uBaked', `uMatHeat + vHeat * uBaked + (texture2D(tPadHeat, vMapUv).r - 0.5) * ${PAD.heatK.toFixed(2)}`);
  };
  m.customProgramCacheKey = () => 'basepad';
  return m;
}

/* the ruts on to the road: from the yard's gate (where its own ruts leave it) across the strip to the nearest road and along it both
   ways (a vehicle turns left or right there): two ribbons draped on the ground, one mesh per site made at the start (BATTLE.init:
   hidden, so its program is compiled under the splash), shown while a base or its ruin stands there (site.laneN). The ruts are drawn
   in the shader from the ribbon's metres (aLn: across, along); in winter wider, the snow trodden round them (TERRAIN.uSnow) */
const LANE = { seg: 28, w: 5, bend: 7, turn: 18, into: 6, fadeIn: 5, fadeOut: 10 };
let LANE_MAT = null;
function laneMat() {
  if (LANE_MAT) return LANE_MAT;
  const m = LANE_MAT = sensorMat(new THREE.MeshPhongMaterial({ transparent: true, depthWrite: false, shininess: 0, specular: 0, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -14 }));
  m.userData.shared = true;
  m.userData.extend = sh => {
    Object.assign(sh.uniforms, { uMatHeat: TERRAIN.uHeat, uLaneSnow: TERRAIN.uSnow });
    sh.vertexShader = 'attribute vec3 aLn; varying vec3 vLn;\n' + sh.vertexShader.replace('#include <begin_vertex>', 'vLn = aLn;\n#include <begin_vertex>');
    sh.fragmentShader = 'uniform float uLaneSnow; varying vec3 vLn;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      float lu = vLn.x, lv = vLn.y, hw = 0.3 + 0.32 * uLaneSnow, r = 0.0;
      for (int i = 0; i < 2; i++) { float sd = float(i) * 2.0 - 1.0;
        r = max(r, 1.0 - smoothstep(hw * 0.45, hw, abs(lu - sd * 1.3 - 0.12 * sin(lv * 0.23))));
        r = max(r, 0.55 * (1.0 - smoothstep(hw * 0.35, hw * 0.8, abs(lu - 0.35 - sd * 0.95 - 0.18 * sin(lv * 0.13 + 1.3))))); }
      float n = 0.75 + 0.25 * sin(lv * 1.7 + lu * 3.1) * sin(lv * 0.61 + 2.0);
      diffuseColor = vec4(mix(vec3(0.034, 0.027, 0.017), vec3(0.062, 0.05, 0.036), 0.6 * uLaneSnow), r * n * vLn.z * 0.75);`);
  };
  m.customProgramCacheKey = () => 'baselane';
  return m;
}
function baseLane(site) {
  if (site.lane) return site.lane;
  let R = null, d = 60, rd = null;   // the nearest road to the gate, and its way there
  for (const r of LAYOUT.roads) for (let i = 0; i < r.pts.length; i++) { const p = r.pts[i], e = Math.hypot(p[0] - site.gate[0], p[1] - site.gate[1]); if (e < d) { d = e; R = p; const a = r.pts[Math.max(0, i - 2)], b = r.pts[Math.min(r.pts.length - 1, i + 2)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; rd = [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; } }
  if (!R) return null;
  const P0 = site.at(0, -(OP_D / 2 - LANE.into)), gx = P0[0] - R[0], gz = P0[1] - R[1], gl = Math.hypot(gx, gz) || 1, E = [R[0] + gx / gl * LANE.bend, R[1] + gz / gl * LANE.bend];
  const N = LANE.seg, pos = [], ln = [], idx = [];
  for (const sd of [-1, 1]) {   // straight from the yard to a little short of the road, then a turn on to it (E, R, P2)
    const P2 = [R[0] + rd[0] * sd * LANE.turn, R[1] + rd[1] * sd * LANE.turn], pts = [], n1 = N >> 1;
    for (let k = 0; k <= n1; k++) { const t = k / n1; pts.push([P0[0] + (E[0] - P0[0]) * t, P0[1] + (E[1] - P0[1]) * t]); }
    for (let k = 1; k <= N - n1; k++) { const t = k / (N - n1), a = (1 - t) * (1 - t), b = 2 * t * (1 - t), c = t * t; pts.push([a * E[0] + b * R[0] + c * P2[0], a * E[1] + b * R[1] + c * P2[1]]); }
    let len = 0; const acc = pts.map((p, k) => (len += k ? Math.hypot(p[0] - pts[k - 1][0], p[1] - pts[k - 1][1]) : 0));
    const base = pos.length / 3;
    pts.forEach((p, k) => {
      const q = pts[Math.min(N, k + 1)], o = pts[Math.max(0, k - 1)], dx = q[0] - o[0], dz = q[1] - o[1], L = Math.hypot(dx, dz) || 1, nx = -dz / L, nz = dx / L;
      const f = Math.min(1, acc[k] / LANE.fadeIn, (len - acc[k]) / LANE.fadeOut);
      for (const s of [-1, 1]) { const x = p[0] + nx * s * LANE.w / 2, z = p[1] + nz * s * LANE.w / 2; pos.push(x, groundH(x, z) + 0.1, z); ln.push(s * LANE.w / 2, acc[k], Math.max(0, f)); }
      if (k < N) { const i = base + k * 2; idx.push(i, i + 2, i + 1, i + 1, i + 2, i + 3); }
    });
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('aLn', new THREE.Float32BufferAttribute(ln, 3)); geo.setIndex(idx);
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => i % 3 === 1 ? 1 : 0), 3));
  const m = site.lane = new THREE.Mesh(geo, laneMat()); m.receiveShadow = true; m.renderOrder = 3; m.visible = false; site.laneN = 0; scene.add(m);
  return m;
}
const laneShow = (site, k) => { if (!site.lane) return; site.laneN = Math.max(0, site.laneN + k); site.lane.visible = site.laneN > 0; };

/* ---- the enemies' base: structures on a site (local metres: +x along the road, z away from it), each a target ---- */
const BASE_MODELS = {
  pad(g) { const geo = new THREE.PlaneGeometry(PAD.w, PAD.d); geo.rotateX(-Math.PI / 2); const m = new THREE.Mesh(geo, padMat()); m.position.y = 0.06; m.receiveShadow = true; m.renderOrder = 1; g.add(m); },
  hq(g) { box(g, 10, 3, 6, HOT(0x6e6a5e, 0.16), 0, 1.5, 0); box(g, 1.4, 0.7, 1.2, HOT(0x55584e, 0.32), 2.6, 3.65, 1.2); box(g, 10.6, 0.3, 6.6, HOT(0x4a4840, 0.2), 0, 3.15, 0); box(g, 1.2, 2, 0.1, 0x2a2a28, 2, 1, -3.03); cyl(g, 0.05, 0.05, 4, 4, 0x333333, -4, 5.2, 2); box(g, 1.6, 1.2, 1, HOT(0x4a5040, 0.6), -6.2, 0.6, -1); },
  /* the damaged states of what takes several hits */
  hq2(g) { box(g, 5, 3, 6, HOT(0x5e5a50, 0.1), -2.5, 1.5, 0); box(g, 5.6, 0.3, 6.6, 0x3e3c36, -2.5, 3.15, 0); for (const z of [-2.85, 2.85]) box(g, 5, 1.1 + (z > 0 ? 0.7 : 0), 0.3, 0x4c4840, 2.5, 0.6 + (z > 0 ? 0.35 : 0), z); box(g, 0.3, 1.5, 6, 0x4c4840, 4.85, 0.75, 0); box(g, 4.6, 0.3, 5.6, 0x34322e, 2.3, 1.1, 0).rotation.z = -0.38; for (const [x, z, k] of [[1.2, 1.5, 1], [3.4, -1.2, 0.8], [5.8, 2.2, 0.7], [6.2, -2, 0.9]]) box(g, 1.2 * k, 0.6 * k, 0.9 * k, 0x3a3834, x, 0.3 * k, z).rotation.y = x; box(g, 1.6, 1.2, 1, HOT(0x4a5040, 0.6), -6.2, 0.6, -1); },
  tent2(g) { const h = new THREE.Group(); h.position.x = -2; g.add(h); box(h, 4, 1.6, 5, HOT(0x55593f, 0.12), 0, 0.8, 0); gable(h, 4, 5, 1.5, HOT(0x4c5038, 0.12), 1.6); box(g, 4.4, 0.25, 5.3, 0x3c3e2e, 2.1, 0.2, 0).rotation.z = -0.06; box(g, 0.12, 1.3, 0.12, 0x2e2e28, 3.4, 0.6, 1.4).rotation.z = 0.7; box(g, 1.4, 0.5, 1, 0x34342c, 1.6, 0.4, -1.2); },
  bunker2(g) { for (const z of [-2.2, 2.2]) box(g, z < 0 ? 5.2 : 2.6, z < 0 ? 1.3 : 0.8, 0.9, 0x6a5e42, z < 0 ? 0 : -1.3, z < 0 ? 0.65 : 0.4, z); for (const x of [-2.2, 2.2]) box(g, 0.9, x < 0 ? 1.3 : 0.7, 3.6, 0x6a5e42, x, x < 0 ? 0.65 : 0.35, 0); const r = box(g, 5.6, 0.3, 5.6, 0x403c2e, 0.9, 1.1, 0.6); r.rotation.z = -0.36; r.rotation.x = 0.12; for (const [x, z] of [[3.4, 2.8], [2.6, 3.6], [3.8, 1.2]]) box(g, 0.9, 0.4, 0.6, 0x5a5038, x, 0.2, z).rotation.y = x; },
  aa(g) { cyl(g, 1.5, 1.7, 0.4, 8, 0x4a4c40, 0, 0.2, 0); box(g, 1.2, 0.9, 1.4, 0x3e4236, 0, 0.85, 0); for (const z of [-0.3, 0.3]) { const b = cyl(g, 0.07, 0.09, 3.2, 5, 0x2a2c28, 0.9, 2, z); b.rotation.z = -0.75; } box(g, 0.8, 0.5, 0.5, HOT(0x34362e, 0.5), -0.7, 0.9, 0); },
  tent(g) { box(g, 8, 1.6, 5, HOT(0x55593f, 0.2), 0, 0.8, 0); gable(g, 8, 5, 1.5, HOT(0x4c5038, 0.22), 1.6); cyl(g, 0.1, 0.1, 1.2, 5, HOT(0x2a2a28, 0.6), 3, 2.9, 1.3); },
  fuel(g) { for (const z of [-1.7, 1.7]) { const c = cyl(g, 1.3, 1.3, 6, 10, HOT(0x7c7e7a, -0.07), 0, 1.7, z); c.rotation.z = Math.PI / 2; for (const x of [-2, 2]) box(g, 0.5, 0.8, 2.4, 0x4a4a46, x, 0.4, z); } },
  ammo(g) { for (const [x, y, z] of [[-1.4, 0.6, -0.9], [1.3, 0.6, -0.8], [-1.2, 0.6, 1], [1.4, 0.6, 0.9], [0, 1.8, 0]]) box(g, 2.4, 1.2, 1.6, HOT(0x4e4a34, 0.06), x, y, z); for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(g, 0.12, 2.9, 0.12, 0x3a3a32, sx * 3, 1.45, sz * 2.4); box(g, 6.4, 0.08, 5.2, HOT(0x444a36, 0.12), 0, 2.9, 0); },
  mast(g) { cyl(g, 0.1, 0.24, 14, 4, 0x5a5a58, 0, 7, 0); box(g, 1.8, 1.6, 1.6, 0x5a5e52, 1.4, 0.8, 0); for (let k = 0; k < 3; k++) { const a = k * TAU / 3; strut(g, new V3(0, 11, 0), new V3(Math.cos(a) * 5, 0, Math.sin(a) * 5), 0.03, 0x444444); } },
  truck(g) { box(g, 1.9, 1.9, 2.3, HOT(0x4c5238, 0.4), 2.5, 1.55, 0); box(g, 4.8, 0.3, 2.4, 0x3c3c34, -0.9, 0.95, 0); box(g, 4.5, 1.6, 2.3, HOT(0x5a5c44, 0.06), -1, 1.9, 0); for (const x of [2.4, -1.2, -2.5]) for (const s of [-1, 1]) wheel(g, x, 0.5, s * 1.05, 0.5, 0.35, 0x1c1c1c); },
  bunker(g) { for (const z of [-2.2, 2.2]) box(g, 5.2, 1.3, 0.9, HOT(0x7a6c4c, 0.1), 0, 0.65, z); for (const x of [-2.2, 2.2]) box(g, 0.9, 1.3, 3.6, HOT(0x7a6c4c, 0.1), x, 0.65, 0); for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(g, 0.2, 0.7, 0.2, 0x3a3a32, sx * 2.2, 1.65, sz * 2.2); box(g, 5.6, 0.3, 5.6, HOT(0x56523e, 0.12), 0, 2.1, 0); }
};
const STRUCT_HP = { hq: 60, tent: 20, fuel: 14, ammo: 14, mast: 10, truck: 14, bunker: 40, aa: 8 }, STRUCT_FLAT = { aa: 0.4, tent: 0.15, mast: 0.08, hq: 0.4, fuel: 0.3, ammo: 0.25, truck: 0.6, bunker: 0.5 };
const BASE_PLAN = [['hq', -16, 14, 0], ['mast', -25, 19, 0], ['tent', 2, 18, 0], ['tent', 12, 18, 0], ['tent', 22, 18, 0], ['fuel', 21, -3, Math.PI / 2], ['ammo', -21, -6, 0], ['ammo', -21, -14, 0], ['truck', -9, 3, 1.4], ['truck', 9, -1, 1.75], ['bunker', -9, -20, 0], ['bunker', 9, -20, 0], ['aa', -7, 22, 0], ['aa', 24, 8, 0]];
const BASE_LAMP = { hq: [5.9, 3.5], tent: [4.7, 3], fuel: [3.9, 0], ammo: [3.9, 3.1] };   // a lamp post beside each of these (x, z in the model's frame): js/lights.js
function baseModel(type) {
  const k = 'base_' + type;
  if (!PROTO[k]) { const g = new THREE.Group(), lp = BASE_LAMP[type.replace('2', '')]; BASE_MODELS[type](g); if (lp) { const q = new THREE.Group(); q.position.set(lp[0], 0, lp[1]); g.add(q); lampPost(q, 5, 0); } mergeStatic(g, []); PROTO[k] = g; }
  return PROTO[k].clone();
}


Object.assign(BATTLE, {
  /* ---- the base ---- */
  pickSite() {
    const c = LAYOUT.sites.filter(s => (!this.base || this.base.site !== s) && !this.ruins.some(r => r.site === s) && !VIEW.onScreen(_bp.set(s.x, s.y, s.z), 0.9) && Math.hypot(s.x - CAM_TGT.x, s.z - CAM_TGT.z) > 300);
    const fresh = c.filter(s => !(T < s.restUntil)), old = c.filter(s => T > s.restUntil - 260);   // (a site wrecked 40 s ago will do when there is no other: a map may have only one)
    return fresh.length ? pick(fresh) : old.length ? pick(old) : null;
  },
  buildBase(site) {
    const root = new THREE.Group(); root.position.set(site.x, site.y, site.z); root.rotation.y = -site.a;
    const B = this.base = { site, x: site.x, z: site.z, y: site.y, root, parts: [], node: ROADNET.nearest(site.gate[0], site.gate[1], 20), built: T };
    const pad = baseModel('pad'); pad.scale.z = site.side; root.add(pad);   // (the parts' v is mirrored by the side: the yard's ruts with them)
    for (const [type, u, v, r] of BASE_PLAN) {
      const obj = baseModel(type); obj.position.set(u, 0.08, v * site.side); obj.rotation.y = r * site.side; root.add(obj);
      const [px, pz] = site.at(u, v), pos = new V3(px, site.y, pz), mark = { position: pos, visible: true };
      const s = enlist({ obj, type, mark }, 'enemy', 'struct', pos, 1.5); s.hp = STRUCT_HP[type];
      s.gone = () => { delist(s); untrack(mark); };
      s.remove = s.gone;
      s.onHit = () => {   // half gone: the damaged model
        if (s.hit || s.hp > STRUCT_HP[type] * 0.55 || !BASE_MODELS[type + '2']) return; s.hit = true;
        const o = baseModel(type + '2'); o.position.copy(s.obj.position); o.rotation.copy(s.obj.rotation); root.remove(s.obj); root.add(o); s.obj = o;
        for (let i = 0; i < 5; i++) FX.smoke.spawn(_wk.set(pos.x + rand(-2, 2), pos.y + 2, pos.z + rand(-2, 2)), { s0: 4, s1: 12, life: rand(2.5, 4), a0: 0.45, color: 0x2a2622, v: _wv.set(WIND.x + rand(-1, 1), rand(1.5, 3), WIND.z + rand(-1, 1)), drag: 0.5 });
      };
      s.die = () => {
        const obj = s.obj; s.gone(); blast(pos, type === 'fuel' ? 3 : 2);
        if (type === 'ammo' || type === 'fuel') for (let i = 0; i < 4; i++) this.after(rand(0.3, 2.2), () => hitFx(pos.x + rand(-4, 4), 0, pos.z + rand(-4, 4), rand(0.8, 1.6)));   // (it cooks off)
        obj.scale.y = STRUCT_FLAT[type]; WRECKS.add(obj, 1.7, true, pos);
      };
      TRACKS.push({ obj: mark, side: 'enemy', inf: false, h: 2 }); B.parts.push(s);
    }
    scene.add(root); laneShow(site, 1); this.seen('in', _bp.set(site.x, site.y, site.z));
    // the garrison: a tank and a technical on the drive, two squads walking round the wire
    const drive = [site.at(0, 6), site.gate].map(p => ({ x: p[0], z: p[1], y: NaN, hw: 0 })), col = new Column([new Vehicle('tank', 'enemy'), new Vehicle('car', 'enemy')]);
    col.place(new Path(drive)); this.cols.push({ col, hold: true, retreat: false });
    for (const st of [[site.gate[0] + (site.gate[0] - site.x) * 0.3, site.gate[1] + (site.gate[1] - site.z) * 0.3], site.at(44, 4)]) if (walkable(st[0], st[1], st[0], st[1])) { const q = new Squad('enemy', 5, st[0], st[1], patrolLoop(site.x, site.z, 46, 85, st)); this.squads.push(q); if (!B.manpads && q.m.length) { B.manpads = q.m[q.m.length - 1]; B.manpads.sam = true; } }   // (one of them with a launcher on his shoulder: AA)
    return B;
  },
  baseSeen(B) { for (const [u, v] of [[0, 0], [-34, -29], [34, -29], [34, 29], [-34, 29]]) { const p = B.site.at(u, v); if (VIEW.onScreen(_bp.set(p[0], B.y, p[1]), 0.25)) return true; } return false; },
  removeBase(B) {
    for (const s of B.parts) if (s.alive) s.gone();
    WRECKS.dropUnder(B.root); scene.remove(B.root); laneShow(B.site, -1); this.seen('out', _bp.set(B.x, B.y, B.z));
    if (this.base === B) this.base = null; else this.ruins.splice(this.ruins.indexOf(B), 1);
  },

});
