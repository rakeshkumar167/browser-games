// Shared by every material: time, camera, the suns, noise and the night sky.
import * as THREE from 'three';
export const U = {
  uTime: { value: 0 }, uCam: { value: new THREE.Vector3() }, uNoise: { value: null }, uSky: { value: null },
  uSunP: { value: [new THREE.Vector3(), new THREE.Vector3()] }, uSunC: { value: [new THREE.Vector3(1, 1, 1), new THREE.Vector3()] }, uTintA: { value: new THREE.Vector3(.05, .1, .3) }, uShip: { value: new THREE.Vector3() }, uFire: { value: 0 }, uHole: { value: new THREE.Vector4() },
};
export const LIB = /* glsl */`
precision highp float; precision highp int; precision highp samplerCube;
uniform vec4 uHole; uniform float uTime, uFire; uniform vec3 uCam, uSunP[2], uSunC[2], uTintA, uShip; uniform sampler2D uNoise; uniform samplerCube uSky;
float sat(float x){ return clamp(x,0.,1.); } float lum(vec3 c){ return dot(c, vec3(.2126,.7152,.0722)); }
float ign(vec2 p){ return fract(52.9829189*fract(dot(p, vec2(.06711056,.00583715)))); }
float h13(vec3 p){ p = fract(p*.1031); p += dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
vec4 tri(vec3 p, vec3 n){ vec3 w = pow(abs(n), vec3(6.)); w /= w.x+w.y+w.z; return texture(uNoise,p.zy)*w.x + texture(uNoise,p.xz+.37)*w.y + texture(uNoise,p.xy+.71)*w.z; }
vec3 stars(vec3 d){ vec3 c = vec3(0.); for (int k=0;k<2;k++){ float s = k == 0 ? 90. : 210.; vec3 q = d*s, i = floor(q); float r = h13(i+float(k)*7.); if (r > (k == 0 ? .985 : .978)) { vec3 o = vec3(h13(i+3.),h13(i+11.),h13(i+23.))*.6+.2; vec3 e = q-i-o; float m = dot(e,e), b = pow(fract(r*917.),6.)*7.+.35, tw = .8+.2*sin(uTime*(1.+3.*fract(r*77.))+r*400.); c += mix(vec3(1.,.72,.5),vec3(.6,.78,1.),fract(r*331.))*b*tw*(smoothstep(.022,.0,m)+.22*smoothstep(.11,.0,m)*step(1.5,b)); } } return c; }
vec3 skyAt(vec3 d){ vec3 n = texture(uSky,d).rgb; return n + stars(d)*(1.-sat(lum(n)*2.2)); }
float unhidden(vec3 p){ if (uHole.w <= 0.) return 1.; vec3 d = p-uCam, e = uHole.xyz-uCam; float l = length(d), t = dot(e,d)/l; return t > l ? 1. : smoothstep(uHole.w*2.7, uHole.w*6., length(e-d/l*t)); }
vec3 bump(vec3 p, vec3 n, float h){ return n; }
`;
export const FRAG = LIB.replace('vec3 bump(vec3 p, vec3 n, float h){ return n; }', 'vec3 bump(vec3 p, vec3 n, float h){ vec3 a = dFdx(p), b = dFdy(p), r = cross(b,n), s = cross(n,a); float d = dot(a,r); return normalize(abs(d)*n - sign(d)*(dFdx(h)*r + dFdy(h)*s)); }');
export const mat = (o, extra = {}) => new THREE.ShaderMaterial({ ...o, vertexShader: LIB + o.vertexShader, fragmentShader: FRAG + o.fragmentShader, glslVersion: THREE.GLSL3, uniforms: { ...U, ...extra } });
export const WORLD_V = 'out vec3 vP, vN, vL; void main(){ vec4 w = modelMatrix*vec4(position,1.); vP = w.xyz; vL = position; vN = normalize(mat3(modelMatrix)*normal); gl_Position = projectionMatrix*viewMatrix*w; }';
const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
const eye = new THREE.Camera(), quad = new THREE.Mesh(tri); quad.frustumCulled = false;
export const pass = (fragmentShader, uniforms = {}) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: 'out vec2 vUv; void main(){ vUv = position.xy*.5+.5; gl_Position = vec4(position.xy,0.,1.); }', fragmentShader, uniforms, depthTest: false, depthWrite: false });
export const draw = (r, m, t, face = 0) => { quad.material = m; r.setRenderTarget(t, face); r.render(quad, eye); };
export const target = (w, h, o = {}) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, ...o });

