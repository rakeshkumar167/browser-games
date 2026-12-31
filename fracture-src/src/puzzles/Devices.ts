// The rules of every mechanism, with explicit states. Nothing here knows about graphics, sound or physics.
import type { Device, LevelDef, Lens, Mover, Rotator } from '../levels/types';

export type DeviceState = 'locked' | 'idle' | 'moving' | 'active' | 'disabled';
export type PuzzleEvent =
  | { type: 'turn'; id: string } | { type: 'turned'; id: string } | { type: 'jam'; id: string }
  | { type: 'on'; id: string; kind: Device['kind'] } | { type: 'off'; id: string; kind: Device['kind'] }
  | { type: 'wrong'; group: string } | { type: 'move'; id: string } | { type: 'arrive'; id: string } | { type: 'break' };

export const TURN_TIME = 1.5;

export interface RotatorState { def: Rotator; state: DeviceState; index: number; from: number; t: number; back: boolean }
export interface MoverState { def: Mover; state: DeviceState; t: number; dir: 1 | -1; wait: number; opened: boolean }

/** Heavy stone: strain, a quick heave, and a stop with a slight settle. */
export function heave(t: number): number {
  if (t <= 0) return 0; if (t >= 1) return 1;
  const strain = 0.12;
  if (t < strain) return 0.012 * Math.sin((t / strain) * Math.PI * 0.5);
  const u = (t - strain) / (1 - strain), e = u * u * u * (u * (u * 6 - 15) + 10);
  return 0.012 + 0.988 * e;
}

export class PuzzleManager {
  readonly rotators = new Map<string, RotatorState>();
  readonly movers = new Map<string, MoverState>();
  /** switches, plates and lenses: is each one active? */
  readonly signals = new Map<string, boolean>();
  readonly events: PuzzleEvent[] = [];
  broken = false;
  moves = 0;
  private readonly devices = new Map<string, Device>();
  private readonly level: LevelDef;

  constructor(level: LevelDef) {
    this.level = level;
    for (const d of level.devices) {
      if (this.devices.has(d.id)) throw new Error(`Two devices are called ${d.id}`);
      this.devices.set(d.id, d);
      if (d.kind === 'rotator') this.rotators.set(d.id, { def: d, state: 'idle', index: d.start ?? 0, from: d.start ?? 0, t: 1, back: false });
      else if (d.kind === 'mover') this.movers.set(d.id, { def: d, state: d.when.length ? 'locked' : 'idle', t: 0, dir: 1, wait: 0, opened: false });
      else if (d.kind === 'switch' || d.kind === 'plate' || d.kind === 'lens') this.signals.set(d.id, false);
    }
    for (const id of this.wires()) if (id !== 'break' && !this.signals.has(id)) throw new Error(`Nothing is called ${id}`);
  }

  private wires(): string[] {
    return [...this.level.devices.flatMap(d => (d.kind === 'mover' ? d.when : [])), ...this.level.exitNeeds, ...(this.level.breakWhen ?? [])];
  }

  on(id: string): boolean { return id === 'break' ? this.broken : this.signals.get(id) ?? false; }
  all(ids: string[]): boolean { return ids.every(i => this.on(i)); }

  /** Turn a structure by a quarter. False if it cannot turn now. */
  rotate(id: string): boolean {
    const r = this.rotators.get(id);
    if (!r || r.state !== 'idle') return false;
    r.from = r.index; r.index += r.def.turn ?? 1; r.t = 0; r.back = false; r.state = 'moving';
    this.moves++; this.events.push({ type: 'turn', id });
    return true;
  }
  /** Something is in the way: go back to where the turn began. */
  jam(id: string): void {
    const r = this.rotators.get(id);
    if (!r || r.state !== 'moving' || r.back) return;
    r.back = true; this.events.push({ type: 'jam', id });
  }
  /** The angle in quarter turns, eased. */
  angle(id: string): number {
    const r = this.rotators.get(id)!;
    return r.from + (r.index - r.from) * heave(r.t);
  }

