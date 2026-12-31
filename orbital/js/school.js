// Flight school: seven short lessons on a quiet course. Nothing can be lost here; a mistake only starts the lesson again.
import * as P from './physics.js';
const $ = id => document.getElementById(id), both = (desk, touch) => `<span class="donly">${desk}</span><span class="tonly">${touch}</span>`;
export const LESSONS = [
  { name: 'Turn', keys: ['A', 'D'], want: [], text: both('Turn until the nose points at the green crystal.', 'Put your left thumb down and drag it towards the green crystal.'), slow: 'The crystal is off to your right.' },
  { name: 'Engine', keys: ['W'], want: ['thrust'], text: both('Fire the engine and fly into the crystal.', 'Hold Engine and fly into the crystal.'), slow: 'Missed it? Turn back towards the green mark and fire again.' },
  { name: 'Brake', keys: ['S'], want: ['brake'], text: both('Nothing slows you down in space. Hold the brake until you stop.', 'Nothing slows you down in space. Hold Brake until you stop.') },
  { name: 'Drift', keys: ['A', 'D', 'W'], want: ['thrust'], text: both('The dotted line is where you will drift. Point at the crystal, fire until the line reaches it, then let go.', 'The dotted line is where you will drift. Point at the crystal, hold Engine until the line reaches it, then let go.'), slow: 'If you drift off course, brake to a stop and line up again.' },
  { name: 'Gravity', keys: [], want: [], wait: true, text: 'Planets pull you in and swing you round. The dotted line already knows. Hands off, and watch.' },
  { name: 'Slingshot', keys: ['A', 'D', 'W'], want: ['thrust'], wait: true, text: both('A red cross means you will crash. Turn left and fire until the dotted line slips past the planet, inside its dashed ring.', 'A red cross means you will crash. Point left and hold Engine until the dotted line slips past the planet, inside its dashed ring.') },
  { name: 'The gate', keys: ['Space'], want: ['boost'], text: both('Crystals open the gate to the next system. Fly to the blue mark. Boost is fast, but it drinks fuel.', 'Crystals open the gate to the next system. Fly to the blue mark. Hold Boost to go fast, but it drinks fuel.'), slow: 'Flew past it? Brake to a stop, line up with the blue mark and go again.' },
];
const CODE = { A: ['KeyA', 'ArrowLeft'], D: ['KeyD', 'ArrowRight'], W: ['KeyW', 'ArrowUp'], S: ['KeyS', 'ArrowDown'], Space: ['Space', 'ShiftLeft', 'ShiftRight'] };

