'use strict';
/* ===== Every combatant's numbers in one place: the role (UNIT_KINDS) and the model (UNIT_VARIANTS) =====
   A unit's `kind` is its role (inf, car, apc, tank, heli, struct): what the weapons' tables (WEAPONS.hits), the HUD and the fight's
   rules go by. A variant is a model of a role on a side: it takes its role's numbers and overrides what differs (a nested table such
   as `fire` or `pref` is merged key by key). Each unit carries the merged numbers as `u.spec` (enlist). A new vehicle is one entry in
   UNIT_VARIANTS (and its builder in js/armor.js or js/helis.js); a role it may take in a column is UNIT_MIX's.

   Fields (a missing one: none / not):
   hp        hit points
   ah        where to aim above its position, m;  trackH: the HUD bracket's height, m
   speed     m/s on a road;  coast: m/s per second a wreck rolling on slows at (Vehicle.coast);  troops: [min, max] soldiers it carries
   cargo     [min, max] soldiers a transport helicopter lands by the fight (js/insert.js)
   standoff  m the other side's infantry keeps off it (armourNear, STANDOFF_IN)
   fire      how it shoots: range, reload [s], n tracers a shot, v m/s, len / w the tracer's look, acc, dmg, mh (the muzzle's height),
             band (the beat it fires on), blast (a hit's size), flash (the muzzle's)
   vs        damage factor of its fire on each kind (0: not a target for it)
   allyRate  the allies' fire: that much more often (and each round that much less: ALLY_DPS)
   mg        a machine gun at the other side's infantry (MG: the roof gun, or the coaxial where it has none)
   rpg       the damage a rocket from an infantry launcher does to it (RPG; none: not a target for one)
   armor     a factor on the gunship's weapons' damage to it, by weapon id (the light guns on armour, the GBU-39 on a building)
   rico      by weapon id: the chance a round glances off it (RICO)
   pref      by weapon id: how much the auto-switching wants that weapon for it (1 unless listed)
   cook      a wreck cooking off: n pops (p: the chance it cooks off at all)
   stuck     the chance it is immobilised badly damaged: a track lost, the wheels shot through (× DAMAGE.stuck, js/damage.js)
   smoke     the chance it fires its smoke grenades at a threat (js/smoke.js; only a model whose turret has smokers)
   lamp      its headlights: ahead of the centre, to each side, up, m (js/lights.js)
   w         a variant's weight when its side's role is drawn (variantFor; 1 unless listed, 0: never drawn);  max: at most that many alive at once
   aa        it fires up at the aircraft (AA in js/weather.js; nothing else does but the base's guns): n [min, max] rounds a burst,
             w how much more it is picked than another such source; the gunship's sensor goes for it first (BATTLE.target, AA_SRC.prio)
   air       its picks favour a helicopter that much (pickTarget: the distance to one divided by it)
   mlrs      a rocket launcher (BATTLE.mlrs): at the other side's units range [min, max] m off, a ripple of n [min, max] rockets one a
             sixteenth (the column halts for it), reload [s] between ripples, lay s to turn and raise the pack first, spread m round the
             aim point, a rocket's blast r m and dmg, v m/s along its arc, apex its height as a share of the range
   sam       missiles at the other side's helicopters (BATTLE.sam): range m, reload [s], dmg, acc (the chance it beats the flares), v m/s
   A null overrides with none: `fire: null` a vehicle with no gun (it still lets its troops out), `troops: null` one with no room.                                       */
