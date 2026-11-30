'use strict';
/* ===== The allies' second line of vehicles, facing +x, wheels on y = 0, in the units of js/armor.js (×ARMOR_SCALE = metres) =====
   Each model is built from named parts (a function a part, its numbers named where they are not obvious) on the shared helpers of
   js/models.js and js/armor.js (box, cyl, taper, strut, tube, wheel, tracks, mgGun, smokers, antenna, turretGroup). Their roles and
   numbers are js/variants.js's: Stryker (apc), JLTV, M-ATV, HEMTT gun truck (car), M1A2 TUSK (tank); M-SHORAD (apc) and M88 (tank);
   the HEMTT fueler (car, weight 0: never drawn into a fight, js/peace.js only). */

/* the allies' paint: the Abrams' sandy olive (body C, a shade darker C2, lighter C3), dark steel D, road wheels W, tyres K, the
   engine deck E and exhausts X (hot), glass G, lamps L, tarpaulin T and timber B */
function allyPaint() {
  return { C: HOT(0x7a7552, 0.17), C2: HOT(0x6a6548, 0.17), C3: HOT(0x847f5b, 0.17), D: HOT(0x26292a, 0.26), W: HOT(0x4a4a40, 0.3), K: HOT(0x1d1e1c, 0.26),
    E: HOT(0x5e593f, 0.52), X: HOT(0x1e1f1e, 0.8), G: HOT(0x18222c, 0.1), L: HOT(0x9a9a8a, 0.2), T: HOT(0x6e6a4c, 0.15), B: HOT(0x6a5a40, 0.14) };
}

/* ---- parts ---- */
/* road wheels of a wheeled vehicle: a tyre either side at each x, a hub on its outer face */
function tyres(g, xs, z, r, w, P) { for (const x of xs) for (const s of [-1, 1]) { wheel(g, x, r, s * z, r, w, P.K); wheel(g, x, r, s * (z + w / 2), r * 0.42, 0.02, P.W); } }
/* a remote weapon station: a turret group (the station trains onto its ground target with it) holding the pedestal and the dynamic
   node 'mg' (the cradle with its sight box and an ammunition can, the gun: it elevates and turns up at the aircraft, Vehicle.aimMG),
   the muzzle at userData.muzzle */
