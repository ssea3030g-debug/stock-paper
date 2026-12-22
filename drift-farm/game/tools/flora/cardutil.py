from bakeutil import *
TILE=512
def setup_render(r):
    sc=bpy.context.scene; sc.render.engine='CYCLES'; sc.cycles.samples=16; sc.render.film_transparent=True
    sc.render.resolution_x=sc.render.resolution_y=TILE; sc.view_settings.view_transform='Standard'; sc.view_settings.look='None'
    sc.cycles.use_denoising=False; sc.render.image_settings.file_format='PNG'; sc.render.image_settings.color_mode='RGBA'; sc.render.image_settings.color_depth='16'
    sc.cycles.filter_width=1.0
    if not sc.world: sc.world=bpy.data.worlds.new('w')
    sc.world.use_nodes=True; sc.world.node_tree.nodes['Background'].inputs[1].default_value=0
def emit_mats(objs,mode):
    """replace shaders by emission of albedo (mode d) or camera-space normal (mode n); keep alpha from base color alpha"""
    for o in objs:
        for m in o.data.materials:
            nt=m.node_tree; out=[n for n in nt.nodes if n.type=='OUTPUT_MATERIAL'][0]; b=[n for n in nt.nodes if n.type=='BSDF_PRINCIPLED'][0]
            em=nt.nodes.new('ShaderNodeEmission'); em.inputs[1].default_value=1
            dtex=[x for x in nt.nodes if x.type=='TEX_IMAGE' and x.image and '_diff_' in x.image.filepath]
            amix=None
            if dtex:
                ap=bpy.path.abspath(dtex[0].image.filepath).replace('_diff_','_alpha_')
                if os.path.exists(ap):
                    at=nt.nodes.new('ShaderNodeTexImage'); at.image=bpy.data.images.load(ap); at.image.colorspace_settings.name='Non-Color'
                    if dtex[0].inputs['Vector'].links: nt.links.new(dtex[0].inputs['Vector'].links[0].from_socket,at.inputs['Vector'])
                    tr=nt.nodes.new('ShaderNodeBsdfTransparent'); amix=nt.nodes.new('ShaderNodeMixShader'); nt.links.new(at.outputs['Color'],amix.inputs[0]); nt.links.new(tr.outputs[0],amix.inputs[1])
            if mode=='d':
                src=b.inputs['Base Color'].links[0].from_socket if b.inputs['Base Color'].links else None
                if src: nt.links.new(src,em.inputs[0])
                else: em.inputs[0].default_value=b.inputs['Base Color'].default_value
            else:
                vt=nt.nodes.new('ShaderNodeVectorTransform'); vt.vector_type='NORMAL'; vt.convert_from='WORLD'; vt.convert_to='CAMERA'
                if b.inputs['Normal'].links: nt.links.new(b.inputs['Normal'].links[0].from_socket,vt.inputs[0])
                else: g=nt.nodes.new('ShaderNodeNewGeometry'); nt.links.new(g.outputs['Normal'],vt.inputs[0])
                mp=nt.nodes.new('ShaderNodeVectorMath'); mp.operation='MULTIPLY_ADD'; mp.inputs[1].default_value=(.5,.5,-.5); mp.inputs[2].default_value=(.5,.5,.5)
                nt.links.new(vt.outputs[0],mp.inputs[0]); nt.links.new(mp.outputs[0],em.inputs[0])
            if amix: nt.links.new(em.outputs[0],amix.inputs[2]); nt.links.new(amix.outputs[0],out.inputs[0])
            else: nt.links.new(em.outputs[0],out.inputs[0])
def render_cards(name,leafobjs,centers,r,dirs):
    import tempfile
    tiles=[]
    for mode in ('d','n'):
        emit_mats(leafobjs,mode)
        for k,(c,d) in enumerate(zip(centers,dirs)):
            # hide geometry outside the sphere with a boolean-free trick: clip by camera near/far + ortho extent
            cam=bpy.data.objects.get('cam') or bpy.data.objects.new('cam',bpy.data.cameras.new('cam'))
            if cam.name not in bpy.context.scene.collection.objects: bpy.context.scene.collection.objects.link(cam)
            cam.data.type='ORTHO'; cam.data.ortho_scale=2*r; bpy.context.scene.camera=cam
            dd=mathutils.Vector(d).normalized(); cam.location=mathutils.Vector(c)+dd*(r+5); cam.rotation_euler=(-dd).to_track_quat('-Z','Z').to_euler()
            cam.data.clip_start=5; cam.data.clip_end=5+2*r
            f=f'/tmp/card_{name}_{mode}{k}.png'; bpy.context.scene.render.filepath=f; bpy.ops.render.render(write_still=True)
            tiles.append(f)
    return tiles
