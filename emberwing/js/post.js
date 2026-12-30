// The camera: everything is drawn in linear light with no upper limit, then exposed, bloomed and
// developed like film. Order: scene, air and clouds, dragon, temporal smoothing, glow, final print.
import * as THREE from 'three';
import { U, LIB, pass, draw, target } from './lib.js';

const COMPOSE = `${LIB} in vec2 vUv; out vec4 o; uniform sampler2D uColor, uDepth, uCloud; uniform mat4 uInv; uniform vec2 uLow; uniform float uNight, uNear, uFar; uniform vec3 uSunReal;
float lin(float z){ return uNear*uFar/(uFar - z*(uFar-uNear)); }
void main(){
  float z = textureLod(uDepth, vUv, 0.).r; vec4 q = uInv*vec4(vUv*2.-1., min(z,.9999995)*2.-1., 1.); vec3 d = q.xyz/q.w-uCam; float dist = length(d); d /= dist; vec3 col;
  if (z >= 1.) {
    col = deepBlue(skyAt(d, 0.), d); float c = dot(d, uSunReal); float up = smoothstep(-.02,.0,d.y);
    float disc = smoothstep(.99994,.99997,c); col += (uSunCol*(disc*900. + .06*pow(sat(c), 900.) + .010*pow(sat(c), 60.)))*step(.005,1.-uNight)*up;
    if (uNight > .01) {
      float m = dot(d, uSunDir); col += vec3(1.,.96,.9)*.55*smoothstep(.99985,.99991,m)*(.72+.35*textureLod(uDet, vec3(d.xy*9.,1.),0.).r)*uNight + vec3(.02,.025,.035)*pow(sat(m),400.)*uNight;
      vec3 s = normalize(vec3(d.x*.8+d.y*.6, d.y*.8-d.x*.6, d.z)); vec3 as = abs(s); vec2 g = as.x>as.y&&as.x>as.z ? s.yz/as.x : as.y>as.z ? s.xz/as.y : s.xy/as.z; g = g*150. + 400.*floor(as*1.001).xy; vec2 i = floor(g); float r = h21(i); vec2 f = fract(g)-.5-(vec2(h21(i+7.),h21(i+19.))-.5)*.7;
      float band = pow(sat(1.-abs(dot(d, normalize(vec3(.5,.45,-.74))))*2.2), 2.); float st = smoothstep(.93-.06*band,1.,r); col += mix(vec3(.7,.8,1.),vec3(1.,.85,.65),h21(i+3.))*st*st*exp(-dot(f,f)*70.)*.10*uNight*smoothstep(0.,.25,d.y);
      col += vec3(.0022,.0022,.003)*band*textureLod(uNoise, d*1.7, 0.).g*uNight*smoothstep(0.,.3,d.y); }
  } else {
    col = textureLod(uColor, vUv, 0.).rgb;
    float ya = uCam.y, yb = ya + d.y*dist, dy = yb-ya; float hr = 8000., hm = 900.;
    float ir = abs(dy) < 1. ? exp(-ya/hr) : hr*(exp(-ya/hr)-exp(-yb/hr))/dy, im = abs(dy) < 1. ? exp(-ya/hm) : hm*(exp(-ya/hm)-exp(-yb/hm))/dy;
    vec3 T = exp(-(vec3(5.8e-6,13.5e-6,33.1e-6)*.85*ir + 1.1e-5*im)*dist); vec3 f = vec3(d.x, max(d.y,.015)+.09*(1.-smoothstep(9000.,24000.,dist)), d.z);
    float far = smoothstep(17000., 24500., dist); T *= 1.-far; col = col*T + skyAt(normalize(f), 1.5)*(1.-T);
  }
  /* bring the small cloud picture up to full size without bleeding across ridges */
  vec2 g = vUv*uLow-.5, b = floor(g), f = g-b; vec4 s = vec4(0); float w = 0., lz = lin(z); for (int i=0;i<4;i++){ vec2 k = vec2(i&1,i>>1), u = (b+k+.5)/uLow; float e = lin(textureLod(uDepth,u,0.).r); float q2 = mix(1.-f.x,f.x,k.x)*mix(1.-f.y,f.y,k.y)/(.015+abs(e-lz)/max(lz,1.)) + 1e-5; s += textureLod(uCloud,u,0.)*q2; w += q2; } s /= w;
  o = vec4(col*s.a + s.rgb, 1.); }`;

