// What the deepest regions do to you: rivers that carry you, arms that lash, and lights that sweep.
import * as THREE from 'three';
import { Kit, M, V } from './kit.js';
import { mat, LIB, solid } from './lib.js';
import { ZONES, clamp, smooth } from './world.js';
const N = 14, LONG = 36, UP = V(0, 1, 0), WORLD = 'out vec3 vP; out vec2 vU; void main(){ vU = uv; vec4 w = modelMatrix*vec4(position,1.); vP = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }';

export function createHazards(scene, spots, on) {
  const groups = ZONES.map((_, i) => { if (i < 5) return null; const g = new THREE.Group(); scene.add(g); return g; });
  // --- rivers of the crystal caverns ---
  const flows = spots[5].currents.map(c => { const g = new THREE.TubeGeometry(c.curve, 120, 7.5, 20), m = new THREE.Mesh(g, mat({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: WORLD, fragmentShader: LIB + /* glsl */`in vec3 vP; in vec2 vU; out vec4 o; uniform float uLen;
    void main(){ float s = vU.x*uLen, d = distance(vP,uCam); float a = texture(uNoise, vec2(s*.006-uTime*.16, vU.y*2.)).r, b = texture(uNoise, vec2(s*.013-uTime*.33, vU.y*4.+.3)).r; float k = smoothstep(.46,.78,a*.55+b*.55); k = k*k*1.5+.035; float dash = smoothstep(.90,1.,sin(s*.42-uTime*7.)*.5+.5)*.10; k = (k+dash)*smoothstep(0.,.05,vU.x)*smoothstep(1.,.95,vU.x); o = vec4(vec3(.35,.85,1.)*k*exp(-uDens*1.1*d)*smoothstep(1.,14.,d)*.55, 1.); }` }, { uLen: { value: c.len } })); m.renderOrder = 4; groups[5].add(m); return c; });
  const T = V(), F = V();
  // --- arms of the garden: one skin, each bent along its own line ---
  const armG = (() => { const nu = 48, nv = 12, P = [], A = [], I = []; for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { P.push(j / nv * Math.PI * 2, 0, 0); A.push(i / nu); } for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * (nv + 1) + j, b = a + nv + 1; I.push(a, b, a + 1, a + 1, b, b + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aT', new THREE.Float32BufferAttribute(A, 1)); g.setIndex(I); return g; })();
  const thick = t => 2.3 * Math.pow(1 - t, .85) + .22;
  const arms = spots[6].arms.map((foot, i) => { const spine = Array.from({ length: N }, () => V()), u = { uSpine: { value: spine }, uSide: { value: V(1, 0, 0) }, uRage: { value: 0 } }, mesh = new THREE.Mesh(armG, mat({ side: THREE.DoubleSide, vertexShader: LIB + /* glsl */`in float aT; uniform vec3 uSpine[${N}], uSide; out vec3 vP, vN, vQ; vec3 s(int i){ return uSpine[clamp(i,0,${N - 1})]; } vec3 at(float x){ int i = int(floor(x)); float t = x-float(i); vec3 a=s(i-1),b=s(i),c=s(i+1),d=s(i+2); return .5*((2.*b)+(c-a)*t+(2.*a-5.*b+4.*c-d)*t*t+(3.*b-a-3.*c+d)*t*t*t); }
      void main(){ float x = aT*${N - 1}.; vec3 c = at(x), f = normalize(at(min(x+.2,${N - 1}.))-at(max(x-.2,0.))), sd = normalize(uSide-f*dot(uSide,f)), out_ = cross(sd,f), n = out_*cos(position.x)+sd*sin(position.x); vN = n; vQ = vec3(position.x,aT,0.); vP = c+n*(2.3*pow(max(1.-aT,0.),.85)+.22); gl_Position = projectionMatrix*viewMatrix*vec4(vP,1.); }`, fragmentShader: LIB + /* glsl */`in vec3 vP, vN, vQ; out vec4 o; uniform float uRage;
      void main(){ vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n; float a = texture(uNoise, vec2(vQ.x*.16,vQ.y*1.7)).r, b = texture(uNoise, vec2(vQ.x*.5,vQ.y*5.)).b; vec3 c = mix(vec3(.20,.055,.085), vec3(.42,.17,.12), smoothstep(.45,.7,a)); float under = smoothstep(2.3,2.7,min(vQ.x,6.2832-vQ.x)); c = mix(c, vec3(.50,.36,.30), under*.8);
        float along = pow(vQ.y,1.25)*34., w = min(vQ.x,6.2832-vQ.x)-2.72; vec2 q = vec2(w*2.6, fract(along)-.5); float r = length(q), cup = smoothstep(.46,.36,r)*under, rim = smoothstep(.10,.0,abs(r-.36))*under; vec3 glow = mix(vec3(.35,.9,.22),vec3(2.6,.20,.10),uRage); vec3 em = glow*(rim*(.55+uRage*2.2)+cup*.16); em += glow*uRage*.10; o = vec4(fogged(lit(vP, bump(vP,n,a*.35+b*.12-cup*.2), c*(.6+.6*b), .8, .85, em), vP),1.); }` }, u)); mesh.frustumCulled = false; groups[6].add(mesh);
    return { foot, spine, u, mesh, mode: 'idle', t: 0, seed: i * 1.7, dir: V(Math.cos(i * 2.1), 0, Math.sin(i * 2.1)), lean: .2, curl: 1.8, stiff: 2.2, aim: V(), hit: false }; });
  const bend = (a, time) => { const p = T.copy(a.foot), g = LONG / (N - 1); a.spine[0].copy(p); for (let i = 1; i < N; i++) { const t = i / (N - 1), th = a.lean * Math.min(1, t * a.stiff) + a.curl * t * t * t + (a.mode === 'lash' ? 0 : .20 * Math.sin(time * 1.1 + a.seed - t * 3.4) * t); p.addScaledVector(a.dir, Math.sin(th) * g); p.y += Math.cos(th) * g; a.spine[i].copy(p); } a.u.uSide.value.set(-a.dir.z, 0, a.dir.x); };
  let next = 0, seen = false;
  // --- the eyes ---
  const eyes = spots[6].eyes.map(p => { const k = new Kit(); k.add(new THREE.SphereGeometry(4.3, 32, 20), null, [.75, .70, .10], .28); k.add(new THREE.SphereGeometry(1, 20, 12), M(0, 0, 3.75, 0, 0, 0, .55, 2.5, .72), [.004, .004, .004]); for (let i = 0; i < 26; i++) { const a = i / 26 * 6.283; k.add(new THREE.BoxGeometry(.16, 1.5, .1), M(Math.cos(a) * 1.9, Math.sin(a) * 2.2, 3.62, 0, 0, a - Math.PI / 2), [1, .45, .06], .7); } const m = new THREE.Mesh(k.build(), solid({ gloss: 1, scale: .4, rough: .03, moss: 0 })); m.position.copy(p); groups[6].add(m); return m; });
  // --- the star's old guards ---
  const guardM = solid({ gloss: .9, scale: .4, rough: .05, moss: 0 }), wards = spots[7].wards.map((w, i) => { const g = new THREE.Group(), rings = [6.2, 5.3, 4.5].map((r, j) => { const k = new Kit(); k.add(new THREE.TorusGeometry(r, .32, 8, 56), null, [.55, .42, .20], .06); k.add(new THREE.TorusGeometry(r + .28, .09, 6, 56), null, [1, .7, .25], 1); const m = new THREE.Mesh(k.build(), guardM); m.rotation.set(j, j * 2, 0); g.add(m); return m; });
    const rays = new THREE.Group(), off = { value: 1 }; for (const s of [0, Math.PI]) { const m = new THREE.Mesh(new THREE.CylinderGeometry(1.0, .55, w.r - 7, 12, 1, true).rotateZ(-Math.PI / 2).translate((w.r + 7) / 2, 0, 0), mat({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: 'out vec3 vP, vN; out vec2 vU; void main(){ vU = uv; vN = normalize(mat3(modelMatrix)*normal); vec4 w = modelMatrix*vec4(position,1.); vP = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }', fragmentShader: LIB + 'in vec3 vP, vN; in vec2 vU; out vec4 o; uniform float uOn; void main(){ float f = abs(dot(normalize(vN),normalize(uCam-vP))), n = texture(uNoise, vec2(vU.x*.5,vU.y*.7-uTime*1.4)).r; o = vec4((vec3(1.,.07,.03)*(.5+n)*1.5+vec3(1.,.30,.14)*pow(f,4.)*.9)*uOn*1.5*smoothstep(0.,.06,1.-vU.y)*exp(-uDens*.8*distance(vP,uCam)), 1.); }' }, { uOn: off })); m.rotation.y = s; m.renderOrder = 5; rays.add(m); }
    g.add(rays); g.position.copy(w.pos); groups[7].add(g); return { ...w, g, rings, rays, power: off, a: i * 1.3, rest: 0, base: w.pos.y }; });
  const L = V();
  return {
    flows, arms, wards,
    reset() { next = 0; seen = false; for (const a of arms) { a.mode = 'idle'; a.t = 0; } for (const w of wards) w.rest = 0; },
    /** The pulse: arms curl up, guards go dark. Returns how many. */
    scare(p, r, zone) { let n = 0; if (zone === 6) for (const a of arms) if (a.mode !== 'cower' && (a.foot.distanceTo(p) < r + 8)) { a.mode = 'cower'; a.t = 6.5; n++; } if (zone === 7) for (const w of wards) if (!w.rest && w.g.position.distanceTo(p) < r + 8) { w.rest = 6.5; n++; } return n; },
    /** Before the ground is checked: how the water itself moves the submarine. */
    carry(pos, dt, zone) {
      if (zone !== 5) return 0; let best = 1e9, c = null, j = 0; for (const f of flows) for (let i = 0; i < f.pts.length; i++) { const d = f.pts[i].distanceToSquared(pos); if (d < best) { best = d; c = f; j = i; } }
      const k = smooth(8.5, 4.5, Math.sqrt(best)); if (k <= 0) return 0; const a = c.pts[Math.max(0, j - 1)], b = c.pts[Math.min(c.pts.length - 1, j + 1)]; F.copy(b).sub(a).normalize(); const end = Math.min(1, (c.pts.length - 1 - j) / 5); T.copy(c.pts[j]).sub(pos); T.addScaledVector(F, -T.dot(F)); pos.addScaledVector(F, 19 * k * end * dt).addScaledVector(T, .9 * k * end * dt); return k * end;
    },
    update(dt, time, zone, sub, vel, live) {
      groups.forEach((g, i) => { if (g) g.visible = Math.abs(i - zone) < 2; });
      if (Math.abs(zone - 6) < 2) { next -= dt;
        for (const a of arms) {
          const d = a.foot.distanceTo(sub), can = live && zone === 6; if (d > 260) { a.mesh.visible = false; continue; } a.mesh.visible = true; a.t -= dt; let lean = .22 + .16 * Math.sin(time * .5 + a.seed), curl = 1.9 + .5 * Math.sin(time * .7 + a.seed * 2), rate = 1.6, rage = 0;
          if (a.mode === 'idle') { if (can && d < 31 && a.t < 0 && next < 0) { a.mode = 'wind'; a.t = .95; next = 1.6; on.wind(); } }
          else if (a.mode === 'wind') { lean = -.55; curl = 2.7; rate = 4; rage = 1; if (d < 60) { F.copy(sub).sub(a.foot).setY(0).normalize(); a.dir.lerp(F, 1 - Math.exp(-dt * 6)).normalize(); } if (a.t < 0) { a.mode = 'lash'; a.t = .75; a.hit = false; a.aim.copy(sub).addScaledVector(vel, .16).sub(a.foot); a.dir.copy(a.aim).setY(0).normalize(); on.lash(); } }
          else if (a.mode === 'lash') { lean = Math.atan2(Math.hypot(a.aim.x, a.aim.z), Math.max(a.aim.y, -4)); curl = .1; rate = 8.5; rage = 1; if (a.t < 0) { a.mode = 'rest'; a.t = 1.2; } }
          else if (a.mode === 'rest') { lean = .5; curl = 1.2; rate = 2; if (a.t < 0) { a.mode = 'idle'; a.t = 1.3; } }
          else { lean = -.1; curl = 5.2; rate = 5; if (a.t < 0) { a.mode = 'idle'; a.t = .6; } }
          const q = 1 - Math.exp(-dt * rate); a.lean += (lean - a.lean) * q; a.curl += (curl - a.curl) * q; a.stiff += ((a.mode === 'lash' ? 16 : 2.2) - a.stiff) * q; a.u.uRage.value += (rage - a.u.uRage.value) * (1 - Math.exp(-dt * 7)); bend(a, time);
          if (live && d < LONG + 6) for (let i = 1; i < N; i++) { T.copy(sub).sub(a.spine[i]); const e = T.length(), r = thick(i / (N - 1)) + 1.7; if (e >= r) continue; T.divideScalar(e || 1); if (a.mode === 'lash' && !a.hit) { a.hit = true; if (on.hit(14, a.spine[i], 'arm')) vel.addScaledVector(a.dir, 16).addScaledVector(T, 6); } else { sub.addScaledVector(T, r - e); vel.addScaledVector(T, 2); } }
        }
        for (const e of eyes) { T.copy(sub).sub(e.position); if (T.length() < 190) e.quaternion.slerp(new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), F.copy(T.normalize()).setZ(Math.max(.45, T.z)).normalize()), 1 - Math.exp(-dt * 2.5)); } if (live && zone === 6 && !seen && eyes[0].position.distanceTo(sub) < 95) { seen = true; on.seen(); }
      }
      if (zone >= 6) for (const w of wards) {
        w.rest = Math.max(0, w.rest - dt); const up = w.rest ? 0 : 1; w.power.value += (up - w.power.value) * (1 - Math.exp(-dt * (up ? 1.6 : 9))); w.a += w.v * dt * (.25 + .75 * w.power.value); w.g.position.y = w.base + Math.sin(time * .6 + w.a * .3) * 2.2; w.rays.rotation.y = -w.a; w.rings.forEach((r, j) => { r.rotation.x += dt * (.5 + j * .3) * (.2 + w.power.value); r.rotation.y += dt * (.7 - j * .2); });
        if (!live || zone !== 7 || w.rest || w.power.value < .75) continue; L.copy(sub).sub(w.g.position); const r = Math.hypot(L.x, L.z); if (Math.abs(L.y) > 2.3 || r < 7 || r > w.r + 1) continue; const off = Math.abs(L.z * Math.cos(w.a) - L.x * Math.sin(w.a)); if (off < 2.2 && on.hit(18, w.g.position, 'ray')) { const s = Math.sign(w.v); vel.x += -Math.sin(w.a) * 0 + L.x / r * 12; vel.z += L.z / r * 12; vel.y += (L.y < 0 ? -6 : 6) * Math.abs(s); }
      }
    },
  };
}
