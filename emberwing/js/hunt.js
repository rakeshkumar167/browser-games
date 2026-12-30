// The hunt: rival dragons, fireballs and points. No drawing here, so it runs in plain Node tests.
//
// Rivals fly with the same physics as the player (flight.js). A dragon k times the size is simulated in
// its own units: lengths divided by k, time by sqrt(k). Gravity stays 9.81 there, so without any special
// rules small ones flutter and dart while big ones beat slowly and turn wide.
import { clamp } from './height.js';
import { createFlight, step as fly, G } from './flight.js';

export const TIERS = [
  { name: 'Whelp', size: .42, hp: 1, points: 50, share: .36 },
  { name: 'Drake', size: .75, hp: 2, points: 100, share: .32 },
  { name: 'Greatwing', size: 1.15, hp: 4, points: 250, share: .21 },
  { name: 'Elder', size: 1.9, hp: 8, points: 600, share: .11 }];
export const BALL = { speed: 190, gap: .3, life: 3.4, drop: 15 };
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const pickTier = r => { let i = 0; while (i < TIERS.length - 1 && r >= TIERS[i].share) r -= TIERS[i++].share; return i; };
/** Shortest distance from point c to the segment a-b. */
export const segDist = (a, b, c) => { const d = sub(b, a), e = sub(c, a), t = clamp(dot(d, e) / (dot(d, d) || 1), 0, 1); return Math.hypot(e[0] - d[0] * t, e[1] - d[1] * t, e[2] - d[2] * t); };

