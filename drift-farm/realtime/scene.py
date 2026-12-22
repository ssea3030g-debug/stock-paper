# 표류 농장 · 긴 밤이 끝난 새벽의 뗏목. Blender(bpy) Cycles 경로 추적.
# python scene.py <출력.png 또는 폴더/> <가로> <샘플> [시작프레임 끝프레임]
import bpy, sys, os, math, random
import numpy as np
from mathutils import Vector, Matrix, noise
HERE = os.path.dirname(os.path.abspath(__file__)); A = HERE + '/assets/'
out, W, SPP = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
F0, F1 = (int(sys.argv[4]), int(sys.argv[5])) if len(sys.argv) > 5 else (60, 60)
random.seed(4); FPS = 24
bpy.ops.wm.read_factory_settings(use_empty=True)
S = bpy.context.scene; C = S.collection

# ---------- 재질 ----------
def newmat(name):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree
    return m, nt, nt.nodes['Principled BSDF'], lambda a, b: nt.links.new(a, b)
def tex(nt, path, color=False, vec=None):
    n = nt.nodes.new('ShaderNodeTexImage'); n.image = bpy.data.images.load(path, check_existing=True)
    if not color: n.image.colorspace_settings.name = 'Non-Color'
    if vec: nt.links.new(vec, n.inputs[0])
    return n
def node(nt, t, **kw):
    n = nt.nodes.new(t)
    for k, v in kw.items(): setattr(n, k, v)
    return n
def mth(nt, op, a, b):
    n = node(nt, 'ShaderNodeMath', operation=op)
    for i, v in enumerate((a, b)):
        if hasattr(v, 'links'): nt.links.new(v, n.inputs[i])
        else: n.inputs[i].default_value = v
    return n.outputs[0]
def ramp(nt, fac, lo, hi):
    n = node(nt, 'ShaderNodeMapRange', interpolation_type='SMOOTHSTEP'); nt.links.new(fac, n.inputs[0])
    n.inputs[1].default_value = lo; n.inputs[2].default_value = hi; return n.outputs[0]
