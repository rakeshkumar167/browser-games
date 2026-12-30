"""Five more pieces for the same recorded orchestra as score.py, to choose from. Not used by the game (yet).
Usage: python moods.py <folder of samples> <output folder>"""
import sys, os, numpy as np, soundfile as sf
import score as S
from score import Track, midi, finish, kettle, CH, SR, vln, vla, vcl, cbs, vcs, vls, hrn, tbn, tba, flt, obo, hrp, big, low, soft, ten, swell, crash, gong
rng = np.random.default_rng(11); hum = lambda s=.008: rng.normal(0, s)
NOTE = dict(C=0, D=2, E=4, F=5, G=7, A=9, B=11)

def chord(name):
    """'Bbm' -> bass note and three middle notes, kept close together so the voices move little."""
    r = NOTE[name[0]]; k = name[1:]
    if k[:1] == 'b': r -= 1; k = k[1:]
    elif k[:1] == '#': r += 1; k = k[1:]
    third = 3 if k == 'm' else 5 if k == 'sus' else 4; bass = 36 + r % 12; bass -= 12 if bass > 43 else 0
    return bass, sorted(55 + (r + i - 55) % 12 for i in (0, third, 7))
class Piece:
    def __init__(s, bpm, bars, beats=4, tail=4.): s.b = 60 / bpm; s.bar = s.b * beats; s.len = bars * s.bar + tail; s.t = Track(s.len); s.chords = []; s.beats = beats
    def form(s, text): s.chords = [chord(c) for c in text.split()]; return enumerate(s.chords)
    def play(s, v, m, t, d, vel, rel=.3, att=0., pan=None, send=.4): s.t.put(v.note(m, d, vel, rel, att), max(0, t + hum()), v.pan if pan is None else pan, 1, send)
    def tune(s, v, text, start, vel, up=0, rel=.3, att=.04, send=.5, pan=None):
        t = start
        for w in text.split():
            n, d = w.split(':'); d = float(d) * s.b
            if n not in ('r', '|'): s.play(v, midi(n) + up, t, d * .98, vel * (1.1 if d > 1.4 * s.b else 1), rel, att, pan, send)
            t += d
    def hit(s, h, t, vel, d=2., pan=0., rate=1.): s.t.put(h.note(0, d, vel, rate), max(0, t + hum(.004)), pan, 1, .35)
    def rise(s, t, vel=.4): s.t.put(swell.note(0, 6, vel), max(0, t - len(swell.x[0]) / SR * .82), .3, 1, .35)
    def pad(s, b, bass, tri, vel, high=0.):
        t, d = b * s.bar, s.bar + .15
        for m in tri: s.play(vla, m, t - .1, d, .34 * vel, .7, .5)
        s.play(vcl, bass + 12, t - .08, d, .5 * vel, .7, .4); s.play(cbs, bass if bass > 28 else bass + 12, t - .06, d, .4 * vel, .6, .3)
        if high:
            for m in tri[1:]: s.play(vln, m + 12, t - .12, d, .24 * high, .9, .9, None, .6)

def thermals():
    """Calm and wide: harp ripples, a flute high up, strings that barely move."""
    p = Piece(63, 16)
    for b, (bass, tri) in p.form('D A Bm G D A G A  Bm G D A G Em A D'):
        p.pad(b, bass, tri, .85, 0 if b < 4 else .8 if b < 8 else 1.1)
        for i, m in enumerate([bass + 24, tri[0] + 12, tri[1] + 12, tri[2] + 12, tri[0] + 24, tri[2] + 12, tri[1] + 12, tri[0] + 12]): p.play(hrp, m, b * p.bar + i * p.b / 2, 2.2, .42 if i == 0 else .28, 1, 0, None, .6)
    a = 'A5:3 F#5:1 | E5:3 r:1 D5:1 F#5:1 B5:2 A5:3 r:1 F#5:1.5 G5:.5 A5:2 C#6:2 B5:1 A5:1 B5:3 G5:1 A5:4'.replace('| ', '')
    p.tune(flt, a, 0, .5, 0, .6, .08, .7); c = 'D6:2 C#6:1 B5:1 B5:3 D6:1 A5:2 F#5:2 E5:3 A5:1 B5:2 D6:2 G5:2 B5:2 A5:2 E5:2 D5:4'
    p.tune(vln, c, 8 * p.bar, .5, 0, .5, .15, .6); p.tune(hrn, c, 8 * p.bar, .32, -12, .5, .08, .7); p.rise(8 * p.bar, .16); return p

