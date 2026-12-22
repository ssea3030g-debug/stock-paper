# MakeHuman(CC0) 사람을 주인공 후프로 꾸민다: 걷은 소매, 무릎 위 반바지, 밀짚모자, 빨간 스카프. 뼈대·가중치까지 out/hero.npz로 내보낸다
import bpy, bmesh, sys, math, json, numpy as np
from mathutils import Vector, noise
from mathutils.bvhtree import BVHTree
bpy.ops.wm.open_mainfile(filepath=sys.argv[1]); OUT = sys.argv[2]
rig = bpy.data.objects['Human.rig']; J = {b.name: b for b in rig.data.bones}; head = lambda n: J[n].head_local.copy(); tail = lambda n: J[n].tail_local.copy()
O = {k: bpy.data.objects['Human' + s] for k, s in dict(body='', cloth='.male_casualsuit01', shoes='.shoes01', hair='.short02', eyes='.high-poly', brow='.eyebrow001', lash='.eyelashes01').items()}
rig.data.pose_position = 'REST'
def fresh(o, name):
    keep = {}
    for m in o.modifiers:
        if m.type == 'ARMATURE' or m.name.startswith('Delete'): m.show_viewport = m.show_render = False
    dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg); me.transform(o.matrix_world)
    n = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(n)
    for g in o.vertex_groups:
        if g.name not in n.vertex_groups: n.vertex_groups.new(name=g.name)
    return n
P = {k: fresh(o, 'P_' + k) for k, o in O.items()}
def gi(o, n): g = o.vertex_groups.get(n); return g.index if g else -1
E, WR = {s: head('lowerarm_' + s) for s in 'lr'}, {s: head('hand_' + s) for s in 'lr'}
fore = lambda p: (p - E['l' if p.x > 0 else 'r']).dot((WR['l' if p.x > 0 else 'r'] - E['l' if p.x > 0 else 'r'])) / (WR['l'] - E['l']).length_squared
CUT, KN = .20, .545
# 몸: 옷에 가리는 살은 지우되, 새로 드러나는 팔뚝과 종아리는 남긴다
o = P['body']; bm = bmesh.new(); bm.from_mesh(o.data); dl = bm.verts.layers.deform.active; a, b = gi(o, 'Delete.male_casualsuit01'), gi(o, 'Delete.shoes01'); kill = []; hid = {}
for v in bm.verts:
    d = v[dl]; arm = abs(v.co.x) > .30
    if a in d and not (arm and fore(v.co) > CUT - .16) and not (not arm and v.co.z < KN + .06): kill.append(v)
    elif b in d and v.co.z < .070: kill.append(v)
    elif a in d: hid[v] = 1 if arm else 2          # 긴팔·긴바지를 입으면 가려지는 살(팔뚝 1, 종아리 2)
zl = bm.faces.layers.int.new('zone')
for f in bm.faces:
    z = {hid.get(v, 0) for v in f.verts}
    if len(z) == 1: f[zl] = z.pop()
bmesh.ops.delete(bm, geom=kill, context='VERTS'); bm.to_mesh(o.data); bm.free()
# 옷: 소매와 바짓단 자리를 가르고(지우지 않고 구역만 나눔) 접어 올린 단을 붙인다. 구역: 3 아래 소매, 4 아래 바지, 5 걷은 소매 단, 6 접은 바짓단
o = P['cloth']; bm = bmesh.new(); bm.from_mesh(o.data); uvl = bm.loops.layers.uv.active; dl = bm.verts.layers.deform.active; zl = bm.faces.layers.int.new('zone')
def cut(sel, co, no, zone):
    vs = [v for v in bm.verts if sel(v.co)]; vset = set(vs); fs = [f for f in bm.faces if all(v in vset for v in f.verts)]; es = {e for f in fs for e in f.edges}
    bmesh.ops.bisect_plane(bm, geom=[*vs, *es, *fs], plane_co=co, plane_no=no, dist=1e-5)
    for f in bm.faces:
        if f[zl] == 0 and all(sel(v.co) for v in f.verts) and (f.calc_center_median() - co).dot(no) > 0: f[zl] = zone
    return [v for v in bm.verts if abs((v.co - co).dot(no)) < 2e-4 and sel(v.co)]
