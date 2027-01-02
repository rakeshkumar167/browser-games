import { box, portcullis, roof, room, sealed, stand, wayOut } from './kit';
import type { LevelDef } from '../sim/types';

const door = { x: 0, w: 5, h: 5.4 }, STAYS = 4 * 60;
export const l7: LevelDef = {
  id: 'three', name: 'The Three Timelines', rank: 'Advanced', line: 'One to hold, one to pull, one to leave.', powers: ['echo'], echoes: 2, record: 9,
  start: { at: [0, 0, 8], yaw: 0 }, killY: -11,
  blocks: [
    ...room(26, 11, -12, 10, door), ...roof(26, 11, -12, 10, { x: 0, z: 0, w: 7, d: 8 }), ...[-12, 12].flatMap(x => [7, -11.2].map(z => stand('beam', x, z, 1.4, 10, 1.4))), ...[-4.2, 4.2].map(x => stand('beam', x, -11.3, 1.3, 10, 1.4)),
    // the right-hand cell
    stand('wall', 7, 1.9, 0.8, 4.6, 2.2), stand('wall', 7, -3.9, 0.8, 4.6, 2.2), stand('wall', 7, -1, 0.8, 1, 3.6, 3.6), stand('wall', 10, 3.4, 6.8, 4.6, 0.8), stand('wall', 10, -5.4, 6.8, 4.6, 0.8),
    // the left-hand cell
    stand('wall', -7, -4.6, 0.8, 4.6, 1.6), stand('wall', -7, -10.2, 0.8, 4.6, 2), stand('wall', -7, -7.3, 0.8, 1, 3.8, 3.6), stand('wall', -10, -3.4, 6.8, 4.6, 0.8),
  ],
  mechs: [portcullis('gateB', box(7, 1.8, -1, 0.3, 3.6, 3.6), s => s.plate('one')), portcullis('gateC', box(-7, 1.8, -7.3, 0.3, 3.6, 3.8), s => !!s.flags.out || (s.pulls.two !== undefined && s.ticks - s.pulls.two < STAYS)), sealed(0, -12.5, 5, 5.4, s => !!s.flags.out)],
  plates: [{ id: 'one', x: -8.5, y: 0, z: 3, r: 1.25 }],
  levers: [
    { id: 'two', x: 11, y: 0, z: -1, yaw: -90, name: 'Pull the lever', ready: () => true, pull: () => {}, refuse: '' },
    { id: 'three', x: -11, y: 0, z: -7.3, yaw: 90, name: 'Pull the lever', ready: () => true, pull: s => s.latch('out', [0, 3, -12]), spent: s => !!s.flags.out, refuse: '' },
  ],
  decor: [
    { k: 'arch', x: 0, y: 0, z: -11.95, w: 5, h: 5.4, d: 0.6 }, { k: 'inlay', x: 0, y: 0, z: 3.5, r: 3.2 }, { k: 'wheel', x: 0, y: 9.6, z: 0, r: 3.3, speed: 0.05, teeth: 48, tilt: 90 }, { k: 'fire', x: -4.2, y: 2.7, z: -10.3 }, { k: 'fire', x: 4.2, y: 2.7, z: -10.3 }, { k: 'fire', x: -11.1, y: 2.7, z: 7 }, { k: 'fire', x: 11.1, y: 2.7, z: 7 }, { k: 'fire', x: 10.6, y: 0, z: 1.8, stand: true }, { k: 'fire', x: -10.6, y: 0, z: -10.4, stand: true },
    { k: 'lamp', x: -1.7, y: 6.6, z: -11.8, when: s => (s.plate('one') ? 1 : 0) }, { k: 'lamp', x: 0, y: 6.9, z: -11.8, when: s => s.state('gateC')[0] }, { k: 'lamp', x: 1.7, y: 6.6, z: -11.8, when: s => (s.flags.out ? 1 : 0) }, { k: 'lamp', x: 6.5, y: 4.15, z: -1, when: s => (s.plate('one') ? 1 : 0) }, { k: 'lamp', x: -6.5, y: 4.15, z: -7.3, when: s => s.state('gateC')[0] },
    { k: 'banner', x: -12.95, y: 8.2, z: 1, yaw: 90 }, { k: 'banner', x: 12.95, y: 8.2, z: 5, yaw: -90 }, { k: 'banner', x: 8, y: 8.6, z: -11.9, yaw: 0 }, { k: 'banner', x: -8, y: 8.6, z: -11.9, yaw: 0 }, { k: 'shaft', x: 0, y: 15, z: 1, r: 2, len: 15, tilt: 0.06, warm: -0.7 }, { k: 'rubble', x: 11.6, y: 0, z: 9.6, r: 1.2, n: 9 },
  ],
  mood: { sun: [10, 78], sunCol: 0x8fb0e0, sunPow: 5, sky: 0x44597a, ground: 0x241e1c, fill: 0.95, mist: 0x18212f, mistY: -14, mistK: 0.5, open: 0.2, fire: 1.7, sound: 'hall' },
  exit: wayOut(-12, door, s => s.state('door')[0] > 3.4),
  says: [
    { id: 'two', when: s => s.time > 2, text: 'You may leave two echoes here. {replay} makes them all begin again, {release} lets the last one go.' },
    { id: 'gate', when: s => s.state('gateC')[0] > 0.9 && !s.flags.out, text: 'The left gate is open, but not for long.' },
  ],
  hints: ['The plate on the left opens the gate on the right, for as long as something stands on it.', 'The lever behind the right gate opens the left gate for four seconds. That is too short for whoever pulled it.', 'Your first echo holds the plate. Your second pulls the lever. Be at the left gate when it does, and press {replay} if you were late.'],
};
