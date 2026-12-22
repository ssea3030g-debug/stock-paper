// 해적: 해역마다 다른 해적단이 위험도에 따라 수평선에 나타나 다가온다.
// 조우 → 통행료를 내고 보내기 · 포격전(대포/작살) · 바람을 타고 따돌리기 · 선체가 무너지면 승선 약탈.
// 가라앉히면 불길과 연기 속에 노획물 통이 떠오르고, 배로 지나가면 건져진다.
import * as THREE from 'three';
import { glow } from './px.js';
import { particles } from './fx.js';
import { crate, barrel } from './kit.js';
import { glb, glbNow, cloneModel, sailMat, SM, regrain } from './shipmat.js';
import { real } from './look.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// —— 해적단 ——
// hull: ship.js 선체를 빌려 쓰고(어둡게 타르칠), 돛·깃발·선원·포문은 여기서 붙인다
export const FAC = {
  gok: { name: '곳간단', boat: '곳간단 쾌속선', hull: ['keel', 3, 5], sc: 1.3, hp: 45, spd: 7.6, steal: .25, turn: .55, orbit: 26, guns: [-.7, .9], dmg: 6, reload: 7, crew: 5,
    sail: { base: '#6b5a3e', patch: ['#8a7450', '#4e4230', '#7a5a38'], patches: 7, cloths: 7 }, flag: 'gok', col: '#e0b050',
    toll: [{ potato: 4, dryfish: 2 }, { potato: 6 }, { dryfish: 4 }, { plank: 6 }], loot: { potato: [2, 5], dryfish: [1, 3], seed: [1, 2], rope: [0, 2], plank: [1, 2] } },
  drift: { name: '떠돌이 약탈선', boat: '떠돌이 정크 약탈선', hull: ['junk', 4, 6], sc: 1.35, hp: 60, spd: 6.9, steal: .3, turn: .42, orbit: 30, guns: [-1.4, .2, 1.6], dmg: 7, reload: 7.5, crew: 6,
    sail: { base: '#48221a', patch: ['#6e3a2a', '#3e1e18'], patches: 4, cloths: 1, battens: 7 }, flag: 'drift', col: '#ff7a5a',
    toll: [{ plank: 5, rope: 2 }, { iron: 3 }, { plank: 8 }], loot: { plank: [2, 4], rope: [1, 3], cloth: [0, 2], iron: [1, 2], stone: [0, 2] } },
  black: { name: '흑조단', boat: '흑조단 쌍돛 범선', hull: ['keel', 4, 8], sc: 1.7, hp: 95, spd: 8.3, steal: .4, turn: .36, orbit: 36, guns: [-2.2, -.6, 1.0, 2.5], dmg: 8, reload: 6, crew: 8,
    sail: { base: '#2c2a2a', patch: ['#3a3634', '#1e1c1c', '#463e38'], patches: 6, cloths: 9, band: '#6a1416' }, flag: 'black', col: '#ff4a3a',
    toll: [{ iron: 6 }, { iron: 3, rope: 3 }, { plank: 10, rope: 3 }], loot: { iron: [2, 4], rope: [1, 3], cloth: [1, 2], plank: [1, 3], mineral: [0, 1] } },
};
const ZONE_FAC = [null, 'gok', 'gok', 'drift', 'drift', 'black', 'black', null];
const RISK = [0, .45, .25, .45, .25, 1, .55, 0];          // 해역별 위험도 (0 잔잔한 바다·시장 · 7 신의 영토는 해적이 없다)
const STEAL = ['iron', 'plank', 'rope', 'cloth', 'potato', 'baked', 'dryfish', 'smoked', 'fish', 'water', 'coconut', 'mineral', 'battery', 'herb', 'egg', 'honey'];
const G = 9.8;

// —— 작은 도구 ——
function rng(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const cvs = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const ctex = (c, rep) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; } return t; };
const ga = w => { const c = w.charCodeAt(w.length - 1) - 0xAC00; return w + (c >= 0 && c < 11172 && c % 28 ? '이' : '가'); };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const angD = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

function noiseFill(g, W, H, R, amp) { const id = g.getImageData(0, 0, W, H), d = id.data;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4, n = (R() - .5) * amp + Math.sin(x * .045 + y * .011) * amp * .25 + Math.sin(y * .09 + x * .02) * amp * .15; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
  g.putImageData(id, 0, 0); }
function skull(g, s, col, dark) {   // 해골과 엇갈린 뼈 (원점 기준)
  g.save(); g.lineCap = 'round'; g.strokeStyle = col; g.fillStyle = col; g.lineWidth = s * .17;
  for (const sd of [-1, 1]) { g.beginPath(); g.moveTo(-s * 1.05 * sd, s * .35); g.lineTo(s * 1.05 * sd, s * 1.25); g.stroke();
    for (const [x, y] of [[-s * 1.05 * sd, s * .35], [s * 1.05 * sd, s * 1.25]]) for (const o of [-1, 1]) { g.beginPath(); g.arc(x + o * s * .09, y - o * s * .09 * sd, s * .12, 0, 6.3); g.fill(); } }
  g.beginPath(); g.ellipse(0, 0, s * .58, s * .55, 0, 0, 6.3); g.fill(); g.fillRect(-s * .32, s * .3, s * .64, s * .38);
  g.fillStyle = dark; for (const sd of [-1, 1]) { g.beginPath(); g.ellipse(sd * s * .22, s * .02, s * .15, s * .17, sd * .3, 0, 6.3); g.fill(); }
  g.beginPath(); g.moveTo(0, s * .2); g.lineTo(-s * .07, s * .34); g.lineTo(s * .07, s * .34); g.fill();
  g.lineWidth = s * .04; g.strokeStyle = dark; for (let k = -2; k <= 2; k++) { g.beginPath(); g.moveTo(k * s * .11, s * .48); g.lineTo(k * s * .11, s * .68); g.stroke(); }
  g.restore(); }
