# ---------------------------------------------------------------- interior
IN = 'interior'; PAD, FAB, MATTE = 'espuma', 'tecido', 'painel'
box(IN, MATTE, (0,-.05,.02), (1.44,1.75,.02), .004); box(IN, CARB, (0,.80,.45), (1.40,.02,.80), .004); box(IN, MATTE, (0,-.0,.16), (.26,1.5,.26), .03)
for q in (-1,1):
    box(IN, CARB, (q*.775,.15,.48), (.02,1.2,.70), .006); box(IN, FAB, (q*.755,.12,.66), (.03,.80,.20), .012); box(IN, MATTE, (q*.745,.16,.44), (.03,.5,.07), .012)
# painel de bordo: pala, corpo e consola em leque
prof = [(.66,.905),(.52,.925),(.43,.915),(.405,.885),(.43,.86),(.47,.84),(.45,.66),(.52,.56),(.80,.52)]
rows = [[(x, u + .05*(abs(x)/.72)**2*(1 if k < 6 else 0), y - .012*(abs(x)/.72)**2) for k, (u, y) in enumerate(prof)] for x in [-.72 + 1.44*i/16 for i in range(17)]]
d = modify(mesh(outward(from_grid(rows))), ('BEVEL', dict(width=.006, segments=2, limit_method='ANGLE', angle_limit=.5))); add(IN, d, MATTE, 50)
def screen(name, c, w, h, rot):
    R_ = M.Translation(c) @ M.Rotation(rot[1], 4, 'Z') @ M.Rotation(rot[0], 4, 'X')
    box(IN, PLAST, c, (w + .022, .022, h + .022), .007, (rot[0], 0, rot[1]))
    bm = bmesh.new(); vs = [bm.verts.new(R_ @ V(p)) for p in ((-w/2,-.0125,-h/2),(w/2,-.0125,-h/2),(w/2,-.0125,h/2),(-w/2,-.0125,h/2))]
    f = bm.faces.new(vs); uv = bm.loops.layers.uv.new('UVMap')
    for l, t in zip(f.loops, ((0,0),(1,0),(1,1),(0,1))): l[uv].uv = t
    add(name, bm, name)
# y de Blender para trás do painel é -u: os ecrãs olham para os bancos
screen('ecra_dados', (-.36,.50,1.10), .185, .116, (-.20, 0))
screen('ecra_roadbook', (.035,.395,1.02), .212, .253, (-.20, .42))
screen('ecra_nav', (.40,.42,1.03), .185, .125, (-.20, -.05))
for c, t in (((-.36,.52,1.0),.10),((.06,.44,.90),.12),((.40,.45,.955),.10)): box(IN, ALU, c, (t,.05,.03), .006)
# bússola/repetidor de CAP em cima do painel
lathe(IN, PLAST, [(0,-.035),(.040,-.035),(.046,-.015),(.046,.010),(.041,.014),(.038,.006)], (-.16,.50,.985), (0,-1,.22), 28); lathe(IN, 'mostrador', [(0,.007),(.037,.006)], (-.16,.50,.985), (0,-1,.22), 28)
# banco de interruptores e disjuntores com molduras
for r_ in range(3):
    for k in range(7):
        x, y = -.10 + k*.036, .80 - r_*.046; p = V((x,.448 - .0,y)); box(IN, PLAST, p, (.028,.012,.038), .003)
        if r_ == 0: box(IN, 'laranja' if k in (1,5) else ALU, p + V((0,-.014,.004)), (.016,.020,.012), .004, (.5,0,0))
        else: cyl(IN, ALU, p + V((0,-.004,0)), p + V((0,-.024,(-1)**(k+r_)*.010)), .0036, 8, .001); cyl(IN, STEEL, p + V((0,-.004,0)), p + V((0,-.008,0)), .007, 8, .001)