def pbr(name, folder, ext='jpg', tint=(1, 1, 1), nstr=1.0, wet=True):
    m, nt, b, L = newmat(name); d = A + folder + '/'
    f = lambda k: d + next(x for x in os.listdir(d) if x.startswith(k))
    dif = tex(nt, f('Diffuse'), True); r = tex(nt, f('Rough')); n = tex(nt, f('nor_gl'))
    nm = node(nt, 'ShaderNodeNormalMap'); nm.inputs[0].default_value = nstr; L(n.outputs[0], nm.inputs[1]); L(nm.outputs[0], b.inputs['Normal'])
    mul = node(nt, 'ShaderNodeVectorMath', operation='MULTIPLY'); L(dif.outputs[0], mul.inputs[0]); mul.inputs[1].default_value = tint
    if not wet: L(mul.outputs[0], b.inputs['Base Color']); L(r.outputs[0], b.inputs['Roughness']); return m
    # 젖은 정도: 물 가까운 곳 + 얼룩. 젖으면 어둡고 매끈하다
    g = node(nt, 'ShaderNodeNewGeometry'); sx = node(nt, 'ShaderNodeSeparateXYZ'); L(g.outputs['Position'], sx.inputs[0])
    nz = node(nt, 'ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 2.6; nz.inputs['Detail'].default_value = 6; L(g.outputs['Position'], nz.inputs['Vector'])
    low = ramp(nt, mth(nt, 'ADD', sx.outputs[2], mth(nt, 'MULTIPLY', nz.outputs[0], .10)), .21, .11)
    w = mth(nt, 'MAXIMUM', low, mth(nt, 'MULTIPLY', ramp(nt, nz.outputs[0], .47, .62), .85))
    mx = node(nt, 'ShaderNodeMix', data_type='RGBA'); L(w, mx.inputs['Factor'])
    dk = node(nt, 'ShaderNodeVectorMath', operation='MULTIPLY'); L(mul.outputs[0], dk.inputs[0]); dk.inputs[1].default_value = (.36, .33, .31)
    L(mul.outputs[0], mx.inputs[6]); L(dk.outputs[0], mx.inputs[7]); L(mx.outputs[2], b.inputs['Base Color'])
    rr = node(nt, 'ShaderNodeMix'); L(w, rr.inputs[0]); L(r.outputs[0], rr.inputs[2]); rr.inputs[3].default_value = .16; L(rr.outputs[0], b.inputs['Roughness'])
    return m
WOOD = pbr('wood', 'rough_wood', tint=(1.05, .93, .8), nstr=1.2); POLE = pbr('pole', 'rough_wood', tint=(.8, .66, .52)); SOIL = pbr('soil', 'brown_mud_leaves_01', tint=(.45, .4, .36), nstr=1.5, wet=False)
m, nt, b, L = newmat('rope'); ROPE = m
nz = node(nt, 'ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 420; cr = node(nt, 'ShaderNodeValToRGB'); L(nz.outputs[0], cr.inputs[0])
cr.color_ramp.elements[0].color = (.07, .045, .022, 1); cr.color_ramp.elements[1].color = (.36, .27, .16, 1); L(cr.outputs[0], b.inputs['Base Color'])
b.inputs['Roughness'].default_value = .85; bp = node(nt, 'ShaderNodeBump'); bp.inputs['Strength'].default_value = .6; bp.inputs['Distance'].default_value = .002; L(nz.outputs[0], bp.inputs['Height']); L(bp.outputs[0], b.inputs['Normal'])

RAFT = bpy.data.objects.new('raft', None); C.objects.link(RAFT)
def add(name, verts, faces, uvs=None, mat=None, parent=RAFT, smooth=True):
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces); o = bpy.data.objects.new(name, me); C.objects.link(o)
    if uvs is not None:
        l = me.uv_layers.new(); idx = np.empty(len(me.loops), int); me.loops.foreach_get('vertex_index', idx); l.data.foreach_set('uv', np.asarray(uvs, np.float32)[idx].ravel())
    if smooth: me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    if mat: me.materials.append(mat)
    o.parent = parent; return o

# ---------- 뗏목 판자: 단면(둥근 사각형)을 길이로 훑고, 실제 스캔 높이맵으로 표면을 파낸다 ----------
im = bpy.data.images.load(A + 'rough_wood/Displacement.jpg'); im.scale(1024, 1024)
HM = np.array(im.pixels, np.float32).reshape(1024, 1024, 4)[..., 0]
def hm(u, v): return HM[(np.asarray(v) * 1024).astype(int) % 1024, (np.asarray(u) * 1024).astype(int) % 1024]
def beam(name, w, h, L_, M, mat, corner=.014, depth=.022, nu=120, nv=520, scale=1.5, seed=0, warp=.012):
    rnd = random.Random(seed); ou, ov = rnd.random(), rnd.random()
    per = np.linspace(0, 2 * math.pi, nu, endpoint=False); p = 2 / (.25 + min(corner / h, .5) * 1.5)
    cx, cz = np.cos(per), np.sin(per); X = np.sign(cx) * np.abs(cx) ** (2 / p) * w / 2; Z = np.sign(cz) * np.abs(cz) ** (2 / p) * h / 2
    seg = np.hypot(np.diff(X, append=X[0]), np.diff(Z, append=Z[0])); s = np.concatenate([[0], np.cumsum(seg)[:-1]])
    nx, nz = cx / w, cz / h; q = np.hypot(nx, nz); nx, nz = nx / q, nz / q
    ys = np.linspace(-.5, .5, nv); V, UV = [], []
    for j, yy in enumerate(ys):
        y = yy * L_; u = ou + s / scale; v = np.full(nu, ov + y / scale)
        d = (hm(u, v) - .55) * depth
        e = min(1, (.5 - abs(yy)) * L_ / .02); sc = .90 + .10 * math.sqrt(max(0, e))                       # 끝부분 마모
        jag = np.array([noise.noise(Vector((a * 22, b_ * 22, seed * 3.1 + (yy > 0) * 9))) for a, b_ in zip(X, Z)]) * .035 if e < 1 else 0
        bx = noise.noise(Vector((seed * 5.3, y * .6, 0))) * warp * 1.5; bz = noise.noise(Vector((seed * 5.3, y * .7, 7))) * warp
        ww = 1 + .10 * noise.noise(Vector((seed * 2.7, y * 1.6, 3)))
        V.append(np.stack([X * sc * ww + nx * d + bx, y + jag * (1 - e) + 0 * X, Z * sc + nz * d + bz], 1)); UV.append(np.stack([u, v], 1))
    V = np.concatenate(V); UV = np.concatenate(UV); F = [(j * nu + i, j * nu + (i + 1) % nu, (j + 1) * nu + (i + 1) % nu, (j + 1) * nu + i) for j in range(nv - 1) for i in range(nu)]
    for st, flip in ((0, 1), ((nv - 1) * nu, 0)):                                                      # 마구리: 따로 떼어 평면으로 입힌다
        ring = V[st:st + nu]; k = len(V); mid = ring.mean(0); V = np.concatenate([V, ring, ring * .5 + mid * .5 + [0, (-1 if flip else 1) * .004, 0], mid[None]]); cap = V[k:]
        UV = np.concatenate([UV, np.stack([ou + cap[:, 0] / .9, ov + cap[:, 2] / 3.5], 1)])
        for i in range(nu):
            a, b_ = i, (i + 1) % nu; fs = [(k + a, k + b_, k + nu + b_, k + nu + a), (k + nu + a, k + nu + b_, k + 2 * nu)]; F += [f[::-1] for f in fs] if not flip else fs
    o = add(name, V.tolist(), F, UV, mat); o.matrix_local = M; return o
N, PW, TOP = 9, .325, .10
for i in range(N):
    r = random.Random(i + 40)
    beam(f'plank{i}', PW - .02 - r.random() * .035, .075 + r.random() * .02, 2.85 + r.random() * .4, Matrix.Translation(((i - 4) * PW, (r.random() - .5) * .16, TOP - .045 + r.random() * .014)) @ Matrix.Rotation((r.random() - .5) * .022, 4, 'Z') @ Matrix.Rotation((r.random() - .5) * .05, 4, 'Y'), WOOD, seed=i + 1)
BY = (-1.02, .98)
for k, y in enumerate(BY):
    beam(f'cross{k}', .10, .085, 3.12, Matrix.Translation((0, y, TOP + .045)) @ Matrix.Rotation(math.pi / 2 + (k - .5) * .04, 4, 'Z'), POLE, corner=.04, seed=20 + k, warp=.02)
    beam(f'under{k}', .13, .12, 3.0, Matrix.Translation((0, y, TOP - .155)) @ Matrix.Rotation(math.pi / 2, 4, 'Z'), POLE, corner=.05, seed=30 + k, nv=200)

# ---------- 밧줄: 세 가닥을 실제로 꼰다 ----------
def rope(pts, rad=.0095, pitch=.055, name='rope'):
    P = [Vector(p) for p in pts]; dense = []
    for i in range(len(P) - 1):                                   # Catmull-Rom
        a, b_, c, d = P[max(i - 1, 0)], P[i], P[i + 1], P[min(i + 2, len(P) - 1)]
        n = max(2, int((c - b_).length / .006))
        for j in range(n):
            t = j / n; dense.append(.5 * ((2 * b_) + (c - a) * t + (2 * a - 5 * b_ + 4 * c - d) * t * t + (3 * b_ - a - 3 * c + d) * t ** 3))
    dense.append(P[-1]); cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = rad * .56; cu.bevel_resolution = 3; cu.materials.append(ROPE)
    ups = Vector((.31, .17, .93)); fr = []; s = 0; prev = None
    for i, p in enumerate(dense):
        t = (dense[min(i + 1, len(dense) - 1)] - dense[max(i - 1, 0)]).normalized()
        ups = (ups - t * ups.dot(t)).normalized(); s += (p - prev).length if prev else 0; prev = p; fr.append((p, ups.copy(), t.cross(ups), s))
    for k in range(3):
        sp = cu.splines.new('POLY'); sp.points.add(len(fr) - 1)
        for i, (p, u, v, s) in enumerate(fr):
            a = s / pitch * 2 * math.pi + k * 2.0944; q = p + (u * math.cos(a) + v * math.sin(a)) * rad * .52; sp.points[i].co = (*q, 1)
    o = bpy.data.objects.new(name, cu); C.objects.link(o); o.parent = RAFT; return o
for y in BY:
    for i in range(N - 1):
        if i in (1, 4, 6): continue
        x = (i - 3.5) * PW; r = random.Random(int(y * 10) * 31 + i); turns = 4; pts = []
        for t in np.linspace(0, turns, turns * 10 + 1):
            a = t * 2 * math.pi; off = (t - turns / 2) * .021 + (r.random() - .5) * .006
            pts.append((x + off + .02 * math.sin(a), y + math.cos(a) * .067, TOP + .012 + (math.sin(a) * .092 if math.sin(a) > 0 else math.sin(a) * .20)))
        rope(pts)
        e = pts[-1]; rope([e, (e[0] + .03, y - .085, TOP + .03), (e[0] + .05 + r.random() * .05, y - .13, TOP + .012), (e[0] + .03, y - .2 - r.random() * .06, TOP + .012)])
coil = [(-.02 + (.15 + .012 * math.sin(t * 1.7) - .0035 * (t % 6.28)) * math.cos(t), -.62 + (.15 + .01 * math.sin(t * 2.3)) * math.sin(t), TOP + .014 + t * .0033) for t in np.linspace(0, 6.28 * 5, 130)]
rope([(.42, -.95, TOP + .012), (.36, -.8, TOP + .012), (.24, -.7, TOP + .012), *coil], rad=.012, pitch=.07)

# ---------- 소품 ----------
def load(id_, loc, rot=0, sc=1, parent=RAFT, pick=None, tilt=(0, 0)):
    b0 = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=f'{A}{id_}/{id_}.gltf'); new = [o for o in bpy.data.objects if o not in b0]
    M = Matrix.Translation(loc) @ Matrix.Rotation(rot, 4, 'Z') @ Matrix.Rotation(tilt[0], 4, 'X') @ Matrix.Rotation(tilt[1], 4, 'Y') @ Matrix.Scale(sc, 4); keep = []
    for o in new:
        if o.type != 'MESH' or (pick and pick not in o.name): continue
        w = o.matrix_world.copy()
        if pick: w.translation = (0, 0, 0)
        o.parent = parent; o.matrix_parent_inverse = Matrix(); o.matrix_local = M @ w; keep.append(o)
    for o in new:
        if o not in keep: bpy.data.objects.remove(o)
    return keep
