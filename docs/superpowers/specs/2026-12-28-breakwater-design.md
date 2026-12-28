# Breakwater: endless jet ski survival racer

Status: awaiting approval. Items marked **[call]** are the author's choices, not the owner's.

## Intent
A third Browser Arcade game. The player rides a jet ski through a generated, buoy-marked water
route, racing and fighting computer-controlled riders, and tries to get as far as possible.
Realistic waves and good lighting are the centrepiece.

## Decided by the owner
- Playable in the browser.
- Endless survival, not a race to a finish line.
- Water uses a full ocean simulation (approach B below).
- Rivals race alongside; the player can shoot them. Obstacles in the water; buoys mark the track.
- Feature set follows the brief: weapons, hazards, power-ups, weather, progression, HUD, sound.

## Goals
- Skis visibly ride the waves on screen: they pitch, roll, launch off crests and land with a splash.
- A new player understands steering, shooting and the buoy route within 30 seconds.
- A first run typically lasts 1-3 minutes; an upgraded, skilled run can pass 8.
- 60 fps at 1080p on a recent laptop with integrated graphics; 30 fps on a recent phone.

## Non-goals
Multiplayer, finish-line race mode, online leaderboards, downloaded 3D models, photoreal characters.

## Anti-goals
- Water that looks good but that skis slide across as if flat.
- Deaths the player could not see coming.
- Visuals that cost responsive steering. Drop detail before dropping frame rate.

## Constraints
- One file, `breakwater/index.html`, no build step; Three.js 0.160.0 from CDN via import map, as
  Cloudbreaker does. All models, textures and sounds are generated in code.
- WebGL2 with float or half-float render targets. If missing, show a clear message, not a blank page.
- Desktop browsers are the primary target; phones run a reduced-detail version **[call]**.

## Approaches considered
- **A. Shared wave formula:** sum of Gerstner waves in shader and physics. Lighter and simple to
  sync, less natural open sea. Recommended at first.
- **B. Full ocean simulation (chosen by the owner):** thousands of waves from a wind spectrum, via
  FFT. Most realistic sea. Costs: physics needs wave heights, heavier on phones, and calm or narrow
  water needs special handling. The next section addresses each.
- **C. Three.js Water add-on:** flat surface with ripple textures. Rejected: no swells to ride.

## Water
**Simulation.** A wind-driven spectrum (JONSWAP or Phillips) animated by FFT, split into bands:

| Band | Patch size | Runs on | Used for |
|---|---|---|---|
| Swell | ~250 m | CPU, 64x64 | Physics and rendering |
| Chop | ~40 m | GPU, 256x256 | Rendering: displacement and normals |
| Ripple | ~9 m | GPU, 256x256 | Rendering: normals only |

- Swell is computed once on the CPU and uploaded as a texture. Physics samples that same array, so
  the two cannot drift apart. Chop is capped at about 0.25 m so unsimulated height stays small.
- Bands cover separate wavelength ranges, so no wave is counted twice.
- Horizontal displacement gives sharp crests. Physics inverts it with a few fixed-point steps.
- Low detail: GPU bands at 128x128, ripple replaced by a scrolling generated normal map.

**Fitting it to rivers and cities.** Final height = route base height + zone wave scale x shore
fade x simulated waves. One definition of these factors feeds both physics and shader. Shore fade
calms water near banks. Waterfalls are drops in base height.

**Look.** Fresnel sky reflection from the same sky model as the background; sun or moon glint;
light through thin crests; depth tint; foam where waves fold, persisting and fading. Wakes, splashes
and explosions write foam and ripples into a texture that follows the player. Large objects get
approximate reflections. Mesh is dense near the camera and coarse to the horizon.

## Riding
- Thrust only works with the jet in the water. Buoyancy is sampled at several hull points, giving
  natural pitch, roll and launches. Drag and sideways grip produce carving; braking while turning drifts.