const TAA = `${LIB} in vec2 vUv; out vec4 o; uniform sampler2D uColor, uOld, uDepth; uniform mat4 uInv, uPrev, uDragonPrev; uniform vec2 uPx; uniform float uKeep, uDragonDist;
vec3 Y(vec3 c){ return vec3(dot(c,vec3(.25,.5,.25)), dot(c,vec3(.5,0,-.5)), dot(c,vec3(-.25,.5,-.25))); } vec3 X(vec3 c){ float t = c.x-c.z; return vec3(t+c.y, c.x+c.z, t-c.y); }
vec3 tm(vec3 c){ return c/(1.+lum(c)); } vec3 un(vec3 c){ return c/max(1.-lum(c), 1e-4); }
void main(){ vec4 c4 = textureLod(uColor, vUv, 0.); vec3 c = Y(tm(c4.rgb)), m = c, m2 = c*c; float a = c4.a;
  for (int y=-1;y<=1;y++) for (int x=-1;x<=1;x++) if (x!=0||y!=0){ vec4 t = textureLod(uColor, vUv+vec2(x,y)*uPx, 0.); vec3 s = Y(tm(t.rgb)); a = min(a, t.a); m += s; m2 += s*s; } m /= 9.; vec3 sd = sqrt(max(m2/9.-m*m, 0.));
  float z = textureLod(uDepth, vUv, 0.).r; vec4 q = uInv*vec4(vUv*2.-1., min(z,.9999995)*2.-1., 1.); vec3 p = q.xyz/q.w; vec4 pr;
  if (a < .5) { p = uCam + normalize(p-uCam)*uDragonDist; pr = uDragonPrev*vec4(p,1.); } else pr = uPrev*vec4(p,1.);
  vec2 u = pr.xy/pr.w*.5+.5; vec3 r = c;
  if (pr.w > 0. && all(greaterThan(u,vec2(0))) && all(lessThan(u,vec2(1)))) {
    vec2 sz = 1./uPx, pos = u*sz, tc = floor(pos-.5)+.5, f = pos-tc, w0 = f*(-.5+f*(1.-.5*f)), w1 = 1.+f*f*(-2.5+1.5*f), w2 = f*(.5+f*(2.-1.5*f)), w3 = f*f*(-.5+.5*f), w12 = w1+w2, t0 = (tc-1.)*uPx, t3 = (tc+2.)*uPx, t12 = (tc+w2/w12)*uPx;
    vec4 h = vec4(textureLod(uOld,vec2(t12.x,t0.y),0.).rgb,1.)*w12.x*w0.y + vec4(textureLod(uOld,vec2(t0.x,t12.y),0.).rgb,1.)*w0.x*w12.y + vec4(textureLod(uOld,t12,0.).rgb,1.)*w12.x*w12.y + vec4(textureLod(uOld,vec2(t3.x,t12.y),0.).rgb,1.)*w3.x*w12.y + vec4(textureLod(uOld,vec2(t12.x,t3.y),0.).rgb,1.)*w12.x*w3.y;
    vec3 hs = Y(tm(max(h.rgb/h.a, 0.))); float gm = a < .5 ? .9 : 1.15; vec3 e = sd*gm+1e-4, dl = hs-m; vec3 un1 = abs(dl/e); float k = max(un1.x,max(un1.y,un1.z)); hs = k > 1. ? m+dl/k : hs;
    r = mix(c, hs, uKeep*(a < .5 ? .82 : .91)); }
  o = vec4(un(max(X(r),0.)), a); }`;

