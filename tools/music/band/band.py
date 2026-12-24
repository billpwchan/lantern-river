# band.py: the ensemble. A Score collects who plays what and when; mix() seats the players, puts the room round them
# and returns stereo. Rhythm is loosened the way a small band is: each player has a habit of early or late, nobody
# plays two equal notes, and the tune leads by a hair.
import json, os, subprocess
import numpy as np
from scipy.signal import butter, sosfilt, sosfiltfilt, fftconvolve
import strings as S, winds as W

SR = 48000
HERE = os.path.dirname(os.path.abspath(__file__))
_m = json.loads(subprocess.run(['node', '-e', "import(process.argv[1]).then(m=>console.log(JSON.stringify({T:m.TUNES,U:m.TURN,P:m.PLAN,B:m.PLAN_B,C:m.CHORD})))",
                                os.path.join(HERE, '..', '..', '..', 'src', 'audio', 'tunes.js')], capture_output=True, text=True, check=True).stdout)
TUNES, TURN, PLAN, PLAN_B, CHORD = _m['T'], _m['U'], _m['P'], _m['B'], _m['C']


def line(k, level='bone', oct=0):
    q = TUNES[k] if k in TUNES else TURN[k]
    return [(n['at'], n['len'], n['midi'] + 12 * oct) for n in q['score'][level]]


# ---------------------------------------------------------------- struck things
def modes(f, a, d, dur, seed, drop=0.0, rise=0.0):
    n = int(dur * SR); t = np.arange(n) / SR; r = np.random.default_rng(seed); y = np.zeros(n)
    bend = 1 + drop * np.exp(-t / 0.03) + rise * (1 - np.exp(-t / 0.09))
    ph = np.cumsum(bend) / SR
    for fi, ai, di in zip(f, a, d): y += ai * np.sin(2 * np.pi * fi * ph + r.uniform(0, 0.5)) * np.exp(-t / di) * (1 - np.exp(-t / 0.0006))
    return die(y)


def die(y):
    g = int(.3 * len(y)); y[-g:] *= np.cos(np.linspace(0, np.pi / 2, g)) ** 2; return y


def hiss(dur, lo, hi, d, seed, a=0.0005):
    n = int(dur * SR); t = np.arange(n) / SR; r = np.random.default_rng(seed)
    return sosfilt(butter(2, [lo, hi], 'bandpass', fs=SR, output='sos'), r.standard_normal(n)) * np.exp(-t / d) * (1 - np.exp(-t / a))


def drum(vel, seed=0, f=88):
    # 堂鼓: ox hide on a wooden barrel; a harder stroke is brighter and bends further
    r = np.random.default_rng(seed); f = f * (1 + r.normal(0, 0.006))
    y = modes(f * np.array([1, 1.59, 2.14, 2.65, 3.16, 3.65]), np.array([1, .55, .32, .2, .12, .08]) * (0.5 + 0.7 * vel) ** np.arange(6), [.34, .2, .15, .11, .08, .06], 1.4, seed, drop=0.10 * vel)
    y[:int(.05 * SR)] += hiss(.05, 500, 3200, .006, seed) * 1.1 * vel
    return y * vel * 0.8


def ban(vel, seed=0):
    r = np.random.default_rng(seed); j = 1 + r.normal(0, 0.01)
    y = modes(np.array([1130, 2250, 2870, 4060]) * j, [.8, .4, .5, .25], [.022, .014, .011, .008], .2, seed)
    y[:int(.03 * SR)] += hiss(.03, 1500, 7000, .003, seed) * 1.2
    return y * vel * 0.5


def muyu(vel, seed=0, f=520):
    r = np.random.default_rng(seed); j = 1 + r.normal(0, 0.008)
    return modes(np.array([f, f * 1.52, f * 2.6, f * 4.3]) * j, [1, .3, .18, .08], [.055, .03, .018, .01], .35, seed, drop=.03) * vel * 0.7


def pengling(vel, seed=0, f=2349):
    # 碰铃: two small cups struck rim to rim, never quite in tune with each other
    return modes(np.array([f, f * 1.004, f * 2.71, f * 2.72, f * 5.1]), [1, .8, .32, .28, .1], [1.1, 1.0, .45, .42, .14], 3.6, seed) * vel * 0.28


