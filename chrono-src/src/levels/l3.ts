import { roof, room, sealed, stand, wayOut } from './kit';
import type { LevelDef } from '../sim/types';

const door = { x: 0, w: 5, h: 5.4 };
export const l3: LevelDef = {
  id: 'two', name: 'Two of Me', rank: 'Intermediate', line: 'The door expects company.', powers: ['echo'], echoes: 1, record: 8,
  start: { at: [0, 0, 6], yaw: 0 }, killY: -11,
  blocks: [...room(24, 9, -10, 10, door), ...roof(24, 9, -10, 10, { x: 0, z: 0.5, w: 6, d: 6 }), ...[-11, 11].flatMap(x => [4, -3.2, -9.3].map(z => stand('beam', x, z, 1.4, 10, 1.4))), ...[-4.2, 4.2].map(x => stand('beam', x, -9.3, 1.3, 10, 1.4)), stand('column', -5.4, 3.4, 1.3, 10, 1.3), stand('column', 5.4, 3.4, 1.3, 10, 1.3)],
  mechs: [sealed(0, -10.5, 5, 5.4, s => !!s.flags.door)], plates: [{ id: 'left', x: -8, y: 0, z: -3.4, r: 1.25 }, { id: 'right', x: 8, y: 0, z: -3.4, r: 1.25 }],
  decor: [
    { k: 'arch', x: 0, y: 0, z: -9.95, w: 5, h: 5.4, d: 0.6 }, { k: 'fire', x: -4.2, y: 2.7, z: -8.3 }, { k: 'fire', x: 4.2, y: 2.7, z: -8.3 }, { k: 'fire', x: -10.1, y: 2.7, z: 4 }, { k: 'fire', x: 10.1, y: 2.7, z: 4 }, { k: 'inlay', x: 0, y: 0, z: 3, r: 2.2 }, { k: 'wheel', x: 0, y: 9.6, z: 0.5, r: 2.9, speed: 0.06, teeth: 44, tilt: 90 },
    { k: 'lamp', x: -2.9, y: 6.5, z: -9.8, when: s => (s.plate('left') ? 1 : 0) }, { k: 'lamp', x: 2.9, y: 6.5, z: -9.8, when: s => (s.plate('right') ? 1 : 0) }, { k: 'shaft', x: 0, y: 15, z: 2, r: 1.5, len: 15, tilt: 0.08, warm: -0.6 }, { k: 'banner', x: -7.6, y: 8, z: -9.9, yaw: 0 }, { k: 'banner', x: 7.6, y: 8, z: -9.9, yaw: 0 }, { k: 'rubble', x: -10.6, y: 0, z: 7.5, r: 1.3, n: 12 }, { k: 'rubble', x: 10.4, y: 0, z: -7, r: 1.2, n: 9 },
  ],
  mood: { sun: [15, 76], sunCol: 0x9fb8d8, sunPow: 5, sky: 0x4d6076, ground: 0x2a2018, fill: 0.95, mist: 0x1d2530, mistY: -14, mistK: 0.5, open: 0.25, fire: 1.7, sound: 'hall' },
  exit: wayOut(-10, door, s => s.state('door')[0] > 3.4),
  rules: s => { if (s.plate('left') && s.plate('right')) s.latch('door', [0, 3, -10]); },
  says: [
    { id: 'echo', when: s => s.time > 2, text: 'Two plates, one of you. {echo} starts recording what you do. {echo} again sends you back, and your echo does it once more.' },
    { id: 'rec', when: s => !!s.take, text: 'Recording. Do what you want repeated, then press {echo}.' },
    { id: 'go', when: s => s.echoes.length > 0, text: 'It stays where your recording ended. Now do something else.' },
  ],
  hints: ['Each lamp above the door belongs to one plate. Both must be lit at the same moment.', 'An echo stays at the place where its recording ended, and it has weight.', 'Start recording, walk to one plate and press {echo} while standing on it. Then take the other plate yourself.'],
};
