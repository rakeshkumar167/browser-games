// Plays with a real pointer and real keys: turning, sliding, undo, reset, the camera, saving, and a full run of all twelve levels.
export default async ({ page, assert }) => {
  const ready = () => page.until(() => window.__prism?.mode === 'title', 'the title', 60000); await ready();
  const mouse = (type, x, y, button = 'left') => page.send('Input.dispatchMouseEvent', { type, x, y, button, buttons: button === 'right' ? 2 : 1, clickCount: 1 });
  const drag = async (a, b, button, drop = true) => { await mouse('mousePressed', ...a, button); for (let i = 1; i <= 12; i++) await mouse('mouseMoved', a[0] + (b[0] - a[0]) * i / 12, a[1] + (b[1] - a[1]) * i / 12, button); if (drop) await mouse('mouseReleased', ...b, button); };
  const spot = (x, z, y = 0) => page.eval((x, z, y) => { const v = __prism.pieces.root.position.clone().set(x - 5, y, z - 3).project(__prism.camera.cam); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; }, x, z, y);
  const press = async k => { await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code: k }); await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code: k }); };
  const click = sel => page.eval(s => document.querySelector(s).click(), sel), st = () => page.eval(() => ({ s: __prism.play.state, m: __prism.play.moves, mode: __prism.mode, sel: __prism.pieces.selected }));

  const open = async i => { await page.eval(i => { __prism.open(i); __prism.camera.snap(); }, i); await page.sleep(900); };   // no waiting for the camera to glide
  await click('#begin'); await page.sleep(1500); assert.equal((await st()).mode, 'play');
  // level 2: select the mirror with a click, then turn it with its ring
  await open(1); await mouse('mousePressed', ...await spot(6, 5, .9)); await mouse('mouseReleased', ...await spot(6, 5, .9)); assert.equal((await st()).sel, 1, 'a click selects'); assert.equal((await st()).m, 0, 'a click is not a move');
  await page.sleep(300); await page.shot('ring'); await drag(await spot(6.82, 5), await spot(6.41, 5.71)); let q = await st(); assert.equal(q.s[1].a, 4, 'the ring turned it 60 degrees'); assert.equal(q.m, 1);
  await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'z', code: 'KeyZ', modifiers: 2 }); assert.deepEqual([(await st()).s[1].a, (await st()).m], [0, 0], 'Ctrl Z');
  await drag(await spot(6.82, 5), await spot(6.41, 5.71), 'left', false); await press('Escape'); await mouse('mouseReleased', 10, 300); assert.equal((await st()).m, 0, 'Escape drops a drag'); assert.equal((await st()).mode, 'play');
  await press('ArrowRight'); await press('ArrowRight'); assert.deepEqual([(await st()).s[1].a, (await st()).m], [2, 1], 'two key presses are one move'); await press('r'); assert.equal((await st()).m, 0, 'R resets');
  const eye = () => page.eval(() => __prism.camera.to.az); const az = await eye(); await drag([640, 400], [760, 420], 'right'); assert.notEqual(await eye(), az, 'right drag orbits'); assert.equal((await st()).m, 0, 'and touches nothing');
  await page.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: 640, y: 400, deltaX: 0, deltaY: -200 }); assert.ok(await page.eval(() => __prism.camera.to.zoom) < 1, 'the wheel zooms'); await press('c');
  // level 4: slide a mirror to another stand
  await open(3); await drag(await spot(8, 6, .9), await spot(8, 0)); q = await st(); assert.equal(q.s[4].s, 1, 'slid across the room'); await press('Escape'); assert.equal((await st()).mode, 'pause'); await page.sleep(600); await page.shot('pause'); await press('Escape');
  // all twelve in a row through the Next button, without reloading
  await page.eval(() => __prism.open(0));
  for (let i = 0; i < 12; i++) { assert.equal(await page.eval(() => __prism.index), i); await page.eval(() => { for (const m of __prism.solutionMoves(__prism.level)) __prism.commit(m.i, m); for (let k = 0; k < 200 && __prism.mode !== 'done'; k++) __prism.advance(1 / 60); }); assert.equal((await st()).mode, 'done', `level ${i + 1} ends`); if (i < 11) await click('#dNext'); }
  assert.ok(await page.eval(() => document.getElementById('dNext').hidden)); await page.sleep(600); await page.shot('last'); await click('#dLevels'); await page.sleep(900); await page.shot('levels');
  const before = await page.eval(() => localStorage.getItem('prism-save')); await page.goto('/prism/index.html?debug'); await ready(); assert.equal(await page.eval(() => localStorage.getItem('prism-save')), before);
  assert.equal(await page.eval(() => document.querySelectorAll('#levels button:not(:disabled) .gold, #levels button:not(:disabled) .platinum').length), 12, 'medals survive a reload');
  await page.eval(() => localStorage.setItem('prism-save', '{broken')); await page.goto('/prism/index.html?debug'); await ready(); assert.equal(await page.eval(() => document.querySelectorAll('#levels button:not(:disabled)').length), 1, 'a damaged save starts afresh');
};
