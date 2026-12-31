// Sky, black hole, glow and lens. The hole is traced: every ray near it is bent by its pull, step by step.
import * as THREE from 'three';
import { FRAG as LIB, U, pass, draw, target } from './lib.js';
const T = () => ({ value: null });
export function createPost(renderer) {
  let scene, sky, chain = [], W = 1, H = 1; const M4 = () => ({ value: new THREE.Matrix4() });
  const skyP = pass(LIB + /* glsl */`in vec2 vUv; out vec4 o; uniform sampler2D t, tDepth; uniform mat4 uInv, uVP; uniform float uDisc;
    vec3 at(vec2 uv, float d){ vec4 q = uInv*vec4(vec3(uv,d)*2.-1.,1.); return q.xyz/q.w; }
    vec4 disc(vec3 p, vec3 d, float rs){ float r = length(p.xz)/rs; if (r < 2.7 || r > 8.6) return vec4(0.); float a = atan(p.z,p.x), w = 5.2/pow(r,1.5), t = uTime*w*.55; vec2 q = vec2(cos(a-t),sin(a-t)); vec2 q2 = vec2(cos(a-t*1.0+r*1.6),sin(a-t*1.0+r*1.6)); float n = texture(uNoise, q2*r*.045+.3).r*.65+texture(uNoise, q*r*.16).r*.5; float lane = texture(uNoise, vec2(r*.33,.37)).r; n = pow(n*(.55+.8*lane), 2.3)*2.6;
      vec3 vel = normalize(vec3(-p.z,0.,p.x)); float dop = pow(1./max(1.-dot(vel,-d)*.52/sqrt(r*.36),.2), 2.6); float heat = pow(3./r,1.7); vec3 c = mix(vec3(1.,.24,.05), vec3(1.,.70,.36), sat(heat*1.2)); c = mix(c, vec3(.85,.92,1.), sat(heat*dop*.45-.35)); float e = smoothstep(2.7,3.2,r)*smoothstep(8.6,5.4,r); return vec4(c*n*heat*min(dop,2.6)*2.3*e, sat(n*1.1)*e); }
    void main(){ float z = texture(tDepth,vUv).r; vec3 p = at(vUv,.5), v = normalize(p-uCam), raw = texture(t,vUv).rgb; bool solid = z < 1.; vec3 col = solid ? raw : skyAt(v)+raw;
      if (uHole.w > 0.) { float rs = uHole.w; vec3 c = uCam-uHole.xyz; float b = dot(c,v), h2 = dot(c,c)-b*b, big = rs*17.; float obj = solid ? length(at(vUv,z)-uCam) : 1e9;
        if (h2 < big*big && (b < 0. || dot(c,c) < big*big)) { float q = sqrt(big*big-h2), t0 = max(-b-q,0.); float cross0 = abs(v.y) > 1e-4 ? -uCam.y/v.y : 1e9; vec3 hp = uCam+v*cross0-uHole.xyz; float front = length(hp.xz) < rs*8.6 && cross0 > 0. ? min(cross0,-b) : -b;
          if (obj > front) { vec3 x = (c+v*t0)/rs, d = v; vec3 L = cross(x,d); float l2 = dot(L,L); vec3 sum = vec3(0.); float al = 1.; bool in_ = false;
            for (int i=0;i<110;i++){ float r = length(x), dt = clamp(r*.10,.05,1.3); if (r < 1.) { in_ = true; break; } if (r > 17.4 && dot(x,d) > 0.) break; vec3 a = -1.5*l2*x/pow(r,5.); vec3 y = x; d += a*dt; x += d*dt; if (y.y*x.y < 0. && uDisc > 0.) { vec3 k = mix(y,x,y.y/(y.y-x.y)); vec4 g = disc(k*rs, normalize(d), rs); sum += g.rgb*al; al *= 1.-g.a*.85; if (al < .02) break; } sum += vec3(1.,.42,.14)*al*dt*.010*exp(-abs(x.y)*1.6)*smoothstep(8.,3.,r)*step(2.2,r); }
            d = normalize(d); vec3 bg = vec3(0.); if (!in_) { bg = skyAt(d); vec4 s = uVP*vec4(uHole.xyz+x*rs+d*2600.,1.); vec2 u = s.xy/s.w*.5+.5; if (s.w > 0. && all(greaterThan(u,vec2(.001))) && all(lessThan(u,vec2(.999)))) { float zz = texture(tDepth,u).r; if (zz < 1. && length(at(u,zz)-uCam) > -b) bg = texture(t,u).rgb; } }
            float edge = smoothstep(big,big*.72,sqrt(h2)); vec3 lens = sum+bg*al+(solid ? vec3(0.) : raw); col = mix(col, lens, solid && obj > front ? edge : edge); } } }
      if (any(isnan(col)) || any(isinf(col))) col = vec3(0.); o = vec4(min(col,vec3(60.)),1.); }`, { ...U, t: T(), tDepth: T(), uInv: M4(), uVP: M4(), uDisc: { value: 1 } });
  const downP = pass(`precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D t; uniform vec2 uPx; uniform float uCut; vec3 s(float x, float y){ return min(texture(t, vUv+vec2(x,y)*uPx).rgb, vec3(30.)); }
    void main(){ vec3 c = s(0.,0.)*.125 + (s(-1.,-1.)+s(1.,-1.)+s(-1.,1.)+s(1.,1.))*.125 + (s(-2.,0.)+s(2.,0.)+s(0.,-2.)+s(0.,2.))*.0625 + (s(-2.,-2.)+s(2.,-2.)+s(-2.,2.)+s(2.,2.))*.03125; float l = max(c.r,max(c.g,c.b)); o = vec4(uCut > 0. ? c*smoothstep(uCut*.4,uCut*1.8,l) : c, 1.); }`, { t: T(), uPx: { value: new THREE.Vector2() }, uCut: { value: 0 } });
  const upP = pass(`precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D t; uniform vec2 uPx; void main(){ vec3 c = vec3(0.); for (int y=-1;y<2;y++) for (int x=-1;x<2;x++) c += texture(t, vUv+vec2(x,y)*uPx).rgb*float((2-abs(x))*(2-abs(y))); o = vec4(c/16.*.94, 1.); }`, { t: T(), uPx: { value: new THREE.Vector2() } }); upP.blending = THREE.CustomBlending; upP.blendSrc = upP.blendDst = THREE.OneFactor;
  const lensP = pass(LIB + /* glsl */`in vec2 vUv; out vec4 o; uniform sampler2D t, b; uniform float uHurt, uRush, uWarp, uGone, uAsp, uWell; uniform vec3 uSunS;
    vec3 aces(vec3 x){ x *= .72; return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
    void main(){ vec2 c = vUv-.5; float r = dot(c,c); vec2 uv = vUv; if (uWarp > 0.) { float q = length(c), a = uWarp*2.5*exp(-q*3.); c = mat2(cos(a),-sin(a),sin(a),cos(a))*c*(1.-uWarp*.55*exp(-q*2.5)); uv = c+.5; }
      float ab = (.0016+.010*uRush+.02*uHurt+.03*uWarp+.006*uWell)*r*4.; vec3 col = vec3(texture(t,uv-c*ab).r, texture(t,uv).g, texture(t,uv+c*ab).b); float ru = uRush*.8+uWarp*2.4; if (ru > .01) { for (int i=1;i<7;i++) col += texture(t, uv-c*float(i)*.016*ru*(r*4.+.1)).rgb; col /= 7.; }
      vec3 bl = texture(b,uv).rgb; col += bl*.115;
      if (uSunS.z > 0.) { vec2 s = uSunS.xy, d = (vUv-.5)*2.; vec3 f = vec3(0.); for (int i=1;i<5;i++){ vec2 g = -s*(float(i)*.38-.2); float q = length((d-g)*vec2(uAsp,1.)), w = .05+.05*float(i%3); f += mix(vec3(.3,.6,1.),vec3(1.,.5,.2),fract(float(i)*.37))*smoothstep(w,w*.82,q)*.020; } f += vec3(.35,.55,1.)*exp(-abs(d.y-s.y)*90.)*exp(-abs(d.x-s.x)*1.6)*.10; col += f*uSunS.z; }
      col = aces(col*1.3); col = mix(col, col*col*(3.-2.*col), .28); col = mix(vec3(lum(col)), col, 1.12); col *= 1.-smoothstep(.10,.66,r)*.72; col = mix(col, vec3(.9,.10,.03), uHurt*smoothstep(.04,.5,r)*.7); col = mix(col, vec3(lum(col))*.5, uGone*.8); col += vec3(.75,.88,1.)*smoothstep(.55,1.,uWarp);
      col = pow(col, vec3(1./2.2)); col += (ign(gl_FragCoord.xy+fract(uTime)*91.)-.5)*.014; o = vec4(col,1.); }`, { ...U, t: T(), b: T(), uHurt: { value: 0 }, uRush: { value: 0 }, uWarp: { value: 0 }, uGone: { value: 0 }, uAsp: { value: 1 }, uWell: { value: 0 }, uSunS: { value: new THREE.Vector3() } });
  return {
    lens: lensP.uniforms, hole: skyP.uniforms.uHole.value, get scene() { return scene; },
    size(w, h) { W = w; H = h; for (const t of [scene, sky, ...chain]) if (t) { t.depthTexture?.dispose(); t.dispose(); } scene = target(w, h, { depthBuffer: true, samples: 4, depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType) }); sky = target(w, h); chain = []; for (let i = 1; i < 8; i++) chain.push(target(Math.max(2, w >> i), Math.max(2, h >> i))); lensP.uniforms.uAsp.value = w / h; },
    run(cam) {
      const u = skyP.uniforms; u.t.value = scene.texture; u.tDepth.value = scene.depthTexture; u.uInv.value.multiplyMatrices(cam.matrixWorld, cam.projectionMatrixInverse); u.uVP.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); draw(renderer, skyP, sky);
      let src = sky; chain.forEach((c, i) => { downP.uniforms.t.value = src.texture; downP.uniforms.uPx.value.set(1 / src.width, 1 / src.height); downP.uniforms.uCut.value = i ? 0 : .8; draw(renderer, downP, c); src = c; });
      const a = renderer.autoClear; renderer.autoClear = false; for (let i = chain.length - 1; i > 0; i--) { upP.uniforms.t.value = chain[i].texture; upP.uniforms.uPx.value.set(1 / chain[i].width, 1 / chain[i].height); draw(renderer, upP, chain[i - 1]); } renderer.autoClear = a; lensP.uniforms.t.value = sky.texture; lensP.uniforms.b.value = chain[0].texture; draw(renderer, lensP, null);
    },
  };
}
