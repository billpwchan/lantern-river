# What people are seen doing, as the town will pose them: the trunk turned at pelvis, waist and chest, arms and legs
# solved to where the hands and feet have to be (two bones each). Drawn here as outlines first: an action that cannot be
# told from its outline at 50 px is not worth dressing. The tables go into the shader of src/folk/people.js as they are.
# blender -b --factory-startup -P acts.py -- <work> <out.jpg>
import sys, os, math, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import body as B
R3 = lambda p, y=0, r=0: B.axis_rot([0, 0, 1], math.radians(y)) @ B.axis_rot([1, 0, 0], math.radians(p)) @ B.axis_rot([0, 1, 0], math.radians(r))  # pitch forward, turn left, tip
def about(R, c, to=None): m = np.eye(4); m[:3, :3] = R; m[:3, 3] = (c if to is None else to) - R @ c; return m
ap = lambda m, p: m[:3, :3] @ p + m[:3, 3]
def ik(a, t, l1, l2, pole):
    d = t - a; L = min(np.linalg.norm(d), (l1 + l2) * 0.999); u = B.unit(d); x = (l1 * l1 - l2 * l2 + L * L) / (2 * L)
    q = B.unit(pole - u * (pole @ u)); return a + u * x + q * math.sqrt(max(l1 * l1 - x * x, 0)), a + u * L
# front is -y, left +x. pelvis: place, (pitch, turn, tip); feet: ankle, foot pitch (toe down +), turn; hands: wrist, elbow pole, hand direction
ACTS = {
    'pole': dict(who='male', pel=([0, 0, 0.835], (6, -6, 3)), waist=(4, 6, -2), chest=(2, 8, 0), head=(-10, -6, 0),
                 foot=[([0.085, -0.33, 0.105], -20, 0), ([-0.08, 0.36, 0.17], 38, 0)], hand=[([0.27, 0.27, 0.93], [0.3, 1, -0.2], None), ([-0.13, -0.36, 1.33], [-0.7, 0.2, -1], [0, -0.4, 0.9])]),
    'rail': dict(who='male', pel=([0.03, 0.2, 0.845], (24, 0, -5)), waist=(16, 0, 3), chest=(10, 0, 2), head=(-34, 26, 0),
                 foot=[([0.1, 0.16, 0.078], 0, 8), ([-0.02, 0.36, 0.15], 52, -6)], hand=[([-0.03, -0.44, 1.02], [1, 0.2, -0.5], [-0.9, -0.3, 0]), ([0.02, -0.5, 1.02], [-1, 0.2, -0.5], [0.8, -0.5, -0.1])]),
    'wash': dict(who='female', pel=([0, 0.17, 0.3], (22, 0, 0)), waist=(20, -6, 0), chest=(14, -8, 0), head=(-14, 0, 0),
                 foot=[([0.13, 0.02, 0.09], 6, 14), ([-0.13, 0.05, 0.1], 10, -14)], hand=[([0.12, -0.56, 0.1], [1, 0.4, 0.2], None), ([-0.26, -0.36, 0.98], [-1, 0.5, -0.4], [0.1, -0.5, 0.8])]),
    'hand': dict(who='female', pel=([0.0, -0.05, 0.825], (4, 6, 0)), waist=(7, 6, 0), chest=(5, 6, 0), head=(6, -4, 0),
                 foot=[([0.08, 0.2, 0.12], 24, 10), ([-0.08, -0.22, 0.078], 0, -4)], hand=[([0.0, -0.36, 1.03], [1, 0.4, -0.8], [-0.8, -0.5, 0.1]), ([-0.1, -0.56, 1.17], [-0.6, 0.2, -1], [0, -1, 0.05])]),
}
def solve(b, a, k=B.SLIM):
    """The rest-pose vertices of b under action a, and where its joints went."""
    P = b.rest(); V = b.pose(P, slim=k[b.who]); M = {}; J = {}
    pel, (pp, py, pr) = np.array(a['pel'][0]), a['pel'][1]
    M['pelvis'] = about(R3(pp, py, pr), P['pelvis'], pel)
    M['spine'] = M['pelvis'] @ about(R3(*a['waist']), P['waist']); M['chest'] = M['spine'] @ about(R3(*a['chest']), P['chest'])
    M['neck'] = M['chest'] @ about(R3(*[q * 0.4 for q in a['head']]), P['neck']); M['head'] = M['neck'] @ about(R3(*[q * 0.6 for q in a['head']]), P['skull'])
    for i, s in enumerate('LR'):
        f = np.array([1 - 2 * i, 1, 1]); j = {n: P[n] * f for n in ('hip', 'knee', 'ankle', 'ball', 'shoulder', 'elbow', 'wrist', 'middle0')}
        n3 = np.linalg.norm; h = ap(M['pelvis'], j['hip']); t, toe, yaw = a['foot'][i]; fw = B.axis_rot([0, 0, 1], math.radians(yaw)) @ np.array([0, -1, 0.02])
        kn, an = ik(h, np.array(t), n3(j['knee'] - j['hip']), n3(j['ankle'] - j['knee']), fw)
        T = B.axis_rot([0, 0, 1], math.radians(yaw + (py if 0 else 0)))
        def limb(p0, p1, q0, q1, pre=np.eye(3)): R = B.between(pre @ (p1 - p0), q1 - q0) @ pre; return about(R, p0, q0)
        M['thigh.' + s], M['shin.' + s] = limb(j['hip'], j['knee'], h, kn, T), limb(j['knee'], j['ankle'], kn, an, T)
        M['foot.' + s] = about(T @ B.axis_rot([1, 0, 0], math.radians(toe)), j['ankle'], an); M['toes.' + s] = M['foot.' + s] @ about(B.axis_rot([1, 0, 0], math.radians(-max(toe, 0) * 0.8)), j['ball'])
        sh = ap(M['chest'], j['shoulder']); w, pole, hd = a['hand'][i]; C = M['chest'][:3, :3]
        el, wr = ik(sh, np.array(w), n3(j['elbow'] - j['shoulder']), n3(j['wrist'] - j['elbow']), np.array(pole, float))
        M['clav.' + s] = M['chest']; M['uarm.' + s], M['farm.' + s] = limb(j['shoulder'], j['elbow'], sh, el, C), limb(j['elbow'], j['wrist'], el, wr, C)
        M['hand.' + s] = M['farm.' + s] if hd is None else limb(j['wrist'], j['middle0'], wr, wr + B.unit(np.array(hd, float)) * 0.1, M['farm.' + s][:3, :3]); J['w' + s], J['h' + s] = wr, ap(M['hand.' + s], j['middle0'])
    Vh = np.c_[V, np.ones(len(V))]; out = np.zeros_like(V)
    for i, n in enumerate(b.names):
        q, s = (n.split('.') + ['L'])[:2]; m = M.get(n, M.get(q)); m = M['hand.' + s] if m is None else m; w = b.W[:, i]; g = w > 1e-5; out[g] += w[g, None] * (Vh[g] @ m[:3].T)
    return out, J

