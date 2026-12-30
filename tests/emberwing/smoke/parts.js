// Graphics-card time of each part, from drawing with parts removed: smoke.mjs parts --game=emberwing "--query=debug&scale=1" --size=1672x917
export default async ({ page }) => {
  await page.until(() => window.__ew?.mode === 'title', 'the title screen', 50000);
  console.log(JSON.stringify(await page.eval(() => { const e = __ew, gl = e.renderer.getContext(), px = new Uint8Array(4); e.act.start(); e.hold = true; e.auto = true; e.day = .36; e.hunt.hostile = false; for (let i = 0; i < 400; i++) e.advance(1 / 60);
    const near = () => e.hunt.rivals.forEach((r, i) => { if (r.state !== 'alive') return; const s = e.s; r.s.pos = [(s.pos[0] + s.vel[0] / s.speed * 60 + (i - 2) * 14) / r.k, (s.pos[1] + 4) / r.k, (s.pos[2] + s.vel[2] / s.speed * 60) / r.k]; r.pos = r.s.pos.map(x => x * r.k); });
    const fence = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px), cost = () => { const t = []; for (let i = 0; i < 3; i++) e.picture(.016); fence(); for (let i = 0; i < 10; i++) { const a = performance.now(); e.picture(.016); fence(); t.push(performance.now() - a); } return t.sort((a, b) => a - b)[4]; };
    const st = e.sky.march.uniforms.uSteps, hide = (o, k = 'visible') => [() => { o[k] = false; }, () => { o[k] = true; }], P = { clouds: [() => { st.value = 0; }, () => { st.value = S0; }], water: hide(e.water), forest: hide(e.forest.mesh.material), terrain: hide(e.terrain.mesh), dragon: hide(e.dragon.root) }, S0 = st.value, sums = {}, base = []; let size; const ex = { timer: !!gl.getExtension('EXT_disjoint_timer_query_webgl2'), steps: S0 };
    for (let k = 0; k < 3; k++) { base.push(cost()); for (const [n, [a, b]] of Object.entries(P)) { a(); (sums[n] ||= []).push(cost()); b(); } near(); (sums['WITH 5 rivals'] ||= []).push(cost()); for (const r of e.hunt.rivals) r.pos[1] = 99999; }
    const med = a => a.sort((x, y) => x - y)[a.length >> 1], all = med(base), o = { ...ex, all: +all.toFixed(1), size: [e.post.w, e.post.h] }; for (const [n, v] of Object.entries(sums)) o[n] = +(all - med(v)).toFixed(1); return o; })));
  // how the picture size behaves in real play, one line per change
};
