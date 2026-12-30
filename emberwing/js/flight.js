// Flight physics. No drawing and no three.js here, so it runs in plain Node tests.
//
// The dragon is a rigid body. Each wing is cut into four strips; every strip feels its own airflow
// (flight speed + body rotation + flapping) and answers with lift and drag. Thrust is not scripted:
// it appears because lift on a falling wing tilts forward. The player asks for a climb angle and a
// bank; tail and wing-warp torques, limited by airspeed, try to deliver them.
// Body axes: x right, y up, -z forward.
import { clamp, smoothstep, gn } from './height.js';

export const G = 9.81, MASS = 2200;
const INERTIA = [26000, 30000, 9000];               // pitch (x), yaw (y), roll (z)
export const STRIPS = [                             // r: distance from the body, c: chord, seg: 0 arm, 1 forearm, 2 hand
  { r: 1.9, w: 2.5, c: 4.2, seg: 0 }, { r: 4.4, w: 2.5, c: 4.2, seg: 1 },
  { r: 7.0, w: 2.7, c: 3.4, seg: 2 }, { r: 9.7, w: 2.6, c: 1.9, seg: 2 }];
const AREA = 2 * STRIPS.reduce((s, p) => s + p.w * p.c, 0), CLA = 4.6;

export const rotate = (q, v) => {
  const [x, y, z, w] = q, tx = 2 * (y * v[2] - z * v[1]), ty = 2 * (z * v[0] - x * v[2]), tz = 2 * (x * v[1] - y * v[0]);
  return [v[0] + w * tx + y * tz - z * ty, v[1] + w * ty + z * tx - x * tz, v[2] + w * tz + x * ty - y * tx];
};
export const unrotate = (q, v) => rotate([-q[0], -q[1], -q[2], q[3]], v);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/** Wing raise angle (radians) and its rate for one wing segment. Outer segments lag behind, like a whip. */
export function stroke(s, seg) {
  const lag = [0, .42, .85][seg], gain = [.62, .85, 1.12][seg], a = s.flapPhase - lag;
  const w = 2 * Math.PI * s.flapHz;
  return { angle: .1 + s.flapAmp * gain * Math.sin(a) + s.flex * [.1, .5, 1][seg], rate: s.flapAmp * gain * w * Math.cos(a) };
}
/** 1 while the wings are being raised: they part-fold then, so the upstroke costs little. */
export const upstroke = s => smoothstep(-.15, .7, Math.cos(s.flapPhase - .35)) * clamp(s.flapAmp / .35, 0, 1);

export function createFlight(x = 0, y = 260, z = 0, heading = 0) {
  return {
    pos: [x, y, z], vel: rotate([0, Math.sin(heading / 2), 0, Math.cos(heading / 2)], [0, 0, -44]),
    q: [0, Math.sin(heading / 2), 0, Math.cos(heading / 2)], w: [0, 0, 0],
    flapPhase: 0, flapHz: .8, flapAmp: .3, fold: 0, flex: 0, throttle: .4,
    bank: 0, climb: 0, stamina: 1, time: 0, distance: 0,
    speed: 44, load: 1, aoa: 0, clearance: 200, touch: 0, water: false, gust: [0, 0, 0], accel: [0, 0, 0],
  };
}

/** Wind: a steady breeze, drifting gusts, and air pushed up (or down) where the breeze meets a slope. */
export function windAt(s, ground) {
  const [x, y, z] = s.pos, t = s.time, W = [5.5, 0, 2.5], e = 60;
  const slopeX = (ground(x + e, z) - ground(x - e, z)) / (2 * e), slopeZ = (ground(x, z + e) - ground(x, z - e)) / (2 * e);
  const near = Math.exp(-Math.max(0, s.clearance) / 260), g = 1 + 1.6 * near;
  return [W[0] + g * 1.6 * gn(x / 130 + t * .11, z / 130), clamp((W[0] * slopeX + W[2] * slopeZ) * 1.5, -5, 8) * near + g * 1.3 * gn(z / 90, x / 90 + t * .17), W[2] + g * 1.6 * gn(x / 140 + 40, z / 140 - t * .13)];
}

/**
 * One fixed step. input: { pitch: -1 dive..1 climb, roll: -1 left..1 right, sprint, tuck, brake }.
 * ground(x, z) is the terrain height in metres; the water surface is 0.
 */
