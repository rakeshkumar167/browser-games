// One light model for the whole sea: water colour, caustics, headlamp, living lights, sonar and fog.
import * as THREE from 'three';
import { ZONES, ZLEN } from './world.js';
export const GLOWS = 10;
const v3 = () => ({ value: new THREE.Vector3() }), list = k => ({ value: ZONES.map(z => new THREE.Vector3(...z[k])) });
export const U = {
  uTime: { value: 0 }, uCam: v3(), uSunDir: { value: new THREE.Vector3(.32, .9, -.3).normalize() }, uSun: v3(), uWater: v3(), uUp: v3(), uDown: v3(), uAbs: v3(), uDens: { value: .01 },
  uHead: v3(), uHeadDir: v3(), uLamp: { value: 1 }, uSub: v3(), uNoise: { value: null },
  uSonar: { value: new THREE.Vector4(0, 0, 0, -1) }, uSonarK: { value: 0 }, uShock: { value: new THREE.Vector4(0, 0, 0, -1) },
  uGlow: { value: Array.from({ length: GLOWS }, () => new THREE.Vector4()) }, uGlowC: { value: Array.from({ length: GLOWS }, () => new THREE.Vector3()) },
  uSand: list('sand'), uRock: list('rock'), uLife: list('glow'),
};
export const LIB = /* glsl */`
precision highp float; precision highp int;
#define GLOWS ${GLOWS}
#define ZLEN ${ZLEN}.
#define ZONES ${ZONES.length}
uniform float uTime, uDens, uLamp, uSonarK; uniform vec3 uCam, uSunDir, uSun, uWater, uUp, uDown, uAbs, uHead, uHeadDir, uSub;
uniform vec4 uSonar, uShock, uGlow[GLOWS]; uniform vec3 uGlowC[GLOWS], uSand[ZONES], uRock[ZONES], uLife[ZONES]; uniform sampler2D uNoise;
float sat(float x){ return clamp(x,0.,1.); }
float lum(vec3 c){ return dot(c, vec3(.2126,.7152,.0722)); }
float ign(vec2 p){ return fract(52.9829189*fract(dot(p, vec2(.06711056,.00583715)))); }
vec3 waterAt(vec3 d){ vec3 c = d.y > 0. ? mix(uWater, uUp, pow(d.y, 1.4)) : mix(uWater, uDown, smoothstep(0.,.75,-d.y)); return c + uSun*.035*pow(max(dot(d,uSunDir),0.), 9.); }
vec3 fogged(vec3 c, vec3 p){ vec3 v = p-uCam; float d = length(v); return c*exp(-(uDens*.9+uAbs)*d) + waterAt(v/d)*(1.-exp(-uDens*1.5*d)); }
vec4 tri(vec3 p, vec3 n){ vec3 w = pow(abs(n), vec3(5.)); w /= w.x+w.y+w.z; return texture(uNoise,p.zy)*w.x + texture(uNoise,p.xz)*w.y + texture(uNoise,p.xy)*w.z; }
float caustic(vec2 uv){
  vec2 p = mod(uv*6.28318, 6.28318)-250., i = p; float c = 1.;
  for (int n=0;n<3;n++){ float t = uTime*.62*(1.-3.5/float(n+1)); i = p + vec2(cos(t-i.x)+sin(t+i.y), sin(t-i.y)+cos(t+i.x)); c += 1./length(vec2(p.x/(sin(i.x+t)/.005), p.y/(cos(i.y+t)/.005))); }
  c = 1.17-pow(c/3., 1.4); return min(pow(abs(c), 8.), 3.);
}
vec2 toSurface(vec3 p){ return p.xz - uSunDir.xz/uSunDir.y*p.y; }
#ifdef FRAG
vec3 bump(vec3 p, vec3 n, float h){ vec3 a = dFdx(p), b = dFdy(p), r = cross(b,n), s = cross(n,a); float d = dot(a,r); return normalize(abs(d)*n - sign(d)*(dFdx(h)*r + dFdy(h)*s)); }
/* everything solid goes through here. gloss 0..1, em: light the thing gives off itself */
vec3 lit(vec3 p, vec3 n, vec3 alb, float gloss, float ao, vec3 em){
  vec3 v = normalize(uCam-p), c = vec3(0.); vec2 q = toSurface(p);
  float nl = max(dot(n,uSunDir),0.), soft = .35+.65*nl, ca = caustic(q/27.)*(.45+1.1*texture(uNoise,q/160.).g);
  vec2 sh = p.xz-uSub.xz; float shade = 1.-.62*exp(-dot(sh,sh)/9.)*smoothstep(26.,3.,uSub.y-p.y)*step(p.y,uSub.y-1.2);
  c += uSun*(nl*(.42+1.25*ca)+.10*ca*soft)*shade;
  vec3 amb = mix(uDown*1.4+uWater*.5, uUp*1.05+uWater, n.y*.5+.5); amb = mix(amb, vec3(lum(amb)), .30); c += amb*1.35*ao*(.6+.4*shade);
  vec3 h = p-uHead; float hd = length(h); h /= hd; float cone = smoothstep(.76,.965,dot(h,uHeadDir)); float hl = uLamp*cone*exp(-hd*.021)*46./(28.+hd*hd*.05);
  c += vec3(1.,.93,.78)*hl*(max(dot(n,-h),0.)*.9+.1);
  float sp = pow(max(dot(n, normalize(v-h)),0.), mix(12.,90.,gloss)), spec = sp*hl*gloss*1.4 + pow(max(dot(n,normalize(v+uSunDir)),0.), mix(12.,110.,gloss))*gloss*lum(uSun)*(.4+ca);
  for (int i=0;i<GLOWS;i++){ vec3 g = uGlow[i].xyz-p; float r = uGlow[i].w, d2 = dot(g,g); if (d2 > r*r*9.) continue; float k = 1./(1.+d2/(r*r*.12)); k *= sat(1.-d2/(r*r*9.)); g /= sqrt(d2)+1e-3; c += uGlowC[i]*k*(max(dot(n,g),0.)*.8+.2); spec += gloss*k*lum(uGlowC[i])*pow(max(dot(n,normalize(v+g)),0.),40.); }
  float fr = pow(1.-sat(dot(n,v)), 4.);
  vec3 o = alb*c*ao + spec*mix(vec3(1.),alb*2.,.4) + waterAt(reflect(-v,n))*fr*(.25+gloss)*.8 + em;
  if (uSonar.w > 0.){ float d = distance(p,uSonar.xyz), e = d-uSonar.w; float ring = exp(-e*e*.06)+step(e,0.)*.28*exp(e*.035); vec3 gr = abs(fract(p/5.)-.5); float line = smoothstep(.06,.0,min(gr.y,min(gr.x,gr.z))/length(fwidth(p/5.)+.02)*.1); o += vec3(.15,.95,.8)*ring*uSonarK*(.16+line*.8); }
  if (uShock.w > 0.){ float e = distance(p,uShock.xyz)-uShock.w; o += vec3(.5,.8,1.)*exp(-e*e*.25)*1.6; }
  return o;
}
#endif
`;
export const mat = (o, extra = {}) => new THREE.ShaderMaterial({ ...o, fragmentShader: '#define FRAG\n' + o.fragmentShader, glslVersion: THREE.GLSL3, uniforms: { ...U, ...extra } });

