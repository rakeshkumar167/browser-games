// The camera operator: a chase view with weight, plus a set of film angles it can cut between.
import * as THREE from 'three';
import { clamp, smoothstep } from './height.js';
import { rotate } from './flight.js';

export const VIEWS = ['Chase', 'Cinematic', 'Wing', 'Rider'];
const V = THREE.Vector3, ease = (r, dt) => 1 - Math.exp(-r * dt);

export function createCamera() {
  const cam = new THREE.PerspectiveCamera(55, 16 / 9, 1.5, 40000), dir = new V(0, 0, -1), off = new V(0, 5, 20), look = new V(), up = new V(0, 1, 0), pos = new V(), aim = new V(), t = new V(), r = new V();
  let roll = 0, fov = 55, view = 0, shot = 0, left = 0, fly = null, fresh = true, age = 0, sway = 0, head = 0; const over = new V(0, 1, 0), way = new V(), top = new V(); const orbit = { yaw: 0, pitch: 0, held: false, idle: 9 };
  const SHOTS = [ // [seconds, distance offset from the dragon in its heading frame: right, up, back], drift, field of view
    { t: 10, at: [-13, 2.5, 13], drift: [2.3, .25, -1.9], fov: 46 }, { t: 8, fly: true, fov: 40 }, { t: 9, at: [9, -2.8, -15], drift: [-1.6, .5, .4], fov: 48 }, { t: 9, at: [3, 13, 21], drift: [-.5, .9, .8], fov: 50 },
    { t: 8, at: [15, 1.2, 1], drift: [.2, .2, 1.4], fov: 38 }, { t: 9, at: [-6, 2.2, 24], drift: [1.1, .1, -.6], fov: 60 }, { t: 7, at: [-4.2, 1.6, -8.5], drift: [-.35, .1, -.35], fov: 42 }];
  function set(v) { view = v; fresh = true; left = 0; }
  /** s: flight state, o: world origin. Writes the camera in render space and returns its world position. */
  function update(s, origin, ground, dt, aspect, wide = 1) {
    age += dt; // the plane the dragon flies in and its angle there: unlike a compass heading, these run smoothly through a full circle
    const R = s.reins, g = R ? R.path : Math.asin(clamp(s.vel[1] / (s.speed || 1), -1, 1)), yaw = R ? R.yaw : Math.atan2(s.vel[0], -s.vel[2]), back = Math.atan2(Math.sin(yaw - head), Math.cos(yaw - head)); head += back * (fresh ? 1 : ease(Math.abs(back) > .6 ? 3 : 14, dt));
    const p = new V(...s.pos), v = t.set(...s.vel).normalize().clone(), flat = new V(Math.sin(head), 0, -Math.cos(head)), right = new V(-flat.z, 0, flat.x);
    up.set(0, 1, 0); let wantFov = 55, wantRoll = 0;
    if (view === 0) {
      orbit.idle += dt; if (!orbit.held && orbit.idle > 1.6) { orbit.yaw *= 1 - ease(1.6, dt); orbit.pitch *= 1 - ease(1.6, dt); }
      // In level flight the horizon stays put. The steeper it gets, the more the camera goes round with the dragon.
      const k = g * (1 - .25 * (1 - smoothstep(.7, 1.3, Math.abs(g)))), H = [Math.sin(yaw), -Math.cos(yaw)], ck = Math.cos(k), sk = Math.sin(k); way.set(H[0] * ck, sk, H[1] * ck); top.set(-H[0] * sk, ck, -H[1] * sk); if (fresh) { dir.copy(way); over.copy(top); }
      dir.lerp(way, ease(3, dt)); if (dir.lengthSq() < .01) dir.copy(way); dir.normalize(); over.addScaledVector(dir, -over.dot(dir)).normalize(); const m = r.copy(top).addScaledVector(dir, -top.dot(dir)).normalize(), turn = Math.atan2(new V().crossVectors(over, m).dot(dir), over.dot(m)); over.applyAxisAngle(dir, turn * ease(Math.abs(turn) > 1 ? 1.9 : 8, dt));
      const dist = 20.5 + s.speed * .055, side = new V().crossVectors(dir, over), low = -.20 - orbit.pitch, cy = Math.cos(orbit.yaw), sy = Math.sin(orbit.yaw), away = new V().copy(dir).multiplyScalar(cy).addScaledVector(side, sy), want = new V().copy(away).multiplyScalar(-Math.cos(low)).addScaledVector(over, -Math.sin(low)).multiplyScalar(dist);
      off.lerp(want, fresh ? 1 : ease(9, dt)).setLength(clamp(off.length(), dist * .8, dist * 1.1)); pos.copy(p).add(off); aim.copy(p).addScaledVector(dir, 13 * cy).addScaledVector(over, 2); up.copy(over); wantRoll = s.dash || Math.abs(s.bank) > 1.4 ? 0 : -s.bank * .30 * cy; wantFov = 54 + smoothstep(40, 110, s.speed) * 24;
    } else if (view === 1) {
      left -= dt; if (left <= 0) { shot = fresh ? 0 : (shot + 1 + (Math.random() * 3 | 0)) % SHOTS.length; left = SHOTS[shot].t; fresh = true; fly = null; } const q = SHOTS[shot], k = q.t - left; wantFov = q.fov;
      if (q.fly) { if (!fly) { fly = p.clone().addScaledVector(v, s.speed * 3.6).addScaledVector(right, 17); fly.y = Math.max(fly.y - 3, Math.max(ground(fly.x, fly.z), 0) + 5); } pos.copy(fly); aim.copy(p); const d = pos.distanceTo(p); wantFov = clamp(2 * Math.atan(17 / d) * 57.3, 15, 62); if (d > 260) left = Math.min(left, 0); }
      else { const a = q.at.map((x, i) => x + q.drift[i] * k); off.copy(right).multiplyScalar(a[0] * wide).addScaledVector(flat, -a[2] * wide); off.y = a[1] * wide; pos.copy(p).add(off); aim.copy(p).addScaledVector(flat, a[2] > 5 ? 5 : 1.5); aim.y += .6; }
    } else if (view === 2) { const a = rotate(s.q, [-9.5, 2.6, 7.5]); pos.copy(p).add(t.set(...a)); aim.copy(p).add(t.set(...rotate(s.q, [2, .4, -16]))); up.set(...rotate(s.q, [0, 1, 0])); wantFov = 64; }
    else { const a = rotate(s.q, [0, 2.35, .6]); pos.copy(p).add(t.set(...a)); aim.copy(p).add(t.set(...rotate(s.q, [0, 1.6, -24]))); up.set(...rotate(s.q, [0, 1, 0])); wantFov = 78; }
    const floor = Math.max(ground(pos.x, pos.z), 0) + (view === 1 ? 2.5 : 3); if (pos.y < floor) { pos.y = floor; if (view === 0) off.y = pos.y - p.y; }
    // hand-held life, more of it when fast or low
    sway += dt * (1 + s.speed * .02); const am = (view === 2 || view === 3 ? .02 : .05) + smoothstep(55, 120, s.speed) * .16; look.lerp(aim, fresh ? 1 : ease(view === 0 ? 14 : 30, dt)); if (view !== 0) look.copy(aim); const o = new V(Math.sin(sway * 1.3) + .5 * Math.sin(sway * 3.1), Math.sin(sway * 1.7 + 1) + .5 * Math.sin(sway * 3.7), 0).multiplyScalar(am);
    roll += (wantRoll - roll) * (fresh ? 1 : ease(3.2, dt)); fov += (wantFov - fov) * (fresh || view === 1 ? 1 : ease(2.4, dt)); const cut = fresh; fresh = false;
    cam.position.set(pos.x - origin.x, pos.y, pos.z - origin.z); cam.up.copy(up); cam.lookAt(look.x - origin.x + o.x, look.y + o.y, look.z - origin.z); cam.rotateZ(roll); cam.fov = aspect < 1 ? Math.min(100, fov * 1.35) : fov; cam.aspect = aspect; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); return cut;
  }
  return { cam, update, set, orbit, cut: () => { fresh = true; }, get view() { return view; }, get shot() { return shot; }, setShot(i) { view = 1; shot = i; left = SHOTS[i].t; fresh = true; fly = null; } };
}
