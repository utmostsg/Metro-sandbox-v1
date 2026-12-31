"""Builds public/3d/station.glb and train.glb plus editable .blend files. All geometry is original.
Run: blender --background --factory-startup --python asset-source/blender/build_assets.py
Metres, Z up. The player stands at the origin facing +Y. One 5 m bay and one 15 m car repeat at runtime."""
import bpy, bmesh, math, os
from mathutils import Matrix, Vector
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')); OUT = os.path.join(ROOT, 'public', '3d'); os.makedirs(OUT, exist_ok=True)

def lin(h):
    c = [int(h[i:i+2], 16) / 255 for i in (1, 3, 5)]
    return [x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c]
MATS = {}
def mat(name, color, rough=.8, metal=0, emit=0, alpha=1):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*lin(color), 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if emit: b.inputs['Emission Color'].default_value = (*lin(color), 1); b.inputs['Emission Strength'].default_value = emit
    if alpha < 1:
        b.inputs['Alpha'].default_value = alpha
        try: m.surface_render_method = 'BLENDED'
        except AttributeError: m.blend_method = 'BLEND'
    m.use_backface_culling = alpha == 1; MATS[name] = m

class Part:
    """One mesh object that collects primitives; each material becomes one draw call."""
    def __init__(s, name): s.name, s.bm, s.slots = name, bmesh.new(), []; s.uv = s.bm.loops.layers.uv.new('UVMap')
    def _m(s, faces, m):
        if m not in s.slots: s.slots.append(m)
        for f in faces: f.material_index = s.slots.index(m)
    def box(s, m, x0, x1, y0, y1, z0, z1, bevel=0):
        r = bmesh.ops.create_cube(s.bm, size=1, matrix=Matrix.Translation(((x0+x1)/2, (y0+y1)/2, (z0+z1)/2)) @ Matrix.Diagonal((x1-x0, y1-y0, z1-z0, 1)))
        faces = {f for v in r['verts'] for f in v.link_faces}
        if bevel:
            e = {e for v in r['verts'] for e in v.link_edges}; q = bmesh.ops.bevel(s.bm, geom=list(e), offset=bevel, segments=1, affect='EDGES'); faces = {f for f in faces if f.is_valid} | set(q['faces'])
        s._m(faces, m); return s
    def cyl(s, m, p, q, r, n=8, r2=None):
        p, q = Vector(p), Vector(q); d = q - p
        o = bmesh.ops.create_cone(s.bm, cap_ends=True, segments=n, radius1=r, radius2=r if r2 is None else r2, depth=d.length, matrix=Matrix.Translation((p+q)/2) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4())
        s._m({f for v in o['verts'] for f in v.link_faces}, m); return s
    def quad(s, m, pts):
        f = s.bm.faces.new([s.bm.verts.new(p) for p in pts])
        for l, c in zip(f.loops, ((0, 0), (1, 0), (1, 1), (0, 1))): l[s.uv].uv = c
        s._m([f], m); return s
    def loft(s, m, rings):
        vs = [[s.bm.verts.new(p) for p in r] for r in rings]; n = len(vs[0]); fs = []
        for a, b in zip(vs, vs[1:]):
            for i in range(n): fs.append(s.bm.faces.new((a[i], a[(i+1) % n], b[(i+1) % n], b[i])))
        fs.append(s.bm.faces.new(vs[-1])); bmesh.ops.recalc_face_normals(s.bm, faces=fs); s._m(fs, m); return s
    def done(s):
        me = bpy.data.meshes.new(s.name); s.bm.to_mesh(me); s.bm.free()
        for m in s.slots: me.materials.append(MATS[m])
        o = bpy.data.objects.new(s.name, me); bpy.context.collection.objects.link(o); return o

