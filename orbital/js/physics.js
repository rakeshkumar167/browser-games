// Gravity, orbits, the ship and the rules. Pure functions on a flat plane (x, z), so tests can run them in Node.
export const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), mix = (a, b, k) => a + (b - a) * k, TAU = Math.PI * 2;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const rng = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const PULL = 6050;      // every planet has the same escape speed, about 110, whatever its size: pull grows with radius

const P = (type, r, orbit, phase, o = {}) => ({ type, r, orbit, phase, seed: orbit % 97, ...o });
export const SYSTEMS = [
  { name: 'Cradle', line: 'Fall towards a planet, miss it, and leave faster than you came.', star: { r: 125, gm: 1.0e6, tint: [1, .72, .38] }, sky: [[.05, .10, .30], [.55, .16, .34], [.10, .42, .55]], need: 5, edge: 1750, gate: [1450, 3.6],
    planets: [P('terra', 78, 620, .4, { moons: [[17, 190, 'rock']] }), P('desert', 60, 980, 2.5), P('gas', 112, 1370, 5.0, { ring: 0, tint: 0 })], belts: [] },
  { name: 'Ringfall', line: 'The rings are ice and stone. The gap in them is not wide.', star: { r: 110, gm: 9.5e5, tint: [1, .86, .66] }, sky: [[.02, .16, .24], [.10, .50, .46], [.62, .42, .16]], need: 6, edge: 2050, gate: [1780, 1.2], comets: 1,
    planets: [P('rock', 50, 500, 2.0), P('gas', 140, 1050, 5.3, { ring: 1, tint: 1, moons: [[20, 420, 'ice'], [15, 510, 'lava']] }), P('ice', 74, 1600, .9, { moons: [[14, 175, 'rock']] })], belts: [[720, 830, 90, 7]] },
  { name: 'Ember Twins', line: 'Two suns, one temper. When they flare, hide behind a planet.', twin: { r: 82, gm: 6.0e5, apart: 170, tints: [[1, .36, .12], [.45, .66, 1]] }, sky: [[.22, .03, .05], [.72, .20, .06], [.16, .12, .50]], need: 6, edge: 2050, gate: [1800, 4.2], flare: 21, comets: 1,
    planets: [P('lava', 70, 690, 1.0), P('desert', 86, 1090, 3.6, { moons: [[18, 210, 'lava']] }), P('lava', 54, 1400, 5.9), P('gas', 116, 1740, .2, { ring: 0, tint: 2 })], belts: [[840, 930, 70, 7]] },
  { name: 'The Shatter', line: 'There was one more planet here once.', star: { r: 100, gm: 9e5, tint: [.62, .80, 1] }, sky: [[.03, .07, .22], [.16, .34, .74], [.52, .60, .72]], need: 7, edge: 2150, gate: [1900, 2.6], comets: 2,
    planets: [P('ice', 66, 560, 3.0), P('ice', 92, 1180, .7, { ring: 1, moons: [[17, 380, 'ice']] }), P('terra', 72, 1700, 4.6, { cold: 1, moons: [[16, 170, 'rock']] })], belts: [[720, 1010, 230, 10], [1360, 1500, 110, 8]] },
  { name: 'The Maw', line: 'Light goes in. You must not.', hole: { r: 40, gm: 2.1e6 }, sky: [[.10, .03, .20], [.52, .10, .46], [.95, .46, .16]], need: 7, edge: 2200, gate: [1950, 5.6], comets: 1,
    planets: [P('rock', 58, 760, 1.2), P('lava', 80, 1130, 4.0, { moons: [[16, 195, 'rock']] }), P('gas', 126, 1660, 2.4, { ring: 1, tint: 2, moons: [[20, 440, 'ice']] })], belts: [[880, 980, 90, 8]] },
  { name: 'Last Light', line: 'Everything here is falling. Fall better.', hole: { r: 60, gm: 3.0e6 }, sky: [[.02, .02, .07], [.62, .30, .08], [.85, .72, .50]], need: 8, edge: 2300, gate: [2000, .6], flare: 24, comets: 3,
    planets: [P('ice', 62, 900, 2.9), P('terra', 84, 1240, .2, { moons: [[18, 195, 'ice']] }), P('lava', 72, 1560, 4.4), P('gas', 132, 1960, 3.1, { ring: 1, tint: 0 })], belts: [[1010, 1090, 100, 9], [1390, 1460, 90, 9]] },
];
/** Beyond the last map: systems made up on the way, a little harder every time. */
export function uncharted(n) {
  const R = rng(n * 977 + 5), pick = a => a[Math.floor(R() * a.length)], c = () => [R() ** 2 * .9, R() ** 2 * .6, R() * .8], dark = R() < .45, hard = n - SYSTEMS.length, planets = []; let r = dark ? 760 : 540;
  while (r < 1850 && planets.length < 5) { const type = pick(['terra', 'desert', 'gas', 'ice', 'lava', 'rock']), R0 = type === 'gas' ? 105 + R() * 40 : 50 + R() * 42, ring = type === 'gas' && R() < .6 || R() < .12 ? 1 : 0; r += ring ? R0 * 1.6 : 0; planets.push(P(type, R0, r, R() * TAU, { ring, tint: Math.floor(R() * 3), moons: R() < .5 && !ring ? [[13 + R() * 8, R0 * 2.5, pick(['rock', 'ice', 'lava'])]] : [] })); r += 270 + R() * 190 + (ring ? R0 * 1.4 : 0); }
  const belts = []; for (let i = 0; i < planets.length - 1 && belts.length < 2; i++) { const a = planets[i].orbit + planets[i].r * 1.6, b = planets[i + 1].orbit - planets[i + 1].r * (planets[i + 1].ring ? 3 : 1.6); if (b - a > 40 && R() < .7) belts.push([a + 10, b - 5, Math.round(70 + R() * 80 + hard * 8), 7 + R() * 4]); }
  return { name: 'Uncharted ' + (hard + 1), line: pick(['No chart covers this place.', 'Nobody has named these worlds.', 'Your fuel is the only thing you know here.']), ...(dark ? { hole: { r: 36 + R() * 24, gm: 2.3e6 } } : { star: { r: 90 + R() * 50, gm: 1e6, tint: pick([[1, .7, .4], [1, .42, .2], [.6, .78, 1], [1, .9, .75]]) } }), sky: [[.03 + R() * .1, .04 + R() * .1, .16 + R() * .1], c(), c()], need: 8, edge: r + 420, gate: [r + 130, R() * TAU], flare: R() < .5 && !dark ? 18 : 0, comets: Math.min(5, 1 + hard), planets, belts, seed: n };
}
/** Where flying is taught: a planet that stands still, a sun that hardly pulls, and room to make mistakes. */
export const SCHOOL = { name: 'Flight school', line: '', star: { r: 125, gm: 1, tint: [1, .80, .55] }, sky: [[.03, .08, .24], [.12, .34, .55], [.42, .22, .50]], need: 4, edge: 2700, gate: [1900, -1.2], planets: [P('terra', 78, 1500, 0)], belts: [] };
export const systemAt = n => n < 0 ? SCHOOL : SYSTEMS[n] || uncharted(n);

