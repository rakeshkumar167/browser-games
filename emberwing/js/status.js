// What the player must know in a fight: health, lives, threat level, a radar, and who is hunting right now.
import { TIERS, TOP_LEVEL } from './hunt.js';
import { FULL, LIVES } from './life.js';

const RANGE = 700, BONE = '243, 233, 216', BLOOD = '255, 84, 62';
export function createStatus($, hunt, life) {
  const can = $('radar'), g = can.getContext('2d'), rows = Array.from({ length: 4 }, () => { const e = document.createElement('li'); e.innerHTML = '<b></b><span></span><i></i>'; $('hunters').append(e); return e; }), gems = Array.from({ length: LIVES }, () => { const e = document.createElement('i'); $('lives').append(e); return e; });
  const text = (e, v) => { if (e.textContent !== v) e.textContent = v; }; let size = 0;
  const doing = r => r.charge > 0 ? 'breathing in' : r.phase === 'pass' ? 'sweeping past' : r.far < 380 ? 'on you' : 'closing in';
  /** Turned so that the way the dragon flies is up. Hunters are arrows, others dots, fireballs sparks. Near ones are spread out. */
  function radar(s, t) {
    const px = Math.round(can.clientWidth * Math.min(2, devicePixelRatio || 1)); if (!px) return; if (px !== size) can.width = can.height = size = px;
    const c = px / 2, R = c - 3, u = px / 150, h = Math.atan2(s.vel[0], -s.vel[2]), co = Math.cos(h), si = Math.sin(h), at = p => { const x = p[0] - s.pos[0], z = p[2] - s.pos[2]; let a = x * co + z * si, b = -x * si + z * co; const l = Math.hypot(a, b), k = Math.min(1, l / RANGE) ** .6 / (l || 1) * (R - 6 * u); return [c + a * k, c + b * k, l > RANGE]; };
    g.clearRect(0, 0, px, px); g.fillStyle = 'rgba(9, 7, 6, .42)'; g.beginPath(); g.arc(c, c, R, 0, 7); g.fill(); g.lineWidth = u; g.strokeStyle = `rgba(${BONE}, .3)`; g.stroke(); g.beginPath(); g.arc(c, c, R * .5, 0, 7); g.strokeStyle = `rgba(${BONE}, .14)`; g.stroke();
    g.fillStyle = `rgba(${BONE}, .07)`; g.beginPath(); g.moveTo(c, c); g.arc(c, c, R, -Math.PI / 2 - .5, -Math.PI / 2 + .5); g.fill();
    for (const r of hunt.rivals) {
      if (r.state !== 'alive') continue; const [x, y, out] = at(r.pos), q = (3 + 2.2 * r.k) * u; if (!r.hunting) { g.fillStyle = `rgba(${BONE}, ${out ? .35 : .8})`; g.beginPath(); g.arc(x, y, q * .55, 0, 7); g.fill(); continue; }
      const a = Math.atan2(r.vel[0], -r.vel[2]) - h; g.save(); g.translate(x, y); if (r.charge > 0) { g.strokeStyle = `rgba(${BLOOD}, .9)`; g.lineWidth = 1.5 * u; g.beginPath(); g.arc(0, 0, q * (1.5 + .5 * Math.sin(t * 22)), 0, 7); g.stroke(); } g.rotate(a); g.fillStyle = `rgb(${BLOOD})`; g.beginPath(); g.moveTo(0, -q * 1.25); g.lineTo(q * .85, q); g.lineTo(0, q * .5); g.lineTo(-q * .85, q); g.fill(); g.restore();
    }
    g.fillStyle = '#ffd9a0'; for (const b of hunt.balls) if (b.foe) { const [x, y] = at(b.p); g.beginPath(); g.arc(x, y, 2 * u, 0, 7); g.fill(); }
    g.fillStyle = `rgb(${BONE})`; g.beginPath(); g.moveTo(c, c - 6 * u); g.lineTo(c + 4 * u, c + 5 * u); g.lineTo(c, c + 2.5 * u); g.lineTo(c - 4 * u, c + 5 * u); g.fill();
  }
  function update(s, t) {
    const on = hunt.rivals.filter(r => r.hunting && r.state === 'alive').sort((a, b) => (a.far || 1e9) - (b.far || 1e9)); document.body.classList.toggle('hunted', on.length > 0 || life.health < FULL * .35);
    $('health').style.setProperty('--hp', (life.health / FULL).toFixed(3)); $('health').setAttribute('aria-valuenow', Math.ceil(life.health)); $('health').classList.toggle('low', life.health < FULL * .35); $('health').classList.toggle('shield', life.shield > 0); text($('hp'), String(Math.ceil(life.health)));
    gems.forEach((e, i) => e.classList.toggle('spent', i >= life.lives)); $('lives').setAttribute('aria-label', `${life.lives} lives left`); text($('level'), hunt.level >= TOP_LEVEL ? `Threat ${hunt.level}, the highest` : `Threat ${hunt.level}`);
    $('chase').classList.toggle('on', on.length > 0); text($('chase'), on.length ? on.length === 1 ? '1 dragon hunting you' : `${on.length} dragons hunting you` : 'Nobody is hunting you');
    rows.forEach((e, i) => { const r = on[i]; e.hidden = !r; if (!r) return; const T = TIERS[r.tier]; text(e.children[0], T.name); text(e.children[1], `${Math.round((r.far || 0) / 10) * 10} m, ${doing(r)}`); e.classList.toggle('warn', r.charge > 0); e.style.setProperty('--hp', Math.max(0, r.hp / T.hp).toFixed(2)); }); radar(s, t);
  }
  /** A red arc on the side the wound came from. bearing: radians, 0 ahead, clockwise. */
  let off = 0; function wound(bearing, hard) { const e = $('wound'); e.style.setProperty('--from', bearing.toFixed(2) + 'rad'); e.style.setProperty('--hard', Math.min(1, .5 + hard / 40).toFixed(2)); e.classList.remove('on'); void e.offsetWidth; e.classList.add('on'); clearTimeout(off); off = setTimeout(() => e.classList.remove('on'), 1100); }
  return { update, wound };
}
