import { roof, room, sealed, stand, wayOut } from './kit';
import type { LevelDef, MechDef } from '../sim/types';
import type { Sim } from '../sim/Sim';

const door = { x: 0, w: 4.4, h: 4.6 };
/** Centre, radius and teeth. They are in mesh, so how fast each one turns follows from its teeth. */
export const GEARS = [{ x: -4.9, y: 7.3, r: 3, n: 48, rate: 1 }, { x: 0.1, y: 7.3, r: 2, n: 32, rate: -1.5 }, { x: 3.6, y: 7.3, r: 1.5, n: 24, rate: 2 }];
const Z = -11.2, SPEED = 18;
/** Degrees each gear's mark is away from its pointer. */
export const off = (s: number[]): number[] => GEARS.map(g => { const a = (((s[0] * g.rate) % 360) + 540) % 360 - 180; return Math.abs(a); });
const met = (s: Sim): boolean => off(s.state('gears')).every(a => a < 9), still = (s: Sim): boolean => s.mech('gears')!.frozen && !s.mech('gears')!.rewinding;
const gears: MechDef = {
  id: 'gears', name: 'Gear train', look: 'gears', temporal: 'both', rewind: 3, memory: 45, init: () => [390], step: (s, dt, sim) => { s[0] = (s[0] + dt * SPEED * (sim.flags?.bolt ? 2.2 : 1)) % 720; },
  parts: s => GEARS.map(g => ({ x: g.x, y: g.y, z: Z, w: g.r * 2, h: g.r * 2, d: 0.5, solid: false, rz: -s[0] * g.rate * Math.PI / 180 })),
};
export const l4: LevelDef = {
  id: 'clockwork', name: 'Clockwork', rank: 'Intermediate', line: 'Three wheels, and one moment when they agree.', powers: ['freeze', 'rewind'],
  start: { at: [0, 0, 6.5], yaw: 0 }, killY: -11,
  blocks: [...room(18, 9, -12, 13, door), ...roof(18, 9, -12, 13, { x: 0, z: -1, w: 9.6, d: 9.6 }), ...[-8.2, 8.2].flatMap(x => [5, -1.5, -8].map(z => stand('beam', x, z, 1.3, 13, 1.3))), stand('dark', -7, -4.6, 2.6, 0.9, 5), stand('dark', 7, -4.6, 2.6, 0.9, 5)],
  mechs: [gears, sealed(0, -12.5, 4.4, 4.6, s => !!s.flags.bolt)],
  levers: [{ id: 'bolt', x: 3.1, y: 0, z: -6.5, yaw: 0, name: 'Pull the bolt', ready: s => met(s) && still(s), pull: s => { s.latch('bolt', [0, 4, -12]); const g = s.mech('gears')!; g.frozen = false; }, spent: s => !!s.flags.bolt, refuse: 'It will not move. All three lamps must be lit, and the wheels must be still.' }],
  decor: [
    { k: 'arch', x: 0, y: 0, z: -11.95, w: 4.4, h: 4.6, d: 0.6 }, ...GEARS.map((g, i) => ({ k: 'lamp' as const, x: g.x, y: g.y + g.r + 0.75, z: Z + 0.1, when: (s: Sim) => (off(s.state('gears'))[i] < 9 ? 1 : 0) })),
    { k: 'wheel', x: -7.2, y: 3.2, z: -4.6, r: 2, speed: 0.5, teeth: 32, yaw: 90, back: true }, { k: 'wheel', x: 7.3, y: 2.9, z: -3.6, r: 1.7, speed: -0.6, teeth: 28, yaw: -90, back: true }, { k: 'wheel', x: 7.2, y: 5.5, z: -6.3, r: 1.9, speed: 0.54, teeth: 30, yaw: -90, back: true }, { k: 'wheel', x: -8.4, y: 8.6, z: 1.8, r: 2.6, speed: -0.3, teeth: 42, yaw: 90, back: true }, { k: 'wheel', x: 8.4, y: 9, z: 1.8, r: 2.4, speed: 0.35, teeth: 40, yaw: -90, back: true }, { k: 'wheel', x: 0, y: 12.6, z: -1, r: 4.5, speed: 0.08, teeth: 64, tilt: 90 },
    { k: 'fire', x: -7.4, y: 2.8, z: 5 }, { k: 'fire', x: 7.4, y: 2.8, z: 5 }, { k: 'fire', x: -3.4, y: 0, z: -10.3, stand: true }, { k: 'fire', x: 5, y: 0, z: -10.3, stand: true }, { k: 'shaft', x: -3, y: 16, z: -2, r: 1.5, len: 18, tilt: 0.3, warm: 0.4 }, { k: 'shaft', x: 3, y: 16, z: -5, r: 1.1, len: 18, tilt: 0.3, warm: 0.4 }, { k: 'inlay', x: 0, y: 0, z: 2.5, r: 2.8 },
  ],
  mood: { sun: [-40, 62], sunCol: 0xffcf95, sunPow: 5.6, sky: 0x77716a, ground: 0x3c2c1a, fill: 0.95, mist: 0x39332c, mistY: -14, mistK: 0.55, open: 0.6, fire: 1.5, sound: 'works' },
  exit: wayOut(-12, door, s => s.state('door')[0] > 3.4),
  says: [
    { id: 'look', when: s => s.time > 2, text: 'Each wheel has a bright mark, and a lamp at the top where that mark belongs.' },
    { id: 'scrub', when: s => s.mech('gears')!.frozen, text: 'While the wheels are held, {rewind} still turns them back. Tap it for a little, hold it for more.' },
    { id: 'met', when: s => met(s) && still(s), text: 'All three agree. Pull the bolt.' },
  ],
  hints: ['Look at the top of each wheel. A lamp lights there whenever the mark passes under it.', 'The small wheel turns twice for every turn of the large one, and the middle one turns one and a half times. They all agree every second turn of the large wheel.', 'Stop the wheels just after all three lamps flash together, then tap {rewind} until they light again.'],
};
