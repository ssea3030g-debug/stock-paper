# leaf-cluster cards: atlas textures + canopy card meshes from the cluster centres
import numpy as np, sys, os
from PIL import Image
TILE=512
def blur(a,r):
    from PIL import ImageFilter
    return np.asarray(Image.fromarray((np.clip(a,0,1)*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r)),np.float32)/255
def vnoise(s,f,seed):
    rng=np.random.default_rng(seed); g=rng.random((f+1,f+1)).astype(np.float32)
    return np.asarray(Image.fromarray((g*255).astype(np.uint8)).resize((s,s),Image.BICUBIC),np.float32)/255
def dilate(col,a,it=24):
    c=col*a[...,None]; w=a.copy()
    for _ in range(it):
        cs=sum(np.roll(np.roll(c,dy,0),dx,1) for dy in (-1,0,1) for dx in (-1,0,1)); ws=sum(np.roll(np.roll(w,dy,0),dx,1) for dy in (-1,0,1) for dx in (-1,0,1))
        m=w<.5; c[m]=cs[m]; w[m]=np.minimum(ws[m],1)
    return np.where(w[...,None]>0,c/np.maximum(w[...,None],1e-6),col)
def atlas(prefix,files_d,files_n,outname,mask=True,rough=.55,seed=0):
    global TILE
    D=[];N=[]
    for k,(fd,fn) in enumerate(zip(files_d,files_n)):
        d=np.asarray(Image.open(fd).convert('RGBA'),np.float32)/255; n=np.asarray(Image.open(fn).convert('RGBA'),np.float32)/255
        a=d[...,3]
        if mask:
            yy,xx=np.mgrid[0:TILE,0:TILE]/(TILE-1)*2-1; rr=np.sqrt(xx**2+yy**2)+(vnoise(TILE,7,seed+k)-.5)*.45
            a=a*np.clip((1-rr)/.18,0,1)
        a=(a>.5).astype(np.float32)*0+a
        col=dilate(d[...,:3],(a>.35).astype(np.float32)); nn=dilate(n[...,:3],(a>.35).astype(np.float32))
        D.append(np.dstack([col,a])); N.append(np.dstack([nn[...,0],nn[...,1],np.full(a.shape,rough)]))
    Dd=np.concatenate(D,1); Nn=np.concatenate(N,1)
    Image.fromarray((np.clip(Dd,0,1)*255+.5).astype(np.uint8),'RGBA').save(f'out/tex/{outname}_d.webp',quality=90,method=5)
    Image.fromarray((np.clip(Nn,0,1)*255+.5).astype(np.uint8),'RGB').save(f'out/tex/{outname}_n.webp',quality=90,method=5)
def canopy(n,r,tiles=4,extra=.5,seed=3):
    z=np.load(f'out/mesh/{n}_clusters.npz'); C=z['C']; W=z['W']; ctr=z['ctr']
    Y=lambda a: np.stack([a[...,0],a[...,2],-a[...,1]],-1); C=Y(C); ctr=Y(ctr)
    rng=np.random.default_rng(seed); keep=W>np.percentile(W,8); C=C[keep]; W=W[keep]
    ext=np.percentile(np.linalg.norm((C-ctr)*[1,1.3,1],axis=1),95)
    P=[];Nm=[];U=[];Co=[];I=[]
    for i,c in enumerate(C):
        for rep in range(1+(rng.random()<extra)):
            out=c-ctr; out[1]*=.6; out/=np.linalg.norm(out)+1e-6
            f=out+rng.normal(0,.55,3); f/=np.linalg.norm(f)
            t=np.cross(f,[0,1,0]); t/= np.linalg.norm(t)+1e-6; b=np.cross(t,f)
            a=rng.random()*6.283; t,b=t*np.cos(a)+b*np.sin(a),-t*np.sin(a)+b*np.cos(a)
            s=r*(.95+rng.random()*.35)*(1 if rep==0 else .85); tile=rng.integers(tiles); flip=rng.random()<.5
            cc=c+rng.normal(0,.05,3)
            base=len(P)
            for du,dv in ((-1,-1),(1,-1),(1,1),(-1,1)):
                p=cc+t*du*s+b*dv*s; P.append(p)
                nr=p-ctr; nr[1]*=.75; nr/=np.linalg.norm(nr)+1e-6; Nm.append(nr)
                u=(du*.5+.5); u=1-u if flip else u; U.append(((tile+u)/tiles,dv*.5+.5))
                dep=np.linalg.norm((p-ctr)*[1,1.3,1])/ext; ao=np.clip(.32+.68*dep,0,1)*np.clip(.75+.35*(p[1]-ctr[1])/ext,.55,1.1)
                Co.append((ao,ao,ao))
            I+= [base,base+1,base+2,base,base+2,base+3]
    P=np.array(P,np.float32); np.savez(f'out/mesh/{n}_leaf.npz',P=P,N=np.array(Nm,np.float32),U=np.array(U,np.float32),I=np.array(I,np.uint32),C=np.clip(np.array(Co,np.float32),0,1))
    print(n,'cards',len(P)//4,P.min(0).round(2),P.max(0).round(2))
if __name__=='__main__':
    R={'island_tree_01':.42,'island_tree_02':.42,'tree_small_02':.38}
    for n in sys.argv[1:]:
        atlas(n,[f'/tmp/card_{n}_d{k}.png' for k in range(4)],[f'/tmp/card_{n}_n{k}.png' for k in range(4)],n+'_leaf')
        canopy(n,R[n])
