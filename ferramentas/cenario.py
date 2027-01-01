import bpy,math,mathutils,random,sys,os
OUT=sys.argv[1]
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
def load(n):
    before=set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=f'ph/m/{n}/{n}.gltf')
    obs=[o for o in bpy.data.objects if o not in before and o.type=='MESH']
    for o in obs:
        mw=o.matrix_world.copy(); o.parent=None; o.data.transform(mw); o.matrix_world=mathutils.Matrix()
    return obs
def tris(o): return sum(len(p.vertices)-2 for p in o.data.polygons)
def center(o,flat=0.5,unit=True):
    v=[x.co for x in o.data.vertices]; lo=[min(p[k] for p in v) for k in range(3)]; hi=[max(p[k] for p in v) for k in range(3)]
    r=max(hi[0]-lo[0],hi[1]-lo[1])/2 if unit else 1
    o.data.transform(mathutils.Matrix.Scale(1/r,4)@mathutils.Matrix.Translation((-(lo[0]+hi[0])/2,-(lo[1]+hi[1])/2,-(lo[2]*(1-flat)+hi[2]*flat))))
def dec(o,n,name):
    c=o.copy(); c.data=o.data.copy(); bpy.context.scene.collection.objects.link(c); c.name=name
    t=tris(c)
    if t>n:
        m=c.modifiers.new('d','DECIMATE'); m.ratio=n/t
        dg=bpy.context.evaluated_depsgraph_get(); me=bpy.data.meshes.new_from_object(c.evaluated_get(dg)); c.modifiers.clear(); c.data=me
    for p in c.data.polygons: p.use_smooth=True
    print(name,tris(c)); return c
keep=[]
for i,n in enumerate(['namaqualand_boulder_02','namaqualand_boulder_03','namaqualand_boulder_05']):
    o=load(n)[0]; center(o,.42); keep+=[dec(o,5200,f'penedo{i}_0'),dec(o,520,f'penedo{i}_1'),dec(o,130,f'penedo{i}_2')]
st=load('namaqualand_stones_01')
for i,o in enumerate(st): center(o,.35); keep+=[dec(o,360,f'pedra{i}_0'),dec(o,30,f'pedra{i}_1')]
# falésias: cascas de rocha para encostar às paredes íngremes; ficam em metros, viradas para +Z no jogo e com a base no zero
for i,(n,far) in enumerate([('namaqualand_cliff_02',420),('namaqualand_cliff_01',260),('rock_face_01',220)]):
    o=load(n)[0]; N=mathutils.Vector((0,0,0))
    for p in o.data.polygons: N+=p.normal*p.area
    o.data.transform(mathutils.Matrix.Rotation(-math.pi/2-math.atan2(N.y,N.x),4,'Z'))
    v=[x.co for x in o.data.vertices]; lo=[min(p[k] for p in v) for k in range(3)]; hi=[max(p[k] for p in v) for k in range(3)]
    o.data.transform(mathutils.Matrix.Translation((-(lo[0]+hi[0])/2,-(lo[1]+hi[1])/2,-lo[2]))); print('falesia',i,[round(hi[k]-lo[k],1) for k in range(3)])
    keep+=[dec(o,far*9,f'falesia{i}_0'),dec(o,far,f'falesia{i}_1')]
def join(obs,name):
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs: o.select_set(True)
    bpy.context.view_layer.objects.active=obs[0]; bpy.ops.object.join(); obs[0].name=name; return obs[0]
random.seed(4)
s=load('shrub_02')
for o in s: center(o,0,False)
parts=[]
for k in range(5):
    o=s[k%len(s)]; c=o.copy(); c.data=o.data.copy(); bpy.context.scene.collection.objects.link(c)
    a=k*1.256+random.random()*.6; r=.0 if k==0 else .28
    c.data.transform(mathutils.Matrix.Translation((math.cos(a)*r,math.sin(a)*r,0))@mathutils.Matrix.Rotation(a,4,'Z')@mathutils.Matrix.Rotation(.35 if k else 0,4,'Y')@mathutils.Matrix.Scale(.5+.15*random.random(),4)); parts.append(c)
b=join(parts,'b'); print('bush',tris(b),[max(v.co[k] for v in b.data.vertices) for k in range(3)])
keep+=[dec(b,4200,'arbusto_0'),dec(b,620,'arbusto_1'),dec(b,150,'arbusto_2')]
d=join(load('dry_branches_medium_01'),'ramos'); center(d,0,False); keep.append(dec(d,1800,'ramos_0'))
for o in list(bpy.data.objects):
    if o not in keep: bpy.data.objects.remove(o)
for i,o in enumerate(keep): o.location=(0,0,0)
for m in bpy.data.materials:
    if not m.use_nodes: continue
    for n in m.node_tree.nodes:
        if n.type=='BSDF_PRINCIPLED':
            for k in ('Roughness','Metallic'):
                for l in list(n.inputs[k].links): m.node_tree.links.remove(l)
            n.inputs['Roughness'].default_value=.9; n.inputs['Metallic'].default_value=0
for im in bpy.data.images:
    if im.size[0]>512 and ('nor' in im.name or not any(k in im.name for k in ('boulder','cliff','rock_face'))): im.scale(512,512)
bpy.ops.export_scene.gltf(filepath=OUT,export_format='GLB',export_yup=True,export_tangents=False)
