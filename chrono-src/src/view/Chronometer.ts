// The instrument that floats at the player's side. Its rings show what time is doing.
import * as THREE from 'three';
import type { Sim } from '../sim/Sim';
import type { Materials } from './Materials';
import { additive, band, gear, glow } from './Shapes';

export class Chronometer {
  readonly group = new THREE.Group(); private readonly rings: THREE.Object3D[] = []; private readonly cog: THREE.Object3D; private readonly u = { uArc: { value: 0 }, uC: { value: new THREE.Color() }, uHeat: { value: 0 } }; private readonly halo: THREE.Sprite; private spin = 0.4; private kick = 0; private sway = new THREE.Vector2(); private readonly tint = new THREE.Color(0.4, 0.7, 1);
  constructor(mats: Materials) {
    const g = this.group, add = (q: THREE.BufferGeometry, k: 'bronze' | 'iron' | 'gold', to: THREE.Object3D = g) => { const m = new THREE.Mesh(q, mats.of(k)); m.castShadow = false; m.receiveShadow = false; to.add(m); return m; };
    for (const [r, w] of [[1, 0.1], [0.84, 0.07], [0.69, 0.055]]) { const o = new THREE.Group(); add(band(r, w, 0.09), 'bronze', o); for (let i = 0; i < 12; i++) { const t = add(new THREE.BoxGeometry(0.018, i % 3 ? 0.05 : 0.09, 0.02), 'iron', o); t.geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(72).fill(1), 3)); const a = i * Math.PI / 6; t.position.set(Math.sin(a) * r, Math.cos(a) * r, 0.05); t.rotation.z = -a; } g.add(o); this.rings.push(o); }
    this.cog = add(gear(0.5, 22, 0.08, 6), 'bronze'); const core = new THREE.Mesh(new THREE.SphereGeometry(0.15, 24, 16), new THREE.MeshBasicMaterial({ color: this.tint })); g.add(core); (core.material as THREE.MeshBasicMaterial).color = this.tint;
    const arc = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 2.9), additive('uniform float uArc, uHeat; uniform vec3 uC; void main(){ vec2 p = (vUv-.5)*2.9; float d = length(p), a = atan(p.x,p.y)/6.2831853; a = fract(a); float n = texture2D(uNoise, vec2(a*2.+uTime*.1, d*.4)).r; float g = smoothstep(.035,0.,abs(d-1.2)-.012)*(a < uArc ? 1. : .07) + exp(-pow((d-.6)*5.,2.))*uHeat*.35*n + smoothstep(.02,0.,abs(d-.6)-.004)*.5*uHeat; gl_FragColor = vec4(uC*g*1.5, 1.); }', this.u)); arc.position.z = 0.08; g.add(arc); this.halo = glow(this.tint, 1.5, 0.4); this.halo.position.z = 0.12; g.add(this.halo); g.scale.setScalar(0.072); g.traverse(o => { o.renderOrder = 8; o.frustumCulled = false; });
  }
  hit(k = 1): void { this.kick = k; }
  update(dt: number, time: number, sim: Sim, turn: [number, number], calm: boolean): void {
    const back = sim.mechs.find(m => m.rewinding), held = sim.frozen, rec = sim.take, lv = sim.level; const c = rec ? [1, 0.5, 0.22] : back ? [0.62, 0.62, 1] : held ? [0.55, 0.9, 1] : [0.3, 0.6, 0.95], want = back ? -7 : held ? 0 : rec ? 2.2 : 0.35; this.spin += (want - this.spin) * Math.min(1, dt * 6); this.tint.lerp(new THREE.Color(...c as [number, number, number]), Math.min(1, dt * 8)); this.kick *= Math.exp(-dt * 5);
    this.u.uC.value.copy(this.tint); const arc = rec ? rec.frames.length / sim.recordLimit : back ? back.depth : held ? 1 : sim.target?.rewindable && lv.powers.includes('rewind') ? sim.target.depth : 0; this.u.uArc.value += (arc - this.u.uArc.value) * Math.min(1, dt * 12); this.u.uHeat.value += ((back || held || rec ? 1 : 0.15) - this.u.uHeat.value) * Math.min(1, dt * 7); this.halo.material.opacity = 0.25 + this.u.uHeat.value * 0.35 + this.kick * 0.4;
    this.cog.rotation.z += dt * this.spin; this.rings.forEach((r, i) => { const s = this.spin * (i % 2 ? -0.7 : 0.5) * (1 + i * 0.25); if (i) { r.rotation.y += dt * s; r.rotation.x = Math.sin(time * 0.3 + i) * 0.5 * (held ? 0.3 : 1); } else r.rotation.z += dt * s * 0.3; });
    const k = calm ? 0.3 : 1; this.sway.x += (turn[0] * 1.4 - this.sway.x) * Math.min(1, dt * 9); this.sway.y += (turn[1] * 1.4 - this.sway.y) * Math.min(1, dt * 9); const w = sim.player.walked * 2.03, mv = Math.min(1, sim.player.speed / 3); this.group.position.set(0.45 + this.sway.x * 0.05 * k + Math.sin(w) * 0.005 * mv * k, -0.225 - this.sway.y * 0.05 * k - Math.abs(Math.cos(w)) * 0.006 * mv * k + Math.sin(time * 1.1) * 0.0035 + this.kick * 0.018, -0.56 + this.kick * 0.02); this.group.rotation.set(-0.15 + this.sway.y * 0.3, -0.42 + this.sway.x * 0.3, 0.06);
  }
}
