// From raw picture to film: light shafts and lamp haze through the water, contact shade, bloom, lens and colour.
import * as THREE from 'three';
import { LIB, U } from './lib.js';
const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
const eye = new THREE.Camera(), quad = new THREE.Mesh(tri); quad.frustumCulled = false;
const pass = (fragmentShader, uniforms) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: 'out vec2 vUv; void main(){ vUv = position.xy*.5+.5; gl_Position = vec4(position.xy,0.,1.); }', fragmentShader, uniforms, depthTest: false, depthWrite: false });
const target = (w, h, o = {}) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, ...o });
const T = () => ({ value: null });

export function createPost(renderer) {
  let scene, haze, soft, chain = [], W = 1, H = 1;
  const draw = (m, t) => { quad.material = m; renderer.setRenderTarget(t); renderer.render(quad, eye); };
  const hazeP = pass(LIB + /* glsl */`
    in vec2 vUv; out vec4 o; uniform sampler2D tDepth; uniform mat4 uInv; uniform vec2 uPx; uniform float uFrame, uFar, uNear;
    vec3 at(vec2 uv, float d){ vec4 q = uInv*vec4(vec3(uv,d)*2.-1.,1.); return q.xyz/q.w; }
    float lin(float d){ return uNear*uFar/(uFar-d*(uFar-uNear)); }
    void main(){
      float d = texture(tDepth,vUv).r; vec3 p = at(vUv,d), v = p-uCam; float len = min(length(v), 190.); v = normalize(v); float j = fract(ign(gl_FragCoord.xy)+uFrame*.618);
      vec3 c = vec3(0.); const int N = 11; float px = 0.;
      for (int i=0;i<N;i++){ float a = (float(i)+j)/float(N), t = len*a*a, dt = t-px; px = t; vec3 q = uCam+v*t; vec2 s = toSurface(q);
        float r = texture(uNoise, s*.0105+vec2(uTime*.005,0.)).r*texture(uNoise, s*.027-vec2(0.,uTime*.008)).g; r = smoothstep(.20,.50,r); float T = exp(-uDens*1.2*t);
        c += (uSun*.30+uUp*lum(uSun)*.75)*r*T*dt*.0038*(.35+.9*pow(max(dot(v,uSunDir)*.5+.5,0.),3.));
        vec3 h = q-uHead; float hd = length(h); h /= hd; float k = smoothstep(.80,.97,dot(h,uHeadDir))*uLamp*exp(-hd*.035)/(5.+hd*hd*.10); if (k > .0005) { float mo = .6+.9*texture(uNoise, q.xz*.05+q.y*.03+uTime*.012).r; c += vec3(.80,.95,1.)*k*T*dt*mo*.085; } }
      // round lights scatter in closed form
      for (int i=0;i<GLOWS;i++){ vec3 g = uCam-uGlow[i].xyz; float b = dot(v,g), cc = dot(g,g), s = 1./sqrt(max(cc-b*b,.6)); float I = s*(atan((len+b)*s)-atan(b*s)); c += uGlowC[i]*I*.030*uGlow[i].w*.14*exp(-uDens*sqrt(cc)); }
      // contact shade
      float z = lin(d), oc = 0.; float rad = clamp(1.5/z, .004, .12); float a0 = j*6.283;
      for (int i=0;i<6;i++){ float a = a0+float(i)*2.4, r = rad*sqrt((float(i)+.5)/6.); vec2 u = vUv+vec2(cos(a),sin(a)*uPx.x/uPx.y*1.)*vec2(uPx.y/uPx.x,1.)*r; float dz = z-lin(texture(tDepth,u).r); oc += smoothstep(.02,.6,dz)*smoothstep(4.,1.2,dz); }
      o = vec4(c, 1.-oc/6.*.8*exp(-z*.022));
    }`, { ...U, tDepth: T(), uInv: { value: new THREE.Matrix4() }, uPx: { value: new THREE.Vector2() }, uFrame: { value: 0 }, uFar: { value: 1 }, uNear: { value: 1 } });
  const blurP = pass(`precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D t; uniform vec2 uPx; void main(){ vec4 c = vec4(0.); for (int y=-2;y<2;y++) for (int x=-2;x<2;x++) c += texture(t, vUv+(vec2(x,y)+.5)*uPx*1.25); o = c/16.; }`, { t: T(), uPx: { value: new THREE.Vector2() } });
  const joinP = pass(`precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D t, h; void main(){ vec4 q = texture(h,vUv); vec3 c = texture(t,vUv).rgb*q.a + q.rgb; if (any(isnan(c)) || any(isinf(c))) c = vec3(0.); o = vec4(c, 1.); }`, { t: T(), h: T() });
  const downP = pass(`precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D t; uniform vec2 uPx; uniform float uCut; vec3 s(float x, float y){ return min(texture(t, vUv+vec2(x,y)*uPx).rgb, vec3(24.)); }
    void main(){ vec3 c = s(0.,0.)*.125 + (s(-1.,-1.)+s(1.,-1.)+s(-1.,1.)+s(1.,1.))*.125 + (s(-2.,0.)+s(2.,0.)+s(0.,-2.)+s(0.,2.))*.0625 + (s(-2.,-2.)+s(2.,-2.)+s(-2.,2.)+s(2.,2.))*.03125; float l = max(c.r,max(c.g,c.b)); o = vec4(uCut > 0. ? c*smoothstep(uCut*.4,uCut*1.6,l) : c, 1.); }`, { t: T(), uPx: { value: new THREE.Vector2() }, uCut: { value: 0 } });
  const upP = pass(`precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D t; uniform vec2 uPx; uniform float uK; void main(){ vec3 c = vec3(0.); for (int y=-1;y<2;y++) for (int x=-1;x<2;x++) c += texture(t, vUv+vec2(x,y)*uPx).rgb*float((2-abs(x))*(2-abs(y))); o = vec4(c/16.*uK, 1.); }`, { t: T(), uPx: { value: new THREE.Vector2() }, uK: { value: 1 } }); upP.blending = THREE.CustomBlending; upP.blendSrc = upP.blendDst = THREE.OneFactor;
  const lensP = pass(LIB + /* glsl */`
    in vec2 vUv; out vec4 o; uniform sampler2D t, b; uniform float uHurt, uLow, uRush, uAsp, uFade; 
    vec3 aces(vec3 x){ x *= .62; return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
    void main(){
      vec2 c = vUv-.5; float r = dot(c,c); vec2 uv = vUv + vec2(sin(vUv.y*17.+uTime*1.3), cos(vUv.x*15.+uTime*1.1))*.0011*(1.+uHurt*8.); 
      float ab = (.0016+.012*uRush+.02*uHurt)*r*4.; vec3 col = vec3(texture(t,uv-c*ab).r, texture(t,uv).g, texture(t,uv+c*ab).b);
      if (uRush > .01){ for (int i=1;i<6;i++) col += texture(t, uv-c*float(i)*.018*uRush*r*4.).rgb; col /= 6.; }
      col += texture(b,uv).rgb*.13; col = aces(col*1.25); col = mix(col, col*col*(3.-2.*col), .35); 
      col = mix(vec3(lum(col)), col, 1.14); col = mix(col, col*vec3(.93,1.,1.05), .5);
      col *= 1.-smoothstep(.12,.62,r)*.62; col = mix(col, vec3(lum(col))*vec3(.5,.6,.8), uLow*.75); col = mix(col, vec3(.75,.05,.03), uHurt*smoothstep(.05,.5,r)*.75);
      col = pow(col, vec3(1./2.2)); col += (ign(gl_FragCoord.xy+fract(uTime)*91.)-.5)*.016; o = vec4(col*uFade, 1.);
    }`, { ...U, t: T(), b: T(), uHurt: { value: 0 }, uLow: { value: 0 }, uRush: { value: 0 }, uAsp: { value: 1 }, uFade: { value: 1 } });
  let mixT;
  const api = {
    lens: lensP.uniforms, get scene() { return scene; }, get w() { return W; }, get h() { return H; },
    size(w, h) {
      W = w; H = h; for (const t of [scene, haze, soft, mixT, ...chain]) if (t) { t.depthTexture?.dispose(); t.dispose(); } const hw = Math.round(w * .4), hh = Math.round(h * .4);
      scene = target(w, h, { depthBuffer: true, samples: 4, depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType) }); haze = target(hw, hh); soft = target(hw, hh); mixT = target(w, h);
      chain = []; for (let i = 1; i < 7; i++) chain.push(target(Math.max(2, w >> i), Math.max(2, h >> i)));
    },
    run(cam, frame) {
      const u = hazeP.uniforms; u.tDepth.value = scene.depthTexture; u.uInv.value.multiplyMatrices(cam.matrixWorld, cam.projectionMatrixInverse); u.uPx.value.set(haze.width, haze.height); u.uFrame.value = frame % 64; u.uFar.value = cam.far; u.uNear.value = cam.near; draw(hazeP, haze);
      blurP.uniforms.t.value = haze.texture; blurP.uniforms.uPx.value.set(1 / haze.width, 1 / haze.height); draw(blurP, soft);
      joinP.uniforms.t.value = scene.texture; joinP.uniforms.h.value = soft.texture; draw(joinP, mixT);
      let src = mixT; chain.forEach((c, i) => { downP.uniforms.t.value = src.texture; downP.uniforms.uPx.value.set(1 / src.width, 1 / src.height); downP.uniforms.uCut.value = i ? 0 : .7; draw(downP, c); src = c; });
      const auto = renderer.autoClear; renderer.autoClear = false; for (let i = chain.length - 1; i > 0; i--) { upP.uniforms.t.value = chain[i].texture; upP.uniforms.uPx.value.set(1 / chain[i].width, 1 / chain[i].height); upP.uniforms.uK.value = .92; draw(upP, chain[i - 1]); } renderer.autoClear = auto;
      lensP.uniforms.t.value = mixT.texture; lensP.uniforms.b.value = chain[0].texture; draw(lensP, null);
    },
  };
  return api;
}
