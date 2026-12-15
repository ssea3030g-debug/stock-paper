// 후프(주인공): 3D 캐릭터. 부드러운 곡면 부품(선반 회전체·캡슐·구)에 고해상 도트 질감, 관절은 피벗 그룹.
// 밀짚모자, 빨간 스카프(유일한 채도 높은 색), 소매 걷은 리넨 셔츠, 남색 반바지, 가죽 허리띠, 맨다리.
// 이전과 같은 사용법: root(발 위치), mesh(몸 전체), frame(포즈 이름), hand(던지는 손 월드 위치)
// 3D라서 방향은 update(dt, heading, t)로 정한다. walk(0..1)를 주면 걷는 동작. 가만히 서 있으면 숨 쉬고 주위를 둘러본다.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { PX, ramp, hex, h2, fbm, texOf, blob } from './px.js';

export const SPX = 1 / 30;
const C = {
  hat: ramp(['#5a4220', '#8c6a34', '#b8924c', '#d8b86c', '#ecd590'], .3), band: '#3a2a16',
  scarf: '#c8282a', scarfD: '#8a1820', shirt: ramp(['#8a8274', '#aea596', '#cbc2b0', '#e2dac8', '#f3eddf'], 1),
  shorts: '#3a4a80', skin: '#dea27c', skinD: '#b87a56', hair: '#3a2418', shoe: '#4a3222', ink: '#1a1016', belt: '#5a3a22',
};
const SK = ramp(['#9a5e40', '#b87a56', '#cf9068', '#dea27c', '#ebb48e', '#f4c6a2'], .35);
const HR = ramp(['#1e120c', '#2e1c12', '#3a2418', '#4e3222', '#6a4630'], .3);
// 가장자리에 은은한 보조광(림)을 더해 어두운 하늘·바다 앞에서도 실루엣이 살아나게 한다
const rim = m => { m.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += vec3(.55, .42, .6) * .26 * pow(1. - clamp(dot(normalize(vNormal), normalize(vViewPosition)), 0., 1.), 3.);'); }; return m; };
const pxMat = (P, o = {}) => rim(new THREE.MeshStandardMaterial({ map: texOf(P.done ? P.done() : P), roughness: o.rough ?? .8, ...(o.alpha ? { alphaTest: .5 } : {}) }));
const flat = (c, o = {}) => rim(new THREE.MeshStandardMaterial({ color: c, roughness: o.rough ?? .8 }));
// 윤곽선: 뒤집힌 외피를 법선 방향으로 살짝 부풀려 어두운 테두리로 쓴다
const OUTLINE = new THREE.MeshBasicMaterial({ color: '#1a1016', side: THREE.BackSide });
OUTLINE.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position + normalize(normal) * .011;'); };
const ssm = (a, b, x) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); };

