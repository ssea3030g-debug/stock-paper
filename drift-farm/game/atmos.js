// 시각·사계절·날씨. p(0..1)는 해돋이 0 → 한낮 .25 → 해넘이 .5 → 한밤 .75, 계절은 SEASON_DAYS일마다 바뀐다.
// 해·달의 자리에서 빛의 색과 세기, 하늘 층의 무게, 안개, 노출이 나온다. 재질 색은 건드리지 않는다: 젖음·눈·잎 색은 look.js의 공용 값(lk)으로 전한다.
import * as THREE from 'three';
import { particles, rain } from './fx.js';
import { h2 } from './px.js';
import { lk } from './look.js';

export const DAY_SEC = 360, SEASON_DAYS = 3;
export const SEASONS = ['봄', '여름', '가을', '겨울'];
const ss = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); }, mix = (a, b, k) => a + (b - a) * k, C = (r, g, b) => new THREE.Color(r, g, b);
const tab = (T, x) => { if (x <= T[0][0]) return T[0][1]; for (let i = 1; i < T.length; i++) if (x < T[i][0]) return mix(T[i - 1][1], T[i][1], (x - T[i - 1][0]) / (T[i][0] - T[i - 1][0])); return T[T.length - 1][1]; };
const RAD = Math.PI / 180, _b = (k, ...c) => c.map(x => x * k);

// 높이(도): 해는 -.06에 올라와 .56에 지고, 달은 .57~.97
const SUN = [[-.07, -5], [0, 6], [.06, 15], [.14, 33], [.25, 50], [.34, 38], [.42, 20], [.47, 9.5], [.5, 4.2], [.53, .6], [.57, -5]], MOON = [[.56, -3], [.62, 13], [.70, 28], [.78, 36], [.88, 24], [.94, 9], [.98, -3]];

// 계절: 하늘·바다·햇빛 색 곱, 흐림, 눈, 안개, 해 세기, 잎 색 곱과 가을 정도, 날리는 것
const S = [
  { sky: C(1, 1, 1), sea: C(1, 1.03, 1), key: C(1, 1, 1), grey: 0, snow: 0, fog: 1, sun: 1, leaf: C(1.05, 1.1, .85), autumn: 0, fall: { amt: .25, col: C(.62, .40, .46), size: .05, speed: 1.0, sway: 1.4 } },      // 봄: 연한 새잎, 흩날리는 꽃잎
  { sky: C(.96, 1, 1.05), sea: C(.9, 1.12, 1.08), key: C(1.03, 1, .95), grey: 0, snow: 0, fog: .8, sun: 1.1, leaf: C(.85, 1, .8), autumn: 0, fall: { amt: 0, col: C(1, 1, 1), size: .05, speed: 1, sway: 0 } },          // 여름: 짙은 초록, 맑은 하늘
  { sky: C(1.04, .99, .94), sea: C(1.02, .97, .92), key: C(1.06, .98, .86), grey: .05, snow: 0, fog: 1.2, sun: .95, leaf: C(1.5, .82, .42), autumn: 1, fall: { amt: .45, col: C(.36, .13, .03), size: .075, speed: .8, sway: 2.2 } },   // 가을: 단풍, 낙엽
  { sky: C(.97, 1, 1.05), sea: C(.88, .98, 1.08), key: C(.95, .98, 1.05), grey: .35, snow: 1, fog: 1.6, sun: .85, leaf: C(.75, .78, .72), autumn: .25, fall: { amt: 1, col: C(.72, .75, .8), size: .045, speed: 1.1, sway: .7 } },   // 겨울: 눈 덮인 섬, 잿빛 하늘
];
const mixSeason = (a, b, k) => { const o = {}; for (const n of ['sky', 'sea', 'key', 'leaf']) o[n] = a[n].clone().lerp(b[n], k); for (const n of ['grey', 'snow', 'fog', 'sun', 'autumn']) o[n] = mix(a[n], b[n], k); const f = o.fall = { col: a.fall.col.clone().lerp(b.fall.col, k) }; for (const n of ['amt', 'size', 'speed', 'sway']) f[n] = mix(a.fall[n], b.fall[n], k); return o; };

