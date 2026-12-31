# FRACTURE: The Art of Impossible Escape

A third-person puzzle adventure for the browser. You turn pieces of a floating temple, change which way is down, and fire a pulse from the core on your back to get through eight chambers.

## Run it

Needs Node 20 or later, and a computer browser with WebGL 2 (Chrome, Edge, Firefox).

```
npm install
npm run dev        # play while working on it; open the address it prints
npm run build      # a finished copy in ../fracture, where the arcade serves it
npm run preview    # serve that copy
```

Run these in `fracture-src/`. `../fracture/` is build output and is not kept in git: never edit it. The arcade's `Dockerfile` builds it from here on every deploy, so a deploy needs no build first. To play it from the arcade menu on this computer, run `npm run build` once, then serve the arcade folder.

A changed texture needs a new file name, because the arcade's CDN keeps pictures for 30 days.

## Controls

| | |
|---|---|
| W A S D | Move |
| Mouse, wheel | Look, camera distance |
| Space | Jump, pull up from a ledge |
| Shift / Z | Sprint / walk slowly |
| C | Slide, crouch, let go of a ledge |
| E | Use a lever |
| R | Turn the marked structure |
| G | Change gravity |
| Q or click | Pulse |
| Esc | Pause |
| F3 | Developer overlay: speed, bodies, every device's state |

All but Esc and F3 can be changed in Settings. Progress, best scores and settings are kept in the browser.

## How it is laid out

| | |
|---|---|
| `src/levels` | Chambers as plain data, and the helpers that build them |
| `src/puzzles` | What devices do, scoring. No graphics, no physics |
| `src/physics`, `src/player` | The world and the explorer, 60 fixed steps a second. Runs without a browser |
| `src/rendering`, `src/audio`, `src/ui` | What you see and hear. These read the simulation and never change it |
| `src/app/Game.ts` | Ties them together |

A new chamber is one file in `src/levels/temple`, added to `index.ts`. A slide gap needs to be at least 1.1 m high.

## Tests

```
npm test                 # rules, saving, physics, and all eight chambers played to the end, with the six secret ways
npm run test:browser     # the menus, then every chamber through key and mouse events in headless Chrome
node tests/browser.mjs play --chamber=2 --every=5     # one chamber (0 to 7), a picture every 5 s in shots/
node tests/browser.mjs speed --size=1920x1080         # frame times; run it alone
node tests/browser.mjs arcade --url=http://127.0.0.1:8000/fracture   # the arcade's copy, while the arcade is being served
node tests/firefox.mjs                                # starts and plays in Firefox
```

By hand, after a change to the feel of the game:

- [ ] Sprint, jump, catch a ledge, pull up, slide, in chamber I
- [ ] Stand on the bridge in III while it turns
- [ ] Change gravity in the middle of a jump in V and VII; the camera rolls smoothly
- [ ] Walk along walls with the camera against stone; it never goes inside
- [ ] Break the temple in VIII and reach the ring
- [ ] Fall off; you come back at the last checkpoint
- [ ] Listen with headphones: grinding stone and lenses come from where they are

`?debug` on the address exposes the game as `__fracture` in the console, for the tests.
