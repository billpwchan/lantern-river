# build.py [bank] [water] [songs]: writes the town's instruments into public/assets/audio and src/audio/bank.js
#   TRANH=/path/to/dantranh python tools/music/band/build.py     (numpy, scipy, soundfile, numba; ffmpeg)
# bank_a: what the first stroke needs (zheng, harmonics, the flame). bank_b: the other instruments, pads, percussion,
# the lines the winds play in the score. Each file opens with a click at 20 ms: an mp3 decoder may or may not keep the
# encoder's padding, so the page finds the click and measures every offset from it.
import json, os, subprocess, sys, tempfile
import numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt, sosfiltfilt
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import strings as S, winds as W, band as B

SR = 48000
OUT = os.path.join(HERE, '..', '..', '..', 'public', 'assets', 'audio')
WAV = os.environ.get('WAV_DIR', tempfile.gettempdir())
CLICK = 0.02
BPM = 76  # the pulse of the score by day and by night

STR = {'zheng': [38, 43, 47, 50, 54, 57, 62, 66, 69, 74, 78, 83], 'pipa': [54, 59, 64, 69, 74], 'yangqin': [69, 74, 79, 84, 89],
       'qin': [45, 50, 55, 59, 64, 69, 74], 'ruan': [54, 59, 64, 69], 'harm': [62, 66, 69, 74, 78, 81, 86]}


def level(y, to=0.05): return B.level(y) / 0.05 * to


def fade(y, a=0.0, r=0.01):
    y = y.copy(); n = int(a * SR); m = int(r * SR)
    if n: y[:n] *= np.linspace(0, 1, n)
    if m: y[-m:] *= np.linspace(1, 0, m) ** 2
    return y


def trim(y, floor=-62):
    # drop the tail once it is under the floor for good
    e = np.abs(y); t = e.max() * 10 ** (floor / 20); k = np.nonzero(e > t)[0]
    return fade(y[:min(len(y), k[-1] + int(.02 * SR))], 0, .06)


# ---------------------------------------------------------------- fire
def ignite(seed, quick):
    # a wick takes: the touch, the paper drum of the lantern filling with a breath of flame, a few sparks in the fat
    r = np.random.default_rng(seed); dur = 0.26 if quick else 0.62; n = int(dur * SR); t = np.arange(n) / SR
    noise = r.standard_normal(n)
    at = 0.014 if quick else 0.045; dec = 0.045 if quick else 0.13
    puff = (1 - np.exp(-t / at)) * np.exp(-np.maximum(t - at, 0) / dec)
    lo = sosfilt(butter(2, [120, 520 if not quick else 800], 'bandpass', fs=SR, output='sos'), noise) * puff
    f = (150 + 40 * r.random()) * (1 + 0.9 * (1 - np.exp(-t / 0.05)))
    drum = np.sin(2 * np.pi * np.cumsum(f) / SR) * puff * np.exp(-t / (dec * .7))
    hi = sosfilt(butter(2, [1800, 7000], 'bandpass', fs=SR, output='sos'), r.standard_normal(n)) * puff * (0.6 + 0.4 * np.interp(t, np.arange(0, dur + .02, .02), r.random(int(dur / .02) + 2)[:len(np.arange(0, dur + .02, .02))]))
    y = lo * 1.3 + 0.10 * drum + 0.10 * hi
    for _ in range(2 if quick else 5):
        i = int(r.uniform(0.002, dur * 0.55) * SR); m = int(r.uniform(.002, .006) * SR)
        c = r.standard_normal(m) * np.exp(-np.arange(m) / (m * .22)); c = np.convolve(c, [1, -.6])[:m]; y[i:i + m] += c[:len(y[i:i + m])] * r.uniform(.03, .12)
    return fade(y / np.abs(y).max() * 0.5, 0.001, .08)


def damp(seed, midi):
    # not yet: the same string under the palm, and a wick that only smokes
    r = np.random.default_rng(seed)
    y = S.shape(S.string(midi, 'mf', -1), [3, 1, -3, -8, -14, -22, -30], [38, 46, 60, 80, 100, 120, 140], 0.012)[:int(.8 * SR)]
    y = S.BODY['ruan'](y); y = y / np.abs(y).max() * 0.5; n = len(y); t = np.arange(n) / SR
    y += modes_thud(n)
    s = sosfilt(butter(2, [2600, 8500], 'bandpass', fs=SR, output='sos'), r.standard_normal(n)) * (1 - np.exp(-t / .05)) * np.exp(-t / .16)
    return fade(S.soften(y, .003) + s * .05, 0, .1)


