# out/hero.npz + MakeHuman 질감 → site/hero.txt, site/hero.json, site/tex/h_*.webp    python hero/pack.py hero.npz assets폴더
import sys, json, base64, numpy as np
from PIL import Image
D = np.load(sys.argv[1]); J = json.load(open(sys.argv[1].replace('.npz', '.json'))); A = sys.argv[2].rstrip('/') + '/'
OD = sys.argv[3].rstrip('/') + '/' if len(sys.argv) > 3 else 'site/'; T = OD + ('tex/hero_' if len(sys.argv) > 3 else 'tex/h_')   # 게임용: python hero/pack.py hero.npz assets ../game
conv = lambda p: [p[0], p[2], -p[1]]; blob = bytearray(); parts = {}
def put(a):
    while len(blob) % 4: blob.append(0)
    o = len(blob); blob.extend(a.tobytes()); return [o, a.size, a.dtype.name]
for k in sorted({n.split('_')[0] for n in D.files}):
    p = D[k + '_pos'][:, [0, 2, 1]] * [1, 1, -1]; n = D[k + '_nor'][:, [0, 2, 1]] * [1, 1, -1]; uv = D[k + '_uv'].copy(); uv[:, 1] = 1 - uv[:, 1]
    q = np.zeros((len(p), 4), np.int8); q[:, :3] = np.round(n * 127); q[:, 3] = np.clip(D[k + '_ao'] * 127, 0, 127); w = np.round(D[k + '_sw'] * 255).astype(int); w[:, 0] += 255 - w.sum(1)
    parts[k] = dict(pos=put(p.astype(np.float32)), nor=put(q), uv=put(uv.astype(np.float32)), si=put(D[k + '_si']), sw=put(w.astype(np.uint8)), idx=put(D[k + '_idx'].astype(np.uint16)))
    if k + '_zone' in D.files and D[k + '_zone'].any(): parts[k]['zone'] = put(D[k + '_zone'])   # 옷 구역(긴팔·긴바지 바꾸기)
json.dump({'parts': parts, 'bones': [[n, p, *map(lambda v: round(v, 5), conv(h))] for n, p, *h in J['bones']], 'tips': {k: conv(v) for k, v in J['tips'].items()}}, open(OD + 'hero.json', 'w')); open(OD + 'hero.txt', 'w').write(base64.b64encode(blob).decode()); print(len(blob) / 1e6, 'MB')
lin = lambda a: (np.asarray(a, np.float32) / 255) ** 2.2; enc = lambda a: Image.fromarray((np.clip(a, 0, 1) ** (1 / 2.2) * 255 + .5).astype(np.uint8)); sv = lambda im, n, q=88: im.save(T + n + '.webp', quality=q, method=6)
op = lambda f, s: Image.open(A + f).convert('RGB').resize((s, s), Image.LANCZOS)
# 옷: 셔츠는 낡은 아마빛, 바지는 남색으로 물들인다
c = 'clothes/male_casualsuit01/male_casualsuit01'; a = lin(op(c + '_diffuse.png', 1536)); ao = lin(op(c + '_ao.png', 1536))[..., :1] ** .35; L = (a @ [.2126, .7152, .0722])[..., None]; x = np.arange(1536) / 1536; pants = ((x > .36) & (x < .71))[None, :, None]; rng = np.random.default_rng(3)
shirt = np.array([.50, .445, .35]) * np.clip(L / .060, .2, 1.7) ** .95; stain = Image.fromarray((rng.random((9, 9)) * 255).astype(np.uint8)).resize((1536, 1536), Image.BICUBIC); shirt = shirt * (1 - .22 * (np.asarray(stain, np.float32)[..., None] / 255) ** 2 * [.7, .85, 1.1])
navy = np.array([.036, .050, .105]) * np.clip(L / .075, .08, 2.6); belt = (a.max(2, keepdims=True) - a.min(2, keepdims=True) < .010) & (L < .022); navy = np.where(belt, np.array([.050, .028, .015]) * (.5 + L / .02), navy)
print('L shirt', np.median(L[600:900, 80:300]), 'pants', np.median(L[200:500, 750:1000])); sv(enc(np.where(pants, navy, shirt) * ao), 'cloth_d'); sv(op(c + '_normal.png', 1024), 'cloth_n', 90)
sv(op('skins/young_asian_male/young_lightskinned_male_diffuse3.png', 1536), 'skin_d', 90); sv(op('clothes/shoes01/shoes01_diffuse.png', 768), 'shoes_d'); sv(op('clothes/shoes01/shoes01_normal.png', 512), 'shoes_n'); sv(op('eyes/materials/brown_eye.png', 256), 'eyes_d')
for f, n, s in (('hair/short02/short02_diffuse.png', 'hair_d', 1024), ('eyebrows/eyebrow001/eyebrow001.png', 'brow_d', 256), ('eyelashes/eyelashes01/eyelashes01.png', 'lash_d', 256)): sv(Image.open(A + f).convert('RGBA').resize((s, s), Image.LANCZOS), n)
# 밀짚: 엇갈려 땋은 띠 4줄이 이어지는 타일 (색 + 노멀)
def tile(h, col, n, s):
    gy, gx = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * s, (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * s; N = np.stack([-gx, gy, np.ones_like(h)], -1); N /= np.linalg.norm(N, axis=-1, keepdims=True); sv(enc(col), n + '_d', 90); sv(Image.fromarray(((N * .5 + .5) * 255).astype(np.uint8)), n + '_n', 90)
S = 512; Y, X = np.mgrid[0:S, 0:S] / S; row = np.floor(Y * 4); fy = Y * 4 - row; sgn = np.where(row % 2, 1, -1); u = X * 16 + sgn * np.abs(fy - .5) * 1.6; cell = np.floor(u) % 16; fu = u - np.floor(u); h = np.sin(np.pi * fu) ** .6 * np.sin(np.pi * np.clip(fy, .02, .98)) ** .35; R = rng.random((4, 16, 2)); v = R[row.astype(int), cell.astype(int)]
fib = np.sin(u * 2 * np.pi * 5) * .06; base = np.array([.47, .315, .125]); col = base * (.55 + .5 * v[..., :1]) * (.35 + .75 * h[..., None]) * (1 + fib[..., None]); col = col * (1 - .25 * v[..., 1:] * np.array([.3, .5, 1])); tile(h, col, 'straw', 9)
u, w = X * 64, Y * 64; o = (np.floor(u) + np.floor(w)) % 2; h = np.where(o, np.sin(np.pi * (u % 1)), np.sin(np.pi * (w % 1))) ** .7; tile(h, np.ones((S, S, 3)) * (.55 + .4 * h[..., None]) * (.9 + .2 * rng.random((S, S, 1))), 'weave', 3)
