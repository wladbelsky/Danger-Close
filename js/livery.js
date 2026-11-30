'use strict';
/* ===== Liveries: every vehicle a little different, camouflaged and dirty (a shader on its paint; no geometry) =====
   A model's prototype gets its model-space position baked into its geometry (aMp, model units: LIVERY.bake from unitModel), so
   the pattern sticks to the hull and turns with the turret. Each model has a pool of up to LIVERY.pool liveries, made the first
   time they are drawn: a set of clones of its plain materials (HOT / M colours and the merged PLAIN_MAT) with uniforms of their
   own — the paint's tint and fading, a camouflage of blotches (one or two colours over the paint, as multipliers, so the parts'
   own shades stay), mud splashed up its lower part, dust (snow in winter) on what faces up, grime streaks down its sides. One
   program for all of them ('livery'), compiled under the splash (LIVERY.warm). What is paint is told by its brightness: dark
   steel, rubber and glass stay as they are. The season's mud and dust colours are shared (LIVERY.season, from seasonMats).
   Its own random stream (LIVERY_RNG): a livery shifts no scenario. */
const LIVERY_RNG = mulberry32(0x11e7);
const LIV_U = { uMud: { value: new THREE.Color() }, uDust: { value: new THREE.Color() }, uSeasonK: { value: new THREE.Vector2(1, 1) } };
/* by season: mud and dust colours (sRGB), how much of each */
const LIV_SEASON = {
  summer: { mud: 0x7a6a4e, dust: 0xa39572, k: [0.7, 1.0] },
  spring: { mud: 0x4b3d2b, dust: 0x8a7c5e, k: [1.0, 0.6] },
  autumn: { mud: 0x45382a, dust: 0x86765c, k: [1.1, 0.6] },
  winter: { mud: 0x5c5850, dust: 0xe6ebf0, k: [0.75, 1.1] }
};
/* the looks a side's vehicles are drawn from (w: weight): tint [r, g, b] on the paint, camo multipliers c1 / c2 (null: none) */
const LIV_STYLES = {
  enemy: [
    { w: 2, tint: [1, 1, 1] },                                                       // the olive, plain
    { w: 1, tint: [1.18, 1.08, 0.88] },                                              // a khaki-er green
    { w: 2, tint: [1, 1, 1], c1: [0.34, 0.34, 0.32] },                               // olive and black
    { w: 3, tint: [1, 1, 1], c1: [0.34, 0.34, 0.32], c2: [2.4, 1.95, 1.8] },         // three tones: olive, black, sand
    { w: 2, tint: [1.02, 1.04, 0.96], c1: [1.35, 0.6, 0.6], c2: [0.34, 0.34, 0.32] } // olive, brown, black
  ],
  ally: [
    { w: 4, tint: [1, 1, 1] },                                                       // the tan, plain
    { w: 2, tint: [1.08, 1.04, 0.96], c1: [0.66, 0.58, 0.47] },                      // tan with brown patches
    { w: 2, tint: [0.36, 0.58, 0.5], c1: [1.4, 0.7, 0.72], c2: [0.3, 0.3, 0.3] }     // woodland: green, brown, black
  ],
  tech: [                                                                            // the technicals: civilian paint, a field-painted one
    { w: 2, tint: [1, 1, 1] }, { w: 2, tint: [2.0, 2.15, 2.5] }, { w: 1, tint: [1.35, 0.52, 0.45] }, { w: 1, tint: [0.6, 0.8, 1.45] },
    { w: 1, tint: [0.55, 0.78, 0.5] }, { w: 1, tint: [1.2, 1.05, 0.78] }, { w: 1, tint: [1.1, 1.05, 0.95], c1: [0.62, 0.56, 0.42] }
  ],
  heli: [{ w: 1, tint: [1, 1, 1] }]
};
const LIV_FS = `
  uniform vec4 uLivA, uLivB, uLivC; uniform vec3 uCamo1, uCamo2, uMud, uDust; uniform vec2 uSeasonK; varying vec3 vMp;
  float lvHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float lvNoise(vec3 x) {
    vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(lvHash(i), lvHash(i + vec3(1, 0, 0)), f.x), mix(lvHash(i + vec3(0, 1, 0)), lvHash(i + vec3(1, 1, 0)), f.x), f.y),
               mix(mix(lvHash(i + vec3(0, 0, 1)), lvHash(i + vec3(1, 0, 1)), f.x), mix(lvHash(i + vec3(0, 1, 1)), lvHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
  }`;