def modes_thud(n):
    t = np.arange(n) / SR; return 0.22 * np.sin(2 * np.pi * 105 * t) * np.exp(-t / .04) * (1 - np.exp(-t / .002))


# ---------------------------------------------------------------- water, loops written on a ring so there is no seam
def ring(n, lo, hi, seed, tilt=0.0):
    r = np.random.default_rng(seed); f = np.fft.rfftfreq(n, 1 / SR); a = ((f > 1) / (1 + (lo / np.maximum(f, 1)) ** 4) ** .5 / (1 + (f / hi) ** 4) ** .5) * np.maximum(f, 20.) ** tilt
    x = np.fft.irfft(a * np.exp(2j * np.pi * r.random(len(f))), n); return x / x.std()


def slow(n, cycles, seed):
    # a slow swell with whole numbers of cycles in the loop
    r = np.random.default_rng(seed); t = np.arange(n) / n; y = sum(np.sin(2 * np.pi * (c * t + r.random())) / (1 + .2 * i) for i, c in enumerate(cycles)); y -= y.min(); return y / y.max()


def water(dur=16.0, seed=5):
    # a canal against stone: a low wash that comes and goes, and the small bubbles each lap leaves in the joints
    n = int(dur * SR); r = np.random.default_rng(seed); out = np.zeros((n, 2))
    for c in range(2):
        out[:, c] += ring(n, 120, 480, seed + c, -.4) * (0.25 + 0.75 * slow(n, [3, 5, 8], seed + c) ** 1.6) * 0.030
        out[:, c] += ring(n, 600, 1900, seed + 7 + c, -.7) * slow(n, [3, 7, 10, 13], seed + c + 3) ** 3 * 0.006
    t0 = 0.4
    while t0 < dur:
        pan = r.uniform(-.8, .8); k = r.integers(3, 11); big = r.uniform(.4, 1)
        for i in range(k):
            f = np.exp(r.uniform(np.log(380), np.log(1500))) * (1.15 - .3 * big); d = 1 / (0.13 * f / 6.5 + .0072 * f ** 1.5 / 14); d = min(d, .06)
            m = int(6 * d * SR); t = np.arange(m) / SR; b = np.sin(2 * np.pi * f * (t + 1.6 * t * t / .1 * .12)) * np.exp(-t / d) * (1 - np.exp(-t / .0015)) * r.uniform(.2, 1) * big * .035
            j = (int((t0 + r.exponential(.09)) * SR) + np.arange(m)) % n; a = (pan + 1) * np.pi / 4
            np.add.at(out[:, 0], j, b * np.cos(a)); np.add.at(out[:, 1], j, b * np.sin(a))
        t0 += r.uniform(.5, 1.7)
    return out


def flame(dur=6.0, seed=3):
    # the flame in the hand: a soft unsteady breath
    n = int(dur * SR); y = ring(n, 90, 330, seed, -.3) * (0.45 + .55 * slow(n, [13, 21, 34, 47], seed)) + 0.35 * ring(n, 500, 1400, seed + 1, -.6) * slow(n, [17, 29, 55, 71], seed + 1) ** 2
    return y / np.abs(y).max() * .5


def wrap(y, pre=0.5):
    # the ring with a lap on either side, so a loop point anywhere inside is the same signal
    k = int(pre * SR); return np.concatenate([y[-k:], y, y[:k]])


# ---------------------------------------------------------------- packing
def pack(name, items, ch=1, rate='160k'):
    gap = int(.05 * SR); pos = int(.12 * SR); index = {}; parts = [np.zeros((pos, ch))]; parts[0][int(CLICK * SR)] = 0.9
    for key, y in items:
        y = y[:, None] if y.ndim == 1 else y
        if y.shape[1] < ch: y = np.repeat(y, ch, 1)
        index[key] = [round(pos / SR - CLICK, 5), round(len(y) / SR, 4)]
        parts += [y, np.zeros((gap, ch))]; pos += len(y) + gap
    y = np.concatenate(parts); print(name, f'{len(y) / SR:.1f}s peak {20 * np.log10(np.abs(y).max()):.1f}')
    w = os.path.join(WAV, name + '.wav'); sf.write(w, y, SR, subtype='FLOAT')
    subprocess.run(['ffmpeg', '-y', '-v', 'error', '-i', w, '-ac', str(ch), '-ar', str(SR), '-b:a', rate, os.path.join(OUT, name + '.mp3')], check=True)
    return index


