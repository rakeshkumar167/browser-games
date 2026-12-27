import test from 'node:test';
import assert from 'node:assert/strict';
import { BW, go, follow, calm, place } from './helpers.mjs';

test('difficulty has the planned range and levels off at 10 km', () => {
  const a = BW.difficulty(0), b = BW.difficulty(10000); assert.deepEqual(b, BW.difficulty(50000));
  assert.deepEqual([a.rivals, a.rivalSpeed, a.wind, a.hazardsPer100, a.accuracy, a.aggression], [4, 22, 6, 1.5, .25, .3]);
  assert.deepEqual([b.rivals, b.rivalSpeed, b.wind, b.hazardsPer100, b.accuracy, b.aggression], [7, 34, 16, 5, .6, 1]);
  assert.ok(BW.difficulty(5000).wind > 9 && BW.difficulty(5000).wind < 13);
});
test('a run starts with 4 rivals and the player can be overtaken', () => {
  const r = new BW.Run({ seed: 2 }); assert.equal(r.rivals.length, 4); assert.ok(r.position >= 1 && r.position <= 5); go(r, 12); assert.equal(r.position, 5);
});
test('rivals stay on the route', () => {
  let on = 0, all = 0;
  for (let seed = 1; seed <= 10; seed++) go(new BW.Run({ seed }), 25, follow, r => { r.craft.health = 100; for (const v of r.rivals) if (!v.dead) { all++; on += Math.abs(v.lat) <= r.route.at(v.s).halfWidth + 1; } });
  assert.ok(on / all > .95, `${(on / all * 100).toFixed(1)}% on route`);
});
test('rivals keep near the player', () => {
  let near = 0, all = 0; go(new BW.Run({ seed: 4 }), 60, follow, r => { r.craft.health = 100; all++; near += r.rivals.filter(v => Math.abs(v.s - r.s) < 120).length >= 2; });
  assert.ok(near / all > .7, `${near / all}`);
});
test('never more than 3 attackers, and every attack warns first', () => {
  const r = new BW.Run({ seed: 3 }); r.debugDistance = 10000; let max = 0, seen = 0; const warned = new Map();
  go(r, 90, follow, r => {
    r.craft.health = 100; max = Math.max(max, r.rivals.filter(v => v.attack).length);
    for (const e of r.drainEvents()) { if (e.type === 'warn') { warned.set(e.id, r.t); seen++; } if (e.type === 'attack') assert.ok(r.t - warned.get(e.id) >= .69, `${r.t - warned.get(e.id)}`); }
  });
  assert.ok(seen > 5, `${seen} attacks`); assert.ok(max <= 3 && max > 0);
});
test('gunboats appear only after 3 km, one at a time', () => {
  const r = new BW.Run({ seed: 3 }); go(r, 40, follow, r => { r.craft.health = 100; assert.ok(!r.rivals.some(v => v.kind === 'gunboat')); });
  r.debugDistance = 4000; let n = 0; go(r, 60, follow, r => { r.craft.health = 100; const g = r.rivals.filter(v => v.kind === 'gunboat').length; assert.ok(g <= 1); n = Math.max(n, g); }); assert.equal(n, 1);
});
test('far-off rivals are replaced close by', () => {
  const r = new BW.Run({ seed: 6 }), v = r.rivals[0]; go(r, 1); place(r, r.s + 600, 0); r.field.recentre(r.s, true); go(r, .2);
  assert.ok(!r.rivals.includes(v)); assert.equal(r.rivals.length, 4); assert.ok(r.rivals.every(v => Math.abs(v.s - r.s) < 300));
});
test('position counts rivals ahead', () => { const r = calm(); place(r, 200, 0); r.addRival('racer', 230, 5); r.addRival('racer', 260, -5); r.addRival('racer', 150, 0); assert.equal(r.position, 3); });
test('player and rivals get faster with distance', () => { const r = calm(); r.debugDistance = 10000; go(r, .1); assert.ok(Math.abs(r.craft.stats.topSpeed - 35) < .01); });
