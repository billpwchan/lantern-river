# The further faces: 1024 x 512 of head each (as the head lies in the atlas), stacked as layers of one array, colour with
# hair in alpha and normal with occlusion. Painted sheets where there are any, laid on as tex.py does; else drawn from the
# two that were painted, which lie on the same uv: an old man out of the man, an old woman out of the woman, the children
# out of her skin.      python heads.py <work> <out dir> [paint dir]      (tex.py man and woman first)
import sys, os, json, subprocess, numpy as np, cv2
work, out = sys.argv[1:3]; PAINT = sys.argv[3] if len(sys.argv) > 3 else ''; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); from atlas import *
LAYERS = json.load(open(f'{HERE}/heads.json')); tmp = f'{work}/t'
base = {a: (lambda z: dict(A=z['S'], B=z['B'], flesh=z['sflesh'], hands=z['flesh']))(np.load(f'{tmp}/{a}_atlas.npz')) for a in ('man', 'woman')}; geo = {a: np.load(f'{work}/geo_{a}.npz') for a in ('man', 'child', 'woman')}
h, w = 512, 1024; rng = np.random.default_rng(11)
def fb(sx, sy=None, seed=0): r = np.random.default_rng(seed); sy = sy or sx; q = cv2.resize(r.random((h // sy + 2, w // sx + 2)).astype('f4'), (w, h), interpolation=cv2.INTER_CUBIC); return (q - q.mean()) / q.std()
def where(arch, face):
    """the painted pose's position of every texel, from the face's own eyes; mirrored, so one side is written for both"""
    D = geo[arch]; k = [str(f) for f in D['faces']].index(face); i = [i for i in range(int(D['n'])) if D['names'][i] == 'head' and D['lv'][i] == 0][0]; F = D[f'F{i}']; V = D[f'B{i}'] if k == 0 else D[f'B{i}_{k}']; e = D['eyes'][k]
    N = normals(V, F); im, tid = raster(place('head', D[f'U{i}']), np.concatenate([V[F], N[F]], 2).astype('f4')); im, m = im[:h, :w], tid[:h, :w] >= 0; return im[..., :3] - np.array([0, e[1], e[2]], 'f4'), im[..., 3:], m, abs(e[0])
bl = lambda a, s: cv2.GaussianBlur(np.asarray(a, 'f4'), (0, 0), s)
sm = lambda a, b_, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b_ - a), 0, 1))
g = lambda x, s: np.exp(-(x / s) ** 2)
yy_, xx_ = np.mgrid[0:h, 0:w]; EAR = ((xx_ % 512) > 362) & ((xx_ % 512) < 482) & (yy_ < 142)      # the ears lie apart from the head
def bare(A, m, flesh, p):
    """the skin with the hair taken off it: carried up from the brow and round from the neck"""
    lum = A[..., :3] @ np.array([0.3, 0.59, 0.11]); x, y, z = np.abs(p[..., 0]), p[..., 1], p[..., 2]
    side = np.clip((0.9 * float(flesh @ np.array([0.3, 0.59, 0.11])) - lum) / 0.08, 0, 1) * np.maximum(sm(0.048, 0.054, x) * sm(-0.07, -0.06, z) * (z > -0.07), (y > 0.045) * 1.0) * ~EAR      # the locks before the ear and down the nape
    hr = np.clip(cv2.dilate(np.maximum(A[..., 3] * ~EAR, side).astype('f4'), np.ones((9, 9), 'u1')) * 3, 0, 1); hr = np.clip(bl(hr, 2) * 1.3, 0, 1) * m; s = (hr < 0.05) & m; c, k = A[..., :3] * s[..., None], s.astype('f4')
    acc, wt = np.zeros_like(c), np.zeros((h, w), 'f4')
    for q in (6, 18, 50): cb, kb = bl(c, q), bl(k, q); a = np.clip(kb * 4, 0, 1) * (1 - wt); acc += cb / np.maximum(kb, 1e-4)[..., None] * a[..., None]; wt += a
    acc += flesh * (1 - wt)[..., None]; return A[..., :3] * (1 - hr[..., None]) + (acc * 0.6 + flesh * 0.4) * (1 + 0.025 * fb(4, seed=2) + 0.02 * fb(20, seed=3))[..., None] * hr[..., None]
