# The meshes of an archetype as the town loads them: one table per level, axes turned to the town's (x, z, -y), and for
# every vertex of the head where it goes for each further face.     python pack.py <work> <arch> <out dir>    (heads.py first)
import sys, os, json, numpy as np, cv2
work, arch, out = sys.argv[1:4]; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); from atlas import *; import lids as L_
woman = arch == 'woman'; D = np.load(f'{work}/geo_{arch}.npz'); n = int(D['n']); names = [str(x) for x in D['names']]; faces = [str(x) for x in D['faces']]; tmp = f'{work}/t'
layer = {L['face']: k for k, L in enumerate(json.load(open(f'{HERE}/heads.json')))}
hair = [cv2.GaussianBlur(np.load(f"{tmp}/{'woman' if woman else 'man'}_atlas.npz")['A'][..., 3], (0, 0), 2.0)] + [cv2.GaussianBlur(cv2.imread(f'{tmp}/h_{f}_a.png', -1)[..., 3].astype('f4') / 255, (0, 0), 2.0) for f in faces[1:]]
stand = [0.0065 if woman else 0.0075] + [{'w70': 0.004, 'm68': 0.004, 'g7': 0.0045, 'm35': 0.002, 'm28': 0.0065}.get(f, 0.0055) for f in faces[1:]]     # how far the hair stands off the skull
blob, head = [], dict(levels=[]); pos_ = 0
def push(a):
    global pos_
    b = a.tobytes(); b += b'\0' * (-len(b) % 4); o = pos_; blob.append(b); pos_ += len(b); return o
r = lambda a: np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1); q8 = lambda a: (np.clip(np.concatenate(a), 0, 1) * 255 + 0.5).astype('u1')
# the eyes of each face, between which angles its lids leave them bare, and how far the upper ones have to come down (lids.py)
part_ = lambda nm, lv: next(i for i in range(n) if D['lv'][i] == lv and names[i] == nm); of = lambda i, k: D[f'V{i}_{k}'] if k and f'V{i}_{k}' in D else D[f'V{i}']
eyes, bare = [], []
for k in range(len(faces)):
    i = part_('head', 0); V, F = of(i, k), D[f'F{i}']; N = normals(V, F); E = [(lambda c: L_.ball(V, N, (c.min(0) + c.max(0)) / 2 + [0, 0.009, 0]))(of(part_(e, 0), k)) for e in ('eyeL', 'eyeR')]; eyes.append(E); bare.append([L_.opening(V, F, *e) for e in E])
