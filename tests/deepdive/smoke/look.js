// Pictures of every region and creature: smoke.mjs look --game=deepdive "--query=debug&scale=1" --timeout=180
export default async ({ page, opt }) => {
  await page.until(() => window.__dd?.mode === 'title', 'the title screen', 60000); await page.sleep(1500); await page.shot('title');
  const only = opt.only?.split(',').map(Number); await page.eval(() => { __dd.hold = true; __dd.act.go(); });
  for (let z = 0; z < 8; z++) { if (only && !only.includes(z)) continue;
    await page.eval(z => { __dd.go(z); __dd.run.safeT = 1e9; __dd.step(40); }, z); await page.shot(`z${z}-start`);
    for (let i = 0; i < 3; i++) { await page.eval((z, i) => { const d = __dd, r = d.treasure.items.filter(t => t.kind === 'relic' && t.z === z)[i], p = r.pos; const a = .5; d.at(p.x + Math.sin(a) * 40, p.y + 9, p.z + Math.cos(a) * 40, a); d.step(12); }, z, i); await page.shot(`z${z}-relic${i}`); } }
  console.log(JSON.stringify(await page.eval(() => ({ calls: __dd.renderer.info.render.calls, tris: __dd.renderer.info.render.triangles }))));
};
