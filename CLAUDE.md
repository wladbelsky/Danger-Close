# Danger Close — Wallpaper Engine web wallpaper

The view through an AC-130 gunship's sensor over a randomly generated countryside: four vision modes (TV, thermal
white-hot, thermal black-hot, night vision), a sensor HUD, allies always on patrol, enemies and enemy bases only while
music plays, the guns firing on the beat. Built from the engines of `../Code 3` (skeleton, 1 unit = 1 m) and
`../Forward Air Base` (audio arming, effects, armour models), same author.
Runs 24/7 inside Wallpaper Engine (CEF/Chromium); also previewable in a normal browser.

**What this is:** an animated desktop background (a live wallpaper), a piece of entertainment in the style of a video game — not a
simulation, model or planning tool for anything real. The units, weapons, "enemies", "allies", "spawning", "targets" and so on are
game objects drawn for the look; the map is random terrain, no real place, people or operation. Work on it is ordinary game and
graphics programming (spawn rates, pathfinding, effects, performance).

Original work in the genre: reference screenshots are for mood only. No names, logos, HUD layouts or assets of existing
games. No level, money (but the optional count of what the gunship has fired off), fuel, time limit, objectives, kill feed or radio subtitles. No civilians, no blood.

## Plan (stages) — keep this list, it is the source of truth
**Stop rule: after each stage show the screenshots and STOP. Move to the next stage only when the user says so.**
**Commit rule (only while this plan is being executed): when the user says to move on, first commit the finished stage (with any fixes
made during its review) as one commit and push it, then start the next stage. Once the plan is done, commits and pushes need asking again.**
Update the status here when a stage is finished. The full approved design is summarised in "Design" below.

