// Sun, moon, air and clouds. The sky is scattered light computed through a real atmosphere profile and
// kept in a small map; that same map lights the land, tints the distance and shows in the water.
import * as THREE from 'three';
import { U, LIB, pass, draw, target } from './lib.js';

const RAY = [5.8e-6, 13.5e-6, 33.1e-6], OZ = [.65e-6, 1.88e-6, .085e-6], EARTH = 6.36e6, TOP = 6e4;
/** Share of sunlight left after crossing the air, per colour. */
export function sunThroughAir(y, h0 = 500) {
  let r = 0, m = 0, oz = 0, last = 0; const far = Math.min(TOP / Math.max(y, .07), 8e5);
  for (let i = 1; i <= 40; i++) { const t = far * (i / 40) ** 2, a = (t + last) / 2, dt = t - last; last = t; const h = h0 + a * y + a * a * (1 - y * y) / 2 / EARTH; if (h < -900) return [0, 0, 0]; r += Math.exp(-h / 8000) * dt; m += Math.exp(-h / 1200) * dt; oz += Math.max(0, 1 - Math.abs(h - 25000) / 15000) * dt; }
  return RAY.map((b, i) => Math.exp(-b * r - 6e-6 * m - OZ[i] * oz));
}

const SKY = `precision highp float; in vec2 vUv; out vec4 o; uniform vec3 uDir, uE;
const vec3 bR = vec3(5.8e-6,13.5e-6,33.1e-6), bO = vec3(.65e-6,1.88e-6,.085e-6); const float bM = 5e-6, RE = 6.36e6, TOP = 6e4;
float hAt(float h, float y, float t){ return h + t*y + t*t*(1.-y*y)/(2.*RE); }
vec3 od(float h){ return vec3(exp(-h/8000.), exp(-h/1200.), max(0., 1.-abs(h-25000.)/15000.)); }
vec3 T(vec3 d){ return exp(-bR*d.x - bM*1.1*d.y - bO*d.z); }
vec3 toSun(float h, float y){ float far = min(TOP/max(y,.07), 7e5), last = 0.; vec3 s = vec3(0); for (int i=1;i<=8;i++){ float f = float(i)/8., t = far*f*f, a = .5*(t+last); float hh = hAt(h,y,a); if (hh < -300.) return vec3(0); s += od(hh)*(t-last); last = t; } return T(s); }
void main(){
  float el = (vUv.y-.5)*3.14159265, az = (vUv.x-.5)*6.2831853; float below = max(-el, 0.); el = max(el, .012);
  vec3 d = vec3(cos(el)*cos(az), sin(el), cos(el)*sin(az)); float c = dot(d, uDir), h0 = 400.;
  float pR = .0596831*(1.+c*c), g = .76, pM = .1193662*(1.-g*g)*(1.+c*c)/((2.+g*g)*pow(1.+g*g-2.*g*c, 1.5));
  float far = min(TOP/max(d.y,.05), 9e5), last = 0.; vec3 acc = vec3(0), L = vec3(0);
  for (int i=1;i<=26;i++){ float f = float(i)/26., t = far*f*f, a = .5*(t+last), dt = t-last; last = t; float h = hAt(h0, d.y, a); if (h > TOP*1.6) break;
    vec3 q = od(h), S = toSun(h, uDir.y); vec3 view = T(acc + q*dt*.5); acc += q*dt;
    L += view*dt*(bR*q.x*(pR*S + (.022*sqrt(S) + vec3(.016,.021,.030)*S.r)*smoothstep(-.12,.12,uDir.y+.04)) + bM*q.y*(pM*S + .03*S)); }
  o = vec4(uE*L*mix(1., .32, smoothstep(0., .5, below)), 1.); }`;