function allyRWS(p, x, y, z, P) {
  const t = turretGroup(p, x, y); t.position.z = z;
  cyl(t, 0.07, 0.08, 0.05, 8, P.C2, 0, 0.025, 0);
  const m = new THREE.Group(); m.name = 'mg'; m.position.set(0, 0.1, 0); t.add(m);
  box(m, 0.16, 0.08, 0.1, P.C2, 0, 0, 0);                                                   // cradle
  box(m, 0.09, 0.07, 0.07, P.C3, 0.01, 0.01, -0.085); box(m, 0.01, 0.04, 0.05, P.G, 0.057, 0.01, -0.085);   // sight box, its window
  box(m, 0.08, 0.06, 0.05, P.C2, -0.02, -0.005, 0.075);                                    // ammunition can
  tube(m, 0.06, 0.44, 0.013, 0.011, P.D, 0.008, 0, 6); tube(m, 0.4, 0.46, 0.018, 0.018, P.D, 0.008, 0, 6);   // the .50, its flash hider
  m.userData.muzzle = 0.46; return { t, mg: m };
}
/* a ring mount with a gun shield (front plate, two wings) and the machine gun on it, in a turret group (it trains with the ring) */
function ringMount(g, x, y, z, P) {
  const t = turretGroup(g, x, y); t.position.z = z;
  cyl(t, 0.16, 0.17, 0.05, 10, P.C2, 0, 0.025, 0);
  box(t, 0.03, 0.16, 0.3, P.C2, 0.15, 0.14, 0);
  for (const s of [-1, 1]) box(t, 0.12, 0.14, 0.02, P.C2, 0.09, 0.13, s * 0.17).rotation.y = s * 0.6;
  return { t, mg: mgGun(t, 0.0, 0.19, 0, P.D, P.C2, false) };
}
/* the gunner's protection kit of an MRAP: a ring and five armoured panels round it, each with a small window */
function gunnerKit(g, x, y, P) {
  const t = turretGroup(g, x, y);
  cyl(t, 0.17, 0.18, 0.06, 10, P.C2, 0, 0.03, 0);
  for (let i = -2; i <= 2; i++) {
    const a = i * 0.62, px = Math.cos(a) * 0.19, pz = Math.sin(a) * 0.19, h = i ? 0.16 : 0.2;
    const pan = box(t, 0.025, h, 0.17, P.C2, px, 0.06 + h / 2, pz); pan.rotation.y = -a;
    box(t, 0.012, 0.045, 0.07, P.G, px + Math.cos(a) * 0.014, 0.06 + h * 0.62, pz + Math.sin(a) * 0.014).rotation.y = -a;
  }
  return { t, mg: mgGun(t, 0.02, 0.2, 0, P.D, P.C2, false) };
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
/* a hatch: a low disc with vision blocks round its front */
function cupola(g, x, y, z, r, P, blocks) {
  cyl(g, r, r * 1.08, 0.05, 10, P.C2, x, y + 0.025, z);
  for (let i = 0; i < (blocks || 0); i++) { const a = (i - (blocks - 1) / 2) * 0.6; box(g, 0.03, 0.03, 0.05, P.G, x + Math.cos(a) * r, y + 0.05, z + Math.sin(a) * r).rotation.y = -a; }
}

/* ---- Stryker: the eight-wheeled hull both the ICV and the M-SHORAD share ---- */
/* a boat-flat belly flaring over the wheels, slab sides, a long glacis down to a blunt nose, the ramp at the back; the driver front
   left, the engine front right (its grille and exhaust), the troop hatches at the rear of the roof; `cage`: slat armour round it */
const STRYKER_AXLES = [0.82, 0.46, -0.42, -0.78];
function strykerHull(g, P, cage) {
  taper(g, 2.15, 0.22, 0.7, P.C, -0.05, 0.31, 0, 1, 1.25);                                   // lower hull, y 0.2–0.42
  box(g, 1.85, 0.3, 0.88, P.C, -0.22, 0.57, 0);                                               // upper hull, x -1.15–0.7, y 0.42–0.72
  taper(g, 0.45, 0.3, 0.88, P.C, 0.925, 0.57, 0, 0.05, 0.96, -0.21);                          // the glacis, up to the roof's front edge
  taper(g, 0.2, 0.22, 0.86, P.C, 1.05, 0.31, 0, 0.3, 1, -0.07).rotation.x = Math.PI;          // the nose under it
  tyres(g, STRYKER_AXLES, 0.42, 0.19, 0.15, P);
  for (const s of [-1, 1]) {
    box(g, 0.05, 0.05, 0.08, P.L, 1.1, 0.47, s * 0.34);                                       // headlights
    box(g, 0.5, 0.025, 0.12, P.C2, 0.64, 0.42, s * 0.47); box(g, 0.5, 0.025, 0.12, P.C2, -0.6, 0.42, s * 0.47);   // the fenders over each pair of axles
    antenna(g, -1.05, 0.72, s * 0.36, 0.75, P.D);
  }
  box(g, 0.03, 0.44, 0.6, P.C2, -1.16, 0.47, 0); box(g, 0.02, 0.06, 0.3, P.D, -1.18, 0.6, 0);   // the ramp, its door
  cupola(g, 0.62, 0.72, -0.24, 0.07, P, 3);                                                   // the driver's hatch
  box(g, 0.32, 0.02, 0.32, P.E, 0.5, 0.73, 0.2); for (let i = 0; i < 4; i++) box(g, 0.02, 0.015, 0.28, P.X, 0.38 + i * 0.08, 0.745, 0.2);   // engine grille
  box(g, 0.22, 0.05, 0.05, P.X, 0.5, 0.6, 0.465);                                              // exhaust
  cupola(g, 0.25, 0.72, -0.08, 0.09, P, 5);                                                   // the commander's cupola
  for (const s of [-1, 1]) box(g, 0.3, 0.03, 0.22, P.C2, -0.78, 0.735, s * 0.2);              // troop hatches
  box(g, 0.35, 0.06, 0.6, P.C3, -0.45, 0.75, 0);                                               // stowage on the roof
  if (cage) {
    for (const s of [-1, 1]) slats(g, -1.12, 0.62, 0.46, 0.72, s * 0.53, P);
    slatsAcross(g, -1.24, -0.48, 0.48, 0.3, 0.68, P);
  }
}
/* Stryker ICV — the hull in its slat cage, a .50 on a remote weapon station, smoke grenade launchers on the front corners */
function buildStryker() {
  const g = new THREE.Group(), P = allyPaint();
  strykerHull(g, P, true);
  smokers(g, 0.62, 0.06, 2, 0.75, 0.38, P.D);
  const { t, mg } = allyRWS(g, -0.08, 0.72, 0.18, P);
  mergeStatic(g, [t, mg]); return g;
}
/* M-SHORAD — the hull without the cage and a short-range air defence turret: a 30 mm cannon, a pod of four Stingers on its left, two
   Hellfires on a rail on its right, the sight on its roof */
function shoradTurret(t, P) {
  cyl(t, 0.26, 0.28, 0.06, 12, P.C2, 0, 0.03, 0);
  taper(t, 0.52, 0.17, 0.4, P.C, 0.02, 0.145, 0, 0.8, 0.85);
  box(t, 0.12, 0.13, 0.14, P.C2, 0.28, 0.14, 0); tube(t, 0.3, 0.95, 0.028, 0.024, P.D, 0.14, 0, 6); tube(t, 0.9, 1.0, 0.036, 0.036, P.D, 0.14, 0, 6);   // the 30 mm
  box(t, 0.4, 0.15, 0.14, P.C3, -0.02, 0.2, -0.3);                                             // the Stinger pod
  for (const [dy, dz] of [[-0.035, -0.035], [-0.035, 0.035], [0.035, -0.035], [0.035, 0.035]]) cyl(t, 0.025, 0.025, 0.01, 6, P.D, 0.18, 0.2 + dy, -0.3 + dz).rotation.z = Math.PI / 2;
  box(t, 0.36, 0.03, 0.05, P.C2, 0.0, 0.18, 0.3);                                              // the Hellfire rail
  for (const dz of [-0.035, 0.035]) { tube(t, -0.16, 0.18, 0.026, 0.026, P.C3, 0.215, 0.3 + dz, 8); tube(t, 0.18, 0.24, 0.026, 0.004, P.C3, 0.215, 0.3 + dz, 8); }
  box(t, 0.14, 0.11, 0.12, P.C2, -0.08, 0.28, 0.12); box(t, 0.01, 0.07, 0.08, P.G, -0.008, 0.29, 0.12);   // sight
  smokers(t, -0.12, 0.07, 2, 0.17, 0.25, P.D);
}
function buildMSHORAD() {
  const g = new THREE.Group(), P = allyPaint();
  strykerHull(g, P, false);
  const t = turretGroup(g, -0.18, 0.72); shoradTurret(t, P);
  mergeStatic(g, [t]); return g;
}

/* ---- the trucks and the armoured cars ---- */
/* JLTV — a V-shaped belly high off the ground, a long hood falling to the grille, a tall cab with narrow armoured glass, a remote
   weapon station on the roof and a stowage rack at the back */
function buildJLTV() {
  const g = new THREE.Group(), P = allyPaint();
  taper(g, 1.7, 0.12, 0.66, P.C2, -0.05, 0.27, 0, 0.9, 0.35).rotation.x = Math.PI;           // the V belly
  box(g, 2.0, 0.24, 0.8, P.C, 0, 0.45, 0);                                                     // the body, y 0.33–0.57
  taper(g, 0.6, 0.1, 0.78, P.C, 0.69, 0.62, 0, 0.86, 0.88, -0.04).rotation.z = -0.1;           // the hood, falling to the grille
  box(g, 0.03, 0.18, 0.6, P.D, 1.0, 0.47, 0); for (let i = 0; i < 4; i++) box(g, 0.035, 0.15, 0.02, P.C2, 1.005, 0.47, -0.18 + i * 0.12);   // grille
  box(g, 0.06, 0.07, 0.86, P.D, 1.03, 0.36, 0);                                                // bumper
  taper(g, 1.25, 0.28, 0.8, P.C, -0.2, 0.71, 0, 0.9, 0.86, -0.02);                            // the cab, y 0.57–0.85
  for (const s of [-1, 1]) {
    box(g, 0.02, 0.15, 0.27, P.G, 0.39, 0.72, s * 0.15).rotation.z = 0.28;                     // windscreen
    for (const x of [0.12, -0.32]) box(g, 0.28, 0.11, 0.01, P.G, x, 0.74, s * 0.38);          // the doors' windows
    for (const x of [0.36, -0.08, -0.55]) box(g, 0.01, 0.34, 0.005, P.D, x, 0.6, s * 0.403);   // door seams
    box(g, 0.42, 0.04, 0.12, P.C2, 0.64, 0.355, s * 0.42); box(g, 0.42, 0.04, 0.12, P.C2, -0.62, 0.355, s * 0.42);   // fender flares over the tyres
    box(g, 0.02, 0.05, 0.08, P.L, 1.0, 0.56, s * 0.32); box(g, 0.02, 0.06, 0.05, P.D, 0.36, 0.74, s * 0.44);    // headlights, mirrors
    antenna(g, -0.85, 0.85, s * 0.3, 0.7, P.D);
  }
  box(g, 0.2, 0.08, 0.72, P.C2, -0.92, 0.61, 0); for (const z of [-0.36, 0, 0.36]) box(g, 0.22, 0.02, 0.02, P.D, -0.92, 0.66, z);   // the stowage rack at the back
  tyres(g, [0.64, -0.62], 0.37, 0.17, 0.13, P);
  const { t, mg } = allyRWS(g, -0.22, 0.85, 0.04, P);
  mergeStatic(g, [t, mg]); return g;
}
/* M-ATV — a taller, squarer MRAP: a deep V belly, a short flat hood behind a brush guard, a slab-sided cab with a flat roof, the
   gunner's protection kit on top, the spare wheel on the rear door */
function buildMATV() {
  const g = new THREE.Group(), P = allyPaint();
  taper(g, 1.8, 0.16, 0.72, P.C2, 0, 0.29, 0, 0.9, 0.3).rotation.x = Math.PI;               // the V belly, y 0.21–0.37
  box(g, 2.05, 0.22, 0.84, P.C, -0.02, 0.48, 0);                                              // the body, y 0.37–0.59
  box(g, 0.55, 0.13, 0.78, P.C, 0.72, 0.655, 0);                                              // the hood
  box(g, 0.02, 0.2, 0.64, P.D, 1.0, 0.5, 0); for (let i = 0; i < 3; i++) box(g, 0.025, 0.02, 0.6, P.C2, 1.005, 0.44 + i * 0.06, 0);   // grille
  for (const s of [-1, 1]) box(g, 0.03, 0.32, 0.04, P.D, 1.05, 0.52, s * 0.3); box(g, 0.03, 0.03, 0.66, P.D, 1.05, 0.67, 0); box(g, 0.06, 0.08, 0.86, P.D, 1.04, 0.38, 0);   // brush guard, bumper
  box(g, 1.3, 0.29, 0.84, P.C, -0.2, 0.735, 0);                                               // the cab, y 0.59–0.88
  for (const s of [-1, 1]) {
    box(g, 0.02, 0.17, 0.3, P.G, 0.46, 0.75, s * 0.18).rotation.z = 0.12;                      // windscreen
    for (const x of [0.22, -0.24]) box(g, 0.22, 0.1, 0.01, P.G, x, 0.78, s * 0.421);          // the doors' windows
    for (const x of [0.38, 0.0, -0.46]) box(g, 0.01, 0.42, 0.005, P.D, x, 0.66, s * 0.423);    // door seams
    box(g, 0.5, 0.07, 0.06, P.C2, -0.1, 0.4, s * 0.45);                                        // the step and its boxes
    box(g, 0.45, 0.03, 0.12, P.C2, 0.66, 0.375, s * 0.44); box(g, 0.45, 0.03, 0.12, P.C2, -0.6, 0.375, s * 0.44);    // fenders over the tyres
    box(g, 0.02, 0.05, 0.08, P.L, 1.005, 0.62, s * 0.3); box(g, 0.02, 0.07, 0.05, P.D, 0.42, 0.8, s * 0.47);    // headlights, mirrors
    antenna(g, -0.78, 0.88, s * 0.34, 0.7, P.D);
  }
  box(g, 0.01, 0.4, 0.4, P.D, -1.05, 0.62, -0.1); cyl(g, 0.17, 0.17, 0.09, 10, P.K, -1.1, 0.6, 0.2).rotation.z = Math.PI / 2;   // the rear door, the spare wheel
  tyres(g, [0.66, -0.6], 0.38, 0.18, 0.13, P);
  const { t, mg } = gunnerKit(g, -0.28, 0.88, P);
  mergeStatic(g, [t, mg]); return g;
}
/* HEMTT gun truck — eight wheels in two pairs, an armoured cab forward with a ring mount over its right seat, the engine and its
   exhaust stack behind it, a folded crane, a cargo bed with drop sides: a tarpaulin over a load, crates on pallets, cans */
function hemttCab(g, P) {
  box(g, 0.55, 0.32, 0.82, P.C, 1.4, 0.5, 0);                                                 // lower cab, x 1.13–1.68, y 0.34–0.66
  taper(g, 0.55, 0.28, 0.82, P.C, 1.35, 0.8, 0, 0.82, 0.9, -0.04);                           // upper cab, y 0.66–0.94
  box(g, 0.02, 0.17, 0.62, P.G, 1.58, 0.8, 0).rotation.z = 0.3;                               // windscreen
  box(g, 0.04, 0.24, 0.72, P.D, 1.685, 0.5, 0); for (let i = 0; i < 4; i++) box(g, 0.045, 0.02, 0.68, P.C2, 1.69, 0.42 + i * 0.055, 0);   // grille
  box(g, 0.08, 0.08, 0.84, P.D, 1.72, 0.34, 0);                                                // bumper
  for (const s of [-1, 1]) {
    box(g, 0.02, 0.05, 0.08, P.L, 1.7, 0.6, s * 0.33);                                         // headlights
    box(g, 0.24, 0.13, 0.01, P.G, 1.36, 0.8, s * 0.403);                                       // side windows
    strut(g, new V3(1.55, 0.78, s * 0.41), new V3(1.6, 0.8, s * 0.48), 0.008, P.D); box(g, 0.02, 0.1, 0.05, P.D, 1.6, 0.8, s * 0.49);   // mirrors
    box(g, 0.12, 0.03, 0.1, P.D, 1.3, 0.3, s * 0.43);                                          // the step
  }
}
function hemttBed(g, P) {
  box(g, 2.2, 0.05, 0.82, P.C2, -0.6, 0.47, 0);                                               // the bed, x -1.7–0.5
  for (const s of [-1, 1]) { box(g, 2.2, 0.15, 0.02, P.C, -0.6, 0.57, s * 0.4); for (let i = 0; i < 7; i++) box(g, 0.025, 0.16, 0.025, P.C2, -1.66 + i * 0.36, 0.57, s * 0.41); }   // drop sides, stakes
  box(g, 0.03, 0.24, 0.82, P.C, 0.49, 0.6, 0); box(g, 0.03, 0.15, 0.82, P.C, -1.69, 0.57, 0);   // headboard, tailgate
  taper(g, 0.9, 0.28, 0.72, P.T, -0.05, 0.635, 0, 0.9, 0.82);                                // the load under its tarpaulin
  for (let i = 0; i < 3; i++) box(g, 0.012, 0.29, 0.74, P.D, -0.4 + i * 0.35, 0.64, 0);      // its straps
  for (const x of [-0.85, -1.38]) { box(g, 0.48, 0.05, 0.62, P.B, x, 0.52, 0); box(g, 0.44, 0.2, 0.28, P.C3, x, 0.645, -0.15); box(g, 0.44, 0.14, 0.28, P.C2, x, 0.615, 0.16); }   // pallets of crates
  for (let i = 0; i < 3; i++) box(g, 0.08, 0.14, 0.12, P.C3, -1.6, 0.565, -0.25 + i * 0.13);    // cans by the tailgate
}
function buildHEMTT() {
  const g = new THREE.Group(), P = allyPaint();
  box(g, 3.2, 0.08, 0.46, P.D, -0.05, 0.3, 0);                                                 // the frame
  hemttCab(g, P);
  box(g, 0.32, 0.4, 0.8, P.E, 0.95, 0.55, 0);                                                  // the engine behind the cab
  cyl(g, 0.025, 0.03, 0.45, 6, P.X, 0.95, 0.96, 0.35); cyl(g, 0.05, 0.05, 0.2, 8, P.C2, 0.95, 0.85, -0.33);   // exhaust stack, air intake
  cyl(g, 0.06, 0.07, 0.22, 8, P.C3, 0.66, 0.85, -0.22);                                        // the crane: post,
  box(g, 0.9, 0.07, 0.07, P.C3, 0.25, 0.98, -0.22).rotation.z = 0.06; cyl(g, 0.012, 0.012, 0.12, 4, P.D, -0.18, 0.9, -0.22);   // boom folded back, hook
  hemttBed(g, P);
  cyl(g, 0.11, 0.11, 0.5, 10, P.C2, 0.02, 0.36, 0.33).rotation.z = Math.PI / 2; box(g, 0.4, 0.14, 0.12, P.C2, 0.0, 0.36, -0.33);   // fuel tank, tool box
  tyres(g, [1.22, 0.8, -0.74, -1.14], 0.36, 0.2, 0.15, P);
  for (const x of [1.01, -0.94]) for (const s of [-1, 1]) box(g, 0.62, 0.025, 0.16, P.C2, x, 0.44, s * 0.38);   // fenders
  const { t, mg } = ringMount(g, 1.3, 0.94, 0.18, P);
  mergeStatic(g, [t, mg]); return g;
}

/* HEMTT fueler — the HEMTT's cab and engine with a tank of fuel on its frame in place of the bed: a cylinder with dished ends, a
   catwalk and manholes on top, a pump cabinet and two hose reels at the back. No gun: it fills up the helicopters on the outposts'
   pads and runs in the supply convoys (js/peace.js) */
function buildHEMTTFuel() {
  const g = new THREE.Group(), P = allyPaint();
  box(g, 3.2, 0.08, 0.46, P.D, -0.05, 0.3, 0);                                                 // the frame
  hemttCab(g, P);
  box(g, 0.32, 0.4, 0.8, P.E, 0.95, 0.55, 0);                                                  // the engine behind the cab
  cyl(g, 0.025, 0.03, 0.45, 6, P.X, 0.95, 0.96, 0.35); cyl(g, 0.05, 0.05, 0.2, 8, P.C2, 0.95, 0.85, -0.33);   // exhaust stack, air intake
  box(g, 1.95, 0.06, 0.7, P.D, -0.5, 0.37, 0);                                                 // the tank's cradle
  tube(g, -1.42, 0.5, 0.36, 0.36, P.C, 0.76, 0, 14);                                           // the tank
  for (const x of [0.5, -1.42]) { const e = cyl(g, 0.33, 0.36, 0.06, 14, P.C2, x + (x > 0 ? 0.03 : -0.03), 0.76, 0); e.rotation.z = x > 0 ? -Math.PI / 2 : Math.PI / 2; }   // its dished ends
  for (const x of [-0.05, -0.8]) box(g, 0.05, 0.74, 0.76, P.C2, x, 0.74, 0);                 // its bands
  box(g, 1.7, 0.02, 0.22, P.D, -0.46, 1.13, 0);                                                // the catwalk on top
  for (const x of [0.2, -0.45, -1.1]) cyl(g, 0.07, 0.07, 0.04, 10, P.C3, x, 1.15, 0.12);      // manholes
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) cyl(g, 0.008, 0.008, 0.1, 4, P.D, 0.25 - i * 0.5, 1.18, s * 0.11);   // the catwalk's rail posts
  for (const s of [-1, 1]) box(g, 1.6, 0.01, 0.01, P.D, -0.47, 1.23, s * 0.11);
  box(g, 0.26, 0.42, 0.76, P.C3, -1.6, 0.6, 0);                                                // the pump cabinet at the back
  for (const s of [-1, 1]) { const r = cyl(g, 0.12, 0.12, 0.1, 10, P.K, -1.6, 0.66, s * 0.43); r.rotation.x = Math.PI / 2; }   // hose reels, either side
  box(g, 0.02, 0.24, 0.5, P.D, -1.735, 0.6, 0);                                                // its doors' frame
  cyl(g, 0.11, 0.11, 0.5, 10, P.C2, 0.6, 0.36, 0.33).rotation.z = Math.PI / 2;                 // its own fuel tank
  tyres(g, [1.22, 0.8, -0.74, -1.14], 0.36, 0.2, 0.15, P);
  for (const x of [1.01, -0.94]) for (const s of [-1, 1]) box(g, 0.62, 0.025, 0.16, P.C2, x, 0.44, s * 0.38);   // fenders
  mergeStatic(g, []); return g;
}

