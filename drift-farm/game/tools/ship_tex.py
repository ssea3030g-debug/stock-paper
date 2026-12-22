# 배 스레드 전용 질감(tex/ship_*): 밧줄, 통나무 마구리, 돛천, 검게 칠한 판자. 쓰기: python3 tools/ship_tex.py [Poly Haven 원본 폴더]
# 형식은 look.js와 같다: _d = 색(sRGB), _n = R,G 법선 xy · B 거칠기
import os, sys, io, json, urllib.request
import numpy as np
from PIL import Image, ImageFilter
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'tex'); SRC = sys.argv[1] if len(sys.argv) > 1 else '/home/user/assets/t'
rng = np.random.default_rng(7)
def save(n, d, nor, r):
    Image.fromarray((np.clip(d, 0, 1) * 255 + .5).astype(np.uint8)).save(f'{OUT}/{n}_d.webp', quality=82, method=6)
    Image.fromarray(np.dstack([nor[..., 0], nor[..., 1], (np.clip(r, 0, 1) * 255).astype(np.uint8)])).save(f'{OUT}/{n}_n.webp', quality=86, method=6, use_sharp_yuv=True)
def nmap(h, k):   # 높이 → 법선(R,G)
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k
    n = np.dstack([-gx, gy, np.ones_like(h)]); n /= np.linalg.norm(n, axis=2, keepdims=True); return ((n * .5 + .5) * 255).astype(np.uint8)
