# ---------------------------------------------------------------- peças do piloto comuns a todos os veículos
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
