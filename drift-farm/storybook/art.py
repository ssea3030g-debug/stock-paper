# Pixel-art illustrations for the storybook (low-res canvas, upscaled with nearest neighbour)
import math, random
from PIL import Image, ImageDraw
W, H, S = 256, 160, 5
OUT = '/tmp/claude-0/s/795240434795/scratchpad/book/img/'
B4 = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]
def lerp(a, b, t): return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))
def hexc(h): h = h.lstrip('#'); return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))
def ramp(cols, t, x, y):  # dithered palette ramp
    t = max(0, min(.9999, t)) * (len(cols) - 1); i = int(t); f = t - i
    return cols[i + 1] if f * 16 > B4[y % 4][x % 4] + .5 else cols[i]
def sky(img, cols, y0=0, y1=H):
    px = img.load()
    for y in range(y0, y1):
        for x in range(W): px[x, y] = ramp(cols, (y - y0) / max(1, y1 - y0), x, y)
def stars(img, n, seed, y1=H, bright=(255, 244, 220)):
    r = random.Random(seed); px = img.load()
    for _ in range(n):
        x, y = r.randrange(W), r.randrange(y1); k = r.random()
        px[x, y] = lerp(px[x, y], bright, .4 + .6 * k)
        if k > .96 and 0 < x < W - 1 and 0 < y < y1 - 1:
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)): px[x + dx, y + dy] = lerp(px[x + dx, y + dy], bright, .45)
def sphere(img, cx, cy, R, cols, light=(-.6, -.5), band=None, rim=None):
    px = img.load(); lx, ly = light; ln = math.hypot(lx, ly, .7); lx, ly, lz = lx / ln, ly / ln, .7 / ln
    for y in range(int(cy - R) - 1, int(cy + R) + 2):
        for x in range(int(cx - R) - 1, int(cx + R) + 2):
            if not (0 <= x < W and 0 <= y < H): continue
            dx, dy = (x + .5 - cx) / R, (y + .5 - cy) / R; d2 = dx * dx + dy * dy
            if d2 > 1: continue
            dz = math.sqrt(1 - d2); t = max(0, dx * lx + dy * ly + dz * lz)
            if band: t = t * (.85 + .15 * math.sin(dy * band[0] + math.sin(dx * 3) * band[1]))
            c = ramp(cols, t, x, y)
            if rim and d2 > .86: c = lerp(c, rim, .6)
            px[x, y] = c
def sea(img, y0, cols, glow=None, seed=1):
    px = img.load(); r = random.Random(seed)
    for y in range(y0, H):
        t = (y - y0) / (H - y0)
        for x in range(W):
            n = math.sin(x * .21 + y * 1.7) * .5 + math.sin(x * .05 - y * .9 + 2) * .5
            c = ramp(cols, t * .7 + .15 + n * .08, x, y)
            if glow and (math.sin(x * .13 + y * .8) + math.sin(x * .07 - y * .5)) > 1.55 - t * .3: c = lerp(c, glow, .55)
            px[x, y] = c
def save(img, name): img.resize((W * S, H * S), Image.NEAREST).save(OUT + name)

# 1. The end of Earth: a scorched planet, the ark slipping away
im = Image.new('RGB', (W, H)); sky(im, [hexc('#05030c'), hexc('#0d0820'), hexc('#1c0d2a')]); stars(im, 260, 1)
sphere(im, 70, 118, 78, [hexc('#1a0806'), hexc('#4a1408'), hexc('#a8320e'), hexc('#ee8a3a'), hexc('#ffd29a')], light=(.8, -.6), band=(9, 2), rim=hexc('#ff7a3a'))
d = ImageDraw.Draw(im)
r0 = random.Random(9)
for _ in range(40):  # embers and smoke rising off the dying surface
    a = r0.random() * 3.14 - 3.14; x = 70 + math.cos(a) * 80; y = 118 + math.sin(a) * 80; d.point((x, y), fill=(255, 170, 90) if r0.random() > .4 else (90, 50, 60))
sx, sy = 188, 46; d.polygon([(sx, sy), (sx + 26, sy - 4), (sx + 30, sy - 1), (sx + 26, sy + 3), (sx, sy + 3)], fill=(214, 222, 236)); d.rectangle([sx + 6, sy - 6, sx + 14, sy - 3], fill=(170, 180, 200))
for k in range(18): d.point((sx - 2 - k, sy + 1 + (k % 2)), fill=lerp((150, 210, 255), (20, 14, 40), k / 18))
d.ellipse([sx - 5, sy - 2, sx + 1, sy + 4], fill=(190, 230, 255)); save(im, 'p_earth.png')

