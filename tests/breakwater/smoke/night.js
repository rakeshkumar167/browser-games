// Night must stay readable: measures how bright the water ahead of the rider looks
export default async ({ page, assert }) => {
  await page.until(() => window.__bw?.game?.mode === 'title', 'the title screen');
  await page.eval(() => {
    const { game, BW } = __bw; game.start(11); const r = game.run; BW.damage = () => {};
    __bw.input.read = () => { const s = r.s + 20, p = r.route.place(s, r.route.pathAt(s)), a = BW.attitude(r.craft).heading, d = Math.atan2(p.x - r.craft.pos.x, -(p.z - r.craft.pos.z)) - a; return { throttle: 1, brake: 0, steer: BW.clamp(Math.atan2(Math.sin(d), Math.cos(d)) * 2, -1, 1), lean: 0 }; };
    window.jump = s => { for (let q = r.s; q < s; q += 200) r.route.ensure(q); r.s = s; r.field.job = null; r.field.recentre(s, true); r.righten(r.craft, s, r.route.pathAt(s)); __bw.snapCamera(); };
    // median brightness (0-255) of the band of water between the horizon and the rider
    window.luma = () => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => {
      const c = document.createElement('canvas'); c.width = 160; c.height = 90; const g = c.getContext('2d'); __bw.renderer.render(__bw.scene, __bw.camera); g.drawImage(__bw.renderer.domElement, 0, 0, 160, 90);
      const d = g.getImageData(0, 42, 160, 24).data, v = []; for (let i = 0; i < d.length; i += 4) v.push(.2126 * d[i] + .7152 * d[i + 1] + .0722 * d[i + 2]); v.sort((a, b) => a - b); done([v[v.length >> 2], v[v.length >> 1]]);
    })));
  });
  const out = {};
  for (const [name, tod, type, s] of [['day', .5, 'clear', 700], ['open', .95, 'clear', 700], ['city', .95, 'clear', 1500], ['storm', .95, 'storm', 1000]]) {
    await page.eval((tod, type, s) => { window.undo?.(); window.undo = __bw.demoWeather(tod, type); jump(s); }, tod, type, s); await page.sleep(1700); out[name] = (await page.eval(() => luma())).map(Math.round); await page.shot(name);
  }
  console.log('luma', JSON.stringify(out));
  for (const [k, min] of [['open', 34], ['city', 34], ['storm', 26]]) { assert.ok(out[k][1] >= min, `${k}: water ahead is too dark, ${out[k][1]}`); assert.ok(out[k][1] < out.day[1] * .65, `${k}: no longer looks like night, ${out[k][1]}`); }
};