- In the air: lean to control pitch and roll. Clean landings give boost; bad ones cost speed and health.
- Rider leans into turns, crouches on landing, stands over chop, and ragdolls on a wreck.
- Physics runs at a fixed 60 Hz step, independent of frame rate.
- Chase camera behind and above, smoothed against wave bob, widening with speed. Reduced-shake option.

| Action | Keyboard | Touch |
|---|---|---|
| Throttle / brake | W S or Up Down | Auto throttle / brake button |
| Steer, air control | A D or Left Right; W S in air | Left thumb stick |
| Machine gun | Space | Fire button |
| Rocket / drop mine | X / C | Buttons |
| Boost | Shift | Button |
| Side kick (close attack) | Q / E | One button, nearest side |
| Shield burst (defence, cooldown) | F | Button |
| Pause / mute | P or Esc / M | Icons |

## Route
- A seeded, curving centreline generated in chunks ahead and discarded behind. The world origin
  shifts periodically so long runs stay precise.
- Red buoys mark the left edge, green the right **[call]**. Leaving the route slows the ski and
  starts a 5-second return warning, then drains health. Yellow buoys mark optional risky shortcuts.
- Zones of about 1.2 km, blended at the joins: open ocean, river canyon, coastal city, industrial
  port. The first is always ocean; later order is random without repeats.
- Hazards: rocks, floating debris, submerged objects (marked by foam), shipwrecks, bridges and
  pillars, narrow passages, waterfalls, ramps.
- Every chunk is checked for at least one clear path, at least 6 m wide, reachable at current speed.

## Rivals and combat
- 4 rivals at the start, up to 7. They use the same ride physics as the player and steer by route,
  avoidance and personality: racer (seeks the lead), rammer, gunner, mine-layer.
- Mild catch-up speed keeps some nearby. Sunk or distant rivals are replaced from ahead or behind.
- HUD shows position among current rivals. Overtakes and sinkings score points.
- Hostile gunboats appear from 3 km, as tougher mini-bosses.
- Machine gun: light aim assist, overheats. Rockets: limited, soft lock. Mines: limited, float.
- Rivals telegraph attacks with a tracer line or warning tone. At most 3 attack the player at once.
- Wrecks throw spray, debris, fire and smoke, with brief slow motion for the player's own.

## Survival and difficulty
- The run ends at zero health. No lives. One paid revive per run, using earned coins **[call]**.
- Difficulty rises with distance and levels off near 10 km: speed, wave height, hazard density,
  rival count, accuracy and aggression.
- Score = distance + sinkings + overtakes + near misses + air time.
- Power-ups: boost refill, turbo, shield, coin magnet, rapid fire, explosive rounds, repair,
  invincibility. Ammo crates refill rockets and mines. Timed effects show a countdown.

## Atmosphere
- A day-night cycle of about 6 minutes, starting in late afternoon so sunset comes early.
- Weather moves between clear, overcast, fog, rain and thunderstorm. Storms raise the wind
  gradually, so waves grow rather than jump. Lightning lights the scene, with delayed thunder.
- Visibility never drops below about 3 seconds of travel. Buoys and hazards gain lights in dark or fog.
- A reduced-flash option softens lightning and explosions.
- Generated sound: engine tied to throttle and to being airborne, wind, water, impacts, weapons,
  thunder, light music. Uses the existing `arcade-mute` setting.

## Progression
- Coins come from pickups and score, saved in local storage under a versioned key. Damaged or
  missing saves fall back to defaults. Coins are earned in play only; no real money.
- 4 skis with distinct trade-offs. 5-level upgrades: engine, handling, armour, weapons.
- Paint jobs, rider outfits and helmets are cosmetic. The garage shows the ski on live water.

## Screens
Title (best distance, Ride, Garage, Settings) -> run -> pause or results (distance, score, coins,
best, Ride again). HUD: speed, health, boost, distance, score, position, ammo, active power-ups.
Settings: quality (auto, low, medium, high), sound, reduced shake, reduced flash. All screens link
back to the arcade.

