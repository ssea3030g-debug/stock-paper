# 여명호 생성기 v3: 큰 형태 + 촘촘한 디테일(그리블, 배관, 해치, 항법등, 태양전지판, 안테나…).
# 파이썬이 반복·난수 배치를 맡고 Sculta 스크립트(ship.sculta)를 써 낸다. 이름 규칙: m<모듈>_<이름>_<재질종류>
import math, random
R = random.Random(11)
out = []; cnt = {}
COL = {'hull': (0.66,0.69,0.8), 'dark': (0.24,0.26,0.34), 'hab': (0.7,0.72,0.8), 'glass': (0.45,0.95,0.75), 'glow': (0.45,0.9,1.0),
       'accent': (0.92,0.56,0.24), 'frame': (0.42,0.45,0.56), 'solar': (0.16,0.22,0.5), 'lamp': (1,0.92,0.75), 'red': (1,0.2,0.15), 'green': (0.3,1,0.45), 'white': (0.86,0.88,0.94)}
def P(mod, expr, kind):
    k = f'{mod}_{kind}'; cnt[k] = cnt.get(k, 0) + 1; c = COL[kind]
    em = {'glass': ', emissive=(0.25,0.8,0.55), alpha=0.8', 'glow': ', emissive=(0.4,0.85,1.0)', 'lamp': ', emissive=(1,0.9,0.7)', 'red': ', emissive=(1,0.2,0.15)', 'green': ', emissive=(0.3,1,0.45)'}.get(kind, '')
    out.append(f'{mod}_p{cnt[k]}_{kind} = {expr} | mat("{kind}", color=({c[0]},{c[1]},{c[2]}), metallic=0.35, roughness=0.6{em})')
def pts(lst): return '[' + ','.join(f'({x:.1f},{y:.1f},{z:.1f})' for x, y, z in lst) + ']'
def onCyl(x0, x1, r, n, a0=0, a1=2 * math.pi):
    return [(x0 + R.random() * (x1 - x0), math.cos(a) * r, math.sin(a) * r) for a in [a0 + R.random() * (a1 - a0) for _ in range(n)]]
def greebles(mod, x0, x1, r, n):   # 원통 둘레의 작은 상자·배관 덩어리 (정육면체라 방향 무관)
    for s, kind, m in ((2.4, 'dark', .55), (1.6, 'frame', .3), (3.4, 'hull', .15)):
        P(mod, f'box({s}, {s}, {s}, at={pts(onCyl(x0, x1, r + s * .3, int(n * m)))})', kind)
