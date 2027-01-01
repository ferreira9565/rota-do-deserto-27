"""Tamarix 450 R: mota de rali, com torre de navegação, e o piloto em peças. python mota.py saida.glb [cena.blend]"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from base import *
from chapa import *
random.seed(37)
HERE = os.path.dirname(os.path.abspath(__file__))
F, B, R = .78, -.74, .345
PAINT, CARB, PLAST, RUB, ALU, STEEL, GLASS = 'pintura', 'carbono', 'plastico', 'borracha', 'aluminio', 'aco', 'vidro'
def T(g, *p, r=.014, m=PLAST, b=.05, n=12): tube(g, m, list(p), r, n, b)
def loft(g, m, secs, n=24, smooth_=60, caps=True, sub=0):
    """Corpo por secções: (u, x, y, meia largura, meia altura, expoente)."""
    rows = []
    for u, x, y, a, b, e in secs:
        rows.append([(x + a*math.copysign(abs(cos(t))**(2/e), cos(t)), u, y + b*math.copysign(abs(sin(t))**(2/e), sin(t))) for t in [2*pi*(k+.5)/n for k in range(n)]])
    bm = from_grid(rows, closed_v=True); bm.verts.ensure_lookup_table()
    if caps: L = len(secs)-1; bm.faces.new([bm.verts[j] for j in range(n)]); bm.faces.new([bm.verts[L*n+j] for j in range(n)][::-1])
    me = mesh(outward(bm)); me = modify(me, ('SUBSURF', dict(levels=sub, render_levels=sub))) if sub else me
    return add(g, me, m, smooth_)
def secs(cu, us): return [(u, *(c(u) for c in cu)) for u in us]

# ---------------------------------------------------------------- roda de raios, a mesma à frente e atrás
def wheel(g, fine):
    n = 72 if fine else 24; lathe(g, RUB, [(.262,-.036),(.285,-.052),(.312,-.054),(.329,-.040),(.334,-.018),(.335,0),(.334,.018),(.329,.040),(.312,.054),(.285,.052),(.262,.036)], seg=n, smooth=50)
    lathe(g, 'jante', [(.268,-.036),(.262,-.040),(.254,-.034),(.250,-.012),(.246,0),(.250,.012),(.254,.034),(.262,.040),(.268,.036)], seg=n, smooth=35)
    lathe(g, ALU, [(0,-.060),(.024,-.060),(.040,-.052),(.040,-.044),(.024,-.036),(.022,.036),(.040,.044),(.040,.052),(.024,.060),(0,.060)], seg=28 if fine else 10, smooth=35)
    if fine:
        st = 2*pi/40
        for k in range(40):
            a = k*st
            for q in (-1,1):
                for (x0,x1,r0,w0,w1,o) in ((.003,.020,.334,-.28,.24,0 if q > 0 else .5),(.025,.041,.331,-.24,.20,.5 if q > 0 else 0),(.044,.056,.318,-.22,.16,0)):
                    bm = bmesh.new(); vs = [[bm.verts.new((q*x, r*cos(a+(o+w)*st), r*sin(a+(o+w)*st))) for x, w in ((x0,w0),(x1,w0),(x1,w1),(x0,w1))] for r in (r0-.006, r0+.0125)]
                    bm.faces.new(vs[1]); [bm.faces.new([vs[0][i],vs[0][(i+1)%4],vs[1][(i+1)%4],vs[1][i]]) for i in range(4)]; add(g, outward(bm), RUB, 25)
    for k in range(36 if fine else 12):
        a = 2*pi*k/(36 if fine else 12); q = -1 if k % 2 else 1; d = (.32 if k % 4 < 2 else -.32); cyl(g, STEEL, (q*.046,.036*cos(a),.036*sin(a)), (q*.012,.254*cos(a+d*.55),.254*sin(a+d*.55)), .0019, 5, 0)
    if fine:
        bm = bmesh.new(); pts = lambda r, amp: [(r + amp*math.cos(12*2*pi*k/96))*1.0 for k in range(96)]
        rows = [[(.072, rr*cos(2*pi*k/96), rr*sin(2*pi*k/96)) for k, rr in enumerate(pts(r, a))] for r, a in ((.095,.003),(.135,.005))]; panel(g, from_grid(rows, closed_v=True), 'disco', thick=.005, gap=0, bevel=0)
        for k in range(6): a = 2*pi*k/6; cyl(g, 'laranja', (.050,.045*cos(a),.045*sin(a)), (.070,.100*cos(a+.3),.100*sin(a+.3)), .006, 6, 0)
wheel('roda', True); wheel('roda_longe', False)

# ---------------------------------------------------------------- forqueta: as de cima rodam com o guiador, as de baixo ainda descem com a roda
RK = math.radians(26); AX = V((0,-sin(RK),cos(RK))); P0 = V((0,F-.030,.0)); fk = lambda q, s, o=0: P0 + V((q*.105,0,0)) + AX*s + V((0,cos(RK),sin(RK)))*o
for q in (-1,1):
    cyl('garfo', ALU, fk(q,.40), fk(q,.90), .0265, 20, .002); cyl('garfo', 'anel', fk(q,.895), fk(q,.915), .024, 20, .003)
    cyl('garfo_baixo', STEEL, fk(q,.06), fk(q,.62), .0235, 18, .002); loft('garfo_baixo', PLAST, [(0,0,0,.001,.001,2)]*2) if 0 else None
    tube('garfo_baixo', ALU, [fk(q,.12), fk(q,.03), V((q*.085,F,.0))], .026, 14, .03); cyl('garfo_baixo', STEEL, (q*.060,F,0), (q*.118,F,0), .016, 14)
    S = lambda a, s, q=q: fk(q, s) + V((q*.034*sin(a)*1.0,0,0)) + V((0,cos(RK),sin(RK)))*.036*cos(a)
    panel('garfo_baixo', sheet(S, [(-1.5,.08),(-1.5,.38),(1.5,.38),(1.5,.08)], step=.12, out=(q*.3,1,.3)), PAINT, thick=.004, gap=0)
cyl('garfo_baixo', STEEL, (-.11,F,0), (.11,F,0), .011, 12)
box('garfo_baixo', 'laranja', (.088,F-.155,-.02), (.030,.085,.055), .012, (.5,0,0)); tube('garfo_baixo', RUB, [(.10,F-.15,.02),(.13,F-.17,.22),(.12,F-.25,.45)], .005, 6, .08)
for s, t in ((.60,.040),(.80,.032)):
    c = P0 + AX*s; box('garfo', PLAST if s < .7 else 'anel', c + V((0,-.022*cos(RK),-.022*sin(RK))), (.275,.085,t), .012, (RK,0,0))
# guiador largo com punhos, manetes e proteções
H = P0 + AX*.80 + V((0,-.01,.055)); BAR = [(.0,.0,.0),(.10,.0,.0),(.20,-.035,.060),(.33,-.085,.072),(.415,-.115,.074)]
for q in (-1,1):
    b = [H + V((q*x,u,y)) for x, u, y in BAR]; tube('garfo', ALU, b, .0135, 14, .05); d = (b[4]-b[3]).normalized(); cyl('garfo', RUB, b[4]-d*.125, b[4]+d*.004, .0185, 16, .004); box('garfo', PLAST, b[4]-d*.15, (.045,.05,.04), .010)
    tube('garfo', ALU, [b[4]-d*.155+V((0,.03,-.004)), b[4]-d*.10+V((0,.075,-.018)), b[4]+d*.0+V((0,.062,-.024))], .0062, 8, .03)
    rows = [[b[4] + V((q*x,u,y)) for x, u, y in l] for l in zip(*[[(-.215,.045,-.045),(-.12,.125,-.06),(-.02,.118,-.06),(.030,.045,-.045),(.032,.0,-.03)],[(-.215,.055,.0),(-.12,.140,.0),(-.02,.132,.0),(.036,.050,.0),(.034,.0,.0)],[(-.21,.040,.05),(-.12,.118,.065),(-.02,.110,.062),(.030,.040,.045),(.030,.0,.025)]])]
    add('garfo', modify(mesh(outward(from_grid(rows))), ('SUBSURF', dict(levels=2, render_levels=2)), ('SOLIDIFY', dict(thickness=.005))), PAINT, 60)
    tube('garfo', RUB, [b[3]+V((0,.02,0)), H+V((q*.12,.10,.03)), P0+AX*.66+V((q*.05,.06,0))], .0045, 6, .08)
cyl('garfo', 'espuma', H+V((-.09,0,.012)), H+V((.09,0,.012)), .026, 16, .008)
# para-lamas alto
FN = lambda x, t: V((x*(.072 + .030*math.sin(pi*min(1,t*1.15))), F - .34 + .80*t, .535 - .05*(1-math.cos(1.9*(t-.42))) * 3.2 - .030*abs(x)**2.2 - .02*(t>.9)*0))
panel('garfo', sheet(FN, rpoly([(-1,0),(-1,.72),(-.35,1),(.35,1),(1,.72),(1,0)], .08, 4), step=.07, out=(0,0,1)), PAINT, thick=.005, gap=0)

# ---------------------------------------------------------------- quadro, motor, escape
G = 'corpo'
T(G, (0,.43,.66),(0,.40,.50), r=.036, m=STEEL, b=0)
for q in (-1,1):
    T(G, (q*.02,.42,.62),(q*.10,.25,.56),(q*.115,-.06,.40),(q*.115,-.14,.05),(q*.10,-.13,-.06), r=.0155, m='laranja', b=.09); T(G, (q*.02,.41,.50),(q*.06,.34,.22),(q*.085,.27,-.02),(q*.09,.10,-.10),(q*.09,-.13,-.09), r=.0155, m='laranja', b=.07)
    T(G, (q*.07,.30,.58),(q*.108,.18,.36),(q*.115,-.08,.34), r=.011, m='laranja', b=0); T(G, (q*.11,-.02,.44),(q*.10,-.35,.52),(q*.08,-.72,.60), r=.011, m=ALU, b=.05); T(G, (q*.115,-.10,.22),(q*.10,-.35,.48), r=.011, m=ALU, b=0)
    # pousa-pés serrilhados e pedais
    box(G, STEEL, (q*.195,-.12,-.045), (.10,.055,.016), .003); [cyl(G, STEEL, (q*(.16+.018*k),-.12+s*.022,-.037), (q*(.16+.018*k),-.12+s*.022,-.028), .003, 5, 0) for k in range(5) for s in (-1,1)]; cyl(G, STEEL, (q*.11,-.12,-.05), (q*.16,-.12,-.05), .012, 10)
T(G, (.12,-.10,-.05),(.15,.04,-.06),(.16,.10,-.045),(.20,.11,-.045), r=.007, m=ALU, b=.02); T(G, (-.10,.0,-.02),(-.13,.06,.0),(-.145,.12,-.005),(-.185,.125,-.005), r=.007, m=ALU, b=.02)
loft(G, 'painel', [(-.13,0,.05,.06,.07,3),(-.09,0,.05,.085,.115,3.2),(.06,0,.045,.095,.125,3.2),(.18,0,.03,.09,.11,3.2),(.235,0,.02,.06,.07,3)], 28, 50)
for q, x in ((1,.098),(-1,.092)): lathe(G, ALU, [(0,.030),(.035,.030),(.060,.026),(.078,.016),(.082,0)], (q*x,.10,.03), (q,0,0), 28, 40); lathe(G, PLAST, [(0,.026),(.040,.024),(.052,.010),(.054,0)], (q*x,-.03,.07), (q,0,0), 24, 40); [cyl(G, STEEL, (q*(x+.0),.10+.073*cos(a),.03+.073*sin(a)), (q*(x+.020),.10+.073*cos(a),.03+.073*sin(a)), .005, 6, .001) for a in [2*pi*k/8 for k in range(8)]]
for k in range(9): y = .165 + .019*k; box(G, 'aluminio' if k < 8 else ALU, (0,.145+.006*k,y), (.155,.165,.007), .003, (.18,0,0))
box(G, ALU, (0,.155,.245), (.105,.115,.17), .02, (.18,0,0)); box(G, ALU, (0,.18,.37), (.135,.15,.075), .020, (.18,0,0)); box(G, 'laranja', (0,.185,.415), (.12,.13,.022), .010, (.18,0,0)); box(G, PLAST, (0,.03,.33), (.07,.16,.07), .02)
for q in (-1,1):   # radiadores
    box(G, 'painel', (q*.125,.345,.38), (.095,.030,.25), .005, (.28,0,-q*.15)); box(G, ALU, (q*.125,.345,.51), (.10,.036,.022), .006, (.28,0,-q*.15)); box(G, ALU, (q*.125,.33,.25), (.10,.036,.022), .006, (.28,0,-q*.15))
    for k in range(9): box(G, PLAST, (q*(.085 + .010*k),.366,.38), (.0025,.012,.235), .0005, (.28,0,0))
tube(G, STEEL, [(.02,.26,.36),(.05,.345,.30),(.10,.33,.12),(.135,.16,.10),(.140,-.02,.16),(.140,-.16,.30),(.150,-.30,.38)], .0205, 16, .08)
lathe(G, ALU, [(0,-.02),(.022,-.02),(.040,.02),(.052,.05),(.052,.36),(.046,.40),(.026,.42),(.022,.405),(0,.40)], (.155,-.30,.385), (.05,-1,.30), 26, 40); lathe(G, CARB, [(.053,.30),(.0545,.305),(.0545,.355),(.047,.402)], (.155,-.30,.385), (.05,-1,.30), 26, 40)
# proteção inferior com caixa de ferramentas
SK = lambda a, u: V((.118*sin(a)*1.02, u, -.125 + .115*(1-cos(a)) + .28*max(0,(u-.20))**1.35*1.3))
panel(G, sheet(SK, rpoly([(-1.35,-.16),(-1.35,.30),(-.8,.44),(.8,.44),(1.35,.30),(1.35,-.16)], .05, 4), step=.11, out=(0,0,-1)), CARB, thick=.006, gap=0)

# ---------------------------------------------------------------- depósitos, assento, carenagem
kx, ky, kw, kh = curve((-.10,.060),(.08,.115),(.25,.152),(.38,.172),(.49,.185)), curve((-.10,.52),(.08,.455),(.25,.435),(.38,.47),(.49,.52)), curve((-.10,.040),(.08,.066),(.25,.078),(.38,.050),(.49,.010)), curve((-.10,.11),(.08,.20),(.25,.245),(.38,.205),(.49,.11))
for q in (-1,1):
    loft(G, PAINT, [(u, q*kx(u), ky(u), kw(u), kh(u), 2.7) for u in [-.10 + .59*k/18 for k in range(19)]], 30, 50)
    lathe(G, PLAST, [(0,.018),(.022,.016),(.028,.008),(.030,0)], (q*.115,.16,.665), (q*.35,.1,1), 20)
    # depósito de trás, baixo, sob o assento
    loft(G, PAINT, [(u, q*.105, .455 + .25*max(0,-.30-u), .050 + .012*smooth(-.20,-.35,u), (.115 - .075*smooth(-.45,-.88,u))*smooth(-.16,-.26,u) + .02, 3) for u in [-.16 - .72*k/16 for k in range(17)]], 26, 50)
    box(G, CARB, (q*.168,-.30,.44), (.004,.16,.10), .002, (0,0,q*.02))
loft(G, PAINT, [(.33,0,.60,.05,.05,2.5),(.28,0,.61,.10,.075,2.6),(.15,0,.615,.125,.085,2.8),(.02,0,.60,.10,.075,2.8),(-.06,0,.585,.07,.05,2.6)], 28, 50, sub=1); lathe(G, ALU, [(0,.022),(.030,.020),(.036,.010),(.038,0)], (0,.17,.695), (0,.1,1), 24)
loft(G, 'tecido', [(.07,0,.66,.045,.028,2.6),(.0,0,.630,.085,.045,2.8),(-.15,0,.590,.118,.050,3),(-.35,0,.598,.132,.052,3),(-.55,0,.640,.125,.045,3),(-.66,0,.672,.10,.030,2.8)], 28, 60, sub=1)
for u in (-.10,-.20,-.30,-.40,-.50): y = .59 + .0*u; add(G, sweep([(x, u, (.642 if u > -.3 else .652 + .22*max(0,-.35-u)) - .9*abs(x)**2.3) for x in [-.11 + .22*k/10 for k in range(11)]], rrect(.008,.006,.002,1), up=(0,0,1)), PLAST, 40)
TL = lambda x, t: V((x*(.105 - .035*t), -.56 - .47*t, .665 + .075*t - .035*abs(x)**2.5))
panel(G, sheet(TL, rpoly([(-1,0),(-1,.9),(-.6,1),(.6,1),(1,.9),(1,0)], .06, 3), step=.08, out=(0,0,1)), PAINT, thick=.006, gap=0)
box(G, PLAST, (0,-.985,.705), (.10,.05,.035), .010); box(G, 'luz_travao', (0,-1.012,.705), (.085,.008,.024), .004); box(G, PLAST, (0,-.995,.60), (.15,.008,.16), .006, (-.22,0,0)); box(G, 'branco', (0,-1.002,.60), (.13,.004,.13), .003, (-.22,0,0))
# carenagem da frente: máscara pintada com dois faróis, vidro em cima
FA = lambda a, y: V(((.150 + .03*smooth(1.0,.7,y))*sin(a), .47 - .33*(y-.60) + (.200 - .02*smooth(.9,1.2,y))*cos(a), y))
eyes = [rpoly([(-.52,.715),(-.52,.815),(.52,.815),(.52,.715)], .05, 5)]
panel('frente', sheet(FA, rpoly([(-1.95,.66),(-2.0,.86),(-1.55,.965),(0,.985),(1.55,.965),(2.0,.86),(1.95,.66),(.9,.60),(0,.585),(-.9,.60)], .06, 4), eyes, .05, (0,1,0)), PAINT, thick=.005)
add('frente', sheet(off(FA, .035), [(-.6,.69),(-.6,.84),(.6,.84),(.6,.69)], step=.1, out=(0,1,0)), 'painel')
for q in (-1,1): c = FA(q*.27,.765) + V((0,-.012,0)); lathe('frente', ALU, [(.032,-.02),(.038,.006),(.034,.009),(.030,-.004)], c, (q*.08,1,.02), 24); lathe('frente', 'farol', [(0,.004),(.018,.003),(.031,-.003)], c, (q*.08,1,.02), 24)
add('vidro_f', sheet(FA, rpoly([(-1.50,.972),(-1.36,1.15),(-.85,1.262),(0,1.290),(.85,1.262),(1.36,1.15),(1.50,.972),(0,.992)], .05, 4), step=.07, out=(0,1,0)), GLASS, 180)
trim('frente', PLAST, FA, rpoly([(-1.50,.972),(-1.36,1.15),(-.85,1.262),(0,1.290),(.85,1.262),(1.36,1.15),(1.50,.972),(0,.992)], .05, 4), rrect(.006,.006,.002,1))
# torre de navegação: caderno de rota em rolo, ecrã de CAP e repetidores
def screen(name, c, w, h, rx):
    R_ = M.Translation(c) @ M.Rotation(rx, 4, 'X'); box('frente', PLAST, c, (w + .026, .034, h + .026), .009, (rx,0,0)); bm = bmesh.new(); vs = [bm.verts.new(R_ @ V(p)) for p in ((-w/2,-.0185,-h/2),(w/2,-.0185,-h/2),(w/2,-.0185,h/2),(-w/2,-.0185,h/2))]
    f = bm.faces.new(vs); uv = bm.loops.layers.uv.new('UVMap')
    for l, t in zip(f.loops, ((0,0),(1,0),(1,1),(0,1))): l[uv].uv = t
    add(name, bm, name)
screen('ecra_roadbook', (0,.440,1.01), .168, .200, -.42); screen('ecra_nav', (-.062,.463,1.182), .096, .065, -.42); screen('ecra_dados', (.062,.463,1.182), .096, .060, -.42)
box('frente', CARB, (0,.505,1.120), (.15,.012,.14), .003, (-.42,0,0))
for q in (-1,1): T('frente', (q*.05,.43,.64),(q*.075,.53,.78),(q*.075,.50,1.10), r=.010, b=.05); cyl('frente', PLAST, (q*.098,.463,1.08), (q*.115,.463,1.08), .016, 14); box('frente', CARB, (q*.10,.49,.95), (.006,.07,.24), .002)
for k, m in enumerate(('vermelho','laranja','verde')): cyl('frente', m, (-.04+.04*k,.395,.885), (-.04+.04*k,.385,.890), .008, 10)
lathe('frente', PLAST, [(0,0),(.030,0),(.034,.010),(.028,.026),(0,.030)], (0,.515,1.262), (0,0,1), 20)

# ---------------------------------------------------------------- balança, corrente, amortecedor
g = 'balanca'
for q in (-1,1): add(g, sweep(fillet([(q*.10,-.13,.035),(q*.105,-.30,.045),(q*.100,-.60,.010),(q*.095,B-.03,0)], .05, 4), rrect(.030,.062,.010,2), up=(1,0,0), scale=lambda t: 1.15-.35*t), ALU, 45); box(g, PLAST, (q*.095,B,.0), (.030,.085,.045), .006); cyl(g, STEEL, (q*.06,B,0), (q*.122,B,0), .014, 12)
box(g, ALU, (0,-.27,.045), (.20,.07,.06), .015); cyl(g, STEEL, (-.11,B,0), (.11,B,0), .011, 12)
teeth = [( .100 + (.006 if k % 2 else -.002)) for k in range(96)]; panel(g, from_grid([[(-.073, B + r*cos(2*pi*k/96), r*sin(2*pi*k/96)) for k, r in enumerate(rr)] for rr in ([.070]*96, teeth)], closed_v=True), 'anel', thick=.006, gap=0, bevel=0)
for s in (-1,1): a = V((-.073,-.06,.07+s*.032)); b = V((-.073,B,s*.100)); n = 46; [box(g, STEEL if k % 2 else PLAST, a.lerp(b, (k+.5)/n), (.012,(b-a).length/n*.86,.013), .002, (math.atan2(b.z-a.z, b.y-a.y) + pi,0,0)) for k in range(n)]
box(g, PLAST, (-.073,-.40,.075), (.026,.34,.012), .004, (.06,0,0)); box(g, PLAST, (-.073,B+.10,-.085), (.030,.10,.035), .008)
T(G, (0,-.13,.44),(0,-.19,.10), r=.030, m=ALU, b=0); add(G, sweep([V((0,-.13,.43)).lerp(V((0,-.185,.14)), t/110) + V((.040*cos(t*.42),.040*sin(t*.42),0)) for t in range(111)], ring(.0058,6)), 'mola_cor', 60)

# ---------------------------------------------------------------- piloto sentado: tronco, membros soltos para o jogo dobrar e uma versão inteira para longe
exec(open(os.path.join(HERE, 'membros.py')).read())
def torso(g, lv):
    P = [(0,-.23,.72),(0,-.25,.88),(0,-.215,1.03),(0,-.155,1.15),(0,-.09,1.285),(-.175,-.13,1.165),(.175,-.13,1.165),(-.10,-.205,.70),(.10,-.205,.70)]
    add(g, skin(P, [(0,1),(1,2),(2,3),(3,4),(3,5),(3,6),(0,7),(0,8)], levels=lv, radii=[(.150,.115),(.145,.105),(.165,.115),(.125,.095),(.058,.058),(.080,.075),(.080,.075),(.095,.09),(.095,.09)]), 'fato', 180)
torso('tronco', 2)
# colete rígido e mochila de água
rows = [[(x*(.150 + .02*k*(k<3)), (-.128 + .026*k + (-.050)*abs(x)**2), .90 + .088*k) for x in (-1,-.6,0,.6,1)] for k in range(4)]; add('tronco', modify(mesh(outward(from_grid([[(x, y+.01, z) for x, y, z in r] for r in rows]))), ('SUBSURF', dict(levels=2, render_levels=2)), ('SOLIDIFY', dict(thickness=.012))), PLAST, 60)
box('tronco', PLAST, (0,-.355,1.03), (.24,.10,.33), .045, (-.28,0,0), 4); box('tronco', 'laranja', (0,-.408,1.065), (.16,.012,.05), .005, (-.28,0,0))
for q in (-1,1): add('tronco', sweep(fillet([(q*.10,-.31,1.18),(q*.105,-.165,1.255),(q*.105,-.035,1.13),(q*.12,-.09,.96),(q*.15,-.21,.90)], .05, 4), rrect(.036,.008,.002,1)), 'cinto', 50)
helmet('piloto_cabeca', 0)
for o in GROUPS['piloto_cabeca']: o.data.transform(M.Translation((0,.085,.205)))
def thigh(g): return add(g, skin([(-.02,0,0),(.10,0,0),(.30,0,0),(.43,0,0)], [(0,1),(1,2),(2,3)], [(.085,.082),(.088,.084),(.070,.068),(.058,.058)]), 'fato', 180)
def shin(g):
    o = [add(g, skin([(0,0,0),(.10,-.006,0),(.20,-.008,0)], [(0,1),(1,2)], [(.060,.058),(.062,.060),(.055,.055)]), 'fato', 180)]
    o.append(add(g, skin([(.13,-.004,0),(.30,-.004,0),(.415,.0,0),(.445,.07,0),(.455,.165,0)], [(0,1),(1,2),(2,3),(3,4)], [(.064,.062),(.056,.054),(.052,.046),(.038,.044),(.030,.042)]), PLAST, 180)); o.append(box(g, 'painel', (.487,.055,0), (.022,.27,.088), .010))
    for x in (.20,.27,.34): o.append(box(g, ALU, (x,.02,.055), (.018,.05,.012), .003))
    o.append(add(g, skin([(-.03,.045,0),(.05,.060,0),(.16,.052,0)], [(0,1),(1,2)], [(.036,.040),(.032,.040),(.022,.030)]), PLAST, 180)); return o
thigh('perna_cima'); shin('perna_baixo')
# pose inteira, só para os níveis de longe
torso('piloto_longe', 1)
def put(o, a, b): a, b = V(a), V(b); o.data.transform(M.Translation(a) @ V((1,0,0)).rotation_difference(b-a).to_matrix().to_4x4())
for q in (-1,1):
    hip, kn, an = (q*.105,-.20,.70), (q*.265,.15,.47), (q*.20,-.12,.075); put(thigh('piloto_longe'), hip, kn); [put(o, kn, an) for o in shin('piloto_longe')]
    add('piloto_longe', skin([(q*.19,-.12,1.16),(q*.40,-.06,1.0),(q*.38,.19,.90),(q*.375,.27,.865)], [(0,1),(1,2),(2,3)], [.062,.052,.040,.036], 1), 'fato', 180)

def decalques():
    for q in (-1,1):
        D = (-q,0,0); decal(['corpo'], 'marca', (q,.24,.47), (.30,.15), D); decal(['corpo'], 'numero', (q,-.47,.50), (.20,.14), D); decal(['frente'], 'rota27', (q*.5,.44,.80), (.15,.06), D)
    decal(['frente'], 'numero', (0,1,.905), (.18,.125), (0,-1,0)); decal(['garfo'], 'marca', (0,F+.10,1), (.11,.16), (0,0,-1), (0,-1,0))
SPARES = []
exec(open(os.path.join(HERE, 'saida.py')).read())
