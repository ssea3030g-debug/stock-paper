# quick check render of a baked low mesh in Blender (cycles, sun) -> jpg
import sys; sys.path.insert(0,'py')
from common import *
n=sys.argv[sys.argv.index('--')+1]
reset(); d=np.load(f'out/mesh/{n}.npz'); P=d['P']; P=np.stack([P[:,0],-P[:,2],P[:,1]],1)
me=bpy.data.meshes.new(n); I=d['I'].reshape(-1,3); me.from_pydata(P.tolist(),[],I.tolist()); me.update()
uvl=me.uv_layers.new(); U=d['U']; uvl.data.foreach_set('uv',U[I.ravel()].ravel())
for p in me.polygons: p.use_smooth=True
o=bpy.data.objects.new(n,me); bpy.context.collection.objects.link(o)
m=bpy.data.materials.new('m'); m.use_nodes=True; nt=m.node_tree; b=nt.nodes['Principled BSDF']
def tx(f,cs): t=nt.nodes.new('ShaderNodeTexImage'); t.image=bpy.data.images.load(os.path.abspath(f)); t.image.colorspace_settings.name=cs; return t
nt.links.new(tx(f'out/tex/{n}_d.webp','sRGB').outputs[0],b.inputs['Base Color'])
if os.environ.get('NON')!='1':
  nm=nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(tx(f'out/tex/{n}_n.webp','Non-Color').outputs[0],nm.inputs[1]); nt.links.new(nm.outputs[0],b.inputs['Normal'])
me.materials.append(m)
sc=bpy.context.scene; sc.render.engine='CYCLES'; sc.cycles.samples=24; sc.render.resolution_x=sc.render.resolution_y=512
s=bpy.data.objects.new('s',bpy.data.lights.new('s','SUN')); s.data.energy=4; s.rotation_euler=(0.9,0.2,0.8); sc.collection.objects.link(s)
w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(.4,.5,.7,1); w.node_tree.nodes['Background'].inputs[1].default_value=.6
c=bpy.data.objects.new('c',bpy.data.cameras.new('c')); sc.collection.objects.link(c); sc.camera=c
R=float(np.linalg.norm(P.max(0)-P.min(0))); ctr=(P.max(0)+P.min(0))/2
c.location=mathutils.Vector(ctr)+mathutils.Vector((R*.9,-R*1.1,R*.7)); c.rotation_euler=(mathutils.Vector(ctr)-c.location).to_track_quat('-Z','Y').to_euler()
sc.render.filepath=f'/tmp/v_{n}.png'; bpy.ops.render.render(write_still=True)
