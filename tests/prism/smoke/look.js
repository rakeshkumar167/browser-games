// Pictures of the title and levels, at the start and solved. --only=1,2,3 picks levels (0 is the title), --mobile is a phone.
// Run a few groups side by side to save time.
export default async ({ page, opt }) => {
  const only = opt.only ? opt.only.split(',').map(Number) : Array.from({ length: 13 }, (_, i) => i), tag = opt.mobile ? 'm' : '';
  if (opt.mobile) await page.size(390, 844, true);
  await page.until(() => window.__prism?.mode === 'title', 'the title', 60000);
  for (const n of only) { if (!n) { await page.sleep(2000); await page.shot(tag + 'title'); continue; }
    await page.eval(i => __prism.open(i), n - 1); await page.sleep(1200); await page.shot(`${tag}${n}a`);
    await page.eval(() => { const d = __prism; d.pieces.select(d.level.pieces.findIndex(p => p.turn)); for (const m of d.solutionMoves(d.level)) d.commit(m.i, m); }); await page.sleep(450); await page.shot(`${tag}${n}b`); await page.until(() => __prism.mode === 'done', 'the end panel'); if (n === 1) { await page.sleep(400); await page.shot(`${tag}${n}c`); } }
};
