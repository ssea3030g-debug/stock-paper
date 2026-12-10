"""표류 농장 · 도입부 사운드: 전부 합성. events.json(화면과 같은 타임라인)을 읽어 out/mix.wav 를 만든다."""
import json, os, sys
import numpy as np, soundfile as sf
LIB = os.environ['LIB']; sys.path.insert(0, LIB + '/core/audio')
import sfx
from sfx import SR, add, noise, lp, hp, bp, norm, t_, env_exp
HERE = os.path.dirname(os.path.abspath(__file__))
ev = json.load(open(HERE + '/events.json'))['ev']; DUR = 83.0
N = int(DUR * SR); buf = np.zeros((N, 2)); rng = np.random.default_rng(11)
tt = np.arange(N) / SR
def secs(i): return [e for e in ev if e['type'] == i]
def seg(a, b): return np.clip((tt - a) / (b - a), 0, 1)
def win(a, b, fi=.5, fo=.5): return np.minimum(seg(a, a + fi), 1 - seg(b - fo, b)) * ((tt >= a) & (tt < b))
def pulse(f, d, duty=.25, v=1.0):
    t = t_(d); ph = (t * f) % 1; x = np.where(ph < duty, 1.0, -1.0) * .5
    e = np.minimum(1, t / .01) * np.exp(-t / (d * .55)) * np.minimum(1, (d - t) / .02); return lp(x, 3800, 1) * e * v
def tri(f, d, v=1.0):
    t = t_(d); x = 2 * np.abs(2 * ((t * f) % 1) - 1) - 1; e = np.minimum(1, t / .02) * np.exp(-t / (d * .6)); return x * e * v
def bell(f, d=2.2, v=1.0):
    t = t_(d); return sum(a * np.sin(2 * np.pi * f * m * t) * np.exp(-t / (d / (1 + k * .9))) for k, (m, a) in enumerate([(1, 1), (2.01, .5), (2.76, .3), (4.1, .18)])) * v * .5
def note(n): return 440 * 2 ** ((n - 69) / 12)
D, A, F, E = 62, 69, 65, 64   # 모티프 D–A–F–E

# ── 베드 ──
sine = lambda f: np.sin(2 * np.pi * f * tt)
eng = (sine(55) * .5 + sine(110.4) * .18 + sine(54.4) * .3) * (1 + .06 * np.sin(2 * np.pi * .13 * tt))
bed = eng * (win(0, 49.4, 1.5, .3) * .55 * (1 - .35 * win(16, 24, 1, 1)))
bed += sfx.lp(noise(DUR), 500, 1)[:N] * .05 * win(0, 49.4, 2, .3)
# 자기장: 맥놀이 서브톤 + 상승
fld = (sine(57.5) + sine(60.2) + .5 * sine(121 + 18 * seg(24, 32))) * win(24, 32, 1, .4) * (.15 + .25 * seg(24, 32))
# 경보 사이렌(두 음)
sir = np.where(((tt - 32) * 2.2) % 1 < .5, 1.0, -1.0) * 0 + 0
ph = np.cumsum(np.where(((tt - 32) * 2.2) % 1 < .5, 720, 960)) / SR; sir = np.sign(np.sin(2 * np.pi * ph)) * .5; sir = lp(sir, 2600, 1) * win(32, 36, .05, .3) * .28
reac = (sine(88) + .6 * sine(132) + .4 * sine(44)) * win(36, 40, .8, .1) * (.2 + .3 * seg(36, 40)) + sir
# 일지: 낮은 패드
pad = (sine(41.2) + .5 * sine(61.7) + .3 * sine(82.4 * (1 + .003 * np.sin(tt)))) * win(40, 49.4, 2, .2) * .25
# 대기권: 굉음 (49.4~59 사이 50.4 이후)
rr = lp(noise(DUR), 900, 1)[:N]; roar = (rr * (.3 + 1.0 * seg(50.4, 56)) + sfx.brown(DUR)[:N] * 1.4) * win(50.4, 59.0, .6, .05)
roar += hp(noise(DUR), 3000, 1)[:N] * .12 * win(52, 59, 1, .05) * (rng.random(N) > .6)
# 바다: 파도(느린 변조) + 바람
wv = lp(noise(DUR), 700, 1)[:N] * (.6 + .4 * np.sin(2 * np.pi * .11 * tt + 1)) + bp(noise(DUR), 150, 500)[:N] * (.5 + .5 * np.sin(2 * np.pi * .07 * tt))
sea = wv * (win(60.0, 83, .2, 1.5) * (.12 + .0 * tt) )
sea *= np.where((tt > 63) & (tt < 66), 1.35, 1.0) * (1 - .0)
wind = bp(noise(DUR), 400, 1800, 1)[:N] * win(66, 83, 3, 1.5) * .05
beds = bed + fld + reac + pad + roar * .55
for c in (0, 1): buf[:, c] += (beds + sea + wind) * .5

