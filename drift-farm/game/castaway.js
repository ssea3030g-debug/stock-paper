// 후프(주인공): 실사 사람 모델(MakeHuman CC0 바탕, realtime/hero/ 스크립트로 구움)에 뼈대를 얹어 모든 동작을 계산으로 만든다.
// 밀짚모자, 빨간 스카프, 걷어 올린 셔츠 소매, 남색 반바지. 옷은 같은 모델에서 구역만 숨겨 긴팔/반팔, 긴바지/반바지를 바꾼다(setOutfit).
// 사용법은 예전과 같다: root(발 위치), mesh(몸 전체), frame(포즈 이름), update(dt, heading, t), walk, sit, reach, chopU, rowT, hand(), tint(), face()
// 더한 것: grips(sd, 점, 축) — 노를 저을 때 손이 쥘 노 손잡이(월드)를 알려 주면 손이 그 자리를 감아쥔다.
import * as THREE from 'three';
import { Rig, V, clamp, sm, wrap, damp } from './hero.js';
import { real } from './look.js';

export const SPX = 1 / 30;
const BASE = new URL('./', import.meta.url);
function unb64(t) { const s = atob(t), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a.buffer; }
const [DATA, BIN] = await Promise.all([fetch(new URL('hero.json', BASE)).then(r => r.json()), fetch(new URL('hero.txt', BASE)).then(r => r.text()).then(unb64)]);
const T8 = { float32: Float32Array, int8: Int8Array, uint8: Uint8Array, uint16: Uint16Array };
const view = ([o, n, t]) => new T8[t](BIN, o, n);

