# One archetype put together: skin where it shows, eyes, hair, the draped clothes with collar, buttons and hems, shoes;
# cut into levels, bound to the town's joints. Textures come after (tex.py), from the tables this leaves.
# blender -b --factory-startup -P geo.py -- <work> <arch>   ->   <work>/geo_<arch>.npz
import bpy, bmesh, sys, os, math, numpy as np
from mathutils import Vector
from mathutils.kdtree import KDTree
from mathutils.bvhtree import BVHTree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import body as B, faces as FC, cloth as C, loose as LS
A = sys.argv[sys.argv.index('--') + 1:]; work, arch = A[:2]
# faces: the first is the one the mesh is cut for; the others are carried as where each vertex of the head goes for them.
# worker and child wear the man's cut and use his paint: the one with sleeves turned up and trousers rolled, straw
# sandals and something on the head; the other drawn small by the town, with a child's skull and, for a girl, her two knots
ARCH = {'man': dict(faces=['m42', 'm68', 'm28', 'm35', 'm55'], cloth=['mjacket', 'mtrousers']), 'worker': dict(faces=['m42', 'm68', 'm28', 'm35', 'm55'], cloth=['mjacket', 'mtrousers'], work=True), 'child': dict(faces=['m42', 'g7', 'b7'], cloth=['mjacket', 'mtrousers'], child=True), 'woman': dict(faces=['w31', 'w70', 'dan', 'sheng', 'w22', 'w45', 'w55'], cloth=['wjacket', 'wtrousers', 'wskirt'])}
G = ARCH[arch]; G['face'] = G['faces'][0]; labour = G.get('work', False); woman = arch == 'woman'; who = FC.FACES[G['face']]['base']; b = B.Body(work, who); slim = B.SLIM[who]; P = b.rest(spread=0.12)
# parts, as the shader knows them
SKIN, EYE, HAIR, TOP, LOW, SKIRT, SHOE, TRIM, PIN, SOCK, STRAW, TURBAN, HAT, KNOT = range(100, 114)
# triangles of each level: (cloth of the top, legs, skirt), skin ratio
LV = [dict(top=3480 if labour else 5000, low=1200 if woman else 2400 if labour else 3000, skirt=2400, skin=0.6), dict(top=1450, low=520 if woman else 900, skirt=720, skin=0.17), dict(top=520, low=230 if woman else 360, skirt=270, skin=0.06), dict(top=200, low=80 if woman else 150, skirt=100, skin=0.02)]
nb = b.names; col = lambda *q: b.W[:, [i for i, n in enumerate(nb) if any(n.split('.')[0].startswith(k) for k in q)]].sum(1)
def table(W, names=nb):
    """bone weights -> what each joint of the town's rig turns: arm (shoulder, elbow, wrist, side), leg (hip l, hip r, knee, ankle), (neck, head)"""
    s = lambda sd, *q: W[:, [i for i, n in enumerate(names) if any(n.split('.')[0].startswith(k) for k in q) and (sd is None or n.endswith('.' + sd))]].sum(1)
    HA = ('hand', 'thumb', 'index', 'middle', 'ring', 'little', 'palm'); aL, aR = s('L', 'uarm', 'farm', *HA), s('R', 'uarm', 'farm', *HA)
    return np.stack([aL + aR, s(None, 'farm', *HA), s(None, *HA), np.where(aL >= aR, 1.0, -1.0), s('L', 'thigh', 'shin', 'foot', 'toes'), s('R', 'thigh', 'shin', 'foot', 'toes'), s(None, 'shin', 'foot', 'toes'), s(None, 'foot', 'toes'), s(None, 'neck', 'head'), s(None, 'head')], 1)
out = []   # (level, part, V, F, uv corner, table, name, the vertex in the paint's pose, where it goes for each further face)
CLOSE = {}
def emit(lv, part, V, F, uv, tb, name, base=None, alt=None): out.append((lv, part, np.asarray(V, float), np.asarray(F), np.asarray(uv, float), np.asarray(tb, float), name, base, alt))
def to_mesh(V, F, uv, extra=None):
    me = bpy.data.meshes.new('m'); me.from_pydata(V.tolist(), [], F.tolist()); l = me.uv_layers.new(name='uv'); l.data.foreach_set('uv', uv.reshape(-1, 2).astype('f').ravel()); return me
def decimate(V, F, uv, n):
    """F with its corner uvs brought down to about n triangles; which old vertex each new one is nearest to"""
    if n >= len(F): return V, F, uv
    bpy.ops.wm.read_factory_settings(use_empty=True); me = to_mesh(V, F, uv); o = bpy.data.objects.new('o', me); bpy.context.scene.collection.objects.link(o)
    m = o.modifiers.new('d', 'DECIMATE'); m.ratio = n / len(F); m.use_collapse_triangulate = True
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).data; V2 = np.empty(len(e.vertices) * 3, 'f'); e.vertices.foreach_get('co', V2)
    e.calc_loop_triangles(); T = np.empty(len(e.loop_triangles) * 3, 'i'); e.loop_triangles.foreach_get('vertices', T); L = np.empty(len(T), 'i'); e.loop_triangles.foreach_get('loops', L)
    q = np.empty(len(e.loops) * 2, 'f'); e.uv_layers[0].data.foreach_get('uv', q); return V2.reshape(-1, 3).astype(float), T.reshape(-1, 3), q.reshape(-1, 2)[L].reshape(-1, 3, 2).astype(float)
def nearest(V, Q):
    t = KDTree(len(V))
    for i, p in enumerate(V): t.insert(p, i)
    t.balance(); return np.array([t.find(q)[1] for q in Q])

def by_cut(T, cu, f2, uv2, n):
    """the old vertex each new one came from, looked up on the flat cut: in the air a sleeve lies against the body and leg against leg"""
    t = KDTree(T.size); q = cu.reshape(-1, 2); w = T.ravel()
    for i, p in enumerate(q): t.insert((p[0], p[1], 0), i)
    t.balance(); at = np.zeros((n, 2)); at[f2.ravel()] = uv2.reshape(-1, 2); return np.array([w[t.find((p[0], p[1], 0))[1]] for p in at])
# ---------------------------------------------------------------- skin: the shaped face in the paint's pose, then stood in the rest pose
nv = len(b.V); V2 = b.v2[:nv] if np.abs(b.v2[:nv] - b.V).max() < 0.02 else b.V; print('surface', 'limit' if V2 is not b.V else 'cage', flush=True)
Vb = FC.shape(V2, G['face']); Vr = b.pose(P, V=Vb, slim=slim); tb = table(b.W)
q4 = b.lt == 4; s0 = b.ls[q4]; ix = np.concatenate([np.stack([s0, s0 + 1, s0 + 2], 1), np.stack([s0, s0 + 2, s0 + 3], 1), np.stack([b.ls[b.lt == 3] + k for k in range(3)], 1)])
Fb, Ub = b.li[ix], b.uv[ix].astype(float)
# the sculpt's lips stand a little open: the lower one is brought up to the upper
mouth = int(np.argmin(np.linalg.norm(V2 - [0, -0.15, FC.EYE[who][2] - 0.066], axis=1))); isface = b.W[:, [k for k, n in enumerate(nb) if n.split('.')[0] in ('head', 'jaw', 'skull')]].sum(1).clip(0, 1)
def close_lips(Vr, zm):
    t = BVHTree.FromPolygons(Vr.tolist(), Fb.tolist())
    def slot(x):
        zz = np.arange(zm - 0.022, zm + 0.03, 0.0004); y = np.array([(lambda h: h[0].y if h[0] is not None else 9)(t.ray_cast(Vector((x, -0.4, z_)), Vector((0, 1, 0)))) for z_ in zz]); base = np.array([np.median(y[max(k - 14, 0):k + 15]) for k in range(len(y))]); op = np.where((y > base + 0.003) & (zz > zm - 0.016) & (zz < zm + 0.012))[0]
        return (zz[op].min(), zz[op].max() + 0.0004) if len(op) else None
    q = [q for q in (slot(x) for x in (-0.012, -0.006, 0.002, 0.007, 0.013)) if q and q[1] - q[0] < 0.012]; print('lips', round(zm, 3), [(round(a, 4), round(c - a, 4)) for a, c in q], flush=True)
    if q:
        zl, gap = np.median([a for a, c in q]), max(c - a for a, c in q); dz = zl + gap * 0.45 - Vr[:, 2]
        Vr[:, 2] += (gap + 0.0011) * (dz > 0) * np.exp(-(np.maximum(dz - 0.003, 0) / 0.011) ** 2) * np.exp(-(Vr[:, 0] / 0.022) ** 2) * (Vr[:, 1] < -0.06) * isface
