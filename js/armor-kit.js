'use strict';
/* ===== Parts to build vehicles from. Facing +x, wheels on y = 0, in model units (× ARMOR_SCALE = metres) =====
   A model is a tree of named nodes (node(), modelDone: js/models.js): its builder hangs its parts on the root ('running', 'hull',
   'cab', 'bed', 'engine', 'turret' → 'gun'…) and fills each from the parts here, so it reads as a list of what is on the vehicle and
   where. Each part takes its colours from a palette (armorPal made from the paint, or a model's own: paintOf) and its sizes as named
   options, so a number says what it is. Hot parts: the hull a little over the ground, the running gear warm, the engine deck and the
   exhausts hot. */
const ARMOR_SCALE = 3;

/* a colour × k (darker under 1, lighter over) */
const tint = (hex, k) => { const ch = s => Math.min(255, Math.round((hex >> s & 255) * k)); return ch(16) << 16 | ch(8) << 8 | ch(0); };
/* a vehicle's colours from its paint: C the hull, C2 darker panels, C3 lighter (lids, armour blocks), E the engine deck (hot),
   X grilles and exhausts (hotter), D dark steel (guns, tracks), W the hubs and road wheels, K rubber, G glass, L a lamp's glass,
   N canvas, J a jerrycan's green. o: heat (the hull's), hub, canvas */
function armorPal(paint, o) {
  o = o || {}; const h = o.heat || 0.17;
  return { C: HOT(paint, h), C2: HOT(tint(paint, 0.86), h), C3: HOT(tint(paint, 1.12), h), E: HOT(tint(paint, 0.8), 0.5), X: HOT(0x1e1f1e, 0.72),
    D: HOT(0x26292a, 0.26), W: HOT(o.hub || 0x3a3e33, 0.3), K: HOT(0x1d1e1c, 0.24), G: HOT(0x18222c, 0.1), L: HOT(0xa8a898, 0.2),
    N: HOT(o.canvas || 0x5d5940, 0.12), J: HOT(0x4e5a3a, 0.15) };
}
/* a model's own palette: { key: [colour, heat] } → { key: HOT material } */
function paintOf(spec) { const P = {}; for (const k in spec) P[k] = HOT(spec[k][0], spec[k][1]); return P; }
/* the same part on the port (-1) and the starboard (+1) side */
const bothSides = f => { f(-1); f(1); };

/* ---- the nodes every vehicle has ---- */
/* the turret: a dynamic node (turned at its target: js/units.js) at (x, y, z) on the hull */
function turretGroup(g, x, y, z) { return node(g, 'turret', x, y, z || 0, true); }
/* the engine: a static node, its deck's middle kept as root.userData.engine (the smoke of a damaged vehicle rises there: js/damage.js) */
function engineNode(g, x, y, z) { mark(g, 'engine', x, y, z || 0); return node(g, 'engine'); }

/* ---- primitives along x ---- */
/* a tube along +x from x0 (radius r0) to x1 (r1) at (y, z) */
function tube(g, x0, x1, r0, r1, c, y, z, seg) { const m = cyl(g, r1, r0, x1 - x0, seg || 8, c, (x0 + x1) / 2, y || 0, z || 0); m.rotation.z = -Math.PI / 2; return m; }
/* a wheel facing the side (its axle along z) */
const wheel = (g, x, y, z, r, w, c) => { const m = cyl(g, r, r, w, 8, c, x, y, z); m.rotation.x = Math.PI / 2; return m; };

/* ---- the hull ---- */
/* a slab: len along x, h high, w wide, its middle at (x, y, z); top: the top face's scale [along, across] (sloped walls), shift: the
   top face moved along x */
function slab(p, c, o) { return taper(p, o.len, o.h, o.w, c, o.x || 0, o.y, o.z || 0, o.top ? o.top[0] : 1, o.top ? o.top[1] : 1, o.shift || 0); }
/* a wedge from x0 (its tall end) to x1 (its edge), y0 to y1: a glacis sloping down to the bow (down: under the hull, the nose's
   lower plate sloping up to it); wTop: its width at the top */
