'use strict';
/* ===== Low-poly model helpers, seasonal shared materials (every material goes through sensorMat: js/sensor.js) ===== */
const MAT_CACHE = {};
function M(color, o) {
  const k = color + '|' + (o ? JSON.stringify(o) : '');
  if (!MAT_CACHE[k]) {
    MAT_CACHE[k] = sensorMat(new THREE.MeshPhongMaterial(Object.assign({ color: color, flatShading: true, shininess: 8, specular: 0x151515 }, o || {})));
    MAT_CACHE[k].userData.shared = true;   // cached: never disposed with a model
    if (!o) MAT_CACHE[k].userData.plain = true;   // just a colour: mergeStatic may bake it into vertex colours (PLAIN_MAT)
  }
  return MAT_CACHE[k];
}
/* a plain colour with a heat: bright on the thermal sensor (bakes into aHeat when mergeStatic takes it into PLAIN_MAT) */
function HOT(color, h) {
  const k = 'H' + color + '|' + h;
  if (!MAT_CACHE[k]) { const m = sensorMat(new THREE.MeshPhongMaterial({ color, flatShading: true, shininess: 8, specular: 0x151515 }), h); m.userData.shared = true; m.userData.plain = true; MAT_CACHE[k] = m; }
  return MAT_CACHE[k];
}
/* every plain M(colour) at once: the colour comes from the vertices (mergeStatic) */
const PLAIN_MAT = sensorMat(new THREE.MeshPhongMaterial({ vertexColors: true, flatShading: true, shininess: 8, specular: 0x151515 })); PLAIN_MAT.userData.shared = true;
/* Free a removed model's GPU resources (cached materials and the sprite geometry all sprites share are kept) */
function disposeTree(root) {
  root.traverse(o => {
    if (o.geometry && !o.isSprite) o.geometry.dispose();
    if (o.material && !o.material.userData.shared) o.material.dispose();
  });
}
/* Static meshes that share a material are merged into one mesh per material — and all those with a plain M(colour) into
   one mesh in PLAIN_MAT, their colours baked into the vertices: far fewer draw calls in both the shadow and the main
   pass. `dynamic` nodes (moving or toggled parts) stay separate; the static meshes inside each of them are merged the
   same way. (A material may be swapped on a merged mesh later: one without vertexColors ignores the baked colours.) */
const _mInv = new THREE.Matrix4(), _mRel = new THREE.Matrix4();
function concatF32(arrs) { let n = 0; for (const a of arrs) n += a.length; const out = new Float32Array(n); let o = 0; for (const a of arrs) { out.set(a, o); o += a.length; } return out; }
function mergeStatic(root, dynamic) {
  const skip = new Set(dynamic.filter(Boolean)), nested = [], groups = new Map();
  root.updateMatrixWorld(true); _mInv.copy(root.matrixWorld).invert();
  (function walk(o) {
    for (const c of o.children) {
      if (skip.has(c)) { nested.push(c); continue; }
      const mt = c.material;
      if (c.isMesh && !c.children.length && mt && !Array.isArray(mt) && !mt.transparent && !mt.map && c.geometry.attributes.normal) {
        const key = (mt.userData.plain ? 'plain' : mt.uuid) + '|' + c.castShadow + '|' + c.receiveShadow;
        (groups.get(key) || groups.set(key, []).get(key)).push(c);
      }
      walk(c);
    }
  })(root);
  for (const list of groups.values()) {
    if (list.length < 2) continue;
    const vc = list.some(m => m.material !== list[0].material), pos = [], nor = [], col = [], ht = [];   // several colours: baked into the vertices
    for (const m of list) {
      const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
      g.applyMatrix4(_mRel.multiplyMatrices(_mInv, m.matrixWorld));
      pos.push(g.attributes.position.array); nor.push(g.attributes.normal.array);
      if (vc) { const c = m.material.color, n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } col.push(a); ht.push(new Float32Array(n).fill(m.material.userData.heat || 0)); }
      g.dispose(); m.geometry.dispose(); m.removeFromParent();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(concatF32(pos), 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(concatF32(nor), 3));
    if (vc) { geo.setAttribute('color', new THREE.BufferAttribute(concatF32(col), 3)); geo.setAttribute('aHeat', new THREE.BufferAttribute(concatF32(ht), 1)); }
    const mesh = new THREE.Mesh(geo, vc ? PLAIN_MAT : list[0].material);
    mesh.castShadow = list[0].castShadow; mesh.receiveShadow = list[0].receiveShadow;
    root.add(mesh);
  }
  for (const d of nested) mergeStatic(d, dynamic);
}
/* ===== A model is a tree of named nodes =====
   A builder makes the root and hangs its parts on it, each a named node (node()) filled by a part function: 'hull', 'running' (the
   tracks or the wheels), 'cab', 'bed', 'turret' → 'gun', 'fuselage', 'tail'… A node is static (its meshes are merged into the
   model's few meshes) or dynamic (dyn: kept apart, because it moves or the code looks it up by name: 'turret', 'mg', 'radar',
   'pack', 'rotor'…; a dynamic node sits on the root or on another dynamic node, never on a static one that is turned). A static node
   is only a place to build in: modelDone merges the statics and folds the emptied static nodes away, so a clone carries its dynamic
   nodes and nothing more. mark() keeps a point of the model by name in root.userData (where its engine is: js/damage.js). */
