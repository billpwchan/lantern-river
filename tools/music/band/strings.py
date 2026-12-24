# strings.py: the plucked and struck voices of the town's band.
# Source: recorded plucks of a đàn tranh (VCSL, Sam Gossner, CC0), the zheng's nearest relative, three strengths on
# sixteen strings. Every voice below starts from a real pluck, so its inharmonicity, its two-stage decay and the pitch
# that sags after a hard stroke are the string's own; what is changed is what differs between the instruments: which
# string, how fast each band dies, the body it stands on, and what strikes it.
import os
import numpy as np, soundfile as sf
from functools import lru_cache
from scipy.signal import butter, sosfiltfilt, sosfilt, fftconvolve, hilbert, resample

SR = 48000
SRC = os.environ.get('TRANH', 'dantranh')  # the Đàn tranh folder of VCSL (CC0): github.com/sgossner/VCSL
NAMES = ['B1', 'C#2', 'D#2', 'F#2', 'G#2', 'B2', 'C#3', 'D#3', 'F#3', 'G#3', 'B3', 'C#4', 'D#4', 'F#4', 'G#4', 'B4']
MIDI = [47, 49, 51, 54, 56, 59, 61, 63, 66, 68, 71, 73, 75, 78, 80, 83]


def f0_of(y, sr, near, t0=0.25, t1=1.1):
    # the pitch it settles on, by the phase the first partial turns through between two windows
    n = int(0.25 * sr)
    fr = np.arange(near * 0.97, near * 1.03, near * 0.0002)
    a = y[int(t0 * sr): int(t1 * sr)]
    if len(a) < n: a = np.pad(a, (0, n - len(a)))
    w = np.hanning(len(a)); t = np.arange(len(a)) / sr
    best = [abs(np.dot(a * w, np.exp(-2j * np.pi * f * t))) for f in fr[::8]]
    c = fr[::8][int(np.argmax(best))]
    fine = np.arange(c - near * 0.002, c + near * 0.002, near * 0.00004)
    best = [abs(np.dot(a * w, np.exp(-2j * np.pi * f * t))) for f in fine]
    return float(fine[int(np.argmax(best))])


@lru_cache(None)
def pluck(i, layer):
    n = NAMES[i]
    if n == 'C#3' and layer == 'mf': layer = 'f'  # that take slides under the finger
    p = os.path.join(SRC, f'{n}_{layer}_1.wav')
    if not os.path.exists(p): p = os.path.join(SRC, f'{n.lower()}_{layer}_1.wav')
    if not os.path.exists(p): p = os.path.join(SRC, f'{n}_f_1.wav')
    y, sr = sf.read(p)
    e = np.abs(y)
    on = int(np.argmax(e > 0.06 * e.max()))
    y = y[max(0, on - int(0.0015 * sr)):]
    near = 440 * 2 ** ((MIDI[i] - 69) / 12)
    # some files are named a string away from what they sound: find the string first
    cand = [near * 2 ** (k / 12) for k in (-2, -1, 0, 1, 2)]
    N = 1 << 16; s = np.pad(y[int(.1 * sr):int(.1 * sr) + N], (0, max(0, N - len(y[int(.1 * sr):int(.1 * sr) + N]))))
    P = np.abs(np.fft.rfft(s * np.hanning(N), 2 * N)); fr = np.fft.rfftfreq(2 * N, 1 / sr)
    def score(c): return sum(P[(fr > c * k * 0.985) & (fr < c * k * 1.015)].max() for k in range(1, 6))
    near = max(cand, key=score)
    f = f0_of(y, sr, near)
    y = settle(y, sr, f)
    y = y / (np.sqrt((y[:int(.4 * sr)] ** 2).mean()) + 1e-9) * 0.1
    return y, sr, f


