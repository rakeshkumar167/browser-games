import { box, dropper, floor, stand } from './kit';
import type { LevelDef, MechDef, Part } from '../sim/types';

/** Three stones on a great wheel. One passes the top, level with the road, every three seconds or so. */
const R = 8;
const wheel: MechDef = {
  id: 'wheel', name: 'Turning stones', look: 'wheel', temporal: 'both', init: () => [0.9], step: (s, dt) => { s[0] = (s[0] + (dt * Math.PI * 2) / 8.6) % (Math.PI * 2); },
  parts: s => [0, 1, 2].map((i): Part => { const a = s[0] + (i * Math.PI * 2) / 3; return { x: Math.sin(a) * R, y: -0.3 - R + Math.cos(a) * R, z: -22.5, w: 3.4, h: 0.6, d: 5, solid: true }; }),
};
export const l1: LevelDef = {
  id: 'bridge', name: 'The Falling Bridge', rank: 'Beginner', line: 'It has been falling for a thousand years.', powers: ['freeze'],
  start: { at: [0, 0, 5], yaw: 0 }, killY: -11, checks: [{ box: box(0, 0.5, -17, 4, 2, 5.4), at: [0, 0, -15], yaw: 0 }],
  blocks: [
    floor(0, 3, 15, 12, 0, 1.4, 11), stand('wall', -6.9, 8.4, 1.2, 9, 2), stand('wall', 6.9, 8.4, 1.2, 9, 2), stand('wall', 0, 9.6, 15, 10, 1.2), stand('column', -5.6, -1.6, 1.3, 8.5, 1.3), stand('column', 5.6, -1.6, 1.3, 3.4, 1.3), stand('column', -5.6, 4, 1.3, 8.5, 1.3), stand('column', 5.6, 4, 1.3, 8.5, 1.3),
    floor(0, -5.75, 3.4, 5.5, 0, 1, 0, 'bridge'), floor(0, -17, 3.8, 6, 0, 1.2, 0, 'bridge'), floor(0, -17, 2.8, 4, -1.1, 22, 0, 'wall'),
    floor(0, -32, 15, 14, 0, 1.4, 11), stand('wall', -5, -38.4, 6, 11, 1.2), stand('wall', 5, -38.4, 6, 11, 1.2), stand('wall', 0, -38.4, 4, 6.4, 1.2, 4.6), stand('column', -5.6, -27, 1.3, 8.5, 1.3), stand('column', 5.6, -27, 1.3, 8.5, 1.3), stand('column', -5.6, -32.5, 1.3, 8.5, 1.3), stand('column', 5.6, -32.5, 1.3, 4, 1.3), floor(0, -42, 6, 6),
  ],
  mechs: [dropper('stone', box(0, -0.35, -11.25, 3.4, 0.7, 5.5), 1.5), wheel],
  decor: [
    { k: 'arch', x: 0, y: 0, z: -38.4, w: 4, h: 4.6, d: 1.5 }, { k: 'arch', x: 0, y: -7.4, z: -5.6, w: 5.4, h: 6.4, d: 3, yaw: 90 }, { k: 'fire', x: -4, y: 0, z: -1.2, stand: true }, { k: 'fire', x: 4, y: 0, z: -1.2, stand: true }, { k: 'fire', x: -4, y: 0, z: -35.5, stand: true }, { k: 'fire', x: 4, y: 0, z: -35.5, stand: true },
    { k: 'wheel', x: 0, y: 7.4, z: -37.7, r: 1.5, speed: 0.1, teeth: 24 }, { k: 'towers', n: 15, near: 17, far: 60 }, { k: 'shaft', x: -9, y: 15, z: -14, r: 2.6, len: 34, tilt: 0.5 }, { k: 'shaft', x: -10, y: 15, z: -22, r: 1.9, len: 34, tilt: 0.5 }, { k: 'shaft', x: -8, y: 15, z: -3, r: 1.6, len: 28, tilt: 0.5 },
    { k: 'ivy', x: -3, y: 9, z: 8.9, w: 5, len: 4, yaw: 180 }, { k: 'ivy', x: 4, y: 10.6, z: -37.7, w: 5, len: 4, yaw: 0 }, { k: 'ivy', x: -5, y: 10.8, z: -37.7, w: 3, len: 5, yaw: 0 }, { k: 'rubble', x: 5, y: 0, z: 1, r: 1.8, n: 14 }, { k: 'rubble', x: -5, y: 0, z: -30, r: 1.8, n: 12 }, { k: 'fern', x: -6, y: 0, z: 1.5, r: 1.1, n: 6 }, { k: 'fern', x: 6, y: 0, z: -34, r: 1.1, n: 6 }, { k: 'inlay', x: 0, y: 0, z: 3, r: 2.6 }, { k: 'inlay', x: 0, y: 0, z: -31, r: 2.6 },
  ],
  mood: { sun: [-118, 34], sunCol: 0xffc586, sunPow: 5.2, sky: 0x8fa3bb, ground: 0x3d3428, fill: 0.55, mist: 0x5d6672, mistY: -7, mistK: 1.25, open: 0.55, fire: 1, sound: 'chasm' },
  exit: { box: box(0, 1, -40.6, 4, 2, 2.4), face: [0, 2.3, -41.6, 4, 4.6], open: () => true },
  says: [
    { id: 'walk', when: s => s.time > 1.2, text: '{move} to walk. Look around with the mouse.' },
    { id: 'freeze', when: s => s.player.z < 0.5, text: 'Point at the falling stone. {freeze} stops it in time. You keep moving.' },
    { id: 'again', when: s => s.player.z < -14 && s.player.grounded, text: 'You can hold one thing at a time. Holding another lets the first one go.' },
  ],
  hints: ['Watch the stone in the gap for a while. It always comes back level with the road.', 'A frozen thing stays exactly where it is, and it will carry your weight.', 'Stand at the edge, and stop the stone in the moment it is level. The wheel beyond obeys the same rule.'],
};