// —— 형상: 부위마다 한 번만 만들어 모든 주인공이 함께 쓴다. 법선 넷째 값은 구석 그늘(AO) → 정점색 ——
const GEO = {};
for (const [k, p] of Object.entries(DATA.parts)) {
  const g = new THREE.BufferGeometry(), nr = view(p.nor), n = nr.length / 4, N = new Float32Array(n * 3), C = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const x = nr[i * 4] / 127, y = nr[i * 4 + 1] / 127, z = nr[i * 4 + 2] / 127, l = Math.hypot(x, y, z) || 1; N[i * 3] = x / l; N[i * 3 + 1] = y / l; N[i * 3 + 2] = z / l; const a = .25 + .75 * Math.pow(nr[i * 4 + 3] / 127, 1.15); C[i * 3] = C[i * 3 + 1] = C[i * 3 + 2] = a; }
  g.setAttribute('position', new THREE.BufferAttribute(view(p.pos), 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(view(p.uv), 2)); g.setAttribute('skinIndex', new THREE.BufferAttribute(view(p.si), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(view(p.sw), 4, true));
  if (p.zone) g.setAttribute('zone', new THREE.BufferAttribute(view(p.zone), 1)); g.setIndex(new THREE.BufferAttribute(view(p.idx), 1)); g.boundingSphere = new THREE.Sphere(V(0, .9, 0), 1.2); GEO[k] = g;
}
// —— 애니풍 눈(사용자 요청 2026-12-23): 눈 둘레를 돋보기처럼 키워 눈매를 크고 둥글게 ——
// 눈알마다 가운데를 구해, 그 둘레의 살·속눈썹·눈썹·눈알을 앞에서 본 평면(x, y)으로 밀어낸다(가운데일수록 많이, 세로를 더).
{
  const ep = GEO.eyes.attributes.position, C = [V(), V()], n = [0, 0];
  for (let i = 0; i < ep.count; i++) { const s = ep.getX(i) > 0 ? 0 : 1; C[s].x += ep.getX(i); C[s].y += ep.getY(i); C[s].z += ep.getZ(i); n[s]++; }
  C.forEach((c, s) => c.divideScalar(n[s] || 1));
  const AX = .7, AY = 1.3, R = .023, RZ = .045;
  for (const k of ['body', 'eyes', 'lash', 'brow']) { const p = GEO[k]?.attributes.position; if (!p) continue;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), c = C[x > 0 ? 0 : 1], dx = x - c.x, dy = p.getY(i) - c.y, dz = p.getZ(i) - c.z;
      const w = Math.exp(-(dx * dx + dy * dy) / (R * R) - (dz * dz) / (RZ * RZ)); if (w < 1e-3) continue;
      p.setXY(i, c.x + dx * (1 + AX * w), c.y + dy * (1 + AY * w)); } }
}
// 눈 질감: 크고 진한 홍채(위는 짙고 아래로 갈수록 호박색), 굵은 테, 큰 동공, 흰 반짝이 둘(스스로 빛남)
function animeEye() {
  const N = 512, mk = () => { const c = document.createElement('canvas'); c.width = c.height = N; return c; }, cv = mk(), em = mk(), g = cv.getContext('2d'), e = em.getContext('2d');
  g.fillStyle = '#d9d2cc'; g.fillRect(0, 0, N, N); e.fillStyle = '#000'; e.fillRect(0, 0, N, N);
  g.fillStyle = '#b8c8ff'; g.beginPath(); g.arc(.935 * N, .935 * N, .06 * N, 0, 7); g.fill();   // 각막 자리 표시(셰이더가 버림)
  for (const [u, v] of [[.29, .70], [.70, .29]]) {
    const X = u * N, Y = v * N, ri = .175 * N;
    let gr = g.createRadialGradient(X, Y, ri, X, Y, .3 * N); gr.addColorStop(0, '#f1ece6'); gr.addColorStop(1, '#b9aea6'); g.fillStyle = gr; g.beginPath(); g.arc(X, Y, .3 * N, 0, 7); g.fill();
    g.save(); g.beginPath(); g.arc(X, Y, ri, 0, 7); g.clip();
    gr = g.createLinearGradient(X, Y - ri, X, Y + ri); gr.addColorStop(0, '#120804'); gr.addColorStop(.45, '#3e1d0c'); gr.addColorStop(.8, '#9a5622'); gr.addColorStop(1, '#d89a48'); g.fillStyle = gr; g.fillRect(X - ri, Y - ri, 2 * ri, 2 * ri);
    for (let a = 0; a < 48; a++) { const t = a / 48 * Math.PI * 2; g.strokeStyle = `rgba(${a % 2 ? '255,190,110' : '30,12,4'},.18)`; g.lineWidth = 2; g.beginPath(); g.moveTo(X + Math.cos(t) * ri * .45, Y + Math.sin(t) * ri * .45); g.lineTo(X + Math.cos(t) * ri * .95, Y + Math.sin(t) * ri * .95); g.stroke(); }
    gr = g.createLinearGradient(X, Y - ri, X, Y); gr.addColorStop(0, 'rgba(0,0,0,.65)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(X - ri, Y - ri, 2 * ri, ri);   // 윗눈꺼풀 그늘
    g.fillStyle = '#070302'; g.beginPath(); g.ellipse(X, Y, .07 * N, .08 * N, 0, 0, 7); g.fill();
    g.restore(); g.strokeStyle = '#0c0503'; g.lineWidth = .018 * N; g.beginPath(); g.arc(X, Y, ri - .008 * N, 0, 7); g.stroke();
    for (const [ox, oy, r] of [[-.065, -.06, .045], [.06, .055, .02]]) for (const c of [g, e]) { c.fillStyle = '#fff'; c.beginPath(); c.ellipse(X + ox * N, Y + oy * N, r * N, r * N * 1.15, 0, 0, 7); c.fill(); }
  }
  const T = c => { const t = new THREE.CanvasTexture(c); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  return { map: T(cv), emissiveMap: T(em) };
}
// —— 질감 ——
const TL = new THREE.TextureLoader(), TEX = {};
const tex = (n, srgb = true) => { if (TEX[n]) return TEX[n]; const t = TL.load(new URL('tex/hero_' + n + '.webp', BASE).href); t.flipY = false; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 8; t.wrapS = t.wrapT = THREE.RepeatWrapping; return TEX[n] = t; };
const lin = (r, g, b) => new THREE.Color().setRGB(r, g, b, THREE.LinearSRGBColorSpace);

// 살갗: 빛이 살 속으로 번져 그늘 경계가 붉고 부드럽게 넘어간다(채널마다 감싸는 정도가 다르다)
const SKIN_DIRECT = THREE.ShaderChunk.lights_physical_pars_fragment.replace('reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );',
  `{ float wNL = dot( geometryNormal, directLight.direction ); vec3 wr = vec3( .42, .17, .10 ); vec3 sss = clamp( ( vec3( wNL ) + wr ) / ( 1. + wr ), 0., 1. );
   reflectedLight.directDiffuse += directLight.color * sss * BRDF_Lambert( material.diffuseColor ); }`);
// 옷 구역 숨기기(0 살, 1 팔뚝 살, 2 종아리 살, 3 아래 소매, 4 아래 바지, 5 걷은 소매 단, 6 접은 바짓단) + 윗옷/아랫도리 색
function patch(m, U, o = {}) {
  m.defines = { ...(m.defines || {}), NO_WEATHER: 1 };
  m.onBeforeCompile = sh => {
    sh.uniforms.uHide = U.hide; if (o.cloth) { sh.uniforms.uTop = U.top; sh.uniforms.uBot = U.bot; }
    sh.vertexShader = 'attribute float zone; varying float vZone;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vZone = zone;');
    let f = 'uniform float uHide[8]; varying float vZone;\n' + (o.cloth ? 'uniform vec3 uTop, uBot;\n' : '') + sh.fragmentShader.replace('void main() {', 'void main() {\n if (uHide[int(vZone + .5)] > .5) discard;');
    if (o.cloth) f = f.replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb *= (vMapUv.x > .36 && vMapUv.x < .71) ? uBot : uTop;');
    if (o.eye) f = f.replace('#include <map_fragment>', '#include <map_fragment>\n if (diffuseColor.b > diffuseColor.r * 1.2) discard;');   // 눈 겉껍질(각막 자리 파란 칠)은 버리고 눈알만
    if (o.skin) f = f.replace('#include <lights_physical_pars_fragment>', SKIN_DIRECT);
    sh.fragmentShader = f;
  };
  m.customProgramCacheKey = () => 'hero' + (o.cloth ? 'c' : '') + (o.skin ? 's' : '') + (o.eye ? 'e' : '');
  return m;
}
function depthMat(U) { const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); d.onBeforeCompile = sh => { sh.uniforms.uHide = U.hide; sh.vertexShader = 'attribute float zone; varying float vZone;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vZone = zone;'); sh.fragmentShader = 'uniform float uHide[8]; varying float vZone;\n' + sh.fragmentShader.replace('void main() {', 'void main() {\n if (uHide[int(vZone + .5)] > .5) discard;'); }; d.customProgramCacheKey = () => 'herodepth'; return d; }

