// Draws what optics.js worked out. Beams, the light they spill on the floor, and a flare wherever they land.
import * as THREE from 'three';
export const HEIGHT = 0.95;   // every beam runs at this height
const MAX = 200;

const VERT = `attribute vec3 a, b, col; attribute vec2 quad; attribute float far, power; uniform float uFlat, uWide; varying vec2 vS; varying vec3 vC; varying float vFar, vLen, vAt;
void main(){ vec3 p = a, q = b; vec3 d = normalize(q-p); float L = distance(p,q);
  if (uFlat > .5) { p.y = q.y = .012; }
  float pad = uFlat > .5 ? .25 : .015; float s = mix(-pad, L+pad, quad.x); vec3 w = p + d*s;
  vec3 side = uFlat > .5 ? normalize(cross(d, vec3(0.,1.,0.))) : normalize(cross(d, cameraPosition - w));
  vS = quad; vC = col*power; vLen = L; vAt = s; vFar = far + s; gl_Position = projectionMatrix*viewMatrix*vec4(w + side*(quad.y*uWide), 1.); }`;
const BEAM = `varying vec2 vS; varying vec3 vC; varying float vFar, vLen, vAt; uniform float uTime, uReach, uGain, uHot;
void main(){ if (vFar > uReach) discard; float y = abs(vS.y), core = exp(-y*y*260.), mid = exp(-y*y*38.), halo = pow(max(0.,1.-y),3.);
  float flow = .88 + .12*sin(vFar*5. - uTime*5.) * sin(vFar*2.3 - uTime*3.1), tip = 1. + 3.*smoothstep(.5,0.,uReach-vFar)*step(uReach,60.);
  vec3 hot = mix(vC, vec3(max(vC.r,max(vC.g,vC.b))), .55*uHot);
  gl_FragColor = vec4((hot*core*2.6 + vC*mid*1.15 + vC*halo*.16)*flow*tip*uGain, 1.); }`;
const SPILL = `varying vec2 vS; varying vec3 vC; varying float vFar, vLen, vAt; uniform float uReach, uGain;
void main(){ if (vFar > uReach) discard; float y = abs(vS.y), e = smoothstep(-.25,.35,vAt)*smoothstep(vLen+.25,vLen-.35,vAt); gl_FragColor = vec4(vC*(exp(-y*y*9.)*.11 + exp(-y*y*60.)*.09)*e*uGain, 1.); }`;

export function createBeams(scene) {
  const geo = new THREE.InstancedBufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(12), 3)); geo.setAttribute('quad', new THREE.BufferAttribute(new Float32Array([0, -1, 1, -1, 1, 1, 0, 1]), 2)); geo.setIndex([0, 1, 2, 0, 2, 3]);
  const at = {}; for (const [k, n] of [['a', 3], ['b', 3], ['col', 3], ['far', 1], ['power', 1]]) { at[k] = new THREE.InstancedBufferAttribute(new Float32Array(MAX * n), n); at[k].setUsage(THREE.DynamicDrawUsage); geo.setAttribute(k, at[k]); }
  const shared = { uTime: { value: 0 }, uReach: { value: 0 }, uGain: { value: 1 }, uHot: { value: 1 } }, common = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, vertexShader: VERT };
  const beam = new THREE.Mesh(geo, new THREE.ShaderMaterial({ ...common, fragmentShader: BEAM, uniforms: { ...shared, uFlat: { value: 0 }, uWide: { value: 0.36 } } })), spill = new THREE.Mesh(geo, new THREE.ShaderMaterial({ ...common, fragmentShader: SPILL, uniforms: { ...shared, uFlat: { value: 1 }, uWide: { value: 1.3 } } }));
  beam.frustumCulled = spill.frustumCulled = false; beam.renderOrder = 5; spill.renderOrder = 1; scene.add(beam, spill);
  const fg = new THREE.BufferGeometry(), fp = new THREE.BufferAttribute(new Float32Array(MAX * 3), 3), fc = new THREE.BufferAttribute(new Float32Array(MAX * 3), 3), ff = new THREE.BufferAttribute(new Float32Array(MAX), 1); fg.setAttribute('position', fp); fg.setAttribute('col', fc); fg.setAttribute('far', ff);
  const flare = new THREE.Points(fg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...shared, h: { value: 800 } },
    vertexShader: 'attribute vec3 col; attribute float far; uniform float uReach,h; varying vec3 c; void main(){ c = far > uReach ? vec3(0.) : col; vec4 p = modelViewMatrix*vec4(position,1.); p.z += .12; gl_Position = projectionMatrix*p; gl_PointSize = h*1.15/-p.z; }',
    fragmentShader: 'varying vec3 c; uniform float uTime,uGain; void main(){ vec2 p = (gl_PointCoord-.5)*2.; float d = length(p), s = max(0.,1.-d); float star = max(0.,1.-abs(p.x)*22.)*pow(s,3.) + max(0.,1.-abs(p.y)*22.)*pow(s,3.); gl_FragColor = vec4(c*uGain*(exp(-d*d*42.)*1.3 + s*s*s*.22 + star*.35*(.8+.2*sin(uTime*9.))),1.); }' }));
  flare.frustumCulled = false; flare.renderOrder = 6; scene.add(flare);
  return {
    shared,
    /** lift makes weak beams easier to see; the title turns it off so its many colours add up instead. */
    set(beams, gain = 1, lift = true) {
      let f = 0; const n = Math.min(MAX, beams.length);
      for (let i = 0; i < n; i++) {
        const b = beams[i], m = Math.max(...b.c, 1e-3), p = lift ? Math.pow(m, 0.55) / m : 1;   // a half-strength beam still has to be easy to see
        at.a.setXYZ(i, b.x1 - 5, HEIGHT, b.z1 - 3); at.b.setXYZ(i, b.x2 - 5, HEIGHT, b.z2 - 3); at.col.setXYZ(i, ...b.c); at.far.setX(i, b.far); at.power.setX(i, p * gain * (b.inside ? 0.55 : 1));
        const k = b.hit === 'receiver' ? 1.5 : b.hit === 'room' ? 0.35 : b.inside || b.hit === 'prism' ? 0.3 : 0.7; fp.setXYZ(f, b.x2 - 5, HEIGHT, b.z2 - 3); fc.setXYZ(f, ...b.c.map(v => v * p * k * gain)); ff.setX(f, b.far + Math.hypot(b.x2 - b.x1, b.z2 - b.z1)); f++;
      }
      geo.instanceCount = n; for (const k in at) at[k].needsUpdate = true; fp.needsUpdate = fc.needsUpdate = ff.needsUpdate = true; fg.setDrawRange(0, f);
    },
    update(t, height) { shared.uTime.value = t; flare.material.uniforms.h.value = height; },
  };
}
