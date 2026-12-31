// One chamber being played: rules, physics and player together, stepped 60 times a second.
// It has no graphics, so tests can play whole chambers without a browser.
import { Vector3 } from 'three';
import type { Checkpoint, Device, Dir, Lens, LevelDef, Mirror, Plate, Switch, V3, Zone } from '../levels/types';
import { PuzzleManager, type PuzzleEvent } from '../puzzles/Devices';
import type { Run } from '../puzzles/Score';
import { PlayerController, type Input } from '../player/PlayerController';
import { DIRS, PhysicsWorld, STEP, type Structure } from './PhysicsWorld';

export type SimEvent =
  | PuzzleEvent
  | { type: 'cue'; cue: string; speed: number } | { type: 'death' } | { type: 'respawn' } | { type: 'checkpoint'; at: number }
  | { type: 'artefact' } | { type: 'secret' } | { type: 'done' } | { type: 'pulse' } | { type: 'bounce'; at: Vector3 } | { type: 'fizz'; at: Vector3; dir: Vector3 }
  | { type: 'refused' } | { type: 'gravity'; dir: Dir };
export interface Pulse { pos: Vector3; dir: Vector3; left: number; bounces: number; trail: Vector3[]; dead: number }
export interface Prompt { action: 'interact' | 'rotate'; text: string }

const PULSE_SPEED = 55, PULSE_RANGE = 25, RECHARGE = 0.6;
const T = new Vector3();
export const inside = (p: Vector3, z: Zone): boolean => Math.abs(p.x - z.p[0]) <= z.s[0] / 2 && Math.abs(p.y - z.p[1]) <= z.s[1] / 2 && Math.abs(p.z - z.p[2]) <= z.s[2] / 2;

export class Sim {
  readonly puzzles: PuzzleManager;
  readonly phys: PhysicsWorld;
  readonly player: PlayerController;
  readonly events: SimEvent[] = [];
  readonly run: Run = { time: 0, moves: 0, deaths: 0, artefact: false, secret: false };
  readonly pulses: Pulse[] = [];
  selected: Structure | null = null;
  prompt: Prompt | null = null;
  hint = '';
  charge = 1;
  dead = 0;
  done = false;
  checkpoint = -1;
  private near: Switch | null = null;
  private pinned = 0;
  private readonly lenses: Lens[]; private readonly mirrors: { def: Mirror; n: Vector3 }[]; private readonly plates: Plate[]; private readonly switches: Switch[];

  constructor(readonly level: LevelDef) {
    this.puzzles = new PuzzleManager(level);
    this.phys = new PhysicsWorld(level, this.puzzles);
    this.player = new PlayerController(this.phys);
    const of = <K extends Device['kind']>(k: K) => level.devices.filter((d): d is Extract<Device, { kind: K }> => d.kind === k);
    this.lenses = of('lens'); this.plates = of('plate'); this.switches = of('switch');
    this.mirrors = of('mirror').map(def => ({ def, n: mirrorNormal(def) }));
    this.player.spawn(new Vector3(...level.spawn), level.yaw, 'down');
    this.phys.world.step();
  }
  dispose(): void { this.phys.dispose(); }

  /** eye: where the camera is, so that aiming follows the middle of the screen. */
  step(input: Input, eye?: Vector3): void {
    const p = this.player;
    if (this.done) return;
    this.run.time += STEP;
    this.puzzles.step(STEP);
    this.phys.step(this.puzzles, DIRS[p.dir]);
    p.carriedBy.set(0, 0, 0);
    if (this.dead > 0) { this.dead -= STEP; if (this.dead <= 0) this.respawn(); this.drain(); return; }
    p.carried();
    this.squeeze(p.unstick());

    if (input.gravity) this.flip();
    const eyeAt = eye ?? p.head(), look = p.look();
    this.select(eyeAt, look);
    if (input.rotate) { if (!this.selected || !this.puzzles.rotate(this.selected.id)) this.events.push({ type: 'refused' }); }
    if (input.interact && this.near) this.puzzles.flip(this.near.id);
    if (input.pulse) this.fire(eyeAt, look);
    this.charge = Math.min(1, this.charge + STEP / RECHARGE);

    p.step(input);
    for (const cue of p.cues.splice(0)) this.events.push({ type: 'cue', cue, speed: p.landed });
    this.stepBalls(); this.stepPlates(); this.stepPulses(); this.stepZones();
    this.drain();
  }
  private drain(): void { this.run.moves = this.puzzles.moves; this.events.push(...this.puzzles.events.splice(0)); }

