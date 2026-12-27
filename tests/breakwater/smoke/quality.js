export default async ({ page, assert }) => {
  await page.until(() => window.__bw?.game?.mode === 'title', 'the title screen');
  const r = await page.eval(() => {
    const q = __bw.quality, real = q.watch, feed = (dt, sec) => { for (let t = 0; t < sec; t += dt) real.call(q, dt); return q.index; }; q.watch = () => {}; q.set('auto');
    const out = { start: q.index }; out.slow = feed(.03, 14); out.recovered = feed(1 / 60, 240); out.again = feed(.03, 8); const low = out.again; out.held = feed(1 / 60, 30) - low; q.set('low'); out.fixed = feed(1 / 60, 100); q.watch = real; return out;
  });
  console.log(JSON.stringify(r)); assert.equal(r.start, 5); assert.ok(r.slow <= 2, 'steps down when slow'); assert.ok(r.recovered >= 4, 'climbs back after a slow spell'); assert.ok(r.again < r.recovered); assert.ok(r.held <= 1, 'does not bounce straight back'); assert.equal(r.fixed, 0, 'a chosen level is left alone');
};
