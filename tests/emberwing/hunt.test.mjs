import test from 'node:test';
import assert from 'node:assert/strict';
import { createHunt, TIERS, pickTier, segDist } from '../../emberwing/js/hunt.js';
import { createFlocks } from '../../emberwing/js/flocks.js';
import { createFlight, step, autopilot } from '../../emberwing/js/flight.js';
import { terrainHeight } from '../../emberwing/js/height.js';

const seeded = (s = 7) => () => (s = s * 16807 % 2147483647) / 2147483647, DT = 1 / 60, sea = () => -20, land = () => 30;
/** A still observer: enough to be spawned around and flown past. */
const watcher = (y = 300) => createFlight(0, y, 0);
const run = (h, p, seconds, breath, each) => { for (let t = 0; t < seconds; t += DT) { const ev = h.step(DT, p, breath?.() ?? null); each?.(ev); } };
const face = (p, q) => { const d = q.map((x, i) => x - p[i]), l = Math.hypot(...d); return d.map(x => x / l); };

test('all sizes turn up, small ones most often', () => {
  const n = [0, 0, 0, 0], r = seeded(); for (let i = 0; i < 4000; i++) n[pickTier(r())]++;
  assert.ok(n[0] > n[1] && n[1] > n[2] && n[2] > n[3] && n[3] > 200, n.join()); assert.ok(Math.abs(TIERS.reduce((a, t) => a + t.share, 0) - 1) < 1e-9);
});
test('distance to a path', () => { assert.equal(segDist([0, 0, 0], [10, 0, 0], [5, 3, 0]), 3); assert.equal(segDist([0, 0, 0], [10, 0, 0], [14, 3, 0]), 5); });
test('fireballs aimed at a rival bring it down, score once, and another takes its place', () => {
  for (const seed of [3, 11, 29]) {
    const h = createHunt({ ground: land, rand: seeded(seed) }), p = watcher(); let kills = 0, crashes = 0, points = 0, spawns = 0;
    const breath = () => { const r = h.rivals.filter(r => r.state === 'alive').sort((a, b) => Math.hypot(...a.pos) - Math.hypot(...b.pos))[0]; return r && { from: p.pos, aim: face(p.pos, r.pos) }; };
    run(h, p, 90, breath, ev => { for (const e of ev) { if (e.type === 'kill') { kills++; points += e.points; } if (e.type === 'crash') crashes++; if (e.type === 'spawn') spawns++; } });
    assert.ok(kills >= 5, `${kills} kills`); assert.ok(crashes >= kills - 5 && crashes > 0); assert.equal(h.score, points); assert.equal(h.downed, kills); assert.ok(spawns > 5, 'they keep coming');
  }
});
/** One rival of a size placed at p, flying as v, the others kept away. */
const place = (h, tier, pos, vel) => { h.rivals.forEach(r => { r.state = 'gone'; r.wait = 99; }); const r = h.rivals[0], k = r.k = TIERS[tier].size; r.state = 'alive'; r.tier = tier; r.hp = TIERS[tier].hp; r.s = createFlight(...pos.map(x => x / k), -Math.atan2(vel[0], -vel[2])); r.s.vel = vel.map(x => x / Math.sqrt(k)); r.pos = pos.slice(); r.vel = vel.slice(); r.goal = null; return r; };
test('auto aim: fire finds a dragon anywhere ahead, also well off to the side and far away', () => {
  let shots = 0, hits = 0; for (const side of [-45, -25, 0, 25, 45]) for (const far of [150, 400, 700]) for (const v of [[0, 0, -40], [35, 0, 10], [-35, 0, 10]]) {
    const h = createHunt({ ground: land, slots: 1, rand: seeded(3 + far) }), p = watcher(400), a = side / 57.3; h.step(DT, p, null); place(h, 1, [Math.sin(a) * far, 430, -Math.cos(a) * far], v); const ahead = { from: p.pos, aim: [0, 0, -1] };
    p.look = ahead; h.step(DT, p, null); assert.equal(h.lock, 0, `${side} degrees, ${far} m`); const b = h.bearing(p.pos); assert.ok(Math.abs(Math.hypot(...b) - 1) < 1e-6); shots++; h.shoot(p.pos, [0, 0, -1], [0, 0, 0]); let hit = false; run(h, p, 5, null, ev => { hit ||= ev.some(e => e.type === 'hit'); }); if (hit) hits++; }
  assert.ok(hits / shots > .9, `${hits} of ${shots}`);
});
test('auto aim leaves alone what is behind, too far, or on the far side of a mountain, and prefers hunters', () => {
  const p = watcher(300), look = { from: p.pos, aim: [0, 0, -1] }, see = (g, pos) => { const h = createHunt({ ground: g, slots: 1, rand: seeded() }); h.step(DT, p, null); place(h, 1, pos, [0, 0, -40]); return h.target(look.from, look.aim); };
  assert.equal(see(land, [0, 300, -400]), 0); assert.equal(see(land, [0, 300, 200]), -1); assert.equal(see(land, [0, 300, -1200]), -1); assert.equal(see((x, z) => z < -150 && z > -250 ? 500 : 30, [0, 300, -400]), -1);
  const h = createHunt({ ground: land, slots: 2, rand: seeded() }); run(h, p, 4); h.lock = -1; const [a, b] = h.rivals; assert.ok(a.state === 'alive' && b.state === 'alive'); a.pos = [-40, 300, -300]; b.pos = [60, 300, -320]; a.hunting = false; b.hunting = true; assert.equal(h.target(look.from, look.aim), 1);
  b.hunting = false; assert.equal(h.target(look.from, look.aim), 0); h.lock = 1; assert.equal(h.target(look.from, look.aim), 1, 'stays with the one it has');
});
test('bigger ones take more hits', () => {
  const h = createHunt({ ground: land, rand: seeded() }), p = watcher(); run(h, p, 9); const r = h.rivals.find(r => r.state === 'alive');
  for (const [i, T] of TIERS.entries()) { r.state = 'alive'; r.tier = i; r.hp = T.hp; let n = 0; while (!h.damage(r, 1)) n++; assert.equal(n + 1, T.hp); assert.equal(h.damage(r, 1), false, 'no points twice'); }
});
test('a fireball that misses burns land and splashes in water', () => {
  for (const [g, want] of [[land, 'burn'], [sea, 'splash']]) { const h = createHunt({ ground: g, slots: 0 }), got = []; h.shoot([0, 100, 0], [0, -.3, -.95], [0, 0, -40]); run(h, watcher(), 4, null, ev => got.push(...ev.map(e => e.type))); assert.deepEqual(got, [want]); assert.equal(h.balls.length, 0); }
});
test('rivals stay whole, airborne and in reach for ten minutes of real terrain', () => {
  const h = createHunt({ ground: terrainHeight, rand: seeded(5) }), p = createFlight(0, 500, 0); let inp, k = 0, near = 0, low = 1e9, n = 0; const sizes = new Set();
  run(h, p, 600, null, () => { if (k++ % 10 === 0) inp = autopilot(p, terrainHeight); step(p, inp, terrainHeight, DT);
    if (k % 20 === 0) { n++; const up = h.rivals.filter(r => r.state === 'alive'); for (const r of up) { sizes.add(r.tier); assert.ok([...r.s.pos, ...r.s.q, ...r.s.vel].every(Number.isFinite)); low = Math.min(low, r.pos[1] - Math.max(terrainHeight(r.pos[0], r.pos[2]), 0)); } if (up.some(r => Math.hypot(...r.pos.map((x, i) => x - p.pos[i])) < 700)) near++; } });
  assert.equal(sizes.size, 4); assert.ok(low > -4, `lowest ${low}`); assert.ok(near / n > .6, `one within 700 m only ${(near / n * 100).toFixed(0)}% of the time`);
});
test('birds keep together, scatter from the dragon, burn and fall', () => {
  const f = createFlocks({ ground: sea, rand: seeded() }), p = watcher(80); for (let i = 0; i < 1200; i++) f.step(DT, p);
  assert.equal(new Set(f.birds.map(b => b.kind)).size, 4); for (const b of f.birds) { assert.ok(b.p.every(Number.isFinite)); assert.ok(Math.hypot(b.p[0] - b.f.x, b.p[2] - b.f.z) < 90, 'with its flock'); }
  const one = f.birds.find(b => b.kind === 1); p.pos = one.p.map((x, i) => x + (i === 0 ? 8 : 0)); const d0 = 8; for (let i = 0; i < 60; i++) f.step(DT, p); assert.ok(Math.hypot(...one.p.map((x, i) => x - p.pos[i])) > d0 + 5, 'gets out of the way');
  const hit = f.burn(one.p, one.p, .5); assert.ok(hit.includes(one)); let landed = 0; for (let i = 0; i < 900; i++) f.step(DT, p, () => landed++); assert.equal(landed, hit.length); assert.equal(one.state, 'gone');
});
