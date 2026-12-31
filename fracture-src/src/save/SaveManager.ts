import type { Medal, Run } from '../puzzles/Score';

export interface Best { score: number; time: number; deaths: number; artefact: boolean; secret: boolean; medal: Medal }
export interface Settings { quality: 'low' | 'medium' | 'high'; scale: number; sound: number; music: number; sensitivity: number; invert: boolean; keys: Record<string, string> }
export interface SaveData { version: 1; best: Record<string, Best>; settings: Settings; ended: boolean }
interface Store { getItem(k: string): string | null; setItem(k: string, v: string): void }

const KEY = 'fracture-save';
export const DEFAULTS: Settings = { quality: 'high', scale: 1, sound: 0.8, music: 0.6, sensitivity: 1, invert: false, keys: {} };
const RANK: Medal[] = ['bronze', 'silver', 'gold', 'platinum'];
const num = (v: unknown, lo: number, hi: number, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);

export class SaveManager {
  data: SaveData;
  private readonly store: Store | null;
  constructor(store: Store | null) { this.store = store; this.data = this.read(); }

  /** Anything damaged is dropped; the rest is kept. */
  private read(): SaveData {
    const fresh: SaveData = { version: 1, best: {}, settings: { ...DEFAULTS, keys: {} }, ended: false };
    try {
      const raw = JSON.parse(this.store?.getItem(KEY) ?? 'null');
      if (!raw || raw.version !== 1) return fresh;
      for (const [id, b] of Object.entries((raw.best ?? {}) as Record<string, Best>)) {
        if (!b || !RANK.includes(b.medal) || !Number.isFinite(b.score) || !Number.isFinite(b.time)) continue;
        fresh.best[id] = { score: b.score, time: b.time, deaths: num(b.deaths, 0, 1e6, 0), artefact: !!b.artefact, secret: !!b.secret, medal: b.medal };
      }
      const s = raw.settings ?? {}, f = fresh.settings;
      if (['low', 'medium', 'high'].includes(s.quality)) f.quality = s.quality;
      f.scale = num(s.scale, 0.5, 1, 1); f.sound = num(s.sound, 0, 1, 0.8); f.music = num(s.music, 0, 1, 0.6);
      f.sensitivity = num(s.sensitivity, 0.2, 3, 1); f.invert = !!s.invert;
      if (s.keys && typeof s.keys === 'object') for (const [k, v] of Object.entries(s.keys)) if (typeof v === 'string') f.keys[k] = v;
      fresh.ended = !!raw.ended;
    } catch { /* unreadable: start again */ }
    return fresh;
  }
  write(): void { try { this.store?.setItem(KEY, JSON.stringify(this.data)); } catch { /* storage is full or blocked */ } }

  /** Keeps the best of each figure. True if the score is a new best. */
  record(id: string, run: Run, score: number, medal: Medal): boolean {
    const old = this.data.best[id];
    this.data.best[id] = {
      score: Math.max(score, old?.score ?? 0), time: Math.min(run.time, old?.time ?? Infinity), deaths: Math.min(run.deaths, old?.deaths ?? Infinity),
      artefact: run.artefact || !!old?.artefact, secret: run.secret || !!old?.secret,
      medal: old && RANK.indexOf(old.medal) > RANK.indexOf(medal) ? old.medal : medal,
    };
    this.write();
    return score > (old?.score ?? 0);
  }
  unlocked(ids: string[], i: number): boolean { return i === 0 || !!this.data.best[ids[i - 1]]; }
}