def bank():
    a, b = [], []
    for k, ms in STR.items():
        for m in ms:
            # quiet notes die sooner under the ear's floor
            for s in ((0, 1) if k != 'harm' else (0,)):
                y = trim(level(S.voice(k, m, s))); (a if k in ('zheng', 'harm') else b).append((f'{k}.{m}.{s}', y))
    for i in range(5): a.append((f'ignite.{i}.0', ignite(10 + i, False))); a.append((f'ignite.{i}.1', ignite(30 + i, True)))
    for m in (57, 62, 69): a.append((f'damp.{m}.0', damp(m, m) * .3))
    for m in (50, 57, 62, 69, 76): a.append((f'bell.{m}.0', trim(level(S.bell(m, 4.5, .35))))); 
    for m in (62, 69, 76): b.append((f'bell.{m}.1', trim(level(S.bell(m, 4.0, .85)))))
    for c in '16254':
        r = 62 + B.CHORD[c]['root']; ch = [r + 7 if r < 62 else r, r + 12, r + 19 if r + 19 < 84 else r + 7]
        b.append((f'sheng.{c}.0', W.sheng(ch, 3.0, int(c), .62, .5, 1.1)))
    for i in range(2):
        b += [(f'drum.{i}.0', B.drum(.45, i)), (f'muyu.{i}.0', B.muyu(.8, i)), (f'ban.{i}.0', B.ban(.8, i))]
    b += [('pengling.0.0', trim(B.pengling(1, 1))), ('gong.0.0', trim(B.gong(.5, 1)))]
    U = 15 / BPM
    lines = [('dizi.gallery', 'dizi', B.line('gallery')), ('xiao.south', 'xiao', B.line('south')), ('erhu.fields', 'erhu', B.line('fields')),
             ('xiao.landing', 'xiao', B.line('landing')), ('dizi.turn', 'dizi', B.line('high')), ('xiao.turn', 'xiao', B.line('high', 'bone', -1)), ('erhu.turn', 'erhu', B.line('low'))]
    for i, (key, kind, L) in enumerate(lines):
        y = W.sound(W.perform(L, U, kind, 20 + i, .9, 1.0)); b.append((key, y / (10 ** (B.loud(y) / 20)) * 10 ** (-24 / 20)))
    ix = {'a': pack('bank_a', a), 'b': pack('bank_b', b)}
    note(**ix)


def note(**part):
    # what has been built so far, kept beside the tool, and written out for the page
    p = os.path.join(HERE, 'bank.json'); d = json.load(open(p)) if os.path.exists(p) else {}
    d.update(part); json.dump(d, open(p, 'w'))
    j = lambda v: json.dumps(v, separators=(',', ':'))
    with open(os.path.join(HERE, '..', '..', '..', 'src', 'audio', 'bank.js'), 'w') as f:
        f.write('// Written by tools/music/band/build.py. BANK: where each sound lies in its file, [seconds after the click, length].\n// SONG: seconds into each piece; start and beat for the tunes, and for the finale the moment each part begins.\n')
        f.write(f'export const CLICK = {CLICK}, SCORE_BPM = {BPM};\nexport const BANK = {j({k: d[k] for k in ("a", "b", "loops") if k in d})};\nexport const SONG = {j(d.get("songs", {}))};\n')


def songs():
    import arrange as A
    marks = {}
    for k in list(B.TUNES) + ['finale']:
        s, d, m = A.finale() if k == 'finale' else A.quarter(k)
        y = B.master(s.mix(d), -17 if k == 'finale' else -18); y[-int(.5 * SR):] *= np.linspace(1, 0, int(.5 * SR))[:, None]
        sf.write(os.path.join(WAV, f'song_{k}.wav'), y, SR); marks['finale' if k == 'finale' else 'tune_' + k] = m
        subprocess.run(['ffmpeg', '-y', '-v', 'error', '-i', os.path.join(WAV, f'song_{k}.wav'), '-b:a', '192k', os.path.join(OUT, f'tune_{k}.mp3' if k != 'finale' else 'finale.mp3')], check=True)
        print(k, round(d, 2), m, round(B.loud(y), 1))
    note(songs=marks)


if __name__ == '__main__':
    do = sys.argv[1:] or ['bank', 'loops', 'songs']
    if 'bank' in do: bank()
    if 'loops' in do:
        note(loops=pack('loops', [('water', wrap(water())), ('flame', np.repeat(wrap(flame())[:, None], 2, 1))], 2, '160k'))
    if 'songs' in do: songs()
