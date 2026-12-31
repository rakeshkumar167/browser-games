// The Rapier world: fixed stone, moving structures that carry their own colliders, and loose spheres.
import RAPIER from '@dimforge/rapier3d-compat';
import { Euler, Quaternion, Vector3 } from 'three';
import type { Ball, Block, Dir, LevelDef } from '../levels/types';
import type { PuzzleManager } from '../puzzles/Devices';

export const STEP = 1 / 60;
export const DIRS: Record<Dir, Vector3> = { down: new Vector3(0, -1, 0), up: new Vector3(0, 1, 0), left: new Vector3(-1, 0, 0), right: new Vector3(1, 0, 0) };
export const G = 22;
const D = Math.PI / 180;
let ready: Promise<void> | null = null;
export const loadPhysics = (): Promise<void> => (ready ??= RAPIER.init());

export interface Structure {
  id: string; body: RAPIER.RigidBody; colliders: RAPIER.Collider[]; blocks: Block[]; base: Vector3;
  pos: Vector3; quat: Quaternion; wasPos: Vector3; wasQuat: Quaternion; moving: boolean;
}
export interface Loose { def: Ball; body: RAPIER.RigidBody; pushed: number; /** settled in a plate's dish */ seated: boolean; lean: number }
export const euler = (r: readonly number[] | undefined): Quaternion => (r ? new Quaternion().setFromEuler(new Euler(r[0] * D, r[1] * D, r[2] * D)) : new Quaternion());

export class PhysicsWorld {
  readonly world: RAPIER.World;
  readonly structures = new Map<string, Structure>();
  readonly balls: Loose[] = [];
  readonly climbable = new Set<number>();
  private readonly owner = new Map<number, Structure>();
  private readonly ballHandles = new Set<number>();
  private readonly level: LevelDef;

