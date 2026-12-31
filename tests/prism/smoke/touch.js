// On a phone: a finger turns and slides pieces, a second finger zooms and never counts as a move. Run with --query=debug.
export default async ({ page, assert }) => {
  await page.size(390, 844, true); await page.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 2 }); await page.until(() => window.__prism?.mode === 'title', 'the title', 60000);
  const touch = (type, ...pts) => page.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) }), open = async i => { await page.eval(i => { __prism.open(i); __prism.camera.snap(); }, i); await page.sleep(700); };
  const spot = (x, z, y = 0) => page.eval((x, z, y) => { const v = __prism.pieces.root.position.clone().set(x - 5, y, z - 3).project(__prism.camera.cam); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; }, x, z, y), st = () => page.eval(() => ({ s: __prism.play.state, m: __prism.play.moves, zoom: __prism.camera.to.zoom }));
  const swipe = async (a, b) => { await touch('touchStart', a); for (let i = 1; i <= 10; i++) await touch('touchMove', [a[0] + (b[0] - a[0]) * i / 10, a[1] + (b[1] - a[1]) * i / 10]); await touch('touchEnd'); };
  await open(3); await swipe(await spot(8, 6, .9), await spot(8, 0)); assert.equal((await st()).s[4].s, 1, 'a finger slides'); await open(1); const m = await spot(6, 5, .9); await swipe(m, [m[0] - 52, m[1]]); let q = await st(); assert.equal(q.s[1].a, 3, 'a sideways swipe turns'); assert.equal(q.m, 1);
  await open(2); await touch('touchStart', [150, 400]); await touch('touchStart', [150, 400], [240, 400]); for (let i = 1; i < 8; i++) await touch('touchMove', [150 - i * 8, 400], [240 + i * 8, 400]); await touch('touchEnd'); q = await st(); assert.ok(q.zoom < .9, 'pinching zooms'); assert.equal(q.m, 0);
};
