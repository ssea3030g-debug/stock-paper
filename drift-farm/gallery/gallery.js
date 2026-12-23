// 둘러보기: 게임의 실제 섬·장소 모델을 골라 돌려 보고 확대한다. 게임 저장은 건드리지 않는다(index.html의 메모리 저장소).
import * as THREE from 'three';
import { W, LH_NAME, LH_PART } from './world.js';
import { isleAt, CH } from './isle.js';
import { SITES } from './sites.js';

const $ = id => document.getElementById(id);
const ZONE = ['잔잔한 바다', '푸른 해초밭', '독빛 해역', '암초 미로', '번개 폭풍', '검은 물길', '깊은 바다'];
const EDGE = ['남쪽 가장자리', '동쪽 가장자리', '북쪽 가장자리', '서쪽 가장자리'];
const LH_TXT = [
  { pile: '부서진 접시 안테나들이 겹겹이 쌓여 생긴 섬', tower: '빨갛고 흰 격자 철탑. 꼭대기 흰 레이돔 아래 회랑에 등불이 들어 있어요.' },
  { pile: '쓰러진 종자 사일로 더미. 사일로 윗면은 흙이 덮인 정원이에요.', tower: '공중 정원을 두른 콘크리트 탑. 온실 등롱 위에 씨앗 모양 꼭지가 달려요.' },
  { pile: '십자 모양 의무동 블록이 무너져 쌓인 섬', tower: '두 단으로 된 흰 병동 탑. 면마다 붉은 십자, 지붕엔 초록 십자 신호등.' },
  { pile: '흙 없이 녹슨 철 톱니만 바다에 쌓인 섬. 축 위 작은 톱니가 계단이 돼요.', tower: '작아지는 톱니를 한 축에 쌓은 시계탑. 놋쇠 등롱과 시계판.' },
  { pile: '거대한 나선 코일이 엉켜 쌓인 섬', tower: '구리를 감은 애자 기둥의 테슬라 코일 탑. 큰 고리 속 유리구슬이 등불이에요.' },
  { pile: '부서진 거대 조타륜들이 기대어 선 섬', tower: '돛대 탑. 접힌 돛과 활대, 밧줄, 망대 속 등불, 꼭대기엔 검은 깃발.' },
  { pile: '동면 캡슐이 겹겹이 누운 섬', tower: '세워 둔 동면 캡슐 탑. 어깨에 서리가 끼고 창마다 빛이 새요. 유리 왕관 속 차가운 등.' },
];
const TIMES = [['새벽', .93], ['아침', .06], ['낮', .25], ['저녁', .5], ['밤', .72]];
const WXN = ['맑음', '구름', '흐림', '비', '안개'];

// —— 목록 ——
const items = [];
for (let i = 0; i < 7; i++) items.push({ g: 'lh', i, name: LH_NAME[i], sub: `${ZONE[i]} · 새벽호 ${LH_PART[i]}`, desc: LH_TXT[i].pile, more: '탑: ' + LH_TXT[i].tower });
items.push({ g: 'lh', goal: true, name: '신과의 영토', sub: '한가운데 · 마지막 뭍', desc: '일곱 등대를 모두 밝히면 바닷물이 물러나며 드러나는 땅. 사암 블록 4단 신전과 사방 계단, 금 띠를 두른 오벨리스크, 홈 파인 기둥 열 개(셋은 부러져 누움)가 있어요.', more: '아랫단에는 오래 잠겨 있던 마른 물때 자국이 남아 있어요.' });
const siteOrder = [...SITES].sort((a, b) => (a.k ?? 10 + a.edge) - (b.k ?? 10 + b.edge));
for (const S of siteOrder) items.push({ g: 'site', id: S.id, name: S.name, sub: (S.k != null ? ZONE[S.k] : EDGE[S.edge]) + ' · ' + S.role, desc: S.desc, more: '주의: ' + S.risk, S });

