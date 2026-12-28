// Pictures for judging the look: node tests/breakwater/smoke.mjs look [--only=chase,blast]
export default async ({ page, opt }) => {
  await page.until(() => window.__bw?.game?.mode === 'title', 'the title screen');
  await page.eval(() => {
    const { game, BW } = __bw; window.ride = seed => {
      game.start(seed); const r = game.run; BW.damage = window.dmg ||= BW.damage; window.r = r;
      __bw.input.read = () => { const s = r.s + 20, p = r.route.place(s, r.route.pathAt(s)), a = BW.attitude(r.craft).heading, d = Math.atan2(p.x - r.craft.pos.x, -(p.z - r.craft.pos.z)) - a; r.craft.health = Math.max(r.craft.health, 70); return { throttle: 1, brake: 0, steer: BW.clamp(Math.atan2(Math.sin(d), Math.cos(d)) * 2 + (window.turn || 0), -1, 1), lean: 0, boost: !!window.fast, fire: !!window.guns }; };
      window.jump = s => { for (let q = r.s; q < s; q += 200) r.route.ensure(q); r.s = s; r.field.job = null; r.field.recentre(s, true); r.righten(r.craft, s, r.route.pathAt(s)); __bw.snapCamera(); };
    };
  });
  const sky = (tod, type = 'clear') => page.eval((tod, type) => { window.undo?.(); window.undo = __bw.demoWeather(tod, type); }, tod, type);
  const S = {
    async chase() { await sky(.42); await page.eval(() => { ride(11); jump(420); }); await page.sleep(2600); await page.shot('chase'); },
    async dusk() { await sky(.735); await page.eval(() => { ride(5); jump(300); fast = 1; r.craft.boost = 100; }); await page.sleep(2200); await page.shot('dusk'); await page.eval(() => { fast = 0; }); },
    async storm() { await sky(.55, 'storm'); await page.eval(() => { ride(11); r.wind = 17; r.debugDistance = 9000; r.swell.setWind(17, __bw.BW.WIND_DIR); jump(500); }); await page.sleep(2600); await page.shot('storm'); },
    async blast() { await sky(.45); await page.eval(() => { ride(7); }); await page.sleep(1600); await page.eval(() => { const v = r.addRival('racer', r.s + 16, r.lat + 4); setTimeout(() => dmg(r, v, 999, 'player'), 80); }); for (const [n, ms] of [['a', 190], ['b', 220], ['c', 650]]) { await page.sleep(ms); await page.shot('blast-' + n); } },
    async zones() { for (const z of ['port', 'canyon', 'city']) { await sky(z === 'port' ? .36 : .45); await page.eval(z => { ride(11); let q = 1200; r.route.ensure(q); while (r.route.at(q).zone !== z) r.route.ensure(q += 200); jump(q + 420); }, z); await page.sleep(2200); await page.shot(z); } },
    async turn() { await sky(.4); await page.eval(() => { ride(11); jump(420); }); await page.sleep(1700); await page.eval(() => { turn = 1; }); await page.sleep(800); await page.shot('turn'); await page.eval(() => { turn = 0; }); },
    async screens() { await sky(.42); await page.eval(() => __bw.game.title()); await page.sleep(1300); await page.shot('title'); await page.eval(() => { ride(11); }); await page.sleep(500); await page.shot('intro'); await page.sleep(500); await page.shot('intro2'); await page.eval(() => { jump(420); r.coins = 34; r.bonus.sunk = 1500; r.sunk = 6; }); await page.sleep(1500); await page.eval(() => { __bw.BW.damage = dmg; __bw.input.read = () => ({ throttle: 1, brake: 0, steer: 0, lean: 0 }); dmg(r, 'player', 9999, 'impact'); }); await page.sleep(1200); await page.shot('wreck'); await page.until(() => __bw.game.mode === 'results', 'results'); await page.sleep(2600); await page.shot('results'); },
    async air() { await sky(.42); await page.eval(() => { ride(11); jump(420); }); await page.sleep(1800); await page.eval(() => { r.craft.vel.y = 13; }); await page.sleep(1200); await page.shot('air'); },
    async model() { await sky(.42); await page.eval(() => { __bw.game.title(); }); await page.sleep(900); for (const [n, x, y, z, ty] of [['side', 3, 1.3, .3, .65], ['back', 1.3, 1.9, 2.7, .7], ['front', -1.9, 1.3, -2.6, .7], ['head', -.75, 1.45, -1.15, 1.2], ['hand', 1.0, 1.35, -.9, .95]]) { await page.eval((x, y, z, ty) => { const { camera, scene, game } = __bw; window.old ||= scene.onBeforeRender; scene.onBeforeRender = (a, b, c) => { if (c !== camera) return; const g = game.me.group; g.updateMatrixWorld(true); const v = new __bw.THREE.Vector3(x, y, z).applyMatrix4(g.matrixWorld), t = new __bw.THREE.Vector3(0, ty, ty > .9 ? -.1 : .1).applyMatrix4(g.matrixWorld); camera.clearViewOffset(); camera.position.copy(v); camera.lookAt(t); camera.fov = 38; camera.updateProjectionMatrix(); camera.updateMatrixWorld(); camera.matrixWorldInverse.copy(camera.matrixWorld).invert(); }; document.querySelectorAll('.screen').forEach(e => e.style.display = 'none'); }, x, y, z, ty); await page.sleep(350); await page.shot('model-' + n); } await page.eval(() => { __bw.scene.onBeforeRender = window.old; document.querySelectorAll('.screen').forEach(e => e.style.display = ''); }); },
    async garage() { await sky(.42); await page.eval(() => { __bw.game.title(); document.getElementById('bGarage').click(); }); await page.sleep(1500); await page.shot('garage'); }
  };
  for (const k of (opt.only || Object.keys(S).join()).split(',')) await S[k]();
};
