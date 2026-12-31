import type { LevelDef } from '../levels/types';
import { ACTION_NAMES, DEFAULT_KEYS, keyName, type Action, type PlayerInput } from '../player/PlayerInput';
import { clock, type Line, type Medal } from '../puzzles/Score';
import type { SaveManager } from '../save/SaveManager';
import type { Sim } from '../physics/Sim';

export type Mode = 'loading' | 'title' | 'select' | 'play' | 'pause' | 'settings' | 'complete' | 'ended' | 'failed';
export const $ = <T extends HTMLElement = HTMLElement>(id: string): T => document.getElementById(id) as T;
export const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'];
const el = (tag: string, text = '', cls = ''): HTMLElement => { const e = document.createElement(tag); e.textContent = text; if (cls) e.className = cls; return e; };
const TURN = { down: 0, up: 180, left: 90, right: -90 }, NAME = { down: 'Down', up: 'Up', left: 'Left', right: 'Right' };

export class UI {
  mode: Mode = 'loading';
  private toastT = 0; private introT = 0; private hintNow = ''; private last = new Map<string, string>();
  constructor(private readonly input: PlayerInput) {}
  set(mode: Mode): void { this.mode = mode; document.body.dataset.mode = mode; (document.querySelector<HTMLElement>(`#${mode} button:not(:disabled)`) ?? $('view')).focus({ preventScroll: true }); }
  private text(id: string, v: string): void { if (this.last.get(id) !== v) { this.last.set(id, v); $(id).textContent = v; } }
  progress(k: number, text?: string): void { ($('bar').firstElementChild as HTMLElement).style.width = `${k * 100}%`; if (text) $('loadText').textContent = text; }
  fail(why: string): void { $('failText').textContent = why; this.set('failed'); }
  film(on: boolean): void { document.body.classList.toggle('film', on); }
  toast(t: string, ms = 2600): void { $('toast').textContent = t; $('toast').classList.add('on'); clearTimeout(this.toastT); this.toastT = window.setTimeout(() => $('toast').classList.remove('on'), ms); }
  intro(l: LevelDef, i: number): void { $('iNum').textContent = ROMAN[i]; $('iName').textContent = l.name; $('iLine').textContent = l.line; $('intro').classList.add('on'); clearTimeout(this.introT); this.introT = window.setTimeout(() => $('intro').classList.remove('on'), 3400); $('gravity').hidden = l.gravity.length < 2; $('pulse').hidden = !l.pulse; $('aim').hidden = !l.pulse && !l.devices.some(d => d.kind === 'rotator'); this.text('placeName', l.name); this.hintNow = ''; $('hint').classList.remove('on'); this.keycaps(); }
  keycaps(): void { document.querySelectorAll<HTMLElement>('kbd[data-key]').forEach(k => { k.textContent = keyName(this.input.keys[k.dataset.key as Action]); }); }

