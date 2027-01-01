"""Previsão rápida: python ver.py modelo.blend saida.png vista,vista... (Cycles, poucas amostras)"""
import bpy, sys, math
from mathutils import Vector as V
bpy.ops.wm.open_mainfile(filepath=sys.argv[1]); sc = bpy.context.scene
COL = dict(otica=(.8,.83,.85), lona=(.3,.27,.2), pintura=(.012,.035,.028), vidro=(.02,.025,.025), laranja=(.7,.1,.02), anel=(.55,.06,.02), farol=(.8,.85,.9), luz_travao=(.4,.01,.01), luz_presenca=(.4,.01,.01), aluminio=(.5,.5,.48), aco=(.25,.25,.24), branco=(.8,.77,.68), decalque=(.8,.77,.68), borracha=(.015,.015,.014), plastico=(.014,.014,.014), jante=(.03,.03,.032), capacete=(.8,.75,.6), fato=(.02,.05,.07), espelho=(.9,.9,.9), vermelho=(.4,.02,.01), gaiola=(.4,.37,.3), mola_cor=(.6,.08,.02), madeira=(.2,.12,.06))
for m in bpy.data.materials:
    m.use_nodes = True; b = m.node_tree.nodes.get('Principled BSDF'); c = COL.get(m.name, (.03,.03,.03)); b.inputs['Base Color'].default_value = (*c, 1)
    b.inputs['Roughness'].default_value = .1 if m.name in ('pintura','vidro','farol','espelho') else .5; b.inputs['Metallic'].default_value = 1 if m.name in ('aluminio','aco','espelho') else 0
    if m.name == 'vidro': b.inputs['Alpha'].default_value = .45
import os
off_ = set(os.environ.get('SEM', '').split(','))
R, TR, F, B = (float(x) for x in os.environ.get('RODAS', '.405,.79,1.3625,-1.3625').split(','))
for o in list(bpy.data.objects):
    n = o.name
    if n in ('longe1','longe2','roda_longe','braco_inf','braco_sup','amort_corpo','amort_haste','mola','semieixo','tirante','mao','braco_cima','antebraco','perna_cima','perna_baixo') or n in off_: o.hide_render = True
    if n in ('roda','travao') and not o.hide_render:
        o.hide_render = True
        for q in (-1, 1):
            for u in (F, B):
                c = o.copy(); sc.collection.objects.link(c); c.hide_render = False; c.location = (q*TR, u, 0); c.rotation_euler = (0, 0, math.pi if q < 0 else 0)
bpy.ops.mesh.primitive_plane_add(size=60, location=(0, 0, -R + .01)); g = bpy.data.materials.new('chao'); g.use_nodes = True; g.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.35,.25,.15,1); bpy.context.object.data.materials.append(g)
w = sc.world or bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.35,.5,.8,1); w.node_tree.nodes['Background'].inputs[1].default_value = .9
l = bpy.data.lights.new('s', 'SUN'); l.energy = 4; l.angle = .01; s = bpy.data.objects.new('s', l); sc.collection.objects.link(s); s.rotation_euler = (.7, .35, .5)
cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.lens = 50
K = float(os.environ.get('ESCALA', '1'))
VI = dict(frente=((3.6,5.6,1.2),(0,.2,.5)), frentee=((-3.6,5.6,1.2),(0,.2,.5)), tras=((-3.9,-5.6,1.5),(0,-.2,.5)), trasd=((3.9,-5.6,1.5),(0,-.2,.5)), lado=((8.5,0,.9),(0,0,.5)), topo=((.01,0,9),(0,0,0)), nariz=((0,7.5,.9),(0,0,.5)), cauda=((0,-7.5,.9),(0,0,.5)), perto=((1.9,3.2,.9),(.3,1.6,.4)), pertot=((-1.9,-3.4,.9),(0,-1.9,.5)), baixo=((3,4,-.2),(0,0,.2)))
for k, v in [x.split('=') for x in os.environ.get('CAM', '').split(';') if x]: a = [float(t) for t in v.split(',')]; VI[k] = (a[:3], a[3:6], a[6] if len(a) > 6 else 50)
sc.render.engine = 'CYCLES'; sc.cycles.samples = 20; sc.cycles.use_denoising = False; sc.cycles.max_bounces = 4; sc.render.resolution_x, sc.render.resolution_y = 800, 500; sc.view_settings.view_transform = 'AgX'
out = []
for n in sys.argv[3].split(','):
    p, t, *z = VI[n]; cam.data.lens = z[0] if z else 50; cam.location = V(t) + (V(p) - V(t)) * (K if n not in os.environ.get('CAM', '') else 1); cam.rotation_euler = (V(t) - cam.location).to_track_quat('-Z', 'Y').to_euler()
    sc.render.filepath = f'{sys.argv[2][:-4]}-{n}.png'; bpy.ops.render.render(write_still=True); out.append(sc.render.filepath)
print('IMG', *out)
