// Time of day + four seasons. One phase p (0..1) runs sunrise → noon → dusk → midnight; seasons cycle every SEASON_DAYS days.
// The dusk anchor is the game's original look, and spring is neutral, so a new game starts exactly where the intro ends.
import * as THREE from 'three';
import { particles, rain } from './fx.js';
import { h2 } from './px.js';

export const DAY_SEC = 360, SEASON_DAYS = 3;
export const SEASONS = ['봄', '여름', '가을', '겨울'];
const C = h => new THREE.Color(h), ss = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };

// anchors: dawn p=0, noon .25, dusk .5 (the original look), midnight .75
const A = [
  { top: C('#2a3a78'), mid: C('#c88a9c'), hor: C('#ffc890'), fog: C('#c89aa0'), fogD: .010, key: C('#ffc890'), keyI: 1.3, hs: C('#8a8ab8'), hg: C('#2a2038'), hI: 1.0, fr: C('#ffd0b0'), frI: .6, deep: C('#14264a'), shal: C('#3a6a8a'), crest: C('#e8b8a0'), foam: C('#f0e0e0'), moonCol: C('#ffd8a0'), moonI: .7, exp: 1.2, bloom: .5, stars: .15, cl: C('#ffc4a0'), cd: C('#6a5a86'), haze: 1 },
  { top: C('#3f7fd0'), mid: C('#7ab4e8'), hor: C('#cfe6f2'), fog: C('#a8cce0'), fogD: .007, key: C('#fff2d8'), keyI: 2.3, hs: C('#9ac4f0'), hg: C('#4a5a48'), hI: 1.25, fr: C('#ffe8d0'), frI: .35, deep: C('#0c4274'), shal: C('#2788b2'), crest: C('#9cdce8'), foam: C('#ffffff'), moonCol: C('#fff4d0'), moonI: 1.2, exp: 1.0, bloom: .3, stars: 0, cl: C('#ffffff'), cd: C('#9aa8c0'), haze: .35 },
  { top: C('#0f0c26'), mid: C('#3a2c62'), hor: C('#c9746a'), fog: C('#3b2f5e'), fogD: .011, key: C('#a99be0'), keyI: 1.0, hs: C('#6a5aa0'), hg: C('#120c20'), hI: 1.1, fr: C('#e8b8d0'), frI: .7, deep: C('#0d0a26'), shal: C('#2b2554'), crest: C('#8a78b8'), foam: C('#cfc6ee'), moonCol: C('#ffd0e0'), moonI: .55, exp: 1.25, bloom: .55, stars: 0, cl: C('#f2a08e'), cd: C('#3a2a58'), haze: 1 },
  { top: C('#04061a'), mid: C('#0e1638'), hor: C('#26365e'), fog: C('#0e1836'), fogD: .012, key: C('#7a8cd8'), keyI: .55, hs: C('#2a3a78'), hg: C('#080a18'), hI: .8, fr: C('#6a7ab8'), frI: .3, deep: C('#050a1c'), shal: C('#12244a'), crest: C('#3a5a90'), foam: C('#9aa8d0'), moonCol: C('#dfe8ff'), moonI: 1.0, exp: 1.35, bloom: .6, stars: 1, cl: C('#4a5888'), cd: C('#0c1028'), haze: .4 },
];
const NUM = ['fogD', 'keyI', 'hI', 'frI', 'moonI', 'exp', 'bloom', 'stars', 'haze'], COL = ['top', 'mid', 'hor', 'fog', 'key', 'hs', 'hg', 'fr', 'deep', 'shal', 'crest', 'foam', 'moonCol', 'cl', 'cd'];

