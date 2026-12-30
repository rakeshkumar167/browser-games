// The dragon's body as a sculpture: smooth-blended distance shapes turned into a mesh at start.
// Rest pose: spine along z, nose at -7.4, tail tip at +9.8, x is right, y is up. Units are metres.
import { clamp, smoothstep } from './height.js';

const len = Math.hypot, mix = (a, b, t) => a + (b - a) * t;
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * .25; };
const ell = (x, y, z, c, r) => { const X = x - c[0], Y = y - c[1], Z = z - c[2], a = len(X / r[0], Y / r[1], Z / r[2]), b = len(X / r[0] ** 2, Y / r[1] ** 2, Z / r[2] ** 2); return b < 1e-6 ? -Math.min(...r) : a * (a - 1) / b; };
const cone = (x, y, z, a, b, r1, r2) => { const X = b[0] - a[0], Y = b[1] - a[1], Z = b[2] - a[2], t = clamp(((x - a[0]) * X + (y - a[1]) * Y + (z - a[2]) * Z) / (X * X + Y * Y + Z * Z), 0, 1); return len(x - a[0] - X * t, y - a[1] - Y * t, z - a[2] - Z * t) - mix(r1, r2, t); };

// z, centre height, half width, height above centre, depth below
const PROFILE = [[-7, .42, .2, .2, .2], [-5.6, .40, .27, .27, .26], [-4.9, .32, .29, .33, .31], [-4.1, .2, .33, .37, .37], [-3.3, .08, .44, .46, .52], [-2.5, 0, .66, .6, .76], [-1.6, -.02, .90, .76, 1.0], [-.6, 0, .88, .72, .92], [.5, .02, .72, .6, .72], [1.6, .05, .70, .6, .6], [2.6, .05, .47, .46, .43], [4, .04, .32, .34, .3], [6, .03, .2, .22, .19], [8, .02, .11, .125, .11], [9.7, .01, .035, .04, .035]];
export function profile(z) {
  z = clamp(z, PROFILE[0][0], PROFILE.at(-1)[0]); let i = 0; while (i < PROFILE.length - 2 && z > PROFILE[i + 1][0]) i++;
  const p1 = PROFILE[i], p2 = PROFILE[i + 1], p0 = PROFILE[i - 1] || p1, p3 = PROFILE[i + 2] || p2, h = p2[0] - p1[0], t = (z - p1[0]) / h, t2 = t * t, t3 = t2 * t;
  return [1, 2, 3, 4].map(k => { const m1 = i ? (p2[k] - p0[k]) / (p2[0] - p0[0]) : 0, m2 = PROFILE[i + 2] ? (p3[k] - p1[k]) / (p3[0] - p1[0]) : 0; return (2 * t3 - 3 * t2 + 1) * p1[k] + (t3 - 2 * t2 + t) * h * m1 + (-2 * t3 + 3 * t2) * p2[k] + (t3 - t2) * h * m2; });
}
const PZ = -7, PN = 900, PD = 16.7 / PN, PT = Array.from({ length: PN + 1 }, (_, i) => profile(PZ + i * PD));
const spine = (x, y, z) => { const [c, a, u, d] = PT[clamp(Math.round((z - PZ) / PD), 0, PN)], b = y > c ? u : d; return Math.max((len(x / a, (y - c) / b) - 1) * Math.min(a, b), z - 9.7); };

// Legs trail behind in flight. Joints for the right side; the left is mirrored.
export const LEGS = [
  { name: 'fore', j: [[.62, -.42, -1.75], [1.02, -1.08, -1.2], [.98, -1.34, -.1], [.94, -1.44, .42]], r: [.33, .2, .125, .11], toe: .42 },
  { name: 'hind', j: [[.50, -.08, 1.5], [.98, -.66, 1.1], [.86, -.86, 2.45], [.80, -.98, 3.15]], r: [.47, .26, .135, .125], toe: .55 }];
