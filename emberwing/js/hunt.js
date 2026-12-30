// The hunt: rival dragons, fireballs, points, and rivals that hunt back. No drawing here, so it runs in plain Node tests.
//
// Rivals fly with the same physics as the player (flight.js). A dragon k times the size is simulated in
// its own units: lengths divided by k, time by sqrt(k). Gravity stays 9.81 there, so without any special
// rules small ones flutter and dart while big ones beat slowly and turn wide.
//
// Some rivals turn on the player. A hunter closes in from behind, breathes in (a warning), spits a few
// fireballs at where the player will be, then sweeps past and ahead, where it can be shot, and comes back.
// Its fireballs fly straight, so turning away dodges them. What it is allowed to do comes from menace().
import { clamp } from './height.js';
import { createFlight, step as fly, rotate, G } from './flight.js';

export const TIERS = [
  { name: 'Whelp', size: .42, hp: 1, points: 50, share: .36, bite: 10, heal: 10 },
  { name: 'Drake', size: .75, hp: 2, points: 100, share: .32, bite: 12, heal: 15 },
  { name: 'Greatwing', size: 1.15, hp: 4, points: 250, share: .21, bite: 17, heal: 25 },
  { name: 'Elder', size: 1.9, hp: 8, points: 600, share: .11, bite: 24, heal: 40 }];
export const BALL = { speed: 240, gap: .3, life: 5, drop: 15 };
export const TOP_LEVEL = 10, HUSH = .9;      // HUSH: least seconds between shots of all hunters together
/** Threat level, from both dragons beaten and points: each level needs a little more than the last. */
export const renownFor = L => (L - 1) * 3 + (L - 1) * (L - 2) * .75;
export const levelOf = (downed, score) => { const fame = downed + score / 150; let L = 1; while (L < TOP_LEVEL && fame >= renownFor(L + 1)) L++; return L; };
/** What hunters may do at a level. many: at once; tier: largest size; rest: seconds between volleys; miss: aiming error in radians; ball, top: speeds in m/s; bite: damage factor. */
export const menace = L => ({ many: Math.min(4, 1 + (L >> 1)), tier: L < 3 ? 1 : L < 5 ? 2 : 3, volley: 3 + (L >> 2), rest: Math.max(1.6, 4.4 - .3 * L), warn: Math.max(.55, 1 - .05 * L), miss: Math.max(.016, .05 - .004 * L), ball: 112 + 4 * L, top: 66 + 2 * L, bite: 1 + .04 * (L - 1), gap: Math.max(3, 11 - L) });
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const pickTier = r => { let i = 0; while (i < TIERS.length - 1 && r >= TIERS[i].share) r -= TIERS[i++].share; return i; };
/** Shortest distance from point c to the segment a-b. */
export const segDist = (a, b, c) => { const d = sub(b, a), e = sub(c, a), t = clamp(dot(d, e) / (dot(d, d) || 1), 0, 1); return Math.hypot(e[0] - d[0] * t, e[1] - d[1] * t, e[2] - d[2] * t); };

/** A burning dragon: no lift, a slow tumble, and whatever speed it had. */
export function tumble(s, spin, dt) {
  s.time += dt; s.flapAmp *= Math.exp(-dt * 1.5); s.flapPhase = (s.flapPhase + dt * 5) % 6.2832; s.fold += (.55 - s.fold) * dt; s.load = -.6; s.flex = .25; const k = Math.exp(-dt * .22);
  s.vel = [s.vel[0] * k, (s.vel[1] - G * .8 * dt) * Math.exp(-dt * .1), s.vel[2] * k]; for (let i = 0; i < 3; i++) { s.pos[i] += s.vel[i] * dt; s.w[i] += (spin[i] - s.w[i]) * dt * 1.2; } s.speed = Math.hypot(...s.vel);
  const [a, b, c] = s.w.map(q => q * dt * .5), [x, y, z, w] = s.q, n = [x + w * a + y * c - z * b, y + w * b + z * a - x * c, z + w * c + x * b - y * a, w - x * a - y * b - z * c], l = Math.hypot(...n); s.q = n.map(q => q / l);
}

