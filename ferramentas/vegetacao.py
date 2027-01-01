"""Vegetação das regiões. Sobreiro, alfarrobeira, acácia, aroeira e espinheiro vêm de plantas digitalizadas (arvores.py); a tamareira é original.
Uso (numa pasta de trabalho):  python vegetacao.py casca      prepara a casca.jpg a partir de casca0.jpg, a cor da fotografia original
                               python vegetacao.py ramos      desenha a folha da tamareira (folhas.png)
                               python arvores.py <planta>     para cada planta digitalizada
                               python vegetacao.py modelos    monta as plantas, desenha as de longe (longe.png) e exporta vegetacao.glb
A casca vem de uma fotografia CC0 (Poly Haven `jolcham_oak_bark_01`). Depois: glb.mjs comprime."""
import bpy, bmesh, math, random, sys
from mathutils import Matrix as M, Vector as V
import numpy as np
if sys.argv[-1] == 'casca':  # tira o verde do musgo e nivela a luz
    from PIL import Image
    from scipy.ndimage import gaussian_filter
    a = np.asarray(Image.open('casca0.jpg').convert('RGB')).astype(float).mean(2) / 255
    a = np.clip(a / np.maximum(gaussian_filter(a, 90, mode='wrap'), .02) * .5, 0, 1)[..., None]
    Image.fromarray((np.clip(a * np.array([1.5, 1.46, 1.4]), 0, 1) * 255).astype('uint8')).resize((512, 512), 3).save('casca.jpg', quality=92)
    sys.exit()
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
sc = bpy.context.scene
R = random.Random(7)
rnd = lambda a=0., b=1.: a + (b - a) * R.random()

def emit(name, img=None, alpha=False):
    """Material sem luz: cor dos vértices, com ou sem imagem recortada."""
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; t.nodes.clear()
    out = t.nodes.new('ShaderNodeOutputMaterial'); e = t.nodes.new('ShaderNodeEmission'); at = t.nodes.new('ShaderNodeVertexColor'); at.layer_name = 'Color'
    c = at.outputs[0]
    if img:
        i = t.nodes.new('ShaderNodeTexImage'); i.image = img; x = t.nodes.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = 'MULTIPLY'; x.inputs[0].default_value = 1
        t.links.new(i.outputs[0], x.inputs[6]); t.links.new(c, x.inputs[7]); c = x.outputs[2]
    t.links.new(c, e.inputs[0])
    if alpha:
        tr = t.nodes.new('ShaderNodeBsdfTransparent'); mx = t.nodes.new('ShaderNodeMixShader'); g = t.nodes.new('ShaderNodeMath'); g.operation = 'GREATER_THAN'; g.inputs[1].default_value = .4
        t.links.new(i.outputs[1], g.inputs[0]); t.links.new(g.outputs[0], mx.inputs[0]); t.links.new(tr.outputs[0], mx.inputs[1]); t.links.new(e.outputs[0], mx.inputs[2]); t.links.new(mx.outputs[0], out.inputs[0])
    else: t.links.new(e.outputs[0], out.inputs[0])
    return m

def render(path, w, h, cam, span_y, samples=48):
    """Câmara ortográfica com fundo transparente, sem gestão de cor."""
    c = bpy.data.cameras.new('c'); c.type = 'ORTHO'; c.ortho_scale = span_y * max(1, w / h); o = bpy.data.objects.new('c', c); o.matrix_world = cam; sc.collection.objects.link(o); sc.camera = o
    c.clip_end = 200
    sc.render.engine = 'CYCLES'; sc.cycles.samples = samples; sc.cycles.use_denoising = False; sc.cycles.transparent_max_bounces = 64; sc.render.film_transparent = True; sc.view_settings.view_transform = 'Standard'
    sc.render.image_settings.color_mode = 'RGBA'; sc.render.image_settings.file_format = 'PNG'; sc.render.resolution_x = w; sc.render.resolution_y = h; sc.render.filepath = path; sc.render.threads_mode = 'FIXED'; sc.render.threads = 3
    bpy.ops.render.render(write_still=True); bpy.data.objects.remove(o)

def spread(a, it=40):
    """Estende a cor das folhas para o fundo, para não ficar orla escura nos mipmaps."""
    a = a.copy(); rgb = a[..., :3]; k = (a[..., 3] > .5).astype(np.float32); rgb *= k[..., None]
    for _ in range(it):
        s = sum(np.roll(rgb, d, x) for d in (1, -1) for x in (0, 1)); n = sum(np.roll(k, d, x) for d in (1, -1) for x in (0, 1))
        new = (k == 0) & (n > 0); rgb[new] = (s[new] / n[new][:, None]); k[new] = 1
    mean = rgb[k > 0].mean(0); rgb[k == 0] = mean; a[..., :3] = rgb; return a

