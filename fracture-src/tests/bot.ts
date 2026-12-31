// A scripted player. It only holds keys and turns the view, so the same routes run in Node and in the real game.
import { Vector3 } from 'three';
import type { Dir, V3 } from '../src/levels/types';
import type { Sim } from '../src/physics/Sim';
import { DIRS } from '../src/physics/PhysicsWorld';

export type Action = 'forward' | 'back' | 'left' | 'right' | 'jump' | 'sprint' | 'walk' | 'slide' | 'interact' | 'rotate' | 'gravity' | 'pulse';
export interface Frame { hold: Action[]; yaw: number; pitch: number }
type Go = Generator<Frame, void, void>;
const v = (p: V3) => new Vector3(...p);

export class Bot {
  constructor(readonly sim: Sim) {}
  /** where the camera is, when there is one */
  eye: () => Vector3 = () => this.sim.player.head();
  private frame(hold: Action[] = [], yaw = this.sim.player.yaw, pitch = this.sim.player.pitch): Frame { return { hold, yaw, pitch }; }
  private flat(to: Vector3): Vector3 { const p = this.sim.player, d = to.clone().sub(p.pos); return d.addScaledVector(p.up, -d.dot(p.up)); }
  private fail(what: string): never { const p = this.sim.player; throw new Error(`${what} at ${p.pos.toArray().map(n => n.toFixed(2))} ${p.pose} gravity ${p.dir} deaths ${this.sim.run.deaths} | ${this.sim.puzzles.report().join(', ')}`); }

  *wait(s: number): Go { for (let i = 0; i < s * 60; i++) yield this.frame(); }
  *until(ok: () => boolean, what: string, s = 14): Go { for (let i = 0; !ok(); i++) { if (i > s * 60 || this.sim.run.deaths) this.fail(`Waited for ${what}`); yield this.frame(); } }
  *press(a: Action): Go { for (let i = 0; i < 3; i++) yield this.frame([a]); for (let i = 0; i < 3; i++) yield this.frame(); }
  *walk(to: V3, o: { sprint?: boolean; near?: number; also?: Action[]; soft?: boolean } = {}): Go {
    const t = v(to); let still = 0;
    for (let i = 0; ; i++) {
      const d = this.flat(t), l = d.length(); if (l < (o.near ?? 0.3)) break;
      if (i > 900 || this.sim.run.deaths) this.fail(`Could not walk to ${to}`);
      if (this.sim.done) return;
      still = i > 15 && this.sim.player.speed < 0.3 ? still + 1 : 0; if (o.soft && still > 20) return; // against a wall: near enough
      const slow: Action[] = l < 0.8 && !o.sprint ? ['walk'] : [];
      yield this.frame(['forward', ...slow, ...(o.sprint ? ['sprint' as const] : []), ...(o.also ?? [])], this.sim.player.yawOf(d));
    }
  }
  /** Runs at a place and jumps at the edge. */
  *leap(to: V3, sprint = false): Go {
    const t = v(to), p = this.sim.player; let jumped = false;
    for (let i = 0; ; i++) {
      const d = this.flat(t), l = d.length(), dir = d.clone().normalize();
      if (i > 700 || this.sim.run.deaths) this.fail(`Could not leap to ${to}`);
      if (!p.grounded) jumped = true;
      if (jumped && p.grounded && i > 5) break;
      const hold: Action[] = l > 0.35 || p.pose === 'hang' ? ['forward'] : []; if (sprint) hold.push('sprint');
      if (!jumped && p.grounded && !this.sim.phys.ray(p.pos.clone().addScaledVector(dir, sprint ? 0.42 : 0.36), DIRS[p.dir], 1.4, p.collider)) { hold.push('jump'); yield this.frame(hold, p.yawOf(d)); jumped = !p.grounded; continue; }
      yield this.frame(hold, p.yawOf(d));
    }
  }
  *look(at: V3 | Vector3): Go {
    for (let i = 0; i < 16; i++) {
      const p = this.sim.player, e = this.eye(), d = (at instanceof Vector3 ? at.clone() : v(at)).sub(e).normalize(), h = d.dot(p.up);
      yield this.frame([], p.yawOf(d.clone().addScaledVector(p.up, -h)), Math.max(-1.2, Math.min(1.2, Math.asin(h))));
    }
  }
  /** Looks at a structure and turns it n times. */
  *turn(id: string, n = 1, at?: V3): Go {
    const s = this.sim.phys.structures.get(id)!, r = this.sim.puzzles.rotators.get(id)!;
    for (let k = 0; k < n; k++) {
      const b = s.blocks.find(x => !x.ghost)!; yield* this.look(at ?? this.sim.phys.place(id, b.p));
      if (this.sim.selected !== s) this.fail(`${id} is not selected (${this.sim.selected?.id})`);
      const was = r.index; yield* this.press('rotate'); yield* this.until(() => r.state === 'idle', `${id} to stop`); if (r.index === was) this.fail(`${id} did not turn`);
    }
  }
  *use(id: string): Go { yield* this.press('interact'); if (!this.sim.puzzles.on(id)) this.fail(`${id} did not work`); }
  *shoot(at: V3 | Vector3, id: string): Go {
    yield* this.until(() => this.sim.charge >= 1, 'the pulse'); yield* this.look(at); yield* this.press('pulse');
    for (let i = 0; i < 90 && !this.sim.puzzles.on(id); i++) yield this.frame();
    if (!this.sim.puzzles.on(id)) this.fail(`The pulse missed ${id}`);
  }
  *fall(to: Dir): Go {
    for (let i = 0; this.sim.player.dir !== to; i++) { if (i > 4) this.fail(`Gravity would not go ${to}`); yield* this.press('gravity'); }
    yield* this.until(() => this.sim.player.grounded, `landing ${to}`);
  }
}