const LIV_APPLY = `{
    vec3 lp = vMp * uLivA.w, sp = lp + uLivB.y;                                   // metres on the model; sp: shifted by the livery
    vec3 col = diffuseColor.rgb, lw = vec3(0.2126, 0.7152, 0.0722);
    float paint = smoothstep(0.03, 0.05, dot(col, lw));                          // paint, not dark steel, rubber or glass
    vec3 pc = col * uLivA.rgb; pc = mix(pc, vec3(dot(pc, lw)) * 1.1, uLivC.w);    // tinted, faded
    if (uLivB.x > 0.5) {                                                          // camouflage: blotches with a crisp, antialiased edge
      vec3 q = sp / uLivB.z; float n1 = lvNoise(q) * 0.7 + lvNoise(q * 2.7 + 7.1) * 0.3, w1 = fwidth(n1) + 0.015;
      float b1 = smoothstep(0.56 - w1, 0.56 + w1, n1), b2 = 0.0;
      if (uLivB.x > 1.5) { vec3 r = q * 1.35 + 31.7; float n2 = lvNoise(r) * 0.7 + lvNoise(r * 2.9 + 3.3) * 0.3, w2 = fwidth(n2) + 0.015; b2 = smoothstep(0.6 - w2, 0.6 + w2, n2) * (1.0 - b1); }
      pc *= mix(vec3(1.0), uCamo1, b1) * mix(vec3(1.0), uCamo2, b2);
    }
    col = mix(col, pc, paint);
    vec3 wn = normalize((vec4(normal, 0.0) * viewMatrix).xyz);                   // the face's normal in the world
    float h = lp.y, mh = uLivB.w, splash = lvNoise(sp * vec3(2.2, 3.0, 2.2)) * 0.6 + lvNoise(sp * 7.0) * 0.4;
    float mud = (1.0 - smoothstep(mh * 0.35, mh, h + (lvNoise(sp * 0.9) - 0.5) * mh * 0.6)) * smoothstep(0.32, 0.62, splash + (1.0 - h / mh) * 0.35);
    mud *= uLivC.x * uSeasonK.x;                                                  // mud splashed up from the ground
    float dust = smoothstep(0.62, 0.95, wn.y) * uLivC.y * uSeasonK.y * (0.45 + 0.55 * lvNoise(sp * 1.6));   // dust (snow) on what faces up
    float streak = (1.0 - abs(wn.y)) * uLivC.z * smoothstep(0.55, 0.85, lvNoise(vec3(sp.x * 9.0, sp.y * 0.45, sp.z * 9.0)));   // grime run down the sides
    col *= 1.0 - streak * 0.4;
    col = mix(col, uDust, clamp(dust, 0.0, 0.6));
    col = mix(col, uMud * (0.8 + 0.4 * splash), clamp(mud, 0.0, 0.92));
  #ifdef LIV_BURNT
    {                                                                             // a wreck: whole, the paint scorched and under heavy soot
      vec3 bp = sp * 0.75; float n = lvNoise(bp) * 0.55 + lvNoise(bp * 2.7 + 5.0) * 0.3 + lvNoise(bp * 8.0) * 0.15;
      float soot = smoothstep(0.36, 0.6, n + smoothstep(0.2, 0.9, wn.y) * 0.1 + smoothstep(0.5, 2.5, h) * 0.06);   // soft black patches, more on the deck and up high
      float smudge = smoothstep(0.25, 0.47, n) * 0.55;                             // a grey haze of soot round them
      vec3 sc = col * 0.62 * mix(vec3(1.0), vec3(1.15, 0.82, 0.6), smoothstep(0.55, 0.75, lvNoise(bp * 1.9 + 11.0)) * 0.6);   // the paint darkened, browned by the heat in places
      sc = mix(sc, sc * 0.35, smudge);
      col = mix(sc, vec3(0.022, 0.02, 0.019) * (0.8 + 0.4 * lvNoise(bp * 14.0)), soot * 0.95);
    }
  #endif
    diffuseColor.rgb = col;
  }
  #include <lights_phong_fragment>`;

