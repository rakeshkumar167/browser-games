// Menus and the heads-up display.
import type { Save } from '../app/Save';
import { DEFAULTS, keyName, NAMES, type Action, type Input } from '../app/Input';
import { levels } from '../levels';
import type { Sim } from '../sim/Sim';

export const $ = <T extends HTMLElement = HTMLElement>(id: string): T => document.getElementById(id) as T;
export type Mode = 'loading' | 'title' | 'select' | 'play' | 'pause' | 'settings' | 'credits' | 'complete' | 'ended' | 'failed';
export const clock = (s: number): string => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const TINT = ['#57b4ff', '#9a8cff', '#4fe3cf'], esc = (s: string) => s.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!);

export class UI {
  mode: Mode = 'loading'; picked = 0; onDo = (_: string) => {}; onPick = () => {}; onSettings = () => {}; private timers: Record<string, number> = {}; private was = ''; private binding: Action | null = null;
  constructor(private readonly save: Save, private readonly input: Input) {
    document.addEventListener('click', e => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-do]'); if (b) this.onDo(b.dataset.do!); }); this.dial(); this.settings();
    addEventListener('keydown', e => {
      if (this.binding) { e.preventDefault(); e.stopImmediatePropagation(); if (e.code !== 'Escape') { const a = this.binding, k = this.input.keys, other = (Object.keys(k) as Action[]).find(q => k[q] === e.code); if (other) k[other] = k[a]; k[a] = e.code; this.save.settings.keys = { ...k }; this.save.write(); } this.binding = null; this.binds(); return; }
      const esc = e.code === 'Escape' && !e.repeat; if (esc && ['select', 'pause', 'settings', 'credits'].includes(this.mode)) { e.preventDefault(); e.stopImmediatePropagation(); this.onDo(this.mode === 'select' || this.mode === 'credits' ? 'title' : this.mode === 'pause' ? 'resume' : 'back'); return; } // stopped here, or the game would take the same press as a pause
      if (this.mode === 'select') { const d = { ArrowRight: 1, ArrowDown: 1, KeyD: 1, KeyS: 1, ArrowLeft: -1, ArrowUp: -1, KeyA: -1, KeyW: -1 }[e.code]; if (d) { e.preventDefault(); let i = this.picked; do i = (i + d + levels.length) % levels.length; while (!this.save.open(i)); this.pick(i); this.onPick(); } else if (e.code === 'Enter' && !(e.target as HTMLElement).closest?.('button')) this.onDo('enter'); }
      else if (['title', 'pause', 'complete', 'ended'].includes(this.mode) && ['ArrowDown', 'ArrowUp'].includes(e.code)) { const list = [...document.querySelectorAll<HTMLElement>(`#${this.mode} button, #${this.mode} a`)].filter(b => !b.hidden), at = list.indexOf(document.activeElement as HTMLElement); list[(at + (e.code === 'ArrowDown' ? 1 : list.length - 1) + (at < 0 && e.code === 'ArrowUp' ? 1 : 0)) % list.length]?.focus(); e.preventDefault(); }
    }, true);
  }
  show(m: Mode): void { this.mode = m; document.body.dataset.mode = m; (document.activeElement as HTMLElement)?.blur?.(); if (m === 'select') this.pick(this.picked); if (m === 'title') $('btnContinue').textContent = Object.keys(this.save.done).length ? 'Continue' : 'Begin'; if (m === 'pause') $('keys').innerHTML = this.keyList(); if (m === 'complete') $('btnNext').focus({ preventScroll: true }); }

