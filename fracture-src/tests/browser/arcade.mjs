// The copy inside the arcade: menu card, game, and the way back. Run with --url=http://host/fracture
export default async ({ page, assert }) => {
  await page.goto('/../index.html'); await page.until(() => document.querySelector('.card[href^=fracture]'), 'the arcade menu'); await page.click('.card[href^=fracture]');
  await page.until(() => location.pathname.includes('/fracture/') && document.body.dataset.mode === 'title', 'the title screen'); await page.sleep(600); await page.shot('arcade-title');
  assert.equal(await page.eval(() => getComputedStyle(document.querySelector('.needs')).display), 'none', 'no phone note on a computer');
  await page.click('#arcade'); await page.until(() => document.querySelector('.card[href^=fracture]'), 'the arcade again');
};
