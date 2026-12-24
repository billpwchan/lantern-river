# winds.py: the voices that hold a note: 笛 dizi, 箫 xiao, 二胡 erhu, 笙 sheng.
# A line is performed first and sounded second. perform() turns written notes into what a player does with breath, bow
# and fingers, sampled every 2 ms: pitch (slides, grace notes, a vibrato that only comes once the note has settled),
# pressure (tongue, swell, breath) and noise. sound() then drives the instrument with it: partials that follow the
# pressure (louder is brighter), wander on their own, and stand in a fixed body, plus the air or the bow hair itself.
import numpy as np
from scipy.signal import butter, sosfilt, sosfiltfilt, lfilter
from numba import njit

SR = 48000
CR = 500  # control rate


def smooth(x, sec):
    n = max(1, int(sec * CR)); k = np.hanning(n + 2)[1:-1]; k /= k.sum()
    return np.convolve(np.pad(x, (n, n), 'edge'), k, 'same')[n:-n]


def wander(n, hz, r):
    # slow random motion, unit variance
    m = int(n / CR * hz) + 4; x = np.interp(np.arange(n) / CR * hz, np.arange(m), r.standard_normal(m))
    return smooth(x, 0.5 / hz)


STYLE = {
    #        glide  vib Hz  cents  dB   onset grace  tongue  slide-up
    'dizi': dict(glide=0.022, vf=5.4, vc=9, va=1.6, on=0.32, grace=0.35, gap=0.018, scoop=18, att=0.030),
    'xiao': dict(glide=0.045, vf=4.7, vc=11, va=2.2, on=0.42, grace=0.22, gap=0.03, scoop=38, att=0.075),
    'erhu': dict(glide=0.060, vf=5.9, vc=26, va=0.8, on=0.20, grace=0.18, gap=0.02, scoop=55, att=0.055),
}


