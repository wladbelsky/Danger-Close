'use strict';
/* ===== The first five vehicles: the enemy's T-90 and BTR, the allies' Abrams, Bradley and Humvee (the others: js/armor-enemy.js,
   js/armor-ally.js). Facing +x, wheels on y = 0, in model units (× ARMOR_SCALE = metres), each a tree of named nodes built from the
   parts in js/armor-kit.js; the wreck's materials at the end. */

/* T-90 — a low hull with a long sloped glacis under ERA, rounded turret with Kontakt-5 wedges, the Shtora's red eyes, a 12.7 mm
   machine gun on the commander's cupola, drums and a log at the back */
const T90_PAINT = { C: [0x4f5638, 0.17], C2: [0x434a30, 0.17], C3: [0x596042, 0.17], D: [0x26292a, 0.26], W: [0x3a3e33, 0.3], E: [0x3a3f2e, 0.5], X: [0x1e1f1e, 0.72], G: [0x18222c, 0.1], R: [0x45201a, 0.1], K: [0x1d1e1c, 0.2] };
function buildT90() {
  const g = new THREE.Group(), P = paintOf(T90_PAINT);
  const h = node(g, 'hull');
  taper(h, 2.2, 0.3, 1.15, P.C, -0.05, 0.4, 0, 0.92, 0.95, -0.04);
  taper(h, 0.5, 0.24, 1.1, P.C, 1.12, 0.39, 0, 0.12, 1, -0.19);                                        // the glacis
  for (let i = 0; i < 5; i++) box(h, 0.32, 0.035, 0.19, P.C3, 1.165, 0.415, -0.42 + i * 0.21).rotation.z = -0.5;   // ERA on it
  cyl(h, 0.09, 0.09, 0.03, 8, P.C2, 0.8, 0.565, 0); box(h, 0.04, 0.03, 0.14, P.G, 0.9, 0.57, 0);       // driver's hatch, periscope
  const r = node(g, 'running');
  tracks(r, 2.4, 0.55, 0.3, P.D, P.W, 6, 0.11);
  bothSides(s => {
    box(r, 2.45, 0.03, 0.36, P.C2, 0.02, 0.36, s * 0.55);                                            // fenders
    box(r, 1.2, 0.14, 0.02, P.K, 0.55, 0.29, s * 0.725); for (let i = 0; i < 4; i++) box(r, 0.25, 0.11, 0.03, P.C3, 0.13 + i * 0.27, 0.3, s * 0.745);   // rubber skirts, ERA on the front of them
    box(h, 0.5, 0.1, 0.2, P.C2, -0.45, 0.42, s * 0.6); box(h, 0.05, 0.05, 0.07, P.G, 1.2, 0.41, s * 0.48);   // stowage boxes, headlights
    const d = cyl(h, 0.11, 0.11, 0.36, 10, P.C2, -1.2, 0.5, s * 0.24); d.rotation.x = Math.PI / 2;   // fuel drums
  });
  const log = cyl(h, 0.055, 0.055, 1.05, 6, HOT(0x3a3226, 0.15), -1.07, 0.66, 0); log.rotation.x = Math.PI / 2;
  const e = engineNode(g, -0.66, 0.56);
  box(e, 0.8, 0.03, 0.85, P.E, -0.66, 0.56, 0); for (let i = 0; i < 4; i++) box(e, 0.07, 0.02, 0.7, P.X, -0.95 + i * 0.18, 0.58, 0);   // engine deck, grilles
  box(e, 0.3, 0.07, 0.06, P.X, -0.45, 0.46, -0.6);                                                    // exhaust
  const t = turretGroup(g, 0.05, 0.55);
  const tu = shade(new THREE.Mesh(new THREE.SphereGeometry(0.55, 12, 6, 0, TAU, 0, Math.PI / 2), P.C)); tu.scale.set(1.1, 0.55, 1); t.add(tu);
  bothSides(s => {
    box(t, 0.42, 0.16, 0.28, P.C3, 0.4, 0.13, s * 0.3).rotation.y = s * 0.45;                         // Kontakt-5 wedges
    for (let i = 0; i < 2; i++) box(t, 0.18, 0.04, 0.16, P.C3, 0.22 - i * 0.2, 0.27, s * 0.2);
    box(t, 0.12, 0.1, 0.14, P.C2, 0.52, 0.21, s * 0.36); box(t, 0.012, 0.07, 0.1, P.R, 0.585, 0.21, s * 0.36);   // the Shtora's dazzlers
  });
  const gun = node(t, 'gun');
  box(gun, 0.18, 0.18, 0.2, P.C2, 0.6, 0.12, 0);                                                      // mantlet
  tube(gun, 0.6, 1.12, 0.05, 0.048, P.C2, 0.12, 0, 8); tube(gun, 1.1, 1.26, 0.06, 0.06, P.C2, 0.12, 0, 8); tube(gun, 1.24, 2.0, 0.044, 0.04, P.C2, 0.12, 0, 8); tube(gun, 1.97, 2.05, 0.05, 0.05, P.D, 0.12, 0, 8);   // 125 mm: the thermal sleeve, the fume extractor, the muzzle
  box(t, 0.16, 0.14, 0.14, P.C2, 0.28, 0.33, 0.25); box(t, 0.012, 0.08, 0.1, P.G, 0.365, 0.35, 0.25);    // gunner's sight
  cyl(t, 0.13, 0.15, 0.09, 10, P.C2, -0.1, 0.3, -0.22); for (const a of [-0.6, 0, 0.6]) box(t, 0.03, 0.03, 0.06, P.G, -0.1 + Math.cos(a) * 0.13, 0.33, -0.22 + Math.sin(a) * 0.13).rotation.y = -a;   // commander's cupola
  mgGun(t, -0.1, 0.43, -0.22, P.D, P.C2, false);
  smokers(t, -0.12, 0.08, 4, 0.2, 0.52, P.D);
  box(t, 0.22, 0.12, 0.6, P.C2, -0.64, 0.09, 0); box(t, 0.23, 0.015, 0.62, P.C3, -0.64, 0.155, 0);   // the stowage bin round the back
  tube(t, -0.55, -0.15, 0.035, 0.035, P.C2, 0.25, 0.42, 6);                                           // snorkel
  antenna(t, -0.45, 0.25, 0.3, 0.8, P.D);
  return modelDone(g);
}
/* BTR-82A — a boat hull with a wedge bow and the trim vane folded on it, eight wheels (a gap between the second and third
   axles, the side doors there), a small turret with a 30 mm cannon and a machine gun on its roof */
