'use strict';
/* ===== The enemy's vehicles beyond the T-90 and the BTR (js/armor.js), each a tree of named nodes built from the parts in
   js/armor-kit.js =====
   Facing +x, wheels on y = 0, in model units (× ARMOR_SCALE = metres; the real vehicle's size in each header). The dynamic nodes: a
   turret 'turret' (turned at its target), a machine gun or a cannon that turns up at the aircraft 'mg', a radar 'radar', a rocket
   pack 'pack'; the rest ('hull', 'running', 'engine', 'gun', 'cab', 'bed'…) are merged into a few meshes (modelDone). */

/* BMP-2 (6.7 × 3.15 m) — a low tracked hull with a long ribbed glacis sharp at the nose, the engine's grille on the right of it,
   six road wheels and three return rollers; a low cone of a turret with the long 30 mm cannon and the Konkurs launcher on its roof;
   firing ports along the sides, four roof hatches over the troops, the two rear doors */
function buildBMP2() {
  const g = new THREE.Group(), P = armorPal(0x535b3c);
  const r = node(g, 'running');
  tracks(r, 2.1, 0.42, 0.13, P.D, P.W, 6, 0.1);
  const h = node(g, 'hull');
  slab(h, P.C, { len: 2.0, h: 0.2, w: 0.7, x: -0.05, y: 0.25 });                                                    // the hull between the tracks
  slab(h, P.C, { len: 1.66, h: 0.26, w: 1.0, x: -0.23, y: 0.42, top: [1, 0.9] });                                    // over the tracks
  wedge(h, P.C, { x0: 0.6, x1: 1.1, y0: 0.29, y1: 0.55, w: 1.0, wTop: 0.9 });                                         // the glacis
  wedge(h, P.C2, { x0: 0.82, x1: 1.1, y0: 0.12, y1: 0.29, w: 0.72, down: true });                                    // the nose's lower plate
  const slope = Math.atan2(0.26, 0.5);
  for (let i = 0; i < 4; i++) box(h, 0.035, 0.03, 0.82, P.C3, 0.68 + i * 0.1, 0.52 - i * 0.052, 0).rotation.z = slope;   // the glacis's ribs
  const e = engineNode(g, 0.45, 0.56, 0.24);
  grilles(e, P, { x: 0.45, y: 0.56, len: 0.28, w: 0.38, z: 0.24, n: 4 });                                            // the engine, front right
  hatch(h, P.C2, 0.48, 0.565, -0.22, 0.07); box(h, 0.03, 0.03, 0.1, P.G, 0.57, 0.57, -0.22);                          // the driver's hatch, periscope
  lampPair(h, P.G, { x: 0.86, y: 0.43, z: 0.36 });
  bothSides(s => {
    box(r, 2.12, 0.025, 0.15, P.C2, -0.02, 0.3, s * 0.43);                                                          // the fenders
    for (let i = 0; i < 4; i++) { const c = cyl(h, 0.022, 0.022, 0.02, 6, P.D, -0.05 - i * 0.2, 0.46, s * 0.47); c.rotation.x = Math.PI / 2; }   // firing ports
    for (const x of [-0.48, -0.76]) box(h, 0.24, 0.02, 0.17, P.C3, x, 0.56, s * 0.2);                               // the troops' roof hatches
    box(h, 0.025, 0.2, 0.22, P.C2, -1.07, 0.38, s * 0.2); box(h, 0.01, 0.03, 0.04, P.G, -1.085, 0.44, s * 0.2);     // the rear doors (fuel tanks inside), vision blocks
    stowBox(r, P, -0.88, 0.36, s * 0.43, 0.32, 0.09, 0.12);                                                         // (on the fenders)
  });
  box(e, 0.22, 0.05, 0.05, P.X, 0.3, 0.4, 0.5);                                                                      // the exhaust, right side
  antenna(h, -0.95, 0.55, -0.35, 0.6, P.D);
  const t = turretGroup(g, -0.02, 0.55);
  cyl(t, 0.27, 0.31, 0.12, 10, P.C, 0, 0.06, 0); slab(t, P.C, { len: 0.46, h: 0.1, w: 0.44, x: 0.02, y: 0.17, top: [0.72, 0.78] });   // the turret: a low cone
  const gun = node(t, 'gun');
  box(gun, 0.12, 0.12, 0.14, P.C2, 0.27, 0.12, 0);                                                                   // the mantlet
  barrel(gun, P.D, { x0: 0.3, x1: 1.28, r: 0.017, y: 0.13, seg: 6, sleeve: [0.3, 0.7, 0.024], brake: [0.05, 0.022] });   // 2A42 30 mm
  tube(gun, 0.3, 0.42, 0.01, 0.01, P.D, 0.1, 0.08, 5);                                                               // coaxial
  atgmTube(t, P, { x: -0.02, y: 0.21, z: 0.0, len: 0.42, r: 0.028 });                                                // the Konkurs on its cradle
  hatch(t, P.C2, -0.1, 0.225, 0.14, 0.06); hatch(t, P.C2, -0.1, 0.225, -0.14, 0.06);
  box(t, 0.1, 0.08, 0.08, P.C2, 0.12, 0.25, -0.17); box(t, 0.01, 0.05, 0.06, P.G, 0.17, 0.26, -0.17);              // the gunner's sight
  smokers(t, -0.16, 0.07, 3, 0.12, 0.27, P.D);
  return modelDone(g);
}

