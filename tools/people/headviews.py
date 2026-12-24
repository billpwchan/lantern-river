# The clay of a face from the angles it is painted from, and the cameras that took it, so the painting can be laid
# back on the same skin. blender -b --factory-startup -P headviews.py -- <work> <face> <out dir>
import bpy, sys, os, math, json, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import body as B, faces as FC
work, face, out = sys.argv[sys.argv.index('--') + 1:][:3]
SHEETS = {'a': [0, 42], 'b': [90, 150]}
W, H = 768, 1024
who = FC.FACES[face]['base']; b = B.Body(work, who); V = FC.shape(b.v2, face); e = FC.EYE[who]
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
def add(v, ls, lt, li, c):
    me = bpy.data.meshes.new('m'); me.from_pydata(v.tolist(), [], [li[s:s + n].tolist() for s, n in zip(ls, lt)])
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); o = bpy.data.objects.new('o', me); sc.collection.objects.link(o)
    m = bpy.data.materials.new('x'); m.diffuse_color = (*c, 1); me.materials.append(m)
ls, lt, li, _ = b.f2; k = V[li[ls], 2] > e[2] - 0.15; add(V, ls[k], lt[k], li, (0.75, 0.58, 0.48))
# dressed, as everybody here is: a plain dark jacket with its standing collar, cut from the body's own shape
import bmesh
def cloth(z0, z1, off, c):
    k = (V[li[ls], 2] < z1 + 0.03) & (V[li[ls], 2] > z0 - 0.03); add(V, ls[k], lt[k], li, c); o = sc.collection.objects[-1]; bm = bmesh.new(); bm.from_mesh(o.data)
    for z, n in ((z1, 1), (z0, -1)): bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, z), plane_no=(0, 0, n), clear_outer=True)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS'); bm.normal_update()
    for v in bm.verts: q = v.normal * off; q.z *= 0.3; v.co += q
    bm.to_mesh(o.data); bm.free(); s_ = o.modifiers.new('s', 'SOLIDIFY'); s_.thickness = 0.004; s_.offset = 1
cloth(e[2] - 0.3, e[2] - 0.142, 0.012, (0.16, 0.2, 0.3)); cloth(e[2] - 0.158, e[2] - 0.121, 0.007, (0.13, 0.16, 0.25))
for q in FC.eyes(b, face): add(q, *b.eye[:3], (0.9, 0.9, 0.9))
cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera = cam
cam.data.lens = 85; cam.data.sensor_width = 24; cam.data.sensor_fit = 'VERTICAL'; cam.data.sensor_height = 32
sc.render.resolution_x, sc.render.resolution_y = W, H
sc.render.engine = 'BLENDER_WORKBENCH'; s = sc.display.shading; s.light = 'STUDIO'; s.color_type = 'MATERIAL'; s.show_cavity = True; s.cavity_type = 'BOTH'; s.show_specular_highlight = False; s.background_type = 'VIEWPORT'; s.background_color = (0.5, 0.5, 0.5)
sc.display.render_aa = '8'; sc.view_settings.view_transform = 'Standard'
cams = {}
for sh, vs in SHEETS.items():
    fs = []
    for v in vs:
        a = math.radians(v); D = 0.93; c = (D * math.sin(a), -0.055 - D * math.cos(a), e[2] - 0.012)
        cam.location = c; cam.rotation_euler = (math.pi / 2, 0, a); f = f'{out}/{face}_{v}.png'; sc.render.filepath = f; bpy.ops.render.render(write_still=True); fs.append(f)
        cams[str(v)] = dict(c=c, a=a, f=85 / 32 * H, W=W, H=H, sheet=sh, x=vs.index(v) * W)
    os.system('magick ' + ' '.join(fs) + f' +append {out}/{face}_{sh}.png')
json.dump(cams, open(f'{out}/{face}_cams.json', 'w'))
