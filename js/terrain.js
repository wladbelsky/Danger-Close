'use strict';
/* ===== Terrain: the ground in chunks and the vegetation =====
   16 x 16 chunks of 128 m, culled whole: only a few hundred metres are ever in frame. The ground's colour comes from a
   mask (forest floor, dry fields) and tiled detail in world space; a season only changes the palette. Vegetation is one
   InstancedMesh per kind and chunk, placed the same in every season (rebuilt only because the shapes differ).            */
const CHUNK_CELLS = 32, CHUNK_N = MAP_N / CHUNK_CELLS, CHUNK_M = CHUNK_CELLS * MAP_CELL;
/* albedo of the ground per season: a / b grass, fld dry field, frs forest floor; heat: its offset on the thermal sensor (snow is cold) */
const GROUND_PAL = {
  spring: { a: 0x3e5228, b: 0x324524, fld: 0x4c5b30, frs: 0x26301c, heat: 0.13, crops: [0x4e6232, 0x5a4a36, 0x46582e, 0x5c5a3a], yard: 0x56553e },
  summer: { a: 0x434e2d, b: 0x39462a, fld: 0x59603a, frs: 0x262f1c, heat: 0.13, crops: [0x86783f, 0x52632c, 0x6c6a40, 0x5a4a34], yard: 0x625c44 },
  autumn: { a: 0x55512e, b: 0x484526, fld: 0x605636, frs: 0x3a3020, heat: 0.10, crops: [0x6e5a3a, 0x4c3c2c, 0x6a6036, 0x58603a], yard: 0x5a5240 },
  winter: { a: 0x747c88, b: 0x6c7482, fld: 0x7a828e, frs: 0x626a76, heat: -0.22, crops: [0x7a828e, 0x727a86, 0x6e7682, 0x7e8692], yard: 0x6a7280 }
};
function detailTex() {   // tiling noise: r coarse grain, g big blotches, b fine speckle
  const S = 512, rng = mulberry32(77), data = new Uint8Array(S * S * 4);
  const layer = P => { const L = new Float32Array(P * P); for (let i = 0; i < L.length; i++) L[i] = rng(); return (u, v) => { const x = u * P, y = v * P, i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, a = fx * fx * (3 - 2 * fx), b = fy * fy * (3 - 2 * fy), I = (i + 1) % P, J = (j + 1) % P; return lerp(lerp(L[j * P + i], L[j * P + I], a), lerp(L[J * P + i], L[J * P + I], a), b); }; };
  const r1 = layer(128), r2 = layer(64), g1 = layer(8), g2 = layer(16), g3 = layer(32), b1 = layer(256);
  for (let y = 0, k = 0; y < S; y++) for (let x = 0; x < S; x++, k += 4) {
    const u = x / S, v = y / S;
    data[k] = 255 * (r1(u, v) * 0.6 + r2(u, v) * 0.4); data[k + 1] = 255 * (g1(u, v) * 0.55 + g2(u, v) * 0.3 + g3(u, v) * 0.15); data[k + 2] = 255 * b1(u, v); data[k + 3] = 255;
  }
  const t = new THREE.DataTexture(data, S, S, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}
function landTex() { const t = new THREE.CanvasTexture(LAYOUT.landuse); t.flipY = false; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; return t; }
function vegGeometry(parts) {   // a geometry from parts with per-vertex colours
  const pos = [], nor = [], col = [], c = new THREE.Color();
  for (const [geo, hex, x, y, z, sx, sy, sz] of parts) {
    const g = geo.index ? geo.toNonIndexed() : geo; g.scale(sx || 1, sy || 1, sz || 1); g.translate(x || 0, y || 0, z || 0); g.computeVertexNormals();
    c.setHex(hex); for (let i = 0; i < g.attributes.position.count; i++) col.push(c.r, c.g, c.b);
    pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array);
    g.dispose(); if (g !== geo) geo.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return out;
}
/* a broadleaf crown seen from above: a cluster of leaf clumps round a core (hi), or one lumpy blob (lo: zoomed out), on a thin trunk.
   The clumps' normals are bent towards the crown's own round (the light reads the whole crown, then each clump); colour darker low
   down and deep in. Attribute `leaf`: 1 foliage, 0 the trunk (the crown's shader textures only the foliage). */
function crownGeo(v, lo) {
  const rng = mulberry32(300 + v), pos = [], nor = [], col = [], leaf = [], n = new V3(), r = new V3(), C = new V3(0, 1.25, 0);
  const core = [0, 1.22, 0, 0.8 * 0.83];   // (the core's centre and the least of its radii: a clump's faces inside it are left out)
  const blob = (det, cx, cy, cz, R, amp, bend, isCore) => {
    const g = new THREE.IcosahedronGeometry(1, det), p = g.attributes.position, P = [], Nn = [], K = [];
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), d = 1 + (vnoise(x * 1.9 + v * 5 + cx * 3, z * 1.9 + y * 2.3, v * 3 + 1 + cz * 3) - 0.5) * amp;
      const X = cx + x * d * R, Y = cy + y * d * R * 0.8, Z = cz + z * d * R; P.push(X, Y, Z);
      r.set(X - C.x, (Y - C.y) * 1.25, Z - C.z).normalize(); n.set(x, y * 1.2, z).normalize().lerp(r, bend).normalize(); Nn.push(n.x, n.y, n.z);
      const deep = clamp(Math.hypot(X - C.x, (Y - C.y) * 1.25, Z - C.z), 0, 1.05) / 1.05; K.push(lerp(0.58, 1.08, clamp((Y - 0.45) / 1.6, 0, 1)) * lerp(0.62, 1, deep * deep) * (0.85 + vnoise(X * 3 + v, Z * 3 - v, 9 + v) * 0.3));
    }
    const inCore = i => !isCore && Math.hypot(P[i * 3] - core[0], (P[i * 3 + 1] - core[1]) / 0.8, P[i * 3 + 2] - core[2]) < core[3];
    for (let t = 0; t < p.count; t += 3) {   // the sensor looks down at 45 deg and the sun is above: a face turned down more than that is never seen, nor one inside the core
      const e1 = new V3(P[t * 3 + 3] - P[t * 3], P[t * 3 + 4] - P[t * 3 + 1], P[t * 3 + 5] - P[t * 3 + 2]), e2 = new V3(P[t * 3 + 6] - P[t * 3], P[t * 3 + 7] - P[t * 3 + 1], P[t * 3 + 8] - P[t * 3 + 2]), fn = e1.cross(e2).normalize();
      if (fn.y < -0.75 || (inCore(t) && inCore(t + 1) && inCore(t + 2))) continue;
      for (let i = t; i < t + 3; i++) { pos.push(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); nor.push(Nn[i * 3], Nn[i * 3 + 1], Nn[i * 3 + 2]); col.push(K[i], K[i], K[i]); leaf.push(1); }
    }
    g.dispose();
  };
  if (lo) blob(1, 0, 1.25, 0, 1, 0.55, 0);
  else {
    blob(1, 0, 1.22, 0, 0.8, 0.35, 0.3, true);
    const N = 5 + (v % 2), a0 = rng() * TAU;
    for (let i = 0; i < N; i++) {   // a ring of clumps round the middle and up, one on top
      const a = a0 + i / N * TAU + (rng() - 0.5) * 0.6, el = i === N - 1 ? 1.45 : lerp(0.1, 0.8, rng()), D = i === N - 1 ? 0.3 : lerp(0.5, 0.62, rng()), R = lerp(0.44, 0.58, rng());
      blob(1, Math.cos(a) * Math.cos(el) * D, 1.25 + Math.sin(el) * D * 0.8, Math.sin(a) * Math.cos(el) * D, R, 0.5, 0.45);
    }
  }
  const trunk = new THREE.CylinderGeometry(0.07, 0.1, 0.9, 4, 1, true).toNonIndexed(); trunk.translate(0, 0.45, 0); trunk.computeVertexNormals();
  for (let i = 0; i < trunk.attributes.position.count; i++) { pos.push(trunk.attributes.position.getX(i), trunk.attributes.position.getY(i), trunk.attributes.position.getZ(i)); nor.push(trunk.attributes.normal.getX(i), trunk.attributes.normal.getY(i), trunk.attributes.normal.getZ(i)); col.push(0.34, 0.28, 0.22); leaf.push(0); }
  trunk.dispose();
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); out.setAttribute('leaf', new THREE.Float32BufferAttribute(leaf, 1));
  return out;
}
/* the leaves: a tiling texture of clumps (overlapping domes of their own sizes, dark in the gaps between them): r 10 a tile, g 28
   a tile (the finer leaves), b a random value per coarse clump (its tint). A data texture: untagged */
