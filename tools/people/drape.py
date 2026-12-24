# The clothes, cut flat the way they were (a front and a back in one piece with the sleeves, 十字形 cut), put on the body
# with its arms out, sewn up by the cloth solver and left to settle as the arms come down. What it keeps for each
# garment is the settled cloth over its own flat pattern, so the pattern is the uv, the weave runs with the thread, and
# every coarser level is the same cloth sampled more widely.
# blender -b --factory-startup -P drape.py -- <work dir> <garment> [spacing mm] [pose]
import bpy, sys, os, math, time, numpy as np
from mathutils import Vector
from mathutils.geometry import delaunay_2d_cdt
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import body as B, patterns as PT

A = sys.argv[sys.argv.index('--') + 1:]
work, name, h, pose = A[0], A[1], float(A[2]) / 1000 if len(A) > 2 else 0.009, A[3] if len(A) > 3 else 'rest'
G = PT.GARMENTS[name]
b = B.Body(work, G['who'])
slim = B.SLIM[G['who']]

def inside(P, poly):
    x, y = P.T; r = np.zeros(len(P), bool); n = len(poly)
    for i in range(n):
        (x0, y0), (x1, y1) = poly[i], poly[(i + 1) % n]
        c = (y0 > y) != (y1 > y)
        with np.errstate(divide='ignore', invalid='ignore'): r ^= c & (x < (x1 - x0) * (y - y0) / (y1 - y0) + x0)
    return r
def seg_d(P, poly):
    d = np.full(len(P), 1e9); n = len(poly)
    for i in range(n):
        a, c = np.array(poly[i]), np.array(poly[(i + 1) % n]); u = c - a
        t = np.clip(((P - a) @ u) / max(u @ u, 1e-12), 0, 1); d = np.minimum(d, np.linalg.norm(P - a - t[:, None] * u, axis=1))
    return d

def panel(edges):
    """edges: [(name, polyline)], closed, in order. Returns 2D points, triangles, {edge name: vertex run}."""
    pts, runs = [], {}
    for nm, pl in edges:
        pl = np.array(pl, float); L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(pl, axis=0), axis=1))]
        k = max(2, int(round(L[-1] / h)) + 1); t = np.linspace(0, L[-1], k)
        q = np.stack([np.interp(t, L, pl[:, 0]), np.interp(t, L, pl[:, 1])], 1)
        runs[nm] = (len(pts), k); pts += list(q[:-1])
    n = len(pts); poly = np.array(pts)
    lo, hi = poly.min(0), poly.max(0); dy = h * math.sqrt(3) / 2
    I = np.array([(x + (j % 2) * h / 2, y) for j, y in enumerate(np.arange(lo[1], hi[1], dy)) for x in np.arange(lo[0], hi[0], h)])
    I = I[inside(I, poly)]; I = I[seg_d(I, poly) > h * 0.55]
    allp = [Vector(p) for p in np.r_[poly, I]]
    vo, _, fo, *_ = delaunay_2d_cdt(allp, [(i, (i + 1) % n) for i in range(n)], [list(range(n))], 1, 1e-7)
    assert len(vo) == len(allp), (len(vo), len(allp))
    R = {k: [(s + i) % n for i in range(m)] for k, (s, m) in runs.items()}
    return np.array([tuple(v) for v in vo]), np.array([f for f in fo if len(f) == 3]), R

V2, side, F, runs, base = [], [], [], [], 0
for i, (nm, edges, y) in enumerate(G['panels']):
    p, f, r = panel(edges)
    V2.append(p); side.append(np.full(len(p), i)); F.append(f[:, ::1] + base if y < 0 else f[:, ::-1] + base)
    runs.append({k: np.array(v) + base for k, v in r.items()}); base += len(p)
P2, side, F = np.concatenate(V2), np.concatenate(side), np.concatenate(F)
V = np.zeros((len(P2), 3)); V[:, 0], V[:, 2] = P2.T
flat = V.copy()
puff = G['puff']
sew = []
for e in G['sew']:
    (pa, ea), (pb, eb) = e[0], e[1]
    a, c = runs[pa][ea], runs[pb][eb]
    if len(e) > 2: c = c[::-1]
    assert len(a) == len(c), (ea, len(a), eb, len(c)); sew += list(zip(a.tolist(), c.tolist()))
sew = np.array(sew)
# the seams are closed from the start, and the two panels blown apart round the body like a pillow; the cloth then draws
# in to its own size, weightless until it has
def to_seams(P):
    d = np.full(len(P), 1e9)
    for i in range(0, len(sew)):
        d = np.minimum(d, np.hypot(*(P - P2[sew[i, 0]]).T))
    return d
