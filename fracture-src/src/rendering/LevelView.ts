// Draws a chamber: its masonry, its machinery, and the state each device is in. It reads the simulation and never changes it.
import * as THREE from 'three';
import type { Block, Lens, LevelDef, Mirror, Plate, Switch } from '../levels/types';
import { DIRS, euler } from '../physics/PhysicsWorld';
import { mirrorNormal, type Sim } from '../physics/Sim';
import { AIR, AIR_GLSL, weather, type Materials } from './Materials';
import { Mesher, rng, type Rand } from './Mesher';

export interface Plants { fern: THREE.Mesh[]; shrub: THREE.Mesh[] }
type Bag = Record<'stone' | 'paving' | 'slab' | 'cliff' | 'metal' | 'dark' | 'gold', Mesher>;
const bag = (): Bag => ({ stone: new Mesher(), paving: new Mesher(), slab: new Mesher(), cliff: new Mesher(), metal: new Mesher(), dark: new Mesher(), gold: new Mesher() });
const Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1), BLUE = new THREE.Color(0.22, 0.62, 1), AMBER = new THREE.Color(1, 0.62, 0.22);

export const additive = (fragmentShader: string, uniforms: Record<string, THREE.IUniform> = {}, extra: THREE.ShaderMaterialParameters = {}): THREE.ShaderMaterial => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { ...AIR, ...uniforms }, fragmentShader: 'varying vec2 vUv; varying vec3 vWp; uniform float uTime; uniform sampler2D uNoise;\n' + fragmentShader,
  vertexShader: 'varying vec2 vUv; varying vec3 vWp; void main(){ vUv = uv; vec4 w = modelMatrix*vec4(position,1.); vWp = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }', ...extra,
});

const depthOnly = new THREE.MeshBasicMaterial({ colorWrite: false });
/** Lays down depth first, so stone hidden behind other stone is never shaded. */
export const depthFirst = (m: THREE.Mesh): THREE.Mesh => { const d = new THREE.Mesh(m.geometry, depthOnly); d.renderOrder = -20; d.frustumCulled = m.frustumCulled; d.userData.depth = true; m.add(d); return m; };

export class LevelView {
  readonly group = new THREE.Group();
  private readonly structures = new Map<string, { g: THREE.Group; base: THREE.Vector3; glow: { value: number }; arrow?: THREE.Object3D }>();
  private readonly lenses: { def: Lens; g: THREE.Group; core: THREE.MeshStandardMaterial; halo: THREE.Sprite; k: number }[] = [];
  private readonly mirrors: { def: Mirror; g: THREE.Group; q: THREE.Quaternion }[] = [];
  private readonly plates: { def: Plate; g: THREE.Group; glow: { value: number }; k: number }[] = [];
  private readonly switches: { def: Switch; arm: THREE.Object3D; k: number }[] = [];
  private readonly balls: THREE.Object3D[] = [];
  private readonly artefact = new THREE.Group(); private artK = 1;
  private readonly veil: THREE.Mesh; private readonly veilK = { value: 0 };
  /** one blue lamp and up to two fires do for the whole chamber: they move to where they are needed */
  readonly blue = new THREE.PointLight(0x66bbff, 0, 9, 1.7); private readonly fires: THREE.PointLight[] = []; private readonly lamps: THREE.Vector3[] = [];
  private readonly haloTex: THREE.Texture;
  triangles = 0;

