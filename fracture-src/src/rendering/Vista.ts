// Everything beyond the chamber: sky, the sea of mist, floating ruins, waterfalls and the great ring.
import * as THREE from 'three';
import type { LevelDef } from '../levels/types';
import { AIR, AIR_GLSL, type Materials } from './Materials';
import { Mesher, rng } from './Mesher';
import { additive, depthFirst, leaf, leafMaterial } from './LevelView';

export class Vista {
  readonly group = new THREE.Group();
  private readonly dome: THREE.Mesh;
  private readonly ring = new THREE.Group();
  constructor(private readonly level: LevelDef, mats: Materials, quality: 'low' | 'medium' | 'high') {
    const az = level.sun[0] * Math.PI / 180, el = level.sun[1] * Math.PI / 180, sun = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)); AIR.uSun.value.copy(sun);
    AIR.uMistK.value = level.indoor ? 0.35 : 1; AIR.uMistY.value = -11;
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 32), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { ...AIR, tSky: { value: mats.sky }, uTurn: { value: 0.61 - (Math.atan2(sun.z, sun.x) / (Math.PI * 2) + 0.5) } },
      vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.); gl_Position.z = gl_Position.w*.99999; }',
      fragmentShader: `varying vec3 vD; uniform sampler2D tSky; uniform float uTurn; ${AIR_GLSL}
        void main(){ vec3 d = normalize(vD); vec2 uv = vec2(fract(atan(d.z,d.x)/6.2831853+.5+uTurn), asin(clamp(abs(d.y)*.98+.012,0.,1.))/3.1415927+.5);
        vec3 c = textureGrad(tSky, uv, vec2(.0005,0.), vec2(0.,.0005)).rgb; c = pow(c, vec3(1.35))*1.3*mix(vec3(.86,.95,1.1), vec3(1.25,.98,.72), smoothstep(-.1,.95,dot(d,uSun))); float s = max(dot(d,uSun),0.);
        c += uSunCol*(pow(s,900.)*26. + pow(s,60.)*.9 + pow(s,8.)*.30); c = mix(c, airAt(d), smoothstep(.16,-.05,d.y)); gl_FragColor = vec4(c,1.); }` }));
    this.dome.frustumCulled = false; this.dome.renderOrder = -10; this.group.add(this.dome);
    const mist = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1400, 1, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: AIR, vertexShader: 'varying vec3 vWp; void main(){ vec4 w = modelMatrix*vec4(position,1.); vWp = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }',
      fragmentShader: `varying vec3 vWp; uniform sampler2D uNoise; ${AIR_GLSL} void main(){ vec2 p = vWp.xz; float n = texture2D(uNoise, p*.0016+uTime*.0012).r*.6 + texture2D(uNoise, p*.0051-uTime*.002).g*.4; vec3 v = normalize(vWp-cameraPosition); vec3 c = airAt(v)*(.75+.75*smoothstep(.35,.7,n)); gl_FragColor = vec4(c, smoothstep(.2,.55,n)*.92); }` }));
    mist.position.y = -38; this.group.add(mist);
    this.islands(mats, quality, sun); this.greatRing(mats, sun);
  }
  private islands(mats: Materials, quality: string, sun: THREE.Vector3): void {
    const L = this.level, r = rng(L.id.length * 53 + 7), rock = new Mesher(), stone = new Mesher(), falls: THREE.Mesh[] = [], leaves: THREE.Matrix4[] = [], b = L.bounds, n = quality === 'low' ? 9 : 17;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + r() * 0.3, near = i % 3 === 0, dist = (near ? 38 : 85) + r() * (near ? 26 : 120), x = b.p[0] + Math.sin(a) * (b.s[0] * 0.42 + dist), z = b.p[2] + Math.cos(a) * (b.s[2] * 0.5 + dist), y = -14 + r() * (near ? 22 : 44), w = 13 + r() * (near ? 16 : 34), d = 13 + r() * (near ? 14 : 28);
      if (new THREE.Vector3(x - b.p[0], 0, z - b.p[2]).normalize().dot(new THREE.Vector3(sun.x, 0, sun.z).normalize()) > 0.975) continue;
      const m = new THREE.Matrix4().makeRotationY(r() * 3); m.setPosition(x, y, z); const at = (px: number, py: number, pz: number) => m.clone().multiply(new THREE.Matrix4().makeTranslation(px, py, pz));
      rock.m = m; rock.root(w, d, 16 + r() * 26, r); stone.m = at(0, 0.3, 0); stone.masonry(w * 0.94, 1.2, d * 0.94, r, { size: 3.2 });
      const towers = 2 + Math.floor(r() * 4);
      for (let k = 0; k < towers; k++) {
        const tw = 3 + r() * 4.5, th = 6 + r() * (k ? 13 : 26), tx = (r() - 0.5) * (w - tw) * 0.8, tz = (r() - 0.5) * (d - tw) * 0.8; stone.m = at(tx, 0.9 + th / 2, tz); stone.masonry(tw, th, tw, r, { size: 2.6, broken: 0.35 });
        if (r() < 0.6) { stone.m = at(tx, 0.9 + th * 0.62, tz); stone.masonry(tw * 1.25, 0.9, tw * 1.25, r, { size: 2.4 }); }
        if (r() < 0.5) { const l = 5 + r() * 8; stone.m = at(tx + tw / 2 + l / 2, th * 0.5, tz); stone.masonry(l, 1.1, 2.2, r, { size: 2.2, broken: 0.2 }); stone.m = at(tx + tw / 2 + l, th * 0.25, tz); stone.masonry(1.8, th * 0.5, 1.8, r, { size: 2 }); }
      }
      if (quality !== 'low') for (let t = 0; t < 3 + r() * 5; t++) { const c = new THREE.Vector3((r() - 0.5) * w * 0.9, 1, (r() - 0.5) * d * 0.9), tall = 2.5 + r() * 4, wide = 1.6 + r() * 2.2; for (let q = 0; q < (near ? 170 : 70); q++) { const u = r() * 6.3, v = Math.acos(2 * r() - 1), k = Math.cbrt(r()) * wide, s = near ? 4 + r() * 3 : 7 + r() * 5; leaves.push(at(c.x + Math.sin(v) * Math.cos(u) * k, c.y + tall + Math.cos(v) * k * 0.65, c.z + Math.sin(v) * Math.sin(u) * k).multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(r() * 3, r() * 6, r() * 3))).scale(new THREE.Vector3(s, s, s))); } rock.m = at(c.x, tall / 2, c.z); rock.stone(0, 0, 0, 0.3, tall + 1, 0.3, r, { bevel: 0.1, tone: 0.5 }); }
      if (r() < 0.55) { const h = 40, f = new THREE.Mesh(new THREE.PlaneGeometry(2.5 + r() * 3.5, h, 1, 1), waterfall()); f.position.set(x, y - h / 2 + 0.8, z).addScaledVector(new THREE.Vector3(b.p[0] - x, 0, b.p[2] - z).normalize(), Math.min(w, d) * 0.5); f.lookAt(b.p[0], f.position.y, b.p[2]); falls.push(f); }
    }
    for (const [g, mt] of [[rock, mats.cliff], [stone, mats.stone]] as const) if (!g.empty) { const m = new THREE.Mesh(g.build(), mt); m.frustumCulled = false; this.group.add(depthFirst(m)); }
    if (leaves.length) { const m = new THREE.InstancedMesh(leaf(), leafMaterial(), leaves.length), c = new THREE.Color(); leaves.forEach((q, i) => { m.setMatrixAt(i, q); m.setColorAt(i, c.setHSL(0.17 + r() * 0.1, 0.45, 0.1 + r() * 0.12)); }); m.frustumCulled = false; this.group.add(m); }
    this.group.add(...falls);
  }
  /** The ring stands under the sun, in every chamber, and is where the last one ends. */
  private greatRing(mats: Materials, sun: THREE.Vector3): void {
    const r = rng(5), s = new Mesher(), m = new Mesher(), last = this.level.id === 'the-escape', R = last ? 9 : 40, k = last ? 0.42 : 1.6;
    for (let i = 0; i < 44; i++) { const a = (i / 44) * Math.PI * 2, gone = !last && i > 6 && i < 9; if (gone) continue; const q = new THREE.Matrix4().makeRotationZ(a).multiply(new THREE.Matrix4().makeTranslation(R, 0, 0)); s.m = q; s.stone(0, 0, 0, 3.6 * k, (Math.PI * 2 * R) / 44 * 0.97, 3.4 * k, r, { bevel: 0.1 * k, jitter: 0.05 * k, tile: 6 }); m.m = q; m.stone(-1.95 * k, 0, 0, 0.35 * k, (Math.PI * 2 * R) / 44, 2.2 * k, r, { bevel: 0.05, tile: 4 }); m.stone(0, 0, 1.75 * k, 1.1 * k, (Math.PI * 2 * R) / 44 * 0.7, 0.25 * k, r, { bevel: 0.05, tile: 4 }); if (i % 4 === 0) s.stone(2.4 * k, 0, 0, 1.8 * k, 1.6 * k, 4.2 * k, r, { bevel: 0.12 * k, tile: 6 }); }
    this.ring.add(new THREE.Mesh(s.build(), mats.stone), new THREE.Mesh(m.build(), mats.gold({ value: last ? 1.1 : 0.7 })));
    if (last) { this.ring.position.set(0, 35, -131.5); const v = new THREE.Mesh(new THREE.CircleGeometry(R - 0.8, 64), additive(`void main(){ vec2 p = vUv-.5; float d = length(p)*2., a = atan(p.y,p.x); float n = texture2D(uNoise, vec2(a*.32+d*.5-uTime*.03, d*.6-uTime*.08)).r; float g = pow(n,2.)*2.4*smoothstep(1.,.75,d); gl_FragColor = vec4(mix(vec3(1.,.6,.25),vec3(.5,.8,1.),n)*g*(.5+1.2*(1.-d)),1.); }`)); this.ring.add(v); }
    else { const b = this.level.bounds, f = new THREE.Vector3(sun.x, 0, sun.z).normalize(); this.ring.position.set(b.p[0], 24, b.p[2]).addScaledVector(f, 175); this.ring.lookAt(b.p[0], 24, b.p[2]); const p = new Mesher(); p.m = new THREE.Matrix4().makeTranslation(0, -46, 0); p.root(58, 34, 30, r); const base = new THREE.Mesh(p.build(), mats.cliff); this.ring.add(base); }
    this.ring.children.forEach(c => { c.frustumCulled = false; }); this.group.add(this.ring);
  }
  update(dt: number): void { if (this.level.id !== 'the-escape') { this.ring.children[0].rotation.z += dt * 0.012; this.ring.children[1].rotation.z += dt * 0.012; } }
  dispose(): void { this.group.traverse(o => { const m = o as THREE.Mesh; m.geometry?.dispose(); }); }
}
const waterfall = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: AIR, vertexShader: 'varying vec2 vUv; varying vec3 vWp; void main(){ vUv = uv; vec4 w = modelMatrix*vec4(position,1.); vWp = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }',
  fragmentShader: `varying vec2 vUv; varying vec3 vWp; uniform sampler2D uNoise; ${AIR_GLSL} void main(){ float x = vUv.x-.5, t = uTime*.35; float n = texture2D(uNoise, vec2(vUv.x*.6, vUv.y*1.6+t)).r*.6 + texture2D(uNoise, vec2(vUv.x*1.9, vUv.y*3.2+t*1.7)).g*.5; float e = smoothstep(.5,.2,abs(x)+(n-.5)*.35*(1.4-vUv.y)); vec3 c = mix(vec3(.55,.68,.8), vec3(1.), smoothstep(.4,.75,n))*1.05; gl_FragColor = vec4(inAir(c, vWp), e*(.35+.65*smoothstep(.3,.65,n))*smoothstep(0.,.35,vUv.y)); }` });
