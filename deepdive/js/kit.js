// Tools to sculpt with: gather painted shapes into one mesh, loft hulls and bodies, and touch any of it with a sphere.
import * as THREE from 'three';
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const E = new THREE.Euler(), Q = new THREE.Quaternion();
export const M = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => new THREE.Matrix4().compose(V(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)).clone(), V(sx, sy, sz));

export class Kit {
  constructor() { this.parts = []; this.stack = [new THREE.Matrix4()]; }
  /** Everything added inside f stands in the frame m. */
  in(m, f) { this.stack.push(this.stack.at(-1).clone().multiply(m)); f(this); this.stack.pop(); return this; }
  add(geo, m, rgb, em = 0) { const g = geo.index ? geo.toNonIndexed() : geo.clone(), w = this.stack.at(-1).clone().multiply(m || new THREE.Matrix4()); g.applyMatrix4(w); this.parts.push([g, rgb, em]); return this; }
  build(flat = false) {
    let n = 0; for (const [g] of this.parts) n += g.attributes.position.count; const P = new Float32Array(n * 3), N = new Float32Array(n * 3), C = new Float32Array(n * 4); let o = 0;
    for (const [g, rgb, em] of this.parts) { if (flat || !g.attributes.normal) g.computeVertexNormals(); const a = g.attributes, k = a.position.count; P.set(a.position.array, o * 3); N.set(a.normal.array, o * 3); for (let i = 0; i < k; i++) { const c = a.paint; for (let j = 0; j < 3; j++) C[(o + i) * 4 + j] = rgb[j] * (c ? c.array[i * 3 + j] : 1); C[(o + i) * 4 + 3] = em; } o += k; g.dispose(); }
    const r = new THREE.BufferGeometry(); r.setAttribute('position', new THREE.BufferAttribute(P, 3)); r.setAttribute('normal', new THREE.BufferAttribute(N, 3)); r.setAttribute('color', new THREE.BufferAttribute(C, 4)); this.parts = []; return share(r);
  }
}
/** Corners that are alike are stored once, so the graphics card works them out once. */
function share(g) {
  const P = g.attributes.position.array, N = g.attributes.normal.array, C = g.attributes.color.array, n = P.length / 3, map = new Map(), I = new Uint32Array(n), p = [], m = [], c = []; let k = 0;
  for (let i = 0; i < n; i++) { const a = i * 3, b = i * 4, key = `${Math.round(P[a] * 500)},${Math.round(P[a + 1] * 500)},${Math.round(P[a + 2] * 500)},${Math.round(N[a] * 12)},${Math.round(N[a + 1] * 12)},${Math.round(N[a + 2] * 12)},${Math.round(C[b] * 200)},${Math.round(C[b + 1] * 200)},${Math.round(C[b + 3] * 100)}`; let j = map.get(key); if (j === undefined) { map.set(key, j = k++); p.push(P[a], P[a + 1], P[a + 2]); m.push(N[a], N[a + 1], N[a + 2]); c.push(C[b], C[b + 1], C[b + 2], C[b + 3]); } I[i] = j; }
  const r = new THREE.BufferGeometry(); r.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); r.setAttribute('normal', new THREE.Float32BufferAttribute(m, 3)); r.setAttribute('color', new THREE.Float32BufferAttribute(c, 4)); r.setIndex(new THREE.BufferAttribute(I, 1)); return r;
}
/** The same shape with fewer triangles, for far away: corners in one small box become one. */
export function coarse(g, cells) {
  g.computeBoundingBox(); const s = g.boundingBox.getSize(V()), q = Math.max(s.x, s.y, s.z) / cells, P = g.attributes.position.array, N = g.attributes.normal.array, C = g.attributes.color.array, map = new Map(), to = [], p = [], m = [], c = [], w = [];
  for (let i = 0; i < P.length / 3; i++) { const key = Math.round(P[i * 3] / q) + ',' + Math.round(P[i * 3 + 1] / q) + ',' + Math.round(P[i * 3 + 2] / q); let j = map.get(key); if (j === undefined) { map.set(key, j = w.length); w.push(0); p.push(0, 0, 0); m.push(0, 0, 0); c.push(0, 0, 0, 0); } to.push(j); w[j]++; for (let e = 0; e < 3; e++) { p[j * 3 + e] += P[i * 3 + e]; m[j * 3 + e] += N[i * 3 + e]; } for (let e = 0; e < 4; e++) c[j * 4 + e] += C[i * 4 + e]; }
  w.forEach((n, j) => { let l = Math.hypot(m[j * 3], m[j * 3 + 1], m[j * 3 + 2]); if (l < 1e-3) { m[j * 3 + 1] = l = 1; } for (let e = 0; e < 3; e++) { p[j * 3 + e] /= n; m[j * 3 + e] /= l; } for (let e = 0; e < 4; e++) c[j * 4 + e] /= n; });
  const I = [], seen = new Set(), X = g.index.array; for (let i = 0; i < X.length; i += 3) { const a = to[X[i]], b = to[X[i + 1]], d = to[X[i + 2]], k = [a, b, d].sort((x, y) => x - y).join(); if (a === b || b === d || a === d || seen.has(k)) continue; seen.add(k); I.push(a, b, d); }
  const r = new THREE.BufferGeometry(); r.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); r.setAttribute('normal', new THREE.Float32BufferAttribute(m, 3)); r.setAttribute('color', new THREE.Float32BufferAttribute(c, 4)); r.setIndex(I); return r;
}
/** Skin between rings of points. f(u, v) -> [x, y, z], u along, v around. hole(u, v) leaves a patch out. */
export function skin(nu, nv, f, hole) {
  const P = [], I = []; for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) P.push(...f(i / nu, j / nv));
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { if (hole?.((i + .5) / nu, (j + .5) / nv, i, j)) continue; const a = i * (nv + 1) + j, b = a + nv + 1; I.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
}
/** A body along z from sections [z, half width, half height, lift]. */
export function loft(S, seg = 14, per = 4) {
  const n = (S.length - 1) * per, at = u => { const x = u * (S.length - 1), i = Math.min(S.length - 2, Math.floor(x)), t = x - i, p = S[Math.max(0, i - 1)], a = S[i], b = S[i + 1], q = S[Math.min(S.length - 1, i + 2)]; return a.map((_, k) => { const m = (b[k] - p[k]) / 2, w = (q[k] - a[k]) / 2, t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * a[k] + (t3 - 2 * t2 + t) * m + (-2 * t3 + 3 * t2) * b[k] + (t3 - t2) * w; }); };
  return skin(n, seg, (u, v) => { const [z, w, h, y] = at(u), a = v * Math.PI * 2; return [-Math.sin(a) * Math.max(w, .002), y + Math.cos(a) * Math.max(h, .002), z]; });
}
/** A thin two-sided fin from an outline of [x, y] in the plane z = 0. */
export function fin(pts, thick = .1) { const s = new THREE.Shape(pts.map(p => new THREE.Vector2(...p))); const g = new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: true, bevelThickness: thick * .6, bevelSize: thick * .6, bevelSegments: 1, curveSegments: 6 }); g.translate(0, 0, -thick / 2); g.deleteAttribute('uv'); return g; }
export function boulder(r, det, rnd, rough = .35) { const g = new THREE.IcosahedronGeometry(r, det), p = g.attributes.position, a = [rnd() * 9, rnd() * 9, rnd() * 9], v = V(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const d = v.clone().divideScalar(r), k = 1 + rough * (Math.sin(d.x * 2.6 + a[0]) * Math.cos(d.y * 3.1 + a[1]) + .5 * Math.sin(d.z * 5.3 + a[2] + d.x * 3)); v.multiplyScalar(k); p.setXYZ(i, v.x, v.y, v.z); } g.computeVertexNormals(); return g; }

