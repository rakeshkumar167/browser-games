// Holding down over open water: the dragon must come low enough to throw up spray. smoke.mjs skim --game=emberwing "--query=debug&scale=1"
import assert from 'node:assert/strict';
export default async ({ page }) => {
  await page.until(() => window.__ew?.mode === 'title', 'the title screen', 50000);
  const r = await page.eval(() => {
    const e = __ew; e.easy = true; e.act.start(); e.hunt.hostile = false; e.day = .37; e.hold = true; document.body.classList.add('bare');
    const wet = (x, z) => { for (let d = -100; d < 1000; d += 50) for (const w of [-120, 0, 120]) if (e.terrainHeight(x + w, z - d) > -3) return false; return true; };
    let at; for (let i = 1; i < 60000 && !at; i++) { const x = e.s.pos[0] + Math.cos(i) * i * 3, z = e.s.pos[2] + Math.sin(i) * i * 3; if (wet(x, z)) at = [x, z]; } if (!at) return null;
    e.jump(at[0], 40, at[1], 0); e.auto = false; Object.assign(e.force, { pitch: -1, roll: 0, hold: true }); let low = 1e9; const late = [];
    for (let i = 0; i < 720; i++) { e.advance(1 / 60); low = Math.min(low, e.s.pos[1]); if (i > 480) late.push(e.s.pos[1]); if (i > 600 || i % 10 === 0) e.picture(1 / 60); }
    return { low, high: Math.max(...late), water: e.s.water };
  });
  assert.ok(r, 'open water found'); console.log(JSON.stringify(r)); await page.shot('skim'); assert.ok(r.water && r.high < 5 && r.low > .5);
  await page.eval(() => { const e = __ew; e.eye.setShot(2); for (let i = 0; i < 30; i++) { e.advance(1 / 60); e.picture(1 / 60); } }); await page.shot('skim-side');
};
