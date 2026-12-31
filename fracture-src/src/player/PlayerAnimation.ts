// Blends the explorer's clips from what the body is doing.
import * as THREE from 'three';
import { weather } from '../rendering/Materials';
import { R, type PlayerController } from './PlayerController';

type Clip = 'idle' | 'walk' | 'jog' | 'sprint' | 'jump' | 'fall' | 'land' | 'crouch' | 'creep' | 'use' | 'pulse' | 'push' | 'slide' | 'mantle' | 'hang' | 'climb';
const ONCE: Clip[] = ['jump', 'land', 'use', 'pulse', 'mantle'];
/** ground each cycle covers at its own pace, metres a second */
const PACE: Partial<Record<Clip, number>> = { walk: 1.7, jog: 4.3, sprint: 6.6, creep: 1.3 };

export class PlayerAnimation {
  readonly root = new THREE.Group();
  readonly core: THREE.MeshStandardMaterial;
  /** true once as each foot lands */
  step = false;
  private readonly mixer: THREE.AnimationMixer; private readonly acts = new Map<Clip, THREE.AnimationAction>(); private readonly w = new Map<Clip, number>();
  private readonly frame = new THREE.Quaternion(); private one: { c: Clip; t: number } | null = null; private phase = 0; private landT = 0; private fresh = true; private climbT = 0;

  constructor(gltf: { scene: THREE.Group; animations: THREE.AnimationClip[] }) {
    const m = gltf.scene; let core: THREE.MeshStandardMaterial | null = null;
    m.traverse(o => {
      const k = o as THREE.SkinnedMesh; if (!k.isMesh) return; k.castShadow = true; k.receiveShadow = true; k.frustumCulled = false; const t = k.material as THREE.MeshStandardMaterial; t.side = THREE.FrontSide;
      if (t.name === 'hair' || t.name === 'brow') { t.transparent = false; t.alphaTest = 0.35; t.side = THREE.DoubleSide; t.depthWrite = true; } if (t.name === 'core') core = t; if (t.map) t.map.anisotropy = 4; if (t.name !== 'core') t.color.multiplyScalar(/skin|eye/i.test(t.name) ? 1 : 1.7); weather(t);
    });
    this.core = core!; m.rotation.y = Math.PI; this.root.add(m); this.mixer = new THREE.AnimationMixer(m);
    for (const c of gltf.animations) { const n = c.name.split('.')[0] as Clip, a = this.mixer.clipAction(c); a.play(); a.setEffectiveWeight(0); if (ONCE.includes(n)) { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; } a.timeScale = 0; this.acts.set(n, a); this.w.set(n, 0); }
  }
  cut(): void { this.fresh = true; this.one = null; }
  play(c: 'use' | 'pulse' | 'jump'): void { this.one = { c, t: 0 }; }

  update(p: PlayerController, pos: THREE.Vector3, dt: number, charge: number, pushing: boolean): void {
    const want = new Map<Clip, number>(), v = p.speed; this.step = false; const len = (c: Clip) => this.acts.get(c)?.getClip().duration ?? 1;
    this.landT = Math.max(0, this.landT - dt); if (p.landed > 6) this.landT = 0.28;
    if (p.pose === 'hang') want.set('hang', 1); else if (p.pose === 'mantle') want.set('mantle', 1); else if (p.pose === 'wall') want.set('climb', 1); else if (p.pose === 'slide') want.set('slide', 1);
    else if (p.pose === 'crouch') { want.set('crouch', v < 0.3 ? 1 : 0); want.set('creep', v < 0.3 ? 0 : 1); }
    else if (p.pose === 'air') { const up = Math.max(0, Math.min(1, (p.rise - 1) / 4)); want.set('jump', up * 0.75); want.set('fall', 1 - up * 0.75); }
    else if (v < 0.25) { want.set('idle', 1 - this.landT * 2); want.set('land', this.landT * 2); }
    else if (pushing && v < 3.4) want.set('push', 1);
    else { const mix = (a: Clip, b: Clip, k: number) => { want.set(a, 1 - k); want.set(b, k); }; if (v < 1.7) mix('idle', 'walk', (v - 0.25) / 1.45); else if (v < 4.2) mix('walk', 'jog', (v - 1.7) / 2.5); else mix('jog', 'sprint', Math.min(1, (v - 4.2) / 2.5)); }
    // walking, jogging and sprinting share one phase so that feet never cross-fade out of step
    const gait = (['walk', 'jog', 'sprint', 'creep'] as Clip[]).filter(c => (want.get(c) ?? 0) > 0), was = this.phase; if (gait.length) { let f = 0, s = 0; for (const c of gait) { const k = want.get(c)!; f += k * (v / PACE[c]!) / len(c); s += k; } this.phase = (this.phase + (f / Math.max(s, 0.01)) * dt) % 1; if (Math.floor(was * 2) !== Math.floor(this.phase * 2) && p.grounded) this.step = true; }
    this.climbT += dt * (p.climbY || Math.abs(p.climbX)) * 1.15;
    if (this.one) { this.one.t += dt; if (this.one.t > len(this.one.c) * (this.one.c === 'use' ? 0.6 : 0.9) || !p.grounded) this.one = null; }
    const cover = this.one ? Math.min(1, this.one.t * 9, Math.max(0, (len(this.one.c) * 0.9 - this.one.t) * 6)) * (v > 1 ? 0.55 : 1) : 0;
    let sum = 0; for (const [c, a] of this.acts) {
      let k = (want.get(c) ?? 0) * (1 - cover); if (this.one?.c === c) k = Math.max(k, cover); const rate = p.pose === 'hang' || p.pose === 'mantle' || p.pose === 'slide' ? 20 : 11, q = this.fresh ? k : this.w.get(c)! + (k - this.w.get(c)!) * Math.min(1, dt * rate); this.w.set(c, q); sum += q;
      const d = len(c); if (PACE[c]) a.time = this.phase * d; else if (c === 'mantle') a.time = Math.min(0.98, 0.08 + p.mantleT * 0.9) * d; else if (c === 'climb') a.time = (((this.climbT % 1) + 1) % 1) * d; else if (c === 'land') a.time = Math.min(d * 0.9, (0.28 - this.landT) * 1.4); else if (c === 'jump') a.time = Math.min(d * 0.5, Math.max(0, (7.5 - p.rise) / 7.5) * d * 0.5); else if (this.one?.c === c) a.time = Math.min(d * 0.98, this.one.t); else a.time = (a.time + dt) % d;
    }
    for (const [c, a] of this.acts) a.setEffectiveWeight(this.w.get(c)! / Math.max(sum, 0.001)); this.mixer.update(0);
    if (this.fresh) this.frame.copy(p.frame); else this.frame.slerp(p.frame, 1 - Math.exp(-dt * 11)); this.fresh = false;
    this.root.quaternion.copy(this.frame).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.facing));
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(this.frame), out = new THREE.Vector3(0, 0, 1).applyQuaternion(this.root.quaternion); this.root.position.copy(pos).addScaledVector(up, -p.half - R - 0.015);
    if (p.pose === 'hang') this.root.position.addScaledVector(up, -0.28).addScaledVector(out, 0.02); if (p.pose === 'wall') this.root.position.addScaledVector(out, 0.05);
    this.core.emissiveIntensity = 0.4 + charge * charge * 2.4;
  }
}
