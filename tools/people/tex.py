# The two textures of one archetype.
# A: skin as painted (sRGB) and in alpha where hair grows; cloth: r how worn (0.5 as dyed), g the printed figure, b grime, alpha trim
# B: normal xy (tangent frame of the atlas uv, as three derives it), occlusion
# python tex.py <work> <arch> <paint dir> <out dir>       (numpy, cv2; geo.py first)
import sys, os, json, subprocess, numpy as np, cv2
work, arch, paint, out = sys.argv[1:5]; HERE = os.path.dirname(os.path.abspath(__file__))
# the sheets a skin is made from, each laid on the head it was painted for: they share one uv. His has all four views; of the
# women there are the front and the three-quarters only, of two of them, and what lies behind the ears is drawn
SRC = {'man': [('m42', 'ab')], 'woman': [('w22', 'a'), ('w45', 'a')]}[arch]; woman = arch == 'woman'
sys.path.insert(0, HERE); from atlas import *
D = np.load(f'{work}/geo_{arch}.npz'); n = int(D['n']); names = [str(x) for x in D['names']]
L0 = [i for i in range(n) if D['lv'][i] == 0]; UVP = {i: place(names[i], D[f'U{i}']) for i in range(n)}
A = np.zeros((H, W, 4), 'f4'); A[..., :3] = 0.5; Bt = np.zeros((H, W, 3), 'f4'); Bt[...] = [0.5, 0.5, 1]; cover = np.zeros((H, W), bool)

# ---------------------------------------------------------------- skin: the four painted views laid back on the head, and their mirror images on its other side
hd = names.index('head'); parts = [i for i in L0 if names[i] in ('head', 'eyeL', 'eyeR')]
def project(p, c, flip):
    q = p * [-1, 1, 1] if flip else p; a = c['a']; d = q - c['c']; f = d @ [-np.sin(a), np.cos(a), 0]; x = d @ [np.cos(a), np.sin(a), 0]
    return np.stack([c['W'] / 2 + c['f'] * x / f, c['H'] / 2 - c['f'] * d[..., 2] / f], -1), f
def seat(face, sheets):
    """the head as this face has it, and its painted views"""
    k = [str(f) for f in D['faces']].index(face); B_ = lambda i: D[f'B{i}_{k}' if k else f'B{i}']; VB = np.concatenate([B_(i) for i in parts]); off = np.cumsum([0] + [len(B_(i)) for i in parts]); FB = np.concatenate([D[f'F{i}'] + o for i, o in zip(parts, off)]); vs = []
    for v, c in json.load(open(f'{paint}/../paint/{face}_cams.json')).items():
        if c['sheet'] not in sheets: continue
        im = cv2.cvtColor(cv2.imread(f"{paint}/{face}_{c['sheet']}/out.png"), cv2.COLOR_BGR2RGB).astype('f4') / 255; sc = im.shape[1] / (2 * c['W']); im = im[:, int(c['x'] * sc):int((c['x'] + c['W']) * sc)]; im = cv2.resize(im, (c['W'], c['H']), interpolation=cv2.INTER_AREA)
        P2, dz = project(VB, c, False); _, tid, zb = raster(P2[FB], np.zeros((len(FB), 3, 1), 'f4'), w=c['W'], h=c['H'], depth=dz[FB].astype('f4'))
        full = cv2.dilate((tid >= 0).astype('u1'), np.ones((3, 3), 'u1')); inn = cv2.erode(full, np.ones((9, 9), 'u1')); vs += [(float(v), c, im, inn, zb, False), (float(v), c, im, inn, zb, True)]
    return B_(hd), D['eyes'][k], vs
def take(im, xy):
    k = -len(xy) % 4096; q = np.concatenate([xy, np.zeros((k, 2))]).astype('f4').reshape(-1, 4096, 2) - 0.5; return cv2.remap(im, q[..., 0], q[..., 1], cv2.INTER_LINEAR).reshape(-1, 3)[:len(xy)]
