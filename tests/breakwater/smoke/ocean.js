export default async ({ page, assert }) => {
  await page.until(() => window.__bw && __bw.ocean && __bw.ocean.frames > 5, 'the ocean to render');
  const probe = () => {
    const { ocean, field, route } = __bw.world(), pts = [];
    for (let i = 0; i < 20; i++) pts.push(route.place(120 + i * 14, (i * 7) % 40 - 20));
    const gpu = ocean.readHeights(pts);
    return pts.map((p, i) => [gpu[i], field.height(p.x, p.z)]);
  };
  for (const [g, c] of await page.eval(probe)) assert.ok(Math.abs(g - c) < .05, `drawn ${g} m, physics ${c} m`);
  const drift = await page.eval(() => {
    const w = __bw.world(), p = w.route.place(200, 5), a = w.field.height(p.x, p.z), g = w.ocean.readHeights([p])[0];
    __bw.shiftWorld(0, 9000);
    const q = { x: p.x, z: p.z + 9000 };
    return [w.field.height(q.x, q.z) - a, w.ocean.readHeights([q])[0] - g];
  });
  for (const d of drift) assert.ok(Math.abs(d) < .02, `world shift moved the sea by ${d} m`);
  for (const [name, tod, wind] of [['calm', .5, 6], ['sunset', .72, 10], ['storm', .6, 18], ['night', .95, 9]]) {
    await page.eval((t, w) => __bw.demo(t, w), tod, wind); await page.sleep(2500); await page.shot(name);
  }
};
