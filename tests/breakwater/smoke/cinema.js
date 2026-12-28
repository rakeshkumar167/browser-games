// The cinematic layer: finishing pass, effects, animation, camera, music and screens
export default async ({ page, assert, opt }) => {
  const fails = [], check = async (name, f) => { if (opt.only && !name.includes(opt.only)) return; try { await f(); } catch (e) { fails.push(`${name}: ${e.message.split('\n')[0]}`); } };
  await page.until(() => window.__bw?.game?.mode === 'title', 'the title screen');
  await page.eval(() => { window.go = () => { const { game } = __bw; game.start(7); window.r = game.run; __bw.input.read = () => ({ throttle: 1, brake: 0, steer: 0, lean: 0, boost: false, ...window.keys }); window.keys = {}; const d = window.dmg ||= __bw.BW.damage; __bw.BW.damage = (a, t, ...b) => { if (t !== 'player') d(a, t, ...b); }; }; go(); });
  await page.sleep(1200);
  await check('post: glow runs at high quality and is skipped at low', async () => {
    const [hi, lo] = await page.eval(async () => { const q = __bw.quality, wait = () => new Promise(d => requestAnimationFrame(() => requestAnimationFrame(d))); q.set('high'); await wait(); const a = __bw.post.ran; await wait(); const hi = __bw.post.ran - a; q.set('low'); await wait(); const b = __bw.post.ran; await wait(); const lo = __bw.post.ran - b; q.set('high'); return [hi, lo]; }); assert.ok(hi > 0); assert.equal(lo, 0);
  });
  await check('effects: a sunk rival leaves fire, smoke, embers, a shock ring and delayed blasts', async () => {
    const n = await page.eval(() => { const { fx } = __bw, c = fx.count(), v = r.addRival('racer', r.s + 16, r.lat + 5); dmg(r, v, 999, 'player'); for (const e of r.drainEvents()) __bw.game.event(e); const d = fx.count(); return { fire: d.fire - c.fire, smoke: d.smoke - c.smoke, ember: d.ember - c.ember, spray: d.spray - c.spray, rings: d.rings, later: d.later }; });
    for (const k in n) assert.ok(n[k] > 0, k);
  });
  await check('effects: delayed blasts move with the world shift', async () => { const d = await page.eval(() => { const { fx, game } = __bw; fx.after(5, { x: 1, y: 0, z: 2 }, () => {}); const q = fx.queue[fx.queue.length - 1], z = q.p.z; game.event({ type: 'shift', dx: 0, dz: 9000 }); const m = q.p.z - z; game.event({ type: 'shift', dx: 0, dz: -9000 }); return m; }); assert.equal(d, 9000); });
  await check('world: distant coast surrounds the route, keeps clear of it and moves with the shift', async () => {
    const o = await page.eval(() => { const { far, game } = __bw, p = game.run.craft.pos; const t = [...far.tiles.values()].filter(t => t.group); const gap = () => Math.min(...t.map(t => Math.abs(t.group.position.x - p.x) - t.near)); const a = gap(), x = p.x; p.x += 5000; far.update(game.run); const b = gap(); p.x = x; const z = t[0].group.position.z; game.event({ type: 'shift', dx: 0, dz: 9000 }); const m = t[0].group.position.z - z; game.event({ type: 'shift', dx: 0, dz: -9000 }); return { n: t.length, a, b, m }; });
    assert.ok(o.n >= 5, `${o.n} tiles`); assert.ok(o.a >= -1 && o.b >= -1, `gap ${o.a} ${o.b}`); assert.equal(o.m, 9000);
  });
  await check('world: gulls fly near the rider', async () => { const n = await page.eval(() => __bw.far.birds.count); assert.ok(n > 5); });
  assert.equal(fails.length, 0, '\n' + fails.join('\n'));
};