def lay(i, Vb, e, views):
    F = D[f'F{i}']; Nb = normals(Vb, F); at = np.concatenate([Vb[F], Nb[F]], 2); img, tid = raster(UVP[i], at); m = tid >= 0; p, nn = img[m][:, :3].astype(float), unit(img[m][:, 3:6]).astype(float)
    col, wt = np.zeros((len(p), 3)), np.zeros(len(p)) + 1e-9
    for v, c, im, inn, zb, fl in views:
        if v == 0 and fl: continue
        xy, dep = project(p, c, fl); cam = np.array(c['c']) * ([-1, 1, 1] if fl else [1, 1, 1]); vd = unit(cam - p); fac = (vd * nn).sum(1); xi, yi = np.clip(xy[:, 0].astype(int), 0, c['W'] - 1), np.clip(xy[:, 1].astype(int), 0, c['H'] - 1)
        ins = (xy[:, 0] > 1) & (xy[:, 0] < c['W'] - 2) & (xy[:, 1] > 1) & (xy[:, 1] < c['H'] - 2); vis = ins & (inn[yi, xi] > 0) & (dep < zb[yi, xi] + 0.004) & ((len(views) > 4) | (p[:, 2] - e[2] > -0.112 + 0.2 * np.clip(p[:, 1] - e[1], 0, 0.1)))      # (without the views behind, only what is above the collar)
        w = np.where(vis, np.clip(fac - 0.12, 0, 1) ** (3 if v else 2.2), 0) * (1.5 if v == 0 else 1); s = take(im, xy); col += s * w[:, None]; wt += w
    r = np.zeros((H, W, 3), 'f4'); r[m] = (col / wt[:, None]); got = np.zeros((H, W), 'f4'); got[m] = wt; return r, m, got
def fill(r, m, got):
    got = got > 0.004
    hole = (m & ~got).astype('u1'); x0, x1 = np.where(m.any(0))[0][[0, -1]]; y0, y1 = np.where(m.any(1))[0][[0, -1]]; bx = (slice(max(y0 - 4, 0), y1 + 5), slice(max(x0 - 4, 0), x1 + 5))
    im8 = (np.clip(r[bx], 0, 1) * 255).astype('u1'); hm = cv2.dilate((~got[bx]).astype('u1'), np.ones((3, 3), 'u1')); r = r.copy(); q = cv2.inpaint(im8, hm, 4, cv2.INPAINT_TELEA).astype('f4') / 255; k = hm.astype(bool); t = r[bx]; t[k] = q[k]; r[bx] = t; return r
bl = lambda a, s_: cv2.GaussianBlur(np.asarray(a, 'f4'), (0, 0), s_); lm = np.array([0.3, 0.59, 0.11]); sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1)); g_ = lambda x, s_: np.exp(-(x / s_) ** 2)
def skin(face, sheets):
    """her or his colour over the head, hair in alpha, and where each texel lies from the eyes"""
    Vb, e, views = seat(face, sheets); c, m, got = lay(hd, Vb, e, views); print(face, 'head texels', m.sum(), 'painted', round((got > 0.004).sum() / m.sum(), 3)); pos, _ = raster(UVP[hd], Vb[D[f'F{hd}']].astype('f4')); pos = pos - np.array([0, e[1], e[2]], 'f4'); y, z = pos[..., 1], pos[..., 2]
    if 'b' in sheets: c = fill(c, m, got)
    # hair: dark, and where hair grows: above the brow or behind the ear's front, never on the face
    grow = np.clip((z - 0.034) / 0.008, 0, 1); grow = np.maximum(grow, np.clip((y - 0.052) / 0.012, 0, 1) * np.clip((z + 0.075) / 0.01, 0, 1)); h = bl(np.clip(((0.40 if woman else 0.46) - c @ lm) / 0.16, 0, 1) * grow, 1.2) * m
    if 'b' not in sheets: c, h = behind(c, m, got, h, pos)
    return c, h, m, pos, np.median(c[m & (h < 0.02) & (np.abs(pos[..., 0]) > 0.02)], 0)
def outward_(c, m):
    """the colour at the edge carried outward, so the smaller mips have no other in them"""
    _, l = cv2.distanceTransformWithLabels((~m).astype('u1'), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL); t = np.zeros((l.max() + 1, c.shape[2]), 'f4'); t[l[m]] = c[m]; return t[l]
