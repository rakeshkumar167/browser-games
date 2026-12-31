// The explorer's body. All movement is worked out relative to `up`, which gravity can change.
import { Quaternion, Vector3 } from 'three';
import type { Dir } from '../levels/types';
import { Glide } from './Glide';
import { DIRS, G, RAPIER, STEP, type PhysicsWorld, type Structure } from '../physics/PhysicsWorld';

export interface Input {
  x: number; y: number; jump: boolean; sprint: boolean; walk: boolean; slide: boolean;
  interact: boolean; rotate: boolean; gravity: boolean; pulse: boolean;
}
export const noInput = (): Input => ({ x: 0, y: 0, jump: false, sprint: false, walk: false, slide: false, interact: false, rotate: false, gravity: false, pulse: false });
export type Pose = 'ground' | 'air' | 'slide' | 'crouch' | 'hang' | 'mantle' | 'wall';

export const R = 0.3, TALL = 0.55, SHORT = 0.15;
export const SPEED = { walk: 1.9, jog: 4.4, sprint: 7 };
const JUMP = 7.55, FALL_MAX = 24;
const X = new Vector3(), Y = new Vector3();

export class PlayerController {
  readonly pos = new Vector3();
  readonly up = new Vector3(0, 1, 0);
  /** turns the upright pose so that its Y axis is `up` */
  readonly frame = new Quaternion();
  yaw = 0; pitch = -0.12;
  /** the way the body faces, as a yaw in the same frame */
  facing = 0;
  readonly run = new Vector3();
  rise = 0; speed = 0;
  pose: Pose = 'air';
  dir: Dir = 'down';
  half = TALL;
  ride: Structure | null = null;
  time = 0;
  /** height fallen, for the landing sound */
  landed = 0;
  readonly cues: string[] = [];
  readonly collider: RAPIER.Collider;
  private readonly glide: Glide;
  private sinceGround = 1; private sinceJumpKey = 1; private sinceJump = 1; private flips = 1; private noGrab = 0;
  private hold: { on: Structure | null; edge: Vector3; out: Vector3 } | null = null;
  private climb: { a: Vector3; b: Vector3; c: Vector3; t: number; on: Structure | null } | null = null;
  private slideT = 0;
  private readonly slideDir = new Vector3();
  private readonly phys: PhysicsWorld;

  constructor(phys: PhysicsWorld) {
    this.phys = phys;
    this.collider = phys.world.createCollider(RAPIER.ColliderDesc.capsule(TALL, R).setFriction(0));
    this.glide = new Glide(phys, this.collider, R); this.glide.setHalf(TALL);
  }