def load_png(p):
    i = bpy.data.images.load(p); w, h = i.size; return np.array(i.pixels[:], np.float32).reshape(h, w, 4)
def save_png(p, a):
    i = bpy.data.images.new('s', a.shape[1], a.shape[0], alpha=True); i.pixels = a.ravel().tolist(); i.filepath_raw = p; i.file_format = 'PNG'; i.save()

class Mesh:
    """Acumula faces com cor, normal própria e coordenadas de textura."""
    def __init__(s): s.v, s.f, s.c, s.n, s.u = [], [], [], [], []
    def add(s, pts, faces, cols, nors=None, uvs=None):
        b = len(s.v); s.v += pts; s.f += [tuple(i + b for i in f) for f in faces]; s.c += cols; s.n += nors or [V((0, 0, 1))] * len(pts); s.u += uvs or [(0, 0)] * len(pts)
    def obj(s, name, mat, custom=True):
        me = bpy.data.meshes.new(name); me.from_pydata([tuple(p) for p in s.v], [], s.f); at = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT')
        at.data.foreach_set('color', [x for c in s.c for x in (*c[:3], 1)]); me.color_attributes.active_color = at
        uv = me.uv_layers.new(name='UVMap'); uv.data.foreach_set('uv', [x for l in me.loops for x in s.u[l.vertex_index]])
        me.materials.append(mat); me.validate(); me.update()
        if custom: me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); me.normals_split_custom_set_from_vertices([tuple(n.normalized()) for n in s.n])
        o = bpy.data.objects.new(name, me); sc.collection.objects.link(o); return o

def jit(c, a=.18): k = 1 + rnd(-a, a); return (c[0] * k * (1 + rnd(-.08, .08)), c[1] * k, c[2] * k * (1 + rnd(-.12, .12)))

# ---------------------------------------------------------------- ramos de folhas
def leaf(m, p, d, side, L, W, col, seg=4, fold=.25, curl=.15, rib=1.25):
    """Folha com nervura: de p na direção d, aberta para `side`."""
    d = d.normalized(); side = (side - d * side.dot(d)).normalized(); up = side.cross(d); pts, cols, f = [], [], []
    for i in range(seg + 1):
        t = i / seg; w = W * math.sin(math.pi * min(1, t * .93 + .04)) ** .8; c = p + d * (L * t) - up * (curl * L * t * t)
        pts += [c - side * w + up * (fold * w), c, c + side * w + up * (fold * w)]; cols += [jit(col, .05), tuple(x * rib for x in col), jit(col, .05)]
    for i in range(seg):
        a = i * 3; f += [(a, a + 1, a + 4, a + 3), (a + 1, a + 2, a + 5, a + 4)]
    m.add(pts, f, cols)
def stem(m, a, b, r0, r1, col, n=5):
    d = (b - a).normalized(); x = d.orthogonal().normalized(); y = d.cross(x); pts = [q + (x * math.cos(k * 2 * math.pi / n) + y * math.sin(k * 2 * math.pi / n)) * r for q, r in ((a, r0), (b, r1)) for k in range(n)]
    m.add(pts, [(k, (k + 1) % n, n + (k + 1) % n, n + k) for k in range(n)], [jit(col, .1) for _ in pts])

def palm_frond(m, W, H):
    # uma folha inteira, com os folíolos em V
    a, b = V((0, -.5 * H, 0)), V((0, .49 * H, 0))
    stem(m, a, b, .017, .003, (.42, .4, .2), 6)
    for i in range(86):
        t = .1 + .9 * i / 85; p = a.lerp(b, t); l = W * .56 * math.sin(math.pi * min(1, .16 + .8 * t)) ** .7
        for q in (-1, 1):
            d = V((q, .55 + 1.5 * t * t + rnd(-.1, .1), rnd(.05, .4))).normalized(); dry = rnd() < .05; c = (.5, .42, .24) if dry else (.215 + rnd(0, .05), .275 + rnd(0, .05), .125)
            leaf(m, p, d, V((0, 1, .5)), l * rnd(.88, 1.05), .0095 * H, jit(c, .14), 4, .5, .12, 1.15)

