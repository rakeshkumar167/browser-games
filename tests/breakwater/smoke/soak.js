// Ten minutes on autopilot: node tests/breakwater/smoke.mjs soak --headed --timeout=700
export default async ({ page, assert, opt }) => {
  const mins = Number(opt.mins) || 10; await page.until(() => window.__bw?.game?.mode === 'title', 'the title screen');
  await page.eval(() => {
    const { game, BW } = __bw; game.start(21); const r = game.run, dmg = BW.damage; BW.damage = (run, t, ...a) => { if (t !== 'player') dmg(run, t, ...a); }; window.shifts = 0; const ev = game.event.bind(game); game.event = e => { if (e.type === 'shift') shifts++; ev(e); };
    let n = 0; __bw.input.read = () => { const s = r.s + 18, p = r.route.place(s, r.route.pathAt(s)), a = BW.attitude(r.craft).heading, d = Math.atan2(p.x - r.craft.pos.x, -(p.z - r.craft.pos.z)) - a; n++; r.craft.health = 100; return { throttle: 1, brake: 0, steer: BW.clamp(Math.atan2(Math.sin(d), Math.cos(d)) * 2, -1, 1), lean: 0, boost: n % 600 < 90, fire: n % 200 < 60, rocket: n % 900 === 5, mine: n % 1300 === 9, kick: 0, shield: n % 1000 === 0 }; };
    window.ft = []; let last = 0; const f = t => { if (last) ft.push(t - last); last = t; requestAnimationFrame(f); }; requestAnimationFrame(f);
  });
  const log = [];
  for (let m = 1; m <= mins; m++) {
    await page.sleep(60000);
    const s = await page.eval(() => { const t = ft.sort((a, b) => a - b), i = __bw.renderer.info.memory, r = __bw.game.run; const o = { median: +t[t.length >> 1].toFixed(1), p95: +t[t.length * .95 | 0].toFixed(1), geos: i.geometries, tex: i.textures, heap: Math.round((performance.memory?.usedJSHeapSize || 0) / 1e6), km: +(r.distance / 1000).toFixed(1), shifts, q: __bw.quality.index, mode: __bw.game.mode, weather: BW.atmosphere(r.t, r.seed).weather, zone: r.route.at(r.s).zone }; ft.length = 0; return o; });
    console.log(m, JSON.stringify(s)); log.push(s); assert.equal(s.mode, 'riding'); if (m === mins || m === 5) await page.shot(`min${m}`);
  }
  const a = log[1], b = log[log.length - 1]; assert.ok(b.median <= a.median * 1.15 + .5, `frame time ${a.median} -> ${b.median}`);
  assert.ok(b.geos <= a.geos * 1.35 + 10, `geometries ${a.geos} -> ${b.geos}`); assert.ok(b.tex <= a.tex * 1.2 + 2, `textures ${a.tex} -> ${b.tex}`); if (mins >= 10) assert.ok(b.shifts >= 1, 'the world shifted at least once');
};