export function createHunt({ ground, slots = 5, rand = Math.random }) {
  const R = (a, b) => a + (b - a) * rand();
  // High up, a coarse remembered height is enough for rivals and far cheaper; near the ground they feel the real one.
  let seen = new Map(); const coarse = (x, z) => { const i = Math.round(x / 24), j = Math.round(z / 24), k = i * 1e6 + j; let h = seen.get(k); if (h === undefined) { if (seen.size > 6000) seen = new Map(); seen.set(k, h = ground(i * 24, j * 24)); } return h; };
  const rivals = Array.from({ length: slots }, (_, i) => ({ i, state: 'gone', wait: .5 + i * 1.6, tier: 0, k: 1, hp: 0, s: null, pos: [0, 0, 0], vel: [0, 0, 0], hurt: 0, char: 0, hunting: false, input: { roll: 0, pitch: 0 } }));
  const balls = [], hunt = { rivals, balls, score: 0, downed: 0, lock: -1, hostile: false, level: 1, grace: 12 }; let events = [], spawned = 0, due = 0, hush = 0;

  const sync = r => { const v = Math.sqrt(r.k); for (let i = 0; i < 3; i++) { r.pos[i] = r.s.pos[i] * r.k; r.vel[i] = r.s.vel[i] * v; } };
  function spawn(r, player) {
    r.hunting = false; r.charge = 0; r.input.fire = false; r.tier = spawned < 2 ? spawned : pickTier(Math.min(.999, rand() + .025 * (hunt.level - 1))); spawned++; const T = TIERS[r.tier]; r.k = T.size * R(.92, 1.08); r.hp = T.hp; r.state = 'alive'; r.hurt = r.char = r.jink = 0; r.turn = 0; r.fall = 0; r.goal = null; r.coat = rand();
    const h = Math.atan2(player.vel[0], -player.vel[2]) + R(-.55, .55), d = spawned < 3 ? R(420, 560) : R(750, 1050), x = player.pos[0] + Math.sin(h) * d, z = player.pos[2] - Math.cos(h) * d, y = Math.max(Math.max(coarse(x, z), 0) + 70, player.pos[1] + R(-30, 70));
    r.s = createFlight(x / r.k, y / r.k, z / r.k, -h + R(-1.2, 1.2)); r.s.flapPhase = R(0, 6); r.s.time = R(0, 900); sync(r); events.push({ type: 'spawn', rival: r });
  }
  function steer(r, player, dt) {
    const hd = Math.atan2(player.vel[0], -player.vel[2]), rel = sub(r.pos, player.pos), far = Math.hypot(rel[0], rel[2]), along = rel[0] * Math.sin(hd) - rel[2] * Math.cos(hd);
    r.turn -= dt; if (!r.goal || r.turn <= 0) { r.turn = R(5, 10); r.goal = [R(-.6, .6), R(230, 520), R(-35, 65)]; }
    const a = hd + r.goal[0], gx = player.pos[0] + Math.sin(a) * r.goal[1], gz = player.pos[2] - Math.cos(a) * r.goal[1], my = Math.atan2(r.vel[0], -r.vel[2]);
    const near = Math.max(0, ...[0, 1.5, 3, 5, 7.5].map(t => coarse(r.pos[0] + r.vel[0] * t, r.pos[2] + r.vel[2] * t) - t * 5)), gy = Math.max(near + 45 + 20 * r.k, player.pos[1] + r.goal[2]);
    const i = r.input; i.roll = clamp(wrap(Math.atan2(gx - r.pos[0], -(gz - r.pos[2])) - my) * 1.5, -1, 1); i.pitch = clamp((gy - r.pos[1]) / 90, -.7, .9); i.sprint = along < 260 || r.k < .6; i.brake = along > 620 && !i.sprint;
    if (r.jink > 0) { r.jink -= dt; i.roll = r.side; i.sprint = true; } r.s.stamina = 1;
    return far > 1500 || (far > 420 && along < -200);
  }
  // --- hunters ---
  const hunters = () => rivals.filter(r => r.hunting && r.state === 'alive');
  const enlist = r => { const M = menace(hunt.level); r.hunting = true; r.phase = 'chase'; r.shots = M.volley; r.cool = R(1, 2); r.charge = 0; r.clock = 0; r.side = rand() < .5 ? -1 : 1; events.push({ type: 'hunted', rival: r }); };
  const release = r => { r.hunting = false; r.charge = 0; r.input.fire = false; r.goal = null; };
  /** Everybody loses interest for some seconds: used while the player falls. */
  hunt.truce = seconds => { hunt.grace = seconds; for (const r of rivals) if (r.hunting) release(r); for (let i = balls.length - 1; i >= 0; i--) if (balls[i].foe) balls.splice(i, 1); };
  /** Clears the sky around a new life. */
  hunt.scatter = seconds => { hunt.truce(seconds); balls.length = 0; rivals.forEach((r, i) => { r.state = 'gone'; r.wait = 1 + i * 1.6; }); };
  hunt.reset = () => { hunt.score = hunt.downed = 0; hunt.level = 1; spawned = 0; hunt.lock = -1; hunt.scatter(12); };
  /** Where to aim so that a ball of speed v meets the player, who keeps flying straight. */
  const meet = (from, player, v) => { let t = 0; for (let k = 0; k < 4; k++) t = Math.hypot(...[0, 1, 2].map(i => player.pos[i] + player.vel[i] * t - from[i])) / v; return [0, 1, 2].map(i => player.pos[i] + player.vel[i] * t); };
  const jaws = r => rotate(r.s.q, [0, .3, -9]).map((x, i) => r.pos[i] + x * r.k);
  function spit(r, player, M) {
    const from = jaws(r), v = towards(from, meet(from, player, M.ball), M.ball), e = M.miss * M.ball; for (let i = 0; i < 3; i++) v[i] += R(-e, e);
    balls.push({ p: from, v, life: 4, target: -1, foe: r, bite: TIERS[r.tier].bite * M.bite }); events.push({ type: 'spit', rival: r, at: from.slice() });
  }
  function chase(r, player, dt) {
    const M = menace(hunt.level), d = sub(player.pos, r.pos), far = Math.hypot(...d) || 1, hd = Math.atan2(player.vel[0], -player.vel[2]), my = Math.atan2(r.vel[0], -r.vel[2]), v = Math.hypot(...r.vel) || 1, pv = Math.hypot(...player.vel), i = r.input;
    const along = -d[0] * Math.sin(hd) + d[2] * Math.cos(hd); r.far = far; r.cool -= dt; r.clock += dt; let goal, want;
    if (r.phase === 'chase') {
      const l = meet(r.pos, player, Math.max(60, v + 20)), out = far < 60 + 20 * r.k ? 30 * r.side : 0; goal = [l[0] + Math.cos(hd) * out, player.pos[1] + 5, l[2] + Math.sin(hd) * out]; want = along > 0 ? 44 : pv + (far - 100 - 20 * r.k) * .22;
      const at = towards(r.pos, meet(jaws(r), player, M.ball), 1), sees = dot(at, r.vel) / v > .86 && far > 45 && far < 380;
      if (r.charge > 0) { r.charge -= dt; if (r.charge <= 0) { i.fire = false; if (far < 460 && dot(at, r.vel) / v > .6) { spit(r, player, M); r.shots--; r.cool = R(.8, 1.2); hush = HUSH; } if (r.shots <= 0) { r.phase = 'pass'; r.clock = 0; r.side = rand() < .5 ? -1 : 1; } } }
      else if (sees && r.cool <= 0 && hush <= 0) { r.charge = M.warn; i.fire = true; hush = HUSH; events.push({ type: 'warn', rival: r }); }
    } else {      // sweep past and stay ahead for a while, within reach of the player's own fire
      goal = [player.pos[0] + Math.sin(hd) * 300 + Math.cos(hd) * 55 * r.side, player.pos[1] + 12, player.pos[2] - Math.cos(hd) * 300 + Math.sin(hd) * 55 * r.side]; want = along > 170 ? pv - 2 : pv + 30; if (along > 60) r.shown = (r.shown || 0) + dt;
      if ((r.shown || 0) > M.rest + 2 || r.clock > 16) { r.phase = 'chase'; r.shots = M.volley; r.shown = 0; r.cool = .5; r.clock = 0; }
    }
    const land = Math.max(0, ...[0, 1.5, 3, 5].map(t => coarse(r.pos[0] + r.vel[0] * t, r.pos[2] + r.vel[2] * t) - t * 5)); goal[1] = Math.max(goal[1], land + 22 + 12 * r.k);
    let turn = wrap(Math.atan2(goal[0] - r.pos[0], -(goal[2] - r.pos[2])) - my); if (Math.abs(turn) > 2) { r.about ||= Math.sign(turn); turn = 2 * r.about; } else r.about = 0;      // about: one way round, kept until it faces the goal
    i.roll = clamp(turn * 2, -1, 1); i.pitch = clamp((goal[1] - r.pos[1]) / 60, -.8, .9); want = clamp(Math.abs(turn) > .9 ? Math.min(want, 46) : want, 26, Math.max(M.top, 62 * Math.sqrt(r.k))); i.sprint = want > v + 2; i.brake = want < v - 6; if (r.jink > 0) { r.jink -= dt; i.roll = r.side; } r.s.stamina = 1;
    // small wings alone could never keep up with the player, so a hunter gets a push along its own path,
    // and help with turning where that push takes it faster than its wings can bend the path
    const push = clamp((want - v) * 1.6, -5, 15) * dt / v; for (let k = 0; k < 3; k++) r.s.vel[k] *= 1 + push;
    const lean = Math.sin(r.s.bank) * .42 * clamp(v / Math.sqrt(r.k) / 30 - 1.6, 0, 1) * dt, [x, , z] = r.s.vel; r.s.vel[0] = x * Math.cos(lean) - z * Math.sin(lean); r.s.vel[2] = z * Math.cos(lean) + x * Math.sin(lean); return far > 1500;
  }
  /** Turns roaming rivals into hunters as the level allows. The nearest one goes first. */
  function recruit(player, dt) {
    hush -= dt; if (!hunt.hostile) return; hunt.grace -= dt; if (hunt.grace > 0) return; const M = menace(hunt.level); if (hunters().length >= M.many) return;
    const can = rivals.filter(r => r.state === 'alive' && !r.hunting && r.tier <= M.tier).sort((a, b) => Math.hypot(...sub(a.pos, player.pos)) - Math.hypot(...sub(b.pos, player.pos))); if (!can.length) { hunt.grace = 1; return; } enlist(can[0]); hunt.grace = M.gap;
  }
  /** Takes strength from a rival. Points are given the moment it is beaten. */
  hunt.damage = (r, amount) => {
    if (r.state !== 'alive') return false; r.hp -= amount; r.hurt = 1; if (r.jink <= 0) { r.jink = R(.8, 1.6); r.side = rand() < .5 ? -1 : 1; } if (r.hp > 1e-6) { if (hunt.hostile && hunt.grace < 60 && !r.hunting && hunters().length < menace(hunt.level).many) enlist(r); return false; }
    r.hp = 0; r.state = 'falling'; r.charge = 0; r.input.fire = false; r.hunting = false; r.fall = 0; r.spin = [R(-.9, .9), R(-.8, .8), R(1.4, 2.6) * (rand() < .5 ? -1 : 1)]; const points = TIERS[r.tier].points; hunt.score += points; hunt.downed++; events.push({ type: 'kill', rival: r, points, name: TIERS[r.tier].name, at: r.pos.slice() }); const L = levelOf(hunt.downed, hunt.score); if (L > hunt.level) { hunt.level = L; events.push({ type: 'level', level: L }); } return true;
  };
  /** Is there land between two places? The coarse heights leave some doubt, so a near miss counts as clear. */
  const hidden = (a, b) => { for (let t = .1; t < .95; t += .12) if (a[1] + (b[1] - a[1]) * t < coarse(a[0] + (b[0] - a[0]) * t, a[2] + (b[2] - a[2]) * t) - 12) return true; return false; };
  /** Auto aim: the best rival anywhere ahead. Near and central ones first, hunters before others, and it does not flit between two. */
  hunt.target = (from, aim, range = 850, cone = 1) => { let best = -1, score = 9; for (const r of rivals) { if (r.state !== 'alive') continue; const d = sub(r.pos, from), l = Math.hypot(...d) || 1; if (l > range) continue; const a = Math.acos(clamp(dot(d, aim) / l, -1, 1)); if (a > cone + 5 * r.k / l) continue; const q = a / cone * .6 + l / range * .4 - (r.hunting ? .25 : 0) - (r.i === hunt.lock ? .2 : 0); if (q < score && !hidden(from, r.pos)) { score = q; best = r.i; } } return best; };
  const lead = (p, r) => { let t = Math.hypot(...sub(r.pos, p)) / BALL.speed; return [0, 1, 2].map(i => r.pos[i] + r.vel[i] * t); };
  const towards = (p, q, v) => { const d = sub(q, p), l = Math.hypot(...d) || 1; return d.map(x => x / l * v); };
  /** The way to the rival being aimed at, or null. */
  hunt.bearing = from => hunt.lock < 0 || rivals[hunt.lock].state !== 'alive' ? null : towards(from, lead(from, rivals[hunt.lock]), 1);
  hunt.shoot = (from, aim, vel) => {
    const t = hunt.lock, v = t >= 0 ? towards(from, lead(from, rivals[t]), BALL.speed) : [0, 1, 2].map(i => aim[i] * BALL.speed + vel[i] * .6 - (i === 1 ? 14 : 0));
    balls.push({ p: from.slice(), v, life: BALL.life, target: t }); events.push({ type: 'shoot', at: from.slice() });
  };
  /** strike(from, to, radius) may burn other things on the path; it returns true if the ball should stop. */
  function moveBalls(dt, strike, player) {
    for (let n = balls.length - 1; n >= 0; n--) {
      const b = balls[n], from = b.p.slice(), r = rivals[b.target]; b.life -= dt;
      if (r && r.state === 'alive' && dot(b.v, sub(r.pos, b.p)) > 0) { const w = towards(b.p, lead(b.p, r), BALL.speed), k = 1 - Math.exp(-dt * 8); for (let i = 0; i < 3; i++) b.v[i] += (w[i] - b.v[i]) * k; } else if (!b.foe) b.v[1] -= BALL.drop * dt;
      for (let i = 0; i < 3; i++) b.p[i] += b.v[i] * dt;
      let done = b.life <= 0; if (b.foe) { if (segDist(from, b.p, player.pos) < 5) { events.push({ type: 'wound', rival: b.foe, bite: b.bite, at: b.p.slice(), from: from.map((x, i) => x - b.v[i]) }); done = true; } } else for (const q of rivals) if (q.state === 'alive' && segDist(from, b.p, q.pos) < 3.2 * q.k + 2.4) { events.push({ type: 'hit', rival: q, at: b.p.slice() }); hunt.damage(q, 1); done = true; break; }
      if (!done && !b.foe && strike?.(from, b.p, 6)) done = true;
      if (!done) { const h = ground(b.p[0], b.p[2]); if (b.p[1] < Math.max(h, 0)) { b.p[1] = Math.max(h, 0); events.push({ type: h > 0 ? 'burn' : 'splash', at: b.p.slice() }); done = true; } }
      if (done) balls.splice(n, 1);
    }
  }
  /**
   * One frame. player: flight state. breath: null, or { from, aim, ahead } in world metres while fire is held;
   * aim is where the mouth points, ahead (if given) the way to look for prey.
   * Returns what happened: spawn, shoot, hit, kill, burn, splash, crash; from hunters: hunted, warn, spit, wound; and level.
   */
  hunt.step = (dt, player, breath, strike) => {
    events = []; recruit(player, dt);
    for (const r of rivals) {
      if (r.state === 'gone') { r.wait -= dt; if (r.wait <= 0) spawn(r, player); continue; }
      const T = dt / Math.sqrt(r.k), n = Math.max(1, Math.ceil(T * 70)), h = T / n; r.hurt = Math.max(0, r.hurt - dt * 2.2);
      if (r.state === 'alive') { const lost = (r.hunting ? chase : steer)(r, player, dt); const feel = r.s.clearance * r.k < 70 ? ground : coarse; for (let i = 0; i < n; i++) fly(r.s, r.input, (x, z) => feel(x * r.k, z * r.k) / r.k, h); sync(r); if (lost) { release(r); r.state = 'gone'; r.wait = R(.5, 2.5); continue; }
        const d = sub(r.pos, player.pos), l = Math.hypot(...d) || 1, room = 9 * (1 + r.k); if (l < room) for (let i = 0; i < 3; i++) r.s.vel[i] += d[i] / l * (room - l) * 3 * dt; }
      else { for (let i = 0; i < n; i++) tumble(r.s, r.spin, h); sync(r); r.fall += dt; r.char = Math.min(1, r.fall / 2.2); const g = ground(r.pos[0], r.pos[2]); if (r.pos[1] < Math.max(g, 0) + .5 * r.k || r.fall > 25) { events.push({ type: 'crash', rival: r, water: g <= 0, at: [r.pos[0], Math.max(g, 0), r.pos[2]], k: r.k }); r.state = 'gone'; r.wait = R(1.5, 4); } }
    }
    hunt.lock = breath || player.look ? hunt.target((breath || player.look).from, (breath || player.look).ahead || (breath || player.look).aim) : -1; due -= dt;
    if (breath) {
      if (due <= 0) { due = BALL.gap; hunt.shoot(breath.from, breath.aim, player.vel); }
      for (const r of rivals) { if (r.state !== 'alive') continue; const d = sub(r.pos, breath.from), l = Math.hypot(...d) || 1; if (l < 65 + 4 * r.k && dot(d, breath.aim) / l > Math.cos(.2 + 3 * r.k / l)) hunt.damage(r, 3 * dt); }
    }
    moveBalls(dt, strike, player); return events;
  };
  return hunt;
}
