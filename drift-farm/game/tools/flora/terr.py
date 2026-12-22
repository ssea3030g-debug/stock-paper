import numpy as np
from PIL import Image
for src,dst in [('coast_sand_01','sand'),('sparse_grass','grass'),('dirt_floor','dirt'),('leafy_grass','grass2'),('forest_leaves_04','forest')]:
    p=f'assets/tex/{src}/'; S=1024
    d=np.asarray(Image.open(p+'Diffuse.jpg').convert('RGB').resize((S,S),Image.LANCZOS),np.float32)/255
    ao=np.asarray(Image.open(p+'AO.jpg').convert('L').resize((S,S),Image.LANCZOS),np.float32)/255
    d=d*(0.55+.45*ao)[...,None]**1.0
    n=np.asarray(Image.open(p+'nor_gl.jpg').convert('RGB').resize((S,S),Image.LANCZOS))
    r=np.asarray(Image.open(p+'Rough.jpg').convert('L').resize((S,S),Image.LANCZOS))
    Image.fromarray((np.clip(d,0,1)*255+.5).astype(np.uint8)).save(f'out/tex/t_{dst}_d.webp',quality=86)
    Image.fromarray(np.dstack([n[...,0],n[...,1],r])).save(f'out/tex/t_{dst}_n.webp',quality=88)
    lin=(np.clip(d,0,1)**2.2).reshape(-1,3).mean(0); print(dst,lin.round(4))
