# Breakwater Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build Breakwater, an endless 3D jet ski survival racer with an FFT ocean, as the third Browser Arcade game.

**Architecture:** One HTML file with two scripts. A classic script `<script id="core">` holds all pure logic (waves, route, physics, AI, combat, saves) on `globalThis.BW`, with no DOM or Three.js, so Node can test it. A module script holds rendering, input, audio and UI. The swell band is simulated on the CPU and uploaded as a texture; chop and ripple bands run on the GPU.

**Tech Stack:** JavaScript, Three.js 0.160.0, WebGL2/GLSL ES 3.00, Web Audio, `node --test`, installed Chrome in headless mode.

**Spec:** `docs/superpowers/specs/2026-12-28-breakwater-design.md`

## Global Constraints

- The game is `breakwater/index.html`; no build step, no downloaded models, textures or sounds. No new packages.
- Import map copied from `cloudbreaker/index.html`: `https://unpkg.com/three@0.160.0/build/three.module.js`.
- WebGL2 with float or half-float render targets; if missing, show a clear message, not a blank page.
- 60 fps at 1080p on a recent integrated-graphics laptop; 30 fps on a recent phone. Physics is a fixed 60 Hz step and never changes with quality.
- Drop detail before dropping frame rate. Local storage only through a try/catch wrapper.
- Units: metres, seconds, radians. +Y up, route runs toward +Z, heading 0 faces +Z, positive heading turns toward +X.
- All gameplay randomness uses `BW.rng(seed)`; `Math.random` is for visuals only.
- Work on branch `breakwater`. Leave the already-untracked `.skoop/` alone. `Dockerfile`, `.dockerignore` and `nginx.conf.template` are the owner's uncommitted files: Task 15 edits `Dockerfile` but does not commit it.

## Review Focus

1. Tab hidden or laptop slept mid-run: the run is paused on return, with no time jump (Task 6).
2. Window loses focus with keys held: the ski does not keep steering or firing (Task 6).
3. Ski upside down or stuck on a bank: it rights itself on the route within 3 s, without ending the run (Task 5).
4. Local storage blocked, as in private browsing: the game plays fully, without saving (Task 14).
5. Graphics context lost mid-run: a clear reload message appears and earned coins are kept (Task 14).

## Files

| File | Responsibility |
|---|---|
| `breakwater/index.html` | The game: styles, markup, core script, module script |
| `tests/breakwater/load-core.mjs` | Extracts the core script and returns `BW` |
| `tests/breakwater/{waves,route,craft,rivals,combat,run,save}.test.mjs` | Node tests of core logic |
| `tests/breakwater/smoke.mjs` | Serves the repo, runs a scenario in headless Chrome, reports result and screenshots |
| `tests/breakwater/smoke/*.js` | Scenarios injected into the served page only |
| `index.html`, `Dockerfile` | Arcade card and deploy line |

---

## Stage 1: Ride

### Task 1: Test harness and swell simulation

**Files:** Create `breakwater/index.html`, `tests/breakwater/load-core.mjs`, `tests/breakwater/waves.test.mjs`

**Interfaces — Produces:**
- `loadCore(): BW` runs the text of `<script id="core">` with `node:vm`.
- `BW.rng(seed): () => number` in [0,1).
- `BW.ifft2(re, im, N)`: in-place, unnormalised, sign +i, on `Float32Array`s of length N².
- `BW.spectrum(kx, kz, wind, dir): number`: JONSWAP energy density with directional spread, 0 at k=0.
- `new BW.Swell({N=64, L=250, seed})` with `setWind(speed, dir)`, `update(t)`, `h`, `dx`, `dz` (`Float32Array` N²), and `sample(x,z): {h,dx,dz}` (bilinear, wrapping).
- `swell.heightAt(x,z): number`: surface height at a world point after horizontal displacement, by 3 fixed-point steps.

Decisions: bands are swell ≥ 10 m wavelength, chop 1.2-10 m, ripple < 1.2 m. Frequencies are rounded to multiples of 2π/200 s, so time wraps at 200 s. `setWind` keeps the same random phases, so waves grow smoothly.

- [ ] **Step 1: Write the failing tests**