  /** Moving stone has met the player with nowhere to go: the stone gives way. */
  private squeeze(by: Structure[]): void {
    if (!by.length) { this.pinned = 0; return; }
    for (const s of by) { this.puzzles.jam(s.id); this.puzzles.hold(s.id, STEP); }
    if (++this.pinned > 45) this.die();
  }

  // --- gravity ---
  get nextGravity(): Dir | null {
    const g = this.level.gravity; if (g.length < 2 || this.puzzles.broken) return null;
    return g[(g.indexOf(this.player.dir) + 1) % g.length];
  }
  private flip(): void {
    const d = this.nextGravity;
    if (!d || !this.player.turnTo(d)) { this.events.push({ type: 'refused' }); return; }
    this.puzzles.moves++; this.events.push({ type: 'gravity', dir: d });
  }

  // --- choosing what to turn ---
  private select(eye: Vector3, look: Vector3): void {
    let best: Structure | null = null, score = 0.86;
    const hit = this.phys.ray(eye, look, 60, this.player.collider, c => !this.phys.isBall(c));
    const aimed = hit && this.phys.structureOf(hit.collider);
    for (const [id, r] of this.puzzles.rotators) {
      const s = this.phys.structures.get(id)!, range = r.def.range ?? 24;
      let near = Infinity, angle = -1;
      for (const b of s.blocks) {
        if (b.ghost) continue;
        this.phys.place(id, b.p, T); near = Math.min(near, T.distanceTo(this.player.pos) - Math.max(...b.s) / 2);
        T.sub(eye); angle = Math.max(angle, T.normalize().dot(look));
      }
      if (near > range) continue;
      let k = angle; if (aimed === s) k = 2; else if (this.player.ride === s) k = Math.max(k, 1.5);
      if (k > score) { score = k; best = s; }
    }
    this.selected = best; this.near = null;
    let d = 2.1;
    for (const s of this.switches) { const at = T.set(...s.p).distanceTo(this.player.pos); if (at < d) { d = at; this.near = s; } }
    this.prompt = this.near ? { action: 'interact', text: this.near.name } : best && this.puzzles.rotators.get(best.id)!.state === 'idle' ? { action: 'rotate', text: this.puzzles.rotators.get(best.id)!.def.name } : null;
  }

  // --- spheres ---
  /** Floors fall away from the walls a little, so a sphere never rests where nobody can get behind it. */
  private stepBalls(): void {
    const g = DIRS[this.player.dir];
    for (const b of this.phys.balls) {
      const t = b.body.translation(), p = new Vector3(t.x, t.y, t.z), push = new Vector3();
      if (b.pushed > 0 || !this.phys.ray(p, g, b.def.r + 0.2, undefined, c => !this.phys.isBall(c))) continue;
      for (const d of AXES) {
        if (Math.abs(d.dot(g)) > 0.5) continue;
        const h = this.phys.ray(p, d, b.def.r + 1.05, this.player.collider, c => !this.phys.isBall(c));
        if (h) push.addScaledVector(d, -(b.def.r + 1.05 - h.t));
      }
      if (push.lengthSq() < 1e-4) continue;
      const v = b.body.linvel(); b.body.setLinvel({ x: v.x + push.x * 0.09, y: v.y + push.y * 0.09, z: v.z + push.z * 0.09 }, true);
    }
  }

