export default async ({ page, assert }) => {
  await page.until(() => window.__bw?.game?.mode === 'title', 'the title screen');
  await page.eval(() => {
    const { game, BW } = __bw; game.start(11); const r = game.run; BW.damage = () => {};
    __bw.input.read = () => { const s = r.s + 20, p = r.route.place(s, r.route.pathAt(s)), a = BW.attitude(r.craft).heading, d = Math.atan2(p.x - r.craft.pos.x, -(p.z - r.craft.pos.z)) - a; return { throttle: 1, brake: 0, steer: BW.clamp(Math.atan2(Math.sin(d), Math.cos(d)) * 2, -1, 1), lean: 0 }; };
    window.jump = s => { for (let q = r.s; q < s; q += 200) r.route.ensure(q); r.s = s; r.field.job = null; r.field.recentre(s, true); r.righten(r.craft, s, r.route.pathAt(s)); __bw.snapCamera(); };
  });
  for (const [name, tod, type, s] of [['sunset', .745, 'clear', 400], ['night', .95, 'clear', 700], ['fog', .4, 'fog', 900], ['storm', .6, 'storm', 1000], ['city-night', .95, 'clear', 1500]]) {
    await page.eval((tod, type, s) => { window.undo?.(); window.undo = __bw.demoWeather(tod, type); jump(s); if (type === 'storm') { const r = __bw.game.run; r.wind = 17; r.debugDistance = 9000; r.swell.setWind(17, __bw.BW.WIND_DIR); } }, tod, type, s);
    await page.sleep(1700); if (type === 'storm') await page.until(() => __bw.sky.flash > .5, 'a lightning flash').catch(() => {}); await page.shot(name);
  }
  assert.equal(await page.eval(() => __bw.game.mode), 'riding');
};