export function step(s, input, ground, dt) {
  s.time += dt;
  const floor = Math.max(ground(s.pos[0], s.pos[2]), 0);
  s.clearance = s.pos[1] - floor;
  s.water = floor === 0;
  s.gust = windAt(s, ground);
  const rho = 1.2 * Math.exp(-s.pos[1] / 9000);
  const air = [s.vel[0] - s.gust[0], s.vel[1] - s.gust[1], s.vel[2] - s.gust[2]];
  const V = Math.max(6, Math.hypot(...air)), qS = .5 * rho * V * V * AREA;
  s.speed = Math.hypot(...s.vel);

  // What the player asks for, eased so the dragon answers with weight.
  const ease = (a, b, r) => a + (b - a) * (1 - Math.exp(-r * dt));
  s.bank = ease(s.bank, input.roll * (input.tuck ? .85 : 1.12), 2.6);
  let want = input.pitch * (input.pitch > 0 ? .62 : .8);
  if (input.tuck) want = Math.min(want - .55, -.35);
  want = Math.max(want, -1.15);
  // Instinct: see the ground coming and lift over it. Costs some freedom, prevents faceplants.
  const flat = Math.hypot(s.vel[0], s.vel[2]) || 1; let need = -9;
  for (const t of [.6, 1.2, 2, 3]) {
    const gx = s.pos[0] + s.vel[0] * t, gz = s.pos[2] + s.vel[2] * t, h = Math.max(ground(gx, gz), 0) + 5 + t * 3;
    need = Math.max(need, Math.atan2(h - s.pos[1], flat * t));
  }
  want = Math.max(want, Math.min(need, 1.0));
  want = Math.min(want, clamp((3300 - s.pos[1]) / 500, -.3, 1));
  s.climb = ease(s.climb, want, 2.4);

  // Wings: beat harder when slower than wanted, glide when fast enough, tuck to dive.
  const target = input.sprint ? 74 : input.brake ? 27 : 44;
  let demand = clamp((target - V) * .1 + .33 + Math.max(0, s.climb) * 1.1 + (input.sprint ? .25 : 0), 0, 1);
  if (input.tuck) demand = 0;
  if (s.stamina < .05) demand = Math.min(demand, .6);
  s.stamina = clamp(s.stamina + dt * (input.sprint ? -.035 : .06), 0, 1);
  s.throttle = ease(s.throttle, demand, 1.6);
  const amp = s.throttle < .08 ? 0 : .16 + .47 * s.throttle;
  s.flapAmp = ease(s.flapAmp, amp, 2.2); s.flapHz = ease(s.flapHz, .55 + .62 * s.throttle, 1.5);
  s.flapPhase = (s.flapPhase + 2 * Math.PI * s.flapHz * dt) % (2 * Math.PI);
  s.fold = ease(s.fold, input.tuck ? .72 : clamp((V - 62) / 90, 0, .4), 2.8);

  // The attitude that would give the needed lift, leaning into the turn.
  const dir = unit(air), gamma = Math.asin(clamp(dir[1], -1, 1));
  const n = clamp((Math.cos(gamma) + (s.climb - gamma) * V * 1.5 / G) / Math.max(.42, Math.cos(s.bank)), -1.2, 4.2);
  const areaK = 1 - .55 * s.fold;
  const alpha = clamp(n * MASS * G / (qS * areaK * CLA) + (input.brake ? .06 : 0), -.16, .3);
  const right0 = unit(cross(dir, [0, 1, 0])), up0 = cross(right0, dir);
  const cb = Math.cos(s.bank), sb = Math.sin(s.bank);
  const upV = [0, 1, 2].map(i => up0[i] * cb + right0[i] * sb);
  const fwd = unit([0, 1, 2].map(i => dir[i] * Math.cos(alpha) + upV[i] * Math.sin(alpha)));
  const F = rotate(s.q, [0, 0, -1]), U = rotate(s.q, [0, 1, 0]);
  const up = unit([0, 1, 2].map(i => upV[i] - fwd[i] * dot(upV, fwd)));
  const e1 = cross(F, fwd), e2 = cross(U, up), err = unrotate(s.q, [0, 1, 2].map(i => e1[i] + e2[i]));
  const authority = clamp(qS / 60000, .25, 1.6);

  const force = [0, 0, 0], torque = [0, 0, 0], v = unrotate(s.q, air);
  const add = (f, r) => { for (let i = 0; i < 3; i++) force[i] += f[i]; const t = cross(r, f); for (let i = 0; i < 3; i++) torque[i] += t[i]; };
  const lifted = 1 - .42 * upstroke(s); let lift = 0;
  for (const p of STRIPS) for (const side of [-1, 1]) {
    const k = stroke(s, p.seg), out = p.r * (1 - .35 * s.fold), r = [side * out * Math.cos(k.angle), out * Math.sin(k.angle), -.35];
    const wr = cross(s.w, r), fwdV = -(v[2] + wr[2]), down = -(v[1] + wr[1] + k.rate * p.r);
    const Vl = Math.hypot(fwdV, down) || 1;
    // The outer wing twists with the stroke, which keeps it from stalling.
    const a = Math.atan2(down, Math.max(fwdV, 1)) + k.rate * p.r / Math.max(fwdV, 12) * .52;
    const stall = 1 - .55 * smoothstep(.3, .5, Math.abs(a));
    const cl = clamp(CLA * a, -1.5, 1.7) * stall, cd = .012 + .055 * cl * cl + (1 - stall) * .5;
    const q = .5 * rho * Vl * Vl * p.w * p.c * areaK * (p.seg ? lifted : 1), L = q * cl, D = q * cd;
    const f = [0, (L * fwdV + D * down) / Vl, -(L * down - D * fwdV) / Vl];
    f[0] = -side * f[1] * Math.sin(k.angle) * .5; f[1] *= Math.cos(k.angle * .7);
    lift += f[1];
    // Wing beats lift both sides alike; keep only a share of the pitching and rolling they would cause.
    const t = cross(r, f); for (let i = 0; i < 3; i++) { force[i] += f[i]; torque[i] += t[i] * .25; }
  }
  // Body: streamlined ahead, resists side-slip; the tail acts as a weathervane.
  const drag = .5 * rho * V * (1.15 + (input.brake ? 7 : 0));
  add([-v[0] * drag * 9, -v[1] * drag * 3, -v[2] * drag], [0, 0, 0]);
  torque[1] -= -v[0] * V * 90 * rho * .5;
  for (let i = 0; i < 3; i++) torque[i] += INERTIA[i] * ([13, 11, 15][i] * err[i] * authority - [6.2, 5.6, 6.4][i] * s.w[i]);

  s.load = lift / (MASS * G); s.aoa = alpha;
  s.flex = ease(s.flex, clamp((s.load - 1) * .055 + .06, -.12, .3), 9);

  const acc = rotate(s.q, force).map(f => f / MASS); acc[1] -= G;
  // Touching the ground: a stiff cushion of air and leg, never a crash.
  s.touch = 0;
  if (s.clearance < 4) {
    const e = 3, h = Math.max(ground(s.pos[0], s.pos[2]), 0);
    const N = unit([h - Math.max(ground(s.pos[0] + e, s.pos[2]), 0), e, h - Math.max(ground(s.pos[0], s.pos[2] + e), 0)]);
    const deep = 4 - s.clearance, vn = dot(s.vel, N);
    const push = Math.max(0, deep * 26 - vn * 7); for (let i = 0; i < 3; i++) acc[i] += N[i] * push;
    s.touch = clamp(deep / 2.2, 0, 1);
    if (s.clearance < .8) { s.pos[1] += (.8 - s.clearance); if (vn < 0) for (let i = 0; i < 3; i++) s.vel[i] -= N[i] * vn; }
  }
  s.accel = acc;
  const before = [s.pos[0], s.pos[2]];
  for (let i = 0; i < 3; i++) { s.vel[i] += acc[i] * dt; s.pos[i] += s.vel[i] * dt; s.w[i] = clamp(s.w[i] + torque[i] / INERTIA[i] * dt, -3.2, 3.2); }
  s.distance += Math.hypot(s.pos[0] - before[0], s.pos[2] - before[1]);
  const [a, b, c] = s.w.map(k => k * dt * .5), [x, y, z, w] = s.q;
  const nq = [x + w * a + y * c - z * b, y + w * b + z * a - x * c, z + w * c + x * b - y * a, w - x * a - y * b - z * c], l = Math.hypot(...nq);
  s.q = nq.map(k => k / l);
  return s;
}

/** Steers down valleys and over ridges on its own: used behind the title and for the demo. */
export function autopilot(s, ground) {
  const h0 = Math.atan2(s.vel[0], -s.vel[2]); let best = 0, score = 1e9;
  for (const a of [-1, -.6, -.3, 0, .3, .6, 1]) {
    let c = Math.abs(a) * 70;
    for (const d of [250, 600, 1100, 1700]) c += Math.max(0, ground(s.pos[0] + Math.sin(h0 + a) * d, s.pos[2] - Math.cos(h0 + a) * d)) * 250 / (d + 150);
    if (c < score) { score = c; best = a; }
  }
  const near = Math.max(0, ...[1.5, 3, 5, 7.5].map(t => ground(s.pos[0] + s.vel[0] * t, s.pos[2] + s.vel[2] * t) - t * 6));
  const goal = near + 95 + 45 * Math.sin(s.time * .13);
  return { roll: clamp(best * .9 + .12 * Math.sin(s.time * .31), -1, 1), pitch: clamp((goal - s.pos[1]) / 140, -.6, 1), sprint: false, tuck: false, brake: false };
}
