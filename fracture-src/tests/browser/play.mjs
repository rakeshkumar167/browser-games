import { build } from 'rolldown';
import { fileURLToPath } from 'node:url';
const at = p => JSON.stringify(fileURLToPath(new URL(p, import.meta.url)));
// The player's own Three.js would warn about the game's.
const bundle = async () => 'delete window.__THREE__;' + (await build({ input: 'bot', write: false, logLevel: 'silent', output: { format: 'iife', name: '__bot' }, plugins: [{ name: 'bot', resolveId: id => (id === 'bot' ? id : null), load: id => (id === 'bot' ? `export * from ${at('../bot.ts')}; export { LEVELS } from ${at('../../src/levels/temple/index.ts')};` : null) }] })).output[0].code + ';void 0';
// Plays one chamber from its first step to the results screen, with key and mouse events on the page.
export default async ({ page, assert, opt }) => {
  const i = Number(opt.chamber || 0), q = opt.quality || 'high'; await page.start(); await page.eval(() => { const s = document.createElement('style'); s.textContent = '*{transition:none!important}'; document.head.append(s); });
  await page.eval(q => { const g = __fracture, s = document.createElement('select'); void s; g.save.data.settings.quality = q; g.settings(); }, q);
  if (opt.url) await page.eval(await bundle());   // a built copy has no sources to import, so bring the scripted player along
  await page.eval(async (i, secret) => {
    const g = __fracture, { Bot, ROUTES } = window.__bot ?? await import('/tests/bot.ts'), { LEVELS } = window.__bot ?? await import('/src/levels/temple/index.ts'); g.manual = true; g.input.lock = () => {}; const p = g.play(i); await p; const sim = g.stage.sim, bot = new Bot(sim); bot.eye = () => g.cam.aim.clone(); const id = LEVELS[i].id;
    const keys = g.input.keys, held = new Set(), K = (t, a) => dispatchEvent(new KeyboardEvent(t, { code: keys[a], bubbles: true, cancelable: true })), k = 0.0022; window.__t = 0; const turn = (a, b) => { const d = b - a; return Math.atan2(Math.sin(d), Math.cos(d)); };
    window.__route = ROUTES[id][secret ? 'secret' : 'main'](bot);
    window.__run = async frames => { for (let n = 0; n < frames; n++) { if (sim.done) { g.advance(1 / 60, false); if (g.ui.mode === 'complete') return 'complete'; continue; } const f = g.film > 0 ? { value: { hold: [], yaw: sim.player.yaw, pitch: sim.player.pitch } } : __route.next(); if (f.done) { g.advance(1 / 60, false); continue; }
      const want = new Set(f.value.hold); for (const a of held) if (!want.has(a)) { K('keyup', a); held.delete(a); } for (const a of want) if (!held.has(a)) { K('keydown', a); held.add(a); }
      const dx = -turn(sim.player.yaw, f.value.yaw) / k, dy = -(f.value.pitch - sim.player.pitch) / k; for (let a = Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 500) || 1, m = 0; m < a; m++) dispatchEvent(new MouseEvent('mousemove', { movementX: Math.round(dx / a), movementY: Math.round(dy / a), buttons: 1 }));
      g.advance(1 / 60, n === frames - 1); __t++; } return ''; };
  }, i, !!opt.secret);
  const every = Number(opt.every || 0); let state = '', n = 0;
  for (; !state && n < 400; n++) { state = await page.eval(f => __run(f), every ? Math.round(every * 60) : 300); if (every) await page.shot(`c${i + 1}${opt.secret ? 's' : ''}-${String(n).padStart(2, '0')}`); if (await page.eval(() => __t) > 60 * 200) break; }
  const r = await page.eval(() => ({ mode: document.body.dataset.mode, run: __fracture.stage.sim.run, saved: JSON.parse(localStorage.getItem('fracture-save') || 'null'), medal: document.getElementById('cMedal').textContent }));
  console.log(`chamber ${i + 1}: ${r.run.time.toFixed(1)} s, ${r.run.moves} moves, ${r.run.deaths} falls, artefact ${r.run.artefact}, secret ${r.run.secret}, ${r.medal}`);
  assert.equal(r.mode, 'complete'); assert.equal(r.run.deaths, 0); if (opt.secret) assert(r.run.secret); else assert(r.run.artefact); await page.sleep(1300); await page.eval(() => { __fracture.manual = false; }); await page.sleep(1500); if (every) await page.shot(`c${i + 1}${opt.secret ? 's' : ''}-done`);
};
