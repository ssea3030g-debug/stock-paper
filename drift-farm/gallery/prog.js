// 진행 흐름: 등대마다 동력로 공물 → 점등 기록과 새벽호 보급 → 불 켜진 등대 쉼터와 빛길(빠른 이동) →
// 지도 옆 항해 목표 목록 → 신의 영토 엔딩. 그리고 이어하기 저장(가방·상태·배 위치·날짜·지도 탐색).
// game.js가 createProg(X)로 만들고, pickAction의 등대 분기·lightLH·endGame·renderBag에서 부른다.
import { W, LH_NAME, LH_PART, ZONE_NAME, CH } from './world.js';
import { groundAt } from './isle.js';

// —— 등대마다 동력로를 채울 공물: 그 해역 장소에서 얻는 열쇠 재료, 또는 더 비싼 대체 재료 ——
export const OFFER = [
  { opts: [{ part: 1 }, { iron: 6, rope: 4 }], hint: '첫 난파선(잔잔한 바다 바깥 고리)을 세 군데 뒤지면 통신탑 부품이 나와요' },
  { opts: [{ seed: 4, water: 2 }, { potato: 8, water: 2 }], hint: '쌍둥이 온실섬(푸른 해초밭)에서 씨앗을 챙기거나 텃밭에서 길러요' },
  { opts: [{ herb: 3 }, { antidote: 2 }], hint: '약초 군락 섬(독빛 해역)에서 독초를 가려내면 약초를 얻어요' },
  { opts: [{ lens: 1 }, { iron: 8, stone: 6 }], hint: '부서진 등대 잔해(암초 미로)의 톱니를 맞추면 렌즈 함이 열려요' },
  { opts: [{ battery: 2 }, { boltwood: 2 }], hint: '피뢰탑 섬(번개 폭풍)에서 충전하거나 시장 전기 기술자에게 사요' },
  { opts: [{ calib: 1 }, { iron: 6, battery: 1 }], hint: '침몰한 순찰선(검은 물길)이나 시장 전기 기술자에게서 자기 교정기를 구해요' },
  { opts: [{ mineral: 2 }, { tear: 1 }], hint: '심해 열수구(깊은 바다)의 뜨거운 광물로 얼어붙은 동면실을 데워요' },
];
// 불이 켜지면 새벽호 조각에서 나오는 보급
const SUPPLY = [{ cloth: 2, rope: 3, fiber: 3 }, { seed: 4, potato: 4 }, { antidote: 2, herb: 2 }, { iron: 6, plank: 3 }, { battery: 2, iron: 2 }, { plank: 8, rope: 2 }, { cloth: 4, water: 4 }];
// 일곱 조각의 기록: 하나씩 읽으면 새벽호가 왜 떨어졌는지가 드러난다
const LOG = [
  ['통신탑 · 마지막 교신', '"새벽호, 침로를 유지하라. 새벽호, 응답하라." 응답은 없었다. 송신기는 고장 난 것이 아니라, 안쪽에서 손으로 꺼져 있었다.'],
  ['종자 저장고 · 목록', '감자 412종, 보리 90종, 사과나무 접순 30상자. 새 땅에 심을 씨앗이다. 이상하게도 저장고 문은 추락하기 사흘 전에 이미 봉인돼 있었다.'],
  ['의무실 · 진료 기록', '항해 마지막 주, 승무원 여럿이 잠드는 병을 앓았다. 깊은 바다에서 올라온 안개 탓이다. 동면을 앞당기자는 의견이 함장에게 올라갔다.'],
  ['기관실 · 기관 일지', '침로 이탈 2°, 그다음 9°. 고장이 아니다. 누군가 함교에서 직접 키를 틀었다. 기관장은 그 사람의 이름을 적지 않았다.'],
  ['동력부 · 배선도', '이 바다의 일곱 등대는 하나의 전력망으로 묶여 있다. 새벽호의 동력부와 규격이 같다. 새벽호는 이 바다에 처음 온 배가 아니었다.'],
  ['함교 · 함장 일지', '"우리가 돌아가려던 땅은 물에 잠겨 있었다. 일곱 불이 꺼지면 바다가 차오르고, 땅은 잠든다. 깨울 자격이 우리에게 있는지 나는 모르겠다. 그래서 키를 틀었다."'],
  ['동면실 · 명단', '캡슐 마흔 개 가운데 서른아홉이 잠들어 있다. 마지막 한 칸은 비어 있고, 이름표가 지워져 있다. 캡슐 안쪽에 작은 글씨가 남아 있다. "불을 켜는 사람에게."'],
];
const FIN = [
  ['신의 영토', '일곱 빛이 모두 켜지고, 바닷물이 물러났어요.<br>배가 마침내 잠들어 있던 땅에 닿았어요.'],
  ['오벨리스크의 문장', '땅 한가운데 선 돌기둥에 새벽호의 문장이 새겨져 있어요.<br>이 땅은 새벽호가 떠나온 고향이었어요. 바다가 차오르던 날, 사람들은 일곱 불로 땅을 지키며 하늘로 떠났어요.'],
  ['키를 튼 사람', '돌아오던 함장은 물에 잠긴 고향 앞에서 키를 틀었어요.<br>깨울 자격이 없다고 믿었으니까요. 그래서 새벽호는 일곱 조각으로 흩어졌어요.'],
  ['비어 있던 캡슐', '동면실의 서른아홉 캡슐이 하나둘 열려요. 사람들이 눈을 비비며 뭍으로 내려와요.<br>비어 있던 마지막 칸은 당신의 자리였어요. 불을 켜는 사람의 자리.'],
];

