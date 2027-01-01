"""Nortada T3: protótipo leve de chassis tubular, motor central atrás. python challenger.py saida.glb [cena.blend]"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from base import *
from chapa import *
random.seed(31)
WB, TR, R, W = 1.35, .915, .405, .26; DU = .05      # eixos em u = +1,40 e −1,30
F, B = 1.40, -1.30
AY = .03
PAINT, CARB, PLAST, RUB, ALU, STEEL, GLASS = 'pintura', 'carbono', 'plastico', 'borracha', 'aluminio', 'aco', 'vidro'
BLOCKS = 32; CAB = dict(x=.30, mover=(.10, -.205), gaiola=False, casca=False); IN = 'interior'
at = lambda S, q: S if q > 0 else mirror(S)

# ---------------------------------------------------------------- casco central: estreito, em cunha, portas altas
_w = curve((-1.0,.655),(-.6,.690),(.0,.705),(.6,.690),(1.1,.560),(1.70,.400))             # meia largura na cintura
_b = curve((-1.0,.800),(-.5,.790),(.2,.745),(.72,.690),(1.2,.555),(1.60,.395),(1.84,.255))  # altura da cintura
def SIDE(u, t):
    """t: 0 em baixo, 1 na cintura; barriga a meia altura e vinco em baixo."""
    lo, hi = -.06 + .22*smooth(1.1, 1.8, u), _b(u); y = lo + (hi - lo)*t
    return V((_w(u) * (.90 + .115*math.sin(min(1, t*1.02)*pi*.62)) + .030*smooth(.18,.30,t)*smooth(.62,.45,t), u, y))
def TOP(k, u):
    """k: −1 a 1, de lado a lado; nervuras ao longo do nariz."""
    a = abs(k); w = SIDE(u, 1).x; return V((k*w, u, _b(u) + .050*(1 - a**2.6) + .020*smooth(.42,.50,a)*smooth(.86,.74,a)*smooth(1.75,1.2,u)))
for q, n in ((-1,'e'),(1,'d')):
    S = at(SIDE, q); o = (q,0,.2)
    door = rpoly([(.66,.10),(.70,.995),(-.34,.995),(-.42,.10)], .05, 5)
    panel('porta_' + n, sheet(S, door, step=.04, out=o), PAINT)
    panel('corpo', sheet(S, [(1.80,0),(1.80,.999),(-.96,.999),(-.96,0)], [door], .045, o), PAINT, gap=0)
    # entrada de ar do motor, recortada na ilharga
    add('corpo', sweep([S(u, t) + V((q*.006,0,0)) for u, t in rpoly([(-.50,.50),(-.50,.90),(-.86,.84),(-.86,.56)], .05, 4)], ring(.012, 8), closed=True), PLAST, 60)
    add('corpo', sheet(off(S, .004*q), rpoly([(-.50,.50),(-.50,.90),(-.86,.84),(-.86,.56)], .05, 4), step=.06, out=o), 'painel')
    for k in range(5): add('corpo', sweep([S(-.55 - .062*k, .55 + .31*j/6) + V((q*.012,0,0)) for j in range(7)], rrect(.022,.006,.002,1)), PLAST, 40)
    box('porta_' + n, PLAST, S(-.25,.80) + V((q*.004,0,0)), (.018,.13,.045), .008); box('porta_' + n, ALU, S(-.25,.80) + V((q*.014,0,.004)), (.010,.09,.016), .004)
    for u in (.5, 0): cyl('porta_' + n, PLAST, S(u,.985) + V((0,-.02,0)), S(u,.985) + V((0,.02,0)), .010, 10)
bonn = rpoly([(-.90,1.76),(.90,1.76),(.90,.80),(-.90,.80)], .04, 4)
panel('capot', sheet(TOP, bonn, [rpoly([(-.62,1.30),(-.20,1.30),(-.24,1.06),(-.60,1.06)], .03, 3), rpoly([(.62,1.30),(.20,1.30),(.24,1.06),(.60,1.06)][::-1], .03, 3)], .05, (0,0,1)), PAINT)
panel('corpo', sheet(TOP, [(-1,1.80),(1,1.80),(1,.66),(-1,.66)], [bonn], .06, (0,0,1)), PAINT, gap=0)
for q in (-1,1):
    for k in range(5): p = TOP(q*.41, 1.10 + .045*k); box('capot', CARB, p + V((0,0,-.002)), (.235 - .006*k,.034,.005), .0015, (.5,q*.06,0))
    for u in (1.66,1.20,.88): p = TOP(q*.84, u); cyl('capot', ALU, p, p + V((0,0,.004)), .011, 12, .001)
# nariz: cunha com boca, faróis de módulos numa faixa estreita
def NO(x, y): a = abs(x)/.40; return V((x, 1.93 - .13*a**2 - .30*max(0, y-.10)**1.3 - .05*smooth(.06,-.02,y), y))
panel('frente', sheet(NO, rpoly([(-.395,.02),(-.385,.265),(0,.315),(.385,.265),(.395,.02)], .02, 3), [rpoly([(-.30,.045),(-.30,.125),(.30,.125),(.30,.045)], .02, 4)], .04, (0,1,.3)), PAINT)
add('frente', sheet(off(NO, .05), [(-.33,.03),(-.33,.14),(.33,.14),(.33,.03)], step=.1, out=(0,1,0)), 'painel')
for k in range(4): add('frente', sweep([NO(-.30 + .6*j/10, .062 + .016*k) + V((0,-.012,0)) for j in range(11)], rrect(.014,.004,.001,1), up=(0,0,1)), PLAST, 40)
panel('frente', sheet(lambda k, u: TOP(k, u) + V((0,0,-.002)), [(-1,1.80),(1,1.80),(1,1.86),(-1,1.86)], step=.06, out=(0,0,1)), PAINT, gap=0)
add('frente', sheet(off(NO, -.004), rpoly([(-.36,.165),(-.35,.232),(.35,.232),(.36,.165)], .015, 3), step=.05, out=(0,1,0)), PLAST, 50)
for q in (-1,1):
    for k in range(3): c = NO(q*(.11 + .088*k), .199) + V((0,.004,0)); d = V((q*.12,1,.1)); lathe('frente', ALU, [(.030,-.01),(.034,.010),(.031,.012),(.027,0)], c, d, 6, 20); lathe('frente', 'farol', [(0,.006),(.016,.005),(.027,0)], c, d, 6, 20)
panel('frente', outward(from_grid([[(x*w, u, y) for x in (-1,-.5,0,.5,1)] for u, y, w in ((1.94,.04,.33),(1.90,-.05,.34),(1.5,-.12,.36),(.9,-.13,.52))])), ALU, thick=.008, gap=0)
# para-choques tubular com dois longos redondos
tube('frente', PLAST, [(-.40,1.66,.0),(-.42,1.95,.06),(.42,1.95,.06),(.40,1.66,.0)], .019, 12, .09); tube('frente', PLAST, [(-.30,1.72,.34),(-.27,1.985,.24),(.27,1.985,.24),(.30,1.72,.34)], .017, 12, .08)
for q in (-1,1):
    cyl('frente', PLAST, (q*.27,1.972,.07), (q*.27,1.985,.24), .015, 10)
    c = (q*.135,2.005,.305); lathe('frente', PLAST, [(0,-.055),(.05,-.05),(.070,-.01),(.073,.012),(.067,.016),(.063,.006)], c, (0,1,.02), 28); lathe('frente', 'farol', [(0,.004),(.030,.005),(.061,.003)], c, (0,1,.02), 28); cyl('frente', STEEL, (q*.135,1.99,.255), (q*.135,1.995,.235), .009, 8)
    add('frente', sweep([(q*.20 + .030*cos(a), 1.985, .02 + .030*sin(a)) for a in [2*pi*k/18 for k in range(18)]], rrect(.015,.012,.004), closed=True), 'laranja', 60)

# ---------------------------------------------------------------- guarda-lamas soltos do casco, em suportes de tubo
def wing(q, c, front):
    g = ('gl_f' if front else 'gl_t') + ('e' if q < 0 else 'd'); A0, A1 = (4, 150) if front else (22, 172)
    def FS(x, t):
        a = math.radians(A0 + (A1 - A0)*t); e = smooth(0,.14,t)*smooth(1,.86,t); r = .505 + .050*e + .030*max(0, -cos(a) if front else cos(a))*max(0, sin(a))
        r -= .075*smooth(.84,1,x)**2 + .030*smooth(.3,0,x); return V((q*(.700 + .375*x), c + r*cos(a), AY + r*sin(a)))
    s = sheet(FS, rpoly([(0,.06),(.10,0),(.9,0),(1,.06),(1,.94),(.9,1),(.10,1),(0,.94)], .02, 3), [rpoly([(.30,.40),(.30,.60),(.72,.60),(.72,.40)], .05, 4)], .055, (0,0,1))
    panel(g, s, PAINT, thick=.008, gap=0)
    for k in range(6): add(g, sweep([FS(.30 + .42*j/5, .415 + .034*k) + V((0,0,-.004)) for j in range(6)], rrect(.024,.004,.001,1)), CARB, 40)
    add(g, sweep([FS(.995, .04 + .92*k/30) + V((0,0,-.006)) for k in range(31)], rrect(.014,.030,.005,2)), PLAST, 50)
    for t in (.28,.72):
        p = FS(.25, t) + V((0,0,-.016)); tube(g, PLAST, [p, p + V((-q*.12,0,-.01)), (q*.55, c + (p.y - c)*.75, p.z - .10)], .012, 8, .05); cyl(g, ALU, FS(.25,t) + V((0,0,-.004)), FS(.25,t) + V((0,0,.005)), .012, 10, .001)
    # pala curta
    u, y = (c - .50, .18) if front else (c - .52, .10); bm = bmesh.new(); bmesh.ops.create_grid(bm, x_segments=6, y_segments=6, size=.5); bm.transform(M.Translation((q*.905,u,y-.10)) @ M.Rotation(pi/2, 4, 'X') @ M.Diagonal((.27,.30,1,1)))
    for v in bm.verts: v.co.y -= .05*((y + .05 - v.co.z)/.3)**2 + .005*sin(v.co.x*40)
    add('corpo', modify(mesh(bm), ('SOLIDIFY', dict(thickness=.006))), RUB, 40)
for q in (-1,1): wing(q, F, True); wing(q, B, False)

# ---------------------------------------------------------------- bolha da cabina
ws_low = [(-.665,.52,.735),(-.56,.70,.742),(-.30,.80,.752),(0,.83,.757),(.30,.80,.752),(.56,.70,.742),(.665,.52,.735)]
ws_top = [(-.505,.02,1.155),(-.43,.10,1.190),(-.23,.155,1.215),(0,.170,1.222),(.23,.155,1.215),(.43,.10,1.190),(.505,.02,1.155)]
rf_back= [(-.505,-.66,1.150),(-.43,-.70,1.185),(-.23,-.72,1.212),(0,-.73,1.220),(.23,-.72,1.212),(.43,-.70,1.185),(.505,-.66,1.150)]
add('vidro_f', outward(patch(ws_low, ws_top, 28, 10, .024, (0,1,.6))), GLASS, 180)
for L in (ws_low, ws_top): add('corpo', sweep(catmull(L, 24), rrect(.022,.016,.005,2)), RUB, 60)
roof = patch(rf_back, ws_top, 28, 14, .016, (0,0,1)); outward(roof)
if max(roof.faces, key=lambda f: f.calc_center_median().z).normal.z < 0: bmesh.ops.reverse_faces(roof, faces=roof.faces)
inner = roof.copy(); bmesh.ops.translate(inner, verts=inner.verts, vec=(0,0,-.022)); bmesh.ops.reverse_faces(inner, faces=inner.faces); add(IN, inner, 'tecido', 60); panel('tejadilho', roof, PAINT, thick=.018, gap=0)
for q, n in ((-1,'e'),(1,'d')):
    lo = [(q*.690,.52,.725),(q*.712,.15,.757),(q*.705,-.34,.788),(q*.680,-.70,.802)]; hi = [(q*.512,-.01,1.148),(q*.518,-.2,1.158),(q*.518,-.45,1.156),(q*.510,-.68,1.142)]
    g = patch(lo, hi, 20, 8, .018, (q,0,.3)); outward(g); cut(g, V((0,-.34,0)), V((0,1,.2))); k_ = lambda c: c.y + (c.z-0)*.2 > -.34
    add('porta_' + n, pick(g, k_), GLASS, 180); panel('corpo', pick(g, lambda c: not k_(c)), PAINT, thick=.008, gap=0); g.free()
    add('corpo', sweep(fillet([(q*.690,.545,.720),(q*.610,.27,.95),(q*.516,.02,1.160),(q*.522,-.25,1.170),(q*.518,-.50,1.166),(q*.508,-.72,1.146)], .10, 7), rrect(.050,.034,.012)), PAINT, 40)
    add('corpo', sweep([(q*.716,-.50,.79),(q*.62,-.545,.97),(q*.524,-.58,1.155)], rrect(.028,.06,.011)), PAINT, 40)
    c = V((q*.80,.43,.85)); gp = 'porta_' + n; bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.scale(bm, vec=(.21,.11,.14), verts=bm.verts)
    for v in bm.verts:
        if v.co.y > 0: v.co.x *= .70; v.co.z *= .62
    me = modify(mesh(bm), ('SUBSURF', dict(levels=3, render_levels=3))); me.transform(M.Translation(c) @ M.Diagonal((1.15,1.1,1.15,1))); add(gp, me, CARB, 180); tube(gp, PLAST, [(q*.68,.45,.76),(q*.74,.44,.81),(q*.78,.44,.84)], .011, 8, .03)
    n_ = (V((-.30,-.02,1.0)) - c).normalized() + V((0,-1,.02)); n_.normalize(); s_ = n_.cross(V((0,0,1))).normalized(); t_ = s_.cross(n_)
    for mt, w_, h_, d in ((PLAST,.170,.112,.062),('espelho',.154,.098,.0645)):
        bm = bmesh.new(); bm.faces.new([bm.verts.new(c + s_*x + t_*y + V((0,-1,0))*d) for x, y in rrect(w_, h_, .032, 5)]); bm.normal_update()
        if next(iter(bm.faces)).normal.dot(n_) < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
        add(gp, bm, mt, 40)
cyl('corpo', PLAST, (0,.815,.75), (0,.80,.79), .014, 12); tube('corpo', PLAST, [(0,.80,.787),(.20,.775,.790),(.42,.715,.785)], .006, 8, .04); tube('corpo', RUB, [(.08,.795,.780),(.34,.745,.778),(.54,.665,.768)], .005, 8, .1)
# tomada de ar do tejadilho, larga e baixa, e barra de luzes
def SC_(k, u): h = .010 + .105*smooth(-1.18,-.30,u)*smooth(.10,-.10,u)**.5; e = 1 - smooth(.72,1,abs(k))**2; return V((k*(.17 + .07*smooth(-1.1,-.1,u)), u, 1.205 - .06*smooth(-.72,-1.2,u) + h*e))
panel('tejadilho', sheet(SC_, [(-1,.06),(1,.06),(1,-1.15),(-1,-1.15)], step=.06, out=(0,0,1)), PAINT, thick=.01, gap=0)
box('tejadilho', 'painel', (0,.02,1.245), (.42,.01,.085), .003)
for k in range(3): box('tejadilho', PLAST, (0,.05,1.232 + k*.022), (.44 - .02*k,.025,.004), .001)
for x, h in ((-.34,.55),(.34,.36)): cyl('tejadilho', RUB, (x,-.60,1.19), (x,-.60,1.235), .015, 12, .004, .007); cyl('tejadilho', PLAST, (x,-.60,1.23), (x,-.66,1.23+h), .0023, 6, 0)

# ---------------------------------------------------------------- traseira: chassis tubular à vista, motor, suplente deitada e aba
T = lambda *p, r=.019, g='traseira', m=PLAST: tube(g, m, list(p), r, 12, .07)
for q in (-1,1):
    T((q*.50,-.72,1.14),(q*.47,-1.10,.98),(q*.42,-1.66,.62),(q*.40,-1.72,.16),(q*.40,-1.0,-.02),(q*.52,-.72,-.06)); T((q*.66,-.95,.78),(q*.52,-1.28,.62),(q*.41,-1.70,.40)); T((q*.47,-1.10,.97),(q*.52,-1.28,.62),(q*.40,-1.30,-.02)); T((q*.62,-.95,.10),(q*.52,-1.28,.62))
    T((q*.42,-1.66,.60),(q*.40,-1.30,-.0), r=.016)
    # farolins em pilha, no fim dos tubos
    for k in range(3): c = (q*(.475 - .004*k), -1.765 + .035*k, .36 + .082*k); box('traseira', PLAST, c, (.15,.045,.066), .014); box('traseira', ('luz_presenca','luz_travao','laranja')[k], (c[0],c[1]-.022,c[2]), (.125,.014,.040), .008)
    add('traseira', sweep([(q*.28 + .030*cos(a), -1.80, .10 + .030*sin(a)) for a in [2*pi*k/18 for k in range(18)]], rrect(.015,.012,.004), closed=True), 'laranja', 60)
for y, u in ((.97,-1.10),(.60,-1.67),(.16,-1.73)): T((-.44,u,y),(.44,u,y))
T((-.44,-1.67,.60),(.44,-1.10,.97), r=.014); T((-.30,-1.78,.10),(.30,-1.78,.10), r=.021)
def CO(k, u): return V((k*(.60 - .16*smooth(-.9,-1.7,u)), u, .80 + .02*(1-abs(k)**2.5) - .34*smooth(-1.05,-1.72,u)))
panel('traseira', sheet(CO, [(-1,-.74),(1,-.74),(1,-1.0),(-1,-1.0)], step=.06, out=(0,0,1)), PAINT, gap=0)
# motor, turbo, escape, radiador e depósito
box('corpo', STEEL, (0,-.96,.24), (.46,.40,.40), .05); box('corpo', ALU, (0,-.96,.47), (.34,.38,.10), .03); box('corpo', STEEL, (0,-1.30,.06), (.30,.42,.26), .06)
for k in range(3): cyl('corpo', PLAST, (-.10+.1*k,-.96,.50), (-.10+.1*k,-.96,.55), .022, 12)
lathe('corpo', ALU, [(0,-.05),(.05,-.05),(.085,-.03),(.09,.02),(.05,.045),(.04,.07),(0,.07)], (.30,-1.05,.40), (1,0,0), 24); tube('corpo', STEEL, [(.34,-1.05,.40),(.38,-1.30,.44),(.30,-1.62,.48),(.30,-1.83,.50)], .030, 14, .10); lathe('corpo', STEEL, [(0,-.16),(.065,-.15),(.075,-.12),(.075,.12),(.065,.15),(0,.16)], (.31,-1.50,.47), (.15,-1,.1), 22)
tube('corpo', ALU, [(-.20,-1.05,.45),(-.34,-1.0,.56),(-.30,-.80,.66)], .030, 14, .09); box('corpo', 'painel', (0,-.76,.38), (1.15,.02,.80), .006)
SPARES = [((0,-1.26,.70), .90, True)]
T((-.30,-1.26,.60),(-.28,-1.26,.865),(.28,-1.26,.865),(.30,-1.26,.60), r=.011, m='laranja')
foil = [(.0,.0),(.03,.012),(.10,.018),(.17,.010),(.20,.0),(.17,-.004),(.08,-.006),(.02,-.006)]; rows = []
xs = [-.70,-.66,-.45,-.2,0,.2,.45,.66,.70]
for x in xs: k = .55 if abs(x) > .68 else 1; rows.append([(x, -1.52 - a*1.15*k - .02*(x/.7)**2, 1.165 + b*k*1.25 - .02*abs(x/.7)**3) for a, b in foil])
bm = from_grid(rows, closed_v=True); bm.verts.ensure_lookup_table(); m = len(foil); bm.faces.new([bm.verts[j] for j in range(m)]); bm.faces.new([bm.verts[8*m+j] for j in range(m)][::-1]); add('traseira', outward(bm), PAINT, 50)
for q in (-1,1): box('traseira', CARB, (q*.705,-1.64,1.155), (.008,.25,.075), .003); add('traseira', sweep([(q*.34,-1.34,.83),(q*.36,-1.52,1.0),(q*.36,-1.60,1.162)], rrect(.008,.075,.003,1)), CARB, 40)

# ---------------------------------------------------------------- por baixo e habitáculo
box('corpo', PLAST, (0,0,-.085), (1.20,1.9,.03), .01); box('corpo', ALU, (0,.1,-.105), (.62,2.1,.010), .004); cyl('corpo', STEEL, (0,1.3,.0), (0,-1.1,.0), .028, 12)
for u in (F, B): lathe('corpo', ALU, [(0,-.12),(.05,-.12),(.085,-.05),(.11,0),(.085,.05),(.05,.12),(0,.12)], (0,u,.0), (1,0,0), 18); box('corpo', ALU, (0,u*.95,.0), (.12,.20,.13), .03)
for q in (-1,1):
    for c, s in ((F,1),(B,-1)):
        for du in (-.20,.20): T((q*.40,c+du,.44),(q*.36,c+du*.8,.10),(q*.28,c+du*.6,-.07), r=.016, g='corpo')
        T((q*.40,c-.20,.44),(q*.44,c,.56),(q*.40,c+.20,.44), r=.016, g='corpo')
    T((q*.64,.70,-.06),(q*.72,.45,-.07),(q*.735,0,-.07),(q*.70,-.70,-.06), r=.022, g='corpo')
box(IN, 'painel', (0,.0,-.055), (1.24,1.45,.02), .004); box(IN, CARB, (0,.74,.32), (1.16,.02,.72), .004); box(IN, 'painel', (0,.0,.05), (.22,1.3,.20), .03); box(IN, CARB, (0,-.72,.62), (1.06,.02,1.05), .004)
for q in (-1,1):
    add(IN, sheet(off(at(SIDE,q), -.02*q), [(.70,.05),(.70,.97),(-.70,.97),(-.70,.05)], step=.14, out=(-q,0,0)), CARB, 60); box(IN, 'tecido', (q*.655,.10,.46), (.03,.75,.20), .012)
    C = lambda *p, r=.020: tube(IN, 'gaiola', list(p), r, 12, .08)
    C((q*.60,.62,-.02),(q*.615,.52,.70),(q*.500,.03,1.120),(q*.500,-.40,1.122),(q*.49,-.70,1.10)); C((q*.62,-.44,-.02),(q*.625,-.46,.70),(q*.505,-.48,1.118)); C((q*.615,.54,.46),(q*.635,.05,.26),(q*.62,-.44,.16), r=.018); C((q*.615,.54,.14),(q*.635,.05,.26),(q*.62,-.44,.48), r=.018)
    lathe(IN, 'espuma', [(.02,0),(.029,.006),(.029,.40),(.02,.406)], (q*.598,.45,.765), V((q*.500,.03,1.120)) - V((q*.615,.52,.70)), 14, 60)
for a, b in (((-.50,-.48,1.118),(.50,-.48,1.118)),((-.50,.03,1.12),(.50,.03,1.12)),((-.62,-.46,.56),(.62,-.46,.56)),((-.50,-.48,1.118),(.56,-.70,.18)),((.50,-.48,1.118),(-.56,-.70,.18))): tube(IN, 'gaiola', [a, b], .019, 12, 0)

def decalques():
    for q, s in ((-1,'e'),(1,'d')):
        D = (-q,0,0); decal(['porta_' + s], 'numero', (q,.24,.40), (.40,.28), D); decal(['porta_' + s], 'marca', (q,-.20,.16), (.30,.10), D); decal(['corpo'], 'duna', (q,1.0,.28), (.26,.10), D)
        decal(['gl_f' + s], 'alisio', (q*1.4,1.38,.9), (.28,.07), (-q,0,-.9)); decal(['gl_t' + s], 'rota27', (q*1.4,-1.34,.9), (.28,.07), (-q,0,-.9))
    decal(['capot'], 'numero', (0,1.48,1), (.26,.19), (0,0,-1), (0,-1,0)); decal(['tejadilho'], 'marca', (0,-.45,2), (.26,.13), (0,0,-1), (0,1,0)); decal(['vidro_f'], 'rali', (0,.6,1.19), (.72,.05), (0,-1,-.9)); decal(['traseira'], 'rali', (0,-1.66,2), (.60,.11), (0,0,-1), (0,1,0))
for n in ('mecanica.py', 'cabina.py', 'saida.py'): exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), n)).read())