export function createHunt({ ground, slots = 5, rand = Math.random }) {
  const R = (a, b) => a + (b - a) * rand();
  // High up, a coarse remembered height is enough for rivals and far cheaper; near the ground they feel the real one.
  let seen = new Map(); const coarse = (x, z) => { const i = Math.round(x / 24), j = Math.round(z / 24), k = i * 1e6 + j; let h = seen.get(k); if (h === undefined) { if (seen.size > 6000) seen = new Map(); seen.set(k, h = ground(i * 24, j * 24)); } return h; };
  const rivals = Array.from({ length: slots }, (_, i) => ({ i, state: 'gone', wait: .5 + i * 1.6, tier: 0, k: 1, hp: 0, s: null, pos: [0, 0, 0], vel: [0, 0, 0], hurt: 0, char: 0, input: { roll: 0, pitch: 0 } }));
  const balls = [], hunt = { rivals, balls, score: 0, downed: 0, lock: -1 }; let events = [], spawned = 0, due = 0;

  const sync = r => { const v = Math.sqrt(r.k); for (let i = 0; i < 3; i++) { r.pos[i] = r.s.pos[i] * r.k; r.vel[i] = r.s.vel[i] * v; } };
  function spawn(r, player) {
    r.tier = spawned < 2 ? spawned : pickTier(rand()); spawned++; const T = TIERS[r.tier]; r.k = T.size * R(.92, 1.08); r.hp = T.hp; r.state = 'alive'; r.hurt = r.char = r.jink = 0; r.turn = 0; r.fall = 0; r.goal = null; r.coat = rand();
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
  /** A burning dragon: no lift, a slow tumble, and whatever speed it had. */
  function plunge(r, dt) {
    const s = r.s; s.time += dt; s.flapAmp *= Math.exp(-dt * 1.5); s.flapPhase = (s.flapPhase + dt * 5) % 6.2832; s.fold += (.55 - s.fold) * dt; s.load = -.6; s.flex = .25; const k = Math.exp(-dt * .22);
    s.vel = [s.vel[0] * k, (s.vel[1] - G * .8 * dt) * Math.exp(-dt * .1), s.vel[2] * k]; for (let i = 0; i < 3; i++) { s.pos[i] += s.vel[i] * dt; s.w[i] += (r.spin[i] - s.w[i]) * dt * 1.2; } s.speed = Math.hypot(...s.vel);
    const [a, b, c] = s.w.map(q => q * dt * .5), [x, y, z, w] = s.q, n = [x + w * a + y * c - z * b, y + w * b + z * a - x * c, z + w * c + x * b - y * a, w - x * a - y * b - z * c], l = Math.hypot(...n); s.q = n.map(q => q / l);
  }
  /** Takes strength from a rival. Points are given the moment it is beaten. */
  hunt.damage = (r, amount) => {
    if (r.state !== 'alive') return false; r.hp -= amount; r.hurt = 1; if (r.jink <= 0) { r.jink = R(.8, 1.6); r.side = rand() < .5 ? -1 : 1; } if (r.hp > 1e-6) return false;
    r.hp = 0; r.state = 'falling'; r.fall = 0; r.spin = [R(-.9, .9), R(-.8, .8), R(1.4, 2.6) * (rand() < .5 ? -1 : 1)]; const points = TIERS[r.tier].points; hunt.score += points; hunt.downed++; events.push({ type: 'kill', rival: r, points, name: TIERS[r.tier].name, at: r.pos.slice() }); return true;
  };
  /** The rival the dragon is looking at, if any: fireballs lean towards it. */
  hunt.target = (from, aim, range = 750, cone = .34) => { let best = -1, score = 1; for (const r of rivals) { if (r.state !== 'alive') continue; const d = sub(r.pos, from), l = Math.hypot(...d) || 1; if (l > range) continue; const a = Math.acos(clamp(dot(d, aim) / l, -1, 1)); if (a > cone + 5 * r.k / l) continue; const q = a / cone * .7 + l / range * .3; if (q < score) { score = q; best = r.i; } } return best; };
  const lead = (p, r) => { let t = Math.hypot(...sub(r.pos, p)) / BALL.speed; return [0, 1, 2].map(i => r.pos[i] + r.vel[i] * t); };
  const towards = (p, q, v) => { const d = sub(q, p), l = Math.hypot(...d) || 1; return d.map(x => x / l * v); };
  hunt.shoot = (from, aim, vel) => {
    const t = hunt.lock, v = t >= 0 ? towards(from, lead(from, rivals[t]), BALL.speed) : [0, 1, 2].map(i => aim[i] * BALL.speed + vel[i] * .6 - (i === 1 ? 14 : 0));
    balls.push({ p: from.slice(), v, life: BALL.life, target: t }); events.push({ type: 'shoot', at: from.slice() });
  };
  /** strike(from, to, radius) may burn other things on the path; it returns true if the ball should stop. */
  function moveBalls(dt, strike) {
    for (let n = balls.length - 1; n >= 0; n--) {
      const b = balls[n], from = b.p.slice(), r = rivals[b.target]; b.life -= dt;
      if (r && r.state === 'alive' && dot(b.v, sub(r.pos, b.p)) > 0) { const w = towards(b.p, lead(b.p, r), BALL.speed), k = 1 - Math.exp(-dt * 5); for (let i = 0; i < 3; i++) b.v[i] += (w[i] - b.v[i]) * k; } else b.v[1] -= BALL.drop * dt;
      for (let i = 0; i < 3; i++) b.p[i] += b.v[i] * dt;
      let done = b.life <= 0; for (const q of rivals) if (q.state === 'alive' && segDist(from, b.p, q.pos) < 3.2 * q.k + 2.4) { events.push({ type: 'hit', rival: q, at: b.p.slice() }); hunt.damage(q, 1); done = true; break; }
      if (!done && strike?.(from, b.p, 6)) done = true;
      if (!done) { const h = ground(b.p[0], b.p[2]); if (b.p[1] < Math.max(h, 0)) { b.p[1] = Math.max(h, 0); events.push({ type: h > 0 ? 'burn' : 'splash', at: b.p.slice() }); done = true; } }
      if (done) balls.splice(n, 1);
    }
  }
  /**
   * One frame. player: flight state. breath: null, or { from, aim } in world metres while fire is held.
   * Returns what happened: spawn, shoot, hit, kill, burn, splash, crash.
   */
  hunt.step = (dt, player, breath, strike) => {
    events = [];
    for (const r of rivals) {
      if (r.state === 'gone') { r.wait -= dt; if (r.wait <= 0) spawn(r, player); continue; }
      const T = dt / Math.sqrt(r.k), n = Math.max(1, Math.ceil(T * 70)), h = T / n; r.hurt = Math.max(0, r.hurt - dt * 2.2);
      if (r.state === 'alive') { const lost = steer(r, player, dt); const feel = r.s.clearance * r.k < 70 ? ground : coarse; for (let i = 0; i < n; i++) fly(r.s, r.input, (x, z) => feel(x * r.k, z * r.k) / r.k, h); sync(r); if (lost) { r.state = 'gone'; r.wait = R(.5, 2.5); continue; }
        const d = sub(r.pos, player.pos), l = Math.hypot(...d) || 1, room = 9 * (1 + r.k); if (l < room) for (let i = 0; i < 3; i++) r.s.vel[i] += d[i] / l * (room - l) * 3 * dt; }
      else { for (let i = 0; i < n; i++) plunge(r, h); sync(r); r.fall += dt; r.char = Math.min(1, r.fall / 2.2); const g = ground(r.pos[0], r.pos[2]); if (r.pos[1] < Math.max(g, 0) + .5 * r.k || r.fall > 25) { events.push({ type: 'crash', rival: r, water: g <= 0, at: [r.pos[0], Math.max(g, 0), r.pos[2]], k: r.k }); r.state = 'gone'; r.wait = R(1.5, 4); } }
    }
    hunt.lock = breath || player.look ? hunt.target((breath || player.look).from, (breath || player.look).aim) : -1; due -= dt;
    if (breath) {
      if (due <= 0) { due = BALL.gap; hunt.shoot(breath.from, breath.aim, player.vel); }
      for (const r of rivals) { if (r.state !== 'alive') continue; const d = sub(r.pos, breath.from), l = Math.hypot(...d) || 1; if (l < 65 + 4 * r.k && dot(d, breath.aim) / l > Math.cos(.2 + 3 * r.k / l)) hunt.damage(r, 3 * dt); }
    }
    moveBalls(dt, strike); return events;
  };
  return hunt;
}
