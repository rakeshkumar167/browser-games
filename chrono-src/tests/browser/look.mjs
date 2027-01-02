// Pictures of a room: node tests/browser.mjs look --room=0 [--at=x,y,z,yaw,pitch] [--name=x] [--run=seconds]
export default async ({ page, opt }) => {
  await page.start(); if (opt.quality) await page.eval(q => { const g = window.__chrono; g.save.settings.quality = q; g.ui.onSettings(); }, opt.quality); await page.sleep(1500);
  if (opt.title) { console.log(await page.shot('title')); await page.eval(() => window.__chrono.act('select')); await page.sleep(900); console.log(await page.shot('select')); return; }
  const n = Number(opt.room || 0); await page.eval(i => window.__chrono.play(i), n); await page.sleep(Number(opt.run || (opt.at ? 1.2 : 5.2)) * 1000);
  if (opt.echo) { await page.eval(async i => { const [{ Bot }, { levels }] = await Promise.all([import('/tests/bot.ts'), import('/src/levels/index.ts')]); const b = new Bot(levels[i]); b.echo(() => b.path([-4, 0], [-8, -3.4])); window.__chrono.play(i); window.__chrono.script = b.log; }, n); await page.until(() => !window.__chrono.script.length && window.__chrono.room.sim.echoes.length, 'the echo'); await page.sleep(1500); }
  if (opt.hold) await page.eval(id => { const m = window.__chrono.room.sim.mech(id); m.frozen = true; }, opt.hold);
  const shots = opt.at ? opt.at.split('+').map(s => s.split(',').map(Number)) : [null];
  for (const [i, a] of shots.entries()) { if (a) await page.eval(([x, y, z, yaw, pitch]) => { const g = window.__chrono, p = g.room.sim.player; p.place(x, y, z, yaw); g.yaw = yaw; g.pitch = pitch; g.was.set(x, y, z); g.eyeY = y; }, a); await page.sleep(700); console.log(await page.shot(`${opt.name || 'room' + n}-${i}`)); }
};