```js
test('ifft2 matches a direct wave sum', () => { /* N=8, random input; every cell within 1e-4 of the O(N^4) sum */ });
test('same seed gives the same sea', () => assert.deepEqual(sea(7).h, sea(7).h));
test('sea repeats after 200 s', () => { /* max |h(3) - h(203)| < 1e-2 */ });
test('stronger wind gives taller waves', () => assert.ok(rms(16) > 2 * rms(6)));
test('wind of 8 m/s is rideable', () => { const s = 4 * rms(8); assert.ok(s > 0.6 && s < 2.5); });
test('heightAt inverts displacement', () => {
  // for 200 grid points p: |heightAt(p.x + dx, p.z + dz) - h| < 0.1 at wind 12
});
test('update is fast enough', () => { /* median of 100 updates < 3 ms */ });
```

- [ ] **Step 2:** Run `node --test tests/breakwater/`. Expected: FAIL, `BW.ifft2 is not a function`.
- [ ] **Step 3:** Implement the interfaces. Pack the three real fields into two complex transforms.
- [ ] **Step 4:** Run again. Expected: all pass.
- [ ] **Step 5:** Commit: `feat(breakwater): add swell simulation and test harness`

### Task 2: Route and water field

**Files:** Modify core; create `tests/breakwater/route.test.mjs`

**Interfaces — Consumes:** `rng`, `Swell`. **Produces:**
- `new BW.Route(seed)` with `ensure(s)` (generates to s+900, drops chunks behind s-300) and `at(s): {x,z,heading,halfWidth,base,zone,waveScale}`.
- `route.project(x,z,hintS): {s,lat}`; `lat` is positive to the right.
- `route.chunks: {s0, len:100, buoys:[{x,z,side}], hazards:[], pickups:[], shortcut|null}[]`; `side` is `'L'|'R'|'Y'`.
- `new BW.WaterField(route, swell)` with `recentre(x,z)`, `rowsPerCall=32`, `sample(x,z): {base,amp}`, `height(x,z) = base + amp*swell.heightAt(x,z)`, `data` (RGBA float: base, amp, depth, flow foam), `origin`, `version`.

Decisions: |heading| ≤ 0.9 rad, so the route never crosses itself. Field is 256x256 at 4 m per cell, centred 300 m ahead, rebuilt into a back buffer over several frames, then swapped. Both physics and shader read this field. Shore fade runs from 1 at the route edge to 0.1 at the bank.

| Zone | Half width | Wave scale | Banks |
|---|---|---|---|
| ocean | 30 | 1.0 | none; off-route limit only |
| canyon | 13 | 0.35 | rock, 4 m beyond buoys |
| city | 20 | 0.5 | quays, 6 m beyond |
| port | 18 | 0.45 | docks, 6 m beyond |

Zones last 1200 m, with a 150 m blend. Buoys sit every 25 m on both edges.

- [ ] **Step 1: Write the failing tests**

```js
test('starts in ocean and never repeats a zone', () => { /* 50 seeds, 12 zones each */ });
test('route is continuous', () => { /* at 1 m steps over 5 km: position step < 1.1 m, |heading| <= 0.9 */ });
test('project inverts at', () => { /* offset lat in [-20,20]: s within 0.5, lat within 0.3 */ });
test('buoys sit on the edges', () => { /* |project(buoy).lat| within 0.5 of halfWidth; L negative, R positive */ });
test('old chunks are dropped', () => { route.ensure(20000); assert.ok(route.chunks.length <= 13); });
test('field matches the route on the centreline', () => { /* base within 0.3 m, away from waterfalls */ });
```

- [ ] **Step 2:** Run `node --test tests/breakwater/route.test.mjs`. Expected: FAIL, `BW.Route is not a constructor`.
- [ ] **Step 3:** Implement. **Step 4:** Run again; all pass.
- [ ] **Step 5:** Commit: `feat(breakwater): add endless route and water field`

### Task 3: Browser smoke runner and GPU ocean

**Files:** Modify module script; create `tests/breakwater/smoke.mjs`, `tests/breakwater/smoke/ocean.js`