const BTR_PAINT = { C: [0x5c6244, 0.17], C2: [0x4e5438, 0.17], C3: [0x676d4d, 0.17], D: [0x26292a, 0.28], W: [0x45493c, 0.3], E: [0x444a36, 0.5], X: [0x1e1f1e, 0.72], G: [0x18222c, 0.1], K: [0x1d1e1c, 0.26] };
function buildBTR() {
  const g = new THREE.Group(), P = paintOf(BTR_PAINT);
  const h = node(g, 'hull');
  taper(h, 2.2, 0.28, 0.78, P.C, -0.1, 0.36, 0, 1, 1.2);                                               // lower hull, flaring out over the wheels
  taper(h, 2.2, 0.26, 0.94, P.C, -0.1, 0.63, 0, 0.94, 0.78);                                            // upper hull, sloped sides
  taper(h, 0.4, 0.28, 0.92, P.C, 1.2, 0.36, 0, 0.1, 1.02, -0.18).rotation.x = Math.PI;                  // the bow: a wedge
  taper(h, 0.4, 0.26, 0.92, P.C, 1.2, 0.63, 0, 0.1, 0.8, -0.18);
  box(h, 0.3, 0.02, 0.78, P.C3, 1.22, 0.65, 0).rotation.z = -0.58;                                       // trim vane, folded
  const r = node(g, 'running');
  for (const x of [-0.9, -0.45, 0.3, 0.75]) bothSides(s => { wheel(r, x, 0.19, s * 0.44, 0.19, 0.14, P.K); wheel(r, x, 0.19, s * 0.515, 0.08, 0.02, P.W); });
  bothSides(s => {
    box(h, 0.3, 0.2, 0.02, P.C2, -0.08, 0.6, s * 0.44).rotation.x = -s * 0.38;                             // the side door
    box(h, 0.2, 0.03, 0.18, P.C2, 0.75, 0.775, s * 0.17); for (let i = 0; i < 2; i++) box(h, 0.03, 0.04, 0.07, P.G, 0.97, 0.745, s * (0.08 + i * 0.13));   // hatches, vision blocks
    box(h, 0.05, 0.05, 0.07, P.G, 1.3, 0.52, s * 0.3);                                                     // headlights
    box(h, 0.4, 0.08, 0.06, P.C2, -0.6, 0.72, s * 0.36);                                                   // stowage
  });
  const e = engineNode(g, -0.8, 0.77);
  box(e, 0.6, 0.03, 0.62, P.E, -0.8, 0.77, 0); for (let i = 0; i < 3; i++) box(e, 0.1, 0.02, 0.5, P.X, -1.0 + i * 0.2, 0.787, 0);   // engine deck, grilles
  box(e, 0.25, 0.06, 0.05, P.X, -0.75, 0.62, 0.45); box(h, 0.02, 0.16, 0.3, P.C2, -1.21, 0.4, 0);       // exhaust, the water jet's door
  antenna(h, -0.95, 0.76, 0.32, 0.75, P.D); antenna(h, -0.95, 0.76, -0.32, 0.6, P.D);
  const t = turretGroup(g, 0.3, 0.77);
  cyl(t, 0.24, 0.27, 0.1, 10, P.C2, 0, 0.05, 0); taper(t, 0.5, 0.13, 0.42, P.C2, 0.02, 0.165, 0, 0.75, 0.8);
  const gun = node(t, 'gun');
  box(gun, 0.1, 0.1, 0.12, P.C2, 0.27, 0.15, 0); tube(gun, 0.3, 1.05, 0.026, 0.022, P.D, 0.15, 0, 6); tube(gun, 1.0, 1.08, 0.034, 0.034, P.D, 0.15, 0, 6); tube(gun, 0.3, 0.45, 0.012, 0.012, P.D, 0.15, 0.09, 5);   // 30 mm, coax
  box(t, 0.12, 0.1, 0.1, P.C2, 0.05, 0.28, -0.15); box(t, 0.01, 0.06, 0.07, P.G, 0.115, 0.29, -0.15);    // sight
  smokers(t, -0.14, 0.07, 3, 0.2, 0.22, P.D);
  mgGun(t, -0.1, 0.33, 0.1, P.D, P.C3, false);
  return modelDone(g);
}

