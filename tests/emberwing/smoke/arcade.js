// The arcade menu: four cards fit, and key 4 starts this game.
export default async ({ page, assert }) => {
  await page.until(() => window.__ew?.mode === 'title', 'the title screen', 50000);
  for (const [w, h] of [[1280, 720], [900, 700], [390, 844]]) { await page.size(w, h); await page.goto('/index.html'); await page.sleep(500); const r = await page.eval(() => [...document.querySelectorAll('.card')].map(c => { const b = c.getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom].map(Math.round); })); assert.equal(r.length, 4); console.log(w, JSON.stringify(r)); await page.shot('menu' + w); for (const b of r) assert.ok(b[0] >= 0 && b[1] >= 0 && b[2] <= w && b[3] <= h, `card outside ${w}x${h}: ${b}`); }
  await page.key('down', 'Digit4', '4'); await page.key('down', 'Enter'); await page.until(() => location.pathname.includes('emberwing'), 'the game to open');
  await page.until(() => document.body.dataset.mode === 'title', 'a normal start, without debug', 40000);
};
