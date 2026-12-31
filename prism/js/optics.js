// The light itself. Pure arithmetic on a flat plane: no drawing, no page, no clock, so the same board always gives the same answer.
// Whether a puzzle is solved is decided here and nowhere else.
//
// Angles are in steps of 15 degrees. Direction 0 points along +x, and 6 steps (90 degrees) points along +z, towards the player.
export const STEP = Math.PI / 12;
export const ROOM = { x0: -0.9, x1: 10.9, z0: -0.9, z1: 6.9 };   // the walls, in board squares
export const COLOURS = {
  any: null, white: [1, 1, 1], red: [1, 0, 0], green: [0, 1, 0], blue: [0, 0, 1], yellow: [1, 1, 0], cyan: [0, 1, 1], magenta: [1, 0, 1],
};
/** How many turns of 15 degrees bring a piece back to looking and acting the same. */
export const SAME = { source: 24, mirror: 12, splitter: 12, prism: 8, filter: 12 };

// Real glass spreads colours by a degree or so. This glass is stronger, so that red, green and blue leave about 15 degrees apart.
export const BANDS = [{ c: [1, 0, 0], n: 1.4142 }, { c: [0, 1, 0], n: 1.5867 }, { c: [0, 0, 1], n: 1.7321 }];

const MIRROR = 0.46, FILTER = 0.42, SOURCE = 0.3, RECEIVER = 0.32, PRISM = 0.62, SHARD = 0.24, WALL = 0.5;
const FAINT = 0.02, ENOUGH = 0.2, STRAY = 0.1, MAX_HITS = 40, MAX_RAYS = 160, NEAR = 1e-6;

/** Where a piece is. `at` is used while a piece glides between two stands. */
export const placeOf = (piece, state) => state?.at || (piece.spots ? piece.spots[state.s] : [piece.x, piece.z]);
export const start = level => level.pieces.map(p => ({ a: p.a || 0, s: 0 }));
export const prismCorners = (x, z, a, r = PRISM) => [0, 1, 2].map(k => { const t = a * STEP + STEP / 2 + k * Math.PI * 2 / 3; return [x + Math.cos(t) * r, z + Math.sin(t) * r]; });

/** Everything light can meet, as line pieces and circles. */
function shapes(level, state, open) {
  const lines = [], discs = [];
  const line = (i, x1, z1, x2, z2, nx, nz) => lines.push({ i, x1, z1, x2, z2, nx, nz });
  const plate = (i, x, z, a, half) => { const nx = Math.cos(a * STEP), nz = Math.sin(a * STEP); line(i, x - nz * half, z + nx * half, x + nz * half, z - nx * half, nx, nz); };
  level.pieces.forEach((p, i) => {
    const [x, z] = placeOf(p, state[i]);
    if (p.type === 'mirror' || p.type === 'splitter') plate(i, x, z, state[i].a, MIRROR);
    else if (p.type === 'filter') plate(i, x, z, state[i].a, FILTER);
    else if (p.type === 'source') discs.push({ i, x, z, r: SOURCE });
    else if (p.type === 'receiver') discs.push({ i, x, z, r: RECEIVER });
    else if (p.type === 'prism') {
      const c = prismCorners(x, z, state[i].a, p.size);
      c.forEach((q, k) => { const w = c[(k + 1) % 3], mx = (q[0] + w[0]) / 2 - x, mz = (q[1] + w[1]) / 2 - z, l = Math.hypot(mx, mz); line(i, q[0], q[1], w[0], w[1], mx / l, mz / l); });
    } else if (p.type === 'wall' || (p.type === 'gate' && !open.has(p.id))) {
      const w = (p.w || 1) * WALL, h = (p.h || 1) * WALL;
      line(i, x - w, z - h, x + w, z - h, 0, -1); line(i, x + w, z - h, x + w, z + h, 1, 0); line(i, x + w, z + h, x - w, z + h, 0, 1); line(i, x - w, z + h, x - w, z - h, -1, 0);
    }
  });
  return { lines, discs };
}

/** The nearest thing along a ray. */
function nearest(ray, { lines, discs }) {
  const { x, z, dx, dz } = ray; let t = 1e9, hit = null;
  const tx = dx > NEAR ? (ROOM.x1 - x) / dx : dx < -NEAR ? (ROOM.x0 - x) / dx : 1e9, tz = dz > NEAR ? (ROOM.z1 - z) / dz : dz < -NEAR ? (ROOM.z0 - z) / dz : 1e9;
  t = Math.min(tx, tz);
  for (const l of lines) {
    const ex = l.x2 - l.x1, ez = l.z2 - l.z1, det = dx * ez - dz * ex, wx = l.x1 - x, wz = l.z1 - z;
    if (Math.abs(det) < NEAR) {   // edge on: a plate seen exactly from the side stops the light
      if (Math.abs(wx * dz - wz * dx) < 0.01) { const d = Math.min(wx * dx + wz * dz, (l.x2 - x) * dx + (l.z2 - z) * dz); if (d > 1e-4 && d < t) { t = d; hit = { ...l, edge: true }; } }
      continue;
    }
    const d = (wx * ez - wz * ex) / det, u = (wx * dz - wz * dx) / det;
    if (d > 1e-4 && d < t && u >= -1e-9 && u <= 1 + 1e-9) { t = d; hit = l; }
  }
  for (const c of discs) {
    const wx = c.x - x, wz = c.z - z, b = wx * dx + wz * dz, q = b * b - (wx * wx + wz * wz - c.r * c.r);
    if (q < 0) continue; const d = b - Math.sqrt(q);
    if (d > 1e-4 && d < t) { t = d; hit = c; }
  }
  return { t, hit };
}

