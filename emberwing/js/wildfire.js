// Fire on the land. The land is a grid of the same 8 m cells the forest uses. A burning cell is drawn by the
// card, which asks the forest itself whether a tree stands there: if so the tree burns, if not the grass does.
// A small map of char and glow, repeating every 4096 m, tells ground and trees what has been burnt.
import * as THREE from 'three';
import { U, LIB, mat } from './lib.js';
import { TREE, CELL } from './forest.js';

const N = 512, MAX = 260, LAST = 24, FORGET = 1900, R = (a, b) => a + (b - a) * Math.random();
export function createWildfire(front, ground) {
  const data = new Uint8Array(N * N * 2), tex = new THREE.DataTexture(data, N, N, THREE.RGFormat, THREE.UnsignedByteType); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true; U.uBurn.value = tex;
  const cells = new Map(), at = (i, j) => ((j & N - 1) * N + (i & N - 1)) * 2; let alive = 0, drawT = 0, dirty = false, warming = false;
  /** Sets the cell at world x, z alight. hop counts how far the fire has crept by itself. */
  function ignite(x, z, hop = 0) { const i = Math.floor(x / CELL), j = Math.floor(z / CELL), k = i + ',' + j; const was = cells.get(k); if (alive >= MAX || (was && (hop || was.t < was.last))) return false; if (ground((i + .5) * CELL, (j + .5) * CELL) < 1) return false; cells.set(k, { i, j, t: 0, last: LAST * R(.75, 1.2), hop, next: R(2.5, 5), seed: Math.random(), old: !!was }); alive++; return true; }
  /** Lights everything within r metres. */
  function blaze(x, z, r) { ignite(x, z); for (let a = -r; a <= r; a += CELL) for (let b = -r; b <= r; b += CELL) if ((a || b) && Math.hypot(a, b) <= r) ignite(x + a, z + b); }
  function step(dt, pos) {
    alive = 0; if (!cells.size) return; for (const c of cells.values()) if (c.t < c.last) alive++; for (const [k, c] of cells) {
      c.t += dt; const on = c.t < c.last; if (on) { if ((c.next -= dt) < 0) { c.next = R(4, 8); if (c.hop < 3 && Math.random() < .55) { const a = R(0, 6.283); ignite((c.i + .5) * CELL + Math.cos(a) * 9, (c.j + .5) * CELL + Math.sin(a) * 9, c.hop + 1); } } }
      if (!on && Math.hypot(c.i * CELL - pos[0], c.j * CELL - pos[2]) > FORGET) { cells.delete(k); data[at(c.i, c.j)] = data[at(c.i, c.j) + 1] = 0; dirty = true; }
    }
  }
  const Q = 7, P = [], K = [], I = []; for (let q = 0; q < Q; q++) { for (const [x, y] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { P.push(x, y, 0); K.push(q); } const o = q * 4; I.push(o, o + 1, o + 2, o, o + 2, o + 3); }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aQ', new THREE.Float32BufferAttribute(K, 1)); g.setIndex(I);
  const a = new Float32Array(MAX * 4), b = new Float32Array(MAX * 4), A = new THREE.InstancedBufferAttribute(a, 4), B = new THREE.InstancedBufferAttribute(b, 4); A.setUsage(THREE.DynamicDrawUsage); B.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aCellAt', A); g.setAttribute('aBurn', B);
  const own = { uSceneZ: { value: null } };
  /* quads 0-1: smoke, 2-6: flames. aCellAt: corner in render space, cell number. aBurn: age, lasts, hop, seed */
  const mesh = new THREE.Mesh(g, mat({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    vertexShader: `${LIB} ${TREE} in float aQ; in vec4 aCellAt, aBurn; out vec2 vQ; out vec3 vP; flat out vec4 vF; /* strength, kind, seed, share of smoke that glows */
    void main(){ gl_Position = vec4(2.,2.,2.,1.); vQ = position.xy; vP = vec3(0); vF = vec4(0); float age = aBurn.x, seed = fract(aBurn.w*7.31 + aQ*.37), e = aQ-2.; vec2 p; float d, h, f, sc; vec4 s;
      bool tree = treeAt(aCellAt.xy, aCellAt.zw, p, d, h, s, f, sc); float k = tree ? smoothstep(0.,1.2,age - max(e,0.)*.45)*(1.-smoothstep(aBurn.y*.55, aBurn.y, age + 1.6*max(e,0.))) : smoothstep(0.,.35,age)*(1.-smoothstep(3.6,7.,age+seed*1.5));
      if (k < .01 || (!tree && aBurn.z > .5)) return; vec3 at; vec2 size;
      if (!tree) { p = aCellAt.xy + ${CELL}.*vec2(h21(aCellAt.zw+aQ*3.1), h21(aCellAt.zw+aQ*5.7+9.)); d = length(vec2(distance(p,uCam.xz), uCam.y*.6)); h = heightAt(p, d).x; if (h < .4) return; }
      float far = distance(vec3(p.x,h,p.y), uCam); if (far > 2600.) return;
      if (e < 0.) { float t = fract(uTime*.13 + seed), top = tree ? 11.*sc : 1.5; at = vec3(p.x, h + top + t*(tree ? 34. : 13.), p.y) + vec3(5.5,0.,2.5)*t*t*(tree ? 3.4 : 1.6); size = vec2(1.,2.)*(tree ? 2.4 + 6.5*t : 1.1 + 3.2*t); at.y -= size.y*.5; vF = vec4(k*smoothstep(0.,.15,t)*(1.-t)*(tree ? .55 : .35), 1., seed, 1.-t); }
      else { float up = tree ? e*2.25*sc : 0.; size = (tree ? vec2(2.7 - .36*e, 5.6)*sc : vec2(1.0 + 1.1*seed, 2.2 + 2.2*seed))*(.45+.55*k); at = vec3(p.x, h + up - .25, p.y); if (tree) at.xz += (vec2(h21(aCellAt.zw+e), h21(aCellAt.zw+e+5.))-.5)*1.8*sc; vF = vec4(k, 0., seed, 0.); }
      vec3 toC = normalize(uCam-at), cu = vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]), up = normalize(mix(vec3(0,1,0), cu, vF.y > .5 ? 1. : .45)), rt = normalize(cross(up, toC)); at += toC*(tree ? 1.6*sc : .3);
      vF.x *= exp(-far*.0006); vP = at + rt*position.x*size.x + up*position.y*size.y; gl_Position = projectionMatrix*viewMatrix*vec4(vP,1.); }`,
    fragmentShader: `${LIB} in vec2 vQ; in vec3 vP; flat in vec4 vF; out vec4 o; uniform sampler2D uSceneZ;
    void main(){ if (gl_FragCoord.z > texelFetch(uSceneZ, ivec2(gl_FragCoord.xy), 0).r) discard; float x = vQ.x, y = vQ.y, s = vF.z*17.;
      if (vF.y > .5) { vec2 c = vec2(x, y*2.-1.); float n = texture(uDet, vec3(c*.3 + s + vec2(0.,-uTime*.05), 1.)).r; float d = smoothstep(1.,.1, length(c)+(n-.5)*1.3)*smoothstep(1.,.75,length(c))*vF.x; o = vec4((ambientAt(vec3(0,1,0))*.10 + uSunCol*.012 + uFlame*.5*vF.w*vF.w)*d, d); return; }
      float n = texture(uDet, vec3(x*.16 + s, y*.30 - uTime*.62 + s, 1.)).r, m = texture(uDet, vec3(x*.42 + s*2., y*.75 - uTime*1.25, 1.)).r; float bend = (n-.5)*1.5*y, w = .82*pow(1.-y,.65)*smoothstep(-.06,.12,y); float d = 1. - abs(x+bend)/max(w,.02) - (m-.35)*1.35*(.25+y); d = sat(d*1.5); float heat = d*vF.x*(1.-.35*y);
      vec3 c = mix(uFlame*uFlame*vec3(1.,.6,.6), uFlame, sat(heat*2.2)); c = mix(c, vec3(1.,.74,.36), sat(heat*1.7-.95)); o = vec4(c*heat*heat*8., heat*.22); }` }, own)); mesh.frustumCulled = false; mesh.renderOrder = 4; front.add(mesh);
  /** How much fire is heard from p, and from where: { level 0..1, x, z }. */
  function heard(p) { let level = 0, x = 0, z = 0; for (const c of cells.values()) if (c.t < c.last) { const a = c.i * CELL - p[0], b = c.j * CELL - p[2], q = 1 / (1 + (a * a + b * b) / 4000); level += q; x += a * q; z += b * q; } return { level: 1 - Math.exp(-level * .35), x: p[0] + x / (level || 1), z: p[2] + z / (level || 1) }; }
  function update(origin, sceneZ, dt) {
    own.uSceneZ.value = sceneZ; let n = 0; for (const c of cells.values()) if (c.t < c.last && n < MAX) { a.set([c.i * CELL - origin.x, c.j * CELL - origin.z, c.i & 4095, c.j & 4095], n * 4); b.set([c.t, c.last, c.hop, c.seed], n * 4); n++; } if (warming) { a.fill(0, 0, 4); b.fill(0, 0, 4); n = 1; } g.instanceCount = n; mesh.visible = n > 0; A.needsUpdate = B.needsUpdate = n > 0;
    drawT -= dt; if (drawT > 0 || !(alive || dirty)) return; drawT = .1; dirty = false; for (const c of cells.values()) { const o = at(c.i, c.j), k = c.t / c.last; data[o] = c.old ? 255 : 255 * Math.min(1, c.t / 5) * (c.hop ? .7 : 1); data[o + 1] = k >= 1 ? 0 : 255 * Math.min(1, c.t * 2) * (1 - k) * (c.t > 7 ? .55 : 1 - .064 * c.t); } tex.needsUpdate = true;
  }
  return { warm: on => { warming = on; }, ignite, blaze, heard, step, update, cells, mesh, get alive() { return alive; } };
}