const DOWN = `precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D uSrc; uniform vec2 uPx; uniform float uFirst; vec3 s(vec2 q){ vec3 c = min(textureLod(uSrc, vUv+q*uPx, 0.).rgb, 400.); return uFirst > .5 ? c/(1.+max(c.r,max(c.g,c.b))*.03) : c; }
void main(){ o = vec4(s(vec2(0))*.125 + (s(vec2(-1,-1))+s(vec2(1,-1))+s(vec2(-1,1))+s(vec2(1,1)))*.125 + (s(vec2(-2,0))+s(vec2(2,0))+s(vec2(0,-2))+s(vec2(0,2)))*.0625 + (s(vec2(-2,-2))+s(vec2(2,-2))+s(vec2(-2,2))+s(vec2(2,2)))*.03125, 1.); }`;
const UP = `precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D uSrc; uniform vec2 uPx; void main(){ vec3 c = textureLod(uSrc,vUv,0.).rgb*4.; for (int i=0;i<4;i++){ vec2 a = vec2(i&1,i>>1)*2.-1.; c += textureLod(uSrc,vUv+a*uPx,0.).rgb; vec2 b = i<2 ? vec2(a.x,0) : vec2(0,a.x); c += 2.*textureLod(uSrc,vUv+b*uPx,0.).rgb; } o = vec4(c/16.*.86, 1.); }`;
const EXPOSE = `precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D uSrc, uOld; uniform float uK, uBias; void main(){ float s = 0., w = 0.; for (int y=0;y<7;y++) for (int x=0;x<11;x++){ vec2 u = (vec2(x,y)+.5)/vec2(11,7); float g = exp(-3.*dot(u-.5,u-.5)); s += g*log2(max(dot(textureLod(uSrc,u,0.).rgb,vec3(.2126,.7152,.0722)),1e-5)); w += g; }
  float l = exp2(s/w); float e = clamp(.275/l*pow(l/1.2,.16), .02, 60.)*uBias; float p = textureLod(uOld,vec2(.5),0.).r; o = vec4(p > 0. ? exp2(mix(log2(p),log2(e),uK)) : e); }`;
