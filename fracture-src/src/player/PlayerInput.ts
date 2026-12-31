import { noInput, type Input } from './PlayerController';

export type Action = 'forward' | 'back' | 'left' | 'right' | 'jump' | 'sprint' | 'walk' | 'slide' | 'interact' | 'rotate' | 'gravity' | 'pulse' | 'pause' | 'debug';
export const DEFAULT_KEYS: Record<Action, string> = { forward: 'KeyW', back: 'KeyS', left: 'KeyA', right: 'KeyD', jump: 'Space', sprint: 'ShiftLeft', walk: 'KeyZ', slide: 'KeyC', interact: 'KeyE', rotate: 'KeyR', gravity: 'KeyG', pulse: 'KeyQ', pause: 'Escape', debug: 'F3' };
export const ACTION_NAMES: Partial<Record<Action, string>> = { forward: 'Move forward', back: 'Move back', left: 'Move left', right: 'Move right', jump: 'Jump, pull up', sprint: 'Sprint', walk: 'Walk slowly', slide: 'Slide, let go', interact: 'Use', rotate: 'Turn structure', gravity: 'Change gravity', pulse: 'Pulse' };
const SAME: Record<string, string> = { ArrowUp: 'forward', ArrowDown: 'back', ArrowLeft: 'left', ArrowRight: 'right', ShiftRight: 'sprint' };
export const keyName = (c: string): string => ({ Space: 'Space', ShiftLeft: 'Shift', ShiftRight: 'Right Shift', ControlLeft: 'Ctrl', AltLeft: 'Alt', Escape: 'Esc', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→' })[c] ?? c.replace(/^Key|^Digit/, '');

export class PlayerInput {
  keys: Record<Action, string> = { ...DEFAULT_KEYS };
  sensitivity = 1; invert = false; on = false;
  onPause = () => {}; onDebug = () => {}; onScroll = (_: number) => {};
  private readonly down = new Set<string>(); private readonly hit = new Set<string>(); private dx = 0; private dy = 0; private wantLock = false;
  constructor(private readonly el: HTMLElement) {
    addEventListener('keydown', e => {
      const a = this.actionOf(e.code); if (a === 'debug') { e.preventDefault(); if (!e.repeat) this.onDebug(); return; } if (a === 'pause') { if (!e.repeat) this.onPause(); return; }
      if (!this.on || !a || e.metaKey) return; e.preventDefault(); if (!e.repeat) { this.down.add(a); this.hit.add(a); }
    });
    addEventListener('keyup', e => { const a = this.actionOf(e.code); if (a) this.down.delete(a); });
    addEventListener('blur', () => this.clear());
    addEventListener('mousemove', e => { if (!this.on || !(document.pointerLockElement === this.el || e.buttons)) return; if (Math.abs(e.movementX) > 600 || Math.abs(e.movementY) > 600) return; this.dx += e.movementX; this.dy += e.movementY; });
    el.addEventListener('mousedown', e => { if (!this.on) return; if (document.pointerLockElement !== this.el) { this.lock(); return; } if (e.button === 0) this.hit.add('pulse'); });
    el.addEventListener('wheel', e => { if (this.on) { e.preventDefault(); this.onScroll(Math.sign(e.deltaY)); } }, { passive: false }); el.addEventListener('contextmenu', e => e.preventDefault());
    document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement === this.el) this.wantLock = true; else if (this.wantLock && this.on) { this.wantLock = false; this.onPause(); } });
  }
  private actionOf(code: string): Action | null { for (const [a, k] of Object.entries(this.keys)) if (k === code) return a as Action; return (SAME[code] as Action) ?? null; }
  lock(): void { try { const p = this.el.requestPointerLock() as unknown as Promise<void> | undefined; p?.catch?.(() => {}); } catch { /* the mouse still works while a button is held */ } }
  release(): void { this.wantLock = false; if (document.pointerLockElement) document.exitPointerLock(); }
  clear(): void { this.down.clear(); this.hit.clear(); this.dx = this.dy = 0; }
  /** Mouse movement since last asked, in radians. */
  look(): [number, number] { const k = 0.0022 * this.sensitivity, r: [number, number] = [-this.dx * k, -this.dy * k * (this.invert ? -1 : 1)]; this.dx = this.dy = 0; return r; }
  /** Held keys, plus each press exactly once. */
  read(): Input {
    const i = noInput(), d = (a: Action) => this.down.has(a), h = (a: Action) => this.hit.has(a); i.x = +d('right') - +d('left'); i.y = +d('forward') - +d('back');
    i.sprint = d('sprint'); i.walk = d('walk'); i.slide = d('slide') || h('slide'); i.jump = h('jump'); i.interact = h('interact'); i.rotate = h('rotate'); i.gravity = h('gravity'); i.pulse = h('pulse'); this.hit.clear(); return i;
  }
}
