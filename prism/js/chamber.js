// The room: a stone hall lit by lanterns, with a door in the back wall that opens when a level is solved.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

let seed = 11; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;

/** Tiling cloud noise, 0 to 1. */
function clouds(size, first, octaves) {
  const out = new Float32Array(size * size); let amp = 1, sum = 0;
  for (let o = 0, n = first; o < octaves; o++, n *= 2, amp *= 0.55) {
    const g = Float32Array.from({ length: n * n }, rnd); sum += amp;
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const u = x / size * n, v = y / size * n, i = u | 0, j = v | 0, fu = u - i, fv = v - j, a = fu * fu * (3 - 2 * fu), b = fv * fv * (3 - 2 * fv), i1 = (i + 1) % n, j1 = (j + 1) % n;
      out[y * size + x] += amp * ((g[j * n + i] * (1 - a) + g[j * n + i1] * a) * (1 - b) + (g[j1 * n + i] * (1 - a) + g[j1 * n + i1] * a) * b);
    }
  }
  return out.map(v => v / sum);
}
function texture(size, paint, colour = true) {
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d'), im = g.createImageData(size, size); paint(im.data); g.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (colour) t.colorSpace = THREE.SRGBColorSpace; return t;
}
/** Stone in square blocks: colour, height and roughness maps that belong together. */
function stone(size, blocks, joint, base, spread, rough = 1.1) {
  const big = clouds(size, 4, 6), fine = clouds(size, 32, 3), tint = Array.from({ length: blocks * blocks }, rnd), step = size / blocks;
  const at = (x, y) => { const e = Math.min(x % step, y % step, step - x % step, step - y % step); return { gap: Math.min(1, Math.max(0, (e - joint) / 2)), tone: tint[(y / step | 0) * blocks + (x / step | 0)] }; };
  const each = f => d => { for (let y = 0, k = 0; y < size; y++) for (let x = 0; x < size; x++, k++) { const { gap, tone } = at(x, y), v = f(big[k], fine[k], gap, tone); d[k * 4] = v[0]; d[k * 4 + 1] = v[1]; d[k * 4 + 2] = v[2]; d[k * 4 + 3] = 255; } };
  const vein = b => Math.max(0, 1 - Math.abs(b - 0.5) * 34);
  return {
    map: texture(size, each((b, f, g, t) => { const l = (0.62 + (b - 0.5) * rough + (f - 0.5) * 0.3 + (t - 0.5) * spread + vein(b) * 0.25) * (0.3 + 0.7 * g); return base.map(c => c * l); })),
    bumpMap: texture(size, each((b, f, g) => { const h = 255 * (0.25 * b + 0.2 * f + 0.55 * g); return [h, h, h]; }), false),
    roughnessMap: texture(size, each((b, f, g) => { const r = 255 * Math.min(1, 0.32 + b * 0.5 + (1 - g) * 0.4); return [r, r, r]; }), false),
  };
}
const repeat = (maps, x, y) => Object.fromEntries(Object.entries(maps).map(([k, t]) => { const c = t.clone(); c.repeat.set(x, y); return [k, c]; }));

/** What metal and glass reflect: a dark hall with warm lamps and a cool window. */
function surroundings(renderer) {
  const s = new THREE.Scene(), add = (c, k, w, h, x, y, z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: 2 })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
  s.add(new THREE.Mesh(new THREE.BoxGeometry(20, 12, 20), new THREE.MeshBasicMaterial({ color: 0x17110c, side: THREE.BackSide })));
  for (const [x, z] of [[-9, -4], [-9, 5], [9, -4], [9, 5], [-3, -9], [3, -9]]) add(0xffa24a, 9, 1.1, 2.6, x, 1.5, z);
  add(0xbcd4ff, 5, 5, 5, 1, 5.8, 2); add(0xffe2b8, 2.2, 8, 1.2, 0, 3, 9);
  const p = new THREE.PMREMGenerator(renderer), t = p.fromScene(s, 0.02).texture; p.dispose(); return t;
}

