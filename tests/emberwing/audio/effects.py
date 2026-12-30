"""Builds the game's sound effects by layering CC0 recordings (see emberwing/audio/CREDITS.md) with shaped noise.
Usage: python effects.py <unpacked packs> <loose files> <output folder>     needs numpy, scipy, soundfile
Loops are written with extra sound at both ends and repeat exactly, so the game can loop inside them without a click."""
import sys, os, glob, numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt, sosfiltfilt, resample_poly, fftconvolve
PACK, LOOSE, OUT = sys.argv[1:4]; SR = 44100; rng = np.random.default_rng(9); os.makedirs(OUT, exist_ok=True)
def rec(name, rate=1., a=0, b=None):
    """A recording in mono, played at another speed: .5 is an octave lower and twice as long."""
    f = [g for g in glob.glob(PACK + '/**/*', recursive=True) + glob.glob(LOOSE + '/*') if os.path.basename(g).startswith(name + '.')][0]; x, r = sf.read(f, always_2d=True); x = x.mean(1); x = x[int(a * r):int(b * r) if b else None]; n = int(len(x) / rate * SR / r); return norm(np.interp(np.arange(n) * rate * r / SR, np.arange(len(x)), x))
norm = lambda x, p=1.: x * p / (np.abs(x).max() + 1e-9)
def band(x, lo=None, hi=None, o=2):
    if lo: x = sosfilt(butter(o, lo, 'high', output='sos', fs=SR), x)
    if hi: x = sosfilt(butter(o, hi, output='sos', fs=SR), x)
    return x
def env(n, *pts): t, v = zip(*pts); return np.interp(np.arange(n) / SR, t, v)
def mix(sec, *parts):
    y = np.zeros(int(sec * SR))
    for x, at, g in parts: i = int(at * SR); n = min(len(x), len(y) - i); y[i:i + n] += x[:n] * g
    return y
noise = lambda sec: rng.standard_normal(int(sec * SR))
def brown(sec, cut=12): x = np.cumsum(noise(sec)); return norm(band(x, cut, None, 1))
warm = lambda x, d=2.: np.tanh(x * d) / np.tanh(d)
def echo(x, tail=2.4, wet=.3, slaps=((.31, .22), (.52, .15), (.83, .09))):
    """A mountain valley: a few late slaps from far walls, then a soft dark wash."""
    n = int(tail * SR); t = np.arange(n) / SR; ir = band(rng.standard_normal(n) * np.exp(-t * 3.2), 150, 2200); ir *= np.clip(t / .12, 0, 1); ir /= np.sqrt((ir ** 2).sum()); y = np.concatenate([x, np.zeros(n)]); w = fftconvolve(x, ir)[:len(y)]; y[:len(w)] += wet * w
    for d, g in slaps: i = int(d * SR); y[i:i + len(x)] += band(x, 120, 1800) * g
    return y
def save(name, x, peak=.9, fade=.03): x = band(x, 25); n = int(fade * SR); x = x.copy(); x[:64] *= np.linspace(0, 1, 64); x[-n:] *= np.linspace(1, 0, n); sf.write(f'{OUT}/{name}.wav', norm(x, peak), SR, subtype='PCM_16')
def growl(sec, f, bend, rough=23):
    """Vocal folds the size of a barrel: a buzzing low tone, broken up by a fast uneven tremor."""
    n = int(sec * SR); t = np.arange(n) / SR; p = f * env(n, *bend) * (1 + .05 * band(noise(sec), None, 9) * 40); ph = np.cumsum(p) / SR; s = (ph % 1) * 2 - 1 + .6 * np.sin(np.pi * ph); a = .55 + .45 * np.sin(2 * np.pi * np.cumsum(rough * (1 + 3 * band(noise(sec), None, 5))) / SR); s = s * a; return norm(band(s, 45, 700) + .8 * band(s, 500, 900) + .4 * band(s, 1000, 1500))
def loop(name, x, L, peak):
    """x must be longer than L + 1: its end is folded over its start, then .3 s of the repeat is added on each side."""
    n = int(L * SR); c = len(x) - n; k = np.linspace(0, np.pi / 2, c); y = x[:n].copy(); y[:c] = y[:c] * np.sin(k) + x[n:] * np.cos(k); m = int(.3 * SR); y = np.concatenate([y[-m:], y, y[:m]]); sf.write(f'{OUT}/{name}.wav', norm(y, peak), SR, subtype='PCM_16')