def cymbal(vel, seed=0, dur=3.0):
    r = np.random.default_rng(seed); n = int(dur * SR); t = np.arange(n) / SR; y = np.zeros(n)
    f = np.exp(r.uniform(np.log(420), np.log(13000), 150)); d = 0.95 * (900 / np.maximum(f, 900)) ** 0.35 * r.uniform(.6, 1.3, 150)
    for fi, di in zip(f, d): y += np.sin(2 * np.pi * fi * t + r.uniform(0, 6)) * np.exp(-t / di) * (fi / 3000) ** 0.25
    y = y / 12 * (1 - np.exp(-t / 0.0015)) + hiss(dur, 3500, 15000, .22, seed) * .7
    return die(y) * vel * 0.45


def gong(vel, seed=0, dur=6.0, f=146.8):
    # 大锣: the low note first, then the bronze opens and the high partials bloom behind it
    r = np.random.default_rng(seed); n = int(dur * SR); t = np.arange(n) / SR; y = np.zeros(n)
    k = np.concatenate([[1, 1.003, 1.48, 2.01, 2.52, 2.99], np.sort(r.uniform(3.2, 24, 60))])
    for i, q in enumerate(k):
        bloom = 0.002 + 0.10 * min(q, 14) / 14 * (1.3 - vel); d = 2.6 / (1 + 0.16 * q)
        y += (1 / (1 + 0.42 * q)) * (1 - np.exp(-t / bloom)) * np.exp(-t / d) * np.sin(2 * np.pi * f * q * t * 1 + r.uniform(0, 6))
    y[:int(.08 * SR)] += hiss(.08, 200, 1800, .012, seed) * .6
    g = int(.4 * n); y[-g:] *= np.cos(np.linspace(0, np.pi / 2, g)) ** 2
    return y * vel * 0.34


# ---------------------------------------------------------------- the room
def room(rt=(2.3, 1.9, 1.25, 0.65), pre=0.016, seed=9, dur=2.8):
    # a courtyard open to the water: a few walls close by, then an even tail that darkens as it goes
    n = int(dur * SR); t = np.arange(n) / SR; r = np.random.default_rng(seed); h = np.zeros((n, 2))
    edges = [(60, 350), (350, 1600), (1600, 5000), (5000, 12000)]
    for c in range(2):
        for (lo, hi), T in zip(edges, rt):
            x = sosfilt(butter(2, [lo, hi], 'bandpass', fs=SR, output='sos'), r.standard_normal(n))
            h[:, c] += x * 10 ** (-3 * t / T) * (1 - np.exp(-t / 0.03))
        for k in range(9):
            d = int((pre * 0.4 + r.uniform(0.004, 0.055)) * SR); h[d:d + 40, c] += np.hanning(40) * r.choice([-1, 1]) * 1.6 * np.exp(-d / SR / 0.03)
    p = int(pre * SR); h = np.vstack([np.zeros((p, 2)), h])[:n]
    return h / np.sqrt((h ** 2).sum(0)).mean()


SEAT = {  # pan, how far back (0 front .. 1), late habit in ms, level
    'zheng': (-0.28, 0.15, 0, 1.0), 'pipa': (0.32, 0.18, -3, 0.95), 'yangqin': (-0.05, 0.4, 2, 0.7), 'qin': (-0.12, 0.2, 5, 1.1),
    'ruan': (0.18, 0.32, 4, 0.9), 'harm': (-0.2, 0.4, 0, 0.7), 'bell': (0.05, 0.6, 0, 0.55),
    'dizi': (0.45, 0.32, 6, 1.0), 'xiao': (-0.5, 0.32, 14, 1.15), 'erhu': (0.12, 0.25, 8, 1.0), 'sheng': (0.0, 0.7, 0, 0.75),
    'drum': (0.08, 0.55, 0, 1.0), 'ban': (0.4, 0.45, 0, 0.6), 'muyu': (-0.42, 0.45, 0, 0.55), 'pengling': (-0.3, 0.55, 0, 0.6),
    'cymbal': (0.25, 0.65, 0, 0.7), 'gong': (-0.05, 0.7, 0, 1.0),
}