def glen():
    """A lilting dance in six-eight: oboe and flute over harp and hand drums."""
    p = Piece(208, 32, 6)
    for b, (bass, tri) in p.form('Dm Dm C C Dm Dm Am Am  Dm Dm C C F C Dm Dm  F F C C Gm Gm Dm Dm  F F C C Bb C Dm Dm'):
        full = b >= 8; t = b * p.bar
        for i, m in enumerate([bass + 12, tri[0], tri[1], tri[2], tri[1], tri[0]]): p.play(hrp, m + (12 if i else 0), t + i * p.b, 1.4, .5 if i == 0 else .3 if i == 3 else .22, .7)
        if b % 2 == 0:
            p.play(vcl, bass + 12, t - .05, p.bar * 2, .42 if full else .28, .5, .2); p.play(vcl, bass + 19, t - .05, p.bar * 2, .25, .5, .2)
            if b >= 16: [p.play(vla, m, t - .08, p.bar * 2 + .1, .3, .6, .3) for m in tri]
        if full: p.hit(soft, t, .5, 1.); p.hit(ten, t + 3 * p.b, .36, .7, -.2); p.hit(ten, t + 5 * p.b, .22, .5, -.2)
        if b >= 16: p.hit(ten, t + 2 * p.b, .16, .4, .2); p.play(cbs, bass if bass > 28 else bass + 12, t, p.b * 2.5, .4, .2)
    a = 'D5:2 E5:1 F5:2 G5:1 A5:3 D5:3 G5:2 E5:1 C5:2 E5:1 G5:3 E5:3 F5:2 E5:1 D5:2 F5:1 A5:2 G5:1 F5:2 D5:1 E5:3 C5:2 E5:1 A4:6'
    b = 'D5:2 E5:1 F5:2 G5:1 A5:3 D6:3 C6:2 G5:1 E5:2 G5:1 C6:3 G5:3 A5:2 F5:1 C5:2 F5:1 G5:2 E5:1 C5:2 E5:1 D5:6 D5:6'
    c = 'C6:3 A5:2 F5:1 A5:3 C6:3 G5:2 E5:1 C5:2 E5:1 G5:6 Bb5:3 G5:2 D5:1 G5:2 A5:1 Bb5:3 A5:2 F5:1 D5:2 F5:1 A5:6'
    d = 'C6:2 A5:1 F5:2 A5:1 C6:3 F6:3 E6:2 C6:1 G5:2 C6:1 E6:6 D6:3 Bb5:2 F5:1 E5:2 G5:1 C6:3 D6:6 D5:6'
    p.tune(obo, a, 0, .36, 0, .15, .02); p.tune(flt, b, 8 * p.bar, .58, 0, .15, .02); p.tune(obo, b, 8 * p.bar, .2, -12, .15, .02)
    p.tune(vln, c, 16 * p.bar, .5, 0, .25, .06); p.tune(flt, c, 16 * p.bar, .42, 0, .15, .02); p.tune(vln, d, 24 * p.bar, .55, -12, .25, .06); p.tune(flt, d, 24 * p.bar, .5, 0, .15, .02); return p

