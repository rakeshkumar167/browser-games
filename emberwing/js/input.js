// Keyboard, gamepad and touch, merged into one set of wishes for the dragon.
import { clamp } from './height.js';
export function createInput(el, on, orbit) {
  const keys = new Set(), touch = { x: 0, y: 0, id: null, sx: 0, sy: 0, side: 1 }, held = {}, stick = document.getElementById('stick'), knob = stick.firstElementChild, REACH = 55; let mouse = null, padWas = [], lastUse = 0, behind = false;
  const has = (...k) => k.some(x => keys.has(x)), PRESS = { KeyC: 'view', KeyT: 'time', KeyV: 'hide', KeyR: 'roar', KeyM: 'mute', KeyN: 'music', KeyH: 'hud', KeyP: 'pause', Escape: 'pause', Enter: 'start', KeyG: 'auto', KeyI: 'invert', KeyQ: 'left', KeyE: 'right', KeyZ: 'about' };
  addEventListener('keydown', e => { if (e.metaKey || e.ctrlKey || e.altKey) return; if (/^(Arrow|Space)/.test(e.code)) e.preventDefault(); if (e.target.closest?.('button,a') && (e.code === 'Enter' || e.code === 'Space')) return; if (!e.repeat && PRESS[e.code]) on(PRESS[e.code]); keys.add(e.code); });
  addEventListener('keyup', e => keys.delete(e.code)); addEventListener('blur', () => { keys.clear(); mouse = null; orbit.held = false; release(); });
  // The stick appears under the thumb. A small dead middle, then gentle near it and full at the rim.
  const tilt = (dx, dy) => { const l = Math.hypot(dx, dy) || 1, m = Math.min(1, l / REACH), k = Math.max(0, (m - .12) / .88) ** 1.3 / l; touch.x = dx * k; touch.y = dy * k; if (Math.abs(touch.x) > .2) touch.side = Math.sign(touch.x); knob.style.transform = `translate(${dx / l * m * REACH}px, ${dy / l * m * REACH}px)`; };
  const letGo = () => { touch.id = null; touch.x = touch.y = 0; stick.classList.remove('on'); stick.style.left = stick.style.top = knob.style.transform = ''; };
  const release = () => { letGo(); for (const k in held) held[k] = false; document.querySelectorAll('#touch .down').forEach(b => b.classList.remove('down')); };
  el.addEventListener('pointerdown', e => { if (e.pointerType === 'touch') { if (touch.id === null && e.clientX < innerWidth / 2 + 40) { touch.id = e.pointerId; touch.sx = e.clientX; touch.sy = e.clientY; stick.style.left = e.clientX + 'px'; stick.style.top = e.clientY + 'px'; stick.classList.add('on'); } } else { mouse = [e.clientX, e.clientY]; orbit.held = true; } el.setPointerCapture?.(e.pointerId); });
  el.addEventListener('pointermove', e => { if (e.pointerId === touch.id) tilt(e.clientX - touch.sx, e.clientY - touch.sy); else if (mouse) { orbit.yaw = clamp(orbit.yaw + (e.clientX - mouse[0]) * .006, -3.1, 3.1); orbit.pitch = clamp(orbit.pitch + (e.clientY - mouse[1]) * .005, -1.1, 1.1); orbit.idle = 0; mouse = [e.clientX, e.clientY]; } });
  const up = e => { if (e.pointerId === touch.id) letGo(); else { mouse = null; orbit.held = false; } }; el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  document.querySelectorAll('[data-hold]').forEach(b => { const k = b.dataset.hold; b.addEventListener('pointerdown', e => { e.preventDefault(); held[k] = true; b.classList.add('down'); b.setPointerCapture(e.pointerId); }); for (const q of ['pointerup', 'pointercancel']) b.addEventListener(q, () => { held[k] = false; b.classList.remove('down'); }); });
  // Phones send no click for a second finger, so these act on the press. Stopping the touch also stops a late click on what opens underneath.
  document.querySelectorAll('#touch [data-act]').forEach(b => b.addEventListener('pointerdown', e => { e.preventDefault(); on(b.dataset.act); }));
  const pad = document.getElementById('touch'); pad.addEventListener('touchstart', e => e.preventDefault(), { passive: false }); pad.addEventListener('contextmenu', e => e.preventDefault());
  function read(invert) {
    // like a flight stick: down pulls the nose up, up pushes it down
    let roll = (has('ArrowRight', 'KeyD') ? 1 : 0) - (has('ArrowLeft', 'KeyA') ? 1 : 0) + touch.x, pitch = (has('ArrowDown', 'KeyS') ? 1 : 0) - (has('ArrowUp', 'KeyW') ? 1 : 0) - touch.y, sprint = has('Space') || held.sprint, tuck = has('ShiftLeft', 'ShiftRight') || held.tuck, fire = has('KeyF') || held.fire, back = has('KeyX') || held.back, brake = has('KeyB');
    const p = [...(navigator.getGamepads?.() || [])].find(Boolean); if (p) { const d = v => Math.abs(v) < .14 ? 0 : v, b = i => !!p.buttons[i]?.pressed; roll += d(p.axes[0]); pitch -= d(p.axes[1]); sprint ||= b(0) || b(7); tuck ||= b(1) || b(6); fire ||= b(2) || b(5); brake ||= b(4); if (d(p.axes[2] || 0) || d(p.axes[3] || 0)) { orbit.yaw = d(p.axes[2]) * 2.6; orbit.pitch = d(p.axes[3]); orbit.idle = 0; } [[3, 'view'], [9, 'pause'], [12, 'time'], [13, 'hide'], [10, 'roar'], [14, 'left'], [15, 'right'], [11, 'about'], [0, 'start']].forEach(([i, a]) => { if (b(i) && !padWas[i]) on(a); padWas[i] = b(i); }); }
    if (back) { orbit.yaw = 3.14; orbit.pitch = -.12; orbit.idle = 0; behind = true; } else if (behind) { orbit.yaw = orbit.pitch = 0; behind = false; }      // look behind while held
    const o = { roll: clamp(roll, -1, 1), pitch: clamp(pitch, -1, 1) * (invert ? -1 : 1), sprint: !!sprint, tuck: !!tuck, fire: !!fire, brake: !!brake }; o.any = !!(o.roll || o.pitch || o.sprint || o.tuck || o.fire || o.brake); if (o.any) lastUse = performance.now(); return o;
  }
  return { read, release, get side() { return touch.side; }, get idle() { return performance.now() - lastUse; } };
}
