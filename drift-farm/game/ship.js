// 배 짓기: 선체(지금은 통나무 뗏목) + 갑판 격자 + 자유롭게 놓는 설치물. 모델·배치 규칙·저장을 맡고, 움직임은 game.js가 맡는다.
// 격자: 이물을 보고 섰을 때 i = 왼쪽→오른쪽(x가 줄어듦), j = 이물→고물(z가 줄어듦). 칸 (i, j)의 중심 x = (W−1)/2 − i, z = (L−1)/2 − j. 갑판 중심이 배의 원점.
import * as THREE from 'three';
import { PX, ramp, hex, h2, texOf, rock, cobbles, glow, billboard, shingles } from './px.js';
import { mat } from './kit.js';
// 사진 재질은 삼면 투영이라 UV를 만들 필요가 없다: 기하를 그대로 쓰고 매끈한 법선을 지킨다
const mesh = (geo, m, o = {}) => { const me = new THREE.Mesh(geo, m); me.castShadow = o.cast ?? true; me.receiveShadow = o.recv ?? true; return me; };
const box = (w, h, d, m, o) => { const g = new THREE.BoxGeometry(w, h, d); g.translate(0, h / 2, 0); return mesh(g, m, o); };
import { SM, fam, regrain, sailMat, swapIn, fitBox, holderOf, glb, only } from './shipmat.js';
import { real } from './look.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

// deckY: 갑판이 물 위로 얼마나 올라와 있나. bow/stern: 갑판 격자 앞뒤로 더 뻗은 선체 길이. spd·wash·turn: 빠르기, 파도가 넘치는 정도, 돌기.
export const HULLS = {
  raft: { lv: 1, crew: 1, name: '통나무 뗏목', desc: '싸고 넓히기 쉬워요 · 파도가 잘 넘쳐요', minW: 3, maxW: 5, minL: 3, maxL: 6, deckY: 0, bow: 0, stern: 0, spd: 1, wash: 1, turn: 1, cost: { plank: 10, rope: 4 } },
  cat: { lv: 2, crew: 2, name: '쌍동선', desc: '두 선체 위의 넓은 갑판 · 흔들림이 적어요', minW: 3, maxW: 4, minL: 4, maxL: 7, deckY: .38, bow: 1.3, stern: .8, spd: 1.12, wash: .55, turn: .9, cost: { plank: 24, rope: 10, wood: 8 } },
  canoe: { lv: 1, crew: 1, name: '쾌속 카누선', desc: '좁고 길어요 · 가장 빨라요', minW: 2, maxW: 2, minL: 4, maxL: 8, deckY: .24, bow: 1.5, stern: 1.2, spd: 1.32, wash: 1.15, turn: 1.15, cost: { plank: 16, wood: 10, rope: 6 } },
  barge: { lv: 2, crew: 2, name: '짐배', desc: '네모난 평저선 · 칸이 가장 많고 느려요', minW: 4, maxW: 6, minL: 4, maxL: 7, deckY: .32, bow: .75, stern: .25, spd: .8, wash: .45, turn: .75, cost: { plank: 30, rope: 8, stone: 4 } },
  junk: { lv: 4, crew: 3, name: '정크선', desc: '대나무 살 돛을 다는 넓은 평저 범선 · 짐이 많고 고물 망대가 높아요', minW: 4, maxW: 5, minL: 5, maxL: 8, deckY: .4, bow: .7, stern: 1.1, spd: 1.05, wash: .35, turn: .85, cost: { plank: 40, rope: 14, wood: 12, cloth: 4 } },
  iron: { lv: 5, crew: 4, name: '철갑 증기선', desc: '리벳 박은 쇠판 선체 · 가장 빠르고 파도에 끄떡없어요', minW: 3, maxW: 5, minL: 6, maxL: 9, deckY: .5, bow: 1.8, stern: .6, spd: 1.25, wash: .2, turn: .95, cost: { iron: 40, plank: 20, rope: 8, stone: 6 } },
  keel: { lv: 3, crew: 3, name: '용골 범선', desc: '겹친 판자 선체 · 파도와 폭풍에 가장 강해요', minW: 3, maxW: 4, minL: 5, maxL: 8, deckY: .42, bow: 1.9, stern: .45, spd: 1.15, wash: .3, turn: 1, cost: { plank: 36, rope: 10, wood: 10, cloth: 2 } },
};
// fw × fd: 칸 수(x × z, 돌리기 0일 때). stern: 고물 줄에만. rot: 돌릴 수 있음. max: 배 한 척에 몇 개까지.
export const ITEMS = {
  mast: { name: '돛대', fw: 1, fd: 1, cost: { wood: 4, rope: 2, cloth: 2 }, max: 3, desc: '많을수록 항해가 빨라요' },
  helm: { name: '키', fw: 1, fd: 1, cost: { plank: 3, rope: 1 }, max: 1, stern: true, desc: '고물에 달아요 · 배가 잘 돌아요' },
  anchor: { name: '닻', fw: 1, fd: 1, cost: { stone: 3, rope: 2 }, max: 2, rot: true, desc: '손을 놓으면 해류에 덜 밀려요' },
  planter: { name: '텃밭', fw: 1, fd: 1, cost: { plank: 2, fiber: 2 }, max: 6, desc: '씨감자를 심어요' },
  catcher: { name: '빗물받이', fw: 1, fd: 1, cost: { barrel: 1, fiber: 2 }, max: 3, desc: '빗물이 고여요' },
  tent: { name: '천막', fw: 2, fd: 1, cost: { wood: 4, cloth: 2 }, max: 2, rot: true, desc: '배 위에서 쉬면 체력이 빨리 차요' },
  lamp: { name: '등불', fw: 1, fd: 1, cost: { wood: 2, rope: 1 }, max: 3, rot: true, desc: '밤바다를 밝혀요' },
  barrel: { name: '물통', fw: 1, fd: 1, cost: { barrel: 1 }, max: 4, desc: '꾸밈' },
  chest: { name: '궤짝', fw: 1, fd: 1, cost: { plank: 3 }, max: 4, rot: true, desc: '꾸밈' },
  hearth: { name: '화덕', fw: 1, fd: 1, cost: { stone: 6, wood: 2 }, max: 2, desc: '나뭇가지로 불을 피워 감자를 구워요' },
  still: { name: '증류기', fw: 1, fd: 1, cost: { stone: 2, barrel: 1, rope: 1 }, max: 2, rot: true, desc: '화덕에 불이 있으면 바닷물로 식수를 만들어요' },
  hammock: { name: '해먹', fw: 2, fd: 1, cost: { wood: 4, rope: 3, cloth: 2 }, max: 2, rot: true, desc: '자고 나면 아침이고 체력이 차요' },
  bench: { name: '제작대', fw: 2, fd: 1, cost: { plank: 6 }, max: 1, rot: true, desc: '판자로 짜요 · 눌러서 갑판 구조물을 만들어요' },
  medkit: { name: '약품 상자', fw: 1, fd: 1, cost: { plank: 2, fiber: 2, coconut: 1 }, max: 1, rot: true, desc: '해독약을 만들어요 · 독빛 해역에 필요해요' },
  searchlight: { name: '탐조등', fw: 1, fd: 1, cost: { iron: 2, wood: 2, cloth: 1 }, max: 2, rot: true, desc: '뱃머리 쪽을 멀리 비춰요 · 암초가 보여요' },
  rod: { name: '피뢰침', fw: 1, fd: 1, cost: { iron: 3, rope: 1 }, max: 1, desc: '벼락을 받아 내요 · 번개 폭풍에 필요해요' },
  cannon: { name: '대포', fw: 1, fd: 1, cost: { iron: 5, wood: 2, rope: 1 }, max: 4, rot: true, desc: '현측으로 쏘는 무쇠 대포 · 해적 해역에 필요해요' },
  harpoon: { name: '작살대', fw: 1, fd: 1, cost: { wood: 4, rope: 2, iron: 1 }, max: 2, rot: true, desc: '큰 바다 생물과 배를 잡아끌어요' },
  shield: { name: '방패벽', fw: 1, fd: 1, cost: { plank: 3, iron: 1 }, max: 6, rot: true, desc: '포격과 화살을 막아요' },
  engine: { name: '기관', fw: 2, fd: 2, cost: { iron: 10, plank: 6, stone: 4 }, max: 1, stern: true, lock: 3, desc: '나뭇가지를 때서 바람 없이 가요 · 깊은 바다에 필요해요' },
  fuel: { name: '연료통', fw: 1, fd: 1, cost: { plank: 2, iron: 1 }, max: 2, desc: '기관 연료가 두 배 오래가요' },
  bigplot: { name: '큰 밭', fw: 2, fd: 2, cost: { plank: 6, fiber: 4, stone: 2 }, max: 2, desc: '감자 아홉 포기 · 수확이 세 배예요' },
  greenhouse: { name: '온실', fw: 2, fd: 2, cost: { plank: 6, wood: 6, cloth: 2, iron: 2 }, max: 1, desc: '유리 지붕 아래 밭 · 빨리 자라고 수확이 두 배예요' },
  compost: { name: '퇴비통', fw: 1, fd: 1, cost: { plank: 3 }, max: 1, rot: true, desc: '배 위 모든 밭이 더 빨리 자라요' },
  coop: { name: '닭장', fw: 2, fd: 1, cost: { plank: 5, wood: 3, fiber: 2 }, max: 1, rot: true, desc: '모이를 주면 달걀을 낳아요' },
  sapling: { name: '묘목 화분', fw: 1, fd: 1, cost: { plank: 2, coconut: 1, stone: 1 }, max: 3, desc: '야자 묘목이 자라 코코넛이 열려요' },
  flower: { name: '꽃 화분', fw: 1, fd: 1, cost: { plank: 1, fiber: 2, seed: 1 }, max: 4, desc: '벌통 옆 꽃 · 많을수록 꿀이 빨리 차요' },
  hive: { name: '벌통', fw: 1, fd: 1, cost: { plank: 3, cloth: 1 }, max: 2, rot: true, desc: '꽃 화분이 있으면 꿀이 모여요' },
  rack: { name: '건조대', fw: 1, fd: 1, cost: { wood: 3, rope: 2 }, max: 2, rot: true, desc: '생선을 널어 말려요 · 마른 생선은 든든해요' },
  smoker: { name: '훈제통', fw: 1, fd: 1, cost: { barrel: 1, stone: 2, iron: 1 }, max: 1, desc: '생선과 나뭇가지로 훈제 생선을 만들어요' },
  cabin: { name: '작은 선실', fw: 2, fd: 2, cost: { plank: 14, wood: 6, cloth: 2 }, max: 1, rot: true, desc: '문 달린 선실 · 자고 나면 아침, 쉴 때 체력이 가장 빨리 차요' },
  shelf: { name: '보관 선반', fw: 1, fd: 1, cost: { plank: 4, rope: 1 }, max: 2, rot: true, desc: '음식을 잘 보관해 먹을 때 더 든든해요' },
  fishspot: { name: '낚시 자리', fw: 1, fd: 1, cost: { wood: 2, rope: 2, fiber: 1 }, max: 2, edge: true, desc: '뱃전에 놓아요 · 배를 멈추고 생선을 낚아요' },
  trap: { name: '통발', fw: 1, fd: 1, cost: { fiber: 4, rope: 1 }, max: 3, edge: true, desc: '뱃전에 매달면 저절로 생선이 들어요' },
  winch: { name: '갈고리 윈치', fw: 1, fd: 1, cost: { iron: 3, rope: 3, wood: 2 }, max: 1, rot: true, desc: '그물이 더 멀리 닿아요' },
  lookout: { name: '망루', fw: 1, fd: 1, cost: { wood: 8, rope: 3, plank: 2 }, max: 1, desc: '멀리 보여요 · 지도가 넓게 밝혀지고 섬을 빨리 찾아요' },
  chart: { name: '해도 탁자', fw: 1, fd: 1, cost: { plank: 3, cloth: 2 }, max: 1, rot: true, desc: '해도를 펴면 일곱 등대 자리가 지도에 그려져요' },
  bell: { name: '안개 종', fw: 1, fd: 1, cost: { iron: 2, wood: 2, rope: 1 }, max: 1, desc: '종을 치면 근처 표류물이 배 쪽으로 밀려와요' },
  dinghy: { name: '보조 보트', fw: 2, fd: 1, cost: { plank: 8, rope: 3, wood: 2 }, max: 1, rot: true, desc: '배를 대기 힘든 섬에 노 저어 건너가요' },
  flare: { name: '신호탄 발사대', fw: 1, fd: 1, cost: { iron: 1, wood: 2, fiber: 2 }, max: 1, rot: true, desc: '쏘아 올리면 멀리까지 지도와 섬이 드러나요' },
  crane: { name: '잠수종 크레인', fw: 2, fd: 1, cost: { iron: 6, rope: 4, wood: 4, barrel: 1 }, max: 1, rot: true, desc: '배를 멈추고 잠수종을 내려 바닥의 쇠붙이를 건져요' },
  ladder: { name: '줄사다리', fw: 1, fd: 1, cost: { rope: 3, wood: 2 }, max: 2, edge: true, desc: '뱃전에 걸어요 · 물에 내려가 가까운 표류물을 건져요' },
  pethouse: { name: '반려동물 집', fw: 1, fd: 1, cost: { plank: 3, fiber: 2 }, max: 1, rot: true, desc: '고양이가 갑판을 돌아다녀요 · 쓰다듬으면 기운이 나요' },
  bunk: { name: '동료 침상', fw: 2, fd: 1, cost: { plank: 6, cloth: 2, rope: 2 }, max: 2, rot: true, desc: '이층 침대 · 자고 나면 아침, 나중엔 동료가 함께 자요' },
  repair: { name: '수리대', fw: 1, fd: 1, cost: { plank: 3, wood: 2 }, max: 1, rot: true, desc: '판자로 상한 선체를 고쳐요' },
};
const DEFAULT = { hull: 'raft', W: 3, L: 3, hp: 100, armor: false, stock: {}, items: [{ t: 'planter', i: 2, j: 0, r: 0 }, { t: 'barrel', i: 0, j: 0, r: 0 }, { t: 'mast', i: 1, j: 1, r: 0 }, { t: 'tent', i: 1, j: 2, r: 0 }, { t: 'lamp', i: 0, j: 2, r: 0 }] };