function wedge(p, c, o) {
  const len = Math.abs(o.x1 - o.x0), sx = Math.sign(o.x0 - o.x1) * len * 0.49;
  const m = taper(p, len, o.y1 - o.y0, o.w, c, (o.x0 + o.x1) / 2, (o.y0 + o.y1) / 2, o.z || 0, 0.02, (o.wTop || o.w) / o.w, sx);
  if (o.down) m.rotation.x = Math.PI;
  return m;
}
/* a half-round roof along x (a truck's tent, a turret's back): len long, w wide, rising h over its base at y */
function arch(p, c, o) {
  const g = new THREE.CylinderGeometry(0.5, 0.5, o.len, o.seg || 10, 1, false, 0, Math.PI); g.rotateZ(Math.PI / 2);   // (the round half up, along x)
  const m = shade(new THREE.Mesh(g, mm(c))); m.scale.set(1, o.h * 2, o.w); m.position.set(o.x || 0, o.y, o.z || 0); p.add(m); return m;
}

/* ---- the running gear ---- */
/* a tracked vehicle's: the track's lower and upper runs, n road wheels, the sprocket and the idler raised at the ends */
function tracks(g, L, z, w, D, W, n, r) {
  const step = (L - 4 * r) / (n - 1);
  for (const s of [-1, 1]) {
    box(g, L, 0.06, w, D, 0, 0.03, s * z); box(g, L - 2.4 * r, 0.04, w, D, 0, 2 * r + 0.06, s * z);
    for (let i = 0; i < n; i++) wheel(g, -L / 2 + 2 * r + i * step, r + 0.02, s * z, r, w * 0.8, W);
    wheel(g, L / 2 - r * 0.7, r * 1.45, s * z, r * 0.85, w * 0.9, D); wheel(g, -L / 2 + r * 0.7, r * 1.45, s * z, r * 0.9, w * 0.9, D);
  }
}
/* road wheels of a wheeled vehicle: a tyre either side at each x, a hub on its outer face (the allies' build; axles: the enemy's) */
function tyres(g, xs, z, r, w, P) { for (const x of xs) for (const s of [-1, 1]) { wheel(g, x, r, s * z, r, w, P.K); wheel(g, x, r, s * (z + w / 2), r * 0.42, 0.02, P.W); } }
/* tyres on axles: at each x one either side at ±z (r, w wide), a hub on each; seg: the tyre's sides */
function axles(p, P, o) {
  for (const x of o.xs) bothSides(s => {
    const t = cyl(p, o.r, o.r, o.w, o.seg || 10, P.K, x, o.r, s * o.z); t.rotation.x = Math.PI / 2;
    const hb = cyl(p, o.r * 0.5, o.r * 0.5, 0.012, 8, P.W, x, o.r, s * (o.z + o.w / 2 + 0.004)); hb.rotation.x = Math.PI / 2;
  });
}

/* ---- small parts ---- */
/* a whip antenna, leaning back */
function antenna(g, x, y, z, h, D) { strut(g, new V3(x, y, z), new V3(x - 0.05, y + h, z), 0.006, D); }
/* a hatch: a low disc with vision blocks round its front */
function cupola(g, x, y, z, r, P, blocks) {
  cyl(g, r, r * 1.08, 0.05, 10, P.C2, x, y + 0.025, z);
  for (let i = 0; i < (blocks || 0); i++) { const a = (i - (blocks - 1) / 2) * 0.6; box(g, 0.03, 0.03, 0.05, P.G, x + Math.cos(a) * r, y + 0.05, z + Math.sin(a) * r).rotation.y = -a; }
}
/* smoke grenade launchers: a row of short tubes either side, tilted outward and up; each tube's mouth kept in the turret's
   userData.smokers as [x, y, z, side] (js/smoke.js fires them; t: the turret, or the hull if it has none) */