export const toes = l => [-1, 0, 1].map(i => { const f = l.j[3]; return [[f[0] + i * .07, f[1], f[2] - .06], [f[0] + i * .17, f[1] - .03, f[2] + l.toe * .6], [f[0] + i * .21, f[1] - .10, f[2] + l.toe]]; });
const TOES = LEGS.map(toes);
function leg(x, y, z, i) {
  const { j, r } = LEGS[i]; let d = cone(x, y, z, j[0], j[1], r[0], r[1]);
  d = smin(d, cone(x, y, z, j[1], j[2], r[1] * .95, r[2]), .12);
  d = smin(d, ell(x, y, z, [mix(j[1][0], j[2][0], .25), mix(j[1][1], j[2][1], .25) - .02, mix(j[1][2], j[2][2], .25)], [r[1] * .95, r[1] * 1.05, r[1] * 2.1]), .1);
  d = smin(d, cone(x, y, z, j[2], j[3], r[2], r[3]), .08);
  for (const t of TOES[i]) { d = smin(d, cone(x, y, z, t[0], t[1], .075, .06), .05); d = smin(d, cone(x, y, z, t[1], t[2], .062, .04), .03); }
  return d;
}
function torso(x, y, z) {
  let d = spine(x, y, z);
  if (z > -3.6 && z < 3.2) {
    d = smin(d, ell(x, y, z, [.62, .46, -1.45], [.42, .36, .92]), .3);              // wing shoulder
    d = smin(d, ell(x, y, z, [.42, -.62, -1.55], [.46, .44, .95]), .25);            // breast muscle
    d = smin(d, ell(x, y, z, [.44, .02, 1.5], [.42, .5, .85]), .3);                 // haunch
    d += .012 * Math.sin(z * 9.5) * smoothstep(.55, .8, x) * smoothstep(-.7, -.2, z) * smoothstep(1.2, .3, z); // ribs
  }
  return d;
}
const body = (x, y, z) => { x = Math.abs(x); let d = torso(x, y, z); if (y < .6 && x > .05 && z > -2.6 && z < 4) d = smin(d, Math.min(z < 1 ? leg(x, y, z, 0) : 9, leg(x, y, z, 1)), .22); return d; };

function skull(x, y, z) {
  x = Math.abs(x); let d = smin(spine(x, y, z), ell(x, y, z, [0, .52, -5.72], [.37, .30, .58]), .2);
  const t = clamp((z + 5.9) / -1.45, 0, 1), w = mix(.29, .185, t), top = mix(.70, .50, t * t), low = .27;     // muzzle
  const cy = (top + low) / 2, h = (top - low) / 2; let q = len(Math.max(x - w + .11, 0), Math.max(Math.abs(y - cy) - h + .1, 0), Math.max(z + 5.8, -7.24 - z, 0)) - .105; d = smin(d, q, .16);
  d = smin(d, ell(x, y, z, [.30, .30, -5.52], [.15, .22, .34]), .12);                                        // jaw muscle
  d = smin(d, cone(x, y, z, [.27, .74, -5.62], [.20, .63, -6.42], .085, .04), .07);                          // brow
  d = smin(d, cone(x, y, z, [.0, .74, -5.9], [0, .56, -7.1], .05, .035), .1);                                // nose ridge
  d = smin(d, cone(x, y, z, [.31, .42, -5.9], [.19, .36, -7.0], .05, .04), .06);                             // lip
  d = smin(d, ell(x, y, z, [.115, .50, -7.1], [.085, .075, .12]), .06);                                      // nostril
  d = -smin(-d, ell(x, y, z, [.16, .53, -7.2], [.045, .035, .08]), .03);
  d = -smin(-d, ell(x, y, z, [.335, .56, -6.12], [.10, .085, .145]), .05);                                   // eye socket
  if (z < -5.35) d = Math.max(d, -smin(9, Math.max(y - .315 - .05 * smoothstep(.1, 0, x), -5.62 - z < 0 ? 1 : -1), .01)); // mouth roof
  return Math.max(d, z + 5.0);
}
function jaw(x, y, z) {
  x = Math.abs(x); const t = clamp((z + 5.5) / -1.62, 0, 1), w = mix(.27, .12, t * t), b = mix(.05, .13, t);
  let d = len(Math.max(x - w + .09, 0), Math.max(Math.abs(y - .215) - .07 + .03 * t, 0), Math.max(z + 5.45, -7.05 - z, 0)) - .085;
  d = smin(d, ell(x, y, z, [.24, .2, -5.55], [.12, .15, .25]), .1); d = smin(d, ell(x, y, z, [0, b, -6.85], [.09, .09, .16]), .08);
  d = Math.max(d, y - .27); d = -smin(-d, cone(x, y, z, [0, .33, -5.6], [0, .31, -6.95], .15, .06), .04);
  return Math.min(d, ell(x, y, z, [0, .205 + .03 * Math.sin((z + 5.4) * 2.2), -6.15], [.085, .04, .62]));    // tongue
}

