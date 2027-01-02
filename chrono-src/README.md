# CHRONO: The Time Paradox

A first-person puzzle adventure in an ancient clockwork world. You stop things in time, turn them back, and work beside a recording of yourself. Eight rooms. The specification is in `docs/`.

## Run it

Needs Node 20 or later, and a computer browser with WebGL 2.

```
npm install
npm run dev        # play while working on it
npm run build      # a finished copy in ../chrono, where the arcade serves it
```

`../chrono/` is build output and is not kept in git. The arcade's `Dockerfile` builds it on every deploy. A changed texture or tune needs a new file name, because the arcade's CDN keeps such files for 30 days.

## Controls

W A S D walk, mouse look, E or click use, Q freeze, R (hold) rewind, T record and send an echo, F replay echoes, X release an echo, H hint, Backspace reset the room, Esc pause. All but Esc can be changed in Settings.

## How it is laid out

| | |
|---|---|
| `src/sim` | The rules: 60 fixed steps a second, no graphics. `Mech` is one time-reactive mechanism with its history, `Echo` a recording, `Sim` a room |
| `src/levels` | One file for each room: stone, mechanisms, conditions, hints, light |
| `src/view`, `src/audio`, `src/ui` | What you see and hear. These read the simulation and never change it |
| `src/app` | Order of play, keys, saving |

A mechanism is a list of numbers, a `step` and a `parts` function. Freeze skips the step; rewind puts back old lists. A reset makes a new `Sim`.

## Where it differs from the specification

- All eight rooms are built, not six. Rooms 2 and 5 use rewind, as the specification suggests for a first release.
- Movement and collision are written for the game instead of using Rapier, so that every run is exactly repeatable. The menus are plain HTML instead of React.
- F and X were added, so that echoes can be replayed or let go.
- There is no jump, as in the specification's table of keys.

## Tests

```
npm test                 # every room solved to the end, twice with the same result; the time rules; no crossing without the powers
npm run test:browser     # the menus and keys, and every solution played in headless Chrome
node tests/browser.mjs look --room=3 --at=x,y,z,yaw,pitch      # a picture, in shots/
node tests/browser.mjs speed --free --size=1920x1080           # frame times; run it alone
```

`?debug` on the address exposes the game as `__chrono` in the console.
