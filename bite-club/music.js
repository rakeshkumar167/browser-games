// Music: one tune for the menu and one for each level. The files are in audio/, credited in audio/CREDITS.md.
//
// Each file is the tune once through and then its first LEAD seconds again. Looping from LEAD to the end of the
// file is then seamless, even though AAC adds a little silence at the front that differs between browsers.
// Opened straight from disk the page may not fetch files, so there an <audio> element plays them instead.
window.Music = (() => {
'use strict';
const LEAD = 1, VOLUME = .55, FADE = .6, FROM_DISK = location.protocol === 'file:';
const recall = k => { try { return localStorage.getItem(k) === '1'; } catch (e) { return false; } };
const keep = (k, v) => { try { localStorage.setItem(k, v ? '1' : '0'); } catch (e) { /* private mode */ } };
let muted = recall('arcade-mute'), off = recall('biteclub-music-off');
let ac = null, wanted = 'menu', level = 1, current = null, ready = false;
const buffers = new Map();      // name -> promise of a decoded tune
const voices = new Set();       // tunes sounding now, including ones fading out

const loud = () => muted || off ? 0 : VOLUME * level;

function load(name){
  if (!buffers.has(name)) buffers.set(name, fetch('audio/' + name + '.m4a')
    .then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
    .then(data => new Promise((ok, no) => ac.decodeAudioData(data, ok, no)))
    .catch(e => { console.warn('music missing', name, e.message); buffers.delete(name); return null; }));
  return buffers.get(name);
}

// A voice is one playing tune: set(volume, seconds) glides to a volume, stop() ends it.
function bufferVoice(name){
  const gain = ac.createGain(); gain.gain.value = 0; gain.connect(ac.destination);
  let src = null, dead = false;
  load(name).then(buf => {
    if (!buf || dead) return;
    src = ac.createBufferSource(); src.buffer = buf; src.loop = true; src.loopStart = LEAD; src.loopEnd = buf.duration;
    src.connect(gain); src.start();
  });
  return {
    name,
    set(v, s){ gain.gain.setTargetAtTime(v, ac.currentTime, s / 3); },
    stop(){ dead = true; if (src) src.stop(); gain.disconnect(); },
  };
}
function elementVoice(name){
  const el = new Audio('audio/' + name + '.m4a'); el.loop = true; el.volume = 0;
  let timer = 0;
  return {
    name,
    set(v, s){
      clearInterval(timer);
      if (v > 0 && el.paused) el.play().catch(() => {});
      const from = el.volume, t0 = performance.now();
      timer = setInterval(() => {
        const k = Math.min(1, (performance.now() - t0) / (s * 1000));
        el.volume = from + (v - from) * k;
        if (k === 1){ clearInterval(timer); if (v === 0) el.pause(); }
      }, 30);
    },
    stop(){ clearInterval(timer); el.pause(); },
  };
}

// Make what is sounding match what is wanted.
function apply(){
  if (!ready) return;
  if (current && current.name !== wanted){
    const old = current; current = null;
    old.set(0, FADE);
    setTimeout(() => { old.stop(); voices.delete(old); }, FADE * 2000);
  }
  if (!current && loud() > 0){          // nothing is fetched while the music is off
    current = FROM_DISK ? elementVoice(wanted) : bufferVoice(wanted);
    voices.add(current);
  }
  if (current) current.set(loud(), FADE);
}

// Browsers only allow sound after the player has done something.
function unlock(){
  if (!ready){
    if (!FROM_DISK){
      const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
      ac = new C();
    }
    ready = true; apply();
  }
  if (ac && ac.state === 'suspended' && !document.hidden) ac.resume();
}
addEventListener('pointerdown', unlock, true);
addEventListener('keydown', unlock, true);
document.addEventListener('visibilitychange', () => {
  if (ac) document.hidden ? ac.suspend() : ac.resume();
  for (const v of voices) v === current && v.set(document.hidden ? 0 : loud(), .1);
});

return {
  /** Call as often as you like: which tune should be playing, and how loud (0..1). */
  play(name, lv = 1){ if (name === wanted && lv === level) return; wanted = name; level = lv; apply(); },
  toggleMute(){ muted = !muted; keep('arcade-mute', muted); apply(); return muted; },
  toggle(){ off = !off; keep('biteclub-music-off', off); apply(); return off; },
  get muted(){ return muted; },
  get off(){ return off; },
  /** For tests. */
  probe(){ return { wanted, level, playing: current && current.name, ready, state: ac && ac.state, loaded: buffers.size }; },
};
})();
