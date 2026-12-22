# Poly Haven(CC0) 질감을 받아 게임용 두 장으로 묶는다: tex/<이름>_d.webp (색 × 틈새 그늘, sRGB), tex/<이름>_n.webp (R,G = 법선 xy, B = 거칠기)
# 쓰기: python3 tools/assets.py [이름 ...]   (Pillow, numpy). 새 질감은 T에 한 줄 더하고 돌리면 look.js의 texinfo.json도 갱신된다.
import io, json, os, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'tex')
T = {
  'planks': 'weathered_brown_planks', 'planks_grey': 'wood_planks_grey', 'planks_dark': 'dark_wooden_planks', 'planks_paint': 'distressed_painted_planks', 'wood': 'rough_wood', 'wood_fine': 'fine_grained_wood', 'driftwood': 'bark_willow_02',
  'bark': 'pine_bark', 'bark_palm': 'palm_tree_bark', 'bark_smooth': 'bark_platanus',
  'cliff': 'rock_face_03', 'rock': 'rock_boulder_dry', 'rock_wet': 'low_tide_rocks', 'rock_mossy': 'mossy_rock', 'rock_dark': 'dark_rock', 'seaside': 'seaside_rock',
  'sand': 'coast_sand_05', 'sand_wet': 'damp_beach_sand', 'grass': 'leafy_grass', 'grass_dry': 'withered_grass', 'forest': 'forest_leaves_02', 'dirt': 'brown_mud_leaves_01', 'mud': 'brown_mud_dry', 'gravel': 'gravel_floor_02', 'coral': 'coral_ground_02', 'snow': 'snow_02',
  'rust': 'rusty_metal_02', 'rust_paint': 'rusty_painted_metal', 'rust_heavy': 'rust_coarse_01', 'iron_sheet': 'rusty_corrugated_iron', 'metal': 'metal_plate_02', 'metal_blue': 'blue_metal_plate', 'grate': 'metal_grate_rusty',
  'linen': 'rough_linen', 'burlap': 'hessian_230', 'denim': 'denim_fabric', 'leather': 'brown_leather',
  'stone_wall': 'old_stone_wall', 'stone_block': 'large_sandstone_blocks_01', 'brick': 'red_brick_03', 'plaster': 'worn_plaster_wall', 'concrete': 'concrete_wall_008', 'cobble': 'cobblestone_floor_08', 'roof': 'roof_slates_02', 'thatch': 'thatch_roof_angled',
}
ROT = {'planks_grey', 'planks_paint', 'wood', 'driftwood', 'bark', 'bark_palm', 'bark_smooth'}   # 결이 세로인 나무는 돌려서 가로로 맞춘다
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
os.makedirs(OUT, exist_ok=True); P = f'{OUT}/texinfo.json'; info = json.load(open(P)) if os.path.exists(P) else {}
want = sys.argv[1:] or [n for n in T if n not in info]
for n, i in ThreadPoolExecutor(4).map(one, want):
    if i: info[n] = i
json.dump(dict(sorted(info.items())), open(P, 'w'), separators=(',', ':')); print(len(info), '개')
