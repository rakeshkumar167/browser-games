// Graphics-card time of every pass, by timer query, calm and in a crowded fight: smoke.mjs passes --game=emberwing "--query=debug&scale=1" --size=1440x810
export default async ({ page }) => {
  await page.until(() => window.__ew?.mode === 'title', 'the title screen', 50000);
  const r = await page.eval(async () => {
    const e = __ew, R = e.renderer, gl = R.getContext(), X = gl.getExtension('EXT_disjoint_timer_query_webgl2'), raw = R.render.bind(R), out = {}; let log = null; e.act.start(); e.hold = true; e.auto = true; e.day = .36; e.hunt.hostile = false;
    const ids = new Map(), name = (s, c) => { const t = R.getRenderTarget(), w = t ? `${t.width}x${t.height}` : 'screen'; if (s === e.dragon.scene) return 'DRAGON SCENE ' + w; if (s.isMesh) { const f = s.material.fragmentShader || ''; let id = ids.get(s.material); if (!id) ids.set(s.material, id = ids.size + 1); const k = /uKeep/.test(f) ? 'taa' : /uGlow/.test(f) ? 'print' : /uK;.*uC;|uSunH.*for \(int i=0;i<34/s.test(f) || /i<34/.test(f) ? 'sunmap' : /uMap/.test(f) ? 'normalmap' : /terrain\(uO/.test(f) ? 'heightmap' : /uFirst/.test(f) ? 'bloom down' : /uSteps/.test(f) ? 'clouds' : /uCloud;/.test(f) && /uLow/.test(f) ? 'compose' : 'pass' + id; return k + (k.startsWith('bloom') || k.startsWith('pass') ? '' : ' ' + w); } return `scene(${s.children.length}) ${w}`; };
    R.render = (s, c) => { if (!log) return raw(s, c); const q = gl.createQuery(); gl.beginQuery(X.TIME_ELAPSED_EXT, q); raw(s, c); gl.endQuery(X.TIME_ELAPSED_EXT); log.push([name(s, c), q]); };
    const wait = q => new Promise(d => { const f = () => gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE) ? d(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6) : setTimeout(f, 2); f(); });
    const run = async (label, before) => { const sum = {}; const N = 32; for (let i = 0; i < N; i++) { e.advance(1 / 60); before?.(); log = []; e.picture(1 / 60); const l = log; log = null; gl.flush(); for (const [n, q] of l) { sum[n] = (sum[n] || 0) + await wait(q); gl.deleteQuery(q); } } const v = Object.entries(sum).map(([n, x]) => [n, +(x / N).toFixed(2)]).sort((a, b) => b[1] - a[1]); out[label] = { total: +v.reduce((a, x) => a + x[1], 0).toFixed(1), top: v.slice(0, 16) }; };
    for (let i = 0; i < 300; i++) { e.advance(1 / 60); if (i % 10 === 0) e.picture(1 / 60); }
    await run('calm'); 
    await run('five rivals', () => e.hunt.rivals.forEach((r, i) => { if (r.state !== 'alive') return; const s = e.s; r.s.pos = [(s.pos[0] + s.vel[0] / s.speed * 60 + (i - 2) * 14) / r.k, (s.pos[1] + 4) / r.k, (s.pos[2] + s.vel[2] / s.speed * 60) / r.k]; }));
    e.force.fire = true; for (let i = 0; i < 400; i++) { e.s.pos[1] = Math.max(20, e.terrainHeight(e.s.pos[0], e.s.pos[2]) + 25); e.advance(1 / 60); if (i % 20 === 0) e.picture(1 / 60); } await run('fire near ground'); return out; });
  for (const [k, v] of Object.entries(r)) { console.log(`${k}: ${v.total} ms`); for (const [n, x] of v.top) console.log('   ', String(x).padStart(6), n); }
};
