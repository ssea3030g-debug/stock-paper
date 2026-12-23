// 배 스레드 공용: 뗏목·배·갑판 설치물·해적선에 쓰는 사진 재질과 실사 모델(GLB) 불러오기.
// 재질 '갈래'(fam)는 이름만 정해 두고, 실제 결 방향은 regrain()이 물체 모양(가장 긴 축)을 보고 고른다.
import * as THREE from 'three';
import { real, photo } from './look.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clone as skClone } from 'three/addons/utils/SkeletonUtils.js';

// —— 재질 갈래: 처음에 주는 재질은 자리표(결 방향 미정). regrain()이 결을 맞춘 진짜 재질로 바꾼다 ——
const FAMS = new Map();
export function fam(name, o = {}, extra = {}) {   // 자리표 재질(그려지지 않는다: regrain이 반드시 바꾼다)
  const key = JSON.stringify([name, o, extra]); if (FAMS.has(key)) return FAMS.get(key);
  const mm = new THREE.MeshStandardMaterial({ color: o.tint || '#ffffff' }); mm.userData.fam = { name, o, ...extra }; mm.userData.tile = 4; FAMS.set(key, mm); return mm;
}
const AX = ['x', 'y', 'z'];
const _b = new THREE.Box3(), _s = new THREE.Vector3();
function grainOf(geo) { if (!geo.boundingBox) geo.computeBoundingBox(); geo.boundingBox.getSize(_s); const a = [_s.x, _s.y, _s.z]; return AX[a.indexOf(Math.max(...a))]; }
const ROPE_P = .11;    // 밧줄 질감 한 장 = 길이 11cm
function ropeUV(geo) {   // 원환·관 기하의 UV를 실제 길이에 맞춘다 (u = 밧줄 길이)
  if (geo.userData.ropeUV) return true; const p = geo.parameters; let L = 0;
  if (geo.type === 'TorusGeometry') L = 2 * Math.PI * p.radius * (p.arc / (2 * Math.PI));
  else if (geo.type === 'TubeGeometry') L = p.path.getLength();
  else return false;
  const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * L / ROPE_P);
  uv.needsUpdate = true; geo.userData.ropeUV = true; return true;
}
function pick(me, m) {
  const F = m && m.userData && m.userData.fam; if (!F) return m;
  if (F.rope) { if (ropeUV(me.geometry)) return real(F.name, { ...F.o, uv: true }); return real(F.name, { ...F.o, m: ROPE_P * 1.4, grain: grainOf(me.geometry) }); }
  if (F.cap) return real(F.name, { ...F.o, uv: true });
  return real(F.name, { ...F.o, grain: F.grain || grainOf(me.geometry) });
}
export function regrain(root) {
  root.traverse(me => { if (!me.isMesh || me.userData.noRegrain) return; const m = me.material;
    if (Array.isArray(m)) { if (m.some(x => x.userData && x.userData.fam)) me.material = m.map(x => pick(me, x)); }
    else if (m && m.userData && m.userData.fam) me.material = pick(me, m);
    if (me.material && me.material.userData && me.material.userData.real) { me.castShadow = me.castShadow !== false; me.receiveShadow = true; } });
  return root;
}

// —— 배의 기본 재질 갈래 ——
export const SM = {
  deck: [fam('planks', { m: 1.8 }), fam('planks_grey', { m: 1.6, tint: '#d8d0c8' }), fam('ship_hullplank', { m: 1.7 })],   // 갑판 판자 세 가지(오래된 정도)
  log: fam('driftwood', { m: 1.6, tint: '#c8b8a8' }),              // 바닷물에 바랜 통나무 껍질
  pole: fam('wood', { m: .9, tint: '#b8a890' }),                   // 깎은 나무(돛대·활대·노)
  beam: fam('planks_dark', { m: 2 }),                               // 짙은 각재
  cap: fam('ship_end', {}, { cap: true }),                          // 통나무 마구리 (원기둥 뚜껑 UV)
  rope: fam('ship_rope', { rough: 1 }, { rope: true }),
  hull: fam('ship_hullplank', { m: 2.2 }),
  tar: fam('ship_tar', { m: 2.0 }),
  iron: fam('metal', { m: 1.2, metal: .55, tint: '#9a9a9e' }),
  rust: fam('rust_heavy', { m: 1.2, metal: .3 }),
  rustLight: fam('rust', { m: .8, metal: .45 }),
  cloth: fam('linen', { m: .5, tint: '#d8ccb0' }),
  burlap: fam('burlap', { m: .4 }),
  leather: fam('leather', { m: .5 }),
  stone: fam('rock', { m: 1.2 }),
  bamboo: fam('ship_bamboo', { m: 1.2 }),
  thatch: fam('thatch', { m: .8 }),
  soil: fam('dirt', { m: .8, tint: '#8a7a6a' }),
};
// 돛: 돛천(이음새·얼룩) 사진을 평면 UV로. tint로 색만 바꾼다
export function sailMat(tint = '#f0e8dc', o = {}) { return real('ship_sail', { uv: true, both: true, tint, rough: 1, ...o }); }
export const SAIL_TILE = 2;    // 돛천 질감 한 장 = 2m (평면 UV 0~1을 돛 크기/2로 늘려 쓴다)

