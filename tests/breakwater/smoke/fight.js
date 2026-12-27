export default async ({ page, assert }) => {
  await page.until(() => window.__bw?.game?.mode === 'title', 'the title screen');
  await page.eval(() => {
    const { game, BW } = __bw; game.start(7); const r = game.run; r.weapons.rockets = 6; r.weapons.mines = 5; window.seen = {};
    const ev = game.event.bind(game); game.event = e => { seen[e.type] = (seen[e.type] || 0) + 1; ev(e); };
    window.pin = setInterval(() => { r.craft.health = Math.max(r.craft.health, 60); }, 50);
    // drive toward the nearest rival ahead
    const read = __bw.input.read.bind(__bw.input);
    __bw.input.read = () => { const i = read(), v = r.rivals.filter(v => !v.dead && v.s > r.s + 4).sort((a, b) => a.s - b.s)[0], t = v ? v.craft.pos : r.route.at(r.s + 25), a = BW.attitude(r.craft).heading, d = Math.atan2(t.x - r.craft.pos.x, -(t.z - r.craft.pos.z)) - a; i.throttle = 1; i.steer = BW.clamp(Math.atan2(Math.sin(d), Math.cos(d)) * 2, -1, 1); return i; };
  });
  const tap = async (code, key, ms = 80) => { await page.key('down', code, key); await page.sleep(ms); await page.key('up', code, key); };
  await page.sleep(1500); await page.key('down', 'Space', ' '); await page.sleep(700); await page.shot('gun'); await page.sleep(600); await page.key('up', 'Space', ' ');
  await tap('KeyF', 'f'); await page.sleep(150); await page.shot('shield'); await tap('KeyE', 'e'); await tap('KeyC', 'c');
  for (let i = 0; i < 6; i++) { await tap('KeyX', 'x'); await page.sleep(900); }
  await page.eval(() => { const { game, BW } = __bw, r = game.run; const s = Math.min(r.s + 14, r.route.end - 20), v = r.addRival('racer', s, r.lat + 3); v.craft.health = 1; setTimeout(() => BW.damage(r, v, 99, 'player'), 60); });
  await page.sleep(330); await page.shot('explosion');
  await page.eval(() => __bw.game.run.addRival('gunboat', __bw.game.run.s + 28, -4)); await page.sleep(500); await page.shot('gunboat');
  await page.eval(() => { const r = __bw.game.run, p = r.route.pathAt(r.s + 30); for (const [i, t] of ['shield', 'magnet', 'rapid'].entries()) r.collect({ type: t }); for (const c of r.route.chunks) if (c.s0 < r.s + 40 && c.s0 + 100 > r.s + 40) ['turbo', 'repair', 'ammo', 'boost'].forEach((type, i) => c.pickups.push({ type, ...r.route.place(r.s + 26 + i * 4, p - 6 + i * 4), s: r.s + 26 + i * 4, lat: p })); });
  await page.sleep(350); await page.shot('powerups');
  const seen = await page.eval(() => seen); console.log(JSON.stringify(seen));
  for (const k of ['shot', 'burst', 'kick', 'drop-mine', 'launch-rocket', 'explode', 'sunk']) assert.ok(seen[k], `no ${k} happened`);
  assert.equal(await page.eval(() => __bw.audio.ctx?.state), 'running', 'sound starts after a key press');
  await page.eval(() => { __bw.game.run.collect({ type: 'rapid' }); window.most = 0; window.vt = setInterval(() => { most = Math.max(most, __bw.audio.voices.size); }, 10); }); await page.key('down', 'Space', ' '); await page.sleep(2500); await page.key('up', 'Space', ' ');
  const most = await page.eval(() => { clearInterval(vt); return most; }); console.log('voices', most); assert.ok(most > 0 && most <= 24, `${most} voices`);
  const mute = () => page.eval(() => localStorage.getItem('arcade-mute')); await tap('KeyM', 'm'); assert.equal(await mute(), '1'); assert.equal(await page.eval(() => __bw.audio.muted), true); await tap('KeyM', 'm'); assert.equal(await mute(), '0');
  await page.eval(() => { clearInterval(pin); __bw.BW.damage(__bw.game.run, 'player', 9999, 'impact'); });
  await page.sleep(900); await page.shot('wreck');
  await page.until(() => __bw.game.mode === 'results', 'the results screen'); await page.sleep(300); await page.shot('results');
};
