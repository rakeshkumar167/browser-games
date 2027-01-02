import { box, floor, room, stand, vine, wayOut } from './kit';
import type { LevelDef } from '../sim/types';

const H = 3.2, door = { x: 7, w: 3, h: 3.8, y: H };
const steps = Array.from({ length: 10 }, (_, i) => box(-7.1, 0.32 * (i + 1) - 0.14, 5.55 - i * 0.9, 2.7, 0.28, 0.94));
const span = Array.from({ length: 8 }, (_, i) => box(-4.375 + i * 1.25, H - 0.16, -6, 1.3, 0.32, 2.2));
export const l2: LevelDef = {
  id: 'garden', name: 'The Forgotten Garden', rank: 'Beginner', line: 'What withered here was once a stair.', powers: ['rewind'],
  start: { at: [1, 0, 6.5], yaw: 0.25 }, killY: -11,
  blocks: [...room(18, 9, -9, 9, door), floor(-7, -6, 4, 6, H, H, 0, 'wall'), floor(7, -6, 4, 6, H, H, 0, 'wall'), stand('column', -3.6, 0.5, 1.1, 6.5, 1.1), stand('column', 3.6, 0.5, 1.1, 6.5, 1.1), stand('column', 3.6, 6, 1.1, 2.6, 1.1), stand('stump', 0, 0.5, 1.9, 0.9, 1.9), stand('wall', 5.1, -3.4, 0.35, 0.5, 0.7, H), stand('wall', 8.7, -3.4, 0.6, 1, 0.7, H)],
  mechs: [vine('stair', 'Withered stair', steps, 6.5, 0.3), vine('span', 'Withered span', span, 6.5, 0.28)],
  decor: [
    { k: 'arch', x: 7, y: H, z: -9.6, w: 3, h: 3.8, d: 1.5 }, { k: 'wheel', x: 7, y: 8, z: -8.85, r: 0.85, speed: 0.12, teeth: 16 }, { k: 'inlay', x: 0, y: 0, z: 0.5, r: 2.5 }, { k: 'wheel', x: 0, y: 1.05, z: 0.5, r: 0.85, speed: 0, teeth: 20, tilt: 90 },
    { k: 'shaft', x: -5, y: 13, z: -2, r: 2.2, len: 18, tilt: 0.42, warm: 0.6 }, { k: 'shaft', x: 1, y: 13, z: 3, r: 1.6, len: 18, tilt: 0.42, warm: 0.6 }, { k: 'towers', n: 9, near: 22, far: 48 },
    { k: 'ivy', x: -8.9, y: 9, z: 1, w: 14, len: 5, yaw: 90 }, { k: 'ivy', x: 8.9, y: 9, z: 2, w: 13, len: 6, yaw: -90 }, { k: 'ivy', x: -2, y: 9, z: -8.9, w: 12, len: 5, yaw: 0 }, { k: 'ivy', x: 0, y: 9, z: 8.9, w: 14, len: 6, yaw: 180 }, { k: 'ivy', x: 7, y: H, z: -2.95, w: 3.6, len: 2.4, yaw: 0 }, { k: 'ivy', x: -7.4, y: H, z: -2.95, w: 2, len: 1.6, yaw: 0, dead: true },
    { k: 'fern', x: 6.6, y: 0, z: 5, r: 2.2, n: 18 }, { k: 'fern', x: 7, y: 0, z: -0.8, r: 1.6, n: 12 }, { k: 'fern', x: -2.4, y: 0, z: -7, r: 1.8, n: 14 }, { k: 'fern', x: 2.6, y: 0, z: -7.4, r: 1.8, n: 14 }, { k: 'fern', x: -3, y: 0, z: 7.6, r: 1.2, n: 8 }, { k: 'rubble', x: 4, y: 0, z: 6.4, r: 1.5, n: 10 },
  ],
  mood: { sun: [-52, 52], sunCol: 0xffe2b0, sunPow: 5.4, sky: 0x9fc2b4, ground: 0x46502c, fill: 0.75, mist: 0x8b9f8a, mistY: -12, mistK: 0.5, open: 1, fire: 0, sound: 'garden' },
  exit: wayOut(-9, door, () => true),
  says: [
    { id: 'rewind', when: s => s.time > 2.5, text: 'The dead vines remember. Point at them and hold {rewind} to turn their time back.' },
    { id: 'span', when: s => s.player.y > 2.9, text: 'Another one, across the gap.' },
  ],
  hints: ['A pale outline shows where the stair once stood, against the left wall.', 'Turned far enough back, the vines are strong again. They stay that way for a few seconds, then wither from the bottom.', 'Stand close to the lowest step, turn time back until it will go no further, and climb straight away.'],
};
