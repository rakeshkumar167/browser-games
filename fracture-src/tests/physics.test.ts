import { Vector3 } from 'three';
import { beforeAll, describe, expect, test } from 'vitest';
import type { Block, Device, Dir, LevelDef, V3 } from '../src/levels/types';
import { DIRS, loadPhysics } from '../src/physics/PhysicsWorld';
import { Sim } from '../src/physics/Sim';
import { noInput, type Input } from '../src/player/PlayerController';

const make = (blocks: Block[], devices: Device[] = [], o: Partial<LevelDef> = {}): Sim => new Sim({ id: 't', name: 'T', line: '', spawn: [0, 0, 0], yaw: 0, gravity: ['down', 'left', 'up', 'right'], pulse: true, bounds: { p: [0, 5, 0], s: [60, 60, 60] }, blocks, devices, checkpoints: [], hints: [], artefact: [0, 25, 0], exit: { p: [0, 25, 0], s: [1, 1, 1] }, exitNeeds: [], target: { time: 60, moves: 3 }, sun: [0, 20], ...o });
const go = (s: Sim, sec: number, i: Partial<Input> = {}) => { for (let n = 0; n < sec * 60; n++) s.step({ ...noInput(), ...i }); };
const once = (s: Sim, i: Partial<Input>) => s.step({ ...noInput(), ...i });
const room: Block[] = [{ p: [0, -0.5, 0], s: [20, 1, 20], look: 'floor' }, { p: [0, 10.5, 0], s: [20, 1, 20], look: 'floor' }, { p: [-10.5, 5, 0], s: [1, 12, 20], look: 'wall' }, { p: [10.5, 5, 0], s: [1, 12, 20], look: 'wall' }];
beforeAll(loadPhysics);

describe('the explorer', () => {
  test.each(['down', 'left', 'up', 'right'] as Dir[])('walks and jumps with gravity %s', dir => {
    const s = make(room); go(s, 0.3); for (let i = 0; s.player.dir !== dir && i < 4; i++) { once(s, { gravity: true }); go(s, 2.5); }
    expect(s.player.dir).toBe(dir); expect(s.player.grounded).toBe(true); expect(s.player.up.dot(DIRS[dir])).toBeCloseTo(-1);
    const a = s.player.pos.clone(); go(s, 1, { y: 1 }); const d = s.player.pos.clone().sub(a); expect(d.length()).toBeGreaterThan(3); expect(Math.abs(d.dot(s.player.up))).toBeLessThan(0.05);
    const h = s.player.pos.dot(s.player.up); once(s, { jump: true }); let top = 0; for (let i = 0; i < 90; i++) { s.step(noInput()); top = Math.max(top, s.player.pos.dot(s.player.up) - h); } expect(top).toBeGreaterThan(0.9); expect(top).toBeLessThan(2); expect(s.player.grounded).toBe(true); expect(s.run.deaths).toBe(0);
  });
  test('stops at a wall', () => { const s = make([...room, { p: [0, 2, -5], s: [20, 6, 1], look: 'wall' }]); go(s, 3, { y: 1, sprint: true }); expect(s.player.pos.z).toBeGreaterThan(-4.25); });
  test('catches a ledge too high to land on, and pulls up', () => { const s = make([room[0], { p: [0, 1, -6], s: [20, 2.4, 6], look: 'wall' }]); go(s, 1.2, { y: 1 }); once(s, { jump: true, y: 1 }); let hung = false; for (let i = 0; i < 120; i++) { s.step({ ...noInput(), y: 1 }); hung ||= s.player.pose === 'hang' || s.player.pose === 'mantle'; } expect(hung).toBe(true); expect(s.player.feet().y).toBeGreaterThan(2); });
  test('slides under what it cannot walk under', () => { const beam: Block[] = [room[0], { p: [0, 2.4, -6], s: [20, 2.4, 1], look: 'wall' }], a = make(beam), b = make(beam); go(a, 2.5, { y: 1, sprint: true }); expect(a.player.pos.z).toBeGreaterThan(-5.5); go(b, 0.55, { y: 1, sprint: true }); go(b, 1.6, { y: 1, sprint: true, slide: true }); expect(b.player.pos.z).toBeLessThan(-6.5); });
  test('a fall out of the world returns to the last checkpoint', () => { const s = make([{ p: [0, -0.5, 0], s: [6, 1, 14], look: 'floor' }], [], { checkpoints: [{ p: [0, 1, -3], s: [6, 3, 2], at: [0, 0, -3], yaw: 0 }] }); for (let i = 0; i < 900 && !s.run.deaths; i++) once(s, { y: 1 }); go(s, 2); expect(s.run.deaths).toBe(1); expect(s.player.pos.z).toBeCloseTo(-3, 0); expect(s.player.grounded).toBe(true); });
});
describe('great stones', () => {
  const pivot: V3 = [0, -0.5, -8], bridge: Block[] = [{ p: [0, -0.5, 0], s: [8, 1, 8], look: 'floor' }, { p: [0, -0.5, -8], s: [8, 1, 3], look: 'slab', on: 'b' }], dev: Device[] = [{ kind: 'rotator', id: 'b', pivot, axis: 'y', name: 'Turn' }];
  const down = (s: Sim, x: number, z: number) => !!s.phys.ray(new Vector3(x, 2, z), DIRS.down, 5);
  test('a turned bridge is solid where it is now and gone from where it was', () => { const s = make(bridge, dev); go(s, 0.2); expect(down(s, 3.5, -8)).toBe(true); expect(down(s, 0, -5)).toBe(false); once(s, { rotate: true }); go(s, 1.8); expect(down(s, 3.5, -8)).toBe(false); expect(down(s, 0, -5)).toBe(true); go(s, 2.4, { y: 1 }); expect(s.player.pos.z).toBeLessThan(-7); expect(s.player.grounded).toBe(true); });
  test('it carries whoever stands on it', () => { const s = make(bridge, dev, { spawn: [3, 0, -8] }); go(s, 0.3); once(s, { rotate: true }); go(s, 1.8); expect(s.player.pos.x).toBeCloseTo(0, 0); expect(Math.abs(s.player.pos.z + 8)).toBeCloseTo(3, 0); expect(s.run.deaths).toBe(0); });
  test('it goes back rather than crush the explorer', () => { const s = make([{ p: [0, -0.5, 0], s: [24, 1, 24], look: 'floor' }, { p: [0, 1.4, -3], s: [8, 2.4, 1], look: 'slab', on: 'b' }, { p: [2.2, 1.5, -0.2], s: [6, 3, 1], look: 'wall' }], [{ kind: 'rotator', id: 'b', pivot: [0, 1.4, -3], axis: 'y', turn: -1, name: 'Turn' }], { spawn: [2.4, 0, -1.2] }); go(s, 0.3); s.events.length = 0; once(s, { rotate: true }); go(s, 3.5); expect(s.events.some(e => e.type === 'jam')).toBe(true); expect(s.puzzles.angle('b')).toBe(0); expect(s.run.deaths).toBe(0); });
  test('a sphere falls whichever way gravity goes', () => { const s = make(room, [{ kind: 'ball', id: 'o', p: [3, 0.8, 3], r: 0.7 }]); go(s, 0.5); once(s, { gravity: true }); go(s, 3); const t = s.phys.balls[0].body.translation(); expect(s.player.dir).toBe('left'); expect(t.x).toBeLessThan(-8.5); });
});
