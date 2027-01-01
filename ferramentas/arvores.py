"""Prepara plantas digitalizadas (Poly Haven, CC0) para o jogo: milhões de triângulos passam a uns milhares.
Uso (na pasta de trabalho, com os modelos em ph2/<nome>/):  python arvores.py <planta>
Tronco e ramos grossos são os verdadeiros, simplificados. A copa divide-se em molhos: fotografam-se uns poucos (cor com sombra própria, e relevo)
e cada molho passa a cartões no sítio onde estava. Escreve <planta>.npz, <planta>_cel<i>.png e <planta>_nor<i>.png, que vegetacao.py junta."""
import bpy, math, sys
import numpy as np
from mathutils import Matrix as M, Vector as V
from scipy.cluster.vq import kmeans2
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree

# origem, malha, altura no jogo, molhos ao perto e a meia distância, células, ramos ao perto e a meia distância
PLANT = {
    'sobreiro0': ('island_tree_01', 0, 5.7, 210, 58, 4, 30, 9),
    'sobreiro1': ('island_tree_02', 0, 5.0, 190, 52, 0, 26, 8),
    'acacia0': ('tree_small_02', 0, 4.7, 190, 52, 4, 26, 9),
    'aroeira': ('searsia_burchellii', 1, 1.7, 46, 0, 2, 0, 0),
    'espinho': ('searsia_lucida', 2, 1.5, 40, 0, 2, 0, 0),
}
NAME = sys.argv[-1]; SRC, IDX, HEIGHT, K0, K1, CELLS, B0, B1 = PLANT[NAME]
FINE = {'acacia0': 1.9, 'sobreiro0': 1.35}.get(NAME, 1)  # folha mais miúda do que a da planta fotografada
rng = np.random.default_rng(5)
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=f'ph2/{SRC}/{SRC}.gltf'); sc = bpy.context.scene
obj = [o for o in bpy.data.objects if o.type == 'MESH'][IDX]; me = obj.data
def grab(col, key, n, t): a = np.empty(len(col) * n, t); col.foreach_get(key, a); return a.reshape(-1, n) if n > 1 else a
v = grab(me.vertices, 'co', 3, np.float32); tri = grab(me.loops, 'vertex_index', 1, np.int32).reshape(-1, 3); uv = grab(me.uv_layers[0].data, 'uv', 2, np.float32).reshape(-1, 3, 2); mat = grab(me.polygons, 'material_index', 1, np.int32)
names = [m.name for m in me.materials]; leafy = np.array([('leaves' in n) or ('twigs' in n) for n in names])
v[:, :2] -= v[v[:, 2] < v[:, 2].min() + .05 * np.ptp(v[:, 2])][:, :2].mean(0); v *= HEIGHT / v[:, 2].max()
if NAME == 'acacia0':  # copa aberta e chata, como as acácias do Saara
    z = v[:, 2]; k = np.clip((z - 1.2) / 1.6, 0, 1)[:, None]; v[:, :2] *= 1 + .55 * k; top = z > 2.9; v[top, 2] = 2.9 + (z[top] - 2.9) * .68; v *= 4.6 / v[:, 2].max()

# ---------------------------------------------------------------- peças soltas: cada folha e cada ramo
_, weld = np.unique(np.round(v, 5), axis=0, return_inverse=True); w = weld.ravel()[tri]
_, lab = connected_components(coo_matrix((np.ones(2 * len(w)), (np.r_[w[:, 0], w[:, 1]], np.r_[w[:, 1], w[:, 2]])), shape=(w.max() + 1,) * 2), directed=False); lab = lab[w[:, 0]]
_, lab = np.unique(lab, return_inverse=True); nl = lab.max() + 1
cen = v[tri].mean(1); area = np.linalg.norm(np.cross(v[tri[:, 1]] - v[tri[:, 0]], v[tri[:, 2]] - v[tri[:, 0]]), axis=1) / 2
A = np.bincount(lab, area, nl); C = np.stack([np.bincount(lab, cen[:, k] * area, nl) / np.maximum(A, 1e-12) for k in range(3)], 1)
kind = np.zeros(nl, np.int32); kind[lab] = mat; leaf = leafy[kind]
lo = np.full((nl, 3), 9e9); hi = -lo; np.minimum.at(lo, lab, cen); np.maximum.at(hi, lab, cen); thick = A / (2 * np.pi * np.maximum(np.linalg.norm(hi - lo, axis=1), 1e-3))
L = C[leaf]; LA = A[leaf]; ctr = np.average(L, axis=0, weights=LA); print(NAME, 'folhas', len(L), 'copa', L.min(0).round(2), L.max(0).round(2))

# ---------------------------------------------------------------- molhos
def bunches(k, seed):
    p = rng.choice(len(L), min(len(L), 40000), replace=False, p=LA / LA.sum()); c, _ = kmeans2(L[p], k, minit='++', seed=seed, iter=18)
    _, i = cKDTree(c).query(L); n = np.bincount(i, LA, k); ok = n > n.mean() * .12; r = np.zeros(k)
    for j in np.flatnonzero(ok): r[j] = np.percentile(np.linalg.norm(L[i == j] - c[j], axis=1), 88)
    return c[ok], r[ok], n[ok]
