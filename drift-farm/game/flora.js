// 섬의 식물·바위 실사 모델: Poly Haven(CC0) 스캔을 줄이고 구운 형상(isle_flora.txt)과 질감(tex/isle_*.webp).
// 형상은 비동기로 오므로 geo()는 빈 BufferGeometry를 바로 주고, 도착하면 그 자리에서 채운다(만든 메시는 그대로 둔다).
import * as THREE from 'three';
import { realNew, photo } from './look.js';
const URLB = new URL('./', import.meta.url).href;
const GEO = new Map(), INST = new Set(); let TOC = null, BIN = null;
const unb64 = t => { const s = atob(t), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a.buffer; };
const T = { uint16: Uint16Array, int8: Int8Array, uint8: Uint8Array, uint32: Uint32Array, float32: Float32Array };
const arr = ([o, n, t]) => new T[t](BIN, o, n);
function fill(name, g) {
  const m = TOC[name]; if (!m) { console.warn('flora: 형상 없음', name); return; }
  const q = arr(m.pos), n = q.length / 4, P = new Float32Array(n * 3), N = new Float32Array(n * 3), U = new Float32Array(n * 2), nr = arr(m.nor), uv = arr(m.uv);
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { P[i * 3 + k] = m.lo[k] + q[i * 4 + k] / 65535 * m.size[k]; N[i * 3 + k] = nr[i * 4 + k] / 127; }
  for (let i = 0; i < n; i++) { U[i * 2] = m.uvX[0] + uv[i * 2] / 65535 * m.uvX[2]; U[i * 2 + 1] = m.uvX[1] + uv[i * 2 + 1] / 65535 * m.uvX[3]; }
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2));
  if (m.col) { const c = arr(m.col), C = new Float32Array(n * 3); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) C[i * 3 + k] = c[i * 4 + k] / 255; g.setAttribute('color', new THREE.BufferAttribute(C, 3)); }
  else { const C = new Float32Array(n * 3).fill(1); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); }
  g.setIndex(new THREE.BufferAttribute(arr(m.idx).slice(), 1)); g.computeBoundingBox(); g.computeBoundingSphere(); g.userData.empty = false; g.userData.box = g.boundingBox;
}
export const ready = Promise.all([fetch(URLB + 'isle_flora.json').then(r => r.json()), fetch(URLB + 'isle_flora.txt').then(r => r.text())]).then(([t, b]) => {
  TOC = t; BIN = unb64(b); for (const [k, g] of GEO) fill(k, g); for (const m of INST) { m.boundingSphere = null; m.computeBoundingSphere?.(); } INST.clear();
}).catch(e => console.warn('flora: 불러오기 실패', e));
export const has = name => !TOC || !!TOC[name];
export function geo(name) { if (!GEO.has(name)) { const g = new THREE.BufferGeometry(); g.userData.empty = true; GEO.set(name, g); if (TOC) fill(name, g); } return GEO.get(name); }
// 한 모델을 여러 자리에: 자리마다 [x, y, z, ry, s, (sy), (tilt x), (tilt z)]
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3();
export function inst(name, mat, spots, { shadow = true, depth = null } = {}) {
  const g = geo(name), me = new THREE.InstancedMesh(g, mat, Math.max(1, spots.length));
  spots.forEach((p, i) => { _e.set(p[6] || 0, p[3] || 0, p[7] || 0, 'YXZ'); _q.setFromEuler(_e); _m.compose(_v.set(p[0], p[1], p[2]), _q, _s.set(p[4] ?? 1, (p[4] ?? 1) * (p[5] ?? 1), p[4] ?? 1)); me.setMatrixAt(i, _m); });
  me.count = spots.length; me.castShadow = shadow; me.receiveShadow = true; if (depth) me.customDepthMaterial = depth;
  if (g.userData.empty) INST.add(me); return me;
}

