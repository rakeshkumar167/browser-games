import test from 'node:test';
import assert from 'node:assert/strict';
import { BW, DT, go, follow, calm, place } from './helpers.mjs';
const think = BW.think, still = () => ({ throttle: 0, brake: 0, steer: 0, lean: 0 });
// a duel on flat, straight-ish water with a rival that does nothing
const duel = (ds = 25, lat = 0, kind = 'racer') => { BW.think = still; const r = calm(3); r.swell.h.fill(0); r.swell.update = () => {}; r.swell.dx.fill(0); r.swell.dz.fill(0); place(r, 100, 0); BW.setAttitude(r.craft, r.route.at(100).heading); const v = r.addRival(kind, 100 + ds, lat); v.craft.vel = { x: 0, y: 0, z: 0 };
  const a = Math.atan2(v.craft.pos.x - r.craft.pos.x, -(v.craft.pos.z - r.craft.pos.z)); if (!lat) BW.setAttitude(r.craft, a); return { r, v }; };
const events = r => r.drainEvents();
test.afterEach(() => { BW.think = think; });

test('gun hits a rival in line for 6 damage a shot, 10 shots a second', () => { const { r, v } = duel(); go(r, 1, { fire: true }); const n = events(r).filter(e => e.type === 'shot').length; assert.ok(n >= 9 && n <= 11, `${n}`); assert.ok(60 - v.craft.health >= 48, `${v.craft.health}`); assert.equal((60 - v.craft.health) % 6, 0); });
test('gun misses a rival off to the side, or out of range', () => { const a = duel(25, 12); go(a.r, .8, { fire: true }); assert.equal(a.v.craft.health, 60); const b = duel(135); go(b.r, .8, { fire: true }); assert.equal(b.v.craft.health, 60); });
test('gun overheats after 3 s and recovers 1.5 s later', () => {
  const { r } = duel(200); go(r, 2.8, { fire: true }); assert.equal(r.weapons.locked, false); go(r, .4, { fire: true }); assert.equal(r.weapons.locked, true); events(r);
  go(r, 1, { fire: true }); assert.equal(events(r).filter(e => e.type === 'shot').length, 0); go(r, .7); assert.equal(r.weapons.locked, false);
});
test('rocket sinks a full-health rival on a direct hit', () => { const { r, v } = duel(45, 4); go(r, .1, { rocket: true }); assert.equal(r.weapons.rockets, 2); go(r, 2); assert.ok(v.dead > 0); assert.ok(events(r).some(e => e.type === 'sunk' && e.by === 'player')); });
test('holding the rocket key does not empty the rack at once', () => { const { r } = duel(200); go(r, .5, { rocket: true }); assert.equal(r.weapons.rockets, 2); });
test('own mine does not trigger before arming, then does', () => {
  const { r } = duel(200); go(r, .05, { mine: true }); assert.equal(r.weapons.mines, 1); const m = r.shots[0]; go(r, .6, () => { m.pos.x = r.craft.pos.x; m.pos.z = r.craft.pos.z; return {}; }); assert.equal(r.craft.health, 100);
  go(r, .5, () => { m.pos.x = r.craft.pos.x; m.pos.z = r.craft.pos.z; return {}; }); assert.ok(r.craft.health <= 60, `${r.craft.health}`);
});
test('mines expire after 30 s', () => { const { r } = duel(200); go(r, .05, { mine: true }); go(r, 29); const n = r.shots.length; go(r, 2); assert.equal(n, 1); assert.equal(r.shots.length, 0); });
test('kick hurts only the near rival on that side', () => { const { r, v } = duel(0, 2.6); go(r, .05, { kick: -1 }); assert.equal(v.craft.health, 60); go(r, .9); place(r, 100, 0); go(r, .05, { kick: 1 }); assert.equal(v.craft.health, 35); });
test('shield burst blocks all damage for 1.5 s, then needs 12 s', () => {
  const { r } = duel(200); go(r, .05, { shield: true }); BW.damage(r, 'player', 50, 1); assert.equal(r.craft.health, 100); go(r, 1.5); BW.damage(r, 'player', 10, 1); assert.equal(r.craft.health, 90);
  go(r, 9, { shield: true }); BW.damage(r, 'player', 10, 1); assert.equal(r.craft.health, 80); go(r, 1.7, { shield: true }); BW.damage(r, 'player', 10, 1); assert.equal(r.craft.health, 80);
});
test('shield burst throws nearby rivals outward', () => { const { r, v } = duel(0, 5); go(r, .1, { shield: true }); const h = r.route.at(100).heading; assert.ok(v.craft.vel.x * Math.cos(h) + v.craft.vel.z * Math.sin(h) > 4); });
test('armour divides damage', () => { const r = calm(1, { loadout: { armour: 2 } }); BW.damage(r, 'player', 40, 1); assert.equal(r.craft.health, 80); });
test('ramming hurts both, the one hit in the side more', () => { const { r, v } = duel(6); const h = BW.attitude(r.craft).heading; BW.setAttitude(v.craft, h + Math.PI / 2); r.craft.vel = { x: Math.sin(h) * 25, y: 0, z: -Math.cos(h) * 25 }; go(r, .5); assert.ok(v.craft.health < 50, `${v.craft.health}`); assert.ok(r.craft.health < 100 && 100 - r.craft.health < 60 - v.craft.health); });
test('a sunk rival is replaced', () => { const r = new BW.Run({ seed: 2 }); go(r, 1); const v = r.rivals[0]; BW.damage(r, v, 999, 'player'); assert.ok(v.dead); go(r, 3, follow, r => { r.craft.health = 100; }); assert.ok(!r.rivals.includes(v)); assert.equal(r.rivals.filter(v => !v.dead).length, 4); });
test('zero health wrecks the player exactly once, then the run is over', () => { const { r } = duel(200); BW.damage(r, 'player', 999, 1); BW.damage(r, 'player', 999, 1); assert.equal(r.state, 'wrecked'); go(r, 2); assert.equal(r.state, 'over'); assert.equal(events(r).filter(e => e.type === 'wreck').length, 1); const t = r.t; go(r, 1); assert.equal(r.t, t); });
test('leaking health off route also wrecks', () => { const { r } = duel(200); r.craft.health = 5; go(r, 6.5, () => { place(r, 100, 60); return {}; }); assert.notEqual(r.state, 'riding'); });
test('rivals do hurt an idle player, but not instantly', () => { BW.think = think; let t = 0; const r = new BW.Run({ seed: 8 }); go(r, 90, follow, r => { if (r.state === 'riding') t = r.t; }); assert.ok(t > 20, `lasted ${t}`); assert.ok(r.craft.health < 100); });