export const VERT = LIB + /* glsl */`
out vec3 vP, vN, vL; out vec4 vC; uniform float uSway;
void main(){
  mat4 M = modelMatrix; vC = vec4(1.);
  #ifdef USE_INSTANCING
    M = modelMatrix*instanceMatrix;
  #endif
  #ifdef USE_COLOR_ALPHA
    vC = color;
  #elif defined(USE_COLOR)
    vC = vec4(color,0.);
  #endif
  #ifdef USE_INSTANCING_COLOR
    vC.rgb *= instanceColor;
  #endif
  vec4 w = M*vec4(position,1.); vec3 o = (M*vec4(0.,0.,0.,1.)).xyz;
  float k = max(position.y,0.); w.xz += uSway*k*k*vec2(sin(uTime*.9+o.x*.09+position.y*.35), cos(uTime*.7+o.z*.08+position.y*.3)); 
  vec3 aw = w.xyz-uSub; float near = exp(-dot(aw,aw)/22.); w.xyz += normalize(aw+1e-3)*near*uSway*k*22.;
  vP = w.xyz; vL = position; vN = normalize(mat3(M)*normal); gl_Position = projectionMatrix*viewMatrix*w;
}`;
/** Solid things with colours painted on their corners. Alpha of the colour is how much a part glows. */
export const solid = ({ sway = 0, gloss = .2, scale = .22, rough = .6, moss = .5, double = true, pulse = 0 } = {}) => mat({
  vertexColors: true, side: double ? THREE.DoubleSide : THREE.FrontSide, vertexShader: VERT,
  fragmentShader: LIB + /* glsl */`
  in vec3 vP, vN, vL; in vec4 vC; out vec4 o; uniform float uGloss, uScale, uRough, uMoss, uPulse;
  void main(){
    vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n; vec4 a = tri(vP*uScale, n), b = tri(vP*uScale*3.7, n); float h = a.r*.7+b.r*.4;
    vec3 c = vC.rgb*(.45+.95*h); float mo = smoothstep(.52,.72,a.g+.25*n.y)*uMoss; c = mix(c, vec3(.10,.19,.12)*(.5+b.g)*(lum(uSun)*.25+.4), mo);
    n = bump(vP, n, h*uRough); float beat = 1.-uPulse*.5*(1.+sin(uTime*1.7+vP.x*.11+vP.z*.13));
    o = vec4(fogged(lit(vP, n, c, uGloss*(1.-mo), .55+.5*h, vC.rgb*vC.a*3.*beat*(.42+1.25*pow(1.-abs(dot(n,normalize(uCam-vP))),1.6)+.5*a.r)), vP), 1.);
  }`
}, { uSway: { value: sway }, uGloss: { value: gloss }, uScale: { value: scale }, uRough: { value: rough }, uMoss: { value: moss }, uPulse: { value: pulse } });

