// Progress and settings, kept in the browser. Anything damaged is dropped; the rest is kept.
import { levels } from '../levels';
import type { Quality } from '../view/Scenery';

export interface Settings { quality: Quality; sound: number; music: number; sensitivity: number; invert: boolean; calm: boolean; captions: boolean; keys: Record<string, string> }
export interface Best { time: number; falls: number; hints: number }
interface Store { getItem(k: string): string | null; setItem(k: string, v: string): void }
const KEY = 'chrono-save', num = (v: unknown, lo: number, hi: number, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);

export class Save {
  done: Record<string, Best> = {}; settings: Settings = { quality: 'high', sound: 0.8, music: 0.6, sensitivity: 1, invert: false, calm: false, captions: false, keys: {} };
  constructor(private readonly store: Store | null) {
    try {
      const raw = JSON.parse(store?.getItem(KEY) ?? 'null'); if (!raw || raw.version !== 1) return; for (const l of levels) { const b = raw.done?.[l.id]; if (b && Number.isFinite(b.time)) this.done[l.id] = { time: b.time, falls: num(b.falls, 0, 1e6, 0), hints: num(b.hints, 0, 3, 0) }; }
      const s = raw.settings ?? {}, f = this.settings; if (['low', 'medium', 'high'].includes(s.quality)) f.quality = s.quality; f.sound = num(s.sound, 0, 1, 0.8); f.music = num(s.music, 0, 1, 0.6); f.sensitivity = num(s.sensitivity, 0.2, 3, 1); f.invert = !!s.invert; f.calm = !!s.calm; f.captions = !!s.captions; if (s.keys && typeof s.keys === 'object') for (const [k, v] of Object.entries(s.keys)) if (typeof v === 'string') f.keys[k] = v;
    } catch { /* unreadable: start again */ }
  }
  write(): void { try { this.store?.setItem(KEY, JSON.stringify({ version: 1, done: this.done, settings: this.settings })); } catch { /* storage is full or blocked */ } }
  /** the first room, and every room after one that has been solved */
  open(i: number): boolean { return i === 0 || !!this.done[levels[i].id] || !!this.done[levels[i - 1]?.id]; }
  /** where to go on from */
  get next(): number { const i = levels.findIndex((l, k) => !this.done[l.id] && this.open(k)); return i < 0 ? 0 : i; }
  finish(id: string, b: Best): void { const o = this.done[id]; this.done[id] = o ? { time: Math.min(o.time, b.time), falls: Math.min(o.falls, b.falls), hints: Math.min(o.hints, b.hints) } : b; this.write(); }
}
