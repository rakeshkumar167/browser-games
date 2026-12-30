// Real key presses, every camera, pause, hides, then a fast flight across several world shifts.
export default async ({ page, assert }) => {
  await page.until(() => window.__ew?.mode === 'title', 'the title screen', 50000); await page.eval(() => { __ew.easy = true; });
  const st = () => page.eval(() => ({ mode: __ew.mode, bank: __ew.s.bank, y: __ew.s.pos[1], v: __ew.s.speed, view: __ew.eye.view, hide: __ew.dragon.hideIndex, glow: __ew.dragon.glow, ox: __ew.origin.x, oz: __ew.origin.z, mem: { ...__ew.renderer.info.memory } }));
  const tap = async c => { await page.key('down', c); await page.key('up', c); await page.sleep(120); }, hold = async (c, ms) => { await page.key('down', c); await page.sleep(ms); const r = await st(); await page.key('up', c); return r; };
  await tap('Enter'); assert.equal((await st()).mode, 'fly');
  assert.ok((await hold('KeyD', 900)).bank > .5, 'D banks right'); assert.ok((await hold('ArrowLeft', 1300)).bank < -.4, 'left banks left');
  let a = await st(); assert.ok((await hold('ArrowDown', 2500)).y > a.y + 15, 'down climbs'); a = await st(); const f = await hold('KeyF', 700); assert.ok(f.glow > .7, 'fire'); await page.shot('fire');
  const h = (await st()).hide; await tap('KeyV'); assert.notEqual((await st()).hide, h);
  for (const v of [1, 2, 3, 0]) { await tap('KeyC'); assert.equal((await st()).view, v); await page.sleep(500); if (v) await page.shot('view' + v); }
  await tap('KeyT'); await tap('KeyR'); await tap('KeyM'); await tap('KeyM'); await tap('KeyH'); await tap('KeyH');
  await tap('KeyP'); a = await st(); await page.sleep(500); const b = await st(); assert.equal(b.mode, 'pause'); assert.equal(a.y, b.y); await page.shot('pause'); await tap('KeyP'); assert.equal((await st()).mode, 'fly');
  // long flight, simulated quickly but drawn every few steps
  const m0 = (await st()).mem; const r = await page.eval(() => { const e = __ew; e.auto = true; e.force.sprint = true; e.hold = true; let shifts = 0, ox = e.origin.x, oz = e.origin.z, low = 1e9; for (let i = 0; i < 9000; i++) { e.advance(.033); low = Math.min(low, e.s.clearance); if (i % 15 === 0) { e.picture(.033); if (e.origin.x !== ox || e.origin.z !== oz) { shifts++; ox = e.origin.x; oz = e.origin.z; } } } delete e.force.sprint; e.hold = false; return { shifts, low, km: e.s.distance / 1000, ok: e.s.pos.every(Number.isFinite) }; });
  console.log(JSON.stringify(r)); assert.ok(r.ok && r.shifts >= 2 && r.low > .5); await page.sleep(1500); await page.shot('far'); const m1 = (await st()).mem; console.log(JSON.stringify([m0, m1])); assert.ok(m1.textures <= m0.textures + 2 && m1.geometries <= m0.geometries + 1, 'no growth');
};
