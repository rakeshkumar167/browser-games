"""Builds CHRONO's music from the downloaded originals (addresses in CREDITS.md). macOS: uses afconvert. Needs numpy.
Usage: python build.py <folder of originals, named as in PICKS>      writes public/music
Each file is the tune once and then its first LEAD seconds again; src/audio/Music.ts loops from LEAD to the end."""
import sys, os, glob, struct, subprocess, tempfile, numpy as np
SR, LEAD, LEVEL, TOP = 44100, 1.0, .09, .7
PICKS = {'title': 'we-have-time', 'chasm': 'moongate', 'garden': 'yellow-flowers', 'hall': 'celestial-peace', 'works': 'mysterious-clock', 'water': 'underwater', 'void': 'somber-temple'}
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../public/music')
def run(*a): subprocess.run(a, check=True)
def read(path):
    b = open(path, 'rb').read(); i = 12
    while i < len(b):
        kind, n = b[i:i + 4], struct.unpack('<I', b[i + 4:i + 8])[0]
        if kind == b'data': return np.frombuffer(b[i + 8:i + 8 + n - n % 4], '<i2').reshape(-1, 2) / 32768.
        i += 8 + n + (n & 1)
for slot, name in PICKS.items():
    with tempfile.TemporaryDirectory() as tmp:
        wav = os.path.join(tmp, 'a.wav'); run('afconvert', '-f', 'WAVE', '-d', f'LEI16@{SR}', '-c', '2', glob.glob(os.path.join(sys.argv[1], name + '.*'))[0], wav); x = read(wav)
        on = np.where(np.abs(x).max(1) > .002)[0]; x = x[on[0]:on[-1] + 1].copy(); n = int(.012 * SR); ramp = np.linspace(0, 1, n)[:, None]; x[:n] *= ramp; x[-n:] *= ramp[::-1]
        gain = LEVEL / np.sqrt((x ** 2).mean()); x *= gain; over = np.abs(x) > TOP; x[over] = np.sign(x[over]) * (TOP + .28 * np.tanh((np.abs(x[over]) - TOP) / .28))
        y = np.concatenate([x, x[:int(LEAD * SR)]]); data = (y * 32767).astype('<i2').tobytes(); head = b'RIFF' + struct.pack('<I', 36 + len(data)) + b'WAVEfmt ' + struct.pack('<IHHIIHH', 16, 1, 2, SR, SR * 4, 4, 16) + b'data' + struct.pack('<I', len(data))
        open(wav, 'wb').write(head + data); path = os.path.join(OUT, slot + '.m4a'); run('afconvert', '-f', 'm4af', '-d', 'aac', '-q', '127', '-b', '96000', wav, path)
        print(f'{slot:7s} {name:18s} {len(x) / SR:5.0f} s  gain x{gain:.1f}  rounded {100 * over.mean():.3f}%  {os.path.getsize(path) / 1e6:.1f} MB')