**Interfaces — Produces:**
- `node tests/breakwater/smoke.mjs <scenario> [--query=...]`: serves the repo on a free port, injects the scenario, runs headless Chrome with a temporary profile, waits up to 60 s for `POST /__result`, saves PNGs to `$BW_SHOTS` (default: OS temp dir), exits non-zero on failure or any console error, and stops only the Chrome it started.
- `window.__bw` exists only with `?debug`: `{BW, renderer, scene, camera, game, ocean, shot(name)}`.
- `class Ocean { constructor(renderer, {gpuN}); update(t, camera, field, swell, sky); readHeights(points): number[]; mesh }`
- `sky = {sunDir, sunColor, horizon, zenith, fog, night}` (three `Vector3`/`Color`, scalars for `fog` and `night`), with one shared GLSL function `skyColor(vec3 dir)` for dome and reflections.

Decisions: GPU bands use Stockham passes in fragment shaders on RGBA16F/32F targets at 40 m and 9 m. Chop amplitude is scaled so its 99th-percentile height is ≤ 0.25 m. The mesh is a camera-centred grid with spacing growing from 0.4 m to the horizon, snapped to avoid swimming. Foam uses the displacement Jacobian with a persistent decaying target. World origin shifts by exactly 9000 m, a common multiple of 250, 40 and 9, so no wave jumps.

- [ ] **Step 1:** Write `ocean.js`, asserting: no console errors; `readHeights` at 20 points with GPU bands off is within 0.05 m of `field.height`; heights before and after an origin shift differ by < 0.02 m. Take shots `calm`, `storm`, `sunset`.
- [ ] **Step 2:** Run `node tests/breakwater/smoke.mjs ocean --query=debug`. Expected: FAIL, `__bw.ocean undefined`.
- [ ] **Step 3:** Implement Ocean, sky dome, and shading: Fresnel, sun glint, crest translucency, depth tint, foam. Add the unsupported-graphics message.
- [ ] **Step 4:** Run again. Expected: `PASS ocean`. Open all three shots: waves read as water, with no visible seams or obvious tiling.
- [ ] **Step 5:** Commit: `feat(breakwater): render FFT ocean and sky`

### Task 4: Craft physics

**Files:** Modify core; create `tests/breakwater/craft.test.mjs`

**Interfaces — Produces:**
- `input = {throttle:0..1, brake:0..1, steer:-1..1, lean:-1..1, boost:bool}`
- `BW.makeCraft(stats, x, z, heading)`: `{pos, vel, quat, angVel, airborne, airTime, health, boost, stats, wet, events}`; vectors are plain `{x,y,z}` (`quat` adds `w`). Base `stats = {topSpeed:28, accel:11, handling:1, armour:1, mass:320}`.
- `BW.stepCraft(c, input, field, dt)` pushes events `{type:'launch'|'land'|'righted', ...}`; a land event has `quality:0..1`.

Decisions: buoyancy at 6 hull points with per-point damping; thrust only when the stern point is wet; quadratic drag; sideways grip falls while braking and steering, giving drift. Boost adds 35% top speed. Landing quality compares hull and surface angle: > 0.8 gives +15 boost, < 0.3 costs 8 health and 30% speed.

- [ ] **Step 1: Write the failing tests** (flat and wavy stub fields)

```js
test('floats level at rest', () => { /* 5 s: |pitch|,|roll| < 0.05, |vy| < 0.05 */ });
test('reaches top speed', () => { /* 12 s full throttle: 26..29 m/s */ });
test('steer +1 turns toward +X', () => {});
test('no thrust in the air', () => { /* spawned 5 m up: horizontal speed does not rise */ });
test('launches off a steep crest at speed', () => { /* a 'launch' event within 10 s */ });
test('drift slides more than carving', () => {});
test('never explodes', () => { /* 60 s of random input on wind 16: all finite, |vel| < 60 */ });
```

- [ ] **Step 2:** Run the file. Expected: FAIL. **Step 3:** Implement. **Step 4:** Run; all pass.
- [ ] **Step 5:** Commit: `feat(breakwater): add jet ski physics`

### Task 5: Run state and off-route rules

**Files:** Modify core; create `tests/breakwater/run.test.mjs`

**Interfaces — Produces:**
- `new BW.Run({seed, loadout})`: `{t, craft, route, swell, field, distance, score, coins, state:'riding'|'wrecked'|'over', offRoute:null|seconds, rivals:[], shots:[], effects:[], events:[]}`
- `run.step(input, dt=1/60)`: the only entry point for advancing the game. `run.drainEvents(): Event[]`.