def firstwing():
    """Heroic and bright: horns carry the tune, strings gallop, cymbals open it out."""
    p = Piece(112, 24)
    for b, (bass, tri) in p.form('D D C G D D C A  Bm G D A Bm G Em A  D C G D Bb C D D'):
        t = b * p.bar; e = p.b / 2; loud = 1.25 if b >= 16 else 1
        if b < 23:
            for i in range(8): p.play(vcs, bass + 12 + (12 if i in (3, 6) else 0), t + i * e, .26, (.62 if i in (0, 3, 6) else .36) * loud, .12)
            for i in range(16): p.play(vls, [tri[0], tri[1], tri[2], tri[1]][i % 4] + 12, t + i * e / 2, .13, (.36 if i % 4 == 0 else .2) * loud, .08)
        p.pad(b, bass, tri, .7 * loud, .9 if b >= 8 else 0)
        if b >= 4: p.hit(soft, t, .7); p.hit(ten, t + 3 * e, .34, .7, -.2); p.hit(ten, t + 6 * e, .4, .7, -.2); p.hit(ten, t + 7 * e, .3, .7, -.2)
        if b >= 16:
            p.hit(big, t, .6, 1.4); kettle(p.t, bass if bass >= 38 else bass + 12, t, .6); p.play(tba, bass if bass > 33 else bass + 12, t, p.bar, .42, .3)
            for m in tri: p.play(tbn, m, t, p.bar * .95, .28, .3)
    a = 'D4:1.5 A4:.5 A4:2 F#4:1 G4:1 A4:2 G4:1.5 E4:.5 C4:2 D4:1 G4:1 B4:2 A4:1.5 D5:.5 D5:2 F#4:1 A4:1 D5:2 E5:1.5 D5:.5 C5:1 G4:1 A4:4'
    b = 'D5:2 F#5:2 G5:1.5 F#5:.5 D5:2 F#5:1 E5:1 D5:1 A4:1 C#5:3 r:1 D5:2 F#5:2 B5:1.5 A5:.5 G5:2 G5:1 F#5:1 E5:1 G5:1 A5:4'
    c = 'D5:1.5 A5:.5 A5:2 G5:1.5 E5:.5 C5:2 D5:1 G5:1 B5:2 A5:3 F#5:1 F5:1.5 Bb5:.5 D6:2 E6:2 C6:2 D6:4 D6:4'
    p.tune(hrn, a, 0, .62, 0, .3, .02); p.tune(vln, b, 8 * p.bar, .6, 0, .35, .08); p.tune(hrn, b, 8 * p.bar, .5, -12, .35, .04)
    for v, u, x in ((vln, 0, .62), (hrn, -12, .8), (tbn, -24, .4), (vln, -12, .4)): p.tune(v, c, 16 * p.bar, x, u, .4, .04)
    for b in (8, 16, 22): p.rise(b * p.bar, .4); p.hit(crash, b * p.bar, .55, 4, .3)
    return p

def warband():
    """The hunt at full tilt: fast, driven by drums and low brass, no rest."""
    p = Piece(144, 32); e = p.b / 2
    for b, (bass, tri) in p.form('Dm Dm Bb C Dm Dm Bb A  Dm Dm F C Gm Bb A A  Dm Eb Dm C Bb Gm A A  Dm Bb F C Gm Eb A Dm'):
        t = b * p.bar; loud = 1.15 if b >= 16 else .85 if b < 4 else 1; R = bass if bass >= 34 else bass + 12
        for i, m in enumerate([0, 0, 12, 0, 0, 13 if b % 4 == 3 else 12, 7, 12]): p.play(vcs, bass + 12 + m, t + i * e, .22, (.75 if i in (0, 3, 6) else .45) * loud, .1)
        for i in (0, 3, 6): p.hit(big, t + i * e, (.75 if i == 0 else .5) * loud, 1.2, .1); p.play(cbs, R, t + i * e, .25, .45, .15)
        if b >= 4:
            for i in range(16): p.play(vls, [tri[0], tri[2], tri[1], tri[2]][i % 4] + 12, t + i * e / 2, .1, (.44 if i % 4 == 0 else .22) * loud, .07)
            for i in (2, 5, 7) if b % 4 < 3 else (2, 4, 5, 6, 7): p.hit(ten, t + i * e, .5 * loud, .6, -.25)
        if b >= 8:
            p.hit(low, t, .55, 1.8); kettle(p.t, R if R >= 38 else R + 12, t, .6, 1.4)
            for i, d in ((0, 1.2), (3, 1.2), (6, 1.6)):
                for m in (R + 12, R + 19, tri[1]): p.play(tbn, m, t + i * e, d * e, .34 * loud, .13)
                p.play(tba, R, t + i * e, d * e, .5 * loud, .13)
    a = 'D4:3 F4:1 F4:2 D4:2 F4:3 D4:1 E4:2 G4:2 Bb4:4 F4:2 D4:2 C#5:2 A4:2 A4:4'
    c = 'D5:4 Eb5:4 D5:2 A4:2 C5:4 D5:2 F5:2 Bb4:4 A4:2 C#5:2 E5:4'.replace('Eb', 'D#'); d = 'F5:3 D5:1 F5:2 Bb5:2 A5:4 G5:2 E5:2 G5:3 D5:1 G5:4 E5:2 C#5:2 D5:4'
    for q, x in ((8, a), (16, c), (24, d)): p.tune(hrn, x, q * p.bar, .8, 0 if q == 8 else -12, .25, .02); p.tune(tbn, x, q * p.bar, .42, -12 if q == 8 else -24, .25, .02)
    p.tune(vln, c, 16 * p.bar, .5, 0, .3, .05); p.tune(vln, d, 24 * p.bar, .6, 0, .3, .05); p.tune(vln, d, 24 * p.bar, .4, 12, .3, .05)
    for b in (4, 8, 16, 24): p.hit(crash, b * p.bar, .6, 4, .3); p.rise(b * p.bar, .45)
    p.hit(gong, 31 * p.bar, .5, 5); return p