def sag(y, sr, f):
    # how sharp a stroke starts and how fast it comes down: cents(t) = c exp(-t / tau), read off the first partial
    b = sosfiltfilt(butter(2, [f * 0.80, f * 1.25], 'bandpass', fs=sr, output='sos'), y[:int(1.4 * sr)])
    n = 1
    if np.abs(b[int(.05 * sr):int(.4 * sr)]).mean() < 0.12 * np.abs(y[int(.05 * sr):int(.4 * sr)]).mean():
        # a string whose first partial is weak shows it better on the second
        n = 2; b = sosfiltfilt(butter(2, [2 * f * 0.88, 2 * f * 1.12], 'bandpass', fs=sr, output='sos'), y[:int(1.4 * sr)])
    a = hilbert(b); w = np.abs(a) ** 2; ph = np.unwrap(np.angle(a)); h = int(.012 * sr)
    t = np.arange(h, len(b) - h, h // 2); fi = (ph[t + h] - ph[t - h]) / (2 * h) * sr / 2 / np.pi / n
    c = 1200 * np.log2(np.clip(fi, f * .8, f * 1.25) / f); s = t / sr; ok = (s > .012) & (s < 1.2) & (np.abs(c) < 180); w = w[t] / w.max()
    best = (1e18, 0, .1)
    for tau in (.03, .05, .08, .12, .18, .27, .4, .6):
        e = np.exp(-s / tau); q = w * ok; k = (q * e * c).sum() / ((q * e * e).sum() + 1e-12); err = (q * np.minimum(np.abs(c - k * e), 40) ** 2).sum()
        if err < best[0]: best = (err, k, tau)
    return best[1], best[2]


def early(y, sr, f):
    # how sharp the first tenth of a second sounds, in cents: a run of semiquavers is made of nothing else
    a = y[int(.015 * sr):int(.095 * sr)]; w = np.hanning(len(a)); t = np.arange(len(a)) / sr; c = np.arange(-140, 141, 3)
    return int(c[np.argmax([sum(abs(np.dot(a * w, np.exp(-2j * np.pi * k * f * 2 ** (q / 1200) * t))) for k in (1, 2, 3)) for q in c])])


def settle(y, sr, f):
    # these strings are light and were struck hard: some start a quarter-tone sharp, which a slow note forgives and a
    # run of semiquavers does not. The sag is played out of them, all but a few cents, because a string has it
    best = (abs(early(y, sr, f) - 5), y)
    for _ in range(4):
        c, tau = sag(y, sr, f)
        if abs(c) <= 9: break
        c = float(np.clip(c - np.sign(c) * 6, -40, 200))
        t = np.arange(len(y)) / sr; pos = np.cumsum(2 ** (-c * np.exp(-t / tau) / 1200))
        pos = pos - pos[0]; y = warp(y, pos[pos < len(y) - 8])
        e = abs(early(y, sr, f) - 5)
        if e < best[0]: best = (e, y)
    return best[1]


def warp(y, pos):
    # read y at fractional places, eight-point windowed sinc
    i = np.floor(pos).astype(int); a = pos - i; out = np.zeros(len(pos)); z = np.pad(y, (4, 8))
    for k in range(-3, 5):
        x = a - k; out += z[i + 4 + k] * np.sinc(x) * np.cos(np.pi * x / 9) ** 2
    return out


def shift(y, ratio):
    # play it back faster by ratio, band-limited
    n = len(y); m = int(round(n / ratio))
    return resample(np.pad(y, (0, 256)), int(round((n + 256) / ratio)))[:m]


def string(midi, layer, off=0):
    # the recorded string nearest to midi (off: another string, that many strings away), at the pitch asked for
    i = int(np.argmin([abs(m - midi) for m in MIDI]))
    i = max(0, min(len(MIDI) - 1, i + off))
    y, sr, f = pluck(i, layer)
    return shift(y, 440 * 2 ** ((midi - 69) / 12) / f * sr / SR)


BANDS = [0, 260, 520, 1040, 2080, 4160, 8320]


def split(y):
    out = []; rest = y
    for f in BANDS[1:]:
        lo = sosfiltfilt(butter(2, f, 'lowpass', fs=SR, output='sos'), rest)
        out.append(lo); rest = rest - lo
    return out + [rest]


def shape(y, gain, decay, hold=0.0):
    # per band: gain in dB, extra decay in dB per second (negative rings longer), counted from `hold`
    t = np.maximum(np.arange(len(y)) / SR - hold, 0)
    out = np.zeros(len(y))
    for b, g, d in zip(split(y), gain, decay):
        k = -d * t if d >= 0 else np.minimum(-d * t, -d * 2.2)
        out += b * 10 ** ((g + k) / 20)
    return out


def body(modes, mix, seed, density=0.0):
    # the wooden box: a handful of low modes and a dense short cloud above them
    r = np.random.default_rng(seed); n = int(0.18 * SR); t = np.arange(n) / SR
    h = np.zeros(n)
    for f, q, a in modes: h += a * np.sin(2 * np.pi * f * t + r.uniform(0, 0.6)) * np.exp(-np.pi * f / q * t)
    if density:
        c = r.standard_normal(n) * np.exp(-t / 0.012)
        h += density * sosfilt(butter(2, [500, 5200], 'bandpass', fs=SR, output='sos'), c)
    h /= np.abs(np.fft.rfft(h, 1 << 15)).max()
    return lambda y: y + mix * fftconvolve(y, h)[:len(y)]


BODY = {
    # soundboards: paulownia over a long box; the pipa's small hard belly; the ruan's round one; the qin's lacquer
    'zheng': body([(98, 14, 1.0), (172, 18, 1.0), (246, 20, 0.8), (355, 22, 0.6), (520, 24, 0.45), (760, 26, 0.3)], 0.55, 1, 0.5),
    'pipa': body([(310, 12, 0.6), (455, 14, 1.0), (612, 15, 1.0), (840, 16, 0.8), (1250, 18, 0.6), (2600, 14, 0.7)], 1.1, 2, 0.8),
    'yangqin': body([(140, 16, 0.6), (230, 18, 0.8), (390, 20, 0.8), (640, 24, 0.7), (980, 26, 0.5)], 0.5, 3, 0.6),
    'qin': body([(82, 16, 1.0), (128, 18, 1.0), (205, 20, 0.8), (330, 20, 0.5)], 0.7, 4, 0.3),
    'ruan': body([(120, 10, 0.9), (215, 12, 1.0), (330, 14, 0.9), (470, 14, 0.5)], 1.0, 5, 0.4),
}


def tick(kind, r):
    # what touches the string: a nail's click, a bamboo hammer's tap, the pad of a finger
    f, bw, d, a = {'nail': (4200, 0.8, 0.0022, 0.30), 'plectrum': (2600, 0.9, 0.003, 0.16), 'hammer': (1350, 0.5, 0.006, 0.30), 'pad': (900, 0.8, 0.008, 0.07)}[kind]
    n = int(0.03 * SR); t = np.arange(n) / SR
    x = r.standard_normal(n) * np.exp(-t / d) * (1 - np.exp(-t / 0.0002))
    x = sosfilt(butter(1, [f * (1 - bw / 2), f * (1 + bw / 2)], 'bandpass', fs=SR, output='sos'), x)
    return x / (np.abs(x).max() + 1e-9) * a


def voice(kind, midi, strong, seed=0):
    # one note: strong 0 or 1
    r = np.random.default_rng(1000 * midi + 10 * int(strong) + seed + hash_kind(kind))
    L = 'f' if strong else 'mf'
    if kind == 'zheng':
        y = shape(string(midi, L), [2, 2, 0.5, 0, 1.5 * strong, 2.5 * strong - 1, 3 * strong - 3], [-2.5, -4, -4, -2, 0, 0, 0])
        y = BODY[kind](y); dur = 4.6 if midi < 60 else 3.8 if midi < 74 else 2.8
    elif kind == 'pipa':
        y = shape(string(midi, L, 1 if midi < 66 else -1), [-7, -1, 2, 2, 5, 3, 0], [16, 13, 12, 14, 16, 22, 30], 0.02)
        y = BODY[kind](y); add(y, tick('nail', r) * np.abs(y).max()); dur = 1.7
    elif kind == 'yangqin':
        a, b = string(midi, L), string(midi, L, -1 if midi > 60 else 1)
        n = min(len(a), len(b)) - 200; k = int(0.0016 * SR)
        b = shift(b, 2 ** (3.2 / 1200)); a = shift(a, 2 ** (-1.6 / 1200)); n = min(len(a), len(b)) - k
        y = a[:n].copy(); y[k:n] += 0.8 * b[:n - k]
        y = shape(y, [-3, 0, 1, 1, 0, -4, -9], [-2, -3, -4, -3, 0, 2, 4])
        y = BODY[kind](y); add(y, tick('hammer', r) * np.abs(y).max()); dur = 2.5
    elif kind == 'qin':
        y = shape(string(midi - 5, L, -2), [3, 2, 0, -5, -12, -20, -28], [-4, -5, -4, -1, 3, 6, 6])
        y = shift(y, 2 ** (5 / 12)); y = BODY[kind](y); y = soften(y, 0.004); add(y, tick('pad', r) * np.abs(y).max()); dur = 3.6 if midi < 62 else 3.0
    elif kind == 'ruan':
        y = shape(string(midi, L, -1), [0, 3, 1, -2, -6, -11, -18], [6, 7, 8, 9, 12, 14, 16])
        y = BODY[kind](y); y = soften(y, 0.0015); add(y, tick('plectrum', r) * np.abs(y).max()); dur = 2.2
    elif kind == 'harm':
        # 泛音: the string touched at its middle; the octave below loses its odd partials
        y = string(midi, 'mf'); f = 440 * 2 ** ((midi - 69) / 12)
        y = sosfiltfilt(butter(2, min(f * 1.9, 9000), 'lowpass', fs=SR, output='sos'), y)
        y = shape(y, [0] * 7, [-3, -4, -5, -5, -3, 0, 0]); y = soften(y, 0.003); dur = 3.6
    n = int(dur * SR); y = np.pad(y[:n], (0, max(0, n - len(y))))
    f = int(0.35 * dur * SR); y[-f:] *= np.cos(np.linspace(0, np.pi / 2, f)) ** 2
    y = sosfilt(butter(2, max(30, 440 * 2 ** ((midi - 69) / 12) * 0.45), 'highpass', fs=SR, output='sos'), y)
    return y


def hash_kind(k): return sum(ord(c) * 7 ** i for i, c in enumerate(k)) % 997
def add(y, x): y[:len(x)] += x
def soften(y, a):
    n = int(a * SR * 2); y = y.copy(); y[:n] *= np.sin(np.linspace(0, np.pi / 2, n)) ** 1.5; return y


def bell(midi, dur=5.5, hard=0.5, seed=0):
    # a bronze bowl bell. Partials and their decays follow a recorded bowl (201 : 574 : 1077 Hz, 0.9, 3.3 and 4.5 dB/s);
    # each is a pair a fraction of a hertz apart, because no casting is round, which is where the slow beating comes from
    f = 440 * 2 ** ((midi - 69) / 12); n = int(dur * SR); t = np.arange(n) / SR; r = np.random.default_rng(midi + seed)
    y = np.zeros(n)
    for i, (k, a, d) in enumerate([(1, 1.0, 5.5), (2.857, 0.42, 9), (5.37, 0.24, 15), (8.45, 0.10, 26), (12.0, 0.05, 44), (16.1, 0.025, 70)]):
        if f * k > 17000: break
        a *= (0.55 + 0.9 * hard) ** i; b = 0.35 + 0.5 * r.random() + 0.25 * i
        env = 10 ** (-d * t / 20)
        y += a * env * (np.sin(2 * np.pi * f * k * t + r.uniform(0, 6)) + 0.45 * np.sin(2 * np.pi * (f * k + b) * t + r.uniform(0, 6))) * (1 - np.exp(-t / (0.0012 / (1 + i))))
    # the mallet: wound cord on bronze
    m = int(0.02 * SR); x = r.standard_normal(m) * np.exp(-np.arange(m) / SR / 0.003)
    y[:m] += 0.18 * (0.4 + hard) * sosfilt(butter(1, [900, 5200], 'bandpass', fs=SR, output='sos'), x)
    g = int(0.4 * dur * SR); y[-g:] *= np.cos(np.linspace(0, np.pi / 2, g)) ** 2
    return y
