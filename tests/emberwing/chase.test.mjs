import test from 'node:test';
import assert from 'node:assert/strict';
import { createHunt, TIERS, menace, levelOf, renownFor, TOP_LEVEL } from '../../emberwing/js/hunt.js';
import { createLife, FULL, LIVES, SHIELD } from '../../emberwing/js/life.js';
import { createFlight, step } from '../../emberwing/js/flight.js';

const seeded = (s = 7) => () => (s = s * 16807 % 2147483647) / 2147483647, DT = 1 / 60, land = () => 30;
/** Flies steadily for some seconds with hunters of a level about; returns what happened. */
function flight(level, seconds, seed, hostile = true, input = { roll: 0, pitch: 0 }) {
  const h = createHunt({ ground: land, rand: seeded(seed) }), p = createFlight(0, 400, 0), n = { hunted: 0, warn: 0, spit: 0, wound: 0, bite: 0, most: 0, ahead: 0, seen: 0, far: 0 }; h.hostile = hostile; h.level = level; h.grace = 3;
  for (let t = 0; t < seconds; t += DT) { step(p, input, land, DT); for (const e of h.step(DT, p, null)) { if (e.type in n) n[e.type]++; if (e.type === 'wound') n.bite += e.bite; }
    const on = h.rivals.filter(r => r.hunting); n.most = Math.max(n.most, on.length); for (const r of on) { assert.ok([...r.s.pos, ...r.s.q, ...r.s.vel].every(Number.isFinite)); const d = r.pos.map((x, i) => x - p.pos[i]); n.seen++; if (Math.hypot(...d) > 900) n.far++; if (-d[2] > 60) n.ahead++; } }
  return { ...n, h, p };
}
test('threat rises with dragons beaten and with points, and never falls short', () => {
  assert.equal(levelOf(0, 0), 1); assert.ok(levelOf(3, 200) > 1); assert.ok(levelOf(3, 1500) > levelOf(3, 150), 'points count too'); let last = 0; for (let n = 0; n < 200; n++) { const L = levelOf(n, n * 120); assert.ok(L >= last && L <= TOP_LEVEL); last = L; } assert.equal(last, TOP_LEVEL);
  for (let L = 2; L <= TOP_LEVEL; L++) assert.ok(renownFor(L) > renownFor(L - 1));
});
test('every level is harder than the one before', () => {
  for (let L = 2; L <= TOP_LEVEL; L++) { const a = menace(L - 1), b = menace(L); for (const k of ['many', 'tier', 'volley', 'ball', 'top', 'bite']) assert.ok(b[k] >= a[k], k); for (const k of ['rest', 'warn', 'miss', 'gap']) assert.ok(b[k] <= a[k], k); assert.ok(b.top > a.top && b.bite > a.bite); assert.ok(b.warn >= .5 && b.many < 5, 'always a warning, always some prey'); }
});
test('hunters come, warn before they spit, wound, and pass in front', () => {
  for (const seed of [3, 11]) { const r = flight(1, 120, seed); assert.ok(r.hunted >= 1 && r.most === 1, `${r.hunted} hunted, ${r.most} at once`); assert.ok(r.spit >= 3 && r.warn >= r.spit, `${r.warn} warnings, ${r.spit} shots`); assert.ok(r.ahead / r.seen > .15, 'can be shot at'); assert.ok(r.far / r.seen < .1, 'stays near'); assert.ok(r.bite < 100, 'a first hunter alone does not kill within two minutes'); }
});
test('higher levels send more hunters who do more harm', () => { const a = flight(1, 60, 5), b = flight(8, 60, 5); assert.equal(b.most, 4); assert.ok(b.spit > a.spit * 2 && b.bite > a.bite * 2, `${a.bite} ${b.bite}`); });
test('no attacks when the sky is peaceful, during a truce, or after a restart', () => {
  const q = flight(6, 40, 5, false); assert.equal(q.hunted + q.spit + q.wound, 0);
  const { h, p } = flight(6, 30, 5); assert.ok(h.rivals.some(r => r.hunting)); h.truce(20); assert.ok(!h.rivals.some(r => r.hunting) && !h.balls.some(b => b.foe)); for (let t = 0; t < 19; t += DT) for (const e of h.step(DT, p, null)) assert.ok(!['hunted', 'spit', 'wound'].includes(e.type));
  h.score = 900; h.downed = 9; h.reset(); assert.deepEqual([h.score, h.downed, h.level, h.balls.length], [0, 0, 1, 0]); assert.ok(h.rivals.every(r => r.state === 'gone'));
});
test('beating dragons raises the level once per step', () => {
  const h = createHunt({ ground: land, rand: seeded() }), p = createFlight(0, 300, 0), got = []; for (let i = 0; i < 60 * 240 && h.downed < 12; i++) { const r = h.rivals.find(r => r.state === 'alive'); if (r && i % 60 === 0) h.damage(r, 99); }
  for (let t = 0; t < 400 && h.downed < 12; t += DT) { const r = h.rivals.find(r => r.state === 'alive'); for (const e of h.step(DT, p, r && { from: r.pos.map((x, i) => x - [0, 0, -10][i]), aim: [0, 0, -1] })) if (e.type === 'level') got.push(e.level); } assert.deepEqual(got, got.map((_, i) => i + 2)); assert.equal(h.level, levelOf(h.downed, h.score)); assert.ok(h.level > 2);
});
test('health, three lives, a shield after each, and slow mending', () => {
  const l = createLife(); assert.equal(l.lives, LIVES); assert.equal(l.wound(30), 'hurt'); l.step(5); assert.equal(l.health, 70); for (let i = 0; i < 100; i++) l.step(.1); assert.ok(l.health > 70 && l.health < 90); l.heal(500); assert.equal(l.health, FULL);
  for (let n = LIVES - 1; n >= 0; n--) { assert.equal(l.wound(200), 'fall'); assert.equal(l.lives, n); assert.equal(l.wound(50), 'none', 'not twice'); assert.equal(l.state, n ? 'falling' : 'lost'); if (n) { l.rise(); assert.equal(l.wound(50), 'none', 'shielded'); l.step(SHIELD + .1); assert.equal(l.health, FULL); } }
  l.reset(); assert.deepEqual([l.lives, l.health, l.state], [LIVES, FULL, 'well']); assert.ok(TIERS.every(T => T.bite > 0 && T.heal > 0));
});