  // --- plates ---
  private stepPlates(): void {
    const feet = this.player.feet();
    for (const d of this.plates) {
      const n = Q1(d), half = (d.size ?? 2) / 2, at = new Vector3(...d.p);
      const over = (p: Vector3, reach: number) => { T.copy(p).sub(at); const h = T.dot(n); T.addScaledVector(n, -h); return h > -0.2 && h < reach && Math.max(Math.abs(T.x), Math.abs(T.y), Math.abs(T.z)) < half; };
      let held = this.player.up.dot(n) > 0.9 && this.player.grounded && over(feet, 0.35);
      for (const b of this.phys.balls) {
        const t = b.body.translation(), p = new Vector3(t.x, t.y, t.z);
        if (!over(p, b.def.r + 0.35) || DIRS[this.player.dir].dot(n) > -0.9) continue;
        held = true;
        if (b.pushed <= 0.07) { // the shallow dish holds it
          const to = at.clone().sub(p); to.addScaledVector(n, -to.dot(n)); const v = b.body.linvel(), cur = new Vector3(v.x, v.y, v.z), rise = cur.dot(n);
          b.seated = to.length() < 0.4;
          cur.addScaledVector(n, -rise).lerp(to.multiplyScalar(3), 0.25).addScaledVector(n, rise); b.body.setLinvel(cur, true);
        }
      }
      this.puzzles.press(d.id, held);
    }
    for (const b of this.phys.balls) { b.pushed = Math.max(0, b.pushed - STEP); b.lean = Math.max(0, b.lean - STEP); if (b.pushed > 0) b.seated = false; }
  }

  // --- pulses ---
  private lensAt(l: Lens, out = new Vector3()): Vector3 { return this.phys.place(l.on, l.p, out); }
  private mirrorAt(m: { def: Mirror; n: Vector3 }): { p: Vector3; n: Vector3 } {
    const s = m.def.on ? this.phys.structures.get(m.def.on) : undefined;
    return { p: this.phys.place(m.def.on, m.def.p), n: s ? m.n.clone().applyQuaternion(s.quat) : m.n };
  }
  private clear(a: Vector3, b: Vector3, slack: number): boolean {
    const d = b.clone().sub(a), far = d.length(); d.divideScalar(far);
    const h = this.phys.ray(a, d, far, this.player.collider, c => !this.phys.isBall(c)); return !h || h.t > far - slack;
  }
  /** A shot that is nearly right is nudged onto the lens or mirror it was meant for. */
  private assist(from: Vector3, dir: Vector3, cos: number, mirrors: boolean): Vector3 {
    let best = cos, out = dir;
    const test = (p: Vector3) => { const d = p.clone().sub(from), far = d.length(); if (far > PULSE_RANGE || far < 0.5) return; d.divideScalar(far); const k = d.dot(dir); if (k > best && this.clear(from, p, 0.75)) { best = k; out = d; } };
    for (const l of this.lenses) if (!this.puzzles.on(l.id)) test(this.lensAt(l));
    if (mirrors) for (const m of this.mirrors) { const a = this.mirrorAt(m); if (a.n.dot(T.copy(from).sub(a.p)) > 0) test(a.p); }
    return out;
  }
  private fire(eye: Vector3, look: Vector3): void {
    const p = this.player;
    if (!this.level.pulse || this.charge < 1 || p.pose === 'hang' || p.pose === 'mantle' || p.pose === 'wall') { this.events.push({ type: 'refused' }); return; }
    this.charge = 0; this.puzzles.moves++;
    const far = this.phys.ray(eye, look, 60, this.player.collider)?.t ?? 60, start = p.pos.clone().addScaledVector(p.up, 0.42);
    const dir = this.assist(start, eye.clone().addScaledVector(look, Math.max(far, 3)).sub(start).normalize(), 0.985, true);
    this.pulses.push({ pos: start, dir: dir.clone(), left: PULSE_RANGE, bounces: 4, trail: [start.clone()], dead: 0 });
    this.events.push({ type: 'pulse' });
  }
  private stepPulses(): void {
    for (const b of this.pulses) {
      if (b.dead) { b.dead += STEP; continue; }
      let go = Math.min(b.left, PULSE_SPEED * STEP);
      while (go > 0 && !b.dead) {
        const h = this.phys.ray(b.pos, b.dir, go, this.player.collider);
        let t = h?.t ?? go, what: 'stone' | 'lens' | 'mirror' | null = h ? 'stone' : null, lens: Lens | null = null, n: Vector3 | null = null;
        for (const l of this.lenses) {
          const c = this.lensAt(l, T).sub(b.pos), along = c.dot(b.dir); if (along < -0.3) continue;
          const off2 = c.lengthSq() - along * along, r = 0.55; if (off2 > r * r) continue;
          const at = Math.max(0, along - Math.sqrt(r * r - off2)); if (at <= t) { t = at; what = 'lens'; lens = l; }
        }
        for (const m of this.mirrors) {
          const a = this.mirrorAt(m), k = b.dir.dot(a.n); if (k > -0.02) continue;
          const at = T.copy(a.p).sub(b.pos).dot(a.n) / k; if (at < 0.001 || at > t + 0.15) continue;
          if (T.copy(b.pos).addScaledVector(b.dir, at).distanceTo(a.p) < (m.def.size ?? 2) / 2) { t = at; what = 'mirror'; n = a.n; lens = null; }
        }
        b.pos.addScaledVector(b.dir, t); b.left -= t; go -= t;
        if (what === 'mirror' && n && b.bounces > 0) {
          b.bounces--; b.dir.reflect(n); b.pos.addScaledVector(n, 0.06); b.left = Math.max(b.left, 18); b.trail.push(b.pos.clone()); this.events.push({ type: 'bounce', at: b.pos.clone() });
          b.dir.copy(this.assist(b.pos, b.dir, 0.978, false));
        } else if (what) {
          if (lens) this.puzzles.strike(lens.id);
          else if (h && this.phys.isBall(h.collider)) h.collider.parent()?.applyImpulse(b.dir.clone().multiplyScalar(h.collider.mass() * 4), true);
          this.end(b);
        } else if (b.left <= 0.001) this.end(b);
      }
    }
    while (this.pulses.length && this.pulses[0].dead > 0.35) this.pulses.shift();
  }
  private end(b: Pulse): void { b.dead = STEP; b.trail.push(b.pos.clone()); this.events.push({ type: 'fizz', at: b.pos.clone(), dir: b.dir.clone() }); }