/** A tiling noise picture: r soft, g broad, b cells, a grain. */
export function makeNoise(n = 512) {
  const d = new Uint8Array(n * n * 4), R = (s => () => (s = s * 16807 % 2147483647) / 2147483647)(77), P = Array.from({ length: 4096 }, R), H = (x, y, p, o) => P[((x % p + p) % p + ((y % p + p) % p) * 57 + o * 911) & 4095];
  const val = (x, y, p, o) => { const i = Math.floor(x), j = Math.floor(y); let f = x - i, g = y - j; f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g); const a = H(i, j, p, o), b = H(i + 1, j, p, o), c = H(i, j + 1, p, o), e = H(i + 1, j + 1, p, o); return a + (b - a) * f + (c - a) * g + (a - b - c + e) * f * g; };
  const cells = Array.from({ length: 144 }, (_, i) => [(i % 12 + R()) / 12, (Math.floor(i / 12) + R()) / 12]);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = x / n, v = y / n; let a = 0, b = 0, k = .5; for (let o = 0, p = 8; o < 5; o++, p *= 2, k *= .55) { a += k * val(u * p, v * p, p, o); if (o < 3) b += k * val(u * p / 2, v * p / 2, p / 2, o + 7); }
    let m = 9, m2 = 9; const ci = Math.floor(u * 12), cj = Math.floor(v * 12); for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const xi = ci + i, yj = cj + j, q = cells[(xi + 12) % 12 + (yj + 12) % 12 * 12], qx = q[0] + (xi < 0 ? -1 : xi > 11 ? 1 : 0), qy = q[1] + (yj < 0 ? -1 : yj > 11 ? 1 : 0), e = Math.hypot(u - qx, v - qy) * 12; if (e < m) { m2 = m; m = e; } else if (e < m2) m2 = e; }
    const i = (y * n + x) * 4; d[i] = Math.min(255, a * 255); d[i + 1] = Math.min(255, b * 262); d[i + 2] = Math.min(255, (m2 - m) * 255); d[i + 3] = R() * 255;
  }
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 2; t.needsUpdate = true; U.uNoise.value = t;
}
