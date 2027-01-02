// Clockwork, arches, flames, light and mist, all made in code.
import * as THREE from 'three';
import { AIR, AIR_GLSL } from './Materials';
import { Mesher, type Rand } from './Mesher';

export const BLUE = new THREE.Color(0.3, 0.68, 1), TINTS = [new THREE.Color(0.25, 0.66, 1), new THREE.Color(0.55, 0.5, 1), new THREE.Color(0.25, 0.95, 0.85)];
const PASS = 'varying vec2 vUv; varying vec3 vWp; varying vec3 vN; void main(){ vUv = uv; vec4 w = modelMatrix*vec4(position,1.); vWp = w.xyz; vN = normalize(mat3(modelMatrix)*normal); gl_Position = projectionMatrix*viewMatrix*w; }';
export const shader = (fragment: string, uniforms: Record<string, THREE.IUniform> = {}, extra: THREE.ShaderMaterialParameters = {}): THREE.ShaderMaterial => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...AIR, ...uniforms }, vertexShader: PASS, fragmentShader: `varying vec2 vUv; varying vec3 vWp; varying vec3 vN; uniform sampler2D uNoise;\n${AIR_GLSL}\n${fragment}`, ...extra });
export const additive = (fragment: string, uniforms: Record<string, THREE.IUniform> = {}): THREE.ShaderMaterial => shader(fragment, uniforms, { blending: THREE.AdditiveBlending });
const DEPTH = new THREE.MeshBasicMaterial({ colorWrite: false });
/** Lays down depth first, so stone hidden behind other stone is never lit. */
export const depthFirst = (m: THREE.Mesh): THREE.Mesh => { const d = new THREE.Mesh(m.geometry, DEPTH); d.renderOrder = -20; m.add(d); return m; };
/** Gives ready-made geometry the white vertex colours the stone and metal materials expect. */
export const white = <T extends THREE.BufferGeometry>(g: T, k = 1): T => { if (!g.getAttribute('color')) g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.getAttribute('position').count * 3).fill(k), 3)); return g; };

/** A spoked wheel with teeth, flat in x and y. Tooth 0 points along +x. */
export function gear(r: number, teeth: number, thick: number, spokes = 6): THREE.BufferGeometry {
  const s = new THREE.Shape(), pitch = (Math.PI * 2) / teeth, t = (Math.PI * r) / teeth * 1.05;
  for (let i = 0; i < teeth; i++) { const a = i * pitch; for (const [da, rr] of [[-0.30, r - t * 0.62], [-0.15, r + t * 0.5], [0.15, r + t * 0.5], [0.30, r - t * 0.62]]) { const x = Math.cos(a + da * pitch) * rr, y = Math.sin(a + da * pitch) * rr; if (!i && da === -0.30) s.moveTo(x, y); else s.lineTo(x, y); } } s.closePath();
  const out = r * 0.8, hub = r * 0.27, w = Math.min(0.42, (Math.PI * 2) / spokes * 0.28);
  for (let i = 0; i < spokes; i++) { const a = (i / spokes) * Math.PI * 2, b = ((i + 1) / spokes) * Math.PI * 2, h = new THREE.Path(), wi = Math.min((b - a) * 0.36, w * 1.7); h.absarc(0, 0, out, a + w * 0.5, b - w * 0.5, false); h.absarc(0, 0, hub, b - wi, a + wi, true); h.closePath(); s.holes.push(h); }
  const eye = new THREE.Path(); eye.absarc(0, 0, r * 0.085, 0, Math.PI * 2, true); s.holes.push(eye);
  const bev = Math.min(0.045, thick * 0.2, t * 0.18), g = new THREE.ExtrudeGeometry(s, { depth: thick - bev * 2, bevelEnabled: true, bevelSize: bev, bevelThickness: bev, bevelSegments: 1, curveSegments: Math.max(8, Math.round(36 / spokes)) }); g.translate(0, 0, -thick / 2 + bev);
  const uv = g.getAttribute('uv') as THREE.BufferAttribute; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 1.6, uv.getY(i) / 1.6); return white(g);
}
/** A flat ring with a square section. */
export function band(r: number, wide: number, thick: number, from = 0, to = Math.PI * 2): THREE.BufferGeometry {
  const s = new THREE.Shape(); s.absarc(0, 0, r + wide / 2, from, to, false); if (to - from > 6.28) { const h = new THREE.Path(); h.absarc(0, 0, r - wide / 2, 0, Math.PI * 2, true); s.holes.push(h); } else { s.absarc(0, 0, r - wide / 2, to, from, true); s.closePath(); }
  const bev = Math.min(0.03, wide * 0.15, thick * 0.3), g = new THREE.ExtrudeGeometry(s, { depth: thick - bev * 2, bevelEnabled: true, bevelSize: bev, bevelThickness: bev, bevelSegments: 1, curveSegments: 72 }); g.translate(0, 0, -thick / 2 + bev); const uv = g.getAttribute('uv') as THREE.BufferAttribute; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 1.6, uv.getY(i) / 1.6); return white(g);
}
/** Dressed arch stones round a doorway, with the corners above the curve filled in. Origin: the middle of the threshold. */
export function arch(m: Mesher, base: THREE.Matrix4, w: number, h: number, d: number, r: Rand): void {
  const R = w / 2, spring = h - R, put = (x: number, y: number, a: number, sw: number, sh: number, sd: number, tone = 1) => { m.m = base.clone().multiply(new THREE.Matrix4().makeTranslation(x, y, 0)).multiply(new THREE.Matrix4().makeRotationZ(a)); m.stone(0, 0, 0, sw, sh, sd, r, { bevel: 0.035, tone }); };
  const n = Math.max(9, Math.round((Math.PI * R) / 0.62) | 1), t = Math.min(0.62, R * 0.32); for (let i = 0; i < n; i++) { const a = ((i + 0.5) / n) * Math.PI, key = i === (n - 1) / 2; put(Math.cos(a) * (R + t / 2 - 0.1), spring + Math.sin(a) * (R + t / 2 - 0.1), a - Math.PI / 2, (Math.PI * (R + t)) / n - 0.015, t * (key ? 1.35 : 1), d + (key ? 0.16 : 0), 1.12); }
  for (const k of [-1, 1]) { const c = Math.max(2, Math.round(spring / 0.7)); for (let i = 0; i < c; i++) put(k * (R + t / 2 - 0.1), (spring * (i + 0.5)) / c, 0, t + (i % 2) * 0.12, spring / c - 0.02, d, 1.08); put(k * (R + t / 2 - 0.1), spring, 0, t + 0.24, 0.2, d + 0.14, 1.15); }
  const q = 9; for (const k of [-1, 1]) for (let i = 0; i < q; i++) { const x0 = (R * i) / q, x = x0 + R / q / 2, y = spring + Math.sqrt(Math.max(0, R * R - x * x)); if (h - y > 0.05) put(k * x, (y + h) / 2, 0, R / q, h - y + 0.05, d * 0.72, 0.85); }
}
const haloTex = (): THREE.Texture => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d')!, g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,.9)'); g.addColorStop(0.12, 'rgba(255,255,255,.42)'); g.addColorStop(0.4, 'rgba(255,255,255,.10)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); };
let halo: THREE.Texture | null = null;
export const glow = (c: THREE.Color, size: number, k = 1): THREE.Sprite => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: (halo ??= haloTex()), color: c, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: k })); s.scale.setScalar(size); return s; };

