"""Kharif K1: protótipo de rali-raide de desenho original. python carro.py saida.glb [previsao.png]"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from base import *
random.seed(27)
WB, TR, R, W = 1.5, .98, .47, .32      # meia distância entre eixos, meia via, roda
AY, AR = .05, .655                      # centro e raio das cavas
PAINT, CARB, PLAST, RUB, ALU, STEEL, GLASS = 'pintura', 'carbono', 'plastico', 'borracha', 'aluminio', 'aco', 'vidro'

# ---------------------------------------------------------------- casco
SEC = [
 (2.17, [(.66,.22),(.76,.24),(.82,.34),(.83,.46),(.80,.56),(.70,.62),(.36,.655),(0,.665)]),
 (2.07, [(.74,.13),(.84,.16),(.90,.33),(.915,.50),(.885,.66),(.76,.725),(.38,.765),(0,.775)]),
 (1.78, [(.76,.05),(.85,.08),(.90,.32),(.915,.56),(.87,.75),(.74,.82),(.38,.865),(0,.878)]),
 (1.30, [(.76,-.06),(.85,-.03),(.885,.30),(.89,.60),(.85,.81),(.74,.875),(.39,.918),(0,.932)]),
 (.95,  [(.78,-.11),(.87,-.07),(.90,.28),(.90,.60),(.865,.82),(.78,.885),(.42,.935),(0,.95)]),
 (.35,  [(.80,-.13),(.90,-.09),(.92,.27),(.92,.60),(.88,.83),(.80,.89),(.42,.94),(0,.955)]),
 (-.35, [(.80,-.13),(.90,-.09),(.925,.27),(.925,.61),(.885,.845),(.805,.90),(.42,.945),(0,.96)]),
 (-.95, [(.80,-.11),(.90,-.07),(.93,.29),(.935,.63),(.90,.87),(.82,.925),(.42,.955),(0,.965)]),
 (-1.50,[(.78,-.03),(.88,.01),(.93,.33),(.94,.65),(.905,.89),(.82,.945),(.42,.965),(0,.97)]),
 (-1.93,[(.78,.14),(.88,.18),(.935,.38),(.94,.66),(.90,.85),(.80,.91),(.42,.935),(0,.94)]),
 (-2.10,[(.74,.30),(.84,.33),(.89,.47),(.90,.66),(.86,.79),(.75,.84),(.40,.855),(0,.86)]),
]
def hull(off=0):
    rows = []
    for u, half in SEC:
        h = [(max(0, x - off), y - (off if k > 4 else 0) + (off if k < 1 else 0)) for k, (x, y) in enumerate(half)]
        rows.append([(-x, u, y) for x, y in h[:-1]] + [(0, u, h[-1][1])] + [(x, u, y) for x, y in h[-2::-1]])
    bm = from_grid(rows)
    for e in bm.edges:   # vinco da linha de cintura
        pass
    me = modify(mesh(bm), ('SUBSURF', dict(levels=3, render_levels=3, boundary_smooth='PRESERVE_CORNERS')))
    b = bmesh.new(); b.from_mesh(me); outward(b)
    if sum((f.normal.z * f.calc_area() for f in b.faces if f.calc_center_median().z > .8)) < 0: bmesh.ops.reverse_faces(b, faces=b.faces)
    return b

S = hull()
for q in (-1, 1):
    for u in (WB, -WB): carve(S, circle_planes((u, AY), AR + .012), lambda c, q=q, u=u: c.x * q > .5 and abs(c.y - u) < .9)
# cortes dos painéis
def planes_u(us):
    for u in us: cut(S, V((0, u, 0)), V((0, 1, 0)))
planes_u([1.98, .86, -.42, -1.02, -1.86])
for x in (.56, -.56, .735, -.735): cut(S, V((x, 0, 0)), V((1, 0, 0)), lambda c: c.z > .8)
cut(S, V((0, 0, .03)), V((0, 0, 1)), lambda c: abs(c.x) > .6)
DOOR_T = .845
cut(S, V((0, 0, DOOR_T)), V((0, 0, 1)), lambda c: abs(c.x) > .7 and -1.02 < c.y < .86)
# bacia dos suplentes e habitáculo ficam abertos
cabin = lambda c: c.z > DOOR_T and abs(c.x) < .735 and -1.02 < c.y < .86
bay = lambda c: c.z > .8 and abs(c.x) < .56 and -1.86 < c.y < -1.02
top = lambda c: c.z > .5 and abs(c.x) < .56
side = lambda c: abs(c.x) >= .56 or c.z <= .5
bonnet = pick(S, lambda c: .86 < c.y < 1.98 and top(c))
# saídas de ar do capô: dois rasgos com palhetas
for q in (-1, 1): carve(bonnet, [((q*.16,0,0),(-1*1,0,0) if q>0 else (1,0,0)), ((q*.44,0,0),(1,0,0) if q>0 else (-1,0,0)), ((0,1.28,0),(0,1,0)), ((0,1.06,0),(0,-1,0))])
panel('capot', bonnet, PAINT)
panel('frente', pick(S, lambda c: c.y > 1.98), PAINT)
panel('corpo', pick(S, lambda c: .86 < c.y < 1.98 and side(c) and c.z > .03), PAINT)
for q, n in ((-1, 'porta_e'), (1, 'porta_d')):
    panel(n, pick(S, lambda c: -.42 < c.y < .86 and c.x * q > .6 and .03 < c.z < DOOR_T), PAINT)
panel('corpo', pick(S, lambda c: -1.02 < c.y < .86 and c.z > DOOR_T and not cabin(c)), PAINT)
panel('corpo', pick(S, lambda c: -1.02 < c.y < -.42 and .03 < c.z < DOOR_T), PAINT)
panel('corpo', pick(S, lambda c: c.y < .86 and c.y > -1.86 and c.z <= .03), CARB)
panel('corpo', pick(S, lambda c: .86 < c.y < 1.98 and c.z <= .03), CARB)
panel('traseira', pick(S, lambda c: -1.86 < c.y < -1.02 and c.z > .03 and not bay(c)), PAINT)
panel('traseira', pick(S, lambda c: c.y < -1.86), PAINT)
S.free()
# casco interior escuro, visto pelas folgas
I = hull(.02)
for q in (-1, 1):
    for u in (WB, -WB): carve(I, circle_planes((u, AY), AR + .02, 24), lambda c, q=q, u=u: c.x * q > .5 and abs(c.y - u) < .95)
bmesh.ops.delete(I, geom=[f for f in I.faces if (lambda c: (c.z > .82 and abs(c.x) < .74 and -1.9 < c.y < .88) or (c.z > .7 and .98 < c.y < 1.36 and abs(c.x) < .48))(f.calc_center_median())], context='FACES')
im = modify(mesh(I), ('DECIMATE', dict(ratio=.18))); add('corpo', im, PLAST, 60)

# ---------------------------------------------------------------- guarda-lamas
def fender(q, u0, front):
    name = ('gl_f' if front else 'gl_t') + ('e' if q < 0 else 'd')
    A0, A1, n = (14, 183, 40) if front else (-3, 166, 40)
    rows, lip = [], []
    for i in range(n + 1):
        t = i / n; a = math.radians(A0 + (A1 - A0) * t); c, s = cos(a), sin(a)
        end = min(1, min(t, 1 - t) / .16); e = end * end * (3 - 2 * end)
        # ombro mais cheio atrás da roda e mais esguio à frente
        full = .10 + .028 * max(0, s) + (.035 * max(0, -c) if front else .03 * max(0, c)) * max(0, s + .3)
        prof = [(.70, full + .006), (.80, full + .03), (.93, full + .034), (1.045, full + .012), (1.118, full - .03), (1.15, .036), (1.158, .008), (1.150, -.002), (1.11, -.004)]
        row = []
        for x, r in prof:
            xx = x if x < .8 else .8 + (x - .8) * (.72 + .28 * e); rr = AR + r * (.55 + .45 * e)
            row.append((q * xx, u0 + rr * c, AY + rr * s * (.985 if s > 0 else 1)))
        rows.append(row)
    me = modify(mesh(from_grid(rows)), ('SUBSURF', dict(levels=1, render_levels=1, boundary_smooth='PRESERVE_CORNERS')))
    b = bmesh.new(); b.from_mesh(me); b.normal_update()
    f = max(b.faces, key=lambda f: f.calc_center_median().z)
    if f.normal.z < 0: bmesh.ops.reverse_faces(b, faces=b.faces)
    edge = lambda c: math.hypot(c.y - u0, c.z - AY) < AR + .034 and abs(c.x) > 1.0
    panel(name, pick(b, lambda c: not edge(c)), PAINT, thick=.008, gap=0)
    panel(name, pick(b, edge), PLAST, thick=.006, gap=0, bevel=0); b.free()
    # parafusos da aba
    for k in range(9):
        a = math.radians((24 if front else 8) + k * 18.5); r = AR + .05
        p = V((q * 1.139, u0 + r * cos(a), AY + r * sin(a) * .985)); d = V((q, .35 * cos(a), .35 * sin(a))).normalized()
        cyl(name, STEEL, p - d * .002, p + d * .004, .0085, 8, .0015)
    # cava interior
    rows = [[(q * x, u0 + (AR + .004) * cos(a), AY + (AR + .004) * sin(a)) for x in (.56, .8, 1.10)] for a in [math.radians((8 if front else -6) + 180 * k / 26) for k in range(27)]]
    add('corpo', from_grid(rows, flip=q < 0), PLAST, 60)
    add('corpo', from_grid([[(q*.56, u0 + r*cos(a), AY + r*sin(a)) for r in (.01, AR + .006)] for a in [math.radians(-8 + 196*k/22) for k in range(23)]], flip=q > 0), PLAST, 60)
for q in (-1, 1): fender(q, WB, True); fender(q, -WB, False)

# ---------------------------------------------------------------- cabina
T_U, T_Y = .16, 1.455
ws_low = [(-.765,.66,.875),(-.66,.80,.895),(-.35,.91,.935),(0,.945,.95),(.35,.91,.935),(.66,.80,.895),(.765,.66,.875)]
ws_top = [(-.60,.06,1.40),(-.52,.13,1.435),(-.28,.185,1.465),(0,.20,1.475),(.28,.185,1.465),(.52,.13,1.435),(.60,.06,1.40)]
rf_back= [(-.60,-.92,1.385),(-.52,-.97,1.42),(-.28,-.99,1.452),(0,-1.0,1.46),(.28,-.99,1.452),(.52,-.97,1.42),(.60,-.92,1.385)]
add('vidro_f', outward(patch(ws_low, ws_top, 28, 10, .022, (0, 1, .6))), GLASS, 180)
roof = patch(rf_back, ws_top, 28, 18, .02, (0, 0, 1)); outward(roof)
if max(roof.faces, key=lambda f: f.calc_center_median().z).normal.z < 0: bmesh.ops.reverse_faces(roof, faces=roof.faces)
inner = roof.copy(); bmesh.ops.translate(inner, verts=inner.verts, vec=(0, 0, -.022)); bmesh.ops.reverse_faces(inner, faces=inner.faces); add('interior', inner, 'tecido', 60)
panel('tejadilho', roof, PAINT, thick=.02, gap=.001)
for q in (-1, 1):
    lo = [(q*.79,.66,.865),(q*.815,.2,.878),(q*.822,-.35,.89),(q*.815,-1.0,.905)]; hi = [(q*.612,.03,1.392),(q*.622,-.2,1.40),(q*.622,-.55,1.398),(q*.608,-.95,1.378)]
    g = patch(lo, hi, 20, 8, .02, (q, 0, .3)); outward(g)
    cut(g, V((0, -.40, 0)), V((0, 1, .18)));
    add('porta_' + ('e' if q < 0 else 'd'), pick(g, lambda c: c.y + c.z * .18 > -.40 + 0), GLASS, 180)
    panel('corpo', pick(g, lambda c: c.y + c.z * .18 <= -.40), PAINT, thick=.01, gap=0); g.free()
    # montantes e calhas
    sh = rrect(.062, .034, .012); fl = lambda p: [V(a) for a in p]
    add('corpo', sweep(fillet([(q*.80,.70,.855),(q*.712,.40,1.14),(q*.618,.08,1.405),(q*.624,-.30,1.415),(q*.622,-.62,1.408),(q*.612,-.98,1.382)], .10, 7), rrect(.058, .036, .013)), PAINT, 40)
    add('corpo', sweep([(q*.826,-.36,.885),(q*.74,-.435,1.14),(q*.628,-.50,1.40)], rrect(.03,.07,.012)), PAINT, 40)
    # entrada de ar lateral atrás da porta
    add('corpo', sweep(fillet([(q*.80,-.60,.93),(q*.80,-.90,.965),(q*.735,-.84,1.16),(q*.76,-.64,1.10),(q*.80,-.60,.93)], .03, 3)[:-1], ring(.011, 8), closed=True), PLAST, 60)
    for k in range(5):
        t = k / 4; box('corpo', PLAST, (q*(.805 - .03*t), -.74 - .01*t, .97 + .15*t), (.014, .24 - .05*t, .006), .002, (0, q*.5, 0))
    # espelho
    both_ = V((q*.93,.62,1.0)); bmx = bmesh.new(); bmesh.ops.create_cube(bmx, size=1); bmesh.ops.scale(bmx, vec=(.19,.10,.125), verts=bmx.verts)
    for v in bmx.verts:
        if v.co.y > 0: v.co.x *= .72; v.co.z *= .62
    me = modify(mesh(bmx), ('SUBSURF', dict(levels=3, render_levels=3))); me.transform(M.Translation(both_) @ M.Diagonal((1.28, 1.2, 1.28, 1)))
    add('porta_' + ('e' if q < 0 else 'd'), me, PAINT, 180)
    g_ = 'porta_' + ('e' if q < 0 else 'd')
    # vidro do espelho virado a meio entre o olho do piloto e o horizonte atrás
    n_ = (V((-.36,-.12,1.205)) - V((q*.93,.56,1.0))).normalized() + V((0,-1,.02)); n_.normalize(); s_ = n_.cross(V((0,0,1))).normalized(); t_ = s_.cross(n_); c_ = V((q*.93,.553,1.0))
    for mt, w_, h_, off in ((PLAST, .182, .122, 0), ('espelho', .166, .106, .003)):
        bm = bmesh.new(); bm.faces.new([bm.verts.new(c_ + s_*x + t_*y + n_*off) for x, y in rrect(w_, h_, .034, 5)]); bm.normal_update()
        if next(iter(bm.faces)).normal.dot(n_) < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
        add(g_, bm, mt, 40)
    tube('porta_' + ('e' if q < 0 else 'd'), PLAST, [(q*.80,.60,.90),(q*.86,.62,.96),(q*.90,.63,.985)], .012, 8, .03)
# tomada de ar do tejadilho
sec = [(.10, .17, .008), (.06, .185, .105), (-.05, .195, .118), (-.35, .185, .108), (-.75, .15, .07), (-1.02, .10, .012)]
rows = []
for u, w, h in sec[1:]: rows.append([(-w, u, 1.455), (-w*1.0, u, 1.455 + h*.6), (-w*.86, u, 1.465 + h), (0, u, 1.472 + h*1.06), (w*.86, u, 1.465 + h), (w, u, 1.455 + h*.6), (w, u, 1.455)])
sc = modify(mesh(from_grid(rows)), ('SUBSURF', dict(levels=2, render_levels=2, boundary_smooth='PRESERVE_CORNERS'))); b = bmesh.new(); b.from_mesh(sc)
if max(b.faces, key=lambda f: f.calc_center_median().z).normal.z < 0: bmesh.ops.reverse_faces(b, faces=b.faces)
panel('tejadilho', b, PAINT, thick=.01, gap=0)
box('tejadilho', PLAST, (0, .0, 1.52), (.34, .01, .10), .003); 
for k in range(4): box('tejadilho', PLAST, (0, .035, 1.487 + k*.024), (.335, .03, .004), .001)
add('tejadilho', sweep(fillet([(-.19,.062,1.462),(-.17,.062,1.583),(.17,.062,1.583),(.19,.062,1.462)], .035, 5), ring(.009, 8)), PLAST, 60)
# parede traseira da cabina
box('corpo', CARB, (0, -1.0, 1.17), (1.34, .02, .44), .004, (.07, 0, 0), taper=(.86, 1))

# ---------------------------------------------------------------- frente
box('frente', PLAST, (0, 2.155, .47), (1.14, .05, .17), .02)
for k in range(5): box('frente', ALU if k == 2 else PLAST, (0, 2.178, .415 + k*.03), (1.10 - abs(k-2)*.02, .03, .007), .002, (.35, 0, 0))
for k in range(11): box('frente', PLAST, (-.5 + k*.1, 2.165, .475), (.006, .03, .13), .002)
for q in (-1, 1):
    # farol: três módulos em escada, dentro de um corte inclinado
    sh = [(q*.815,2.085,.60),(q*.845,2.085,.42),(q*.66,2.178,.37),(q*.62,2.172,.585)]
    add('frente', sweep(fillet([*sh, sh[0]], .03, 4)[:-1], ring(.010, 8), closed=True), PLAST, 60)
    bm = bmesh.new(); bm.faces.new([bm.verts.new(V(p) + V((0,.004,0))) for p in sh]); add('frente', outward(bm), PLAST)
    for k in range(3):
        c = V((q*(.685 + .070*k), 2.178 - .036*k, .435 + .055*k)); d = V((q*.25, 1, .04)).normalized()
        lathe('frente', ALU, [(.030, .0), (.036, .016), (.038, .018), (.040, .014), (.040, 0)], c, d, 6, 20)
        lathe('frente', 'farol', [(0, .012), (.016, .012), (.030, .006)], c, d, 6, 20)
    both_ = None
    # luzes longas no capô
    c = (q*.235, 1.985, .795); lathe('frente', PLAST, [(.0,-.05),(.055,-.045),(.072,-.01),(.074,.012),(.068,.016),(.064,.006)], c, (0,1,.03), 28)
    lathe('frente', 'farol', [(0,.004),(.030,.005),(.062,.003)], c, (0,1,.03), 28); 
    for a in range(3): box('frente', PLAST, V(c)+V((0,.008,-.03+.03*a)), (.12,.006,.004), .001)
    cyl('frente', STEEL, (q*.235,1.97,.74), (q*.235,1.97,.70), .010, 10)
    # gancho de reboque
    add('frente', sweep([(q*.40 + .032*cos(a), 2.205 + .0*sin(a), .30 + .032*sin(a)) for a in [2*pi*k/18 for k in range(18)]], rrect(.016,.012,.004), closed=True), 'laranja', 60)
add('frente', from_grid([[(x, 2.02 + .03*(1-abs(x)/.9), y) for x in (-.86,-.45,0,.45,.86)] for y in (.14,.45,.70)]), PLAST, 60)
# proteção inferior em alumínio, com nervuras
rows = [[(x*w, u, y) for x in (-1,-.5,0,.5,1)] for u, y, w in ((2.19,.25,.56),(2.17,.15,.60),(2.02,.03,.62),(1.7,-.06,.56),(1.0,-.13,.55))]
panel('frente', outward(from_grid(rows)), ALU, thick=.008, gap=0)
for k in range(4):
    x = -.33 + k*.22; tube('frente', ALU, [(x,2.195,.22),(x,2.175,.135),(x,2.02,.018),(x,1.7,-.072)], .007, 6, .05)
tube('frente', PLAST, [(-.74,2.03,.16),(-.68,2.205,.31),(.68,2.205,.31),(.74,2.03,.16)], .021, 12, .09)
# grelhas do capô
for q in (-1, 1):
    box('capot', PLAST, (q*.30, 1.17, .865), (.275, .215, .01), .002, (-.02, q*.10, 0))
    for k in range(6): box('capot', CARB, (q*.30, 1.08 + k*.036, .905 - .003*k), (.272, .030, .005), .0015, (.45, q*.11, 0))
def dzus(g, p, n=(0, 0, 1)):
    n = V(n).normalized(); p = V(p); cyl(g, ALU, p - n*.002, p + n*.0025, .011, 12, .001); cyl(g, STEEL, p + n*.0024, p + n*.0034, .0045, 6, 0)
for q in (-1, 1):
    for u, y in ((1.90,.805),(1.62,.868),(1.34,.893),(.93,.918)): dzus('capot', (q*.525, u, y - .004), (q*.25,.12,1))
    for u, y in ((.80,.20),(.80,.74),(-.36,.20),(-.36,.76)): pass
    box('porta_' + ('e' if q < 0 else 'd'), PLAST, (q*.917, -.27, .70), (.02, .15, .05), .008); box('porta_' + ('e' if q < 0 else 'd'), ALU, (q*.929, -.27, .705), (.010, .11, .018), .004)
    for y in (.26, .68): cyl('corpo', PLAST, (q*.905,.868,y-.035), (q*.905,.868,y+.035), .013, 10)
    # estribo e barra de proteção
    tube('corpo', PLAST, [(q*.80,.80,-.10),(q*.94,.70,-.115),(q*.955,0,-.118),(q*.94,-.70,-.115),(q*.80,-.80,-.10)], .026, 12, .08)
    for u in (.5, 0, -.5): cyl('corpo', PLAST, (q*.74,u,-.10), (q*.95,u,-.117), .014, 8)
    # palas
    for u, yy, alt in ((WB - AR - .035, .03, .30), (-WB - AR - .02, .16, .21)):   # curtas atrás, para se ver o pneu
        bm = bmesh.new(); bmesh.ops.create_grid(bm, x_segments=6, y_segments=6, size=.5)
        bm.transform(M.Translation((q*.965, u, yy + .02 - alt/2)) @ M.Rotation(pi/2, 4, 'X') @ M.Diagonal((.31,alt,1,1)))
        for v in bm.verts: v.co.y -= .05 * ((yy + .03 - v.co.z) / .36)**2 + .006*sin(v.co.x*40)
        add('corpo', modify(mesh(bm), ('SOLIDIFY', dict(thickness=.006))), RUB, 40)
    # limpa-vidros
# limpa-vidros parado em baixo, ao longo da travessa
cyl('corpo', PLAST, (-.16,.935,.955), (-.16,.925,.992), .014, 12); tube('corpo', PLAST, [(-.16,.925,.988),(.05,.905,1.004),(.30,.872,1.006)], .006, 8, .04); tube('corpo', RUB, [(.0,.893,.996),(.30,.862,.998),(.56,.795,.972)], .0055, 8, .1)
# antenas
for x, h, r in ((-.42,.62,.0022),(.42,.42,.0028)): cyl('tejadilho', RUB, (x,-.80,1.43), (x,-.80,1.47), .016, 12, .004, .008); cyl('tejadilho', PLAST, (x,-.80,1.46), (x,-.86,1.46+h), r, 6, 0)
lathe('tejadilho', 'branco', [(0,.034),(.03,.032),(.048,.018),(.05,0)], (.0,-.60,1.53), (0,0,1), 24)

# ---------------------------------------------------------------- traseira
rows = [[(x, u, y) for x in (-.56,-.5,.5,.56)] for u, y in ((-1.02,.62),(-1.2,.58),(-1.7,.58),(-1.86,.64))]; add('traseira', outward(from_grid(rows)), CARB, 40)
for q in (-1,1): add('traseira', from_grid([[(q*.56,u,y) for y in (.58,.97)] for u in (-1.02,-1.45,-1.86)]), CARB, 40)
for q in (-1, 1):
    tube('traseira', PAINT, [(q*.59,-1.0,1.36),(q*.60,-1.30,1.28),(q*.66,-1.90,.90)], .024, 12, .12)
    tube('traseira', PLAST, [(q*.62,-1.45,1.19),(q*.64,-1.47,.95)], .018, 10)
    # luzes traseiras: três barras em escada, altas
    for k in range(3):
        c = (q*(.755 - .012*k), -2.085 + .022*k, .585 + .078*k); box('traseira', PLAST, c, (.17 - .02*k, .05, .062), .014)
        box('traseira', 'luz_travao' if k else 'luz_presenca', (c[0], c[1]-.022, c[2]), (.145 - .02*k, .016, .038), .008)
    box('traseira', RUB, (q*.42, -2.06, .50), (.10, .03, .06), .008)
    add('traseira', sweep([(q*.50 + .032*cos(a), -2.12, .36 + .032*sin(a)) for a in [2*pi*k/18 for k in range(18)]], rrect(.016,.012,.004), closed=True), 'laranja', 60)
tube('traseira', PLAST, [(-.80,-1.90,.26),(-.74,-2.15,.33),(.74,-2.15,.33),(.80,-1.90,.26)], .024, 12, .10)
# aba traseira
foil = [(.0,.0),(.03,.012),(.10,.018),(.17,.010),(.20,.0),(.17,-.004),(.08,-.006),(.02,-.006)]
rows = []
for x in [-.74,-.70,-.5,-.25,0,.25,.5,.70,.74]:
    k = .55 if abs(x) > .72 else 1; rows.append([(x, -1.05 - a*1.25*k - .02*(x/.74)**2, 1.445 + b*k*1.3 - .02*abs(x/.74)**3) for a, b in foil])
bm = from_grid(rows, closed_v=True); bm.verts.ensure_lookup_table(); m = len(foil); bm.faces.new([bm.verts[j] for j in range(m)]); bm.faces.new([bm.verts[8*m+j] for j in range(m)][::-1]); add('traseira', outward(bm), PAINT, 50)
for q in (-1,1): box('traseira', CARB, (q*.745,-1.17,1.437), (.008,.25,.055), .003)
box('traseira', CARB, (0,-2.03,.55), (1.30,.02,.44), .006); box('traseira', PLAST, (0,-2.055,.47), (.62,.03,.17), .01)
for k in range(5): box('traseira', PLAST, (0,-2.072,.41+.03*k), (.60,.02,.008), .002, (.5,0,0))
# malha de retenção por cima dos suplentes, escape, macaco
for k in range(5): tube('traseira', PLAST, [(-.60 + .02*abs(k-2), -1.12 - k*.17, 1.335 - k*.105), (.60 - .02*abs(k-2), -1.12 - k*.17, 1.335 - k*.105)], .005, 6, 0)
for x in (-.36,-.12,.12,.36): tube('traseira', PLAST, [(x,-1.05,1.38),(x,-1.85,.89)], .005, 6, 0)
lathe('traseira', STEEL, [(.030,-.16),(.040,-.16),(.042,.0),(.039,.004),(.034,.002),(.032,-.14)], (.30,-2.12,.46), (0,-1,.05), 20)
# depósito, motor em bloco e transmissão por baixo
box('corpo', PLAST, (0,0,-.12), (1.60,1.75,.03), .01); box('corpo', ALU, (0,.15,-.14), (.60,1.9,.012), .004)
tube('corpo', STEEL, [(0,1.3,.02),(0,-1.3,.03)], .035, 12, 0)
for u in (WB, -WB): lathe('corpo', ALU, [(0,-.16),(.06,-.16),(.10,-.07),(.14,0),(.10,.07),(.06,.16),(0,.16)], (0,u,.02), (1,0,0), 18); box('corpo', ALU, (0,u*.93,.03), (.14,.26,.16), .03)
for q in (-1,1):
    for u in (WB,-WB):
        for du in (-.26,.26): tube('corpo', PLAST, [(q*.50,u+du,.52),(q*.46,u+du*.8,.12),(q*.34,u+du*.6,-.02)], .019, 8, .05)
        tube('corpo', PLAST, [(q*.50,u-.26,.52),(q*.52,u,.66),(q*.50,u+.26,.52)], .019, 8, .05)

def decalques():
    for q, s in ((-1,'e'),(1,'d')):
        D = (-q,0,0); g = 'porta_' + s
        decal([g], 'numero', (q*1,.20,.49), (.44,.30), D); decal([g], 'kharif', (q*1,-.18,.235), (.34,.10), D)
        decal(['corpo'], 'duna', (q*1,-.72,.55), (.30,.15), D); decal(['gl_f'+s], 'alisio', (q*1.2,1.5,.835), (.34,.085), (-q,0,-.55)); decal(['gl_t'+s], 'rota27', (q*1.2,-1.5,.84), (.34,.085), (-q,0,-.55))
    decal(['capot'], 'numero', (.0,1.62,1), (.36,.22), (0,0,-1), (0,-1,0) if False else (0,-1,0)); decal(['tejadilho'], 'kharif', (0,-.42,2), (.28,.14), (0,0,-1), (0,1,0))
    decal(['frente'], 'mare', (0,2.5,.70), (.36,.08), (0,-1,-.45)); decal(['traseira'], 'numero' if False else 'rali', (0,-2.5,.72), (.56,.14), (0,1,0))
    decal(['vidro_f'], 'rali', (0,.7,1.437), (.90,.06), (0,-1,-.9))

for n in ('mecanica.py', 'cabina.py', 'saida.py'): exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), n)).read())
