// Turns the boxes of a chamber into masonry: courses of worn blocks, paving, fluted columns, hanging rock.
import { BufferAttribute, BufferGeometry, Matrix4, Vector3 } from 'three';

export const rng = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
export type Rand = () => number;
const P = new Vector3(), N = new Vector3();

export class Mesher {
  private pos: number[] = []; private nor: number[] = []; private uv: number[] = []; private col: number[] = []; private idx: number[] = [];
  m = new Matrix4();
  get empty(): boolean { return !this.idx.length; }
  get triangles(): number { return this.idx.length / 3; }
  vert(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number, c: number, warm = 0): number {
    P.set(x, y, z).applyMatrix4(this.m); N.set(nx, ny, nz).transformDirection(this.m);
    this.pos.push(P.x, P.y, P.z); this.nor.push(N.x, N.y, N.z); this.uv.push(u, v); this.col.push(c * (1 + warm), c, c * (1 - warm)); return this.pos.length / 3 - 1;
  }
  tri(a: number, b: number, c: number): void { this.idx.push(a, b, c); }
  quad(a: number, b: number, c: number, d: number): void { this.idx.push(a, b, c, a, c, d); }

  /** One dressed stone: 24 vertices, softened edges, slightly out of true. tile: metres one texture covers. */
  stone(cx: number, cy: number, cz: number, w: number, h: number, d: number, r: Rand, o: { bevel?: number; jitter?: number; tone?: number; tile?: number; side?: number } = {}): void {
    const b = Math.min(o.bevel ?? 0.035 + r() * 0.03, w / 3, h / 3, d / 3), j = o.jitter ?? 0.015, tone = (o.tone ?? 1) * (0.8 + r() * 0.36), warm = (r() - 0.5) * 0.09, tile = o.tile ?? 2.6, ou = r() * 7, ov = r() * 7;
    const hx = w / 2, hy = h / 2, hz = d / 2, id: number[][] = [];
    for (let i = 0; i < 8; i++) {
      const sx = i & 1 ? 1 : -1, sy = i & 2 ? 1 : -1, sz = i & 4 ? 1 : -1, x = cx + sx * hx + (r() - 0.5) * j, y = cy + sy * hy + (r() - 0.5) * j, z = cz + sz * hz + (r() - 0.5) * j;
      const k = tone * (sy < 0 ? 0.86 : 1), q = k * (o.side ?? 1);
      id.push([
        this.vert(x, y - sy * b, z - sz * b, sx, 0, 0, ou + z / tile, ov + y / tile, q, warm),
        this.vert(x - sx * b, y, z - sz * b, 0, sy, 0, ou + x / tile, ov + z / tile, k, warm),
        this.vert(x - sx * b, y - sy * b, z, 0, 0, sz, ou + x / tile, ov + y / tile, q, warm),
      ]);
    }
    const f = (a: number, bb: number, c: number, e: number, ax: number, flip: boolean) => (flip ? this.quad(id[a][ax], id[e][ax], id[c][ax], id[bb][ax]) : this.quad(id[a][ax], id[bb][ax], id[c][ax], id[e][ax]));
    f(1, 3, 7, 5, 0, false); f(0, 4, 6, 2, 0, false); f(2, 6, 7, 3, 1, false); f(0, 1, 5, 4, 1, false); f(4, 5, 7, 6, 2, false); f(0, 2, 3, 1, 2, false);
    const e = (a: number, c: number, p: number, q: number, flip: boolean) => (flip ? this.quad(id[a][p], id[a][q], id[c][q], id[c][p]) : this.quad(id[a][p], id[c][p], id[c][q], id[a][q]));
    // along z: x and y faces; along y: x and z faces; along x: y and z faces
    e(3, 7, 0, 1, true); e(2, 6, 0, 1, false); e(1, 5, 0, 1, false); e(0, 4, 0, 1, true);
    e(5, 7, 0, 2, false); e(4, 6, 0, 2, true); e(1, 3, 0, 2, true); e(0, 2, 0, 2, false);
    e(6, 7, 1, 2, true); e(4, 5, 1, 2, false); e(2, 3, 1, 2, false); e(0, 1, 1, 2, true);
    for (let i = 0; i < 8; i++) { const odd = (i & 1) + ((i >> 1) & 1) + ((i >> 2) & 1); if (odd % 2) this.tri(id[i][0], id[i][1], id[i][2]); else this.tri(id[i][0], id[i][2], id[i][1]); }
  }