// —— 재질 ——
const MC = new Map(), memo = (k, f) => MC.get(k) || (MC.set(k, f()), MC.get(k));
// 바위·줄기: 구운 색·법선(+거칠기)을 UV로
export const solid = (name, o = {}) => memo('s' + name + JSON.stringify(o), () => realNew('isle_' + name, { uv: true, vary: .08, ...o }));
// 잎: 알파 컷, 양면, 정점색(뭉치 안쪽 그늘), 계절 색(uLk[4]), 해를 등진 잎이 비쳐 보이는 투과, 바람에 살랑
function leafy(name, { alpha = true, trans = .45, sway = 1, tint = '#ffffff', rough = 1.45, radial = alpha } = {}) {
  const mt = realNew('isle_' + name, { uv: true, both: true, vary: .1, tint, rough, vertexColors: true, ...(alpha ? { alphaTest: .42 } : {}) });
  const base = mt.onBeforeCompile;
  mt.onBeforeCompile = sh => {
    base(sh); sh.uniforms.uLk2 = sh.uniforms.uLk;
    sh.vertexShader = 'uniform vec4 uLk2[24];\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
 { vec3 wp = (modelMatrix *
#ifdef USE_INSTANCING
 instanceMatrix *
#endif
 vec4(position, 1.)).xyz; float t = uLk2[0].x, k = max(position.y, 0.) * ${sway.toFixed(3)} * (.35 + uLk2[5].z);
   vec2 w = uLk2[5].xy * .6 + vec2(sin(t * 1.3 + wp.x * .7 + wp.z * .4), cos(t * 1.1 + wp.z * .6)) * .5; transformed.xz += w * k * .035 * (1. + .6 * sin(t * 3.1 + wp.x * 3. + wp.y * 2.)); }`);
    sh.fragmentShader = sh.fragmentShader
      .replace('rTn = rNor(rB);', `rTn = rNor(rB);${alpha ? ' diffuseColor.a = rA.a;' : ''}`)
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>' + (radial ? '\n normal = normalize(vNormal); nonPerturbedNormal = normal;' : ''))
      .replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb *= uLk[4].rgb;')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
 #if NUM_DIR_LIGHTS > 0
  { float bk = max(dot(-geometryNormal, directionalLights[0].direction), 0.); reflectedLight.directDiffuse += diffuseColor.rgb * vec3(.85, 1., .55) * directionalLights[0].color * bk * ${trans.toFixed(3)}; }
 #endif`);
  };
  mt.customProgramCacheKey = () => 'leafy' + (alpha ? 1 : 0) + (radial ? 1 : 0) + sway + trans;
  if (alpha) { mt.userData.depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: photo('isle_' + name, 'd'), alphaTest: .42 }); mt.userData.depth.map.colorSpace = THREE.SRGBColorSpace; }
  return mt;
}
export const leaf = (name, o = {}) => memo('l' + name + JSON.stringify(o), () => leafy(name, o));

// —— 나무: 줄기(구운 스캔) + 잎 뭉치 카드 ——
export const TREES = ['island_tree_01', 'island_tree_02', 'tree_small_02'];
export function tree(list, which) {   // list: [[x,y,z,ry,s]] → 줄기·잎 두 메시
  const g = new THREE.Group(), L = leaf(which + '_leaf', { sway: .55, tint: '#d2dcbc' });
  g.add(inst(which + '_wood', solid(which + '_wood'), list));
  g.add(inst(which + '_leaf', L, list, { depth: L.userData.depth }));
  return g;
}
// —— 풀·꽃: 옆에서 찍은 덤불 그림을 세 장 엇갈려 세운다 ——
let GRASS = null;
export function grassGeo(tiles = 6) {
  if (GRASS) return GRASS; const parts = [];
  for (let t = 0; t < tiles; t++) for (let k = 0; k < 3; k++) {
    const p = new THREE.PlaneGeometry(1, 1, 1, 2).translate(0, .5, 0), uv = p.attributes.uv, pos = p.attributes.position, nr = p.attributes.normal;
    for (let i = 0; i < uv.count; i++) { uv.setX(i, (t + uv.getX(i)) / tiles); const y = pos.getY(i); pos.setZ(i, pos.getZ(i) + y * y * .12 * (k - 1)); nr.setXYZ(i, 0, 1, 0); }   // 위를 보게 해 땅처럼 빛을 받는다
    p.rotateY(k * Math.PI / 3); p.userData.t = t; parts.push(p);
  }
  GRASS = parts; return parts;
}

