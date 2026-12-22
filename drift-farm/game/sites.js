// 바깥 장소 25곳: 해역마다 바깥 고리에 3곳, 세계 가장자리에 4곳. 시드마다 같은 규칙으로 놓이고,
// 처음 닿으면 지도에 이름이 남고(발견), 한 번 해결하면 일회성 보상, 그 뒤로는 주기적으로 다시 얻는다(재방문).
// world.js가 placeSites로 자리를 정하고, isle.js가 섬(또는 바다 위 장소)을 짓고 dressSite/seaSite로 꾸미며,
// game.js가 createSites로 행동 버튼·위험·지도·거래 화면을 붙인다.
import * as THREE from 'three';
import { PX, ramp, hex, h2, fbm, texOf, woodPlanks, rock, glow, radialTex } from './px.js';
import { mat, mesh } from './kit.js';
import { weathered, wmat, photoMat } from './pbr.js';
// 실사 생물(주인공·생물 스레드의 critters.js). 아직 올라가지 않은 판에서도 장소가 서도록 없으면 예전 모양을 쓴다
const CR = await import('./critters.js').catch(() => null);
// 사람: 주인공과 같은 실사 인체(castaway.js)에 옷 색·두건·머리색만 바꿔 입힌다. 없으면 예전 덩어리 모형
const CA = await import('./castaway.js').catch(() => null), HB = CA ? await fetch(new URL('hero.json', import.meta.url)).then(r => r.json()).then(d => d.bones.map(b => b[0])).catch(() => null) : null;

// —— 장소 목록 —— k: 해역(등대 번호 0~6), edge: 가장자리 방위. type: 섬 지형('sea' = 땅 없이 바다 위). R: 섬 반지름
// kind: gather(재료) · wreck(난파선) · challenge(도전) · move(이동·특수) · market(시장·이야기)
export const SITES = [
  { id: 'market0', k: 0, name: '난파 마을 시장', role: '거래·이야기', kind: 'market', type: 'sea', deck: true, R: 24, desc: '배 조각을 이어 붙인 떠 있는 마을', risk: '없음 · 해적도 건드리지 않는 중립 지대' },
  { id: 'whale', k: 0, name: '고래 길목', role: '정보', kind: 'gather', type: 'sea', R: 30, desc: '고래가 지나다니는 넓은 해류 길목', risk: '고래를 해치면 평판이 떨어져요' },
  { id: 'wreck0', k: 0, name: '첫 난파선', role: '보급·이야기', kind: 'wreck', type: 'atoll', R: 15, Hk: .7, clear: [[0, 0, 9]], desc: '새벽호와 함께 떠나온 보급선 잔해', risk: '꺼지는 갑판' },
  { id: 'dock1', k: 1, name: '곳간단 선착장', role: '도전·거래', kind: 'challenge', type: 'rocky', R: 19, Hk: .7, desc: '곳간단 해적의 식량 창고', risk: '무기나 통행증이 필요해요 · 들키면 추격' },
  { id: 'green1', k: 1, name: '쌍둥이 온실섬', role: '보급', kind: 'gather', type: 'meadow', R: 18, Hk: .55, clear: [[0, 0, 10]], desc: '유리 온실 두 동이 선 섬', risk: '감시선 순찰을 피해야 해요' },
  { id: 'ranch1', k: 1, name: '바다 목장', role: '보급·이야기', kind: 'gather', type: 'sea', R: 18, desc: '목동이 지키는 떠 있는 사육장', risk: '곳간단에 세금을 내는 목동의 사연' },
  { id: 'herb2', k: 2, name: '약초 군락 섬', role: '보급', kind: 'gather', type: 'forest', R: 19, Hk: .6, desc: '약초가 가득한 섬 · 독초가 섞여 있어요', risk: '독초를 가려내야 해요' },
  { id: 'plague2', k: 2, name: '버려진 방역선', role: '도전·이야기', kind: 'wreck', type: 'atoll', R: 15, Hk: .7, clear: [[0, 0, 10]], desc: '독가스가 남은 난파선', risk: '마스크 없이 오래 있으면 체력이 줄어요' },
  { id: 'jelly2', k: 2, name: '해파리 번식지', role: '도전·보급', kind: 'gather', type: 'sea', R: 30, desc: '독해파리 무리가 모인 얕은 바다', risk: '닿으면 중독 · 낮에만 무리가 흩어져요' },
  { id: 'scrap3', k: 3, name: '폐선 고철 시장', role: '거래·이야기', kind: 'market', type: 'atoll', R: 14, Hk: .35, clear: [[0, 0, 8]], desc: '폐선 위에 선 시장', risk: '설계도는 재료와 평판이 있어야 풀려요' },
  { id: 'ruin3', k: 3, name: '부서진 등대 잔해', role: '도전·정보', kind: 'challenge', type: 'rocky', R: 15, Hk: .6, clear: [[0, 0, 8]], desc: '무너진 옛 등대 · 톱니 장치 퍼즐', risk: '퍼즐을 못 풀면 조각이 다시 흩어져요' },
  { id: 'helm3', k: 3, name: '조타실 난파선', role: '도전·보급', kind: 'wreck', type: 'atoll', R: 13, Hk: .35, clear: [[0, 0, 12]], desc: '암초 사이에 걸린 큰 난파선', risk: '물이 빠질 때(아침·저녁)만 들어갈 수 있어요' },
  { id: 'rodtower4', k: 4, name: '피뢰탑 섬', role: '보급·도전', kind: 'challenge', type: 'rocky', R: 16, Hk: .6, clear: [[0, 0, 7]], desc: '번개를 모아 두는 높은 탑', risk: '탑 밖에서는 번개에 맞을 수 있어요' },
  { id: 'falls4', k: 4, name: '구름 위 폭포', role: '보급·정보', kind: 'gather', type: 'rocky', R: 16, Hk: .8, desc: '바닷물이 하늘로 올라가는 폭포', risk: '폭포 아래는 번개 구름 한가운데' },
  { id: 'tree4', k: 4, name: '벼락 맞은 거목', role: '도전', kind: 'challenge', type: 'meadow', R: 17, Hk: .5, clear: [[0, 0, 7]], desc: '번개를 맞고도 선 거목 · 속에 불씨', risk: '번개 주기를 맞춰 다가가야 해요' },
  { id: 'smug5', k: 5, name: '해적 밀수 기지', role: '거래·도전', kind: 'market', type: 'rocky', R: 18, Hk: 1.1, desc: '흑조단의 비밀 시장', risk: '입장료를 내야 해요 · 해적 편에 서면 평판이 떨어져요' },
  { id: 'patrol5', k: 5, name: '침몰한 순찰선', role: '보급·정보', kind: 'wreck', type: 'atoll', R: 12, Hk: .6, clear: [[0, 0, 9]], desc: '나침반 장치가 남은 순찰선', risk: '해적 잔당이 숨어 있어요' },
  { id: 'ghost5', k: 5, name: '유령 함선', role: '도전·이야기', kind: 'challenge', type: 'sea', R: 26, desc: '밤에만 나타나는 해적선', risk: '가까이 가면 방향이 뒤집혀요 · 등불이 있어야 올라요' },
  { id: 'vent6', k: 6, name: '심해 열수구', role: '보급', kind: 'gather', type: 'sea', R: 26, desc: '뜨거운 물이 솟는 바다 밑 구멍 위', risk: '뜨거운 물줄기가 선체를 상하게 해요' },
  { id: 'city6', k: 6, name: '침몰 도시 입구', role: '정보·이야기', kind: 'move', type: 'rocky', R: 16, Hk: .45, clear: [[0, 0, 11]], desc: '옛 도시가 가라앉은 입구', risk: '잠드는 가스가 짙어요 · 마스크가 필요해요' },
  { id: 'bone6', k: 6, name: '거대 고래 뼈', role: '보급·쉼터', kind: 'gather', type: 'atoll', R: 22, Hk: .6, clear: [[0, 0, 13]], desc: '거대한 고래 뼈가 섬이 된 곳', risk: '뼈 틈에서 가끔 가스가 새요' },
  { id: 'hermit', edge: 0, name: '은둔자의 섬', role: '정보·이야기', kind: 'market', type: 'forest', R: 14, Hk: .7, clear: [[0, 0, 7]], desc: '말수 적은 노인 한 명이 사는 섬', risk: '위험 없음' },
  { id: 'meteor', edge: 1, name: '별똥 낙하지', role: '보급·도전', kind: 'challenge', type: 'rocky', R: 22, Hk: .55, clear: [[0, 0, 12]], crater: true, desc: '운석이 떨어지는 크레이터 섬', risk: '낙하 직후는 뜨겁고 파편이 튀어요' },
  { id: 'vortex', edge: 2, name: '거대 소용돌이', role: '이동', kind: 'move', type: 'sea', R: 48, desc: '반대편 가장자리로 이어지는 소용돌이', risk: '튼튼한 배(쇠 덧판) · 선체 피해 · 하루 한 번' },
  { id: 'mirage', edge: 3, name: '신기루 섬', role: '이야기', kind: 'move', type: 'meadow', R: 16, Hk: .6, clear: [[0, 0, 8]], ghost: true, desc: '가까이 가면 사라지는 섬', risk: '새벽에만 실체가 나타나요' },
];
// 지금 지어진 장소(묶음 단위로 늘려 간다)
export const READY = new Set(SITES.map(s => s.id));

// —— 배치: 해역마다 등대 방위를 중심으로 바깥 고리(2450~3150m)에 3곳, 가장자리(3080m) 동서남북에 4곳 ——
export function placeSites(W, rnd, zoneIdx, CH) {
  const key = (a, b) => a + ':' + b; W.sites = []; W.sm = new Map();
  const slPts = [...W.sl].map(k => { const [a, b] = k.split(':').map(Number); return { x: (a + .5) * CH, z: (b + .5) * CH }; });
  const ok = (x, z, gap) => { const a = Math.floor(x / CH), b = Math.floor(z / CH);
    for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) { const kk = key(a + u, b + v); if (W.lm.has(kk) || W.sl.has(kk)) return false; }
    if (Math.hypot(x, z) < 450 || slPts.some(p => Math.hypot(p.x - x, p.z - z) < 230) || W.sites.some(s => Math.hypot(s.x - x, s.z - z) < gap)) return false;
    return !W.lh.some(L => Math.hypot(L.x - x, L.z - z) < 600); };
  const put = (S, x, z) => { const a = Math.floor(x / CH), b = Math.floor(z / CH), s = { ...S, x: (a + .5) * CH, z: (b + .5) * CH, cx: a, cz: b };
    W.sites.push(s); if (READY.has(S.id)) { W.sm.set(key(a, b), s); for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) if (u || v) W.near.add(key(a + u, b + v)); } };
  const EDGE = [0, Math.PI / 2, Math.PI, -Math.PI / 2];
  for (const S of SITES) { let done = false;
    for (let t = 0; t < 900 && !done; t++) { const relax = t > 600 ? .6 : 1; let phi, rr;
      if (S.edge != null) { phi = EDGE[S.edge] + (rnd() - .5) * .5 + (S.edge === 0 ? (rnd() < .5 ? -.22 : .22) : 0); rr = 3060 + rnd() * 50; }
      else { const L = W.lh[S.k], n = SITES.filter(q => q.k === S.k).indexOf(S); phi = L.phi + (n - 1) * .26 + (rnd() - .5) * .2; rr = 2480 + rnd() * 640; }
      const x = W.C.x + Math.sin(phi) * rr, z = W.C.z + Math.cos(phi) * rr;
      if (S.edge == null && zoneIdx(x, z) !== S.k) continue;
      if (!ok(x, z, 330 * relax)) continue; put(S, x, z); done = true; }
    if (!done) { const L = S.edge != null ? null : W.lh[S.k], phi = L ? L.phi : EDGE[S.edge]; put(S, W.C.x + Math.sin(phi) * 2900, W.C.z + Math.cos(phi) * 2900); } }
}
// 지형 손질: 크레이터(가운데가 꺼진 사발과 솟은 테두리)
export function siteHeight(I, lx, lz, h) {
  const S = I.site; if (!S.crater) return h; const d = Math.hypot(lx, lz) / I.R;
  if (d < .62) { const u = d / .62; return Math.min(h, .45 + 2.2 * u * u) + .35 * Math.exp(-((d - .58) ** 2) / .004); }
  return h + 1.6 * Math.exp(-((d - .62) ** 2) / .02);
}

// —— 재질·질감(도트 질감 + 명암) ——
let MT = null;
function mats() {
  if (MT) return MT;
  const sail = (s, cols, holes) => { const P = new PX(32, 32), R = ramp(cols, .3);
    P.fill((x, y) => { const n = fbm(x * .2, y * .2, s, 3); if (holes && fbm(x * .15 + 9, y * .15, s + 4, 3) > .66 + (y / 32) * .1) return null; let v = .5 + (n - .5) * .5 - (x % 8 === 0 ? .12 : 0) - (y > 26 ? (y - 26) * .06 : 0); if (fbm(x * .3, y * .5, s + 7, 2) > .7) v -= .25; return R(v, x, y); }); return P.done(); };
  const ccl = c => new THREE.Color(c);
  const holes = (seed, cols, h) => { const t = texOf(sail(seed, cols, h)); t.magFilter = t.minFilter = THREE.LinearFilter; return t; };
  MT = {   // 사진 질감 재질(pbr.js). 녹물·물때는 weathered/wmat가, 비·물가 젖음·눈은 look.js가 얹는다
    hull: weathered('hullWood'),
    hullDark: wmat('planks_dark', { a: [.045, .038, .03], stain: 'planks_grey', sa: [.025, .023, .02], cov: .55, grain: 'x' }),
    hullWhite: wmat('planks_paint', { a: [.36, .34, .3], stain: 'planks_grey', sa: [.06, .055, .05], cov: .6, streak: .6, grain: 'x' }),
    deck: photoMat('planks', { a: [.13, .09, .06], grain: 'x' }),
    fouled: wmat('rock_wet', { a: [.035, .045, .028], stain: 'rock_mossy', sa: [.03, .045, .02], cov: .4, foul: 1.4, salt: .8 }),
    steel: weathered('steel'), steelW: weathered('steelW'), iron: weathered('iron'), brass: weathered('brass'),
    rope: photoMat('burlap', { a: [.22, .17, .1], m: .4 }),
    sail: photoMat('linen', { a: [.33, .3, .24], m: .6, both: true, alphaMap: holes(61, ['#fff', '#fff', '#fff', '#fff'], true), alphaTest: .5 }),
    sailBlack: photoMat('linen', { a: [.025, .024, .026], m: .6, both: true, alphaMap: holes(62, ['#fff', '#fff', '#fff', '#fff'], true), alphaTest: .5 }),
    canvas: photoMat('burlap', { a: [.2, .17, .11], m: .8, both: true }),
    bone: wmat('p_marble', { a: [.5, .45, .36], stain: 'rock_wet', sa: [.12, .1, .07], cov: .58, streak: .5, moss: .4 }),
    rock: photoMat('seaside', { a: [.075, .07, .064] }),
    darkRock: photoMat('rock_dark', { a: [.03, .028, .027] }),
    glass: new THREE.MeshPhysicalMaterial({ color: '#7f9890', transparent: true, opacity: .3, roughness: .06, metalness: 0, clearcoat: 1, depthWrite: false, side: THREE.DoubleSide }),
    frame: weathered('steel'),
    soil: photoMat('dirt', { a: [.06, .045, .03] }),
    leaf: new THREE.MeshStandardMaterial({ color: new THREE.Color().setRGB(.05, .11, .035, THREE.LinearSRGBColorSpace), roughness: .75 }),
    leafD: new THREE.MeshStandardMaterial({ color: new THREE.Color().setRGB(.03, .07, .025, THREE.LinearSRGBColorSpace), roughness: .75 }),
    red: weathered('red'),
    yellow: weathered('drum'),
    drum: wmat('p_verd', { a: [.04, .07, .03], stain: 'p_iron', sa: [.1, .045, .02], metal: [.1, .05], cov: .5 }),
    lampOn: new THREE.MeshBasicMaterial({ color: '#ffd38a' }),
    dark: photoMat('rock_dark', { a: [.012, .011, .011] }),
    cloth: photoMat('burlap', { a: [.13, .08, .055], m: .4 }),
    ccl,
  };
  return MT;
}
// 물들인 천: 거친 아마포 사진에 색을 입힌다. 색은 바래고(채도·밝기를 낮춤) 양면
const CLOTH = new Map();
function cloth(c, both = true) { const k = c + both; if (CLOTH.has(k)) return CLOTH.get(k); const col = new THREE.Color(c), hsl = {}; col.getHSL(hsl); col.setHSL(hsl.h, hsl.s * .72, hsl.l * .86);
  const m = photoMat('linen', { a: [col.r * .85, col.g * .85, col.b * .85], m: .5, both }); CLOTH.set(k, m); return m; }
// —— 기하 도우미 ——
const sh = m => { m.castShadow = m.receiveShadow = true; return m; };
const add = (g, geo, m, x = 0, y = 0, z = 0, ry = 0, o = {}) => { const me = o.uv === false ? new THREE.Mesh(geo, m) : mesh(geo, m); me.castShadow = o.cast ?? true; me.receiveShadow = true; me.position.set(x, y, z); me.rotation.y = ry; if (o.rx) me.rotation.x = o.rx; if (o.rz) me.rotation.z = o.rz; g.add(me); return me; };
function rockGeo(r, seed, sy = .7) { const g = new THREE.IcosahedronGeometry(r, 2), p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const n = fbm(v.x * 1.3 / r + seed, v.z * 1.3 / r - seed, seed | 0, 4), k = .72 + n * .55 + (h2(i, seed | 0, 3) - .5) * .05; v.multiplyScalar(k); v.y *= sy; if (v.y < -r * .2) v.y = -r * .2 - (v.y + r * .2) * .2; p.setXYZ(i, v.x, v.y, v.z); }
  g.computeVertexNormals(); return g; }
// 선체: 길이 L, 폭 B, 깊이 D. u0~u1만 짓고(부서진 배), 잘린 쪽 위 가장자리는 들쭉날쭉. 위/아래(물때) 두 조각으로 나눠 재질을 다르게.
function hullGeo(o) {
  const { L, B, D, u0 = 0, u1 = 1, sheer = .35, nu = 30, nv = 12, seed = 1, jag = 0, cut = .45, part = 'up' } = o, pos = [], uv = [], idx = [];
  const wAt = u => { const s = u < .12 ? .7 + .3 * (u / .12) : u > .55 ? Math.pow(Math.cos((u - .55) / .45 * Math.PI / 2), .75) : 1; return B / 2 * s; };
  const vs = part === 'up' ? [0, cut] : [cut, 1];
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
    const jj = vs[0] + (vs[1] - vs[0]) * (j / nv), th = jj * Math.PI;
    let u = u0 + (u1 - u0) * i / nu; if (i === 0 && u0 > 0) u += (h2(j, seed, 3) - .5) * .05; if (i === nu && u1 < 1) u += (h2(j, seed, 4) - .5) * .05; u = Math.min(1, Math.max(0, u));
    const w = wAt(u), d = D * (.86 + .14 * Math.sin(Math.PI * u)); let yT = sheer * (2 * u - 1) ** 2 * (u > .5 ? 1.6 : 1);
    const brk = Math.max(u0 > 0 ? 1 - (u - u0) / .18 : 0, u1 < 1 ? 1 - (u1 - u) / .18 : 0); if (brk > 0) yT -= jag * brk * (.4 + h2(i, seed, 9) * .9);
    const c = Math.cos(th), s = Math.sin(th), x = Math.sign(c) * Math.pow(Math.abs(c), .62) * w * (.9 + .1 * s), y = yT - (yT + d) * (1 - Math.pow(1 - s, 2.2));
    pos.push((u - .5) * L, y, x); uv.push((u - .5) * L / 2.2, jj * (B + D) / 2.2); }
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * (nv + 1) + j, b = a + nv + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
function deckGeo(o) { const { L, B, u0 = 0, u1 = 1, sheer = .35, nu = 24, drop = .18 } = o, pos = [], uv = [], idx = [];
  const wAt = u => { const s = u < .12 ? .7 + .3 * (u / .12) : u > .55 ? Math.pow(Math.cos((u - .55) / .45 * Math.PI / 2), .75) : 1; return B / 2 * s * .92; };
  for (let i = 0; i <= nu; i++) { const u = u0 + (u1 - u0) * i / nu, w = wAt(u), y = sheer * (2 * u - 1) ** 2 * (u > .5 ? 1.6 : 1) - drop; for (const sg of [-1, 1]) { pos.push((u - .5) * L, y, sg * w); uv.push((u - .5) * L / 2, sg * w / 2); } }
  for (let i = 0; i < nu; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g; }
// 배 한 척(또는 조각): 선체 위·아래, 갑판, 드러난 늑골
function shipBody(o) { const M = mats(), g = new THREE.Group(), side = { side: THREE.DoubleSide };
  const up = new THREE.Mesh(hullGeo({ ...o, part: 'up' }), o.mUp || M.hull), lo = new THREE.Mesh(hullGeo({ ...o, part: 'lo' }), M.fouled);
  for (const m of [up, lo]) { m.material = m.material.clone(); Object.assign(m.material, side); sh(m); g.add(m); }
  if (o.deck !== false) { const dk = new THREE.Mesh(deckGeo(o), M.deck.clone()); dk.material.side = THREE.DoubleSide; sh(dk); g.add(dk); }
  if (o.ribs) for (const u of o.ribs) { const pts = []; for (let j = 0; j <= 10; j++) { const th = j / 10 * Math.PI, w = o.B / 2 * (u > .55 ? Math.pow(Math.cos((u - .55) / .45 * Math.PI / 2), .75) : 1), c = Math.cos(th), s = Math.sin(th);
      pts.push(new THREE.Vector3((u - .5) * o.L, (o.sheer ?? .35) * (2 * u - 1) ** 2 - (o.D + .1) * (1 - Math.pow(1 - s, 2.2)) + (j === 0 || j === 10 ? -h2(j, u * 99 | 0, 5) * .8 : 0), Math.sign(c) * Math.pow(Math.abs(c), .62) * w * .97)); }
    const t = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 20, .09, 5), M.hullDark); sh(t); g.add(t); }
  return g; }
function mast(g, x, y, z, h, o = {}) { const M = mats(), m = add(g, new THREE.CylinderGeometry(.09, .15, h, 8).translate(0, h / 2, 0), M.hullDark, x, y, z, 0, { uv: false }); m.rotation.set(o.rx || 0, 0, o.rz || 0);
  if (o.yard) { const yd = new THREE.Mesh(new THREE.CylinderGeometry(.05, .06, o.yard, 6).rotateZ(Math.PI / 2).rotateY(Math.PI / 2), M.hullDark); yd.position.y = h * .82; yd.castShadow = true; m.add(yd);
    if (o.sail) { const sg = new THREE.PlaneGeometry(o.yard * .92, h * .5, 8, 6), p = sg.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin((p.getY(i) / (h * .5) + .5) * Math.PI) * .35 + (h2(i, 3, 4) - .5) * .06); sg.computeVertexNormals();
      const s = new THREE.Mesh(sg, o.sailM || M.sail); s.rotation.y = Math.PI / 2; s.position.y = h * .82 - h * .26; s.castShadow = true; m.add(s); } }
  return m; }
function crateBox(g, x, y, z, s, r, M2) { const M = mats(); return add(g, new THREE.BoxGeometry(s, s * .8, s), M2 || M.hull, x, y + s * .4, z, r); }
function barrelM(g, x, y, z, r = .3, h = .8, M2, lay) { const M = mats(), b = new THREE.Group(), bd = new THREE.LatheGeometry([[r * .86, -h / 2], [r, -h * .2], [r, h * .2], [r * .86, h / 2]].map(([a, b]) => new THREE.Vector2(a, b)), 12);
  const m = new THREE.Mesh(bd, M2 || M.hullDark); sh(m); b.add(m); for (const yy of [-.32, .32]) { const ring = new THREE.Mesh(new THREE.TorusGeometry(r * .97, .02, 4, 16).rotateX(Math.PI / 2), M.iron); ring.position.y = yy * h; b.add(ring); }
  b.position.set(x, y + (lay ? r : h / 2), z); if (lay) b.rotation.z = Math.PI / 2; b.rotation.y = lay || 0; g.add(b); return b; }
// 사람 자리표시(NPC 단계 전): 두건·외투·막대 — 어둠 속 실루엣이 읽히게 단순한 덩어리
function figure(o = {}) { if (CA && HB) try { return person(o); } catch (e) { console.warn('person', e); }
  const g = new THREE.Group(), cl = cloth(o.coat || '#4a3a2e', false), sk = new THREE.MeshStandardMaterial({ color: '#b07a58', roughness: .9 });
  const body = sh(new THREE.Mesh(new THREE.CylinderGeometry(.2, .32, 1.05, 8).translate(0, .62, 0), cl)); g.add(body);
  const head = sh(new THREE.Mesh(new THREE.SphereGeometry(.15, 10, 8), sk)); head.position.y = 1.32; g.add(head);
  const hat = sh(new THREE.Mesh(o.hat === 'hood' ? new THREE.SphereGeometry(.19, 10, 8, 0, 6.283, 0, 1.9) : new THREE.CylinderGeometry(.08, .3, .14, 12), new THREE.MeshStandardMaterial({ color: o.hatC || '#3a2c1e', roughness: 1 }))); hat.position.y = o.hat === 'hood' ? 1.33 : 1.45; g.add(hat);
  for (const s of [-1, 1]) { const arm = sh(new THREE.Mesh(new THREE.CylinderGeometry(.06, .07, .62, 6).translate(0, -.3, 0), cl)); arm.position.set(0, 1.1, s * .26); arm.rotation.x = s * .18; g.add(arm); }
  if (o.staff) { const st = sh(new THREE.Mesh(new THREE.CylinderGeometry(.025, .03, 1.8, 5), mats().hullDark)); st.position.set(.18, .9, .32); g.add(st); }
  g.userData.idle = (t, s) => { head.rotation.y = Math.sin(t * .5 + s) * .5; body.scale.y = 1 + Math.sin(t * 1.6 + s) * .012; };
  return g; }
