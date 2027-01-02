// One time-reactive mechanism: its state, and a bounded record of every state it has been in.
import type { MechDef, Part, State } from './types';
import type { Sim } from './Sim';

export const DT = 1 / 60;
const same = (a: State, b: State): boolean => { for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false; return true; };

export class Mech {
  state: State;
  parts: Part[];
  /** where the pieces were one tick ago, for carrying the player and for smooth drawing */
  was: Part[];
  /** oldest first; only states that differ from the next are kept, so standing still forgets nothing */
  private past: State[] = [];
  frozen = false;
  rewinding = false;
  private pull = 0; private held = 0;

  constructor(readonly def: MechDef, sim: Sim) {
    this.state = def.init();
    for (let i = 0; i < (def.prewarm ?? 0) * 60; i++) this.live(sim);
    this.was = this.parts = def.parts(this.state);
  }
  get freezable(): boolean { return this.def.temporal === 'both' || this.def.temporal === 'freeze'; }
  get rewindable(): boolean { return this.def.temporal === 'both' || this.def.temporal === 'rewind'; }
  /** 0 to 1: how much past there is to go back into */
  get depth(): number { return this.past.length / this.limit; }
  get snapshots(): number { return this.past.length; }
  private get limit(): number { return Math.round((this.def.memory ?? 24) * 60); }

  private live(sim: Sim): void {
    const before = this.state.slice(); this.def.step(this.state, DT, sim);
    if (!this.rewindable || same(before, this.state)) return;
    this.past.push(before); if (this.past.length > this.limit) this.past.shift();
  }
  /** One tick. Going back starts gently, so a tap is a fine adjustment and a hold is a long way. */
  step(sim: Sim, back: boolean): void {
    this.was = this.parts; this.rewinding = back && this.past.length > 0;
    if (back) {
      this.held += DT; const top = this.def.rewind ?? 3, rate = Math.min(top, 0.5 + Math.max(0, this.held - 0.35) * 2.2); this.pull += rate;
      while (this.pull >= 1 && this.past.length) { this.state = this.past.pop()!; this.pull--; } if (!this.past.length) this.pull = 0;
    } else { this.held = this.pull = 0; if (!this.frozen) this.live(sim); }
    this.parts = this.def.parts(this.state);
  }
}