# 2. The ark Yeomyeong approaches the ocean world and its gas giant
im = Image.new('RGB', (W, H)); sky(im, [hexc('#04030a'), hexc('#0a0716'), hexc('#120b22')]); stars(im, 300, 2)
sphere(im, 196, 60, 70, [hexc('#140c1e'), hexc('#3c2448'), hexc('#8a5a72'), hexc('#d6a08a'), hexc('#f4d2a8')], light=(-.7, -.2), band=(22, 3))
sphere(im, 92, 104, 34, [hexc('#060a1e'), hexc('#123266'), hexc('#2a6aa8'), hexc('#6ab8e0'), hexc('#d8f2ff')], light=(-.6, -.6), rim=hexc('#9ad8ff'))
d = ImageDraw.Draw(im)
for k in range(-50, 51):  # thin ring
    x = 92 + k; y = 104 + k * .18; 
    if abs(k) > 33 or (k * .18 + 0) < -2: d.point((x, y), fill=(200, 190, 170))
sx, sy = 30, 44
d.polygon([(sx, sy), (sx + 44, sy - 3), (sx + 50, sy + 1), (sx + 44, sy + 5), (sx, sy + 5)], fill=(206, 214, 230))
for i in range(7): d.rectangle([sx + 4 + i * 6, sy - 4, sx + 8 + i * 6, sy - 1], fill=(150, 160, 186))
d.line([(sx, sy + 2), (sx - 10, sy + 2)], fill=(140, 200, 255)); save(im, 'p_ship.png')

# 3. The break-up: seven great sections and countless shards
im = Image.new('RGB', (W, H)); sky(im, [hexc('#05030c'), hexc('#120a1e'), hexc('#2a1226')]); stars(im, 200, 3)
sphere(im, 128, 300, 210, [hexc('#060a1e'), hexc('#123266'), hexc('#2a6aa8'), hexc('#6ab8e0')], light=(0, -1), rim=hexc('#9ad8ff'))
d = ImageDraw.Draw(im); r = random.Random(5)
d.ellipse([112, 40, 144, 72], fill=(255, 236, 200)); d.ellipse([104, 32, 152, 80], outline=(255, 190, 120))
for i in range(7):
    a = -2.6 + i * .52; dist = 34 + r.random() * 18; x = 128 + math.cos(a) * dist * 1.6; y = 56 + math.sin(a) * dist * .7 + 16
    w = 10 + r.random() * 8; d.polygon([(x - w, y - 3), (x + w, y - 4), (x + w - 2, y + 3), (x - w + 3, y + 4)], fill=(196, 204, 222))
    for k in range(14): d.point((x - math.cos(a) * k * 1.4, y - math.sin(a) * k * .6), fill=lerp((255, 200, 120), (40, 20, 40), k / 14))
for _ in range(90): a = r.random() * 6.283; dd = r.random() * 80; d.point((128 + math.cos(a) * dd * 1.5, 56 + math.sin(a) * dd * .6), fill=(255, 210, 150) if r.random() > .5 else (170, 170, 190))
save(im, 'p_break.png')

# 4. Seven stars fall into the night sea
im = Image.new('RGB', (W, H)); sky(im, [hexc('#0a0618'), hexc('#1e1238'), hexc('#3b2a5e'), hexc('#6a3e6a')], 0, 100); stars(im, 160, 4, 90)
sea(im, 100, [hexc('#2a2452'), hexc('#1e1a40'), hexc('#120f2a')], seed=4)
d = ImageDraw.Draw(im)
for i in range(7):
    x1 = 20 + i * 34 + (i % 3) * 5; y1 = 96 - (i % 2) * 20 - i % 3 * 6; L = 50 + i * 4
    for k in range(L): t = k / L; d.point((x1 - k * .9, y1 - k), fill=lerp((255, 246, 210), (60, 30, 70), t)); d.point((x1 - k * .9 + 1, y1 - k), fill=lerp((255, 170, 90), (40, 20, 60), t))
    d.ellipse([x1 - 2, y1 - 2, x1 + 2, y1 + 2], fill=(255, 250, 230))
    if i in (1, 4, 6): d.line([(x1 - 6, 101), (x1 + 6, 101)], fill=(255, 220, 160)); d.line([(x1 - 3, 99), (x1 + 3, 99)], fill=(255, 240, 200))
save(im, 'p_fall.png')

# 5. The long night: the gas giant swallows the sun, the living sea glows and rises
im = Image.new('RGB', (W, H)); sky(im, [hexc('#03020a'), hexc('#0a0818'), hexc('#141030')], 0, 96); stars(im, 140, 6, 90)
d = ImageDraw.Draw(im); d.ellipse([92, 8, 164, 80], fill=(255, 226, 170)); sphere(im, 132, 46, 44, [hexc('#050308'), hexc('#120c1a'), hexc('#24182e')], light=(-.2, -.9), rim=hexc('#ffcf8a'))
sea(im, 96, [hexc('#0c1a2e'), hexc('#081424'), hexc('#040a14')], glow=(80, 230, 220), seed=6)
px = im.load()
for x in range(W):  # high-water line, glowing
    y = 96 + int(math.sin(x * .09) * 1.5); px[x, y] = (120, 255, 240)
rx, ry = 190, 112; d.rectangle([rx, ry, rx + 16, ry + 3], fill=(120, 80, 50)); d.line([(rx + 4, ry), (rx + 4, ry - 10)], fill=(90, 60, 40)); d.point((rx + 5, ry - 10), fill=(255, 220, 140))
for i in range(5): d.rectangle([20 + i * 9, 98 + i % 2, 26 + i * 9, 104], fill=(30, 24, 40))  # drowning huts
save(im, 'p_night.png')