// 실사 사람: 앞(+x)을 보게 돌려 세우고, 숨쉬기·둘러보기는 주인공의 서 있는 동작을 그대로 쓴다
let PN = 0;
function person(o = {}) {
  const n = PN++, h = (n * 0.618) % 1, c = CA.makeCastaway(), g = new THREE.Group(), P = c.parts;
  c.frame('idle0'); c.heading = Math.PI / 2; c.root.rotation.y = c.heading; g.add(c.root);
  // 옷: 긴소매 외투색, 바지는 외투보다 어둡고 덜 붉게
  const coat = new THREE.Color(o.coat || '#4a3a2e'), hsl = {}; coat.getHSL(hsl); const top = new THREE.Color().setHSL(hsl.h, hsl.s * .8, Math.min(.62, hsl.l * 1.35 + .06)), bot = new THREE.Color().setHSL((hsl.h + .55 * (n % 2)) % 1, .12, .16 + .1 * h);
  c.setOutfit({ top: { sleeve: 'long', color: '#' + top.getHexString() }, bottom: { length: n % 3 ? 'long' : 'short', color: '#' + bot.getHexString() } });
  // 재질은 사람마다 따로 만들어지므로(clone하면 옷 구역 셰이더가 빠진다) 색만 바꾼다. 사람마다 살빛·머리색이 다르다
  const skin = [[.78, .70, .64], [.66, .52, .42], [.5, .37, .28], [.86, .76, .68], [.42, .29, .21]][n % 5]; P.body.material.color.setRGB(...skin, THREE.LinearSRGBColorSpace);
  const old = /#[c-f][0-9a-f][c-f]/i.test(o.hatC || '') && o.hat === 'hood', hair = old ? [.55, .53, .5] : [[.22, .18, .16], [.05, .04, .035], [.32, .2, .1], [.12, .08, .06]][n % 4];
  P.hair.material.color.setRGB(...hair, THREE.LinearSRGBColorSpace);
  P.scarf.visible = false;      // 붉은 목수건은 주인공 표시
  const bones = P.body.skeleton.bones, head = bones[HB.indexOf('head')];
  if (o.hat === 'hood') {
    P.hat.visible = P.band.visible = false;
    // 두건: 머리를 감싸고 얼굴 쪽이 열린 천. 어깨로 흘러내리는 자락까지
    const hm = cloth(o.hatC || '#3a2c1e', true), hood = new THREE.Mesh(new THREE.SphereGeometry(.128, 20, 14, Math.PI * .75, Math.PI * 1.5, 0, Math.PI * .66), hm);
    hood.geometry.scale(1, 1.08, 1.06).translate(0, .085, -.004); const cape = new THREE.Mesh(new THREE.CylinderGeometry(.125, .21, .24, 20, 1, true, Math.PI * .25, Math.PI * 1.5), hm); cape.position.set(0, -.07, -.03);
    for (const m of [hood, cape]) { m.castShadow = true; m.receiveShadow = true; head.add(m); }
  } else { if (o.hatC) P.hat.material.color.set(o.hatC).lerp(new THREE.Color('#ffffff'), .35); P.band.visible = n % 2 === 0; }
  if (o.staff) { const st = sh(new THREE.Mesh(new THREE.CylinderGeometry(.022, .028, 1.8, 10), mats().hullDark)); st.position.set(-.3, .9, .12); c.root.add(st); }
  let t0 = null; c.update(.016, c.heading, 0); for (let i = 0; i < 30; i++) c.update(.05, c.heading, i * .05);
  g.userData.idle = (t, s) => { const dt = t0 === null ? .016 : t - t0; t0 = t; if (dt > 0 && dt < 1) c.update(dt, c.heading, t + s * 1.7); };
  g.userData.person = c; return g; }
// 둥둥 떠 있는 것: 파도에 맞춰 위아래·기울기
const bob = (o, t, s, a = .08) => { o.position.y = (o.userData.y0 ?? (o.userData.y0 = o.position.y)) + Math.sin(t * 1.1 + s) * a; o.rotation.x = Math.sin(t * .9 + s * 2) * a * .35; o.rotation.z = Math.cos(t * .8 + s) * a * .35; };
// 흐린 연기·김 입자(카드 몇 장) — 가스, 김, 물보라에 함께 쓴다
function puffs(n, col, o = {}) { const g = new THREE.Group(), tx = radialTex('puff', [[0, 'rgba(255,255,255,.9)'], [.4, 'rgba(255,255,255,.35)'], [1, 'rgba(255,255,255,0)']]), arr = [];
  for (let i = 0; i < n; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx, color: col, transparent: true, depthWrite: false, opacity: 0, fog: true, blending: o.add ? THREE.AdditiveBlending : THREE.NormalBlending })); s.userData.k = h2(i, n, 7); g.add(s); arr.push(s); }
  g.userData.tick = (t, spread, rise, size, life, op = .5) => { for (const s of arr) { const k = s.userData.k, u = ((t / life) + k) % 1, a = k * 40;
      s.position.set(Math.cos(a) * spread * (.3 + u * .7) + (o.drift || 0) * u, u * rise, Math.sin(a) * spread * (.3 + u * .7)); const sz = size * (.4 + u); s.scale.set(sz, sz, 1); s.material.opacity = op * Math.sin(Math.PI * u); } };
  return g; }
// 반짝임: 뒤질 수 있는 곳 표시(작은 금빛)
function glint(g, x, y, z) { const s = glow('#ffd890', 1.1, .9); s.position.set(x, y, z); s.renderOrder = 4; g.add(s); return s; }

// ——————————————————— 장소별 모델 ———————————————————
// 섬 위 장소: isle.js가 지형·초목을 지은 뒤 부른다. H(x,z)=지면 높이(섬 좌표), spots = 행동 자리(섬 좌표)
const BUILD = {};
BUILD.wreck0 = (I, g, H) => {   // 첫 난파선: 두 동강 나 모래톱에 얹힌 보급선, 쏟아진 상자, 쓰러진 돛대
  const M = mats(), a = .4, root = new THREE.Group(); root.rotation.y = a; g.add(root);
  const fore = shipBody({ L: 14, B: 4, D: 2.1, u0: .46, u1: 1, seed: 3, jag: 1.1, ribs: [.5, .55], mUp: M.hullWhite }); fore.position.set(1.6, H(1.6, 0) + 1.25, 0); fore.rotation.set(.12, 0, -.06); root.add(fore);
  const aft = shipBody({ L: 14, B: 4, D: 2.1, u0: 0, u1: .4, seed: 4, jag: 1.3, ribs: [.36, .3], mUp: M.hullWhite }); aft.position.set(-2.9, H(-2.6, 0) + 1.05, .6); aft.rotation.set(-.32, .25, .05); root.add(aft);
  mast(root, -1.2, H(-1.2, 2) + .2, 3.4, 7, { rz: 1.42, rx: .1, yard: 3 });
  const sl = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 3.2, 6, 6), M.sail); sl.position.set(1.4, H(1.4, 3.6) + .15, 3.6); sl.rotation.set(-Math.PI / 2 + .1, 0, .7); sh(sl); root.add(sl);
  for (let i = 0; i < 6; i++) { const x = -1 + h2(i, 1, 7) * 6, z = -3.2 - h2(i, 2, 7) * 2.6; crateBox(root, x, H(x, z) - .1, z, .55 + h2(i, 3, 7) * .3, h2(i, 4, 7) * 3); }
  barrelM(root, 3.2, H(3.2, -3) - .05, -3, .3, .8, null, .6); barrelM(root, -3.8, H(-3.8, -2.2) - .05, -2.2, .3, .8);
  const coil = new THREE.Mesh(new THREE.TorusGeometry(.32, .07, 6, 14).rotateX(Math.PI / 2), M.rope); coil.position.set(-.4, H(-.4, -4.4) + .07, -4.4); sh(coil); root.add(coil);
  const spots = [[-3.3, 0, '선미 창고'], [2.2, -1.4, '앞 갑판 선실'], [.2, -3.8, '쏟아진 짐']].map(([x, z, n]) => { const c = Math.cos(a), s = Math.sin(a), wx = x * c + z * s, wz = -x * s + z * c; glint(g, wx, H(wx, wz) + 1, wz); return { x: wx, z: wz, n }; });
  return { spots, solids: [{ x: 1.4, z: -.6, r: 2 }, { x: -2.3, z: 1.5, r: 1.8 }] };
};
BUILD.green1 = (I, g, H) => {   // 쌍둥이 온실: 철골·유리 박공 온실 두 동, 깨진 유리, 안쪽 화단
  const M = mats(), spots = [];
  for (const [ox, oz, ry] of [[-3.4, 0, .15], [3.6, .6, .15]]) { const w = 3.4, l = 6, h = 2.1, rh = 1.2, y0 = Math.max(H(ox - 1, oz - 2), H(ox + 1, oz + 2), H(ox, oz)) - .05, gr = new THREE.Group(); gr.position.set(ox, y0, oz); gr.rotation.y = ry; g.add(gr);
    add(gr, new THREE.BoxGeometry(w + .3, .35, l + .3), M.rock, 0, .05, 0, 0);
    const bar = (x0, y0, z0, x1, y1, z1, r = .035) => { const a = new THREE.Vector3(x0, y0, z0), b = new THREE.Vector3(x1, y1, z1), m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, a.distanceTo(b), 5), M.frame); m.position.copy(a).add(b).multiplyScalar(.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()); m.castShadow = true; gr.add(m); };
    for (let i = 0; i <= 6; i++) { const z = -l / 2 + i * l / 6; bar(-w / 2, .2, z, -w / 2, h, z); bar(w / 2, .2, z, w / 2, h, z); bar(-w / 2, h, z, 0, h + rh, z); bar(w / 2, h, z, 0, h + rh, z); }
    for (const x of [-w / 2, w / 2]) for (const y of [.2, h]) bar(x, y, -l / 2, x, y, l / 2); bar(0, h + rh, -l / 2, 0, h + rh, l / 2, .05);
    const pane = (geo, x, y, z, rx, rz, ryy) => { const m = new THREE.Mesh(geo, M.glass); m.position.set(x, y, z); m.rotation.set(rx, ryy, rz); m.renderOrder = 2; gr.add(m); };
    const sl = Math.hypot(w / 2, rh), ang = Math.atan2(rh, w / 2);
    for (let i = 0; i < 6; i++) { const z = -l / 2 + (i + .5) * l / 6, br = h2(i, ox * 10 | 0, 5) < .2;
      if (!br) { pane(new THREE.PlaneGeometry(l / 6 - .04, h - .22), -w / 2, (h + .2) / 2, z, 0, 0, Math.PI / 2); pane(new THREE.PlaneGeometry(l / 6 - .04, h - .22), w / 2, (h + .2) / 2, z, 0, 0, Math.PI / 2); }
      if (h2(i, ox * 10 | 0, 6) > .15) for (const sg of [-1, 1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(sl, l / 6 - .04), M.glass); p.position.set(sg * w / 4, h + rh / 2, z); p.rotation.order = 'ZXY'; p.rotation.set(-Math.PI / 2, 0, -sg * ang); p.renderOrder = 2; gr.add(p); } }
    for (const x of [-.9, .9]) { add(gr, new THREE.BoxGeometry(.9, .3, l - 1), M.hullDark, x, .35, 0, 0); add(gr, new THREE.BoxGeometry(.8, .06, l - 1.1), M.soil, x, .5, 0, 0, { uv: false });
      for (let k = 0; k < 9; k++) { const z = -l / 2 + .8 + k * (l - 1.6) / 8, sc = .25 + h2(k, x * 9 | 0, 3) * .2; const b = new THREE.Mesh(new THREE.IcosahedronGeometry(sc, 1), k % 3 ? M.leaf : M.leafD); b.position.set(x + (h2(k, 2, 3) - .5) * .3, .55 + sc * .6, z); b.scale.y = .7; sh(b); gr.add(b); } }
    const c = Math.cos(ry), s = Math.sin(ry); spots.push({ x: ox + (l / 2 + .6) * s, z: oz + (l / 2 + .6) * c, n: '온실 문' }); }
  // 감시선 망루(작은 나무 탑)
  const tx = -8, tz = -7, ty = H(tx, tz); for (const [u, v] of [[-.6, -.6], [.6, -.6], [-.6, .6], [.6, .6]]) add(g, new THREE.CylinderGeometry(.07, .09, 4, 5), M.hullDark, tx + u, ty + 2, tz + v, 0, { uv: false });
  add(g, new THREE.BoxGeometry(1.8, .12, 1.8), M.deck, tx, ty + 4, tz); add(g, new THREE.ConeGeometry(1.4, .9, 4), M.hullDark, tx, ty + 5.2, tz, Math.PI / 4);
  return { spots, solids: [{ x: -3.4, z: 0, r: 2.6 }, { x: 3.6, z: .6, r: 2.6 }, { x: tx, z: tz, r: 1 }] };
};
BUILD.herb2 = (I, g, H, gather) => {   // 약초 군락: 꽃대(디기탈리스 닮은 이삭), 넓은 잎 덤불, 붉은 잎맥 독초가 섞여 있다
  const M = mats(), cols = ['#c86aa8', '#e8d070', '#f0f0ff', '#8a6ad8', '#e87a4a'], spots = [];
  const herbMesh = (poison, s) => { const gr = new THREE.Group(), lm = new THREE.MeshStandardMaterial({ color: poison ? '#5a3a2a' : '#4a8a3e', roughness: .9, emissive: poison ? '#1a0606' : '#0a1808' });
    for (let k = 0; k < 5; k++) { const lf = new THREE.Mesh(new THREE.SphereGeometry(.16, 6, 4).scale(1, .25, .55), lm); const a = k / 5 * 6.283 + s; lf.position.set(Math.cos(a) * .14, .06, Math.sin(a) * .14); lf.rotation.y = -a; lf.rotation.z = .3; lf.castShadow = true; gr.add(lf); }
    if (poison) for (let k = 0; k < 5; k++) { const v = new THREE.Mesh(new THREE.BoxGeometry(.2, .01, .012), new THREE.MeshBasicMaterial({ color: '#c02020' })); const a = k / 5 * 6.283 + s; v.position.set(Math.cos(a) * .14, .1, Math.sin(a) * .14); v.rotation.y = -a; gr.add(v); }
    const st = new THREE.Mesh(new THREE.CylinderGeometry(.012, .016, .45, 4).translate(0, .22, 0), lm); gr.add(st);
    for (let k = 0; k < 6; k++) { const b = new THREE.Mesh(new THREE.SphereGeometry(.035, 5, 4), new THREE.MeshStandardMaterial({ color: cols[(s * 10 | 0) % 5], roughness: .7, emissive: cols[(s * 10 | 0) % 5], emissiveIntensity: .15 })); b.position.set(Math.sin(k * 2.4) * .03, .25 + k * .045, Math.cos(k * 2.4) * .03); gr.add(b); }
    return gr; };
  for (let i = 0; i < 70; i++) { const a = h2(i, 5, 9) * 6.283, d = Math.sqrt(h2(i, 6, 9)) * I.R * .82, x = Math.cos(a) * d, z = Math.sin(a) * d, h = H(x, z); if (h < .5) continue;
    const sc = .7 + h2(i, 7, 9) * 1.2, poison = h2(i, 8, 9) < .3, m = herbMesh(poison, h2(i, 9, 9) * 6); m.scale.setScalar(sc); m.position.set(x, h - .02, z); g.add(m); }
  for (let i = 0; i < 9; i++) { const a = h2(i, 15, 9) * 6.283, d = (.3 + h2(i, 16, 9) * .5) * I.R, x = Math.cos(a) * d, z = Math.sin(a) * d, h = H(x, z); if (h < .5) continue; const m = herbMesh(false, i * .7); m.scale.setScalar(1.4); gather.push({ kind: 'herb', x, z, y: h, mesh: m }); }
  // 약초꾼의 낡은 건조대와 표지판(퍼즐 자리)
  const px = I.R * .25, pz = -I.R * .2, py = H(px, pz); for (const s of [-1, 1]) add(g, new THREE.CylinderGeometry(.05, .06, 1.8, 5), M.hullDark, px + s * 1.1, py + .9, pz, 0, { uv: false });
  add(g, new THREE.CylinderGeometry(.03, .03, 2.4, 5).rotateZ(Math.PI / 2), M.hullDark, px, py + 1.7, pz, 0, { uv: false });
  for (let k = 0; k < 6; k++) { const bn = new THREE.Mesh(new THREE.ConeGeometry(.12, .5, 6).rotateX(Math.PI), k % 2 ? M.leafD : new THREE.MeshStandardMaterial({ color: '#6a5a2a', roughness: 1 })); bn.position.set(px - .9 + k * .36, py + 1.4, pz); bn.castShadow = true; g.add(bn); }
  spots.push({ x: px, z: pz + .9, n: '약초 건조대' }); glint(g, px, py + 1.2, pz + .4);
  return { spots, solids: [{ x: px, z: pz, r: 1.2 }] };
};
BUILD.plague2 = (I, g, H) => {   // 버려진 방역선: 흰 선체에 바랜 붉은 십자, 노란 검역기, 새는 약품 드럼, 초록 가스
  const M = mats(), root = new THREE.Group(), a = -.6; root.rotation.y = a; g.add(root);
  const b = shipBody({ L: 13, B: 3.8, D: 2.1, seed: 9, mUp: M.hullWhite, ribs: [] }); b.position.set(0, H(0, 0) + 1.1, 0); b.rotation.set(.04, 0, .2); root.add(b);
  const cab = new THREE.Group(); cab.position.set(-2, .2, 0); b.add(cab); add(cab, new THREE.BoxGeometry(3.4, 1.8, 2.6), M.hullWhite, 0, .9, 0); add(cab, new THREE.BoxGeometry(3.7, .14, 2.9), M.hullDark, 0, 1.86, 0);
  for (const z of [-1.31, 1.31]) { const cr = new THREE.Group(); cr.position.set(.2, 1, z); cab.add(cr); for (const [w, h] of [[.9, .28], [.28, .9]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ color: '#9a3a32', roughness: 1, transparent: true, opacity: .8 })); m.position.z = z > 0 ? .01 : -.01; m.rotation.y = z > 0 ? 0 : Math.PI; cr.add(m); } }
  for (const x of [-1.2, -.2, .8]) for (const z of [-1.32, 1.32]) { const w = new THREE.Mesh(new THREE.CircleGeometry(.16, 10), M.dark); w.position.set(x, 1.35, z); w.rotation.y = z > 0 ? 0 : Math.PI; cab.add(w); }
  const fm = mast(b, 2.5, .1, 0, 5.5); const flag = new THREE.Mesh(new THREE.PlaneGeometry(1, .7, 4, 2), M.yellow); flag.material = M.yellow.clone(); flag.material.side = THREE.DoubleSide; flag.position.set(.5, 5, 0); fm.add(flag);
  for (let i = 0; i < 7; i++) { const x = -1 + h2(i, 3, 3) * 7, z = 3 + h2(i, 4, 3) * 2.5; barrelM(root, x, H(x, z) - .05, z, .3, .85, M.drum, i % 3 === 0 ? h2(i, 5, 3) * 3 : 0); }
  const gas = puffs(16, '#9ad070'); gas.position.set(1, H(1, 3.6), 3.6); root.add(gas);
  const gas2 = puffs(10, '#a8d880'); gas2.position.set(-2, H(0, 0) + 2.4, 0); root.add(gas2);
  const ca = Math.cos(a), sa = Math.sin(a), sx = .5 * ca + 2.2 * sa, sz = -.5 * sa + 2.2 * ca; glint(g, sx, H(sx, sz) + 1.4, sz);
  return { spots: [{ x: sx, z: sz, n: '선실 입구' }], solids: [{ x: 0, z: 0, r: 2.4 }, { x: -3 * ca, z: 3 * sa, r: 2 }], tick: t => { gas.userData.tick(t, 2.2, 3, 3.2, 7, .32); gas2.userData.tick(t, 1.6, 4, 2.6, 9, .25); flag.rotation.y = Math.sin(t * 2.3) * .3; } };
};
BUILD.helm3 = (I, g, H) => {   // 조타실 난파선: 암초 사이에 걸린 큰 배, 높은 조타실과 타륜. 물이 빠지면(아침·저녁) 갑판이 드러난다
  const M = mats(), root = new THREE.Group(), a = .9; root.rotation.y = a; g.add(root);
  const b = shipBody({ L: 17, B: 4.8, D: 2.8, u0: 0, u1: .86, seed: 12, jag: 1.4, ribs: [.8, .76], mUp: M.hullDark }); b.position.set(0, 1.5, 0); b.rotation.set(-.05, 0, .14); root.add(b);
  const ph = new THREE.Group(); ph.position.set(-4.5, .3, 0); b.add(ph); add(ph, new THREE.BoxGeometry(3, 2.2, 3.4), M.hull, 0, 1.1, 0); add(ph, new THREE.BoxGeometry(3.4, .18, 3.8), M.hullDark, 0, 2.3, 0);
  for (const z of [-1.71, 1.71]) for (const x of [-.8, .4]) { const w = new THREE.Mesh(new THREE.PlaneGeometry(.8, .6), M.dark); w.position.set(x, 1.5, z); w.rotation.y = z > 0 ? 0 : Math.PI; ph.add(w); }
  { const w = new THREE.Mesh(new THREE.PlaneGeometry(2.4, .7), M.dark); w.position.set(1.51, 1.5, 0); w.rotation.y = Math.PI / 2; ph.add(w); }
  const wheel = new THREE.Group(); wheel.position.set(1.8, 1.25, 0); wheel.rotation.y = Math.PI / 2; ph.add(wheel);
  wheel.add(sh(new THREE.Mesh(new THREE.TorusGeometry(.5, .05, 6, 18), M.hullDark))); for (let k = 0; k < 8; k++) { const sp = new THREE.Mesh(new THREE.CylinderGeometry(.025, .025, 1.3, 4), M.hullDark); sp.rotation.z = k / 8 * Math.PI; wheel.add(sp); }
  wheel.add(new THREE.Mesh(new THREE.CylinderGeometry(.1, .1, .2, 8).rotateX(Math.PI / 2), M.brass));
  mast(b, 1, .2, 0, 9, { rz: .25, yard: 4.5, sail: true });
  for (const [x, z, r] of [[5, 3.5, 2.2], [6.5, -2.8, 2.6], [-6, 3.6, 1.8], [-2, -4.2, 2]]) { const rk = new THREE.Mesh(rockGeo(r, x + z, .9), M.rock); rk.position.set(x, -.4, z); sh(rk); root.add(rk); }
  const ca = Math.cos(a), sa = Math.sin(a), sx = -4.5 * ca, sz = 4.5 * sa; const gl = glint(g, sx, 4.2, sz);
  return { spots: [{ x: sx + 1.6 * sa, z: sz + 1.6 * ca, n: '조타실', wade: true }], solids: [{ x: 0, z: 0, r: 2.6 }, { x: 4 * ca, z: -4 * sa, r: 2.4 }, { x: -4 * ca, z: 4 * sa, r: 2.4 }],
    tick: (t, dt, R) => { const lo = R.lowTide(); root.position.y += ((lo ? .4 : -1.1) - root.position.y) * Math.min(1, dt * .4); gl.visible = lo; } };
};
BUILD.falls4 = (I, g, H) => {   // 구름 위 폭포: 바닷물이 기둥이 되어 하늘의 구름으로 빨려 올라간다
  const M = mats(), cx = I.R * 1.2, cz = 0, hgt = 70;
  const col = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 4.2, hgt, 32, 24, true).translate(0, hgt / 2, 0), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { t: { value: 0 } }, vertexShader: 'varying vec2 vUv; varying float vY; uniform float t; void main(){ vUv=uv; vec3 p=position; float w=sin(p.y*.15+t*1.3)*.5+sin(p.y*.4-t*2.)*.18; p.xz*=1.+.12*sin(uv.x*25.+p.y*.3-t*3.)+w*.08; vY=p.y; gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }',
    fragmentShader: `varying vec2 vUv; varying float vY; uniform float t; float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);} float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
      void main(){ vec2 q=vec2(vUv.x*18.,vUv.y*10.-t*1.6); float s=n(q)*.6+n(q*2.3+3.)*.4, streak=smoothstep(.45,.9,n(vec2(vUv.x*60.,vUv.y*3.-t*2.4)));
        vec3 c=mix(vec3(.18,.32,.42),vec3(.72,.86,.92),s*.7+streak*.5); float a=(.38+s*.3+streak*.3)*smoothstep(0.,.04,vUv.y)*(1.-smoothstep(.82,1.,vUv.y)); gl_FragColor=vec4(c,a); }` }));
  col.position.set(cx, -1, cz); col.renderOrder = 3; g.add(col);
  const cloud = new THREE.Group(); cloud.position.set(cx, hgt - 4, cz); g.add(cloud);
  const cm = new THREE.MeshStandardMaterial({ color: '#4a5468', roughness: 1, emissive: '#10141c', transparent: true, opacity: .92, flatShading: true });
  for (let i = 0; i < 22; i++) { const r = 5 + h2(i, 2, 5) * 8, a = h2(i, 3, 5) * 6.283, d = h2(i, 4, 5) * 14; const c = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), cm); c.position.set(Math.cos(a) * d, (h2(i, 5, 5) - .3) * 6, Math.sin(a) * d); c.scale.y = .55; cloud.add(c); }
  const mist = puffs(18, '#c8dce8'); mist.position.set(cx, 0, cz); g.add(mist);
  const ring = new THREE.Mesh(new THREE.RingGeometry(3.2, 9, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#d8ecf4', transparent: true, opacity: .25, depthWrite: false })); ring.position.set(cx, .08, cz); g.add(ring);
  for (const [x, z, r] of [[cx - 5, 3, 1.6], [cx - 4, -4, 1.2], [cx + 4, 4, 1.4]]) { const rk = new THREE.Mesh(rockGeo(r, x, .9), M.darkRock); rk.position.set(x, -.2, z); sh(rk); g.add(rk); }
  return { spots: [{ x: I.R * .85, z: 0, n: '폭포 앞 물가', sea: { x: cx, z: cz, r: 16 } }], solids: [], tick: t => { col.material.uniforms.t.value = t; mist.userData.tick(t, 5, 7, 6, 4, .4); ring.material.opacity = .2 + .08 * Math.sin(t * 2); cloud.rotation.y = t * .03; } };
};
BUILD.patrol5 = (I, g, H) => {   // 침몰한 순찰선: 쇠 선체가 모래톱에 반쯤 박혀 기울었고, 나침반함이 남은 조타 갑판
  const M = mats(), root = new THREE.Group(), a = 2.2; root.rotation.y = a; g.add(root);
  const b = shipBody({ L: 13, B: 3.6, D: 2.2, seed: 15, mUp: M.steel, sheer: .2 }); b.position.set(0, H(0, 0) + .3, 0); b.rotation.set(.05, 0, -.42); root.add(b);
  const cab = new THREE.Group(); cab.position.set(-1, .1, 0); b.add(cab); add(cab, new THREE.BoxGeometry(3, 1.7, 2.4), M.steel, 0, .85, 0); add(cab, new THREE.BoxGeometry(2, .9, 1.9), M.steel, -.2, 2.1, 0);
  for (const z of [-1.21, 1.21]) for (const x of [-.9, 0, .9]) { const w = new THREE.Mesh(new THREE.CircleGeometry(.17, 10), M.dark); w.position.set(x, 1.1, z); w.rotation.y = z > 0 ? 0 : Math.PI; cab.add(w); }
  const bin = new THREE.Group(); bin.position.set(.9, 2.6, 0); cab.add(bin); bin.add(sh(new THREE.Mesh(new THREE.CylinderGeometry(.18, .22, .7, 10).translate(0, .35, 0), M.brass)));
  const dome = new THREE.Mesh(new THREE.SphereGeometry(.22, 10, 6, 0, 6.283, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#a8c0c8', transparent: true, opacity: .5, roughness: .1 })); dome.position.y = .72; bin.add(dome);
  const ant = mast(b, -1.5, 2.6, 0, 4); ant.material = M.iron; const gun = add(b, new THREE.CylinderGeometry(.08, .1, 1.6, 8).rotateZ(Math.PI / 2), M.iron, 4.2, .6, 0, 0, { uv: false });
  for (let i = 0; i < 4; i++) { const x = 2 + h2(i, 3, 6) * 4, z = -3 - h2(i, 4, 6) * 2; crateBox(root, x, H(x, z) - .1, z, .5, h2(i, 5, 6) * 3); }
  const gl = glint(g, 0, H(0, 0) + 3, 0);
  return { spots: [{ x: -1.6 * Math.cos(a), z: 1.6 * Math.sin(a), n: '선실' }], solids: [{ x: 0, z: 0, r: 2.3 }, { x: 3.5 * Math.cos(a), z: -3.5 * Math.sin(a), r: 1.8 }, { x: -3.5 * Math.cos(a), z: 3.5 * Math.sin(a), r: 1.8 }], tick: t => { gl.material.opacity = .6 + .4 * Math.sin(t * 3); } };
};
BUILD.bone6 = (I, g, H) => {   // 거대 고래 뼈: 모래톱에서 솟은 갈비뼈 아치, 두개골, 등뼈 줄
  const M = mats(), root = new THREE.Group(), a = .3, spots = []; root.rotation.y = a; g.add(root);
  const sp = []; for (let i = 0; i <= 12; i++) { const u = i / 12; sp.push(new THREE.Vector3(-11 + u * 22, 2.6 + Math.sin(u * Math.PI) * 1.8 - (u > .85 ? (u - .85) * 8 : 0), Math.sin(u * 4) * .4)); }
  const spine = new THREE.CatmullRomCurve3(sp);
  for (let i = 0; i < 26; i++) { const u = i / 25, p = spine.getPoint(u), v = new THREE.Mesh(new THREE.CylinderGeometry(.42 - u * .2, .42 - u * .2, .5, 8).rotateZ(Math.PI / 2), M.bone); v.position.copy(p); v.position.y = Math.max(p.y * .45, H(p.x, p.z) + .15); sh(v); root.add(v);
    const sp2 = new THREE.Mesh(new THREE.ConeGeometry(.12, .8, 5), M.bone); sp2.position.set(p.x, v.position.y + .5, p.z); sh(sp2); root.add(sp2); }
  for (let i = 0; i < 9; i++) { const u = .2 + i * .065, p = spine.getPoint(u), h = 5.6 - Math.abs(i - 3.5) * .45, w = 3.6 - Math.abs(i - 3.5) * .2;
    for (const s of [-1, 1]) { if (h2(i, s + 2, 9) < .14) continue; const pts = []; for (let k = 0; k <= 8; k++) { const q = k / 8; pts.push(new THREE.Vector3(p.x + q * .6, h * Math.sin((1 - q * .92) * Math.PI / 2) + (1 - q) * .3, s * (Math.sin(q * Math.PI * .55) * w))); }
      const r = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 14, .3, 7), M.bone); r.position.y = H(p.x, s * w * .9) - .5; sh(r); root.add(r); } }
  const sk = new THREE.Group(); sk.position.set(10.5, H(10.5, 0) + .4, 0); sk.rotation.z = -.15; root.add(sk);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(1.8, 14, 10).scale(2.2, .65, 1), M.bone); sh(skull); sk.add(skull);
  for (const s of [-1, 1]) { const jaw = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(-1, -.6, s * 1.4), new THREE.Vector3(2, -.9, s * 1.1), new THREE.Vector3(5, -.7, s * .4)]), 10, .22, 6), M.bone); sh(jaw); sk.add(jaw);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(.4, 8, 6), M.dark); eye.position.set(-.8, .3, s * 1.4); sk.add(eye); }
  const gas = puffs(9, '#b8c890'); gas.position.set(-3, H(-3, 1.5), 1.5); root.add(gas);
  const ca = Math.cos(a), sa = Math.sin(a);
  spots.push({ x: 2 * ca, z: -2 * sa, n: '갈비뼈 아래' }); spots.push({ x: 9 * ca + 1.5 * sa, z: -9 * sa + 1.5 * ca, n: '두개골' }); glint(g, 9 * ca + 1.5 * sa, H(9 * ca, -9 * sa) + 1, -9 * sa + 1.5 * ca);
  return { spots, solids: [{ x: 10.5 * ca, z: -10.5 * sa, r: 3 }], tick: t => gas.userData.tick(t, 1.2, 3.5, 2.4, 8, (Math.sin(t * .23) > .55 ? .35 : 0)) };
};
// 바다 위 장소(땅 없음): 무리를 지은 물체가 물결을 탄다. fl: 땅이 솟아도 늘 물 위에 있도록 isle 들림을 상쇄하는 묶음
const SEA = {};
function whaleMesh(L) { if (CR) return CR.whaleMesh(L); const M = mats(), g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const prof = [[0, -.5], [.18, -.46], [.32, -.36], [.42, -.15], [.44, .05], [.4, .25], [.3, .42], [.16, .5], [.04, .54], [0, .55]].map(([r, y]) => new THREE.Vector2(r * L * .28, y * L));
  const geo = new THREE.LatheGeometry(prof, 18).rotateX(-Math.PI / 2); geo.scale(1, .78, 1);
  const col = [], p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), z = p.getZ(i), n = h2(i, 3, 9); const belly = y < -.05 * L ? .55 : 0; let c = .2 + belly; if (n > .97 && y > 0) c = .75; col.push(c * .9, c * .95, c * 1.05); }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.computeVertexNormals();
  const skin = new THREE.MeshStandardMaterial({ vertexColors: true, color: '#3a4450', roughness: .45, metalness: .05 }); const b = sh(new THREE.Mesh(geo, skin)); body.add(b);
  const tail = new THREE.Group(); tail.position.z = -L * .5; body.add(tail);
  const stock = sh(new THREE.Mesh(new THREE.CylinderGeometry(L * .03, L * .07, L * .25, 8).rotateX(Math.PI / 2).translate(0, 0, -L * .1), skin)); tail.add(stock);
  const fl = new THREE.Shape(); fl.moveTo(0, 0); fl.bezierCurveTo(L * .1, -L * .02, L * .22, -L * .08, L * .26, -L * .14); fl.bezierCurveTo(L * .15, -L * .1, L * .05, -L * .1, 0, -L * .04); fl.bezierCurveTo(-L * .05, -L * .1, -L * .15, -L * .1, -L * .26, -L * .14); fl.bezierCurveTo(-L * .22, -L * .08, -L * .1, -L * .02, 0, 0);
  const fluke = sh(new THREE.Mesh(new THREE.ExtrudeGeometry(fl, { depth: L * .012, bevelEnabled: false }).rotateX(Math.PI / 2).translate(0, 0, -L * .2), skin)); tail.add(fluke);
  for (const s of [-1, 1]) { const fin = sh(new THREE.Mesh(new THREE.SphereGeometry(L * .12, 8, 4).scale(1, .12, .3), skin)); fin.position.set(s * L * .12, -L * .07, L * .2); fin.rotation.set(0, s * -.5, s * -.4); body.add(fin); }
  g.userData.tail = tail; g.userData.body = body; return g; }
