import bpy, sys, collections
names=sys.argv[sys.argv.index('--')+1:]
for n in names:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=f'assets/{n}/{n}.gltf')
    st=collections.Counter(); import mathutils
    lo=mathutils.Vector((1e9,)*3); hi=-lo
    for o in bpy.data.objects:
        if o.type!='MESH': continue
        me=o.data
        for p in me.polygons: st[me.materials[p.material_index].name if me.materials else '-']+=len(p.vertices)-2
        for v in me.vertices:
            w=o.matrix_world@v.co; lo=mathutils.Vector(map(min,lo,w)); hi=mathutils.Vector(map(max,hi,w))
    print('##',n,dict(st),'size',[round(x,2) for x in hi-lo],'lo',[round(x,2) for x in lo])