const PRINT = `${LIB} in vec2 vUv; out vec4 o; uniform sampler2D uColor, uGlow, uExp, uDepth, uCloud; uniform mat4 uInv, uPrev; uniform vec2 uPx, uSunUv; uniform float uNight, uBlur, uFrame, uSunSeen, uFade, uAspect;
/* ACES filmic: the film curve of the Academy's reference display (Stephen Hill's fit), then the screen's own encoding */
vec3 aces(vec3 v){ v = mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777)*v; v = (v*(v+.0245786)-.000090537)/(v*(.983729*v+.4329510)+.238081);
  v = clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*v, 0., 1.); return mix(v*12.92, 1.055*pow(max(v,1e-5),vec3(1./2.4))-.055, step(.0031308,v)); }
void main(){ vec2 c = vUv-.5; float r2 = dot(c*vec2(uAspect,1.)/uAspect,c*vec2(uAspect,1.)/uAspect); vec4 b = textureLod(uColor, vUv, 0.); vec3 col;
  col.r = textureLod(uColor, vUv - c*r2*.0035, 0.).r; col.g = b.g; col.b = textureLod(uColor, vUv + c*r2*.0035, 0.).b;
  vec3 n4 = textureLod(uColor,vUv+vec2(uPx.x,0),0.).rgb+textureLod(uColor,vUv-vec2(uPx.x,0),0.).rgb+textureLod(uColor,vUv+vec2(0,uPx.y),0.).rgb+textureLod(uColor,vUv-vec2(0,uPx.y),0.).rgb; float ls = lum(n4)*.25; col *= clamp(1.+.60*(lum(b.rgb)-ls)/(ls+lum(b.rgb)*.5+1e-4), .7, 1.4);
  if (uBlur > 0. && b.a > .5) { float z = textureLod(uDepth,vUv,0.).r; vec4 q = uInv*vec4(vUv*2.-1.,min(z,.999999)*2.-1.,1.); vec4 p = uPrev*vec4(q.xyz/q.w,1.); vec2 v = (vUv-(p.xy/p.w*.5+.5))*uBlur; float l = length(v); v *= min(1.,.028/max(l,1e-5)); if (l > uPx.x*1.5){ float j = ign(gl_FragCoord.xy+uFrame), w = 1.; for (int i=0;i<6;i++){ vec4 s = textureLod(uColor, vUv + v*((float(i)+j)/6.-.5), 0.); float k = step(.5,s.a); col += s.rgb*k; w += k; } col /= w; } }
  vec3 glow = textureLod(uGlow, vUv, 0.).rgb; glow *= .24; float base = lum(glow), own = lum(col); col = mix(col, glow, .05);
  float seen = 0.; if (uSunSeen > .001) for (int i=0;i<6;i++){ vec2 u = uSunUv + .006*vec2(cos(float(i)*1.05),sin(float(i)*1.05)*uAspect); seen += step(1., textureLod(uDepth,u,0.).r)*step(.5,textureLod(uColor,u,0.).a)*textureLod(uCloud,u,0.).a/6.; }
  if (seen > .001) { vec3 fl = vec3(0); vec2 s = (uSunUv-.5); for (int i=0;i<4;i++){ float k = -.35-float(i)*.38; vec2 g = (c - s*k)*vec2(uAspect,1.); float r = .035+.03*float(i); fl += smoothstep(r, r*.72, length(g))*vec3(.35+.2*float(i&1),.45,.65-.12*float(i))*.0035; } vec2 e = c-s; fl += vec3(.35,.5,1.)*exp(-abs(e.y)*240.)*exp(-abs(e.x)*3.2)*.030; col += fl*uSunCol*seen; }
  float ev = textureLod(uExp, vec2(.5), 0.).r; col *= ev;
  /* what gives an HDR photograph its look: hold back bright areas and open up dark ones as a whole, while the contrast inside each area grows */
  col *= pow(clamp(base*ev/.3, .06, 12.), -.26-.10*uNight)*pow(clamp(own/max(base,1e-6), .3, 3.), .16*(1.-uNight));
  col *= 1.-.42*smoothstep(.12,.62,r2*1.9);
  col = aces(col*mix(1.40, 1.45, uNight)); col = max(mix(vec3(lum(col)), col, 1.14), 0.); col = mix(col, col*vec3(1.02,1.0,.97)+vec3(-.004,.0,.008)*(1.-col), .8);
  float nl = lum(col); col = mix(col, mix(vec3(nl)*vec3(.72,.88,1.18), col, .42+.5*smoothstep(.35,.8,nl)), uNight); /* eyes lose colour in the dark */
  float g = h21(gl_FragCoord.xy+uFrame*17.3)-.5; col += g*.030*(1.-.6*lum(col)); o = vec4(clamp(col,0.,1.)*uFade, 1.); }`;

