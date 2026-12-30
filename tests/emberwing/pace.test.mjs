import test from 'node:test'; import assert from 'node:assert/strict'; import { createPace } from '../../emberwing/js/pace.js';
/** Plays a machine whose frames take cost[q] ms, shown on a 60 Hz screen. Returns the sizes it went through and time spent slow. */
const play = (cost, secs, p = createPace(cost.length, 1)) => { const seen = [p.q]; let t = 0, late = 0, owed = 0; while (t < secs * 1000) { owed += cost[p.q]; const f = Math.max(1, Math.ceil(owed / 16.7 - .02)); owed = Math.max(0, owed - f * 16.7); const ms = f * 16.7; t += ms; if (ms > 21) late += ms; if (p.frame(ms)) seen.push(p.q); } return { seen, late, q: p.q }; };
test('a size that proved too slow is not tried again and again', () => { const r = play([24, 19, 13, 10], 180); assert.equal(r.q, 2); assert.ok(r.seen.length <= 6, r.seen.join()); assert.ok(r.late < 6000, 'slow for ' + r.late); });
test('it gives up a slow size within about a second', () => { const p = createPace(4, 1); let n = 0; while (!p.frame(33.4)) n++; assert.ok(n < 32, String(n)); });
test('it climbs when the machine is fast', () => { assert.equal(play([9, 8, 7, 6], 40).q, 0); });
test('a single hitch changes nothing', () => { const p = createPace(4, 1); for (let i = 0; i < 400; i++) assert.equal(p.frame(i === 50 ? 120 : 16.7), false); });