close_lips(Vr, Vr[mouth, 2])
# the other faces on this neck: shaped on their own body, stood the same way, brought over by the root of the neck and eased in above the collar
ring = (np.abs(Vr[:, 2] - 1.39) < 0.015) & (np.abs(Vr[:, 0]) < 0.08); ease = (lambda t: t * t * (3 - 2 * t))(np.clip((Vr[:, 2] - 1.385) / 0.045, 0, 1))[:, None]; alt = []
for fc in G['faces'][1:]:
    w2 = FC.FACES[fc]['base']; b2 = b if w2 == who else B.Body(work, w2); q = b2.v2[:nv] if np.abs(b2.v2[:nv] - b2.V).max() < 0.02 else b2.V; Vb2 = FC.shape(q, fc); P2 = b2.rest(spread=0.12); V3 = b2.pose(P2, V=Vb2, slim=B.SLIM[w2]); mv = Vr[ring].mean(0) - V3[ring].mean(0); V3 = V3 + mv; close_lips(V3, V3[mouth, 2])
    alt.append(dict(face=fc, Vb=Vb2, Vr=Vr * (1 - ease) + V3 * ease, eyes=[(q - q.mean(0)) * 0.985 + q.mean(0) + [0, 0.0020 if fc == 'b7' else 0.0012 if G.get('child') else 0.0009 if fc in ('m28', 'm55') else 0.0003, 0] for q in FC.eyes(b2, fc)], M=b2.bones(P2, B.SLIM[w2])[nb.index('head')], mv=mv, eye=np.mean([q_.mean(0) * [sx, 1, 1] for q_, sx in zip(FC.eyes(b2, fc), (1, -1))], 0)))
head, hand, foot = col('head', 'neck'), col('hand', 'thumb', 'index', 'middle', 'ring', 'little', 'palm'), col('foot', 'toes')
z = Vr[:, 2]; keep_h = (head > 0.25) | ((z > 1.35) & (np.abs(Vr[:, 0]) < 0.085)); arm = tb[:, 0]
keep_a = (tb[:, 1] > (0.3 if labour else 0.6)) & (z < (0.93 if woman else 1.03 if labour else 0.92)); keep_l = (tb[:, 6] > 0.8) & (z < 0.2)
fh, fa, fl = keep_h[Fb].all(1), keep_a[Fb].all(1), keep_l[Fb].all(1)
def part_mesh(sel, V, uvs):
    u, inv = np.unique(Fb[sel], return_inverse=True); return u, V[u], inv.reshape(-1, 3), uvs[sel]
# hair stands off the skull: read from the paint later, here by where hair grows (above the hairline, behind the ears)
e = (FC.EYE[who] - np.array([0, -0.06, FC.EYE[who][2] - 0.075])) * np.array(FC.FACES[G['face']]['scale']) + np.array([0, -0.06, FC.EYE[who][2] - 0.075])
Rh = b.bones(P, slim)[nb.index('head')][:3, :3]
for lv, L in enumerate(LV):
    u, V, F, uv = part_mesh(fh, Vr, Ub); v2, f2, uv2 = decimate(V, F, uv, int(len(F) * L['skin'])); i = u[nearest(V, v2)]
    off = v2 - Vr[i]; emit(lv, SKIN, v2, f2, uv2, tb[i], 'head', Vb[i] + off @ Rh, [(a['Vr'][i] + off, a['Vb'][i] + off @ a['M'][:3, :3]) for a in alt])      # (unposed, a point the simplifier moved is as far from its neighbour as it is posed: or the paint lands a millimetre or three out)
    for sd in (1, -1):
        u, V, F, uv = part_mesh(fa & (Vr[Fb][:, :, 0].mean(1) * sd > 0), Vr, Ub); v2, f2, uv2 = decimate(V, F, uv, int(len(F) * L['skin'] * ((0.6 if labour else 0.75) if lv == 0 else 1))); i = u[nearest(V, v2)]
        emit(lv, SKIN, v2, f2, uv2, tb[i], 'handL' if sd > 0 else 'handR')

# eyes: only the front of the ball, mapped flat from the front
els, elt, eli, _ = b.eye; ef = B.tris(els, elt, eli); Mh = b.bones(P, slim)[nb.index('head')]
for k, (ball, sx) in enumerate(zip(FC.eyes(b, G['face']), (1, -1))):
    c = ball.mean(0); r = np.linalg.norm(ball - c, axis=1).max(); f = ef[(ball[ef][:, :, 1] < c[1] - 0.25 * r).all(1)]; u, inv = np.unique(f, return_inverse=True); vb = ball[u]
    uv = np.stack([(vb[:, 0] - c[0]) / (2 * r) + 0.5, (vb[:, 2] - c[2]) / (2 * r) + 0.5], 1); vr = np.c_[vb, np.ones(len(vb))] @ Mh.T; t = np.zeros((len(vb), 10)); t[:, 3] = 1; t[:, 8:] = 1; F = inv.reshape(-1, 3)
    for lv in range(3):
        v2, f2, uv2 = decimate(vr, F, uv[F], [200, 50, 10][lv]); i = nearest(vr, v2); emit(lv, EYE, v2, f2, uv2, t[i], 'eye' + 'LR'[k], vb[i] + (v2 - vr[i]) @ Mh[:3, :3], [((np.c_[a['eyes'][k][u][i], np.ones(len(i))] @ a['M'].T)[:, :3] + a['mv'], a['eyes'][k][u][i]) for a in alt])

# ---------------------------------------------------------------- shoes: the foot's own form with the toes smoothed away, a pale sole under it
for sd in (1, -1) if not labour else ():
    sel = fl & (Vr[Fb][:, :, 0].mean(1) * sd > 0); u, V, F, uv = part_mesh(sel, Vr, Ub); E, n = C.edges(F); rim = np.unique(E[n == 1])
    # the sock: the foot a little filled out; the shoe over it: the foot's hull, which has no toes, up to the instep
    N = C.normals(V, F); V = V + N * 0.003; V = C.smooth(V, E, 10, 0.6, 0, hold=V[:, 2] > 0.13); V[:, 2] = np.maximum(V[:, 2], 0.004)
    q = V[V[:, 2] < 0.056]; c = q.mean(0); g = q - c; g[:, 0] *= 1.07; g[:, 1] = g[:, 1] * 1.03 - 0.003; q = c + g; top = 0.05 + 0.012 * np.clip((q[:, 1] - 0.0) / 0.05, 0, 1); q[:, 2] = np.minimum(q[:, 2] * 1.05, top); q[q[:, 2] < 0.012, 2] = 0
    bm = bmesh.new(); [bm.verts.new(p) for p in q]; r = bmesh.ops.convex_hull(bm, input=bm.verts); bmesh.ops.delete(bm, geom=list({v for v in bm.verts if not v.link_faces}), context='VERTS'); bmesh.ops.triangulate(bm, faces=bm.faces)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.004); bmesh.ops.subdivide_edges(bm, edges=[e_ for e_ in bm.edges if e_.calc_length() > 0.018], cuts=1, use_grid_fill=True); bmesh.ops.triangulate(bm, faces=bm.faces)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.verts.index_update(); Vs = np.array([v.co[:] for v in bm.verts]); Fs = np.array([[v.index for v in f.verts] for f in bm.faces]); bm.free()
    Es, _ = C.edges(Fs); Vs = C.smooth(Vs, Es, 5, hold=Vs[:, 2] < 0.004); it = u[nearest(V, Vs)]; ts = tb[it].copy(); ts[:, 6:8] = 1; ts[:, 4], ts[:, 5] = float(sd > 0), float(sd < 0)
    for lv, L in enumerate(LV):
        v2, f2, uv2 = decimate(Vs, Fs, np.zeros((len(Fs), 3, 2)), [540, 170, 60, 26][lv]); emit(lv, SHOE, v2, f2, v2[f2][:, :, [1, 2]] * 2, ts[nearest(Vs, v2)], 'shoe')
        if lv < 3:
            k = V[F][:, :, 2].max(1) > 0.035; v2, f2, uv2 = decimate(V, F[k], uv[k], [260, 90, 30][lv]); emit(lv, SOCK, v2, f2, v2[f2][:, :, [1, 2]] * 2, tb[u[nearest(V, v2)]], 'sock')

# bare shins and feet in straw sandals: a plaited sole and the cords that hold it
def around(q, c, dr, drop=0):
    """how far the outline of the points q lies from c along each direction (the hull's edge, not its reach)"""
    a = np.arange(96) * np.pi / 48; D_ = np.stack([np.cos(a), np.sin(a)], 1); h = np.array([np.sort((q - c) @ d)[-1 - drop] for d in D_]); k = dr @ D_.T; return np.array([(h[g > 0.05] / g[g > 0.05]).min() for g in k])