function smokers(t, x0, dx, n, y, z, D) {
  const L = t.userData.smokers || (t.userData.smokers = []);
  for (const s of [-1, 1]) for (let i = 0; i < n; i++) { cyl(t, 0.024, 0.024, 0.08, 6, D, x0 + i * dx, y, s * z).rotation.x = s * 0.65; L.push([x0 + i * dx, y + 0.03, s * (z + 0.03), s]); }
}
/* slat armour: a cage of thin bars between two rails, from x0 to x1 at z, from y0 to y1 (rails along x) */
function slats(g, x0, x1, y0, y1, z, P) {
  const L = x1 - x0, n = Math.round(L / 0.085);
  for (const y of [y0, y1]) box(g, L, 0.02, 0.02, P.D, (x0 + x1) / 2, y, z);
  for (let i = 0; i <= n; i++) box(g, 0.012, y1 - y0, 0.012, P.D, x0 + i * L / n, (y0 + y1) / 2, z);
}
/* the same across the rear, at x from z0 to z1 */
function slatsAcross(g, x, z0, z1, y0, y1, P) {
  const L = z1 - z0, n = Math.round(L / 0.085);
  for (const y of [y0, y1]) box(g, 0.02, 0.02, L, P.D, x, y, (z0 + z1) / 2);
  for (let i = 0; i <= n; i++) box(g, 0.012, y1 - y0, 0.012, P.D, x, (y0 + y1) / 2, z0 + i * L / n);
}
/* a pair of lamps either side at ±z, facing +x (or -x: back) */
function lampPair(p, c, o) { bothSides(s => box(p, 0.02, o.s || 0.045, (o.s || 0.045) * 1.4, c, o.x, o.y, s * o.z)); }
/* an engine deck with n grille slats across it */
function grilles(p, P, o) {
  box(p, o.len, 0.025, o.w, P.E, o.x, o.y, o.z || 0);
  for (let i = 0; i < o.n; i++) box(p, o.len / (o.n * 2), 0.015, o.w * 0.82, P.X, o.x - o.len / 2 + (i + 0.5) * o.len / o.n, o.y + 0.018, o.z || 0);
}
/* a round hatch: r, its lid's colour */
function hatch(p, c, x, y, z, r) { return cyl(p, r, r * 1.05, 0.025, 10, c, x, y, z); }
/* a gun's barrel along +x from x0 to x1 (radius r) at height y: evac [middle, len, r] a fume extractor, sleeve [x0, x1, r] a
   thicker breech end, brake [len, r] a muzzle brake (or flash hider) at the muzzle; seg: its sides */
function barrel(p, c, o) {
  const z = o.z || 0, n = o.seg || 8;
  tube(p, o.x0, o.x1, o.r, o.r * 0.9, c, o.y, z, n);
  if (o.sleeve) tube(p, o.sleeve[0], o.sleeve[1], o.sleeve[2], o.sleeve[2], c, o.y, z, n);
  if (o.evac) tube(p, o.evac[0] - o.evac[1] / 2, o.evac[0] + o.evac[1] / 2, o.evac[2], o.evac[2], c, o.y, z, n);
  if (o.brake) tube(p, o.x1 - o.brake[0], o.x1 + 0.005, o.brake[1], o.brake[1], c, o.y, z, n);
}
/* stowage: a box with its lid a shade lighter */
function stowBox(p, P, x, y, z, len, h, w) { box(p, len, h, w, P.C2, x, y, z); box(p, len + 0.01, 0.012, w + 0.01, P.C3, x, y + h / 2, z); }
/* a jerrycan standing (its long side along x) */
function jerrycan(p, P, x, y, z) { box(p, 0.1, 0.15, 0.055, P.J, x, y + 0.075, z); box(p, 0.03, 0.02, 0.02, P.D, x + 0.02, y + 0.16, z); }
/* a spare wheel: its axle along `axis` ('y': lying flat, 'x': facing fore and aft, 'z': facing the side) */
function spareWheel(p, P, x, y, z, r, axis) {
  const t = cyl(p, r, r, r * 0.55, 10, P.K, x, y, z), h = cyl(p, r * 0.5, r * 0.5, r * 0.58, 8, P.W, x, y, z);
  for (const m of [t, h]) if (axis === 'x') m.rotation.z = Math.PI / 2; else if (axis === 'z') m.rotation.x = Math.PI / 2;
  return t;
}

/* ---- a truck's or a car's cab ---- */
/* the hood from xHood (its front) back to x0, the cab from x0 to x1 (the cab's back), w wide; floor: the hood's and the cab's
   bottom, hoodTop / roof: their tops; rake: how far the windscreen leans back; civil: a car's bright lamps and chrome */
