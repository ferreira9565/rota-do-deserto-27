# ---------------------------------------------------------------- roda (centro na origem, eixo x, lado direito)
# desenhada para um pneu de 0,47 × 0,32 m e levada à medida de cada veículo no fim
G = globals(); RIM, BLOCKS, SPARES, LINKS = G.get('RIM', 'y8'), G.get('BLOCKS', 34), G.get('SPARES', [((0, -1.44 + k*.10, y), .92, k) for k, y in enumerate((.755, 1.075))]), G.get('LINKS', True)
SIZE = M.Diagonal((W/.32, R/.47, R/.47, 1)); W_, W = W, .32
def tyre(group, blocks=34, fine=True):
    w = W / 2; seg = blocks * 2
    prof = [(.222,-w*.80),(.235,-w*.93),(.275,-w*1.0),(.335,-w*1.03),(.395,-w*1.0),(.430,-w*.90),(.447,-w*.72),(.452,-w*.4),(.454,0),(.452,w*.4),(.447,w*.72),(.430,w*.90),(.395,w*1.0),(.335,w*1.03),(.275,w*1.0),(.235,w*.93),(.222,w*.80)]
    lathe(group, RUB, prof, seg=seg, smooth=50)
    if not fine: return
    # tacos: fila central em V e ombros alternados
    def lug(a, pts, h0, h1):
        bm = bmesh.new(); lo, hi = [], []
        for x, da in pts:
            base = .452 - .030 * max(0, (abs(x) / w - .55) / .45) ** 2
            for L, h, k in ((lo, base - .006, 1), (hi, base + h1, .90)):
                xx = (x - pts[0][0]) ; L.append(bm.verts.new((x if k == 1 else x*.985, (h) * cos(a + da), (h) * sin(a + da))))
        n = len(pts); bm.faces.new(hi)
        for i in range(n): bm.faces.new([lo[i], lo[(i+1)%n], hi[(i+1)%n], hi[i]])
        add(group, outward(bm), RUB, 25)
    st = 2 * pi / blocks
    for k in range(blocks):
        a = k * st
        for q in (-1, 1):
            b = a + (st * .5 if q > 0 else 0)
            lug(b, [(q*w*.06, -.20*st), (q*w*.44, .05*st), (q*w*.44, .50*st), (q*w*.06, .26*st)], 0, .0175)
            lug(b + st*.28, [(q*w*.52, -.18*st), (q*w*.78, -.10*st), (q*w*.78, .40*st), (q*w*.52, .30*st)], 0, .0165)
            lug(b + st*.28, [(q*w*.84, -.10*st), (q*w*1.0, -.08*st), (q*w*1.0, .36*st if k % 2 else .24*st), (q*w*.84, .38*st)], 0, .012)
    for q in (-1, 1):
        for r in (.30, .372): lathe(group, RUB, [(r-.003, q*w*1.012), (r, q*w*1.045), (r+.003, q*w*1.012)], seg=seg, smooth=60)