if labour:
    for sd in (1, -1):
        u, V, F, uv = part_mesh((tb[:, 6] > 0.5)[Fb].all(1) & (Vr[Fb][:, :, 2].max(1) < 0.4) & (Vr[Fb][:, :, 0].mean(1) * sd > 0), Vr, Ub); ts = tb[u].copy(); ts[:, 4], ts[:, 5] = float(sd > 0), float(sd < 0); V[:, 2] = np.maximum(V[:, 2], 0.0) + 0.01 * np.clip((0.12 - V[:, 2]) / 0.06, 0, 1)
        for lv in range(4): v2, f2, uv2 = decimate(V, F, uv, [640, 220, 80, 28][lv]); emit(lv, SKIN, v2, f2, np.zeros_like(uv2), ts[nearest(V, v2)], 'shin')
        q = V[V[:, 2] < 0.03][:, :2]; c = q.mean(0); a = np.linspace(-np.pi, np.pi, 33)[:-1]; dr = np.stack([np.cos(a), np.sin(a)], 1); r = around(q, c, dr, 2) + 0.0035
        for _ in range(2): r = (np.roll(r, 1) + 2 * r + np.roll(r, -1)) / 4
        rim = lambda k, z_: np.c_[c + dr * (r * k)[:, None], np.full(32, z_)]; R = np.concatenate([rim(0.94, 0.0), rim(1.0, 0.006), rim(0.985, 0.012), rim(0.6, 0.0125), [[*c, 0.0125]]]); FS = [[i * 32 + j, i * 32 + (j + 1) % 32, (i + 1) * 32 + j] for i in range(3) for j in range(32)] + [[i * 32 + (j + 1) % 32, (i + 1) * 32 + (j + 1) % 32, (i + 1) * 32 + j] for i in range(3) for j in range(32)] + [[96 + j, 96 + (j + 1) % 32, 128] for j in range(32)]
        FS = np.array(FS); tf = np.zeros((len(R), 10)); tf[:, 3] = 1; tf[:, 4 if sd > 0 else 5] = 1; tf[:, 6:8] = 1
        for lv in range(3): v2, f2, uv2 = decimate(R, FS, R[FS][:, :, :2] * 8, [200, 60, 24][lv]); emit(lv, STRAW, v2, f2, uv2, tf[nearest(R, v2)], 'sandal')
        def cord(p0, n, w):
            """the foot cut by a plane, a flat cord laid round the cut"""
            n = B.unit(np.array(n, float)); p0 = np.array(p0, float); h = (V - p0) @ n; k = V[(np.abs(h) < 0.005) & (V[:, 2] < 0.16)]
            if len(k) < 8: return
            e1 = B.unit(np.cross(n, [1.0, 0, 0])); e2 = np.cross(n, e1); m = k.mean(0); an = np.arange(20) * np.pi / 10; g = np.outer(np.cos(an), e1) + np.outer(np.sin(an), e2); k2 = np.stack([(k - m) @ e1, (k - m) @ e2], 1); rr = around(k2, np.zeros(2), np.stack([np.cos(an), np.sin(an)], 1)) + 0.0008
            L_ = m + g * rr[:, None]; Q = np.concatenate([L_ - n * w, L_ + g * 0.0035 - n * w * 0.6, L_ + g * 0.0035 + n * w * 0.6, L_ + n * w]); FQ = np.array([t for i in range(3) for j in range(20) for t in ([i * 20 + j, i * 20 + (j + 1) % 20, (i + 1) * 20 + j], [i * 20 + (j + 1) % 20, (i + 1) * 20 + (j + 1) % 20, (i + 1) * 20 + j])])
            nn = np.cross(Q[FQ[:, 1]] - Q[FQ[:, 0]], Q[FQ[:, 2]] - Q[FQ[:, 0]]); FQ = FQ if ((nn * (Q[FQ].mean(1) - m)).sum(1) > 0).mean() > 0.5 else FQ[:, ::-1]; t_ = ts[nearest(V, Q)]
            for lv in (0, 1): v2, f2, uv2 = decimate(Q, FQ, np.stack([np.tile(np.arange(20) * 0.4, 4), np.repeat([0, 0.02, 0.05, 0.07], 20)], 1)[FQ], (44, 24)[lv]); emit(lv, STRAW, v2, f2, uv2, t_[nearest(Q, v2)], 'cord')
        y0, y1 = q[:, 1].min(), q[:, 1].max(); x0 = c[0]; cord((x0, y0 + 0.062, 0.02), (0, 1, 0.25), 0.004); cord((x0, y0 + 0.115, 0.03), (sd * 0.35, 1, 0.5), 0.004); cord((x0, y0 + 0.125, 0.03), (-sd * 0.35, 1, 0.5), 0.004); cord((x0, y1 - 0.04, 0.075), (0, 0.42, 1), 0.0035)

# ---------------------------------------------------------------- cloth
def rolled(V, tw, own, limb, z0, gap, part, name, at, col_, sizes, tilt, seed):
    """cloth turned up at z0: the garment above drawn in to the limb, and the roll itself, two turns of it, over the cut edge. at: where on the flat cut its weave is taken from"""
    rg = np.random.default_rng(seed); c = limb[np.abs(limb[:, 2] - z0) < 0.012][:, :2].mean(0); m = 40; an = np.arange(m) * 2 * np.pi / m; dr = np.stack([np.cos(an), np.sin(an)], 1); lb = limb[np.abs(limb[:, 2] - z0) < 0.02][:, :2] - c
    wob = sum(rg.normal() * np.cos(k * an + rg.random() * 6.3) / k for k in (1, 2, 3, 5)) * gap * 0.35; r = np.array([(lb @ d).max() for d in dr]) + gap + wob; r = np.maximum(r, np.array([(lb @ d).max() for d in dr]) + 0.004)
    q = V[:, :2] - c; rad = np.linalg.norm(q, axis=1); want = np.interp(np.arctan2(q[:, 1], q[:, 0]) % (2 * np.pi), np.r_[an, 2 * np.pi], np.r_[r, r[0]]) + 0.002; k = col_ * (lambda t: t * t * (3 - 2 * t))(np.clip((z0 + 0.13 - V[:, 2]) / 0.12, 0, 1)); mean = want + (rad - want) * 0.16
    V = V.copy(); V[:, :2] = c + q * (1 + k * (np.minimum(mean, rad * 1.0 + 0.004) / np.maximum(rad, 1e-6) - 1))[:, None]
    prof = [(-0.005, -0.020), (0.001, -0.0265), (0.0065, -0.023), (0.0078, -0.012), (0.0055, -0.001), (0.0085, 0.004), (0.0098, 0.015), (0.0065, 0.0245), (0.0, 0.0265), (-0.005, 0.02)]; ln = np.cumsum([0] + [math.dist(a, b_) for a, b_ in zip(prof, prof[1:])]); R, U_ = [], []
    for (o, h), l in zip(prof, ln):
        sag = 0.0028 * np.sin(an * 2 + seed) + tilt * np.cos(an - 1.2) + (0.002 * np.sin(an * 5 + seed * 2) if h > 0 else 0.0015 * np.sin(an * 4 + 1)); R.append(np.c_[c + dr * (r + o * (1 + 0.25 * np.sin(an * 3 + seed)))[:, None], z0 + h + sag])
        U_.append(np.stack([at[0] + an * r.mean(), np.full(m, at[1] + l)], 1))
    R = np.concatenate(R); U_ = np.concatenate(U_); FR = np.array([t for i in range(len(prof) - 1) for j in range(m) for t in ([i * m + j, i * m + (j + 1) % m, (i + 1) * m + j], [i * m + (j + 1) % m, (i + 1) * m + (j + 1) % m, (i + 1) * m + j])]); uvr = U_[FR]; wr = (uvr[:, :, 0].max(1) - uvr[:, :, 0].min(1)) > r.mean() * 3; uvr[wr, :, 0] = np.where(uvr[wr, :, 0] < at[0] + r.mean() * 3, uvr[wr, :, 0] + r.mean() * 2 * np.pi, uvr[wr, :, 0])
    for lv in range(4): v2, f2, uv2 = decimate(R, FR, uvr, sizes[lv]); emit(lv, part, v2, f2, uv2, tw[own[nearest(V[own], v2)]], name)
    return V
