// The title, then every chamber's first view.
export default async ({ page, opt }) => {
  await page.start(); await page.sleep(2500); console.log(await page.shot('title')); console.log('load ms', await page.eval(() => Math.round(__fracture.loadMs)), 'renderer', await page.eval(() => { const g = __fracture.renderer.gl.getContext(), e = g.getExtension('WEBGL_debug_renderer_info'); return g.getParameter(e.UNMASKED_RENDERER_WEBGL); }));
  for (const i of (opt.of || '0,1,2,3,4,5,6,7').split(',').map(Number)) { await page.eval(async i => { __fracture.input.lock = () => {}; await __fracture.play(i); }, i); await page.sleep(2200); await page.shot(`open-${i + 1}`); const f = await page.eval(() => { const f = __fracture.frames.slice(-60).sort((a, b) => a - b), r = __fracture.renderer; return `median ${f[30].toFixed(1)} ms, calls ${r.gl.info.render.calls}, tris ${r.gl.info.render.triangles}, ${r.width}x${r.height}`; }); console.log(i + 1, f); }
};
