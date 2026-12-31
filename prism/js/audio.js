// All sound is made here, with no files: a quiet chord for the room, and small glassy notes for what the player does.
const NOTE = { any: 523.3, white: 523.3, red: 392, green: 523.3, blue: 659.3, yellow: 440, cyan: 587.3, magenta: 493.9 };
export function createAudio(muted) {
  let ac, out, wet, pad;
  const begin = () => {
    if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
    try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
    out = ac.createGain(); out.gain.value = muted ? 0 : 0.8; out.connect(ac.destination);
    const n = ac.sampleRate * 3, buf = ac.createBuffer(2, n, ac.sampleRate); for (let c = 0; c < 2; c++) { const d = buf.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3.2; }
    const room = ac.createConvolver(); room.buffer = buf; wet = ac.createGain(); wet.gain.value = 0.5; wet.connect(room).connect(out);
    pad = ac.createGain(); pad.gain.value = 0; pad.gain.linearRampToValueAtTime(0.05, ac.currentTime + 6); const soft = ac.createBiquadFilter(); soft.type = 'lowpass'; soft.frequency.value = 520; pad.connect(soft); soft.connect(out); soft.connect(wet);
    [65.4, 98, 130.8, 164.8, 246.9].forEach((f, i) => { const o = ac.createOscillator(), g = ac.createGain(), l = ac.createOscillator(), lg = ac.createGain(); o.type = i < 2 ? 'triangle' : 'sine'; o.frequency.value = f; o.detune.value = i * 3 - 6; g.gain.value = 0.5; l.frequency.value = 0.05 + i * 0.023; lg.gain.value = 0.32; l.connect(lg).connect(g.gain); o.connect(g).connect(pad); o.start(); l.start(); });
  };
  const tone = (f, at = 0, len = 1.2, vol = 0.12, type = 'sine') => { if (!ac || muted) return; const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + len); o.connect(g); g.connect(out); g.connect(wet); o.start(t); o.stop(t + len + 0.05); };
  const glass = (f, at, vol = 0.1) => { tone(f, at, 2, vol); tone(f * 2.76, at, 0.7, vol * 0.25); tone(f * 5.4, at, 0.3, vol * 0.1); };
  return {
    begin, get muted() { return muted; }, mute(m) { muted = m; if (out) out.gain.setTargetAtTime(m ? 0 : 0.8, ac.currentTime, 0.05); },
    tick() { tone(1900, 0, 0.05, 0.035, 'triangle'); tone(260, 0, 0.05, 0.05, 'triangle'); }, pick() { tone(880, 0, 0.25, 0.04); }, slide() { tone(150, 0, 0.22, 0.14, 'triangle'); tone(740, 0.05, 0.2, 0.03); },
    lit(colour) { glass(NOTE[colour] || 523.3, 0, 0.13); }, dark() { tone(196, 0, 0.35, 0.05); }, back() { tone(420, 0, 0.12, 0.05, 'triangle'); tone(300, 0.06, 0.16, 0.05, 'triangle'); },
    shard() { [1318.5, 1568, 1975.5, 2637].forEach((f, i) => glass(f, i * 0.07, 0.05)); }, hint() { glass(784, 0, 0.06); glass(1046.5, 0.12, 0.05); }, gate() { tone(70, 0, 1.1, 0.28, 'triangle'); tone(105, 0.1, 0.9, 0.12, 'triangle'); },
    win() { [261.6, 329.6, 392, 523.3, 659.3, 784, 1046.5].forEach((f, i) => glass(f, 0.15 + i * 0.11, 0.09)); tone(130.8, 0.1, 3.5, 0.16, 'triangle'); },
  };
}