// —— 화면 ——
const css = `
#gal{position:fixed;inset:0;z-index:50;pointer-events:none;font-family:"Do Hyeon",system-ui,sans-serif;color:#f4ecff}
#gal *{box-sizing:border-box}
#gv{position:absolute;inset:0;pointer-events:auto;touch-action:none}
#gl{position:absolute;left:calc(env(safe-area-inset-left) + 8px);top:8px;bottom:8px;width:236px;display:flex;flex-direction:column;gap:6px;pointer-events:auto;transition:transform .25s}
#gal.gclosed #gl{transform:translateX(-260px)}
#gl .tabs{display:flex;gap:4px}
#gl .tabs button,#gt button,#gtog{font:inherit;font-size:14px;color:#f4ecff;background:rgba(18,12,36,.72);border:1px solid rgba(255,255,255,.18);border-radius:9px;padding:6px 10px;cursor:pointer;backdrop-filter:blur(6px)}
#gl .tabs button{flex:1}
#gl .tabs button.on,#gt button.on{background:rgba(255,206,120,.9);color:#2a1a08;border-color:transparent}
#glist{flex:1;overflow-y:auto;background:rgba(14,10,30,.66);border:1px solid rgba(255,255,255,.12);border-radius:12px;padding:4px;backdrop-filter:blur(6px);-webkit-overflow-scrolling:touch}
#glist h4{margin:8px 6px 3px;font-weight:400;font-size:12px;color:#c9b8f0;opacity:.85}
#glist .it{display:block;width:100%;text-align:left;font:inherit;color:inherit;background:none;border:0;border-radius:8px;padding:6px 8px;cursor:pointer}
#glist .it b{font-weight:400;font-size:15px;display:block}
#glist .it small{font-size:11px;opacity:.7}
#glist .it.on{background:rgba(255,206,120,.22);box-shadow:inset 3px 0 0 #ffce78}
#gtog{position:absolute;left:calc(env(safe-area-inset-left) + 252px);top:8px;pointer-events:auto;transition:left .25s}
#gal.gclosed #gtog{left:calc(env(safe-area-inset-left) + 8px)}
#gt{position:absolute;right:calc(env(safe-area-inset-right) + 8px);top:8px;display:flex;flex-wrap:wrap;justify-content:flex-end;gap:4px;max-width:52vw;pointer-events:auto}
#gi{position:absolute;right:calc(env(safe-area-inset-right) + 8px);bottom:8px;width:min(340px,44vw);background:rgba(14,10,30,.74);border:1px solid rgba(255,255,255,.14);border-radius:14px;padding:10px 12px;pointer-events:auto;backdrop-filter:blur(8px)}
#gi h2{margin:0;font-weight:400;font-size:21px;display:flex;align-items:center;gap:8px}
#gi h2 em{font-style:normal;font-size:11px;background:#ffce78;color:#2a1a08;border-radius:6px;padding:1px 6px}
#gi .sub{font-size:12px;color:#c9b8f0;margin:2px 0 6px}
#gi p{margin:0 0 4px;font-size:14px;line-height:1.35}
#gi p.more{font-size:12.5px;opacity:.82}
#gi .hint{font-size:11px;opacity:.55;margin-top:4px}
#gal.mini #gi p,#gal.mini #gi .hint{display:none}
#gwait{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);font-size:16px;background:rgba(14,10,30,.7);padding:8px 16px;border-radius:10px;opacity:0;transition:opacity .3s}
#gwait.on{opacity:1}
body.gallery>*:not(#c):not(#gal):not(script):not(style){display:none!important}
body.gallery .hud,body.gallery #dist,body.gallery #lamp,body.gallery #stats,body.gallery #map,body.gallery #mapcap,body.gallery #toast,body.gallery #tag,body.gallery #joy,body.gallery #netbtn,body.gallery #sailbtn,body.gallery #walkbtn,body.gallery #start,body.gallery #intro,body.gallery #survey,body.gallery #mapback,body.gallery #mapclose{display:none!important}
@media (max-height:440px){#gl{width:212px}#gtog{left:calc(env(safe-area-inset-left) + 228px)}#glist .it{padding:4px 8px}#glist .it b{font-size:14px}#gi h2{font-size:18px}#gi p{font-size:13px}#gl .tabs button,#gt button,#gtog{font-size:13px;padding:4px 8px}}
`;
document.head.appendChild(Object.assign(document.createElement('style'), { textContent: css }));
document.body.classList.add('gallery');
const root = Object.assign(document.createElement('div'), { id: 'gal' });
root.innerHTML = `<div id="gv"></div>
<div id="gl"><div class="tabs"><button data-t="lh" class="on">등대섬·영토</button><button data-t="site">바깥 장소 25</button></div><div id="glist"></div></div>
<button id="gtog">☰ 목록</button>
<div id="gt"></div>
<div id="gi"><h2 id="gin"></h2><div class="sub" id="gis"></div><p id="gid"></p><p class="more" id="gim"></p><div class="hint">한 손가락: 돌리기 · 두 손가락: 확대·축소, 위아래 이동 · 두 번 톡: 처음 시점</div></div>
<div id="gwait">바다를 불러오는 중…</div>`;
document.body.appendChild(root);

