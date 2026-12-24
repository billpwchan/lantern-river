# The atlas every table of tex.py, heads.py and pack.py is laid out by, and the small raster they share.
import numpy as np, cv2
W, H, S = 2048, 1024, 512
SKIN, EYE, HAIR, TOP, LOW, SKIRT, SHOE, TRIM, PIN, SOCK, STRAW, TURBAN, HAT, KNOT = range(100, 114)
unit = lambda v: v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-12)
def normals(V, F):
    f = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); N = np.zeros_like(V)
    for i in range(3):
        for j in range(3): N[:, j] += np.bincount(F[:, i], f[:, j], len(V))
    return unit(N)
# ---- where things lie: corner uv of a part -> atlas pixels
def place(name, uv):
    u = uv.reshape(-1, 2); f = np.repeat(uv.mean(1), 3, 0)
    if name == 'head':
        # the two halves of the face side by side; what is under the collar and behind the teeth, small, in the gap below
        tu, tv = np.floor(f[:, 0]), np.floor(f[:, 1]); a = (tu == 0) & (tv % 2 == 0); k = np.where(a, 512, 307); q = np.stack([(u[:, 0] - tu), (1 - u[:, 1] + tv)], 1) * k[:, None]
        p = q + np.where(a[:, None], np.stack([(tv >= 2) * 512.0, tv * 0], 1), np.where((tv % 2 == 0)[:, None], [880.0, 700.0], [690.0, 630.0]))
    elif name[:4] == 'hand': p = np.stack([(u[:, 0] - np.floor(f[:, 0])) * 256 + 1770, (1 - u[:, 1] + np.floor(f[:, 1])) * 256 + (120 if name[4] == 'L' else 380)], 1)
    elif name[:3] == 'eye': p = u * [1, -1] * 100 + [1772 + (120 if name[3] == 'R' else 0), 108]
    elif name[1:] == 'jacket': b = f[:, 0] > 5; p = np.stack([(u[:, 0] - 10 * b) * S + 1390, (1.42 - u[:, 1]) * S + np.where(b, 342, 4)], 1)
    elif name[1:] == 'trousers': b = f[:, 0] > 5; p = np.stack([(u[:, 0] - 10 * b) * S + np.where(b, 498, 165), (0.985 - u[:, 1]) * S + 528], 1)
    elif name[1:] == 'skirt': p = np.stack([u[:, 0] * S + 1036, (1.03 - u[:, 1]) * S + 694], 1)
    elif name == 'collar': p = np.stack([u[:, 0] * S + 800, 600 - u[:, 1] * S], 1)
    else: p = np.full((len(u), 2), 690.0) if name in ('button', 'pin') else u * 1.0
    return p.reshape(-1, 3, 2)
def raster(P, attrs, buf=None, w=W, h=H, depth=None):
    """P: (t,3,2) pixel corners; attrs: (t,3,k). Returns the k channels over the image and which triangle covers each pixel."""
    k = attrs.shape[2]; img = np.zeros((h, w, k), 'f4') if buf is None else buf; tid = np.full((h, w), -1, 'i4'); zb = None if depth is None else np.full((h, w), 1e9, 'f4')
    lo = np.floor(P.min(1)).astype(int); up = np.ceil(P.max(1)).astype(int)
    for t in range(len(P)):
        x0, y0 = max(lo[t, 0], 0), max(lo[t, 1], 0); x1, y1 = min(up[t, 0], w - 1), min(up[t, 1], h - 1)
        if x1 < x0 or y1 < y0: continue
        a, b, c = P[t]; d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
        if abs(d) < 1e-9: continue
        X, Y = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
        l0 = ((b[1] - c[1]) * (X - c[0]) + (c[0] - b[0]) * (Y - c[1])) / d; l1 = ((c[1] - a[1]) * (X - c[0]) + (a[0] - c[0]) * (Y - c[1])) / d; l2 = 1 - l0 - l1
        m = (l0 >= -1e-3) & (l1 >= -1e-3) & (l2 >= -1e-3)
        if not m.any(): continue
        ys, xs = Y[m].astype(int), X[m].astype(int); L = np.stack([l0[m], l1[m], l2[m]], 1)
        if zb is not None:
            z = L @ depth[t]; ok = z < zb[ys, xs]; ys, xs, L = ys[ok], xs[ok], L[ok]; zb[ys, xs] = z[ok]
        img[ys, xs] = L @ attrs[t]; tid[ys, xs] = t
    return (img, tid) if zb is None else (img, tid, zb)
def spread(img, mask, r=10):
    """colour carried out past the edge of every patch, so no mip draws in what lies between"""
    img = img.copy(); m = mask.astype('u1')
    for _ in range(r):
        k = cv2.dilate(m, np.ones((3, 3), 'u1')); s = cv2.blur(img * m[..., None].astype('f4'), (3, 3)).reshape(img.shape); c = cv2.blur(m.astype('f4'), (3, 3)); new = (k > 0) & (m == 0); img[new] = (s / np.maximum(c, 1e-6)[..., None])[new]; m = k
    return img
