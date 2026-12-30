// Shared by every material: light, shadow, sky and terrain lookups, plus the uniforms behind them.
import * as THREE from 'three';

export const LEVELS = 8, TEX = 1024, HALF = 256, RANGE = 200;   // level k covers +-HALF*2^k metres, used out to RANGE*2^k
export const ORIGIN_STEP = 4096;
const v4s = () => Array.from({ length: LEVELS }, () => new THREE.Vector4());

/** One set of uniform objects, shared by reference, so setting a value here reaches every material. */
export const U = {
  uTime: { value: 0 }, uCam: { value: new THREE.Vector3() }, uOrigin: { value: new THREE.Vector2() },
  uLvl: { value: v4s() }, uH: { value: null }, uN: { value: null },
  uSunLvl: { value: v4s() }, uSunH: { value: null },
  uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Vector3(10, 10, 10) },
  uSky: { value: null }, uDet: { value: null }, uNoise: { value: null },
  uShadowM: { value: new THREE.Matrix4() }, uShadowT: { value: null },
  uFirePos: { value: new THREE.Vector3() }, uFireCol: { value: new THREE.Vector3() },
  uBurn: { value: null }, uFlame: { value: new THREE.Vector3(1, .36, .07) },   // burnt land (r: char, g: glow) and the colour of its fire
  uGlim: { value: new THREE.Vector3() },   // starlight: reaches where the moon does not, so night is never black
  uCover: { value: .5 }, uCloudWind: { value: new THREE.Vector2() },
};

