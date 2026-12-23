// 등대섬·바깥 장소의 풍화 재질: look.js의 사진 재질(삼면 투영) 위에 녹물 줄, 얼룩 질감, 꽃(녹청·서리), 평평한 곳의 이끼,
// 물때 띠(소금 껍질)와 물속 부착물을 얹는다. 비·물가 젖음·눈·안개는 look.js가 모든 표준 재질에 자동으로 얹으니 여기서 하지 않는다.
//   weathered(kind)       piles.js의 KIND 이름(iron, paint, concrete …)으로 캐시된 재질
//   wmat(base, o)         새 풍화 재질. o: { a 목표 색(선형), m 질감 크기, metal/rough [깨끗, 얼룩], stain 얹을 질감, sa 얼룩 색, sm 얼룩 크기,
//                         cov 얼룩 양(낮을수록 많이), streak 세로 줄, bloom 꽃 문턱, bc 꽃 색, moss, frost, salt, foul, seed, both }
//   photoMat(base, o)     풍화 없이 목표 색만 맞춘 사진 재질 (o: a, m, rough, metal, grain, both, uv …)
import * as THREE from 'three';
import { realNew, photo, texInfo } from './look.js';

// 질감 한 장의 크기(m)와 평균색(선형): look.js 공용 + 이 스레드의 p_* (tools/p_assets.py 출력)
const PT = {
  p_iron: [1.25, [.1316, .051, .0197]], p_iron2: [2, [.1042, .0712, .0539]], p_drum: [1.35, [.2236, .0895, .0044]], p_sheet: [2, [.1822, .1536, .0889]],
  p_verd: [1, [.0395, .0609, .0257]], p_marble: [2, [.3219, .2654, .2021]], p_plate: [.5, [.0391, .0257, .0075]], p_burnt: [1, [.0906, .0672, .0475]],
  p_coralwall: [2, [.244, .1992, .1502]], p_corr: [1.8, [.1682, .1642, .1585]],
};
const AVG = { metal: [.0841, .0611, .0428], rust: [.3047, .2109, .097], rust_heavy: [.119, .0369, .0105], rust_paint: [.1486, .0388, .0197], concrete: [.2623, .2333, .1582],
  planks: [.1146, .0686, .0393], planks_dark: [.0841, .065, .0454], planks_grey: [.0603, .0571, .0493], forest: [.18, .1106, .0346], rock_mossy: [.1374, .1313, .0843],
  metal_blue: [.0192, .0457, .0709], rock: [.3733, .3166, .2542], rock_dark: [.01, .0071, .0048], rock_wet: [.1331, .1025, .0663], cliff: [.2148, .133, .0744],
  seaside: [.0529, .0447, .0319], stone_block: [.1225, .1001, .0606], stone_wall: [.237, .18, .1217], linen: [.4674, .4674, .4674], burlap: [.2555, .1805, .0953],
  wood: [.1164, .0971, .0754], driftwood: [.159, .1255, .0976], iron_sheet: [.0753, .0156, .005], grate: [.2208, .0823, .0272], coral: [.1156, .0737, .0393],
  planks_paint: [.2234, .1968, .1403], plaster: [.1794, .1521, .1079], leather: [.069, .0197, .0024], sand: [.0375, .029, .0171], gravel: [.2861, .2724, .2362] };
const avgOf = n => (PT[n] && PT[n][1]) || (texInfo(n) && texInfo(n).avg) || AVG[n] || [.2, .2, .2];
const sizeOf = n => (PT[n] && PT[n][0]) || undefined;
// 목표 색(선형 albedo)이 나오도록 질감 평균으로 나눈 색조. 사진의 무늬와 명암은 그대로 남는다
export function tintFor(name, a) { const v = avgOf(name), c = new THREE.Color(); c.setRGB(...a.map((x, i) => Math.min(8, x / Math.max(v[i], .004))), THREE.LinearSRGBColorSpace); return c; }