# 6. The first lighthouse: a burning reactor on a tower, the water held back
im = Image.new('RGB', (W, H)); sky(im, [hexc('#0a0618'), hexc('#1e1238'), hexc('#3b2a5e')], 0, 104); stars(im, 120, 7, 96)
sea(im, 104, [hexc('#0c1a2e'), hexc('#081424'), hexc('#040a14')], glow=(70, 200, 200), seed=7)
d = ImageDraw.Draw(im); px = im.load()
cx = 128
for y in range(104, H):  # the lit circle: calm dark water, no glow
    for x in range(W):
        if ((x - cx) / 90) ** 2 + ((y - 108) / 22) ** 2 < 1: px[x, y] = ramp([hexc('#3b3060'), hexc('#2a2452'), hexc('#1a1638')], (y - 104) / 56, x, y)
d.polygon([(96, 108), (160, 108), (150, 96), (106, 96)], fill=(70, 60, 70)); d.polygon([(118, 96), (138, 96), (134, 40), (122, 40)], fill=(150, 140, 150))
d.polygon([(118, 96), (124, 96), (123, 40), (122, 40)], fill=(110, 100, 120)); d.rectangle([116, 32, 140, 40], fill=(90, 90, 110)); d.ellipse([121, 24, 135, 38], fill=(255, 246, 210))
for k in range(1, 30): d.polygon([(128, 31), (128 + 200, 31 - 40 + k * 0), (128 + 200, 31 + 6)], fill=None) if False else None
for i in range(60):  # beams
    t = i / 60; d.line([(128, 31), (128 + 120 * (1 - t * .0), 31 - 18 + t * 30)], fill=lerp((255, 230, 170), (60, 40, 80), .55 + t * .4)) if i % 6 == 0 else None
d.ellipse([110, 14, 146, 50], outline=(255, 220, 150))
for i in range(3): d.rectangle([60 + i * 52, 110 + i % 2 * 4, 74 + i * 52, 113 + i % 2 * 4], fill=(120, 80, 50))
save(im, 'p_lh.png')

# 7. The lights go out: a dark tower, black sails on a glowing sea
im = Image.new('RGB', (W, H)); sky(im, [hexc('#04030a'), hexc('#0c0818'), hexc('#1c1430')], 0, 100); stars(im, 150, 8, 92)
sea(im, 100, [hexc('#0c1a2e'), hexc('#081424'), hexc('#040a14')], glow=(70, 220, 210), seed=8)
d = ImageDraw.Draw(im)
d.polygon([(196, 102), (236, 102), (230, 94), (202, 94)], fill=(20, 16, 26)); d.polygon([(210, 94), (222, 94), (220, 44), (212, 44)], fill=(28, 24, 36)); d.rectangle([208, 38, 224, 44], fill=(24, 20, 30)); d.rectangle([212, 30, 220, 38], fill=(10, 8, 14))
def ship(x, y, s):
    d.polygon([(x - 14 * s, y), (x + 14 * s, y), (x + 10 * s, y + 4 * s), (x - 11 * s, y + 4 * s)], fill=(8, 6, 12))
    d.line([(x, y), (x, y - 26 * s)], fill=(8, 6, 12)); d.polygon([(x + 1, y - 24 * s), (x + 12 * s, y - 6 * s), (x + 1, y - 4 * s)], fill=(14, 10, 18)); d.polygon([(x - 1, y - 20 * s), (x - 9 * s, y - 5 * s), (x - 1, y - 4 * s)], fill=(14, 10, 18))
ship(70, 118, 1.4); ship(140, 108, .9); ship(28, 104, .7)
for x in range(40, 100): d.point((x, 125 + int(math.sin(x * .4) * 1)), fill=(90, 255, 240))
save(im, 'p_pirates.png')

# 8. The keeper's tag: a stamped metal tag on the deck boards
im = Image.new('RGB', (W, H)); px = im.load()
for y in range(H):
    for x in range(W): plank = y // 20; px[x, y] = ramp([hexc('#2a1810'), hexc('#4a2c1a'), hexc('#6e4428'), hexc('#8a5a34')], .35 + .25 * math.sin(x * .05 + plank * 2) + (.15 if y % 20 == 0 else 0) * -2, x, y)
d = ImageDraw.Draw(im)
d.rounded_rectangle([96, 50, 176, 106], 8, fill=(150, 156, 168), outline=(70, 74, 86)); d.rounded_rectangle([100, 54, 172, 102], 6, outline=(196, 200, 212))
d.ellipse([104, 58, 114, 68], outline=(60, 64, 76)); 
for i, w in enumerate((48, 40, 52)): d.rectangle([116, 72 + i * 9, 116 + w, 74 + i * 9], fill=(90, 94, 108))
d.line([(109, 58), (80, 30)], fill=(140, 120, 90)); d.line([(80, 30), (60, 26)], fill=(140, 120, 90))
save(im, 'p_tag.png')
print('ok')
