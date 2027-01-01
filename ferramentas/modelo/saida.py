# ---------------------------------------------------------------- decalques: malha colada à superfície, a 1,5 mm
from mathutils.bvhtree import BVHTree
CELL = {'numero': (0,0), 'kharif': (1,0), 'alisio': (2,0), 'duna': (3,0), 'rota27': (0,1), 'mare': (1,1), 'xistral': (2,1), 'rali': (3,1)}
def decal(targets, name, c, size, d, upv=(0,0,1), n=14):
    """Projeta um retângulo na direção `d` sobre os grupos dados."""
    vs, fs = [], []
    for g in targets:
        for o in GROUPS[g]:
            b = len(vs); vs += [v.co.copy() for v in o.data.vertices]; fs += [[b + i for i in p.vertices] for p in o.data.polygons]
    t = BVHTree.FromPolygons(vs, fs); d = V(d).normalized(); r = d.cross(V(upv)).normalized(); up = r.cross(d).normalized(); c = V(c); w, h = size; m = max(3, int(n*h/w) + 2)
    bm = bmesh.new(); uv = bm.loops.layers.uv.new('UVMap'); G_ = {}
    for i in range(n+1):
        for j in range(m+1):
            p = c + r*(i/n-.5)*w + up*(j/m-.5)*h; hit = t.ray_cast(p - d*.6, d, 1.2)
            if hit[0]: G_[i,j] = bm.verts.new(hit[0] - d*.0016)
    cx, cy = CELL[name]
    for i in range(n):
        for j in range(m):
            k = [(i,j),(i+1,j),(i+1,j+1),(i,j+1)]
            if all(q in G_ for q in k) and max((G_[a].co-G_[b].co).length for a, b in zip(k, k[1:])) < .12:
                f = bm.faces.new([G_[q] for q in k])
                for l, (a, b) in zip(f.loops, k): l[uv].uv = ((cx + a/n)/4, 1 - (cy + 1 - b/m)/2)
    bm.normal_update()
    if bm.faces and sum(f.normal.dot(d) for f in bm.faces) > 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
    return add(targets[0], bm, 'decalque', 180)
for q, s in ((-1,'e'),(1,'d')):
    D = (-q,0,0); g = 'porta_' + s
    decal([g], 'numero', (q*1,.20,.49), (.44,.30), D); decal([g], 'kharif', (q*1,-.18,.235), (.34,.10), D)
    decal(['corpo'], 'duna', (q*1,-.72,.55), (.30,.15), D); decal(['gl_f'+s], 'alisio', (q*1.2,1.5,.835), (.34,.085), (-q,0,-.55)); decal(['gl_t'+s], 'rota27', (q*1.2,-1.5,.84), (.34,.085), (-q,0,-.55))
decal(['capot'], 'numero', (.0,1.62,1), (.36,.22), (0,0,-1), (0,-1,0) if False else (0,-1,0)); decal(['tejadilho'], 'kharif', (0,-.42,2), (.28,.14), (0,0,-1), (0,1,0))
decal(['frente'], 'mare', (0,2.5,.70), (.36,.08), (0,-1,-.45)); decal(['traseira'], 'numero' if False else 'rali', (0,-2.5,.72), (.56,.14), (0,1,0))
decal(['vidro_f'], 'rali', (0,.7,1.437), (.90,.06), (0,-1,-.9))

OUT = sys.argv[1]; obs = finish()
# oclusão por vértice, calculada uma vez com os nós no lugar
EXT = [o for n, o in obs.items() if n not in ('roda','roda_longe','travao','braco_inf','braco_sup','amort_corpo','amort_haste','mola','semieixo','tirante','volante','braco_cima','antebraco','mao')]
tree_v, tree_f = [], []
for o in EXT:
    if o.name.startswith('vidro'): continue
    me = o.data; b = len(tree_v); tree_v += [v.co.copy() for v in me.vertices]; glass = {i for i, m in enumerate(me.materials) if m.name in ('vidro','decalque')}
    tree_f += [[b + i for i in p.vertices] for p in me.polygons if p.material_index not in glass]
T_ = BVHTree.FromPolygons(tree_v, tree_f); DIRS = []
for k in range(20): z = 1 - (k + .5)/20; r_ = math.sqrt(1 - z*z); a = k*2.39996; DIRS.append(V((r_*cos(a), r_*sin(a), z)))
for o in obs.values():
    me = o.data; at = me.color_attributes.new('Color', 'BYTE_COLOR', 'POINT')
    for v in me.vertices:
        k = 1
        if o in EXT:
            n = v.normal; qn = V((0,0,1)).rotation_difference(n); hit = 0
            for d in DIRS:
                h = T_.ray_cast(v.co + n*.004, qn @ d, .45)
                if h[0]: hit += 1 - (h[3]/.45)**.7
            k = max(.06, 1 - hit/len(DIRS)*1.15)
        at.data[v.index].color = (k, k, k, 1)
    me.color_attributes.active_color = at
total = {n: tris(o) for n, o in obs.items()}
for n in sorted(total, key=total.get, reverse=True): print(f'{n:16} {total[n]}')
inst = sum(v for n, v in total.items() if n not in ('roda','roda_longe','travao','braco_inf','braco_sup','amort_corpo','amort_haste','mola','semieixo','tirante','braco_cima','antebraco','mao')) + 4*(total['roda']+total['travao']+total['braco_inf']+total['braco_sup']+total['semieixo']+total['tirante']) + 8*(total['amort_corpo']+total['amort_haste']+total['mola']) + 2*(total['braco_cima']+total['antebraco']+total['mao'])
print('TOTAL montado', inst)
# níveis 1 e 2: exterior simplificado numa só malha por nó
SKIP = {'interior','bancos','volante','piloto','navegador','piloto_cabeca','braco_cima','antebraco','mao','roda_longe','mola','amort_haste','amort_corpo','tirante','semieixo','travao','braco_inf','braco_sup','ecra_dados','ecra_roadbook','ecra_nav','roda'}
for lvl, n in ((1, 24000), (2, 5200)):
    src = [o for k, o in obs.items() if k not in SKIP and not k.startswith('suplente')] + ([obs['suplente0'], obs['suplente1'], obs['piloto_cabeca']] if lvl == 1 else [obs['suplente1']])
    bpy.ops.object.select_all(action='DESELECT'); cp = []
    for o in src: c = o.copy(); c.data = o.data.copy(); SC.objects.link(c); c.select_set(True); cp.append(c)
    bpy.context.view_layer.objects.active = cp[0]; bpy.ops.object.join(); j = bpy.context.view_layer.objects.active
    j.data.materials.clear if False else None
    me = modify(j.data, ('DECIMATE', dict(ratio=min(1, n / tris(j))))); j.data = me; j.name = f'longe{lvl}'; print(j.name, tris(j))
if len(sys.argv) > 2: 
    bpy.ops.wm.save_as_mainfile(filepath=sys.argv[2])
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_yup=True, export_vertex_color='ACTIVE', export_all_vertex_colors=True, export_materials='EXPORT', export_image_format='NONE')
