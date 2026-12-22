# scene.py(원본 장면)의 앞부분을 가벼운 메시로 실행한 뒤, 조명을 굽고 raft.glb로 내보낸다
import sys, os, re, time
SRC=open('scene.py').read(); head,tail=SRC.split('# ---------- 바다: 카메라')
RES=int(sys.argv[1]); SPP_=int(sys.argv[2]); sys.argv=['x','out/','64','16']
def sub(a,b,n=1):
    global head
    assert head.count(a)>=1,a; head=head.replace(a,b)
sub("nu=120, nv=520","nu=44, nv=120"); sub("nv=200)","nv=70)"); sub("nu=80, warp=.03","nu=30, nv=70, warp=.03"); sub("nu=60, nv=160)","nu=24, nv=36)")
sub("np.linspace(0, 2 * math.pi, nu, endpoint=False)","np.linspace(0, 2 * math.pi, nu, endpoint=False) - math.pi/2")
# 이음새 열을 하나 더 만들어 UV가 되감기지 않게 한다
sub("    nx, nz = cx / w, cz / h;","    s=np.append(s,s[-1]+seg[-1]); X=np.append(X,X[0]); Z=np.append(Z,Z[0]); cx=np.append(cx,cx[0]); cz=np.append(cz,cz[0]); nu+=1\n    nx, nz = cx / w, cz / h;")
sub("d = (hm(u, v) - .55) * depth","d = (hm(u, v) - .55) * depth; d[-1]=d[0]")
sub("(j + 1) * nu + (i + 1) % nu, (j + 1) * nu + i) for j in range(nv - 1) for i in range(nu)]","(j + 1) * nu + (i + 1) % nu, (j + 1) * nu + i) for j in range(nv - 1) for i in range(nu-1)]")
sub("        for i in range(nu):\n            a, b_","        for i in range(nu-1):\n            a, b_")
# 옆면이 안쪽을 보고 있어 구우면 0이 된다: 뒤집는다
sub("    for st, flip in ((0, 1)","    F = [f[::-1] for f in F]\n    for st, flip in ((0, 1)")
sub("/ .006))","/ .015))"); sub("cu.bevel_resolution = 3","cu.bevel_resolution = 1"); sub("g = 90;","g = 48;")
sub("    w = mth(nt, 'MAXIMUM'","    w = mth(nt, 'MAXIMUM'"); sub("ramp(nt, nz.outputs[0], .47, .62), .85))","ramp(nt, nz.outputs[0], .47, .62), .85)); w.node.name='WET'")
exec(head)
lamp_objs=[lo,fl]
exec("def haze(*a,**k): pass\n"+tail[tail.index('LX, LY = -62'):tail.index('# ---------- 카메라')].replace("haze(m, .30)","").replace("k = 40","k = 24"))
bpy.data.objects.remove(bpy.context.object) if False else None
bpy.context.view_layer.update()
beacon=[o for o in bpy.data.objects if o.data and getattr(o.data,'materials',None) and o.data.materials and o.data.materials[0] and o.data.materials[0].name=='beacon'][0]; bpy.data.objects.remove(beacon)
def add_plane():
    m,nt,b,L=newmat('bakesea'); b.inputs['Base Color'].default_value=(.02,.035,.045,1); b.inputs['Roughness'].default_value=.15
    return add('bakesea',[(-300,-300,.0),(300,-300,.0),(300,300,.0),(-300,300,.0)],[(0,1,2,3)],mat=m,parent=None)
SEA=add_plane()
# --- 그룹: 재질별로 합친다
bpy.ops.object.select_all(action='DESELECT')
def group(o):
    if o in (SEA,fl): return None
    if o.type=='CURVE': return 'ropeH' if o.parent is HANG else 'rope'
    n=o.data.materials[0].name if o.data.materials and o.data.materials[0] else '?'
    if o.parent is HANG: return 'glass' if 'glass' in n.lower() else 'lantern'
    for k in('weed','bucket','crate','planter','boulder'):
        if k in n: return k
    return n
G={}
for o in list(bpy.data.objects):
    if o.type in('MESH','CURVE'):
        g_=group(o)
        if g_: G.setdefault(g_,[]).append(o)
M={}
for k_,os_ in G.items():
    ms=[]
    for o in os_:
        o.data=o.data.copy() if o.data.users>1 else o.data
        w=o.matrix_world.copy(); 
        if o.type=='CURVE':
            me_=bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(o); n_=bpy.data.objects.new(k_,me_); C.objects.link(n_); o=n_
        else:
            o.parent=None
        o.matrix_world=w; ms.append(o)
    if k_ in('boulder','lantern'):
        import bmesh
        for o in ms:
            bm=bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=1e-5 if k_=='lantern' else 1e-4); bm.to_mesh(o.data); bm.free()
            d_=o.modifiers.new('d','DECIMATE'); d_.ratio=.5 if k_=='lantern' else min(1,3000/len(o.data.polygons))
            nm_=bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); o.modifiers.clear(); o.data=nm_; nm_.polygons.foreach_set('use_smooth',[True]*len(nm_.polygons))
    bpy.ops.object.select_all(action='DESELECT')
    for o in ms: o.select_set(True)
    bpy.context.view_layer.objects.active=ms[0]
    if len(ms)>1: bpy.ops.object.join()
    bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
    o=bpy.context.object; o.name=k_; M[k_]=o; o.data.calc_loop_triangles(); print(k_,len(o.data.loop_triangles),[m.name for m in o.data.materials],[u.name for u in o.data.uv_layers],flush=True)
