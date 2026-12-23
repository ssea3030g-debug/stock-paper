// 생물: 물고기·닭·고양이·고래·해파리. 형상은 단면을 이어 만든 몸통(로프트)에 계산으로 그린 사진풍 질감(색 + 법선)을 입힌다.
// 모두 표준 재질(MeshStandardMaterial/Physical). 예전 모델과 같은 방향·관절 이름을 지켜 배·장소 코드의 움직임을 그대로 쓸 수 있다.
//   fishMesh(len)  : +x가 머리. userData.body(몸통), tail(꼬리 관절, rotation.y로 흔듦), setDry(bool) 말린 생선
//   henModel(white): +x가 앞. userData.hd(머리 관절, rotation.z로 쪼기), body
//   catModel()     : +x가 앞. userData.body, head, legs[4](rotation.z), tail(rotation.x)
//   whaleMesh(L)   : +z가 머리. userData.body, tail(rotation.x로 꼬리 침)
//   jellyMesh(s)   : 갓이 위. userData.bell(맥박 때 scale), arms
import * as THREE from 'three';

const TAU = Math.PI * 2, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), sm = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
// 값 잡음
function hash(x, y, s = 0) { let h = (x * 374761393 + y * 668265263 + s * 982451653) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967295; }
function vnoise(x, y, s = 0) { const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy); return (hash(ix, iy, s) * (1 - u) + hash(ix + 1, iy, s) * u) * (1 - v) + (hash(ix, iy + 1, s) * (1 - u) + hash(ix + 1, iy + 1, s) * u) * v; }
function fbm(x, y, s = 0, o = 4) { let a = 0, w = .5, f = 1; for (let i = 0; i < o; i++) { a += vnoise(x * f, y * f, s + i * 17) * w; f *= 2; w *= .5; } return a / (1 - Math.pow(.5, o)); }
// 질감 그리기: fn(u, v) → [r, g, b(선형 0..1), 높이(0..1), 거칠기(0..1)]. 색·법선+거칠기 두 장을 만든다(가로가 u, 세로가 v)
function paint(w, h, fn, wrapU = true) {
  const col = new Uint8ClampedArray(w * h * 4), H = new Float32Array(w * h), Rg = new Float32Array(w * h), nrm = new Uint8ClampedArray(w * h * 4), g = c => Math.pow(clamp(c, 0, 1), 1 / 2.2) * 255;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const o = fn((i + .5) / w, (j + .5) / h), k = j * w + i; col[k * 4] = g(o[0]); col[k * 4 + 1] = g(o[1]); col[k * 4 + 2] = g(o[2]); col[k * 4 + 3] = o[5] === undefined ? 255 : o[5] * 255; H[k] = o[3] ?? .5; Rg[k] = o[4] ?? .6; }
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const at = (a, b) => H[((b + h) % h) * w + (wrapU ? (a + w) % w : clamp(a, 0, w - 1))], dx = (at(i + 1, j) - at(i - 1, j)) * 3, dy = (at(i, j + 1) - at(i, j - 1)) * 3, l = Math.hypot(dx, dy, 1), k = (j * w + i) * 4; nrm[k] = (-dx / l * .5 + .5) * 255; nrm[k + 1] = (dy / l * .5 + .5) * 255; nrm[k + 2] = (1 / l * .5 + .5) * 255; nrm[k + 3] = Rg[j * w + i] * 255; }
  const tx = (a, srgb) => { const t = new THREE.DataTexture(a, w, h, THREE.RGBAFormat); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t; };
  return { map: tx(col, true), nrm: tx(nrm, false) };
}
// 법선 질감의 넷째 칸(거칠기)을 거칠기로 쓴다
function skinMat(T, o = {}) {
  const m = new (o.phys ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial)({ map: T.map, normalMap: T.nrm, normalScale: new THREE.Vector2(o.ns ?? 1, o.ns ?? 1), roughness: o.rough ?? 1, metalness: o.metal ?? 0, side: o.side ?? THREE.FrontSide, ...(o.extra || {}) });
  m.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor *= texture2D(normalMap, vNormalMapUv).a;' + (o.metalFromRough ? '' : '')); };
  m.customProgramCacheKey = () => 'crit' + (o.phys ? 'p' : 's'); return m;
}
const keyOf = new Map(); const once = (k, f) => { if (!keyOf.has(k)) keyOf.set(k, f()); return keyOf.get(k); };
// 로프트: 축(axis 'x' 또는 'z')을 따라 놓인 단면들. 단면 [t(축 위치), 위 높이, 아래 높이, 반폭, 중심 높이, 각진 정도(초타원 지수)]
function loft(secs, axis = 'x', nu = 28) {
  const P = [], N = [], UV = [], I = [], n = secs.length;
  let L = 0; const acc = [0]; for (let i = 1; i < n; i++) { L += Math.abs(secs[i][0] - secs[i - 1][0]); acc.push(L); }
  for (let i = 0; i < n; i++) { const [t, up, dn, hw, cy = 0, ex = 2] = secs[i];
    for (let j = 0; j <= nu; j++) { const a = j / nu * TAU, c = Math.cos(a), s = Math.sin(a), e = 2 / ex, y = cy + (c >= 0 ? up : dn) * Math.sign(c) * Math.pow(Math.abs(c), e), w = hw * Math.sign(s) * Math.pow(Math.abs(s), e);
      if (axis === 'x') P.push(t, y, w); else P.push(w, y, t); UV.push(acc[i] / (L || 1), j / nu); } }
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < nu; j++) { const a = i * (nu + 1) + j, b = a + nu + 1; if (axis === 'x') I.push(a, a + 1, b, a + 1, b + 1, b); else I.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.setIndex(I); g.computeVertexNormals(); return g;
}
const sh = o => { o.castShadow = true; o.receiveShadow = true; return o; };
const M = (g, m) => sh(new THREE.Mesh(g, m));
// 지느러미 판: 윤곽점(2D) → 얇은 양면 판. 질감 u는 x, v는 y 비율
function finGeo(pts, rays = true) { const s = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))), g = new THREE.ShapeGeometry(s, 8); const p = g.attributes.position, uv = g.attributes.uv, bb = new THREE.Box3().setFromBufferAttribute(p);
  for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) - bb.min.x) / (bb.max.x - bb.min.x || 1), (p.getY(i) - bb.min.y) / (bb.max.y - bb.min.y || 1)); return g; }
