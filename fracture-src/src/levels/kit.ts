// Building helpers for chambers. Lengths are metres. North is -z.
import type { Block, Device, Look, V3 } from './types';

export interface Opt { on?: string; look?: Look; h?: number; root?: number; climb?: boolean; ghost?: boolean; r?: V3 }

export class Kit {
  readonly blocks: Block[] = [];
  readonly devices: Device[] = [];
  /** any box: centre and size */
  box(p: V3, s: V3, look: Look, o: Opt = {}): this { const { h: _h, look: _l, ...rest } = o; this.blocks.push({ p, s, look, ...rest }); return this; }
  /** a floor whose top is at y */
  floor(x: number, y: number, z: number, w: number, d: number, o: Opt = {}): this { const h = o.h ?? 1; return this.box([x, y - h / 2, z], [w, h, d], o.look ?? 'floor', o); }
  /** a wall standing on y */
  wall(x: number, y: number, z: number, w: number, h: number, d: number, o: Opt = {}): this { return this.box([x, y + h / 2, z], [w, h, d], o.look ?? 'wall', o); }
  column(x: number, y: number, z: number, r: number, h: number, o: Opt = {}): this { return this.box([x, y + h / 2, z], [r * 2, h, r * 2], 'column', o); }
  /** steps rising towards -z from (z, y) */
  steps(x: number, y: number, z: number, w: number, n: number, rise = 0.3, run = 0.5): this {
    for (let i = 0; i < n; i++) { const h = rise * (i + 1); this.box([x, y + h - (h + 1) / 2, z - run * (i + 0.5)], [w, h + 1, run], 'floor'); }
    return this;
  }
  add(...d: Device[]): this { this.devices.push(...d); return this; }

  /** A wall across x with a doorway and two stone leaves that slide into it. */
  gate(id: string, x: number, y: number, z: number, o: { w: number; h: number; ow?: number; oh?: number; up?: number; when: string[]; latch?: boolean; bottom?: number }): this {
    const ow = o.ow ?? 3.2, oh = o.oh ?? 4.4, up = o.up ?? 0, side = (o.w - ow) / 2, low = o.bottom ?? y;
    for (const s of [-1, 1]) this.box([x + s * (ow + side) / 2, (low + y + o.h) / 2, z], [side, y + o.h - low, 1.2], 'wall');
    if (o.h - up - oh > 0.05) this.wall(x, y + up + oh, z, ow, o.h - up - oh, 1.2);
    if (y + up - low > 0.05) this.box([x, (low + y + up) / 2, z], [ow, y + up - low, 1.2], 'wall');
    for (const s of [-1, 1]) {
      const m = `${id}${s < 0 ? 'a' : 'b'}`;
      this.add({ kind: 'mover', id: m, to: [s * (ow / 2 - 0.12), 0, 0], time: 1.8, when: o.when, latch: o.latch, door: true });
      this.box([x + s * ow / 4, y + up + oh / 2, z], [ow / 2, oh, 0.6], 'slab', { on: m });
    }
    return this;
  }
  /** A lens on a stone post. */
  lens(id: string, p: V3, n: V3, o: { group?: string; order?: number; on?: string; post?: number } = {}): this {
    const { post, ...rest } = o;
    this.add({ kind: 'lens', id, p, n, ...rest });
    if (post !== undefined) { const h = p[1] - 0.75 - post; this.box([p[0], post + h / 2, p[2]], [1.1, h, 1.1], 'wall'); }
    return this;
  }
}
/** Four edges of an exit platform are the same everywhere: an arch the light comes through. */
export function arch(k: Kit, x: number, y: number, z: number, w = 4, h = 5.5): void {
  for (const s of [-1, 1]) k.box([x + s * (w / 2 + 0.6), y + h / 2, z], [1.2, h, 1.6], 'wall');
  k.box([x, y + h + 0.6, z], [w + 3.4, 1.2, 1.8], 'slab');
}
