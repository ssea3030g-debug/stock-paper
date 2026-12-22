import numpy as np,os
from PIL import Image
from concurrent.futures import ThreadPoolExecutor as T
A='assets/';O='site/tex/'
def op(p,s): return Image.open(p).convert('RGB').resize((s,s),Image.LANCZOS)
def sv(i,n,q): i.save(O+n+'.webp',quality=q,method=4)
J=[]
def pbr(n,folder,s,arm=None):
    f=lambda k:A+folder+'/'+next(x for x in sorted(os.listdir(A+folder)) if k in x)
    J.append(lambda:sv(op(f('diff' if arm else 'Diffuse'),s),n+'_d',84)); J.append(lambda:sv(op(f('nor_gl'),s),n+'_n',88))
    J.append(lambda:sv(op(f('_arm_') if arm else f('Rough'),s//2),n+'_r',80))
pbr('wood','rough_wood',2048); pbr('soil','brown_mud_leaves_01',1024)
for n,m,s in(('planter','planter_box_01',1024),('bucket','wooden_bucket_01',1024),('crate','wooden_crate_01',1024),('weed','weed_plant_02',1024),('lantern','Lantern_01',1024),('boulder','boulder_01',512)): pbr(n,m+'/textures',s,True)
def sky():
    a=np.load('out/skyraw.npy').astype(np.float32); K=1.5; v=np.clip(a/(a+K),0,1)**(1/2.2)*255+np.random.default_rng(1).random(a.shape)-.0
    im=Image.fromarray(np.clip(v,0,255).astype(np.uint8)); im.save(O+'sky.webp',quality=86,method=4); im.resize((4096,im.height//2),Image.LANCZOS).save(O+'sky4k.webp',quality=86); print(im.size)
J.append(sky)
list(T(3).map(lambda f:f(),J))