# luz que chega a cada sítio: quanta folha há no caminho para o céu
tree = cKDTree(L[:: max(1, len(L) // 20000)]); dirs = [V((math.cos(a) * s, math.sin(a) * s, z)).normalized() for z, s, m in ((1, 0, 1), (.75, .66, 5), (.25, .97, 7)) for a in np.arange(m) * 2 * math.pi / m]
step = HEIGHT * .05
def light(p):
    n = np.zeros(len(p))
    for d in dirs:
        s = np.zeros(len(p))
        for t in range(1, 11): s += tree.query_ball_point(p + np.array(d) * step * t, step * .6, return_length=True)
        n += np.exp(-s / (len(tree.data) * .0045))
    return n / len(dirs)
def normal(p, flat=NAME == 'acacia0'):
    q = p - (ctr - [0, 0, HEIGHT * .12]); q /= np.linalg.norm(q, axis=1)[:, None]; q[:, 2] += .9 if flat else .25; return q / np.linalg.norm(q, axis=1)[:, None]
out = {}
for lod, k in enumerate((K0, K1)):
    if not k: continue
    c, r, n = bunches(k, 3 + lod); l = light(c); print('  molhos', lod, len(c), 'raio', r.mean().round(2), 'luz', l.min().round(2), l.mean().round(2), l.max().round(2)); out |= {f'c{lod}': c, f'r{lod}': r, f'l{lod}': l, f'n{lod}': normal(c)}

# ---------------------------------------------------------------- malhas auxiliares
def mesh(faces, name, mats=None):
    u, i = np.unique(tri[faces], return_inverse=True); m = bpy.data.meshes.new(name); m.from_pydata(v[u].tolist(), [], i.reshape(-1, 3).tolist()); l = m.uv_layers.new(name='UVMap'); l.data.foreach_set('uv', uv[faces].ravel())
    for q in mats or []: m.materials.append(q)
    if mats: m.polygons.foreach_set('material_index', mat[faces])
    m.polygons.foreach_set('use_smooth', [True] * len(faces)); m.update(); o = bpy.data.objects.new(name, m); sc.collection.objects.link(o); return o
def simple(o, n):
    t = len(o.data.polygons)
    if t <= n: return o.data
    d = o.modifiers.new('d', 'DECIMATE'); d.ratio = n / t; g = bpy.context.evaluated_depsgraph_get(); return bpy.data.meshes.new_from_object(o.evaluated_get(g))
def dump(m, key, cell):
    """Vértices repetidos por canto, com a UV dentro da célula da casca."""
    m.calc_loop_triangles(); t = np.array([x.loops[:] for x in m.loop_triangles]); vi = grab(m.loops, 'vertex_index', 1, np.int32); u = grab(m.uv_layers[0].data, 'uv', 2, np.float32); nn = grab(m.corner_normals, 'vector', 3, np.float32); p = grab(m.vertices, 'co', 3, np.float32)
    a = np.round(np.c_[p[vi], u, nn], 4); q, i = np.unique(a, axis=0, return_inverse=True); i = i.ravel(); out[key + '_v'], out[key + '_u'], out[key + '_n'], out[key + '_f'], out[key + '_c'] = q[:, :3], q[:, 3:5], q[:, 5:], i[t], cell; out[key + '_l'] = light(q[:, :3] + q[:, 5:] * .05)
if B0:
    trunk = [i for i, n in enumerate(names) if not leafy[i] and 'branches' not in n][0]; br = [i for i, n in enumerate(names) if 'branches' in n][0]
    big = np.flatnonzero(kind == br); big = big[np.argsort(-A[big] * thick[big])]
    for lod, (nt, nb, per) in enumerate(((2100, B0, 34), (330, B1, 9))):
        dump(simple(mesh(np.flatnonzero(mat == trunk), 't'), nt), f't{lod}', 0); s = np.flatnonzero(np.isin(lab, big[:nb])); dump(simple(mesh(s, 'b'), nb * per), f'b{lod}', 1); print('  casca', lod, len(out[f't{lod}_f']), len(out[f'b{lod}_f']))
np.savez(f'{NAME}.npz', **out)

# ---------------------------------------------------------------- fotografias dos molhos
def materials(show):
    """`show`: cor com a sombra própria do molho, ou a normal vista da câmara."""
    R = []
    for i, n in enumerate(names):
        m = bpy.data.materials.new('f'); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); N = t.nodes.new; o = N('ShaderNodeOutputMaterial')
        src = [x for x in me.materials[i].node_tree.nodes if x.type == 'TEX_IMAGE']; base = [x.image for x in src if 'diff' in x.image.name][0]
        if show == 'cor':
            b = N('ShaderNodeBsdfDiffuse'); im = N('ShaderNodeTexImage'); im.image = base; t.links.new(im.outputs[0], b.inputs[0]); s = b.outputs[0]
        else:
            g = N('ShaderNodeNewGeometry'); x = N('ShaderNodeVectorTransform'); x.vector_type = 'NORMAL'; x.convert_from = 'WORLD'; x.convert_to = 'CAMERA'; t.links.new(g.outputs['Normal'], x.inputs[0]); a = N('ShaderNodeVectorMath'); a.operation = 'MULTIPLY_ADD'; a.inputs[1].default_value = (.5, .5, -.5); a.inputs[2].default_value = (.5, .5, .5); t.links.new(x.outputs[0], a.inputs[0]); e = N('ShaderNodeEmission'); t.links.new(a.outputs[0], e.inputs[0]); s = e.outputs[0]
        if leafy[i]:
            al = N('ShaderNodeTexImage'); al.image = bpy.data.images.load(bpy.path.abspath(f'//ph2/{SRC}/textures/alpha.png') if bpy.data.filepath else f'{sys.path[0] and ""}ph2/{SRC}/textures/alpha.png', check_existing=True); al.image.colorspace_settings.name = 'Non-Color'
            g = N('ShaderNodeMath'); g.operation = 'GREATER_THAN'; g.inputs[1].default_value = .5; t.links.new(al.outputs[0], g.inputs[0]); tr = N('ShaderNodeBsdfTransparent'); mx = N('ShaderNodeMixShader'); t.links.new(g.outputs[0], mx.inputs[0]); t.links.new(tr.outputs[0], mx.inputs[1]); t.links.new(s, mx.inputs[2]); s = mx.outputs[0]
        t.links.new(s, o.inputs[0]); R.append(m)
    return R
for o in list(sc.objects): bpy.data.objects.remove(o)
W = bpy.data.worlds.new('w'); sc.world = W; W.use_nodes = True; W.node_tree.nodes['Background'].inputs[0].default_value = (1, 1, 1, 1)
sc.render.engine = 'CYCLES'; sc.cycles.use_denoising = False; sc.cycles.transparent_max_bounces = 48; sc.cycles.diffuse_bounces = 2; sc.render.film_transparent = True; sc.render.image_settings.color_mode = 'RGBA'; sc.render.resolution_x = sc.render.resolution_y = 512; sc.render.threads_mode = 'FIXED'; sc.render.threads = 1
cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); cam.data.type = 'ORTHO'; cam.data.clip_end = 100; sc.collection.objects.link(cam); sc.camera = cam
def shoot(faces, c, face, up, span, i):
    face, up = V(face).normalized(), V(up); up = (up - face * up.dot(face)).normalized(); s = up.cross(face); cam.matrix_world = M((s, up, face)).transposed().to_4x4(); cam.location = V(c) + face * 30; cam.data.ortho_scale = span
    o = mesh(faces, 'foto', materials('cor'))
    for kindof, spp, tv in (('cor', 40, 'Standard'), ('nor', 12, 'Raw')):
        if kindof == 'nor':
            for j, m in enumerate(materials('nor')): o.data.materials[j] = m
        sc.cycles.samples = spp; sc.view_settings.view_transform = tv; sc.render.filepath = f'{NAME}_{"cel" if kindof == "cor" else "nor"}{i}.png'; bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(o)
spans = []
if CELLS:
    c, r, l = out['c0'], out['r0'], out['l0']; d = cKDTree(L); q = normal(c); mass = np.array([LA[j].sum() for j in d.query_ball_point(c, r.mean())]); good = np.argsort(-(mass / mass.max() + .8 * l)); pick = []
    for j in good:
        if all(np.linalg.norm(c[j] - c[k]) > r.mean() * 2.2 for k in pick): pick.append(j)
        if len(pick) == CELLS: break
    for i, j in enumerate(pick):
        R = r.mean() * 1.12 * FINE; near = np.linalg.norm(C - c[j], axis=1) < R * np.where(leaf, 1, .9); f = np.flatnonzero(near[lab] & (leafy[mat] | (np.linalg.norm(cen - c[j], axis=1) < R))); e, up = V(q[j]).normalized(), V((0, 0, 1)); up = (up - e * up.dot(e)).normalized(); s = up.cross(e); d2 = v[tri[f]].reshape(-1, 3) - c[j]
        S = 2.04 * max(np.abs(d2 @ np.array(s)).max(), np.abs(d2 @ np.array(up)).max()); spans.append(S / FINE); shoot(f, c[j], e, (0, 0, 1), S, i)  # sem folhas cortadas na borda
if not B0:  # arbusto inteiro, visto de dois lados
    lado = []
    for i, a in enumerate((.4, 1.97)):
        s = v @ np.array([-math.sin(a), math.cos(a), 0]); m = (s.min() + s.max()) / 2; S = max(v[:, 2].max() + .04, np.ptp(s)) * 1.02; spans.append(S); lado.append(m)
        shoot(np.arange(len(tri)), (-math.sin(a) * m, math.cos(a) * m, S / 2 - .03), (math.cos(a), math.sin(a), 0), (0, 0, 1), S, CELLS + i)
    out['lado'] = np.array(lado)
out['spans'] = np.array(spans); np.savez(f'{NAME}.npz', **out); print('PRONTO', NAME, [round(float(x), 2) for x in spans])
