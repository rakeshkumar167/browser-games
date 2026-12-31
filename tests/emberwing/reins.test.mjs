import test from 'node:test';
import assert from 'node:assert/strict';
import { createFlight, step, dodge, about, rotate, TRICK } from '../../emberwing/js/flight.js';
import { terrainHeight } from '../../emberwing/js/height.js';

const DT = 1 / 120, sea = () => 0, upY = s => rotate(s.q, [0, 1, 0])[1], heading = s => Math.atan2(s.vel[0], -s.vel[2]), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
function fly(s, seconds, keys = () => ({}), ground = sea, each) { for (let k = 0; k < seconds * 120; k++) { step(s, { roll: 0, pitch: 0, hold: true, ...keys(k * DT) }, ground, DT); assert.ok([...s.pos, ...s.vel, ...s.q].every(Number.isFinite)); each?.(s, k * DT); } return s; }
/** How far round the circle the flight path has gone, in turns. */
const turns = (y, pitch, seconds) => { let sum = 0, last = 0, low = 1e9, slow = 1e9, over = 1; const s = fly(createFlight(0, y, 0), seconds, () => ({ pitch }), sea, s => { sum += wrap(s.reins.path - last); last = s.reins.path; low = Math.min(low, s.pos[1]); slow = Math.min(slow, s.speed); over = Math.min(over, upY(s)); }); return { turns: sum / 2 / Math.PI, low, slow, over, s }; };

