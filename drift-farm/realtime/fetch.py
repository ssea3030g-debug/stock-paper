# Poly Haven(CC0) 자료를 assets/에 받는다
import json, os, urllib.request
from concurrent.futures import ThreadPoolExecutor
A = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'assets')
UA = {'User-Agent': 'blender-script'}
def get(u): return urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=120).read()
jobs = []
for m in ['Lantern_01', 'planter_box_01', 'weed_plant_02', 'wooden_bucket_01', 'wooden_crate_01', 'boulder_01']:
    f = json.loads(get(f'https://api.polyhaven.com/files/{m}'))['gltf']['2k']['gltf']
    jobs.append((f['url'], f'{m}/{m}.gltf')); jobs += [(v['url'], f'{m}/{k}') for k, v in f['include'].items()]
for t in ['rough_wood', 'brown_mud_leaves_01']:
    f = json.loads(get(f'https://api.polyhaven.com/files/{t}'))
    for k in ('Diffuse', 'Rough', 'nor_gl', 'Displacement'):
        x = f[k]['4k' if t == 'rough_wood' else '2k']; x = x.get('jpg') or x['png']; jobs.append((x['url'], f'{t}/{k}.' + x['url'].rsplit('.', 1)[1]))
h = json.loads(get('https://api.polyhaven.com/files/belfast_sunset_puresky'))['hdri']['8k']['hdr']; jobs.append((h['url'], 'sky.hdr'))
def dl(j):
    p = os.path.join(A, j[1])
    if not os.path.exists(p): os.makedirs(os.path.dirname(p), exist_ok=True); d = get(j[0]); open(p, 'wb').write(d)
list(ThreadPoolExecutor(6).map(dl, jobs))