function materials(U) {
  const S = (o, p = {}) => patch(new THREE.MeshStandardMaterial({ vertexColors: true, ...o }), U, p);
  const cut = { alphaTest: .45, side: THREE.DoubleSide, transparent: false };
  return {
    body: S({ map: tex('skin_d'), color: lin(.78, .70, .64), roughness: .55 }, { skin: 1 }),
    cloth: S({ map: tex('cloth_d'), normalMap: tex('cloth_n', false), normalScale: new THREE.Vector2(1.2, 1.2), roughness: .9, side: THREE.DoubleSide }, { cloth: 1 }),
    shoes: S({ map: tex('shoes_d'), normalMap: tex('shoes_n', false), color: lin(.55, .5, .48), roughness: .6 }),
    hair: S({ map: tex('hair_d'), color: lin(.22, .18, .16), roughness: .75, ...cut }),
    eyes: S({ ...animeEye(), emissive: lin(1, 1, 1), emissiveIntensity: 1.2, roughness: .08 }, { eye: 1 }),
    brow: S({ map: tex('brow_d'), roughness: .8, ...cut }), lash: S({ map: tex('lash_d'), roughness: .8, ...cut }),
    hat: S({ map: tex('straw_d'), normalMap: tex('straw_n', false), normalScale: new THREE.Vector2(1.3, 1.3), roughness: .75, side: THREE.DoubleSide }),
    band: S({ map: tex('weave_d'), normalMap: tex('weave_n', false), color: lin(.05, .032, .022), roughness: .7 }),
    scarf: S({ map: tex('weave_d'), normalMap: tex('weave_n', false), normalScale: new THREE.Vector2(.6, .6), color: lin(.24, .009, .007), roughness: .85, side: THREE.DoubleSide }),
  };
}

// —— 도끼: 물푸레나무 자루, 대장간 쇠 머리. 자루 끝(0)에서 머리 쪽(+y)으로 ——
function makeAxe() {
  const g = new THREE.Group(), wd = real('wood_fine', { m: .5, grain: 'y', tint: '#c8a27a', rough: .8 }), fe = real('metal', { m: .3, metal: .85, rough: .55, tint: '#b8b2aa' });
  const pr = [[0, .018], [.01, .019], [.03, .0165], [.25, .0145], [.45, .016], [.62, .0175], [.66, .017]].map(([y, r]) => new THREE.Vector2(r, y));
  const h = new THREE.Mesh(new THREE.LatheGeometry(pr, 14).scale(1, 1, .8), wd); h.castShadow = true; g.add(h);
  // 머리: 볼록한 날, 눈구멍 쪽이 두껍고 날 쪽이 얇은 쐐기
  const sh = new THREE.Shape(); sh.moveTo(-.035, -.04); sh.lineTo(.03, -.035); sh.quadraticCurveTo(.12, -.06, .155, -.075); sh.quadraticCurveTo(.175, 0, .155, .075); sh.quadraticCurveTo(.12, .055, .03, .035); sh.lineTo(-.035, .04); sh.closePath();
  const hg = new THREE.ExtrudeGeometry(sh, { depth: .03, bevelEnabled: true, bevelThickness: .006, bevelSize: .004, bevelSegments: 2, curveSegments: 10 }); hg.translate(0, 0, -.015);
  { const p = hg.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), k = 1 - clamp((x - .02) / .14, 0, 1) * .85; p.setZ(i, p.getZ(i) * k); } hg.computeVertexNormals(); }
  const hd = new THREE.Mesh(hg, fe); hd.rotation.y = Math.PI / 2; hd.position.y = .6; hd.castShadow = true; g.add(hd);
  const pole = new THREE.Mesh(new THREE.BoxGeometry(.032, .05, .03), fe); pole.position.set(0, .6, -.045); pole.castShadow = true; g.add(pole);
  return g;
}

const K = { throw: 22, wind: 22, follow: 18, chop: 24, row: 9, swim: 7, sail: 6 };
const L3 = (a, b, f, o = V()) => o.set(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f);