// —— 야자: 휜 줄기(야자 껍질 사진, 잎자국 고리) + V자로 접힌 깃털잎 + 늘어진 마른 잎 + 코코넛 송이 ——
let PALM = null;
function palmMats() {
  if (PALM) return PALM;
  const bark = realNew('bark_palm', { uv: true, vary: .18, rough: 1, tint: '#b4a690' });
  PALM = { bark, frond: leafy('frond', { sway: .9, trans: .55, radial: false, tint: '#bcc6a0' }), dry: leafy('frond', { sway: .4, trans: .2, radial: false, tint: '#b08850' }),
    coco: new THREE.MeshStandardMaterial({ color: '#4a3a1c', roughness: .55 }), cocoG: new THREE.MeshStandardMaterial({ color: '#3f5a1c', roughness: .5 }) };
  return PALM;
}
// 깃털잎 하나: 뿌리에서 바깥으로 뻗었다가 무게로 휘어 내려온다. 가운데 줄기를 높여 V로 접는다
function frondGeo(len, lift, droop, twist) {
  const nx = 16, ny = 4, pos = [], uv = [], idx = [], wid = len * .3;
  for (let i = 0; i <= nx; i++) { const u = i / nx, x = u * len, y = lift * u * len - droop * u * u * len, tw = twist * u;
    for (let j = 0; j <= ny; j++) { const v = j / ny, s = (v - .5) * 2, w = wid * (.35 + .65 * Math.sin(Math.PI * Math.min(1, u * 1.05 + .05))) * .5;
      const fold = (1 - Math.abs(s)) * w * .38;                    // V자 접힘: 가운데가 높다
      const zz = s * w * Math.cos(tw), yy = y + fold - s * w * Math.sin(tw) - Math.abs(s) * w * .25 * u;
      pos.push(x, yy, zz); uv.push(.01 + u * .97, v); } }
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const a = i * (ny + 1) + j, b = a + ny + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(pos.length).fill(1), 3)); return g;
}
export function palm(R, s = 1) {
  const PM = palmMats(), g = new THREE.Group(), lean = .12 + R(1) * .38, ang = R(2) * 6.283, H = 4.2 + R(3) * 2.2;
  const pts = []; for (let i = 0; i <= 44; i++) { const u = i / 44, y = u * (H + .05), ring = ((y / .13) % 1 < .22 ? .014 : 0) * (u > .08 ? 1 : 0); pts.push(new THREE.Vector2(.12 + .05 * (1 - u) + .13 * Math.exp(-u * 22) + ring, y)); }
  const tg = new THREE.LatheGeometry(pts, 14), tp = tg.attributes.position, tuv = tg.attributes.uv, bend = (u) => Math.pow(u, 1.7) * lean * H;
  for (let i = 0; i < tp.count; i++) { const y = tp.getY(i), u = Math.min(1, y / H), off = bend(u); tp.setX(i, tp.getX(i) + Math.cos(ang) * off); tp.setZ(i, tp.getZ(i) + Math.sin(ang) * off); tuv.setY(i, y / 1.3); tuv.setX(i, tuv.getX(i) * .75); }
  tg.computeVertexNormals();
  const trunk = new THREE.Mesh(tg, PM.bark); trunk.castShadow = trunk.receiveShadow = true; g.add(trunk);
  const px = Math.cos(ang) * bend(1), pz = Math.sin(ang) * bend(1);
  const crown = new THREE.Group(); crown.position.set(px, H, pz); g.add(crown);
  const knob = new THREE.Mesh(new THREE.CylinderGeometry(.16, .2, .5, 10).translate(0, -.15, 0), PM.bark); knob.userData.small = true; crown.add(knob);
  const nf = 17 + Math.floor(R(5) * 6), parts = [], dry = [];
  for (let k = 0; k < nf; k++) { const tier = k % 3, len = (2.9 + R(30 + k) * 1.2) * (tier === 2 ? .8 : 1), up = [.75, .4, 1.05][tier] + (R(40 + k) - .5) * .3, f = frondGeo(len, up, [1.05, 1.25, .85][tier] + R(50 + k) * .35, (R(60 + k) - .5) * 1.1);
    f.rotateZ(0); f.rotateY(k / nf * 6.283 * 2.618 + R(20 + k) * .4); f.translate(0, .05 + tier * .06, 0); parts.push(f); }
  for (let k = 0; k < 3; k++) { const f = frondGeo(1.9 + R(70 + k) * .6, -.6, .3, .3); f.rotateY(R(80 + k) * 6.283); f.translate(0, -.15, 0); dry.push(f); }
  const fm = new THREE.Mesh(mergeG(parts), PM.frond); fm.castShadow = true; fm.receiveShadow = true; fm.customDepthMaterial = PM.frond.userData.depth; crown.add(fm);
  const dm = new THREE.Mesh(mergeG(dry), PM.dry); dm.castShadow = true; dm.customDepthMaterial = PM.dry.userData.depth; crown.add(dm);
  for (let k = 0; k < 3 + Math.floor(R(6) * 4); k++) { const a = k * 2.1 + R(90 + k), c = new THREE.Mesh(new THREE.SphereGeometry(.12, 10, 8).scale(1, 1.12, 1), R(95 + k) > .5 ? PM.coco : PM.cocoG); c.position.set(Math.cos(a) * .2, -.22 - R(97 + k) * .12, Math.sin(a) * .2); c.castShadow = true; c.userData.small = true; crown.add(c); }
  g.scale.setScalar(s); g.userData.crown = crown; g.userData.ph = R(4) * 6; return g;
}
function mergeG(list) {
  let n = 0, m = 0; for (const g of list) { n += g.attributes.position.count; m += g.index.count; }
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), U = new Float32Array(n * 2), C = new Float32Array(n * 3), I = new Uint32Array(m); let o = 0, oi = 0;
  for (const g of list) { P.set(g.attributes.position.array, o * 3); N.set(g.attributes.normal.array, o * 3); U.set(g.attributes.uv.array, o * 2); C.set(g.attributes.color.array, o * 3); const ix = g.index.array; for (let i = 0; i < ix.length; i++) I[oi + i] = ix[i] + o; o += g.attributes.position.count; oi += ix.length; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2)); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setIndex(new THREE.BufferAttribute(I, 1)); return g;
}

