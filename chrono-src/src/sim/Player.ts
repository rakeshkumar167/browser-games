// Walking, standing on things that move, and falling off them.
import type { Box } from './types';
import type { Sim } from './Sim';

export const HALF = 0.28, TALL = 1.75, EYE = 1.62, STEP = 0.46, WALK = 3.8;
const GRAVITY = 20;
export interface Solid { b: Box; was: Box; id: string; i: number }

export class Player {
  x = 0; y = 0; z = 0; yaw = 0; pitch = 0; vx = 0; vz = 0; vy = 0; grounded = true;
  /** what is underfoot: a mechanism and which piece of it */
  on: { id: string; i: number } | null = null;
  /** metres walked, for footsteps */
  walked = 0;
  place(x: number, y: number, z: number, yaw: number): void { this.x = x; this.y = y; this.z = z; this.yaw = yaw; this.vx = this.vz = this.vy = 0; this.grounded = true; this.on = null; }
  get speed(): number { return Math.hypot(this.vx, this.vz); }

  private blocked(x: number, z: number, s: Solid[]): boolean {
    for (const { b } of s) {
      if (b.y + b.h / 2 <= this.y + STEP || b.y - b.h / 2 >= this.y + TALL) continue; const w = b.w / 2 + HALF, d = b.d / 2 + HALF;
      if (Math.abs(x - b.x) >= w || Math.abs(z - b.z) >= d) continue;
      // something that has closed round the player does not hold them, as long as they move out of it
      if (Math.abs(this.x - b.x) < w - 1e-6 && Math.abs(this.z - b.z) < d - 1e-6 && Math.hypot(x - b.x, z - b.z) > Math.hypot(this.x - b.x, this.z - b.z)) continue;
      return true;
    }
    return false;
  }
  step(mx: number, mz: number, dt: number, sim: Sim): void {
    const s = sim.solids, ride = this.on && s.find(q => q.id === this.on!.id && q.i === this.on!.i);
    if (ride) { const dx = ride.b.x - ride.was.x, dz = ride.b.z - ride.was.z; if (Math.hypot(dx, dz) < 0.6) { if (!this.blocked(this.x + dx, this.z, s)) this.x += dx; if (!this.blocked(this.x, this.z + dz, s)) this.z += dz; } }
    const len = Math.hypot(mx, mz), k = len > 1 ? 1 / len : 1, sin = Math.sin(this.yaw), cos = Math.cos(this.yaw), tx = (mx * cos + mz * sin) * k * WALK, tz = (-mx * sin + mz * cos) * k * WALK;
    const grip = Math.min(1, dt * (this.grounded ? 14 : 3)); this.vx += (tx - this.vx) * grip; this.vz += (tz - this.vz) * grip;
    const x0 = this.x, z0 = this.z;
    if (!this.blocked(this.x + this.vx * dt, this.z, s)) this.x += this.vx * dt; else this.vx = 0;
    if (!this.blocked(this.x, this.z + this.vz * dt, s)) this.z += this.vz * dt; else this.vz = 0;
    let top = -Infinity, hit: Solid | null = null;
    const lost = !this.grounded && this.vy < -4.5; // a long fall is a fall, even with a moving stone below
    for (const q of s) { if (lost && q.id) continue; const b = q.b, t = b.y + b.h / 2; if (t <= this.y + STEP && t > top && Math.abs(this.x - b.x) < b.w / 2 + HALF * 0.6 && Math.abs(this.z - b.z) < b.d / 2 + HALF * 0.6) { top = t; hit = q; } }
    if (this.grounded && top >= this.y - STEP) { this.y = top; this.vy = 0; }
    else {
      this.vy -= GRAVITY * dt; const y = this.y + this.vy * dt;
      if (this.vy <= 0 && y <= top) { if (!this.grounded && this.vy < -3) sim.emit('land', '', [this.x, top, this.z], -this.vy); this.y = top; this.vy = 0; this.grounded = true; } else { this.y = y; this.grounded = false; hit = null; }
    }
    this.on = hit && this.grounded ? { id: hit.id, i: hit.i } : null;
    if (this.grounded) { const was = this.walked; this.walked += Math.hypot(this.x - x0, this.z - z0); if (Math.floor(was / 1.55) !== Math.floor(this.walked / 1.55)) sim.emit('step', this.on?.id ?? '', [this.x, this.y, this.z]); }
  }
}
