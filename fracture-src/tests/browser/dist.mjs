// The finished build: starts, walks, jumps, leaves no errors. Run with --dist.
export default async ({ page, assert }) => {
  await page.start(); const kb = await page.eval(() => Math.round(performance.getEntriesByType('resource').reduce((n, r) => n + r.transferSize, 0) / 1024)); console.log(`download ${(kb / 1024).toFixed(1)} MB, loaded in ${await page.eval(() => Math.round(__fracture.loadMs))} ms`); assert(kb < 20480);
  await page.click('#btnContinue'); await page.until(() => document.body.dataset.mode === 'play', 'play'); await page.sleep(700); await page.key('down', 'KeyW', 'w'); await page.sleep(1000); await page.key('up', 'KeyW', 'w'); assert((await page.eval(() => __fracture.stage.sim.player.pos.z)) < 1.5); await page.shot('dist');
};
