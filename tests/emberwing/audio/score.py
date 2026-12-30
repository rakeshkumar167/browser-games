"""The Emberwing score. Plays recorded orchestra samples (VSCO 2 Community Edition, CC0) from a written part list.
Usage: python score.py <folder of samples, '/' written as '__'> <output folder>     needs numpy, scipy, soundfile
Four layers share one clock, so the game can fade them in and out: bed, song, drive, battle. Each file rings on
past the loop point; the game starts the next round on time and lets the old one die away underneath."""
import sys, os, re, glob, numpy as np, soundfile as sf
from scipy.signal import fftconvolve, resample_poly, butter, sosfilt
from concurrent.futures import ThreadPoolExecutor
SRC, OUT = sys.argv[1:3]; SR = 44100; BPM = 88; BEAT = 60 / BPM; BARS = 32; TAIL = 3.5; LOOP = BARS * 4 * BEAT; rng = np.random.default_rng(4)
STEP = dict(C=0, D=2, E=4, F=5, G=7, A=9, B=11)
def midi(n): m = re.match(r'([A-G])(#|s|b)?(\d)', n); return STEP[m[1]] + (1 if m[2] in ('#', 's') else -1 if m[2] == 'b' else 0) + 12 * (int(m[3]) + 1)

def load(f):
    x, r = sf.read(f, always_2d=True); x = x[:, :2] if x.shape[1] > 1 else np.repeat(x, 2, 1)
    if r != SR: x = resample_poly(x, SR, r, axis=0)
    e = np.abs(x).max(1); k = np.argmax(e > e.max() * .04); x = x[max(0, k - 90):].copy(); n = min(90, len(x)); x[:n] *= np.linspace(0, 1, n)[:, None]; return x.astype(np.float32)
def f0(x, guess):
    """Pitch near a guessed MIDI number, from the autocorrelation of a steady stretch."""
    a = int(.25 * SR) if len(x) > SR else int(.03 * SR); m = x[a:a + int(.5 * SR)].mean(1); m = m - m.mean(); n = 1 << int(np.ceil(np.log2(len(m) * 2))); c = np.fft.irfft(np.abs(np.fft.rfft(m, n)) ** 2)[:len(m)]; c /= c[0] + 1e-12; best = (0, guess)
    for g in (guess,):
        T = SR / (440 * 2 ** ((g - 69) / 12)); lo, hi = int(T / 1.045), int(T * 1.045) + 2
        if hi >= len(c) - 1: continue
        i = lo + int(np.argmax(c[lo:hi])); i = max(1, i); d = c[i - 1] - 2 * c[i] + c[i + 1]; p = i + (.5 * (c[i - 1] - c[i + 1]) / d if d else 0); s = c[i]
        if s > best[0]: best = (s, 69 + 12 * np.log2(SR / p / 440))
    return best
class Voice:
    """All samples of one instrument, tuned, levelled and looked up by pitch."""
    def __init__(s, pat, pan=0., octave=12, tune=True):
        fs = [f for f in sorted(glob.glob(SRC + '/*.wav')) if re.search(pat, os.path.basename(f))]; assert fs, pat; s.n = {}; off = []
        for f, x in zip(fs, ThreadPoolExecutor(8).map(load, fs)):
            m = re.search(r'_([A-G][s#]?\d)_', os.path.basename(f)); g = midi(m[1]); q, p = f0(x, g + octave); real = g + octave; use = real + (np.clip(p - real, -.5, .5) if q > .5 and abs(p - real) < .6 else 0); off.append((q, p - real))
            lv = np.sqrt((x[int(.1 * SR):int(1.2 * SR)] ** 2).mean()) if len(x) > SR else np.sqrt((x[:int(.25 * SR)] ** 2).mean()); s.n.setdefault(real, []).append((x * (.08 / (lv + 1e-6)), use))
        good = [d for q, d in off if q > .5]; print(f'{pat[:40]:42s} {len(fs)} samples, pitch off by (median) {np.median(good) if good else 0:+.2f}, clear {len(good)}'); s.pan = pan; s.rr = 0
    def note(s, m, dur, vel=1., release=.35, attack=0.):
        k = min(s.n, key=lambda q: (abs(q - m), q)); L = s.n[k]; s.rr += 1; x, p = L[s.rr % len(L)]; r = 2 ** ((m - p) / 12); n = min(int((dur + release) * SR), int((len(x) - 2) / r)); i = np.arange(n) * r; j = i.astype(int); f = (i - j)[:, None]; y = x[j] * (1 - f) + x[j + 1] * f
        e = np.ones(n); a = int(attack * SR); R = int(release * SR)
        if a: e[:min(a, n)] = np.sin(np.linspace(0, np.pi / 2, a))[:n] ** 1.3
        h = max(0, n - R); e[h:] *= np.cos(np.linspace(0, np.pi / 2, n - h)) ** 2; return y * (e * vel)[:, None]