/** Turns a map into bodies that know where they are at any time. */
export function createSystem(n) {
  const def = systemAt(n), R = rng(n * 131 + 17), bodies = [], add = b => { b.at = b.at || (t => { const a = b.phase + b.w * t, p = b.parent ? b.parent.at(t) : [0, 0]; return [p[0] + Math.cos(a) * b.orbit, p[1] + Math.sin(a) * b.orbit]; }); b.i = bodies.length; bodies.push(b); return b; }; let mass;
  if (def.twin) { const { r, gm, apart, tints } = def.twin; mass = gm * 2; for (const s of [0, 1]) add({ kind: 'star', r, gm, tint: tints[s], orbit: apart, phase: s * Math.PI, w: .22, solid: r }); }
  else if (def.hole) { mass = def.hole.gm; add({ kind: 'hole', ...def.hole, solid: def.hole.r * 1.25, at: () => [0, 0] }); } else { mass = def.star.gm; add({ kind: 'star', ...def.star, solid: def.star.r, at: () => [0, 0] }); }
  for (const p of def.planets) { const b = add({ kind: 'planet', ...p, gm: PULL * p.r, solid: p.r, w: Math.sqrt(mass / p.orbit ** 3), moons: undefined }); for (const [r, orbit, type] of p.moons || []) add({ kind: 'moon', type, r, orbit, parent: b, gm: PULL * r * .55, solid: r, phase: R() * TAU, w: Math.sqrt(b.gm / orbit ** 3), seed: R() * 90 }); }
  const rocks = []; for (const [r0, r1, count, size] of def.belts) for (let i = 0; i < count; i++) { const o = mix(r0, r1, R()), big = R() ** 3; rocks.push({ orbit: o, phase: R() * TAU, w: Math.sqrt(mass / o ** 3) * (1 + (R() - .5) * .12), r: size * (.35 + 1.4 * big), y: (R() - .5) * 26 * (1 - big), spin: R() * 9, gone: false }); }
  for (const b of bodies) if (b.ring) { const n2 = Math.round(b.r * .5); for (let i = 0; i < n2; i++) { const o = b.r * (1.62 + R() * .95); if (o > b.r * 2.02 && o < b.r * 2.2) continue; rocks.push({ parent: b, orbit: o, phase: R() * TAU, w: Math.sqrt(b.gm / o ** 3), r: 1.6 + R() ** 3 * 5, y: (R() - .5) * 5, spin: R() * 9, gone: false }); } }
  const crystals = [], hosts = bodies.filter(b => b.kind === 'planet'); for (let i = 0; i < def.need + 2; i++) { const b = hosts[i % hosts.length], lap = Math.floor(i / hosts.length), far = lap === 2; const orbit = far ? mix(b.orbit, i % 2 ? b.orbit + 190 : b.orbit - 170, 1) : b.r * (b.ring ? (lap ? 3.05 : 1.36) : (lap ? 2.6 : 1.75)); crystals.push(far ? { orbit, phase: b.phase + 1.4 + R() * 3, w: Math.sqrt(mass / orbit ** 3), got: false } : { parent: b, orbit, phase: R() * TAU, w: Math.sqrt(b.gm / orbit ** 3) * .8, got: false }); }
  const place = (o, t) => { const a = o.phase + o.w * t, p = o.parent ? o.parent.at(t) : [0, 0]; return [p[0] + Math.cos(a) * o.orbit, p[1] + Math.sin(a) * o.orbit]; };
  return { n, def, bodies, rocks, crystals, place, mass, need: def.need, edge: def.edge, gate: { x: Math.cos(def.gate[1]) * def.gate[0], z: Math.sin(def.gate[1]) * def.gate[0], r: 34 } };
}
/** Pull of everything at a point and time. */
export function gravity(sys, x, z, t, out = [0, 0]) {
  let ax = 0, az = 0; for (const b of sys.bodies) { const p = b.at(t), dx = p[0] - x, dz = p[1] - z, d2 = Math.max(dx * dx + dz * dz, b.solid * b.solid * .8), d = Math.sqrt(d2); let g = b.gm / d2; if (b.kind === 'planet' || b.kind === 'moon') g *= 1 - smooth(b.r * 5.5, b.r * 9, d); ax += dx / d * g; az += dz / d * g; }
  const r = Math.hypot(x, z); if (r > sys.edge) { const k = (r - sys.edge) * .5; ax -= x / r * k; az -= z / r * k; } out[0] = ax; out[1] = az; return out;
}
export const createShip = sys => { const first = sys.bodies.find(b => b.kind === 'planet'), r = first.orbit + first.r * 4.6 > sys.edge ? first.orbit - 200 : first.orbit + first.r * 3.4, a = first.phase - .62, v = Math.sqrt(sys.mass / r) * .9 + 14; return { x: Math.cos(a) * r, z: Math.sin(a) * r, vx: -Math.sin(a) * v, vz: Math.cos(a) * v, a: a + Math.PI / 2, idle: 0, thrust: 0, turn: 0, boost: false, brake: false, dry: false }; };
export const THRUST = 34, TOP = 185;
const near = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
/** i: turn -1..1, thrust, brake, boost, and aim (an angle) for thumbs. power false: tank empty. */
export function stepShip(sys, s, i, dt, t, power = true) {
  s.turn += ((i.turn || 0) - s.turn) * (1 - Math.exp(-dt * 11)); s.a += s.turn * 3.5 * dt; s.idle = i.turn ? 0 : s.idle + dt; const v = Math.hypot(s.vx, s.vz);
  if (i.aim !== undefined && i.aim !== null) { const d = near(s.a, i.aim); s.a += d * (1 - Math.exp(-dt * 8)); s.turn = clamp(d, -1, 1); } else if (s.idle > .45 && v > 12) s.a += near(s.a, Math.atan2(s.vz, s.vx)) * (1 - Math.exp(-dt * 1.6));     // left alone, the nose follows the flight
  s.boost = !!(i.boost && power); s.brake = !!(i.brake && power); const f = power ? (s.boost ? THRUST * 2.7 : i.thrust ? THRUST * i.thrust : 0) : (i.thrust ? 5 : 0); s.thrust += ((s.boost ? 1.9 : i.thrust ? (power ? 1 : .2) : 0) - s.thrust) * (1 - Math.exp(-dt * 9));
  const n = 2, h = dt / n, g = [0, 0]; for (let k = 0; k < n; k++) { gravity(sys, s.x, s.z, t + k * h, g); let ax = g[0] + Math.cos(s.a) * f, az = g[1] + Math.sin(s.a) * f; const w = Math.hypot(s.vx, s.vz); if (s.brake && w > 1) { const q = Math.min(THRUST * 1.15, w / h); ax -= s.vx / w * q; az -= s.vz / w * q; } if (w > TOP) { const q = (w - TOP) * .9; ax -= s.vx / w * q; az -= s.vz / w * q; } s.vx += ax * h; s.vz += az * h; s.x += s.vx * h; s.z += s.vz * h; }
  return s;
}
/** Where the ship is going if nobody touches anything: points, and the body it would hit. */
export function foresee(sys, s, t, n = 170, dt = .055, out = new Float32Array(n * 2)) {
  let { x, z, vx, vz } = s, hit = null, count = n; const g = [0, 0]; for (let i = 0; i < n; i++) { gravity(sys, x, z, t + i * dt, g); vx += g[0] * dt; vz += g[1] * dt; const w = Math.hypot(vx, vz); if (w > TOP) { const q = Math.exp(-.9 * dt * (w - TOP) / w); vx *= q; vz *= q; } x += vx * dt; z += vz * dt; out[i * 2] = x; out[i * 2 + 1] = z; for (const b of sys.bodies) { const p = b.at(t + (i + 1) * dt); if (Math.hypot(p[0] - x, p[1] - z) < b.solid + 2) { hit = b; count = i + 1; break; } } if (hit) break; } return { points: out, count, hit };
}

