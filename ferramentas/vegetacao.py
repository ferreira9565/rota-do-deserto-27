"""Vegetação das regiões, toda original: sobreiro, acácia, tamareira, esteva e moita.
Uso (numa pasta de trabalho):  python vegetacao.py casca      prepara a casca.jpg a partir de casca0.jpg, a cor da fotografia original
                               python vegetacao.py ramos      desenha os ramos de folhas (folhas.png)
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
# células do atlas de folhas em píxeis (x, y a partir de baixo, largura, altura)
A = 1024
CELL = {'palma': (0, 0, 256, 1024), 'sobro': (256, 0, 512, 512), 'acacia': (256, 512, 512, 512), 'esteva': (768, 0, 256, 512), 'moita': (768, 512, 256, 512)}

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

def twig_sobro(m, W, H):
    # raminho denso, folha pequena e dura, clara por baixo
    for s in range(46):
        b = V((rnd(-.42, .42) * W, rnd(-.46, .25) * H, rnd(-.12, .12))); a = rnd(-.9, .9) + b.x * 1.1; d = V((math.sin(a), math.cos(a), rnd(-.15, .25))); L = rnd(.2, .34) * H
        shade = .62 + .9 * (b.z + .12) * 1.6
        stem(m, b, b + d * L, .006, .003, (.16, .11, .07))
        for i in range(10):
            t = i / 9; p = b + d * (L * t); q = 1 if i % 2 else -1; n = d.cross(V((0, 0, 1))).normalized() * q; dd = (d * rnd(.3, .9) + n + V((0, 0, rnd(-.3, .5)))).normalized()
            under = rnd() < .2; c = (.34, .37, .27) if under else (.13 + rnd(0, .05), .185 + rnd(0, .06), .065)
            leaf(m, p, dd, V((rnd(-1, 1), rnd(-1, 1), .3)).cross(dd) + V((0, 0, .2)).cross(dd), rnd(.06, .09) * H, rnd(.016, .022) * H, tuple(x * shade for x in c), 3)
def twig_moita(m, W, H):
    for s in range(20):
        b = V((rnd(-.25, .25) * W, rnd(-.5, -.1) * H, rnd(-.1, .1))); a = b.x / W * 2.4 + rnd(-.45, .45); d = V((math.sin(a) * .8, 1, rnd(-.1, .2))).normalized(); L = rnd(.3, .58) * H; shade = .66 + 1.5 * (b.z + .1)
        stem(m, b, b + d * L, .006, .002, (.2, .15, .1))
        for i in range(15):
            t = .1 + .9 * i / 14; p = b + d * (L * t); q = 1 if i % 2 else -1; n = d.cross(V((0, 0, 1))).normalized() * q; dd = (d * rnd(.6, 1.2) + n + V((0, 0, rnd(-.3, .5)))).normalized(); c = (.24 + rnd(0, .06), .27 + rnd(0, .05), .15)
            leaf(m, p, dd, V((rnd(-1, 1), rnd(-1, 1), .6)).cross(dd), rnd(.045, .075) * H, rnd(.008, .012) * H, tuple(x * shade for x in c), 3)
def twig_esteva(m, W, H):
    tips = []
    for s in range(13):
        b = V((rnd(-.16, .16) * W, -.5 * H, rnd(-.1, .1))); a = (s / 12 - .5) * 1.15 + rnd(-.1, .1); d = V((math.sin(a) * .62, math.cos(a), rnd(-.08, .12))).normalized(); L = rnd(.55, .93) * H * (1 - abs(a) * .3); shade = .62 + 1.4 * (b.z + .1)
        stem(m, b, b + d * L, .008, .003, (.24, .13, .08)); tips.append(b + d * L)
        for i in range(17):
            t = .16 + .84 * i / 16; p = b + d * (L * t)
            for q in (-1, 1):
                n = d.cross(V((0, 0, 1))).normalized() * q; dd = (d * rnd(.7, 1.3) + n * .8 + V((0, 0, rnd(-.2, .5)))).normalized(); c = (.12 + rnd(0, .05), .17 + rnd(0, .06), .07)
                leaf(m, p, dd, V((rnd(-.5, .5), rnd(-.5, .5), 1)).cross(dd), rnd(.07, .115) * H, rnd(.0065, .0095) * H, tuple(x * shade for x in c), 3, .5, .3)
    for p in R.sample(tips, 5):  # flor branca com mancha escura no pé de cada pétala
        r = .052 * H; p = p + V((0, 0, .16)); tilt = V((rnd(-.4, .4), rnd(0, .5), 1)).normalized(); x = tilt.orthogonal().normalized(); y = tilt.cross(x); a0 = rnd(0, 6)
        for k in range(5):
            pts, cols = [p], [(.55, .42, .06)]
            for j, (rr, c) in enumerate(((.24, (.24, .02, .05)), (.42, (.86, .83, .76)), (.8, (.95, .94, .9)), (1.02, (.9, .89, .85)))):
                for e in (-1, 0, 1):
                    an = a0 + k * 1.2566 + e * (.5 + .13 * (j in (1, 2))); pts.append(p + (x * math.cos(an) + y * math.sin(an)) * r * rr * (1 if e == 0 else .93) + tilt * (r * .3 * rr * rr + .002 * k)); cols.append(c if not (j == 0 and e) else (.8, .72, .62))
            f = [(0, 1, 2), (0, 2, 3)]
            for j in range(3): a = 1 + j * 3; f += [(a, a + 3, a + 4, a + 1), (a + 1, a + 4, a + 5, a + 2)]
            m.add(pts, f, cols)
        for k in range(16):
            an = rnd(0, 6.28); q = p + (x * math.cos(an) + y * math.sin(an)) * r * rnd(.02, .17) + tilt * (r * .2); stem(m, q - tilt * .004, q + tilt * .006, .004, .004, (.85, .6, .06), 4)
def twig_acacia(m, W, H):
    # folha composta minúscula, ramos cinzentos com espinhos claros
    for s in range(24):
        b = V((rnd(-.46, .46) * W, rnd(-.48, .28) * H, rnd(-.1, .1))); a = rnd(-1.2, 1.2); d = V((math.sin(a), math.cos(a) * .8, rnd(-.1, .15))).normalized(); L = rnd(.18, .38) * H; shade = .7 + 1.4 * (b.z + .1)
        stem(m, b, b + d * L, .006, .002, (.3, .25, .2))
        for i in range(9):
            p = b + d * (L * (i + .5) / 9); q = 1 if i % 2 else -1; n = d.cross(V((0, 0, 1))).normalized() * q
            if i % 2: stem(m, p, p + (n + d * .3).normalized() * .035 * H, .0022, .0006, (.75, .72, .64), 3)
            for e in range(2):
                dd = (n * rnd(.4, 1) + d * rnd(-.2, 1) + V((0, 0, rnd(-.2, .5)))).normalized(); l = rnd(.045, .07) * H; c = tuple(x * shade for x in (.19 + rnd(0, .05), .235 + rnd(0, .05), .11)); s2 = dd.cross(V((0, 0, 1))).normalized()
                for j in range(7):
                    o = p + dd * (l * (j + 1) / 7)
                    for z in (-1, 1): leaf(m, o, (s2 * z + dd * .35), dd, .017 * H, .0042 * H, c, 2, 0, 0, 1)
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
    mat = emit('e'); out = np.zeros((A, A, 4), np.float32)
    for n, fn in (('sobro', twig_sobro), ('moita', twig_moita), ('esteva', twig_esteva), ('acacia', twig_acacia), ('palma', palm_frond)):
        x, y, w, h = CELL[n]; m = Mesh(); fn(m, w / h * 1., 1.); o = m.obj(n, mat, False)
        render(f'_{n}.png', w, h, M.Translation((0, 0, 5)), 1.); a = load_png(f'_{n}.png'); a[..., :3] = np.where(a[..., 3:] > .01, a[..., :3] / np.maximum(a[..., 3:], .01) if False else a[..., :3], 0)
        out[y:y + h, x:x + w] = spread(a); bpy.data.objects.remove(o); print(n, 'cobertura', round(float((a[..., 3] > .5).mean()), 2))
    save_png('folhas.png', out)

# ---------------------------------------------------------------- plantas
def uvc(n, u, v, pad=3):
    x, y, w, h = CELL[n]; return ((x + pad + u * (w - 2 * pad)) / A, (y + pad + v * (h - 2 * pad)) / A)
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
def card(m, cell, c, up, face, w, h, nor, shade, bend=.18, seg=1):
    """Cartão de folhas, dobrado ao meio; `nor` dá a normal arredondada da copa."""
    up = up.normalized(); face = (face - up * face.dot(up)).normalized(); s = up.cross(face); pts, uv, cl, nn = [], [], [], []
    flip = rnd() < .5
    for j in range(seg + 1):
        for i in range(3):
            u, t = i / 2, j / seg; p = c + s * ((u - .5) * w) + up * ((t - .5) * h) + face * (bend * w * (abs(u - .5) * -2 + .5) - (bend * h * (t - .5) ** 2 if seg > 1 else 0))
            pts.append(p); uv.append(uvc(cell, 1 - u if flip else u, t)); nn.append(nor(p)); cl.append(shade(p))
    m.add(pts, [(j * 3 + i, j * 3 + i + 1, j * 3 + i + 4, j * 3 + i + 3) for j in range(seg) for i in range(2)], cl, nn, uv)

def sobreiro(k, casca, folha):
    """Tronco curto e torto, descortiçado em baixo (cor de ferrugem), copa larga e irregular. Cerca de 5,5 m."""
    R.seed(11 + k * 5); raw = 1.65 + .25 * k; lean = V((rnd(-.5, .5), rnd(-.5, .5), 0)); fork = lean * .7 + V((0, 0, 1.95 + .3 * k))
    bark = lambda p, i: (.50, .46, .41) if p.z > raw + .12 * math.sin(p.x * 21 + p.y * 17) else (.36 + .04 * math.sin(p.z * 9), .205, .145)
    tr = path(V((0, 0, -.35)), fork, 9, .05, V((rnd(-.18, .18), rnd(-.18, .18), 0))); rt = [.47, .33, .28, .255, .245, .24, .235, .24, .25, .22]
    lobes, limbs = [], []
    for i in range(4 + k):
        a = i * 6.283 / (4 + k) + rnd(-.35, .35); d = rnd(1.15, 1.75); e = fork + V((math.cos(a) * d, math.sin(a) * d, rnd(1.15, 1.9))); limbs.append((path(fork - V((0, 0, .1)), e, 5, .1, V((math.cos(a), math.sin(a), -.4)) * .25), e)); lobes.append((e + V((0, 0, .35)), rnd(.95, 1.3)))
    lobes.append((fork + V((0, 0, 2.35)), 1.35)); ctr = fork + V((0, 0, 1.5)); top = max(c.z + r for c, r in lobes); low = min(c.z - r * .75 for c, r in lobes)
    def nor(p):
        c, r = min(lobes, key=lambda q: (p - q[0]).length / q[1]); return ((p - c).normalized() * .6 + (p - ctr).normalized() * .6 + V((0, 0, .25))).normalized()
    def shade(p):
        c, r = min(lobes, key=lambda q: (p - q[0]).length / q[1]); k = min(1.15, max(0, (p - c).length / r)); g = (.42 + .58 * k) * (.66 + .42 * (p.z - low) / (top - low)); return (g, g, g)
    out = []
    for lod in range(2):
        R.seed(31 + k); b, f = Mesh(), Mesh(); n = (11, 6)[lod]
        s = lambda l, q: l if lod == 0 else [l[0], *l[2:-1:3], l[-1]]
        tube(b, s(tr, 0), s(rt, 0), lambda i, p: bark(p, i), n, .13, seed=k)
        for j, (l, e) in enumerate(limbs):
            rr = [.17, .14, .115, .09, .07, .045]; tube(b, s(l, 0) if lod == 0 else [l[0], l[3], l[5]], rr if lod == 0 else [.17, .1, .05], lambda i, p: (.44, .41, .37), (7, 4)[lod], .1, seed=j)
            if lod == 0:
                for q in range(4): a = l[3 + q % 2]; t = e + V((rnd(-1, 1), rnd(-1, 1), rnd(-.1, .9))) * .9; tube(b, path(a, t, 3, .07), [.06, .045, .03, .012], lambda i, p: (.36, .33, .3), 4, .05, seed=q)
        for c, r in lobes:
            N = round((58, 15)[lod] * r * r / 1.3)
            for i in range(N):
                z = 1 - 1.72 * (i + .5) / N; a = i * 2.39996 + rnd(-.3, .3); q = V((math.cos(a) * math.sqrt(1 - z * z), math.sin(a) * math.sqrt(1 - z * z), z)); p = c + V((q.x, q.y, q.z * .8)) * r * rnd(.62, 1.0)
                if p.z < low: continue
                face = (q + V((rnd(-1, 1), rnd(-1, 1), rnd(-.2, .9))) * .65).normalized(); up = V((rnd(-1, 1), rnd(-1, 1), rnd(-.2, 1))); w = rnd(.85, 1.15) * (1, 1.85)[lod]; card(f, 'sobro', p, up, face, w, w, nor, shade, .16)
        out.append((b.obj(f'sobreiro{k}_{lod}_casca', casca), f.obj(f'sobreiro{k}_{lod}_folha', folha)))
    return out

def acacia(casca, folha):
    """Copa chata em guarda-sol sobre ramos abertos. Cerca de 4,5 m."""
    out = []
    for lod in range(2):
        R.seed(5); b, f = Mesh(), Mesh(); fork = V((.1, .05, 1.1)); tr = path(V((0, 0, -.3)), fork, 5, .05); tube(b, tr if lod == 0 else tr[::5], [.24, .17, .145, .13, .125, .12] if lod == 0 else [.2, .12], lambda i, p: (.47, .41, .35), (8, 5)[lod], .12)
        ctr = V((0, 0, 2.2)); nor = lambda p: ((p - ctr).normalized() * .5 + V((0, 0, .8))).normalized(); shade = lambda p: (lambda g: (g, g, g))(.55 + .5 * max(0, min(1, (p.z - 3.1) / .9)))
        for i in range(6):
            a = i * 1.047 + rnd(-.3, .3); d = rnd(1.3, 2.1); e = V((math.cos(a) * d, math.sin(a) * d, rnd(3.0, 3.45))); l = path(fork - V((0, 0, .06)), e, 5, .08, V((-math.cos(a), -math.sin(a), 0)) * .3)
            tube(b, l if lod == 0 else l[::5], [.095, .08, .065, .05, .04, .025] if lod == 0 else [.09, .03], lambda i, p: (.42, .37, .32), (6, 3)[lod], .08, seed=i)
            if lod == 0:
                for q in range(5): an = a + rnd(-.9, .9); r2 = d + rnd(-.5, .75); tube(b, path(l[3 + q % 2], V((math.cos(an) * r2, math.sin(an) * r2, rnd(3.3, 3.8))), 2, .06), [.035, .025, .01], lambda i, p: (.38, .34, .3), 4, .05, seed=q)
        N = (150, 42)[lod]
        for i in range(N):
            r = 2.75 * math.sqrt((i + .5) / N); a = i * 2.39996 + rnd(-.2, .2); edge = (r / 2.75) ** 2; p = V((math.cos(a) * r, math.sin(a) * r, 3.72 - .45 * edge + rnd(-.3, .22) + .13 * math.sin(a * 3))); w = rnd(.8, 1.15) * (1, 1.8)[lod]
            card(f, 'acacia', p, V((rnd(-1, 1), rnd(-1, 1), rnd(-.25, .35))), V((rnd(-.55, .55), rnd(-.55, .55), 1)), w, w, nor, shade, .1)
        out.append((b.obj(f'acacia0_{lod}_casca', casca), f.obj(f'acacia0_{lod}_folha', folha)))
    return out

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
                for q in (-1, 0, 1): pt.append(p + s * (q * w * .5) + u * (abs(q) * w * .2)); uv.append(uvc('palma', .5 + q * .5, t)); cl.append(c); nn.append((nor(p) + u * .5 + s * q * .25).normalized())
                p = p + (d * math.cos(e) + V((0, 0, 1)) * math.sin(e)) * (L / seg); e -= (1.5 if not dry else .5) / seg * (.55 + .9 * t)
            f.add(pt, [(j * 3 + q, j * 3 + q + 1, j * 3 + q + 4, j * 3 + q + 3) for j in range(seg) for q in range(2)], cl, nn, uv)
        if lod == 0:  # cachos
            for i in range(5):
                a = i * 1.3 + .4; d = V((math.cos(a), math.sin(a), 0)); q = top + d * .2; tube(b, [q, q + d * .35 + V((0, 0, .02)), q + d * .5 + V((0, 0, -.35))], [.018, .016, .014], lambda i, p: (.75, .5, .16), 4, 0)
                tube(b, [q + d * .5 + V((0, 0, -.3)), q + d * .52 + V((0, 0, -.55)), q + d * .52 + V((0, 0, -.85))], [.05, .12, .03], lambda i, p: (.62, .3, .1), 6, .3)
        out.append((b.obj(f'palmeira0_{lod}_casca', casca), f.obj(f'palmeira0_{lod}_folha', folha)))
    return out

def mato(name, cell, H, rad, n, folha, seed):
    """Arbusto de cartões em leque, escuro por dentro."""
    for lod in range(3):
        R.seed(seed); f = Mesh(); ctr = V((0, 0, H * .15)); N = (n, max(7, n // 3), 3)[lod]; nor = lambda p: ((p - ctr).normalized() * .7 + V((0, 0, .5))).normalized(); shade = lambda p: (lambda g: (g, g, g))((.4 + .62 * min(1, max(0, p.z / H))) * (.75 + .25 * min(1, V((p.x, p.y)).length / rad)))
        for i in range(N):
            a = i * 2.39996; k = math.sqrt((i + .5) / N) if lod < 2 else 0; d = V((math.cos(a), math.sin(a), 0)); tilt = .75 * k; up = V((0, 0, 1)) * math.cos(tilt) + d * math.sin(tilt); h = H * (rnd(.85, 1.1) if lod < 2 else 1.02); w = h * .5 * (1.1, 1.7, 2 * rad / H * 1.1)[lod]
            c = d * (rad * .36 * k) + up * (h * .47); fa = (d + V((rnd(-1, 1), rnd(-1, 1), 0)) * .9) if lod < 2 else V((math.cos(i * 1.047), math.sin(i * 1.047), 0))
            if lod == 2: up = V((0, 0, 1)); c = V((0, 0, h * .48))
            card(f, cell, c, up, fa, w, h, nor, shade, .15 if lod < 2 else 0, 2 if lod == 0 else 1)
        f.obj(f'{name}_{lod}_folha', folha)

tris = lambda o: sum(len(p.vertices) - 2 for p in o.data.polygons)
def modelos():
    ims = [bpy.data.images.load('casca.jpg'), bpy.data.images.load('folhas.png')]; [i.scale(512, 512) for i in ims[:1]]
    casca, folha = emit('casca', ims[0]), emit('folha', ims[1], True)
    trees = {'sobreiro0': sobreiro(0, casca, folha), 'sobreiro1': sobreiro(1, casca, folha), 'acacia0': acacia(casca, folha), 'palmeira0': palmeira(casca, folha)}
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
    mato('esteva', 'esteva', 1.35, .85, 26, folha, 3); mato('moita', 'moita', 1., .9, 24, folha, 8)
    for o in sc.objects:
        if o.type == 'MESH': o.hide_render = False; print(o.name, tris(o), [round(x, 2) for x in o.dimensions])
    # para exportar: materiais comuns com a imagem na cor
    for m, img, al in ((casca, ims[0], 0), (folha, ims[1], 1), (longe, li, 1)):
        t = m.node_tree; t.nodes.clear(); b = t.nodes.new('ShaderNodeBsdfPrincipled'); o = t.nodes.new('ShaderNodeOutputMaterial'); i = t.nodes.new('ShaderNodeTexImage'); i.image = img; t.links.new(i.outputs[0], b.inputs['Base Color']); t.links.new(b.outputs[0], o.inputs[0])
        if al: t.links.new(i.outputs[1], b.inputs['Alpha'])
        b.inputs['Metallic'].default_value = 0; b.inputs['Roughness'].default_value = .8
    bpy.ops.export_scene.gltf(filepath='vegetacao.glb', export_format='GLB', export_yup=True, export_vertex_color='ACTIVE', export_all_vertex_colors=True, export_normals=True, export_tangents=False)

{'ramos': ramos, 'modelos': modelos}[sys.argv[1]]()
