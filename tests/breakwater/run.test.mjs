import test from 'node:test';
import assert from 'node:assert/strict';
import { loadCore } from './load-core.mjs';
const BW = loadCore();
const DT = 1 / 60, idle = { throttle: 0, brake: 0, steer: 0, lean: 0, boost: false };
const calm = (seed = 1, o = {}) => new BW.Run({ seed, sandbox: true, ...o });     // sandbox: no rivals, hazards or pickups
const go = (r, sec, input = {}, each) => { for (let i = 0; i < Math.round(sec / DT); i++) { r.step({ ...idle, ...(typeof input === 'function' ? input(r) : input) }, DT); each?.(r); } return r; };
const place = (r, s, lat) => { r.route.ensure(s); const p = r.route.place(s, lat); r.craft.pos.x = p.x; r.craft.pos.z = p.z; r.s = s; r.field.recentre(s, true); r.craft.pos.y = r.field.height(p.x, p.z) + .2; };
// steers along the centreline
const follow = r => { const h = r.route.at(r.s + 22), a = BW.attitude(r.craft).heading, d = Math.atan2(h.x - r.craft.pos.x, -(h.z - r.craft.pos.z)) - a; return { throttle: 1, steer: BW.clamp(Math.atan2(Math.sin(d), Math.cos(d)) * 2, -1, 1) }; };

test('riding forward adds distance, and it never decreases', () => {
  const r = calm(); let last = 0;
  go(r, 12, follow, r => { assert.ok(r.distance >= last); last = r.distance; }); assert.ok(last > 180, `${last}`);
  BW.setAttitude(r.craft, Math.PI); go(r, 6, { throttle: 1 }, r => assert.ok(r.distance >= last - 1e-9 && r.distance >= last));
});
test('5 s off route is free, then health drains 10 per second', () => {
  const r = calm(); let at49, at7;
  go(r, 7, () => { place(r, 100, 60); return {}; }, r => { if (r.t < 4.9) at49 = r.craft.health; at7 = r.craft.health; });
  assert.equal(at49, 100); assert.ok(Math.abs(at7 - 80) <= 1, `${at7}`);
});
test('returning resets the countdown', () => { const r = calm(); go(r, 3, () => { place(r, 100, 60); return {}; }); assert.ok(r.offRoute < 2.1); place(r, 100, 0); go(r, .1); assert.equal(r.offRoute, null); });
test('upside-down ski is righted within 3 s and the run continues', () => {
  const r = calm(); BW.setAttitude(r.craft, 0, 0, Math.PI); let righted = 0;
  go(r, 3, () => { if (!righted) BW.setAttitude(r.craft, 0, 0, Math.PI); return {}; }, r => { righted += r.drainEvents().filter(e => e.type === 'righted').length; });
  assert.equal(righted, 1); assert.equal(r.state, 'riding'); assert.ok(BW.attitude(r.craft).up > .7);
});
test('ski stuck on a bank is freed within 3 s', () => {
  let seed = 1; for (; ; seed++) { const q = new BW.Route(seed); q.ensure(1800); if (q.at(1800).zone === 'canyon') break; }
  const r = calm(seed), p = (r.route.ensure(1800), r.route.at(1800)); r.field.recentre(1800, true); let righted = 0;
  place(r, 1800, p.halfWidth + p.margin); BW.setAttitude(r.craft, p.heading + Math.PI / 2);
  go(r, 3, { throttle: 1 }, r => { righted += r.drainEvents().filter(e => e.type === 'righted').length; });
  assert.equal(righted, 1); assert.ok(Math.abs(r.route.project(r.craft.pos.x, r.craft.pos.z, r.s).lat) < p.halfWidth);
});
test('idling mid-route is not treated as stuck', () => { const r = calm(); let n = 0; go(r, 6, {}, r => { n += r.drainEvents().filter(e => e.type === 'righted').length; }); assert.equal(n, 0); });
test('same seed and inputs give the same run', () => { const a = go(calm(5), 8, follow), b = go(calm(5), 8, follow); assert.deepEqual(a.craft.pos, b.craft.pos); assert.equal(a.distance, b.distance); });
test('world shift is invisible to the ride', () => {
  const a = calm(5), b = calm(5); go(a, 3, follow); go(b, 3, follow); b.shiftWorld(0, 9000); go(a, 3, follow); go(b, 3, follow);
  assert.ok(Math.abs(a.distance - b.distance) < .5, `${a.distance} ${b.distance}`); assert.ok(Math.abs(b.craft.pos.z - 9000 - a.craft.pos.z) < .5);
});
export { go, follow, place, calm };