test('holding up flies full circles, holding down flies them the other way', () => {
  const a = turns(300, 1, 20); assert.ok(a.turns > 2, `${a.turns} turns up`); assert.ok(a.over < -.9, 'really upside down'); assert.ok(a.slow > 30, `slowest ${a.slow}`); assert.ok(a.low > 150);
  const b = turns(1200, -1, 20); assert.ok(b.turns < -2, `${b.turns} turns down`); assert.ok(b.over < -.9 && b.slow > 30);
});
test('letting go of the keys brings the dragon back to level, soon and without swinging past', () => {
  for (const d of [1, -1]) { const s = fly(createFlight(0, 900, 0), 1.5, () => ({ pitch: d, roll: d })); assert.ok(s.reins.path * d > .3 && s.bank * d > .35, `${s.reins.path} ${s.bank}`); fly(s, 2); assert.ok(Math.abs(s.reins.path) < .12, `slope ${s.reins.path}`); assert.ok(Math.abs(s.bank) < .04, `bank ${s.bank}`);
    const h = heading(s), y = s.pos[1]; let most = 0; fly(s, 6, undefined, sea, s => { most = Math.max(most, Math.abs(s.reins.path)); }); assert.ok(most < .13, `then stays there: ${most}`); assert.ok(Math.abs(wrap(heading(s) - h)) < .15, 'straight on'); assert.ok(Math.abs(s.pos[1] - y) < 25, `${s.pos[1] - y}`); }
});
test('a held key waits at a steep slope before it goes on into a circle, half a stick never does', () => {
  let most = 0; const s = fly(createFlight(0, 500, 0), 2.1, () => ({ pitch: 1 }), sea, s => { most = Math.max(most, s.reins.path); }); assert.ok(most < 1 && most > .6, `${most}`); fly(s, 2, () => ({ pitch: 1 })); assert.ok(Math.abs(s.reins.path) > 1.5, 'over the top');
  most = 0; fly(createFlight(0, 500, 0), 10, () => ({ pitch: .5 }), sea, s => { most = Math.max(most, s.reins.path); }); assert.ok(most < 1, `${most}`);
});
test('climbing works in a steep turn', () => { const s = fly(createFlight(0, 400, 0), 1.3, () => ({ roll: 1 })); assert.ok(s.bank > 1); fly(s, 2, () => ({ pitch: 1, roll: 1 })); assert.ok(s.pos[1] > 420, `${s.pos[1]}`); assert.ok(s.bank > .3); });
test('letting go upside down rolls upright, heading back', () => {
  const s = createFlight(0, 400, 0); for (let k = 0; k < 900 && !(Math.abs(s.reins?.path ?? 0) > 2.6); k++) step(s, { roll: 0, pitch: 1, hold: true }, sea, DT); assert.ok(upY(s) < -.5); fly(s, 3); assert.ok(upY(s) > .7); assert.ok(Math.abs(wrap(heading(s) - Math.PI)) < .5, `${heading(s)}`);
});
test('dodging rolls right round and moves aside, turning back takes four seconds and is level in five, both cost breath', () => {
  for (const d of [1, -1]) { const s = fly(createFlight(0, 500, 0), 1), x = s.pos[0], y = s.pos[1]; let low = 1; assert.ok(dodge(s, d)); assert.ok(!dodge(s, d), 'one at a time'); fly(s, 1.6, undefined, sea, s => { low = Math.min(low, upY(s)); }); assert.ok((s.pos[0] - x) * d > 10, `${s.pos[0] - x} m`); assert.ok(low < -.4 && upY(s) > .9); assert.ok(Math.abs(s.pos[1] - y) < 15); assert.ok(Math.abs(heading(s)) < .25, 'same course'); }
  const s = fly(createFlight(0, 500, 0), 1); s.stamina = 1; assert.ok(about(s)); assert.ok(s.stamina <= 1 - TRICK.about); fly(s, 4); assert.ok(Math.abs(wrap(heading(s) - Math.PI)) < .35); fly(s, 1); assert.ok(upY(s) > .8 && Math.abs(s.reins.path) < .2, `${s.reins.path}`); s.stamina = .05; assert.ok(!about(s) && !dodge(s, 1), 'out of breath');
});
test('boost is much faster and runs out', () => { const s = fly(createFlight(0, 400, 0), 5, () => ({ sprint: true })); assert.ok(s.speed > 80, `${s.speed}`); fly(s, 10, () => ({ sprint: true })); assert.ok(s.stamina < .1 && s.speed < 84); });
test('wild flying over real mountains never goes through the ground', () => {
  let seed = 5, inp = {}; const r = () => (seed = seed * 16807 % 2147483647) / 2147483647, s = createFlight(0, terrainHeight(0, 0) + 200, 0); let low = 1e9, inside = 0, n = 0;
  fly(s, 240, t => { if (Math.floor(t * 120) % 100 === 0) { inp = { pitch: [1, -1, -1, 0][r() * 4 | 0], roll: [1, -1, 0][r() * 3 | 0], sprint: r() < .4, tuck: r() < .15 }; if (r() < .2) dodge(s, 1); if (r() < .1) about(s); } return inp; }, terrainHeight, s => { const c = s.pos[1] - Math.max(terrainHeight(s.pos[0], s.pos[2]), 0); low = Math.min(low, c); n++; if (c < 1.5) inside++; }); assert.ok(low > -1.5, `lowest ${low}`); assert.ok(inside / n < .03, `${inside / n}`); assert.ok(s.pos[1] < 3700);
});
test('handing over to the autopilot upside down rights the dragon', () => { const s = createFlight(0, 500, 0); fly(s, 4, () => ({ pitch: 1 })); for (let k = 0; k < 600; k++) step(s, { roll: 0, pitch: 0 }, sea, DT); assert.ok(upY(s) > .9); });
test('holding down over water skims the surface, close enough to throw up spray, without going under', () => {
  for (const keys of [{ pitch: -1 }, { pitch: -1, sprint: true }, { pitch: -1, tuck: true }, { pitch: -1, roll: 1 }]) {
    let low = 1e9, high = 0; const s = fly(createFlight(0, 120, 0), 12, () => keys, () => -30, s => { low = Math.min(low, s.pos[1]); });
    fly(s, 15, () => keys, () => -30, s => { low = Math.min(low, s.pos[1]); high = Math.max(high, s.pos[1]); });
    assert.ok(high < 5, `${JSON.stringify(keys)} rises to ${high}`); assert.ok(low > .5, `${JSON.stringify(keys)} sinks to ${low}`);
  }
});
test('skimming towards a steep shore, the dragon still lifts over the land', () => {
  const shore = (x, z) => Math.min(300, Math.max(-30, (-1200 - z) * .5)); let low = 1e9;
  fly(createFlight(0, 40, 0), 45, () => ({ pitch: -1 }), shore, s => { const h = shore(s.pos[0], s.pos[2]); if (h > 0) low = Math.min(low, s.pos[1] - h); }); assert.ok(low > 1.5, `${low} m over the land`);
});
