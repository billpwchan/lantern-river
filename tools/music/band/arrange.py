# arrange.py: what the band plays. quarter(k): a quarter's tune once through, 88 beats a minute, one beat of pickup.
# finale(): every tune together. Both return (Score, seconds, marks).
import numpy as np
from band import Score, line, PLAN, PLAN_B, CHORD, TUNES

BPM = 88


def quarter(k):
    s = Score(BPM, seed=sum(map(ord, k))); o = 1.0  # the tune starts on beat 1
    dur = 18 * 60 / BPM + 3.4; end = o + 14
    P = PLAN
    s.rel = {'landing': dict(zheng=0, dizi=-5, xiao=-8), 'stage': dict(pipa=0, erhu=-5, ban=-12, muyu=-13), 'gallery': dict(dizi=0, yangqin=-5),
             'south': dict(xiao=0, qin=-4, zheng=-5, erhu=-8), 'pagoda': dict(bell=0, xiao=-6, gong=-9, dizi=-8, pipa=-9), 'fields': dict(erhu=0, ruan=-5, dizi=-8)}[k]
    if k == 'landing':
        s.gliss(0.25, o, 57, 69, 0.35)
        s.tune('zheng', line(k), o, 0.84, double=1)
        s.arp('pipa', o + 8, 3, P, 0.30, pat=(None, 2, 1, 3), step=0.5, first=4)
        s.arp('yangqin', o, 7, P, 0.24, pat=(1, 3, 2, 3), step=0.5)
        s.sing('dizi', [(a - 32, l, m) for a, l, m in line(k) if a >= 32], o + 8, 0.62, swell=[.7, 1])
        s.sing('xiao', [q for q in line(k) if q[0] < 32], o, 0.5)
        s.bass('qin', o, 7, P, 0.62); s.pad(o + 4, 5, P, 0.42, first=2)
        for b in (0, 8): s.hit('pengling', o + b, vel=0.4)
    elif k == 'stage':
        for i, b in enumerate((0, 0.5, 0.75)): s.hit('ban', b, vel=0.5 + .1 * i)
        s.tune('pipa', line(k), o, 0.9, 0.18, roll=False)
        s.tune('pipa', [q for q in line(k, 'mid') if q[0] % 8 in (2, 6)], o, 0.38)
        s.arp('ruan', o, 7, P, 0.42, pat=(0, None, 2, 1), step=0.5)
        s.sing('erhu', [(a - 32, l, m + 12) for a, l, m in line(k) if a >= 32], o + 8, 0.55, swell=[.75, 1])
        s.arp('yangqin', o + 8, 3, P, 0.3, pat=(2, 3, 4, 3), step=0.5, first=4)
        for b in range(14):
            s.hit('muyu', o + b + 0.5, vel=0.42 if b % 2 else 0.3)
            if b % 2 == 0: s.hit('ban', o + b, vel=0.5)
        for b in (0, 4, 8, 12): s.hit('drum', o + b, vel=0.42)
        s.hit('drum', o + 13, vel=0.4); s.hit('drum', o + 13.5, vel=0.5)
        s.pad(o + 8, 3, P, 0.35, first=4)
    elif k == 'gallery':
        s.gliss(0.3, o, 74, 86, 0.3, 'yangqin')
        s.sing('dizi', line(k), o, 1.0)
        s.tune('yangqin', line(k, 'mid', -1), o, 0.5)
        s.arp('zheng', o, 7, P, 0.36, pat=(0, 1, 2, 1), step=0.5)
        s.bass('qin', o, 7, P, 0.5, walk=False); s.pad(o, 7, P, 0.42)
        s.tune('pipa', line('landing')[11:21], o, 0.34)
        for b in (0, 6, 12): s.hit('pengling', o + b, vel=0.45)
    elif k == 'south':
        s.sing('xiao', line(k), o, 1.0)
        s.arp('qin', o, 7, P, 0.5, pat=(0, None, 1, 2), step=0.5)
        s.arp('harm', o, 7, P, 0.34, pat=(None, None, None, 4), step=0.5)
        s.tune('zheng', [q for q in line('landing') if q[0] % 32 >= 20 and q[0] < 56], o, 0.34)
        s.arp('zheng', o + 8, 3, P, 0.4, pat=(1, 2, 3, 4), step=0.5, first=4)
        s.sing('erhu', [(0, 6, 69), (6, 2, 66), (8, 8, 71), (16, 6, 76), (22, 2, 74), (24, 8, 69)], o + 8, 0.6, swell=[.6, 1])
        s.pad(o, 7, P, 0.4); s.hit('bell', o, 62, 0.3); s.hit('bell', o + 8, 62, 0.25)
    elif k == 'pagoda':
        s.hit('gong', 0.0, vel=0.42)
        s.tune('bell', line(k), o, 0.8); s.tune('bell', [(a, l, m - 12) for a, l, m in line(k) if a % 8 == 0], o, 0.45)
        s.arp('zheng', o, 7, P, 0.34, pat=(0, 1, 2, 3), step=0.5)
        s.sing('xiao', line('south'), o, 0.6)
        s.sing('dizi', [(a - 32, l, m) for a, l, m in line('gallery') if a >= 32], o + 8, 0.6, swell=[.6, 1])
        s.tune('pipa', [q for q in line('stage') if q[0] >= 32], o, 0.36)
        s.tune('harm', line(k, 'mid', 1), o, 0.26); s.pad(o, 7, P, 0.36, low=True)
        s.bass('qin', o, 7, P, 0.55, walk=False)
    elif k == 'fields':
        for i, b in enumerate((0, 0.5)): s.hit('muyu', b, vel=0.45)
        s.sing('erhu', line(k), o, 1.0)
        s.tune('ruan', line(k, 'mid', -1), o, 0.5)
        s.arp('pipa', o, 7, P, 0.34, pat=(None, 2, None, 3), step=0.5)
        s.bass('qin', o, 7, P, 0.55); s.pad(o + 8, 3, P, 0.32, first=4)
        s.sing('dizi', [(0, 2, 81), (2, 1, 83), (3, 1, 81), (4, 4, 78)], o + 6, 0.5, tail=.5)
        for b in range(14): s.hit('muyu', o + b + 0.5, vel=0.4 if b % 2 else 0.28)
        for b in (0, 4, 8, 12): s.hit('drum', o + b, vel=0.3)
    # the door closes: everyone on the home note
    s.gliss(end - 0.42, end, 74, 86, 0.32)
    s.hit('zheng', end, 50, 0.66); s.hit('zheng', end, 62, 0.6); s.hit('qin', end, 57, 0.5); s.hit('bell', end, 62, 0.4)
    s.hit('pengling', end, vel=0.4); s.hit('drum', end, vel=0.4)
    for i, m in enumerate((62, 69, 74, 78, 81)): s.hit('harm', end + 0.02 * i, m, 0.4)
    s.pad(end, 1, ['1'], 0.4)
    return s, dur, dict(start=o * 60 / BPM, beat=60 / BPM, end=end * 60 / BPM)