def ramos():
    m = Mesh(); palm_frond(m, .25, 1.); m.obj('palma', emit('e'), False); render('_palma.png', 256, 1024, M.Translation((0, 0, 5)), 1.); save_png('folhas.png', spread(load_png('_palma.png')))

# ---------------------------------------------------------------- plantas
def uvc(u, v, pad=3): return ((pad + u * (256 - 2 * pad)) / 256, (pad + v * (1024 - 2 * pad)) / 1024)
def tube(m, pts, radii, col, n=8, lump=.12, vs=.55, seed=0):
    """Tronco ou ramo: anel por ponto, irregular, com a casca enrolada."""
    N = len(pts); rings, cols, nors, uvs = [], [], [], []; r0 = random.Random(seed); ph = [r0.random() * 6.28 for _ in range(4)]; L = 0
    x = None
    for i, p in enumerate(pts):
        d = (pts[min(N - 1, i + 1)] - pts[max(0, i - 1)]).normalized()
        x = (x - d * x.dot(d)).normalized() if x else d.orthogonal().normalized(); y = d.cross(x); L += (p - pts[i - 1]).length if i else 0
        for k in range(n + 1):
            a = k * 2 * math.pi / n; q = x * math.cos(a) + y * math.sin(a); l = 1 + lump * (math.sin(a * 2 + ph[0] + i * .4) * .6 + math.sin(a * 3 + ph[1] - i * .7) * .4)
            rings.append(p + q * radii[i] * l); nors.append(q); cols.append(col(i / (N - 1), p)); uvs.append((k / n * max(1, round(radii[0] * 6.28 / vs)), L / vs * .5))
    f = [(i * (n + 1) + k, i * (n + 1) + k + 1, (i + 1) * (n + 1) + k + 1, (i + 1) * (n + 1) + k) for i in range(N - 1) for k in range(n)]
    m.add(rings, f, cols, nors, uvs)
def path(a, b, n, wob, bend=V((0, 0, 0))):
    return [a.lerp(b, i / n) + bend * math.sin(math.pi * i / n) + V((rnd(-1, 1), rnd(-1, 1), rnd(-.4, .4))) * wob * (0 < i < n) for i in range(n + 1)]
# células das fotografias de molhos, 4 por planta, numa imagem de 2048
ROW = {'sobreiro0': 0, 'sobreiro1': 0, 'acacia0': 1, 'aroeira': 2, 'espinho': 3}
def uvm(row, k, u, v, pad=3): return ((k * 512 + pad + u * (512 - 2 * pad)) / 2048, ((3 - row) * 512 + pad + v * (512 - 2 * pad)) / 2048)
def molho(m, row, k, c, up, face, w, h, nor, g, bend=.16):
    """Cartão com a fotografia de um molho, dobrado ao meio."""
    up = up.normalized(); face = (face - up * face.dot(up)).normalized(); s = up.cross(face); flip = rnd() < .5; pts, uv, cl, nn = [], [], [], []
    for j in range(2):
        for i in range(3):
            u = i / 2; d = (u - .5) * w; p = c + s * d + up * ((j - .5) * h) + face * (bend * w * (.25 - abs(u - .5))); pts.append(p); uv.append(uvm(row, k, 1 - u if flip else u, j)); q = g * (.88 + .2 * j); cl.append((q, q, q)); nn.append((nor + s * ((u - .5) * .9) + up * ((j - .5) * .6)).normalized())
    m.add(pts, [(i, i + 1, i + 4, i + 3) for i in range(2)], cl, nn, uv)