def lines(p, ex, k=1.0):
    """the creases of an old face: how deep, per texel"""
    x, y, z = np.abs(p[..., 0]), p[..., 1], p[..., 2]; front = sm(0.075, 0.03, y); wv = fb(60, 60, 5) * 0.0016; d = np.zeros((h, w), 'f4'); fine = 0.75 + 0.25 * fb(14, 14, 6).clip(-1, 1)
    for i, (z0, wd, s) in enumerate(((0.0375, 0.044, 0.8), (0.047, 0.05, 1.0), (0.0565, 0.046, 0.85), (0.0655, 0.036, 0.5))): d += s * g(z - z0 - wv * 1.5 - 0.0035 * np.cos(x * 95 + i) * (x < 0.05), 0.0011) * sm(wd, wd * 0.65, x + 0.004 * fb(40, 40, 9 + i)) * front
    cx, cz = x - ex - 0.0165, z + 0.0005; r, a = np.hypot(cx, cz), np.arctan2(cz, cx)
    for a0, l, s in ((0.62, 0.021, 0.8), (0.26, 0.028, 1.0), (-0.08, 0.028, 1.0), (-0.42, 0.024, 0.85), (-0.76, 0.019, 0.6)): d += s * g((a - a0 - r * 9 * a0) * r + wv * 0.4, 0.0009) * sm(0.002, 0.006, r) * sm(l, l * 0.55, r)
    ux, uz = (x - ex) / 0.017, z + 0.0125
    for o, s in ((0.0, 0.9), (-0.0055, 0.8), (-0.0105, 0.45)): d += s * g(uz - o + 0.0055 * (1 - ux ** 2) - 0.004 + wv * 0.4, 0.001) * sm(1.15, 0.7, np.abs(ux)) * (y < 0.03)
    # nose to mouth, mouth to jaw, and beside them on the cheek
    t = np.clip((-0.036 - z) / 0.034, 0, 1); d += 1.25 * g(x - (0.0175 + 0.0125 * t ** 0.8) + wv * 0.5, 0.0013) * sm(-0.033, -0.039, z) * sm(-0.073, -0.064, z) * front
    t = np.clip((-0.074 - z) / 0.026, 0, 1); d += 0.9 * g(x - (0.0262 + 0.004 * t) + wv * 0.5, 0.0012) * sm(-0.072, -0.077, z) * sm(-0.102, -0.09, z) * front
    for x0, s in ((0.041, 0.55), (0.049, 0.5), (0.057, 0.4)): d += s * g(x - x0 - 0.0025 * np.sin(z * 90 + x0 * 200) - wv, 0.0011) * sm(-0.035, -0.045, z) * sm(-0.095, -0.075, z) * (y < 0.07)
    for i in range(7): d += 0.4 * g(x - 0.0035 - i * 0.0036 - wv * 0.3, 0.0006) * (sm(-0.0605, -0.057, z) * sm(-0.0475, -0.052, z) + 0.6 * sm(-0.0745, -0.078, z) * sm(-0.087, -0.082, z)) * (y < 0.03)
    for z0, s in ((-0.128, 1.0), (-0.142, 0.9), (-0.157, 0.7)): d += s * g(z - z0 - 0.06 * np.maximum(y - 0.02, 0) + 0.004 * np.cos(x * 60) + wv * 2, 0.0015)
    # and the skin's own fine crossing lines, where it is thinnest
    cr = np.clip(np.abs(fb(3, 9, 21)) * -1 + 0.55, 0, 1) * 0.35 + np.clip(np.abs(fb(9, 3, 22)) * -1 + 0.55, 0, 1) * 0.35; d += cr * (0.55 + 0.45 * sm(0.03, 0.06, x)) * 0.8; return np.clip(d * fine * k, 0, 1.6)