/* ---- the allies' vehicles (a sandier olive; the enemy's others: js/armor-enemy.js) ---- */
/* M1 Abrams — long flat hull, angular turret with a bustle rack, skirts, the commander's .50 behind a shield */
function buildAbrams() { const g = new THREE.Group(); abramsParts(g); return modelDone(g); }
/* its hull and turret built into g, unmerged (the TUSK adds its kit to them: js/armor-ally.js): the turret t */
const ABRAMS_PAINT = { C: [0x78734f, 0.17], C2: [0x69644a, 0.17], C3: [0x837e5a, 0.17], D: [0x26292a, 0.26], W: [0x4a4a40, 0.3], E: [0x5c573e, 0.52], X: [0x1e1f1e, 0.8], G: [0x18222c, 0.1] };
function abramsParts(g) {
  const P = paintOf(ABRAMS_PAINT);
  const h = node(g, 'hull');
  taper(h, 2.5, 0.34, 1.2, P.C, 0, 0.42, 0, 0.92, 0.95, 0.04);
  const r = node(g, 'running');
  tracks(r, 2.6, 0.57, 0.3, P.D, P.W, 7, 0.1);
  bothSides(s => {
    box(r, 2.65, 0.03, 0.34, P.C2, 0, 0.36, s * 0.57); box(r, 2.5, 0.2, 0.06, P.C2, 0.05, 0.34, s * 0.72);   // fenders, skirts
    for (let i = 0; i < 5; i++) box(r, 0.012, 0.2, 0.065, P.D, -0.9 + i * 0.45, 0.34, s * 0.72);       // the skirts' panel joints
    box(h, 0.05, 0.05, 0.07, P.G, 1.22, 0.5, s * 0.45);                                                // headlights
  });
  const e = engineNode(g, -0.95, 0.61);
  box(e, 0.6, 0.05, 0.95, P.E, -0.95, 0.61, 0); for (let i = 0; i < 3; i++) box(e, 0.1, 0.02, 0.8, P.X, -1.15 + i * 0.2, 0.64, 0);
  box(e, 0.06, 0.2, 0.7, P.X, -1.31, 0.46, 0); box(h, 0.04, 0.03, 0.16, P.G, 0.95, 0.6, 0);           // the turbine's exhaust, the driver's periscope
  const t = turretGroup(g, -0.08, 0.59);
  taper(t, 1.3, 0.3, 1.05, P.C, 0.05, 0.15, 0, 0.82, 0.9, 0.06); box(t, 0.4, 0.22, 0.98, P.C2, -0.72, 0.13, 0);
  box(t, 0.28, 0.14, 1.0, P.C3, -1.0, 0.18, 0); for (const z of [-0.5, 0.5]) box(t, 0.3, 0.05, 0.015, P.D, -1.0, 0.27, z); box(t, 0.015, 0.05, 1.0, P.D, -1.14, 0.27, 0);   // the bustle rack, packed
  const gun = node(t, 'gun');
  box(gun, 0.12, 0.2, 0.32, P.C2, 0.7, 0.15, 0);                                                         // mantlet
  tube(gun, 0.7, 1.3, 0.05, 0.05, P.C2, 0.16, 0, 8); tube(gun, 1.25, 1.45, 0.066, 0.066, P.C2, 0.16, 0, 8); tube(gun, 1.4, 2.12, 0.047, 0.044, P.C2, 0.16, 0, 8); tube(gun, 2.08, 2.15, 0.052, 0.052, P.D, 0.16, 0, 8);   // 120 mm
  box(t, 0.2, 0.14, 0.18, P.C2, 0.35, 0.36, -0.28); box(t, 0.012, 0.08, 0.13, P.G, 0.455, 0.38, -0.28);    // gunner's sight
  cyl(t, 0.06, 0.06, 0.13, 8, P.C2, 0.12, 0.38, 0.3);                                                      // the commander's viewer
  cyl(t, 0.13, 0.14, 0.07, 10, P.C2, -0.25, 0.33, 0.26); mgGun(t, -0.2, 0.44, 0.26, P.D, P.C2, true);
  cyl(t, 0.11, 0.11, 0.03, 8, P.C2, -0.25, 0.31, -0.26); tube(t, -0.25, 0.08, 0.01, 0.01, P.D, 0.37, -0.26, 4); box(t, 0.1, 0.04, 0.035, P.D, -0.22, 0.37, -0.26);   // loader's hatch, M240
  smokers(t, 0.28, 0.07, 3, 0.25, 0.47, P.D);
  strut(t, new V3(-0.45, 0.3, 0), new V3(-0.45, 0.48, 0), 0.008, P.D); antenna(t, -0.7, 0.24, 0.42, 0.75, P.D); antenna(t, -0.7, 0.24, -0.42, 0.75, P.D);
  return t;
}
/* M2 Bradley — tall boxy hull, a sloped glacis, armour tiles on the skirts, a ramp at the back, the two-man turret off to the
   side with the 25 mm and the TOW box */