  constructor(readonly level: LevelDef, private readonly sim: Sim, private readonly mats: Materials, plants: Plants, quality: 'low' | 'medium' | 'high') {
    const r = rng(level.id.length * 977 + level.id.charCodeAt(4) * 31), fixed = bag(), own = new Map<string, Bag>(); this.haloTex = halo();
    for (const b of level.blocks) {
      if (b.look === 'hidden') continue;
      let to = fixed, at = new THREE.Vector3(...b.p);
      if (b.on) { if (!own.has(b.on)) own.set(b.on, bag()); to = own.get(b.on)!; at = at.sub(sim.phys.structures.get(b.on)!.base); }
      this.block(b, at, to, r, !!b.on && sim.puzzles.rotators.has(b.on));
    }
    this.group.add(this.meshes(fixed));
    for (const [id, bg] of own) {
      const glow = { value: 0 }, s = sim.phys.structures.get(id)!, g = this.meshes(bg, glow); this.group.add(g);
      const e = { g, base: s.base, glow, arrow: undefined as THREE.Object3D | undefined }; const rot = sim.puzzles.rotators.get(id);
      if (rot) { const top = Math.max(...s.blocks.filter(b => !b.ghost && b.look === 'slab').map(b => b.p[1] + b.s[1] / 2)); e.arrow = this.arrow(rot.def.axis, new THREE.Vector3(...rot.def.pivot).setY(rot.def.axis === 'y' ? top + 1.5 : rot.def.pivot[1])); }
      this.structures.set(id, e);
    }
    for (const d of level.devices) {
      if (d.kind === 'lens') this.addLens(d); else if (d.kind === 'mirror') this.addMirror(d); else if (d.kind === 'plate') this.addPlate(d, r); else if (d.kind === 'switch') this.addSwitch(d, r); else if (d.kind === 'ball') this.addBall(d.r, r);
    }
    this.addArtefact(level.artefact); this.group.add(this.blue);
    const x = level.exit; this.veil = new THREE.Mesh(new THREE.PlaneGeometry(x.s[0], x.s[1]), additive(`uniform float uK; void main(){ vec2 p = vUv-.5; float e = smoothstep(.5,.30,abs(p.x))*smoothstep(.5,.34,abs(p.y)); float n = texture2D(uNoise, vec2(vUv.x*.5, vUv.y*.35-uTime*.05)).r, m = texture2D(uNoise, vec2(vUv.x*1.4+uTime*.02, vUv.y-uTime*.12)).g;
      vec3 c = mix(vec3(1.,.62,.26), vec3(.5,.8,1.), smoothstep(.35,.7,n)); gl_FragColor = vec4(c*(.35+1.8*pow(m,3.)*2.)*e*uK, 1.); }`, { uK: this.veilK }));
    this.veil.position.set(...x.p); this.group.add(this.veil);
    for (const p of level.lamps ?? []) this.brazier(new THREE.Vector3(...p));
    this.greenery(plants, r, quality);
  }