def old(arch, face, src, sunk, white, deep=1.0):
    A = base[src]['A'][:h, :w].copy(); fl = base[src]['flesh']; p, n, m, ex = where(arch, face); x, y, z = np.abs(p[..., 0]), p[..., 1], p[..., 2]; sk = bare(A, m, fl, p); hr = A[..., 3].copy(); lum = A[..., :3] @ np.array([0.3, 0.59, 0.11])
    # the hairline gone back, most at the temples, and the crown thin
    back = 0.017 if sunk else 0.0; low = 0.0 if sunk else 0.012; hr *= sm(0.0, 0.012, z - (0.062 - low + back * g(x - 0.042, 0.022) * 1.4 + back * 0.6) + 0.0022 * fb(12, seed=31) + 0.003 * fb(2, seed=32) + np.maximum(y - 0.035, 0) * 1.6)
    if sunk: hr *= 1 - 0.55 * sm(0.1, 0.125, z) * (0.6 + 0.4 * np.clip(fb(5, seed=33), -1, 1))
    d = lines(p, ex, deep); c = sk * np.array([0.97, 0.955, 0.94])
    mot = 0.5 * fb(26, seed=41) + 0.5 * fb(11, seed=42); c = c * (1 + mot[..., None] * np.array([0.02, 0.032, 0.036]))
    sp = np.zeros((h, w), 'f4')
    for _ in range(46):      # spots of age: temple, cheekbone, the bald brow
        px, py = rng.integers(0, w), rng.integers(0, h)
        if m[py, px] and (z[py, px] > 0.03 or (x[py, px] > 0.036 and z[py, px] > -0.055)): yy, xx = np.mgrid[0:h, 0:w]; r = rng.uniform(1.6, 5.0); sp = np.maximum(sp, sm(1.25, 0.7, np.hypot(xx - px, (yy - py) * rng.uniform(0.8, 1.25)) / r + 0.16 * fb(3, seed=50)) * rng.uniform(0.3, 0.75))
    c = c * (1 - sp[..., None] * np.array([0.2, 0.29, 0.34])); red = g(x - 0.043, 0.018) * g(z + 0.03, 0.016) * (y < 0.05) + 0.8 * g(x, 0.014) * g(z + 0.03, 0.012) * (y < 0.0); c = c * (1 - red[..., None] * np.array([0.0, 0.085, 0.075]))
    c = c * (1 - 0.3 * np.clip(d, 0, 1.3)[..., None] * np.array([0.62, 0.86, 1.0])); c = c * (1 - (g(x - ex, 0.019) * g(z + 0.012, 0.007) * (y < 0.04))[..., None] * np.array([0.09, 0.12, 0.1]))
    # brows and beard gone grey
    br = np.clip((sk @ np.array([0.3, 0.59, 0.11]) - bl(lum, 1)) * 0 + (0.86 * float(fl @ np.array([0.3, 0.59, 0.11])) - lum) / 0.12, 0, 1) * g(z - 0.017, 0.010) * (x > 0.008) * (x < 0.06) * (y < 0.05); hair = 0.5 + 0.18 * fb(6, 2, 61); c = c * (1 - 0.75 * br[..., None]) + (hair[..., None] * np.array([1.0, 0.97, 0.92]) * 0.75 + sk * 0.25) * 0.75 * br[..., None]
    if sunk: bd = sm(-0.036, -0.046, z) * sm(-0.125, -0.108, z) * sm(0.095, 0.07, y) * (1 - g(x, 0.022) * g(z + 0.066, 0.0055)); bd *= np.clip(0.55 + g(x, 0.03) * 0.5 - g(z + 0.055, 0.012) * g(x - 0.05, 0.016) * 0.7, 0, 1); fleck = bl((np.random.default_rng(62).random((h, w)) > 0.93).astype('f4'), 0.55) * 1.5; c = c * (1 - 0.10 * bd[..., None]) + (fleck * bd)[..., None] * np.array([0.17, 0.17, 0.165])
    # the painted strands kept, their black turned: white first at the temples, black longest at the nape
    st = lum / np.maximum(bl(lum * A[..., 3], 4) / np.maximum(bl(A[..., 3], 4), 1e-3), 0.02); st = np.clip(1 + (st - 1) * (1.1 if sunk else 1.5), 0.45, 1.75); gone = np.clip(white - 0.28 * sm(0.0, 0.09, y) + 0.12 * fb(24, seed=63) + (0.10 * fb(2, seed=65) if sunk else 0.35 * (st - 1)), 0, 1)
    hc = (0.075 + 0.50 * gone)[..., None] * st[..., None] * np.array([1.0, 0.985, 0.955]); hr = hr * np.clip(A[..., 3] * 1.5, 0, 1); c = c * (1 - hr[..., None]) + hc * hr[..., None]
    return np.dstack([c, hr]), d * 1.0, m, p
def child(face, boy):
    A = base['woman']['A'][:h, :w].copy(); fl = base['woman']['flesh']; p, n, m, ex = where('child', face); x, y, z = np.abs(p[..., 0]), p[..., 1], p[..., 2]; sk = bare(A, m, fl, p); lum = A[..., :3] @ np.array([0.3, 0.59, 0.11]); hr = A[..., 3].copy()
    keep = np.clip(g(x - ex, 0.021) * g(z, 0.010) * 1.6 + g(x, 0.026) * g(z + 0.066, 0.011) * 1.4 + 0.5 * g(x, 0.013) * g(z + 0.037, 0.006), 0, 1) * (y < 0.05); soft = bl(sk, 5) * (1 + 0.012 * fb(3, seed=71) + 0.012 * fb(12, seed=72))[..., None]; c = sk * keep[..., None] + (sk * 0.3 + soft * 0.7) * (1 - keep[..., None])
    tan = np.array([0.965, 0.925, 0.885]) if boy else np.array([1.0, 0.975, 0.95]); c = c * tan
    ck = g(np.hypot(x - 0.044, (z + 0.036) * 1.1), 0.021) * (y < 0.07); c = c * (1 - ck[..., None] * np.array([-0.012, 0.15, 0.125])); c = c * (1 - (0.6 * g(x, 0.011) * g(z + 0.03, 0.009) * (y < 0.0))[..., None] * np.array([0, 0.07, 0.06]))
    lp = g(x, 0.024) * g(z + 0.066, 0.0085) * (y < 0.03); c = c * (1 - lp[..., None] * np.array([-0.03, 0.05, 0.035])); ear = EAR * 1.0; c = c * (1 - ear[..., None] * np.array([0, 0.06, 0.06]))
    br = np.clip((0.84 * float(fl @ np.array([0.3, 0.59, 0.11])) - lum) / 0.12, 0, 1) * g(z - 0.018, 0.009) * (x > 0.008) * (y < 0.04); c = c * (1 - 0.35 * br[..., None]) + soft * 0.35 * br[..., None]
    if boy:
        # his crop is the man's, on a child's round hairline
        M = base['man']['A'][:h, :w]; line = 0.060 - 0.008 * g(x - 0.052, 0.014) + 0.0012 * fb(14, seed=81) + 0.0016 * fb(2, seed=86); grow = np.maximum(sm(-0.003, 0.006, z - line), sm(0.055, 0.066, y + 0.0012 * fb(12, seed=82) + 0.0015 * fb(2, seed=87)) * sm(-0.082, -0.07, z)) * (1 - sm(0.066, 0.07, x) * g(z + 0.018, 0.034) * sm(0.092, 0.08, y)) * ~EAR; hc = np.array([0.105, 0.095, 0.088]) * (1 + 0.16 * fb(2, 2, 83) + 0.12 * fb(3, 9, 84))[..., None]; hr = np.clip(grow, 0, 1) * m; c = c * (1 - hr[..., None] * 0.93) + hc * hr[..., None] * 0.93
    else:
        c = c * (1 - hr[..., None]) + A[..., :3] * 0.85 * hr[..., None]; pt = g(p[..., 0] + 0.0012 * fb(30, seed=85), 0.0011) * hr * sm(0.05, 0.06, z); c = c * (1 - 0.75 * pt[..., None]) + sk * 0.75 * 0.75 * pt[..., None]
    return np.dstack([c, hr]), np.zeros((h, w), 'f4'), m, p