function leafTex() {
  const S = 256, rng = mulberry32(91), data = new Uint8Array(S * S * 4);
  const cells = n => { const p = new Float32Array(n * n * 3); for (let i = 0; i < n * n; i++) { p[i * 3] = rng(); p[i * 3 + 1] = rng(); p[i * 3 + 2] = rng(); } return p; };
  const domes = (P, n, u, v) => {   // the brightest of the overlapping domes round (each cell's own size), and that cell's value; wrapped
    const x = u * n, y = v * n, i0 = Math.floor(x), j0 = Math.floor(y); let best = 0, id = 0;
    for (let j = j0 - 2; j <= j0 + 2; j++) for (let i = i0 - 2; i <= i0 + 2; i++) {
      const I = ((i % n) + n) % n, J = ((j % n) + n) % n, k = (J * n + I) * 3, R = lerp(0.6, 1.15, P[k + 2]), d = Math.hypot(i + P[k] - x, j + P[k + 1] - y) / R, h = d < 1 ? Math.sqrt(1 - d * d) * lerp(0.75, 1, P[k + 2]) : 0;
      if (h > best) { best = h; id = P[k + 2]; }
    }
    return [best, id];
  };
  const A = cells(10), B = cells(28);
  for (let y = 0, k = 0; y < S; y++) for (let x = 0; x < S; x++, k += 4) {
    const u = x / S, v = y / S, [ha, ia] = domes(A, 10, u, v), [hb] = domes(B, 28, u, v);
    data[k] = 255 * ha; data[k + 1] = 255 * hb; data[k + 2] = 255 * ia; data[k + 3] = 255;
  }
  const t = new THREE.DataTexture(data, S, S, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}
const LEAF_U = { tLeaf: { value: null } };   // (made with the ground: TERRAIN.buildMaterial)
/* the crown's shader: the leaves (triplanar in the model's own space, offset per tree); the shadow pass leaves the gaps out (dappled
   shadows, light into the crown); in thermal the sunlit clumps warmer by day, by night the crown warmer than the open ground, the
   gaps warmest and what faces the sky coolest (LEAF) */
const LEAF = { scale: 0.45, gap: 0.45, fleck: 7, dark: [0.4, 1.15], heat: [-0.14, 0.1], night: 0.13, sky: 0.07 };
const LEAF_VS = s => 'attribute float leaf; varying vec3 vLP, vLN; varying float vLeaf; varying vec2 vSeed;\n' + s.replace('#include <begin_vertex>', `#include <begin_vertex>
  vLP = position; vLN = normal; vLeaf = leaf;
  #ifdef USE_INSTANCING
  vSeed = fract(instanceMatrix[3].xz * 0.0173);
  #else
  vSeed = vec2(0.0);
  #endif`);
const LEAF_FN = `uniform sampler2D tLeaf; varying vec3 vLP, vLN; varying float vLeaf; varying vec2 vSeed;
  vec3 leafAt() { vec3 w = abs(normalize(vLN)); w *= w; w /= w.x + w.y + w.z; vec3 p = vLP * ${LEAF.scale.toFixed(3)};
    return texture2D(tLeaf, p.zy + vSeed).rgb * w.x + texture2D(tLeaf, p.xz + vSeed.yx).rgb * w.y + texture2D(tLeaf, p.xy - vSeed).rgb * w.z; }
`;
/* the wind in the trees (vertex shader, every tree, bush and its shadow): each bends downwind by its height squared, gusts roll over
   the woods downwind (`along`), each sways at its own rate (taller: slower) and a phase of its own, the leaves flutter; the trunk's
   foot stays. SU.uWind: xy where it blows (unit), z the strength (WEATHER.wind), w the time wrapped at SWAY.period: every rate is
   a whole number of turns in it (swayRate), so the wrap never jumps */
const SWAY = { period: 600, bend: 0.01, rate: 3.4, gust: [0.27, 0.083], gustK: [0.035, 0.012], flutter: 0.08, flutterRate: 7.5 };
const swayRate = w => (Math.round(w * SWAY.period / TAU) * TAU / SWAY.period).toFixed(6);
const SWAY_VS = `uniform vec4 uWind;
vec3 swayAt(vec3 p) {
  #ifdef USE_INSTANCING
  vec3 c0 = instanceMatrix[0].xyz, c1 = instanceMatrix[1].xyz, c2 = instanceMatrix[2].xyz; vec2 ip = instanceMatrix[3].xz, d = uWind.xy, n = vec2(-d.y, d.x);
  float K = ${(SWAY.period / TAU).toFixed(6)}, sy = length(c1), h = max(p.y, 0.0) * sy, t = uWind.w, along = dot(ip, d), seed = fract(sin(dot(ip, vec2(12.9898, 78.233))) * 43758.5453) * 6.2832;
  float gust = 0.5 + 0.5 * sin(t * ${swayRate(SWAY.gust[0])} - along * ${SWAY.gustK[0]}) * (0.6 + 0.4 * sin(t * ${swayRate(SWAY.gust[1])} - along * ${SWAY.gustK[1]} + 1.7));
  float w = floor(${SWAY.rate.toFixed(3)} * inversesqrt(sy + 0.3) * K + 0.5) / K, osc = sin(t * w + seed), osc2 = sin(t * floor(w * 1.37 * K + 0.5) / K + seed * 2.3);
  float lean = uWind.z * h * h * ${SWAY.bend}, g = 0.4 + gust;
  vec2 off = lean * (d * (0.4 + 0.6 * gust + 0.8 * osc * g) + n * 0.35 * osc2 * g);
  off += (d * 0.6 + n * 0.8) * uWind.z * ${SWAY.flutter} * min(h, 6.0) / 6.0 * g * sin(t * ${swayRate(SWAY.flutterRate)} + dot(p, vec3(7.1, 5.3, 6.7)) + seed);
  vec3 wv = vec3(off.x, -0.5 * dot(off, off) / max(h, 0.5), off.y);   // (it dips a little as it bends: the length kept)
  return p + vec3(dot(c0, wv) / dot(c0, c0), dot(c1, wv) / dot(c1, c1), dot(c2, wv) / dot(c2, c2));   // (into the tree's own space: turned and scaled)
  #else
  return p;
  #endif
}
`;
const swayVS = (shader, vs = shader.vertexShader) => { shader.uniforms.uWind = SU.uWind; shader.vertexShader = SWAY_VS + vs.replace('#include <begin_vertex>', '#include <begin_vertex>\n  transformed = swayAt(transformed);'); };
const swayDepth = (mat, key) => { mat.onBeforeCompile = shader => swayVS(shader); mat.customProgramCacheKey = () => key; return mat; };
const swayMat = mat => { mat.userData.extend = shader => swayVS(shader); mat.customProgramCacheKey = () => 'veg'; return mat; };
const CROWN_MAT = sensorMat(new THREE.MeshPhongMaterial({ color: 0x8c9084, vertexColors: true, shininess: 3, specular: 0x050505 }), 0.03); CROWN_MAT.userData.shared = true;
CROWN_MAT.userData.extend = shader => {
  shader.uniforms.tLeaf = LEAF_U.tLeaf; shader.uniforms.uLit = SU.uLit;
  swayVS(shader, LEAF_VS(shader.vertexShader));
  shader.fragmentShader = 'uniform float uLit;\n' + LEAF_FN + shader.fragmentShader
    .replace('#include <color_fragment>', `#include <color_fragment>
      float leafV = 1.0, leafHeat = 0.0;
      if (vLeaf > 0.5) {
        vec3 L = leafAt(); leafV = L.r * 0.6 + L.g * 0.4;
        diffuseColor.rgb *= pow(mix(${LEAF.dark[0]}, ${LEAF.dark[1]}, leafV), 2.2) * mix(vec3(1.07, 0.96, 0.9), vec3(0.92, 1.04, 1.07), L.b);   // (a display-space factor)
        float day = clamp(uLit * 2.0, 0.0, 1.0);   // (by night the canopy keeps warmer than the open ground, its tops facing the sky the coolest, the gaps warmest)
        leafHeat = (leafV - 0.5) * mix(${LEAF.heat[0]}, ${LEAF.heat[1]}, day) + (${LEAF.night} - ${LEAF.sky} * max(normalize(vLN).y, 0.0)) * (1.0 - day);
      }`)
    .replace('vHeat * uBaked', '(vHeat * uBaked + leafHeat)');
};
CROWN_MAT.customProgramCacheKey = () => 'crown';
const CROWN_DEPTH = new THREE.MeshDepthMaterial();   // the shadow pass: gaps let the light through, the same for every surface along a sunbeam (holes laid out across the sun's direction): flecks of sun on the ground and in the crown
CROWN_DEPTH.onBeforeCompile = shader => {
  shader.uniforms.tLeaf = LEAF_U.tLeaf;
  swayVS(shader, LEAF_VS(shader.vertexShader)); shader.uniforms.uSunDir = { value: SUN_DIR };   // (the gaps' flecks move with the swaying crown)
  shader.vertexShader = 'uniform vec3 uSunDir; varying vec2 vLS;\n' + shader.vertexShader.replace('vLP = position;', `vLP = position;
    vec4 lw = vec4(transformed, 1.0);
    #ifdef USE_INSTANCING
    lw = instanceMatrix * lw;
    #endif
    lw = modelMatrix * lw; vec3 t1 = normalize(cross(uSunDir, vec3(0.0, 1.0, 0.0)) + vec3(1e-4, 0.0, 0.0)), t2 = cross(t1, uSunDir); vLS = vec2(dot(lw.xyz, t1), dot(lw.xyz, t2));`);
  shader.fragmentShader = 'uniform sampler2D tLeaf; varying float vLeaf; varying vec2 vLS;\n' + shader.fragmentShader.replace('void main() {', `void main() {
    if (vLeaf > 0.5) { vec3 L = texture2D(tLeaf, vLS * ${(1 / LEAF.fleck).toFixed(4)}).rgb; if (L.r * 0.6 + L.g * 0.4 < ${LEAF.gap}) discard; }`);
};
CROWN_DEPTH.customProgramCacheKey = () => 'crownDepth';
function bareGeo(v) {   // a leafless tree: a trunk and a fan of branches
  const rng = mulberry32(100 + v), parts = [[new THREE.CylinderGeometry(0.05, 0.11, 2.1, 4, 1, true), 0x5a5046, 0, 1.05, 0]];
  for (let i = 0; i < 7; i++) {
    const L = lerp(0.9, 1.5, rng()), g = new THREE.CylinderGeometry(0.012, 0.045, L, 3, 1, true), a = i / 7 * TAU + rng(), t = lerp(0.5, 1.05, rng()); g.translate(0, L / 2, 0); g.rotateZ(-t); g.rotateY(a);
    parts.push([g, 0x6a5e52, 0, lerp(1.2, 2, rng()), 0]);
  }
  return vegGeometry(parts);
}
const cone = (r, h, s) => new THREE.ConeGeometry(r, h, s || 7, 1, true), cylv = (a, b, h, s) => new THREE.CylinderGeometry(a, b, h, s || 4, 1, true);
const FIR_MAT = swayMat(sensorMat(new THREE.MeshPhongMaterial({ color: 0xffffff, vertexColors: true, flatShading: true, shininess: 3, specular: 0x050505, side: THREE.DoubleSide }), 0.01)); FIR_MAT.userData.shared = true;
const FIR_DEPTH = swayDepth(new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }), 'firDepth'), BARE_DEPTH = swayDepth(new THREE.MeshDepthMaterial(), 'bareDepth');
const SNOW_FIR_MAT = swayMat(sensorMat(new THREE.MeshPhongMaterial({ color: 0xbcc2ca, vertexColors: true, flatShading: true, shininess: 3, specular: 0x050505, side: THREE.DoubleSide }), -0.16)); SNOW_FIR_MAT.userData.shared = true;
const BARE_MAT = swayMat(sensorMat(new THREE.MeshPhongMaterial({ color: 0xffffff, vertexColors: true, flatShading: true, shininess: 2, specular: 0x050505 }), 0.02)); BARE_MAT.userData.shared = true;
/* what grows in a season: roles are the same every season (the layout does not change), the shapes are not */
const CROWN_LOD = [5, 6];   // pixels a metre: under the first the blobs, over the second the clumps again
const VEG_ROLES = ['broad0', 'broad1', 'fir', 'bush'];
function vegKinds(season) {
  const S = SEASONS[season];
  const firParts = [[cylv(0.1, 0.14, 0.8), 0x4a3a2a, 0, 0.4, 0], [cone(1.05, 1.7), 0x24402c, 0, 1.45, 0], [cone(0.82, 1.4), 0x284a32, 0, 2.3, 0], [cone(0.56, 1.2), 0x2e5238, 0, 3.05, 0]];
  if (season === 'winter') {
    const snowy = firParts.concat([[cone(0.9, 0.52), 0xeaf0f6, 0, 1.86, 0], [cone(0.68, 0.46), 0xeaf0f6, 0, 2.62, 0], [cone(0.44, 0.5), 0xf2f5f9, 0, 3.42, 0]]);
    return { broad0: { geo: bareGeo(0), mat: BARE_MAT, size: [2.4, 3.8], tint: [0xffffff, 0xdddddd] }, broad1: { geo: bareGeo(1), mat: BARE_MAT, size: [2.4, 3.8], tint: [0xffffff, 0xdddddd] },
      fir: { geo: vegGeometry(snowy), mat: SNOW_FIR_MAT, size: [1.5, 2.6], tint: [0xffffff, 0xe8f0e8, 0xf4f4ec] },
      bush: { geo: bareGeo(2), mat: BARE_MAT, size: [0.7, 1.1], tint: [0xcccccc] } };
  }
  return { broad0: { geo: crownGeo(0), lo: crownGeo(0, true), mat: CROWN_MAT, size: [2.3, 4.4], tint: S.leaf }, broad1: { geo: crownGeo(1), lo: crownGeo(1, true), mat: CROWN_MAT, size: [2.3, 4.4], tint: S.leaf },
    fir: { geo: vegGeometry(firParts), mat: FIR_MAT, size: [1.5, 2.6], tint: [0xffffff, 0xe0f0e0] },
    bush: { geo: crownGeo(2), lo: crownGeo(2, true), mat: CROWN_MAT, size: [0.9, 1.7], tint: S.leaf } };
}
const _tm = new THREE.Matrix4(), _tq = new THREE.Quaternion(), _ts = new V3(), _tp = new V3(), _tc = new THREE.Color(), _tup = new V3(0, 1, 0);
const TERRAIN = {
  season: null, chunks: [], veg: [], kinds: null, trees: 0, lo: false, uHeat: { value: 0.13 }, uSnow: { value: 0 }, u: null, mat: null,
  /* the world's ground, once per map */
  *buildGround() {
    const V = CHUNK_CELLS + 1, idx = new Uint16Array(CHUNK_CELLS * CHUNK_CELLS * 6);
    for (let j = 0, n = 0; j < CHUNK_CELLS; j++) for (let i = 0; i < CHUNK_CELLS; i++) { const a = j * V + i, b = a + 1, c = a + V, d = c + 1; idx[n++] = a; idx[n++] = c; idx[n++] = b; idx[n++] = b; idx[n++] = c; idx[n++] = d; }   // split along b-c: groundH follows it
    const index = new THREE.BufferAttribute(idx, 1), H = MAP.h, W = MAP_V;
    this.buildMaterial();
    for (let cz = 0; cz < CHUNK_N; cz++) {
      for (let cx = 0; cx < CHUNK_N; cx++) {
        const p = new Float32Array(V * V * 3), n = new Float32Array(V * V * 3); let lo = 1e9, hi = -1e9;
        for (let j = 0, k = 0; j < V; j++) for (let i = 0; i < V; i++, k += 3) {
          const gi = cx * CHUNK_CELLS + i, gj = cz * CHUNK_CELLS + j, y = H[gj * W + gi];
          p[k] = -MAP_HALF + gi * MAP_CELL; p[k + 1] = y; p[k + 2] = -MAP_HALF + gj * MAP_CELL; lo = Math.min(lo, y); hi = Math.max(hi, y);
          const L = H[gj * W + Math.max(gi - 1, 0)], R = H[gj * W + Math.min(gi + 1, MAP_N)], U = H[Math.max(gj - 1, 0) * W + gi], D = H[Math.min(gj + 1, MAP_N) * W + gi];
          let nx = L - R, ny = 2 * MAP_CELL, nz = U - D; const l = Math.hypot(nx, ny, nz); n[k] = nx / l; n[k + 1] = ny / l; n[k + 2] = nz / l;
        }
        const g = new THREE.BufferGeometry(); g.setIndex(index); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(n, 3));
        const hx = -MAP_HALF + (cx + 0.5) * CHUNK_M, hz = -MAP_HALF + (cz + 0.5) * CHUNK_M;
        g.boundingSphere = new THREE.Sphere(new V3(hx, (lo + hi) / 2, hz), Math.hypot(CHUNK_M * 0.71, (hi - lo) / 2));
        const m = new THREE.Mesh(g, this.mat); m.receiveShadow = true; scene.add(m); this.chunks.push(m);
      }
      yield;
    }
  },
  buildMaterial() {
    const data = new Uint8Array(MAP_V * MAP_V * 4), F = MAP.forest, D = MAP.dry;
    for (let k = 0; k < F.length; k++) { const x = -MAP_HALF + (k % MAP_V) * MAP_CELL, z = -MAP_HALF + ((k / MAP_V) | 0) * MAP_CELL; data[k * 4] = 255 * D[k] * (1 - F[k]); data[k * 4 + 1] = 255 * F[k]; data[k * 4 + 2] = occAt(x, z) & OCC_YARD ? 230 : 0; data[k * 4 + 3] = 255; }
    const mask = new THREE.DataTexture(data, MAP_V, MAP_V, THREE.RGBAFormat); mask.magFilter = THREE.LinearFilter; mask.minFilter = THREE.LinearMipmapLinearFilter; mask.generateMipmaps = true; mask.needsUpdate = true;
    LEAF_U.tLeaf.value = LEAF_U.tLeaf.value || leafTex();
    const u = this.u = { tMask: { value: mask }, tDet: { value: detailTex() }, uA: { value: new THREE.Color() }, uB: { value: new THREE.Color() }, uFld: { value: new THREE.Color() }, uFrs: { value: new THREE.Color() }, tLand: { value: landTex() }, uYard: { value: new THREE.Color() }, uC0: { value: new THREE.Color() }, uC1: { value: new THREE.Color() }, uC2: { value: new THREE.Color() }, uC3: { value: new THREE.Color() } };
    const uHeat = this.uHeat, mat = this.mat = sensorMat(new THREE.MeshPhongMaterial({ shininess: 0, specular: 0 }));
    mat.userData.shared = true; mat.userData.albK = 1.0;
    mat.userData.extend = shader => {
      Object.assign(shader.uniforms, u); shader.uniforms.uMatHeat = uHeat;   // (a shared object: the season changes it)
      shader.vertexShader = 'varying vec2 vW;\n' + shader.vertexShader.replace('#include <begin_vertex>', 'vW = position.xz;\n#include <begin_vertex>');
      shader.fragmentShader = 'uniform sampler2D tMask, tDet, tLand; uniform vec3 uA, uB, uFld, uFrs, uYard, uC0, uC1, uC2, uC3; varying vec2 vW;\n' + shader.fragmentShader.replace('#include <color_fragment>', `
        vec4 mk = texture2D(tMask, (vW + ${MAP_HALF.toFixed(1)}) / ${(MAP_N * MAP_CELL).toFixed(1)} * ${(MAP_N / MAP_V).toFixed(6)} + ${(0.5 / MAP_V).toFixed(6)});
        vec4 d0 = texture2D(tDet, vW / 41.0), d1 = texture2D(tDet, vW / 133.0), d2 = texture2D(tDet, vW / 23.0);
        vec3 g = mix(uA, uB, smoothstep(0.34, 0.66, d1.g));
        g = mix(g, uFld, mk.r * 0.75); g = mix(g, uFrs, mk.g); g = mix(g, uYard, mk.b * 0.8);
        vec4 lu = texture2D(tLand, (vW + ${MAP_HALF.toFixed(1)}) / ${(2 * MAP_HALF).toFixed(1)});
        if (lu.r > 0.004) {      // a field: g and b are premultiplied by the coverage (an edge keeps its own crop and rows)
          float ang = lu.g / lu.r * 3.14159265, cb = lu.b / lu.r;
          vec3 cc = cb < 0.25 ? uC0 : cb < 0.5 ? uC1 : cb < 0.75 ? uC2 : uC3;
          cc *= pow(0.86 + 0.14 * sin(dot(vW, vec2(cos(ang), sin(ang))) * 2.4), 2.2);
          g = mix(g, cc, lu.r);
        }
        g *= pow(0.74 + d0.r * 0.34 + d2.b * 0.18 + (d1.r - 0.5) * 0.14, 2.2);   // (the detail's shading is a display-space factor)
        diffuseColor.rgb = g;`);
    };
    mat.customProgramCacheKey = () => 'ground';   // its own program: the source above differs from the shared hook's
  },
  setSeason(season) {
    const P = GROUND_PAL[season], u = this.u;
    u.uA.value.setHex(P.a); u.uB.value.setHex(P.b); u.uFld.value.setHex(P.fld); u.uFrs.value.setHex(P.frs); u.uYard.value.setHex(P.yard); P.crops.forEach((c, i) => u['uC' + i].value.setHex(c)); this.uHeat.value = P.heat; this.uSnow.value = season === 'winter' ? 1 : 0;
    seasonMats(season);
  },
  /* the vegetation: positions depend only on the map's seed, so a season keeps every tree where it was */
  *buildVeg(season) {
    this.clearVeg();
    this.season = season;
    const kinds = this.kinds = vegKinds(season), rng = mulberry32(MAP.seed ^ 0x51ed270b), N = VEG_ROLES.length, buckets = Array.from({ length: CHUNK_N * CHUNK_N * N }, () => []), SP = 6;
    let n = 0;
    for (let z = -MAP_HALF + SP / 2; z < MAP_HALF; z += SP) {
      for (let x = -MAP_HALF + SP / 2; x < MAP_HALF; x += SP) {
        const px = x + (rng() - 0.5) * SP * 0.9, pz = z + (rng() - 0.5) * SP * 0.9, a = rng(), b = rng(), c = rng(), d = rng(), e = rng();
        const f = MAP.sample(MAP.forest, px, pz), open = 0.012 + MAP.sample(MAP.dry, px, pz) * -0.008;
        let role; const o = occAt(px, pz), w = waterAt(px, pz);
        if ((o & (OCC_WATER | OCC_ROAD | OCC_RAIL | OCC_BUILD | OCC_FIELD)) || w === 1 || w === 2) continue;   // nothing grows on what is used
        if (o & OCC_HEDGE) { if (a > 0.55) continue; role = b < 0.6 ? 3 : c < 0.5 ? 0 : 1; }       // hedgerows between the fields
        else if (o & OCC_YARD) { if (a > 0.06 || LAYOUT.outposts.concat(LAYOUT.sites).some(q => Math.abs(q.x - px) < 45 && Math.abs(q.z - pz) < 45)) continue; role = b < 0.5 ? 3 : 0; }                    // a garden tree now and then (none in an outpost)
        else if (a < f * 0.94) role = MAP.sample(MAP.conifer, px, pz) > 0.5 ? (b < 0.85 ? 2 : c < 0.5 ? 0 : 1) : (b < 0.06 ? 2 : c < 0.5 ? 0 : 1);
        else if (f > 0.03 && f < 0.9 && a < 0.22 + f * 0.5) role = 3;                     // bushes at the forest's edge
        else if (a > 1 - open) role = b < 0.45 ? 3 : b < 0.72 ? 0 : b < 0.94 ? 1 : 2;     // a lone tree or bush in the open
        else continue;
        const cx = clamp(Math.floor((px + MAP_HALF) / CHUNK_M), 0, CHUNK_N - 1), cz = clamp(Math.floor((pz + MAP_HALF) / CHUNK_M), 0, CHUNK_N - 1);
        buckets[(cz * CHUNK_N + cx) * N + role].push(px, pz, d, e); n++;
      }
      if (Math.round((z + MAP_HALF - SP / 2) / SP) % 16 === 15) yield;   // (every 16 rows; the rows lie at z = 5 mod 6, so a test on z itself never held)
    }
    this.trees = n;
    for (let c = 0; c < buckets.length; c++) {
      const list = buckets[c]; if (!list.length) continue;
      const K = kinds[VEG_ROLES[c % N]], count = list.length / 4, view = src => { const g = new THREE.BufferGeometry(); for (const k in src.attributes) g.setAttribute(k, src.attributes[k]); return g; };
      const geos = K.lo ? [view(K.geo), view(K.lo)] : null, inst = new THREE.InstancedMesh(geos ? geos[this.lo ? 1 : 0] : view(K.geo), K.mat, count); inst.userData.geos = geos;
      let lo = 1e9, hi = -1e9, sx = 0, sz = 0;
      for (let i = 0; i < count; i++) {
        const px = list[i * 4], pz = list[i * 4 + 1], d = list[i * 4 + 2], e = list[i * 4 + 3], y = groundH(px, pz), s = lerp(K.size[0], K.size[1], d);
        lo = Math.min(lo, y); hi = Math.max(hi, y); sx += px / count; sz += pz / count;
        _tq.setFromAxisAngle(_tup, e * TAU * 7); _ts.set(s, s * lerp(0.88, 1.15, e), s);
        inst.setMatrixAt(i, _tm.compose(_tp.set(px, y - 0.1, pz), _tq, _ts)); inst.setColorAt(i, _tc.setHex(K.tint[Math.floor(e * 977) % K.tint.length]));
      }
      let r = 0; for (let i = 0; i < count; i++) r = Math.max(r, Math.hypot(list[i * 4] - sx, list[i * 4 + 1] - sz));
      inst.boundingSphere = new THREE.Sphere(new V3(sx, (lo + hi) / 2 + 6, sz), Math.hypot(r + 9, (hi - lo) / 2 + 12));
      inst.castShadow = true; inst.receiveShadow = true; inst.instanceColor.needsUpdate = true;
      if (K.mat.side === THREE.DoubleSide) inst.customDepthMaterial = FIR_DEPTH;
      if (K.mat === CROWN_MAT) inst.customDepthMaterial = CROWN_DEPTH;   // (two-sided firs: a depth material of their own, compiled with the rest at the start; the shared one only switches its program in some orders)
      if (K.mat === BARE_MAT) inst.customDepthMaterial = BARE_DEPTH;     // (every tree's shadow sways with it)
      scene.add(inst); this.veg.push(inst);
      if (c % 64 === 0) yield;
    }
  },
  clearVeg() {
    for (const v of this.veg) { scene.remove(v); if (v.userData.geos) v.userData.geos.forEach(g => g.dispose()); else v.geometry.dispose(); v.dispose(); }
    this.veg = [];
    if (this.kinds) for (const k in this.kinds) { this.kinds[k].geo.dispose(); if (this.kinds[k].lo) this.kinds[k].lo.dispose(); }
    this.kinds = null;
  },
  /* the crowns' detail by how many pixels a metre takes in the frame (updateCamera): the clumps (hi) close in, one blob (lo) zoomed
     out, where a crown is a few pixels; only the instanced meshes' geometry is swapped (no recompile) */
  lod(pxPerM) {
    const lo = this.lo ? pxPerM < CROWN_LOD[1] : pxPerM < CROWN_LOD[0]; if (lo === this.lo) return;
    this.lo = lo; for (const v of this.veg) if (v.userData.geos) v.geometry = v.userData.geos[lo ? 1 : 0];
  },
  /* a new season (the month turned, or the setting): palette at once, the shapes rebuilt in one go */
  changeSeason(season) { this.setSeason(season); for (const _ of this.buildVeg(season)); LAMPS.bake(); }
};
