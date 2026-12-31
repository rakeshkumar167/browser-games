// Mouse, touch and pen. Left drag works on pieces; right drag, or a drag that starts on empty floor, moves the camera.
import * as THREE from 'three';
import { STEP } from './optics.js';
import { canTurn, canSlide } from './puzzle.js';
export function createInput(canvas, { camera, pieces, game }) {
  const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), at = new THREE.Vector3(), touches = new Map(); let drag = null, pinch = 0;
  const aim = e => { const r = canvas.getBoundingClientRect(); ray.setFromCamera({ x: (e.clientX - r.left) / r.width * 2 - 1, y: 1 - (e.clientY - r.top) / r.height * 2 }, camera.cam); return ray.ray.intersectPlane(plane, at) || at.set(99, 0, 99); };
  const onRing = q => { const i = pieces.selected; if (i < 0 || !canTurn(pieces.list[i].p)) return false; const it = pieces.list[i], d = Math.hypot(q.x - it.x + 5, q.z - it.z + 3); return d > 0.55 && d < 1.2; };
  const angle = (q, i) => Math.atan2(q.z - pieces.list[i].z + 3, q.x - pieces.list[i].x + 5);
  const spread = () => { const [a, b] = [...touches.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  const end = keep => { if (!drag) return; const d = drag; drag = null; if (d.i !== undefined) game.release(keep); canvas.style.cursor = ''; };

  canvas.addEventListener('pointerdown', e => {
    game.wake(); touches.set(e.pointerId, { x: e.clientX, y: e.clientY }); try { canvas.setPointerCapture(e.pointerId); } catch { /* already gone */ }
    if (touches.size === 2) { end(false); pinch = spread(); drag = { pinch: true }; return; } if (touches.size > 2) return;
    const q = aim(e).clone(), view = { cam: true, x: e.clientX, y: e.clientY }; if (e.button !== 0 || !game.playing) { drag = view; return; }
    let i = pieces.pick(ray.ray); const ringed = onRing(q); if (ringed && (i < 0 || i === pieces.selected)) i = pieces.selected;
    if (i < 0) { drag = { ...view, empty: true }; return; }
    const p = pieces.list[i].p; if (i !== pieces.selected) game.select(i); game.grab();
    drag = ringed || !canSlide(p) ? { i, turn: true, ring: ringed, from: ringed ? angle(q, i) : e.clientX, a: game.state[i].a, sum: 0 } : { i, slide: true }; canvas.style.cursor = 'grabbing';
  });
  canvas.addEventListener('pointermove', e => {
    if (touches.has(e.pointerId)) touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (!drag) { if (e.pointerType === 'mouse' && game.playing) { const q = aim(e); canvas.style.cursor = pieces.pick(ray.ray) >= 0 || onRing(q) ? 'grab' : ''; } return; }
    if (drag.pinch) { if (touches.size === 2) { const s = spread(); camera.zoom(pinch / s); pinch = s; } return; }
    if (drag.cam) { const dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (drag.empty && !drag.moved && Math.hypot(dx, dy) < 5) return; drag.moved = true; camera.turn(dx, dy); drag.x = e.clientX; drag.y = e.clientY; return; }
    const q = aim(e), { i } = drag;
    if (drag.turn) { let s; if (drag.ring) { const n = angle(q, i); let d = n - drag.from; if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; drag.from = n; drag.sum += d; s = drag.sum / STEP; } else s = -(e.clientX - drag.from) / 16; game.turnTo(i, drag.a + Math.round(s)); }
    else { let best = -1, near = 1.4; pieces.list[i].p.spots.forEach(([x, z], s) => { const d = Math.hypot(q.x + 5 - x, q.z + 3 - z); if (d < near) { near = d; best = s; } }); if (best >= 0) game.slideTo(i, best); }
  });
  const up = keep => e => { touches.delete(e.pointerId); if (drag?.pinch) { if (!touches.size) drag = null; return; } if (drag?.empty && !drag.moved) game.select(-1); end(keep); };
  canvas.addEventListener('pointerup', up(true)); canvas.addEventListener('pointercancel', up(false)); canvas.addEventListener('contextmenu', e => e.preventDefault());
  canvas.addEventListener('wheel', e => { e.preventDefault(); camera.zoom(Math.exp(e.deltaY * 0.0011)); }, { passive: false });
  return { get dragging() { return drag?.i !== undefined; }, cancel() { end(false); } };
}
