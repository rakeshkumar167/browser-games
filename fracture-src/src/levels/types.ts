// The chamber format. Chambers are plain data: no Three.js, no Rapier.
export type V3 = [number, number, number];
export type Dir = 'down' | 'up' | 'left' | 'right';
export type Look = 'floor' | 'wall' | 'slab' | 'column' | 'rock' | 'trim' | 'handholds' | 'hidden' | 'dark';

/** A solid box. p is its centre, s its full size, r its turn in degrees about x, y, z. */
export interface Block {
  p: V3; s: V3; r?: V3; look: Look;
  /** id of the structure this block is fixed to; without it the block never moves */
  on?: string;
  climb?: boolean;
  /** drawn but not solid */
  ghost?: boolean;
  /** a tapering mass of rock hangs below a floor, this deep */
  root?: number;
}

/** Something that turns 90 degrees at a time when the player asks. */
export interface Rotator { kind: 'rotator'; id: string; pivot: V3; axis: 'x' | 'y' | 'z'; turn?: 1 | -1; start?: number; range?: number; name: string }
/** Something that slides between two places while its condition holds. */
export interface Mover {
  kind: 'mover'; id: string; to: V3; turn?: V3; pivot?: V3; time: number; when: string[];
  /** once opened it stays open */
  latch?: boolean;
  /** travels back and forth, waiting this long at each end */
  loop?: number;
  door?: boolean;
}
export interface Switch { kind: 'switch'; id: string; p: V3; yaw?: number; name: string }
/** A pressure plate, held down by the player or a sphere. n is the way its face points. */
export interface Plate { kind: 'plate'; id: string; p: V3; n?: Dir; size?: number; latch?: boolean }
/** Takes a pulse. Lenses that share a group must be hit in order. */
export interface Lens { kind: 'lens'; id: string; p: V3; n: V3; group?: string; order?: number; on?: string }
/** Reflects a pulse. aim: n is worked out so a pulse from `from` leaves towards `to`. */
export interface Mirror { kind: 'mirror'; id: string; p: V3; n?: V3; from?: V3; to?: V3; on?: string; size?: number }
export interface Ball { kind: 'ball'; id: string; p: V3; r: number }
export type Device = Rotator | Mover | Switch | Plate | Lens | Mirror | Ball;

export interface Zone { p: V3; s: V3 }
export interface GravityZone extends Zone { dir: Dir }
export interface Checkpoint extends Zone { at: V3; yaw: number; dir?: Dir }
export interface Hint extends Zone { text: string; until?: string }

export interface LevelDef {
  id: string; name: string; line: string;
  spawn: V3; yaw: number;
  gravity: Dir[]; pulse: boolean;
  bounds: Zone;
  blocks: Block[]; devices: Device[];
  checkpoints: Checkpoint[]; hints: Hint[];
  artefact: V3; secret?: Zone;
  exit: Zone; exitNeeds: string[];
  gravityZones?: GravityZone[];
  /** the Reality Break starts when all of these are active */
  breakWhen?: string[];
  target: { time: number; moves: number };
  /** where the sun stands: degrees round, degrees up */
  sun: [number, number];
  indoor?: boolean;
  lamps?: V3[];
}