PB = Vector((-.52, .12, TOP + .004)); PR = .16; load('planter_box_01', PB, PR, 1.12)
g = 90; V, F, UV = [], [], []
for j in range(g):
    for i in range(g):
        x, y = (i / (g - 1) - .5) * .93, (j / (g - 1) - .5) * .37; z = .405 + .035 * noise.noise(Vector((x * 7, y * 7, 1))) + .02 * noise.noise(Vector((x * 26, y * 26, 2))) + .010 * noise.noise(Vector((x * 70, y * 70, 2))); z += .03 * math.exp(-((y) / .08) ** 2)
        V.append((x, y, z)); UV.append((x * .8, y * .8))
F = [(j * g + i, j * g + i + 1, (j + 1) * g + i + 1, (j + 1) * g + i) for j in range(g - 1) for i in range(g - 1)]
o = add('soil', V, F, UV, SOIL); o.matrix_local = Matrix.Translation(PB) @ Matrix.Rotation(PR, 4, 'Z')
r = random.Random(8); PM = Matrix.Translation(PB) @ Matrix.Rotation(PR, 4, 'Z')
for cx, n, big in ((-.31, 7, 1.0), (.0, 9, 1.25), (.31, 6, .85)):            # 감자 포기 셋
    for k in range(n):
        a = k * 2.4 + r.random(); q = PM @ Vector((cx + math.cos(a) * .02, .0 + math.sin(a) * .02, .425 + .034 * k * big))
        load('weed_plant_02', q, a, (1.75 - .09 * k) * big * (.8 + .3 * r.random()), pick='_' + 'abcab'[k % 5] + '_', tilt=(-.35 + .5 * r.random(), .3 * (r.random() - .5)))
