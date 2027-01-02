// From raw picture to film: contact shade, light shafts, bloom, lens and colour.
import * as THREE from 'three';
import { AIR } from './Materials';

export type Quality = 'low' | 'medium' | 'high';
const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
const pass = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>) => new THREE.ShaderMaterial({ vertexShader: 'varying vec2 vUv; void main(){ vUv = position.xy*.5+.5; gl_Position = vec4(position.xy,0.,1.); }', fragmentShader: 'varying vec2 vUv;\n' + fragmentShader, uniforms, depthTest: false, depthWrite: false });
const T = () => ({ value: null as THREE.Texture | null }), V2 = () => ({ value: new THREE.Vector2() });

export class Renderer {
  readonly gl: THREE.WebGLRenderer;
  readonly lens = { uFlash: { value: 0 }, uFade: { value: 1 }, uTurn: { value: 0 }, uDim: { value: 0 } };
  /** parts a speed test can switch off */
  readonly skip = new Set<string>();
  quality: Quality = 'high'; scale = 1;
  /** lowered by the game itself when the machine cannot keep up */
  ease = 1; width = 1; height = 1;
  private readonly quad = new THREE.Mesh(tri); private readonly eye = new THREE.Camera(); private readonly stage = new THREE.Scene();
  private main!: THREE.WebGLRenderTarget; private ao: THREE.WebGLRenderTarget[] = []; private glow: THREE.WebGLRenderTarget[] = []; private rays: THREE.WebGLRenderTarget[] = [];
  private readonly aoP = pass(`uniform sampler2D tD; uniform mat4 uInv, uProj; uniform vec2 uPx; uniform float uNear, uFar;
    vec3 at(vec2 uv){ vec4 q = uInv*vec4(vec3(uv, texture2D(tD,uv).r)*2.-1., 1.); return q.xyz/q.w; }
    void main(){ float dd = texture2D(tD,vUv).r; if (dd > .99999) { gl_FragColor = vec4(1.); return; } vec3 p = at(vUv);
      vec3 l = at(vUv-vec2(uPx.x,0.)), r = at(vUv+vec2(uPx.x,0.)), u = at(vUv+vec2(0.,uPx.y)), d = at(vUv-vec2(0.,uPx.y)); vec3 dx = abs(r.z-p.z) < abs(p.z-l.z) ? r-p : p-l, dy = abs(u.z-p.z) < abs(p.z-d.z) ? u-p : p-d; vec3 n = normalize(cross(dx,dy));
      float j = fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(.06711056,.00583715))))*6.2832, rad = 1.15, sc = rad*uProj[1][1]*.5/max(-p.z,.5), o = 0.;
      for (int i=0;i<12;i++){ float a = j+float(i)*2.39996, k = sqrt((float(i)+.5)/12.); vec2 q = vUv+vec2(cos(a)*uPx.x/uPx.y, sin(a))*min(sc,.25)*k; vec3 v = at(q)-p; float m = dot(v,v); o += max(0., dot(v,n)-.03-.0015*-p.z)/(m+.05)*smoothstep(rad*rad*1.6, 0., m); }
      gl_FragColor = vec4(clamp(1.-o*.21,0.,1.)); gl_FragColor.g = -p.z/100.; }`, { tD: T(), uInv: { value: new THREE.Matrix4() }, uProj: { value: new THREE.Matrix4() }, uPx: V2(), uNear: { value: 1 }, uFar: { value: 1 } });
  private readonly aoBlur = pass(`uniform sampler2D t; uniform vec2 uPx; void main(){ vec2 c = texture2D(t,vUv).rg; float s = c.r, w = 1.; for (int i=-3;i<=3;i++){ if (i==0) continue; vec2 q = texture2D(t,vUv+uPx*float(i)).rg; float k = exp(-abs(q.g-c.g)*60./max(c.g*8.,.3)-float(i*i)*.09); s += q.r*k; w += k; } gl_FragColor = vec4(s/w, c.g, 0., 1.); }`, { t: T(), uPx: V2() });
  private readonly down = pass(`uniform sampler2D t; uniform vec2 uPx; uniform float uCut; vec3 s(float x, float y){ vec3 q = texture2D(t, vUv+vec2(x,y)*uPx).rgb; return q.r+q.g+q.b < 1e6 && q.r+q.g+q.b > -1. ? min(q, vec3(24.)) : vec3(0.); } void main(){ vec3 c = s(0.,0.)*.125+(s(-1.,-1.)+s(1.,-1.)+s(-1.,1.)+s(1.,1.))*.125+(s(-2.,0.)+s(2.,0.)+s(0.,-2.)+s(0.,2.))*.0625+(s(-2.,-2.)+s(2.,-2.)+s(-2.,2.)+s(2.,2.))*.03125; float l = max(c.r,max(c.g,c.b)); c *= uCut > 0. ? smoothstep(uCut, uCut*2.4, l) : 1.; gl_FragColor = vec4(c,1.); }`, { t: T(), uPx: V2(), uCut: { value: 0 } });
  private readonly up = pass(`uniform sampler2D t; uniform vec2 uPx; void main(){ vec3 c = vec3(0.); for (int y=-1;y<2;y++) for (int x=-1;x<2;x++) c += texture2D(t, vUv+vec2(float(x),float(y))*uPx*1.2).rgb*(x==0?2.:1.)*(y==0?2.:1.); gl_FragColor = vec4(c/16.*.82, 1.); }`, { t: T(), uPx: V2() });
  private readonly mask = pass(`uniform sampler2D t, tD; void main(){ vec3 c = texture2D(t,vUv).rgb; gl_FragColor = vec4(texture2D(tD,vUv).r > .9999 ? min(c,vec3(5.)) : vec3(0.), 1.); }`, { t: T(), tD: T() });
  private readonly shaft = pass(`uniform sampler2D t; uniform vec2 uAt; uniform float uLen; void main(){ vec2 d = (uAt-vUv)*uLen/12.; float j = fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(.06711056,.00583715)))); vec3 c = vec3(0.); vec2 u = vUv+d*j; for (int i=0;i<12;i++){ c += texture2D(t,u).rgb; u += d; } gl_FragColor = vec4(c/12.,1.); }`, { t: T(), uAt: V2(), uLen: { value: 1 } });
  private readonly film = pass(`uniform sampler2D t, tB, tA, tR; uniform float uTime, uFlash, uFade, uTurn, uDim, uRay, uAo, uAsp;
    vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); } float lum(vec3 c){ return dot(c,vec3(.2126,.7152,.0722)); }
    void main(){ vec2 c = vUv-.5; float r = dot(c,c); vec2 uv = vUv; float w = sin(length(c*vec2(uAsp,1.))*26.-uTime*20.)*uTurn; uv += normalize(c+1e-4)*w*.010; float ab = .0011+.012*uTurn+.006*uFlash; vec3 col = vec3(texture2D(t,uv-c*ab*r*4.).r, texture2D(t,uv).g, texture2D(t,uv+c*ab*r*4.).b);
      col *= mix(1., texture2D(tA,uv).r, uAo); col += texture2D(tR,uv).rgb*uRay; col += texture2D(tB,uv).rgb*(.06+.12*uFlash); col *= 1.+uFlash*1.4;
      col = aces(col*.92); col = mix(vec3(lum(col)), col, 1.22); col = mix(col, col*col*(3.-2.*col), .42); col = mix(col*vec3(.94,.99,1.07), col*vec3(1.05,1.,.93), smoothstep(.1,.7,lum(col)));
      col *= 1.-smoothstep(.16,.75,r)*.62; col = mix(col, vec3(lum(col))*.35, uDim); col = pow(max(col,0.), vec3(1./2.2)); col += (fract(52.9829189*fract(dot(gl_FragCoord.xy+fract(uTime)*83., vec2(.06711056,.00583715))))-.5)*.012; gl_FragColor = vec4(col*uFade,1.); }`,
    { ...this.lens, uTime: AIR.uTime, t: T(), tB: T(), tA: T(), tR: T(), uRay: { value: 0 }, uAo: { value: 1 }, uAsp: { value: 1 } });

