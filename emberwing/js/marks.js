// Small marks over the rivals: name, strength once hurt, lit when fireballs will follow it. The nearest one off screen sits at the edge,
// and so does every hunter, with its distance.
import * as THREE from 'three';
import { TIERS } from './hunt.js';

export function createMarks(host, hunt) {
  const els = hunt.rivals.map(() => { const e = document.createElement('div'); e.className = 'mark'; e.innerHTML = '<i></i><b></b><u></u>'; host.append(e); return e; }), p = new THREE.Vector4();
  function update(VP, origin, s, show) {
    const far = hunt.rivals.map(r => r.state === 'alive' ? Math.hypot(r.pos[0] - s.pos[0], r.pos[1] - s.pos[1], r.pos[2] - s.pos[2]) : 1e9), nearest = far.indexOf(Math.min(...far)), W = innerWidth, H = innerHeight;
    hunt.rivals.forEach((r, i) => {
      const e = els[i], c = e.classList; if (!show || far[i] > 1600) { c.remove('on', 'lock'); return; }
      p.set(r.pos[0] - origin.x, r.pos[1] + 4.2 * r.k, r.pos[2] - origin.z, 1).applyMatrix4(VP); const back = p.w < 1, w = Math.max(Math.abs(p.w), 1); let x = p.x / w, y = p.y / w; const out = back || Math.abs(x) > .96 || Math.abs(y) > .92;
      const foe = r.hunting; if (out && i !== nearest && !foe) { c.remove('on', 'lock'); return; } if (out) { if (back) y = Math.min(y, 0); const m = Math.max(Math.abs(x) / .95, Math.abs(y) / .88, 1e-3); x /= m; y /= m; }
      c.add('on'); c.toggle('edge', out); c.toggle('foe', foe); c.toggle('warn', foe && r.charge > 0); c.toggle('lock', hunt.lock === i); c.toggle('hurt', r.hp < TIERS[r.tier].hp - .01); e.style.setProperty('--hp', Math.max(0, r.hp / TIERS[r.tier].hp).toFixed(2));
      const t = foe && out ? Math.round(far[i] / 10) * 10 + ' m' : far[i] < 700 || foe ? TIERS[r.tier].name : ''; if (e.children[1].textContent !== t) e.children[1].textContent = t; let X = (x * .5 + .5) * W, Y = (.5 - y * .5) * H; if (out && W > 1000) { if (Y > H - 330) X = Math.min(X, W - 325); else if (Y < 120) X = Math.min(X, W - 200); if (Y > H - 140) X = Math.max(X, 370); }      // clear of the score, the radar and the gauges
      e.style.transform = `translate(${X.toFixed(1)}px,${Y.toFixed(1)}px)`;
    });
  }
  return { update };
}