const LIVERY = {
  pool: 8, sets: {}, warmG: null,
  /* a model's prototype: its model-space position on every vertex (model units, as the prototype stands) */
  bake(root) {
    root.updateMatrixWorld(true); const inv = new THREE.Matrix4().copy(root.matrixWorld).invert(), m = new THREE.Matrix4(), v = new V3();
    root.traverse(o => {
      if (!o.isMesh || !o.geometry.attributes.position || o.geometry.attributes.aMp) return;
      const p = o.geometry.attributes.position, a = new Float32Array(p.count * 3); m.multiplyMatrices(inv, o.matrixWorld);
      for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m); a[i * 3] = v.x; a[i * 3 + 1] = v.y; a[i * 3 + 2] = v.z; }
      o.geometry.setAttribute('aMp', new THREE.BufferAttribute(a, 3));
    });
    return root;
  },
  /* a new livery for model id: its uniforms (the materials are cloned when first dressed) */
  make(id) {
    const V = UNIT_VARIANTS[id], R = LIVERY_RNG, heli = V.kind === 'heli', tech = /^tech/.test(id);
    const list = LIV_STYLES[heli ? 'heli' : tech ? 'tech' : V.side]; let r = R() * list.reduce((s, x) => s + x.w, 0), st = list[0];
    for (const x of list) if ((r -= x.w) < 0) { st = x; break; }
    const j = heli ? 0.06 : 0.13, b = 1 + (R() - 0.5) * 2 * j, hue = (R() - 0.5) * (heli ? 0.08 : 0.16);   // each a little lighter or darker, warmer or greener
    const tint = new THREE.Vector4(st.tint[0] * b * (1 + hue), st.tint[1] * b, st.tint[2] * b * (1 - hue), heli ? HELI_SCALE : ARMOR_SCALE);
    const camo = st.c2 ? 2 : st.c1 ? 1 : 0;
    return {
      mats: new Map(),
      u: {
        uLivA: { value: tint },
        uLivB: { value: new THREE.Vector4(camo, R() * 97, rand2(R, 1.2, 2.0), heli ? 1 : rand2(R, 1.1, 1.9)) },   // camo kind, the pattern's shift, its size (m), the mud's height (m)
        uLivC: { value: new THREE.Vector4(heli ? 0 : rand2(R, 0.25, 0.95), rand2(R, heli ? 0.05 : 0.1, heli ? 0.2 : 0.45), rand2(R, 0.1, heli ? 0.4 : 0.7), R() * (tech ? 0.35 : 0.22)) },   // mud, dust, streaks, fading
        uCamo1: { value: new V3().fromArray(st.c1 || [1, 1, 1]) }, uCamo2: { value: new V3().fromArray(st.c2 || [1, 1, 1]) }
      }
    };
  },
  hook(shader, u, burnt) {
    Object.assign(shader.uniforms, u, LIV_U); 
    shader.vertexShader = 'attribute vec3 aMp; varying vec3 vMp;\n' + shader.vertexShader.replace('#include <begin_vertex>', 'vMp = aMp;\n#include <begin_vertex>');
    shader.fragmentShader = (burnt ? '\n#define LIV_BURNT\n' : '') + LIV_FS + shader.fragmentShader.replace('#include <lights_phong_fragment>', LIV_APPLY);
  },
  /* the livery's clone of a material (only plain colours: glass with a shine, lamps, transparent parts stay shared) */
  mat(set, src) {
    let m = set.mats.get(src); if (m) return m;
    m = sensorMat(src.clone()); m.userData.extend = sh => this.hook(sh, set.u); m.customProgramCacheKey = () => 'livery';
    m.userData.liv = { set, src }; set.mats.set(src, m); return m;
  },
  /* its burnt clone for a wreck at cooling stage st (toWreck): the livery under soot, the wreck's heat, shared by every wreck in it */
  burnt(set, src, st) {
    const B = set.burnt || (set.burnt = WRECK_HEAT.map(() => new Map())); let m = B[st].get(src); if (m) return m;
    m = sensorMat(src.clone(), WRECK_HEAT[st]); Object.assign(m.userData, { noBake: true, shared: true, liv: { set, src }, extend: sh => this.hook(sh, set.u, true) });
    m.customProgramCacheKey = () => 'livery-burnt'; B[st].set(src, m); return m;
  },
  /* a clone of model id dressed in one of its liveries (k: which; drawn if not given) */
  dress(o, id, k) {
    if (!CFG.livery) return o;
    const pool = this.sets[id] || (this.sets[id] = []);
    if (k == null) k = Math.floor(LIVERY_RNG() * this.pool);
    while (pool.length <= k) pool.push(this.make(id));
    const set = pool[k];
    o.traverse(c => { if (c.isMesh && c.material && c.material.isMeshPhongMaterial && (c.material === PLAIN_MAT || c.material.userData.plain) && c.geometry.attributes.aMp) c.material = this.mat(set, c.material); });
    o.userData.livery = k; return o;
  },
  /* the season's mud and dust (seasonMats) */
  season(s) { const S = LIV_SEASON[s] || LIV_SEASON.summer; LIV_U.uMud.value.setHex(S.mud); LIV_U.uDust.value.setHex(S.dust); LIV_U.uSeasonK.value.set(S.k[0], S.k[1]); },
  /* one dressed clone of each kind of model hidden in the scene: its programs compiled under the splash (finishInit), then gone */
  warm() { if (!CFG.livery) return; this.warmG = new THREE.Group(); for (const id of ['t90', 'abrams', 'mi24']) this.warmG.add(unitModel(id)); const w = unitModel('btr'); toWreck(w, 0); this.warmG.add(w); this.warmG.visible = false; scene.add(this.warmG); },
  cool() { if (this.warmG) { scene.remove(this.warmG); this.warmG = null; } }
};
function rand2(R, a, b) { return a + R() * (b - a); }
LIVERY.season('summer');