let tab = 'lh', cur = null;
function renderList() {
  const L = $('glist'); L.innerHTML = ''; let last = '';
  for (const it of items) { if (it.g !== tab) continue;
    const grp = it.g === 'site' ? it.sub.split(' · ')[0] : '';
    if (grp && grp !== last) { last = grp; L.insertAdjacentHTML('beforeend', `<h4>${grp}</h4>`); }
    const b = document.createElement('button'); b.className = 'it' + (cur === it ? ' on' : '');
    b.innerHTML = `<b>${it.name}</b><small>${it.S ? it.S.role : it.sub.split(' · ')[1]}</small>`;
    b.onclick = () => select(it); L.appendChild(b); }
}
for (const b of root.querySelectorAll('#gl .tabs button')) b.onclick = () => { tab = b.dataset.t; root.querySelectorAll('#gl .tabs button').forEach(x => x.classList.toggle('on', x === b)); renderList(); };
$('gtog').onclick = () => root.classList.toggle('gclosed');
$('gi').onclick = () => root.classList.toggle('mini');

// —— 시점 ——
window.__gal = () => ({ O, T, I: I && { x: I.x, z: I.z, R: I.R }, cam: window.__camAbs });
const O = { tx: 0, ty: 0, tz: 0, yaw: .6, pitch: .32, dist: 120, auto: true };
const T = { ...O };          // 목표값: 손가락이 바꾸고 O가 따라간다
let I = null, bound = null, framed = false, findT = 0, lastP = { p: .25 }, fogK = .45;
function frameTo(cx, cy, cz, r, keepAngle) {
  T.tx = cx; T.ty = cy; T.tz = cz; T.dist = Math.max(18, r * 2.3); bound = r;
  if (!keepAngle) { T.yaw = .6; T.pitch = .34; }
}
function select(it) {
  cur = it; renderList(); framed = false; findT = 0;
  $('gin').innerHTML = it.name + (it.tag ? ` <em>${it.tag}</em>` : ''); $('gis').textContent = it.sub; $('gid').textContent = it.desc; $('gim').textContent = it.more;
  let x, z;
  if (it.goal) { x = W.goal.x; z = W.goal.z; } else if (it.g === 'lh') { const L = W.lh[it.i]; x = L.x; z = L.z; } else { const s = W.sites.find(q => q.id === it.id); x = s.x; z = s.z; }
  I = isleAt(Math.floor(x / CH), Math.floor(z / CH));
  const R = I ? I.R : 30; frameTo(I ? I.x : x, it.g === 'lh' ? 14 : Math.max(2, (I && !I.nol ? I.H * .45 : 1)), I ? I.z : z, R * (it.g === 'lh' ? .9 : 1));
  // 장소별로 보이는 시간대가 있다
  if (it.id === 'ghost5') setTime(.75, true); else if (it.id === 'mirage') setTime(.9, true); else if (autoT) setTime(userP);
  Object.assign(O, T); O.dist = T.dist * 1.4;            // 순간 이동 후 살짝 다가가며 보인다
  parkRaft(); buildTools(); $('gwait').classList.add('on');
}
function parkRaft() {
  const S = window.__raft; if (!S || !I) return;
  const r = (bound || I.R) * 1.02 + 7, a = T.yaw + .55;   // 처음 시점에서 보이는 쪽 물가, 크기 비교용
  S.x = I.x + Math.cos(a) * r; S.z = I.z + Math.sin(a) * r; S.vx = S.vz = 0; S.hd = -a;
}
// 다 지어진 섬 무리를 찾아 실제 크기로 다시 맞춘다
const _b = new THREE.Box3(), _v = new THREE.Vector3(), _s = new THREE.Vector3();
function findIsle() {
  const scene = window.__scene; if (!scene || !I) return null; let hit = null;
  scene.traverse(o => { if (hit || !o.isGroup) return; if (Math.abs(o.position.x - I.x) < .01 && Math.abs(o.position.z - I.z) < .01 && o.children.length) hit = o; });
  return hit;
}
function refine() {
  const g = findIsle(); if (!g) return false;
  _b.makeEmpty(); g.updateMatrixWorld(true);
  g.traverse(o => { if (!o.isMesh || !o.geometry || o.isSprite || !o.visible) return; if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); const bb = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld); if (bb.max.y < -1.5) return; if (bb.getSize(_s).length() > 900) return; _b.union(bb); });
  if (_b.isEmpty()) return false;
  _b.min.y = Math.max(_b.min.y, -.5); _b.getCenter(_v); _b.getSize(_s);
  const r = Math.max(_s.x, _s.z) * .5, h = _s.y;
  T.tx = _v.x; T.tz = _v.z; T.ty = Math.max(1.5, _b.min.y + h * .38); T.dist = cur && cur.goal ? Math.max(60, r * 1.5) : Math.max(16, r * 2.5, h * 1.7, cur && cur.g === 'site' ? I.R * 2.2 : 0); if (cur && cur.g === 'lh') T.pitch = Math.max(T.pitch, .42); bound = r;
  parkRaft(); window.__galDbg = { r, h, c: _v.toArray(), d: T.dist }; return true;
}