/** Surface nets: walks a grid, puts one vertex in every cell the surface crosses, joins neighbours. */
function mesh(f, lo, hi, h) {
  const n = [0, 1, 2].map(i => Math.ceil((hi[i] - lo[i]) / h) + 1), [nx, ny, nz] = n, B = 8, v = new Float32Array(nx * ny * nz), id = (x, y, z) => x + nx * (y + ny * z), at = (i, k) => lo[k] + i * h;
  for (let bz = 0; bz < nz; bz += B) for (let by = 0; by < ny; by += B) for (let bx = 0; bx < nx; bx += B) {
    const c = f(at(bx + B / 2, 0), at(by + B / 2, 1), at(bz + B / 2, 2)), far = Math.abs(c) > h * B * 1.25;
    for (let z = bz; z < Math.min(bz + B, nz); z++) for (let y = by; y < Math.min(by + B, ny); y++) for (let x = bx; x < Math.min(bx + B, nx); x++) v[id(x, y, z)] = far ? c : f(at(x, 0), at(y, 1), at(z, 2));
  }
  const cell = new Int32Array(nx * ny * nz).fill(-1), P = [], I = [];
  for (let z = 0; z < nz - 1; z++) for (let y = 0; y < ny - 1; y++) for (let x = 0; x < nx - 1; x++) {
    let sx = 0, sy = 0, sz = 0, c = 0; const q = (i, j, k) => v[id(x + i, y + j, z + k)], a0 = q(0, 0, 0) < 0;
    if (a0 === (q(1, 0, 0) < 0) && a0 === (q(0, 1, 0) < 0) && a0 === (q(1, 1, 0) < 0) && a0 === (q(0, 0, 1) < 0) && a0 === (q(1, 0, 1) < 0) && a0 === (q(0, 1, 1) < 0) && a0 === (q(1, 1, 1) < 0)) continue;
    for (let e = 0; e < 12; e++) { const ax = e >> 2, u = e & 1, w = (e >> 1) & 1, s = ax === 0 ? [0, u, w] : ax === 1 ? [u, 0, w] : [u, w, 0], t = s.slice(); t[ax] = 1; const a = q(...s), b = q(...t); if (a < 0 === b < 0) continue; const k = a / (a - b); sx += s[0] + (t[0] - s[0]) * k; sy += s[1] + (t[1] - s[1]) * k; sz += s[2] + (t[2] - s[2]) * k; c++; }
    cell[id(x, y, z)] = P.length / 3; P.push(at(x + sx / c, 0), at(y + sy / c, 1), at(z + sz / c, 2));
  }
  for (let z = 1; z < nz - 1; z++) for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) {
    const a = v[id(x, y, z)] < 0, face = (b, p) => { if (a === b || p.some(i => i < 0)) return; const [i, j, k, l] = p; a ? I.push(i, j, k, i, k, l) : I.push(i, k, j, i, l, k); };
    face(v[id(x + 1, y, z)] < 0, [cell[id(x, y - 1, z - 1)], cell[id(x, y, z - 1)], cell[id(x, y, z)], cell[id(x, y - 1, z)]]);
    face(v[id(x, y + 1, z)] < 0, [cell[id(x - 1, y, z - 1)], cell[id(x - 1, y, z)], cell[id(x, y, z)], cell[id(x, y, z - 1)]].reverse().reverse());
    face(v[id(x, y, z + 1)] < 0, [cell[id(x - 1, y - 1, z)], cell[id(x, y - 1, z)], cell[id(x, y, z)], cell[id(x - 1, y, z)]]);
  }
  const N = new Float32Array(P.length), A = new Float32Array(P.length / 3), e = h * .5;
  for (let i = 0; i < P.length; i += 3) {
    const [x, y, z] = [P[i], P[i + 1], P[i + 2]], g = [f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)], l = len(...g) || 1; g.forEach((q, k) => N[i + k] = q / l);
    let ao = 1; for (const [r, w] of [[.08, .3], [.25, .4], [.6, .3]]) ao -= w * clamp(1 - f(x + g[0] / l * r, y + g[1] / l * r, z + g[2] / l * r) / r, 0, 1); A[i / 3] = ao;
  }
  return { P, I, N, A };
}

