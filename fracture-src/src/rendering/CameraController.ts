// The camera behind the explorer's shoulder. It never passes through stone, and it rolls with gravity.
import { PerspectiveCamera, Quaternion, Vector3 } from 'three';
import type { Sim } from '../physics/Sim';

const A = new Vector3(), B = new Vector3(), Q = new Quaternion(), QY = new Quaternion(), QX = new Quaternion(), X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0);
export class CameraController {
  readonly camera = new PerspectiveCamera(62, 1, 0.1, 1200);
  distance = 4.3; shake = 0;
  /** a point on the camera's axis, level with the explorer: what the player aims from */
  readonly aim = new Vector3();
  private far = 4.3; private readonly at = new Vector3(); private readonly turn = new Quaternion(); private turnT = 1; private readonly look = new Quaternion(); private fresh = true; private wide = 0;

  /** Call just before gravity changes the frame, and again just after. */
  hold(): void { this.turn.copy(this.look); }
  release(sim: Sim): void { this.turn.premultiply(this.goal(sim, Q).clone().invert()); this.turnT = 0; }
  cut(): void { this.fresh = true; this.turnT = 1; }
  private goal(sim: Sim, out: Quaternion): Quaternion { const p = sim.player; return out.copy(p.frame).multiply(QY.setFromAxisAngle(Y, p.yaw)).multiply(QX.setFromAxisAngle(X, p.pitch)); }

  update(sim: Sim, pos: Vector3, dt: number, time: number): void {
    const p = sim.player; this.goal(sim, this.look);
    if (this.turnT < 1) { this.turnT = Math.min(1, this.turnT + dt / 0.6); const k = this.turnT, e = k * k * k * (k * (k * 6 - 15) + 10); this.look.multiply(Q.identity().slerp(this.turn, 1 - e)); }
    const up = A.copy(Y).applyQuaternion(this.look), head = B.copy(pos).addScaledVector(p.up, 0.55); if (this.fresh) this.at.copy(head); else this.at.lerp(head, 1 - Math.exp(-dt * 16));
    const back = new Vector3(0, 0, 1).applyQuaternion(this.look), right = new Vector3(1, 0, 0).applyQuaternion(this.look), other = (c: Parameters<typeof sim.phys.isBall>[0]) => !sim.phys.isBall(c);
    const side = Math.min(0.5, sim.phys.sweepBall(this.at, right, 0.5, 0.2, p.collider, other)), from = this.at.clone().addScaledVector(right, side * 0.9).addScaledVector(up, 0.12);
    const fall = p.pose === 'air' && p.rise < -9 ? 1 : 0; this.wide += (fall - this.wide) * Math.min(1, dt * 2.5);
    const want = this.distance * (1 + this.wide * 0.25), free = sim.phys.sweepBall(from, back, want, 0.24, p.collider, other); this.far = this.fresh ? free : free < this.far ? Math.max(free, this.far - dt * 30) : this.far + (free - this.far) * Math.min(1, dt * 3.5); this.fresh = false;
    this.camera.position.copy(from).addScaledVector(back, Math.min(this.far, free)); this.camera.quaternion.copy(this.look);
    this.aim.copy(this.camera.position).addScaledVector(back, -Math.min(this.far, free));
    if (this.shake > 0.001) { this.shake *= Math.exp(-dt * 3.2); const s = this.shake; this.camera.position.addScaledVector(right, Math.sin(time * 47) * 0.05 * s).addScaledVector(up, Math.sin(time * 61 + 2) * 0.05 * s); this.camera.rotateZ(Math.sin(time * 39) * 0.006 * s); }
    this.camera.fov = 62 + this.wide * 9 + (p.speed > 6 && p.grounded ? 3 : 0) * 1; this.camera.updateMatrixWorld();
  }
}
