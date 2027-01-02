// What a room is made of. Nothing in src/sim or src/levels knows about graphics.
import type { Sim } from './Sim';

export type V3 = [number, number, number];
/** An upright box: centre and size, metres. */
export interface Box { x: number; y: number; z: number; w: number; h: number; d: number }
/** One moving piece of a mechanism. Only solid pieces can be stood on or block the way. */
export interface Part extends Box { rx?: number; ry?: number; rz?: number; solid: boolean; hidden?: boolean }

export type Look = 'floor' | 'wall' | 'dark' | 'bridge' | 'column' | 'stump' | 'beam' | 'hidden';
export interface Block extends Box { look: Look; root?: number }

/** What time powers may do to a mechanism. 'none' is machinery that only follows the others. */
export type Temporal = 'both' | 'freeze' | 'rewind' | 'none';
/** Everything a mechanism is lives in one list of numbers, so a snapshot of it is complete. */
export type State = number[];

export interface MechDef {
  id: string;
  name: string;
  look: string;
  temporal: Temporal;
  init: () => State;
  step: (s: State, dt: number, sim: Sim) => void;
  /** always the same number of pieces, in the same order */
  parts: (s: State) => Part[];
  /** what the player can point at */
  aim?: Box[];
  /** seconds run before the player arrives, so there is a past to go back to */
  prewarm?: number;
  /** fastest rewind, as a multiple of normal time */
  rewind?: number;
  /** seconds of past that are kept */
  memory?: number;
  /** show a faint image of its first state */
  trace?: boolean;
  /** an echo stops at this until it opens */
  gate?: boolean;
}

export interface PlateDef { id: string; x: number; y: number; z: number; r: number }
export interface LeverDef { id: string; x: number; y: number; z: number; yaw: number; name: string; ready: (sim: Sim) => boolean; pull: (sim: Sim) => void; refuse: string; /** it has done its work and is not offered again */ spent?: (sim: Sim) => boolean }
export type Power = 'freeze' | 'rewind' | 'echo';

export type Decor =
  | { k: 'arch'; x: number; y: number; z: number; w: number; h: number; d: number; yaw?: number }
  | { k: 'fire'; x: number; y: number; z: number; stand?: boolean }
  | { k: 'shaft'; x: number; y: number; z: number; r: number; len: number; tilt?: number; yaw?: number; warm?: number }
  | { k: 'wheel'; x: number; y: number; z: number; r: number; speed: number; yaw?: number; teeth?: number; tilt?: number; back?: boolean }
  | { k: 'ivy'; x: number; y: number; z: number; w: number; len: number; yaw: number; dead?: boolean }
  | { k: 'fern'; x: number; y: number; z: number; r: number; n: number }
  | { k: 'rubble'; x: number; y: number; z: number; r: number; n: number }
  | { k: 'towers'; n: number; near: number; far: number }
  | { k: 'banner'; x: number; y: number; z: number; yaw: number }
  | { k: 'floats'; n: number; near: number; far: number }
  | { k: 'water'; x: number; y: number; z: number; w: number; d: number }
  | { k: 'inlay'; x: number; y: number; z: number; r: number }
  | { k: 'lamp'; x: number; y: number; z: number; when: (sim: Sim) => number };

export interface Mood {
  sun: [azimuth: number, height: number]; sunCol: number; sunPow: number;
  sky: number; ground: number; fill: number;
  mist: number; mistY: number; mistK: number;
  /** how much of the sky shows through the mist */
  open: number; fire: number;
  sound: 'chasm' | 'garden' | 'hall' | 'works' | 'water' | 'void';
}

export interface LevelDef {
  id: string; name: string; rank: string; line: string;
  powers: Power[]; echoes?: number; record?: number;
  start: { at: V3; yaw: number };
  checks?: { box: Box; at: V3; yaw: number }[];
  killY: number;
  /** 0 to 1: how far the room is in its past, for the light */
  past?: (sim: Sim) => number;
  blocks: Block[]; mechs: MechDef[]; plates?: PlateDef[]; levers?: LeverDef[]; decor: Decor[]; mood: Mood;
  exit: { box: Box; face: [x: number, y: number, z: number, w: number, h: number]; open: (sim: Sim) => boolean };
  /** room rules that are not one mechanism's business */
  rules?: (sim: Sim) => void;
  /** said once, when its moment comes */
  says?: { id: string; when: (sim: Sim) => boolean; text: string }[];
  hints: [string, string, string];
}