// --- bones ---
export const NECK = [-2.5, -3.15, -3.8, -4.4, -4.95, -5.4], TAIL = [1.9, 2.8, 3.7, 4.5, 5.3, 6.1, 6.9, 7.6, 8.3, 9.0];
export const BONES = [{ name: 'root', at: [0, 0, 0], parent: -1 }];
const bone = (name, at, parent) => BONES.push({ name, at, parent }) - 1;
const neckId = NECK.map((z, i) => bone('neck' + i, [0, profile(z)[0], z], i ? BONES.length - 1 : 0)), HEAD = neckId.at(-1), JAW = bone('jaw', [0, .30, -5.5], HEAD);
const tailId = TAIL.map((z, i) => bone('tail' + i, [0, profile(z)[0], z], i ? BONES.length - 1 : 0));
const legId = LEGS.map(l => [1, -1].map(s => { const a = bone(l.name + 'Thigh' + s, [l.j[0][0] * s, l.j[0][1], l.j[0][2]], 0), b = bone(l.name + 'Shin' + s, [l.j[1][0] * s, l.j[1][1], l.j[1][2]], a); return [a, b, bone(l.name + 'Foot' + s, [l.j[2][0] * s, l.j[2][1], l.j[2][2]], b)]; }));

function spineWeights(z) {
  const chain = (zs, ids, sign) => { let i = 0; while (i < zs.length - 1 && (z - zs[i + 1]) * sign > 0) i++; if (i === 0 && (z - zs[0]) * sign < 0) { const t = smoothstep(.45, 0, Math.abs(z - zs[0])) * .5; return [[0, 1 - t], [ids[0], t]]; } const nx = zs[i + 1] ?? zs[i] + sign, t = (z - zs[i]) / (nx - zs[i]), pv = i ? ids[i - 1] : 0; return t < .5 ? [[pv, .5 - t], [ids[i], .5 + t]] : i + 1 < zs.length ? [[ids[i], 1.5 - t], [ids[i + 1], t - .5]] : [[ids[i], 1]]; };
  if (z < -5.55) return [[HEAD, 1]]; return z < 0 ? chain(NECK, neckId, -1) : chain(TAIL, tailId, 1);
}
function weights(x, y, z) {
  const w = new Map(), add = (i, v) => v > .001 && w.set(i, (w.get(i) || 0) + v), ax = Math.abs(x); let limb = 0;
  if (z > -2.6 && z < 4 && ax > .1) {
    const t = torso(ax, y, z), d = LEGS.map((_, i) => leg(ax, y, z, i)), i = d[0] < d[1] ? 0 : 1; limb = smoothstep(.04, .34, t) * smoothstep(.2, .02, d[i]);
    if (limb > 0) { const { j } = LEGS[i], ids = legId[i][x > 0 ? 0 : 1], q = [0, 1, 2].map(k => { const c = Math.max(0, cone(ax, y, z, j[k], k === 2 ? [j[3][0], j[3][1], j[3][2] + .6] : j[k + 1], 0, 0)); return 1 / (c * c * c * c + 1e-4); }), s = q[0] + q[1] + q[2]; ids.forEach((b, k) => add(b, limb * q[k] / s)); }
  }
  if (limb < 1) spineWeights(z).forEach(([i, v]) => add(i, v * (1 - limb)));
  const l = [...w].sort((a, b) => b[1] - a[1]).slice(0, 4), s = l.reduce((a, b) => a + b[1], 0); return { ids: [0, 1, 2, 3].map(i => l[i]?.[0] ?? 0), ws: [0, 1, 2, 3].map(i => (l[i]?.[1] ?? 0) / s), limb };
}
// Scales keep a constant number around the body, so they shrink towards the nose and tail tip.
const SU = new Float32Array(PN + 1); for (let i = 1; i <= PN; i++) SU[i] = SU[i - 1] + PD / Math.max(.09, (PT[i][1] + PT[i][2]) / 2);
const along = z => SU[clamp(Math.round((z - PZ) / PD), 0, PN)] + Math.min(0, z - PZ) * 4.5;

