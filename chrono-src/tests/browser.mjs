// Plays the real game in headless Chrome, with no added packages.
// node tests/browser.mjs <scenario> [--chamber=0] [--secret] [--every=8] [--quality=high] [--size=1280x720] [--dist] [--url=http://host/chrono] [--headed] [--timeout=100]
import { spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { createServer, preview } from 'vite';

const root = fileURLToPath(new URL('..', import.meta.url)), [name, ...rest] = process.argv.slice(2);
const opt = Object.fromEntries(rest.map(a => { const [, k, v] = a.match(/^--([^=]+)=?(.*)$/s); return [k, v || '1']; }));
const [width, height] = (opt.size || '1280x720').split('x').map(Number), shots = process.env.SHOTS || join(root, 'shots'); mkdirSync(shots, { recursive: true });
const cache = mkdtempSync(join(tmpdir(), 'chrono-vite-'));
const server = opt.dist ? await preview({ root, logLevel: 'error', preview: { port: 0, host: '127.0.0.1' } }) : await (await createServer({ root, cacheDir: cache, logLevel: 'error', server: { port: 0, host: '127.0.0.1', hmr: false, watch: null }, optimizeDeps: { include: ['three', 'three/addons/loaders/GLTFLoader.js', 'three/addons/utils/SkeletonUtils.js'] } })).listen();
const base = opt.url?.replace(/\/$/, '') || `http://127.0.0.1:${server.httpServer.address().port}`;   // --url plays a copy served elsewhere, such as the arcade's
const profile = mkdtempSync(join(tmpdir(), 'chrono-chrome-'));
const chrome = spawn(process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', [...(opt.headed ? [] : ['--headless=new']), '--remote-debugging-pipe', `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', '--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-backgrounding-occluded-windows', ...(opt.free ? ['--disable-gpu-vsync', '--disable-frame-rate-limit'] : []), ...(opt.nogl ? ['--disable-3d-apis'] : []), `--window-size=${width},${height}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });

let id = 0, buf = '', session; const waiting = new Map(), errors = [];
chrome.stdio[4].on('data', d => { buf += d; let i; while ((i = buf.indexOf('\0')) >= 0) { const m = JSON.parse(buf.slice(0, i)); buf = buf.slice(i + 1); if (m.id) { const w = waiting.get(m.id); waiting.delete(m.id); m.error ? w.no(new Error(m.error.message)) : w.ok(m.result); } else if (m.method === 'Runtime.exceptionThrown') { const e = m.params.exceptionDetails; errors.push(e.exception?.description || e.text); } else if (m.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(m.params.type)) errors.push(m.params.args.map(a => a.value ?? a.description).join(' ').slice(0, 1800)); else if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error' && !m.params.entry.url?.endsWith('/favicon.ico')) errors.push(m.params.entry.text + ' ' + (m.params.entry.url || '')); } });
const send = (method, params = {}, s = session) => new Promise((ok, no) => { waiting.set(++id, { ok, no }); chrome.stdio[3].write(JSON.stringify({ id, method, params, sessionId: s }) + '\0'); });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const page = {
  base, errors, send, sleep, width, height,
  async goto(p) { await send('Page.navigate', { url: base + p }); await sleep(300); },
  async eval(fn, ...args) { const r = await send('Runtime.evaluate', { expression: typeof fn === 'string' ? fn : `(${fn})(...${JSON.stringify(args)})`, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error('in page: ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text)); return r.result.value; },
  async until(fn, what = String(fn), ms = 40000) { const end = Date.now() + ms; while (Date.now() < end) { if (await page.eval(fn).catch(() => false)) return; await sleep(100); } throw new Error(`timed out waiting for: ${what}`); },
  async shot(n) { const r = await send('Page.captureScreenshot', { format: 'jpeg', quality: 88 }), f = join(shots, `${n}.jpg`); writeFileSync(f, Buffer.from(r.data, 'base64')); return f; },
  async key(type, code, key = code) { await send('Input.dispatchKeyEvent', { type: type === 'down' ? 'keyDown' : 'keyUp', code, key }); },
  async tap(code, key) { await page.key('down', code, key); await sleep(70); await page.key('up', code, key); await sleep(70); },
  async click(sel) { const p = await page.eval(s => { const e = document.querySelector(s), r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, sel); for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: p[0], y: p[1], button: type === 'mouseMoved' ? 'none' : 'left', clickCount: 1 }); await sleep(120); },
  async start(save) { if (save) { await page.goto('/?debug'); await page.eval(s => localStorage.setItem('chrono-save', s), save); } await page.goto('/?debug'); await page.until(() => window.__chrono?.loaded, 'the game to load', 15000); },
};
let done = false; const limit = setTimeout(() => finish(new Error('scenario timed out')), (Number(opt.timeout) || 60) * 1000);
async function finish(err) {
  if (done) return; done = true; clearTimeout(limit); const bad = err || (errors.length && !opt.nogl ? new Error('page errors:\n' + [...new Set(errors)].slice(0, 5).join('\n')) : null); const label = `${name}${opt.chamber ? ' ' + opt.chamber : ''}${opt.secret ? ' secret' : ''}`;
  console.log(bad ? `FAIL ${label}\n${bad.stack.slice(0, 3500)}` : `PASS ${label}`); if (err && errors.length) console.log('page errors:\n' + [...new Set(errors)].slice(0, 5).join('\n'));
  chrome.kill(); server.close?.(); server.httpServer.close(); await sleep(300); for (const d of [profile, cache]) rmSync(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); process.exit(bad ? 1 : 0);
}
chrome.on('error', finish);
try {
  const { targetInfos } = await send('Target.getTargets', {}, undefined); session = (await send('Target.attachToTarget', { targetId: targetInfos.find(t => t.type === 'page').targetId, flatten: true }, undefined)).sessionId;
  await Promise.all([send('Page.enable'), send('Runtime.enable'), send('Log.enable')]); if (!opt.headed) await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  await (await import(`./browser/${name}.mjs`)).default({ page, assert, opt }); finish();
} catch (e) { finish(e); }