const NOISE = `
float wh(vec3 p){ p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float wv(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(mix(wh(i), wh(i + vec3(1,0,0)), f.x), mix(wh(i + vec3(0,1,0)), wh(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(wh(i + vec3(0,0,1)), wh(i + vec3(1,0,1)), f.x), mix(wh(i + vec3(0,1,1)), wh(i + vec3(1,1,1)), f.x), f.y), f.z); }
float wf(vec3 p){ float a = 0., w = .5; for (int i = 0; i < 5; i++) { a += w * wv(p); p = p * 2.03 + 17.1; w *= .5; } return a; }
vec4 wTri(sampler2D t, vec3 p, vec3 bw){ return texture2D(t, p.zy) * bw.x + texture2D(t, p.xz) * bw.y + texture2D(t, p.xy) * bw.z; }`;
const v3 = a => `vec3(${a.map(x => (+x).toFixed(4)).join(',')})`;
const f = x => (+x).toFixed(3);

export function wmat(base, o = {}) {
  const a = o.a || avgOf(base), m = realNew(base, { m: o.m ?? sizeOf(base), tint: tintFor(base, a), rough: 1, metal: (o.metal || [0])[0], both: o.both, vary: o.vary ?? .16, grain: o.grain || '', ns: o.ns ?? 1 });
  const st = o.stain || base, sa = o.sa || a.map(x => x * .3), sm = o.sm ?? sizeOf(st) ?? (texInfo(st) && texInfo(st).m) ?? 2;
  const u = { wD: { value: photo(st, 'd') }, wNt: { value: photo(st, 'n') }, wS: { value: new THREE.Vector4(1 / sm, 0, 0, 0) } };
  const sTint = v3(tintFor(st, sa).toArray()), M = o.metal || [0, 0], RO = o.rough || [1, 1];
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    prev(sh, r); Object.assign(sh.uniforms, u);
    sh.vertexShader = 'varying vec3 wP, wN;\n' + sh.vertexShader.replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
 { vec4 w0 = vec4(transformed, 1.); vec3 n0 = objectNormal;
 #ifdef USE_INSTANCING
  w0 = instanceMatrix * w0; n0 = mat3(instanceMatrix) * n0;
 #endif
  wP = (modelMatrix * w0).xyz; wN = normalize(mat3(modelMatrix) * n0); }`);
    sh.fragmentShader = 'varying vec3 wP, wN; uniform sampler2D wD, wNt; uniform vec4 wS; float wRS, wSR;\n' + NOISE + '\n' + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
 { vec3 wn = normalize(wN), P = wP; float sd = ${f(o.seed || 0)};
   { vec3 bw0 = pow(abs(wn), vec3(4.)); bw0 /= bw0.x + bw0.y + bw0.z; float k = smoothstep(.38, .62, wf(P * .11 + 4.1 + sd));   // 같은 사진이 바둑판처럼 되풀이되지 않게 큰 배율 한 장을 섞는다
     vec3 big = wTri(rD, P * rP.x * .37 + vec3(.31, .17, .53), bw0).rgb * diffuse; diffuseColor.rgb = mix(diffuseColor.rgb, big * (1. + (wf(P * .7) - .5) * .3), k * .65); }
   float side = 1. - smoothstep(.5, .9, abs(wn.y)), up = smoothstep(.55, .95, wn.y);
   float lum = dot(diffuseColor.rgb, vec3(.3, .59, .11)) / max(dot(${v3(a)}, vec3(.3, .59, .11)), 1e-3);       // 사진의 밝기: 어두운 틈에 먼저 얼룩이 든다
   float streak = wf(vec3(P.x * 1.7 + P.z * .3, P.y * .16, P.z * 1.7 - P.x * .2));                                 // 위에서 흘러내린 녹물 줄
   float TY = ${o.local ? 'rL.y' : 'P.y'} - ${f(o.tide ?? 0)};   // 물높이 기준 높이 (local: 섬 좌표 — 솟아오르는 섬은 옛 물때가 섬에 붙어 간다)
   float low = 1. - smoothstep(-.5, 3., TY);
   float rs = smoothstep(${f(o.cov ?? .45)}, ${f((o.cov ?? .45) + .22)}, wf(P * .27 + sd) * .78 + streak * side * ${f(o.streak ?? .45)} + low * .22 + (.5 - min(lum, 1.5) * .5) * .35);
   vec3 sp = P * wS.x, bw = pow(abs(wn), vec3(4.)); bw /= bw.x + bw.y + bw.z;
   vec4 sC = wTri(wD, sp, bw), sN = wTri(wNt, sp, bw);
   vec3 c = mix(diffuseColor.rgb, sC.rgb * ${sTint}, rs);
   ${o.frost ? `c = mix(c, ${v3(o.bc)} * (.85 + .3 * wf(P * 3.1)), up * smoothstep(.45, .66, wf(P * .9 + 2.)) * .75);                      // 등 쪽에 낀 서리`
             : o.bc ? `c = mix(c, ${v3(o.bc)} * (.7 + .6 * wf(P * 2.3 + 5.)) * (.6 + .4 * lum), smoothstep(${f(o.bloom ?? .62)}, ${f((o.bloom ?? .62) + .16)}, wf(P * .38 + 11. + sd)) * .7);   // 녹청·바랜 얼룩` : ''}
   float moss = up * smoothstep(.48, .7, wf(P * .55 + 3.)) * ${f(o.moss ?? .8)};
   c = mix(c, vec3(.035, .055, .022) * (.6 + .8 * wf(P * 7.)), moss);                                                 // 평평한 윗면의 이끼
   float tide = TY - .45 - .35 * wf(P * .5);
   c = mix(c, vec3(.42, .41, .37) * (.8 + .4 * wf(P * 9.)), (1. - up) * smoothstep(.22, .0, abs(tide)) * ${f(o.salt ?? .5)});           // 물때 소금띠
   float foul = smoothstep(.15, -.35, tide) * ${f(o.foul ?? .9)};
   c = mix(c, ${o.dry ? 'vec3(.16, .15, .125) * (.7 + .6 * wf(P * 6.))' : 'vec3(.028, .036, .02) * (.6 + .9 * wf(P * 6.))'}, foul * .85);   // ${o.dry ? '말라붙은' : '젖은'} 해조 자국                                           // 물속 부착물(해조·따개비)
   c = mix(c, vec3(.3, .29, .26) * (.7 + .5 * wv(P * 40.)), foul * smoothstep(.72, .8, wv(P * 9.) * .6 + wv(P * 23.) * .4) * .8);   // 따개비 무리
   diffuseColor.rgb = c; wRS = max(rs, foul * .7); wSR = sN.b; rTn = normalize(mix(rTn, vec3((sN.xy * 2. - 1.) * .8, 1.), rs * .7)); }`)
      .replace('float roughnessFactor = clamp(roughness * rRo, .04, 1.);', `float roughnessFactor = clamp(mix(rRo * ${f(RO[0])}, wSR * ${f(RO[1])}, wRS), .04, 1.);`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\n metalnessFactor = mix(${f(M[0])}, ${f(M[1])}, wRS);`);
  };
  const key = 'w' + base + st + JSON.stringify(o);
  m.customProgramCacheKey = () => key;
  return keepClone(m);
}

