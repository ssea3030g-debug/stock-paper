// 공용 그래픽 기반: 사진 질감 재질, 모든 표준 재질에 얹히는 날씨(젖음·눈)·바다 안개, 공용 값. 쓰는 법은 LOOK.md
import * as THREE from 'three';

// —— 모든 재질이 함께 보는 값 (같은 배열을 그대로 물려 쓰므로 여기만 바꾸면 된다) ——
// 0: 시각, 젖음, 눈, 수면 높이 · 1: 해/달 방향, 세기 · 2: 해 쪽 안개색, 켜짐 · 3: 해 반대쪽 안개색, 안개 높이(m)
// 4: 잎 색 곱, 가을 정도 · 5: 바람 xz, 세기, 번개 · 6: 등불 위치(월드), 세기 · 7: 예비
// 8~23: 수평선 색 (방위 열여섯 칸, atan(z,x) = k·22.5°). 먼 것이 녹아드는 안개색: horizonC(방향)
export const LK = new Float32Array(96);
LK.set([0, 0, 0, 0, .4, .5, -.76, 1, 0, 0, 0, 0, 0, 0, 0, 60, 1, 1, 1, 0, 1, 0, .4, 0]);
export const lk = {
  set: (i, a, b, c, d) => { const o = i * 4; if (a !== undefined) LK[o] = a; if (b !== undefined) LK[o + 1] = b; if (c !== undefined) LK[o + 2] = c; if (d !== undefined) LK[o + 3] = d; },
  col: (i, c) => { LK[i * 4] = c.r; LK[i * 4 + 1] = c.g; LK[i * 4 + 2] = c.b; },
  get time() { return LK[0]; }, get amb() { return (LK[12] + LK[13] + LK[14]) * .4; }, get wet() { return LK[1]; }, get snow() { return LK[2]; }, get autumn() { return LK[19]; }, get wind() { return LK[22]; },
};
export const uLk = { value: LK };        // 직접 만든 ShaderMaterial에서는 uniforms: { uLk } 와 GLSL_LK를 쓴다
const HORC = 'vec3 horizonC(vec3 d){ float a = atan(d.z, d.x) * 2.5464791 + 16., k = floor(a); int i = int(mod(k, 16.)), j = int(mod(k + 1., 16.)); return mix(uLk[8 + i].rgb, uLk[8 + j].rgb, smoothstep(0., 1., a - k)); }\n';
export const GLSL_LK = 'uniform vec4 uLk[24];\n' + HORC;