class Hit:
    def __init__(s, pat, pan=0., level=.5): s.x = [load(f) for f in sorted(glob.glob(SRC + '/*.wav')) if re.search(pat, os.path.basename(f))]; assert s.x, pat; s.x = [x * level / np.abs(x).max() for x in s.x]; s.pan = pan; s.rr = 0
    def note(s, _, dur, vel=1., rate=1., **k): s.rr += 1; x = s.x[s.rr % len(s.x)]; i = np.arange(int(min(len(x) - 2, dur * SR * rate)) / rate) * rate; j = i.astype(int); y = x[np.minimum(j, len(x) - 1)] * vel; n = min(len(y), int(.3 * SR)); y = y.copy(); y[-n:] *= np.linspace(1, 0, n)[:, None]; return y
class Track:
    def __init__(s, length): s.dry = np.zeros((int(length * SR) + SR, 2), np.float32); s.wet = s.dry.copy()
    def put(s, y, t, pan=0., gain=1., send=.3):
        i = int(max(0, t) * SR); n = min(len(y), len(s.dry) - i)
        if n <= 0: return
        a = np.array([np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)]) * 1.414 * gain; y = y[:n] * a; s.dry[i:i + n] += y; s.wet[i:i + n] += y * send
def hall():
    n = int(2.9 * SR); t = np.arange(n) / SR; out = np.zeros((n, 2)); 
    for c in (0, 1):
        w = rng.standard_normal(n); lo = sosfilt(butter(2, 1100, output='sos', fs=SR), w); hi = w - lo; out[:, c] = lo * np.exp(-t * 2.5) * 1.5 + hi * np.exp(-t * 4.8) * .55
        out[:, c] *= np.clip(t / .035, 0, 1) ** .7
        for d in (11, 19, 27, 38, 53, 67): out[int((d + 3 * c + rng.uniform(0, 3)) * SR / 1000), c] += 9 * np.exp(-d / 40) * rng.choice([-1, 1])
    out = sosfilt(butter(2, 160, 'high', output='sos', fs=SR), out, axis=0); return np.concatenate([np.zeros((int(.022 * SR), 2)), out]) / np.sqrt((out ** 2).sum(0)).mean()
IR = hall()
def finish(tr, length): w = np.stack([fftconvolve(tr.wet[:, c], IR[:, c]) for c in (0, 1)], 1)[:len(tr.dry)]; y = (tr.dry + w)[:int(length * SR)]; n = int(1.2 * SR); y[-n:] *= np.cos(np.linspace(0, np.pi / 2, n))[:, None] ** 2; return sosfilt(butter(2, 28, 'high', output='sos', fs=SR), y, axis=0)

vln = Voice(r'Violin_Section__susVib', -.35); vla = Voice(r'Viola_Section__susvib', .12); vcl = Voice(r'Cello_Section__susvib', .35); cbs = Voice(r'Contrabass__SusVib', .45); vcs = Voice(r'Cello_Section__spic', .3); vls = Voice(r'Violin_Section__Spic', -.35)
hrn = Voice(r'F_Horn__sus', -.2); tbn = Voice(r'Tenor_Trombone__sus', .25); tba = Voice(r'Tuba__sus', .15); flt = Voice(r'Flute__susvib', -.05); obo = Voice(r'Oboe__Vib', .08); hrp = Voice(r'Strings__Harp', -.45, octave=0)   # the harp files are named as they sound, the others an octave low
big = Hit(r'giant__(mallet|sticks)__.*_(f|ff|fff)_', .1, .75); low = Hit(r'bdrum_(f|fff)_1', 0, .8); soft = Hit(r'bdrum_mp_1', 0, .5); ten = Hit(r'tenor_(mf|f)_\d', -.25, .42); swell = Hit(r'softmall_roll2_cresc', .3, .4); crash = Hit(r'crash_hit_fff_loose', .3, .42); gong = Hit(r'gong_hit_ff', -.1, .45)
timp = [Hit(rf'Timpani{k}_Hit_v[34]', -.1, .7) for k in range(1, 6)]
TP = [41.5, 46.7, 49.5, 52.4, 54.6]   # the note of each drum, read from its spectrum (the loudest partial is often a fifth above it)
def kettle(tr, m, t, vel, dur=2.5): k = min(range(5), key=lambda i: abs(TP[i] - m)); tr.put(timp[k].note(0, dur, vel, rate=2 ** ((m - TP[k]) / 12)), t, -.1, .8, .35)

