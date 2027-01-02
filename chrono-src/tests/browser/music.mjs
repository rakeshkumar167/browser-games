// The right tune is really sounding in each place, drops behind the pause menu, and stops with the slider at nothing.
export default async ({ page, assert }) => {
  await page.start(); const g = f => page.eval(`(${f})(window.__chrono)`), is = async t => { await page.until(`window.__chrono.audio.tunes?.playing === '${t}'`, t); };
  await page.click('#title [data-do=settings]'); await page.click('#settings [data-do=back]'); await is('title');
  await g('g => { const t = g.audio.tunes, a = t.ctx.createAnalyser(); a.fftSize = 8192; window.__peak = () => { const d = new Float32Array(8192); a.getFloatTimeDomainData(d); return d.reduce((m, v) => Math.max(m, Math.abs(v)), 0); }; window.__tap = () => t.voice.gain.connect(a); window.__tap(); }');
  const loud = async () => { let m = 0; for (let i = 0; i < 12; i++) { m = Math.max(m, await page.eval(() => window.__peak())); await page.sleep(150); } return m; };
  await page.sleep(1500); assert.ok((await loud()) > 0.01, 'the title tune can be heard');
  const want = ['chasm', 'garden', 'hall', 'works', 'chasm', 'water', 'hall', 'void'];
  for (let i = 0; i < 8; i++) { await g(`g => g.play(${i})`); await is(want[i]); await page.eval(() => window.__tap()); await page.sleep(1800); const l = await loud(), b = await g('g => { const s = g.audio.tunes.voice.src; return [s.loop, s.loopStart, s.loopEnd]; }'); console.log(`room ${i + 1}: ${want[i]}, peak ${l.toFixed(2)}, loops ${b[2].toFixed(0)} s`); assert.ok(l > 0.01, `${want[i]} can be heard`); assert.ok(b[0] && b[1] === 1); }
  const play = await g('g => g.audio.tunes.level'); await g("g => g.go('pause')"); await is('void'); assert.ok((await g('g => g.audio.tunes.level')) < play, 'softer behind the menu');
  await g('g => { g.save.settings.music = 0; g.ui.onSettings(); }'); await page.sleep(2500); assert.ok((await loud()) < 0.002, 'silent at nothing');
};
