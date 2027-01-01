"""Ferramentas de modelação: tudo em metros, pontos (x direita, u frente, y cima)."""
import bpy, bmesh, math, random
from mathutils import Vector as V, Matrix as M, Quaternion as Q
pi, sin, cos = math.pi, math.sin, math.cos
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
SC = bpy.context.scene.collection
GROUPS = {}   # nome do nó -> objetos
MATS = {}

def mat(n):
    if n not in MATS:
        m = MATS[n] = bpy.data.materials.new(n)
    return MATS[n]

def add(group, bm_or_me, material, smooth=40, name='p'):
    if isinstance(bm_or_me, bmesh.types.BMesh):
        me = bpy.data.meshes.new(name); bm_or_me.normal_update(); bm_or_me.to_mesh(me); bm_or_me.free()
    else: me = bm_or_me
    o = bpy.data.objects.new(name, me); SC.objects.link(o)
    me.materials.clear(); me.materials.append(mat(material))
    for p in me.polygons: p.use_smooth = True; p.material_index = 0
    if smooth is not None and smooth < 180: me.set_sharp_from_angle(angle=math.radians(smooth))
    GROUPS.setdefault(group, []).append(o)
    return o

def evaluated(o):
    dg = bpy.context.evaluated_depsgraph_get(); dg.update()
    return bpy.data.meshes.new_from_object(o.evaluated_get(dg))

def modify(me, *mods):
    """Aplica modificadores a uma malha: ('SUBSURF', dict(levels=2)) ..."""
    o = bpy.data.objects.new('t', me); SC.objects.link(o)
    for t, kw in mods:
        m = o.modifiers.new(t, t)
        for k, v in kw.items(): setattr(m, k, v)
    r = evaluated(o); bpy.data.objects.remove(o); return r

def from_grid(rows, closed_u=False, closed_v=False, flip=False):
    """Malha de quadrados a partir de linhas de pontos."""
    bm = bmesh.new(); vs = [[bm.verts.new(p) for p in r] for r in rows]; n, m = len(rows), len(rows[0])
    for i in range(n if closed_u else n - 1):
        for j in range(m if closed_v else m - 1):
            q = [vs[i][j], vs[(i + 1) % n][j], vs[(i + 1) % n][(j + 1) % m], vs[i][(j + 1) % m]]
            if len(set(q)) == 4: bm.faces.new(q[::-1] if flip else q)
    return bm

def mesh(bm, name='m'):
    me = bpy.data.meshes.new(name); bm.normal_update(); bm.to_mesh(me); bm.free(); return me

def outward(bm): bmesh.ops.recalc_face_normals(bm, faces=bm.faces); return bm

def box(group, material, c, size, bevel=.006, rot=(0, 0, 0), seg=2, taper=None, smooth=40):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    if taper:
        for v in bm.verts:
            if v.co.z > 0: v.co.x *= taper[0]; v.co.y *= taper[1]
    bmesh.ops.scale(bm, vec=size, verts=bm.verts)
    b = min(bevel, min(size) * .45)
    if b > 0: bmesh.ops.bevel(bm, geom=bm.edges, offset=b, segments=seg, profile=.6, affect='EDGES')
    R = M.Translation(c) @ M.Rotation(rot[2], 4, 'Z') @ M.Rotation(rot[1], 4, 'Y') @ M.Rotation(rot[0], 4, 'X')
    bm.transform(R); return add(group, bm, material, smooth)

def frame(d):
    d = V(d).normalized(); a = V((0, 0, 1)) if abs(d.z) < .95 else V((0, 1, 0)); s = d.cross(a).normalized(); return s, s.cross(d).normalized()

def lathe(group, material, prof, c=(0, 0, 0), axis=(1, 0, 0), seg=32, smooth=40, arc=None):
    """Revolução de [(raio, ao longo do eixo)]."""
    d = V(axis).normalized(); s, t = frame(d); c = V(c); rows = []
    for r, h in prof:
        rows.append([c + d * h + (s * cos(a) + t * sin(a)) * max(r, 1e-5) for a in [2 * pi * k / seg for k in range(seg)]])
    bm = from_grid(rows, closed_v=True); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=2e-5)
    return add(group, outward(bm), material, smooth)

