import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { AudioManager } from '../audio/AudioManager';
import { LEVELS } from '../levels/temple';
import type { LevelDef } from '../levels/types';
import { loadPhysics, STEP } from '../physics/PhysicsWorld';
import { Sim, type SimEvent } from '../physics/Sim';
import { PlayerAnimation } from '../player/PlayerAnimation';
import { noInput } from '../player/PlayerController';
import { DEFAULT_KEYS, PlayerInput } from '../player/PlayerInput';
import { score } from '../puzzles/Score';
import { CameraController } from '../rendering/CameraController';
import { Effects } from '../rendering/Effects';
import { LevelView, type Plants } from '../rendering/LevelView';
import { AIR, loadMaterials, weather, type Materials } from '../rendering/Materials';
import { Renderer } from '../rendering/Renderer';
import { Vista } from '../rendering/Vista';
import { SaveManager } from '../save/SaveManager';
import { $, UI, type Mode } from '../ui/UI';

interface Stage { index: number; level: LevelDef; sim: Sim; view: LevelView; vista: Vista; fx: Effects }

export class Game {
  readonly input: PlayerInput; readonly ui: UI; readonly save: SaveManager; readonly audio = new AudioManager(); readonly renderer: Renderer; readonly cam = new CameraController();
  stage!: Stage; hero!: PlayerAnimation; readonly scene = new THREE.Scene(); readonly frames: number[] = []; loadMs = 0;
  /** tests can hold the clock and step the game themselves */
  manual = false;
  private mats!: Materials; private plants!: Plants; private readonly sun = new THREE.DirectionalLight(0xffd7a0, 5.4); private readonly fill = new THREE.HemisphereLight(0xa9c4ea, 0x6b5a48, 0.5);
  private time = 0; private acc = 0; private last = 0; private readonly was = new THREE.Vector3(); private readonly pos = new THREE.Vector3(); private back: Mode = 'title'; private film = 0; private flash = 0; private ripple = 0; private fade = 1; private fadeTo = 1; private doneT = 0; private busy = false; private readonly log: string[] = [];

  constructor(canvas: HTMLCanvasElement) {
    let store: Storage | null = null; try { store = localStorage; } catch { /* blocked: play without saving */ }
    this.save = new SaveManager(store); this.input = new PlayerInput(canvas); this.ui = new UI(this.input); Object.assign(this.input.keys, DEFAULT_KEYS, this.save.data.settings.keys); this.renderer = new Renderer(canvas);
    const S = this.sun; S.castShadow = true; S.shadow.camera.near = 1; S.shadow.camera.far = 130; S.shadow.bias = -0.0004; S.shadow.normalBias = 0.035; this.scene.add(S, S.target, this.fill, this.cam.camera);
    this.input.onPause = () => this.pause(); this.input.onDebug = () => { $('debug').hidden = !$('debug').hidden; }; this.input.onScroll = d => { this.cam.distance = Math.max(2, Math.min(8, this.cam.distance * (d > 0 ? 1.1 : 0.9))); };
    addEventListener('resize', () => this.apply()); document.addEventListener('visibilitychange', () => { if (document.hidden && this.ui.mode === 'play') this.pause(); }); document.addEventListener('click', e => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-do]'); if (b) { this.audio.start(); this.audio.ui(); this.act(b.dataset.do!); } });
  }

