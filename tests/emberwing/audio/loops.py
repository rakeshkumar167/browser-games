"""Prepares the chase and fight music so it loops without a seam. Usage: python loops.py <first wing.wav> <determined pursuit.wav> <output folder>
Each file is the piece once through, then its first 4 seconds again with the ring of the ending underneath.
The game plays from 0 and loops from the end back to 4 s (see SCENES in audio.js)."""
import sys, numpy as np, soundfile as sf
SR = 44100; LEAD = 4 * SR; wing, pursuit, out = sys.argv[1:4]
for name, f, length, level in (('chase', wing, 24 * 4 * 60 / 112, .105), ('fight', pursuit, None, .125)):
    x, r = sf.read(f, always_2d=True); assert r == SR; L = round(length * SR) if length else len(x); again = x[:LEAD].copy(); ring = x[L:L + LEAD]; again[:len(ring)] += ring
    y = np.concatenate([x[:L], again]); y *= level / np.sqrt((y ** 2).mean()); k = np.abs(y).max(); y = np.tanh(y * 1.0) if k > .97 else y
    print(name, 'loop', round(L / SR, 4), 's, peak', round(float(np.abs(y).max()), 2), 'step at the seam', round(float(np.abs(y[L + LEAD - 1] - y[LEAD - 1]).max()), 5)); sf.write(f'{out}/{name}.wav', y, SR, subtype='PCM_16')
