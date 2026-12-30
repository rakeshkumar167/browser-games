// Bodies for the rivals of hunt.js. All share the player's mesh and scales; each has its own bones, wings and colours.
import * as THREE from 'three';
import { createDragon, COATS } from './dragon.js';

export function createRivals(renderer, land, player, hunt) {
  const bodies = hunt.rivals.map(() => { const d = createDragon(renderer, player, land); d.root.visible = false; return d; }), at = new THREE.Vector3(), ball = new THREE.Sphere(), sight = new THREE.Frustum(), pv = new THREE.Matrix4(); let frame = 0, warming = false;
  const dress = r => { const c = COATS[r.tier]; bodies[r.i].paint(c[Math.floor(r.coat * c.length) % c.length]); };
  function update(origin, cam, dt) {
    frame++; pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); sight.setFromProjectionMatrix(pv);
    hunt.rivals.forEach((r, i) => {
      const d = bodies[i]; if (r.state === 'gone') { d.root.visible = warming; return; }
      at.set(r.pos[0] - origin.x, r.pos[1], r.pos[2] - origin.z); const far = at.distanceTo(cam.position); ball.set(at, 14 * r.k); d.root.visible = far < 4000 && sight.intersectsSphere(ball); if (!d.root.visible) return;
      // springs and skin in the dragon's own time; far away the skin is left at rest and the pose is refreshed less often
      const T = dt / Math.sqrt(r.k), n = Math.max(1, Math.ceil(T * 90)), close = far < 260 * r.k; for (let q = 0; q < n && T > 0; q++) d.step(r.s, r.input, T / n, close);
      d.own.uChar.value = r.char; d.own.uHurt.value = r.hurt; const every = far > 500 * r.k ? 3 : far > 220 * r.k ? 2 : 1;
      if ((frame + i) % every === 0 || d.shown !== r) { d.update(r.s, origin, 0, null, r.k); d.shown = r; } else { d.root.position.copy(at); d.root.quaternion.set(...r.s.q); d.root.updateMatrixWorld(true); }
    });
  }
  /** Draws every body once while loading, so the first encounter does not stutter. */
  const warm = on => { warming = on; };
  return { dress, update, warm, bodies };
}