/* T-14 (8.7 m hull, 10.8 with the gun, × 3.5 m) — a long high hull on seven road wheels behind full-length skirts, the crew in a
   capsule in the bow (three hatches abreast), the engine at the back; an unmanned angular turret, a step on its roof, the
   long 125 mm gun out of a slot, radar panels on its corners, the Afganit's launchers, a remote weapon station on top */
function buildT14() {
  const g = new THREE.Group(), P = armorPal(0x4e573a);
  const h = node(g, 'hull');
  slab(h, P.C, { len: 2.75, h: 0.22, w: 0.8, y: 0.27 });
  slab(h, P.C, { len: 2.48, h: 0.22, w: 1.16, x: -0.14, y: 0.45, top: [0.99, 0.95] });                                // over the tracks
  wedge(h, P.C, { x0: 1.1, x1: 1.45, y0: 0.34, y1: 0.56, w: 1.14, wTop: 1.08 });                                       // the glacis
  wedge(h, P.C2, { x0: 1.18, x1: 1.45, y0: 0.14, y1: 0.34, w: 0.8, down: true });
  const r = node(g, 'running');
  tracks(r, 2.85, 0.48, 0.17, P.D, P.W, 7, 0.115);
  const e = engineNode(g, -1.0, 0.57);
  bothSides(s => {
    box(r, 2.75, 0.03, 0.2, P.C2, 0.0, 0.345, s * 0.5);                                                             // the fenders
    box(r, 2.6, 0.17, 0.035, P.C, -0.05, 0.27, s * 0.6);                                                            // the skirts
    for (let i = 0; i < 6; i++) box(r, 0.012, 0.17, 0.04, P.D, -1.1 + i * 0.44, 0.27, s * 0.605);                  // their panels' joints
    for (let i = 0; i < 3; i++) box(r, 0.2, 0.12, 0.03, P.C3, 1.12 - i * 0.22, 0.28, s * 0.625);                    // armour blocks on their front
    box(e, 0.25, 0.06, 0.05, P.X, -1.2, 0.48, s * 0.56);                                                            // the exhausts
    stowBox(h, P, -0.75, 0.4, s * 0.47, 0.5, 0.09, 0.16);
  });
  grilles(e, P, { x: -1.0, y: 0.57, len: 0.55, w: 0.95, n: 6 });                                                      // the engine deck
  for (const z of [-0.27, 0, 0.27]) { hatch(h, P.C2, 0.82, 0.57, z, 0.075); box(h, 0.03, 0.03, 0.1, P.G, 0.93, 0.575, z); }   // the crew's capsule
  lampPair(h, P.G, { x: 1.3, y: 0.5, z: 0.45 });
  antenna(h, -1.2, 0.57, 0.4, 0.75, P.D);
  const t = turretGroup(g, -0.18, 0.56);
  const outline = (f, b, w, wb) => [[f, 0], [f - 0.2, w], [b + 0.18, wb], [b, wb * 0.82], [b, -wb * 0.82], [b + 0.18, -wb], [f - 0.2, -w]];
  prism(t, outline(0.66, -0.78, 0.38, 0.44), 0, 0.2, P.C);                                                            // the turret: a pointed hull of flat faces
  prism(t, outline(0.5, -0.68, 0.3, 0.37), 0.2, 0.07, P.C2);                                                          // the step on its roof
  const gun = node(t, 'gun');
  box(gun, 0.16, 0.14, 0.16, P.D, 0.6, 0.12, 0);                                                                        // the gun's slot
  barrel(gun, P.C2, { x0: 0.6, x1: 2.3, r: 0.042, y: 0.13, seg: 10, sleeve: [0.6, 0.95, 0.055], evac: [1.35, 0.24, 0.058] });   // 125 mm
  bothSides(s => {
    box(t, 0.012, 0.1, 0.13, P.C3, 0.38, 0.09, s * 0.34).rotation.y = s * 0.55;                                       // the radar panels, front corners
    box(t, 0.012, 0.1, 0.13, P.C3, -0.66, 0.09, s * 0.4).rotation.y = -s * 0.6;                                      // and back ones
    for (let i = 0; i < 4; i++) { const c = cyl(t, 0.022, 0.022, 0.1, 6, P.D, 0.18 - i * 0.07, 0.23, s * 0.37); c.rotation.x = s * 0.6; c.rotation.z = -0.35; }   // the Afganit's launchers
  });
  box(t, 0.1, 0.09, 0.09, P.C2, 0.25, 0.31, 0.2); box(t, 0.01, 0.05, 0.06, P.G, 0.3, 0.32, 0.2);                      // the gunner's sight
  cyl(t, 0.025, 0.03, 0.08, 6, P.D, 0.05, 0.31, -0.2); cyl(t, 0.05, 0.05, 0.06, 8, P.C2, 0.05, 0.38, -0.2);           // the commander's panoramic sight on its stalk
  rws(t, P, { x: -0.32, y: 0.27, z: 0.08 });
  stowBox(t, P, -0.72, 0.08, 0, 0.14, 0.1, 0.6);                                                                      // the bustle's rack
  antenna(t, -0.6, 0.27, -0.3, 0.6, P.D);
  return modelDone(g);
}