load('wooden_bucket_01', (.42, .62, TOP + .01), 1.9, .95); load('wooden_crate_01', (.98, .42, TOP + .012), -.35, .9)
# 등불 기둥
LP = Vector((1.22, -.42, 0)); beam('mast', .065, .06, 1.38, Matrix.Translation((1.36, -.40, TOP + .66)) @ Matrix.Rotation(math.pi / 2, 4, 'X') @ Matrix.Rotation(.05, 4, 'Y'), POLE, corner=.03, seed=50, nu=80, warp=.03)
beam('arm', .042, .04, .46, Matrix.Translation((1.24, -.41, TOP + 1.24)) @ Matrix.Rotation(math.pi / 2, 4, 'Z') @ Matrix.Rotation(.08, 4, 'X'), POLE, corner=.02, seed=51, nu=60, nv=160)
rope([(1.36 + .042 * math.cos(t), -.405 + .045 * math.sin(t), TOP + 1.20 + .0032 * t) for t in np.linspace(0, 6.28 * 4, 60)], rad=.006, pitch=.035)
HANG = bpy.data.objects.new('hang', None); C.objects.link(HANG); HANG.parent = RAFT; HANG.location = (1.08, -.41, TOP + 1.21)
load('Lantern_01', (0, 0, -.47), .7, 1.35, parent=HANG)
for s_ in (0, math.pi):
    ro = rope([(0, .024 * math.cos(s_), .02), (0, .022 * math.cos(s_), -.03), (0, .004, -.09)], rad=.004, pitch=.03); ro.parent = HANG
