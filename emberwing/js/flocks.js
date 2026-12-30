// How the small birds move. No drawing here, so it runs in plain Node tests.
import { clamp } from './height.js';

/** half: half a wingspan in metres, a little larger than life so they read at dragon speed. */
export const KINDS = [
  { name: 'Gull', n: 14, half: 1.0, speed: 13, flap: 2.6, glide: .55, up: 24 },
  { name: 'Starling', n: 46, half: .55, speed: 18, flap: 8.5, glide: .1, up: 62 },
  { name: 'Goose', n: 13, half: 1.3, speed: 19, flap: 3.3, glide: 0, up: 95 },
  { name: 'Hawk', n: 3, half: 1.55, speed: 14, flap: 1.8, glide: .85, up: 120 }];
const PLAN = [0, 1, 2, 3, 1, 0], REACH = 1250;

export function createFlocks({ ground, rand = Math.random }) {
  const R = (a, b) => a + (b - a) * rand(), birds = [];
  const flocks = PLAN.map((kind, id) => { const K = KINDS[kind], f = { id, kind, x: 1e9, y: 0, z: 0, h: 0, vy: 0, t: R(0, 99), own: [], want: 0, look: 0 }; for (let i = 0; i < K.n; i++) { const b = { f, kind, i, p: [0, 0, 0], v: [0, 0, 0], state: 'gone', phase: R(0, 6.28), wing: 0, bank: 0, a: R(0, 6.28), b: R(0, 6.28), r: Math.cbrt(rand()), gone: 0 }; f.own.push(b); birds.push(b); } return f; });
  const slot = (f, b, o) => { const t = f.t; switch (f.kind) {
    case 0: o[0] = Math.sin(t * .23 + b.a) * 26 * b.r; o[1] = Math.sin(t * .31 + b.b) * 8; o[2] = Math.cos(t * .19 + b.b) * 24 * b.r; break;
    case 1: { const w = 1 + .55 * Math.sin(t * .5), a = b.a + t * .7 * (1.3 - b.r), c = Math.cos(b.b); o[0] = Math.cos(a) * 15 * b.r * w; o[1] = c * 7 * b.r / w + 4 * Math.sin(a * 2 + t * .4); o[2] = Math.sin(a) * 19 * b.r; break; }
    case 2: { const k = Math.ceil(b.i / 2), s = b.i % 2 ? 1 : -1; o[0] = s * k * 2.9; o[1] = .5 * Math.sin(t * .7 + b.a); o[2] = k * 2.6; break; }
    default: { const a = t * .28 + b.i * 2.1; o[0] = Math.cos(a) * 48; o[1] = b.i * 11 + 5 * Math.sin(t * .2 + b.a); o[2] = Math.sin(a) * 48; } } return o; };
  /** Gulls want water, hawks want height; the rest take what comes. */
  function home(f, s, near) {
    const K = KINDS[f.kind], hd = Math.atan2(s.vel[0], -s.vel[2]); let best = null, score = 1e9;
    for (let i = 0; i < 7; i++) { const a = hd + R(-.6, .6), d = near ? R(150, 800) : R(650, 1100), x = s.pos[0] + Math.sin(a) * d, z = s.pos[2] - Math.cos(a) * d, g = Math.max(ground(x, z), 0), q = f.kind === 0 ? g : f.kind === 3 ? -g : Math.abs(g + K.up - s.pos[1]); if (q < score) { score = q; best = [x, z, g]; } }
    [f.x, f.z] = best; f.want = f.y = best[2] + K.up; f.h = hd + R(-2, 2); f.look = 0; const o = [0, 0, 0]; for (const b of f.own) { slot(f, b, o); place(f, o); b.p = [f.x + o[0], f.y + o[1], f.z + o[2]]; b.v = [Math.sin(f.h) * K.speed, 0, -Math.cos(f.h) * K.speed]; b.state = 'fly'; }
  }
  const place = (f, o) => { if (f.kind !== 2) return o; const c = Math.cos(f.h), s = Math.sin(f.h), x = o[0], z = o[2]; o[0] = c * x - s * z; o[2] = s * x + c * z; return o; };
  const o = [0, 0, 0]; let first = true;
  /** player: flight state. land(bird) is called when a burning bird reaches the ground. */
  function step(dt, player, land) {
    for (const f of flocks) {
      const K = KINDS[f.kind]; f.t += dt; if (Math.hypot(f.x - player.pos[0], f.z - player.pos[2]) > REACH) home(f, player, first);
      f.look -= dt; if (f.look <= 0) { f.look = .5; f.want = Math.max(ground(f.x, f.z), ground(f.x + Math.sin(f.h) * 60, f.z - Math.cos(f.h) * 60), 0) + K.up; }
      const turn = f.kind === 3 ? 0 : (f.kind === 2 ? .04 : .16) * Math.sin(f.t * .17 + f.id * 2), go = f.kind === 3 ? 3 : K.speed; f.h += turn * dt; const vx = Math.sin(f.h) * go, vz = -Math.cos(f.h) * go, y0 = f.y; f.x += vx * dt; f.z += vz * dt; f.y += (f.want - f.y) * (1 - Math.exp(-dt * .9)); const vy = dt ? (f.y - y0) / dt : 0;
      for (const b of f.own) {
        if (b.state === 'gone') continue; const p = b.p, v = b.v;
        if (b.state === 'burn') { const k = Math.exp(-dt * .7); v[0] *= k; v[2] *= k; v[1] = Math.max(-34, v[1] - 9.8 * dt); for (let i = 0; i < 3; i++) p[i] += v[i] * dt; b.phase += dt * 21; b.wing = .9 + .3 * Math.sin(b.phase); b.bank += dt * 7; b.gone += dt; if (p[1] < Math.max(ground(p[0], p[2]), 0) || b.gone > 9) { b.state = 'gone'; land?.(b); } continue; }
        place(f, slot(f, b, o)); let ax = (f.x + o[0] - p[0]) * 1.5 + (vx - v[0]) * 1.7, ay = (f.y + o[1] - p[1]) * 1.5 + (vy - v[1]) * 1.7, az = (f.z + o[2] - p[2]) * 1.5 + (vz - v[2]) * 1.7;
        // get out of the way of the big one
        const dx = p[0] - player.pos[0], dy = p[1] - player.pos[1], dz = p[2] - player.pos[2], d = Math.hypot(dx, dy, dz); if (d < 50) { const q = 110 * (1 - d / 50) / (d || 1); ax += dx * q; ay += dy * q; az += dz * q; }
        const most = Math.min(1, 70 / Math.hypot(ax, ay, az)); v[0] += ax * most * dt; v[1] += ay * most * dt; v[2] += az * most * dt; const sp = Math.hypot(...v), cap = K.speed * 2.6; if (sp > cap) for (let i = 0; i < 3; i++) v[i] *= cap / sp; for (let i = 0; i < 3; i++) p[i] += v[i] * dt;
        const side = (ax * -v[2] + az * v[0]) / (sp || 1); b.bank += (clamp(side * .09, -1.1, 1.1) - b.bank) * (1 - Math.exp(-dt * 5)); const work = clamp(1 - K.glide * (1 + Math.sin(f.t * .45 + b.a) * 1.2) + v[1] * .08 + (d < 60 ? .8 : 0), 0, 1); b.phase += dt * 6.283 * K.flap * (.85 + .15 * Math.sin(b.b)); b.wing = .12 + Math.sin(b.phase) * .75 * work;
      }
    }
    first = false;
  }
  const light = b => { b.state = 'burn'; b.gone = 0; b.v[1] += 2; };
  /** Burns birds within r of the segment a-b, and returns them. */
  function burn(a, b, r) { const hit = [], d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = d[0] ** 2 + d[1] ** 2 + d[2] ** 2 || 1; for (const q of birds) { if (q.state !== 'fly') continue; const e = [q.p[0] - a[0], q.p[1] - a[1], q.p[2] - a[2]], t = clamp((e[0] * d[0] + e[1] * d[1] + e[2] * d[2]) / L, 0, 1); if (Math.hypot(e[0] - d[0] * t, e[1] - d[1] * t, e[2] - d[2] * t) < r) { light(q); hit.push(q); } } return hit; }
  return { step, burn, birds, flocks };
}
