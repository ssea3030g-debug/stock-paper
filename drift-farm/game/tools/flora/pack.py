# out/mesh/*.npz -> isle_flora.txt (base64) + isle_flora.json ; textures out/tex -> isle_*.webp
import numpy as np, json, glob, os, base64, shutil, sys
DST=sys.argv[1] if len(sys.argv)>1 else 'site'; os.makedirs(DST+'/tex',exist_ok=True)
SKIP=('_clusters',)
blob=bytearray(); toc={}
def put(a):
    while len(blob)%4: blob.append(0)
    o=len(blob); blob.extend(a.tobytes()); return [o,a.size,a.dtype.name]
for f in sorted(glob.glob('out/mesh/*.npz')):
    k=os.path.basename(f)[:-4]
    if k.endswith(SKIP): continue
    z=np.load(f); P=z['P'].astype(np.float64); lo,hi=P.min(0),P.max(0); sz=np.maximum(hi-lo,1e-6)
    q=np.zeros((len(P),4),np.uint16); q[:,:3]=np.round((P-lo)/sz*65535)
    nr=np.zeros((len(P),4),np.int8); nr[:,:3]=np.round(np.clip(z['N'],-1,1)*127)
    U=z['U'].astype(np.float64); ul,uh=U.min(0),U.max(0); us=np.maximum(uh-ul,1e-6)
    m={'lo':lo.round(5).tolist(),'size':sz.round(5).tolist(),'pos':put(q),'nor':put(nr),'uv':put(np.round((U-ul)/us*65535).astype(np.uint16)),'uvX':[*ul.round(6).tolist(),*us.round(6).tolist()]}
    if 'C' in z:
        c=np.zeros((len(P),4),np.uint8); c[:,:3]=np.clip(z['C']*255+.5,0,255); m['col']=put(c)
    I=z['I']; m['idx']=put(I.astype(np.uint16 if len(P)<65536 else np.uint32)); toc[k]=m
open(DST+'/isle_flora.txt','w').write(base64.b64encode(blob).decode()); json.dump(toc,open(DST+'/isle_flora.json','w'))
for t in glob.glob('out/tex/*.webp'): shutil.copy(t,DST+'/tex/isle_'+os.path.basename(t))
print(len(toc),'meshes',round(len(blob)/1e6,2),'MB; tex',round(sum(os.path.getsize(t) for t in glob.glob('out/tex/*.webp'))/1e6,2),'MB')
