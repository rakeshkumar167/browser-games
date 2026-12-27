export default async ({ page, assert }) => {
  const title = () => page.until(() => window.__bw?.game?.mode === 'title', 'the title screen'), click = sel => page.eval(sel => { const e = [...document.querySelectorAll('button')].filter(b => b.offsetParent).find(b => b.id === sel || b.textContent.trim().startsWith(sel)); if (!e) throw new Error('no visible button ' + sel); e.click(); }, sel);
  await title(); await page.eval(() => { const g = __bw.game; g.save.coins = 1500; g.persist(); }); await page.goto('/breakwater/index.html?debug'); await title();
  await click('Garage'); await page.sleep(900); await page.shot('skis'); await click('Paint'); await click('Lagoon'); await page.shot('paint'); await click('Buy');
  assert.equal(await page.eval(() => __bw.game.look.paint), 'lagoon'); await click('Upgrades'); await page.sleep(200); await click('Engine'); await click('Buy'); await page.shot('upgrades');
  const c = await page.eval(() => __bw.game.save.coins); assert.ok(c < 1500 && c > 1000, `${c} coins left`);
  await click('Done'); await click('Ride'); await page.sleep(1500); assert.ok(await page.eval(() => __bw.game.run.baseTop > 28.5)); await page.shot('ride');
  await page.goto('/breakwater/index.html?debug'); await title(); assert.deepEqual(await page.eval(() => [__bw.game.look.paint, __bw.game.save.coins]), ['lagoon', c]);
  await click('Settings'); await page.sleep(200); await click('Reduced camera shake'); await page.shot('settings'); await click('Done'); assert.equal(await page.eval(() => __bw.settings.shake), true);

  // coins collected in a run survive losing the graphics context
  await click('Ride'); await page.sleep(500); await page.eval(() => { __bw.game.run.coins = 40; __bw.renderer.getContext().getExtension('WEBGL_lose_context').loseContext(); });
  await page.until(() => !document.getElementById('fail').hidden, 'the graphics message'); await page.shot('context-lost'); page.errors.length = 0;
  await page.goto('/breakwater/index.html?debug'); await title(); assert.equal(await page.eval(() => __bw.game.save.coins), c + 40);

  // storage blocked, as in some private windows
  const { identifier } = await page.send('Page.addScriptToEvaluateOnNewDocument', { source: "for (const k of ['getItem','setItem']) Storage.prototype[k] = () => { throw new DOMException('blocked', 'SecurityError'); };" });
  await page.goto('/breakwater/index.html?debug'); await title(); await click('Ride'); await page.sleep(800); await page.key('down', 'KeyM', 'm'); await page.key('up', 'KeyM', 'm'); await page.eval(() => __bw.BW.damage(__bw.game.run, 'player', 999, 1));
  await page.until(() => __bw.game.mode === 'results', 'results without storage'); await page.send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
};