Decisions: distance is the furthest `s` reached. Off route: speed cap ×0.6, 5 s countdown, then 10 health/s until back. Upside down for 1.5 s, or under 1 m/s against a bank for 2 s, places the ski upright on the nearest route point at 5 m/s, with a `righted` event.

- [ ] **Step 1: Write the failing tests**

```js
test('distance never decreases', () => {});
test('5 s off route is free, then health drains', () => { /* 100 at 4.9 s; 80 +/- 1 at 7 s */ });
test('returning resets the countdown', () => {});
test('upside-down ski is righted within 3 s and the run continues', () => {});
test('ski stuck on a bank is freed within 3 s', () => {});
test('same seed and inputs give the same run', () => {});
```

- [ ] **Step 2:** Run; FAIL. **Step 3:** Implement. **Step 4:** Run; pass.
- [ ] **Step 5:** Commit: `feat(breakwater): add run state and off-route rules`

### Task 6: Playable ride

**Files:** Modify markup, styles and module script; create `tests/breakwater/smoke/ride.js`

**Interfaces — Produces:**
- `game = {run, start(seed), pause(), resume(), mode:'title'|'riding'|'paused'|'results'|'garage'}`; `input.read(): input` plus `fire, rocket, mine, kick, shield`.
- `buildSki(look): THREE.Group`, `buildRider(look): {group, pose({lean, crouch, stand, ragdoll})}`, `look = {ski, paint, outfit, helmet}`.
- `fx.spray(pos, vel, amount)`, `fx.wake(craft)`, `ocean.stamp(x, z, radius, foam)`.
- `quality.set('auto'|'low'|'medium'|'high')`, `quality.level`.

Decisions: keys as in the spec's control table. Physics accumulator capped at 0.1 s. `visibilitychange` and `blur` clear all inputs and pause. Camera sits 6.5 m behind and 2.6 m above, field of view 62 to 78 degrees with speed, following smoothed height. Auto quality lowers one level after 2 s of median frame time above 20 ms, in the spec's order: resolution, spray, mesh, simulation size.

- [ ] **Step 1:** Write `ride.js`, asserting: a 20 s scripted ride travels > 300 m without errors; a hidden-tab event pauses and `run.t` is unchanged after 1 s; a `blur` with W and Space held leaves `input.read()` neutral; resizing to 390x844 and back keeps the canvas filling the window. Take shots at 3, 10 and 20 s.
- [ ] **Step 2:** Run it. Expected: FAIL. **Step 3:** Implement, with a minimal HUD: speed, boost, distance.
- [ ] **Step 4:** Run; PASS. View the shots: hull sits in the water, rider holds the bars, buoys clearly mark the route.
- [ ] **Step 5: Frame-rate gate.** In real, non-headless Chrome at 1080p, record median and 95th-percentile frame time over 60 s at each quality level. Median must be ≤ 16.7 ms at the level auto settles on. If not, cut the GPU bands to 128 and re-measure before Stage 2. Report the numbers to the owner.
- [ ] **Step 6:** Commit: `feat(breakwater): playable ride`

---

## Stage 2: Fight

### Task 7: Rivals

**Files:** Modify core and module script; create `tests/breakwater/rivals.test.mjs`

**Interfaces — Produces:**
- `BW.difficulty(d): {k, rivals, rivalSpeed, wind, hazardsPer100, accuracy, aggression}` with `k = smoothstep(0, 10000, d)`; ranges: rivals 4-7, speed 22-34, wind 6-16, hazards 1.5-5, accuracy 0.25-0.6, aggression 0.3-1.
- `rival = {id, craft, kind:'racer'|'rammer'|'gunner'|'miner'|'gunboat', s, attack:null|{type, warn}}`
- `BW.think(rival, run, dt): input & {fire, mine}`; `run.position: number` (1 = first).

Decisions: rivals use `stepCraft`. Player `topSpeed` also rises 25% with `k`. Catch-up is ±12% speed by gap. Rivals over 250 m behind or 350 m ahead are replaced off camera, at 180 m behind or 250 m ahead. At most 3 hold an attack slot; each warns for 0.7 s first. Gunboats have 300 health, from 3 km, one at a time.

- [ ] **Step 1: Write the failing tests**