/** Snell's law. Gives the new direction, or null when the light cannot get out and is thrown back inside. */
export function refract(dx, dz, nx, nz, from, to) {
  let c = -(dx * nx + dz * nz); if (c < 0) { nx = -nx; nz = -nz; c = -c; }
  const k = from / to, s = 1 - k * k * (1 - c * c); if (s < 0) return null;
  const m = k * c - Math.sqrt(s); return [k * dx + m * nx, k * dz + m * nz];
}
export const reflect = (dx, dz, nx, nz) => { const d = 2 * (dx * nx + dz * nz); return [dx - d * nx, dz - d * nz]; };

function pass(level, state, open, bands) {
  const world = shapes(level, state, open), beams = [], energy = {}, met = [], shardAt = level.shard; let shard = false, hits = 0;
  const queue = [];
  level.pieces.forEach((p, i) => {
    if (p.type === 'receiver') energy[p.id] = [0, 0, 0];
    if (p.type !== 'source') return;
    const [x, z] = placeOf(p, state[i]), dx = Math.cos(state[i].a * STEP), dz = Math.sin(state[i].a * STEP);
    queue.push({ x: x + dx * (SOURCE + 0.01), z: z + dz * (SOURCE + 0.01), dx, dz, c: COLOURS[p.colour].slice(), n: 0, hits: 0, far: 0 });
  });
  while (queue.length && beams.length < MAX_RAYS) {
    const r = queue.shift(), { t, hit } = nearest(r, world), x = r.x + r.dx * t, z = r.z + r.dz * t, p = hit && level.pieces[hit.i]; hits++;
    beams.push({ x1: r.x, z1: r.z, x2: x, z2: z, c: r.c, far: r.far, inside: r.n > 0, hit: p ? p.type : 'room' });
    if (shardAt) { const u = Math.max(0, Math.min(t, (shardAt[0] - r.x) * r.dx + (shardAt[1] - r.z) * r.dz)); if (Math.hypot(r.x + r.dx * u - shardAt[0], r.z + r.dz * u - shardAt[1]) < SHARD) shard = true; }
    if (!p) continue;
    if (!met.includes(hit.i)) met.push(hit.i);
    if (p.type === 'receiver') { for (let k = 0; k < 3; k++) energy[p.id][k] += r.c[k]; continue; }
    if (hit.edge || r.hits >= MAX_HITS) continue;
    const go = (d, c, n = 0) => { if (Math.max(...c) > FAINT) queue.push({ x, z, dx: d[0], dz: d[1], c, n, hits: r.hits + 1, far: r.far + t }); };
    if (p.type === 'mirror') go(reflect(r.dx, r.dz, hit.nx, hit.nz), r.c);
    else if (p.type === 'splitter') { const c = r.c.map(v => v / 2); go([r.dx, r.dz], c); go(reflect(r.dx, r.dz, hit.nx, hit.nz), c); }
    else if (p.type === 'filter') { const f = COLOURS[p.colour]; go([r.dx, r.dz], r.c.map((v, k) => v * f[k])); }
    else if (p.type === 'prism') {
      if (r.n) { const out = refract(r.dx, r.dz, hit.nx, hit.nz, r.n, 1); out ? go(out, r.c) : go(reflect(r.dx, r.dz, hit.nx, hit.nz), r.c, r.n); }
      else for (const b of bands) { const c = r.c.map((v, k) => v * b.c[k]); go(refract(r.dx, r.dz, hit.nx, hit.nz, 1, b.n), c, b.n); }
    }
  }
  const lit = {};
  for (const p of level.pieces) if (p.type === 'receiver') lit[p.id] = accepts(p.colour, energy[p.id]);
  return { beams, energy, lit, met, shard, hits };
}

/** A plain receiver takes any light. A coloured one wants its own colour and nothing else mixed in. */
export function accepts(colour, e) {
  const want = COLOURS[colour]; if (!want) return Math.max(...e) >= ENOUGH;
  return want.every((w, k) => w ? e[k] >= ENOUGH : e[k] < STRAY);
}

/** Follows all the light through a board. A lit receiver can open a gate, which lets light further, so this repeats until nothing changes. */
export function trace(level, state, bands = BANDS) {
  const open = new Set(); let out = pass(level, state, open, bands);
  for (;;) {
    const more = level.pieces.filter(p => p.type === 'gate' && !open.has(p.id) && out.lit[p.needs]); if (!more.length) break;
    more.forEach(p => open.add(p.id)); const shard = out.shard; out = pass(level, state, open, bands); out.shard ||= shard;
  }
  out.open = open; out.solved = Object.values(out.lit).length > 0 && Object.values(out.lit).every(Boolean);
  return out;
}
