import { describe, expect, test } from 'vitest';
import type { LevelDef } from '../src/levels/types';
import { LEVELS } from '../src/levels/temple';
import { PuzzleManager, TURN_TIME } from '../src/puzzles/Devices';
import { score } from '../src/puzzles/Score';
import { DEFAULTS, SaveManager } from '../src/save/SaveManager';
import { ROUTES } from './bot';

const level = (o: Partial<LevelDef>): LevelDef => ({ id: 't', name: 'T', line: '', spawn: [0, 0, 0], yaw: 0, gravity: ['down'], pulse: true, bounds: { p: [0, 0, 0], s: [90, 90, 90] }, blocks: [], devices: [], checkpoints: [], hints: [], artefact: [0, 40, 0], exit: { p: [0, 40, 0], s: [1, 1, 1] }, exitNeeds: [], target: { time: 60, moves: 3 }, sun: [0, 20], ...o });
const run = (m: PuzzleManager, s: number) => { for (let i = 0; i < s * 60; i++) m.step(1 / 60); };

describe('mechanisms', () => {
  const rot = () => new PuzzleManager(level({ devices: [{ kind: 'rotator', id: 'r', pivot: [0, 0, 0], axis: 'y', name: 'Turn' }] }));
  test('a structure turns one quarter, and cannot be asked again until it stops', () => { const m = rot(); expect(m.rotate('r')).toBe(true); expect(m.rotators.get('r')!.state).toBe('moving'); expect(m.rotate('r')).toBe(false); run(m, TURN_TIME + 0.1); expect(m.rotators.get('r')!.state).toBe('idle'); expect(m.angle('r')).toBe(1); expect(m.moves).toBe(1); });
  test('a jammed turn goes back exactly where it began', () => { const m = rot(); m.rotate('r'); run(m, 0.8); m.jam('r'); run(m, 2); expect(m.angle('r')).toBe(0); expect(m.rotators.get('r')!.state).toBe('idle'); });
  test('a door opens on its signal, closes without it, and stays open when latched', () => {
    const m = new PuzzleManager(level({ devices: [{ kind: 'switch', id: 's', p: [0, 0, 0], name: 'x' }, { kind: 'mover', id: 'a', to: [1, 0, 0], time: 1, when: ['s'] }, { kind: 'mover', id: 'b', to: [1, 0, 0], time: 1, when: ['s'], latch: true }] }));
    expect(m.movers.get('a')!.state).toBe('locked'); m.flip('s'); run(m, 1.2); expect(m.travel('a')).toBe(1); expect(m.movers.get('a')!.state).toBe('active'); m.flip('s'); run(m, 1.2); expect(m.travel('a')).toBe(0); expect(m.travel('b')).toBe(1);
  });
  test('a plate follows its weight', () => { const m = new PuzzleManager(level({ devices: [{ kind: 'plate', id: 'p', p: [0, 0, 0] }, { kind: 'plate', id: 'q', p: [0, 0, 0], latch: true }] })); for (const i of ['p', 'q']) { m.press(i, true); m.press(i, false); } expect(m.on('p')).toBe(false); expect(m.on('q')).toBe(true); });
  test('lenses wake in order, and one out of order puts them all to sleep', () => {
    const n = [0, 0, 1] as [number, number, number], m = new PuzzleManager(level({ devices: [1, 2, 3].map(o => ({ kind: 'lens' as const, id: `l${o}`, p: n, n, group: 'g', order: o })) }));
    expect(m.strike('l1')).toBe(true); expect(m.strike('l3')).toBe(false); expect(m.on('l1')).toBe(false); for (const i of ['l1', 'l2', 'l3']) expect(m.strike(i)).toBe(true); expect(m.all(['l1', 'l2', 'l3'])).toBe(true);
  });
  test('a wire to nothing, or two devices with one name, is refused', () => { expect(() => new PuzzleManager(level({ exitNeeds: ['ghost'] }))).toThrow(); expect(() => new PuzzleManager(level({ devices: [{ kind: 'plate', id: 'p', p: [0, 0, 0] }, { kind: 'plate', id: 'p', p: [0, 0, 0] }] }))).toThrow(); });
});
describe('chambers', () => {
  test('there are eight, each named once, each with a route to test', () => { expect(LEVELS.length).toBe(8); expect(new Set(LEVELS.map(l => l.id)).size).toBe(8); for (const l of LEVELS) expect(ROUTES[l.id]).toBeTruthy(); expect(LEVELS.filter(l => l.secret).length).toBe(6); });
  test('everything a chamber points at exists', () => { for (const l of LEVELS) { new PuzzleManager(l); const ids = new Set(l.devices.map(d => d.id)); for (const b of l.blocks) if (b.on) expect(ids.has(b.on), `${l.id}: ${b.on}`).toBe(true); for (const h of l.hints) for (const [, k] of h.text.matchAll(/\{(\w+)\}/g)) expect(['move', 'jump', 'sprint', 'slide', 'interact', 'rotate', 'gravity', 'pulse']).toContain(k); } });
});
describe('score', () => {
  const t = { time: 60, moves: 3 }, r = { time: 50, moves: 3, deaths: 0, artefact: true, secret: false };
  test('a clean run is platinum', () => expect(score(r, t)).toMatchObject({ total: 3750, medal: 'platinum' }));
  test('only escaping is bronze', () => expect(score({ time: 99, moves: 9, deaths: 2, artefact: false, secret: false }, t)).toMatchObject({ total: 1000, medal: 'bronze' }));
  test('the secret way is worth more', () => expect(score({ ...r, secret: true }, t).total).toBe(5250));
});
describe('save', () => {
  const store = (v: string | null = null) => ({ v, getItem() { return this.v; }, setItem(_: string, s: string) { this.v = s; } });
  test('progress and settings come back', () => { const s = store(), a = new SaveManager(s); a.record('one', { time: 40, moves: 1, deaths: 0, artefact: true, secret: false }, 3000, 'gold'); a.data.settings.sound = 0.3; a.data.settings.keys = { jump: 'KeyJ' }; a.write(); const b = new SaveManager(s); expect(b.data.best.one).toMatchObject({ score: 3000, artefact: true }); expect(b.data.settings).toMatchObject({ sound: 0.3, keys: { jump: 'KeyJ' } }); expect(b.unlocked(['one', 'two', 'three'], 1)).toBe(true); expect(b.unlocked(['one', 'two', 'three'], 2)).toBe(false); });
  test('a worse run never takes anything away', () => { const a = new SaveManager(store()), r = { time: 40, moves: 1, deaths: 0, artefact: true, secret: true }; a.record('x', r, 3000, 'gold'); expect(a.record('x', { ...r, time: 90, deaths: 4, artefact: false, secret: false }, 1000, 'bronze')).toBe(false); expect(a.data.best.x).toEqual({ score: 3000, time: 40, deaths: 0, artefact: true, secret: true, medal: 'gold' }); });
  test.each(['', '{', 'null', '[]', '{"version":9}', '{"version":1,"best":7,"settings":"x"}', '{"version":1,"best":{"a":null,"b":{"medal":"wood"}},"settings":{"quality":"ultra","scale":"big","keys":[1]}}'])('damaged save %s starts clean', v => { const a = new SaveManager(store(v)); expect(a.data.best).toEqual({}); expect(a.data.settings).toEqual(DEFAULTS); });
  test('a blocked store does not stop the game', () => { const a = new SaveManager({ getItem() { throw new Error('no'); }, setItem() { throw new Error('no'); } }); expect(() => a.write()).not.toThrow(); expect(new SaveManager(null).data.best).toEqual({}); });
});
