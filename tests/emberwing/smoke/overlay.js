// What the display on top of the picture costs, on a double-density screen: smoke.mjs overlay --game=emberwing "--query=debug&scale=.55" --size=1728x1000
export default async ({ page, opt }) => {
  await page.send('Emulation.setDeviceMetricsOverride', { width: innerW(opt), height: innerH(opt), deviceScaleFactor: 2, mobile: false });
  await page.until(() => window.__ew?.mode === 'title', 'the title screen', 50000); await page.key('down', 'Enter'); await page.key('up', 'Enter');
  await page.eval(() => { const e = __ew; e.auto = true; if (e.life) { e.hunt.level = 6; e.hunt.grace = 0; setInterval(() => { e.life.health = 100; }, 100); } }); await page.sleep(9000);
  const S = { all: '', 'no overlay': '#hud,#marks,#wound,#toast,#veil,.bars{display:none!important}', 'no wound': '#wound{display:none!important}', 'no radar': '#radar{display:none!important}', 'no marks': '#marks{display:none!important}', 'no list': '#hunters{display:none!important}', 'no hud': '#hud{display:none!important}', 'no veil/bars': '#veil,.bars{display:none!important}' }, out = {};
  await page.eval(() => { const s = document.createElement('style'); s.id = 'try'; document.head.append(s); }); for (let k = 0; k < 3; k++) for (const [n, css] of Object.entries(S)) { const f = await page.eval(css => new Promise(done => { document.getElementById('try').textContent = css; setTimeout(() => { let c = 0, a = performance.now(); const f = t => { c++; t - a < 1500 ? requestAnimationFrame(f) : done(c / (t - a) * 1000); }; requestAnimationFrame(f); }, 200); }), css); (out[n] ||= []).push(Math.round(f)); }
  for (const [n, v] of Object.entries(out)) console.log(n.padEnd(14), v.join(' '));
};
const innerW = o => +(o.size || '1728x1000').split('x')[0], innerH = o => +(o.size || '1728x1000').split('x')[1];
