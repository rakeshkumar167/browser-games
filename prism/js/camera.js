// A camera on a sphere around the board. It backs away until the whole board fits between the bars of the page.
import * as THREE from 'three';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export function createCamera() {
  const cam = new THREE.PerspectiveCamera(27, 1, 0.5, 120), to = { az: 0, el: 0.86, zoom: 1, y: 0.3 }, now = { az: -0.5, el: 0.5, zoom: 0.9, y: 0.3 }, p = new THREE.Vector3(); let W = 1, H = 1, top = 90, bottom = 110;
  const place = (dist, s) => { cam.position.set(Math.sin(s.az) * Math.cos(s.el) * dist, s.y + Math.sin(s.el) * dist, Math.cos(s.az) * Math.cos(s.el) * dist); cam.lookAt(0, s.y, 0); cam.updateMatrixWorld(); };
  const fits = () => { for (const x of [-6, 6]) for (const z of [-4, 4]) for (const y of [0, 1.3]) { p.set(x, y, z).project(cam); if (Math.abs(p.x) > 0.96 || p.y > 1 - 2 * top / H || p.y < -1 + 2 * bottom / H) return false; } return true; };
  const range = s => { let a = 6, b = 90; for (let i = 0; i < 18; i++) { const m = (a + b) / 2; place(m, s); fits() ? b = m : a = m; } return b; };
  const home = () => { const tall = W / H < 0.85; Object.assign(to, { az: tall ? 1.5 : -0.36, el: tall ? 0.95 : 0.84, zoom: 1, y: 0.3 }); };
  return {
    cam, to, home,
    size(w, h, t, b) { W = w; H = h; top = t; bottom = b; cam.aspect = w / h; cam.updateProjectionMatrix(); home(); },
    turn(dx, dy) { to.az = clamp(to.az - dx * 0.006, -1.57, 1.57); to.el = clamp(to.el + dy * 0.005, 0.38, 1.5); }, zoom(k) { to.zoom = clamp(to.zoom * k, 0.45, 1.5); },
    view(v) { Object.assign(to, v); }, snap() { Object.assign(now, to); },
    update(dt) { const k = 1 - Math.exp(-dt * 5); for (const q in now) now[q] += (to[q] - now[q]) * k; const d = range(now) * now.zoom; place(d, now); return d; },
  };
}
