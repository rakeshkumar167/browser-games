export default async ({ page, assert }) => {
  await page.goto('/index.html'); await page.sleep(500);
  for (const [w, h] of [[1440, 900], [1024, 700], [390, 844]]) {
    await page.size(w, h); await page.sleep(250); await page.shot(`home-${w}`);
    const r = await page.eval(() => ({ w: innerWidth, h: innerHeight, cards: [...document.querySelectorAll('.card')].map(c => { const b = c.getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom]; }), title: document.querySelector('h1').getBoundingClientRect().top }));
    assert.equal(r.cards.length, 4); for (const [l, t, rt, b] of r.cards) assert.ok(l >= 0 && t >= 0 && rt <= r.w && b <= r.h, `${w}x${h}: card outside the page ${[l, t, rt, b].map(Math.round)}`); assert.ok(r.title >= 0, `${w}x${h}: heading cut off`);
  }
  await page.size(1280, 720); await page.key('down', 'Digit2', '2'); await page.key('up', 'Digit2', '2'); await page.key('down', 'Enter', 'Enter'); await page.key('up', 'Enter', 'Enter');
  await page.until(() => location.pathname.includes('/breakwater/'), 'Breakwater to open');

  // phone: touch controls
  await page.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 }); await page.size(844, 390, true);
  await page.goto('/breakwater/index.html?debug'); await page.until(() => window.__bw?.game?.mode === 'title', 'the title screen'); await page.sleep(400); await page.shot('phone-title');
  assert.equal(await page.eval(() => __bw.quality.level), 'low'); await page.eval(() => __bw.game.start(5)); await page.sleep(600);
  const spot = id => page.eval(id => { const b = document.getElementById(id).getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; }, id), touch = (type, pts) => page.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
  const stick = await spot('stick'), fire = await spot('tFire'), brake = await spot('tBrake');
  assert.equal(await page.eval(() => __bw.input.read().throttle), 1, 'phones ride without holding a throttle');
  await touch('touchStart', [{ ...stick, id: 1 }]); await touch('touchMove', [{ x: stick.x + 50, y: stick.y, id: 1 }]); assert.ok(await page.eval(() => __bw.input.read().steer > .6)); await touch('touchStart', [{ x: stick.x + 50, y: stick.y, id: 1 }, { ...fire, id: 2 }]);
  assert.ok(await page.eval(() => { const i = __bw.input.read(); return i.fire && i.steer > .6; }), 'steer and fire together'); await page.sleep(300); await page.shot('phone-ride'); await touch('touchEnd', []);
  assert.ok(await page.eval(() => { const i = __bw.input.read(); return !i.fire && !i.steer; }), 'releasing stops both');
  await touch('touchStart', [{ ...brake, id: 3 }]); assert.ok(await page.eval(() => { const i = __bw.input.read(); return i.brake === 1 && i.throttle === 0; })); await touch('touchEnd', []);
  await page.size(390, 844, true); await page.sleep(500); await page.shot('phone-portrait');
  const boxes = await page.eval(() => [...document.querySelectorAll('#touch button,#stick')].map(b => { const r = b.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight; })); assert.ok(boxes.every(Boolean), 'controls stay on screen in portrait');
  const p = await spot('tPause'); await touch('touchStart', [{ ...p, id: 4 }]); await touch('touchEnd', []); await page.until(() => __bw.game.mode === 'paused', 'pause by touch');
  await page.send('Emulation.setTouchEmulationEnabled', { enabled: false });
};
