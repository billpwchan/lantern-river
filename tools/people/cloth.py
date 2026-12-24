# A settled garment made ready to be cut into levels: sewn, the solver's grain smoothed off, bound to the body it hangs
# on, and its arms and legs brought in from where they were left (see drape.py) to the town's rest pose.
# blender -b --factory-startup -P cloth.py -- <work dir> <garment> [file snap arm legs]   ->   <work>/fine_<garment>_<pose>.npz
import sys, os, numpy as np
from mathutils.kdtree import KDTree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import body as B, patterns as PT

def smooth(V, E, n, lam=0.5, mu=-0.53, hold=None):
    """Taubin's: takes the grain off without drawing the folds in. V may be any per-vertex table."""
    c = np.maximum(np.bincount(E.ravel(), minlength=len(V)), 1)[:, None]
    for i in range(n):
        for k in (lam, mu) if mu else (lam,):
            s = np.zeros_like(V)
            for a, b in ((0, 1), (1, 0)):
                for j in range(V.shape[1]): s[:, j] += np.bincount(E[:, a], V[E[:, b], j], len(V))
            d = s / c - V
            if hold is not None: d[hold] = 0
            V = V + k * d
    return V
def edges(F):
    e = np.sort(np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]), 1); return np.unique(e, axis=0, return_counts=True)
def normals(V, F):
    n = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); N = np.zeros_like(V)
    for i in range(3):
        for j in range(3): N[:, j] += np.bincount(F[:, i], n[:, j], len(V))
    return B.unit(N)
def bind(V, body, W, E, k=6, soft=12):
    """The body's weights at the nearest skin, let run out softly along the cloth."""
    t = KDTree(len(body))
    for i, p in enumerate(body): t.insert(p, i)
    t.balance(); out = np.zeros((len(V), W.shape[1]))
    for i, p in enumerate(V):
        h = t.find_n(p, k); w = np.array([1 / (q[2] + 0.004) for q in h]); out[i] = (W[[q[1] for q in h]] * w[:, None]).sum(0) / w.sum()
    out = smooth(out, E, soft, 0.6, 0); return out / out.sum(1, keepdims=True)

def load(work, name, pose='rest', snap=None):
    """snap: (file, index, arm, legs) takes the cloth at an earlier moment of its fall."""
    r = np.load(snap[0] if snap else f'{work}/cloth_{name}_{pose}.npz', allow_pickle=True); G = PT.GARMENTS[name]; b = B.Body(work, G['who']); slim = B.SLIM[G['who']]
    P, F, sew, body = r['pos'].astype(float), r['tri'], r['sew'], r['body']
    if snap: P = r['snap'][snap[1]].astype(float); body = b.pose(b.rest(arm=snap[2], legs=snap[3]), slim=slim)
    to = np.arange(len(P)); to[sew[:, 1]] = sew[:, 0]; to = to[to]                 # seams: two pattern points, one place
    keep, inv = np.unique(to, return_inverse=True); V, T = P[keep], inv[F]
    ok = (T[:, 0] != T[:, 1]) & (T[:, 1] != T[:, 2]) & (T[:, 2] != T[:, 0]); T, F = T[ok], F[ok]
    E, n = edges(T); rim = np.unique(E[n == 1])                                    # open edges: hem, cuffs, neck
    er = E[n == 1]; V = smooth(V, E, 6, hold=rim); V = np.where(np.isin(np.arange(len(V)), rim)[:, None], smooth(V, er, 8), V)
    W = bind(V, body, b.W, E)
    arm = float(r['arm']) if 'arm' in r else 0.0
    legs = float(r['legs']) if 'legs' in r else 0.0
    if snap: arm, legs = snap[2:]
    if arm or legs:
        M0, M1 = b.bones(b.rest(arm=arm, legs=legs), slim), b.bones(b.rest(), slim); Vh = np.c_[V, np.ones(len(V))]; Q = np.zeros_like(V)
        h = lambda m: np.vstack([m, [0, 0, 0, 1]])
        for i in range(len(M0)):
            w = W[:, i]
            if w.max() > 1e-4: Q += w[:, None] * (Vh @ (h(M1[i]) @ np.linalg.inv(h(M0[i])))[:3].T)
        V = Q
    return dict(V=V, T=T, Fp=F, uv=r['p2'], side=r['side'], N=normals(V, T), W=W, rim=rim, names=np.array(b.names))

if __name__ == '__main__':
    A = sys.argv[sys.argv.index('--') + 1:]; pose = 'rest'
    d = load(A[0], A[1], pose, (A[2], int(A[3]), float(A[4]), float(A[5])) if len(A) > 2 else None); np.savez(f'{A[0]}/fine_{A[1]}_{pose}.npz', **d)
    print(A[1], 'fine', len(d['V']), 'verts', len(d['T']), 'tris', 'rim', len(d['rim']), 'z', d['V'][:, 2].min().round(3), d['V'][:, 2].max().round(3))
