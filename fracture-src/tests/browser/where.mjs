// Where the frame goes: turns one part off at a time. Run it alone, with --free.
export default async ({ page, opt }) => {
  await page.start(); await page.eval(async i => { __fracture.input.lock = () => {}; await __fracture.play(i); __fracture.manual = true; }, Number(opt.chamber || 4)); await page.sleep(500);
  const r = await page.eval(async () => {
    const g = __fracture, R = g.renderer, gl = R.gl.getContext(), px = new Uint8Array(4), out = [];
    const time = async () => { const p = g.stage.sim.player; const run = n => { const t = performance.now(); for (let i = 0; i < n; i++) { p.yaw += 0.2; g.advance(1 / 60); } gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return (performance.now() - t) / n; }; run(4); return run(32).toFixed(1); };
    const lights = []; g.scene.traverse(o => { if (o.isPointLight) lights.push(o); });
    const say = async (n, on, off) => { on(); const t = await time(); off(); await new Promise(r => setTimeout(r, 30)); out.push(`${n}: ${t}`); };
    await say('all', () => {}, () => {}); await say('no shadow pass', () => { R.gl.shadowMap.autoUpdate = false; }, () => { R.gl.shadowMap.autoUpdate = true; });
    await say(`no point lights (${lights.length})`, () => lights.forEach(l => { l.visible = false; }), () => lights.forEach(l => { l.visible = true; })); await say('no vista', () => { g.stage.vista.group.visible = false; }, () => { g.stage.vista.group.visible = true; });
    await say('no chamber', () => { g.stage.view.group.visible = false; }, () => { g.stage.view.group.visible = true; });
    for (const k of ['ao', 'rays', 'bloom']) await say(`no ${k}`, () => R.skip.add(k), () => R.skip.delete(k)); await say('no depth first', () => g.scene.traverse(o => { if (o.userData.depth) o.visible = false; }), () => g.scene.traverse(o => { if (o.userData.depth) o.visible = true; })); await say('sharpness 1', () => g.scene.traverse(o => { for (const k of ['map', 'normalMap', 'roughnessMap']) if (o.material?.[k]) { o.material[k].anisotropy = 1; o.material[k].needsUpdate = true; } }), () => {}); const s = R.quality; await say('medium', () => { R.quality = 'medium'; R.resize(innerWidth, innerHeight); }, () => { R.quality = s; R.resize(innerWidth, innerHeight); }); await say('low', () => { R.quality = 'low'; R.resize(innerWidth, innerHeight); }, () => { R.quality = s; R.resize(innerWidth, innerHeight); });
    const f = g.renderer.render; await say('no drawing (game only)', () => { R.render = () => {}; }, () => { R.render = f; }); return out;
  }); console.log(r.join('\n'));
};
