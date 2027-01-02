import { expect, test } from 'vitest';
import { levels } from '../src/levels';
import { Sim } from '../src/sim/Sim';
import { Bot } from './bot';
import { solve } from './solve';

for (const l of levels) {
  test(`${l.name}: the intended solution works, and gives the same result every time`, () => {
    const b = new Bot(l); solve[l.id](b); expect(b.sim.complete).toBe(true); expect(b.sim.falls).toBe(0);
    const again = new Sim(l); for (const i of b.log) again.step({ ...i }); expect(again.digest()).toBe(b.sim.digest());
  });
  test(`${l.name}: resetting gives the first state back`, () => { const b = new Bot(l), first = b.sim.digest(); b.go(l.start.at[0] + 1, l.start.at[2] - 1); b.wait(5); expect(b.sim.digest()).not.toBe(first); expect(new Sim(l).digest()).toBe(first); });
}
test('the falling stone cannot be crossed without freezing it', () => {
  for (let t = 0; t < 7.4; t += 0.1) { const b = new Bot(levels[0]); b.path([0, -8]); b.wait(t); expect(b.go(0, -15.2, 0.2, 4), `after ${t}`).toBe(false); }
});
test('the turning stones cannot be crossed without freezing them', () => {
  for (let t = 0; t < 4; t += 0.1) { const b = new Bot(levels[0]); b.sim.player.place(0, 0, -19.4, 0); b.wait(t); expect(b.go(0, -25.5, 0.2, 4), `after ${t}`).toBe(false); }
});
test('withered vines, the fallen stair and the fallen span do not hold anyone', () => {
  const g = new Bot(levels[1]); g.go(-7.1, 6.6); g.go(-7.1, -5, 0.2, 5); expect(g.sim.player.y).toBe(0);
  const f = new Bot(levels[4]); expect(f.go(0, -12)).toBe(false); const p = new Bot(levels[7]); expect(p.go(0, -11)).toBe(false);
});
test('going all the way back and running at once is stopped by the guardian', () => { const b = new Bot(levels[4]); b.path([0, 3]); b.rewind('stair', () => b.sim.mech('stair')!.snapshots === 0); expect(b.go(0, -12, 0.2, 2.4)).toBe(false); expect(b.sim.player.z).toBeGreaterThan(-4.2); });
test('one person cannot hold both plates, and one echo is not enough for the three timelines', () => {
  const b = new Bot(levels[2]); b.path([-8, -3.4], [8, -3.4]); b.wait(1); expect(b.sim.open).toBe(false);
  const c = new Bot(levels[6]); c.echo(() => c.path([-8.5, 3])); c.until(() => c.sim.plate('one'), 'plate'); c.path([5.5, -1], [9.5, -1]); c.use('two'); c.go(5.5, -1); c.go(-5.5, -7.3); expect(c.go(-9.5, -7.3, 0.2, 4)).toBe(false);
});