/* 2S1 Gvozdika (7.3 × 2.85 m) — a flat, light hull on seven wide road wheels and no return rollers, the driver and the engine side by
   side in the bow, a rounded turret at the back with the short 122 mm howitzer, its double-baffle brake and the fume extractor */
function buildGvozdika() {
  const g = new THREE.Group(), P = armorPal(0x5a6140);
  const r = node(g, 'running');
  tracks(r, 2.3, 0.4, 0.15, P.D, P.W, 7, 0.1);
  const h = node(g, 'hull');
  slab(h, P.C, { len: 2.2, h: 0.2, w: 0.66, y: 0.24 });
  slab(h, P.C, { len: 2.1, h: 0.24, w: 0.95, x: -0.08, y: 0.43, top: [0.98, 0.94] });
  wedge(h, P.C, { x0: 0.97, x1: 1.24, y0: 0.31, y1: 0.55, w: 0.95, wTop: 0.89 });
  wedge(h, P.C2, { x0: 1.02, x1: 1.24, y0: 0.12, y1: 0.31, w: 0.66, down: true });
  slab(h, P.C, { len: 0.3, h: 0.08, w: 0.32, x: 0.78, y: 0.59, z: -0.24, top: [0.8, 0.9] });                          // the driver's raised cab, front left
  for (const z of [-0.32, -0.24, -0.16]) box(h, 0.02, 0.03, 0.05, P.G, 0.92, 0.6, z);                                // its vision blocks
  const e = engineNode(g, 0.68, 0.56, 0.22);
  grilles(e, P, { x: 0.68, y: 0.56, len: 0.36, w: 0.34, z: 0.22, n: 4 });                                             // the engine, front right
  box(e, 0.2, 0.05, 0.05, P.X, 0.55, 0.5, 0.49);
  lampPair(h, P.G, { x: 1.12, y: 0.47, z: 0.38 });
  bothSides(s => {
    box(r, 2.35, 0.025, 0.16, P.C2, -0.02, 0.3, s * 0.42);
    stowBox(r, P, 0.15, 0.37, s * 0.42, 0.5, 0.1, 0.12); jerrycan(r, P, -0.35, 0.31, s * 0.43);
    box(h, 0.025, 0.18, 0.24, P.C2, -1.14, 0.38, s * 0.2);                                                          // the rear doors
  });
  antenna(h, 0.5, 0.56, 0.4, 0.5, P.D);
  const t = turretGroup(g, -0.45, 0.55);
  cyl(t, 0.38, 0.42, 0.1, 12, P.C, 0, 0.05, 0);
  slab(t, P.C, { len: 0.78, h: 0.18, w: 0.76, y: 0.19, top: [0.78, 0.82], shift: -0.03 });                             // the turret, its faces sloped all round
  const gun = node(t, 'gun');
  slab(gun, P.C2, { len: 0.2, h: 0.22, w: 0.3, x: 0.38, y: 0.15, top: [0.7, 0.9] });                                   // the mantlet
  barrel(gun, P.C2, { x0: 0.45, x1: 1.58, r: 0.04, y: 0.16, seg: 10, evac: [0.95, 0.22, 0.055], brake: [0.13, 0.064] });   // 122 mm
  tube(gun, 1.49, 1.51, 0.068, 0.068, P.D, 0.16, 0, 10);                                                              // the brake's baffles
  hatch(t, P.C2, -0.1, 0.29, -0.16, 0.08); hatch(t, P.C2, -0.1, 0.29, 0.17, 0.07);
  for (const a of [-0.5, 0, 0.5]) box(t, 0.025, 0.03, 0.05, P.G, -0.1 + Math.cos(a) * 0.09, 0.31, -0.16 + Math.sin(a) * 0.09).rotation.y = -a;   // the commander's periscopes
  box(t, 0.09, 0.08, 0.07, P.C2, 0.22, 0.29, 0.22); box(t, 0.01, 0.05, 0.05, P.G, 0.27, 0.3, 0.22);
  stowBox(t, P, -0.4, 0.15, 0, 0.1, 0.12, 0.5);
  antenna(t, -0.3, 0.28, -0.3, 0.6, P.D);
  return modelDone(g);
}