const eyeBall = (r, iris, pupilSlit = 0) => { const T = once('eye' + iris + pupilSlit, () => paint(64, 32, (u, v) => { const a = (u - .5) * TAU, th = v * Math.PI, d = Math.hypot(a * Math.sin(th) * .9, (th - Math.PI / 2)) ; const c = new THREE.Color(iris).convertSRGBToLinear(); const pup = pupilSlit ? Math.abs(a) < .12 * (1 - Math.abs(th - Math.PI / 2) / 1.2) && d < 1 : d < .28;
    if (Math.abs(a) > 1.4) return [.6, .5, .4, .5, .3]; if (pup) return [.01, .01, .01, .5, .05]; if (d < .95) { const f = .6 + .5 * fbm(a * 6, th * 6, 3) - d * .3; return [c.r * f, c.g * f, c.b * f, .5, .05]; } return [.04, .03, .02, .5, .1]; }, true));
  const m = new THREE.MeshPhysicalMaterial({ map: T.map, roughness: .05, clearcoat: 1, clearcoatRoughness: .02 }); const e = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12).rotateY(-Math.PI / 2), m); return e; };


// 털·깃 껍질: 같은 형상을 법선 방향으로 조금씩 부풀린 겹을 쌓고, 가닥 무늬 밖은 버린다(겹이 올라갈수록 가닥이 가늘어짐)
const STRAND = () => once('strand', () => { const n = 256, a = new Uint8Array(n * n * 4); for (let i = 0; i < n * n; i++) { const v = Math.pow(hash(i % n, Math.floor(i / n), 77), .7) * 255; a[i * 4] = a[i * 4 + 1] = a[i * 4 + 2] = v; a[i * 4 + 3] = 255; } const t = new THREE.DataTexture(a, n, n, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.NearestFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t; });
function furShells(mesh, n = 8, len = .006, rep = 40, droop = .3) {
  const base = mesh.material, out = [];
  for (let i = 1; i <= n; i++) { const f = i / n, m = base.clone(); m.onBeforeCompile = sh => { base.onBeforeCompile(sh); sh.uniforms.uSt = { value: STRAND() };
      sh.vertexShader = 'varying vec2 vSU;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n transformed += normalize(objectNormal) * ${(len * f).toFixed(5)} + vec3(0., ${(-len * droop * f * f).toFixed(5)}, 0.); vSU = uv * vec2(${rep.toFixed(1)}, ${(rep * .5).toFixed(1)});`);
      sh.fragmentShader = 'uniform sampler2D uSt; varying vec2 vSU;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>\n if (texture2D(uSt, vSU).r < ${(f * .92).toFixed(3)}) discard; diffuseColor.rgb *= ${(.55 + .45 * f).toFixed(3)};`); };
    m.customProgramCacheKey = () => 'fur' + i + n + len + rep; const o = new THREE.Mesh(mesh.geometry, m); o.castShadow = false; o.receiveShadow = true; mesh.add(o); out.push(o); }
  return out;
}

// ====================== 물고기(고등어) ======================
const FISH = () => once('fish', () => {
  // 등: 짙은 청록에 검은 물결 줄무늬, 옆: 무지개빛 은색, 배: 흰 은색. u = 꼬리→머리, v = 등(0)→배(.5)→등(1)
  const T = paint(512, 256, (u, v) => { const side = Math.abs(v - .5) * 2, back = sm(.55, .85, side), belly = sm(.55, .15, side), head = sm(.82, .9, u);
    const wav = Math.sin((u * 26 + Math.sin(v * TAU * 2 + u * 9) * .9 + fbm(u * 8, v * 8, 2) * 1.6) * Math.PI), bar = back * sm(.25, .65, wav) * (1 - head * .7) * sm(.06, .2, u);
    const sc = Math.abs(Math.sin(u * 180 + Math.floor(v * 90) * 1.3)) * .5 + Math.abs(Math.sin(v * 160 + Math.floor(u * 90) * .7)) * .5, gill = head * sm(.004, 0, Math.abs(u - .86 - Math.cos((v - .5) * 3) * .015)) * sm(.95, .6, side);
    let r = .05 + .42 * belly + .16 * (1 - belly - back), g = .12 + .42 * belly + .2 * (1 - belly - back), b = .14 + .44 * belly + .22 * (1 - belly - back);
    r = r * (1 - back) + .014 * back; g = g * (1 - back) + .06 * back; b = b * (1 - back) + .07 * back; const k = 1 - bar * .85 - gill * .5; const ir = (1 - belly - back) * Math.sin(u * 12 + v * 20) * .04;
    return [r * k + ir, g * k, b * k - ir, .5 + sc * .1 - gill * .4 - bar * .05, .45 - belly * .2 + back * .15]; });
  const D = paint(256, 128, (u, v) => { const wr = fbm(u * 30, v * 14, 5), side = Math.abs(v - .5) * 2, c = .16 + .1 * sm(.7, .2, side) + wr * .06; return [c * 1.1, c * .72, c * .42, wr, .85]; });
  const F = paint(128, 64, (u, v) => { const ray = Math.abs(Math.sin(u * 40)), k = .6 + .4 * ray; return [.05 * k, .08 * k, .09 * k, ray * .6, .5, .55 + .35 * v]; }, false);
  return { skin: skinMat(T, { rough: 1, metal: .55, ns: .6 }), dry: skinMat(D, { rough: 1, ns: 1.4 }), fin: skinMat(F, { rough: .6, side: THREE.DoubleSide, extra: { transparent: true, alphaTest: .05, depthWrite: true } }) };
});
export function fishMesh(len = .5) {
  const m = FISH(), f = new THREE.Group(), L = len;
  const sec = [[-.5, .015, .015, .008], [-.42, .03, .03, .012], [-.36, .042, .04, .016], [-.25, .075, .065, .03], [-.1, .1, .085, .046], [.05, .105, .09, .055], [.2, .095, .085, .052], [.32, .075, .07, .044], [.41, .05, .05, .032], [.47, .025, .03, .018], [.5, .002, .004, .002]].map(([t, a, b, w]) => [t * L, a * L, b * L, w * L, 0, 2.2]);
  const g = loft(sec, 'x', 24), body = M(g, m.skin); f.add(body);
  const tail = new THREE.Group(); tail.position.x = -.42 * L; f.add(tail);
  const cf = M(finGeo([[0, 0], [-.04, .02], [-.13, .13], [-.11, .03], [-.09, 0], [-.11, -.03], [-.13, -.13], [-.04, -.02]].map(([x, y]) => [x * L, y * L])), m.fin); tail.add(cf);
  const fin = (pts, x, y, rz = 0, ry = 0, z = 0) => { const o = M(finGeo(pts.map(([a, b]) => [a * L, b * L])), m.fin); o.position.set(x * L, y * L, z * L); o.rotation.set(0, ry, rz); f.add(o); return o; };
  fin([[0, 0], [.05, .06], [.09, .055], [.13, 0]], -.02, .09);            // 첫째 등지느러미
  fin([[0, 0], [.02, .035], [.06, 0]], -.2, .055); fin([[0, 0], [.02, -.035], [.06, 0]], -.22, -.05);
  for (let k = 0; k < 4; k++) { fin([[0, 0], [.008, .012], [.018, 0]], -.3 - k * .028, .035 - k * .004); fin([[0, 0], [.008, -.012], [.018, 0]], -.3 - k * .028, -.035 + k * .004); }   // 작은 토막 지느러미
  for (const s of [-1, 1]) { const p = fin([[0, 0], [-.04, .02], [-.1, -.005], [-.03, -.015]], .26, -.01, -.3, 0, s * .045); p.rotation.y = s * .5; }
  for (const s of [-1, 1]) { const e = eyeBall(.024 * L, '#c8b878'); e.position.set(.4 * L, .018 * L, s * .03 * L); e.rotation.y = s > 0 ? 0 : Math.PI; e.scale.set(1, 1, .5); e.lookAt(e.position.clone().add(V(0, 0, s))); f.add(e); }
  f.userData.body = body; f.userData.tail = tail; f.userData.setDry = d => { body.material = d ? m.dry : m.skin; }; f.userData.swim = (t, k = 1) => { tail.rotation.y = Math.sin(t * 9) * .35 * k; body.rotation.y = Math.sin(t * 9 - 1) * .05 * k; };
  return f;
}

// ====================== 닭 ======================
const HEN = white => once('hen' + white, () => {
  // 깃: 비늘처럼 겹친 깃털. 갈색 닭은 목 깃이 금빛이고 날개 끝·꼬리가 검다
  const base = white ? [.62, .58, .5] : [.28, .1, .035], tip = white ? [.5, .47, .4] : [.12, .035, .012];
  const T = paint(512, 512, (u, v) => { const wu = u * 44 + fbm(u * 9, v * 9, 6) * 1.5, ru = wu, rv = v * 64 + (Math.floor(ru) % 2) * .5 + fbm(u * 7, v * 7, 7) * 1.2, fu = ru - Math.floor(ru) - .5, fv = rv - Math.floor(rv), d = Math.hypot(fu * 1.2, fv - .15), edge = sm(.3, .56, d) * (.6 + .4 * hash(Math.floor(ru), Math.floor(rv), 3)), shaft = sm(.05, 0, Math.abs(fu)) * (1 - fv) * .25, n = fbm(u * 90, v * 90, 4), barb = Math.abs(Math.sin((fu * 3 + fv) * 40)) * .08;
    const k = 1 - edge * .25 + shaft * .15 - barb + (n - .5) * .3; let c = base.map((b, i) => (b * (1 - edge) + tip[i] * edge) * k);
    if (!white) { const neck = sm(.8, .95, u); c = c.map((x, i) => x * (1 - neck) + [.42, .2, .05][i] * neck * k); }
    return [...c, 1 - edge * .5 + n * .2 - barb, .85 + edge * .1]; });
  const W = paint(256, 256, (u, v) => { const prim = sm(.45, .75, u), ru = v * 12 + u * 2 + fbm(u * 5, v * 5, 4), fu = ru - Math.floor(ru), e = sm(.35, .5, Math.abs(fu - .5)) * .7, n = fbm(u * 60, v * 60, 8); const b = white ? [.6, .56, .48] : [.26, .085, .03], d = white ? [.5, .47, .4] : [.03, .025, .025]; const c = b.map((x, i) => (x * (1 - prim) + d[i] * prim) * (1 - e * .3 + (n - .5) * .2)); return [...c, 1 - e, .8]; }, false);
  const Tl = paint(64, 128, (u, v) => { const n = fbm(u * 10, v * 40, 9), s = sm(.03, 0, Math.abs(u - .5)); const c = white ? [.6, .57, .5] : [.02, .03, .025]; return [...c.map(x => x * (.8 + n * .3 + s * .2)), .5 + s * .4, white ? .8 : .35, sm(0, .12, u) * sm(1, .88, u)]; }, false);
  const R = paint(64, 64, (u, v) => { const n = fbm(u * 12, v * 12, 3); return [.42 + n * .08, .02, .02, n, .5]; });
  const Y = paint(64, 64, (u, v) => { const sc = Math.abs(Math.sin(v * 60)) * .5 + Math.abs(Math.sin(u * 30)) * .3, n = fbm(u * 8, v * 8, 2); return [.55 * (.8 + n * .3), .38 * (.8 + n * .3), .08, sc, .55]; });
  return { body: skinMat(T, { ns: .7 }), wing: skinMat(W, { ns: .7, side: THREE.DoubleSide }), tail: skinMat(Tl, { ns: 1, side: THREE.DoubleSide, extra: { alphaTest: .5 } }), red: skinMat(R, { ns: .8, rough: .8 }), yel: skinMat(Y, { ns: 1, rough: .9 }) };
});
export function henModel(white = false) {
  const m = HEN(white), hen = new THREE.Group(), body = new THREE.Group(); hen.add(body);
  // 몸통: 앞가슴이 둥글고 꽁지 쪽이 들린다(로프트, 앞 +x)
  const sec = [[-.13, .05, .02, .04, .07, 2], [-.11, .08, .05, .07, .05], [-.06, .1, .08, .09, .03], [0, .1, .09, .095, .02], [.06, .095, .09, .085, .025], [.1, .08, .075, .065, .04], [.125, .05, .045, .04, .07], [.135, .02, .02, .02, .09]];
  { const b = M(loft(sec, 'x', 24), m.body); body.add(b); furShells(b, 6, .006, 60, .1); }
  // 목: 가슴에서 머리까지 굽어 오르는 깃 목
  const neck = M(loft([[0, .035, .035, .033], [.025, .03, .03, .028], [.05, .026, .026, .024], [.07, .024, .024, .022]], 'x', 14), m.body); neck.position.set(.1, .1, 0); neck.rotation.z = 1.15; body.add(neck); furShells(neck, 5, .004, 40, .1);
  const hd = new THREE.Group(); hd.position.set(.13, .17, 0); body.add(hd);
  hd.add(M(new THREE.SphereGeometry(.032, 16, 12).scale(1.25, 1, .9), m.body));
  const beak = M(new THREE.ConeGeometry(.011, .03, 10).rotateZ(-Math.PI / 2).scale(1, .8, .75).translate(.048, -.004, 0), m.yel); beak.rotation.z = -.25; hd.add(beak);
  { const s = new THREE.Shape(); s.moveTo(-.03, 0); for (let k = 0; k <= 5; k++) { const x = -.028 + k * .011; s.lineTo(x, .022 + (k % 2 ? -.004 : .006) + .004 * Math.sin(k)); } s.lineTo(.03, 0); s.closePath();
    const c = M(new THREE.ExtrudeGeometry(s, { depth: .006, bevelEnabled: true, bevelThickness: .002, bevelSize: .002, bevelSegments: 2 }).translate(0, 0, -.003), m.red); c.position.set(.005, .022, 0); hd.add(c); }
  for (const s of [-1, 1]) { const w = M(new THREE.SphereGeometry(.009, 8, 6).scale(.9, 1.6, .5), m.red); w.position.set(.035, -.03, s * .007); hd.add(w); const e = eyeBall(.0065, '#d07818'); e.position.set(.018, .008, s * .026); e.lookAt(e.position.clone().add(V(0, 0, s))); hd.add(e); }
  // 날개: 옆구리에 붙은 깃 판
  for (const s of [-1, 1]) { const w = M(finGeo([[.08, .02], [.02, .05], [-.06, .045], [-.12, .02], [-.13, -.01], [-.06, -.03], [.04, -.02]]), m.wing); w.position.set(0, .07, s * .092); w.rotation.set(s * .1, 0, -.15); w.scale.set(1, 1, 1); body.add(w); }
  // 꽁지깃: 위로 부채꼴
  for (let k = 0; k < 7; k++) { const a = -.6 + k * .2, f = M(new THREE.PlaneGeometry(.035, .14).translate(0, .07, 0), m.tail); f.position.set(-.12, .1, (k - 3) * .008); f.rotation.set(0, (k - 3) * .12, .75 + a * .4); body.add(f); }
  // 다리: 노란 비늘 다리와 발가락
  for (const s of [-1, 1]) { const lg = new THREE.Group(); lg.position.set(-.005, -.06, s * .035); body.add(lg); lg.add(M(new THREE.CylinderGeometry(.011, .009, .05, 8).translate(0, -.005, 0), m.body));
    lg.add(M(new THREE.CylinderGeometry(.0055, .006, .075, 8).translate(0, -.065, 0), m.yel));
    for (const a of [-.55, 0, .55, Math.PI]) { const t = M(new THREE.CylinderGeometry(.003, .004, a === Math.PI ? .025 : .042, 6).rotateZ(Math.PI / 2).translate(a === Math.PI ? .0125 : .021, 0, 0), m.yel); t.position.set(0, -.1, 0); t.rotation.y = a === Math.PI ? Math.PI : a; lg.add(t); } }
  body.position.y = .02; hen.userData = { hd, body }; return hen;
}

// ====================== 고양이(주황 줄무늬) ======================
const CAT = () => once('cat', () => {
  // 털: 주황 바탕에 짙은 줄무늬(등에서 옆으로), 배·턱은 흰 털. u = 꼬리→머리, v = 등(0)→배(.5)
  const T = paint(512, 256, (u, v) => { const side = Math.abs(v - .5) * 2, belly = sm(.45, .15, side), n = fbm(u * 60, v * 30, 1, 3), fine = fbm(u * 200, v * 100, 3, 2);
    const str = sm(.5, .85, Math.sin(u * 40 + Math.sin(v * TAU * 2) * 1.5 + fbm(u * 5, v * 5, 5) * 5)) * sm(.15, .7, side) * (.6 + .4 * fbm(u * 12, v * 12, 8));
    const o = [.42, .15, .035].map((x, i) => x * (1 - str * .55) * (.8 + n * .35) * (.85 + fine * .3)), w = [.62, .55, .45].map(x => x * (.85 + fine * .3)); const c = o.map((x, i) => x * (1 - belly) + w[i] * belly);
    return [...c, fine * .7 + .15 - str * .05, .95]; });
  const Hd = paint(256, 256, (u, v) => { const muz = sm(.25, .05, Math.hypot((u - .5) * 1.4, v - .62)), side = Math.abs(u - .5) * 2, fine = fbm(u * 120, v * 120, 7, 2), M_ = sm(.25, .7, Math.sin(v * 30 + Math.abs(u - .5) * 8)) * sm(.45, .3, v) * sm(.5, .1, side);
    const o = [.42, .15, .035].map(x => x * (1 - M_ * .5) * (.85 + fine * .3)), w = [.62, .55, .45].map(x => x * (.85 + fine * .3)); return [...o.map((x, i) => x * (1 - muz) + w[i] * muz), fine * .6 + .2, .9]; });
  const P = paint(32, 32, (u, v) => [.34, .16, .14, .5, .6]);
  const Lg = paint(128, 256, (u, v) => { const fine = fbm(u * 60, v * 120, 11, 2), str = sm(.6, .85, Math.sin(v * 30 + fbm(u * 4, v * 4, 2) * 3)) * .5, paw = 0; const o = [.42, .15, .035].map(x => x * (1 - str * .5) * (.85 + fine * .3)), w = [.62, .55, .45].map(x => x * (.85 + fine * .3)); return [...o.map((x, i) => x * (1 - paw) + w[i] * paw), fine * .7, .95]; });
  return { fur: skinMat(T, { ns: 1.1 }), head: skinMat(Hd, { ns: 1.1 }), pink: skinMat(P, { rough: .6 }), leg: skinMat(Lg, { ns: 1.1 }) };
});
export function catModel() {
  const m = CAT(), c = new THREE.Group(), body = new THREE.Group(); c.add(body);
  // 엉덩이가 둥글고 허리가 잘록하며 가슴이 깊다. 목은 가늘게 머리로 이어진다
  const sec = [[-.175, .03, .03, .03, .19], [-.16, .055, .06, .055, .185], [-.12, .068, .072, .068, .18], [-.07, .062, .07, .06, .178], [-.01, .058, .068, .056, .18], [.05, .062, .078, .06, .178], [.1, .066, .08, .062, .18], [.14, .055, .06, .052, .19], [.17, .035, .035, .033, .215], [.19, .028, .028, .027, .235]];
  { const b = M(loft(sec, 'x', 26), m.fur); body.add(b); furShells(b, 8, .007, 90, .5); }
  const head = new THREE.Group(); head.position.set(.215, .262, 0); body.add(head);
  const hg = new THREE.SphereGeometry(.058, 28, 20); { const p = hg.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); const muz = Math.max(0, x / .058) ** 3 * sm(.03, -.03, y); p.setXYZ(i, x * (1.05 + .25 * muz), y * (.92 - .2 * muz), z * (1.08 - .15 * muz)); } hg.computeVertexNormals(); }
  hg.rotateY(-Math.PI / 2); { const h = M(hg, m.head); head.add(h); furShells(h, 6, .004, 70, .2); }
  for (const s of [-1, 1]) { const ear = M(new THREE.ConeGeometry(.024, .045, 4, 1).scale(1, 1, .45), m.fur); ear.position.set(-.005, .052, s * .03); ear.rotation.set(s * -.25, 0, -.1); head.add(ear);
    const ein = M(new THREE.ConeGeometry(.016, .032, 3).scale(1, 1, .3), m.pink); ein.position.set(.004, .05, s * .03); ein.rotation.set(s * -.25, 0, -.1); head.add(ein);
    const e = eyeBall(.011, '#9ab828', 1); e.position.set(.044, .012, s * .024); e.lookAt(e.position.clone().add(V(1, 0, s * .45))); head.add(e); }
  { const n = M(new THREE.SphereGeometry(.008, 8, 6).scale(.8, .6, 1), m.pink); n.position.set(.071, -.008, 0); head.add(n); }
  const whM = new THREE.MeshStandardMaterial({ color: '#d8d2c8', roughness: .4 }); for (const s of [-1, 1]) for (let k = 0; k < 3; k++) { const w = new THREE.Mesh(new THREE.CylinderGeometry(.0005, .0008, .07, 3).rotateZ(Math.PI / 2).translate(.035, 0, 0), whM); w.position.set(.06, -.014 - k * .004, s * .015); w.rotation.set(0, s * (.25 + k * .12) + Math.PI * (s < 0 ? 0 : 0), (k - 1) * .1); w.scale.z = s; head.add(w); }
  const legs = []; for (const [x, z] of [[.115, -.038], [.115, .038], [-.12, -.042], [-.12, .042]]) { const l = new THREE.Group(); l.position.set(x, .165, z); body.add(l); const hind = x < 0;
    l.add(M(loft((hind ? [[.03, .04, .04, .03], [0, .036, .032, .028], [-.05, .022, .018, .017], [-.09, .013, .012, .012], [-.13, .011, .011, .011], [-.15, .013, .012, .015]] : [[.03, .03, .03, .026], [0, .028, .026, .024], [-.05, .018, .016, .015], [-.1, .012, .012, .012], [-.15, .013, .012, .015]]).map(([t, a, b, w]) => [t, a, b, w]), 'x', 12).rotateZ(Math.PI / 2), m.leg)); furShells(l.children[0], 5, .004, 40, .1);
    const paw = M(new THREE.SphereGeometry(.017, 10, 8).scale(1.3, .6, 1), m.leg); paw.position.set(.008, -.155, 0); l.add(paw); legs.push(l); }
  const tail = new THREE.Group(); tail.position.set(-.17, .2, 0); body.add(tail);
  const pts = [V(0, 0, 0), V(-.06, .02, 0), V(-.12, .07, .02), V(-.16, .15, .05), V(-.14, .21, .08)], cur = new THREE.CatmullRomCurve3(pts), tg = new THREE.TubeGeometry(cur, 24, .014, 10); { const p = tg.attributes.position, uv = tg.attributes.uv; for (let i = 0; i < p.count; i++) { const u = Math.floor(i / 11) / 24, c = cur.getPointAt(Math.min(1, u)), k = 1 - .45 * u; p.setXYZ(i, c.x + (p.getX(i) - c.x) * k, c.y + (p.getY(i) - c.y) * k, c.z + (p.getZ(i) - c.z) * k); uv.setXY(i, uv.getX(i) * .4, uv.getY(i)); } tg.computeVertexNormals(); } { const tm = M(tg, m.fur); tail.add(tm); furShells(tm, 6, .006, 60, .3); }
  c.userData = { body, head, legs, tail }; return c;
}

