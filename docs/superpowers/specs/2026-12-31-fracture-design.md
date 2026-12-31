# FRACTURE: design for the first version

Source: `docs/brief/FRACTURE_Game_Design_and_AI_Implementation_Brief.docx` and its one-page concept image.
The brief is the source of truth. This document settles what it leaves open.
**[decided]** = chosen by the project owner. **[call]** = my choice, open to correction.

## What and why

A third-person 3D puzzle adventure in the browser. An explorer is trapped in a temple whose architecture
ignores ordinary physics. You rotate structures, change gravity and fire energy pulses to escape.
This version must prove four things before more worlds are built: movement that feels good, puzzles that can be
read by looking, architecture that really transforms, and a look well above a typical browser game.

## Goals

- One temple world, 8 chambers, about 3-8 minutes each on a first clear.
- Rotation, gravity and pulse, each working alone and combined.
- Artefacts, score, medals, best times and unlocks, all kept between visits.
- 60 frames a second on a capable desktop GPU, with a low-quality setting for weaker machines.

## Not in this version

Freeze (F), worlds 2-6, touch, gamepad, multiplayer, accounts, a level editor, enemies.
The brief lists F under controls but leaves freeze out of its MVP table, so F is unbound. [call]

## What would make it a failure even if it runs

- Rotation or gravity that is only a visual effect: collision must move with the stone.
- A state the player cannot get out of.
- Puzzles solved by hunting for hidden switches, or by luck with timing.
- Controls or a camera that feel confused after gravity changes.

## Approaches considered

1. Rapier with scripted machinery, plain JavaScript, inside the arcade. No build step; no type checking.
2. **Chosen [decided]:** the same design in TypeScript with Vite, as its own project. (First built in a separate `FractureGame` folder; moved into the arcade on 2026-12-31 as `fracture-src/`, and built with it.)
   Matches the brief; the build step touches nothing in the arcade.
3. Hand-written collision, no Rapier. Smallest download, most risk around turning rooms and sideways gravity.

In all three, large mechanisms follow authored paths and carry their colliders with them. They are never
simulated freely, so the same action always gives the same result.

## Art [decided: the mix]

- **Stone, metal, plants:** scanned CC0 textures and a few plant and rock models from Poly Haven.
- **Temple:** modular pieces built in code: blocks, columns, arches, stairs, gears, rings, great doors.
  Bevelled edges, wear and moss, so they do not look like plain boxes.
- **Explorer:** built in Blender from Quaternius's CC0 mannequin and animation packs, with boots, trousers, jacket,
  hair, gloves and a backpack with a glowing blue core. The core also shows pulse readiness.
  - Clips confirmed in the packs: idle, walk, jog, sprint, jump start/loop/land, 1 m climb, slide, interact,
    and a hand-cast for the pulse.
  - Not in the packs: hanging from a ledge. Made in Blender.
  - No realistic explorer with clear reuse rights was found. Ours will read well from behind but look slightly
    stylised. It is one GLB file with named clips, so a better model can replace it later.
- **Light:** warm low sun against cool blue shade, mist below the temple, light shafts, dust, restrained bloom.
- **Interactive objects** are recognisable by shape and motion as well as colour: gold rings and arrows can be
  rotated, blue crystal lenses take a pulse, raised square slabs are pressure plates.
- **Download budget:** 20 MB for the whole game, with a progress bar. `CREDITS.md` lists each asset and licence.

## Controls

| Input | Action |
|---|---|
| WASD, mouse, wheel | move, look, camera distance |
| Space | jump; pull up when hanging |
| Shift | sprint |
| C | slide under low obstacles [call: the brief names sliding but gives no key] |
| E | use a switch |
| R | rotate the highlighted structure 90 degrees |
| G | change gravity to the next direction this chamber allows |
| Q or left click | pulse |
| Esc | pause |
| F3 | developer overlay |

Keys can be remapped in settings. An ability does nothing, with a soft refusal sound, when it is not valid.

## How the mechanics behave

**Movement.** Walk, jog, sprint, jump, ledge grab, climb, slide. A jump still counts just after leaving an edge, and
a press just before landing is remembered. Ledges are caught automatically when falling past them within reach.
Climbing walls are marked by carved handholds. Everything is computed relative to the current "up".

**Rotation.** Looking at a structure within range highlights it and shows the turn direction. R turns it 90 degrees
over about 1.5 s, with a short strain, acceleration and a heavy stop. The player and loose objects ride along.
If it would crush the player, it stops and turns back. Input to that structure is ignored while it moves.

**Gravity.** Each chamber lists its allowed directions. The player turns to the new floor in about 0.6 s, and the
camera rolls with them while keeping the view direction as close as possible. The HUD shows the current and next
direction. It works on the ground, and once per jump. Loose objects obey it too.

**Pulse.** A visible bolt, 25 m range, 0.6 s recharge. It activates lenses, and mirrors reflect it up to 4 times.
Receivers may need hitting in order; a wrong order resets them visibly.

**Devices.** Switches, plates, doors, rotators, lenses, mirrors, loose spheres and artefacts share one small
interface: state, activate, reset. States are explicit (locked, idle, moving, active, disabled). Wiring lives in the
chamber's data: "plate A and lens B open door 1". Rules never depend on animation or sound.