/** Tongues of flame on a card that always faces the eye. */
export const flame = (seed: number): THREE.Mesh => {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 1).translate(0, 0.42, 0), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { ...AIR, uSeed: { value: seed } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; vec3 c = (modelMatrix*vec4(0.,0.,0.,1.)).xyz; vec3 r = normalize(cross(vec3(0.,1.,0.), cameraPosition-c)); gl_Position = projectionMatrix*viewMatrix*vec4(c + r*position.x + vec3(0.,position.y,0.), 1.); }',
    fragmentShader: `varying vec2 vUv; uniform sampler2D uNoise; uniform float uTime, uSeed; void main(){ vec2 p = vec2(vUv.x-.5, vUv.y); float n = texture2D(uNoise, vec2(p.x*.55+uSeed, p.y*.42-uTime*.62)).r, m = texture2D(uNoise, vec2(p.x*1.3-uSeed, p.y*.9-uTime*1.05)).g;
      p.x += (n-.5)*.55*p.y; float w = .30*pow(max(1.-p.y,0.),.75)*smoothstep(0.,.16,p.y+.04); float f = smoothstep(w, w*.25, abs(p.x)+(m-.5)*.16*(p.y+.25)); f *= smoothstep(1.,.5,p.y+(m-.45)*.6);
      vec3 c = mix(vec3(1.9,.42,.05), vec3(3.4,1.9,.62), smoothstep(.25,1.,f)*(1.1-p.y)); gl_FragColor = vec4(c*f, 1.); }` })); m.renderOrder = 4; return m;
};
/** A beam of light with dust in it. */
export const shaft = (r: number, len: number, c: THREE.Color): THREE.Mesh => {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.62, r, len, 40, 1, true), additive(`uniform vec3 uC; void main(){ vec3 v = normalize(cameraPosition-vWp); float e = abs(dot(normalize(vN.xz+1e-4), normalize(v.xz+1e-4))); e = pow(smoothstep(0.,1.,e), 3.4); float n = texture2D(uNoise, vWp.xz*.06+vWp.y*.018+uTime*.006).r*.6+texture2D(uNoise, vWp.xy*.11-uTime*.011).g*.55;
    float d = distance(cameraPosition, vWp); gl_FragColor = vec4(uC*e*smoothstep(0.,.55,vUv.y)*smoothstep(1.,.6,vUv.y)*(.12+1.0*n*n)*.62*smoothstep(.6,5.,d), 1.); }`, { uC: { value: c } })); m.renderOrder = 3; return m;
};
export const waterMaterial = (still = 0): THREE.ShaderMaterial => shader(`uniform float uOn, uStill; void main(){ vec2 p = vWp.xz; float t = uTime; vec2 q = p*.34; float a = texture2D(uNoise, q+vec2(t*.021,t*.013)).r + texture2D(uNoise, q*2.3-vec2(t*.031,-t*.017)).g*.6, b = texture2D(uNoise, q+.37-vec2(t*.017,t*.023)).b + texture2D(uNoise, q*2.1+.11+vec2(t*.027,t*.02)).r*.6;
  vec3 n = normalize(vec3((a-.8)*.55, 1., (b-.8)*.55)), v = normalize(cameraPosition-vWp); float f = .05+.95*pow(max(0.,1.-max(dot(n,v),0.)),4.); vec3 r = reflect(-v,n); vec3 sky = uMist*(1.3+1.6*max(r.y,0.)); float s = pow(max(dot(r,uSun),0.),90.)*3.;
  vec3 c = mix(vec3(.012,.05,.062), sky, f) + s*uSunCol + vec3(.5,.75,.85)*smoothstep(.93,1.15,a*b*1.25)*.14; gl_FragColor = vec4(inAir(c, vWp), mix(.80,.96,f)); }`, { uStill: { value: still } });