CH = dict(Dm=(38, [57, 62, 65]), Bb=(34, [58, 62, 65]), F=(41, [57, 60, 65]), C=(36, [55, 60, 64]), Gm=(43, [58, 62, 67]), A=(33, [57, 61, 64]), D=(38, [57, 62, 66]))
FORM = 'Dm Bb F C Dm Bb Gm A  Dm Bb F C Gm Bb C Dm  F C Gm Dm Bb F Gm A  Dm C Bb F Gm Bb C A'.split(); assert len(FORM) == BARS
SONG = [  # one string a bar: note:beats
 'D5:1.5 E5:.5 F5:2', 'F5:1 G5:.5 F5:.5 D5:2', 'C5:1.5 D5:.5 F5:2', 'E5:1 D5:1 C5:2', 'A4:1 D5:1 F5:2', 'G5:1.5 F5:.5 D5:2', 'Bb5:1 A5:1 G5:2', 'A5:3 r:1',
 'D5:1.5 E5:.5 F5:1 A5:1', 'Bb5:1.5 A5:.5 F5:2', 'A5:2 G5:1 F5:1', 'G5:3 E5:1', 'D5:1 G5:1 Bb5:2', 'A5:1.5 G5:.5 F5:2', 'G5:1 E5:1 G5:2', 'F5:1 E5:1 D5:2',
 'C6:2 A5:1 F5:1', 'G5:3 E5:1', 'Bb5:2 A5:1 G5:1', 'A5:3 F5:1', 'D6:2 C6:1 Bb5:1', 'C6:1.5 A5:.5 F5:2', 'G5:1 A5:1 Bb5:1 D6:1', 'C#6:3 r:1',
 'D5:4', 'E5:4', 'F5:3 G5:1', 'A5:4', 'Bb5:2 A5:1 G5:1', 'F5:2 D5:2', 'E5:2 G5:2', 'A5:2 E5:2']
HORN = 'D4:4 F4:2 D4:2 C4:2 F4:2 E4:4 D4:2 A4:2 Bb4:4 Bb4:2 G4:2 A4:4  D4:2 F4:2 F4:2 D4:2 C4:2 F4:2 G4:4 G4:2 Bb4:2 F4:4 E4:2 G4:2 A4:4  A4:4 G4:4 Bb4:2 G4:2 A4:4 Bb4:2 D5:2 C5:4 Bb4:2 G4:2 A4:4  D4:2 A4:2 G4:4 F4:2 Bb4:2 A4:4 G4:2 Bb4:2 D5:4 C5:2 E5:2 C#5:4'
def seq(text, t=0.): 
    for w in text.split():
        n, b = w.split(':'); b = float(b)
        if n != 'r': yield midi(n), t, b * BEAT
        t += b * BEAT
hum = lambda s=.008: rng.normal(0, s); bar = 4 * BEAT

def bed():
    tr = Track(LOOP + TAIL)
    for b, c in enumerate(FORM):
        t = b * bar; root, tri = CH[c]; lift = 1.18 if 16 <= b < 24 else .8 if b >= 24 else 1.
        for i, m in enumerate(tri): tr.put(vla.note(m, bar + .1, .34 * lift, .7, .5), t - .1 + hum(), vla.pan + .1 * i, 1, .45)
        tr.put(vcl.note(root + 12, bar + .1, .52 * lift, .7, .35), t - .08 + hum(), vcl.pan, 1, .35); tr.put(vcl.note(root + 19, bar + .1, .3 * lift, .7, .5), t - .08, vcl.pan, 1, .35); tr.put(cbs.note(root if root > 34 else root + 12 if root < 28 else root, bar + .05, .42 * lift, .6, .25), t - .06, cbs.pan, 1, .2)
        if b >= 8: 
            for m in (tri[1] + 12, tri[2] + 12): tr.put(vln.note(m, bar + .1, .20 * lift, .8, .8), t - .12 + hum(), vln.pan, 1, .55)
        notes = [root + 12, tri[0], tri[1], tri[2], tri[0] + 12, tri[2], tri[1], tri[0]] if b % 2 == 0 else [root + 12, tri[1], tri[2], tri[0] + 12, tri[1] + 12, tri[0] + 12, tri[2], tri[1]]
        for i, m in enumerate(notes):
            if b < 24 or i % 2 == 0: tr.put(hrp.note(m + (12 if 16 <= b < 24 else 0), 1.8, (.42 if i == 0 else .27) * rng.uniform(.85, 1.1), .8), t + i * BEAT / 2 + hum(.006), hrp.pan, 1, .5)
    for b in (15, 31): tr.put(swell.note(0, 6, .22), (b + 1) * bar - len(swell.x[0]) / SR * .82, .3, 1, .4)
    return finish(tr, LOOP + TAIL)