class Score:
    def __init__(self, beat, seed=1):
        # beat: seconds at a beat (a number of quarter notes from the start), a function or a tempo
        self.T = beat if callable(beat) else (lambda b: b * 60 / beat)
        self.ev = []; self.lines = []; self.r = np.random.default_rng(seed); self.seed = seed

    def hit(self, kind, b, midi=None, vel=0.7, loose=0.007, **k):
        t = self.T(b) + SEAT[kind][2] / 1000 + self.r.normal(0, loose)
        self.ev.append((max(0, t), kind, midi, float(np.clip(vel * (1 + self.r.normal(0, 0.06)), 0.03, 1.4)), k))

    def tune(self, kind, notes, b0, vel=0.75, accent=0.14, double=0, roll=False):
        # a plucked player on a written line (semiquavers) from beat b0
        for i, (u, l, m) in enumerate(notes):
            v = vel * (1 + (accent if u % 8 == 0 else accent * 0.4 if u % 4 == 0 else -accent))
            b = b0 + u / 4
            if roll and l >= 6:
                # 轮指 / 摇指: a held note on a plucked string is many small strokes that swell
                n = int((self.T(b + l / 4) - self.T(b)) / 0.068)
                for j in range(n):
                    q = j / max(1, n - 1); self.hit(kind, b + l / 4 * j / n, m, v * (0.95 if j == 0 else 0.34 + 0.30 * np.sin(np.pi * q)), 0.004)
            else:
                self.hit(kind, b, m, v)
                if double and (u % 8 == 0 or l >= 4): self.hit(kind, b, m - 12 * double, v * 0.6, 0.004)

    def sing(self, kind, notes, b0, vel=1.0, tail=0.9, swell=None):
        self.lines.append((kind, notes, b0, vel, tail, swell))

    def pad(self, b0, bars, plan, vel=0.6, low=False, first=0):
        for i in range(bars):
            c = CHORD[plan[(first + i) % 8]]; root = 62 + c['root']
            ch = [root + 7 if root < 62 else root, root + 12, root + 19 if root + 19 < 84 else root + 7]
            if low: ch = [root] + ch
            self.ev.append((self.T(b0 + i * 2) - 0.06, 'sheng', tuple(ch), vel * (1 + 0.05 * self.r.normal()), dict(dur=self.T(b0 + i * 2 + 2) - self.T(b0 + i * 2) + 0.05)))

    def bass(self, kind, b0, bars, plan, vel=0.6, walk=True, first=0):
        for i in range(bars):
            r = 38 + (CHORD[plan[(first + i) % 8]]['root'] + 12 if CHORD[plan[(first + i) % 8]]['root'] < -1 else CHORD[plan[(first + i) % 8]]['root'])
            self.hit(kind, b0 + 2 * i, r if r >= 45 or kind == 'zheng' else r + 12, vel)
            if walk: self.hit(kind, b0 + 2 * i + 1, r + (7 if r + 7 < 58 else -5), vel * 0.62)

    def arp(self, kind, b0, bars, plan, vel=0.4, pat=(0, 1, 2, 3, 4, 3, 2, 1), step=0.5, base=62, first=0):
        n = int(2 / step)
        for i in range(bars):
            c = CHORD[plan[(first + i) % 8]]['tones']
            for j in range(n):
                k = pat[j % len(pat)]
                if k is None: continue
                self.hit(kind, b0 + 2 * i + j * step, base + c[k], vel * (1.15 if j == 0 else 0.9 if j * step % 1 == 0 else 0.75))

    def gliss(self, b0, b1, lo, hi, vel=0.5, kind='zheng'):
        # 刮奏: the nail drawn across the open strings
        P = [m for m in range(36, 92) if (m - 62) % 12 in (0, 2, 4, 7, 9)]
        s = [m for m in P if min(lo, hi) <= m <= max(lo, hi)]; s = s if hi > lo else s[::-1]
        for i, m in enumerate(s):
            q = i / max(1, len(s) - 1); self.hit(kind, b0 + (b1 - b0) * q ** 0.85, m, vel * (0.55 + 0.6 * q), 0.002)

    # how far below the loudest player each one sits, by ear's weight; an arrangement names its lead and exceptions
    REL = dict(zheng=-5, pipa=-6, yangqin=-9, qin=-7, ruan=-9, harm=-14, bell=-9, dizi=-5, xiao=-6, erhu=-6, sheng=-6,
               drum=-9, ban=-15, muyu=-16, pengling=-15, cymbal=-14, gong=-10)

    def mix(self, dur, wet=0.15, stems=False, rel=None):
        n = int(dur * SR); R = room(); tracks = {}
        send = np.zeros((n, 2)); dry = np.zeros((n, 2))
        def put(kind, y, t, vel):
            i = int(t * SR)
            if i >= n: return
            y = y[:n - i]; pan, back, _, lv = SEAT[kind]
            tr = tracks.setdefault(kind, np.zeros(n)); tr[i:i + len(y)] += y * vel * lv
        cache = {}
        for j, (t, kind, m, vel, k) in enumerate(self.ev):
            if kind == 'sheng': put(kind, W.sheng(m, k['dur'], j, min(1, vel + .2)), t, vel); continue
            if kind == 'bell': put(kind, S.bell(m, hard=min(1, vel), seed=j % 3) * 0.16, t, vel); continue
            if m is None or kind in ('drum', 'gong'):
                f = globals()[kind]; a = {} if m is None else {'f': 440 * 2 ** ((m - 69) / 12)}
                put(kind, f(min(1.2, vel), j % 5 + 1, **a) * 0.42, t, 1); continue
            # soft and strong strings, blended by the stroke; a light finger is also a duller one
            hard = np.clip((vel - 0.30) / 0.5, 0, 1); key = (kind, m)
            if key not in cache: cache[key] = [level(S.voice(kind, m, s)) for s in ((0, 1) if kind != 'harm' else (0, 0))]
            a, b = cache[key]; y = a * np.sqrt(1 - hard) + b * np.sqrt(hard) if 0 < hard < 1 else (b if hard else a)
            if self.r.random() < 0.7: y = S.shift(y[:int(min(len(y), 4 * SR))], 2 ** (self.r.normal(0, 2.0) / 1200)) if len(self.ev) < 0 else y
            put(kind, y, t, vel)
        for j, (kind, notes, b0, vel, tail, swell) in enumerate(self.lines):
            t0 = self.T(b0); p = W.perform(notes, lambda u, b0=b0, t0=t0: self.T(b0 + u / 4) - t0, kind, self.seed + j, 1.0, tail)
            if swell: q = len(p['amp']); p['amp'] = p['amp'] * np.interp(np.arange(q) / q, [0, 1], swell)
            put(kind, W.sound(p), t0 + SEAT[kind][2] / 1000, vel)
        rel = {**self.REL, **(rel or getattr(self, 'rel', {}))}
        for kind in tracks: tracks[kind] = tracks[kind] * 10 ** ((-20 + rel[kind] - loud(tracks[kind])) / 20)
        out = {}
        for kind, y in tracks.items():
            pan, back, _, _ = SEAT[kind]; a = (pan + 1) * np.pi / 4
            if back > 0.3: y = sosfilt(butter(1, 11000 - 6000 * back, 'lowpass', fs=SR, output='sos'), y)
            st = np.stack([np.cos(a) * y, np.sin(a) * y], 1) * (1 - 0.35 * back)
            # the far ear hears it a moment later
            d = int(abs(pan) * 0.00035 * SR)
            if d: c = 0 if pan > 0 else 1; st[d:, c] = st[:-d, c]
            out[kind] = (st, y * (0.55 + 0.7 * back)); dry += st; send += np.stack([y, y], 1) * (0.55 + 0.7 * back) * np.array([1.1 - 0.3 * max(pan, 0), 1.1 + 0.3 * min(pan, 0)])
        verb = np.stack([fftconvolve(sosfilt(butter(1, 170, 'highpass', fs=SR, output='sos'), send[:, c]), R[:, c])[:n] for c in range(2)], 1)
        y = dry + wet * verb
        return (y, out) if stems else y


