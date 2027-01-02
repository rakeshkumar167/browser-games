// Plays a room through the same inputs a person has: keys, and where they look.
import { EYE } from '../src/sim/Player';
import { idle, Sim, type Input } from '../src/sim/Sim';
import type { LevelDef, V3 } from '../src/sim/types';

export class Bot {
  readonly sim: Sim; yaw: number; pitch = 0; log: Input[] = [];
  constructor(level: LevelDef) { this.sim = new Sim(level); this.yaw = level.start.yaw; }
  tick(i: Partial<Input> = {}): void { const q = { ...idle(), yaw: this.yaw, pitch: this.pitch, ...i }; this.log.push({ ...q }); this.sim.step(q); }
  wait(s: number): void { for (let i = 0; i < s * 60; i++) this.tick(); }
  until(f: () => boolean, what: string, most = 60, i: Partial<Input> = {}): void { for (let k = 0; k < most * 60; k++) { if (f()) return; this.tick(i); } throw new Error(`waited too long for ${what}`); }
  look(at: V3): void { const p = this.sim.player, x = at[0] - p.x, y = at[1] - p.y - EYE, z = at[2] - p.z; this.yaw = Math.atan2(-x, -z); this.pitch = Math.atan2(y, Math.hypot(x, z)); }
  aim(id: string): void { const m = this.sim.mech(id)!, all = m.def.aim ?? m.parts.filter(p => !p.hidden); for (const b of all) { this.look([b.x, b.y, b.z]); this.tick(); if (this.sim.target === m) return; } if (this.sim.target !== m) throw new Error(`pointing at ${id} found ${this.sim.target?.def.id}`); }
  freeze(id: string): void { this.aim(id); this.tick({ freeze: true }); if (!this.sim.mech(id)!.frozen) throw new Error(`${id} did not freeze`); }
  rewind(id: string, to: () => boolean): void { this.aim(id); this.until(to, `rewinding ${id}`, 20, { rewind: true }); this.tick(); }
  /** false if it fell or got stuck on the way */
  go(x: number, z: number, near = 0.15, most = 12): boolean {
    const p = this.sim.player, f = this.sim.falls; for (let k = 0; k < most * 60; k++) { const dx = x - p.x, dz = z - p.z; if (this.sim.complete || Math.hypot(dx, dz) < near) return true; if (this.sim.falls > f) return false; this.yaw = Math.atan2(-dx, -dz); this.pitch = 0; this.tick({ mz: -Math.min(1, Math.hypot(dx, dz) * 3) }); } return false;
  }
  path(...to: [number, number][]): void { for (const [x, z] of to) if (!this.go(x, z)) throw new Error(`could not reach ${x}, ${z}; at ${this.sim.player.x.toFixed(1)}, ${this.sim.player.y.toFixed(1)}, ${this.sim.player.z.toFixed(1)}`); }
  echo(f: () => void): void { this.tick({ record: true }); f(); const n = this.sim.echoesMade; this.tick({ record: true }); if (this.sim.echoesMade !== n + 1) throw new Error('no echo was made'); }
  use(id: string): void { const l = this.sim.level.levers!.find(q => q.id === id)!; this.look([l.x, l.y + 1, l.z]); this.tick(); if (this.sim.lever !== l) throw new Error(`cannot reach lever ${id}`); this.tick({ use: true }); }
}