/* ---- tracked ---- */
/* M1A2 TUSK — the Abrams with its urban kit: reactive tiles on the skirts, slat armour round the rear, a shield round the loader's
   gun and glass round the commander's, a .50 over the main gun, the phone for the infantry at the back */
function buildAbramsTUSK() {
  const g = new THREE.Group(), P = allyPaint(), { t, mg } = abramsParts(g);
  for (const s of [-1, 1]) {
    for (let row = 0; row < 2; row++) for (let i = 0; i < 7; i++) box(g, 0.19, 0.09, 0.04, P.C3, -0.35 + i * 0.21, 0.29 + row * 0.1, s * 0.77);   // reactive tiles
    slats(g, -1.28, -0.5, 0.26, 0.48, s * 0.77, P);
  }
  slatsAcross(g, -1.4, -0.6, 0.6, 0.28, 0.6, P);
  box(g, 0.06, 0.1, 0.08, P.C2, -1.34, 0.52, 0.45);                                            // the infantry phone
  box(t, 0.02, 0.16, 0.26, P.C2, -0.04, 0.42, -0.26);                                          // the loader's shield: front,
  for (const s of [-1, 1]) { box(t, 0.16, 0.14, 0.02, P.C2, -0.12, 0.41, -0.26 + s * 0.13); box(t, 0.008, 0.05, 0.08, P.G, -0.03, 0.46, -0.26); }   // sides, window
  for (const s of [-1, 1]) box(t, 0.16, 0.1, 0.012, P.G, -0.24, 0.45, 0.26 + s * 0.15);         // the commander's glass
  box(t, 0.16, 0.05, 0.06, P.D, 0.7, 0.28, 0); tube(t, 0.78, 1.18, 0.016, 0.014, P.D, 0.28, 0, 6);   // the .50 over the gun
  mergeStatic(g, [t, mg]); return g;
}
/* M88 — a recovery vehicle on the Abrams' running gear: a tall crew compartment forward, the A-frame boom stowed back over the deck
   onto its rest, the spade raised at the bow, the tow bar on the side, a .50 on the commander's hatch */
