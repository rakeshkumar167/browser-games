import test from 'node:test';
import assert from 'node:assert/strict';
import { BW } from './helpers.mjs';
const fresh = () => BW.parseSave(null);
test('a missing or unreadable save starts fresh', () => {
  for (const t of [null, '', '{oops', '[]', '7', 'null', '"x"']) assert.deepEqual(BW.parseSave(t), fresh());
  const f = fresh(); assert.equal(f.coins, 0); assert.deepEqual(f.owned.skis, ['skimmer']); assert.equal(f.look.ski, 'skimmer'); assert.equal(f.settings.quality, 'auto');
});
test('bad fields fall back one by one, keeping the good ones', () => {
  const s = BW.parseSave(JSON.stringify({ v: 1, coins: -50, best: 1234, owned: { skis: ['dart', 'hoverboard', 5], paints: 'red' }, look: { ski: 'bulwark', paint: 'nope' }, up: { engine: 99, handling: 2, armour: 'x', weapons: 1.5 }, settings: { quality: 'ultra', shake: 'yes', flash: true } }));
  assert.equal(s.coins, 0); assert.equal(s.best, 1234); assert.deepEqual(s.owned.skis, ['skimmer', 'dart']); assert.deepEqual(s.owned.paints, fresh().owned.paints);
  assert.equal(s.look.ski, 'skimmer', 'cannot ride a ski that is not owned'); assert.deepEqual(s.up, { engine: 5, handling: 2, armour: 0, weapons: 0 }); assert.deepEqual(s.settings, { quality: 'auto', shake: false, flash: true });
  for (const c of [1e400, null, '12', 3.7]) assert.ok(Number.isInteger(BW.parseSave(JSON.stringify({ coins: c })).coins));
});
test('a valid save round-trips', () => { let s = fresh(); s.coins = 5000; s = BW.buy(s, { kind: 'skis', id: 'mako' }); s = BW.buy(s, { kind: 'up', id: 'engine' }); s.settings.shake = true; assert.deepEqual(BW.parseSave(JSON.stringify(s)), s); });
test('buying takes the price, equips, and leaves the old save untouched', () => { const s = { ...fresh(), coins: 700 }, n = BW.buy(s, { kind: 'skis', id: 'dart' }); assert.equal(n.coins, 100); assert.equal(n.look.ski, 'dart'); assert.ok(n.owned.skis.includes('dart')); assert.equal(s.coins, 700); assert.ok(!s.owned.skis.includes('dart')); });
test('buying is refused when too poor, already owned, unknown or at level 5', () => {
  const s = { ...fresh(), coins: 99 }; assert.equal(BW.buy(s, { kind: 'up', id: 'engine' }), null); assert.equal(BW.buy(s, { kind: 'skis', id: 'skimmer' }), null); assert.equal(BW.buy({ ...s, coins: 9999 }, { kind: 'skis', id: 'zzz' }), null);
  let r = { ...fresh(), coins: 2000 }; for (const cost of [100, 200, 350, 550, 800]) { const n = BW.buy(r, { kind: 'up', id: 'armour' }); assert.equal(r.coins - n.coins, cost); r = n; } assert.equal(r.up.armour, 5); r.coins = 9999; assert.equal(BW.buy(r, { kind: 'up', id: 'armour' }), null);
});
test('loadout combines ski and upgrades', () => {
  assert.deepEqual(BW.loadout(fresh()), { ...BW.BASE_STATS, gunDamage: 1 }); const s = fresh(); s.owned.skis.push('dart'); s.look.ski = 'dart'; s.up = { engine: 5, handling: 5, armour: 5, weapons: 5 }; const l = BW.loadout(s), near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ${b}`);
  near(l.topSpeed, 28 * 1.12 * 1.2); near(l.accel, 11 * 1.2); near(l.handling, 1.3); near(l.armour, .8 * 1.4); near(l.gunDamage, 1.4);
});
test('cosmetics cost 80 to 250, with the planned counts', () => { const { paints, outfits, helmets, skis } = BW.SHOP; assert.deepEqual([paints, outfits, helmets, skis].map(o => Object.keys(o).length), [6, 4, 4, 4]); for (const o of [paints, outfits, helmets]) for (const p of Object.values(o)) assert.ok(p.price === 0 || p.price >= 80 && p.price <= 250); });
