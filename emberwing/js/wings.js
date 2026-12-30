// Wings, rebuilt every frame from the flight state. Arm and fingers follow the stroke; the skin between
// them is a set of stretched drum membranes: air pressure fills them, tension pulls back, edges flutter.
import * as THREE from 'three';
import { clamp } from './height.js';
import { stroke, upstroke } from './flight.js';

const NU = 9, NV = 15, PANELS = 5, FP = 7, SIDES = 8;
const FINGER = [7.0, 6.5, 5.6, 4.4], FAN = [.10, .47, .88, 1.32];
const V = () => new Float32Array(3), lerp = (a, b, t) => a + (b - a) * t;

export function createWings(boneMat, skinMat) {
  const group = new THREE.Group(), vn = 2 * PANELS * NU * NV, skin = new THREE.BufferGeometry(), sp = new Float32Array(vn * 3), sn = new Float32Array(vn * 3), sv = new Float32Array(vn * 4), I = [];
  for (let s = 0; s < 2; s++) for (let p = 0; p < PANELS; p++) for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) {
    const o = (s * PANELS + p) * NU * NV + j * NU + i; sv.set([i / (NU - 1), j / (NV - 1), p, s], o * 4); if (i < NU - 1 && j < NV - 1) { const a = o, b = o + 1, c = o + NU, d = c + 1; s ? I.push(a, b, c, b, d, c) : I.push(a, c, b, b, c, d); }
  }
  const dyn = (g, n, a, k) => { const q = new THREE.BufferAttribute(a, k); if (k === 3) q.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, q); };
  dyn(skin, 'position', sp, 3); dyn(skin, 'normal', sn, 3); dyn(skin, 'aSkin', sv, 4); skin.setIndex(I);
  const skinMesh = new THREE.Mesh(skin, skinMat); skinMesh.frustumCulled = false; group.add(skinMesh);

  // tubes: humerus, forearm, 4 fingers, thumb claw
  const TUBES = [[8, .34, .20, .10], [8, .21, .15, .05], ...FINGER.map((_, i) => [FP, .115 - i * .008, .024, 0]), [5, .06, .006, 0]], rings = TUBES.reduce((a, t) => a + t[0], 0), bn = 2 * rings * SIDES, bp = new Float32Array(bn * 3), bnn = new Float32Array(bn * 3), bi = new Float32Array(bn * 4), BI = [];
  for (let s = 0, r = 0; s < 2; s++) TUBES.forEach((t, k) => { for (let i = 0; i < t[0]; i++, r++) for (let j = 0; j < SIDES; j++) { const o = r * SIDES + j; bi.set([j / SIDES, i / (t[0] - 1), k, s], o * 4); if (i < t[0] - 1) { const b = r * SIDES + (j + 1) % SIDES, c = o + SIDES, d = b + SIDES; s ? BI.push(o, c, b, b, c, d) : BI.push(o, b, c, b, d, c); } } });
  const bones = new THREE.BufferGeometry(); dyn(bones, 'position', bp, 3); dyn(bones, 'normal', bnn, 3); dyn(bones, 'aSkin', bi, 4); bones.setIndex(BI); const boneMesh = new THREE.Mesh(bones, boneMat); boneMesh.frustumCulled = false; group.add(boneMesh);

  const w = new Float32Array(vn), wv = new Float32Array(vn), tips = [new THREE.Vector3(), new THREE.Vector3()], roots = [new THREE.Vector3(), new THREE.Vector3()];
  const pts = Array.from({ length: TUBES.length }, (_, k) => Array.from({ length: TUBES[k][0] }, V)), edge = Array.from({ length: PANELS }, () => [Array.from({ length: NV }, V), Array.from({ length: NV }, V)]);

  /** Membrane physics, fixed step: tension + damping + air pressure from the current load. */
  function step(s, dt) {
    const load = clamp(s.load, -1.5, 5), V2 = s.speed;
    for (let k = 0; k < 2; k++) for (let p = 0; p < PANELS; p++) {
      const b = (k * PANELS + p) * NU * NV, side = k ? -1 : 1, press = load * [26, 30, 34, 38, 14][p] * (1 - .6 * s.fold), slack = 1 + 1.5 * s.fold;
      for (let j = 1; j < NV; j++) for (let i = 1; i < NU - 1; i++) {
        const o = b + j * NU + i, v = j / (NV - 1), down = j < NV - 1 ? w[o + NU] : w[o - NU] * .4 + w[o] * .6, lap = w[o - 1] + w[o + 1] + w[o - NU] + down - 4 * w[o];
        const flutter = V2 * (.10 + .5 * s.fold) * v * v * v * Math.sin(s.time * (13 + V2 * .14) - v * 7 + p * 2.1 + i * .9 + k) + (s.gust[1]) * 3 * v;
        wv[o] += (lap * 900 / slack - 22 * w[o] - wv[o] * 7 + press + flutter - s.w[2] * side * 16) * dt;
      }
      for (let j = 1; j < NV; j++) for (let i = 1; i < NU - 1; i++) { const o = b + j * NU + i; w[o] = clamp(w[o] + wv[o] * dt, -.75, .85); }
    }
  }

  const dir = (out, az, el, tw) => { const c = Math.cos(az); out[0] = c * Math.cos(el); out[1] = c * Math.sin(el) + Math.sin(az) * tw; out[2] = Math.sin(az); return out; }, D = V();
  function pose(s, k) {
    const side = k ? -1 : 1, F = clamp(s.fold + .26 * upstroke(s), 0, 1), a = [0, 1, 2].map(i => stroke(s, i)), lean = -s.w[2] * side * .06, tw = clamp(-a[2].rate * .075, -.32, .32) + s.w[2] * side * .1 - .02, dih = .06 * s.fold;
    const S = [.72, .55, -1.62], [H, R] = pts, el0 = a[0].angle * .9 + lean + dih, el1 = a[1].angle * .95 + lean, el2 = a[2].angle * .85 + lean;
    const line = (P, from, d, L, bow) => { const n = P.length; for (let i = 0; i < n; i++) { const t = i / (n - 1); for (let q = 0; q < 3; q++) P[i][q] = from[q] + d[q] * L * t; P[i][1] += bow * 4 * t * (1 - t); } return P[n - 1]; };
    const E = line(H, S, dir(D, .32 + .72 * F, el0, tw * .5), 2.35, .05), W = line(R, E, dir(D, -.40 - .85 * F, el1, tw * .5), 3.05, -.05);
    for (let f = 0; f < 4; f++) {
      const P = pts[2 + f]; P[0].set(W); const L = FINGER[f] * .985 / (FP - 1), base = FAN[f] * (1 - .72 * F) + 1.02 * F;
      for (let i = 1; i < FP; i++) { const t = i / (FP - 1); dir(D, base + (.05 + .17 * t) * (1 - F * .6), el2 + (s.flex * .9 - .10) * t * t, tw * (1 + .5 * t)); for (let q = 0; q < 3; q++) P[i][q] = P[i - 1][q] + D[q] * L; }
    }
    const T = pts[6]; T[0].set(W); for (let i = 1; i < 5; i++) { const t = i / 4; T[i][0] = W[0] + .16 * t; T[i][1] = W[1] + .30 * t - .22 * t * t; T[i][2] = W[2] - .62 * t; }
    // edges of each skin panel
    const along = (P, t, o) => { const x = clamp(t, 0, 1) * (P.length - 1), i = Math.min(P.length - 2, x | 0), f = x - i; for (let q = 0; q < 3; q++) o[q] = lerp(P[i][q], P[i + 1][q], f); return o; };
    for (let j = 0; j < NV; j++) { const v = j / (NV - 1); for (let p = 0; p < 3; p++) { along(pts[2 + p], v, edge[p][0][j]); along(pts[3 + p], v, edge[p][1][j]); } along(pts[5], v, edge[3][0][j]); const b = edge[3][1][j]; b[0] = lerp(.70, .42, v); b[1] = lerp(.50, .28, v); b[2] = lerp(-1.45, 3.1, v); }
    const c = V(), A = V(), B = V(), N0 = k * PANELS * NU * NV, put = (o, x, y, z) => { sp[o * 3] = x * side; sp[o * 3 + 1] = y; sp[o * 3 + 2] = z; };
    for (let p = 0; p < PANELS; p++) for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) {
      const u = i / (NU - 1), v = j / (NV - 1), o = N0 + p * NU * NV + j * NU + i; let x, y, z;
      if (p < 4) {
        const vv = v * (1 - [.20, .20, .19, .24][p] * 4 * u * (1 - u) * v); const q = vv * (NV - 1), a0 = Math.min(NV - 2, q | 0), f = q - a0, L = edge[p][0], M = edge[p][1];
        for (let e = 0; e < 3; e++) { A[e] = lerp(L[a0][e], L[a0 + 1][e], f); B[e] = lerp(M[a0][e], M[a0 + 1][e], f); c[e] = lerp(A[e], B[e], u); }
        if (p === 3) { const t = u * 2, K = t < 1 ? along(R, 1 - t, A) : along(H, 2 - t, A), Lx = lerp(W[0], M[0][0], u), Ly = lerp(W[1], M[0][1], u), Lz = lerp(W[2], M[0][2], u), g = (1 - vv) ** 1.5; c[0] += (K[0] - Lx) * g; c[1] += (K[1] - Ly) * g; c[2] += (K[2] - Lz) * g; }
        [x, y, z] = c;
      } else { const t = v, K = t < .5 ? along(H, t * 2, A) : along(R, t * 2 - 1, A), pull = 1 - .24 * 4 * t * (1 - t); const lx = lerp(.55, W[0], t), ly = lerp(.42, W[1], t), lz = lerp(-2.45, W[2] - .02, t); x = lerp(K[0], lerp(K[0], lx, pull), u); y = lerp(K[1], lerp(K[1], ly, pull), u); z = lerp(K[2], lerp(K[2], lz, pull), u); }
      put(o, x, y + w[o] * (p === 4 ? .5 : 1), z);
    }
    for (let p = 0; p < PANELS; p++) for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) {
      const b = N0 + p * NU * NV, at = (I, J) => (b + clamp(J, 0, NV - 1) * NU + clamp(I, 0, NU - 1)) * 3, l = at(i - 1, j), r = at(i + 1, j), u = at(i, j - 1), d = at(i, j + 1), ax = sp[r] - sp[l], ay = sp[r + 1] - sp[l + 1], az = sp[r + 2] - sp[l + 2], bx = sp[d] - sp[u], by = sp[d + 1] - sp[u + 1], bz = sp[d + 2] - sp[u + 2];
      let x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx; const L = Math.hypot(x, y, z) || 1, o = at(i, j), g = y < 0 ? -1 / L : 1 / L; sn[o] = x * g; sn[o + 1] = y * g; sn[o + 2] = z * g;
    }
    let r = k * rings; TUBES.forEach(([n, r0, r1, bulge], t) => {
      const P = pts[t]; for (let i = 0; i < n; i++, r++) {
        const a0 = P[Math.max(0, i - 1)], b0 = P[Math.min(n - 1, i + 1)], dx = b0[0] - a0[0], dy = b0[1] - a0[1], dz = b0[2] - a0[2], l = Math.hypot(dx, dy, dz) || 1, X = dx / l, Y = dy / l, Z = dz / l; let ux = -Y * X, uy = 1 - Y * Y, uz = -Y * Z; const q = Math.hypot(ux, uy, uz) || 1; ux /= q; uy /= q; uz /= q; const vx = Y * uz - Z * uy, vy = Z * ux - X * uz, vz = X * uy - Y * ux, f = i / (n - 1), knot = t > 1 && t < 6 ? .25 * Math.max(0, 1 - Math.abs((f * 3) % 1 - .0) * 5) : 0, rad = (lerp(r0, r1, f) + bulge * Math.sin(Math.PI * Math.min(1, f * 1.25))) * (1 + knot);
        for (let j = 0; j < SIDES; j++) { const c0 = Math.cos(j / SIDES * 6.2832), s0 = Math.sin(j / SIDES * 6.2832), nx = ux * c0 + vx * s0, ny = uy * c0 + vy * s0, nz = uz * c0 + vz * s0, o = (r * SIDES + j) * 3; bp[o] = (P[i][0] + nx * rad) * side; bp[o + 1] = P[i][1] + ny * rad; bp[o + 2] = P[i][2] + nz * rad; bnn[o] = nx * side; bnn[o + 1] = ny; bnn[o + 2] = nz; }
      }
    });
    const tip = pts[2][FP - 1]; tips[k].set(tip[0] * side, tip[1], tip[2]); roots[k].set(pts[2][FP - 2][0] * side, pts[2][FP - 2][1], pts[2][FP - 2][2]);
  }
  function update(s) { pose(s, 0); pose(s, 1); skin.attributes.position.needsUpdate = skin.attributes.normal.needsUpdate = bones.attributes.position.needsUpdate = bones.attributes.normal.needsUpdate = true; }
  return { group, step, update, tips };
}
