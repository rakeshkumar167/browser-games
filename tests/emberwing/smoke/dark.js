// Night: can the land and the other dragons be made out? smoke.mjs dark --game=emberwing "--query=debug&scale=.8"
export default async ({ page, assert }) => {
  await page.until(() => window.__ew?.mode === 'title', 'the title screen', 50000);  await page.sleep(1800);
  for (const day of [.79, .86, .97, .2]) { await page.eval(day => { const e = __ew; e.easy = true; if (e.mode === 'title') e.act.start(); e.auto = true; e.hold = true; e.day = day; e.jump(e.s.pos[0], 330, e.s.pos[2], 0); for (let i = 0; i < 90; i++) { e.advance(1 / 60); if (i === 60) e.hunt.rivals.forEach((r, k) => { if (r.state !== 'alive') return; const s = e.s; r.s.pos = [(s.pos[0] + s.vel[0] / s.speed * (70 + k * 45) + (k - 2) * 22) / r.k, (s.pos[1] + 6 - k * 9) / r.k, (s.pos[2] + s.vel[2] / s.speed * (70 + k * 45)) / r.k]; r.s.vel = s.vel.map(v => v / Math.sqrt(r.k)); r.s.q = s.q.slice(); }); if (i > 40) e.picture(1 / 60); } e.post.expose.uniforms.uK.value = 1; for (let i = 0; i < 12; i++) e.picture(1 / 60); }, day); await page.shot('d' + day); }
  assert.ok(true);
};