m, nt, b, L = newmat('flame'); em = node(nt, 'ShaderNodeEmission'); em.inputs[0].default_value = (1, .42, .10, 1); em.inputs[1].default_value = 420; L(em.outputs[0], nt.nodes['Material Output'].inputs[0])
bpy.ops.mesh.primitive_uv_sphere_add(radius=1, segments=16, ring_count=10); fl = bpy.context.object; fl.scale = (.008, .008, .02); fl.parent = HANG; fl.location = (0, 0, -.47 + .165); fl.data.materials.append(m)
ld = bpy.data.lights.new('lamp', 'POINT'); ld.color = (1, .50, .18); ld.energy = 9; ld.shadow_soft_size = .02; lo = bpy.data.objects.new('lamp', ld); C.objects.link(lo); lo.parent = HANG; lo.location = fl.location
for mm in bpy.data.materials:                                    # 유리는 빛을 통과시킨다
    if 'glass' in mm.name:
        nt = mm.node_tree; nt.nodes.clear(); o_ = node(nt, 'ShaderNodeOutputMaterial'); mix = node(nt, 'ShaderNodeMixShader'); mix.inputs[0].default_value = .1
        nt.links.new(node(nt, 'ShaderNodeBsdfTransparent').outputs[0], mix.inputs[1]); gl = node(nt, 'ShaderNodeBsdfAnisotropic'); gl.inputs['Roughness'].default_value = .05; nt.links.new(gl.outputs[0], mix.inputs[2]); nt.links.new(mix.outputs[0], o_.inputs[0])