  constructor(canvas: HTMLCanvasElement) {
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: false, depth: false, powerPreference: 'high-performance' });
    this.gl.toneMapping = THREE.NoToneMapping; this.gl.outputColorSpace = THREE.LinearSRGBColorSpace; this.gl.shadowMap.enabled = true; this.gl.shadowMap.type = THREE.PCFShadowMap; this.gl.info.autoReset = false; this.quad.frustumCulled = false; this.stage.add(this.quad);
    if (!this.gl.getContext().getExtension('EXT_color_buffer_float') && !this.gl.getContext().getExtension('EXT_color_buffer_half_float')) throw new Error('This device cannot draw in high range');
  }
  private target(w: number, h: number, o: THREE.RenderTargetOptions = {}): THREE.WebGLRenderTarget { return new THREE.WebGLRenderTarget(Math.max(2, w | 0), Math.max(2, h | 0), { type: THREE.HalfFloatType, depthBuffer: false, ...o }); }
  resize(cssW: number, cssH: number): void {
    const cap = this.quality === 'high' ? 1.5 : this.quality === 'medium' ? 1 : 0.8, most = this.quality === 'high' ? 3.4e6 : this.quality === 'medium' ? 1.7e6 : 1.1e6; let k = Math.min(devicePixelRatio, cap) * (this.quality === 'medium' ? 0.86 : 1) * this.scale * this.ease; k = Math.min(k, Math.sqrt(most / (cssW * cssH)));
    const w = Math.round(cssW * k), h = Math.round(cssH * k); if (w === this.width && h === this.height && this.main && this.main.samples === this.samples) return;
    this.width = w; this.height = h; this.gl.setPixelRatio(1); this.gl.setSize(w, h, false);
    for (const t of [this.main, ...this.ao, ...this.glow, ...this.rays]) { t?.depthTexture?.dispose(); t?.dispose(); }
    this.main = this.target(w, h, { depthBuffer: true, samples: this.samples }); this.main.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    this.ao = [0, 1].map(() => this.target(w / 2, h / 2)); this.glow = [2, 4, 8, 16, 32, 64].map(d => this.target(w / d, h / d)); this.rays = [0, 1].map(() => this.target(w / 4, h / 4));
  }
  private get samples(): number { return this.quality === 'low' ? 0 : 2; }
  private draw(m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null): void { this.quad.material = m; this.gl.setRenderTarget(to); this.gl.render(this.stage, this.eye); }
  render(scene: THREE.Scene, cam: THREE.PerspectiveCamera): void {
    const G = this.gl; G.info.reset(); cam.aspect = this.width / this.height; cam.updateProjectionMatrix();
    G.setRenderTarget(this.main); G.render(scene, cam); const px = (m: THREE.ShaderMaterial, t: THREE.WebGLRenderTarget) => (m.uniforms.uPx.value as THREE.Vector2).set(1 / t.width, 1 / t.height);
    const low = this.quality === 'low', u = this.film.uniforms, D = this.main.depthTexture;
    if (!low && !this.skip.has('ao')) {
      const a = this.aoP.uniforms; a.tD.value = D; (a.uInv.value as THREE.Matrix4).copy(cam.projectionMatrixInverse); (a.uProj.value as THREE.Matrix4).copy(cam.projectionMatrix); px(this.aoP, this.ao[0]); this.draw(this.aoP, this.ao[0]);
      const b = this.aoBlur.uniforms; b.t.value = this.ao[0].texture; b.uPx.value.set(1 / this.ao[0].width, 0); this.draw(this.aoBlur, this.ao[1]); b.t.value = this.ao[1].texture; b.uPx.value.set(0, 1 / this.ao[0].height); this.draw(this.aoBlur, this.ao[0]);
    }
    let from: THREE.WebGLRenderTarget = this.main; if (!this.skip.has('bloom')) this.glow.forEach((g, i) => { this.down.uniforms.t.value = from.texture; this.down.uniforms.uCut.value = i ? 0 : 1.1; px(this.down, from); this.draw(this.down, g); from = g; });
    G.autoClear = false; this.up.blending = THREE.AdditiveBlending; this.up.transparent = true; for (let i = this.glow.length - 1; i > 0; i--) { this.up.uniforms.t.value = this.glow[i].texture; px(this.up, this.glow[i]); this.draw(this.up, this.glow[i - 1]); } G.autoClear = true;
    const s = AIR.uSun.value.clone().multiplyScalar(500).add(cam.getWorldPosition(new THREE.Vector3())).project(cam), ahead = cam.getWorldDirection(new THREE.Vector3()).dot(AIR.uSun.value), k = low ? 0 : Math.max(0, ahead - 0.35) * 1.3; u.uRay.value = k * 0.2;
    if (k > 0 && !this.skip.has('rays')) { this.mask.uniforms.t.value = this.main.texture; this.mask.uniforms.tD.value = D; this.draw(this.mask, this.rays[0]); const v = this.shaft.uniforms; v.uAt.value.set(s.x * 0.5 + 0.5, s.y * 0.5 + 0.5); v.t.value = this.rays[0].texture; v.uLen.value = 0.85; this.draw(this.shaft, this.rays[1]); v.t.value = this.rays[1].texture; v.uLen.value = 0.12; this.draw(this.shaft, this.rays[0]); }
    u.t.value = this.main.texture; u.tB.value = this.glow[0].texture; u.tA.value = this.ao[0].texture; u.tR.value = this.rays[0].texture; u.uAo.value = low ? 0 : 1; u.uAsp.value = this.width / this.height; this.draw(this.film, null);
  }
}
