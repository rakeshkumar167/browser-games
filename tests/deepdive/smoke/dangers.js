// The rules of the deepest regions: streams carry, arms lash and curl up, beams burn and go dark, and each guardian keeps to its own region.
export default async ({ page, assert }) => {
  await page.until(() => window.__dd?.mode === 'title', 'the title screen', 60000);
  const r = await page.eval(() => {
    const d = __dd, out = {}, step = () => { d.run.air = d.run.airMax; d.advance(1 / 60); }, run = n => { for (let i = 0; i < n; i++) step(); }; d.hold = true; d.act.go();
    d.go(5); out.flows = d.hazards.flows.map(f => { const p = f.pts[8]; d.at(p.x, p.y, p.z); d.run.safeT = 1e9; const q = d.pos.clone(); run(150); return Math.round(d.pos.distanceTo(q)); });
    d.go(6); out.arms = d.hazards.arms.map(a => { d.hazards.reset(); d.run.hull = 100; d.run.safeT = 0; d.at(a.foot.x + 13, a.foot.y + 16, a.foot.z); let warned = 0; for (let i = 0; i < 420; i++) { step(); d.at(a.foot.x + 13, a.foot.y + 16, a.foot.z); if (d.run.hull < 100) break; if (d.hazards.arms.some(b => b.mode === 'wind')) warned++; } return [Math.round(d.run.hull), warned]; });
    d.act.pulse(); out.curled = d.hazards.arms.filter(a => a.mode === 'cower').length;
    d.go(7); d.life.foes.forEach(f => { f.t = 1e9; }); const w = d.hazards.wards[0], sit = () => { d.at(w.pos.x + 18, w.g.position.y, w.pos.z); }; d.run.hull = 100; d.run.safeT = 0; for (let i = 0; i < 700 && d.run.hull === 100; i++) { step(); sit(); } out.burnt = d.run.hull; d.run.hull = 100; d.run.safeT = 0; d.run.pulseT = 0; d.act.pulse(); for (let i = 0; i < 360; i++) { step(); sit(); } out.dark = d.run.hull; d.run.safeT = 0; d.at(w.pos.x, w.g.position.y, w.pos.z); for (let i = 0; i < 500; i++) { step(); d.at(w.pos.x, w.g.position.y, w.pos.z); } out.middle = d.run.hull;
    d.wake(); run(30); out.boss = [d.life.king.z, d.life.king.mode]; d.go(4); d.wake(); run(10); out.king = [d.life.king.z, d.life.king.mode]; d.run.zone = 5; run(5); out.after = d.life.king.mode; return out;
  }); console.log(JSON.stringify(r));
  assert.ok(r.flows.every(x => x > 25), 'streams carry'); assert.ok(r.arms.every(([h, w]) => h < 100 && w > 30), 'every arm warns, then hits'); assert.ok(r.curled > 0); assert.ok(r.burnt < 100); assert.equal(r.dark, 100); assert.equal(r.middle, 100); assert.deepEqual(r.boss, [7, 'hunt']); assert.deepEqual(r.king, [4, 'hunt']); assert.equal(r.after, 'sleep');
  await page.eval(() => { __dd.act.title(); __dd.hold = false; }); for (let i = 0; i < 8; i++) { await page.sleep(500); await page.shot('title' + await page.eval(() => __dd.run.zone)); await page.eval(() => __dd.act.next()); }
  await page.eval(() => { __dd.act.prev(); }); assert.equal(await page.eval(() => { __dd.act.go(); return __dd.run.zone; }), 7); await page.sleep(200); assert.ok(await page.eval(() => __dd.run.airMax > 100));
};
