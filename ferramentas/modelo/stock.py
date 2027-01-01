"""Xistral Longo: todo-o-terreno de série, cinco portas. Silhueta do carro do dono do jogo; marca e pormenores inventados.
python stock.py saida.glb [cena.blend]"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from base import *
from chapa import *
random.seed(27)
WB, TR, R, W = 1.3625, .79, .405, .27
AY, AR = .03, .515
PAINT, CARB, PLAST, RUB, ALU, STEEL, GLASS = 'pintura', 'carbono', 'plastico', 'borracha', 'aluminio', 'aco', 'vidro'
RIM, BLOCKS, SPARES = (10, .0275, .148, -.034), 30, [((0, 0, 0), .93, False)]
NOSE, TAIL = 2.06, -2.13

# ---------------------------------------------------------------- superfícies
_x = curve((-.06,.775),(.02,.800),(.20,.820),(.44,.828),(.56,.832),(.62,.822),(.72,.812),(.79,.802),(1.06,.760),(1.365,.704),(1.42,.694),(1.48,.674),(1.53,.610))
_y = curve((-.06,-.06),(1.365,1.365),(1.42,1.42),(1.48,1.474),(1.53,1.506))
_fx = curve((-.06,.775),(.02,.800),(.20,.820),(.44,.828),(.54,.832),(.60,.824),(.66,.816),(.70,.802),(.74,.772),(.77,.735))
_fy = curve((-.06,-.06),(.64,.64),(.70,.697),(.74,.728),(.77,.738))
def drop(u): t = max(0, (u - .70)/(NOSE - .70)); return -.100*t - .065*t**3      # o capô desce bem para a frente
def flare(u, y):
    """Guarda-lamas largos: aba plana à volta da cava, que à frente segue até ao farol."""
    k = 1
    for c in (WB, -WB):
        dx, dy = u - c, max(y - AY, 0) * .96; k *= 1 - smooth(AR + .150, AR + .045, math.hypot(dx, dy))
    b = 1 - k * (1 - smooth(WB + .05, WB + .48, u) * .86) * (1 - smooth(-WB - .25, -WB - .55, u) * .42)
    return .068 * b * smooth(.70, .585, y - .0)
RC = .09; T2 = TAIL + RC - RC*pi/2      # canto de trás: daqui para trás, `u` mede-se ao longo do arco
def SC(u, s):
    y = _y(s); th = max(0, min(pi/2, (TAIL + RC - u)/RC)); k = RC*(1 - cos(th))
    return V((_x(s) + flare(u, s) - k - .012 * smooth(.3, .74, u) * smooth(.9, 1.4, s), u if th == 0 else TAIL + RC - RC*sin(th), y))
def bon_y(x, u):
    a = abs(x); return .795 + drop(u) - (.055 - .024*smooth(1.2, NOSE, u)) * (a/.735)**3 + .018 * smooth(.60, .50, a - .05*(u - .7)) * smooth(.74, .95, u) * smooth(NOSE, 1.55, u)
def SF(u, s):
    k = smooth(.25, .77, s); return V((_fx(s) + flare(u, s) * (1 - .0) - .018 * smooth(1.85, NOSE, u), u, _fy(s) + (bon_y(.735, u) - .738) * k))
def roof_y(x, u): return 1.552 - .046 * (abs(x) / .610)**2.4 - .030 * smooth(-.25, .36, u) * smooth(.66, .40, abs(x)) - .020 * smooth(-1.6, -2.1, u) * smooth(.66, .40, abs(x))
def ST(x, u): return V((x, u, roof_y(x, u) + .003 * sum(smooth(.022, .008, abs(abs(x) - c)) for c in (.14, .40)) * smooth(-.42, -.5, u) * smooth(-2.0, -1.9, u)))
def SB(x, u): return V((x, u, bon_y(x, u)))
def nose_u(x, y): return NOSE - .055 * (abs(x)/.80)**2.4 - .035 * smooth(.40, .62, y)
def SN(x, y): return V((x, nose_u(x, y), y))
def rear_u(x, y): return TAIL + .018 * (abs(x)/.76)**2 + .075 * smooth(.74, 1.5, y)**1 * ((y - .74)/.74 if y > .74 else 0)
def SR(x, y): return V((x, rear_u(x, y), y))

# ---------------------------------------------------------------- flancos
A_LOW, A_TOP = (.745, .79), (.335, 1.425)      # montante da frente, no plano do flanco
def pillar(s): t = (s - A_LOW[1]) / (A_TOP[1] - A_LOW[1]); return A_LOW[0] + (A_TOP[0] - A_LOW[0]) * t
RT = 1.53
def arch_pts(c, y0, y1, back=False):
    """Arco da cava, da frente para trás, entre duas alturas."""
    a0, a1 = math.degrees(math.asin(max(-1, (y0 - AY)/AR))), 180 - math.degrees(math.asin(max(-1, (y1 - AY)/AR))); return arc((c, AY), AR, a0, a1, 30)
SILL = .035
def at_y(u, y):
    """Parâmetro do guarda-lamas que cai à altura `y` (a chapa baixa para a frente)."""
    a, b = -.05, .77
    for _ in range(30): m = (a + b)/2; a, b = (m, b) if SF(u, m).z < y else (a, m)
    return a
front = rpoly([(.752,.752,0), (.752,SILL,0)] + arch_pts(WB, .30, SILL)[::-1] + [(2.00,.27,.01), (2.00,at_y(2.0,.334),0), (1.842,at_y(1.842,.338),0), (1.842,at_y(1.842,.556),0), (1.90,at_y(1.90,.566),0), (1.96,at_y(1.96,.585),.01), (1.975,.765,0), (1.5,.768,0), (.9,.768,0)], 0)
d1 = rpoly([(.748,SILL,.02), (.748,.79,.02), (pillar(1.405),1.405,.05), (-.262,1.405,.03), (-.262,SILL,.02)], .02)
w1 = rpoly([(pillar(.838)-.075,.838,.03), (pillar(1.368)-.07,1.368,.06), (-.185,1.368,.04), (-.185,.838,.03)], .03, 5)
ar = arch_pts(-WB, SILL, SILL)
lim = [p for p in ar if p[0] > -1.03 and p[1] < .44]
d2 = rpoly([(-.270,SILL,.02), (-.270,1.405,.03), (-1.035,1.405,.05), (-1.035,lim[-1][1]+.02,.02)] + lim[::-1], 0)
w2 = rpoly([(-.335,.838), (-.335,1.368), (-.765,1.368), (-.765,.838)], .03, 5)
w2b = rpoly([(-.800,.838), (-.800,1.368), (-.965,1.368,.05), (-.965,.838)], .025, 5)
quarter = rpoly([(-1.043,1.405,.02), (-1.043,lim[-1][1]+.02,0)] + [p for p in ar if p[1] >= lim[-1][1] or p[0] < -WB] + [(-1.93,.10,.02), (T2,.16,0), (T2,1.405,0)], 0)
w3 = rpoly([(-1.115,.842), (-1.115,1.368), (-1.515,1.368), (-1.515,.842)], .05, 6)
w3b = rpoly([(-1.545,.842), (-1.545,1.368), (-2.00,1.368,.10), (-2.035,.842,.06)], .05, 6)
rail = rpoly([(pillar(1.40)-.005,1.400,0), (T2,1.400,0), (T2,RT,0), (.318,RT,0)], 0)
GW = {'porta_': (w1,), 'tras': (w2, w2b), 'lado': (w3, w3b)}
for q, n in ((-1,'e'), (1,'d')):
    m = (lambda S: S) if q > 0 else mirror; o = (q, 0, .15)
    panel('corpo', sheet(m(SF), front, step=.030, out=o), PAINT)
    panel('porta_' + n, sheet(m(SC), d1, [w1], .055, o), PAINT)
    panel('corpo', sheet(m(SC), d2, [w2, w2b], .036, o), PAINT)
    panel('corpo', sheet(m(SC), quarter, [w3, w3b], .032, o), PAINT)
    cap = lambda u, s, m=m: m(SC)(u, s) + V((q*.014*smooth(1.53,1.49,s)*smooth(.34,.10,u), 0, 0))
    panel('tejadilho', sheet(cap, rail, step=.05, out=o), PAINT, gap=.0, thick=.016)
    for g, hs in (('porta_' + n, (w1,)), ('corpo', (w2, w2b, w3, w3b))):
        for h in hs:
            add(g, sheet(off(m(SC), -.007 * q), h, step=.08, out=o), GLASS, 180)
            trim(g, RUB, off(m(SC), .001 * q), h, rrect(.014, .012, .004, 2))
    # friso de borracha a meio da porta, puxadores e calha do tejadilho
    for a, b, g in ((.72,-.24,'porta_' + n), (-.29,-.86,'corpo')):
        add(g, sweep([m(SC)(a + (b-a)*k/12, .365) + V((q*.003,0,0)) for k in range(13)], rrect(.012,.036,.004,2), up=(0,0,1)), PLAST, 50)
    add('corpo', sweep([m(SF)(a, .365) + V((q*.003,0,0)) for a in (.765,.79,.81)], rrect(.012,.036,.004,2), up=(0,0,1)), PLAST, 50)
    for u, g in ((-.13,'porta_' + n), (-.90,'corpo')):
        p = m(SC)(u, .655); box(g, PLAST, p + V((q*-.005,0,0)), (.016,.150,.066), .012); box(g, PLAST, p + V((q*.005,.0,.012)), (.014,.130,.034), .006)
    cyl('porta_' + n, STEEL, m(SC)(-.215,.60) - V((q*.003,0,0)), m(SC)(-.215,.60) + V((q*.004,0,0)), .011, 14, .001)
    # lábio de borracha das cavas
    for S_, c, a, b in ((SF, WB, 32, 180), (SC, -WB, 1, 176)):
        add('corpo', sweep([m(S_)(c + (AR+.004)*cos(math.radians(a + (b-a)*k/30)), AY + (AR+.004)*sin(math.radians(a + (b-a)*k/30))) for k in range(31)], rrect(.026,.020,.007,2)), PAINT, 50)
    # cava: tambor e fundo
    for c in (WB, -WB):
        add('corpo', from_grid([[(q*x, c + (AR+.004)*cos(a), AY + (AR+.004)*sin(a)) for x in (.47,.70,.885)] for a in [math.radians(-6 + 192*k/26) for k in range(27)]], flip=q < 0), PLAST, 60)
        add('corpo', from_grid([[(q*.47, c + r*cos(a), AY + r*sin(a)) for r in (.02, AR+.006)] for a in [math.radians(-8 + 196*k/22) for k in range(23)]], flip=q > 0), PLAST, 60)
    # estribo largo com piso estriado
    L = [(.80,.02),(.74,-.045),(.55,-.055),(-.62,-.055),(-.78,-.045),(-.84,.02)]
    add('corpo', sweep(fillet([(q*.855, u, y) for u, y in L], .06, 4), rrect(.125,.032,.010,2), up=(0,0,1)), PLAST, 45)
    for k in range(5): box('corpo', RUB, (q*(.812 + k*.022), -.035, -.036), (.010, 1.12, .006), .002)
    for u in (.5,0,-.5): box('corpo', STEEL, (q*.70,u,-.055), (.26,.05,.02), .004)
    # palas
    for c, y0, alt in ((WB - AR - .012, .06, .32), (-WB - AR - .012, .10, .23)):
        bm = bmesh.new(); bmesh.ops.create_grid(bm, x_segments=7, y_segments=7, size=.5); bm.transform(M.Translation((q*.80, c, y0 + .015 - alt/2)) @ M.Rotation(pi/2, 4, 'X') @ M.Diagonal((.25,alt,1,1)))
        for v in bm.verts: v.co.y -= .05*((y0 + .02 - v.co.z)/.36)**2 + .004*sin(v.co.x*45)
        add('corpo', modify(mesh(bm), ('SOLIDIFY', dict(thickness=.006))), RUB, 40)
    # espelho grande, preto, com braço
    c = V((q*.955,.60,.935)); g = 'porta_' + n; bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.scale(bm, vec=(.20,.11,.165), verts=bm.verts)
    for v in bm.verts:
        if v.co.y > 0: v.co.x *= .74; v.co.z *= .74
    me = modify(mesh(bm), ('BEVEL', dict(width=.03, segments=4, limit_method='NONE'))); me.transform(M.Translation(c)); add(g, me, PLAST, 50)
    box(g, PLAST, (q*.835,.615,.875), (.10,.055,.045), .012, (0,q*.25,0)); box(g, PLAST, (q*.79,.60,.865), (.03,.13,.10), .012, (0,-q*.2,0))
    n_ = (V((-.38,-.12,1.13)) - c).normalized() + V((0,-1,.02)); n_.normalize(); s_ = n_.cross(V((0,0,1))).normalized(); t_ = s_.cross(n_)
    for mt, w_, h_, d in ((PLAST,.184,.148,.0585), ('espelho',.166,.130,.0610)):
        bm = bmesh.new(); bm.faces.new([bm.verts.new(c + s_*x + t_*y + V((0,-1,0))*d) for x, y in rrect(w_, h_, .026, 5)]); bm.normal_update()
        if next(iter(bm.faces)).normal.dot(n_) < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
        add(g, bm, mt, 40)
    # pisca lateral
    box('corpo', 'laranja', m(SF)(.815,.585) + V((q*.003,0,0)), (.012,.055,.026), .005)

# ---------------------------------------------------------------- tejadilho, para-brisas e traseira
rt = [(x*.610, .345 - .035*abs(x)**3) for x in [-1 + k/8 for k in range(17)]]
panel('tejadilho', sheet(ST, rt + [(.610, TAIL+.05), (-.610, TAIL+.05)], step=.055, out=(0,0,1)), PAINT, gap=.001)
ws_low = [(-.755,.700,.790),(-.60,.775,.800),(-.30,.815,.806),(0,.838,.808),(.30,.815,.806),(.60,.775,.800),(.755,.700,.790)]
ws_top = [(-.655,.300,1.420),(-.54,.325,1.462),(-.27,.345,1.482),(0,.350,1.487),(.27,.345,1.482),(.54,.325,1.462),(.655,.300,1.420)]
add('vidro_f', outward(patch(ws_low, ws_top, 28, 10, .016, (0,1,.6))), GLASS, 180)
for L in (ws_low, ws_top): add('corpo', sweep(catmull(L, 24), rrect(.024,.018,.006,2)), RUB, 60)
for q in (-1,1): add('corpo', sweep([(q*.768,.715,.772),(q*.744,.60,.94),(q*.704,.455,1.18),(q*.662,.305,1.425),(q*.640,.262,1.455)], rrect(.055,.050,.016)), PAINT, 40)
# torpedo com grelha e escovas
cow = patch([(-.765,.72,.755),(-.4,.885,.762),(0,.905,.764),(.4,.885,.762),(.765,.72,.755)], ws_low, 24, 3, 0); add('corpo', outward(cow), PLAST, 60)
for x0, x1 in ((.06,-.50),(.56,.02)):
    f = curve((-.755,.700),(-.30,.815),(0,.838),(.30,.815),(.755,.700)); P = [(x0 + (x1-x0)*t, f(x0 + (x1-x0)*t) - .012 - .035*t, .822 + .03*t) for t in (0,.25,.5,.75,1)]
    cyl('corpo', PLAST, (x0, f(x0)+.02, .79), (x0, f(x0)+.01, .832), .013, 12); tube('corpo', PLAST, P, .0065, 8, .03); tube('corpo', RUB, [(a, b-.004, c-.008) for a, b, c in P[1:]], .005, 6, .03)
RW = rpoly([(-.615,.865),(-.555,1.375),(.555,1.375),(.615,.865)], .07, 6); gate = [(-.555,.245),(-.555,.655),(-.700,.70),(-.700,.84),(-.605,1.425),(.605,1.425),(.700,.84),(.700,.70),(.555,.655),(.555,.245)]
panel('traseira', sheet(SR, rpoly(gate, .05, 5), [RW], .055, (0,-1,0)), PAINT)
panel('traseira', sheet(SR, [(-.740,.14),(-.742,.80),(-.625,1.44),(.625,1.44),(.742,.80),(.740,.14)], [rpoly(gate, .05, 5)], .055, (0,-1,0)), PAINT, gap=.001)
# vidro com moldura preta larga
add('traseira', sheet(off(SR, .006), RW, step=.09, out=(0,-1,0)), GLASS, 180); trim('traseira', RUB, off(SR, -.001), RW, rrect(.018,.014,.005,2)); trim('traseira', PLAST, off(SR, .003), rpoly([(-.585,.895),(-.528,1.347),(.528,1.347),(.585,.895)], .05, 6), rrect(.058,.003,.001,1))
# a tampa do tejadilho faz pala por cima do vidro
panel('tejadilho', sheet(lambda x, t: V((x, TAIL+.05 - .075*math.sin(min(t,1)*pi/2), roof_y(x, TAIL+.05) - .010*t - .085*max(0, t-.35)**1.5)), [(-.615,0),(.615,0),(.66,1.25),(-.66,1.25)], step=.07, out=(0,-.4,1)), PAINT, gap=0)
tube('traseira', PLAST, [(.36,-2.118,.93),(.37,-2.128,1.0),(.385,-2.092,1.22)], .008, 8, .03); box('traseira', PLAST, (.36,-2.13,.90), (.06,.03,.06), .01)
box('traseira', 'luz_travao', (0,-2.095,1.405), (.24,.02,.018), .005)
# farolins altos na esquina: vermelho, âmbar, vermelho, com grelha preta
for q in (-1,1):
    def TL(a, y):
        # acompanha a chapa: face de trás, canto redondo e um pouco do flanco, 1 cm por fora
        c = SC(T2, y); Lf = c.x - .575
        if a <= Lf: return V((q*(.575 + a), c.y - .010, y))
        u = T2 + a - Lf; p = SC(u, y); th = max(0, min(pi/2, (TAIL + RC - u)/RC)); return V((q*(p.x + .010*cos(th)), p.y - .010*sin(th), y))
    for y0, y1, mt in ((.312,.425,'luz_travao'),(.430,.528,'laranja'),(.533,.648,'luz_presenca')): panel('traseira', sheet(TL, rpoly([(0,y0),(.38,y0),(.38,y1),(0,y1)], .008, 2), step=.02, out=(q*.5,-1,0)), mt, thick=.022, gap=0)
    trim('traseira', PLAST, TL, rpoly([(-.004,.306),(.384,.306),(.384,.654),(-.004,.654)], .014, 3), rrect(.018,.018,.005,1), step=.02)
    for y in (.368,.4275,.4795,.5305,.590): add('traseira', sweep([TL(.38*k/16, y) + V((q*.004,-.006,0)) for k in range(17)], rrect(.010,.008,.002,1)), PLAST, 50)
# puxador, dobradiças e chapa do número (sem matrícula)
box('traseira', PLAST, (-.375,-2.146,.455), (.35,.012,.30), .012); box('traseira', 'branco', (-.375,-2.156,.43), (.31,.006,.140), .003); box('traseira', PLAST, (-.375,-2.160,.565), (.28,.03,.028), .008); box('traseira', PLAST, (-.62,-2.150,.72), (.14,.016,.05), .008)
for y in (.34,.72): box('traseira', PLAST, (.690,-2.145,y + .06), (.05,.045,.075), .010)
# suplente na porta, descaído para a direita, com capa de lona
SP = V((.27,-2.385,.64)); SR_ = .392
lathe('traseira', 'painel', [(.0,.0),(.10,-.004),(.26,-.006),(SR_-.035,-.002),(SR_-.008,.018),(SR_+.002,.05),(SR_+.004,.13),(SR_-.002,.205),(SR_-.03,.228),(.20,.232),(0,.232)], SP + V((0,-.085,0)), (0,1,0), 56, 50)
for d in (.028,.200): lathe('traseira', RUB, [(SR_-.004,d-.006),(SR_+.008,d),(SR_-.004,d+.006)], SP + V((0,-.085,0)), (0,1,0), 56, 60)
cyl('traseira', STEEL, SP + V((0,.13,0)), SP + V((0,.255,0)), .06, 16)
for a in (.5,2.1,3.7,5.3): tube('traseira', PLAST, [SP + V((0,.145,0)), SP + V((.17*cos(a),.24,.20*sin(a)))], .016, 8, 0)

for k in range(40):
    a = 2*pi*k/40; d = V((cos(a),0,sin(a))); tube('traseira', 'painel', [SP + d*(SR_+.002) + V((0,-.055,0)), SP + d*(SR_+.006) + V((0,.03,0)), SP + d*(SR_-.002) + V((0,.118,0))], .0045, 5, .03)
# ---------------------------------------------------------------- capô e frente
be = [(.735,.765),(.735,1.4),(.727,1.8),(.705,1.985),(.60,2.012),(.30,2.032),(0,2.038)]
bo = be + [(-x, u) for x, u in be[-2::-1]] + [(-.40,.882),(0,.902),(.40,.882)]
SCO = rpoly([(-.335,1.05),(-.335,1.13),(-.085,1.13),(-.085,1.05)], .02, 3)
panel('capot', sheet(SB, bo, [SCO], .05, (0,0,1)), PAINT)
# tomada de ar do lado do condutor, com boca preta virada para a frente
def SS(x, u):
    e = smooth(.165, .125, abs(x + .21)) * smooth(.86, 1.02, u); return V((x, u, bon_y(x, u) + .002 + .046 * e))
panel('capot', sheet(SS, rpoly([(-.375,.86),(-.375,1.12),(-.045,1.12),(-.045,.86)], .03, 4), step=.022, out=(0,0,1)), PAINT, thick=.006, gap=0)
xs = [-.375 + .33*k/24 for k in range(25)]
add('capot', from_grid([[V((x, 1.095, bon_y(x,1.095) - .01)), V((x, 1.095, bon_y(x,1.095) + .046*smooth(.165,.125,abs(x+.21))))] for x in xs]), PLAST)
add('capot', sweep([V((x, 1.121, bon_y(x,1.121) + .002 + .046*smooth(.165,.125,abs(x+.21)))) for x in xs], rrect(.014,.010,.003,2)), PAINT, 50)
for k in range(2): box('capot', PLAST, (-.21,1.112,bon_y(.21,1.11) + .014 + k*.014), (.25,.01,.003), .001)
box('corpo', 'painel', (0,.82,.69), (1.44,.44,.02), .004)
box('corpo', 'painel', (0,.90,.585), (1.40,.02,.37), .004)      # antepara: sem ela via-se por baixo do capô
box('corpo', PLAST, (-.21,1.08,.66), (.30,.16,.02), .004)
# grelha de cinco lâminas entre os faróis
NT = [(.800,.290),(.800,.47),(.790,.530),(.735,.588),(.60,.606),(.30,.618),(0,.621)]
HL = rpoly([(.452,.352),(.446,.440),(.452,.558),(.728,.552),(.728,.345),(.56,.338)], .03, 4)
panel('frente', sheet(SN, NT + [(-x, y) for x, y in NT[-2::-1]], [rpoly([(-.436,.395),(-.436,.560),(.436,.560),(.436,.395)], .015, 3), HL, [(-x, y) for x, y in HL][::-1]], .045, (0,1,0)), PAINT, gap=.002)
add('frente', sheet(off(SN, .07), [(-.45,.38),(-.45,.575),(.45,.575),(.45,.38)], step=.1, out=(0,1,0)), PLAST)
# grelha preta: três travessas largas e divisórias
for y, h in ((.405,.018),(.452,.026),(.506,.026),(.552,.016)): add('frente', sweep([SN(x, y) + V((0,-.006,0)) for x in [-.436 + .872*j/16 for j in range(17)]], rrect(.034,h,.006,2), up=(0,0,1)), PLAST, 40)
for x in (-.25,.25): box('frente', PLAST, (x, 2.022,.478), (.016,.03,.16), .003)
box('frente', PLAST, (0,2.030,.478), (.115,.03,.16), .01)
# emblema próprio: três ondas de vento
for k in range(3): add('frente', sweep([V((-.055 + .011*j + .012*k, 2.049, .462 + .020*k + .007*sin(j*.9))) for j in range(9)], rrect(.008,.009,.003,1)), 'vermelho', 50)
for q in (-1,1):
    m = (lambda S: S) if q > 0 else mirror
    add('frente', sheet(off(m(SN), .004*q), HL, step=.06, out=(0,1,0)), GLASS, 180); trim('frente', PLAST, off(m(SN), -.001*q), HL, rrect(.010,.010,.003,1))
    # ótica: parábola larga e espelhada, lâmpada ao centro
    add('frente', sheet(lambda x, y: m(SN)(x, y) + V((0,-.008 - .080*math.sqrt(max(0, 1 - min(1, ((x-.588)/.152)**2 + ((y-.447)/.122)**2)*.97)),0)), HL, step=.020, out=(0,1,0)), 'otica', 60)
    c = V((q*.588, 1.950,.447)); lathe('frente', 'farol', [(0,.046),(.030,.040),(.046,.022),(.048,0)], c, (0,1,0), 24); lathe('frente', ALU, [(.050,0),(.058,.030),(.053,.032),(.049,.004)], c, (0,1,0), 24)
    # luz de canto clara, dividida a meio, a dar a volta ao guarda-lamas
    def IC(a, y):
        t = max(0, min(1, a/.20)); u = nose_u(.738, y) + .004; u += (1.848 - u)*t**2; k = math.sin(t*pi/2); x = SF(u, at_y(u, y)).x + .002
        return V((q*(.738 + (x - .738)*k), u, y))
    for y0, y1, mt in ((.345,.446,'otica'),(.452,.552,'otica')): panel('frente', sheet(IC, rpoly([(0,y0),(.20,y0+.008),(.20,y1-.004),(0,y1)], .010, 3), step=.02, out=(q,1,0)), mt, thick=.02, gap=0)
    trim('frente', PLAST, IC, rpoly([(-.004,.340),(.204,.348),(.204,.552),(-.004,.557)], .014, 3), rrect(.010,.010,.003,1), step=.02)

def bumper(g, L, prof, mat=PLAST, n=40):
    """Para-choques: perfil (fora, altura) varrido em planta."""
    L = catmull(L, n); rows = []; s_ = 1 if L[n//2].y > 0 else -1
    for i, p in enumerate(L):
        d = (L[min(i+1, n)] - L[max(i-1, 0)]).normalized(); o = V((d.y, -d.x, 0)); o = -o if o.dot(V((p.x*.9, s_*1.0, 0))) < 0 else o
        rows.append([p + o*a + V((0,0,b)) for a, b in prof])
    return add(g, outward(from_grid(rows)), mat, 45)
# para-choques da cor do carro: cantos com três frisos e nevoeiro quadrado embutido
CP = [(-.10,.305),(-.01,.312),(.030,.300),(.040,.280),(.040,.262),(.032,.256),(.040,.250),(.040,.226),(.032,.220),(.040,.214),(.040,.06),(.030,-.01),(.0,-.06),(-.10,-.075)]
for q in (-1,1):
    bumper('frente', [(q*.47,2.120,0),(q*.62,2.105,0),(q*.78,2.060,0),(q*.872,1.97,0),(q*.890,1.835,0)], CP, PAINT, 24)
    c = V((q*.625,2.140,.150)); box('frente', PLAST, c, (.150,.03,.112), .014, (0,0,-q*.12)); box('frente', 'painel', c + V((0,.010,0)), (.126,.02,.088), .012, (0,0,-q*.12)); lathe('frente', 'farol', [(0,.026),(.020,.024),(.034,.016)], c, (q*.1,1,0), 20); lathe('frente', ALU, [(.032,.012),(.038,.024),(.041,.018)], c, (q*.1,1,0), 20)
    cyl('frente', PLAST, (q*.52,2.115,.30), (q*.52,2.115,.350), .024, 12, .006)
    # montantes largos que sobem até debaixo da grelha
    add('frente', sweep(fillet([(q*.415,2.10,-.050),(q*.415,2.212,-.010),(q*.415,2.232,.10),(q*.415,2.228,.30),(q*.405,2.165,.395),(q*.38,2.04,.405)], .07, 6), rrect(.046,.100,.016,3), up=(1,0,0)), PAINT, 45)
# miolo saliente: travessa de cima, rasgo, painel da chapa e lábio com cinco bocas
def CB(x, y): return V((x, 2.178 + .022*(1-(x/.42)**2) - .05*smooth(.02,-.07,y), y))
panel('frente', sheet(CB, rpoly([(-.38,-.075),(-.38,.305),(.38,.305),(.38,-.075)], .01, 2), [rpoly([(-.36,.232),(-.36,.262),(.36,.262),(.36,.232)], .01, 3), *[rpoly([(x-.05,-.050),(x-.056,.024),(x+.056,.024),(x+.05,-.050)], .012, 3) for x in (-.33,-.165,0,.165,.33)]], .05, (0,1,0)), PAINT, thick=.02, gap=0)
box('frente', 'painel', (0,2.10,.10), (.80,.02,.36), .01); box('frente', PAINT, (0,2.14,.312), (.78,.09,.022), .008)
for q in (-1,1): box('frente', ALU, (q*.33,2.165,-.012), (.080,.03,.040), .008); tube('frente', STEEL, [(q*.40,2.03,-.06),(q*.40,2.15,-.085),(q*.40,2.175,-.055),(q*.40,2.14,-.03)], .012, 10, .03)
# barra de luz de dois módulos, entre os montantes
for q in (-1,1):
    c = V((q*.175,2.165,.352)); box('frente', PLAST, c, (.250,.050,.050), .008); box('frente', ALU, c + V((0,.021,0)), (.232,.012,.036), .005)
    for k in range(4): lathe('frente', 'farol', [(0,.003),(.011,.002),(.0165,-.002)], c + V((-.084 + k*.056,.028,0)), (0,1,0), 14)
    for k in range(6): box('frente', PLAST, c + V((-.11 + k*.044,-.030,0)), (.006,.02,.044), .002)
    box('frente', PLAST, c + V((0,0,-.034)), (.03,.03,.03), .006)
box('frente', PLAST, (0,2.198,.145), (.50,.016,.118), .005); box('frente', 'branco', (0,2.208,.145), (.48,.006,.100), .002)
# proteção inferior com nervuras
rows = [[(x*w, u, y) for x in (-1,-.5,0,.5,1)] for u, y, w in ((2.10,-.05,.42),(2.03,-.11,.46),(1.75,-.15,.48),(1.10,-.16,.46))]; panel('frente', outward(from_grid(rows)), ALU, thick=.008, gap=0)
for k in range(4): x = -.30 + .2*k; tube('frente', ALU, [(x,2.10,-.06),(x,2.03,-.122),(x,1.75,-.162)], .007, 6, .05)

# ---------------------------------------------------------------- para-choques de trás, reboque, antenas
# grande, da cor do carro, com degrau preto em cima e luzes nos cantos
RB = [(-.895,-1.86,0),(-.890,-2.02,0),(-.84,-2.15,0),(-.60,-2.215,0),(-.3,-2.222,0),(0,-2.224,0),(.3,-2.222,0),(.60,-2.215,0),(.84,-2.15,0),(.890,-2.02,0),(.895,-1.86,0)]
bumper('traseira', RB, [(-.14,.285),(.0,.292),(.034,.276),(.040,.235),(.030,.226),(.030,.205),(.040,.196),(.042,.06),(.030,.0),(.0,-.045),(-.12,-.05)], PAINT, 60)
box('traseira', RUB, (0,-2.175,.290), (1.34,.11,.012), .004)
for k in range(5): box('traseira', RUB, (0,-2.14 - k*.018,.298), (1.30,.008,.006), .002)
for q in (-1,1): box('traseira', PLAST, (q*.63,-2.245,.115), (.235,.03,.085), .010, (0,0,q*.14)); box('traseira', 'luz_presenca', (q*.68,-2.256,.115), (.11,.012,.060), .005, (0,0,q*.14)); box('traseira', 'laranja', (q*.575,-2.262,.115), (.09,.012,.060), .005, (0,0,q*.10))
box('traseira', 'painel', (.02,-2.258,.125), (.20,.014,.085), .01); box('traseira', PLAST, (.02,-2.262,.125), (.11,.014,.05), .012)
box('traseira', STEEL, (0,-2.14,-.075), (.95,.06,.06), .008); box('traseira', STEEL, (0,-2.24,-.075), (.07,.20,.05), .008); cyl('traseira', STEEL, (0,-2.33,-.055), (0,-2.33,-.005), .014, 12); lathe('traseira', STEEL, [(0,-.026),(.018,-.018),(.026,0),(.018,.018),(0,.026)], (0,-2.33,.020), (0,0,1), 18)
for x, h, r in ((.42,.62,.0024),): cyl('tejadilho', RUB, (x,-1.75,roof_y(x,-1.75)-.004), (x,-1.75,roof_y(x,-1.75)+.045), .017, 12, .004, .008); cyl('tejadilho', PLAST, (x,-1.75,1.52), (x,-1.83,1.52+h), r, 6, 0)

# ---------------------------------------------------------------- por baixo: quadro, eixo traseiro, transmissão, escape
for q in (-1,1):
    tube('corpo', PLAST, [(q*.36,1.95,.10),(q*.38,1.2,.06),(q*.42,.6,-.02),(q*.42,-.75,-.02),(q*.40,-1.30,.20),(q*.40,-2.10,.14)], .036, 4, .15)
for u, y in ((1.75,.08),(.55,-.02),(-.25,-.02),(-.85,.0),(-1.95,.14)): box('corpo', PLAST, (0,u,y), (.80,.07,.05), .008)
box('corpo', STEEL, (0,.42,.0), (.28,.75,.20), .05); box('corpo', STEEL, (-.18,.10,.0), (.18,.30,.18), .04)
cyl('corpo', STEEL, (0,.06,.01), (0,-1.28,.0), .032, 14); cyl('corpo', STEEL, (.17,.10,-.01), (.17,1.28,.0), .026, 12)
lathe('corpo', ALU, [(0,-.14),(.06,-.13),(.10,-.06),(.12,0),(.10,.06),(.06,.13),(0,.14)], (.10,WB,.0), (1,0,0), 18); box('corpo', ALU, (.08,WB,.0), (.16,.24,.16), .03)
tube('corpo', STEEL, [(.28,1.0,.10),(.30,.4,-.03),(.30,-.7,-.03),(.50,-1.15,.16),(.52,-1.75,.10),(.60,-2.17,-.02)], .028, 12, .10); lathe('corpo', STEEL, [(0,-.24),(.07,-.235),(.085,-.20),(.085,.20),(.07,.235),(0,.24)], (.30,-.25,-.05), (0,1,0), 20)
box('corpo', PLAST, (-.30,-.45,.01), (.42,.80,.16), .04); box('corpo', 'painel', (0,-.20,.085), (1.50,2.00,.02), .004); box('corpo', 'painel', (0,-1.72,.28), (1.30,.80,.02), .004); box('corpo', 'painel', (0,.74,.42), (1.50,.02,.68), .004)
box('corpo', 'painel', (0,1.35,.36), (.90,1.1,.40), .05); box('corpo', 'painel', (0,1.95,.42), (1.05,.03,.24), .01)

# ---------------------------------------------------------------- habitáculo próprio: forros, gaiola, bagageira
CAB = dict(caderno=-.055, x=.38, mover=(0, -.075), gaiola=False, casca=False)
IN = 'interior'
box(IN, 'painel', (0,-.10,.10), (1.52,1.66,.02), .004); box(IN, CARB, (0,.715,.45), (1.50,.02,.70), .004); box(IN, 'painel', (0,.0,.17), (.28,1.5,.16), .03)
grow = lambda h, d: [( x + d*(1 if x > sum(p[0] for p in h)/len(h) else -1), y + d*(1 if y > sum(p[1] for p in h)/len(h) else -1)) for x, y in h]
for q in (-1,1):
    m = (lambda S: S) if q > 0 else mirror; inn = off(m(SC), -.030*q)
    add(IN, sheet(inn, [(.735,.10),(.735,.80),(.345,1.39),(-2.06,1.39),(-2.06,.62),(-.95,.62),(-.95,.10)], [grow(h, .012) for h in (w1,w2,w2b,w3,w3b)], .09, (-q,0,0)), 'painel', 60)
    box(IN, 'tecido', (q*.755,.12,.50), (.04,.80,.26), .02); box(IN, PLAST, (q*.735,.15,.60), (.06,.40,.05), .015)
    # arco de segurança
    tube(IN, 'gaiola', [(q*.70,.62,.10),(q*.715,.60,.80),(q*.60,.22,1.36),(q*.60,-.40,1.385),(q*.60,-1.30,1.385),(q*.58,-1.95,.60)], .021, 12, .09)
    tube(IN, 'gaiola', [(q*.71,-.42,.10),(q*.715,-.43,.80),(q*.605,-.44,1.385)], .021, 12, .07); tube(IN, 'gaiola', [(q*.70,.60,.55),(q*.73,.10,.36),(q*.71,-.42,.26)], .019, 12, .07); tube(IN, 'gaiola', [(q*.70,-.43,.95),(q*.60,-1.30,1.385)], .019, 12, 0)
    lathe(IN, 'espuma', [(.02,0),(.029,.006),(.029,.44),(.02,.446)], (q*.696,.555,.865), V((q*.60,.22,1.36)) - V((q*.715,.60,.80)), 14, 60)
for a, b in (((-.60,-.44,1.385),(.60,-.44,1.385)),((-.60,.22,1.36),(.60,.22,1.36)),((-.70,-.43,.72),(.70,-.43,.72)),((-.60,-.44,1.385),(.66,-1.55,.55)),((.60,-.44,1.385),(-.66,-1.55,.55))): tube(IN, 'gaiola', [a, b], .020, 12, 0)
add(IN, sheet(lambda x, u: V((x, u, roof_y(x, u) - .034)), [(-.60,.29),(.60,.29),(.60,-2.02),(-.60,-2.02)], step=.14, out=(0,0,-1)), 'tecido', 60)
# atrás: caixa de ferramentas, segunda suplente deitada, macaco, extintor
box(IN, CARB, (0,-1.25,.34), (1.30,1.30,.02), .004); SPARES = [((0, -1.42, .47), .93, False)]
box(IN, ALU, (-.40,-.78,.47), (.44,.30,.24), .012); box(IN, PLAST, (.40,-.78,.45), (.40,.30,.20), .02); lathe(IN, 'vermelho', [(0,-.19),(.05,-.18),(.06,-.14),(.06,.14),(.05,.18),(.02,.19),(0,.22)], (.30,-.52,.45), (1,0,0), 18)
tube(IN, 'laranja', [(-.44,-1.42,.36),(-.42,-1.42,.62),(.42,-1.42,.62),(.44,-1.42,.36)], .010, 6, .05)
box(IN, PLAST, (0,.36,1.368), (.20,.03,.055), .012)   # espelho interior

# tudo o que está acima da cintura baixa 5,5 %: com pneus maiores, o carro ficava alto demais ao lado das fotografias
for v_ in GROUPS.values():
    for o in v_:
        for v in o.data.vertices:
            if v.co.z > .83: v.co.z = .83 + (v.co.z - .83) * .945

def decalques():
    for q, s in ((-1,'e'),(1,'d')):
        D = (-q,0,0); decal(['porta_' + s], 'numero', (q,.22,.595), (.38,.27), D); decal(['corpo'], 'letras', (q,-1.58,.760), (.56,.070), D); decal(['corpo'], 'duna', (q,-.62,.520), (.28,.095), D); decal(['porta_' + s], 'rali', (q,.22,.175), (.60,.12), D)
    decal(['traseira'], 'capa', (.27,-3,.645), (.53,.53), (0,1,0)); decal(['traseira'], 'letras', (-.375,-3,.625), (.20,.030), (0,1,0))
    decal(['traseira'], 'rota27', (-.375,-3,.43), (.29,.095), (0,1,0)); decal(['frente'], 'rota27', (0,3,.145), (.40,.085), (0,-1,0)); decal(['vidro_f'], 'rali', (0,1.2,1.425), (.80,.05), (0,-1,-.9))

# eixo rígido de trás: tubo, diferencial e manga
cyl('eixo_t', PLAST, (-.70,0,0), (.70,0,0), .042, 18); lathe('eixo_t', ALU, [(0,-.15),(.07,-.14),(.13,-.06),(.145,0),(.13,.06),(.07,.14),(0,.15)], (.08,0,0), (0,1,0), 24); box('eixo_t', PLAST, (.08,.12,.0), (.12,.10,.12), .03)
for q in (-1,1): tube('eixo_t', PLAST, [(q*.48,.02,-.05),(q*.44,.62,.0)], .024, 10, 0); cyl('eixo_t', PLAST, (q*.60,0,-.02), (q*.60,0,.07), .05, 14)

for n in ('mecanica.py', 'cabina.py', 'saida.py'): exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), n)).read())