const CLOUD = `${LIB}
in vec2 vUv; out vec4 o; uniform sampler2D uDepth; uniform mat4 uInv; uniform float uFrame, uFarD, uMist; uniform int uSteps;
const float LO = 1420., HI = 2500.;
float dens(vec3 p, bool fine){
  float h = (p.y-LO)/(HI-LO); if (h < 0. || h > 1.) return 0.;
  vec2 w = p.xz + uOrigin + uCloudWind; float c = coverAt(w); float cov = smoothstep(1.-uCover-.06, 1.-uCover+.24, c); if (cov <= 0.) return 0.;
  float prof = smoothstep(0., .07, h)*smoothstep(1., .2+.5*cov, h);
  vec4 n = textureLod(uNoise, vec3(w.x, p.y*1.25, w.y)/3900., 0.); float s = n.r*.8 + n.b*.2;
  float d = sat((s*prof - (1.-cov*.86))/(cov*.86+.02)); if (d <= 0. || !fine) return d;
  vec4 e = textureLod(uNoise, vec3(w.x + uTime*3., p.y - uTime*2., w.y)/690., 0.); float er = e.b*.6 + e.a*.4; er = mix(er, 1.-er, sat(h*3.));
  return sat((d - er*.62*(1.-d))/(.62));
}
float hg(float c, float g){ return (1.-g*g)/(12.566*pow(1.+g*g-2.*g*c, 1.5)); }
void main(){
  float z = textureLod(uDepth, vUv, 0.).r; vec4 q = uInv*vec4(vUv*2.-1., min(z,.9999995)*2.-1., 1.); vec3 end = q.xyz/q.w, dir = end-uCam; float dist = z >= 1. ? 60000. : length(dir); dir = normalize(dir);
  float j = fract(ign(gl_FragCoord.xy) + uFrame*.61803399), T = 1., c = dot(dir, uSunDir); vec3 L = vec3(0);
  vec3 skyUp = skyAt(vec3(0,1,0), 6.), hor = skyAt(normalize(vec3(dir.x, max(dir.y,.03), dir.z)), 3.);
  /* low mist, with the mountains' own shadows cut through it */
  float mEnd = min(dist, 11000.), last = 0.; float pm = hg(c,.72)*.75 + .25/12.566;
  for (int i=0;i<16;i++){ float f = (float(i)+j)/16., t = mEnd*f*f; vec3 p = uCam + dir*t; float dt = mEnd*(2.*f)/16.;
    if (p.y > 1300. && dir.y > 0.) break;
    float n = textureLod(uNoise, vec3(p.x+uOrigin.x+uTime*4., p.y*2., p.z+uOrigin.y)/2700., 1.).g; float s = uMist*.55*(exp(-max(p.y,0.)/95.)*smoothstep(.25,.75,n)*1.7 + .10*exp(-max(p.y,0.)/700.));
    float a = 1.-exp(-s*dt); L += T*a*(uSunCol*pm*mountainShadow(p)*2.2 + skyUp*.75); T *= 1.-a; }
  /* clouds */
  float ta = 0., tb = dist; if (abs(dir.y) > 1e-4){ float a = (LO-uCam.y)/dir.y, b = (HI-uCam.y)/dir.y; ta = max(min(a,b),0.); tb = min(tb, max(a,b)); } else if (uCam.y < LO || uCam.y > HI) tb = -1.;
  tb = min(tb, min(ta+13000., 34000.)); 
  if (tb > ta){
    float Tc = 1., len = tb-ta; vec3 Lc = vec3(0); float ph = mix(hg(c,.8), hg(c,-.25), .45), ph2 = mix(hg(c,.45), hg(c,-.15), .5);
    vec3 topL = skyUp*1.15, botL = mix(skyUp*.42, uSunCol*max(uSunDir.y,0.)*.035, .4);
    /* long strides through clear air; on touching cloud, step back and look closely */
    float big = clamp(len/40., 55., 325.)      /* longer strides show as stripes */, t = ta + big*j; int inside = 0;
    for (int i=0;i<uSteps;i++){ if (t > tb) break; vec3 p = uCam + dir*t;
      if (inside == 0) { if (dens(p, false) > 0.) { inside = 4; t = max(ta + big*.2*j, t - big*(.8 + .2*j)); } else t += big; continue; }
      float dt = big*.2*(1.+t/30000.), d = dens(p, true); t += dt; if (d <= .002) { inside--; continue; } inside = 4; float t0 = t;
      float sum = 0., st = 45.; vec3 lp = p; for (int k=0;k<5;k++){ lp += uSunDir*st; sum += dens(lp, k<2)*st; st *= 1.7; }
      float ext = d*.028, tau = sum*.028, h = (p.y-LO)/(HI-LO);
      vec3 S = uSunCol*(exp(-tau)*ph*1.1 + exp(-tau*.28)*ph2*.62 + exp(-tau*.07)*.026)*(1.-.55*exp(-d*9.))*1.9 + mix(botL, topL, h*.75+.25)*.42;
      S = mix(hor, S, exp(-t0*3.6e-5)); float a = 1.-exp(-ext*dt); Lc += Tc*a*S; Tc *= 1.-a; if (Tc < .012){ Tc = 0.; break; } }
    L += T*Lc; T *= Tc; }
  o = vec4(L, T); }`;

