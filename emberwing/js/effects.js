// Everything made of particles: breath, fireballs, bursts, spray, smoke, and vapour from the wingtips.
import * as THREE from 'three';
import { U, LIB, mat } from './lib.js';

const MAX = 1500, R = (a, b) => a + (b - a) * Math.random();
export function createEffects(front, world, fireTint) {
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const a = new Float32Array(MAX * 4), b = new Float32Array(MAX * 4), A = new THREE.InstancedBufferAttribute(a, 4), B = new THREE.InstancedBufferAttribute(b, 4); A.setUsage(THREE.DynamicDrawUsage); B.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aPos', A); g.setAttribute('aLife', B);
  const own = { uTint: { value: new THREE.Vector3(...fireTint) }, uSceneZ: { value: null } }, blend = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };
  const mesh = new THREE.Mesh(g, mat({ ...blend, vertexShader: `${LIB} in vec4 aPos, aLife; out vec2 vQ; out vec4 vL; out vec3 vP; void main(){ vec3 c = (viewMatrix*vec4(aPos.xyz,1.)).xyz; float s = sin(aLife.z), k = cos(aLife.z); vec2 q = mat2(k,s,-s,k)*position.xy; float near = aLife.y > 4.2 ? clamp(-c.z/24., .12, 1.) : 1.; c.xy += q*aPos.w*near; vQ = position.xy; vL = aLife; vP = aPos.xyz; gl_Position = projectionMatrix*vec4(c,1.); }`,
    /* aLife: age 0..1, kind (0 fire, 1 spark, 2 spray, 3 smoke, 3.2 steam, 4 heart of a fireball, 4.5 of a hunter's), spin, seed */
    fragmentShader: `${LIB} in vec2 vQ; in vec4 vL; in vec3 vP; out vec4 o; uniform vec3 uTint; uniform sampler2D uSceneZ;
    void main(){ float z = texelFetch(uSceneZ, ivec2(gl_FragCoord.xy), 0).r; if (gl_FragCoord.z > z) discard; float r = length(vQ), t = vL.x; if (r > 1.) discard;
      if (vL.y < .5) { vec2 n = texture(uDet, vec3(vQ*.32+vL.w+vec2(0.,t*.35), 1.)).rg, m = texture(uDet, vec3(vQ*.8+vL.w*3.-t*.5, 1.)).rg; float d = smoothstep(1., .15, r + (n.x-.5)*1.5 + (m.x-.5)*.7)*smoothstep(1., .72, r); float heat = d*(1.-t)*(1.-t); vec3 c = mix(uTint*uTint, uTint, sat(heat*2.)); c = mix(c, vec3(1.,.86,.62), sat(heat*2.4-1.05)); float smoke = d*smoothstep(.45,.9,t)*(1.-t)*1.3; o = vec4(c*heat*heat*15.*smoothstep(.04,.42,heat)*smoothstep(0.,.06,t) + smoke*.12*ambientAt(vec3(0,1,0))*.4, smoke*.35); }
      else if (vL.y < 1.5) { o = vec4(uTint*exp(-r*r*7.)*(1.-t)*60., 0.); }
      else if (vL.y > 3.5) { float b = exp(-r*r*5.), n = texture(uDet, vec3(vQ*.4-uTime*.9+vL.w, 1.)).r; bool foe = vL.y > 4.2; vec3 c = mix(foe ? vec3(1.,.07,.03) : uTint, vec3(1.,.88,.62), sat(b*1.5-(foe ? .75 : .35))); o = vec4(c*(b*b*(.6+.9*n)*70. + exp(-r*3.)*smoothstep(1.,.5,r)*2.), 0.); }
      else if (vL.y > 2.5) { float n = texture(uDet, vec3(vQ*.3+vL.w+vec2(0.,t*.2), 1.)).r; float d = smoothstep(1.,.1,r+(n-.5)*1.4)*smoothstep(1.,.75,r)*smoothstep(0.,.1,t)*(1.-t)*.6; bool steam = vL.y > 3.1; if (steam) d *= .55; o = vec4((ambientAt(vec3(0,1,0))*(steam ? .85 : .10) + uSunCol*(steam ? .10 : .014))*d + (steam ? 0. : 1.)*uTint*d*exp(-t*14.)*1.5, d); }
      else { float n = texture(uDet, vec3(vQ*.4+vL.w, 1.)).r; float d = smoothstep(1.,.1,r+(n-.5)*1.4)*(1.-t)*.55; o = vec4((uSunCol*mountainShadow(vP)*.16+ambientAt(vec3(0,1,0)))*d*.85, d); } }` }, own)); mesh.frustumCulled = false; mesh.renderOrder = 5; front.add(mesh);
  const pool = Array.from({ length: MAX }, () => ({ life: 0, max: 1, p: [0, 0, 0], v: [0, 0, 0], size: 1, grow: 1, kind: 0, spin: 0, w: 0, seed: 0 })); let head = 0, due = 0, dueS = 0;
  const spawn = o => { const q = pool[head = (head + 1) % MAX]; Object.assign(q, { free: false, max: o.life, spin: R(0, 6), w: R(-2, 2), seed: Math.random() }, o); };

  // vapour ribbons from the wingtips, visible in hard turns and dives
  const N = 56, ribbon = [0, 1].map(() => { const q = new THREE.BufferGeometry(), p = new Float32Array(N * 6), al = new Float32Array(N * 2), I = []; for (let i = 0; i < N - 1; i++) { const o = i * 2; I.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); } q.setAttribute('position', new THREE.BufferAttribute(p, 3)); q.setAttribute('aA', new THREE.BufferAttribute(al, 1)); q.setIndex(I); const m = new THREE.Mesh(q, mat({ ...blend, side: THREE.DoubleSide, vertexShader: `${LIB} in float aA; out float vA; out vec3 vP; void main(){ vA = aA; vP = position; gl_Position = projectionMatrix*viewMatrix*vec4(position,1.); }`, fragmentShader: `${LIB} in float vA; in vec3 vP; out vec4 o; uniform sampler2D uSceneZ; void main(){ if (gl_FragCoord.z > texelFetch(uSceneZ, ivec2(gl_FragCoord.xy), 0).r) discard; o = vec4((uSunCol*.14*mountainShadow(vP)+ambientAt(vec3(0,1,0)))*vA*.8, vA); }` }, own)); m.frustumCulled = false; m.renderOrder = 4; front.add(m); return { q, p, al, pts: [] }; });

  function step(s, d, origin, input, ground, dt) {
    const o = [origin.x, 0, origin.z];
    if (d.glow > .25 && input.fire) { due += dt * 190; while (due > 1) { due--; const v = R(52, 84), j = () => R(-2.4, 2.4), f = Math.random() * dt; spawn({ kind: 0, life: R(.5, 1.0), size: R(.14, .26), grow: R(1.9, 3.6), p: [0, 1, 2].map(i => d.mouth.getComponent(i) + o[i] + d.aim.getComponent(i) * v * f), v: [s.vel[0] + d.aim.x * v + j(), s.vel[1] + d.aim.y * v + j(), s.vel[2] + d.aim.z * v + j()] }); if (Math.random() < .16) spawn({ kind: 1, life: R(.8, 2), size: R(.03, .08), grow: 0, p: [0, 1, 2].map(i => d.mouth.getComponent(i) + o[i]), v: [s.vel[0] * .9 + d.aim.x * v + j() * 3, s.vel[1] + d.aim.y * v + j() * 3, s.vel[2] * .9 + d.aim.z * v + j() * 3] }); } }
    if (s.water && s.clearance < 6.5) { dueS += dt * s.speed * 2.6 * (1 - s.clearance / 7); while (dueS > 1) { dueS--; const x = R(-1.6, 1.6); spawn({ kind: 2, life: R(.5, 1.2), size: R(.25, .6), grow: R(1.5, 3.4), p: [s.pos[0] + x - s.vel[0] * .03, .3, s.pos[2] + R(-1, 3)], v: [s.vel[0] * R(.2, .55) + x * 2, R(3, 8.5), s.vel[2] * R(.2, .55)] }); } }
    for (const q of pool) if (q.life > 0) { q.life -= dt; const k = Math.exp(-dt * (q.kind === 0 ? 1.9 : q.kind === 1 ? 1.1 : .8)); q.v[0] *= k; q.v[2] *= k; q.v[1] = q.v[1] * k + (q.kind === 2 ? -11 : q.kind === 1 ? -4 : q.kind === 3 ? 2.5 : 5) * dt; for (let i = 0; i < 3; i++) q.p[i] += q.v[i] * dt; q.spin += q.w * dt; if (q.kind < 2 && dt && !q.free) { const h = Math.max(0, ground && q.p[1] < 60 + ground.last ? ground.last : -99); if (q.p[1] < h) { q.p[1] = h; q.v[1] *= -.1; } } }
  }
  // --- bursts, all placed in world metres ---
  const flash = { p: [0, 0, 0], power: 0 }, near = (p, r) => p.map(x => x + R(-r, r));
  /** A ball of fire. k is its size, v the speed of whatever burst. */
  function burst(p, k = 1, v = [0, 0, 0]) {
    const n = Math.round(16 + 16 * k), dir = () => { const a = R(0, 6.283), y = R(-.35, 1), c = Math.sqrt(1 - y * y); return [Math.cos(a) * c, y, Math.sin(a) * c]; };
    for (let i = 0; i < n; i++) { const d = dir(), s = R(4, 17) * Math.sqrt(k); spawn({ kind: 0, free: true, life: R(.4, .95) * Math.sqrt(k), size: .8 * k, grow: R(1.4, 2.8) * k, p: near(p, .5 * k), v: d.map((x, j) => x * s + v[j] * .6) }); if (i % 2) spawn({ kind: 1, free: true, life: R(.7, 1.9), size: R(.05, .13) * Math.sqrt(k), grow: 0, p: p.slice(), v: d.map((x, j) => x * s * 2.4 + v[j] * .6) }); if (i % 4 === 0) spawn({ kind: 3, free: true, life: R(2, 3.6), size: k, grow: R(3, 5) * k, p: near(p, k), v: d.map((x, j) => x * s * .45 + v[j] * .4) }); }
    if (flash.power < 900 * k) { flash.p = p.slice(); flash.power = 900 * k; }
  }
  /** Water thrown up in a crown, then steam. */
  function splash(p, k = 1) {
    const n = Math.round(46 * k + 14), q = Math.sqrt(k); for (let i = 0; i < n; i++) { const a = R(0, 6.283), mid = i % 3 === 0, o = mid ? R(0, 1.4) : R(3, 7.5), u = mid ? R(11, 21) : R(6, 13); spawn({ kind: 2, life: R(.8, 1.9) * q, size: R(.10, .30) * q, grow: R(.35, 1.1) * q, p: [p[0] + Math.cos(a) * q * o * .16, .1, p[2] + Math.sin(a) * q * o * .16], v: [Math.cos(a) * o * q, u * q, Math.sin(a) * o * q] }); }
    for (let i = 0; i < 12 * k; i++) { const a = i / 12 / k * 6.283; spawn({ kind: 2, life: R(.7, 1.3), size: .3 * q, grow: R(1.2, 2.2) * q, p: [p[0] + Math.cos(a) * q, .1, p[2] + Math.sin(a) * q], v: [Math.cos(a) * 7 * q, R(1.5, 4), Math.sin(a) * 7 * q] }); }
    for (let i = 0; i < 3 * k; i++) spawn({ kind: 3.2, free: true, life: R(1.4, 2.6), size: q, grow: R(2.5, 4) * q, p: near([p[0], 1.5, p[2]], q), v: [R(-1, 3), R(2, 5), R(-1, 2)] });
  }
  /** Flame and smoke left behind by something moving. rate: puffs a second. */
  function trail(p, v, k, dt, rate, smoke = .3) { let n = dt * rate; for (n = Math.floor(n) + (Math.random() < n % 1 ? 1 : 0); n > 0; n--) { const f = Math.random() * dt, q = p.map((x, i) => x - v[i] * f + R(-.25, .25) * k); spawn(Math.random() < smoke ? { kind: 3, free: true, life: R(1.2, 2.6), size: .5 * k, grow: 2.6 * k, p: q, v: v.map(x => x * .12 + R(-1, 1)) } : { kind: 0, free: true, life: R(.25, .7), size: .45 * k, grow: 1.1 * k, p: q, v: v.map(x => x * .22 + R(-1.5, 1.5)) }); } }
  const tip = new THREE.Vector3(), side = new THREE.Vector3(), prev = new THREE.Vector3();
  function update(s, d, origin, cam, sceneZ, dt, balls = []) {
    own.uSceneZ.value = sceneZ; let n = 0; for (const q of balls) { a.set([q.p[0] - origin.x, q.p[1], q.p[2] - origin.z, q.foe ? 2.8 : 2.3], n * 4); b.set([0, q.foe ? 4.5 : 4, 0, q.life % 1], n * 4); n++; } for (const q of pool) if (q.life > 0 && n < MAX) { const t = 1 - q.life / q.max; a.set([q.p[0] - origin.x, q.p[1], q.p[2] - origin.z, q.size + q.grow * Math.pow(t, .7)], n * 4); b.set([t, q.kind, q.spin, q.seed], n * 4); n++; } A.needsUpdate = B.needsUpdate = true; g.instanceCount = n; mesh.visible = n > 0;
    const strength = THREE.MathUtils.clamp((s.load - 1.7) * .35 + (s.speed - 66) * .012, 0, .5);
    ribbon.forEach((r, k) => { tip.copy(d.wings.tips[k]).applyMatrix4(d.root.matrixWorld); if (dt > 0) { r.pts.unshift([tip.x + origin.x, tip.y, tip.z + origin.z, strength, 0]); r.pts.length = Math.min(r.pts.length, N); for (const p of r.pts) p[4] += dt; } let any = 0;
      for (let i = 0; i < N; i++) { const p = r.pts[Math.min(i, r.pts.length - 1)], q = r.pts[Math.min(i + 1, r.pts.length - 1)] || p; if (!p) break; tip.set(p[0] - origin.x, p[1], p[2] - origin.z); prev.set(q[0] - origin.x, q[1], q[2] - origin.z).sub(tip); side.copy(cam.position).sub(tip).cross(prev).normalize(); const w = .035 + p[4] * .16; r.p.set([tip.x + side.x * w, tip.y + side.y * w, tip.z + side.z * w, tip.x - side.x * w, tip.y - side.y * w, tip.z - side.z * w], i * 6); const al = p[3] * Math.max(0, 1 - i / N) * Math.min(1, i / 3); r.al[i * 2] = r.al[i * 2 + 1] = al; any += al; } r.q.attributes.position.needsUpdate = r.q.attributes.aA.needsUpdate = true; r.visible = any > 0; });
    const c = d.hide.fire, p = d.glow * (.85 + .15 * Math.sin(s.time * 37)) * 420; own.uTint.value.set(...c); U.uFireCol.value.set(c[0] * p, c[1] * p, c[2] * p); U.uFlame.value.set(...c); U.uFirePos.value.copy(d.mouth).addScaledVector(d.aim, 7);
    if (flash.power > p + 5) { const f = flash.power; U.uFireCol.value.set(c[0] * f, c[1] * f, c[2] * f); U.uFirePos.value.set(flash.p[0] - origin.x, flash.p[1] + 3, flash.p[2] - origin.z); } flash.power *= Math.exp(-dt * 5);
  }
  return { step, update, burst, splash, trail };
}
