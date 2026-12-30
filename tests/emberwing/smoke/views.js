// The same views every time, for comparing the look before and after a change: smoke.mjs views --game=emberwing "--query=debug&scale=1" --size=1440x900 [--only=noon,night]
export default async ({ page, assert, opt }) => {
  await page.until(() => window.__ew?.mode === 'title', 'the title screen', 50000);
  await page.eval(() => { const e = __ew; e.easy = true; e.act.start(); e.hold = true; e.auto = true; document.body.classList.add('bare'); });
  /** Looks for land of a height, always from the same point, and settles the picture there. */
  const at = (day, lo, hi, up, skip) => page.eval((day, lo, hi, up, skip) => { const e = __ew; for (let i = 1; i < 20000; i++) { const x = 9000 + Math.cos(i) * i * 5, z = -4000 + Math.sin(i) * i * 5, h = e.terrainHeight(x, z); if (h < lo || h > hi || skip-- > 0) continue;
    let best = 0, top = -1; for (let a = 0; a < 12; a++) { let q = 0; for (const d of [1200, 2200, 3500]) q += Math.max(0, e.terrainHeight(x + Math.sin(a * .5236) * d, z - Math.cos(a * .5236) * d)); if (q > top && e.terrainHeight(x + Math.sin(a * .5236) * 250, z - Math.cos(a * .5236) * 250) < h + up - 30) { top = q; best = a * .5236; } }
    e.day = day; e.cover = .42; e.mist = .00006; e.jump(x, Math.max(h, 0) + up, z, -best); for (const r of e.hunt.rivals) { r.state = 'gone'; r.wait = 99; } for (let k = 0; k < 70; k++) { e.force.pitch = .04; e.force.roll = 0; e.advance(1 / 60); e.picture(1 / 60); } e.post.expose.uniforms.uK.value = 1; for (let k = 0; k < 12; k++) e.picture(1 / 60); return [Math.round(x), Math.round(z), Math.round(h)]; } return null; }, day, lo, hi, up, skip);
  for (const [n, ...v] of [['morning', .33, -20, 10, 160, 0], ['noon', .47, 300, 500, 160, 3], ['peaks', .40, 700, 1000, 220, 5], ['forest', .38, 80, 200, 90, 8], ['evening', .715, 100, 300, 220, 2], ['night', .95, 100, 300, 200, 2]].filter(v => !opt.only || opt.only.split(',').includes(v[0]))) { const p = await at(...v); assert.ok(p, n); console.log(n, p.join()); await page.shot(n); }
};