function sailTex(o, seed, emblem) {
  const W = 256, H = 256, c = cvs(W, H), g = c.getContext('2d'), R = rng(seed);
  g.fillStyle = o.base; g.fillRect(0, 0, W, H); noiseFill(g, W, H, R, 16);
  if (o.band) { g.fillStyle = o.band; g.globalAlpha = .9; g.fillRect(0, H * .66, W, H * .1); g.globalAlpha = 1; }
  for (let k = 0; k < (o.patches || 0); k++) { const pw = 18 + R() * 44, ph = 16 + R() * 40, x = R() * (W - pw), y = R() * (H - ph);
    g.fillStyle = o.patch[k % o.patch.length]; g.globalAlpha = .9; g.fillRect(x, y, pw, ph); g.globalAlpha = 1;
    g.setLineDash([2, 3]); g.strokeStyle = 'rgba(0,0,0,.5)'; g.lineWidth = 1.2; g.strokeRect(x + 2, y + 2, pw - 4, ph - 4); g.setLineDash([]); }
  const n = o.cloths || 1; for (let i = 1; i < n; i++) { const x = i * W / n; g.strokeStyle = 'rgba(0,0,0,.28)'; g.lineWidth = 1.3; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + (R() - .5) * 4, H); g.stroke();
    g.strokeStyle = 'rgba(255,240,220,.07)'; g.beginPath(); g.moveTo(x + 2, 0); g.lineTo(x + 2, H); g.stroke(); }
  if (o.battens) for (let i = 1; i < o.battens; i++) { const y = i * H / o.battens; g.fillStyle = 'rgba(10,6,4,.75)'; g.fillRect(0, y - 3, W, 5); g.fillStyle = 'rgba(255,220,180,.12)'; g.fillRect(0, y - 3, W, 1.5); }
  for (let k = 0; k < 14; k++) { const x = R() * W, y = R() * H, r = 10 + R() * 55, gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(14,10,6,${.1 + R() * .22})`); gr.addColorStop(1, 'rgba(14,10,6,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); }
  for (let k = 0; k < 22; k++) { g.fillStyle = `rgba(12,8,4,${.04 + R() * .07})`; g.fillRect(R() * W, 0, 2 + R() * 6, H * (.25 + R() * .75)); }   // 위에서 흘러내린 때
  if (!o.battens) { g.fillStyle = 'rgba(20,14,10,.6)'; for (const ry of [.14, .26]) for (let x = 8; x < W; x += 14) { g.beginPath(); g.arc(x, H * ry, 1.6, 0, 6.3); g.fill(); } }   // 축범 끈
  if (emblem) { g.save(); g.translate(W / 2, H * .36); g.globalAlpha = .88; skull(g, 46, '#ddd4c0', o.base); g.restore(); }
  const eg = g.createLinearGradient(0, 0, 0, H); eg.addColorStop(0, 'rgba(0,0,0,.35)'); eg.addColorStop(.08, 'rgba(0,0,0,0)'); eg.addColorStop(.9, 'rgba(0,0,0,0)'); eg.addColorStop(1, 'rgba(0,0,0,.4)'); g.fillStyle = eg; g.fillRect(0, 0, W, H);
  g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = 5; g.strokeRect(0, 0, W, H);
  return ctex(c); }
function flagTex(kind) {
  const W = 192, H = 128, c = cvs(W, H), g = c.getContext('2d'), R = rng(kind.length * 31);
  g.fillStyle = kind === 'drift' ? '#5e1410' : kind === 'gok' ? '#1a1c14' : '#101012'; g.fillRect(0, 0, W, H); noiseFill(g, W, H, R, 12);
  g.save(); g.translate(W * .5, H * .3);
  if (kind === 'black') skull(g, 26, '#e8e0cc', '#101012');
  else if (kind === 'gok') { g.strokeStyle = '#d8b050'; g.lineWidth = 4; g.lineCap = 'round';   // 곳간단: 볏단과 낫
    for (let k = -3; k <= 3; k++) { g.beginPath(); g.moveTo(k * 2, 50); g.quadraticCurveTo(k * 5, 20, k * 9, -6); g.stroke(); g.fillStyle = '#e8c060'; g.beginPath(); g.ellipse(k * 9, -10, 4, 9, k * .2, 0, 6.3); g.fill(); }
    g.strokeStyle = '#ddd4c0'; g.lineWidth = 5; for (const sd of [-1, 1]) { g.beginPath(); g.moveTo(sd * -40, 56); g.lineTo(sd * 20, 6); g.stroke(); g.beginPath(); g.arc(sd * 32, 10, 16, sd > 0 ? 3.6 : -.4, sd > 0 ? 5.6 : 1.6 - 3.14); g.stroke(); } }
  else { g.strokeStyle = '#d8ccb4'; g.lineWidth = 8; g.lineCap = 'round'; for (const sd of [-1, 1]) { g.beginPath(); g.moveTo(-38 * sd, 0); g.lineTo(38 * sd, 60); g.stroke(); } }
  g.restore();
  g.globalCompositeOperation = 'destination-out';   // 바람에 해진 끝자락
  for (let y = 0; y < H; y += 6) { const d = 6 + R() * (kind === 'drift' ? 46 : 22); g.beginPath(); g.moveTo(W, y); g.lineTo(W - d, y + 3); g.lineTo(W, y + 6); g.fill(); }
  for (let k = 0; k < (kind === 'drift' ? 6 : 2); k++) { g.beginPath(); g.arc(W * (.4 + R() * .5), R() * H, 2 + R() * 5, 0, 6.3); g.fill(); }
  g.globalCompositeOperation = 'source-over';
  return ctex(c); }

// 네 꼭짓점 사이를 메운 돛면: 가운데가 bulge 방향으로 부푼다
function sailGeo(bl, br, tr, tl, bulge, NU = 10, NV = 8, foot = 0) {
  const pos = [], uv = [], idx = [], L = (a, b, k) => a + (b - a) * k;
  for (let j = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) { const u = i / NU, v = j / NV;
    const x0 = L(bl[0], br[0], u), y0 = L(bl[1], br[1], u), z0 = L(bl[2], br[2], u), x1 = L(tl[0], tr[0], u), y1 = L(tl[1], tr[1], u), z1 = L(tl[2], tr[2], u);
    const b = Math.sin(Math.PI * u) * Math.pow(Math.sin(Math.PI * (.12 + .88 * v)), .7), fc = foot * Math.sin(Math.PI * u) * Math.pow(1 - v, 3);
    pos.push(L(x0, x1, v) + bulge[0] * b, L(y0, y1, v) + bulge[1] * b + fc, L(z0, z1, v) + bulge[2] * b); uv.push(u, v); }
  for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) { const a = j * (NU + 1) + i, b2 = a + 1, c = a + NU + 1, d = c + 1; idx.push(a, b2, d, a, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g; }

// —— 해적선 모델 ——
const WOOD = real('wood', { m: 1, tint: '#9a8a7a' });
const TAR = real('ship_tar', { m: 2 });
const IRON = real('metal', { m: 1.2, metal: .6, tint: '#5a5a5e' });
const ROPE = real('ship_rope', { m: .3, tint: '#6a5a48', rough: 1 });
const LANT = new THREE.MeshStandardMaterial({ color: '#2a1a0c', emissive: '#ffb050', emissiveIntensity: 1.5, roughness: .6 });
function cyl(r0, r1, h, x, y, z, m = WOOD, n = 8) { const me = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, h, n).translate(x, y + h / 2, z), m); me.castShadow = true; me.receiveShadow = true; return me; }
function sailor(R, fk) {   // 선원: 둥근 팔다리 + 사진 천(리넨·삼베·가죽) 재질
  const g = new THREE.Group(), pick = a => a[Math.floor(R() * a.length)];
  const cloth = (col, kind = 'linen') => real(kind, { m: .5, tint: col, rough: 1 }), skinM = c => new THREE.MeshStandardMaterial({ color: c, roughness: .62 });
  const S = (geo, m) => { const me = new THREE.Mesh(geo, m); me.castShadow = true; me.receiveShadow = true; g.add(me); return me; };
  const cap = (r, l) => new THREE.CapsuleGeometry(r, l, 4, 10);
  const skin = skinM(pick(['#a87458', '#7e543a', '#c69a7a', '#5e3e2c'])), shirt = cloth(pick(fk === 'black' ? ['#3a3838', '#40424a', '#6a2222', '#d8d0c0'] : fk === 'gok' ? ['#b09060', '#7a6a48', '#ddd2b8', '#5a4a34'] : ['#7a3a2a', '#3c3430', '#b08a5a', '#d0c4a8'])), pants = cloth(pick(['#3a342e', '#4a4034', '#2e3036', '#5a4a3a']), 'burlap'), boot = real('leather', { m: .4, tint: '#5a4636' });
  for (const sd of [-1, 1]) { S(cap(.075, .62).translate(sd * .095, .43, 0), pants); S(new THREE.BoxGeometry(.12, .1, .24, 2, 1, 2).translate(sd * .095, .05, .04), boot); }
  S(cap(.165, .38).scale(1, 1, .72).translate(0, 1.1, 0), shirt);
  S(new THREE.TorusGeometry(.15, .04, 8, 16).rotateX(Math.PI / 2).translate(0, .82, 0), real('leather', { m: .4, tint: pick(['#4a3424', '#2e241c', '#6a4a2a']) }));
  const arm = sd => { const a = new THREE.Group(); a.position.set(sd * .22, 1.36, 0); const u = new THREE.Mesh(cap(.055, .44).translate(0, -.26, 0), shirt), h = new THREE.Mesh(new THREE.SphereGeometry(.05, 10, 8).translate(0, -.55, 0), skin); u.castShadow = h.castShadow = true; a.add(u, h); g.add(a); return a; };
  const armL = arm(-1), armR = arm(1);
  S(new THREE.CylinderGeometry(.05, .055, .1, 10).translate(0, 1.47, 0), skin);
  S(new THREE.SphereGeometry(.11, 16, 12).scale(.9, 1.08, 1).translate(0, 1.6, .01), skin);
  if (R() < .5) S(new THREE.SphereGeometry(.118, 16, 8, 0, 6.3, 0, 1.45).translate(0, 1.62, 0), cloth(pick(['#8a2a22', '#3a3a40', '#a88a50'])));   // 두건
  else { const hat = real('leather', { m: .4, tint: '#2a2420' }); S(new THREE.CylinderGeometry(.21, .23, .025, 3).translate(0, 1.71, 0), hat); S(new THREE.CylinderGeometry(.095, .12, .14, 14).translate(0, 1.78, 0), hat); }   // 삼각모
  g.userData = { armL, armR, ph: R() * 6.28 }; return g; }

// —— 실사 범선(Poly Haven CC0 '네덜란드 범선'): 곳간단 = 중형, 흑조단 = 대형. 받기 전에는 아래 buildModel(선체를 빌린 배)로 대신한다 ——
const GLB_OF = { gok: { name: 'dutch_ship_medium', rot: -Math.PI / 2, len: 17, draft: 2.1, sail: '#b49a78', hull: '#d0c4b4' }, black: { name: 'dutch_ship_large_02', rot: 0, len: 26, draft: 3.0, sail: '#3a3634', hull: '#6e625a' } };
export function buildGLBModel(fk, src) {
  const F = FAC[fk], G = GLB_OF[fk], root = new THREE.Group(); root.rotation.order = 'YXZ';
  const hullG = new THREE.Group(); root.add(hullG);
  const m = cloneModel(src); m.rotation.y = G.rot; hullG.add(m);
  // 길이 맞추기: 선체(돛·밧줄 뺀 몸통) 길이가 G.len m가 되게
  let body = null; m.traverse(o => { if (o.isMesh && /baseB/.test(o.name + (o.parent ? o.parent.name : '')) && !body) body = o; });
  if (!body) m.traverse(o => { if (o.isMesh && o.material && /hull/.test(o.material.name) && !body) body = o; });
  m.updateMatrixWorld(true); const bb = new THREE.Box3().setFromObject(body || m), sz = bb.getSize(new THREE.Vector3()); const k = G.len / sz.z; m.scale.setScalar(k); m.position.y = -bb.min.y * k - G.draft;   // 용골이 물 아래 G.draft m
  // 재질: 모델마다 돛·선체 색을 따로 (가라앉을 때 돛을 어둡게 하므로 사본)
  const sails = [];
  m.traverse(o => { if (!o.isMesh) return; o.castShadow = true; o.receiveShadow = true; const mt = o.material; if (!mt) return;
    if (/sail/.test(mt.name)) { o.material = mt.clone(); o.material.color.set(G.sail); o.material.side = THREE.DoubleSide; o.userData.c0 = o.material.color.clone(); sails.push(o); }
    else if (/hull/.test(mt.name)) { o.material = mt.clone(); o.material.color.set(G.hull); }
    else if (/rigging/.test(mt.name) && fk === 'black') { o.material = mt.clone(); o.material.color.set('#8a7e74'); } });
  root.updateMatrixWorld(true);
  const B = new THREE.Box3().setFromObject(body || m), zb = B.max.z, zs = B.min.z;
  const rc = new THREE.Raycaster(), hits = [], tgt = body || m;
  const side = (z, y) => { rc.set(new THREE.Vector3(40, y, z), new THREE.Vector3(-1, 0, 0)); hits.length = 0; rc.intersectObject(tgt, true, hits); return hits.length ? hits[0].point.x : B.max.x * .8; };
  const topAt = (x, z) => { rc.set(new THREE.Vector3(x, 60, z), new THREE.Vector3(0, -1, 0)); hits.length = 0; rc.intersectObject(tgt, true, hits); return hits.length ? hits[0].point.y : 1.5; };
  // 갑판 높이: 배 가운데 몇 곳의 가장 낮은 윗면(돛대·선실 지붕을 피한다)
  const dY = Math.min(...[-.25, -.1, .05, .2].map(f => topAt(0, (zb + zs) / 2 + f * (zb - zs)))), hw = side((zb + zs) / 2, dY - .3);
  // 깃발: 가장 높은 돛대 끝
  let top = new THREE.Vector3(0, -1e9, 0); const v = new THREE.Vector3();
  m.traverse(o => { if (!o.isMesh || !/rigging/.test(o.material.name)) return; const P = o.geometry.attributes.position; for (let i = 0; i < P.count; i += 3) { v.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld); if (v.y > top.y) top.copy(v); } });
  const fw = 2.2, fh = 1.4, fg = new THREE.PlaneGeometry(fw, fh, 12, 5).translate(fw / 2, 0, 0), flag = new THREE.Mesh(fg, new THREE.MeshStandardMaterial({ map: flagTex(F.flag), side: THREE.DoubleSide, alphaTest: .5, roughness: 1 }));
  flag.position.set(top.x, top.y - fh / 2 + .05, top.z); flag.castShadow = true; hullG.add(flag); flag.userData.base = fg.attributes.position.array.slice();
  // 포: 뱃전에서 내민 무쇠 포신(갑판 아래 포문 높이)
  const guns = [], gy = dY - .45, L = zb - zs;
  F.guns.forEach((_, gi) => { const z = zs + L * (.25 + .55 * (gi + .5) / F.guns.length); for (const sd of [-1, 1]) { const x = side(z, gy) * sd;
    const port = new THREE.Mesh(new THREE.BoxGeometry(.06, .5, .55), TAR); port.position.set(x, gy, z); hullG.add(port);
    const brl = new THREE.Mesh(new THREE.CylinderGeometry(.11, .15, 1.2, 14).rotateZ(Math.PI / 2).translate(x + sd * .35, gy, z), IRON); brl.castShadow = true; hullG.add(brl);
    guns.push({ x: x + sd * .9, y: gy, z, sd, brl, x0: x + sd * .35 }); } });
  // 고물 등불
  const lz = zs + 1.2, ly = topAt(0, zs + 2) + 1.6, lant = new THREE.Mesh(new THREE.BoxGeometry(.4, .6, .4), LANT); lant.position.set(0, ly, lz); hullG.add(lant);
  const lg = glow('#ffb060', 4, 1.4); lg.position.set(0, ly, lz); lg.material = lg.material.clone(); hullG.add(lg);
  // 선원: 갑판 위에 흩어 세운다
  const R = rng(fk.length * 97 + 3), crew = [];
  for (let k = 0; k < F.crew; k++) { const z = zs + L * (.15 + .7 * R()), xm = side(z, dY + .4) * .6, x = (R() * 2 - 1) * xm, mm = sailor(R, fk); mm.position.set(x, topAt(x, z) - .02, z); mm.rotation.y = (R() - .5) * 3; root.add(mm); crew.push(mm); }
  const torches = []; for (let k = 0; k < 2; k++) { const s = glow('#ff9a40', 1.5, 1.2); s.material = s.material.clone(); const c = crew[k * 2 % crew.length]; s.position.set(.26, 1.25, .1); c.add(s); torches.push(s); }
  const fires = []; for (let k = 0; k < 9; k++) { const z = zs + L * (.1 + .8 * (k + R() * .6) / 9), x = (R() - .5) * side(z, dY + .4), f = glow(k % 2 ? '#ff8a2a' : '#ffb040', 3, 1.6); f.material = f.material.clone(); f.position.set(x, topAt(x, z) + .9, z); f.visible = false; f.userData.ph = R() * 6; hullG.add(f); fires.push(f); }
  return { root, hullG, flag, guns, sails, crew, torches, fires, lant: lg, sc: 1, zb, zs, dY, hw, fk, inUse: false, lightPos: new THREE.Vector3(0, ly, lz), real: true };
}
export function buildModel(ship, fk) {
  if (GLB_OF[fk]) { const src = glbNow(GLB_OF[fk].name); if (src) return buildGLBModel(fk, src); glb(GLB_OF[fk].name); }
  const F = FAC[fk], [ht, W, L] = F.hull, sc = F.sc;
  const root = new THREE.Group(); root.rotation.order = 'YXZ';
  const hullG = new THREE.Group(); hullG.scale.setScalar(sc); root.add(hullG);
  const pv = ship.previewHull(ht, W, L); const hull = pv.children[0]; pv.remove(hull); hullG.add(hull);
  const HD = { keel: { deckY: .42, bow: 1.9, stern: .45 }, junk: { deckY: .4, bow: .7, stern: 1.1 } }[ht], hd = L / 2, zb = hd + HD.bow, zs = -hd - HD.stern, dY = HD.deckY;
  // 타르칠한 어두운 선체
  hull.traverse(o => { if (!o.isMesh) return; o.castShadow = o.receiveShadow = true; const c = o.geometry.attributes.color; if (c) { o.geometry = o.geometry.clone(); const cc = o.geometry.attributes.color; for (let i = 0; i < cc.count; i++) cc.setXYZ(i, cc.getX(i) * .62, cc.getY(i) * .58, cc.getZ(i) * .55); } });
  // 선체 표면 재기(포문·선원 자리)
  root.updateMatrixWorld(true); const rc = new THREE.Raycaster(), hits = [];
  const side = (z, y) => { rc.set(new THREE.Vector3(W + 4, y, z), new THREE.Vector3(-1, 0, 0)); hits.length = 0; rc.intersectObject(hull, true, hits); return hits.length ? hits[0].point.x / sc : W / 2; };
  const topAt = (x, z) => { rc.set(new THREE.Vector3(x * sc, 30, z * sc), new THREE.Vector3(0, -1, 0)); hits.length = 0; rc.intersectObject(hull, true, hits); return hits.length ? hits[0].point.y / sc : dY + .1; };
  const botAt = z => { rc.set(new THREE.Vector3(0, -30, z * sc), new THREE.Vector3(0, 1, 0)); hits.length = 0; rc.intersectObject(hull, true, hits); return hits.length ? hits[0].point.y / sc : -.5; };
  { // 고물판(트랜섬): 선체 끝을 막고, 밤에 불빛이 새는 고물 창을 낸다
    const z = zs + .12, y0 = botAt(z) + .02, y1 = topAt(0, z) - .02, pts = [];
    for (let k = 0; k <= 10; k++) { const y = y0 + (y1 - y0) * k / 10; pts.push([side(z * sc, y * sc) * .98, y]); }
    const sh = new THREE.Shape(); sh.moveTo(0, y0); for (const [x, y] of pts) sh.lineTo(x, y); for (let k = pts.length - 1; k >= 0; k--) sh.lineTo(-pts[k][0], pts[k][1]); sh.lineTo(0, y0);
    const tm = new THREE.Mesh(new THREE.ShapeGeometry(sh), real('planks_dark', { m: 1.6, tint: '#8a7060', both: true })); tm.position.z = z; tm.castShadow = tm.receiveShadow = true; hullG.add(tm);
    const wy = y1 - .28, ww = Math.min(.22, pts[pts.length - 1][0] * .3);
    for (const x of [-ww * 1.6, 0, ww * 1.6]) { const w = new THREE.Mesh(new THREE.PlaneGeometry(ww, .16), LANT); w.position.set(x, wy, z - .01); w.rotation.y = Math.PI; hullG.add(w);
      const fr = new THREE.Mesh(new THREE.BoxGeometry(ww + .06, .22, .03), TAR); fr.position.set(x, wy, z + .005); hullG.add(fr); }
    hullG.add(new THREE.Mesh(new THREE.BoxGeometry(pts[pts.length - 1][0] * 2, .06, .06).translate(0, y1 - .05, z - .02), WOOD)); }
  const R = rng(fk.length * 97 + 3), lines = [], P = (a, b) => lines.push(...a, ...b);
  const masts = fk === 'black' ? [{ z: 2.0, h: 8.6 }, { z: -1.2, h: 9.4 }] : fk === 'gok' ? [{ z: .5, h: 6.6 }] : [{ z: 1.6, h: 6.0 }, { z: -1.0, h: 7.0 }];
  const sails = [], sailM = (emb, s) => { const m = sailMat(F.sail.base).clone(); return m; };
  const mkSail = (geo, m) => { const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 1.5, uv.getY(i) * 1.5); const me = new THREE.Mesh(geo, m); me.castShadow = true; me.receiveShadow = true; me.userData.c0 = m.color.clone(); hullG.add(me); sails.push(me); return me; };
  const mA = sailM(false, 11), mB = sailM(fk === 'black', 12);
  for (const [mi, M] of masts.entries()) { const base = topAt(0, M.z) - .1; hullG.add(cyl(.11, .07, M.h, 0, base, M.z)); M.top = base + M.h; M.base = base;
    hullG.add(cyl(.2, .22, .08, 0, base + M.h * .55, M.z, WOOD));   // 장루
    P([0, M.top, M.z], [0, topAt(0, zb - .2) + .1, zb + (mi === 0 ? 1.6 : -1)]);   // 앞버팀줄
    for (const sd of [-1, 1]) for (const dz of [-.5, 0, .5]) { const zz = M.z + dz - .3, x = side(zz * sc, (dY + .2) * sc) * sd; P([0, M.top - .4, M.z], [x, topAt(x * .95, zz) + .05, zz]); }   // 옆버팀줄
    if (fk === 'black' || (fk === 'gok')) {   // 가로돛(사각돛): 아래·위 겹
      const tiers = fk === 'black' ? [[3.4, .2, .43], [2.8, .45, .66], [2.0, .68, .86]] : [[2.6, .62, .88]];
      for (const [ti, [w, v0, v1]] of tiers.entries()) { const y0 = base + M.h * v0, y1 = base + M.h * v1, z = M.z + .16;
        hullG.add(new THREE.Mesh(new THREE.CylinderGeometry(.045, .06, w + .35, 6).rotateZ(Math.PI / 2).translate(0, y1 + .05, z - .04), WOOD));
        mkSail(sailGeo([-w * .55, y0, z], [w * .55, y0, z], [w / 2, y1, z], [-w / 2, y1, z], [0, 0, .42 + w * .06], 12, 8, .15), ti === 0 && mi === 1 ? mB : mA);
        for (const sd of [-1, 1]) P([sd * w * .55, y0, z], [side(z * sc, dY * sc) * sd * .95, topAt(0, z) + .1, z - .6]); } }   // 돛자락 줄
    if (fk === 'drift') {   // 정크: 대나무 살이 든 사각 돛(돛대보다 앞쪽이 좁다)
      const y0 = base + .9, y1 = base + M.h * .95, a = -1.9 - mi * .2, b = 1.2, z0 = M.z;
      mkSail(sailGeo([.0, y0, z0 + a], [0, y0, z0 + b], [0, y1 - .5, z0 + b * .7], [0, y1, z0 + a * .85], [.5, 0, 0], 8, 10, 0), mi ? mB : mA);
      for (let k = 0; k <= 7; k++) { const v = k / 7, y = y0 + (y1 - y0) * v, za = z0 + a * (1 - .15 * v), zb2 = z0 + b * (1 - .3 * v); hullG.add(new THREE.Mesh(new THREE.CylinderGeometry(.025, .025, zb2 - za, 4).rotateX(Math.PI / 2).translate(.06 + .5 * Math.sin(Math.PI * .5) * 0, y, (za + zb2) / 2), WOOD));
        P([.06, y, za], [0, topAt(0, z0 - 3) + .2, z0 - 2.6 - mi * .3]); } } }   // 살마다 시트줄
  // 뒤쪽 세로돛(스팽커)과 앞쪽 삼각돛
  if (fk !== 'drift') { const M = masts[masts.length - 1], y0 = M.base + .9, y1 = M.base + M.h * (fk === 'black' ? .5 : .82), z = M.z - .12, back = fk === 'black' ? 3.6 : 3.0;
    hullG.add(new THREE.Mesh(new THREE.CylinderGeometry(.04, .05, back + .3, 6).rotateX(Math.PI / 2).translate(0, y0 - .05, z - back / 2), WOOD));
    hullG.add(new THREE.Mesh(new THREE.CylinderGeometry(.035, .045, back * .85, 6).rotateX(Math.PI / 2).rotateX(-.35).translate(0, y1 - .45, z - back * .42), WOOD));
    mkSail(sailGeo([0, y0, z], [0, y0, z - back], [0, y1 - .9, z - back * .82], [0, y1, z], [.45, 0, 0], 10, 8), mA);
    const F0 = masts[0], tip = [0, topAt(0, zb - .3) + .45, zb + 1.7];
    hullG.add(new THREE.Mesh(new THREE.CylinderGeometry(.05, .08, 2.6, 6).rotateX(Math.PI / 2 - .2).translate(0, tip[1] - .25, zb + .5), WOOD));   // 이물 사장
    mkSail(sailGeo([0, tip[1] - .05, tip[2] - .3], [0, F0.base + .8, F0.z + .6], [0, F0.base + F0.h * .7, F0.z + .25], [0, F0.base + F0.h * .7, F0.z + .25], [.35, 0, 0], 8, 8), mA);
    if (fk === 'black') mkSail(sailGeo([0, tip[1] + .1, tip[2] + .2], [0, F0.base + 2.2, F0.z + .5 + 1.4], [0, F0.top - .5, F0.z + .2], [0, F0.top - .5, F0.z + .2], [.3, 0, 0], 8, 8), mA); }
  const rgs = [], a = new THREE.Vector3(), b = new THREE.Vector3(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);   // 밧줄: 가는 원기둥(선 대신 그늘이 진다)
  for (let i = 0; i < lines.length; i += 6) { a.fromArray(lines, i); b.fromArray(lines, i + 3); const d = b.clone().sub(a), L = d.length(); if (L < 1e-3) continue; q.setFromUnitVectors(up, d.normalize()); rgs.push(new THREE.CylinderGeometry(.018, .018, L, 5, 1, true).applyQuaternion(q).translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2)); }
  if (rgs.length) { const rm = new THREE.Mesh(mergeGeometries(rgs), ROPE); rm.castShadow = true; hullG.add(rm); }
  // 깃발: 가장 높은 돛대 끝
  const MT = masts.reduce((a, b) => b.top > a.top ? b : a), fw = 1.3, fh = .85;
  const fg = new THREE.PlaneGeometry(fw, fh, 12, 5).translate(fw / 2, 0, 0), flag = new THREE.Mesh(fg, new THREE.MeshStandardMaterial({ map: flagTex(F.flag), side: THREE.DoubleSide, alphaTest: .5, roughness: 1 }));
  flag.position.set(0, MT.top - fh / 2 + .05, MT.z); flag.castShadow = true; hullG.add(flag); flag.userData.base = fg.attributes.position.array.slice();
  hullG.add(cyl(.02, .02, .5, 0, MT.top - .02, MT.z, WOOD, 5));
  // 포문과 포
  const guns = [];
  for (const z of F.guns) for (const sd of [-1, 1]) { const y = Math.min(topAt(0, z) - .08, dY + .2), x = side(z * sc, y * sc) * sd;
    const port = new THREE.Mesh(new THREE.BoxGeometry(.04, .22, .26), TAR); port.position.set(x, y, z); hullG.add(port);
    const lid = new THREE.Mesh(new THREE.BoxGeometry(.03, .2, .26), new THREE.MeshStandardMaterial({ color: '#5a1a12', roughness: .9 })); lid.position.set(x + sd * .03, y + .2, z); lid.rotation.z = sd * -.9; hullG.add(lid);
    const brl = new THREE.Mesh(new THREE.CylinderGeometry(.05, .065, .5, 10).rotateZ(Math.PI / 2).translate(x + sd * .16, y, z), IRON); brl.castShadow = true; hullG.add(brl);
    guns.push({ x: x + sd * .42, y, z, sd, brl, x0: x + sd * .16 }); }
  // 고물 등불(밤에 멀리서 보인다)
  const lz = zs + .25, ly = topAt(0, zs + .5) + .55, lant = new THREE.Mesh(new THREE.BoxGeometry(.2, .3, .2), LANT); lant.position.set(0, ly, lz); hullG.add(lant);
  hullG.add(cyl(.015, .015, .5, 0, ly - .6, lz, IRON, 4));
  const lg = glow('#ffb060', 2.4, 1.4); lg.position.set(0, ly, lz); lg.material = lg.material.clone(); hullG.add(lg);
  // 선원: 비례가 맞게 축척 밖(root)에 세운다
  const crew = [];
  for (let k = 0; k < F.crew; k++) { const z = zs + .8 + (zb - zs - 2) * R(), xm = side(z * sc, (dY + .2) * sc) * .65, x = (R() * 2 - 1) * xm, m = sailor(R, fk); m.position.set(x * sc, topAt(x, z) * sc - .02, z * sc); m.rotation.y = (R() - .5) * 3; root.add(m); crew.push(m); }
  const torches = []; for (let k = 0; k < 2; k++) { const s = glow('#ff9a40', 1.5, 1.2); s.material = s.material.clone(); const c = crew[k * 2 % crew.length]; s.position.set(.26, 1.25, .1); c.add(s); torches.push(s); }
  const fires = []; for (let k = 0; k < 7; k++) { const z = zs + .6 + (zb - zs - 1.4) * (k + R() * .6) / 7, x = (R() - .5) * side(z * sc, (dY + .2) * sc), f = glow(k % 2 ? '#ff8a2a' : '#ffb040', 1.6, 1.6); f.material = f.material.clone(); f.position.set(x, topAt(x, z) + .5, z); f.visible = false; f.userData.ph = R() * 6; hullG.add(f); fires.push(f); }
  return { root, hullG, flag, guns, sails, crew, torches, fires, lant: lg, sc, zb, zs, dY, hw: side(0, (dY + .1) * sc) * sc, fk, inUse: false, lightPos: new THREE.Vector3(0, ly, lz) };
}

export function createPirates(X) {
  const { scene, camera, S, raft, ship, SEA, INV, INAME, ST, toast, sfx } = X;
  const SVK = 'drift-pirate';
  const SV = (() => { try { return Object.assign({ sunk: { gok: 0, drift: 0, black: 0 }, paid: 0, robbed: 0, met: 0 }, JSON.parse(localStorage.getItem(SVK) || '{}')); } catch (e) { return { sunk: { gok: 0, drift: 0, black: 0 }, paid: 0, robbed: 0, met: 0 }; } })();
  const save = () => { try { localStorage.setItem(SVK, JSON.stringify(SV)); } catch (e) {} };
  const models = { gok: [], drift: [], black: [] }, ships = [], balls = [], loots = [];
  let nextChk = 0, coolT = 40, shake = 0, plReload = 0, hpReload = 0, harp = null;
  // 공유 빛: 미리 만들어 두고 세기만 바꾼다(빛 개수가 바뀌면 모든 재질을 다시 짠다)
  const lantL = new THREE.PointLight('#ffb060', 0, 34, 1.6), fireL = new THREE.PointLight('#ff7a30', 0, 60, 1.4), flashL = new THREE.PointLight('#ffd8a0', 0, 70, 1.3);
  scene.add(lantL, fireL, flashL);
  setTimeout(() => { for (const k in GLB_OF) glb(GLB_OF[k].name); }, 12000);   // 실사 범선은 크니 조금 뒤에 받아 둔다

  // —— 입자: 화약 연기 · 검은 불 연기 · 불티 · 물기둥 · 나뭇조각 ——
  function pool(n, opt, look) { const A = { x: new Float32Array(n), y: new Float32Array(n), z: new Float32Array(n), vx: new Float32Array(n), vy: new Float32Array(n), vz: new Float32Array(n), b: new Float32Array(n).fill(-99), l: new Float32Array(n).fill(1), s: new Float32Array(n), c: new Float32Array(n), i: 0 };
    const p = particles(n, (i, t, o) => look(A, i, t, o), opt); scene.add(p); A.p = p;
    A.add = (x, y, z, vx, vy, vz, t, life, s, c = 1) => { const i = A.i++ % n; A.x[i] = x; A.y[i] = y; A.z[i] = z; A.vx[i] = vx; A.vy[i] = vy; A.vz[i] = vz; A.b[i] = t; A.l[i] = life; A.s[i] = s; A.c[i] = c; }; return A; }
  const SMK = pool(320, { soft: 1, blend: THREE.NormalBlending }, (A, i, t, o) => { const u = t - A.b[i], L = A.l[i]; if (u < 0 || u > L) { o.a = 0; return; } const k = u / L, dr = 1 - Math.exp(-u * 1.6);
    o.x = A.x[i] + A.vx[i] * dr / 1.6 + u * .5; o.y = A.y[i] + A.vy[i] * dr / 1.6 + u * .45; o.z = A.z[i] + A.vz[i] * dr / 1.6 + u * .25; o.s = A.s[i] * (1 + u * 1.3); o.a = (1 - k) * (1 - k) * Math.min(1, u * 10) * .8; const c = A.c[i]; o.r = c; o.g = c * .97; o.b = c * .93; });
  const EMB = pool(90, { soft: 1 }, (A, i, t, o) => { const u = t - A.b[i], L = A.l[i]; if (u < 0 || u > L) { o.a = 0; return; } const k = u / L; o.x = A.x[i] + A.vx[i] * u + Math.sin(u * 7 + i) * .2; o.y = A.y[i] + A.vy[i] * u; o.z = A.z[i] + A.vz[i] * u; o.s = A.s[i] * (1 - k * .6); o.a = (1 - k) * A.c[i]; o.r = 1; o.g = .55 - k * .3; o.b = .15; });
  const WAT = pool(200, { soft: 1, blend: THREE.NormalBlending }, (A, i, t, o) => { const u = t - A.b[i], L = A.l[i]; if (u < 0 || u > L) { o.a = 0; return; } const k = u / L; o.x = A.x[i] + A.vx[i] * u; o.y = Math.max(-.3, A.y[i] + A.vy[i] * u - G * .5 * u * u); o.z = A.z[i] + A.vz[i] * u; o.s = A.s[i] * (1 + u * .9); o.a = (1 - k) * .75; o.r = 1.25; o.g = 1.3; o.b = 1.38; });
  const SPL = pool(120, { blend: THREE.NormalBlending }, (A, i, t, o) => { const u = t - A.b[i], L = A.l[i]; if (u < 0 || u > L) { o.a = 0; return; } o.x = A.x[i] + A.vx[i] * u; o.y = Math.max(-.2, A.y[i] + A.vy[i] * u - G * .5 * u * u); o.z = A.z[i] + A.vz[i] * u; o.s = A.s[i]; o.a = 1; const c = A.c[i]; o.r = .36 * c; o.g = .25 * c; o.b = .16 * c; });
  const pools = [SMK, EMB, WAT, SPL]; if (SEA.hide) pools.forEach(A => SEA.hide.add(A.p));   // 입자는 물 비침에서 뺀다
  const flashes = []; for (let k = 0; k < 10; k++) { const s = glow('#ffd090', 3, 2.2); s.material = s.material.clone(); s.visible = false; scene.add(s); if (SEA.hide) SEA.hide.add(s); flashes.push({ s, t0: -9 }); }
  let flI = 0; const flash = (x, y, z, t, k = 1) => { const f = flashes[flI++ % flashes.length]; f.s.position.set(x, y, z); f.t0 = t; f.k = k; f.s.visible = true; flashL.position.set(x, y + .5, z); flashL.intensity = Math.max(flashL.intensity, 26 * k); };
  const ballGeo = new THREE.SphereGeometry(.11, 10, 8), ballM = real('metal', { m: .3, metal: .7, tint: '#4a4a4e' });
  const ballPool = []; for (let k = 0; k < 36; k++) { const m = new THREE.Mesh(ballGeo, ballM); m.visible = false; scene.add(m); ballPool.push(m); }
  const spear = new THREE.Group(); { const m = new THREE.Mesh(new THREE.CylinderGeometry(.025, .025, 1.6, 5).rotateX(Math.PI / 2), IRON); spear.add(m); const h = new THREE.Mesh(new THREE.ConeGeometry(.07, .3, 4).rotateX(Math.PI / 2).translate(0, 0, .9), IRON); spear.add(h); } spear.visible = false; scene.add(spear);
  const lineG = new THREE.BufferGeometry(); lineG.setAttribute('position', new THREE.BufferAttribute(new Float32Array(16 * 3), 3)); const harpLine = new THREE.Line(lineG, new THREE.LineBasicMaterial({ color: '#cdb478' })); harpLine.frustumCulled = false; harpLine.visible = false; scene.add(harpLine);

  const boom = (d, big = 1) => { const v = clamp(70 / Math.max(10, d), .15, 1) * big; sfx.burst(1.3, 140, 38, 1.5 * v); sfx.burst(.22, 2400, 400, .6 * v); };
  const crunch = d => { const v = clamp(50 / Math.max(8, d), .15, 1); sfx.burst(.45, 700, 140, 1.1 * v); };
  const nightK = () => { const p = X.ATM.st.p; return Math.pow(Math.max(0, Math.cos((p - .75) * 6.2832)), .6); };
  const lookout = () => ship.count('lookout') > 0;
  const weapons = () => { const its = ship.SH.items; return { can: its.filter(i => i.t === 'cannon'), harp: its.filter(i => i.t === 'harpoon') }; };
  const shipExt = () => { const H = ship.H(), SH = ship.SH; return { hw: SH.W / 2 + .25, f: SH.L / 2 + H.bow + .2, b: SH.L / 2 + H.stern + .2 }; };

  // —— HUD 판 ——
  const st = document.createElement('style'); st.textContent = `
#pir{position:fixed;left:50%;top:calc(env(safe-area-inset-top) + 74px);transform:translateX(-50%);min-width:220px;max-width:340px;padding:8px 12px 9px;border-radius:12px;background:linear-gradient(180deg,rgba(28,8,10,.86),rgba(14,6,10,.86));border:1.5px solid rgba(255,110,90,.55);box-shadow:0 4px 18px rgba(0,0,0,.45),inset 0 0 14px rgba(255,60,40,.12);color:#ffe2c8;font:13px "Do Hyeon",system-ui,sans-serif;text-align:center;display:none;pointer-events:none;z-index:6}
#pir.on{display:block}#pir .nm{font-size:16px;color:#ffb8a0;letter-spacing:.02em}#pir .nm:before{content:'';display:inline-block;width:8px;height:8px;border-radius:50%;background:#ff4a3a;box-shadow:0 0 6px #ff4a3a;margin-right:6px;vertical-align:2px}
#pir .sta{display:block;font-size:12px;opacity:.85;margin:1px 0 5px}#pir .hp{display:block;height:7px;border-radius:4px;background:rgba(255,255,255,.12);overflow:hidden}#pir .hp u{display:block;height:100%;background:linear-gradient(90deg,#ff5a3a,#ffb060);transition:width .3s}
#pir .tl{margin-top:7px;display:none}#pir.toll .tl{display:block}#pir button{pointer-events:auto;font:14px "Do Hyeon",system-ui,sans-serif;padding:6px 12px;border-radius:9px;border:1.5px solid #ffd8a0;background:rgba(255,190,110,.88);color:#2a1408}#pir button[disabled]{opacity:.45}
#pir small{display:block;font-size:11px;opacity:.72;margin-top:4px;line-height:1.3}
body.sailing #netbtn.fire{opacity:1}#netbtn.fire.ready{background:rgba(255,96,64,.9);border-color:#ffd0b0;color:#fff4e8;box-shadow:0 0 0 6px rgba(255,90,60,.22)}
body.intro #pir,body.build #pir,body.mapbig #pir{display:none!important}
@media (orientation:landscape) and (max-height:560px){#pir{top:calc(env(safe-area-inset-top) + 58px);padding:5px 10px 6px;min-width:200px}#pir .nm{font-size:14px}#pir .sta{margin-bottom:3px}}`;
  document.head.appendChild(st);
  const hud = document.createElement('div'); hud.id = 'pir'; hud.innerHTML = '<b class="nm"></b><span class="sta"></span><i class="hp"><u></u></i><div class="tl"><button></button><small></small></div>'; document.body.appendChild(hud);
  const hNm = hud.querySelector('.nm'), hSt = hud.querySelector('.sta'), hHp = hud.querySelector('.hp u'), hBt = hud.querySelector('button'), hSm = hud.querySelector('small');
  const has = o => Object.entries(o).every(([k, v]) => (INV[k] || 0) >= v), txt = o => Object.entries(o).map(([k, v]) => (INAME[k] || k) + ' ' + v).join(' · ');
  const tollOf = P => FAC[P.fk].toll.find(has) || FAC[P.fk].toll[0];
  hBt.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); const P = active(); if (!P || !canToll(P)) return; const o = tollOf(P); if (!has(o)) { toast('가진 것이 모자라요'); return; }
    for (const [k, v] of Object.entries(o)) INV[k] -= v; X.renderBag(); P.st = 'leave'; P.paid = true; SV.paid++; save(); sfx.ding(); toast(ga(FAC[P.fk].name) + ' 통행료를 받고 뱃머리를 돌려요 · ' + txt(o)); });
  const canToll = P => P && !P.shot && (P.st === 'approach' || P.st === 'fight') && !P.board;

  // —— 등장 ——
  function getModel(fk) { const wantReal = GLB_OF[fk] && glbNow(GLB_OF[fk].name); let M = models[fk].find(m => !m.inUse && (m.real || !wantReal)); if (!M) { M = buildModel(ship, fk); models[fk].push(M); } M.inUse = true; M.root.visible = true; M.crew.forEach(c => c.visible = true); M.fires.forEach(f => f.visible = false); M.sails.forEach(m => m.material.color.copy(m.userData.c0)); scene.add(M.root); return M; }
  function spawn(fk, ang, dist, t) {
    const D = dist ?? (lookout() ? 300 : 230); let x = 0, z = 0, ok = false;
    for (let k = 0; k < 14 && !ok; k++) { const a = (ang ?? (Math.hypot(S.vx, S.vz) > 1 ? S.hd : Math.random() * 6.283)) + (k ? (Math.random() - .5) * 3 : 0); x = S.x + Math.sin(a) * D; z = S.z + Math.cos(a) * D;
      ok = X.groundAt(x, z).h < -3 && Math.hypot(x - X.WRLD.C.x, z - X.WRLD.C.z) < X.WRLD.RW - 40 && X.zoneIdx(x, z) !== 7; }
    if (!ok) return null;
    const F = FAC[fk], M = getModel(fk), P = { fk, F, M, x, z, hd: Math.atan2(S.x - x, S.z - z), v: F.spd * .6, hp: F.hp, st: 'approach', t0: t, reload: t + 3, wp: 0, wr: 0, kick: 0, list: 0, sinkY: 0, side: 0, rad: (M.zb - M.zs) * M.sc / 2, hailed: false, shot: false, board: false, pin: 0, wakeT: 0 };
    ships.push(P); SV.met++; save();
    toast((lookout() ? '망루에서 검은 돛을 봤어요 · ' : '수평선에 검은 돛이 보여요 · ') + F.boat); sfx.burst(.8, 300, 120, .5);
    return P; }
  const active = () => ships.find(s => s.st !== 'sink' && s.st !== 'gone');

  // —— 포탄 ——
  function shoot(from, tx, ty, tz, tvx, tvz, speed, err, t, own, dmg) {
    let d = Math.hypot(tx - from.x, tz - from.z), tf = d / speed; const px = tx + tvx * tf, pz = tz + tvz * tf; d = Math.hypot(px - from.x, pz - from.z); tf = Math.max(.25, d / speed);
    const ea = Math.random() * 6.283, er = err * Math.sqrt(-2 * Math.log(Math.random() + 1e-6)) * .7, ex = px + Math.cos(ea) * er, ez = pz + Math.sin(ea) * er;
    const m = ballPool.find(b => !b.visible); if (!m) return; m.visible = true; m.position.copy(from);
    balls.push({ m, vx: (ex - from.x) / tf, vz: (ez - from.z) / tf, vy: (ty - from.y + .5 * G * tf * tf) / tf, own, dmg, trail: 0 }); }
  function muzzle(p, dirx, dirz, t, k = 1) { flash(p.x + dirx * .4, p.y, p.z + dirz * .4, t, k);
    for (let j = 0; j < 18; j++) { const f = Math.random(); SMK.add(p.x + dirx * .5, p.y, p.z + dirz * .5, dirx * (2 + f * 9) + (Math.random() - .5) * 2.4, (Math.random() - .15) * 1.6, dirz * (2 + f * 9) + (Math.random() - .5) * 2.4, t + j * .008, 6 + Math.random() * 4, 1.2 + Math.random() * 1.8, .95 + Math.random() * .2); }
    for (let j = 0; j < 6; j++) EMB.add(p.x, p.y, p.z, dirx * 6 + (Math.random() - .5) * 3, Math.random() * 2, dirz * 6 + (Math.random() - .5) * 3, t, .35, .25, 1); }
  function waterHit(x, z, t, k = 1) { const y = SEA.heightAt(x, z, t); if (SEA.splash) SEA.splash(x, z, .09 * k, .6);
    for (let j = 0; j < 16; j++) { const a = Math.random() * 6.283, r = Math.random() * .5; WAT.add(x + Math.cos(a) * r, y, z + Math.sin(a) * r, Math.cos(a) * (.6 + Math.random()) * k, (5 + Math.random() * 5) * k, Math.sin(a) * (.6 + Math.random()) * k, t + j * .012, 1.3 + Math.random() * .5, .5 + Math.random() * .5); }
    X.spray.burst(x, z, t, 1.2 * k); }
  function woodHit(x, y, z, t) { for (let j = 0; j < 14; j++) { const a = Math.random() * 6.283; SPL.add(x, y, z, Math.cos(a) * (2 + Math.random() * 4), 2 + Math.random() * 5, Math.sin(a) * (2 + Math.random() * 4), t, 1.4, .06 + Math.random() * .07, .7 + Math.random() * .7); }
    for (let j = 0; j < 7; j++) SMK.add(x, y, z, (Math.random() - .5) * 3, Math.random() * 2, (Math.random() - .5) * 3, t, 3, 1 + Math.random(), .55); flash(x, y, z, t, .6); }
  function stepBalls(t, dt) {
    for (let i = balls.length - 1; i >= 0; i--) { const B = balls[i], p = B.m.position; B.vy -= G * dt; p.x += B.vx * dt; p.y += B.vy * dt; p.z += B.vz * dt;
      if ((B.trail -= dt) < 0) { B.trail = .045; SMK.add(p.x, p.y, p.z, 0, .2, 0, t, 1.1, .3, 1.05); }
      let done = false;
      if (B.own) { for (const P of ships) { if (P.st === 'sink' || P.st === 'gone') continue; const dx = p.x - P.x, dz = p.z - P.z, c = Math.cos(P.hd), s = Math.sin(P.hd), lx = dx * c - dz * s, lz = dx * s + dz * c;
          if (Math.abs(lx) < P.M.hw * 1.05 && lz < P.M.zb * P.M.sc && lz > P.M.zs * P.M.sc && p.y < P.y + (P.M.dY + .9) * P.M.sc && p.y > P.y - 1) { done = true; hitPirate(P, B.dmg, p, t); break; } } }
      else { const dx = p.x - S.x, dz = p.z - S.z, c = Math.cos(S.hd), s = Math.sin(S.hd), lx = dx * c - dz * s, lz = dx * s + dz * c, E = shipExt();
        if (Math.abs(lx) < E.hw && lz < E.f && lz > -E.b && p.y < raft.position.y + 1.7 + ship.deckY() && p.y > raft.position.y - .6) { done = true; hitPlayer(B.dmg, p, t); } }
      if (!done && p.y < SEA.heightAt(p.x, p.z, t)) { done = true; waterHit(p.x, p.z, t); sfx.burst(.4, 1600, 300, clamp(30 / Math.hypot(p.x - S.x, p.z - S.z), .08, .6)); }
      if (!done && p.y < -20) done = true;
      if (done) { B.m.visible = false; balls.splice(i, 1); } } }
  function hitPlayer(dmg, p, t) {
    const sh = Math.min(.5, ship.count('shield') * .1), ar = ship.SH.armor ? .7 : 1, d = dmg * (1 - sh) * ar * (.8 + Math.random() * .4);
    ship.SH.hp = Math.max(0, ship.SH.hp - d); ship.save(); woodHit(p.x, p.y, p.z, t); crunch(4); shake = Math.max(shake, .35);
    if (X.aboard()) ST.hp = Math.max(1, ST.hp - 2);
    if (t - (hitPlayer.tt || 0) > 3) { hitPlayer.tt = t; toast(ship.SH.hp < 25 ? '포탄이 선체를 뚫었어요 · 선체 ' + Math.round(ship.SH.hp) + '%' : '포탄에 맞았어요 · 선체 -' + Math.round(d) + (sh ? ' (방패벽이 막았어요)' : '')); } }
  function hitPirate(P, dmg, p, t) {
    P.hp -= dmg * (.85 + Math.random() * .3); P.shot = true; woodHit(p.x, p.y, p.z, t); crunch(Math.hypot(p.x - S.x, p.z - S.z)); P.kick += (Math.random() - .5) * .05;
    if (P.hp <= 0) sinkStart(P, t);
    else if (P.hp < P.F.hp * .25 && P.st === 'fight' && !P.board) { P.st = 'flee'; toast(ga(P.F.boat) + ' 꽁무니를 빼요'); } }

  // —— 플레이어의 포격 ——
  function playerFire(t) {
    const P = active(); if (!P) return; const W2 = weapons(), d = Math.hypot(P.x - S.x, P.z - S.z), py = P.y + (P.M.dY + .35) * P.M.sc, pvx = Math.sin(P.hd) * P.v, pvz = Math.cos(P.hd) * P.v;
    let any = false; raft.updateMatrixWorld();
    if (W2.can.length && t >= plReload && d < 95) { any = true; plReload = t + 4.2;
      W2.can.forEach((it, k) => setTimeout(() => { const mp = it.g.localToWorld(new THREE.Vector3(0, .32, .45)), dx = P.x - mp.x, dz = P.z - mp.z, l = Math.hypot(dx, dz) || 1;
        muzzle(mp, dx / l, dz / l, X.clock(), .8); boom(3, 1.1); shake = Math.max(shake, .22);
        const err = (1.2 + d * .04) * (lookout() ? .75 : 1) + Math.hypot(S.vx, S.vz) * .08;
        shoot(mp, P.x, py, P.z, pvx, pvz, 40, err, X.clock(), true, 11); }, k * 130)); }
    if (W2.harp.length && t >= hpReload && d < 42) { any = true; hpReload = t + 6; const it = W2.harp[0], mp = it.g.localToWorld(new THREE.Vector3(0, .6, .5));
      harp = { x: mp.x, y: mp.y, z: mp.z, P, t0: t, tf: d / 34, it, hit: Math.random() < clamp(1.1 - d / 50, .3, .95), from: mp.clone() }; spear.visible = true; sfx.whoosh(); }
    if (any) { P.shot = true; if (P.st === 'approach') P.st = 'fight'; } }
  function stepHarpoon(t, dt) {
    if (!harp) { harpLine.visible = false; return; } const H = harp, P = H.P, u = (t - H.t0) / H.tf, pa = harpLine.geometry.attributes.position;
    const from = H.it.g.localToWorld(new THREE.Vector3(0, .6, .5)), to = new THREE.Vector3();
    if (u < 1) { const tx = P.x + (H.hit ? 0 : 6), tz = P.z + (H.hit ? 0 : 4), ty = P.y + P.M.dY * P.M.sc + .6; to.set(H.from.x + (tx - H.from.x) * u, H.from.y + (ty - H.from.y) * u + Math.sin(Math.PI * u) * 2, H.from.z + (tz - H.from.z) * u);
      spear.position.copy(to); spear.lookAt(tx, ty, tz); }
    else if (!H.done) { H.done = true; if (H.hit && P.st !== 'sink') { P.pin = t + 6; hitPirate(P, 7, spear.position, t); toast('작살이 꽂혔어요 · 해적선이 끌려와요'); } else { waterHit(spear.position.x, spear.position.z, t, .6); spear.visible = false; } }
    if (u >= 1) { if (!H.hit || P.st === 'sink' || t > P.pin) { spear.visible = false; harp = null; harpLine.visible = false; return; } spear.position.set(P.x, P.y + P.M.dY * P.M.sc + .6, P.z); to.copy(spear.position);
      const dx = S.x - P.x, dz = S.z - P.z, d = Math.hypot(dx, dz); if (d > 10) { P.x += dx / d * dt * 2.2; P.z += dz / d * dt * 2.2; } }   // 줄을 감아 끌어당긴다
    for (let i = 0; i < 16; i++) { const k = i / 15; pa.setXYZ(i, from.x + (to.x - from.x) * k, from.y + (to.y - from.y) * k - Math.sin(Math.PI * k) * (u < 1 ? .2 : .6), from.z + (to.z - from.z) * k); } pa.needsUpdate = true; harpLine.visible = true; }

  // —— 승선 약탈 ——
  function board(P, t) {
    P.board = false; P.st = 'leave'; P.robbed = true;
    X.fadeDo(() => { const got = []; for (const k of STEAL) { const n = INV[k] || 0; if (n <= 0) continue; const take = Math.min(n, Math.ceil(n * P.F.steal)); INV[k] -= take; got.push((INAME[k] || k) + ' ' + take); }
      if (!got.length) { ship.SH.hp = Math.max(0, ship.SH.hp - 10); ship.save(); }
      SV.robbed++; save(); X.renderBag(); ST.hp = Math.max(1, ST.hp - 15); shake = .6;
      setTimeout(() => toast(got.length ? ga(P.F.name) + ' 배에 올라 짐을 털어 갔어요 · ' + got.slice(0, 5).join(' · ') : '털 것이 없자 해적들이 돛줄을 끊고 갔어요 · 선체 -10'), 750); }, null);
    sfx.burst(1, 400, 150, 1); }

  // —— 침몰과 노획물 ——
  function sinkStart(P, t) { if (P.st === 'sink') return; P.st = 'sink'; P.t0 = t; P.hp = 0; P.lootDone = false; SV.sunk[P.fk] = (SV.sunk[P.fk] || 0) + 1; save();
    toast((SV.sunk[P.fk] === 1 ? '처음으로 ' : '') + ga(P.F.boat) + ' 불길에 휩싸여 가라앉아요 · 노획물이 떠올라요'); boom(Math.hypot(P.x - S.x, P.z - S.z), 1.4); sfx.ding(); }
  const lootProto = { crate: crate(.62), barrel: barrel(.26, .62) };
  function dropLoot(P, t) { const n = P.fk === 'black' ? 5 : P.fk === 'drift' ? 4 : 3;
    for (let k = 0; k < n; k++) { const a = k / n * 6.283 + Math.random(), r = 3 + Math.random() * P.rad * .6, x = P.x + Math.cos(a) * r, z = P.z + Math.sin(a) * r;
      if (X.groundAt(x, z).h > -1.2) continue; const type = k === 0 && P.fk === 'black' ? 'chest' : Math.random() < .5 ? 'crate' : 'barrel';
      const g = new THREE.Group(), m = (type === 'barrel' ? lootProto.barrel : lootProto.crate).clone(); if (type === 'chest') { m.scale.set(1.2, .8, .9); const band = new THREE.Mesh(new THREE.BoxGeometry(.78, .08, .6), IRON); band.position.y = .32; m.add(band); }
      g.add(m); const gl = glow('#ffd070', 1.4, .55); gl.material = gl.material.clone(); gl.position.y = .9; g.add(gl); g.position.set(x, 0, z); scene.add(g);
      loots.push({ g, gl, x, z, type, fk: P.fk, ph: Math.random() * 6, t0: t }); } }
  function collect(L) { const tbl = FAC[L.fk].loot, got = [], add = (k, n) => { if (n <= 0 || INV[k] == null) return; INV[k] += n; got.push((INAME[k] || k) + ' +' + n); };
    for (const [k, [a, b]] of Object.entries(tbl)) add(k, a + Math.floor(Math.random() * (b - a + 1)));
    if (L.type === 'chest') { add('iron', 4); if (INV.starmetal != null && Math.random() < .5) add('starmetal', 1); else add('mineral', 1); }
    toast((L.type === 'chest' ? '흑조단 보물 상자 · ' : '해적 노획물 · ') + got.join(' · ')); sfx.ding(); X.renderBag();
    scene.remove(L.g); }

  // —— 해적선 한 척의 움직임 ——
  function stepShip(P, t, dt, busy) {
    const F = P.F, M = P.M, dx = S.x - P.x, dz = S.z - P.z, d = Math.hypot(dx, dz), brg = Math.atan2(dx, dz); P.d = d;
    if (P.st === 'sink') { const u = t - P.t0; P.v *= Math.exp(-dt * .6); P.list += ((P.lside ||= Math.random() < .5 ? -1 : 1) * .55 - P.list) * dt * .12; P.sinkY = Math.max(0, u - 4) * .55 + u * .05; P.sinkP = Math.min(.25, Math.max(0, u - 6) * .03);
      if (!P.lootDone && u > 2.5) { P.lootDone = true; dropLoot(P, t); }
      if (u < 11) { const bx = P.x + (Math.random() - .5) * M.hw * 1.4, bz = P.z + (Math.random() - .5) * P.rad, by = P.y + M.dY * M.sc;
        if (Math.random() < dt * 30) EMB.add(bx, by, bz, (Math.random() - .5), 2 + Math.random() * 3, (Math.random() - .5), t, 1.6, .45, 1);
        if (Math.random() < dt * 22) SMK.add(bx, by + 1, bz, (Math.random() - .5), 2.5 + Math.random() * 2, (Math.random() - .5), t, 8, 2.8 + Math.random() * 2.4, .2); }
      M.crew.forEach((c, k) => { if (u > 1 + k * .4) c.visible = false; });
      M.fires.forEach((f, k) => { const on = u > k * .35 && u < 12.5; f.visible = on; if (on) { const fl = .75 + .25 * Math.sin(t * 19 + f.userData.ph) + .15 * Math.sin(t * 7.3 + k); f.scale.set(1.3 * fl, 2.1 * fl * Math.min(1, (u - k * .35) * 1.5), 1); f.material.opacity = Math.min(1, (12.5 - u) / 2); } });
      M.sails.forEach(m => { m.material.color.copy(m.userData.c0).multiplyScalar(Math.max(.25, 1 - u * .08)); });
      if (u > 16) { P.st = 'gone'; } }
    else if (!busy) {
      let want = P.hd;
      if (P.st === 'approach' || P.st === 'fight') {
        if (P.board) want = Math.atan2(S.x + S.vx * 1.5 - P.x, S.z + S.vz * 1.5 - P.z);
        else if (d > 75) { const tl = Math.min(18, d / F.spd) * .6; want = Math.atan2(S.x + S.vx * tl - P.x, S.z + S.vz * tl - P.z); P.side = 0; }
        else { if (!P.side) P.side = angD(brg + Math.PI / 2, P.hd) < angD(brg - Math.PI / 2, P.hd) ? 1 : -1; const lx = dx * Math.cos(P.hd) - dz * Math.sin(P.hd);
          want = brg - P.side * Math.PI / 2 + P.side * clamp((d - F.orbit) * .03, -.7, .7); void lx; }
      } else want = brg + Math.PI;
      for (const off of [0, .4, -.4, .85, -.85, 1.4, -1.4, 2.2, -2.2]) { const a = want + off, ok = X.groundAt(P.x + Math.sin(a) * 26, P.z + Math.cos(a) * 26).h < -2.4 && X.groundAt(P.x + Math.sin(a) * 12, P.z + Math.cos(a) * 12).h < -2.4; if (ok) { want = a; break; } }
      const tr = F.turn * (P.pin > t ? .3 : 1), da = angD(want, P.hd); P.hd += clamp(da, -tr * dt, tr * dt);
      const wa = X.windAngle(t), wk = .78 + .22 * Math.cos(P.hd - wa), hk = .55 + .45 * clamp(P.hp / F.hp, 0, 1);
      let vt = F.spd * wk * hk * (P.st === 'flee' ? 1.06 : 1) * (P.pin > t ? .15 : 1) * (Math.abs(da) > 1.2 ? .7 : 1);
      if (P.st === 'fight' && d < 80 && !P.board) vt *= .72;   // 현측을 대고 돌 땐 돛을 줄인다
      P.v += (vt - P.v) * Math.min(1, dt * .35);
      const nx = P.x + Math.sin(P.hd) * P.v * dt, nz = P.z + Math.cos(P.hd) * P.v * dt; if (X.groundAt(nx, nz).h < -1.8) { P.x = nx; P.z = nz; } else P.v *= .3;
      if (!P.board && d < P.rad + 4) { const k = (P.rad + 4 - d) / d; P.x -= dx * k * .5; P.z -= dz * k * .5; }
      // 상태 바꾸기
      if (P.st === 'approach' && d < 170 && !P.hailed) { P.hailed = true; toast(ga(F.name) + ' 검은 깃발을 올렸어요 · 통행료를 내면 보내 줘요'); sfx.burst(1.2, 300, 200, .5); }
      if (P.st === 'approach' && d < 90) P.st = 'fight';
      if ((P.st === 'approach' || P.st === 'fight') && d > (lookout() ? 360 : 320)) { P.st = 'leave'; P.escaped = true; toast('해적선을 따돌렸어요'); }
      if (P.st === 'fight') { const W2 = weapons(); P.board = (!W2.can.length && !W2.harp.length) || ship.SH.hp < 18;
        if (P.board && d < P.rad * .55 + 4.5) board(P, t);
        // 현측 포격
        const c = Math.cos(P.hd), s = Math.sin(P.hd), lx = dx * c - dz * s, lz = dx * s + dz * c;
        if (!P.board && t > P.reload && d < 85 && Math.abs(lz) < Math.abs(lx) * .75) { P.reload = t + F.reload * (.85 + Math.random() * .3); const sd = Math.sign(lx), gs = M.guns.filter(g => g.sd === sd);
          gs.forEach((g, k) => setTimeout(() => { if (P.st === 'sink' || P.st === 'gone') return; const T2 = X.clock(); M.root.updateMatrixWorld(); const mp = M.hullG.localToWorld(new THREE.Vector3(g.x, g.y, g.z)), dir = { x: c * sd, z: -s * sd };
            muzzle(mp, dir.x, dir.z, T2, 1); boom(Math.hypot(mp.x - S.x, mp.z - S.z)); g.recoil = T2; P.kick -= sd * .025;
            const err = 1.6 + d * .05 + Math.hypot(S.vx, S.vz) * .28; shoot(mp, S.x, raft.position.y + ship.deckY() + .5, S.z, S.vx, S.vz, 36, err, T2, false, F.dmg); }, k * 190 + Math.random() * 90)); } }
      if ((P.st === 'leave' || P.st === 'flee') && d > 360) P.st = 'gone';
    }
    if (d > 700) P.st = 'gone';   // 빛길·소용돌이로 멀리 가 버렸을 때
    // 너울을 타는 선체
    const fX = Math.sin(P.hd), fZ = Math.cos(P.hd), Lh = P.rad * .75, B = M.hw * .9, hC = SEA.heightAt(P.x, P.z, t), hF = SEA.heightAt(P.x + fX * Lh, P.z + fZ * Lh, t), hB = SEA.heightAt(P.x - fX * Lh, P.z - fZ * Lh, t), hR = SEA.heightAt(P.x + fZ * B, P.z - fX * B, t), hL = SEA.heightAt(P.x - fZ * B, P.z + fX * B, t);
    P.wp += (-Math.atan2(hF - hB, Lh * 2) - P.wp) * Math.min(1, dt * 3); P.wr += (Math.atan2(hR - hL, B * 2) - P.wr) * Math.min(1, dt * 3); P.kick *= Math.exp(-dt * 1.5);
    const heel = P.st === 'sink' ? 0 : -Math.sin(X.windAngle(t) - P.hd) * .05 * clamp(P.v / 6, 0, 1);
    P.y = (hC * 2 + hF + hB + hR + hL) / 6 - .04 - P.sinkY;
    M.root.position.set(P.x, P.y, P.z); M.root.rotation.set(P.wp + (P.sinkP || 0), P.hd, P.wr + heel + P.kick + P.list);
    // 깃발 펄럭임 · 포 반동 · 선원 · 물결
    const fp = M.flag.geometry.attributes.position, b0 = M.flag.userData.base, wa2 = X.windAngle(t) - P.hd;
    M.flag.rotation.y = Math.atan2(Math.sin(wa2), Math.cos(wa2)) - Math.PI / 2;
    for (let i = 0; i < fp.count; i++) { const x = b0[i * 3], k = x / 1.3; fp.setZ(i, Math.sin(x * 4.5 - t * 9 + b0[i * 3 + 1] * 1.5) * .12 * k + Math.sin(x * 2 - t * 5) * .05 * k); } fp.needsUpdate = true; M.flag.geometry.computeVertexNormals();
    for (const g of M.guns) { const r = g.recoil ? clamp((t - g.recoil) / .9, 0, 1) : 1, off = r < .15 ? -r / .15 * .22 : -.22 * (1 - (r - .15) / .85); g.brl.position.x = g.sd * off; }
    M.crew.forEach((c, k) => { const u = c.userData; c.rotation.z = Math.sin(t * 1.3 + u.ph) * .05; u.armR.rotation.x = P.st === 'fight' ? -1.2 + Math.sin(t * 3 + u.ph) * .6 : Math.sin(t * .9 + u.ph) * .15; u.armL.rotation.x = Math.sin(t * .8 + u.ph + 1) * .15; });
    if (P.v > 1.2 && t > P.wakeT && P.st !== 'sink') { P.wakeT = t + .14; const w = X.wake; for (const sd of [-1, 1]) { const i = w.i++ % w.x.length; w.x[i] = P.x - fX * P.rad * .9 + fZ * sd * M.hw * .6; w.z[i] = P.z - fZ * P.rad * .9 - fX * sd * M.hw * .6; w.b[i] = t; }
      if (P.v > 5 && Math.random() < .25) X.spray.burst(P.x + fX * P.rad, P.z + fZ * P.rad, t, .6); }
  }

  // —— 매 프레임 ——
  function tick(t, dt) {
    const busy = X.busy(), started = X.started(), zi = X.zoneIdx(S.x, S.z);
    // 등장 판정: 해역 위험도 × (1 - 등대 빛) × 밤
    if (started && !busy && t > nextChk) { nextChk = t + 4;
      if (!active() && t > coolT && X.aboard() && ZONE_FAC[zi] && ship.masts.length && !window.__noPirates) { const p = RISK[zi] * (1 - X.lightAt(S.x, S.z)) * (1 + .6 * nightK()) / 110 * 4;
        if (Math.random() < p) { const P = spawn(ZONE_FAC[zi], undefined, undefined, t); if (P) coolT = t + 60; } } }
    for (const P of ships) stepShip(P, t, dt, busy || !started);
    for (let i = ships.length - 1; i >= 0; i--) if (ships[i].st === 'gone') { const P = ships[i]; P.M.inUse = false; P.M.root.visible = false; scene.remove(P.M.root); ships.splice(i, 1); coolT = Math.max(coolT, t + (P.escaped || P.paid ? 45 : 70)); }
    stepBalls(t, dt); stepHarpoon(t, dt);
    for (let i = loots.length - 1; i >= 0; i--) { const L = loots[i], u = t - L.t0, y = SEA.heightAt(L.x, L.z, t) - (u > 220 ? (u - 220) * .1 : 0); L.g.position.set(L.x, y - .12, L.z); L.g.rotation.set(Math.sin(t * 1.1 + L.ph) * .15, L.ph + t * .05, Math.cos(t * .9 + L.ph) * .15);
      L.gl.material.opacity = .45 + .35 * Math.sin(t * 3 + L.ph);
      const E = shipExt(), hp2 = X.heroPos(), near = (Math.hypot(L.x - S.x, L.z - S.z) < Math.max(E.f, E.hw) + 2.2 && X.aboard()) || Math.hypot(L.x - hp2.x, L.z - hp2.z) < 1.8;
      if (near && started) { collect(L); loots.splice(i, 1); } else if (u > 240) { scene.remove(L.g); loots.splice(i, 1); } }
    for (const A of pools) A.p.userData.update(t);
    for (const f of flashes) { if (!f.s.visible) continue; const u = (t - f.t0) / .22; if (u > 1) { f.s.visible = false; continue; } const s = (2.2 + u * 2.5) * f.k; f.s.scale.set(s, s, 1); f.s.material.opacity = 1 - u; }
    flashL.intensity *= Math.exp(-dt * 16);
    // 공유 빛: 가장 가까운 해적선의 고물 등불 · 불타는 배
    const nk = nightK(), A2 = active() || ships[0];
    if (A2) { A2.M.root.updateMatrixWorld(); lantL.position.copy(A2.M.hullG.localToWorld(A2.M.lightPos.clone())); lantL.intensity = (1.5 + nk * 7) * (A2.st === 'sink' ? 0 : 1) * (.9 + .1 * Math.sin(t * 13)); A2.M.lant.material.opacity = .08 + nk * .9; A2.M.torches.forEach(s => { s.visible = nk > .2 && A2.st !== 'sink'; s.material.opacity = nk * (.75 + .25 * Math.sin(t * 17 + s.id)); }); } else lantL.intensity = 0;
    const SK2 = ships.find(s => s.st === 'sink'); if (SK2 && t - SK2.t0 < 12) { fireL.position.set(SK2.x, SK2.y + SK2.M.dY * SK2.M.sc + 2, SK2.z); fireL.intensity = (18 + Math.sin(t * 23) * 4 + Math.sin(t * 7) * 3) * clamp(1 - (t - SK2.t0 - 8) / 4, 0, 1); } else fireL.intensity = 0;
    // 흔들림
    if (shake > .002) { camera.position.x += (Math.random() - .5) * shake; camera.position.y += (Math.random() - .5) * shake * .6; camera.position.z += (Math.random() - .5) * shake; shake *= Math.exp(-dt * 6); }
    hudTick(t, dt);
  }
  let hudT = 0;
  function hudTick(t, dt) { if ((hudT -= dt) > 0) return; hudT = .15; const P = active(); if (!P || P.d > 340) { hud.classList.remove('on'); return; }
    hud.classList.add('on'); hNm.textContent = P.F.boat; hHp.style.width = Math.max(0, P.hp / P.F.hp * 100) + '%';
    const W2 = weapons(), arm = W2.can.length || W2.harp.length;
    hSt.textContent = P.st === 'flee' ? '달아나요 · ' + Math.round(P.d) + 'm' : P.st === 'leave' ? (P.paid ? '통행료를 받고 물러가요' : '물러가요') : P.board ? '배를 붙여 올라타려 해요! · ' + Math.round(P.d) + 'm' : P.st === 'fight' ? '포문을 열었어요 · ' + Math.round(P.d) + 'm' : '다가와요 · ' + Math.round(P.d) + 'm';
    const tl = canToll(P); hud.classList.toggle('toll', tl);
    if (tl) { const o = tollOf(P), ok = has(o); hBt.textContent = '통행료 주기 · ' + txt(o); hBt.disabled = !ok; hSm.textContent = (ok ? '' : '통행료가 모자라요 · ') + (arm ? '싸우려면 포격 · ' : '대포나 작살이 없으면 올라타서 털어 가요 · ') + '바람을 등지면 따돌릴 수 있어요'; } }

  // —— 행동 버튼 ——
  function act(t) { const P = active(); if (!P || P.d > 110 || P.st === 'leave') return null; if (!X.aboard() || X.busy()) return null; const W2 = weapons(); if (!W2.can.length && !W2.harp.length) return null;
    const d = P.d, cr = W2.can.length && d < 95, hr = W2.harp.length && d < 42, rdC = cr && t >= plReload, rdH = hr && t >= hpReload;
    if (!cr && !hr) return { label: W2.can.length ? '포격' : '작살', sub: '너무 멀어요 · ' + Math.round(d) + 'm', ready: false, run: null, fire: true };
    const sub = cr ? (rdC ? '대포 ' + W2.can.length + '문 · ' + Math.round(d) + 'm' : '장전 중 ' + Math.ceil(plReload - t) + '초') + (hr ? ' · 작살' + (rdH ? '' : ' 장전') : '') : rdH ? '작살대 · ' + Math.round(d) + 'm' : '작살 장전 중';
    return { label: cr ? '포격' : '작살', sub, ready: rdC || rdH, run: () => playerFire(X.clock()), fire: true }; }

  // —— 지도 · 가방 기록 ——
  function drawMap(g, MX, MY, mpp, big, t) {
    for (const P of ships) { if (P.st === 'gone' || P.d > (lookout() ? 600 : 420)) continue; const x = MX(P.x), y = MY(P.z), s = big ? 7 : 4.5;
      g.save(); g.translate(x, y); g.rotate(-P.hd + Math.PI); g.fillStyle = P.st === 'sink' ? '#888' : P.F.col; g.strokeStyle = '#1a0806'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(0, -s * 1.3); g.lineTo(s * .8, s); g.lineTo(-s * .8, s); g.closePath(); g.fill(); g.stroke(); g.restore();
      if (P.st !== 'sink') { g.strokeStyle = `rgba(255,80,60,${.6 - (t * 1.2 % 1) * .6})`; g.lineWidth = 1.5; g.beginPath(); g.arc(x, y, s + (t * 1.2 % 1) * s * 2, 0, 6.3); g.stroke(); } }
    g.fillStyle = '#ffd070'; for (const L of loots) { g.beginPath(); g.arc(MX(L.x), MY(L.z), big ? 3 : 2, 0, 6.3); g.fill(); } }
  function renderLog() { const sh = document.querySelector('#bag .sheet'); if (!sh) return; let el = document.getElementById('pirlog'); const tot = SV.sunk.gok + SV.sunk.drift + SV.sunk.black;
    if (!SV.met) { if (el) el.remove(); return; } if (!el) { el = document.createElement('div'); el.id = 'pirlog'; el.style.cssText = 'margin:10px 0 4px;padding:8px 10px;border-radius:10px;background:rgba(40,10,12,.5);border:1px solid rgba(255,120,90,.35);font-size:13px;line-height:1.5'; const inv = document.getElementById('inv'); inv.parentNode.insertBefore(el, inv.nextSibling); }
    el.innerHTML = `<b style="color:#ffb8a0">해적 기록</b><br>만난 해적선 ${SV.met}척 · 가라앉힌 배 ${tot}척 (곳간단 ${SV.sunk.gok} · 떠돌이 ${SV.sunk.drift} · 흑조단 ${SV.sunk.black})<br>낸 통행료 ${SV.paid}번 · 털린 일 ${SV.robbed}번`; }

  window.__PIR = { INV, spawn: (fk = 'black', ang, dist) => spawn(fk, ang, dist, X.clock()), ships, balls, loots, SV, sink: () => { const P = active(); if (P) sinkStart(P, X.clock()); }, fire: () => playerFire(X.clock()) };
  return { tick, act, drawMap, renderLog };
}
