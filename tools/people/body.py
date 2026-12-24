# The bodies stood in the town's own rest pose (life.js: hip 0.84, knee 0.45, elbow 1.06, shoulder 1.33, neck 1.42,
# arms hanging, palms to the thighs), and any other pose a garment has to be draped in. Plain numpy, so the Blender
# scripts and the packer share it. Blender's axes: x their left, -y forward, z up.
import numpy as np

SX = {'L': 1.0, 'R': -1.0}
FING = ['thumb', 'index', 'middle', 'ring', 'little']

def unit(v): return v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-12)
def axis_rot(k, a):
    k = unit(np.asarray(k, float)); c, s = np.cos(a), np.sin(a); K = np.array([[0, -k[2], k[1]], [k[2], 0, -k[0]], [-k[1], k[0], 0]])
    return np.eye(3) * c + s * K + (1 - c) * np.outer(k, k)
def between(a, b):
    a, b = unit(a), unit(b); v = np.cross(a, b); c = a @ b
    if c > 1 - 1e-9: return np.eye(3)
    K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + K + K @ K / (1 + c)

class Body:
    def __init__(s, work, who):
        r = np.load(f'{work}/base_{who}.npz'); g = np.load(f'{work}/rig_{who}.npz')
        s.who, s.V, s.names = who, r['v0'].astype(float), [str(n) for n in g['names']]
        s.ls, s.lt, s.li, s.uv = r['ls0'], r['lt0'], r['li0'], r['uv0']
        s.eL, s.eR = r['eL'].astype(float), r['eR'].astype(float); s.eye = (r['els'], r['elt'], r['eli'], r['euv'])
        s.W, s.H, s.T = g['W'].astype(float), g['H'].astype(float), g['T'].astype(float)
        s.v2, s.f2 = r['v2'].astype(float), (r['ls2'], r['lt2'], r['li2'], r['uv2'])
        s.J = dict(zip([str(n) for n in g['Jn']], g['J'].astype(float)))

    def rest(s, curl=1.0, spread=0.55, arm=0.0, fist=0.0, out=0.0, legs=0.0):
        """Target joints. arm: the arms raised to the side, 0 hanging .. 1 level (how a garment is put on)."""
        m = s.who == 'male'
        P = {}
        P['pelvis'], P['waist'], P['chest'] = np.array([0, 0, 0.862]), np.array([0, -0.004, 1.02]), np.array([0, -0.004, 1.2])
        P['neck'], P['skull'], P['crown'] = np.array([0, 0.002, 1.386]), np.array([0, -0.03, 1.447]), np.array([0, -0.036, 1.648])
        P['clav'] = np.array([0.02, -0.02, 1.352])
        P['hip'], P['knee'], P['ankle'] = np.array([0.088, 0, 0.84]), np.array([0.09, -0.002, 0.45]), np.array([0.088, 0.004, 0.078])
        P['ball'], P['toe'] = np.array([0.104, -0.116, 0.022]), np.array([0.112, -0.176, 0.016])
        sh = np.array([0.17 if m else 0.156, 0.0, 1.328])
        P['shoulder'] = sh
        el, wr = np.array([0.188 if m else 0.176, 0.002, 1.06]), np.array([0.196 if m else 0.184, -0.014, 0.838])
        # the hand: down from the wrist, the knuckles' line fore and aft, the palm to the thigh
        q, wq = s.J, s.J['wrist']; R = between(q['middle0'] - wq, np.array([0.004, -0.012, -1.0])); hs = 0.98 if m else 0.97
        for f in FING:
            for i in range(4): P[f'{f}{i}'] = wr + R @ (q[f'{f}{i}'] - wq) * hs
        mid = P['middle0'].copy()
        for k, f in enumerate(FING):
            j = [P[f'{f}{i}'].copy() for i in range(4)]
            seg = [np.linalg.norm(j[i + 1] - j[i]) for i in range(3)]
            d = unit(j[1] - j[0])
            if f != 'thumb':
                d = unit(d * [1, spread, 1] + np.array([0, -0.05 + 0.03 * k, 0]))
                ax = np.array([0, 1.0, 0]) - d * d[1]; ax = unit(ax)
                a = np.array([[12, 24, 14], [16, 30, 18], [20, 34, 20], [24, 36, 22]][k - 1]) * curl
                a = a * (1 - fist) + np.array([78, 98, 52]) * fist
                p = [j[0]]
                for i in range(3):
                    d = axis_rot(ax, np.radians(a[i])) @ d; p.append(p[-1] + d * seg[i])
            else:
                # the thumb lies along the side of the index finger; in a fist it closes over the first two
                t = np.array([[-0.10, -0.62, -0.78], [-0.16, -0.38, -0.91], [-0.2, -0.2, -0.96]])
                g = np.array([[-0.62, -0.62, -0.48], [-0.72, 0.18, -0.66], [-0.5, 0.75, -0.4]])
                p = [j[0]]
                for i in range(3): d = unit(t[i] * (1 - fist) + g[i] * fist); p.append(p[-1] + d * seg[i])
            for i in range(4): P[f'{f}{i}'] = p[i]
        if arm or out:
            # out: a few degrees off the side; arm: up to level
            A = axis_rot([0, 1, 0], -np.radians(90 * arm + out))
            for n in ['elbow', 'wrist'] + [f'{f}{i}' for f in FING for i in range(4)]:
                p = {'elbow': el, 'wrist': wr}.get(n, P.get(n)); v = A @ (p - sh) + sh
                if n == 'elbow': el = v
                elif n == 'wrist': wr = v
                else: P[n] = v
            P['shoulder'] = sh + np.array([-0.012, 0, 0.022]) * arm
        P['elbow'], P['wrist'] = el, wr
        if legs:
            A = axis_rot([0, 1, 0], -np.radians(legs)); c = P['hip']
            for n in ('knee', 'ankle', 'ball', 'toe'): P[n] = A @ (P[n] - c) + c
        return P

    def bones(s, P, slim=None):
        """The affine of every bone, base pose to the target joints P (left side; the right mirrors it)."""
        seg = {'pelvis': ('pelvis', 'waist'), 'spine': ('waist', 'chest'), 'chest': ('chest', 'neck'), 'neck': ('neck', 'skull'), 'head': ('skull', 'crown'),
               'clav': ('clav', 'shoulder'), 'uarm': ('shoulder', 'elbow'), 'farm': ('elbow', 'wrist'), 'hand': ('wrist', 'middle0'), 'thigh': ('hip', 'knee'),
               'shin': ('knee', 'ankle'), 'foot': ('ankle', 'ball'), 'toes': ('ball', 'toe')}
        for f in FING:
            for i in range(3): seg[f'{f}{i}'] = (f'{f}{i}', f'{f}{i + 1}')
            if f != 'thumb': seg[f'palm_{f}'] = ('wrist', f'{f}0')
        M = np.zeros((len(s.names), 3, 4))
        for i, n in enumerate(s.names):
            b, sd = (n.split('.') + ['L'])[:2]; f = np.array([SX[sd], 1, 1])
            a0, b0, a1, b1 = s.J[seg[b][0]] * f, s.J[seg[b][1]] * f, P[seg[b][0]] * f, P[seg[b][1]] * f
            d0, d1 = b0 - a0, b1 - a1; l0, l1 = np.linalg.norm(d0), np.linalg.norm(d1); u = d0 / l0
            k = (slim or {}).get(b, 1.0)
            S = np.eye(3) * k + np.outer(u, u) * (l1 / l0 - k)
            if b in ('pelvis', 'spine', 'chest'): S = np.diag([k, k, l1 / l0]); R = np.eye(3)
            else: R = between(d0, d1)
            A = R @ S; M[i, :, :3] = A; M[i, :, 3] = a1 - A @ a0
        return M

    def pose(s, P, V=None, W=None, slim=None):
        V = s.V if V is None else V; W = s.W if W is None else W
        M = s.bones(P, slim)
        Vh = np.c_[V, np.ones(len(V))]
        out = np.zeros_like(V)
        for i in range(len(M)):
            w = W[:, i]; m = w > 1e-5
            out[m] += w[m, None] * (Vh[m] @ M[i].T)
        return out

    def eyes(s, P, slim=None):
        M = s.bones(P, slim)[s.names.index('head')]
        return [np.c_[e, np.ones(len(e))] @ M.T for e in (s.eL, s.eR)]

SLIM = {'male': {'pelvis': 0.94, 'spine': 0.92, 'chest': 0.93, 'neck': 0.92, 'head': 0.98, 'clav': 0.95, 'uarm': 0.9, 'farm': 0.94, 'thigh': 0.9, 'shin': 0.92},
        'female': {'pelvis': 0.95, 'spine': 0.98, 'chest': 0.96, 'neck': 0.97, 'head': 1.0, 'uarm': 0.97, 'farm': 0.98, 'thigh': 0.94, 'shin': 0.95}}

def tris(ls, lt, li):
    q = lt == 4; a = ls[q]; F = np.concatenate([np.stack([li[a], li[a + 1], li[a + 2]], 1), np.stack([li[a], li[a + 2], li[a + 3]], 1)])
    t = ls[lt == 3]
    return np.concatenate([F, np.stack([li[t], li[t + 1], li[t + 2]], 1)]) if len(t) else F