SEA.whale = (I, g) => {   // 고래 길목: 고래 세 마리가 큰 원을 그리며 떠올랐다 잠기고, 물을 뿜는다. 길목 가장자리엔 낮은 암초
  const M = mats(), fl = new THREE.Group(); g.add(fl); const W = [];
  for (let i = 0; i < 3; i++) { const w = whaleMesh(11 + i * 3); fl.add(w); const sp = puffs(10, '#e8f0f4'); fl.add(sp); W.push({ w, sp, ph: i * 2.1, r: 22 + i * 7, k: i }); }
  for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283 + .3, d = I.R + 8 + h2(i, 1, 5) * 10, r = 1 + h2(i, 2, 5) * 1.6; const rk = new THREE.Mesh(rockGeo(r, i * 3, .6), M.darkRock); rk.position.set(Math.cos(a) * d, -.35, Math.sin(a) * d); sh(rk); fl.add(rk); }
  return { fl, W, tick: (t, dt) => { for (const o of W) { const a = t * (.05 + o.k * .01) + o.ph, x = Math.cos(a) * o.r, z = Math.sin(a) * o.r, cyc = (t * .09 + o.ph * .3) % 1, up = Math.sin(cyc * Math.PI * 2);
      o.w.position.set(x, -1.6 + Math.max(-1.4, up * 1.9), z); o.w.rotation.y = -a; o.w.rotation.x = Math.cos(cyc * Math.PI * 2) * .18; o.w.userData.tail.rotation.x = Math.sin(t * 1.4 + o.ph) * .35;
      o.sp.position.set(x + Math.cos(-a + Math.PI / 2) * 3, .2, z + Math.sin(-a + Math.PI / 2) * 3); const blow = up > .7 ? 1 : 0; o.sp.userData.tick(t, .6, 6 * blow, 2.4 * blow, 1.6, .55 * blow); } } };
};
SEA.ranch1 = (I, g) => {   // 바다 목장: 부표 고리에 그물을 친 가두리 셋, 판자 다리, 오두막(닭장) 바지선, 목동 자리
  const M = mats(), fl = new THREE.Group(); g.add(fl); const bobs = [];
  for (const [x, z, r] of [[-7, -4, 4.2], [6, -5, 3.6], [0, 7, 4.6]]) { const pen = new THREE.Group(); pen.position.set(x, 0, z); fl.add(pen); bobs.push(pen);
    pen.add(sh(new THREE.Mesh(new THREE.TorusGeometry(r, .22, 8, 40).rotateX(Math.PI / 2), M.hullDark)));
    for (let k = 0; k < 14; k++) { const a = k / 14 * 6.283, fb = new THREE.Mesh(new THREE.SphereGeometry(.3, 8, 6), k % 2 ? M.red : M.yellow); fb.position.set(Math.cos(a) * r, .1, Math.sin(a) * r); sh(fb); pen.add(fb);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(.04, .04, 1, 4), M.hullDark); post.position.set(Math.cos(a) * r, .55, Math.sin(a) * r); pen.add(post); }
    const net = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 1, 28, 1, true).translate(0, .55, 0), photoMat('burlap', { a: [.03, .03, .025], m: .25, both: true, transparent: true, opacity: .45, depthWrite: false })); pen.add(net);
    for (let f = 0; f < 5; f++) { const fish = CR ? CR.fishMesh(.42 + h2(f, 7, 3) * .2) : new THREE.Mesh(new THREE.SphereGeometry(.18, 6, 4).scale(2, .6, .7), new THREE.MeshStandardMaterial({ color: '#8a9aa8', roughness: .4, metalness: .3 })); fish.userData.f = [f * 1.3, r * (.3 + h2(f, x | 0, 3) * .5)]; pen.add(fish); pen.userData.fish = (pen.userData.fish || []).concat(fish); } }
  const barge = new THREE.Group(); barge.position.set(-1, 0, -.5); fl.add(barge); bobs.push(barge);
  add(barge, new THREE.BoxGeometry(6, .5, 4), M.deck, 0, .05, 0); for (const s of [-1, 1]) add(barge, new THREE.CylinderGeometry(.45, .45, 6.2, 10).rotateZ(Math.PI / 2), M.drum, 0, -.25, s * 1.6, 0, { uv: false });
  add(barge, new THREE.BoxGeometry(2.6, 1.8, 2), M.hull, -1.2, 1.2, 0); const roof = add(barge, new THREE.BoxGeometry(3, .1, 2.6), M.canvas, -1.2, 2.25, 0); roof.rotation.z = .12;
  for (let k = 0; k < 4; k++) { const ck = new THREE.Group(); ck.position.set(1 + (k % 2) * .9, .32, -.8 + (k >> 1) * 1.2); barge.add(ck); if (CR) { const hen = CR.henModel(k % 2 === 1); hen.position.y = .12; hen.traverse(o => { if (o.isMesh) o.castShadow = true; }); ck.add(hen); ck.userData.hen = hen; } else { ck.add(sh(new THREE.Mesh(new THREE.SphereGeometry(.16, 8, 6).scale(1.2, 1, .9), new THREE.MeshStandardMaterial({ color: k % 2 ? '#e8dcc4' : '#8a5a32', roughness: 1 }))));
    const hd = new THREE.Mesh(new THREE.SphereGeometry(.08, 6, 5), ck.children[0].material); hd.position.set(.15, .14, 0); ck.add(hd); const cm = new THREE.Mesh(new THREE.BoxGeometry(.04, .06, .02), M.red); cm.position.set(.16, .23, 0); ck.add(cm); } ck.userData.ck = k; }
  const npc = figure({ coat: '#5a4a32', staff: true }); npc.position.set(1.5, .3, 1.2); npc.rotation.y = -1; barge.add(npc);
  for (const [a, b] of [[[-1, -.5], [-7, -4]], [[-1, -.5], [6, -5]], [[-1, -.5], [0, 7]]]) { const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz); const wk = new THREE.Group(); wk.position.set((a[0] + b[0]) / 2, .05, (a[1] + b[1]) / 2); wk.rotation.y = -Math.atan2(dz, dx); fl.add(wk);
    for (let s = -L / 2 + 2.5; s < L / 2 - 3; s += .5) { const pl = new THREE.Mesh(new THREE.BoxGeometry(.42, .06, 1), M.deck); pl.position.x = s; pl.rotation.x = (h2(s * 9 | 0, 1, 3) - .5) * .06; sh(pl); wk.add(pl); } }
  return { fl, tick: t => { bobs.forEach((o, i) => bob(o, t, i * 1.7, .06)); npc.userData.idle(t, 1); for (const pen of bobs) for (const f of pen.userData.fish || []) { const [ph, r] = f.userData.f, a = t * .6 + ph; f.position.set(Math.cos(a) * r, -.15 + Math.sin(t * 2 + ph) * .05, Math.sin(a) * r); f.rotation.y = -a - Math.PI / 2; }
    barge.children.forEach(c => { if (c.userData.ck != null) { c.rotation.y = Math.sin(t * .7 + c.userData.ck) * 1.5; const peck = Math.max(0, Math.sin(t * 3 + c.userData.ck * 2)); if (c.userData.hen) { const hd = c.userData.hen.userData.hd; if (hd) hd.rotation.z = -peck * .9; } else c.children[1].position.y = .14 - peck * .08; } }); } };
};
SEA.jelly2 = (I, g) => {   // 해파리 번식지: 반투명 갓과 늘어진 촉수가 맥박치듯 떠다닌다. 밤엔 푸르게 빛나며 촘촘히 모인다
  const fl = new THREE.Group(); g.add(fl); const J = [], N = 60;
  const bellM = new THREE.MeshStandardMaterial({ color: '#c8a0e8', transparent: true, opacity: .55, roughness: .2, emissive: '#6a3aa8', emissiveIntensity: .3, side: THREE.DoubleSide, depthWrite: false });
  const tenM = new THREE.LineBasicMaterial({ color: '#d8b8f0', transparent: true, opacity: .5 });
  for (let i = 0; i < N; i++) { const j = new THREE.Group(), s = .6 + h2(i, 1, 4) * .7, gw = glow('#9a7aff', s * 3.2, .6); gw.position.y = .2; j.add(gw); let bell;
    if (CR) { const jm = CR.jellyMesh(1); bell = jm.userData.bell; j.add(jm); } else { bell = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 8, 0, 6.283, 0, Math.PI * .55), bellM); bell.renderOrder = 3; j.add(bell);
    const tg = new THREE.BufferGeometry(), pts = []; for (let k = 0; k < 8; k++) { const a = k / 8 * 6.283; for (let q = 0; q < 6; q++) { pts.push(Math.cos(a) * s * .6, -q * s * .5, Math.sin(a) * s * .6, Math.cos(a) * s * .6, -(q + 1) * s * .5, Math.sin(a) * s * .6); } }
    tg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); j.add(new THREE.LineSegments(tg, tenM)); }
    const bs = CR ? 1 : s; if (CR) j.children[1].scale.setScalar(s); else bell.scale.set(s, s * .7, s);
    const a = h2(i, 2, 4) * 6.283, d = Math.sqrt(h2(i, 3, 4)) * I.R * .8; j.userData = { a, d, s, bs, ph: h2(i, 5, 4) * 6, bell, gw }; fl.add(j); J.push(j); }
  const glowS = { material: {} };
  return { fl, tick: (t, dt, R) => { const night = R.night(), k = night ? 1 : .35; bellM.emissiveIntensity = night ? 1.6 : .55; if (CR) { const jm = CR.jellyMats(), e = night ? 1.2 : 0; jm.bell.emissiveIntensity = e; jm.arm.emissiveIntensity = e * .6; jm.ten.emissiveIntensity = e * .5; } glowS.material.opacity = night ? .5 : 0;
    for (const j of J) { const u = j.userData, pul = Math.sin(t * 2.2 + u.ph), d = u.d * (night ? .7 : 1.25) + Math.sin(t * .1 + u.ph) * 3, a = u.a + t * .02;
      j.position.set(Math.cos(a) * d, -u.s * (.42 + (1 - k) * .3) + pul * .04, Math.sin(a) * d); u.gw.visible = night; u.gw.material.opacity = .5 + pul * .3; u.bell.scale.set(u.bs * (1 + pul * .12), u.bs * (CR ? 1 : .7) * (1 - pul * .15), u.bs * (1 + pul * .12)); } } };
};
SEA.vent6 = (I, g) => {   // 심해 열수구: 물 위로 솟은 검은 굴뚝(열수 침전물), 갈라진 틈의 붉은 빛, 끓어오르는 물거품과 김 기둥
  const M = mats(), fl = new THREE.Group(); g.add(fl); const V = [];
  const hot = new THREE.MeshStandardMaterial({ color: '#1a0e08', emissive: '#ff5a10', emissiveIntensity: 1.6, roughness: .8 });
  for (let i = 0; i < 5; i++) { const a = i / 5 * 6.283 + h2(i, 1, 3), d = 6 + h2(i, 2, 3) * 12, x = Math.cos(a) * d, z = Math.sin(a) * d, hgt = 2 + h2(i, 3, 3) * 4;
    const ch = new THREE.Mesh(new THREE.CylinderGeometry(.5, 1.6, hgt + 3, 9, 6), M.darkRock); const p = ch.geometry.attributes.position; for (let k = 0; k < p.count; k++) { const s = 1 + (h2(k, i, 5) - .5) * .35; p.setX(k, p.getX(k) * s); p.setZ(k, p.getZ(k) * s); } ch.geometry.computeVertexNormals();
    ch.position.set(x, hgt / 2 - 1.5, z); sh(ch); fl.add(ch);
    for (let c = 0; c < 4; c++) { const cr = new THREE.Mesh(new THREE.BoxGeometry(.06, .7 + h2(c, i, 2), .06), hot); const ca = c * 1.6 + i; cr.position.set(x + Math.cos(ca) * (1 - c * .15), .3 + c * .5, z + Math.sin(ca) * (1 - c * .15)); cr.rotation.z = .3 * (c % 2 ? 1 : -1); fl.add(cr); }
    const st = puffs(10, '#a8a29c'); st.position.set(x, hgt - 1.4, z); fl.add(st); const bub = puffs(8, '#e8f0f0'); bub.position.set(x + 2, 0, z - 1); fl.add(bub); V.push({ st, bub, i }); }
  const pool = new THREE.Mesh(new THREE.CircleGeometry(I.R * .9, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: radialTex('soft'), color: '#9aa070', transparent: true, opacity: .2, depthWrite: false })); pool.position.y = .05; fl.add(pool);
  const lt = new THREE.PointLight('#ff6a20', 8, 22, 1.6); lt.position.set(0, 2, 0); fl.add(lt);
  return { fl, tick: t => { for (const v of V) { v.st.userData.tick(t, 1.2, 12, 4.5, 5 + v.i * .4, .28); v.bub.userData.tick(t, 1.5, 1.2, 1.4, 1.1, .5); } lt.intensity = 7 + Math.sin(t * 7) * 1.5 + Math.sin(t * 13) * .8; pool.material.opacity = .14 + .05 * Math.sin(t * 1.7); } };
};
// —— 2·3묶음 도우미: 번개, 톱니바퀴, 줄무늬 탑 질감 ——
function boltFx(parent) {   // 구름에서 끝점까지 갈라지는 번개 한 줄기 + 섬광
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(60 * 3), 3));
  const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: '#e8f0ff', transparent: true, opacity: 0, fog: false })); line.frustumCulled = false; parent.add(line);
  const core = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: '#9ab8ff', transparent: true, opacity: 0, fog: false, blending: THREE.AdditiveBlending })); core.frustumCulled = false; core.scale.set(1.02, 1, 1.02); parent.add(core);
  const lt = new THREE.PointLight('#c8d8ff', 0, 90, 1.4); parent.add(lt); const hit = glow('#dfe8ff', 9, 1.2); hit.material.opacity = 0; parent.add(hit);
  let T = -9; const fire = (x, y, z, t) => { T = t; const P = geo.attributes.position; let px = x + (Math.random() - .5) * 30, pz = z + (Math.random() - .5) * 30;
    for (let i = 0; i < 60; i++) { const u = i / 59, yy = y + (1 - u) * 90; if (i === 59) { px = x; pz = z; } else { px += (Math.random() - .5) * 4.5 + (x - px) * .08; pz += (Math.random() - .5) * 4.5 + (z - pz) * .08; } P.setXYZ(i, px, yy, pz); }
    P.needsUpdate = true; lt.position.set(x, y + 6, z); hit.position.set(x, y + .5, z); };
  return { fire, tick: t => { const a = t - T, k = a < 0 ? 0 : a < .08 ? 1 : a < .14 ? .2 : a < .22 ? .9 : Math.max(0, 1 - (a - .22) * 4);
    line.material.opacity = k; core.material.opacity = k * .8; lt.intensity = k * 60; hit.material.opacity = k; }, get t() { return T; } };
}
function gearGeo(r, teeth, th, hole = .25) { const s = new THREE.Shape(), n = teeth * 4;
  for (let i = 0; i <= n; i++) { const a = i / n * 6.283, q = i % 4, rr = q === 1 || q === 2 ? r : r * .84; i ? s.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : s.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); }
  const hp = new THREE.Path(); hp.absarc(0, 0, r * hole, 0, 6.283, true); s.holes.push(hp);
  for (let k = 0; k < 5; k++) { const a = k / 5 * 6.283 + .3, w = new THREE.Path(); w.absarc(Math.cos(a) * r * .55, Math.sin(a) * r * .55, r * .14, 0, 6.283, true); s.holes.push(w); }
  return new THREE.ExtrudeGeometry(s, { depth: th, bevelEnabled: true, bevelSize: .02, bevelThickness: .02, bevelSegments: 1, curveSegments: 6 }).translate(0, 0, -th / 2); }
let STRIPE = null; const stripeM = () => STRIPE || (STRIPE = (() => { const P = new PX(32, 64), W = ramp(['#6a6660', '#94908a', '#bcb6ae', '#d8d2c8']), Rd = ramp(['#3a1014', '#5e1a1e', '#7e2a28']);
  P.fill((x, y) => { const red = Math.floor(y / 16) % 2 === 1, v = .55 + (fbm(x * .2, y * .2, 81, 3) - .5) * .4 - (y % 4 === 0 ? .12 : 0) - (fbm(x * .5, y * .06, 82, 2) > .62 ? .25 : 0); return red ? Rd(v, x, y) : W(v, x, y); });
  const m = new THREE.MeshStandardMaterial({ map: texOf(P.done()), roughness: .9 }); return m; })());
const charM = () => mats().char || (mats().char = new THREE.MeshStandardMaterial({ map: texOf((() => { const P = new PX(32, 32), R = ramp(['#050404', '#100c0a', '#1e1612', '#2e221a', '#3e3024']); P.fill((x, y) => R(.3 + fbm(x * .3, y * .08, 91, 4) * .6 - (x % 5 === 0 ? .15 : 0), x, y)); return P.done(); })()), roughness: 1 }));