## Arcade integration
- Third card with pixel art on `index.html`, quick-pick key 3, and a layout that fits three cards.
- `COPY breakwater ...` line in `Dockerfile`.

## Quality scaling
Auto quality watches frame time and lowers, in order: resolution, spray count, mesh density,
simulation size. It never changes physics.

## Build order
1. **Ride:** simulation, water look, ski, handling, camera, buoy route. Ends with a playable build
   and a frame-rate check; if B misses the targets, reduce the GPU bands before continuing.
2. **Fight:** rivals, weapons, damage, wrecks.
3. **Survive:** zones, hazards, power-ups, difficulty, scoring, results.
4. **Spectacle:** day-night, weather, sound.
5. **Progress:** coins, garage, upgrades, cosmetics, saves.
6. **Arcade:** card, Dockerfile, touch controls, phone tuning.

## Checks
- Automated: FFT against a direct wave sum; physics height against rendered swell height; route
  clear path over many seeds; save loading with missing and corrupt data.
- In the browser after each stage: no console errors, frame time measured, screenshots of calm sea,
  storm, sunset and each zone, and a scripted 10-minute run to catch slowdowns and memory growth.

## Left to the builder
Exact tuning numbers, model shapes, shader details, colours, music, and internal code structure.

## Tuning and measurements (2026-12-28)

- Run length, 14 simulated runs each: beginner 50-152 s (median 86 s); skilled with upgrades 172-467 s (median about 5 min). Not yet checked with real players. Rival damage is tuned in `arm()` and collision damage in `onRam()`.
- Rivals do about 60% of the player's weapon damage.
- Frame rate at 1080p on the MacBook (Radeon 555X), night storm in the city, 40 s each: high 49 fps, medium 60, low 60, auto 58.
- Ten-minute soak: median frame time 16.6-16.7 ms, 17.6 km, one world shift, no memory growth. Real phones not measured.

## Cinematic pass (2026-12-28)

Drawing, sound and screens only; the game-logic script is byte-for-byte unchanged.

- Finishing pass: edge smoothing (replaces MSAA; turning that off took the heaviest scene from 38 to 58 fps), glow, sun shafts, lens drops, speed blur. Low quality keeps only the smoothing.
- Far coast: 2.4 km tiles at least 1.5 km from the route, pushed aside if the route wanders towards them.
- Slow motion: close kills, gunboats and big launches. It stretches real time only, has a cooldown, and is off with "Reduced camera shake", which also turns off the run intro and speed blur.
- Score: layers follow fighting, speed and storms; it has its own on/off setting, stored as `breakwater-music`.
- Frame rate, night storm in the city at 1080p: high 58 fps, low 60, auto 58 at the top level.

## Surfaces and light (2026-12-28)

Drawing only; the game-logic script is byte-for-byte unchanged.

- The scene is drawn into a half-float target; the film curve is applied last, in the finishing pass, so lamps, fire and sun glints stay above white and glow.
- `surf`: one procedural texture array, 12 materials. Each holds relief (normal), roughness and occlusion, and is applied by position, so no model needs texture coordinates.
- `shade`: two sun or moon shadow maps, 12 m around the rider and 150 m around the scene. Shadows soften with distance from the caster and also fall on the water.
- `mirror`: the world redrawn from below the water at 36% size. Low quality uses the older box reflections and has no occlusion, glow or shadows.
- Light passes through wave crests, skin and leaves (`scatter`).
- Rider: a body and helmet sculpted from distance functions, skinned to 15 bones, one draw call. Gear is drawn per pixel from the resting pose. Rivals beyond 22 m use a light model.
- Rival looks (5 skis, 4 riders) and all materials are prepared on the title screen, because building one mid-ride took about 100 ms.
- Frame rate, night storm in the city at 1080p, old and new measured back to back: high 58 before, 52 after; auto 59 at 1440x810.
- Auto quality watches the game's own processor time. When that is the slow part it stays at level 2 or above, where the effects are on, because a plainer picture would not help.