// —— three의 셰이더 조각을 한 번 고쳐 전체 재질에 적용한다 ——
const SC = THREE.ShaderChunk;
if (!SC.__look) {
  SC.__look = '//';
  for (const k of ['physical', 'standard', 'lambert', 'phong', 'toon', 'basic', 'points', 'sprite', 'matcap', 'dashed']) if (THREE.ShaderLib[k]) THREE.ShaderLib[k].uniforms.uLk = uLk;
  SC.fog_pars_vertex = '#ifdef USE_FOG\n varying float vFogDepth; varying vec3 vFogV;\n#endif';
  SC.fog_vertex = '#ifdef USE_FOG\n vFogDepth = -mvPosition.z; vFogV = mvPosition.xyz;\n#endif';
  SC.fog_pars_fragment = `#ifdef USE_FOG
 uniform vec3 fogColor; varying float vFogDepth; varying vec3 vFogV;
 #ifndef LK_DECL
 #define LK_DECL
 uniform vec4 uLk[24];
 #endif
 #ifdef FOG_EXP2
  uniform float fogDensity;
 #else
  uniform float fogNear, fogFar;
 #endif
 // 바다 안개: 그 방위의 수평선 색으로 녹아든다. 높이 올라갈수록 옅게
 ${HORC} vec4 seaFog(vec3 v){ float d = length(v); vec3 w = (vec4(v, 0.) * viewMatrix).xyz / max(d, 1e-3);
  #ifdef FOG_EXP2
   float y0 = max(cameraPosition.y, 0.), H = max(uLk[3].w, 1.), dy = w.y * d, thin = abs(dy) > .01 ? exp(-y0 / H) * (1. - exp(-dy / H)) * H / dy : exp(-y0 / H); float x = fogDensity * d * clamp(thin, 0., 1.5), f = 1. - exp(-x * x);
  #else
   float f = smoothstep(fogNear, fogFar, d);
  #endif
  vec3 c = uLk[2].w > .5 ? horizonC(w) : fogColor; return vec4(c, f); }
#endif`;
  SC.fog_fragment = `#ifdef USE_FOG
 { vec4 fg = seaFog(vFogV); gl_FragColor.rgb = mix(gl_FragColor.rgb, fg.rgb, fg.a); }
#endif`;
  // 휴대폰 그래픽 칩에서는 0으로 나눈 법선 같은 것이 '숫자 아님'이 되고, 번짐과 물 비침을 거치며 하얀 얼룩으로 커진다. 모든 재질의 끝에서 걸러 낸다
  SC.opaque_fragment += `
 { uvec4 lkB = floatBitsToUint(gl_FragColor) & 0x7f800000u; if (any(equal(lkB, uvec4(0x7f800000u)))) gl_FragColor = vec4(0., 0., 0., 1.); gl_FragColor.rgb = clamp(gl_FragColor.rgb, vec3(0.), vec3(24.)); }
`;
  // 젖음·눈·물가: 표준 재질만. 끄려면 material.defines.NO_WEATHER = 1
  SC.lights_physical_pars_fragment = `#ifndef LK_DECL
 #define LK_DECL
 uniform vec4 uLk[24];
 #endif
 #ifndef NO_WEATHER
 float lkh(vec2 p){ vec3 a = fract(vec3(p.xyx) * .1031); a += dot(a, a.yzx + 33.33); return fract((a.x + a.y) * a.z); }
 float lkn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(lkh(i), lkh(i + vec2(1, 0)), f.x), mix(lkh(i + vec2(0, 1)), lkh(i + vec2(1, 1)), f.x), f.y); }
 void weather(vec3 vp, vec3 n, inout vec3 alb, inout float rough, inout float metal, inout vec3 emis){
  if (uLk[2].w < .5) return;
  vec3 w = cameraPosition + (vec4(vp, 0.) * viewMatrix).xyz; float up = (vec4(n, 0.) * viewMatrix).y;
  float line = smoothstep(.42, .04, w.y - uLk[0].w + (lkn(w.xz * 2.3) - .5) * .22), rainW = uLk[0].y * smoothstep(-.2, .6, up);          // 물이 닿는 선 아래와 비 맞는 윗면은 젖는다
  float wet = max(line, rainW) * (1. - metal * .6); alb *= mix(vec3(1.), vec3(.50, .47, .45), wet * .85); rough = mix(rough, min(rough, .30), wet * .75);
  float sn = uLk[0].z; if (sn > .001) { float k = smoothstep(.95 - sn * .75, 1.02 - sn * .45, up + (lkn(w.xz * 3.1) * .6 + lkn(w.xz * 11.) * .4 - .5) * .38) * smoothstep(.10, .45, w.y - uLk[0].w); alb = mix(alb, vec3(.80, .85, .92), k); rough = mix(rough, .78, k); metal *= 1. - k; emis *= 1. - k * .7; }
 }
 #endif
` + SC.lights_physical_pars_fragment;
  // 면이 해를 등지면 요철 법선이 해를 보더라도 빛을 받지 않는다 (그림자 얼룩 방지)
  SC.lights_fragment_begin = SC.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight );\n directLight.color *= smoothstep( .0, .16, dot( nonPerturbedNormal, directLight.direction ) );');
  SC.lights_physical_fragment = `#ifndef NO_WEATHER
 weather(-vViewPosition, normal, diffuseColor.rgb, roughnessFactor, metalnessFactor, totalEmissiveRadiance);
#endif
` + SC.lights_physical_fragment;
}

