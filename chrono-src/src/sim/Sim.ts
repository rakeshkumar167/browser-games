// A room, run in fixed steps of a sixtieth of a second. The same inputs always give the same result.
import { Echo, Take, type Frame } from './Echo';
import { DT, Mech } from './Mech';
import { EYE, Player, type Solid } from './Player';
import type { Box, LevelDef, LeverDef, V3 } from './types';

export interface Input { mx: number; mz: number; yaw: number; pitch: number; use: boolean; freeze: boolean; rewind: boolean; record: boolean; replay: boolean; release: boolean }
export const idle = (): Input => ({ mx: 0, mz: 0, yaw: 0, pitch: 0, use: false, freeze: false, rewind: false, record: false, replay: false, release: false });
export type EventKind = 'step' | 'land' | 'fall' | 'freeze' | 'thaw' | 'rewind' | 'rewindEnd' | 'nothing' | 'record' | 'cancel' | 'echo' | 'replay' | 'release' | 'plateOn' | 'plateOff' | 'lever' | 'refuse' | 'unlock' | 'say' | 'complete' | 'cue';
export interface SimEvent { kind: EventKind; id: string; at: V3; k: number; echo?: boolean; text?: string }

const RANGE = 34, REACH = 2.5;
const hitBox = (o: V3, v: V3, b: Box, grow: number): number => {
  let a = 0, z = Infinity; const c = [b.x, b.y, b.z], s = [b.w / 2 + grow, b.h / 2 + grow, b.d / 2 + grow];
  for (let i = 0; i < 3; i++) { if (Math.abs(v[i]) < 1e-9) { if (Math.abs(o[i] - c[i]) > s[i]) return Infinity; continue; } let p = (c[i] - s[i] - o[i]) / v[i], q = (c[i] + s[i] - o[i]) / v[i]; if (p > q) [p, q] = [q, p]; a = Math.max(a, p); z = Math.min(z, q); }
  return a <= z ? a : Infinity;
};

export class Sim {
  readonly player = new Player(); readonly mechs: Mech[]; readonly byId = new Map<string, Mech>();
  readonly flags: Record<string, number> = {};
  readonly plates: { id: string; down: boolean; byEcho: boolean }[]; readonly pulls: Record<string, number> = {};
  echoes: Echo[] = []; take: Take | null = null;
  solids: Solid[] = []; events: SimEvent[] = [];
  ticks = 0; falls = 0; echoesMade = 0; complete = false; safe: { at: V3; yaw: number };
  /** what the powers would act on now, and what E would use */
  target: Mech | null = null; lever: LeverDef | null = null; private back: Mech | null = null; private heldRewind = false;
  private readonly fixed: Solid[]; private readonly said = new Set<string>(); private wasOpen = false;

  constructor(readonly level: LevelDef) {
    this.fixed = level.blocks.map((b, i) => ({ b, was: b, id: '', i })); this.plates = (level.plates ?? []).map(p => ({ id: p.id, down: false, byEcho: false }));
    this.safe = level.start; this.player.place(...level.start.at, level.start.yaw);
    this.mechs = level.mechs.map(d => { const m = new Mech(d, this); this.byId.set(d.id, m); return m; }); this.gather();
  }
  get time(): number { return this.ticks * DT; }
  mech(id: string): Mech | undefined { return this.byId.get(id); }
  state(id: string): number[] { return this.byId.get(id)!.state; }
  plate(id: string): boolean { return !!this.plates.find(p => p.id === id)?.down; }
  get frozen(): Mech | undefined { return this.mechs.find(m => m.frozen); }
  get recordLimit(): number { return Math.round((this.level.record ?? 8) * 60); }
  get open(): boolean { return this.level.exit.open(this); }
  emit(kind: EventKind, id = '', at: V3 = [this.player.x, this.player.y, this.player.z], k = 0, more: Partial<SimEvent> = {}): void { this.events.push({ kind, id, at, k, ...more }); }
  /** sets a flag once, and says so */
  latch(f: string, at?: V3): void { if (!this.flags[f]) { this.flags[f] = this.ticks || 1; this.emit('unlock', f, at); } }

