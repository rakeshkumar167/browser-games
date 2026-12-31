import test from 'node:test'; import assert from 'node:assert/strict';
import { LEVELS } from '../../prism/js/levels.js'; import { trace, start, SAME } from '../../prism/js/optics.js';
import { createPlay, solve, solutionMoves, nextStep, unpack, score, medal, merge, canTurn, canSlide } from '../../prism/js/puzzle.js';
const norm = list => list.map(s => JSON.stringify(Object.entries(s).sort())).sort();

test('there are twelve levels', () => assert.equal(LEVELS.length, 12));
LEVELS.forEach((L, n) => {
  const name = `${n + 1} ${L.name}`;
  test(`${name}: not solved at the start, and the shortest solutions are the ones on file`, () => { assert.ok(!trace(L, start(L)).solved); const r = solve(L, L.par); assert.equal(r.par, L.par); assert.deepEqual(norm(r.solutions), norm(L.solutions)); assert.ok(L.limit > L.par); });
  test(`${name}: the solution can be played move by move, in exactly the fewest moves`, () => { const play = createPlay(L), moves = solutionMoves(L); assert.equal(moves.length, L.par); for (const m of moves) assert.ok(play.change(m.i, m)); assert.ok(trace(L, play.state).solved); assert.equal(play.moves, L.par); });
  test(`${name}: the shard is reachable, but not on the way`, () => { assert.ok(!trace(L, start(L)).shard); for (const s of L.solutions) assert.ok(!trace(L, unpack(L, s)).shard); assert.ok(solve(L, 2, r => r.shard)); });
  test(`${name}: hints lead to a solution from anywhere`, () => { let seed = 7 + n; const rnd = k => (seed = (seed * 48271) % 2147483647) % k;
    for (let go = 0; go < 60; go++) { const play = createPlay(L); for (let k = 0; k < 12; k++) { const i = rnd(L.pieces.length), p = L.pieces[i]; if (canSlide(p) && rnd(2)) play.change(i, { s: rnd(p.spots.length) }); else if (canTurn(p)) play.change(i, { a: rnd(24) }); }
      let left = 20; while (!trace(L, play.state).solved) { const m = nextStep(L, play.state); assert.ok(m && left-- > 0, 'a hint is always there'); assert.ok(play.change(m.i, m), 'and can be followed'); } } });
});
test('turning one piece twice is one move, and turning it back is none', () => { const p = createPlay(LEVELS[2]), i = 1; p.change(i, { a: 2 }); p.change(i, { a: 5 }); assert.equal(p.moves, 1); p.change(i, { a: 1 + SAME.mirror }); assert.equal(p.moves, 0); });
test('undo and reset go back to boards that were really there', () => { const L = LEVELS[3], p = createPlay(L), at0 = structuredClone(p.state); p.change(2, { a: 5 }); const at1 = structuredClone(p.state); p.change(4, { s: 1 }); p.undo(); assert.deepEqual(p.state, at1); p.undo(); assert.deepEqual(p.state, at0); assert.equal(p.undo(), null); p.change(2, { a: 7 }); p.reset(); assert.deepEqual(p.state, at0); assert.equal(p.moves, 0); });
test('two pieces cannot share a stand, and fixed pieces stay fixed', () => { const L = LEVELS[6], p = createPlay(L); assert.ok(!p.change(2, { s: 1 })); assert.ok(!p.change(0, { a: 3 })); });
test('points and medals', () => { const L = LEVELS[3], best = { moves: L.par, seconds: 5, shard: true }; assert.equal(score(L, best).total, 3750); assert.equal(score(L, { moves: 99, seconds: 999 }).total, 1000);
  let b = merge(undefined, { score: 1, moves: 99, seconds: 999 }); assert.equal(medal(L, b), 'bronze'); b = merge(b, { score: 1, moves: L.limit, seconds: 999 }); assert.equal(medal(L, b), 'silver'); b = merge(b, { score: 1, moves: L.par, seconds: 999 }); assert.equal(medal(L, b), 'gold'); b = merge(b, { score: 1, moves: 99, seconds: 3, shard: true }); assert.equal(medal(L, b), 'platinum'); assert.equal(medal(L, { seen: true }), 'none'); assert.equal(medal(L, merge({ seen: true }, { score: 1, moves: 99, seconds: 9 })), 'bronze'); });