/** Running water on a strip: u across, v along the flow. uOn: how far the front has come. */
export const stream = (on: { value: number }, fall = 0): THREE.ShaderMaterial => shader(`uniform float uOn, uFall; void main(){ float x = abs(vUv.x-.5)*2., y = vUv.y; float n = texture2D(uNoise, vec2(vUv.x*.5, y*.55-uTime*(.55+uFall*.5))).r, m = texture2D(uNoise, vec2(vUv.x*1.5+.3, y*1.1-uTime*(.95+uFall*.9))).g; float k = smoothstep(.42,.78,n*.55+m*.55);
  float e = smoothstep(1., .72-uFall*.25, x+(m-.5)*.5*uFall*(.3+y)); float on = smoothstep(0.,.08,uOn*1.1-y); vec3 v = normalize(cameraPosition-vWp); float f = pow(max(0.,1.-abs(dot(normalize(vN),v))),3.);
  vec3 c = mix(vec3(.05,.16,.19), vec3(.72,.90,.97), k*(.45+.5*uFall)+f*.35); gl_FragColor = vec4(inAir(c, vWp), e*on*(.45+.45*k+.2*f)*mix(1.,.9,uFall)); }`, { uOn: on, uFall: { value: fall } });
/** The blue-white image of something that is not here now. */
export const ghost = (tint: { value: THREE.Color }, k: { value: number }, o: { scan?: number; prepass?: boolean } = {}): THREE.MeshStandardMaterial => {
  const m = new THREE.MeshStandardMaterial({ color: 0, roughness: 1, transparent: true, blending: THREE.AdditiveBlending, depthWrite: !!o.prepass });
  m.onBeforeCompile = s => { Object.assign(s.uniforms, { uTint: tint, uK: k, uTime: AIR.uTime, uNoise: AIR.uNoise }); s.vertexShader = 'varying vec3 vGw;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vGw = (modelMatrix*vec4(transformed,1.)).xyz;');
    s.fragmentShader = 'varying vec3 vGw; uniform vec3 uTint; uniform float uK, uTime; uniform sampler2D uNoise;\n' + s.fragmentShader.replace('#include <dithering_fragment>', `float fr = pow(max(0.,1.-abs(dot(normalize(vNormal), normalize(vViewPosition)))), 1.9), sc = .5+.5*sin(vGw.y*${(o.scan ?? 46).toFixed(1)}-uTime*5.), nz = texture2D(uNoise, vGw.xy*.16+vec2(vGw.z*.11,-uTime*.05)).r;
      gl_FragColor = vec4((uTint*(.10+1.25*fr)+vec3(.8,.92,1.)*fr*fr*.55)*(.55+.45*sc)*(.45+1.1*nz)*uK, 1.);`); };
  m.customProgramCacheKey = () => `ghost${o.scan ?? 46}`; return m;
};
export function leafGeometry(): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0.02, 0, -0.085, -0.06, 0.03, 0.085, -0.06, 0.03, -0.06, -0.14, 0.035, 0.06, -0.14, 0.035, 0, -0.23, 0.0]), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array([0, 0.3, 1, -0.5, 0.2, 0.9, 0.5, 0.2, 0.9, -0.4, 0, 0.9, 0.4, 0, 0.9, 0, -0.3, 1]), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(12), 2)); g.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 4, 3, 5, 4]); return g;
}