export function createProg(X) {
  const { INV, INAME, ST, S, F, ship, ATM, toast, sfx, renderBag, fadeDo, seen, lhSeen, discovered, charted, MAPC } = X;
  const $ = id => document.getElementById(id);
  // —— 저장 ——
  const KEY = 'drift-prog'; let P = { seed: W.seed, logs: [], rest: {}, end: 0 }, cont = false;
  const A0 = Math.floor((W.C.x - W.RW) / MAPC) - 2, B0 = Math.floor((W.C.z - W.RW) / MAPC) - 2, GW = Math.ceil(W.RW * 2 / MAPC) + 5;
  const packSeen = () => { const by = new Uint8Array(Math.ceil(GW * GW / 8)); for (const k of seen) { const [a, b] = k.split(':').map(Number), u = a - A0, v = b - B0; if (u < 0 || v < 0 || u >= GW || v >= GW) continue; const n = v * GW + u; by[n >> 3] |= 1 << (n & 7); }
    let s = ''; for (let i = 0; i < by.length; i += 8192) s += String.fromCharCode.apply(null, by.subarray(i, i + 8192)); return btoa(s); };
  const unpackSeen = b64 => { const s = atob(b64); for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); if (!c) continue; for (let j = 0; j < 8; j++) if (c & 1 << j) { const n = i * 8 + j; seen.add((n % GW + A0) + ':' + (Math.floor(n / GW) + B0)); } } };
  function load() { let s = null; try { s = JSON.parse(localStorage.getItem(KEY)); } catch (e) {} if (!s || s.seed !== W.seed) return;
    P = Object.assign(P, { logs: s.logs || [], rest: s.rest || {}, end: s.end || 0 });
    if (s.inv) for (const k in s.inv) if (typeof s.inv[k] === 'number' && isFinite(s.inv[k])) INV[k] = s.inv[k];
    if (s.st) for (const k in ST) if (typeof s.st[k] === 'number') ST[k] = Math.max(k === 'hp' ? 20 : 0, Math.min(100, s.st[k]));
    if (s.r && isFinite(s.r.x) && isFinite(s.r.z)) { S.x = s.r.x; S.z = s.r.z; S.hd = s.r.hd || 0; S.vx = S.vz = 0; F.x = S.x; F.z = S.z; X.setCam(S.x, S.z); }
    if (typeof s.day === 'number') { ATM.st.day = s.day; ATM.st.p = s.p ?? ATM.st.p; try { ATM.update(0, true); } catch (e) {} }
    for (const k of s.ch || []) charted.add(k); for (const k of s.ls || []) lhSeen.add(k); for (const k of s.dc || []) discovered.add(k);
    if (s.sn) try { unpackSeen(s.sn); } catch (e) {}
    cont = true; window.__cont = true; }
  function save() { if (!X.started()) return; const R = X.raft();
    try { localStorage.setItem(KEY, JSON.stringify({ seed: W.seed, inv: INV, st: ST, r: { x: +R.x.toFixed(1), z: +R.z.toFixed(1), hd: +R.hd.toFixed(3) }, day: ATM.st.day, p: +ATM.st.p.toFixed(4),
      ch: [...charted], ls: [...lhSeen], dc: [...discovered], sn: packSeen(), logs: P.logs, rest: P.rest, end: P.end })); } catch (e) {} }
  load();
  setInterval(save, 8000); addEventListener('pagehide', save); document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
  window.__prog = { save, P };

  // —— 화면 조각: 공물·쉼터 창, 점등 기록 카드, 지도 목표 목록, 엔딩 ——
  const css = document.createElement('style'); css.textContent = `
#lhpanel{position:fixed;inset:0;z-index:33;background:rgba(8,5,20,.62);-webkit-backdrop-filter:blur(3px);backdrop-filter:blur(3px);display:none;align-items:center;justify-content:center;padding:10px}#lhpanel.open{display:flex}
#lhpanel .lp{width:min(100%,640px);max-height:100%;overflow:auto;background:var(--panel-solid,#1a1434);border:1.5px solid var(--line,#4a3e78);border-radius:16px;padding:12px 16px;color:var(--ink,#f4ead8);font-family:"Do Hyeon",system-ui,sans-serif;box-shadow:0 0 0 1px rgba(8,5,20,.8),0 10px 34px rgba(0,0,0,.55),inset 0 1px 0 rgba(255,240,210,.12)}
#lhpanel h2{margin:0 0 4px;font-weight:400;font-size:21px;color:#ffe2b8}#lhpanel p{margin:0 0 9px;font-size:14px;line-height:1.45;opacity:.88}#lhpanel .lx{float:right}
#lhpanel .opt{display:flex;align-items:center;gap:10px;justify-content:space-between;padding:8px 10px;margin:0 0 7px;border-radius:10px;background:rgba(255,240,220,.05);border:1px solid rgba(255,230,190,.12)}
#lhpanel .opt span{display:flex;flex-wrap:wrap;gap:6px;font-size:14px}#lhpanel i{font-style:normal;padding:1px 7px;border-radius:6px;background:rgba(0,0,0,.25)}#lhpanel i.have{color:#a8e08a}#lhpanel i.miss{color:#ff9a8a}
#lhpanel .hint{font-size:13px;color:#cfc0ff;opacity:.9}#lhpanel .row{display:flex;flex-wrap:wrap;gap:8px}
#lhpanel button{font:15px "Do Hyeon",system-ui,sans-serif;border:1px solid var(--line,#4a3e78);border-radius:9px;padding:6px 12px;min-height:36px;background:var(--btn,rgba(255,240,220,.08));color:var(--ink,#f4ead8);cursor:pointer;box-shadow:inset 0 1px 0 rgba(255,255,255,.07),0 2px 0 rgba(0,0,0,.35)}
#lhpanel button.go{background:linear-gradient(180deg,#e8a24a,#c07a2a);border-color:#ffe0a8;color:#2a1408}#lhpanel button:disabled{opacity:.38}
#lhcard{position:fixed;inset:0;z-index:34;display:none;align-items:center;justify-content:center;padding:14px;background:radial-gradient(ellipse at 50% 30%,rgba(255,214,140,.28),rgba(10,6,24,.78) 70%);font-family:"Do Hyeon",system-ui,sans-serif;color:#2a1c10;cursor:pointer}
#lhcard.open{display:flex;animation:lhin .7s ease-out}@keyframes lhin{from{opacity:0}to{opacity:1}}
#lhcard .c{position:relative;width:min(100%,600px);max-height:100%;overflow:auto;padding:16px 22px 14px;border-radius:12px;background:linear-gradient(#f3e3bc,#e6cf9c);box-shadow:0 0 0 2px #6a4a24,0 0 50px rgba(255,200,110,.5),0 14px 40px #000a}
#lhcard .c:before{content:"";position:absolute;inset:0;border-radius:12px;pointer-events:none;box-shadow:inset 0 0 40px rgba(120,80,30,.45)}
#lhcard small{display:block;letter-spacing:.12em;color:#7a5428;font-size:12px}#lhcard h2{margin:2px 0 8px;font-weight:400;font-size:24px;color:#3a2410}
#lhcard blockquote{margin:0 0 10px;padding:8px 12px;border-left:3px solid #a8782f;background:rgba(120,80,30,.1);font-size:15px;line-height:1.55}
#lhcard ul{margin:0;padding:0 0 0 18px;font-size:14px;line-height:1.6}#lhcard .tap{margin-top:8px;text-align:right;font-size:12px;color:#7a5428}
#lhcard .dots{display:flex;gap:5px;margin:2px 0 6px}#lhcard .dots b{width:12px;height:12px;border-radius:50%;background:#8a7a64;box-shadow:inset 0 1px 2px #0006}#lhcard .dots b.on{background:radial-gradient(#fff6c8,#ffb040);box-shadow:0 0 8px #ffb040}
#lhlist{position:fixed;z-index:21;right:calc(env(safe-area-inset-right) + 8px);top:calc(env(safe-area-inset-top) + 48px);width:228px;max-height:calc(100dvh - 84px);overflow:auto;display:none;padding:8px 10px;border-radius:12px;background:rgba(14,10,32,.82);border:1px solid var(--line,#4a3e78);font-family:"Do Hyeon",system-ui,sans-serif;color:#f4ead8;font-size:13px}
body.mapbig #lhlist{display:block}#lhlist h3{margin:0 0 5px;font-weight:400;font-size:15px;color:#ffe2b8}#lhlist .r{padding:5px 0;border-top:1px solid rgba(255,230,190,.1)}
#lhlist .r b{font-weight:400;color:#ffe9c8}#lhlist .r b em{font-style:normal;display:inline-block;min-width:16px;text-align:center;margin-right:4px;border-radius:4px;background:#3a3060;color:#c8b8f0}#lhlist .r.lit b em{background:#ffcf6a;color:#2a1408}
#lhlist h3{cursor:pointer}#lhlist.min .r,#lhlist.min .sum{display:none}#lhlist .r div{font-size:12px;opacity:.82;margin-top:1px}#lhlist i{font-style:normal}#lhlist i.have{color:#a8e08a}#lhlist i.miss{color:#ff9a8a}#lhlist .sum{margin-top:6px;font-size:12px;opacity:.8}
@media (max-height:460px){#lhlist{width:200px;font-size:12px}}
#fin{position:fixed;inset:0;z-index:60;display:flex;align-items:center;justify-content:center;padding:16px;font-family:"Do Hyeon",system-ui,sans-serif;background:linear-gradient(180deg,rgba(20,14,40,.25),rgba(255,214,150,.22) 50%,rgba(20,12,34,.8));animation:lhin 2.4s ease-out}
body.fin .hud,body.fin #joy,body.fin #netbtn,body.fin #sailbtn,body.fin #walkbtn,body.fin #map,body.fin #stats,body.fin #atmo,body.fin #lamp,body.fin #dist,body.fin #toast,body.fin #mapcap{display:none!important}
#fin .c{width:min(100%,640px);text-align:center;padding:18px 22px;border-radius:16px;background:radial-gradient(ellipse at 50% 50%,rgba(16,10,30,.62),rgba(16,10,30,0) 75%);color:#fff6e0;text-shadow:0 2px 12px #000,0 0 30px rgba(255,190,100,.5)}#fin small{letter-spacing:.3em;opacity:.8}#fin h2{font-weight:400;font-size:32px;margin:4px 0 12px;color:#ffe6b0}
#fin p{font-size:17px;line-height:1.7;margin:0 0 14px;animation:lhin 1.6s ease-out}#fin .fst{display:inline-grid;grid-template-columns:auto auto;gap:3px 16px;text-align:left;font-size:15px;margin:4px 0 12px;padding:10px 16px;border-radius:10px;background:rgba(10,6,24,.55)}
#fin button{font:16px "Do Hyeon",system-ui,sans-serif;margin:4px;padding:8px 18px;border-radius:10px;border:1px solid #ffe0a8;background:linear-gradient(180deg,#e8a24a,#c07a2a);color:#2a1408;cursor:pointer}#fin button.ghost{background:rgba(10,6,24,.5);color:#ffe6b0}
#start .cont{margin-top:6px;color:#ffe2b8}#start .newv{margin-top:6px;font:13px "Do Hyeon",system-ui,sans-serif;padding:4px 12px;border-radius:8px;border:1px solid rgba(255,230,190,.3);background:rgba(10,6,24,.4);color:#f4ead8;cursor:pointer}`;
  document.head.appendChild(css);
  const panel = document.createElement('div'); panel.id = 'lhpanel'; panel.innerHTML = '<div class="lp"></div>'; document.body.appendChild(panel);
  const card = document.createElement('div'); card.id = 'lhcard'; card.innerHTML = '<div class="c"></div>'; document.body.appendChild(card);
  const list = document.createElement('div'); list.id = 'lhlist'; document.body.appendChild(list); list.addEventListener('pointerdown', e => { e.stopPropagation(); if (e.target.closest('h3')) { list.classList.toggle('min'); list.dataset.k = ''; } });
  const close = () => panel.classList.remove('open');
  panel.addEventListener('pointerdown', e => { if (e.target === panel) close(); });
  card.addEventListener('click', () => { card.classList.remove('open'); });
  const nm = k => INAME[k] || k, has = o => Object.entries(o).every(([k, v]) => (INV[k] || 0) >= v);
  const chips = o => Object.entries(o).map(([k, v]) => `<i class="${(INV[k] || 0) >= v ? 'have' : 'miss'}">${nm(k)} ${INV[k] || 0}/${v}</i>`).join('');
  const now = () => ATM.st.day + ATM.st.p;

  // 행동 버튼 아래 글: 무엇을 넣으면 켜지는지
  const needTxt = i => { const o = OFFER[i].opts.find(has); return o ? '준비됨 · ' + Object.entries(o).map(([k, v]) => nm(k) + ' ' + v).join(' · ') : Object.entries(OFFER[i].opts[0]).map(([k, v]) => nm(k) + ' ' + v).join(' · ') + ' 필요'; };

  function offer(I) { const i = I.big - 1, O = OFFER[i];
    panel.firstChild.innerHTML = `<button class="lx">닫기</button><h2>${LH_NAME[i]} · ${LH_PART[i]} 동력로</h2>
      <p>등대 밑동에 새벽호의 ${LH_PART[i]} 조각이 박혀 있어요. 동력로가 비어 있어서 불이 들어오지 않아요. 둘 중 하나를 넣으면 켜져요.</p>
      ${O.opts.map((o, n) => `<div class="opt"><span>${chips(o)}</span><button data-o="${n}" class="${has(o) ? 'go' : ''}" ${has(o) ? '' : 'disabled'}>${n ? '대신 이걸로' : '넣고 점등'}</button></div>`).join('')}
      <p class="hint">${O.hint}</p>`;
    panel.firstChild.onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.classList.contains('lx')) return close();
      const o = O.opts[+b.dataset.o]; if (!o || !has(o)) return; for (const [k, v] of Object.entries(o)) INV[k] -= v; close(); renderBag(); X.light(I); };
    panel.classList.add('open'); sfx.whoosh(); }

  // 불이 켜진 뒤: 보급을 받고, 기록 카드를 띄운다(빛이 퍼지는 걸 잠깐 보여 준 다음)
  function onLit(i) { if (!P.logs.includes(i)) { P.logs.push(i); for (const [k, v] of Object.entries(SUPPLY[i])) INV[k] = (INV[k] || 0) + v; renderBag(); }
    save(); setTimeout(() => showLog(i, true), 3200); }
  function showLog(i, fresh) { const n = W.lit.size, all = n >= 7;
    card.firstChild.innerHTML = `<small>새벽호 기록 ${P.logs.indexOf(i) + 1} / 7</small><h2>${LOG[i][0]}</h2><div class="dots">${W.lh.map((_, k) => `<b class="${W.lit.has(k) ? 'on' : ''}"></b>`).join('')}</div>
      <blockquote>${LOG[i][1]}</blockquote>` + (fresh ? `<ul><li>${ZONE_NAME[i]} 둘레의 바닷물이 물러나고, 잠긴 섬이 떠올라요</li><li>새벽호 보급 · ${Object.entries(SUPPLY[i]).map(([k, v]) => nm(k) + ' ' + v).join(' · ')}</li>
      <li>등대 쉼터가 열렸어요 · 쉬기, 다른 불 켜진 등대로 가는 빛길</li><li>지도에 ${ZONE_NAME[i]} 전체가 그려졌어요 · 배 기술 Lv ${1 + n}</li>${all ? '<li><b>일곱 빛이 모두 켜졌어요. 가운데 폭풍 벽이 걷히고 신의 영토가 떠올라요</b></li>' : `<li>남은 등대 ${7 - n}곳 · 나침반이 가장 가까운 곳을 가리켜요</li>`}</ul>` : '') + '<div class="tap">눌러서 닫기</div>';
    card.classList.add('open'); sfx.ding(); }

  // 불 켜진 등대: 쉬기 · 빛길 · 기록
  const restOk = i => now() - (P.rest[i] ?? -9) >= .5;
  function haven(I) { const i = I.big - 1, others = [...W.lit].filter(k => k !== i).sort((a, b) => a - b);
    panel.firstChild.innerHTML = `<button class="lx">닫기</button><h2>${LH_NAME[i]} · 등대 쉼터</h2><p>${LH_PART[i]}의 불빛이 바다를 비춰요. 등대지기 방에는 마른 침상과 공구가 있어요.</p>
      <div class="opt"><span>체력·기력이 차고 배를 고쳐요 (선체 +30)</span><button data-a="rest" class="${restOk(i) ? 'go' : ''}" ${restOk(i) ? '' : 'disabled'}>${restOk(i) ? '쉬기' : '조금 전에 쉬었어요'}</button></div>
      <p class="hint">빛길 · 불 켜진 등대끼리는 빛줄기를 따라 배째 건너갈 수 있어요${others.length ? '' : '. 다른 등대에 불을 켜면 열려요'}</p>
      <div class="row">${others.map(k => `<button data-go="${k}">${LH_NAME[k]}</button>`).join('')}<button data-go="home">출발한 바다</button></div>
      <p class="hint" style="margin-top:8px"><button data-a="log">새벽호 기록 다시 읽기</button></p>`;
    panel.firstChild.onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.classList.contains('lx')) return close();
      if (b.dataset.a === 'rest') { if (!restOk(i)) return; P.rest[i] = now(); close(); fadeDo(() => { ST.hp = 100; ST.sta = 100; ship.SH.hp = Math.min(100, ship.SH.hp + 30); ship.save(); save(); }, '등대에서 푹 쉬었어요 · 체력이 차고 배를 손봤어요'); }
      else if (b.dataset.a === 'log') { close(); showLog(i, false); }
      else if (b.dataset.go) { close(); travel(b.dataset.go === 'home' ? null : +b.dataset.go); } };
    panel.classList.add('open'); sfx.whoosh(); }
  // 등대 섬 바깥의 물: 뗏목이 걸리지 않을 만큼 깊고 넓은 곳 (가운데 쪽을 먼저 본다)
  function harbor(x, z) { const R = Math.max(ship.SH.W, ship.SH.L) / 2 + 4, a0 = Math.atan2(W.C.z - z, W.C.x - x);
    const wet = (px, pz) => { for (let k = 0; k < 8; k++) { const a = k / 8 * 6.283; if (groundAt(px + Math.cos(a) * R, pz + Math.sin(a) * R).h > -1.2) return false; } return groundAt(px, pz).h < -1.2; };
    for (let d = 14; d < 260; d += 3) for (let s = 0; s < 16; s++) { const a = a0 + (s % 2 ? 1 : -1) * Math.ceil(s / 2) * .39, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d; if (wet(px, pz)) return { x: px, z: pz, hd: Math.atan2(x - px, z - pz) }; }
    return { x: x + Math.cos(a0) * 120, z: z + Math.sin(a0) * 120, hd: 0 }; }
  function travel(k) { const L = k == null ? { x: 0, z: 0 } : W.lh[k], h = k == null ? { x: 0, z: 0, hd: Math.PI } : harbor(L.x, L.z);
    fadeDo(() => { X.teleport(h.x, h.z, h.hd); save(); }, k == null ? '빛줄기를 따라 처음 표류한 바다로 돌아왔어요' : '빛줄기를 따라 ' + LH_NAME[k] + ' 앞바다로 건너왔어요'); }

  // 지도 옆 항해 목표: 일곱 등대의 상태와 필요한 공물
  function renderList() { if (!document.body.classList.contains('mapbig')) return;
    const rows = W.lh.map((L, i) => { const key = Math.floor(L.x / CH) + ':' + Math.floor(L.z / CH), lit = W.lit.has(i), ch = charted.has(key), sn = lhSeen.has(key) || ch;
      const st = lit ? '불 켜짐 · 쉼터와 빛길' : !sn ? '아직 못 찾음 · ' + ZONE_NAME[i] : !ch ? '찾음 · 등대 문에서 먼저 지도 등록' : '공물 ' + (OFFER[i].opts.some(has) ? '<i class="have">준비됨</i>' : OFFER[i].opts.map(o => Object.entries(o).map(([k, v]) => `<i class="${(INV[k] || 0) >= v ? 'have' : 'miss'}">${nm(k)} ${v}</i>`).join(' ')).join(' 또는 '));
      return `<div class="r${lit ? ' lit' : ''}"><b><em>${i + 1}</em>${LH_NAME[i]}</b><div>${st}</div></div>`; }).join('');
    const ss = window.__sites, sc = ss ? `장소 발견 ${ss.D.size}/${W.sites.length} · 해결 ${ss.SOL.size}` : '';
    const goal = W.lit.size >= 7 ? '<div class="r lit"><b><em>★</em>신의 영토</b><div>폭풍이 걷혔어요 · 한가운데로</div></div>' : '';
    const html = `<h3>항해 목표 · 등대 ${W.lit.size}/7 <small style="opacity:.6">${list.classList.contains('min') ? '▸' : '▾'}</small></h3>${rows}${goal}<div class="sum">${sc}</div>`; if (list.dataset.k !== html) { list.dataset.k = html; list.innerHTML = html; } }
  setInterval(renderList, 700);

  // 가방 일지에 새벽호 기록
  function renderLogs() { const el = $('sitejr'); if (!el || !P.logs.length) return;
    el.insertAdjacentHTML('afterbegin', P.logs.map(i => `<p class="jr"><b>새벽호 · ${LOG[i][0]}</b>${LOG[i][1]}</p>`).join('')); }

  // —— 시작 화면: 이어하기 / 새 항해 ——
  { const c = document.querySelector('#start .card'), go = c && c.querySelector('.go');
    if (c && cont) { go.textContent = '눌러서 이어하기'; const p = document.createElement('p'); p.className = 'cont'; p.textContent = (ATM.st.day + 1) + '일째 항해 · 등대 ' + W.lit.size + '/7 · 시드 ' + W.seed; go.before(p); }
    if (c) { const b = document.createElement('button'); b.className = 'newv'; b.textContent = '새 항해 시작'; let arm = false; c.appendChild(b);
      b.addEventListener('click', e => { e.stopPropagation(); if (!arm && (cont || W.lit.size)) { arm = true; b.textContent = '한 번 더 누르면 지금 항해를 지우고 새 바다로'; return; } newVoyage(); }); } }
  function newVoyage() { try { for (const k of ['drift-prog', 'drift-sites', 'drift-ship', 'drift-world', 'drift-pirate']) localStorage.removeItem(k); } catch (e) {}
    location.search = '?seed=' + (1 + Math.floor(Math.random() * 99998)); }

  // —— 엔딩: 네 장면 + 항해 기록 ——
  function ending() { P.end = 1; save(); let n = 0; const d = document.createElement('div'); d.id = 'fin'; document.body.appendChild(d); document.body.classList.add('fin'); sfx.ding();
    const ss = window.__sites, show = () => { if (n < FIN.length) { d.innerHTML = `<div class="c"><small>${n + 1} / ${FIN.length}</small><h2>${FIN[n][0]}</h2><p>${FIN[n][1]}</p><button>다음</button></div>`; return; }
      d.innerHTML = `<div class="c"><small>항해 기록</small><h2>불을 켜는 사람</h2><div class="fst"><span>항해한 날</span><b>${ATM.st.day + 1}일</b><span>밝힌 등대</span><b>7 / 7</b><span>찾은 장소</span><b>${ss ? ss.D.size : '-'} / ${W.sites.length}</b><span>해결한 장소</span><b>${ss ? ss.SOL.size : '-'}</b><span>지도에 그린 섬</span><b>${discovered.size}곳</b><span>시드</span><b>${W.seed}</b></div><br><button data-k="stay">계속 둘러보기</button><button class="ghost" data-k="new">새 바다로 항해</button></div>`; };
    show(); d.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.k === 'stay') { d.remove(); document.body.classList.remove('fin'); return; } if (b.dataset.k === 'new') { if (b.dataset.arm) newVoyage(); else { b.dataset.arm = 1; b.textContent = '한 번 더 누르면 새 바다로'; } return; } n++; show(); sfx.burst(.3, 400, 1200, .2); }); }

  return { needTxt, offer, onLit, haven, ending, seenEnding: () => !!P.end, renderLogs, save, cont: () => cont };
}