export function createShip(o) {
  const { raft } = o, deckM = SM.deck, logM = SM.log, capM = SM.cap, ropeM = SM.rope, poleM = SM.pole;
  const SH = load();
  const hullG = new THREE.Group(), itemG = new THREE.Group(); raft.add(hullG, itemG);
  const api = { SH, ITEMS, HULLS, items: [], masts: [], lamps: [], planters: [], catchers: [], hearths: [], stills: [], lights: [], coops: [], saplings: [], hives: [], racks: [], smokers: [], cabins: [], fishspots: [], traps: [], flags: [], candles: [], bells: [], dinghies: [], flares: [], cranes: [], ladders: [], pets: [], bunks: [], engine: null, helm: null, onRebuild: null };

  function load() { try { const s = JSON.parse(localStorage.getItem('drift-ship')); if (s && HULLS[s.hull] && Array.isArray(s.items)) { s.items = s.items.filter(it => ITEMS[it.t]); if (s.hp == null) s.hp = 100; s.stock = s.stock || {}; return s; } } catch (e) {} return JSON.parse(JSON.stringify(DEFAULT)); }
  api.save = () => { try { localStorage.setItem('drift-ship', JSON.stringify({ hull: SH.hull, W: SH.W, L: SH.L, hp: SH.hp, armor: SH.armor, stock: SH.stock, items: SH.items.map(it => ({ t: it.t, i: it.i, j: it.j, r: it.r, c: it.c })) })); } catch (e) {} };

  // —— grid ——
  const dims = it => { const d = ITEMS[it.t], odd = it.r % 2; return [odd ? d.fd : d.fw, odd ? d.fw : d.fd]; };
  api.dims = dims;
  api.cellX = i => (SH.W - 1) / 2 - i; api.cellZ = j => (SH.L - 1) / 2 - j;
  api.rect = () => ({ cx: 0, cz: 0, hw: SH.W / 2, hd: SH.L / 2 });
  api.H = () => HULLS[SH.hull]; api.deckY = () => HULLS[SH.hull].deckY;
  // 물에 닿는 선체 둘레(바다 셰이더의 거품·물 지우기용). 뗏목만 갑판 아래 물을 지운다(cut)
  api.waterRect = () => { const H = HULLS[SH.hull], hw = SH.W / 2 + (SH.hull === 'canoe' ? .05 : SH.hull === 'cat' ? .2 : .08), hd = SH.L / 2 + (H.bow + H.stern) / 2 * .8; return { cx: 0, cz: (H.bow - H.stern) / 2, hw, hd, cut: SH.hull === 'raft' }; };
  api.itemAt = (i, j) => SH.items.find(it => { const [w, d] = dims(it); return i >= it.i && i < it.i + w && j >= it.j && j < it.j + d; });
  api.count = t => SH.items.filter(it => it.t === t).length;
  // 놓을 수 있나: 격자 안, 겹침 없음, 고물 규칙. skip은 옮기는 중인 자기 자신.
  api.fits = (it, skip) => { const [w, d] = dims(it), def = ITEMS[it.t];
    if (it.i < 0 || it.j < 0 || it.i + w > SH.W || it.j + d > SH.L) return '배 밖이에요';
    if (def.stern && it.j + d !== SH.L) return '고물(맨 뒤 줄)에만 달아요';
    if (def.edge && !(it.i === 0 || it.j === 0 || it.i + w === SH.W || it.j + d === SH.L)) return '뱃전(가장자리 칸)에만 놓아요';
    for (let a = 0; a < w; a++) for (let b = 0; b < d; b++) { const o2 = api.itemAt(it.i + a, it.j + b); if (o2 && o2 !== skip) return '자리가 차 있어요'; }
    return null; };
  api.canResize = (W, L) => { const H = HULLS[SH.hull]; if (W < H.minW || W > H.maxW || L < H.minL || L > H.maxL) return '더는 바꿀 수 없어요';
    for (const it of SH.items) { const [w, d] = dims(it); const j2 = ITEMS[it.t].stern ? it.j + L - SH.L : it.j; if (it.i + w > W || j2 < 0 || j2 + d > L) return '그 자리의 물건을 먼저 치워요';
      if (ITEMS[it.t].stern && L < SH.L && SH.items.some(o2 => o2 !== it && o2.j + dims(o2)[1] > L - 1 && o2.i <= it.i && o2.i + dims(o2)[0] > it.i)) return '키 앞자리를 먼저 비워요'; }
    return null; };
  api.resize = (W, L) => { for (const it of SH.items) if (ITEMS[it.t].stern) it.j += L - SH.L; SH.W = W; SH.L = L; api.save(); buildHull(); buildItems(); };
  // 선체 바꾸기: 크기는 새 선체 범위로 맞추고, 설치물은 되도록 제자리, 안 되면 빈칸으로, 그래도 안 되면 치워서 재료로 돌려준다
  api.setHull = (hull) => { const H = HULLS[hull], back = []; SH.hull = hull; SH.W = Math.max(H.minW, Math.min(H.maxW, SH.W)); SH.L = Math.max(H.minL, Math.min(H.maxL, SH.L));
    const old = SH.items; SH.items = [];
    for (const it of old) { if (ITEMS[it.t].stern) it.j = SH.L - dims(it)[1]; let ok = !api.fits(it);
      if (!ok) for (let j = 0; j < SH.L && !ok; j++) for (let i = 0; i < SH.W && !ok; i++) for (const r of ITEMS[it.t].rot ? [it.r, (it.r + 1) % 4] : [it.r]) { const c = { ...it, i, j, r }; if (!api.fits(c)) { Object.assign(it, c); ok = true; break; } }
      if (ok) SH.items.push(it); else back.push(it); }
    api.save(); buildHull(); buildItems(); return back; };
  api.add = it => { SH.items.push(it); api.save(); buildItems(); };
  api.remove = it => { SH.items.splice(SH.items.indexOf(it), 1); api.save(); buildItems(); };
  api.changed = () => { api.save(); buildItems(); };

  // —— hull: 통나무 뗏목 ——
  const oar = new THREE.Group(); raft.add(oar);   // 키가 없을 때 항해 중 고물에 내리는 조타 노
  oar.add(mesh(new THREE.CylinderGeometry(.035, .035, 2.0, 5).rotateX(Math.PI / 2).translate(0, 0, -1.0), logM));
  oar.add(mesh(new THREE.BoxGeometry(.05, .26, .5).translate(0, -.05, -2.0), deckM[1]));
  oar.rotation.x = .38; oar.visible = false; api.oar = oar;
  // 표류 중 앉아서 젓는 노 한 쌍: 노걸이에 걸려 손잡이는 손 앞, 날은 바깥 물속으로
  api.rowOars = [-1, 1].map(sd => { const w = new THREE.Group(), g = new THREE.Group(); w.add(g); if (sd < 0) g.scale.x = -1;
    g.add(mesh(new THREE.CylinderGeometry(.03, .03, 2.35, 6).rotateZ(Math.PI / 2).translate(.125, 0, 0), logM)); g.add(mesh(new THREE.BoxGeometry(.55, .035, .22).translate(1.05, -.03, 0), deckM[1])); g.add(mesh(new THREE.CylinderGeometry(.045, .045, .2, 6).rotateZ(Math.PI / 2).translate(-.95, 0, 0), deckM[1]));
    const post = mesh(new THREE.CylinderGeometry(.035, .045, .3, 6).translate(0, .27, 0), logM); raft.add(post, w); w.visible = post.visible = false; w.userData.post = post; w.userData.sd = sd; return w; });
  function clear(g) { g.children.slice().forEach(c => { g.remove(c); c.traverse(m => { if (m.geometry && !m.userData.keepGeo) m.geometry.dispose(); }); }); }

  // —— 선체 껍질: 길이 방향 단면을 이어 만든다(로프트). 판자는 길이 방향으로 겹쳐 붙고, 용골 쪽과 흘수선은 정점색으로 어둡게 ——
  // 선체 판자: 로프트 UV(u = 길이/2m, v = 둘레/1.33m)에 사진 판자. 정점색은 용골 쪽 그늘·흘수선 물때
  const hullM = real('ship_hullplank', { uv: true, vertexColors: true, both: true, rough: 1, ns: 1.2 });
  const railM = deckM[0];
  // o: hw(z) 반폭, top(z) 뱃전 높이, bot(z) 바닥(용골) 높이, n 단면 모양(작으면 V, 크면 네모), zs·zb 고물·이물 끝, tint 물밑 색
  function loft(o) {
    const NZ = o.NZ || 44, NV = o.NV || 12, pos = [], uv = [], col = [], idx = [], n = o.n || 2, tint = o.tint || [.55, .5, .48];
    const sec = (z, side) => { const b = o.hw(z), T = o.top(z), B = o.bot(z), pts = []; let g = 0, px = null, py = null;
      for (let k = 0; k <= NV; k++) { const th = k / NV * Math.PI / 2, x = side * b * Math.pow(Math.cos(th), 2 / n), y = T - (T - B) * Math.pow(Math.sin(th), 2 / n); if (px !== null) g += Math.hypot(x - px, y - py); px = x; py = y; pts.push([x, y, g, (T - y) / Math.max(.01, T - B)]); }
      return pts; };
    for (const side of [1, -1]) { const base = pos.length / 3;
      for (let iz = 0; iz <= NZ; iz++) { const z = o.zs + (o.zb - o.zs) * iz / NZ;
        for (const [x, y, g, r] of sec(z, side)) { pos.push(x, y, z); uv.push(z / 2, -g / 1.333 + (side < 0 ? .5 : 0));
          let sh = (1 - .55 * Math.pow(r, 1.2)) * (r < .08 ? 1.08 : 1); const wl = y < .03 ? 1 : 0, wb = Math.abs(y + .01) < .05 ? .72 : 1;   // 용골 쪽 그늘, 뱃전 밝음, 흘수선 젖은 띠
          const c = wl ? tint.map(v => v * sh * wb) : [sh * wb, sh * wb, sh * wb]; col.push(...c); } }
      for (let iz = 0; iz < NZ; iz++) for (let k = 0; k < NV; k++) { const a = base + iz * (NV + 1) + k, b = a + NV + 1; if (side > 0) idx.push(a, b, a + 1, b, b + 1, a + 1); else idx.push(a, a + 1, b, b, a + 1, b + 1); } }
    for (const [z, sgn] of [[o.zs, -1], [o.zb, 1]]) { if (o.hw(z) < .02) continue;   // 끝이 뭉툭하면(고물판·평저선 이물) 막는다
      const R = sec(z, 1), base = pos.length / 3; pos.push(0, (o.top(z) + o.bot(z)) / 2, z); uv.push(0, 0); col.push(.55, .5, .46);
      const ring = [...R, ...sec(z, -1).reverse()]; for (const [x, y, , r] of ring) { pos.push(x, y, z); uv.push(x / 1.333, y / 1.333); const sh = .8 - .35 * r; col.push(sh, sh * .96, sh * .92); }
      for (let k = 0; k < ring.length - 1; k++) sgn > 0 ? idx.push(base, base + 1 + k, base + 2 + k) : idx.push(base, base + 2 + k, base + 1 + k); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setIndex(idx); geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, o.m || hullM); m.castShadow = m.receiveShadow = true; return m;
  }
  const taper = (hw, z0, z1, zs, zb, o = {}) => z => { if (z > z1) { const t = Math.min(1, (z - z1) / (zb - z1)); return o.scow ? hw * (1 - .18 * t * t) : hw * Math.pow(Math.max(0, 1 - Math.pow(t, o.bp || 2)), o.bq || .6); }
    if (z < z0) { const t = Math.min(1, (z0 - z) / (z0 - zs)); return hw * (1 - (1 - (o.tk ?? 0)) * Math.pow(t, o.sp || 2)); } return hw; };
  const tube = (pts, r, m) => { const c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))); const t = new THREE.Mesh(new THREE.TubeGeometry(c, Math.max(8, pts.length * 3), r, 5), m); t.castShadow = true; return t; };
  const rail = (hwf, topf, zs, zb, side, dy = .02, r = .04, m = railM) => { const pts = []; for (let k = 0; k <= 24; k++) { const z = zs + (zb - zs) * k / 24; pts.push([side * hwf(z), topf(z) + dy, z]); } return tube(pts, r, m); };
  // 갑판 널: 선체 안쪽 윤곽을 따라 깐 판자 바닥
  function deckPlate(hwf, zs, zb, y, inset = .07) { const sh = new THREE.Shape(), N = 30, P = [];
    for (let k = 0; k <= N; k++) { const z = zs + (zb - zs) * k / N; P.push([Math.max(0, hwf(z) - inset), z]); }
    sh.moveTo(P[0][0], -P[0][1]); for (const [x, z] of P) sh.lineTo(x, -z); for (const [x, z] of P.slice().reverse()) sh.lineTo(-x, -z);
    const g = new THREE.ExtrudeGeometry(sh, { depth: .08, bevelEnabled: false }).rotateX(-Math.PI / 2); g.translate(0, y - .08, 0);
    const m = mesh(g, deckM[1], { swap: true }); return m; }
  // 쇠 덧판: 흘수선 둘레에 리벳 박은 쇠판을 이어 붙인다(선체 모양을 따라 비스듬히)
  const plateM = SM.iron;
  api.setArmor = on => { SH.armor = on; api.save(); buildHull(); buildItems(); };
  function armorModel(H) { const g = new THREE.Group(), W = SH.W, L = SH.L, hd = L / 2, T = SH.hull, zs = -hd - H.stern * .85, zb = hd + H.bow * .7;
    const hwAt = z => T === 'raft' ? W / 2 + .12 : T === 'cat' ? .36 : T === 'barge' ? W / 2 + .07 : (W / 2 + (T === 'canoe' ? .04 : .1)) * (z > hd ? Math.sqrt(Math.max(0, 1 - Math.pow((z - hd) / (H.bow + .01), 2))) : z < -hd ? 1 - .3 * Math.pow((-hd - z) / (H.stern + .01), 2) : 1);
    const xs = T === 'cat' ? [W / 2 - .12, -(W / 2 - .12)] : [0];
    for (const x0 of xs) for (const sd of [-1, 1]) for (let z = zs; z < zb - .3; z += .46) { const w0 = hwAt(z), w1 = hwAt(z + .46); if (w0 < .05) continue;
      const p = mesh(new THREE.BoxGeometry(.03, .34, .44), plateM); p.position.set(x0 + sd * ((w0 + w1) / 2 + .015), .02 + H.deckY * .3, z + .23); p.rotation.y = Math.atan2(sd * (w1 - w0), .46); p.rotation.z = -sd * .12; g.add(p);
      for (const dy of [-.13, .13]) for (const dz of [-.18, .18]) { const r = mesh(new THREE.SphereGeometry(.014, 4, 3), plateM); r.position.set(sd * .02, dy, dz); p.add(r); } }
    return g; }
  const ironHullM = real('metal', { uv: true, vertexColors: true, both: true, metal: .3, tint: '#d8dcd8', rough: 1 });   // 리벳 박은 쇠판 사진
  function hullModel(H, W, L, T = SH.hull) {
    const g = new THREE.Group(), hd = L / 2, dY = H.deckY, zs = -hd - H.stern, zb = hd + H.bow;
    if (T === 'cat') {   // 가는 선체 두 개를 가로보로 잇고, 그 위에 판자 갑판
      for (const sd of [-1, 1]) { const hw = .34, x = sd * (W / 2 - .12), hwf = taper(hw, -hd, hd - .2, zs, zb, { bp: 1.8, bq: .65, tk: 0, sp: 1.6 }), top = z => dY - .04 + .22 * Math.pow(Math.max(0, (z - hd) / H.bow), 2) + .1 * Math.pow(Math.max(0, (-hd - z) / H.stern), 2), bot = z => -.48 + .3 * Math.pow(Math.max(0, (z - hd + .3) / (H.bow + .3)), 2) + .2 * Math.pow(Math.max(0, (-hd - z) / H.stern), 2);
        const a = loft({ hw: hwf, top, bot, zs, zb, n: 2.2, tint: [.42, .3, .26] }); a.position.x = x; g.add(a); const r = rail(hwf, top, zs + .05, zb - .05, 1, .0, .03); r.position.x = x; g.add(r); const r2 = rail(hwf, top, zs + .05, zb - .05, -1, .0, .03); r2.position.x = x; g.add(r2); }
      for (let j = 0; j < L; j++) for (let i = 0; i < W; i++) { const k = j * 7 + i, tl = mesh(new THREE.BoxGeometry(.96, .07, .9).translate(0, dY + .06, 0), deckM[Math.floor(h2(i, j, 7) * 3)]); tl.position.set((W - 1) / 2 - i, 0, hd - .5 - j); g.add(tl); }
      for (const z of [hd + .22, -hd - .18, 0]) { const b = new THREE.Mesh(new THREE.CylinderGeometry(.09, .09, W + .2, 8).rotateZ(Math.PI / 2), [logM, capM, capM]); b.position.set(0, dY - .06, z); b.castShadow = true; g.add(b);
        for (const sd of [-1, 1]) { const r = new THREE.Mesh(new THREE.TorusGeometry(.1, .022, 4, 10).rotateY(Math.PI / 2), ropeM); r.position.set(sd * (W / 2 - .12), dY - .06, z); g.add(r); } }
    } else if (T === 'canoe') {   // 휘어 오른 이물·고물의 긴 카누, 왼쪽에 아우트리거 뜸통
      const hw = W / 2 + .04, hwf = taper(hw, -hd, hd, zs, zb, { bp: 1.6, bq: .7, tk: 0, sp: 1.7 }), top = z => dY + .26 + .85 * Math.pow(Math.max(0, (z - hd) / H.bow), 2.2) + .6 * Math.pow(Math.max(0, (-hd - z) / H.stern), 2.2), bot = z => -.42 + .35 * Math.pow(Math.abs(z) / (hd + H.bow), 3);
      g.add(loft({ hw: hwf, top, bot, zs, zb, n: 2.1, tint: [.36, .26, .2] })); for (const sd of [-1, 1]) g.add(rail(hwf, top, zs + .02, zb - .02, sd));
      g.add(deckPlate(hwf, zs + .3, zb - .4, dY + .1));
      const ox = -(W / 2 + 1.7), ahf = taper(.15, -hd + .4, hd - .4, -hd - .3, hd + .5, { tk: 0 }), at = z => .1 + .1 * Math.pow(Math.max(0, Math.abs(z) - hd + .4) / .5, 2), ab = () => -.2;
      const am = loft({ hw: ahf, top: at, bot: ab, zs: -hd - .3, zb: hd + .5, n: 2, NZ: 24, NV: 6, tint: [.36, .26, .2] }); am.position.x = ox; g.add(am);
      for (const z of [hd - .8, -hd + .9]) { g.add(tube([[-W / 2 + .05, dY + .42, z], [ox * .55, dY + .5, z], [ox + .1, .32, z], [ox, .14, z]], .045, logM));
        const r = new THREE.Mesh(new THREE.TorusGeometry(.07, .02, 4, 8).rotateY(Math.PI / 2), ropeM); r.position.set(-W / 2 + .1, dY + .38, z); g.add(r); }
    } else if (T === 'barge') {   // 네모난 평저선: 이물은 비스듬히 들린 평판, 물밑은 타르로 검다
      const hw = W / 2 + .06, hwf = taper(hw, -hd, hd, zs, zb, { scow: true, tk: .96 }), top = z => dY + .34 + .08 * Math.pow(Math.max(0, (z - hd) / H.bow), 2), bot = z => z > hd ? -.44 + (top(z) - .2 + .44) * Math.pow((z - hd) / H.bow, 1.15) : z < -hd ? -.44 + .18 * (-hd - z) / H.stern : -.44;
      g.add(loft({ hw: hwf, top, bot, zs, zb, n: 14, NV: 14, tint: [.2, .17, .16] })); for (const sd of [-1, 1]) { g.add(rail(hwf, top, zs, zb, sd, .02, .05)); g.add(rail(z => hwf(z) + .02, z => dY + .02, zs + .05, zb - .1, sd, 0, .045, deckM[2])); }
      g.add(deckPlate(hwf, zs + .05, zb - .1, dY + .1));
      for (let z = -hd + .5; z < hd; z += 1) for (const sd of [-1, 1]) { const rb = mesh(new THREE.BoxGeometry(.07, .34, .09).translate(sd * (hw - .03), dY + .26, z), deckM[0]); g.add(rb); }   // 안쪽 늑재
    } else if (T === 'junk') {   // 넓은 평저 정크: 뭉툭한 이물판, 높이 솟은 고물, 붉은 물밑, 이물 양쪽에 그린 눈
      const hw = W / 2 + .08, hwf = taper(hw, -hd + .2, hd - .3, zs, zb, { scow: true, tk: .62, sp: 1.5 }), top = z => dY + .38 + .2 * Math.pow(Math.max(0, (z - hd + .3) / (H.bow + .3)), 2) + 1.0 * Math.pow(Math.max(0, (-hd + .2 - z) / (H.stern + .2)), 1.6), bot = z => z > hd - .3 ? -.5 + (top(z) - .3 + .5) * Math.pow((z - hd + .3) / (H.bow + .3), 1.4) : z < -hd ? -.5 + .45 * Math.pow((-hd - z) / H.stern, 1.3) : -.5;
      g.add(loft({ hw: hwf, top, bot, zs, zb, n: 6, NV: 14, tint: [.55, .16, .12] })); for (const sd of [-1, 1]) { g.add(rail(hwf, top, zs + .02, zb - .02, sd, .02, .05)); g.add(rail(z => hwf(z) * 1.01, z => top(z) - .22, zs + .05, zb - .05, sd, 0, .035, deckM[2])); }
      g.add(deckPlate(hwf, zs + .05, zb - .05, dY + .1));
      const pd = mesh(new THREE.BoxGeometry(W * .92, .08, H.stern + .7).translate(0, dY + .62, -hd - H.stern / 2 + .2), deckM[1]); g.add(pd);   // 고물 망대 바닥
      for (const sd of [-1, 1]) for (let k = 0; k < 4; k++) g.add(mesh(new THREE.CylinderGeometry(.03, .03, .5, 5).translate(sd * (W / 2 - .05), dY + .9, -hd + .2 - k * .32), deckM[0]));
      for (let k = 0; k < 3; k++) g.add(mesh(new THREE.BoxGeometry(.06, .62, .06).translate((k - 1) * W * .3, dY + .31, -hd + .3), deckM[0]));
      const eyeW = new THREE.MeshStandardMaterial({ color: '#e8e0cc', roughness: .8 }), eyeB = new THREE.MeshStandardMaterial({ color: '#141010', roughness: .8 });
      for (const sd of [-1, 1]) { const z = hd + H.bow * .45, x = sd * (hwf(z) + .012), e = new THREE.Group(); e.position.set(x, (top(z) + bot(z)) / 2 + .12, z); e.rotation.y = sd * Math.PI / 2 - sd * .25; g.add(e);
        e.add(new THREE.Mesh(new THREE.CircleGeometry(.14, 14).scale(1.3, 1, 1), eyeW)); const pu = new THREE.Mesh(new THREE.CircleGeometry(.075, 12), eyeB); pu.position.set(.03, 0, .004); e.add(pu); }
      for (let z = -hd + .5; z < hd; z += 1) for (const sd of [-1, 1]) g.add(mesh(new THREE.BoxGeometry(.06, .3, .08).translate(sd * (hwf(z) - .04), dY + .25, z), deckM[0]));
      g.add(mesh(new THREE.BoxGeometry(.08, .9, .4).translate(0, -.15, -hd - H.stern + .05), deckM[1]));   // 큰 키판
    } else if (T === 'iron') {   // 리벳 쇠판 선체: 곧은 이물, 둥근 고물, 붉은 물밑, 둥근 창, 쇠 난간
      const hw = W / 2 + .1, hwf = taper(hw, -hd + .3, hd - .8, zs, zb, { bp: 1.5, bq: .7, tk: .2, sp: 2.2 }), top = z => dY + .55 + .35 * Math.pow(Math.max(0, (z - hd + .8) / (H.bow + .8)), 2) + .05 * Math.pow(Math.max(0, (-hd - z) / H.stern), 2), bot = z => -.95 + (z > hd - .6 ? (top(z) - .3 + .95) * Math.pow((z - hd + .6) / (H.bow + .6), 3) : 0) + (z < -hd ? .55 * Math.pow((-hd - z) / H.stern, 1.5) : 0);
      g.add(loft({ hw: hwf, top, bot, zs, zb, n: 2.6, NV: 14, tint: [.62, .18, .14], m: ironHullM }));
      for (const sd of [-1, 1]) { g.add(rail(hwf, top, zs + .02, zb - .05, sd, .02, .045, plateM)); g.add(rail(z => hwf(z) * .99, z => top(z) + .38, zs + .1, zb - .4, sd, 0, .02, plateM)); }
      for (let z = zs + .25; z < zb - .5; z += .55) for (const sd of [-1, 1]) g.add(mesh(new THREE.CylinderGeometry(.018, .018, .38, 5).translate(sd * hwf(z) * .99, top(z) + .19, z), plateM));
      g.add(deckPlate(hwf, zs + .06, zb - .2, dY + .1));
      const portM = new THREE.MeshStandardMaterial({ color: '#1c2a34', emissive: '#ffcf80', emissiveIntensity: .25, roughness: .1, metalness: .4 });
      for (let z = -hd + .6; z < hd - .4; z += .8) for (const sd of [-1, 1]) { const w2 = hwf(z), pt = new THREE.Mesh(new THREE.CircleGeometry(.07, 12), portM); pt.position.set(sd * (w2 + .012), dY + .05, z); pt.rotation.y = sd * Math.PI / 2; g.add(pt);
        const rg = mesh(new THREE.TorusGeometry(.075, .015, 4, 12), copperM); rg.position.copy(pt.position); rg.rotation.y = sd * Math.PI / 2; g.add(rg); }
      g.add(tube([[0, bot(hd) + .02, hd], [0, bot(zb - .3), zb - .3], [0, top(zb) + .05, zb + .02]], .05, plateM));
      for (const sd of [-1, 1]) { const ah = mesh(new THREE.TorusGeometry(.09, .025, 5, 10).rotateY(Math.PI / 2), castM); ah.position.set(sd * (hwf(zb - .6) + .02), top(zb - .6) - .2, zb - .6); g.add(ah); }
      { // 고물 쪽 굴뚝: 비스듬히 누운 검은 원통에 붉은 띠, 위는 테를 두른 입. 갑판 격자 뒤(고물 돌출부)에 세워 설치물과 겹치지 않게
        const fz = -hd - H.stern * .5, fy = dY + .1, sootM = new THREE.MeshStandardMaterial({ color: '#202226', roughness: .7, metalness: .3 }), bandM = new THREE.MeshStandardMaterial({ color: '#9a2a1e', roughness: .6, metalness: .2 }), fn = new THREE.Group();
        fn.position.set(0, fy, fz); fn.rotation.x = -.12; g.add(fn);
        fn.add(mesh(new THREE.CylinderGeometry(.25, .28, 2.2, 14).translate(0, 1.1, 0), sootM)); fn.add(mesh(new THREE.CylinderGeometry(.255, .255, .32, 14).translate(0, 1.8, 0), bandM));
        fn.add(mesh(new THREE.TorusGeometry(.25, .035, 5, 14).rotateX(Math.PI / 2).translate(0, 2.2, 0), plateM)); fn.add(mesh(new THREE.CylinderGeometry(.3, .32, .12, 14).translate(0, .06, 0), plateM));
        const inner = new THREE.Mesh(new THREE.CircleGeometry(.23, 12).rotateX(-Math.PI / 2).translate(0, 2.16, 0), new THREE.MeshBasicMaterial({ color: '#050505' })); fn.add(inner);
        for (const sd of [-1, 1]) g.add(tube([[0, fy + 1.9, fz - .18], [sd * (hwf(fz - .2) * .95), top(fz - .2) + .02, fz - .2]], .008, ropeM)); }   // 굴뚝 버팀줄
    } else if (T === 'keel') {   // 겹친 판자 선체, 날렵한 이물, 고물판, 물밑은 붉은 갈색 칠, 용골 지느러미와 뱃머리 기움돛대
      const hw = W / 2 + .1, hwf = taper(hw, -hd + .4, hd - .6, zs, zb, { bp: 1.7, bq: .62, tk: .7, sp: 1.6 }), top = z => dY + .42 + .55 * Math.pow(Math.max(0, (z - hd + .6) / (H.bow + .6)), 2.1) + .18 * Math.pow(Math.max(0, (-hd - z) / H.stern), 2), bot = z => -.82 + (z > hd - 1 ? (top(z) - .15 + .82) * Math.pow((z - hd + 1) / (H.bow + 1), 2.4) : 0) + (z < -hd ? .25 * (-hd - z) / H.stern : 0);
      g.add(loft({ hw: hwf, top, bot, zs, zb, n: 1.55, NV: 14, tint: [.5, .22, .16] })); for (const sd of [-1, 1]) { g.add(rail(hwf, top, zs + .01, zb - .03, sd, .02, .05)); g.add(rail(z => hwf(z) * 1.01, z => top(z) - .2, zs + .05, zb - .15, sd, 0, .03, deckM[2])); }
      g.add(deckPlate(hwf, zs + .06, zb - .25, dY + .1));
      const fin = mesh(new THREE.BoxGeometry(.12, .32, L * .75).translate(0, -.95, -.2), hullM); g.add(fin);
      const stem = []; for (let k = 0; k <= 10; k++) { const z = hd - .6 + (H.bow + .6) * k / 10; stem.push([0, (top(z) * k / 10 + bot(z) * (1 - k / 10)) * .3 + bot(z) * .7 + (k === 10 ? top(z) - bot(z) : 0) * 0, z]); }
      g.add(tube([[0, bot(hd) + .02, hd], [0, bot(zb - .5) + .05, zb - .5], [0, top(zb) * .5, zb + .02], [0, top(zb) + .12, zb + .04]], .06, deckM[0]));
      g.add(tube([[0, top(zb) - .05, zb - .3], [0, top(zb) + .35, zb + 1.3]], .05, logM));   // 기움돛대
      for (let z = -hd + .4; z < hd; z += .8) for (const sd of [-1, 1]) g.add(mesh(new THREE.CylinderGeometry(.03, .03, .4, 5).translate(sd * (hwf(z) - .02), top(z) - .18, z), deckM[0]));   // 난간 기둥
    }
    return g;
  }
  function raftModel(W, L) { const g = new THREE.Group();
    const first = [0, 1, 1, 2, 1, 0, 1, 2, 1];
    for (let j = 0; j < L; j++) for (let i = 0; i < W; i++) { const age = i < 3 && j < 3 ? first[j * 3 + i] : Math.floor(h2(i, j, 7) * 3), k = j * 7 + i;
      const tl = mesh(new THREE.BoxGeometry(.94, .12, .94).translate(0, .04 + (h2(k, 3, 1) - .5) * .03, 0), deckM[age]); tl.position.set((W - 1) / 2 - i, 0, (L - 1) / 2 - j); tl.rotation.y = (h2(k, 5, 2) - .5) * .04; g.add(tl); }
    const hw = W / 2, hd = L / 2;
    for (let z = hd - .15, k = 0; z >= -hd + .1; z -= .9, k++) {
      const len = W + .2 + (h2(k, 1, 4) - .5) * .3, off = (h2(k, 2, 4) - .5) * .2;
      const log = new THREE.Mesh(new THREE.CylinderGeometry(.21, .21, len, 10).rotateZ(Math.PI / 2), [logM, capM, capM]); log.position.set(off, -.07, z); log.castShadow = true; g.add(log);
      for (const x of [-1, 1]) { const r = new THREE.Mesh(new THREE.TorusGeometry(.215, .028, 4, 10).rotateY(Math.PI / 2), ropeM); r.position.set(x * (hw - .25) + off * .3, -.07, z); g.add(r); }
    }
    return g; }
  function buildHull() {
    clear(hullG); const H = HULLS[SH.hull], dY = H.deckY; itemG.position.y = dY;
    if (SH.armor) hullG.add(armorModel(H));
    if (SH.hull !== 'raft') { hullG.add(hullModel(H, SH.W, SH.L)); return afterHull(H); }
    hullG.add(raftModel(SH.W, SH.L));
    afterHull(HULLS.raft);
  }
  function afterHull(H) { const hw = SH.W / 2, hd = SH.L / 2, dY = H.deckY; regrain(hullG); regrain(oar); api.rowOars.forEach(w => { regrain(w); regrain(w.userData.post); });
    oar.position.set(-.35, .2 + dY, -hd + .05 - H.stern);
    for (const w of api.rowOars) { w.position.set(w.userData.sd * (hw - .12), .42 + dY, .4); w.userData.post.position.set(w.userData.sd * (hw - .12), dY, .4); w.children[0].rotation.z = -w.userData.sd * Math.atan2(dY, 1.3); }
    if (api.onRebuild) api.onRebuild(); }

  // —— fittings ——
  const plotM = SM.soil;
  const sackM = SM.burlap;
  const stoneM = fam('rock_dark', { m: 1 });
  // 감자 포기: 단계마다 다른 그림. 1 새싹 → 2 잎 무성 → 3 꽃 → 4 잎이 누레지고 처짐(흙 위로 감자가 비침)
  // 감자 포기(3D): 단계마다 줄기·겹잎 수와 색이 다르다. 1 새싹 → 2 잎 무성 → 3 꽃 → 4 잎이 누레지고 처짐. 키 0.5m 기준으로 만들고 growLook이 키운다
  const leafM = new THREE.MeshStandardMaterial({ color: '#2f5a22', roughness: .55, side: THREE.DoubleSide }), leafY = new THREE.MeshStandardMaterial({ color: '#7a6a28', roughness: .7, side: THREE.DoubleSide }), stemM = new THREE.MeshStandardMaterial({ color: '#3e5a26', roughness: .8 });
  const petalM = new THREE.MeshStandardMaterial({ color: '#d8cce8', roughness: .6, side: THREE.DoubleSide }), budM = new THREE.MeshStandardMaterial({ color: '#e8c030', roughness: .6 });
  const leaflet = (() => { const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.bezierCurveTo(.03, .012, .05, .03, .075, 0); sh.bezierCurveTo(.05, -.03, .03, -.012, 0, 0); const g2 = new THREE.ShapeGeometry(sh, 4).rotateX(-Math.PI / 2); const P = g2.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i); P.setY(i, -x * x * 2.2 + Math.abs(z) * .5); } g2.computeVertexNormals(); return g2; })();
  function plantGeo(st, seed) {   // 줄기 n개, 줄기마다 마주난 작은 잎 쌍 → 하나로 합친 기하 (잎, 줄기, 꽃)
    const L = [], S = [], F = [], B = [], R2 = k => h2(k, seed, st * 7 + 3), n = [0, 2, 5, 6, 6][st], hgt = [0, .18, .4, .5, .34][st], droop = st === 4 ? .9 : .25;
    for (let k = 0; k < n; k++) { const a = k / n * 6.283 + R2(k) * .8, lean = (st === 4 ? .9 : .35) + R2(k + 9) * .25, len = hgt * (.7 + R2(k + 3) * .5), pts = [];
      for (let q = 0; q <= 4; q++) { const u = q / 4, r = Math.sin(lean) * len * u, y = Math.cos(lean) * len * u - droop * len * u * u * .4; pts.push(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r)); }
      S.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 6, .006 + .002 * st, 4));
      const pairs = st === 1 ? 2 : 4; for (let q = 1; q <= pairs; q++) { const u = q / (pairs + .3), c = new THREE.CatmullRomCurve3(pts), p0 = c.getPoint(u), tg = c.getTangent(u);
        for (const sd of [-1, 1]) { const lf = leaflet.clone(), sc2 = (st === 1 ? 1.1 : 1.3) * (1.1 - u * .4) * (.85 + R2(k * 5 + q) * .3); lf.scale(sc2, sc2, sc2); lf.rotateY(-a + sd * 1.25 + (R2(q + k) - .5) * .4); lf.rotateZ(sd * .25); lf.translate(p0.x, p0.y, p0.z); L.push(lf); } }
      const tip = pts[4], lt = leaflet.clone().scale(1.5, 1.5, 1.5).rotateY(-a).translate(tip.x, tip.y, tip.z); L.push(lt);
      if (st === 3 && k % 2 === 0) for (let f = 0; f < 3; f++) { const fx = tip.x + (R2(f + k) - .5) * .05, fy = tip.y + .05 + f * .012, fz = tip.z + (R2(f * 3 + k) - .5) * .05;
        for (let pt = 0; pt < 5; pt++) F.push(new THREE.CircleGeometry(.012, 5).scale(1, 1.6, 1).translate(0, .016, 0).rotateZ(pt * 1.2566).rotateX(-Math.PI / 2 + .3).translate(fx, fy, fz));
        B.push(new THREE.ConeGeometry(.006, .012, 5).translate(fx, fy + .006, fz)); } }
    const out = new THREE.Group(); if (L.length) { const m = new THREE.Mesh(mergeGeometries(L), st === 4 ? leafY : leafM); m.castShadow = true; m.receiveShadow = true; out.add(m); }
    if (S.length) { const m = new THREE.Mesh(mergeGeometries(S), st === 4 ? leafY : stemM); m.castShadow = true; out.add(m); }
    if (F.length) { out.add(new THREE.Mesh(mergeGeometries(F), petalM)); out.add(new THREE.Mesh(mergeGeometries(B), budM)); }
    out.traverse(o => { o.userData.noRegrain = true; o.userData.keepGeo = true; }); return out; }
  const PLANT = [null, 1, 2, 3, 4].map(st => st && [0, 1, 2].map(v => plantGeo(st, v)));   // 단계마다 모양 세 가지
  const potPlant = (seed) => { const g2 = new THREE.Group(); g2.userData.st = 0; g2.userData.seed = seed; return g2; };
  const setPlant = (s, st) => { if (s.userData.st === st) return; s.userData.st = st; s.children.slice().forEach(c => s.remove(c)); if (st) s.add(PLANT[st][s.userData.seed % 3].clone()); };
  const tuberM = new THREE.MeshStandardMaterial({ color: '#a07850', roughness: .85 });
  const glassPaneM = new THREE.MeshStandardMaterial({ color: '#cfe6ee', roughness: .05, metalness: .2, transparent: true, opacity: .22, depthWrite: false, side: THREE.DoubleSide });
  const henB = new THREE.MeshStandardMaterial({ color: '#8a4a24', roughness: .9 }), henW = new THREE.MeshStandardMaterial({ color: '#e8e0d0', roughness: .9 }), beakM = new THREE.MeshStandardMaterial({ color: '#e0a030', roughness: .7 }), combM = new THREE.MeshStandardMaterial({ color: '#c02a20', roughness: .8 });
  const clayM = fam('plaster', { m: .7, tint: '#c8724a' }), nutM = fam('bark_palm', { m: .4, tint: '#7a5838' });
  const frondM = new THREE.MeshStandardMaterial({ color: '#2c5a24', roughness: .7, side: THREE.DoubleSide });
  const hiveM = fam('planks_paint', { m: .9, tint: '#e8d098' }), hiveM2 = fam('planks_paint', { m: .9, tint: '#c8b88a' }), beeM = new THREE.MeshBasicMaterial({ color: '#2a2008' });
  const flowerPlant = (col, seed) => { const g2 = new THREE.Group(), pm = new THREE.MeshStandardMaterial({ color: col, roughness: .55, side: THREE.DoubleSide }), base = PLANT[2][seed % 3].clone(); base.scale.setScalar(.55); g2.add(base);
    for (let k = 0; k < 4; k++) { const a = k * 1.7 + seed, r = .03 + k * .02, x = Math.cos(a) * r, z = Math.sin(a) * r, y = .2 + h2(k, seed, 73) * .08; g2.add(new THREE.Mesh(new THREE.CylinderGeometry(.003, .003, y, 3).translate(x, y / 2, z), stemM));
      for (let pt = 0; pt < 6; pt++) g2.add(new THREE.Mesh(new THREE.CircleGeometry(.018, 6).scale(1, 1.7, 1).translate(0, .026, 0).rotateZ(pt * 1.047).rotateX(-Math.PI / 2 + .35).translate(x, y, z), pm));
      g2.add(new THREE.Mesh(new THREE.SphereGeometry(.01, 6, 4).translate(x, y + .006, z), budM)); }
    g2.traverse(o => { o.userData.noRegrain = true; o.castShadow = !!o.isMesh; }); return g2; };
  const glassM = ['#4a7a5a', '#7a5a3a', '#5a6a8a'].map(c => new THREE.MeshStandardMaterial({ color: c, roughness: .15, metalness: .1, transparent: true, opacity: .85 }));
  const corkM = new THREE.MeshStandardMaterial({ color: '#8a6a44', roughness: 1 }), herbM = new THREE.MeshStandardMaterial({ color: '#4a6a2a', roughness: 1 });
  const castM = fam('metal', { m: .8, metal: .6, tint: '#5a5a5e' });
  const sandM = fam('sand_wet', { m: .6, tint: '#8a8078' });
  const copperM = fam('rust', { m: .5, metal: .85, tint: '#e09060', rough: .7 });
  const tarM = SM.tar;
  const shavM = new THREE.MeshStandardMaterial({ color: '#a8804e', roughness: 1 });
  const hamM = real('linen', { m: .45, tint: '#c8b48e', both: true });   // 해먹·담요: 바랜 무명
  const ironM = SM.iron;
  const tarpM = real('linen', { m: .6, tint: '#5e7a74', both: true, ns: 1.4 });   // 기름 먹인 방수포
  const cyl = (r1, r2, h, s, m) => mesh(new THREE.CylinderGeometry(r1, r2, h, s).translate(0, h / 2, 0), m);
  // —— 실사 소품(Poly Haven CC0 모델): 자리표를 먼저 두고 모델이 오면 바꿔 낀다 ——
  const barrel = (r, h) => swapIn(holderOf(mesh(new THREE.CylinderGeometry(r * .95, r * .95, h, 14).translate(0, h / 2, 0), SM.beam)), 'wooden_barrels_01', m => fitBox(only(m, 'wooden_barrels_01_barrel01'), 0, { h }));
  const propBox = (name, w, h, d) => swapIn(holderOf(box(w, h, d, deckM[0])), name, m => fitBox(m, w));
  const bucket = (h = .26) => swapIn(holderOf(cyl(h * .45, h * .38, h, 10, deckM[2])), 'wooden_bucket_01', m => fitBox(m, 0, { h }));
  const flameM = new THREE.MeshStandardMaterial({ color: '#000000', emissive: '#ffb050', emissiveIntensity: 6 });
  const lanternProp = () => { const g2 = holderOf(new THREE.Mesh(new THREE.BoxGeometry(.14, .2, .14), SM.iron)); const fl = new THREE.Mesh(new THREE.SphereGeometry(.018, 8, 6).scale(1, 1.8, 1), flameM); fl.position.y = -.03; g2.add(fl);
    return swapIn(g2, 'lantern_01', m => { fitBox(m, 0, { h: .3 }); m.position.y -= .17; m.traverse(o => { if (o.isMesh && o.material && o.material.transparent) { o.material = o.material.clone(); o.material.emissive = new THREE.Color('#ffa040'); o.material.emissiveIntensity = .6; o.castShadow = false; } }); }); };
  // 둥근 자갈: 정이십면체를 잘게 나눠 잡음으로 울퉁불퉁하게
  const pebble = (r, seed) => { const g2 = mergeVertices(new THREE.IcosahedronGeometry(r, 2).deleteAttribute('normal').deleteAttribute('uv')), P = g2.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), k = 1 + (h2(Math.round(x * 90), Math.round(y * 90) + seed, Math.round(z * 90)) - .5) * .18; P.setXYZ(i, x * k * 1.1, y * k * .75, z * k); } g2.computeVertexNormals(); return g2; };
  const coil = (r, m) => { const g = new THREE.Group(); for (let k = 0; k < 3; k++) { const t = new THREE.Mesh(new THREE.TorusGeometry(r - k * .03, .022, 4, 14).rotateX(Math.PI / 2), m); t.position.y = .03 + k * .035; t.castShadow = true; g.add(t); } return g; };
  // —— 생선·버들·청동·해도·고양이 ——
  const fishM = new THREE.MeshStandardMaterial({ color: '#7d8a92', roughness: .3, metalness: .35 }), dryM = new THREE.MeshStandardMaterial({ color: '#5a3c22', roughness: .75 }), finM = new THREE.MeshStandardMaterial({ color: '#4a5a66', roughness: .5, side: THREE.DoubleSide });
  const fishMesh = (len = .5) => { const f = new THREE.Group(); const b = mesh(new THREE.SphereGeometry(.5, 10, 6).scale(len, len * .26, len * .12), fishM); f.add(b);
    const tl = new THREE.Mesh(new THREE.ConeGeometry(len * .14, len * .22, 4).rotateZ(Math.PI / 2).scale(1, 1, .2).translate(-len * .55, 0, 0), finM); f.add(tl); f.userData.body = b; return f; };
  const wickerM = fam('ship_bamboo', { m: .5, tint: '#b8a078' });
  const bronzeM = fam('rust', { m: .5, metal: .9, tint: '#d0a060', rough: .6 });
  const chartTex = (() => { const c = document.createElement('canvas'); c.width = 768; c.height = 576; const x = c.getContext('2d'), W2 = 768, H2 = 576;
    const gr = x.createRadialGradient(W2 / 2, H2 / 2, 80, W2 / 2, H2 / 2, 520); gr.addColorStop(0, '#e2cfa2'); gr.addColorStop(1, '#a8885a'); x.fillStyle = gr; x.fillRect(0, 0, W2, H2);
    for (let k = 0; k < 4000; k++) { x.fillStyle = `rgba(${90 + Math.random() * 60},${70 + Math.random() * 40},40,${Math.random() * .06})`; x.fillRect(Math.random() * W2, Math.random() * H2, 1 + Math.random() * 3, 1 + Math.random() * 3); }
    x.strokeStyle = 'rgba(80,60,40,.25)'; x.lineWidth = 1; for (let k = 1; k < 8; k++) { x.beginPath(); x.moveTo(k * W2 / 8, 0); x.lineTo(k * W2 / 8, H2); x.stroke(); } for (let k = 1; k < 6; k++) { x.beginPath(); x.moveTo(0, k * H2 / 6); x.lineTo(W2, k * H2 / 6); x.stroke(); }
    const isle = (cx, cy, r) => { x.beginPath(); for (let a = 0; a <= 64; a++) { const t = a / 64 * 6.283, rr = r * (1 + .25 * Math.sin(t * 3 + cx) + .12 * Math.sin(t * 7 + cy)); x.lineTo(cx + Math.cos(t) * rr, cy + Math.sin(t) * rr * .7); } x.closePath(); x.fillStyle = 'rgba(150,118,70,.55)'; x.fill(); x.strokeStyle = '#4a3420'; x.lineWidth = 2; x.stroke();
      for (let k = 1; k < 3; k++) { x.beginPath(); for (let a = 0; a <= 64; a++) { const t = a / 64 * 6.283, rr = (r + k * 9) * (1 + .25 * Math.sin(t * 3 + cx) + .12 * Math.sin(t * 7 + cy)); x.lineTo(cx + Math.cos(t) * rr, cy + Math.sin(t) * rr * .7); } x.strokeStyle = 'rgba(74,52,32,.3)'; x.lineWidth = 1; x.stroke(); } };
    isle(190, 170, 70); isle(470, 340, 95); isle(610, 130, 40); isle(280, 440, 38);
    x.setLineDash([8, 6]); x.strokeStyle = '#8a2a1a'; x.lineWidth = 2.5; x.beginPath(); x.moveTo(210, 230); x.bezierCurveTo(300, 300, 360, 260, 420, 300); x.stroke(); x.setLineDash([]);
    x.save(); x.translate(640, 470); x.strokeStyle = '#4a3420'; x.fillStyle = '#4a3420'; x.lineWidth = 1.5; x.beginPath(); x.arc(0, 0, 46, 0, 6.283); x.stroke(); for (let k = 0; k < 8; k++) { x.rotate(Math.PI / 4); x.beginPath(); x.moveTo(0, -(k % 2 ? 30 : 58)); x.lineTo(6, 0); x.lineTo(-6, 0); x.closePath(); k % 2 ? x.stroke() : x.fill(); } x.restore();
    const t2 = new THREE.CanvasTexture(c); t2.colorSpace = THREE.SRGBColorSpace; t2.anisotropy = 8; return t2; })();
  const catFur = new THREE.MeshStandardMaterial({ color: '#c8782e', roughness: .95 }), catW = new THREE.MeshStandardMaterial({ color: '#efe4d0', roughness: .95 }), catEye = new THREE.MeshBasicMaterial({ color: '#c8e040' });
  function catModel() { const c = new THREE.Group(), body = new THREE.Group(); c.add(body);
    body.add(mesh(new THREE.SphereGeometry(.1, 10, 7).scale(1.6, .95, .9).translate(0, .16, 0), catFur)); body.add(mesh(new THREE.SphereGeometry(.07, 8, 6).scale(1.2, .8, .9).translate(.06, .13, 0), catW));
    const head = new THREE.Group(); head.position.set(.17, .26, 0); body.add(head); head.add(mesh(new THREE.SphereGeometry(.072, 10, 8).scale(1, .9, 1.05), catFur)); head.add(mesh(new THREE.SphereGeometry(.04, 8, 6).scale(1, .7, 1).translate(.05, -.02, 0), catW));
    for (const sd of [-1, 1]) { head.add(mesh(new THREE.ConeGeometry(.03, .06, 4).translate(-.01, .08, sd * .04), catFur)); const e = new THREE.Mesh(new THREE.SphereGeometry(.011, 5, 4), catEye); e.position.set(.06, .015, sd * .03); head.add(e); }
    const legs = []; for (const [x, z] of [[.1, -.05], [.1, .05], [-.1, -.05], [-.1, .05]]) { const l = mesh(new THREE.CylinderGeometry(.018, .016, .12, 5).translate(0, -.06, 0), x > 0 ? catW : catFur); l.position.set(x, .12, z); body.add(l); legs.push(l); }
    const tail = new THREE.Group(); tail.position.set(-.15, .18, 0); body.add(tail); tail.add(tube([[0, 0, 0], [-.08, .06, 0], [-.12, .18, .02], [-.1, .28, .05]], .018, catFur));
    c.userData = { body, head, legs, tail }; return c; }

  // 밧줄 한 가닥(두 점 사이 가는 관): 질감이 길이를 따라 감긴다
  const stay = (a, b, r = .011) => { const t2 = new THREE.Mesh(new THREE.TubeGeometry(new THREE.LineCurve3(new THREE.Vector3(...a), new THREE.Vector3(...b)), 1, r, 5), ropeM); t2.castShadow = true; return t2; };
  const sailM = sailMat('#efe6d6'), penM = new THREE.MeshStandardMaterial({ color: '#8e2a24', roughness: .9, side: THREE.DoubleSide });
  function makeRig() {
    const rig = new THREE.Group();
    rig.add(mesh(new THREE.CylinderGeometry(.055, .085, 3.4, 12).translate(0, 1.75, 0), poleM));                          // 돛대
    rig.add(mesh(new THREE.CylinderGeometry(.035, .045, 2.1, 10).rotateZ(Math.PI / 2).translate(0, 3.3, .07), poleM));    // 활대
    rig.add(mesh(new THREE.CylinderGeometry(.075, .075, .1, 10).translate(0, 3.3, .0), SM.beam));                         // 활대 걸이
    for (const sd of [-1, 1]) rig.add(stay([sd * 1.0, 3.3, .08], [sd * .97, 3.28, .1], .016));                            // 활대 끝 매듭
    const sailGeo = new THREE.PlaneGeometry(1.9, 2.2, 12, 12); sailGeo.translate(0, -1.1, 0);
    { const uv = sailGeo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 1.9 / 2, uv.getY(i) * 2.2 / 2); }   // 돛천 한 장 = 2m
    const sail = new THREE.Mesh(sailGeo, sailM); sail.position.set(0, 3.3, .1); sail.castShadow = true; sail.receiveShadow = true; sail.userData.noRegrain = true; rig.add(sail);
    const penGeo = new THREE.PlaneGeometry(.7, .14, 8, 1); { const P = penGeo.attributes.position; for (let i = 0; i < P.count; i++) P.setY(i, P.getY(i) * (1 - (P.getX(i) + .35) / .7 * .75)); } penGeo.translate(.35, 0, 0);
    const pennant = new THREE.Mesh(penGeo, penM); pennant.position.set(0, 3.5, 0); pennant.castShadow = true; rig.add(pennant); rig.add(mesh(new THREE.CylinderGeometry(.012, .012, .3, 5).translate(0, 3.45, 0), poleM));
    rig.visible = false;
    return { rig, sailGeo, sailBase: Float32Array.from(sailGeo.attributes.position.array), penGeo, penBase: Float32Array.from(penGeo.attributes.position.array), pennant };
  }
  function model(it) {
    const g = new THREE.Group(), T = it.t;
    if (T === 'mast') {   // 돛을 내리면 돛대가 갑판 아래로 접힌다: 칸에는 돛대 받침과 감긴 밧줄만
      g.add(box(.3, .1, .3, deckM[0])); g.add(cyl(.09, .1, .2, 8, logM)); const c = coil(.17, ropeM); c.position.set(.24, 0, .24); c.scale.setScalar(.8); g.add(c);
      const R = makeRig(); g.add(R.rig); it.R = R; api.masts.push(it);
    } else if (T === 'helm') {   // 고물 끝에 매단 키판과 앞으로 뻗은 키손잡이
      const H = HULLS[SH.hull], ex = H.stern * (['keel', 'barge', 'junk', 'iron'].includes(SH.hull) ? 1 : .55), dY = H.deckY, zp = -.42 - ex, bh = .95 + dY;
      const post = cyl(.06, .07, .55 + dY * .5, 6, logM); post.position.set(0, -.05, zp); g.add(post);
      const blade = mesh(new THREE.BoxGeometry(.06, bh, .42).translate(0, .15 - bh / 2 - dY * .5 + .03, zp - .2), deckM[1]); g.add(blade);
      for (const y of [.05, .32]) { const p = mesh(new THREE.BoxGeometry(.1, .05, .26).translate(0, y, zp - .08), ironM); g.add(p); }
      const tl = .9 + ex, tiller = new THREE.Group(); tiller.position.set(0, .5, zp); tiller.add(mesh(new THREE.CylinderGeometry(.03, .04, tl, 6).rotateX(Math.PI / 2 - .12).translate(0, .05, tl / 2 - .03), logM)); g.add(tiller); it.tiller = tiller; api.helm = it;
    } else if (T === 'anchor') {   // 나무 갈고리에 묶은 닻돌과 사린 닻줄
      const st = mesh(new THREE.DodecahedronGeometry(.17, 0).scale(1, .75, 1.15).translate(-.12, .15, 0), stoneM); g.add(st);
      const sh = mesh(new THREE.BoxGeometry(.06, .06, .7).translate(-.12, .14, .0), logM); sh.rotation.z = .1; g.add(sh);
      for (const s of [-1, 1]) { const fl = mesh(new THREE.BoxGeometry(.05, .05, .3).rotateY(s * .7).translate(-.12 + s * .1, .1, .3), logM); g.add(fl); }
      const c = coil(.2, ropeM); c.position.set(.2, 0, -.05); g.add(c);
    } else if (T === 'planter') {
      g.add(box(.86, .24, .78, deckM[2])); g.add(mesh(new THREE.BoxGeometry(.74, .04, .66).translate(0, .26, 0), plotM));
      it.sprouts = []; for (let k = 0; k < 4; k++) { const s = potPlant(k + it.i * 3 + it.j); s.position.set(-.18 + (k % 2) * .36 + (h2(k, it.i, 8) - .5) * .06, .27, -.17 + Math.floor(k / 2) * .34); s.rotation.y = (h2(k, it.j, 9) - .5) * .5; g.add(s); it.sprouts.push(s); }
      it.tubers = []; for (let k = 0; k < 6; k++) { const tb = mesh(new THREE.SphereGeometry(.05, 6, 4).scale(1.3, .75, 1), tuberM); tb.position.set((h2(k, 1, it.i + 3) - .5) * .6, .275, (h2(k, 2, it.j + 3) - .5) * .5); tb.rotation.y = h2(k, 3, 4) * 6; tb.visible = false; g.add(tb); it.tubers.push(tb); }
      it.c = it.c || { st: 0, t: 0 }; api.planters.push(it);
    } else if (T === 'bigplot' || T === 'greenhouse') {   // 큰 밭(2×2)·온실: 감자 아홉 포기. 온실은 나무틀과 유리
      const big = T === 'bigplot', w = 1.82, d = 1.76; g.add(box(w, .24, d, deckM[2])); g.add(mesh(new THREE.BoxGeometry(w - .14, .04, d - .14).translate(0, .26, 0), plotM));
      for (let k = 0; k < 2; k++) g.add(mesh(new THREE.BoxGeometry(.04, .02, d - .2).translate(-.3 + k * .6, .285, 0), plotM));
      it.sprouts = []; for (let k = 0; k < 9; k++) { const s = potPlant(k + it.i * 5 + it.j); s.position.set(-.58 + (k % 3) * .58 + (h2(k, it.i, 8) - .5) * .08, .27, -.56 + Math.floor(k / 3) * .56); s.rotation.y = (h2(k, it.j, 9) - .5) * .5; g.add(s); it.sprouts.push(s); }
      it.tubers = []; for (let k = 0; k < 14; k++) { const tb = mesh(new THREE.SphereGeometry(.05, 6, 4).scale(1.3, .75, 1), tuberM); tb.position.set((h2(k, 1, it.i + 3) - .5) * 1.5, .275, (h2(k, 2, it.j + 3) - .5) * 1.4); tb.visible = false; g.add(tb); it.tubers.push(tb); }
      it.mult = big ? 3 : 2; it.speed = big ? 1 : 1.6; it.c = it.c || { st: 0, t: 0 }; api.planters.push(it);
      if (!big) { const H2 = 1.5, R = .55; for (const [x, z] of [[-.9, -.86], [.9, -.86], [-.9, .86], [.9, .86]]) g.add(mesh(new THREE.BoxGeometry(.06, H2, .06).translate(x, H2 / 2 + .2, z), deckM[0]));
        for (const z of [-.86, .86]) g.add(mesh(new THREE.BoxGeometry(1.86, .06, .06).translate(0, H2 + .2, z), deckM[0]));
        for (const sd of [-1, 1]) { const rf = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 1.86).rotateX(-Math.PI / 2).rotateZ(sd * .62), glassPaneM); rf.position.set(sd * .41, H2 + .2 + R * .55, 0); rf.renderOrder = 3; g.add(rf);
          const rb = mesh(new THREE.BoxGeometry(1.02, .05, .05).rotateZ(sd * .62).translate(sd * .41, H2 + .2 + R * .55, 0), deckM[0]); for (const z of [-.86, 0, .86]) { const r2 = rb.clone(); r2.position.z = z; g.add(r2); } }
        g.add(mesh(new THREE.BoxGeometry(.06, .06, 1.86).translate(0, H2 + .2 + R * 1.1, 0), deckM[0]));
        for (const [w2, x, z, ry] of [[1.86, 0, .88, 0], [1.86, 0, -.88, 0], [1.72, .92, 0, Math.PI / 2], [1.72, -.92, 0, Math.PI / 2]]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(w2, H2 - .3), glassPaneM); p.position.set(x, .2 + .3 + (H2 - .3) / 2, z); p.rotation.y = ry; p.renderOrder = 3; g.add(p); } }
    } else if (T === 'compost') {   // 틈이 벌어진 판자 상자에 검은 퇴비와 풀
      for (let k = 0; k < 4; k++) for (const sd of [-1, 1]) { g.add(mesh(new THREE.BoxGeometry(.7, .1, .04).translate(0, .08 + k * .14, sd * .33), deckM[k % 3])); g.add(mesh(new THREE.BoxGeometry(.04, .1, .66).translate(sd * .33, .08 + k * .14, 0), deckM[(k + 1) % 3])); }
      for (const [x, z] of [[-.33, -.33], [.33, -.33], [-.33, .33], [.33, .33]]) g.add(mesh(new THREE.BoxGeometry(.06, .62, .06).translate(x, .31, z), deckM[0]));
      g.add(mesh(new THREE.SphereGeometry(.34, 10, 6, 0, 6.283, 0, Math.PI / 2).scale(.95, .5, .95).translate(0, .45, 0), plotM));
      for (let k = 0; k < 4; k++) { const gr = potPlant(k); setPlant(gr, 4); gr.scale.setScalar(.5); gr.position.set((h2(k, 1, 70) - .5) * .4, .55, (h2(k, 2, 70) - .5) * .4); g.add(gr); }
    } else if (T === 'coop') {   // 경사 지붕 닭장, 횃대, 닭 세 마리(모이를 쪼는 동작)
      g.add(box(1.2, .5, .7, deckM[1])); g.position.y; const rf = mesh(new THREE.BoxGeometry(1.36, .05, .9).translate(0, .62, 0), deckM[0]); rf.rotation.x = .18; g.add(rf);
      const door = new THREE.Mesh(new THREE.PlaneGeometry(.22, .26), new THREE.MeshStandardMaterial({ color: '#120a06' })); door.position.set(-.3, .2, .352); g.add(door); g.add(mesh(new THREE.BoxGeometry(.24, .03, .4).translate(-.3, .04, .55), deckM[2]));
      for (let k = 0; k < 6; k++) { const st = new THREE.Mesh(new THREE.CylinderGeometry(.004, .004, .2, 3), new THREE.MeshStandardMaterial({ color: '#c8b070' })); st.position.set(-.5 + h2(k, 1, 71) * 1, .04, .4 + h2(k, 2, 71) * .2); st.rotation.z = 1.4; g.add(st); }
      it.hens = []; for (let k = 0; k < 3; k++) { const hen = new THREE.Group(), wht = k === 1; hen.add(mesh(new THREE.SphereGeometry(.09, 8, 6).scale(1.25, .9, .9), wht ? henW : henB)); const hd = new THREE.Group(); hd.position.set(.09, .07, 0); hen.add(hd);
        hd.add(mesh(new THREE.SphereGeometry(.045, 6, 5), wht ? henW : henB)); hd.add(mesh(new THREE.ConeGeometry(.015, .04, 4).rotateZ(-Math.PI / 2).translate(.055, -.005, 0), beakM)); hd.add(mesh(new THREE.BoxGeometry(.04, .03, .01).translate(.01, .045, 0), combM));
        hen.add(mesh(new THREE.ConeGeometry(.05, .1, 5).rotateZ(Math.PI / 2 + .6).translate(-.12, .05, 0), wht ? henW : henB));
        for (const sd of [-1, 1]) hen.add(mesh(new THREE.CylinderGeometry(.008, .008, .08, 3).translate(0, -.1, sd * .03), beakM));
        hen.position.set(.15 + k * .22 - .3, .14, .5 + (k % 2) * .08); hen.rotation.y = -1.2 + k * 1.1; g.add(hen); it.hens.push({ hen, hd }); }
      it.c = it.c || { feed: 0, eggs: 0, t: 0 }; api.coops.push(it);
    } else if (T === 'sapling') {   // 큰 토분에 심은 야자: 자라면서 키가 크고, 다 자라면 코코넛이 열린다
      const pot = mesh(new THREE.CylinderGeometry(.3, .22, .4, 12).translate(0, .2, 0), clayM); g.add(pot); g.add(mesh(new THREE.CylinderGeometry(.28, .28, .03, 12).translate(0, .38, 0), plotM));
      const tree = new THREE.Group(); tree.position.y = .38; g.add(tree); const tr = []; for (let k = 0; k <= 6; k++) tr.push([Math.sin(k * .5) * .05 + k * .015, k * .3, 0]); tree.add(tube(tr, .045, logM));
      const crown = new THREE.Group(); crown.position.set(tr[6][0], 1.8, 0); tree.add(crown); for (let k = 0; k < 7; k++) { const fr = new THREE.Mesh(new THREE.PlaneGeometry(.9, .2, 4, 1).translate(.45, 0, 0), frondM); const P = fr.geometry.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i); P.setY(i, P.getY(i) - x * x * .5); } fr.geometry.computeVertexNormals(); fr.rotation.set(0, k / 7 * 6.283, -.2); fr.castShadow = true; crown.add(fr); }
      it.nuts = []; for (let k = 0; k < 3; k++) { const n = mesh(new THREE.SphereGeometry(.07, 7, 5), nutM); n.position.set(Math.cos(k * 2.1) * .1, -.1, Math.sin(k * 2.1) * .1); n.visible = false; crown.add(n); it.nuts.push(n); }
      it.tree = tree; it.c = it.c || { g: 0, n: 0, t: 0 }; api.saplings.push(it);
    } else if (T === 'flower') {   // 토분에 핀 꽃 무더기
      g.add(mesh(new THREE.CylinderGeometry(.24, .18, .3, 10).translate(0, .15, 0), clayM)); g.add(mesh(new THREE.CylinderGeometry(.22, .22, .02, 10).translate(0, .29, 0), plotM));
      for (let k = 0; k < 5; k++) { const f = flowerPlant(['#c83848', '#e8b828', '#8060c8'][k % 3], k); f.position.set((h2(k, 1, 72) - .5) * .25, .3, (h2(k, 2, 72) - .5) * .25); f.rotation.y = h2(k, 3, 72) * 3; g.add(f); }
    } else if (T === 'hive') {   // 받침 위의 층층 벌통, 드나드는 벌
      g.add(mesh(new THREE.BoxGeometry(.5, .2, .5).translate(0, .1, 0), deckM[0])); for (let k = 0; k < 3; k++) g.add(mesh(new THREE.BoxGeometry(.46, .2, .42).translate(0, .3 + k * .21, 0), k % 2 ? hiveM2 : hiveM));
      g.add(mesh(new THREE.BoxGeometry(.54, .05, .5).translate(0, .95, 0), deckM[1])); g.add(mesh(new THREE.BoxGeometry(.16, .025, .02).translate(0, .22, .215), new THREE.MeshStandardMaterial({ color: '#0a0604' })));
      it.bees = [...Array(6)].map(() => { const b = new THREE.Mesh(new THREE.SphereGeometry(.012, 4, 3), beeM); g.add(b); return b; });
      it.c = it.c || { h: 0, t: 0 }; api.hives.push(it);
    } else if (T === 'catcher') {
      g.add(barrel(.2, .5)); const cloth = new THREE.Mesh(new THREE.ConeGeometry(.42, .3, 12, 1, true).rotateX(Math.PI), real('linen', { m: .4, tint: '#c8b48a', both: true })); cloth.castShadow = true; cloth.userData.noRegrain = true; cloth.position.y = .66; g.add(cloth);
      for (let k = 0; k < 4; k++) { const st = new THREE.Mesh(new THREE.CylinderGeometry(.02, .02, .8, 4), logM); const a = k * Math.PI / 2 + .78; st.position.set(Math.cos(a) * .36, .4, Math.sin(a) * .36); g.add(st); }
      it.c = it.c || { w: 0, t: 0 }; api.catchers.push(it);
    } else if (T === 'tent') {   // 기울게 친 방수포: 뒤는 높고 앞은 낮다, 안쪽에 자루
      const tarp = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.12).rotateX(-Math.PI / 2 + .55), tarpM); tarp.position.set(0, 1.05, 0); tarp.castShadow = true; tarp.receiveShadow = true; g.add(tarp);
      for (const [x, z, hgt] of [[-.8, -.45, 1.38], [.8, -.45, 1.38], [-.8, .45, .78], [.8, .45, .78]]) { const p = cyl(.035, .04, hgt, 5, logM); p.position.set(x, .08, z); g.add(p); }
      const sack = box(.42, .3, .34, sackM); sack.position.set(-.3, .02, -.15); sack.rotation.y = .3; g.add(sack);
      const b2 = box(.32, .22, .3, sackM); b2.position.set(.2, .02, -.2); b2.rotation.y = -.2; g.add(b2);
    } else if (T === 'lamp') {   // 기둥과 팔, 팔 끝에 흔들리는 등
      g.add(mesh(new THREE.CylinderGeometry(.045, .065, 2.1, 10).translate(.25, 1.1, -.2), poleM));
      g.add(mesh(new THREE.CylinderGeometry(.03, .035, .55, 8).rotateZ(Math.PI / 2).translate(.02, 2.0, -.2), poleM)); g.add(stay([-.2, 2.0, -.2], [-.2, 1.93, -.2], .008));
      const lb = lanternProp(); const base = new THREE.Vector3(-.2, 1.77, -.2); lb.position.copy(base); g.add(lb); const lg = glow('#ffb860', 1.3, 1.1); lg.position.copy(base); g.add(lg);
      it.L = { box: lb, glow: lg, base }; api.lamps.push(it);
    } else if (T === 'hearth') {   // 모래를 깐 돌 화덕: 둘레 돌, 엇갈린 장작, 불꽃과 연기
      g.add(box(.78, .16, .78, stoneM)); g.add(mesh(new THREE.BoxGeometry(.6, .03, .6).translate(0, .17, 0), sandM));
      for (let k = 0; k < 9; k++) { const a = k / 9 * 6.283, st = mesh(pebble(.075 + h2(k, 1, 30) * .03, k), stoneM); st.position.set(Math.cos(a) * .26, .22, Math.sin(a) * .26); st.rotation.set(h2(k, 2, 31) * 3, h2(k, 3, 31) * 3, 0); g.add(st); }
      for (let k = 0; k < 3; k++) { const lg = new THREE.Mesh(new THREE.CylinderGeometry(.03, .035, .36, 6).rotateZ(Math.PI / 2 - .35), [logM, capM, capM]); lg.rotation.y = k * 2.1; lg.position.y = .25; lg.castShadow = true; g.add(lg); }
      const ember = new THREE.Mesh(new THREE.CircleGeometry(.14, 10).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#1a0c06', emissive: '#ff5a10', emissiveIntensity: 0, roughness: 1 })); ember.position.y = .2; g.add(ember);
      const fl = [0, 1, 2].map(k => { const f = new THREE.Mesh(new THREE.ConeGeometry(.07 - k * .015, .3 - k * .06, 6, 1, true).translate(0, .15, 0), new THREE.MeshBasicMaterial({ color: k ? '#ffd27a' : '#ff8a2a', transparent: true, opacity: .85, depthWrite: false, side: THREE.DoubleSide })); f.position.set((k - 1) * .05, .22, (k % 2) * .04); g.add(f); return f; });
      const fg = glow('#ff9a40', 1.3, 1.6); fg.position.y = .4; g.add(fg);
      const smoke = [...Array(6)].map((_, k) => { const sp = glow('#8a8090', .5, .5); sp.material = sp.material.clone(); sp.material.blending = THREE.NormalBlending; sp.material.opacity = 0; g.add(sp); return sp; });
      it.fire = { ember, fl, fg, smoke }; it.c = it.c || { fuel: 0 }; api.hearths.push(it);
    } else if (T === 'still') {   // 구리 솥과 돔 뚜껑, 나선 냉각관, 받이 통
      const pot = mesh(new THREE.CylinderGeometry(.2, .16, .28, 12).translate(-.12, .26, 0), copperM); g.add(pot); g.add(mesh(new THREE.SphereGeometry(.2, 12, 6, 0, 6.283, 0, Math.PI / 2).translate(-.12, .4, 0), copperM));
      g.add(mesh(new THREE.BoxGeometry(.46, .12, .46).translate(-.12, .06, 0), stoneM));
      const hel = []; for (let k = 0; k <= 40; k++) { const a = k / 40 * 6.283 * 2.5; hel.push([.18 + Math.cos(a) * .09, .5 - k / 40 * .32, Math.sin(a) * .09]); } g.add(tube([[-.12, .58, 0], [0, .66, 0], [.14, .56, 0], ...hel], .015, copperM));
      const jug = bucket(.22); jug.position.set(.2, .0, .12); g.add(jug);
      const steam = [...Array(4)].map(() => { const sp = glow('#d8d4e0', .35, .5); sp.material = sp.material.clone(); sp.material.blending = THREE.NormalBlending; sp.material.opacity = 0; g.add(sp); return sp; });
      it.steam = steam; it.c = it.c || { w: 0, t: 0 }; api.stills.push(it);
    } else if (T === 'hammock') {   // 양 끝 기둥 사이에 처진 줄무늬 천
      for (const x of [-.85, .85]) { g.add(cyl(.04, .05, 1.15, 6, logM).translateX(x)); }
      const N = 12, geo = new THREE.PlaneGeometry(1.4, .62, N, 3).rotateX(-Math.PI / 2), P = geo.attributes.position;
      for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i), u = x / .7; P.setY(i, .62 - .34 * (1 - u * u) + .1 * Math.pow(Math.abs(z) / .31, 2) * (1 - u * u * .5)); P.setZ(i, z * (.45 + .55 * (1 - Math.pow(Math.abs(u), 3)))); }
      geo.computeVertexNormals(); const sl = new THREE.Mesh(geo, hamM); sl.castShadow = sl.receiveShadow = true; g.add(sl);
      for (const s2 of [-1, 1]) { const pts = []; for (const dz of [-.12, 0, .12]) pts.push(s2 * .7, .62, dz * .6, s2 * .84, 1.0, 0); for (let q = 0; q < pts.length; q += 6) g.add(stay(pts.slice(q, q + 3), pts.slice(q + 3, q + 6), .008)); }
      const pil = mesh(new THREE.SphereGeometry(.12, 8, 5).scale(1.4, .55, 1).translate(-.42, .38, 0), sackM); g.add(pil);
    } else if (T === 'bench') {   // 두꺼운 상판, 다리, 바이스, 톱과 망치, 대팻밥
      g.add(mesh(new THREE.BoxGeometry(1.7, .09, .66).translate(0, .78, 0), deckM[2]));
      for (const [x, z] of [[-.75, -.26], [.75, -.26], [-.75, .26], [.75, .26]]) g.add(mesh(new THREE.BoxGeometry(.09, .74, .09).translate(x, .37, z), deckM[0]));
      g.add(mesh(new THREE.BoxGeometry(1.5, .05, .08).translate(0, .25, .26), deckM[0])); g.add(mesh(new THREE.BoxGeometry(1.5, .05, .08).translate(0, .25, -.26), deckM[0]));
      g.add(mesh(new THREE.BoxGeometry(.16, .14, .2).translate(.72, .89, .2), ironM)); g.add(mesh(new THREE.CylinderGeometry(.012, .012, .3, 5).rotateZ(Math.PI / 2).translate(.72, .9, .34), ironM));
      g.add(mesh(new THREE.BoxGeometry(.5, .01, .12).translate(-.3, .835, .08), ironM)); g.add(mesh(new THREE.BoxGeometry(.14, .05, .05).translate(-.6, .85, .08), deckM[1]));
      g.add(mesh(new THREE.CylinderGeometry(.015, .015, .28, 5).rotateZ(Math.PI / 2).translate(.1, .85, -.15), deckM[1])); g.add(mesh(new THREE.BoxGeometry(.05, .06, .12).translate(.26, .86, -.15), ironM));
      const pl = mesh(new THREE.BoxGeometry(.7, .04, .18).translate(-.1, .845, -.05), deckM[2]); pl.rotation.y = .1; g.add(pl);
      for (let k = 0; k < 7; k++) { const sv = new THREE.Mesh(new THREE.TorusGeometry(.03, .008, 3, 6, 4), shavM); sv.position.set((h2(k, 1, 50) - .5) * 1.2, .02, (h2(k, 2, 50) - .5) * .5); sv.rotation.set(Math.PI / 2, 0, h2(k, 3, 50) * 6); g.add(sv); }
    } else if (T === 'repair') {   // 톱질 받침, 쌓인 판자, 나무 메, 타르 통
      for (const x of [-.25, .25]) for (const s2 of [-1, 1]) { const lg = mesh(new THREE.BoxGeometry(.05, .5, .05).translate(0, .25, 0), deckM[0]); lg.position.set(x, 0, s2 * .1); lg.rotation.x = -s2 * .3; g.add(lg); }
      g.add(mesh(new THREE.BoxGeometry(.7, .06, .08).translate(0, .48, 0), deckM[0]));
      for (let k = 0; k < 3; k++) { const p = mesh(new THREE.BoxGeometry(.85, .035, .16).translate(0, .53 + k * .036, 0), deckM[k % 3]); p.rotation.y = (k - 1) * .06; g.add(p); }
      const tar = cyl(.1, .1, .2, 10, tarM); tar.position.set(.28, 0, .3); g.add(tar); g.add(mesh(new THREE.CircleGeometry(.09, 10).rotateX(-Math.PI / 2).translate(.28, .201, .3), new THREE.MeshStandardMaterial({ color: '#050404', roughness: .2 })));
      const mal = new THREE.Group(); mal.add(mesh(new THREE.CylinderGeometry(.06, .06, .18, 8).rotateZ(Math.PI / 2), deckM[1])); mal.add(mesh(new THREE.CylinderGeometry(.015, .015, .32, 5).translate(0, .0, 0).rotateX(Math.PI / 2).translate(0, 0, .16), deckM[2])); mal.position.set(-.3, .06, .3); mal.rotation.y = .6; g.add(mal);
    } else if (T === 'medkit') {   // 약초 묶음과 약병이 든 뚜껑 열린 나무 상자
      g.add(box(.6, .32, .42, deckM[2])); const lid = box(.6, .03, .42, deckM[1]); lid.position.set(0, .32, -.21); lid.rotation.x = -1.2; lid.position.z = -.21; g.add(lid);
      for (let k = 0; k < 5; k++) { const b = mesh(new THREE.CylinderGeometry(.035, .04, .14 + h2(k, 1, 60) * .06, 7).translate(-.2 + k * .1, .38, .05), glassM[k % 3]); g.add(b); g.add(mesh(new THREE.CylinderGeometry(.018, .018, .03, 5).translate(-.2 + k * .1, .47 + h2(k, 1, 60) * .03, .05), corkM)); }
      for (let k = 0; k < 3; k++) { const hb = new THREE.Mesh(new THREE.ConeGeometry(.05, .26, 5).rotateZ(Math.PI / 2 + .2), herbM); hb.position.set(-.12 + k * .12, .36, -.1); hb.rotation.y = k * .4; hb.castShadow = true; g.add(hb); }
    } else if (T === 'searchlight') {   // 받침대 위에서 도는 쇠 등갓과 렌즈
      g.add(cyl(.05, .07, .9, 6, ironM)); g.add(mesh(new THREE.BoxGeometry(.3, .06, .3).translate(0, .02, 0), deckM[0]));
      const head = new THREE.Group(); head.position.y = .95; g.add(head);
      head.add(mesh(new THREE.CylinderGeometry(.16, .13, .34, 12).rotateX(Math.PI / 2), ironM));
      const lens = new THREE.Mesh(new THREE.CircleGeometry(.145, 14), new THREE.MeshStandardMaterial({ color: '#fff2c8', emissive: '#fff0c0', emissiveIntensity: 3 })); lens.position.z = .171; head.add(lens);
      const lg = glow('#fff0c8', 1.1, 1.4); lg.position.z = .25; head.add(lg); for (const sd of [-1, 1]) head.add(mesh(new THREE.BoxGeometry(.03, .12, .06).translate(sd * .17, -.06, 0), ironM));
      it.head = head; it.lens = lens; api.lights.push(it);
    } else if (T === 'rod') {   // 높은 쇠막대, 끝은 뾰족, 구리선이 갑판 아래로
      g.add(mesh(new THREE.BoxGeometry(.24, .1, .24).translate(0, .05, 0), stoneM)); g.add(cyl(.022, .03, 3.6, 6, ironM)); g.add(mesh(new THREE.ConeGeometry(.035, .22, 6).translate(0, 3.7, 0), copperM));
      for (const y of [.9, 2.0, 3.0]) g.add(mesh(new THREE.TorusGeometry(.045, .012, 4, 8).rotateX(Math.PI / 2).translate(0, y, 0), copperM));
      g.add(tube([[.03, 3.5, 0], [.05, 2.0, .02], [.06, .4, .02], [.15, .08, .12], [.3, .02, .35]], .012, copperM));
    } else if (T === 'cannon') {   // 실사 함포(바퀴 달린 포가): 이 칸에서 +z 쪽으로 겨눔. 모델이 오기 전에는 단순한 포가와 포신
      const ph = new THREE.Group(); ph.add(mesh(new THREE.BoxGeometry(.4, .2, .6).translate(0, .1, 0), deckM[0])); ph.add(mesh(new THREE.CylinderGeometry(.07, .1, .8, 12).rotateX(Math.PI / 2).translate(0, .3, .1), castM));
      g.add(swapIn(holderOf(ph), 'cannon_01', m => { m.traverse(o => { if (/ball_0[23]/.test(o.name)) o.visible = false; }); fitBox(m, .98); m.position.z -= .05; }));
      for (let k = 0; k < 3; k++) g.add(mesh(new THREE.SphereGeometry(.055, 12, 8).translate(.3 + (k % 2) * .06, .055, -.34 + k * .08), castM));
      const c = coil(.09, ropeM); c.position.set(-.26, 0, -.3); c.scale.setScalar(.7); g.add(c);
    } else if (T === 'harpoon') {   // 회전대 위의 큰 쇠뇌: 활대, 시위, 걸린 작살
      g.add(cyl(.08, .1, .45, 8, deckM[0])); const hd2 = new THREE.Group(); hd2.position.y = .5; g.add(hd2);
      hd2.add(mesh(new THREE.BoxGeometry(.1, .08, .9).translate(0, 0, .1), deckM[1]));
      const bow = tube([[-.5, .02, .34], [-.25, .02, .48], [0, .02, .52], [.25, .02, .48], [.5, .02, .34]], .025, deckM[0]); hd2.add(bow);
      hd2.add(stay([-.5, .02, .34], [0, .03, -.2], .006), stay([0, .03, -.2], [.5, .02, .34], .006));
      hd2.add(mesh(new THREE.CylinderGeometry(.015, .015, 1.1, 5).rotateX(Math.PI / 2).translate(0, .07, .25), ironM)); hd2.add(mesh(new THREE.ConeGeometry(.04, .14, 4).rotateX(Math.PI / 2).translate(0, .07, .85), ironM));
      hd2.add(mesh(new THREE.BoxGeometry(.04, .2, .04).translate(0, -.08, -.32), deckM[0]));
    } else if (T === 'shield') {   // 쇠테를 두른 판자 방패 벽, 뒤에 버팀목
      const sh = new THREE.Group(); sh.position.set(0, 0, .3); g.add(sh);
      for (let k = 0; k < 4; k++) sh.add(mesh(new THREE.BoxGeometry(.21, .95 - Math.abs(k - 1.5) * .05, .06).translate(-.33 + k * .22, .47, 0), deckM[k % 3]));
      for (const y of [.18, .8]) sh.add(mesh(new THREE.BoxGeometry(.92, .05, .075).translate(0, y, 0), ironM));
      for (let k = 0; k < 8; k++) sh.add(mesh(new THREE.SphereGeometry(.018, 5, 4).translate(-.4 + (k % 4) * .27, k < 4 ? .18 : .8, .04), ironM));
      const br = mesh(new THREE.BoxGeometry(.05, .8, .05).translate(0, .4, 0), deckM[0]); br.position.set(0, 0, .05); br.rotation.x = .5; g.add(br);
    } else if (T === 'engine') {   // 리벳 박힌 보일러, 불 아궁이, 굴뚝, 플라이휠, 고물 밖으로 나간 축과 스크루
      const bo = mesh(new THREE.CylinderGeometry(.42, .42, 1.1, 16).rotateX(Math.PI / 2).translate(0, .5, .1), castM); g.add(bo);
      for (const z of [-.4, .1, .6]) g.add(mesh(new THREE.TorusGeometry(.43, .02, 4, 18).translate(0, .5, z), ironM));
      g.add(mesh(new THREE.BoxGeometry(.7, .12, 1.3).translate(0, .06, .1), stoneM));
      const door = new THREE.Mesh(new THREE.CircleGeometry(.14, 10), new THREE.MeshStandardMaterial({ color: '#1a0a04', emissive: '#ff5a10', emissiveIntensity: 0 })); door.position.set(0, .42, .66); g.add(door);
      const fun = cyl(.11, .13, 1.3, 10, castM); fun.position.set(0, .85, -.15); g.add(fun); g.add(mesh(new THREE.TorusGeometry(.12, .025, 4, 12).rotateX(Math.PI / 2).translate(0, 2.15, -.15), ironM));
      const fly = new THREE.Group(); fly.position.set(.5, .5, -.2); g.add(fly); fly.add(mesh(new THREE.TorusGeometry(.28, .04, 5, 18).rotateY(Math.PI / 2), castM)); for (let k = 0; k < 4; k++) { const sp = mesh(new THREE.BoxGeometry(.03, .5, .03), ironM); sp.rotation.x = k * Math.PI / 4; fly.add(sp); }
      const H = HULLS[SH.hull], ex = H.stern + .5, sh = mesh(new THREE.CylinderGeometry(.04, .04, ex + .5, 6).rotateX(Math.PI / 2).translate(0, -.15 - H.deckY * .6, -.45 - ex / 2), ironM); g.add(sh);
      const prop = new THREE.Group(); prop.position.set(0, -.15 - H.deckY * .6, -.7 - ex); g.add(prop); for (let k = 0; k < 3; k++) { const bl = mesh(new THREE.BoxGeometry(.06, .3, .02).translate(0, .15, 0), copperM); bl.rotation.z = k * 2.094; bl.rotation.y = .4; prop.add(bl); }
      const smoke = [...Array(8)].map(() => { const sp = glow('#55505a', .6, .6); sp.material = sp.material.clone(); sp.material.blending = THREE.NormalBlending; sp.material.opacity = 0; g.add(sp); return sp; });
      it.eng = { door, fly, prop, smoke }; api.engine = it;
    } else if (T === 'fuel') {   // 장작을 채운 나무 궤와 위에 쌓은 장작
      g.add(box(.62, .36, .5, deckM[0])); for (let k = 0; k < 7; k++) { const lg = new THREE.Mesh(new THREE.CylinderGeometry(.045, .045, .55, 6).rotateZ(Math.PI / 2), [logM, capM, capM]); lg.position.set(0, .4 + Math.floor(k / 4) * .08, -.16 + (k % 4) * .1 + Math.floor(k / 4) * .05); lg.castShadow = true; g.add(lg); }
    } else if (T === 'rack') {   // 두 A자 틀에 건 줄, 널어 둔 생선(마르면 갈색으로 쪼그라든다)
      for (const x of [-.36, .36]) for (const s2 of [-1, 1]) { const lg = mesh(new THREE.BoxGeometry(.05, 1.25, .05).translate(0, .62, 0), logM); lg.position.set(x, 0, s2 * .22); lg.rotation.x = -s2 * .2; g.add(lg); }
      g.add(mesh(new THREE.CylinderGeometry(.03, .03, .86, 6).rotateZ(Math.PI / 2).translate(0, 1.2, 0), logM));
      for (const z of [-.05, .05]) g.add(tube([[-.36, 1.16, z], [0, 1.1, z], [.36, 1.16, z]], .008, ropeM));
      it.fishes = []; for (let k = 0; k < 3; k++) { const f = fishMesh(.55); f.rotation.set(0, Math.PI / 2, -Math.PI / 2); f.position.set(-.22 + k * .22, .96, (k % 2 - .5) * .1); g.add(f); g.add(tube([[-.22 + k * .22, 1.12, (k % 2 - .5) * .1], [-.22 + k * .22, 1.06, (k % 2 - .5) * .1]], .005, ropeM)); it.fishes.push(f); }
      it.c = it.c || { n: 0, t: 0 }; api.racks.push(it);
    } else if (T === 'smoker') {   // 쇠테 두른 통 위에 원뿔 뚜껑과 굴뚝, 앞에 작은 아궁이
      const b = barrel(.25, .62); g.add(b); g.add(mesh(new THREE.ConeGeometry(.29, .2, 12).translate(0, .72, 0), castM)); g.add(cyl(.04, .04, .5, 6, castM).translateY(.78)); g.add(mesh(new THREE.TorusGeometry(.045, .012, 4, 8).rotateX(Math.PI / 2).translate(0, 1.28, 0), ironM));
      const door = new THREE.Mesh(new THREE.PlaneGeometry(.16, .12), new THREE.MeshStandardMaterial({ color: '#140804', emissive: '#ff5a10', emissiveIntensity: 0 })); door.position.set(0, .14, .262); g.add(door);
      for (let k = 0; k < 4; k++) { const lg = new THREE.Mesh(new THREE.CylinderGeometry(.03, .03, .32, 5).rotateZ(Math.PI / 2), [logM, capM, capM]); lg.position.set(.36, .04 + (k > 2 ? .06 : 0), -.1 + (k % 3) * .07); lg.rotation.y = Math.PI / 2; lg.castShadow = true; g.add(lg); }
      const smoke = [...Array(6)].map(() => { const sp = glow('#9a9088', .5, .5); sp.material = sp.material.clone(); sp.material.blending = THREE.NormalBlending; sp.material.opacity = 0; g.add(sp); return sp; });
      it.smoke = smoke; it.door = door; it.c = it.c || { on: 0 }; api.smokers.push(it);
    } else if (T === 'cabin') {   // 세로 판자 벽, 너와 지붕, 반쯤 열린 문과 불 켜진 창, 함석 굴뚝
      const w = 1.72, d = 1.6, h = 1.45;
      for (let k = 0; k < 11; k++) { const x = -w / 2 + .08 + k * (w - .16) / 10; for (const z of [-d / 2, d / 2]) { if (z > 0 && x > -.2 && x < .3) continue; g.add(mesh(new THREE.BoxGeometry(.155, h, .05).translate(x, h / 2, z), deckM[Math.floor(h2(k, z > 0 ? 1 : 2, 80) * 3)])); } }
      for (let k = 0; k < 10; k++) { const z = -d / 2 + .1 + k * (d - .2) / 9; for (const x of [-w / 2, w / 2]) { const pl = mesh(new THREE.BoxGeometry(.05, h, .17).translate(x, h / 2, z), deckM[Math.floor(h2(k, x > 0 ? 3 : 4, 80) * 3)]); g.add(pl); } }
      for (const [x, z] of [[-w / 2, -d / 2], [w / 2, -d / 2], [-w / 2, d / 2], [w / 2, d / 2]]) g.add(mesh(new THREE.BoxGeometry(.1, h + .05, .1).translate(x, (h + .05) / 2, z), logM));
      g.add(mesh(new THREE.BoxGeometry(w - .1, .06, d - .1).translate(0, .03, 0), deckM[0]));
      const dark = new THREE.Mesh(new THREE.PlaneGeometry(.5, 1.12), new THREE.MeshStandardMaterial({ color: '#0e0806', roughness: 1 })); dark.position.set(.05, .56, d / 2 - .02); g.add(dark);
      const leaf = new THREE.Group(); leaf.position.set(-.2, 0, d / 2 + .02); leaf.rotation.y = -.9; g.add(leaf); for (let k = 0; k < 3; k++) leaf.add(mesh(new THREE.BoxGeometry(.165, 1.1, .04).translate(.09 + k * .165, .56, 0), deckM[k % 3])); for (const y of [.25, .85]) leaf.add(mesh(new THREE.BoxGeometry(.5, .07, .05).translate(.25, y, .02), deckM[0]));
      const winM = new THREE.MeshStandardMaterial({ color: '#2a1a0a', emissive: '#ffb060', emissiveIntensity: 1.6 }), win = new THREE.Mesh(new THREE.PlaneGeometry(.42, .34), winM); win.position.set(w / 2 + .03, .9, 0); win.rotation.y = Math.PI / 2; g.add(win);
      for (const [a, b, c2] of [[.5, .05, 0], [.05, .4, 0]]) { const fr = mesh(new THREE.BoxGeometry(.04, b, a).translate(w / 2 + .04, .9, c2), deckM[0]); g.add(fr); }
      const wg = glow('#ffb060', .9, .7); wg.position.set(w / 2 + .1, .9, 0); g.add(wg); it.win = { m: winM, g: wg };
      const roofM2 = fam('roof', { m: 1.2, tint: '#a89888' }), L2 = d / 2 / Math.cos(.55) + .2;
      for (const s2 of [-1, 1]) { const rf = mesh(new THREE.BoxGeometry(w + .36, .07, L2), roofM2); rf.position.set(0, h + d / 4 * Math.tan(.55) + .04, s2 * d / 4); rf.rotation.x = s2 * .55; g.add(rf); }
      for (const x of [-w / 2 - .02, w / 2 + .02]) { const gb = new THREE.Shape(); gb.moveTo(-d / 2, 0); gb.lineTo(d / 2, 0); gb.lineTo(0, d / 2 * Math.tan(.55)); gb.lineTo(-d / 2, 0); const gm = mesh(new THREE.ShapeGeometry(gb).rotateY(Math.PI / 2).translate(x, h, 0), deckM[2]); gm.material = deckM[2]; g.add(gm); }
      g.add(cyl(.06, .06, .9, 8, plateM).translateX(-.5).translateY(h).translateZ(-.35)); g.add(mesh(new THREE.ConeGeometry(.1, .1, 8).translate(-.5, h + .95, -.35), plateM));
      const smoke = [...Array(5)].map(() => { const sp = glow('#7a7480', .4, .5); sp.material = sp.material.clone(); sp.material.blending = THREE.NormalBlending; sp.material.opacity = 0; g.add(sp); return sp; }); it.smoke = smoke;
      api.cabins.push(it);
    } else if (T === 'shelf') {   // 기둥 네 개, 판자 선반 세 단, 단지·병·자루를 줄로 묶어 둔다
      for (const [x, z] of [[-.38, -.15], [.38, -.15], [-.38, .15], [.38, .15]]) g.add(mesh(new THREE.BoxGeometry(.05, 1.3, .05).translate(x, .65, z), deckM[0]));
      for (let k = 0; k < 3; k++) { const y = .18 + k * .45; g.add(mesh(new THREE.BoxGeometry(.84, .04, .36).translate(0, y, 0), deckM[(k + 1) % 3])); g.add(tube([[-.4, y + .16, .18], [0, y + .14, .19], [.4, y + .16, .18]], .008, ropeM)); }
      for (let k = 0; k < 4; k++) { const j2 = mesh(new THREE.CylinderGeometry(.06, .07, .16 + h2(k, 2, 81) * .06, 10).translate(-.27 + k * .18, .28, 0), k % 2 ? clayM : glassM[k % 3]); g.add(j2); g.add(mesh(new THREE.CylinderGeometry(.03, .03, .03, 6).translate(-.27 + k * .18, .38 + h2(k, 2, 81) * .06, 0), corkM)); }
      for (let k = 0; k < 2; k++) { const sk = mesh(new THREE.SphereGeometry(.15, 8, 6).scale(1, .9, .8).translate(-.18 + k * .36, .78, 0), sackM); g.add(sk); }
      g.add(mesh(new THREE.SphereGeometry(.08, 7, 5).translate(-.25, 1.23, 0), nutM)); g.add(mesh(new THREE.SphereGeometry(.08, 7, 5).translate(-.08, 1.23, .03), nutM)); const c = coil(.12, ropeM); c.position.set(.22, 1.18, 0); c.scale.setScalar(.8); g.add(c);
    } else if (T === 'fishspot') {   // 낮은 걸상, 뱃전 밖으로 드리운 낚싯대와 찌, 생선 담는 들통 (+z가 바깥)
      const wy = -(HULLS[SH.hull].deckY + .1);
      g.add(mesh(new THREE.BoxGeometry(.4, .05, .3).translate(0, .34, -.1), deckM[1])); for (const [x, z] of [[-.16, -.22], [.16, -.22], [-.16, .02], [.16, .02]]) g.add(mesh(new THREE.BoxGeometry(.04, .32, .04).translate(x, .16, z), deckM[0]));
      const tip = [.12, 1.75, 1.75]; g.add(tube([[.12, .3, -.35], [.12, .7, .3], [.12, 1.3, 1.1], tip], .016, logM)); g.add(mesh(new THREE.CylinderGeometry(.04, .04, .05, 8).rotateZ(Math.PI / 2).translate(.15, .6, .2), ironM));
      const lineG = new THREE.BufferGeometry(); lineG.setAttribute('position', new THREE.Float32BufferAttribute([...tip, tip[0], wy, 2.0], 3)); const ln = new THREE.Line(lineG, new THREE.LineBasicMaterial({ color: '#d8d0c0', transparent: true, opacity: .7 })); g.add(ln);
      const bob = new THREE.Group(); bob.position.set(tip[0], wy, 2.0); g.add(bob); bob.add(new THREE.Mesh(new THREE.SphereGeometry(.035, 8, 6, 0, 6.283, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#d02a1a', roughness: .5 }))); bob.add(new THREE.Mesh(new THREE.SphereGeometry(.035, 8, 6, 0, 6.283, Math.PI / 2, Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#f0ece0', roughness: .5 })));
      const bk = bucket(.26); bk.position.set(-.3, 0, .15); g.add(bk); const bf = fishMesh(.3); bf.position.set(-.3, .24, .15); bf.rotation.z = .4; g.add(bf);
      it.bob = bob; it.ln = lineG; it.tip = tip; it.wy = wy; it.bfish = bf; it.c = it.c || { cast: 0 }; api.fishspots.push(it);
    } else if (T === 'trap') {   // 뱃전 말뚝에 묶여 물에 반쯤 잠긴 버들 통발 (+z가 바깥)
      const wy = -(HULLS[SH.hull].deckY + .1); g.add(cyl(.05, .06, .3, 6, logM).translateZ(.25)); g.add(mesh(new THREE.TorusGeometry(.06, .02, 4, 8).rotateX(Math.PI / 2).translate(0, .24, .25), ropeM));
      const cage = new THREE.Group(); cage.position.set(0, wy + .05, .95); g.add(cage);
      for (let k = 0; k < 4; k++) cage.add(mesh(new THREE.TorusGeometry(.2 - k * .03, .012, 4, 14).translate(0, 0, -.25 + k * .17), wickerM));
      for (let k = 0; k < 10; k++) { const a = k / 10 * 6.283, sl = tube([[Math.cos(a) * .2, Math.sin(a) * .2, -.25], [Math.cos(a) * .17, Math.sin(a) * .17, .05], [Math.cos(a) * .11, Math.sin(a) * .11, .26]], .008, wickerM); cage.add(sl); }
      cage.add(mesh(new THREE.ConeGeometry(.12, .2, 8, 1, true).rotateX(Math.PI / 2).translate(0, 0, -.18), wickerM));
      g.add(tube([[0, .26, .25], [0, .2, .55], [0, wy + .3, .8], [0, wy + .2, .95]], .012, ropeM));
      it.cage = cage; it.wy = wy; it.c = it.c || { n: 0, t: 0 }; api.traps.push(it);
    } else if (T === 'winch') {   // 두 옆판 사이의 밧줄 드럼과 쇠 손잡이, 바깥으로 뻗은 팔에 쇠갈고리
      for (const sd of [-1, 1]) { const sp = new THREE.Shape(); sp.moveTo(-.22, 0); sp.lineTo(.22, 0); sp.lineTo(.08, .55); sp.lineTo(-.08, .55); sp.lineTo(-.22, 0); g.add(mesh(new THREE.ExtrudeGeometry(sp, { depth: .05, bevelEnabled: false }).rotateY(Math.PI / 2).translate(sd * .25 - (sd > 0 ? .05 : 0), 0, 0), deckM[0])); }
      g.add(mesh(new THREE.CylinderGeometry(.13, .13, .46, 12).rotateZ(Math.PI / 2).translate(0, .42, 0), ropeM)); for (const sd of [-1, 1]) g.add(mesh(new THREE.CylinderGeometry(.17, .17, .03, 12).rotateZ(Math.PI / 2).translate(sd * .22, .42, 0), deckM[1]));
      g.add(mesh(new THREE.CylinderGeometry(.02, .02, .7, 6).rotateZ(Math.PI / 2).translate(0, .42, 0), ironM)); g.add(mesh(new THREE.BoxGeometry(.03, .22, .03).translate(.36, .34, 0), ironM)); g.add(mesh(new THREE.CylinderGeometry(.025, .025, .12, 6).rotateZ(Math.PI / 2).translate(.41, .25, 0), deckM[1]));
      g.add(tube([[0, .55, .05], [0, 1.0, .35], [0, 1.15, .55]], .03, logM)); g.add(tube([[0, .54, .1], [0, 1.1, .55], [0, .75, .6]], .008, ropeM));
      const hook = new THREE.Mesh(new THREE.TorusGeometry(.07, .015, 5, 10, 4.2).rotateY(Math.PI / 2), ironM); hook.position.set(0, .66, .6); hook.castShadow = true; g.add(hook);
    } else if (T === 'lookout') {   // 높은 기둥에 사다리 발판, 꼭대기에 판자 망대와 깃발
      const H3 = 4.4; g.add(mesh(new THREE.BoxGeometry(.4, .08, .4).translate(0, .04, 0), deckM[0])); g.add(cyl(.08, .11, H3, 8, logM));
      for (let k = 0; k < 13; k++) g.add(mesh(new THREE.CylinderGeometry(.018, .018, .3, 5).rotateZ(Math.PI / 2).translate(0, .3 + k * .3, .1), deckM[1]));
      for (const sd of [-1, 1]) g.add(tube([[sd * .3, .05, .3], [sd * .08, H3 * .7, .05]], .012, ropeM));
      const nest = new THREE.Group(); nest.position.y = H3 - .3; g.add(nest); nest.add(mesh(new THREE.CylinderGeometry(.5, .5, .06, 14), deckM[0]));
      for (let k = 0; k < 16; k++) { const a = k / 16 * 6.283; if (k === 4) continue; const pl = mesh(new THREE.BoxGeometry(.19, .62, .04).translate(0, .31, 0), deckM[k % 3]); pl.position.set(Math.cos(a) * .48, .03, Math.sin(a) * .48); pl.rotation.y = -a + Math.PI / 2; nest.add(pl); }
      nest.add(mesh(new THREE.TorusGeometry(.5, .03, 4, 18).rotateX(Math.PI / 2).translate(0, .64, 0), logM));
      const flagG = new THREE.PlaneGeometry(.55, .3, 5, 1); flagG.translate(.275, 0, 0); const flag = new THREE.Mesh(flagG, new THREE.MeshStandardMaterial({ color: '#b8402a', roughness: 1, side: THREE.DoubleSide })); flag.position.y = H3 + .65; g.add(flag); g.add(cyl(.02, .02, .9, 5, logM).translateY(H3));
      it.flag = { m: flag, geo: flagG, base: Float32Array.from(flagG.attributes.position.array) }; api.flags.push(it);
    } else if (T === 'chart') {   // 해도를 편 탁자: 문진, 놋쇠 나침반, 디바이더, 촛불
      g.add(mesh(new THREE.BoxGeometry(.86, .06, .7).translate(0, .78, 0), deckM[2])); for (const [x, z] of [[-.36, -.28], [.36, -.28], [-.36, .28], [.36, .28]]) g.add(mesh(new THREE.BoxGeometry(.06, .76, .06).translate(x, .38, z), deckM[0]));
      g.add(mesh(new THREE.BoxGeometry(.76, .04, .06).translate(0, .2, .28), deckM[0]));
      const map = new THREE.Mesh(new THREE.PlaneGeometry(.72, .54).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: chartTex, roughness: .9 })); map.userData.noRegrain = true; map.position.y = .815; map.rotation.y = .05; map.receiveShadow = true; g.add(map);
      for (const [x, z] of [[-.34, -.25], [.34, .24]]) g.add(mesh(new THREE.SphereGeometry(.035, 6, 5).scale(1, .6, 1).translate(x, .83, z), stoneM));
      { const cp = swapIn(holderOf(mesh(new THREE.CylinderGeometry(.07, .07, .03, 14).translate(0, .015, 0), copperM)), 'seadogs_compass', m => fitBox(m, .17)); cp.position.set(.22, .815, -.12); cp.rotation.y = .6; g.add(cp); }
      for (const s2 of [-1, 1]) { const dv = mesh(new THREE.BoxGeometry(.012, .008, .22).translate(0, 0, .11), ironM); dv.position.set(-.1, .825, .05); dv.rotation.y = s2 * .18 + 2.2; g.add(dv); }
      g.add(cyl(.025, .025, .12, 8, new THREE.MeshStandardMaterial({ color: '#e8dcc0', roughness: .9 })).translateX(-.3).translateY(.81).translateZ(.18));
      const fl2 = new THREE.Mesh(new THREE.ConeGeometry(.014, .05, 6).translate(0, .025, 0), new THREE.MeshBasicMaterial({ color: '#ffd27a' })); fl2.position.set(-.3, .935, .18); g.add(fl2); const cg = glow('#ffb860', .5, 1); cg.position.set(-.3, .96, .18); g.add(cg); it.candle = { f: fl2, g: cg }; api.candles.push(it);
    } else if (T === 'bell') {   // 두 기둥과 들보에 매단 청동 종, 종 줄
      for (const sd of [-1, 1]) g.add(mesh(new THREE.BoxGeometry(.08, 1.3, .08).translate(sd * .32, .65, 0), deckM[0])); g.add(mesh(new THREE.BoxGeometry(.8, .1, .12).translate(0, 1.32, 0), deckM[1]));
      for (const sd of [-1, 1]) g.add(mesh(new THREE.BoxGeometry(.06, .5, .06).translate(0, .25, 0).rotateZ(sd * .6).translate(sd * .32, .0, 0), deckM[0]));
      const sw = new THREE.Group(); sw.position.y = 1.26; g.add(sw);
      const prof = [[.001, -.02], [.06, -.03], [.09, -.1], [.1, -.22], [.13, -.34], [.17, -.4], [.16, -.42], [.001, -.42]].map(([r, y]) => new THREE.Vector2(r, y)); sw.add(mesh(new THREE.LatheGeometry(prof, 16), bronzeM));
      sw.add(mesh(new THREE.SphereGeometry(.03, 6, 5).translate(0, -.4, 0), ironM)); sw.add(tube([[0, -.4, 0], [.02, -.7, .02], [0, -1.05, .05]], .01, ropeM));
      it.sw = sw; it.c = it.c || { ring: 0 }; api.bells.push(it);
    } else if (T === 'dinghy') {   // 받침목 위에 얹은 작은 노 젓는 배, 노 두 자루를 가로질러 둔다
      const bt = new THREE.Group(); bt.rotation.y = Math.PI / 2; bt.position.y = .4; g.add(bt); it.boat = bt;
      const hwf = taper(.38, -.55, .35, -.85, .9, { bp: 1.6, bq: .7, tk: .55, sp: 1.8 }), top = z => .05 + .1 * Math.pow(Math.max(0, z - .35) / .55, 2), bot = z => -.22 + .2 * Math.pow(Math.max(0, z - .2) / .7, 2);
      bt.add(loft({ hw: hwf, top, bot, zs: -.85, zb: .9, n: 1.8, NZ: 20, NV: 8, tint: [.62, .32, .22] })); for (const sd of [-1, 1]) bt.add(rail(hwf, top, -.84, .88, sd, .0, .025));
      for (const z of [-.2, .3]) bt.add(mesh(new THREE.BoxGeometry(.66, .03, .14).translate(0, -.04, z), deckM[0]));
      for (const z of [-.5, .5]) { const ch = mesh(new THREE.BoxGeometry(.6, .2, .1).translate(0, .1, 0), deckM[0]); ch.position.set(z, 0, 0); ch.rotation.y = Math.PI / 2; g.add(ch); }
      for (const sd of [-1, 1]) { const o2 = new THREE.Group(); o2.add(mesh(new THREE.CylinderGeometry(.02, .02, 1.3, 5).rotateX(Math.PI / 2), logM)); o2.add(mesh(new THREE.BoxGeometry(.1, .02, .3).translate(0, 0, .7), deckM[1])); o2.position.set(sd * .12, .0, 0); o2.rotation.y = sd * .06 + (sd < 0 ? Math.PI : 0); bt.add(o2); }
      api.dinghies.push(it);
    } else if (T === 'flare') {   // 비스듬한 쇠 발사관과 받침, 신호탄 상자
      g.add(box(.5, .14, .5, deckM[0])); const tubeG = new THREE.Group(); tubeG.position.set(0, .2, 0); tubeG.rotation.x = -.5; g.add(tubeG);
      tubeG.add(mesh(new THREE.CylinderGeometry(.06, .07, .7, 10).translate(0, .35, 0), castM)); tubeG.add(mesh(new THREE.TorusGeometry(.065, .015, 4, 10).rotateX(Math.PI / 2).translate(0, .7, 0), ironM));
      for (const sd of [-1, 1]) g.add(mesh(new THREE.BoxGeometry(.04, .3, .14).translate(sd * .09, .2, 0), ironM));
      const bx = box(.3, .18, .22, deckM[2]); bx.position.set(.32, 0, .25); g.add(bx); for (let k = 0; k < 4; k++) g.add(mesh(new THREE.CylinderGeometry(.025, .025, .2, 6).rotateZ(Math.PI / 2).translate(.32, .2, .17 + k * .05), new THREE.MeshStandardMaterial({ color: '#b82818', roughness: .7 })));
      it.c = it.c || { cd: 0 }; api.flares.push(it);
    } else if (T === 'crane') {   // 받침 위 회전 기둥, 바깥으로 뻗은 붐, 도르래와 밧줄 끝의 쇠 잠수종
      g.add(box(1.6, .14, .7, deckM[0])); g.add(box(.2, 1.62, .2, deckM[0])); for (const sd of [-1, 1]) { const br = mesh(new THREE.BoxGeometry(.08, .8, .08).translate(0, .4, 0), deckM[1]); br.position.set(sd * .3, .1, 0); br.rotation.z = sd * .5; g.add(br); } const winch = mesh(new THREE.CylinderGeometry(.13, .13, .36, 10).rotateZ(Math.PI / 2).translate(-.5, .4, 0), ropeM); g.add(winch);
      for (const sd of [-1, 1]) g.add(mesh(new THREE.BoxGeometry(.04, .5, .3).translate(-.5 + sd * .2, .25, 0), deckM[1]));
      const boom = new THREE.Group(); boom.position.y = 1.55; g.add(boom); const arm = new THREE.Group(); boom.add(arm);
      arm.add(mesh(new THREE.BoxGeometry(.1, .1, 1).translate(0, 0, .5), logM)); arm.add(mesh(new THREE.CylinderGeometry(.07, .07, .05, 10).rotateZ(Math.PI / 2).translate(0, -.04, .98), ironM));
      const bell = new THREE.Group(); boom.add(bell); const prof = [[.001, .5], [.08, .5], [.12, .46], [.2, .3], [.24, .05], [.25, 0], [.2, 0]].map(([r, y]) => new THREE.Vector2(r, y)); bell.add(mesh(new THREE.LatheGeometry(prof, 14), castM));
      for (let k = 0; k < 3; k++) { const a = k * 2.09, pt = new THREE.Mesh(new THREE.CircleGeometry(.045, 10), new THREE.MeshStandardMaterial({ color: '#2a4050', roughness: .1, metalness: .3 })); pt.position.set(Math.cos(a) * .2, .2, Math.sin(a) * .2); pt.lookAt(Math.cos(a), .2, Math.sin(a)); bell.add(pt); bell.add(mesh(new THREE.TorusGeometry(.05, .012, 4, 10).translate(0, 0, 0), copperM).translateX(Math.cos(a) * .205).translateY(.2).translateZ(Math.sin(a) * .205).rotateY(-a + Math.PI / 2)); }
      const rope = new THREE.Mesh(new THREE.CylinderGeometry(.012, .012, 1, 4).translate(0, -.5, 0), ropeM); boom.add(rope);
      it.crane = { boom, arm, bell, rope }; it.c = it.c || { dive: 0, cd: 0 }; api.cranes.push(it);
    } else if (T === 'ladder') {   // 뱃전 고리에 건 밧줄 사다리, 나무 발판이 물까지 (+z가 바깥)
      const wy = -(HULLS[SH.hull].deckY + .1); for (const sd of [-1, 1]) { g.add(mesh(new THREE.TorusGeometry(.05, .015, 4, 8, Math.PI).rotateY(Math.PI / 2).translate(sd * .2, .1, .42), ironM)); g.add(tube([[sd * .2, .12, .44], [sd * .2, .05, .52], [sd * .2, wy + .1, .56], [sd * .2, wy - .5, .6]], .013, ropeM)); }
      for (let y = 0, k = 0; y > wy - .45; y -= .26, k++) g.add(mesh(new THREE.BoxGeometry(.44, .03, .07).translate(0, y - .02, .54 + (y < 0 ? .03 : 0)), deckM[k % 3]));
      const c = coil(.14, ropeM); c.position.set(-.2, 0, .1); g.add(c);
      api.ladders.push(it);
    } else if (T === 'pethouse') {   // 박공 지붕의 작은 집, 둥근 문, 방석. 고양이는 갑판을 돌아다닌다
      g.add(box(.6, .42, .52, deckM[1])); for (const s2 of [-1, 1]) { const rf = mesh(new THREE.BoxGeometry(.7, .04, .36).translate(0, 0, s2 * .16), deckM[0]); rf.position.y = .56; rf.rotation.x = s2 * .62; g.add(rf); }
      const gb = new THREE.Shape(); gb.moveTo(-.3, 0); gb.lineTo(.3, 0); gb.lineTo(0, .2); gb.lineTo(-.3, 0); for (const z of [-.26, .26]) g.add(mesh(new THREE.ShapeGeometry(gb).translate(0, .42, z), deckM[1]));
      const hole = new THREE.Mesh(new THREE.CircleGeometry(.12, 14), new THREE.MeshStandardMaterial({ color: '#0c0604' })); hole.position.set(0, .18, .262); g.add(hole);
      const cu = mesh(new THREE.CylinderGeometry(.16, .17, .05, 12).translate(.0, .02, .45), hamM); g.add(cu); g.add(mesh(new THREE.CylinderGeometry(.05, .045, .04, 10).translate(.24, .02, .36), clayM));
      const cat = catModel(); itemG.add(cat); it.cat = { m: cat, x: 0, z: 0, tx: 0, tz: 0, w: 0, t: 0, sit: 1 }; api.pets.push(it); it.c = it.c || { cd: 0 };
    } else if (T === 'bunk') {   // 이층 침대: 기둥, 두 단의 매트리스와 담요, 베개, 끝 사다리
      for (const [x, z] of [[-.86, -.3], [.86, -.3], [-.86, .3], [.86, .3]]) g.add(mesh(new THREE.BoxGeometry(.07, 1.6, .07).translate(x, .8, z), deckM[0]));
      for (const y of [.25, 1.05]) { g.add(mesh(new THREE.BoxGeometry(1.76, .06, .64).translate(0, y, 0), deckM[2])); for (const z of [-.3, .3]) g.add(mesh(new THREE.BoxGeometry(1.76, .1, .04).translate(0, y + .04, z), deckM[0]));
        g.add(mesh(new THREE.BoxGeometry(1.6, .09, .56).translate(0, y + .075, 0), sackM)); const bl = mesh(new THREE.BoxGeometry(1.1, .035, .6).translate(.2, y + .135, 0), hamM); bl.rotation.z = (y > 1 ? -1 : 1) * .01; g.add(bl);
        g.add(mesh(new THREE.SphereGeometry(.13, 8, 5).scale(1.2, .45, 1.6).translate(-.62, y + .16, 0), sackM)); }
      for (const sd of [-1, 1]) g.add(mesh(new THREE.BoxGeometry(.04, 1.05, .04).translate(.95, .62, sd * .14), deckM[1])); for (let k = 0; k < 4; k++) g.add(mesh(new THREE.BoxGeometry(.04, .03, .3).translate(.95, .3 + k * .25, 0), deckM[1]));
      api.bunks.push(it);
    } else if (T === 'barrel') { const b = barrel(.22, .55); b.rotation.y = h2(it.i, it.j, 3) * 6; g.add(b);
    } else if (T === 'chest') { const c = propBox('wooden_crate_02', .62, .45, .5); c.rotation.y = (h2(it.i, it.j, 4) - .5) * .2; g.add(c); }
    return g;
  }
  function buildItems() {
    clear(itemG); api.masts = []; api.lamps = []; api.planters = []; api.catchers = []; api.hearths = []; api.stills = []; api.lights = []; api.coops = []; api.saplings = []; api.hives = []; for (const k of ['racks', 'smokers', 'cabins', 'fishspots', 'traps', 'flags', 'candles', 'bells', 'dinghies', 'flares', 'cranes', 'ladders', 'pets', 'bunks']) api[k] = []; api.engine = null; api.helm = null;
    for (const it of SH.items) { const [w, d] = dims(it), g = model(it);
      g.position.set(api.cellX(it.i) - (w - 1) / 2, .1, api.cellZ(it.j) - (d - 1) / 2); g.rotation.y = -it.r * Math.PI / 2; it.g = g; itemG.add(g);
      if (ITEMS[it.t].edge || it.crane) { const gx = g.position.x, gz = g.position.z, c = [[SH.W / 2 - gx, Math.PI / 2], [SH.W / 2 + gx, -Math.PI / 2], [SH.L / 2 - gz, 0], [SH.L / 2 + gz, Math.PI]].sort((a, b) => a[0] - b[0])[0];   // 뱃전 물건은 바깥을 보게
        if (it.crane) { const C2 = it.crane; C2.boom.rotation.y = c[1] - g.rotation.y; C2.reach = c[0] + .75; C2.arm.scale.z = C2.reach; C2.bell.position.set(0, -.9, C2.reach); C2.rope.position.set(0, -.04, C2.reach); C2.rope.scale.y = .4; } else g.rotation.y = c[1]; }
      if (it.R) { g.rotation.y = 0; const hw = SH.W / 2, hd = SH.L / 2, mx = g.position.x, mz = g.position.z, top = [0, 3.42, 0], pts = [];   // 돛대 밧줄: 고물 양 모서리와 이물로
        for (const [x, z] of [[-hw + .05, Math.max(-hd + .05, mz - 1)], [hw - .05, Math.max(-hd + .05, mz - 1)], [mx, hd - .05]]) pts.push(...top, x - mx, .02, z - mz);
        for (let q = 0; q < pts.length; q += 6) it.R.rig.add(stay(pts.slice(q, q + 3), pts.slice(q + 3, q + 6))); } }
    regrain(itemG); if (api.onRebuild) api.onRebuild();
  }
  // 갑판 위 빈 자리: 노 젓는 자리(가운데에서 가장 가까운 빈칸), 항해 중 서는 자리(돛대 옆 빈칸)
  api.seat = () => { let best = null, bd = 1e9; for (let j = 0; j < SH.L; j++) for (let i = 0; i < SH.W; i++) { const it = api.itemAt(i, j); if (it && it.t !== 'mast' && it.t !== 'planter' && it.t !== 'anchor') continue; const x = api.cellX(i), z = api.cellZ(j), d = x * x + (z - .1) ** 2 + (it ? 4 : 0); if (d < bd) { bd = d; best = { x, z: z + .1 }; } } return best || { x: 0, z: .1 }; };
  api.stand = () => { const m = api.masts[api.masts.length - 1]; if (!m) return null; const x = m.g.position.x, z = m.g.position.z; return { x: x - .62 > -SH.W / 2 + .2 ? x - .62 : x + .62, z }; };
  api.size = () => SH.W * SH.L;
  api.items2 = t => SH.items.filter(it => it.t === t && it.g);
  // 감자 모습: 단계마다 그림을 바꾸고, 단계 안에서도 조금씩 자란다(알림 문구 없이 생김새로만)
  const POT_H = [0, .32, .5, .62, .5], POT_W = [0, .3, .5, .58, .62];
  api.growLook = (it, frac, t) => { const C = it.c, st = C.st;
    it.sprouts.forEach((s, k) => { s.visible = st > 0; if (!st) return; if (s.userData.st !== st) setPlant(s, st);
      const nx = st < 4 ? Math.min(4, st + 1) : 4, f = st < 4 ? frac : 1, ww = POT_W[st] + (POT_W[nx] - POT_W[st]) * f * .5, hh = POT_H[st] + (st < 3 ? (POT_H[nx] - POT_H[st]) * f * .5 : 0), v = .85 + h2(k, it.i, 5) * .3;
      s.scale.set(ww / .5 * v, hh / .5 * v, ww / .5 * v); s.rotation.z = Math.sin(t * 2 + k + it.i) * (st === 4 ? .02 : .05); s.rotation.x = Math.sin(t * 1.7 + k * 2 + it.j) * .03; });
    it.tubers.forEach(tb => { tb.visible = st === 4; }); };
  api.STAGE = ['비어 있음', '새싹', '잎이 자라는 중', '꽃 피는 중', '다 자람'];

  // —— 꾸미기 화면용 격자 표시 ——
  const gridG = new THREE.Group(); raft.add(gridG); gridG.visible = false;
  const gridM = new THREE.LineBasicMaterial({ color: '#ffe2a8', transparent: true, opacity: .55, depthTest: false });
  const hiM = new THREE.MeshBasicMaterial({ color: '#7ad06a', transparent: true, opacity: .35, depthWrite: false, depthTest: false });
  const hi = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), hiM); hi.renderOrder = 9; hi.visible = false; raft.add(hi);
  // 격자·강조는 갑판 높이(deckY) 위에 깐다: 높은 선체에서 비스듬히 볼 때 칸이 어긋나지 않게
  const spotG = new THREE.Group(); raft.add(spotG); spotG.visible = false;
  const spotM = new THREE.MeshBasicMaterial({ color: '#8ae07a', transparent: true, opacity: .26, depthWrite: false, depthTest: false }), spotGeo = new THREE.PlaneGeometry(.86, .86).rotateX(-Math.PI / 2);
  api.showGrid = on => { gridG.visible = on; hi.visible = false; spotG.visible = false; if (!on) return; clear(gridG); const pts = [], hw = SH.W / 2, hd = SH.L / 2, gy = HULLS[SH.hull].deckY + .2;
    for (let i = 0; i <= SH.W; i++) pts.push(i - hw, gy, -hd, i - hw, gy, hd); for (let j = 0; j <= SH.L; j++) pts.push(-hw, gy, j - hd, hw, gy, j - hd);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); const ls = new THREE.LineSegments(g, gridM); ls.renderOrder = 8; gridG.add(ls); };
  api.highlight = (it, col) => { if (!it) { hi.visible = false; return; } const [w, d] = dims(it); hi.visible = true; hi.scale.set(w - .06, 1, d - .06); hi.position.set(api.cellX(it.i) - (w - 1) / 2, HULLS[SH.hull].deckY + .21, api.cellZ(it.j) - (d - 1) / 2); hiM.color.set(col); };
  // 고른 설치물을 놓을 수 있는 칸을 옅은 초록으로 칠한다. 칸 수를 돌려준다(0이면 빈자리가 없음)
  api.spots = (t, skip) => { clear(spotG); spotG.visible = false; if (!t) return 0; const def = ITEMS[t], ok = new Set(), gy = HULLS[SH.hull].deckY + .19;
    for (let j = 0; j < SH.L; j++) for (let i = 0; i < SH.W; i++) for (const r of def.rot ? [0, 1] : [0]) { const c = { t, i, j, r }; if (api.fits(c, skip)) continue; const [w, d] = dims(c); for (let a = 0; a < w; a++) for (let b = 0; b < d; b++) ok.add((i + a) + ',' + (j + b)); }
    for (const k of ok) { const [i, j] = k.split(',').map(Number), q = new THREE.Mesh(spotGeo, spotM); q.userData.keepGeo = true; q.renderOrder = 8; q.position.set(api.cellX(i), gy, api.cellZ(j)); spotG.add(q); }
    spotG.visible = ok.size > 0; return ok.size; };
  api.cellOf = (lx, lz) => ({ i: Math.floor(SH.W / 2 - lx), j: Math.floor(SH.L / 2 - lz) });

  // 돛: 내리면 사라지고 올리면 갑판에서 솟아 바람을 받는다
  api.updateRigs = (t, mode, sp, rigYaw, windRel) => {
    const k = Math.max(.02, mode * mode * (3 - 2 * mode)), fillK = Math.min(1, sp / 8), wk = .4 + fillK;
    for (const m of api.masts) { const R = m.R; R.rig.visible = mode > .02; if (!R.rig.visible) continue; R.rig.scale.set(1, k, 1); R.rig.rotation.y = rigYaw;
      const P = R.penGeo.attributes.position; for (let i = 0; i < P.count; i++) { const x = R.penBase[i * 3]; P.setZ(i, Math.sin(t * (6 + wk * 6) - x * 9 + m.i) * .07 * x * wk); } P.needsUpdate = true; R.pennant.rotation.y = windRel - rigYaw - Math.PI / 2;
      const Q = R.sailGeo.attributes.position; for (let i = 0; i < Q.count; i++) { const x = R.sailBase[i * 3], y = R.sailBase[i * 3 + 1], u = x / .95, v = -y / 2.2;
        Q.setZ(i, (1 - u * u) * (.15 + .4 * fillK) * Math.sin(Math.PI * Math.min(1, v + .1)) + Math.sin(t * 9 + x * 3 + y * 2 + m.j) * .03 * (1 - fillK * .6)); }
      Q.needsUpdate = true; R.sailGeo.computeVertexNormals(); }
  };

