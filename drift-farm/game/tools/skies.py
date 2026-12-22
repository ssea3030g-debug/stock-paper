# Poly Haven(CC0) 하늘 HDR → tex/sky_<이름>.webp (해 원반은 지우고 해를 가운데 u=.5로 돌림, 위쪽만). 정보는 sky.js의 SKIES에 옮긴다.
# 쓰기: ../realtime/bl/bin/python tools/skies.py   (bpy, numpy, pillow)
import bpy, numpy as np, os, sys, json, urllib.request, tempfile
from concurrent.futures import ThreadPoolExecutor
from PIL import Image
S = {'dawn': 'kloppenheim_06_puresky', 'noon': 'kloofendal_48d_partly_cloudy_puresky', 'noon2': 'kloofendal_38d_partly_cloudy_puresky', 'dusk': 'belfast_sunset_puresky', 'night': 'qwantani_moonrise_puresky', 'grey': 'mud_road_puresky', 'storm': 'overcast_soil_puresky'}
D = os.environ.get('HDR_DIR', tempfile.gettempdir() + '/hdr'); os.makedirs(D, exist_ok=True); OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'tex')
UA = {'User-Agent': 'asset-script'}; get = lambda u: urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=200).read()
def dl(n):
    p = f'{D}/{S[n]}.hdr'
    if not os.path.exists(p): open(p, 'wb').write(get(json.loads(get(f'https://api.polyhaven.com/files/{S[n]}'))['hdri']['4k']['hdr']['url']))
list(ThreadPoolExecutor(4).map(dl, S)); K = 1.5; ROWS = 1088; info = {}
for n in sys.argv[1:] or S:
    im = bpy.data.images.load(f'{D}/{S[n]}.hdr'); W, H = im.size; a = np.empty(W * H * 4, np.float32); im.pixels.foreach_get(a); a = a.reshape(H, W, 4)[::-1, :, :3].copy(); bpy.data.images.remove(im)
    el = np.pi / 2 - (np.arange(H) + .5) / H * np.pi; L = a @ np.array([.2126, .7152, .0722], np.float32); up = L.copy(); up[H // 2 + 8:] = 0
    # 해: 가장 밝은 자리(살짝 번지게 해서 찾는다)
    b = up[:H // 2 + 16].reshape((H // 2 + 16) // 8, 8, W // 8, 8).mean((1, 3)); y, x = np.unravel_index(b.argmax(), b.shape); y = y * 8 + 4; x = x * 8 + 4; se = el[y]
    if n in ('grey', 'storm'): x = W // 2
    a = np.roll(a, W // 2 - x, 1); L = np.roll(L, W // 2 - x, 1); az = (np.arange(W) + .5 - W / 2) / W * 2 * np.pi
    cosd = np.clip(np.sin(el)[:, None] * np.sin(se) + np.cos(el)[:, None] * np.cos(se) * np.cos(az)[None], -1, 1); ang = np.degrees(np.arccos(cosd))
    ring = a[(ang > 2.6) & (ang < 3.6) & (el[:, None] > .003)]; cap = np.percentile(ring @ np.array([.2126, .7152, .0722]), 90) * 1.6
    w = np.cos(el)[:, None] * np.maximum(np.sin(el), 0)[:, None] * (np.pi / H) * (2 * np.pi / W); E0 = (a * w[..., None]).sum((0, 1))
    k = np.minimum(1, cap / np.maximum(L, 1e-6)); sunk = np.where((ang < 5) & (n not in ('grey', 'storm')), k, 1.); a *= sunk[..., None]; E1 = (a * w[..., None]).sum((0, 1))
    band = a[int(H * .472):H // 2 - 3]; aa = np.abs(np.degrees(az)); horS = band[:, aa < 28].mean((0, 1)); horA = band[:, aa > 80].mean((0, 1)); s = a[:ROWS]; mean = float(E1 @ np.array([.2126, .7152, .0722]) / np.pi)
    v = s / mean * .35; v = v / (v + K); im = Image.fromarray((np.clip(v, 0, 1) ** (1 / 2.2) * 255 + np.random.default_rng(1).random(v.shape) * .999).astype(np.uint8)); im.save(f'{OUT}/sky_{n}.webp', quality=88, method=6)
    info[n] = dict(el=round(float(np.degrees(se)), 1), rel_sun=[round(float(q), 2) for q in (E0 - E1) / (np.pi * mean)], E=[round(float(q), 3) for q in E1 / (np.pi * mean)], horS=[round(float(q), 3) for q in horS / mean * .35], horA=[round(float(q), 3) for q in horA / mean * .35]); print(n, info[n], os.path.getsize(f'{OUT}/sky_{n}.webp') // 1024, 'KB', flush=True)