type Route = (b: Bot) => Go;
export const ROUTES: Record<string, { main: Route; secret?: Route }> = {
  'first-steps': { *main(b) {
    yield* b.walk([0, 0, -4]); yield* b.leap([0, 0, -10]); yield* b.walk([-2, 0, -11.8]); yield* b.leap([-8.6, 1, -12], true); yield* b.walk([-8.8, 1, -12]); yield* b.leap([-2, 0, -11.5], true);
    yield* b.walk([1.4, 0, -12.5]); yield* b.leap([2.5, 0.6, -18]); yield* b.walk([3, 0.6, -20.5]); yield* b.walk([3, 2.4, -26]);
    yield* b.walk([3, 7.4, -32]); yield* b.walk([3, 7.4, -34.2], { sprint: true }); yield* b.walk([3, 7.4, -37.5], { sprint: true, also: ['slide'] }); yield* b.wait(0.6);
    yield* b.walk([3, 7.4, -38.5]); yield* b.leap([3, 9.9, -45.5]); yield* b.walk([3, 9.9, -50.5]); yield* b.wait(0.6); yield* b.walk([3, 9.9, -54]); yield* b.wait(1); yield* b.walk([3, 9.9, -63]);
  } },
  'the-switch': { *main(b) {
    const roll = function* (id: string, to: V3): Go { // get behind the sphere, then push it along the line to its place
      const l = b.sim.phys.balls.find(x => x.def.id === id)!, p = b.sim.player, goal = new Vector3(to[0], 0, to[2]); let side = 0;
      for (let i = 0; i < 3000; i++) {
        const t = l.body.translation(), c = new Vector3(t.x, 0, t.z), g = goal.clone().sub(c); if (g.length() < 0.6) return; g.normalize();
        const rel = p.pos.clone().sub(c); rel.y = 0; const along = rel.dot(g), lat = rel.clone().addScaledVector(g, -along), dir = new Vector3();
        if (along < -0.6 && lat.length() < 0.5) { side = 0; dir.copy(g).addScaledVector(lat, -1.2); }
        else if (along > -1) { const right = new Vector3(g.z, 0, -g.x); if (!side) side = lat.dot(right) >= 0 ? 1 : -1; dir.copy(c).addScaledVector(right, side * 1.8).addScaledVector(g, lat.length() > 1.35 ? -2 : -0.4).sub(p.pos); if (i % 90 === 89 && p.speed < 0.4) side = -side; }
        else dir.copy(c).addScaledVector(g, -1.5).sub(p.pos);
        dir.y = 0; yield { hold: ['forward'], yaw: p.yawOf(dir), pitch: -0.2 };
      }
      throw new Error(`${id} never reached ${to}`);
    };
    yield* b.walk([3.6, 0, -1.5]); yield* b.walk([4.35, 0, -1.5], { near: 0.35 }); yield* b.press('jump'); yield* b.until(() => b.sim.player.pose !== 'ground', 'the jump', 1); yield* climb(b, [7, 2.9, -1.5]);
    yield* b.walk([7.6, 2.9, -1.5]); yield* b.use('lever'); yield* b.walk([7.6, 2.9, -2.5]); yield* b.leap([7.6, 3.7, -8], true); yield* b.walk([7.6, 3.7, -8]); yield* b.leap([4, 4.5, -11.1], true); yield* b.walk([4, 4.5, -11.1]);
    yield* b.walk([1.5, 0, -4]); yield* b.until(() => b.sim.player.grounded, 'landing'); yield* b.wait(0.5); yield* roll('sphere', [0, 0, -7]); yield* b.until(() => b.sim.puzzles.on('plateA'), 'plate A'); yield* b.wait(1.2);
    yield* b.walk([-2.4, 0, -8.6]); yield* b.walk([0, 0, -11.2]); yield* b.walk([0, 0, -19]); yield* b.walk([-3.4, 0, -19.4], { near: 0.5 }); yield* b.press('jump'); yield* climb(b, [-5, 2.7, -20.6]);
    yield* b.walk([-7.6, 2.7, -20.8]); yield* b.walk([-7.9, 2.7, -19.4]); yield* b.walk([-3, 0, -19.3]); yield* b.until(() => b.sim.player.grounded, 'landing'); yield* b.wait(0.8);
    yield* roll('sphere2', [0, 0, -23]); yield* roll('sphere2', [0.6, 0, -28.6]); yield* roll('sphere2', [4.5, 0, -31]); yield* b.until(() => b.sim.puzzles.on('plateB'), 'plate B');
    yield* b.walk([1.5, 0, -33]); yield* b.walk([0, 0, -35.4]); yield* b.wait(1.2); yield* b.walk([0, 0, -43]);
  } },
  'turning-point': {
    *main(b) {
      yield* b.walk([0, 0, -4.5]); yield* b.turn('bridge', 2); yield* b.walk([0, 0, -13]); yield* b.walk([-12.4, 0, -13]); yield* b.walk([0, 0, -13]); yield* b.turn('bridge'); yield* b.walk([13.4, 0, -13]); yield* b.use('lever');
      yield* b.walk([0, 0, -13]); yield* b.turn('bridge'); yield* b.walk([0, 0, -23]); yield* b.walk([0, 0, -29.4]); yield* b.turn('slab'); yield* b.walk([0, 0, -51.5]);
    },
    *secret(b) {
      yield* b.walk([0, 0, -4.5]); yield* b.turn('bridge', 2); yield* b.walk([0, 0, -13]); yield* b.walk([-12.6, 0, -13]); yield* b.walk([-13, 0, -16]); yield* b.leap([-13, 0.5, -21.6]); yield* b.walk([-12.6, 0.5, -21.8]);
      yield* b.leap([-9.6, 1.2, -26.3], true); yield* b.walk([-9.6, 1.2, -26.6]); yield* b.leap([-3.5, 0, -28.4], true); yield* b.walk([0, 0, -29.4]); yield* b.turn('slab'); yield* b.walk([0, 0, -51.5]);
    },
  },
  'the-gap': {
    *main(b) {
      yield* b.walk([0, 0, -3]); yield* b.turn('ring'); yield* b.leap([0, 0, -11], true); yield* b.walk([0, 0, -17]); yield* b.walk([0, 0, -20], { sprint: true }); yield* b.walk([0, 0, -23.4], { sprint: true, also: ['slide'] });
      yield* b.wait(0.5); yield* b.leap([0, 0, -30], true); yield* b.walk([0, 0, -36.5]); yield* b.turn('tower', 2, [0, 3, -47.5]); yield* b.leap([0, 0.6, -42.6], true); yield* b.walk([0, 0.6, -42.4]);
      yield* b.turn('tower', 1, [0, 3, -47.5]); yield* b.leap([12.2, 0.6, -47.5], true); yield* b.walk([12.2, 0.6, -47.5]); yield* b.leap([5, 0.6, -47.5], true); yield* b.turn('tower', 1, [0, 3, -47.5]);
      yield* b.leap([0, 0, -59], true); yield* b.walk([0, 0, -59.6], { sprint: true }); yield* b.walk([0, 0, -63], { sprint: true, also: ['slide'] }); yield* b.wait(0.5); yield* b.walk([0, 0, -64.4]); yield* b.leap([0, 0, -73], true); yield* b.walk([0, 0, -78.5]);
    },
    *secret(b) {
      yield* b.walk([0, 0, -3]); yield* b.turn('ring'); yield* b.leap([0, 0, -11], true); yield* b.walk([0, 0, -17]); yield* b.walk([0, 0, -20], { sprint: true }); yield* b.walk([0, 0, -23.4], { sprint: true, also: ['slide'] });
      yield* b.wait(0.5); yield* b.leap([0, 0, -30], true); yield* b.walk([-3.4, 0, -36]); yield* b.leap([-7.6, 0.6, -41.6], true); yield* b.walk([-7.6, 0.6, -41.4]); yield* b.leap([-9.4, 1.2, -46.8], true); yield* b.walk([-9.4, 1.2, -46.4]);
      yield* b.leap([-8, 1.2, -52.2], true); yield* b.walk([-8, 1.2, -52]); yield* b.leap([-3.6, 0, -58.6], true); yield* b.walk([0, 0, -58.6]); yield* b.walk([0, 0, -59.6], { sprint: true }); yield* b.walk([0, 0, -63], { sprint: true, also: ['slide'] });
      yield* b.wait(0.5); yield* b.walk([0, 0, -64.4]); yield* b.leap([0, 0, -73], true); yield* b.walk([0, 0, -78.5]);
    },
  },
  'upside-down': {
    *main(b) {
      yield* b.fall('up'); yield* b.walk([-5.5, 12, 0]); yield* b.fall('down'); yield* b.fall('up'); yield* b.walk([-3, 12, -10.5]); yield* b.fall('down'); yield* b.walk([-6.2, 0, -11]); yield* b.fall('up');
      const l = b.sim.phys.balls[0], at = () => { const t = l.body.translation(); return new Vector3(t.x, 12, t.z); }, goal = new Vector3(3, 12, -19); yield* b.wait(0.6);
      for (let i = 0; i < 1500 && !b.sim.puzzles.on('plate'); i++) {
        const c = at(), away = c.clone().sub(goal).normalize(), back = c.clone().addScaledVector(away, 1.3), p = b.sim.player, q = back.clone().sub(p.pos); q.y = 0; const to = c.clone().sub(p.pos); to.y = 0;
        const lined = to.clone().normalize().dot(away) < -0.9; yield { hold: ['forward'], yaw: p.yawOf(lined ? to : q), pitch: -0.2 };
      }
      yield* b.until(() => b.sim.puzzles.on('plate'), 'the plate'); yield* b.walk([0, 12, -21.5]); yield* b.wait(1.4); yield* b.walk([0, 12, -27]); yield* b.fall('down'); yield* b.walk([0, 0, -32]); yield* b.fall('up'); yield* b.walk([0, 12, -45]);
    },
    *secret(b) {
      yield* b.fall('up'); yield* b.walk([6, 12, -4]); yield* b.walk([6, 12, -15.3]); yield* b.fall('down'); yield* b.walk([10.7, 5.5, -15.5]); yield* b.walk([10.7, 5.5, -26.4]); yield* b.walk([6, 0, -26.6]); yield* b.until(() => b.sim.player.grounded, 'landing');
      yield* b.walk([0, 0, -32]); yield* b.fall('up'); yield* b.walk([0, 12, -45]);
    },
  },
  charged: {
    *main(b) {
      const ferry = b.sim.puzzles.movers.get('ferry')!, lift = b.sim.puzzles.movers.get('lift')!;
      yield* b.walk([0, 0, -4.6]); yield* b.shoot([5, 3, -17], 'wake'); yield* b.until(() => ferry.t === 0 && ferry.wait > 1.3, 'the ferry', 20); yield* b.leap([0.6, 0, -9]); yield* b.walk([0.6, 0, -9]);
      yield* b.until(() => b.sim.player.pos.z < -12.6, 'the pillar'); yield* b.leap([6.8, 0.6, -14.6], true); yield* b.walk([6.4, 0.6, -14.2]); yield* b.until(() => ferry.dir === 1 && ferry.t > 0.3 && ferry.t < 0.42, 'the ferry back', 20); yield* b.leap([0, 0, -15.4], true);
      yield* b.until(() => ferry.t === 1, 'the far side', 20); yield* b.leap([0, 0, -26]); yield* b.walk([3, 0, -28]); yield* b.shoot([10, 3, -40], 'eye'); yield* b.walk([0, 0, -35]); yield* b.wait(1); yield* b.walk([0, 0, -43]);
      yield* b.shoot([-6.8, 2.6, -52], 'one'); yield* b.shoot([0, 6.5, -37.5], 'two'); yield* b.walk([4, 0, -50.5]); yield* b.shoot([10.2, 3, -57], 'three'); yield* b.walk([0, 0, -53.6]);
      yield* b.until(() => lift.t === 0 && lift.wait > 1.2, 'the lift', 20); yield* b.walk([0, 0, -57.4]); yield* b.until(() => lift.t === 1, 'the top', 20); yield* b.walk([0, 8, -68.5]);
    },
    *secret(b) {
      const ferry = b.sim.puzzles.movers.get('ferry')!;
      yield* b.walk([0, 0, -4.6]); yield* b.shoot([5, 3, -17], 'wake'); yield* b.until(() => ferry.t === 0 && ferry.wait > 1.3, 'the ferry', 20); yield* b.leap([0, 0, -9]); yield* b.walk([0, 0, -9]);
      yield* b.until(() => ferry.t === 1, 'the far side', 20); yield* b.leap([0, 0, -26]); yield* b.walk([3, 0, -28]); yield* b.shoot([10, 3, -40], 'eye'); yield* b.walk([0, 0, -35]); yield* b.wait(1); yield* b.walk([0, 0, -43]); yield* b.walk([-6, 0, -49.5]);
      yield* b.leap([-9.6, 2.6, -51.5]); yield* b.walk([-9.6, 2.6, -51.8]); yield* b.leap([-9, 5.2, -56.6]); yield* b.walk([-9, 5.2, -56.8]); yield* b.leap([-4, 8, -61.5], true); yield* b.walk([0, 8, -68.5]);
    },
  },
  'combined-forces': {
    *main(b) {
      yield* b.walk([5, 0, -4]); yield* b.turn('cube', 2, [0, 6, -14]); yield* b.fall('right'); yield* b.walk([10, 6, -10]); yield* b.shoot([4.62, 6, -17], 'eye'); yield* b.turn('cube', 1, [4, 7, -17]);
      yield* b.walk([10, 2, -8]); yield* b.fall('left'); yield* b.fall('down'); yield* b.walk([0, 0, -9]); yield* b.leap([0, 0, -14]); yield* b.walk([0, 0, -20]); yield* b.leap([0, 0, -25]); yield* b.walk([0, 0, -39.4]);
      yield* b.fall('right'); yield* b.walk([10, 4.6, -40]); yield* b.leap([10, 5, -47.2], true); yield* b.walk([10, 5, -46.4]); yield* b.fall('left'); yield* b.walk([-10, 2, -57]); yield* b.fall('down'); yield* b.walk([0, 0, -62.5]);
    },
    *secret(b) {
      yield* b.walk([5, 0, -4]); yield* b.fall('right'); yield* b.walk([10, 10.5, -13.6]); yield* b.press('gravity'); yield* b.until(() => b.sim.player.pos.x < 2.6, 'the middle'); yield* b.press('gravity'); yield* b.until(() => b.sim.player.grounded, 'the top of the cube');
      yield* b.walk([0, 8, -17]); yield* b.walk([0, 8, -20.8]); yield* b.leap([0, 0, -26]); yield* b.walk([4, 0, -25.6]); yield* b.shoot([9.3, 6, -23.4], 'eye'); yield* b.walk([0, 0, -35]); yield* b.wait(1); yield* b.walk([0, 0, -39.4]);
      yield* b.fall('right'); yield* b.fall('left'); yield* b.walk([-10, 2, -57]); yield* b.fall('down'); yield* b.walk([0, 0, -62.5]);
    },
  },
  'the-escape': {
    *main(b) {
    yield* b.walk([0, 0, -4.5]); yield* b.turn('first', 2, [0, 0, -13.1]); yield* b.walk([0, 0, -13.1]); yield* b.turn('first', 2, [0, 0, -14]); yield* b.walk([0, 0, -21.6]); yield* b.walk([0, 0, -30.3]); yield* b.turn('second', 1, [0, 0, -31]);
    yield* b.walk([10.4, 0, -30.3]); yield* b.walk([0, 0, -30.3]); yield* b.turn('second', 1, [0, 0, -31]); yield* b.walk([0, 0, -40]); yield* upper(b);
    },
    *secret(b) {
    yield* b.walk([0, 0, -4.5]); yield* b.turn('first', 2, [0, 0, -13.1]); yield* b.walk([0, 0, -13.1]); yield* b.turn('first', 2, [0, 0, -14]); yield* b.walk([0, 0, -21.6]); yield* b.leap([-6, 0.5, -23.2]); yield* b.walk([-6.4, 0.5, -23.4]); yield* b.leap([-8.6, 1, -28], true); yield* b.walk([-8.6, 1, -28]); yield* b.leap([-8.6, 1, -33.4], true); yield* b.walk([-8.2, 1, -33.8]);
      yield* b.leap([-6.2, 0, -36.7]); yield* b.walk([-4, 0, -37.1]); yield* b.leap([-0.6, 0, -37.9]); yield* b.walk([0, 0, -40]); yield* upper(b);
    },
  },
};
function* upper(b: Bot): Go {
    yield* b.walk([3.4, 0, -44]); yield* b.fall('up'); yield* b.walk([-3.6, 20, -44]); yield* b.until(() => b.sim.player.grounded && b.sim.player.pos.y > 30, 'the top');
    yield* b.walk([0, 34, -47]); yield* b.walk([0, 34, -53]); yield* b.fall('down'); yield* b.walk([0.6, 29, -60]);
    yield* b.shoot(b.sim.phys.place('court2', [-6.6, 31.3, -66]), 'one'); yield* b.walk([4, 29, -71.3]); yield* b.turn('dial', 1, [4, 26.5, -81]); yield* b.shoot([4, 26.5, -81], 'two'); yield* b.walk([4, 29, -66]); yield* b.walk([4.8, 29, -68]); yield* b.shoot([0, 36.4, -56.4], 'three');
    yield* b.wait(7.6); yield* b.walk([3.4, 29, -70.6]); yield* b.leap([0.5, 29, -75.6], true); yield* b.walk([0, 29, -77]);
    const land = function* (dir: Dir, to: V3): Go { const p = b.sim.player; yield* b.leap(to, true); if (p.dir !== dir) throw new Error(`Landed with gravity ${p.dir}, not ${dir}, at ${p.pos.toArray()}`); };
    yield* land('right', [1, 30, -83]); yield* b.walk([3, 31, -86.6]); yield* land('up', [2.4, 31, -93.5]); yield* b.walk([0, 36, -97.5]); yield* land('left', [0, 34, -104.5]); yield* b.walk([-3, 34, -109.4]); yield* land('down', [-1, 32, -117.5]); yield* b.walk([0, 31, -130.5]);
}
function* climb(b: Bot, to: V3): Go {
  const p = b.sim.player, t = v(to);
  for (let i = 0; i < 260; i++) { const d = t.clone().sub(p.pos); d.addScaledVector(p.up, -d.dot(p.up)); if (p.pose === 'ground' && p.feet().distanceTo(t) < 1.8) return; yield { hold: ['forward'], yaw: p.yawOf(d), pitch: -0.1 }; }
  throw new Error(`Could not climb to ${to}: ${p.pos.toArray().map(n => n.toFixed(2))} ${p.pose}`);
}
