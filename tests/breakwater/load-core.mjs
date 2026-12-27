// Runs the game's pure logic (the <script id="core"> block) in Node.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

export function loadCore() {
  const html = readFileSync(new URL('../../breakwater/index.html', import.meta.url), 'utf8');
  const m = html.match(/<script id="core">([\s\S]*?)<\/script>/);
  if (!m) throw new Error('core script not found');
  const line = html.slice(0, m.index).split('\n').length - 1;
  vm.runInThisContext(m[1], { filename: 'breakwater/index.html', lineOffset: line });
  return globalThis.BW;
}