def noise(H, W, s, oct=4):   # 이어지는 값 잡음
    o = np.zeros((H, W)); a = 1; t = 0
    for k in range(oct):
        g = rng.random((max(2, H // s), max(2, W // s))); im = Image.fromarray((g * 255).astype(np.uint8)).resize((W, H), Image.BICUBIC)
        o += np.asarray(im, np.float32) / 255 * a; t += a; a *= .5; s = max(1, s // 2)
    return o / t
def tile_noise(H, W, cells):   # 주기적인 잡음 (가장자리가 이어지게: 격자를 감싸서 보간)
    g = rng.random((cells[0], cells[1])); g = np.pad(g, ((0, 1), (0, 1)), mode='wrap')
    y = np.linspace(0, cells[0], H, endpoint=False); x = np.linspace(0, cells[1], W, endpoint=False)
    yi = y.astype(int); xi = x.astype(int); fy = (y - yi)[:, None]; fx = (x - xi)[None, :]; fy = fy * fy * (3 - 2 * fy); fx = fx * fx * (3 - 2 * fx)
    a = g[yi][:, xi]; b = g[yi][:, xi + 1]; c = g[yi + 1][:, xi]; d = g[yi + 1][:, xi + 1]
    return a * (1 - fx) * (1 - fy) + b * fx * (1 - fy) + c * (1 - fx) * fy + d * fx * fy
def fbm(H, W, c0, oct=5):
    o = 0; a = 1; t = 0
    for k in range(oct): o = o + tile_noise(H, W, (c0[0] * 2 ** k, c0[1] * 2 ** k)) * a; t += a; a *= .5
    return o / t

# —— 밧줄: 세 가닥 꼰 마닐라. 가로(u) = 밧줄 길이, 세로(v) = 둘레 한 바퀴. 한 장 = 길이 0.12m 둘레 1바퀴 ——
H, W = 256, 512
y, x = np.mgrid[0:H, 0:W] / np.array([H, W])[:, None, None]
tw = (x * 4 + y * 3) % 1                      # 가닥: 비스듬한 줄 3개가 한 바퀴를 돈다
strand = np.sin(np.pi * tw) ** .6
fib = (np.sin((x * 64 + y * 14) * 2 * np.pi) * .5 + .5) * .35 + fbm(H, W, (8, 32)) * .65
h = strand * .8 + fib * .2
col = np.array([.50, .38, .23]) ** 2.2      # 마닐라 삼 (선형)
tone = (.45 + .75 * strand * (.7 + .3 * fib))[..., None] * col * (.85 + .3 * fbm(H, W, (2, 8)))[..., None]
dark = fbm(H, W, (1, 4)) [..., None]; tone *= .8 + .4 * dark
save('ship_rope', tone ** (1 / 2.2), nmap(h, 2.4), .78 + .18 * (1 - strand))

# —— 통나무 마구리: 나이테, 갈라짐, 톱 자국. 한 장 = 지름 1 (가운데가 심) ——
N = 512; y, x = (np.mgrid[0:N, 0:N] + .5) / N * 2 - 1; r = np.hypot(x, y); a = np.arctan2(y, x)
wob = fbm(N, N, (4, 4)) * .08; rr = r + wob
ph0 = rr * 150 + fbm(N, N, (3, 3)) * 18 + np.sin(a * 3) * .6
rings = ((np.sin(ph0) * .5 + .5) ** 6) * (.5 + .5 * fbm(N, N, (5, 5)))
crack = np.zeros_like(r)
for k in range(5):
    ang = rng.random() * 6.283; w = .015 + rng.random() * .02; ln = .4 + rng.random() * .5
    da = np.abs(((a - ang + np.pi) % (2 * np.pi)) - np.pi); crack = np.maximum(crack, (da < w * (1 - r / ln)) * (r < ln) * (r > .02))
saw = (np.sin((x * .8 + y * .3) * 180) * .5 + .5) * .15
base = np.array([.60, .45, .30]) ** 2.2
heart = np.clip(1 - r * 1.1, 0, 1)
c = base * (.75 + .25 * heart[..., None]) * (1 - .22 * rings[..., None]) * (1 - .1 * saw[..., None]) * (.85 + .3 * fbm(N, N, (6, 6))[..., None])
c *= 1 - .8 * crack[..., None]
bark = np.clip((r - .86) / .06, 0, 1)[..., None]; c = c * (1 - bark) + np.array([.12, .08, .05]) ** 1 * bark * .6
grey = fbm(N, N, (3, 3))[..., None]; c = c * (1 - .35 * grey) + np.array([.18, .17, .16]) * .35 * grey   # 바닷바람에 바랜 회색
h = rings * .3 + saw - crack * 1.2 - bark[..., 0] * .5
save('ship_end', c ** (1 / 2.2), nmap(h, 3), .85 - .1 * rings + .1 * crack)

# —— 돛천: 거친 아마 + 천 폭 이음새(가로줄) + 얼룩·물때. 한 장 = 2m. 가로(u)가 천 폭 방향 ——
lin = np.asarray(Image.open(f'{SRC}/rough_linen/Diffuse.jpg').convert('L').resize((1024, 1024)), np.float32) / 255
lnor = np.asarray(Image.open(f'{SRC}/rough_linen/nor_gl.jpg').convert('RGB').resize((1024, 1024)))
H = W = 1024; y, x = np.mgrid[0:H, 0:W] / H
seam = np.exp(-((y * 3.5) % 1 - .5) ** 2 / .0004)               # 이음새 3.5줄 / 2m (천 폭 57cm)
stitch = seam * (np.sin(x * 2 * np.pi * 160) > .3)
st = fbm(H, W, (2, 2)) ; st2 = fbm(H, W, (6, 6))
cream = np.array([.80, .72, .58]) ** 2.2 * .95
c = cream * (lin / lin.mean() * .5 + .5)[..., None] * (.82 + .3 * st2[..., None])
c *= 1 - .22 * np.clip((st - .55) * 4, 0, 1)[..., None]            # 바랜 얼룩
c *= 1 - .25 * seam[..., None]; c *= 1 - .15 * stitch[..., None]
drip = np.clip(fbm(H, W, (1, 16)) * 1.6 - .9, 0, 1) * (y > .0)       # 세로로 흐른 물때
c *= (1 - .25 * drip)[..., None]
sn = lnor.astype(np.float32); hs = seam * .6
sn2 = nmap(hs, 4).astype(np.float32); nn = np.clip((sn - 128) + (sn2 - 128) + 128, 0, 255).astype(np.uint8)
save('ship_sail', c ** (1 / 2.2), nn, .82 + .1 * st2)

# —— 검게 칠한 판자(타르): black_painted_planks ——
def ph(name, out, tint=None, rot=False, lum=None):
    d = np.asarray(Image.open(f'{SRC}/{name}/Diffuse.jpg').convert('RGB').resize((1024, 1024)), np.float32) / 255
    n = np.asarray(Image.open(f'{SRC}/{name}/nor_gl.jpg').convert('RGB').resize((1024, 1024)))
    rgh = np.asarray(Image.open(f'{SRC}/{name}/Rough.jpg').convert('L').resize((1024, 1024)), np.float32) / 255 if os.path.exists(f'{SRC}/{name}/Rough.jpg') else np.full((1024, 1024), .7)
    if os.path.exists(f'{SRC}/{name}/AO.jpg'): d *= (np.asarray(Image.open(f'{SRC}/{name}/AO.jpg').convert('L').resize((1024, 1024)), np.float32)[..., None] / 255) ** .55
    if rot: d = np.rot90(d); rgh = np.rot90(rgh); n = np.rot90(n); n = np.dstack([255 - n[..., 1], n[..., 0], n[..., 2]])
    save(out, d, n, rgh)
ph('black_painted_planks', 'ship_tar', rot=True)
ph('bamboo_wall', 'ship_bamboo', rot=True)
ph('old_planks_02', 'ship_hullplank', rot=True)
print('ok')