# --- the player's roar: slowed trolls and beasts over a growl ---
B = [(0, .8), (.35, 1.25), (1.1, 1.1), (2.4, .62)]
for i, (a, b) in enumerate([(('troll-roars_0', .62, 0, 2.3), ('roar_05', .5)), (('troll-roars_0', .55, 3.2, 5.4), ('roar_06', .46)), (('scrapped-troll-sounds', .58, 0, 2.4), ('monster_20', .62))]):
    body = rec(*a)[:int(2.9 * SR)]; two = rec(*b); n = int(2.9 * SR); g = growl(2.9, 58 + 5 * i, B, 21 + 3 * i); air = band(noise(2.9), 500, 5200); air = norm(air * (.6 + .4 * g)); y = mix(2.9, (body, .0, 1.), (two, .06, .85), (g, 0, .62), (air, 0, .20), (band(rec('scream_01', .42), 250, 3500), .1, .30)); y = warm(y * env(n, (0, 0), (.09, 1), (1.5, .95), (2.5, .35), (2.9, 0)), 2.4); save(f'roar{i + 1}', echo(y, 2.6, .34))
# --- rivals: shriller, and played lower or higher by size in the game ---
for i, (a, b, c) in enumerate([(('scream_01', .55), ('monster_18', .55), ('roar_04', .7)), (('scream_02', .6), ('monster_16', .5), ('monster_12', .6)), (('monster_18', .48), ('scream_01', .7), ('roar_06', .75))]): y = mix(1.9, (rec(*a), 0, .9), (rec(*b), .05, .5), (rec(*c), .02, .8), (growl(1.5, 105, [(0, .9), (.25, 1.3), (1.5, .7)], 31), 0, .4)); save(f'cry{i + 1}', echo(warm(band(y, 90, 6500) * env(len(y), (0, 0), (.04, 1), (1.1, .8), (1.9, 0)), 1.8), 2.0, .30))
# --- fire ---
def crackle(sec, rate, lo=900):
    y = np.zeros(int(sec * SR))
    for _ in range(int(sec * rate)): i = rng.integers(0, len(y) - 3000); n = rng.integers(120, 1500); y[i:i + n] += rng.standard_normal(n) * np.exp(-np.arange(n) / n * 7) * rng.pareto(2.2) * .5
    return norm(np.clip(band(y, lo, 9000), -6, 6))
def flameroar(sec, flutter=9): b = brown(sec); slow = np.abs(band(noise(sec), None, flutter)); slow = .45 + slow / slow.max(); return norm(band(b, 60, 900) * slow + .30 * norm(band(noise(sec), 700, 4500)) * slow ** 2)
sec = 9; loop('breath', warm(mix(sec, (flameroar(sec, 13), 0, 1), (band(np.tile(rec('fire-1', .8), 4), 90), 0, .35), (crackle(sec, 30), 0, .16)), 1.6), 6, .8)
sec = 14; loop('burning', mix(sec, (flameroar(sec, 4), 0, .42), (crackle(sec, 42, 700), 0, .8), (crackle(sec, 5, 250), 0, .8), (np.tile(rec('fire-1', .9), 6), 0, .3)), 11, .7)
for i in range(3): n = int(1.1 * SR); t = np.arange(n) / SR; sweep = band(noise(1.1), 130, 1500) * np.exp(-t * 4.2) * np.clip(t / .03, 0, 1); hot = band(noise(1.1), 900, 6500) * np.exp(-t * 11); thump = np.sin(2 * np.pi * np.cumsum(120 * np.exp(-t * 9) + 42) / SR) * np.exp(-t * 7.5); y = mix(1.3, (norm(sweep), 0, .75), (norm(hot), 0, .32), (thump, 0, .8), (rec('flame_0', .55 + .08 * i), 0, .8), (rec('ignition', .62 + .07 * i), 0, .45), (rec('whoosh2_0', 1.2, 1, 3), .03, .3)); save(f'shoot{i + 1}', warm(y, 1.7) * env(len(y), (0, 1), (.7, .5), (1.3, 0)))
for i, (a, b) in enumerate([('cannon_02', 'bang_10'), ('bang_03', 'cannon_04'), ('bang_07', 'fw_06')]):
    n = int(2.6 * SR); t = np.arange(n) / SR; sub = np.sin(2 * np.pi * np.cumsum(75 * np.exp(-t * 5) + 30) / SR) * np.exp(-t * 2.6); y = mix(3, (rec(a, .55), 0, .9), (rec(b, .5), .012, .7), (sub, 0, .95), (rec('Chunky_Explosion', .8 + .1 * i), 0, .9), (band(rec('NenadSimic_-_Muffled_Distant_Explosion'), 35), .03, .5), (flameroar(2.2, 7) * env(int(2.2 * SR), (0, 0), (.08, 1), (2.2, 0)), .05, .4), (crackle(2, 55, 500) * env(2 * SR, (0, .3), (.3, 1), (2, 0)), .2, .3)); save(f'boom{i + 1}', echo(warm(y, 2.2) * env(len(y), (0, 1), (1.6, .7), (3, 0)), 2.6, .30, ((.42, .20), (.9, .10))))