function truckCab(p, P, o) {
  const { xHood, x0, x1, w, floor, hoodTop, roof } = o, rake = o.rake || 0.06, cl = x0 - x1, hl = xHood - x0;
  slab(p, P.E, { len: hl, h: hoodTop - floor, w: w * 0.96, x: (xHood + x0) / 2, y: (hoodTop + floor) / 2, top: [1, o.hoodTaper || 0.92] });   // the hood (hot: the engine under it)
  box(p, 0.02, (hoodTop - floor) * 0.7, w * 0.7, P.D, xHood + 0.01, floor + (hoodTop - floor) * 0.45, 0);                                 // the grille
  lampPair(p, o.civil ? P.L : P.G, { x: xHood + 0.015, y: floor + (hoodTop - floor) * 0.6, z: w * 0.38 });
  box(p, 0.05, 0.06, w * 1.04, P.D, xHood + 0.03, floor - 0.01, 0);                                                                       // the bumper
  const belt = hoodTop + 0.02, glass = roof - belt;
  slab(p, P.C, { len: cl, h: belt - floor, w, x: (x0 + x1) / 2, y: (belt + floor) / 2 });                                               // the cab's lower half
  slab(p, P.C, { len: cl, h: glass, w: w * 0.98, x: (x0 + x1) / 2 - rake / 2, y: belt + glass / 2, top: [1 - rake / cl, 0.94], shift: -rake / 2 });   // its glasshouse
  box(p, 0.012, glass * 0.82 / Math.cos(Math.atan2(rake, glass)), w * 0.84, P.G, x0 - rake * 0.5 + 0.006, belt + glass * 0.47, 0).rotation.z = Math.atan2(rake, glass);   // the windscreen, leaning back
  bothSides(s => {
    box(p, cl * 0.62, glass * 0.66, 0.01, P.G, (x0 + x1) / 2 - rake * 0.3, belt + glass * 0.45, s * (w / 2 - 0.002));                   // the side windows
    box(p, 0.02, 0.05, 0.04, P.D, x0 - 0.02, belt + 0.03, s * (w / 2 + 0.03));                                                            // the mirrors
    box(p, 0.012, 0.012, cl * 0.25, P.D, x0 - cl * 0.55, belt - 0.03, s * (w / 2 + 0.004)).rotation.y = Math.PI / 2;                     // the door handles
  });
  box(p, 0.01, glass * 0.5, w * 0.6, P.G, x1 - 0.004, belt + glass * 0.5, 0);                                                            // the back window
}

/* ---- guns and launchers ---- */
/* a machine gun on a pintle: a dynamic node 'mg' (js/units.js raises it at the aircraft when its crew fires at it), the barrel
   along +x, the muzzle at userData.muzzle; shield: a gun shield round it */
function mgGun(p, x, y, z, D, C, shield) {
  cyl(p, 0.014, 0.014, 0.1, 5, D, x, y - 0.06, z);
  const m = node(p, 'mg', x, y, z, true);
  box(m, 0.17, 0.05, 0.045, D, 0.02, 0, 0); tube(m, 0.1, 0.44, 0.013, 0.011, D, 0.008, 0, 5); tube(m, 0.4, 0.45, 0.018, 0.018, D, 0.008, 0, 5);
  box(m, 0.07, 0.06, 0.05, C, -0.01, -0.025, -0.055); box(m, 0.07, 0.015, 0.015, D, -0.1, -0.01, 0);
  if (shield) { box(m, 0.015, 0.15, 0.24, C, 0.1, 0.03, 0); for (const s of [-1, 1]) box(m, 0.08, 0.13, 0.012, C, 0.065, 0.03, s * 0.12).rotation.y = s * 0.5; }
  m.userData.muzzle = 0.45; return m;
}
/* a ZU-23-2 twin 23 mm cannon: a base plate and uprights (on p, which traverses: a turret group), the cradle with both barrels
   (a dynamic node `name`, 'mg' by default: js/units.js raises it at the aircraft), the ammunition boxes either side, two seats */
