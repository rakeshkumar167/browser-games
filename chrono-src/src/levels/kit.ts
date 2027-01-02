// Pieces that several rooms are built from.
import type { Block, Box, Look, MechDef, Part, State } from '../sim/types';
import type { Sim } from '../sim/Sim';

/** A slab whose top is at the height given. */
export const floor = (x: number, z: number, w: number, d: number, top = 0, h = 1, root = 0, look: Look = 'floor'): Block => ({ x, y: top - h / 2, z, w, h, d, look, root });
/** Anything standing on a height. */
export const stand = (look: Look, x: number, z: number, w: number, h: number, d: number, from = 0): Block => ({ x, y: from + h / 2, z, w, h, d, look });
export const box = (x: number, y: number, z: number, w: number, h: number, d: number): Box => ({ x, y, z, w, h, d });
const part = (b: Box, solid = true, r: [number, number, number] = [0, 0, 0]): Part => ({ ...b, solid, rx: r[0], ry: r[1], rz: r[2] });
export const smooth = (k: number): number => { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k); };

/** Four walls round a floor, with a doorway in the far one. */
export function room(w: number, near: number, far: number, h: number, door: { x: number; w: number; h: number; y?: number }): Block[] {
  const t = 1.2, mid = (near + far) / 2, d = near - far, out: Block[] = [floor(0, mid, w, d), stand('wall', -w / 2 - t / 2, mid, t, h, d + t * 2), stand('wall', w / 2 + t / 2, mid, t, h, d + t * 2), stand('wall', 0, near + t / 2, w, h, t)];
  const l = door.x - door.w / 2 + w / 2, r = w / 2 - door.x - door.w / 2, y = door.y ?? 0, z = far - t / 2;
  out.push(stand('wall', -w / 2 + l / 2, z, l, h, t), stand('wall', w / 2 - r / 2, z, r, h, t), stand('wall', door.x, z, door.w, h - y - door.h, t, y + door.h));
  if (y > 0.1) out.push(stand('wall', door.x, z, door.w, y, t));
  // the passage behind the doorway
  out.push(y > 0.1 ? floor(door.x, far - t - 3, door.w + 2, 6, y) : floor(door.x, far - 3.6, door.w + 2, 7.2), stand('dark', door.x - door.w / 2 - 0.5, far - t - 3, 1, door.h + 1, 6, y), stand('dark', door.x + door.w / 2 + 0.5, far - t - 3, 1, door.h + 1, 6, y), stand('dark', door.x, far - t - 3, door.w, 1, 6, y + door.h));
  return out;
}
/** A ceiling with an opening for the light, on heavy ribs. */
export function roof(w: number, near: number, far: number, h: number, hole: { x: number; z: number; w: number; d: number }): Block[] {
  const l = -w / 2, r = w / 2, a = hole.x - hole.w / 2, b = hole.x + hole.w / 2, n = hole.z + hole.d / 2, f = hole.z - hole.d / 2, top = (x0: number, x1: number, z0: number, z1: number): Block => ({ x: (x0 + x1) / 2, y: h + 0.4, z: (z0 + z1) / 2, w: x1 - x0, h: 0.8, d: z1 - z0, look: 'dark' }), rib = (z: number): Block => ({ x: 0, y: h - 0.35, z, w, h: 0.7, d: 0.9, look: 'dark' });
  return [top(l - 1, a, far - 1, near + 1), top(b, r + 1, far - 1, near + 1), top(a, b, n, near + 1), top(a, b, far - 1, f), rib(n + 0.45), rib(f - 0.45), rib((n + near) / 2 + 0.6), rib((f + far) / 2 - 0.4), { x: a - 0.35, y: h - 0.35, z: hole.z, w: 0.7, h: 0.7, d: hole.d, look: 'dark' }, { x: b + 0.35, y: h - 0.35, z: hole.z, w: 0.7, h: 0.7, d: hole.d, look: 'dark' }];
}
/** The way out of a room made with room(). */
export const wayOut = (far: number, door: { x: number; w: number; h: number; y?: number }, open: (s: Sim) => boolean) => ({ box: box(door.x, (door.y ?? 0) + 1, far - 3.4, door.w, 2, 2.4), face: [door.x, (door.y ?? 0) + door.h / 2, far - 4.6, door.w, door.h] as [number, number, number, number, number], open });

