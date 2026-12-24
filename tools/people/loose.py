# A cotton top as it was worn: cut flat and wide, it touches the shoulders and the fullest part of the chest and falls plumb
# from there. The solver settles it on a bare body, and left at that it keeps the body's shape; so every ring of it is taken
# out to the line it would hang on, spanning the hollows, with what creases it has kept and a few soft folds let down it.
import numpy as np
import cloth as C

ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
M = 72; TH = np.arange(M) * 2 * np.pi / M; DR = np.stack([np.cos(TH), np.sin(TH)], 1); DZ = 0.01
def ring(q, c):
    """how far the hull of the points q lies from c along each of the directions"""
    a = np.arange(96) * np.pi / 48; D = np.stack([np.cos(a), np.sin(a)], 1); h = ((q - c) @ D.T).max(0); g = DR @ D.T; return np.where(g > 0.05, h / np.maximum(g, 0.05), 1e9).min(1)
def blur(R, sz, st):
    for ax, s in ((0, sz), (1, st)):
        k = np.exp(-0.5 * (np.arange(-3 * s, 3 * s + 1) / s) ** 2); k /= k.sum(); p = np.pad(R, [(3 * s, 3 * s) if i == ax else (0, 0) for i in (0, 1)], mode='edge' if ax == 0 else 'wrap'); R = np.apply_along_axis(lambda v: np.convolve(v, k, 'valid'), ax, p)
    return R
def look(R, zs, z, t):
    i = np.clip((zs[0] - z) / DZ, 0, len(zs) - 1.001); j = (t % (2 * np.pi)) / (2 * np.pi) * M; i0, j0 = i.astype(int), j.astype(int) % M; a, b = i - i0, j - np.floor(j); j1 = (j0 + 1) % M
    return (R[i0, j0] * (1 - b) + R[i0, j1] * b) * (1 - a) + (R[i0 + 1, j0] * (1 - b) + R[i0 + 1, j1] * b) * a
def wrap(a): return (a + np.pi) % (2 * np.pi) - np.pi
def pipes(z, t, L):
    """folds let down the cloth: (angle, from z, to z at which it is full, width, height, how it wanders)"""
    r = np.zeros(len(z))
    for a, z0, z1, w, h, d in L:
        x = wrap(t - a - d * np.maximum(z0 - z, 0)) / w; r += h * ss(z0, z1, z) * (np.exp(-x ** 2) - 0.55 * np.exp(-((x - 1.7) / 1.1) ** 2) - 0.35 * np.exp(-((x + 1.9) / 1.2) ** 2))
    return r
def creases(z, t, L):
    """short ones across: (z, angle, reach round, slope, width, height)"""
    r = np.zeros(len(z))
    for z0, a, w, k, s, h in L:
        x = wrap(t - a); y = (z - z0 - k * x - 0.004 * np.sin(5 * x)) / s; r += h * np.exp(-(x / w) ** 2) * (np.exp(-y ** 2) - 0.6 * np.exp(-((y + 1.6) / 1.1) ** 2))
    return r

def flat(V, T, E):
    """a fold that has gone over on itself, let out: only the cloth close about it"""
    for _ in range(14):
        N = C.normals(C.smooth(V, E, 4, 0.6, 0), T); f = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]); f /= np.linalg.norm(f, axis=1, keepdims=True) + 1e-12; bad = (f * N[T].mean(1)).sum(1) < 0.45
        if not bad.any(): break
        w = np.zeros((len(V), 1)); w[T[bad].ravel()] = 1; w = np.clip(C.smooth(w, E, 5, 0.6, 0) * 4, 0, 1); V = V * (1 - w) + C.smooth(V, E, 6, 0.6, 0) * w
    return V

