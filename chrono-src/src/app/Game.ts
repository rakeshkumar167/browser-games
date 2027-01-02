// Ties the simulation to what is seen and heard, and runs the order of play.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { AudioManager } from '../audio/AudioManager';
import type { Tune } from '../audio/Music';
import { levels } from '../levels';
import { DT } from '../sim/Mech';
import { EYE } from '../sim/Player';
import { Sim, type Input as Step, type SimEvent } from '../sim/Sim';
import type { LevelDef } from '../sim/types';
import { $, clock, UI, type Mode } from '../ui/UI';
import { Chronometer } from '../view/Chronometer';
import { Echoes } from '../view/Echoes';
import { Machines } from '../view/Machines';
import { AIR, loadMaterials, weather, type Materials } from '../view/Materials';
import { Renderer } from '../view/Renderer';
import { Scenery, veil } from '../view/Scenery';
import { Input, type Action } from './Input';
import { Save } from './Save';

const store = (): Storage | null => { try { return localStorage; } catch { return null; } };
interface Room { level: LevelDef; sim: Sim; group: THREE.Group; scenery: Scenery; machines: Machines; echoes: Echoes; on: { value: number }; fires: THREE.PointLight[] }

export class Game {
  readonly save = new Save(store()); readonly input: Input; readonly ui: UI; readonly audio = new AudioManager(); readonly renderer: Renderer; readonly scene = new THREE.Scene(); readonly camera = new THREE.PerspectiveCamera(70, 1, 0.05, 420);
  private tune: Tune = 'title'; room!: Room; loaded = false; /** inputs fed in by the browser tests, one for each step */ script: Step[] | null = null; frames = 0; slow = 0;
  private mats!: Materials; private explorer!: { scene: THREE.Group; animations: THREE.AnimationClip[] }; private plants: THREE.Mesh[] = []; private tool!: Chronometer; private readonly sun = new THREE.DirectionalLight(0xffffff, 4); private readonly fill = new THREE.HemisphereLight(0xffffff, 0x000000, 0.5); private readonly blue = new THREE.PointLight(0x6fbaff, 0, 16, 1.5); private readonly dust: THREE.Points;
  private yaw = 0; private pitch = 0; private acc = 0; private last = 0; private time = 0; private eyeY = EYE; private shake = 0; private snap: { from: THREE.Vector3; t: number } | null = null; private fade = { at: 0, to: 1, rate: 1.4 }; private dark = 0; private hints = 0; private from: Mode = 'title'; private nudged = false; private heard: Record<string, number> = {}; private done = 0; private pale = 0; private readonly was = new THREE.Vector3(); private index = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new Renderer(canvas); this.input = new Input(canvas); Object.assign(this.input.keys, this.save.settings.keys); this.ui = new UI(this.save, this.input); this.ui.onDo = a => this.act(a); this.ui.onPick = () => this.audio.ui(); this.ui.onSettings = () => this.settings(true);
    this.input.onPause = () => { if (this.ui.mode === 'play') this.go('pause'); }; this.input.onAction = a => this.key(a); const S = this.sun; S.castShadow = true; S.shadow.camera.near = 1; S.shadow.camera.far = 110; S.shadow.bias = -0.0005; S.shadow.normalBias = 0.03; this.dust = this.motes(); this.scene.add(S, S.target, this.fill, this.blue, this.camera, this.dust);
    addEventListener('resize', () => this.renderer.resize(innerWidth, innerHeight)); document.addEventListener('visibilitychange', () => { this.audio.sleep(document.hidden); if (document.hidden && this.ui.mode === 'play' && !this.script) this.go('pause'); });
    if (!/\/chrono\/(index\.html)?$/.test(location.pathname)) $('arcade').hidden = true; for (const e of ['pointerdown', 'keydown']) addEventListener(e, () => this.audio.start(), { capture: true });
  }
  async load(): Promise<void> {
    let n = 0; const all = 16, step = () => { $('bar').firstElementChild!.setAttribute('style', `width:${Math.round((++n / all) * 100)}%`); }; const L = new GLTFLoader(), model = async (f: string) => { const g = await L.loadAsync(`./models/${f}.glb`); step(); return g; };
    const [mats, who, plants] = await Promise.all([loadMaterials(Math.min(8, this.renderer.gl.capabilities.getMaxAnisotropy()), step), model('explorer'), model('plants')]); this.mats = mats; this.explorer = who;
    plants.scene.updateMatrixWorld(true); const seen = new Set<THREE.Material>(); plants.scene.traverse(o => { const m = o as THREE.Mesh; if (!m.isMesh) return; m.geometry = m.geometry.clone().applyMatrix4(new THREE.Matrix4().extractRotation(m.matrixWorld).scale(new THREE.Vector3().setFromMatrixScale(m.matrixWorld))); const t = m.material as THREE.MeshStandardMaterial; if (!seen.has(t)) { seen.add(t); t.transparent = false; t.alphaTest = 0.4; t.side = THREE.DoubleSide; t.depthWrite = true; weather(t); } this.plants.push(m); });
    const pm = new THREE.PMREMGenerator(this.renderer.gl); this.scene.environment = pm.fromEquirectangular(mats.sky).texture; pm.dispose(); this.tool = new Chronometer(mats); this.camera.add(this.tool.group); this.settings(false); this.renderer.resize(innerWidth, innerHeight);
    this.enter(levels.length - 1); this.loaded = true; this.go('title'); this.last = performance.now(); requestAnimationFrame(t => this.frame(t));
  }
  private settings(write: boolean): void { const s = this.save.settings; if (write) this.save.write(); this.input.sensitivity = s.sensitivity; this.input.invert = s.invert; this.audio.sound = s.sound; this.audio.music = s.music; this.audio.levels(); const R = this.renderer, changed = R.quality !== s.quality; R.quality = s.quality; R.ease = 1; const z = s.quality === 'high' ? 2048 : 1024; if (this.sun.shadow.mapSize.x !== z) { this.sun.shadow.mapSize.set(z, z); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; } R.resize(innerWidth, innerHeight); if (changed && this.room) this.build(this.room.sim); }

  // --- rooms ---
  enter(i: number): void { this.index = i; this.build(new Sim(levels[i])); this.fresh(); }
  private fresh(): void { const p = this.room.sim.player; this.yaw = p.yaw; this.pitch = 0; this.acc = 0; this.hints = 0; this.nudged = false; this.done = 0; this.snap = null; this.eyeY = p.y; this.was.set(p.x, p.y, p.z); this.heard = {}; this.fade = { at: 0, to: 1, rate: 1.3 }; this.audio.quiet(); this.ui.clear(); this.input.clear(); this.audio.ambience(this.room.level.mood.sound); }
  private build(sim: Sim): void {
    if (this.room) { this.scene.remove(this.room.group); this.room.group.traverse(o => { const m = o as THREE.Mesh; if (this.plants.some(p => p.geometry === m.geometry)) return; if (m.geometry && !(m as unknown as THREE.SkinnedMesh).isSkinnedMesh) m.geometry.dispose(); }); }
    const level = sim.level, m = level.mood, a = (m.sun[0] * Math.PI) / 180, e = (m.sun[1] * Math.PI) / 180, q = this.save.settings.quality, lit = new THREE.Color(m.sunCol); AIR.uSun.value.set(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)); AIR.uSunCol.value.copy(lit).multiplyScalar(0.16 * m.open + 0.02); AIR.uMist.value.set(m.mist); AIR.uMistY.value = m.mistY; AIR.uMistK.value = m.mistK;
    this.sun.color.copy(lit); this.sun.intensity = m.sunPow; this.fill.color.set(m.sky); this.fill.groundColor.set(m.ground); this.fill.intensity = m.fill; this.scene.environmentIntensity = 0.16 + m.fill * 0.5;
    const group = new THREE.Group(), scenery = new Scenery(level, this.mats, this.plants, q), machines = new Machines(sim, this.mats, q), echoes = new Echoes(this.explorer), on = { value: 0 }, f = level.exit.face, v = veil(f[3], f[4], on); v.position.set(f[0], f[1], f[2]); const cap = q === 'high' ? 5 : q === 'medium' ? 4 : 2, fires = scenery.fires.slice(0, cap).map(p => { const l = new THREE.PointLight(0xffae6b, 20, 17, 1.6); l.position.copy(p); return l; }), way = new THREE.PointLight(0x9fd0ff, 0, 12, 1.5); way.position.set(f[0], f[1], f[2] + 0.8); way.name = 'way'; group.add(scenery.group, machines.group, echoes.group, v, way, ...fires); this.scene.add(group); this.room = { level, sim, group, scenery, machines, echoes, on, fires };
  }
  private reset(): void { this.build(new Sim(this.room.level)); this.fresh(); }

  // --- order of play ---
  go(m: Mode): void {
    if (m === 'settings') this.from = this.ui.mode; const play = m === 'play'; this.input.on = play; if (!play) { this.input.free(); this.input.clear(); } this.audio.hush(!play); this.ui.show(m); if (play) this.input.lock();
    if (m === 'title' && this.room.level !== levels[levels.length - 1]) this.enter(levels.length - 1); if (m === 'title') this.ui.clear();
    if (m === 'title') this.tune = 'title'; else if (play || m === 'complete' || m === 'ended') this.tune = this.room.level.mood.sound; this.audio.play(this.tune, m === 'pause' || (m === 'settings' && this.from === 'pause') || m === 'complete'); // a menu over a room keeps the room's tune
  }
  private play(i: number): void { this.enter(i); this.go('play'); const l = levels[i]; this.ui.intro(l.name, l.line); }
  act(a: string): void {
    this.audio.ui(); switch (a) {
      case 'continue': this.play(this.save.next); break; case 'select': this.ui.picked = this.ui.mode === 'title' || this.ui.mode === 'ended' ? this.save.next : this.index; this.from = this.ui.mode; this.go('select'); break; case 'enter': if (this.save.open(this.ui.picked)) this.play(this.ui.picked); break;
      case 'resume': this.go('play'); break; case 'reset': this.reset(); this.go('play'); break; case 'settings': this.go('settings'); break; case 'credits': this.go('credits'); break; case 'back': this.go(this.from === 'pause' ? 'pause' : 'title'); break; case 'title': this.go('title'); break; case 'next': if (this.index + 1 < levels.length) this.play(this.index + 1); else this.go('ended');
    }
  }
  private key(a: Action): void {
    if (this.ui.mode !== 'play' || this.room.sim.complete) return; if (a === 'reset') { this.reset(); this.ui.say('The room is as it was.', 2000); } else if (a === 'hint') { this.hints = Math.min(3, this.hints + 1); this.ui.hint(this.hints, this.room.level.hints[this.hints - 1]); this.audio.ui(); }
  }
  private finish(): void {
    const s = this.room.sim, l = s.level, last = this.index === levels.length - 1, first = !this.save.done[l.id]; this.save.finish(l.id, { time: s.time, falls: s.falls, hints: this.hints }); if (last && first) { $('eLine').textContent = `Eight rooms, ${clock(levels.reduce((t, q) => t + (this.save.done[q.id]?.time ?? 0), 0))} in all.`; this.go('ended'); return; }
    $('cName').textContent = l.name; $('cLine').textContent = `Solved in ${clock(s.time)}${s.falls ? `, with ${s.falls} ${s.falls === 1 ? 'fall' : 'falls'}` : ''}.`; $('btnNext').textContent = last ? 'The end' : 'Next room'; this.go('complete');
  }

  private hear(e: SimEvent): void {
    const s = this.room.sim, A = this.audio, p = new THREE.Vector3(...e.at), calm = this.save.settings.calm, L = this.renderer.lens, C = (t: string) => this.ui.caption(t);
    switch (e.kind) {
      case 'step': A.step(!!e.id); break; case 'land': A.land(e.k); this.shake = Math.max(this.shake, 0.15); break; case 'fall': A.fall(); this.fade.at = 0; this.eyeY = s.player.y; this.yaw = s.player.yaw; this.pitch = 0; break;
      case 'freeze': A.freeze(p); L.uFlash.value = 0.32; this.tool.hit(); this.blue.position.copy(p); this.pale = 1; C('A low pulse'); break; case 'thaw': A.thaw(p); this.tool.hit(0.4); C('Time lets go'); break; case 'rewind': A.rewind(); this.tool.hit(0.7); C('A reversed mechanical swell'); break; case 'rewindEnd': A.rewindEnd(); break; case 'nothing': A.nothing(); this.ui.say(e.id === 'freeze' ? 'Point at something that moves.' : s.target ? 'It has no past left to go back to.' : 'Point at something that remembers.', 1800); break;
      case 'record': A.record(); this.tool.hit(0.6); C('Two rising notes'); break; case 'cancel': A.release(); break; case 'echo': A.echo(); this.snap = calm ? null : { from: this.camera.position.clone(), t: 0 }; this.yaw = s.player.yaw; this.pitch = s.player.pitch * 0; this.eyeY = s.player.y; L.uFlash.value = 0.5; this.tool.hit(); C('A rush of air, then a chord'); break; case 'replay': A.echo(); break; case 'release': A.release(); break;
      case 'plateOn': A.plate(p, true, !!e.echo); C(e.echo ? 'A layered chime' : 'A plate sinks'); break; case 'plateOff': A.plate(p, false, false); break; case 'lever': A.lever(p); C('A ratchet, then a heavy catch'); break; case 'refuse': A.refuse(p); if (e.text) this.ui.say(e.text); break;
      case 'unlock': if (e.id === 'lock') { A.paradox(); this.shake = 0.6; L.uFlash.value = 0.8; C('The great clock strikes'); } else A.unlock(p); if (s.mech('door')) { A.door(p); C('A wheel turns, bolts draw, stone grinds'); } break; case 'cue': break; case 'say': this.ui.say(e.text!); break; case 'complete': A.through(); this.done = 0.001;
    }
  }
  /** Sounds that follow the state of the mechanisms. */
  private listen(): void {
    const s = this.room.sim, A = this.audio, h = this.heard, v = new THREE.Vector3(), at = (i: { x: number; y: number; z: number }) => v.set(i.x, i.y, i.z).clone();
    for (const m of s.mechs) { const d = m.def, q = m.state; if (d.look === 'dropper' && d.temporal !== 'none') { const k = q[1] === 0 ? 0 : 1, id = d.id; if (h[id] !== undefined && h[id] !== k && !m.rewinding) { const p = at(m.parts[0]); if (k) A.crack(p, 0.8); else { A.clack(p, 0.9); if (Math.hypot(p.x - s.player.x, p.z - s.player.z) < 9) this.shake = Math.max(this.shake, 0.12); } } h[id] = k; }
      if (['stairs', 'stones', 'channel'].includes(d.look)) { const n = q.filter((y, i) => i % 3 === 1 && y < -0.02).length, o = h[d.id]; if (o !== undefined && n !== o) { const p = at(m.parts[Math.min(m.parts.length - 1, n)]); if (n > o) A.crack(p); else A.clack(p, 0.4); } h[d.id] = n; }
      if (d.look === 'vine') { const n = q.filter((g, i) => i && g > 0.5).length, o = h[d.id]; if (o !== undefined && n !== o) A.creak(at(m.parts[Math.min(n, m.parts.length - 1)])); h[d.id] = n; } if (d.look === 'hand') { const n = Math.floor(q[0]); if (h[d.id] !== undefined && h[d.id] !== n) A.clack(at(m.parts[0]), 0.35); h[d.id] = n; }
      if (d.look === 'portcullis') { const k = Math.sign(q[0] - (h[d.id] ?? 0)); A.loop(d.id, k ? 1 : 0, { f: 700, q: 1.2, beat: 13, a: 0.16 }, at(m.parts[0])); h[d.id] = q[0]; } if (d.look === 'gears') A.loop('gears', m.frozen && !m.rewinding ? 0 : 1, { f: 240, low: true, beat: 2.4, a: 0.5 }, new THREE.Vector3(-1, 7, -11)); if (d.look === 'wheel') A.loop('wheel', m.frozen && !m.rewinding ? 0 : 1, { f: 150, low: true, beat: 3, a: 0.7 }, new THREE.Vector3(0, -3, -22)); }
    if (s.mech('flow')) { const f = s.state('flow'); A.loop('source', 1, { f: 1500, q: 0.4, a: 0.1 }, new THREE.Vector3(-7, 1, -4)); A.loop('pour', f[1] > 0.95 ? 1 : 0, { f: 900, q: 0.4, a: 0.16 }, new THREE.Vector3(3, 1, -2)); } A.loop('back', s.mechs.some(m => m.rewinding) ? 1 : 0, { f: 620, q: 2.4, beat: 9, a: 0.16 });
  }

  // --- each frame ---
  private frame(t: number): void {
    requestAnimationFrame(q => this.frame(q)); const raw = (t - this.last) / 1000, dt = Math.min(0.1, Math.max(0, raw)); this.last = t; this.tick(dt); this.frames++;
    // a machine that cannot keep up gets a smaller picture, never a slower game
    if (this.ui.mode === 'play' && !document.hidden) { this.slow += ((raw > 0.021 ? 1 : 0) - this.slow) * 0.02; if (this.slow > 0.6 && this.renderer.ease > 0.55) { this.renderer.ease *= 0.87; this.slow = 0; this.renderer.resize(innerWidth, innerHeight); } }
  }
  private tick(dt: number): void {
    const s = this.room.sim, calm = this.save.settings.calm, mode = this.ui.mode, live = mode === 'play' || mode === 'title'; this.time += dt; AIR.uTime.value = this.time; let turn: [number, number] = [0, 0]; if (mode === 'play') { turn = this.input.look(); this.yaw += turn[0]; this.pitch = Math.max(-1.5, Math.min(1.5, this.pitch + turn[1])); }
    if (live) { this.acc += dt; while (this.acc >= DT) { this.acc -= DT; const p = s.player; this.was.set(p.x, p.y, p.z); const scr = mode === 'play' ? this.script?.shift() : undefined; if (scr) { turn = [Math.atan2(Math.sin(scr.yaw - this.yaw), Math.cos(scr.yaw - this.yaw)), scr.pitch - this.pitch]; this.yaw = scr.yaw; this.pitch = scr.pitch; } s.step(scr ?? (mode === 'play' ? this.input.read(this.yaw, this.pitch) : { mx: 0, mz: 0, yaw: 0, pitch: 0, use: false, freeze: false, rewind: false, record: false, replay: false, release: false })); const ev = s.events; s.events = []; if (mode === 'play') for (const e of ev) this.hear(e); if (Math.hypot(p.x - this.was.x, p.y - this.was.y, p.z - this.was.z) > 1) this.was.set(p.x, p.y, p.z); } if (mode === 'play') { this.listen(); if (!this.nudged && !this.hints && s.time > 100) { this.nudged = true; this.ui.say('Press {hint} for a hint.'); } } }
    if (this.done) { this.done += dt; if (this.done > 1.5 && mode === 'play') this.finish(); }
    this.view(dt, turn, calm, mode); this.room.scenery.update(live ? dt : 0, this.time, s); this.room.machines.update(dt, this.time, this.acc / DT); this.room.echoes.update(dt, s, this.acc / DT); this.tool.update(dt, this.time, s, turn, calm); this.light(dt, s); if (mode === 'play') { this.ui.hud(s); this.ui.mouse(!this.script && !document.pointerLockElement && s.time > 0.6); } this.renderer.render(this.scene, this.camera);
  }
  private view(dt: number, turn: [number, number], calm: boolean, mode: Mode): void {
    const s = this.room.sim, p = s.player, c = this.camera, k = this.acc / DT, L = this.renderer.lens; void turn; const play = mode !== 'title' && mode !== 'credits' && !(mode === 'settings' && this.from === 'title') && !(mode === 'select' && this.from !== 'pause' && this.from !== 'complete'); this.tool.group.visible = play && !this.done;
    if (!play) { const t = this.time * 0.045; c.position.set(-3.2 + Math.sin(t) * 1.6, 3.3 + Math.sin(t * 1.7) * 0.4, 8.6 + Math.cos(t) * 0.8); c.lookAt(-17.5 + Math.sin(t * 0.6) * 1.2, 8.6, -40); c.fov = 58; L.uFade.value = Math.min(1, L.uFade.value + dt); L.uTurn.value = 0; L.uDim.value = 0; return; }
    if (mode === 'complete' || mode === 'ended') { // the solved room, seen whole
      const q = s.level.start, f = s.level.exit.face, t = this.time * 0.1; c.position.set(q.at[0] + Math.sin(t) * 0.7, 3.1, q.at[2] + 0.4); c.lookAt(f[0] - 1.5, Math.max(f[1], 2.6) + (s.level.id === 'paradox' ? 5 : 0.6), f[2]); c.fov = 64; L.uTurn.value = L.uDim.value = 0; L.uFade.value = 1; L.uFlash.value *= Math.exp(-dt * 1.6); this.tool.group.visible = false; return;
    }
    c.fov = 70; const x = this.was.x + (p.x - this.was.x) * k, y = this.was.y + (p.y - this.was.y) * k, z = this.was.z + (p.z - this.was.z) * k; this.eyeY += (y - this.eyeY) * (p.grounded ? Math.min(1, dt * 16) : 1); if (Math.abs(this.eyeY - y) > 1) this.eyeY = y; const w = p.walked * 2.03, mv = calm ? 0 : Math.min(1, p.speed / 3); this.shake *= Math.exp(-dt * 4); const sh = calm ? 0 : this.shake;
    c.position.set(x + Math.cos(this.yaw) * Math.sin(w) * 0.022 * mv, this.eyeY + EYE - Math.abs(Math.cos(w)) * 0.034 * mv, z - Math.sin(this.yaw) * Math.sin(w) * 0.022 * mv); c.position.x += Math.sin(this.time * 47) * sh * 0.04; c.position.y += Math.sin(this.time * 59) * sh * 0.04; c.rotation.set(this.pitch, this.yaw, Math.sin(w) * 0.0022 * mv, 'YXZ');
    if (this.snap) { this.snap.t += dt / 0.5; if (this.snap.t >= 1) this.snap = null; else { const e = 1 - Math.pow(1 - this.snap.t, 3); c.position.lerpVectors(this.snap.from, c.position.clone(), e); } } if (this.done && !calm) c.position.addScaledVector(new THREE.Vector3(0, 0, -1).applyQuaternion(c.quaternion), Math.min(1, this.done) * 0.9);
    const back = s.mechs.some(m => m.rewinding); L.uTurn.value += ((calm ? 0 : back ? 0.10 : this.snap ? 0.45 : 0) - L.uTurn.value) * Math.min(1, dt * 7); L.uFlash.value = Math.max(this.done ? Math.min(2.6, this.done * 2) : 0, L.uFlash.value * Math.exp(-dt * 4.5)); this.fade.at += (this.fade.to - this.fade.at) * Math.min(1, dt * 4); L.uFade.value = this.fade.at; this.dark += ((mode === 'pause' || mode === 'settings' ? 0.6 : 0) - this.dark) * Math.min(1, dt * 7); L.uDim.value = this.dark;
    const f = new THREE.Vector3(0, 0, -1).applyQuaternion(c.quaternion); this.audio.listen(c.position, f, new THREE.Vector3(0, 1, 0));
  }
  private light(dt: number, s: Sim): void {
    const r = this.room, t = this.time, m = r.level.mood; r.fires.forEach((l, i) => { l.intensity = 17 * m.fire * (1 + Math.sin(t * 9 + i * 2) * 0.1 + Math.sin(t * 23 + i * 5) * 0.08); }); r.on.value += ((s.open ? 1 : 0) - r.on.value) * Math.min(1, dt * 1.5); (r.group.getObjectByName('way') as THREE.PointLight).intensity = r.on.value * 14;
    this.pale *= Math.exp(-dt * 2.2); const plate = s.plates.findIndex(p => p.down), e = s.echoes[s.echoes.length - 1], held = s.frozen ?? s.mechs.find(q => q.rewinding); const at = held ? s.centre(held) : plate >= 0 ? [s.level.plates![plate].x, 0.9, s.level.plates![plate].z] : e ? [e.at.x, e.at.y + 1.1, e.at.z] : null; if (at) this.blue.position.lerp(new THREE.Vector3(at[0], at[1] + (held ? 1.6 : 0), at[2] + (held ? 0.8 : 0)), Math.min(1, dt * 10)); this.blue.intensity += ((at ? 9 : 0) + this.pale * 26 - this.blue.intensity) * Math.min(1, dt * 9);
    if (r.level.past) { const k = Math.max(0, Math.min(1, r.level.past(s))), warm = new THREE.Color(m.sunCol).lerp(new THREE.Color(0xffe9b8), k * 0.7); this.sun.color.lerp(warm, Math.min(1, dt * 3)); this.sun.intensity += (m.sunPow * (1 + k * 0.5) - this.sun.intensity) * Math.min(1, dt * 3); AIR.uMistK.value += (m.mistK * (1 - k * 0.55) - AIR.uMistK.value) * Math.min(1, dt * 3); }
    const S = this.sun, R = 25, c = S.shadow.camera; if (c.right !== R) { c.left = c.bottom = -R; c.right = c.top = R; c.updateProjectionMatrix(); } const d = AIR.uSun.value, u = (2 * R) / S.shadow.mapSize.x, q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(d, new THREE.Vector3(), new THREE.Vector3(0, 1, 0))), a = this.camera.position.clone().addScaledVector(new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion), 11).applyQuaternion(q.clone().invert()); a.x = Math.round(a.x / u) * u; a.y = Math.round(a.y / u) * u; a.applyQuaternion(q); S.target.position.copy(a); S.position.copy(a).addScaledVector(d, 55);
  }
  /** Dust in the air round the eye. */
  private motes(): THREE.Points { const n = 420, p = new Float32Array(n * 3).map(() => Math.random()), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); const o = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: AIR, vertexShader: 'uniform float uTime; varying float vK; void main(){ vec3 B = vec3(18.,9.,18.); vec3 w = position*B + vec3(sin(uTime*.11+position.y*40.), uTime*.05, cos(uTime*.09+position.x*40.)); w = mod(w-cameraPosition+B*.5, B)-B*.5; vec4 e = viewMatrix*vec4(w+cameraPosition,1.); gl_Position = projectionMatrix*e; gl_PointSize = clamp(14./-e.z, 1., 4.); vK = smoothstep(.4,2.,-e.z)*smoothstep(9.,5.,length(w))*(.5+.5*sin(uTime*.7+position.z*50.)); }', fragmentShader: 'uniform vec3 uSunCol, uMist; varying float vK; void main(){ float d = length(gl_PointCoord-.5)*2.; gl_FragColor = vec4((uSunCol*2.+uMist*.9)*max(0.,1.-d)*vK*.5, 1.); }' })); o.frustumCulled = false; o.renderOrder = 7; return o; }
}