// —— 사진 질감 (tex/이름_d.webp = 색, 이름_n.webp = 법선 xy + 거칠기). 처음에는 평균색 한 점이고, 받는 대로 채워진다 ——
let INFO = {}; const base = new URL('./tex/', import.meta.url).href, cache = new Map(), wait = [];
export const ready = fetch(base + 'texinfo.json').then(r => r.json()).then(j => { INFO = j; wait.splice(0).forEach(f => f()); }).catch(() => {});
export const texInfo = n => INFO[n];
export let ANISO = 8; export const setAniso = n => { ANISO = n; };
const dot = (r, g, b) => { const c = document.createElement('canvas'); c.width = c.height = 4; const x = c.getContext('2d'); x.fillStyle = `rgb(${r},${g},${b})`; x.fillRect(0, 0, 4, 4); return c; };
export function photo(name, kind = 'd') {          // kind: d 색, n 법선+거칠기
  const key = name + '_' + kind; if (cache.has(key)) return cache.get(key);
  const t = new THREE.Texture(kind === 'd' ? dot(120, 108, 94) : dot(128, 128, 200)); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = kind === 'd' ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = ANISO; t.needsUpdate = true; cache.set(key, t);
  t.userData.done = new Promise(res => { const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => { t.dispose(); t.image = im; t.needsUpdate = true; res(t); }; im.onerror = () => { console.warn('질감 없음', key); res(null); }; im.src = base + key + '.webp'; });
  return t;
}
export const allPhotos = () => Promise.all([...cache.values()].map(t => t.userData.done));