// season: multipliers on sky/sea/light colours, fog and sun strength, leaf and ground tints, falling things
const S = [
  { sky: C('#ffffff'), sea: C('#ffffff'), key: C('#ffffff'), grey: 0, snow: 0, fog: 1, sun: 1, ground: C('#ffffff'), tuft: C('#ffffff'), frond: C('#ffffff'),
    leaf: ['#3f8048', '#2e6440', '#5c9a4e', '#86be60'], fall: { amt: .35, col: C('#ffb4cc'), size: .07, speed: 1.0, sway: 1.4 } },                                   // 봄: 연초록 새잎, 흩날리는 꽃잎
  { sky: new THREE.Color(.88, 1, 1.18), sea: new THREE.Color(.85, 1.08, 1.12), key: new THREE.Color(1.06, 1, .9), grey: 0, snow: 0, fog: .8, sun: 1.12, ground: new THREE.Color(.95, 1.05, .9), tuft: new THREE.Color(.95, 1.05, .9), frond: new THREE.Color(.95, 1.05, .95),
    leaf: ['#2e7a3e', '#1f5e34', '#3f9244', '#5eb85a'], fall: { amt: 0, col: C('#ffffff'), size: .05, speed: 1, sway: 0 } },                                          // 여름: 짙은 초록, 맑고 푸른 하늘
  { sky: new THREE.Color(1.12, .94, .84), sea: new THREE.Color(1.0, .94, .92), key: new THREE.Color(1.12, .95, .78), grey: 0, snow: 0, fog: 1.2, sun: .95, ground: new THREE.Color(1.5, .98, .6), tuft: new THREE.Color(1.6, 1.05, .55), frond: new THREE.Color(1.15, 1.0, .8),
    leaf: ['#c4742a', '#a44a22', '#d8a030', '#e8c458'], fall: { amt: .6, col: C('#e0802e'), size: .09, speed: .8, sway: 2.2 } },                                           // 가을: 단풍, 낙엽
  { sky: new THREE.Color(.95, 1.02, 1.12), sea: new THREE.Color(.82, .96, 1.14), key: new THREE.Color(.9, .97, 1.1), grey: .35, snow: 1, fog: 1.7, sun: .85, ground: new THREE.Color(3.1, 2.0, 3.0), tuft: new THREE.Color(2.3, 2.4, 2.7), frond: new THREE.Color(.85, .95, 1.1),
    leaf: ['#5a7a70', '#3e5a58', '#7a9a92', '#d4e4e8'], fall: { amt: 1, col: C('#ffffff'), size: .07, speed: 1.1, sway: .7 } },                                        // 겨울: 눈 덮인 섬, 잿빛 하늘, 눈송이
];
S.forEach(s => { s.leaf = s.leaf.map(C); });

const mixSeason = (a, b, k) => ({
  sky: a.sky.clone().lerp(b.sky, k), sea: a.sea.clone().lerp(b.sea, k), key: a.key.clone().lerp(b.key, k), grey: a.grey + (b.grey - a.grey) * k, snow: a.snow + (b.snow - a.snow) * k, fog: a.fog + (b.fog - a.fog) * k, sun: a.sun + (b.sun - a.sun) * k,
  ground: a.ground.clone().lerp(b.ground, k), tuft: a.tuft.clone().lerp(b.tuft, k), frond: a.frond.clone().lerp(b.frond, k), leaf: a.leaf.map((c, i) => c.clone().lerp(b.leaf[i], k)),
  fall: { amt: a.fall.amt + (b.fall.amt - a.fall.amt) * k, col: a.fall.col.clone().lerp(b.fall.col, k), size: a.fall.size + (b.fall.size - a.fall.size) * k, speed: a.fall.speed + (b.fall.speed - a.fall.speed) * k, sway: a.fall.sway + (b.fall.sway - a.fall.sway) * k },
});

// weather: a few minutes of each, picked from the season's odds (the same clock always gives the same sky). Winter's rain falls as snow.
export const WX_SEC = 150;
const WX = [
  { name: '맑음', cov: .2, rain: 0, fog: 1, sun: 1, gloom: 0 },
  { name: '구름', cov: .55, rain: 0, fog: 1.1, sun: .88, gloom: .1 },
  { name: '흐림', cov: .86, rain: 0, fog: 1.3, sun: .62, gloom: .45 },
  { name: '비', cov: .96, rain: 1, fog: 1.75, sun: .45, gloom: .75 },
  { name: '안개', cov: .45, rain: 0, fog: 3.2, sun: .7, gloom: .3 },
];
const WX_ODDS = [[.38, .3, .12, .14, .06], [.52, .28, .06, .1, .04], [.28, .26, .16, .12, .18], [.26, .22, .24, .22, .06]];
const pickWx = (seg, si) => { const r = h2(seg, si, 77), o = WX_ODDS[si]; let a = 0; for (let i = 0; i < o.length; i++) { a += o[i]; if (r < a) return i; } return 0; };

