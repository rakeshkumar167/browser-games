// Tiling noise textures, generated at start: surface detail (2D array) and cloud shape (3D).
import * as THREE from 'three';
import { U } from './lib.js';

let seed = 7; const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const PERM = new Uint8Array(512); { const p = [...Array(256).keys()]; for (let i = 255; i; i--) { const j = rand() * (i + 1) | 0;[p[i], p[j]] = [p[j], p[i]]; } for (let i = 0; i < 512; i++) PERM[i] = p[i & 255]; }
const GX = new Float32Array(256), GY = new Float32Array(256), GZ = new Float32Array(256), RX = new Float32Array(256), RY = new Float32Array(256), RZ = new Float32Array(256);
for (let i = 0; i < 256; i++) { const a = rand() * 6.283, z = rand() * 2 - 1, r = Math.sqrt(1 - z * z); GX[i] = Math.cos(a) * r; GY[i] = Math.sin(a) * r; GZ[i] = z; RX[i] = rand(); RY[i] = rand(); RZ[i] = rand(); }
const fade = t => t * t * t * (t * (t * 6 - 15) + 10), wrap = (i, n) => ((i % n) + n) % n;

function perlin(x, y, z, n) {                                            // repeats every n cells
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), fx = x - i, fy = y - j, fz = z - k, u = fade(fx), v = fade(fy), w = fade(fz);
  const i0 = wrap(i, n), i1 = (i0 + 1) % n, j0 = wrap(j, n), j1 = (j0 + 1) % n, k0 = wrap(k, n), k1 = (k0 + 1) % n;
  const g = (a, b, c, dx, dy, dz) => { const h = PERM[PERM[PERM[a & 255] + (b & 255)] + (c & 255)]; return GX[h] * dx + GY[h] * dy + GZ[h] * dz; };
  const L = (a, b, t) => a + (b - a) * t;
  return L(L(L(g(i0, j0, k0, fx, fy, fz), g(i1, j0, k0, fx - 1, fy, fz), u), L(g(i0, j1, k0, fx, fy - 1, fz), g(i1, j1, k0, fx - 1, fy - 1, fz), u), v),
    L(L(g(i0, j0, k1, fx, fy, fz - 1), g(i1, j0, k1, fx - 1, fy, fz - 1), u), L(g(i0, j1, k1, fx, fy - 1, fz - 1), g(i1, j1, k1, fx - 1, fy - 1, fz - 1), u), v), w);
}
function worley(x, y, z, n, flat) {                                      // distance to the nearest scattered point, 0..~1
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z); let m = 9;
  for (let c = flat ? 0 : -1; c <= (flat ? 0 : 1); c++) for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
    const h = PERM[PERM[PERM[wrap(i + a, n) & 255] + (wrap(j + b, n) & 255)] + (wrap(k + c, n) & 255)];
    const dx = i + a + RX[h] - x, dy = j + b + RY[h] - y, dz = flat ? 0 : k + c + RZ[h] - z; m = Math.min(m, dx * dx + dy * dy + dz * dz);
  }
  return Math.sqrt(m);
}

function detail() {
  const S = 512, data = new Uint8Array(S * S * 4 * 3), h = new Float32Array(S * S);
  const layers = [
    (u, v) => { let s = 0, a = 1, f = 4; for (let o = 0; o < 6; o++) { s += a * (1 - 2.4 * Math.abs(perlin(u * f, v * f, 1.5 + o, f))); a *= .55; f *= 2; } return s + 1.1 * Math.min(.45, worley(u * 9 + .6 * perlin(u * 8, v * 8, 9.5, 8), v * 9, 0, 9, true)) + .5 * Math.min(.4, worley(u * 26, v * 26, 3, 26, true)); },
    (u, v) => { let s = 0, a = 1, f = 4; for (let o = 0; o < 7; o++) { s += a * perlin(u * f, v * f, 20.5 + o, f); a *= .68; f *= 2; } return s; },
    (u, v) => { let s = 0, a = 1, f = 5; for (let o = 0; o < 5; o++) { s += a * (.6 - Math.abs(perlin(u * f + .3 * perlin(u * 4, v * 4, 3.5, 4), v * f * 2, 40.5 + o, f * 2))); a *= .5; f *= 2; } return s; }];
  const steep = [7, 5, 6];
  layers.forEach((fn, l) => {
    let mean = 0, sq = 0; for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const q = fn(x / S, y / S); h[y * S + x] = q; mean += q; sq += q * q; }
    mean /= S * S; const sd = Math.sqrt(sq / S / S - mean * mean) || 1; for (let i = 0; i < S * S; i++) h[i] = Math.min(1, Math.max(0, .5 + (h[i] - mean) / sd * .19));
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const i = y * S + x, o = (l * S * S + i) * 4, dx = h[y * S + (x + S - 1) % S] - h[y * S + (x + 1) % S], dy = h[((y + S - 1) % S) * S + x] - h[((y + 1) % S) * S + x], k = steep[l], L = Math.sqrt(dx * dx * k * k + dy * dy * k * k + 1);
      data[o] = h[i] * 255; data[o + 1] = (dx * k / L * .5 + .5) * 255; data[o + 2] = (dy * k / L * .5 + .5) * 255; data[o + 3] = 255;
    }
  });
  const t = new THREE.DataArrayTexture(data, S, S, 3); Object.assign(t, { format: THREE.RGBAFormat, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, anisotropy: 8, needsUpdate: true });
  return t;
}

function volume() {
  const S = 64, d = new Uint8Array(S * S * S * 4), clip = x => Math.max(0, Math.min(255, x * 255));
  for (let z = 0, i = 0; z < S; z++) for (let y = 0; y < S; y++) for (let x = 0; x < S; x++, i += 4) {
    const u = x / S, v = y / S, w = z / S;
    const p = .5 + .95 * (perlin(u * 4, v * 4, w * 4, 4) + .5 * perlin(u * 8, v * 8, w * 8, 8) + .25 * perlin(u * 16, v * 16, w * 16, 16));
    const w1 = 1 - worley(u * 4, v * 4, w * 4, 4), w2 = 1 - worley(u * 8, v * 8, w * 8, 8), w3 = 1 - worley(u * 16, v * 16, w * 16, 16), puff = w1 * .6 + w2 * .28 + w3 * .12;
    d[i] = clip(puff + (1 - puff) * (p - .35) * .9); d[i + 1] = clip(p); d[i + 2] = clip(w2 * .6 + w3 * .4); d[i + 3] = clip(w3);
  }
  const t = new THREE.Data3DTexture(d, S, S, S); Object.assign(t, { format: THREE.RGBAFormat, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, wrapR: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, needsUpdate: true });
  return t;
}
export function createTextures() { U.uDet.value = detail(); U.uNoise.value = volume(); }