  hud(sim: Sim): void {
    this.text('clock', clock(sim.run.time)); $('relic').classList.toggle('got', sim.run.artefact);
    const p = sim.prompt; $('prompt').classList.toggle('on', !!p && !sim.dead); if (p) { this.text('pKey', keyName(this.input.keys[p.action])); this.text('pText', p.text); }
    $('gNow').style.transform = `rotate(${TURN[sim.player.dir]}deg)`; const n = sim.nextGravity; this.text('gNext', n ? NAME[n] : 'Held'); $('pRing').style.strokeDashoffset = String(100 - sim.charge * 100);
    if (sim.hint !== this.hintNow) { this.hintNow = sim.hint; const h = $('hint'); if (!sim.hint) h.classList.remove('on'); else { h.replaceChildren(...this.withKeys(sim.hint)); h.classList.add('on'); } }
  }
  /** turns {jump} into a key cap */
  private withKeys(t: string): Node[] {
    return t.split(/(\{\w+\})/).flatMap((s): Node[] => { const m = s.match(/^\{(\w+)\}$/); if (!m) return [document.createTextNode(s)]; if (m[1] === 'move') return (['forward', 'left', 'back', 'right'] as Action[]).map(a => el('kbd', keyName(this.input.keys[a]))); const k: Node[] = [el('kbd', keyName(this.input.keys[m[1] as Action]))]; if (m[1] === 'pulse') k.push(document.createTextNode(' or a click')); return k; });
  }
  chambers(levels: LevelDef[], save: SaveManager, play: (i: number) => void): void {
    const ids = levels.map(l => l.id); $('chambers').replaceChildren(...levels.map((l, i) => {
      const b = document.createElement('button'), best = save.data.best[l.id], s = document.createElement('small'), open = save.unlocked(ids, i); b.disabled = !open; b.append(el('i', ROMAN[i]), el('b', open ? l.name : 'Sealed'), s);
      if (best) { s.append(el('span', best.medal[0].toUpperCase() + best.medal.slice(1), `medal ${best.medal}`), el('span', `${clock(best.time)}${best.artefact ? ' ◆' : ''}${best.secret ? ' ✦' : ''}`)); b.title = `Best score ${best.score.toLocaleString('en')}${best.artefact ? ', artefact found' : ''}${best.secret ? ', secret found' : ''}`; } b.onclick = () => play(i); const li = el('li'); li.append(b); return li;
    }));
  }
  complete(l: LevelDef, i: number, r: { total: number; medal: Medal; lines: Line[] }, first: boolean, best: number): void {
    $('cOver').textContent = `Chamber ${ROMAN[i]}`; $('cName').textContent = l.name; $('cLines').replaceChildren(...r.lines.map(x => { const li = el('li', '', x.got ? 'got' : ''); li.append(el('span', x.label), el('b', x.got ? x.points.toLocaleString('en') : `${x.points.toLocaleString('en')} missed`)); return li; }));
    $('cMedal').className = `medal ${r.medal}`; $('cMedal').textContent = r.medal; $('cBest').textContent = first ? 'Your best score here' : `Your best here is ${best.toLocaleString('en')}`; const t0 = performance.now(), tick = () => { const k = Math.min(1, (performance.now() - t0) / 1100); $('cScore').textContent = Math.round(r.total * (1 - (1 - k) ** 3)).toLocaleString('en'); if (k < 1) requestAnimationFrame(tick); }; tick();
    $('btnNext').textContent = i === 7 ? 'Step outside' : 'Next chamber';
  }
  settings(save: SaveManager, changed: () => void): void {
    const s = save.data.settings, bind = (id: string, k: 'scale' | 'sound' | 'music' | 'sensitivity') => { const e = $<HTMLInputElement>(id); e.value = String(s[k]); e.oninput = () => { s[k] = +e.value; changed(); }; };
    bind('sScale', 'scale'); bind('sSound', 'sound'); bind('sMusic', 'music'); bind('sSens', 'sensitivity'); const q = $<HTMLSelectElement>('sQuality'); q.value = s.quality; q.onchange = () => { s.quality = q.value as typeof s.quality; changed(); }; const inv = $<HTMLInputElement>('sInvert'); inv.checked = s.invert; inv.onchange = () => { s.invert = inv.checked; changed(); };
    const draw = () => { $('binds').replaceChildren(...(Object.keys(ACTION_NAMES) as Action[]).map(a => { const li = el('li'), b = el('button', keyName(this.input.keys[a])) as HTMLButtonElement; b.onclick = () => { b.classList.add('wait'); b.textContent = 'Press a key'; const take = (e: KeyboardEvent) => { e.preventDefault(); e.stopImmediatePropagation(); removeEventListener('keydown', take, true); if (e.code !== 'Escape' && e.code !== 'F3') { const other = (Object.keys(this.input.keys) as Action[]).find(o => this.input.keys[o] === e.code); if (other) this.input.keys[other] = this.input.keys[a]; this.input.keys[a] = e.code; s.keys = { ...this.input.keys }; changed(); } draw(); this.keycaps(); }; addEventListener('keydown', take, true); }; li.append(el('span', ACTION_NAMES[a]!), b); return li; })); };
    draw(); $('keysReset').onclick = () => { Object.assign(this.input.keys, DEFAULT_KEYS); s.keys = {}; changed(); draw(); this.keycaps(); };
  }
  keyList(): void { $('keys').replaceChildren(...(['forward', 'jump', 'sprint', 'slide', 'interact', 'rotate', 'gravity', 'pulse'] as Action[]).flatMap(a => { const t = el('dt'); if (a === 'forward') t.append(...this.withKeys('{move}')); else t.append(el('kbd', keyName(this.input.keys[a]))); return [t, el('dd', a === 'forward' ? 'Move' : ACTION_NAMES[a]!)]; })); }
}
