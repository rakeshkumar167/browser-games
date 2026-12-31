import type { LevelDef } from '../src/levels/types';
import { loadPhysics } from '../src/physics/PhysicsWorld';
import { Sim, type SimEvent } from '../src/physics/Sim';
import { noInput, type Input } from '../src/player/PlayerController';
import { Bot, type Action, type Frame } from './bot';

export function toInput(f: Frame, was: Set<Action>): Input {
  const on = new Set(f.hold), i = noInput(), hit = (a: Action) => on.has(a) && !was.has(a);
  i.x = +on.has('right') - +on.has('left'); i.y = +on.has('forward') - +on.has('back');
  i.sprint = on.has('sprint'); i.walk = on.has('walk'); i.slide = on.has('slide'); i.jump = hit('jump'); i.interact = hit('interact'); i.rotate = hit('rotate'); i.gravity = hit('gravity'); i.pulse = hit('pulse');
  was.clear(); on.forEach(a => was.add(a)); return i;
}
/** Plays a route to its end without a browser. */
export async function play(level: LevelDef, route: (b: Bot) => Generator<Frame, void, void>): Promise<{ sim: Sim; events: SimEvent[] }> {
  await loadPhysics(); const sim = new Sim(level), bot = new Bot(sim), was = new Set<Action>(), events: SimEvent[] = [];
  for (const f of route(bot)) { sim.player.yaw = f.yaw; sim.player.pitch = f.pitch; sim.step(toInput(f, was)); events.push(...sim.events.splice(0)); if (sim.done) break; }
  return { sim, events };
}
