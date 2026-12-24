# The two base bodies (Blender Studio Human Base Meshes, CC0) out of the bundle into plain arrays, once, so the other
# scripts never open the archive again: verts at multires 0 and 2, faces, uv, eyes.
# blender -b --factory-startup --disable-autoexec -P dump.py -- <bundle.blend> <work dir>
import bpy, sys, numpy as np
src, out = sys.argv[sys.argv.index('--') + 1:][:2]
bpy.ops.wm.open_mainfile(filepath=src, load_ui=False, use_scripts=False)
dg = bpy.context.evaluated_depsgraph_get()

def arrays(me):
    v = np.empty(len(me.vertices) * 3, 'f'); me.vertices.foreach_get('co', v)
    ls = np.empty(len(me.polygons), 'i'); me.polygons.foreach_get('loop_start', ls)
    lt = np.empty(len(me.polygons), 'i'); me.polygons.foreach_get('loop_total', lt)
    lv = np.empty(len(me.loops), 'i'); me.loops.foreach_get('vertex_index', lv)
    uv = np.empty(len(me.loops) * 2, 'f'); me.uv_layers[0].data.foreach_get('uv', uv)
    return v.reshape(-1, 3), ls, lt, lv, uv.reshape(-1, 2)

for who in ('female', 'male'):
    o = bpy.data.objects[f'GEO-body_{who}_realistic']
    base = o.matrix_world.translation.copy()
    rec = {}
    for lv in (0, 2):
        for m in o.modifiers:
            if m.type == 'MULTIRES': m.levels = lv; m.show_viewport = True
        bpy.context.view_layer.update(); dg.update()
        ev = o.evaluated_get(dg); me = ev.to_mesh()
        v, ls, lt, li, uv = arrays(me)
        rec.update({f'v{lv}': v, f'ls{lv}': ls, f'lt{lv}': lt, f'li{lv}': li, f'uv{lv}': uv})
        ev.to_mesh_clear()
    for s in 'LR':
        e = bpy.data.objects[f'GEO-body_{who}_realistic.eye.{s}']
        v, ls, lt, li, uv = arrays(e.data)
        M = np.array(o.matrix_world.inverted() @ e.matrix_world)
        rec.update({f'e{s}': v @ M[:3, :3].T + M[:3, 3], f'els': ls, f'elt': lt, f'eli': li, f'euv': uv})
    np.savez(f'{out}/base_{who}.npz', **rec)
    print(who, {k: a.shape for k, a in rec.items()}, rec['v0'].min(0), rec['v0'].max(0), 'scale', list(o.scale))