def behind(c, m, got, h, pos):
    """the back of a woman's head: his skin's grain in her colour, and her hair drawn, every strand on its way to the knot"""
    x, y, z = pos[..., 0], pos[..., 1], pos[..., 2]; K = np.clip((got - 0.004) / 0.05, 0, 1); ear = ((np.mgrid[0:H, 0:W][1] % 512) > 362) & ((np.mgrid[0:H, 0:W][1] % 512) < 482) & (np.mgrid[0:H, 0:W][0] < 142) & (np.mgrid[0:H, 0:W][1] < 1024); K = np.minimum(K, np.clip(bl(K, 5) / np.maximum(bl(m, 5), 0.05) * 2 - 1, 0, 1)) * m * ~ear      # (faded in from the edge of the paint, not from the seam down the middle)
    fl = np.median(c[m & (K > 0.9) & (h < 0.02) & (np.abs(x) > 0.02)], 0); z_ = np.load(f'{work}/t/man_atlas.npz'); M = np.zeros((H, W, 4), 'f4'); M[:512, :1024] = z_['S']; a = M[..., :3]; q = (bl(M[..., 3], 3) < 0.05) & m; w = q[..., None].astype('f4'); lo = bl(a * w, 6) / np.maximum(bl(w[..., 0], 6), 1e-3)[..., None]; far = fl * 0.97 * (1 + np.clip(a / np.maximum(lo, 0.05) - 1, -0.2, 0.2) * w)
    far = np.where(ear[..., None], fl * np.clip(a / z_['sflesh'], 0.2, 1.5) ** 0.9, far)      # the ears: his, in her colour (from three-quarters hers are half seen)
    # she turns her head up from the nape in one line, a little lower in the middle, short hairs loose along it
    n = np.random.default_rng(7); a_ = np.arctan2(z - 0.004, np.abs(x)) + np.pi; d_ = np.hypot(x, z - 0.004) + 0.4 * np.maximum(y - 0.05, 0)
    def row(f, s_, v):      # strands f to the radian, each a few centimetres long, gone where they would be finer than the picture
        t = cv2.GaussianBlur(np.tile(n.random((256, 2048)).astype('f4'), (1, 2)), (0, 0), sigmaX=s_, sigmaY=1.2)[:, 512:2560]; u = (a_ + 0.05 * np.sin(d_ * 45 + a_ * 3)) * f; s = cv2.remap(np.hstack([t, t[:, :2]]), (u % 2048).astype('f4'), ((d_ * v + 9 * np.sin(a_ * 17)) % 255).astype('f4'), cv2.INTER_LINEAR); return (s - t.mean()) / t.std() * sm(0.0002, 0.0005, d_ / f)
    st = 0.65 * row(170, 0.8, 60) + 0.6 * row(75, 0.9, 40) + 0.45 * row(24, 1.0, 25); hc = np.median(c[m & (K > 0.9) & (h > 0.8)], 0); hd_ = np.clip(hc * (1 + 0.17 * st[..., None]) + 0.010 * np.clip(st - 1.3, 0, 2)[..., None], 0.012, 1)
    line = -0.070 - 0.010 * g_(x, 0.022) + 0.0016 * st; gr = np.maximum(sm(-0.007, 0.007, z - line) * sm(0.050, 0.062, y), sm(0.034, 0.046, z)) * ~ear * m; k = K[..., None]; hh = h * K + gr * (1 - K); far = far * (1 - gr[..., None]) + hd_ * gr[..., None]
    return c * k + far * (1 - k), hh