export function createPost(renderer, sky) {
  const M = { inv: { value: new THREE.Matrix4() }, prev: { value: new THREE.Matrix4() }, dragon: { value: new THREE.Matrix4() } }, px = { value: new THREE.Vector2() }, depth = { value: null }, v = x => ({ value: x });
  const compose = pass(COMPOSE, { ...U, uColor: v(null), uDepth: depth, uCloud: v(null), uInv: M.inv, uLow: v(new THREE.Vector2()), uNight: sky.night, uNear: v(1.5), uFar: v(40000), uSunReal: v(sky.sunReal) });
  const taa = pass(TAA, { ...U, uColor: v(null), uOld: v(null), uDepth: depth, uInv: M.inv, uPrev: M.prev, uDragonPrev: M.dragon, uPx: px, uKeep: v(0), uDragonDist: v(20) });
  const down = pass(DOWN, { uSrc: v(null), uPx: v(new THREE.Vector2()), uFirst: v(0) }), up = pass(UP, { uSrc: v(null), uPx: v(new THREE.Vector2()) }, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true });
  const expose = pass(EXPOSE, { uSrc: v(null), uOld: v(null), uK: v(1), uBias: v(1) }), print = pass(PRINT, { ...U, uColor: v(null), uGlow: v(null), uNight: sky.night, uExp: v(null), uCloud: v(null), uDepth: depth, uInv: M.inv, uPrev: M.prev, uPx: px, uSunUv: v(new THREE.Vector2()), uBlur: v(0), uFrame: v(0), uSunSeen: v(0), uFade: v(1), uAspect: v(1) });
  const e = { type: THREE.FloatType, format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }; let ea = target(1, 1, e), eb = target(1, 1, e), scene, hdr, a, b, mips = [], W, H;
  function size(w, h, low) {
    W = w; H = h;[scene, hdr, a, b, ...mips].forEach(t => { t?.depthTexture?.dispose(); t?.dispose(); });
    const d = new THREE.DepthTexture(w, h, THREE.FloatType); d.minFilter = d.magFilter = THREE.NearestFilter; scene = target(w, h, { depthBuffer: true, depthTexture: d }); hdr = target(w, h, { depthBuffer: true }); a = target(w, h); b = target(w, h); depth.value = d; px.value.set(1 / w, 1 / h);
    mips = []; let x = w, y = h; for (let i = 0; i < 6; i++) { x = Math.max(2, x >> 1); y = Math.max(2, y >> 1); mips.push(target(x, y, { type: THREE.HalfFloatType })); }
    const lw = Math.round(w * low), lh = Math.round(h * low); sky.size(lw, lh); compose.uniforms.uLow.value.set(lw, lh); taa.uniforms.uKeep.value = 0; print.uniforms.uAspect.value = w / h;
  }
  const reset = () => { taa.uniforms.uKeep.value = 0; expose.uniforms.uK.value = 1; };
  /** drawFront(target) draws the dragon and sparks over the finished landscape. */
  function run({ invVP, prevVP, dragonPrev, dragonDist, frame, dt, blur, cloud, drawFront, sunUv, sunSeen, fade }) {
    M.inv.value.copy(invVP); M.prev.value.copy(prevVP); M.dragon.value.copy(dragonPrev); taa.uniforms.uDragonDist.value = dragonDist;
    compose.uniforms.uColor.value = scene.texture; compose.uniforms.uCloud.value = cloud; renderer.setRenderTarget(hdr); renderer.clear(false, true, false); draw(renderer, compose, hdr); drawFront(hdr);
    taa.uniforms.uColor.value = hdr.texture; taa.uniforms.uOld.value = a.texture; draw(renderer, taa, b);[a, b] = [b, a]; taa.uniforms.uKeep.value = 1;
    let src = a; down.uniforms.uFirst.value = 1; for (const m of mips) { down.uniforms.uSrc.value = src.texture; down.uniforms.uPx.value.set(1 / src.width, 1 / src.height); draw(renderer, down, m); src = m; down.uniforms.uFirst.value = 0; }
    expose.uniforms.uSrc.value = mips[4].texture; expose.uniforms.uOld.value = ea.texture; draw(renderer, expose, eb);[ea, eb] = [eb, ea]; expose.uniforms.uK.value = 1 - Math.exp(-dt * 1.3);
    for (let i = mips.length - 1; i > 0; i--) { up.uniforms.uSrc.value = mips[i].texture; up.uniforms.uPx.value.set(1 / mips[i].width, 1 / mips[i].height); draw(renderer, up, mips[i - 1]); }
    Object.assign(print.uniforms.uColor, { value: a.texture }); print.uniforms.uCloud.value = cloud; print.uniforms.uGlow.value = mips[0].texture; print.uniforms.uExp.value = ea.texture; print.uniforms.uBlur.value = blur; print.uniforms.uFrame.value = frame % 97; print.uniforms.uSunUv.value.copy(sunUv); print.uniforms.uSunSeen.value = sunSeen; print.uniforms.uFade.value = fade; draw(renderer, print, null);
  }
  return { size, run, reset, get scene() { return scene; }, get hdr() { return hdr; }, get depth() { return depth.value; }, get w() { return W; }, get h() { return H; }, expose };
}
