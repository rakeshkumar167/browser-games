// Close pictures of birds, rivals and fires, for judging by eye: smoke.mjs sights --game=emberwing "--query=debug&scale=1" [--only=birds,rivals,fires,downed]
export default async ({ page, opt }) => {
  await page.until(() => window.__ew?.mode === 'title', 'the title screen', 50000); await page.eval(() => { __ew.easy = true; });
  await page.eval(() => {
    const e = __ew; e.act.start(); e.day = .37; e.auto = true; document.body.classList.add('bare'); e.hold = true;
    /** Draws a settled picture from a given place, looking at another. Both in world metres. */
    window.look = (from, to, fov = 45, still = 14) => { const c = e.eye.cam, u = e.eye.update; e.eye.update = (...a) => { u(...a); c.position.set(from[0] - e.origin.x, from[1], from[2] - e.origin.z); c.up.set(0, 1, 0); c.lookAt(to[0] - e.origin.x, to[1], to[2] - e.origin.z); c.fov = fov; c.updateProjectionMatrix(); c.updateMatrixWorld(); return false; }; for (let i = 0; i < still; i++) e.picture(i > 3 ? 1 / 60 : .5); e.eye.update = u; e.eye.cut(); };
    for (let i = 0; i < 60; i++) e.advance(1 / 60); e.picture(1 / 60);
  });
  const S = {
    async birds() { for (const k of [0, 1, 2, 3]) { await page.eval(k => { const b = __ew.birds.flocks.find(f => f.kind === k).own[1].p, d = [9, 9, 9, 7][k]; look([b[0] + d, b[1] + d * .35, b[2] + d * .5], b, 40); }, k); await page.shot('bird' + k); } },
    async rivals() { for (const t of [0, 1, 2, 3]) { await page.eval(t => { const e = __ew, r = e.hunt.rivals[t], K = [.42, .75, 1.15, 1.9][t]; for (let i = 0; i < 900 && r.state !== 'alive'; i++) e.advance(1 / 60); r.s.pos = r.pos.map(x => x / K); r.tier = t; r.k = K; r.coat = t % 2 ? .7 : .2; e.rivals.dress(r); for (let i = 0; i < 40; i++) e.advance(1 / 60); const h = Math.atan2(r.vel[0], -r.vel[2]) + .75, d = 17 * K; look([r.pos[0] + Math.sin(h) * d, r.pos[1] + d * .22, r.pos[2] - Math.cos(h) * d], r.pos); }, t); await page.shot('rival' + t); } },
    async downed() { await page.eval(() => { const e = __ew, r = e.hunt.rivals[1]; for (let i = 0; i < 900 && r.state !== 'alive'; i++) e.advance(1 / 60); e.hunt.damage(r, 99); e.effects.burst(r.pos, 2, r.vel); window.r1 = r; }); for (const n of [8, 50, 60]) { await page.eval(n => { const e = __ew, r = r1; for (let i = 0; i < n; i++) e.advance(1 / 60); const d = 30 * r.k + 8; look([r.pos[0] + d, r.pos[1] + d * .3, r.pos[2] + d * .6], r.pos, 45, 1); for (let i = 0; i < 6; i++) { e.advance(1 / 60); look([r.pos[0] + d, r.pos[1] + d * .3, r.pos[2] + d * .6], r.pos, 45, 1); } }, n); await page.shot('downed' + n); } },
    async fires() {
      const at = await page.eval(() => { const e = __ew; let best = null; for (let i = 1; i < 5000 && !best; i++) { const x = e.s.pos[0] + Math.cos(i) * i * 6, z = e.s.pos[2] + Math.sin(i) * i * 6, h = e.terrainHeight(x, z); if (h > 40 && h < 150 && [[70, 0], [-70, 0], [0, 70], [0, 140]].every(([a, b]) => Math.abs(e.terrainHeight(x + a, z + b) - h) < 22)) best = [x, h, z]; } e.jump(best[0], best[1] + 90, best[2] + 200, 0); e.wildfire.blaze(best[0], best[2], 34); return best; });
      for (const [n, s] of [['1', 1.5], ['2', 5], ['3', 9], ['4', 40]]) { await page.eval((at, s) => { const e = __ew; for (let i = 0; i < s * 60; i++) { e.wildfire.step(1 / 60, at); e.U.uTime.value += 1 / 60; } look([at[0] + 10, at[1] + 34, at[2] + 88], [at[0], at[1] + 4, at[2]]); }, at, s); await page.shot('fire' + n); }
      await page.eval(at => { const e = __ew; e.day = .76; e.wildfire.blaze(at[0], at[2], 34); for (let i = 0; i < 240; i++) e.wildfire.step(1 / 60, at); look([at[0] + 10, at[1] + 34, at[2] + 88], [at[0], at[1] + 4, at[2]]); }, at); await page.shot('fire5');
      await page.eval(() => { const e = __ew; e.day = .37; let p; for (let i = 1; i < 5000 && !p; i++) { const x = e.s.pos[0] + Math.cos(i) * i * 6, z = e.s.pos[2] + Math.sin(i) * i * 6; if (e.terrainHeight(x, z) < -15) p = [x, 0, z]; } e.jump(p[0], 60, p[2] + 90, 0); e.effects.splash(p, 1.7); for (let i = 0; i < 26; i++) e.effects.step(e.s, e.dragon, e.origin, {}, () => -20, 1 / 60); look([p[0], 12, p[2] + 32], [p[0], 5, p[2]], 45, 6); }); await page.shot('splash');
    },
  };
  for (const k of (opt.only || Object.keys(S).join()).split(',')) await S[k]();
};