  // --- places ---
  private stepZones(): void {
    const p = this.player, L = this.level;
    if (this.puzzles.broken) for (const z of L.gravityZones ?? []) if (z.dir !== p.dir && inside(p.pos, z)) { if (p.turnTo(z.dir, true)) this.events.push({ type: 'gravity', dir: z.dir }); break; }
    L.checkpoints.forEach((c, i) => { if (i > this.checkpoint && p.grounded && inside(p.pos, c)) { this.checkpoint = i; this.events.push({ type: 'checkpoint', at: i }); } });
    if (!this.run.artefact && p.pos.distanceTo(T.set(...L.artefact)) < 1.6) { this.run.artefact = true; this.events.push({ type: 'artefact' }); }
    if (L.secret && !this.run.secret && inside(p.pos, L.secret)) { this.run.secret = true; this.events.push({ type: 'secret' }); }
    this.hint = L.hints.find(h => inside(p.pos, h) && !(h.until && this.puzzles.on(h.until)))?.text ?? '';
    if (this.puzzles.all(L.exitNeeds) && inside(p.pos, L.exit)) { this.done = true; this.events.push({ type: 'done' }); return; }
    if (!inside(p.pos, L.bounds)) this.die();
  }
  die(): void { if (this.dead > 0 || this.done) return; this.dead = 1.1; this.run.deaths++; this.pinned = 0; this.events.push({ type: 'death' }); }
  private respawn(): void {
    const c: Checkpoint | undefined = this.level.checkpoints[this.checkpoint];
    this.dead = 0; this.player.spawn(new Vector3(...(c?.at ?? this.level.spawn)), c?.yaw ?? this.level.yaw, c?.dir ?? 'down'); this.events.push({ type: 'respawn' });
  }
}
const AXES = [new Vector3(1, 0, 0), new Vector3(-1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, -1, 0), new Vector3(0, 0, 1), new Vector3(0, 0, -1)];
const Q1 = (d: Plate): Vector3 => DIRS[d.n ?? 'up'];
export function mirrorNormal(m: Mirror): Vector3 {
  if (m.n) return new Vector3(...m.n).normalize();
  const at = new Vector3(...m.p), to = (v: V3) => new Vector3(...v).sub(at).normalize();
  if (!m.from || !m.to) throw new Error(`Mirror ${m.id} has no direction`);
  return to(m.from).add(to(m.to)).normalize();
}