  private cuts(len: number, want: number, r: Rand, shift: boolean): number[] {
    const n = Math.max(1, Math.round(len / want)), out = [0]; let w = Array.from({ length: n }, () => 0.75 + r() * 0.5); if (shift && n > 1) w = [w[0] * 0.5, ...w.slice(1), w[0] * 0.5];
    const sum = w.reduce((a, b) => a + b, 0); let t = 0; for (const k of w) { t += (k / sum) * len; out.push(t); } return out;
  }
  /** A box of masonry centred on the origin. paved: the top is laid with flags. broken: chance that a stone of the top course is gone. */
  masonry(w: number, h: number, d: number, r: Rand, o: { paved?: boolean; broken?: number; size?: number; tone?: number } = {}): void {
    const k = o.size ?? 1, flag = o.paved && h > 0.45 ? 0.3 : 0, ys: number[] = this.cuts(h - flag, 0.78 * k, r, false); if (flag) ys.push(h);
    const gap = 0.022 * k, tone = o.tone ?? 1;
    for (let c = 0; c < ys.length - 1; c++) {
      const y0 = ys[c], y1 = ys[c + 1], top = c === ys.length - 2, flags = top && o.paved, long = flags ? 1.75 : 1.55 * k, deep = flags ? 1.6 : 1.1 * k;
      const zs = this.cuts(d, d > w ? long : deep, r, c % 2 === 1 && !flags);
      for (let zi = 0; zi < zs.length - 1; zi++) {
        const xs = this.cuts(w, d > w ? deep : long, r, flags ? zi % 2 === 1 : c % 2 === 1);
        for (let xi = 0; xi < xs.length - 1; xi++) {
          const edge = c === 0 || top || zi === 0 || zi === zs.length - 2 || xi === 0 || xi === xs.length - 2; if (!edge) continue;
          if (top && o.broken && r() < o.broken) continue;
          const sink = flags ? r() * 0.02 : 0, proud = flags ? 0 : (r() - 0.5) * 0.035;
          this.stone((xs[xi] + xs[xi + 1]) / 2 - w / 2, (y0 + y1) / 2 - h / 2 - sink / 2, (zs[zi] + zs[zi + 1]) / 2 - d / 2, xs[xi + 1] - xs[xi] - gap + proud, y1 - y0 - gap * 0.6 - sink, zs[zi + 1] - zs[zi] - gap + proud, r, flags ? { tone, bevel: 0.022, side: xi === 0 || zi === 0 || xi === xs.length - 2 || zi === zs.length - 2 ? 0.8 : 0.3 } : { tone });
        }
      }
    }
    if (w > 0.4 && d > 0.4 && h > 0.4) { const cut = o.broken ? ys[ys.length - 1] - ys[ys.length - 2] + 0.02 : 0.09; this.stone(0, -cut / 2 + 0.03, 0, w - 0.12, h - cut - 0.06, d - 0.12, r, { bevel: 0.01, jitter: 0, tone: 0.3 }); }
  }
  /** Great cut slabs, close-jointed, for anything that moves. */
  slab(w: number, h: number, d: number, r: Rand): void {
    const xs = this.cuts(w, 2.7, r, false), ys = this.cuts(h, 2.9, r, false), zs = this.cuts(d, 2.7, r, false);
    for (let a = 0; a < xs.length - 1; a++) for (let b = 0; b < ys.length - 1; b++) for (let c = 0; c < zs.length - 1; c++)
      this.stone((xs[a] + xs[a + 1]) / 2 - w / 2, (ys[b] + ys[b + 1]) / 2 - h / 2, (zs[c] + zs[c + 1]) / 2 - d / 2, xs[a + 1] - xs[a] - 0.012, ys[b + 1] - ys[b] - 0.012, zs[c + 1] - zs[c] - 0.012, r, { bevel: 0.03, jitter: 0.004, tone: 1.05, tile: 3 });
    if (Math.min(w, h, d) > 0.2) this.stone(0, 0, 0, w - 0.08, h - 0.08, d - 0.08, r, { bevel: 0.01, jitter: 0, tone: 0.4 });
  }
  /** Raised metal bands framing every broad face. */
  bands(w: number, h: number, d: number, r: Rand, inset = 0.22, width = 0.085): void {
    const s = (x: number, y: number, z: number, a: number, b: number, c: number) => this.stone(x, y, z, a, b, c, r, { bevel: 0.012, jitter: 0, tone: 1, tile: 1.4 });
    const face = (a: number, b: number, off: number, put: (u: number, v: number, du: number, dv: number, o: number) => void) => { if (Math.min(a, b) < 1.1) return; for (const k of [-1, 1]) for (const q of [-1, 1]) { put(k * (a / 2 - inset), 0, width, b - inset * 2 + width, q * off); put(0, k * (b / 2 - inset), a - inset * 2 + width, width, q * off); } };
    face(w, d, h / 2, (u, v, du, dv, o) => s(u, o, v, du, 0.045, dv)); face(w, h, d / 2, (u, v, du, dv, o) => s(u, v, o, du, dv, 0.045)); face(d, h, w / 2, (u, v, du, dv, o) => s(o, v, u, 0.045, dv, du));
  }
  /** Upright bars with cross pieces. */
  bars(w: number, h: number, d: number, r: Rand): void {
    const n = Math.max(3, Math.round(w / 0.42)); for (let i = 0; i <= n; i++) this.stone(-w / 2 + (w * i) / n, 0, 0, 0.1, h, 0.1, r, { bevel: 0.03, jitter: 0.01, tile: 1.2 });
    for (const y of [-0.42, 0, 0.42]) this.stone(0, h * y, 0, w + 0.1, 0.12, 0.16, r, { bevel: 0.02, jitter: 0, tile: 1.2 });
  }
  /** A fluted column of drums. broken: the top is snapped off at a slant. */
  column(rad: number, h: number, r: Rand, broken: boolean): void {
    const seg = 32, foot = Math.min(0.5, h * 0.2), cap = broken ? 0 : Math.min(0.55, h * 0.2);
    this.stone(0, -h / 2 + foot * 0.25, 0, rad * 2.5, foot * 0.5, rad * 2.5, r, { bevel: 0.022 }); if (cap) this.stone(0, h / 2 - cap * 0.28, 0, rad * 2.6, cap * 0.56, rad * 2.6, r, { bevel: 0.022 });
    const y0 = -h / 2 + foot * 0.5, y1 = h / 2 - cap * 0.56, drums = Math.max(1, Math.round((y1 - y0) / 1.5)), tilt = broken ? 0.25 : 0, ph = r() * 6;
    for (let k = 0; k < drums; k++) {
      const a = y0 + ((y1 - y0) * k) / drums, b = y0 + ((y1 - y0) * (k + 1)) / drums, tone = 0.85 + r() * 0.25, ou = r() * 5, last = k === drums - 1;
      const prof: [number, number][] = [[a, 0.945], [a + 0.035, 1], [b - 0.035, 0.985], [b, 0.945]]; if (k === 0) prof.unshift([a, 1.16], [a + foot * 0.4, 1.1]); if (last && cap) prof.push([b + 0.02, 1.14]);
      let prev: number[] | null = null;
      for (const [y, s] of prof) {
        const ring: number[] = [];
        for (let i = 0; i <= seg; i++) { const t = (i / seg) * Math.PI * 2, fl = 1 - 0.045 * Math.pow(Math.abs(Math.sin(t * 8)), 0.6), q = rad * s * (s > 1.05 ? 1 : fl), lift = last && broken && y > (a + b) / 2 ? Math.sin(t + ph) * tilt * rad * 1.6 - tilt * rad * 1.6 : 0; ring.push(this.vert(Math.cos(t) * q, y + lift, Math.sin(t) * q, Math.cos(t), 0.05, Math.sin(t), ou + (i / seg) * Math.max(1, Math.round(rad * 2.4)), y / 2.6, tone)); }
        if (prev) for (let i = 0; i < seg; i++) this.quad(prev[i], ring[i], ring[i + 1], prev[i + 1]); prev = ring;
      }
      if (last) { const c = this.vert(0, b - (broken ? tilt * rad * 1.6 : 0), 0, 0, 1, 0, 0.5, 0.5, 0.9); const rim: number[] = []; for (let i = 0; i <= seg; i++) { const t = (i / seg) * Math.PI * 2; rim.push(this.vert(Math.cos(t) * rad * 0.95, b + (broken ? Math.sin(t + ph) * tilt * rad * 1.6 - tilt * rad * 1.6 : 0), Math.sin(t) * rad * 0.95, 0, 1, 0, Math.cos(t) * 0.4, Math.sin(t) * 0.4, 0.95)); } for (let i = 0; i < seg; i++) this.tri(c, rim[i + 1], rim[i]); }
    }
  }
  /** The rock a floor stands on, tapering into the mist. Its top is at the origin. */
  root(w: number, d: number, depth: number, r: Rand): void {
    const seg = Math.max(18, Math.min(44, Math.round((w + d) * 1.3))), rows = Math.max(5, Math.min(14, Math.round(depth / 1.3))), ph = [r() * 9, r() * 9, r() * 9, r() * 9], ring = (t: number, k: number) => {
      const c = Math.cos(t), s = Math.sin(t), q = 1 / Math.max(Math.abs(c) / (w / 2), Math.abs(s) / (d / 2)), oval = 1 / Math.hypot(c / (w / 2), s / (d / 2)), base = q + (oval - q) * Math.min(1, k * 2.2);
      const taper = Math.pow(1 - k, 0.72) * (1 - 0.12 * Math.sin(k * 9 + ph[3])), n = Math.sin(t * 3 + ph[0] + k * 4) * 0.12 + Math.sin(t * 7 + ph[1] - k * 9) * 0.09 + Math.sin(t * 13 + ph[2] + k * 17) * 0.05;
      return base * (k < 0.02 ? 0.985 : 1.02) * (taper + n * Math.min(1, k * 6) * (1 - k * 0.7)) + 0.05;
    };
    const lean = [(r() - 0.5) * w * 0.3, (r() - 0.5) * d * 0.3], at = (i: number, j: number): [number, number, number] => { const t = (i / seg) * Math.PI * 2, k = j / rows, q = ring(t, k), drop = k * depth * (1 + 0.1 * Math.sin(t * 5 + ph[1])); return [Math.cos(t) * q + lean[0] * k * k, -drop, Math.sin(t) * q + lean[1] * k * k]; };
    const g: number[][] = [];
    for (let j = 0; j <= rows; j++) { const row: number[] = []; for (let i = 0; i <= seg; i++) {
      const p = at(i % seg, j), a = at((i + 1) % seg, j), b = at((i + seg - 1) % seg, j), c = at(i % seg, Math.min(rows, j + 1)), e = at(i % seg, Math.max(0, j - 1));
      const ux = a[0] - b[0], uy = a[1] - b[1], uz = a[2] - b[2], vx = c[0] - e[0], vy = c[1] - e[1], vz = c[2] - e[2]; let nx = vy * uz - vz * uy, ny = vz * ux - vx * uz, nz = vx * uy - vy * ux; const l = Math.hypot(nx, ny, nz) || 1; nx /= -l; ny /= -l; nz /= -l; if (nx * p[0] + nz * p[2] < 0) { nx = -nx; ny = -ny; nz = -nz; }
      row.push(this.vert(...p, nx, ny, nz, (i / seg) * Math.max(2, Math.round((w + d) / 6)), p[1] / 5.5, 0.95 - 0.25 * (j / rows))); } g.push(row); }
    for (let j = 0; j < rows; j++) for (let i = 0; i < seg; i++) this.quad(g[j][i], g[j][i + 1], g[j + 1][i + 1], g[j + 1][i]);
  }
  /** Any ready-made geometry. */
  add(g: BufferGeometry, tone = 1): void {
    const p = g.getAttribute('position'), n = g.getAttribute('normal'), u = g.getAttribute('uv'), base = this.pos.length / 3;
    for (let i = 0; i < p.count; i++) this.vert(p.getX(i), p.getY(i), p.getZ(i), n.getX(i), n.getY(i), n.getZ(i), u?.getX(i) ?? 0, u?.getY(i) ?? 0, tone);
    if (g.index) for (let i = 0; i < g.index.count; i++) this.idx.push(base + g.index.getX(i)); else for (let i = 0; i < p.count; i++) this.idx.push(base + i);
  }
  build(): BufferGeometry {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.pos), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(this.nor), 3)); g.setAttribute('uv', new BufferAttribute(new Float32Array(this.uv), 2)); g.setAttribute('color', new BufferAttribute(new Float32Array(this.col), 3));
    g.setIndex(this.pos.length / 3 > 65535 ? new BufferAttribute(new Uint32Array(this.idx), 1) : new BufferAttribute(new Uint16Array(this.idx), 1)); g.computeBoundingSphere(); g.computeBoundingBox(); return g;
  }
}