# --- water ---
for i, (a, b, c) in enumerate([('splash_04', 'splash_01', 'splash_05'), ('splash_11', 'splash_07', 'splash_03'), ('splash_02', 'splash_05', 'splash_12')]): n = int(.8 * SR); t = np.arange(n) / SR; thump = np.sin(2 * np.pi * np.cumsum(95 * np.exp(-t * 7) + 38) / SR) * np.exp(-t * 7); rain = band(noise(2.2), 1500, 8000) * env(int(2.2 * SR), (0, 0), (.25, 1), (2.2, 0)) ** 2; y = mix(2.6, (rec(a, .6), 0, 1), (rec(b, .75), .03, .7), (rec(c, .5), .10, .6), (thump, 0, .38), (norm(rain), .1, .2)); save(f'splash{i + 1}', echo(warm(y, 1.4), 1.2, .14, ()))
# --- wings: a leathery push of air, a snap of skin, a breath after ---
for i in range(4): n = int(.95 * SR); t = np.arange(n) / SR; q = 1 + .06 * (i - 1.5); push = band(brown(.95), 95, 620) * env(n, (0, 0), (.16 * q, 1), (.34, .5), (.95, 0)) ** 1.6; air = band(noise(.95), 350, 2600) * env(n, (0, 0), (.14 * q, .8), (.24, 1), (.8, 0), (.95, 0)) ** 2.2; skin = rec(f'swish-{[1, 3, 5, 7][i]}', .22 * q); flap = band(noise(.95), 180, 1400) * (np.sin(2 * np.pi * 27 * q * t) > .2) * env(n, (0, 0), (.2, .7), (.5, 0), (.95, 0)); y = mix(1.1, (norm(push), 0, 1), (norm(air), .02, .62), (skin, .05, .35), (norm(band(flap, 100, 900)), .03, .16)); save(f'wing{i + 1}', warm(y, 1.5))
# --- air: a broad rush that breathes, with a faint whistle across the horns ---
def rush(sec, lo, hi, rate): x = band(noise(sec), lo, hi); s = band(noise(sec), None, rate); s = s / np.abs(s).max(); return norm(x * (.75 + .5 * s))
sec = 17; loop('wind', mix(sec, (rush(sec, 90, 520, .7), 0, 1), (rush(sec, 400, 2200, 1.3), 0, .42), (rec('wind1', .8, 0, 17), 0, .30), (rush(sec, 2500, 7000, 2), 0, .07)), 14, .7)
# --- gulls ---
for i in (1, 2): save(f'gull{i}', echo(band(rec(f'Seagull_Ambient_{i}'), 500, 9000, 4), 1.4, .25))
for f in sorted(glob.glob(OUT + '/*.wav')): x, r = sf.read(f); P2 = np.abs(np.fft.rfft(x)) ** 2; c = np.cumsum(P2) / P2.sum(); q = np.fft.rfftfreq(len(x), 1 / r); print(f'{os.path.basename(f):13s} {len(x) / r:5.2f}s level {20 * np.log10(np.sqrt((x ** 2).mean())):6.1f} dB   half its energy below {q[np.searchsorted(c, .5)]:5.0f} Hz, 90% below {q[np.searchsorted(c, .9)]:5.0f} Hz')