export const timeName = p => p < .1 ? '아침' : p < .4 ? '낮' : p < .58 ? '저녁' : p < .88 ? '밤' : '새벽';
const TIME_JUMP = [.06, .25, .5, .75];

const ZN = { sky: new THREE.Color(1, 1, 1), sea: new THREE.Color(1, 1, 1), fog: 1, sun: 1, flash: 0, storm: 0 };   // the sea you are in tints sky, water and fog (set from the game)
export function createAtmos({ scene, SK, key, hemi, front, SEA, bloom, renderer, stars, mats, grounds, camera }) {
  const st = { p: .5, day: 0 };            // new game: dusk of the first spring day
  const cur = {}; NUM.forEach(k => cur[k] = 0); COL.forEach(k => cur[k] = new THREE.Color());
  const tmp = new THREE.Color(), L = new THREE.Vector3(), sunDir = new THREE.Vector3();
  const leafMats = ['leafA', 'leafB', 'leafC', 'leafHi'];
  const leafEm = leafMats.map(k => mats[k].emissive.clone());
  const wx = st.wx = { i: 0, force: -1, cov: .2, rain: 0, fog: 1, sun: 1, gloom: 0 };
  const fall = particles(260, (i, t, o) => {
    const F = st.fall; if (!F || i >= F.amt * 260) { o.a = 0; return; }
    const ph = h2(i, 5, 2), cyc = 9 / F.speed, u = ((t / cyc + ph) % 1), cp = camera.position;
    o.x = cp.x + (h2(i, 1, 7) - .5) * 44 + Math.sin(t * .8 + i) * F.sway; o.z = cp.z + (h2(i, 2, 8) - .5) * 44 + Math.cos(t * .6 + i * 1.7) * F.sway * .6; o.y = 12 * (1 - u) + .1;
    o.a = ss(0, .08, u) * ss(1, .9, u) * .85 * ss(3, 6, Math.hypot(o.x - cp.x, o.y - cp.y, o.z - cp.z)); o.s = F.size * 1.8; o.r = F.col.r; o.g = F.col.g; o.b = F.col.b;   // none right in front of the lens (they read as big squares)
  }, { blend: THREE.NormalBlending, soft: 0 });
  fall.renderOrder = 8; scene.add(fall);
  const drops = rain(900, [-26, -1, -26, 26, 20, 26], { speed: 26, len: 1.1, opacity: .3, seed: 13 }); drops.renderOrder = 8; drops.visible = false; scene.add(drops);

  const grey = (c, g) => { if (g > 0) { const l = c.r * .3 + c.g * .59 + c.b * .11; c.r += (l - c.r) * g; c.g += (l - c.g) * g; c.b += (l - c.b) * g; } return c; };

  // snow: up-facing ground turns white in winter (colour multiplication alone can't whiten dark rock)
  const hook = m => { if (m.userData.snow) return; const u = m.userData.snow = { value: 0 };
    m.onBeforeCompile = sh => { sh.uniforms.uSnow = u;
      sh.vertexShader = 'varying float vUp;\n' + sh.vertexShader.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n vUp = normalize(mat3(modelMatrix) * objectNormal).y;');
      sh.fragmentShader = 'varying float vUp; uniform float uSnow;\n' + sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.9, .94, 1.), uSnow * smoothstep(.25, .6, vUp));'); }; };
  const tint = m => { hook(m); m.userData.snow.value = st.se.snow; m.color.copy(st.se.ground); m.emissive.set(1, 1, 1).lerp(st.se.ground, .4); };   // snow must not glow at night: the emissive tint stays gentle
  function update(dt, force) {
    st.p += dt / DAY_SEC; if (st.p >= 1) { st.p -= 1; st.day++; }
    const phase = st.p * 4, i0 = Math.floor(phase) % 4, i1 = (i0 + 1) % 4, k = ss(0, 1, phase - Math.floor(phase)), a = A[i0], b = A[i1];
    NUM.forEach(n => cur[n] = a[n] + (b[n] - a[n]) * k); COL.forEach(n => cur[n].lerpColors(a[n], b[n], k));
    // season: hold for most of its length, blend into the next over the last fifth
    const sf = (st.day % (SEASON_DAYS * 4) + st.p) / SEASON_DAYS, si = Math.floor(sf) % 4, S0 = S[si], S1 = S[(si + 1) % 4], sk = ss(.8, 1, sf - Math.floor(sf));
    const se = st.se = mixSeason(S0, S1, sk); st.si = si; st.fall = se.fall;
    // weather: the target for this stretch of time, eased in over ~20 s
    const seg = Math.floor(((st.day + st.p) * DAY_SEC) / WX_SEC), wi = wx.force >= 0 ? wx.force : st.day === 0 && st.p < .75 ? 0 : pickWx(seg, si), W0 = WX[wi], we = force ? 1 : Math.min(1, dt / 20);
    if (wi !== wx.i) wx.i = wi;
    for (const k of ['cov', 'rain', 'fog', 'sun', 'gloom']) wx[k] += (W0[k] - wx[k]) * we;
    wx.cov = Math.max(wx.cov, ZN.storm * .95); wx.gloom = Math.max(wx.gloom, ZN.storm * .7);
    const wet = Math.max(wx.rain, ZN.storm), snowy = se.snow;
    st.fall = se.fall.amt > 0 ? { ...se.fall, amt: snowy > .5 ? Math.min(1, .25 + wet * .75) : se.fall.amt * (1 - wet * .7), speed: se.fall.speed * (snowy > .5 ? 1 + wet * .6 : 1) } : se.fall;
    st.rain = wet * (1 - snowy);
    const g = Math.min(1, se.grey + wx.gloom * .45);
    const sky = c => grey(c.multiply(se.sky).multiply(ZN.sky), g);
    // sun / moon: one body on one path, sun for the first half of the day, moon for the second (it fades out as it sets)
    const q = (st.p % .5) * 2, sunUp = st.p < .5;
    sunDir.set(.5 - 1.4 * q, .2 + .8 * Math.sin(Math.PI * q), -1).normalize();
    const set = 1 - ss(.9, 1, q);
    const gl = 1 - wx.gloom * .32; SK.u.t.value = performance.now() / 1000; SK.u.cov.value = wx.cov; SK.u.gloom.value = wx.gloom; SK.u.haze.value = cur.haze * (1 - wx.gloom * .6); SK.u.disc.value = sunUp ? 1 : 0;
    SK.u.cLit.value.copy(sky(cur.cl.clone()).multiplyScalar(gl)); SK.u.cDark.value.copy(sky(cur.cd.clone()).multiplyScalar(.85 + .15 * gl));
    SK.u.top.value.copy(sky(cur.top.clone())); SK.u.mid.value.copy(sky(cur.mid.clone())); SK.u.hor.value.copy(sky(cur.hor.clone())); if (wx.gloom > 0) { SK.u.top.value.lerp(SK.u.hor.value.clone().multiplyScalar(.8), wx.gloom * .5).multiplyScalar(gl); SK.u.mid.value.lerp(SK.u.hor.value, wx.gloom * .4).multiplyScalar(gl); SK.u.hor.value.multiplyScalar(.9 + .1 * gl); }
    SK.u.moonDir.value.copy(sunDir); SK.u.moonCol.value.copy(cur.moonCol); SK.u.moonI.value = cur.moonI * set * (sunUp ? 1 - .75 * se.grey : 1) * (1 - Math.min(.8, (se.fog - 1) * .4));
    scene.fog.color.copy(sky(cur.fog.clone())).multiplyScalar(.88 + .12 * gl); scene.fog.density = cur.fogD * se.fog * ZN.fog * wx.fog; SK.u.fogC.value.copy(scene.fog.color);
    key.color.copy(cur.key).multiply(se.key); key.intensity = cur.keyI * (sunUp ? se.sun : 1) * ZN.sun * wx.sun + ZN.flash * 1.5;
    key.userData.dir = L.copy(sunDir); key.userData.set = set;
    hemi.color.copy(sky(cur.hs.clone())); hemi.groundColor.copy(cur.hg); hemi.intensity = cur.hI * (1 - (1 - ZN.sun) * .35) * (1 - (1 - wx.sun) * .3) + ZN.flash * 2.2;
    front.color.copy(cur.fr); front.intensity = cur.frI;
    SEA.u.deep.value.copy(grey(cur.deep.clone().multiply(se.sea).multiply(ZN.sea), g)).multiplyScalar(gl); SEA.u.shallow.value.copy(grey(cur.shal.clone().multiply(se.sea).multiply(ZN.sea), g)).multiplyScalar(gl); SEA.u.crest.value.copy(grey(cur.crest.clone().multiply(se.sea).multiply(ZN.sea), g)); SEA.u.foamCol.value.copy(cur.foam);
    renderer.toneMappingExposure = cur.exp; bloom.strength = cur.bloom; stars.material.uniforms.k.value = cur.stars * (1 - Math.min(1, wx.cov * 1.05));
    if (SEA.u.skyHor) { SEA.u.skyHor.value.copy(SK.u.hor.value); SEA.u.skyMid.value.copy(SK.u.mid.value); SEA.u.sunCol.value.copy(cur.moonCol); SEA.u.sunI.value = SK.u.moonI.value * (1 - wx.cov * .85) * (sunUp ? 1 : .55) / (1 + (wx.fog - 1) * .8); SEA.u.rain.value = st.rain; SEA.u.gloom.value = wx.gloom; }
    drops.visible = st.rain > .02; drops.material.opacity = .32 * st.rain; drops.material.color.copy(scene.fog.color).lerp(new THREE.Color(1, 1, 1), .45);
    // islands: leaves, grass, snow
    leafMats.forEach((n, i) => { const m = mats[n]; m.color.copy(se.leaf[i]); m.emissive.copy(leafEm[i]).multiplyScalar(1 - .4 * Math.min(1, cur.keyI / 1.5)); });
    mats.tuft.color.copy(se.tuft); mats.frond.color.copy(se.frond);
    for (const m of grounds) tint(m);
    fall.visible = se.fall.amt > .01;
    if (!force) { const tn = performance.now() / 1000; fall.userData.update(tn); if (drops.visible) { drops.position.set(camera.position.x, 0, camera.position.z); drops.userData.update(tn, [-4 - 8 * ZN.storm, 0]); } }
  }
  // an island built later has to pick up the season too
  const adopt = m => { hook(m); if (st.se) tint(m); };
  return {
    st, update, adopt, fall, zone: ZN,
    label: () => SEASONS[st.si] + ' · ' + timeName(st.p) + ' · ' + WX[wx.i].name,
    weatherLabel: () => (st.se && st.se.snow > .5 && WX[wx.i].rain ? '눈' : WX[wx.i].name), weatherIdx: () => wx.i,
    setWeather(i) { wx.force = i; update(0, true); },
    seasonLabel: () => SEASONS[st.si], timeLabel: () => timeName(st.p),
    nextTime() { const i = TIME_JUMP.findIndex(x => x > st.p + .02); const to = i < 0 ? TIME_JUMP[0] : TIME_JUMP[i]; if (to <= st.p) st.day++; st.p = to; update(0, true); },
    nextSeason() { const s = Math.floor((st.day % (SEASON_DAYS * 4)) / SEASON_DAYS); st.day = (st.day - st.day % (SEASON_DAYS * 4)) + ((s + 1) % 4) * SEASON_DAYS; update(0, true); },
  };
}
