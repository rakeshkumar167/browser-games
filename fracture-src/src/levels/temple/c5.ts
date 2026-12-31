import type { LevelDef } from '../types';
import { Kit } from '../kit';
const k = new Kit();
k.floor(0, 0, -16, 18, 50, { root: 12 }).floor(0, 13, -16, 18, 50);
k.wall(0, 0, 8.6, 18, 12, 1.2);
/** a side wall made of piers, with slots too narrow to fall through */
const side = (x: number, from: number, to: number) => { const n = Math.round((from - to) / 4), w = (from - to) / n; for (let i = 0; i < n; i++) { const z = from - w * (i + 0.5); k.wall(x, 0, z, 1.2, 12, w - 0.5); k.wall(x, 0, z - w / 2, 1.2, 3.5, 0.5).wall(x, 9, z - w / 2, 1.2, 3, 0.5); } };
side(-8.6, 8, -40); side(8.6, 8, -13.5); side(8.6, -28.5, -40);
// the hidden passage through the east wall
k.wall(8.6, 0, -21, 1.2, 5.5, 15).wall(8.6, 8.5, -21, 1.2, 3.5, 15).wall(8.6, 5.5, -21, 1.2, 3, 7);
k.floor(10.7, 5.5, -21, 3, 15).floor(10.7, 9.5, -21, 3, 15).wall(12.5, 4.5, -21, 0.8, 5, 15).wall(10.7, 5.5, -13.2, 3, 3, 0.6).wall(10.7, 5.5, -28.8, 3, 3, 0.6);
k.box([6, 5, -15.3], [4, 1, 3.6], 'floor');
// dividers
k.wall(0, 0, -8, 16, 7, 1);
k.box([-5.5, 6, 0], [4, 1, 4], 'floor');
k.add({ kind: 'ball', id: 'sphere', p: [-4, 0.75, -13], r: 0.7 }).add({ kind: 'plate', id: 'plate', p: [3, 12, -19], n: 'down', size: 2.6 });
k.gate('door', 0, 0, -24, { w: 16, h: 12, ow: 4, oh: 4, up: 8, when: ['plate'] });
k.box([0, 8, -29.6], [16, 8, 1], 'wall').wall(0, 0, -34.6, 16, 8, 1);
k.wall(-5.5, 0, -40.6, 7, 12, 1.2).wall(5.5, 0, -40.6, 7, 12, 1.2).wall(0, 0, -40.6, 4, 8, 1.2);
k.floor(0, 8, -44.5, 6, 7).floor(0, 13, -44.5, 6, 7);
export const c5: LevelDef = {
  id: 'upside-down', name: 'Upside Down', line: 'The builders never settled on a floor.',
  spawn: [0, 0, 5], yaw: 0, gravity: ['down', 'up'], pulse: false, bounds: { p: [0, 6, -20], s: [40, 40, 80] },
  blocks: k.blocks, devices: k.devices,
  checkpoints: [{ p: [0, 6, -11], s: [16, 12, 4], at: [0, 0, -11], yaw: 0 }, { p: [0, 6, -26.5], s: [16, 12, 3], at: [0, 0, -26.8], yaw: 0 }],
  hints: [
    { p: [0, 6, 0.5], s: [16, 12, 15], text: '{gravity} turns down into up. You can fall either way in here.' },
    { p: [0, 6, -16], s: [16, 12, 14.5], text: 'The slab is on the ceiling. The sphere falls when you do.', until: 'plate' },
    { p: [0, 10, -20], s: [16, 4, 8], text: 'The door is up here too.' },
  ],
  artefact: [-5.5, 7.6, 0], secret: { p: [10.7, 7, -21], s: [3, 3, 8] }, exit: { p: [0, 10, -45], s: [6, 4, 4] }, exitNeeds: [],
  target: { time: 70, moves: 8 }, sun: [255, 24], indoor: true,
  lamps: [[-6, 3, 4], [6, 9, -4], [-6, 3, -20], [6, 9, -32], [0, 10, -46]],
};