export function createChamber(scene, renderer) {
  scene.background = new THREE.Color(0x060403); scene.fog = new THREE.Fog(0x060403, 26, 60); scene.environment = surroundings(renderer);
  const floorMaps = stone(1024, 4, 2, [92, 80, 72], 0.2, 0.55), wallMaps = stone(1024, 4, 5, [176, 140, 104], 0.3);
  const stoneOf = (x, y, more) => new THREE.MeshStandardMaterial({ ...repeat(wallMaps, x, y), bumpScale: 3, roughness: 1, envMapIntensity: 0.5, ...more });
  const block = stoneOf(1, 1), brass = new THREE.MeshStandardMaterial({ color: 0xc9964a, metalness: 1, roughness: 0.27 }), dark = new THREE.MeshStandardMaterial({ color: 0x2b2019, roughness: 0.7, metalness: 0.2 });
  const root = new THREE.Group(); scene.add(root);
  const add = (geo, mat, x, y, z, cast = true) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = true; root.add(m); return m; };
  const box = (w, h, d, mat, x, y, z, cast) => add(new RoundedBoxGeometry(w, h, d, 2, 0.04), mat, x, y, z, cast);

  // floor: polished slabs, one centred under each square, inside a brass line
  Object.values(floorMaps).forEach(t => t.offset.set(0.125, 0.125));
  const floor = add(new THREE.PlaneGeometry(12, 8), new THREE.MeshStandardMaterial({ ...repeat(floorMaps, 3, 2), bumpScale: 1.2, roughness: 0.5, metalness: 0.15, envMapIntensity: 0.8 }), 0, 0, 0, false); floor.rotation.x = -Math.PI / 2;
  const rim = (w, d, x, z) => add(new THREE.BoxGeometry(w, 0.05, d), brass, x, 0.005, z, false); rim(12.1, 0.06, 0, -4); rim(12.1, 0.06, 0, 4); rim(0.06, 8, -6, 0); rim(0.06, 8, 6, 0);
  const apron = stoneOf(4, 1); box(16, 0.7, 1.6, apron, 0, -0.37, 4.8, false); box(16, 0.7, 1.6, apron, 0, -0.37, -4.8, false); box(2, 0.7, 8, stoneOf(1, 3), -7, -0.37, 0, false); box(2, 0.7, 8, stoneOf(1, 3), 7, -0.37, 0, false);
  box(17, 0.5, 12.4, dark, 0, -0.95, 0, false); box(18.4, 0.5, 13.8, dark, 0, -1.4, 0, false);

  // back wall with pillars, arches and the door
  const back = new THREE.Group(); root.add(back); const wallMat = stoneOf(3, 2.4), B = (...a) => { const m = box(...a); back.add(m); return m; };
  B(6.3, 6, 0.6, wallMat, -4.85, 3, -5.8); B(6.3, 6, 0.6, wallMat, 4.85, 3, -5.8); B(3.6, 2.2, 0.6, stoneOf(1.6, 1), 0, 4.9, -5.8); B(16.6, 0.4, 0.9, block, 0, 6.1, -5.75);
  const shaft = new THREE.CylinderGeometry(0.33, 0.38, 5, 20), pillarMat = stoneOf(1, 2);
  for (const x of [-7.4, -4.9, -2.3, 2.3, 4.9, 7.4]) { back.add(add(shaft, pillarMat, x, 2.85, -5.3)); B(1, 0.35, 1, block, x, 0.17, -5.3); B(0.95, 0.3, 0.95, block, x, 5.45, -5.3); back.add(add(new THREE.TorusGeometry(0.4, 0.05, 8, 28).rotateX(Math.PI / 2), brass, x, 0.42, -5.3)); back.add(add(new THREE.TorusGeometry(0.36, 0.05, 8, 28).rotateX(Math.PI / 2), brass, x, 5.24, -5.3)); }
  const arch = new THREE.TorusGeometry(0.72, 0.09, 8, 28, Math.PI), niche = new THREE.MeshBasicMaterial({ color: 0x0b0705 });
  for (const x of [-6.15, -3.6, 3.6, 6.15]) { back.add(add(arch, block, x, 3, -5.48)); B(0.18, 2.6, 0.18, block, x - 0.72, 1.7, -5.48); B(0.18, 2.6, 0.18, block, x + 0.72, 1.7, -5.48); back.add(add(new THREE.PlaneGeometry(1.3, 2.6), niche, x, 1.7, -5.485, false)); const top = add(new THREE.CircleGeometry(0.66, 24, 0, Math.PI), niche, x, 3, -5.485, false); back.add(top); }

  const beyond = new THREE.MeshBasicMaterial({ color: 0x000000 }), glow = add(new THREE.PlaneGeometry(3.4, 3.9), beyond, 0, 1.9, -6.02, false); back.add(glow);
  const leaves = [-1, 1].map(s => { const g = new THREE.Group(); g.position.set(s * 0.86, 1.9, -5.75); const p = new THREE.Mesh(new RoundedBoxGeometry(1.7, 3.85, 0.26, 2, 0.03), stoneOf(0.8, 1.6)); p.castShadow = p.receiveShadow = true; g.add(p);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.8, 0.055, 10, 40, Math.PI), brass); ring.rotation.z = s > 0 ? -Math.PI / 2 : Math.PI / 2; ring.position.set(-s * 0.85, 0.15, 0.15); g.add(ring);
    for (const y of [-1.6, 1.6]) { const bar = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.09, 0.05), brass); bar.position.set(0, y, 0.15); g.add(bar); } back.add(g); return g; });
  const doorLight = new THREE.PointLight(0xfff0d0, 0, 16, 1.6); doorLight.position.set(0, 2, -4.6); root.add(doorLight);

  // lanterns
  const flames = [], cage = new THREE.MeshStandardMaterial({ color: 0x6d4a22, metalness: 1, roughness: 0.4 });
  const lantern = (x, y, z, light) => { const m = new THREE.MeshBasicMaterial({ color: 0xffa040 }), f = new THREE.Mesh(new THREE.OctahedronGeometry(0.17).scale(1, 1.7, 1), m); f.position.set(x, y, z); root.add(f); for (const k of [0, 1]) { const r = add(new THREE.TorusGeometry(0.29, 0.022, 6, 6), cage, x, y, z, false); r.rotation.y = k * Math.PI / 2; r.scale.y = 1.4; if (z < -5) back.add(r); } if (z < -5) back.add(f);
    let l = null; if (light) { l = new THREE.PointLight(0xff9a45, light, 11, 1.7); l.position.set(z < -5 ? x * 1.3 : x * 0.94, y + 0.15, z + (z < -5 ? 0.6 : 0)); root.add(l); } flames.push({ m, l, light, p: rnd() * 9 }); };
  for (const x of [-6.15, 6.15]) lantern(x, 2.1, -5.15, 0); for (const x of [-3.6, 3.6]) lantern(x, 2.1, -5.15, 23);   // one light serves each pair
  for (const x of [-7, 7]) for (const z of [-2.6, 3.4]) { box(0.7, 1, 0.7, block, x, 0.45, z); box(0.86, 0.12, 0.86, brass, x, 0.98, z); lantern(x, 1.5, z, z > 0 ? 12 : 0); }

  // daylight from high up, with a soft shadow
  const sun = new THREE.DirectionalLight(0xdfe6ff, 1.15); sun.position.set(-5, 12, 5); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 2, far: 26 }); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03; sun.shadow.radius = 5; scene.add(sun);
  scene.add(new THREE.HemisphereLight(0x8f86a0, 0x3a2412, 0.5));

  // dust in the air
  const N = 260, pos = new Float32Array(N * 3), ph = new Float32Array(N); for (let i = 0; i < N; i++) { pos.set([(rnd() - 0.5) * 15, rnd() * 5, (rnd() - 0.5) * 10], i * 3); ph[i] = rnd() * 60; }
  const dustGeo = new THREE.BufferGeometry(); dustGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); dustGeo.setAttribute('ph', new THREE.BufferAttribute(ph, 1));
  const dustMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 }, h: { value: 800 } },
    vertexShader: 'attribute float ph; uniform float t,h; varying float a; void main(){ vec3 p=position; p.x+=sin(t*.11+ph)*.8; p.y=mod(p.y+t*.05+sin(t*.2+ph*3.)*.2,5.); p.z+=cos(t*.09+ph*2.)*.8; a=.25+.25*sin(t*.7+ph*5.); vec4 q=modelViewMatrix*vec4(p,1.); gl_Position=projectionMatrix*q; gl_PointSize=h*.045/-q.z*(1.+fract(ph)); }',
    fragmentShader: 'varying float a; void main(){ float d=length(gl_PointCoord-.5); gl_FragColor=vec4(vec3(1.,.8,.55)*a*smoothstep(.5,0.,d),1.); }' });
  const dust = new THREE.Points(dustGeo, dustMat); dust.frustumCulled = false; scene.add(dust);

  let open = 0, wanted = 0;
  return {
    brass, block, stoneOf, dark,
    /** The mist starts behind the board, however far back the camera has to stand. */
    mist(d) { scene.fog.near = d + 4; scene.fog.far = d + 34; },
    door(on) { wanted = on ? 1 : 0; },
    update(t, dt, height) {
      dustMat.uniforms.t.value = t; dustMat.uniforms.h.value = height;
      for (const f of flames) { const k = 0.86 + 0.1 * Math.sin(t * 7 + f.p) + 0.06 * Math.sin(t * 17.3 + f.p * 3); f.m.color.setRGB(3.4 * k, 1.5 * k, 0.42 * k); if (f.l) f.l.intensity = f.light * k; }
      open += Math.sign(wanted - open) * Math.min(Math.abs(wanted - open), dt / 1.5); const k = open * open * (3 - 2 * open);
      leaves.forEach((g, i) => { g.position.x = (i ? 1 : -1) * (0.86 + k * 1.25); }); beyond.color.setRGB(2.1 * k, 1.55 * k, 0.9 * k); doorLight.intensity = 26 * k;
    },
  };
}