BUILD.dock1 = (I, g, H) => {   // 곳간단 선착장: 말뚝 위 잔교, 함석지붕 창고, 쌓인 자루·통, 기중기, 붉은 깃발, 창 든 경비
  const M = mats(), a = .7, ca = Math.cos(a), sa = Math.sin(a), e = I.R * .78;
  const pier = new THREE.Group(); pier.rotation.y = -a; g.add(pier);
  let d0 = e - 4; while (d0 < I.R && H(d0 * ca, d0 * sa) > 1.2) d0 += .3;
  for (let d = d0 - .6; d < I.R + 12; d += .45) { const pl = new THREE.Mesh(new THREE.BoxGeometry(.4, .09, 2.6), M.deck); pl.position.set(d, 1.15, (h2(d * 9 | 0, 2, 3) - .5) * .08); pl.rotation.x = (h2(d * 9 | 0, 3, 3) - .5) * .05; sh(pl); pier.add(pl); }
  for (let d = e; d < I.R + 12; d += 2.2) for (const s of [-1.2, 1.2]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(.13, .15, 4, 6), M.hullDark); p.position.set(d, -.8, s); sh(p); pier.add(p); }
  for (let k = 0; k < 6; k++) { const d = I.R + 2 + k * 1.6; barrelM(pier, d, 1.15, k % 2 ? .7 : -.8, .28, .75); }
  const shed = (x, z, ry, w, l) => { const y0 = Math.max(H(x, z), H(x + 2, z + 2), H(x - 2, z - 2)) - .1, s = new THREE.Group(); s.position.set(x, y0, z); s.rotation.y = ry; g.add(s);
    add(s, new THREE.BoxGeometry(w, 2.4, l), M.hull, 0, 1.2, 0); for (const sg of [-1, 1]) { const r = add(s, new THREE.BoxGeometry(w * .56, .08, l + .4), M.steel, sg * w * .25, 2.75, 0); r.rotation.z = -sg * .38; }
    add(s, new THREE.BoxGeometry(.1, 1.8, 1.4), M.hullDark, w / 2 + .03, .9, 0); return s; };
  shed(-2, -3, .3, 4.4, 6); shed(3, 4, -.4, 3.6, 5);
  for (let k = 0; k < 14; k++) { const x = 1 + h2(k, 1, 5) * 4, z = -3 - h2(k, 2, 5) * 3, sk = new THREE.Mesh(new THREE.SphereGeometry(.38, 8, 6).scale(1, .62, .75), M.canvas); sk.position.set(x, H(x, z) + .22 + (k > 9 ? .45 : 0), z); sk.rotation.y = k; sh(sk); g.add(sk); }
  const cr = new THREE.Group(); cr.position.set(e * ca, H(e * ca, e * sa), e * sa); cr.rotation.y = -a; g.add(cr);
  for (const s of [-1, 1]) { const leg = add(cr, new THREE.CylinderGeometry(.1, .12, 6, 6), M.hullDark, 0, 2.9, s * .9, 0, { uv: false }); leg.rotation.x = s * .16; }
  const boom = add(cr, new THREE.CylinderGeometry(.08, .1, 6, 6), M.hullDark, 2.2, 5, 0, 0, { uv: false }); boom.rotation.z = -1.0;
  const hang = new THREE.Mesh(new THREE.SphereGeometry(.6, 8, 6).scale(1, .9, 1), M.canvas); hang.position.set(4.6, 3, 0); sh(hang); cr.add(hang);
  const fp = add(g, new THREE.CylinderGeometry(.05, .06, 7, 5), M.hullDark, -5, H(-5, 2) + 3.5, 2, 0, { uv: false }); const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1, 6, 3), cloth('#7a1616')); flag.position.set(.8, 3, 0); fp.add(flag);
  const guards = []; for (const [d, s] of [[e + 1, -1], [e + 6, 1]]) { const f = figure({ coat: '#3a2a20', hatC: '#5a1a14', staff: true }); f.position.set(d, 1.15, s * .6); f.rotation.y = Math.PI; pier.add(f); guards.push(f); }
  const tip = I.R + 11; return { spots: [{ x: tip * ca, z: tip * sa, n: '잔교 끝', sea: { x: tip * ca, z: tip * sa, r: 9 } }], solids: [{ x: -2, z: -3, r: 3.4 }, { x: 3, z: 4, r: 3 }],
    tick: t => { flag.rotation.y = Math.sin(t * 2.1) * .35; guards.forEach((f, i) => f.userData.idle(t, i * 2)); hang.rotation.y = Math.sin(t * .6) * .3; } };
};
BUILD.ruin3 = (I, g, H) => {   // 부서진 등대 잔해: 쓰러진 줄무늬 탑 토막들, 찌그러진 등롱, 돌 받침 위 청동 톱니 장치
  const M = mats(), SM = stripeM(), a = 1.1;
  const stub = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.45, 3.4, 20, 1, true), SM); stub.material.side = THREE.DoubleSide; stub.position.set(-4, H(-4, 0) + 1.5, 0); sh(stub); g.add(stub);
  for (let k = 0; k < 4; k++) { const len = 2.4 + h2(k, 1, 7) * 1.2, rr = 1.15 - k * .07, seg = new THREE.Mesh(new THREE.CylinderGeometry(rr, rr + .05, len, 20, 1, true), SM); const d = 1 + k * 3.1;
    seg.position.set(-4 + Math.cos(a) * d, H(-4 + Math.cos(a) * d, Math.sin(a) * d) + rr * .8, Math.sin(a) * d); seg.rotation.set(0, -a, Math.PI / 2 + (h2(k, 2, 7) - .5) * .3); seg.rotation.order = 'YZX'; sh(seg); g.add(seg); }
  const lc = new THREE.Group(), ld = 14; lc.position.set(-4 + Math.cos(a) * ld, H(-4 + Math.cos(a) * ld, Math.sin(a) * ld) + .6, Math.sin(a) * ld); lc.rotation.set(.5, a, 1.1); g.add(lc);
  for (let k = 0; k < 10; k++) { const b = new THREE.Mesh(new THREE.BoxGeometry(.05, 1.4 * (.6 + h2(k, 4, 3) * .4), .05), M.iron); const q = k / 10 * 6.283; b.position.set(Math.cos(q) * .9, 0, Math.sin(q) * .9); b.rotation.z = (h2(k, 5, 3) - .5) * .6; lc.add(b); }
  lc.add(sh(new THREE.Mesh(new THREE.SphereGeometry(1, 12, 6, 0, 6.283, 0, 1.3), new THREE.MeshStandardMaterial({ color: '#3a6a58', roughness: .6, metalness: .3, side: THREE.DoubleSide })))); lc.children[lc.children.length - 1].position.y = .6;
  for (let k = 0; k < 8; k++) { const x = 4 + h2(k, 6, 3) * 3, z = -2 + h2(k, 7, 3) * 4, sd = new THREE.Mesh(new THREE.TetrahedronGeometry(.12 + h2(k, 8, 3) * .1), new THREE.MeshStandardMaterial({ color: '#d8f0ff', roughness: .05, metalness: .2, transparent: true, opacity: .7 })); sd.position.set(x, H(x, z) + .05, z); sd.rotation.set(k, k * 2, 0); g.add(sd); }
  const px = 2.5, pz = 2.5, py = H(px, pz), base = new THREE.Group(); base.position.set(px, py, pz); base.rotation.y = -.4; g.add(base);
  add(base, new THREE.BoxGeometry(3.6, 1, 1.2), M.rock, 0, .4, 0); add(base, new THREE.BoxGeometry(3.8, .15, 1.4), M.rock, 0, .95, 0);
  const brass = M.brass, gears = []; for (const [x, r, n] of [[-1.05, .62, 12], [.08, .48, 9], [1.05, .62, 12]]) { const gr = new THREE.Mesh(gearGeo(r, n, .16), brass); gr.position.set(x, 1.05 + r, .2); sh(gr); base.add(gr); gears.push(gr);
    const ax = new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, .5, 8).rotateX(Math.PI / 2), M.iron); ax.position.copy(gr.position); base.add(ax);
    const mk = new THREE.Mesh(new THREE.BoxGeometry(.08, r * .5, .04), new THREE.MeshBasicMaterial({ color: '#ffe0a0' })); mk.position.y = r * .55; mk.position.z = .11; gr.add(mk); }
  base.userData.gears = gears;
  return { spots: [{ x: px + .5, z: pz + 1.2, n: '톱니 장치' }], solids: [{ x: -4, z: 0, r: 1.6 }, { x: px, z: pz, r: 1.9 }], gears,
    tick: (t, dt, R) => { const st = R.gearState && R.gearState(); gears.forEach((gr, i) => { const tg = st ? -st[i] * 6.283 / 6 : 0; gr.rotation.z += (tg - gr.rotation.z) * Math.min(1, dt * 6); }); } };
};
BUILD.rodtower4 = (I, g, H) => {   // 피뢰탑: 네 다리 철골탑(24m), 꼭대기 구리 구슬과 침, 아래 코일과 축전 오두막
  const M = mats(), y0 = H(0, 0), T = 24, tw = new THREE.Group(); tw.position.set(0, y0, 0); g.add(tw);
  const leg = u => 2.2 * (1 - u * .85), bar = (a, b, r = .06) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, a.distanceTo(b), 5), M.steel); m.position.copy(a).add(b).multiplyScalar(.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()); m.castShadow = true; tw.add(m); };
  const C = [[1, 1], [-1, 1], [-1, -1], [1, -1]], lv = 8; for (let k = 0; k < 4; k++) { const [sx, sz] = C[k], [nx, nz] = C[(k + 1) % 4];
    for (let i = 0; i < lv; i++) { const u0 = i / lv, u1 = (i + 1) / lv, p0 = new THREE.Vector3(sx * leg(u0), u0 * T, sz * leg(u0)), p1 = new THREE.Vector3(sx * leg(u1), u1 * T, sz * leg(u1)); bar(p0, p1, .11 - u0 * .05);
      const q0 = new THREE.Vector3(nx * leg(u0), u0 * T, nz * leg(u0)), q1 = new THREE.Vector3(nx * leg(u1), u1 * T, nz * leg(u1)); bar(p0, q1, .035); bar(q0, p1, .035); bar(p1, q1, .04); } }
  add(tw, new THREE.CylinderGeometry(.06, .08, 4, 6), M.brass, 0, T + 2, 0, 0, { uv: false }); const ball = add(tw, new THREE.SphereGeometry(.7, 16, 12), new THREE.MeshStandardMaterial({ color: '#7a4a2a', roughness: .35, metalness: .8, emissive: '#3060ff', emissiveIntensity: 0 }), 0, T + .5, 0, 0, { uv: false });
  for (let k = 0; k < 4; k++) { const [sx, sz] = C[k]; add(tw, new THREE.BoxGeometry(.9, .5, .9), M.rock, sx * 2.2, .1, sz * 2.2); }
  for (const [x, z] of [[3.2, -1], [3.2, 1]]) { for (let k = 0; k < 7; k++) add(tw, new THREE.TorusGeometry(.42, .07, 6, 16).rotateX(Math.PI / 2), M.brass, x, .3 + k * .16, z, 0, { uv: false }); add(tw, new THREE.CylinderGeometry(.18, .18, 1.4, 8), M.iron, x, .7, z, 0, { uv: false }); }
  const hut = new THREE.Group(); hut.position.set(5.5, H(5.5, 0) - y0, 0); tw.add(hut); add(hut, new THREE.BoxGeometry(2.4, 2, 2.2), M.steelW, 0, 1, 0); add(hut, new THREE.BoxGeometry(2.7, .12, 2.5), M.steel, 0, 2.05, 0);
  const cells = []; for (let k = 0; k < 4; k++) { const c = new THREE.Mesh(new THREE.BoxGeometry(.3, .5, .3), new THREE.MeshStandardMaterial({ color: '#2a3040', emissive: '#4a8aff', emissiveIntensity: .2 })); c.position.set(-1.25, .4 + (k >> 1) * .6, -.5 + (k & 1) * 1); hut.add(c); cells.push(c); }
  const cable = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(3.2, .9, 0), new THREE.Vector3(4.2, .3, 0), new THREE.Vector3(4.3, 1.5, 0)]), 8, .05, 4), M.dark); tw.add(cable);
  const B = boltFx(g); let next = 3;
  return { spots: [{ x: 4.1, z: 0, n: '축전 오두막' }], solids: [{ x: 0, z: 0, r: 2.6 }, { x: 5.5, z: 0, r: 1.5 }], bolt: B,
    tick: (t, dt, R) => { if (t > next) { next = t + 5 + Math.random() * 6; B.fire(0, y0 + T + 2, 0, t); R.boom && R.boom(.5); } B.tick(t); const k = Math.max(0, 1 - (t - B.t) * .5); ball.material.emissiveIntensity = k * 2.5; cells.forEach((c, i) => c.material.emissiveIntensity = .2 + k * 1.4 * (i % 2 ? 1 : .7)); } };
};
BUILD.tree4 = (I, g, H) => {   // 벼락 맞은 거목: 갈라진 검은 줄기, 속에 살아 있는 불씨, 부러진 가지, 재가 깔린 땅
  const M = mats(), y0 = H(0, 0), CM = charM(), tr = new THREE.Group(); tr.position.set(0, y0 - .3, 0); g.add(tr);
  for (const s of [-1, 1]) { const geo = new THREE.CylinderGeometry(.8, 1.7, 16, 14, 16, true), p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), n = 1 + (fbm(a * 2, y * .3, 93 + s, 3) - .5) * .5 + Math.max(0, -y - 5) * .06; let xx = x * n, zz = z * n;
      if (Math.sin(a) * s < -.15) { xx *= .25; zz *= .25; } p.setXYZ(i, xx + s * (.25 + Math.max(0, y) * .05), y, zz); }
    geo.computeVertexNormals(); const m = new THREE.Mesh(geo.translate(0, 8, 0), CM); m.material = CM; m.material.side = THREE.DoubleSide; m.rotation.z = -s * .08; sh(m); tr.add(m); }
  const ember = new THREE.MeshStandardMaterial({ color: '#2a0a02', emissive: '#ff6a18', emissiveIntensity: 1.2, roughness: 1 });
  const core = new THREE.Mesh(new THREE.CylinderGeometry(.3, .5, 7, 8).translate(0, 3.5, 0), ember); tr.add(core);
  const light = new THREE.PointLight('#ff7a2a', 6, 14, 1.6); light.position.set(0, 3, 0); tr.add(light);
  for (let k = 0; k < 6; k++) { const a = k / 6 * 6.283 + .4, y = 9 + k * 1.1, L = 3 + h2(k, 1, 4) * 3, br = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0, y, 0), new THREE.Vector3(Math.cos(a) * L * .5, y + 1.2, Math.sin(a) * L * .5), new THREE.Vector3(Math.cos(a) * L, y + .6 + h2(k, 2, 4) * 1.5, Math.sin(a) * L)]), 8, .22 - k * .02, 5), CM); sh(br); tr.add(br); }
  for (let k = 0; k < 3; k++) { const a = k * 2.3, d = 4 + k, x = Math.cos(a) * d, z = Math.sin(a) * d, lg = new THREE.Mesh(new THREE.CylinderGeometry(.25, .32, 3.5, 7).rotateZ(Math.PI / 2), CM); lg.position.set(x, H(x, z) + .2, z); lg.rotation.y = a; sh(lg); g.add(lg); }
  const ash = new THREE.Mesh(new THREE.CircleGeometry(7, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: radialTex('soft'), color: '#0a0806', transparent: true, opacity: .75, depthWrite: false })); ash.position.set(0, y0 + .05, 0); g.add(ash);
  const sparks = puffs(10, '#ffb060', { add: true }); sparks.position.set(0, y0 + 3, 0); g.add(sparks);
  const B = boltFx(g); let next = 6;
  return { spots: [{ x: 2.2, z: 0, n: '갈라진 틈' }], solids: [{ x: 0, z: 0, r: 2 }], bolt: B,
    tick: (t, dt, R) => { if (t > next) { next = t + 14; B.fire(0, y0 + 16, 0, t); R.treeStrike && R.treeStrike(t); R.boom && R.boom(.8); } B.tick(t); const k = Math.max(0, 1 - (t - B.t) / 5);
      ember.emissiveIntensity = .8 + k * 3 + Math.sin(t * 9) * .15; light.intensity = 4 + k * 22; sparks.userData.tick(t, .6, 4 + k * 6, .5, 1.4, .3 + k * .6); } };
};
BUILD.meteor = (I, g, H) => {   // 별똥 낙하지: 크레이터 한가운데 갈라진 운석, 둘레의 검은 유리질 바위, 떨어질 땐 하늘을 긋는 불덩이
  const M = mats(), y0 = H(0, 0);
  const hotM = photoMat('rock_dark', { a: [.04, .035, .033], rough: .7, emissive: '#ff5010', emissiveIntensity: .2 });
  const met = new THREE.Mesh(rockGeo(1.6, 7.7, .8), hotM); met.position.set(0, y0 + .5, 0); sh(met); g.add(met);
  for (let k = 0; k < 10; k++) { const a = k / 10 * 6.283 + h2(k, 1, 3), d = I.R * (.66 + h2(k, 2, 3) * .25), x = Math.cos(a) * d, z = Math.sin(a) * d, r = .5 + h2(k, 3, 3) * 1.2;
    const rk = new THREE.Mesh(rockGeo(r, k * 1.3, 1.1), photoMat('rock_dark', { a: [.03, .028, .032], rough: .35, metal: .3 })); rk.position.set(x, H(x, z) + r * .3, z); rk.rotation.set(a, k, 0); sh(rk); g.add(rk); }
  const smoke = puffs(14, '#3a3634'); smoke.position.set(0, y0 + 1, 0); g.add(smoke);
  const fire = glow('#ffb060', 14, 1.4); fire.visible = false; g.add(fire); const trailG = new THREE.BufferGeometry(); trailG.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
  const trail = new THREE.Line(trailG, new THREE.LineBasicMaterial({ color: '#ffd090', transparent: true, opacity: .9, fog: false })); trail.frustumCulled = false; trail.visible = false; g.add(trail);
  const lt = new THREE.PointLight('#ff8030', 0, 60, 1.4); lt.position.set(0, y0 + 3, 0); g.add(lt);
  return { spots: [{ x: 2.4, z: 0, n: '운석' }], solids: [{ x: 0, z: 0, r: 1.8 }],
    tick: (t, dt, R) => { const m = R.meteor ? R.meteor(t) : { fall: -1, heat: 0 }; if (m.fall >= 0 && m.fall < 1) { const u = m.fall, sx = 260, sy = 320, x = sx * (1 - u), y = y0 + sy * (1 - u), z = -sx * .4 * (1 - u);
        fire.visible = trail.visible = true; fire.position.set(x, y, z); const P = trailG.attributes.position; P.setXYZ(0, x, y, z); P.setXYZ(1, x + 60, y + 70, z - 24); P.needsUpdate = true; } else fire.visible = trail.visible = false;
      hotM.emissiveIntensity = .15 + m.heat * 3; lt.intensity = m.heat * 30; met.visible = m.fall < 0 || m.fall >= 1; smoke.userData.tick(t, 1.5, 9, 4, 4, m.heat * .55); } };
};
BUILD.city6 = (I, g, H) => {   // 침몰 도시 입구: 물에 반쯤 잠긴 큰 돌 문, 바다로 내려가는 계단과 기둥 줄, 반쯤 묻힌 석상 머리, 보랏빛 잠드는 가스
  const M = mats(), stone = mat(rock(64, 64, { seed: 77, cols: ['#2a2826', '#46423c', '#625c52', '#7e766a', '#9a9284', '#b4ac9c'] }), { rough: 1 }), a = 0, gx = I.R * .82;
  const gate = new THREE.Group(); gate.position.set(gx, -.6, 0); gate.rotation.y = Math.PI / 2; g.add(gate);
  for (const s of [-1, 1]) { add(gate, new THREE.BoxGeometry(1.4, 7, 1.4), stone, s * 2.6, 3.5, 0); add(gate, new THREE.BoxGeometry(1.8, .5, 1.8), stone, s * 2.6, 7.2, 0); }
  const arch = new THREE.Mesh(new THREE.TorusGeometry(2.6, .6, 8, 20, Math.PI), stone); arch.position.y = 7.4; sh(arch); gate.add(arch); add(gate, new THREE.BoxGeometry(7, .8, 1.6), stone, 0, 10.4, 0);
  for (let k = 0; k < 9; k++) add(gate, new THREE.BoxGeometry(5.2 - k * .05, .3, 1.2), stone, 0, .6 - k * .45, 1.2 + k * .9);
  for (let k = 0; k < 6; k++) for (const s of [-1, 1]) { const brk = h2(k, s + 3, 4) < .35, hh = brk ? 1.5 + h2(k, s, 4) * 2.5 : 5.5; const c = add(g, new THREE.CylinderGeometry(.42, .5, hh, 12), stone, gx + 3 + k * 3, hh / 2 - .9 - k * .55, s * 4); if (brk) c.rotation.z = (h2(k, 9, 4) - .5) * .4; }
  const head = new THREE.Group(); head.position.set(-3, H(-3, 3) - .3, 3); head.rotation.set(.3, .8, .2); g.add(head); head.add(sh(new THREE.Mesh(new THREE.SphereGeometry(1.4, 14, 10).scale(1, 1.25, 1.05), stone)));
  const nose = new THREE.Mesh(new THREE.BoxGeometry(.3, .6, .4), stone); nose.position.set(0, 0, 1.4); head.add(nose); for (const s of [-1, 1]) { const ey = new THREE.Mesh(new THREE.BoxGeometry(.4, .12, .1), M.dark); ey.position.set(s * .45, .35, 1.36); head.add(ey); }
  const gas = puffs(18, '#a090c8'); gas.position.set(gx - 2, 0, 0); g.add(gas); const gas2 = puffs(10, '#9a8ab8'); gas2.position.set(0, H(0, 0), 0); g.add(gas2);
  const lt = new THREE.PointLight('#8a7aff', 3, 16, 1.6); lt.position.set(gx + 1, 1, 0); g.add(lt);
  return { spots: [{ x: gx - 1.2, z: 0, n: '돌 문', wade: true }], solids: [{ x: gx, z: 2.6, r: .9 }, { x: gx, z: -2.6, r: .9 }, { x: -3, z: 3, r: 1.5 }],
    tick: t => { gas.userData.tick(t, 4, 3, 5, 9, .3); gas2.userData.tick(t, 6, 2.5, 6, 11, .22); lt.intensity = 2.5 + Math.sin(t * 1.3) * .8; } };
};
BUILD.mirage = (I, g, H) => {   // 신기루 섬: 흰 돌 기둥이 둥글게 선 옛 사당과 제단 위 상자. 새벽이 아니면 아지랑이처럼 비치고 흩어진다
  const M = mats(), stone = weathered('stone');
  for (let k = 0; k < 10; k++) { const q = k / 10 * 6.283, x = Math.cos(q) * 5, z = Math.sin(q) * 5, hh = h2(k, 1, 5) < .3 ? 1 + h2(k, 2, 5) * 1.5 : 4; add(g, new THREE.CylinderGeometry(.35, .42, hh, 12), stone, x, H(x, z) + hh / 2, z, 0, { uv: false });
    if (hh > 3) add(g, new THREE.BoxGeometry(1, .3, 1), stone, x, H(x, z) + hh + .1, z, q, { uv: false }); }
  const y0 = H(0, 0); add(g, new THREE.BoxGeometry(2, .9, 1.2), stone, 0, y0 + .4, 0, 0, { uv: false });
  const chest = new THREE.Group(); chest.position.set(0, y0 + .85, 0); g.add(chest); add(chest, new THREE.BoxGeometry(.9, .5, .6), M.hullDark, 0, .25, 0); const lid = add(chest, new THREE.CylinderGeometry(.3, .3, .9, 10, 1, false, 0, Math.PI).rotateZ(Math.PI / 2), M.hullDark, 0, .5, 0, 0, { uv: false });
  add(chest, new THREE.BoxGeometry(.94, .06, .64), M.brass, 0, .45, 0); const gl = glint(g, 0, y0 + 1.8, 0);
  let gm = null, shown = -1; const setGhost = (k) => { if (!gm) { gm = []; g.traverse(o => { if (o.isMesh || o.isInstancedMesh) { o.material = o.material.clone(); gm.push(o.material); o.userData.op0 = o.material.opacity; } }); }
    for (const m of gm) { const ghost = k < .99; if (!!m.alphaHash !== ghost) { m.alphaHash = ghost; m.transparent = false; m.needsUpdate = true; } m.opacity = ghost ? k : 1; } };   // 섞지 않고 점으로 거르는 반투명: 해 질 녘 안개색에 하얗게 뜨지 않고 아지랑이처럼 일렁인다
  return { spots: [{ x: 0, z: 1.2, n: '제단' }], solids: [{ x: 0, z: 0, r: 1.2 }],
    tick: (t, dt, R) => { const real = I.site.real, k = real ? 1 : .12 + .08 * Math.sin(t * 2.3) + .05 * Math.sin(t * 7.1); g.scale.y = real ? 1 : 1 + .04 * Math.sin(t * 3); if (Math.abs(k - shown) > .01) { setGhost(k); shown = k; } gl.visible = real; } };
};
BUILD.scrap3 = (I, g, H) => {   // 폐선 고철 시장: 모래톱에 얹힌 녹슨 쇠배, 갑판 위 천막 가게, 고철 더미, 기중기, 장인
  const M = mats(), root = new THREE.Group(), a = .5; root.rotation.y = a; g.add(root);
  const b = shipBody({ L: 19, B: 5.2, D: 2.8, seed: 41, mUp: M.steel, sheer: .25 }); b.position.set(0, H(0, 0) + 1.4, 0); b.rotation.set(.02, 0, .06); root.add(b);
  const cols = ['#8a3a2a', '#2a5a6a', '#8a7a2a', '#4a6a3a'];
  for (let k = 0; k < 4; k++) { const st = new THREE.Group(); st.position.set(-6 + k * 3.3, .05, (k % 2 ? 1 : -1) * .9); b.add(st); for (const [x, z] of [[-1, -.8], [1, -.8], [-1, .8], [1, .8]]) add(st, new THREE.CylinderGeometry(.04, .04, 2, 4), M.iron, x, 1, z, 0, { uv: false });
    const tarp = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 1.9, 4, 3), cloth(cols[k])); tarp.rotation.x = -Math.PI / 2 + .12; tarp.position.y = 2.05; sh(tarp); st.add(tarp);
    add(st, new THREE.BoxGeometry(1.8, .7, .6), M.hull, 0, .35, -.4); for (let q = 0; q < 4; q++) add(st, new THREE.CylinderGeometry(.08, .08, .3 + q * .05, 6), q % 2 ? M.brass : M.iron, -.6 + q * .4, .85, -.4, 0, { uv: false }); }
  for (let k = 0; k < 18; k++) { const x = 3 + h2(k, 1, 6) * 5, z = 4 + h2(k, 2, 6) * 3, s = .3 + h2(k, 3, 6) * .6, m = k % 3 ? new THREE.BoxGeometry(s, s * .5, s * 1.4) : new THREE.CylinderGeometry(s * .4, s * .4, s * 1.6, 8).rotateZ(1.2);
    const pc = new THREE.Mesh(m, M.steel); pc.position.set(x, H(x, z) + s * .3 + (k > 12 ? .5 : 0), z); pc.rotation.set(k, k * 2, k * .5); sh(pc); g.add(pc); }
  const cr = new THREE.Group(); cr.position.set(5, .1, 0); b.add(cr); add(cr, new THREE.CylinderGeometry(.18, .25, 6, 8), M.steelW, 0, 3, 0, 0, { uv: false }); const boom = add(cr, new THREE.BoxGeometry(5, .25, .25), M.steelW, 2, 5.6, 0); boom.rotation.z = .25;
  const hook = new THREE.Mesh(new THREE.TorusGeometry(.2, .05, 5, 10, 4.5), M.iron); hook.position.set(4.2, 3.2, 0); cr.add(hook);
  const npc = figure({ coat: '#4a4a52', hatC: '#2a2a2a' }); npc.position.set(-2.5, .05, 1.6); b.add(npc); const npc2 = figure({ coat: '#6a4a2a', hat: 'hood', hatC: '#5a3a1a' }); npc2.position.set(1.2, .05, -1.6); b.add(npc2);
  const strs = []; for (let k = 0; k < 8; k++) { const l = glow('#ffc070', .9, 1); l.position.set(-8 + k * 2.2, 2.6 + Math.sin(k) * .2, 0); b.add(l); strs.push(l); }
  return { spots: [{ x: 3 * Math.sin(a), z: 3 * Math.cos(a), n: '시장 사다리', sea: { x: 0, z: 0, r: I.R + 12 } }], solids: [{ x: 0, z: 0, r: 2.8 }, { x: 6 * Math.cos(a), z: -6 * Math.sin(a), r: 2.4 }, { x: -6 * Math.cos(a), z: 6 * Math.sin(a), r: 2.4 }],
    tick: t => { npc.userData.idle(t, 0); npc2.userData.idle(t, 2); strs.forEach((l, i) => l.material.opacity = .7 + .3 * Math.sin(t * 3 + i)); } };
};
BUILD.smug5 = (I, g, H) => {   // 해적 밀수 기지: 절벽 아래 바위 아치로 가린 선착장, 등불, 쌓인 밀수 상자, 검은 깃발, 망보는 해적
  const M = mats(), a = -.6, ca = Math.cos(a), sa = Math.sin(a), e = I.R * .85, root = new THREE.Group(); root.rotation.y = -a; g.add(root);
  for (let k = 0; k < 9; k++) { const u = k / 8, x = e - 2 + Math.sin(u * Math.PI) * 4.2, y = Math.sin(u * Math.PI) * 6.5, z = -5 + u * 10, r = 1.6 + h2(k, 1, 4) * .8; const rk = new THREE.Mesh(rockGeo(r, k * 2.1, 1), M.rock); rk.position.set(x, y, z); sh(rk); root.add(rk); }
  for (let d = e - 3; d < e + 7; d += .45) { const pl = new THREE.Mesh(new THREE.BoxGeometry(.4, .08, 2.2), M.deck); pl.position.set(d, Math.max(.9, H(d * ca, d * sa) + .08), 0); sh(pl); root.add(pl); }
  for (let d = e; d < e + 7; d += 2) for (const s of [-1, 1]) add(root, new THREE.CylinderGeometry(.12, .14, 3, 6), M.hullDark, d, -.6, s, 0, { uv: false });
  for (let k = 0; k < 10; k++) { const x = e - 4 - h2(k, 1, 3) * 3, z = -2 + h2(k, 2, 3) * 4; crateBox(root, x, H(x * ca, x * sa) - .1 + (k > 6 ? .55 : 0), z, .6, h2(k, 3, 3), k % 3 ? M.hullDark : M.hull); }
  const lamps = []; for (const [x, z] of [[e - 1, 1.3], [e + 3, -1.3], [e + 6, 1.3]]) { add(root, new THREE.CylinderGeometry(.04, .05, 2, 5), M.hullDark, x, 1.9, z, 0, { uv: false }); const gl = glow('#ffb050', 2, 1.2); gl.position.set(x, 3, z); root.add(gl); lamps.push(gl); }
  const lt = new THREE.PointLight('#ffa040', 6, 18, 1.6); lt.position.set(e + 1, 3, 0); root.add(lt);
  const fp = add(root, new THREE.CylinderGeometry(.05, .06, 6, 5), M.hullDark, e - 5, H((e - 5) * ca, (e - 5) * sa) + 3, -2.5, 0, { uv: false });
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1, 6, 3), cloth('#0c0c0e')); flag.position.set(.75, 2.5, 0); fp.add(flag);
  const sk = new THREE.Mesh(new THREE.CircleGeometry(.22, 10), new THREE.MeshBasicMaterial({ color: '#d8d0c0', side: THREE.DoubleSide })); sk.position.z = .01; flag.add(sk);
  const npcs = []; for (const [x, z, c] of [[e + 1, .6, '#2a2026'], [e - 3, -1.6, '#3a1a1a']]) { const f = figure({ coat: c, hat: 'hood', hatC: '#141014' }); f.position.set(x, x > e - 2 ? .95 : H(x * ca, x * sa), z); f.rotation.y = Math.PI; root.add(f); npcs.push(f); }
  const tip = e + 6; return { spots: [{ x: tip * ca, z: tip * sa, n: '숨은 선착장', sea: { x: tip * ca, z: tip * sa, r: 10 } }], solids: [],
    tick: t => { flag.rotation.y = Math.sin(t * 1.9) * .35; npcs.forEach((f, i) => f.userData.idle(t, i * 3)); lamps.forEach((l, i) => l.material.opacity = .8 + .2 * Math.sin(t * 9 + i * 2)); lt.intensity = 5.5 + Math.sin(t * 11) * .6; } };
};
BUILD.hermit = (I, g, H) => {   // 은둔자의 섬: 돌 굴뚝에서 연기가 오르는 오두막, 흔들의자의 노인, 작은 텃밭, 낚싯대 걸린 말뚝
  const M = mats(), x0 = -1, z0 = -1.5, y0 = Math.max(H(x0 - 2, z0), H(x0 + 2, z0), H(x0, z0 - 2), H(x0, z0 + 2)) - .1, hut = new THREE.Group(); hut.position.set(x0, y0, z0); hut.rotation.y = .3; g.add(hut);
  add(hut, new THREE.BoxGeometry(3.6, 2.2, 3), M.hull, 0, 1.1, 0); for (const s of [-1, 1]) { const r = add(hut, new THREE.BoxGeometry(2.3, .14, 3.6), M.canvas, s * .95, 2.65, 0); r.rotation.z = -s * .55; }
  add(hut, new THREE.BoxGeometry(.7, 3.6, .7), M.rock, -1.4, 1.8, -.9); add(hut, new THREE.BoxGeometry(.1, 1.6, .9), M.hullDark, 1.81, .8, .4);
  const win = new THREE.Mesh(new THREE.PlaneGeometry(.7, .5), new THREE.MeshBasicMaterial({ color: '#ffc070' })); win.position.set(1.81, 1.35, -.7); win.rotation.y = Math.PI / 2; hut.add(win);
  const wl = new THREE.PointLight('#ffb060', 3, 8, 1.6); wl.position.set(2.4, 1.4, -.7); hut.add(wl);
  const smoke = puffs(10, '#8a8680'); smoke.position.set(-1.4, 3.7, -.9); hut.add(smoke);
  const chair = new THREE.Group(); chair.position.set(3, 0, 1.4); hut.add(chair); add(chair, new THREE.BoxGeometry(.6, .08, .6), M.hullDark, 0, .45, 0); add(chair, new THREE.BoxGeometry(.08, .7, .6), M.hullDark, -.3, .8, 0);
  for (const s of [-1, 1]) add(chair, new THREE.TorusGeometry(.5, .03, 4, 12, 1.4).rotateZ(-2.3), M.hullDark, 0, .55, s * .28, 0, { uv: false });
  const old = figure({ coat: '#5a5448', hatC: '#c8c4b8', hat: 'hood' }); old.scale.setScalar(.9); old.position.set(.05, .1, 0); old.rotation.z = -.15; chair.add(old);
  for (let r = 0; r < 3; r++) for (let k = 0; k < 6; k++) { const x = -2 + k * .6, z = 3 + r * .7, y = H(x, z); const pl = new THREE.Mesh(new THREE.IcosahedronGeometry(.2, 1), r === 1 ? M.leafD : M.leaf); pl.position.set(x, y + .12, z); pl.scale.y = .7; sh(pl); g.add(pl); if (!k) add(g, new THREE.BoxGeometry(3.8, .12, .3), M.soil, x + 1.5, y, z, 0, { uv: false }); }
  const c = Math.cos(.3), s = Math.sin(.3), sx = x0 + 3 * c + 2 * s, sz = z0 - 3 * s + 2 * c;
  return { spots: [{ x: sx, z: sz, n: '흔들의자' }], solids: [{ x: x0, z: z0, r: 2.3 }], tick: t => { smoke.userData.tick(t, .5, 6, 1.8, 6, .35); chair.rotation.z = Math.sin(t * 1.1) * .08; old.userData.idle(t, 0); wl.intensity = 2.6 + Math.sin(t * 7) * .3; } };
};
SEA.ghost5 = (I, g) => {   // 유령 함선: 밤안개 속을 도는 검은 돛의 범선. 차가운 초록 등불, 비치는 선체
  const M = mats(), fl = new THREE.Group(); g.add(fl); const ship = new THREE.Group(); fl.add(ship);
  const b = shipBody({ L: 22, B: 6, D: 3.4, seed: 51, mUp: M.hullDark, sheer: .7, ribs: [.2, .3] }); b.position.y = 1.2; ship.add(b);
  add(b, new THREE.BoxGeometry(5, 2.4, 5.4), M.hullDark, -8, 1.6, 0); add(b, new THREE.BoxGeometry(3, 1.4, 4.6), M.hullDark, 8.5, 1.4, 0);
  for (const [x, h] of [[-3, 14], [3, 16], [7.5, 11]]) mast(b, x, .2, 0, h, { yard: 7, sail: true, sailM: M.sailBlack, rz: (h2(x | 0, 3, 3) - .5) * .1 });
  const lamps = []; for (const [x, z] of [[-10.4, 1.8], [-10.4, -1.8], [10, 0]]) { const gl = glow('#7affb0', 2.4, 1.1); gl.position.set(x, 3.6, z); b.add(gl); lamps.push(gl); }
  const lt = new THREE.PointLight('#5affa0', 10, 40, 1.4); lt.position.set(0, 6, 0); b.add(lt);
  const fog = puffs(16, '#8aa8a0'); fl.add(fog);
  let mats2 = null; const setOp = k => { if (!mats2) { mats2 = []; ship.traverse(o => { if (o.isMesh && !mats2.includes(o.material)) { o.material = o.material.clone(); o.material.transparent = true; o.material.emissive = new THREE.Color('#1a4a3a'); mats2.push(o.material); } }); } for (const m of mats2) { m.opacity = k * .8; m.emissiveIntensity = .4 + .3 * Math.sin(performance.now() * .002); m.depthWrite = k > .6; } };
  let vis = 0; return { fl, ship, tick: (t, dt, R) => { const want = R.night() ? 1 : 0; vis += (want - vis) * Math.min(1, dt * .5); ship.visible = vis > .02; fog.visible = ship.visible; if (!ship.visible) return; setOp(vis);
    const a = t * .03; ship.position.set(Math.cos(a) * 12, Math.sin(t * .6) * .15, Math.sin(a) * 12); ship.rotation.y = -a - Math.PI / 2; ship.rotation.z = Math.sin(t * .5) * .04; lamps.forEach((l, i) => l.material.opacity = vis * (.6 + .4 * Math.sin(t * 2 + i)));
    lt.intensity = 10 * vis; fog.position.copy(ship.position); fog.userData.tick(t, 10, 4, 12, 9, .3 * vis); I.ghostPos = { x: I.x + ship.position.x, z: I.z + ship.position.z, v: vis }; } };
};
SEA.vortex = (I, g) => {   // 거대 소용돌이: 나선 물거품이 빨려 드는 원반과 가운데로 꺼지는 깔때기, 둘레 물보라
  const fl = new THREE.Group(); g.add(fl); const R0 = I.R;
  const disc = new THREE.Mesh(new THREE.RingGeometry(2, R0, 96, 12).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: { value: 0 }, R: { value: R0 } },
    vertexShader: 'uniform float R; varying vec2 vP; void main(){ vec3 p=position; float r=length(p.xz); p.y=.12+.05*(1.-clamp(r/R,0.,1.)); vP=p.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }',
    fragmentShader: `uniform float t,R; varying vec2 vP; float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);} float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
      void main(){ float r=length(vP)/R, a=atan(vP.y,vP.x); float sp=a+log(max(r,.02))*3.2+t*(.9+1.6*(1.-r));
        float foam=smoothstep(.45,.85,n(vec2(sp*3.,r*14.-t*.8))*.7+.45*(.5+.5*sin(sp*5.)))*(1.-smoothstep(.85,1.,r));
        vec3 deep=vec3(.0,.005,.015), mid=vec3(.07,.12,.22); vec3 c=mix(deep,mid,smoothstep(.04,.75,r)); c*=.55+.45*smoothstep(0.,.5,r)*(.8+.2*sin(sp*8.)); c=mix(c,vec3(.75,.82,.88),foam*.85);
        float alpha=(1.-smoothstep(.8,1.,r))*.97; gl_FragColor=vec4(c,alpha); }` }));
  disc.position.y = .06; disc.renderOrder = 2; fl.add(disc);
  const funnel = new THREE.Mesh(new THREE.CylinderGeometry(2.2, .3, 10, 24, 1, true).translate(0, -5.5, 0), new THREE.MeshBasicMaterial({ color: '#01030a', side: THREE.DoubleSide })); fl.add(funnel);
  const spray = puffs(20, '#dfe8ee'); fl.add(spray);
  return { fl, tick: t => { disc.material.uniforms.t.value = t; spray.userData.tick(t, R0 * .55, 3, 3, 2.5, .35); spray.rotation.y = t * .6; } };
};
// —— 난파 마을 시장: 가운데 부두(촌장·요리사) + 네 갈래 잔교, 잔교마다 양옆에 상인 배 한 척씩(여덟 척) ——
// 걸을 수 있는 면(부두·건널판·갑판)은 marketH가 높이로 알려 준다: 뗏목은 막히고, 사람은 건널판으로만 오른다.
export const MERCH = {
  chief: { name: '촌장 해순', job: '마을 촌장', coat: '#6a4a3a', hatC: '#c8b088', hat: 'hood', line: '"새벽호 사람들이 다 여기 모였지. 일손이 필요하면 나한테 와요."' },
  cook: { name: '솥단지 보리', job: '뱃사람 요리사', coat: '#e0d6c0', hatC: '#f0ece0', line: '"배고픈 얼굴이네. 재료만 가져오면 뭐든 끓여 줄게."' },
  fish: { name: '갈매기 도윤', job: '해양업자', coat: '#2a4a6a', hatC: '#d8c060', line: '"그물, 통발, 생선. 바다에서 나는 건 다 사고팔아요."', sign: '해양업', col: '#2a5a8a' },
  elec: { name: '번개손 미라', job: '전기 기술자', coat: '#3a3a44', hatC: '#e0b030', line: '"찌릿한 건 다 내 담당이야. 배터리, 등, 피뢰침."', sign: '전기 수리', col: '#c89a20' },
  wright: { name: '대패 석구', job: '배 목수', coat: '#6a4a2a', hatC: '#3a2a1a', line: '"선체가 울고 있구먼. 판자만 있으면 고쳐 주지."', sign: '배 목수', col: '#8a5a2a' },
  herb: { name: '쑥향 할배', job: '약재상', coat: '#3a5a3a', hatC: '#8a7a50', hat: 'hood', line: '"독빛 바다에 가려거든 해독제부터 챙기게."', sign: '약재', col: '#3a7a3a' },
  smith: { name: '모루 강철', job: '대장장이', coat: '#2a2220', hatC: '#5a3a2a', line: '"돌이든 뼈든 가져와. 쇠로 바꿔 주마."', sign: '대장간', col: '#8a2a1a' },
  seed: { name: '씨앗 단비', job: '종자상', coat: '#7a6a3a', hatC: '#c8a050', line: '"씨감자 한 알이 바다 한 철을 먹여 살려요."', sign: '종자', col: '#7a8a2a' },
  sail: { name: '바늘 소라', job: '돛 직조공', coat: '#6a3a5a', hatC: '#d8c8b0', line: '"섬유를 가져오면 돛천을 짜 줄게. 바람은 공짜야."', sign: '돛·밧줄', col: '#7a3a6a' },
  map: { name: '별자리 하람', job: '지도 장이', coat: '#2a2a4a', hatC: '#4a4a7a', hat: 'hood', line: '"바다는 넓고 내 지도는 더 넓지. 값만 맞으면 보여 주지."', sign: '해도', col: '#3a3a8a' },
};
// 잔교 k(0~3, 90°씩) 양옆 s=±1에 배. 배는 잔교 좌표계에서 뱃머리가 +x
const PIER = { hub: 4.6, w: 1.3, end: 22, h: .62 };
const SHIPS = [
  { k: 0, s: 1, m: 'fish', L: 11, B: 4.2, cx: 13, hull: 'hull', sc: '#c8b898' },
  { k: 0, s: -1, m: 'elec', L: 10, B: 4, cx: 12.6, hull: 'hullWhite', sc: '#b8b8b0' },
  { k: 1, s: 1, m: 'wright', L: 11.4, B: 4.4, cx: 13.2, hull: 'hullDark', sc: '#a89070' },
  { k: 1, s: -1, m: 'herb', L: 10, B: 4, cx: 12.8, hull: 'hull', sc: '#8aa070' },
  { k: 2, s: 1, m: 'smith', L: 10.6, B: 4.2, cx: 13, hull: 'hullDark', sc: '#5a5048' },
  { k: 2, s: -1, m: 'seed', L: 10.4, B: 4.1, cx: 12.8, hull: 'hullWhite', sc: '#d8c890' },
  { k: 3, s: 1, m: 'sail', L: 11, B: 4.2, cx: 13, hull: 'hull', sc: '#c87a6a' },
  { k: 3, s: -1, m: 'map', L: 10.4, B: 4, cx: 12.8, hull: 'hullDark', sc: '#6a7aa8' },
];
for (const S of SHIPS) { S.Y0 = 1.33; S.sh = .25; S.cz = S.s * (PIER.w + .3 + S.B / 2 * .95); S.gx = -S.L * .08; }
const wAtS = (u, B) => B / 2 * (u < .12 ? .7 + .3 * (u / .12) : u > .55 ? Math.pow(Math.cos((u - .55) / .45 * Math.PI / 2), .75) : 1);
const deckY = (S, u) => S.Y0 + S.sh * (2 * u - 1) ** 2 * (u > .5 ? 1.6 : 1) - .18;
const toArm = (k, x, z) => { const a = k * Math.PI / 2, c = Math.cos(a), s = Math.sin(a); return [x * c - z * s, x * s + z * c]; };      // 장소 좌표 → 잔교 좌표
const fromArm = (k, x, z) => { const a = k * Math.PI / 2, c = Math.cos(a), s = Math.sin(a); return [x * c + z * s, -x * s + z * c]; };   // 잔교 좌표 → 장소 좌표(rotation.y = a와 같다)
function shipH(S, x, z) { const lx = x - S.cx, lz = z - S.cz, u = lx / S.L + .5; if (u < 0 || u > 1) return -9; const w = wAtS(u, S.B), av = Math.abs(lz); if (av > w) return -9;
  const dy = deckY(S, u), gap = Math.abs(lx - S.gx) < .62 && Math.sign(lz) === -S.s;
  if (gap && av > w * .9 - .3) return -9;   // 건널판이 닿는 뱃전 바깥: 건널판 높이를 쓴다
  if (u < .035 || u > .965 || av > w * .9 - .24) return gap && u > .035 && u < .965 ? dy : dy + 1.1; return dy; }