def oldone():
    """Something ancient wakes: slow, low and dark, for an Elder."""
    p = Piece(60, 16)
    for b, (bass, tri) in p.form('Dm Dm Eb Dm Dm Cm Eb A  Dm Bb Eb Dm Gm Eb A Dm'):
        t = b * p.bar; g = .8 if b < 4 else 1.1; p.pad(b, bass, tri, g, .7 if b >= 8 else 0); R = bass if bass >= 34 else bass + 12
        for i, v in ((0, .7), (2.5, .3), (3, .5)): p.hit(low, t + i * p.b, v * g, 2.4); kettle(p.t, R if R >= 38 else R + 12, t + i * p.b, v * .7, 2)
        p.play(tba, R, t, p.bar * .95, .4 * g, .5, .15)
        if b >= 4: [p.play(tbn, m, t + .02, p.bar * .95, .26 * g, .5, .2) for m in (R + 12, R + 19)]
        if b >= 8:
            for i in range(8): p.play(vcs, bass + 12, t + i * p.b / 2, .3, .4 if i % 2 == 0 else .26, .15)
            p.hit(big, t, .5, 1.6)
    p.tune(hrn, 'A3:3 D4:1 D4:4 D#4:3 D4:1 D4:4 A3:2 D4:1 F4:1 G4:3 D#4:1 D#4:2 G4:2 C#4:4', 0, .6, 0, .5, .08)
    x = 'D5:3 F5:1 F5:2 D5:2 G5:2 D#5:2 D5:4 G5:2 Bb5:2 A#5:1 G5:1 D#5:2 C#5:2 E5:2 D5:4'; p.tune(vln, x, 8 * p.bar, .5, 0, .5, .15); p.tune(hrn, x, 8 * p.bar, .7, -12, .5, .06); p.tune(tbn, x, 8 * p.bar, .36, -24, .5, .06)
    p.hit(gong, 0, .5, 6); p.hit(gong, 8 * p.bar, .8, 6); p.hit(crash, 8 * p.bar, .5, 4, .3); p.rise(8 * p.bar, .5); p.hit(gong, 15 * p.bar, .5, 6); return p

if __name__ == '__main__':
    for f in (thermals, glen, firstwing, warband, oldone):
        p = f(); y = finish(p.t, p.len); y *= .085 / np.sqrt((y ** 2).mean()); k = np.abs(y).max(); y = y / max(1, k / .95); sf.write(f'{sys.argv[2]}/{f.__name__}.wav', y, SR, subtype='PCM_16'); print(f.__name__, round(p.len, 1), 's  peak', round(float(k), 2))