const RESOLVE = `${LIB} in vec2 vUv; out vec4 o; uniform sampler2D uNew, uOld, uDepth; uniform mat4 uInv, uPrev; uniform float uKeep; uniform vec2 uPx;
void main(){ vec4 c = textureLod(uNew, vUv, 0.), lo = c, hi = c, m = c; for (int i=0;i<8;i++){ float a = float(i)*.7854; vec2 q = vec2(cos(a),sin(a)); q = sign(q)*step(.3,abs(q)); vec4 s = textureLod(uNew, vUv+q*uPx, 0.); lo = min(lo,s); hi = max(hi,s); m += s; }
  float z = textureLod(uDepth, vUv, 0.).r; vec4 q = uInv*vec4(vUv*2.-1., min(z,.99999)*2.-1., 1.); vec3 d = q.xyz/q.w-uCam; float l = min(length(d), 9000.); vec4 pr = uPrev*vec4(uCam+normalize(d)*l, 1.); vec2 u = pr.xy/pr.w*.5+.5;
  if (pr.w <= 0. || any(lessThan(u,vec2(0))) || any(greaterThan(u,vec2(1)))) { o = m/9.; return; }
  c = mix(c, m/9., .45); vec4 pad = (hi-lo)*.35+1e-4; vec4 h = clamp(textureLod(uOld, u, 0.), lo-pad, hi+pad); o = mix(c, h, uKeep); }`;

export function createSky(renderer) {
  const map = target(256, 256, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, wrapS: THREE.RepeatWrapping });
  const skyMat = pass(SKY, { uDir: { value: new THREE.Vector3() }, uE: { value: new THREE.Vector3() } });
  const inv = { value: new THREE.Matrix4() }, prev = { value: new THREE.Matrix4() }, depth = { value: null };
  const march = pass(CLOUD, { ...U, uDepth: depth, uInv: inv, uFrame: { value: 0 }, uFarD: { value: 1 }, uMist: { value: .00012 }, uSteps: { value: 64 } });
  const resolve = pass(RESOLVE, { ...U, uNew: { value: null }, uOld: { value: null }, uDepth: depth, uInv: inv, uPrev: prev, uKeep: { value: 0 }, uPx: { value: new THREE.Vector2() } });
  let raw, a, b;
  function size(w, h) { [raw, a, b].forEach(t => t?.dispose()); raw = target(w, h); a = target(w, h); b = target(w, h); resolve.uniforms.uPx.value.set(1 / w, 1 / h); resolve.uniforms.uKeep.value = 0; }
  const sunReal = new THREE.Vector3(), night = { value: 0 };
  /** day: 0..1, where .25 is sunrise, .5 noon, .75 sunset. */
  function setTime(day, force) {
    const a = (day - .25) * 2 * Math.PI, tilt = .62; sunReal.set(Math.cos(a), Math.sin(a) * Math.cos(tilt), -Math.sin(a) * Math.sin(tilt)).normalize();
    const y = sunReal.y, moon = y < -.09, D = U.uSunDir.value;
    if (moon) { D.set(-sunReal.x, Math.max(.24, -sunReal.y * .9), .5).normalize(); } else D.copy(sunReal);
    const t = sunThroughAir(D.y), ease = moon ? THREE.MathUtils.smoothstep(-y, .09, .2) : THREE.MathUtils.smoothstep(y, -.03, .012), E = moon ? [.10, .13, .20] : [21, 20, 19];
    U.uSunCol.value.set(...t.map((v, i) => v * E[i] * ease)); if (!moon && D.y < .012) { D.y = .012; D.normalize(); }
    night.value = THREE.MathUtils.smoothstep(-y, .02, .2); U.uGlim.value.set(.0085, .0110, .0160).multiplyScalar(THREE.MathUtils.smoothstep(-y, -.01, .12));
    skyMat.uniforms.uDir.value.copy(moon ? D : sunReal); const e = moon ? .008 * ease + .003 : 21; skyMat.uniforms.uE.value.set(e, e, e * (moon ? 1.12 : 1));
  }
  const drawMap = () => { const keep = U.uSky.value; U.uSky.value = null; draw(renderer, skyMat, map); U.uSky.value = map.texture || keep; };
  function clouds(depthTex, invVP, prevVP, frame) { depth.value = depthTex; inv.value.copy(invVP); prev.value.copy(prevVP); march.uniforms.uFrame.value = frame % 64; draw(renderer, march, raw); resolve.uniforms.uNew.value = raw.texture; resolve.uniforms.uOld.value = a.texture; draw(renderer, resolve, b);[a, b] = [b, a]; resolve.uniforms.uKeep.value = .93; return a.texture; }
  return { size, setTime, drawMap, clouds, night, sunReal, march, get size2() { return [a.width, a.height]; } };
}
