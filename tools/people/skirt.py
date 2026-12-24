# The women's short over-skirt (作裙): a plain flap in front, close pleats at the sides and behind, set on a band and
# hung over the hips. Shaped, not simulated: at every height it stands off the widest line above it, as hung cloth does,
# and the pleats open and wander toward the hem.
# blender -b --factory-startup -P skirt.py -- <work>   ->   <work>/fine_wskirt_rest.npz (same table as cloth.py)
import sys, os, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import body as B, cloth as C
work = sys.argv[sys.argv.index('--') + 1]
b = B.Body(work, 'female'); body = b.pose(b.rest(), slim=B.SLIM['female'])
arm = b.W[:, [i for i, n in enumerate(b.names) if n.split('.')[0] in ('uarm', 'farm', 'hand') or n[:5] in ('thumb', 'index', 'middl', 'ring0', 'ring1', 'ring2', 'littl', 'palm_')]].sum(1)
j, t = (np.load(f'{work}/fine_{g}_rest.npz', allow_pickle=True) for g in ('wjacket', 'wtrousers'))
jw = j['W'][:, [i for i, n in enumerate(j['names']) if str(n).split('.')[0] in ('uarm', 'farm', 'hand')]].sum(1); jv = j['V'][(np.abs(j['V'][:, 0]) < 0.165) & (jw < 0.2) & (j['V'][:, 2] > 0.985)]; under = np.concatenate([body[arm < 0.3], jv, t['V'][t['V'][:, 2] < 0.93]])
TOP, HEM, FULL, nu, nv = 1.022, 0.46, 1.36, 340, 84; YC = -0.018
a = np.linspace(0, 2 * np.pi, nu, endpoint=False); th = np.arctan2(under[:, 0], -(under[:, 1] - YC)); R = np.hypot(under[:, 0], under[:, 1] - YC)   # 0 in front, to her left
zs = np.linspace(TOP, HEM, nv); env = np.zeros((nv, nu)); g = np.linspace(-np.pi, np.pi, 73)
for i, z in enumerate(zs):
    m = np.abs(under[:, 2] - z) < 0.012; k = np.digitize(th[m], g) - 1; r = np.zeros(72); np.maximum.at(r, np.clip(k, 0, 71), R[m]); c = (g[:-1] + g[1:]) / 2
    # the cloth bridges hollows: the furthest any point reaches in each direction
    X, Y = r * np.sin(c), r * np.cos(c); sup = np.max(X[None] * np.sin(a)[:, None] + Y[None] * np.cos(a)[:, None], 1); e = np.array([np.min(sup / np.maximum(np.cos(a - q), 1e-3) + np.where(np.cos(a - q) < 0.35, 9, 0)) for q in a]); env[i] = e
env = np.maximum.accumulate(env, 0); ker = np.exp(-(np.arange(-14, 15) / 6.0) ** 2); ker /= ker.sum()
for i in range(nv): env[i] = np.convolve(np.r_[env[i, -14:], env[i], env[i, :14]], ker, 'valid')
for k in range(6): env[1:-1] = (env[:-2] + 2 * env[1:-1] + env[2:]) / 4
rng = np.random.default_rng(4); T = ((TOP - zs) / (TOP - HEM))[:, None]; side = np.clip((np.abs(np.angle(np.exp(1j * a))) - 0.75) / 0.45, 0, 1); side = side * side * (3 - 2 * side)   # 0 on the flap, 1 where it is pleated
K = 38; w = 0.35 + side; ph = np.cumsum(w * (1 + 0.5 * np.interp(np.arange(nu) / nu * 45, np.arange(46), rng.normal(size=46)).clip(-0.9, 1.2) * 0.6)); ph = ph / ph[-1] * K * 2 * np.pi
wob = lambda n, s: np.interp(np.arange(nu) / nu * n, np.arange(n + 1), np.r_[(q := rng.normal(size=n)), q[:1]]) * s
strength = 1 + wob(23, 0.35).clip(-0.7, 0.8); pl = np.sin(ph[None] + wob(9, 1.2)[None] * T ** 1.5); pl = np.sign(pl) * np.abs(pl) ** 0.75
big = np.sin(a * 5 + 0.9 + 0.5 * T) * 0.5 + np.sin(a * 8 + 2.1 - 0.7 * T) * 0.35 + np.sin(a * 3 + 4.0) * 0.4
amp = (0.0022 + 0.0062 * T ** 0.8) * side * strength; band = np.clip((TOP - 0.03 - zs) / 0.03, 0, 1)[:, None]
r = env + 0.006 + band * (0.004 + amp * (1 + pl) + 0.03 * T * (0.7 + 0.3 * side) + 0.011 * T * big)
V = np.stack([r * np.sin(a), YC - r * np.cos(a), np.repeat(zs[:, None], nu, 1) - 0.006 * T * big], -1).reshape(-1, 3)
I = np.arange(nu * nv).reshape(nv, nu); a0, a1, c0, c1 = I[:-1], np.roll(I, -1, 1)[:-1], I[1:], np.roll(I, -1, 1)[1:]
F = np.concatenate([np.stack([a0, c0, a1], -1).reshape(-1, 3), np.stack([a1, c0, c1], -1).reshape(-1, 3)])
UV = np.c_[np.tile(np.arange(nu) / nu * FULL, nv), np.repeat(1.02 - T[:, 0] * 0.55, nu)]; ext = np.r_[UV, UV[I[:, 0]] + [FULL, 0]]; Fp = F.copy(); wrap = np.ptp(UV[F][:, :, 0], axis=1) > FULL / 2; low = UV[F][:, :, 0] < FULL / 2; Fp[wrap] = np.where(low[wrap], nu * nv + F[wrap] // nu, F[wrap])
E, _ = C.edges(F); W = C.bind(V, body, np.where((arm > 0.3)[:, None], 0, b.W) + 1e-9, E, soft=60)
if (C.normals(V, F) * (V * [1, 1, 0] - [0, YC, 0])).sum(1).mean() < 0: F, Fp = F[:, ::-1], Fp[:, ::-1]
np.savez(f'{work}/fine_wskirt_rest.npz', V=V, T=F, Fp=Fp, uv=ext, side=np.zeros(len(ext), int), N=C.normals(V, F), W=W, rim=np.r_[I[0], I[-1]], names=np.array(b.names))
np.savez(f'{work}/t/f_wskirt.npz', pos=V, tri=F); print('skirt', len(V), len(F), 'hem radius', r[-1].min().round(3), r[-1].max().round(3))