/* MT-LB with a ZU-23-2 (6.45 × 2.85 m) — a flat, low tracked tractor on six road wheels, the raised cab in the bow with its two
   windscreen hatches propped open, the engine behind it; the twin 23 mm gun on the troop compartment's roof behind plates */
function buildMTLB() {
  const g = new THREE.Group(), P = armorPal(0x5b6343);
  const r = node(g, 'running');
  tracks(r, 2.05, 0.4, 0.15, P.D, P.W, 6, 0.1);
  const h = node(g, 'hull');
  slab(h, P.C, { len: 2.0, h: 0.18, w: 0.65, y: 0.22 });
  slab(h, P.C, { len: 2.0, h: 0.2, w: 0.95, x: -0.07, y: 0.4 });
  wedge(h, P.C, { x0: 0.93, x1: 1.08, y0: 0.3, y1: 0.5, w: 0.95 });
  wedge(h, P.C2, { x0: 0.95, x1: 1.08, y0: 0.12, y1: 0.3, w: 0.65, down: true });
  const c = node(g, 'cab');
  slab(c, P.C, { len: 0.5, h: 0.11, w: 0.9, x: 0.7, y: 0.555, top: [0.86, 0.96], shift: -0.03 });                    // the cab
  bothSides(s => {
    box(c, 0.012, 0.07, 0.2, P.G, 0.935, 0.56, s * 0.2);                                                            // the windscreens
    box(c, 0.012, 0.2, 0.22, P.C2, 0.99, 0.64, s * 0.2).rotation.z = -1.2;                                          // their armoured flaps, propped open
    box(r, 2.1, 0.025, 0.16, P.C2, -0.02, 0.3, s * 0.4);
    for (const x of [0.0, -0.45]) stowBox(h, P, x, 0.37, s * 0.42, 0.34, 0.1, 0.11);
    box(h, 0.025, 0.17, 0.25, P.C2, -1.08, 0.38, s * 0.19);                                                         // the rear doors
    box(h, 0.56, 0.06, 0.012, P.C2, -0.5, 0.53, s * 0.31);                                                          // the gun's side plates
  });
  hatch(c, P.C2, 0.62, 0.615, -0.2, 0.06); hatch(c, P.C2, 0.62, 0.615, 0.2, 0.06);
  const e = engineNode(g, 0.28, 0.51);
  grilles(e, P, { x: 0.28, y: 0.51, len: 0.3, w: 0.5, n: 3 });                                                        // the engine, behind the cab
  box(e, 0.22, 0.05, 0.05, P.X, 0.3, 0.43, 0.49);
  lampPair(h, P.G, { x: 1.0, y: 0.47, z: 0.37 });
  box(h, 0.012, 0.06, 0.62, P.C2, -0.23, 0.53, 0); box(h, 0.012, 0.06, 0.62, P.C2, -0.78, 0.53, 0);                 // its front and back plates
  antenna(c, 0.55, 0.6, 0.38, 0.55, P.D);
  const t = turretGroup(g, -0.5, 0.5);
  zu23(t, P, { x: 0, y: 0 });
  return modelDone(g);
}

/* ZSU-23-4 Shilka (6.5 × 3.1 m) — a low tracked hull on six road wheels, a big flat-sided box of a turret with the four 23 mm
   guns in two stacked pairs out of its front, the round radar dish on its mast at the back */
