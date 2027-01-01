"""Penedal P10: camião de assistência rápida 4×4, cabina avançada, três tripulantes. python camiao.py saida.glb [cena.blend]"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from base import *
from chapa import *
random.seed(35)
WB, TR, R, W = 2.15, 1.05, .625, .38
F, B = 2.20, -2.10
PAINT, CARB, PLAST, RUB, ALU, STEEL, GLASS = 'pintura', 'carbono', 'plastico', 'borracha', 'aluminio', 'aco', 'vidro'
RIM, BLOCKS, SPARES = (10, .024, .152, -.03), 26, [((0, .80, 1.22), .97, True, 1)]
CAB = dict(x=.62, largo=1.52, mover=(2.12, .815), gaiola=False, casca=False, consola=False, caderno=-.235, navegadores=(.62, .03)); IN = 'interior'
def T(*p, r=.03, g='corpo', m=PLAST, b=.1, n=12): tube(g, m, list(p), r, n, b)

# ---------------------------------------------------------------- cabina: uma só superfície, da frente ao flanco, dobrada no canto
RC, FLAT = .17, 1.01; S1 = FLAT + RC*pi/2; BACK = S1 + 3.28 - RC - 1.12           # s: comprimento ao longo da chapa, desde o meio da frente
def CS(s, y):
    q = -1 if s < 0 else 1; a = abs(s); lean = smooth(1.30, 1.42, y); hw = 1.185 - .075*max(0, (y-1.48)/.9)**1.3 + .012*smooth(.5,.8,y); U = 3.28 - .235*max(0, (y-1.36)/1.0)**1.1 + .020*smooth(1.0,1.25,y)*smooth(1.42,1.36,y)
    if a <= FLAT: x, u = a*(hw-RC)/FLAT, U + .030*(1-(a/FLAT)**2)
    elif a < S1: t = (a-FLAT)/RC; x, u = hw - RC + RC*math.sin(t), U - RC + RC*math.cos(t)
    else: x, u = hw, U - RC - (a-S1)
    return V((q*x, u, y))
su = lambda u: S1 + 3.11 - u
# frente: para-brisas de uma peça, grelha grande, tampa
WIN = rpoly([(-1.02,1.47),(-1.00,2.27),(1.00,2.27),(1.02,1.47)], .09, 6); GR = rpoly([(-.66,.70),(-.72,1.16),(.72,1.16),(.66,.70)], .05, 5)
panel('frente', sheet(CS, [(-1.10,.50),(-1.10,1.365),(1.10,1.365),(1.10,.50)], [GR], .055, (0,1,0)), PAINT)
panel('corpo', sheet(CS, [(-1.10,1.37),(-1.10,2.38),(1.10,2.38),(1.10,1.37)], [WIN], .05, (0,1,0)), PAINT, gap=0)
add('vidro_f', sheet(off(CS, -.006), WIN, step=.09, out=(0,1,0)), GLASS, 180); trim('corpo', RUB, CS, WIN, rrect(.030,.014,.005,2))
# grelha: favo escuro atrás de cinco travessas, com o nome ao alto
add('frente', sheet(off(CS, .07), [(-.76,.66),(-.76,1.2),(.76,1.2),(.76,.66)], step=.15, out=(0,1,0)), 'painel')
for i in range(25):
    for j in range(8):
        x, y = -.72 + .06*i + .03*(j % 2), .73 + .056*j
        if inside(GR, x, y): add('frente', sweep([CS(x + .027*cos(a), y + .031*sin(a)) + V((0,-.035,0)) for a in [pi/6 + pi*k/3 for k in range(6)]], rrect(.006,.014,.002,1), closed=True), PLAST, 30)
for k in range(4): y = .775 + .105*k; add('frente', sweep([CS(-.69 - .0*k + 1.38*j/14, y) + V((0,-.004,0)) for j in range(15)], rrect(.040,.030,.008,2), up=(0,0,1)), PLAST, 40)
trim('frente', PLAST, CS, GR, rrect(.034,.024,.007,2)); box('frente', 'branco', (0,3.335,1.265), (.80,.006,.115), .003)
for q in (-1,1):
    n = 'e' if q < 0 else 'd'; S = lambda s, y, q=q: CS(q*s, y); o = (q,.3,0)
    AR = [(su(F) + .80*cos(a), .80*sin(a), 0) for a in [pi*k/26 for k in range(27)]]                       # cava da roda da frente
    fl, fr = su(F) - .80, su(F) + .80
    door = rpoly([(su(3.02),.86),(su(3.02),1.50),(su(2.90),2.30),(su(1.74),2.30),(su(1.74),.86)], .05, 5); win = rpoly([(su(2.94),1.50),(su(2.83),2.20),(su(1.84),2.20),(su(1.84),1.44),(su(2.50),1.44)], .06, 5)
    low = [(1.105,.50,0),(1.105,2.38,0),(BACK,2.38,0),(BACK,.42,0),(fr+.02,.42,0),(fr,.0,0)][:-1] + [(a, max(y,.50), 0) for a, y, _ in AR if y > .30] + [(fl-.02,.50,0)]
    low = [p for k, p in enumerate(low) if k == 0 or (V(p)-V(low[k-1])).length > 1e-4]
    panel('corpo', sheet(S, low, [door, rpoly([(su(1.62),1.62),(su(1.62),2.14),(su(1.28),2.14),(su(1.28),1.62)], .05, 4)], .055, o), PAINT, gap=.001)
    panel('porta_' + n, sheet(S, door, [win], .05, o), PAINT); add('porta_' + n, sheet(off(S, -.006*q), win, step=.1, out=o), GLASS, 180); trim('porta_' + n, RUB, S, win, rrect(.022,.012,.004,2))
    # persiana de arejamento atrás da porta
    add('corpo', sheet(off(S, .02*q), [(su(1.64),1.60),(su(1.64),2.16),(su(1.26),2.16),(su(1.26),1.60)], step=.2, out=o), 'painel')
    for k in range(9): add('corpo', sweep([S(su(1.60 - .30*j/3), 1.66 + .055*k) + V((-q*.006,0,0)) for j in range(4)], rrect(.034,.008,.003,1), up=(q*.6,0,1)), PLAST, 40)
    add('corpo', sweep([S(a, y) + V((q*.018,0,0)) for a, y, _ in AR if y > .34], rrect(.085,.030,.010,3)), PLAST, 50)
    box('porta_' + n, PLAST, S(su(1.86),1.22) + V((q*.008,0,0)), (.024,.18,.055), .010); tube('porta_' + n, PLAST, [S(su(1.69),1.0) + V((q*.0,0,0)), S(su(1.69),1.02) + V((q*.05,0,0)), S(su(1.69),1.95) + V((q*.055,0,0)), S(su(1.69),1.97)], .014, 10, .03)
    for y in (.52,.70): box('corpo', ALU, (q*1.10,3.02-.02,y-.12), (.20,.26,.020), .004)
    # espelhos altos em braço duplo
    c = V((q*1.42,3.04,1.86)); box('porta_' + n, PLAST, c, (.23,.085,.40), .035, seg=4); box('porta_' + n, PLAST, c + V((0,0,-.30)), (.21,.08,.15), .03, seg=4)
    box('porta_' + n, 'espelho', c + V((0,-.044,.0)), (.20,.004,.35), .002, (0,0,-q*.10)); box('porta_' + n, 'espelho', c + V((0,-.042,-.30)), (.18,.004,.12), .002, (0,0,-q*.10))
    for y in (1.52,2.10): T(CS(q*(su(2.99)), y), V((q*1.30,3.05,y)), V((q*1.42,3.04,y)), V((q*1.42,3.04,1.80)), g='porta_' + n, r=.015, b=.05)
    # farol de três módulos no para-choques
    box('frente', PLAST, (q*.90,3.44,.30), (.42,.06,.22), .025, (0,0,-q*.10))
    for k in range(3): c = (q*(.785 + .115*k), 3.484 - .012*k, .32); d = (q*.10,1,0); lathe('frente', ALU, [(.040,-.01),(.050,.016),(.045,.019),(.038,.004)], c, d, 24); lathe('frente', 'farol', [(0,.012),(.024,.010),(.039,.003)], c, d, 24)
    box('frente', 'laranja', (q*.90,3.474,.232), (.32,.010,.026), .005, (0,0,-q*.10))
    add('frente', sweep([(q*.48 + .055*cos(a), 3.50, .02 + .055*sin(a)) for a in [2*pi*k/20 for k in range(20)]], rrect(.024,.020,.006), closed=True), 'laranja', 60)
# costas e tejadilho com cantos redondos
add('corpo', outward(from_grid([[(x, 1.12 , y) for x in (-1.17,-.6,0,.6,1.17)] for y in (.45,1.2,1.9)] + [[(x*.945, 1.12, 2.38) for x in (-1.17,-.6,0,.6,1.17)]])), PAINT)
def RF(x, u):
    dx, dy = max(0, abs(x) - .93), max(0, abs(u - 2.06) - .80); e = min(1, math.hypot(dx, dy)/.18); return V((x, u, 2.375 + .125*math.sqrt(max(0, 1 - e**2.4))))
panel('tejadilho', sheet(RF, rpoly([(-1.108,3.045),(1.108,3.045),(1.108,1.10),(-1.108,1.10)], .165, 8), step=.045, out=(0,0,1)), PAINT, thick=.02, gap=0)
box('tejadilho', PLAST, (0,3.14,2.44), (1.96,.20,.022), .008, (-.30,0,0))
box('tejadilho', PLAST, (0,2.86,2.545), (1.60,.07,.095), .016); box('tejadilho', ALU, (0,2.893,2.545), (1.56,.012,.072), .005)
for k in range(16):
    for r_ in (-1,1): lathe('tejadilho', 'farol', [(0,.004),(.017,.003),(.026,-.002)], (-.72 + .096*k,2.902,2.545 + r_*.019), (0,1,0), 10)
box('tejadilho', PAINT, (0,1.70,2.56), (.86,.85,.15), .05, seg=4); box('tejadilho', 'painel', (0,2.128,2.56), (.70,.012,.095), .006)
for x, h in ((-.85,1.0),(.85,.75)): cyl('tejadilho', RUB, (x,1.45,2.48), (x,1.45,2.54), .02, 12, .004, .010); cyl('tejadilho', PLAST, (x,1.45,2.53), (x,1.36,2.53+h), .0032, 6, 0)
for x in (-.45,.45): cyl('corpo', PLAST, (x,3.285,1.40), (x,3.33,1.415), .018, 12); tube('corpo', PLAST, [(x,3.33,1.415),(x + .2,3.315,1.45),(x + .55,3.300,1.46)], .008, 8, .04); tube('corpo', RUB, [(x + .05,3.305,1.452),(x + .40,3.302,1.462),(x + .74,3.27,1.470)], .007, 8, .1)

# ---------------------------------------------------------------- para-choques de aço com barra e guincho
add('frente', sweep(fillet([(-1.20,3.02,.28),(-1.14,3.36,.28),(-.6,3.44,.28),(.6,3.44,.28),(1.14,3.36,.28),(1.20,3.02,.28)], .15, 6), rrect(.10,.34,.04,4)), PLAST, 45)
panel('frente', outward(from_grid([[(x*w, u, y) for x in (-1,-.5,0,.5,1)] for u, y, w in ((3.44,.11,.92),(3.34,-.03,.86),(2.9,-.13,.66))])), ALU, thick=.012, gap=0)
T((-.62,3.44,.14),(-.62,3.56,.24),(-.60,3.54,.62),(.60,3.54,.62),(.62,3.56,.24),(.62,3.44,.14), g='frente', r=.032); T((0,3.50,.16),(0,3.545,.62), g='frente', r=.024, b=0)
for x in (-.34,.34): c = (x,3.60,.47); lathe('frente', PLAST, [(0,-.07),(.07,-.065),(.100,-.01),(.104,.016),(.096,.022),(.090,.008)], c, (0,1,.02), 32); lathe('frente', 'farol', [(0,.006),(.04,.007),(.088,.004)], c, (0,1,.02), 32); cyl('frente', STEEL, (x,3.58,.38), (x,3.54,.62), .012, 8)
box('frente', 'painel', (0,3.47,.28), (.52,.06,.13), .01); cyl('frente', STEEL, (-.20,3.485,.28), (.20,3.485,.28), .040, 18)

# ---------------------------------------------------------------- quadro, depósitos, escape
for q in (-1,1):
    box('corpo', PLAST, (q*.42,-.05,.30), (.09,6.45,.20), .012)
    lathe('corpo', ALU, [(0,-.62),(.20,-.62),(.235,-.60),(.24,-.57),(.24,.57),(.235,.60),(.20,.62),(0,.62)], (q*.84,-.10,.28), (0,1,0), 32)
    for u in (-.50,-.10,.30): add('corpo', sweep([(q*.84 + .246*cos(a), u, .28 + .246*sin(a)) for a in [2*pi*k/28 for k in range(28)]], rrect(.006,.045,.002,1), up=(0,1,0), closed=True), PLAST, 50)
    cyl('corpo', PLAST, (q*.84,.25,.50), (q*.84,.25,.545), .05, 18)
    for k in range(3): box('corpo', ALU, (q*1.10,.10,.57 - .0*k), (.16,1.0,.014), .003)
    T((q*.44,F+.36,.40),(q*.62,F+.34,.74), r=.03, b=0); T((q*.44,B-.36,.40),(q*.62,B-.34,.74), r=.03, b=0)
    box('corpo', PLAST, (q*.44,F,.38), (.08,1.5,.05), .01); box('corpo', PLAST, (q*.44,B,.38), (.08,1.5,.05), .01)
for u in (3.0,1.2,.2,-.9,-3.1): box('corpo', PLAST, (0,u,.30), (.80,.10,.16), .01)
box('corpo', STEEL, (0,1.85,.55), (.66,1.20,.50), .06); box('corpo', STEEL, (0,.75,.28), (.44,.75,.40), .07); cyl('corpo', STEEL, (0,.4,.18), (0,B,.05), .045, 14); cyl('corpo', STEEL, (.1,.9,.16), (.1,F,.05), .04, 14)
tube('corpo', STEEL, [(.35,1.5,.55),(.62,1.0,.52),(.98,.99,.58),(1.06,.98,1.2),(1.06,.95,2.34),(1.10,.86,2.48)], .055, 16, .14); lathe('corpo', ALU, [(.066,-.5),(.072,-.49),(.072,.49),(.066,.5)], (1.06,.965,1.60), (0,0,1), 20)
for k in range(14): cyl('corpo', PLAST, (1.10,.98,1.16 + .066*k), (1.135,.985,1.16 + .066*k), .007, 6, 0)
tube('corpo', PLAST, [(-.3,1.5,.80),(-.80,1.0,.95),(-1.0,.93,1.5),(-1.0,.93,2.1)], .09, 16, .14); box('corpo', PLAST, (-1.0,.93,2.25), (.32,.26,.38), .05, seg=3)
for k in range(5): box('corpo', 'painel', (-1.0,1.062,2.12 + .06*k), (.26,.008,.022), .002)

# ---------------------------------------------------------------- caixa de trás: laterais de chapa, lona sobre arcos
X0, U0, U1, YB, YL, YT = 1.20, .42, -3.20, .80, 1.42, 2.50
box('traseira', PLAST, (0,(U0+U1)/2,.72), (2.36,U0-U1,.10), .012)
for q in (-1,1):
    S = lambda u, y, q=q: V((q*(X0 + .0*y), u, y)); ar = [(B + .76*cos(a), .76*sin(a)+.02) for a in [pi*k/20 for k in range(21)]]
    add('traseira', sweep([V((q*1.19, u, max(y,.20))) for u, y in ar if y > .16], rrect(.10,.035,.012,3)), PLAST, 50)
    for a0, a1 in ((U0,-.38),(-.38,-1.29),(-1.29,-2.24),(-2.24,U1)):
        panel('traseira', sheet(S, rpoly([(a0-.012,YB),(a0-.012,YL),(a1+.012,YL),(a1+.012,YB)], .03, 3), step=.18, out=(q,0,0)), PAINT, thick=.03)
        for y in (.95,1.27): box('traseira', PLAST, (q*(X0+.008),a1+.07,y), (.022,.06,.10), .006)
    # arrumos por baixo, à frente e atrás da roda
    for a, b_ in ((.40,-.62),(-3.12,-2.92)): panel('traseira', sheet(S, rpoly([(a,.30 if a > 0 else .36),(a,.765),(b_-.55 if a > 0 else b_,.765),(b_-.55 if a > 0 else b_,.30 if a > 0 else .36)], .03, 3), step=.15, out=(q,0,0)), PAINT, thick=.02) if a < 0 else None
    for u, y in ((F-.86,.30),(B-.84,.34)):
        bm = bmesh.new(); bmesh.ops.create_grid(bm, x_segments=6, y_segments=8, size=.5); bm.transform(M.Translation((q*1.05,u,y-.20)) @ M.Rotation(pi/2, 4, 'X') @ M.Diagonal((.40,.52,1,1)))
        for v in bm.verts: v.co.y -= .06*((y + .06 - v.co.z)/.52)**2 + .006*sin(v.co.x*30)
        add('corpo', modify(mesh(bm), ('SOLIDIFY', dict(thickness=.010))), RUB, 40)
hoops = [U0-.02,-.48,-1.38,-2.28,U1+.02]
def LO(t, u):
    """Lona: t de −1 a 1 por cima da caixa; cede um pouco entre os arcos."""
    a = abs(t); q = -1 if t < 0 else 1; k = min(abs(u-h) for h in hoops)/.45; sag = .030*smooth(0,1,k)
    L = YT - .22 - YL + .02; P = L + .22*pi/2 + (X0-.01-.22); d = (1-a)*P
    if d < L: x, y, n = X0-.01, YL-.02 + d, (1,0)
    elif d < L + .22*pi/2: b = (d-L)/.22; x, y, n = X0-.01-.22+.22*cos(b), YT-.22+.22*sin(b), (cos(b),sin(b))
    else: x, y, n = X0-.01-.22-(d-L-.22*pi/2), YT + .03*smooth(0,1,(d-L-.22*pi/2)/.9), (0,1)
    w = .006*sin(u*9 + t*5)*smooth(.02,.3,a if a < .5 else 1-a+.02)
    return V((q*(x - n[0]*(sag + w)), u, y - n[1]*(sag + w)))
add('traseira', modify(mesh(sheet(LO, [(-1,U0),(1,U0),(1,U1),(-1,U1)], step=.075, out=None)), ('SOLIDIFY', dict(thickness=.008))), 'lona', 60)
for h in hoops: add('traseira', sweep([LO(-1 + 2*k/40, h) + V((0,0,0))*1 for k in range(41)], rrect(.016,.045,.004,1), up=(0,1,0)), 'lona', 60)
for u in (U0-.004, U1+.004): add('traseira', sheet(lambda x, y, u=u: V((x, u, y)), [(p.x, p.z, 0) for p in [LO(-1 + 2*k/30, u) for k in range(31)]], step=.2, out=(0,1 if u > 0 else -1,0)), 'lona', 40)
for q in (-1,1): # corda que prende a lona
    add('traseira', sweep([(q*(X0+.018), U0 - .05 - .1475*k, YL - .05 + (.13 if k % 2 else 0)) for k in range(25)], ring(.006,5)), PLAST, 60)
    for k in range(0,25,2): cyl('traseira', STEEL, (q*(X0+.0),U0-.05-.1475*k,YL-.05), (q*(X0+.026),U0-.05-.1475*k,YL-.05), .009, 6, 0)
# tampa de trás, luzes, barra
panel('traseira', sheet(lambda x, y: V((x, U1-.012, y)), rpoly([(-1.19,YB),(-1.19,YL),(1.19,YL),(1.19,YB)], .03, 3), step=.2, out=(0,-1,0)), PAINT, thick=.03)
for x in (-.8,.8): box('traseira', PLAST, (x,U1-.02,YL-.03), (.05,.03,.10), .006); tube('traseira', PLAST, [(x,U1-.01,2.25),(x,U1-.018,1.30)], .010, 6, 0)
T((-1.15,U1-.02,.16),(1.15,U1-.02,.16), g='traseira', r=.05, b=0)
for q in (-1,1):
    T((q*.42,U1+.10,.28),(q*.42,U1-.02,.17), g='traseira', r=.035, b=0); box('traseira', PLAST, (q*.90,U1-.04,.55), (.46,.07,.17), .02); box('traseira', STEEL, (q*.5,U1,.60), (.06,.06,.22), .008)
    for k, m in enumerate(('luz_travao','luz_presenca','laranja')): box('traseira', m, (q*(.77 + .135*k),U1-.078,.55), (.115,.014,.115), .010)
    box('traseira', 'luz_travao', (q*1.10,U1-.02,2.30), (.05,.03,.16), .01)
# eixos rígidos e molas: o jogo levanta-os e inclina-os com as rodas
for g, s in (('eixo_f',-1),('eixo_t',1)):
    cyl(g, PLAST, (-.86,0,0), (.86,0,0), .075, 20); lathe(g, STEEL, [(0,-.24),(.10,-.23),(.19,-.12),(.215,0),(.19,.12),(.10,.23),(0,.24)], (.1*s,0,0), (0,1,0), 28)
    for q in (-1,1): box(g, PLAST, (q*.46,0,.07), (.13,.22,.06), .01); cyl(g, STEEL, (q*.80,0,0), (q*.87,0,0), .12, 20)
    if s < 0: cyl(g, STEEL, (-.82,-.24,-.02), (.82,-.24,-.02), .026, 12)
for k in range(4): L = .74 - .14*k; add('feixe', sweep([(0, L*(j/6-1), -1 + (1 - abs(j/6-1)*L/.74)*0 + (abs(j/6-1)*L/.74)**2 - .035*k*1.6 + .05) for j in range(13)], rrect(.085,.045,.006,1), up=(0,0,1)), STEEL, 40)
for q in (-1,1): cyl('feixe', STEEL, (-.055,q*.74,.05), (.055,q*.74,.05), .035, 12)
# ---------------------------------------------------------------- por dentro
box(IN, 'painel', (0,2.10,.84), (2.14,1.85,.02), .004); box(IN, 'painel', (0,1.17,1.55), (2.10,.02,1.5), .004); box(IN, 'painel', (.0,1.75,.98), (.42,1.0,.28), .05); box(IN, 'tecido', (0,2.05,2.34), (1.95,1.75,.02), .006); box(IN, CARB, (0,3.05,1.10), (2.10,.02,.60), .005)
for q in (-1,1):
    add(IN, sheet(lambda s, y, q=q: CS(q*s, y) - V((q*.035,0,0)), [(su(2.98),.86),(su(2.98),1.42),(su(1.16),1.42),(su(1.16),.86)], step=.2, out=(-q,0,0)), 'painel', 60); box(IN, 'tecido', (q*1.120,2.15,1.24), (.03,.9,.18), .012)
    G_ = lambda *p, r=.026: tube(IN, 'gaiola', list(p), r, 12, .1)
    G_((q*1.07,2.98,.86),(q*1.07,2.98,1.50),(q*.99,2.78,2.28),(q*.99,1.25,2.28),(q*1.02,1.22,.86)); G_((q*1.07,1.72,.86),(q*1.06,1.72,1.50),(q*.99,1.70,2.28))
for a, b in (((-.99,1.70,2.28),(.99,1.70,2.28)),((-.99,2.76,2.28),(.99,2.76,2.28)),((-.99,1.25,2.26),(1.02,1.25,.95)),((.99,1.25,2.26),(-1.02,1.25,.95))): tube(IN, 'gaiola', [a, b], .024, 12, 0)
tube(IN, ALU, [(-.27,2.35,1.0),(-.27,2.38,1.3),(-.28,2.36,1.5)], .012, 12, .06); lathe(IN, PLAST, [(0,-.02),(.022,0),(.026,.03),(.018,.055),(0,.06)], (-.28,2.36,1.49), (0,0,1), 16)
lathe(IN, 'vermelho', [(0,-.20),(.055,-.195),(.066,-.15),(.066,.15),(.055,.195),(.02,.21),(0,.24)], (.33,1.32,1.10), (0,0,1), 20)

def decalques():
    for q, s in ((-1,'e'),(1,'d')):
        D = (-q,0,0); decal(['porta_' + s], 'numero', (q*1.5,2.36,1.16), (.66,.46), D); decal(['traseira'], 'marca', (q*1.6,-.85,1.92), (1.50,.50), D, n=24); decal(['traseira'], 'numero', (q*1.6,-2.45,1.95), (.90,.62), D, n=18)
        decal(['traseira'], 'rota27', (q*1.5,-.84,1.11), (.80,.24), D); decal(['traseira'], 'duna', (q*1.5,.02,1.11), (.70,.24), D); decal(['traseira'], 'mare', (q*1.5,-1.76,1.11), (.84,.24), D); decal(['traseira'], 'alisio', (q*1.5,-2.72,1.11), (.80,.24), D)
    decal(['frente'], 'marca', (0,3.7,1.265), (.66,.10), (0,-1,0)); decal(['vidro_f'], 'rali', (0,3.6,2.205), (1.60,.10), (0,-1,0), n=20); decal(['tejadilho'], 'numero', (0,2.42,3.2), (.55,.38), (0,0,-1), (0,1,0)); decal(['traseira'], 'rali', (0,-3.6,1.11), (1.50,.36), (0,1,0), n=20)
for n in ('mecanica.py', 'cabina.py', 'saida.py'): exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), n)).read())