const UNIT_KINDS = {
  inf: {
    hp: 1, ah: 1.1, allyRate: 1.6,
    fire: { range: 90, reload: [1.5, 3.5], n: 1, v: 320, len: 3.5, w: 0.13, acc: 0.3, dmg: 0.5, mh: 1.3, band: 'high' },
    vs: { inf: 1, car: 0.3, apc: 0, tank: 0, heli: 0.06, struct: 0 },
    pref: { g25: 3, g30: 1.5, h105: 0.8, b40: 1.5, apk: 2, gbu: 0.8, cbu: 1, las: 1.5, rail: 1.2 }
  },
  car: {
    hp: 3, ah: 1.3, trackH: 1.5, speed: 12, coast: 2.5, standoff: 16, allyRate: 1.6, rpg: 3, stuck: 0.4,
    fire: { range: 150, reload: [1.6, 3], n: 3, v: 340, len: 5, w: 0.2, acc: 0.35, dmg: 0.6, mh: 2, band: 'high', flash: 0.5 },
    vs: { inf: 1, car: 1, apc: 0.3, tank: 0, heli: 0.6, struct: 0 },
    armor: { g25: 0.6, g30: 0.8 }, rico: { g25: 0.3, g30: 0.4 }, cook: { n: 1, p: 0.5 }, lamp: [2.3, 0.7, 1.0],
    pref: { g25: 1.5, g30: 2.5, h105: 1.5, b40: 2.5, hf: 1.5, apk: 2.5, gbu: 1.2, cbu: 2, las: 1.5, rail: 1.5 }
  },
  apc: {
    hp: 7, ah: 1.9, trackH: 2.2, speed: 9.5, coast: 3, standoff: 32, troops: [4, 6], allyRate: 1.6, mg: true, rpg: 4, smoke: 0.6, stuck: 0.5,
    fire: { range: 180, reload: [2, 4], n: 3, v: 380, len: 6, w: 0.26, acc: 0.4, dmg: 1.4, mh: 2.6, band: 'mid', blast: 0.35, flash: 0.8 },
    vs: { inf: 1, car: 1.4, apc: 1, tank: 0.25, heli: 1, struct: 0.3 },
    armor: { g25: 0.2, g30: 0.4 }, rico: { g25: 1, g30: 1, b40: 0.7 }, cook: { n: 2 }, lamp: [3.3, 0.95, 1.4],
    pref: { g25: 0.3, g30: 2, h105: 2.5, b40: 2.2, hf: 2.5, apk: 2, gbu: 2, cbu: 3, las: 1.5, rail: 2 }
  },
  tank: {
    hp: 14, ah: 1.9, trackH: 2.2, speed: 8, coast: 4, standoff: 45, allyRate: 1.3, mg: true, rpg: 5, smoke: 0.8, stuck: 1,
    fire: { range: 230, reload: [5, 8], n: 1, v: 520, len: 7, w: 0.4, acc: 0.45, dmg: 7, mh: 2.2, band: 'low', blast: 1.2, flash: 2.2 },
    vs: { inf: 0.3, car: 1, apc: 1, tank: 1, heli: 0, struct: 0.5 },
    cook: { n: 3 }, lamp: [3.4, 1.15, 1.5],
    pref: { h105: 4, hf: 5, gbu: 4, cbu: 3.5, las: 1.5, rail: 3 }
  },
  heli: {
    hp: 6, ah: 1.5, trackH: 2.5, allyRate: 2.8,
    fire: { range: 260, reload: [1.4, 2.8], n: 2, v: 260, len: 6, w: 0.3, acc: 0.4, dmg: 2.5, mh: 0, band: 'mid', blast: 0.8 },
    vs: { inf: 1, car: 1, apc: 1, tank: 0.8, heli: 0.6, struct: 0.6 },
    pref: { aim: 8, las: 3, rail: 2 }
  },
  struct: {   // (the enemy base's structures: their hit points by type, STRUCT_HP)
    hp: 8, ah: 1.5, armor: { gbu: 3 },   // (the GBU-39 brings a building down: the HQ's 60 at one bomb)
    pref: { g30: 0.8, h105: 2.5, hf: 1.5, apk: 1.5, gbu: 4 }
  }
};
/* the models, by id; the order is the order they are built in under the splash, and a side's helicopters' order is ALLIES.fly's */
const UNIT_VARIANTS = {
  abrams:    { side: 'ally',  kind: 'tank', build: buildAbrams },
  bradley:   { side: 'ally',  kind: 'apc',  build: buildBradley, stuck: 1 },   // (no roof gun: its coaxial, MG.coax)
  humvee:    { side: 'ally',  kind: 'car',  build: buildHumvee },
  tusk:      { side: 'ally',  kind: 'tank', build: buildAbramsTUSK, w: 0.7, hp: 15, rpg: 3.5 },   // (its reactive tiles and slats: an RPG does less)
  stryker:   { side: 'ally',  kind: 'apc',  build: buildStryker, hp: 6, speed: 11, mg: false, lamp: [3.4, 0.9, 1.2],
               fire: { dmg: 1.1, n: 3, len: 5, w: 0.22, blast: 0.2, flash: 0.6, mh: 2.6 } },   // (a .50 on its remote station, not a cannon: that is its gun, no machine gun besides it: mg false)
  jltv:      { side: 'ally',  kind: 'car',  build: buildJLTV, hp: 4, speed: 13, ah: 1.5, trackH: 2.2, lamp: [3.0, 0.8, 1.2], fire: { mh: 2.8 } },
  matv:      { side: 'ally',  kind: 'car',  build: buildMATV, w: 0.8, hp: 5, speed: 10, ah: 1.6, trackH: 2.3, troops: [3, 4], lamp: [3.1, 0.85, 1.3], fire: { mh: 3.0 } },
  hemtt:     { side: 'ally',  kind: 'car',  build: buildHEMTT, w: 0.5, hp: 4, speed: 9, ah: 1.6, trackH: 2.6, coast: 3, lamp: [5.1, 0.95, 1.5], fire: { mh: 3.2 } },   // (a gun truck: the .50 over its cab)
  m88:       { side: 'ally',  kind: 'tank', build: buildM88, w: 0, fire: null, lamp: [4.0, 1.2, 1.4] },   // the recovery vehicle (js/recovery.js): never drawn for a column, only its machine gun
  fueler:    { side: 'ally',  kind: 'car',  build: buildHEMTTFuel, w: 0, hp: 4, speed: 9, ah: 1.6, trackH: 2.6, coast: 3, troops: null, fire: null, lamp: [5.1, 0.95, 1.5], cook: { n: 2, p: 1 } },   // the HEMTT fueler (js/peace.js): the pads and the supply convoys, never drawn for a column
  mshorad:   { side: 'ally',  kind: 'apc',  build: buildMSHORAD, w: 0.4, max: 1, hp: 6, speed: 11, troops: null, lamp: [3.4, 0.9, 1.2], air: 20,   // air defence: its 30 mm and Stingers at the enemy's helicopters
               fire: { range: 260, n: 3, dmg: 1.2 }, vs: { heli: 1.8 }, sam: { range: 900, reload: [18, 28], dmg: 4.5, acc: 0.6, v: 230 } },
  ah64:      { side: 'ally',  kind: 'heli', build: buildAH64 },
  uh60:      { side: 'ally',  kind: 'heli', build: buildUH60, cargo: [6, 8] },
  ah1z:      { side: 'ally',  kind: 'heli', build: buildAH1Z },
  t90:       { side: 'enemy', kind: 'tank', build: buildT90, w: 2 },
  t14:       { side: 'enemy', kind: 'tank', build: buildT14, hp: 16, speed: 8.5, lamp: [4.3, 1.4, 1.5] },   // (heavier, rarer)
  gvozdika:  { side: 'enemy', kind: 'tank', build: buildGvozdika, w: 0.7, hp: 8, speed: 8.5, standoff: 35, rpg: 6, lamp: [3.7, 1.15, 1.5],   // 2S1: thin armour, a howitzer: slower, harder
               fire: { range: 260, reload: [7, 10], dmg: 9, blast: 1.6, flash: 2.8 }, vs: { inf: 0.5 } },
  btr:       { side: 'enemy', kind: 'apc',  build: buildBTR, w: 2 },
  bmp2:      { side: 'enemy', kind: 'apc',  build: buildBMP2, w: 2, speed: 9, troops: [5, 7], lamp: [3.1, 1.1, 1.4] },
  mtlb:      { side: 'enemy', kind: 'apc',  build: buildMTLB, hp: 5, speed: 8, troops: [0, 4], lamp: [3.1, 1.1, 1.4], aa: { n: [8, 13], w: 4 }, air: 2,   // twin 23 mm on the roof: up at the aircraft too
               fire: { n: 4, reload: [1.8, 3.4], dmg: 1.1, len: 5, w: 0.22 }, vs: { heli: 1.3 } },
  shilka:    { side: 'enemy', kind: 'apc',  build: buildShilka, w: 0.5, max: 2, hp: 6, troops: null, mg: false, lamp: [3.1, 1.2, 1.35], aa: { n: [50, 70], w: 8, rate: 50, spread: 4.5 }, air: 8,   // four 23 mm guns (aa.rate rounds a second, barrel by barrel): the sensor goes for it first
               fire: { n: 6, reload: [1.6, 3], dmg: 1.0, range: 220, len: 5, w: 0.22 }, vs: { heli: 1.5 },
               pref: { g25: 0.5, g30: 3, h105: 3.5, b40: 3, hf: 3.5, apk: 3, gbu: 3, cbu: 4, las: 2.5, rail: 3 } },
  technical: { side: 'enemy', kind: 'car',  build: buildTechnical, w: 2 },   // a heavy machine gun
  techzu:    { side: 'enemy', kind: 'car',  build: buildTechZU, aa: { n: [8, 12], w: 3 }, air: 2, fire: { n: 4, dmg: 0.7, band: 'mid' }, vs: { heli: 1 } },   // a ZU-23-2: up at the aircraft too
  techspg:   { side: 'enemy', kind: 'car',  build: buildTechSPG, w: 0.7, vs: { apc: 1, tank: 0.5 },                       // an SPG-9: a slow round at armour
               fire: { range: 200, reload: [8, 12], n: 1, v: 250, len: 3, w: 0.35, dmg: 4, mh: 2.1, band: 'low', blast: 0.6, flash: 1.6 } },
  techmortar: { side: 'enemy', kind: 'car', build: buildTechMortar, w: 0.5, vs: { apc: 0.5, tank: 0.2, heli: 0, struct: 0.5 },   // a mortar: slow rounds from afar
               fire: { range: 280, reload: [6, 9], n: 1, v: 140, len: 1.5, w: 0.3, dmg: 3, acc: 0.3, mh: 1.6, band: 'low', blast: 0.9, flash: 1.2 } },
  ural:      { side: 'enemy', kind: 'car',  build: buildUral, w: 1.2, speed: 11, troops: [8, 10], fire: null, lamp: [3.6, 1.1, 1.6], cook: { n: 1, p: 0.3 } },   // a lorry: no gun, a squad
  grad:      { side: 'enemy', kind: 'car',  build: buildGrad, w: 0.35, max: 1, speed: 10, troops: null, fire: null, lamp: [3.6, 1.1, 1.6], cook: { n: 4, p: 1 },   // BM-21: a ripple of rockets at the allies from afar
               mlrs: { range: [160, 460], reload: [60, 90], n: [20, 30], lay: 3.5, spread: 28, r: 7, dmg: 2.4, v: 170, apex: [0.22, 0.3] } },
  tigr:      { side: 'enemy', kind: 'car',  build: buildTigr, hp: 4, speed: 14, lamp: [2.85, 0.9, 1.4], armor: { g25: 0.4, g30: 0.7 } },   // armoured: faster
  mi24:      { side: 'enemy', kind: 'heli', build: buildMi24 },
  ka52:      { side: 'enemy', kind: 'heli', build: buildKa52 },
  mi8:       { side: 'enemy', kind: 'heli', build: buildMi8, cargo: [6, 8] }
};
/* the roles a group is made of: an enemy wave's column, the allies' quick reaction force, an outpost's garrison (by its index) */
const UNIT_MIX = {
  wave: [['car', 'car'], ['apc', 'car'], ['tank', 'apc'], ['tank', 'tank', 'apc'], ['car', 'apc', 'apc'], ['tank', 'car', 'car']],
  qrf:  [['tank', 'apc'], ['apc', 'car'], ['tank', 'car', 'car'], ['apc', 'apc']],
  post: [['tank', 'apc'], ['apc', 'car', 'car'], ['tank', 'car']]
};