  constructor(level: LevelDef, puzzles: PuzzleManager) {
    this.level = level;
    this.world = new RAPIER.World({ x: 0, y: -G, z: 0 });
    this.world.timestep = STEP;
    for (const d of level.devices) {
      if (d.kind === 'rotator') this.addStructure(d.id, new Vector3(...d.pivot));
      if (d.kind === 'mover') this.addStructure(d.id, new Vector3(...(d.pivot ?? [0, 0, 0])));
    }
    for (const b of level.blocks) this.addBlock(b);
    for (const s of this.structures.values()) { this.pose(s, puzzles); s.body.setTranslation(s.pos, true); s.body.setRotation(s.quat, true); s.wasPos.copy(s.pos); s.wasQuat.copy(s.quat); }
    for (const d of level.devices) if (d.kind === 'ball') {
      const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(...d.p).setLinearDamping(0.35).setAngularDamping(0.6).setCcdEnabled(true).setCanSleep(false));
      const c = this.world.createCollider(RAPIER.ColliderDesc.ball(d.r).setDensity(2).setFriction(1).setRestitution(0.05), body);
      this.ballHandles.add(c.handle); this.balls.push({ def: d, body, pushed: 0, seated: false, lean: 0 });
    }
    this.world.step();
  }
  private addStructure(id: string, base: Vector3): void {
    const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(base.x, base.y, base.z));
    this.structures.set(id, { id, body, colliders: [], blocks: [], base, pos: base.clone(), quat: new Quaternion(), wasPos: base.clone(), wasQuat: new Quaternion(), moving: false });
  }
  private addBlock(b: Block): void {
    const s = b.on ? this.structures.get(b.on) : undefined;
    if (b.on && !s) throw new Error(`Block is fixed to ${b.on}, which does not exist`);
    if (s) s.blocks.push(b);
    if (b.ghost) return;
    const desc = b.look === 'column' ? RAPIER.ColliderDesc.cylinder(b.s[1] / 2, b.s[0] / 2) : RAPIER.ColliderDesc.cuboid(b.s[0] / 2, b.s[1] / 2, b.s[2] / 2);
    const o = s ? s.base : new Vector3();
    desc.setTranslation(b.p[0] - o.x, b.p[1] - o.y, b.p[2] - o.z).setRotation(euler(b.r)).setFriction(0.9);
    const c = this.world.createCollider(desc, s?.body);
    if (s) { s.colliders.push(c); this.owner.set(c.handle, s); }
    if (b.climb) this.climbable.add(c.handle);
  }

  /** Where the rules say a structure is now. */
  private pose(s: Structure, puzzles: PuzzleManager): void {
    const r = puzzles.rotators.get(s.id);
    if (r) {
      const a = r.def.axis;
      s.pos.copy(s.base);
      s.quat.setFromAxisAngle(new Vector3(+(a === 'x'), +(a === 'y'), +(a === 'z')), puzzles.angle(s.id) * Math.PI / 2);
      return;
    }
    const m = puzzles.movers.get(s.id)!, k = puzzles.travel(s.id);
    s.pos.set(...m.def.to).multiplyScalar(k).add(s.base);
    s.quat.identity().slerp(euler(m.def.turn), k);
  }

  step(puzzles: PuzzleManager, gravity: Vector3): void {
    for (const s of this.structures.values()) {
      s.wasPos.copy(s.pos); s.wasQuat.copy(s.quat);
      this.pose(s, puzzles);
      s.moving = !s.wasPos.equals(s.pos) || !s.wasQuat.equals(s.quat);
      s.body.setNextKinematicTranslation(s.pos); s.body.setNextKinematicRotation(s.quat);
    }
    this.world.gravity = { x: gravity.x * G, y: gravity.y * G, z: gravity.z * G };
    this.world.step();
    const b = this.level.bounds;
    for (const l of this.balls) {
      const p = l.body.translation();
      if (Math.abs(p.x - b.p[0]) > b.s[0] / 2 || Math.abs(p.y - b.p[1]) > b.s[1] / 2 || Math.abs(p.z - b.p[2]) > b.s[2] / 2) this.returnBall(l);
    }
  }
  returnBall(l: Loose): void {
    l.body.setTranslation({ x: l.def.p[0], y: l.def.p[1], z: l.def.p[2] }, true);
    l.body.setLinvel({ x: 0, y: 0, z: 0 }, true); l.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
  }

  structureOf(c: RAPIER.Collider): Structure | undefined { return this.owner.get(c.handle); }
  isBall(c: RAPIER.Collider): boolean { return this.ballHandles.has(c.handle); }
  /** Carries a point along with a structure from its last place to its present one. */
  carry(s: Structure, p: Vector3): Vector3 {
    return p.sub(s.wasPos).applyQuaternion(s.wasQuat.clone().invert()).applyQuaternion(s.quat).add(s.pos);
  }
  /** A point given in the structure's resting place, as it is now. */
  place(id: string | undefined, p: readonly number[], out = new Vector3()): Vector3 {
    out.set(p[0], p[1], p[2]);
    const s = id ? this.structures.get(id) : undefined;
    return s ? out.sub(s.base).applyQuaternion(s.quat).add(s.pos) : out;
  }
  ray(from: Vector3, dir: Vector3, far: number, skip?: RAPIER.Collider, only?: (c: RAPIER.Collider) => boolean): { t: number; normal: Vector3; collider: RAPIER.Collider } | null {
    const h = this.world.castRayAndGetNormal(new RAPIER.Ray(from, dir), far, true, undefined, undefined, skip, undefined, only);
    return h ? { t: h.timeOfImpact, normal: new Vector3(h.normal.x, h.normal.y, h.normal.z), collider: h.collider } : null;
  }
  sweepBall(from: Vector3, dir: Vector3, far: number, r: number, skip?: RAPIER.Collider, only?: (c: RAPIER.Collider) => boolean): number {
    const h = this.world.castShape(from, { x: 0, y: 0, z: 0, w: 1 }, dir, new RAPIER.Ball(r), 0, far, true, undefined, undefined, skip, undefined, only);
    return h ? h.time_of_impact : far;
  }
  dispose(): void { this.world.free(); }
}
export { RAPIER };