for k in range(3): cyl(IN, 'laranja' if k == 0 else PLAST, (.24 + k*.055,.452,.80), (.24 + k*.055,.425,.80), .017, 20, .004); lathe(IN, 'luz_aviso', [(0,0),(.005,.002)], (.24 + k*.055,.445,.842), (0,-1,0), 8)
for k in range(5): box(IN, PLAST, (.24 + .034*k,.45,.72), (.022,.012,.034), .003); 
# saídas de ar
for x in (-.60,-.545,.60): lathe(IN, PLAST, [(.030,0),(.034,.012),(.028,.016),(.024,.004),(.0,.002)], (x,.475,.87), (0,-1,.15), 20)
# consola: alavancas altas de mudanças e travão de mão
tube(IN, ALU, [(-.095,.24,.28),(-.095,.20,.55),(-.10,.17,.74)], .0115, 12, .06); lathe(IN, PLAST, [(0,-.01),(.016,0),(.020,.03),(.021,.06),(.016,.085),(0,.09)], (-.10,.172,.73), (-.02,-.1,1), 16)
tube(IN, ALU, [(-.030,.14,.28),(-.030,.11,.50),(-.03,.07,.68)], .010, 12, .06); tube(IN, RUB, [(-.03,.075,.66),(-.03,.045,.80)], .0155, 12, 0)
lathe(IN, RUB, [(.065,0),(.05,.03),(.055,.04),(.035,.07),(.04,.08),(.018,.12)], (-.095,.22,.285), (0,-.1,1), 16)
box(IN, CARB, (0,-.30,.34), (.24,.50,.12), .02); lathe(IN, 'vermelho', [(0,-.17),(.045,-.165),(.055,-.13),(.055,.13),(.045,.165),(.02,.175),(0,.2)], (0,-.33,.45), (0,1,0), 20)
# pedais e apoio do navegador
for x, w in ((-.49,.06),(-.38,.085),(-.27,.055)): box(IN, ALU, (x,.66,.20), (w,.012,.10), .004, (.5,0,0)); cyl(IN, STEEL, (x,.67,.22), (x,.72,.42), .008, 8)
box(IN, ALU, (.38,.62,.16), (.36,.01,.22), .004, (.75,0,0))
# tubos da célula, com espuma
def cage(pts, r=.021, pad=True, b=.07): tube(IN, 'gaiola', pts, r, 12, b)
def foam(a, b, r=.029):
    # manga de espuma com as pontas arredondadas e duas cintas
    a, b = V(a), V(b); d = b - a; L = d.length
    lathe(IN, PAD, [(.020,0),(r-.004,.002),(r,.008),(r,L-.008),(r-.004,L-.002),(.020,L)], a, d, 16, 60)
    for t in (.18,.82): lathe(IN, RUB, [(r-.002,L*t-.011),(r+.0018,L*t-.009),(r+.0018,L*t+.009),(r-.002,L*t+.011)], a, d, 16, 40)
for q in (-1,1):
    cage([(q*.72,.68,.05),(q*.725,.64,.84),(q*.60,.07,1.375),(q*.60,-.42,1.375),(q*.585,-.92,1.345)])
    cage([(q*.73,-.42,.05),(q*.74,-.44,.80),(q*.605,-.46,1.37)]); cage([(q*.735,.62,.60),(q*.755,.10,.42),(q*.74,-.43,.30)], .019); cage([(q*.735,.62,.30),(q*.755,.10,.42),(q*.74,-.43,.62)], .019)
    foam((q*.682,.425,1.055),(q*.612,.12,1.325)); foam((q*.592,-.02,1.362),(q*.592,-.36,1.362)); foam((q*.725,-.44,.90),(q*.625,-.455,1.28))
cage([(-.60,-.455,1.37),(.60,-.455,1.37)]); cage([(-.60,.075,1.372),(.60,.075,1.372)]); cage([(-.74,-.44,.72),(.74,-.44,.72)]); cage([(-.60,-.455,1.37),(.70,-.90,.35)],.019); cage([(.60,-.455,1.37),(-.70,-.90,.35)],.019); cage([(-.60,.07,1.375),(.60,-.455,1.37)],.019)
foam((-.42,.07,1.365),(.42,.07,1.365))
# rede da janela, tubos de água e cablagem à vista
for k in range(5): tube(IN, PLAST, [(-.752,.30 - k*.14,.86),(-.655,.12 - k*.115,1.30)], .004, 5, 0)
for q in (-1,1): tube(IN, 'azul', [(q*.52,-.50,1.10),(q*.56,-.44,1.33),(q*.5,-.25,1.345)], .008, 8, .08)
for k in range(4): tube(IN, 'laranja' if k == 1 else RUB, [(-.14+.018*k,.47,.64),(-.13+.02*k,.50,.48),(-.05+.02*k,.60,.30)], .0055, 6, .08)