def stage(face, dan):
    """painted for the play over her own skin: a white ground, rouge from the brow down over the lid and out on to the cheek, the eye drawn long and lifted, a brow like a leaf, a small red mouth; hair gummed flat round the face"""
    A = base['woman']['A'][:h, :w]; fl = base['woman']['flesh']; p, n, m, ex = where('woman', face); x, y, z = np.abs(p[..., 0]), p[..., 1], p[..., 2]; sk = bare(A, m, fl, p); lm = np.array([0.3, 0.59, 0.11]); front = sm(0.06, 0.03, y); mix = lambda c, q, k: c * (1 - k[..., None]) + np.asarray(q) * k[..., None]
    lum = sk @ lm; sh = np.clip(lum / np.maximum(bl(lum, 26), 0.05), 0.6, 1.25); flat = np.clip(g(z - 0.018, 0.0105) * (x > 0.004) * (x < 0.066) * (y < 0.05) * 1.6, 0, 1); sh = sh * (1 - flat) + flat; ground = np.array([0.955, 0.865, 0.825] if dan else [0.945, 0.845, 0.785])
    c = ground * (sh ** 0.55)[..., None]; rg = np.array([0.87, 0.33, 0.36] if dan else [0.86, 0.42, 0.37])
    r = g(np.maximum(np.abs(x - ex - 0.006) - 0.004, 0), 0.0185) * np.where(z > 0.004, g(z - 0.004, 0.0155), g(z - 0.004, 0.034)) * front * sm(0.004, 0.017, x); c = mix(c, rg * (sh ** 0.4)[..., None], np.clip(r * (0.95 if dan else 0.72), 0, 0.88))
    c = mix(c, ground * 1.02, 0.6 * g(x, 0.0055) * sm(-0.045, -0.03, z) * sm(0.045, 0.02, z) * front)
    ink = np.array([0.075, 0.05, 0.055]); line = lambda dst, wd: sm(wd + 0.0006, wd - 0.0006, np.abs(dst))
    # the line of the lashes: along the upper lid, thickening outward and carried on past the corner, up toward the temple
    u = (x - (ex - 0.0155)) / 0.031; top = 0.0002 + 0.0068 * np.sqrt(np.clip(1 - (2 * u - 1) ** 2, 0, 1)) + 0.0018 * u; e = line(z - top - 0.0004, 0.0009 + 0.0013 * np.clip(u, 0, 1)) * (u > 0.02) * (u < 0.98)
    v = np.clip((x - ex - 0.0125) / 0.0205, 0, 1); e = np.maximum(e, line(z - (0.0015 + 0.0095 * v ** 1.15), 0.0021 * (1 - v) ** 0.7 + 0.0002) * (x > ex + 0.0125) * (x < ex + 0.034)); lo = -0.0052 * np.sqrt(np.clip(1 - (2 * u - 1) ** 2, 0, 1)); e = np.maximum(e, 0.6 * line(z - lo + 0.0006, 0.0007) * (u > 0.45) * (u < 0.98)); c = mix(c, ink, np.clip(e, 0, 1) * front * 0.94)
    b = np.clip((x - 0.0105) / 0.052, 0, 1); bz = (0.0184 + 0.0112 * b ** 0.95 - 0.0038 * b ** 4) if dan else (0.0198 + 0.0095 * b - 0.0052 * b ** 3); wd = (0.0020 if dan else 0.0026) * np.clip(np.sin(np.pi * np.clip(b * 0.9 + 0.1, 0, 0.999)), 0, 1) ** 0.6; c = mix(c, ink * 1.1, sm(wd + 0.001, wd - 0.0008, np.abs(z - bz)) * (x > 0.0095) * (x < 0.063) * sm(0.063, 0.057, x) * 0.93 * (y < 0.05))
    # the mouth, drawn smaller than it is
    q = np.clip(x / 0.0175, 0, 1.2); up = 0.0062 * np.clip(1 - q ** 1.7, 0, 1) * (1 - 0.25 * g(x, 0.0035)); dn = 0.0078 * np.clip(1 - q ** 2.2, 0, 1); zl = z + 0.0665 - 0.0022 * np.clip(q, 0, 1) ** 2; lp = sm(0.0009, -0.0006, zl - up) * sm(-0.0009, 0.0006, zl + dn) * (x < 0.0185) * (y < 0.02); ox = np.clip(1.5 * g(zl, 0.012) * (x > 0.015) * (x < 0.03), 0, 1) * (y < 0.03); c = mix(c, ground * 0.985, ox * 0.75 * (1 - lp)); c = mix(c, np.array([0.74, 0.115, 0.13]) * np.clip(sh ** 1.2, 0.7, 1.1)[..., None], lp * 0.95)
    if dan:
        # little curls laid in a row along the brow, a long lock pasted down each side of the face to the jaw
        low = 0.0515 - 0.0065 * np.abs(np.sin(x * np.pi / 0.0175 + np.pi / 2)) ** 0.7 - 0.10 * np.clip(x - 0.047, 0, 1); sd = 0.0665 - 0.0105 * g(z - 0.012, 0.030) + 0.10 * np.clip(-0.045 - z, 0, 1) ; hr = np.maximum(sm(-0.0006, 0.0012, z - low), sm(-0.0008, 0.0012, x - sd) * sm(-0.074, -0.062, z) * (y < 0.075)); hr = np.maximum(hr, np.where(y > 0.05, A[..., 3], 0)) * ~EAR
    else: hr = np.maximum(A[..., 3] * (z > 0.03), np.maximum(sm(-0.0006, 0.0012, z - 0.054 + 0.1 * np.clip(x - 0.05, 0, 1)), np.where(y > 0.055, A[..., 3], 0))) * ~EAR
    st = 0.07 * (1 + 0.35 * fb(2, 34, 91) * 0.5 + 0.2 * fb(5, 60, 92)); c = mix(c, st[..., None] * np.array([1.0, 0.95, 0.95]), hr); return np.dstack([c, hr]), np.zeros((h, w), 'f4'), m, p, mix(sk, st[..., None] * np.array([1.0, 1.0, 1.0]), hr)
