// Forests. Two trees are built needle by needle, photographed once from eight heights, and those
// pictures (with normals, so they still take light) stand in for tens of thousands of trees.
import * as THREE from 'three';
import { U, LIB, mat, target } from './lib.js';

const ROWS = 8, STEP = 12 * Math.PI / 180, TILE = 256, MID = 7.4, RAD = 8.2, PATCH = 16, REACH = 1700;
export const CELL = 8;
let seed = 11; const R = (a = 0, b = 1) => { seed = (seed * 16807) % 2147483647; return a + (b - a) * seed / 2147483647; };

function build(kind) {
  const P = [], N = [], C = [];
  const tri = (a, b, c, n, col) => { P.push(...a, ...b, ...c); for (let i = 0; i < 3; i++) { N.push(...n); C.push(...col); } };
  const trunk = (h, r) => { for (let i = 0; i < 7; i++) { const a = i / 7 * 6.283, b = (i + 1) / 7 * 6.283, n = [Math.cos(a), .1, Math.sin(a)]; tri([Math.cos(a) * r, 0, Math.sin(a) * r], [0, h, 0], [Math.cos(b) * r, 0, Math.sin(b) * r], n, [.07, .05, .035]); } };
  if (kind === 0) {                                                       // spruce
    trunk(14.5, .26);
    for (let w = 0; w < 34; w++) {
      const f = w / 33, y = 1.3 + 13 * Math.pow(f, .92), len = 3.3 * Math.pow(1 - f, .8) + .22, n = Math.round(6 + 6 * (1 - f)), o = R(0, 6);
      for (let b = 0; b < n; b++) {
        const a = o + b / n * 6.283 + R(-.2, .2), L = len * R(.78, 1.12), dx = Math.cos(a), dz = Math.sin(a), droop = .32 + .3 * (1 - f), K = Math.max(3, Math.round(L * 3.6));
        for (let k = 0; k < K; k++) {
          const t = (k + .3) / K, r = t * L, yy = y - droop * r * .75 + .22 * t * t * L * .5, wide = (.62 - .42 * t) * (.5 + L * .16), base = [dx * r, yy, dz * r], tip = r + .62;
          for (const s of [-1, 1]) { const e = [dx * tip - dz * s * wide, yy - .24 + R(-.1, .1), dz * tip + dx * s * wide], c = [dx * (r + .42), yy - .02, dz * (r + .42)]; const v = R(.7, 1.25) * (.42 + .58 * t); tri(base, e, c, [dx * .55 - dz * s * .35, .72, dz * .55 + dx * s * .35], [.040 * v, .072 * v, .030 * v]); }
        }
      }
    }
  } else {                                                                // broadleaf
    trunk(8, .34); const puffs = []; for (let i = 0; i < 15; i++) { const y = R(4.6, 11.4), q = 3.6 * Math.sqrt(Math.max(.05, 1 - ((y - 7.6) / 4.9) ** 2)), a = R(0, 6.283); puffs.push([Math.cos(a) * q * R(.35, .85), y, Math.sin(a) * q * R(.35, .85), R(1.3, 2.1)]); }
    for (let i = 0; i < 7000; i++) {
      const p = puffs[i % 15], z = R(-1, 1), a = R(0, 6.283), q = Math.sqrt(1 - z * z), n = [q * Math.cos(a), z, q * Math.sin(a)], r = p[3] * R(.75, 1.05), c = [p[0] + n[0] * r, p[1] + n[1] * r * .85, p[2] + n[2] * r], s = .2;
      const j = () => [c[0] + R(-s, s), c[1] + R(-s, s), c[2] + R(-s, s)], v = R(.7, 1.3) * (.4 + .6 * Math.min(1, Math.max(0, (c[1] - 3) / 8))) * (.65 + .35 * z); tri(j(), j(), j(), [n[0], n[1] + .25, n[2]], [.095 * v, .115 * v, .034 * v]);
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); return g;
}

function photograph(renderer) {
  const shot = () => target(TILE * ROWS, TILE * 2, { type: THREE.UnsignedByteType, depthBuffer: true, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 4 });
  const colour = shot(), normal = shot(), cam = new THREE.OrthographicCamera(-RAD, RAD, RAD, -RAD, .1, 60), s = new THREE.Scene();
  const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, uniforms: { uMode: { value: 0 } }, vertexShader: 'in vec3 color; out vec3 vC, vN; out float vR; void main(){ vC = color; vN = normalize(normalMatrix*normal); vR = length(position.xz); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'in vec3 vC, vN; in float vR; out vec4 o; uniform float uMode; void main(){ vec3 n = normalize(vN); if (n.z < 0.) n.z *= -.5; o = uMode < .5 ? vec4(sqrt(vC*4.), 1.) : vec4(normalize(n)*.5+.5, clamp(.35+vR*.24, 0., 1.)); }' });
  const meshes = [0, 1].map(k => { const q = new THREE.Mesh(build(k), m); s.add(q); return q; });
  const old = renderer.getClearColor(new THREE.Color()), oldA = renderer.getClearAlpha();
  for (const [rt, mode] of [[colour, 0], [normal, 1]]) {
    m.uniforms.uMode.value = mode; mode ? renderer.setClearColor(0x80ff80, .6) : renderer.setClearColor(new THREE.Color().setRGB(.42, .52, .34), 0);
    rt.scissorTest = false; rt.viewport.set(0, 0, TILE * ROWS, TILE * 2); renderer.setRenderTarget(rt); renderer.clear();
    for (let k = 0; k < 2; k++) for (let e = 0; e < ROWS; e++) {
      meshes.forEach((q, i) => q.visible = i === k); const a = e * STEP; cam.position.set(0, MID + Math.sin(a) * 30, Math.cos(a) * 30); cam.up.set(0, 1, 0); cam.lookAt(0, MID, 0); cam.updateMatrixWorld();
      rt.viewport.set(e * TILE, k * TILE, TILE, TILE); renderer.setRenderTarget(rt); renderer.render(s, cam);
    }
  }
  renderer.setRenderTarget(null); renderer.setClearColor(old, oldA); meshes.forEach(q => q.geometry.dispose()); m.dispose();
  return [colour.texture, normal.texture];
}

/** Does a tree stand in this cell? corner: cell corner in render space, id: cell number. Shared with wildfire.js. */
export const TREE = /* glsl */`bool treeAt(vec2 corner, vec2 id, out vec2 p, out float d, out float h, out vec4 s, out float f, out float sc){
  float a = h21(id), b = h21(id+71.3), c = h21(id+13.7); h = f = sc = 0.; s = vec4(0);
  p = corner + (.5 + .84*vec2(a-.5, b-.5))*${CELL}.; d = length(vec2(distance(p, uCam.xz), uCam.y*.6)); if (d > ${REACH}.) return false;
  h = heightAt(p, distance(vec3(p.x,uCam.y,p.y),uCam)).x; if (h < 4. || h > 560.) return false; s = surfAt(p, d); float up = sqrt(max(1.-dot(s.xy,s.xy),0.)); f = forestAt(p, h, up, s.w); if (c > f*1.1) return false;
  sc = mix(.62, 1.42, a)*mix(.6, 1., f)*(1.-smoothstep(${REACH - 350}., ${REACH}., d))*(1.-.35*smoothstep(250.,480.,h)); return true; }`;

export function createForest(renderer, scene) {
  const [colour, normal] = photograph(renderer), g = new THREE.InstancedBufferGeometry(), P = [], C = [], I = [];
  for (let i = 0; i < PATCH * PATCH; i++) { for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { P.push(x, y, 0); C.push(i % PATCH, i / PATCH | 0); } const a = i * 4; I.push(a, a + 1, a + 2, a, a + 2, a + 3); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aCell', new THREE.Float32BufferAttribute(C, 2)); g.setIndex(I);
  const MAX = 700, patch = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); patch.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aPatch', patch);
  const material = mat({
    vertexShader: `${LIB} ${TREE} in vec2 aCell; in vec4 aPatch; out vec2 vT; flat out vec2 vBurn; flat out float vEl, vKind, vVar, vWarm; flat out vec3 vRt, vUpv, vV; flat out vec4 vLight; out vec3 vP;
    void main(){ gl_Position = vec4(2.,2.,2.,1.); vT = vec2(0); vEl = vKind = vVar = vWarm = 0.; vRt = vUpv = vV = vP = vec3(0); vLight = vec4(0); vBurn = vec2(0);
      vec2 id = aPatch.zw*${PATCH}. + aCell, p; float a = h21(id), b = h21(id+71.3), c = h21(id+13.7), d, h, f, sc; vec4 s; if (!treeAt(aPatch.xy + aCell*${CELL}., id, p, d, h, s, f, sc)) return;
      float cl = climate(p + uOrigin); vBurn = texelFetch(uBurn, ivec2(mod(id, 512.)), 0).rg;
      vKind = step(1.-.55*smoothstep(260.,40.,h)*sat(cl*.6+.55), b); vVar = c; vWarm = sat(cl)*(.4+.6*a);
      vec3 mid = vec3(p.x, h + ${MID}*sc - .4, p.y), V = normalize(uCam-mid); vRt = normalize(cross(vec3(0,1,0), V)); vUpv = cross(V, vRt); vV = V; vEl = clamp(asin(clamp(V.y,-1.,1.))/${STEP.toFixed(5)}, 0., ${ROWS - 1}.);
      vP = mid + (vRt*position.x + vUpv*position.y)*${RAD}*sc; vT = position.xy*.5+.5;
      vLight = vec4(uSunCol*mountainShadow(mid+vec3(0,4,0))*cloudShadow(mid), s.z);
      gl_Position = projectionMatrix*viewMatrix*vec4(vP,1.); }`,
    fragmentShader: `${LIB} in vec2 vT; flat in vec2 vBurn; flat in float vEl, vKind, vVar, vWarm; flat in vec3 vRt, vUpv, vV; flat in vec4 vLight; in vec3 vP; out vec4 o; uniform sampler2D uTreeC, uTreeN;
    void main(){ float g = fract(ign(gl_FragCoord.xy)+uTime*7.3), row = min(floor(vEl+g), ${ROWS - 1}.); vec2 uv = (vec2(row, vKind) + clamp(vT, .004, .996))/vec2(${ROWS}., 2.);
      vec4 c = texture(uTreeC, uv, -.6); if (c.a < .28+.3*g) discard; float chew = h21(floor(vT*46.)+vVar*91.); if (chew < vBurn.r*.62*smoothstep(.02,.16,abs(vT.x-.5))) discard; /* needles go first, the trunk stays */ vec4 q = texture(uTreeN, uv); vec3 nn = normalize(q.xyz*2.-1.), N = normalize(nn.x*vRt+nn.y*vUpv+nn.z*vV);
      vec3 alb = c.rgb*c.rgb/4.; alb *= .75+.6*vVar; alb = mix(alb, lum(alb)*mix(vec3(3.0,1.15,.18), vec3(2.6,1.9,.25), vVar), vWarm*vKind); alb = mix(alb, lum(alb)*vec3(1.5,1.,.35), vWarm*(1.-vKind)*.25);
      alb = mix(alb, vec3(.010,.009,.008), vBurn.r*.95);
      float ao = mix(.35, 1., q.a)*mix(.45, 1., smoothstep(.05,.75,vT.y)), nl = sat((dot(N,uSunDir)+.25)/1.25), back = pow(sat(dot(-vV,uSunDir)),4.)*.55;
      vec3 col = alb/PI*vLight.rgb*(nl*ao + back*q.a) + alb*ambientAt(N)*ao*vLight.a + alb*fireLight(vP,N); float bite = smoothstep(.55,1.,chew)*vBurn.g; col += alb*uFlame*vBurn.g*9. + uFlame*bite*(.6+.4*sin(uTime*11.+chew*40.))*2.6; o = vec4(col, 1.); }`,
  }, { uTreeC: { value: colour }, uTreeN: { value: normal } });
  const mesh = new THREE.Mesh(g, material); mesh.frustumCulled = false; mesh.renderOrder = 1; scene.add(mesh);
  const frustum = new THREE.Frustum(), pv = new THREE.Matrix4(), ball = new THREE.Sphere(new THREE.Vector3(), 330);
  function select(camera, origin) {
    pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); frustum.setFromProjectionMatrix(pv); const S = CELL * PATCH, wx = camera.position.x + origin.x, wz = camera.position.z + origin.z, cx = Math.floor(wx / S), cz = Math.floor(wz / S), r = Math.ceil(REACH / S), list = [];
    for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const x = (cx + i) * S - origin.x, z = (cz + j) * S - origin.z, d = Math.hypot(x + S / 2 - camera.position.x, z + S / 2 - camera.position.z); if (d > REACH + S) continue; ball.center.set(x + S / 2, 260, z + S / 2); if (frustum.intersectsSphere(ball)) list.push([d, x, z, (cx + i) & 255, (cz + j) & 255]); }
    list.sort((a, b) => a[0] - b[0]); const n = Math.min(MAX, list.length); for (let i = 0; i < n; i++) patch.array.set(list[i].slice(1), i * 4); patch.needsUpdate = true; g.instanceCount = n; mesh.visible = n > 0 && camera.position.y < 2600;
  }
  return { select, mesh };
}