// --- rules ---
export const createRun = () => ({ sys: 0, fuel: 100, shield: 100, ships: 3, score: 0, chain: 1, chainT: 0, best: 1, got: 0, crystals: 0, slings: 0, safeT: 0, time: 0, sysT: 0, lost: false });
export function tick(r, dt, i) {
  r.time += dt; r.sysT += dt; r.safeT = Math.max(0, r.safeT - dt); if (r.chainT > 0 && (r.chainT -= dt) <= 0) { r.chain = 1; r.chainT = 0; }
  const burn = i.boost ? 24 : i.thrust || i.brake ? 6.5 : 0; r.fuel = clamp(r.fuel + (burn ? -burn : 2.6) * dt, 0, 100); r.shield = Math.min(100, r.shield + (r.safeT > 0 ? 0 : 1.1) * dt);
}
export function hurt(r, n) { if (r.safeT > 0 || r.lost) return false; r.shield = Math.max(0, r.shield - n); r.safeT = 1.1; if (r.shield <= 0) r.lost = true; return true; }
const link = (r, k) => { r.chain = Math.min(8, r.chain + k); r.chainT = 16; r.best = Math.max(r.best, Math.floor(r.chain)); };
export function crystal(r) { const n = 250 * Math.floor(r.chain); r.score += n; r.got++; r.crystals++; r.fuel = Math.min(100, r.fuel + 15); r.shield = Math.min(100, r.shield + 8); link(r, .5); return n; }
/** How good a pass was: the closer to the ground and the sharper the turn, the more it is worth. */
export function sling(r, { low, bend, gain }) { const grade = low < .28 ? 2 : low < .7 ? 1 : 0, n = Math.round((120 + 160 * grade + bend * 90 + Math.max(0, gain) * 5) * Math.floor(r.chain) / 10) * 10; r.score += n; r.slings++; r.fuel = Math.min(100, r.fuel + 28 + grade * 16); link(r, 1); return { n, grade, name: ['Slingshot', 'Close pass', 'Skimmed it'][grade] }; }
export const open = (r, sys) => r.got >= sys.need;
export function next(r) { const quick = Math.max(0, Math.round((240 - r.sysT) * 10)); r.score += 1000 + quick; r.sys++; r.got = 0; r.sysT = 0; r.fuel = 100; r.shield = 100; if (r.sys % 3 === 0) r.ships++; return quick; }
export function respawn(r) { r.ships--; if (r.ships <= 0) return false; r.lost = false; r.fuel = 100; r.shield = 100; r.chain = 1; r.chainT = 0; r.safeT = 3; return true; }

/** Watches one flight past each planet, from the moment it bends the path until it lets go. */
export function createWatch() { const pass = new Map(); return { reset: () => pass.clear(), look(sys, s, t) { let done = null; for (const b of sys.bodies) { if (b.kind === 'star') continue; const p = b.at(t), d = Math.hypot(p[0] - s.x, p[1] - s.z), R = b.kind === 'hole' ? b.r * 5 : b.r, inn = R * 2.7, out = R * 3.0, q = pass.get(b), v = Math.hypot(s.vx, s.vz), a = Math.atan2(s.vz, s.vx); if (!q) { if (d < inn) pass.set(b, { v, low: d, a, turned: 0 }); } else { q.low = Math.min(q.low, d); q.turned += near(q.a, a); q.a = a; if (d > out) { pass.delete(b); if (q.low < R * 2.3 && Math.abs(q.turned) > .5 && v > 45) done = { body: b, low: q.low / R - 1, bend: Math.min(Math.abs(q.turned), 4), gain: v - q.v }; } } } return done; }, inside: b => pass.has(b) }; }