def painted(arch, face):
    """a sheet painted for this face (front, and round to the ear) laid back on it and its mirror image on the other side; what it
    does not see, the nape and behind the ears, from the head that has all four, brought to the same colours"""
    src = 'woman' if arch == 'woman' or face == 'g7' else 'man'; A0 = base[src]['A'][:h, :w]; lm = np.array([0.3, 0.59, 0.11]); D = geo[arch]; k = [str(f) for f in D['faces']].index(face); names = [str(x) for x in D['names']]
    i = [i for i in range(int(D['n'])) if names[i] == 'head' and D['lv'][i] == 0][0]; F, V = D[f'F{i}'], D[f'B{i}_{k}']; p, n, m, ex = where(arch, face); e = D['eyes'][k]; q = (p[m] + np.array([0, e[1], e[2]])).astype(float); nn = unit(n[m].astype(float))
    cams = json.load(open(f'{PAINT}/../paint/{face}_cams.json')); sh = cv2.cvtColor(cv2.imread(f'{PAINT}/{face}_a/out.png'), cv2.COLOR_BGR2RGB).astype('f4') / 255; acc, wt = np.zeros((len(q), 3)), np.full(len(q), 1e-9)
    def proj(P, c, flip):
        P = P * [-1, 1, 1] if flip else P; d = P - c['c']; a = c['a']; f = d @ [-np.sin(a), np.cos(a), 0]; return np.stack([c['W'] / 2 + c['f'] * (d @ [np.cos(a), np.sin(a), 0]) / f, c['H'] / 2 - c['f'] * d[..., 2] / f], -1), f
    for v, c in cams.items():
        if c['sheet'] != 'a': continue
        sc = sh.shape[1] / (2 * c['W']); im = cv2.resize(sh[:, int(c['x'] * sc):int((c['x'] + c['W']) * sc)], (c['W'], c['H']), interpolation=cv2.INTER_AREA); P2, dz = proj(V, c, False); _, tid, zb = raster(P2[F], np.zeros((len(F), 3, 1), 'f4'), w=c['W'], h=c['H'], depth=dz[F].astype('f4')); inn = cv2.erode((tid >= 0).astype('u1'), np.ones((9, 9), 'u1'))
        for fl in ((False,) if v == '0' else (False, True)):
            xy, dep = proj(q, c, fl); vd = unit(np.array(c['c']) * ([-1, 1, 1] if fl else [1, 1, 1]) - q); fac = (vd * nn).sum(1); xi, yi = np.clip(xy[:, 0].astype(int), 0, c['W'] - 1), np.clip(xy[:, 1].astype(int), 0, c['H'] - 1); vis = (inn[yi, xi] > 0) & (dep < zb[yi, xi] + 0.004) & (q[:, 2] - e[2] > -0.112 + 0.02 * np.clip((q[:, 1] - e[1]) / 0.1, 0, 1))
            pad = -len(xy) % 4096; r = np.concatenate([xy, np.zeros((pad, 2))]).astype('f4').reshape(-1, 4096, 2) - 0.5; s = cv2.remap(im, r[..., 0], r[..., 1], cv2.INTER_LINEAR).reshape(-1, 3)[:len(xy)]; u = np.where(vis, np.clip(fac - 0.12, 0, 1) ** (3 if v != '0' else 2.2), 0) * (1.5 if v == '0' else 1); acc += s * u[:, None]; wt += u
    C = np.zeros((h, w, 3), 'f4'); C[m] = acc / wt[:, None]; K = np.zeros((h, w), 'f4'); K[m] = np.clip((wt - 0.004) / 0.05, 0, 1); K = np.minimum(K, np.clip(bl(K, 5) / np.maximum(bl(m, 5), 0.05) * 2 - 1, 0, 1)) * m * (~EAR if src == 'woman' else 1); x, y, z = np.abs(p[..., 0]), p[..., 1], p[..., 2]
    if face == 'w55': k = (np.clip(g(x - 0.043, 0.02) * g(z + 0.03, 0.026) * (y < 0.05) + g(x, 0.02) * g(z + 0.02, 0.026) * (y < 0.01), 0, 1) * 0.75)[..., None]; C = C * (1 - k) + (bl(C, 4) + (C - bl(C, 4)).mean(-1, keepdims=True) * 0.4) * k      # her veins, laid on too thick
    if face == 'm35':      # his brows meet in the paint: a gap between them, the skin there from just above and below
        k = sm(0.0175, 0.0095, x + 0.0012 * fb(3, seed=163)) * sm(-0.002, 0.005, z) * sm(0.026, 0.020, z) * (y < 0.03) * m; f_ = np.median(C[(x < 0.012) & (z > 0.023) & (z < 0.031) & (y < 0.03) & m], 0) * 0.97; C = C * (1 - k[..., None]) + f_ * (1 + 0.05 * fb(3, seed=161) + 0.04 * fb(9, seed=162))[..., None] * k[..., None]
    # hair: where it grows, dark or without the skin's colour in it
    lum = C @ lm; sat = (C.max(-1) - C.min(-1)) / np.maximum(C.max(-1), 0.05); grow = np.maximum(sm(0.030, 0.040, z), sm(0.050, 0.064, y) * sm(-0.077, -0.066, z)) * ~EAR; hr = np.maximum(np.clip(((0.40 if src == 'woman' else 0.44) - lum) / 0.16, 0, 1), np.clip((0.37 - bl(sat, 1.0)) / 0.12, 0, 1)) * grow; hr = bl(hr, 1.6) * m
    if face == 'm28':      # his hairline came back cut in steps: the same line smoothed, single hairs over it
        mean = lambda q, s_: bl(C * q[..., None], s_) / np.maximum(bl(q, s_), 1e-3)[..., None]; hb = bl(hr, 9) / np.maximum(bl(m, 9), 0.05); k = (sm(0.02, 0.12, hb) * sm(0.98, 0.88, hb) * sm(0.030, 0.040, z) * sm(0.5, 0.9, K))[..., None]; s_, d_ = (bl(hr, 2) < 0.02).astype('f4') * m, (bl(hr, 2) > 0.97).astype('f4') * m
        q = np.random.default_rng(171).random((h, w)).astype('f4'); q = cv2.GaussianBlur(q, (0, 0), sigmaX=0.7, sigmaY=1.8); q = (q - q.mean()) / q.std(); n_ = sm(0.28, 0.72, hb + 0.045 * q); C = C * (1 - k) + (mean(s_, 10) * (1 + 0.03 * fb(3, seed=172))[..., None] * (1 - n_[..., None]) + mean(d_, 8) * (1 + 0.16 * q)[..., None] * n_[..., None]) * k; hr = hr * (1 - k[..., 0]) + n_ * k[..., 0]
    fl = np.median(C[m & (K > 0.9) & (hr < 0.02) & (x > 0.02)], 0); fl0 = base[src]['flesh']; hm = m & (K > 0.9) & (hr > 0.7); hm0 = m & (A0[..., 3] > 0.7); hc, hc0 = np.median(C[hm], 0), np.median(A0[..., :3][hm0], 0); hc = np.array([0.50, 0.485, 0.46]) if face == 'm68' else hc; h0 = A0[..., 3:4]
    far = A0[..., :3] * (fl / fl0) * (1 - h0) + np.clip(hc + (A0[..., :3] - hc0) * (0.5 + 0.9 * float(hc @ lm) / max(float(hc0 @ lm), 0.02) * 0.4), 0.01, 1) * h0
    # carried over the seam: how much lighter or darker the paint is there, fading out behind
    on = ((K > 0.5) & (np.abs(hr - h0[..., 0]) < 0.35)).astype('f4')[..., None]; r = np.ones_like(C); t = np.zeros((h, w, 1), 'f4')
    for s_ in (8, 20, 48): a, b_, w_ = bl(C * on, s_), bl(far * on, s_), np.clip(bl(on[..., 0], s_)[..., None] * 5, 0, 1); r += (np.clip((a + 1e-3) / (b_ + 1e-3), 0.7, 1.4) - 1) * w_ * (1 - t); t += w_ * (1 - t)
    far = far * r; k_ = K[..., None]; return np.dstack([C * k_ + far * (1 - k_), hr * K + A0[..., 3] * (1 - K)]), np.zeros((h, w), 'f4'), m, p