```js
test('difficulty levels off at 10 km', () => assert.deepEqual(BW.difficulty(10000), BW.difficulty(50000)));
test('rivals stay on the route', () => { /* 10 seeds, 60 s: inside the edges > 95% of the time */ });
test('never more than 3 attackers', () => {});
test('every attack warns for at least 0.7 s', () => {});
test('no gunboat before 3 km', () => {});
test('position counts rivals ahead', () => {});
```

- [ ] **Step 2:** Run; FAIL. **Step 3:** Implement and draw rivals with varied looks. **Step 4:** Run; pass.
- [ ] **Step 5:** Commit: `feat(breakwater): add rivals`

### Task 8: Weapons, damage and wrecks

**Files:** Modify core and module script; create `tests/breakwater/combat.test.mjs`, `tests/breakwater/smoke/fight.js`

**Interfaces — Produces:** `run.weapons = {heat:0..1, locked:bool, rockets, mines, shieldCd}`; `BW.damage(run, target, amount, source)`; events `{type:'shot'|'hit'|'explode'|'sunk'|'wreck', pos, ...}`; `fx.explosion(pos, size)`.

| Weapon | Values |
|---|---|
| Machine gun | 10 shots/s, 6 damage, 120 m, 3 degree aim assist; overheats after 3 s, locked 1.5 s |
| Rocket | start 3, max 6; 60 damage, 6 m blast, soft lock in a 15 degree cone |
| Mine | start 2, max 5; 45 damage, arms after 0.8 s, lasts 30 s |
| Kick | 25 damage and a sideways shove, within 2.5 m, 0.8 s cooldown |
| Shield burst | 1.5 s of no damage, pushes rivals within 8 m, 12 s cooldown |
| Ram | damage = 1.5 x closing speed above 6 m/s, shared by angle |

Decisions: rivals have 60 health. Armour divides damage. The player's wreck plays 1.2 s at 0.3 speed with the rider ragdolling, then `state='over'`.

- [ ] **Step 1: Write the failing tests**

```js
test('gun overheats after 3 s and recovers 1.5 s later', () => {});
test('rocket sinks a full-health rival on a direct hit', () => {});
test('own mine does not trigger before arming', () => {});
test('shield burst blocks all damage for 1.5 s', () => {});
test('a sunk rival is replaced', () => {});
test('zero health wrecks the player exactly once', () => {});
```

- [ ] **Step 2:** Run; FAIL. **Step 3:** Implement with tracers, smoke, debris, fire and a health and ammo HUD. **Step 4:** Run; pass.
- [ ] **Step 5:** Run smoke `fight`: fire every weapon and sink a rival, with no errors. View the explosion shot.
- [ ] **Step 6:** Commit: `feat(breakwater): add combat`

---

## Stage 3: Survive

### Task 9: Hazards with a guaranteed clear path

**Files:** Modify core; extend `route.test.mjs`, `run.test.mjs`

**Interfaces — Produces:**
- `hazard = {type:'rock'|'debris'|'submerged'|'wreck'|'pillar'|'narrow'|'waterfall'|'ramp', x, z, s, lat, r, damage}`
- `BW.clearPath(route, chunk, gap=6, slope=0.35): number[]|null`: lateral positions each 5 m, found by dynamic programming over 1 m lateral cells.

Decisions: a failing chunk loses its hazards one at a time, last placed first, until it passes; the path must join the previous chunk's. The first 300 m has none. Damage: rock, pillar and wreck 1.2 x speed; debris 10 and it breaks; submerged 15. Waterfalls are canyon-only, 3-7 m drops over 8 m, at most one per zone. A yellow-buoy shortcut appears about every 800 m, with double hazards and three coin rows.

- [ ] **Step 1: Write the failing tests**

```js
test('200 seeds over 12 km always have a clear 6 m path', () => {});
test('paths join across chunks', () => {});
test('no hazards in the first 300 m', () => {});
test('hazard density rises with distance', () => {});
test('riding over a waterfall launches the ski and is survivable', () => {});
test('hitting a rock damages once per contact', () => {});
```

- [ ] **Step 2:** Run; FAIL. **Step 3:** Implement; rivals steer by the clear path. **Step 4:** Run; pass, including Task 7's tests.
- [ ] **Step 5:** Commit: `feat(breakwater): add hazards`

### Task 10: Zone scenery

**Files:** Modify module script; create `tests/breakwater/smoke/zones.js`

