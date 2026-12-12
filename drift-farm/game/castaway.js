// 후프(주인공): 3D 로우폴리 캐릭터. 상자·원기둥 부품에 도트 질감, 관절은 피벗 그룹.
// 밀짚모자, 빨간 스카프(유일한 채도 높은 색), 소매 걷은 셔츠, 남색 반바지, 맨다리.
// 이전 스프라이트와 같은 사용법: root(발 위치), mesh(몸 전체), frame(포즈 이름), hand(던지는 손 월드 위치)
// 3D라서 방향은 update(dt, heading, t)로 정한다. walk(0..1)를 주면 걷는 동작.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { PX, ramp, hex, h2, texOf, blob } from './px.js';

export const SPX = 1 / 30;
const C = {
  hat: ramp(['#5a4220', '#8c6a34', '#c09a52', '#e4c67c'], .22), band: '#3a2a16',
  scarf: '#c8282a', scarfD: '#8a1820', shirt: ramp(['#8f897e', '#b8b1a4', '#d6cfc0', '#f1ebdc'], .22),
  shorts: '#2a3458', skin: '#dea27c', skinD: '#b87a56', hair: '#3a2418', shoe: '#3a2a1e', ink: '#1a1016',
};
// 가장자리에 은은한 보조광(림)을 더해 어두운 하늘·바다 앞에서도 실루엣이 살아나게 한다
const rim = m => { m.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += vec3(.55, .42, .6) * .32 * pow(1. - clamp(dot(normalize(vNormal), normalize(vViewPosition)), 0., 1.), 3.);'); }; return m; };
const pxMat = (P, o = {}) => rim(new THREE.MeshStandardMaterial({ map: texOf(P.done()), roughness: o.rough ?? .8 }));
const flat = (c, o = {}) => rim(new THREE.MeshStandardMaterial({ color: c, roughness: o.rough ?? .8 }));
// 윤곽선: 뒤집힌 외피를 법선 방향으로 살짝 부풀려 어두운 테두리로 쓴다
const OUTLINE = new THREE.MeshBasicMaterial({ color: '#1a1016', side: THREE.BackSide });
OUTLINE.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position + normalize(normal) * .013;'); };

function textures() {
  // 셔츠: 단추·주머니·주름
  const sh = new PX(16, 16); sh.fill((x, y) => C.shirt(.62 + (x % 5 === 0 ? -.12 : 0) + (y > 12 ? -.1 : 0), x, y)); sh.set(8, 3, hex('#8a8070')); sh.set(8, 7, hex('#8a8070')); sh.set(8, 11, hex('#8a8070')); sh.rect(2, 5, 4, 3, C.shirt(.4, 0, 0));
  // 얼굴: 눈 두 점, 볼, 입
  const face = (blink) => { const f = new PX(14, 14); f.fill((x, y) => hex(y < 3 ? C.hair : C.skin)); f.rect(0, 3, 1, 4, hex(C.hair)); f.rect(13, 3, 1, 4, hex(C.hair));
    f.rect(2, 4, 3, 1, hex('#5a3a28')); f.rect(9, 4, 3, 1, hex('#5a3a28'));                                   // 눈썹
    if (blink) { f.rect(2, 8, 3, 1, hex(C.ink)); f.rect(9, 8, 3, 1, hex(C.ink)); } else { f.rect(2, 6, 3, 4, hex(C.ink)); f.rect(9, 6, 3, 4, hex(C.ink)); f.rect(3, 7, 1, 2, hex('#6a4a5a')); f.rect(10, 7, 1, 2, hex('#6a4a5a')); f.set(2, 6, hex('#f4f0ff')); f.set(3, 6, hex('#f4f0ff')); f.set(9, 6, hex('#f4f0ff')); f.set(10, 6, hex('#f4f0ff')); f.set(4, 9, hex('#c8b8d8')); f.set(11, 9, hex('#c8b8d8')); }
    f.rect(1, 10, 3, 1, hex('#e88a7a')); f.rect(10, 10, 3, 1, hex('#e88a7a')); f.rect(5, 11, 4, 1, hex('#8a4a3a')); f.set(4, 11, hex('#b0705e')); f.set(9, 11, hex('#b0705e')); f.set(6, 9, hex(C.skinD)); f.set(7, 9, hex(C.skinD)); return f; };
  const hat = new PX(16, 4); hat.fill((x, y) => C.hat(.55 + ((x + y) % 3 === 0 ? -.2 : 0) + (y === 0 ? .2 : 0), x, y));
  return { shirt: pxMat(sh), face: pxMat(face(false)), faceB: pxMat(face(true)), hat: pxMat(hat), skin: flat(C.skin), skinD: flat(C.skinD), hair: flat(C.hair), shorts: flat(C.shorts),
    scarf: flat(C.scarf), scarfD: flat(C.scarfD), shoe: flat(C.shoe), band: flat(C.band) };
}

const box = (w, h, d, m, x = 0, y = 0, z = 0, r) => { const me = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, r ?? Math.min(w, h, d) * .32), m); me.position.set(x, y, z); me.castShadow = true; return me; };

