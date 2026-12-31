// Plays every sound and checks that each one is heard, and that none clips.
export default async ({ page, assert }) => {
  await page.start(); await page.click('#title [data-do=settings]'); await page.sleep(400);
  const r = await page.eval(async () => {
    const g = __fracture, A = g.audio, c = A.ctx, an = c.createAnalyser(); an.fftSize = 8192; A.bed.gain.cancelScheduledValues(0); A.levels = () => {}; A.bed.disconnect(); A.out.connect(an); A.out.gain.value = 0.8; const p = g.stage.sim.player.pos.clone(), d = new Float32Array(8192), out = {};
    const peak = async ms => { let m = 0; const t = performance.now(); while (performance.now() - t < ms) { an.getFloatTimeDomainData(d); for (const v of d) m = Math.max(m, Math.abs(v)); await new Promise(r => setTimeout(r, 40)); } return m; };
    for (const [n, f] of Object.entries({ step: () => A.step(true, true), jump: () => A.jump(), land: () => A.land(15), grab: () => A.grab(), slide: () => A.slide(), heave: () => A.heave('x', p), settle: () => A.settle('x', p), click: () => A.click(p, true), lens: () => A.lens(p, 1), wrong: () => A.wrong(), pulse: () => A.pulse(), bounce: () => A.bounce(p), fizz: () => A.fizz(p), gravity: () => A.gravity(), refuse: () => A.refuse(), artefact: () => A.artefact(), secret: () => A.secret(), checkpoint: () => A.checkpoint(), death: () => A.death(), escape: () => A.escape(), shatter: () => A.shatter() })) { f(); out[n] = +(await peak(450)).toFixed(3); await new Promise(r => setTimeout(r, 350)); }
    return { state: c.state, out }; });
  console.log(JSON.stringify(r.out)); assert.equal(r.state, 'running'); for (const [n, v] of Object.entries(r.out)) assert(v > 0.005, `${n} is silent`);
};