function plankH(S, x, z) { const gx = S.cx + S.gx; if (Math.abs(x - gx) > .5) return -9; const wg = wAtS(S.gx / S.L + .5, S.B), z0 = S.s * (PIER.w - .1), z1 = S.cz - S.s * (wg * .9 - .32), t = (z - z0) / (z1 - z0);
  if (t < 0 || t > 1) return -9; return PIER.h + (deckY(S, S.gx / S.L + .5) - PIER.h) * t; }
export function marketH(lx, lz) { let h = -4; const P = PIER;
  if (Math.abs(lx) < P.hub && Math.abs(lz) < P.hub) return P.h;
  for (let k = 0; k < 4; k++) { const [x, z] = toArm(k, lx, lz); if (x < 3) continue;
    if (x < P.end && Math.abs(z) < P.w) h = Math.max(h, P.h);
    if (x >= P.end && x < P.end + 1.8 && Math.abs(z) < .45) h = Math.max(h, P.h - (x - P.end) / 1.8 * 1.62);   // 물에서 오르는 사다리
    for (const S of SHIPS) if (S.k === k) { h = Math.max(h, shipH(S, x, z), plankH(S, x, z)); } }
  return h; }
// 상인 자리(장소 좌표). 갑판 상인은 건널판 머리에서 한 걸음 안쪽, 부두 둘은 가운데
export const MSPOTS = (() => { const out = [{ id: 'chief', x: -1.3, z: -1.5 }, { id: 'cook', x: 2.4, z: 2.2 }];
  for (const S of SHIPS) { const ax = S.cx + S.gx + 1.25, az = S.cz - S.s * .35, [x, z] = fromArm(S.k, ax, az); out.push({ id: S.m, x, z, k: S.k, ax, az }); } return out; })();
let PL = null; export const setPlayer = p => { PL = p; };
function signTex(t1, col) { const c = document.createElement('canvas'); c.width = 256; c.height = 96; const g = c.getContext('2d');
  g.fillStyle = '#3a2a1a'; g.fillRect(0, 0, 256, 96); g.fillStyle = '#5a4228'; for (let i = 0; i < 6; i++) g.fillRect(0, i * 16 + 2, 256, 12); g.fillStyle = col; g.fillRect(8, 8, 240, 80); g.fillStyle = 'rgba(0,0,0,.25)'; for (let i = 0; i < 40; i++) g.fillRect(Math.random() * 240 + 8, Math.random() * 80 + 8, 6, 2);
  g.font = '48px "Do Hyeon", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = 'rgba(0,0,0,.5)'; g.fillText(t1, 130, 51); g.fillStyle = '#f4ead0'; g.fillText(t1, 128, 48);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
const line = (g, a, b, r, m) => { const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), L = d.length(), me = new THREE.Mesh(new THREE.CylinderGeometry(r, r, L, 4), m); me.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); me.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); g.add(me); return me; };
// 상인별 좌판 물건
function goods(p, id, M, x, y, z, s) { const G = new THREE.Group(); G.position.set(x, y, z); p.add(G); const fx = [];
  const jar = (gx, gz, col, glowC) => { const j = add(G, new THREE.CylinderGeometry(.09, .1, .26, 10), new THREE.MeshStandardMaterial({ color: col, roughness: .2, metalness: .1, transparent: true, opacity: .85 }), gx, .13 + .92, gz, 0, { uv: false }); if (glowC) { const l = glow(glowC, .5, .7); l.position.set(gx, 1.1, gz); G.add(l); fx.push(l); } return j; };
  switch (id) {
    case 'fish': for (let i = 0; i < 4; i++) { if (CR) { const f = CR.fishMesh(.36 + i * .03); if (f.userData.setDry) f.userData.setDry(1); f.position.set(-.5 + i * .33, .97, 0); f.rotation.set(Math.PI / 2, 0, .3 + i * .4); f.traverse(o => { if (o.isMesh) o.castShadow = true; }); G.add(f); continue; } const f = add(G, new THREE.SphereGeometry(.12, 8, 6).scale(2.2, .7, .9), new THREE.MeshStandardMaterial({ color: ['#8a9aa8', '#a88a6a', '#7a8a7a', '#b0b8c0'][i], roughness: .4, metalness: .3 }), -.5 + i * .33, 1.0, 0, i * .4, { uv: false }); }
      { const net = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.2, 6, 6), new THREE.MeshStandardMaterial({ color: '#6a5a40', wireframe: true })); net.position.set(0, 1.9, s * .6); G.add(net); }
      barrelM(G, .9, 0, -s * .6, .28, .7); barrelM(G, -1, 0, -s * .5, .28, .7); break;
    case 'elec': { const coil = add(G, new THREE.TorusGeometry(.18, .06, 8, 20), M.brass, -.4, 1.08, 0, 0, { uv: false, rx: Math.PI / 2 }); coil.rotation.x = Math.PI / 2;
      for (let i = 0; i < 3; i++) jar(.05 + i * .25, 0, '#a8c8d8', '#80d0ff'); add(G, new THREE.BoxGeometry(.4, .3, .3), M.steel, .9, .15 + .9, 0);
      const sp = new THREE.PointLight('#a0d8ff', 0, 4); sp.position.set(0, 1.5, 0); G.add(sp); fx.push({ spark: sp }); break; }
    case 'wright': for (let i = 0; i < 5; i++) add(G, new THREE.BoxGeometry(1.6, .08, .26), M.deck, 0, .93 + i * .085, -.1 + (i % 2) * .05, (i % 2) * .05);
      add(G, new THREE.BoxGeometry(.06, .6, .5), M.iron, .9, 1.2, 0, 0, { uv: false }); break;
    case 'herb': for (let i = 0; i < 4; i++) jar(-.5 + i * .32, 0, ['#4a8a4a', '#8a6a2a', '#6a4a8a', '#3a7a6a'][i], i === 2 ? '#c0ff90' : null);
      for (let i = 0; i < 5; i++) { const b = add(G, new THREE.ConeGeometry(.09, .4, 6), new THREE.MeshStandardMaterial({ color: ['#5a7a3a', '#7a8a4a', '#4a6a2a'][i % 3], roughness: 1 }), -.7 + i * .35, 1.8, s * .5, 0, { uv: false }); b.rotation.x = Math.PI; } break;
    case 'smith': { add(G, new THREE.BoxGeometry(.5, .3, .25), M.iron, 0, .2 + .9, 0, 0, { uv: false }); add(G, new THREE.CylinderGeometry(.12, .16, .5, 8), M.iron, 0, .95 - .25, 0, 0, { uv: false });
      const fg = add(G, new THREE.BoxGeometry(.8, .7, .8), M.rock, 1.0, .35, -s * .5); const em = glow('#ff6020', 1.2, 1); em.position.set(1.0, .8, -s * .5); G.add(em); fx.push(em); const sm = puffs(6, '#4a4440'); sm.position.set(1, .9, -s * .5); G.add(sm); fx.push({ smoke: sm }); break; }
    case 'seed': for (let i = 0; i < 3; i++) { const b = add(G, new THREE.SphereGeometry(.28, 8, 6).scale(1, 1.2, 1), new THREE.MeshStandardMaterial({ color: '#a89070', roughness: 1 }), -.6 + i * .5, 1.18, 0, 0, { uv: false }); }
      for (let i = 0; i < 4; i++) { add(G, new THREE.CylinderGeometry(.1, .08, .16, 8), new THREE.MeshStandardMaterial({ color: '#8a4a2a', roughness: 1 }), -.6 + i * .4, .98, s * .3, 0, { uv: false }); add(G, new THREE.ConeGeometry(.08, .2, 5), new THREE.MeshStandardMaterial({ color: '#5aa040', roughness: 1 }), -.6 + i * .4, 1.15, s * .3, 0, { uv: false }); } break;
    case 'sail': for (let i = 0; i < 4; i++) { const r = add(G, new THREE.CylinderGeometry(.13, .13, .9, 10).rotateZ(Math.PI / 2), new THREE.MeshStandardMaterial({ color: ['#c8b898', '#a84a3a', '#3a5a8a', '#d8c870'][i], roughness: 1 }), 0, 1.0 + (i > 1 ? .25 : 0), -.15 + (i % 2) * .3, 0, { uv: false }); }
      add(G, new THREE.TorusGeometry(.2, .07, 6, 14), M.rope, .8, 1.0, 0, 0, { uv: false, rx: Math.PI / 2 }); break;
    case 'map': { const pp = new THREE.Mesh(new THREE.PlaneGeometry(1.1, .7), new THREE.MeshStandardMaterial({ color: '#d8c8a0', roughness: 1 })); pp.rotation.x = -Math.PI / 2; pp.position.set(0, .91, 0); G.add(pp);
      for (let i = 0; i < 6; i++) add(G, new THREE.BoxGeometry(.06, .005, .06), new THREE.MeshBasicMaterial({ color: '#8a2a1a' }), -.4 + i * .15, .915, Math.sin(i) * .2, 0, { uv: false, cast: false });
      add(G, new THREE.CylinderGeometry(.04, .06, .6, 8).rotateZ(1.2), M.brass, .7, 1.0, 0, 0, { uv: false }); break; }
  }
  return fx; }