**Interfaces — Produces:** `scenery.update(route, s)`, building and disposing geometry per chunk; `ocean.setReflectors(boxes: {min,max,color}[])`, max 8, for approximate reflections.

Content: canyon walls and falls; city towers with lit windows, quays and bridges; port cranes, containers and moored ships; ocean islands, wrecks and distant ships. Repeated objects are instanced. Submerged hazards show foam.

- [ ] **Step 1:** Write `zones.js`, asserting for each zone: no errors, ≤ 250 draw calls, and geometry count after 5 km within 20% of the count after 2 km. Take one shot per zone.
- [ ] **Step 2:** Run; FAIL. **Step 3:** Implement. **Step 4:** Run; PASS. View shots: each zone is recognisable, and hazards are visible at least 3 s ahead.
- [ ] **Step 5:** Commit: `feat(breakwater): add zones`

### Task 11: Power-ups, scoring and results

**Files:** Modify core and module script; extend `run.test.mjs`

**Interfaces — Produces:** `run.effects: {type, left, total}[]`; `run.revive(): bool`; `run.summary(): {distance, score, coins, sunk, overtakes}`.

| Power-up | Effect |
|---|---|
| boost / repair / ammo | +50 boost / +35 health / +2 rockets and +1 mine |
| turbo | 5 s, +30% top speed, free boost |
| shield / invincibility | absorbs 60 damage, up to 15 s / no damage for 6 s, wrecks rivals on contact |
| magnet / rapid fire / explosive rounds | 10 s, coins within 15 m / 8 s, double rate, no heat / 8 s, +8 splash |

Decisions: a power-up about every 250 m, coin rows between. Score: 1 per metre, sink 250 (gunboat 1000), overtake 50, near miss within 1.5 m 25, air 20 per second beyond 0.7 s. The same rival counts as an overtake once per 10 s. Coins earned = pickups + score/100, rounded down. Revive costs 150 banked coins, once per run, and restores 60 health with 3 s of invincibility.

- [ ] **Step 1:** Write failing tests: one per table row for its exact values; picking up an active effect refreshes rather than stacks; swapping places with one rival cannot farm overtakes; revive works once and is refused below 150 coins; summary coin maths.
- [ ] **Step 2:** Run; FAIL. **Step 3:** Implement with the full HUD, countdowns and results screen. **Step 4:** Run; pass.
- [ ] **Step 5:** Commit: `feat(breakwater): add power-ups, scoring and results`

---

## Stage 4: Spectacle

### Task 12: Day, night and weather

**Files:** Modify core and module script; create `tests/breakwater/smoke/weather.js`

**Interfaces — Produces:** `BW.atmosphere(t, seed): {timeOfDay:0..1, weather, blend, wind, fog, rain, flash}`; the module maps it to `sky`.

Decisions: 360 s cycle starting at 0.68 (late afternoon). Weather holds 60-100 s, blends over 15 s, and never goes straight from clear to thunderstorm. Storm adds up to 4 m/s to difficulty wind; total wind changes ≤ 0.3 m/s per second. Fog visibility is ≥ 3 s x current speed, and never below 90 m. Buoys and hazards light up at night or in fog. Reduced flash caps `flash` at 0.25.

- [ ] **Step 1:** Write failing Node tests in `run.test.mjs` for the wind rate, visibility floor, no clear-to-storm jump, and flash cap.
- [ ] **Step 2:** Run; FAIL. **Step 3:** Implement, with rain, lightning and lamps. **Step 4:** Run; pass.
- [ ] **Step 5:** Run smoke `weather`; view shots of sunset, night, fog and storm. The route must be readable in all four.
- [ ] **Step 6:** Commit: `feat(breakwater): add day-night cycle and weather`

### Task 13: Sound

**Files:** Modify module script; extend `smoke/fight.js`

**Interfaces — Produces:** `audio.unlock()`, `audio.update(run, atmosphere)`, `audio.play(name, {pos, gain})`, `audio.setMuted(bool)`.

Decisions: starts on the first key or tap. Engine pitch follows throttle and speed, and rises when the jet is out of the water. Mute reads and writes `arcade-mute` as `'1'`/`'0'`, as the arcade does. At most 24 voices. Thunder follows its flash by 0.5-3 s.