function textures() {
  // 셔츠(몸통): 선반 회전체에 감기는 64×48. 가운데(u=.5)가 앞. 리넨 결, 단추 여밈, V 깃 사이로 보이는 목, 가슴 주머니, 옆선, 허리에 넣은 주름
  const sh = new PX(64, 48);
  sh.fill((x, y) => { const a = (x + .5) / 64 - .5, side = Math.abs(Math.abs(a) - .25) < .012;
    let v = .64 + (fbm(x * .2, y * .2, 7, 3) - .5) * .08 + ((x + y) % 2 ? .015 : -.015) - (y / 48) * .0;
    v -= ssm(30, 47, y) * .16 * (.6 + .4 * Math.sin(x * 1.3 + Math.sin(x * .4) * 2));           // 허리에 넣은 자락의 주름
    v -= Math.max(0, Math.sin(x * .55 + 1)) * .06 * ssm(10, 30, y) * (1 - ssm(34, 46, y));          // 가슴에서 내려오는 결
    if (side) v -= .14;
    v += Math.cos(a * Math.PI * 2) * .06;                                                           // 앞이 밝고 뒤가 어둡게(구워 넣은 명암)
    return C.shirt(v, x, y); });
  // 앞 여밈과 단추
  for (let y = 9; y < 48; y++) { sh.set(32, y, C.shirt(.42, 0, 0)); sh.set(31, y, C.shirt(.78, 0, 0)); }
  for (let y = 13; y < 46; y += 7) { sh.rect(32, y, 2, 2, hex('#7a7060')); sh.set(32, y, hex('#e8e0d0')); }
  // V 깃: 목이 드러나고 깃 가장자리는 밝게
  for (let y = 0; y < 12; y++) { const w = (12 - y) * .85; for (let x = 0; x < 64; x++) { const d = Math.abs(x + .5 - 32); if (d < w - 1.2) sh.set(x, y, SK(.55 - (y < 3 ? .12 : 0) + (d < 1 ? -.08 : 0), x, y)); else if (d < w) sh.set(x, y, C.shirt(.95, x, y)); else if (d < w + 1.2) sh.set(x, y, C.shirt(.5, x, y)); } }
  // 가슴 주머니(왼쪽 가슴 = 앞에서 보아 오른쪽)
  for (let y = 16; y < 24; y++) for (let x = 37; x < 44; x++) { const e = y === 16 || x === 37 || x === 43 || y === 23; sh.set(x, y, C.shirt(e ? .44 : y === 17 ? .5 : .66, x, y)); }
  // 소매(걷은 반소매): 결과 걷은 단의 그림자
  const sl = new PX(24, 16); sl.fill((x, y) => C.shirt(.62 + (fbm(x * .4, y * .4, 9, 2) - .5) * .14 + ((x + y) % 2 ? .02 : -.02) - (y > 11 ? .12 : 0) + Math.cos((x / 24 - .5) * 6.283) * .05 + Math.sin(x * .9) * .03 * (y / 16), x, y));
  const cuffP = new PX(24, 6); cuffP.fill((x, y) => C.shirt(.7 + (y === 0 || y === 5 ? -.18 : y === 2 ? .08 : 0) + ((x * 3 + y) % 5 === 0 ? -.06 : 0), x, y));
  // 얼굴·머리: 구에 감기는 128×64 정방위 지도. u=.25가 정면. 머리카락 선(앞머리 들쭉날쭉, 구레나룻, 뒷머리)은 각도별로 정한다
  const hairline = a => { const s = Math.abs(a); let h = .33 + .05 * Math.sin(a * 13 + 1) * (1 - ssm(.5, 1, s)) + ssm(.6, 1.25, s) * .15 + ssm(1.35, 1.9, s) * .2;
    if (s > .95 && s < 1.35) h += .12 * Math.sin((s - .95) / .4 * Math.PI) * ssm(1.05, 1.2, s); return h; };   // 귀 앞 구레나룻
  const face = (blink) => { const f = new PX(128, 64);
    f.fill((x, y) => { const a = ((x + .5) / 128 - .25) * Math.PI * 2, A = Math.atan2(Math.sin(a), Math.cos(a)), th = (y + .5) / 64, hl = hairline(A);
      if (th < hl) { const st = Math.sin(x * 2.1 + Math.sin(y * .7) * 1.5) * .06 + (fbm(x * .5, y * .15, 3, 2) - .5) * .25; return HR(.45 + st + (th < .1 ? .12 : 0) - ssm(hl - .04, hl, th) * .15, x, y); }
      const fr = Math.cos(A); let v = .52 + fr * .14 - ssm(.7, .95, th) * .14 - ssm(hl, hl + .05, th) * -.0 - (th < hl + .03 ? .1 : 0);   // 앞이 밝고, 턱 아래·머리선 아래가 어둡게
      return SK(v, x, y); });
    const X = a => Math.round(32 + a / (Math.PI * 2) * 128);   // 정면 기준 각도 → 픽셀
    // 눈썹
    for (const s of [-1, 1]) { const cx = X(s * .36); for (let k = -3; k <= 3; k++) f.set(cx + k, 25 - (Math.abs(k) < 2 ? 1 : 0) + (s * k > 2 ? 1 : 0), HR(.25, 0, 0)), f.set(cx + k, 26 - (Math.abs(k) < 2 ? 1 : 0) + (s * k > 2 ? 1 : 0), HR(.4, 0, 0)); }
    // 눈: 흰자, 갈색 홍채, 동공, 빛 반사, 윗눈꺼풀 선
    for (const s of [-1, 1]) { const cx = X(s * .34), cy = 29;
      if (blink) { for (let k = -3; k <= 3; k++) f.set(cx + k, cy + (Math.abs(k) === 3 ? 0 : 1), hex('#4a2a20')); for (let k = -2; k <= 2; k++) f.set(cx + k, cy, SK(.32, 0, 0)); continue; }
      for (let j = -2; j <= 2; j++) for (let k = -3; k <= 3; k++) if (k * k / 12 + j * j / 5 < 1) f.set(cx + k, cy + j, hex('#f2ece6'));
      for (let j = -2; j <= 2; j++) for (let k = -2; k <= 1; k++) if ((k + .5) ** 2 / 3.2 + j * j / 5.5 < 1) f.set(cx + k + s * 0, cy + j, j < 0 ? hex('#5a3420') : hex('#7a4a2a'));
      f.rect(cx - 1, cy - 1, 2, 2, hex('#160c0a')); f.set(cx - 1, cy - 2, hex('#ffffff')); f.set(cx, cy + 1, hex('#a0704a'));
      for (let k = -3; k <= 3; k++) f.set(cx + k, cy - 3 + (Math.abs(k) === 3 ? 1 : 0), hex('#2a160e'));
      f.set(cx + s * 4, cy - 2, hex('#2a160e'));
      for (let k = -2; k <= 2; k++) f.set(cx + k, cy + 3, SK(.36, 0, 0)); }
    // 볼 홍조, 코 밑 그림자, 입, 턱
    for (const s of [-1, 1]) { const cx = X(s * .44); for (let j = 0; j < 3; j++) for (let k = -3; k <= 3; k++) if (h2(cx + k, 35 + j, 4) > .25) f.set(cx + k, 34 + j, hex(j === 1 ? '#e8907a' : '#e49c82')); }
    for (let k = -2; k <= 2; k++) f.set(X(0) + k, 37, SK(.34, 0, 0));
    for (let k = -4; k <= 4; k++) f.set(X(0) + k, 41 + (Math.abs(k) > 3 ? -1 : 0), hex(Math.abs(k) < 3 ? '#8a4a3a' : '#a0604a'));
    for (let k = -3; k <= 3; k++) f.set(X(0) + k, 42, hex('#c47a62')); for (let k = -2; k <= 2; k++) f.set(X(0) + k, 43, SK(.62, 0, 0));
    for (let k = -6; k <= 6; k++) f.set(X(0) + k, 48, SK(.3, 0, 0));
    return f; };
  // 머리숱 껍질: 같은 지도에서 머리카락만 남기고 나머진 투명(앞머리 끝을 들쭉날쭉하게 잘라 부피가 생긴다)
  const shell = new PX(128, 64); shell.fill((x, y) => { const a = ((x + .5) / 128 - .25) * Math.PI * 2, A = Math.atan2(Math.sin(a), Math.cos(a)), th = (y + .5) / 64, hl = hairline(A) - .02 - (Math.abs(A) < .9 ? .03 * (h2(x >> 2, 0, 8) > .5 ? 1 : 0) : 0);
    if (th > hl) return null; const st = Math.sin(x * 1.7 + y * .3 + Math.sin(y * .5) * 2) * .1 + (fbm(x * .4, y * .12, 5, 2) - .5) * .3; return HR(.5 + st + (th < .12 ? .1 : 0) - ssm(hl - .08, hl, th) * .2, x, y); });
  // 밀짚: 엮은 결
  const hat = new PX(64, 16); hat.fill((x, y) => C.hat(.56 + ((x + (y >> 1) * 2) % 4 < 2 ? .08 : -.08) + (y % 2 ? -.06 : .04) + (h2(x, y, 3) - .5) * .12, x, y));
  const scarf = new PX(16, 8); scarf.fill((x, y) => hex(((x + y) % 4 === 0) ? '#a01c20' : (x * 7 + y * 3) % 11 === 0 ? '#e04a40' : C.scarf));
  const belt = new PX(32, 4); belt.fill((x, y) => hex(y === 0 || y === 3 ? '#3a2414' : (x * 5) % 7 === 0 ? '#4a3020' : C.belt)); belt.rect(15, 0, 3, 4, hex('#b89a58')); belt.rect(16, 1, 1, 2, hex('#5a3a22'));
  const shorts = new PX(24, 16); shorts.fill((x, y) => { const v = .5 + (fbm(x * .5, y * .5, 11, 2) - .5) * .25 + (y > 13 ? -.15 : 0) + Math.cos((x / 24 - .5) * 6.283) * .1 + (x % 12 === 0 ? -.12 : 0); return ramp(['#5e5e64', '#7c7c84', '#9c9ca4', '#bcbcc4', '#dcdce4'], .3)(v, x, y); });
  const shoe = new PX(16, 8); shoe.fill((x, y) => hex(y > 5 ? '#1e140e' : (x + y) % 5 === 0 ? '#3a281a' : C.shoe));
  return { shirt: pxMat(sh), sleeve: pxMat(sl), cuff: pxMat(cuffP), face: pxMat(face(false), { rough: .7 }), faceB: pxMat(face(true), { rough: .7 }), hairS: pxMat(shell, { alpha: true, rough: .65 }), hat: pxMat(hat, { rough: .9 }),
    skin: flat(C.skin, { rough: .7 }), skinD: flat(C.skinD), hair: flat(C.hair, { rough: .65 }), shorts: pxMat(shorts), scarf: pxMat(scarf, { rough: .9 }), scarfD: flat(C.scarfD), shoe: pxMat(shoe, { rough: .6 }), band: flat(C.band), belt: pxMat(belt, { rough: .6 }) };
}