// 상인 배 한 척
function merchantShip(S, M, fl) { const arm = new THREE.Group(); arm.rotation.y = S.k * Math.PI / 2; fl.add(arm); const p = new THREE.Group(); p.position.set(S.cx, 0, S.cz); arm.add(p);
  const body = shipBody({ L: S.L, B: S.B, D: 2.2, seed: 70 + S.k * 2 + (S.s > 0 ? 1 : 0), sheer: S.sh, mUp: M[S.hull] }); body.position.y = S.Y0; p.add(body);
  const dk = u => deckY(S, u), wv = u => wAtS(u, S.B) * .9 - .1, X = u => (u - .5) * S.L, sol = [];
  // 뱃전 난간: 기둥 + 위 난간대(건널판 자리는 비운다)
  for (const sg of [-1, 1]) { const pts = [], gapSide = sg === -S.s; let seg = [];
    for (let i = 0; i <= 18; i++) { const u = .04 + i / 18 * .92, x = X(u), y = dk(u), z = sg * wv(u); if (i % 2 === 0) add(p, new THREE.BoxGeometry(.08, .82, .08), M.hullDark, x, y + .41, z, 0, { uv: false });
      const inGap = gapSide && Math.abs(x - S.gx) < .62; if (inGap) { if (seg.length > 1) pts.push(seg); seg = []; } else seg.push(new THREE.Vector3(x, y + .84, z)); }
    if (seg.length > 1) pts.push(seg); for (const s2 of pts) { const t = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(s2), s2.length * 3, .05, 5), M.hullDark); sh(t); p.add(t); } }
  // 고물 선실(문·창 불빛)
  { const u0 = .05, u1 = .24, cx = X((u0 + u1) / 2), Lc = (u1 - u0) * S.L, Wc = wAtS(.14, S.B) * 1.4, y = dk(.14);
    add(p, new THREE.BoxGeometry(Lc, 1.8, Wc), M[S.hull === 'hullWhite' ? 'hullWhite' : 'hull'], cx, y + .9, 0); add(p, new THREE.BoxGeometry(Lc + .3, .14, Wc + .3), M.hullDark, cx, y + 1.86, 0);
    for (const sg of [-1, 1]) { const w = new THREE.Mesh(new THREE.PlaneGeometry(.4, .3), new THREE.MeshBasicMaterial({ color: '#ffc070' })); w.position.set(cx, y + 1.15, sg * (Wc / 2 + .01)); w.rotation.y = sg > 0 ? 0 : Math.PI; p.add(w); }
    const door = new THREE.Mesh(new THREE.PlaneGeometry(.6, 1.2), M.hullDark); door.position.set(cx + Lc / 2 + .01, y + .6, 0); door.rotation.y = Math.PI / 2; p.add(door);
    for (const f of [.3, .7]) sol.push([X(u0 + (u1 - u0) * f), 0, Wc * .45]);
    const rd = add(p, new THREE.BoxGeometry(.9, 1.6, .12), M.hullDark, X(0) - .25, S.Y0 - .6, 0); }
  // 돛대: 감은 돛, 활대, 밧줄, 깃발, 등불
  const mu = .58, mx = X(mu), my = dk(mu), mh = 8.5 - (S.k % 2) * .8; mast(p, mx, my, 0, mh, { yard: S.B * 1.15 }); sol.push([mx, 0, .3]);
  { const roll = add(p, new THREE.CylinderGeometry(.16, .16, S.B * 1.05, 10).rotateX(Math.PI / 2), cloth(S.sc, false), mx + .12, my + mh * .82 - .16, 0, 0, { uv: false });
    const bs = X(.99); line(p, [bs, dk(.99) + .3, 0], [bs + 2.4, dk(.99) + 1.2, 0], .07, M.hullDark);   // 이물 기움돛대
    line(p, [mx, my + mh, 0], [bs + 2.4, dk(.99) + 1.2, 0], .015, M.rope); line(p, [mx, my + mh, 0], [X(.05), dk(.05) + 1.2, 0], .015, M.rope);
    for (const sg of [-1, 1]) for (const du of [-.04, .04]) line(p, [mx, my + mh * .8, 0], [X(mu + du), dk(mu + du) + .9, sg * wv(mu + du)], .012, M.rope);
    const fg = new THREE.Mesh(new THREE.PlaneGeometry(.9, .5, 4, 2), cloth(MERCH[S.m].col)); fg.position.set(mx - .45, my + mh + .1, 0); p.add(fg); p.userData.flag = fg; }
  const lan = glow('#ffc070', 1.1, .9); lan.position.set(mx + .3, my + 3.2, 0); p.add(lan); const lan2 = glow('#ffb060', .9, .9); lan2.position.set(X(.25), dk(.25) + 2.3, 0); p.add(lan2);
  // 닻
  { const ax = X(.93), az = S.s * wv(.93) * 1.05; add(p, new THREE.BoxGeometry(.08, .9, .08), M.iron, ax, S.Y0 - .2, az, 0, { uv: false }); add(p, new THREE.TorusGeometry(.3, .05, 5, 10, Math.PI), M.iron, ax, S.Y0 - .65, az, 0, { uv: false, rx: Math.PI }); }
  // 좌판: 차양 아래 탁자, 물건, 간판
  const stU = (S.gx + 1.25) / S.L + .5, sx = X(stU), sy = dk(stU), sz = S.s * .75;
  add(p, new THREE.BoxGeometry(2.0, .08, .8), M.deck, sx, sy + .86, sz); for (const dx of [-.9, .9]) for (const dz of [-.32, .32]) add(p, new THREE.BoxGeometry(.08, .86, .08), M.hullDark, sx + dx, sy + .43, sz + dz, 0, { uv: false });
  { const aw = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.4, 6, 2), cloth(MERCH[S.m].col)); const ap = aw.geometry.attributes.position; for (let i = 0; i < ap.count; i++) ap.setZ(i, Math.sin((ap.getX(i) / 2.6 + .5) * Math.PI * 6) * .03); aw.geometry.computeVertexNormals();
    aw.rotation.x = -Math.PI / 2 + S.s * .35; aw.position.set(sx, sy + 2.25, sz + S.s * .1); sh(aw); p.add(aw); for (const dx of [-1.2, 1.2]) add(p, new THREE.BoxGeometry(.07, 2.3, .07), M.hullDark, sx + dx, sy + 1.15, sz + S.s * .55, 0, { uv: false }); }
  const fx = goods(p, S.m, M, sx, sy, sz, S.s); sol.push([sx - .6, sz, .45], [sx + .6, sz, .45]);
  { const gx = S.gx, gz = -S.s * (wv(gx / S.L + .5) - .15), gy = dk(gx / S.L + .5); add(p, new THREE.BoxGeometry(.1, 2.1, .1), M.hullDark, gx - .75, gy + 1.05, gz, 0, { uv: false });
    const sg = new THREE.Mesh(new THREE.PlaneGeometry(1.3, .5), new THREE.MeshStandardMaterial({ map: signTex(MERCH[S.m].sign, MERCH[S.m].col), roughness: .9, side: THREE.DoubleSide })); sg.position.set(gx - .75 + .7, gy + 1.75, gz); sg.rotation.y = 0; sh(sg); p.add(sg);
    line(p, [gx - .75, gy + 2.05, gz], [gx + .1, gy + 2.05, gz], .025, M.hullDark); }
  // 건널판
  { const gu = S.gx / S.L + .5, wg = wAtS(gu, S.B), zA = S.s * (PIER.w - .1) - S.cz, zB = -S.s * (wg * .9 - .5), y0 = PIER.h, y1 = dk(gu), L = Math.abs(zB - zA);
    const pl = add(p, new THREE.BoxGeometry(.95, .07, Math.hypot(L, y1 - y0)), M.deck, S.gx, (y0 + y1) / 2 - .02, (zA + zB) / 2); pl.rotation.x = -Math.sign(zB - zA) * Math.atan2(y1 - y0, L);
    for (const dx of [-.45, .45]) line(p, [S.gx + dx, y0 + .7, zA], [S.gx + dx, y1 + .7, zB], .025, M.rope); }
  // 상인
  const mm = MERCH[S.m], f = figure({ coat: mm.coat, hatC: mm.hatC, hat: mm.hat }); f.position.set(S.gx + 1.25, dk(stU), -S.s * .35); f.rotation.y = S.s > 0 ? Math.PI / 2 : -Math.PI / 2; p.add(f);
  return { p, f, fx, sol: sol.map(([x, z, r]) => { const q = fromArm(S.k, S.cx + x, S.cz + z); return { x: q[0], z: q[1], r }; }).concat([{ ...(() => { const q = fromArm(S.k, S.cx + S.gx + 1.25, S.cz - S.s * .35); return { x: q[0], z: q[1] }; })(), r: .3 }]) };
}
SEA.market0 = (I, g) => {
  const M = mats(), fl = new THREE.Group(); g.add(fl); const P = PIER, solids = [], ships = [], npcs = [], fxs = [];
  // 부두: 가운데 네모 + 네 갈래 잔교. 판자 위 + 통 부표 + 말뚝
  add(fl, new THREE.BoxGeometry(P.hub * 2, .16, P.hub * 2), M.deck, 0, P.h - .08, 0);
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { add(fl, new THREE.CylinderGeometry(.16, .18, 2.6, 7), M.hullDark, x * (P.hub - .2), P.h - .3, z * (P.hub - .2), 0, { uv: false }); barrelM(fl, x * 2.5, -.15, z * 2.5, .45, 1.1, null, x * z > 0 ? .4 : 1.2); }
  for (let k = 0; k < 4; k++) { const arm = new THREE.Group(); arm.rotation.y = k * Math.PI / 2; fl.add(arm); const L = P.end - P.hub + .2;
    add(arm, new THREE.BoxGeometry(L, .14, P.w * 2), M.deck, P.hub + L / 2 - .1, P.h - .07, 0);
    for (let x = P.hub + 1.5; x < P.end; x += 3.2) for (const s of [-1, 1]) { add(arm, new THREE.CylinderGeometry(.13, .15, 2.4, 7), M.hullDark, x, P.h - .2, s * (P.w - .1), 0, { uv: false }); }
    for (let x = P.hub + 2.5; x < P.end; x += 4.5) barrelM(arm, x, -.25, 0, .4, 1.4, null, Math.PI / 2);
    // 끝 사다리
    for (const s of [-1, 1]) line(arm, [P.end, P.h + .6, s * .4], [P.end + 1.8, -1, s * .4], .04, M.hullDark); for (let i = 1; i < 5; i++) { const u = i / 5; add(arm, new THREE.BoxGeometry(.06, .06, .8), M.hullDark, P.end + 1.8 * u, P.h + .6 - u * 2.22 - .3, 0, 0, { uv: false }); }
    // 등불 기둥
    const pole = add(arm, new THREE.BoxGeometry(.1, 2.6, .1), M.hullDark, P.end - .4, P.h + 1.3, P.w - .15, 0, { uv: false }); const lg = glow('#ffc070', 1.2, .9); lg.position.set(P.end - .4, P.h + 2.5, P.w - .15); arm.add(lg); fxs.push(lg);
    const lg2 = glow('#ffb060', 1, .9); lg2.position.set(P.hub + 1, P.h + 2.3, -P.w + .15); arm.add(lg2); add(arm, new THREE.BoxGeometry(.1, 2.4, .1), M.hullDark, P.hub + 1, P.h + 1.2, -P.w + .15, 0, { uv: false }); fxs.push(lg2); }
  // 촌장 오두막
  { const hut = new THREE.Group(); hut.position.set(-3.0, P.h, -3.1); fl.add(hut); add(hut, new THREE.BoxGeometry(2.6, 2.1, 2.0), M.hull, 0, 1.05, 0); const rf = new THREE.Mesh(new THREE.ConeGeometry(2.4, 1.3, 4), photoMat('thatch', { a: [.11, .085, .055], m: 1.2 })); rf.rotation.y = Math.PI / 4; rf.scale.set(1.15, 1, .85); rf.position.y = 2.75; sh(rf); hut.add(rf);
    const w = new THREE.Mesh(new THREE.PlaneGeometry(.6, .45), new THREE.MeshBasicMaterial({ color: '#ffc070' })); w.position.set(.6, 1.3, 1.01); hut.add(w); const d = new THREE.Mesh(new THREE.PlaneGeometry(.7, 1.4), M.hullDark); d.position.set(-.5, .7, 1.01); hut.add(d);
    solids.push({ x: -3.6, z: -3.1, r: 1.0 }, { x: -2.4, z: -3.1, r: 1.0 }); }
  // 요리사 솥
  let steam; { const ck = new THREE.Group(); ck.position.set(2.6, P.h, 3.4); fl.add(ck); add(ck, new THREE.CylinderGeometry(.7, .8, .5, 10), M.rock, 0, .25, 0, 0, { uv: false }); add(ck, new THREE.CylinderGeometry(.5, .42, .5, 12, 1, true), M.iron, 0, .75, 0, 0, { uv: false });
    const fire = glow('#ff7a30', 1.4, 1); fire.position.set(0, .45, 0); ck.add(fire); fxs.push(fire); steam = puffs(8, '#e8e4dc'); steam.position.set(0, 1.0, 0); ck.add(steam);
    add(ck, new THREE.BoxGeometry(1.4, .7, .6), M.hull, -1.4, .35, 0); barrelM(ck, -1.4, .7, .9, .25, .6); solids.push({ x: 2.6, z: 3.4, r: .85 }, { x: 1.2, z: 3.4, r: .5 }); }
  // 가운데 깃대
  const fm = mast(fl, 0, P.h, 0, 9); solids.push({ x: 0, z: 0, r: .3 }); const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.4, .8, 4, 2), cloth('#e8e0c8')); flag.position.set(.7, 8.4, 0); fm.add(flag);
  // 배 여덟 척
  for (const S of SHIPS) { const r = merchantShip(S, M, fl); ships.push(r); npcs.push(r.f); solids.push(...r.sol); }
  // 깃대 꼭대기에서 배 돛대로 줄등
  const lights = []; for (const S of SHIPS) { const mu = .58, ax = S.cx + (mu - .5) * S.L, [tx, tz] = fromArm(S.k, ax, S.cz), ty = deckY(S, mu) + 6.5;
    for (let k = 1; k < 10; k++) { const u = k / 10, l = glow(k % 2 ? '#ffd080' : '#ff9a60', .7, 1); l.position.set(tx * u, 8.6 + (ty - 8.6) * u - Math.sin(u * Math.PI) * 1.6, tz * u); fl.add(l); lights.push(l); } }
  const chief = figure({ coat: MERCH.chief.coat, hatC: MERCH.chief.hatC, hat: 'hood', staff: true }); chief.position.set(-1.3, P.h, -1.5); fl.add(chief); npcs.push(chief);
  const cook = figure({ coat: MERCH.cook.coat, hatC: MERCH.cook.hatC }); cook.position.set(2.4, P.h, 2.2); fl.add(cook); npcs.push(cook);
  const lt = new THREE.PointLight('#ffb060', 8, 40, 1.4); lt.position.set(0, 5, 0); fl.add(lt);
  const _v = new THREE.Vector3();
  return { fl, solids, spots: MSPOTS, tick: t => {
    ships.forEach((r, i) => { r.p.position.y = Math.sin(t * 1.1 + i * 1.3) * .03; r.p.rotation.x = Math.sin(t * .9 + i) * .008; r.p.userData.flag && (r.p.userData.flag.rotation.y = Math.sin(t * 2 + i) * .35);
      for (const e of r.fx) { if (e.spark) e.spark.intensity = Math.random() < .06 ? 3 + Math.random() * 3 : e.spark.intensity * .8; else if (e.smoke) e.smoke.userData.tick(t, .3, 2.5, 1, 3, .35); else if (e.material) e.material.opacity = .75 + .25 * Math.sin(t * 7 + i); } });
    npcs.forEach((f, i) => { f.userData.idle(t, i); if (PL) { f.getWorldPosition(_v); const dx = PL.x - _v.x, dz = PL.z - _v.z; if (dx * dx + dz * dz < 36) { const par = f.parent.getWorldQuaternion(new THREE.Quaternion()), py = new THREE.Euler().setFromQuaternion(par, 'YXZ').y, want = Math.atan2(-dz, dx) - py;
        let d = want - f.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); f.rotation.y += d * .08; } } });
    lights.forEach((l, i) => l.material.opacity = .75 + .25 * Math.sin(t * 2.5 + i * .7)); fxs.forEach((l, i) => l.material.opacity = .8 + .2 * Math.sin(t * 6 + i * 2)); flag.rotation.y = Math.sin(t * 2) * .3; steam.userData.tick(t, .3, 2.2, 1.1, 3, .4); } };
};
// isle.js에서 부르는 입구들
export function dressSite(I, ctx) { const f = BUILD[I.site.id]; if (!f) return; let r = {}; try { r = f(I, ctx.g, ctx.H, ctx.gather) || {}; } catch (e) { console.error('site', I.site.id, e); } I.spots = r.spots || []; for (const s of r.solids || []) ctx.solids.push(s); if (r.tick) ctx.g.userData.siteTick = r.tick; if (r.bolt) ctx.g.userData.bolt = r.bolt; }
export function seaSite(I) { const g = new THREE.Group(); g.position.set(I.x, 0, I.z); const f = SEA[I.site.id]; let r = {}; try { r = f ? f(I, g) : {}; } catch (e) { console.error('site', I.site.id, e); } I.spots = r.spots || [];
  g.userData.siteTick = (t, dt, R) => { if (r.fl) r.fl.position.y = -(I.lift || 0); try { r.tick && r.tick(t, dt, R); } catch (e) { r.tick = null; console.error('site tick', I.site.id, e); } }; return { g, palms: [], lh: null, solids: (r.solids || []).map(o => ({ x: I.x + o.x, z: I.z + o.z, r: o.r })), gather: [] }; }
export const deckH = (I, lx, lz) => I.site.id === 'market0' ? marketH(lx, lz) : -4;
export const isClearOf = (I, x, z) => !I.site || !I.site.clear || I.site.clear.every(([cx, cz, r]) => Math.hypot(x - cx, z - cz) > r);

// ——————————————————— 게임 쪽: 발견·해결·재방문·위험·지도·일지 ———————————————————
export const SITE_ITEMS = { herb: '약초', jelly: '해파리 젤', mineral: '희귀 광물', whalebone: '고래뼈', tear: '고래 눈물', part: '통신탑 부품', mask: '방독 마스크', antidote: '해독제', calib: '자기 교정기', pass: '곳간단 통행증', lens: '렌즈', battery: '배터리', boltwood: '벼락목', ember: '불씨', starmetal: '별쇠조각', relic: '유물' };
const JOURNAL = {
  wreck0: ['보급선 「물새호」 항해일지', '새벽호가 쪼개지던 밤, 물새호는 등대 신호를 따라가라는 명령을 받았다. 신호는 일곱 갈래로 흩어졌다.'],
  green1: ['온실 짓는 법', '유리 박공 아래 흙을 돋우면 겨울에도 씨감자가 싹을 틔운다. 곳간단은 이 온실로 바다의 식량을 쥐었다.'],
  ranch1: ['목동의 이야기', '"닭 열 마리 중 셋은 곳간단 몫이오. 등대가 하나씩 켜질 때마다 그놈들 배가 줄어든다는 소문이 있소."'],
  herb2: ['약초꾼의 표', '잎맥이 붉은 것은 독초. 꽃이 이삭으로 달리고 잎이 둥근 것은 해독에 쓴다. 해독제 = 약초 2 + 빗물 1'],
  plague2: ['방역 기록', '승객 열둘이 잠드는 병에 걸렸다. 깊은 바다에서 올라온 안개 탓이라 적혀 있다. 마스크 짓는 법 = 돛천 2 + 해파리 젤 1'],
  helm3: ['조타실의 해도', '암초 미로의 물길은 아침과 저녁에 열린다. 키를 단단히 매면 좁은 물길도 빠져나갈 수 있다.'],
  falls4: ['구름 위 항로', '폭포가 닿는 구름 위로 거꾸로 흐르는 바다가 있다는 말이 있다. 번개 해역의 바람은 그쪽에서 내려온다.'],
  patrol5: ['순찰 일지', '흑조단은 밤마다 안개 속 유령선을 피해 다닌다. 부표를 이어 물길을 표시하면 방향을 잃지 않는다.'],
  vent6: ['열수 에너지', '바다 밑 굴뚝에서 솟는 뜨거운 물은 기관을 쉬지 않고 돌릴 만큼 뜨겁다. 검은 광물은 엔진 축에 쓴다.'],
  bone6: ['고래뼈 쉼터', '이 뼈의 주인은 신의 영토가 잠기던 날 함께 가라앉았다고 노인들은 말한다.'],
  dock1: ['곳간단의 곳간', '곳간단은 씨앗의 바다 식량을 거의 다 쥐고 있다. 통행증을 보이면 값을 받고 식량을 내준다.'],
  ruin3: ['옛 등대의 렌즈', '이 등대는 일곱 등대보다 먼저 세워졌다. 렌즈 함 밑에 암초 미로의 물길이 새겨져 있었다.'],
  rodtower4: ['피뢰탑 기록', '번개를 모아 배터리에 담는다. 배에 피뢰침을 세우면 번개 폭풍 속에서도 버틸 수 있다.'],
  tree4: ['벼락목', '벼락을 맞고도 선 나무는 쇠처럼 단단하다. 갈라진 틈의 불씨는 벼락이 친 직후에만 살아난다.'],
  meteor: ['별쇠', '하늘에서 떨어진 쇠는 녹슬지 않는다. 기관과 장비를 단단하게 만든다.'],
  city6: ['옛 도시 메모', '새벽호보다 훨씬 전, 이 바다 밑에는 사람이 살았다. 그들은 신의 영토를 지키려 일곱 불을 밝혔다.'],
  mirage: ['새벽호의 진실(조각)', '"신호를 끊은 것은 배 안의 누군가였다." 찢긴 일지의 마지막 줄이다.'],
  ghost5: ['유령선 선장의 일지', '"우리는 새벽호의 신호를 따라왔다가 이 안개에 갇혔다. 일곱 불을 다시 켜는 자만이 우리를 풀어 줄 것이다."'],
  vortex: ['소용돌이의 길', '세계의 끝을 도는 물살은 반대편 끝으로 이어진다. 튼튼한 배만 살아 나온다.'],
  market0: ['난파 마을', '새벽호와 함께 떠밀려 온 사람들이 배 조각을 이어 마을을 만들었다. 첫 의뢰를 마쳤다.'],
  scrap3: ['기관 설계도', '고철 시장 장인이 넘겨준 설계. 바람 없이도 깊은 바다를 건널 수 있다.'],
  smug5: ['해적선 설계도', '흑조단의 쾌속선. 언젠가 배를 다시 지을 때 쓸 수 있다.'],
  hermit: ['은둔자의 말', '서쪽 끝 신기루 섬은 새벽이 오기 직전에만 발을 디딜 수 있다.'],
  hermit2: ['은둔자의 말 (둘)', '새벽호는 표류한 것이 아니다. 누군가 일부러 신호를 끊었다. 이름은 유령선 선장실에 있다.'],
  whale: ['고래 길목', '고래는 해류의 가장 빠른 줄기를 따라 돈다. 뒤를 따르면 배가 절로 빨라진다.'],
  jelly2: ['해파리의 낮과 밤', '낮에는 무리가 흩어져 젤을 건질 수 있다. 밤에는 빛을 내며 뭉쳐 다가오는 것을 쏜다.'],
};
export function siteIcon(type, dot) {
  if (type === 'herb') { dot('#2a5a2a', 3, 6, 10, 7); dot('#5aa04a', 4, 5, 8, 4); dot('#c86aa8', 7, 2, 2, 4); }
  if (type === 'jelly') { dot('#6a4a9a', 3, 4, 10, 8); dot('#c8a0e8', 4, 5, 8, 5); dot('#f0e0ff', 5, 6, 3, 2); }
  if (type === 'mineral') { dot('#1a1414', 4, 4, 8, 9); dot('#3a3030', 5, 4, 5, 4); dot('#ff7a2a', 9, 7, 2, 3); dot('#ffc070', 6, 10, 2, 1); }
  if (type === 'whalebone') { dot('#c4b496', 2, 6, 12, 4); dot('#f2ead6', 3, 6, 10, 2); dot('#c4b496', 1, 4, 3, 8); dot('#c4b496', 12, 4, 3, 8); }
  if (type === 'tear') { dot('#3a6aa8', 6, 3, 4, 10); dot('#8ac8f0', 7, 5, 2, 5); dot('#e8f8ff', 7, 6, 1, 2); }
  if (type === 'part') { dot('#3a3a40', 3, 3, 10, 10); dot('#8a8a94', 5, 5, 6, 6); dot('#3a3a40', 7, 7, 2, 2); dot('#c8a040', 2, 7, 2, 2); }
  if (type === 'mask') { dot('#2a2a2a', 3, 4, 10, 8); dot('#5a5a50', 4, 5, 8, 5); dot('#9ab0a0', 4, 6, 3, 2); dot('#9ab0a0', 9, 6, 3, 2); dot('#1a1a1a', 6, 10, 4, 3); }
  if (type === 'antidote') { dot('#2a4a3a', 5, 2, 6, 2); dot('#4a8a6a', 4, 4, 8, 10); dot('#9ae0b0', 5, 6, 3, 5); }
  if (type === 'pass') { dot('#c8b890', 3, 3, 10, 10); dot('#8a1e1e', 5, 5, 6, 3); dot('#3a2a1a', 5, 10, 6, 1); }
  if (type === 'lens') { dot('#8ab8d8', 3, 3, 10, 10); dot('#d8f0ff', 5, 4, 4, 4); dot('#4a6a8a', 3, 12, 10, 1); }
  if (type === 'battery') { dot('#2a3040', 4, 3, 8, 11); dot('#4a8aff', 5, 6, 6, 6); dot('#c8c8c8', 6, 1, 4, 2); }
  if (type === 'boltwood') { dot('#1a1210', 1, 6, 14, 4); dot('#3a2a20', 2, 6, 12, 1); dot('#ff8a30', 9, 8, 3, 1); }
  if (type === 'ember') { dot('#3a1006', 4, 6, 8, 8); dot('#ff6a18', 5, 7, 6, 5); dot('#ffd080', 7, 8, 2, 2); }
  if (type === 'starmetal') { dot('#2a2a3a', 3, 4, 10, 9); dot('#9aa8c8', 4, 5, 6, 4); dot('#e8f0ff', 6, 6, 2, 1); }
  if (type === 'relic') { dot('#5a4a2a', 4, 2, 8, 12); dot('#a8945a', 5, 3, 6, 4); dot('#3a2e1a', 6, 9, 4, 3); }
  if (type === 'calib') { dot('#6a5020', 3, 3, 10, 10); dot('#d8d0b0', 4, 4, 8, 8); dot('#c02020', 7, 4, 2, 4); dot('#202020', 7, 8, 2, 4); }
}