# ---------- 바다: 카메라 가까이는 촘촘하고 멀리는 성긴 부채꼴 격자 ----------
CAM = Vector((-.95, -5.7, 1.62))
na, nr = 900, 1300; R = np.concatenate([np.geomspace(1.0, 14, 850), np.geomspace(14.1, 1800, 450)]); th = np.linspace(-.80, .80, na)
RR, TT = np.meshgrid(R, th, indexing='ij'); X = CAM.x + RR * np.sin(TT); Y = CAM.y + RR * np.cos(TT)
V = np.stack([X, Y, 0 * X], -1).reshape(-1, 3); me = bpy.data.meshes.new('sea'); me.vertices.add(len(V)); me.vertices.foreach_set('co', V.astype(np.float32).ravel())
i, j = np.meshgrid(np.arange(nr - 1), np.arange(na - 1), indexing='ij'); q = np.stack([i * na + j, i * na + j + 1, (i + 1) * na + j + 1, (i + 1) * na + j], -1).reshape(-1, 4)
me.loops.add(q.size); me.loops.foreach_set('vertex_index', q.ravel().astype(np.int32)); me.polygons.add(len(q)); me.polygons.foreach_set('loop_start', np.arange(0, q.size, 4, dtype=np.int32)); me.update(calc_edges=True); me.polygons.foreach_set('use_smooth', [True] * len(q))
sea = bpy.data.objects.new('sea', me); C.objects.link(sea)
for size, res, sc, wind, seed, small in ((41, 22, .55, 5.5, 3, .02), (9, 18, .16, 3.0, 11, .005)):
    o = sea.modifiers.new('ocean', 'OCEAN'); o.geometry_mode = 'DISPLACE'; o.spatial_size = size; o.resolution = o.viewport_resolution = res; o.wave_scale = sc; o.wind_velocity = wind; o.random_seed = seed; o.wave_scale_min = small
    o.choppiness = .9; o.wave_alignment = .35; o.wave_direction = .7; o.depth = 200
    o.time = 0; o.keyframe_insert('time', frame=0); o.time = 10; o.keyframe_insert('time', frame=int(FPS * 10))
for act in bpy.data.actions:
    for lay in act.layers:
        for st in lay.strips:
            for bag in st.channelbags:
                for fc in bag.fcurves:
                    for kp in fc.keyframe_points: kp.interpolation = 'LINEAR'
m, nt, b, L = newmat('water'); me.materials.append(m)
b.inputs['Base Color'].default_value = (.86, .96, .97, 1); b.inputs['Roughness'].default_value = .03; b.inputs['IOR'].default_value = 1.333; b.inputs['Transmission Weight'].default_value = 1
co = node(nt, 'ShaderNodeNewGeometry'); cd = node(nt, 'ShaderNodeCameraData'); n1 = node(nt, 'ShaderNodeTexNoise'); n1.inputs['Scale'].default_value = 9; n1.inputs['Detail'].default_value = 5; L(co.outputs['Position'], n1.inputs['Vector'])
bp = node(nt, 'ShaderNodeBump'); bp.inputs['Distance'].default_value = .012; bp.inputs['Strength'].default_value = .35; L(n1.outputs[0], bp.inputs['Height']); L(bp.outputs[0], b.inputs['Normal'])
L(mth(nt, 'ADD', .025, mth(nt, 'MULTIPLY', ramp(nt, cd.outputs['View Distance'], 15, 500), .22)), b.inputs['Roughness'])
va = node(nt, 'ShaderNodeVolumeAbsorption'); va.inputs[0].default_value = (.10, .52, .56, 1); va.inputs[1].default_value = .9; L(va.outputs[0], nt.nodes['Material Output'].inputs['Volume'])
m, nt, b, L = newmat('deep'); b.inputs['Base Color'].default_value = (.05, .16, .17, 1); b.inputs['Roughness'].default_value = 1
add('deep', [(-3000, -60, -2.6), (3000, -60, -2.6), (3000, 3000, -2.6), (-3000, 3000, -2.6)], [(0, 1, 2, 3)], mat=m, parent=None)