def song():
    tr = Track(LOOP + TAIL)
    for b, line in enumerate(SONG):
        for m, t, d in seq(line, b * bar):
            shape = 1.12 if d > 1.5 * BEAT else 1.
            if b < 8: tr.put(flt.note(m, d * .98, .62 * shape, .25, .05), t + hum(), flt.pan, 1, .6)
            elif b < 16: tr.put(obo.note(m, d * .98, .30 * shape, .22, .04), t + hum(), obo.pan, 1, .5); tr.put(hrn.note(m - 12, d * 1.0, .62 * shape, .3, .05), t - .02 + hum(), hrn.pan, 1, .6)
            elif b < 24:
                tr.put(vln.note(m, d + .08, .62 * shape, .4, .12), t - .06 + hum(), vln.pan, 1, .5); tr.put(vln.note(m - 12, d + .08, .42 * shape, .4, .12), t - .05 + hum(), vln.pan + .15, 1, .5); tr.put(vcl.note(m - 24, d + .08, .42 * shape, .4, .1), t - .05 + hum(), vcl.pan, 1, .4)
            else: tr.put(flt.note(m, d * .98, .5 * shape, .4, .1), t + hum(), flt.pan, 1, .7); tr.put(vln.note(m - 12, d + .05, .26, .6, .3), t - .08, vln.pan, 1, .6)
    return finish(tr, LOOP + TAIL)
def drive():
    tr = Track(LOOP + TAIL); e = BEAT / 2
    for b, c in enumerate(FORM):
        t = b * bar; root, tri = CH[c]; up = 1.12 if b % 8 >= 6 else 1.
        pat = [0, 0, 12, 0, 0, 12, 7, 12] if b % 2 == 0 else [0, 0, 12, 0, 7, 0, 12, 7]
        for i, p in enumerate(pat): a = 1.25 if i in (0, 3, 6) else .72; tr.put(vcs.note(root + 12 + p, .28, .62 * a * up * rng.uniform(.92, 1.08), .12), t + i * e + hum(.005), vcs.pan, 1, .25); 
        for i in (0, 3, 6): tr.put(cbs.note(root if root >= 30 else root + 12, .3, .42 * up, .2), t + i * e, cbs.pan, 1, .2)
        for i in range(16):
            m = [tri[0], tri[2], tri[1], tri[2]][i % 4] + 12; tr.put(vls.note(m, .13, (.42 if i % 4 == 0 else .24) * up * rng.uniform(.85, 1.1), .08), t + i * e / 2 + hum(.004), vls.pan, 1, .35)
        for i, v in ((0, .6), (3, .34), (6, .42)): tr.put(soft.note(0, 1.6, v * up), t + i * e, 0, 1, .3)
        for i in ((4, 7) if b % 4 != 3 else (4, 5, 6, 7)): tr.put(ten.note(0, .8, .5 * rng.uniform(.8, 1.1)), t + i * e + hum(.004), ten.pan, 1, .35)
        if b % 8 == 0: kettle(tr, root if root >= 38 else root + 12, t, .5)
    return finish(tr, LOOP + TAIL)
