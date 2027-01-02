import { box, crumble, floor, roof, room, sealed, stand, wayOut } from './kit';
import type { LevelDef, MechDef } from '../sim/types';

const door = { x: 0, w: 4.4, h: 4.6 }, HOLD = 8;
/** Where the swinging spout turns, how long it is, and where the basin stands. */
export const SPOUT = { x: -0.6, y: 2.75, z: -4, len: 3.4, swing: 72 }, AIM = 34, BASIN = { x: 3.3, z: -1.4, r: 1.9, rim: 1 };
const channel = crumble({ id: 'channel', name: 'Broken channel', look: 'channel', temporal: 'both', pieces: [box(-4, 3, -4, 2.05, 0.5, 1), box(-1.95, 2.9, -4, 2.05, 0.5, 1)], hold: HOLD, gap: 0.35, floor: -2.7, prewarm: 13, lie: true, aim: [box(-3, 2.9, -4, 4.2, 1.2, 1.4), box(-3, 0.4, -4, 4.2, 0.8, 1.4)] });
export const angle = (s: number[]): number => SPOUT.swing * Math.sin((s[0] * Math.PI * 2) / 9);
const vane: MechDef = {
  id: 'vane', name: 'Swinging spout', look: 'vane', temporal: 'both', init: () => [0], step: (s, dt) => { s[0] = (s[0] + dt) % 9; },
  parts: s => { const a = angle(s) * Math.PI / 180; return [{ x: SPOUT.x + Math.cos(a) * SPOUT.len / 2, y: SPOUT.y, z: SPOUT.z + Math.sin(a) * SPOUT.len / 2, w: SPOUT.len, h: 0.5, d: 0.9, ry: -a, solid: false }]; },
  aim: [box(SPOUT.x + 1, SPOUT.y, SPOUT.z, 3.6, 1, 4.4)],
};
/** The water itself: how wet each stretch is, and how full the basin. It only follows the stone. */
const flow: MechDef = {
  id: 'flow', name: 'Water', look: 'flow', temporal: 'none', init: () => [0, 0, 0],
  step: (s, dt, sim) => {
    if (!sim.byId.has('vane')) return; const c = sim.state('channel'), whole = c[1] > -0.2 && c[4] > -0.2, to = (v: number, on: boolean, k: number) => (on ? Math.min(1, v + dt * k) : Math.max(0, v - dt * k * 1.6));
    s[0] = to(s[0], whole, 1.1); s[1] = to(s[1], s[0] > 0.95, 1.3); const pours = s[1] > 0.95 && Math.abs(angle(sim.state('vane')) - AIM) < 14;
    s[2] = sim.flags.full ? 1 : Math.max(0, Math.min(1, s[2] + dt * (pours ? 1 / 10 : -1 / 60)));
  },
  parts: () => [],
};
export const l6: LevelDef = {
  id: 'water', name: 'The Water Clock', rank: 'Advanced', line: 'The hour is measured by what reaches the bowl.', powers: ['freeze', 'rewind'],
  start: { at: [0, 0, 7], yaw: 0 }, killY: -11,
  blocks: [...room(20, 9, -11, 11, door), ...roof(20, 9, -11, 11, { x: 1, z: -1.6, w: 9, d: 8 }), ...[-9.2, 9.2].flatMap(x => [4, -4, -10.2].filter(z => x > 0 || z !== -4).map(z => stand('beam', x, z, 1.3, 11, 1.3))), stand('hidden', BASIN.x, BASIN.z, 3.3, 1, 3.3), stand('beam', SPOUT.x, SPOUT.z, 0.8, 2.3, 0.8), stand('beam', -5.6, -4, 0.8, 2.6, 0.8), floor(-7.5, -4, 5, 1, 3.15, 0.5, 0, 'hidden'), stand('dark', -9.4, -4, 1.2, 5.4, 2.6)],
  mechs: [channel, vane, flow, sealed(0, -11.5, 4.4, 4.6, s => !!s.flags.full)],
  decor: [
    { k: 'arch', x: 0, y: 0, z: -10.95, w: 4.4, h: 4.6, d: 0.6 }, { k: 'wheel', x: 0, y: 8, z: -10.8, r: 2.1, speed: 0.08, teeth: 36 }, { k: 'fire', x: -8.4, y: 2.8, z: 4 }, { k: 'fire', x: 8.4, y: 2.8, z: 4 }, { k: 'fire', x: -3.4, y: 0, z: -9.6, stand: true }, { k: 'fire', x: 3.4, y: 0, z: -9.6, stand: true }, { k: 'water', x: 7.6, y: 0.06, z: -6.6, w: 3.6, d: 4 }, { k: 'water', x: -4.6, y: 0.05, z: -6.9, w: 5, d: 2 }, { k: 'shaft', x: 2, y: 15, z: -3, r: 1.7, len: 17, tilt: 0.16, warm: -0.5 },
    { k: 'ivy', x: -9.9, y: 11, z: 0, w: 14, len: 5, yaw: 90 }, { k: 'ivy', x: 9.9, y: 11, z: -2, w: 12, len: 5, yaw: -90 }, { k: 'ivy', x: 6, y: 11, z: -10.9, w: 6, len: 4, yaw: 0 }, { k: 'fern', x: 8, y: 0, z: -2.6, r: 1.1, n: 8 }, { k: 'fern', x: -7.6, y: 0, z: -7, r: 1.2, n: 9 }, { k: 'rubble', x: -7, y: 0, z: 0.5, r: 1.6, n: 12 }, { k: 'inlay', x: 0, y: 0, z: 4.5, r: 2.2 },
  ],
  mood: { sun: [25, 74], sunCol: 0xb9dbe6, sunPow: 5, sky: 0x66868e, ground: 0x24302c, fill: 0.95, mist: 0x2b3f45, mistY: -14, mistK: 0.6, open: 0.5, fire: 1.5, sound: 'water' },
  exit: wayOut(-11, door, s => s.state('door')[0] > 3.4),
  rules: s => { if (s.state('flow')[2] >= 1) s.latch('full', [BASIN.x, 1, BASIN.z]); },
  says: [
    { id: 'bowl', when: s => s.time > 2, text: 'The bowl is dry. Water still runs at the far left.' },
    { id: 'part', when: s => s.state('flow')[2] > 0.3 && s.state('channel')[1] < -0.3, text: 'The channel gave way again, but the bowl keeps what it has.' },
  ],
  hints: ['Follow the water from the wall on the left. See where it stops, and what swings beyond the break.', 'The channel can be mended by turning it back, for a few seconds. The spout only helps while it points at the bowl.', 'Hold the spout still while it points at the bowl. Then turn the channel back, as often as the bowl needs.'],
};