def level(y):
    # equal weight for every note: its first 0.3 s through the ear's own curve
    e = sosfilt(butter(1, [300, 5000], 'bandpass', fs=SR, output='sos'), y[:int(.3 * SR)])
    return y / (np.sqrt((e ** 2).mean()) + 1e-9) * 0.05


def master(y, lufs=-18.0, peak=-1.5):
    y = sosfiltfilt(butter(2, 32, 'highpass', fs=SR, output='sos'), y, axis=0)
    y = y * 10 ** ((lufs - loud(y)) / 20)
    # soft shoulder on the peaks only
    c = 10 ** (peak / 20); k = 0.7 * c; a = np.abs(y); over = a > k
    y[over] = np.sign(y[over]) * (k + (c - k) * np.tanh((a[over] - k) / (c - k)))
    return y


def loud(y):
    # BS.1770 integrated loudness
    from scipy.signal import lfilter
    if y.ndim == 1: y = y[:, None]
    b1, a1 = [1.53512485958697, -2.69169618940638, 1.19839281085285], [1, -1.69065929318241, 0.73248077421585]
    b2, a2 = [1, -2, 1], [1, -1.99004745483398, 0.99007225036621]
    z = lfilter(b2, a2, lfilter(b1, a1, y, axis=0), axis=0); w = int(.4 * SR); h = int(.1 * SR)
    P = np.array([(z[i:i + w] ** 2).mean(0).sum() for i in range(0, max(1, len(z) - w), h)]); L = -0.691 + 10 * np.log10(P + 1e-12)
    g = P[L > -70]
    if not len(g): return -99.0
    g = g[(-0.691 + 10 * np.log10(g)) > -0.691 + 10 * np.log10(g.mean()) - 10]; return float(-0.691 + 10 * np.log10(g.mean()))
