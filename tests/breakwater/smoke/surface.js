// Surfaces and light: material maps, HDR glow, occlusion, soft shadows, reflections, scattering, the ski and the rider
export default async ({ page, assert, opt }) => {
  const fails = [], check = async (name, f) => { if (opt.only && !name.includes(opt.only)) return; try { await f(); } catch (e) { fails.push(`${name}: ${e.message.split('\n').slice(0, 3).join(' ')}`); } };
  await page.until(() => window.__bw?.game?.mode === 'title', 'the title screen');
  await page.eval(() => {
    window.wait = ms => new Promise(d => setTimeout(d, ms)); window.frames = async n => { for (let i = 0; i < n; i++) await new Promise(requestAnimationFrame); };
    window.go = (seed = 7) => { __bw.game.start(seed); window.r = __bw.game.run; r.guard = 0; __bw.input.read = () => ({ throttle: .6, brake: 0, steer: 0, lean: 0 }); const d = window.dmg ||= __bw.BW.damage; __bw.BW.damage = (a, t, ...b) => { if (t !== 'player') d(a, t, ...b); }; };
    window.city = () => { const { BW, game } = __bw; let seed = 1; for (; ; seed++) { const q = new BW.Route(seed); q.ensure(1500); if (q.at(1500).zone === 'city') break; } go(seed); for (let s = 0; s < 1700; s += 200) r.route.ensure(s); r.s = 1500; r.field.recentre(1500, true); r.righten(r.craft, 1500, r.route.pathAt(1500)); __bw.snapCamera(); };
    // half-float target -> plain numbers
    window.read = t => { const { THREE, renderer } = __bw, n = t.width * t.height * 4, a = new Uint16Array(n); renderer.readRenderTargetPixels(t, 0, 0, t.width, t.height, a); return Float32Array.from(a, THREE.DataUtils.fromHalfFloat); };
  });
  await check('start: a ride compiles no new materials, so it opens without a freeze', async () => {
    await page.sleep(2500);
    const o = await page.eval(async () => { const own = () => new Set(__bw.renderer.info.programs.filter(p => !/^PMREM/.test(p.name)).map(p => p.id)), a = own(); city(); r.addRival('racer', r.s + 25, r.lat + 4); r.addRival('gunboat', r.s + 60, r.lat); __bw.input.read = () => ({ throttle: 1, brake: 0, steer: 0, lean: 0, fire: true, rocket: true, mine: true }); await wait(2500); go(5); await wait(3500); return [...own()].filter(id => !a.has(id)).length; });
    assert.equal(o, 0);
  });
  await check('maps: every surface layer has its own relief, roughness and occlusion', async () => {
    const o = await page.eval(() => { const { data, width: w, height: h, depth } = __bw.surf.tex.image, range = (l, c) => { let a = 255, b = 0; for (let i = 0; i < w * h; i++) { const v = data[(l * w * h + i) * 4 + c]; a = Math.min(a, v); b = Math.max(b, v); } return b - a; }; return Array.from({ length: depth }, (_, l) => [Math.max(range(l, 0), range(l, 1)), range(l, 2), range(l, 3)]); });
    assert.ok(o.length >= 8, `${o.length} layers`); o.forEach((l, i) => assert.ok(l[0] > 20 && l[1] > 8 && l[2] > 8, `layer ${i}: ${l}`));
  });
  await check('glow: light is kept above white, and lamps bleed into what is next to them', async () => {
    await page.eval(() => { __bw.quality.set('high'); __bw.demoWeather(.93, 'clear'); go(); });
    const o = await page.eval(async () => { await wait(1500); const { post } = __bw; let top = 0; for (const v of read(post.scene)) if (v < 1e4) top = Math.max(top, v); let glow = 0; for (const v of read(post.t[0])) glow = Math.max(glow, v); return { top, glow }; });
    assert.ok(o.top > 1.5, `brightest ${o.top}`); assert.ok(o.glow > .1, `glow ${o.glow}`);
  });
  await check('occlusion: corners darken, open sky does not, and low quality skips it', async () => {
    const o = await page.eval(async () => { __bw.demoWeather(.42, 'clear'); go(); await wait(2200); const { post, quality } = __bw, t = post.ao, d = read(t), at = (x, y) => d[((y * t.height | 0) * t.width + (x * t.width | 0)) * 4]; let min = 1; for (let i = 0; i < d.length; i += 4) min = Math.min(min, d[i]); const sky = at(.5, .95), n = post.aoRan; quality.set('low'); await frames(3); const m = post.aoRan; await frames(5); const low = post.aoRan - m; quality.set('high'); return { min, sky, n, low }; });
    assert.ok(o.min < .7, `darkest ${o.min}`); assert.ok(o.sky > .98, `sky ${o.sky}`); assert.ok(o.n > 0); assert.equal(o.low, 0);
  });
  await check('shadows: the ski shades the sea in sun and moonlight, and not when a storm hides both', async () => {
    const o = await page.eval(async () => { const { shade, demoWeather, BW } = __bw; demoWeather(.42, 'clear'); go(); await wait(1500); const day = shade.on.value, texture = !!shade.near.value && !!shade.far.value; demoWeather(.42, 'storm'); await frames(4); const night = shade.on.value; demoWeather(.42, 'clear'); return { day, texture, night }; });
    assert.ok(o.day > .5 && o.texture, JSON.stringify(o)); assert.ok(o.night < .1, `storm ${o.night}`);
  });
  await check('reflections: the city is mirrored in the water, with a cheaper version at low quality', async () => {
    const o = await page.eval(async () => { const { mirror, quality, ocean } = __bw; city(); await wait(1500); const d = read(mirror.target); let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > .5) n++; const share = n / (d.length / 4), boxes = ocean.u.uBoxN.value; quality.set('low'); await frames(4); const low = [ocean.u.uMirrorOn.value, ocean.u.uBoxN.value]; quality.set('high'); return { share, boxes, low }; });
    assert.ok(o.share > .1, `share ${o.share}`); assert.equal(o.boxes, 0); assert.equal(o.low[0], 0); assert.ok(o.low[1] > 0, 'box reflections come back');
  });
  await check('ski: finely modelled from many kinds of material', async () => {
    const o = await page.eval(async () => { go(); await wait(200); const g = __bw.game.me.ski.children[0].geometry, k = new Set(), a = g.attributes.aS; for (let i = 0; i < a.count; i++) k.add(Math.floor(a.getX(i))); return { tris: (g.index ? g.index.count : g.attributes.position.count) / 3, kinds: k.size, bad: g.attributes.position.array.some(v => !isFinite(v)) || g.attributes.normal.array.some(v => !isFinite(v)) }; });
    assert.ok(o.tris > 12000 && o.tris < 60000, `${o.tris} triangles`); assert.ok(o.kinds >= 6, `${o.kinds} materials`); assert.equal(o.bad, false);
  });
  await check('rider: one skinned body whose hands hold the grips and whose limbs keep their length', async () => {
    const o = await page.eval(async () => { go(); await wait(600); const { THREE } = __bw, me = __bw.game.me, m = me.rider.mesh, J = me.rider.joints; const len = []; const v = new THREE.Vector3(); let far = 0;
      for (const p of [{}, { lean: 1, crouch: 1 }, { lean: -1, stand: 1, turn: .4 }, { kick: 1 }, { brake: 1 }, { ragdoll: 1.3 }]) { me.rider.pose(p); me.group.updateMatrixWorld(true); m.skeleton.update(); len.push(J.sL.distanceTo(J.eL) + J.eL.distanceTo(J.gL), J.hR.distanceTo(J.kR) + J.kR.distanceTo(J.fR)); for (let i = 0; i < m.geometry.attributes.position.count; i += 7) { m.getVertexPosition(i, v); far = Math.max(far, v.distanceTo(J.hip)); } }
      me.rider.pose({}); const grip = new THREE.Vector3(), bars = me.ski.userData.bars; bars.rotation.y = 0; me.ski.rotation.set(0, 0, 0); grip.set(.36, .03, 0).add(bars.position); return { skinned: m.isSkinnedMesh, verts: m.geometry.attributes.position.count, len, far, grip: J.gR.distanceTo(grip), meshes: me.rider.group.children.filter(c => c.isMesh && c.visible).length }; });
    assert.ok(o.skinned && o.verts > 5000, `${o.verts} vertices`); assert.ok(o.meshes === 1, `${o.meshes} meshes`); assert.ok(o.far < 1.5 && o.far > .5, `reach ${o.far}`); assert.ok(o.grip < .07, `hand off the grip by ${o.grip}`);
    o.len.forEach((l, i) => assert.ok(i % 2 ? Math.abs(l - .84) < .02 : Math.abs(l - .6) < .02, `limb ${i} ${l}`));
  });
  await check('auto quality: keeps the effects when the processor is the slow part, and drops them when graphics are', async () => {
    const o = await page.eval(() => { const q = __bw.quality, w = q.watch, slow = cpu => { q.set('auto'); for (let i = 0; i < 4000; i++) w.call(q, .03, cpu); return [q.index, __bw.post.on, __bw.mirror.on]; }; q.watch = () => {}; const cpu = slow(.02), gpu = slow(.004); q.watch = w; q.set('high'); return { cpu, gpu }; });
    assert.ok(o.cpu[0] >= 2 && o.cpu[1] && o.cpu[2], `processor ${o.cpu}`); assert.equal(o.gpu[0], 0);
  });
  await check('skin and waves let light through', async () => { const o = await page.eval(() => ({ skin: __bw.surf.kinds.skin !== undefined && /scatter/.test(__bw.surf.glsl), sea: /scatter/.test(__bw.ocean.mesh.material.fragmentShader) })); assert.ok(o.skin && o.sea, JSON.stringify(o)); });
  assert.equal(fails.length, 0, '\n' + fails.join('\n'));
};