const BRADLEY_PAINT = { C: [0x7a7552, 0.17], C2: [0x6a6548, 0.17], C3: [0x847f5b, 0.17], D: [0x26292a, 0.26], W: [0x4a4a40, 0.3], E: [0x5e593f, 0.52], X: [0x1e1f1e, 0.8], G: [0x18222c, 0.1] };
function buildBradley() {
  const g = new THREE.Group(), P = paintOf(BRADLEY_PAINT);
  const h = node(g, 'hull');
  taper(h, 2.15, 0.62, 1.08, P.C, 0, 0.52, 0, 0.88, 0.95, -0.08);
  const r = node(g, 'running');
  tracks(r, 2.25, 0.5, 0.28, P.D, P.W, 6, 0.1);
  bothSides(s => {
    box(r, 2.1, 0.26, 0.05, P.C2, 0, 0.38, s * 0.66); for (let i = 0; i < 6; i++) box(r, 0.32, 0.22, 0.03, P.C3, -0.85 + i * 0.34, 0.39, s * 0.69);   // skirts, their armour tiles
    box(h, 0.05, 0.05, 0.07, P.G, 1.0, 0.62, s * 0.4);
  });
  const e = engineNode(g, 0.6, 0.84, 0.25);                                                          // (the engine front right)
  box(e, 0.5, 0.05, 0.4, P.E, 0.6, 0.84, 0.25); for (let i = 0; i < 3; i++) box(e, 0.08, 0.02, 0.34, P.X, 0.45 + i * 0.15, 0.87, 0.25);
  box(h, 0.03, 0.5, 0.7, P.C2, -1.08, 0.48, 0); box(h, 0.2, 0.03, 0.18, P.C2, 0.55, 0.835, -0.2);      // the ramp, the driver's hatch
  antenna(h, -0.85, 0.83, 0.38, 0.7, P.D);
  const t = turretGroup(g, 0.0, 0.83, -0.12);
  taper(t, 0.68, 0.26, 0.6, P.C2, 0, 0.13, 0, 0.85, 0.9); box(t, 0.18, 0.18, 0.62, P.C3, -0.42, 0.14, 0);
  const gun = node(t, 'gun');
  box(gun, 0.1, 0.12, 0.12, P.C2, 0.33, 0.17, 0.05); tube(gun, 0.3, 1.02, 0.026, 0.022, P.D, 0.17, 0.05, 6); tube(gun, 0.98, 1.06, 0.034, 0.034, P.D, 0.17, 0.05, 6);   // 25 mm
  box(t, 0.4, 0.16, 0.13, P.C2, -0.06, 0.2, -0.38); box(t, 0.012, 0.12, 0.1, P.D, 0.145, 0.2, -0.38);       // the TOW box
  box(t, 0.12, 0.1, 0.1, P.C2, 0.12, 0.3, 0.18); box(t, 0.012, 0.06, 0.07, P.G, 0.185, 0.31, 0.18);         // sight
  cyl(t, 0.1, 0.1, 0.03, 8, P.C2, -0.12, 0.27, 0.12); smokers(t, 0.1, 0.06, 2, 0.2, 0.3, P.D);
  return modelDone(g);
}
/* HMMWV — wide and low, a flat hood, glass, a gunner's ring with a shield and a machine gun */
const HUMVEE_PAINT = { C: [0x7e7856, 0.16], C2: [0x6c6649, 0.16], D: [0x222424, 0.25], W: [0x5a5a50, 0.25], E: [0x6a6448, 0.5], G: [0x18222c, 0.12], L: [0x9a9a8a, 0.2] };
function buildHumvee() {
  const g = new THREE.Group(), P = paintOf(HUMVEE_PAINT);
  const h = node(g, 'hull');
  box(h, 1.6, 0.3, 0.74, P.C, 0, 0.4, 0);
  const e = engineNode(g, 0.52, 0.6); box(e, 0.52, 0.1, 0.72, P.E, 0.52, 0.6, 0);                      // the hood
  taper(h, 0.9, 0.3, 0.72, P.C, -0.22, 0.7, 0, 0.92, 0.9); box(h, 0.02, 0.18, 0.62, P.G, 0.24, 0.74, 0);   // the cab, the windscreen
  box(h, 0.02, 0.14, 0.5, P.G, -0.66, 0.74, 0); box(h, 0.03, 0.12, 0.5, P.D, 0.8, 0.43, 0); box(h, 0.06, 0.06, 0.8, P.D, 0.83, 0.3, 0);   // rear glass, grille, bumper
  const r = node(g, 'running');
  bothSides(s => {
    for (const x of [-0.42, 0.0]) box(h, 0.34, 0.13, 0.01, P.G, x, 0.75, s * 0.345);                       // side windows
    for (const x of [-0.5, 0.5]) { wheel(r, x, 0.18, s * 0.36, 0.18, 0.13, P.D); wheel(r, x, 0.18, s * 0.43, 0.08, 0.02, P.W); }
    box(h, 0.02, 0.05, 0.08, P.L, 0.805, 0.5, s * 0.28); box(h, 0.02, 0.06, 0.05, P.D, 0.25, 0.82, s * 0.41);  // headlights, mirrors
  });
  antenna(h, -0.62, 0.55, 0.32, 0.7, P.D);
  const t = turretGroup(g, -0.28, 0.85);
  cyl(t, 0.15, 0.16, 0.12, 8, P.C2, 0, 0.06, 0); box(t, 0.03, 0.14, 0.34, P.C2, 0.14, 0.15, 0);
  bothSides(s => box(t, 0.12, 0.12, 0.02, P.C2, 0.08, 0.14, s * 0.18).rotation.y = s * 0.6);
  mgGun(t, 0.0, 0.2, 0, P.D, P.C2, false);
  return modelDone(g);
}
/* a wreck: one burnt colour, cooling in four stages (noBake: the merged mesh's baked heat no longer counts) */
const WRECK_HEAT = [0.62, 0.34, 0.14, 0.02];   // a wreck's heat by its cooling stage
const WRECK_MATS = WRECK_HEAT.map(h => { const m = sensorMat(new THREE.MeshPhongMaterial({ color: 0x1b1a18, flatShading: true, shininess: 2, specular: 0x080808 }), h); m.userData.shared = true; m.userData.noBake = true; return m; });
/* a wreck: a part in a livery keeps its shape and paint under heavy soot (LIVERY.burnt), the rest goes to the burnt dark material */
function toWreck(g, stage) { g.traverse(o => { if (!o.isMesh) return; const l = o.material.userData.liv; o.material = l ? LIVERY.burnt(l.set, l.src, stage) : WRECK_MATS[stage]; }); }
