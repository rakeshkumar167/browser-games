# Sound credits

Everything here is built from recordings released as CC0 (public domain). CC0 asks for no credit; it is given anyway, with thanks.

**Fight music** (`fight`): "Determined Pursuit (epic orchestra loop)" by Emma_MA, CC0:
https://opengameart.org/content/determined-pursuit-epic-orchestra-loop

**Other music** (`bed`, `song`, `chase`, `glint`, `win`, `elder`): written for this game and played with samples from
Versilian Studios Chamber Orchestra 2, Community Edition: https://github.com/sgossner/VSCO-2-CE

**Effects**: layered from these OpenGameArt entries, plus generated noise and tones:

- https://opengameart.org/content/big-scary-troll-sounds
- https://opengameart.org/content/80-cc0-creature-sfx
- https://opengameart.org/content/80-cc0-creture-sfx-2
- https://opengameart.org/content/25-cc0-bang-firework-sfx
- https://opengameart.org/content/chunky-explosion
- https://opengameart.org/content/muffled-distant-explosion
- https://opengameart.org/content/fire-crackling
- https://opengameart.org/content/catching-fire
- https://opengameart.org/content/flare-ignition
- https://opengameart.org/content/air-whoosh
- https://opengameart.org/content/swishes-sound-pack
- https://opengameart.org/content/40-cc0-water-splash-slime-sfx
- https://opengameart.org/content/wind1
- https://opengameart.org/content/solo-seagull-sound-effects

To rebuild: in `tests/emberwing/audio`, `score.py` (calm music, stings), `moods.py` (`firstwing`), `loops.py` (`chase`, `fight`) and
`effects.py` (effects; its `roar3` is used as `roar1`) write WAV files; each was then encoded with
`afconvert -f m4af -d aac -q 127 -b 112000` (music) or `-b 80000` (effects).
