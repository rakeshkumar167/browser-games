export default async ({ page, assert }) => {
  await page.until(() => window.__bw?.game?.mode === 'title', 'the title screen');
  await page.eval(() => {      // a tour: jump along one long run, invincible, on autopilot
    const { game, BW } = __bw; game.start(11); const r = game.run; BW.damage = () => {};
    __bw.input.read = () => { const s = r.s + 20, p = r.route.place(s, r.route.pathAt(s)), a = BW.attitude(r.craft).heading, d = Math.atan2(p.x - r.craft.pos.x, -(p.z - r.craft.pos.z)) - a; return { throttle: 1, brake: 0, steer: BW.clamp(Math.atan2(Math.sin(d), Math.cos(d)) * 2, -1, 1), lean: 0 }; };
    window.jump = s => { for (let q = r.s; q < s; q += 200) r.route.ensure(q); r.route.ensure(s); r.s = s; r.field.job = null; r.field.recentre(s, true); r.righten(r.craft, s, r.route.pathAt(s)); r.rivals.length = 0; __bw.snapCamera(); };
    window.stats = () => ({ calls: __bw.renderer.info.render.calls, tris: __bw.renderer.info.render.triangles, geos: __bw.renderer.info.memory.geometries, tex: __bw.renderer.info.memory.textures });
  });
  const seen = {}; let at2 = 0;
  for (let i = 0; i < 14; i++) {
    const s = i * 1200 + 420; const zone = await page.eval(s => { jump(s); return __bw.game.run.route.at(s).zone; }, s); await page.sleep(1600);
    const st = await page.eval(() => stats()); if (i === 2) at2 = st.geos; if (i === 13) { console.log('geometries', at2, '->', st.geos); assert.ok(st.geos <= at2 * 1.35 + 10, `geometries grew ${at2} -> ${st.geos}`); }
    const dark = await page.eval(() => {   // share of pure black pixels in the lower half: broken water shading
      const { renderer, scene, camera } = __bw, gl = renderer.getContext(), c = document.getElementById('view'); renderer.render(scene, camera);
      const w = c.width, h = c.height >> 1, d = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, d); let n = 0; for (let i = 0; i < d.length; i += 4) n += d[i] + d[i + 1] + d[i + 2] === 0; return n / (w * h);
    });
    assert.ok(dark < .01, `${zone}: ${(dark * 100).toFixed(1)}% of the water is black`);
    assert.ok(st.calls <= 250, `${zone}: ${st.calls} draw calls`);
    if (!seen[zone]) { seen[zone] = 1; console.log(zone, JSON.stringify(st)); await page.shot(zone); if (zone === 'canyon') { await page.eval(() => { const d = __bw.game.run.route.drops[0]; jump(d.s - 45); }); await page.sleep(1000); await page.shot('waterfall'); } }
  }
  assert.deepEqual(Object.keys(seen).sort(), ['canyon', 'city', 'ocean', 'port']);
  assert.ok(await page.eval(() => __bw.scenery.chunks.size <= 14 && __bw.scenery.chunks.size >= 9), 'scenery follows the route');
};
