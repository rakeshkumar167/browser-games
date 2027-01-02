// Plays a room's intended solution in the real game, with pictures: play --room=0 [--at=s,s,s] [--fast]
export default async ({ page, assert, opt }) => {
  await page.start(); const n = Number(opt.room || 0); if (opt.quality) await page.eval(q => { const g = window.__chrono; g.save.settings.quality = q; g.ui.onSettings(); }, opt.quality);
  const secs = await page.eval(async i => { const [{ Bot }, { solve }, { levels }] = await Promise.all([import('/tests/bot.ts'), import('/tests/solve.ts'), import('/src/levels/index.ts')]); const b = new Bot(levels[i]); solve[levels[i].id](b); const g = window.__chrono; g.play(i); g.script = b.log; window.__len = b.log.length; return b.log.length / 60; }, n);
  const marks = (opt.at || '').split(',').filter(Boolean).map(Number);
  if (opt.fast) await page.eval(() => { const g = window.__chrono, t = g.tick.bind(g); g.tick = dt => { for (let i = 0; i < 4; i++) t(dt); }; }); // the same steps, four frames' worth at a time
  // a frame that comes out empty, such as one spoiled by a bad number in a shader, is a failure
  await page.eval(() => { const g = window.__chrono, c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true }); c.width = 16; c.height = 9; const r = g.renderer.render.bind(g.renderer); window.__empty = []; window.__drawn = 0; g.renderer.render = (...a) => { r(...a); if (g.ui.mode !== 'play' || g.room.sim.time < 1 || g.room.sim.time - (window.__fell ?? -9) < 1) return; window.__drawn++; x.clearRect(0, 0, 16, 9); x.drawImage(g.renderer.gl.domElement, 0, 0, 16, 9); const d = x.getImageData(0, 0, 16, 9).data; let sum = 0; for (let i = 0; i < d.length; i++) if (i % 4 < 3) sum += d[i]; if (sum < 300) window.__empty.push(g.room.sim.time.toFixed(2)); }; });
  for (const m of marks) { await page.until(`window.__len - window.__chrono.script.length >= ${Math.round(m * 60)}`, `second ${m}`, 60000); console.log(await page.shot(`play${n}-${String(m).replace('.', '_')}`)); }
  await page.until(() => ['complete', 'ended'].includes(window.__chrono.ui.mode), `the room to be solved (${secs.toFixed(0)} s)`, 60000); await page.sleep(500); if (opt.end) console.log(await page.shot(`play${n}-end`));
  const [empty, drawn] = await page.eval(() => [window.__empty, window.__drawn]); assert.ok(drawn > 50); assert.deepEqual(empty, [], 'no empty frames');
  const id = await page.eval(() => window.__chrono.room.level.id), saved = await page.eval(() => JSON.parse(localStorage.getItem('chrono-save'))); assert.ok(saved.done[id], 'the room is saved as solved');
};
