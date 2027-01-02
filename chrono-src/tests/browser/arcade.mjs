// The copy inside the arcade: menu card, game, and the way back. Run with --url=http://host/chrono
export default async ({ page, assert }) => {
  await page.goto('/../index.html'); await page.until(() => document.querySelector('.card[href^=chrono]'), 'the arcade menu'); await page.sleep(1500); await page.shot(`menu-${page.width}`); await page.click('.card[href^=chrono]');
  await page.until(() => location.pathname.includes('/chrono/') && document.body.dataset.mode === 'title', 'the title screen'); await page.sleep(600); await page.shot('arcade-title');
  assert.equal(await page.eval(() => getComputedStyle(document.querySelector('.needs')).display), 'none', 'no phone note on a computer');
  await page.click('#arcade'); await page.until(() => document.querySelector('.card[href^=chrono]'), 'the arcade again');
};
