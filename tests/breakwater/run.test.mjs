import test from 'node:test';
import assert from 'node:assert/strict';
import { BW, DT, idle, go, follow, calm, place } from "./helpers.mjs";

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
const withHazard = (type, o = {}) => { const r = calm(3); place(r, 100, 0); const p = r.route.at(100); BW.setAttitude(r.craft, p.heading); r.craft.vel = { x: Math.sin(p.heading) * 20, y: 0, z: -Math.cos(p.heading) * 20 }; const s = 125, q = r.route.place(s, 0), c = r.route.chunks.find(c => s >= c.s0 && s < c.s0 + 100); const h = { type, ...q, s, lat: 0, r: type === 'debris' ? .8 : 2, ...o }; c.hazards.push(h); return { r, h, c }; };
test('hitting a rock damages once per contact and stops the ski passing through', () => {
  const { r, h } = withHazard('rock'); let hits = 0; go(r, 2, { throttle: 0 }, r => { hits += r.drainEvents().filter(e => e.type === 'crash').length; assert.ok(Math.hypot(r.craft.pos.x - h.x, r.craft.pos.z - h.z) > 2.2); });
  assert.equal(hits, 1); assert.ok(r.craft.health < 88 && r.craft.health > 65, `${r.craft.health}`);
});
test('debris costs 10 health and breaks', () => { const { r, c } = withHazard('debris'); go(r, 2); assert.ok(Math.abs(r.craft.health - 90) < .01, `${r.craft.health}`); assert.equal(c.hazards.length, 0); });
test('submerged rocks cost 15 health and can be jumped', () => {
  const { r } = withHazard('submerged'); go(r, 2); assert.ok(Math.abs(r.craft.health - 85) < .01); const b = withHazard('submerged').r; b.craft.pos.y += 5; b.craft.vel.y = 6; go(b, 1.3); assert.ok(b.craft.health > 90, `${b.craft.health}`);
});
test('a ramp throws the ski into the air', () => { const { r } = withHazard('ramp', { r: 1.8 }); let air = 0; go(r, 3, { throttle: 1 }, r => { air = Math.max(air, r.craft.airTime); }); assert.ok(air > .5, `${air}`); });
test('riding over a waterfall launches the ski and is survivable', () => {
  let n = 0; for (let seed = 1; seed < 60 && n < 5; seed++) {
    const q = new BW.Route(seed); q.ensure(1300); if (q.at(1300).zone !== 'canyon') continue; n++; const r = calm(seed); place(r, q.drops[0].s - 90, 0); BW.setAttitude(r.craft, r.route.at(r.s).heading); let air = 0;
    go(r, 8, follow, r => { air = Math.max(air, r.craft.airTime); }); assert.ok(air > .4, `seed ${seed} air ${air}`); assert.ok(r.craft.health >= 80); assert.ok(r.s > q.drops[0].s + 40);
  } assert.equal(n, 5);
});
test('rivals dodge hazards most of the time', () => { let hits = 0; for (let seed = 1; seed < 6; seed++) go(new BW.Run({ seed }), 45, follow, r => { r.craft.health = 100; hits += r.drainEvents().filter(e => e.type === 'crash' && e.who !== 'player').length; }); assert.ok(hits < 30, `${hits} rival crashes`); });
