// The height maps on the graphics card must match the JavaScript heights after long, twisting flight: smoke.mjs maps --game=emberwing "--query=debug&scale=.4"
export default async ({ page, assert }) => {
  await page.until(() => window.__ew?.mode === 'title', 'the title screen', 50000);
  const r = await page.eval(() => { const e = __ew, out = []; e.act.start(); e.hold = true; e.auto = false; e.hunt.hostile = false; const gl = e.renderer.getContext(); while (gl.getError()); let bad = 0, n = 0, worst = 0, off = 0;
    for (let leg = 0; leg < 6; leg++) { e.auto = leg % 2 === 0; e.force.roll = leg % 2 ? (leg % 4 === 1 ? 1 : -1) : undefined; if (e.force.roll === undefined) delete e.force.roll; for (let i = 0; i < 400; i++) { e.s.pos[1] = Math.max(e.s.pos[1], 250); e.advance(1 / 60); e.picture(1 / 60); const L = e.terrain.levels[0]; off = Math.max(off, Math.abs(e.s.pos[0] - L.cx), Math.abs(e.s.pos[2] - L.cz)); }
      for (let k = 0; k < 8; k++) for (let j = 0; j < 60; j++) { const p = e.terrain.probe(k, j < 20 ? [0, 1, 1022, 1023][j % 4] : Math.random() * 1024 | 0, Math.random() * 1024 | 0); if (k > 2) { n++; if (!Number.isFinite(p.h)) bad++; continue; } const d = Math.abs(p.h - e.terrainHeight(p.x, p.z)); n++; worst = Math.max(worst, d); if (!(d < 1.5)) bad++; } }
    return { n, bad, worst: +worst.toFixed(2), off: Math.round(off), err: gl.getError() }; }); console.log(JSON.stringify(r)); assert.equal(r.err, 0); assert.equal(r.bad, 0); assert.ok(r.off < 120, 'maps keep up');
};