const spot = new THREE.SpotLight('#fff0d0', 60, 60, .32, .5, 1.2), spotT = new THREE.Object3D(); spot.target = spotT; raft.parent ? 0 : 0; api.spot = spot; api.spotT = spotT;
    const fireL = new THREE.PointLight('#ff8a3a', 0, 7, 1.6); raft.add(fireL);
  api.gear = () => ({ medkit: api.count('medkit') > 0, helm: !!api.helm, armor: !!SH.armor, rod: api.count('rod') > 0, weapon: api.count('cannon') + api.count('harpoon') > 0, engine: !!api.engine, light: api.lights.length > 0 });
  api.ENG = { on: false, burn: 0 }; api.DRY = 60; api.boatOut = false;
  api.fireFlare = (t) => { if (api.flareS) return; const sc = raft.parent; if (!sc) return; raft.updateMatrixWorld(); const p = new THREE.Vector3(); raft.getWorldPosition(p);
    const s = glow('#ff5a3a', 3, 2); s.material = s.material.clone(); s.material.transparent = true; const l = new THREE.PointLight('#ff6a4a', 0, 600, 1.2); sc.add(s, l); api.flareS = { t0: t, x: p.x, z: p.z, s, l }; };
  api.fireLit = () => api.hearths.some(h => h.c.fuel > 0);
  api.updateFx = (t, dt) => {
    for (const h of api.hearths) { const F = h.fire, on = h.c.fuel > 0, fk = .75 + .25 * Math.sin(t * 17 + h.i) * Math.sin(t * 7.3 + h.j); if (on) h.c.fuel = Math.max(0, h.c.fuel - dt);
      F.ember.material.emissiveIntensity = on ? 2.5 * fk : 0; F.fg.visible = on; F.fg.material.opacity = .6 * fk;
      F.fl.forEach((f, k) => { f.visible = on; f.scale.set(1, .7 + .5 * Math.abs(Math.sin(t * (9 + k * 3) + k)), 1); f.rotation.y = t * (2 + k); });
      F.smoke.forEach((sp, k) => { const u = ((t * .35 + k / 6) % 1); sp.visible = on; sp.position.set(Math.sin(t + k * 2) * .05 + u * .25, .45 + u * 1.6, u * .1); sp.scale.setScalar(.25 + u * .8); sp.material.opacity = on ? .32 * Math.sin(u * Math.PI) : 0; }); }
    { const h = api.hearths.find(h => h.c.fuel > 0); fireL.intensity = h ? 4 * (.8 + .2 * Math.sin(t * 13) * Math.sin(t * 5.1)) : 0; if (h) { h.g.updateMatrix(); fireL.position.copy(h.g.position).add(itemG.position); fireL.position.y += .55; } }
    if (api.engine) { const E = api.engine.eng, on = api.ENG.on; E.door.material.emissiveIntensity = on ? 2 + Math.sin(t * 11) * .5 : 0; if (on) { E.fly.rotation.x += dt * 6; E.prop.rotation.z += dt * 14; }
      E.smoke.forEach((sp, k) => { const u = (t * .5 + k / 8) % 1; sp.position.set(Math.sin(t * .7 + k) * .1, 2.2 + u * 2.4, -.15 - u * .9); sp.scale.setScalar(.3 + u * 1.3); sp.material.opacity = on ? .42 * Math.sin(u * Math.PI) : 0; }); }
    { const L0 = api.lights[0]; spot.visible = !!L0; if (L0) { L0.head.rotation.y = Math.sin(t * .4) * .35; L0.head.updateWorldMatrix(true, false); spot.position.setFromMatrixPosition(L0.head.matrixWorld); spotT.position.set(0, -.6, 30).applyMatrix4(L0.head.matrixWorld); spot.target.updateMatrixWorld(); } }
    for (const c of api.coops) c.hens.forEach((h, k) => { const p = Math.max(0, Math.sin(t * 2.3 + k * 2.1)); h.hd.rotation.z = -p * p * .9; h.hen.position.x += Math.sin(t * .4 + k * 3) * dt * .03; });
    for (const s2 of api.saplings) { const C = s2.c, sc = .35 + .65 * Math.min(1, C.g); s2.tree.scale.setScalar(sc); s2.tree.rotation.z = Math.sin(t * 1.1 + s2.i) * .02; s2.nuts.forEach((n, k) => n.visible = k < C.n); }
    for (const hv of api.hives) hv.bees.forEach((b, k) => { const a = t * (2 + k * .3) + k * 1.7, r = .3 + .25 * Math.sin(t * .7 + k); b.position.set(Math.cos(a) * r, .5 + Math.sin(a * 1.7) * .25 + .2, Math.sin(a) * r + .2); b.visible = api.count('flower') > 0; });
    const lit = api.fireLit();
    for (const s2 of api.stills) s2.steam.forEach((sp, k) => { const u = ((t * .5 + k / 4) % 1); sp.position.set(-.12 + Math.sin(t * 2 + k) * .04, .62 + u * .7, 0); sp.scale.setScalar(.15 + u * .4); sp.material.opacity = lit ? .3 * Math.sin(u * Math.PI) : 0; });
    for (const r of api.racks) r.fishes.forEach((f, k) => { f.visible = k < r.c.n; const dry = r.c.t >= api.DRY; f.userData.body.material = dry ? dryM : fishM; f.scale.set(1, dry ? .8 : 1, 1); f.rotation.x = Math.sin(t * 1.3 + k) * .08; });
    for (const s2 of api.smokers) { const C = s2.c, on = C.on > 0; if (on) C.on -= dt; s2.door.material.emissiveIntensity = on ? 1.8 + Math.sin(t * 13) * .4 : 0;
      s2.smoke.forEach((sp, k) => { const u = (t * .4 + k / 6) % 1; sp.position.set(Math.sin(t + k * 2) * .06 + u * .2, 1.3 + u * 1.4, u * .1); sp.scale.setScalar(.2 + u * .7); sp.material.opacity = on ? .5 * Math.sin(u * Math.PI) : 0; }); }
    for (const cb of api.cabins) { cb.win.m.emissiveIntensity = 1.4 + Math.sin(t * 9) * Math.sin(t * 3.7) * .15; cb.smoke.forEach((sp, k) => { const u = (t * .3 + k / 5) % 1; sp.position.set(-.5 + u * .3, 2.45 + u * 1.3, -.35 + u * .1); sp.scale.setScalar(.2 + u * .6); sp.material.opacity = .28 * Math.sin(u * Math.PI); }); }
    for (const f of api.fishspots) { const C = f.c, bite = C.cast > 0 && C.cast < 1.2, y = f.wy + Math.sin(t * 2 + f.i) * .03 - (bite ? .08 + Math.abs(Math.sin(t * 18)) * .05 : 0); f.bob.position.y = y;
      const P = f.ln.attributes.position; P.setXYZ(1, f.bob.position.x, y + .03, f.bob.position.z); P.needsUpdate = true; }
    for (const tr of api.traps) { tr.cage.position.y = tr.wy + .05 + Math.sin(t * 1.6 + tr.i * 2) * .035; tr.cage.rotation.z = Math.sin(t * 1.1 + tr.j) * .08; }
    for (const lk of api.flags) { const F2 = lk.flag, P = F2.geo.attributes.position; for (let i = 0; i < P.count; i++) { const x = F2.base[i * 3]; P.setZ(i, Math.sin(t * 7 - x * 9) * .06 * x); } P.needsUpdate = true; }
    for (const cd of api.candles) { const fk = .8 + .2 * Math.sin(t * 15 + cd.i) * Math.sin(t * 6.1); cd.candle.f.scale.set(1, fk, 1); cd.candle.g.material.opacity = .7 * fk; }
    for (const b of api.bells) { const C = b.c; if (C.ring > 0) C.ring = Math.max(0, C.ring - dt); b.sw.rotation.z = Math.sin(t * 7) * .4 * Math.min(1, C.ring / 2) + Math.sin(t * 1.3) * .02; }
    for (const dg of api.dinghies) dg.boat.visible = !api.boatOut;
    for (const cr of api.cranes) { const C2 = cr.crane, C = cr.c, D = 1.65 + HULLS[SH.hull].deckY + 2.6, u = C.dive > 0 ? 8 - C.dive : 0, k = C.dive > 0 ? (u < 3 ? u / 3 : u < 5 ? 1 : (8 - u) / 3) : 0, kk = k * k * (3 - 2 * k);
      C2.bell.position.y = -.9 - D * kk; C2.rope.scale.y = .4 + D * kk; C2.bell.rotation.y = Math.sin(t * .7) * .3; C2.boom.position.y = 1.55; }
    for (const p of api.pets) { const P = p.cat, m = P.m, U = m.userData, hw = SH.W / 2 - .3, hd = SH.L / 2 - .3;
      if (!P.init) { P.init = 1; P.x = P.tx = p.g.position.x; P.z = P.tz = p.g.position.z + .4; P.t = 3; }
      P.t -= dt; const dx = P.tx - P.x, dz = P.tz - P.z, dd = Math.hypot(dx, dz);
      if (dd > .05) { const v = Math.min(dd, dt * .45); P.x += dx / dd * v; P.z += dz / dd * v; P.yaw = Math.atan2(-dz, dx); P.w += dt * 9; P.sit = Math.max(0, P.sit - dt * 3); }
      else { P.sit = Math.min(1, P.sit + dt * 2); if (P.t < 0) { P.t = 4 + Math.random() * 7; const k2 = Math.random() < .35; P.tx = k2 ? p.g.position.x : (Math.random() * 2 - 1) * hw; P.tz = k2 ? p.g.position.z + .4 : (Math.random() * 2 - 1) * hd; } }
      m.position.set(P.x, .1 - P.sit * .05, P.z); m.rotation.y = P.yaw || 0; U.legs.forEach((l, k) => { l.rotation.z = P.sit > .5 ? 0 : Math.sin(P.w + (k % 2 ? Math.PI : 0) + (k > 1 ? Math.PI / 2 : 0)) * .5; l.visible = P.sit < .7 || k < 2; });
      U.body.rotation.z = P.sit * .35; U.head.rotation.z = -P.sit * .3; U.head.rotation.y = Math.sin(t * .6 + p.i) * .5; U.tail.rotation.x = Math.sin(t * 2.1) * .4; }
    if (api.flareS) { const F = api.flareS, u = (t - F.t0); if (u > 14) { F.s.parent.remove(F.s); F.s.parent && 0; F.l.parent.remove(F.l); api.flareS = null; } else { const y = u < 2.5 ? 2 + 68 * (1 - Math.pow(1 - u / 2.5, 2)) : 70 - (u - 2.5) * 4, f = .85 + .15 * Math.sin(t * 23) * Math.sin(t * 9);
      F.s.position.set(F.x, y, F.z); F.l.position.copy(F.s.position); F.s.scale.setScalar((u < 2.5 ? 3 : 9) * f); F.l.intensity = (u < 2.5 ? 80 : 900) * f * Math.min(1, (14 - u) / 3); F.s.material.opacity = Math.min(1, (14 - u) / 3); } }
  };
  // —— 미리보기(제작 카드 그림, 배 개편 화면): 실제 갑판에 넣지 않고 모델만 만든다 ——
  api.previewItem = t => { const keep = {}; for (const k of Object.keys(api)) if (Array.isArray(api[k])) keep[k] = api[k]; const ke = api.engine, kh = api.helm;
    for (const k of Object.keys(keep)) api[k] = []; const it = { t, i: 0, j: 0, r: 0 }, g = model(it); if (it.cat) { itemG.remove(it.cat.m); g.add(it.cat.m); it.cat.m.position.set(.1, 0, .45); }
    if (it.R) { it.R.rig.visible = true; }
    Object.assign(api, keep); api.engine = ke; api.helm = kh; return regrain(g); };
  api.previewHull = (T, W, L) => { const H = HULLS[T], g = new THREE.Group(); W = Math.max(H.minW, Math.min(H.maxW, W)); L = Math.max(H.minL, Math.min(H.maxL, L));
    g.add(T === 'raft' ? raftModel(W, L) : hullModel(H, W, L, T)); const R = makeRig(); R.rig.visible = true; R.rig.position.set(0, H.deckY + .1, .3); g.add(R.rig);
    const pts = []; for (const [x, z] of [[-W / 2 + .05, -L / 2 + .1], [W / 2 - .05, -L / 2 + .1], [0, L / 2 - .05]]) pts.push(0, 3.42, 0, x, .02, z - .3); for (let q = 0; q < pts.length; q += 6) R.rig.add(stay(pts.slice(q, q + 3), pts.slice(q + 3, q + 6)));
    g.userData = { W, L }; return regrain(g); };
  buildHull(); buildItems();
  return api;
}
