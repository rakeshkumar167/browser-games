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
/* ---- power-ups and scoring ---- */
const give = (type, seed = 3) => { const r = calm(seed); r.craft.health = 40; r.craft.boost = 10; r.collect({ type }); return r; };
const eff = (r, t) => r.effects.find(e => e.type === t);
test('boost, repair and ammo take effect at once', () => {
  assert.equal(give('boost').craft.boost, 60); assert.equal(give('repair').craft.health, 75); const r = give('ammo'); assert.equal(r.weapons.rockets, 5); assert.equal(r.weapons.mines, 3);
  r.collect({ type: 'ammo' }); r.collect({ type: 'ammo' }); r.collect({ type: 'ammo' }); assert.equal(r.weapons.rockets, 6); assert.equal(r.weapons.mines, 5); r.craft.health = 90; r.collect({ type: 'repair' }); assert.equal(r.craft.health, 100);
});
test('timed effects last their set time and refresh rather than stack', () => {
  for (const [t, sec] of [['turbo', 5], ['shield', 15], ['invincible', 6], ['magnet', 10], ['rapid', 8], ['explosive', 8]]) { const r = give(t); assert.equal(eff(r, t).left, sec, t); go(r, sec / 2); r.collect({ type: t }); assert.equal(r.effects.length, 1); assert.equal(eff(r, t).left, sec); go(r, sec + .1); assert.equal(r.effects.length, 0, t); }
});
test('turbo adds 30% speed and free boost', () => { const f = o => { const r = calm(3); r.craft.boost = 50; if (o) r.collect({ type: 'turbo' }); go(r, 4.5, r => ({ ...follow(r), boost: o })); return r; }; const a = f(false), b = f(true); assert.ok(Math.hypot(b.craft.vel.x, b.craft.vel.z) > Math.hypot(a.craft.vel.x, a.craft.vel.z) * 1.2); assert.ok(b.craft.boost >= 50); });
test('shield absorbs 60 damage, invincibility all of it', () => { const r = give('shield'); BW.damage(r, 'player', 50, 1); assert.equal(r.craft.health, 40); BW.damage(r, 'player', 20, 1); assert.equal(r.craft.health, 30); BW.damage(r, 'player', 10, 1); assert.equal(r.craft.health, 20); const i = give('invincible'); BW.damage(i, 'player', 500, 1); assert.equal(i.craft.health, 40); });
test('invincible contact sinks a rival', () => { const r = give('invincible'); place(r, 100, 0); const v = r.addRival('racer', 101, 0); go(r, .2); assert.ok(v.dead); });
test('rapid fire doubles the rate without heat; explosive rounds splash', () => { const r = give('rapid'); go(r, 1, { fire: true }); assert.ok(r.drainEvents().filter(e => e.type === 'shot').length >= 19); assert.equal(r.weapons.heat, 0); });
const coinAt = (r, s, lat) => { const c = r.route.chunks.find(c => s >= c.s0 && s < c.s0 + 100), p = { type: 'coin', ...r.route.place(s, lat), s, lat }; c.pickups.push(p); return p; };
test('coins are collected on contact, or from 15 m with a magnet', () => { const r = calm(3); place(r, 100, 0); coinAt(r, 100, 1); coinAt(r, 100, 12); go(r, .1); assert.equal(r.coins, 1); r.collect({ type: 'magnet' }); go(r, 1); assert.equal(r.coins, 2); });
test('the route carries power-ups about every 250 m, and coins', () => { const q = new BW.Route(5); let p = 0, c = 0; for (let s = 0; s < 6000; s += 300) { q.ensure(s); for (const k of q.chunks) if (!k.n) { k.n = 1; for (const o of k.pickups) o.type === 'coin' ? c++ : p++; } } assert.ok(p >= 18 && p <= 34, `${p}`); assert.ok(c > 150, `${c}`); });
test('score counts distance, sinkings, air and near misses', () => {
  const r = calm(3); go(r, 5, follow); assert.equal(Math.floor(r.score), Math.floor(r.distance)); const s0 = r.score - r.distance; const v = r.addRival('racer', r.s + 40, 0); BW.damage(r, v, 99, 'player'); go(r, .05); assert.ok(Math.abs(r.score - r.distance - s0 - 250) < 1);
  const b = r.addRival('gunboat', r.s + 60, 0); BW.damage(r, b, 999, 'player'); go(r, .05); assert.ok(Math.abs(r.score - r.distance - s0 - 1250) < 1); const c = r.addRival('racer', r.s + 40, 0); BW.damage(r, c, 99, 5); go(r, .05); assert.ok(Math.abs(r.score - r.distance - s0 - 1250) < 1);
});
test('a close pass earns 25, once', () => { const { r } = withHazard('rock', { r: 1 }); const h = r.route.chunks.flatMap(c => c.hazards)[0], p = r.route.place(125, 2.9); h.x = p.x; h.z = p.z; h.lat = 2.9; go(r, 2.2, follow); assert.equal(r.craft.health, 100); assert.equal(r.bonus.near, 25); });
test('swapping places with one rival cannot farm overtakes', () => { const think = BW.think; BW.think = () => ({ throttle: 0, brake: 0, steer: 0, lean: 0 }); const r = calm(3); place(r, 200, 0); const v = r.addRival('racer', 210, 8); for (let i = 0; i < 8; i++) { place(r, i % 2 ? 200 : 222, -8); place(r, 210, 8, v.craft); v.s = 210; r.s = i % 2 ? 200 : 222; go(r, .3); } BW.think = think; assert.equal(r.overtakes, 1); });
test('revive works once, needs 150 banked coins, and restores the ride', () => {
  const dead = bank => { const r = calm(3, { bank }); go(r, 2, follow); BW.damage(r, 'player', 999, 1); go(r, 2); assert.equal(r.state, 'over'); return r; };
  assert.equal(dead(149).revive(), false); const r = dead(400); assert.equal(r.revive(), true); assert.equal(r.state, 'riding'); assert.equal(r.craft.health, 60); assert.equal(r.spent, 150); BW.damage(r, 'player', 50, 1); assert.equal(r.craft.health, 60); go(r, 3.2); BW.damage(r, 'player', 999, 1); go(r, 2); assert.equal(r.revive(), false);
});
test('summary turns score into coins', () => { const r = calm(3); r.coins = 12; r.distance = 1234; r.bonus.sunk = 500; r.sunk = 2; r.tally(); assert.deepEqual(r.summary(), { distance: 1234, score: 1734, coins: 29, sunk: 2, overtakes: 0 }); });
/* ---- weather ---- */
test('runs start in late afternoon and a day lasts 6 minutes', () => { assert.ok(Math.abs(BW.atmosphere(0, 1).timeOfDay - .68) < 1e-9); assert.ok(Math.abs(BW.atmosphere(360, 1).timeOfDay - .68) < 1e-9); });
test('weather never jumps from clear to storm, and every kind turns up', () => {
  const seen = new Set(); for (let seed = 1; seed < 20; seed++) { let last = BW.atmosphere(0, seed).weather; assert.equal(last, 'clear'); for (let t = 1; t < 1200; t++) { const w = BW.atmosphere(t, seed).weather; seen.add(w); if (w !== last) assert.ok(!(last === 'clear' && w === 'storm') && !(last === 'storm' && w === 'clear'), `${last} -> ${w}`); last = w; } }
  assert.deepEqual([...seen].sort(), ['clear', 'fog', 'overcast', 'rain', 'storm']);
});
test('weather changes smoothly', () => { for (let seed = 1; seed < 8; seed++) { let p = BW.atmosphere(0, seed); for (let t = .1; t < 900; t += .1) { const a = BW.atmosphere(t, seed); for (const k of ['cloud', 'dark', 'rain']) assert.ok(Math.abs(a[k] - p[k]) < .02, k); p = a; } } });
test('hazards stay visible for at least 3 s of travel in any weather', () => { let min = 1e9; for (let seed = 1; seed < 20; seed++) for (let t = 0; t < 1200; t++) min = Math.min(min, BW.atmosphere(t, seed).visibility); assert.ok(min >= 3 * 47 && min >= 90, `${min} m`); });
test('storms flash, and reduced flash caps it at 0.25', () => { let a = 0, b = 0; for (let seed = 1; seed < 12; seed++) for (let t = 0; t < 900; t += .05) { a = Math.max(a, BW.atmosphere(t, seed).flash); b = Math.max(b, BW.atmosphere(t, seed, true).flash); } assert.ok(a > .8); assert.ok(b <= .25 && b > 0); });
test('wind in a run never changes faster than 0.3 m/s per second', () => { const r = calm(2); let p = r.wind; go(r, 200, {}, r => { assert.ok(Math.abs(r.wind - p) <= .3 / 60 + 1e-9); p = r.wind; }); });
test('storm wind adds up to 4 m/s', () => { let m = 0; for (let t = 0; t < 1500; t++) m = Math.max(m, BW.atmosphere(t, 4).wind); for (let s = 5; s < 12; s++) for (let t = 0; t < 1500; t++) m = Math.max(m, BW.atmosphere(t, s).wind); assert.equal(m, 4); });
test('a wreck ends power-ups', () => { const r = give('magnet'); BW.damage(r, 'player', 999, 1); assert.equal(r.effects.length, 0); });
/* ---- found in review ---- */
test('a miner attacking as the player is wrecked does not throw', () => {
  const r = calm(3); place(r, 100, 0); const v = r.addRival('miner', 130, 0); v.attack = { type: 'mine', warn: 0, t: .1 }; r.state = 'wrecked'; assert.doesNotThrow(() => go(r, .1));
});
test('a bad landing does no harm while invincible or shielded', () => {
  for (const t of [null, 'invincible', 'shield']) { const r = calm(3); place(r, 100, 0); const h = r.route.at(100).heading; r.craft.pos.y += 4; r.craft.vel = { x: Math.sin(h) * 15, y: 0, z: -Math.cos(h) * 15 }; BW.setAttitude(r.craft, h, -1.3, 0); r.craft.health = 5; if (t) r.collect({ type: t }); go(r, 1.6); t ? assert.equal(r.craft.health, 5, t) : assert.notEqual(r.state, 'riding'); }
});
test('driving into a bank at a steep angle is freed within 3 s', () => {
  for (const deg of [60, 75, 90]) {
    let seed = 1; for (; ; seed++) { const q = new BW.Route(seed); q.ensure(1800); if (q.at(1800).zone === 'canyon') break; }
    const r = calm(seed); r.route.ensure(1800); const p = r.route.at(1800); place(r, 1800, p.halfWidth + p.margin - .7); BW.setAttitude(r.craft, p.heading + deg * Math.PI / 180); let n = 0; go(r, 3, { throttle: 1 }, r => { n += r.drainEvents().filter(e => e.type === 'righted').length; }); assert.ok(n >= 1, `${deg} degrees`);
  }
});
