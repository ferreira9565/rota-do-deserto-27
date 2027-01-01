"""Alísio Lebre: ligeiro de dois lugares com cabina aberta, gaiola por fora e variador. python ssv.py saida.glb [cena.blend]"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from base import *
from chapa import *
random.seed(33)
WB, TR, R, W = 1.2, .82, .39, .25
F, B = 1.24, -1.16
AY = .03
PAINT, CARB, PLAST, RUB, ALU, STEEL, GLASS = 'pintura', 'carbono', 'plastico', 'borracha', 'aluminio', 'aco', 'vidro'
RIM, BLOCKS = (7, .030, .140, .016), 28; CAB = dict(x=.30, mover=(.04, -.145), gaiola=False, casca=False); IN = 'interior'
at = lambda S, q: S if q > 0 else mirror(S)
def T(*p, r=.0215, g='tejadilho', m=PLAST, b=.08, n=12): tube(g, m, list(p), r, n, b)

# ---------------------------------------------------------------- nariz facetado, com guarda-lamas de uma peça
_bw = curve((.50,.560),(.9,.520),(1.3,.430),(1.62,.330)); _by = curve((.46,.690),(.8,.655),(1.2,.560),(1.5,.440),(1.66,.345))
def BO(k, u): a = abs(k); return V((k*_bw(u), u, _by(u) + .034*smooth(.62,.52,a) - .020*smooth(.20,.10,a)*smooth(.55,.75,u) - .03*smooth(.9,1,a)))
hood = rpoly([(-.86,.58),(-.80,1.42),(.80,1.42),(.86,.58)], .06, 4)
panel('capot', sheet(BO, hood, [rpoly([(q*.30,.72),(q*.30,.96),(q*.66,.90),(q*.66,.72)][::q], .03, 3) for q in (-1,1)], .05, (0,0,1)), PAINT)
panel('corpo', sheet(BO, [(-1,.46),(-1,1.66),(1,1.66),(1,.46)], [hood], .05, (0,0,1)), PAINT, gap=0)
for q in (-1,1):
    for k in range(5): p = BO(q*.48, .745 + .042*k); box('capot', CARB, p + V((0,0,-.004)), (.185 - .010*k,.030,.005), .0015, (.5,0,0))
    for u in (.64,1.34): p = BO(q*.72,u); cyl('capot', ALU, p, p + V((0,0,.004)), .012, 12, .001)
# cara: olhos rasgados em bumerangue, grelha em favo e queixo
def FA(x, y): a = abs(x); return V((x, 1.715 - .36*(a/.50)**2 - .35*max(0, y-.20) - .12*max(0, .08-y), y))
mouth = rpoly([(-.24,.055),(-.285,.215),(.285,.215),(.24,.055)], .025, 3); eye = lambda q: rpoly([(q*.18,.255),(q*.20,.312),(q*.47,.345),(q*.475,.235),(q*.42,.180),(q*.40,.262)][::q], .012, 3)
panel('frente', sheet(FA, rpoly([(-.44,.0),(-.505,.12),(-.505,.345),(-.30,.365),(.30,.365),(.505,.345),(.505,.12),(.44,.0)], .02, 3), [mouth, eye(1), eye(-1)], .035, (0,1,.2)), PAINT)
add('frente', sheet(off(FA, .05), [(-.32,.03),(-.32,.24),(.32,.24),(.32,.03)], step=.1, out=(0,1,0)), 'painel')
for i in range(9):
    for j in range(5):
        x, y = -.24 + .06*i + .03*(j % 2), .072 + .033*j
        if inside(mouth, x, y): add('frente', sweep([FA(x + .021*cos(a), y + .021*sin(a)) + V((0,-.014,0)) for a in [pi/6 + pi*k/3 for k in range(6)]], rrect(.006,.016,.002,1), closed=True), PLAST, 30)
for q in (-1,1):
    add('frente', sheet(off(FA, .020), eye(q), step=.05, out=(0,1,0)), PLAST)
    for k in range(3): x = .245 + .075*k; c = FA(q*x, .288 + .010*k) + V((0,-.012,0)); d = V((q*.35,1,.05)); lathe('frente', ALU, [(.022,-.006),(.027,.012),(.024,.014),(.020,.002)], c, d, 6, 20); lathe('frente', 'farol', [(0,.008),(.014,.006),(.021,.002)], c, d, 6, 20)
    add('frente', sweep([FA(q*x, y) + V((0,-.004,0)) for x, y in ((.462,.335),(.462,.245),(.425,.200))], rrect(.012,.010,.003,1)), 'farol', 50)
    add('frente', sweep([(q*.17 + .030*cos(a), 1.765, .01 + .030*sin(a)) for a in [2*pi*k/18 for k in range(18)]], rrect(.015,.012,.004), closed=True), 'laranja', 60)
T((-.36,1.45,-.02),(-.34,1.735,.045),(.34,1.735,.045),(.36,1.45,-.02), g='frente'); T((-.24,1.73,.05),(-.21,1.755,.235),(.21,1.755,.235),(.24,1.73,.05), g='frente', r=.018)
panel('frente', outward(from_grid([[(x*w, u, y) for x in (-1,-.5,0,.5,1)] for u, y, w in ((1.72,.02,.28),(1.68,-.06,.30),(1.3,-.11,.33),(.75,-.12,.46))])), ALU, thick=.008, gap=0)
# guarda-lamas: capa facetada sobre cada roda
def wing(q, c, front):
    A0, A1 = (18, 142) if front else (34, 168); g = ('gl_f' if front else 'gl_t') + ('e' if q < 0 else 'd')
    def FS(x, t):
        a = math.radians(A0 + (A1-A0)*t); r = .470 + .055*smooth(0,.10,t)*smooth(1,.9,t) + .030*smooth(.30,.42,x)*smooth(.95,.80,x); r -= .060*smooth(.86,1,x)**2
        return V((q*(.52 + .47*x + .05*smooth(.2,.0,x)*0), c + r*cos(a), AY + r*sin(a) + .02*(1-x)))
    panel(g, sheet(FS, rpoly([(0,.03),(.15,0),(.92,.04),(1,.14),(1,.86),(.92,.97),(.15,1),(0,.97)], .02, 3), step=.05, out=(0,0,1)), PAINT if front else PAINT, thick=.008, gap=0)
    add(g, sweep([FS(.992, .14 + .72*k/24) + V((0,0,-.008)) for k in range(25)], rrect(.016,.030,.006,2)), PLAST, 50)
    for t in (.3,.7): p = FS(.2,t) + V((0,0,-.014)); T(p, (q*.50, c + (p.y-c)*.7, p.z - .08), (q*.40, c + (p.y-c)*.6, p.z - .16), g=g, r=.012, b=.04, n=8); cyl(g, ALU, FS(.2,t) + V((0,0,-.003)), FS(.2,t) + V((0,0,.005)), .011, 10, .001)
    u, y = (c - .46, .16) if front else (c - .47, .12); bm = bmesh.new(); bmesh.ops.create_grid(bm, x_segments=6, y_segments=6, size=.5); bm.transform(M.Translation((q*.80,u,y-.12)) @ M.Rotation(pi/2, 4, 'X') @ M.Diagonal((.27,.32,1,1)))
    for v in bm.verts: v.co.y -= .05*((y + .04 - v.co.z)/.32)**2 + .005*sin(v.co.x*40)
    add('corpo', modify(mesh(bm), ('SOLIDIFY', dict(thickness=.006))), RUB, 40)
for q in (-1,1): wing(q, F, True); wing(q, B, False)

# ---------------------------------------------------------------- flancos: soleira, meia porta com rede, caixa de trás
def SI(u, y): return V((.655 + .030*smooth(-.02,.20,y) - .030*smooth(.36,.60,y) - .12*smooth(.45,.95,u) - .03*smooth(-.5,-1.2,u), u, y))
for q, n in ((-1,'e'),(1,'d')):
    S = at(SI,q); o = (q,0,.2)
    door = rpoly([(.58,-.02),(.60,.50),(.10,.44),(-.34,.52),(-.46,.52),(-.46,.10),(-.34,-.02)], .05, 5); win = rpoly([(.44,.28),(.46,.40),(.08,.345),(-.30,.42),(-.36,.28)], .03, 4)
    panel('porta_' + n, sheet(S, door, [win], .05, o), PAINT); add('porta_' + n, sheet(off(S, -.012*q), win, step=.08, out=o), CARB, 50)
    add('porta_' + n, sweep([S(u, y) + V((q*.008,0,0)) for u, y in ((.57,.10),(.25,.20),(-.40,.13))], rrect(.014,.045,.005,1), up=(0,0,1)), PLAST, 40)
    panel('corpo', sheet(S, [(.60,-.08),(.90,-.02),(.88,.62),(.52,.685),(.59,.50),(.58,-.025),(-.34,-.025),(-.47,.10),(-.47,.53),(-.47,.60),(-.62,.60),(-.62,-.08)], step=.05, out=o), PAINT, gap=.001)
    box('porta_' + n, PLAST, S(-.36,.46) + V((q*.006,0,0)), (.018,.10,.035), .008)
    # rede da janela: tiras cruzadas, com moldura
    A = [V((q*.640,.44,.53)), V((q*.640,-.40,.56)), V((q*.560,-.42,1.02)), V((q*.560,-.02,1.03))]
    W4 = lambda a, b: A[0].lerp(A[1], a).lerp(A[3].lerp(A[2], a), b)
    add('porta_' + n, sweep([*A, A[0]][:-1], rrect(.016,.012,.004,1), closed=True), 'cinto', 50)
    for k in range(1,7): add('porta_' + n, sweep([W4(k/7,0), W4(k/7,1)], rrect(.018,.002,.0005,1)), PLAST, 30)
    for k in range(1,5): add('porta_' + n, sweep([W4(0,k/5) + V((q*.002,0,0)), W4(1,k/5) + V((q*.002,0,0))], rrect(.018,.002,.0005,1)), PLAST, 30)
    T((q*.60,.56,-.09),(q*.715,.42,-.09),(q*.72,-.35,-.09),(q*.62,-.60,-.08), g='corpo'); 
    for u in (.3,-.2): T((q*.5,u,-.08),(q*.70,u,-.09), g='corpo', r=.014, b=0)
    # espelho
    c = V((q*.72,.36,.80)); bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.scale(bm, vec=(.17,.08,.115), verts=bm.verts)
    for v in bm.verts:
        if v.co.y > 0: v.co.x *= .7; v.co.z *= .65
    me = modify(mesh(bm), ('BEVEL', dict(width=.02, segments=3, limit_method='NONE'))); me.transform(M.Translation(c)); add('porta_' + n, me, PLAST, 50); T((q*.60,.40,.78),(q*.68,.375,.79), g='porta_' + n, r=.011, b=0)
    n_ = (V((-.30,-.08,1.06)) - c).normalized() + V((0,-1,.02)); n_.normalize(); s_ = n_.cross(V((0,0,1))).normalized(); t_ = s_.cross(n_)
    bm = bmesh.new(); bm.faces.new([bm.verts.new(c + s_*x + t_*y + V((0,-1,0))*.045) for x, y in rrect(.145,.092,.022,4)]); bm.normal_update()
    if next(iter(bm.faces)).normal.dot(n_) < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
    add('porta_' + n, bm, 'espelho', 40)

# ---------------------------------------------------------------- gaiola por fora, tejadilho de chapa, barra de luzes
for q in (-1,1):
    T((q*.585,.60,.62),(q*.585,.54,.70),(q*.535,.12,1.205),(q*.535,-.46,1.235),(q*.545,-.62,1.10),(q*.56,-1.30,.60),(q*.50,-1.42,.50), r=.024)
    T((q*.60,-.50,-.05),(q*.61,-.50,.55),(q*.535,-.47,1.235), r=.024); T((q*.61,-.50,.70),(q*.55,-1.05,.775), r=.018, b=0); T((q*.585,.58,.64),(q*.60,.56,-.05), r=.020, b=0)
for p, r in ((((-.535,.12,1.205),(.535,.12,1.205)),.022),(((-.535,-.46,1.235),(.535,-.46,1.235)),.024),(((-.60,-.50,.60),(.60,-.50,.60)),.020),(((-.535,-.46,1.235),(.60,-.50,.10)),.018),(((.535,-.46,1.235),(-.60,-.50,.10)),.018),(((-.55,-1.20,.67),(.55,-1.20,.67)),.018),(((-.585,.57,.665),(.585,.57,.665)),.018)): T(*p, r=r, b=0)
def RO(x, u): return V((x, u, 1.236 + .030*smooth(.1,-.46,u) + .020*(1-(x/.52)**2) + .012*sum(smooth(.05,.03,abs(abs(x)-c)) for c in (.18,.38))*smooth(.13,.05,u)*smooth(-.46,-.38,u)))
panel('tejadilho', sheet(RO, rpoly([(-.52,.16),(-.535,-.50),(.535,-.50),(.52,.16)], .04, 4), step=.05, out=(0,0,1)), PAINT, thick=.010, gap=0)
for q in (-1,1): cyl('tejadilho', PLAST, (q*.44,.14,1.21), (q*.44,.19,1.275), .012, 8)
box('tejadilho', PLAST, (0,.20,1.292), (1.00,.055,.062), .012); box('tejadilho', ALU, (0,.225,1.292), (.975,.012,.044), .004)
for k in range(18): lathe('tejadilho', 'farol', [(0,.003),(.012,.002),(.019,-.002)], (-.4675 + .055*k,.234,1.292), (0,1,0), 12)
for k in range(24): box('tejadilho', PLAST, (-.48 + .0417*k,.170,1.292), (.005,.02,.052), .0015)
for x, h in ((.40,.60),): cyl('tejadilho', RUB, (x,-.44,1.25), (x,-.44,1.29), .015, 12, .004, .007); cyl('tejadilho', PLAST, (x,-.44,1.28), (x,-.50,1.28+h), .0022, 6, 0)
# meia pala transparente e espelho central
ws = patch([(-.56,.60,.665),(0,.66,.70),(.56,.60,.665)], [(-.565,.50,.77),(0,.56,.81),(.565,.50,.77)], 20, 4, .008, (0,1,.3)); add('vidro_f', outward(ws), GLASS, 180)
box('tejadilho', PLAST, (0,.10,1.145), (.30,.02,.055), .01); box('tejadilho', 'espelho', (0,.088,1.145), (.28,.003,.042), .001)

# ---------------------------------------------------------------- traseira: caixa de carga com suplente, tampa, motor e escape
def BE(k, u): return V((k*.52, u, .565 + .05*abs(k)**6))
panel('traseira', sheet(BE, [(-1,-.60),(1,-.60),(1,-1.44),(-1,-1.44)], step=.1, out=(0,0,1)), PLAST, thick=.012, gap=0)
for q in (-1,1):
    S = lambda u, y, q=q: V((q*(.545 - .02*smooth(.5,.72,y)), u, y))
    panel('traseira', sheet(S, rpoly([(-.62,.50),(-.62,.68),(-.90,.70),(-1.44,.64),(-1.46,.50)], .03, 4), step=.07, out=(q,0,0)), PAINT, gap=.001)
TG = lambda x, y: V((x, -1.455 - .05*(y-.45) - .02*(1-(x/.5)**2), y))
panel('traseira', sheet(TG, rpoly([(-.52,.36),(-.53,.64),(.53,.64),(.52,.36)], .03, 4), [rpoly([(-.24,.42),(-.24,.54),(.24,.54),(.24,.42)], .02, 3)], .05, (0,-1,0)), PAINT); add('traseira', sheet(off(TG, -.02), [(-.26,.40),(-.26,.56),(.26,.56),(.26,.40)], step=.1, out=(0,-1,0)), 'painel')
for k in range(4): box('traseira', PLAST, (0,-1.47,.437 + .029*k), (.47,.02,.006), .002, (.5,0,0))
for q in (-1,1):
    add('traseira', sheet(off(TG, .006), rpoly([(q*.30,.42),(q*.29,.56),(q*.50,.60),(q*.50,.52),(q*.40,.49),(q*.40,.42)][::q], .012, 3), step=.05, out=(0,-1,0)), PLAST); add('traseira', sweep([TG(q*x, y) + V((0,-.014,0)) for x, y in ((.475,.570),(.335,.535),(.345,.44))], rrect(.020,.014,.004,1)), 'luz_travao', 50); box('traseira', 'laranja', TG(q*.455,.545) + V((0,-.010,-.012)), (.06,.012,.016), .003)
    T((q*.40,-.62,-.05),(q*.38,-1.30,-.02),(q*.36,-1.50,.16),(q*.40,-1.44,.50), g='traseira', r=.019)
T((-.37,-1.50,.14),(.37,-1.50,.14), g='traseira', r=.021, b=0); T((-.38,-1.32,-.01),(.38,-1.32,-.01), g='traseira', r=.018, b=0)
SPARES = [((0,-1.03,.755), .92, True)]
T((-.48,-1.03,.58),(-.42,-1.03,.90),(.42,-1.03,.90),(.48,-1.03,.58), g='traseira', r=.010, m='laranja')
box('corpo', STEEL, (0,-.86,.20), (.42,.36,.36), .05); box('corpo', ALU, (0,-.86,.40), (.32,.34,.08), .03)
lathe('corpo', PLAST, [(0,-.05),(.15,-.05),(.17,-.03),(.17,.03),(.15,.05),(0,.055)], (-.30,-.72,.16), (1,0,0), 30); lathe('corpo', PLAST, [(0,-.05),(.13,-.05),(.15,-.03),(.15,.03),(.13,.05),(0,.055)], (-.30,-1.00,.18), (1,0,0), 30)
tube('corpo', STEEL, [(.22,-.90,.34),(.36,-1.05,.36),(.30,-1.25,.30),(.18,-1.34,.28)], .027, 14, .08); lathe('traseira', STEEL, [(0,-.20),(.07,-.19),(.082,-.15),(.082,.15),(.07,.19),(0,.20)], (0,-1.38,.28), (1,0,0), 24); cyl('traseira', STEEL, (.10,-1.40,.27), (.10,-1.56,.26), .026, 16)
# ---------------------------------------------------------------- por baixo e habitáculo
box('corpo', PLAST, (0,0,-.085), (1.10,1.7,.03), .01); cyl('corpo', STEEL, (0,1.15,.0), (0,-.7,.0), .024, 12)
for u in (F, B): lathe('corpo', ALU, [(0,-.11),(.045,-.11),(.08,-.05),(.10,0),(.08,.05),(.045,.11),(0,.11)], (0,u,.0), (1,0,0), 18); box('corpo', ALU, (0,u*.95,.0), (.11,.18,.12), .03)
for q in (-1,1):
    for c in (F,B):
        for du in (-.18,.18): T((q*.36,c+du,.46),(q*.32,c+du*.8,.10),(q*.22,c+du*.6,-.07), g='corpo', r=.016)
        T((q*.36,c-.18,.46),(q*.38,c,.54),(q*.36,c+.18,.46), g='corpo', r=.016)
    T((q*.36,1.42,.30),(q*.40,.95,.46),(q*.52,.58,.50), g='corpo', r=.018); T((q*.30,1.55,-.02),(q*.36,.9,-.06),(q*.55,.56,-.06), g='corpo', r=.018)
box('corpo', 'painel', (0,1.06,.22), (.56,.66,.34), .04); box(IN, 'painel', (0,.0,-.055), (1.14,1.25,.02), .004); box(IN, 'painel', (0,.66,.28), (1.04,.02,.64), .004); box(IN, 'painel', (0,.0,.06), (.22,1.1,.20), .03); box(IN, PLAST, (0,-.56,.30), (1.06,.02,.62), .006)
for q in (-1,1): add(IN, sheet(off(at(SI,q), -.022*q), [(.56,-.01),(.58,.47),(.10,.41),(-.44,.49),(-.44,.0)], step=.14, out=(-q,0,0)), CARB, 60); T((q*.57,-.36,.80),(q*.60,.20,.62), g='corpo', r=.016, b=0)
lathe(IN, 'vermelho', [(0,-.17),(.045,-.165),(.055,-.13),(.055,.13),(.045,.165),(.02,.175),(0,.2)], (0,-.43,.72), (1,0,0), 18)

def decalques():
    for q, s in ((-1,'e'),(1,'d')):
        D = (-q,0,0); decal(['traseira'], 'rota27', (q,-1.05,.60), (.40,.08), D); decal(['porta_' + s], 'marca', (q,.10,.12), (.34,.10), D); decal(['gl_f' + s], 'duna', (q*1.3,1.22,.9), (.26,.08), (-q*.6,0,-.9)); decal(['gl_t' + s], 'xistral', (q*1.3,-1.22,.9), (.26,.08), (-q*.6,0,-.9))
        box('traseira', 'branco', (q*.553,-1.05,.80), (.004,.34,.25), .001); decal(['traseira'], 'numero', (q,-1.05,.80), (.33,.24), D)
    decal(['capot'], 'numero', (0,1.16,1), (.28,.20), (0,0,-1), (0,-1,0), n=40); decal(['tejadilho'], 'numero', (0,-.16,2), (.50,.34), (0,0,-1), (0,1,0)); decal(['vidro_f'], 'rali', (0,1,.755), (.70,.06), (0,-1,-.4)); decal(['traseira'], 'marca', (0,-2,.60), (.34,.06), (0,1,0))
for n in ('mecanica.py', 'cabina.py', 'saida.py'): exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), n)).read())