sd = to_seams(P2)
for i, sg in ((0, -1), (1, 1)):
    q = side == i; V[q] = puff(P2[q], sd[q], sg)
flat[:, 1] = V[:, 1] * 0.01; flat[:, 2] += V[:, 2].max() - flat[:, 2].max()
tm = np.arange(len(V)); tm[sew[:, 1]] = sew[:, 0]
V[sew[:, 0]] = (V[sew[:, 0]] + V[sew[:, 1]]) / 2
keep = np.unique(tm); new = np.full(len(V), -1); new[keep] = np.arange(len(keep)); full = new[tm]
V0, V, flat, F0, F = V, V[keep], flat[keep], F, full[F]
print(name, 'cloth', len(V), 'tris', len(F), 'sewn', len(sew), flush=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
END = G.get('frames', 140) if pose == 'rest' else G.get('frames', 140) + 40
sc.frame_start, sc.frame_end = 1, END
sc.render.fps = 24

def mesh_obj(nm, v, f):
    me = bpy.data.meshes.new(nm); me.from_pydata(v.tolist(), [], f.tolist()); o = bpy.data.objects.new(nm, me); sc.collection.objects.link(o); return o
def keys(o, shapes):
    """shapes: [(frame, verts)] played one into the next"""
    o.shape_key_add(name='Basis')
    for i, (fr, v) in enumerate(shapes[1:], 1):
        k = o.shape_key_add(name=f'k{i}'); k.data.foreach_set('co', np.asarray(v, 'f').ravel())
        f0 = shapes[i - 1][0]
        k.value = 0; k.keyframe_insert('value', frame=f0); k.value = 1; k.keyframe_insert('value', frame=fr)
        if i + 1 < len(shapes): k.keyframe_insert('value', frame=fr); k.value = 0; k.keyframe_insert('value', frame=shapes[i + 1][0])
    for fc in PT.fcurves(o.data.shape_keys):
        for q in fc.keyframe_points: q.interpolation = 'LINEAR'

# the body under it, its arms coming down from level to hanging, then on into the pose asked for
# (they stop a little short of the body: with them right down, the cloth caught in the armpit is squeezed out through the
# shoulder. The export turns the sleeves the last few degrees with the arm's own weights)
arms = G.get('arms', [(1, 0.95), (30, 0.95), (50, 0.66), (70, 0.4), (88, 0.24)])
shapes = [(fr, b.pose(b.rest(arm=a, out=G.get('out', 0) if a == 0 else 0), slim=slim)) for fr, a in arms] if 'legs' not in G else [(fr, b.pose(b.rest(legs=a), slim=slim)) for fr, a in G['legs']]
if pose != 'rest':
    for i, k in enumerate((0.25, 0.5, 0.75, 1.0)): shapes.append((END - 40 + 8 * (i + 1), PT.POSES[pose](b, shapes[len(arms) - 1][1], k)))
bf = B.tris(b.ls, b.lt, b.li)
if G.get('ledge'):
    # a small shelf round the waist for the cord to sit on, or the gathered cloth walks down the hips as it settles
    def shelf(v):
        r = v[:, :2] - [0, -0.02]; g = np.exp(-((v[:, 2] - G['ledge']) / 0.011) ** 2) * (np.abs(v[:, 0]) < 0.15); v = v.copy(); v[:, :2] += B.unit(r) * g[:, None] * G.get('shelf', 0.02); return v
    shapes = [(fr, shelf(v)) for fr, v in shapes]
if G.get('noarms'):
    aw = b.W[:, [i for i, n in enumerate(b.names) if n.split('.')[0] in ('uarm', 'farm', 'hand') or n[:5] in ('thumb', 'index', 'middl', 'ring0', 'ring1', 'ring2', 'littl', 'palm_')]].sum(1)
    bf = bf[(aw[bf] < 0.5).all(1)]
bo = mesh_obj('body', shapes[0][1], bf)
if len(shapes) > 1: keys(bo, shapes)
def collide(o, th, fr):
    o.modifiers.new('c', 'COLLISION'); c = o.collision; c.thickness_outer = th; c.thickness_inner = 0.02; c.cloth_friction = fr; c.damping = 0.1
collide(bo, 0.004, G.get('friction', 6))
for u in G.get('over', []):
    w = np.load(f'{work}/cloth_{u}_rest.npz'); wf = w['tri']
    if G.get('noarms'): wf = wf[(np.abs(w['p2'][wf][:, :, 0]) < 0.262).all(1) | (w['p2'][wf][:, :, 1] < 1.0).all(1)]
    o = mesh_obj(u, w['pos'], wf); collide(o, 0.003, 4)

me = bpy.data.meshes.new('cloth'); me.from_pydata(V.tolist(), [], F.tolist())
co = bpy.data.objects.new('cloth', me); sc.collection.objects.link(co)
co.shape_key_add(name='Basis')
m = co.modifiers.new('cloth', 'CLOTH'); S = m.settings; CS = m.collision_settings
# its size is read off the mesh it stands on (use_dynamic_mesh), which goes over from the blown-up shape to the flat
# pattern while the cloth itself follows its springs in
pk = co.shape_key_add(name='flat'); pk.data.foreach_set('co', flat.astype('f').ravel())
pk.value = 0; pk.keyframe_insert('value', frame=1); pk.value = 1; pk.keyframe_insert('value', frame=G.get('draw', 20))
for fc in PT.fcurves(co.data.shape_keys):
    for q in fc.keyframe_points: q.interpolation = 'LINEAR'
S.use_dynamic_mesh = True
if G.get('shrink'):
    vg = co.vertex_groups.new(name='shr'); w = np.clip(G['shrink'](P2, side), 0, 1)[keep]  # a cord or a band drawing it in: the share of its size it gives up
    for q in np.unique(np.round(w[w > 0], 2)): vg.add([int(i) for i in np.where(np.round(w, 2) == q)[0]], float(q), 'REPLACE')
    S.vertex_group_shrink = 'shr'; S.shrink_min = 0.0; S.shrink_max = 1.0
k = dict(G.get('cloth', {})); k.update({q.split('=')[0]: float(q.split('=')[1]) for q in A[4:] if '=' in q}); tag = next((q for q in A[4:] if '=' not in q), '')
S.quality = int(k.get('quality', 12)); S.mass = k.get('mass', 0.02) ; S.air_damping = 1.2
S.tension_stiffness = S.compression_stiffness = k.get('stretch', 40); S.shear_stiffness = k.get('shear', 12)
S.tension_damping = S.compression_damping = 6; S.shear_damping = 5
S.bending_model = 'ANGULAR'; S.bending_stiffness = k.get('bend', 0.12); S.bending_damping = 0.4
# (the pattern lies folded flat along every seam, and the solver would hold it so: no stiffness in the seams)
vb = co.vertex_groups.new(name='bend'); isn = np.zeros(len(V), bool); isn[full[sew[:, 0]]] = True
vb.add([int(i) for i in np.where(~isn)[0]], 1.0, 'REPLACE')
S.vertex_group_bending = 'bend'; S.bending_stiffness_max = S.bending_stiffness; S.bending_stiffness = 0.01
CS.use_collision = True; CS.collision_quality = 4; CS.distance_min = 0.003; CS.use_self_collision = k.get('self', True); CS.self_distance_min = min(0.0035, h * 0.45); CS.self_friction = 4
# weightless until it has drawn in
w = S.effector_weights; g0, g1 = G.get('grav', (20, 28))
for fr, g in ((1, 0.0), (g0, 0.0), (g1, 1.0)): w.gravity = g; w.keyframe_insert('gravity', frame=fr)
m.point_cache.frame_start, m.point_cache.frame_end = 1, END
t0 = time.time()
snap = []
for f in range(1, END + 1):
    sc.frame_set(f)
    if f % 10 == 0 or f == END:
        dg = bpy.context.evaluated_depsgraph_get(); ev = co.evaluated_get(dg); q = np.empty(len(V) * 3, 'f'); ev.data.vertices.foreach_get('co', q); q = q.reshape(-1, 3)
        g = np.linalg.norm(q[F[:, 0]] - q[F[:, 1]], axis=1) / np.linalg.norm(flat[F[:, 0]] - flat[F[:, 1]], axis=1)
        print(f'  {f}  {time.time() - t0:.0f}s  z {q[:, 2].min():.3f}..{q[:, 2].max():.3f}  stretch {np.percentile(g, 5):.2f} {np.median(g):.2f} {np.percentile(g, 95):.2f}', flush=True); snap.append(q[full])
        np.savez(f'{work}/t/{name}_{f}.npz', pos=q[full], tri=F0, sew=sew)
q = snap[-1]
np.savez(f'{work}/cloth_{name}_{pose}{tag}.npz', pos=q, tri=F0, p2=P2, side=side, sew=sew, snap=np.array(snap), runs=np.array([(i, k2, v) for i, r in enumerate(runs) for k2, v in r.items()], dtype=object), body=shapes[-1][1], arm=arms[-1][1] if 'legs' not in G else 0.0, legs=G['legs'][-1][1] if 'legs' in G else 0.0)