def digital(n, tronco, copa):
    """Árvore digitalizada (arvores.py): tronco e ramos simplificados, e um molho de cartões onde estava cada molho de folhas."""
    d = np.load(f'{n}.npz'); cel = np.load('sobreiro0.npz' if n == 'sobreiro1' else f'{n}.npz')['spans']; span = float(cel.mean()); t = list(('sobreiro0', 'sobreiro1', 'acacia0')).index(n); out = []
    for lod in range(2):
        R.seed(17 + t); b, f = Mesh(), Mesh()
        for part in 'tb':
            P, U, N, F, L = (d[f'{part}{lod}_{q}'] for q in 'vunfl'); cols = []
            for p, l in zip(P, L):
                g = .5 + .62 * float(l); c = (g, g, g)
                # sobreiro descortiçado: em baixo fica a cor de ferrugem
                if n == 'sobreiro0' and part == 't' and p[2] < 1.75 + .16 * math.sin(p[0] * 21 + p[1] * 17): c = (g * 1.12, g * .62, g * .42)
                cols.append(c)
            # imagem dos troncos: um quarto para cada árvore, e no quarto livre uma tira por ramo
            x0, y0 = (t % 2 * .5, .5 - t // 2 * .5); uv = [(x0 + .5 * float(u), y0 + .5 * float(w)) for u, w in U] if part == 't' else [(.5 + .125 * t + .004 + .117 * min(1, float(u) / .215), .5 * float(w)) for u, w in U]
            b.add([V(p) for p in P.tolist()], F.tolist(), cols, [V(q) for q in N.tolist()], uv)
        C, r0, l, nn = d[f'c{lod}'], d[f'r{lod}'], d[f'l{lod}'], d[f'n{lod}']; base = float(d['r0'].mean())
        for c, r, g, q in zip(C, r0, l, nn):
            q = V(q.tolist()); c = V(c.tolist()); w = span * min(1.5, max(.8, float(r) / (base if lod == 0 else r0.mean()))) * (1.04 if lod == 0 else float(r0.mean()) / base * .96); g = .34 + .74 * float(g); tilt = V((rnd(-1, 1), rnd(-1, 1), rnd(-1, 1))) * .4; up = V((rnd(-.45, .45), rnd(-.45, .45), 1)); s = up.cross(q).normalized()
            molho(f, ROW[n], R.randrange(4), c, up, q + tilt, w, w, q, g); molho(f, ROW[n], R.randrange(4), c, up, s + tilt, w, w, q, g)
            if lod == 0 and rnd() < .55: molho(f, ROW[n], R.randrange(4), c, q + tilt, V((0, 0, 1)) + tilt, w, w, q, g)
        out.append((b.obj(f'{n}_{lod}_casca', tronco), f.obj(f'{n}_{lod}_folha', copa)))
    return out
def arbusto(n, copa):
    """Arbusto digitalizado: fotografias inteiras em planos cruzados, com molhos à frente ao perto."""
    d = np.load(f'{n}.npz'); sp = d['spans']; H = float(d['c0'][:, 2].max()) + .15
    for lod in range(3):
        R.seed(23); f = Mesh()
        for i, a in enumerate([(.4, 1.97, 1.1, 2.7), (.4, 1.97, 1.2), (.4, 1.97)][lod]):
            k = i % 2; S = float(sp[2 + k]); fa = V((math.cos(a), math.sin(a), 0)); s = V((-fa.y, fa.x, 0)); m = float(d['lado'][k]); pts = [s * (m + (u - .5) * S) + V((0, 0, w * S - .03)) for w in (0, 1) for u in (0, 1)]
            f.add(pts, [(0, 1, 3, 2)], [(.55,) * 3] * 2 + [(1.02,) * 3] * 2, [(s * ((u - .5) * 1.1) + fa * .15 + V((0, 0, .45 + w * .5))).normalized() for w in (0, 1) for u in (0, 1)], [uvm(ROW[n], 2 + k, u, w) for w in (0, 1) for u in (0, 1)])
        if lod < 2:
            o = sorted(range(len(d['c0'])), key=lambda i: -d['l0'][i])[:(len(d['c0']), 14)[lod]]
            for i in o:
                c, q = V(d['c0'][i].tolist()), V(d['n0'][i].tolist()); w = float(sp[0]) * min(1.5, max(.8, float(d['r0'][i] / d['r0'].mean()))) * (1.05, 1.7)[lod]; g = .36 + .74 * float(d['l0'][i]); up = V((rnd(-.5, .5), rnd(-.5, .5), 1)); molho(f, ROW[n], R.randrange(2), c, up, q + V((rnd(-1, 1), rnd(-1, 1), 0)) * .4, w, w, q, g)
                if lod == 0: molho(f, ROW[n], R.randrange(2), c, up, up.cross(q), w, w, q, g)
        f.obj(f'{n}_{lod}_folha', copa)

def palmeira(casca, folha):
    """Tamareira de 7 m, com cicatrizes no tronco e saia de folhas secas."""
    out = []
    for lod in range(2):
        R.seed(9); b, f = Mesh(), Mesh(); H = 5.6; axis = lambda z: V((.35 * math.sin(z / H * 1.3) * z / H, .12 * math.sin(z / H * 2.2), z)); rows = (38, 3)[lod]; pts, rad = [], []
        for i in range(rows):
            z = -.3 + (H + .3) * i / (rows - 1); base = .2 + .12 * max(0, 1 - (z + .3) / 1.1) ** 2 + .05 * max(0, (z - H + .9) / .9); pts.append(axis(z)); rad.append(base * (1.13 if i % 2 and lod == 0 else 1))
        tube(b, pts, rad, lambda i, p: (.55, .45, .34) if round(i * (rows - 1)) % 2 else (.36, .28, .2), (10, 6)[lod], .05)
        top = axis(H); nor = lambda p: ((p - top).normalized() * .55 + V((0, 0, .6))).normalized(); N = (38, 15)[lod]
        for i in range(N + (12, 5)[lod]):
            dry = i >= N; k = (i + .5) / N if not dry else 1; a = i * 2.39996; el = math.radians(80 - 92 * k ** .9) if not dry else math.radians(rnd(-62, -40)); L = rnd(2.5, 2.95) if not dry else rnd(1.5, 2.1); w = L * .3 * (1, 1.5)[lod]; seg = (6, 3)[lod]
            d = V((math.cos(a), math.sin(a), 0)); s = V((-d.y, d.x, 0)); p = top + d * .1 + V((0, 0, rnd(-.12, .15))); pt, uv, cl, nn = [], [], [], []; e = el
            for j in range(seg + 1):
                t = j / seg; g = (.55 + .5 * t) * (1 if not dry else .8); c = (g, g, g) if not dry else (1.9 * g, 1.25 * g, .95 * g); u = V((0, 0, 1)) * math.cos(e) - d * math.sin(e)
                for q in (-1, 0, 1): pt.append(p + s * (q * w * .5) + u * (abs(q) * w * .2)); uv.append(uvc(.5 + q * .5, t)); cl.append(c); nn.append((nor(p) + u * .5 + s * q * .25).normalized())
                p = p + (d * math.cos(e) + V((0, 0, 1)) * math.sin(e)) * (L / seg); e -= (1.5 if not dry else .5) / seg * (.55 + .9 * t)
            f.add(pt, [(j * 3 + q, j * 3 + q + 1, j * 3 + q + 4, j * 3 + q + 3) for j in range(seg) for q in range(2)], cl, nn, uv)
        if lod == 0:  # cachos
            for i in range(5):
                a = i * 1.3 + .4; d = V((math.cos(a), math.sin(a), 0)); q = top + d * .2; tube(b, [q, q + d * .35 + V((0, 0, .02)), q + d * .5 + V((0, 0, -.35))], [.018, .016, .014], lambda i, p: (.75, .5, .16), 4, 0)
                tube(b, [q + d * .5 + V((0, 0, -.3)), q + d * .52 + V((0, 0, -.55)), q + d * .52 + V((0, 0, -.85))], [.05, .12, .03], lambda i, p: (.62, .3, .1), 6, .3)
        out.append((b.obj(f'palmeira0_{lod}_casca', casca), f.obj(f'palmeira0_{lod}_folha', folha)))
    return out


tris = lambda o: sum(len(p.vertices) - 2 for p in o.data.polygons)
def modelos():
    # imagens: molhos e relevo (2048), troncos (2048), e a folha da palma (256 x 1024)
    quads = np.zeros((2048, 2048, 4), np.float32); rel = np.ones((2048, 2048, 4), np.float32) * np.array([.5, .5, 1, 1], np.float32)
    for n, row in ROW.items():
        for k in range(4):
            if n == 'sobreiro1': continue
            a, q = load_png(f'{n}_cel{k}.png'), load_png(f'{n}_nor{k}.png'); y, x = (3 - row) * 512, k * 512
            if n == 'acacia0': lum = a[..., :3] @ np.array([.3, .6, .1], np.float32); a[..., :3] = a[..., :3] * .35 + lum[..., None] * np.array([1.12, 1.02, .68], np.float32) * .72  # folha acinzentada do Saara
            quads[y:y + 512, x:x + 512] = spread(a); e = q[..., 3:] > .5; rel[y:y + 512, x:x + 512, :3] = np.where(e, q[..., :3], rel[y:y + 512, x:x + 512, :3])
    tr = np.zeros((2048, 2048, 4), np.float32); tr[..., 3] = 1
    for t, (o, a, c) in enumerate((('island_tree_01', '', 'branches'), ('island_tree_02', '', 'branches'), ('tree_small_02', '', 'branch'))):
        im = load_png(f'ph2/{o}/textures/{o}_diff_1k.jpg'); y, x = (1024 - t // 2 * 1024), t % 2 * 1024; tr[y:y + 1024, x:x + 1024, :3] = im[..., :3]; im = load_png(f'ph2/{o}/textures/{o}_{c}_diff_1k.jpg')
        idx = np.linspace(0, 219, 256).astype(int); tr[:1024, 1024 + t * 256:1280 + t * 256, :3] = im[:, idx, :3]
    for p, a in (('copas.png', quads), ('relevo.png', rel), ('troncos.png', tr)): save_png(p, a)
    ims = [bpy.data.images.load(p) for p in ('casca.jpg', 'folhas.png', 'copas.png', 'troncos.png', 'relevo.png')]; ims[0].scale(512, 512); ims[4].scale(1024, 1024); ims[4].colorspace_settings.name = 'Non-Color'
    casca, folha, copa, tronco = emit('casca', ims[0]), emit('folha', ims[1], True), emit('copa', ims[2], True), emit('casca_tronco', ims[3])
    trees = {**{n: digital(n, tronco, copa) for n in ('sobreiro0', 'sobreiro1', 'acacia0')}, 'palmeira0': palmeira(casca, folha)}
    # de longe: fotografia da própria árvore em planos cruzados, com a normal de uma cúpula
    every = [o for t in trees.values() for p in t for o in p]; atlas = np.zeros((1024, 1024, 4), np.float32); planes = []
    for i, (n, t) in enumerate(trees.items()):
        for o in every: o.hide_render = o not in t[0]
        P = [v.co for o in t[0] for v in o.data.vertices]; h = max(p.z for p in P); r = max(max(abs(p.x), abs(p.y)) for p in P); s = max(h, 2 * r) * 1.02; x0, y0 = i % 2 * 512, i // 2 * 512
        render('_l.png', 512, 512, M.Translation((0, 0, s / 2 - .02)) @ M.Translation((0, -30, 0)) @ M.Rotation(math.pi / 2, 4, 'X'), s, 32); atlas[y0:y0 + 512, x0:x0 + 512] = spread(load_png('_l.png'), 60); planes.append((n, s, h, x0, y0))
    save_png('longe.png', atlas); li = bpy.data.images.load('longe.png'); longe = emit('longe', li, True)
    for n, s, h, x0, y0 in planes:
        m = Mesh()
        for a in (0.3, 0.3 + math.pi / 2):
            d = V((math.cos(a), math.sin(a), 0)); pts = [d * (q * s / 2) + V((0, 0, z * s - .02)) for z in (0, 1) for q in (-1, 1)]; uv = [((x0 + 4 + u * 504) / 1024, (y0 + 4 + v * 504) / 1024) for v in (0, 1) for u in (0, 1)]
            m.add(pts, [(0, 1, 3, 2)], [(1, 1, 1)] * 4, [(d * q * .6 + V((0, 0, .35 + z * .5))).normalized() for z in (0, 1) for q in (-1, 1)], uv)
        m.obj(f'{n}_2_longe', longe)
    arbusto('aroeira', copa); arbusto('espinho', copa)
    for o in sc.objects:
        if o.type == 'MESH': o.hide_render = False; print(o.name, tris(o), [round(x, 2) for x in o.dimensions])
    # para exportar: materiais comuns com a imagem na cor
    for m, img, al in ((casca, ims[0], 0), (folha, ims[1], 1), (copa, ims[2], 1), (tronco, ims[3], 0), (longe, li, 1)):
        t = m.node_tree; t.nodes.clear(); b = t.nodes.new('ShaderNodeBsdfPrincipled'); o = t.nodes.new('ShaderNodeOutputMaterial'); i = t.nodes.new('ShaderNodeTexImage'); i.image = img; t.links.new(i.outputs[0], b.inputs['Base Color']); t.links.new(b.outputs[0], o.inputs[0])
        if al: t.links.new(i.outputs[1], b.inputs['Alpha'])
        if m is copa: q = t.nodes.new('ShaderNodeTexImage'); q.image = ims[4]; w = t.nodes.new('ShaderNodeNormalMap'); t.links.new(q.outputs[0], w.inputs[1]); t.links.new(w.outputs[0], b.inputs['Normal'])
        b.inputs['Metallic'].default_value = 0; b.inputs['Roughness'].default_value = .8
    bpy.ops.export_scene.gltf(filepath='vegetacao.glb', export_format='GLB', export_yup=True, export_vertex_color='ACTIVE', export_all_vertex_colors=True, export_normals=True, export_tangents=False)

{'ramos': ramos, 'modelos': modelos}[sys.argv[1]]()