// —— 사진 재질: UV가 없어도 되는 삼면 투영 (물체 좌표 기준이라 배와 함께 움직여도 무늬가 붙어 있다) ——
// real('planks', { m: 1.2, tint: '#fff', rough: 1, ns: 1, metal: 0, uv: false, grain: 'x', vary: .12, both: false, ...three 재질 값 })
//   m: 질감 한 장의 크기(미터, 비우면 원래 크기) · grain: 결이 달리는 물체 축('x'|'y'|'z') · uv: true면 기하의 UV를 쓴다(UV 1 = m 미터로 매긴 기하)
const REAL = new Map();
export function real(name, o = {}) {
  const key = JSON.stringify([name, o]); if (REAL.has(key)) return REAL.get(key); const m = realNew(name, o); REAL.set(key, m); return m;
}
export function realNew(name, o = {}) {
  const { m: size, tint = '#ffffff', rough = 1, ns = 1, metal = 0, uv = false, grain = '', vary = .12, both = false, ...rest } = o;
  const mt = new THREE.MeshStandardMaterial({ color: tint, roughness: rough, metalness: metal, side: both ? THREE.DoubleSide : THREE.FrontSide, ...rest });
  const u = { rD: { value: photo(name, 'd') }, rN: { value: photo(name, 'n') }, rP: { value: new THREE.Vector4(1 / (size || 2), ns, vary, 0) } };
  if (!size) { const f = () => { const i = INFO[name]; if (i) u.rP.value.x = 1 / i.m; }; INFO[name] ? f() : wait.push(f); }
  mt.userData.real = u; mt.userData.realName = name;
  mt.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = 'varying vec3 rL, rO; varying vec2 rU;\n' + sh.vertexShader.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n rO = objectNormal;').replace('#include <begin_vertex>', `#include <begin_vertex>
 rL = position; ${uv ? 'rU = uv;' : 'rU = vec2(0.);'}
 #ifdef USE_INSTANCING
  rL = position * vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz)) + fract(instanceMatrix[3].xyz * .37) * 7.;
 #else
  rL = position * vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), length(modelMatrix[2].xyz));
 #endif`);
    // 결: 질감의 가로(u)가 나뭇결 방향이 되게 축을 돌린다
    const A = { x: ['p.zy', 'p.xz', 'p.xy'], y: ['p.yz', 'p.xz', 'p.yx'], z: ['p.zy', 'p.zx', 'p.xy'], '': ['p.zy', 'p.xz', 'p.xy'] }[grain];
    sh.fragmentShader = `varying vec3 rL, rO; varying vec2 rU; uniform sampler2D rD, rN; uniform vec4 rP; vec3 rTn; float rRo;
 float rh(vec2 p){ vec3 a = fract(vec3(p.xyx) * .1031); a += dot(a, a.yzx + 33.33); return fract((a.x + a.y) * a.z); }
 float rn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(rh(i), rh(i + vec2(1, 0)), f.x), mix(rh(i + vec2(0, 1)), rh(i + vec2(1, 1)), f.x), f.y); }
 vec3 rNor(vec3 t){ vec2 n = (t.xy * 2. - 1.) * rP.y; return vec3(n, sqrt(max(1. - dot(n, n), .05))); }
` + sh.fragmentShader.replace('#include <map_fragment>', uv ? `#include <map_fragment>
 vec2 q0 = rU; vec4 rA = texture2D(rD, q0); vec3 rB = texture2D(rN, q0).rgb; diffuseColor.rgb *= rA.rgb; rRo = rB.b; rTn = rNor(rB);`
      : `#include <map_fragment>
 vec3 p = rL * rP.x, gn = normalize(rO), bw = pow(abs(gn), vec3(5.)); bw /= bw.x + bw.y + bw.z; vec2 q0 = ${A[0]}, q1 = ${A[1]}, q2 = ${A[2]};
 vec3 cA = vec3(0.), nA = vec3(0.); rRo = 0.; vec3 sg = sign(gn);
 if (bw.x > .02) { cA += texture2D(rD, q0).rgb * bw.x; vec3 s = texture2D(rN, q0).rgb; rRo += s.b * bw.x; vec3 n = rNor(s); vec3 d = vec3(0.); ${grain === 'y' ? 'd.y = n.x; d.z = n.y;' : 'd.z = n.x; d.y = n.y;'} nA += d * bw.x; }
 if (bw.y > .02) { cA += texture2D(rD, q1).rgb * bw.y; vec3 s = texture2D(rN, q1).rgb; rRo += s.b * bw.y; vec3 n = rNor(s); vec3 d = vec3(0.); ${grain === 'z' ? 'd.z = n.x; d.x = n.y;' : 'd.x = n.x; d.z = n.y;'} nA += d * bw.y; }
 if (bw.z > .02) { cA += texture2D(rD, q2).rgb * bw.z; vec3 s = texture2D(rN, q2).rgb; rRo += s.b * bw.z; vec3 n = rNor(s); vec3 d = vec3(0.); ${grain === 'y' ? 'd.y = n.x; d.x = n.y;' : 'd.x = n.x; d.y = n.y;'} nA += d * bw.z; }
 float rv = rn(rL.xz * .7 + rL.y * .9) * .6 + rn(rL.zy * 2.1 + 5.) * .4; diffuseColor.rgb *= cA * (1. + (rv - .5) * 2. * rP.z); rTn = nA;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(roughness * rRo, .04, 1.);')
      .replace('#include <normal_fragment_maps>', uv ? `#include <normal_fragment_maps>
 { vec3 e1 = dFdx(-vViewPosition), e2 = dFdy(-vViewPosition); vec2 d1 = dFdx(rU), d2 = dFdy(rU); vec3 a2 = cross(e2, normal), a1 = cross(normal, e1), T = a2 * d1.x + a1 * d2.x, B = a2 * d1.y + a1 * d2.y; float im = max(dot(T, T), dot(B, B)); if (im > 0.) { im = inversesqrt(im); normal = normalize(T * im * rTn.x + B * im * rTn.y + normal * rTn.z); } }`
      : `#include <normal_fragment_maps>
 { vec3 e1 = dFdx(-vViewPosition), e2 = dFdy(-vViewPosition), l1 = dFdx(rL), l2 = dFdy(rL), r1 = cross(e2, normal), r2 = cross(normal, e1); float det = dot(e1, r1);   // 물체 좌표의 기울기를 화면 좌표로 옮긴다
   if (abs(det) > 1e-14) { vec3 g = (r1 * dot(l1, rTn) + r2 * dot(l2, rTn)) / det; float gl = length(g); normal = normalize(normal + g * min(1., 1.2 / max(gl, 1e-4))); } }`);
  };
  mt.customProgramCacheKey = () => 'real' + (uv ? 1 : 0) + grain;
  // three의 clone은 onBeforeCompile을 옮기지 않아 사본이 하얗게 나온다: 셰이더와 질감을 같이 넘긴다
  mt.clone = function () { const ud = this.userData; this.userData = {}; const c = new THREE.MeshStandardMaterial().copy(this); this.userData = ud; c.userData = { ...ud }; c.onBeforeCompile = this.onBeforeCompile; c.customProgramCacheKey = this.customProgramCacheKey; c.clone = this.clone; return c; };
  return mt;
}
// 재질 하나를 표준 재질로 (Lambert 등)
export const std = o => new THREE.MeshStandardMaterial({ roughness: .9, metalness: 0, ...o });