export function createSites(X) {
  const { WRLD, INV, INAME, GNAME, RECIPES, ST, ship, ATM, toast, sfx, renderBag, fadeDo } = X;
  Object.assign(INAME, SITE_ITEMS); Object.assign(GNAME, { herb: '약초' }); for (const k in SITE_ITEMS) if (INV[k] == null) INV[k] = 0;
  // 저장: 시드마다 발견(d)·해결(s)·재방문 시각(c)·일지(j)·깃발(f)
  let SV = { seed: WRLD.seed, d: [], s: [], c: {}, j: [], f: {} };
  try { const s = JSON.parse(localStorage.getItem('drift-sites')); if (s && s.seed === WRLD.seed) SV = Object.assign(SV, s); } catch (e) {}
  const save = () => { try { localStorage.setItem('drift-sites', JSON.stringify(SV)); } catch (e) {} };
  const D = new Set(SV.d), SOL = new Set(SV.s), J = new Set(SV.j);
  const now = () => ATM.st.day + ATM.st.p;                      // 게임 날짜(하루 = 6분)
  const cool = (id, days) => now() - (SV.c[id] ?? -9) >= days, coolLeft = (id, days) => Math.max(0, days - (now() - (SV.c[id] ?? -9))), stamp = id => { SV.c[id] = now(); save(); };
  const solve = id => { SOL.add(id); SV.s = [...SOL]; stamp(id); };
  const note = id => { if (JOURNAL[id] && !J.has(id)) { J.add(id); SV.j = [...J]; save(); setTimeout(() => toast('일지에 적었어요 · ' + JOURNAL[id][0]), 1800); } };
  const give = (o, msg) => { const got = []; for (const [k, v] of Object.entries(o)) { if (!v) continue; INV[k] = (INV[k] || 0) + v; got.push((INAME[k] || k) + ' +' + v); } toast((msg ? msg + ' · ' : '') + got.join(' · ')); sfx.ding(); renderBag(); };
  const hurt = (n, msg) => { ST.hp = Math.max(1, ST.hp - n); if (msg) toast(msg); sfx.burst(.3, 400, 120, .5); };
  const night = () => ATM.st.p >= .58 && ATM.st.p < .97, lowTide = () => ATM.st.p < .12 || (ATM.st.p >= .4 && ATM.st.p < .6);
  const RT = { night, lowTide };
  // 새 제작법(일지에서 배움)
  RECIPES.push({ id: 'antidote', name: '해독제', need: { herb: 2, water: 1 }, desc: '독과 가스를 한동안 막아요 · 약초꾼의 표가 있어야 해요', can: () => J.has('herb2'), make() { INV.antidote++; } });
  RECIPES.push({ id: 'mask', name: '방독 마스크', need: { cloth: 2, jelly: 1 }, desc: '가스 피해를 크게 줄여요 · 방역 기록이 있어야 해요', can: () => J.has('plague2') && !INV.mask, make() { INV.mask++; } });
  const P = { prot: 0 };                                          // 해독제 효과가 남은 시간
  const poison = (dps, dt, what) => { if (P.prot > 0) return; if (INV.antidote > 0) { INV.antidote--; P.prot = 40; toast('해독제를 마셨어요 · 한동안 ' + what + '을 견뎌요'); renderBag(); return; } ST.hp = Math.max(1, ST.hp - dps * (INV.mask ? .15 : 1) * dt); };
  const siteOf = I => I && I.site, near = (it, x, z, pad) => Math.hypot(it.x - x, it.z - z) < it.r + pad;
  const islets = () => X.islets().filter(it => it.I.site);
  const spotW = (it, s) => ({ x: it.I.x + s.x, z: it.I.z + s.z });
  const local = { tearCd: 0, followT: 0, msgT: 0, puzzle: null };

  local.met = { next: SV.f.metNext ?? -1, ready: SV.f.metReady ?? 1, heat: 0, fallT: -1 }; local.treeT = -99; local.rodT = 0; local.tNow = 0;
  RT.boom = k => sfx.burst(k, 200, 60, 1.1);
  RT.treeStrike = t => { local.treeT = t; local.treeHit = true; };
  RT.meteor = t => { const m = local.met; return { fall: m.fallT < 0 ? -1 : (t - m.fallT) / 2.5, heat: m.heat }; };
  // —— 장소마다 행동 버튼 —— hp: 내 위치, onFoot: 걷는 중
  function act(it, hp, onFoot) {
    const I = it.I, S = I.site, id = S.id, first = !SOL.has(id), R = X.S, mode = X.mode();
    const atSpot = (r = 2) => (I.spots || []).find(s => { const p = spotW(it, s); return Math.hypot(p.x - hp.x, p.z - hp.z) < r; });
    const rest = (days) => first ? '' : cool(id, days) ? '' : Math.ceil(coolLeft(id, days) * 6) + '분 뒤 다시';
    switch (id) {
      case 'wreck0': { if (!onFoot) return null; const sp = atSpot(2.2); if (!sp) return null; const k = 'w0:' + sp.n, done = SV.f[k];
        if (done && !cool(k, .5)) return { label: '뒤졌어요', sub: sp.n + ' · ' + Math.ceil(coolLeft(k, .5) * 6) + '분 뒤', ready: false, run: null };
        return { label: '뒤지기', sub: sp.n, ready: true, run: () => { SV.f[k] = 1; stamp(k); if (Math.random() < .2) hurt(6, '갑판이 꺼졌어요 · 체력 -6');
          const n = Object.keys(SV.f).filter(q => q.startsWith('w0:')).length;
          if (!SOL.has(id) && n >= 3) { solve(id); give({ part: 1, rope: 2, plank: 2 }, '창고 깊숙한 곳에서 통신탑 부품을 찾았어요'); note(id); }
          else give(sp.n === '쏟아진 짐' ? { plank: 2, seed: 1 } : sp.n === '선미 창고' ? { rope: 1, barrel: 1, water: 1 } : { cloth: 1, iron: 1 }, sp.n); } }; }
      case 'green1': { if (!onFoot) return null; const sp = atSpot(2); if (!sp) return null; const r = rest(.5); if (r) return { label: '온실', sub: r, ready: false, run: null };
        const pa = local.patrolA, ma = Math.atan2(hp.z - I.z, hp.x - I.x), seen = pa != null && Math.abs(Math.atan2(Math.sin(ma - pa), Math.cos(ma - pa))) < 1.25;
        return { label: '씨앗 챙기기', sub: seen ? '감시선이 이쪽을 봐요!' : '감시선이 섬 건너편에 있어요', ready: true, run: () => {
          if (seen) { hurt(15, '감시선에 들켰어요 · 곳간단이 돌을 던져요 · 체력 -15'); stamp(id); return; }
          if (first) { solve(id); give({ seed: 5, potato: 2 }, '씨앗 묶음을 챙겼어요'); note(id); } else { stamp(id); give({ seed: 2, potato: 1 }); } } }; }
      case 'herb2': { if (!onFoot) return null; const sp = atSpot(2); if (!sp) return null;
        if (first) return { label: '독초 가려내기', sub: '약초 판별', ready: true, run: () => herbPuzzle() };
        const r = rest(.5); return r ? { label: '약초 건조대', sub: r, ready: false, run: null } : { label: '마른 약초 걷기', sub: '약초', ready: true, run: () => { stamp(id); give({ herb: 3 }); } }; }
      case 'plague2': { if (!onFoot) return null; const sp = atSpot(2.2); if (!sp) return null; const r = rest(.5); if (r) return { label: '방역선', sub: r, ready: false, run: null };
        return { label: first ? '방역 기록 찾기' : '약품 뒤지기', sub: INV.mask ? '마스크를 썼어요' : '가스가 짙어요', ready: true, run: () => { if (first) { solve(id); give({ antidote: 2, cloth: 1 }, '방역 기록과 약품을 찾았어요'); note(id); } else { stamp(id); give({ antidote: 1, fiber: 2 }); } } }; }
      case 'helm3': { const sp = atSpot(3); if (!sp) return null; if (!lowTide()) return { label: '물이 차 있어요', sub: '아침이나 저녁에 물이 빠져요', ready: false, run: null };
        const r = rest(1); if (r) return { label: '조타실', sub: r, ready: false, run: null };
        return { label: '조타실 뒤지기', sub: first ? '타륜과 키 부품' : '쇠붙이', ready: true, run: () => { if (first) { solve(id); ship.SH.stock.helm = (ship.SH.stock.helm || 0) + 1; ship.save(); give({ iron: 3, rope: 2 }, '키를 떼어 창고에 넣었어요'); note(id); } else { stamp(id); give({ iron: 2, plank: 1 }); } } }; }
      case 'falls4': { const sp = I.spots[0], c = { x: I.x + sp.sea.x, z: I.z + sp.sea.z }; if (Math.hypot(c.x - hp.x, c.z - hp.z) > sp.sea.r + (onFoot ? 0 : 6)) return null; const r = cool(id, .12);
        return { label: '물 받기', sub: r ? '깨끗한 물' : '물통을 비우는 중', ready: r, run: () => { if (!cool(id, .12)) return; if (first) { solve(id); note(id); } stamp(id); give({ water: 3 }, '하늘로 오르는 물을 받았어요'); } }; }
      case 'patrol5': { if (!onFoot) return null; const sp = atSpot(2.4); if (!sp) return null; const r = rest(1); if (r) return { label: '순찰선', sub: r, ready: false, run: null };
        const armed = ship.gear().weapon; return { label: '선실 뒤지기', sub: armed ? '무기가 있어요' : '잔당이 숨어 있어요', ready: true, run: () => {
          if (!armed && first) hurt(22, '해적 잔당이 덤벼들었어요 · 체력 -22');
          if (first) { solve(id); give({ calib: 1, iron: 2 }, '자기 교정기와 순찰 일지를 찾았어요'); note(id); } else { stamp(id); give({ iron: 1, rope: 1 }); } } }; }
      case 'bone6': { if (!onFoot) return null; const sp = atSpot(2.4); if (!sp) return null;
        if (sp.n === '두개골') { const r = rest(.6); return r ? { label: '고래뼈', sub: r, ready: false, run: null } : { label: '뼈 떼어 내기', sub: '고래뼈', ready: true, run: () => { if (first) { solve(id); note(id); } else stamp(id); give({ whalebone: first ? 3 : 2 }); } }; }
        const rr = SV.c['bone:rest'] == null || now() - SV.c['bone:rest'] > .5; return { label: '쉬기', sub: rr ? '뼈 아래 그늘' : '조금 전에 쉬었어요', ready: rr && ST.hp < 100, run: () => { stamp('bone:rest'); fadeDo(() => { ST.hp = 100; }, '고래뼈 아래에서 쉬었어요 · 체력이 찼어요'); } }; }
      case 'whale': { if (onFoot) return null; const w = local.whaleNear; if (!w || w.d > 18) return null;
        return { label: '고래 따라가기', sub: local.followT > 0 ? '해류를 타는 중' : '빠른 해류', ready: local.followT <= 0, run: () => { local.followT = 25; if (first) { solve(id); note(id); }
          if (cool('tear', 1)) { stamp('tear'); setTimeout(() => give({ tear: 1 }, '고래가 남긴 눈물이 반짝여요'), 5000); } toast('고래 뒤를 따라가요 · 배가 빨라져요'); sfx.whoosh(); } }; }
      case 'ranch1': { if (onFoot || !near(it, R.x, R.z, 10)) return null; const r = rest(.5); if (r) return { label: '바다 목장', sub: r, ready: false, run: null };
        return { label: first ? '목동과 이야기' : '목장 일 돕기', sub: first ? '새끼 가금류·물고기' : '달걀·생선', ready: true, run: () => { if (first) { solve(id); give({ egg: 3, fish: 3 }, '목동이 새끼 닭과 치어를 나눠 줬어요'); note(id); } else { stamp(id); give({ egg: 2, fish: 2 }); } } }; }
      case 'jelly2': { if (onFoot || !near(it, R.x, R.z, 0)) return null; if (night()) return { label: '해파리가 빛나요', sub: '밤엔 위험해요 · 낮에 오세요', ready: false, run: null };
        const r = rest(.3); if (r) return { label: '해파리 젤', sub: r, ready: false, run: null };
        return { label: '해파리 젤 건지기', sub: mode > .2 ? '배를 멈춰야 해요' : '그물로 살살', ready: mode < .2, run: () => { if (mode > .2) return; if (first) { solve(id); note(id); } else stamp(id); give({ jelly: first ? 3 : 2 }); } }; }
      case 'vent6': { if (onFoot || !near(it, R.x, R.z, 4)) return null; const r = rest(.4); if (r) return { label: '열수구', sub: r, ready: false, run: null };
        return { label: '광물 건지기', sub: mode > .2 ? '배를 멈춰야 해요' : '선체 -5', ready: mode < .2, run: () => { if (mode > .2) return; ship.SH.hp = Math.max(0, ship.SH.hp - 5); ship.save(); if (first) { solve(id); note(id); give({ mineral: 2 }, '뜨거운 굴뚝에서 검은 광물을 떼어 냈어요'); } else { stamp(id); give({ mineral: 1 }); } } }; }
      case 'dock1': { const sp = I.spots[0], c = { x: I.x + sp.sea.x, z: I.z + sp.sea.z }; if (Math.hypot(c.x - hp.x, c.z - hp.z) > (onFoot ? 3 : sp.sea.r)) return null;
        const armed = ship.gear().weapon, pass = INV.pass > 0;
        if (pass) { const r = cool('dock:buy', .3); return { label: '통행증 보이기', sub: r ? '판자 3 → 감자·마른 생선' : '곳간이 비었어요', ready: r && INV.plank >= 3, run: () => { if (INV.plank < 3) return; INV.plank -= 3; stamp('dock:buy'); if (first) { solve(id); note(id); } give({ potato: 4, dryfish: 2 }, '곳간단이 식량을 내줬어요'); } }; }
        if (armed) { const r = rest(1); return r ? { label: '곳간단 선착장', sub: r, ready: false, run: null } : { label: '약탈하기', sub: '들키면 추격전', ready: true, run: () => { if (first) { solve(id); note(id); } else stamp(id);
          give({ potato: 6, dryfish: 3, seed: 2, barrel: 1 }, '창고를 털었어요'); setTimeout(() => { ship.SH.hp = Math.max(0, ship.SH.hp - 15); ship.save(); toast('곳간단 배가 쫓아와 들이받았어요 · 선체 -15'); sfx.burst(.6, 300, 90, .8); }, 2600); } }; }
        return { label: '곳간단 선착장', sub: '무기나 통행증이 필요해요', ready: false, run: null }; }
      case 'ruin3': { if (!onFoot) return null; const sp = atSpot(2.2); if (!sp) return null; if (!first) { const r = rest(1); return r ? { label: '톱니 장치', sub: r, ready: false, run: null } : { label: '렌즈 조각 줍기', sub: '렌즈', ready: true, run: () => { stamp(id); give({ lens: 1, iron: 1 }); } }; }
        return { label: '톱니 맞추기', sub: '세 바퀴의 표시를 위로', ready: true, run: gearPuzzle }; }
      case 'rodtower4': { if (!onFoot) return null; const sp = atSpot(2.2); if (!sp) return null; const r = rest(.5); if (r) return { label: '축전기', sub: r, ready: false, run: null };
        return { label: '배터리 충전', sub: first ? '피뢰침도 떼어 가요' : '배터리', ready: true, run: () => { if (first) { solve(id); ship.SH.stock.rod = (ship.SH.stock.rod || 0) + 1; ship.save(); give({ battery: 2 }, '배터리를 채우고 피뢰침 하나를 창고에 넣었어요'); note(id); } else { stamp(id); give({ battery: 1 }); } } }; }
      case 'tree4': { if (!onFoot) return null; const sp = atSpot(2.6); if (!sp) return null; const win = local.tNow - local.treeT < 5; const r = rest(.4); if (r) return { label: '거목', sub: r, ready: false, run: null };
        return { label: win ? '불씨 채취' : '번개를 기다려요', sub: win ? '지금! 불씨가 살아 있어요' : '벼락 직후에만 · 너무 가까우면 맞아요', ready: win, run: () => { if (local.tNow - local.treeT >= 5) return; if (first) { solve(id); note(id); give({ boltwood: 2, ember: 1 }, '벼락목과 불씨를 얻었어요'); } else { stamp(id); give({ boltwood: 1, ember: 1 }); } } }; }
      case 'meteor': { if (!onFoot) return null; const sp = atSpot(2.6); if (!sp) return null; const m = local.met;
        if (m.heat > .25) return { label: '너무 뜨거워요', sub: '식을 때까지 기다려요', ready: false, run: null };
        if (!m.ready) return { label: '운석', sub: '다음 별똥은 ' + Math.max(1, Math.ceil((m.next - now()) * 6)) + '분 뒤', ready: false, run: null };
        return { label: '별쇠조각 캐기', sub: '식은 운석', ready: true, run: () => { m.ready = false; SV.f.metReady = 0; save(); if (first) { solve(id); note(id); give({ starmetal: 2, stone: 3 }, '별쇠조각을 캤어요'); } else give({ starmetal: 1, stone: 2 }); } }; }
      case 'city6': { if (!onFoot) return null; const sp = atSpot(2.6); if (!sp) return null; if (!INV.mask) return { label: '돌 문', sub: '잠드는 가스 · 마스크가 필요해요', ready: false, run: null };
        const r = rest(.7); if (r) return { label: '돌 문', sub: r, ready: false, run: null };
        return { label: '입구 조사', sub: first ? '옛 도시의 흔적' : '유물', ready: true, run: () => { if (first) { solve(id); give({ relic: 2 }, '가라앉은 도시에서 유물을 건졌어요'); note(id); } else { stamp(id); give({ relic: 1 }); } } }; }
      case 'mirage': { if (!onFoot) return null; const sp = atSpot(2.2); if (!sp || !S.real) return null; const r = rest(1); if (r) return { label: '제단', sub: r, ready: false, run: null };
        return { label: '상자 열기', sub: first ? '새벽에만 닿는 상자' : '남은 것', ready: true, run: () => { if (first) { solve(id); give({ starmetal: 1, iron: 3, cloth: 2 }, '신기루 섬의 상자를 열었어요'); note(id); } else { stamp(id); give({ iron: 2 }); } } }; }
      case 'ghost5': { if (onFoot) return null; const gp = I.ghostPos; if (!night() || !gp || gp.v < .5 || Math.hypot(gp.x - hp.x, gp.z - hp.z) > 24) return null; const lamp = ship.gear().light, r = rest(1);
        if (r) return { label: '유령 함선', sub: r, ready: false, run: null };
        return { label: '유령선에 오르기', sub: lamp ? '등불을 들고' : '등불이 있어야 보여요', ready: !!lamp, run: () => { if (!ship.gear().light) return; fadeDo(() => { if (first) { solve(id); give({ iron: 4, cloth: 2, rope: 2 }, '유령선 선장실에서 보물과 기록을 찾았어요'); note(id); } else { stamp(id); give({ iron: 2, relic: 1 }); } }); } }; }
      case 'vortex': { if (onFoot) return null; const d = Math.hypot(I.x - hp.x, I.z - hp.z); if (d > I.R - 6) return null; const strong = ship.SH.armor || (ship.HULLS[ship.SH.hull] || {}).lv >= 3, r = rest(1);
        if (r) return { label: '소용돌이', sub: r, ready: false, run: null }; if (!strong) return { label: '소용돌이', sub: '튼튼한 배가 필요해요 (쇠 덧판)', ready: false, run: null };
        return { label: '소용돌이 타기', sub: ship.SH.hp < 40 ? '선체가 너무 상했어요' : '반대편 끝으로 · 선체 -20', ready: ship.SH.hp >= 40, run: () => { if (ship.SH.hp < 40) return; const C = WRLD.C, ph = Math.atan2(I.x - C.x, I.z - C.z) + Math.PI;
          fadeDo(() => { R.x = C.x + Math.sin(ph) * 3000; R.z = C.z + Math.cos(ph) * 3000; R.vx = R.vz = 0; ship.SH.hp = Math.max(0, ship.SH.hp - 20); ship.save(); if (first) { solve(id); note(id); } else stamp(id); }, '소용돌이가 배를 세계의 반대편으로 뱉어 냈어요 · 선체 -20'); } }; }
      case 'market0': { if (!onFoot) return null; let best = null, bd = 2.4; for (const m of MSPOTS) { const d = Math.hypot(I.x + m.x - hp.x, I.z + m.z - hp.z); if (d < bd) { bd = d; best = m; } }
        if (!best) return null; const mm = MERCH[best.id]; return { label: mm.job, sub: mm.name + ' · 거래', ready: true, run: () => openTrade('market0', best.id) }; }
      case 'scrap3': { const d = Math.hypot(I.x - hp.x, I.z - hp.z); if (d > I.R + (onFoot ? 2 : 12)) return null; return { label: '고철 시장', sub: '부품·설계도', ready: true, run: () => openTrade('scrap3') }; }
      case 'smug5': { const sp = I.spots[0], c = { x: I.x + sp.sea.x, z: I.z + sp.sea.z }; if (Math.hypot(c.x - hp.x, c.z - hp.z) > (onFoot ? 4 : sp.sea.r)) return null; return { label: '밀수 기지', sub: SV.f.smugIn ? '암시장' : '입장료 쇠붙이 3', ready: true, run: () => openTrade('smug5') }; }
      case 'hermit': { if (!onFoot) return null; const sp = atSpot(2.6); if (!sp) return null; return { label: '노인과 이야기', sub: '은둔자', ready: true, run: talkHermit }; }
    }
    return null;
  }
  // —— 톱니 퍼즐: 바퀴를 누르면 그 바퀴와 맞물린 이웃이 반대로 돈다. 표시 셋을 모두 위로(12번 안에) ——
  local.gear = null; RT.gearState = () => local.gear && local.gear.st;
  function gearPuzzle() { const st = [0, 0, 0], turn = (i, s = 1) => { st[i] = (st[i] + s + 6) % 6; if (i > 0) st[i - 1] = (st[i - 1] - s + 6) % 6; if (i < 2) st[i + 1] = (st[i + 1] - s + 6) % 6; };
    for (let k = 0; k < 4; k++) turn(Math.floor(Math.random() * 3)); if (st.every(v => !v)) turn(1);
    let best = 99; for (let a = 0; a < 6; a++) for (let b = 0; b < 6; b++) for (let c = 0; c < 6; c++) { const q = [(st[0] + a - b + 36) % 6, (st[1] - a + b - c + 36) % 6, (st[2] - b + c + 36) % 6]; if (q.every(v => !v)) best = Math.min(best, a + b + c); }
    const LIM = best + 6, G = local.gear = { st, n: 0 };
    openPanel('톱니 맞추기', '바퀴를 누르면 맞물린 옆 바퀴가 반대로 돌아요. 세 표시를 모두 위로 맞추세요. (가장 짧게 ' + best + '번)', () => st.map((v, i) => `<button class="sp-card" data-g="${i}"><canvas width="64" height="64" data-gear="${v}${i}"></canvas><span>${i + 1}번 바퀴</span></button>`).join('') + `<div class="sp-row"><span style="margin-right:auto;align-self:center">남은 횟수 ${LIM - G.n}</span></div>`, e => {
      const b = e.target.closest('button'); if (!b || b.dataset.g == null) return; turn(+b.dataset.g); G.n++; sfx.burst(.12, 600, 300, .25);
      if (st.every(v => !v)) { closePanel(); solve('ruin3'); give({ lens: 1, iron: 2 }, '톱니가 맞물리며 렌즈 함이 열렸어요'); note('ruin3'); revealZone(3); local.gear = null; return; }
      if (G.n >= LIM) { closePanel(); local.gear = null; toast('조각이 다시 흩어졌어요 · 처음부터 다시'); return; } return true; }, root => { for (const c of root.querySelectorAll('canvas[data-gear]')) { const [v, i] = c.dataset.gear.split('').map(Number), g = c.getContext('2d'); g.fillStyle = '#14101e'; g.fillRect(0, 0, 64, 64); g.save(); g.translate(32, 32); g.rotate(v * Math.PI / 3);
        g.fillStyle = '#8a6a30'; for (let k = 0; k < 12; k++) { g.save(); g.rotate(k / 12 * 6.283); g.fillRect(-4, -28, 8, 8); g.restore(); } g.beginPath(); g.arc(0, 0, 22, 0, 6.283); g.fill(); g.fillStyle = '#14101e'; g.beginPath(); g.arc(0, 0, 6, 0, 6.283); g.fill(); g.fillStyle = v ? '#ffe0a0' : '#9ae08a'; g.fillRect(-3, -20, 6, 12); g.restore(); } }); }
  function revealZone(k) { let n = 0; for (const s of WRLD.sites) if (s.k === k && !D.has(s.id)) { D.add(s.id); n++; } SV.d = [...D]; save(); X.reveal && X.reveal(WRLD.lh[k].x, WRLD.lh[k].z, 1300); setTimeout(() => toast('암초 지도를 옮겨 그렸어요' + (n ? ' · 장소 ' + n + '곳' : '')), 2400); }
  // —— 거래(시장 셋): 줄마다 내는 것 → 받는 것. 평판 = 해결한 장소 수 ——
  const rep = () => SOL.size;
  const stockGet = (k, n = 1) => { ship.SH.stock[k] = (ship.SH.stock[k] || 0) + n; ship.save(); };
  const revealSite = () => { const me = X.ctrl() === 'foot' ? X.F : X.S, cand = WRLD.sites.filter(s => READY.has(s.id) && !D.has(s.id)).sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z))[0];
    if (!cand) return '더 그릴 장소가 없어요'; D.add(cand.id); SV.d = [...D]; save(); X.reveal && X.reveal(cand.x, cand.z, 160); return '지도 조각 · ' + cand.name + '의 자리를 알았어요'; };
  const TRADE = {
    'market0:chief': { rows: [{ give: { fish: 3 }, get: { cloth: 3, seed: 3 }, once: 'q0', label: '첫 의뢰 · 생선 세 마리', after: () => note('market0') }, { give: { plank: 4, rope: 2 }, get: { pass: 1 }, label: '곳간단 통행증' }, { give: { plank: 2 }, get: { fish: 2, water: 2 }, label: '마을 일 돕기' }, { give: { wood: 5 }, get: { barrel: 1, fiber: 2 }, label: '땔감 나르기' }] },
    'market0:cook': { rows: [{ give: { fish: 3 }, get: { smoked: 2 } }, { give: { potato: 3 }, get: { baked: 3 } }, { give: { coconut: 2 }, get: { water: 3 } }, { give: { dryfish: 2 }, get: { water: 2, baked: 1 } }, { give: { barrel: 1, stone: 2, iron: 1 }, fn: () => { stockGet('smoker'); return ship.ITEMS.smoker.name + '을(를) 창고에 넣었어요'; }, label: ship.ITEMS.smoker.name + ' 만들어 주기' }] },
    'market0:fish': { rows: [{ give: { rope: 2 }, get: { fish: 3 } }, { give: { plank: 2 }, get: { fish: 2 } }, { give: { fish: 6 }, get: { iron: 2 } }, { give: { jelly: 2 }, get: { rope: 3 } }, { give: { fiber: 4, rope: 1 }, fn: () => { stockGet('trap'); return ship.ITEMS.trap.name + '을(를) 창고에 넣었어요'; }, label: ship.ITEMS.trap.name + ' 만들어 주기' }, { give: { wood: 2, rope: 2, fiber: 1 }, fn: () => { stockGet('fishspot'); return ship.ITEMS.fishspot.name + '을(를) 창고에 넣었어요'; }, label: ship.ITEMS.fishspot.name + ' 만들어 주기' }] },
    'market0:elec': { rows: [{ give: { iron: 3, rope: 1 }, get: { battery: 1 } }, { give: { boltwood: 1 }, get: { battery: 2 } }, { give: { battery: 1, iron: 2 }, get: { calib: 1 }, label: '자기 교정기' }, { give: { battery: 1 }, get: { iron: 3 }, label: '배터리 팔기' }, { give: { iron: 3, rope: 1 }, fn: () => { stockGet('rod'); return ship.ITEMS.rod.name + '을(를) 창고에 넣었어요'; }, label: ship.ITEMS.rod.name + ' 만들어 주기' }, { give: { iron: 2, battery: 1, lens: 1 }, fn: () => { stockGet('searchlight'); return ship.ITEMS.searchlight.name + '을(를) 창고에 넣었어요'; }, label: ship.ITEMS.searchlight.name + ' 만들어 주기' }] },
    'market0:wright': { rows: [{ give: { wood: 6 }, get: { plank: 2 } }, { give: { iron: 2 }, get: { plank: 3 } }, { give: { plank: 3 }, fn: () => { ship.SH.hp = Math.min(100, ship.SH.hp + 40); ship.save(); return '선체를 손봤어요 · ' + Math.round(ship.SH.hp) + '%'; }, label: '선체 수리 +40', can: () => ship.SH.hp < 100 }, { give: { plank: 3, wood: 2 }, fn: () => { stockGet('repair'); return ship.ITEMS.repair.name + '을(를) 창고에 넣었어요'; }, label: ship.ITEMS.repair.name + ' 만들어 주기' }, { give: { plank: 8, rope: 3, wood: 2 }, fn: () => { stockGet('dinghy'); return ship.ITEMS.dinghy.name + '을(를) 창고에 넣었어요'; }, label: ship.ITEMS.dinghy.name + ' 만들어 주기' }] },
    'market0:herb': { rows: [{ give: { herb: 2, water: 1 }, get: { antidote: 1 }, label: '해독제' }, { give: { cloth: 2, jelly: 1 }, get: { mask: 1 }, label: '방독 마스크' }, { give: { fish: 2 }, get: { herb: 1 } }, { give: { honey: 1 }, get: { antidote: 1 } }, { give: { plank: 2, fiber: 2, coconut: 1 }, fn: () => { stockGet('medkit'); return ship.ITEMS.medkit.name + '을(를) 창고에 넣었어요'; }, label: ship.ITEMS.medkit.name + ' 만들어 주기' }] },
    'market0:smith': { rows: [{ give: { stone: 5 }, get: { iron: 1 } }, { give: { mineral: 1 }, get: { iron: 5 } }, { give: { whalebone: 1 }, get: { iron: 3 } }, { give: { plank: 4 }, get: { iron: 1 } }, { give: { stone: 3, rope: 2 }, fn: () => { stockGet('anchor'); return ship.ITEMS.anchor.name + '을(를) 창고에 넣었어요'; }, label: ship.ITEMS.anchor.name + ' 만들어 주기' }, { give: { iron: 3, rope: 3, wood: 2 }, fn: () => { stockGet('winch'); return ship.ITEMS.winch.name + '을(를) 창고에 넣었어요'; }, label: ship.ITEMS.winch.name + ' 만들어 주기' }] },
    'market0:seed': { rows: [{ give: { coconut: 3 }, get: { seed: 2 } }, { give: { potato: 4 }, get: { seed: 3 } }, { give: { fish: 2 }, get: { seed: 1 } }, { give: { seed: 4 }, get: { coconut: 2 } }, { give: { plank: 2, fiber: 2 }, fn: () => { stockGet('planter'); return ship.ITEMS.planter.name + '을(를) 창고에 넣었어요'; }, label: ship.ITEMS.planter.name + ' 만들어 주기' }, { give: { plank: 1, fiber: 2, seed: 1 }, fn: () => { stockGet('flower'); return ship.ITEMS.flower.name + '을(를) 창고에 넣었어요'; }, label: ship.ITEMS.flower.name + ' 만들어 주기' }] },
    'market0:sail': { rows: [{ give: { fiber: 5 }, get: { cloth: 1 } }, { give: { fiber: 3 }, get: { rope: 1 } }, { give: { iron: 2 }, get: { cloth: 2 } }, { give: { coconut: 2 }, get: { fiber: 3 } }, { give: { wood: 4, rope: 2, cloth: 2 }, fn: () => { stockGet('mast'); return ship.ITEMS.mast.name + '을(를) 창고에 넣었어요'; }, label: ship.ITEMS.mast.name + ' 만들어 주기' }, { give: { wood: 4, cloth: 2 }, fn: () => { stockGet('tent'); return ship.ITEMS.tent.name + '을(를) 창고에 넣었어요'; }, label: ship.ITEMS.tent.name + ' 만들어 주기' }] },
    'market0:map': { rows: [{ give: { wood: 6 }, fn: revealSite, label: '지도 조각(가까운 장소 하나)' }, { give: { iron: 2 }, fn: revealSite, label: '지도 조각(가까운 장소 하나)' }, { give: { relic: 1 }, fn: () => [revealSite(), revealSite(), revealSite()].join(' · '), label: '유물 값 · 지도 조각 셋' }, { give: { plank: 3, cloth: 2 }, fn: () => { stockGet('chart'); return ship.ITEMS.chart.name + '을(를) 창고에 넣었어요'; }, label: ship.ITEMS.chart.name + ' 만들어 주기' }, { give: { wood: 8, rope: 3, plank: 2 }, fn: () => { stockGet('lookout'); return ship.ITEMS.lookout.name + '을(를) 창고에 넣었어요'; }, label: ship.ITEMS.lookout.name + ' 만들어 주기' }] },
    scrap3: { title: '폐선 고철 시장', sub: '수리 장인이 부품과 설계도를 팔아요. 설계도는 평판(해결한 장소 수)이 있어야 풀려요.', rows: [
      { give: { iron: 3 }, get: { plank: 4 } }, { give: { plank: 6 }, get: { iron: 2 } }, { give: { stone: 6 }, get: { iron: 1 } }, { give: { mineral: 1 }, get: { iron: 5 } }, { give: { battery: 1 }, get: { iron: 3 } },
      { give: { iron: 6, plank: 4 }, fn: () => { stockGet('helm'); return '키를 창고에 넣었어요'; }, label: '키(조타 강화) 설계·제작' },
      { give: { iron: 8, whalebone: 2 }, need: 3, fn: () => { ship.SH.armor = true; ship.save(); return '선체에 쇠 덧판을 대었어요'; }, label: '선체 쇠 덧판 시공', can: () => !ship.SH.armor },
      { give: { iron: 10, mineral: 2, starmetal: 1 }, need: 5, fn: () => { stockGet('engine'); return '기관을 창고에 넣었어요'; }, label: '기관 설계·제작', after: () => note('scrap3') } ] },
    smug5: { title: '해적 밀수 기지', sub: '흑조단의 암시장이에요. 여기서 사면 다른 바다 사람들이 좋아하지 않아요.', gate: { give: { iron: 3 }, flag: 'smugIn', label: '입장료' }, rows: [
      { give: { iron: 6, rope: 2 }, fn: () => { stockGet('harpoon'); return '작살대를 창고에 넣었어요'; }, label: '작살대' },
      { give: { iron: 10, mineral: 1 }, fn: () => { stockGet('cannon'); return '대포를 창고에 넣었어요'; }, label: '대포' },
      { give: { tear: 1 }, get: { iron: 8 } }, { give: { relic: 1 }, get: { starmetal: 1 } }, { give: { ember: 1, boltwood: 1 }, get: { cloth: 3, rope: 3 } },
      { give: { starmetal: 1 }, fn: () => { note('smug5'); return '해적선 설계도를 얻었어요'; }, label: '해적선 설계도', once: 'smugBp' } ] },
  };
  const has = o => Object.entries(o).every(([k, v]) => (INV[k] || 0) >= v), txt = o => Object.entries(o).map(([k, v]) => `<i class="${(INV[k] || 0) >= v ? 'have' : 'miss'}">${INAME[k] || k} ${v}</i>`).join(' ');
  function openTrade(id, who) { const T = TRADE[who ? id + ':' + who : id], mm = who && MERCH[who]; if (!D.has(id)) { D.add(id); SV.d = [...D]; save(); }
    openPanel(mm ? mm.job + ' · ' + mm.name : T.title, mm ? mm.line : T.sub + ' · 평판 ' + rep(), () => { if (T.gate && !SV.f[T.gate.flag]) return `<div class="sp-row" style="justify-content:flex-start;gap:12px"><span>${T.gate.label}: ${txt(T.gate.give)}</span><button class="go" data-gate="1" ${has(T.gate.give) ? '' : 'disabled'}>내고 들어가기</button></div>`;
      return T.rows.map((r, k) => { const done = r.once && SV.f[r.once], lock = r.need && rep() < r.need, can = !done && !lock && has(r.give) && (!r.can || r.can());
        return `<div class="sp-row" style="justify-content:space-between;border-top:1px solid rgba(255,255,255,.08);padding-top:6px"><span style="text-align:left">${r.label ? '<b style="font-weight:400;color:#ffe2b8">' + r.label + '</b> · ' : ''}${txt(r.give)} → ${r.get ? Object.entries(r.get).map(([q, v]) => (INAME[q] || q) + ' ' + v).join(' ') : ''}${lock ? ' <i class="miss">평판 ' + r.need + ' 필요</i>' : ''}</span><button data-row="${k}" ${can ? '' : 'disabled'}>${done ? '끝남' : '바꾸기'}</button></div>`; }).join(''); }, e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.gate) { if (!has(T.gate.give)) return; for (const [k, v] of Object.entries(T.gate.give)) INV[k] -= v; SV.f[T.gate.flag] = 1; save(); renderBag(); toast('해적이 길을 비켜 줬어요'); if (!SOL.has(id)) solve(id); return true; }
      if (b.dataset.row == null) return; const r = T.rows[+b.dataset.row]; if ((r.once && SV.f[r.once]) || (r.need && rep() < r.need) || !has(r.give) || (r.can && !r.can())) return;
      for (const [k, v] of Object.entries(r.give)) INV[k] -= v; if (r.once) { SV.f[r.once] = 1; save(); } if (!SOL.has(id)) solve(id);
      if (r.get) give(r.get, '거래했어요'); else { toast(r.fn()); sfx.ding(); renderBag(); } r.after && r.after(); return true; }); }
  // —— 은둔자: 이야기는 차례대로 열린다(순서를 건너뛰면 말해 주지 않는다) ——
  const HERMIT = [
    { need: () => true, say: '"…배가 또 하나 떠밀려 왔군. 앉게. 서쪽 끝에 보였다 사라지는 섬이 있지. 새벽이 오기 직전에만 발을 디딜 수 있다네."', after: () => note('hermit') },
    { need: () => WRLD.lit.size >= 1, wait: '"등대 하나라도 켜고 오게. 그 빛이 닿아야 할 이야기가 있어."', say: '"등대를 켰군. 그럼 하나 알려 주지." (노인이 손가락으로 모래에 지도를 그렸다)', fn: () => revealSite() },
    { need: () => WRLD.lit.size >= 3, wait: '"셋. 셋은 켜야 이 이야기를 들을 자격이 있지."', say: '"새벽호는 표류한 게 아닐세. 일곱 등대가 꺼지던 날, 누군가 일부러 신호를 끊었지. 그 이름은 유령선 선장실에 남아 있을 걸세."', after: () => note('hermit2') },
    { need: () => INV.tear > 0, wait: '"고래 눈물을 하나 구해다 주겠나? 고래 길목에서 고래를 따라가 보게."', say: '"고맙네. 이건 내가 젊을 때 운석 자리에서 주운 것이야." (고래 눈물을 건넸다)', fn: () => { INV.tear--; INV.starmetal = (INV.starmetal || 0) + 2; renderBag(); return '별쇠조각 +2'; } },
    { need: () => WRLD.lit.size >= 7, wait: '"이제 할 말은 다 했네. 일곱 빛이 다 켜지면 다시 오게."', say: '"바닷물이 물러가는 소리가 여기까지 들리는군. 가 보게, 신의 영토로."' },
  ];
  function talkHermit() { const k = Math.min(SV.f.hm || 0, HERMIT.length - 1), H2 = HERMIT[k], ok = H2.need(), done = (SV.f.hm || 0) >= HERMIT.length;
    let extra = ''; if (ok && !done) { SV.f.hm = (SV.f.hm || 0) + 1; save(); if (!SOL.has('hermit')) solve('hermit'); if (H2.fn) extra = H2.fn(); H2.after && H2.after(); sfx.ding(); }
    openPanel('은둔자의 섬', '말수 적은 노인', () => `<p style="flex-basis:100%;font-size:16px;line-height:1.5">${ok ? H2.say : H2.wait}</p>${extra ? '<p style="flex-basis:100%;color:#a8e08a">' + extra + '</p>' : ''}<div class="sp-row"><button class="go" data-x="1">고개 끄덕이기</button></div>`, e => { if (e.target.closest('[data-x]')) closePanel(); }); }
  // —— 약초 판별 퍼즐: 여섯 포기 중 해독 약초 셋을 고른다(붉은 잎맥 = 독초) ——
  function herbPuzzle() {
    const set = [...Array(6)].map((_, i) => ({ poison: false, round: true, i })); const bad = [0, 1, 2, 3, 4, 5].sort(() => Math.random() - .5).slice(0, 3); for (const b of bad) set[b].poison = true;
    for (const s of set) s.round = s.poison ? Math.random() < .5 : true;
    const pick = new Set(); openPanel('독초 가려내기', '해독에 쓰는 약초 셋을 고르세요. 약초꾼의 말: "잎맥이 붉으면 독초야."', () => set.map((s, k) => `<button class="sp-card${pick.has(k) ? ' on' : ''}" data-k="${k}"><canvas width="64" height="64" data-herb="${s.poison ? 1 : 0}${s.round ? 1 : 0}${k}"></canvas><span>${pick.has(k) ? '골랐어요' : (k + 1) + '번'}</span></button>`).join('')
      + `<div class="sp-row"><button class="go" data-ok="1" ${pick.size === 3 ? '' : 'disabled'}>이 셋으로</button></div>`, e => {
      const b = e.target.closest('button'); if (!b) return; if (b.dataset.k) { const k = +b.dataset.k; pick.has(k) ? pick.delete(k) : pick.size < 3 && pick.add(k); return true; }
      if (b.dataset.ok) { closePanel(); if ([...pick].some(k => set[k].poison)) { hurt(15, '독초가 섞였어요 · 손이 저려요 · 체력 -15'); return; } solve('herb2'); give({ herb: 4 }, '해독 약초를 가려냈어요'); note('herb2'); } }, drawHerbs); }
  function drawHerbs(root) { for (const c of root.querySelectorAll('canvas[data-herb]')) { const [p, r, k] = c.dataset.herb.split('').map(Number), g = c.getContext('2d'); g.imageSmoothingEnabled = false; g.fillStyle = '#14101e'; g.fillRect(0, 0, 64, 64);
      g.fillStyle = '#4a3020'; g.fillRect(28, 40, 8, 20); for (let i = 0; i < 5; i++) { const a = i / 5 * 6.283 + k; g.save(); g.translate(32, 42); g.rotate(a); g.fillStyle = p ? '#4a5a2a' : '#4a8a3e'; g.beginPath(); r ? g.ellipse(14, 0, 13, 7, 0, 0, 6.283) : g.ellipse(15, 0, 15, 4, 0, 0, 6.283); g.fill();
        g.strokeStyle = p ? '#d02828' : '#8ac070'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(2, 0); g.lineTo(26, 0); g.stroke(); g.restore(); }
      g.fillStyle = ['#c86aa8', '#e8d070', '#f0f0ff', '#8a6ad8', '#e87a4a'][k % 5]; for (let i = 0; i < 5; i++) g.fillRect(30, 10 + i * 5, 5, 4); } }
  // —— 패널(퍼즐·거래·일지) ——
  const css = document.createElement('style'); css.textContent = `#sitepanel{position:fixed;inset:0;z-index:32;background:rgba(8,6,20,.62);display:none;align-items:center;justify-content:center;padding:10px}#sitepanel.open{display:flex}
#sitepanel .sp{width:min(100%,760px);max-height:100%;overflow:auto;background:#1a1434;border:2px solid var(--line,#4a3e78);border-radius:16px;padding:12px 14px;color:var(--ink,#f4ead8);font-family:"Do Hyeon",system-ui,sans-serif}
#sitepanel h2{margin:0 0 4px;font-weight:400;font-size:21px;color:#ffe2b8}#sitepanel p{margin:0 0 10px;font-size:14px;opacity:.85}#sitepanel .sp-body{display:flex;flex-wrap:wrap;gap:8px}
#sitepanel button{font:15px "Do Hyeon",system-ui,sans-serif;border:1px solid var(--line,#4a3e78);border-radius:9px;padding:6px 12px;min-height:34px;background:rgba(255,240,220,.08);color:var(--ink,#f4ead8);cursor:pointer}
#sitepanel button.on{background:#ffb45a;color:#2a1408}#sitepanel button.go{background:#3a6a4a;border-color:#7ac08a}#sitepanel button:disabled{opacity:.4}
#sitepanel .sp-card{display:flex;flex-direction:column;align-items:center;gap:4px;padding:6px}#sitepanel .sp-card canvas{width:72px;height:72px;image-rendering:pixelated;border-radius:6px}
#sitepanel .sp-row{flex-basis:100%;display:flex;gap:8px;justify-content:flex-end}#sitepanel .sp-x{float:right}#sitepanel i{font-style:normal}#sitepanel i.have{color:#a8e08a}#sitepanel i.miss{color:#ff9a8a}#sitejr .jr{margin:0 0 8px;font-size:13px;line-height:1.45}#sitejr .jr b{color:#ffe2b8;font-weight:400;display:block;font-size:15px}`;
  document.head.appendChild(css);
  const panel = document.createElement('div'); panel.id = 'sitepanel'; panel.innerHTML = '<div class="sp"><button class="sp-x">닫기</button><h2></h2><p></p><div class="sp-body"></div></div>'; document.body.appendChild(panel);
  let PN = null; const closePanel = () => { panel.classList.remove('open'); PN = null; };
  function openPanel(title, sub, body, onClick, after) { PN = { body, onClick, after }; panel.querySelector('h2').textContent = title; panel.querySelector('p').textContent = sub; renderPanel(); panel.classList.add('open'); sfx.whoosh(); }
  function renderPanel() { if (!PN) return; const b = panel.querySelector('.sp-body'); b.innerHTML = PN.body(); PN.after && PN.after(b); }
  panel.addEventListener('click', e => { if (e.target === panel || e.target.classList.contains('sp-x')) return closePanel(); if (PN && PN.onClick(e)) renderPanel(); });
  // 가방에 일지 칸
  { const sheet = document.querySelector('#bag .sheet'), h = [...sheet.querySelectorAll('h3')].find(e => e.textContent === '바다'); const h3 = document.createElement('h3'); h3.textContent = '항해 일지'; const d = document.createElement('div'); d.id = 'sitejr'; sheet.insertBefore(h3, h); sheet.insertBefore(d, h); }
  const renderJournal = () => { const el = document.getElementById('sitejr'); if (!el) return; const found = WRLD.sites.filter(s => D.has(s.id)).length;
    el.innerHTML = `<p class="jr">찾은 장소 ${found}/${WRLD.sites.length} · 해결 ${SOL.size}</p>` + ([...J].map(k => `<p class="jr"><b>${JOURNAL[k][0]}</b>${JOURNAL[k][1]}</p>`).join('') || '<p class="jr">아직 적은 것이 없어요</p>'); };

  // —— 매 프레임: 발견, 위험, 장소별 움직임 ——
  function tick(t, dt) {
    const R = X.S, F = X.F, foot = X.ctrl() === 'foot', me = foot ? F : R; setPlayer(me); local.tNow = t; P.prot = Math.max(0, P.prot - dt); local.followT = Math.max(0, local.followT - dt);
    local.whaleNear = null; local.patrolA = null;
    for (const it of islets()) { const I = it.I, S = I.site, d = Math.hypot(I.x - me.x, I.z - me.z);
      it.g.userData.siteTick && it.g.userData.siteTick(t, dt, RT);
      if (!D.has(S.id) && d < I.R + 40) { D.add(S.id); SV.d = [...D]; save(); toast('새 장소 발견 · ' + S.name + ' — ' + S.desc); sfx.ding(); }
      if (S.id === 'plague2' && foot && d < I.R) poison(3, dt, '독가스를');
      if (S.id === 'bone6' && foot && d < 5 && Math.sin(t * .23) > .55) poison(2, dt, '가스를');
      if (S.id === 'jelly2' && !foot && d < I.R + 2 && night()) { poison(2.5, dt, '해파리 독을'); ship.SH.hp = Math.max(0, ship.SH.hp - dt * .6); if (t - local.msgT > 6) { local.msgT = t; toast('빛나는 해파리가 배를 둘러쌌어요 · 독이 올라요'); } }
      if (S.id === 'vent6' && !foot && d < 10) { ship.SH.hp = Math.max(0, ship.SH.hp - dt * 2); if (t - local.msgT > 6) { local.msgT = t; toast('뜨거운 물줄기가 선체를 달궈요'); } }
      if (S.id === 'whale') { const o = it.g.userData; const W = I._W || (I._W = it.g.children[0]); let best = null; it.g.traverse(c => { if (c.userData && c.userData.tail && c.parent) { const wp = c.getWorldPosition(new THREE.Vector3()), dd = Math.hypot(wp.x - R.x, wp.z - R.z); if (!best || dd < best.d) best = { d: dd, p: wp }; } }); local.whaleNear = best; }
      if (S.id === 'rodtower4' && foot && d < I.R + 2 && d > 7 && t > local.rodT) { local.rodT = t + 7 + Math.random() * 5; if (Math.random() < .4) { const b = it.g.userData.bolt; b && b.fire(me.x - I.x, (me.y || 0) + 1, me.z - I.z, t); hurt(18, '탑 밖에서 번개에 맞았어요 · 체력 -18'); } }
      if (S.id === 'tree4' && foot && d < 6 && local.treeHit) { local.treeHit = false; hurt(25, '거목 옆에서 벼락을 맞았어요 · 체력 -25'); } else if (S.id === 'tree4') local.treeHit = false;
      if (S.id === 'meteor') { const m = local.met; if (m.next < 0) { m.next = now() + .12; SV.f.metNext = m.next; save(); }
        if (m.fallT < 0 && d < 650 && now() >= m.next) { m.fallT = t; toast('하늘을 가르며 불덩이가 떨어져요!'); sfx.whoosh(); }
        if (m.fallT >= 0 && t - m.fallT >= 2.5) { m.fallT = -1; m.heat = 1; m.ready = 1; m.next = now() + .5; SV.f.metNext = m.next; SV.f.metReady = 1; save(); sfx.burst(1.2, 120, 40, 1.6); }
        m.heat = Math.max(0, m.heat - dt / 45); }
      if (S.id === 'meteor') { const m = local.met; if (foot && d < 7 && m.heat > .4) poison(4, dt, '열기를'); }
      if (S.id === 'city6' && foot && d < I.R + 2) poison(4, dt, '잠드는 가스를');
      if (S.id === 'mirage') { const want = ATM.st.p >= .86 || ATM.st.p < .02; if (want !== !!S.real && Math.hypot(I.x - R.x, I.z - R.z) > I.R + 5) S.real = want; if (!S.real && !foot && d < I.R + 8 && t - local.msgT > 8) { local.msgT = t; toast('섬이 아지랑이처럼 흩어져요 · 언제 닿을 수 있을까요'); } }
      if (S.id === 'ghost5' && !foot) { const gp = I.ghostPos; if (gp && gp.v > .5 && Math.hypot(gp.x - R.x, gp.z - R.z) < 60) { const a = dt * .9, c = Math.cos(a), s2 = Math.sin(a), vx = R.vx * c - R.vz * s2; R.vz = R.vx * s2 + R.vz * c; R.vx = vx; if (t - local.msgT > 9) { local.msgT = t; toast('나침반이 미친 듯이 돌아요 · 방향이 뒤집혀요'); } } }
      if (S.id === 'vortex' && !foot && d < I.R + 28) { const k = Math.min(1, (I.R + 28 - d) / (I.R + 28)), dx = (I.x - R.x) / d, dz = (I.z - R.z) / d; R.vx += (dx * 1.2 - dz * 1.6) * k * dt; R.vz += (dz * 1.2 + dx * 1.6) * k * dt; if (d < 18) ship.SH.hp = Math.max(0, ship.SH.hp - dt * .8); if (t - local.msgT > 8) { local.msgT = t; toast('소용돌이가 배를 끌어당겨요'); } }
      if (S.id === 'green1') local.patrolA = patrolTick(it, t); }
    if (local.followT > 0 && !foot) { const sp = Math.hypot(R.vx, R.vz), hd = Math.atan2(R.vx || .001, R.vz || .001); R.vx += Math.sin(hd) * dt * .9; R.vz += Math.cos(hd) * dt * .9; if (sp > 6) { R.vx *= 6 / sp; R.vz *= 6 / sp; } }
  }
  // 온실섬의 감시선: 섬을 한 바퀴 도는 작은 배
  function patrolTick(it, t) { const I = it.I; let b = it.g.userData.patrol;
    if (!b) { const M = mats(); b = new THREE.Group(); const body = shipBody({ L: 5, B: 1.8, D: .9, seed: 31, mUp: M.hullDark, ribs: [] }); body.position.y = .25; b.add(body); add(b, new THREE.BoxGeometry(1.4, .9, 1.2), M.hull, -.6, .9, 0);
      const lmp = new THREE.PointLight('#ffb060', 3, 14, 1.6); lmp.position.set(1.5, 1.8, 0); b.add(lmp); { const gw = glow('#ffc070', 1.6, 1); gw.position.set(1.5, 1.8, 0); b.add(gw); } const fg = new THREE.Mesh(new THREE.PlaneGeometry(.6, .4), M.red); fg.material = M.red.clone(); fg.material.side = THREE.DoubleSide; fg.position.set(-1.2, 2.2, 0); b.add(fg);
      it.g.add(b); it.g.userData.patrol = b; }
    const a = t * .09, r = I.R + 14; b.position.set(Math.cos(a) * r, -(I.lift || 0) + Math.sin(t * 1.3) * .05, Math.sin(a) * r); b.rotation.y = -a - Math.PI; return a; }
  // —— 지도: 밝힌 해역(또는 발견한 곳)의 장소는 표시와 이름, 그 밖은 수평선 실루엣(물음표)만 ——
  function drawMap(g, Xf, Yf, mpp, big, t) {
    for (const s of WRLD.sites) { if (!READY.has(s.id)) continue; const found = D.has(s.id), lit = s.k != null && WRLD.lit.has(s.k); if (!found && !lit && !big) continue;
      const x = Xf(s.x), y = Yf(s.z), solved = SOL.has(s.id), sz = big ? 6 : 3;
      if (!found && !lit) { if (mpp > 3.5) { g.fillStyle = 'rgba(200,190,230,.35)'; g.font = '12px "Do Hyeon", sans-serif'; g.textAlign = 'center'; g.fillText('?', x, y + 4); } continue; }
      g.fillStyle = '#0a0818'; g.fillRect(x - sz - 1, y - sz - 1, sz * 2 + 3, sz * 2 + 3); g.fillStyle = solved ? '#9ae08a' : s.kind === 'market' ? '#ffb45a' : s.kind === 'wreck' ? '#c89a6a' : s.kind === 'challenge' ? '#ff7a6a' : s.kind === 'move' ? '#8ac8ff' : '#e8d890';
      g.save(); g.translate(x + .5, y + .5); g.rotate(Math.PI / 4); g.fillRect(-sz * .7, -sz * .7, sz * 1.4, sz * 1.4); g.restore();
      if (big && (found || lit)) { g.font = '13px "Do Hyeon", sans-serif'; g.textAlign = 'center'; g.fillStyle = '#0a0818'; g.fillText(s.name, x + 1, y + sz + 12); g.fillStyle = found ? '#ffe9c8' : 'rgba(255,233,200,.6)'; g.fillText(s.name, x, y + sz + 11); } } }
  window.__sites = { X, SV, D, SOL, tp: id => { const s = WRLD.sites.find(q => q.id === id); return s; } };
  return { act(hp, onFoot) { const me = onFoot ? X.F : X.S; for (const it of islets()) { if (Math.hypot(it.I.x - me.x, it.I.z - me.z) > it.I.R + 60) continue; const a = act(it, hp, onFoot); if (a) return a; } return null; }, tick, drawMap, renderJournal, isSiteIsle: I => !!(I && I.site), RT };
}