/** A tiling noise picture: r soft, g broad, b cells (0 at their borders), a crater bowls. */
export function makeNoise(n = 512) {
  const d = new Uint8Array(n * n * 4), R = (s => () => (s = s * 16807 % 2147483647) / 2147483647)(91), P = Array.from({ length: 4096 }, R), H = (x, y, p, o) => P[((x % p + p) % p + ((y % p + p) % p) * 57 + o * 911) & 4095];
  const val = (x, y, p, o) => { const i = Math.floor(x), j = Math.floor(y); let f = x - i, g = y - j; f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g); const a = H(i, j, p, o), b = H(i + 1, j, p, o), c = H(i, j + 1, p, o), e = H(i + 1, j + 1, p, o); return a + (b - a) * f + (c - a) * g + (a - b - c + e) * f * g; };
  const cells = Array.from({ length: 144 }, (_, i) => [(i % 12 + R()) / 12, (Math.floor(i / 12) + R()) / 12, R()]);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = x / n, v = y / n; let a = 0, b = 0, k = .5; for (let o = 0, p = 6; o < 6; o++, p *= 2, k *= .55) { a += k * val(u * p, v * p, p, o); if (o < 3) b += k * val(u * p / 2, v * p / 2, p / 2, o + 7); }
    let m = 9, m2 = 9, bowl = .5; const ci = Math.floor(u * 12), cj = Math.floor(v * 12); for (let j = -2; j < 3; j++) for (let i = -2; i < 3; i++) { const xi = ci + i, yj = cj + j, q = cells[(xi + 12) % 12 + (yj + 12) % 12 * 12], e = Math.hypot(u - q[0] - Math.floor(xi / 12), v - q[1] - Math.floor(yj / 12)) * 12, r = .2 + q[2] ** 2 * .75; if (e < m) { m2 = m; m = e; } else if (e < m2) m2 = e; if (e < r * 1.35) { const t = e / r; bowl += t < 1 ? (t * t - .72) * .42 : .12 * (1.35 - t) / .35; } }
    const i = (y * n + x) * 4; d[i] = Math.min(255, a * 255); d[i + 1] = Math.min(255, b * 262); d[i + 2] = Math.min(255, (m2 - m) * 255); d[i + 3] = Math.max(0, Math.min(255, bowl * 255));
  }
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; U.uNoise.value = t;
}
/** The nebula of a system, painted once into a cube around everything. */
export function createSky(renderer) {
  const cube = new THREE.WebGLCubeRenderTarget(768, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); U.uSky.value = cube.texture;
  const m = pass(/* glsl */`precision highp float; in vec2 vUv; out vec4 o; uniform int uFace; uniform vec3 uA, uB, uC; uniform float uSeed;
    float h(vec3 p){ p = fract(p*.1031); p += dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
    float n(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*f*(f*(f*6.-15.)+10.); return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z); }
    float f(vec3 p){ float a = 0., k = .5; for (int i=0;i<7;i++){ a += k*n(p); p = p*2.03+17.1; k *= .52; } return a; }
    void main(){ vec2 c = vUv*2.-1.; vec3 d = uFace == 0 ? vec3(1.,-c.y,-c.x) : uFace == 1 ? vec3(-1.,-c.y,c.x) : uFace == 2 ? vec3(c.x,1.,c.y) : uFace == 3 ? vec3(c.x,-1.,-c.y) : uFace == 4 ? vec3(c.x,-c.y,1.) : vec3(-c.x,-c.y,-1.); d = normalize(d);
      vec3 p = d*1.7+uSeed, w = vec3(f(p+3.1), f(p+9.7), f(p+15.3))-.5; vec3 q = p+w*2.1; float a = f(q), b = f(q*1.9+w*1.4+5.), e = f(q*4.6+w*2.+9.);
      vec3 ax = normalize(vec3(.35,1.,.25*sin(uSeed))); float band = exp(-pow(dot(d,ax)*2.1+w.x*.9,2.)); 
      float dens = smoothstep(.40,.78,a)*(.35+band*1.1), fil = pow(1.-abs(b*2.-1.),7.)*smoothstep(.38,.65,a), dust = smoothstep(.46,.66,f(q*2.4-w*1.8+21.));
      vec3 col = uA*.055 + uA*dens*.5 + uB*pow(dens,1.6)*1.15*(.5+b) + uC*pow(smoothstep(.45,.85,b),2.)*dens*1.5 + mix(uB,uC,b)*fil*band*1.2; col += mix(uC,vec3(1.),.35)*pow(max(a*b*e*6.2-.62,0.),2.)*band*1.6;
      col *= 1.-dust*.80*smoothstep(.05,.6,dens+band*.4); float hz = exp(-abs(d.y+.05)*3.); col += uB*.045*hz; 
      float far = pow(h(floor(d*420.)),90.)*band; col += vec3(.8,.85,1.)*far*.35; o = vec4(max(col,0.)*.40,1.); }`, { uFace: { value: 0 }, uA: { value: new THREE.Vector3() }, uB: { value: new THREE.Vector3() }, uC: { value: new THREE.Vector3() }, uSeed: { value: 0 } });
  return { paint(cols, seed) { ['uA', 'uB', 'uC'].forEach((k, i) => m.uniforms[k].value.fromArray(cols[i])); U.uTintA.value.fromArray(cols[1]); m.uniforms.uSeed.value = seed * 3.7 + 1.3; cube.texture.generateMipmaps = false; for (let i = 0; i < 6; i++) { if (i === 5) cube.texture.generateMipmaps = true; m.uniforms.uFace.value = i; draw(renderer, m, cube, i); } renderer.setRenderTarget(null); } };
}
/** A line of constant width on screen, along points on the plane. */
export class Ribbon {
  constructor(scene, n, frag, o = {}) { this.n = n; const g = new THREE.BufferGeometry(), S = new Float32Array(n * 4), I = []; this.p = new Float32Array(n * 6); this.q = new Float32Array(n * 6); for (let i = 0; i < n; i++) { S.set([i / (n - 1), -1, i / (n - 1), 1], i * 4); if (i < n - 1) { const a = i * 2; I.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); } } g.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); g.setAttribute('aN', new THREE.BufferAttribute(this.q, 3)); g.setAttribute('aS', new THREE.BufferAttribute(S, 2)); g.setIndex(I);
    this.u = { uW: { value: o.width || 3 }, uRes: Ribbon.res, uCol: { value: new THREE.Vector3(...(o.color || [1, 1, 1])) }, uK: { value: 1 } }; this.mesh = new THREE.Mesh(g, mat({ transparent: true, depthWrite: false, depthTest: o.depth ?? true, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: `in vec3 aN; in vec2 aS; out vec2 vS; out vec3 vP; uniform float uW; uniform vec2 uRes; void main(){ mat4 M = projectionMatrix*modelViewMatrix; vec4 a = M*vec4(position,1.), b = M*vec4(aN,1.); vec2 d = (b.xy/max(b.w,.1)-a.xy/max(a.w,.1))*uRes; d = length(d) > 1e-5 ? normalize(d) : vec2(1.,0.); float w = ${o.world ? 'uW*projectionMatrix[1][1]*uRes.y*.5/max(a.w,1.)*(' + o.world + ')' : 'uW'}; a.xy += vec2(-d.y,d.x)*aS.y*w/uRes*a.w; vS = aS; vP = (modelMatrix*vec4(position,1.)).xyz; gl_Position = a; }`, fragmentShader: 'in vec2 vS; in vec3 vP; out vec4 o; uniform vec3 uCol; uniform float uK; ' + frag }, this.u)); this.mesh.frustumCulled = false; this.mesh.renderOrder = o.order ?? 5; scene.add(this.mesh); }
  /** f(i) -> [x, y, z] */
  set(f, count = this.n) { let last = f(0), i = 0; for (; i < count; i++) { const a = f(i); this.p.set(a, i * 6); this.p.set(a, i * 6 + 3); if (i) { this.q.set(a, i * 6 - 6); this.q.set(a, i * 6 - 3); } last = a; } const j = (count - 1) * 6; if (count > 1) { const b = [0, 1, 2].map(k => last[k] * 2 - this.p[j - 6 + k]); this.q.set(b, j); this.q.set(b, j + 3); } this.mesh.geometry.setDrawRange(0, Math.max(0, (count - 1) * 6)); this.mesh.geometry.attributes.position.needsUpdate = true; this.mesh.geometry.attributes.aN.needsUpdate = true; }
}
Ribbon.res = { value: new THREE.Vector2(1, 1) };
