import type { LevelDef } from '../types';
import { arch, Kit } from '../kit';
const k = new Kit(), Z = -17, T = -47.5;
k.floor(0, 0, 0.6, 11, 13.2, { root: 16 }).wall(0, 0, 7.8, 11, 7, 1.2).column(-4.6, 0, -4, 0.6, 4.6).column(4.6, 0, -4, 0.6, 6);
// three arms: north broken in the middle, east with a low beam, west whole
k.add({ kind: 'rotator', id: 'ring', pivot: [0, 0, Z], axis: 'y', name: 'Turn the ring', range: 26 });
k.floor(0, 0, Z, 4.4, 4.4, { h: 0.9, on: 'ring', look: 'slab' });
k.floor(0, 0, Z - 3, 2.6, 1.8, { h: 0.7, on: 'ring', look: 'slab' }).floor(0, 0, Z - 7.4, 2.6, 1.4, { h: 0.7, on: 'ring', look: 'slab' });
k.floor(5.1, 0, Z, 6, 2.8, { h: 0.7, on: 'ring', look: 'slab' }).box([5.4, 2.35, Z], [0.8, 2.5, 2.8], 'slab', { on: 'ring' });
for (const s of [-1, 1]) k.box([5.4, 0.55, Z + s * 1.6], [0.8, 2, 0.4], 'trim', { on: 'ring' });
k.floor(-5.1, 0, Z, 6, 2.6, { h: 0.7, on: 'ring', look: 'slab' });
k.column(0, -26, Z, 1.4, 25);
k.floor(0, 0, -33, 10, 10, { root: 15 }).column(-4.2, 0, -29, 0.6, 5).column(4.2, 0, -29, 0.6, 5);
// the tower with one ledge
k.add({ kind: 'rotator', id: 'tower', pivot: [0, 0, T], axis: 'y', name: 'Turn the tower', range: 26 });
k.box([0, 3, T], [7, 18, 7], 'slab', { on: 'tower' }).floor(0, 0.6, T - 4.85, 5, 2.7, { h: 0.9, on: 'tower', look: 'slab' });
for (const y of [-3, 5, 10.5]) k.box([0, y, T], [7.3, 0.5, 7.3], 'trim', { on: 'tower', ghost: true });
k.floor(12.2, 0.6, T, 5.4, 5, { root: 9 }).column(14, 0.6, T, 0.5, 3);
k.floor(-7.6, 0.6, -41.6, 2.3, 2.3, { root: 4 }).floor(-9.4, 1.2, -46.8, 2.3, 2.3, { root: 4 }).floor(-8, 1.2, -52.2, 2.3, 2.3, { root: 4 });
// the last run
k.floor(0, 0, -62, 10, 10, { root: 14 }).box([0, 2.6, -61.5], [4.4, 3, 1], 'slab');
for (const s of [-1, 1]) k.wall(s * 3.6, 0, -61.5, 2.8, 4.1, 1);
k.floor(0, 0, -76, 11, 11, { root: 16 }); arch(k, 0, 0, -78.5);
export const c4: LevelDef = {
  id: 'the-gap', name: 'The Gap', line: 'Nothing here quite reaches.',
  spawn: [0, 0, 4.5], yaw: 0, gravity: ['down'], pulse: false, bounds: { p: [0, 4, -35], s: [70, 42, 120] },
  blocks: k.blocks, devices: k.devices,
  checkpoints: [{ p: [0, 1.5, -33], s: [10, 4, 9.6], at: [0, 0, -30.5], yaw: 0 }, { p: [0, 1.5, -58.7], s: [10, 4, 3.4], at: [0, 0, -58.4], yaw: 0 }],
  hints: [
    { p: [0, 2, 0.6], s: [11, 6, 13], text: 'Three arms, and none of them faces you.' },
    { p: [0, 2, -33], s: [10, 6, 10], text: 'The ledge is on the far side. Bring it round, then let it take you.' },
    { p: [0, 2, -58.5], s: [10, 6, 4], text: 'Run, slide, run, jump.' },
  ],
  artefact: [12.6, 1.7, T], secret: { p: [-9.4, 2.4, -46.8], s: [2.8, 3.4, 2.8] }, exit: { p: [0, 2.5, -78.5], s: [4, 6, 2] }, exitNeeds: [],
  target: { time: 75, moves: 5 }, sun: [222, 20],
};