def reset():
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    for me in list(bpy.data.meshes): bpy.data.meshes.remove(me)
def export(name):
    tris = 0
    for o in bpy.data.objects:
        o.data.calc_loop_triangles(); tris += len(o.data.loop_triangles); print('  ', o.name, len(o.data.loop_triangles), [m.name for m in o.data.materials])
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT, 'asset-source', 'blender', name + '.blend'))
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, name + '.glb'), export_format='GLB', export_yup=True, export_apply=True)
    print('EXPORTED', name, tris, 'triangles', os.path.getsize(os.path.join(OUT, name + '.glb')) // 1024, 'KB')

mat('WALL', '#E6E7E2'); mat('WALL_LOW', '#C3C8C6'); mat('FLOOR', '#8E9695', .55); mat('SEAM', '#747C7C'); mat('TACTILE', '#F2C230', .7); mat('CEILING', '#D6D9D6'); mat('CEILING_GAP', '#8B9191')
mat('TRACK', '#3C4246'); mat('SLEEPER', '#5B6062'); mat('RAIL', '#A9B0B4', .35, .7); mat('FRAME', '#AEB6B9', .4, .5); mat('DARK', '#2A2F34', .6); mat('GLASS', '#BFD8DA', .08, 0, 0, .17); mat('LIGHT_STRIP', '#FFF8E8', 1, 0, 3.2)
mat('SIGN', '#F7F7F4'); mat('AD', '#FFFFFF'); mat('DOOR_LED', '#4FD08A', 1, 0, 1.5); mat('BENCH', '#9B7650', .7)
mat('TRAIN_BODY', '#E9ECEC', .35, .15); mat('TRAIN_LINE_COLOR', '#1B6FD1', .45); mat('TRAIN_IN', '#EEF0EC', .8); mat('TRAIN_FLOOR', '#6A7478', .8); mat('SEAT', '#3E6A86', .7); mat('POLE', '#C9CFD1', .25, .8); mat('STRAP', '#33383D', .8); mat('TRAIN_LIGHT', '#FFFDF4', 1, 0, 2.4); mat('HEADLIGHT', '#FFFFFF', 1, 0, 5)

# ---------- station bay, x from -2.5 to 2.5 ----------
reset(); s = Part('STATION_BAY')
s.box('FLOOR', -2.5, 2.5, -3.2, 2.45, -.3, 0).box('DARK', -2.5, 2.5, 2.2, 2.5, -1.2, -.3)
for y in (-2.6, -1.6, -.6, .4): s.box('SEAM', -2.5, 2.5, y, y+.02, 0, .002)
for x in (-1.25, 0, 1.25, 2.49): s.box('SEAM', x, x+.02, -3.2, 1.35, 0, .002)
s.box('TACTILE', -2.5, 2.5, 1.38, 1.80, 0, .008)
for i in range(18):
    for y in (1.47, 1.59, 1.71): s.cyl('TACTILE', (-2.36+i*.278, y, .006), (-2.36+i*.278, y, .024), .04, 6, .026)
# platform screen: header, posts, fixed glass, kick plates; opening is x -1 to 1
s.box('FRAME', -2.5, 2.5, 2.18, 2.44, 2.32, 2.92).box('DARK', -2.5, 2.5, 2.17, 2.18, 2.32, 2.36).box('WALL', -2.5, 2.5, 2.24, 2.44, 2.92, 4.2)
for a in (-1, 1):
    x0, x1 = sorted((a*1.02, a*1.12)); s.box('FRAME', x0, x1, 2.28, 2.42, 0, 2.32)
    x0, x1 = sorted((a*1.12, a*2.5)); s.box('FRAME', x0, x1, 2.32, 2.40, 0, .22).box('FRAME', x0, x1, 2.33, 2.39, 2.24, 2.32).quad('GLASS', [(x0, 2.36, .22), (x1, 2.36, .22), (x1, 2.36, 2.24), (x0, 2.36, 2.24)])
    x0, x1 = sorted((a*2.44, a*2.5)); s.box('FRAME', x0, x1, 2.30, 2.42, 0, 2.32)
s.box('DOOR_LED', -.35, .35, 2.165, 2.18, 2.345, 2.365)
# trench, rails, far wall
s.box('TRACK', -2.5, 2.5, 2.5, 6.7, -1.35, -1.2)
for x in (-2.1, -1.27, -.43, .4, 1.23, 2.07): s.box('SLEEPER', x-.12, x+.12, 2.8, 5.2, -1.2, -1.1)
for y in (3.28, 4.72): s.box('RAIL', -2.5, 2.5, y-.035, y+.035, -1.1, -.97)
s.box('WALL_LOW', -2.5, 2.5, 6.5, 6.8, -1.2, .5).box('WALL', -2.5, 2.5, 6.55, 6.8, .5, 4.2).box('DARK', -2.5, 2.5, 6.44, 6.5, -.55, -.43).box('DARK', -2.5, 2.5, 6.44, 6.5, -.25, -.17)
s.box('SEAM', 2.48, 2.5, 6.535, 6.55, .5, 4.2)
# ceilings and lights
s.box('CEILING', -2.5, 2.5, -3.2, 2.24, 3.3, 3.45).box('DARK', -2.5, 2.5, 2.44, 6.8, 4.2, 4.3)
for y in (-2.2, -.9, 1.75): s.box('CEILING_GAP', -2.5, 2.5, y, y+.05, 3.285, 3.3)
s.box('CEILING_GAP', -2.5, 2.5, .28, .72, 3.27, 3.3).box('LIGHT_STRIP', -2.2, 2.2, .37, .63, 3.25, 3.272).box('LIGHT_STRIP', -1.9, 1.9, 6.2, 6.3, 3.5, 3.56)
# back wall, column, bench
s.box('WALL', -2.5, 2.5, -3.4, -3.2, .9, 3.3).box('WALL_LOW', -2.5, 2.5, -3.4, -3.18, 0, .9)
s.box('WALL', 2.22, 2.78, -2.05, -1.49, .35, 3.3, .05).box('DARK', 2.19, 2.81, -2.08, -1.46, 0, .35)
s.box('BENCH', -1, 1, -2.95, -2.5, .42, .48, .015).box('FRAME', -.8, -.72, -2.9, -2.55, 0, .42).box('FRAME', .72, .8, -2.9, -2.55, 0, .42); s.done()
Part('SIGN_FRONT').quad('SIGN', [(-1.9, 2.165, 2.42), (1.9, 2.165, 2.42), (1.9, 2.165, 2.86), (-1.9, 2.165, 2.86)]).done()
Part('SIGN_WALL').quad('SIGN', [(-1.7, 6.52, 1.75), (1.7, 6.52, 1.75), (1.7, 6.52, 2.25), (-1.7, 6.52, 2.25)]).done()
Part('AD_WALL').quad('AD', [(-1.2, 6.52, .62), (1.2, 6.52, .62), (1.2, 6.52, 1.62), (-1.2, 6.52, 1.62)]).done()
h = Part('SIGN_SIDE_FRAME'); h.box('DARK', -.05, .05, -1.25, 1.25, 2.55, 2.98).box('DARK', -.015, .015, -1, -.97, 2.98, 3.3).box('DARK', -.015, .015, .97, 1, 2.98, 3.3); h.done()
h = Part('SIGN_SIDE'); h.quad('SIGN', [(-.055, 1.2, 2.58), (-.055, -1.2, 2.58), (-.055, -1.2, 2.95), (-.055, 1.2, 2.95)]).quad('SIGN', [(.055, -1.2, 2.58), (.055, 1.2, 2.58), (.055, 1.2, 2.95), (.055, -1.2, 2.95)]); h.done()
for n, a in (('PSD_LEFT', -1), ('PSD_RIGHT', 1)):
    x0, x1 = sorted((0, a*1.02)); w = Part(n)
    w.box('FRAME', x0, x1, 2.22, 2.28, 0, .2).box('FRAME', x0, x1, 2.22, 2.28, 2.22, 2.32).box('FRAME', x0, x0+.07, 2.22, 2.28, .2, 2.22).box('FRAME', x1-.07, x1, 2.22, 2.28, .2, 2.22)
    w.quad('GLASS', [(x0+.07, 2.25, .2), (x1-.07, 2.25, .2), (x1-.07, 2.25, 2.22), (x0+.07, 2.25, 2.22)]); hx = a*.16; w.box('DARK', hx-.02, hx+.02, 2.19, 2.22, .9, 1.35); w.done()
e = Part('STATION_END'); e.box('WALL', 0, .3, -3.4, 2.44, 0, 3.3).box('DARK', -.01, 0, -1.6, -.5, 0, 2.1); e.done()
export('station')

# ---------- train car, x from -7.3 to 7.3, doors centred on -5, 0, 5 ----------
reset(); N, F = 2.58, 5.42; c = Part('TRAIN_CAR'); D = .76
def side(y0, y1, near):
    skin = y0 if near else y1; out = -1 if near else 1
    for a, b in ((-7.3, -5-D), (-5+D, -D), (D, 5-D), (5+D, 7.3)):
        c.box('TRAIN_BODY', a, b, y0, y1, -.3, .82).box('TRAIN_BODY', a, b, y0, y1, 1.8, 2.1).box('TRAIN_BODY', a, a+.22, y0, y1, .82, 1.8).box('TRAIN_BODY', b-.22, b, y0, y1, .82, 1.8)
        y = (y0+y1)/2; q = [(a+.22, y, .82), (b-.22, y, .82), (b-.22, y, 1.8), (a+.22, y, 1.8)]; c.quad('GLASS', q if near else [q[1], q[0], q[3], q[2]])
        lo, hi = sorted((skin, skin + out*.012)); c.box('TRAIN_LINE_COLOR', a, b, lo, hi, .28, .56)
    c.box('TRAIN_BODY', -7.3, 7.3, y0, y1, 2.1, 2.5); lo, hi = sorted((skin, skin + out*.012)); c.box('TRAIN_LINE_COLOR', -7.3, 7.3, lo, hi, 2.2, 2.3)
    for x in (-5, 0, 5): c.box('TRAIN_BODY', x-D, x+D, y0, y1, -.3, -.02)
side(N, N+.09, True); side(F-.09, F, False)
for x in (-5, 0, 5): c.box('FRAME', x-D, x+D, F-.07, F-.02, -.02, 2.1).quad('GLASS', [(x-.5, F-.075, .9), (x+.5, F-.075, .9), (x+.5, F-.075, 1.8), (x-.5, F-.075, 1.8)])
c.box('TRAIN_FLOOR', -7.3, 7.3, N+.02, F-.02, -.12, 0).box('TRAIN_IN', -7.3, 7.3, N+.09, F-.09, 2.3, 2.36)
c.box('TRAIN_BODY', -7.3, 7.3, N+.12, F-.12, 2.5, 2.72, .1).box('DARK', -6.2, 6.2, N+.25, F-.25, -.75, -.3)
for y in (3.35, 4.65): c.box('TRAIN_LIGHT', -7, 7, y-.07, y+.07, 2.285, 2.3)
for a in (-7.3, 7.24):
    for y0, y1 in ((N+.09, 3.5), (4.5, F-.09)): c.box('TRAIN_IN', a, a+.06, y0, y1, 0, 2.3)
for x in (-4.6, 4.6):
    c.box('DARK', x-1.2, x+1.2, 3.1, 4.9, -.72, -.5)
    for w in (-.75, .75):
        for y in (3.28, 4.72): c.cyl('RAIL', (x+w, y-.06, -.56), (x+w, y+.06, -.56), .4, 14)
# benches along both walls, end panels, poles, rails, hanging grips
for a, b in ((-4, -1), (1, 4)):
    for y0, y1, back in ((F-.6, F-.12, F-.2), (N+.12, N+.56, N+.12)):
        c.box('SEAT', a, b, y0, y1, .38, .46, .02).box('DARK', a+.1, b-.1, y0+.1, y1-.05, 0, .38).box('SEAT', a, b, back, back+.07, .46, .84, .015)
        for i in range(1, 6): c.box('TRAIN_IN', a+i*.5-.012, a+i*.5+.012, y0, y1, .455, .468)
        for x in (a-.05, b+.02): c.box('POLE', x, x+.03, y0, y1, .3, 1.15)
for x in (-6.1, -3.9, -1.1, 1.1, 3.9, 6.1):
    for y in (3.24, 4.76): c.cyl('POLE', (x, y, 0), (x, y, 2.3), .018, 6)
for x in (-5, 0, 5): c.cyl('POLE', (x, 4, 0), (x, 4, 2.3), .02, 8)
for y in (3.24, 4.76):
    c.cyl('POLE', (-7, y, 1.92), (7, y, 1.92), .016, 6)
    for i in range(24):
        x = -6.6 + i*.574; c.box('STRAP', x-.012, x+.012, y-.004, y+.004, 1.72, 1.92); p = [(x, y-.07, 1.6), (x, y+.07, 1.6), (x, y, 1.72)]
        for u, v in zip(p, p[1:]+p[:1]): c.cyl('POLE', u, v, .009, 4)
c.done(); ad = Part('AD_TRAIN')
for x in (-3.4, -1.6, 1.6, 3.4): ad.quad('AD', [(x-.62, F-.1, 1.86), (x+.62, F-.1, 1.86), (x+.62, F-.1, 2.24), (x-.62, F-.1, 2.24)])
ad.done()
for n, a in (('TRAIN_DOOR_LEFT', -1), ('TRAIN_DOOR_RIGHT', 1)):
    x0, x1 = sorted((0, a*.77)); w = Part(n); y0, y1 = N+.015, N+.06
    w.box('TRAIN_BODY', x0, x1, y0, y1, 0, .8).box('TRAIN_BODY', x0, x1, y0, y1, 1.82, 2.1).box('TRAIN_BODY', x0, x0+.13, y0, y1, .8, 1.82).box('TRAIN_BODY', x1-.13, x1, y0, y1, .8, 1.82).box('TRAIN_LINE_COLOR', x0, x1, y0-.01, y0, .28, .56)
    w.quad('GLASS', [(x0+.13, N+.04, .8), (x1-.13, N+.04, .8), (x1-.13, N+.04, 1.82), (x0+.13, N+.04, 1.82)]); e0, e1 = sorted((0, a*.025)); w.box('DARK', e0, e1, y0-.004, y1+.004, 0, 2.1).box('POLE', a*.2-.015, a*.2+.015, y1, y1+.03, .95, 1.35); w.done()
# nose: tapered loft at +x with windscreen and lamps
def ring(x, w, z0, z1, k): y0, y1 = 4-w, 4+w; return [(x, y0+k, z0), (x, y1-k, z0), (x, y1, z0+k), (x, y1, z1-k), (x, y1-k, z1), (x, y0+k, z1), (x, y0, z1-k), (x, y0, z0+k)]
n = Part('TRAIN_NOSE'); n.loft('TRAIN_BODY', [ring(7.3, 1.42, -.3, 2.6, .1), ring(8.1, 1.4, -.35, 2.55, .16), ring(8.9, 1.24, -.4, 2.2, .25), ring(9.25, 1.02, -.4, 1.0, .25)])
n.quad('DARK', [(9.29, 3.12, 1.02), (9.29, 4.88, 1.02), (8.95, 4.9, 2.1), (8.95, 3.1, 2.1)]).box('TRAIN_LINE_COLOR', 9.2, 9.27, 3.1, 4.9, .45, .68)
for y in (3.3, 4.7): n.box('HEADLIGHT', 9.22, 9.29, y-.16, y+.16, .14, .28)
n.done(); export('train')