sk, hair, m, pos, flesh = skin(*SRC[0]); src = np.dstack([sk, hair]).astype('f4'); src = np.where(m[..., None], src, outward_(src, m))[:512, :1024]; sflesh = flesh
if woman:
    # herself: the young one's face browner and a few years on, her brows fuller, under the other's hair, combed straight back with no white in it yet
    s2, h2, _, _, f2 = skin(*SRC[1]); x, y, z = np.abs(pos[..., 0]), pos[..., 1], pos[..., 2]; tone = (flesh * 0.4 + f2 * 0.6) * [1.03, 1.02, 1.02]; a, b = sk * (1 + (tone / flesh - 1) * (1 - hair)[..., None]), s2 * (1 + (tone / f2 - 1) * (1 - h2)[..., None]); lip = (g_(x, 0.024) * g_(z + 0.066, 0.0085) * (y < 0.03))[..., None]
    a = a + 0.5 * (b - bl(b, 5)) * (1 - lip) * (1 - g_(z, 0.016) * (x > 0.012) * (x < 0.056))[..., None]; a = a * (1 - 0.22 * lip) + (tone * [0.90, 0.72, 0.70]) * 0.22 * lip; br = np.clip((0.86 * float(tone @ lm) - a @ lm) / 0.12, 0, 1) * g_(z - 0.018, 0.009) * (x > 0.008) * (x < 0.06) * (y < 0.05); a = a * (1 - 0.38 * br)[..., None]
    dk = np.clip(b @ lm / 0.17, 1, None)[..., None]; b = b * (1 - h2[..., None]) + ((b @ lm)[..., None] * [1.05, 0.98, 0.94]) / dk * h2[..., None]; w = np.maximum(sm(0.026, 0.040, z), sm(0.020, 0.038, y) * np.maximum(sm(-0.050, -0.030, z), sm(0.042, 0.054, y)))[..., None]; sk, hair = a * (1 - w) + b * w, hair * (1 - w[..., 0]) + h2 * w[..., 0]; flesh = np.median(sk[m & (hair < 0.02) & (x > 0.02)], 0)
A[m, :3] = np.clip(sk[m], 0, 1); A[m, 3] = hair[m]; cover |= m; F, Vb = D[f'F{hd}'], D[f'B{hd}']; print('flesh', (flesh * 255).round())
# the eyes are drawn: a brown iris in warm white, darker under the upper lid, a little blood in the corners
for k_, nm in enumerate(('eyeL', 'eyeR')):
    i = [k for k in L0 if names[k] == nm][0]; me = raster(UVP[i], np.zeros((len(UVP[i]), 3, 1), 'f4'))[1] >= 0; me = cv2.dilate(me.astype('u1'), np.ones((3, 3), 'u1')) > 0; Q = 4; n = np.random.default_rng(17 + k_); yy, xx = (np.mgrid[0:120 * Q, 0:120 * Q] + 0.5) / Q - 60; u, v = xx * 0.24, -yy * 0.24 + (1.5 if woman else 1.9)      # (mm from the middle of the eye: 100 texels to 24 mm)
    u = u + (0.3 if nm == 'eyeL' else -0.3); rr, an = np.hypot(u, v), np.arctan2(v, u); fib = lambda q, s_: np.interp((an + np.pi) / (2 * np.pi) * q, np.arange(q + 1), (lambda t: np.r_[t, t[0]])(n.random(q)), period=q) - 0.5; R = 5.3 if woman else 5.1; t = np.clip((rr - 1.75) / (R - 1.75), 0, 1)
    ir = np.array([0.315, 0.20, 0.125]) * (1 + 0.5 * fib(70, 0) + 0.35 * fib(26, 0))[..., None] * (1.12 - 0.35 * t ** 2)[..., None]; ir = ir * (1 - 0.55 * sm(0.80, 1.0, t))[..., None]; ir = ir * (1 - 0.93 * sm(1.95, 1.65, rr))[..., None]
    wh = np.array([0.71, 0.675, 0.63]) * (1 - np.array([0.02, 0.10, 0.11]) * sm(6.0, 10.5, np.abs(u))[..., None]) * (1 + 0.05 * cv2.GaussianBlur(n.random(u.shape).astype('f4') - 0.5, (0, 0), 7) * 12)[..., None]; e_ = sm(R - 0.35, R + 0.35, rr)[..., None]; q = (ir * (1 - e_) + wh * e_) * (1 - 0.5 * sm(-0.6, 4.6, v))[..., None]; q = cv2.resize(q.astype('f4'), (120, 120), interpolation=cv2.INTER_AREA)
    cx, cy = 1772 + (120 if nm == 'eyeR' else 0) + 50, 108 - 50; box = np.zeros((H, W, 3), 'f4'); y0, x0 = max(cy - 60, 0), cx - 60; box[y0:cy + 60, x0:x0 + 120] = q[y0 - (cy - 60):]; A[me, :3] = box[me]; A[me, 3] = 0; cover |= me
