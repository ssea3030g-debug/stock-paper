# palm frond texture (colour+alpha, normal+roughness): leaflets along a rachis, folded in a V
import numpy as np, math
from PIL import Image, ImageDraw, ImageFilter
W,H=2048,512; S=2  # draw at 2x
rng=np.random.default_rng(5)
col=Image.new('RGBA',(W*S,H*S),(0,0,0,0)); nor=Image.new('RGB',(W*S,H*S),(128,128,255))
dc=ImageDraw.Draw(col); dn=ImageDraw.Draw(nor)
cy=H*S/2
def lerp(a,b,t): return a+(b-a)*t
N=58
for side in (-1,1):
    for i in range(N):
        u=(i+rng.random()*.4)/N; x0=W*S*(.03+u*.93)
        L=H*S*.5*(.25+.75*math.sin(math.pi*min(1,u*1.05+.05))**.7)*(.9+rng.random()*.18)*(1-.55*u**3)
        ang=math.radians(lerp(58,30,u)+rng.normal(0,4)); w=L*.06*(1.15-.4*u)
        # leaflet as a curved lanceolate polygon
        dx,dy=math.cos(ang),side*math.sin(ang); qx,qy=-dy,dx
        pts_l=[];pts_r=[];mid=[]
        for k in range(15):
            t=k/14; d=t*L; px=x0+dx*d; py=cy+dy*d+ (t**2)*L*.05*side*0
            ww=w*math.sin(math.pi*min(1,t*1.08+.02))**.55
            mid.append((px,py)); pts_l.append((px+qx*ww,py+qy*ww)); pts_r.append((px-qx*ww,py-qy*ww))
        g=rng.random(); base=np.array([.16,.27,.07])*(0.75+.5*g)+np.array([.05,.02,-.01])*rng.random()
        if rng.random()<.06: base=np.array([.42,.33,.12])*(0.7+.4*rng.random())   # a dry, yellowed leaflet
        c1=tuple(int(255*min(1,v**(1/2.2))) for v in base)+(255,); c2=tuple(int(255*min(1,(v*.78)**(1/2.2))) for v in base)+(255,)
        dc.polygon(pts_l+mid[::-1],fill=c1); dc.polygon(pts_r+mid[::-1],fill=c2)
        # folded V: each half tilts its normal across the leaflet
        tl=(math.cos(ang+math.pi/2*side*-1),); 
        for half,pts in ((1,pts_l),(-1,pts_r)):
            vx,vy=qx*half*.5,qy*half*.5
            dn.polygon(pts+mid[::-1],fill=(int(128+127*vx),int(128-127*vy),255))
        dc.line(mid,fill=(int(255*.45),int(255*.48),int(255*.22),255),width=max(1,int(w*.12)))
        # torn tip
        if False:
            t=.7+rng.random()*.25; px,py=mid[int(t*14)]; dc.ellipse([px-w*.9,py-w*.9,px+w*.9,py+w*.9],fill=(0,0,0,0))
# rachis
for k in range(2):
    dc.line([(W*S*.0,cy),(W*S*.98,cy)],fill=(int(255*.55),int(255*.5),int(255*.3),255),width=int(H*S*(.03 if k==0 else .015)))
col=col.resize((W,H),Image.LANCZOS); nor=nor.resize((W,H),Image.LANCZOS)
a=np.asarray(col,np.float32)/255
# fine vein/noise detail
n=np.asarray(Image.fromarray((rng.random((H//2,W//2))*255).astype(np.uint8)).resize((W,H),Image.BICUBIC),np.float32)/255
a[...,:3]*= (0.86+.28*n)[...,None]
# bleed colour into transparent pixels for clean mips
m=a[...,3]>.4; c=a[...,:3].copy()
for _ in range(16):
    acc=np.zeros_like(c); w=np.zeros(m.shape,np.float32)
    for dy in (-1,0,1):
        for dx in (-1,0,1): mm=np.roll(np.roll(m,dy,0),dx,1); acc+=np.roll(np.roll(c,dy,0),dx,1)*mm[...,None]; w+=mm
    grow=(~m)&(w>0); c[grow]=acc[grow]/w[grow][:,None]; m=m|grow
a[...,:3]=c
Image.fromarray((np.clip(a,0,1)*255+.5).astype(np.uint8),'RGBA').save('out/tex/frond_d.webp',quality=90,method=5)
nn=np.asarray(nor,np.float32); nn[...,2]=255*.55
Image.fromarray(nn.astype(np.uint8)).save('out/tex/frond_n.webp',quality=90)
Image.fromarray((np.clip(a,0,1)*255).astype(np.uint8),'RGBA').resize((1024,256)).save('/tmp/frond.png')
