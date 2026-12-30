// The shape of the world, written twice: GLSL for drawing, JavaScript for physics.
// Both use the same integer hash, so the ground you see is the ground you touch.
// If you change one version, change the other (tests/emberwing checks they agree).

export const HEIGHT_GLSL = /* glsl */`
uint hash2(ivec2 q){ uint n = uint(q.x)*1597334673u ^ uint(q.y)*3812015801u; n = (n ^ (n>>15))*2246822519u; n ^= n>>13; n *= 3266489917u; return n ^ (n>>16); }
vec2 grad2(ivec2 q){ uint n = hash2(q); return vec2(float(n & 65535u), float(n >> 16))/32767.5 - 1.; }
/* gradient noise, roughly -1..1 */
float gn(vec2 p){
  vec2 i = floor(p), f = p - i; ivec2 q = ivec2(i);
  vec2 u = f*f*f*(f*(f*6.-15.)+10.);
  float a = dot(grad2(q), f), b = dot(grad2(q+ivec2(1,0)), f-vec2(1,0)), c = dot(grad2(q+ivec2(0,1)), f-vec2(0,1)), d = dot(grad2(q+ivec2(1,1)), f-vec2(1,1));
  return 1.35*mix(mix(a,b,u.x), mix(c,d,u.x), u.y);
}
float ridge(float n){ return 1.03 - sqrt(n*n + .0012)*1.6; }
float baseHeight(vec2 p){
  float c = gn(p/15000. + 3.7) + .45*gn(p/6100. + 11.3);
  float m = smoothstep(-.45, .5, c);
  vec2 q = p + 420.*vec2(gn(p/2300. + 5.1), gn(p/2300. + 31.7));
  /* sharp crests that branch: each finer ridge only grows on the back of a bigger one */
  float r = 0., k = 1., a = .55, wl = 3300.;
  for (int i=0; i<5; i++) { float n = ridge(gn(q/wl + float(i)*7.3)); n = max(n, 0.); n *= n; r += n*k*a; k = clamp(n*1.7 + .12, 0., 1.); a *= .5; wl *= .48; }
  float hills = 95. + 120.*gn(q/1700. + 19.2) + 46.*gn(q/620. + 40.4);
  float H = hills*(.45 + .55*m) + m*1750.*pow(r, 1.15) + 110.*c;
  float river = abs(gn(q/6200. + 57.3) + .16*gn(p/1500. + 71.9));
  float v = smoothstep(.016, .27 + .10*gn(p/2700. + 13.1), river);
  return mix(-22., H, v);
}
/* gullies that run downhill: stripes laid across the slope, octave by octave */
vec3 gully(vec2 p, vec2 dir){
  vec2 i = floor(p), f = p - i; ivec2 q = ivec2(i);
  vec3 s = vec3(0); float wt = 1e-4;
  for (int y=-1; y<=1; y++) for (int x=-1; x<=1; x++) {
    vec2 r = f - vec2(x,y) - .5 - .25*grad2(q + ivec2(x,y) + 977);
    float w = max(0., 1. - dot(r,r)/1.56); w = w*w*w; wt += w;
    float a = 6.2831853*dot(r, dir);
    s += w*vec3(cos(a), -sin(a)*dir*6.2831853);
  }
  s /= wt; float cr = 1. - s.x*.999 + .12; /* round beds, sharp spurs */ return vec3(1.35 - 1.3435*sqrt(cr), s.yz*min(.6718/sqrt(cr), .9));
}
/* x: height in metres, y: gully depth (-1 in the bed, 1 on the spur). texel: smallest detail worth adding */
vec2 terrain(vec2 p, float texel){
  float h = baseHeight(p);
  const float e = 45.; /* wide, so crests turn the gullies gradually */
  float ga = baseHeight(p + vec2(e,-e*.5)), gb = baseHeight(p + vec2(-e,-e*.5)), gc = baseHeight(p + vec2(0,e));
  vec2 g = vec2((ga-gb)/(2.*e), (gc-.5*(ga+gb))/(1.5*e));
  float s0 = length(g), land = smoothstep(-8., 26., h), acc = 0.;
  float wl = 460., amp = 40.*land*smoothstep(.03, .6, s0), k = 1.;
  for (int i=0; i<5; i++) {
    float fade = clamp(wl/(texel*3.) - 1., 0., 1.);
    if (fade <= 0.) break;
    vec2 dir = vec2(-g.y, g.x)/(length(g) + .22);
    vec3 r = gully(p/wl + float(i)*17.3 + .30*vec2(gn(p/(wl*1.7)+3.3), gn(p/(wl*1.7)+61.7)), dir);
    h += r.x*amp*fade; g += r.yz*amp*fade/wl*.5; acc += r.x*k*fade;
    wl *= .46; amp *= .54; k *= .7;
  }
  float rough = land*(.25 + smoothstep(.25, .9, s0));
  float f1 = clamp(17./(texel*3.) - 1., 0., 1.), f2 = clamp(6./(texel*3.) - 1., 0., 1.);
  if (f1 > 0.) h += rough*f1*2.6*gn(p/17. + 9.1);
  if (f2 > 0.) h += rough*f2*.8*gn(p/6. + 23.);
  return vec2(h, clamp(acc*.45, -1., 1.));
}`;