- [ ] **Step 1:** Extend `fight.js` to assert: context running after a key event, voices ≤ 24 during sustained fire, and M toggles `arcade-mute`.
- [ ] **Step 2:** Run; FAIL. **Step 3:** Implement engine, wind, water, weapons, impacts, thunder and music. **Step 4:** Run; PASS.
- [ ] **Step 5:** Commit: `feat(breakwater): add sound`

---

## Stage 5: Progress

### Task 14: Garage, upgrades and saves

**Files:** Modify core, markup and module script; create `tests/breakwater/save.test.mjs`, `tests/breakwater/smoke/garage.js`

**Interfaces — Produces:**
- `save = {v:1, coins, best, owned:{skis,paints,outfits,helmets}, look, up:{engine,handling,armour,weapons}, settings:{quality, shake, flash}}`, stored under `breakwater-save`.
- `BW.parseSave(text|null): save`, `BW.buy(save, item): save|null`, `BW.loadout(save): stats & {gunDamage}`.

Decisions: skis are Skimmer (free, balanced), Dart (600, speed +12%, armour -20%), Mako (900, handling +25%, speed -4%), Bulwark (1200, armour +40%, accel -12%). Upgrades have 5 levels costing 100, 200, 350, 550, 800; each level gives +4% speed and accel, +6% handling, +8% armour, or +8% weapon damage. 6 paints, 4 outfits and 4 helmets cost 80-250 each. Coins are saved at every pickup batch of 5 s and at run end.

- [ ] **Step 1: Write the failing tests**

```js
test('missing, invalid JSON, wrong types and negative coins fall back per field', () => {});
test('a valid save round-trips', () => {});
test('buy refuses when too poor, already owned or at level 5', () => {});
test('loadout combines ski and upgrades', () => {});
```

- [ ] **Step 2:** Run; FAIL. **Step 3:** Implement, with the garage showing the ski on live water. **Step 4:** Run; pass.
- [ ] **Step 5:** Write and run smoke `garage`: buy and equip a paint and see it in a run; with `localStorage` throwing, title, run and results still work; `WEBGL_lose_context` mid-run shows the reload message and coins survive a reload.
- [ ] **Step 6:** Commit: `feat(breakwater): add garage and saves`

---

## Stage 6: Arcade

### Task 15: Touch controls and arcade integration

**Files:** Modify `breakwater/index.html`, `index.html`, `Dockerfile`; create `tests/breakwater/smoke/arcade.js`

Decisions: touch layout per the spec's table, shown on `(pointer:coarse)`; portrait shows a rotate hint but stays playable; phones start at low quality. Arcade card: `id="c2"`, `--c:#2ee6a6`, badge `RACER`, title `BREAKWATER`, copy `Endless jet ski survival.<br>Ride the swell. Sink the rest.`, animated 160x90 art, `Digit3` quick pick, help text showing 1 2 3. Every Breakwater screen links to `../index.html`. Dockerfile gains `COPY breakwater /usr/share/nginx/html/breakwater`.

- [ ] **Step 1:** Write `arcade.js`, asserting: three cards fit without page overflow at 1440x900, 1024x700 and 390x844; key 3 then Enter opens Breakwater; simulated touches steer, fire and brake.
- [ ] **Step 2:** Run; FAIL. **Step 3:** Implement. **Step 4:** Run; PASS and view the shots.
- [ ] **Step 5:** Commit `index.html`, game and test: `feat: add Breakwater to the arcade`. Leave `Dockerfile` uncommitted and tell the owner.

### Task 16: Final verification

**Files:** Create `tests/breakwater/smoke/soak.js`; fixes as needed

- [ ] **Step 1:** Write `soak.js`: an autopilot follows the clear path, invincible, for 10 minutes in real time; assert no errors, final-minute median frame time within 15% of the second minute, geometry and texture counts within 20%, and at least one 9000 m origin shift. Give the runner a `--timeout=700` option.
- [ ] **Step 2:** Run all Node tests and every smoke scenario. Expected: all pass.
- [ ] **Step 3:** Repeat Task 6's frame-rate measurement in the busiest storm-and-city scene. Fix or lower auto quality until the median is ≤ 16.7 ms.
- [ ] **Step 4:** Play three runs by hand in Chrome from the arcade screen. First runs should last 1-3 minutes; adjust damage or aggression if not. Record any tuning in the spec.
- [ ] **Step 5:** Commit: `test(breakwater): add soak test and final tuning`