# bancos em concha
def seat(x):
    prof = [(.30,.30,.245,.055),(.16,.245,.25,.07),(.0,.235,.25,.08),(-.13,.27,.25,.10),(-.22,.42,.245,.12),(-.285,.66,.24,.12),(-.325,.88,.255,.11),(-.355,1.06,.20,.13),(-.375,1.22,.185,.13),(-.38,1.30,.13,.04)]
    rows = []
    for k, (u, y, hw, wing) in enumerate(prof):
        a = math.radians(12) if k < 3 else math.radians(50) if k < 5 else math.radians(82); n = V((0, sin(a), cos(a)))
        rows.append([V((x + s*hw*e, u, y)) + n * wing * f for s, e, f in ((-1,1.06,1),(-1,1.05,.55),(-1,.92,.12),(-1,.45,0),(0,0,-.0),(1,.45,0),(1,.92,.12),(1,1.05,.55),(1,1.06,1))])
    me = modify(mesh(from_grid(rows)), ('SUBSURF', dict(levels=1, render_levels=1, boundary_smooth='PRESERVE_CORNERS')), ('SOLIDIFY', dict(thickness=.022, offset=0)))
    add('bancos', modify(me, ('DECIMATE', dict(ratio=.55))), CARB, 60)
    for c, s, r_ in (((x,.06,.262),(.36,.36,.05),(-.10,0,0)),((x,-.235,.58),(.34,.05,.30),(-.22,0,0)),((x,-.285,.84),(.30,.045,.18),(-.14,0,0)),((x,-.335,1.17),(.22,.04,.16),(-.08,0,0))): box('bancos', FAB, c, s, .02, r_, 3)
    for q in (-1,1): box('bancos', MATTE, (x + q*.14,-.05,.14), (.03,.42,.14), .005)
seat(-.36); seat(.36)

# ---------------------------------------------------------------- volante: origem no cubo, eixo +u para a frente, roda em torno dele
rimp = [(.168*cos(a), 0, .160*sin(a) if sin(a) < .88 else .150) for a in [2*pi*k/48 for k in range(48)]]
add('volante', sweep(rimp, ring(.0165, 12), closed=True), 'camurca', 180)
for a0 in (200, -20, 270):
    a = math.radians(a0); add('volante', sweep([(.035*cos(a),.0,.035*sin(a)),(.10*cos(a),-.004,.10*sin(a)),(.156*cos(a),0,.152*sin(a))], rrect(.030 if a0 != 270 else .036,.006,.002,2)), ALU, 40)
lathe('volante', CARB, [(0,.018),(.045,.018),(.055,.008),(.055,-.01),(0,-.01)], (0,0,0), (0,-1,0), 28); box('volante', CARB, (0,-.010,.0), (.17,.016,.085), .012)
for k, (x, z, m_) in enumerate(((-.062,.022,'vermelho'),(-.062,-.012,'laranja'),(-.035,-.026,'azul'),(.062,.022,'verde'),(.062,-.012,'branco'),(.035,-.026,'laranja'))): cyl('volante', PLAST, (x,-.016,z), (x,-.022,z), .0105, 14, .002); cyl('volante', m_, (x,-.021,z), (x,-.027,z), .0075, 14, .002)
box('volante', 'laranja', (0,0,.158), (.026,.036,.030), .006)
for q in (-1,1): box('volante', CARB, (q*.085,.030,.012), (.07,.005,.05), .002, (0,0,q*.12))
cyl(IN, PLAST, (-.36,.36,.925), (-.36,.62,.80), .032, 18); 

# ---------------------------------------------------------------- tripulação
def person(g, x):
    c = lambda *p: (x + p[0], p[1], p[2])
    P = [c(0,-.10,.34), c(0,-.165,.56), c(0,-.20,.78), c(0,-.205,.93), c(0,-.19,1.03), c(-.19,-.185,.95), c(.19,-.185,.95), c(-.10,.04,.33), c(.10,.04,.33), c(-.13,.36,.50), c(.13,.36,.50), c(-.11,.58,.19), c(.11,.58,.19)]
    E_ = [(0,1),(1,2),(2,3),(3,4),(3,5),(3,6),(0,7),(0,8),(7,9),(8,10),(9,11),(10,12)]
    add(g, skin(P, E_, levels=2 if g == 'piloto' else 1, radii=[(.155,.12),(.165,.115),(.185,.125),(.13,.10),(.062,.062),(.085,.08),(.085,.08),.085,.085,.062,.062,.045,.045]), 'fato', 180)
    for q in (-1,1):
        add(g, skin([c(q*.11,.56,.16), c(q*.11,.64,.13), c(q*.11,.70,.20)], [(0,1),(1,2)], [.045,.045,.030]), RUB, 180)
        add(g, sweep(fillet([c(q*.09,-.30,1.02),c(q*.085,-.17,1.04),c(q*.075,-.075,.93),c(q*.06,-.045,.66),c(q*.03,.0,.44)], .06, 4), rrect(.052,.005,.002,1), up=(0,1,.2)), 'cinto', 50)
        add(g, sweep(fillet([c(q*.22,-.05,.30),c(q*.16,.04,.43),c(q*.03,.03,.44)], .05, 4), rrect(.05,.005,.002,1), up=(0,.3,1)), 'cinto', 50)
    lathe(g, ALU, [(0,.014),(.03,.012),(.034,0)], c(0,.012,.445), (0,.9,.45), 16)
    box(g, CARB, c(0,-.265,1.02), (.26,.09,.07), .03)
