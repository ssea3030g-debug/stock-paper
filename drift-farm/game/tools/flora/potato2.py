# 감자 포기 네 단계 그림 (갑판 텃밭 billboard용, RGBA 512): 1 새싹 2 잎 3 꽃 4 다 자람(누렇게)
import numpy as np, sys; sys.path.insert(0,'py'); import cards
from PIL import Image, ImageDraw
def load(k): d=np.asarray(Image.open(f'/tmp/pc_pot_d{k}.png').convert('RGBA'),np.float32)/255; return d
def fit(d,scale):  # shrink toward bottom centre
    im=Image.fromarray((d*255).astype(np.uint8),'RGBA'); s=int(512*scale); im=im.resize((s,s),Image.LANCZOS); out=Image.new('RGBA',(512,512),(0,0,0,0)); out.paste(im,((512-s)//2,512-s)); return np.asarray(out,np.float32)/255
def bush(ks,scale,seed):
    rng=np.random.default_rng(seed); acc=np.zeros((512,512,4),np.float32)
    for i,k in enumerate(ks):
        d=fit(load(k),scale*(.8+.3*rng.random()))
        sh=int((i-(len(ks)-1)/2)*70*scale); d=np.roll(d,sh,1)
        a=d[...,3:]; acc[...,:3]=acc[...,:3]*(1-a)+d[...,:3]*a; acc[...,3:]=acc[...,3:]+a*(1-acc[...,3:])
    return acc
def flowers(img,n,seed):
    rng=np.random.default_rng(seed); im=Image.fromarray((img*255).astype(np.uint8),'RGBA'); dr=ImageDraw.Draw(im)
    a=img[...,3]; ys,xs=np.where(a[:300]>.5)
    for _ in range(n):
        i=rng.integers(len(ys)); x,y=xs[i],ys[i]
        if y>260: continue
        c=(236,232,240,255) if rng.random()<.6 else (190,160,220,255)
        for p in range(5):
            t=p/5*6.283+rng.random(); px,py=x+np.cos(t)*7,y+np.sin(t)*7; dr.ellipse([px-5,py-5,px+5,py+5],fill=c)
        dr.ellipse([x-3,y-3,x+3,y+3],fill=(240,200,40,255))
    return np.asarray(im,np.float32)/255
st={1:bush([5],.45,1),2:bush([4,5,3],.75,2),3:flowers(bush([2,4,3],.95,3),14,4),4:bush([2,4,3],.9,5)}
st[4][...,:3]*=np.array([1.25,1.05,.55]); st[4][...,:3]=np.clip(st[4][...,:3],0,1)
for k,d in st.items():
    c=cards.dilate(d[...,:3],(d[...,3]>.4).astype(np.float32),it=12)
    Image.fromarray((np.dstack([c,d[...,3]])*255+.5).clip(0,255).astype(np.uint8),'RGBA').save(f'out/tex/potato{k}_d.webp',quality=90)
S=Image.new('RGBA',(2048,512),(90,110,140,255))
for k in range(1,5): S.alpha_composite(Image.open(f'out/tex/potato{k}_d.webp'),((k-1)*512,0))
S.convert('RGB').resize((1024,256)).save('/tmp/pot.jpg')