// 한 덩어리로 이어진 긴 소매/바지: 원통 하나를 관절(py)에서 셰이더로 구부린다. 마디·이음선이 없다.
const limbMat = (map, color, u) => { const m = rim(new THREE.MeshStandardMaterial({ map, color, roughness: .85 })), prev = m.onBeforeCompile;
  m.onBeforeCompile = sh => { prev(sh); Object.assign(sh.uniforms, u); sh.vertexShader = BEND_HEAD + sh.vertexShader.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n' + BEND_N).replace('#include <begin_vertex>', '#include <begin_vertex>\n' + BEND_P); }; return m; };
const BEND_HEAD = 'uniform float uBend; uniform float uPy;\n';
const BEND_N = 'float bw_ = smoothstep(uPy + .05, uPy - .05, position.y), ba_ = uBend * bw_, cs_ = cos(ba_), sn_ = sin(ba_); mat3 R_ = mat3(1., 0., 0., 0., cs_, sn_, 0., -sn_, cs_); objectNormal = R_ * objectNormal;';
const BEND_P = 'transformed = vec3(0., uPy, 0.) + R_ * (transformed - vec3(0., uPy, 0.));';
const limb = (r0, r1, y0, y1, py, map, color) => { const u = { uBend: { value: 0 }, uPy: { value: py } }, g = new THREE.CylinderGeometry(r0, r1, y0 - y1, 18, 44); g.translate(0, (y0 + y1) / 2, 0);
  const me = new THREE.Mesh(g, limbMat(map, color, u)); me.castShadow = true; me.userData.u = u; me.visible = false;
  const om = new THREE.MeshBasicMaterial({ color: '#1a1016', side: THREE.BackSide }); om.onBeforeCompile = sh => { Object.assign(sh.uniforms, u); sh.vertexShader = BEND_HEAD + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vec3 objectNormal = normal;\n' + BEND_N + '\n' + BEND_P + '\n transformed += normalize(objectNormal) * .013;'); };
  const ol = new THREE.Mesh(g, om); ol.userData.outline = true; ol.userData.skip = true; me.add(ol); return me; };
const cap = (r, len, m, x = 0, y = 0, z = 0) => { const me = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 4, 10), m); me.position.set(x, y, z); me.castShadow = true; return me; };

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
  const FAB = (() => { const p = new PX(8, 8); p.fill((x, y) => C.shirt(.6 + (h2(x, y, 3) - .5) * .12, x, y)); return texOf(p.done()); })();
  const M = textures(), root = new THREE.Group(), body = new THREE.Group(); root.add(body); root.userData.char = 'hero';
  // 다리 (엉덩이 피벗 y=.74)
  const leg = sx => { const hip = new THREE.Group(); hip.position.set(sx * .085, .74, 0); body.add(hip);
    const shortP = box(.16, .32, .18, M.shorts, 0, -.15, 0); hip.add(shortP);                          // 반바지
    const knee = new THREE.Group(); knee.position.set(0, -.3, 0); hip.add(knee);
    knee.add(cap(.064, .3, M.skin, 0, -.15, 0)); knee.add(box(.15, .09, .15, M.shoe, 0, -.35, 0, .04)); knee.add(box(.14, .09, .23, M.shoe, 0, -.385, .045, .04));
    const L = limb(.086, .074, .03, -.62, -.3, FAB, C.shorts); hip.add(L); const lng = [L];
    return { hip, knee, lng, shortP }; };
  const LR = leg(-1), LL = leg(1);
  // 상체 (허리 피벗)
  const waist = new THREE.Group(); waist.position.set(0, .74, 0); body.add(waist);
  const torso = box(.36, .46, .21, M.shirt, 0, .23, 0); waist.add(torso);
  waist.add(box(.37, .06, .22, M.shorts, 0, .02, 0));                             // 허리띠 자리
  // 스카프: 목 둘레 + 뒤로 날리는 꼬리
  waist.add(box(.3, .07, .25, M.scarf, 0, .47, 0));
  const tail = new THREE.Group(); tail.position.set(-.08, .46, -.12); waist.add(tail);
  tail.add(box(.07, .2, .04, M.scarf, 0, -.1, -.02)); tail.add(box(.06, .12, .035, M.scarfD, .03, -.24, -.05));
  // 머리 (목 피벗)
  const neck = new THREE.Group(); neck.position.set(0, .45, 0); waist.add(neck);
  neck.add(box(.13, .14, .13, M.skin, 0, .0, 0));
  const headM = [M.skinD, M.skinD, M.hair, M.skin, M.face, M.hair];             // +x -x +y -y +z(얼굴) -z(뒤통수)
  const head = new THREE.Mesh(new RoundedBoxGeometry(.3, .3, .28, 4, .085), headM); head.position.set(0, .2, 0); head.castShadow = true; neck.add(head);
  neck.add(box(.32, .12, .3, M.hair, 0, .32, -.01)); neck.add(box(.31, .2, .08, M.hair, 0, .23, -.12));   // 머리카락
  // 밀짚모자
  const hat = new THREE.Group(); hat.position.set(0, .34, 0); hat.rotation.x = -.08; neck.add(hat);
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(.36, .37, .03, 24), M.hat); brim.castShadow = true; hat.add(brim);
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(.16, .18, .14, 20), M.hat); crown.position.y = .08; crown.castShadow = true; hat.add(crown);
  const band = new THREE.Mesh(new THREE.CylinderGeometry(.185, .185, .04, 20), M.band); band.position.y = .03; hat.add(band);
  // 팔 (어깨 피벗)
  const arm = sx => { const sh = new THREE.Group(); sh.position.set(sx * .2, .4, 0); waist.add(sh);
    const sleeve = box(.15, .26, .15, M.shirt, 0, -.09, 0); sh.add(sleeve);                              // 걷은 소매
    const el = new THREE.Group(); el.position.set(0, -.2, 0); sh.add(el);
    el.add(cap(.054, .17, M.skin, 0, -.12, 0)); const cuff = box(.15, .09, .15, M.shirt, 0, -.01, 0, .04); el.add(cuff);
    const lng = [limb(.076, .066, .05, -.41, -.2, FAB, '#ffffff')]; sh.add(lng[0]);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(.066, 16, 12), M.skin); hand.position.set(0, -.235, 0.005); hand.scale.set(1, 1.15, .95); hand.castShadow = true; el.add(hand); return { sh, el, hand, cuff, lng, sleeve }; };
  const AR = arm(-1), AL = arm(1);   // 오른팔(-x 쪽)이 던지는 팔
  // 옷 바꾸기 준비: 기본은 반팔·반바지. 소매/바지 길이와 색만 바꾼다(나중에 옷 종류·무늬를 늘릴 자리).
  const outfit = { top: { sleeve: 'short', color: '#ffffff' }, bottom: { length: 'short', color: C.shorts } };
  const setOutfit = o => { if (o?.top) Object.assign(outfit.top, o.top); if (o?.bottom) Object.assign(outfit.bottom, o.bottom);
    const ls = outfit.top.sleeve === 'long', lp = outfit.bottom.length === 'long';
    for (const a of [AR, AL]) { a.lng.forEach(m => { m.visible = ls; }); a.cuff.visible = a.sleeve.visible = !ls; }
    for (const l of [LR, LL]) { l.lng.forEach(m => { m.visible = lp; }); l.shortP.visible = !lp; }
    M.shirt.color.set(outfit.top.color); for (const a of [AR, AL]) a.lng[0].material.color.set(outfit.top.color); for (const l of [LR, LL]) l.lng[0].material.color.set(outfit.bottom.color); M.shorts.color.set(outfit.bottom.color); };
  body.traverse(o => { if (o.isMesh && o.castShadow && !o.userData.u) { const ol = new THREE.Mesh(o.geometry, OUTLINE); ol.userData.outline = true; o.add(ol); } });
  const sh = blob(.42, .55); sh.position.y = .015; root.add(sh);

  const cur = { sR: [0, 0], sL: [0, 0], eR: 0, eL: 0, hR: 0, hL: 0, kR: 0, kL: 0, tw: 0, lean: 0, bob: 0, sit: 0 };
  let target = POSES.idle0, name = 'idle0', ph = 0, blinkT = 0;
  const api = {
    root, mesh: body, walk: 0, heading: 0, outfit, setOutfit, rowT: 0, reach: .5, sit: 0,
    frame(n) { name = n; target = POSES[n] || POSES.idle0; head.material[4] = target.blink ? M.faceB : M.face; },
    face(cam) { api.heading = Math.atan2(cam.position.x - root.position.x, cam.position.z - root.position.z); root.rotation.y = api.heading; },
    // 방향(라디안, +z가 정면)으로 부드럽게 돌며 관절을 목표 포즈로 옮긴다
    update(dt, heading, t = 0) {
      if (heading !== undefined) { let d = heading - api.heading; d = Math.atan2(Math.sin(d), Math.cos(d)); api.heading += d * Math.min(1, dt * 8); root.rotation.y = api.heading; }
      const k = Math.min(1, dt * (name === 'throw' || name === 'wind' || name === 'row' ? 22 : 10)), g = (v, d = 0) => v ?? d;
      const w = api.walk > .3 && !(name === 'wind' || name === 'throw' || name === 'follow') ? Math.min(1, api.walk / 2) : 0;
      ph += dt * (6 + api.walk * 2.2); const s = Math.sin(ph) * w;
      const T = { sR: [g(target.sR?.[0]) + s * .8, g(target.sR?.[1], -.05)], sL: [g(target.sL?.[0]) - s * .8, g(target.sL?.[1], .05)], eR: g(target.eR, -.12) - w * .3, eL: g(target.eL, -.12) - w * .3,
        hR: g(target.hR) - s * .75, hL: g(target.hL) + s * .75, kR: g(target.kR) + Math.max(0, Math.sin(ph)) * .9 * w, kL: g(target.kL) + Math.max(0, -Math.sin(ph)) * .9 * w,
        tw: g(target.tw) + s * .12, lean: g(target.lean) + w * .1, bob: g(target.bob) + Math.abs(Math.cos(ph)) * .03 * w + Math.sin(t * 2.2) * .006 };
      if (name === 'row') {   // 노 젓는 한 주기: reach 1 = 팔을 앞으로 뻗음, 0 = 몸쪽으로 당김
        const rc = .5 + .5 * Math.sin(api.rowT * 2.2); api.reach = rc; const L = (a, b, f) => a + (b - a) * f;
        T.sR = [L(.45, 1.25, rc), -.12]; T.sL = [L(.45, 1.25, rc), .12]; T.eR = T.eL = L(-1.25, -.12, rc); T.lean = .02 + .2 * rc; }
      if (name === 'sail') { T.sR[0] += Math.sin(t * 1.7) * .03; T.lean += Math.sin(t * 1.3) * .02; }
      const sitT = g(target.sit); cur.sit += (sitT - cur.sit) * Math.min(1, dt * 6); api.sit = cur.sit;
      for (const key of ['eR', 'eL', 'hR', 'hL', 'kR', 'kL', 'tw', 'lean', 'bob']) cur[key] += (T[key] - cur[key]) * k;
      for (const key of ['sR', 'sL']) { cur[key][0] += (T[key][0] - cur[key][0]) * k; cur[key][1] += (T[key][1] - cur[key][1]) * k; }
      AR.sh.rotation.set(-cur.sR[0], 0, cur.sR[1]); AL.sh.rotation.set(-cur.sL[0], 0, cur.sL[1]); AR.el.rotation.x = cur.eR; AL.el.rotation.x = cur.eL; AR.lng[0].userData.u.uBend.value = cur.eR; AL.lng[0].userData.u.uBend.value = cur.eL;
      LR.hip.rotation.x = -cur.hR; LL.hip.rotation.x = -cur.hL; LR.knee.rotation.x = cur.kR; LL.knee.rotation.x = cur.kL; LR.lng[0].userData.u.uBend.value = cur.kR; LL.lng[0].userData.u.uBend.value = cur.kL;
      waist.rotation.set(cur.lean, cur.tw, 0); body.position.y = cur.bob - .62 * cur.sit; neck.rotation.y = -cur.tw * .6;
      tail.rotation.set(-.3 - Math.sin(t * 7) * .15 - w * .3, 0, Math.sin(t * 5) * .1);
      blinkT -= dt; if (name !== 'blink' && blinkT < 0) { head.material[4] = blinkT > -.12 ? M.faceB : M.face; if (blinkT < -.12) blinkT = 2.5 + (Math.sin(t * 13.7) * .5 + .5) * 2.5; }
    },
    hand() { const v = new THREE.Vector3(); root.updateMatrixWorld(true); return AR.hand.getWorldPosition(v); },
    // 실루엣(연출용): 모든 부품을 한 가지 어두운 색으로
    tint(col) { const m = new THREE.MeshStandardMaterial({ color: col, roughness: 1, emissive: col }); body.traverse(o => { if (o.isMesh && !o.userData.outline) o.material = Array.isArray(o.material) ? o.material.map(() => m) : m; }); head.material = [m, m, m, m, m, m]; M.face = M.faceB = m; },
  };
  api.update(0, 0, 0);
  return api;
}
