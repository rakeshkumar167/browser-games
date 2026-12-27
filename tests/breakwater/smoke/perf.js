// Frame times in a real window: node tests/breakwater/smoke.mjs perf --headed --timeout=400 [--secs=60] [--levels=auto,high]
export default async ({ page, assert, opt }) => {
  await page.size(1920, 1080);
  await page.until(() => window.__bw?.game?.mode === 'title', 'the title screen');
  for (const level of (opt.levels || 'high,medium,low,auto').split(',')) {
    const r = await page.eval(async (level, secs, scene) => {
      const { game, quality, BW } = __bw; quality.set(level); game.start(5);
      if (scene) { __bw.demoWeather(.93, 'storm'); let seed = 1; for (; ; seed++) { const q = new BW.Route(seed); q.ensure(1500); if (q.at(1500).zone === 'city') break; } game.start(seed); const r = game.run; for (let s = 0; s < 1150; s += 200) r.route.ensure(s); r.s = 1150; r.field.recentre(1150, true); r.righten(r.craft, 1150, r.route.pathAt(1150)); r.debugDistance = 9000; r.wind = 16; __bw.snapCamera(); const dmg = BW.damage; BW.damage = (a, t, ...b) => { if (t !== 'player') dmg(a, t, ...b); }; }
      const read = __bw.input.read; __bw.input.read = () => { const r = game.run, h = r.route.at(r.s + 24), a = BW.attitude(r.craft).heading, d = Math.atan2(h.x - r.craft.pos.x, -(h.z - r.craft.pos.z)) - a; r.craft.health = 100; return { throttle: 1, brake: 0, steer: BW.clamp(Math.atan2(Math.sin(d), Math.cos(d)) * 2, -1, 1), lean: 0, boost: false, fire: !!scene, rocket: false, mine: false, shield: false, kick: 0 }; };
      const t = [], cpu = []; let last = 0; const end = performance.now() + secs * 1000, skip = performance.now() + 2500;
      await new Promise(done => { const f = now => { if (last && now > skip) t.push(now - last); last = now; now < end ? requestAnimationFrame(f) : done(); }; requestAnimationFrame(f); });
      __bw.input.read = read; t.sort((a, b) => a - b); const c = document.getElementById('view');
      return { level, settled: quality.index, px: c.width + 'x' + c.height, median: +t[t.length >> 1].toFixed(1), p95: +t[t.length * .95 | 0].toFixed(1), fps: Math.round(t.length / (t.reduce((a, b) => a + b, 0) / 1000)), mode: game.mode };
    }, level, Number(opt.secs) || 60, opt.busy || '');
    console.log(JSON.stringify(r)); assert.equal(r.mode, 'riding', 'window lost focus or the run ended');
    if (level === 'auto') assert.ok(r.median <= 17.2, `auto median ${r.median} ms`);
  }
};