i = part_('head', 0); lidw = L_.lids(D[f'V{i}'], normals(D[f'V{i}'], D[f'F{i}']), eyes[0], bare[0]); down = [L_.amount(of(i, k), D[f'F{i}'], lidw, eyes[k], bare[k]) for k in range(len(faces))]; print('lids', down)
WITH = (SKIN, EYE, HAIR, PIN, TURBAN, HAT, KNOT); count = 0; alt = [[] for _ in faces[1:]]
for lv in range(4):
    Vs, Ns, Us, Ta, Tb, Tc, Fs, base, close = [], [], [], [], [], [], [], 0, None
    for i in range(n):
        if D['lv'][i] != lv: continue
        V, F, N, T, O, part = D[f'V{i}'].copy(), D[f'F{i}'], D[f'N{i}'], D[f'T{i}'], D[f'O{i}'], int(D['parts'][i]); P = place(names[i], D[f'U{i}']); V0 = V
        others = [D[f'V{i}_{k + 1}'].copy() if f'V{i}_{k + 1}' in D else V.copy() for k in range(len(faces) - 1)]
        if names[i] == 'head':
            q = P.reshape(-1, 2); xi, yi = q[:, 0].astype(int), q[:, 1].astype(int)
            def fluff(V, N, h_, k):
                ok = (xi < h_.shape[1]) & (yi < h_.shape[0]); hh = np.where(ok, h_[np.clip(yi, 0, h_.shape[0] - 1), np.clip(xi, 0, h_.shape[1] - 1)], 0); c = np.bincount(F.ravel(), hh, len(V)) / np.maximum(np.bincount(F.ravel(), minlength=len(V)), 1); return V + N * (c * k)[:, None]
            V = fluff(V, N, hair[0], stand[0]); N = normals(V, F); others = [fluff(o, normals(o, F), h_, k) for o, h_, k in zip(others, hair[1:], stand[1:])]
        uv = (P / [W, H]) if part in (EYE, TOP, LOW, SKIRT) or (part == SKIN and names[i] != 'shin') or names[i] == 'collar' else D[f'U{i}']
        if names[i] == 'shin': uv = np.tile(np.array([1890.0, 300.0]) / [W, H], (len(F), 3, 1))
        key = np.c_[F.ravel(), np.round(uv.reshape(-1, 2) * 16384).astype(int)]; u, inv = np.unique(key, axis=0, return_inverse=True); v = u[:, 0]; inv = inv.reshape(-1, 3)
        t = T[v]; wa = np.c_[t[:, :3], t[:, 3] * 0.5 + 0.5]
        if part in WITH:
            # these have no arm in them: the first two hold which vertex of the head this is instead, the third how far it goes with the lid;
            # or, of an eye, that the mesh is too coarse for lids: there they are painted on the ball
            on = t[:, 8] * 255 + 0.5 >= 1; k = np.where(on)[0]; j = count + np.arange(len(k)); wa[k, 0], wa[k, 1], wa[k, 2] = (j // 256) / 255, (j % 256) / 255, lidw[v][k] if lv == 0 and names[i] == 'head' else 1 if lv and part == EYE else 0; count += len(k); assert count < 65536
            for a, o in zip(alt, others): a.append((o[v][k], normals(o, F)[v][k]))
        Vs.append(V[v]); Ns.append(N[v]); Us.append(u[:, 1:] / 16384); Ta.append(wa); Tb.append(t[:, 4:8]); Tc.append(np.c_[t[:, 8:10], np.full(len(v), (part - 100) / 255), O[v]]); Fs.append(inv + base)
        if f'C{i}' in D and lv in (0, 2): c = D[f'C{i}']; close = dict(from_=base, count=len(v), position=r(c[v]), normal=r(unit(normals(c, F)[v])))      # her jacket close to the body, for the players' robe
        base += len(v)
    V, N, U = np.concatenate(Vs), unit(np.concatenate(Ns)), np.concatenate(Us); F = np.concatenate(Fs)
    N8 = np.c_[np.round(r(N) * 127), np.zeros(len(N))].astype('i1'); assert len(V) < 65536
    head['levels'].append(dict(verts=len(V), tris=len(F), position=push(r(V).astype('f4')), normal=push(N8), uv=push(U.astype('f4')), wa=push(q8(Ta)), wl=push(q8(Tb)), wb=push(q8(Tc)), index=push(F.astype('u2')), indices=F.size))
    if close: head['levels'][-1]['close'] = dict(first=close['from_'], count=close['count'], position=push(close['position'].astype('f4')), normal=push(np.c_[np.round(close['normal'] * 127), np.zeros(close['count'])].astype('i1')))
# x, y, z and the normal in one float, a row of 1024 after another, a face after another
rows = [np.c_[r(np.concatenate([q[0] for q in a])), (lambda n8: n8[:, 0] * 65536 + n8[:, 1] * 256 + n8[:, 2])(np.round(r(unit(np.concatenate([q[1] for q in a]))) * 127 + 127))] for a in alt]; rows = np.concatenate(rows).astype('f4'); rows = np.concatenate([rows, np.zeros((-len(rows) % 1024, 4), 'f4')])
head['heads'] = dict(count=count, rows=len(rows) // 1024, data=push(rows), faces=[dict(face=f, layer=layer[f]) for f in faces[1:]], lids=[[round(float(x), 5) for x in ((E[0][0][2] + E[1][0][2]) / 2, -(E[0][0][1] + E[1][0][1]) / 2, down[k][0])] for k, E in enumerate(eyes)], flesh=json.load(open(f'{tmp}/flesh.json')))
js = json.dumps(head).encode(); js += b' ' * (-len(js) % 4)
with open(f'{out}/{arch}.bin', 'wb') as f: f.write(np.array([len(js)], 'u4').tobytes() + js + b''.join(blob))
print(arch, [(l['verts'], l['tris']) for l in head['levels']], 'head verts', count, 'bytes', os.path.getsize(f'{out}/{arch}.bin'))
