"""Builds Bite Club's music from the downloaded originals (addresses in bite-club/audio/CREDITS.md). macOS: uses afconvert.
Usage: python build.py <folder of originals, named as in TRACKS>     needs numpy
Writes the game's tunes to bite-club/audio and every candidate to listen/. To change a tune, change PICKS and run again."""
import sys, os, glob, struct, subprocess, tempfile, numpy as np
SR, LEAD, LEVEL = 44100, 1.0, .12
TRACKS = {   # slot: candidates, first is the default
    'menu':     ['childrens-march-theme', 'clownasaurus-rex', 'two-left-socks'],
    'park':     ['day-in-the-park', 'apple-cider'],
    'street':   ['urban-theme', 'summertown', 'which-brand-of-mustard'],
    'beach':    ['vintage-hawaii', 'funky-house', 'bossa-town'],
    'downtown': ['action-man', 'sideways-city', 'wednesday-night'],
    'night':    ['midnight-cruiser', 'night-prowler', 'raspberry-jam'],
}
PICKS = {slot: names[0] for slot, names in TRACKS.items()}
HERE = os.path.dirname(os.path.abspath(__file__)); GAME = os.path.join(HERE, '../../../bite-club/audio'); LISTEN = os.path.join(HERE, 'listen')

def run(*args): subprocess.run(args, check=True)
def read(path):
    b = open(path, 'rb').read(); i = 12
    while i < len(b):
        kind, n = b[i:i + 4], struct.unpack('<I', b[i + 4:i + 8])[0]
        if kind == b'data': return np.frombuffer(b[i + 8:i + 8 + n], np.int16).reshape(-1, 2) / 32768.
        i += 8 + n + (n & 1)
def prepare(source, tmp):
    """Trimmed of silence, brought to one loudness, peaks rounded off."""
    wav = os.path.join(tmp, 'in.wav'); run('afconvert', '-f', 'WAVE', '-d', f'LEI16@{SR}', '-c', '2', source, wav); x = read(wav)
    on = np.where(np.abs(x).max(1) > .004)[0]; x = x[on[0]:on[-1] + 1].copy(); n = int(.012 * SR); ramp = np.linspace(0, 1, n)[:, None]; x[:n] *= ramp; x[-n:] *= ramp[::-1]
    x *= LEVEL / np.sqrt((x ** 2).mean()); over = np.abs(x) > .7; x[over] = np.sign(x[over]) * (.7 + .28 * np.tanh((np.abs(x[over]) - .7) / .28)); return x
def encode(x, path, rate, tmp):
    wav = os.path.join(tmp, 'out.wav'); data = (np.clip(x, -1, 1) * 32767).astype('<i2').tobytes()
    head = b'RIFF' + struct.pack('<I', 36 + len(data)) + b'WAVEfmt ' + struct.pack('<IHHIIHH', 16, 1, 2, SR, SR * 4, 4, 16) + b'data' + struct.pack('<I', len(data))
    open(wav, 'wb').write(head + data); run('afconvert', '-f', 'm4af', '-d', 'aac', '-q', '127', '-b', str(rate), wav, path)

with tempfile.TemporaryDirectory() as tmp:
    for slot, names in TRACKS.items():
        for name in names:
            source = glob.glob(os.path.join(sys.argv[1], name + '.*'))[0]; x = prepare(source, tmp)
            encode(x, os.path.join(LISTEN, name + '.m4a'), 64000, tmp)
            if name == PICKS[slot]: encode(np.concatenate([x, x[:int(LEAD * SR)]]), os.path.join(GAME, slot + '.m4a'), 96000, tmp)
            print(f'{slot:9s} {name:26s} {len(x) / SR:6.1f} s', '  <- in the game' if name == PICKS[slot] else '')
