import bpy, bmesh, numpy as np, json, os, math, mathutils
OUT='out'; os.makedirs(OUT+'/tex',exist_ok=True); os.makedirs(OUT+'/mesh',exist_ok=True)
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
def imp(n):
    before=set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=f'assets/{n}/{n}.gltf')
    obs=[o for o in bpy.data.objects if o not in before and o.type=='MESH']
    for o in obs: o.select_set(True)
    return obs
def join(obs,name):
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs: o.select_set(True)
    bpy.context.view_layer.objects.active=obs[0]
    if len(obs)>1: bpy.ops.object.join()
    o=bpy.context.view_layer.objects.active; o.name=name
    bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
    return o
def split_by_mat(o):
    """return {matname: object}"""
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active=o
    bpy.ops.mesh.separate(type='MATERIAL'); r={}
    for x in bpy.context.selected_objects: r[x.data.materials[0].name]=x
    return r
def dup(o,name):
    c=o.copy(); c.data=o.data.copy(); c.name=name; bpy.context.collection.objects.link(c); return c
def decimate(o,tris):
    n=sum(len(p.vertices)-2 for p in o.data.polygons)
    if n<=tris: return o
    m=o.modifiers.new('d','DECIMATE'); m.ratio=tris/n; m.use_collapse_triangulate=True
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active=o
    bpy.ops.object.modifier_apply(modifier='d'); return o
def tri_arrays(o, extra=None):
    """triangulated, de-duplicated arrays in three.js (y-up) coords"""
    me=o.data; me.calc_loop_triangles()
    nl=len(me.loops); co=np.zeros(len(me.vertices)*3,np.float32); me.vertices.foreach_get('co',co); co=co.reshape(-1,3)
    vi=np.zeros(nl,np.int32); me.loops.foreach_get('vertex_index',vi)
    ln=np.zeros(nl*3,np.float32); me.corner_normals.foreach_get('vector',ln) if hasattr(me,'corner_normals') else me.loops.foreach_get('normal',ln); ln=ln.reshape(-1,3)
    uv=np.zeros(nl*2,np.float32)
    if me.uv_layers: me.uv_layers[0].data.foreach_get('uv',uv)
    uv=uv.reshape(-1,2)
    tl=np.zeros(len(me.loop_triangles)*3,np.int32); me.loop_triangles.foreach_get('loops',tl)
    P=co[vi][tl]; N=ln[tl]; U=uv[tl]
    cols=[P,N,U]+([extra[tl]] if extra is not None else [])
    key=np.concatenate([np.round(P*2000),np.round(N*100),np.round(U*8000)]+([np.round(extra[tl]*255)] if extra is not None else []),1)
    _,first,inv=np.unique(key,axis=0,return_index=True,return_inverse=True)
    out=[c[first] for c in cols]; idx=inv.ravel().astype(np.uint32)
    Y=lambda a: np.stack([a[:,0],a[:,2],-a[:,1]],1)
    out[0]=Y(out[0]); out[1]=Y(out[1]); nn=np.linalg.norm(out[1],axis=1,keepdims=True); out[1]/=np.maximum(nn,1e-6)
    return out,idx
def save_mesh(name,o,extra=None,meta=None):
    (P,N,U,*E),idx=tri_arrays(o,extra)
    np.savez(f'{OUT}/mesh/{name}.npz',P=P,N=N,U=U,I=idx,**({'C':E[0]} if E else {}))
    print('saved',name,len(P),len(idx)//3, P.min(0).round(2), P.max(0).round(2))
def img_of(mat,kind):
    """find image used by gltf material: kind in diff,nor,arm"""
    for nd in mat.node_tree.nodes:
        if nd.type=='TEX_IMAGE' and nd.image and kind in nd.image.name.lower(): return nd.image
    for nd in mat.node_tree.nodes:
        if nd.type=='TEX_IMAGE' and nd.image and kind in (nd.image.filepath or '').lower(): return nd.image
    return None