// —— 실사 모델: tex/ship_m_<이름>.txt (GLB를 base64로. 아티팩트는 .bin을 막는다) ——
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const base = new URL('./tex/', import.meta.url).href, GLB = new Map();
export function glb(name) {
  if (!GLB.has(name)) GLB.set(name, fetch(base + 'ship_m_' + name + '.txt').then(r => { if (!r.ok) throw new Error(name); return r.text(); }).then(t => {
    const s = atob(t.trim()), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
    return new Promise((res, rej) => loader.parse(b.buffer, '', g => { const sc = prep(g.scene); NOW.set(name, sc); res(sc); }, rej)); }).catch(e => { console.warn('모델 없음', name, e); return null; }));
  return GLB.get(name);
}
const NOW = new Map();
export const glbNow = name => NOW.get(name) || null;   // 이미 받은 모델(없으면 null: 받기 시작만 한다)
export const cloneModel = src => skClone(src);
function prep(sc) { sc.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.userData.keepGeo = true; o.userData.noRegrain = true; const m = o.material; if (m) { m.envMapIntensity = 1; if (m.map) m.map.anisotropy = 8; } } }); return sc; }
// 자리표(지금의 단순 모양)를 먼저 두고, 모델이 오면 바꿔 끼운다. fit(모델) → 모델에 위치·크기를 맞춘다
export function swapIn(holder, name, fit) {
  holder.userData.swap = [name, fit];
  glb(name).then(src => { if (!src) return; const m = skClone(src); fit && fit(m, src); holder.children.slice().forEach(c => { if (c.userData.placeholder) holder.remove(c); }); holder.add(m); holder.userData.real = m; if (holder.userData.onReal) holder.userData.onReal(m); });
  return holder;
}
// 모델을 바닥 가운데에 세우고 가장 긴 수평 길이가 size(m)가 되게
export function fitBox(m, size, o = {}) {
  _b.setFromObject(m); _b.getSize(_s); const k = o.h ? o.h / _s.y : size / Math.max(_s.x, _s.z); m.scale.multiplyScalar(k);
  _b.setFromObject(m); const c = _b.getCenter(new THREE.Vector3()); m.position.x -= c.x; m.position.z -= c.z; m.position.y -= _b.min.y; return m;
}
// 여러 물건이 든 모델에서 이름 하나만 남긴다 (나머지는 떼어 낸다)
export function only(m, name) { const keep = m.getObjectByName(name); if (!keep) return m; keep.parent.updateMatrixWorld(true); const g = new THREE.Group(); keep.updateMatrixWorld(true); keep.matrixWorld.decompose(keep.position, keep.quaternion, keep.scale); keep.removeFromParent(); m.clear(); m.add(keep); m.position.set(0, 0, 0); m.rotation.set(0, 0, 0); m.scale.set(1, 1, 1); return m; }
// 자리표째 복제: 모델이 아직 안 왔으면 복제본도 오는 대로 바꿔 끼운다
export function cloneHeld(h) { const c = h.clone(); if (!h.userData.real && h.userData.swap) { c.userData = { ...h.userData }; swapIn(c, ...h.userData.swap); } return c; }
export const holderOf = (...ph) => { const g = new THREE.Group(); for (const p of ph) { p.userData.placeholder = true; p.traverse(o => { o.userData.keepGeo = true; }); g.add(p); } return g; };

// —— 불꽃: 흔들리는 잡음으로 모양을 잡는 가산 혼합 판 두 장(엇갈려 세움). 화덕·훈연기·기관이 같이 쓴다 ——
const flameU = { uT: { value: 0 } };
const flameM = new THREE.ShaderMaterial({ uniforms: flameU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: `uniform float uT; varying vec2 vU;
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.), f.x), f.y); }
float fb(vec2 p){ return .5 * n(p) + .25 * n(p * 2.1) + .125 * n(p * 4.3); }
void main(){
  vec2 p = vU; float y = p.y;
  float d = fb(vec2(p.x * 3., y * 2.4 - uT * 2.6)) ;
  float w = (1. - y) * .42 + .03;                                // 위로 갈수록 좁아진다
  float x = abs(p.x - .5 + (d - .5) * .35 * y);
  float f = smoothstep(w, w * .35, x) * smoothstep(1., .25, y + (d - .5) * .5) * smoothstep(0., .08, y);
  vec3 c = mix(vec3(1., .32, .05), vec3(1., .78, .38), smoothstep(.2, .9, f)); c = mix(c, vec3(1., .95, .8), smoothstep(.85, 1., f) * (1. - y));
  gl_FragColor = vec4(c * f * 2.2, f);
}` });
export function flameMesh(w = .2, h = .34) {
  const g = new THREE.Group(), geo = new THREE.PlaneGeometry(w, h).translate(0, h / 2, 0);
  for (let k = 0; k < 2; k++) { const m = new THREE.Mesh(geo, flameM); m.rotation.y = k * Math.PI / 2; m.renderOrder = 3; m.onBeforeRender = () => { flameU.uT.value = performance.now() / 1000; }; g.add(m); }
  return g;
}
