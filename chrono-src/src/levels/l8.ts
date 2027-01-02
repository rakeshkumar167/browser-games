import { box, crumble, dropper, floor, smooth, stand } from './kit';
import type { LevelDef, MechDef } from '../sim/types';
import type { Sim } from '../sim/Sim';

export const CLOCK = { x: 0, y: 14, z: -46, r: 13 };
/** The great hand: sixteen beats to a turn, and it rests on each. State: seconds since XII. */
const hand: MechDef = {
  id: 'hand', name: 'Great hand', look: 'hand', temporal: 'both', rewind: 3, init: () => [5], step: (s, dt) => { s[0] = (s[0] + dt) % 16; }, aim: [box(CLOCK.x, CLOCK.y, CLOCK.z, 24, 24, 1)],
  parts: s => { const n = Math.floor(s[0]), k = smooth(Math.min(1, (s[0] - n) / 0.16)); return [{ x: CLOCK.x, y: CLOCK.y, z: CLOCK.z + 1, w: 1, h: 20, d: 0.4, rz: -((n + k - 1) * Math.PI) / 8, solid: false }]; },
};
/** True while the hand rests at XII. */
export const atTwelve = (s: number[]): boolean => s[0] >= 0.16 && s[0] < 1;
const steps: MechDef = {
  id: 'ascent', name: 'Rising steps', look: 'dropper', temporal: 'none', init: () => [0], step: (s, dt, sim) => { if (sim.flags.lock) s[0] = Math.min(7, s[0] + dt); },
  parts: s => Array.from({ length: 8 }, (_, i) => { const k = smooth((s[0] - 1.6 - i * 0.4) / 2); return { x: 0, y: 0.25 * (i + 1) - 0.25 - 16 * (1 - k), z: -21.65 - i * 1.3, w: 3.6, h: 0.5, d: 1.3, ry: (1 - k) * 1.5, solid: k > 0.97 }; }),
};
const both = (s: Sim): boolean => s.plate('west') && s.plate('east'), still = (s: Sim): boolean => s.mech('hand')!.frozen && !s.mech('hand')!.rewinding;
export const l8: LevelDef = {
  id: 'paradox', name: 'The Paradox', rank: 'Expert', line: 'Everything you were, at once.', powers: ['freeze', 'rewind', 'echo'], echoes: 2, record: 10,
  start: { at: [0, 0, 6], yaw: 0 }, killY: -11, checks: [{ box: box(0, 0.5, -15, 11, 2, 11), at: [0, 0, -12], yaw: 0 }],
  blocks: [
    floor(0, 5, 10, 10, 0, 1.4, 11), floor(-7, 2, 4.2, 2.8, 0, 0.8, 0, 'bridge'), floor(-12.5, 2, 7, 7, 0, 1.3, 9), floor(13.5, 2, 7, 7, 0, 1.3, 9), stand('wall', 0, 10.6, 10, 2.2, 1.2), stand('column', -4.2, 9, 1.1, 6, 1.1), stand('column', 4.2, 9, 1.1, 6, 1.1), stand('column', -15, 4.5, 1.1, 5, 1.1), stand('column', 16, 4.5, 1.1, 5, 1.1), stand('column', -15, -0.5, 1.1, 2.4, 1.1), stand('column', 16, -0.5, 1.1, 5, 1.1),
    floor(0, -15, 12, 12, 0, 1.4, 12), stand('column', -5.1, -10, 1, 4.6, 1), stand('column', 5.1, -10, 1, 4.6, 1), stand('column', -5.1, -20, 1, 4.6, 1), stand('column', 5.1, -20, 1, 4.6, 1),
    floor(0, -35, 9, 6, 2, 1.4, 11), stand('beam', -2.6, -37, 1.1, 5.4, 1.1, 2), stand('beam', 2.6, -37, 1.1, 5.4, 1.1, 2), stand('beam', 0, -37, 6.6, 0.9, 1.3, 7.4),
  ],
  mechs: [
    dropper('keystone', box(7.5, -0.35, 2, 5, 0.7, 3), 1), crumble({ id: 'span', name: 'Fallen span', look: 'stones', pieces: Array.from({ length: 6 }, (_, i) => box(0, -0.35, -0.75 - i * 1.5, 3.2, 0.7, 1.48)), hold: 6, gap: 0.3, floor: -22, prewarm: 14, aim: [box(0, -0.3, -4.5, 3.4, 1.4, 9)] }), hand, steps,
  ],
  plates: [{ id: 'west', x: -13, y: 0, z: 2, r: 1.25 }, { id: 'east', x: 14, y: 0, z: 2, r: 1.25 }],
  levers: [{ id: 'lock', x: 0, y: 0, z: -18, yaw: 0, name: 'Turn the lock', ready: s => both(s) && still(s) && atTwelve(s.state('hand')), pull: s => { s.latch('lock', [0, 2, -20]); s.mech('hand')!.frozen = false; }, spent: s => !!s.flags.lock, refuse: 'The lock waits for both plates, and for the great hand to rest at the top.' }],
  decor: [
    { k: 'fire', x: -3.9, y: 0, z: 1, stand: true }, { k: 'fire', x: 3.9, y: 0, z: 7, stand: true }, { k: 'fire', x: -4, y: 0, z: -19.4, stand: true }, { k: 'fire', x: 4, y: 0, z: -19.4, stand: true }, { k: 'inlay', x: 0, y: 0, z: 5, r: 2.8 }, { k: 'inlay', x: 0, y: 0, z: -14, r: 3.6 }, { k: 'arch', x: 0, y: 2, z: -37, w: 4.1, h: 5.4, d: 1.2 },
    { k: 'lamp', x: -1.1, y: 1.5, z: -18.7, when: s => (s.plate('west') ? 1 : 0) }, { k: 'lamp', x: 1.1, y: 1.5, z: -18.7, when: s => (s.plate('east') ? 1 : 0) }, { k: 'lamp', x: 0, y: 2.1, z: -18.7, when: s => (atTwelve(s.state('hand')) ? 1 : 0) },
    { k: 'floats', n: 11, near: 20, far: 48 }, { k: 'towers', n: 16, near: 30, far: 75 }, { k: 'shaft', x: -10, y: 19, z: -12, r: 2.6, len: 38, tilt: 0.3, warm: -0.5 }, { k: 'shaft', x: 9, y: 20, z: -22, r: 2, len: 38, tilt: 0.3, warm: -0.5 }, { k: 'rubble', x: -14.6, y: 0, z: -0.4, r: 1, n: 8 }, { k: 'fern', x: -10.5, y: 0, z: 4.6, r: 0.9, n: 6 }, { k: 'fern', x: 4.2, y: 0, z: 2, r: 0.7, n: 4 },
  ],
  mood: { sun: [-35, 44], sunCol: 0xc9dcf2, sunPow: 3.6, sky: 0x7e9ab8, ground: 0x2b2c33, fill: 0.6, mist: 0x4f6580, mistY: -7, mistK: 1.1, open: 0.16, fire: 1.1, sound: 'void' },
  exit: { box: box(0, 3, -36.4, 4, 2, 2.2), face: [0, 4.6, -37, 4.1, 5.2], open: s => !!s.flags.lock },
  says: [
    { id: 'start', when: s => s.time > 2.5, text: 'Freeze, rewind and echo. Here you have all three.' },
    { id: 'dais', when: s => s.player.z < -10, text: 'The lock has three lamps: one for each plate, and one for the great hand.' },
    { id: 'lock', when: s => !!s.flags.lock, text: 'The way is rising.' },
  ],
  hints: ['Count the lamps on the lock in the middle. Each has its own cause somewhere in this chamber.', 'The plates must still be held when you reach the lock, and you cannot be there yourself. The stone to the right falls and rises like one you have met.', 'Leave an echo on each plate, freezing the stone to reach the right one. Turn the fallen span back, cross it, and hold the great hand when it rests at the top.'],
};
