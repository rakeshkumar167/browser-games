// What one picture costs the graphics card in different moments: smoke.mjs cost --game=emberwing "--query=debug&scale=1" --size=1600x900
export default async ({ page }) => {
  await page.until(() => window.__ew?.mode === 'title', 'the title screen', 50000);
  const r = await page.eval(() => {
    const e = __ew, gl = e.renderer.getContext(), px = new Uint8Array(4), o = {}, fence = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); e.act.start(); e.hold = true; e.auto = true; e.day = .36; e.hunt.hostile = false;
    const run = n => { for (let i = 0; i < n; i++) { e.advance(1 / 60); if (i % 10 === 0) e.picture(1 / 60); } }, cost = name => { for (let i = 0; i < 4; i++) { e.picture(1 / 60); } fence(); const t = []; for (let i = 0; i < 14; i++) { const a = performance.now(); e.advance(1 / 60); e.picture(1 / 60); fence(); t.push(performance.now() - a); } t.sort((a, b) => a - b); o[name] = +t[7].toFixed(1); };
    const X = e.s.pos[0], Z = e.s.pos[2]; e.jump(X, 300, Z, 0); run(60); cost('level');
    for (const [n, p, k] of [['up', 1, 110], ['down', -1, 110]]) { e.jump(X, 900, Z, 0); e.auto = false; e.force.pitch = p; run(k); delete e.force.pitch; cost('look ' + n); } e.auto = true; e.jump(X, 300, Z, 0); run(30);
    const near = d => e.hunt.rivals.forEach((r, i) => { if (r.state !== 'alive') return; const s = e.s; r.s.pos = [(s.pos[0] + s.vel[0] / s.speed * d + (i - 2) * 14) / r.k, (s.pos[1] + 4) / r.k, (s.pos[2] + s.vel[2] / s.speed * d) / r.k]; }); run(500); e.jump(X, 300, Z, 0); near(60); cost('5 rivals close');
    if (e.life) { for (const r of e.hunt.rivals) r.state = 'gone', r.wait = 1e6; e.jump(X, 300, Z, 0); e.life.health = 12; run(90); e.life.health = 12; cost('badly hurt'); e.life.health = 100; run(200); }
    e.force.fire = true; run(60); cost('breathing fire'); e.force.fire = false; run(100); e.effects.burst(e.s.pos.map((x, i) => x + e.s.vel[i] * .1), 1, e.s.vel); run(8); cost('explosion on you'); return o; });
  console.log(JSON.stringify(r));
};
