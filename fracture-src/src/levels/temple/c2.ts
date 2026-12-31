import type { LevelDef } from '../types';
import { arch, Kit } from '../kit';
const k = new Kit();
k.floor(0, 0, 0, 22, 25, { root: 18 }).wall(-10.6, 0, 0, 1.2, 9, 25).wall(10.6, 0, 0, 1.2, 9, 25).wall(0, 0, 12.6, 22, 9, 1.2);
// the ramp and the caged sphere
const a = Math.atan2(4.71, 11), deg = -a * 180 / Math.PI, up = (z: number) => (z + 3) * 0.4286;
k.box([-7.5, up(2.5) - 0.3 / Math.cos(a), 2.5], [3.2, 0.6, 11.97], 'floor', { r: [deg, 0, 0] });
for (const x of [-9.4, -5.6]) k.box([x, up(2.5) + 0.25, 2.5], [0.6, 1.3, 12.1], 'slab', { r: [deg, 0, 0] });
k.wall(-7.5, 0, 9.6, 4.4, 5.6, 3.2).wall(-7.5, 0, 6.4, 3, 3.2, 1.6);
k.add({ kind: 'mover', id: 'cage', to: [0, -3.4, 0], time: 1.1, when: ['lever'], latch: true });
k.box([-7.5, up(4.6) + 1.15, 4.6], [3.1, 2.4, 0.35], 'trim', { on: 'cage' });
k.add({ kind: 'ball', id: 'sphere', p: [-7.5, up(6.1) + 0.78, 6.1], r: 0.7 });
// the balcony with the lever, and broken columns beyond it
k.wall(7.4, 0, -1.5, 5, 2.9, 5).add({ kind: 'switch', id: 'lever', p: [8.6, 2.9, -1.5], yaw: -90, name: 'Pull the lever' });
k.column(7.6, 0, -8, 1.15, 3.7).column(4, 0, -11.1, 1.1, 4.5).column(-4, 0, -11.1, 1.1, 6.5);
k.add({ kind: 'plate', id: 'plateA', p: [0, 0, -7], size: 2.4 });
k.gate('doorA', 0, 0, -12.8, { w: 22, h: 9, ow: 4, oh: 5.2, when: ['plateA'] });
// the second hall
k.floor(0, 0, -25, 22, 23.2, { root: 16 }).wall(-10.6, 0, -25, 1.2, 9, 23.2).wall(10.6, 0, -25, 1.2, 9, 23.2);
k.wall(-6.4, 0, -19, 4.4, 2.7, 4.4).add({ kind: 'ball', id: 'sphere2', p: [-6.4, 3.45, -19.4], r: 0.7 });
k.wall(-7, 0, -26, 6, 1.7, 1).wall(7, 0, -26, 6, 1.7, 1).column(-7, 0, -32, 0.8, 8).column(8, 0, -22, 0.8, 8);
k.add({ kind: 'plate', id: 'plateB', p: [4.5, 0, -31], size: 2.4 });
k.gate('doorB', 0, 0, -36.8, { w: 22, h: 9, ow: 4, oh: 5.2, when: ['plateB'] });
k.floor(0, 0, -41.5, 9, 8.6, { root: 10 }); arch(k, 0, 0, -43);
export const c2: LevelDef = {
  id: 'the-switch', name: 'The Switch', line: 'Something heavy has been kept waiting.',
  spawn: [0, 0, 9], yaw: 0, gravity: ['down'], pulse: false, bounds: { p: [0, 6, -16], s: [50, 40, 80] },
  blocks: k.blocks, devices: k.devices,
  checkpoints: [{ p: [0, 1.5, -16], s: [20, 3, 4], at: [0, 0, -15.5], yaw: 0 }],
  hints: [
    { p: [0, 4, 4], s: [22, 9, 17], text: 'The slab ahead needs a weight. There is a sphere behind bars, and a lever on the balcony.', until: 'lever' },
    { p: [0, 4, 0], s: [22, 9, 25], text: 'Walk against the sphere to roll it onto the slab.', until: 'plateA' },
    { p: [0, 4, -25], s: [22, 9, 23], text: 'Another slab, and another sphere, out of the way.', until: 'plateB' },
  ],
  artefact: [4, 5.5, -11.1], exit: { p: [0, 2.5, -43], s: [4, 6, 2] }, exitNeeds: ['plateB'],
  target: { time: 100, moves: 1 }, sun: [205, 32],
};
