import test from 'node:test';
import assert from 'node:assert/strict';
import { loadCore } from './load-core.mjs';
const BW = loadCore();

test('starts in ocean and never repeats a zone', () => {
  for (let seed = 1; seed <= 50; seed++) {
    const r = new BW.Route(seed); let last = '';
    for (let i = 0; i < 12; i++) {
      r.ensure(i * 1200 + 600);
      const z = r.at(i * 1200 + 600).zone;
      if (!i) assert.equal(z, 'ocean');
      assert.notEqual(z, last); last = z;
    }
  }
});
test('all four zones appear', () => {
  const r = new BW.Route(3), seen = new Set();
  for (let s = 600; s < 24000; s += 1200) { r.ensure(s); seen.add(r.at(s).zone); }
  assert.deepEqual([...seen].sort(), ['canyon', 'city', 'ocean', 'port']);
});
test('route is continuous and always advances', () => {
  for (let seed = 1; seed <= 10; seed++) {
    const r = new BW.Route(seed); r.ensure(0); let p = r.at(0);
    for (let s = 1; s < 5000; s++) {
      r.ensure(s); const q = r.at(s);
      assert.ok(Math.hypot(q.x - p.x, q.z - p.z) < 1.1);
      assert.ok(Math.abs(q.heading) <= .9); assert.ok(q.z < p.z); p = q;
    }
  }
});
test('project inverts at, with lat positive to the right', () => {
  const r = new BW.Route(4);
  for (let s = 50; s < 6000; s += 37) {
    r.ensure(s); const p = r.at(s), lat = ((s * 7) % 41) - 20;
    const x = p.x + Math.cos(p.heading) * lat, z = p.z + Math.sin(p.heading) * lat, q = r.project(x, z, s + 15);
    assert.ok(Math.abs(q.s - s) < .5 && Math.abs(q.lat - lat) < .3, `s ${s} lat ${lat}: ${JSON.stringify(q)}`);
  }
});
test('buoys sit on the edges every 25 m', () => {
  const r = new BW.Route(9); r.ensure(1500);
  for (const c of r.chunks) {
    assert.equal(c.buoys.filter(b => b.side === 'L').length, 4); assert.equal(c.buoys.filter(b => b.side === 'R').length, 4);
    for (const b of c.buoys) {
      if (b.side === 'Y') continue;
      const q = r.project(b.x, b.z, c.s0 + 50), hw = r.at(q.s).halfWidth;
      assert.ok(Math.abs(q.lat - (b.side === 'R' ? hw : -hw)) < .5);
    }
  }
});
test('old chunks are dropped', () => { const r = new BW.Route(2); r.ensure(20000); assert.ok(r.chunks.length <= 13); assert.ok(r.points.length < 500); });
const fieldAt = (seed, s) => {
  const r = new BW.Route(seed), w = new BW.Swell({ seed }); w.setWind(8, 2.6); w.update(2); r.ensure(s);
  const f = new BW.WaterField(r, w); f.recentre(s, true); return { r, w, f };
};
test('field matches the route on the centreline', () => {
  const { r, f } = fieldAt(6, 2500);
  for (let s = 2400; s < 3200; s += 11) {
    if (r.drops.some(d => Math.abs(d.s + 4 - s) < 14)) continue;
    const p = r.at(s), q = f.sample(p.x, p.z);
    assert.ok(Math.abs(q.base - p.base) < .3); assert.ok(Math.abs(q.amp - p.waveScale) < .12, `${s} ${q.amp} ${p.waveScale}`);
  }
});
test('height combines base, scale and swell', () => {
  const { r, w, f } = fieldAt(6, 100), p = r.at(150), q = f.sample(p.x, p.z);
  assert.ok(Math.abs(f.height(p.x, p.z) - (q.base + q.amp * w.heightAt(p.x, p.z, q.amp))) < 1e-6);
});
test('water is calmer at a river bank', () => {
  let s = 1800, seed = 1; for (; seed < 99; seed++) { const r = new BW.Route(seed); r.ensure(s); if (r.at(s).zone === 'canyon') break; }
  const { r, f } = fieldAt(seed, s), p = r.at(s), e = p.halfWidth + 8;
  assert.ok(f.sample(p.x + Math.cos(p.heading) * e, p.z + Math.sin(p.heading) * e).amp < .4 * f.sample(p.x, p.z).amp);
});
test('waterfalls only drop inside canyons', () => {
  let n = 0;
  for (let seed = 1; seed < 20; seed++) { const r = new BW.Route(seed);
    for (let s = 0; s < 12000; s += 100) { r.ensure(s); for (const d of r.drops) { n++; assert.equal(r.at(Math.max(d.s, r.s0)).zone, 'canyon'); assert.ok(d.h >= 3 && d.h <= 7); } } }
  assert.ok(n > 0);
});
test('field rebuild is spread over frames without disturbing readers', () => {
  const { r, f } = fieldAt(6, 100), v = f.version, p = r.at(200), a = f.sample(p.x, p.z).base;
  r.ensure(160); f.recentre(160); assert.equal(f.version, v); assert.equal(f.sample(p.x, p.z).base, a);
  for (let i = 0; i < 12; i++) f.recentre(160);
  assert.equal(f.version, v + 1);
});
const blockers = c => c.hazards.filter(h => !['ramp', 'waterfall'].includes(h.type));
test('200 seeds over 12 km always have a joined, clear 6 m path', () => {
  for (let seed = 1; seed <= 200; seed++) {
    const r = new BW.Route(seed); let last = null;
    for (let s = 0; s < 12000; s += 300) {
      r.ensure(s);
      for (const c of r.chunks) {
        if (c.checked) continue; c.checked = true; assert.equal(c.path.length, 21);
        if (last !== null) assert.ok(Math.abs(c.path[0] - last) < 1e-9, `seed ${seed}: path breaks at ${c.s0}`); last = c.path[20];
        c.path.forEach((lat, i) => {
          const at = c.s0 + i * 5; assert.ok(Math.abs(lat) <= r.at(at).halfWidth - 2.5); if (i) assert.ok(Math.abs(lat - c.path[i - 1]) <= .35 * 5);
          for (const h of blockers(c)) if (Math.abs(h.s - at) < h.r) assert.ok(Math.abs(h.lat - lat) >= h.r + 2.99, `seed ${seed} ${h.type} at ${h.s}`);
        });
      }
    }
  }
});
test('no hazards in the first 300 m', () => { for (let seed = 1; seed < 40; seed++) { const r = new BW.Route(seed); r.ensure(0); for (const c of r.chunks) for (const h of c.hazards) assert.ok(h.s >= 300); } });
test('hazard density rises with distance', () => {
  const count = from => { let n = 0; for (let seed = 1; seed <= 12; seed++) { const r = new BW.Route(seed); for (let s = 0; s < from + 1500; s += 300) { r.ensure(s); for (const c of r.chunks) if (!c.n && c.s0 >= from && c.s0 < from + 1500) { c.n = 1; n += blockers(c).length; } } } return n / 12 / 15; };
  const a = count(400), b = count(10000); assert.ok(b > 1.8 * a, `${a} -> ${b} per 100 m`);
});
test('every hazard type and shortcuts turn up', () => {
  const seen = new Set(); let cuts = 0; for (let seed = 1; seed <= 12; seed++) { const r = new BW.Route(seed); for (let s = 0; s < 9000; s += 300) { r.ensure(s); for (const c of r.chunks) { c.hazards.forEach(h => seen.add(h.type)); if (c.shortcut && !c.k) { c.k = 1; cuts++; assert.ok(c.buoys.some(b => b.side === 'Y')); } } } }
  assert.deepEqual([...seen].sort(), ['debris', 'narrow', 'pillar', 'ramp', 'rock', 'submerged', 'waterfall', 'wreck']); assert.ok(cuts > 60 && cuts < 260, `${cuts}`);
});