  async load(): Promise<void> {
    const t0 = performance.now(); let n = 0; const all = 18, tick = () => this.ui.progress(Math.min(1, ++n / all)); this.settings();
    const L = new GLTFLoader(), aniso = Math.min(8, this.renderer.gl.capabilities.getMaxAnisotropy());
    const [mats, hero, plants] = await Promise.all([loadMaterials(aniso, tick), L.loadAsync('./models/explorer.glb').then(g => (tick(), g)), L.loadAsync('./models/plants.glb').then(g => (tick(), g)), loadPhysics().then(tick), document.fonts.load('500 40px Cinzel').then(tick, tick)]);
    this.mats = mats; const pm = new THREE.PMREMGenerator(this.renderer.gl); this.scene.environment = pm.fromEquirectangular(mats.sky).texture; pm.dispose();
    const list = (k: string) => { const out: THREE.Mesh[] = []; plants.scene.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh && m.name.startsWith(k)) out.push(m); }); return out; }; this.plants = { fern: list('fern'), shrub: list('shrub') };
    const seen = new Set<THREE.Material>(); for (const m of [...this.plants.fern, ...this.plants.shrub]) { const t = m.material as THREE.MeshStandardMaterial; if (seen.has(t)) continue; seen.add(t); t.alphaTest = 0.4; t.transparent = false; t.side = THREE.DoubleSide; t.color.multiplyScalar(0.8); weather(t, { sway: true }); }
    this.hero = new PlayerAnimation(hero); this.scene.add(this.hero.root); this.ui.progress(1, 'Setting the stones'); await rest(); this.open(0); this.titleShot(); await this.renderer.gl.compileAsync(this.scene, this.cam.camera);
    this.loadMs = performance.now() - t0; this.toTitle(); this.last = performance.now(); requestAnimationFrame(t => this.frame(t));
  }
  private settings(): void { const s = this.save.data.settings; if (this.renderer.quality !== s.quality || this.renderer.scale !== s.scale) this.renderer.ease = 1; this.renderer.quality = s.quality; this.renderer.scale = s.scale; this.audio.sound = s.sound; this.audio.music = s.music; this.audio.levels(); this.input.sensitivity = s.sensitivity; this.input.invert = s.invert; this.apply(); }
  private apply(): void { this.renderer.resize(innerWidth, innerHeight); const n = { low: 1024, medium: 2048, high: 4096 }[this.renderer.quality], m = this.sun.shadow; if (m.mapSize.x !== n) { m.mapSize.set(n, n); m.map?.dispose(); m.map = null; } }

  // --- chambers ---
  private open(i: number): void {
    if (this.stage) { const s = this.stage; this.scene.remove(s.view.group, s.vista.group, s.fx.group); s.view.dispose(); s.vista.dispose(); s.fx.dispose(); s.sim.dispose(); } this.audio.quiet();
    const level = LEVELS[i], sim = new Sim(level), q = this.save.data.settings.quality, vista = new Vista(level, this.mats, q), view = new LevelView(level, sim, this.mats, this.plants, q), fx = new Effects(q);
    this.stage = { index: i, level, sim, view, vista, fx }; this.scene.add(vista.group, view.group, fx.group); this.scene.environmentIntensity = level.indoor ? 0.95 : 0.95; this.fill.intensity = level.indoor ? 0.75 : 0.5; this.sun.color.set(level.sun[1] < 22 ? 0xffc786 : 0xffdcae);
    this.scene.environmentRotation.set(0, Math.atan2(AIR.uSun.value.z, AIR.uSun.value.x) - (0.61 - 0.5) * Math.PI * 2, 0);
    this.was.copy(sim.player.pos); this.pos.copy(sim.player.pos); this.acc = 0; this.cam.cut(); this.hero.cut(); this.film = 0; this.ui.film(false); this.doneT = 0; this.log.length = 0;
  }
  async play(i: number): Promise<void> {
    if (this.busy) return; this.busy = true; this.fadeTo = 0; await rest(260); this.open(i); this.cam.shake = 0; await this.renderer.gl.compileAsync(this.scene, this.cam.camera); this.busy = false; this.fadeTo = 1; this.ui.intro(LEVELS[i], i); this.ui.set('play'); this.input.clear(); this.input.on = true; this.input.lock(); this.audio.hush(false);
  }
  private titleShot(): void { const p = this.stage.sim.player; p.spawn(new THREE.Vector3(-0.6, 0.02, -4.9), 0, 'down'); for (let i = 0; i < 20; i++) this.stage.sim.step(noInput()); p.yaw = -0.05; p.facing = 0.08; this.was.copy(p.pos); this.pos.copy(p.pos); this.hero.cut(); }
  private toTitle(): void { this.input.on = false; this.input.release(); const b = this.save.data.best, next = LEVELS.findIndex(l => !b[l.id]); $('btnContinue').textContent = !Object.keys(b).length ? 'Begin' : next < 0 ? 'Play again' : `Continue: ${LEVELS[next].name}`; this.ui.set('title'); this.audio.hush(false); }
  pause(): void { const m = this.ui.mode; if (m === 'play' && !this.busy) { this.input.on = false; this.input.release(); this.input.clear(); this.audio.quiet(); this.audio.hush(true); this.ui.keyList(); this.ui.set('pause'); } else if (m === 'pause') this.act('resume'); else if (m === 'settings') this.act('back'); else if (m === 'select') this.act('title'); }
  act(what: string): void {
    const m = this.ui.mode, L = LEVELS;
    if (what === 'continue') { const i = L.findIndex(l => !this.save.data.best[l.id]); void this.play(Math.max(0, i)); } else if (what === 'select') { this.ui.chambers(L, this.save, i => { this.audio.start(); void this.play(i); }); this.ui.set('select'); } else if (what === 'settings') { this.back = m; this.ui.settings(this.save, () => { this.save.write(); this.settings(); }); this.ui.set('settings'); }
    else if (what === 'back') this.ui.set(this.back); else if (what === 'resume') { this.ui.set('play'); this.input.clear(); this.input.on = true; this.input.lock(); this.audio.hush(false); } else if (what === 'restart' || what === 'again') void this.play(this.stage.index); else if (what === 'next') { if (this.stage.index === 7) this.finish(); else void this.play(this.stage.index + 1); } else if (what === 'leave') { this.open(0); this.titleShot(); this.toTitle(); } else if (what === 'title') { if (this.stage.index !== 0 || this.stage.sim.run.time > 1) { this.open(0); this.titleShot(); } this.toTitle(); }
  }
  private finish(): void { this.save.data.ended = true; this.save.write(); const b = Object.values(this.save.data.best), sum = b.reduce((n, x) => n + x.score, 0); $('eSum').textContent = `${sum.toLocaleString('en')} points. ${b.filter(x => x.artefact).length} of 8 artefacts. ${b.filter(x => x.secret).length} of 6 secret ways.`; this.ui.set('ended'); }

  // --- what happened ---
  private on(e: SimEvent): void {
    const { sim, fx, level, view } = this.stage, A = this.audio, p = sim.player, where = (id: string) => { const s = sim.phys.structures.get(id); if (s) return s.blocks[0] ? sim.phys.place(id, s.blocks[0].p) : s.pos.clone(); const d = level.devices.find(x => x.id === id); return d && 'p' in d ? new THREE.Vector3(...d.p) : p.pos.clone(); };
    if (e.type !== 'cue') { this.log.push(`${sim.run.time.toFixed(1)} ${e.type}${'id' in e ? ` ${e.id}` : ''}`); if (this.log.length > 7) this.log.shift(); }
    switch (e.type) {
      case 'cue': { const f = p.feet(); if (e.cue === 'land') { A.land(e.speed); if (e.speed > 6) fx.dust(f, p.up, Math.min(18, e.speed), 0.9); this.cam.shake = Math.max(this.cam.shake, Math.max(0, e.speed - 9) / 9); } else if (e.cue === 'jump') { A.jump(); fx.dust(f, p.up, 4, 0.5, 0.22); } else if (e.cue === 'grab' || e.cue === 'climb') A.grab(); else if (e.cue === 'slide') { A.slide(); fx.dust(f, p.up, 10, 0.8); } break; }
      case 'turn': A.heave(e.id, where(e.id)); this.cam.shake = Math.max(this.cam.shake, 0.5); { const s = sim.phys.structures.get(e.id)!; for (const b of s.blocks.slice(0, 5)) fx.dust(sim.phys.place(e.id, b.p), p.up, 6, 2.2, 0.7); } break;
      case 'turned': A.settle(e.id, where(e.id)); this.cam.shake = Math.max(this.cam.shake, 1.1); { const s = sim.phys.structures.get(e.id)!; for (const b of s.blocks.slice(0, 6)) fx.dust(sim.phys.place(e.id, b.p), p.up, 8, 2.4, 0.6); } break;
      case 'jam': this.ui.toast('Something is in the way'); break;
      case 'move': A.heave(e.id, where(e.id)); break;
      case 'arrive': A.settle(e.id, where(e.id), false); if (e.id.startsWith('door') || e.id.startsWith('gate')) this.cam.shake = Math.max(this.cam.shake, 0.6); break;
      case 'on': if (e.kind === 'lens') { const l = level.devices.find(d => d.id === e.id); A.lens(where(e.id), l && 'order' in l && l.order ? l.order - 1 : 0); fx.spark(l && l.kind === 'lens' ? sim.phys.place(l.on, l.p) : where(e.id), 40, [0.5, 1.6, 3.4], 5); } else { A.click(where(e.id), true); if (e.kind === 'switch') { this.hero.play('use'); fx.spark(where(e.id).add(new THREE.Vector3(0, 1.6, 0)), 14, [2.6, 1.3, 0.4], 2.4); } } break;
      case 'off': if (e.kind !== 'lens') A.click(where(e.id), false); break;
      case 'wrong': A.wrong(); this.ui.toast('Out of order'); break;
      case 'pulse': A.pulse(); this.hero.play('pulse'); break;
      case 'bounce': A.bounce(e.at); fx.spark(e.at, 22, [2.4, 2.2, 1.6], 4); break;
      case 'fizz': A.fizz(e.at); fx.spark(e.at, 18, [0.6, 1.7, 3.4], 3.4); break;
      case 'gravity': A.gravity(); this.cam.release(sim); this.ripple = 1; for (let i = 0; i < 4; i++) fx.dust(p.pos.clone().add(new THREE.Vector3().randomDirection().multiplyScalar(2)), p.up, 5, 1.5, 0.3); break;
      case 'refused': A.refuse(); break;
      case 'artefact': A.artefact(); fx.spark(new THREE.Vector3(...level.artefact), 70, [0.7, 1.9, 3.6], 5); this.ui.toast('Artefact found'); break;
      case 'secret': A.secret(); this.ui.toast('A secret way'); break;
      case 'checkpoint': A.checkpoint(); break;
      case 'death': A.death(); this.fadeTo = 0; break;
      case 'respawn': this.fadeTo = 1; this.cam.cut(); this.hero.cut(); this.was.copy(p.pos); break;
      case 'break': A.shatter(); this.film = 5.2; this.ui.film(true); this.flash = 1; this.cam.shake = 5; for (let i = 0; i < 40; i++) fx.dust(new THREE.Vector3((Math.random() - 0.5) * 34, 24 + Math.random() * 24, -95), p.up, 7, 5, 2.4); break;
      case 'done': this.doneT = 0.001; A.escape(); this.input.on = false; this.input.release(); break;
    } void view;
  }
  private result(): void { const { sim, level, index } = this.stage, r = score(sim.run, level.target), first = this.save.record(level.id, sim.run, r.total, r.medal); this.ui.complete(level, index, r, first, this.save.data.best[level.id].score); this.ui.set('complete'); this.audio.hush(true); }

  // --- each frame ---
  tick(): void { // one step of the simulation
    const { sim } = this.stage, i = this.input.read(); this.was.copy(sim.player.pos); if (this.film > 0) Object.assign(i, noInput()); sim.step(i, this.cam.aim); for (const e of sim.events.splice(0)) this.on(e);
  }
  private frame(t: number): void { requestAnimationFrame(n => this.frame(n)); const dt = Math.min(0.1, (t - this.last) / 1000); this.last = t; this.frames.push(dt * 1000); if (this.frames.length > 600) this.frames.shift(); if (!this.manual) this.advance(dt); this.keepUp(dt); }
  /** If a chamber runs slow for a second and a half, draw a little smaller. It never touches the player's own settings. */
  private slow = { t: 0, n: 0 };
  private keepUp(dt: number): void { const s = this.slow; if (this.ui.mode !== 'play' || this.busy || this.manual || document.hidden || this.stage.sim.run.time < 0.7) { s.t = s.n = 0; return; } s.t += dt; s.n++; if (s.t < 1.5) return; if (s.t / s.n > 0.0186 && this.renderer.ease > 0.62) { this.renderer.ease = Math.max(0.62, this.renderer.ease * 0.88); this.apply(); } s.t = s.n = 0; }
  advance(dt: number, draw = true): void {
    const { sim, view, vista, fx, level } = this.stage, p = sim.player, m = this.ui.mode, live = m === 'play' && !this.busy; this.time += dt; AIR.uTime.value = this.time % 3600;
    if (live && !sim.done) {
      const [yaw, pitch] = this.input.look(); if (this.film > 0) { this.film -= dt; const to = p.yawOf(new THREE.Vector3(-p.pos.x * 0.6, 0, -112 - p.pos.z)), a = Math.atan2(Math.sin(to - p.yaw), Math.cos(to - p.yaw)); p.yaw += a * Math.min(1, dt * 2.2); p.pitch += (0.3 - p.pitch) * Math.min(1, dt * 2); if (this.film <= 0) this.ui.film(false); } else { p.yaw += yaw; p.pitch = Math.max(-1.25, Math.min(1.25, p.pitch + pitch)); }
      this.cam.hold(); this.acc += dt; let n = 0; while (this.acc >= STEP && n++ < 6) { this.acc -= STEP; this.tick(); } if (this.acc > STEP) this.acc = 0;
    }
    const k = live ? Math.min(1, this.acc / STEP) : 1; this.pos.lerpVectors(this.was, p.pos, k); if (this.was.distanceToSquared(p.pos) > 4) this.pos.copy(p.pos);
    if (sim.done) p.speed *= Math.exp(-dt * 6); if (sim.done && live) { this.doneT += dt; p.yaw += dt * 0.25; if (this.doneT > 1.5) this.result(); }
    const C = this.cam.camera; if (m === 'title' || m === 'loading' || (m !== 'pause' && this.stage.index === 0 && sim.run.time < 1 && m !== 'play')) { const s = Math.sin(this.time * 0.12); C.position.set(this.pos.x + 1.25 + s * 0.12, this.pos.y + 0.62 + Math.sin(this.time * 0.17) * 0.04, this.pos.z + 3.1); C.fov = 50; C.lookAt(this.pos.x + 0.55 + s * 0.2, this.pos.y + 0.72, this.pos.z - 6); C.updateMatrixWorld(); }
    else if (m === 'complete') { p.yaw += dt * 0.06; this.cam.update(sim, this.pos, dt, this.time); } else this.cam.update(sim, this.pos, live ? dt : 0, this.time);
    const near = sim.phys.balls.some(b => b.pushed > 0); this.hero.update(p, this.pos, m === 'pause' || m === 'settings' ? 0 : dt, sim.charge, near); if (this.hero.step && live) this.audio.step(p.speed > 5.5, !!p.ride && sim.puzzles.rotators.has(p.ride.id)); this.hero.root.visible = !(sim.dead > 0 && sim.dead < 0.6);
    view.update(dt, this.time, C, k); vista.update(dt); fx.update(sim, dt); this.light(level); if (live) this.ui.hud(sim);
    this.flash *= Math.exp(-dt * 1.6); this.ripple *= Math.exp(-dt * 4.5); this.fade += (this.fadeTo - this.fade) * Math.min(1, dt * 7); const L = this.renderer.lens; L.uFlash.value = this.flash + (sim.done && m === 'play' ? this.doneT * 0.5 : 0); L.uTurn.value = this.ripple; L.uFade.value = this.fade; L.uDim.value = m === 'pause' ? 0.35 : 0;
    this.audio.listen(C.position, C.getWorldDirection(new THREE.Vector3()), new THREE.Vector3(0, 1, 0).applyQuaternion(C.quaternion)); if (draw) this.renderer.render(this.scene, C); if (!$('debug').hidden) this.report();
  }
  /** The sun's shadow follows the explorer in whole texels, so its edges do not crawl. */
  private light(level: LevelDef): void { const S = this.sun, r = level.indoor ? 30 : 27, c = S.shadow.camera; if (c.right !== r) { c.left = c.bottom = -r; c.right = c.top = r; c.updateProjectionMatrix(); } const d = AIR.uSun.value, t = (2 * r) / S.shadow.mapSize.x, q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(d, new THREE.Vector3(), new THREE.Vector3(0, 1, 0))), at = this.pos.clone().addScaledVector(new THREE.Vector3(0, 0, -1).applyQuaternion(this.cam.camera.quaternion), 9).applyQuaternion(q.clone().invert()); at.x = Math.round(at.x / t) * t; at.y = Math.round(at.y / t) * t; at.applyQuaternion(q); S.target.position.copy(at); S.position.copy(at).addScaledVector(d, 65); S.target.updateMatrixWorld(); }
  private report(): void { const f = this.frames.slice(-60), ms = f.reduce((a, b) => a + b, 0) / Math.max(1, f.length), i = this.renderer.gl.info.render, s = this.stage.sim, p = s.player; $('debug').textContent = [`${(1000 / ms).toFixed(0)} fps  ${ms.toFixed(1)} ms  ${this.renderer.width}x${this.renderer.height}`, `${i.calls} calls  ${(i.triangles / 1000).toFixed(0)}k triangles`, `${s.phys.world.bodies.len()} bodies  ${s.phys.world.colliders.len()} colliders`, `player ${p.pose}  ${p.speed.toFixed(1)} m/s  ${p.pos.toArray().map(v => v.toFixed(1)).join(' ')}`, `gravity ${p.dir}  moves ${s.run.moves}  falls ${s.run.deaths}  loaded in ${(this.loadMs / 1000).toFixed(1)} s`, '', ...s.puzzles.report(), '', ...this.log].join('\n'); }
}
const rest = (ms = 0) => new Promise<void>(r => setTimeout(r, ms));