  // --- masonry ---
  private block(b: Block, at: THREE.Vector3, to: Bag, r: Rand, turns: boolean): void {
    const [w, h, d] = b.s, m = new THREE.Matrix4().compose(at, euler(b.r), new THREE.Vector3(1, 1, 1)); for (const k of Object.values(to)) k.m = m;
    switch (b.look) {
      case 'floor': to.paving.masonry(w, h, d, r, { paved: true }); break;
      case 'wall': to.stone.masonry(w, h, d, r, { size: Math.max(w, h, d) > 16 ? 1.7 : 1.15 }); break;
      case 'dark': to.stone.masonry(w, h, d, r, { tone: 0.7 }); break;
      case 'column': to.stone.column(b.s[0] / 2, h, r, !b.on && h < 8 && r() < 0.6); break;
      case 'slab': to.slab.slab(w, h, d, r); (turns ? to.gold : to.metal).bands(w, h, d, r); break;
      case 'trim': if (Math.min(w, d) < 0.5 && h > 1 && Math.max(w, d) > 1.5) { if (d > w) for (const k of Object.values(to)) k.m = m.clone().multiply(new THREE.Matrix4().makeRotationY(Math.PI / 2)); to.dark.bars(Math.max(w, d), h, Math.min(w, d), r); } else (turns ? to.gold : to.metal).stone(0, 0, 0, w, h, d, r, { bevel: 0.04, jitter: 0, tile: 1.6 }); break;
      case 'handholds': {
        to.slab.slab(w, h, d, r); const n = Math.floor(h / 0.42);
        for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) to.metal.stone(-w / 2 + (w * (k + 0.5 + (i % 2) * 0.26 - 0.13)) / 3, -h / 2 + 0.3 + i * 0.42, d / 2 + 0.05, 0.52, 0.11, 0.18, r, { bevel: 0.03, tile: 1.3 });
      }
    }
    if (b.root) { to.cliff.m = new THREE.Matrix4().makeTranslation(at.x, at.y - h / 2 + 0.05, at.z); to.cliff.root(w * 0.97, d * 0.97, b.root, r); }
  }
  private meshes(b: Bag, glow?: { value: number }): THREE.Group {
    const g = new THREE.Group();
    for (const [k, m] of Object.entries(b) as [keyof Bag, Mesher][]) if (!m.empty) {
      this.triangles += m.triangles; const mesh = new THREE.Mesh(m.build(), k === 'gold' ? this.mats.gold(glow ?? { value: 0 }) : this.mats[k]); mesh.castShadow = mesh.receiveShadow = true; g.add(k === 'metal' || k === 'dark' || k === 'gold' ? mesh : depthFirst(mesh));
    }
    return g;
  }
  private solid(g: THREE.BufferGeometry, m: THREE.Material): THREE.Mesh { if (!g.getAttribute('color')) g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.getAttribute('position').count * 3).fill(1), 3)); const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; return o; }

  // --- devices ---
  private arrow(axis: 'x' | 'y' | 'z', at: THREE.Vector3): THREE.Object3D {
    const s = new THREE.Shape(); const R = 0.95, w = 0.09, a0 = 0.5, a1 = 5.2;
    s.absarc(0, 0, R + w, a0, a1, false); s.lineTo(Math.cos(a1) * (R + 0.32), Math.sin(a1) * (R + 0.32)); s.lineTo(Math.cos(a1 + 0.42) * R, Math.sin(a1 + 0.42) * R); s.lineTo(Math.cos(a1) * (R - 0.32), Math.sin(a1) * (R - 0.32)); s.lineTo(Math.cos(a1) * (R - w), Math.sin(a1) * (R - w)); s.absarc(0, 0, R - w, a1, a0, true);
    const m = new THREE.Mesh(new THREE.ShapeGeometry(s, 40), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.35, 0.42), transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, depthTest: false })), g = new THREE.Group(); m.renderOrder = 5;
    if (axis === 'y') m.rotation.x = -Math.PI / 2; else if (axis === 'x') m.rotation.y = Math.PI / 2; g.add(m); g.position.copy(at); g.visible = false; this.group.add(g); return g;
  }
  private glowSprite(c: THREE.Color, size: number): THREE.Sprite { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.haloTex, color: c, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); s.scale.setScalar(size); return s; }
  private addLens(def: Lens): void {
    const g = new THREE.Group(), n = new THREE.Vector3(...def.n).normalize(), core = weather(new THREE.MeshStandardMaterial({ color: 0x1b4a78, roughness: 0.08, metalness: 0.1, emissive: BLUE.clone(), emissiveIntensity: 0.35 }), {}); g.quaternion.setFromUnitVectors(Z, n);
    const orb = this.solid(new THREE.IcosahedronGeometry(0.36, 1), core), ring = this.solid(new THREE.TorusGeometry(0.56, 0.1, 14, 40), this.mats.metal), back = this.solid(new THREE.CylinderGeometry(0.62, 0.74, 0.3, 32), this.mats.metal);
    back.rotation.x = Math.PI / 2; back.position.z = -0.32; g.add(orb, ring, back);
    for (let i = 0; i < 4; i++) { const c = this.solid(new THREE.BoxGeometry(0.1, 0.34, 0.16), this.mats.metal), a = i * Math.PI / 2 + Math.PI / 4; c.position.set(Math.cos(a) * 0.6, Math.sin(a) * 0.6, 0.03); c.rotation.z = a + Math.PI / 2; g.add(c); }
    for (let i = 0; i < (def.order ?? 0); i++) { const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.12), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.7, 1.7, 2.6) })); m.position.set((i - (def.order! - 1) / 2) * 0.36, 1.0, 0); g.add(m); }
    const h = this.glowSprite(BLUE, 2.2); h.position.z = 0.3; g.add(h); this.group.add(g); this.lenses.push({ def, g, core, halo: h, k: 0 });
  }
  private addMirror(def: Mirror): void {
    const g = new THREE.Group(), s = (def.size ?? 2) / 2, face = this.solid(new THREE.CylinderGeometry(s * 0.9, s * 0.9, 0.08, 48), weather(new THREE.MeshStandardMaterial({ color: 0xffdca0, metalness: 1, roughness: 0.09, envMapIntensity: 1.8 }), {}));
    face.rotation.x = Math.PI / 2; const ring = this.solid(new THREE.TorusGeometry(s * 0.93, 0.11, 12, 48), this.mats.metal); g.add(face, ring);
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, k = this.solid(new THREE.BoxGeometry(0.2, 0.3, 0.2), this.mats.metal); k.position.set(Math.cos(a) * s, Math.sin(a) * s, 0); k.rotation.z = a; g.add(k); }
    const q = new THREE.Quaternion().setFromUnitVectors(Z, mirrorNormal(def)); this.group.add(g); this.mirrors.push({ def, g, q });
  }
  private addPlate(def: Plate, r: Rand): void {
    const s = def.size ?? 2, g = new THREE.Group(), glow = { value: 0.25 }, a = new Mesher(), b = new Mesher(); a.slab(s, 0.24, s, r); b.bands(s, 0.24, s, r, 0.2, 0.1);
    b.add(new THREE.TorusGeometry(s * 0.22, 0.05, 8, 36).rotateX(Math.PI / 2).translate(0, 0.12, 0)); g.add(this.solid(a.build(), this.mats.slab), this.solid(b.build(), this.mats.gold(glow)));
    const n = DIRS[def.n ?? 'up']; g.quaternion.setFromUnitVectors(Y, n); if (n.y < -0.9) g.quaternion.setFromAxisAngle(Z, Math.PI); this.group.add(g); this.plates.push({ def, g, glow, k: 0 });
  }
  private addSwitch(def: Switch, r: Rand): void {
    const g = new THREE.Group(), m = new Mesher(); m.stone(0, 0.42, 0, 0.62, 0.84, 0.62, r); m.stone(0, 0.92, 0, 0.8, 0.18, 0.8, r); g.add(this.solid(m.build(), this.mats.stone));
    const arm = new THREE.Group(), rod = this.solid(new THREE.CylinderGeometry(0.045, 0.06, 0.85, 12), this.mats.metal), knob = this.solid(new THREE.SphereGeometry(0.13, 20, 14), weather(new THREE.MeshStandardMaterial({ color: 0xffb54a, metalness: 0.9, roughness: 0.25, emissive: AMBER, emissiveIntensity: 0.5 }), {})), hub = this.solid(new THREE.CylinderGeometry(0.16, 0.16, 0.5, 20), this.mats.metal);
    rod.position.y = 0.42; knob.position.y = 0.88; hub.rotation.z = Math.PI / 2; arm.add(rod, knob); arm.position.y = 1.02; hub.position.y = 1.02; g.add(arm, hub); g.position.set(...def.p); g.rotation.y = (def.yaw ?? 0) * Math.PI / 180; this.group.add(g); this.switches.push({ def, arm, k: 0 });
  }
  private addBall(rad: number, r: Rand): void {
    const g = new THREE.Group(), m = new Mesher(), s = new THREE.SphereGeometry(rad * 0.985, 40, 28), p = s.getAttribute('position'); for (let i = 0; i < p.count; i++) { const k = 1 - 0.012 * Math.sin(p.getX(i) * 9 + 2) * Math.sin(p.getY(i) * 11) * Math.sin(p.getZ(i) * 10 + 1); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k); }
    const uv = s.getAttribute('uv'); for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2, uv.getY(i)); m.add(s); g.add(this.solid(m.build(), this.mats.slab));
    for (const q of [[0, 0], [Math.PI / 2, 0], [0, Math.PI / 2]]) { const t = this.solid(new THREE.TorusGeometry(rad * 0.985, 0.035, 10, 56), this.mats.metal); t.rotation.set(q[0], q[1], 0); g.add(t); } void r; this.group.add(g); this.balls.push(g);
  }
  private addArtefact(p: readonly [number, number, number]): void {
    const shell = this.solid(new THREE.OctahedronGeometry(0.34, 0), new THREE.MeshStandardMaterial({ color: 0x9fd8ff, metalness: 0.2, roughness: 0.05, emissive: BLUE, emissiveIntensity: 1.6 })), a = this.solid(new THREE.TorusGeometry(0.52, 0.035, 10, 48), this.mats.metal), b = this.solid(new THREE.TorusGeometry(0.62, 0.028, 10, 48), this.mats.metal); b.rotation.x = 1.2;
    this.artefact.add(shell, a, b, this.glowSprite(BLUE, 3)); this.artefact.position.set(...p); this.group.add(this.artefact);
  }
  private brazier(p: THREE.Vector3): void { this.lamps.push(p); if (this.fires.length < 2) { const l = new THREE.PointLight(0xffc79a, 0, 24, 1.5); l.position.copy(p); this.group.add(l); this.fires.push(l); } const c = this.solid(new THREE.IcosahedronGeometry(0.2, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 1.5, 0.5) })); c.castShadow = false; c.position.copy(p); const cage = this.solid(new THREE.TorusGeometry(0.34, 0.03, 8, 24), this.mats.metal), h = this.glowSprite(AMBER, 2.4); cage.position.copy(p); h.position.copy(p); this.group.add(c, cage, h); }

  // --- ferns, ivy ---
  private greenery(plants: Plants, r: Rand, quality: string): void {
    const much = quality === 'low' ? 0.4 : quality === 'medium' ? 0.7 : 1, spots: { p: THREE.Vector3; s: number }[] = [], vines: THREE.Matrix4[] = [], X = this.level.exit;
    const clear = (x: number, z: number) => !this.level.devices.some(d => 'p' in d && Math.hypot(d.p[0] - x, d.p[2] - z) < 1.9) && Math.hypot(X.p[0] - x, X.p[2] - z) > 3;
    for (const b of this.level.blocks) {
      if (b.on || b.r) continue; const [w, h, d] = b.s, top = b.p[1] + h / 2;
      if (b.look === 'floor' && b.root && !this.level.indoor) for (let i = 0; i < (w + d) * 0.55 * much; i++) {
        const side = Math.floor(r() * 4), t = r() - 0.5, e = 0.25 + r() * 0.4, x = b.p[0] + (side < 2 ? (side ? 1 : -1) * (w / 2 - e) : t * w * 0.95), z = b.p[2] + (side < 2 ? t * d * 0.95 : (side === 3 ? 1 : -1) * (d / 2 - e)); if (Math.abs(x - b.p[0]) < 1.8 && side >= 2) continue; if (clear(x, z)) spots.push({ p: new THREE.Vector3(x, top - 0.03, z), s: 0.6 + r() * 0.8 });
      }
      const long = b.look === 'wall' && h > 3 ? 1.1 : b.look === 'floor' && b.root ? 0.8 : 0;
      for (let i = 0; i < (w + d) * long * 0.5 * much; i++) { // ivy over the edges
        const side = Math.floor(r() * 4), t = (r() - 0.5) * 0.94, x = b.p[0] + (side < 2 ? (side ? 1 : -1) * (w / 2 + 0.05) : t * w), z = b.p[2] + (side < 2 ? t * d : (side === 3 ? 1 : -1) * (d / 2 + 0.05)), len = b.look === 'wall' ? 0.8 + r() * h * 0.55 : 0.8 + r() * 3.4; if (b.look === 'floor' && !clear(x, z)) continue; const lush = 0.7 + r() * 0.9;
        const nx = side < 2 ? (side ? 1 : -1) : 0, nz = side < 2 ? 0 : side === 3 ? 1 : -1; let ox = 0;
        for (let y = 0; y < len; y += 0.05) { ox += (r() - 0.5) * 0.06; const wide = (r() - 0.5) * 0.5 * lush * (1 - (y / len) * 0.8); const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.5 + r() * 0.7, Math.atan2(nx, nz) + (r() - 0.5) * 1.5, (r() - 0.5) * 1.6, 'YXZ')), s = (0.75 + r() * 0.75) * (1 - (y / len) * 0.4); vines.push(new THREE.Matrix4().compose(new THREE.Vector3(x + (nz ? ox + wide : 0) + nx * r() * 0.1, top + 0.06 - y, z + (nx ? ox + wide : 0) + nz * r() * 0.1), q, new THREE.Vector3(s, s, s))); }
      }
    }
    const inst = (src: THREE.Mesh, list: { p: THREE.Vector3; s: number }[], k: number) => { if (!list.length) return; const m = new THREE.InstancedMesh(src.geometry, src.material, list.length); list.forEach((q, i) => m.setMatrixAt(i, new THREE.Matrix4().compose(q.p, new THREE.Quaternion().setFromAxisAngle(Y, r() * 6.3), new THREE.Vector3(1, 1, 1).multiplyScalar(q.s * k)))); m.castShadow = quality !== 'low'; m.receiveShadow = true; this.group.add(m); };
    const kinds: [THREE.Mesh, number][] = [[plants.fern[0], 1.5], [plants.fern[1], 1.25], [plants.fern[2], 1.25], [plants.shrub[0], 1.9], [plants.shrub[1], 1.9]]; kinds.forEach(([m, k], i) => { if (m) inst(m, spots.filter((_, j) => j % kinds.length === i), k); });
    if (vines.length) { const m = new THREE.InstancedMesh(leaf(), leafMaterial(), vines.length), c = new THREE.Color(); vines.forEach((q, i) => { m.setMatrixAt(i, q); m.setColorAt(i, c.setHSL(0.2 + r() * 0.09, 0.5 + r() * 0.2, 0.09 + r() * 0.13)); }); m.castShadow = quality === 'high'; m.receiveShadow = true; this.group.add(m); }
  }

  // --- each frame ---
  update(dt: number, time: number, camera: THREE.Camera, k = 1): void {
    const s = this.sim, ease = (a: number, b: number, k = 8) => a + (b - a) * Math.min(1, dt * k);
    for (const [id, v] of this.structures) {
      const p = s.phys.structures.get(id)!; if (p.moving) { v.g.position.lerpVectors(p.wasPos, p.pos, k); v.g.quaternion.slerpQuaternions(p.wasQuat, p.quat, k); } else { v.g.position.copy(p.pos); v.g.quaternion.copy(p.quat); }
      const picked = s.selected === p, turning = s.puzzles.rotators.get(id)?.state === 'moving'; v.glow.value = ease(v.glow.value, turning ? 1.8 : picked ? 1.0 : 0.1);
      if (v.arrow) { const m = (v.arrow.children[0] as THREE.Mesh).material as THREE.MeshBasicMaterial; m.opacity = ease(m.opacity, picked && !turning ? 0.85 : 0, 10); v.arrow.visible = m.opacity > 0.02; v.arrow.children[0].rotation.z += dt * 0.7 * (s.puzzles.rotators.get(id)!.def.turn ?? 1); }
    }
    for (const l of this.lenses) {
      const on = s.puzzles.on(l.def.id), str = l.def.on ? s.phys.structures.get(l.def.on) : undefined; s.phys.place(l.def.on, l.def.p, l.g.position); l.g.quaternion.setFromUnitVectors(Z, new THREE.Vector3(...l.def.n).normalize()); if (str) l.g.quaternion.premultiply(str.quat);
      l.k = ease(l.k, on ? 1 : 0, 6); l.core.emissiveIntensity = 0.32 + 0.12 * Math.sin(time * 2.2 + l.def.p[0]) + l.k * 3.2; l.halo.material.opacity = 0.2 + l.k * 0.75; l.halo.scale.setScalar(2 + l.k * 1.6); l.g.children[0].rotation.y = time * (0.4 + l.k * 2.5);
    }
    for (const m of this.mirrors) { const str = m.def.on ? s.phys.structures.get(m.def.on) : undefined; s.phys.place(m.def.on, m.def.p, m.g.position); m.g.quaternion.copy(m.q); if (str) m.g.quaternion.premultiply(str.quat); }
    for (const p of this.plates) { p.k = ease(p.k, s.puzzles.on(p.def.id) ? 1 : 0, 9); p.glow.value = 0.35 + p.k * 1.9; p.g.position.set(...p.def.p).addScaledVector(DIRS[p.def.n ?? 'up'], -0.02 - p.k * 0.07); }
    for (const w of this.switches) { w.k = ease(w.k, s.puzzles.on(w.def.id) ? 1 : 0, 6); w.arm.rotation.x = -0.7 + w.k * 1.4; }
    s.phys.balls.forEach((b, i) => { this.balls[i].position.copy(b.body.translation() as THREE.Vector3); this.balls[i].quaternion.copy(b.body.rotation() as THREE.Quaternion); });
    this.artK = ease(this.artK, s.run.artefact ? 0 : 1, 5); this.artefact.visible = this.artK > 0.02; this.artefact.scale.setScalar(this.artK * (1 + (1 - this.artK) * 1.5)); this.artefact.rotation.y = time * 0.8; this.artefact.children[1].rotation.x = time * 1.1; this.artefact.children[2].rotation.y = time * 0.9; this.artefact.position.y = this.level.artefact[1] + Math.sin(time * 1.6) * 0.09;
    this.veilK.value = ease(this.veilK.value, s.puzzles.all(this.level.exitNeeds) ? 1 : 0.06, 2);
    const me = s.player.pos, near = [...this.lamps].sort((a, b) => a.distanceToSquared(me) - b.distanceToSquared(me)).slice(0, this.fires.length);
    this.fires.forEach((l, i) => { const mine = near.some(n => n.equals(l.position)); if (!mine) { l.intensity = ease(l.intensity, 0, 7); if (l.intensity < 0.6) { const free = near.find(n => !this.fires.some(f => f.position.equals(n))); if (free) l.position.copy(free); } } else l.intensity = ease(l.intensity, 34 + Math.sin(time * 9 + i * 2) * 5 + Math.sin(time * 23 + i) * 4, 7); });
    const bolt = s.pulses[0], art = this.artK > 0.5 && this.artefact.position.distanceTo(me) < 14; if (bolt) { this.blue.position.copy(bolt.pos); this.blue.intensity = 24 * (bolt.dead ? Math.max(0, 1 - bolt.dead / 0.35) : 1); } else if (art) { this.blue.position.copy(this.artefact.position); this.blue.intensity = 5; } else { this.blue.position.copy(me).addScaledVector(s.player.up, 0.5).addScaledVector(new THREE.Vector3(0, 0, 0.55).applyAxisAngle(Y, s.player.facing).applyQuaternion(s.player.frame), 1); this.blue.intensity = 0.15 + s.charge * 0.3; }
    void camera;
  }
  dispose(): void { this.group.traverse(o => { const m = o as THREE.Mesh; if (m.geometry && !(m as unknown as THREE.InstancedMesh).isInstancedMesh) m.geometry.dispose(); if ((m as unknown as THREE.InstancedMesh).isInstancedMesh) (m as unknown as THREE.InstancedMesh).dispose(); }); this.haloTex.dispose(); }
}

export function halo(): THREE.Texture {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d')!, g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,.95)'); g.addColorStop(0.12, 'rgba(255,255,255,.5)'); g.addColorStop(0.4, 'rgba(255,255,255,.12)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c);
}
export function leaf(): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0.02, 0, -0.085, -0.06, 0.03, 0.085, -0.06, 0.03, -0.06, -0.14, 0.035, 0.06, -0.14, 0.035, 0, -0.23, 0.0]), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array([0, 0.3, 1, -0.5, 0.2, 0.9, 0.5, 0.2, 0.9, -0.4, 0, 0.9, 0.4, 0, 0.9, 0, -0.3, 1]), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(12), 2)); g.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 4, 3, 5, 4]); return g;
}
let leafMat: THREE.MeshStandardMaterial | null = null;
export const leafMaterial = (): THREE.MeshStandardMaterial => (leafMat ??= weather(new THREE.MeshStandardMaterial({ roughness: 0.62, side: THREE.DoubleSide }), { sway: false }));
export { AIR_GLSL };
