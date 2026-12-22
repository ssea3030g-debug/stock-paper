# 등대섬·바깥 장소 전용 질감(tex/p_*). assets.py와 같은 방식이지만 texinfo.json은 건드리지 않고 크기(m)만 출력한다 → pbr.js의 PT 표에 적는다.
# Poly Haven(CC0) 질감을 받아 게임용 두 장으로 묶는다: tex/<이름>_d.webp (색 × 틈새 그늘, sRGB), tex/<이름>_n.webp (R,G = 법선 xy, B = 거칠기)
# 쓰기: python3 tools/assets.py [이름 ...]   (Pillow, numpy). 새 질감은 T에 한 줄 더하고 돌리면 look.js의 texinfo.json도 갱신된다.
import io, json, os, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'tex')
T = {
  'p_iron': 'rusty_metal_05', 'p_iron2': 'rusty_metal_04', 'p_drum': 'rusty_metal_03', 'p_sheet': 'rusty_metal_sheet', 'p_verd': 'green_metal_rust',
  'p_marble': 'marble_rock_01', 'p_plate': 'metal_plate', 'p_burnt': 'burned_ground_01', 'p_coralwall': 'coral_stone_wall', 'p_corr': 'worn_corrugated_iron',
}
ROT = {'p_none', 'planks_grey', 'planks_paint', 'wood', 'driftwood', 'bark', 'bark_palm', 'bark_smooth'}   # 결이 세로인 나무는 돌려서 가로로 맞춘다
GREY = {'linen': .62}                                                                      # 색을 빼고 평균 밝기(선형)를 맞춘다
def get(u): return urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'asset-script'}), timeout=120).read()
def img(f, ks):
    for k in ks:
        if k in f: x = f[k]['1k']; return Image.open(io.BytesIO(get((x.get('jpg') or x['png'])['url'])))
def one(n):
    try:
        a = T[n]; f = json.loads(get(f'https://api.polyhaven.com/files/{a}')); dim = json.loads(get(f'https://api.polyhaven.com/info/{a}')).get('dimensions') or [2000]
        d = np.asarray(img(f, ['Diffuse', 'diff', 'col_01', 'col_1', 'Color']).convert('RGB'), np.float32) / 255; nor = np.asarray(img(f, ['nor_gl']).convert('RGB')); r = np.asarray(img(f, ['Rough', 'rough']).convert('L').resize(nor.shape[1::-1]))
        ao = img(f, ['AO', 'ao']); o = np.asarray(ao.convert('L').resize(d.shape[1::-1]), np.float32)[..., None] / 255 if ao else 1.
        if n in GREY: l = d @ [.3, .59, .11]; d = np.repeat((l * GREY[n] ** (1 / 2.2) / l.mean())[..., None], 3, 2)
        if n in ROT: d = np.rot90(d); o = np.rot90(o) if ao else 1.; r = np.rot90(r); nor = np.rot90(nor); nor = np.dstack([255 - nor[..., 1], nor[..., 0], nor[..., 2]])
        d = (np.clip(d * (o ** .55 if ao else 1.), 0, 1) * 255 + .5).astype(np.uint8); Image.fromarray(d).save(f'{OUT}/{n}_d.webp', quality=80, method=6)
        p = np.dstack([nor[..., 0], nor[..., 1], r]); Image.fromarray(p).save(f'{OUT}/{n}_n.webp', quality=84, method=6, use_sharp_yuv=True)
        m = (d.reshape(-1, 3) / 255.) ** 2.2
        return n, {'m': round(dim[0] / 1000, 2), 'avg': [round(float(x), 4) for x in m.mean(0)], 'rough': round(float(r.mean() / 255), 2)}
    except Exception as e: print('실패', n, repr(e)); return n, None
os.makedirs(OUT, exist_ok=True)
for n, i in ThreadPoolExecutor(4).map(one, sys.argv[1:] or list(T)): print(n, i)