hi = {}
for g in G['cloth']:
    d = np.load(f'{work}/fine_{g}_rest.npz', allow_pickle=True); V, T, Fp, uv, side = d['V'], d['T'], d['Fp'], d['uv'], d['side']; names = [str(x) for x in d['names']]; W = d['W'].copy(); kind = g[1:]
    is_arm = np.array([n.split('.')[0].startswith(('uarm', 'farm', 'hand', 'thumb', 'index', 'middle', 'ring', 'little', 'palm')) for n in names])
    if kind != 'jacket': W[:, is_arm] = 0; W = (W + 1e-9) / (W + 1e-9).sum(1, keepdims=True)     # the hand hangs against these: they are not the hand's
    tw = table(W, names)
    flat = np.zeros((len(V), 2)); flat[T.ravel()] = uv[Fp.ravel()]; sg = np.sign((flat[:, 0] * V[:, 0]).sum())     # which way round the cut lies on the body
    if kind == 'trousers':
        k = np.clip((0.76 - flat[:, 1]) / 0.05, 0, 1); lf = np.clip(flat[:, 0] * sg / 0.004 * 0.5 + 0.5, 0, 1); both = tw[:, 4] + tw[:, 5]
        tw[:, 4], tw[:, 5] = tw[:, 4] * (1 - k) + both * lf * k, tw[:, 5] * (1 - k) + both * (1 - lf) * k
    if kind == 'jacket':
        # what belongs to the sleeve is known from the cut: the body panels only give a little round the armpit, and the hem goes some of the way with the thigh
        hw, pit = (0.236, 1.2) if woman else (0.268, 1.185); q = np.zeros((len(V), 2)); q[T.ravel()] = uv[Fp.ravel()]; q[:, 0] = np.abs(q[:, 0])
        far = np.hypot(np.maximum(hw - q[:, 0], 0), np.maximum(pit - q[:, 1], 0)); lim = np.where(((q[:, 1] < pit) & (q[:, 0] < hw + 0.02)) | (q[:, 1] < pit - 0.12), np.clip(0.55 - far / 0.13, 0, 1), 1.0)
        E, _ = C.edges(T); keep = C.smooth(np.minimum(tw[:, :1], lim[:, None]), E, 14, 0.6, 0)[:, 0]; body = ((q[:, 1] < pit) & (q[:, 0] < hw + 0.02)) | (q[:, 1] < pit - 0.12)
        tw[:, 0] = keep; tw[:, 1] = np.where(body, 0, tw[:, 1]); tw[:, 2] = np.where(body, 0, tw[:, 2] * 0.5)
        on = np.clip((q[:, 0] - hw) / 0.05, 0, 1) * (q[:, 1] > pit - 0.12); ss = lambda a, b_: (lambda t: t * t * (3 - 2 * t))(np.clip((V[:, 2] - a) / (b_ - a), 0, 1))
        tw[:, 0] = np.maximum(tw[:, 0], on); tw[:, 1] = np.where(on > 0, ss(1.15, 0.97) * tw[:, 0], tw[:, 1]); tw[:, 2] = np.where(on > 0, 0.5 * ss(0.88, 0.8) * tw[:, 0], tw[:, 2]); tw[:, 3] = np.where(q[:, 0] > 0.1, np.sign(flat[:, 0] * sg), tw[:, 3])
        lg = np.clip((0.96 - V[:, 2]) / 0.2, 0, 1) * (0.0 if woman else 0.6) * (tw[:, 0] < 0.5) * np.clip(0.45 - V[:, 1] / 0.08, 0.12, 1); sd = np.clip(V[:, 0] / 0.12 * 0.5 + 0.5, 0, 1); tw[:, 4], tw[:, 5] = lg * sd, lg * (1 - sd); tw[:, 6] = tw[:, 7] = 0
    if kind == 'trousers':
        # what is tucked away under jacket and skirt lies close to the body, or it shows through them
        k = np.clip((0.3 - V[:, 2]) / 0.06, 0, 1)[:, None]; E, _ = C.edges(T); V = V * (1 - k) + C.smooth(V, E, 22, 0.6, 0) * k     # the crushed gathers at the ankle, more than a texture this size can say
        cut = (0.93, 1.0) if woman else (0.74, 0.84); k = np.clip((V[:, 2] - cut[0]) / (cut[1] - cut[0]), 0, 1)[:, None]; tr = np.where(arm < 0.3)[0]; j = tr[nearest(Vr[tr], V)]; nb_ = C.normals(Vr, Fb); V = V + C.smooth(Vr[j] + nb_[j] * 0.004 - V, E, 8, 0.6, 0) * k; top = cut[1] if woman else 0.95; q_ = V.copy(); q_ = C.smooth(q_, E, 40, 0.6, 0) if not woman else q_; k = k if woman else np.clip((V[:, 2] - 0.85) / 0.03, 0, 1)[:, None]; V = V * (1 - k) + q_ * k; f = (V[T][:, :, 2].min(1) < top); T, Fp = T[f], Fp[f]     # his show through the side vents of the jacket
    if g == 'wjacket':
        # this cut has no darts and was worn over a binding vest: it falls straight from the collarbone
        E, _ = C.edges(T); fr = np.clip((-V[:, 1] - 0.03) / 0.04, 0, 1) * (tw[:, 0] < 0.4); x, zz = np.abs(V[:, 0]), V[:, 2]
        V = V.copy(); V[:, 1] += fr * 0.03 * np.exp(-((x - 0.07) / 0.07) ** 2 - ((zz - 1.185) / 0.075) ** 2); k = (fr * np.exp(-(np.maximum(x - 0.1, 0) / 0.04) ** 2) * np.clip((zz - 1.05) / 0.05, 0, 1) * np.clip((1.33 - zz) / 0.05, 0, 1))[:, None]
        det = V - C.smooth(V, E, 30, 0.6, 0); V = V * (1 - k) + (C.smooth(V, E, 420, 0.6, 0) + det * 0.35) * k
    if g == 'mjacket':
        # the hem's corners at the side vents were pushed out by the arm that lay on them: laid back against the hip
        k = (np.clip((1.0 - V[:, 2]) / 0.08, 0, 1) * np.clip((np.abs(V[:, 0]) - 0.1) / 0.05, 0, 1) * (tw[:, 0] < 0.5))[:, None]; E, _ = C.edges(T); q3 = C.smooth(V, E, 160, 0.6, 0); q3[:, 2] = V[:, 2]
        r_ = np.hypot(q3[:, 0] / 0.183, (q3[:, 1] - 0.0) / 0.15); q3[:, :2] /= np.maximum(r_, 1)[:, None]; V = V * (1 - k) + q3 * k
    if g == 'mjacket': low = 1.02; V = V.copy(); V[:, 2] = np.where((V[:, 2] < low) & (tw[:, 0] < 0.5), low - (low - V[:, 2]) * 1.32, V[:, 2]); fl = np.clip((0.95 - V[:, 2]) / 0.15, 0, 1) * (tw[:, 0] < 0.5); V[:, :2] = V[:, :2] * (1 + 0.07 * fl[:, None])   # to the top of the thigh
    Vc = V.copy()      # as it lies close: the players' robe is cut from hers (people.js, costume)
    if kind == 'jacket': V = LS.hang(V, T, tw, [Vr[(tb[:, 0] > 0.5) & (Vr[:, 0] * sd > 0)] for sd in (1, -1)], woman)
    if g == 'wjacket':
        # tucked into the skirt: lies on the hips there, and what is deeper in is not kept
        f = (V[T][:, :, 2].min(1) > 0.985) | (tw[T][:, :, 0].max(1) > 0.5); T, Fp = T[f], Fp[f]; k = np.clip((1.018 - V[:, 2]) / 0.02, 0, 1)[:, None] * (tw[:, :1] < 0.5)
        E, _ = C.edges(T); V = V.copy(); V[:, :2] = V[:, :2] * (1 - k) + (C.smooth(V, E, 40, 0.6, 0)[:, :2] * 0.95) * k; Vc[:, :2] = Vc[:, :2] * (1 - k) + (C.smooth(Vc, E, 40, 0.6, 0)[:, :2] * 0.95) * k
    if g == 'mjacket':
        # the hem hangs in an even line: the cut edge evened along itself, and the cloth above goes with it
        E, nn_ = C.edges(T); be = E[nn_ == 1]; low_ = (V[:, 2] < 0.99) & (tw[:, 0] < 0.5); be = be[low_[be].all(1)]; bv = np.unique(be); q = V.copy()
        for _ in range(40): s_ = np.zeros_like(q); c_ = np.zeros(len(q)); np.add.at(s_, be[:, 0], q[be[:, 1]]); np.add.at(s_, be[:, 1], q[be[:, 0]]); np.add.at(c_, be.ravel(), 1); ok = c_ == 2; q[ok] = q[ok] * 0.5 + s_[ok] / 2 * 0.5
        dv = np.zeros_like(V); dv[bv] = q[bv] - V[bv]; hold = np.zeros(len(V), bool); hold[bv] = True
        for _ in range(16):
            a_ = np.zeros_like(V); c_ = np.zeros(len(V)); np.add.at(a_, E[:, 0], dv[E[:, 1]]); np.add.at(a_, E[:, 1], dv[E[:, 0]]); np.add.at(c_, E.ravel(), 1); a_ /= np.maximum(c_, 1)[:, None]; dv = np.where(hold[:, None], dv, a_ * 0.97 * low_[:, None])
        V = V + dv
    part = {'jacket': TOP, 'trousers': LOW, 'skirt': SKIRT}[kind]
    if labour:
        for sd in (1, -1):
            if kind == 'jacket': mine = (tw[:, 0] > 0.5) & (V[:, 0] * sd > 0); lm = Vr[(tb[:, 0] > 0.5) & (Vr[:, 0] * sd > 0)]; z0, a_ = (0.985, 0.965)[sd > 0], (0.43 * sd - 0.2, 1.3)
            else: mine = tw[:, 4 if sd > 0 else 5] > 0.5; lm = Vr[(tb[:, 6] > 0.5) & (Vr[:, 0] * sd > 0)]; z0, a_ = (0.335, 0.305)[sd > 0], (0.12 * sd - 0.1, 0.6)
            V = rolled(V, tw, np.where(mine)[0], lm, z0, 0.011 if kind == 'jacket' else 0.017, part, g, a_, mine * 1.0, [260, 100, 44, 18], 0.004, 3 + sd + (kind == 'jacket') * 5); f = ~(mine[T].all(1) & (V[T][:, :, 2].max(1) < z0 + 0.004)); T, Fp = T[f], Fp[f]
    cu = uv[Fp].copy(); cu[:, :, 0] += side[Fp] * 10     # the back panel ten metres to the side; the atlas puts both where they go
    for lv, L in enumerate(LV):
        v2, f2, uv2 = decimate(V, T, cu, L[{'jacket': 'top', 'trousers': 'low', 'skirt': 'skirt'}[kind]]); i = by_cut(T, cu, f2, uv2, len(v2)); emit(lv, part, v2, f2, uv2, tw[i], g)
        if g == 'wjacket': CLOSE[len(out) - 1] = v2 + (Vc - V)[i]
    hi[g] = dict(V=V, T=T, Fp=Fp, uv=uv, side=side)
    if kind == 'jacket':
        # the standing collar on the neckline
        E, n = C.edges(T); r = np.unique(E[n == 1]); r = r[(V[r, 2] > 1.33) & (np.abs(V[r, 0]) < 0.12)]; c = V[r].mean(0); a = np.arctan2(V[r, 0], -(V[r, 1] - c[1])); o = np.argsort(a); r, a = r[o], a[o]
        m = 48; g0 = 0.05; ang = np.linspace(-np.pi - 0.13, np.pi + 0.13, m + 1); st = ang[1] - ang[0]; full, ang = ang, np.r_[ang[0] - st * np.arange(3, 0, -1), ang, ang[-1] + st * np.arange(1, 4)]; ln = np.stack([np.interp(ang, np.r_[a - 2 * np.pi, a, a + 2 * np.pi], np.tile(V[r, k], 3)) for k in range(3)], 1)
        for _ in range(3): ln = (np.roll(ln, 1, 0) + 2 * ln + np.roll(ln, -1, 0)) / 4
        ln, ang = ln[3:-3], full      # (smoothed on past its ends, which lie one over the other behind)
        hh = 0.03 if woman else 0.026; ctr = np.array([0, c[1] - (0.006 if woman else 0.0), 0]); nk = Vr[(head > 0.3) & (np.abs(Vr[:, 2] - (c[2] + hh)) < 0.012)]
        rows = []
        for t, off in ((-0.12, 0.004), (0.0, 0.0045), (0.5, 0.004), (0.94, 0.0035), (1.0, 0.002), (0.94, 0.0), (0.3, 0.0)):
            q = ln.copy(); rad = q[:, :2] - ctr[:2]; rl = np.linalg.norm(rad, axis=1, keepdims=True); dirs = rad / rl
            tr = np.array([max(np.max(nk[:, :2] @ dd - ctr[:2] @ dd), 0.03) + 0.0025 for dd in dirs])[:, None]; k = np.clip(t, 0, 1) ** 0.55
            q[:, :2] = ctr[:2] + dirs * (rl * (1 - k) + np.minimum(tr, rl) * k + off); q[:, 2] += hh * t - 0.004 * np.cos(ang) * max(t, 0); rows.append(q)
        R = np.concatenate(rows); w = m + 1; fc = []
        for i in range(len(rows) - 1):
            for j in range(m): p0 = i * w + j; fc += [[p0, p0 + 1, p0 + w], [p0 + 1, p0 + w + 1, p0 + w]]
        fc = np.array(fc); cuv = np.stack([np.tile(ang / (2 * np.pi) * 0.4, len(rows)), np.repeat(np.linspace(0, 0.06, len(rows)), w)], 1); t0 = np.zeros((len(R), 10)); t0[:, 3] = 1; t0[:, 8] = 0.35 * np.clip((R[:, 2] - c[2]) / hh, 0, 1)
        for lv in range(3): v2, f2, uv2 = decimate(R, fc, cuv[fc], [380, 110, 36][lv]); emit(lv, TRIM, v2, f2, uv2, t0[nearest(R, v2)], 'collar')
        # knot buttons (盘扣): a ball and its loop, down the front of his, along the slant of hers
        spots = [(0.0, 1.335), (0.0, 1.245), (0.0, 1.155), (0.0, 1.065), (0.0, 0.975)] if not woman else [(-0.045, 1.33), (-0.105, 1.262), (-0.15, 1.18), (-0.158, 1.1)]
        fr = side[Fp].max(1) == 0; N = C.normals(V, T); kd = KDTree(len(uv)); wi = {}
        for f, fp in zip(T[fr], Fp[fr]):
            for x, y in zip(f, fp): wi[int(y)] = int(x)
        for y in wi: kd.insert((uv[y][0], uv[y][1], 0), y)
        kd.balance()
        for (x, zz) in spots:
            y = kd.find((x, zz, 0))[1]; v = wi[y]; p, nn = V[v], B.unit(N[v] * [1, 1, 0.3]); sx = B.unit(np.cross([0, 0, 1], nn)); up = np.cross(nn, sx)
            Q, FQ = [], []
            def blob(c0, rx, ry, rz, n=6, m2=4):
                k0 = len(Q); [Q.append(c0 + sx * rx * math.sin(pi_) * math.cos(th) + up * ry * math.sin(pi_) * math.sin(th) + nn * rz * math.cos(pi_)) for pi_ in np.linspace(0.05, np.pi * 0.6, m2) for th in np.arange(n) * 2 * np.pi / n]
                [FQ.extend([[k0 + i * n + j, k0 + (i + 1) * n + j, k0 + i * n + (j + 1) % n], [k0 + i * n + (j + 1) % n, k0 + (i + 1) * n + j, k0 + (i + 1) * n + (j + 1) % n]]) for i in range(m2 - 1) for j in range(n)]
            blob(p + nn * 0.003, 0.0058, 0.0058, 0.006); blob(p - sx * 0.02 + nn * 0.001, 0.017, 0.0026, 0.0032, 6, 3); blob(p + sx * 0.02 + nn * 0.001, 0.017, 0.0026, 0.0032, 6, 3)
            Q, FQ = np.array(Q), np.array(FQ); emit(0, TRIM, Q, FQ, np.zeros((len(FQ), 3, 2)) + 0.02, np.repeat(tw[[v]], len(Q), 0), 'button')
            k = (FQ < 24).all(1); bar = [p + sx * (0.02 * o + a_ * 0.017) + up * b_ * 0.0026 + nn * 0.0035 for o in (-1, 1) for a_, b_ in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; Q1 = np.concatenate([Q[:24], bar]); F1 = np.concatenate([FQ[k], [[24, 25, 26], [24, 26, 27], [28, 29, 30], [28, 30, 31]]])     # further off its loop is two flat bars
            emit(1, TRIM, Q1, F1, np.zeros((len(F1), 3, 2)) + 0.02, np.repeat(tw[[v]], len(Q1), 0), 'button')

# ---------------------------------------------------------------- on the head. What sits there goes where the skull under it goes
skull = np.where(isface > 0.9)[0]
def with_skull(Q): i = skull[nearest(Vr[skull], Q)]; return [(Q + a['Vr'][i] - Vr[i], None) for a in alt]
def grid(nr, nc, closed=True): return np.array([t for i in range(nr - 1) for j in range(nc if closed else nc - 1) for t in ([i * nc + j, i * nc + (j + 1) % nc, (i + 1) * nc + j], [i * nc + (j + 1) % nc, (i + 1) * nc + (j + 1) % nc, (i + 1) * nc + j])])
def outward(Q, F, c): n = np.cross(Q[F[:, 1]] - Q[F[:, 0]], Q[F[:, 2]] - Q[F[:, 0]]); return F if ((n * (Q[F].mean(1) - c)).sum(1) > 0).mean() > 0.5 else F[:, ::-1]
on_head = lambda k: (lambda t: (t.__setitem__((slice(None), 3), 1), t.__setitem__((slice(None), slice(8, 10)), 1), t)[2])(np.zeros((k, 10)))
def put_on(part, Q, F, uv, name, sizes):
    for lv, k in enumerate(sizes):
        if k: v2, f2, uv2 = decimate(Q, F, uv[F], k); emit(lv, part, v2, f2, uv2, on_head(len(v2)), name, None, with_skull(v2))
if labour:
    _h = BVHTree.FromPolygons(Vr.tolist(), Fb[fh].tolist()); ez, cy = (Mh @ np.array([*e, 1.0]))[2], -0.028; rg = np.random.default_rng(4)
    def cast(o, d): h = _h.ray_cast(Vector(o), Vector(d)); return h[3] if h[0] is not None else np.nan
    def round_(z_, th):
        r = np.array([cast((0, cy, zz), (math.cos(t), math.sin(t), 0)) for zz, t in zip(z_, th)]); r = np.where(np.isfinite(r), r, np.nanmedian(r))
        for _ in range(4): r = (np.roll(r, 1) + 2 * r + np.roll(r, -1)) / 4
        return r
    # a cloth laid over the crown and wound round: the crown first, puckered toward the band; then the turns, each at its own slant
    m = 56; th = np.arange(m) * 2 * np.pi / m; fr = -np.sin(th); level = ez + 0.041 + 0.016 * fr; Q, UQ = [], []
    for i in range(12):
        t = i / 11; el = t * np.pi / 2; r_ = []
        for j, a_ in enumerate(th):
            d = np.array([math.cos(a_) * math.cos(el), math.sin(a_) * math.cos(el), math.sin(el)]); q = cast((0, cy, level[j] * (1 - t) + (ez + 0.041) * t), d); r_.append(q if np.isfinite(q) else 0.1)
        r_ = np.array(r_); r_ = (np.roll(r_, 1) + 2 * r_ + np.roll(r_, -1)) / 4 + 0.0115 - 0.0085 * (1 - min(t / 0.16, 1)) ** 2 + (1 - t) ** 2 * 0.003 * np.sin(th * 13 + 2 * np.sin(th * 3)) + 0.004 * math.sin(t * 3.1) * (0.5 + 0.5 * np.sin(th * 2 + 1))
        Q.append(np.stack([np.cos(th) * math.cos(el) * r_, cy + np.sin(th) * math.cos(el) * r_, level * (1 - t) + (ez + 0.041) * t + math.sin(el) * r_], 1)); UQ.append(np.stack([np.cos(th) * (1 - t) * 0.13, np.sin(th) * (1 - t) * 0.13], 1))
    Q, UQ = np.concatenate(Q), np.concatenate(UQ); F = outward(Q, grid(12, m), np.array([0, cy, ez + 0.02])); put_on(TURBAN, Q, F, UQ, 'crowncloth', [420, 140, 50, 20])
    for w_, (dz, tilt, ax, wide, out_) in enumerate([(-0.005, 0.011, 0.3, 0.022, 0.0095), (0.012, 0.015, 2.6, 0.020, 0.0135), (0.002, 0.014, 1.4, 0.021, 0.0175)]):
        prof = [(-0.004, -1.0), (0.0032, -0.86), (0.0052, -0.5), (0.0020, -0.28), (0.0060, 0.0), (0.0024, 0.3), (0.0054, 0.56), (0.0030, 0.88), (-0.004, 1.0)]; mid = level + dz + tilt * np.cos(th - ax * np.pi); Q, UQ = [], []
        for o, h in prof:
            zz = mid + h * wide * (1 + 0.12 * np.sin(th * 2 + w_ * 2)); Q.append(np.stack([np.cos(th), np.sin(th)], 1) * (round_(zz, th) + out_ + o * (1 + 0.3 * np.sin(th * 3 + w_)) + 0.0012 * np.sin(th * 7 + w_ * 3))[:, None]); Q[-1] = np.c_[Q[-1][:, 0], Q[-1][:, 1] + cy, zz]; UQ.append(np.stack([th * 0.09, np.full(m, h * wide + 0.3 * w_)], 1))
        Q, UQ = np.concatenate(Q), np.concatenate(UQ); F = outward(Q, grid(9, m), np.array([0, cy, ez + 0.04])); put_on(TURBAN, Q, F, UQ, 'turn', [280, 100, 36, 12])
    # the end of it knotted behind, over the left ear, two short tails
    at_ = 1.95 * 0.5 * np.pi / 2 + 0.35; at_ = math.radians(118); zk = ez + 0.03; rk = cast((0, cy, zk), (math.cos(at_), math.sin(at_), 0)) + 0.026; k0 = np.array([math.cos(at_) * rk, cy + math.sin(at_) * rk, zk]); n_ = np.array([math.cos(at_), math.sin(at_), 0.0]); s_ = np.array([-math.sin(at_), math.cos(at_), 0.0])
    a, b_ = np.meshgrid(np.linspace(0.05, np.pi - 0.05, 8), np.arange(12) * np.pi / 6, indexing='ij'); Q = k0 + np.outer((np.sin(a) * np.cos(b_)).ravel() * 0.013, s_) + np.outer((np.sin(a) * np.sin(b_)).ravel() * 0.010, n_) + np.outer(np.cos(a).ravel() * 0.014, [0, 0, 1]); put_on(TURBAN, Q, outward(Q, grid(8, 12), k0), np.stack([a.ravel() * 0.02, b_.ravel() * 0.02], 1), 'knot', [100, 40, 12, 0])
    for sx, ln_, sw in ((1, 0.075, 0.5), (-1, 0.058, -0.75)):
        T_ = np.linspace(0, 1, 7); dn = B.unit(np.array([0, 0, -1.0]) + s_ * sw + n_ * 0.12); wd = B.unit(np.cross(dn, n_)); Q = np.concatenate([[k0 + dn * ln_ * t + n_ * (0.004 + 0.006 * math.sin(t * 5 + sx)) + wd * (0.005 + 0.013 * t ** 0.7) * v + n_ * 0.004 * math.sin(v * 4 + t * 3) for v in np.linspace(-1, 1, 5)] for t in T_]); put_on(TURBAN, Q, grid(7, 5, False), np.stack([np.tile(np.linspace(-1, 1, 5) * 0.015, 7), np.repeat(T_ * ln_, 5)], 1), 'tail', [48, 24, 8, 0])
    # a hat of split bamboo and leaves (斗笠): a low cone, not quite round, its rim bound, sitting back a little on a ring inside
    m, top = 44, Vr[skull][:, 2].max() + 0.034; th = np.arange(m) * 2 * np.pi / m; Q, UQ = [], []
    for ro in (0.004, 0.03, 0.07, 0.12, 0.17, 0.215, 0.236, 0.2375, 0.236, 0.17, 0.1, 0.03):
        k = len(Q); under = k >= 8; h = 0.128 * (ro / 0.236) ** 0.86 + (0.0045 if under else 0) + (0.003 if k == 7 else 0); wv = 1 + 0.012 * np.sin(th * 2 + 0.7) + 0.006 * np.sin(th * 5); q = np.stack([np.cos(th) * ro * wv, np.sin(th) * ro * wv, top - h + 0.007 * (ro / 0.236) ** 2 * np.sin(th * 2 + 2)], 1); Q.append(q); UQ.append(np.stack([th, np.full(m, ro + (1.0 if under else 0))], 1))
    Q, UQ = np.concatenate(Q), np.concatenate(UQ); ca, sa = math.cos(0.09), math.sin(0.09); Q = np.c_[Q[:, 0], cy + 0.012 + (Q[:, 1]) * ca + (Q[:, 2] - top) * -sa * -1, top + (Q[:, 2] - top) * ca - Q[:, 1] * sa * 1]; F = grid(12, m); UV = UQ[F]; k = UV[:, :, 0].max(1) - UV[:, :, 0].min(1) > 3; UV[k, :, 0] = np.where(UV[k, :, 0] < 1, UV[k, :, 0] + 2 * np.pi, UV[k, :, 0]); F_ = outward(Q, F[:4 * m * 2], np.array([0, cy, top - 0.3])); F = F if (F_ == F[:4 * m * 2]).all() else F[:, ::-1]; UV = UV if (F_ == F[:4 * m * 2]).all() and F is not None and (F[0] == grid(12, m)[0]).all() else UV[:, ::-1]
    # on the other heads it sits whole, as high as the tallest point of the crown under it asks
    def sit(Qh):
        r = []; up = Vr[:, 2][skull] > ez + 0.05
        for a in alt:
            K = a['Vr'][skull][up]; dy = np.median(K[:, 1]) - np.median(Vr[skull][up][:, 1]); y, z = K[:, 1] - cy - 0.012 - dy, K[:, 2] - top; y0, z0 = y * ca - z * sa, y * sa + z * ca
            r.append((Qh + [0, dy, max((z0 + 0.128 * (np.hypot(K[:, 0], y0) / 0.236) ** 0.86).max() + 0.015, -0.012)], None))
        return r
    for lv, k in enumerate([560, 220, 80, 32]): v2, f2, uv2 = decimate(Q, F, UV, k); emit(lv, HAT, v2, f2, uv2, on_head(len(v2)), 'hat', None, sit(v2))
    # its cord, down before the ears and under the chin (people.js lays it anew when the hat hangs on the back): uv is 9 and how far along
    o_ = np.array([0, cy - 0.012, ez - 0.02]); T_ = np.linspace(0, 1, 15)
    for sx in (1, -1):
        A_ = 0.62 * (1 - T_) - 1.32 * T_; D_ = np.stack([sx * np.cos(A_) * np.cos(T_ * np.pi / 2) ** 0.5, -0.10 - 0.30 * T_, np.sin(A_)], 1); D_ /= np.linalg.norm(D_, axis=1)[:, None]
        r_ = np.array([cast(o_, d) for d in D_]); r_ = np.interp(T_, T_[~np.isnan(r_)], r_[~np.isnan(r_)]); r_ = np.maximum(r_, (np.roll(r_, 1) + np.roll(r_, -1)) / 2 * (T_ > 0) * (T_ < 1)) + 0.0025; C_ = o_ + D_ * r_[:, None]; C_[-1, 0] = 0
        tg = B.unit(np.gradient(C_, axis=0)); e1 = B.unit(np.cross(tg, D_)); e2 = np.cross(tg, e1); b_ = np.arange(4) * np.pi / 2; Q = (C_[:, None] + 0.0022 * (np.cos(b_)[None, :, None] * e1[:, None] + np.sin(b_)[None, :, None] * e2[:, None])).reshape(-1, 3)
        F = grid(15, 4); n_ = np.cross(Q[F[:, 1]] - Q[F[:, 0]], Q[F[:, 2]] - Q[F[:, 0]]); F = F if ((n_ * (Q[F].mean(1) - C_[F[:, 0] // 4])).sum(1) > 0).mean() > 0.5 else F[:, ::-1]
        put_on(HAT, Q, F, np.stack([np.full(60, 9.0), np.repeat(T_, 4)], 1), 'hatcord', [112, 84, 0, 0])
if G.get('child'):
    # a girl's two knots of hair, bound with red cord. Set on the skull they belong to
    g_ = alt[0]; Vg = g_['Vr']; tp = Vg[skull][:, 2].max(); _h = BVHTree.FromPolygons(Vg.tolist(), Fb[fh].tolist()); c0 = np.array([0, -0.02, tp - 0.09])
    for sd in (1, -1):
        d = B.unit(np.array([sd * 0.74, 0.12, 0.66])); h = _h.ray_cast(Vector(c0), Vector(d)); bc = c0 + d * (h[3] + 0.013); e1 = B.unit(np.cross(d, [0, 1, 0])); e2 = np.cross(d, e1); nu, nw = 26, 10; ph, th = np.meshgrid(np.linspace(0.03, np.pi - 0.03, nw), np.arange(nu) * 2 * np.pi / nu, indexing='ij')
        rr = 0.0265 * (1 + 0.06 * np.sin(ph * 6 - th)); Q = bc + np.outer((np.sin(ph) * np.cos(th) * rr).ravel(), e1) + np.outer((np.sin(ph) * np.sin(th) * rr).ravel(), e2) + np.outer((np.cos(ph) * rr * 0.82).ravel(), d); put_on(KNOT, Q, outward(Q, grid(nw, nu), bc), np.stack([th.ravel() / 2 + ph.ravel() / 3, ph.ravel() / 3], 1), 'knots', [260, 90, 30, 12])
        a, b_ = np.meshgrid(np.arange(18) * np.pi / 9, np.arange(6) * np.pi / 3, indexing='ij'); q0 = bc - d * 0.0165; Q = q0 + np.outer((np.cos(a) * (0.0205 + 0.0032 * np.cos(b_))).ravel(), e1) + np.outer((np.sin(a) * (0.0205 + 0.0032 * np.cos(b_))).ravel(), e2) + np.outer((0.0045 * np.sin(b_)).ravel(), d); F = grid(18, 6); F = np.concatenate([F, np.array([t for j in range(6) for t in ([102 + j, 102 + (j + 1) % 6, j], [102 + (j + 1) % 6, (j + 1) % 6, j])])]); n = np.cross(Q[F[:, 1]] - Q[F[:, 0]], Q[F[:, 2]] - Q[F[:, 0]]); m_ = Q[F].mean(1) - q0; m_ = m_ - B.unit(m_) * 0.02; F = F if ((n * m_).sum(1) > 0).mean() > 0.5 else F[:, ::-1]
        put_on(KNOT, Q, F, np.full((len(Q), 2), -1.0), 'cord', [120, 40, 0, 0])

# ---------------------------------------------------------------- her hair wound into a bun low at the back of the head (髻), a pin through it
if woman:
    bc = Mh @ np.array([0, 0.045, e[2] - 0.004, 1.0]); nu, nw = 40, 14; Q, UVq = [], []
    for i in range(nw + 1):
        ph = i / nw * np.pi
        for j in range(nu + 1):
            th = j / nu * 2 * np.pi; r = math.sin(ph) ** 0.85; tw_ = 1 + 0.05 * math.sin(3 * th + ph * 5.0) * r; q = np.array([math.cos(th) * r * 0.037 * tw_, 0.031 * math.cos(ph) * 1.0, math.sin(th) * r * 0.034 * tw_])
            # the coil: a groove winding in to the middle
            g_ = math.sin(ph * 5.0 - th); q *= 1 + 0.045 * g_ * (1 if ph < 2.2 else 0); q[1] = 0.03 * math.cos(ph) * -1; Q.append(bc + q * [1, -1, 1] + [0, 0.004, 0]); UVq.append([j / nu * 3 + i / nw, i / nw])
    Q, UVq = np.array(Q), np.array(UVq); w = nu + 1; F = np.array([t for i in range(nw) for j in range(nu) for t in ([i * w + j, i * w + j + 1, (i + 1) * w + j], [i * w + j + 1, (i + 1) * w + j + 1, (i + 1) * w + j])]); t0 = np.zeros((len(Q), 10)); t0[:, 3] = 1; t0[:, 8:] = 1
    n_ = np.cross(Q[F[:, 1]] - Q[F[:, 0]], Q[F[:, 2]] - Q[F[:, 0]]); 
    if ((n_ * (Q[F].mean(1) - bc)).sum(1) > 0).mean() < 0.5: F = F[:, ::-1]
    for lv in range(4): v2, f2, uv2 = decimate(Q, F, UVq[F], [620, 200, 64, 24][lv]); emit(lv, HAIR, v2, f2, uv2, t0[nearest(Q, v2)], 'bun', None, with_skull(v2))
    a0, a1 = bc + [-0.062, 0.012, 0.02], bc + [0.05, 0.012, -0.012]; u_ = B.unit(a1 - a0); s_ = B.unit(np.cross(u_, [0, 1, 0])); t_ = np.cross(u_, s_); rr = [(0, 0.006), (0.006, 0.0068), (0.014, 0.003), (0.02, 0.0016), (0.112, 0.001)]; Q = np.array([a0 + u_ * l + (s_ * math.cos(k * np.pi / 3) + t_ * math.sin(k * np.pi / 3)) * r for l, r in rr for k in range(6)])
    F = np.array([t for i in range(4) for j in range(6) for t in ([i * 6 + j, (i + 1) * 6 + j, i * 6 + (j + 1) % 6], [i * 6 + (j + 1) % 6, (i + 1) * 6 + j, (i + 1) * 6 + (j + 1) % 6])]); t0 = np.zeros((30, 10)); t0[:, 3] = 1; t0[:, 8:] = 1
    for lv in (0, 1): emit(lv, PIN, Q, F, np.zeros((len(F), 3, 2)), t0, 'pin', None, with_skull(Q))
    # the cloth some of them wear (包头): from the hairline round behind the ears and down over the bun, drawn tight and tied under it
    import bmesh
    ez, cy = (Mh @ np.array([*e, 1.0]))[2], -0.02; K_ = Vr[skull]; K_ = K_[(K_[:, 2] > ez + 0.03) | ((K_[:, 1] > 0.0) & (K_[:, 2] > ez - 0.075) & (np.abs(K_[:, 0]) < 0.066))]; bun_ = [o for o in out if o[6] == 'bun' and o[0] == 0][0][2]
    bm = bmesh.new(); [bm.verts.new(q) for q in np.concatenate([K_, bun_])]; bmesh.ops.convex_hull(bm, input=bm.verts); hull = BVHTree.FromBMesh(bm); bm.free(); skl = BVHTree.FromPolygons(Vr.tolist(), Fb[fh].tolist())
    m, nr = 64, 15; th = np.arange(m) * 2 * np.pi / m; back = 0.5 + 0.5 * np.sin(th); o_ = np.array([0, cy, ez + 0.03]); step = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1)); low = np.where(back < 0.5, ez + 0.062 - 0.030 * step(0.1, 0.5, back), ez + 0.032 - 0.118 * step(0.5, 0.86, back)); Q, UQ = [], []      # the lower edge, by how far round
    def reach(d, over):
        h, g_ = hull.ray_cast(Vector(o_), Vector(d)), skl.ray_cast(Vector(o_), Vector(d)); a = h[3] if h[0] is not None else 0.09; b_ = g_[3] if g_[0] is not None else a; return max(a, min(b_, a + 0.01)) + over
    for i in range(nr):
        t = i / (nr - 2) if i < nr - 1 else 1.0; row = []
        for j, a_ in enumerate(th):
            zl = low[j] - o_[2]; el = np.pi / 2 * (1 - t) + math.atan2(zl, 0.092 + 0.05 * back[j]) * t; d = np.array([math.cos(a_) * math.cos(el), math.sin(a_) * math.cos(el), math.sin(el)]); row.append(reach(d, 0.0125 if i < nr - 1 else 0.004))
        row = np.array(row); el = np.pi / 2 * (1 - t) + np.arctan2(low - o_[2], 0.092 + 0.05 * back) * t
        for _ in range(2): row = (np.roll(row, 1) + 2 * row + np.roll(row, -1)) / 4
        # gathered toward the knot: folds running up from the nape, and a slack one over the crown
        row = row + (0.0032 * np.sin(np.cos(th) * 17 + 0.6 * np.sin(t * 5)) * step(0.55, 0.95, back) * step(0.35, 0.9, t) + 0.0008 * np.sin(t * 15 + np.cos(th) * 3) * step(0.15, 0.4, t)) * (i < nr - 1); row = np.full(m, row.mean()) if i == 0 else row
        Q.append(o_ + np.stack([np.cos(th) * np.cos(el), np.sin(th) * np.cos(el), np.sin(el)], 1) * row[:, None]); UQ.append(np.stack([th / (2 * np.pi) * 0.6, np.full(m, 1 - t)], 1))
    Q, UQ = np.concatenate(Q), np.concatenate(UQ); F = outward(Q, grid(nr, m), o_); UV = UQ[F]; k = UV[:, :, 0].max(1) - UV[:, :, 0].min(1) > 0.3; UV[k, :, 0] = np.where(UV[k, :, 0] < 0.3, UV[k, :, 0] + 0.6, UV[k, :, 0])
    for lv, k in enumerate([760, 260, 80, 28]): v2, f2, uv2 = decimate(Q, F, UV, k); emit(lv, TURBAN, v2, f2, uv2, on_head(len(v2)), 'kerchief', None, with_skull(v2))
    k0 = Q[(nr - 2) * m + m // 4] + [0, 0.004, 0.004]; a, b_ = np.meshgrid(np.linspace(0.05, np.pi - 0.05, 7), np.arange(10) * np.pi / 5, indexing='ij'); q = k0 + np.stack([(np.sin(a) * np.cos(b_)).ravel() * 0.015, (np.sin(a) * np.sin(b_)).ravel() * 0.009, np.cos(a).ravel() * 0.010], 1); put_on(TURBAN, q, outward(q, grid(7, 10), k0), np.stack([a.ravel() * 0.02, b_.ravel() * 0.02 + 0.3], 1), 'knot', [90, 36, 0, 0])
    for sx, ln_ in ((1, 0.085), (-1, 0.07)):
        T_ = np.linspace(0, 1, 7); q = np.concatenate([[k0 + np.array([sx * (0.008 + 0.034 * t ** 0.8) + v * (0.005 + 0.016 * t ** 0.6) * 0.95, 0.004 + 0.014 * math.sin(t * 2.4) + 0.004 * math.sin(v * 4 + t * 5 + sx), -ln_ * t - sx * v * 0.004]) for v in np.linspace(-1, 1, 5)] for t in T_]); put_on(TURBAN, q, grid(7, 5, False), np.stack([np.tile(np.linspace(-1, 1, 5) * 0.015, 7) + 0.1, 0.05 + np.repeat(T_ * ln_, 5) * 0], 1), 'tail', [48, 24, 0, 0])

# ---------------------------------------------------------------- what is kept from the light by the rest of the figure, per vertex of every level
L0 = [o for o in out if o[0] == 0 and o[1] < TURBAN]; base, VV, FF = 0, [], []     # what may or may not be on the head shades nobody
for o in L0: VV.append(o[2]); FF.append(o[3] + base); base += len(o[2])
VV, FF = np.concatenate(VV), np.concatenate(FF); tree = BVHTree.FromPolygons(VV.tolist(), FF.tolist())
TT = np.concatenate([o[5] for o in L0]); trunk = BVHTree.FromPolygons(VV.tolist(), FF[TT[FF][:, :, 0].max(1) < 0.5].tolist()); arms = BVHTree.FromPolygons(VV.tolist(), FF[TT[FF][:, :, 0].min(1) > 0.5].tolist())
rng = np.random.default_rng(1); K = 40; dirs = B.unit(rng.normal(size=(K, 3)))
def occ(V, F, tb):
    """an arm moves away: most of what it takes from the body beside it, and the body from it, is left out"""
    N = C.normals(V, F); r = np.zeros(len(V))
    for i, (p, n) in enumerate(zip(V, N)):
        o = Vector(p + n * 0.004); h = w = 0; own = arms if tb[i, 0] > 0.5 else trunk
        for k, d in enumerate(dirs):
            c = d @ n
            if c < 0: d = d - 2 * c * n; c = -c
            w += c; hit = (tree if k % 4 == 0 else own).ray_cast(o, Vector(d), 0.16)
            if hit[0] is not None: h += c * (1 - hit[3] / 0.16)
        r[i] = 0.32 + 0.68 * (1 - h / max(w, 1e-6)) if n @ n > 0.5 else 0.6
    return r
D = dict(n=len(out), parts=np.array([o[1] for o in out]), lv=np.array([o[0] for o in out]), names=np.array([o[6] for o in out]), eye=e, faces=np.array(G['faces']), eyes=np.array([e] + [a['eye'] for a in alt]))
for i, o in enumerate(out):
    D[f'V{i}'], D[f'F{i}'], D[f'U{i}'], D[f'T{i}'] = o[2], o[3], o[4], o[5]; D[f'N{i}'] = C.normals(o[2], o[3]) if o[1] != EYE else B.unit(C.normals(o[2], o[3]) * 0.5 + [0, -0.55, 0]);     # (light goes into the white of an eye and comes out all round it: no hard edge to its shade)
    D[f'O{i}'] = occ(o[2], o[3], o[5]) if o[0] < 2 else np.ones(len(o[2]))
    if o[7] is not None: D[f'B{i}'] = o[7]
    if i in CLOSE: D[f'C{i}'] = CLOSE[i]
    for k, q in enumerate(o[8] or []):
        D[f'V{i}_{k + 1}'] = q[0]
        if q[1] is not None: D[f'B{i}_{k + 1}'] = q[1]
for g, d in hi.items():
    for k, v in d.items(): D[f'hi_{g}_{k}'] = v
D['fingers'] = np.array([[P[f'{f}{i}'] for i in range(4)] for f in B.FING])
np.savez(f'{work}/geo_{arch}.npz', **D)
for lv in range(4): print(arch, 'level', lv, 'tris', sum(len(o[3]) for o in out if o[0] == lv), {n: sum(len(o[3]) for o in out if o[0] == lv and o[6] == n) for n in dict.fromkeys(o[6] for o in out if o[0] == lv)}, flush=True)