def perform(notes, unit, kind, seed=0, vel=1.0, tail=1.2):
    # notes: [(at, len, midi)] in semiquavers; unit: seconds per semiquaver, or a function semiquaver → seconds
    S = STYLE[kind]; r = np.random.default_rng(seed)
    T = unit if callable(unit) else (lambda u: u * unit)
    end = T(notes[-1][0] + notes[-1][1]) + tail; n = int(end * CR); t = np.arange(n) / CR
    pitch = np.zeros(n); amp = np.zeros(n); vib = np.zeros(n); chiff = np.zeros(n)
    prev = None
    for i, (u, l, m) in enumerate(notes):
        a = T(u) + r.normal(0, 0.006); b = T(u + l); d = b - a
        nxt = notes[i + 1] if i + 1 < len(notes) else None
        rest = nxt is None or nxt[0] > u + l + 0.01
        j0, j1 = max(0, int(a * CR)), min(n, int((b + (0.25 if rest else 0)) * CR))
        pitch[j0:] = m
        first = prev is None or prev[1] < a - 0.05
        same = prev is not None and prev[0] == m
        tongue = first or same or d > 0.55 or r.random() < 0.25
        # a finger touched on the note above just before the beat (倚音), more on notes that arrive from below
        if d > 0.3 and not first and r.random() < S['grace'] * (1.5 if prev[0] < m else 0.8):
            g = int(0.055 * CR); up = 2 if (m - 62) % 12 in (0, 2, 7) else 3
            pitch[j0:j0 + g] = m + up
        elif (first or m - (prev[0] if prev else m) >= 4) and d > 0.25:
            g = int(min(0.11, d * 0.25) * CR); k = np.arange(min(g, n - j0)) / g
            pitch[j0:j0 + len(k)] = m - S['scoop'] / 100 * (1 - k) ** 1.6
        # pressure: strong beats lean, long notes swell and give way
        strong = 1.0 if u % 8 == 0 else 0.9 if u % 4 == 0 else 0.78
        k = np.linspace(0, 1, max(2, j1 - j0)); sw = 1 + (0.22 * np.sin(np.pi * k ** 0.8) if d > 0.6 else 0) - 0.12 * k
        e = strong * sw * (1 + r.normal(0, 0.03))
        if tongue:
            z = int(S['att'] * CR); q = min(z, len(e)); e[:q] *= np.sin(np.linspace(0.12, np.pi / 2, z)[:q])
            if j0 >= int(S['gap'] * CR): amp[j0 - int(S['gap'] * CR):j0] *= 0.35
            chiff[j0:j0 + int(0.05 * CR)] += np.exp(-np.arange(len(chiff[j0:j0 + int(0.05 * CR)])) / (0.016 * CR)) * (1 if first or same else 0.6)
        if rest:
            z = int(0.26 * CR); q = min(z, len(e)); e[-q:] *= np.cos(np.linspace(0, np.pi / 2, q)) ** 1.4
        amp[j0:j1] = e[:j1 - j0]
        if not tongue and kind != 'erhu':
            z = int(0.022 * CR); amp[max(0, j0 - z // 2):j0 + z] *= 0.72  # the finger closes the hole across the air
        # 颤音: a long note opened with a few beats of the finger above
        if kind == 'dizi' and d > 0.7 and r.random() < 0.2:
            z = int(min(0.42, d * 0.5) * CR); k = np.arange(min(z, n - j0)) / CR; pitch[j0:j0 + len(k)] = m + (2 if (m - 62) % 12 in (0, 2, 7) else 3) * (np.sin(2 * np.pi * 8.2 * k * (1 - .15 * k)) < -0.1)
        if d > 0.42:
            k = np.clip((np.arange(j1 - j0) / CR - S['on'] * min(1, d)) / 0.35, 0, 1); vib[j0:j1] = k * min(1, d / 0.8)
        prev = (m, b)
    pitch = smooth(pitch, S['glide']); amp = smooth(amp, 0.018) * vel; vib = smooth(vib, 0.08)
    rate = S['vf'] * (1 + 0.05 * wander(n, 0.7, r)); ph = 2 * np.pi * np.cumsum(rate) / CR
    pitch = pitch + (S['vc'] * vib * np.sin(ph) + 2.2 * wander(n, 6, r) + 2.5 * wander(n, 0.8, r)) / 100
    amp = amp * 10 ** (S['va'] * vib * np.sin(ph - 0.5) / 20) * (1 + 0.02 * wander(n, 9, r))
    # pressure pulls the pitch of a flute up a little
    if kind != 'erhu': pitch = pitch + 0.05 * (np.clip(amp, 0, 1.4) - 0.9)
    return dict(pitch=pitch, amp=np.maximum(amp, 0), chiff=chiff, n=int(end * SR), kind=kind, seed=seed)


def up(x, n): return np.interp(np.arange(n) / SR * CR, np.arange(len(x)), x)


@njit(cache=True)
def partials(f, amp, H, J, seed, nyq):
    # H: per harmonic level (dB at full pressure), slope (extra dB per halving of pressure), J: slow jitter tables
    n = len(f); out = np.zeros(n); K = H.shape[0]; ph = 0.0
    L = np.zeros(n)
    for i in range(n): L[i] = np.log2(max(amp[i], 1e-4))
    phase = np.zeros(n)
    for i in range(n):
        ph += f[i] / 48000.0; phase[i] = ph
    for k in range(K):
        off = (k * k * 0.618) % 1.0
        for i in range(n):
            fk = f[i] * (k + 1)
            if fk > nyq: continue
            q = i // 96; a = (i % 96) / 96.0
            g = 10 ** ((H[k, 0] + H[k, 1] * min(L[i], 0.6) + J[k, q] * (1 - a) + J[k, q + 1] * a) / 20)
            edge = min(1.0, (nyq - fk) / 2000.0)
            out[i] += g * edge * np.sin(2 * np.pi * (phase[i] * (k + 1) + off))
    return out


def peaks(y, P):
    # a fixed body: (Hz, Q, dB) peaking filters
    for f, q, g in P:
        A = 10 ** (g / 40); w = 2 * np.pi * f / SR; al = np.sin(w) / (2 * q); c = np.cos(w)
        y = lfilter(np.array([1 + al * A, -2 * c, 1 - al * A]) / (1 + al / A), np.array([1, -2 * c / (1 + al / A), (1 - al / A) / (1 + al / A)]), y)
    return y


@njit(cache=True)
def comb(x, f, fb):
    # breath in a tube: noise gathers at the notes the tube would play
    n = len(x); N = 4096; buf = np.zeros(N); out = np.zeros(n); lp = 0.0
    for i in range(n):
        d = 48000.0 / f[i]; p = i - d; j = int(np.floor(p)); a = p - j
        y = buf[j % N] * (1 - a) + buf[(j + 1) % N] * a if j >= 0 else 0.0
        lp += 0.55 * (y - lp)
        v = x[i] + fb * lp; buf[i % N] = v; out[i] = v
    return out


def table(K, n, r, depth, hz=5.0, air=0.0):
    # each partial wanders on its own; air: the jet is turbulent, and shakes every partial, the high ones hardest
    m = n // 96 + 3; J = np.zeros((K, m))
    jet = r.standard_normal(m)
    for k in range(K):
        q = int(m / 500 * hz) + 4
        J[k] = np.interp(np.arange(m) / 500 * hz, np.arange(q), r.standard_normal(q)) * depth * (0.4 + 0.12 * k)
        if air: J[k] += air * (0.25 + 0.42 * k ** 0.8) * np.convolve(0.4 * jet + 0.9 * r.standard_normal(m), [.25, .5, .25], 'same')
    return np.clip(J, -14, 10)


def sound(p):
    n = p['n']; kind = p['kind']; r = np.random.default_rng(p['seed'] + 77)
    f = 440 * 2 ** ((up(p['pitch'], n) - 69) / 12); a = up(p['amp'], n); ch = up(p['chiff'], n)
    white = r.standard_normal(n)
    if kind == 'xiao':
        lv = [0, -13, -17, -29, -33, -42, -46, -52, -56, -60]; H = np.array([[l, 1 + 2.4 * k ** 0.8] for k, l in enumerate(lv)], float)
        y = partials(f, a, H, table(len(lv), n, r, 1.6, 5, 1.7), 0, 16000) * a
        air = comb(sosfilt(butter(1, [350, 5200], 'bandpass', fs=SR, output='sos'), white), f, 0.80)
        y += air * (0.020 * a ** 1.3 + 0.085 * ch * (a + 0.25))
        y = peaks(y, [(420, 1.2, 1.5), (900, 1.0, -1.5), (2600, 1.2, 2)])
    elif kind == 'dizi':
        # the membrane (笛膜) over its hole buzzes with the air: the upper partials stay up where a flute's fall away
        lv = [0, -3, -5, -9, -11, -13, -17, -17, -20, -22, -24, -27, -29, -32, -34, -37]; H = np.array([[l - 2, 0.8 + 1.5 * k ** 0.8] for k, l in enumerate(lv)], float)
        y = partials(f, a, H, table(len(lv), n, r, 1.5, 7, 1.0), 0, 18000) * a
        buzz = np.tanh(2.6 * y) - 2.2 * y; buzz = sosfilt(butter(2, [3200, 9500], 'bandpass', fs=SR, output='sos'), buzz * (1 + 0.5 * white * 0.4))
        air = comb(sosfilt(butter(1, [700, 9000], 'bandpass', fs=SR, output='sos'), white), f, 0.72)
        y += 0.16 * buzz + air * (0.013 * a ** 1.2 + 0.075 * ch * (a + 0.2))
        y = peaks(y, [(1100, 1.0, 1.5), (3600, 1.1, 2.5), (7500, 0.9, -3)])
    elif kind == 'erhu':
        lv = [0, -3, -6, -8, -11, -12, -14, -16, -18, -19, -21, -23, -24, -26, -28, -29, -31, -33, -35, -36, -38, -40]
        H = np.array([[l - 4, 0.4 + 0.9 * k ** 0.7] for k, l in enumerate(lv)], float)
        y = partials(f, a, H, table(len(lv), n, r, 1.1, 9, 0.5), 0, 15000) * a
        hair = sosfilt(butter(1, [1200, 6500], 'bandpass', fs=SR, output='sos'), white) * (0.6 + 0.4 * np.sin(2 * np.pi * np.cumsum(f) / SR))
        y += hair * (0.011 * a + 0.05 * ch * a)
        # python skin over a small hexagonal box
        y = peaks(y, [(300, 3, -2), (470, 4, 4), (760, 5, 6), (1180, 5, 4), (1700, 3, -5), (2550, 3, 5), (4200, 1.5, -4), (6500, 1, -7)])
    return y * 0.2


def sheng(chord, dur, seed=0, vel=0.7, att=0.35, rel=0.9):
    # free reeds in bamboo pipes, all held on one breath: steady pitch, a bright even spectrum, two reeds never quite equal
    r = np.random.default_rng(seed); n = int((dur + rel) * SR); t = np.arange(n) / SR
    br = np.clip(t / att, 0, 1) ** 0.8 * np.clip((dur + rel - t) / rel, 0, 1) ** 1.2
    c = int(n / SR * CR) + 2; br = br * (1 + 0.05 * up(wander(c, 1.4, r), n)) * vel
    y = np.zeros(n)
    for m in chord:
        f0 = 440 * 2 ** ((m - 69 + r.normal(0, 0.02)) / 12); sub = np.zeros(n)
        for k in range(1, 13):
            if f0 * k > 11000: break
            lv = -[0, 5, 6, 10, 11, 15, 17, 20, 23, 26, 29, 32][k - 1] - 7 * (1 - vel) * k * 0.4
            sub += 10 ** (lv / 20) * np.sin(2 * np.pi * f0 * k * t + r.uniform(0, 6)) * (br / vel) ** (1 + 0.18 * k)
        y += sub * vel * (1.0 if m < 74 else 0.8)
    air = sosfilt(butter(1, [900, 4200], 'bandpass', fs=SR, output='sos'), r.standard_normal(n)) * 0.012 * br
    y = peaks(y + air, [(620, 1.5, 2.5), (1400, 1.2, 1.5), (3000, 1.0, -3)])
    return y * 0.07
