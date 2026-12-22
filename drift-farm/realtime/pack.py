# 굽기 결과(out/)를 실시간용으로 묶는다: site/raft.txt(형상, base64), site/tex/lm_{sky,mix}.webp(조명), site/raft.json(목차)
# python pack.py [out폴더]
import json, struct, sys, numpy as np
from PIL import Image
OUT = (sys.argv[1] if len(sys.argv) > 1 else 'out').rstrip('/') + '/'
d = open(OUT + 'raft_raw.glb', 'rb').read(); n = struct.unpack('<I', d[12:16])[0]; J = json.loads(d[20:20 + n]); B = d[28 + n:]
CT = {5126: np.float32, 5125: np.uint32, 5123: np.uint16, 5121: np.uint8}; NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}
def acc(i):
    a = J['accessors'][i]; v = J['bufferViews'][a['bufferView']]; o = v.get('byteOffset', 0) + a.get('byteOffset', 0); c = NC[a['type']]
    return np.frombuffer(B, CT[a['componentType']], a['count'] * c, o).reshape(-1, c)
LAMP = np.array([1.08, 1.005, .41]); HANGP = np.array([1.08, 1.31, .41])
blob = bytearray(); toc = {'meshes': {}}
def put(a):
    while len(blob) % 4: blob.append(0)
    o = len(blob); blob.extend(a.tobytes()); return [o, a.size, a.dtype.name]