// 사진 재질을 clone()해도 셰이더 손질이 따라가게 (three의 copy는 onBeforeCompile을 옮기지 않는다)
function keepClone(m) { const c0 = m.clone; m.clone = function () { const c = c0.call(this); c.onBeforeCompile = this.onBeforeCompile; c.customProgramCacheKey = this.customProgramCacheKey; c.userData = { ...this.userData }; keepClone(c); return c; }; return m; }

// 녹·칠·콘크리트 … 이름 표. a = 깨끗한 면의 색, sa = 얼룩의 색 (선형). bc = 꽃 색
export const KIND = {
  iron:     { base: 'p_iron', a: [.055, .036, .026], stain: 'rust_heavy', sa: [.095, .038, .015], sm: 3.2, metal: [.12, .04], rough: [1.15, 1.05], cov: .5, bc: [.07, .12, .1], bloom: .68 },
  iron2:    { base: 'p_iron2', a: [.09, .082, .076], stain: 'p_iron', sa: [.07, .032, .016], sm: 3.2, metal: [.25, .05], rough: [1.1, 1.05], cov: .36, bc: [.07, .12, .1], bloom: .72, seed: 5 },
  paint:    { base: 'rust', a: [.5, .5, .47], stain: 'rust_heavy', sa: [.17, .07, .03], metal: [.05, .1], rough: [1, 1], cov: .58, streak: .7, bc: [.2, .2, .18], bloom: .6 },
  concrete: { base: 'concrete', a: [.28, .27, .24], stain: 'concrete', sa: [.07, .07, .06], rough: [1, 1], cov: .5, streak: .6, moss: 1.2, bc: [.06, .09, .035], bloom: .55 },
  copper:   { base: 'rust_heavy', a: [.42, .17, .07], stain: 'rust_heavy', sa: [.07, .035, .02], metal: [.75, .2], rough: [.6, 1], cov: .56, bc: [.09, .3, .22], bloom: .5 },
  wood:     { base: 'planks', a: [.12, .075, .045], stain: 'planks_dark', sa: [.045, .04, .035], rough: [1, 1], cov: .5, bc: [.2, .19, .17], bloom: .6, grain: 'y' },
  brass:    { base: 'p_sheet', m: 3, ns: .5, a: [.5, .37, .13], stain: 'rust_heavy', sa: [.1, .06, .03], metal: [.85, .2], rough: [.45, 1], cov: .6, bc: [.09, .28, .2], bloom: .58 },
  hull:     { base: 'p_corr', m: 7, ns: .6, a: [.3, .31, .33], stain: 'p_sheet', sa: [.11, .115, .12], sm: 4, metal: [.45, .2], rough: [.7, 1], cov: .62, frost: 1, bc: [.52, .58, .64] },
  vine:     { base: 'forest', a: [.035, .065, .02], stain: 'rock_mossy', sa: [.06, .075, .03], rough: [1, 1], cov: .5, streak: .3, moss: .5, bc: [.12, .12, .1], bloom: .74 },
  burnt:    { base: 'rust', a: [.45, .45, .42], stain: 'p_burnt', sa: [.012, .011, .01], metal: [.1, 0], rough: [1, 1], cov: .52, streak: .5, bc: [.08, .06, .04], bloom: .62 },
  drum:     { base: 'p_drum', a: [.42, .26, .012], stain: 'p_iron', sa: [.12, .05, .02], metal: [.15, .08], rough: [1, 1], cov: .55, bloom: .76 },
  red:      { base: 'rust_paint', a: [.3, .035, .022], stain: 'rust_heavy', sa: [.1, .035, .012], metal: [.05, .05], rough: [1, 1], cov: .62, bc: [.2, .18, .16], bloom: .7 },
  stone:    { base: 'p_marble', a: [.45, .42, .37], stain: 'rock_wet', sa: [.1, .09, .07], rough: [1, 1], cov: .55, streak: .5, moss: .6, bc: [.06, .08, .04], bloom: .6 },
  sandstone:{ base: 'stone_block', a: [.34, .27, .18], stain: 'stone_block', sa: [.09, .075, .055], rough: [1, 1], cov: .55, streak: .5, moss: .7, bc: [.05, .07, .03], bloom: .62, m: 3 },
  steel:    { base: 'p_sheet', a: [.12, .13, .14], stain: 'p_iron', sa: [.12, .05, .02], metal: [.4, .1], rough: [1, 1.05], cov: .45 },
  steelW:   { base: 'p_sheet', a: [.42, .42, .4], stain: 'p_iron', sa: [.14, .06, .025], metal: [.2, .1], rough: [.9, 1], cov: .52, streak: .6 },
  hullWood: { base: 'planks_grey', a: [.07, .062, .052], stain: 'planks_dark', sa: [.03, .027, .023], rough: [1, 1], cov: .5, grain: 'x' },
};
const CACHE = {};
export function weathered(kind) {
  if (CACHE[kind]) return CACHE[kind];
  const K = KIND[kind]; return (CACHE[kind] = wmat(K.base, K));
}
// 풍화 없는 사진 재질, 목표 색 맞춤
const PC = new Map();
export function photoMat(base, o = {}) {
  const key = base + JSON.stringify(o); if (PC.has(key)) return PC.get(key);
  const { a, m, rough = 1, ...rest } = o;
  const mt = realNew(base, { m: m ?? sizeOf(base), tint: a ? tintFor(base, a) : '#ffffff', rough, ...rest }); keepClone(mt); PC.set(key, mt); return mt;
}
