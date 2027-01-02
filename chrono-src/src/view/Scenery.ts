// Everything in a room that never changes what it is: walls, ruins, ivy, fires and light.
import * as THREE from 'three';
import type { Block, Decor, LevelDef } from '../sim/types';
import type { Sim } from '../sim/Sim';
import { AIR, AIR_GLSL, type Kind, type Materials } from './Materials';
import { Mesher, rng, type Rand } from './Mesher';
import { additive, arch, band, depthFirst, flame, gear, glow, leafGeometry, shaft, waterMaterial, white } from './Shapes';

export type Quality = 'low' | 'medium' | 'high';
const M4 = THREE.Matrix4, Y = new THREE.Vector3(0, 1, 0), rad = (d: number) => d * Math.PI / 180;
const FIRE = new THREE.Color(1, 0.55, 0.2), at = (x: number, y: number, z: number, yaw = 0) => new M4().makeTranslation(x, y, z).multiply(new M4().makeRotationY(yaw));

export class Scenery {
  readonly group = new THREE.Group();
  readonly fires: THREE.Vector3[] = [];
  private readonly bags = new Map<Kind, Mesher>(); private readonly r: Rand; private readonly leaves: { m: THREE.Matrix4; dead: boolean }[] = []; private readonly ferns: THREE.Matrix4[] = [];
  private readonly turning: { o: THREE.Object3D; speed: number }[] = []; private readonly lamps: { s: THREE.Sprite; m: THREE.MeshStandardMaterial; when: (s: Sim) => number; k: number }[] = []; private readonly floats: { o: THREE.Object3D; y: number; p: number }[] = [];

  constructor(private readonly level: LevelDef, private readonly mats: Materials, private readonly plants: THREE.Mesh[], private readonly quality: Quality) {
    this.r = rng([...level.id].reduce((a, c) => a * 31 + c.charCodeAt(0), 7)); this.dome();
    for (const b of level.blocks) this.block(b); for (const d of level.decor) this.decor(d); this.flush(this.group); this.foliage();
  }
  private bag(k: Kind): Mesher { let b = this.bags.get(k); if (!b) this.bags.set(k, b = new Mesher()); return b; }
  private flush(to: THREE.Object3D): void { for (const [k, b] of this.bags) if (!b.empty) { const m = new THREE.Mesh(b.build(), this.mats.of(k)); m.castShadow = m.receiveShadow = true; to.add(depthFirst(m)); } this.bags.clear(); }