def rim(group, fine=True):
    n = 48 if fine else 24
    lathe(group, 'jante', [(.222,-.135),(.232,-.140),(.230,-.125),(.208,-.115),(.196,-.05),(.196,.06),(.212,.112),(.230,.126),(.238,.137),(.230,.146),(.216,.140),(.203,.118),(.188,.075),(.186,-.05),(.200,-.12)], seg=n, smooth=35)
    # anel de aperto do pneu, com parafusos
    lathe(group, 'anel', [(.205,.138),(.214,.149),(.234,.149),(.238,.141)], seg=n, smooth=35)
    for k in range(24 if fine else 0):
        a = 2*pi*k/24; c = V((.149, .224*cos(a), .224*sin(a))); cyl(group, STEEL, c, c + V((.0055,0,0)), .0062, 6, .001)
    if RIM != 'y8':
        # disco de chapa com furos: n furos de raio h no raio c, bojo b
        import chapa as H
        m, h, c, b = RIM; bow = H.curve((0,.085+b),(.07,.088+b),(.10,.070+b*.6),(.15,.060),(.20,.072)); circ = lambda x, y, r, n: [(x + r*cos(2*pi*k/n), y + r*sin(2*pi*k/n)) for k in range(n)]
        holes = [circ(c*cos(a), c*sin(a), h, 14) for a in [2*pi*k/m for k in range(m)]] if fine else []
        panel(group, H.sheet(lambda x, y: (bow(math.hypot(x, y)), x, y), circ(0, 0, .199, 48 if fine else 20), holes, .03 if fine else .08, (1,0,0)), 'jante', thick=.009, gap=0, bevel=.0012 if fine else 0)
        lathe(group, 'jante', [(.052,.085+b),(.050,.118+b),(.044,.124+b),(0,.124+b)], seg=n//2, smooth=35)
        for k in range(8 if m > 8 else 6): a = 2*pi*k/(8 if m > 8 else 6); q = V((.082+b,.074*cos(a),.074*sin(a))); cyl(group, STEEL, q, q + V((.022,0,0)), .0105, 6, .002)
        return
    # oito raios em Y
    for k in range(8):
        a = 2*pi*k/8
        for da in (-.17, .17):
            p = lambda r, x, aa: V((x, r*cos(aa), r*sin(aa)))
            add(group, sweep([p(.062,.075,a+da*.25), p(.105,.094,a+da*.35), p(.155,.088,a+da*.8), p(.194,.078,a+da*1.25)], rrect(.026,.030,.007,2), scale=lambda t: 1.15 - .35*t), 'jante', 40)
    lathe(group, 'jante', [(0,.06),(.070,.06),(.078,.072),(.076,.090),(.050,.100),(.046,.094),(0,.094)], seg=n//2, smooth=35)
    for k in range(6): a = 2*pi*k/6; c = V((.092,.060*cos(a),.060*sin(a))); cyl(group, STEEL, c, c + V((.018,0,0)), .010, 6, .002)
    lathe(group, 'anel', [(0,.122),(.022,.120),(.026,.112),(.026,.092)], seg=18)
tyre('roda', BLOCKS); rim('roda')
lathe('roda', 'disco', [(.085,-.040),(.165,-.040),(.165,-.066),(.085,-.066)], seg=40, smooth=30)
tyre('roda_longe', 20, False); rim('roda_longe', False)
W = W_
for g in ('roda', 'roda_longe'):
    for o in GROUPS[g]: o.data.transform(SIZE)
# suplentes deitados, com cinta: posição, escala e se mostra os tacos
for k, (at, size, full, *pe) in enumerate(SPARES):
    g = f'suplente{k}'; W = .32; tyre(g, 20, full); rim(g, False); W = W_
    for o in GROUPS[g]: o.data.transform(M.Translation(at) @ M.Rotation(-pi/2, 4, 'Z' if pe else 'Y') @ M.Rotation(.3*k, 4, 'X') @ M.Diagonal((size,size*1.02,size*1.02,1)) @ SIZE)
if 'SPARES' not in G: tube('traseira', 'laranja', [(-.50,-1.40,.62),(-.47,-1.40,1.26),(.47,-1.40,1.26),(.50,-1.40,.62)], .012, 6, .05)
# ---------------------------------------------------------------- mecânica de um canto, construída ao longo do eixo +x
# travão e manga: centro da roda na origem, lado direito
box('travao', ALU, (-.085, 0, 0), (.06, .10, .30), .018); box('travao', 'laranja', (-.052, .135, .03), (.085, .075, .16), .016); cyl('travao', STEEL, (-.13,0,0), (-.02,0,0), .045, 18)
# braço: pivots no chassis em (0, ±.24), rótula em (1, 0); o jogo estica x ao comprimento real
def arm(g, r, web):
    for q in (-1, 1): tube(g, PLAST, [(0, q*.24, 0), (.55, q*.115, 0), (1, q*.012, 0)], r, 10, .2); cyl(g, STEEL, (0, q*.24 - .035, 0), (0, q*.24 + .035, 0), r*1.7, 12)
    tube(g, PLAST, [(.48, -.13, 0), (.48, .13, 0)], r*.8, 8, 0); lathe(g, STEEL, [(0,-.05),(.03,-.045),(.04,0),(.03,.045),(0,.05)], (1,0,0), (0,0,1), 14)
    if web: box(g, ALU, (.60, 0, .0), (.30, .14, .012), .004)
arm('braco_inf', .024, True); arm('braco_sup', .019, False)
# amortecedor com mola: corpo de cima para baixo (-y do jogo), haste do fundo para cima
lathe('amort_corpo', 'mola_cor', [(0,0),(.022,0),(.034,.012),(.034,.33),(.030,.34),(0,.34)], axis=(0,0,-1), seg=20)
cyl('amort_corpo', STEEL, (-.03,0,-.005), (.03,0,-.005), .016, 12); cyl('amort_corpo', PLAST, (.055,0,-.05), (.055,0,-.27), .021, 14)
for z in (.10,.20): cyl('amort_corpo', ALU, (0,0,-z), (0,0,-z-.014), .0385, 20, .002)
cyl('amort_haste', STEEL, (0,0,.0), (0,0,.40), .0125, 14); cyl('amort_haste', STEEL, (-.03,0,0), (.03,0,0), .016, 12); cyl('amort_haste', RUB, (0,0,.02), (0,0,.065), .027, 14, .006)
add('mola', sweep([(.047*cos(a*2*pi), .047*sin(a*2*pi), -a/7.5) for a in [k/14 for k in range(int(7.5*14)+1)]], ring(.0062, 6)), 'mola_cor', 60)
cyl('semieixo', STEEL, (0,0,0), (1,0,0), .018, 12, 0)
for x in (.0, .88): lathe('semieixo', RUB, [(.020,0),(.046,.01),(.040,.03),(.044,.045),(.034,.065),(.036,.08),(.022,.12)], (x if x == 0 else 1, 0, 0), (1 if x == 0 else -1,0,0), 16)
cyl('tirante', STEEL, (0,0,0), (1,0,0), .011, 10, 0)