def hang(V, T, tw, limbs, woman):
    """limbs: the bare arms' points, left then right"""
    E, _ = C.edges(T); V0, a = V, np.clip(tw[:, 0], 0, 1); soft = C.smooth(V, E, 40, 0.6, 0); D = np.zeros_like(V); z = V[:, 2]
    def out(sel, c, zs, R0, R, fold, top, keep):
        q = V[sel, :2] - c(z[sel]); r = np.linalg.norm(q, axis=1); t = np.arctan2(q[:, 1], q[:, 0]); was, new = look(R0, zs, z[sel], t), look(R, zs, z[sel], t)
        r2 = new + np.clip(r - was, -0.016, 0.005) * keep + fold(z[sel], t); d = np.zeros((sel.sum(), 3)); d[:, :2] = q * ((r2 / np.maximum(r, 1e-4) - 1) * ss(top, top - 0.1, z[sel]))[:, None]; return d
    # the body: plumb from the chest and the shoulder blades, wide at the sides, the hem a little out
    cy = -0.03; body = a < 0.5; zs = np.arange(1.38, z[body].min() - DZ, -DZ); R0 = []
    for h in zs: s = body & (np.abs(z - h) < 0.012); R0.append(ring(V[s, :2], np.array([0, cy])) if s.sum() > 12 else R0[-1])
    R0 = np.array(R0); R = blur(R0, 2, 2); side = np.abs(DR[:, 0]) ** 3; wide = (0.150, 0.0) if woman else (0.182, 0.0)
    for i in range(1, len(zs)):
        if zs[i] < 1.3: R[i] = np.maximum(R[i], R[i - 1] - 0.03 * DZ)
    # from the collar to where it is fullest in one line, before and behind: there is nobody drawn under it to hold it out
    i0, i1 = int(np.argmin(np.abs(zs - 1.355))), int(np.argmin(np.abs(zs - (1.12 if woman else 1.09)))); k = np.arange(i0, i1 + 1); line = R[i0] + (R[i1] - R[i0]) * (((k - i0) / (i1 - i0)) ** 0.72)[:, None]; g = (np.abs(DR[:, 1]) ** 1.2 * np.where(DR[:, 1] < 0, 0.9, 0.55))[None]; R[k] = R[k] * (1 - g) + line * g
    ease = (0.006 if woman else 0.010) + (0.010 if woman else 0.014) * ss(1.25, 0.95, zs); R = R + ease[:, None] * (1 - 0.5 * side); k = (side * ss(1.32, 1.2, zs)[:, None]); R = np.maximum(R, R * (1 - k) + wide[0] * k); R = blur(R, 3, 2)
    if woman: k = ss(1.022, 1.052, zs)[:, None]; R = R0 * (1 - k) + (R + 0.006 * np.exp(-((zs - 1.062) / 0.022) ** 2)[:, None]) * k      # she blouses it over the skirt's band
    F = [(-1.98, 1.28, 1.04, 0.15, 0.0075, 0.25), (-1.28, 1.24, 1.0, 0.13, 0.0065, -0.2), (-0.78, 1.22, 1.02, 0.15, 0.008, 0.3), (-2.55, 1.18, 0.98, 0.14, 0.007, -0.3), (0.62, 1.22, 1.0, 0.14, 0.008, -0.25), (1.18, 1.16, 0.98, 0.12, 0.0065, 0.2), (1.8, 1.2, 1.0, 0.14, 0.0075, 0.1), (2.45, 1.2, 1.0, 0.13, 0.007, 0.3)]
    K = [(1.21, -0.72, 0.55, 0.10, 0.012, 0.0035), (1.155, -0.80, 0.6, 0.12, 0.013, 0.004), (1.20, -2.42, 0.55, -0.10, 0.012, 0.0035), (1.14, -2.35, 0.6, -0.13, 0.013, 0.004), (1.19, 0.8, 0.6, -0.09, 0.013, 0.0035), (1.18, 2.35, 0.6, 0.09, 0.013, 0.0035)]
    if woman: F = [(a_, z0, 1.05, w, h * 0.8, d) for a_, z0, _, w, h, d in F] + [(a_, 1.12, 1.045, 0.075, 0.0045, 0.0) for a_ in (-2.2, -1.62, -1.05, -0.5, 0.9, 1.5, 2.1, 2.7)]
    d = out(body, lambda q: np.array([[0, cy]]), zs, R0, R, lambda q, t: 1.6 * pipes(q, t, F) * (ss(1.02, 1.05, q) if woman else 1) + creases(q, t, K), 1.38, 0.35); D[body] = d
    # the sleeves: a flat tube wider than the arm, resting on its outer side at the top and hanging clear of it below
    for sd, lm in zip((1, -1), limbs):
        arm = (a >= 0.5) & (V[:, 0] * sd > 0); zs = np.arange(1.34, z[arm].min() - DZ, -DZ); zs = zs[int(np.argmax([(np.abs(lm[:, 2] - h) < 0.015).sum() > 6 and (arm & (np.abs(z - h) < 0.012)).sum() > 10 for h in zs])):]; cs, R0 = [], []
        for h in zs:
            b = lm[np.abs(lm[:, 2] - h) < 0.015][:, :2]; cs.append((b.min(0) + b.max(0)) / 2 if len(b) > 6 else cs[-1]); s = arm & (np.abs(z - h) < 0.012); R0.append(ring(V[s, :2], cs[-1]) if s.sum() > 10 else R0[-1])
        cs = np.array(cs); cs = np.stack([np.convolve(np.pad(cs[:, i], 4, mode='edge'), np.ones(9) / 9, 'valid') for i in (0, 1)], 1); R0 = np.array(R0); w0, w1 = (0.051, 0.055) if woman else (0.062, 0.070); full = w0 + (w1 - w0) * ss(1.2, 0.95, zs)
        # wide fore and aft, as a flat sleeve lies; the arm pushes it out at the shoulder and nothing does lower down
        oval = 1 + 0.17 * np.abs(DR[:, 1]) ** 1.5 - 0.10 * np.abs(DR[:, 0]) ** 2; R = np.maximum(blur(R0, 4, 5), full[:, None] * oval[None])
        for i in range(1, len(zs)): R[i] = np.maximum(R[i], R[i - 1] - 0.07 * DZ)
        R = blur(R, 5, 3); o = 0 if sd > 0 else np.pi; m_ = lambda x: x if sd > 0 else np.pi - x      # (angles of the left one, mirrored)
        F = [(m_(0.5), 1.22, 1.08, 0.36, 0.005, 0.8 * sd), (m_(-0.6), 1.16, 1.0, 0.34, 0.0045, -0.7 * sd), (m_(1.7), 1.2, 1.05, 0.38, 0.005, 0.5 * sd), (m_(-1.9), 1.02, 0.94, 0.32, 0.004, 0.3 * sd)]
        K = [(1.115, m_(-1.3), 1.0, 0.012 * sd, 0.011, 0.0045), (1.080, m_(-1.6), 1.1, -0.010 * sd, 0.010, 0.0055), (1.045, m_(-1.2), 1.0, 0.014 * sd, 0.011, 0.0045), (1.21, m_(0.2), 0.9, -0.02 * sd, 0.014, 0.0035), (0.955, m_(-0.4), 1.2, 0.012 * sd, 0.010, 0.0035), (0.925, m_(0.6), 1.3, -0.010 * sd, 0.009, 0.0035)]
        D[arm] = out(arm, lambda q: np.stack([np.interp(-q, -zs, cs[:, i]) for i in (0, 1)], 1), zs, R0, R, lambda q, t: 1.5 * pipes(q, t, F) + 1.3 * creases(q, t, K), 1.36, 0.3)
    # over the shoulder and through the armpit one runs into the other, with none of the muscle under it
    cap = np.clip(a / 0.35, 0, 1) * ss(1.17, 1.24, z) * ss(1.43, 1.39, z); cap = np.maximum(cap, np.exp(-((np.abs(V[:, 0]) - 0.14) / 0.035) ** 2 - ((z - 1.215) / 0.045) ** 2)); cap = C.smooth(cap[:, None], E, 10, 0.6, 0); far = C.smooth(V, E, 260, 0.6, 0); N = C.normals(far, T); V = V + (far + N * 0.002 + (V - soft) * 0.35 - V) * cap
    D = C.smooth(D, E, 14, 0.6, 0); return flat(V + D, T, E)
