// Recorded tunes: one for the title and one for each kind of place. Credited in CREDITS.md, prepared by tests/audio/build.py.
import type { Mood } from '../sim/types';

export type Tune = 'title' | Mood['sound'];
/** Each file is the tune once through and then its first second again, so looping from LEAD to the end is seamless whatever silence the decoder adds at the front. */
const LEAD = 1, LOUD = 0.95, FADE = 1.6;
interface Voice { tune: Tune; gain: GainNode; src: AudioBufferSourceNode | null; dead: boolean }

export class Music {
  private voice: Voice | null = null; private wanted: Tune | null = null; private level = 0; private readonly kept = new Map<Tune, Promise<AudioBuffer | null>>();
  constructor(private readonly ctx: AudioContext, private readonly out: AudioNode) {}
  /** what is sounding, for the tests */
  get playing(): Tune | null { return this.voice?.src ? this.voice.tune : null; }
  /** Say as often as you like what should be playing, and how loud, from 0 to 1. */
  set(tune: Tune | null, level: number): void { if (tune === this.wanted && level === this.level) return; this.wanted = tune; this.level = level; this.apply(); }
  private load(t: Tune): Promise<AudioBuffer | null> {
    let b = this.kept.get(t); if (!b) { b = fetch(`./music/${t}.m4a`).then(r => { if (!r.ok) throw new Error(String(r.status)); return r.arrayBuffer(); }).then(d => this.ctx.decodeAudioData(d)).catch(e => { console.warn('no music', t, e); this.kept.delete(t); return null; }); }
    this.kept.delete(t); this.kept.set(t, b); while (this.kept.size > 1) this.kept.delete(this.kept.keys().next().value!); return b; // a decoded tune is large, so only one is kept; the file itself is in the browser's cache
  }
  private apply(): void {
    const c = this.ctx, old = this.voice; if (old && old.tune !== this.wanted) { this.voice = null; old.dead = true; old.gain.gain.setTargetAtTime(0, c.currentTime, FADE / 4); setTimeout(() => { old.src?.stop(); old.gain.disconnect(); }, FADE * 2000); }
    if (!this.voice && this.wanted && this.level > 0) { // nothing is fetched while the music is off
      const v: Voice = this.voice = { tune: this.wanted, gain: c.createGain(), src: null, dead: false }; v.gain.gain.value = 0; v.gain.connect(this.out);
      void this.load(v.tune).then(b => { if (v.dead) return; if (!b) { if (this.voice === v) this.voice = null; return; } v.src = c.createBufferSource(); v.src.buffer = b; v.src.loop = true; v.src.loopStart = LEAD; v.src.loopEnd = b.duration; v.src.connect(v.gain); v.src.start(); v.gain.gain.cancelScheduledValues(c.currentTime); v.gain.gain.setTargetAtTime(this.level * LOUD, c.currentTime, FADE / 3); });
    } else this.voice?.gain.gain.setTargetAtTime(this.level * LOUD, c.currentTime, FADE / 4);
  }
}
