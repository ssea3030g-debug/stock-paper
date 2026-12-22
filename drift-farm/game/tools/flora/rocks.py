import sys; sys.path.insert(0,'py')
from common import *
from PIL import Image
ROCKS=[('namaqualand_boulder_04',2400,1024),('namaqualand_boulder_05',2400,1024),('rock_moss_set_01',3000,1024),('namaqualand_boulder_02',2400,1024),('coast_rocks_05',6000,1024),('rock_07',700,512),('stone_01',400,512),('dead_tree_trunk_02',2500,1024),('lambis_shell',500,512)]
only=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
def bake(hi,lo,res,typ,name,cs='Non-Color',**kw):
    img=bpy.data.images.new(name,res,res,float_buffer=True); img.colorspace_settings.name=cs
    bm=lo.data.materials[0]; t=bm.node_tree.nodes['img']; t.image=img; bm.node_tree.nodes.active=t
    bpy.ops.object.select_all(action='DESELECT'); hi.select_set(True); lo.select_set(True); bpy.context.view_layer.objects.active=lo
    sz=max(hi.dimensions)
    bpy.ops.object.bake(type=typ,use_selected_to_active=True,cage_extrusion=sz*.03,max_ray_distance=sz*.08,margin=16,**kw)
    return np.array(img.pixels[:],np.float32).reshape(res,res,4)[::-1,:,:3]
for n,T,res in ROCKS:
    if only and n not in only: continue
    reset(); hi=join(imp(n),'hi')
    lo=decimate(dup(hi,'lo'),T)
    for p in lo.data.polygons: p.use_smooth=True
    bpy.ops.object.select_all(action='DESELECT'); lo.select_set(True); bpy.context.view_layer.objects.active=lo
    while lo.data.uv_layers: lo.data.uv_layers.remove(lo.data.uv_layers[0])
    lo.data.uv_layers.new(name='UV')
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=1.15,island_margin=.004); bpy.ops.object.mode_set(mode='OBJECT')
    sc=bpy.context.scene; sc.render.engine='CYCLES'; sc.cycles.device='CPU'; sc.cycles.samples=4
    bm=bpy.data.materials.new('bake'); bm.use_nodes=True; t=bm.node_tree.nodes.new('ShaderNodeTexImage'); t.name='img'
    lo.data.materials.clear(); lo.data.materials.append(bm)
    N=bake(hi,lo,res,'NORMAL','n',normal_space='TANGENT')
    D=bake(hi,lo,res,'DIFFUSE','d',pass_filter={'COLOR'})
    Rg=bake(hi,lo,res,'ROUGHNESS','r')
    g=lambda a: np.clip(a,0,1)**(1/2.2)
    Image.fromarray(np.clip(g(D)*255+.5,0,255).astype(np.uint8)).save(f'{OUT}/tex/{n}_d.webp',quality=88)
    nn=np.dstack([N[...,0],N[...,1],Rg[...,0]])   # LOOK.md: n = normal xy + roughness
    Image.fromarray(np.clip(nn*255+.5,0,255).astype(np.uint8)).save(f'{OUT}/tex/{n}_n.webp',quality=90)
    if n!='rock_moss_set_01': save_mesh(n,lo); continue
    bpy.ops.object.select_all(action='DESELECT'); lo.select_set(True); bpy.context.view_layer.objects.active=lo
    bpy.ops.mesh.separate(type='LOOSE'); parts=list(bpy.context.selected_objects)
    cen=lambda o: sum((o.matrix_world@v.co for v in o.data.vertices),mathutils.Vector())/len(o.data.vertices)
    vol=lambda o: o.dimensions.x*o.dimensions.y*o.dimensions.z
    seeds=[]
    for o in sorted(parts,key=lambda o:-vol(o)):
        c=cen(o)
        if all((c-s).length>1.2 for s in seeds): seeds.append(c)
        if len(seeds)==6: break
    groups=[[] for _ in seeds]
    for o in parts: c=cen(o); groups[min(range(len(seeds)),key=lambda i:(c-seeds[i]).length)].append(o)
    for k,G in enumerate(groups):
        bpy.ops.object.select_all(action='DESELECT')
        for o in G: o.select_set(True)
        bpy.context.view_layer.objects.active=G[0]; bpy.ops.object.join(); o=bpy.context.view_layer.objects.active
        bpy.ops.object.origin_set(type='ORIGIN_GEOMETRY',center='BOUNDS'); bb=[o.matrix_world@mathutils.Vector(c) for c in o.bound_box]; zmin=min(v.z for v in bb)
        o.location=(0,0,o.location.z-zmin); bpy.ops.object.transform_apply(location=True)
        save_mesh(f'moss{k}',o)
