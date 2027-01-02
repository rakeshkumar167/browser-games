import { expect, test } from 'vitest';
import { levels } from '../src/levels';
import { Bot } from './bot';

test('frozen things keep their exact state, and go on from it', () => {
  const b = new Bot(levels[0]); b.path([0, -8]); b.freeze('wheel'); const s = b.sim.state('wheel').slice(); b.wait(3); expect(b.sim.state('wheel')).toEqual(s); b.tick({ freeze: true }); b.tick(); expect(b.sim.state('wheel')[0]).toBeCloseTo(s[0] + (Math.PI * 2) / 8.6 / 60 * 2, 6);
});
test('only one thing is frozen at a time', () => { const b = new Bot(levels[0]); b.path([0, -8]); b.freeze('wheel'); b.until(() => b.sim.state('stone')[1] === 0, 'the stone'); b.freeze('stone'); expect(b.sim.mech('wheel')!.frozen).toBe(false); });
test('rewind restores height, speed and turn exactly as they were', () => {
  const b = new Bot(levels[4]), m = b.sim.mech('stair')!; b.path([0, 3]); b.rewind('stair', () => m.snapshots === 0); const seen: string[] = []; for (let i = 0; i < 600; i++) { seen.push(JSON.stringify(m.state)); b.tick(); }
  b.aim('stair'); for (let i = 0; i < 100; i++) { b.tick({ rewind: true }); expect(seen.includes(JSON.stringify(m.state)) || m.state[0] > 9.9).toBe(true); }
});
test('the past is bounded, and standing still does not use it up', () => {
  const b = new Bot(levels[0]); b.wait(60); expect(b.sim.mech('wheel')!.snapshots).toBe(24 * 60); const g = new Bot(levels[1]), n = g.sim.mech('stair')!.snapshots; g.wait(120); expect(g.sim.mech('stair')!.snapshots).toBe(n);
});
test('an echo follows the recorded path, then holds its plate', () => {
  const b = new Bot(levels[2]); b.echo(() => b.path([-8, -3.4])); const e = b.sim.echoes[0], f = e.take.frames; expect(b.sim.player.x).toBe(f[0].x); b.wait(1); expect(e.at).toBe(f[61]); b.wait(20); expect(b.sim.plates[0]).toMatchObject({ down: true, byEcho: true });
});
test('a recording ends by itself at its limit', () => { const b = new Bot(levels[2]); b.tick({ record: true }); b.wait(8.1); expect(b.sim.take).toBe(null); expect(b.sim.echoes.length).toBe(1); });
test('an echo waits at a shut gate instead of walking through it', () => {
  const b = new Bot(levels[6]); b.echo(() => b.path([-8.5, 3])); b.until(() => b.sim.plate('one'), 'plate'); b.wait(1); b.echo(() => b.path([5.5, -1], [9.5, -1]));
  b.sim.echoes.shift(); b.wait(12); expect(b.sim.echoes[0].waiting).toBe(true); expect(b.sim.echoes[0].at.x).toBeLessThan(7);
});
test('an echo cannot use a lever that is not ready', () => {
  const b = new Bot(levels[7]); b.sim.player.place(0, 0, -16, 0); b.echo(() => { b.wait(0.5); b.use('lock'); }); b.wait(3); expect(b.sim.flags.lock).toBeUndefined();
});
