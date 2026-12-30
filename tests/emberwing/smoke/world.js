// The card and the processor must agree about the ground, on every map level, at the start and after flying.
export default async ({ page, assert }) => {
  await page.until(() => window.__ew?.mode === 'title', 'the title screen', 50000); await page.eval(() => { __ew.easy = true; });
  const check = () => page.eval(() => __ew.terrain.levels.map(l => { const d = []; for (let i = 0; i < 60; i++) { const p = __ew.terrain.probe(l.k, (i * 397) % 1024, (i * 631) % 1024); d.push(Math.abs(p.h - __ew.terrainHeight(p.x, p.z))); } d.sort((a, b) => a - b); return { k: l.k, median: +d[30].toFixed(2), max: +d[59].toFixed(2), off: [l.cx - __ew.s.pos[0], l.cz - __ew.s.pos[2]].map(v => Math.round(v / 2 ** l.k)), layer: l.layer }; }));
  for (const when of ['start', 'later']) { const r = await check(); console.log(when, JSON.stringify(r)); for (const l of r) { assert.ok(l.median < 1 + 2 ** l.k * .5, `level ${l.k} median ${l.median}`); assert.ok(Math.max(...l.off.map(Math.abs)) < 60, `level ${l.k} off centre`); } if (when === 'start') { await page.eval(() => { __ew.act.start(); __ew.auto = true; __ew.force.sprint = true; }); await page.sleep(6000); } }
};