/** Triangles sorted into boxes, so a sphere can ask which walls it touches. */
export class Walls {
  constructor(cell = 7) { this.c = cell; this.map = new Map(); this.t = []; }
  add(geo) {
    const p = geo.attributes.position.array, X = geo.index.array, c = this.c;
    for (let i = 0; i < X.length; i += 3) { const k = this.t.length, q = [0, 1, 2].flatMap(j => [p[X[i + j] * 3], p[X[i + j] * 3 + 1], p[X[i + j] * 3 + 2]]); this.t.push(q); const lo = [0, 1, 2].map(j => Math.floor((Math.min(q[j], q[j + 3], q[j + 6]) - .1) / c)), hi = [0, 1, 2].map(j => Math.floor((Math.max(q[j], q[j + 3], q[j + 6]) + .1) / c)); if ((hi[0] - lo[0] + 1) * (hi[1] - lo[1] + 1) * (hi[2] - lo[2] + 1) > 4000) continue;
      for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) { const h = x * 73856093 ^ y * 19349663 ^ z * 83492791; let a = this.map.get(h); if (!a) this.map.set(h, a = []); a.push(k); } }
  }
  /** Moves pos out of the walls. Returns the direction of the hardest push, or null. */
  push(pos, r) {
    const c = this.c, seen = new Set(); let out = null, deep = 0; const a = V(), b = V(), d = V(), q = V(), T = new THREE.Triangle();
    for (let x = Math.floor((pos.x - r) / c); x <= Math.floor((pos.x + r) / c); x++) for (let y = Math.floor((pos.y - r) / c); y <= Math.floor((pos.y + r) / c); y++) for (let z = Math.floor((pos.z - r) / c); z <= Math.floor((pos.z + r) / c); z++) {
      const l = this.map.get(x * 73856093 ^ y * 19349663 ^ z * 83492791); if (!l) continue;
      for (const k of l) { if (seen.has(k)) continue; seen.add(k); const t = this.t[k]; T.set(a.fromArray(t, 0), b.fromArray(t, 3), d.fromArray(t, 6)); T.closestPointToPoint(pos, q); const e = q.distanceTo(pos); if (e < r && e > 1e-4) { const n = pos.clone().sub(q).divideScalar(e); pos.addScaledVector(n, r - e); if (r - e > deep) { deep = r - e; out = n; } } }
    }
    return out;
  }
}
