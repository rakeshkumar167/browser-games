// Every screen, worked with real clicks and key presses, at real speed.
export default async ({ page, assert }) => {
  const mode = () => page.eval(() => document.body.dataset.mode), pos = () => page.eval(() => __fracture.stage.sim.player.pos.toArray());
  await page.start(); assert.equal(await mode(), 'title'); await page.sleep(600); await page.shot('m-title');
  await page.click('#title [data-do=select]'); assert.equal(await mode(), 'select'); assert.equal(await page.eval(() => document.querySelectorAll('#chambers button:not(:disabled)').length), 1); await page.click('#select [data-do=title]');
  await page.click('#title [data-do=settings]'); await page.sleep(500); await page.shot('m-settings'); await page.eval(() => { const s = document.getElementById('sQuality'); s.value = 'medium'; s.onchange(); });
  await page.click('#binds li:nth-child(5) button'); await page.tap('KeyJ', 'j'); assert.equal(await page.eval(() => __fracture.input.keys.jump), 'KeyJ'); await page.click('#keysReset'); assert.equal(await page.eval(() => __fracture.input.keys.jump), 'Space'); await page.click('#settings [data-do=back]'); assert.equal(await mode(), 'title');
  await page.click('#btnContinue'); await page.until(() => document.body.dataset.mode === 'play', 'play'); await page.sleep(500);
  const a = await pos(); await page.key('down', 'KeyW', 'w'); await page.sleep(900); await page.key('up', 'KeyW', 'w'); const b = await pos(); assert(a[2] - b[2] > 1.5, `walked ${a[2] - b[2]}`);
  await page.key('down', 'Space', ' '); await page.sleep(180); assert.equal(await page.eval(() => __fracture.stage.sim.player.pose), 'air'); await page.key('up', 'Space', ' '); await page.sleep(700);
  const yaw = await page.eval(() => __fracture.stage.sim.player.yaw); await page.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 600, y: 300, button: 'left', clickCount: 1 }); for (let i = 1; i <= 8; i++) await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 600 + i * 25, y: 300, button: 'left', buttons: 1 }); await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 800, y: 300, button: 'left' }); await page.sleep(150); assert(Math.abs(await page.eval(() => __fracture.stage.sim.player.yaw) - yaw) > 0.15, 'the mouse turns the view');
  await page.tap('F3', 'F3'); await page.sleep(200); assert.match(await page.eval(() => document.getElementById('debug').textContent), /fps[\s\S]*gravity down/); await page.shot('m-debug'); await page.tap('F3', 'F3');
  await page.eval(() => __fracture.pause()); await page.sleep(500); assert.equal(await mode(), 'pause'); const t = await page.eval(() => __fracture.stage.sim.run.time); await page.sleep(500); assert.equal(await page.eval(() => __fracture.stage.sim.run.time), t); await page.shot('m-pause');
  await page.click('#pause [data-do=settings]'); await page.tap('Escape', 'Escape'); assert.equal(await mode(), 'pause'); await page.click('#pause [data-do=resume]'); assert.equal(await mode(), 'play');
  await page.eval(() => { __fracture.stage.sim.player.pos.y = -200; }); await page.until(() => __fracture.stage.sim.run.deaths === 1 && !__fracture.stage.sim.dead, 'coming back'); await page.sleep(300); assert((await pos())[1] > 0);
  await page.eval(() => __fracture.pause()); await page.click('#pause [data-do=restart]'); await page.until(() => document.body.dataset.mode === 'play' && __fracture.stage.sim.run.deaths === 0, 'a fresh chamber');
  await page.eval(() => __fracture.pause()); await page.click('#pause [data-do=leave]'); assert.equal(await mode(), 'title');
  // progress survives a reload
  await page.eval(() => { const g = __fracture; g.stage.level; for (const id of ['first-steps', 'the-switch', 'turning-point']) g.save.record(id, { time: 50, moves: 1, deaths: 0, artefact: true, secret: id === 'turning-point' }, 3750, 'platinum'); }); await page.start(); assert.match(await page.eval(() => document.getElementById('btnContinue').textContent), /The Gap/); assert.equal(await page.eval(() => __fracture.renderer.quality), 'medium');
  await page.click('#title [data-do=select]'); await page.sleep(500); assert.equal(await page.eval(() => document.querySelectorAll('#chambers button:not(:disabled)').length), 4); await page.shot('m-select');
  await page.eval(() => __fracture.finish()); await page.sleep(500); await page.shot('m-ended');
};