def spine(mod, x0, x1):
    L = x1 - x0; cx = (x0 + x1) / 2; n = int(L // 10)
    P(mod, f'box({L:.1f}, 1.6, 1.6, at={pts([(cx, y, z) for y in (-6, 6) for z in (-6, 6)])})', 'frame')
    P(mod, f'box(13, 0.9, 0.9, rot=(0,0,50), at={pts([(x0 + 5 + 10 * k, 0, z) for k in range(n) for z in (-6, 6)])})', 'frame')
    P(mod, f'box(13, 0.9, 0.9, rot=(0,50,0), at={pts([(x0 + 5 + 10 * k, y, 0) for k in range(n) for y in (-6, 6)])})', 'frame')
    P(mod, f'box(1.2, 13, 1.2, at={pts([(x0 + 10 * k, 0, z) for k in range(n + 1) for z in (-6, 6)])})', 'dark')
    P(mod, f'cyl(1.0, {L:.1f}, segs=8, axis=x, at={pts([(cx, 9.5, 3), (cx, 9.5, -3), (cx, -9.5, 0)])})', 'accent')   # 배관
    P(mod, f'cyl(0.6, {L:.1f}, segs=6, axis=x, at={pts([(cx, 0, 9.5), (cx, 4, 9.5)])})', 'white')
    P(mod, f'box(4, 4, 3, at={pts([(x0 + R.random() * L, R.choice([-9.5, 9.5]), R.uniform(-4, 4)) for _ in range(int(L / 9))])})', 'dark')   # 배관 접속함
def lights(mod, ps, kind='lamp', s=1.4): P(mod, f'box({s}, {s}, {s}, at={pts(ps)})', kind)
def ring(mod, xc, Rr, r, nspoke=6):   # 회전 거주 고리: 외피·창 띠·측면 해치·바퀴살·허브
    P(mod, f'torus({Rr}, {r}, segs=64, rot=(0,90,0), at=({xc},0,0))', 'hab')
    for dx in (-r * .8, r * .8): P(mod, f'torus({Rr}, {r * .25:.1f}, segs=64, rot=(0,90,0), at=({xc + dx:.1f},0,0))', 'dark')
    P(mod, f'torus({Rr + r * .9:.1f}, {r * .22:.1f}, segs=64, rot=(0,90,0), at=({xc},0,0))', 'accent')
    side = [(xc + sx * (r * .98), math.cos(a) * Rr, math.sin(a) * Rr) for a in [k * math.pi / 18 for k in range(36)] for sx in (-1, 1)]
    P(mod, f'cyl({r * .32:.1f}, 1.2, segs=8, axis=x, at={pts(side)})', 'dark')                                        # 측면 해치
    P(mod, f'box(1.2, {r * .5:.1f}, {r * .5:.1f}, at={pts([(x + (.7 if x > xc else -.7), y, z) for x, y, z in side[::3]])})', 'lamp')  # 해치 불빛
    P(mod, f'box({r * 1.4:.1f}, 3, 3, at={pts([(xc, math.cos(a) * (Rr + r * .95), math.sin(a) * (Rr + r * .95)) for a in [k * math.pi / 12 + .13 for k in range(24)]])})', 'frame')  # 외곽 늑골
    for k in range(nspoke):
        a = k * 180 / nspoke; P(mod, f'cyl(1.8, {2 * Rr - r:.1f}, segs=8, rot=({a:.1f},0,0), at=({xc},0,0))', 'frame')
        P(mod, f'cyl(3.2, 6, segs=8, rot=({a:.1f},0,0), at={pts([(xc, math.sin(math.radians(a)) * -s, math.cos(math.radians(a)) * s) for s in (Rr * .55, -Rr * .55)])})', 'dark')   # 바퀴살 엘리베이터
    hub = max(14, r * 1.8)
    P(mod, f'cyl({hub:.1f}, {r * 5:.1f}, segs=24, axis=x, at=({xc},0,0))', 'hull')
    P(mod, f'torus({hub + .6:.1f}, 1.2, segs=24, rot=(0,90,0), at={pts([(xc + d, 0, 0) for d in (-r * 2, -r, 0, r, r * 2)])})', 'dark')
    greebles(mod, xc - r * 2.4, xc + r * 2.4, hub, 70)
    lights(mod, [(xc, math.cos(a) * (Rr + r), math.sin(a) * (Rr + r)) for a in [k * math.pi / 4 for k in range(8)]], 'red', 2.2)

# ── m1 선수 방패 ──
P('m1', 'sphere(90, segs=48) | intersect(box(26, 200, 200, at=(-77,0,0))) | move(-300,0,0)', 'hull')
tiles = []
for ring_i in range(1, 6):
    rr = ring_i * 11.5; n = int(2 * math.pi * rr / 12)
    for k in range(n):
        a = k * 2 * math.pi / n + ring_i * .3; y, z = math.cos(a) * rr, math.sin(a) * rr
        x = -300 - math.sqrt(max(0, 90 ** 2 - y * y - z * z)); tiles.append((x - .6, y, z))
P('m1', f'cyl(5.4, 1.6, segs=6, axis=x, at={pts(tiles)})', 'white')                                                  # 육각 장갑판
P('m1', 'torus(62, 3.4, segs=56, rot=(0,90,0), at=(-376,0,0))', 'dark')
P('m1', 'torus(62, 1.2, segs=56, rot=(0,90,0), at=(-372,0,0))', 'accent')
for k in range(8):
    a = k * 45; P('m1', f'cyl(1.6, 62, segs=8, rot=({a},0,0), at=(-366,0,0))', 'frame')                              # 방패 뒷면 늑골
    P('m1', f'cyl(1.4, 46, segs=8, rot=({a},62,0), at=({-350},{math.cos(math.radians(a))*24:.1f},{math.sin(math.radians(a))*24:.1f}))', 'frame')
P('m1', 'cyl(10, 34, segs=20, axis=x, at=(-345,0,0))', 'hull')
P('m1', 'torus(10.5, 1.2, segs=20, rot=(0,90,0), at=[(-358,0,0),(-345,0,0),(-332,0,0)])', 'dark')
P('m1', 'cyl(9, 1.4, segs=20, axis=x, at=(-327,0,0))', 'accent')
greebles('m1', -360, -330, 10, 50)
P('m1', 'cyl(0.7, 30, segs=6, at=[(-345,4,22),(-340,-4,24)])', 'frame'); lights('m1', [(-345, 4, 37.5), (-340, -4, 40.5)], 'red', 1.6)
P('m1', 'cyl(9, 1.2, segs=16, rot=(0,-60,0), at=(-338,0,30))', 'white')                                              # 통신 접시
lights('m1', [(-364 + 2, math.cos(a) * 66, math.sin(a) * 66) for a in [k * math.pi / 6 for k in range(12)]], 'lamp', 1.8)
spine('m1', -330, -300)

# ── m2 거주 고리 ──
ring('m2', -255, 84, 9, 6)
spine('m2', -300, -200)

# ── m3 화물 포드 다발 ──
pods = [(math.cos(a) * 19, math.sin(a) * 19) for a in [k * math.pi / 3 + .5 for k in range(6)]]
P('m3', f'cyl(10, 84, segs=20, axis=x, at={pts([(-145, y, z) for y, z in pods])})', 'hull')
P('m3', f'cone(10, 6, 7, rot=(0,-90,0), at={pts([(-190.5, y, z) for y, z in pods])})', 'dark')
P('m3', f'cone(10, 6, 7, rot=(0,90,0), at={pts([(-99.5, y, z) for y, z in pods])})', 'dark')
P('m3', f'cyl(10.7, 2.4, segs=20, axis=x, at={pts([(x, y, z) for y, z in pods for x in (-180, -166, -152, -138, -124, -110)])})', 'dark')
P('m3', f'cyl(10.9, 1.2, segs=20, axis=x, at={pts([(x, y, z) for y, z in pods for x in (-173, -117)])})', 'accent')
for y, z in pods:
    greebles('m3', -186, -104, 10, 34)
    out_dir = (y / 19, z / 19)
    P('m3', f'box(9, 3.4, 3.4, at={pts([(x, y + out_dir[0] * 10.4, z + out_dir[1] * 10.4) for x in (-159, -131)])})', 'white')   # 해치
P('m3', f'cyl(2.2, 10, segs=8, axis=x, at={pts([(-197, y * .5, z * .5) for y, z in pods] + [(-93, y * .5, z * .5) for y, z in pods])})', 'frame')
lights('m3', [(-145, y * 1.58, z * 1.58) for y, z in pods], 'lamp', 1.6)
spine('m3', -200, -96)

# ── m4 온실 구체 ──
P('m4', 'sphere(40, segs=32) | move(-48,0,0)', 'glass')
P('m4', 'sphere(22, segs=16) | move(-48,0,0)', 'glow')                                                               # 안쪽 인공 태양
for a in range(0, 180, 20): P('m4', f'torus(40.5, 0.9, segs=40, rot=({a},0,0), at=(-48,0,0))', 'frame')            # 경선 늑골
for dx in (-30, -18, -6, 6, 18, 30):
    rr = math.sqrt(40 ** 2 - dx ** 2) + .4; P('m4', f'torus({rr:.1f}, 0.8, segs=40, rot=(0,90,0), at=({-48 + dx},0,0))', 'frame')
P('m4', 'cyl(14, 14, segs=24, axis=x, at=[(-91,0,0),(-5,0,0)])', 'hull')
P('m4', 'torus(14.5, 1.4, segs=24, rot=(0,90,0), at=[(-95,0,0),(-87,0,0),(-9,0,0),(-1,0,0)])', 'dark')
greebles('m4', -96, -84, 14, 30); greebles('m4', -12, 0, 14, 30)
P('m4', f'box(6, 3, 3, at={pts([(-48, math.cos(a) * 41, math.sin(a) * 41) for a in [k * math.pi / 4 for k in range(8)]])})', 'dark')
lights('m4', [(-48, 0, 42), (-48, 0, -42)], 'red', 2)

# ── m5 쌍둥이 고리 + 태양전지판 ──
ring('m5', 20, 70, 7, 4); ring('m5', 62, 70, 7, 4)
P('m5', f'box(30, 0.6, 46, at={pts([(41, 0, z) for z in (40, -40)])})', 'solar')
P('m5', f'box(31, 1.2, 1.2, at={pts([(41, 0, z) for z in (17, 63, -17, -63)])})', 'frame')
P('m5', f'box(1.2, 1.2, 46, at={pts([(x, 0, z) for x in (26, 41, 56) for z in (40, -40)])})', 'frame')
spine('m5', 0, 96)

# ── m6 동력로 + X자 방열판 ──
P('m6', 'cyl(15, 70, segs=24, axis=x, at=(140,0,0))', 'hull')
P('m6', 'cyl(15.7, 4, segs=24, axis=x, at=[(112,0,0),(126,0,0),(140,0,0),(154,0,0),(168,0,0)])', 'glow')
P('m6', 'torus(16, 1.3, segs=24, rot=(0,90,0), at=[(119,0,0),(133,0,0),(147,0,0),(161,0,0)])', 'dark')
greebles('m6', 108, 172, 15, 60)
for a in (45, 135):
    ca, sa = math.cos(math.radians(a + 90)), math.sin(math.radians(a + 90))
    P('m6', f'box(92, 0.9, 120, rot=({a},0,0), at=(150,0,0))', 'hull')
    P('m6', f'box(1.6, 1.6, 120, rot=({a},0,0), at={pts([(104 + 11.5 * k, 0, 0) for k in range(9)])})', 'dark')       # 방열판 이음 늑골
    P('m6', f'box(92, 1.6, 1.6, rot=({a},0,0), at={pts([(150, ca * d, sa * d) for d in (60, -60, 30, -30)])})', 'dark')
    P('m6', f'box(90, 1.0, 3, rot=({a},0,0), at={pts([(150, ca * d, sa * d) for d in (45, -45, 15, -15)])})', 'accent')
    lights('m6', [(104, ca * 60, sa * 60), (196, ca * 60, sa * 60), (104, -ca * 60, -sa * 60), (196, -ca * 60, -sa * 60)], 'red' if a == 45 else 'green', 2)
spine('m6', 96, 200)

# ── m7 추진부 ──
P('m7', f'sphere(15, segs=24, at={pts([(222, math.cos(a)*26, math.sin(a)*26) for a in [k*math.pi/2+.78 for k in range(4)]])})', 'hull')
P('m7', f'torus(15.2, 1.0, segs=24, at={pts([(222, math.cos(a)*26, math.sin(a)*26) for a in [k*math.pi/2+.78 for k in range(4)]])})', 'accent')
P('m7', f'cyl(2, 30, segs=8, axis=x, at={pts([(235, math.cos(a)*14, math.sin(a)*14) for a in [k*math.pi/2+.78 for k in range(4)]])})', 'frame')
P('m7', 'box(46, 44, 44, at=(262,0,0)) | bevel(vertical, 6)', 'hull')
P('m7', 'box(48, 46, 3, at=[(262,0,14),(262,0,-14)])', 'dark')
P('m7', 'box(48, 2, 46, at=[(262,12,0),(262,-12,0)])', 'dark')
P('m7', f'box(6, 4, 2, at={pts([(242 + 7 * (k % 6), R.choice([-23, 23]), R.uniform(-18, 18)) for k in range(18)])})', 'white')
greebles('m7', 242, 284, 31, 60)
for c in [(-1, -1), (-1, 1), (1, -1), (1, 1)]:   # 모서리 자세제어 추진기 뭉치
    y, z = c[0] * 23, c[1] * 23
    P('m7', f'box(6, 6, 6, at=({262},{y},{z}))', 'dark')
    P('m7', f'cone(1.6, 0.8, 3, rot=(0,90,0), at={pts([(266, y, z + 2.3), (266, y, z - 2.3)])})', 'frame')
bell = [(5, 0), (6, 3), (8, 7), (11, 12), (15, 18), (19, 24), (22, 29), (23.5, 32)]
prof = '[' + ','.join(f'({r},{z})' for r, z in bell) + ']'
for j, (y, z) in enumerate([(0, 14), (12.1, -7), (-12.1, -7)]):
    y, z = y * 1.6, z * 1.6
    P('m7', f'revolve({prof}, segs=28) | shell(1.2, open_top=true) | rot(0,90,0) | move(285,{y:.1f},{z:.1f})', 'dark')
    P('m7', f'torus({r:.1f}, 0.7, segs=28, rot=(0,90,0), at=({285 + zz},{y:.1f},{z:.1f}))'.format() if False else f'torus(23.6, 0.9, segs=28, rot=(0,90,0), at=({317},{y:.1f},{z:.1f}))', 'accent')
    P('m7', f'cyl(5.5, 3, segs=16, axis=x, at=({287},{y:.1f},{z:.1f}))', 'glow')
    P('m7', f'cyl(3, 8, segs=10, axis=x, at=({281},{y + 6:.1f},{z + 6:.1f}))', 'frame')                                # 터보펌프
    P('m7', f'cyl(0.8, 16, segs=6, rot=(0,60,0), at=({282},{y - 5:.1f},{z + 5:.1f}))', 'frame')                       # 짐벌 지지대
lights('m7', [(285, 0, 26), (262, 24, 0), (262, -24, 0)], 'red', 2)
spine('m7', 200, 240)
open('ship.sculta', 'w').write('\n'.join(out) + '\n')
print(len(out), 'parts')