def cyl(group, material, a, b, r, seg=16, bevel=.003, r2=None, smooth=40):
    a, b = V(a), V(b); L = (b - a).length; r2 = r if r2 is None else r2; e = min(bevel, L * .4, r * .5)
    p = [(0, 0), (r - e, 0), (r, e), (r2, L - e), (r2 - e, L), (0, L)] if e > 0 else [(0, 0), (r, 0), (r2, L), (0, L)]
    return lathe(group, material, p, a, b - a, seg, smooth)

def fillet(pts, rad, n=5):
    pts = [V(p) for p in pts]; out = [pts[0]]
    for i in range(1, len(pts) - 1):
        a, b, c = pts[i - 1], pts[i], pts[i + 1]; l = min(rad, (a - b).length * .48, (c - b).length * .48)
        p, q = b + (a - b).normalized() * l, b + (c - b).normalized() * l
        for k in range(n + 1): t = k / n; out.append(p * (1 - t) ** 2 + b * 2 * t * (1 - t) + q * t * t)
    return out + [pts[-1]]

def sweep(path, shape, closed=False, caps=True, up=None, scale=None):
    """Varre um contorno 2D ao longo de um caminho, sem torção."""
    path = [V(p) for p in path]; n = len(path); rows = []; prev = None
    for i, p in enumerate(path):
        d = (path[(i + 1) % n] - path[i - 1]) if closed else (path[min(i + 1, n - 1)] - path[max(i - 1, 0)])
        d.normalize()
        if up is not None: s = d.cross(V(up)).normalized()
        elif prev is None: s, _ = frame(d)
        else: s = (prev - d * prev.dot(d)).normalized()
        prev = s; t = s.cross(d); k = scale(i / max(1, n - 1)) if scale else 1
        rows.append([p + s * a * k + t * b * k for a, b in shape])
    bm = from_grid(rows, closed_u=closed, closed_v=True)
    if caps and not closed:
        bm.verts.ensure_lookup_table(); m = len(shape)
        bm.faces.new([bm.verts[j] for j in range(m)][::-1]); bm.faces.new([bm.verts[(n - 1) * m + j] for j in range(m)])
    return outward(bm)

def ring(r, n=10, ry=None): return [(r * cos(2 * pi * k / n), (ry or r) * sin(2 * pi * k / n)) for k in range(n)]
def rrect(w, h, r, n=3):
    out = []
    for cx, cy, a0 in ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90), (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)):
        for k in range(n + 1): a = math.radians(a0 + 90 * k / n); out.append((cx + r * cos(a), cy + r * sin(a)))
    return out

def tube(group, material, pts, r, n=10, bend=.08, closed=False, smooth=60, scale=None):
    return add(group, sweep(fillet(pts, bend) if bend and len(pts) > 2 else pts, ring(r, n), closed=closed, scale=scale), material, smooth)

def both(fn):
    for q in (-1, 1): fn(q)
def X(q, p): return (p[0] * q, p[1], p[2])

def catmull(pts, n):
    pts = [V(p) for p in pts]; out = []; k = len(pts) - 1
    for i in range(n + 1):
        t = i / n * k; j = min(int(t), k - 1); f = t - j
        a, b, c, d = pts[max(j - 1, 0)], pts[j], pts[j + 1], pts[min(j + 2, k)]
        out.append(.5 * ((2 * b) + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - a - 3 * c + d) * f ** 3))
    return out