/** kind: 0 skin, 1 horn and claw, 2 tooth, 3 eye, 4 inside of the mouth */
export function sculptDragon() {
  const G = { position: [], normal: [], skinIndex: [], skinWeight: [], aInfo: [], aMore: [], index: [] };
  const put = (m, kind, fix) => {
    const base = G.position.length / 3; for (let i = 0; i < m.P.length; i += 3) {
      const [x, y, z] = [m.P[i], m.P[i + 1], m.P[i + 2]], w = fix != null ? { ids: [fix, 0, 0, 0], ws: [1, 0, 0, 0], limb: 0 } : weights(x, y, z);
      G.position.push(x, y, z); G.normal.push(m.N[i], m.N[i + 1], m.N[i + 2]); G.skinIndex.push(...w.ids); G.skinWeight.push(...w.ws); G.aInfo.push(along(z), profile(z)[0], typeof kind === 'function' ? kind(x, y, z, m.N[i + 1]) : kind, m.A ? m.A[i / 3] : 1); G.aMore.push(w.limb, m.T ? m.T[i / 3] : 0);
    } for (const i of m.I) G.index.push(base + i);
  };
  put(mesh((x, y, z) => Math.max(body(x, y, z), -5.32 - z), [-1.45, -1.8, -5.5], [1.45, 1.2, 9.9], .046), 0);
  put(mesh(skull, [-.6, .05, -7.5], [.6, 1.1, -4.96], .021), (x, y, z, ny) => z < -5.5 && ny < -.6 && y < .37 && Math.abs(x) < .24 ? 4 : 0);
  put(mesh(jaw, [-.45, -.08, -7.35], [.45, .42, -5.2], .019), (x, y, z, ny) => ny > .25 && y > .1 && Math.abs(x) < .2 && z < -5.45 ? 4 : 0, JAW);

  // Curved, tapering tubes: horns, spines, claws, teeth.
  const tube = (pts, r0, sides = 7, flat = 1, power = 1) => {
    const P = [], N = [], I = [], T = [], n = pts.length; for (let i = 0; i < n; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], t = [0, 1, 2].map(k => b[k] - a[k]), l = len(...t) || 1, d = t.map(q => q / l); let s = Math.abs(d[0]) > .95 ? [0, 1, 0] : [1, 0, 0]; const dt = s[0] * d[0] + s[1] * d[1]; s = s.map((q, k) => q - d[k] * dt); const sl = len(...s); s = s.map(q => q / sl); const u = [d[1] * s[2] - d[2] * s[1], d[2] * s[0] - d[0] * s[2], d[0] * s[1] - d[1] * s[0]], f = i / (n - 1), r = r0 * Math.pow(1 - f, power) + .003;
      for (let j = 0; j < sides; j++) { const q = j / sides * 6.2832, c = Math.cos(q), e = Math.sin(q); for (let k = 0; k < 3; k++) { P.push(pts[i][k] + r * (s[k] * c * flat + u[k] * e)); N.push(s[k] * c / flat + u[k] * e); } T.push(f); }
    } for (let i = 0; i < N.length; i += 3) { const l = len(N[i], N[i + 1], N[i + 2]); N[i] /= l; N[i + 1] /= l; N[i + 2] /= l; }
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < sides; j++) { const a = i * sides + j, b = i * sides + (j + 1) % sides; I.push(a, b, a + sides, b, b + sides, a + sides); } return { P, N, I, T };
  };
  const arc = (a, b, c, n = 9) => Array.from({ length: n }, (_, i) => { const t = i / (n - 1); return [0, 1, 2].map(k => (1 - t) ** 2 * a[k] + 2 * t * (1 - t) * b[k] + t * t * c[k]); });
  for (const s of [1, -1]) {
    const m = p => p.map(q => [q[0] * s, q[1], q[2]]), horn = (a, b, c, r, n, id = HEAD, sides = 9) => { const t = tube(m(arc(a, b, c, n)), r, sides, 1, .8); put(t, 1, id); };
    horn([.19, .70, -5.45], [.34, 1.02, -4.9], [.42, 1.0, -3.75], .115, 16, HEAD, 11); horn([.30, .58, -5.38], [.58, .72, -5.0], [.70, .58, -4.35], .072, 12); horn([.34, .42, -5.36], [.60, .40, -5.08], [.70, .24, -4.68], .055, 9); horn([.33, .26, -5.36], [.52, .16, -5.16], [.58, .0, -4.88], .045, 8);
    horn([.23, .76, -5.85], [.29, .90, -5.72], [.31, .93, -5.5], .036, 6); horn([.20, .12, -5.7], [.27, .02, -5.55], [.29, -.06, -5.35], .035, 6, JAW); horn([.07, .06, -6.88], [.09, -.06, -6.82], [.10, -.12, -6.68], .03, 6, JAW);
    for (let i = 0; i < 11; i++) { const z = -7.12 + i * .125, t = i / 10, x = mix(.115, .262, Math.sqrt(t)), l = i === 1 ? .17 : i % 3 === 0 ? .11 : .075; put(tube(m(arc([x, .335, z], [x + .012, .30 - l * .4, z + .005], [x - .005, .325 - l, z + .035], 5)), .021, 6), 2, HEAD); }
    for (let i = 0; i < 9; i++) { const z = -6.98 + i * .13, t = i / 8, x = mix(.085, .215, Math.sqrt(t)), l = i === 0 ? .14 : .07; put(tube(m(arc([x, .245, z], [x + .01, .27 + l * .4, z], [x, .25 + l, z + .03], 5)), .018, 6), 2, JAW); }
    { const P = [], N = [], I = [], a = 14, b = 10; for (let j = 0; j <= b; j++) for (let i = 0; i <= a; i++) { const u = i / a * 6.2832, v = j / b * Math.PI, n = [Math.sin(v) * Math.cos(u), Math.cos(v), Math.sin(v) * Math.sin(u)]; P.push(.262 * s + n[0] * .085, .56 + n[1] * .078, -6.12 + n[2] * .098); N.push(...n); } for (let j = 0; j < b; j++) for (let i = 0; i < a; i++) { const q = j * (a + 1) + i; I.push(q, q + 1, q + a + 1, q + 1, q + a + 2, q + a + 1); } put({ P, N, I }, 3, HEAD); }
    LEGS.forEach((l, i) => { for (const t of TOES[i]) { const e = t[2], k = l.toe; put(tube(m(arc([e[0], e[1] + .01, e[2] - .03], [e[0] + .01, e[1] + .02, e[2] + k * .25], [e[0], e[1] - .16, e[2] + k * .42], 7)), .045, 7, .8, .8), 1, legId[i][s > 0 ? 0 : 1][2]); } });
    for (const [z, L] of [[8.75, .55], [9.2, .75]]) { const y = profile(z)[0]; put(tube(m(arc([.02, y, z], [.35 * L / .6, y + .02, z + .1], [.45 * L / .6, y, z + L], 8)), .10, 8, 1, .8), 1); } // tail blade
  }
  for (let z = -5.1, i = 0; z < 9.3; i++) { const [c, , up] = profile(z), k = .13 + .20 * smoothstep(-5.2, -2.6, z) * smoothstep(9.5, 1.5, z) + (i % 2) * .035, y = c + up; put(tube(arc([0, y - .06, z], [0, y + k * .75, z + k * .15], [0, y + k * .95, z + k * 1.15], 8), k * .36, 8, .22, .8), 1); z += .11 + k * .62; }
  return G;
}
export { JAW, HEAD, neckId, tailId, legId };