  private gather(): void { this.solids = this.fixed.slice(); for (const m of this.mechs) m.parts.forEach((b, i) => { if (b.solid) this.solids.push({ b, was: m.was[i] ?? b, id: m.def.id, i }); }); }
  centre(m: Mech): V3 { const p = m.def.aim ?? m.parts.filter(q => !q.hidden); let x = 0, y = 0, z = 0; for (const b of p) { x += b.x; y += b.y; z += b.z; } const n = p.length || 1; return [x / n, y / n, z / n]; }

  private look(): void {
    const p = this.player, o: V3 = [p.x, p.y + EYE, p.z], c = Math.cos(p.pitch), v: V3 = [-Math.sin(p.yaw) * c, Math.sin(p.pitch), -Math.cos(p.yaw) * c]; let wall = Infinity; for (const { b } of this.fixed) wall = Math.min(wall, hitBox(o, v, b as Box, 0));
    let best = Infinity; this.target = null;
    for (const m of this.mechs) { if (m.def.temporal === 'none') continue; for (const b of m.def.aim ?? m.parts) { if ((b as { hidden?: boolean }).hidden) continue; const t = hitBox(o, v, b, 0); let k = t; if (t === Infinity) { const near = hitBox(o, v, b, 0.45); k = near === Infinity ? Infinity : near + 4; } if (k < best && k < RANGE && (t === Infinity ? k - 4 : t) < wall + 0.6) { best = k; this.target = m; } } }
    this.lever = null; let close = 0.72;
    for (const l of this.level.levers ?? []) { if (l.spent?.(this)) continue; const d: V3 = [l.x - o[0], l.y + 1 - o[1], l.z - o[2]], r = Math.hypot(...d); if (Math.hypot(d[0], d[2]) > REACH || Math.abs(d[1]) > 2) continue; const k = (d[0] * v[0] + d[1] * v[1] + d[2] * v[2]) / r; if (k > close) { close = k; this.lever = l; } }
  }
  /** Uses a lever for the player or an echo. Whoever it is must be within reach, and the lever must be ready now. */
  pull(id: string, who: Frame, echo: boolean): boolean {
    const l = this.level.levers?.find(q => q.id === id); if (!l || Math.hypot(l.x - who.x, l.z - who.z) > REACH + 0.1 || Math.abs(l.y - who.y) > 2 || l.spent?.(this)) return false; const at: V3 = [l.x, l.y + 1, l.z];
    if (!l.ready(this)) { this.emit('refuse', id, at, 0, { echo, text: echo ? '' : l.refuse }); return false; }
    this.pulls[id] = this.ticks; this.emit('lever', id, at, 0, { echo }); l.pull(this); return true;
  }
  private respawn(): void { const s = this.safe; this.player.place(...s.at, s.yaw); }

