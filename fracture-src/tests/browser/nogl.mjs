// Without WebGL the player is told so. Run with --nogl.
export default async ({ page, assert }) => { await page.goto('/'); await page.until(() => document.body.dataset.mode === 'failed', 'the message'); const t = await page.eval(() => document.getElementById('failText').textContent); assert.match(t, /WebGL 2/); console.log(t); };
