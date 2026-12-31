import type { LevelDef } from '../types';
import { arch, Kit } from '../kit';
const k = new Kit();
k.floor(0, 0, 0.6, 12, 13.2, { root: 16 }).wall(0, 0, 7.8, 12, 7, 1.2).column(-5, 0, -4.6, 0.6, 4.6);
k.lens('wake', [5, 3, -17], [0, 0, 1], { post: -20 });
k.add({ kind: 'mover', id: 'ferry', to: [0, 0, -12], time: 4, when: ['wake'], loop: 1.6 }).floor(0, 0, -9, 4, 4, { h: 0.8, on: 'ferry', look: 'slab' });
k.floor(6.8, 0.6, -14.2, 2.4, 2.4, { root: 5 });
k.floor(0, 0, -30, 13, 12, { root: 15 }).gate('gate', 0, 0, -36.6, { w: 13, h: 8, when: ['eye'], latch: true });
k.add({ kind: 'mirror', id: 'mirrorA', p: [10, 3, -40], from: [3, 1.3, -28], to: [-4, 3.4, -45], size: 2.4 }).box([10.75, -4, -40.3], [1.2, 17, 1.2], 'wall');
k.floor(0, 0, -46.2, 16, 18, { root: 16 });
k.lens('eye', [-4, 3.4, -45], [0.94, 0, 0.33], { post: 0 });
k.lens('one', [-6.8, 2.6, -52], [0, 0, 1], { group: 'row', order: 1, post: 0 });
k.lens('two', [0, 6.5, -37.5], [0, 0, -1], { group: 'row', order: 2 });
k.lens('three', [10.2, 3, -46.6], [0, 0, -1], { group: 'row', order: 3, post: -14 }).wall(8.4, 0, -47, 0.8, 7, 5.6);
k.add({ kind: 'mirror', id: 'mirrorB', p: [10.2, 3, -57], from: [4, 1.3, -50.5], to: [10.2, 3, -46.6], size: 2.4 }).box([10.5, -4, -57.8], [1.4, 17, 1.2], 'wall');
k.add({ kind: 'mover', id: 'lift', to: [0, 8, 0], time: 4, when: ['one', 'two', 'three'], loop: 2 }).floor(0, 0, -57.4, 4, 4, { h: 0.8, on: 'lift', look: 'slab' });
k.floor(0, 8, -65.2, 12, 11.2, { root: 20 }); arch(k, 0, 8, -68.5);
k.floor(-9.6, 2.6, -51.5, 2.6, 2.6, { root: 5 }).floor(-9, 5.2, -56.6, 2.6, 2.6, { root: 5 });
export const c6: LevelDef = {
  id: 'charged', name: 'Charged', line: 'The machinery is not dead. It is only asleep.',
  spawn: [0, 0, 4.5], yaw: 0, gravity: ['down'], pulse: true, bounds: { p: [0, 6, -30], s: [70, 46, 110] },
  blocks: k.blocks, devices: k.devices,
  checkpoints: [{ p: [0, 1.5, -30], s: [13, 4, 11], at: [0, 0, -26.5], yaw: 0 }, { p: [0, 1.5, -41], s: [14, 4, 6], at: [0, 0, -40], yaw: 0 }],
  hints: [
    { p: [0, 2, 0.6], s: [12, 6, 13.2], text: '{pulse} sends a pulse. Wake the blue lens across the drop.', until: 'wake' },
    { p: [0, 2, -30], s: [13, 6, 12], text: 'There is a lens behind this wall. Polished bronze throws a pulse back.', until: 'eye' },
    { p: [0, 3, -46], s: [16, 7, 18], text: 'One mark, two marks, three marks. They want to be woken in order.', until: 'three' },
  ],
  artefact: [6.8, 1.7, -14.2], secret: { p: [-9, 6.4, -56.6], s: [3, 3.4, 3] }, exit: { p: [0, 10.5, -68.5], s: [4, 6, 2] }, exitNeeds: [],
  target: { time: 90, moves: 5 }, sun: [210, 28],
};
