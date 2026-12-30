// Sound. The recordings live in ../audio (made by tests/emberwing/audio, credited in audio/CREDITS.md).
//
// Music: three pieces, one heard at a time. Calm flight has two layers of one 32-bar piece (strings, melody) that
// run in step the whole time. The chase and fight pieces start afresh when their moment comes and fade out after.
// They are in different keys, so changes are quick and each scene is held for a while.
// Effects: each has a few takes, varied slightly every time, and is placed left or right, near or far.
const LAYERS = ['bed', 'song'], SCENES = { chase: { from: 4, loop: 24 * 4 * 60 / 112, hold: 9 }, fight: { from: 4, loop: 108, hold: 12 } }, ALL = [...LAYERS, ...Object.keys(SCENES)], LOOP = 32 * 4 * 60 / 88, SECTION = LOOP / 4;
const TAKES = { roar: 1, cry: 3, shoot: 3, boom: 3, splash: 3, wing: 4, gull: 2 }, LOOPS = { wind: 14, breath: 6, burning: 11 }, STINGS = ['glint', 'win', 'elder'];
const LEVEL = { roar: 1, cry: .75, shoot: .42, boom: .85, splash: .75, wing: .5, gull: .4, puff: .3 }, FEWEST = { boom: .07, splash: .12, puff: .12, cry: .25 };   // FEWEST: seconds between two of a kind
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), recall = k => { try { return localStorage.getItem(k) === '1'; } catch { return false; } }, keep = (k, v) => { try { localStorage.setItem(k, v ? '1' : '0'); } catch { /* private mode */ } };