export function makeCastaway() {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body); root.userData.char = 'hero';
  const rig = new Rig(DATA); body.add(rig.top);
  const U = { hide: { value: [0, 0, 0, 1, 1, 0, 0, 0] }, top: { value: lin(1, 1, 1) }, bot: { value: lin(1, 1, 1) } };
  let M = materials(U); const dm = depthMat(U), parts = {};
  for (const k of Object.keys(GEO)) { const o = new THREE.SkinnedMesh(GEO[k], M[k]); o.bind(rig.skel, new THREE.Matrix4()); o.frustumCulled = false; o.castShadow = k !== 'lash' && k !== 'brow' && k !== 'eyes'; o.receiveShadow = true; if (!GEO[k].attributes.zone) GEO[k].setAttribute('zone', new THREE.BufferAttribute(new Uint8Array(GEO[k].attributes.position.count), 1)); if (k === 'body' || k === 'cloth') o.customDepthMaterial = dm; o.renderOrder = k === 'hair' || k === 'brow' || k === 'lash' ? 1 : 0; body.add(o); parts[k] = o; }
  const axe = makeAxe(); axe.visible = false; body.add(axe);
  // 옷 바꾸기: 소매·바지 길이와 색. 색은 질감에 곱한다(흰색 = 본래 색)
  const outfit = { top: { sleeve: 'short', color: '#ffffff' }, bottom: { length: 'short', color: '#ffffff' } };
  const setOutfit = o => { if (o?.top) Object.assign(outfit.top, o.top); if (o?.bottom) Object.assign(outfit.bottom, o.bottom);
    const ls = outfit.top.sleeve === 'long', lp = outfit.bottom.length === 'long', h = U.hide.value; h[1] = ls ? 1 : 0; h[5] = ls ? 1 : 0; h[3] = ls ? 0 : 1; h[2] = lp ? 1 : 0; h[6] = lp ? 1 : 0; h[4] = lp ? 0 : 1;
    U.top.value.set(outfit.top.color); U.bot.value.set(outfit.bottom.color); };

  // —— 상태 ——
  const st = { run: 0, init: false, prev: V(), prevH: 0, vel: V(), phase: 0, gait: 0, pel: 0, look: 0, t: 0, swim: 0, row: 0, sit: 0, stand: 1, idle: 0, br: 0 };
  const feet = [0, 1].map(i => ({ i, side: i ? -1 : 1, p: V((i ? -1 : 1) * rig.hipX, 0, 0), yaw: 0, sw: false, from: V(), fy: 0, pitch: 0, p0: 0, y: 0 }));
  // 부드럽게 옮겨 가는 자세 값(모델 좌표)
  const C = { hand: { l: V(.22, .87, .04), r: V(-.22, .87, .04) }, pole: { l: V(.45, 0, -1), r: V(-.45, 0, -1) }, gripW: { l: 0, r: 0 }, curl: { l: .15, r: .15 }, lean: 0, tw: 0, side: 0, pelY: 0, pelZ: 0, headX: 0, headY: 0, legW: 0, ank: { l: V(.187, .069, .011), r: V(-.187, .069, .011) }, fp: 0 };
  const T = { hand: { l: V(), r: V() }, pole: { l: V(), r: V() }, gripW: { l: 0, r: 0 }, curl: { l: 0, r: 0 }, ank: { l: V(), r: V() } };
  const gq = { l: new THREE.Quaternion(), r: new THREE.Quaternion() }, gqT = { l: new THREE.Quaternion(), r: new THREE.Quaternion() };
  let name = 'idle0';
  const tv = V(), tv2 = V(), tq = new THREE.Quaternion(), e = new THREE.Euler(), wv = V(), wv2 = V();

  const api = {
    root, mesh: body, walk: 0, heading: 0, outfit, setOutfit, rowT: 0, reach: .5, sit: 0, swimT: 0, chopU: 1, grips: null, parts, _st: st, _feet: feet,
    frame(n) { name = n; },
    face(cam) { api.heading = Math.atan2(cam.position.x - root.position.x, cam.position.z - root.position.z); root.rotation.y = api.heading; },
    update(dt, heading, t = 0) {
      dt = Math.min(Math.max(dt, 0), .1); st.t = t;
      const hOld = api.heading;
      if (heading !== undefined) { let d = heading - api.heading; d = wrap(d); api.heading += d * Math.min(1, dt * 8); } root.rotation.y = api.heading;
      const sc = root.scale.x || 1, P = root.position, mode = name;
      const stance = !(mode === 'row' || mode === 'swim' || mode === 'sail');
      // 발이 디딘 자리를 그대로 두려면 몸이 움직인 만큼 발을 거꾸로 옮긴다(모델 좌표)
      if (!st.init) { st.init = true; st.prev.copy(P); }
      const dX = (P.x - st.prev.x) / sc, dZ = (P.z - st.prev.z) / sc, jump = Math.hypot(dX, dZ) > .6, dh = wrap(api.heading - hOld), ch = Math.cos(api.heading), sh = Math.sin(api.heading);
      const lx = ch * dX - sh * dZ, lz = sh * dX + ch * dZ;      // 움직임을 모델 좌표로
      if (dt > 0) { const k = damp(10, dt); st.vel.x += ((jump ? 0 : lx / dt) - st.vel.x) * k; st.vel.z += ((jump ? 0 : lz / dt) - st.vel.z) * k; }
      if (stance && !jump) for (const f of feet) { const c = Math.cos(-dh), s = Math.sin(-dh); let x = f.p.x - lx, z = f.p.z - lz; f.p.set(c * x + s * z, f.p.y, -s * x + c * z); f.yaw -= dh; if (f.sw) { x = f.from.x - lx; z = f.from.z - lz; f.from.set(c * x + s * z, 0, -s * x + c * z); f.fy -= dh; } }
      if (jump) for (const f of feet) { f.p.set(f.side * rig.hipX, 0, 0); f.yaw = 0; f.sw = false; }
      st.prev.copy(P);
      const sp = stance ? Math.hypot(st.vel.x, st.vel.z) : 0;
      // —— 걸음: 발은 디딘 자리에 붙어 있고, 몸이 멀어지면 한 발씩 들어 앞으로 옮긴다 ——
      const home = (i, o) => o.set((i ? -1 : 1) * (rig.hipX * (1 - .35 * st.gait * (1 - st.run)) + .005), 0, 0);   // 걸을 땐 발이 거의 한 줄 위를 지난다
      st.run += ((stance ? sm((sp - 1.7) / 1.1) : 0) - st.run) * damp(4, dt); const run = st.run;   // 빨라지면 뛰기: 땅에 닿는 시간이 짧고 두 발이 다 뜨는 순간이 생긴다
      const stride = (.6 + .6 * sp) * (1 - run) + (.52 + .5 * sp) * run, F = Math.max(sp / stride, .95), ST = .62 - .3 * run; let need = sp > .07;
      if (stance) for (const f of feet) if (!f.sw) { home(f.i, tv); if (Math.hypot(tv.x - f.p.x, tv.z - f.p.z) > .08 || Math.abs(wrap(f.yaw)) > .45) need = true; }
      const any = feet.some(f => f.sw); if (stance && (need || any)) st.phase = (st.phase + F * dt) % 1; st.gait += ((stance && need ? clamp(sp / 1.1, .25, 1) : 0) - st.gait) * damp(6, dt);
      if (stance) for (const f of feet) {
        const ph = (st.phase + f.i * .5) % 1;
        if (ph >= ST && !f.sw && need) { f.sw = true; f.from.copy(f.p); f.fy = f.yaw; f.p0 = f.pitch; }
        if (f.sw) { let s = (ph - ST) / (1 - ST); if (ph < ST) s = 1; home(f.i, tv); const rem = (1 - Math.min(s, 1)) * (1 - ST) / F, lead = need ? rem + ST * .5 / F : 0; tv.x += st.vel.x * lead; tv.z += st.vel.z * lead; const q = sm(s); f.p.lerpVectors(f.from, tv, q); f.yaw = f.fy + wrap(-f.fy) * q; const am = clamp(.35 + sp, .35, 1); f.y = Math.max(0, Math.sin(Math.PI * Math.pow(Math.min(1, s * 1.05), .7)) * (.1 * am + .15 * run)); f.pitch = f.p0 * (1 - sm(s * 2.2)) + (-.30 * sm((s - .45) / .5)) * clamp(sp, 0, 1); if (s >= 1) { f.sw = false; f.y = 0; } }
        else { const late = need ? sm((ph - .36) / .26) * clamp(sp * .95, 0, 1) : 0; f.pitch += (late * .85 - f.pitch) * damp(f.pitch < 0 ? 22 : 16, dt); f.y += (0 - f.y) * damp(25, dt); }
      } else for (const f of feet) { home(f.i, tv); f.p.lerp(tv, damp(8, dt)); f.yaw *= 1 - damp(8, dt); f.sw = false; f.y = 0; f.pitch *= 1 - damp(8, dt); }
      pose(dt, t, sp, mode);
    },
    hand() { const v = V(); root.updateMatrixWorld(true); return rig.bones[rig.id.hand_r].getWorldPosition(v); },
    // 실루엣(연출용): 모든 부품을 한 가지 어두운 색으로
    tint(col) { const m = new THREE.MeshStandardMaterial({ color: col, roughness: 1 }); for (const o of Object.values(parts)) o.material = m; axe.traverse(o => { if (o.isMesh) o.material = m; }); },
  };

  function pose(dt, t, sp, mode) {
    const g = st.gait, ph = st.phase * Math.PI * 2, id = 1 - g, br = Math.sin(t * 1.55);
    const isRow = mode === 'row', isSwim = mode === 'swim', isSail = mode === 'sail', isChop = mode === 'chop', isNet = mode === 'wind' || mode === 'throw' || mode === 'follow';
    const k = damp(K[mode] || 10, dt);
    st.row += ((isRow ? 1 : 0) - st.row) * damp(5, dt); st.swim += ((isSwim ? 1 : 0) - st.swim) * damp(4, dt); const R = sm(st.row), Sw = sm(st.swim); api.sit = st.row;
    st.idle += (((mode === 'idle0' || mode === 'idle1' || mode === 'blink') && g < .2 ? 1 : 0) - st.idle) * damp(2, dt); const I = st.idle;
    // —— 자세 목표 ——
    const run = st.run; let lean = .015 + .05 * g + .16 * run, tw = 0, side = 0, pelY = 0, pelZ = .012 * g, headX = .02 * Math.sin(t * .7) * I, headY = (Math.sin(t * .31) * Math.sin(t * .17 + 1) * .9) * .55 * I;
    const swing = s => (-Math.sin(ph + (s > 0 ? 0 : Math.PI) + .35) * .48 + .06) * g;
    for (const [s, sd] of [['l', 1], ['r', -1]]) {   // 기본: 팔을 늘어뜨리고 걸을 땐 반대 발과 함께 흔든다
      const sw = swing(sd) + .03 * I * Math.sin(t * .8 + sd), ln = .47 - (.025 + .12 * Math.max(0, sw)) * g;
      T.hand[s].set(sd * (.235 + .01 * I - .02 * g), 1.338 - ln * Math.cos(sw) - .02 * R, .045 + ln * Math.sin(sw)); T.pole[s].set(sd * .45, 0, -1); T.gripW[s] = 0; T.curl[s] = .2;
      if (run > .01) { const a = swing(sd) * 1.9; tv.set(sd * .2, 1.03 + .12 * Math.max(0, a) - .03 * Math.max(0, -a), .12 + .38 * a); T.hand[s].lerp(tv, run); T.pole[s].lerp(tv2.set(sd * .3, -.2, -1), run); T.curl[s] = .2 + .5 * run; }   // 뛸 땐 팔꿈치를 굽혀 크게 흔든다
    }
    if (isNet) {   // 그물 던지기: 오른팔(-x)을 뒤로 감았다가 앞위로 뿌리고, 왼팔은 균형을 잡는다
      const P = { wind: [[-.34, 1.48, -.32], [.28, 1.12, .3], .5, .06], throw: [[-.1, 1.62, .5], [.32, .98, -.12], -.45, .16], follow: [[-.08, 1.2, .52], [.3, 1.0, .05], -.25, .1] }[mode];
      T.hand.r.set(...P[0]); T.hand.l.set(...P[1]); tw = P[2]; lean = P[3]; T.pole.r.set(-1, -.3, -.4); T.pole.l.set(1, -.4, -.2); T.curl.r = mode === 'wind' ? .9 : .35; T.curl.l = .45;
    }
    // 돛대 잡기: 왼손(+x)은 옆 돛대를 높이 잡고, 오른손은 돛줄을 쥔 채 뒤로 살짝 기댄다
    if (isSail) { T.hand.l.set(.5, 1.56 + Math.sin(t * 1.3) * .01, .04); T.pole.l.set(1, -.6, -.3); T.hand.r.set(-.12, 1.1 + Math.sin(t * 1.7) * .02, .3); T.pole.r.set(-1, -.2, -.5); T.curl.l = T.curl.r = 1; T.gripW.l = 1; gqT.l.copy(rig.grip('l', V(.6, 1.6, .04), V(0, 1, 0), V(1, 0, 0), gqT.l, tv)); T.hand.l.copy(tv); lean = -.08 + Math.sin(t * 1.3) * .02; tw = -.15; }
    // 도끼질: 두 손으로 자루를 잡고 오른 어깨 위로 들었다가 앞으로 내리찍는다
    let axB = null, axA = null;
    if (isChop) {
      const u = clamp(api.chopU, 0, 1), up = u < .45 ? sm(u / .45) : u < .65 ? 1 - sm((u - .45) / .2) : 0, hit = u < .45 ? 0 : u < .65 ? sm((u - .45) / .2) : 1 - sm((u - .65) / .35);
      const B0 = [-.12, 1.0, .3], Bt = [-.3, 1.42, -.02], Bh = [-.02, 1.06, .4], A0 = V(-.2, .5, .85), At = V(-.6, .55, -.55), Ah = V(.28, .06, 1);   // 비스듬히 휘둘러 줄기를 옆에서 찍는다
      axB = L3(B0, Bt, up, V()).lerp(V(...Bh), hit); axA = A0.clone().normalize().lerp(At.clone().normalize(), up).lerp(Ah.normalize(), hit).normalize();
      tw = -.45 * up + .35 * hit; lean = -.04 * up + .16 * hit; pelY -= .04 * hit + .02;
      for (const [s, a] of [['l', .03], ['r', .2]]) { const h = V().copy(axB).addScaledVector(axA, a), sh = V(s === 'l' ? .19 : -.19, 1.34, 0), out = V().subVectors(h, sh); T.gripW[s] = 1; T.curl[s] = 1; rig.grip(s, h, axA, out, gqT[s], T.hand[s]); T.pole[s].set(s === 'l' ? .6 : -1, -.5, -.3); }
    }
    // 노 젓기: 갑판에 앉아 다리를 앞으로 뻗고, 양손으로 노 손잡이를 잡아 당긴다
    if (isRow) {
      const rc = .5 + .5 * Math.sin(api.rowT * 2.2); api.reach = rc; lean = .05 + .28 * rc - .1; tw = 0; pelY = -.79 + .01 * Math.sin(api.rowT * 2.2); pelZ = -.06 + .03 * rc;
      for (const [s, sd] of [['l', 1], ['r', -1]]) {
        let ok = false;
        if (api.grips) { ok = api.grips(sd, wv, wv2); if (ok) { body.updateMatrixWorld(true); const inv = tq.copy(body.getWorldQuaternion(new THREE.Quaternion())).invert(); body.worldToLocal(wv); wv2.applyQuaternion(inv).normalize(); const sh = V(sd * .19, 1.34 - .79, .1), out = V().subVectors(wv, sh); rig.grip(s, wv, wv2.multiplyScalar(-1), out.set(-sd * .1, .15, 1), gqT[s], T.hand[s]); T.gripW[s] = 1; } }
        if (!ok) { T.hand[s].set(sd * .2, .42 + .05 * rc, .3 + .3 * rc); T.gripW[s] = 0; }
        T.pole[s].set(sd * .8, -.9, -.4); T.curl[s] = 1;
        T.ank[s].set(sd * .14, .085, .78 + .03 * Math.sin(api.rowT * 2.2 + sd));
      }
    }
    // 헤엄: 평영. 몸을 앞으로 눕혀 어깨가 물낯에 닿고, 팔은 앞으로 뻗었다 옆으로 젓고, 다리는 개구리차기. 가만히 떠 있으면 몸을 세우고 물을 젓는다
    if (isSwim) {
      const go = clamp(api.walk / 1.2, 0, 1); api.swimT += dt * (2.6 + go * 2.2); const s2 = api.swimT, rc = .5 + .5 * Math.sin(s2), phi = .35 + .85 * go;
      lean = phi; pelY = (.80 - .47 * Math.cos(phi)) - .899 + .0; pelZ = -.05 - .3 * Math.sin(phi) * .5; headX = -phi * .75; headY = 0; tw = 0;
      for (const [s, sd] of [['l', 1], ['r', -1]]) {
        const ext = [sd * .12, .82, .95], swp = [sd * .62, .78, .4], rec = [sd * .18, .7, .32], tr = [sd * .45, .72, .25], trB = [sd * .3, .7, .45];
        const a = rc > .5 ? L3(swp, ext, (rc - .5) * 2) : L3(rec, swp, rc * 2);
        T.hand[s].copy(L3(L3(trB, tr, .5 + .5 * Math.sin(s2 * 1.3 + sd), V()).toArray(), a.toArray(), go)); T.pole[s].set(sd, .4, -.6); T.curl[s] = .1;
        const kick = Math.sin(s2 * 1 + Math.PI * .5), bend = sm(kick * .5 + .5);
        T.ank[s].set(sd * (.13 + .12 * bend), .8 - .85 + .25 * bend * go - .15 * (1 - go), -.55 * go - .15 - .2 * bend * go);
      }
    }
    // 노 젓는 자세·헤엄일 땐 다리를 따로 놓는다
    const legW = Math.max(R, Sw);
    // —— 부드럽게 옮기기 ——
    for (const s of 'lr') { C.hand[s].lerp(T.hand[s], k); C.pole[s].lerp(T.pole[s], k); C.gripW[s] += (T.gripW[s] - C.gripW[s]) * k; C.curl[s] += (T.curl[s] - C.curl[s]) * k; gq[s].slerp(gqT[s], C.gripW[s] > .01 ? k : 1); if (legW > .01) C.ank[s].lerp(T.ank[s], damp(isRow ? 6 : 9, dt)); }
    C.lean += (lean - C.lean) * k; C.tw += (tw - C.tw) * k; C.pelY += (pelY - C.pelY) * damp(isRow || st.row > .05 ? 6 : 10, dt); C.pelZ += (pelZ - C.pelZ) * k; C.headX += (headX - C.headX) * k; C.headY += (headY - C.headY) * damp(3, dt);
    // —— 몸통 ——
    rig.begin();
    const sideW = Math.sin(ph + .55) * -1;
    const fl = (.62 - .3 * run + .5) / 2; rig.pelvis.set(sideW * .022 * g * (1 - .5 * run) + I * .012 * Math.sin(t * .43), .899 - .008 - .022 * g - .03 * run + .02 * g * (1 - run) * Math.cos(ph * 2 + 2.3) + .035 * run * Math.cos((st.phase - fl) * Math.PI * 4) - .004 * I * (1 - br) * .5 + C.pelY, C.pelZ + .03 * run);
    // 디딘 발에 닿는 높이까지만 골반을 둔다
    const an = [V(), V()], hq = [new THREE.Quaternion(), new THREE.Quaternion()]; let lim = 9;
    feet.forEach((f, i) => { const s = i ? 'r' : 'l', fy = f.yaw + f.side * .13; an[i].set(f.p.x, f.y, f.p.z); hq[i].setFromEuler(e.set(f.pitch, fy, 0, 'YXZ')); const pv = f.pitch >= 0 ? rig.ball.clone() : V(0, -rig.ank, -.045); const off = pv.clone().negate().applyQuaternion(hq[i]).add(pv.clone().applyQuaternion(tq.setFromEuler(e.set(0, fy, 0)))); an[i].y += rig.ank; an[i].add(off);
      if (legW > .01) { const rowA = isRow || st.row > st.swim; an[i].lerp(C.ank[s], legW); hq[i].slerp(tq.setFromEuler(e.set(rowA ? -.5 : 1.1, f.side * .25, 0, 'YXZ')), legW); }
      const hx = rig.pelvis.x + f.side * .106, Lg = rig.limb.legl, Rr = (Lg.l1 + Lg.l2) * .993, dx = an[i].x - hx, dz = an[i].z - rig.pelvis.z, h2 = Rr * Rr - dx * dx - dz * dz; lim = Math.min(lim, an[i].y + Math.sqrt(Math.max(h2, .2)) + .008); });
    const drop = legW > .5 ? 0 : Math.min(0, lim - rig.pelvis.y); st.pel += (drop - st.pel) * damp(drop < st.pel ? 30 : 9, dt); rig.pelvis.y += Math.min(st.pel, drop + .012) * (1 - legW);
    const twW = Math.sin(ph) * .07 * g, legLean = isRow ? -.25 * R : 0;
    tq.setFromEuler(e.set(.02 + .012 * g + C.lean * (isSwim || st.swim > .05 ? 1 : .35) + legLean, -twW + C.tw * .3, sideW * .075 * g + .02 * I * Math.sin(t * .43), 'YXZ')); rig.W('pelvis', tq);
    const spL = C.lean * (st.swim > .05 ? (1 - Sw) : 1), tx = .015 + .03 * g, tz = -sideW * .025 * g;
    [['spine_01', .25], ['spine_02', .55], ['spine_03', 1]].forEach(([n, kk]) => { tq.setFromEuler(e.set(tx * kk * 1.3 + br * .006 * kk + spL * kk * .65 + (C.lean * Sw) + legLean - .02 * kk + R * .1 * kk, -twW + twW * 2.1 * kk + C.tw * kk, tz * kk, 'YXZ')); rig.W(n, tq); });
    tq.setFromEuler(e.set(.05 + C.headX * .45 - (spL * .3), C.headY * .45 - C.tw * .3, 0, 'YXZ')); rig.W('neck_01', tq); tq.setFromEuler(e.set(C.headX * .55 - spL * .25 + .02 * Math.sin(t * .7) * I, C.headY - C.tw * .3, .015 * Math.sin(t * .5) * I, 'YXZ')); rig.W('head', tq);
    rig.solve();
    // —— 다리 ——
    feet.forEach((f, i) => { const s = i ? 'r' : 'l', fy = f.yaw + f.side * .13; const pole = legW > .5 ? (isSwim ? V(f.side * .6, -.3, -.2) : V(f.side * .15, 1, .3)) : V(Math.sin(fy * .8), 0, Math.cos(fy * .8)); rig.ik('leg' + s, an[i], pole); rig.W('foot_' + s, hq[i]); if (f.pitch > .02 && legW < .5) { tq.setFromEuler(e.set(f.pitch * .15, fy, 0, 'YXZ')); rig.W('ball_' + s, tq); } });
    // —— 팔 ——
    for (const s of 'lr') { rig.ik('arm' + s, C.hand[s], tv.copy(C.pole[s]).normalize()); if (C.gripW[s] > .01) { const L = rig.limb['arm' + s]; rig.W('hand_' + s, tq.copy(rig.wq[L.b]).slerp(gq[s], C.gripW[s])); } }
    rig.commit(C.curl);
    // 도끼: 오른손 손바닥에 붙는다(자루 끝에서 머리 쪽으로)
    axe.visible = isChop && api.chopU < 1;
    if (axB) { axe.position.copy(axB).add(rig.P('hand_r')).sub(T.hand.r); const E = V().crossVectors(V(.12, 1, -.1).normalize(), axA).normalize(), Z = E.negate(), X = V().crossVectors(axA, Z).normalize(); Z.crossVectors(X, axA); axe.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, axA, Z)); }   // 손이 목표에 못 미쳐도 도끼는 실제 오른손을 따라간다
    body.position.set(0, 0, 0);
  }
  setOutfit({});
  api.update(0, 0, 0);
  return api;
}