/** g gives the ship, the system, the run and the clock as they are now, and put() to move the ship. */
export function createSchool(g) {
  let n = -1, wait = false, let_go = false, good = 0, time = 0, from = 0, coast = 0;
  const panel = $('school'), planet = () => g.sys.bodies.find(b => b.kind === 'planet'), dist = (x, z) => Math.hypot(x - g.s.x, z - g.s.z);
  const hint = m => { $('lHint').textContent = m || ''; };
  /** Shows one crystal, at an angle and distance from the ship. */
  const crystal = (a, d) => { const c = g.sys.crystals[0], x = g.s.x + Math.cos(a) * d, z = g.s.z + Math.sin(a) * d; Object.assign(c, { parent: null, orbit: Math.hypot(x, z), phase: Math.atan2(z, x), w: 0, got: false, pull: null, p: [x, z] }); return c; };
  /** A throw at the planet from its sunny side: tries headings until one passes at the wanted height, or strikes it. */
  function throwAt(far, v, ok) {
    const b = planet(), c = b.at(g.t), x = c[0] - b.r * far, z = c[1]; let a = 0; for (let k = 0; k < 120; k++) { a = -k * .006; const s = { ...g.s, x, z, vx: Math.cos(a) * v, vz: Math.sin(a) * v, a, turn: 0, idle: 0 }, w = P.createWatch(); let low = 1e9, pass = null; for (let i = 0; i < 480 && !pass; i++) { P.stepShip(g.sys, s, {}, 1 / 60, g.t + i / 60); low = Math.min(low, Math.hypot(s.x - c[0], s.z - c[1]) / b.r); pass = w.look(g.sys, s, g.t + i / 60); } if (ok(low, pass)) break; }
    g.put(x, z, Math.cos(a) * v, Math.sin(a) * v);
  }
  const SET = [
    () => { g.put(1000, 1250, 0, 0, -1.5); crystal(-.2, 190); },
    () => { if (g.sys.crystals[0].got) crystal(g.s.a, 190); },
    () => { const v = Math.hypot(g.s.vx, g.s.vz); if (v < 45) { g.s.vx = Math.cos(g.s.a) * 45; g.s.vz = Math.sin(g.s.a) * 45; } },
    () => { g.s.vx = g.s.vz = 0; const p = planet().at(g.t), off = a => Math.hypot(g.s.x + Math.cos(a) * 420 - p[0], g.s.z + Math.sin(a) * 420 - p[1]); crystal(off(g.s.a + .6) > off(g.s.a - .6) ? g.s.a + .6 : g.s.a - .6, 420); },
    () => { g.sys.crystals[0].got = true; throwAt(4, 105, (low, pass) => pass && low > 1.4); },
    () => throwAt(6, 80, low => low < 1.02 && low > .5),
    () => { g.run.got = g.sys.need; const q = g.sys.gate, a = Math.atan2(q.z, q.x) + .5; g.put(q.x - Math.cos(a) * 620, q.z - Math.sin(a) * 620, 0, 0, a - .6); },
  ];
  const far = () => { if (n === 6) return dist(g.sys.gate.x, g.sys.gate.z); if (n > 3) { const p = planet().at(g.t); return dist(p[0], p[1]); } const c = g.sys.crystals[0]; return c.got || !c.p ? 0 : dist(...c.p); };
  function show() {
    const l = LESSONS[n]; panel.classList.remove('good'); $('lName').textContent = l.name; $('lText').innerHTML = l.text; $('lKeys').replaceChildren(...l.keys.map(k => { const e = document.createElement('kbd'); e.textContent = k; e.dataset.k = k; return e; })); $('lKeys').hidden = !l.keys.length; $('lDots').replaceChildren(...LESSONS.map((_, i) => { const e = document.createElement('i'); e.className = i < n ? 'done' : i === n ? 'now' : ''; return e; })); $('lDots').setAttribute('aria-label', `Lesson ${n + 1} of ${LESSONS.length}`);
    document.querySelectorAll('#touch [data-hold]').forEach(b => b.classList.toggle('want', l.want.includes(b.dataset.hold)));
  }
  function begin(k, why) { n = k; good = 0; time = 0; coast = 0; g.run.fuel = g.run.shield = 100; SET[n](); from = far(); wait = !!LESSONS[n].wait; let_go = false; show(); hint(why); $('lWait').hidden = !wait; }
  const pass = () => { if (good) return; good = 1.5; hint(''); panel.classList.add('good'); g.audio.crystal(1 + n * .5); };
  const light = (e, on) => { for (const k of $('lKeys').children) if (CODE[k.dataset.k].includes(e.code)) k.classList.toggle('down', on); }, dn = e => light(e, true), up = e => light(e, false); addEventListener('keydown', dn); addEventListener('keyup', up);
  document.body.classList.add('school'); begin(0);
  return {
    get lesson() { return n; }, get waiting() { return wait; }, /** Steering past a planet is taught in slow motion. */ get pace() { return n === 5 && !good ? .6 : 1; }, begin,
    end() { document.body.classList.remove('school'); removeEventListener('keydown', dn); removeEventListener('keyup', up); document.querySelectorAll('#touch .want').forEach(b => b.classList.remove('want')); },
    /** What the player is doing, before the ship hears it. */
    read(i) { const busy = !!(i.turn || i.thrust || i.brake || i.boost || i.aim !== null && i.aim !== undefined); if (wait) { if (!busy) let_go = true; else if (let_go && time > .5) { wait = false; $('lWait').hidden = true; } return n === 4 || wait ? { turn: 0 } : i; } coast = i.thrust || i.boost ? 0 : coast + 1; return n === 4 ? { turn: 0 } : i; },
    fail(why) { if (good) return begin(Math.min(n + 1, LESSONS.length - 1)); g.audio.bump(); begin(n, why); },
    slung() { if (n === 4 || n === 5) pass(); },
    took() { if (n === 1) pass(); else if (n === 3) { if (coast > 12) pass(); else begin(3, 'You arrived with the engine on. Let go sooner and drift in.'); } else if (n === 0) begin(1); },
    update(dt) {
      time += dt; const { s, run } = g; run.fuel = Math.max(run.fuel, 25); if (good) { if ((good -= dt) <= 0) begin(n + 1); return; } if (wait) return;
      if (n === 0) { const c = g.sys.crystals[0], a = Math.atan2(c.p[1] - s.z, c.p[0] - s.x) - s.a; if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < .14) pass(); }
      if (n === 2 && Math.hypot(s.vx, s.vz) < 4) pass();
      if (n === 5 && time > 5 && far() > planet().r * 6.5) return begin(5, 'Too wide. Pass inside the dashed ring this time.');
      if (n !== 2 && far() > from + 450) return begin(n, 'You drifted a long way off. Once more.'); if (time > 14 && LESSONS[n].slow && !$('lHint').textContent) hint(LESSONS[n].slow);
    },
  };
}