def kin(arch, face, tone, age=0.0, grey=0.0, brow=0.0, line=0.0, lip=0.0, freck=0.0, seed=1):
    """another grown face out of the painted one: its own tone, creases, brows, hairline and hair"""
    src = 'woman' if arch == 'woman' else 'man'; A = base[src]['A'][:h, :w].copy(); fl = base[src]['flesh']; p, n, m, ex = where(arch, face); x, y, z = np.abs(p[..., 0]), p[..., 1], p[..., 2]; sk = bare(A, m, fl, p); lm = np.array([0.3, 0.59, 0.11]); lum = A[..., :3] @ lm; hr = A[..., 3].copy()
    d = lines(p, ex, age) if age else np.zeros((h, w), 'f4'); mot = 0.6 * fb(24, seed=seed) + 0.4 * fb(9, seed=seed + 1); c = sk * np.array(tone) * (1 + mot[..., None] * np.array([0.014, 0.022, 0.026])); sun = g(x - 0.043, 0.02) * g(z + 0.028, 0.018) * (y < 0.05) + 0.8 * g(x, 0.013) * g(z + 0.03, 0.013) * (y < 0); c = c * (1 - sun[..., None] * np.array([0.02, 0.07, 0.07]) * (1 + freck))
    if freck: q = np.random.default_rng(seed + 2).random((h, w)); c = c * (1 - freck * np.clip(bl((q > 0.985).astype('f4'), 1.1) * 5, 0, 1) * np.clip(sun * 1.6, 0, 1))[..., None] ** np.array([0.6, 1.0, 1.2])
    c = c * (1 - 0.3 * np.clip(d, 0, 1.3)[..., None] * np.array([0.6, 0.85, 1.0])); br = np.clip((0.86 * float(fl @ lm) - lum) / 0.12, 0, 1) * g(z - 0.017, 0.010) * (x > 0.008) * (x < 0.06) * (y < 0.05)
    c = c * (1 - (max(brow, 0) * 0.45 * br)[..., None]) + (sk * np.array(tone) * max(-brow, 0) * br[..., None] + c * 0) if brow >= 0 else c * (1 + brow * br[..., None] * 0.6) - brow * 0.6 * br[..., None] * bl(sk, 6) * np.array(tone)
    if lip: k = g(x, 0.024) * g(z + 0.066, 0.0085) * (y < 0.03) * lip; c = c * (1 - k[..., None] * np.array([0.02, 0.1, 0.08]))
    if line > 0: hr = hr * sm(0.0, 0.012, z - 0.058 - line * (0.4 + 1.2 * g(x - 0.042, 0.02)) + 0.002 * fb(10, seed=seed + 3) + np.maximum(y - 0.035, 0) * 1.6)
    st = np.clip(lum / np.maximum(bl(lum * A[..., 3], 4) / np.maximum(bl(A[..., 3], 4), 1e-3), 0.02), 0.45, 1.75); dark = 0.085 if src == 'woman' else 0.12; gone = np.clip(grey + 0.35 * (st - 1) + 0.15 * fb(18, seed=seed + 4) * (grey > 0), 0, 1) * (grey > 0)
    hc = ((dark + 0.42 * gone) * st)[..., None] * np.array([1.0, 0.975, 0.95]); hr = hr * np.clip(A[..., 3] * 1.5, 0, 1); return np.dstack([c * (1 - hr[..., None]) + hc * hr[..., None], hr]), d, m, p