g8 = lambda x: np.clip(np.sqrt(np.maximum(x, 0)) * 255 + .5, 0, 255).astype(np.uint8)
SK, LK = 4.0, 8.0                                     # 하늘빛·등불빛의 최댓값 (sqrt로 저장)
for nd in J['nodes']:
    if 'mesh' not in nd: continue
    p = J['meshes'][nd['mesh']]['primitives'][0]; A = p['attributes']; k = nd['name']; pos = acc(A['POSITION']).astype(np.float64); idx = acc(p['indices']).ravel()
    # 정점 순서를 삼각형 순서대로 바꿔 GPU 캐시에 맞춘다
    _, first = np.unique(idx, return_index=True); order = idx[np.sort(first)]; inv = np.zeros(len(pos), np.uint32); inv[order] = np.arange(len(order)); idx = inv[idx]; pos = pos[order]
    lo, hi = pos.min(0), pos.max(0); sz = np.maximum(hi - lo, 1e-6); q = np.zeros((len(pos), 4), np.uint16); q[:, :3] = np.round((pos - lo) / sz * 65535)
    m = {'lo': lo.tolist(), 'size': sz.tolist(), 'pos': put(q)}
    nr = np.zeros((len(pos), 4), np.int8); nr[:, :3] = np.round(acc(A['NORMAL'])[order] * 127); m['nor'] = put(nr)
    for u, key in ((0, 'uv'), (1, 'uv1')):
        if f'TEXCOORD_{u}' in A:
            t = acc(A[f'TEXCOORD_{u}'])[order].astype(np.float64); l, h = t.min(0), t.max(0); s = np.maximum(h - l, 1e-6); m[key] = put(np.round((t - l) / s * 65535).astype(np.uint16)); m[key + 'X'] = [*l.tolist(), *s.tolist()]
    if '_SKY' in A:
        c = np.zeros((len(pos), 4), np.uint8); c[:, :3] = g8(acc(A['_SKY'])[order][:, :3] / SK); c[:, 3] = np.clip(acc(A['_AO'])[order][:, 0] * 255, 0, 255); m['bake'] = put(c)
        c = np.zeros((len(pos), 4), np.uint8); c[:, :3] = g8(acc(A['_LAMP'])[order][:, :3] / LK); m['lamp'] = put(c)
    m['idx'] = put(idx.astype(np.uint16 if len(pos) < 65536 else np.uint32)); toc['meshes'][k] = m; print(k, len(pos), len(idx) // 3)
# --- 조명 아틀라스
L = {k: np.load(OUT + k + '.npy').astype(np.float32)[::-1] for k in ('sky', 'ao', 'lamp', 'wet')}
try:
    import ctypes, glob; ctypes.CDLL(glob.glob(sys.prefix + '/lib/libtbb.so.12')[0], ctypes.RTLD_GLOBAL)   # pip install oidn tbb
    import oidn
    def dn(a):
        a = np.ascontiguousarray(a, np.float32); r = np.zeros_like(a); D = oidn.NewDevice(); oidn.CommitDevice(D); f = oidn.NewFilter(D, 'RT'); oidn.SetSharedFilterImage(f, 'color', a, oidn.FORMAT_FLOAT3, a.shape[1], a.shape[0]); oidn.SetSharedFilterImage(f, 'output', r, oidn.FORMAT_FLOAT3, a.shape[1], a.shape[0]); oidn.CommitFilter(f); oidn.ExecuteFilter(f)
        e = oidn.GetDeviceError(D); assert np.abs(r).max() > 0, e; return r
    for k, mx in (('sky', SK), ('ao', 1), ('lamp', LK)): L[k] = np.clip(dn(np.sqrt(np.clip(L[k] / mx, 0, 1))), 0, 1) ** 2 * mx
    print('denoised')
except Exception as e: print('잡음 제거 건너뜀:', e)
for k in L: print(k, [round(float(np.percentile(L[k], p)), 3) for p in (50, 90, 99, 99.9, 100)])
Image.fromarray(g8(L['sky'] / SK)).save('site/tex/lm_sky.webp', quality=92, method=6)
mix = np.stack([g8(L['lamp'][..., 0] / LK), np.clip(L['ao'][..., 0] * 255, 0, 255).astype(np.uint8), np.clip(L['wet'][..., 0] * 255, 0, 255).astype(np.uint8)], -1); Image.fromarray(mix).save('site/tex/lm_mix.webp', quality=92, method=6)
c = L['lamp'].reshape(-1, 3); w = c[:, 0] > .5; toc['lampTint'] = (c[w].sum(0) / c[w][:, 0].sum()).tolist()
# --- 하늘의 방사조도를 구면조화 9개로 (three 좌표, 세기 .55 포함). 수평선 아래는 어두운 바다
a = np.load('out/skyraw.npy').astype(np.float32); H = 4096; a = a[:2048].reshape(128, 16, 512, 16, 3).mean((1, 3)) * .55
el = (0.5 - (np.arange(128) + .5) / 256) * np.pi; uu = (np.arange(512) + .5) / 512; ph = (uu - .5) * 2 * np.pi; E, P = np.meshgrid(el, ph, indexing='ij')
bx, by, bz = np.cos(E) * np.cos(P), -np.cos(E) * np.sin(P), np.sin(E); t = np.radians(106); X, Y = bx * np.cos(t) - by * np.sin(t), bx * np.sin(t) + by * np.cos(t); D = np.stack([X, bz, -Y], -1); dw = np.cos(E) * (np.pi / 256) * (2 * np.pi / 512)
def basis(D): x, y, z = D[..., 0], D[..., 1], D[..., 2]; return np.stack([.282095 + 0 * x, .488603 * y, .488603 * z, .488603 * x, 1.092548 * x * y, 1.092548 * y * z, .315392 * (3 * z * z - 1), 1.092548 * x * z, .546274 * (x * x - y * y)], -1)
D2 = D * [1, -1, 1]; sea = a * .12 + .01
c = np.einsum('ijk,ijc,ij->kc', basis(D), a, dw) + np.einsum('ijk,ijc,ij->kc', basis(D2), sea, dw)
c *= np.array([1, 2 / 3, 2 / 3, 2 / 3, .25, .25, .25, .25, .25])[:, None]      # E/π
toc['sh'] = c.round(5).tolist(); i = np.unravel_index((a.sum(2)).argmax(), a.shape[:2]); toc['sun'] = D[i].tolist(); print('sun dir', D[i], a[i])
print('E up', basis(np.array([0, 1., 0])) @ c); toc['SK'], toc['LK'] = SK, LK
import base64; open('site/raft.txt', 'w').write(base64.b64encode(blob).decode());   # .bin은 아티팩트 화면에서 막혀 글자로 싣는다
json.dump(toc, open('site/raft.json', 'w')); print(len(blob) / 1e6, 'MB')
