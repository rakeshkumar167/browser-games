// Real sound in the real game: smoke.mjs sound --game=emberwing "--query=debug&scale=.5" [--long=1 also waits for the music to come round]
export default async ({ page, assert, opt }) => {
  await page.until(() => window.__ew?.mode === 'title', 'the title screen', 50000); await page.eval(() => { __ew.easy = true; }); const tap = async c => { await page.key('down', c); await page.key('up', c); await page.sleep(100); };
  await tap('Enter'); await page.until(() => __ew.audio.probe().begun, 'the music to start', 20000); const t0 = Date.now();
  const listen = (ms, label) => page.eval(ms => new Promise(done => { const a = [], pk = [], e = performance.now() + ms, f = () => { const p = __ew.audio.probe(); a.push(p.rms); pk.push(p.peak); performance.now() < e ? setTimeout(f, 40) : done({ db: +(20 * Math.log10(Math.sqrt(a.reduce((x, y) => x + y * y, 0) / a.length) + 1e-9)).toFixed(1), peak: +Math.max(...pk).toFixed(2), layers: p.layers, voices: p.voices }); }; f(); }), ms).then(r => { console.log(label.padEnd(18), JSON.stringify(r)); return r; });
  const p = await page.eval(() => __ew.audio.probe()); assert.equal(p.state, 'running'); assert.deepEqual(p.missing, []);
  await page.eval(() => { __ew.auto = true; for (const r of __ew.hunt.rivals) { r.state = 'gone'; r.wait = 99; } });
  await page.sleep(4000); const calm = await listen(4000, 'calm'); assert.ok(calm.db > -34 && calm.db < -14, 'heard'); assert.ok(calm.layers.fight < .05 && calm.layers.chase < .05 && calm.layers.bed > .5);
  await page.eval(() => { __ew.hunt.rivals.forEach((r, i) => { if (i < 2) r.wait = 0; }); }); await page.sleep(300);
  await page.eval(() => { const r = __ew.hunt.rivals[0], s = __ew.s; r.s.pos = s.pos.map((x, i) => (x + s.vel[i] * 3) / r.k); r.hunting = true; r.phase = 'chase'; r.shots = 3; r.cool = 99; r.clock = r.charge = r.jink = 0; r.side = 1; }); await page.sleep(2500);
  const near = await listen(1500, 'prey near'); assert.ok(near.layers.chase > .7 && near.layers.bed < .2, 'the chase piece takes over');
  await page.eval(() => { __ew.force.fire = true; __ew.audio.fight(); }); const fight = await listen(3000, 'fight'); assert.ok(fight.layers.fight > .7 && fight.layers.chase < .2 && fight.db > calm.db, 'the fight piece takes over, louder');
  await page.eval(() => { __ew.force.fire = false; const e = __ew, r = e.hunt.rivals.find(r => r.state === 'alive'); if (r) { r.tier = 3; e.hunt.damage(r, 99); } e.audio.fanfare(3); });
  const elder = await listen(4000, 'elder falls'); assert.ok(elder.peak <= 1, 'no clipping');
  await tap('KeyR'); await listen(2000, 'roar');
  await tap('KeyN'); await page.sleep(1500); const still = await listen(1500, 'music off'); assert.ok(still.db > -60, 'effects stay');
  await tap('KeyM'); await page.sleep(500); const mute = await listen(500, 'all off'); assert.ok(mute.db < -70, 'silent'); await tap('KeyM'); await tap('KeyN');
  await tap('KeyP'); await page.sleep(1200); await listen(1000, 'paused'); await tap('KeyP');
  // calm again, and the other pieces stop
  await page.eval(() => { __ew.hunt.scatter(1e6); for (const r of __ew.hunt.rivals) r.wait = 1e6; }); await page.until(() => __ew.audio.probe().scene === 'calm', 'calm to come back', 45000); await page.sleep(3000); const back = await listen(1500, 'calm again'); assert.ok(back.layers.bed > .3 && back.layers.fight < .05 && back.layers.chase < .05);
  if (opt.long) { await page.sleep(Math.max(0, 92000 - (Date.now() - t0))); const r = await page.eval(() => __ew.audio.probe()); console.log('round', r.round); assert.equal(r.round, 2); const b = await listen(2500, 'second round'); assert.ok(b.db > -34); }
};
