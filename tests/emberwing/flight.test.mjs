// node --test tests/emberwing/
import test from 'node:test';
import assert from 'node:assert/strict';
import { createFlight, step, autopilot, rotate } from '../../emberwing/js/flight.js';
import { terrainHeight } from '../../emberwing/js/height.js';

const none = { pitch: 0, roll: 0 }, flat = () => 0, DT = 1 / 120;
const fly = (s, input, seconds, ground = flat, watch) => { for (let i = 0; i < seconds / DT; i++) { step(s, typeof input === 'function' ? input(s) : input, ground, DT); watch?.(s); } return s; };
const heading = s => Math.atan2(s.vel[0], -s.vel[2]);

test('hands off, it cruises level', () => {
  const s = fly(createFlight(0, 600), none, 40);
  assert.ok(Math.abs(s.pos[1] - 600) < 60, `drifted to ${s.pos[1].toFixed(0)} m`);
  assert.ok(s.speed > 36 && s.speed < 56, `speed ${s.speed.toFixed(1)}`);
});
test('wing beats make the thrust: held still, the dragon slows', () => {
  const a = createFlight(0, 1500), b = createFlight(0, 1500);
  fly(a, none, 8); fly(b, s => { s.flapAmp = 0; s.throttle = 0; return none; }, 8);
  assert.ok(a.speed > b.speed + 4, `${a.speed} against ${b.speed}`);
});
test('climbs, dives and gains speed in the dive', () => {
  const up = fly(createFlight(0, 500), { pitch: 1, roll: 0 }, 10); assert.ok(up.pos[1] > 600, `climbed to ${up.pos[1]}`);
  const s = fly(createFlight(0, 2200), { pitch: -1, roll: 0, tuck: true }, 9);
  assert.ok(s.pos[1] < 1800, `at ${s.pos[1]}`); assert.ok(s.speed > 70 && s.speed < 150, `speed ${s.speed}`);
});
test('sprint is faster than cruise', () => { const s = fly(createFlight(0, 900), { pitch: 0, roll: 0, sprint: true }, 14); assert.ok(s.speed > 60, `${s.speed}`); });
test('banks right to turn right, left to turn left, without losing much height', () => {
  for (const d of [1, -1]) {
    let turned = 0, last = 0; const s = createFlight(0, 900);
    fly(s, { pitch: 0, roll: d }, 6, flat, q => { const h = heading(q); let e = h - last; e = Math.atan2(Math.sin(e), Math.cos(e)); turned += e; last = h; });
    assert.ok(turned * d > 1.2, `turned ${turned}`); assert.ok(Math.abs(s.pos[1] - 900) < 90, `height ${s.pos[1]}`);
  }
});
test('levels out when the controls are released', () => {
  const s = fly(createFlight(0, 900), { pitch: 0, roll: 1 }, 5); fly(s, none, 5);
  assert.ok(rotate(s.q, [0, 1, 0])[1] > .9);
});
test('never ends up under the ground, even flying at it', () => {
  for (let k = 0; k < 6; k++) {
    const x = k * 9000, z = k * -7000, s = createFlight(x, terrainHeight(x, z) + 120 + 22, z, k);
    fly(s, { pitch: -1, roll: Math.sin(k), sprint: true, tuck: k % 2 === 0 }, 25, terrainHeight, q => {
      assert.ok(q.pos.every(Number.isFinite), 'finite'); assert.ok(q.pos[1] > Math.max(0, terrainHeight(q.pos[0], q.pos[2])) - 3, 'above ground');
    });
  }
});
test('autopilot flies ten minutes over real terrain', () => {
  const s = createFlight(0, 500, 0); let i = 0, inp = none, low = 1e9;
  fly(s, q => (i++ % 20 ? inp : (inp = autopilot(q, terrainHeight))), 600, terrainHeight, q => { low = Math.min(low, q.clearance); });
  assert.ok(s.distance > 20000, `${s.distance}`); assert.ok(low > 1, `lowest ${low}`);
});