const imul = Math.imul;
const hash2 = (x, y) => { let n = imul(x, 1597334673) ^ imul(y, 3812015801); n = imul(n ^ (n >>> 15), 2246822519); n ^= n >>> 13; n = imul(n, 3266489917); return (n ^ (n >>> 16)) >>> 0; };
export const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
export const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;

export function gn(x, y) {
  const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j;
  const ux = fx * fx * fx * (fx * (fx * 6 - 15) + 10), uy = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  const c = (a, b) => { const n = hash2(i + a, j + b); return ((n & 65535) / 32767.5 - 1) * (fx - a) + ((n >>> 16) / 32767.5 - 1) * (fy - b); };
  return 1.35 * mix(mix(c(0, 0), c(1, 0), ux), mix(c(0, 1), c(1, 1), ux), uy);
}
const ridge = n => 1.03 - Math.sqrt(n * n + .0012) * 1.6;

export function baseHeight(x, y) {
  const n = (s, o, a = x, b = y) => gn(a / s + o, b / s + o);
  const c = n(15000, 3.7) + .45 * n(6100, 11.3), m = smoothstep(-.45, .5, c);
  const qx = x + 420 * n(2300, 5.1), qy = y + 420 * n(2300, 31.7), w = (s, o) => n(s, o, qx, qy);
  let r = 0, k = 1, a = .55, wl = 3300;
  for (let i = 0; i < 5; i++) { let v = Math.max(0, ridge(w(wl, i * 7.3))); v *= v; r += v * k * a; k = clamp(v * 1.7 + .12, 0, 1); a *= .5; wl *= .48; }
  const hills = 95 + 120 * w(1700, 19.2) + 46 * w(620, 40.4);
  const H = hills * (.45 + .55 * m) + m * 1750 * Math.pow(r, 1.15) + 110 * c;
  const river = Math.abs(w(6200, 57.3) + .16 * n(1500, 71.9));
  return mix(-22, H, smoothstep(.016, .27 + .1 * n(2700, 13.1), river));
}

const TAU = 6.2831853;
/** Ground height in metres at world x, z. Matches terrain(p, small texel) in the GLSL above. */
export function terrainHeight(x, y) {
  let h = baseHeight(x, y);
  const e = 45, ga = baseHeight(x + e, y - e / 2), gb = baseHeight(x - e, y - e / 2), gc = baseHeight(x, y + e); let gx = (ga - gb) / (2 * e), gy = (gc - (ga + gb) / 2) / (1.5 * e);
  const s0 = Math.hypot(gx, gy), land = smoothstep(-8, 26, h);
  let wl = 460, amp = 40 * land * smoothstep(.03, .6, s0);
  for (let o = 0; o < 5; o++) {
    const L = Math.hypot(gx, gy) + .22, dx = -gy / L, dy = gx / L, u = wl * 1.7, px = x / wl + o * 17.3 + .3 * gn(x / u + 3.3, y / u + 3.3), py = y / wl + o * 17.3 + .3 * gn(x / u + 61.7, y / u + 61.7);
    const i = Math.floor(px), j = Math.floor(py), fx = px - i, fy = py - j;
    let c = 0, s = 0, wt = 1e-4;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
      const n = hash2(i + a + 977, j + b + 977);
      const rx = fx - a - .5 - .25 * ((n & 65535) / 32767.5 - 1), ry = fy - b - .5 - .25 * ((n >>> 16) / 32767.5 - 1);
      let w = Math.max(0, 1 - (rx * rx + ry * ry) / 1.56); w = w * w * w; wt += w;
      const an = TAU * (rx * dx + ry * dy); c += w * Math.cos(an); s -= w * Math.sin(an) * TAU;
    }
    c /= wt; const cr = 1 - c * .999 + .12; s = s / wt * Math.min(.6718 / Math.sqrt(cr), .9); h += (1.35 - 1.3435 * Math.sqrt(cr)) * amp; gx += s * dx * amp / wl * .5; gy += s * dy * amp / wl * .5;
    wl *= .46; amp *= .54;
  }
  const rough = land * (.25 + smoothstep(.25, .9, s0));
  return h + rough * (2.6 * gn(x / 17 + 9.1, y / 17 + 9.1) + .8 * gn(x / 6 + 23, y / 6 + 23));
}
