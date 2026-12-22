from common import *
from PIL import Image
def unwrap(o,margin=.004):
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active=o
    while o.data.uv_layers: o.data.uv_layers.remove(o.data.uv_layers[0])
    o.data.uv_layers.new(name='UV')
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=1.15,island_margin=margin); bpy.ops.object.mode_set(mode='OBJECT')
    bm=bpy.data.materials.new('bake'); bm.use_nodes=True; t=bm.node_tree.nodes.new('ShaderNodeTexImage'); t.name='img'
    o.data.materials.clear(); o.data.materials.append(bm)
def bake(his,lo,res,typ,cage,**kw):
    img=bpy.data.images.new('b'+typ,res,res,float_buffer=True); img.colorspace_settings.name='Non-Color'
    bm=lo.data.materials[0]; t=bm.node_tree.nodes['img']; t.image=img; bm.node_tree.nodes.active=t
    bpy.ops.object.select_all(action='DESELECT')
    for h in his: h.select_set(True)
    lo.select_set(True); bpy.context.view_layer.objects.active=lo
    sc=bpy.context.scene; sc.render.engine='CYCLES'; sc.cycles.device='CPU'; sc.cycles.samples=4
    bpy.ops.object.bake(type=typ,use_selected_to_active=True,cage_extrusion=cage,max_ray_distance=cage*2.5,margin=16,**kw)
    return np.array(img.pixels[:],np.float32).reshape(res,res,4)[::-1,:,:3]
def bake_set(his,lo,res,name,cage):
    unwrap(lo)
    N=bake(his,lo,res,'NORMAL',cage,normal_space='TANGENT'); D=bake(his,lo,res,'DIFFUSE',cage,pass_filter={'COLOR'}); R=bake(his,lo,res,'ROUGHNESS',cage)
    Image.fromarray(np.clip(np.clip(D,0,1)**(1/2.2)*255+.5,0,255).astype(np.uint8)).save(f'{OUT}/tex/{name}_d.webp',quality=88)
    Image.fromarray(np.clip(np.dstack([N[...,0],N[...,1],R[...,0]])*255+.5,0,255).astype(np.uint8)).save(f'{OUT}/tex/{name}_n.webp',quality=90)
