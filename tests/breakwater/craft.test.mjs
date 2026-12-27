import test from 'node:test';
import assert from 'node:assert/strict';
import { loadCore } from './load-core.mjs';
const BW = loadCore();
const DT = 1 / 60, flat = { height: () => 0 };
const idle = { throttle: 0, brake: 0, steer: 0, lean: 0, boost: false };
const make = (o = {}) => { const c = BW.makeCraft(BW.BASE_STATS, 0, 0, 0); Object.assign(c.pos, o.pos); Object.assign(c.vel, o.vel); return c; };
const run = (c, sec, input, field = flat, each) => { for (let i = 0; i < sec / DT; i++) { BW.stepCraft(c, { ...idle, ...input }, field, DT); each?.(c); } return c; };
const speed = c => Math.hypot(c.vel.x, c.vel.z);

test('floats level at rest', () => {
  const c = run(make(), 5), a = BW.attitude(c);
  assert.ok(Math.abs(a.pitch) < .05 && Math.abs(a.roll) < .05 && Math.abs(c.vel.y) < .05, JSON.stringify(a));
  assert.ok(c.pos.y > -.1 && c.pos.y < .4, `rides at ${c.pos.y}`);
});
test('reaches top speed heading toward -Z', () => { const c = run(make(), 12, { throttle: 1 }); assert.ok(speed(c) > 26 && speed(c) < 29, `${speed(c)}`); assert.ok(c.vel.z < -25); });
test('boost goes faster and uses energy', () => { const c = run(make(), 4, { throttle: 1 }); c.boost = 100; const v = speed(c); run(c, 2.5, { throttle: 1, boost: true }); assert.ok(speed(c) > v + 5); assert.ok(c.boost < 50); });
test('steering right turns toward +X and leans in', () => { const c = run(make(), 3, { throttle: 1 }); run(c, 1, { throttle: 1, steer: 1 }); assert.ok(BW.attitude(c).heading > .5); assert.ok(BW.attitude(c).roll > .1); assert.ok(c.vel.x > 1); });
test('braking stops the ski', () => { const c = run(make(), 5, { throttle: 1 }); run(c, 4, { brake: 1 }); assert.ok(speed(c) < 2, `${speed(c)}`); });
test('no thrust in the air', () => { const c = make({ pos: { y: 6 }, vel: { z: -10 } }); run(c, .6, { throttle: 1 }); assert.ok(c.airborne); assert.ok(speed(c) <= 10.01); });
test('lean pitches the ski in the air', () => { const f = make({ pos: { y: 8 } }), b = make({ pos: { y: 8 } }); run(f, .7, { lean: 1 }); run(b, .7, { lean: -1 }); assert.ok(BW.attitude(f).pitch < -.2 && BW.attitude(b).pitch > .2); });
test('launches off a steep crest at speed', () => {
  const field = { height: (x, z) => 1.3 * Math.sin(z / 6) }, c = make({ vel: { z: -24 } }); let ev = [];
  run(c, 10, { throttle: 1 }, field, c => ev.push(...c.events.splice(0)));
  assert.ok(ev.some(e => e.type === 'launch')); assert.ok(ev.some(e => e.type === 'land' && e.quality >= 0 && e.quality <= 1));
});
test('a clean landing rewards boost, a bad one costs health and speed', () => {
  const good = make({ pos: { y: 4 }, vel: { z: -15 } }); good.boost = 10; run(good, 1.6); assert.ok(good.boost >= 24, `${good.boost}`); assert.equal(good.health, 100);
  const bad = make({ pos: { y: 4 }, vel: { z: -15 } }); BW.setAttitude(bad, 0, -1.3, 0); run(bad, 1.6); assert.ok(bad.health <= 92, `${bad.health}`); assert.ok(speed(bad) < 11);
});
test('drift slides more than carving', () => {
  const slip = brake => { const c = run(make(), 5, { throttle: 1 }); let m = 0; run(c, 1.2, { throttle: 1, steer: 1, brake }, flat, c => { const h = BW.attitude(c).heading; m = Math.max(m, Math.abs(c.vel.x * Math.cos(h) + c.vel.z * Math.sin(h))); }); return m; };
  assert.ok(slip(.6) > 1.3 * slip(0), `${slip(.6)} vs ${slip(0)}`);
});
test('handling upgrades turn faster', () => { const t = h => { const c = BW.makeCraft({ ...BW.BASE_STATS, handling: h }, 0, 0, 0); run(c, 3, { throttle: 1 }); run(c, 1, { throttle: 1, steer: 1 }); return BW.attitude(c).heading; }; assert.ok(t(1.3) > t(1) * 1.1); });
test('never explodes in a storm', () => {
  const w = new BW.Swell({ seed: 3 }); w.setWind(16, 2.75); const field = { height: (x, z) => w.heightAt(x, z) }, r = BW.rng(5), c = make(); let input = idle;
  for (let i = 0; i < 3600; i++) {
    if (i % 2 === 0) w.update(i * DT);
    if (i % 20 === 0) input = { throttle: r(), brake: r() > .8 ? 1 : 0, steer: r() * 2 - 1, lean: r() * 2 - 1, boost: r() > .7 };
    BW.stepCraft(c, input, field, DT);
    for (const v of [c.pos, c.vel, c.angVel, c.quat]) for (const k in v) assert.ok(Number.isFinite(v[k]));
    assert.ok(Math.hypot(c.vel.x, c.vel.y, c.vel.z) < 60);
  }
});
test('stays in touch with a moderate sea', () => {
  const w = new BW.Swell({ seed: 3 }); w.setWind(8, 2.75); const field = { height: (x, z) => w.heightAt(x, z) }, c = make(); let air = 0, up = 1;
  for (let i = 0; i < 1800; i++) { w.update(i * DT); BW.stepCraft(c, { ...idle, throttle: 1 }, field, DT); air += c.airborne; up = Math.min(up, BW.attitude(c).up); }
  assert.ok(speed(c) > 20); assert.ok(up > .3, `tipped to ${up}`); assert.ok(air / 1800 < .6, `airborne ${air / 1800}`);
});
