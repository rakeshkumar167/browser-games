import * as THREE from 'three';
import { U, ORIGIN_STEP } from './lib.js';
import { terrainHeight, clamp } from './height.js';
import { createFlight, step as fly, autopilot, dodge, about } from './flight.js';
import { createTextures } from './textures.js';
import { createTerrain } from './terrain.js';
import { createWater } from './water.js';
import { createForest } from './forest.js';
import { createSky } from './sky.js';
import { createPost } from './post.js';
import { createDragon } from './dragon.js';
import { createEffects } from './effects.js';
import { createWildfire } from './wildfire.js';
import { createBirds } from './birds.js';
import { createHunt, tumble, TIERS } from './hunt.js';
import { createLife } from './life.js';
import { createStatus } from './status.js';
import { createRivals } from './rivals.js';
import { createMarks } from './marks.js';
import { createCamera, VIEWS } from './camera.js';
import { createAudio } from './audio.js';
import { createInput } from './input.js';
import { createPace } from './pace.js';

const $ = id => document.getElementById(id), params = new URLSearchParams(location.search), breathe = () => new Promise(r => setTimeout(r, 20));
const store = (k, v) => { try { if (v === undefined) return localStorage.getItem('emberwing-' + k); localStorage.setItem('emberwing-' + k, v); } catch { return null; } };
const fail = m => { $('load').hidden = false; $('loadText').textContent = m; $('bar').style.display = 'none'; };