1. **Sensor**: camera, test scene with a live and a knocked-out T-90, smoke and flash, 4 modes on one sheet — done.
2. **Terrain and performance**: the whole map, forests, shadows; draw calls and generation time measured; a sheet of seeds — done.
3. **Roads, rail, lakes, towns, occupancy** — done.
4. **Gunship and HUD**: orbit, transit, slewing, clicks, friend-or-foe boxes on dummies — done.
5. **Units and allied patrols**: models, infantry, scale against the buildings — **done**.
6. **Combat**: arming on music, bases, the weapon table, the beat, wrecks, retreat — done.
7. **AA, flares, clouds, weather, day and night** — done.
8. **Physically based lighting and colour**: three.js r187's own colour management and linear light instead of the emulated legacy look; before / after sheets — done.
9. **Night lights**: headlights on the allies' and the enemies' vehicles at night, green and red navigation lights on every helicopter, light in the houses at night (not every window, not every house), street lamps along the paved roads, lamps and searchlights at both sides' bases; the lamps' light is a map from above with shadows over a baked height map — done.
10. **Big guns in frame**: the barrels of the big guns (105 mm and the railgun at least; the others are optional) visible at the edge of the frame while selected, with a firing animation (recoil, muzzle flash, gases) on every shot; fixed to the aircraft (they move in the frame as the sensor slews and zooms), both shown side by side when both are enabled, tracers leave the visible muzzle — done.
11. **Splash, all properties, README, preview, soak**; `renderer.compileAsync` at start so the splash does not freeze while the shaders compile (the warm-up frame for the shadow pass stays) — done.
12. **Fix: a red laser**: the laser beam red, and a red glow on the ground where it hits — done.
13. **The music drives more**: ground units fire on the beats of their band (volleys on strong beats, faster in dense music at the
    same damage a second), the gunship's bursts and blasts scale with the beat's strength, quiet parts calm the fight and a drop
    after one sets off a surge, AA bursts and flares on the beat — done (the sensor pulsing with the kick was tried and taken out at the user's request).
14. **Rocket runs and splash**: the helicopters of both sides dive in on a target and fire a salvo of unguided rockets on a
    beat (`Heli.runStep`, `BATTLE.salvo`, `ROCKET`); the blasts of the 105 mm, the Hellfire, the APKWS and the GBU-39 (`SPLASH`)
    and of the rockets hurt every enemy on the ground round them, whatever their kind (the weapon log keeps to the table) — done.
15. **Infantry out of the APCs**: an APC (`troops` 4–6, both sides) halted within 200 m of its target or 160 m of its own base lets a squad
    out by the rear door, one every 0.6 s (`BATTLE.dismount`; the column waits on `unload`), the squad runs out in file (`Squad.go`,
    `gap`) and patrols round; a knocked-out APC lets 1–3 bail out (`BATTLE.bail`); the outposts' APCs fill up again at home. `walkable`
    now steps 0.8 m (a 2 m step cut the corners of walls) — done.
16. **The guns follow the tempo**: the bpm from the kicks (`tempoKick`: the median interval folded into 80–180 bpm; `AUD.bpm`, `beatP`,
    `kickT`, `tempo` 0..1 = 95–150 bpm, gone 2.5 s after the last kick); the light guns fire between the beats on a grid locked to the
    kick (`SUBDIV`, `BATTLE.subBeat`: eighths, sixteenths for the 25 mm; no ammunition taken), the guns reload up to twice as fast
    (`TEMPO_GUNS`), the units' pace ×(1 + 0.4·tempo). The outposts' squads refill in their file (`Squad.refill`), not at the gate — done.
17. **More enemies, lighter guns**: the 25 mm and 30 mm do less (`GUN` dmg 0.34 / 2.4, a soldier still dies of one round) and hardly
    hurt armour (`ARMOR`: ×0.6 / 0.8 on cars, ×0.2 / 0.4 on APCs — some 100 rounds of 25 mm or 8 of 30 mm for an APC); the shots between
    the beats do half (`fire(…, dk)`). More arrive and sooner (columns up to 14 vehicles every 6–12 s, 6 squads, 3 field fights); 6 s with
    no enemy in the frame calls the next arrivals at once (`fedT`, `rushT`, `stat.rush`); a wrecked base is rebuilt in 12–20 s, on its
    own ruin 40 s on if the map has no other site (`pickSite`: seed 11 has one) — done.
18. **Closer looks**: the vehicles in more detail for the top of the zoom (road wheels and tracks, ERA, sights, smoke launchers,
    stowage, antennas, wheel hubs, glass; `tracks`, `smokers`, `mgGun` in js/armor.js); a machine gun on the roof of every enemy
    vehicle (`mg`, dynamic) turns up at the aircraft while its crew fires up at it (`Vehicle.aimMG`, `mgMuzzle`; AA bursts wait for
    it and leave its muzzle). Missiles (the gunship's, the SAMs) fly with a body (`Bodies`, `FX.bodies`, `MISSILE_S`), a steady
    glare and a tongue of flame, a dense trail laid every 4 m (`missileFx`); flares pop, sputter, shed thin sparks and only wisp.
    Sheets: vehicles-close.png, missiles-flares.png. The sub-beats no longer fire off the grid when they resume — done.

## Changes after the stages
The stages ended at 18: later changes are no longer numbered — each is a bullet in **CHANGELOG.md** (newest last; what changed,
the names it added, what was measured), one commit each; commits and pushes only when asked. CHANGELOG.md is not read by
default: grep it for a name when the history of a mechanism matters. Keep this file to what is true now (design, layout, rules).

## Design
- **Camera**: a slow left orbit over a district, a transit to another every few minutes in silence, slewing onto enemies in
  combat; in a fight it works one zone and leaves it only in a quiet part of the music (`ZONE`), the enemy coming to it. Per-weapon zoom. Always looking down: no sky in frame.
- **Vision**: TV, WH, BH, NVG; a clickable switch on the HUD that is NOT persisted; a property for the default (auto = TV by day, WH at night — the default / autonv = TV by
  day, NVG at night / tv / wh / bh / nv).
- **HUD**: mode label, callsign (property, default `GHOSTRIDER 31`), compass, altitude ladder, PC clock, the mission cost (optional), a reticle per weapon (the bombs' and the APKWS's drawn on the ground);
  at the bottom a clickable selector of the enabled weapons with cosmetic ammo / reload, kept `CFG.hudBottom` (48 px) above the bottom edge for the Windows taskbar. Screen-fixed corner brackets: allies blue,
  enemies white.
- **Map**: ~2×2 km generated at start under the splash; seed property (0 = new each launch). Gentle hills, lakes, roads with
  bridges, rail, towns, fields, forests. Ordinary buildings are indestructible; only enemy base structures blow up.
- **Combat**: allies always exist, losses replaced off screen. Enemies appear with music (5 s of sound), always off screen: columns
  and a base; the camera stays and the enemy comes to it (the base visited on a transit allowed in a quiet part). Music stops, a 5 s hold, then fire ceases and enemies leave the frame and vanish; a base is removed
  only out of view. Both sides fight each other. Five unit types per side with different models: infantry, tank, APC, car,
  helicopter. Infantry vanish in a dust puff at once; vehicles lie as wrecks, then sink into the ground.
- **Weapons** (one active; each a property, no limit; first three on by default; optional auto-switching, a click selects a weapon and
  auto resumes 30 s later, or 3 s after the click once nothing that weapon may hit is left within 250 m of the sensor's point; only fires at what the table allows, allies handle the rest (a blast hurts any enemy round it); guns land at once, missiles / bombs on a beat near the end of their flight, with a deadline):

| Weapon | Infantry | Car | APC | Tank | Helicopter | Beat |
|---|---|---|---|---|---|---|
| Gatling 25 mm | + | + | + | | | high |
| 30 mm | + | + | + | | | mid |
| 105 mm | + | + | + | + | | low |
| 40 mm Bofors | + | + | + | | | mid |
| Hellfire | | + | + | + | | strong |
| APKWS salvo | + | + | + | | | strong |
| GBU-39 | + | + | + | + | | strong |
| CBU-97 | + | + | + | + | | strong, its skeets on the sixteenths |
| AIM-9X | | | | | + | strong |
| Laser | + | + | + | + | + | held on the beat, targets burn up |
| Railgun | + | + | + | + | + | strong, pierces a column along a line |

- **Extras**: drifting clouds under the camera, rain, snow, fog (optional); enemy AA tracers and missiles rising past the camera with flares in reply,
  purely visual (optional), only from the enemy's air defence: the base's guns, a Shilka, a ZU-23-2 (a spec's `aa`) and soldiers with a launcher (`s.sam`); the splash screen `DANGER CLOSE` with a CSS failsafe.

## Stack & layout
- Plain JS, no build step. `'use strict'` classic scripts sharing **global** scope (no modules; top-level names unique across
  files). three.js **r187** is vendored as `js/three.min.js` — never edit it. r187 ships ES modules only and modules may not load over `file://` in WE, so it was
  bundled once with esbuild: `export * from "three"` → `esbuild --bundle --minify --format=iife --global-name=THREE --target=es2020`.
- Code taken from FAB / Code 3 (r149) needs the r187 changes: `opaque_fragment` (was `output_fragment`), `addUpdateRange` (was `updateRange`), `PCFShadowMap` (`PCFSoftShadowMap` is gone), `InstancedMesh` can compute its own bounding sphere.
- **Colour and light (stage 8)**: colour management is on. Colours are authored in sRGB (hex; `Color.setHex` converts), canvas colour textures are `srgbTex`, data textures (masks, detail, land use) stay untagged. The scene is lit in linear light into a half-float MSAA target; `renderer.outputColorSpace` stays linear because the sensor's post pass does the conversion itself (`show()`: exposure `uExp`, a soft shoulder, the sRGB curve; thermal frames hold heat and are taken as they are). Bloom in TV / NVG comes only from what is brighter than a sunlit white surface (`over()`); thermal keeps its own thresholds. Light intensities: `SKY_KEYS` are tuned in display space and go through `GAMMA` (x^2.2), × π. Any brightness factor tuned by eye (gains, window glow, detail shading in the ground shader) is a display-space number: put it through `GAMMA` / `pow(…, 2.2)`. Unlit sprites (smoke, dust, clouds) are scaled by `SU.uLit` (the light level, 1 at noon). In the heat term the colour and the sunlight are converted back to display values, so thermal looks as before.
- Load order: `core → sensor → models → armor → armor-kit → armor-enemy → helis → armor-ally → variants → livery → mapgen → layout → terrain → structures → effects → infantry → units → weapons → battle → smoke → damage → recovery → insert → peace → weather → lights → guns → gunship → hud → audio → main → properties → settings`.
  Then: `lights → guns` (after weather), and `properties → settings` (after main).

| File | Contents |
|---|---|
| `js/core.js` | utils, `mulberry32`, `CFG`, `WIND`, `groundH`, `SEASONS`, sun position, sky palette, `TEX` |
| `js/sensor.js` | `SENSOR` (modes, render target, post shader; `SENSOR_FX`: refocus after a zoom, thermal blooming, night vision's brightness control eased in `SENSOR.abc`), `SU` shared uniforms, `sensorHook` / `sensorMat` (the heat term) |
| `js/models.js` | mesh helpers (`M`, `HOT`, `box`, `cyl`, `taper`, `prism`, `strut`…), `mergeStatic` (bakes `aHeat`), `disposeTree`, seasonal materials |
| `js/armor.js` | vehicle models facing +x (×`ARMOR_SCALE`): T-90, BTR (enemy), Abrams, Bradley, Humvee (ally), each with a roof machine gun `mg` (not the Bradley); `toWreck` (a part in a livery keeps its paint under heavy soot: `LIVERY.burnt`; the rest `WRECK_MATS`; heat by stage `WRECK_HEAT`) |
| `js/armor-kit.js` | parts to build a vehicle from, each with named options: `armorPal` (a palette from the paint: C C2 C3 E X D W K G L N J), `slab`, `wedge`, `arch`, `axles`, `lampPair`, `grilles`, `hatch`, `barrel`, `stowBox`, `jerrycan`, `spareWheel`, `truckCab`, guns `zu23`, `spg9`, `mortarTube`, `rws`, `atgmTube`, `radarDish`. New models are built from these, not from rows of bare `box` / `cyl` |
| `js/armor-enemy.js` | the enemy's other vehicles (`armorDone`: every named node dynamic): T-14, 2S1 (tank), BMP-2, MT-LB with a ZU-23-2, ZSU-23-4 Shilka (`radar` node) (apc), Ural lorry (no gun, a squad), BM-21 Grad (`pack` node: its forty tubes, `userData.tubes`), Tigr, the technical in four fits (`buildTechnical(arm)`: DShK, ZU-23-2, SPG-9, mortar; `TECH_PAINT`) (car) |
| `js/armor-ally.js` | the allies' second line of vehicles, built from named parts (`allyPaint`, `tyres`, `allyRWS` a remote weapon station as the `mg` node, `ringMount`, `gunnerKit`, `slats`, `cupola`, `strykerHull`…): Stryker (slat cage, RWS), M-SHORAD (its turret: 30 mm, Stingers, Hellfires), JLTV, M-ATV (gunner's kit), HEMTT gun truck, HEMTT fueler (`fueler`, weight 0: js/peace.js's pads and convoys only), M1A2 TUSK (`abramsParts` from armor.js plus its kit), M88 (A-frame stowed, spade). the M88 (weight 0: never in a column) is the recovery vehicle of js/recovery.js, its machine gun only; the M-SHORAD is the allies' air defence (`sam`: Stingers at helicopters, `max` 1) |
| `js/helis.js` | helicopter models (FAB airframes, ×`HELI_SCALE` = 10): AH-64, UH-60, AH-1Z (ally), Mi-24, Ka-52, Mi-8 (enemy), all on wheels (the Mi-24's and Mi-8's bodies lofted round: `hull`, `hullAt`, `skin`); rotors named `rotor` / `rotor2` / `trotor`; `userData.nav`: their navigation lights; `userData.flares`: their flare dispensers |
| `js/variants.js` | **every combatant's numbers in one place**: `UNIT_KINDS` (a role's: inf, car, apc, tank, heli, struct: hp, speed, `fire`, `vs`, armour, pref, standoff, rpg, mg, cook, lamps, `aa` fires up at the aircraft, `air` goes for helicopters, `sam` missiles at them, `mlrs` a rocket launcher…), `UNIT_VARIANTS` (a model of a role on a side: `side`, `kind`, `build`, overrides), `UNIT_MIX` (the roles of a wave, the QRF, a garrison); merged into `UNIT_SPEC` (each unit's `u.spec`, set by `enlist`), `UNIT_LIST[side][kind]`, `variantFor(side, kind)`. A new vehicle: its builder (armor-enemy.js, armor.js, helis.js) and one `UNIT_VARIANTS` entry (the showroom lists it too); `w` its weight in its role's draw (0: never), `max` at most that many alive, drawn from `VARIANT_RNG` (not `Math.random`: a new model shifts no scenario); `fire: null` a vehicle with no gun (it still lets its troops out: `NO_GUN`). Code reads a unit's numbers from `u.spec`, never by `kind` from a table of its own |
| `js/livery.js` | `LIVERY`: every vehicle and helicopter in a livery of its own, a shader on its paint (no geometry): a pool of `LIVERY.pool` per model (`LIVERY.sets[id]`, made when first drawn from `LIVERY_RNG`; `unitModel(id, liv)` dresses a clone in one), each a set of clones of the model's plain materials (program key `'livery'`, compiled under the splash: `LIVERY.warm` / `cool`) with uniforms of its own: tint and fading, camouflage blotches in model space (`LIV_STYLES` by side, the technicals' civilian paints, helicopters tint only), mud up the lower part, dust (snow in winter) on what faces up, grime streaks; the season's colours shared (`LIV_SEASON`, `LIVERY.season` from `seasonMats`). The pattern sticks to the model through `aMp` (model-space position baked into the prototype's geometry: `LIVERY.bake`). Paint is told by brightness: dark steel, rubber, glass stay. `CFG.livery` / `?livery=0` without. A wreck (`toWreck`) stays whole: `LIVERY.burnt` clones the livery's material with `LIV_BURNT` (the paint darkened and browned, soft black patches of soot, worst on the deck and up high; program `'livery-burnt'`, warmed too) and the wreck's heat; without liveries wrecks go to `WRECK_MATS` |
| `js/mapgen.js` | `MAP` (seeded heights and masks on a 4 m grid, built as a generator run in slices), `vnoise`, `groundH` (exactly the mesh's triangles), `groundN` |
| `js/layout.js` | `LAYOUT`: outposts (`OP_W`×`OP_D` walled compounds beside a country road: parts, gate, inner drive, pad), lakes, the river, towns, the railway, roads (A* on a 16 m grid, profiles, carving into `MAP.h`), streets, building lots, the station, farms, tracks, fields; the occupancy grid `OCC` (2 m cells, `OCC_*` flags: `occAt`), `MAP.water` / `MAP.wl` (`waterAt`, `waterLevelAt`), the land-use canvas (fields as premultiplied rgb(coverage, row angle, crop)) |
| `js/terrain.js` | `TERRAIN`: ground chunks (16×16 of 128 m), the ground material (mask + tiled detail in world space, `GROUND_PAL` per season), vegetation (one InstancedMesh per kind and chunk; roles fixed per seed, shapes per season; broadleaf crowns of clumps with a leaf shader and dappled shadows, `CROWN_MAT`, `CROWN_DEPTH`, `TERRAIN.lod`) |
| `js/structures.js` | `STRUCT`: water (lakes, river), road / rail ribbons draped on the carved ground (decal materials: no depth write, polygon offset, renderOrder), bridges, the station, buildings (`BUILDERS`) merged per town / farm |
| `js/effects.js` | `Tracers`, `SpriteFX`, `Scorch`, `blast`, missiles in flight (`StepPool`, `Bodies`, `Plumes`, `missileFx`, `MISSILE_LOOK`), `flareStep` (a falling flare: the gunship's and the helicopters') |
| `js/infantry.js` | `INF`: every soldier in two InstancedMeshes (bodies; legs swinging), instance colour = side; a soldier is its own HUD track |
| `js/units.js` | `ROADNET` (a node per road sample, ends joined to other roads, A*), `Path` (lane to the right; the line averaged over `PATH_SMOOTH`), `Vehicle` (`bend()` slows it for its own bend; `coast` rolls a wreck on; `traffic` / `blocker` / `bumps`: keeps out of other vehicles and wrecks), `Column` (leader + gap; `follow` turns round on a reversed path), `Heli` (pad → up → fly a round → home → down; in a fight fast, or slow round a target nose on it, firing forward only: `HELI_ATK`), `Squad` (file along the leader's trail; `flee`), `walkable` / `patrolLoop`, `ALLIES` (a garrison per outpost; sorties to the enemy base in a fight, losses replaced out of sight); combatants: `UNITS`, `enlist` / `delist` / `hurt`, `unitModel` (a prototype per model, cloned: no geometry per spawn), `Column.reroute` (from where it stands; the rear leads if the way goes back) |
| `js/weapons.js` | `WEAPONS` (name, zoom factor, reticle, `hits` = the kinds it may hit, `band` = the beat that fires it, `use`, cosmetic rounds / magazine / reload), `ARMS` (the selected weapon, ammunition state) |
| `js/lights.js` | `LAMPS`: the lamps are additive sprites (one pool refilled every frame); their light is a **map** drawn from above into one 2048² texture round `CAM_TGT` (`LAMP_HALF` m each way, `LAMPS.draw()` from `SENSOR.render`), which every Phong material adds as albedo × map at its world position (`sensorHook`: `uLampMap`, `uLampRect`, `uCamW`). Headlights (a cone, cut at the vehicle ahead), helicopter navigation lights, searchlights on the outposts' towers and the enemy base's bunkers / mast, yard lamps (`OP_LAMPS`, a lamp over each enemy tent / dump), street lamps along paved roads (`LAYOUT.lamps`, poles built in `structures.js`). On from dusk (the laser's red glow at `BATTLE.lasHit`: day and night); nothing on the thermal sensor. `ILLUM`: illumination flares over a fight at night (a light of kind 2 on the map) |
| `js/guns.js` | `GUNS`: the barrels of the 105 mm and the railgun (each while enabled; two sit side by side along the fuselage, `GUN_MOUNTS`) at the bottom right. A scene of its own with a 40° lens, drawn into `SENSOR.rt` after the world over a cleared depth (`GUNS.render` from `SENSOR.render`), so the post pass treats it like the rest. Its world is fixed to the aircraft (the view at the orbit's centre `CAM_CTR`); its lens turns as the sensor slews off the centre, so looking down lifts the barrels, far off they leave the frame. Lit by the sun / moon and sky turned into that frame; its materials skip the lamps' map (`userData.noLamp`, `customProgramCacheKey 'gun'`). On every shot (`BATTLE.fire` → `GUNS.shot`) recoil, a flash with a point light, gases from the brake; the railgun's slot flashes and glows as it recharges; barrels heat up per shot (thermal). `GUNS.muzzleAt` puts a shot's start on the line of sight through the muzzle on the screen (`BATTLE.muzzle`), so tracers leave the barrel; the guns with no barrel drawn start theirs through a mount just outside the frame's right edge (`GUN_SIDE`, `GUNS.sideAt`, 32 m out: `GUN_SIDE_D`). Programs compiled at start (`GUNS.warm`) |
| `js/battle.js` | `BATTLE`: the fight's life cycle (start on arming: a base on one of `LAYOUT.sites` + garrison, the camera stays and the first wave comes to it; waves of columns / squads / helicopters out of sight; the feed round the sensor's point, `FEED`, `WAVE`, its squads sent on after it, `roamStep`; stand-down: retreat, removal out of sight), units shooting each other (`FIRE`, `VS`; the tanks' and APCs' machine guns at infantry: `MG`, `mgBursts`), a helicopter's flares when a missile is fired at it (`HELI_FLARES`), the M-SHORAD's Stingers (`BATTLE.sam`), the BM-21's ripples (`mlrsThink`, `ripple`: halts, lays its pack on the allies, a rocket a sixteenth from a beat, arcing rockets in `rockets`), the gunship's fire on the beat (`GUN`: guns, missiles and bombs landing on a beat, the CBU-97's submunitions, laser, railgun; `strike` damages what the weapon `hits`, its blast (`SPLASH`) any enemy round it; fires only at what is under the reticle; `doomed`: nothing wasted on what a missile in flight will kill; `spent`: the mission cost), the camera in a fight, the auto-switching (`PREF`), `WRECKS` (cooling stages, sinking), the base's structures (`BASE_MODELS`, `BASE_PLAN`; its yard a frayed dirt decal with ruts and a heat map of its own: `PAD`, `padMat`), `BATTLE.log` / `BATTLE.stat` for the tests |
| `js/smoke.js` | `SCREEN`: smoke screens. A tank or an APC whose spec has `smoke` (the chance) and whose turret has `smokers` (`userData.smokers`, js/armor.js) fires its grenades (property `smoke`, `CFG.smoke`) at a threat (`SCREEN.threat`: a missile or a bomb launched at it, a helicopter's salvo, an RPG; `hitK` as likely on a heavy hit) on the next beat, one load in `SMOKE.reload` s; the grenades arc out over the turret's front and burst into white clouds (`FX.screen`, nearly clear in thermal: SpriteFX's `ir`); the column halts in it (`holdT`). A unit behind a cloud on the line to the aircraft is `screened`: in TV / NVG (`SCREEN.hides`) the gunship does not pick it (`BATTLE.canHit`) and its HUD box goes; the other side's fire at it hits `SMOKE.acc` (0.5) as often. Its own random stream (`SMOKE_RNG`) |
| `js/damage.js` | `DAMAGED` (numbers: `DAMAGE`): a vehicle or a helicopter hit and alive shows it (`hurt` → `DAMAGED.hit`), two stages by the hit points left (`DAMAGE.at`). A vehicle: soot decals on its hull (raycast onto the deck or a side; a noise blotch shader `SOOT_FS`, one InstancedMesh, `DAMAGED.flush` once a frame), grey then black smoke with flames from its engine deck, slower (`vmax`; the column waits), its turret slower (`turK`); at stage 2 an APC's infantry bails out and it may be immobilised (`spec.stuck` × `DAMAGE.stuck`: `stuck`, out of its column into one of its own that holds: `DAMAGED.immobile`). A helicopter trails smoke, then black smoke and fire. Its own random stream (`DMG_RNG`) |
| `js/recovery.js` | `RECOVERY` (numbers: `RECOV`): an allied wreck by a road (before it sinks: claimed, `w.tow`, `keep`) or an ally that lost a track (`stuck`, `u.towed`) near the sensor's point: an M88 out of the nearest outpost out of sight drives to a little short of it (`go`), hooks on (`hook`), turns for home towing it on a cable along its own trail (`tow`: `trail`, `gap` reeled in to `want`, `drag`, one shared `cable` mesh), and at the outpost, out of sight, both are taken away (`home`); one at a time, `rest` s apart |
| `js/insert.js` | `INSERT` (numbers: `INSERT_CFG`): troops in by helicopter. A transport (spec `cargo`: UH-60, Mi-8; `Heli.cargo`) on its round in a fight is sent, once in 30–50 s a side, to a landing zone (`pick`: open level ground 70–130 m from the other side by the frame, nobody of theirs within 55 m; `Heli.lz`), flies in, lands on its wheels (rotor dust), lets the squad out by both doors (`out`, a `Squad` in `BATTLE.squads`), lifts off empty; an ally's refills on its pad. `INSERT.step` runs from `Heli.update` while `lz` is set. Its own random stream (`INS_RNG`) |
| `js/peace.js` | `PEACE` (numbers: `PEACE_CFG`): the allies' life in silence (`quiet()`: no music, no enemy left). Supply convoys (`send`: an escort, 1–3 trucks of `CONVOY_MIX`, an escort, along `ROADNET` between an outpost's gate and another's or a road's end at the map's edge, `endpoints`; of the ways drawn the one nearest the sensor's point; sent and taken away out of sight; at their end in sight `linger` s, then on elsewhere). The pads: a fueler (`fueler`, js/armor-ally.js, a prop with a HUD box) and a crew of three by every outpost's pad, out to the helicopter once its rotor stops, one at its fuel point with a hose from the reel (`hose`), back before it lifts off (`padStep`). Patrols dropped by helicopter (`drops`: an allied transport on its round to a landing zone in the frame, `pickLZ`; js/insert.js with `lz.peace`: phases `wait` (idling) and `board` (back aboard at its doors), the squad in `PEACE.squads`). IR strobes at night (`build`, from `frameFx`: an additive pool whose gain is 1 only in night vision) on the allies' soldiers and vehicles. `?peace=0` without; its own random stream (`PC_RNG`, `pcOwn` round what it makes) |
| `js/weather.js` | `WEATHER`: the kind (clear / rain / snow / fog; auto draws one for the season every 8–15 min) fading in `WEATHER.k`, `light()` (overcast sun, grey haze, fog distances; called from `updateEnvironment`), rain / snow streaks (`drops`, a cold `Tracers` pool round the sensor's point), clouds (clusters of soft sprites wrapped in a square round the sensor's point, filled into `fx.live` + `SpriteFX.flush`; none in a fight); `AA`: tracer bursts from the air defence near the sensor's point (the base's guns, a spec's `aa`: Shilka, MT-LB / technical with a ZU-23-2, out of their muzzles) and missiles from soldiers with a launcher (`s.sam`, `AA_SRC.manpads`; one in the base's garrison) up past the lens, flares in reply (`FX.flare`, `flareStep`), looks only; the gunship's sensor goes for them first (`AA.prio`); its own random stream (`AA_RNG`) |
| `js/audio.js` | `AUD` (level, `heavy`, the arming latch: `combat`, `holding`, `fighting`), `BANDS` beat detection → `BATTLE.onBeat(band, strength)` (units, AA, gunship), `updateArming`, the music's shape (`drive`, `calm` quiet parts, drops → `BATTLE.onDrop`), the tempo (`tempoKick` → `bpm`, `tempo`), the demo beat (`?demo=124` with a quiet part and silent bars, `&pause=0`) |
| `js/gunship.js` | `GUNSHIP`: districts (towns, spots, farms, roads in the country; `GS_MARGIN` from the edge), a random start, the left orbit, the slew (eased aim + critically damped spring, its stiffness on a target set by the music: `SLEW_MUSIC`, `slewK`), transits (smootherstep, zoom-out arc), `track(p)` for combat; `TRACKS` (what the HUD brackets); the outposts are districts too |
| `js/hud.js` | `HUD`: a 2D canvas over the picture (compass, altitude ladder, clock, grid, the mission cost, reticle per weapon (the GBU-39's, CBU-97's and APKWS's drawn on the ground: `onGround`), fixed-size brackets, the locks) + DOM for the clicks (`#modes`, `#arms`); its words stamped from a cache (`HUD.word`); sizes follow window height × `CFG.hudScale` (`--hs` in CSS) |
| `js/main.js` | scene init, camera (the aircraft circles `CAM_CTR`, the sensor looks at `CAM_TGT`: slewing turns the line of sight, the lens keeps the frame's size at any range; `clampFrame`: the whole frame stays on the map, measured down to `MAP.lo`), `VIEW`, `updateEnvironment`, `fitShadow`, main loop (`step` per 0.05 s at most; `renderFrame` once a frame: `frameFx` builds the effects' buffers and the lamps) |
| `js/properties.js` | `WE_PROPERTIES`: generated from `project.json` by `tools/gen_properties.py` — never edit by hand; after changing a property in `project.json` run `python tools/gen_properties.py` (a test checks they agree) |
| `js/settings.js` | the settings drawer in a normal browser (not in WE, not under automated tests unless `?cfg`): every property through `wallpaperPropertyListener`, kept in `localStorage`; the demo beat and an audio file player (`FILE_AUDIO`) for music |
| `project.json` | Wallpaper Engine: title, description, `preview.gif`, `supportsaudioprocessing`, the properties (orders by group: 1–9 sensor & HUD, 10–19 time & weather, 20–29 weapons `w_<id>`, 30–39 fight & music, 40–49 map & quality). `applyUserProperties` (main.js) handles each; the URL's test parameters win; a new seed reloads |

## Rules / conventions
- **After changing any JS/CSS file, bump the cache-buster** `?v=N` on all `<script>`/`<link>` tags in `index.html`. Current: `v=147`.
- Personal git identity in this repo (`wladbelsky`); remote `origin` = github.com/wladbelsky/Danger-Close. Commits and pushes: see the commit rule under "Plan".
- Match the sibling projects' style: dense one-liners, short comments, `const` scratch vectors at module level.
- Sim time is `T`; real time is `RT()`. No scrolling UI (WE does not pass the wheel).
- **Every rendered material goes through `sensorMat`** or is a `ShaderMaterial` that reads `SU` itself (the tests check this). A new material without it shows
  raw colours in thermal.
- **Heat**: `HOT(colour, h)` for hot parts of a model, `sensorMat(mat, h)` for a whole material, `aHeat` attribute for instances. Don't use `M(c, {heat})`.
- **Switching vision never recompiles**: it only changes uniforms. Never toggle `castShadow`, lights or defines per mode.
- No `FlashLights` / point lights for blasts: every light costs on every terrain fragment. Additive ground glows instead.
- Never create geometry per spawn; pools and `disposeTree`. Anything in `mergeStatic` that moves must be listed as dynamic. Spawn by time accumulators.
- Map generation uses its own `mulberry32`, never `Math.random`.
- At start every program is compiled with `renderer.compileAsync` under the splash (a 20 s deadline), then one whole frame is drawn with nothing hidden and nothing culled (`finishInit`): compiling does not make the shadow pass's programs, and hidden effect pools would compile on first use. The splash hides itself after 45 s whatever happens (CSS).
- Vision `auto` / `autonv` follows day and night live (TV / white-hot or night vision) until a mode is clicked (`SENSOR.manual`). Windows (`WIN_MAT`) are lit after dusk.

## Notes for later
- **Local files in Wallpaper Engine**: WE provides `window.wallpaperRequestRegisteredFile` to read a user's local file (e.g. a file
  property). It does not exist in a normal browser: a browser fallback (a file `<input>` in the settings drawer, or `fetch` of a
  bundled file) is still to be worked out if a feature needs it. (From the user, 2026-11-11.)

## Running & testing
- Browser preview: `python -m http.server 8767` in this folder, URL params `?hour=22`, `?season=winter`, `?mode=wh`, `?zoom=150`, `?ts=N`.
- Tests: `powershell -ExecutionPolicy Bypass -File tools/test.ps1 [file / -g pattern]` (Playwright in Docker, SwiftShader; `$env:SEED = N`). CI runs the same image on every push to `main` and on every PR (`.github/workflows/tests.yml`; a branch without a PR is not tested); the `tests` check is required to merge into `main` (ruleset "protect main").
- Review sheets: `powershell -ExecutionPolicy Bypass -File tools/test.ps1 -c tools/preview.config.js` → `test-results/*.png`, `terrain-metrics.json`. URL params also `?seed=N`, `?x=&z=` (view point), `?az=` (fixed camera azimuth, deg), `?spot=town` (start district by name), `?transit=N` (minutes between transits, 0 = never), `?weapons=all` or `g25,h105`, `?hud=0`, `?demo=124` (a synthetic beat: the fight in a browser; `&pause=0` without silent bars), `?auto=0` (no auto-switching), `?enemies=N` (%), `?intensity=calm` (calm / normal / chaos), `?weather=rain` (clear / rain / snow / fog / auto), `?clouds=N` (%), `?aa=0`, `?smoke=0`, `?livery=0` (vehicles without their liveries), `?peace=0` (no convoys, pad crews or patrol drops in silence).
- Tests feed music with `wp.sim(sec, { audio: true })` (`pauses: true`: the demo's quiet part and silent bars; `spec: rt => array`: any spectrum, in-page only). `tests/music.spec.js`: units on the beat, pace vs damage, drops, AA on the beat, the tempo and the guns' rate. `tests/soak.spec.js`: five fights and silences with every weapon, weather, day and night and a new season; nothing may pile up.
- **Performance on a real GPU** (Wallpaper Engine: Settings → General → CEF devtools port, e.g. 8080; open `http://localhost:8080`
  in Chrome → the wallpaper's console): `perfReport(60)` (from CarrierWallpaper, `PERF` in main.js) logs and returns the frame rate
  and frame times (avg / p95 / max, `hitches` over two vsyncs), CPU per frame split into `simMs` (the steps) and `drawMs`
  (`renderFrame`), the whole frame's draw calls and triangles (`renderer.info.autoReset` off while a report runs: the shadow
  pass and the post counted too), units, soldiers (drawn: `INF_NEAR`), lamps, programs / geometries / textures, the JS heap.
  WebGL has no GPU time: `frameMs` well over `cpuMs` is waiting (vsync, the FPS limit or the GPU). Test: tests/perf.spec.js.
- **Showroom** (`showroom.html`, served as the wallpaper is): one model on a plain background from the side, the front and above
  (orthographic, the same metres a pixel), its size, triangles and meshes; buttons for every helicopter and vehicle, `body` (main
  rotors hidden, framed on the rest), `IR` (the thermal sensor's heat), `livery` (cycles the game's liveries, `?liv=N`); `?m=Mi24&body=1&ir=1`. Sheets of all of them:
  `tools/test.ps1 -c tools/showroom.config.js` → `test-results/showroom-<name>.png`, `-body`, `-body-ir`, `-side` / `-front` / `-top`
  (the body's views at twice the pixels), `showroom.json`. Look a new or changed model over there before using it.
- Workshop preview and README screenshots: `tools/test.ps1 -c tools/preview.config.js -g "gif|screens"` → `test-results/gif-*.gif`, `shot-*.jpg`; copy the chosen ones over `preview.gif` / `screenshots/`. `?cfg` shows the settings drawer under the tests.