  // --- directions ---
  dirOf(yaw: number, pitch = 0, out = new Vector3()): Vector3 {
    return out.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)).applyQuaternion(this.frame);
  }
  yawOf(v: Vector3): number { X.copy(v).applyQuaternion(Y4.copy(this.frame).invert()); return Math.atan2(-X.x, -X.z); }
  look(out = new Vector3()): Vector3 { return this.dirOf(this.yaw, this.pitch, out); }
  feet(out = new Vector3()): Vector3 { return out.copy(this.pos).addScaledVector(this.up, -this.half - R); }
  head(out = new Vector3()): Vector3 { return out.copy(this.pos).addScaledVector(this.up, 0.62); }
  get grounded(): boolean { return this.pose === 'ground' || this.pose === 'slide' || this.pose === 'crouch'; }

  spawn(feet: Vector3, yaw: number, dir: Dir): void {
    this.dir = dir; this.up.copy(DIRS[dir]).negate();
    this.frame.identity();
    if (dir === 'up') this.frame.setFromAxisAngle(X.set(0, 0, 1), Math.PI); else this.frame.setFromUnitVectors(X.set(0, 1, 0), this.up);
    this.half = TALL; this.collider.setHalfHeight(TALL); this.glide.setHalf(TALL);
    this.pos.copy(feet).addScaledVector(this.up, TALL + R + 0.03);
    this.yaw = this.facing = yaw; this.pitch = -0.12; this.run.set(0, 0, 0); this.rise = 0; this.pose = 'air'; this.hold = null; this.climb = null; this.ride = null;
    this.flips = 1; this.sinceGround = 1; this.sinceJumpKey = 1; this.sync();
  }
  private sync(): void { this.collider.setTranslation(this.pos); this.collider.setRotation(this.frame); }

  // --- gravity ---
  /** Turns the body to a new gravity. False if there is no room to stand that way. */
  turnTo(dir: Dir, free = false): boolean {
    if (dir === this.dir) return false;
    const grounded = this.grounded || this.sinceGround < 0.12 || this.pose === 'hang';
    if (!free && (this.pose === 'mantle' || (!grounded && this.flips <= 0))) return false;
    const up = DIRS[dir].clone().negate(), down = DIRS[dir], look = this.look(), need = TALL + 0.02;
    const other = (c: RAPIER.Collider) => !this.phys.isBall(c);
    const above = this.phys.sweepBall(this.pos, up, need, R * 0.95, this.collider, other), below = this.phys.sweepBall(this.pos, down, need, R * 0.95, this.collider, other);
    if (above + below < need * 1.8 && !free) return false;
    if (!free && !grounded) this.flips--;
    this.pos.addScaledVector(up, (need - below) - (need - above));
    const turn = new Quaternion();
    if (this.up.dot(up) < -0.9) turn.setFromAxisAngle(this.dirOf(this.yaw), Math.PI); else turn.setFromUnitVectors(this.up, up);
    const face = this.dirOf(this.facing), was = this.up.clone(), vel = this.run.clone().addScaledVector(this.up, this.rise * 0.35);
    this.frame.premultiply(turn).normalize(); this.up.copy(up); this.dir = dir;
    // keep looking the same way, as far as the new floor allows
    const l = look.clone().applyQuaternion(this.frame.clone().invert());
    if (Math.hypot(l.x, l.z) < 0.35) { this.yaw = this.yawOf(was.multiplyScalar(l.y < 0 ? 1 : -1)); this.pitch = -0.2; }
    else { this.yaw = Math.atan2(-l.x, -l.z); this.pitch = Math.max(-0.7, Math.min(0.5, Math.asin(Math.max(-1, Math.min(1, l.y))))); }
    this.facing = Math.abs(face.dot(up)) > 0.8 ? this.yaw : this.yawOf(face);
    this.run.copy(vel).addScaledVector(up, -vel.dot(up)).clampLength(0, SPEED.jog); this.rise = Math.max(-3, Math.min(0, vel.dot(up)));
    this.setHalf(TALL, true); this.pose = 'air'; this.sinceGround = 1; this.hold = null; this.ride = null; this.noGrab = 0.25; this.sync();
    this.cues.push('gravity');
    return true;
  }
  private setHalf(h: number, centre = false): void {
    if (h === this.half) return;
    if (!centre) this.pos.addScaledVector(this.up, h - this.half);
    this.half = h; this.collider.setHalfHeight(h); this.glide.setHalf(h); this.sync();
  }
  private canStand(): boolean {
    const need = (TALL - this.half) * 2 + 0.03;
    return this.phys.sweepBall(this.pos.clone().addScaledVector(this.up, this.half), this.up, need, R * 0.9, this.collider, c => !this.phys.isBall(c)) >= need;
  }

  // --- one step ---
  /** Moves the body with whatever it stands on. Call after the world has stepped. */
  carried(): void {
    const s = this.climb?.on ?? this.hold?.on ?? this.ride;
    if (!s?.moving) return;
    if (this.climb) for (const p of [this.climb.a, this.climb.b, this.climb.c]) this.phys.carry(s, p);
    if (this.hold) { this.phys.carry(s, this.hold.edge); this.hold.out.applyQuaternion(s.wasQuat.clone().invert()).applyQuaternion(s.quat); if (Math.abs(this.hold.out.dot(this.up)) > 0.3) this.drop(); }
    const from = this.pos.clone(); this.phys.carry(s, this.pos);
    this.carriedBy.subVectors(this.pos, from).divideScalar(STEP);
    const ahead = this.dirOf(this.yaw), turned = ahead.clone().applyQuaternion(s.wasQuat.clone().invert()).applyQuaternion(s.quat);
    if (Math.abs(turned.dot(this.up)) < 0.01) { const d = this.yawOf(turned) - this.yaw; const a = Math.atan2(Math.sin(d), Math.cos(d)); this.yaw += a; this.facing += a; }
    this.sync();
  }
  readonly carriedBy = new Vector3();

  /** Pushes the body out of moving stone. Returns the structures that still press on it. */
  unstick(): Structure[] {
    const pinned = new Set<Structure>();
    for (const s of this.phys.structures.values()) {
      if (!s.moving) continue;
      for (const c of s.colliders) {
        const hit = this.collider.contactCollider(c, 0);
        if (!hit || hit.distance > -0.01) continue;
        const n = X.set(hit.normal1.x, hit.normal1.y, hit.normal1.z).clone(), depth = -hit.distance;
        const free = this.phys.sweepBall(this.pos, n.clone().negate(), depth, R * 0.9, this.collider, o => !this.phys.isBall(o) && this.phys.structureOf(o) !== s);
        this.pos.addScaledVector(n, -Math.min(depth, free)); this.sync();
        if (free < depth - 0.03 || this.buried(s)) pinned.add(s);
      }
    }
    return [...pinned];
  }
  private buried(not: Structure): boolean {
    let bad = false;
    this.phys.world.intersectionsWithShape(this.pos, this.frame, this.collider.shape, c => {
      if (this.phys.isBall(c) || this.phys.structureOf(c) === not) return true;
      const h = this.collider.contactCollider(c, 0); if (h && h.distance < -0.09) bad = true; return !bad;
    }, undefined, undefined, this.collider);
    return bad;
  }

  step(input: Input): void {
    const dt = STEP; this.time += dt; this.landed = 0;
    this.sinceGround += dt; this.sinceJumpKey += dt; this.sinceJump += dt; this.noGrab = Math.max(0, this.noGrab - dt);
    if (input.jump) this.sinceJumpKey = 0;
    if (this.pose === 'mantle') return this.stepMantle(dt);
    if (this.pose === 'hang') return this.stepHang(input);
    const ahead = this.dirOf(this.yaw), side = new Vector3().crossVectors(ahead, this.up);
    const want = ahead.multiplyScalar(input.y).addScaledVector(side, input.x), len = Math.min(1, want.length());
    if (len > 0.01) want.normalize(); else want.set(0, 0, 0);
    if (this.pose === 'wall') return this.stepWall(input, dt);

    if (input.slide && this.pose === 'ground' && this.run.length() > 2.5) {
      this.pose = 'slide'; this.slideT = 0.85; this.slideDir.copy(this.run).normalize(); this.run.setLength(Math.max(7, this.run.length())); this.setHalf(SHORT); this.cues.push('slide');
    } else if (input.slide && this.pose === 'ground') { this.pose = 'crouch'; this.slideT = 0.4; this.setHalf(SHORT); }

    let top = input.walk ? SPEED.walk : input.sprint ? SPEED.sprint : SPEED.jog;
    if (this.pose === 'slide') {
      this.slideT -= dt; this.run.copy(this.slideDir).multiplyScalar(3.6 + 4 * Math.max(0, this.slideT / 0.85));
      if (this.slideT <= 0) this.pose = 'crouch';
    } else {
      if (this.pose === 'crouch') { top = 2; this.slideT -= dt; if (this.slideT <= 0 && this.canStand()) { this.setHalf(TALL); this.pose = 'ground'; } }
      const goal = want.clone().multiplyScalar(top * len), gap = goal.sub(this.run), rate = (this.pose === 'air' ? (len > 0 ? 17 : 5) : len > 0 ? 38 : 46) * dt;
      this.run.add(gap.clampLength(0, rate));
    }
    if (len > 0.01 && this.pose !== 'slide') this.facing = turnTowards(this.facing, this.yawOf(want), (this.pose === 'air' ? 7 : 13) * dt);

    // jumping: a moment of grace after an edge, and before a landing
    if (this.sinceJumpKey < 0.14 && this.sinceGround < 0.12 && (this.pose !== 'crouch' || this.canStand())) {
      this.setHalf(TALL); this.rise = JUMP; this.pose = 'air'; this.sinceGround = 1; this.sinceJumpKey = 1; this.sinceJump = 0;
      if (this.ride?.moving) this.run.add(this.carriedBy.clone().addScaledVector(this.up, -this.carriedBy.dot(this.up)).clampLength(0, 5));
      this.ride = null; this.cues.push('jump');
    }
    const air = this.pose === 'air';
    if (air) this.rise = Math.max(-FALL_MAX, this.rise - G * dt);

    const from = this.pos.clone(), move = this.run.clone().multiplyScalar(dt);
    const got = air ? this.glide.fly(this.pos, this.frame, this.up, move.addScaledVector(this.up, this.rise * dt)) : this.glide.walk(this.pos, this.frame, this.up, move, 0.3, this.half === TALL ? undefined : 0.12);
    const done = this.pos.clone().sub(from), rose = got.rose; this.sync();
    const flat = done.clone().addScaledVector(this.up, -rose); this.speed = flat.length() / dt;
    if (this.speed < this.run.length() - 0.5) this.run.lerp(flat.divideScalar(dt), 0.5);
    this.pushBalls(want, len);

    const down = got.grounded && !(air && this.rise > 0.5);
    if (air && this.rise > 0 && got.bumped) this.rise = 0;
    if (down) {
      if (air) { this.landed = -this.rise; this.cues.push('land'); this.pose = 'ground'; }
      this.rise = 0; this.sinceGround = 0; this.flips = 1; this.findRide();
    } else if (!air) {
      if (this.pose !== 'ground' && this.canStand()) this.setHalf(TALL);
      this.pose = 'air'; this.rise = 0; this.ride = null;
    } else if (this.noGrab <= 0 && this.half === TALL) {
      if (len > 0.01 && this.tryWall(want)) return;
      if (this.rise < 3 && (len > 0.01 || this.rise < -1)) this.tryLedge(len > 0.01 ? want : this.dirOf(this.facing));
    }
    if (this.pose === 'ground' && len > 0.01) this.tryWall(want);
  }
  private findRide(): void {
    const h = this.phys.ray(this.pos, DIRS[this.dir], this.half + R + 0.45, this.collider);
    this.ride = h ? this.phys.structureOf(h.collider) ?? null : this.ride;
  }
  private pushBalls(want: Vector3, len: number): void {
    for (const b of this.phys.balls) {
      const t = b.body.translation(), to = X.set(t.x, t.y, t.z).sub(this.pos), h = to.dot(this.up); to.addScaledVector(this.up, -h);
      const d = to.length();
      if (d > b.def.r + R + 0.16 || Math.abs(h) > b.def.r + 0.7 || len < 0.01 || d < 0.01) continue;
      to.divideScalar(d); const into = want.dot(to); if (into < 0.3) continue;
      if (b.seated && (b.lean += STEP * 2) < 1.4) continue; // it takes a determined shove to move it from its place
      const v = b.body.linvel(), cur = Y.set(v.x, v.y, v.z), aim = to.clone().lerp(want, 0.8).normalize().multiplyScalar(2.9 * into);
      const rise = cur.dot(this.up); cur.addScaledVector(this.up, -rise).lerp(aim, 0.3).addScaledVector(this.up, rise);
      b.body.setLinvel(cur, true); b.pushed = 0.15;
    }
  }

  // --- ledges ---
  private tryLedge(want: Vector3): boolean {
    let wall: { t: number; normal: Vector3; collider: RAPIER.Collider } | null = null;
    const from = new Vector3();
    for (const h of [0.85, 0.45, 0.05, -0.35, -0.7]) {
      from.copy(this.pos).addScaledVector(this.up, h);
      const hit = this.phys.ray(from, want, 0.8, this.collider, c => !this.phys.isBall(c));
      if (hit && hit.t > 0.05 && Math.abs(hit.normal.dot(this.up)) < 0.25 && hit.normal.dot(want) < -0.4) { wall = hit; break; }
    }
    if (!wall) return false;
    const out = wall.normal.clone().addScaledVector(this.up, -wall.normal.dot(this.up)).normalize();
    const face = from.addScaledVector(want, wall.t); face.addScaledVector(this.up, -face.clone().sub(this.pos).dot(this.up));
    const high = 1.22, start = face.clone().addScaledVector(out, -0.22).addScaledVector(this.up, high);
    if (this.phys.sweepBall(this.pos, this.up, high, 0.12, this.collider) < high - 0.05) return false;
    const top = this.phys.ray(start, DIRS[this.dir], high + 0.75, this.collider, c => !this.phys.isBall(c));
    if (!top || top.t < 0.02 || top.normal.dot(this.up) < 0.85) return false;
    const height = high - top.t, edge = face.addScaledVector(this.up, height);
    const stand = edge.clone().addScaledVector(out, -0.42).addScaledVector(this.up, TALL + R + 0.05);
    if (this.phys.world.intersectionWithShape(stand, this.frame, new RAPIER.Capsule(TALL, R * 0.9), undefined, undefined, this.collider)) return false;
    const on = this.phys.structureOf(top.collider) ?? null;
    this.facing = this.yawOf(out.clone().negate()); this.run.set(0, 0, 0); this.rise = 0; this.speed = 0; this.ride = null;
    this.hold = { on, edge, out };
    if (height < 0.35) { this.startMantle(); return true; }
    this.pose = 'hang'; this.time = 0; this.sinceJumpKey = 1; this.cues.push('grab'); this.placeHang(); return true;
  }
  private placeHang(): void { const h = this.hold!; this.pos.copy(h.edge).addScaledVector(this.up, -1.05).addScaledVector(h.out, 0.36); this.sync(); }
  private stepHang(input: Input): void {
    const h = this.hold!; this.speed = 0;
    this.pos.lerp(X.copy(h.edge).addScaledVector(this.up, -1.05).addScaledVector(h.out, 0.36), 0.4); this.sync();
    if (input.slide || (input.y < 0 && this.time > 0.3)) return this.drop();
    if (this.sinceJumpKey < 0.14 || (input.y > 0 && this.time > 0.32)) this.startMantle();
  }
  private drop(): void { this.pose = 'air'; this.hold = null; this.rise = 0; this.noGrab = 0.45; }
  private startMantle(): void {
    const h = this.hold!, stand = h.edge.clone().addScaledVector(h.out, -0.42).addScaledVector(this.up, TALL + R + 0.04);
    this.climb = { a: this.pos.clone(), b: this.pos.clone().addScaledVector(this.up, stand.clone().sub(this.pos).dot(this.up)), c: stand, t: 0, on: h.on };
    this.hold = null; this.pose = 'mantle'; this.sinceJumpKey = 1; this.cues.push('climb');
  }
  /** 0 to 1 while pulling up, for the animation */
  get mantleT(): number { return this.climb?.t ?? 0; }
  private stepMantle(dt: number): void {
    const c = this.climb!; c.t = Math.min(1, c.t + dt / 0.62);
    const u = Math.min(1, c.t / 0.62), f = Math.max(0, (c.t - 0.5) / 0.5);
    this.pos.lerpVectors(c.a, c.b, u * u * (3 - 2 * u)).add(X.subVectors(c.c, c.b).multiplyScalar(f * f * (3 - 2 * f))); this.sync();
    if (c.t >= 1) { this.ride = c.on; this.climb = null; this.pose = 'ground'; this.sinceGround = 0; this.flips = 1; this.speed = 0; }
  }

  // --- carved handholds ---
  readonly wallOut = new Vector3();
  climbX = 0; climbY = 0;
  private wallAhead(dir: Vector3, h = 0): { t: number; normal: Vector3; collider: RAPIER.Collider } | null {
    const hit = this.phys.ray(X.copy(this.pos).addScaledVector(this.up, h).clone(), dir, R + 0.45, this.collider, c => !this.phys.isBall(c));
    return hit && this.phys.climbable.has(hit.collider.handle) ? hit : null;
  }
  private tryWall(want: Vector3): boolean {
    if (this.noGrab > 0) return false;
    const hit = this.wallAhead(want); if (!hit || hit.normal.dot(want) > -0.6) return false;
    this.wallOut.copy(hit.normal); this.pose = 'wall'; this.run.set(0, 0, 0); this.rise = 0; this.ride = this.phys.structureOf(hit.collider) ?? null; this.time = 0;
    this.facing = this.yawOf(X.copy(hit.normal).negate().clone()); this.cues.push('grab'); this.sinceJumpKey = 1; return true;
  }
  private stepWall(input: Input, dt: number): void {
    const inward = this.wallOut.clone().negate(), side = new Vector3().crossVectors(inward, this.up);
    if (this.sinceJumpKey < 0.1) { this.pose = 'air'; this.rise = JUMP * 0.75; this.run.copy(this.wallOut).multiplyScalar(4.2); this.facing = this.yawOf(this.wallOut); this.noGrab = 0.4; this.sinceJumpKey = 1; this.cues.push('jump'); return; }
    if (input.slide) { this.pose = 'air'; this.noGrab = 0.5; return; }
    this.climbX = input.x; this.climbY = input.y;
    const hit = this.wallAhead(inward) ?? this.wallAhead(inward, -0.5);
    if (!hit) { this.noGrab = 0; this.pose = 'air'; this.rise = 0; if (!this.tryLedge(inward)) this.noGrab = 0.3; return; }
    const move = this.up.clone().multiplyScalar(input.y * 2.3 * dt).addScaledVector(side, input.x * 1.7 * dt).addScaledVector(inward, Math.max(-0.05, Math.min(0.05, hit.t - R - 0.06)));
    const got = this.glide.fly(this.pos, this.frame, this.up, move); this.sync(); this.speed = Math.hypot(input.x * 1.7, input.y * 2.3);
    if (input.y < 0 && got.grounded) { this.pose = 'ground'; this.noGrab = 0.3; return; }
    if (input.y > 0) { const f = this.facing; this.pose = 'air'; if (!this.wallAhead(inward, 0.9) && this.tryLedge(inward)) return; this.pose = 'wall'; this.facing = f; }
  }
}
const Y4 = new Quaternion();
export function turnTowards(a: number, b: number, k: number): number {
  let d = b - a; d = Math.atan2(Math.sin(d), Math.cos(d)); return a + d * Math.min(1, k);
}