function buildShilka() {
  const g = new THREE.Group(), P = armorPal(0x56603e);
  const r = node(g, 'running');
  tracks(r, 2.05, 0.41, 0.13, P.D, P.W, 6, 0.1);
  const h = node(g, 'hull');
  slab(h, P.C, { len: 2.0, h: 0.2, w: 0.7, y: 0.24 });
  slab(h, P.C, { len: 2.0, h: 0.2, w: 1.02, x: -0.07, y: 0.41, top: [0.98, 0.94] });
  wedge(h, P.C, { x0: 0.9, x1: 1.08, y0: 0.31, y1: 0.51, w: 1.0, wTop: 0.94 });
  wedge(h, P.C2, { x0: 0.94, x1: 1.08, y0: 0.12, y1: 0.31, w: 0.7, down: true });
  hatch(h, P.C2, 0.78, 0.525, -0.25, 0.07); box(h, 0.03, 0.03, 0.1, P.G, 0.88, 0.53, -0.25);
  const e = engineNode(g, -0.82, 0.52);
  grilles(e, P, { x: -0.82, y: 0.52, len: 0.36, w: 0.8, n: 4 });                                                      // the engine at the back
  lampPair(h, P.G, { x: 0.98, y: 0.45, z: 0.4 });
  bothSides(s => {
    box(r, 2.1, 0.025, 0.16, P.C2, -0.02, 0.3, s * 0.43);
    stowBox(r, P, 0.55, 0.37, s * 0.44, 0.4, 0.1, 0.12); stowBox(r, P, -0.75, 0.37, s * 0.44, 0.4, 0.1, 0.12);
    box(e, 0.22, 0.05, 0.05, P.X, -1.0, 0.45, s * 0.5);
  });
  antenna(h, 0.6, 0.52, 0.42, 0.5, P.D);
  const t = turretGroup(g, -0.1, 0.51);
  slab(t, P.C, { len: 0.96, h: 0.3, w: 0.98, y: 0.15, top: [0.92, 0.86], shift: -0.02 });                              // the turret
  box(t, 0.12, 0.24, 0.6, P.D, 0.44, 0.15, 0);                                                                         // the guns' mount
  const m = node(t, 'mg', 0.44, 0.155, 0, true);                                                                       // the guns: they elevate (Vehicle.aimMG), the turret turns them
  box(m, 0.1, 0.2, 0.5, P.C2, 0.02, 0, 0);                                                                             // their cradle
  const B = [];
  for (const z of [-0.2, -0.12, 0.12, 0.2]) {
    const y = Math.abs(z) > 0.15 ? -0.045 : 0.045;                                                                     // (the inner pair over the outer)
    barrel(m, P.D, { x0: 0.04, x1: 0.66, r: 0.011, y, z, seg: 6, sleeve: [0.04, 0.3, 0.02], brake: [0.05, 0.018] }); B.push([y, z]);
  }
  m.userData.muzzle = 0.66; m.userData.barrels = [B[0], B[3], B[1], B[2]]; m.userData.elev = true;
  bothSides(s => { for (let i = 0; i < 3; i++) box(t, 0.12, 0.05, 0.012, P.X, -0.25 + i * 0.16, 0.18, s * 0.47); });   // vents on its sides
  hatch(t, P.C2, 0.05, 0.305, -0.2, 0.07); hatch(t, P.C2, 0.05, 0.305, 0.2, 0.07);
  box(t, 0.08, 0.06, 0.06, P.C2, 0.25, 0.33, -0.25); box(t, 0.01, 0.04, 0.045, P.G, 0.29, 0.34, -0.25);
  radarDish(t, P, { x: -0.38, y: 0.3, r: 0.17, mast: 0.1 });
  return modelDone(g);
}

/* ---- the lorries: the Ural's chassis, a cargo body or the Grad's launcher on it ---- */
/* the Ural-4320's 6×6 chassis: the axles, the frame, the bonnet with the big separate front wings, the cab (roof: its height), the
   cab's steps, the fuel tanks, the rear wheels' mudguards */
function uralChassis(g, P, roof) {
  const r = node(g, 'running');
  axles(r, P, { xs: [0.83, -0.34, -0.81], r: 0.18, w: 0.12, z: 0.33 });
  box(r, 2.3, 0.08, 0.4, P.D, -0.05, 0.36, 0);                                                                        // the frame
  mark(g, 'engine', 0.96, 0.64, 0);
  truckCab(node(g, 'cab'), P, { xHood: 1.2, x0: 0.73, x1: 0.3, w: 0.78, floor: 0.42, hoodTop: 0.64, roof, rake: 0.04, hoodTaper: 0.78 });
  bothSides(s => {
    slab(r, P.C2, { len: 0.5, h: 0.04, w: 0.17, x: 0.86, y: 0.49, z: s * 0.32 });                                     // the front wings
    box(r, 0.04, 0.1, 0.17, P.C2, 1.09, 0.43, s * 0.32).rotation.z = 0.6;
    box(r, 0.12, 0.025, 0.1, P.D, 0.6, 0.3, s * 0.41);                                                               // the cab's step
    const f = cyl(r, 0.07, 0.07, 0.3, 8, P.C3, 0.48, 0.36, s * 0.3); f.rotation.z = Math.PI / 2;                    // the fuel tanks
    box(r, 0.62, 0.025, 0.16, P.D, -0.57, 0.39, s * 0.33);                                                           // the rear wheels' mudguards
  });
}
/* Ural-4320 (7.4 × 2.5 m) — a 6×6 lorry: the long bonnet with the big separate front wings, the cab, the spare wheel behind it,
   the cargo bed under a canvas tent on hoops; it carries a squad */
