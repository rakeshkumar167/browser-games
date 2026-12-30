// Draws the birds of flocks.js: one small modelled bird, coloured and proportioned per kind.
import * as THREE from 'three';
import { LIB, mat } from './lib.js';
import { createFlocks, KINDS } from './flocks.js';

export function createBirds(scene, ground) {
  const flocks = createFlocks({ ground }), n = flocks.birds.length, P = [], A = [], I = [];                    // A: part (0 body, 1 wing, 2 tail), along, across
  const rings = [[-.62, .0, .01], [-.50, .015, .035], [-.40, .05, .085], [-.26, .03, .085], [-.05, 0, .14], [.2, 0, .12], [.42, .02, .05]], S = 6;
  rings.forEach(([z, y, r], i) => { for (let j = 0; j < S; j++) { const a = j / S * 6.2832; P.push(Math.cos(a) * r, y + Math.sin(a) * r, z); A.push(0, i / 6, Math.sin(a)); if (i < rings.length - 1) { const q = i * S + j, w = i * S + (j + 1) % S; I.push(q, w, q + S, w, w + S, q + S); } } });
  let o = P.length / 3; P.push(-.05, .03, .36, .05, .03, .36, .17, .02, .72, -.17, .02, .72); A.push(2, 0, 0, 2, 0, 0, 2, 1, 0, 2, 1, 0); I.push(o, o + 1, o + 2, o, o + 2, o + 3);
  for (const s of [-1, 1]) { o = P.length / 3;[[0, -.16, .17], [.3, -.22, .16], [.5, -.21, .17], [.78, -.08, .19], [1, .16, .22]].forEach(([x, a, b], i) => { P.push(s * (.06 + .94 * x), .05, a, s * (.06 + .94 * x), .05, b); A.push(1, x, 0, 1, x, 1); if (i < 4) { const q = o + i * 2; I.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); } }); }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aPart', new THREE.Float32BufferAttribute(A, 3)); g.setIndex(I);
  const a = new Float32Array(n * 4), b = new Float32Array(n * 4), aA = new THREE.InstancedBufferAttribute(a, 4), aB = new THREE.InstancedBufferAttribute(b, 4); aA.setUsage(THREE.DynamicDrawUsage); aB.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aAt', aA); g.setAttribute('aHow', aB);
  const mesh = new THREE.Mesh(g, mat({ side: THREE.DoubleSide,
    /* aAt: position, half span. aHow: heading, climb, bank, wing angle + 10 * (kind + 4 if burning) */
    vertexShader: `${LIB} in vec3 aPart; in vec4 aAt, aHow; out vec3 vP, vA, vN; flat out float vK, vB;
    void main(){ float code = floor((aHow.w+5.)/10.), wing = aHow.w - code*10.; vB = step(3.5, code); vK = code - 4.*vB; vA = aPart; vec3 p = position, n = normalize(vec3(position.x, aPart.z*length(vec2(position.x, .001))/max(sqrt(max(1.-aPart.z*aPart.z,0.)),.15), (aPart.y-.45)*.10));
      vec4 form = vK < .5 ? vec4(.78,1.,.9,1.) : vK < 1.5 ? vec4(1.05,1.25,1.1,.8) : vK < 2.5 ? vec4(.8,1.05,1.05,.7) : vec4(1.45,.95,1.05,1.35); /* wing chord, body length, girth, tail */
      if (aPart.x < .5) { p.z *= form.y; p.xy *= form.z; if (vK > 1.5 && vK < 2.5 && p.z < -.3) { p.z -= .34*smoothstep(-.3,-.5,position.z); p.xy *= .72; } }
      else if (aPart.x > 1.5) { p.x *= form.w; p.z *= form.y; }
      else { float s = aPart.y, x = abs(p.x), bend = wing*1.0, tip = wing*1.45 - .22*cos(asin(clamp(wing,-1.,1.))); p.z = p.z*form.x + s*s*(vK < .5 ? .14 : vK < 1.5 ? .10 : 0.); float in1 = min(x,.5), out1 = max(x-.5,0.); p.x = sign(p.x)*(in1*cos(bend) + out1*cos(tip)); p.y += in1*sin(bend) + out1*sin(tip); }
      p *= aAt.w; float c = cos(aHow.z), s = sin(aHow.z); p.xy = mat2(c,-s,s,c)*p.xy; n.xy = mat2(c,-s,s,c)*n.xy; c = cos(aHow.y); s = sin(aHow.y); p.yz = mat2(c,-s,s,c)*p.yz; n.yz = mat2(c,-s,s,c)*n.yz; c = cos(aHow.x); s = sin(aHow.x); p.xz = vec2(c*p.x - s*p.z, s*p.x + c*p.z); n.xz = vec2(c*n.x - s*n.z, s*n.x + c*n.z); vN = n;
      vP = aAt.xyz + p; gl_Position = projectionMatrix*viewMatrix*vec4(vP,1.); }`,
    fragmentShader: `${LIB} in vec3 vP, vA, vN; flat in float vK, vB; out vec4 o;
    void main(){ vec3 N = normalize(cross(dFdx(vP), dFdy(vP))), V = normalize(uCam-vP); if (dot(N,V) < 0.) N = -N; if (vA.x < .5) N = normalize(vN); bool wing = vA.x > .5 && vA.x < 1.5, tail = vA.x > 1.5; float top = step(0., N.y); vec3 c;
      if (vK < .5) { c = vec3(.72,.72,.70); if (wing) c = mix(mix(vec3(.70), vec3(.33,.36,.40), top), vec3(.03), smoothstep(.80,.88,vA.y)); if (vA.x < .5 && vA.y < .12) c = vec3(.62,.38,.04); }
      else if (vK < 1.5) { c = mix(vec3(.018,.020,.026), vec3(.03,.05,.055), pow(1.-sat(dot(N,V)),2.)); if (vA.x < .5 && vA.y < .12) c = vec3(.35,.28,.08); }
      else if (vK < 2.5) { c = vec3(.17,.13,.095); if (vA.x < .5) c = vA.y < .5 ? vec3(.02,.02,.022) : mix(vec3(.30,.26,.21), vec3(.16,.12,.09), step(0.,vA.z)); if (wing) c = mix(c, vec3(.05,.042,.036), smoothstep(.45,.7,vA.z)); if (tail) c = mix(vec3(.65), vec3(.02), smoothstep(.35,.45,vA.y)); }
      else { c = mix(vec3(.34,.27,.19), vec3(.105,.062,.035), top); if (wing) c *= mix(1., .62+.38*step(.5, fract(vA.z*3.5)), .8)*mix(1., .5, smoothstep(.82,1.,vA.y)); if (tail) c = mix(vec3(.30,.10,.035), vec3(.04), smoothstep(.8,.9,vA.y)); }
      c = mix(c, vec3(.012), vB); vec3 sun = uSunCol*mountainShadow(vP)*cloudShadow(vP); float nl = dot(N,uSunDir); vec3 col = c/PI*sun*max(nl,0.) + c*(ambientAt(N) + uGlim*4.) + (wing ? c*sun*.10*max(-nl,0.) : vec3(0)) + c*fireLight(vP,N) + uFlame*vB*3.; o = vec4(col, 1.); }` })); mesh.frustumCulled = false; scene.add(mesh);
  function update(origin) { let k = 0; for (const q of flocks.birds) { if (q.state === 'gone') continue; const v = q.v; a.set([q.p[0] - origin.x, q.p[1], q.p[2] - origin.z, KINDS[q.kind].half], k * 4); b.set([Math.atan2(v[0], -v[2]), Math.atan2(v[1], Math.hypot(v[0], v[2])) * .7, q.bank, Math.max(-1.2, Math.min(1.2, q.wing)) + 10 * (q.kind + (q.state === 'burn' ? 4 : 0))], k * 4); k++; } g.instanceCount = k; mesh.visible = k > 0; aA.needsUpdate = aB.needsUpdate = true; }
  return { ...flocks, update, mesh };
}
