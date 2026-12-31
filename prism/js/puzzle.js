// The rules around the light: moves, undo, hints, solutions, points and medals. Pure, like optics.js.
import { SAME, start, trace, placeOf } from './optics.js';

const wrap = (a, n) => ((a % n) + n) % n;
export const sameTurn = (p, a, b) => wrap(a, SAME[p.type] || 24) === wrap(b, SAME[p.type] || 24);
export const canTurn = p => !!p.turn, canSlide = p => !!p.spots && p.spots.length > 1;
const copy = state => state.map(q => ({ ...q }));

/** Is this stand free for piece i? */
export const free = (level, state, i, s) => { const [x, z] = level.pieces[i].spots[s]; return level.pieces.every((p, j) => { if (j === i) return true; const [u, w] = placeOf(p, state[j]); return Math.hypot(u - x, w - z) > 0.6; }); };

/** One go at a level. A move is one change to one piece: turning the same piece again straight away is still the same move. */
export function createPlay(level) {
  let state = start(level), past = [];
  const same = (p, a, b) => a.s === b.s && sameTurn(p, a.a, b.a);
  const play = {
    level, get state() { return state; }, get moves() { return past.length; }, get canUndo() { return past.length > 0; },
    /** Applies a change: { a } to turn, { s } to slide. Gives false when it is not allowed or changes nothing. */
    change(i, to) {
      const p = level.pieces[i], now = state[i], kind = 's' in to ? 's' : 'a';
      if (kind === 'a' ? !canTurn(p) || sameTurn(p, to.a, now.a) : !canSlide(p) || to.s === now.s || !p.spots[to.s] || !free(level, state, i, to.s)) return false;
      const last = past[past.length - 1], next = copy(state); next[i][kind] = to[kind];
      if (last && last.i === i && last.kind === kind) { if (same(p, last.before[i], next[i])) past.pop(); }
      else past.push({ i, kind, before: copy(state) });
      state = next; return true;
    },
    undo() { const m = past.pop(); if (!m) return null; state = m.before; return m.i; },
    reset() { state = start(level); past = []; },
  };
  return play;
}

/** What still differs between a board and a solution, in the order the light meets the pieces. */
export function remaining(level, state, solution) {
  const out = []; for (const i of order(level, solution)) { const p = level.pieces[i]; if (state[i].s !== solution[i].s) out.push({ i, s: solution[i].s }); if (!sameTurn(p, state[i].a, solution[i].a)) out.push({ i, a: solution[i].a }); }
  return out;
}
function order(level, solution) { const met = trace(level, solution).met, all = level.pieces.map((_, i) => i).filter(i => canTurn(level.pieces[i]) || canSlide(level.pieces[i])); return [...all.filter(i => level.pieces[i].type === 'source'), ...met.filter(i => all.includes(i) && level.pieces[i].type !== 'source'), ...all.filter(i => !met.includes(i) && level.pieces[i].type !== 'source')]; }

/** The next useful change from wherever the player is now: towards the closest solution, and always one that can be made. */
export function nextStep(level, state) {
  const plans = level.solutions.map(s => remaining(level, state, unpack(level, s))).sort((a, b) => a.length - b.length);
  for (const plan of plans) { if (!plan.length) return null; const ok = plan.find(m => !('s' in m) || free(level, state, m.i, m.s)); if (ok) return ok; }
  return null;
}
/** The whole solution from the start of a level, as a list of changes that can be made in order. */
export function solutionMoves(level, solution = level.solutions[0]) {
  const play = createPlay(level), target = unpack(level, solution), out = [];
  for (let k = 0; k < 20; k++) { const plan = remaining(level, play.state, target), m = plan.find(m => !('s' in m) || free(level, play.state, m.i, m.s)); if (!m) return plan.length ? null : out; play.change(m.i, m); out.push(m); }
  return null;
}

/** Solutions are kept in levels.js as only the pieces that change: { id: [turn, stand] }. */
export function unpack(level, solution) { return start(level).map((q, i) => { const v = solution[level.pieces[i].id]; return v ? { a: v[0], s: v[1] } : q; }); }

/** Tries every board that is k changes from the start, for k = 0, 1, 2..., and gives all the shortest solutions. Used by the tests and for writing levels. */
export function solve(level, most = 5, wanted = r => r.solved) {
  const from = start(level), knobs = [];
  level.pieces.forEach((p, i) => { if (canTurn(p)) knobs.push({ i, kind: 'a', n: SAME[p.type], own: wrap(from[i].a, SAME[p.type]) }); if (canSlide(p)) knobs.push({ i, kind: 's', n: p.spots.length, own: 0 }); });
  for (let k = 0; k <= most; k++) {
    const found = [], state = copy(from);
    const tryFrom = (first, left) => {
      if (!left) { if (clear(level, state) && wanted(trace(level, state))) found.push(pack(level, from, state)); return; }
      for (let q = first; q <= knobs.length - left; q++) { const { i, kind, n, own } = knobs[q], was = state[i][kind]; for (let v = 0; v < n; v++) if (v !== own) { state[i][kind] = v; tryFrom(q + 1, left - 1); } state[i][kind] = was; }
    };
    tryFrom(0, k);
    const real = found.filter(s => solutionMoves(level, s));   // leaves out boards that need two pieces to swap stands in one go
    if (real.length) return { par: k, solutions: real };
  }
  return null;
}
const clear = (level, state) => level.pieces.every((p, i) => !canSlide(p) || free(level, state, i, state[i].s));
const pack = (level, from, state) => { const out = {}; state.forEach((q, i) => { if (q.a !== from[i].a || q.s !== from[i].s) out[level.pieces[i].id] = [q.a, q.s]; }); return out; };

/** Points for one go. Medals add up over several goes, because the shard often lies off the shortest path. */
export function score(level, { moves, seconds, shard }) {
  const rows = [['Every receiver lit', 1000, true], [`${level.limit} moves or fewer`, 500, moves <= level.limit], [`Under ${clock(level.time)}`, 500, seconds <= level.time], ['Shard found', 750, !!shard], [`Fewest moves possible (${level.par})`, 1000, moves <= level.par]];
  return { rows, total: rows.reduce((n, r) => n + (r[2] ? r[1] : 0), 0) };
}
export const MEDALS = ['none', 'bronze', 'silver', 'gold', 'platinum'];
export function medal(level, best) { if (!best?.done) return 'none'; if (best.moves <= level.par) return best.time <= level.time && best.shard ? 'platinum' : 'gold'; return best.moves <= level.limit ? 'silver' : 'bronze'; }
export function merge(old, { score, moves, seconds, shard }) { const o = old?.done ? old : { score: 0, moves: 1e9, time: 1e9, shard: false }; return { ...old, done: true, score: Math.max(o.score, score), moves: Math.min(o.moves, moves), time: Math.min(o.time, Math.round(seconds)), shard: o.shard || !!shard }; }
export const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
