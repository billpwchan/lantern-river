# The upper lids of a head, for blinking: how far each vertex goes down with the lid (0 to 1, the same for every face, which
# share their vertices), and for each face how far that is, about which point. pack.py puts the one in the vertex table and the
# other in the header; people.js turns the lid about the eye, so that it slides over the ball and never into it.
import numpy as np, cv2
NB, X0, S, H = 57, 14.0e-3, 4, 700
def ball(V, N, c):
    """the eye's own socket goes on round behind the ball: the sphere it lies on"""
    for _ in range(8):
        d = V - c; r = np.linalg.norm(d, axis=1); k = (r < 0.0165) & (r > 0.008) & ((N * d).sum(1) < -0.5 * r)
        A = np.c_[2 * V[k], np.ones(k.sum())]; s = np.linalg.lstsq(A, (V[k] ** 2).sum(1), rcond=None)[0]; c = s[:3]
    return c, np.sqrt(s[3] + c @ c)
def cover(V, F, c, R):
    """what the face covers as seen from inside the ball: across by up (el, the angle from straight ahead)"""
    d = V - c; el = np.arctan2(d[:, 2], -d[:, 1]); r = np.linalg.norm(d, axis=1); g = np.zeros((H, NB * S), 'u1')
    for t in F[((r < 2.0 * R) & (d[:, 1] < 0.004) & (abs(d[:, 0]) < 1.5 * R))[F].all(1)]:
        cv2.fillConvexPoly(g, np.round(np.c_[(d[t, 0] / X0 * 0.5 + 0.5) * NB * S, H / 2 - el[t] / 1.4 * H / 2] * 16).astype('i4'), 1, cv2.LINE_8, 4)
    return g
def opening(V, F, c, R):
    """between which angles the lids leave the ball bare, at each step across, and the whole of it"""
    g = 1 - cover(V, F, c, R); _, lab, st, _ = cv2.connectedComponentsWithStats(g, connectivity=4); k = np.bincount(lab[H // 2 - 60:H // 2 + 60, NB * S // 2 - 20:NB * S // 2 + 20][g[H // 2 - 60:H // 2 + 60, NB * S // 2 - 20:NB * S // 2 + 20] > 0]).argmax(); hole = lab == k
    up, lo = np.full(NB, np.nan), np.full(NB, np.nan)
    for b in range(NB):
        y = np.where(hole[:, b * S:b * S + S].any(1))[0]
        if len(y): up[b], lo[b] = (H / 2 - y[0]) / (H / 2) * 1.4, (H / 2 - y[-1]) / (H / 2) * 1.4
    return up, lo, hole
def lids(V, N, eyes, op):
    """V: the first face's points, N its normals, eyes: [(centre, R)] left and right, op: their openings. """
    w = np.zeros(len(V))
    for (c, R), (up, lo, _) in zip(eyes, op):
        d = V - c; el = np.arctan2(d[:, 2], -d[:, 1]); r = np.linalg.norm(d, axis=1); x = (d[:, 0] / X0 * 0.5 + 0.5) * NB - 0.5; b = np.arange(NB); k = ~np.isnan(up)
        gap = np.where(k, up - lo, 0.0); gap = np.convolve(np.pad(gap, 2, mode='edge'), np.ones(5) / 5, 'valid'); u = np.interp(x, b[k], up[k]); a = np.interp(x, b, gap) / gap.max()
        s = (el - u) * r; ins = (N * d).sum(1) < 0; fall = np.clip(1 - np.maximum(s - 0.0004, 0) / np.where(ins, 0.0055, 0.0085), 0, 1); fall = fall * fall * (3 - 2 * fall)
        q = np.where((s > -0.0022) & (r < 1.75 * R) & (d[:, 1] < 0.003) & (abs(d[:, 0]) < X0), a * fall, 0.0); w = np.maximum(w, q)
    return w
def shut(V, w, eyes, A, push=0.0006):
    """the lids turned down by A, as people.js does it"""
    V = V.copy()
    for c, R in eyes:
        k = (w > 0) & (np.sign(V[:, 0]) == np.sign(c[0])); d = V[k] - c; t = -A * w[k]; r = np.hypot(d[:, 1], d[:, 2]); e = np.arctan2(d[:, 2], -d[:, 1]) + t; r = r + push * w[k]
        V[k] = np.c_[V[k][:, 0], c[1] - r * np.cos(e), c[2] + r * np.sin(e)]
    return V
def amount(V, F, w, eyes, op):
    """how far they have to turn for no more than a line of the ball to be left, and what part of it that is"""
    for A in np.arange(0.4, 1.3, 0.02):
        q = shut(V, w, eyes, A); left = np.mean([(o[2] & (cover(q, F, c, R) == 0)).sum() / o[2].sum() for (c, R), o in zip(eyes, op)])
        if left < 0.012: break
    return round(float(A), 2), round(float(left), 3)