// —— 손가락 ——
const P = new Map(); let pinch = null, tap = 0;
const gv = $('gv');
gv.addEventListener('pointerdown', e => { gv.setPointerCapture(e.pointerId); P.set(e.pointerId, { x: e.clientX, y: e.clientY }); T.auto = O.auto = false; if (P.size === 2) pinch = null;
  const now = performance.now(); if (P.size === 1 && now - tap < 300) { if (cur) { framed = false; findT = 0; T.yaw = .6; T.pitch = .34; } } tap = now; });
gv.addEventListener('pointermove', e => { const p = P.get(e.pointerId); if (!p) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
  if (P.size === 1) { T.yaw += dx * .006; T.pitch = Math.max(.03, Math.min(1.45, T.pitch + dy * .005)); }
  else if (P.size === 2) { const [a, b] = [...P.values()], d = Math.hypot(a.x - b.x, a.y - b.y), my = (a.y + b.y) / 2;
    if (pinch) { T.dist = Math.max(6, Math.min(700, T.dist * pinch.d / Math.max(10, d))); T.ty = Math.max(0, Math.min(200, T.ty + (my - pinch.y) * T.dist * .002)); }
    pinch = { d, y: my }; } });
const up = e => { P.delete(e.pointerId); pinch = null; };
gv.addEventListener('pointerup', up); gv.addEventListener('pointercancel', up);
gv.addEventListener('wheel', e => { e.preventDefault(); T.dist = Math.max(6, Math.min(700, T.dist * Math.exp(e.deltaY * .001))); }, { passive: false });

