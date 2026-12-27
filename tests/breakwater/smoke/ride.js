export default async ({ page, assert }) => {
  await page.until(() => window.__bw?.game?.mode === 'title', 'the title screen');
  await page.sleep(800); await page.shot('title');
  await page.key('down', 'Enter', 'Enter'); await page.key('up', 'Enter', 'Enter');
  await page.until(() => __bw.game.mode === 'riding', 'the ride to start');
  // steer along the route with real key presses
  await page.key('down', 'KeyW', 'w');
  let held = '';
  const t0 = Date.now(); let shot = 0;
  while (Date.now() - t0 < 20500) {
    const want = await page.eval(() => {
      const r = __bw.game.run, h = r.route.at(r.s + 26), a = __bw.BW.attitude(r.craft).heading;
      const d = Math.atan2(h.x - r.craft.pos.x, -(h.z - r.craft.pos.z)) - a, e = Math.atan2(Math.sin(d), Math.cos(d));
      return e > .07 ? 'KeyD' : e < -.07 ? 'KeyA' : '';
    });
    if (want !== held) { if (held) await page.key('up', held, held); if (want) await page.key('down', want, want); held = want; }
    const s = (Date.now() - t0) / 1000;
    if (s > [3, 10, 19][shot]) { await page.shot(`${[3, 10, 19][shot]}s`); shot++; }
    await page.sleep(40);
  }
  const d = await page.eval(() => __bw.game.run.distance);
  assert.ok(d > 300, `travelled ${d} m in 20 s`); console.log('distance', Math.round(d));

  await page.key('down', 'Space', ' ');
  assert.equal(await page.eval(() => __bw.input.read().throttle > 0 && __bw.input.read().fire), true);
  await page.eval(() => window.dispatchEvent(new Event('blur')));
  const n = await page.eval(() => __bw.input.read());
  assert.ok(!n.throttle && !n.fire && !n.steer, 'keys released on blur: ' + JSON.stringify(n));
  assert.equal(await page.eval(() => __bw.game.mode), 'paused');
  await page.eval(() => __bw.game.resume()); assert.equal(await page.eval(() => __bw.game.mode), 'riding');

  const t1 = await page.eval(() => {
    Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); return __bw.game.run.t;
  });
  await page.sleep(1000);
  assert.equal(await page.eval(() => __bw.game.run.t), t1, 'time stands still while hidden');
  await page.eval(() => { delete document.hidden; });
  await page.shot('paused');
  for (const [w, h] of [[390, 844], [1280, 720]]) {
    await page.size(w, h); await page.sleep(300);
    assert.deepEqual(await page.eval(() => { const c = document.getElementById('view'); return [c.clientWidth, c.clientHeight, +(c.width / c.height).toFixed(1)]; }), [w, h, +(w / h).toFixed(1)]);
  }
};
