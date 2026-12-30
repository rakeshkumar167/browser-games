// Being hunted, wounded, killed, and starting again: smoke.mjs chase --game=emberwing "--query=debug&scale=.6"
export default async ({ page, assert }) => {
  await page.until(() => window.__ew?.mode === 'title', 'the title screen', 50000); await page.key('down', 'Enter'); await page.key('up', 'Enter');
  const st = () => page.eval(() => ({ mode: __ew.mode, lives: __ew.life.lives, hp: __ew.life.health, state: __ew.life.state, level: __ew.hunt.level, score: __ew.hunt.score, falling: !!__ew.fall, y: __ew.s.pos[1], ok: __ew.s.pos.every(Number.isFinite), chase: document.getElementById('chase').textContent, veil: document.getElementById('veil').className, rows: [...document.querySelectorAll('#hunters li')].filter(e => !e.hidden).map(e => e.textContent) }));
  const run = (n, d = 6) => page.eval((n, d) => { const e = __ew; e.hold = true; for (let i = 0; i < n; i++) { e.advance(1 / 60); if (i % d === 0 || i > n - 10) e.picture(1 / 60); } e.hold = false; }, n, d);
  await page.eval(() => { const e = __ew; e.day = .36; e.auto = true; e.hunt.level = 6; e.hunt.grace = 2.5; });
  // several at once, seen on the radar and in the list
  let r; for (let i = 0; i < 40; i++) { await page.eval(() => { __ew.life.health = 100; }); await run(60, 20); r = await st(); if (r.rows.length >= 3) break; } console.log(JSON.stringify(r)); assert.ok(r.rows.length >= 2 && /hunting you/.test(r.chase)); await page.sleep(200); await page.shot('hunted');
  // the picture while one is breathing in, looking back at it
  for (let i = 0; i < 400; i++) { const w = await page.eval(() => { const e = __ew; e.hold = true; e.life.health = 100; for (let k = 0; k < 5; k++) e.advance(1 / 60); return e.hunt.rivals.some(r => r.charge > 0 && r.charge < .4 && r.far < 200 && r.phase === 'chase'); }); if (w) break; } await page.key('down', 'KeyX'); await run(16, 1); await page.shot('behind'); await page.key('up', 'KeyX'); await run(30, 6);
  // a real wound from a real fireball
  await page.eval(() => { const e = __ew; e.life.health = 60; e.life.shield = 0; const f = e.hunt.rivals.find(r => r.hunting), s = e.s; e.hunt.balls.push({ p: s.pos.map((x, i) => x - s.vel[i] * .8 + (i === 0 ? 6 : 0)), v: s.vel.map((x, i) => x * 2.1 - (i === 0 ? 6 : 0)), life: 3, target: -1, foe: f || e.hunt.rivals[0], bite: 17 }); }); for (let i = 0; i < 90 && (await st()).hp > 55; i += 2) await run(2, 1); await run(4, 1); r = await st(); console.log('wounded', r.hp); assert.ok(r.hp < 55); await page.shot('wound');
  await page.eval(() => { __ew.hunt.truce(1e6); __ew.life.health = 22; }); await run(50, 3); await page.shot('low');
  // three lives, then the end
  for (const left of [2, 1, 0]) {
    await page.eval(() => { const e = __ew, s = e.s; e.life.shield = 0; e.life.health = 4; e.hunt.balls.push({ p: s.pos.map((x, i) => x - s.vel[i] * .3), v: s.vel.map(x => x * 2.4), life: 3, target: -1, foe: e.hunt.rivals[0], bite: 17 }); }); for (let i = 0; i < 40 && !(await st()).falling; i++) await run(3, 1); r = await st(); assert.ok(r.falling, 'falls'); assert.equal(r.lives, left); await run(45, 2); if (left === 2) await page.shot('falling');
    let dark = false; for (let i = 0; i < 80 && (await st()).falling; i++) { await run(10, 5); if (!dark && (await st()).veil === 'on') { dark = true; if (left) { await page.sleep(800); if (left === 1) await page.shot('dark'); } } } assert.ok(dark); await run(20, 2); r = await st(); console.log('life', JSON.stringify(r)); assert.ok(r.ok && !r.falling);
    if (left) { assert.equal(r.mode, 'fly'); assert.ok(r.hp === 100 && r.lives === left && r.y > 50); assert.equal(r.level, 6, 'threat stays'); }
  }
  assert.equal(r.mode, 'over'); await page.sleep(1200); await page.shot('over'); await page.key('down', 'Enter'); await page.key('up', 'Enter'); await page.sleep(300); r = await st(); console.log('again', JSON.stringify(r)); assert.deepEqual([r.mode, r.lives, r.hp, r.level, r.score], ['fly', 3, 100, 1, 0]);
  await page.size(844, 390, true); await page.sleep(500); await page.shot('small');
};