rng = np.random.default_rng(3); fbm = sum(cv2.resize(rng.random((H // s + 1, W // s + 1)).astype('f4'), (W, H), interpolation=cv2.INTER_CUBIC) / k for s, k in ((64, 1), (24, 1.6), (8, 2.6), (3, 4))); fbm = (fbm - fbm.mean()) / fbm.std()
# his hands with the forearms on: the working man's sleeves are turned up
Dh = D if woman else np.load(f'{work}/geo_worker.npz'); handnm = [str(x) for x in Dh['names']]
for nm in ('handL', 'handR'):
    i = [k for k in range(int(Dh['n'])) if handnm[k] == nm and Dh['lv'][k] == 0][0]; F, V, N, O = Dh[f'F{i}'], Dh[f'V{i}'], Dh[f'N{i}'], Dh[f'O{i}']; im, tid = raster(place(nm, Dh[f'U{i}']), np.concatenate([V[F], N[F], O[F][..., None]], 2).astype('f4')); me = tid >= 0
    # the back of the hand browner from the sun, the palm paler, blood in the knuckles and tips
    back = np.clip(im[..., 3] * np.sign(im[..., 0]) * 0.8 + 0.5, 0, 1); tip = np.clip((0.77 - im[..., 2]) / 0.05, 0, 1); c = flesh * (1.02 - 0.14 * back[..., None]) * np.stack([1 + 0.03 * tip, 1 - 0.07 * tip, 1 - 0.08 * tip], -1) * (1 + 0.035 * fbm[..., None]); 
    # nails, and the skin folded over each joint
    q = im[..., :3] * [1 if nm == 'handL' else -1, 1, 1]; near = np.full((H, W), 9.0); sg = lambda x: 1 / (1 + np.exp(-np.clip(x, -40, 40)))
    for jn in D['fingers']:
        d = [unit(jn[k + 1] - jn[k]) for k in range(3)]; up = (jn[1] + jn[2]) / 2 - (jn[0] + jn[3]) / 2; up = unit(up - d[2] * (up @ d[2])); w = q - jn[3]; al, sd, hi_ = w @ d[2], w @ np.cross(d[2], up), w @ up; mine = np.linalg.norm(w, axis=-1) < 0.03
        e = np.maximum(np.abs(sd) / 0.0054, np.abs(al + 0.0055) / 0.0068) ** 1; e = (np.abs(sd / 0.0056) ** 3 + np.abs((al + 0.0055) / 0.0072) ** 3) ** (1 / 3); on = sg((hi_ - 0.0015) / 0.0006) * mine; nail = sg((1 - e) / 0.06) * on; rim = np.exp(-((e - 1.06) / 0.1) ** 2) * on
        c = c * (1 - nail[..., None]) + (c * 0.35 + flesh * np.array([0.78, 0.74, 0.76]) + 0.05) * nail[..., None]; c = c * (1 - 0.34 * rim[..., None]); c = np.where((nail * sg((al - 0.0002) / 0.0004) > 0.5)[..., None], c * 0.5 + 0.38, c)
        for k in (0, 1, 2):
            t = unit(d[max(k - 1, 0)] + d[k]); w = q - jn[k]; al = w @ t; u2 = unit(up - t * (up @ t)); hh = w @ u2; ok = (np.linalg.norm(w - al[..., None] * t, axis=-1) < (0.016 if k else 0.014)) & (np.abs(al) < 0.02); top = sg((hh - 0.002) / 0.0015) * ok
            c = c * (1 - (top * np.exp(-(al / 0.0065) ** 2))[..., None] * np.array([0.02, 0.13, 0.13]) * (1.0 if k else 1.4))
            if k: ln = sum(np.exp(-((al - o - 0.0008 * np.sin(sd * 900)) / 0.0005) ** 2) for o in (-0.0032, 0.0002, 0.0036)) * top * 0.2 + np.exp(-(al / 0.0006) ** 2) * ok * (1 - top) * 0.28; c = c * (1 - ln[..., None])
    c = np.where(np.isfinite(c), c, flesh); A[me, :3] = c[me]; A[me, 3] = 0; cover |= me

# ---------------------------------------------------------------- cloth
def smoothV(V, F, k):
    E = np.unique(np.sort(np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]), 1), axis=0); c = np.maximum(np.bincount(E.ravel(), minlength=len(V)), 1)[:, None]
    for _ in range(k): V = 0.4 * V + 0.6 * np.stack([np.bincount(E[:, 0], V[E[:, 1], j], len(V)) + np.bincount(E[:, 1], V[E[:, 0], j], len(V)) for j in range(3)], 1) / c
    return V
def poly_d(P, line):
    d = np.full(P.shape[:2], 1e9)
    for a, b in zip(line[:-1], line[1:]):
        a, b = np.array(a, float), np.array(b, float); u = b - a; t = np.clip(((P - a) @ u) / (u @ u), 0, 1); d = np.minimum(d, np.linalg.norm(P - a - t[..., None] * u, axis=-1))
    return d
yy, xx = np.mgrid[0:H, 0:W]; relief = np.zeros((H, W), 'f4')
for i in L0:
    g = names[i]
    if g[1:] not in ('jacket', 'trousers', 'skirt'): continue
    hv, ht, hp, hu, hs = (D[f'hi_{g}_{k}'] for k in ('V', 'T', 'Fp', 'uv', 'side')); cu = hu[hp].copy(); cu[:, :, 0] += hs[hp] * 10; hP = place(g, cu); hn = normals(hv, ht); Vs = smoothV(hv, ht, 60); cav = ((Vs - hv) * hn).sum(1) / 0.007
    him, htid = raster(hP, np.concatenate([hn[ht], cav[ht][..., None]], 2).astype('f4')); hm = htid >= 0; him = spread(him, hm, 6)
    F, V, N, O = D[f'F{i}'], D[f'V{i}'], D[f'N{i}'], D[f'O{i}']; P = UVP[i]; lim, tid = raster(P, np.concatenate([N[F], O[F][..., None]], 2).astype('f4')); m = tid >= 0
    e1, e2 = V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]; s1, s2 = (P[:, 1] - P[:, 0]) / [W, H], (P[:, 2] - P[:, 0]) / [W, H]; t = tid[m]; Nl = unit(lim[m][:, :3].astype(float)); q0p, q1p = np.cross(Nl, e1[t]), np.cross(e2[t], Nl)
    T, Bi = q1p * s1[t][:, [0]] + q0p * s2[t][:, [0]], q1p * s1[t][:, [1]] + q0p * s2[t][:, [1]]; nh = unit(him[m][:, :3].astype(float)); r = np.stack([(nh * unit(T)).sum(1), (nh * unit(Bi)).sum(1), (nh * Nl).sum(1)], 1); r = unit(np.where(r[:, [2]] < 0.15, [0, 0, 1], r))
    cv = np.clip(him[m][:, 3], -1, 1); ao = np.clip(lim[m][:, 3], 0, 1) * (1 - 0.42 * np.maximum(cv, 0)); Bt[m] = np.c_[r[:, :2] * 0.5 + 0.5, ao]
    # worn pale along the ridges, holding its dye in the hollows; grime where hands and mud reach
    Z = np.zeros((H, W), 'f4')
    if g[1:] == 'jacket': back = yy > 338; X = (xx + 0.5 - 1390) / S; Zp = 1.42 - (yy + 0.5 - np.where(back, 342, 4)) / S
    elif g[1:] == 'trousers': back = xx > 331; X = (xx + 0.5 - np.where(back, 498, 165)) / S; Zp = 0.985 - (yy + 0.5 - 528) / S
    else: back = np.zeros((H, W), bool); X = (xx + 0.5 - 1036) / S; Zp = 1.03 - (yy + 0.5 - 694) / S
    # front and back meet along the shoulder and down the sleeve: the same fading on both there, or the join shows as a pale zigzag
    fb = np.where(back, np.roll(fbm, 338, 0) if g[1:] == 'jacket' else np.roll(fbm, 333, 1) if g[1:] == 'trousers' else fbm, fbm)[m]
    cv = cv * np.clip(cv2.distanceTransform(m.astype('u1'), cv2.DIST_L2, 5)[m] / S / 0.035, 0, 1)
    wear = 0.5 - 0.16 * cv + 0.055 * fb; dirt = np.clip(0.25 + 0.16 * fb, 0, 1); trim = np.zeros((H, W)); fig = np.zeros((H, W)); PP = np.stack([X, Zp], -1); edge = cv2.distanceTransform(m.astype('u1'), cv2.DIST_L2, 5) / S
    if g[1:] == 'jacket':
        if not woman:
            d = np.abs(X); front = ~back; relief += np.where(m & front, 0.9 * np.clip((0.017 - d) / 0.002, 0, 1) - 1.6 * np.exp(-(d / 0.0016) ** 2), 0); ln = np.exp(-(d / 0.0018) ** 2) * front
            # pockets low on both fronts (贴袋)
            for sx in (1, -1):
                q = np.maximum(np.abs(X - sx * 0.135) - 0.062, np.abs(Zp - 0.885) - 0.065); relief += np.where(m & front, np.clip(-q / 0.002, 0, 1) * 0.8, 0); ln = np.maximum(ln, np.exp(-(q / 0.0018) ** 2) * front * 0.7)
        else:
            line = [(0, 1.345), (-0.05, 1.325), (-0.1, 1.285), (-0.145, 1.225), (-0.165, 1.16), (-0.172, 1.05), (-0.18, 0.8)]; d = poly_d(PP, line); front = ~back; ln = np.exp(-(d / 0.0018) ** 2) * front; trim = np.maximum(trim, np.clip((0.0085 - np.abs(d - 0.0085)) / 0.0015, 0, 1) * front); relief += np.where(m & front, np.clip((0.017 - d) / 0.002, 0, 1) * 0.8, 0)
            trim = np.maximum(trim, np.clip((np.abs(X) - 0.597) / 0.002, 0, 1))
        dirt = dirt + 0.35 * np.clip((np.abs(X[m]) - 0.6) / 0.09, 0, 1) + 0.12 * np.clip((0.95 - Zp[m]) / 0.15, 0, 1) * (np.abs(X[m]) < 0.3); wear += 0.08 * np.exp(-((np.abs(X[m]) - 0.43) / 0.05) ** 2)
        wear = wear - 0.3 * ln[m]; st = np.exp(-((edge - 0.014) / 0.0012) ** 2); st[m] *= ~((Zp[m] > 1.22) & (np.abs(X[m]) > 0.1) & (np.abs(X[m]) < np.abs(X[m]).max() - 0.03)); wear -= 0.1 * st[m]; relief -= np.where(m, 0.7 * st, 0)
    elif g[1:] == 'trousers':
        dirt = dirt + 0.5 * np.clip((0.3 - Zp[m]) / 0.25, 0, 1); wear += 0.1 * np.exp(-((Zp[m] - 0.47) / 0.07) ** 2) * (~back)[m]; st = np.exp(-(edge / 0.004) ** 2); wear -= 0.12 * st[m]
    else:
        # blue calico (蓝印花布): little rosettes and leaves on a staggered ground, a border of dots along the hem
        cx, cz = X / 0.052, Zp / 0.052; row = np.floor(cz); gx, gz = (cx + 0.5 * (row % 2)) % 1 - 0.5, cz % 1 - 0.5; rr, th = np.hypot(gx, gz) * 0.052, np.arctan2(gz, gx); fl = np.clip((0.0088 * (0.72 + 0.28 * np.cos(5 * th + row)) - rr) / 0.0016, 0, 1) * np.clip((rr - 0.0022) / 0.001, 0, 1)
        ix, iz = (cx + 0.5 * (row % 2) + 0.5) % 1 - 0.5, (cz) % 1 - 0.5; r2 = np.hypot(ix * 1.0, iz * 1.0) * 0.052; fl = np.maximum(fl, np.clip((0.0036 - r2) / 0.0014, 0, 1)); hemz = Zp - 0.46; dots = np.hypot(((X / 0.014) % 1 - 0.5) * 0.014, hemz - 0.022); bord = np.maximum(np.clip((0.0038 - dots) / 0.0014, 0, 1), np.clip((0.0014 - np.abs(hemz - 0.034)) / 0.001, 0, 1)); fig = np.where(hemz < 0.04, bord, fl); trim = np.clip((Zp - 0.985) / 0.002, 0, 1); fig *= 1 - trim
        dirt = dirt + 0.2 * np.clip((0.6 - Zp[m]) / 0.14, 0, 1)
    A[m] = np.c_[np.clip(wear, 0, 1), np.clip(fig[m] * (1 + 0.1 * fbm[m]), 0, 1), np.clip(dirt, 0, 1), trim[m]]; cover |= m
gx, gy = cv2.Sobel(relief, cv2.CV_32F, 1, 0, ksize=3) / 8, cv2.Sobel(relief, cv2.CV_32F, 0, 1, ksize=3) / 8; Bt[..., 0] -= gx * 0.55; Bt[..., 1] -= gy * 0.55
for nm in ('head', 'handL', 'handR', 'collar', 'eyeL', 'eyeR'):
    i = [k for k in L0 if names[k] == nm][0]; F, O, P_ = D[f'F{i}'], D[f'O{i}'], UVP[i]
    if nm[:4] == 'hand': i = [k for k in range(int(Dh['n'])) if handnm[k] == nm and Dh['lv'][k] == 0][0]; F, O, P_ = Dh[f'F{i}'], Dh[f'O{i}'], place(nm, Dh[f'U{i}'])
    im, tid = raster(P_, O[F][..., None].astype('f4')); m = tid >= 0; o = cv2.GaussianBlur(spread(im, m, 6), (0, 0), 1.5); Bt[m, 2] = o.reshape(H, W)[m]
    if nm == 'collar': A[m] = [0.5, 0, 0.2, 1]; cover |= m
    if nm in ('head', 'handL', 'handR'):
        # pores, creases and hair strands: small relief from the paint itself
        A_ = spread(A.astype('f4'), m, 14); l = cv2.GaussianBlur(A_[..., :3] @ np.array([0.3, 0.59, 0.11], 'f4'), (0, 0), 0.7); hp = (l - cv2.GaussianBlur(l, (0, 0), 5)) * (1 + 1.2 * A_[..., 3]); gx, gy = cv2.Sobel(hp, cv2.CV_32F, 1, 0, ksize=3) / 8, cv2.Sobel(hp, cv2.CV_32F, 0, 1, ksize=3) / 8; mm = m; Bt[mm, 0] = 0.5 - np.clip(gx * 2.6, -0.3, 0.3)[mm]; Bt[mm, 1] = 0.5 - np.clip(gy * 2.6, -0.3, 0.3)[mm]
A = spread(A, cover, 14); Bt = spread(np.clip(Bt, 0, 1), cover, 14)
if woman: q = ~cover; q[:718] = q[960:] = False; q[:, :1000] = False; A[q, 3] = 0; A[718:770, 1005:1060, 3] = 0     # the waistband's trim is not to be carried down the skirt's open edge
os.makedirs(out, exist_ok=True); tmp = f'{work}/t'
png = lambda im: (np.clip(im, 0, 1) * 255 + 0.5).astype('u1')
cv2.imwrite(f'{tmp}/{arch}_a.png', cv2.cvtColor(png(A), cv2.COLOR_RGBA2BGRA)); cv2.imwrite(f'{tmp}/{arch}_b.png', cv2.cvtColor(png(Bt), cv2.COLOR_RGB2BGR))
for k in 'ab': subprocess.run(['basisu', '-ktx2', '-uastc', '-uastc_level', '2', '-uastc_rdo_l', '0.6', '-mipmap', '-linear', '-mip_clamp', f'{tmp}/{arch}_{k}.png', '-output_file', f'{out}/{arch}_{k}.ktx2'], check=True, stdout=subprocess.DEVNULL)

# S: the skin the further faces are made from (heads.py)
np.savez(f'{tmp}/{arch}_atlas.npz', A=np.clip(A, 0, 1).astype('f4'), B=Bt.astype('f4'), flesh=flesh, S=src, sflesh=sflesh)
