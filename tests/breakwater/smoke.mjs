// Runs a scenario against the real game in headless Chrome, with no added packages.
// node tests/breakwater/smoke.mjs <scenario> [--game=breakwater] [--query=debug] [--timeout=60] [--headed] [--size=1280x720]
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, extname, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const root = fileURLToPath(new URL('../../', import.meta.url));
const [name, ...rest] = process.argv.slice(2);
const opt = Object.fromEntries(rest.map(a => { const [, k, v = '1'] = a.match(/^--([^=]+)=?(.*)$/s); return [k, v || '1']; }));
const [width, height] = (opt.size || '1280x720').split('x').map(Number);
const game = opt.game || 'breakwater';
const shots = process.env.BW_SHOTS || join(tmpdir(), 'breakwater-shots');
mkdirSync(shots, { recursive: true });

const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const server = createServer((q, r) => {
  let p = normalize(decodeURIComponent(q.url.split('?')[0]));
  if (p.endsWith('/')) p += 'index.html';
  if (p === '/favicon.ico') { r.writeHead(204); return r.end(); }
  const f = join(root, p);
  if (!f.startsWith(root) || !existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': types[extname(f)] || 'application/octet-stream' }); r.end(readFileSync(f));
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const base = opt.site || `http://127.0.0.1:${server.address().port}`;   // --site=https://... tests a published copy

const profile = mkdtempSync(join(tmpdir(), 'bw-chrome-'));
const bin = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const chrome = spawn(bin, [...(opt.headed ? [] : ['--headless=new']), '--remote-debugging-pipe', `--user-data-dir=${profile}`,
  '--no-first-run', '--no-default-browser-check', '--mute-audio', '--autoplay-policy=user-gesture-required',
  '--disable-backgrounding-occluded-windows', `--window-size=${width},${height}`, 'about:blank'],
  { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });

let id = 0, buf = ''; const waiting = new Map(), errors = []; let session;
chrome.stdio[4].on('data', d => {
  buf += d; let i;
  while ((i = buf.indexOf('\0')) >= 0) {
    const m = JSON.parse(buf.slice(0, i)); buf = buf.slice(i + 1);
    if (m.id) { const w = waiting.get(m.id); waiting.delete(m.id); m.error ? w.no(new Error(m.error.message)) : w.ok(m.result); }
    else if (m.method === 'Runtime.exceptionThrown') { const e = m.params.exceptionDetails; errors.push(e.exception?.description || e.text); }
    else if (m.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(m.params.type)) errors.push(m.params.args.map(a => a.value ?? a.description).join(' ').slice(0, 1500));
    else if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') errors.push(m.params.entry.text + ' ' + (m.params.entry.url || ''));
  }
});
const send = (method, params = {}, s = session) => new Promise((ok, no) => {
  waiting.set(++id, { ok, no }); chrome.stdio[3].write(JSON.stringify({ id, method, params, sessionId: s }) + '\0');
});
const sleep = ms => new Promise(r => setTimeout(r, ms));
const page = {
  base, errors, send, sleep,
  async goto(path) { await send('Page.navigate', { url: base + path }); await sleep(300); },
  /** Runs a function in the page; arguments must be JSON. */
  async eval(fn, ...args) {
    const r = await send('Runtime.evaluate', { expression: `(${fn})(...${JSON.stringify(args)})`, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error('in page: ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
    return r.result.value;
  },
  async until(fn, what = String(fn), ms = 20000) {
    const end = Date.now() + ms;
    while (Date.now() < end) { if (await page.eval(fn).catch(() => false)) return; await sleep(100); }
    throw new Error(`timed out waiting for: ${what}`);
  },
  async shot(n) { const r = await send('Page.captureScreenshot', { format: 'png' }); const f = join(shots, `${name}-${n}.png`); writeFileSync(f, Buffer.from(r.data, 'base64')); console.log('shot', f); },
  async key(type, code, key = code) { await send('Input.dispatchKeyEvent', { type: type === 'down' ? 'keyDown' : 'keyUp', code, key }); },
  size: (w, h, mobile = false) => send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile }),
};

let failed = null;
const limit = setTimeout(() => finish(new Error('scenario timed out')), (Number(opt.timeout) || 60) * 1000);
let done = false;
async function finish(err) {
  if (done) return; done = true; clearTimeout(limit);
  failed = err || (errors.length ? new Error('page errors:\n' + [...new Set(errors)].slice(0, 6).join('\n')) : null);
  console.log(failed ? `FAIL ${name}\n${failed.stack}` : `PASS ${name}`);
  if (err && errors.length) console.log('page errors:\n' + [...new Set(errors)].slice(0, 6).join('\n'));
  chrome.kill(); server.close(); await sleep(400);
  rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  process.exit(failed ? 1 : 0);
}
chrome.on('error', finish);
try {
  const { targetInfos } = await send('Target.getTargets', {}, undefined);
  session = (await send('Target.attachToTarget', { targetId: targetInfos.find(t => t.type === 'page').targetId, flatten: true }, undefined)).sessionId;
  await Promise.all([send('Page.enable'), send('Runtime.enable'), send('Log.enable')]);
  if (!opt.headed) await page.size(width, height);
  const scenario = (await import(`../${game}/smoke/${name}.js`)).default;
  await page.goto(`/${game}/index.html?${opt.query || 'debug'}`);
  await scenario({ page, assert, opt });
  finish();
} catch (e) { finish(e); }