// ====================== 고래(혹등고래) ======================
const WHALE = () => once('whale', () => {
  // 짙은 회흑색 등, 흰 배에 목 주름(세로 홈), 흉터와 따개비 얼룩. u = 꼬리→머리, v = 등(0)→배(.5)
  const T = paint(1024, 512, (u, v) => { const side = Math.abs(v - .5) * 2, belly = sm(.5, .2, side) * sm(.35, .6, u), n = fbm(u * 18, v * 10, 1, 5), sc = sm(.995, 1.02, fbm(u * 90, v * 60, 4, 2) + .14) * .6;
    const pleat = belly * sm(.5, .7, u) * sm(.45, 1, Math.abs(Math.sin(v * 140))) * .5, bar = sm(.95, .985, hash(Math.floor(u * 300), Math.floor(v * 150), 9)) * sm(.8, .95, u) * (1 - belly);
    let c = [.022, .024, .027].map(x => x * (.75 + n * .5)); c = c.map((x, i) => x * (1 - belly) + [.42, .42, .4][i] * belly * (.85 + n * .2)); c = c.map((x, i) => x * (1 - pleat * .6)); c = c.map(x => x + sc * .12 + bar * .25);
    return [...c, .5 - pleat * .5 + bar * .6 + n * .1, .38 + n * .15 + bar * .4]; });
  return { skin: skinMat(T, { rough: 1, ns: 1.2 }), fin: skinMat(T, { rough: 1, ns: 1.2, side: THREE.DoubleSide }) };
});
export function whaleMesh(L) {
  const m = WHALE(), g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  // 머리가 넓적하고 아래턱이 두툼하며 꼬리자루가 좁다(+z가 머리)
  const sec = [[-.5, .02, .02, .025, 0], [-.44, .04, .045, .03, 0], [-.36, .07, .07, .05], [-.25, .11, .1, .09], [-.1, .13, .13, .12], [.05, .13, .15, .13, -.01], [.2, .11, .15, .12, -.02], [.32, .08, .12, .1, -.02], [.42, .055, .085, .075, -.02, 2.2], [.48, .03, .05, .045, -.015, 2.4], [.5, .005, .01, .01, -.01]].map(([t, a, b, w, cy = 0, ex = 2]) => [t * L, a * L, b * L, w * L, cy * L, ex]);
  const geo = loft(sec, 'z', 40);
  { const p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const z = p.getZ(i) / L, y = p.getY(i) / L, x = p.getX(i) / L; if (z > .3 && y > .02) { const k = sm(.98, 1, Math.sin(x * 140) * Math.sin(z * 120)) * .004 * L; p.setY(i, p.getY(i) + k); } } geo.computeVertexNormals(); }   // 머리의 혹(결절)
  body.add(M(geo, m.skin));
  // 등지느러미(작은 혹 모양)
  const df = M(finGeo([[0, 0], [.03, .015], [.055, .03], [.06, 0]].map(([a, b]) => [a * L, b * L])), m.fin); df.rotation.y = Math.PI / 2; df.position.set(0, .07 * L, -.2 * L); body.add(df);
  // 가슴지느러미: 몸길이의 1/3, 앞 가장자리가 울퉁불퉁하고 흰빛
  for (const s of [-1, 1]) { const pf = M(loft([[0, .012, .012, .045], [.08, .01, .01, .04], [.18, .008, .008, .03], [.27, .005, .005, .018], [.31, .002, .002, .006]].map(([t, a, b, w]) => [t * L, a * L, b * L, w * L, 0, 2.5]), 'x', 12), m.skin); pf.position.set(s * .1 * L, -.07 * L, .17 * L); pf.rotation.set(0, s > 0 ? .5 : Math.PI - .5, s * -.45); body.add(pf); }
  const tail = new THREE.Group(); tail.position.z = -.44 * L; body.add(tail);
  const fl = M(finGeo([[0, 0], [.06, -.03], [.16, -.07], [.2, -.12], [.13, -.1], [.04, -.09], [0, -.06], [-.04, -.09], [-.13, -.1], [-.2, -.12], [-.16, -.07], [-.06, -.03]].map(([a, b]) => [a * L, b * L])), m.fin); fl.rotation.x = Math.PI / 2; tail.add(fl);
  g.userData.tail = tail; g.userData.body = body; return g;
}