/** A portcullis that is open for as long as its condition holds. */
export const portcullis = (id: string, b: Box, open: (s: Sim) => boolean): MechDef => ({
  id, name: 'Gate', look: 'portcullis', temporal: 'none', gate: true, init: () => [0], step: (s, dt, sim) => { s[0] = open(sim) ? Math.min(1, s[0] + dt * 1.6) : Math.max(0, s[0] - dt * 2.4); },
  parts: s => [part({ ...b, y: b.y + smooth(s[0]) * (b.h - 0.15) })],
});
/** A sealed door of two leaves. Its wheel turns, its bolts draw, then it parts. */
export const sealed = (x: number, z: number, w: number, h: number, open: (s: Sim) => boolean): MechDef => ({
  id: 'door', name: 'Sealed door', look: 'door', temporal: 'none', gate: true, init: () => [0], step: (s, dt, sim) => { if (open(sim)) s[0] = Math.min(4.4, s[0] + dt); },
  parts: s => { const k = smooth((s[0] - 2) / 2.4) * (w / 2 - 0.08); return [part(box(x - w / 4 - k, h / 2, z, w / 2, h, 0.5)), part(box(x + w / 4 + k, h / 2, z, w / 2, h, 0.5))]; },
});

/** A stone that hangs level for a moment, drops, and is hauled up again, for ever. */
export const DROP = { level: 0.6, lift: 4.4, whole: 7.4 };
export const dropper = (id: string, b: Box, phase: number): MechDef => ({
  id, name: 'Falling stone', look: 'dropper', temporal: 'both', init: () => [phase, 0, 0],
  step: (s, dt) => { // phase, height, speed
    s[0] += dt; if (s[0] >= DROP.whole) s[0] -= DROP.whole;
    if (s[0] < DROP.level) { s[1] = 0; s[2] = 0; } else if (s[0] < DROP.lift) { s[2] = Math.max(-16, s[2] - 13 * dt); s[1] = Math.max(-15, s[1] + s[2] * dt); if (s[1] === -15) s[2] = 0; } else { const k = (s[0] - DROP.lift) / (DROP.whole - DROP.lift); s[1] = -15 * (1 - k); s[2] = 0; }
  },
  parts: s => [part({ ...b, y: b.y + s[1] }, true, [Math.sin(s[0] * 40) * 0.004 * (s[0] < DROP.level ? 1 : 0), 0, 0])],
});

/** Pieces that stand for a while, then give way one after another. State: clock, then height, speed and turn of each. */
export function crumble(o: { id: string; name: string; look: string; pieces: Box[]; hold: number; gap: number; floor: number; prewarm: number; aim?: Box[]; temporal?: 'both' | 'rewind'; lie?: boolean; extra?: (s: State) => Part[] }): MechDef {
  const n = o.pieces.length;
  return {
    id: o.id, name: o.name, look: o.look, temporal: o.temporal ?? 'rewind', trace: true, prewarm: o.prewarm, rewind: 4, memory: 30, aim: o.aim, init: () => [0, ...o.pieces.flatMap(() => [0, 0, 0])],
    step: (s, dt) => {
      let rest = true;
      for (let i = 0; i < n; i++) { const k = 1 + i * 3; if (s[0] < o.hold + i * o.gap) { rest = false; continue; } if (s[k] <= o.floor) { s[k + 1] = 0; continue; } rest = false; s[k + 1] = Math.max(-18, s[k + 1] - 11 * dt); s[k] = Math.max(o.floor, s[k] + s[k + 1] * dt); s[k + 2] += dt * (i % 2 ? 0.5 : -0.4) * (1 + (i % 3) * 0.3); }
      if (!rest) s[0] += dt;
    },
    parts: s => [...(o.extra?.(s) ?? []), ...o.pieces.map((b, i) => { const y = s[1 + i * 3], r = s[3 + i * 3]; return part({ ...b, y: b.y + y }, y > -0.9 || !!o.lie, [r, 0, r * 0.7]); })],
  };
}
/** Living steps: each stands while its growth is more than half. State: clock, then the growth of each. */
export const vine = (id: string, name: string, pieces: Box[], hold: number, gap: number): MechDef => ({
  id, name, look: 'vine', temporal: 'rewind', trace: true, prewarm: hold + pieces.length * gap + 3, rewind: 4, memory: 30, aim: pieces, init: () => [0, ...pieces.map(() => 1)],
  step: (s, dt) => { let rest = true; pieces.forEach((_, i) => { if (s[0] >= hold + i * gap) s[1 + i] = Math.max(0, s[1 + i] - dt * 0.9); if (s[1 + i] > 0) rest = false; }); if (!rest) s[0] += dt; },
  parts: s => pieces.map((b, i) => part(b, s[1 + i] > 0.5)),
});