  private dial(): void {
    const ticks = Array.from({ length: 120 }, (_, i) => { const a = i * Math.PI / 60, l = i % 15 === 0 ? 0 : i % 5 === 0 ? 9 : 5; return l ? `<line class="tick" x1="${Math.sin(a) * 176}" y1="${-Math.cos(a) * 176}" x2="${Math.sin(a) * (176 - l)}" y2="${-Math.cos(a) * (176 - l)}" stroke-width="${i % 5 ? 0.8 : 1.6}"/>` : ''; }).join('');
    const cog = (x: number, y: number, r: number, n: number) => { let d = ''; for (let i = 0; i < n; i++) for (const [q, k] of [[-0.3, r - 3.4], [-0.15, r + 2], [0.15, r + 2], [0.3, r - 3.4]]) { const a = ((i + q) / n) * Math.PI * 2; d += `${d ? 'L' : 'M'}${(x + Math.cos(a) * k).toFixed(1)} ${(y + Math.sin(a) * k).toFixed(1)}`; } return `<g><path class="cog" d="${d}Z"/><circle class="cog" cx="${x}" cy="${y}" r="${r * 0.72}"/><circle class="cog" cx="${x}" cy="${y}" r="${r * 0.18}"/></g>`; };
    $('dialArt').innerHTML = `<circle class="ring" r="196" stroke-width="1"/><circle class="ring" r="180" stroke-width="3"/><circle class="ring" r="112" stroke-width="1"/>${ticks}${cog(0, 0, 62, 40)}${cog(-56, 62, 23, 16)}${cog(62, -56, 23, 16)}<g id="needle"><path d="M-3 18L-1.6 -98L0 -112L1.6 -98L3 18Z" fill="#8fd0ff"/><circle cy="-76" r="8" fill="#0e1822" stroke="#8fd0ff" stroke-width="2.4"/><circle r="9" fill="#d79a57"/></g>`;
    levels.forEach((l, i) => { const a = i * Math.PI / 4, li = document.createElement('li'), b = document.createElement('button'); li.style.left = `${50 + Math.sin(a) * 36.5}%`; li.style.top = `${50 - Math.cos(a) * 36.5}%`; b.textContent = String(i + 1); b.setAttribute('aria-label', l.name); b.onclick = () => { if (this.picked === i) this.onDo('enter'); else { this.pick(i); this.onPick(); } }; li.append(b); $('rooms').append(li); });
  }
  private turn = 0;
  pick(i: number): void {
    const d = ((i * 45 - this.turn) % 360 + 540) % 360 - 180; this.turn += d; this.picked = i; document.getElementById('needle')!.style.transform = `rotate(${this.turn}deg)`; const l = levels[i], b = this.save.done[l.id]; $('roomName').textContent = l.name; $('roomLine').textContent = l.line; $('roomRank').textContent = l.rank; $('roomBest').textContent = b ? `Solved in ${clock(b.time)}` : '';
    [...$('rooms').querySelectorAll('button')].forEach((q, k) => { q.className = `${this.save.done[levels[k].id] ? 'done' : ''} ${k === i ? 'sel' : ''}`; q.disabled = !this.save.open(k); });
  }

  private settings(): void {
    const s = this.save.settings, bind = (id: string, k: 'sound' | 'music' | 'sensitivity') => { const e = $<HTMLInputElement>(id); e.value = String(s[k]); e.oninput = () => { s[k] = Number(e.value); this.onSettings(); }; }, tick = (id: string, k: 'invert' | 'calm' | 'captions') => { const e = $<HTMLInputElement>(id); e.checked = s[k]; e.onchange = () => { s[k] = e.checked; this.onSettings(); }; };
    bind('sSens', 'sensitivity'); bind('sSound', 'sound'); bind('sMusic', 'music'); tick('sInvert', 'invert'); tick('sCalm', 'calm'); tick('sCaptions', 'captions'); const q = $<HTMLSelectElement>('sQuality'); q.value = s.quality; q.onchange = () => { s.quality = q.value as typeof s.quality; this.onSettings(); }; $('keysReset').onclick = () => { this.input.keys = { ...DEFAULTS }; s.keys = {}; this.save.write(); this.binds(); }; this.binds();
  }
  private binds(): void { $('binds').innerHTML = ''; for (const a of Object.keys(NAMES) as Action[]) { const li = document.createElement('li'), b = document.createElement('button'); li.append(NAMES[a], b); b.textContent = this.binding === a ? 'Press a key' : keyName(this.input.keys[a]); b.className = this.binding === a ? 'wait' : ''; b.setAttribute('aria-label', `${NAMES[a]}: ${b.textContent}`); b.onclick = () => { this.binding = a; this.binds(); }; $('binds').append(li); } }
  private key(a: Action): string { return `<kbd>${esc(keyName(this.input.keys[a]))}</kbd>`; }
  private keyList(): string { const k = (a: Action) => this.key(a); return [[`${k('forward')} ${k('left')} ${k('back')} ${k('right')}`, 'Walk'], ['Mouse', 'Look'], [k('use'), 'Use, or left click'], [k('freeze'), 'Freeze what you point at'], [k('rewind'), 'Hold to rewind it'], [k('echo'), 'Record, then send an echo'], [k('replay'), 'Replay all echoes'], [k('release'), 'Release the last echo'], [k('hint'), 'Hint'], [k('reset'), 'Reset the room']].map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join(''); }

