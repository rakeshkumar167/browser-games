// Endless terrain. Heights are computed on the graphics card into nested square maps around the camera
// (each twice as wide and half as sharp as the last), then drawn as a quadtree of tiles that morph
// between levels so no seams or pops show. Maps are refreshed in thin strips to avoid frame spikes.
import * as THREE from 'three';
import { HEIGHT_GLSL } from './height.js';
import { LEVELS, TEX, HALF, RANGE, U, LIB, mat, pass, draw } from './lib.js';

const SUNRES = 512, NODE = 32, FAR = RANGE * 2 ** (LEVELS - 1);
const arrayRT = (w, n, format, type) => {
  const rt = new THREE.WebGLArrayRenderTarget(w, w, n);
  Object.assign(rt.texture, { format, type, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
  rt.depthBuffer = false; rt.scissorTest = true; return rt;
};

export function createTerrain(renderer, scene, quads = 16) {
  const hRT = arrayRT(TEX, LEVELS + 1, THREE.RGFormat, THREE.FloatType), nRT = arrayRT(TEX, LEVELS + 1, THREE.RGBAFormat, THREE.HalfFloatType), sRT = arrayRT(SUNRES, LEVELS, THREE.RGFormat, THREE.FloatType);
  U.uH.value = hRT.texture; U.uN.value = nRT.texture; U.uSunH.value = sRT.texture;

  const hMat = pass(`precision highp float; precision highp int; in vec2 vUv; out vec4 o; uniform vec2 uO; uniform float uSize;
    ${HEIGHT_GLSL} void main(){ o = vec4(terrain(uO + vUv*uSize, uSize/${TEX}.), 0., 1.); }`, { uO: { value: new THREE.Vector2() }, uSize: { value: 1 } });
  const nMat = pass(`precision highp float; precision highp sampler2DArray; in vec2 vUv; out vec4 o; uniform sampler2DArray uMap; uniform float uLayer, uSize;
    vec2 H(vec2 q){ return textureLod(uMap, vec3(vUv + q/${TEX}., uLayer), 0.).rg; }
    void main(){ float s = uSize/${TEX}.; vec2 c = H(vec2(0));
      vec3 n = normalize(vec3(H(vec2(-1,0)).x-H(vec2(1,0)).x, 2.*s, H(vec2(0,-1)).x-H(vec2(0,1)).x));
      float occ = 0.;
      for (int i=0;i<8;i++){ float a = float(i)*.7854+.3; vec2 d = vec2(cos(a),sin(a)); float m = 0.; for (int j=0;j<2;j++){ float r = j==0 ? 4. : 14.; m = max(m, (H(d*r).x-c.x)/(r*s)); } occ += m/sqrt(1.+m*m); }
      o = vec4(n.x, n.z, clamp(1.-occ/8.*1.15, .12, 1.), c.y); }`, { uMap: { value: hRT.texture }, uLayer: { value: 0 }, uSize: { value: 1 } });
  const sMat = pass(`${LIB} in vec2 vUv; out vec4 o; uniform int uK; uniform vec2 uC; uniform float uSize;
    void main(){ vec2 p = uC + vUv*uSize; int k = uK; float px = uSize/${SUNRES}., h0 = heightK(p,k).x, best = h0, at = 0.;
      vec2 d = normalize(uSunDir.xz + 1e-5); float slope = max(uSunDir.y,.01)/max(length(uSunDir.xz), .02), t = px*1.5;
      for (int i=0;i<34;i++){ vec2 q = p + d*t;
        for (int j=0;j<2;j++) { vec2 uv = lvlUv(q,k).xy; if (k < LEVELS-1 && any(greaterThan(abs(uv-.5), vec2(.49)))) k++; }
        float h = heightK(q,k).x - slope*t; if (h > best){ best = h; at = t; }
        t *= 1.27; if (t > 16000.) break; }
      o = vec4(best, max(.35 + px*.5, at*.011), 0., 1.); }`, { ...U, uK: { value: 0 }, uC: { value: new THREE.Vector2() }, uSize: { value: 1 } });

  // --- map refresh ---
  const levels = Array.from({ length: LEVELS }, (_, k) => ({ k, size: 2 * HALF * 2 ** k, cx: 0, cz: 0, layer: k }));
  let spare = LEVELS, job = null; const sunWas = Array.from({ length: LEVELS }, () => new THREE.Vector3());
  const strip = (rt, i, n, w) => { rt.scissor.set(0, Math.floor(i * w / n), w, Math.ceil(w / n)); };
  const NH = 8, NN = 3, gl = renderer.getContext(), from = gl.createFramebuffer(), to = gl.createFramebuffer();
  /** Most of a moved map is known already: copies that part from the old layer and works out only the new edges. */
  function shift(l, dx, dz) {
    const tex = renderer.properties.get(hRT.texture).__webglTexture, w = TEX - Math.abs(dx), h = TEX - Math.abs(dz), x = Math.max(0, dx), z = Math.max(0, dz), X = Math.max(0, -dx), Z = Math.max(0, -dz);
    renderer.state.setScissorTest(false); renderer.state.bindFramebuffer(gl.DRAW_FRAMEBUFFER, to); gl.framebufferTextureLayer(gl.DRAW_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, tex, 0, spare); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, from); gl.framebufferTextureLayer(gl.READ_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, tex, 0, l.layer);
    gl.blitFramebuffer(x, z, x + w, z + h, X, Z, X + w, Z + h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    if (dx) { hRT.scissor.set(dx > 0 ? w : 0, 0, Math.abs(dx), TEX); draw(renderer, hMat, hRT, spare); } if (dz) { hRT.scissor.set(0, dz > 0 ? h : 0, TEX, Math.abs(dz)); draw(renderer, hMat, hRT, spare); }
  }
  function work() {                                                     // one strip of one map
    const l = job.l, i = job.i++;
    if (i < NH) {
      hMat.uniforms.uO.value.set(job.cx - l.size / 2, job.cz - l.size / 2); hMat.uniforms.uSize.value = l.size; const px = l.size / TEX, dx = (job.cx - l.cx) / px, dz = (job.cz - l.cz) / px;
      if (i === 0 && l.ready && Math.abs(dx) + Math.abs(dz) < TEX / 4) { shift(l, dx, dz); job.i = NH; return; }
      strip(hRT, i, NH, TEX); draw(renderer, hMat, hRT, spare); return;
    }
    nMat.uniforms.uLayer.value = spare; nMat.uniforms.uSize.value = l.size; strip(nRT, i - NH, NN, TEX); draw(renderer, nMat, nRT, spare);
    if (job.i === NH + NN) { const old = l.layer; l.layer = spare; spare = old; l.cx = job.cx; l.cz = job.cz; l.ready = true; job = null; place(); sun(l.k); }
  }
  const aim = (l, c, vel) => { const g = 4 * 2 ** l.k, s = Math.hypot(vel[0], vel[2]) || 1, lead = Math.min(18 * 2 ** l.k, s * 4) / s; return [Math.round((c[0] + vel[0] * lead) / g) * g, Math.round((c[2] + vel[2] * lead) / g) * g]; };
  let ox = 0, oz = 0;
  const place = () => levels.forEach(l => U.uLvl.value[l.k].set(l.cx - l.size / 2 - ox, l.cz - l.size / 2 - oz, 1 / l.size, l.layer));
  const sunAt = levels.map(() => [0, 0]);
  const placeSun = () => levels.forEach(l => U.uSunLvl.value[l.k].set(sunAt[l.k][0] - l.size / 2 - ox, sunAt[l.k][1] - l.size / 2 - oz, 1 / l.size, 0));
  function sun(k) {
    const l = levels[k]; sunAt[k] = [l.cx, l.cz]; sunWas[k].copy(U.uSunDir.value); placeSun();
    sMat.uniforms.uK.value = k; sMat.uniforms.uC.value.set(l.cx - l.size / 2 - ox, l.cz - l.size / 2 - oz); sMat.uniforms.uSize.value = l.size;
    sRT.scissor.set(0, 0, SUNRES, SUNRES);
    const keep = U.uSunH.value; U.uSunH.value = null; draw(renderer, sMat, sRT, k); U.uSunH.value = keep;
  }
  /** Moves the maps with the camera. all: rebuild everything now (start, or after a jump). */
  function refresh(camera, vel, origin, all) {
    ox = origin.x; oz = origin.z; place(); placeSun();
    const c = [camera.x + ox, camera.y, camera.z + oz];                 // maps live in world metres
    if (all) { job = null; for (const l of levels) { const [cx, cz] = aim(l, c, vel); job = { l, cx, cz, i: 0 }; while (job) work(); } for (const l of levels) sun(l.k); return; }
    const next = () => { if (job) return true; let worst = 1, pick = null; for (const l of levels) { const off = Math.max(Math.abs(c[0] - l.cx), Math.abs(c[2] - l.cz)) / (24 * 2 ** l.k); if (off > worst) { worst = off; pick = l; } } if (pick) { const [cx, cz] = aim(pick, c, vel); job = { l: pick, cx, cz, i: 0, rush: worst > 1.5 }; } return !!job; };
    const n = next() ? (job.rush ? 3 : 1) : 0;
    for (let i = 0; i < n && next(); i++) work();
    if (!n) { let k = 0, most = 0; sunWas.forEach((d, i) => { const a = d.distanceToSquared(U.uSunDir.value); if (a > most) { most = a; k = i; } }); if (most > .004 ** 2) sun(k); }      // the sun creeps: redo a map only once its light has turned a little
  }

  // --- drawing ---
  const g = new THREE.InstancedBufferGeometry(), P = [], I = [], N = quads;
  for (let z = 0; z <= N; z++) for (let x = 0; x <= N; x++) P.push(x, 0, z);
  for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) { const a = z * (N + 1) + x, b = a + 1, c = a + N + 1, d = c + 1; (x + z) & 1 ? I.push(a, c, b, b, c, d) : I.push(a, c, d, a, d, b); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I);
  const MAX = 1400, node = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); node.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aNode', node);

  const material = mat({
    vertexShader: `${LIB} in vec4 aNode; out vec3 vP; out float vD;
    void main(){ int k = int(aNode.w); float s = aNode.z/${N}.; vec2 p = aNode.xy + position.xz*s;
      float d = distance(uCam, vec3(p.x, heightK(p,k).x, p.y)), m = morphAt(d,k);
      p -= fract(position.xz*.5)*2.*s*m;
      float h = heightK(p,k).x; if (k < LEVELS-1 && m > 0.) h = mix(h, heightK(p,k+1).x, m);
      vP = vec3(p.x, h, p.y); vD = d; gl_Position = projectionMatrix*viewMatrix*vec4(vP, 1.); }`,
    fragmentShader: `${LIB} in vec3 vP; in float vD; out vec4 o;
    vec4 det(vec2 p, float l){ return texture(uDet, vec3(p, l)); }
    void main(){
      vec3 p = vP; if (p.y < -2.5) { o = vec4(0,0,0,1); return; } /* hidden by water */
      float d = distance(p, uCam); vec4 s = surfAt(p.xz, d);
      vec3 n = normalize(vec3(s.x, sqrt(max(1.-dot(s.xy,s.xy), .001)), s.y)); float ao = s.z, gul = s.w, up = n.y, h = p.y;
      vec2 w = p.xz + uOrigin; float cl = climate(w), dark = sat(-cl), warm = sat(cl);
      /* detail at three sizes; the finest fades before it can shimmer */
      vec4 big = det(p.xz/512., 0.), mid = det(p.xz/64., 1.), fine = det(p.xz/4., 1.);
      float nearK = 1.-smoothstep(90., 420., d), midK = 1.-smoothstep(500., 2600., d), farK = 1.-smoothstep(3000., 14000., d);
      vec2 rockUv = abs(n.x) > abs(n.z) ? p.zy : p.xy;
      vec4 rk = det(rockUv/vec2(44.,92.)+.37, 0.), rf = det(rockUv/vec2(13.,21.), 0.), rb = det(rockUv/vec2(330.,700.), 0.);
      float v = big.r*.6 + mid.r*.4;
      /* what covers the ground */
      float rock = smoothstep(.17, .36, 1.-up + .16*(v-.5) + .05*(rk.r-.5));
      float line = snowLine(w) - 180.*dark + 120.*warm;
      float snow = smoothstep(-34., 46., h - line + 170.*(v-.5) + 70.*(rk.r-.5) - 60.*gul)*smoothstep(.50, .74, up + .16*(mid.r-.5) - .05*gul);
      float shore = 1.-smoothstep(1.2, 5.5, h + 3.*(mid.r-.5));
      float forest = forestAt(p.xz, h, up, gul)*(1.-snow);
      float scree = smoothstep(.12,.3,1.-up)*smoothstep(.1,-.5,gul)*smoothstep(120.,320.,h);
      /* colours, measured-ish reflectances */
      vec3 grass = mix(vec3(.062,.092,.022), vec3(.125,.13,.040), sat(v*1.5-.35 + h/900.));
      grass = mix(grass, vec3(.21,.125,.035), warm*.85*sat(.4+big.g)); grass = mix(grass, vec3(.060,.085,.018), dark*.8);
      grass *= .72 + .56*mix(.5, fine.r, nearK);
      float strata = .5+.5*sin(h*.16 + 9.*rb.r + 3.*rk.g); strata = mix(.5, strata, .55);
      vec3 stone = mix(vec3(.115,.108,.100), vec3(.215,.200,.180), strata*.6 + rk.r*.4);
      stone = mix(stone, mix(vec3(.20,.115,.070), vec3(.34,.22,.135), strata), warm*.8); stone = mix(stone, mix(vec3(.036,.035,.038), vec3(.085,.078,.075), strata), dark*.9);
      stone *= (.62 + .76*mix(.5, rf.r, nearK))*(.72+.5*rk.r);
      float crackK = 1.-smoothstep(400., 2400., d), crag = mix(rb.r*.5 + rk.r*.5, rb.r*.25 + rk.r*.35 + rf.r*.4, crackK); stone *= mix(1., mix(.62, 1.26, smoothstep(.30,.70,crag)), .35+.65*farK);
      float bed = abs(fract(h*.085 + 1.3*rb.r + .55*rk.r)-.5)*2.; stone *= 1.-.38*smoothstep(.80,.97,bed)*midK; stone *= 1.-.55*smoothstep(.36,.20,rf.r)*crackK;      /* dark clefts, pale faces, layers and cracks */
      vec3 gravel = mix(vec3(.17,.155,.135), vec3(.055,.052,.052), dark)*(.6+.8*mix(.5,fine.r,nearK)); gravel = mix(gravel, vec3(.26,.18,.115), warm*.6);
      vec3 sand = mix(vec3(.30,.255,.185), vec3(.045,.043,.045), dark)*(.75+.4*mid.r)*mix(.42, 1., smoothstep(-.3, 1.7, h));
      vec3 c = grass; c = mix(c, vec3(.022,.034,.014)*(.6+.8*mid.r), forest*.93);
      c = mix(c, gravel, max(scree*.8, .35*smoothstep(330.,560.,h)*(1.-snow)));
      c = mix(c, stone, rock); c = mix(c, sand, shore*(1.-rock*.8));
      c = mix(c, vec3(.80,.84,.90)*(.93+.1*mid.r), snow);
      vec2 burn = texture(uBurn, p.xz/4096.).rg; float lit = burn.g*smoothstep(.25,.75, fine.r*.6+mid.r*.6)*(.75+.25*sin(uTime*9.+p.x*.7+p.z*.9)); vec3 fresh = c;
      c = mix(c, vec3(.013,.012,.011)*(.5+mid.r), smoothstep(.12,.55, burn.r + .5*(mid.r-.5)*step(.004,burn.r))*.94);
      /* fine relief */
      vec3 bump = vec3(0); float rr = rock*(1.-snow*.8);
      vec3 rbmp = (abs(n.x) > abs(n.z) ? vec3(0,1,1) : vec3(1,1,0));
      vec2 rn = (rb.gb-.5)*2.6*farK + (rk.gb-.5)*2.4*mix(.35*farK, 1., midK) + (rf.gb-.5)*2.3*crackK;
      bump += rr*(abs(n.x) > abs(n.z) ? vec3(0, rn.y, rn.x) : vec3(rn.x, rn.y, 0.));
      vec2 gn2 = (big.gb-.5)*.9*farK + (mid.gb-.5)*.9*midK + (fine.gb-.5)*1.2*nearK; bump += (1.-rr)*(1.-.75*snow)*vec3(gn2.x, 0., gn2.y);
      bump.xz += forest*(det(p.xz/128.,1.).gb-.5)*2.2;
      vec3 N = normalize(n + bump);
      float rough = mix(.86, .55, snow*.6 + (1.-smoothstep(-.2,1.4,h))*.7);
      /* light */
      vec3 V = normalize(uCam-p), L = uSunDir; float sh = mountainShadow(p)*cloudShadow(p);
      if (d < 900.) sh *= dragonShadow(p, .0012, gl_FragCoord.xy);
      float nl = max(dot(N,L), 0.); nl = mix(nl, sat((dot(n,L)+.35)/1.35), snow*.35);
      vec3 sun = uSunCol*sh; ao *= mix(1., .55+.45*(rk.r+rf.r*.5), rr*midK); ao *= 1.-.4*forest;
      vec3 amb = ambientAt(N)*ao; vec3 bounce = uSunCol*max(L.y,0.)*vec3(.10,.095,.07)*(1.-up*.6)*ao*.25*mix(.4,1.,sh);
      vec3 col = c/PI*(sun*nl) + c*(amb + bounce) ;
      col += sun*ggx(N, V, L, rough*rough, .04)*(1.-forest);
      float glint = step(.9965, h21(floor(p.xz*9.)))*snow*nearK; col += sun*glint*pow(sat(dot(reflect(-V,N),L)), 6.)*1.2;
      col += c*snow*vec3(.10,.22,.40)*lum(sun)*.05;
      col += c*fireLight(p, N) + fresh*uFlame*burn.g*5. + uFlame*lit*lit*2.2;
      o = vec4(col, 1.); }`,
  });
  const mesh = new THREE.Mesh(g, material); mesh.frustumCulled = false; scene.add(mesh);

  const box = new THREE.Box3(), frustum = new THREE.Frustum(), pv = new THREE.Matrix4();
  function select(camera, origin) {
    pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); frustum.setFromProjectionMatrix(pv);
    let n = 0; const a = node.array, cx = camera.position.x, cz = camera.position.z, up = Math.max(0, camera.position.y - 1900);
    const far = (x, z, s) => Math.hypot(Math.max(x - cx, 0, cx - x - s), Math.max(z - cz, 0, cz - z - s), up);
    const visit = (x, z, k) => {
      const s = NODE * 2 ** k; box.min.set(x, -60, z); box.max.set(x + s, 1900, z + s);
      if (!frustum.intersectsBox(box)) return;
      if (k && far(x, z, s) < RANGE * 2 ** (k - 1)) { const h = s / 2; visit(x, z, k - 1); visit(x + h, z, k - 1); visit(x, z + h, k - 1); visit(x + h, z + h, k - 1); return; }
      if (n < MAX) { a.set([x, z, s, k], n * 4); n++; }
    };
    const S = NODE * 2 ** (LEVELS - 1), ix = Math.floor((cx + origin.x) / S), iz = Math.floor((cz + origin.z) / S), r = Math.ceil(FAR * .96 / S);
    for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const x = (ix + i) * S - origin.x, z = (iz + j) * S - origin.z; if (far(x, z, S) < FAR * .96) visit(x, z, LEVELS - 1); }
    node.needsUpdate = true; g.instanceCount = n; return n;
  }
  /** Reads one height back from the card, for checking against the JavaScript version. */
  function probe(k, i, j) { const b = new Float32Array(4), gl = renderer.getContext(); renderer.setRenderTarget(hRT, levels[k].layer); gl.readPixels(i, j, 1, 1, gl.RGBA, gl.FLOAT, b); const l = levels[k]; return { x: l.cx - l.size / 2 + (i + .5) / TEX * l.size, z: l.cz - l.size / 2 + (j + .5) / TEX * l.size, h: b[0] }; }
  return { refresh, select, probe, mesh, levels };
}