ATLAS=[k for k in('wood','pole','soil','planter','bucket','crate') if k in M]; VERT=[k for k in M if k not in ATLAS]
for k_ in ATLAS:
    me_=M[k_].data; me_.uv_layers[0].name='UV0'; u=me_.uv_layers.new(name='UV1'); me_.uv_layers.active=u; 
bpy.ops.object.select_all(action='DESELECT')
def edit(ks):
    bpy.ops.object.select_all(action='DESELECT')
    for k_ in ks: M[k_].select_set(True)
    bpy.context.view_layer.objects.active=M[ks[0]]; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
edit(['soil','planter','bucket','crate']); bpy.ops.uv.smart_project(angle_limit=1.15,island_margin=.002); bpy.ops.object.mode_set(mode='OBJECT')
edit(ATLAS); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale(); bpy.ops.uv.pack_islands(margin=.0025,rotate=True); bpy.ops.object.mode_set(mode='OBJECT')
# --- 굽기 준비
for m in bpy.data.materials:
    if not m.node_tree: continue
    for n in m.node_tree.nodes:
        if n.type=='BSDF_PRINCIPLED':
            for l in list(n.inputs['Normal'].links)+list(n.inputs['Metallic'].links): m.node_tree.links.remove(l)
            n.inputs['Metallic'].default_value=0
S.render.engine='CYCLES'; cy=S.cycles; cy.device='CPU'; cy.samples=SPP_; cy.use_adaptive_sampling=False; cy.max_bounces=4; cy.sample_clamp_indirect=4; cy.caustics_reflective=cy.caustics_refractive=False
B=S.render.bake; B.margin=6; B.use_clear=False
def seltarget(ks):
    bpy.ops.object.select_all(action='DESELECT')
    for k_ in ks: M[k_].select_set(True)
    bpy.context.view_layer.objects.active=M[ks[0]]
def bake(name,type_,spp,atlas=True,vert=True):
    cy.samples=spp; t0=time.time(); kw=dict(pass_filter={'DIRECT','INDIRECT'}) if type_=='DIFFUSE' else {}
    if atlas:
        img=bpy.data.images.new(name,RES,RES,float_buffer=True,alpha=False)
        for k_ in ATLAS:
            for m in M[k_].data.materials:
                nt=m.node_tree; n=nt.nodes.get('BK') or nt.nodes.new('ShaderNodeTexImage'); n.name='BK'; n.image=img; nt.nodes.active=n
        seltarget(ATLAS); bpy.ops.object.bake(type=type_,target='IMAGE_TEXTURES',**kw)
        a=np.empty(RES*RES*4,np.float32); img.pixels.foreach_get(a); np.save(f'out/{name}.npy',a.reshape(RES,RES,4)[...,:3].astype(np.float16))
    if vert:
        for k_ in VERT:
            me_=M[k_].data; nm='_'+name.upper(); at=me_.color_attributes.new(nm,'FLOAT_COLOR','POINT'); me_.color_attributes.active_color=at
        seltarget(VERT); bpy.ops.object.bake(type=type_,target='VERTEX_COLORS',**kw)
    print('BAKE',name,round(time.time()-t0,1),flush=True)
for o in lamp_objs: o.hide_render=True
bake('sky','DIFFUSE',SPP_); bake('ao','AO',max(16,SPP_//3))
lo.hide_render=False; bg.inputs[1].default_value=0
if bg.inputs[1].links: pass
ld.energy=42; bake('lamp','DIFFUSE',SPP_//2)
# 젖은 정도
for k_ in ATLAS:
    for m in M[k_].data.materials:
        nt=m.node_tree; o_=next(n for n in nt.nodes if n.type=='OUTPUT_MATERIAL'); e=nt.nodes.new('ShaderNodeEmission'); w=nt.nodes.get('WET')
        if w: nt.links.new(w.outputs[0],e.inputs[0])
        else: e.inputs[0].default_value=(0,0,0,1)
        nt.links.new(e.outputs[0],o_.inputs[0])
bake('wet','EMIT',4,vert=False)
# --- 내보내기 (형상만; 텍스처는 따로)
seltarget(list(M)); 
for o in M.values(): o.data.materials.clear()
bpy.ops.export_scene.gltf(filepath='out/raft_raw.glb',use_selection=True,export_materials='NONE',export_attributes=True,export_tangents=False,export_yup=True,export_vertex_color='NONE')
print('LAMP',[round(v,3) for v in lo.matrix_world.translation],'HANG',[round(v,3) for v in HANG.matrix_world.translation])