// —— 지형: 모래·젖은 모래·풀·흙·절벽 사진을 섬마다 구운 섞기 지도(R 모래, G 젖은 모래, B 흙, A 절벽, 나머지 풀)로 섞는다 ——
// 질감 높낮이로 경계를 가르고, 넓은 얼룩과 두 배율로 반복 무늬를 지운다. 절벽은 삼면 투영. 정점색 = 틈·나무 그늘
const TL = [['isle_t_sand', 2.4, 1.3], ['sand_wet', 2.2, 1.0], ['isle_t_grass', 1.9, 1.15], ['isle_t_dirt', 1.7, .55], ['cliff', 4.2, .95]];
export function terrainMat(ctl, ext) {
  const mt = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, vertexColors: true });
  const u = { tCtl: { value: ctl }, tExt: { value: ext } };
  TL.forEach(([n], i) => { u['tD' + i] = { value: photo(n, 'd') }; u['tN' + i] = { value: photo(n, 'n') }; });
  mt.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = 'varying vec3 vWP, vWN; varying vec2 vCu; uniform float tExt;\n' + sh.vertexShader.replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
 vWP = (modelMatrix * vec4(transformed, 1.)).xyz; vWN = normalize(mat3(modelMatrix) * objectNormal); vCu = (position.xz + tExt) / (2. * tExt);`);
    sh.fragmentShader = `varying vec3 vWP, vWN; varying vec2 vCu; uniform sampler2D tCtl, tD0, tN0, tD1, tN1, tD2, tN2, tD3, tN3, tD4, tN4; vec3 tNw; float tRo;
 float th(vec2 p){ vec3 a = fract(vec3(p.xyx) * .1031); a += dot(a, a.yzx + 33.33); return fract((a.x + a.y) * a.z); }
 float tn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(th(i), th(i + vec2(1, 0)), f.x), mix(th(i + vec2(0, 1)), th(i + vec2(1, 1)), f.x), f.y); }
 float tl(vec3 c){ return dot(c, vec3(.3, .55, .15)); }
 vec2 tnr(vec4 s){ return s.xy * 2. - 1.; }
` + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
 {
  vec3 P = vWP, gn = normalize(vWN); vec4 w = texture2D(tCtl, vCu);
  float mac = tn(P.xz * .09) * .55 + tn(P.xz * .31 + 7.) * .3 + tn(P.xz * 1.3) * .15;
  // 두 배율·돌린 좌표로 같은 무늬가 늘어서지 않게
  vec2 q = P.xz; mat2 rt = mat2(.8, -.6, .6, .8); float mx = smoothstep(.38, .62, mac);
  vec2 u0 = q / ${f6(TL[0][1])}, u1 = q / ${f6(TL[1][1])}, u2 = q / ${f6(TL[2][1])}, u3 = q / ${f6(TL[3][1])};
  vec4 c0 = mix(texture2D(tD0, u0), texture2D(tD0, rt * u0 * .43 + .37), mx), s0 = mix(texture2D(tN0, u0), texture2D(tN0, rt * u0 * .43 + .37), mx);
  vec4 c1 = texture2D(tD1, u1), s1 = texture2D(tN1, u1);
  vec4 c2 = mix(texture2D(tD2, u2), texture2D(tD2, rt * u2 * .41 + .21), mx), s2 = mix(texture2D(tN2, u2), texture2D(tN2, rt * u2 * .41 + .21), mx);
  vec4 c3 = texture2D(tD3, u3), s3 = texture2D(tN3, u3);
  // 절벽: 삼면 투영
  vec3 bw = pow(abs(gn), vec3(4.)); bw /= bw.x + bw.y + bw.z; vec3 pc = P / ${f6(TL[4][1])};
  vec4 cx = texture2D(tD4, pc.zy), cy = texture2D(tD4, pc.xz), cz = texture2D(tD4, pc.xy), nx = texture2D(tN4, pc.zy), ny = texture2D(tN4, pc.xz), nz = texture2D(tN4, pc.xy);
  vec4 c4 = cx * bw.x + cy * bw.y + cz * bw.z; float r4 = nx.b * bw.x + ny.b * bw.y + nz.b * bw.z;
  vec3 n4 = normalize(gn + vec3(0., tnr(nx).y, tnr(nx).x) * bw.x + vec3(tnr(ny).x, 0., tnr(ny).y) * bw.y + vec3(tnr(nz).x, tnr(nz).y, 0.) * bw.z);
  // 높낮이 섞기: 무게 + 질감 밝기(높이 대신) → 가장 높은 것 근처만 남긴다
  float wg = max(0., 1. - w.r - w.g - w.b - w.a);
  float h0 = w.r + tl(c0.rgb) * .5, h1 = w.g + tl(c1.rgb) * .35, h2 = wg + tl(c2.rgb) * .6 + (mac - .5) * .15, h3 = w.b + tl(c3.rgb) * .45, h4 = w.a + tl(c4.rgb) * .5;
  float hm = max(max(max(h0, h1), max(h2, h3)), h4) - .16;
  float b0 = max(h0 - hm, 0.) * step(.002, w.r), b1 = max(h1 - hm, 0.) * step(.002, w.g), b2 = max(h2 - hm, 0.) * step(.002, wg), b3 = max(h3 - hm, 0.) * step(.002, w.b), b4 = max(h4 - hm, 0.) * step(.002, w.a);
  float bs = b0 + b1 + b2 + b3 + b4 + 1e-5; b0 /= bs; b1 /= bs; b2 /= bs; b3 /= bs; b4 /= bs;
  c2.rgb *= vec3(.92, 1.08, .78);
  vec3 col = c0.rgb * ${f6(TL[0][2])} * b0 + c1.rgb * ${f6(TL[1][2])} * b1 + c2.rgb * ${f6(TL[2][2])} * b2 + c3.rgb * ${f6(TL[3][2])} * b3 + c4.rgb * ${f6(TL[4][2])} * b4;
  col *= .86 + .28 * mac;                                                   // 넓은 얼룩
  diffuseColor.rgb *= col;
  tRo = s0.b * b0 + s1.b * b1 + s2.b * b2 + s3.b * b3 + r4 * b4;
  vec2 pn = tnr(s0) * b0 + tnr(s1) * b1 + tnr(s2) * b2 + tnr(s3) * b3;
  vec3 T = normalize(vec3(1., 0., 0.) - gn * gn.x), B = normalize(cross(T, gn));
  vec3 np = normalize(gn * max(.2, 1. - b4) + T * pn.x + B * pn.y);
  tNw = normalize(mix(np, n4, b4));
 }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(roughness * tRo, .05, 1.);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal = normalize((viewMatrix * vec4(tNw, 0.)).xyz);');
  };
  mt.customProgramCacheKey = () => 'isleTerrain';
  return mt;
}
const f6 = x => (+x).toFixed(4);