/* the merged numbers: UNIT_SPEC[kind] for a unit with no variant (infantry, structures), UNIT_SPEC[id] for a model's;
   UNIT_LIST[side][kind]: its variants' ids in order */
const UNIT_SPEC = {}, UNIT_LIST = { ally: {}, enemy: {} };
(() => {
  const NEST = ['fire', 'vs', 'armor', 'rico', 'pref', 'cook'];
  const merge = (base, o) => { const s = Object.assign({}, base, o); for (const k of NEST) if (o[k] !== null && (base[k] || o[k])) s[k] = Object.assign({}, base[k], o[k]); s.armor = s.armor || {}; s.rico = s.rico || {}; s.pref = s.pref || {}; return s; };   // (null: none, a lorry's fire)
  for (const k in UNIT_KINDS) UNIT_SPEC[k] = merge(UNIT_KINDS[k], { kind: k });
  for (const id in UNIT_VARIANTS) {
    const v = UNIT_VARIANTS[id], K = UNIT_KINDS[v.kind]; if (!K) throw new Error('variant ' + id + ': no kind ' + v.kind);
    if (UNIT_SPEC[id]) throw new Error('variant ' + id + ': the name of a kind');
    UNIT_SPEC[id] = merge(K, Object.assign({ id }, v)); (UNIT_LIST[v.side][v.kind] || (UNIT_LIST[v.side][v.kind] = [])).push(id);
  }
})();
/* a variant of a side's role (an id): the only one there is, else drawn by weight — from a stream of its own, so a new model does
   not shift every other random draw (the tests' scenarios); under the tests (their uuid stream is there) it starts the same each run */
const VARIANT_RNG = mulberry32(self.__uuidRandom ? 1 : Date.now() >>> 0);
const ALLY_VARIANT_RNG = mulberry32(self.__uuidRandom ? 2 : (Date.now() ^ 0x9e3779b9) >>> 0);   // (the allies' draws a stream of their own: a new allied model shifts none of the enemy's)
function variantFor(side, kind) {
  const L0 = UNIT_LIST[side][kind]; if (!L0) throw new Error('no ' + side + ' ' + kind);
  const L = L0.filter(id => !UNIT_SPEC[id].max || UNITS.reduce((n, u) => n + (u.alive && u.spec.id === id ? 1 : 0), 0) < UNIT_SPEC[id].max);   // (max: that many alive at once)
  if (L.length === 1) return L[0];
  let s = 0; for (const id of L) s += UNIT_SPEC[id].w ?? 1;
  let r = (side === 'ally' ? ALLY_VARIANT_RNG : VARIANT_RNG)() * s; for (const id of L) if ((r -= UNIT_SPEC[id].w ?? 1) < 0) return id;
  return L[L.length - 1];
}