def cuff(ring, axis, wide, out, uv0, ur, zone):
    c = sum((v.co for v in ring), Vector()) / len(ring); ax = axis.normalized(); u = ax.orthogonal().normalized(); w = ax.cross(u); ring = sorted(ring, key=lambda v: math.atan2((v.co - c).dot(w), (v.co - c).dot(u))); n = len(ring)
    prof = [(-.004, .004), (.001, -.004), (out, -.003), (out * 1.15, wide * .35), (out, wide * .9), (out * .6, wide), (.0005, wide * .93)]; rows = []
    for r_, s_ in prof:
        row = []
        for i, v in enumerate(ring):
            rad = (v.co - c) - ax * (v.co - c).dot(ax); rl = rad.length; rad /= rl; wob = 1 + .5 * noise.noise(Vector((i * .35, s_ * 60, c.x * 9))); q = bm.verts.new(c + rad * (rl + r_ * wob) + ax * (s_ * (1 + .25 * noise.noise(Vector((i * .25, 3, c.x * 5)))))); q[dl].clear()
            for g, x in v[dl].items(): q[dl][g] = x
            row.append(q)
        rows.append(row)
    for j in range(len(rows) - 1):
        for i in range(n):
            k = (i + 1) % n; f = bm.faces.new((rows[j][i], rows[j][k], rows[j + 1][k], rows[j + 1][i])); f.smooth = True; f[zl] = zone
            for l, (p, q) in zip(f.loops, ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1))): l[uvl].uv = (uv0[0] + ur[0] * p / n, uv0[1] + ur[1] * q / 6)
for s in 'lr':
    sg = 1 if s == 'l' else -1; ax = WR[s] - E[s]; co = E[s] + ax * CUT; ring = cut(lambda p: p.x * sg > .30, co, ax.normalized(), 3); print('sleeve', s, len(ring)); cuff(ring, -ax, .042, .008, (.05, .60), (.12, .02), 5)
    ring = cut(lambda p: p.x * sg > .005 and p.z < .75 and abs(p.x) < .32, Vector((sg * .14, 0, KN)), Vector((0, 0, -1)), 4); print('hem', s, len(ring)); cuff(ring, Vector((0, 0, 1)), .036, .007, (.44, .20), (.12, .03), 6)
bm.normal_update(); bm.to_mesh(o.data); bm.free()
# 신발: 양말은 뺀다
o = P['shoes']; bm = bmesh.new(); bm.from_mesh(o.data); uvl = bm.loops.layers.uv.active
bmesh.ops.delete(bm, geom=[f for f in bm.faces if all(l[uvl].uv.x > .832 and l[uvl].uv.y > .73 for l in f.loops)], context='FACES'); bm.to_mesh(o.data); bm.free()
# 머리카락: 모자 속은 지운다
HC, HZ = Vector((-.002, -.052, 0)), 1.622; hatz = lambda p: HZ + (p.y - HC.y) * -.16                 # 모자 테는 앞이 살짝 들린다
o = P['hair']; bm = bmesh.new(); bm.from_mesh(o.data)
for v in bm.verts:                                              # 모자 속까지 머리카락이 차도록 남기되, 모자 통 안쪽으로 오므린다(챙 밑으로 맨살 틈이 보이지 않게)
    if v.co.z > hatz(v.co) - .01:
        dx, dy = (v.co.x - HC.x) / .086, (v.co.y - HC.y) / .104; d = math.sqrt(dx * dx + dy * dy)
        if d > 1: v.co.x = HC.x + (v.co.x - HC.x) / d; v.co.y = HC.y + (v.co.y - HC.y) / d
bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z > hatz(v.co) + .075], context='VERTS'); bm.to_mesh(o.data); bm.free()
def newobj(name, V, F, UV, wt):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(v) for v in V], [], F); n = bpy.data.objects.new('P_' + name, me); bpy.context.collection.objects.link(n); l = me.uv_layers.new(); 
    for p in me.polygons:
        p.use_smooth = True
        for li, vi in zip(p.loop_indices, p.vertices): l.data[li].uv = UV[p.index][list(p.loop_indices).index(li)]
    for g, f in wt.items():
        vg = n.vertex_groups.new(name=g)
        for i, v in enumerate(V):
            x = f(v)
            if x > 0: vg.add([i], x, 'REPLACE')
    P[name] = n
def lathe(prof, nu, shape, rep):
    V, F, UV, s = [], [], [], [0]
    for i in range(1, len(prof)): s.append(s[-1] + math.dist(prof[i], prof[i - 1]))
    for r, z in prof: V += [shape(r, z, 2 * math.pi * i / nu) for i in range(nu)]
    for j in range(len(prof) - 1):
        for i in range(nu):
            F.append((j * nu + i, j * nu + (i + 1) % nu, (j + 1) * nu + (i + 1) % nu, (j + 1) * nu + i)); UV.append([(i / nu * rep[0], s[j] * rep[1]), ((i + 1) / nu * rep[0], s[j] * rep[1]), ((i + 1) / nu * rep[0], s[j + 1] * rep[1]), (i / nu * rep[0], s[j + 1] * rep[1])])
    return V, F, UV
def hatp(r, z, a):
    # r은 머리에 맞춘 타원 비율, 챙은 부드럽게 휜다
    k = max(0, (r - .105) / .11); x = r * math.cos(a) * (.90 + .06 * k); y = r * math.sin(a) * (1.09 - .05 * k); dent = -.012 * math.exp(-(x / .022) ** 2) * (1 if z > .10 else 0)
    zz = z + dent + k * (.016 * math.cos(2 * a) - .010 * math.sin(a) + .007 * math.sin(3 * a + 1) + .004 * math.sin(7 * a)) + .0012 * noise.noise(Vector((x * 40, y * 40, z * 40)))
    return HC + Vector((x, y, HZ + zz - y * .16))
prof = [(.225, .000), (.226, .003), (.205, .006), (.18, .0085), (.155, .0095), (.13, .0085), (.112, .008), (.106, .011), (.104, .02), (.103, .045), (.1005, .075), (.096, .098), (.088, .110), (.072, .1165), (.05, .118), (.025, .1175), (.001, .117)]
fine = [];  # 챙과 모자통을 촘촘히
for (r0, z0), (r1, z1) in zip(prof, prof[1:]): fine += [(r0 + (r1 - r0) * t, z0 + (z1 - z0) * t) for t in ((0, .5) if abs(r1 - r0) + abs(z1 - z0) > .012 else (0,))]
fine.append(prof[-1]); under = [(.103, .03), (.105, .012), (.112, .004), (.14, .0055), (.17, .0055), (.20, .0025), (.225, .000)]
newobj('hat', *lathe(under + fine, 72, hatp, (16, 18)), {'head': lambda v: 1})
newobj('band', *lathe([(.1055, .011), (.1068, .013), (.1064, .030), (.1050, .033), (.1035, .034)], 72, hatp, (30, 40)), {'head': lambda v: 1})
# 스카프: 목을 두른 주름진 고리 + 매듭 + 두 자락
NC = Vector((0, .004, 1.418)); nz = lambda *a: noise.noise(Vector(a)); V, F, UV = [], [], []; nu, nv = 96, 18
for i in range(nu):
    a = 2 * math.pi * i / nu; f = max(0, -math.sin(a)); c = NC + Vector((.071 * math.cos(a), .083 * math.sin(a) - .006, -.030 * f ** 2 + .012 * max(0, math.sin(a))))
    for j in range(nv):
        b = 2 * math.pi * j / nv; r = .0165 + .0035 * math.sin(b * 3 + a * 2.0 + nz(a * 2, 1, 0) * 3) + .003 * nz(a * 5, b * 1.5, 2); rd = Vector((math.cos(a), math.sin(a), 0)); V.append(c + rd * r * math.cos(b) * .85 + Vector((0, 0, r * 1.35 * math.sin(b))))
