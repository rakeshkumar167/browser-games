// What the landscape pass is made of, and what drawing near things first saves: smoke.mjs ground --game=emberwing "--query=debug&scale=1" --size=1600x900
export default async ({ page }) => {
  await page.until(() => window.__ew?.mode === 'title', 'the title screen', 50000);
  const r = await page.eval(async () => {
    const e = __ew, R = e.renderer, gl = R.getContext(), X = gl.getExtension('EXT_disjoint_timer_query_webgl2'), raw = R.render.bind(R); let log = null, world = null; e.act.start(); e.hold = true; e.auto = true; e.day = .36; e.hunt.hostile = false;
    R.render = (s, c) => { if (!s.isMesh && s !== e.dragon.scene) world = s; if (!log || s !== world) return raw(s, c); const q = gl.createQuery(); gl.beginQuery(X.TIME_ELAPSED_EXT, q); raw(s, c); gl.endQuery(X.TIME_ELAPSED_EXT); log.push(q); };
    const wait = q => new Promise(d => { const f = () => gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE) ? d(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6) : setTimeout(f, 2); f(); });
    const cost = async () => { const t = []; for (let i = 0; i < 9; i++) { log = []; e.picture(.0001); const l = log; log = null; gl.flush(); t.push(await wait(l[0])); } return +t.sort((a, b) => a - b)[4].toFixed(2); };
    const T = e.terrain.mesh, F = e.forest.mesh, W = e.water.mesh || e.water, node = T.geometry.attributes.aNode, sel = e.terrain.select, out = [];
    const sorted = (c, o) => { const n = sel(c, o), a = node.array, l = []; for (let i = 0; i < n; i++) l.push([...a.slice(i * 4, i * 4 + 4)]); const d = q => Math.hypot(Math.max(q[0] - c.position.x, 0, c.position.x - q[0] - q[2]), Math.max(q[1] - c.position.z, 0, c.position.z - q[1] - q[2])); l.sort((p, q) => d(p) - d(q)); l.forEach((q, i) => a.set(q, i * 4)); node.needsUpdate = true; return n; };
    const kids = world => world.children.map(c => `${c.type}:${c.renderOrder}:${c.visible}`);
    for (let p = 0; p < 4; p++) { for (let i = 0; i < 420; i++) { e.advance(1 / 60); if (i % 10 === 0) e.picture(1 / 60); } const o = { y: Math.round(e.s.pos[1]), tiles: T.geometry.instanceCount, all: await cost() };
      const order = T.renderOrder; e.terrain.select = sorted; o.nearFirst = await cost(); e.terrain.select = sel; o.again = await cost();
      for (const [n, m] of [['terrain', T], ['forest', F], ['water', W]]) { m.visible = false; o['no ' + n] = await cost(); m.visible = true; }
      T.renderOrder = order; out.push(o); }
    return { out, kids: kids(world), sort: R.sortObjects }; });
  for (const o of r.out) console.log(JSON.stringify(o)); console.log(JSON.stringify(r.kids), r.sort);
};
