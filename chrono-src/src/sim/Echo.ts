// A recording of the player, and the duplicate that plays it back. An echo repeats; it never decides.
import { HALF, TALL } from './Player';
import type { Sim } from './Sim';

export interface Frame { x: number; y: number; z: number; yaw: number }
export class Take { readonly frames: Frame[] = []; readonly acts: { at: number; lever: string }[] = []; }

export class Echo {
  t = 0; speed = 0; waiting = false; usedAt = -99;
  constructor(readonly take: Take, readonly tint: number) {}
  get at(): Frame { return this.take.frames[Math.min(this.t, this.take.frames.length - 1)]; }
  get done(): boolean { return this.t >= this.take.frames.length - 1; }
  restart(): void { this.t = 0; this.waiting = false; this.usedAt = -99; }
  step(sim: Sim): void {
    for (const a of this.take.acts) if (a.at === this.t && !this.waiting) { this.usedAt = sim.ticks; sim.pull(a.lever, this.at, true); }
    if (this.done) { this.speed = 0; return; }
    const a = this.at, b = this.take.frames[this.t + 1];
    this.waiting = sim.solids.some(q => q.b.h > 0 && sim.mech(q.id)?.def.gate && b.y + 0.3 < q.b.y + q.b.h / 2 && b.y + TALL - 0.3 > q.b.y - q.b.h / 2 && Math.abs(b.x - q.b.x) < q.b.w / 2 + HALF && Math.abs(b.z - q.b.z) < q.b.d / 2 + HALF);
    if (this.waiting) { this.speed = 0; return; }
    this.speed = Math.hypot(b.x - a.x, b.z - a.z) * 60; this.t++;
  }
}