function buildUral() {
  const g = new THREE.Group(), P = armorPal(0x55603f, { canvas: 0x5f5b43 });
  uralChassis(g, P, 0.93);
  const b = node(g, 'bed');
  spareWheel(b, P, 0.23, 0.62, 0, 0.17, 'x');                                                                         // behind the cab
  slab(b, P.C2, { len: 1.48, h: 0.04, w: 0.82, x: -0.5, y: 0.47 });                                                   // the bed
  bothSides(s => box(b, 1.48, 0.12, 0.02, P.C, -0.5, 0.55, s * 0.4)); box(b, 0.02, 0.12, 0.82, P.C, -1.24, 0.55, 0);   // its sides and tailgate
  slab(b, P.N, { len: 1.46, h: 0.22, w: 0.8, x: -0.5, y: 0.7 });                                                      // the tent's walls
  arch(b, P.N, { x: -0.5, y: 0.81, len: 1.46, w: 0.8, h: 0.13 });                                                     // and its roof
  for (let i = 0; i < 4; i++) bothSides(s => box(b, 0.015, 0.2, 0.006, P.C2, -1.1 + i * 0.4, 0.7, s * 0.402));       // the hoops under the canvas
  lampPair(b, HOT(0x5a1a14, 0.12), { x: -1.255, y: 0.45, z: 0.32, s: 0.035 });                                         // the tail lamps
  antenna(g, 0.35, 0.93, -0.3, 0.5, P.D);
  return modelDone(g);
}

/* BM-21 Grad (7.35 × 2.4 m) — the multiple rocket launcher on a 6×6 lorry: the bonnet and the cab, the crew's stowage behind it, a
   turntable over the rear axles carrying the pack of forty tubes (four rows of ten, in a cage of frames) that lies forward over the cab
   on the march; dynamic nodes 'turret' (the turntable: turned at the target) and 'pack' (the tubes: raised to fire), its muzzles
   listed in pack.userData.tubes [x, y, z] */
function buildGrad() {
  const g = new THREE.Group(), P = armorPal(0x56603f);
  uralChassis(g, P, 0.9);
  const b = node(g, 'bed');
  bothSides(s => {
    stowBox(b, P, 0.12, 0.47, s * 0.28, 0.26, 0.12, 0.2);                                                            // the crew's boxes behind the cab
    box(b, 0.02, 0.2, 0.02, P.D, -1.2, 0.36, s * 0.3);                                                               // the rear jacks
    box(b, 0.06, 0.02, 0.06, P.D, -1.2, 0.25, s * 0.3);
  });
  box(b, 0.012, 0.16, 0.7, P.C2, 0.74, 0.78, 0);                                                                      // the windscreen's blast shield, folded up
  slab(b, P.C2, { len: 1.1, h: 0.08, w: 0.78, x: -0.66, y: 0.44 });                                                   // the launcher's bed
  cyl(b, 0.3, 0.32, 0.06, 14, P.C2, -0.62, 0.51, 0);                                                                  // the turntable's ring
  lampPair(b, HOT(0x5a1a14, 0.12), { x: -1.225, y: 0.42, z: 0.32, s: 0.035 });                                         // the tail lamps
  antenna(g, 0.35, 0.9, -0.3, 0.45, P.D);
  const t = turretGroup(g, -0.62, 0.54);
  cyl(t, 0.27, 0.27, 0.05, 14, P.C, 0, 0.025, 0);
  bothSides(s => { box(t, 0.36, 0.3, 0.03, P.C, -0.02, 0.2, s * 0.24); box(t, 0.08, 0.1, 0.05, P.D, -0.12, 0.08, s * 0.29); });   // the cradle's cheeks, the elevating gear
  box(t, 0.1, 0.06, 0.12, P.D, 0.1, 0.12, 0.31); box(t, 0.01, 0.04, 0.05, P.G, 0.15, 0.13, 0.31);                    // the layer's sight
  const k = node(t, 'pack', 0.12, 0.33, 0, true);
  const L0 = -0.42, L1 = 0.62, rows = 4, cols = 10, R = 0.024, dz = 0.052, dy = 0.052, tubes = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const y = 0.06 + r * dy, z = (c - (cols - 1) / 2) * dz;
    tube(k, L0, L1, R, R, P.D, y, z, 6); tubes.push([L1, y, z]);
  }
  for (const x of [L0 + 0.05, 0.1, L1 - 0.06]) {                                                                     // the frames round the pack
    box(k, 0.03, 0.02, cols * dz + 0.03, P.C2, x, 0.06 - R - 0.01, 0); box(k, 0.03, 0.02, cols * dz + 0.03, P.C2, x, 0.06 + (rows - 1) * dy + R + 0.01, 0);
    bothSides(s => box(k, 0.03, rows * dy + 0.03, 0.02, P.C2, x, 0.06 + (rows - 1) * dy / 2, s * (cols * dz / 2 + 0.01)));
  }
  box(k, 0.5, 0.03, 0.2, P.C3, -0.12, 0.02 - R, 0);                                                                   // the cradle under it
  k.userData.tubes = tubes;
  return modelDone(g);
}

