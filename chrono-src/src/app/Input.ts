// Keys and mouse, turned into what the simulation understands.
import { idle, type Input as Step } from '../sim/Sim';

export type Action = 'forward' | 'back' | 'left' | 'right' | 'use' | 'freeze' | 'rewind' | 'echo' | 'replay' | 'release' | 'hint' | 'reset';
export const DEFAULTS: Record<Action, string> = { forward: 'KeyW', back: 'KeyS', left: 'KeyA', right: 'KeyD', use: 'KeyE', freeze: 'KeyQ', rewind: 'KeyR', echo: 'KeyT', replay: 'KeyF', release: 'KeyX', hint: 'KeyH', reset: 'Backspace' };
export const NAMES: Record<Action, string> = { forward: 'Move forward', back: 'Move back', left: 'Move left', right: 'Move right', use: 'Use', freeze: 'Time freeze', rewind: 'Rewind (hold)', echo: 'Record echo', replay: 'Replay echoes', release: 'Release echo', hint: 'Hint', reset: 'Reset room' };
const ALSO: Record<string, Action> = { ArrowUp: 'forward', ArrowDown: 'back', ArrowLeft: 'left', ArrowRight: 'right' };
export const keyName = (c: string): string => ({ Space: 'Space', ShiftLeft: 'Shift', ShiftRight: 'Right Shift', ControlLeft: 'Ctrl', AltLeft: 'Alt', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Backspace: 'Backspace' } as Record<string, string>)[c] ?? c.replace(/^Key|^Digit/, '');

export class Input {
  keys: Record<Action, string> = { ...DEFAULTS }; sensitivity = 1; invert = false; on = false;
  onPause = () => {}; onAction = (_: Action) => {};
  private readonly down = new Set<Action>(); private readonly hit = new Set<Action>(); private dx = 0; private dy = 0; private locked = false;
  constructor(private readonly el: HTMLElement) {
    addEventListener('keydown', e => { if (!this.on) return; if (e.code === 'Escape') { if (!e.repeat) this.onPause(); return; } const a = this.of(e.code); if (!a || e.metaKey || e.ctrlKey) return; e.preventDefault(); if (e.repeat) return; if (a === 'hint' || a === 'reset') { this.onAction(a); return; } this.down.add(a); this.hit.add(a); });
    addEventListener('keyup', e => { const a = this.of(e.code); if (a) this.down.delete(a); }); addEventListener('blur', () => this.clear());
    addEventListener('mousemove', e => { if (!this.on || !(document.pointerLockElement === el || e.buttons)) return; if (Math.abs(e.movementX) > 500 || Math.abs(e.movementY) > 500) return; this.dx += e.movementX; this.dy += e.movementY; });
    el.addEventListener('mousedown', e => { if (!this.on) return; if (document.pointerLockElement !== el) { this.lock(); return; } if (e.button === 0) this.hit.add('use'); }); el.addEventListener('contextmenu', e => e.preventDefault());
    document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement === el) this.locked = true; else if (this.locked) { this.locked = false; if (this.on) this.onPause(); } });
  }
  private of(code: string): Action | null { for (const [a, k] of Object.entries(this.keys)) if (k === code) return a as Action; return ALSO[code] ?? null; }
  lock(): void { try { const p = this.el.requestPointerLock() as unknown as Promise<void> | undefined; p?.catch?.(() => {}); } catch { /* the mouse still looks around while a button is held */ } }
  free(): void { this.locked = false; if (document.pointerLockElement) document.exitPointerLock(); }
  clear(): void { this.down.clear(); this.hit.clear(); this.dx = this.dy = 0; }
  look(): [number, number] { const k = 0.0021 * this.sensitivity, r: [number, number] = [-this.dx * k, -this.dy * k * (this.invert ? -1 : 1)]; this.dx = this.dy = 0; return r; }
  /** Held keys, plus each press exactly once. */
  read(yaw: number, pitch: number): Step { const i = idle(), d = (a: Action) => +this.down.has(a), h = (a: Action) => this.hit.has(a); i.mx = d('right') - d('left'); i.mz = d('back') - d('forward'); i.yaw = yaw; i.pitch = pitch; i.use = h('use'); i.freeze = h('freeze'); i.rewind = !!d('rewind'); i.record = h('echo'); i.replay = h('replay'); i.release = h('release'); this.hit.clear(); return i; }
}
