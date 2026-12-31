// A simple pilot plays one region: every relic can be reached, the gate opens and leads on. --only=<region 0..7>
export default async ({ page, assert, opt }) => {
  await page.until(() => window.__dd?.mode === 'title', 'the title screen', 60000); const z = +(opt.only ?? 0);
  await page.eval(z => { const d = __dd; d.hold = true; d.act.go(); d.go(z); d.log = { hits: 0, minAir: 1e9, stuck: 0, t: 0 }; d.min = 100; }, z);
  const chunk = () => page.eval(z => {
    const d = __dd, key = (c, on) => dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { code: c })), L = d.log;
    for (let n = 0; n < 600; n++) {
      if (d.mode !== 'dive') break; const p = d.pos, r = d.run, vents = d.places.spots[z].vents, by = q => q.distanceTo(p); L.minAir = Math.min(L.minAir, r.air); L.refill = r.air < 38 ? true : r.air > r.airMax * .95 ? false : L.refill;
      const g = d.places.gates[z], left = d.treasure.left(z).map(i => i.pos).sort((a, b) => by(a) - by(b)); let to = left[0] || { x: g.x, y: g.y, z: g.z - 12 }; if (L.refill) { const v = [...vents].sort((a, b) => by(a) - by(b))[0]; to = { x: v.x, y: v.y + 10, z: v.z }; }
      const flat0 = Math.hypot(to.x - p.x, to.z - p.z); if (n % 60 === 0) { L.stuck = L.was && Math.hypot(L.was[0] - p.x, L.was[1] - p.y, L.was[2] - p.z) < 3 && !(L.refill && flat0 < 14) ? L.stuck + 1 : Math.max(0, L.stuck - .34); L.was = p.toArray(); if (L.stuck >= 2) { L.dodge = 150; L.side = Math.random() < .5 ? 1 : -1; L.stuck = 0; L.jams = (L.jams || 0) + 1; } }
      const dx = to.x - p.x, dz = to.z - p.z, flat = Math.hypot(dx, dz); let err = Math.atan2(-dx, -dz) - d.s.yaw; err = Math.atan2(Math.sin(err), Math.cos(err)); let up = to.y - p.y; if (flat > 45) up = Math.max(up, 14 - (p.y - d.floor(p.x - Math.sin(d.s.yaw) * 22, p.z - Math.cos(d.s.yaw) * 22))); if (L.dodge > 0) { L.dodge--; up = 9; err = L.side; }
      key('KeyA', err > .06); key('KeyD', err < -.06); key('KeyW', Math.abs(err) < 1 && flat > 2.5); key('KeyS', L.dodge > 90); key('Space', up > 1); key('ShiftLeft', up < -1); if (n % 30 === 0 && d.life.chase) d.act.pulse(); const h = r.hull; d.advance(1 / 60); if (r.hull < h - 3) L.hits++; L.t += 1 / 60;
    }
    for (const c of ['KeyA', 'KeyD', 'KeyW', 'KeyS', 'Space', 'ShiftLeft']) key(c, false); return { mode: d.mode, relics: d.run.relics[z], hull: Math.round(d.run.hull), air: Math.round(d.run.air), score: d.run.score, ...L, pos: d.pos.toArray().map(Math.round) };
  }, z);
  let r; for (let i = 0; i < 40; i++) { r = await chunk(); if (r.mode !== 'dive') break; } console.log('region', z, JSON.stringify(r)); await page.shot('end' + z);
  if (r.mode === 'lost') { await page.sleep(1500); await page.shot('lost' + z); await page.eval(() => __dd.act.spare()); assert.equal(await page.eval(() => __dd.mode), 'dive'); for (let i = 0; i < 40; i++) { r = await chunk(); if (r.mode !== 'dive') break; } console.log('second try', z, JSON.stringify(r)); }
  assert.equal(r.relics, 3, 'all relics found'); assert.equal(r.mode, z < 7 ? 'shop' : 'won'); if (z < 7) { await page.sleep(600); await page.shot('shop' + z); await page.eval(() => __dd.act.one()); assert.equal(await page.eval(() => __dd.run.zone), z + 1); }
};