for i in range(nu):
    for j in range(nv): F.append((i * nv + j, ((i + 1) % nu) * nv + j, ((i + 1) % nu) * nv + (j + 1) % nv, i * nv + (j + 1) % nv)); UV.append([(i / 4, j / 6), ((i + 1) / 4, j / 6), ((i + 1) / 4, (j + 1) / 6), (i / 4, (j + 1) / 6)])
KP = NC + Vector((.004, -.103, -.034)); k0 = len(V)
for i in range(13):                                             # 매듭
    for j in range(16):
        t, b = math.pi * i / 12, 2 * math.pi * j / 16; r = .0145 * (1 + .14 * math.sin(b * 3 + t * 4)); V.append(KP + Vector((r * 1.15 * math.sin(t) * math.cos(b), r * .9 * math.sin(t) * math.sin(b), r * 1.2 * math.cos(t))))
for i in range(12):
    for j in range(16): F.append((k0 + i * 16 + j, k0 + i * 16 + (j + 1) % 16, k0 + (i + 1) * 16 + (j + 1) % 16, k0 + (i + 1) * 16 + j)); UV.append([(j / 5, i / 5), ((j + 1) / 5, i / 5), ((j + 1) / 5, (i + 1) / 5), (j / 5, (i + 1) / 5)])
for sg, ln in ((-1, .105), (1, .085)):                          # 자락 (앞뒤 두 겹)
    for side in (0, 1):
        k0 = len(V); nn, mm = 15, 9
        for i in range(nn):
            t = i / (nn - 1); w = .009 + .026 * t ** .8 * (1 - .75 * max(0, t - .72) / .28)
            for j in range(mm):
                s = j / (mm - 1) - .5; fold = .006 * math.sin(s * 9 + sg + t * 2) * t; V.append(KP + Vector((sg * (.006 + .030 * t) + s * 2 * w, -.006 - .010 * math.sin(t * 2.6) + fold + side * .0022 + .012 * t * t, -.008 - ln * t + .006 * abs(s) * 2 * t)))
        for i in range(nn - 1):
            for j in range(mm - 1):
                f = (k0 + i * mm + j, k0 + (i + 1) * mm + j, k0 + (i + 1) * mm + j + 1, k0 + i * mm + j + 1); u = [(j / 5, i / 5), (j / 5, (i + 1) / 5), ((j + 1) / 5, (i + 1) / 5), ((j + 1) / 5, i / 5)]; F.append(f if not side else f[::-1]); UV.append(u if not side else u[::-1])
newobj('scarf', V, F, UV, {'neck_01': lambda v: .55 if v.z > 1.375 else .25, 'spine_03': lambda v: .45 if v.z > 1.375 else .75})
# ---------- 구석 그늘(AO) ----------
AV, AF = [], []
for k in ('body', 'cloth', 'shoes', 'hat', 'scarf', 'hair'):
    me = P[k].data; s = len(AV); AV += [v.co.copy() for v in me.vertices]; za = me.attributes.get('zone'); AF += [tuple(s + i for i in p.vertices) for p in me.polygons if not (za and za.data[p.index].value in (3, 4))]   # 그늘은 반팔·반바지 차림 기준
