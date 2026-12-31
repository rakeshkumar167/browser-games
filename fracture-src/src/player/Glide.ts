// Moves an upright capsule through the world: sweep, slide along what it meets, climb small steps, stay on slopes.
// Rapier's own character controller loses steps on flat ground, so only its shape casts are used here.
import type { Quaternion } from 'three';
import { Vector3 } from 'three';
import { RAPIER, type PhysicsWorld } from '../physics/PhysicsWorld';

const SKIN = 0.015, STEP_UP = 0.36, WALKABLE = 0.62;
const O = new Vector3();
export interface Moved { grounded: boolean; rose: number; bumped: boolean }

export class Glide {
  private shape: RAPIER.Capsule;
  constructor(private readonly phys: PhysicsWorld, private readonly self: RAPIER.Collider, private readonly r: number) { this.shape = new RAPIER.Capsule(1, r - SKIN); }
  setHalf(h: number): void { this.shape = new RAPIER.Capsule(h, this.r - SKIN); }
  private cast(p: Vector3, q: Quaternion, dir: Vector3, far: number): { t: number; n: Vector3 } | null {
    const h = this.phys.world.castShape(p, q, dir, this.shape, SKIN, far, false, undefined, undefined, this.self);
    return h ? { t: Math.max(0, h.time_of_impact), n: new Vector3(h.normal1.x, h.normal1.y, h.normal1.z) } : null;
  }
  /** Out of anything the body has ended up inside. */
  private free(p: Vector3, q: Quaternion): void {
    for (let i = 0; i < 3; i++) {
      let push: Vector3 | null = null;
      this.phys.world.intersectionsWithShape(p, q, this.shape, c => {
        if (this.phys.isBall(c)) return true;
        const h = c.contactShape(this.shape, p, q, 0);
        if (h && h.distance < -0.001) { push = O.set(h.normal1.x, h.normal1.y, h.normal1.z).multiplyScalar(Math.min(0.12, -h.distance + 0.002)).clone(); return false; }
        return true;
      }, undefined, undefined, this.self);
      if (!push) return; p.add(push);
    }
  }
  /** Sweeps along `move`, turning aside at each surface. floor: surfaces that can be stood on do not turn it. */
  private slide(p: Vector3, q: Quaternion, move: Vector3, up: Vector3, flat: boolean): { floor: boolean; bumped: boolean } {
    const left = move.clone(), first = move.clone(), dir = new Vector3(); let floor = false, bumped = false; const met: Vector3[] = [];
    for (let i = 0; i < 4; i++) {
      const far = left.length(); if (far < 1e-5) break;
      dir.copy(left).divideScalar(far); const h = this.cast(p, q, dir, far);
      if (!h) { p.add(left); break; }
      p.addScaledVector(dir, h.t); left.multiplyScalar(1 - h.t / far);
      const n = h.n, tilt = n.dot(up); if (tilt > WALKABLE) floor = true; if (tilt < -0.5) bumped = true;
      if (flat && Math.abs(tilt) < 0.999) { n.addScaledVector(up, -tilt); if (n.lengthSq() < 1e-4) break; n.normalize(); }
      left.addScaledVector(n, -left.dot(n));
      for (const m of met) if (left.dot(m) < -1e-4) { const edge = new Vector3().crossVectors(m, n); if (edge.lengthSq() < 1e-6) left.set(0, 0, 0); else { edge.normalize(); left.copy(edge.multiplyScalar(left.dot(edge))); } }
      met.push(n.clone()); if (left.dot(first) <= 0) break;
      p.addScaledVector(n, 0.0005);
    }
    return { floor, bumped };
  }
  /** On the ground: up a little, across, and back down onto whatever is there. */
  walk(p: Vector3, q: Quaternion, up: Vector3, move: Vector3, snap: number, step = STEP_UP): Moved {
    this.free(p, q);
    const was = p.dot(up), down = up.clone().negate(), lift = this.cast(p, q, up, step)?.t ?? step, from = p.clone();
    p.addScaledVector(up, lift); this.slide(p, q, move, up, true);
    let h = this.cast(p, q, down, lift + snap);
    if (h && h.n.dot(up) <= WALKABLE && move.lengthSq() > 0) { // met the side of something: is there footing under the middle?
      const under = this.phys.ray(p, down, lift + snap + 1.2, this.self);
      if (!under || under.normal.dot(up) < WALKABLE) { p.copy(from); this.slide(p, q, move, up, true); h = this.cast(p, q, down, snap); }
    }
    if (!h) { p.addScaledVector(up, -lift); return { grounded: false, rose: p.dot(up) - was, bumped: false }; }
    p.addScaledVector(down, h.t);
    return { grounded: true, rose: p.dot(up) - was, bumped: false };
  }
  /** In the air, or on a wall. */
  fly(p: Vector3, q: Quaternion, up: Vector3, move: Vector3): Moved {
    this.free(p, q);
    const was = p.dot(up), r = this.slide(p, q, move, up, false);
    return { grounded: r.floor && move.dot(up) <= 0, rose: p.dot(up) - was, bumped: r.bumped };
  }
}