// 날씨: 몇 분마다 계절별 확률로 바뀐다(같은 시계면 늘 같은 날씨). 겨울 비는 눈
export const WX_SEC = 150;
const WX = [
  { name: '맑음', cloud: 0, grey: 0, rain: 0, fog: 1, sun: 1, gloom: 0 },
  { name: '구름', cloud: 1, grey: .12, rain: 0, fog: 1.1, sun: .72, gloom: .1 },
  { name: '흐림', cloud: 1, grey: .92, rain: 0, fog: 1.4, sun: .12, gloom: .45 },
  { name: '비', cloud: 1, grey: .97, rain: 1, fog: 1.9, sun: .04, gloom: .8 },
  { name: '안개', cloud: 1, grey: .7, rain: 0, fog: 3.4, sun: .3, gloom: .3 },
];
const WX_ODDS = [[.38, .3, .12, .14, .06], [.52, .28, .06, .1, .04], [.28, .26, .16, .12, .18], [.26, .22, .24, .22, .06]];
const pickWx = (seg, si) => { const r = h2(seg, si, 77), o = WX_ODDS[si]; let a = 0; for (let i = 0; i < o.length; i++) { a += o[i]; if (r < a) return i; } return 0; };

export const timeName = p => p < .1 ? '아침' : p < .4 ? '낮' : p < .58 ? '저녁' : p < .88 ? '밤' : '새벽';
const TIME_JUMP = [.06, .25, .5, .75];

