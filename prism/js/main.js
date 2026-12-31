import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { trace, start, SAME } from './optics.js';
import { LEVELS } from './levels.js';
import { createPlay, nextStep, solutionMoves, score, medal, merge, clock, canTurn, canSlide } from './puzzle.js';
import { loadSave, keep, unlocked } from './save.js';
import { createChamber } from './chamber.js';
import { createPieces } from './pieces.js';
import { createBeams } from './beams.js';
import { createCamera } from './camera.js';
import { createAudio } from './audio.js';
import { createInput } from './input.js';

const $ = id => document.getElementById(id), debug = new URLSearchParams(location.search).has('debug');
const STUCK = 90;   // seconds without progress before the way out starts to glow
const ABOUT = {
  source: ['Lamp', 'Where the light begins'], mirror: ['Mirror', 'Sends light off at the same angle it came in'], prism: ['Prism', 'Splits white light. Red bends least, blue most'],
  splitter: ['Beam splitter', 'Half the light goes through, half is reflected'], filter: ['filter', 'Lets only some colours through'],
};
const FILTERS = { yellow: ['Yellow glass', 'Passes red and green'], cyan: ['Cyan glass', 'Passes green and blue'], magenta: ['Magenta glass', 'Passes red and blue'], green: ['Green glass', 'Passes only green'], red: ['Red glass', 'Passes only red'], blue: ['Blue glass', 'Passes only blue'] };
const about = p => p.type === 'filter' ? FILTERS[p.colour] : ABOUT[p.type];

// The title shows one large prism and many more colours than the puzzles use.
const RAINBOW = Array.from({ length: 24 }, (_, i) => { const u = i / 23, c = new THREE.Color().setHSL(u * 0.77, 1, 0.5); return { c: [c.r * 0.075, c.g * 0.055, c.b * 0.085], n: 1.4142 + u * 0.318 }; });
const TITLE = { pieces: [{ type: 'source', id: 'l', x: -0.5, z: 3, a: 0, colour: 'white' }, { type: 'prism', id: 'p', x: 4.4, z: 3, a: 4, size: 1.35, tall: 1.9 }] };