def patch(low, high, nu, nv, bulge=0, side=None):
    """Superfície entre duas curvas, com barriga para fora."""
    a, b = catmull(low, nu), catmull(high, nu); mid = (a[nu // 2] + b[nu // 2]) / 2
    n = (a[-1] - a[0]).cross(b[nu // 2] - a[nu // 2]).normalized()
    if side is not None and n.dot(V(side)) < 0: n = -n
    return from_grid([[a[i].lerp(b[i], j / nv) + n * bulge * sin(pi * j / nv) * (.35 + .65 * sin(pi * i / nu)) for j in range(nv + 1)] for i in range(nu + 1)])

def cut(bm, co, no, keep=None):
    """Corta a malha por um plano, sem apagar nada."""
    fs = [f for f in bm.faces if keep is None or keep(f.calc_center_median())]
    g = set(fs)
    for f in fs: g.update(f.edges); g.update(f.verts)
    bmesh.ops.bisect_plane(bm, geom=list(g), plane_co=co, plane_no=no, dist=1e-5)

def carve(bm, planes, where=None):
    """Apaga o interior de um convexo definido por planos (ponto, normal para fora)."""
    for co, no in planes:
        cut(bm, V(co), V(no), lambda c: (where is None or where(c)) and all((c - V(p)).dot(V(n)) < 1e-4 for p, n in planes if (p, n) != (co, no)) or (where is None or where(c)))
    dead = [f for f in bm.faces if (where is None or where(f.calc_center_median())) and all((f.calc_center_median() - V(p)).dot(V(n)) < 1e-4 for p, n in planes)]
    bmesh.ops.delete(bm, geom=dead, context='FACES')

def circle_planes(c, r, n=40):
    """Cilindro ao longo de x, centro (u, y)."""
    return [((0, c[0] + r * cos(a), c[1] + r * sin(a)), (0, cos(a), sin(a))) for a in [2 * pi * k / n for k in range(n)]]

def pick(bm, test):
    """Cópia só com as faces escolhidas."""
    b = bm.copy(); bmesh.ops.delete(b, geom=[f for f in b.faces if not test(f.calc_center_median())], context='FACES'); return b

def panel(group, bm, material, thick=.012, gap=.0022, bevel=.0016, smooth=35, name='painel'):
    """Chapa com espessura: encolhe a margem, dobra a aresta para dentro e quebra o canto."""
    if not bm.faces: bm.free(); return None
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=3e-4); bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=3e-4); bm.normal_update()
    edge = [e for e in bm.edges if len(e.link_faces) == 1]; mv = {}
    for e in edge:
        f = e.link_faces[0]; d = f.calc_center_median() - (e.verts[0].co + e.verts[1].co) / 2
        t = (e.verts[1].co - e.verts[0].co).normalized(); d = (d - t * d.dot(t)); d -= f.normal * d.dot(f.normal)
        if d.length < 1e-7: continue
        for v in e.verts: mv[v] = mv.get(v, V()) + d.normalized()
    for v, d in mv.items():
        if d.length > 1e-6: v.co += d.normalized() * gap
    me = modify(mesh(bm), ('SOLIDIFY', dict(thickness=thick, offset=-1, use_rim=True, use_rim_only=True, use_even_offset=False)))
    if bevel:
        bm = bmesh.new(); bm.from_mesh(me)
        es = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(55)]
        bmesh.ops.bevel(bm, geom=es, offset=bevel, segments=1, affect='EDGES', clamp_overlap=True); me = mesh(bm)
    return add(group, me, material, smooth, name)

def skin(pts, edges, radii, levels=2):
    """Corpo orgânico por esqueleto."""
    me = bpy.data.meshes.new('s'); me.from_pydata([V(p) for p in pts], edges, []); o = bpy.data.objects.new('s', me); SC.objects.link(o)
    o.modifiers.new('k', 'SKIN'); 
    for v, r in zip(me.skin_vertices[0].data, radii): v.radius = r if isinstance(r, tuple) else (r, r)
    me.skin_vertices[0].data[0].use_root = True
    m = o.modifiers.new('b', 'SUBSURF'); m.levels = levels; m.render_levels = levels
    r = evaluated(o); bpy.data.objects.remove(o); return r

def finish():
    """Junta cada grupo num objeto com o nome do nó."""
    out = {}
    for g, obs in GROUPS.items():
        bpy.ops.object.select_all(action='DESELECT')
        for o in obs: o.select_set(True)
        bpy.context.view_layer.objects.active = obs[0]
        if len(obs) > 1: bpy.ops.object.join()
        o = bpy.context.view_layer.objects.active; o.name = g; o.data.name = g; out[g] = o
    return out
def tris(o): return sum(len(p.vertices) - 2 for p in o.data.polygons)