const box = (w, h, d, m, x = 0, y = 0, z = 0, r) => { const me = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, r ?? Math.min(w, h, d) * .32), m); me.position.set(x, y, z); me.castShadow = true; return me; };
// 선반 회전체: [반지름, 높이] 목록(아래→위)을 돌려 만든 매끈한 몸통·팔다리. zs로 앞뒤를 눌러 타원 단면을 만든다. u=.5가 앞(+z)
const lathe = (pts, m, zs = 1, segs = 22) => { const g = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), segs, Math.PI, Math.PI * 2); g.scale(1, 1, zs); g.computeVertexNormals();
  { const p = g.attributes.position, uv = g.attributes.uv, y0 = Math.min(...pts.map(q => q[1])), y1 = Math.max(...pts.map(q => q[1])); for (let i = 0; i < p.count; i++) uv.setY(i, (p.getY(i) - y0) / (y1 - y0)); }   // 질감은 높이 비례로
  const me = new THREE.Mesh(g, m); me.castShadow = true; return me; };
const sph = (r, m, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, ws = 16, hs = 12) => { const me = new THREE.Mesh(new THREE.SphereGeometry(r, ws, hs), m); me.position.set(x, y, z); me.scale.set(sx, sy, sz); me.castShadow = true; return me; };

// 한 덩어리로 이어진 긴 소매/바지: 원통 하나를 관절(py)에서 셰이더로 구부린다. 마디·이음선이 없다.
const limbMat = (map, color, u) => { const m = rim(new THREE.MeshStandardMaterial({ map, color, roughness: .85 })), prev = m.onBeforeCompile;
  m.onBeforeCompile = sh => { prev(sh); Object.assign(sh.uniforms, u); sh.vertexShader = BEND_HEAD + sh.vertexShader.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n' + BEND_N).replace('#include <begin_vertex>', '#include <begin_vertex>\n' + BEND_P); }; return m; };
const BEND_HEAD = 'uniform float uBend; uniform float uPy;\n';
const BEND_N = 'float bw_ = smoothstep(uPy + .05, uPy - .05, position.y), ba_ = uBend * bw_, cs_ = cos(ba_), sn_ = sin(ba_); mat3 R_ = mat3(1., 0., 0., 0., cs_, sn_, 0., -sn_, cs_); objectNormal = R_ * objectNormal;';
const BEND_P = 'transformed = vec3(0., uPy, 0.) + R_ * (transformed - vec3(0., uPy, 0.));';
const limb = (r0, r1, y0, y1, py, map, color) => { const u = { uBend: { value: 0 }, uPy: { value: py } }, g = new THREE.CylinderGeometry(r0, r1, y0 - y1, 18, 44); g.translate(0, (y0 + y1) / 2, 0);
  const me = new THREE.Mesh(g, limbMat(map, color, u)); me.castShadow = true; me.userData.u = u; me.visible = false;
  const om = new THREE.MeshBasicMaterial({ color: '#1a1016', side: THREE.BackSide }); om.onBeforeCompile = sh => { Object.assign(sh.uniforms, u); sh.vertexShader = BEND_HEAD + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vec3 objectNormal = normal;\n' + BEND_N + '\n' + BEND_P + '\n transformed += normalize(objectNormal) * .011;'); };
  const ol = new THREE.Mesh(g, om); ol.userData.outline = true; ol.userData.skip = true; me.add(ol); return me; };
const cap = (r, len, m, x = 0, y = 0, z = 0) => { const me = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 6, 14), m); me.position.set(x, y, z); me.castShadow = true; return me; };
// 포즈: 관절 각도(라디안). sR/sL = 어깨 [앞뒤, 옆], eR/eL = 팔꿈치, hR/hL = 엉덩이, kR/kL = 무릎, tw = 상체 비틀기, lean = 앞숙임
const POSES = {
  idle0: {}, idle1: { bob: .012 }, blink: { blink: 1 },
  wind: { sR: [2.4, -.3], eR: -.9, sL: [-.5, .2], tw: .55, lean: -.08, hR: -.15, kR: .2 },
  throw: { sR: [-2.5, -.15], eR: -.15, sL: [.6, .25], tw: -.5, lean: .16, hR: .35, hL: -.25, kL: .3 },
  follow: { sR: [-1.25, -.05], eR: -.1, sL: [.35, .2], tw: -.25, lean: .1 },
  // 표류: 앉아서 노 젓기(팔 동작은 update에서 rowT로 계산). 다리는 앞으로 뻗는다
  row: { sit: 1, hR: 1.45, hL: 1.45, kR: .1, kL: .1, lean: .1 },
  // 항해: 돛대를 한 손(왼손, +x쪽)으로 잡고 다른 손은 줄을 쥔 채 바람을 받아 뒤로 살짝 기댄다
  sail: { sL: [.15, 1.38], eL: -.2, sR: [.95, -.3], eR: -.95, lean: -.1, tw: -.18, hR: .3, hL: -.18, kL: .12 },
};


export function makeCastaway() {
  const FAB = (() => { const p = new PX(16, 16); p.fill((x, y) => C.shirt(.62 + (h2(x, y, 3) - .5) * .12 + ((x + y) % 2 ? .02 : -.02), x, y)); return texOf(p.done()); })();
  const M = textures(), root = new THREE.Group(), body = new THREE.Group(); root.add(body); root.userData.char = 'hero';
  // 다리 (엉덩이 피벗 y=.74): 반바지 통, 무릎 아래 종아리(선반 회전체: 무릎→알배→발목), 발목 피벗에 신발
  const leg = sx => { const hip = new THREE.Group(); hip.position.set(sx * .088, .74, 0); body.add(hip);
    const shortP = lathe([[.0, -.33], [.084, -.33], [.088, -.3], [.092, -.2], [.094, -.08], [.09, .02], [.0, .04]], M.shorts, .98); hip.add(shortP);   // 반바지(무릎 위까지, 끝단이 살짝 벌어짐)
    const knee = new THREE.Group(); knee.position.set(0, -.3, 0); hip.add(knee);
    knee.add(lathe([[.0, -.36], [.04, -.355], [.046, -.3], [.06, -.16], [.066, -.1], [.062, -.03], [.058, .03], [.0, .05]], M.skin, 1.05));            // 종아리
    const ankle = new THREE.Group(); ankle.position.set(0, -.36, 0); knee.add(ankle);
    ankle.add(box(.11, .08, .2, M.shoe, 0, -.035, .035, .035)); ankle.add(box(.115, .025, .215, M.band, 0, -.068, .036, .01));   // 신발 + 밑창
    ankle.add(sph(.05, M.shoe, 0, -.03, .11, 1.1, .7, 1));
    const L = limb(.084, .066, .03, -.62, -.3, FAB, C.shorts); hip.add(L); const lng = [L];
    return { hip, knee, ankle, lng, shortP }; };
  const LR = leg(-1), LL = leg(1);
  // 골반: 반바지 엉덩이
  const pelvis = new THREE.Group(); pelvis.position.set(0, .74, 0); body.add(pelvis);
  pelvis.add(lathe([[.0, -.1], [.15, -.1], [.17, -.04], [.172, .03], [.165, .06], [.0, .06]], M.shorts, .74));
  // 상체 (허리 피벗): 허리가 잘록하고 가슴·어깨가 넓은 셔츠 몸통
  const waist = new THREE.Group(); waist.position.set(0, .74, 0); body.add(waist);
  const chest = new THREE.Group(); waist.add(chest);
  const torso = lathe([[.0, .02], [.158, .02], [.152, .1], [.16, .2], [.178, .3], [.19, .37], [.182, .42], [.14, .465], [.07, .49], [.0, .495]], M.shirt, .66, 28); chest.add(torso);
  waist.add(lathe([[.0, .0], [.163, .0], [.165, .055], [.158, .065], [.0, .065]], M.belt, .72));       // 가죽 허리띠
  // 스카프: 목에 두른 고리 + 옆 매듭 + 뒤로 날리는 두 꼬리
  const sc = new THREE.Mesh(new THREE.TorusGeometry(.085, .032, 10, 22), M.scarf); sc.rotation.x = Math.PI / 2; sc.scale.set(1.05, .9, 1); sc.position.set(0, .475, -.005); sc.castShadow = true; chest.add(sc);
  chest.add(sph(.036, M.scarf, -.07, .46, .06));
  const tail = new THREE.Group(); tail.position.set(-.07, .46, -.07); chest.add(tail);
  tail.add(box(.065, .19, .028, M.scarf, 0, -.09, -.02, .012)); tail.add(box(.055, .13, .024, M.scarfD, .035, -.2, -.045, .01));
  // 머리 (목 피벗)
  const neck = new THREE.Group(); neck.position.set(0, .45, 0); chest.add(neck);
  neck.add(cap(.052, .06, M.skin, 0, .03, 0));
  const headG = new THREE.Group(); headG.position.set(0, .205, .005); neck.add(headG);
  const head = new THREE.Mesh(new THREE.SphereGeometry(.15, 40, 24), M.face); head.scale.set(.98, 1.1, 1.02); head.castShadow = true; headG.add(head);
                                                     // 턱선
  const hairS = new THREE.Mesh(new THREE.SphereGeometry(.158, 40, 20, 0, Math.PI * 2, 0, Math.PI * .78), M.hairS); hairS.scale.set(.98, 1.1, 1.02); hairS.position.y = .006; hairS.userData.noOL = true; hairS.castShadow = true; headG.add(hairS);
  for (let k = 0; k < 6; k++) { const a = -.7 + k * .28, t = sph(.03, M.hair, Math.sin(a) * .13, .118 + Math.cos(k * 2.1) * .008, Math.cos(a) * .112, 1.3, .5, .7); t.rotation.set(-.6, a, (k - 2.5) * .15); t.userData.noOL = true; headG.add(t); }   // 앞머리 숱
  { const n = sph(.022, M.skin, 0, -.012, .152, .85, 1.1, .8); n.userData.noOL = true; headG.add(n); }                                                                       // 코
  for (const s of [-1, 1]) { const e = sph(.032, M.skin, s * .145, .0, .0, .45, 1, .8); e.rotation.y = s * .3; headG.add(e); }   // 귀
  // 밀짚모자: 끝이 살짝 처진 챙(회전체), 가운데가 눌린 높은 꼭지, 띠
  const hat = new THREE.Group(); hat.position.set(0, .135, -.005); hat.rotation.x = -.1; headG.add(hat);
  const brim = lathe([[.155, .0], [.25, -.004], [.33, -.018], [.37, -.034], [.372, -.024], [.33, -.006], [.25, .01], [.155, .016]], M.hat, 1, 36); hat.add(brim);
  const crown = lathe([[.17, .0], [.168, .06], [.158, .13], [.14, .16], [.09, .15], [.04, .135], [.0, .14]], M.hat, 1.0, 28); hat.add(crown);
  { const b = new THREE.Mesh(new THREE.CylinderGeometry(.171, .172, .042, 28, 1, true), M.band); b.position.y = .024; hat.add(b); }
  // 팔 (어깨 피벗): 걷은 반소매(통 + 걷은 단), 위팔, 팔꿈치 아래 아래팔, 손바닥·손가락·엄지
  const arm = sx => { const sh = new THREE.Group(); sh.position.set(sx * .205, .4, 0); chest.add(sh);
    const sleeve = new THREE.Group(); sh.add(sleeve);
    sleeve.add(sph(.078, M.sleeve, 0, .0, 0, 1, .9, .95));                                                                       // 어깨 둥근 곳
    sleeve.add(lathe([[.0, -.17], [.073, -.17], [.076, -.1], [.079, .0], [.0, .02]], M.sleeve, .96));
    sleeve.add(lathe([[.0, -.195], [.079, -.195], [.083, -.18], [.08, -.15], [.0, -.14]], M.cuff, .96));                         // 걷어 올린 단
    sh.add(cap(.05, .1, M.skin, 0, -.17, 0));                                                                                   // 위팔(소매 아래로 보이는 부분)
    const el = new THREE.Group(); el.position.set(0, -.2, 0); sh.add(el);
    el.add(lathe([[.0, -.215], [.034, -.215], [.04, -.19], [.048, -.1], [.052, -.03], [.048, .02], [.0, .04]], M.skin, .9));   // 아래팔(손목이 가늘다)
    const cuff = new THREE.Group(); cuff.visible = false; el.add(cuff);   // (반소매일 땐 아래팔에 단이 없다 — 옷 바꾸기 자리만 남김)
    const hand = new THREE.Group(); hand.position.set(0, -.235, .005); el.add(hand);
    hand.add(box(.038, .075, .072, M.skin, -sx * .002, .01, 0, .016));                                                          // 손바닥(몸 쪽을 본다)
    const fing = box(.034, .06, .068, M.skin, sx * .006, -.045, .004, .014); fing.rotation.x = .35; fing.rotation.z = -sx * .25; hand.add(fing);   // 모은 네 손가락, 안으로 살짝 굽음
    const th = cap(.013, .035, M.skin, -sx * .006, -.005, .042); th.rotation.set(.5, 0, sx * .5); hand.add(th);                // 엄지
    const lng = [limb(.062, .052, .03, -.41, -.2, FAB, '#ffffff')]; sh.add(lng[0]);
    return { sh, el, hand, cuff, lng, sleeve }; };
  const AR = arm(-1), AL = arm(1);   // 오른팔(-x 쪽)이 던지는 팔
  // 도끼: 벌목할 때만 오른손에 든다. 자루는 팔이 이어지듯 손에서 아래로 뻗고, 끝에 쇠 머리
  const axe = new THREE.Group(); axe.position.set(0, -.02, .02); axe.visible = false; AR.hand.add(axe);
  { const wd = new THREE.MeshStandardMaterial({ color: 0x8a5a32, roughness: .85 }), fe = new THREE.MeshStandardMaterial({ color: 0x9aa4ae, roughness: .4, metalness: .6 });
    const hd = new THREE.Mesh(new THREE.CylinderGeometry(.022, .026, .52, 8), wd); hd.position.y = -.2; hd.castShadow = true; axe.add(hd);
    const head = box(.05, .1, .16, fe, 0, -.44, .06, .015); axe.add(head); const edge = box(.03, .14, .04, fe, 0, -.44, .15, .01); axe.add(edge); }
  // 옷 바꾸기 준비: 기본은 반팔·반바지. 소매/바지 길이와 색만 바꾼다(나중에 옷 종류·무늬를 늘릴 자리).
  const outfit = { top: { sleeve: 'short', color: '#ffffff' }, bottom: { length: 'short', color: C.shorts } };
  const setOutfit = o => { if (o?.top) Object.assign(outfit.top, o.top); if (o?.bottom) Object.assign(outfit.bottom, o.bottom);
    const ls = outfit.top.sleeve === 'long', lp = outfit.bottom.length === 'long';
    for (const a of [AR, AL]) { a.lng.forEach(m => { m.visible = ls; }); a.sleeve.visible = !ls; }
    for (const l of [LR, LL]) { l.lng.forEach(m => { m.visible = lp; }); l.shortP.visible = !lp; }
    for (const m of [M.shirt, M.sleeve, M.cuff]) m.color.set(outfit.top.color); for (const a of [AR, AL]) a.lng[0].material.color.set(outfit.top.color); for (const l of [LR, LL]) l.lng[0].material.color.set(outfit.bottom.color); M.shorts.color.set(outfit.bottom.color); };
  setOutfit({});
  body.traverse(o => { if (o.isMesh && o.castShadow && !o.userData.u && !o.userData.noOL) { const ol = new THREE.Mesh(o.geometry, OUTLINE); ol.userData.outline = true; o.add(ol); } });
  const shd = blob(.42, .55); shd.position.y = .015; root.add(shd);
  const cur = { sR: [0, 0], sL: [0, 0], eR: 0, eL: 0, hR: 0, hL: 0, kR: 0, kL: 0, tw: 0, lean: 0, bob: 0, sit: 0 };
  let target = POSES.idle0, name = 'idle0', ph = 0, blinkT = 0;
  const api = {
    root, mesh: body, walk: 0, heading: 0, outfit, setOutfit, rowT: 0, reach: .5, sit: 0, swimT: 0, chopU: 1,
    frame(n) { name = n; target = POSES[n] || POSES.idle0; head.material = target.blink ? M.faceB : M.face; },
    face(cam) { api.heading = Math.atan2(cam.position.x - root.position.x, cam.position.z - root.position.z); root.rotation.y = api.heading; },
    // 방향(라디안, +z가 정면)으로 부드럽게 돌며 관절을 목표 포즈로 옮긴다
    update(dt, heading, t = 0) {
      if (heading !== undefined) { let d = heading - api.heading; d = Math.atan2(Math.sin(d), Math.cos(d)); api.heading += d * Math.min(1, dt * 8); root.rotation.y = api.heading; }
      const k = Math.min(1, dt * (name === 'throw' || name === 'wind' || name === 'row' || name === 'chop' ? 22 : name === 'swim' ? 14 : 10)), g = (v, d = 0) => v ?? d;
      const w = api.walk > .3 && !(name === 'wind' || name === 'throw' || name === 'follow' || name === 'swim' || name === 'chop') ? Math.min(1, api.walk / 2) : 0;
      ph += dt * (6 + api.walk * 2.2); const s = Math.sin(ph) * w;
      const T = { sR: [g(target.sR?.[0]) + s * .8, g(target.sR?.[1], -.05)], sL: [g(target.sL?.[0]) - s * .8, g(target.sL?.[1], .05)], eR: g(target.eR, -.12) - w * .3, eL: g(target.eL, -.12) - w * .3,
        hR: g(target.hR) - s * .75, hL: g(target.hL) + s * .75, kR: g(target.kR) + Math.max(0, Math.sin(ph)) * .9 * w, kL: g(target.kL) + Math.max(0, -Math.sin(ph)) * .9 * w,
        tw: g(target.tw) + s * .12, lean: g(target.lean) + w * .1, bob: g(target.bob) + Math.abs(Math.cos(ph)) * .03 * w + Math.sin(t * 2.2) * .006 };
      if (name === 'row') {   // 노 젓는 한 주기: reach 1 = 팔을 앞으로 뻗음, 0 = 몸쪽으로 당김
        const rc = .5 + .5 * Math.sin(api.rowT * 2.2); api.reach = rc; const L = (a, b, f) => a + (b - a) * f;
        T.sR = [L(.45, 1.25, rc), -.12]; T.sL = [L(.45, 1.25, rc), .12]; T.eR = T.eL = L(-1.25, -.12, rc); T.lean = .02 + .2 * rc; }
      const L2 = (a, b, f) => a + (b - a) * f;
      if (name === 'swim') {   // 평영: 팔을 앞으로 뻗었다가 옆으로 크게 젓고, 다리는 번갈아 찬다. 가만히 떠 있으면 천천히 물을 젓는다
        const go = Math.min(1, api.walk / 1.2), sp = 3.2 + go * 2.6; api.swimT += dt * sp; const ph2 = api.swimT, rc = .5 + .5 * Math.sin(ph2), amp = .35 + .65 * go;
        T.sR = [L2(1.0, 2.1, rc * amp + (1 - amp) * .5), -L2(.15, 1.25, (1 - rc) * amp)]; T.sL = [T.sR[0], -T.sR[1]];
        T.eR = T.eL = L2(-1.35, -.1, rc); T.lean = .35 + .3 * go; T.tw = 0; T.bob = Math.sin(ph2) * .025;
        const kick = Math.sin(ph2 * 2) * (.25 + .35 * go); T.hR = .3 + kick; T.hL = .3 - kick; T.kR = .35 + Math.max(0, kick) * .8; T.kL = .35 + Math.max(0, -kick) * .8; }
      if (name === 'chop') {   // 도끼질: 오른 어깨 위로 들었다가(0~45%) 앞으로 내리찍고(45~65%) 되돌아온다
        const u = Math.min(1, api.chopU), up = u < .45 ? u / .45 : u < .65 ? 1 - (u - .45) / .2 : 0, hit = u < .45 ? 0 : u < .65 ? (u - .45) / .2 : 1 - (u - .65) / .35, e = up * up * (3 - 2 * up);
        T.sR = [L2(1.0, 2.75, e) - hit * .25, L2(-.1, -.35, e)]; T.sL = [L2(.9, 2.5, e) - hit * .2, L2(.25, .1, e)];
        T.eR = L2(-.15, -1.1, e); T.eL = L2(-.3, -1.0, e); T.tw = L2(-.05, .45, e) - hit * .2; T.lean = L2(.3, -.12, e) + hit * .12;
        T.hR = -.1; T.hL = .25; T.kL = .25; T.kR = .1; T.bob = -.03 * hit; }
      axe.visible = name === 'chop';
      if (name === 'sail') { T.sR[0] += Math.sin(t * 1.7) * .03; T.lean += Math.sin(t * 1.3) * .02; }
      const sitT = g(target.sit); cur.sit += (sitT - cur.sit) * Math.min(1, dt * 6); api.sit = cur.sit;
      for (const key of ['eR', 'eL', 'hR', 'hL', 'kR', 'kL', 'tw', 'lean', 'bob']) cur[key] += (T[key] - cur[key]) * k;
      for (const key of ['sR', 'sL']) { cur[key][0] += (T[key][0] - cur[key][0]) * k; cur[key][1] += (T[key][1] - cur[key][1]) * k; }
      AR.sh.rotation.set(-cur.sR[0], 0, cur.sR[1]); AL.sh.rotation.set(-cur.sL[0], 0, cur.sL[1]); AR.el.rotation.x = cur.eR; AL.el.rotation.x = cur.eL; AR.lng[0].userData.u.uBend.value = cur.eR; AL.lng[0].userData.u.uBend.value = cur.eL;
      LR.hip.rotation.x = -cur.hR; LL.hip.rotation.x = -cur.hL; LR.knee.rotation.x = cur.kR; LL.knee.rotation.x = cur.kL; LR.lng[0].userData.u.uBend.value = cur.kR; LL.lng[0].userData.u.uBend.value = cur.kL;
      waist.rotation.set(cur.lean, cur.tw, -s * .04); pelvis.rotation.set(0, -s * .14, s * .05); body.position.y = cur.bob - .62 * cur.sit;
      // 숨쉬기: 가슴이 오르내리고 어깨가 따라 움직인다. 가만히 서 있으면 무게중심을 옮기고 고개를 돌려 주위를 둘러본다
      const br = Math.sin(t * (2 + api.walk * .8)); torso.scale.set(1 + br * .012, 1 + br * .008, 1 + br * .025); AR.sh.position.y = AL.sh.position.y = .4 + br * .004;
      const idle = !w && (name === 'idle0' || name === 'idle1' || name === 'blink'), id = cur.idle = (cur.idle || 0) + ((idle ? 1 : 0) - (cur.idle || 0)) * Math.min(1, dt * 2);
      const look = Math.sin(t * .31) * Math.sin(t * .17 + 1) * .9, sway = Math.sin(t * .45);
      neck.rotation.set(Math.sin(t * .53) * .05 * id + (name === 'row' ? -.1 : 0), -cur.tw * .6 + look * .5 * id, Math.sin(t * .41) * .04 * id);
      body.position.x = sway * .012 * id; body.rotation.z = -sway * .015 * id; LR.hip.rotation.z = sway * .02 * id; LL.hip.rotation.z = sway * .02 * id;
      // 발목: 걸을 때 뒤꿈치→발끝으로 구르고, 앉으면 발끝이 선다
      for (const [l, kk, hh] of [[LR, cur.kR, cur.hR], [LL, cur.kL, cur.hL]]) l.ankle.rotation.x = -kk * .35 + Math.max(0, hh) * .25 * (1 - cur.sit) - cur.sit * .2;
      hat.rotation.z = Math.sin(t * 3.1) * .015 * w; hat.rotation.x = -.1 + Math.abs(Math.cos(ph)) * .02 * w;
      tail.rotation.set(-.3 - Math.sin(t * 7) * .15 - w * .3, 0, Math.sin(t * 5) * .1);
      blinkT -= dt; if (name !== 'blink' && blinkT < 0) { head.material = blinkT > -.12 ? M.faceB : M.face; if (blinkT < -.12) blinkT = 2.5 + (Math.sin(t * 13.7) * .5 + .5) * 2.5; }
    },
    hand() { const v = new THREE.Vector3(); root.updateMatrixWorld(true); return AR.hand.getWorldPosition(v); },
    // 실루엣(연출용): 모든 부품을 한 가지 어두운 색으로
    tint(col) { const m = new THREE.MeshStandardMaterial({ color: col, roughness: 1, emissive: col }); body.traverse(o => { if (o.isMesh && !o.userData.outline) o.material = Array.isArray(o.material) ? o.material.map(() => m) : m; }); head.material = m; M.face = M.faceB = m; },
  };
  api.update(0, 0, 0);
  return api;
}