**Recovery.** Falling out of the chamber or being crushed by anything else counts as one death and returns the player
to the last checkpoint. Spheres that leave the chamber return to their stand. Every device can be operated from both
sides, or resets at the checkpoint, so no state is a dead end. Pause offers "restart chamber".

**Reality Break.** An authored sequence: the chamber splits into about 12 fragments that drift to fixed places. Each
fragment has its own gravity direction, taken on landing. It plays once, in chamber 8. [call]

## The eight chambers

| | Chamber | What happens | Teaches |
|---|---|---|---|
| 1 | First Steps | Cross a sunlit ruin of broken floors; the last gap needs a ledge grab. The door opens on the vista. | camera, moving, jumping, ledges |
| 2 | The Switch | A switch frees a stone sphere; roll it onto a plate to hold the great door open. | switch, plate, door |
| 3 | Turning Point | A bridge points the wrong way. One turn reaches the artefact, another reaches the exit. | rotation |
| 4 | The Gap | A three-armed ring over a drop: turn it, ride it, then sprint, slide and jump across. | rotation with skill |
| 5 | Upside Down | A closed hall, safe to fall in either direction. The exit is on the ceiling and a sphere must fall up. | gravity |
| 6 | Charged | Lenses across a chasm wake dormant machinery; the last one needs a mirror shot. | pulse |
| 7 | Combined Forces | Turn a room cube so its mirror lines up, walk on its wall, then pulse from there. Adds left and right. | all three |
| 8 | The Escape | Three stages with checkpoints: ring, gravity shaft, receiver sequence. Then the Reality Break and a final run to the great ring. | everything |

Each chamber hides one artefact. Chambers 3-8 also have one secret solution: a shorter route a skilled player can
find, recognised by a marker on that route. [call]

## Score and medals

Points follow the brief: complete 1,000; artefact 500; no deaths 500; under target moves 750; under target time
1,000; secret 1,500. A "move" is one rotation, gravity change, pulse or switch use. [call]

Medals [call]: bronze for finishing, silver 2,000, gold 2,750, platinum 3,750 (the total without the secret).
Thresholds can be changed per chamber. Stored for each chamber: best score, best time, fewest deaths, artefact,
secret, medal. Finishing a chamber unlocks the next. The save carries a version number, and a damaged save falls
back to a new one without crashing.

## Screens

Title over a live view of the temple; chamber select with medals and artefacts; loading; HUD (gravity, pulse, prompt,
timer, artefact); pause; settings (quality, render scale, sound, sensitivity, inverted look, keys); chamber complete;
ending; and a clear message when WebGL 2 is unavailable. The HUD stays small so the temple is the main thing on
screen.

## Sound

Made in code with Web Audio [call]: wind and temple ambience, footsteps by surface, stone grinding and stopping,
switches, pulse, gravity, and a large event for the Reality Break. Placed in space.

## Structure

The layout in section 13 of the brief: `app, rendering, player, physics, puzzles, levels, audio, ui, save`.
Puzzle state, scoring, saving and chamber data do not import Three.js or Rapier, so they are tested in Node.
The physics step is fixed at 60 a second, separate from the frame rate.
The build uses relative paths, so its output could later be copied into the arcade. Putting it on the arcade menu or
publishing it is not part of this work. [call]

## How we know it works

- **Rules:** unit tests for device states, wiring, scoring, medals and saves.
- **Physics:** Rapier in Node: a turned bridge can be walked on and its old place cannot; walking, jumping and
  grounding on all allowed gravity directions; ledge grabs; crushing turns back.
- **Every chamber:** a scripted player finishes it through the real controls in Chrome, and reaches the artefact.
  Falls and restarts are tried at each checkpoint. Chambers are independent, so their runs go in parallel, a few at
  a time.
- **Look:** screenshots of every chamber and screen, reviewed against the concept image.
- **Speed:** frame time and load time measured on this Mac in Chrome, with nothing else running, plus a check in
  Firefox.
- The brief's ten acceptance criteria (section 16) are checked one by one.

A scripted player can show that a chamber can be finished. It cannot show that it is fun or takes 3-8 minutes, so
the owner's play sessions decide that.

## Order of work

1. **Foundation and movement** (brief milestones 1-2 and its "first task"): a temple test chamber, explorer, camera,
   jumping and one bridge that really turns.
2. **Vertical slice:** chamber 3 finished to final quality, with sound, HUD and scoring.
   **Stop here for the owner to play it.**
3. Gravity and pulse, then the other seven chambers in order.
4. Reality Break, ending, menus and settings.
5. Performance, Firefox, final checks.

## Main risks

- **Turning floors and changing gravity in the character controller.** Tested first, in step 1, on every direction.
- **Explorer quality.** Seen early, in step 1; the model can be swapped.
- **Hanging and climbing poses** are partly hand-made and may need another pass.
- **Frame rate** with shadows and mist: quality levels exist from the start, not added at the end.

## Left to the builder

Exact dimensions, target times and move counts (set from play), texture choices, camera tuning, the shape of the
secret routes, and internal code structure within the layout above.
