import sys; sys.path.insert(0,'py')
from cardutil import *
from PIL import Image
only=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
def objs_sorted(obs): return sorted(obs,key=lambda o:(o.matrix_world@o.data.vertices[0].co).x if o.data.vertices else 0)
def side_cards(n,pick,label,shrink=1.0):
    reset(); obs=imp(n); obs=[o for o in obs if len(o.data.polygons)]
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs: o.select_set(True)
    bpy.context.view_layer.objects.active=obs[0]; bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
    # loose clumps along x
    j=join(obs,'all'); bpy.ops.mesh.separate(type='LOOSE'); parts=list(bpy.context.selected_objects)
    cen=lambda o: sum((v.co for v in o.data.vertices),mathutils.Vector())/len(o.data.vertices)
    # group loose parts into clumps by x gaps
    parts.sort(key=lambda o:cen(o).x); groups=[]; 
    for o in parts:
        xs=[v.co.x for v in o.data.vertices]
        if groups and min(xs)<groups[-1][1]+.02: groups[-1][0].append(o); groups[-1][1]=max(groups[-1][1],max(xs))
        else: groups.append([[o],max(xs)])
    groups=[g[0] for g in groups]; print(n,'clumps',len(groups))
    setup_render(.5); files={'d':[],'n':[]}
    sel=[groups[i] for i in pick if i<len(groups)]
    allo=[o for g in groups for o in g]
    for mode in 'dn':
        emit_mats([groups[0][0]],mode)   # materials are shared
        for k,G in enumerate(sel):
            for o in allo: o.hide_render=o not in G
            V=np.array([v.co[:] for o in G for v in o.data.vertices]); lo,hi=V.min(0),V.max(0)
            H=max(hi[2]-lo[2],hi[0]-lo[0],hi[1]-lo[1])*1.04*shrink; cx,cy=(lo[0]+hi[0])/2,(lo[1]+hi[1])/2
            cam=bpy.data.objects.get('cam') or bpy.data.objects.new('cam',bpy.data.cameras.new('cam'))
            if cam.name not in bpy.context.scene.collection.objects: bpy.context.scene.collection.objects.link(cam)
            cam.data.type='ORTHO'; cam.data.ortho_scale=H; bpy.context.scene.camera=cam
            cam.location=(cx,cy-20,lo[2]+H/2-.002); cam.rotation_euler=(math.pi/2,0,0); cam.data.clip_start=1; cam.data.clip_end=60
            f=f'/tmp/pc_{label}_{mode}{k}.png'; bpy.context.scene.render.filepath=f; bpy.ops.render.render(write_still=True); files[mode].append(f)
            if mode=='d': print('card',label,k,'w/h',round(H,3))
    return files
def geo_set(n,label,res=1024,maxtris=None):
    reset(); obs=[o for o in imp(n) if len(o.data.polygons)]
    m=obs[0].data.materials[0]
    for k,o in enumerate(objs_sorted(obs)):
        bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active=o
        bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
        V=np.array([v.co[:] for v in o.data.vertices]); c=V.mean(0); zmin=V[:,2].min()
        for v in o.data.vertices: v.co.x-=c[0]; v.co.y-=c[1]; v.co.z-=zmin
        if maxtris: decimate(o,maxtris)
        save_mesh(f'{label}{k}',o)
    d=Image.open(bpy.path.abspath(img_of(m,'diff').filepath)).convert('RGB').resize((res,res),Image.LANCZOS)
    nm=np.asarray(Image.open(bpy.path.abspath(img_of(m,'nor').filepath)).convert('RGB').resize((res,res),Image.LANCZOS)); arm=np.asarray(Image.open(bpy.path.abspath(img_of(m,'arm').filepath)).convert('RGB').resize((res,res),Image.LANCZOS))
    d.save(f'{OUT}/tex/{label}_d.webp',quality=88); Image.fromarray(np.dstack([nm[...,0],nm[...,1],arm[...,1]])).save(f'{OUT}/tex/{label}_n.webp',quality=90)
import cards
def run(k): return not only or k in only
if run('potato'):
    f=side_cards('nettle_plant',[0,1,2,3,4,5],'pot')
if run('grass'):
    f=side_cards('grass_medium_01',[0,3,6,9,12,15],'grass'); cards.atlas('g',f['d'],f['n'],'grass',mask=False,rough=.6)
if run('flower'):
    f1=side_cards('dandelion_01',[0,2,4],'dand'); f2=side_cards('celandine_01',[0,2,4],'cel')
    cards.atlas('f',f1['d']+f2['d'],f1['n']+f2['n'],'flower',mask=False,rough=.6)
if run('fern'): geo_set('fern_02','fern')
if run('shrub'): geo_set('shrub_02','shrub')
if run('branch'): geo_set('dry_branches_medium_01','branch',512,900)
