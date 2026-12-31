// The things on the board: what they look like, how they glide to a new place, and the ring that turns them.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { STEP, prismCorners, placeOf } from './optics.js';
import { canTurn, canSlide } from './puzzle.js';
import { HEIGHT } from './beams.js';

export const TINT = { any: 0xffe9c4, white: 0xffffff, red: 0xff2a1f, green: 0x2dff5a, blue: 0x3a6bff, yellow: 0xffd21f, cyan: 0x27e6ff, magenta: 0xff3be0 };
const LETTER = { any: '', white: 'W', red: 'R', green: 'G', blue: 'B', yellow: 'Y', cyan: 'C', magenta: 'M' };
const cyl = (r1, r2, h, n = 36) => new THREE.CylinderGeometry(r1, r2, h, n), V = (x, y, z) => new THREE.Vector3(x, y, z);

export function createPieces(scene, chamber) {
  const { brass, block, stoneOf, dark } = chamber, root = new THREE.Group(); scene.add(root);
  const M = {
    silver: new THREE.MeshStandardMaterial({ color: 0xf2f6ff, metalness: 1, roughness: 0.035, envMapIntensity: 1.7, emissive: 0x222c3a }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0xcfe0ff, transparent: true, opacity: 0.16, roughness: 0.03, metalness: 0.1, envMapIntensity: 2.6, depthWrite: false, side: THREE.DoubleSide, iridescence: 0.7, iridescenceIOR: 1.6 }),
    half: new THREE.MeshPhysicalMaterial({ color: 0xaad4ff, metalness: 0.25, roughness: 0.04, transparent: true, opacity: 0.34, envMapIntensity: 2.4, depthWrite: false, side: THREE.DoubleSide }),
    edge: new THREE.LineBasicMaterial({ color: 0xdfeaff, transparent: true, opacity: 0.55 }),
    grip: new THREE.MeshStandardMaterial({ color: 0xe0ac58, metalness: 1, roughness: 0.2, emissive: 0x3a2208 }),
    sheen: new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,   // a soft colour on each face, so clear glass still reads as a solid
      vertexShader: 'varying vec3 n, v; varying float y; void main(){ n = normalize(mat3(modelMatrix)*normal); vec4 w = modelMatrix*vec4(position,1.); v = normalize(cameraPosition-w.xyz); y = position.y; gl_Position = projectionMatrix*viewMatrix*w; }',
      fragmentShader: 'varying vec3 n, v; varying float y; void main(){ float f = abs(dot(n,v)), r = pow(1.-f,2.2); vec3 c = .5+.5*cos(6.283*(f*1.1+y*.12+vec3(0.,.33,.67))); gl_FragColor = vec4(mix(vec3(.75,.85,1.),c,.45)*(.045+.42*r),1.); }' }),
    ghost: new THREE.MeshBasicMaterial({ color: 0x8fe3ff, transparent: true, opacity: 0.12, depthWrite: false, depthTest: false, side: THREE.DoubleSide }),
    outline: new THREE.LineBasicMaterial({ color: new THREE.Color(0.5, 1.7, 2.4), transparent: true, depthTest: false }),
    select: new THREE.MeshBasicMaterial({ color: new THREE.Color(2.0, 1.35, 0.55), transparent: true, opacity: 0.95, depthWrite: false }),
  };
  const letters = {}; const letter = l => letters[l] ||= (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.beginPath(); g.arc(32, 32, 30, 0, 7); g.fill(); g.font = '700 42px "Commissioner", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#140c07'; g.fillText(l, 32, 34); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();

  /** The part that turns. Local +x is the direction the piece faces. */
  function head(p) {
    const g = new THREE.Group(), add = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; g.add(m); return m; };
    const frame = (w, h) => { for (const s of [-1, 1]) { add(new RoundedBoxGeometry(0.09, h + 0.1, 0.07, 2, 0.02), brass, 0, 0, s * (w / 2)); add(new RoundedBoxGeometry(0.09, 0.07, w + 0.07, 2, 0.02), brass, 0, s * (h / 2), 0); } };
    if (p.type === 'mirror') { add(new THREE.BoxGeometry(0.035, 0.86, 0.86), M.silver); frame(0.88, 0.88); }
    else if (p.type === 'splitter') { const m = add(new THREE.BoxGeometry(0.05, 0.84, 0.84), M.half); m.castShadow = false; frame(0.88, 0.88); for (const s of [-1, 1]) add(cyl(0.05, 0.05, 0.14, 4), M.silver, 0, 0.5, s * 0.44); }
    else if (p.type === 'filter') { const t = new THREE.Color(TINT[p.colour]); const m = add(cyl(0.38, 0.38, 0.05, 48).rotateZ(Math.PI / 2), new THREE.MeshPhysicalMaterial({ color: t, emissive: t, emissiveIntensity: 0.22, roughness: 0.05, transparent: true, opacity: 0.68, depthWrite: false, envMapIntensity: 1.8, side: THREE.DoubleSide })); m.castShadow = false; add(new THREE.TorusGeometry(0.4, 0.05, 12, 48).rotateY(Math.PI / 2), new THREE.MeshStandardMaterial({ color: t.clone().lerp(new THREE.Color(0xc9964a), 0.25), metalness: 0.85, roughness: 0.25, emissive: t, emissiveIntensity: 0.18 })); }
    else if (p.type === 'prism') {
      const c = prismCorners(0, 0, 0, p.size), H = p.tall || 1.15, s = new THREE.Shape(c.map(([x, z]) => new THREE.Vector2(x, -z))), geo = new THREE.ExtrudeGeometry(s, { depth: H, bevelEnabled: false }); geo.rotateX(-Math.PI / 2); geo.translate(0, -H / 2, 0); geo.computeVertexNormals();
      const m = add(geo, M.glass); m.renderOrder = 3; const e = new THREE.LineSegments(new THREE.EdgesGeometry(geo), M.edge); e.renderOrder = 4; g.add(e); const s2 = add(geo, M.sheen); s2.renderOrder = 4; s2.castShadow = false;
    } else if (p.type === 'source') {
      const t = new THREE.Color(TINT[p.colour]); add(cyl(0.27, 0.27, 0.42).rotateZ(Math.PI / 2), brass, -0.05); add(cyl(0.2, 0.27, 0.12).rotateZ(Math.PI / 2), dark, -0.32); add(new THREE.TorusGeometry(0.25, 0.05, 12, 40).rotateY(Math.PI / 2), brass, 0.16);
      for (const x of [-0.18, -0.06]) add(new THREE.TorusGeometry(0.275, 0.018, 8, 36).rotateY(Math.PI / 2), dark, x); const lens = add(new THREE.SphereGeometry(0.2, 24, 12).scale(0.45, 1, 1), new THREE.MeshBasicMaterial({ color: t.multiplyScalar(2.4) }), 0.16); lens.castShadow = false;
    }
    return g;
  }

  /** Everything for one piece: a fixed foot, the head, and what lights up. */
  function build(p) {
    const g = new THREE.Group(), foot = new THREE.Group(), it = { p, g, foot, glow: 0 }; g.add(foot);
    const add = (geo, mat, y, to = foot) => { const m = new THREE.Mesh(geo, mat); m.position.y = y; m.castShadow = m.receiveShadow = true; to.add(m); return m; };
    if (p.type === 'wall' || p.type === 'gate') {
      const w = p.w || 1, h = p.h || 1;
      if (p.type === 'wall') { add(new RoundedBoxGeometry(w, 1.5, h, 3, 0.05), stoneOf(w / 3, 0.5), 0.75); add(new RoundedBoxGeometry(w + 0.12, 0.16, h + 0.12, 2, 0.04), block, 0.08); add(new RoundedBoxGeometry(w + 0.12, 0.14, h + 0.12, 2, 0.04), block, 1.55); add(new THREE.BoxGeometry(w + 0.03, 0.05, h + 0.03), brass, 1.42); }
      else { const slab = it.slab = new THREE.Group(); g.add(slab); add(new RoundedBoxGeometry(w, 1.5, h, 2, 0.03), new THREE.MeshStandardMaterial({ color: 0x5b4023, metalness: 0.9, roughness: 0.42 }), 0.75, slab); for (let k = -2; k <= 2; k++) add(new RoundedBoxGeometry(w + 0.08, 1.56, 0.08, 2, 0.02), brass, 0.78, slab).position.z = k * h / 5; const gem = add(new THREE.SphereGeometry(0.1, 16, 12), it.lamp = new THREE.MeshBasicMaterial({ color: 0x103018 }), 1.66, slab); gem.castShadow = false; for (const s of [-1, 1]) add(new RoundedBoxGeometry(w + 0.25, 1.9, 0.25, 2, 0.04), block, 0.95).position.z = s * (h / 2 + 0.14); }
      return it;
    }
    if (p.type === 'receiver') {
      const t = new THREE.Color(TINT[p.colour]); add(cyl(0.3, 0.4, 0.16), block, 0.08); add(cyl(0.1, 0.16, 0.42), brass, 0.34);
      it.orb = new THREE.MeshStandardMaterial({ color: t.clone().multiplyScalar(0.35), emissive: t, emissiveIntensity: 0.12, roughness: 0.15, metalness: 0.1 }); const o = add(new THREE.SphereGeometry(0.2, 32, 20), it.orb, HEIGHT); o.castShadow = false;
      it.rings = [0, 1].map(k => { const r = add(new THREE.TorusGeometry(0.33 + k * 0.09, 0.028, 10, 56), new THREE.MeshStandardMaterial({ color: 0xc9964a, metalness: 1, roughness: 0.25, emissive: t, emissiveIntensity: 0 }), HEIGHT); r.rotation.set(k * 1.2, k * 0.8, 0); return r; });
      it.light = new THREE.PointLight(t, 0, 5, 1.8); it.light.position.y = HEIGHT + 0.25; g.add(it.light);
      if (LETTER[p.colour]) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: letter(LETTER[p.colour]), color: t.clone().lerp(new THREE.Color(1, 1, 1), 0.3).multiplyScalar(0.8), transparent: true, depthWrite: false })); s.scale.setScalar(0.4); s.position.y = HEIGHT + 0.74; s.renderOrder = 8; g.add(s); }
      return it;
    }
    const loose = canTurn(p) || canSlide(p); add(cyl(0.3, 0.36, 0.12), loose ? brass : block, 0.06); add(cyl(0.2, 0.26, 0.1), block, 0.17); add(cyl(0.055, 0.075, 0.3), brass, 0.34); if (canTurn(p)) for (let k = 0; k < 12; k++) { const m = add(new THREE.BoxGeometry(0.06, 0.07, 0.05), M.grip, 0.06); m.position.x = Math.cos(k * STEP * 2) * 0.36; m.position.z = Math.sin(k * STEP * 2) * 0.36; m.rotation.y = -k * STEP * 2; }
    it.head = head(p); it.head.position.y = p.lift || HEIGHT; g.add(it.head); return it;
  }

  // the turning ring
  const ring = new THREE.Group(); ring.visible = false; scene.add(ring); const R = 0.82, flat = g => g.rotateX(-Math.PI / 2);
  const band = new THREE.Mesh(flat(new THREE.RingGeometry(R - 0.025, R + 0.025, 72)), M.select), turner = new THREE.Group(), foot = new THREE.Mesh(flat(new THREE.RingGeometry(0.42, 0.47, 48)), M.select); band.position.y = foot.position.y = 0.03; ring.add(band, foot, turner);
  const ticks = new THREE.Group(); for (let k = 0; k < 24; k++) { const m = new THREE.Mesh(new THREE.BoxGeometry(k % 6 ? 0.07 : 0.14, 0.01, 0.018), M.select); m.position.set(Math.cos(k * STEP) * (R + 0.1), 0.03, Math.sin(k * STEP) * (R + 0.1)); m.rotation.y = -k * STEP; ticks.add(m); } ring.add(ticks);
  const knobMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 1.9, 0.9) }), knobs = [0, 1].map(k => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.115, 20, 14), knobMat); m.position.set(k ? -R : R, 0.1, 0); turner.add(m); return m; });
  const ghost = new THREE.Group(); ghost.visible = false; scene.add(ghost); const halo = new THREE.Mesh(flat(new THREE.RingGeometry(0.5, 0.95, 56)), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 1.1, 1.6), transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending })); halo.position.y = 0.025; halo.visible = false; scene.add(halo);
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.13).scale(1, 1.6, 1), new THREE.MeshStandardMaterial({ color: 0x9fb8ff, emissive: 0x7fa0ff, emissiveIntensity: 0.35, metalness: 0.1, roughness: 0.05, transparent: true, opacity: 0.75, envMapIntensity: 2 })); gem.visible = false; scene.add(gem);

  let list = [], stands = [], level = null, got = 0, shown = true;
  const api = {
    get list() { return list; }, root,
    load(l, state) {
      const dead = new Set(); root.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material && !Object.values(M).includes(o.material) && ![brass, block, dark].includes(o.material)) dead.add(o.material); }); dead.forEach(m => m.dispose()); root.clear();
      level = l; got = 0; stands = []; list = l.pieces.map((p, i) => { const it = build(p); it.a = state[i].a; [it.x, it.z] = placeOf(p, state[i]); root.add(it.g); return it; });
      const seen = new Set(); for (const p of l.pieces) if (canSlide(p)) for (const [x, z] of p.spots) if (!seen.has(x + ',' + z)) { seen.add(x + ',' + z); const m = new THREE.Mesh(cyl(0.42, 0.45, 0.04), dark); m.position.set(x - 5, 0.015, z - 3); m.receiveShadow = true; const e = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.018, 8, 44).rotateX(Math.PI / 2), brass); e.position.y = 0.02; m.add(e); root.add(m); stands.push({ x, z, m }); }
      gem.visible = !!l.shard; if (l.shard) gem.position.set(l.shard[0] - 5, HEIGHT, l.shard[1] - 3); api.select(-1); api.ghost(null);
    },
    /** Where the pieces are drawn right now, in the form optics.js takes, so beams follow a piece while it glides. */
    drawn: state => state.map((q, i) => ({ a: list[i].a, s: q.s, at: [list[i].x, list[i].z] })),
    select(i) { shown = i >= 0; ring.visible = shown; if (!shown) { api.selected = -1; return; } api.selected = i; const p = level.pieces[i]; band.visible = ticks.visible = turner.visible = canTurn(p); knobs[1].visible = p.type !== 'source' && p.type !== 'prism'; }, selected: -1,
    /** Hint: a faint copy of the piece where it should go. at = { i, a } or { i, s }, or { i } to only mark the piece. */
    ghost(at, state) {
      ghost.clear(); ghost.visible = halo.visible = false; api.hinted = at ? at.i : -1; if (!at) return; const p = level.pieces[at.i]; halo.visible = true; if (!('a' in at) && !('s' in at)) return;
      const h = head(p), [x, z] = 's' in at ? p.spots[at.s] : placeOf(p, state[at.i]); const parts = []; h.traverse(o => { if (o.isMesh || o.isLineSegments) parts.push(o); }); for (const o of parts) { o.castShadow = false; if (o.isLineSegments || o.material === M.sheen) { o.visible = false; continue; } o.material = M.ghost; o.renderOrder = 9; const e = new THREE.LineSegments(new THREE.EdgesGeometry(o.geometry, 35), M.outline); e.position.copy(o.position); e.renderOrder = 10; h.add(e); } h.rotation.y = -('a' in at ? at.a : state[at.i].a) * STEP; h.position.y = HEIGHT; h.scale.setScalar(1.04); ghost.add(h); ghost.position.set(x - 5, 0, z - 3); ghost.visible = true; ghost.spot = 's' in at;
    }, hinted: -1,
    gotShard() { got = 0.001; },
    /** Moves everything one frame on. Gives true while something is still gliding. */
    update(t, dt, state, lit, open, reach) {
      const k = 1 - Math.exp(-dt * 16); let busy = false;
      list.forEach((it, i) => {
        const p = it.p, q = state[i], [x, z] = placeOf(p, q); let d = q.a - it.a; d = ((d + 12) % 24 + 24) % 24 - 12; if (Math.abs(d) < 0.004) it.a = q.a; else { it.a += d * k; busy = true; }
        const far = Math.hypot(x - it.x, z - it.z); if (far < 0.004) { it.x = x; it.z = z; } else { it.x += (x - it.x) * k; it.z += (z - it.z) * k; busy = true; } it.g.position.set(it.x - 5, Math.min(0.35, far * 0.5), it.z - 3); if (it.head) it.head.rotation.y = -it.a * STEP;
        if (p.type === 'receiver') { const on = lit[p.id] && reach > 0; it.glow += ((on ? 1 : 0) - it.glow) * (1 - Math.exp(-dt * 9)); const g = it.glow; it.orb.emissiveIntensity = 0.12 + g * (3.2 + 0.4 * Math.sin(t * 5)); it.light.intensity = g * 9; it.rings.forEach((r, n) => { r.material.emissiveIntensity = g * 1.1; r.rotation.y += dt * (n ? -1 : 1) * (0.25 + g * 2.2); r.rotation.x += dt * 0.3 * g; }); }
        if (it.slab) { it.glow += ((open.has(p.id) ? 1 : 0) - it.glow) * (1 - Math.exp(-dt * 5)); it.slab.position.y = -it.glow * 1.56; it.lamp.color.setRGB(0.1, 0.25 + it.glow * 2, 0.12); }
      });
      if (shown) { const it = list[api.selected]; ring.position.set(it.x - 5, 0, it.z - 3); turner.rotation.y = -it.a * STEP; M.select.opacity = 0.75 + 0.2 * Math.sin(t * 4); }
      if (halo.visible) { const it = list[api.hinted], q = ghost.visible && ghost.spot ? ghost.position : { x: it.x - 5, z: it.z - 3 }; halo.position.x = q.x; halo.position.z = q.z; halo.material.opacity = 0.22 + 0.14 * Math.sin(t * 4.5); M.outline.opacity = 0.75 + 0.25 * Math.sin(t * 4.5); }
      if (gem.visible) { gem.rotation.y = t * 0.8; const y = HEIGHT + Math.sin(t * 1.4) * 0.05; if (got) { got += dt; gem.position.y = y + got * got * 3; gem.scale.setScalar(Math.max(0, 1 + got * 1.2 - got * got * 2.2)); gem.material.emissiveIntensity = 3; if (got > 1.05) { gem.visible = false; } } else { gem.position.y = y; gem.scale.setScalar(1); gem.material.emissiveIntensity = 0.3 + 0.25 * Math.max(0, Math.sin(t * 1.7)) ** 8 * 6; } }
      return busy;
    },
    /** Which piece is under a ray, or -1. */
    pick(ray) { let best = -1, near = 1e9; const c = V(0, 0, 0), e = V(0, 0, 0), a = V(0, 0, 0); list.forEach((it, i) => { if (!canTurn(it.p) && !canSlide(it.p)) return; a.set(it.x - 5, 0.15, it.z - 3); e.set(it.x - 5, 1.35, it.z - 3); const d = Math.sqrt(Math.max(0, ray.distanceSqToSegment(a, e, c))); if (d < 0.52 && d < near) { near = d; best = i; } }); return best; },
  };
  return api;
}
