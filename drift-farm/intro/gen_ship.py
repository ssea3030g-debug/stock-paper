# 여명호 생성기: Sculta 스크립트를 파이썬으로 만든다 (반복·난수 배치를 여기서 처리).
import math, random
R = random.Random(7)
out = []
def P(name, expr, kind):
    col = {'hull': (0.66,0.69,0.8), 'dark': (0.24,0.26,0.34), 'hab': (0.7,0.72,0.8), 'glass': (0.45,0.95,0.75),
           'glow': (0.45,0.9,1.0), 'accent': (0.92,0.56,0.24), 'frame': (0.42,0.45,0.56)}[kind]
    em = ''
    if kind == 'glass': em = ', emissive=(0.25,0.8,0.55), alpha=0.85'
    if kind == 'glow': em = ', emissive=(0.4,0.85,1.0)'
    out.append(f'{name}_{kind} = {expr} | mat("{kind}", color=({col[0]},{col[1]},{col[2]}), metallic=0.35, roughness=0.65{em})')
def pts(lst): return '[' + ','.join(f'({x:.1f},{y:.1f},{z:.1f})' for x, y, z in lst) + ']'
def spine(i, x0, x1):   # 사각 트러스 척추: 네 모서리 기둥 + 사선 보강
    L = x1 - x0; cx = (x0 + x1) / 2
    P(f'm{i}_sp', f'box({L:.1f}, 1.6, 1.6, at={pts([(cx, y, z) for y in (-6, 6) for z in (-6, 6)])})', 'frame')
    n = int(L // 12)
    P(f'm{i}_br', f'box(15.5, 1.0, 1.0, rot=(0,0,45), at={pts([(x0 + 6 + 12 * k, 0, z) for k in range(n) for z in (-6, 6)])})', 'frame')
    P(f'm{i}_br2', f'box(15.5, 1.0, 1.0, rot=(0,45,0), at={pts([(x0 + 6 + 12 * k, y, 0) for k in range(n) for y in (-6, 6)])})', 'frame')
def greeble(i, x0, x1, r, n, kind='dark'):   # 원통 표면의 작은 상자들
    ps = []
    for k in range(n):
        a = R.random() * 2 * math.pi; ps.append((x0 + R.random() * (x1 - x0), math.cos(a) * r, math.sin(a) * r))
    P(f'm{i}_gr', f'box(3.2, 2.2, 2.2, at={pts(ps)})', kind)

# m1 선수 방패: 얕은 렌즈 + 지지대 + 센서
P('m1', 'sphere(90, segs=40) | intersect(box(26, 200, 200, at=(-77,0,0))) | move(-300,0,0)', 'hull')
P('m1_rim', 'torus(62, 3.2, segs=40, rot=(0,90,0), at=(-378,0,0))', 'dark')
P('m1_st', f'cyl(1.8, 46, segs=8, rot=(0,60,0), at={pts([(-352, math.cos(a)*26, math.sin(a)*26) for a in [k*math.pi/3 for k in range(6)]])})', 'frame')
P('m1_hub', 'cyl(9, 30, segs=16, axis=x, at=(-340,0,0))', 'dark')
spine(1, -330, -300)

# m2 거주 고리 1: 큰 회전 고리 + 바퀴살 + 허브
P('m2', 'torus(84, 9, segs=48, rot=(0,90,0), at=(-255,0,0))', 'hab')
P('m2_band', 'torus(84, 9.6, segs=48, rot=(0,90,0), at=(-255,0,0)) | intersect(box(4, 200, 200, at=(-255,0,0)))', 'accent')
P('m2_spoke', f'cyl(2.2, 76, segs=8, rot=(0,0,0), at={pts([(-255, 0, 0)])})', 'frame')
P('m2_spoke2', f'cyl(2.2, 76, segs=8, axis=y, at={pts([(-255, 0, 0)])})', 'frame')
P('m2_hub', 'cyl(16, 44, segs=20, axis=x, at=(-255,0,0))', 'hull')
P('m2_hubr', 'torus(16.5, 1.6, segs=20, rot=(0,90,0), at=[(-270,0,0),(-240,0,0)])', 'dark')
spine(2, -300, -200)

# m3 화물 포드 다발
pods = [(math.cos(a) * 19, math.sin(a) * 19) for a in [k * math.pi / 3 + .5 for k in range(6)]]
P('m3', f'cyl(10, 84, segs=16, axis=x, at={pts([(-145, y, z) for y, z in pods])})', 'hull')
P('m3_cap', f'cone(10, 5, 8, rot=(0,-90,0), at={pts([(-191, y, z) for y, z in pods])})', 'dark')
P('m3_band', f'cyl(10.6, 3, segs=16, axis=x, at={pts([(x, y, z) for y, z in pods for x in (-170, -145, -120)])})', 'accent')
greeble(3, -186, -104, 10.5, 60)
spine(3, -200, -96)

# m4 온실 구체
P('m4', 'sphere(40, segs=28)', 'glass')
P('m4_rib', 'torus(40.6, 1.4, segs=36, rot=(0,90,0), at=[(-48,0,0)]) ', 'frame')
P('m4_rib2', 'torus(40.6, 1.4, segs=36, at=[(-48,0,0)])', 'frame')
P('m4_rib3', 'torus(40.6, 1.4, segs=36, rot=(90,0,0), at=[(-48,0,0)])', 'frame')
P('m4_lat', 'torus(34.6, 1.2, segs=36, rot=(0,90,0), at=[(-68,0,0),(-28,0,0)])', 'frame')
P('m4_coll', 'cyl(14, 20, segs=20, axis=x, at=[(-96+6,0,0),(0-6,0,0)])', 'hull')
out[[k for k, s in enumerate(out) if s.startswith('m4_glass')][0]] = out[[k for k, s in enumerate(out) if s.startswith('m4_glass')][0]].replace('sphere(40, segs=28)', 'sphere(40, segs=28) | move(-48,0,0)')

# m5 거주 고리 2 (쌍둥이)
for j, x in enumerate((20, 62)):
    P(f'm5_{j}', f'torus(70, 7, segs=48, rot=(0,90,0), at=({x},0,0))', 'hab')
    P(f'm5_s{j}', f'cyl(1.8, 128, segs=8, at=({x},0,0))', 'frame')
    P(f'm5_t{j}', f'cyl(1.8, 128, segs=8, axis=y, at=({x},0,0))', 'frame')
P('m5_hub', 'cyl(14, 70, segs=20, axis=x, at=(41,0,0))', 'hull')
P('m5_hubr', 'torus(14.6, 1.4, segs=20, rot=(0,90,0), at=[(20,0,0),(41,0,0),(62,0,0)])', 'accent')
spine(5, 0, 96)

# m6 동력로 + 방열판 날개(X자)
P('m6', 'cyl(15, 70, segs=20, axis=x, at=(140,0,0))', 'hull')
P('m6_glow', 'cyl(15.6, 5, segs=20, axis=x, at=[(118,0,0),(140,0,0),(162,0,0)])', 'glow')
for a in (45, 135):
    P(f'm6_fin{a}', f'box(92, 0.9, 120, rot=({a},0,0), at=(150,0,0))', 'hull')
    P(f'm6_fe{a}', f'box(92, 1.4, 1.4, rot=({a},0,0), at={pts([(150, math.cos(math.radians(a+90))*60, math.sin(math.radians(a+90))*60), (150, -math.cos(math.radians(a+90))*60, -math.sin(math.radians(a+90))*60)])})', 'dark')
spine(6, 96, 200)

# m7 추진부: 탱크 + 추력 프레임 + 세 개의 종 모양 노즐
P('m7_tank', f'sphere(15, segs=20, at={pts([(222, math.cos(a)*26, math.sin(a)*26) for a in [k*math.pi/2+.78 for k in range(4)]])})', 'hull')
P('m7', 'box(46, 44, 44, at=(262,0,0)) | bevel(vertical, 6)', 'hull')
P('m7_pl', 'box(48, 46, 3, at=[(262,0,14),(262,0,-14)])', 'dark')
bell = [(5,0),(6,3),(8,7),(11,12),(15,18),(19,24),(22,29),(23.5,32)]
for j, (y, z) in enumerate([(0, 0), (0, 0)][:1]): pass
prof = '[' + ','.join(f'({r},{z})' for r, z in bell) + ']'
for j, (y, z) in enumerate([(0, 14), (12.1, -7), (-12.1, -7)]):
    P(f'm7_b{j}', f'revolve({prof}, segs=24) | shell(1.2, open_top=true) | rot(0,90,0) | move(285,{y*1.6:.1f},{z*1.6:.1f})', 'dark')
    P(f'm7_g{j}', f'cyl(5.5, 3, segs=16, axis=x, at=(287,{y*1.6:.1f},{z*1.6:.1f}))', 'glow')
spine(7, 200, 240)
open('ship.sculta', 'w').write('\n'.join(out) + '\n')
print(len(out), 'lines')