function m88Boom(g, P) {
  for (const s of [-1, 1]) {
    strut(g, new V3(1.02, 1.04, s * 0.44), new V3(-1.04, 0.8, s * 0.13), 0.035, P.C3);          // the legs, down to the head
    strut(g, new V3(0.86, 0.86, s * 0.45), new V3(0.55, 1.07, s * 0.39), 0.025, P.D);          // the rams
  }
  for (const x of [0.4, -0.35]) { const k = (1.02 - x) / 2.06; box(g, 0.04, 0.04, 2 * (0.44 - 0.31 * k), P.C3, x, 1.04 - 0.24 * k, 0); }   // cross braces
  box(g, 0.14, 0.09, 0.3, P.C3, -1.08, 0.8, 0); cyl(g, 0.02, 0.02, 0.1, 6, P.D, -1.12, 0.71, 0);   // the head, the hook block
  box(g, 0.05, 0.1, 0.05, P.D, -1.0, 0.7, 0);                                                     // its rest on the deck
}
function buildM88() {
  const g = new THREE.Group(), P = allyPaint();
  taper(g, 2.55, 0.34, 1.2, P.C, 0, 0.42, 0, 0.94, 0.95);                                     // the hull, y 0.25–0.59
  tracks(g, 2.6, 0.57, 0.3, P.D, P.W, 6, 0.11);
  for (const s of [-1, 1]) { box(g, 2.65, 0.03, 0.34, P.C2, 0, 0.36, s * 0.57); box(g, 0.5, 0.1, 0.2, P.C2, -0.55, 0.42, s * 0.6); box(g, 0.05, 0.05, 0.07, P.L, 1.25, 0.52, s * 0.45); }   // fenders, stowage, headlights
  taper(g, 1.35, 0.42, 1.1, P.C, 0.45, 0.8, 0, 0.9, 0.92, -0.05);                              // the crew compartment, y 0.59–1.01
  taper(g, 0.25, 0.2, 1.1, P.C, 1.2, 0.69, 0, 0.2, 1, -0.1);                                    // its glacis
  cupola(g, 0.85, 1.01, -0.3, 0.07, P, 3);                                                     // the driver's hatch
  cyl(g, 0.12, 0.13, 0.06, 10, P.C2, 0.35, 1.04, 0.28); const mg = mgGun(g, 0.38, 1.16, 0.28, P.D, P.C2, false);   // the commander's .50
  box(g, 1.0, 0.06, 1.05, P.E, -0.76, 0.62, 0); for (let i = 0; i < 3; i++) box(g, 0.1, 0.02, 0.85, P.X, -1.0 + i * 0.22, 0.655, 0);   // engine deck, grilles
  box(g, 0.06, 0.08, 0.3, P.X, -1.3, 0.5, -0.3);                                                // exhaust
  box(g, 0.06, 0.32, 1.15, P.C2, 1.42, 0.24, 0).rotation.z = 0.25;                              // the spade, raised
  for (const s of [-1, 1]) strut(g, new V3(1.4, 0.3, s * 0.48), new V3(1.05, 0.46, s * 0.48), 0.03, P.C2);
  strut(g, new V3(-0.4, 0.5, -0.63), new V3(0.75, 0.5, -0.63), 0.02, P.D);                       // the tow bar on the side
  m88Boom(g, P);
  antenna(g, -0.15, 1.01, 0.42, 0.7, P.D);
  mergeStatic(g, [mg]); return g;
}
