"""Chapa: painéis recortados num plano (a, b) e dobrados sobre uma superfície S(a, b) -> (x, u, y)."""
from base import *
from mathutils.geometry import delaunay_2d_cdt

def smooth(a, b, x):
    t = max(0, min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t)
def curve(*p):
    """Cúbica monótona pelos pontos (t, valor)."""
    p = sorted(p); n = len(p); d = [(p[i+1][1] - p[i][1]) / (p[i+1][0] - p[i][0]) for i in range(n - 1)]
    m = [d[0]] + [0 if d[i-1] * d[i] <= 0 else 2 * d[i-1] * d[i] / (d[i-1] + d[i]) for i in range(1, n - 1)] + [d[-1]]
    def f(t):
        if t <= p[0][0]: return p[0][1] + m[0] * (t - p[0][0])
        if t >= p[-1][0]: return p[-1][1] + m[-1] * (t - p[-1][0])
        i = next(k for k in range(n - 1) if t <= p[k+1][0]); h = p[i+1][0] - p[i][0]; s = (t - p[i][0]) / h
        return p[i][1]*(1+2*s)*(1-s)**2 + h*m[i]*s*(1-s)**2 + p[i+1][1]*s*s*(3-2*s) + h*m[i+1]*s*s*(s-1)
    return f
def rpoly(pts, r=.03, n=4):
    """Polígono fechado com cantos redondos; um ponto pode trazer o seu raio: (a, b, raio)."""
    out = []; k = len(pts)
    for i in range(k):
        a, b, c = (V((*pts[(i + j) % k][:2], 0)) for j in (-1, 0, 1)); q = pts[i][2] if len(pts[i]) > 2 else r
        l = min(q, (a - b).length * .45, (c - b).length * .45)
        if l < 1e-4: out.append((b.x, b.y)); continue
        p, s = b + (a - b).normalized() * l, b + (c - b).normalized() * l
        for j in range(n + 1): t = j / n; v = p*(1-t)**2 + b*2*t*(1-t) + s*t*t; out.append((v.x, v.y))
    return out
def arc(c, r, a0, a1, n=24): return [(c[0] + r*cos(math.radians(a0 + (a1-a0)*k/n)), c[1] + r*sin(math.radians(a0 + (a1-a0)*k/n)), 0) for k in range(n + 1)]
def inside(poly, x, y):
    c = False; j = len(poly) - 1
    for i in range(len(poly)):
        (a, b), (d, e) = poly[i], poly[j]
        if (b > y) != (e > y) and x < (d - a) * (y - b) / (e - b) + a: c = not c
        j = i
    return c
def near(poly, x, y):
    m = 9
    for i in range(len(poly)):
        (a, b), (c, d) = poly[i], poly[i-1]; l = (c-a)**2 + (d-b)**2; t = max(0, min(1, ((x-a)*(c-a) + (y-b)*(d-b)) / l)) if l else 0
        m = min(m, math.hypot(a + (c-a)*t - x, b + (d-b)*t - y))
    return m
def dense(poly, step):
    out = []
    for i in range(len(poly)):
        (a, b), (c, d) = poly[i], poly[(i+1) % len(poly)]; n = max(1, math.ceil(math.hypot(c-a, d-b) / step))
        out += [(a + (c-a)*k/n, b + (d-b)*k/n) for k in range(n)]
    return out
def sheet(S, outline, holes=(), step=.05, out=None):
    """Malha do contorno, com buracos, levada à superfície. `out`: direção para fora."""
    L = [dense([p[:2] for p in q], step) for q in (outline, *holes)]; pts, es = [], []
    for q in L: b = len(pts); pts += q; es += [(b + i, b + (i+1) % len(q)) for i in range(len(q))]
    xs, ys = [p[0] for p in L[0]], [p[1] for p in L[0]]; nx, ny = math.ceil((max(xs)-min(xs))/step), math.ceil((max(ys)-min(ys))/step)
    for i in range(nx + 1):
        for j in range(ny + 1):
            x, y = min(xs) + (i + .5*(j % 2)) * step, min(ys) + j * step
            if inside(L[0], x, y) and not any(inside(h, x, y) for h in L[1:]) and all(near(q, x, y) > step*.45 for q in L): pts.append((x, y))
    v, _, f, *_ = delaunay_2d_cdt([V(p) for p in pts], es, [], 0, 1e-6); bm = bmesh.new(); vs = [bm.verts.new(S(p.x, p.y)) for p in v]
    for t in f:
        x, y = sum(v[i].x for i in t)/3, sum(v[i].y for i in t)/3
        if inside(L[0], x, y) and not any(inside(h, x, y) for h in L[1:]): bm.faces.new([vs[i] for i in t])
    bmesh.ops.delete(bm, geom=[q for q in bm.verts if not q.link_faces], context='VERTS'); bm.normal_update()
    if out is not None and sum(q.normal.dot(V(out)) * q.calc_area() for q in bm.faces) < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
    return bm
def off(S, d, h=1e-3):
    """A mesma superfície afastada `d` ao longo da normal (sinal: lado de da × db)."""
    def f(a, b):
        p = V(S(a, b)); n = (V(S(a + h, b)) - p).cross(V(S(a, b + h)) - p); return p + n.normalized() * d if n.length > 1e-12 else p
    return f
def trim(group, material, S, line, shape, closed=True, smooth=50, step=.05):
    """Perfil ao longo de uma linha da superfície: borrachas, frisos, calhas."""
    q = dense(line, step) if closed else [p for a, b in zip(line, line[1:]) for p in dense([a, b], step)[:max(1, math.ceil(math.dist(a, b)/step))]] + [line[-1]]
    return add(group, sweep([S(*p[:2]) for p in q], shape, closed=closed), material, smooth)
def mirror(S): return lambda a, b: V(X(-1, S(a, b)))
class shifted:
    """Move (e estica) tudo o que for criado lá dentro."""
    def __init__(s, T): s.T = T if isinstance(T, M) else M.Translation(T)
    def __enter__(s): s.n = {k: len(v) for k, v in GROUPS.items()}
    def __exit__(s, *_):
        for k, v in GROUPS.items():
            for o in v[s.n.get(k, 0):]: o.data.transform(s.T)
