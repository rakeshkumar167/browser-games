import type { LevelDef } from '../types';
import { arch, Kit } from '../kit';
const k = new Kit();
k.floor(0, 0, 0, 10, 12, { root: 14 }).wall(0, 0, 6.6, 10, 6, 1.2).wall(-4.4, 0, 3, 1.2, 3.4, 6).column(4, 0, 4, 0.55, 5).column(4, 0, -4.6, 0.55, 2.2);
k.floor(0, 0, -11.2, 8, 6, { root: 10 }).column(-3.2, 0, -13.2, 0.5, 4.4);
k.floor(-8.8, 1, -12, 3, 3, { root: 6 });
k.floor(3, 0.6, -19, 6, 5, { root: 9 }).steps(3, 0.6, -21.5, 5, 6);
k.floor(3, 2.4, -27.7, 8, 6.4, { root: 12 }).column(-0.2, 2.4, -26, 0.5, 3).column(6.3, 2.4, -26, 0.5, 5.4);
k.box([3, 4.4, -35.9], [10, 6, 10], 'wall').box([3, 5.15, -30.72], [3, 4.5, 0.4], 'handholds', { climb: true });
k.floor(3, 7.41, -35.9, 10.2, 10, { h: 0.4 });
k.wall(-0.6, 7.4, -36, 2.8, 3.2, 1).wall(6.6, 7.4, -36, 2.8, 3.2, 1).box([3, 9.85, -36], [4.4, 2.5, 1], 'slab');
k.floor(3, 9.9, -51, 14, 14.2, { h: 1.4, root: 16 }).column(-2.6, 9.9, -46, 0.7, 7).column(8.6, 9.9, -46, 0.7, 7);
k.add({ kind: 'plate', id: 'step', p: [3, 9.9, -50.5], size: 2.4, latch: true });
k.gate('door', 3, 9.9, -56, { w: 14, h: 8, ow: 4.4, oh: 5.6, when: ['step'], latch: true });
k.floor(3, 9.9, -61.5, 9, 7, { root: 12 }); arch(k, 3, 9.9, -63);
export const c1: LevelDef = {
  id: 'first-steps', name: 'First Steps', line: 'The way in has already closed behind you.',
  spawn: [0, 0, 3], yaw: 0, gravity: ['down'], pulse: false, bounds: { p: [0, 8, -28], s: [70, 44, 110] },
  blocks: k.blocks, devices: k.devices,
  checkpoints: [{ p: [3, 1.6, -19], s: [6, 3, 5], at: [3, 0.6, -18], yaw: 0 }, { p: [3, 8.4, -33.5], s: [10, 3, 5], at: [3, 7.4, -33], yaw: 0 }, { p: [3, 11, -48], s: [14, 3, 8], at: [3, 9.9, -46.5], yaw: 0 }],
  hints: [
    { p: [0, 2, 1.5], s: [10, 6, 9], text: '{move} to move. Look around with the mouse.' },
    { p: [0, 2, -6], s: [10, 6, 6], text: '{jump} to jump. Hold {sprint} to run further.' },
    { p: [3, 4, -28], s: [8, 5, 7], text: 'Carved stone can be climbed. Walk into it.' },
    { p: [3, 9, -33.5], s: [10, 4, 5], text: '{slide} while running to slide under the stone.' },
    { p: [3, 9, -38.8], s: [10, 4, 4.5], text: 'Too high to land on. Jump, and your hands will catch the edge.' },
    { p: [3, 11, -48], s: [14, 5, 9], text: 'A raised slab waits for some weight.', until: 'step' },
  ],
  artefact: [-8.8, 2.1, -12], exit: { p: [3, 12, -63], s: [4, 6, 2] }, exitNeeds: ['step'],
  target: { time: 60, moves: 0 }, sun: [215, 24],
};