/* Tigr (5.7 × 2.4 m) — an armoured 4×4: one tall, slab-sided body with the flat bonnet sloping to the bumper, the split windscreen,
   small square side windows, flared arches over big tyres, the spare on the back door, a Kord on the roof hatch */
function buildTigr() {
  const g = new THREE.Group(), P = armorPal(0x5a6146);
  const r = node(g, 'running');
  axles(r, P, { xs: [0.56, -0.56], r: 0.16, w: 0.12, z: 0.32 });
  const h = node(g, 'hull');
  slab(h, P.C2, { len: 1.6, h: 0.2, w: 0.5, y: 0.26 });                                                               // the belly between the wheels
  slab(h, P.C, { len: 1.86, h: 0.2, w: 0.8, y: 0.43 });                                                               // the body's lower half, over them
  const e = engineNode(g, 0.69, 0.61);
  slab(e, P.E, { len: 0.5, h: 0.08, w: 0.78, x: 0.69, y: 0.57, top: [0.94, 0.96], shift: -0.02 });                    // the bonnet (the engine under it)
  slab(h, P.C, { len: 1.42, h: 0.27, w: 0.8, x: -0.22, y: 0.665, top: [0.93, 0.88], shift: -0.05 });                  // the cabin
  const lean = Math.atan2(0.15, 0.27);
  bothSides(s => {
    box(h, 0.012, 0.19, 0.3, P.G, 0.425, 0.665, s * 0.17).rotation.z = lean;                                        // the windscreen's halves
    for (const x of [0.2, -0.14, -0.48]) box(h, 0.22, 0.13, 0.01, P.G, x, 0.675, s * 0.378);                       // the side windows
    for (const x of [0.56, -0.56]) slab(r, P.C2, { len: 0.46, h: 0.035, w: 0.1, x, y: 0.345, z: s * 0.37, top: [0.8, 1] });   // the arches' flares
    box(h, 0.4, 0.02, 0.08, P.D, 0.0, 0.3, s * 0.38);                                                                // the step
    box(h, 0.02, 0.05, 0.04, P.D, 0.38, 0.6, s * 0.44);                                                              // the mirrors
  });
  box(h, 0.03, 0.08, 0.5, P.D, 0.94, 0.46, 0); box(h, 0.06, 0.06, 0.82, P.D, 0.96, 0.33, 0); box(h, 0.05, 0.05, 0.1, P.D, 1.0, 0.33, 0);   // the grille, the bumper, the winch
  lampPair(h, P.G, { x: 0.935, y: 0.5, z: 0.31 });
  box(h, 0.02, 0.3, 0.32, P.C2, -0.94, 0.6, -0.12); box(h, 0.01, 0.08, 0.16, P.G, -0.955, 0.7, -0.12);              // the back door, its window
  spareWheel(h, P, -0.99, 0.53, 0.17, 0.15, 'x');
  lampPair(h, HOT(0x5a1a14, 0.12), { x: -0.935, y: 0.38, z: 0.34, s: 0.03 });
  antenna(h, -0.85, 0.8, 0.32, 0.55, P.D);
  const t = turretGroup(g, -0.2, 0.8);
  cyl(t, 0.12, 0.13, 0.05, 10, P.C2, 0, 0.025, 0);
  mgGun(t, 0, 0.15, 0, P.D, P.C2, true);
  return modelDone(g);
}

/* a technical (a pickup, 5.3 × 1.85 m): the bonnet, the cab with its glass, the bed with its sides and tailgate, a roll bar,
   and in the bed one of: 'dshk' a heavy machine gun on a low pedestal behind a shield (the default), 'zu23' a ZU-23-2 up on a
   platform, 'spg9' an SPG-9 recoilless gun on its tripod (a machine gun on the roll bar), 'mortar' a mortar and its rounds (the
   same machine gun); each in its own faded paint */