make = {'m28': lambda: kin('man', 'm28', (1.02, 1.0, 0.97), brow=0.3, seed=101), 'm35': lambda: kin('man', 'm35', (0.86, 0.79, 0.73), age=0.25, brow=1.0, seed=111), 'm55': lambda: kin('man', 'm55', (1.08, 1.1, 1.06), age=0.55, grey=0.5, brow=-0.4, line=0.012, seed=121), 'w22': lambda: kin('woman', 'w22', (1.03, 1.035, 1.03), brow=-0.3, seed=131), 'w45': lambda: kin('woman', 'w45', (0.86, 0.79, 0.71), age=0.4, grey=0.12, brow=-0.2, freck=0.5, seed=141), 'w55': lambda: kin('woman', 'w55', (0.98, 0.93, 0.89), age=0.5, grey=0.35, brow=-0.5, seed=151), 'dan': lambda: stage('dan', True), 'sheng': lambda: stage('sheng', False), 'm68': lambda: old('man', 'm68', 'man', True, 0.95), 'w70': lambda: old('woman', 'w70', 'w45', False, 0.72, 0.7), 'g7': lambda: child('g7', False), 'b7': lambda: child('b7', True)}
base['w45'] = dict(base['woman'], A=painted('woman', 'w45')[0].astype('f4')); base['w45']['flesh'] = (lambda A, n: np.median(A[..., :3][(A[..., 3] < 0.02) & (n > 0.02)], 0))(base['w45']['A'], np.abs(where('woman', 'w45')[0][..., 0]))      # the old woman is made from the elder of the two
fa, fb_, flesh = [], [], {}
for L in LAYERS:
    A, d, m, p, *rel = painted(L['mesh'], L['face']) if PAINT and os.path.exists(f"{PAINT}/{L['face']}_a/out.png") else make[L['face']](); src = 'woman' if L['mesh'] in ('woman', 'child') else 'man'; B = base[src]['B'][:h, :w].copy(); hr = A[..., 3]
    on = lambda a: spread(np.asarray(a, 'f4')[..., None], m, 14).reshape(h, w)      # carried out past the seam, which would show as a smooth line
    l = bl(on((rel[0] if rel else A[..., :3]) @ np.array([0.3, 0.59, 0.11], 'f4')), 0.7); hp = (l - bl(l, 5)) * (1 + 1.2 * on(hr)) - bl(on(d), 0.6) * 0.055 * (1 - on(hr)); hp = hp.astype('f4'); gx, gy = cv2.Sobel(hp, cv2.CV_32F, 1, 0, ksize=3) / 8, cv2.Sobel(hp, cv2.CV_32F, 0, 1, ksize=3) / 8; mm = m
    B[..., 0] = np.where(mm, 0.5 - np.clip(gx * 2.6, -0.3, 0.3), 0.5); B[..., 1] = np.where(mm, 0.5 - np.clip(gy * 2.6, -0.3, 0.3), 0.5); B[..., 2] *= 1 - 0.18 * np.clip(bl(d, 1.0), 0, 1)
    A = spread(np.clip(A, 0, 1).astype('f4'), m, 14); B = spread(np.clip(B, 0, 1).astype('f4'), m, 14); q = (hr < 0.02) & m & (np.abs(p[..., 0]) > 0.02); flesh[L['face']] = np.median(A[..., :3][q], 0)
    cv2.imwrite(f"{tmp}/h_{L['face']}_a.png", cv2.cvtColor((A * 255 + 0.5).astype('u1'), cv2.COLOR_RGBA2BGRA)); cv2.imwrite(f"{tmp}/h_{L['face']}_b.png", cv2.cvtColor((B * 255 + 0.5).astype('u1'), cv2.COLOR_RGB2BGR)); fa.append(f"{tmp}/h_{L['face']}_a.png"); fb_.append(f"{tmp}/h_{L['face']}_b.png")
for k, f in (('a', fa), ('b', fb_)): subprocess.run(['basisu', '-ktx2', '-tex_type', '2darray', '-uastc', '-uastc_level', '2', '-uastc_rdo_l', '0.6', '-mipmap', '-linear', '-mip_clamp', *f, '-output_file', f'{out}/heads_{k}.ktx2'], check=True, stdout=subprocess.DEVNULL)
# how the hands go with each face: its flesh against the flesh the hands were painted for, in linear light
json.dump([[round(float(v), 3) for v in (flesh[L['face']] / base[{'child': 'man', 'worker': 'man'}.get(L['mesh'], L['mesh'])]['hands']) ** 2.2] for L in LAYERS], open(f'{tmp}/flesh.json', 'w')); print([(L['face'], (flesh[L['face']] * 255).round().tolist()) for L in LAYERS], [os.path.getsize(f'{out}/heads_{k}.ktx2') for k in 'ab'])