async function boot() {
  const canvas = $('view'), renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' }), gl = renderer.getContext();
  if (!renderer.capabilities.isWebGL2 || !gl.getExtension('EXT_color_buffer_float') || !gl.getExtension('OES_texture_float_linear')) return fail('This flight needs WebGL 2 with floating-point textures. Please try a recent desktop browser.');
  renderer.autoClear = false; renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.toneMapping = THREE.NoToneMapping; renderer.info.autoReset = false; if (!params.has('debug')) renderer.debug.checkShaderErrors = false;
  const say = async (t, p) => { $('loadText').textContent = t; $('bar').style.setProperty('--p', p); await breathe(); };

  await say('Weathering the stone', .1); createTextures();
  await say('Lighting the sky', .35); const world = new THREE.Scene(), sky = createSky(renderer), post = createPost(renderer, sky);
  await say('Raising the mountains', .45); const terrain = createTerrain(renderer, world), water = createWater(world);
  await say('Planting the forests', .55); const forest = createForest(renderer, world);
  await say('Waking the dragon', .7); const dragon = createDragon(renderer), effects = createEffects(dragon.scene, world, dragon.hide.fire), eye = createCamera(), audio = createAudio(); dragon.wear(+(store('hide') || 0));
  await say('Calling the others', .82); const wildfire = createWildfire(dragon.scene, terrainHeight), birds = createBirds(world, terrainHeight), hunt = createHunt({ ground: terrainHeight }), rivals = createRivals(renderer, world, dragon, hunt), marks = createMarks($('marks'), hunt), life = createLife(), status = createStatus($, hunt, life);

  // --- start over a valley: water below, high ground around ---
  const climate = (x, z) => 1.35 * Math.sin(x / 21000 + 1.6 * Math.sin(z / 33000) + .35) * Math.cos(z / 26000 - .3);          // as in lib.js
  const findStart = () => { let best = [0, 0, 0], top = -1e9; for (let i = 0; i < 900; i++) { const x = (i * 7919 % 60) * 900 - 27000, z = (i * 104729 % 61) * 900 - 27000, h = terrainHeight(x, z); if (h > -4 || h < -40 || climate(x, z) > .1 || climate(x, z) < -.35) continue; let ring = 0; for (let a = 0; a < 8; a++) ring += Math.min(900, Math.max(0, terrainHeight(x + Math.cos(a * .785) * 1700, z + Math.sin(a * .785) * 1700))); if (ring > top) { top = ring; let hd = 0, low = 1e9; for (let a = 0; a < 16; a++) { let q = 0; for (const d of [500, 1100, 1900, 2800]) q += Math.max(0, terrainHeight(x + Math.sin(a * .3927) * d, z - Math.cos(a * .3927) * d)); if (q < low) { low = q; hd = a * .3927; } } best = [x, z, hd]; } } return best; };
  const [sx, sz, sh] = findStart(); let s = createFlight(sx, 130, sz, -sh);
  const origin = { x: 0, z: 0 }, ground = (x, z) => ground.last = terrainHeight(x, z); ground.last = 0;
  let day = params.has('day') ? +params.get('day') : .305, dayGoal = null, mode = 'title', auto = true, hud = true, invert = store('invert') === '1', best = +(store('best') || 0), frame = 0, scale = 1, cover = null, mistK = null, easy = store('easy') === '1', scorch = 0, fall = null, sting = 0;
  const idle = () => mode === 'title' || mode === 'over';
  const rebase = force => { const nx = Math.round(s.pos[0] / ORIGIN_STEP) * ORIGIN_STEP, nz = Math.round(s.pos[2] / ORIGIN_STEP) * ORIGIN_STEP; if (!force && Math.abs(s.pos[0] - origin.x) < ORIGIN_STEP * .75 && Math.abs(s.pos[2] - origin.z) < ORIGIN_STEP * .75) return null; const d = [nx - origin.x, nz - origin.z]; origin.x = nx; origin.z = nz; U.uOrigin.value.set(nx, nz); return d; };

  /** Puts the dragon in the air at a new place, keeping what this flight has already earned. */
  const place = (x, y, z, h) => { const o = s; s = createFlight(x, y, z, h); s.time = o.time; s.distance = o.distance; rebase(true); frame = 0; lastVP = null; eye.cut(); post.reset(); };
  /** The most open way to fly from a place, and a height that clears it. */
  const opening = (x, z) => { let hd = 0, low = 1e9, peak = 0; for (let a = 0; a < 16; a++) { let q = 0, m = 0; for (const d of [0, 200, 500, 900, 1500]) { const h = Math.max(0, terrainHeight(x + Math.sin(a * .3927) * d, z - Math.cos(a * .3927) * d)); q += h; if (d < 600) m = Math.max(m, h); } if (q < low) { low = q; hd = a * .3927; peak = m; } } return [peak + 130, hd]; };

  // --- two ways to fly: easy, where nobody attacks, and hunted. Each keeps its own best score ---
  const tops = { score: +(store('score') || 0), 'score-easy': +(store('score-easy') || 0) }, board = () => easy ? 'score-easy' : 'score';
  const choose = v => { easy = v; store('easy', v ? '1' : '0'); hunt.hostile = !v; document.body.classList.toggle('easy', v); document.querySelectorAll('#title [data-act]').forEach(b => b.classList.toggle('chosen', (b.dataset.act === 'easy') === v)); };
  const records = () => { $('record').textContent = [best > 1000 && `Longest flight ${(best / 1000).toFixed(1)} km`, tops.score > 0 && `Best score hunted ${tops.score.toLocaleString('en')}`, tops['score-easy'] > 0 && `Best score easy ${tops['score-easy'].toLocaleString('en')}`].filter(Boolean).join(', '); };
  function begin() { if (!idle() || fall) return; audio.start(); life.reset(); hunt.reset(); choose(easy); s.distance = 0; setMode('fly'); auto = false; eye.set(0); if (!hud) act.hud(); setTimeout(() => document.body.classList.add('learned'), 14000); }

  // --- commands ---
  const waiting = []; let newsT = 0; const news = t => { if (waiting.length < 3) waiting.push(t); if (!newsT) tell(); }, tell = () => { newsT = 0; if (!waiting.length) return; toast(waiting.shift()); newsT = setTimeout(tell, 1700); };      // news waits its turn, answers to keys do not
  let toastT = 0; const toast = t => { $('toast').textContent = t; $('toast').classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => $('toast').classList.remove('on'), 1500); };
  let drop = null; const setMode = m => { mode = m; document.body.dataset.mode = m; if (m !== 'fly') drop?.(); };      // a thumb still down when the game stops must not stay down
  /** Quick moves cost breath. They also take the reins back from the dragon. */
  const trick = f => { if (mode !== 'fly' || fall) return; auto = false; if (f()) audio.play('wing', { gain: 1.5, rate: .8 }); else if (!s.dash && !s.about) toast('Out of breath'); };
  const thumbs = matchMedia('(pointer: coarse)'); let gun = store('gun') !== '0'; $('tAuto').setAttribute('aria-pressed', gun);      // on phones the dragon fires by itself at whoever is in reach
  const act = {
    start() { if (mode === 'pause') act.pause(); else begin(); }, easy() { if (idle() && !fall) { choose(true); begin(); } }, hunted() { if (idle() && !fall) { choose(false); begin(); } },
    /** Back to the title, to choose the other way to fly. */
    end() { if (mode !== 'pause') return; if (fall) { fall = null; $('veil').classList.remove('on'); const [y, h] = opening(s.pos[0], s.pos[2]); place(s.pos[0], y, s.pos[2], -h); } waiting.length = 0; life.reset(); hunt.scatter(1e6); auto = true; document.body.classList.remove('film'); records(); setMode('title'); eye.set(1); eye.setShot(0); last = performance.now(); },
    pause() { if (mode === 'fly') setMode('pause'); else if (mode === 'pause') { setMode('fly'); last = performance.now(); } },
    view() { if (mode !== 'fly') return; eye.set((eye.view + 1) % VIEWS.length); toast(VIEWS[eye.view] + ' view'); document.body.classList.toggle('film', eye.view === 1); },
    time() { dayGoal = (dayGoal ?? day) + .085; toast('Time passes'); },
    hide() { const h = dragon.wear(dragon.hideIndex + 1); store('hide', dragon.hideIndex); toast(h.name); },
    roar() { if (idle()) return; dragon.roar(); audio.roar(); }, mute() { toast(audio.toggle() ? 'Sound off' : 'Sound on'); $('mute').textContent = audio.muted ? 'Sound off' : 'Sound on'; }, music() { toast(audio.toggleMusic() ? 'Music off' : 'Music on'); $('music').textContent = audio.quiet ? 'Music off' : 'Music on'; },
    left() { if (mode === 'title') choose(true); else trick(() => dodge(s, -1)); }, right() { if (mode === 'title') choose(false); else trick(() => dodge(s, 1)); }, about() { trick(() => about(s)); }, dodge() { trick(() => dodge(s, input.side)); },
    gun() { gun = !gun; store('gun', gun ? '1' : '0'); $('tAuto').setAttribute('aria-pressed', gun); toast(gun ? 'Auto fire on' : 'Auto fire off'); },
    hud() { hud = !hud; document.body.classList.toggle('bare', !hud); }, auto() { if (mode !== 'fly') return; auto = !auto; toast(auto ? 'The dragon flies itself' : 'You have the reins'); }, invert() { invert = !invert; store('invert', invert ? '1' : '0'); toast(invert ? 'Pitch inverted' : 'Pitch normal'); },
  };
  $('music').textContent = audio.quiet ? 'Music off' : 'Music on'; $('mute').textContent = audio.muted ? 'Sound off' : 'Sound on'; document.querySelectorAll('section [data-act]').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); act[b.dataset.act](); b.blur(); })); choose(easy);
  const input = createInput(canvas, a => act[a](), eye.orbit); drop = input.release; document.addEventListener('visibilitychange', () => { if (document.hidden && mode === 'fly' && !params.has('debug')) act.pause(); });

  // --- picture size: follows the frame rate so steering stays smooth ---
  const STEPS = [1, .86, .74, .62, .52, .44], fixed = params.get('scale'); const size = createPace(STEPS.length, fixed ? 0 : clamp(Math.round(+(store('size') ?? 1)) || 0, 0, STEPS.length - 1));      // starts at the size that suited this machine last time
  const resize = () => { const w = innerWidth, h = innerHeight, dpr = Math.min(devicePixelRatio || 1, 2), most = Math.min(w * dpr, w * h > 0 ? Math.sqrt(1920 * 1080 / (w * h)) * w : w); scale = fixed ? +fixed * w : most * STEPS[size.q]; const W = Math.max(320, Math.round(scale)), H = Math.max(200, Math.round(scale * h / w)); renderer.setPixelRatio(1); renderer.setSize(W, H, false); post.size(W, H, .3); lastVP = null; };
  let lastVP = null; const VP = new THREE.Matrix4(), inv = new THREE.Matrix4(), P0 = new THREE.Matrix4(), prevVP = new THREE.Matrix4(), dPrev = new THREE.Matrix4(), dLast = new THREE.Matrix4(), M = new THREE.Matrix4(), sunUv = new THREE.Vector2(), v3 = new THREE.Vector3();
  let resizeT = 0; addEventListener('resize', () => { clearTimeout(resizeT); resizeT = setTimeout(resize, 120); });
  const pace = ms => { if (!fixed && !document.hidden && size.frame(ms)) { store('size', size.q); resize(); } };

  // --- one picture ---
  const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = i / b | 0; } return r; };
  function picture(dt) {
    U.uTime.value = s.time % 3600; const moved = rebase(false); if (moved) { M.makeTranslation(moved[0], 0, moved[1]); if (lastVP) lastVP.multiply(M); dLast.premultiply(M.clone().invert()); }
    const cut = eye.update(s, origin, ground, dt, innerWidth / innerHeight, idle() ? 1.55 : 1), cam = eye.cam; U.uCam.value.copy(cam.position);
    terrain.refresh(cam.position, s.vel, origin, frame === 0); sky.setTime(day); if (frame % 4 === 0 || cut) sky.drawMap();
    const c = cover ?? .43 + .14 * Math.sin(s.time * .011 - .6) + .05 * Math.sin(s.time * .031); U.uCover.value = c; U.uCloudWind.value.set(s.time * 9, s.time * 4); sky.march.uniforms.uMist.value = mistK ?? .000045 + .00004 * Math.sin(s.time * .017 + .5);
    dragon.update(s, origin, 0, post.depth); effects.update(s, dragon, origin, cam, post.depth, dt, hunt.balls); wildfire.update(origin, post.depth, dt); birds.update(origin); rivals.update(origin, cam, dt); dragon.shadow();
    // unjittered matrices for history, a small shake for smoothing
    if (idle() && innerWidth > innerHeight) cam.projectionMatrix.elements[8] -= .36; P0.copy(cam.projectionMatrix); VP.multiplyMatrices(P0, cam.matrixWorldInverse); inv.copy(VP).invert(); marks.update(VP, origin, s, mode === 'fly' && eye.view !== 1 && hud); prevVP.copy(cut || !lastVP ? VP : lastVP); if (cut || !lastVP) { if (cut && frame > 2) post.reset(); dLast.copy(dragon.root.matrixWorld); }
    dPrev.copy(prevVP).multiply(dLast).multiply(M.copy(dragon.root.matrixWorld).invert()); terrain.select(cam, origin); forest.select(cam, origin);
    const j = frame % 16 + 1; cam.projectionMatrix.elements[8] += (halton(j, 2) - .5) * 2 / post.w; cam.projectionMatrix.elements[9] += (halton(j, 3) - .5) * 2 / post.h; cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    renderer.setRenderTarget(post.scene); renderer.clear(); renderer.render(world, cam);
    const cloud = sky.clouds(post.depth, inv, prevVP, frame);
    v3.copy(cam.position).addScaledVector(sky.sunReal, 1000).project(cam); const inView = cam.getWorldDirection(new THREE.Vector3()).dot(sky.sunReal) > 0 && Math.abs(v3.x) < 1 && Math.abs(v3.y) < 1; sunUv.set(v3.x * .5 + .5, v3.y * .5 + .5);
    post.run({ invVP: inv, prevVP, dragonPrev: dPrev, dragonDist: cam.position.distanceTo(dragon.root.position), frame, dt, blur: mode === 'pause' || cut ? 0 : .5, cloud, sunUv, sunSeen: inView ? 1 : 0, fade: 1, drawFront: t => { renderer.setRenderTarget(t); renderer.render(dragon.scene, cam); } });
    lastVP = (lastVP || new THREE.Matrix4()).copy(VP); dLast.copy(dragon.root.matrixWorld); frame++;
  }

  // --- time ---
  let last = performance.now(), pilotT = 0, pilot = { roll: 0, pitch: 0 }, hudT = 0, lit = false; const force = {};
  function advance(dt) {
    let i = input.read(invert); if (idle() || fall) i = { roll: 0, pitch: 0 }; if (auto && mode === 'fly' && i.any && (i.roll || i.pitch)) auto = false;
    if (auto || mode === 'over') { pilotT -= dt; if (pilotT <= 0) { pilotT = .15; pilot = autopilot(s, terrainHeight); } i = { ...i, roll: pilot.roll, pitch: pilot.pitch }; } i.hold = !auto && !idle() && !fall; Object.assign(i, force); const prey = mode === 'fly' && !fall && hunt.lock >= 0 ? hunt.rivals[hunt.lock] : null, near = !!prey && Math.hypot(prey.pos[0] - s.pos[0], prey.pos[1] - s.pos[1], prey.pos[2] - s.pos[2]) < 380; if (near !== lit) $('tFire').classList.toggle('lit', lit = near); if (near && gun && thumbs.matches) i.fire = true; if (fall) i.fire = false; i.gaze = mode === 'fly' && !fall ? hunt.bearing([dragon.mouth.x + origin.x, dragon.mouth.y, dragon.mouth.z + origin.z]) : null;      // the head follows whoever is being aimed at
    const n = Math.max(1, Math.ceil(dt * 120)), h = dt / n; for (let k = 0; k < n; k++) { if (fall && !fall.done) tumble(s, fall.spin, h); else fly(s, i, terrainHeight, h); dragon.step(s, i, h); } fate(dt); effects.step(s, dragon, origin, i, ground, dt); aftermath(i, dt);
    const night = sky.sunReal.y < -.05; if (dayGoal !== null) { day += (dayGoal - day) * (1 - Math.exp(-dt * 1.4)); if (dayGoal - day < .001) dayGoal = null; } else if (!params.has('day')) day += dt / (night ? 420 : 1100); if (day > 1 && dayGoal === null) day -= 1; return i;
  }
  // --- wounds, falling and new lives ---
  const NEXT = { 2: 'Two lives left', 1: 'Your last life' };
  function wounded(e) {
    const r = life.wound(e.bite), h = heard(e.at); effects.burst(e.at, .9, s.vel); audio.play('boom', { ...h, gain: 1, rate: 1.1 }); audio.fight(); if (r === 'none') return; sting = 1; const d = [e.from[0] - s.pos[0], e.from[2] - s.pos[2]]; status.wound(Math.atan2(d[0], -d[1]) - Math.atan2(s.vel[0], -s.vel[2]) - eye.orbit.yaw, e.bite);
    if (r === 'hurt') { if (Math.random() < .6) audio.play('cry', { gain: .7, k: 1.1 }); return; }
    hunt.truce(1e6); auto = false; dragon.roar(); audio.play('roar', { rate: .72 }); effects.burst(s.pos, 2.2, s.vel); fall = { t: 0, spin: [.5, -.4, Math.random() < .5 ? 2 : -2], done: false, wait: 0 };
  }
  /** While falling: burn down to the ground, go dark, then wake in the next life or at the end of the story. */
  function fate(dt) {
    life.step(idle() || fall ? 0 : dt); sting = Math.max(0, sting - dt * 2); const worn = 1 - life.health / 100; dragon.own.uHurt.value = sting; dragon.own.uChar.value = fall ? Math.min(1, .3 + fall.t * .22) : Math.max(0, worn - .5) * .22;
    if (!fall) { if (!idle() && life.health < 35) effects.trail(s.pos, s.vel, .9, dt, 12 * (1 - life.health / 50), .85); return; }
    fall.t += dt; if (!fall.done) {
      effects.trail(s.pos, s.vel, 2.4, dt, 34, .5); const g = Math.max(0, terrainHeight(s.pos[0], s.pos[2])), down = s.pos[1] < g + 2; s.clearance = s.pos[1] - g; if (!down && fall.t < 5.5) return;
      fall.done = true; s.vel = s.vel.map(x => x * .1); if (down) { s.pos[1] = g + 2; const at = [s.pos[0], g, s.pos[2]]; if (g > 0) { effects.burst(at, 2.6); wildfire.blaze(at[0], at[2], 22); } else effects.splash(at, 2.6); audio.play(g > 0 ? 'boom' : 'splash', { far: 20, gain: 1.4, rate: .75 }); } $('fate').textContent = NEXT[life.lives] || ''; $('veil').classList.add('on'); return;
    }
    fall.wait += dt; if (fall.wait < 1.9) return; fall = null; $('veil').classList.remove('on'); const [y, h] = opening(s.pos[0], s.pos[2]);
    if (life.state === 'lost') { const km = (s.distance / 1000).toFixed(1); $('tale').textContent = `${hunt.score.toLocaleString('en')} points${hunt.score > 0 && hunt.score >= tops[board()] ? ', your best yet' : `. Your best is ${tops[board()].toLocaleString('en')}`}\n${hunt.downed === 1 ? '1 dragon' : hunt.downed + ' dragons'} beaten, threat level ${hunt.level}, ${km} km flown`; life.reset(); hunt.scatter(1e6); setMode('over'); audio.fanfare(1); place(s.pos[0], y, s.pos[2], -h); eye.set(1); eye.setShot(0); return; }
    life.rise(); hunt.scatter(9); place(s.pos[0], y, s.pos[2], -h); eye.set(eye.view);
  }
  // --- what fire does to the world ---
  /** Where a sound at p comes from, as the camera hears it. */
  const ear = new THREE.Vector3(), heard = p => { const c = eye.cam; ear.set(p[0] - origin.x - c.position.x, p[1] - c.position.y, p[2] - origin.z - c.position.z); const far = ear.length(); return { far, pan: far > 1 ? ear.applyQuaternion(c.quaternion.clone().invert()).x / far : 0 }; };
  const feather = b => { effects.burst(b.p, .22, b.v); audio.play('puff', heard(b.p)); };
  /** Things that sound by themselves: rivals' wings and calls, gulls, burning forest. */
  let burnT = 0, gullT = 4; const beats = [], calls = [6, 9, 12, 15, 18];
  function ambience(dt) {
    let near = 1e9, hunter = 1e9; for (const r of hunt.rivals) { if (r.state !== 'alive') { beats[r.i] = 9; continue; } const h = heard(r.pos), ph = r.s.flapPhase; near = Math.min(near, h.far); if (r.hunting) hunter = Math.min(hunter, h.far); if (beats[r.i] > 5 && ph < 1 && beats[r.i] < 7 && h.far < 160 && r.s.flapAmp > .1) audio.play('wing', { ...h, rate: 1 / Math.sqrt(r.k), gain: Math.min(1.2, .5 + r.k * .5) }); beats[r.i] = ph; if ((calls[r.i] -= dt) < 0) { calls[r.i] = 9 + Math.random() * 14; if (h.far < 420) audio.play('cry', { ...h, k: r.k, gain: .6 }); } }
    if ((gullT -= dt) < 0) { gullT = 2.5 + Math.random() * 6; const f = birds.flocks.find(f => f.kind === 0 && Math.hypot(f.x - s.pos[0], f.z - s.pos[2]) < 330); if (f) audio.play('gull', { ...heard([f.x, f.y, f.z]), gain: .5 }); }
    if ((burnT -= dt) < 0) { burnT = .2; const f = wildfire.heard([origin.x + eye.cam.position.x, 0, origin.z + eye.cam.position.z]); audio.fires(f.level, heard([f.x, s.pos[1], f.z]).pan); } audio.mood({ near, hunter, lock: hunt.lock >= 0, rush: s.speed > 72 ? 1 : 0, dt });
  }
  function aftermath(i, dt) {
    const from = [dragon.mouth.x + origin.x, dragon.mouth.y, dragon.mouth.z + origin.z], aim = dragon.aim.toArray(), look = { from, aim, ahead: s.vel.map(x => x / (s.speed || 1)) }, breath = !idle() && !fall && i.fire && dragon.glow > .25 ? look : null;
    birds.step(dt, s, b => { if (terrainHeight(b.p[0], b.p[2]) < 0) effects.splash(b.p, .25); }); for (const b of birds.birds) if (b.state === 'burn') effects.trail(b.p, b.v, .4, dt, 26, .4);
    if (breath) {      // the breath itself reaches about 60 m
      for (const [a, b, r] of [[4, 22, 3.5], [22, 60, 7]]) birds.burn(from.map((x, k) => x + aim[k] * a), from.map((x, k) => x + aim[k] * b), r).forEach(feather);
      scorch -= dt; if (scorch <= 0) { scorch = .12; for (let d = 6; d < 62; d += 8) { const x = from[0] + aim[0] * d, z = from[2] + aim[2] * d, h = terrainHeight(x, z); if (from[1] + aim[1] * d < Math.max(h, 0) + 2) { h > 0 ? wildfire.blaze(x, z, 8) : effects.splash([x, 0, z], .4); if (h <= 0 && Math.random() < .3) audio.play('splash', { ...heard([x, 0, z]), gain: .5, rate: 1.2 }); break; } } }
    }
    if (idle()) { audio.mood({ near: 1e9, lock: false, dt }); audio.fires(0, 0); return; } s.look = fall ? null : look; ambience(dt);
    for (const e of hunt.step(dt, s, breath, (a, b, r) => { const q = birds.burn(a, b, r); q.forEach(feather); return false; })) {
      const h = e.at ? heard(e.at) : { far: 0, pan: 0 };
      if (e.type === 'spawn') rivals.dress(e.rival); else if (e.type === 'shoot') audio.play('shoot', { far: 8 });
      else if (e.type === 'hunted') { news(`A ${TIERS[e.rival.tier].name} is hunting you`.replace('A E', 'An E')); audio.play('cry', { ...heard(e.rival.pos), k: e.rival.k, gain: 1.2 }); }
      else if (e.type === 'warn') audio.play('cry', { ...heard(e.rival.pos), k: e.rival.k * 1.5, gain: .9 });
      else if (e.type === 'spit') { effects.burst(e.at, .3 * e.rival.k, e.rival.vel); audio.play('shoot', { ...h, k: e.rival.k * 1.3, gain: 2 }); audio.fight(); }
      else if (e.type === 'wound') { if (!fall) wounded(e); }
      else if (e.type === 'level') easy || news(`Threat ${e.level}: the hunt grows fiercer`);
      else if (e.type === 'burn') { effects.burst(e.at, 1.1); wildfire.blaze(e.at[0], e.at[2], 12); audio.play('boom', { ...h, gain: .75 }); }
      else if (e.type === 'splash') { effects.splash(e.at, 1.7); audio.play('splash', h); }
      else if (e.type === 'hit') { effects.burst(e.at, .8 + .3 * e.rival.k, e.rival.vel); audio.fight(); audio.play('boom', { ...h, gain: .7, rate: 1.2 }); if (Math.random() < .5) audio.play('cry', { ...h, k: e.rival.k, gain: .8 }); }
      else if (e.type === 'kill') { effects.burst(e.at, 1.3 + 1.2 * e.rival.k, e.rival.vel); audio.play('boom', { ...h, gain: 1.1, rate: 1 / Math.sqrt(.6 + .5 * e.rival.k) }); audio.play('cry', { ...h, k: e.rival.k, gain: 1.2 }); audio.fanfare(e.rival.tier); news(`${e.name} down, +${e.points}`); life.heal(TIERS[e.rival.tier].heal); if (hunt.score > tops[board()]) store(board(), tops[board()] = hunt.score); }
      else if (e.type === 'crash') { if (e.water) { effects.splash(e.at, 1.4 + 1.3 * e.k); audio.play('splash', { ...h, gain: 1.5, rate: .8 }); audio.play('boom', { ...h, gain: .5, rate: .7 }); } else { effects.burst(e.at, 1.4 + 1.5 * e.k); wildfire.blaze(e.at[0], e.at[2], 10 + 10 * e.k); audio.play('boom', { ...h, gain: 1.3, rate: .75 }); } }
    }
    for (const b of hunt.balls) effects.trail(b.p, b.v, 1, dt, 55, .16); for (const r of hunt.rivals) if (r.state === 'falling') effects.trail(r.pos, r.vel, 1.2 + 1.6 * r.k, dt, 34, .5); else if (r.state === 'alive' && r.charge > 0) effects.trail(r.pos, r.vel, .5 * r.k, dt, 20, 0); else if (r.state === 'alive' && r.hp < 1.01 && r.tier) effects.trail(r.pos, r.vel, r.k, dt, 9, .9);
    wildfire.step(dt, s.pos);
  }
  // compass letters, laid out over two and a half turns so it never runs out
  for (let a = -360; a <= 720; a += 45) { const e = document.createElement('i'); e.textContent = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][((a % 360) + 360) % 360 / 45]; e.style.left = (a + 360) * 2 + 'px'; $('needle').append(e); }
  const num = (id, v) => { const e = $(id); if (e.textContent !== v) e.textContent = v; };
  function show(dt) { hudT -= dt; if (hudT > 0) return; hudT = .05; status.update(s, performance.now() / 1000); num('speed', Math.round(s.speed * 3.6)); num('alt', Math.round(Math.max(0, s.pos[1])).toLocaleString('en')); num('dist', (s.distance / 1000).toFixed(1)); num('score', hunt.score.toLocaleString('en')); num('downed', hunt.downed === 1 ? '1 dragon down' : `${hunt.downed} dragons down`); $('breath').style.transform = `scaleX(${s.stamina.toFixed(3)})`; const h = (Math.atan2(s.vel[0], -s.vel[2]) * 57.2958 + 360) % 360; $('needle').style.transform = `translateX(${(-h * 2).toFixed(1)}px)`; if (mode === 'fly' && s.distance > best + 100) { best = s.distance; store('best', best.toFixed(0)); } }
  function loop(now) {
    requestAnimationFrame(loop); const ms = now - last; last = now; if (hold) return; const dt = clamp(ms / 1000, .001, .05); let i = {}; if (mode !== 'pause') i = advance(dt); audio.update(s, i, mode === 'pause'); renderer.info.reset(); picture(mode === 'pause' ? 0 : dt); show(dt); if (ms < 200 && mode !== 'pause') pace(ms);
  }
  let hold = false;
  await say('Taking wing', .92); resize(); rebase(true); eye.set(1); eye.setShot(0); rivals.warm(true); wildfire.warm(true); for (let i = 0; i < 60; i++) advance(1 / 60); effects.burst([s.pos[0], -400, s.pos[2]], .1); picture(1 / 60); rivals.warm(false); wildfire.warm(false); await breathe(); setMode('title'); $('load').classList.add('gone'); setTimeout(() => { $('load').hidden = true; }, 1400); records();
  if (params.has('debug')) window.__ew = { THREE, U, renderer, terrain, forest, water, sky, post, dragon, eye, act, force, audio, life, get fall() { return fall; }, set easy(v) { choose(v); }, hunt, rivals, birds, wildfire, effects, origin, get s() { return s; }, get mode() { return mode; }, get q() { return size.q; }, get frame() { return frame; }, set day(v) { day = v; dayGoal = null; }, get day() { return day; }, set cover(v) { cover = v; }, set mist(v) { mistK = v; }, set auto(v) { auto = v; }, set hold(v) { hold = v; last = performance.now(); }, advance, picture, terrainHeight, jump(x, y, z, h = 0) { s = createFlight(x, y, z, h); s.time = 100; rebase(true); frame = 0; lastVP = null; eye.cut(); post.reset(); } };
  requestAnimationFrame(t => { last = t; loop(t); });
}
boot().catch(e => { console.error(e); fail('The dragon could not take off: ' + e.message); });
