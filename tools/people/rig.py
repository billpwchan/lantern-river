# Joints read off the two bodies (they share one topology), and how far each bone carries each vertex (Blender's bone
# heat). blender -b --factory-startup -P rig.py -- <work dir>  →  rig_<who>.npz
import bpy, sys, collections, numpy as np
out = sys.argv[sys.argv.index('--') + 1]

# finger tips by vertex (thumb, index, middle, ring, little), left hand
TIPS = {'female': [9908, 9857, 9836, 9673, 9849], 'male': [10128, 9857, 10124, 9674, 9849]}

def slice_c(V, sel, axis, at, half=0.012):
    m = sel & (np.abs(V @ axis - at) < half)
    p = V[m]
    return (p.max(0) + p.min(0)) / 2 if len(p) else None

for who in ('female', 'male'):
    r = np.load(f'{out}/base_{who}.npz')
    V, ls, lt, li = r['v0'], r['ls0'], r['lt0'], r['li0']
    nb = collections.defaultdict(set)
    for s, n in zip(ls, lt):
        q = li[s:s + n]
        for i in range(n): a, b = int(q[i]), int(q[(i + 1) % n]); nb[a].add(b); nb[b].add(a)
    z = np.array([0, 0, 1.0]); X, Y, Z = V.T
    J = {}
    # legs (left, +x): the middle of the limb's section at each height
    kn, an, hp = (0.455, 0.085, 0.865) if who == 'female' else (0.465, 0.085, 0.885)
    leg = (X > 0.02) & (X < 0.24) & (Z < 0.7)
    J['knee'] = slice_c(V, leg, z, kn); J['ankle'] = slice_c(V, leg & (Y > -0.02), z, an)
    J['hip'] = np.array([0.092 if who == 'female' else 0.1, 0.0, hp])
    foot = (X > 0.05) & (Z < 0.06)
    J['ball'] = np.array([slice_c(V, foot, np.array([0, 1.0, 0]), -0.085)[0], -0.085, 0.022])
    J['toe'] = np.array([J['ball'][0] + 0.012, V[foot][:, 1].min(), 0.015])
    # arms: along the arm's own slope
    sh = np.array([0.165, 0.022, 1.325]) if who == 'female' else np.array([0.192, 0.03, 1.342])
    J['shoulder'] = sh
    arm = (X > 0.17) & (Z > 0.6)
    ax = np.array([0.45, -0.05, -1.0]); ax /= np.linalg.norm(ax)
    s0 = sh @ ax
    J['elbow'] = slice_c(V, arm & (V @ ax > s0 + 0.15), ax, s0 + (0.268 if who == 'female' else 0.29))
    J['wrist'] = slice_c(V, arm & (X > 0.28), ax, s0 + (0.502 if who == 'female' else 0.52), 0.008)
    # fingers: rings of edges walked up from the tip, their middles the finger's own line
    names = ['thumb', 'index', 'middle', 'ring', 'little']
    for k, t in enumerate(TIPS[who]):
        seen, ring, line = {t}, [t], [V[t]]
        for _ in range(26):
            nxt = {j for i in ring for j in nb[i]} - seen
            if not nxt or len(nxt) > 15: break
            seen |= nxt; ring = list(nxt); line.append(V[ring].mean(0))
        line = np.array(line); d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))]
        at = lambda q: np.array([np.interp(q, d, line[:, c]) for c in range(3)])
        # tip, last joint, middle joint; the knuckle on toward the wrist
        L = {'thumb': (0.027, 0.056, 0.092), 'index': (0.022, 0.044, 0.084), 'middle': (0.023, 0.048, 0.091), 'ring': (0.023, 0.046, 0.086), 'little': (0.02, 0.037, 0.068)}[names[k]]
        dirn = at(L[1]) - at(L[1] - 0.02); dirn /= np.linalg.norm(dirn)
        kn3 = at(L[1]) + dirn * (L[2] - L[1])
        kn3 = 0.65 * kn3 + 0.35 * (at(L[1]) + (J['wrist'] - at(L[1])) / np.linalg.norm(J['wrist'] - at(L[1])) * (L[2] - L[1]))
        J[names[k] + '0'], J[names[k] + '1'], J[names[k] + '2'], J[names[k] + '3'] = kn3, at(L[1]), at(L[0]), V[t]
    zt = Z.max()
    J['pelvis'] = np.array([0, 0.005, hp + 0.02]); J['waist'] = np.array([0, 0.01, 1.03]); J['chest'] = np.array([0, 0.012, 1.2])
    J['neck'] = np.array([0, 0.015, sh[2] + 0.055]); J['skull'] = np.array([0, -0.025, zt - 0.2]); J['crown'] = np.array([0, -0.03, zt])
    J['clav'] = np.array([0.02, -0.01, sh[2] + 0.025])

    bpy.ops.wm.read_factory_settings(use_empty=True)
    me = bpy.data.meshes.new('b'); me.from_pydata(V.tolist(), [], [li[s:s + n].tolist() for s, n in zip(ls, lt)])
    ob = bpy.data.objects.new('b', me); bpy.context.collection.objects.link(ob)
    ar = bpy.data.armatures.new('a'); ao = bpy.data.objects.new('a', ar); bpy.context.collection.objects.link(ao)
    bpy.context.view_layer.objects.active = ao; bpy.ops.object.mode_set(mode='EDIT')
    B = [('pelvis', 'pelvis', 'waist'), ('spine', 'waist', 'chest'), ('chest', 'chest', 'neck'), ('neck', 'neck', 'skull'), ('head', 'skull', 'crown')]
    S = [('clav', 'clav', 'shoulder'), ('uarm', 'shoulder', 'elbow'), ('farm', 'elbow', 'wrist'), ('hand', 'wrist', 'middle0'), ('thigh', 'hip', 'knee'), ('shin', 'knee', 'ankle'), ('foot', 'ankle', 'ball'), ('toes', 'ball', 'toe')]
    for f in names: S += [(f'{f}{i}', f'{f}{i}', f'{f}{i + 1}') for i in range(3)]
    for f in names[1:]: S.append((f'palm_{f}', 'wrist', f'{f}0'))
    bones = [(n, J[a], J[b]) for n, a, b in B]
    for sd, sx in (('L', 1), ('R', -1)): bones += [(n + '.' + sd, J[a] * [sx, 1, 1], J[b] * [sx, 1, 1]) for n, a, b in S]
    for n, a, b in bones:
        e = ar.edit_bones.new(n); e.head = a; e.tail = b
    bpy.ops.object.mode_set(mode='OBJECT')
    ob.select_set(True); ao.select_set(True); bpy.context.view_layer.objects.active = ao
    bpy.ops.object.parent_set(type='ARMATURE_AUTO')
    W = np.zeros((len(V), len(bones)), 'f'); ix = {g.index: [b[0] for b in bones].index(g.name) for g in ob.vertex_groups}
    for v in me.vertices:
        for g in v.groups: W[v.index, ix[g.group]] = g.weight
    s = W.sum(1); print(who, 'unweighted', int((s < 1e-4).sum()), {k: a.round(3).tolist() for k, a in J.items()})
    np.savez(f'{out}/rig_{who}.npz', W=W / np.maximum(s, 1e-6)[:, None], names=np.array([b[0] for b in bones]), H=np.array([b[1] for b in bones]), T=np.array([b[2] for b in bones]), J=np.array(list(J.values())), Jn=np.array(list(J)))
