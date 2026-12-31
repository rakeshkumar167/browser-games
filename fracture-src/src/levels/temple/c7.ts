import type { LevelDef } from '../types';
import { arch, Kit } from '../kit';
const k = new Kit(), C = -17;
k.floor(0, 0, -1.2, 20, 18.6, { root: 14 }).wall(0, -5, 8.6, 23, 20, 1.2);
k.box([10.75, 5, -17], [1.5, 20, 50], 'wall').box([-10.75, 5, -29], [1.5, 20, 74], 'wall');
// the cube: a tunnel runs through it, and a mirror hangs on one face
k.add({ kind: 'rotator', id: 'cube', pivot: [0, 0, C], axis: 'y', name: 'Turn the cube', range: 30 });
k.box([0, -0.5, C], [9, 1, 9], 'slab', { on: 'cube' }).box([0, 6, C], [9, 4, 9], 'slab', { on: 'cube' });
for (const s of [-1, 1]) k.box([0, 2, C + s * 3.05], [9, 4, 2.9], 'slab', { on: 'cube' });
k.box([0, 4.1, C], [9.2, 0.35, 9.2], 'trim', { on: 'cube', ghost: true });
k.add({ kind: 'mirror', id: 'mirror', p: [-4.62, 6, C], n: [-1, 0, 0], on: 'cube', size: 2.8 });
k.column(0, -26, C, 2, 25);
for (const s of [-1, 1]) k.box([s * 8.3, 5, C], [3.4, 20, 1], 'wall');
k.lens('eye', [9.3, 6, -23.4], [-1, 0, 0]);
k.floor(0, 0, -30, 20, 12.8, { root: 14 }).gate('gate', 0, 0, -36.8, { w: 20, h: 15, ow: 3.4, when: ['eye'], latch: true, bottom: -5 });
k.floor(0, 0, -39.2, 7, 3.6, { root: 6 });
k.box([10.75, 5, -47.2], [1.5, 9, 4], 'wall');
k.floor(0, 0, -59.5, 20, 13, { root: 16 }); arch(k, 0, 0, -62.5);
export const c7: LevelDef = {
  id: 'combined-forces', name: 'Combined Forces', line: 'A wall is only a floor nobody has tried.',
  spawn: [0, 0, 5], yaw: 0, gravity: ['down', 'right', 'left'], pulse: true, bounds: { p: [0, 4, -28], s: [44, 44, 100] },
  blocks: k.blocks, devices: k.devices,
  checkpoints: [{ p: [0, 1.5, -30], s: [20, 4, 12], at: [0, 0, -27], yaw: 0 }, { p: [0, 1.5, -39.2], s: [7, 4, 3.4], at: [0, 0, -38.8], yaw: 0 }],
  hints: [
    { p: [0, 2, 1], s: [20, 5, 14], text: '{gravity} now goes down, right, left. The walls will hold you.', until: 'eye' },
    { p: [6, 6, -2], s: [9, 16, 22], text: 'The lens is behind the fin. A mirror on the cube could see round it.', until: 'eye' },
    { p: [0, 2, -30], s: [20, 6, 12], text: 'The gate is awake.' },
    { p: [0, 2, -39], s: [8, 6, 5], text: 'No floor ahead. One of the walls goes all the way.' },
  ],
  artefact: [8.9, 5, -47.2], secret: { p: [0, 9.6, C], s: [9, 3, 9] }, exit: { p: [0, 2.5, -62.5], s: [4, 6, 2] }, exitNeeds: [],
  target: { time: 100, moves: 10 }, sun: [186, 38], lamps: [[-8, 3, 5], [8, 3, -28], [-8, 3, -34]],
};