def battle():
    tr = Track(LOOP + TAIL); e = BEAT / 2
    for b, c in enumerate(FORM):
        t = b * bar; root, tri = CH[c]; last = b % 8 == 7; R = root if root >= 34 else root + 12
        for i, v in (((0, 1.), (3, .7), (6, .85)) if not last else ((0, 1.), (2, .7), (4, .85), (5, .7), (6, .9), (7, 1.))): tr.put(big.note(0, 1.4, v * .8 * rng.uniform(.92, 1.05)), t + i * e + hum(.004), .12, 1, .35)
        for i in (1, 2, 4, 5, 7): tr.put(big.note(0, .8, .24 * rng.uniform(.8, 1.2), rate=1.35), t + i * e + hum(.004), -.3, 1, .35)
        tr.put(low.note(0, 2.4, .62 if b % 2 == 0 else .42), t, 0, 1, .3); kettle(tr, R if R >= 38 else R + 12, t, .62); kettle(tr, R if R >= 38 else R + 12, t + 6 * e, .4, 1.2)
        for i, d, v in ((0, 1.3, 1.), (3, 1.3, .8), (6, .9, .9)):
            for k, m in enumerate((R + 12, R + 19, tri[1])): tr.put(tbn.note(m, d * e * 1.05, .36 * v, .16), t + i * e + hum(), tbn.pan + .1 * k, 1, .35)
            tr.put(tba.note(R, d * e * 1.1, .52 * v, .16), t + i * e, tba.pan, 1, .3)
    for m, t, d in seq(HORN): tr.put(hrn.note(m, d * .97, .66, .3, .03), t + hum(), -.3, 1, .5); tr.put(hrn.note(m, d * .97, .5, .3, .03), t + .012 + hum(), -.1, 1, .5); tr.put(tbn.note(m - 12, d * .97, .34, .3, .03), t + hum(), .2, 1, .45)
    for b in (0, 8, 16, 24): tr.put(crash.note(0, 4, .7 if b % 16 == 0 else .45), b * bar, .3, 1, .35)
    for b in (8, 16, 24, 32): tr.put(swell.note(0, 6, .55), b * bar - len(swell.x[0]) / SR * .82, .3, 1, .3)
    return finish(tr, LOOP + TAIL)
def fanfare(kind):
    big_ = kind == 'elder'; tr = Track(9 if big_ else 5); b = BEAT * .9; line = [('Bb', 0, 2, 'F5'), ('C', 2, 2, 'G5'), ('D', 4, 5, 'A5')] if big_ else [('C', 0, 1, 'E5'), ('D', 1, 2.6, 'F#5')]
    for c, t, d, top in line:
        root, tri = CH[c]; t *= b; d *= b; T = midi(top); v = 1. if big_ else .8
        for m in (T, T - 12): tr.put(hrn.note(m, d * .97, .62 * v, .6, .02), t, -.25, 1, .55)
        for m in (root + 12, root + 19, *tri): tr.put(tbn.note(m, d * .97, .3 * v, .5), t, .2, 1, .45); tr.put(vln.note(m + 24 if m + 24 < 90 else m + 12, d, .22 * v, .7, .1), t, -.4, 1, .5); tr.put(vla.note(m + 12, d, .16 * v, .7, .1), t, .1, 1, .5)
        tr.put(tba.note(root if root >= 34 else root + 12, d, .5 * v, .4), t, .1, 1, .3); kettle(tr, root if root >= 38 else root + 12, t, .8 * v); tr.put(low.note(0, 3, .7 * v), t, 0, 1, .35)
    end = line[-1][1] * b; tr.put(crash.note(0, 5, .8 if big_ else .4), end, .3, 1, .4)
    for i, m in enumerate((50, 57, 62, 66, 69, 74, 78, 81)): tr.put(hrp.note(m, 2, .5), end + i * .06, -.4, 1, .5)
    if big_: tr.put(gong.note(0, 6, .6), end, 0, 1, .3); [kettle(tr, 38, end + 1.5 * b + i * .085, .25 + .05 * i, 1) for i in range(10)]
    return finish(tr, 9 if big_ else 5)

def glint():
    """For small prey: harp and a breath of cymbal, on notes that suit every chord of the piece."""
    tr = Track(4)
    for i, m in enumerate((62, 69, 74, 81, 86)): tr.put(hrp.note(m, 2.2, .7 - .06 * i, 1), i * .075, -.2 + .1 * i, 1, .6)
    tr.put(flt.note(81, 1.1, .35, .6, .04), .3, 0, 1, .8); tr.put(crash.note(0, 3, .12), .3, .3, 1, .4); return finish(tr, 4)

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True); L = {f.__name__: f() for f in (bed, song, drive, battle)}
    n = lambda x: np.sqrt((x ** 2).mean()); want = dict(bed=.062, song=.058, drive=.060, battle=.095); L = {k: v * want[k] / n(v) for k, v in L.items()}
    full = sum(L.values()); pk = np.abs(full).max(); print('all layers together: peak', round(float(pk), 2)); g = 1 / max(1, max(np.abs(v).max() for v in L.values()) / .97)
    for k, v in L.items(): v = v * g; print(f'{k:7s} level {20 * np.log10(n(v)):.1f} dB, peak {np.abs(v).max():.2f}'); sf.write(f'{OUT}/{k}.wav', v, SR, subtype='PCM_16')
    for k in ('glint', 'win', 'elder'): y = glint() if k == 'glint' else fanfare(k); y *= .8 / np.abs(y).max(); sf.write(f'{OUT}/{k}.wav', y, SR, subtype='PCM_16')
    print('loop length', LOOP)