function node(p, name, x, y, z, dyn) { const g = new THREE.Group(); g.name = name; g.position.set(x || 0, y || 0, z || 0); if (!dyn) g.userData.part = true; p.add(g); return g; }
function mark(root, name, x, y, z) { root.userData[name] = [x, y, z]; }
function modelDone(g) {
  const dyn = []; g.traverse(o => { if (o !== g && o.name && !o.userData.part) dyn.push(o); });
  mergeStatic(g, dyn);
  (function fold(o) {   // (a static node's leftovers, an unmerged mesh or a dynamic node, go up to its parent where they stood)
    for (const c of o.children.slice()) {
      fold(c);
      if (!c.userData.part) continue;
      c.updateMatrix(); for (const k of c.children.slice()) { k.applyMatrix4(c.matrix); o.add(k); }
      o.remove(c);
    }
  })(g);
  return g;
}
const mm = c => (c && c.isMaterial) ? c : M(c);
function shade(m, cast) { m.castShadow = cast !== false; m.receiveShadow = true; return m; }
function box(p, w, h, d, c, x, y, z) { const m = shade(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mm(c))); m.position.set(x, y, z); p.add(m); return m; }
function cyl(p, rt, rb, h, seg, c, x, y, z) { const m = shade(new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mm(c))); m.position.set(x, y, z); p.add(m); return m; }
/* Box whose top face is scaled (tx, tz) and shifted (sx) — sloped walls */
function taper(p, w, h, d, c, x, y, z, tx, tz, sx) {
  const g = new THREE.BoxGeometry(w, h, d), pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) if (pos.getY(i) > 0) { pos.setX(i, pos.getX(i) * tx + (sx || 0)); pos.setZ(i, pos.getZ(i) * tz); }
  g.computeVertexNormals();
  const m = shade(new THREE.Mesh(g, mm(c))); m.position.set(x, y, z); p.add(m); return m;
}
/* Prism from an XZ outline ([[x,z],...]) from y0 with height h */
function prism(p, pts, y0, h, c) {
  const s = new THREE.Shape();
  pts.forEach((q, i) => i ? s.lineTo(q[0], -q[1]) : s.moveTo(q[0], -q[1]));
  const g = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false });
  g.rotateX(-Math.PI / 2); g.translate(0, y0, 0);
  const m = shade(new THREE.Mesh(g, mm(c))); p.add(m); return m;
}
/* Pole between two points */
function strut(p, a, b, r, c) {
  const d = new V3().subVectors(b, a), L = d.length();
  const m = shade(new THREE.Mesh(new THREE.CylinderGeometry(r, r, L, 4), mm(c)));
  m.position.copy(a).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(new V3(0, 1, 0), d.normalize()); p.add(m); return m;
}
function windowMat() { return sensorMat(new THREE.MeshPhongMaterial({ color: 0x14202c, emissive: 0x000000, shininess: 70, specular: 0x7090b0, flatShading: true })); }

/* ===== Seasonal shared materials: roofs turn white in winter (seasonMats, called by TERRAIN.build) ===== */
function sharedMat(color, o) { const m = sensorMat(new THREE.MeshPhongMaterial(Object.assign({ color, flatShading: true, shininess: 6, specular: 0x111111 }, o || {}))); m.userData.shared = true; return m; }
const ROOF_MAT = sharedMat(0x5d636a);
/* pitched roofs of the houses: their own colour, snow-covered in winter */
const HOUSE_ROOFS = [0x5a3a30, 0x3c4048, 0x6a5a48, 0x2e3a4a, 0x7a4a34, 0x4a4a42].map(c => { const m = sharedMat(c); m.userData.base = c; return m; });
function seasonMats(season) {
  ROOF_MAT.color.setHex(SEASONS[season].roof);
  for (const m of HOUSE_ROOFS) m.color.setHex(season === 'winter' ? 0xe6ecf2 : m.userData.base);
  if (typeof LIVERY !== 'undefined') LIVERY.season(season);   // the vehicles' mud and dust (js/livery.js)
}