export function createAudio(base = new URL('../audio/', import.meta.url)) {
  let ac, master, fx, music, meter, muted = recall('arcade-mute'), quiet = recall('emberwing-music-off'), begun = 0, round = 0, heat = 0, tension = 0, scene = 'calm', since = 0, lastBeat = 0, hush = 0, sinceMusic = 0; const files = new Map(), sound = new Map(), layer = {}, bed = {}, last = {}, voices = new Set();
  const names = [...Object.entries(TAKES).flatMap(([n, k]) => Array.from({ length: k }, (_, i) => n + (i + 1))), ...Object.keys(LOOPS), ...STINGS, ...ALL];
  // Fetch while the world is being built; unpack once the player starts, because browsers only allow sound then.
  for (const n of names) files.set(n, fetch(new URL(n + '.m4a', base)).then(r => r.ok ? r.arrayBuffer() : Promise.reject(new Error(`${n}: ${r.status}`))).catch(e => { console.warn('sound missing', e.message); return null; }));
  const gain = (v, to) => { const g = ac.createGain(); g.gain.value = v; if (to) g.connect(to); return g; }, glide = (p, v, k = .15) => p.setTargetAtTime(v, ac.currentTime, k);
  const source = (n, to) => { const s = ac.createBufferSource(); s.buffer = sound.get(n); s.connect(to); return s; };

  async function unpack() {
    const open = async n => { const f = await files.get(n); files.delete(n); if (!f) return; try { sound.set(n, await ac.decodeAudioData(f)); } catch (e) { console.warn('sound not readable', n, e.message); } };
    await Promise.all(names.filter(n => !ALL.includes(n)).map(open));
    for (const [n, L] of Object.entries(LOOPS)) if (sound.has(n)) { const tone = ac.createBiquadFilter(), side = ac.createStereoPanner(), g = gain(0, fx), s = source(n, tone); tone.type = 'lowpass'; tone.frequency.value = 9000; tone.connect(side).connect(g); s.loop = true; s.loopStart = .15; s.loopEnd = .15 + L; s.start(0, .15 + Math.random() * L); bed[n] = { g, tone, side, s }; }
    await Promise.all(ALL.map(open)); begun = ac.currentTime + .15; round = 0; playRound();
  }
  function playRound() { const t = begun + round * LOOP; for (const n of LAYERS) if (sound.has(n)) source(n, layer[n]).start(t); round++; }
  const playing = {};
  /** Starts a scene's piece from its beginning, unless it is still sounding. */
  function enter(n) { if (playing[n] || !sound.has(n)) return; const s = source(n, layer[n]), c = SCENES[n]; s.loop = true; s.loopStart = c.from; s.loopEnd = c.from + c.loop; s.start(); playing[n] = s; }
  function leave(n) { if (playing[n] && layer[n].gain.value < .004) { playing[n].stop(); delete playing[n]; } }
  function start() {
    if (ac) { ac.resume(); return; } const C = window.AudioContext || window.webkitAudioContext; if (!C) return; try { ac = new C({ sampleRate: 44100 }); } catch { ac = new C(); }
    const limit = ac.createDynamicsCompressor(); limit.threshold.value = -9; limit.knee.value = 8; limit.ratio.value = 10; limit.attack.value = .003; limit.release.value = .22; meter = ac.createAnalyser(); meter.fftSize = 2048;
    master = gain(muted ? 0 : 1); master.connect(limit); limit.connect(meter); meter.connect(ac.destination); fx = gain(.9, master); music = gain(quiet ? 0 : 1.15, master); for (const n of ALL) layer[n] = gain(0, music); unpack();
    document.addEventListener('visibilitychange', () => document.hidden ? ac.suspend() : ac.resume());
  }
  /** One effect. far: metres away; pan: -1 left..1 right; k: size of the creature; rate, gain: extra colour. */
  function play(name, { far = 0, pan = 0, k = 1, rate = 1, gain: loud = 1 } = {}) {
    if (!ac || ac.state !== 'running' || far > 1500) return; const t = ac.currentTime; if (t - (last[name] ?? -9) < (FEWEST[name] || 0) || voices.size > 26) return; last[name] = t;
    const real = name === 'puff' ? 'shoot' : name, b = sound.get(real + (1 + Math.floor(Math.random() * TAKES[real]))); if (!b) return; const s = ac.createBufferSource(), f = ac.createBiquadFilter(), p = ac.createStereoPanner(), wait = Math.min(.9, far / 340);
    s.buffer = b; s.playbackRate.value = rate * (.94 + Math.random() * .12) * (name === 'cry' || name === 'shoot' && k !== 1 ? clamp(k ** -.42, .62, 1.6) : name === 'puff' ? 1.5 : 1); f.type = 'lowpass'; f.frequency.value = 400 + 17000 * Math.exp(-far / 260); p.pan.value = clamp(pan * Math.min(1, far / 25) * .85, -1, 1);
    s.connect(f).connect(p).connect(gain(LEVEL[name] * loud / (1 + (far / 110) ** 1.3), fx)); s.start(t + wait); voices.add(s); s.onended = () => { voices.delete(s); p.disconnect(); };
  }
  const roar = () => { play('roar'); hush = 1.6; };
  /** Tier of the beaten dragon: a harp for small ones, brass for the great, everybody for an elder. */
  function fanfare(tier) { if (!ac || !sound.has('win')) return; const n = STINGS[Math.max(0, tier - 1)], g = gain(n === 'glint' ? .55 : .95); if (n !== 'glint') { hush = n === 'elder' ? 6 : 3; } if (!quiet) { g.connect(master); source(n, g).start(ac.currentTime + (n === 'glint' ? .12 : .25)); } heat = Math.max(heat, .6); }
  const fight = () => { heat = 1; };
  /** Called every frame while flying: what is around decides how the music leans. */
  function mood({ near, hunter = 1e9, lock, rush = 0, dt }) {
    heat = Math.max(0, heat - dt / 11); const want = Math.max(clamp((620 - hunter) / 200, 0, 1), lock && near < 320 ? 1 : 0, rush); tension += (want - tension) * (1 - Math.exp(-dt / (want > tension ? 1.2 : 4))); since += dt;
    const held = scene === 'calm' || since > SCENES[scene].hold, next = heat > .7 || scene === 'fight' && !held ? 'fight' : tension > .6 || scene !== 'calm' && tension > .3 || !held ? 'chase' : 'calm';
    if (next !== scene && (held || next === 'fight')) { scene = next; since = 0; }
  }
  const fires = (level, pan) => { if (bed.burning) { glide(bed.burning.g.gain, level * .8, .3); glide(bed.burning.side.pan, clamp(pan * .7, -1, 1), .3); } };
  function update(s, input, paused) {
    if (!ac) return; const t = ac.currentTime, v = s.speed / 60; glide(fx.gain, paused ? 0 : .9, .12);
    if (bed.wind) { glide(bed.wind.g.gain, clamp(.10 + .30 * v * v, 0, .85), .25); glide(bed.wind.tone.frequency, 500 + 3200 * v * v + 500 * Math.abs(s.bank), .25); glide(bed.wind.s.playbackRate, .82 + .25 * v, .3); glide(bed.wind.side.pan, clamp(s.bank * .3, -.5, .5), .3); }
    if (bed.breath) { glide(bed.breath.g.gain, input.fire ? .85 : 0, input.fire ? .06 : .16); if (input.fire) heat = Math.max(heat, tension > .3 ? .55 : .15); }
    if (!paused && lastBeat > 5 && s.flapPhase < 1 && s.flapAmp > .1) play('wing', { gain: clamp(s.flapAmp * 1.9, .3, 1.2), rate: clamp(.62 + s.flapHz * .36, .7, 1.15) }); lastBeat = s.flapPhase;
    if (!begun) return; if (t > begun + round * LOOP - 4) playRound();
    // the melody rests for one section in four when all is calm, so the piece does not tire
    const part = Math.floor(Math.max(0, t - begun) / SECTION), rest = part > 3 && (part * 7 + 3) % 4 === 0 && heat < .2; hush = Math.max(0, hush - Math.min(.1, t - sinceMusic)); sinceMusic = t;
    const duck = (hush > 0 ? .3 : 1) * (paused ? .45 : 1), calm = scene === 'calm' ? 1.05 : 0, want = { bed: calm, song: rest ? 0 : calm, chase: scene === 'chase' ? 1 : 0, fight: scene === 'fight' ? 1 : 0 }; if (scene !== 'calm') enter(scene);
    for (const n of ALL) { glide(layer[n].gain, want[n] * duck, want[n] * duck > layer[n].gain.value ? .35 : hush > 0 ? .25 : .5); if (SCENES[n] && scene !== n) leave(n); }
  }
  function toggle() { muted = !muted; keep('arcade-mute', muted); if (ac) glide(master.gain, muted ? 0 : 1, .05); return muted; }
  function toggleMusic() { quiet = !quiet; keep('emberwing-music-off', quiet); if (ac) glide(music.gain, quiet ? 0 : 1.15, .2); return quiet; }
  /** For tests: what is loaded, how loud each layer is, and the level of the finished sound. */
  function probe() { const d = new Float32Array(2048); meter?.getFloatTimeDomainData(d); return { loaded: sound.size, all: names.length, missing: names.filter(n => !sound.has(n)), state: ac?.state, layers: Object.fromEntries(ALL.map(n => [n, +(layer[n]?.gain.value ?? 0).toFixed(2)])), rms: Math.sqrt(d.reduce((a, x) => a + x * x, 0) / 2048), peak: d.reduce((a, x) => Math.max(a, Math.abs(x)), 0), voices: voices.size, begun: begun > 0, round, scene }; }
  return { start, update, play, roar, fanfare, fight, mood, fires, toggle, toggleMusic, probe, get muted() { return muted; }, get quiet() { return quiet; } };
}