function zu23(p, P, o) {
  const { x, y, z = 0 } = o;
  cyl(p, 0.15, 0.17, 0.03, 10, P.C2, x, y + 0.015, z);
  bothSides(s => { box(p, 0.16, 0.16, 0.02, P.C2, x, y + 0.1, z + s * 0.1); box(p, 0.08, 0.02, 0.07, P.D, x - 0.17, y + 0.1, z + s * 0.08); box(p, 0.02, 0.07, 0.07, P.D, x - 0.2, y + 0.135, z + s * 0.08); });   // uprights, seats and their backs
  const m = node(p, o.name || 'mg', x, y + 0.17, z, true);
  bothSides(s => {
    box(m, 0.3, 0.06, 0.05, P.D, 0.0, 0, s * 0.04);                                                         // the receiver
    barrel(m, P.D, { x0: 0.15, x1: 0.78, r: 0.011, y: 0.01, z: s * 0.04, seg: 6, brake: [0.07, 0.019], sleeve: [0.15, 0.32, 0.016] });
    box(m, 0.13, 0.09, 0.05, P.C, -0.02, 0.02, s * 0.095);                                                  // ammunition box
  });
  box(m, 0.05, 0.05, 0.04, P.D, -0.05, 0.07, 0.0); box(m, 0.01, 0.03, 0.03, P.G, -0.02, 0.08, 0);      // the sight
  m.userData.muzzle = 0.78; m.userData.barrels = [[0.01, -0.04], [0.01, 0.04]]; return m;
}
/* an SPG-9 recoilless gun on its tripod: the tube along +x from its venturi to the muzzle, the sight on the left */
function spg9(p, P, o) {
  const { x, y, z = 0 } = o, g = node(p, o.name || 'spg', x, y, z, true);
  for (const a of [0.5, 2.6, 4.2]) strut(p, new V3(x, y - 0.03, z), new V3(x + Math.cos(a) * 0.16, y - 0.22, z + Math.sin(a) * 0.16), 0.008, P.D);   // the tripod
  barrel(g, P.C, { x0: -0.32, x1: 0.38, r: 0.026, y: 0, seg: 8 });
  tube(g, -0.42, -0.32, 0.04, 0.026, P.D, 0, 0, 8);                                                        // the venturi, flared at the back
  box(g, 0.06, 0.05, 0.03, P.D, 0.02, 0.03, -0.045); box(g, 0.01, 0.02, 0.02, P.G, 0.052, 0.04, -0.045);   // the sight
  box(g, 0.12, 0.03, 0.03, P.D, -0.06, -0.035, 0);                                                         // the trigger housing
  g.userData.muzzle = 0.38; return g;
}
/* a mortar: the base plate, the tube leaning `tilt` back from upright (its mouth towards +x), the bipod */
function mortarTube(p, P, o) {
  const { x, y, z = 0, len = 0.5, tilt = 0.6 } = o;
  cyl(p, 0.08, 0.09, 0.02, 8, P.D, x, y + 0.01, z);
  const g = node(p, o.name || 'mortar', x, y + 0.02, z, true); g.rotation.z = -tilt;
  cyl(g, 0.022, 0.022, len, 8, P.C2, 0, len / 2, 0); cyl(g, 0.028, 0.028, 0.03, 8, P.D, 0, len - 0.015, 0);
  const top = new V3(x + Math.sin(tilt) * len * 0.7, y + Math.cos(tilt) * len * 0.7, z);
  bothSides(s => strut(p, top, new V3(top.x + 0.04, y, z + s * 0.12), 0.007, P.D));                       // the bipod
  return g;
}
/* a remote weapon station: a low armoured box with its sight and a machine gun, a dynamic node 'mg' (raised at the aircraft) */
function rws(p, P, o) {
  const { x, y, z = 0 } = o;
  cyl(p, 0.06, 0.07, 0.04, 8, P.C2, x, y + 0.02, z);
  const m = node(p, 'mg', x, y + 0.08, z, true);
  box(m, 0.16, 0.07, 0.1, P.C2, -0.01, 0, 0); box(m, 0.05, 0.05, 0.05, P.C, 0.02, 0.055, -0.03); box(m, 0.01, 0.03, 0.035, P.G, 0.046, 0.058, -0.03);
  barrel(m, P.D, { x0: 0.06, x1: 0.36, r: 0.01, y: 0, z: 0.03, seg: 5, brake: [0.04, 0.016] });
  m.userData.muzzle = 0.36; return m;
}
/* an anti-tank missile in its launch tube on a cradle (a turret's roof): len long, r its radius */
function atgmTube(p, P, o) {
  const { x, y, z = 0, len = 0.4, r = 0.03 } = o;
  box(p, 0.04, 0.05, 0.03, P.D, x, y + 0.025, z);
  tube(p, x - len * 0.45, x + len * 0.55, r, r, P.C3, y + 0.05 + r, z, 8); tube(p, x + len * 0.5, x + len * 0.56, r * 1.15, r * 1.15, P.D, y + 0.05 + r, z, 8);
}
/* a radar dish on a mast, a dynamic node 'radar' (r: the dish's radius) */
function radarDish(p, P, o) {
  const { x, y, z = 0, r = 0.2, mast = 0.12 } = o;
  cyl(p, 0.02, 0.025, mast, 6, P.D, x, y + mast / 2, z);
  const d = node(p, 'radar', x, y + mast, z, true);
  const dish = cyl(d, r, r * 0.92, 0.03, 14, P.C3, 0.03, r * 0.85, 0); dish.rotation.z = Math.PI / 2 - 0.25;
  box(d, 0.06, 0.04, 0.04, P.D, 0.0, r * 0.2, 0); strut(d, new V3(0.06, r * 0.85, 0), new V3(0.18, r * 0.95, 0), 0.006, P.D);   // its mount, the feed
  return d;
}
