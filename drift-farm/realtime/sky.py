import bpy,numpy as np
im=bpy.data.images.load(__import__('os').path.abspath('assets/sky.hdr')); W,H=im.size
a=np.empty(W*H*4,np.float32); im.pixels.foreach_get(a); a=a.reshape(H,W,4)[::-1,:,:3]
print(W,H,[round(float(np.percentile(a[:H//2],p)),3) for p in(1,10,50,90,99,99.9,99.99,100)]); i=np.unravel_index(a.sum(2).argmax(),(H,W)); print('sun',i,a[i])
np.save('out/skyraw.npy',a[:H//2+200].astype(np.float16))
