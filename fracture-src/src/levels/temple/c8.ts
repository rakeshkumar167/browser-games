import type { LevelDef, V3 } from '../types';
import { Kit } from '../kit';
const k = new Kit(), P = -13.1, Q = -30.3;
k.floor(0, 0, 0.6, 12, 13.2, { root: 16 }).wall(0, 0, 7.8, 12, 7, 1.2).column(-5, 0, -4.4, 0.6, 5).column(5, 0, -4.4, 0.6, 5);
const bent = (id: string, z: number, start: number, name: string) => {
  k.add({ kind: 'rotator', id, pivot: [0, 0, z], axis: 'y', start, name, range: 20 });
  k.floor(0, 0, z, 3.4, 3.4, { h: 0.8, on: id, look: 'slab' }).floor(4.3, 0, z, 5.2, 2.6, { h: 0.7, on: id, look: 'slab' }).floor(0, 0, z - 4.3, 2.6, 5.2, { h: 0.7, on: id, look: 'slab' }).column(0, -26, z, 1.1, 25.1);
};
bent('first', P, 0, 'Turn the first bridge'); bent('second', Q, 2, 'Turn the second bridge');
k.floor(0, 0, -21.7, 4.4, 3, { root: 8 }).floor(10, 0, Q, 5.6, 5, { root: 9 });
// stones round the second bridge, for those who look
k.floor(-6, 0.5, -23.2, 2.2, 2.2, { root: 4 }).floor(-8.6, 1, -28, 2.2, 2.2, { root: 4 }).floor(-8.6, 1, -33.4, 2.2, 2.2, { root: 4 }).floor(-6.2, 0, -36.7, 2.6, 1.8, { root: 5 }).floor(-3.7, 0, -37.2, 2.3, 0.7);
// the shaft
k.floor(0, 0, -43.9, 13, 13, { root: 18 });
k.wall(-5.6, 0, -44, 1.2, 34, 13).wall(5.6, 0, -44, 1.2, 34, 13);
k.wall(-3.2, 0, -38, 3.6, 34, 1).wall(3.2, 0, -38, 3.6, 34, 1).wall(0, 5, -38, 2.8, 29, 1);
k.wall(-3.2, 0, -50, 3.6, 34, 1).wall(3.2, 0, -50, 3.6, 34, 1).wall(0, 0, -50, 2.8, 29, 1);
k.box([-1.75, 10.5, -44], [6.5, 1, 11], 'floor').box([1.75, 20.5, -44], [6.5, 1, 11], 'floor').floor(0, 35, -44, 12.4, 13);
k.floor(0, 29, -53.3, 5, 5.6).floor(0, 35, -53.3, 5, 5.6).wall(-2.4, 29, -53.3, 0.8, 5, 5.6).wall(2.4, 29, -53.3, 0.8, 5, 5.6);
// the upper court, in four quarters
const drift: [number, number, V3][] = [[-4, -60.1, [-1, 0.2, 0.2]], [4, -60.1, [1, -0.3, 0.3]], [-4, -68.1, [-0.9, 0.4, -0.7]], [4, -68.1, [0.7, 0.1, -0.5]]];
drift.forEach(([x, z, to], i) => { k.add({ kind: 'mover', id: `court${i}`, to, time: 5, when: ['break'], latch: true }).floor(x, 29, z, 8, 8, { h: 1.2, on: `court${i}` }); });
k.box([-6.6, 29.75, -66], [1.1, 1.5, 1.1], 'wall', { on: 'court2' });
k.lens('one', [-6.6, 31.3, -66], [0, 0, 1], { group: 'last', order: 1, on: 'court2' });
k.lens('two', [4, 25, -69], [0, 0, -1], { group: 'last', order: 2 }).box([4, 24, -66.5], [1.2, 1.2, 4.4], 'wall');
k.lens('three', [0, 36.4, -56.4], [0, 0, -1], { group: 'last', order: 3 }).box([0, 36.2, -54.6], [3, 2.4, 2.6], 'wall');
// the mirror below the edge, a quarter turn from where it is needed
const m: V3 = [4, 26.5, -81], a: V3 = [4, 30.3, -71.4], b: V3 = [4, 25, -69];
const unit = (v: V3): V3 => { const l = Math.hypot(...v); return [v[0] / l, v[1] / l, v[2] / l]; }, sub = (p: V3, q: V3): V3 => [p[0] - q[0], p[1] - q[1], p[2] - q[2]];
const u = unit(sub(a, m)), v = unit(sub(b, m)), n = unit([u[0] + v[0], u[1] + v[1], u[2] + v[2]]);
k.add({ kind: 'rotator', id: 'dial', pivot: m, axis: 'y', name: 'Turn the mirror', range: 30 }).add({ kind: 'mirror', id: 'mirror', p: [m[0] - n[2] * 0.7, m[1], m[2] + n[0] * 0.7], n: [-n[2], n[1], n[0]], on: 'dial', size: 2.8 });
k.box(m, [0.9, 2.8, 2.8], 'slab', { on: 'dial' }).box([m[0], m[1] - 1.6, m[2]], [2.2, 0.5, 2.2], 'trim', { on: 'dial' }).column(m[0], 0, m[2], 0.9, m[1] - 1.9);
// the great wall, which comes apart into the way out: [rest centre, size, final centre, turn]
const parts: [V3, V3, V3, V3][] = [
  [[-9, 27, -96], [6, 6, 1], [0, 28.5, -76.2], [90, 0, 0]], [[0, 27.5, -96], [10, 7, 1], [3.5, 31.2, -84.4], [0, 90, 0]], [[9, 28, -96], [7, 10, 1], [0, 36.5, -95.4], [90, 0, 0]],
  [[-8, 35, -96], [10, 8, 1], [-3.5, 34.6, -106.6], [0, 90, 0]], [[2, 36, -96], [8, 9, 1], [0, 30.5, -118.8], [90, 0, 0]], [[10, 38, -96], [6, 10, 1], [0, 30.5, -128.6], [90, 0, 0]],
  [[-9, 43, -96], [8, 7, 1], [-17, 46, -92], [40, 30, 20]], [[0, 44, -96], [9, 7, 1], [13, 48, -101], [-30, 60, 10]], [[9, 46, -96], [8, 6, 1], [17, 38, -88], [20, -50, 30]],
  [[-15, 30, -96], [6, 12, 1], [-15, 27, -108], [15, 70, -20]], [[15.5, 30, -96], [6, 12, 1], [16, 24, -112], [-25, 40, 30]], [[-15, 41, -96], [5, 9, 1], [-13, 41, -122], [60, 20, 45]],
];
parts.forEach(([p, s, f, turn], i) => { k.add({ kind: 'mover', id: `part${i}`, pivot: p, to: sub(f, p), turn, time: 6 + (i % 3) * 0.6, when: ['break'], latch: true }).box(p, s, 'slab', { on: `part${i}` }); });
export const c8: LevelDef = {
  id: 'the-escape', name: 'The Escape', line: 'Every door you opened led here.',
  spawn: [0, 0, 4.5], yaw: 0, gravity: ['down', 'up'], pulse: true, bounds: { p: [0, 24, -62], s: [80, 76, 180] },
  blocks: k.blocks, devices: k.devices,
  checkpoints: [
    { p: [0, 1.5, -44], s: [10, 4, 11], at: [2.5, 0, -41], yaw: 0 }, { p: [0, 31, -60], s: [14, 6, 7], at: [-4.6, 29.4, -59.6], yaw: 0 },
  ],
  hints: [
    { p: [0, 2, 0.6], s: [12, 6, 13.2], text: 'Two bridges, one after the other.' },
    { p: [0, 3, -44], s: [10, 6, 11], text: 'The way on is above. {gravity} to fall.' },
    { p: [0, 31.5, -53.3], s: [5, 5, 5], text: 'There is no ceiling past this door. Come back down first.' },
    { p: [0, 31, -64], s: [16, 6, 17], text: 'Three lenses, in order. One is hidden under your feet.', until: 'break' },
    { p: [0, 31, -66], s: [22, 8, 24], text: 'Each piece has its own down. Jump, and it will take you.' },
  ],
  artefact: [10.6, 1.1, Q], secret: { p: [-8.6, 2.2, -28], s: [2.8, 3.4, 2.8] }, exit: { p: [0, 33.5, -130.5], s: [5, 6, 2.4] }, exitNeeds: ['break'],
  gravityZones: [
    { p: [0, 34, -61.8], s: [40, 40, 33], dir: 'down' }, { p: [0, 34, -84.1], s: [40, 40, 10.8], dir: 'right' }, { p: [0, 34, -95.4], s: [40, 40, 11.2], dir: 'up' },
    { p: [0, 34, -106.9], s: [40, 40, 11.4], dir: 'left' }, { p: [0, 34, -124], s: [40, 40, 22.4], dir: 'down' },
  ],
  breakWhen: ['one', 'two', 'three'], target: { time: 150, moves: 15 }, sun: [180, 17],
  lamps: [[3, 3, -42], [-3, 13, -46], [3, 23, -42], [0, 32, -49]],
};