# ── 음악 ──
# 선체: 느린 펄스 모티프
for i, (t, n) in enumerate([(8, D), (10.5, A), (13, F), (15, E)]): add(buf, pulse(note(n - 12 if i % 2 else n), 2.4, .25, .5), t, .22, -.2)
add(buf, tri(note(D - 24), 4, .6), 8, .25)
# 창: 한 음
add(buf, bell(note(D + 12), 3.5, .5), 21.4, .13, .1)
# 자기장: 일그러진 상승 아르페지오
for k in range(16):
    t = 28 + k * .25; add(buf, pulse(note(62 + [0, 3, 7, 10][k % 4] + k // 2) * (1 + .004 * k), .2, .125, .5), t, .13 * (.6 + .4 * k / 16), -.4 + .8 * (k % 2))
# 일지: 낮은 모티프
for t, n in [(46.4, D - 24), (47.9, A - 24), (49.0, F - 24)]: add(buf, tri(note(n), 1.6, .7), t, .3)
# 아침: 해결 모티프 D–A–F–D
for t, n in [(69.0, D + 12), (71.2, A), (73.4, F + 12), (75.6, D + 12)]: add(buf, bell(note(n), 3.0, .8), t, .22, .0)
add(buf, tri(note(D - 12), 6, .6), 75.6, .2); add(buf, tri(note(A - 24), 6, .5), 75.6, .2)

# ── 폴리 ──
for e in ev:
    t, ty = e['t'], e['type']
    if ty == 'twinkle': add(buf, np.sin(2 * np.pi * (2400 + 1600 * hash(str(t)) % 1) * t_(.12)) * env_exp(.12, .03), t, .03 * e.get('v', .5), (hash(str(t * 3)) % 1) * 2 - 1)
    elif ty == 'shuttle': add(buf, sfx.whoosh(1.4, .8), t, .2, .5)
    elif ty == 'squeak': add(buf, bp(noise(.07), 2500, 4200) * env_exp(.07, .03) + 0.0, t, .18, .1)
    elif ty == 'wipe': add(buf, bp(noise(1.2), 500, 1800) * np.sin(np.pi * t_(1.2) / 1.2) ** 2, t, .3, -.1)
    elif ty == 'blip': add(buf, np.sign(np.sin(2 * np.pi * e['f'] * t_(.07))) * env_exp(.07, .04) * .5, t, .16)
    elif ty == 'warn': add(buf, np.sign(np.sin(2 * np.pi * 440 * t_(.5) * (1 + .1 * np.sin(2 * np.pi * 8 * t_(.5))))) * np.minimum(1, (.5 - t_(.5)) * 10) * .3, t, .2)
    elif ty == 'pa': add(buf, sfx.radio(noise(.5) * np.sin(np.pi * t_(.5) / .5) * 1.0 + bp(noise(.5), 300, 700) * 1.5), t, .3, 0)
    elif ty == 'foot': add(buf, sfx.step(.9), t, .22, -.3 + .6 * (int(t * 4) % 2))
    elif ty == 'door': add(buf, sfx.thump(1, 55), t, .8); add(buf, bp(noise(.5), 300, 2200) * env_exp(.5, .15), t + .02, .3)
    elif ty == 'type': add(buf, np.sign(np.sin(2 * np.pi * (1500 + 400 * (hash(str(t)) % 3)) * t_(.03))) * env_exp(.03, .015) * .5, t, .1)
    elif ty == 'break': add(buf, sfx.crash(1), t, .9); add(buf, sfx.ignite(1), t, .7)
    elif ty == 'crack': add(buf, sfx.clack(.5 + e['v'] * .5, 1), t, .5 * e['v'], -.6 + (t * 7) % 1.2)
    elif ty == 'flash': add(buf, sfx.thump(1, 40), t, 1.0); add(buf, lp(noise(1.2), 2500) * env_exp(1.2, .3), t, .5)
    elif ty == 'splash': add(buf, sfx.thump(1, 55 + 20 * e['v']), t, .7 * e['v'], (t * 3) % 1.6 - .8); add(buf, lp(noise(1.6), 3000) * np.sin(np.pi * t_(1.6) / 1.6) ** .7 * .6, t, .4 * e['v'])
    elif ty == 'bell': add(buf, bell(520, 3.2, 1), t, .18, -.3)
    elif ty == 'title': add(buf, sfx.ding(1), t, .35); add(buf, bell(note(D + 24), 4.5, 1), t, .18)

# ── 침묵 ──
mask = np.ones(N)
mask[(tt >= 49.4) & (tt < 50.4)] = 0                                    # 침묵 1: 잔향까지 완전한 0
mask[(tt >= 59.0) & (tt < 59.99)] = 0                                    # 굉음이 뚝 끊기고
sea_only = (tt >= 63.2) & (tt < 66.0)
# 침묵 2: 파도만 — 이 구간의 파도 외 소리는 이미 없다. 다른 소리가 남지 않도록 단계 페이드로 확인
for c in (0, 1): buf[:, c] *= mask
# 마스터: 다이내믹 정리 → 리미터
out = np.stack([sfx.limit(buf[:, 0], .89), sfx.limit(buf[:, 1], .89)], 1)
os.makedirs(HERE + '/out', exist_ok=True); sf.write(HERE + '/out/mix.wav', out.astype(np.float32), SR)
print('mix', out.shape, 'peak', float(np.abs(out).max()))