tree = BVHTree.FromPolygons(AV, AF); rng = np.random.default_rng(1); n = 40; z = (np.arange(n) + .5) / n; ph = np.arange(n) * 2.399963; dirs = np.stack([np.sqrt(z) * np.cos(ph), np.sqrt(z) * np.sin(ph), np.sqrt(1 - z)], 1)
def ao(p, nn):
    t = nn.orthogonal().normalized(); b = nn.cross(t); h = 0; q = p + nn * .003
    for d in dirs:
        r = tree.ray_cast(q, t * d[0] + b * d[1] + nn * d[2], .6)
        if r[0] is not None: h += 1 - (r[3] / .6) ** .5 * .8
    return 1 - h / n
names = [b.name for b in rig.data.bones]; D = {}; tot = 0
for k, o in P.items():
    me = o.data; me.calc_loop_triangles(); uv = me.uv_layers[0].data; key = {}; pos, nor, tx, ix, vi, zn = [], [], [], [], [], []; za = me.attributes.get('zone')
    for t in me.loop_triangles:
        zf = za.data[t.polygon_index].value if za else 0
        for l, v in zip(t.loops, t.vertices):
            q = (v, round(uv[l].uv.x, 5), round(uv[l].uv.y, 5), zf)
            if q not in key: key[q] = len(pos); pos.append(me.vertices[v].co[:]); nor.append(me.vertices[v].normal[:]); tx.append(uv[l].uv[:]); vi.append(v); zn.append(zf)
            ix.append(key[q])
    gn = {g.index: g.name for g in o.vertex_groups}; SI, SW = np.zeros((len(me.vertices), 4), np.uint8), np.zeros((len(me.vertices), 4), np.float32); A = np.ones(len(me.vertices), np.float32)
    for v in me.vertices:
        w = sorted(((g.weight, names.index(gn[g.group])) for g in v.groups if gn.get(g.group) in names), reverse=True)[:4]
        if not w: w = [(1, names.index('head'))]
        for i, (x, b) in enumerate(w): SI[v.index, i] = b; SW[v.index, i] = x
        if k not in ('lash', 'brow', 'eyes'): A[v.index] = ao(v.co, v.normal)
        if k == 'body' and v.co.z > hatz(v.co) - .03: A[v.index] = min(A[v.index], .04)   # 모자 속 정수리 살은 머리카락 그늘처럼 어둡게
        elif k == 'eyes': A[v.index] = .6
    SW /= np.maximum(SW.sum(1, keepdims=True), 1e-6); vi = np.array(vi); tot += len(ix) // 3
    D |= {k + '_pos': np.float32(pos), k + '_nor': np.float32(nor), k + '_uv': np.float32(tx), k + '_idx': np.uint32(ix), k + '_si': SI[vi], k + '_sw': SW[vi], k + '_ao': A[vi], k + '_zone': np.uint8(zn)}; print(k, len(pos), len(ix) // 3)
print('tris', tot); np.savez_compressed(OUT, **D); json.dump({'bones': [[b.name, names.index(b.parent.name) if b.parent else -1, *[round(x, 5) for x in b.head_local]] for b in rig.data.bones], 'tips': {n: list(tail(n)) for n in ('ball_l', 'ball_r', 'hand_l', 'hand_r')}}, open(OUT.replace('.npz', '.json'), 'w'))
bpy.ops.object.select_all(action='DESELECT')
for o in list(bpy.data.objects):
    if o.type == 'MESH' and not o.name.startswith('P_'): bpy.data.objects.remove(o)
for k, c in (('hat', (.55, .38, .16)), ('band', (.05, .03, .02)), ('scarf', (.55, .02, .02))):
    m = bpy.data.materials.new(k); m.use_nodes = True; m.node_tree.nodes['Principled BSDF'].inputs[0].default_value = (*c, 1); P[k].data.materials.append(m)
bpy.ops.wm.save_as_mainfile(filepath=OUT.replace('.npz', '.blend'))