  private dome(): void {
    const m = this.level.mood, d = new THREE.Mesh(new THREE.SphereGeometry(300, 48, 32), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { ...AIR, tSky: { value: this.mats.sky }, uOpen: { value: m.open }, uTurn: { value: 0.61 - (Math.atan2(AIR.uSun.value.z, AIR.uSun.value.x) / (Math.PI * 2) + 0.5) } },
      vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.); gl_Position.z = gl_Position.w*.99999; }',
      fragmentShader: `varying vec3 vD; uniform sampler2D tSky, uNoise; uniform float uTurn, uOpen; ${AIR_GLSL} void main(){ vec3 d = normalize(vD); vec2 uv = vec2(fract(atan(d.z,d.x)/6.2831853+.5+uTurn), asin(clamp(abs(d.y)*.98+.012,0.,1.))/3.1415927+.5); vec3 c = pow(textureGrad(tSky, uv, vec2(.0005,0.), vec2(0.,.0005)).rgb, vec3(1.25))*mix(vec3(.85,.95,1.1), vec3(1.2,1.,.75), smoothstep(0.,1.,dot(d,uSun)));
        float s = max(dot(d,uSun),0.); float cl = texture2D(uNoise, d.xz/(abs(d.y)+.25)*.16+uTime*.0015).r; vec3 a = airAt(d)*(.75+.7*smoothstep(.35,.75,cl)); c = mix(a, c*1.15+a*.25, uOpen*smoothstep(.05,.55,d.y)); c += uSunCol*(pow(s,700.)*14.+pow(s,40.)*.5); gl_FragColor = vec4(c,1.); }` })); d.frustumCulled = false; d.renderOrder = 0.5; this.group.add(d);
    if (this.level.killY > -11.5 && ['chasm', 'void'].includes(m.sound)) for (const [y, k] of [[-13, 0.5], [-19, 0.75], [-27, 0.95]]) { const f = new THREE.Mesh(new THREE.PlaneGeometry(420, 420).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...AIR, uK: { value: k } }, vertexShader: 'varying vec3 vWp; void main(){ vec4 w = modelMatrix*vec4(position,1.); vWp = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }',
      fragmentShader: `varying vec3 vWp; uniform sampler2D uNoise; uniform float uK; ${AIR_GLSL} void main(){ vec2 p = vWp.xz; float n = texture2D(uNoise, p*.008+uTime*.004+uK).r*.6+texture2D(uNoise, p*.021-uTime*.006).g*.45; vec3 v = normalize(vWp-cameraPosition); gl_FragColor = vec4(airAt(v)*(.7+.9*smoothstep(.3,.75,n)), smoothstep(.28,.68,n)*uK*smoothstep(3.,16.,distance(vWp,cameraPosition))); }` })); f.position.y = y; f.renderOrder = 1; this.group.add(f); }
  }

  private block(b: Block): void {
    const { w, h, d } = b, r = this.r, m = at(b.x, b.y, b.z); const on = (k: Kind, x = 0, y = 0, z = 0) => { const q = this.bag(k); q.m = m.clone().multiply(at(x, y, z)); return q; };
    switch (b.look) {
      case 'hidden': break;
      case 'floor': on('paving').masonry(w, h, d, r, { paved: true }); break;
      case 'bridge': on('paving').masonry(w, h, d, r, { paved: true, tone: 1.05 }); for (const k of [-1, 1]) { const long = d > w, n = Math.floor((long ? d : w) / 1.1); for (let i = 0; i < n; i++) { if (r() < 0.22) continue; const t = ((i + 0.5) / n - 0.5) * (long ? d : w); on('stone').stone(long ? k * (w / 2 + 0.05) : t, h / 2 + 0.12, long ? t : k * (d / 2 + 0.05), long ? 0.36 : 0.95, 0.3 + r() * 0.1, long ? 0.95 : 0.36, r); } } break;
      case 'dark': on('stone').masonry(w, h, d, r, { tone: 0.62 }); break;
      case 'column': on('stone').column(w / 2, h, r, h < 6.2 && r() < 0.75); break;
      case 'stump': on('stone').column(w / 2, h, r, false); break;
      case 'beam': { on('stone').masonry(w, h, d, r, { size: 1.1, tone: 0.92 }); const s = on('stone'); s.stone(0, -h / 2 + 0.25, 0, w + 0.34, 0.5, d + 0.34, r, { bevel: 0.07 }); s.stone(0, h / 2 - 0.22, 0, w + 0.4, 0.44, d + 0.4, r, { bevel: 0.08 }); if (h > 6) { s.stone(0, -h / 2 + 4.2, 0, w + 0.22, 0.26, d + 0.22, r, { bevel: 0.06 }); on('bronze').stone(0, -h / 2 + 0.62, 0, w + 0.1, 0.16, d + 0.1, r, { bevel: 0.03, jitter: 0, tile: 1.4 }); } break; }
      case 'wall': {
        on('stone').masonry(w, h, d, r, { size: Math.max(w, h, d) > 10 ? 1.55 : 1.15 }); if (h < 3.4 || Math.min(w, d) < 0.7) break; const long = w > d, len = Math.max(w, d), n = Math.max(1, Math.round(len / 1.7));
        for (let i = 0; i < n; i++) { const t = ((i + 0.5) / n - 0.5) * len, s = on('stone'), one = (y: number, tall: number, out: number) => s.stone(long ? t : 0, y, long ? 0 : t, long ? len / n - 0.02 : w + out, tall, long ? d + out : len / n - 0.02, r, { bevel: 0.05 }); one(-h / 2 + 0.24, 0.48, 0.3); if (h > 6 && r() > 0.1) one(h / 2 - 0.2, 0.42, 0.4); if (h > 8) one(-h / 2 + 5.2, 0.26, 0.2); }
      }
    }
    if (b.root) { const q = this.bag('cliff'); q.m = at(b.x, b.y - h / 2 + 0.05, b.z); q.root(w * 0.96, d * 0.96, b.root, r); }
  }
  private solid(g: THREE.BufferGeometry, k: Kind, shadow = true): THREE.Mesh { const m = new THREE.Mesh(white(g), this.mats.of(k)); m.castShadow = m.receiveShadow = shadow; return m; }

  private decor(d: Decor): void {
    const r = this.r, much = this.quality === 'low' ? 0.45 : this.quality === 'medium' ? 0.75 : 1;
    switch (d.k) {
      case 'arch': arch(this.bag('stone'), at(d.x, d.y, d.z, rad(d.yaw ?? 0)), d.w, d.h, d.d, r); break;
      case 'fire': this.brazier(d); break;
      case 'shaft': { const w = d.warm ?? 0.5, c = new THREE.Color(0.30 + 0.12 * w, 0.30 + 0.02 * w, 0.32 - 0.16 * w).multiplyScalar(0.62), m = shaft(d.r, d.len, c); m.position.set(d.x, d.y, d.z); const g = new THREE.Group(); m.position.set(0, -d.len / 2, 0); g.add(m); g.position.set(d.x, d.y, d.z); g.rotation.set(0, rad(d.yaw ?? 0), d.tilt ?? 0); this.group.add(g); break; }
      case 'wheel': {
        const g = new THREE.Group(), m = this.solid(gear(d.r, d.teeth ?? 32, d.r > 3 ? 0.4 : 0.26, d.r > 2.2 ? 8 : 6), d.back ? 'iron' : 'bronze'), hub = this.solid(new THREE.CylinderGeometry(d.r * 0.16, d.r * 0.2, d.r > 3 ? 0.8 : 0.5, 20).rotateX(Math.PI / 2), 'bronze'), rim = this.solid(new THREE.TorusGeometry(d.r * 0.88, 0.035 + d.r * 0.01, 8, 64), 'bronze'); rim.position.z = d.r > 3 ? 0.2 : 0.13; m.add(hub, rim); g.add(m);
        g.position.set(d.x, d.y, d.z); g.rotation.set(d.tilt ? -rad(d.tilt) : 0, rad(d.yaw ?? 0), 0); this.group.add(g); this.turning.push({ o: m, speed: d.speed }); break;
      }
      case 'ivy': {
        const q = at(d.x, d.y, d.z, rad(d.yaw)), n = Math.round(d.w * 2.1 * much); for (let i = 0; i < n; i++) { let x = (r() - 0.5) * d.w; const len = d.len * (0.25 + r() * 0.85) * (1 - Math.abs(x / d.w) * 0.5), lush = 0.6 + r(); for (let y = 0; y < len; y += 0.055) { x += (r() - 0.5) * 0.07; const wide = (r() - 0.5) * 0.6 * lush * (1 - (y / len) * 0.8), s = (0.8 + r() * 0.9) * (1 - (y / len) * 0.4); this.leaves.push({ dead: !!d.dead, m: q.clone().multiply(new M4().compose(new THREE.Vector3(x + wide, 0.05 - y, 0.06 + r() * 0.14), new THREE.Quaternion().setFromEuler(new THREE.Euler(0.5 + r() * 0.7, (r() - 0.5) * 1.5, (r() - 0.5) * 1.6, 'YXZ')), new THREE.Vector3(s, s, s))) }); } } break;
      }
      case 'fern': for (let i = 0; i < d.n * much; i++) { const a = r() * 6.3, k = Math.sqrt(r()) * d.r, s = 0.8 + r() * 1.1; this.ferns.push(new M4().compose(new THREE.Vector3(d.x + Math.cos(a) * k, d.y - 0.03, d.z + Math.sin(a) * k), new THREE.Quaternion().setFromAxisAngle(Y, r() * 6.3), new THREE.Vector3(s, s, s))); } break;
      case 'rubble': for (let i = 0; i < d.n; i++) { const a = r() * 6.3, k = Math.sqrt(r()) * d.r, s = 0.12 + Math.pow(r(), 2) * 0.6, b = this.bag('stone'); b.m = at(d.x + Math.cos(a) * k, d.y + s * 0.28, d.z + Math.sin(a) * k, r() * 6).multiply(new M4().makeRotationFromEuler(new THREE.Euler((r() - 0.5) * 0.7, 0, (r() - 0.5) * 0.7))); b.stone(0, 0, 0, s * 1.3, s * 0.8, s, r, { bevel: s * 0.14, jitter: s * 0.2 }); } break;
      case 'towers': this.towers(d.n, d.near, d.far); break;
      case 'floats': this.floating(d.n, d.near, d.far); break;
      case 'banner': {
        const g = new THREE.PlaneGeometry(1.5, 4.2, 8, 20).translate(0, -2.1, 0), m = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.95 }); m.onBeforeCompile = s => { Object.assign(s.uniforms, AIR); s.vertexShader = 'varying vec2 vB; varying vec3 vWp; uniform float uTime;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vB = uv; transformed.z += sin(uTime*.9+position.y*1.3+position.x)*.07*(1.-uv.y) + sin(position.x*9.)*.035; vWp = (modelMatrix*vec4(transformed,1.)).xyz;');
          s.fragmentShader = `varying vec2 vB; varying vec3 vWp; uniform sampler2D uNoise; ${AIR_GLSL}\n` + s.fragmentShader.replace('#include <map_fragment>', `vec2 p = (vB-vec2(.5,.56))*vec2(1.5,4.2); float l = length(p), a = atan(p.y,p.x), e = smoothstep(.02,.0,abs(l-.46)-.022)+smoothstep(.02,.0,abs(l-.30)-.012)+smoothstep(.02,0.,abs(l-.38)-.05)*step(.72,cos(a*12.))+smoothstep(.03,0.,abs(p.x)-.012)*step(l,.3)*step(0.,p.y)+smoothstep(.03,0.,abs(p.y)-.012)*step(l,.2)*step(0.,p.x)+smoothstep(.012,0.,abs(abs(vB.x-.5)-.44)-.008);
            float w = texture2D(uNoise, vB*vec2(.8,2.1)).r; if (vB.y < .07+.11*w*abs(sin(vB.x*9.)) ) discard; diffuseColor.rgb = mix(vec3(.022,.045,.105), vec3(.50,.33,.12), clamp(e,0.,1.)*.9)*(.45+.95*w);`).replace('#include <dithering_fragment>', 'gl_FragColor.rgb = inAir(gl_FragColor.rgb, vWp);'); };
        const b = new THREE.Mesh(g, m), rod = this.solid(new THREE.CylinderGeometry(0.045, 0.045, 1.9, 10).rotateZ(Math.PI / 2), 'bronze'); b.castShadow = b.receiveShadow = true; const q = new THREE.Group(); b.position.z = 0.24; rod.position.z = 0.24; q.add(b, rod); q.position.set(d.x, d.y, d.z); q.rotation.y = rad(d.yaw); this.group.add(q); break;
      }
      case 'water': { const m = new THREE.Mesh(new THREE.PlaneGeometry(d.w, d.d).rotateX(-Math.PI / 2), waterMaterial()); m.position.set(d.x, d.y, d.z); this.group.add(m); const s = this.bag('stone'); for (const [x, z, w, e] of [[0, d.d / 2, d.w + 0.5, 0.25], [0, -d.d / 2, d.w + 0.5, 0.25], [d.w / 2, 0, 0.25, d.d], [-d.w / 2, 0, 0.25, d.d]]) { s.m = at(d.x + x, d.y + 0.06, d.z + z); s.stone(0, 0, 0, w, 0.24, e, r); } break; }
      case 'inlay': {
        const g = new THREE.Group(), add = (q: THREE.BufferGeometry, y = 0) => { const m = this.solid(q.rotateX(-Math.PI / 2), 'bronze'); m.castShadow = false; m.position.y = y; g.add(m); }; add(band(d.r, 0.11, 0.05)); add(band(d.r * 0.74, 0.06, 0.05)); add(band(d.r * 0.22, 0.05, 0.05)); const t = new Mesher();
        for (let i = 0; i < 60; i++) { const a = (i / 60) * Math.PI * 2, big = i % 5 === 0; t.m = new M4().makeRotationY(-a); t.stone(d.r * 0.87, 0, 0, d.r * (big ? 0.2 : 0.08), 0.045, big ? 0.07 : 0.03, r, { bevel: 0.01, jitter: 0, tile: 1 }); if (i % 15 === 0) t.stone(d.r * 0.47, 0, 0, d.r * 0.48, 0.045, 0.05, r, { bevel: 0.01, jitter: 0, tile: 1 }); } const k = new THREE.Mesh(t.build(), this.mats.of('bronze')); k.receiveShadow = true; g.add(k); g.position.set(d.x, d.y - 0.004, d.z); this.group.add(g); break;
      }
      case 'lamp': {
        const m = new THREE.MeshStandardMaterial({ color: 0x16283a, roughness: 0.1, metalness: 0.1, emissive: new THREE.Color(0.3, 0.68, 1), emissiveIntensity: 0.1 }), o = new THREE.Mesh(new THREE.SphereGeometry(0.17, 24, 16), m), ring = this.solid(new THREE.TorusGeometry(0.24, 0.045, 10, 32), 'bronze'), s = glow(new THREE.Color(0.35, 0.7, 1), 1.9, 0); const g = new THREE.Group(); g.add(o, ring, s); g.position.set(d.x, d.y, d.z); s.position.z = 0.2; this.group.add(g); this.lamps.push({ s, m, when: d.when, k: 0 });
      }
    }
  }
  private brazier(d: { x: number; y: number; z: number; stand?: boolean }): void {
    const g = new THREE.Group(), y = d.stand ? 1.25 : 0, bowl = this.solid(new THREE.LatheGeometry([[0.05, 0], [0.16, 0.02], [0.3, 0.14], [0.36, 0.28], [0.39, 0.3], [0.33, 0.27], [0.1, 0.16]].map(([a, b]) => new THREE.Vector2(a, b)), 24), 'bronze'); bowl.position.y = y; g.add(bowl);
    if (d.stand) { const p = this.solid(new THREE.CylinderGeometry(0.05, 0.07, 1.2, 10), 'bronze'), ring = this.solid(new THREE.TorusGeometry(0.11, 0.035, 8, 20).rotateX(Math.PI / 2), 'bronze'); p.position.y = 0.64; ring.position.y = 0.85; g.add(p, ring); for (let i = 0; i < 3; i++) { const l = this.solid(new THREE.CylinderGeometry(0.03, 0.045, 0.62, 8).rotateZ(1.05).translate(0.24, 0.17, 0), 'bronze'); l.rotation.y = i * 2.094; g.add(l); } }
    else { const arm = this.solid(new THREE.CylinderGeometry(0.045, 0.06, 0.9, 10), 'bronze'); arm.position.y = -0.35; g.add(arm); const c = this.solid(new THREE.SphereGeometry(0.09, 12, 10), 'bronze'); c.position.y = -0.82; g.add(c); }
    const coal = new THREE.Mesh(new THREE.SphereGeometry(0.27, 16, 8).scale(1, 0.35, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 0.42, 0.08) })); coal.position.y = y + 0.22; const f = flame(this.r() * 9), f2 = flame(this.r() * 9); f.position.y = y + 0.24; f2.position.set(0.07, y + 0.2, 0.05); f2.scale.setScalar(0.8); const h = glow(FIRE, 2.6, 0.5); h.position.y = y + 0.55; g.add(coal, f, f2, h); g.position.set(d.x, d.y, d.z); this.group.add(g); this.fires.push(new THREE.Vector3(d.x, d.y + y + 0.75, d.z));
  }
  /** Ruins standing in the mist, far too large and far too old. */
  private towers(n: number, near: number, far: number): void {
    const r = this.r, c = this.level.start.at, mid = this.level.exit.box, mx = (c[0] + mid.x) / 2, mz = (c[2] + mid.z) / 2, half = Math.abs(c[2] - mid.z) / 2, s = this.bag('stone'), many = this.quality === 'low' ? n * 0.6 : n;
    for (let i = 0; i < many; i++) {
      const a = (i / many) * Math.PI * 2 + r() * 0.25, k = near + Math.pow(r(), 1.3) * (far - near), x = mx + Math.sin(a) * k, z = mz + Math.cos(a) * (k + half * 0.75), w = 3.5 + r() * 4.5, top = 4 + r() * 24, q = at(x, 0, z, r() * 0.5); if (this.level.id === 'paradox' && z < -28 && Math.abs(x) < 24) continue;
      const put = (px: number, py: number, pz: number) => { s.m = q.clone().multiply(at(px, py, pz)); return s; }, h = top + 26; put(0, top - h / 2, 0).masonry(w, h, w, r, { size: 2.5, broken: 0.4 }); for (let y = top - 2; y > -16; y -= 6.5) put(0, y, 0).masonry(w * 1.16, 0.7, w * 1.16, r, { size: 2.2 });
      if (r() < 0.65) { const l = 7 + r() * 6, y = top - 3 - r() * 6; put(w / 2 + l / 2, y, 0).masonry(l, 1.5, w * 0.55, r, { size: 2, broken: 0.25 }); arch(s, q.clone().multiply(at(w / 2 + l / 2, y - l * 0.5 - 1.8, 0)), l * 0.84, l * 0.5 + 1.4, w * 0.5, r); put(w / 2 + l, y - 14, 0).masonry(w * 0.55, 28, w * 0.55, r, { size: 2.3 }); }
    }
  }
  private floating(n: number, near: number, far: number): void {
    const r = this.r; for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + r() * 0.4, k = near + r() * (far - near), x = Math.sin(a) * k, z = -14 + Math.cos(a) * k, y = -3 + r() * 13, w = 3 + r() * 4; if (z < -24 && Math.abs(x) < 15) continue; const g = new THREE.Group(), R = new Mesher(), S = new Mesher(), C = new Mesher(); R.m = at(0, 0, 0); R.root(w, w, 3.5 + r() * 3.5, r); S.m = at(0, 0.3, 0); S.masonry(w, 0.8, w, r, { paved: true }); for (const kx of [-1, 1]) for (const kz of [-1, 1]) if (r() < 0.55) { S.m = at(kx * (w / 2 - 0.5), 0.7 + 1, kz * (w / 2 - 0.5)); S.column(0.34, 1 + r() * 1.4, r, true); } C.m = at(0, 0.3, 0); C.bands(w + 0.1, 0.84, w + 0.1, r, 0.14, 0.14);
      for (const [m, kd] of [[R, 'cliff'], [S, 'stone'], [C, 'bronze']] as const) if (!m.empty) { const q = new THREE.Mesh(m.build(), this.mats.of(kd)); q.castShadow = this.quality === 'high'; g.add(q); } const b = this.solid(band(w * 0.33, 0.14, 0.06).rotateX(-Math.PI / 2), 'gold', false); b.position.y = 0.73; g.add(b); g.position.set(x, y, z); g.rotation.y = r() * 6; this.group.add(g); this.floats.push({ o: g, y, p: r() * 6 });
    }
  }
  private foliage(): void {
    const r = this.r, c = new THREE.Color(); if (this.leaves.length) { const m = new THREE.InstancedMesh(leafGeometry(), this.mats.of('plain'), this.leaves.length); this.leaves.forEach((l, i) => { m.setMatrixAt(i, l.m); m.setColorAt(i, l.dead ? c.setHSL(0.08 + r() * 0.04, 0.35, 0.07 + r() * 0.08) : c.setHSL(0.2 + r() * 0.09, 0.5 + r() * 0.2, 0.08 + r() * 0.13)); }); m.castShadow = this.quality === 'high'; m.receiveShadow = true; m.frustumCulled = false; this.group.add(m); }
    const kinds = this.plants.slice(0, 5); kinds.forEach((p, k) => { const list = this.ferns.filter((_, i) => i % kinds.length === k); if (!list.length) return; const m = new THREE.InstancedMesh(p.geometry, p.material, list.length); list.forEach((q, i) => m.setMatrixAt(i, q)); m.castShadow = this.quality !== 'low'; m.receiveShadow = true; m.frustumCulled = false; this.group.add(m); });
  }
  update(dt: number, time: number, sim: Sim): void {
    for (const t of this.turning) t.o.rotation.z += dt * t.speed; for (const f of this.floats) f.o.position.y = f.y + Math.sin(time * 0.3 + f.p) * 0.35;
    for (const l of this.lamps) { l.k += (l.when(sim) - l.k) * Math.min(1, dt * 12); l.m.emissiveIntensity = 0.08 + l.k * 3.4; l.s.material.opacity = l.k * 0.85; }
  }
}
/** The lit doorway out. */
export const veil = (w: number, h: number, on: { value: number }): THREE.Mesh => new THREE.Mesh(new THREE.PlaneGeometry(w, h), additive(`uniform float uOn; void main(){ vec2 p = vUv-vec2(.5,.45); float n = texture2D(uNoise, vec2(vUv.x*.5, vUv.y*.35-uTime*.045)).r, m = texture2D(uNoise, vec2(vUv.x*1.3+uTime*.02, vUv.y-uTime*.10)).g; float c = exp(-dot(p*vec2(1.5,1.1),p*vec2(1.5,1.1))*3.); gl_FragColor = vec4(mix(vec3(.30,.62,1.), vec3(1.,.97,.9), c*.8)*(.22+1.7*c*(.45+n)+.9*pow(m,3.))*smoothstep(.5,.40,abs(p.x))*uOn, 1.); }`, { uOn: on }));