const TECH_PAINT = { dshk: 0x9a9282, zu23: 0xa9a598, spg9: 0x7a8583, mortar: 0x8f8466 };
/* the pickup itself: wheels, frame, the cab (its bonnet: the engine), the bed; the roll bar unless the gun's platform takes its place */
function pickup(g, P, rollBar) {
  const r = node(g, 'running');
  axles(r, P, { xs: [0.56, -0.47], r: 0.125, w: 0.085, z: 0.27 });
  box(r, 1.6, 0.06, 0.36, P.D, -0.02, 0.2, 0);                                                                         // the frame
  mark(g, 'engine', 0.67, 0.42, 0);
  truckCab(node(g, 'cab'), P, { xHood: 0.88, x0: 0.45, x1: -0.06, w: 0.6, floor: 0.24, hoodTop: 0.42, roof: 0.6, rake: 0.12, hoodTaper: 0.96, civil: true });
  const b = node(g, 'bed');
  slab(b, P.C, { len: 0.8, h: 0.08, w: 0.6, x: -0.47, y: 0.28 });                                                     // under the bed
  box(b, 0.8, 0.02, 0.56, P.C2, -0.47, 0.33, 0);                                                                      // the bed's floor
  bothSides(s => {
    box(b, 0.8, 0.14, 0.02, P.C, -0.47, 0.39, s * 0.29); box(b, 0.8, 0.012, 0.035, P.C3, -0.47, 0.465, s * 0.29);   // its sides and their rails
    for (const x of [0.56, -0.47]) box(r, 0.32, 0.02, 0.05, P.C2, x, 0.3, s * 0.3);                                  // the wheel arches' lips
    box(b, 0.02, 0.04, 0.05, HOT(0x6a1a14, 0.12), -0.875, 0.4, s * 0.26);                                           // the tail lamps
  });
  box(b, 0.02, 0.14, 0.6, P.C, -0.87, 0.39, 0); box(b, 0.02, 0.06, 0.62, P.D, -0.9, 0.22, 0);                        // the tailgate, the rear bumper
  if (rollBar) {   // behind the cab
    bothSides(s => strut(b, new V3(-0.1, 0.46, s * 0.26), new V3(-0.14, 0.66, s * 0.24), 0.012, P.D));
    strut(b, new V3(-0.14, 0.66, -0.25), new V3(-0.14, 0.66, 0.25), 0.012, P.D);
  }
  return b;
}
function buildTechnical(arm) {
  arm = arm || 'dshk';
  const g = new THREE.Group(), P = armorPal(TECH_PAINT[arm], { heat: 0.15, hub: 0x8a877e }), b = pickup(g, P, arm !== 'zu23');
  if (arm === 'dshk') {
    spareWheel(b, P, -0.72, 0.38, 0.14, 0.12, 'y');
    for (const z of [-0.2, -0.1]) jerrycan(b, P, -0.78, 0.34, z);
    box(b, 0.12, 0.07, 0.08, P.J, -0.3, 0.375, 0.18);                                                                // an ammunition box
    const t = turretGroup(g, -0.48, 0.34);
    bothSides(s => strut(t, new V3(0, 0.15, 0), new V3(0.06, 0, s * 0.12), 0.01, P.D)); strut(t, new V3(0, 0.15, 0), new V3(-0.1, 0, 0), 0.01, P.D);   // the pedestal's legs
    cyl(t, 0.018, 0.018, 0.12, 6, P.D, 0, 0.2, 0);
    mgGun(t, 0, 0.28, 0, P.D, P.C2, true);
  } else if (arm === 'zu23') {
    slab(b, P.C2, { len: 0.5, h: 0.12, w: 0.5, x: -0.47, y: 0.4, top: [0.9, 0.9] });                                // the platform
    for (const z of [-0.22, 0.22]) box(b, 0.14, 0.08, 0.06, P.J, -0.82, 0.38, z);                                   // spare ammunition boxes
    zu23(turretGroup(g, -0.47, 0.46), P, { x: 0, y: 0 });
  } else if (arm === 'spg9') {
    for (let i = 0; i < 3; i++) box(b, 0.1, 0.06, 0.14, P.J, -0.76, 0.37 + i * 0.06, -0.15);                         // rounds in their crates
    spg9(turretGroup(g, -0.45, 0.34), P, { x: 0, y: 0.4 });
    mgGun(g, -0.14, 0.7, 0.22, P.D, P.C2, false);                                                                    // (on the roll bar)
  } else {
    for (let i = 0; i < 2; i++) for (const z of [-0.18, 0.18]) box(b, 0.14, 0.06, 0.1, P.J, -0.78, 0.37 + i * 0.06, z);   // rounds in their crates
    mortarTube(turretGroup(g, -0.42, 0.34), P, { x: 0, y: 0, len: 0.42, tilt: 0.5 });
    mgGun(g, -0.14, 0.7, 0.22, P.D, P.C2, false);
  }
  return modelDone(g);
}
function buildTechZU() { return buildTechnical('zu23'); }
function buildTechSPG() { return buildTechnical('spg9'); }
function buildTechMortar() { return buildTechnical('mortar'); }