def helmet(g, x):
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=40, v_segments=24, radius=1)
    for v in bm.verts:
        p = v.co; z = p.z; k = 1 + .10*max(0,-z)*(1 if p.y > 0 else .4); p.x *= .132; p.y = p.y*.158*k + (.018 if p.y > 0 and z < .1 else 0); p.z = max(z, -.86)*.148
    bm.transform(M.Translation((x,-.150,1.205)))
    vis = lambda c: c.y > -.10 and 1.165 < c.z < 1.262
    for z in (1.165,1.262): cut(bm, V((0,0,z)), V((0,0,1)))
    cut(bm, V((0,-.10,0)), V((0,1,0)))
    shell_ = pick(bm, lambda c: not vis(c)); add(g, modify(mesh(shell_), ('SOLIDIFY', dict(thickness=.012))), 'capacete', 50)
    v_ = pick(bm, vis); bmesh.ops.scale(v_, vec=(.975,.985,1), verts=v_.verts, space=M.Translation((-x,.15,-1.2))); add(g, v_, 'viseira', 180); bm.free()
    box(g, 'capacete', (x,.030,1.285), (.19,.11,.012), .005, (.10,0,0)); box(g, PLAST, (x,.052,1.11), (.10,.02,.03), .008)
    tube(g, RUB, [(x+.11,-.12,1.11),(x+.06,.045,1.10)], .005, 6, .03)
person('piloto', -.36); helmet('piloto_cabeca', -.36); person('navegador', .36); helmet('navegador', .36)
# navegador: braços fixos, com o caderno ao colo
for q in (-1,1): add('navegador', skin([(.36+q*.20,-.18,.95),(.36+q*.26,-.03,.70),(.36+q*.11,.20,.60),(.36+q*.085,.25,.60)], [(0,1),(1,2),(2,3)], [.066,.052,.042,.036]), 'fato', 180)
box('navegador', PLAST, (.36,.27,.585), (.24,.18,.018), .005, (.3,0,0)); box('navegador', 'branco', (.36,.272,.597), (.21,.15,.004), .001, (.3,0,0))
# braço do piloto: ao longo de +x, comprimento 1, para o jogo esticar entre articulações
add('braco_cima', skin([(-.06,0,0),(.0,0,0),(.45,0,.0),(1.03,0,0)], [(0,1),(1,2),(2,3)], [(.060,.060),(.066,.064),(.058,.056),(.050,.050)]), 'fato', 180)
add('antebraco', skin([(-.05,0,0),(.25,0,0),(.70,0,0),(.93,0,0)], [(0,1),(1,2),(2,3)], [(.050,.050),(.050,.048),(.040,.038),(.034,.032)]), 'fato', 180)
# mão direita fechada no aro: palma na origem, aro ao longo de z, dedos para a frente (+u)
# palma, dedos, polegar e pulso fundem-se numa luva só
HAND = [skin([(.056,-.068,-.037),(.046,-.054,-.024),(.034,-.030,-.004),(.030,-.014,.002)], [(0,1),(1,2),(2,3)], [(.030,.028),(.028,.032),(.021,.043),(.015,.044)])]
for k in range(4):
    z = .036 - k*.0235; f_ = (1, 1.04, 1, .86)[k]
    HAND.append(skin([(.032,-.018,z),(.031,.010,z),(.016,.029*f_,z),(-.010,.028*f_,z),(-.021,.012,z)], [(0,1),(1,2),(2,3),(3,4)], [.0135,.0125,.0115,.0105,.0095], 1))
HAND.append(skin([(.040,-.046,-.004),(.026,-.040,.024),(.004,-.030,.042),(-.014,-.020,.047)], [(0,1),(1,2),(2,3)], [.019,.0165,.0125,.010], 1))
bm = bmesh.new()
for m_ in HAND: bm.from_mesh(m_)
add('mao', modify(mesh(bm), ('REMESH', dict(mode='VOXEL', voxel_size=.0026)), ('SMOOTH', dict(factor=.6, iterations=3)), ('DECIMATE', dict(ratio=.12))), 'luva', 180)
box('mao', PLAST, (.044,-.050,.0), (.006,.020,.05), .003, (0,0,-.6))
add('mao', sweep([(.050,-.062,-.034),(.060,-.072,-.040)], ring(.034, 16)), 'laranja', 60)
