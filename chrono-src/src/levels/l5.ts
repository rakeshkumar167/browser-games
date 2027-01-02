import { box, crumble, floor, stand, wayOut } from './kit';
import type { LevelDef, Part } from '../sim/types';

const N = 14, TOP = 0.3 * N, FAR = -15, door = { x: 0, w: 3.4, h: 4.2, y: TOP };
const at = (i: number): number => 1.6 - i * 0.75;
/** The guardian stands on the ninth step until it topples. That is what brought the stair down. */
const FALLS = 3.6, G = 8, gy = 0.3 * (G + 1);
const guardian = (s: number[]): Part[] => { const k = Math.max(0, s[0] - FALLS), a = Math.min(2.6, k * k * 2.2), out = Math.max(0, k - 0.5), y = -Math.min(24, out * out * 7); return [{ x: Math.sin(a) * 1.5 + k * 1.1, y: gy + Math.cos(a) * 1.5 + y, z: at(G), w: 1.5, h: 3, d: 0.9, rz: -a, solid: false }, { x: 0, y: gy + 1.5, z: at(G), w: 3.6, h: 3, d: 0.7, solid: s[0] < FALLS + 0.35, hidden: true }]; };
const stair = crumble({ id: 'stair', name: 'Fallen stair', look: 'stairs', pieces: Array.from({ length: N }, (_, i) => box(0, 0.3 * (i + 1) - 0.25, at(i), 3.4, 0.5, 0.79)), hold: 4.9, gap: 0.2, floor: -22, prewarm: 15, aim: [box(0, 1.4, -1, 3.6, 3, 5), box(0, 3, -6, 3.6, 3, 5)], extra: guardian });
export const l5: LevelDef = {
  id: 'before', name: 'Before the Fall', rank: 'Intermediate', line: 'You can go back too far.', powers: ['rewind'],
  start: { at: [0, 0, 7.5], yaw: 0 }, killY: -10, past: s => Math.max(0, Math.min(1, 1 - (s.state('stair')[0] - 4.9) / 2.5)),
  blocks: [
    floor(0, 6.5, 14, 9, 0, 1.4, 11), stand('wall', 0, 11.6, 14, 10, 1.2), stand('wall', -7.5, 7.5, 1.2, 10, 7), stand('wall', 7.5, 9.5, 1.2, 6, 3), stand('column', -5.4, 3.2, 1.3, 9, 1.3), stand('column', 5.4, 3.2, 1.3, 4.4, 1.3),
    floor(0, -12, 12, 6.2, TOP, 1.2, 10), stand('wall', -4.3, FAR - 0.6, 5.2, 9, 1.2, TOP), stand('wall', 4.3, FAR - 0.6, 5.2, 9, 1.2, TOP), stand('wall', 0, FAR - 0.6, 3.4, 4.8, 1.2, TOP + 4.2), stand('column', -4.9, -10, 1.2, 6.5, 1.2, TOP), stand('column', 4.9, -10, 1.2, 6.5, 1.2, TOP), floor(0, FAR - 4.2, 5.4, 6, TOP), stand('dark', -2.2, FAR - 4.2, 1, 5, 6, TOP), stand('dark', 2.2, FAR - 4.2, 1, 5, 6, TOP), stand('dark', 0, FAR - 4.2, 3.4, 1, 6, TOP + 4.2),
  ],
  mechs: [stair],
  decor: [
    { k: 'arch', x: 0, y: TOP, z: FAR - 0.6, w: 3.4, h: 4.2, d: 1.5 }, { k: 'wheel', x: 0, y: TOP + 6.6, z: FAR + 0.05, r: 1.4, speed: 0.1, teeth: 22 }, { k: 'fire', x: -3.4, y: 0, z: 3.4, stand: true }, { k: 'fire', x: 3.4, y: 0, z: 3.4, stand: true }, { k: 'fire', x: -3, y: TOP, z: -14, stand: true }, { k: 'fire', x: 3, y: TOP, z: -14, stand: true },
    { k: 'towers', n: 14, near: 18, far: 55 }, { k: 'shaft', x: -9, y: 15, z: -2, r: 2.3, len: 30, tilt: 0.5 }, { k: 'shaft', x: -8, y: 15, z: -8, r: 1.5, len: 30, tilt: 0.5 }, { k: 'ivy', x: -6.8, y: 10, z: 7.5, w: 6, len: 6, yaw: 90 }, { k: 'ivy', x: 3, y: 10, z: 10.95, w: 7, len: 5, yaw: 180 }, { k: 'ivy', x: 4.6, y: TOP + 9, z: FAR + 0.05, w: 4, len: 5, yaw: 0 }, { k: 'rubble', x: 2, y: 0, z: 4, r: 2.4, n: 16 }, { k: 'rubble', x: -4.6, y: 0, z: 6, r: 1.6, n: 10 }, { k: 'fern', x: -6, y: 0, z: 5.6, r: 1.2, n: 8 }, { k: 'fern', x: 6, y: 0, z: 7, r: 1.2, n: 7 }, { k: 'inlay', x: 0, y: 0, z: 7, r: 2.4 },
  ],
  mood: { sun: [-112, 30], sunCol: 0xffb877, sunPow: 4.6, sky: 0x8a98b4, ground: 0x3d3428, fill: 0.5, mist: 0x58616f, mistY: -7, mistK: 1.2, open: 0.6, fire: 1, sound: 'chasm' },
  exit: { ...wayOut(FAR, door, () => true) },
  says: [
    { id: 'stair', when: s => s.time > 2, text: 'Something heavy stood on this stair once.' },
    { id: 'guard', when: s => s.state('stair')[0] < 3 && s.player.y > 1.2, text: 'In this hour the guardian still stands. Wait for it.' },
  ],
  hints: ['Turn the stair back and watch the whole fall from a distance. See what goes first.', 'The guardian blocks the way until it topples. A moment later the steps give way, from the lowest upwards.', 'Turn time all the way back, climb to the guardian, and run the instant it falls.'],
};
