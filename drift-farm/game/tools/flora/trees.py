import sys; sys.path.insert(0,'py')
from bakeutil import *
TREES={'island_tree_01':dict(n=150,r=.42),'island_tree_02':dict(n=130,r=.42),'tree_small_02':dict(n=140,r=.38)}
only=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
from cardutil import *
for n,cfg in TREES.items():
    if only and n not in only: continue
    reset(); obs=imp(n); o=join(obs,'tree'); parts=split_by_mat(o)
    leaf=[v for k,v in parts.items() if 'leaves' in k][0]; wood=[v for k,v in parts.items() if 'leaves' not in k]
    # ---- wood: decimate + bake
    if not os.path.exists(f'out/mesh/{n}_wood.npz'):
     bpy.ops.object.select_all(action='DESELECT')
     hiw=[dup(w,'hw'+str(i)) for i,w in enumerate(wood)]
     lo=join([dup(w,'lw'+str(i)) for i,w in enumerate(wood)],'low'); decimate(lo,6000)
     for p in lo.data.polygons: p.use_smooth=True
     bake_set(hiw,lo,1024,n+'_wood',.03)
     save_mesh(n+'_wood',lo)
     for h in hiw+[lo]: bpy.data.objects.remove(h)
    # ---- leaves: cluster centres
    me=leaf.data; P=np.array([leaf.matrix_world@p.center for p in me.polygons]); A=np.array([p.area for p in me.polygons])
    cf=f'out/mesh/{n}_clusters.npz'
    if os.path.exists(cf):
        z=np.load(cf); C,w,ctr=z['C'],z['W'],z['ctr']
    else:
        rng=np.random.default_rng(1); K=cfg['n']; C=P[rng.choice(len(P),K,replace=False,p=A/A.sum())]
        for it in range(12):
            lab=np.concatenate([((P[i:i+50000,None,:]-C[None])**2).sum(-1).argmin(1) for i in range(0,len(P),50000)])
            w=np.bincount(lab,A,K); C=np.stack([np.bincount(lab,A*P[:,j],K) for j in range(3)],1)/np.maximum(w,1e-9)[:,None]
        ctr=(P*A[:,None]).sum(0)/A.sum(); np.savez(cf,C=C,W=w,ctr=ctr)
    # ---- card textures: 4 sample spots on the canopy shell, viewed from outside
    r=cfg['r']; out_d=C-ctr; dist=np.linalg.norm(out_d,axis=1); pick=np.argsort(-w*(dist>np.percentile(dist,40)))[:4]
    setup_render(r)
    # leaves + thin wood both visible in cards
    vis=[leaf]+[v for k,v in parts.items() if 'leaves' not in k and k!=n and 'trunk' not in k]
    for k,v in parts.items():
        if v not in vis: v.hide_render=True
    for v in vis: v.hide_render=False
    files=render_cards(n,vis,C[pick],r,[out_d[i]/dist[i] for i in pick])
    print(files)