# ---------------------------------------------------------------- 灯河
# (beats, tempo at its start, tempo at its end)
FORM = [('one', 8, 60, 64), ('run', 16, 74, 80), ('street', 16, 84, 88), ('bridge', 16, 88, 86), ('town', 16, 92, 92), ('river', 14, 94, 96), ('close', 2, 78, 52), ('top', 8, 60, 60)]


def tempo():
    B, T = [0.0], [0.0]
    for _, n, a, b in FORM:
        for i in range(n * 8):
            q = a + (b - a) * i / (n * 8); B.append(B[-1] + 1 / 8); T.append(T[-1] + 7.5 / q)
    return lambda x: float(np.interp(x, B, T)) if x <= B[-1] else T[-1] + (x - B[-1])


def finale():
    T = tempo(); s = Score(T, seed=88); s.rel = dict(zheng=0, dizi=-2, xiao=-5, erhu=-4, pipa=-4, drum=-5, bell=-6, gong=-8, cymbal=-12); at = {}; b = 0
    for n, k, *_ in FORM: at[n] = b; b += k
    P, Q = PLAN, PLAN_B
    # one lamp: the first half of the theme, alone, in no hurry
    o = at['one']
    s.tune('zheng', [q for q in line('landing') if q[0] < 32], o, 0.62); s.hit('qin', o, 50, 0.4); s.hit('qin', o + 4, 52, 0.36); s.hit('harm', o + 6.5, 81, 0.3); s.hit('harm', o + 7, 86, 0.26)
    # it runs from house to house
    o = at['run']
    s.tune('zheng', line('landing'), o, 0.74, double=1); s.sing('xiao', line('south'), o, 0.85, swell=[.7, 1]); s.bass('qin', o, 8, P, 0.55, walk=False)
    s.arp('harm', o, 8, P, 0.26, pat=(None, 2, None, 3)); s.pad(o + 8, 4, P, 0.3, first=4); s.hit('pengling', o, vel=.35); s.hit('pengling', o + 8, vel=.35)
    # the street joins in
    o = at['street']
    s.tune('zheng', line('landing', 'mid'), o, 0.62); s.tune('pipa', line('stage'), o, 0.72); s.sing('erhu', line('fields'), o, 0.78, swell=[.8, 1])
    s.sing('xiao', line('south'), o, 0.5); s.arp('ruan', o, 8, P, 0.4, pat=(0, 2, 1, 2)); s.bass('qin', o, 8, P, 0.62); s.pad(o, 8, P, 0.36)
    for i in range(16):
        s.hit('muyu', o + i + .5, vel=.3 if i % 2 else .22)
        if i % 4 == 0: s.hit('drum', o + i, vel=.3); s.hit('pengling', o + i, vel=.3)
    # over the bridge: the tune turns away, and the drum begins to walk
    o = at['bridge']
    s.sing('dizi', line('high'), o, 0.95, swell=[.8, 1.05]); s.sing('erhu', line('low'), o, 0.55, swell=[.7, 1.1]); s.sing('xiao', line('low'), o, 0.45)
    s.arp('zheng', o, 8, Q, 0.44, pat=(0, 1, 2, 3, 4, 3, 2, 1), step=0.25); s.bass('qin', o, 8, Q, 0.6, walk=False); s.pad(o, 8, Q, 0.42)
    s.arp('yangqin', o + 8, 4, Q, 0.34, pat=(2, 3, 4, 3), first=4)
    for i in range(16): s.hit('drum', o + i, vel=.26 + .018 * i)
    for i in range(16): s.hit('drum', o + 14 + i / 8, vel=.2 + .035 * i, loose=.003)
    s.hit('cymbal', o + 15.2, vel=.3); s.gliss(o + 15, o + 16, 62, 86, .5)
    # the whole town: six tunes at once
    for sec, big in (('town', 0), ('river', 1)):
        o = at[sec]; bars = 8 if not big else 7
        cut = lambda L: L if not big else [q for q in L if q[0] < 56]
        s.tune('zheng', line('landing'), o, 0.86, double=1); s.sing('dizi', line('gallery'), o, 1.0); s.sing('erhu', line('fields'), o, 0.82)
        s.sing('xiao', line('south'), o, 0.7); s.tune('pipa', line('stage', 'bone' if not big else 'flower'), o, 0.74 if not big else .6); s.tune('bell', line('pagoda'), o, 0.72)
        s.tune('yangqin', cut(line('gallery', 'mid' if not big else 'flower', -1)), o, 0.42); s.arp('ruan', o, bars, P, 0.42, pat=(0, 2, 1, 2)); s.bass('qin', o, bars, P, 0.7); s.bass('zheng', o, bars, P, 0.6, walk=False)
        if big: s.tune('zheng', cut(line('landing', 'flower', 1)), o, 0.5); s.sing('dizi', [(a, l, m) for a, l, m in line('landing', 'bone')], o, 0.5)
        s.pad(o, bars, P, 0.5 if not big else .6, low=True)
        s.hit('gong', o, vel=.5 + .2 * big); s.hit('cymbal', o, vel=.42 + .16 * big)
        for i in range(2 * bars):
            s.hit('drum', o + i, vel=(.62 if i % 2 == 0 else .42) + .14 * big); s.hit('ban', o + i + .5, vel=.34); s.hit('muyu', o + i + .5, vel=.32)
            if big or i % 4 == 3: s.hit('drum', o + i + .5, vel=.3); s.hit('drum', o + i + .75, vel=.36)
            if i % 4 == 0: s.hit('pengling', o + i, vel=.45)
        if not big: s.hit('cymbal', o + 8, vel=.34)
        for i in range(8 if not big else 0): s.hit('drum', o + 15 + i / 8, vel=.3 + .05 * i, loose=.003)
    # it broadens: 2. 3 5 6 | 1
    o = at['close']
    s.hit('cymbal', o + 1.2, vel=.3); s.gliss(o + 1, o + 2, 50, 86, .6)
    for i in range(14): s.hit('drum', o + .25 + i / 8, vel=.3 + .05 * i, loose=.003)
    # the top of the pagoda
    o = at['top']
    s.hit('gong', o, vel=.85); s.hit('cymbal', o, vel=.62); s.hit('drum', o, vel=.95); s.hit('drum', o, vel=.9, midi=36); s.hit('pengling', o, vel=.6)
    for m, v in ((38, .8), (50, .8), (57, .6), (62, .8), (74, .7), (86, .5)): s.hit('zheng', o, m, v)
    s.pad(o, 2, ['1', '1'], .55, low=True)
    for i, (d, m) in enumerate([(0, 74), (1, 69), (2, 66), (3, 69), (4, 74)]): s.hit('bell', o + d, m, .72 - .07 * i)
    s.hit('bell', o, 62, .8); s.hit('harm', o + 5, 81, .32); s.hit('harm', o + 5.5, 86, .3); s.hit('zheng', o + 6.2, 74, .36); s.hit('bell', o + 6.2, 62, .22)
    marks = {k: round(T(v), 3) for k, v in at.items()}
    return s, T(at['top']) + 9.5, marks