// —— 도구: 시간·계절·안개·회전·점등 ——
let userP = .25, autoT = false, wxI = 0;
function setTime(p, auto) { lastP.p = p; autoT = !!auto; if (!auto) userP = p; const A = window.__ATM; if (A) { A.st.p = p; A.update(0, true); } buildTools(); }
function buildTools() {
  const G = $('gt'); G.innerHTML = ''; const A = window.__ATM;
  const btn = (txt, on, fn) => { const b = document.createElement('button'); b.textContent = txt; if (on) b.classList.add('on'); b.onclick = fn; G.appendChild(b); };
  for (const [n, p] of TIMES) btn(n, Math.abs(lastP.p - p) < .01, () => setTime(p, false));
  btn(A ? A.seasonLabel() : '계절', false, () => { if (A) { A.nextSeason(); A.st.p = lastP.p; A.update(0, true); } buildTools(); });
  btn(fogK < 1 ? '안개 옅게' : '안개 보통', fogK < 1, () => { fogK = fogK < 1 ? 1 : .45; window.__fogK = fogK; buildTools(); });
  btn('자동 회전', T.auto, () => { T.auto = O.auto = !T.auto; buildTools(); });
  btn('날씨: ' + WXN[wxI], wxI > 0, () => { wxI = (wxI + 1) % WXN.length; A?.setWeather?.(wxI); A.st.p = lastP.p; A?.update(0, true); buildTools(); });
}
window.__fogK = fogK;

// —— 매 프레임 ——
let lt = performance.now();
function loop(now) {
  const dt = Math.min(.1, (now - lt) / 1000); lt = now;
  const A = window.__ATM; if (A) A.st.p = lastP.p;            // 시간은 멈춰 둔다
  if (cur) {
    findT += dt; if (!framed && findT > .4) { if (refine()) { framed = true; $('gwait').classList.remove('on'); } else if (findT > 8) { framed = true; $('gwait').classList.remove('on'); } }
    if (T.auto) T.yaw += dt * .12;
    const k = 1 - Math.exp(-dt * 6);
    for (const key of ['tx', 'ty', 'tz', 'yaw', 'pitch', 'dist']) O[key] += (T[key] - O[key]) * k;
    const cp = Math.cos(O.pitch), x = O.tx + Math.cos(O.yaw) * cp * O.dist, z = O.tz + Math.sin(O.yaw) * cp * O.dist, y = Math.max(1.2, O.ty + Math.sin(O.pitch) * O.dist);
    window.__camAbs = { p: [x, y, z], l: [O.tx, O.ty, O.tz] };
    const S = window.__raft; if (S) { S.vx = S.vz = 0; }
    // 목록·설명 카드에 가리지 않게 화면 가운데를 오른쪽 위로 옮긴다
    const C = window.__camera; if (C) { const w = innerWidth, h = innerHeight, gl = root.classList.contains('gclosed') ? 0 : $('gl').offsetWidth + 10, ox = -Math.round(gl / 2), oy = Math.round(h * .06);
      if (!C.view || C.view.offsetX !== ox || C.view.offsetY !== oy || C.view.fullWidth !== w || C.view.fullHeight !== h) { C.setViewOffset(w, h, ox, oy, w, h); C.updateProjectionMatrix(); } }
  }
  requestAnimationFrame(loop);
}

// 게임이 준비되면 시작 화면을 넘기고 첫 등대섬을 보여 준다
function boot() {
  if (!window.__raft || !window.__ATM || !W.lh.length || !window.__ready) return setTimeout(boot, 200);
  setTimeout(() => { const A = window.__ATM; A.st.day = 0; A.setWeather?.(0); setTime(.25); renderList(); select(items[0]); requestAnimationFrame(loop); }, 300);
}
boot();
window.__galSel = i => select(items[i]);