  private powers(i: Input): void {
    const can = (p: 'freeze' | 'rewind' | 'echo') => this.level.powers.includes(p), at = (m: Mech) => this.centre(m);
    if (i.freeze && can('freeze')) {
      const m = this.target?.freezable ? this.target : null, old = this.frozen;
      if (m && !m.frozen) { if (old) { old.frozen = false; this.emit('thaw', old.def.id, at(old)); } m.frozen = true; this.emit('freeze', m.def.id, at(m)); }
      else if (m ?? old) { const q = (m ?? old)!; q.frozen = false; this.emit('thaw', q.def.id, at(q)); } else this.emit('nothing', 'freeze');
    }
    if (i.rewind && can('rewind')) { if (!this.heldRewind) { const m = this.target?.rewindable ? this.target : null; if (m && m.snapshots) { this.back = m; this.emit('rewind', m.def.id, at(m)); } else this.emit('nothing', 'rewind'); } }
    else if (this.back) { this.emit('rewindEnd', this.back.def.id, at(this.back)); this.back = null; }
    this.heldRewind = i.rewind;
    if (!can('echo')) return; const most = this.level.echoes ?? 1;
    if (i.record) { if (this.take) this.commit(); else { if (this.echoes.length >= most) { this.echoes.shift(); this.emit('release'); } this.take = new Take(); this.emit('record'); } }
    if (i.replay && this.echoes.length) { for (const e of this.echoes) e.restart(); this.emit('replay'); }
    if (i.release) { if (this.take) { this.take = null; this.emit('cancel'); } else if (this.echoes.length) { this.echoes.pop(); this.emit('release'); } }
  }
  /** Ends a recording: the player goes back to where it began, and the echo sets out from there. */
  private commit(): void {
    const t = this.take!; this.take = null; if (t.frames.length < 20) { this.emit('cancel'); return; }
    const used = this.echoes.map(e => e.tint), tint = [0, 1, 2].find(k => !used.includes(k)) ?? 0, f = t.frames[0]; this.echoes.push(new Echo(t, tint)); this.echoesMade++; this.player.place(f.x, f.y, f.z, f.yaw); this.emit('echo');
  }

  step(i: Input): void {
    this.ticks++; const p = this.player; p.yaw = i.yaw; p.pitch = i.pitch; if (this.complete) return;
    this.look(); this.powers(i);
    for (const m of this.mechs) m.step(this, m === this.back); this.gather();
    p.step(i.mx, i.mz, DT, this);
    if (i.use && this.lever) { if (this.take) this.take.acts.push({ at: this.take.frames.length, lever: this.lever.id }); this.pull(this.lever.id, p, false); }
    if (p.y < this.level.killY) { this.falls++; this.emit('fall'); if (this.take) { this.take = null; this.emit('cancel'); } this.respawn(); }
    for (const c of this.level.checks ?? []) if (p.grounded && Math.abs(p.x - c.box.x) < c.box.w / 2 && Math.abs(p.z - c.box.z) < c.box.d / 2 && Math.abs(p.y - c.box.y) < c.box.h / 2) this.safe = c;
    if (this.take) { this.take.frames.push({ x: p.x, y: p.y, z: p.z, yaw: p.yaw }); if (this.take.frames.length >= this.recordLimit) this.commit(); }
    for (const e of this.echoes) e.step(this);
    (this.level.plates ?? []).forEach((d, n) => {
      const on = (q: { x: number; y: number; z: number }) => Math.hypot(q.x - d.x, q.z - d.z) < d.r && Math.abs(q.y - d.y) < 0.5, mine = on(p), echo = this.echoes.some(e => on(e.at)), s = this.plates[n], was = s.down; s.down = mine || echo; s.byEcho = echo;
      if (s.down !== was) this.emit(s.down ? 'plateOn' : 'plateOff', d.id, [d.x, d.y, d.z], 0, { echo: echo && !mine });
    });
    this.level.rules?.(this);
    for (const s of this.level.says ?? []) if (!this.said.has(s.id) && s.when(this)) { this.said.add(s.id); this.emit('say', s.id, undefined, 0, { text: s.text }); }
    const x = this.level.exit, open = x.open(this); if (open && !this.wasOpen && this.ticks > 1) this.emit('cue', 'exit', [x.face[0], x.face[1], x.face[2]]); this.wasOpen = open;
    if (open && Math.abs(p.x - x.box.x) < x.box.w / 2 && Math.abs(p.z - x.box.z) < x.box.d / 2 && Math.abs(p.y + 0.9 - x.box.y) < x.box.h / 2 + 0.9) { this.complete = true; this.emit('complete'); }
  }
  /** Everything that decides the puzzle, for comparing two runs. */
  digest(): string { return JSON.stringify([this.mechs.map(m => [m.state, m.frozen]), this.flags, this.plates, this.echoes.map(e => e.t), [this.player.x, this.player.y, this.player.z]]); }
}
