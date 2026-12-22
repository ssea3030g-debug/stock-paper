# Blender의 AgX Medium High Contrast(노출 0)를 32단 3D LUT로 뽑는다. 입력 축: log2(x/.18), -10..+6.5
import bpy, numpy as np, os
bpy.ops.wm.read_factory_settings(use_empty=True)
S=bpy.context.scene; S.view_settings.view_transform='AgX'; S.view_settings.look='AgX - Medium High Contrast'; S.view_settings.exposure=0
n=32; ax=.18*2.0**(np.linspace(0,1,n)*16.5-10)
a=np.ones((n,n*n,4),np.float32)
b,g,r=np.meshgrid(ax,ax,ax,indexing='ij')           # [b][g][r] → 가로 b*n+r, 세로 g(위에서 아래)
a[...,0]=r.transpose(1,0,2).reshape(n,n*n); a[...,1]=g.transpose(1,0,2).reshape(n,n*n); a[...,2]=b.transpose(1,0,2).reshape(n,n*n)
im=bpy.data.images.new('l',n*n,n,float_buffer=True,alpha=False); im.colorspace_settings.name='Linear Rec.709'; im.pixels.foreach_set(a[::-1].ravel())
S.render.image_settings.file_format='PNG'; S.render.image_settings.color_mode='RGB'; S.render.image_settings.color_depth='8'; S.render.dither_intensity=0
im.save_render(os.path.abspath('site/tex/agx.png'),scene=S)