# ---------- 먼 등대 ----------
def haze(mat, f, col=(.42, .36, .40)):
    nt = mat.node_tree; o_ = next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL'); src = o_.inputs[0].links[0].from_socket
    e = node(nt, 'ShaderNodeEmission'); e.inputs[0].default_value = (*col, 1); mix = node(nt, 'ShaderNodeMixShader'); mix.inputs[0].default_value = f
    nt.links.new(src, mix.inputs[1]); nt.links.new(e.outputs[0], mix.inputs[2]); nt.links.new(mix.outputs[0], o_.inputs[0])
LX, LY = -62, 210
for dx, dz, rot, sc, id_ in ((0, -4, .4, 13, 'boulder_01'), (13, -4.5, 2.1, 9, 'boulder_01'), (-12, -4, 4.0, 8.5, 'boulder_01'), (22, -3.0, 5, 5, 'boulder_01'), (-20, -2.6, 1, 4.5, 'boulder_01')):
    load(id_, (LX + dx, LY + abs(dx) * .2, dz), rot, sc, parent=None)
prof = [(2.3, 4), (2.05, 8), (1.75, 14), (1.55, 19), (2.15, 19.3), (2.15, 19.8), (1.25, 19.8), (1.25, 22.0), (1.45, 22.1), (.9, 23), (.12, 23.6), (.08, 24.8)]
V, F = [], []; k = 40
for ra, z in prof: V += [(LX + ra * math.cos(a), LY + ra * math.sin(a), z) for a in np.linspace(0, 2 * math.pi, k, endpoint=False)]
F = [(i * k + j, i * k + (j + 1) % k, (i + 1) * k + (j + 1) % k, (i + 1) * k + j) for i in range(len(prof) - 1) for j in range(k)]
m, nt, b, L = newmat('tower'); nz = node(nt, 'ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = .5; nz.inputs['Detail'].default_value = 8; cr = node(nt, 'ShaderNodeValToRGB'); g_ = node(nt, 'ShaderNodeNewGeometry'); L(g_.outputs['Position'], nz.inputs['Vector']); L(nz.outputs[0], cr.inputs[0]); cr.color_ramp.elements[0].position = .35; cr.color_ramp.elements[0].color = (.22, .19, .16, 1); cr.color_ramp.elements[1].position = .6; cr.color_ramp.elements[1].color = (.62, .58, .52, 1); L(cr.outputs[0], b.inputs['Base Color'])
add('tower', V, F, mat=m, parent=None, smooth=False); haze(m, .30)
for mm in bpy.data.materials:
    if mm.name.startswith('boulder'): haze(mm, .30)
m, nt, b, L = newmat('beacon'); em = node(nt, 'ShaderNodeEmission'); em.inputs[0].default_value = (1, .78, .45, 1); em.inputs[1].default_value = 45; L(em.outputs[0], nt.nodes['Material Output'].inputs[0])
bpy.ops.mesh.primitive_uv_sphere_add(radius=.75, location=(LX, LY - 1.4, 20.9)); bpy.context.object.data.materials.append(m)

# ---------- 하늘 ----------
S.world = bpy.data.worlds.new('w'); S.world.use_nodes = True; nt = S.world.node_tree; env = node(nt, 'ShaderNodeTexEnvironment'); env.image = bpy.data.images.load(A + 'sky.hdr')
tc, mp = node(nt, 'ShaderNodeTexCoord'), node(nt, 'ShaderNodeMapping'); mp.inputs['Rotation'].default_value = (0, 0, math.radians(-48 - 58)); nt.links.new(tc.outputs['Generated'], mp.inputs[0]); nt.links.new(mp.outputs[0], env.inputs[0]); bg = nt.nodes['Background']; nt.links.new(env.outputs[0], bg.inputs[0]); bg.inputs[1].default_value = .55

# ---------- 카메라·렌더 ----------
cam = bpy.data.cameras.new('cam'); co = bpy.data.objects.new('cam', cam); C.objects.link(co); S.camera = co; cam.lens = 31; cam.clip_end = 5000; co.location = CAM
def aim(p, t, roll=0): co.location = p; co.rotation_euler = ((Vector(t) - Vector(p)).to_track_quat('-Z', 'Y') @ Matrix.Rotation(roll, 3, 'Z').to_quaternion()).to_euler()
cam.dof.use_dof = True; cam.dof.aperture_fstop = 4; cam.dof.focus_distance = 5.7
S.render.engine = 'CYCLES'; cy = S.cycles; cy.device = 'CPU'; cy.samples = SPP; cy.use_adaptive_sampling = True; cy.adaptive_threshold = .02; cy.use_denoising = True; cy.denoiser = 'OPENIMAGEDENOISE'
cy.max_bounces = 10; cy.transmission_bounces = 6; cy.transparent_max_bounces = 12; cy.caustics_reflective = cy.caustics_refractive = False; cy.sample_clamp_indirect = 6; cy.blur_glossy = .5
S.render.resolution_x = W; S.render.resolution_y = W * 9 // 16; S.render.use_persistent_data = True; S.render.fps = FPS
S.view_settings.view_transform = 'AgX'; S.view_settings.look = 'AgX - Medium High Contrast'; S.view_settings.exposure = -.95
# 렌더용 바다: 매 프레임 물결을 계산한 뒤, 뗏목 밑의 잔물결만 눌러서 옮겨 담는다
surf = bpy.data.objects.new('surf', me.copy()); C.objects.link(surf); sea.hide_render = True
for f in range(F0, F1 + 1, int(os.environ.get('STEP', 1))):
    if out.endswith('/') and os.path.exists(f'{out}{f:04d}.png'): continue                 # 끊겨도 이어서
    S.frame_set(f); t = f / FPS
    ev = sea.evaluated_get(bpy.context.evaluated_depsgraph_get()); P = np.empty(len(ev.data.vertices) * 3, np.float32); ev.data.vertices.foreach_get('co', P); P = P.reshape(-1, 3)
    d = np.hypot(np.maximum(np.abs(P[:, 0]) - 1.45, 0), np.maximum(np.abs(P[:, 1]) - 1.4, 0)); k = d < 1e-6
    ax, ay, c = np.linalg.lstsq(np.c_[P[k, :2], np.ones(k.sum())], P[k, 2], rcond=None)[0]     # 물결에 맞춰 뗏목이 뜨고 기운다
    w = np.clip(d / 1.6, 0, 1); w = .28 + .72 * w * w * (3 - 2 * w); n_ = d < 1.7; pl = ax * P[:, 0] + ay * P[:, 1] + c; P[n_, 2] = (pl + (P[:, 2] - pl) * w)[n_]
    surf.data.vertices.foreach_set('co', P.ravel()); surf.data.update()
    RAFT.location = (0, 0, c - .02); RAFT.rotation_euler = (math.atan(ay), -math.atan(ax), 0); HANG.rotation_euler = (.05 * math.sin(t * 2.2), .06 * math.sin(t * 1.9 + 1) + math.atan(ax) * .6, 0)
    ld.energy = 42 * (1 + .06 * math.sin(t * 17) * math.sin(t * 11.3))
    p = CAM + Vector((.02 * math.sin(t * 1.1) + .05 * t, .06 * t, .018 * math.sin(t * 1.6))); aim(p, (.12, .4, .62 + .01 * math.sin(t * 1.3)), .006 * math.sin(t * .9))
    S.render.filepath = out if out.endswith('.png') else f'{out}{f:04d}.png'; bpy.ops.render.render(write_still=True); print('RAFT', f, round(c, 3), round(math.degrees(ax), 1), round(math.degrees(ay), 1), flush=True)