if __name__ == '__main__':
    import bpy
    A = sys.argv[sys.argv.index('--') + 1:]; work, dst = A[:2]
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; mt = bpy.data.materials.new('k'); mt.diffuse_color = (0.01, 0.01, 0.01, 1)
    def add(v, f): me = bpy.data.meshes.new('m'); me.from_pydata(np.asarray(v).tolist(), [], [list(map(int, q)) for q in f]); me.materials.append(mt); o = bpy.data.objects.new('o', me); sc.collection.objects.link(o)
    def rod(a, c, r, r2=None, n=10):
        a, c = np.array(a, float), np.array(c, float); u = B.unit(c - a); s = B.unit(np.cross(u, [0.3, 0.9, 0.1])); t = np.cross(u, s); r2 = r if r2 is None else r2
        g = np.arange(n) * 2 * np.pi / n; ring = np.cos(g)[:, None] * s + np.sin(g)[:, None] * t; add(np.r_[a + ring * r, c + ring * r2], [[i, (i + 1) % n, n + (i + 1) % n, n + i] for i in range(n)] + [list(range(n)), list(range(n, 2 * n))])
    for k, (nm, a) in enumerate(ACTS.items()):
        for v, turn in enumerate((90, 40)):
            b = B.Body(work, a['who']); V, J = solve(b, a); O = np.array([k * 3.2 + v * 13.6, 0, 0]); Z = B.axis_rot([0, 0, 1], math.radians(-turn)); w = lambda p: np.asarray(p, float) @ Z.T + O
            add(w(V), B.tris(b.ls, b.lt, b.li)); r = lambda p, q, r0, r1=None: rod(w(p), w(q), r0, r1)
            if nm == 'pole':
                r([-0.12, -1.05, 1.4], [-0.12, 1.05, 1.43], 0.018)
                for y in (-0.98, 0.98): r([-0.12, y, 1.4], [-0.12, y - 0.13, 0.62], 0.005); r([-0.12, y, 1.4], [-0.12, y + 0.13, 0.62], 0.005); r([-0.12, y, 0.32], [-0.12, y, 0.62], 0.13, 0.19)
            if nm == 'rail': r([-1, -0.47, 0.97], [1, -0.47, 0.97], 0.035); [r([x, -0.47, 0], [x, -0.47, 0.97], 0.03) for x in (-1, 1)]
            if nm == 'wash': h = J['hR']; r(h - [0, -0.02, 0.05], h + [0.02, -0.16, 0.36], 0.018, 0.035); r([0, -0.62, 0.0], [0, -0.62, 0.06], 0.2, 0.2)
            if nm == 'hand': h = J['hR']; r(h + [0, 0.05, 0], h + [0, -0.3, 0.05], 0.008); e = h + [0, -0.28, 0.04]; r(e, e - [0, 0, 0.12], 0.004); r(e - [0, 0, 0.12], e - [0, 0, 0.24], 0.06, 0.1); r(e - [0, 0, 0.24], e - [0, 0, 0.36], 0.1, 0.06)
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.type = 'ORTHO'; cam.rotation_euler = (math.pi / 2, 0, 0)
    sc.render.engine = 'BLENDER_WORKBENCH'; sh = sc.display.shading; sh.light = 'FLAT'; sh.color_type = 'MATERIAL'; sc.display.render_aa = '16'; sc.view_settings.view_transform = 'Standard'
    wd = sc.world = bpy.data.worlds.new('w'); wd.color = (0.75, 0.75, 0.75); sh.background_type = 'WORLD'
    fs = []
    for row in (0, 1):
        for px in (250, 120, 50):
            cam.location = (4.8 + row * 13.6, -8, 0.9); cam.data.ortho_scale = 12.8; s = px / 1.66; sc.render.resolution_x, sc.render.resolution_y = int(12.8 * s), int(2.0 * s)
            f = f'{dst}.{row}{px}.png'; sc.render.filepath = f; bpy.ops.render.render(write_still=True); fs.append(f)
    os.system('magick ' + ' '.join(fs) + f' -background "#c0c0c0" -append -quality 92 {dst}'); [os.remove(f) for f in fs]
