// Echoes as people of light, the trail each one follows, and the trail being recorded.
import * as THREE from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import type { Echo } from '../sim/Echo';
import type { Sim } from '../sim/Sim';
import { additive, ghost, glow, TINTS } from './Shapes';

const N = 640;
class Trail {
  readonly mesh: THREE.Mesh; private readonly pos = new Float32Array(N * 6); private readonly head = { value: 0 }; readonly k = { value: 0 };
  constructor(c: THREE.Color) {
    const g = new THREE.BufferGeometry(), u = new Float32Array(N * 4), id: number[] = []; for (let i = 0; i < N; i++) { u.set([0, i, 1, i], i * 4); if (i) id.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1); } g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(u, 2)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(N * 6), 3)); g.setIndex(id);
    this.mesh = new THREE.Mesh(g, additive('uniform float uK, uHead; uniform vec3 uC; void main(){ float x = abs(vUv.x-.5)*2.; float dash = .35+.65*smoothstep(.3,.7,sin(vUv.y*.35-uTime*5.)*.5+.5); gl_FragColor = vec4(uC*smoothstep(1.,.1,x)*dash*uK*(vUv.y < uHead ? .9 : .22), 1.); }', { uK: this.k, uHead: this.head, uC: { value: c } })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 2;
  }
  set(f: { x: number; y: number; z: number }[], head: number): void { const n = Math.min(f.length, N); for (let i = 0; i < N; i++) { const q = f[Math.min(i, n - 1)], a = f[Math.min(Math.max(0, i - 2), n - 1)], b = f[Math.min(i + 2, n - 1)], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1, w = l < 1e-3 ? 0 : 0.055; this.pos.set([q.x - (dz / l) * w, q.y + 0.05, q.z + (dx / l) * w, q.x + (dz / l) * w, q.y + 0.05, q.z - (dx / l) * w], i * 6); } (this.mesh.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true; this.head.value = head; }
}
interface Body { echo: Echo; root: THREE.Group; mixer: THREE.AnimationMixer; acts: Record<string, THREE.AnimationAction>; k: { value: number }; trail: Trail; light: THREE.Sprite; gone: boolean; phase: number; speed: number; prev: THREE.Vector3; yaw: number }

export class Echoes {
  readonly group = new THREE.Group(); private bodies: Body[] = []; private readonly rec = new Trail(new THREE.Color(1, 0.62, 0.3)); private drawn = -1;
  constructor(private readonly gltf: { scene: THREE.Group; animations: THREE.AnimationClip[] }) { this.group.add(this.rec.mesh); this.rec.mesh.visible = false; }
  private make(e: Echo): Body {
    const tint = { value: TINTS[e.tint] }, k = { value: 0 }, m = clone(this.gltf.scene) as THREE.Group, mat = ghost(tint, k, { scan: 60, prepass: true }), root = new THREE.Group(); m.traverse(o => { const q = o as THREE.Mesh; if (!q.isMesh) return; if (/hair|brow|eye/i.test((q.material as THREE.Material).name)) { q.visible = false; return; } q.material = mat; q.frustumCulled = false; q.castShadow = false; q.renderOrder = 6; }); m.rotation.y = Math.PI; root.add(m);
    const mixer = new THREE.AnimationMixer(m), acts: Record<string, THREE.AnimationAction> = {}; for (const n of ['idle', 'walk', 'jog', 'use']) { const c = this.gltf.animations.find(a => a.name.split('.')[0] === n); if (c) { const a = mixer.clipAction(c); a.play(); a.setEffectiveWeight(n === 'idle' ? 1 : 0); a.timeScale = 0; acts[n] = a; } }
    const light = glow(TINTS[e.tint], 2.6, 0); light.position.y = 1; root.add(light); const trail = new Trail(TINTS[e.tint]); trail.set(e.take.frames, 0); this.group.add(root, trail.mesh); return { echo: e, root, mixer, acts, k, trail, light, gone: false, phase: 0, speed: 0, prev: new THREE.Vector3(e.at.x, e.at.y, e.at.z), yaw: e.at.yaw };
  }
  update(dt: number, sim: Sim, mix: number): void {
    for (const e of sim.echoes) if (!this.bodies.some(b => b.echo === e)) this.bodies.push(this.make(e));
    for (const b of this.bodies) {
      b.gone = !sim.echoes.includes(b.echo); const e = b.echo, f = e.take.frames, a = f[Math.max(0, Math.min(e.t, f.length) - 1)], c = e.at; b.k.value += ((b.gone ? 0 : 1) - b.k.value) * Math.min(1, dt * 5); if (!b.gone) { const still = e.done || e.waiting || e.t === 0, p = still ? c : a; b.root.position.set(p.x + (c.x - p.x) * mix, p.y + (c.y - p.y) * mix, p.z + (c.z - p.z) * mix); let d = c.yaw - b.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); b.yaw += d * Math.min(1, dt * 12); b.root.rotation.y = b.yaw; }
      b.speed += (e.speed - b.speed) * Math.min(1, dt * 9); const v = b.speed, walk = Math.min(1, v / 1.7), jog = Math.max(0, Math.min(1, (v - 1.7) / 2.2)), use = Math.max(0, 1 - (sim.ticks - e.usedAt) / 50), W: Record<string, number> = { idle: (1 - walk) * (1 - use), walk: walk * (1 - jog), jog, use: use * (1 - walk) }; b.phase = (b.phase + dt * (0.55 + v * 0.17)) % 1;
      for (const [n, q] of Object.entries(b.acts)) { const len = q.getClip().duration; q.setEffectiveWeight(W[n] ?? 0); if (n === 'idle') q.time = (q.time + dt) % len; else if (n === 'use') q.time = Math.min(len * 0.95, ((sim.ticks - e.usedAt) / 60) * 1.2); else q.time = b.phase * len; } b.mixer.update(0); b.trail.k.value = b.k.value * (e.done ? 0.25 : 0.9); b.trail.set(f, e.t); b.light.material.opacity = b.k.value * 0.22;
    }
    for (const b of this.bodies.filter(q => q.gone && q.k.value < 0.02)) { this.group.remove(b.root, b.trail.mesh); b.trail.mesh.geometry.dispose(); } this.bodies = this.bodies.filter(b => !(b.gone && b.k.value < 0.02));
    this.rec.mesh.visible = !!sim.take && sim.take.frames.length > 2; if (sim.take && sim.take.frames.length !== this.drawn) { this.drawn = sim.take.frames.length; if (this.rec.mesh.visible) this.rec.set(sim.take.frames, 1e9); this.rec.k.value = 0.8; }
  }
}