const ZN = { sky: C(1, 1, 1), sea: C(1, 1, 1), fog: 1, sun: 1, flash: 0, storm: 0 };   // 지금 있는 바다가 하늘·물·안개를 물들인다 (게임이 넣는다)
export function createAtmos({ scene, SKY, key, hemi, SEA, POST, stars, camera }) {
  const st = { p: .5, day: 0 };            // 새 게임: 봄 첫날 해 질 녘
  const sun = new THREE.Vector3(), moon = new THREE.Vector3(), tmp = C(0, 0, 0), dirOf = (v, az, el) => v.set(Math.sin(az * RAD) * Math.cos(el * RAD), Math.sin(el * RAD), -Math.cos(az * RAD) * Math.cos(el * RAD));
  const wx = st.wx = { i: 0, force: -1, cloud: 0, grey: 0, rain: 0, fog: 1, sun: 1, gloom: 0 };
  const fall = particles(260, (i, t, o) => {
    const F = st.fall; if (!F || i >= F.amt * 260) { o.a = 0; return; }
    const ph = h2(i, 5, 2), cyc = 9 / F.speed, u = ((t / cyc + ph) % 1), cp = camera.position, L = st.amb || .35;
    o.x = cp.x + (h2(i, 1, 7) - .5) * 44 + Math.sin(t * .8 + i) * F.sway; o.z = cp.z + (h2(i, 2, 8) - .5) * 44 + Math.cos(t * .6 + i * 1.7) * F.sway * .6; o.y = 12 * (1 - u) + .1;
    o.a = ss(0, .08, u) * ss(1, .9, u) * .9 * ss(2, 5, Math.hypot(o.x - cp.x, o.y - cp.y, o.z - cp.z)); o.s = F.size * 1.6 * (.7 + .6 * h2(i, 9, 3)); o.r = F.col.r * L * 1.7; o.g = F.col.g * L * 1.7; o.b = F.col.b * L * 1.8;
  }, { blend: THREE.NormalBlending, soft: 2 });
  fall.renderOrder = 8; scene.add(fall); SEA.hide.add(fall);
  const drops = rain(1500, [-26, -1, -26, 26, 20, 26], { speed: 24, len: .75, opacity: .3, seed: 13 }); drops.renderOrder = 8; drops.visible = false; scene.add(drops); SEA.hide.add(drops);

  const _cd = new THREE.Vector3();
  function update(dt, force) {
    st.p += dt / DAY_SEC; if (st.p >= 1) { st.p -= 1; st.day++; } const p = st.p, pc = p > .92 ? p - 1 : p;      // pc: 해돋이 앞뒤로 이어지는 값
    // 계절: 대부분 머물다가 끝 5분의 1에서 다음 계절로 넘어간다
    const sf = (st.day % (SEASON_DAYS * 4) + p) / SEASON_DAYS, si = Math.floor(sf) % 4, sk = ss(.8, 1, sf - Math.floor(sf)), se = st.se = mixSeason(S[si], S[(si + 1) % 4], sk); st.si = si;
    // 날씨: 이 구간의 목표로 20초쯤에 걸쳐 다가간다
    const seg = Math.floor(((st.day + p) * DAY_SEC) / WX_SEC), wi = wx.force >= 0 ? wx.force : st.day === 0 && p < .75 ? 0 : pickWx(seg, si), W0 = WX[wi], we = force ? 1 : Math.min(1, dt / 20); wx.i = wi;
    for (const k of ['cloud', 'grey', 'rain', 'fog', 'sun', 'gloom']) wx[k] += (W0[k] - wx[k]) * we;
    const storm = ZN.storm, wet = Math.max(wx.rain, storm), grey = Math.max(wx.grey, storm * .97, se.grey * .8), gloom = Math.max(wx.gloom, storm * .85), sunK = wx.sun * (1 - storm * .96) * (1 - se.grey * .45), snowy = se.snow;
    st.fall = se.fall.amt > 0 ? { ...se.fall, amt: snowy > .5 ? Math.min(1, .2 + wet * .8) : se.fall.amt * (1 - wet * .7), speed: se.fall.speed * (snowy > .5 ? 1 + wet * .6 : 1) } : se.fall; st.rain = wet * (1 - snowy);

    // 해와 달
    const es = tab(SUN, pc), em = tab(MOON, p), as = mix(104, 16, (pc + .07) / .64), am = mix(-34, 14, (p - .56) / .42); dirOf(sun, as, es); dirOf(moon, am, em);
    const day = ss(-1.5, 3, es), mk = ss(2, 9, em) * (1 - ss(-4, 0, es)), isSun = es > -1.5, B = isSun ? sun : moon;
    // 시간대 층의 무게
    const wDusk = ss(.37, .475, pc) * (1 - ss(.545, .635, p)) * (pc > .3 ? 1 : 0), wNight = p > .5 && p <= .92 ? ss(.545, .635, p) * (1 - ss(.885, .92, p) * .5) : pc < 0 ? .5 * (1 - ss(-.08, -.02, pc)) : 0, wDawn = pc < .2 && pc > -.13 ? (pc < 0 ? 1 - wNight : 1 - ss(.045, .15, pc)) : p > .885 ? 1 - wNight : 0, wNoon = Math.max(0, 1 - wDusk - wNight - wDawn);
    const lum = wDawn * .95 * mix(.35, 1, ss(-.08, .02, pc)) + wNoon * 1.35 + wDusk * mix(1, .32, ss(.5, .575, p)) + wNight * .125;       // 하늘 전체의 밝기
    const cl = ss(.25, .8, wx.cloud), g = Math.min(1, grey), zk = ZN.sky, tint = (k, a = .6) => [k * mix(1, zk.r * se.sky.r, a), k * mix(1, zk.g * se.sky.g, a), k * mix(1, zk.b * se.sky.b, a)];
    const azS = Math.atan2(sun.z, sun.x), azM = Math.atan2(moon.z, moon.x), azB = Math.atan2(B.z, B.x), nightTint = mix(1, .8, wNight), gl = lum * mix(1.1, .82, gloom), gc = [gl * nightTint, gl * mix(1, .95, wNight), gl * mix(1, 1.25, wNight)], fl = 1 + ZN.flash * (1.2 + 3 / Math.max(lum, .1) * .4);
    const G = (k) => { const t = tint(k, .5); return [t[0] * gc[0] / gl, t[1] * gc[1] / gl, t[2] * gc[2] / gl]; }, stormW = Math.max(ss(.4, 1, wet) * .85, storm * .9);
    SKY.set([
      { n: 'dawn', w: wDawn * (1 - g), az: azS, c: tint(.95 * mix(.35, 1, ss(-.08, .02, pc))) },
      { n: 'noon', w: wNoon * (1 - g) * (1 - cl), az: azS, c: tint(1.35).map((v, i) => v * [.94, 1.01, 1.13][i]) }, { n: 'noon2', w: wNoon * (1 - g) * cl, az: azS, c: tint(1.25) },
      { n: 'dusk', w: wDusk * (1 - g), az: azS, c: tint(mix(1, .32, ss(.5, .575, p))) }, { n: 'night', w: wNight * (1 - g), az: azM, c: tint(.125) },
      { n: 'grey', w: g * (1 - stormW), az: azB, c: G(gl * fl) }, { n: 'storm', w: g * stormW, az: azB, c: G(gl * fl * .95) },
    ]);
    // 해·달 원반과 직접광 (하늘 평균 .35에 대한 실제 비율)
    const clear = 1 - g * .97, warm = 1 - ss(3, 26, es), low = 1 - ss(-1, 8, es);
    SKY.u.uSunD.value.copy(B); SKY.u.uMoon.value = isSun ? 0 : 1; if (isSun) SKY.u.uSunC.value.set(1, mix(.93, .52, warm), mix(.84, .22, warm)).multiplyScalar(mix(2.6, .9, warm) * clear * day * (1 - cl * .35)); else SKY.u.uSunC.value.set(.30, .33, .36).multiplyScalar(ss(-2, 3, em) * clear * (1 - cl * .4));
    const kd = key.userData; if (isSun) { key.color.setRGB(1, mix(.955, .60, warm) - low * .10, mix(.875, .30, warm) - low * .06); key.intensity = mix(4.1, 1.5, warm) * day * sunK * se.sun * ZN.sun; key.color.multiply(se.key); } else { key.color.setRGB(.62, .78, 1); key.intensity = .30 * mk * mix(1, .15, g) * ZN.sun; }
    kd.dir = kd.dir || new THREE.Vector3(); kd.dir.copy(B); kd.dir.y = Math.max(kd.dir.y, .045); kd.dir.normalize(); kd.set = 1;
    hemi.color.setRGB(.8, .88, 1); hemi.groundColor.setRGB(.2, .24, .3); hemi.intensity = ZN.flash * 2.4;
    // 안개: 해 쪽·반대쪽 수평선 색
    const hs = SKY.horS, ha = SKY.horA, D = mix(.0050, .0072, 1 - ss(.0, .2, Math.min(wNoon, 1))) * se.fog * ZN.fog * wx.fog; scene.fog.density = D; scene.fog.color.setRGB((hs[0] * .35 + ha[0] * .65) * .9, (hs[1] * .35 + ha[1] * .65) * .9, (hs[2] * .35 + ha[2] * .65) * .9); st.amb = (ha[0] + ha[1] + ha[2]) * .4;
    lk.set(2, hs[0] * .8, hs[1] * .8, hs[2] * .8, 1); lk.set(3, ha[0], ha[1], ha[2], mix(70, 26, ss(1.5, 3.2, wx.fog)));
    lk.set(0, undefined, st.rain, snowy * .95, 0); lk.set(1, B.x, B.y, B.z, key.intensity); lk.set(4, se.leaf.r, se.leaf.g, se.leaf.b, se.autumn); lk.set(5, undefined, undefined, .35 + wet * .5, ZN.flash);
    // 바다
    const U = SEA.u, zs = ZN.sea; U.uBody.value.setRGB(..._b(1 + wNoon * .5, .0085 * zs.r * se.sea.r, .0205 * zs.g * se.sea.g, .0265 * zs.b * se.sea.b)); SKY.u.uHaze.value = Math.min(1, ss(.0055, .02, D)); SKY.u.uHazeK.value = mix(16, 3.2, ss(.008, .024, D)); U.uKeyC.value.copy(key.color).multiplyScalar(key.intensity); U.uFogD.value = D * .8; U.uRain.value = st.rain;
    POST.exposure = (wDawn * 1.0 + wNoon * 1.12 + wDusk * mix(1.0, 1.3, ss(.5, .57, p)) + wNight * 1.75) * mix(1, 1.5, gloom); POST.u.sat.value = mix(1.04 + wNoon * .08, .92, Math.max(gloom, wNight * .3)); st.exp = POST.exposure;
    // 낮게 뜬 해를 마주 보면 눈이 조리개를 조이듯 노출을 낮춘다
    camera.getWorldDirection(_cd); { const h = Math.hypot(_cd.x, _cd.z) * Math.hypot(sun.x, sun.z) || 1, f = isSun ? ss(.35, .98, (_cd.x * sun.x + _cd.z * sun.z) / h) * (wDusk + wDawn * .7) * clear : 0; POST.exposure = st.exp *= 1 - .30 * f; }
    stars.material.uniforms.k.value = wNight * wNight * (1 - g) * (1 - cl * .6) * .9;
    drops.visible = st.rain > .02; drops.material.opacity = .30 * st.rain; drops.material.color.setRGB(st.amb * 1.1, st.amb * 1.2, st.amb * 1.35);
    fall.visible = se.fall.amt > .01;
    if (!force) { const tn = performance.now() / 1000; if (fall.visible) fall.userData.update(tn); if (drops.visible) { drops.position.set(camera.position.x, camera.position.y - 8, camera.position.z); drops.userData.update(tn, [-3 - 8 * storm, 0]); } }
  }
  return {
    st, update, adopt() {}, fall, zone: ZN,
    label: () => SEASONS[st.si] + ' · ' + timeName(st.p) + ' · ' + WX[wx.i].name,
    weatherLabel: () => (st.se && st.se.snow > .5 && WX[wx.i].rain ? '눈' : WX[wx.i].name), weatherIdx: () => wx.i,
    setWeather(i) { wx.force = i; update(0, true); },
    seasonLabel: () => SEASONS[st.si], timeLabel: () => timeName(st.p),
    nextTime() { const i = TIME_JUMP.findIndex(x => x > st.p + .02); const to = i < 0 ? TIME_JUMP[0] : TIME_JUMP[i]; if (to <= st.p) st.day++; st.p = to; update(0, true); },
    nextSeason() { const s = Math.floor((st.day % (SEASON_DAYS * 4)) / SEASON_DAYS); st.day = (st.day - st.day % (SEASON_DAYS * 4)) + ((s + 1) % 4) * SEASON_DAYS; update(0, true); },
  };
}
