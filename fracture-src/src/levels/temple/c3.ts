import type { LevelDef } from '../types';
import { arch, Kit } from '../kit';
const k = new Kit(), Z = -13;
k.floor(0, 0, 0.6, 12, 13, { root: 16 }).wall(0, 0, 7.6, 12, 7, 1.2).column(-5, 0, -4.6, 0.6, 5.5).column(5, 0, -4.6, 0.6, 3.6);
// the bent bridge: arms to the east and north at rest
k.add({ kind: 'rotator', id: 'bridge', pivot: [0, 0, Z], axis: 'y', name: 'Turn the bridge' });
k.floor(0, 0, Z, 3.4, 3.4, { h: 0.8, on: 'bridge', look: 'slab' }).floor(4.3, 0, Z, 5.2, 2.6, { h: 0.7, on: 'bridge', look: 'slab' }).floor(0, 0, Z - 4.3, 2.6, 5.2, { h: 0.7, on: 'bridge', look: 'slab' });
k.column(0, -26, Z, 1.1, 25.1);
k.floor(-12.1, 0, Z, 10, 9, { root: 13 }).column(-15.5, 0, Z - 3, 0.6, 6).column(-15.5, 0, Z + 3, 0.6, 2.4);
k.floor(12.1, 0, Z, 10, 9, { root: 13 }).wall(16.6, 0, Z, 1.2, 5, 9).add({ kind: 'switch', id: 'lever', p: [14.6, 0, Z], yaw: -90, name: 'Pull the lever' });
k.floor(0, 0, -25.3, 10.4, 10.4, { root: 14 });
k.gate('gate', 0, 0, -25.2, { w: 10.4, h: 7, ow: 3.4, when: ['lever'], latch: true });
// stepping stones round the outside
k.floor(-13, 0.5, -21.6, 2.5, 2.5, { root: 4 }).floor(-9.6, 1.2, -26.3, 2.5, 2.5, { root: 4 });
// the standing slab
k.add({ kind: 'rotator', id: 'slab', pivot: [0, -0.4, -36.7], axis: 'x', name: 'Lay the slab flat' });
k.box([0, -0.4, -36.7], [3.4, 12, 0.8], 'slab', { on: 'slab' });
for (const s of [-1, 1]) k.box([s * 2.7, -5.4, -36.7], [1.1, 11, 1.6], 'wall');
k.floor(0, 0, -48.4, 12, 11.2, { root: 16 }); arch(k, 0, 0, -51.5);
k.column(-4.8, 0, -45, 0.6, 6).column(4.8, 0, -45, 0.6, 6);
export const c3: LevelDef = {
  id: 'turning-point', name: 'Turning Point', line: 'The bridge was built to face someone else.',
  spawn: [0, 0, 4.5], yaw: 0, gravity: ['down'], pulse: false, bounds: { p: [0, 2, -22], s: [70, 40, 90] },
  blocks: k.blocks, devices: k.devices,
  checkpoints: [{ p: [0, 1.5, -28], s: [10, 4, 4.5], at: [0, 0, -27.5], yaw: 0 }],
  hints: [
    { p: [0, 2, 0.6], s: [12, 6, 13], text: 'Gold marks stone that turns. Look at the bridge and press {rotate}.' },
    { p: [0, 2, Z], s: [4, 6, 4], text: 'It will carry you.' },
    { p: [0, 2, -28.2], s: [10.4, 6, 5], text: 'Stone that stands can also lie down.' },
  ],
  artefact: [-13.5, 1.1, Z], secret: { p: [-9.6, 2.4, -26.3], s: [3, 3.4, 3] }, exit: { p: [0, 2.5, -51.5], s: [4, 6, 2] }, exitNeeds: [],
  target: { time: 75, moves: 6 }, sun: [200, 26],
};
