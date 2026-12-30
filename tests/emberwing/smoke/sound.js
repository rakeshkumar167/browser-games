// Real sound in the real game: smoke.mjs sound --game=emberwing "--query=debug&scale=.5" [--long=1 also waits for the music to come round]
export default async ({ page, assert, opt }) => {
  await page.until(() => window.__ew?.mode === 'title', 'the title screen', 50000); const tap = async c => { await page.key('down', c); await page.key('up', c); await page.sleep(100); };
  await tap('Enter'); await page.until(() => __ew.audio.probe().begun, 'the music to start', 20000); const t0 = Date.now();
  const listen = (ms, label) => page.eval(ms => new Promise(done => { const a = [], pk = [], e = performance.now() + ms, f = () => { const p = __ew.audio.probe(); a.push(p.rms); pk.push(p.peak); performance.now() < e ? setTimeout(f, 40) : done({ db: +(20 * Math.log10(Math.sqrt(a.reduce((x, y) => x + y * y, 0) / a.length) + 1e-9)).toFixed(1), peak: +Math.max(...pk).toFixed(2), layers: p.layers, voices: p.voices }); }; f(); }), ms).then(r => { console.log(label.padEnd(18), JSON.stringify(r)); return r; });
  const p = await page.eval(() => __ew.audio.probe()); assert.equal(p.state, 'running'); assert.deepEqual(p.missing, []);
  await page.eval(() => { __ew.auto = true; for (const r of __ew.hunt.rivals) { r.state = 'gone'; r.wait = 99; } });
  await page.sleep(4000); const calm = await listen(4000, 'calm'); assert.ok(calm.db > -34 && calm.db < -14, 'heard'); assert.ok(calm.layers.battle < .1 && calm.layers.bed > .5);
  await page.eval(() => { __ew.hunt.rivals.forEach((r, i) => { if (i < 2) r.wait = 0; }); }); await page.sleep(300);
  await page.eval(() => { const r = __ew.hunt.rivals[0], s = __ew.s; r.s.pos = s.pos.map((x, i) => (x + s.vel[i] * 3) / r.k); }); await page.sleep(2500);
  const near = await listen(1500, 'prey near'); assert.ok(near.layers.drive > .25, 'strings drive on');
  await page.eval(() => { __ew.force.fire = true; __ew.audio.fight(); }); const fight = await listen(3000, 'fight'); assert.ok(fight.layers.battle > .3 && fight.db > calm.db, 'brass joins and it gets louder');
  await page.eval(() => { __ew.force.fire = false; const e = __ew, r = e.hunt.rivals.find(r => r.state === 'alive'); if (r) { r.tier = 3; e.hunt.damage(r, 99); } e.audio.fanfare(3); });
  const elder = await listen(4000, 'elder falls'); assert.ok(elder.peak <= 1, 'no clipping');
  await tap('KeyR'); await listen(2000, 'roar');
  await tap('KeyN'); await page.sleep(1500); const still = await listen(1500, 'music off'); assert.ok(still.db > -60, 'effects stay');
  await tap('KeyM'); await page.sleep(500); const mute = await listen(500, 'all off'); assert.ok(mute.db < -70, 'silent'); await tap('KeyM'); await tap('KeyN');
  await tap('KeyP'); await page.sleep(1200); await listen(1000, 'paused'); await tap('KeyP');
  if (opt.long) { await page.sleep(Math.max(0, 92000 - (Date.now() - t0))); const r = await page.eval(() => __ew.audio.probe()); console.log('round', r.round); assert.equal(r.round, 2); const b = await listen(2500, 'second round'); assert.ok(b.db > -34); }
};