// ====================== 해파리 ======================
const JELLY = () => once('jelly', () => {
  const T = paint(128, 64, (u, v) => { const rad = sm(.2, .9, Math.abs(Math.sin(u * TAU * 4))) * .5, ring = sm(.02, 0, Math.abs(v - .82)), gon = sm(.15, .05, Math.abs(v - .35)) * sm(.6, .9, Math.abs(Math.sin(u * TAU * 2))); const n = fbm(u * 20, v * 10, 6);
    return [.55 + gon * .3 + n * .1, .45 + n * .1, .7 + n * .1, .5 + rad * .2 + ring * .5, .15, .25 + rad * .15 + ring * .4 + gon * .5]; });
  const A = paint(64, 128, (u, v) => { const n = fbm(u * 8, v * 40, 2), e = sm(.35, .5, Math.abs(u - .5)); return [.6 + n * .2, .38, .62, n, .2, (.5 + n * .4) * (1 - e * .7) * sm(1, .7, v)]; }, false);
  const bell = new THREE.MeshPhysicalMaterial({ map: T.map, normalMap: T.nrm, roughness: .12, transparent: true, side: THREE.DoubleSide, depthWrite: false, clearcoat: .6, sheen: .5, sheenColor: new THREE.Color('#d8c0ff'), emissive: new THREE.Color('#6a3aa8'), emissiveIntensity: .0 });
  const arm = new THREE.MeshPhysicalMaterial({ map: A.map, roughness: .3, transparent: true, side: THREE.DoubleSide, depthWrite: false, emissive: new THREE.Color('#6a3aa8'), emissiveIntensity: 0 });
  return { bell, arm, ten: new THREE.MeshStandardMaterial({ color: '#c8a8e8', roughness: .3, transparent: true, opacity: .5, depthWrite: false, emissive: new THREE.Color('#6a3aa8'), emissiveIntensity: 0 }) };
});
export const jellyMats = () => JELLY();   // 밤에 빛나게 하려면 emissiveIntensity를 올린다(빛을 내는 생물)
export function jellyMesh(s = 1) {
  const m = JELLY(), j = new THREE.Group();
  // 갓: 위가 둥글고 가장자리가 물결치며 안쪽으로 말린다
  const bg = new THREE.SphereGeometry(1, 32, 14, 0, TAU, 0, Math.PI * .58); { const p = bg.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), rim = sm(.2, -.1, y); const w = 1 + .05 * Math.sin(a * 16) * rim; p.setXYZ(i, x * w * (1 - rim * .08), y * .75 - rim * .05, z * w * (1 - rim * .08)); } bg.computeVertexNormals(); }
  const bell = new THREE.Mesh(bg, m.bell); bell.scale.setScalar(s); bell.renderOrder = 3; j.add(bell);
  // 입팔: 갓 아래로 늘어진 주름진 띠 네 가닥
  const arms = []; for (let k = 0; k < 4; k++) { const a = k / 4 * TAU + .4, pts = []; for (let q = 0; q <= 8; q++) pts.push(V(Math.cos(a) * .12 * s + Math.sin(q * .9 + k) * .06 * s, -q * .22 * s, Math.sin(a) * .12 * s + Math.cos(q * .8 + k) * .06 * s));
    const tg = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, .07 * s, 6); { const p = tg.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setX(i, p.getX(i) + Math.sin(y * 25 / s + k) * .02 * s); } tg.computeVertexNormals(); }
    const o = new THREE.Mesh(tg, m.arm); o.renderOrder = 2; j.add(o); arms.push(o); }
  // 가는 촉수: 가장자리에서 길게
  for (let k = 0; k < 16; k++) { const a = k / 16 * TAU, pts = []; for (let q = 0; q <= 10; q++) pts.push(V(Math.cos(a) * .85 * s * (1 - q * .02), -.12 * s - q * .3 * s, Math.sin(a) * .85 * s * (1 - q * .02)).add(V(Math.sin(q * .7 + k) * .05 * s, 0, Math.cos(q * .6 + k) * .05 * s)));
    const o = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 20, .008 * s, 4), m.ten); o.renderOrder = 2; j.add(o); }
  j.userData = { bell, arms }; return j;
}