  private flash(id: string, html: string, ms: number): void { const e = $(id); e.innerHTML = html; e.classList.add('on'); clearTimeout(this.timers[id]); this.timers[id] = window.setTimeout(() => e.classList.remove('on'), ms); }
  say(t: string, ms = 0): void { const html = esc(t).replace(/\{(\w+)\}/g, (_, a) => (a === 'move' ? (['forward', 'left', 'back', 'right'] as Action[]).map(q => this.key(q)).join(' ') : this.key(a as Action))); this.flash('say', html, ms || 3200 + t.length * 55); }
  caption(t: string): void { if (this.save.settings.captions) this.flash('caption', esc(t), 2200); }
  hint(n: number, t: string): void { const html = esc(t).replace(/\{(\w+)\}/g, (_, a) => this.key(a as Action)); this.flash('hint', `<b>Hint ${n} of 3</b><span>${html}</span>`, 11000); }
  intro(name: string, line: string): void { const e = $('intro'); e.classList.remove('on'); void e.offsetWidth; e.children[0].textContent = name; e.children[1].textContent = line; e.classList.add('on'); }
  /** shown while the browser has not given the game the mouse */
  mouse(need: boolean): void { $('grab').hidden = !need; }
  clear(): void { for (const id of ['say', 'caption', 'hint', 'intro']) { clearTimeout(this.timers[id]); $(id).classList.remove('on'); } }

  hud(s: Sim): void {
    const p = s.level.powers, t = s.target, l = s.lever, back = s.mechs.find(m => m.rewinding), keys: string[] = []; if (l) keys.push(`<span>${this.key('use')}${esc(l.name)}</span>`); else if (t) { if (t.freezable && p.includes('freeze')) keys.push(`<span>${this.key('freeze')}${t.frozen ? 'Let go' : 'Freeze'}</span>`); if (t.rewindable && p.includes('rewind')) keys.push(`<span>${this.key('rewind')}${t.snapshots ? 'Rewind' : 'No past left'}</span>`); }
    const row = (a: Action, name: string, cls: string, more = '') => `<li class="${cls}">${this.key(a)}<span>${name}</span>${more}</li>`, held = s.frozen; let list = ''; if (p.includes('freeze')) list += row('freeze', held ? `Holding: ${esc(held.def.name.toLowerCase())}` : 'Freeze', held ? 'on' : ''); if (p.includes('rewind')) list += row('rewind', 'Rewind', back ? 'on' : '');
    if (p.includes('echo')) { const most = s.level.echoes ?? 1, left = s.take ? Math.ceil((s.recordLimit - s.take.frames.length) / 60) : 0; list += row('echo', s.take ? `Recording, ${left} s left` : 'Echo', s.take ? 'rec' : '', `<span class="pips">${Array.from({ length: most }, (_, i) => (s.echoes[i] ? `<i class="full" style="--c:${TINT[s.echoes[i].tint]}"></i>` : '<i></i>')).join('')}</span>`); if (s.echoes.length && !s.take) list += `<li class="minor">${this.key('replay')}Replay ${this.key('release')}Release</li>`; }
    const now = `${keys.join('')}|${l ? '' : t?.def.name}|${list}|${!!t}${!!l}${t?.frozen}${!!back}`; if (now === this.was) return; this.was = now; const show = !!(l || (t && keys.length)); $('aim').classList.toggle('on', show); if (show) { $('aimName').textContent = l ? '' : t!.def.name; $('aimKeys').innerHTML = keys.join(''); } $('reticle').className = l ? 'use' : t && keys.length ? `time${t.frozen ? ' held' : ''}${back ? ' back' : ''}` : ''; $('powers').innerHTML = list;
  }
}
