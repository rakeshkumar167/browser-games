// The intended solution of each room.
import { off } from '../src/levels/l4';
import { AIM, angle } from '../src/levels/l6';
import { atTwelve } from '../src/levels/l8';
import type { Bot } from './bot';

export const solve: Record<string, (b: Bot) => void> = {
  bridge: b => {
    const s = b.sim; b.path([0, -8.2]); b.until(() => s.state('stone')[1] === 0 && s.state('stone')[0] < 0.3, 'the stone'); b.freeze('stone'); b.path([0, -17], [0, -19.6]);
    b.until(() => s.mech('wheel')!.parts.some(p => Math.abs(p.x) < 0.5 && p.y > -1), 'a wheel stone'); b.freeze('wheel'); b.path([0, -30], [0, -41]);
  },
  garden: b => { b.path([-6, 7], [-7.1, 6.6]); b.rewind('stair', () => b.sim.mech('stair')!.snapshots === 0); b.path([-7.1, -5], [-5.5, -6]); b.rewind('span', () => b.sim.mech('span')!.snapshots === 0); b.path([7, -6], [7, -13]); },
  two: b => { b.echo(() => b.path([-8, -3.4])); b.path([8, -3.4]); b.until(() => b.sim.open, 'the door'); b.path([0, -6], [0, -14]); },
  clockwork: b => {
    const m = () => off(b.sim.state('gears')).every(a => a < 7); b.path([2.6, -4.6]); b.until(m, 'the marks'); b.aim('gears'); b.wait(0.8); b.freeze('gears'); if (m()) throw new Error('not late enough to need rewind');
    b.rewind('gears', m); b.use('bolt'); b.until(() => b.sim.open, 'the door'); b.path([0, -8], [0, -16]);
  },
  before: b => { b.path([0, 3]); b.rewind('stair', () => b.sim.mech('stair')!.snapshots === 0); b.path([0, -3.3]); b.until(() => b.sim.state('stair')[0] > 4, 'the guardian'); b.path([0, -12], [0, -19]); },
  water: b => {
    const s = b.sim; b.path([-1, 3]); b.until(() => Math.abs(angle(s.state('vane')) - AIM) < 4, 'the spout'); b.freeze('vane'); for (let i = 0; i < 4 && !s.flags.full; i++) { b.rewind('channel', () => s.mech('channel')!.snapshots === 0); b.until(() => !!s.flags.full || s.state('channel')[4] < -2, 'the bowl', 14); }
    b.until(() => s.open, 'the door', 8); b.path([-1.2, 1], [-7.4, 0], [-7.4, -7.5], [0, -8], [0, -15]);
  },
  three: b => {
    const s = b.sim; b.echo(() => b.path([-8.5, 3])); b.until(() => s.plate('one'), 'the first echo'); b.wait(1);
    b.echo(() => { b.path([5.5, -1], [9.5, -1]); b.use('two'); }); b.path([-4, 0], [-5.9, -7.3]); b.until(() => s.state('gateC')[0] > 0.99, 'the left gate'); b.path([-9.5, -7.3]); b.use('three'); b.until(() => s.open, 'the door'); b.path([-5, -7.3], [0, -9], [0, -16]);
  },
  paradox: b => {
    const s = b.sim; b.echo(() => b.path([-4, 2], [-13, 2])); b.path([4, 2]); b.until(() => s.state('keystone')[1] === 0 && s.state('keystone')[0] < 0.3, 'the keystone'); b.freeze('keystone'); b.echo(() => b.path([14, 2])); b.until(() => s.plate('west') && s.plate('east'), 'both plates');
    b.path([0, 2], [0, 0.6]); b.rewind('span', () => s.mech('span')!.snapshots === 0); b.path([0, -11], [0, -16.2]); b.aim('hand'); b.until(() => atTwelve(s.state('hand')), 'XII'); b.freeze('hand'); b.use('lock'); b.until(() => s.state('ascent')[0] >= 7, 'the steps', 10); b.path([1.6, -18], [1.2, -20.5], [0, -23], [0, -33], [0, -37]);
  },
};