  flip(id: string): boolean {
    if (this.devices.get(id)?.kind !== 'switch') return false;
    this.moves++; this.set(id, !this.signals.get(id)); return true;
  }
  press(id: string, held: boolean): void {
    const d = this.devices.get(id);
    if (d?.kind !== 'plate' || (d.latch && this.signals.get(id))) return;
    if (this.signals.get(id) !== held) this.set(id, held);
  }
  /** A pulse reached a lens. True if it woke. */
  strike(id: string): boolean {
    const d = this.devices.get(id);
    if (d?.kind !== 'lens' || this.signals.get(id)) return false;
    if (d.group) {
      const mates = this.level.devices.filter((x): x is Lens => x.kind === 'lens' && x.group === d.group);
      if (mates.some(m => (m.order ?? 0) < (d.order ?? 0) && !this.signals.get(m.id))) {
        for (const m of mates) if (this.signals.get(m.id)) this.set(m.id, false);
        this.events.push({ type: 'wrong', group: d.group });
        return false;
      }
    }
    this.set(id, true); return true;
  }
  private set(id: string, v: boolean): void {
    this.signals.set(id, v);
    this.events.push({ type: v ? 'on' : 'off', id, kind: this.devices.get(id)!.kind });
  }

  /** How far a mover has gone, 0 to 1, eased. */
  travel(id: string): number {
    const t = this.movers.get(id)!.t;
    return t * t * (3 - 2 * t);
  }

  step(dt: number): void {
    for (const [id, r] of this.rotators) {
      if (r.state !== 'moving') continue;
      r.t += (r.back ? -1 : 1) * dt / TURN_TIME;
      if (r.t >= 1 || r.t <= 0) {
        if (r.back) { r.index = r.from; }
        r.from = r.index; r.t = 1; r.state = 'idle'; r.back = false;
        this.events.push({ type: 'turned', id });
      }
    }
    if (!this.broken && this.level.breakWhen && this.all(this.level.breakWhen)) { this.broken = true; this.events.push({ type: 'break' }); }
    for (const [id, m] of this.movers) this.stepMover(id, m, dt);
  }

  private stepMover(id: string, m: MoverState, dt: number): void {
    const powered = this.all(m.def.when) || (m.def.latch === true && m.opened);
    if (powered) m.opened = true;
    const before = m.state;
    if (m.def.loop !== undefined) {
      if (!powered) { m.state = 'disabled'; return; }
      if (m.wait > 0) { m.wait -= dt; m.state = 'idle'; return; }
      m.t += m.dir * dt / m.def.time; m.state = 'moving';
      if (m.t >= 1 || m.t <= 0) { m.t = Math.min(1, Math.max(0, m.t)); m.dir = m.t >= 1 ? -1 : 1; m.wait = m.def.loop; this.events.push({ type: 'arrive', id }); }
      else if (before !== 'moving') this.events.push({ type: 'move', id });
      return;
    }
    const goal = powered ? 1 : 0;
    if (m.t === goal) { m.state = goal ? 'active' : 'locked'; return; }
    m.state = 'moving';
    m.t = goal > m.t ? Math.min(1, m.t + dt / m.def.time) : Math.max(0, m.t - dt / m.def.time);
    if (before !== 'moving') this.events.push({ type: 'move', id });
    if (m.t === goal) { m.state = goal ? 'active' : 'locked'; this.events.push({ type: 'arrive', id }); }
  }
  /** Hold a mover where it was: something is under it. */
  hold(id: string, dt: number): void {
    const m = this.movers.get(id);
    if (!m || m.state !== 'moving') return;
    if (m.def.loop !== undefined) { m.t = Math.min(1, Math.max(0, m.t - m.dir * dt * 2 / m.def.time)); m.dir = m.dir === 1 ? -1 : 1; }
    else m.t = Math.min(1, m.t + 3 * dt / m.def.time);
  }

  /** What the developer overlay shows. */
  report(): string[] {
    return [
      ...[...this.rotators].map(([id, r]) => `${id}: ${r.state} ${(((r.index % 4) + 4) % 4) * 90}`),
      ...[...this.movers].map(([id, m]) => `${id}: ${m.state} ${m.t.toFixed(2)}`),
      ...[...this.signals].map(([id, v]) => `${id}: ${v ? 'active' : 'idle'}`),
    ];
  }
}
