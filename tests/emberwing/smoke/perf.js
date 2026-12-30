// Frame cost and world agreement: node tests/breakwater/smoke.mjs perf --game=emberwing --size=1920x1080 [--query=debug&scale=.74]
export default async ({ page, assert, opt }) => {
  await page.until(() => window.__ew?.mode === 'title', 'the title screen', 50000);
  // The card and the processor must agree about the ground.
  const worst = await page.eval(() => { let m = 0; for (const k of [0, 1]) for (let i = 0; i < 60; i++) { const p = __ew.terrain.probe(k, (i * 397) % 1024, (i * 631) % 1024); m = Math.max(m, Math.abs(p.h - __ew.terrainHeight(p.x, p.z))); } return m; });
  console.log('worst height difference, m:', worst.toFixed(3)); assert.ok(worst < 1.2, `${worst}`);
  if (opt.nosound) await page.eval(() => { delete window.AudioContext; delete window.webkitAudioContext; window.AudioContext = undefined; });      // --nosound=1: to see what sound costs
  await page.eval(() => { __ew.act.start(); __ew.auto = true; });
  if (opt.fire) { await page.eval(() => { __ew.force.fire = true; }); await page.eval(() => { const e = __ew; for (let i = 1; i < 6000; i++) { const x = e.s.pos[0] + Math.cos(i) * i * 6, z = e.s.pos[2] + Math.sin(i) * i * 6; if ([0, 150, 300, 500, 700].every(d => { const h = e.terrainHeight(x, z - d); return h > 40 && h < 260; })) { e.jump(x, e.terrainHeight(x, z) + 60, z, 0); break; } }
    window.burning = []; setInterval(() => { const p = e.s.pos, v = e.s.vel; for (const t of [3, 5, 7, 9]) e.wildfire.blaze(p[0] + v[0] * t, p[2] + v[2] * t, 26); burning.push(e.wildfire.alive); }, 700); }); await page.sleep(5000); console.log('alight', await page.eval(() => __ew.wildfire.alive), 'rivals', await page.eval(() => __ew.hunt.rivals.filter(r => r.state === 'alive').length)); }      // --fire=1: the hunt at full tilt
  await page.sleep(1500);
  const r = await page.eval(s => new Promise(done => { const t = []; let l = performance.now(), e = l + s * 1000; const f = n => { t.push(n - l); l = n; if (n < e) requestAnimationFrame(f); else { t.sort((a, b) => a - b); done({ mean: t.reduce((a, b) => a + b) / t.length, median: t[t.length >> 1], p95: t[t.length * .95 | 0], worst: t.at(-1), step: __ew.q, width: __ew.post.w, tris: __ew.renderer.info.render.triangles }); } }; requestAnimationFrame(f); }), Number(opt.secs) || 12);
  console.log(JSON.stringify(r));
  if (opt.fire) console.log('cells alight while measuring', await page.eval(() => burning.join(' ')));
  // Cost of each part: draw the same picture with parts removed and wait for the card each time.
  if (opt.parts) console.log(JSON.stringify(await page.eval(() => {
    const e = __ew, gl = e.renderer.getContext(), px = new Uint8Array(4); e.hold = true; const cost = () => { const t = performance.now(); for (let i = 0; i < 12; i++) { e.picture(.016); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); } return +((performance.now() - t) / 12).toFixed(1); };
    cost(); const o = { all: cost() }, off = (n, a, b) => { a(); o['no ' + n] = cost(); b(); }; const st = e.sky.march.uniforms.uSteps; off('clouds', () => { st.value = 0; }, () => { st.value = 64; }); off('water', () => { e.water.visible = false; }, () => { e.water.visible = true; });
    const sel = e.forest.select; off('forest', () => { e.forest.mesh.material.visible = false; }, () => { e.forest.mesh.material.visible = true; }); off('terrain', () => { e.terrain.mesh.visible = false; }, () => { e.terrain.mesh.visible = true; }); off('dragon', () => { e.dragon.root.visible = false; }, () => { e.dragon.root.visible = true; }); const t = performance.now(); for (let i = 0; i < 60; i++) e.advance(.016); o.cpuStep = +((performance.now() - t) / 60).toFixed(2); e.hold = false; return o;
  })));
  console.log('gpu', await page.eval(() => { const g = __ew.renderer.getContext(), x = g.getExtension('WEBGL_debug_renderer_info'); return g.getParameter(x.UNMASKED_RENDERER_WEBGL); }));
};