function boot() {
  const canvas = $('view'); let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); } catch { $('loadText').textContent = 'Prism needs WebGL, and this browser has it turned off.'; return; }
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;   // shadows are redrawn only when something moves
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  const scene = new THREE.Scene(), camera = createCamera(), chamber = createChamber(scene, renderer), pieces = createPieces(scene, chamber), beams = createBeams(scene), save = loadSave(), audio = createAudio(save.muted);
  const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }), composer = new EffectComposer(renderer, target), bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.42, 0.55, 0.95);
  composer.addPass(new RenderPass(scene, camera.cam)); composer.addPass(bloom); composer.addPass(new OutputPass());
  composer.addPass(new ShaderPass({ uniforms: { tDiffuse: { value: null } }, vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: 'uniform sampler2D tDiffuse; varying vec2 v; void main(){ vec3 c=texture2D(tDiffuse,v).rgb; vec2 p=v-.5; c*=1.-dot(p,p)*.85; float n=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453); gl_FragColor=vec4(c+(n-.5)*.012,1.); }' }));

  let mode = 'load', index = 0, level = TITLE, play = createPlay(TITLE), state = play.state, truth = null, seen = null, seconds = 0, quiet = 0, shard = false, before = null, reach = 0, t = 0, hintStage = 0, hintKey = '', winAt = 0, show = null, ratio = Math.min(devicePixelRatio, 2), height = 800, wasLit = {}, dirty = true;
  const setMode = m => { mode = m; document.body.dataset.mode = m; }, bands = () => level === TITLE ? RAINBOW : undefined;
  const best = i => save.levels[i], store = () => keep(save);

  // ---------- page ----------
  const say = (text, hold = 0) => { $('say').textContent = text; $('say').classList.toggle('on', !!text); clearTimeout(say.t); if (hold) say.t = setTimeout(() => $('say').classList.remove('on'), hold); };
  const gemOf = (m, label = true) => `<i class="medal ${m}"${label ? ` role="img" aria-label="${m === 'none' ? 'no medal yet' : m}"` : ''}></i>`;
  function paintLevels() {
    $('levels').innerHTML = LEVELS.map((l, i) => { const open = unlocked(save, i); return `<button data-level="${i}" ${open ? '' : 'disabled'}><b>${i + 1}</b><span>${open ? l.name : 'Locked'}</span>${gemOf(medal(l, best(i)))}</button>`; }).join('');
    const total = save.levels.reduce((n, b) => n + (b?.score || 0), 0), next = LEVELS.findIndex((l, i) => unlocked(save, i) && !best(i)?.done); $('total').hidden = !total; $('total').textContent = total ? `${total.toLocaleString('en')} points` : '';
    $('begin').textContent = !save.levels.length ? 'Begin' : next < 0 ? 'Play again' : `Continue with level ${next + 1}`; $('begin').dataset.level = Math.max(0, next);
  }
  function paintBar() {
    $('moves').textContent = play.moves; $('undo').disabled = !play.canUndo; $('reset').disabled = !play.canUndo;
    const i = pieces.selected, p = i >= 0 && level.pieces[i]; $('info').classList.toggle('on', !!p); if (p) { const [n, d] = about(p); $('iName').textContent = n; $('iText').textContent = d; $('left').hidden = $('right').hidden = !canTurn(p); $('slide').hidden = !canSlide(p); }
  }
  function paintGoals() { $('goals').innerHTML = level.pieces.filter(p => p.type === 'receiver').map(p => `<li class="${p.colour}${truth.lit[p.id] ? ' on' : ''}"><i></i>${p.colour === 'any' ? 'Any light' : p.colour[0].toUpperCase() + p.colour.slice(1)}<span class="sr">${truth.lit[p.id] ? ', lit' : ', dark'}</span></li>`).join(''); }

  // ---------- the board ----------
  /** Works out the light for the board as it stands. This alone decides what is lit and what is solved. */
  function judge() { state = play.state; truth = trace(level, state, bands()); dirty = true; if (level !== TITLE) paintGoals(); paintBar(); const n = Object.values(truth.lit).filter(Boolean).length; if (n > judge.most) { judge.most = n; quiet = 0; nudge(false); } }
  judge.most = 0;
  const nudge = on => $('stuck').classList.toggle('glow', on);
  function open(i) {
    index = i; level = LEVELS[i]; play = createPlay(level); fresh(); pieces.load(level, play.state); chamber.door(false); camera.home(); setMode('play'); history.replaceState(null, '', location.pathname + location.search);
    $('num').textContent = `Level ${i + 1}`; $('name').textContent = level.name; $('shard').classList.toggle('had', !!best(i)?.shard); say(level.line, 9000); audio.pick();
  }
  function fresh() { pieces.select(-1); pieces.ghost(null); seen = null; seconds = quiet = 0; shard = false; reach = 0; before = null; winAt = 0; judge.most = 0; wasLit = {}; hintStage = 0; hintKey = ''; show = null; $('shard').classList.remove('got'); $('help').hidden = true; nudge(false); judge(); }
  function title() { level = TITLE; play = createPlay(TITLE); fresh(); pieces.load(TITLE, play.state); chamber.door(false); camera.view({ az: innerWidth / innerHeight < 0.85 ? 0.5 : -0.2, el: 0.42, zoom: innerWidth / innerHeight < 0.85 ? 0.62 : 0.72, y: 0.9 }); paintLevels(); setMode('title'); say(''); }

  const game = {
    get playing() { return mode === 'play' && !winAt; }, get state() { return play.state; }, wake: () => audio.begin(),
    select(i) { if (pieces.selected === i) return; pieces.select(i); if (i >= 0) audio.pick(); paintBar(); },
    /** While a drag goes on the board follows the hand; it counts as a move only when released, and Escape puts it back. */
    grab() { before = { from: play.state, at: null }; },
    turnTo(i, a) { a = ((a % 24) + 24) % 24; if (a === (before?.at?.a ?? play.state[i].a)) return; if (before) before.at = { i, a }; audio.tick(); preview(); },
    slideTo(i, s) { if (s === (before?.at?.s ?? play.state[i].s)) return; const [x, z] = level.pieces[i].spots[s]; if (play.state.some((q, j) => j !== i && Math.hypot((level.pieces[j].spots ? level.pieces[j].spots[q.s][0] : level.pieces[j].x) - x, (level.pieces[j].spots ? level.pieces[j].spots[q.s][1] : level.pieces[j].z) - z) < 0.6)) return; before.at = { i, s }; audio.slide(); preview(); },
    release(yes) { const at = before?.at; before = null; if (yes && at) commit(at.i, at); else judge(); },
  };
  /** Shows a drag that has not been let go yet. */
  function preview() { state = play.state.map((q, j) => j === before.at.i ? { ...q, ...('a' in before.at ? { a: before.at.a } : { s: before.at.s }) } : q); dirty = true; }
  function commit(i, to) {
    const gates = truth.open.size; if (!play.change(i, to)) { judge(); return false; } judge(); if (truth.open.size > gates) audio.gate();
    if (pieces.hinted >= 0) { const m = nextStep(level, play.state); if (!m || keyOf(m) !== hintKey) { pieces.ghost(null); hintStage = 1; if (!truth.solved && !show) say('That is the one. The rest is still yours.', 3500); } }
    if (truth.solved && !show) { winAt = t + 0.9; pieces.select(-1); pieces.ghost(null); paintBar(); $('help').hidden = true; } return true;
  }
  const step = d => { const i = pieces.selected; if (!game.playing || i < 0 || !canTurn(level.pieces[i])) return; audio.tick(); commit(i, { a: (play.state[i].a + d + 24) % 24 }); };
  const next = d => { if (!game.playing) return; const can = level.pieces.map((p, i) => i).filter(i => canTurn(level.pieces[i]) || canSlide(level.pieces[i])), k = can.indexOf(pieces.selected); game.select(can[k < 0 ? (d > 0 ? 0 : can.length - 1) : (k + d + can.length) % can.length]); };
  const slideOn = () => { const i = pieces.selected; if (!game.playing || i < 0 || !canSlide(level.pieces[i])) return; const n = level.pieces[i].spots.length; for (let k = 1; k < n; k++) if (commit(i, { s: (play.state[i].s + k) % n })) { audio.slide(); return; } };

  // ---------- help ----------
  const keyOf = m => m.i + ('s' in m ? 's' : 'a' + ((m.a % (SAME[level.pieces[m.i].type] || 24)))), nameOf = i => about(level.pieces[i])[0].toLowerCase();
  /** Hints come in three sizes: what to aim for, which piece to change, and exactly where it goes. Then the next piece. */
  function hint() {
    $('help').hidden = true; if (!game.playing) return; audio.hint(); nudge(false); quiet = 0; if (hintStage === 0) { hintStage = 1; say(level.hint); paintHelp(); return; }
    const m = nextStep(level, play.state); if (!m) return; const k = keyOf(m); if (k !== hintKey) hintStage = 1; hintKey = k; hintStage = Math.min(3, hintStage + 1); game.select(m.i);
    if (hintStage === 2) { pieces.ghost({ i: m.i }); say(`Look at the ${nameOf(m.i)} with the blue glow. ${'s' in m ? 'It is on the wrong stand.' : 'It needs a different angle.'}`); }
    else { pieces.ghost(m, play.state); say('s' in m ? `Slide the ${nameOf(m.i)} to the stand with the blue outline.` : `Turn the ${nameOf(m.i)} until it matches the blue outline.`); } paintHelp();
  }
  function paintHelp() { const m = hintStage && level !== TITLE && nextStep(level, play.state), same = m && keyOf(m) === hintKey; $('hintNext').textContent = !hintStage ? 'First, a word about what to aim for.' : !same ? 'Next, which piece to change.' : hintStage === 2 ? 'Next, exactly where that piece goes.' : 'Shows the same outline again.'; }
  const help = () => { if (!game.playing) return; const h = $('help'); h.hidden = !h.hidden; paintHelp(); if (!h.hidden) $('hint').focus({ preventScroll: true }); };
  /** Plays the shortest solution from the start, one move at a time. */
  function solution() { $('help').hidden = true; if (!game.playing) return; play.reset(); pieces.ghost(null); pieces.select(-1); fresh(); show = { moves: solutionMoves(level), k: 0, wait: 1.4 }; setMode('show'); say(`The solution takes ${level.par} ${level.par === 1 ? 'move' : 'moves'}.`); }
  function runShow(dt) {
    show.wait -= dt; if (show.wait > 0) return; const m = show.moves[show.k];
    if (!m) { const old = best(index); save.levels[index] = { ...old, seen: true }; store(); show = null; finish(null); return; }
    if (pieces.selected !== m.i) { pieces.select(m.i); audio.pick(); say(`${show.k + 1} of ${show.moves.length}. ${'s' in m ? 'Slide' : 'Turn'} the ${nameOf(m.i)}.`); show.wait = 0.9; return; }
    commit(m.i, m); 's' in m ? audio.slide() : audio.tick(); show.k++; show.wait = show.k < show.moves.length ? 1.5 : 2.4; if (show.moves[show.k]?.i === m.i) say(`${show.k + 1} of ${show.moves.length}. ${'s' in show.moves[show.k] ? 'Slide' : 'Turn'} the ${nameOf(m.i)}.`);
  }
  const again = () => { const i = index; open(i); };

  // ---------- finishing ----------
  function finish(result) {
    const last = index === LEVELS.length - 1; pieces.select(-1); pieces.ghost(null); paintBar(); say(''); $('done').dataset.kind = result ? 'solved' : 'shown';
    if (result) {
      const s = score(level, result), was = medal(level, best(index)); save.levels[index] = merge(best(index), { ...result, score: s.total }); store(); const now = medal(level, save.levels[index]);
      $('dTitle').textContent = last ? 'The last door is open' : 'Solved'; $('dMedal').innerHTML = gemOf(now) + `<span>${now[0].toUpperCase() + now.slice(1)}${now !== was && was !== 'none' ? ', up from ' + was : ''}</span>`;
      $('dRows').innerHTML = s.rows.map(([n, v, ok]) => `<li class="${ok ? 'yes' : 'no'}"><span>${n}</span><b>${ok ? '+' + v.toLocaleString('en') : '0'}</b></li>`).join(''); $('dSum').innerHTML = `<b>${s.total.toLocaleString('en')}</b> points in ${result.moves} ${result.moves === 1 ? 'move' : 'moves'} and ${clock(result.seconds)}`;
      const b = save.levels[index]; $('dNote').textContent = now === 'platinum' ? 'Nothing left to find here.' : now === 'gold' ? `For platinum: ${[!b.shard && 'find the shard', b.time > level.time && 'beat ' + clock(level.time)].filter(Boolean).join(' and ')}. A separate go is fine.` : `For gold, solve it in ${level.par} ${level.par === 1 ? 'move' : 'moves'}.`; $('dAgain').textContent = 'Play again';
    } else { $('dTitle').textContent = 'That is the solution'; $('dMedal').innerHTML = $('dRows').innerHTML = $('dSum').innerHTML = ''; $('dNote').textContent = best(index)?.done ? 'Your medal for this level stays as it was.' : 'The next level is open. Solve this one yourself to earn its medal.'; $('dAgain').textContent = 'Try it yourself'; }
    $('dNext').hidden = last; if (last) $('dLevels').focus(); setMode('done'); setTimeout(() => (last ? $('dLevels') : $('dNext')).focus({ preventScroll: true }), 60);
  }

  // ---------- buttons and keys ----------
  const act = {
    undo() { if (!game.playing) return; const i = play.undo(); if (i === null) return; audio.back(); judge(); }, reset() { if (!game.playing || !play.canUndo) return; play.reset(); pieces.ghost(null); audio.back(); judge(); }, help, hint, solution, left: () => step(-1), right: () => step(1), slide: slideOn,
    pause() { if (mode === 'play') { input.cancel(); $('help').hidden = true; setMode('pause'); $('resume').focus({ preventScroll: true }); } else if (mode === 'pause') setMode('play'); }, title, again, next: () => index < LEVELS.length - 1 && open(index + 1), view: () => camera.home(),
    stop() { if (mode === 'show') again(); }, mute() { audio.mute(!audio.muted); save.muted = audio.muted; store(); paintMute(); },
  };
  const paintMute = () => document.querySelectorAll('[data-act=mute]').forEach(b => { b.textContent = audio.muted ? 'Sound is off' : 'Sound is on'; }); paintMute();
  document.addEventListener('click', e => { const b = e.target.closest('[data-act],[data-level]'); if (!b || b.disabled) return; audio.begin(); if (b.dataset.level) open(+b.dataset.level); else act[b.dataset.act](); });
  const input = createInput(canvas, { camera, pieces, game });
  addEventListener('keydown', e => {
    const k = e.key.toLowerCase(); if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); act.undo(); return; } if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (k === 'escape') { if (input.dragging) input.cancel(); else if (!$('help').hidden) $('help').hidden = true; else if (mode === 'show') act.stop(); else act.pause(); return; }
    if (k === 'm') return act.mute(); if (mode !== 'play' || input.dragging) return;
    const f = { arrowleft: () => step(-1), arrowright: () => step(1), arrowup: () => next(-1), arrowdown: () => next(1), s: slideOn, r: act.reset, u: act.undo, h: help, c: act.view }[k]; if (f) { e.preventDefault(); audio.begin(); f(); }
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden && mode === 'play' && !winAt) act.pause(); });

  // ---------- drawing ----------
  function size() { const w = innerWidth, h = innerHeight; renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); composer.setPixelRatio(ratio); composer.setSize(w, h); height = h * ratio / Math.tan(camera.cam.fov * Math.PI / 360) / 2; camera.size(w, h, w < 700 ? 118 : 84, w < 700 ? 190 : 118); if (mode === 'title') title(); }
  addEventListener('resize', size);
  let slow = 0;
  function advance(dt) {
    t += dt; if (mode === 'play' && !winAt) { seconds += dt; quiet += dt; if (quiet > STUCK) nudge(true); } if (show) runShow(dt); reach += dt * (level === TITLE ? 7 : 16); if (reach > 60) reach = 99; beams.shared.uReach.value = reach;
    const gliding = pieces.update(t, dt, state, seen?.lit || {}, seen?.open || new Set(), reach);
    if (gliding || dirty || !seen) {   // the light is worked out again only when something moved
      dirty = gliding; renderer.shadowMap.needsUpdate = true; seen = trace(level, pieces.drawn(state), bands()); beams.set(seen.beams, 1, level !== TITLE); beams.shared.uHot.value = level === TITLE ? 0.15 : 1;
      if (level !== TITLE) { for (const p of level.pieces) if (p.type === 'receiver') { const on = seen.lit[p.id]; if (!gliding && on !== !!wasLit[p.id]) { if (on) audio.lit(p.colour); else audio.dark(); wasLit[p.id] = on; } } if (seen.shard && !shard && mode === 'play') { shard = true; pieces.gotShard(); audio.shard(); $('shard').classList.add('got'); say('You found the shard.', 3000); } }
    }
    if (winAt && mode === 'play') { if (!winAt.rung && t > winAt - 0.5 && !chamber.opening) { chamber.opening = true; chamber.door(true); audio.win(); camera.view({ el: Math.min(camera.to.el, 0.6) }); } if (t > winAt + 1.3) { chamber.opening = false; finish({ moves: play.moves, seconds, shard }); winAt = 0; } }
    if (mode === 'title') camera.to.az = (innerWidth / innerHeight < 0.85 ? 0.5 : -0.2) + Math.sin(t * 0.13) * 0.16;
    $('clock').textContent = clock(seconds); chamber.mist(camera.update(dt)); chamber.update(t, dt, height); beams.update(t, height);
  }
  let last = 0;
  function frame(now) {
    const raw = (now - last) / 1000, dt = Math.min(0.05, raw); last = now; if (!api.hold) advance(dt); composer.render();
    if (raw < 0.2) { slow = slow * 0.96 + raw * 0.04; if (slow > 0.027 && t > 4 && ratio > 0.8) { ratio = Math.max(0.75, ratio * 0.8); slow = 0.016; const c = { ...camera.to }; size(); camera.view(c); } }
    if (debug && (frame.n = (frame.n || 0) + 1) % 15 === 0) $('debug').textContent = `rays ${truth.beams.length}  crossings ${truth.hits}  frame ${(slow * 1000).toFixed(1)} ms  scale ${ratio.toFixed(2)}\n` + level.pieces.map((p, i) => `${p.id} ${p.type} turn ${play.state[i].a} stand ${play.state[i].s}` + (truth.energy[p.id] ? `  got ${truth.energy[p.id].map(v => v.toFixed(2))} wants ${p.colour} ${truth.lit[p.id] ? 'LIT' : ''}` : '')).join('\n');
    requestAnimationFrame(frame);
  }
  const api = { hold: false, get mode() { return mode; }, get level() { return level; }, get index() { return index; }, get play() { return play; }, get truth() { return truth; }, get seconds() { return seconds; }, set quiet(v) { quiet = v; }, get winning() { return !!winAt; }, get slow() { return slow; }, LEVELS, act, open, commit, pieces, camera, save, renderer, advance, solutionMoves, nextStep };
  if (debug) { window.__prism = api; $('debug').hidden = false; }
  size(); title(); camera.snap(); start(TITLE); document.fonts?.ready.finally(() => { requestAnimationFrame(n => { last = n; frame(n); }); });
}
setTimeout(boot, 30);
