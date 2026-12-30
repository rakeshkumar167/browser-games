// Pictures for judging the look: node tests/breakwater/smoke.mjs look --game=emberwing [--only=title,chase]
export default async ({ page, opt }) => {
  await page.until(() => window.__ew?.mode === 'title', 'the title screen', 50000); await page.eval(() => { __ew.easy = true; });
  const fly = () => page.eval(() => { if (__ew.mode === 'title') __ew.act.start(); __ew.auto = true; document.body.classList.add('bare'); });
  /** Finds a place whose height is in range, and flies low over it. */
  const over = (lo, hi, up) => page.eval((lo, hi, up) => { const e = __ew; for (let i = 0; i < 4000; i++) { const x = e.s.pos[0] + Math.cos(i) * i * 6, z = e.s.pos[2] + Math.sin(i) * i * 6, h = e.terrainHeight(x, z); if (h > lo && h < hi && Math.abs(e.terrainHeight(x + 60, z) - h) < 25) { e.jump(x, h + up, z, i); return h; } } }, lo, hi, up);
  const S = {
    async title() { await page.sleep(1500); await page.shot('title'); },
    async chase() { await page.eval(() => { __ew.act.start(); __ew.auto = true; }); await page.sleep(2500); await page.shot('chase'); },
    async land() { await fly(); await page.eval(() => { __ew.eye.set(0); __ew.day = .37; }); for (const [n, lo, hi, up] of [['forest', 60, 220, 45], ['ridge', 750, 1100, 90], ['slope', 350, 600, 140]]) { await over(lo, hi, up); await page.sleep(1600); await page.shot(n); } },
    async film() { await fly(); for (const i of [0, 2, 3, 4, 5, 6]) { await page.eval(i => __ew.eye.setShot(i), i); await page.sleep(1500); await page.shot('film' + i); } await page.eval(() => __ew.eye.set(0)); },
    async light() { await fly(); for (const d of [.26, .38, .5, .72, .745, .95]) { await page.eval(d => { __ew.day = d; }, d); await page.sleep(1800); await page.shot('day' + d); } },
    async fire() { await fly(); await page.eval(() => { __ew.day = .74; __ew.force.fire = true; __ew.eye.setShot(4); }); await page.sleep(1500); await page.shot('fire'); await page.eval(() => { __ew.force.fire = false; __ew.eye.set(0); }); },
    async high() { await fly(); await page.eval(() => { __ew.day = .33; __ew.jump(__ew.s.pos[0], 2750, __ew.s.pos[2]); __ew.force.pitch = .1; }); await page.sleep(2200); await page.shot('high'); await page.eval(() => { delete __ew.force.pitch; }); },
  };
  for (const k of (opt.only || Object.keys(S).join()).split(',')) await S[k]();
};