export const LIB = /* glsl */`
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler2DArray; precision highp sampler3D;
#define LEVELS ${LEVELS}
uniform float uTime, uCover; uniform vec3 uCam, uSunDir, uSunCol, uFirePos, uFireCol, uFlame, uGlim; uniform vec2 uOrigin, uCloudWind;
uniform vec4 uLvl[LEVELS], uSunLvl[LEVELS];
uniform sampler2DArray uH, uN, uSunH, uDet; uniform sampler2D uSky, uShadowT, uBurn; uniform sampler3D uNoise; uniform mat4 uShadowM;
const float PI = 3.14159265;
float sat(float x){ return clamp(x, 0., 1.); }
float lum(vec3 c){ return dot(c, vec3(.2126,.7152,.0722)); }
float h21(vec2 p){ vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q, q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float ign(vec2 p){ return fract(52.9829189*fract(dot(p, vec2(.06711056,.00583715)))); }

/* --- terrain lookups. p is in render space (world minus uOrigin) --- */
int levelAt(float d){ return clamp(int(ceil(log2(max(d, 1.)/${RANGE}.))), 0, LEVELS-1); }
float morphAt(float d, int k){ return sat((d/(${RANGE}.*exp2(float(k))) - .75)/.2); }
vec4 lvlUv(vec2 p, int k){ vec4 l = uLvl[k]; return vec4((p - l.xy)*l.z, l.w, 0.); }
vec2 heightK(vec2 p, int k){ return textureLod(uH, lvlUv(p,k).xyz, 0.).rg; }
vec2 heightAt(vec2 p, float d){ int k = levelAt(d); float m = morphAt(d,k); vec2 a = heightK(p,k); return m > 0. && k < LEVELS-1 ? mix(a, heightK(p,k+1), m) : a; }
vec4 surfAt(vec2 p, float d){
  int k = levelAt(d); float m = morphAt(d,k); vec4 a = textureLod(uN, lvlUv(p,k).xyz, 0.);
  return m > 0. && k < LEVELS-1 ? mix(a, textureLod(uN, lvlUv(p,k+1).xyz, 0.), m) : a;
}

/* --- light --- */
vec2 skyUv(vec3 d){ return vec2(atan(d.z, d.x)/(2.*PI) + .5, asin(clamp(d.y,-1.,1.))/PI + .5); }
vec3 skyAt(vec3 d, float lod){ return textureLod(uSky, skyUv(d), lod).rgb; }
/* the sky as seen, not as light: a deeper blue higher up, only where it is blue already, so dusk keeps its colours */
vec3 deepBlue(vec3 c, vec3 d){ float k = smoothstep(.0,.30,d.y)*.55+.45*smoothstep(-.01,.06,d.y); return c*mix(vec3(1.), vec3(.22,.56,1.12), k*smoothstep(1.05,1.9,c.b/max(c.r,1e-5))); }
vec3 ambientAt(vec3 n){ vec3 c = mix(skyAt(normalize(n + vec3(0,.25,0)), 6.), skyAt(vec3(0,1,0), 6.), .4)*1.15; return mix(c, vec3(lum(c)), .22) + uGlim*(.75+.25*n.y); }
/* mountains: each texel stores how high you must be to see the sun */
float mountainShadow(vec3 p){
  float d = max(abs(p.x-uCam.x), abs(p.z-uCam.z)); int k = clamp(int(ceil(log2(max(d,1.)/215.))), 0, LEVELS-1);
  vec4 l = uSunLvl[k]; vec2 s = textureLod(uSunH, vec3((p.xz-l.xy)*l.z, float(k)), 0.).rg;
  return smoothstep(-s.y, s.y, p.y - s.x + s.y*.6);
}
float coverAt(vec2 w){ return textureLod(uNoise, vec3(w/31000., .37), 0.).g*.62 + textureLod(uNoise, vec3(w/9000., .71), 0.).r*.38; }
float cloudShadow(vec3 p){
  vec2 w = p.xz + uSunDir.xz/max(uSunDir.y,.08)*max(1650.-p.y, 0.) + uOrigin + uCloudWind;
  float c = coverAt(w); return 1. - .82*smoothstep(1.-uCover, 1.-uCover+.16, c)*smoothstep(1900., 1500., p.y);
}
float dragonShadow(vec3 p, float bias, vec2 fc){
  vec4 s = uShadowM*vec4(p,1.); vec3 c = s.xyz*.5+.5;
  if (any(greaterThan(abs(c.xy-.5), vec2(.495))) || c.z > 1.) return 1.;
  float ang = ign(fc)*6.283, blockers = 0., gap = 0.;
  for (int i=0;i<5;i++){ float r = sqrt((float(i)+.5)/5.)*.012, a = ang + float(i)*2.4; float z = textureLod(uShadowT, c.xy+r*vec2(cos(a),sin(a)), 0.).r; if (z < c.z-bias){ blockers++; gap += c.z-z; } }
  if (blockers < .5) return 1.;
  float rad = clamp(gap/blockers*.12, .0006, .035), o = 0.;
  for (int i=0;i<11;i++){ float r = sqrt((float(i)+.5)/11.)*rad, a = ang + float(i)*2.39996; o += step(c.z-bias, textureLod(uShadowT, c.xy+r*vec2(cos(a),sin(a)), 0.).r); }
  return o/11.;
}
vec3 fireLight(vec3 p, vec3 n){ vec3 d = uFirePos-p; float r2 = dot(d,d); return uFireCol*(.25+.75*max(dot(n, d/sqrt(r2+1.)),0.))/(r2+30.); }
float ggx(vec3 n, vec3 v, vec3 l, float a, float f0){
  vec3 h = normalize(v+l); float nl = sat(dot(n,l)), nv = sat(dot(n,v))+1e-3, nh = sat(dot(n,h)), a2 = a*a, d = nh*nh*(a2-1.)+1.;
  float f = f0 + (1.-f0)*pow(1.-sat(dot(v,h)), 5.), vis = .5/mix(2.*nl*nv, nl+nv, a);
  return min(a2/(PI*d*d)*f*vis*nl, 40.);
}

/* --- cover shared by ground colour and tree placement --- */
float snowLine(vec2 w){ return 610. + 170.*sin(w.x/17000.+1.) + 60.*sin(w.y/9000.); }
/* slow change of country: -1 dark volcanic, 0 green alpine, 1 autumn and red rock */
float climate(vec2 w){ return clamp(1.35*sin(w.x/21000. + 1.6*sin(w.y/33000.) + .35)*cos(w.y/26000. - .3), -1., 1.); }
float forestAt(vec2 p, float h, float up, float gul){
  float n = textureLod(uDet, vec3(p/1024., 1.), 1.).r*.6 + textureLod(uDet, vec3(p/4096., 0.), 0.).r*.6;
  return smoothstep(.40,.56,n + .05*gul)*smoothstep(5.,13.,h)*(1.-smoothstep(330.,520.,h + 90.*(n-.5)))*smoothstep(.62,.77,up);
}`;

/** A material wired to the shared uniforms. */
export const mat = (o, extra = {}) => new THREE.ShaderMaterial({ ...o, glslVersion: THREE.GLSL3, uniforms: { ...U, ...extra } });

const tri = new THREE.BufferGeometry();
tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
const cam = new THREE.Camera(), quad = new THREE.Mesh(tri); quad.frustumCulled = false;
const FS_VERT = 'out vec2 vUv; void main(){ vUv = position.xy*.5+.5; gl_Position = vec4(position.xy, 0., 1.); }';
/** Full-screen pass. */
export const pass = (fragmentShader, uniforms = {}, o = {}) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: FS_VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, ...o });
export function draw(renderer, material, target, layer = 0) { quad.material = material; renderer.setRenderTarget(target, layer); renderer.render(quad, cam); }
export const target = (w, h, o = {}) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false, ...o });
