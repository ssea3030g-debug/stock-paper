// 표류 농장 · 도입부 — 16-bit 픽셀 RPG 문법의 '기록 영상'. 320×180 → ×6. 모든 프레임은 시간 t의 순수 함수.
import { clamp, lerp, seg, ss, eio, eo, ei, hash, TAU } from '/core/lib.js';

const W = 320, H = 180, DUR = 83;
const GOLD = '#ffd25a', GOLD_RGB = [255, 210, 90];
const C = {
  void: '#07060f', ink: '#0b0a14', deep: '#12102a', navy: '#1b1f4a', blue: '#2c4a9a', sky: '#5b8fd6', ice: '#a8d8f0', white: '#f4f4ff',
  h0: '#171a2e', h1: '#262a46', h2: '#3a4068', h3: '#59618c', h4: '#8890b8', h5: '#c0c6e0',
  amber: '#ffc76a', amber2: '#d98a3a', amber3: '#8a4a22', gold: GOLD,
  pur0: '#2a1250', pur1: '#5a2a9a', pur2: '#8a50d8', pur3: '#c49cff', mag: '#e04a9a',
  red0: '#4a0e1a', red1: '#8a1a2a', red2: '#d8333a', red3: '#ff7a5a',
  fire0: '#a8300e', fire1: '#ff6a1a', fire2: '#ffb030', fire3: '#fff0a0',
  tea0: '#0e3446', tea1: '#17566a', tea2: '#2a8294', tea3: '#6ac0c4',
  sand: '#d9b97a', wood0: '#2a1a10', wood1: '#4a3020', wood2: '#7a5434', wood3: '#a87c4c',
  cy0: '#0f4a5a', cy1: '#2aa8b8', cy2: '#9af0f0', hair: '#2a1c28', jacket: '#3a4a7a', jacket2: '#566aa0', skin: '#e0a07c',
};
const rgb = h => { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };

// —— 캔버스 ——
const buf = document.createElement('canvas'); buf.width = W; buf.height = H;
let g = buf.getContext('2d', { willReadFrequently: true });
const out = document.getElementById('c'); out.width = innerWidth; out.height = innerHeight;
const og = out.getContext('2d'); og.imageSmoothingEnabled = false;
const sceneBuf = document.createElement('canvas'); sceneBuf.width = W; sceneBuf.height = H;
const sg = sceneBuf.getContext('2d'); sg.imageSmoothingEnabled = false;

// —— 픽셀 도구 ——
const B4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const bay = (x, y) => (B4[(y & 3) * 4 + (x & 3)] + .5) / 16;
const R = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(Math.floor(x), Math.floor(y), Math.max(0, Math.floor(w)), Math.max(0, Math.floor(h))); };
const P = (x, y, c) => R(x, y, 1, 1, c);
function Ln(x0, y0, x1, y1, c) { x0 |= 0; y0 |= 0; x1 |= 0; y1 |= 0; const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1; let e = dx + dy; for (let n = 0; n < 900; n++) { P(x0, y0, c); if (x0 === x1 && y0 === y1) break; const e2 = 2 * e; if (e2 >= dy) { e += dy; x0 += sx; } if (e2 <= dx) { e += dx; y0 += sy; } } }
function Ci(cx, cy, r, c) { for (let dy = -r; dy <= r; dy++) { const dx = Math.floor(Math.sqrt(r * r - dy * dy + .25)); R(cx - dx, cy + dy, 2 * dx + 1, 1, c); } }
function ramp(cols, v, x, y) { v = clamp(v) * .9999 * (cols.length - 1); const i = Math.floor(v), f = v - i; return cols[Math.min(cols.length - 1, i + (bay(x, y) < f ? 1 : 0))]; }
const cache = new Map();
function cached(key, w, h, fn) { let c = cache.get(key); if (!c) { c = document.createElement('canvas'); c.width = w; c.height = h; const old = g; g = c.getContext('2d'); g.imageSmoothingEnabled = false; fn(); g = old; cache.set(key, c); } return c; }
const blit = (c, x, y) => g.drawImage(c, Math.floor(x), Math.floor(y));

// —— 글자 ——
const tcache = new Map();
function tbmp(str, font, col, sc) {
  const key = font + '|' + str + '|' + col + '|' + sc; let b = tcache.get(key); if (b) return b;
  const m = document.createElement('canvas').getContext('2d'); m.font = font; const w = Math.ceil(m.measureText(str).width) + 2, px = parseInt(font); const h = px + 5;
  const c0 = document.createElement('canvas'); c0.width = w; c0.height = h; const c0g = c0.getContext('2d', { willReadFrequently: true }); c0g.font = font; c0g.fillStyle = '#fff'; c0g.textBaseline = 'alphabetic'; c0g.fillText(str, 0, px);
  const d = c0g.getImageData(0, 0, w, h), t = rgb(col); for (let i = 0; i < d.data.length; i += 4) { const a = d.data[i + 3] >= 110; d.data[i] = t[0]; d.data[i + 1] = t[1]; d.data[i + 2] = t[2]; d.data[i + 3] = a ? 255 : 0; } c0g.putImageData(d, 0, 0);
  b = c0; if (sc > 1) { b = document.createElement('canvas'); b.width = w * sc; b.height = h * sc; const bg = b.getContext('2d'); bg.imageSmoothingEnabled = false; bg.drawImage(c0, 0, 0, w * sc, h * sc); }
  tcache.set(key, b); return b;
}
function textW(str, font) { const m = document.createElement('canvas').getContext('2d'); m.font = font; return Math.ceil(m.measureText(str).width); }
const F9 = '9px Galmuri9', F11 = '11px Galmuri11', F11B = '11px Galmuri11B';
function T(str, x, y, col, o = {}) { const font = o.font || F9, sc = o.sc || 1; if (o.shadow) g.drawImage(tbmp(str, font, o.shadow, sc), Math.floor(x) + sc, Math.floor(y) + sc); if (o.outline) for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]]) g.drawImage(tbmp(str, font, o.outline, sc), Math.floor(x) + dx * sc, Math.floor(y) + dy * sc); g.drawImage(tbmp(str, font, col, sc), Math.floor(x), Math.floor(y)); }
const typed = (str, u, cps = 14) => str.slice(0, Math.max(0, Math.floor(u * cps)));
function win(x, y, w, h, fill = C.navy) {   // RPG 창: 잉크/흰/은 테두리 + 디더 채움
  R(x, y, w, h, C.ink); R(x + 1, y + 1, w - 2, h - 2, C.white); R(x + 2, y + 2, w - 4, h - 4, C.h4); R(x + 3, y + 3, w - 6, h - 6, fill);
  for (let j = 0; j < h - 6; j++) for (let i = 0; i < w - 6; i += 1) if (((i + j) & 1) === 0 && j % 4 < 2) P(x + 3 + i, y + 3 + j, C.deep);
}

// —— 별밭 ——
function stars(cx, cy, t, o = {}) {
  const n = o.n || 110, seed = o.seed || 1, par = o.par ?? 1, ap = o.appear;
  for (let i = 0; i < n; i++) {
    if (ap != null && t < hash(i + seed * 31) * ap) continue;
    const x = (((hash(i * 1.7 + seed) * W - cx * par) % W) + W) % W, y = (((hash(i * 3.1 + seed * 9) * H - cy * par) % H) + H) % H, k = hash(i * 5.3 + seed * 3);
    const tw = Math.sin(t * (1.5 + k * 3) + i) > .85 ? 1 : 0;
    if (k > .94) { P(x, y, C.white); if (!tw) { P(x - 1, y, C.h4); P(x + 1, y, C.h4); P(x, y - 1, C.h4); P(x, y + 1, C.h4); } }
    else if (k > .7) P(x, y, tw ? C.white : C.ice); else P(x, y, tw ? C.h5 : C.h3);
  }
}

// —— 행성 ——
function planet(cx, cy, r, cols, L = [-.55, -.45], o = {}) {
  const key = `pl${r}${cols.join('')}${L}${o.bands || ''}${o.seed || 0}`;
  const c = cached(key, 2 * r + 2, 2 * r + 2, () => {
    for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
      const d2 = (x * x + y * y) / (r * r); if (d2 > 1) continue; const nz = Math.sqrt(1 - d2), l = (x / r * L[0] + y / r * L[1] + nz * .7); let v = clamp(l * .85 + .1);
      if (o.bands) { const b = Math.sin(y / r * o.bands + Math.sin(x / r * 2 + (o.seed || 0)) * .5) * .5 + .5; v = clamp(v * .75 + b * .3); }
      if (o.clouds) { const k = Math.sin(x * .33 + y * .21 + (o.seed || 0)) + Math.sin(x * .17 - y * .4 + 2) ; if (k > 1.15) v = clamp(v + .38); }
      P(x + r + 1, y + r + 1, ramp(cols, v, x + r, y + r));
    }
  });
  blit(c, cx - r - 1, cy - r - 1);
}

// —— 후프 (뒷모습·정면) ——
function thickLine(x0, y0, x1, y1, w, c) { const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)); for (let i = 0; i <= n; i++) { const f = n ? i / n : 0; R(lerp(x0, x1, f) - w / 2, lerp(y0, y1, f) - w / 2, w, w, c); } }
function hoopBack(x, y, hand = null) {   // (x,y)=발 중앙. hand=[hx,hy]이면 오른팔을 그쪽으로 뻗음
  R(x - 6, y - 10, 5, 10, C.ink); R(x + 1, y - 10, 5, 10, C.ink);                                   // 다리
  R(x - 9, y - 34, 18, 25, C.jacket); R(x - 9, y - 34, 18, 2, C.jacket2); R(x - 9, y - 14, 18, 3, C.h1); R(x - 1, y - 32, 2, 18, C.h1);   // 몸
  R(x - 3, y - 37, 6, 3, C.skin);                                                                    // 목
  R(x - 8, y - 52, 16, 15, C.hair); R(x - 9, y - 48, 18, 8, C.hair); R(x - 3, y - 57, 7, 5, C.hair); R(x - 8, y - 52, 16, 1, C.h3); R(x - 9, y - 47, 1, 6, C.h4);   // 머리 + 정수리 뭉치
  if (hand) { thickLine(x + 8, y - 31, hand[0], hand[1] + 6, 4, C.jacket); R(hand[0] - 2, hand[1], 5, 7, C.skin); } else R(x + 9, y - 33, 4, 20, C.jacket);
  R(x - 13, y - 33, 4, 20, C.jacket); R(x - 13, y - 13, 4, 4, C.skin);                              // 왼팔 + 손
  R(x - 12, y - 9, 1, 5, C.h4); R(x - 14, y - 4, 5, 6, C.gold); P(x - 14, y - 4, C.white); P(x - 10, y + 1, '#b88a2a');   // 끈 + 표찰(보호색)
}
function hoopFront(cy) {   // 뗏목 위 정면. 표찰은 두 손 사이.
  const x = 142, y = 216 - cy;
  R(x - 11, y - 2, 22, 24, C.jacket); R(x - 11, y - 2, 22, 2, C.jacket2); R(x - 11, y + 15, 22, 3, C.h1);      // 몸(앉음)
  R(x - 10, y + 18, 8, 5, C.ink); R(x + 2, y + 18, 8, 5, C.ink);
  R(x - 9, y - 20, 18, 18, C.skin); R(x - 10, y - 25, 20, 9, C.hair); R(x - 4, y - 30, 8, 5, C.hair); R(x - 10, y - 18, 4, 8, C.hair); R(x + 6, y - 18, 4, 8, C.hair);
  P(x - 4, y - 11, C.ink); P(x + 3, y - 11, C.ink); R(x - 2, y - 6, 4, 1, C.wood3);
  R(x - 15, y, 4, 14, C.jacket); R(x + 11, y, 4, 14, C.jacket);
  R(x - 4, y + 8, 8, 6, C.skin); R(x - 2, y + 6, 4, 6, C.gold); P(x - 2, y + 6, C.white); P(x + 1, y + 11, '#b88a2a'); R(x, y + 2, 1, 4, C.h4);
}

// —— 장면 정의 ——
const SC = [];
const add = (id, t0, t1, o) => SC.push({ id, t0, t1, ...o });

// 1. 별밭
add('stars', 0, 6, { fin: 0, fout: .5, fn(t, u) { R(0, 0, W, H, C.void); stars(0, 0, u, { n: 130, seed: 2, appear: 5.2 }); } });

// 2. 선체
const HULL_X = 250;
function hullWall(cx, cy) {
  const top = -70 - cy;
  const y0 = Math.max(0, Math.floor(top));
  // 먼 별과 안테나
  if (top > 0) {
    for (let i = 0; i < 18; i++) { const wx = Math.floor((i * 41 + 7) - cx * .9) , sx = ((wx % 360) + 360) % 360 - 20, hh = 6 + Math.floor(hash(i * 2.3) * 34); R(sx, top - hh, 3, hh, C.h1); R(sx, top - hh, 1, hh, C.h2); if (hash(i * 9.9) > .5) P(sx + 1, top - hh - 1, Math.floor(cx / 12 + i) % 3 ? C.red2 : C.red0); }
    for (let i = 0; i < 6; i++) { const sx = (((i * 97 + 30 - cx * .9) % 420) + 420) % 420 - 40, w = 22 + Math.floor(hash(i + 4) * 20); R(sx, top - 10, w, 10, C.h1); R(sx + 2, top - 12, w - 4, 2, C.h2); R(sx, top - 10, w, 1, C.h3); }
  }
  R(0, y0, W, H - y0, C.h1);
  // 데크 선: 22px 마다
  for (let wy = Math.floor((y0 + cy) / 22) * 22; wy < H + cy + 22; wy += 22) {
    const sy = wy - cy; if (sy < y0 - 1 || sy > H) continue;
    R(0, sy, W, 1, C.h0); R(0, sy + 1, W, 1, C.h2);
    // 창
    for (let wx = Math.floor(cx / 8) * 8 - 8; wx < cx + W + 8; wx += 8) {
      const k = hash(wx * .37 + wy * 1.7), sx = wx - cx, yy = sy + 7;
      if (k < .1) continue;
      const lit = k > .22, fl = lit && hash(wx + wy * 3 + Math.floor(cx / 40)) > .93;
      R(sx, yy, 5, 4, lit ? (k > .85 ? C.amber : C.amber2) : C.deep);
      if (lit) { P(sx, yy, C.amber); if (fl) R(sx - 1, yy - 1, 7, 6, C.amber3); }
    }
  }
  // 세로 이음매
  for (let wx = Math.floor(cx / 64) * 64; wx < cx + W + 64; wx += 64) { const sx = wx - cx; R(sx, y0, 1, H, C.h0); R(sx + 1, y0, 1, H, C.h2); }
  // 위쪽 조명(디더)
  for (let y = y0; y < y0 + 36 && y < H; y++) for (let x = 0; x < W; x++) if (bay(x, y) * 36 > (y - y0)) P(x, y, C.h2);
  // 글씨 '여명' (6배)
  const sx = HULL_X - cx, sy = 40 - cy;
  if (sx > -140 && sx < W && sy > -60 && sy < H) {
    const tb = tbmp('여명', F9, C.h5, 6); g.drawImage(tb, Math.floor(sx), Math.floor(sy));
    g.globalCompositeOperation = 'destination-out';   // 풍화
    for (let i = 0; i < 160; i++) { const wx = Math.floor(HULL_X + hash(i * 1.3) * 120), wy = Math.floor(40 + hash(i * 2.9) * 56); R(wx - cx, wy - cy, 1 + (i % 3 === 0), 1, '#000'); }
    g.globalCompositeOperation = 'source-over';
  }
}
function hullRibs(cx, cy) {
  for (let wx = Math.floor((cx * 1.7) / 110) * 110 - 110; wx < cx * 1.7 + W + 110; wx += 110) {
    const sx = wx - cx * 1.7; R(sx, 0, 14, H, C.h0); R(sx + 1, 0, 2, H, C.h2); R(sx + 12, 0, 2, H, C.void);
    for (let y = ((-cy * 1.2) % 24 + 24) % 24; y < H; y += 24) { P(sx + 4, y, C.h3); P(sx + 9, y, C.h3); }
  }
}
add('hull', 6, 16, { fin: .5, fout: .5, fn(t, u) {
  const cx = u * 15, cy = -140 * ss(seg(u, 6.3, 9.8));
  R(0, 0, W, H, C.void); stars(cx, cy, t, { n: 80, seed: 5, par: .02 });
  hullWall(cx, cy);
  const sx = 340 - u * 26, sy = 108 + Math.sin(u * .7) * 2 - cy * 0;      // 셔틀(자)
  if (cy > -70) { R(sx, sy, 8, 3, C.h5); R(sx + 1, sy - 1, 4, 1, C.h4); R(sx - 2, sy + 1, 2, 1, C.cy2); if (Math.floor(u * 2) % 2) P(sx + 3, sy + 3, C.red2); R(sx - 1, sy + 4, 10, 1, C.h0); }
  hullRibs(cx, cy);
} });

// 3. 창
const WIN = { x: 44, y: 18, w: 232, h: 128 }, TX = 128, TY = 100;
function fogMask(u, x, y) {   // 1 = 김
  const hx = lerp(212, 104, seg(u, 5.4, 6.6));
  if (u > 5.4 && x >= hx + bay(x, y) * 10 && x < 206 && y > 90 + bay(y, x) * 8 && y < 130 - bay(x + 2, y) * 8) return 0;                     // 손바닥이 쓸고 지나간 자리
  const d = lerp(.14, .5, (y - WIN.y) / WIN.h) * (1 - seg(u, 6.9, 8));                // 이후 김이 걷힘
  return bay(x, y) < d ? 1 : 0;
}
add('window', 16, 24, { fin: .5, fout: .5, fn(t, u) {
  R(0, 0, W, H, C.deep);
  for (let x = 0; x < W; x += 40) R(x, 0, 1, H, C.navy);
  R(0, 152, W, 28, C.h0); R(0, 150, W, 2, C.h2);
  R(WIN.x, WIN.y, WIN.w, WIN.h, C.deep);
  g.save(); g.beginPath(); g.rect(WIN.x, WIN.y, WIN.w, WIN.h); g.clip();
  stars(u * 1.5, 0, t, { n: 220, seed: 13, par: 1 });
  planet(196, 62, 26, [C.navy, C.blue, C.sky, C.ice], [-.6, -.5], { clouds: true, seed: 3 });
  g.restore();
  const id = g.getImageData(WIN.x, WIN.y, WIN.w, WIN.h), D = id.data, fc = rgb(C.h4), fc2 = rgb(C.h3);
  const lw = tbmp('후프', F11B, '#fff', 2), tw = lw.width, th = lw.height, tx = TX, ty = TY;
  const lid = lw.getContext('2d').getImageData(0, 0, tw, th).data, writeP = seg(u, 1.6, 4.4);
  for (let j = 0; j < WIN.h; j++) for (let i = 0; i < WIN.w; i++) {
    const x = WIN.x + i, y = WIN.y + j; let f = fogMask(u, x, y);
    if (f) { const lx = x - tx, ly = y - ty; if (lx >= 0 && ly >= 0 && lx < tw && ly < th && lid[(ly * tw + lx) * 4 + 3] > 0 && lx < writeP * tw) f = 0; }
    if (f) { const k = (j * WIN.w + i) * 4, c = (i + j) & 1 ? fc : fc2; D[k] = c[0]; D[k + 1] = c[1]; D[k + 2] = c[2]; }
  }
  g.putImageData(id, WIN.x, WIN.y);
  R(WIN.x - 4, WIN.y - 4, WIN.w + 8, 4, C.h2); R(WIN.x - 4, WIN.y + WIN.h, WIN.w + 8, 6, C.h2); R(WIN.x - 4, WIN.y - 4, 4, WIN.h + 10, C.h2); R(WIN.x + WIN.w, WIN.y - 4, 4, WIN.h + 10, C.h2);
  R(WIN.x - 4, WIN.y + WIN.h + 2, WIN.w + 8, 1, C.h4); R(WIN.x + WIN.w / 2 - 1, WIN.y, 2, WIN.h, C.h1);
  for (let k = 0; k < 5; k++) { const dx = WIN.x + 14 + hash(k * 3.3) * (WIN.w - 28), dy = WIN.y + 60 + hash(k * 8.1) * 50 + Math.min(1, u / 6) * 6; if (fogMask(u, dx | 0, dy | 0)) R(dx, dy, 1, 2, C.ice); }
  const hx = 154, hy = 176, wp = seg(u, 5.4, 6.6), writing = writeP > 0 && writeP < 1;
  if (u > 5.2 && u < 7.2) hoopBack(hx, hy, [lerp(212, 104, wp), 112 + Math.sin(wp * 9) * 3]);
  else if (writing) hoopBack(hx, hy, [tx + writeP * tw - 1, ty + 12 + Math.sin(u * 14) * 2]);
  else hoopBack(hx, hy, u > 1.0 && u < 1.6 ? [tx - 4, ty + 8] : null);
  R(hx - 9, hy - 52, 1, 8, C.ice);
  for (let x = WIN.x; x < WIN.x + WIN.w; x++) if (bay(x, 150) < .5) P(x, 149, C.blue);
} });

// 4a. 계기판
function dial(cx, cy, r, ang, u) {
  Ci(cx, cy, r + 3, C.ink); Ci(cx, cy, r + 1, C.h3); Ci(cx, cy, r, C.h0);
  for (let i = -6; i <= 6; i++) { const a = -Math.PI / 2 + i * .22, c = Math.cos(a), s = Math.sin(a); const hot = i > 3; Ln(cx + c * (r - 7), cy + s * (r - 7), cx + c * (r - 2), cy + s * (r - 2), hot ? C.red2 : C.h5); }
  const a = -Math.PI / 2 + ang * .22 * 6 / 4; const jit = Math.sin(u * 40) * .02 * (ang > 1 ? 3 : 1);
  Ln(cx, cy, cx + Math.cos(a + jit) * (r - 6), cy + Math.sin(a + jit) * (r - 6), C.amber); Ci(cx, cy, 3, C.h4); P(cx, cy, C.ink);
}
add('gauge', 24, 28, { fin: .4, fout: 0, fn(t, u) {
  R(0, 0, W, H, C.h0);
  for (let x = 0; x < W; x += 20) for (let y = 0; y < H; y += 20) { P(x + 2, y + 2, C.h2); }
  R(8, 8, W - 16, H - 16, C.ink); R(10, 10, W - 20, H - 20, C.deep);
  const stage = u < 1.3 ? 0 : u < 2.6 ? 1 : 2, vals = ['0.1', '0.4', '2.0'], ang = [.1, .4, 2.4][stage];
  const ease = stage === 0 ? .1 : stage === 1 ? lerp(.1, .4, ss(seg(u, 1.3, 1.5))) : lerp(.4, 2.4, ss(seg(u, 2.6, 2.9)));
  dial(92, 98, 56, ease * 1.0 + .0, u);
  win(170, 36, 124, 88, C.navy);
  T('침로', 180, 44, C.h5); T('이탈', 180, 56, stage === 2 && (u * 4 | 0) % 2 ? C.red3 : C.h5);
  const n = vals[stage] + '°'; T(n, 180, 76, stage === 2 ? C.red3 : C.amber, { font: F11B, sc: 3, shadow: C.ink });
  R(176, 112, 112, 1, C.h3);
  for (let i = 0; i < 3; i++) { R(180 + i * 38, 118, 28, 4, i <= stage ? (i === 2 ? C.red2 : C.amber) : C.h1); }
  // 경고등
  const on = stage === 2 && (u * 6 | 0) % 2; Ci(284, 22, 5, on ? C.red2 : C.red0); if (on) Ci(284, 22, 2, C.red3);
  R(16, 160, 40, 6, C.h1); for (let i = 0; i < 8; i++) R(18 + i * 5, 161, 3, 4, (i + (u * 5 | 0)) % 5 ? C.h2 : C.cy1);
} });

// 4b. 외부: 자기장
function shipSide(w) {   // 옆모습: 길쭉한 선체
  return cached('ship' + w, w + 20, 40, () => {
    R(10, 12, w, 18, C.h2); R(10, 12, w, 2, C.h4); R(10, 28, w, 2, C.h0); R(w - 10, 8, 22, 22, C.h3); R(w + 6, 12, 12, 14, C.h4); R(0, 14, 12, 14, C.h1); R(0, 18, 4, 6, C.cy1);
    for (let x = 14; x < w - 4; x += 4) { R(x, 17, 2, 1, hash(x) > .2 ? C.amber : C.deep); R(x, 21, 2, 1, hash(x + 9) > .3 ? C.amber2 : C.deep); R(x, 25, 2, 1, hash(x + 3) > .4 ? C.amber : C.deep); }
    for (let x = 30; x < w - 20; x += 50) { R(x, 6, 3, 6, C.h2); R(x - 3, 4, 9, 2, C.h3); }
    R(w - 26, 4, 3, 10, C.h3); P(w - 25, 3, C.red2);
  });
}
add('field', 28, 32, { fin: 0, fout: .4, fn(t, u) {
  R(0, 0, W, H, C.void); stars(u * 2, 0, t, { n: 120, seed: 21, par: 1 });
  planet(268, 38, 9, [C.navy, C.blue, C.sky, C.ice], [-.6, -.5], { clouds: true, seed: 1 });
  // 자기장: 오른쪽 아래 중심의 호
  for (let k = 0; k < 9; k++) {
    const r = 70 + k * 22 + ((u * 14) % 22) * 1, a0 = Math.PI * .75, a1 = Math.PI * 1.45; const fade = 1 - k / 9 * .6;
    for (let a = a0; a < a1; a += .008) { const x = 345 + Math.cos(a) * r, y = 215 + Math.sin(a) * r * .86; if (x < 0 || x >= W || y < 0 || y >= H) continue; if (bay(x | 0, y | 0) < fade * (.5 + .5 * Math.sin(a * 30 - u * 9 + k))) P(x, y, k % 3 === 0 ? C.pur3 : k % 3 === 1 ? C.pur2 : C.pur1); }
  }
  const sh = shipSide(250), ang = -.16 * ss(seg(u, .3, 3.6));
  g.save(); g.translate(40 + u * 6, 118); g.rotate(ang); g.drawImage(sh, 0, -20); g.restore();
  for (let i = 0; i < 12; i++) { const x = (u * 60 + i * 27) % W, y = 100 + hash(i) * 70; if (hash(i * 2.2) > .5) P(x, y, C.pur3); }
} });

// 5a. 복도 (경보): 픽셀마다 깊이를 구해 칠하는 원근 복도
add('corridor', 32, 36, { fin: 0, fout: 0, fn(t, u) {
  const pulse = .5 + .5 * Math.sin(u * 7), sp = u * 2.2, vx = 160, vy = 86;
  const id = g.createImageData(W, H), D = id.data;
  const cols = { a: rgb('#3a0e1c'), b: rgb('#5a1424'), c: rgb('#8a1c30'), seam: rgb('#1a050c'), lit: rgb('#ff7a5a'), lit2: rgb('#d8333a'), door: rgb('#26283a'), dh: rgb('#4a5078') };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const dx = (x - vx + .5) / 130, dy = (y - vy + .5) / 130, ax = Math.abs(dx), ay = Math.abs(dy);
    let z, c, wall = ax * .62 > ay;                               // 좌우 벽 vs 천장/바닥
    z = wall ? 1 / Math.max(ax, .001) : .62 / Math.max(ay, .001);
    const zz = z + sp, f = zz - Math.floor(zz), tx = wall ? (dy / ax) : (dx / ay * .6);
    let base = wall ? cols.b : cols.a;
    if (f < .08) base = cols.seam;
    else if (wall && Math.floor(zz) % 4 === 1 && Math.abs(tx) < .42) base = f > .15 && f < .9 ? (Math.abs(tx) > .38 ? cols.dh : cols.door) : cols.seam;   // 문
    if (!wall && dy < 0 && Math.abs(dx) < .09 && f > .2 && f < .7) base = pulse > .35 ? cols.lit : cols.lit2;                                    // 천장 경보등
    if (wall && f > .3 && f < .55 && Math.abs(tx) < .9 && Math.abs(tx + .35) < .1) base = pulse > .5 ? cols.c : cols.b;
    const fog = clamp((z - 1.2) / 9);                             // 멀수록 어둡게
    const k = (y * W + x) * 4, dk = bay(x, y) < fog ? 1 : 0; const q = dk ? cols.a : base;
    D[k] = q[0]; D[k + 1] = q[1]; D[k + 2] = q[2]; D[k + 3] = 255;
  }
  g.putImageData(id, 0, 0);
  // 소실점 쪽 문틈 빛
  R(vx - 6, vy - 5, 12, 10, C.void); R(vx - 2, vy - 2, 4, 4, pulse > .5 ? C.red2 : C.red1);
  // 달리는 실루엣(소실점으로 향함, 뒷모습)
  for (let i = 0; i < 4; i++) {
    const z = 2.4 + i * .8 + Math.sin(u * 3 + i) * .1, sc = 130 / z, lane = (i % 2 ? .55 : -.5) * (i > 1 ? 1.1 : .7), fx = vx + lane * sc * 1.5, fy = vy + .62 * sc * 1.45 + 3, hgt = sc * 1.25;
    const ph = Math.floor(u * 8 + i) % 2, bob = Math.abs(Math.sin(u * 8 + i)) * 2;
    R(fx - hgt * .12, fy - hgt - bob, hgt * .24, hgt * .5, C.void);                    // 몸
    R(fx - hgt * .12, fy - hgt * .5 - bob, hgt * .1, hgt * .5 + (ph ? 0 : -3), C.void); R(fx + hgt * .02, fy - hgt * .5 - bob, hgt * .1, hgt * .5 + (ph ? -3 : 0), C.void);
    Ci(fx, fy - hgt - bob - hgt * .08, Math.max(2, hgt * .1), C.void);
  }
  if (pulse > .35) { win(6, 6, 66, 22, C.red0); T('경보', 14, 12, C.red3, { font: F11B }); }
} });

// 5b. 기관실
add('engine', 36, 40, { fin: .35, fout: 0, fn(t, u) {
  const zoom = Math.floor(u * 2) * 8;     // 계단식 밀기
  sg.clearRect(0, 0, W, H); const old = g; g = sg;
  R(0, 0, W, H, C.ink);
  for (let x = 0; x < W; x += 16) R(x, 0, 1, H, C.h0);
  R(0, 140, W, 40, C.h0); for (let x = 0; x < W; x += 8) R(x, 140, 1, 40, C.h1); for (let y = 140; y < H; y += 8) R(0, y, W, 1, C.h1);
  // 동력로
  const f = .75 + .25 * Math.sin(u * 11) * Math.sin(u * 5);
  for (let i = 0; i < 40; i++) { const r = 70 - i * 1.5; if (r < 4) break; }
  Ci(160, 80, 52, C.cy0); Ci(160, 80, 40, C.cy1); Ci(160, 80, 26, C.cy2); Ci(160, 80, 12, C.white);
  for (let a = 0; a < 30; a++) { const an = a / 30 * TAU + u * .8, rr = 56; P(160 + Math.cos(an) * rr, 80 + Math.sin(an) * rr * .96, bay(a, a * 3) < f ? C.cy2 : C.cy1); }
  R(150, 0, 20, 30, C.h2); R(150, 130, 20, 20, C.h2); R(148, 28, 24, 3, C.h4); R(148, 128, 24, 3, C.h4);
  for (let i = 0; i < 40; i++) { const k = hash(i * 1.7), x = 100 + k * 120, y = ((140 - (u * 40 + i * 13) % 150)); if (bay(x | 0, y | 0) < .5 * f) P(x, y, C.cy2); }
  // 할머니 실루엣: 레버 앞
  const gx = 78, gy = 152;
  R(gx - 6, gy - 28, 12, 18, C.void); R(gx - 5, gy - 10, 4, 10, C.void); R(gx + 1, gy - 10, 4, 10, C.void); Ci(gx, gy - 33, 5, C.void); Ci(gx, gy - 41, 3, C.void);
  Ln(gx + 5, gy - 24, gx + 22, gy - 40 + Math.sin(u * 8) * 2, C.void); Ln(gx + 4, gy - 22, gx + 20, gy - 36 + Math.sin(u * 8) * 2, C.void);
  R(gx + 20, gy - 56, 3, 30, C.h4); R(gx + 17, gy - 58 + Math.sin(u * 8) * 2, 9, 4, C.red2);
  R(gx - 7, gy - 28, 1, 18, C.cy1); R(gx - 6, gy - 36, 1, 5, C.cy1);
  g = old;
  // 확대
  const cw = W - zoom * 2, ch = Math.round(cw * H / W), cx = 40 + zoom * 1 * .7, cy2 = 30 + zoom * .6;
  g.drawImage(sceneBuf, clamp(cx - 20, 0, W - cw), clamp(cy2 - 10, 0, H - ch), cw, ch, 0, 0, W, H);
  // 셔터(마지막 0.6초)
  const sh = seg(u, 3.4, 3.95); if (sh > 0) { const w = Math.floor(sh * W / 2); R(0, 0, w, H, C.ink); R(W - w, 0, w, H, C.ink); R(w, 0, 2, H, C.h2); R(W - w - 2, 0, 2, H, C.h2); }
} });

// 6a. 끌려 들어감
add('pull', 40, 46, { fin: .5, fout: .3, fn(t, u) {
  R(0, 0, W, H, C.void); stars(u * .6, 0, t, { n: 110, seed: 31, par: .6 });
  // 고리(뒤쪽)
  const gx = 232, gy = 98;
  const ring = (front) => { for (let a = front ? 0 : Math.PI; a < (front ? Math.PI : TAU); a += .004) for (let rr = 118; rr < 150; rr += 2) { if (((rr - 118) / 2 | 0) % 3 === 1) continue; const x = gx + Math.cos(a) * rr * 1.05, y = gy + Math.sin(a) * rr * .24 - Math.cos(a) * 0; if (x < 0 || x >= W || y < 0 || y >= H) continue; if (bay(x | 0, y | 0) < .8 - (rr - 118) / 120) P(x, y, rr % 4 ? C.sand : C.amber2); } };
  ring(false);
  planet(gx, gy, 92, [C.amber3, C.amber2, C.sand, '#f1dca0'], [-.6, -.35], { bands: 22, seed: 4 });
  ring(true);
  planet(62, 46, 17, [C.navy, C.blue, C.sky, C.ice], [-.6, -.5], { clouds: true, seed: 2 });
  // 중력선(보라)
  for (let k = 0; k < 6; k++) { for (let a = 0; a < 1; a += .01) { const x = lerp(250 - k * 12, 62, ss(a)) + Math.sin(a * 9 + u * 3 + k) * 6, y = lerp(130 + k * 8, 46, a * a); if (bay(x | 0, y | 0) < .35 * (1 - a * .4)) P(x, y, C.pur2); } }
  // 배: 점점 작아짐
  const p = eio(seg(u, 0, 6)), sx = lerp(60, 98, p), sy = lerp(150, 88, p), s = lerp(2, 1, p);
  const sh = shipSide(250); g.save(); g.translate(sx, sy); g.rotate(-.5 * p - .1); g.scale(s * .26 + .0, s * .26); g.drawImage(sh, -135, -20); g.restore();
} });

// 6b. 항해일지
add('log', 46, 50.4, { fin: .4, fout: 0, fn(t, u) {
  R(0, 0, W, H, C.void); win(36, 26, 248, 128, C.navy);
  T('항해일지', 52, 36, C.h5); R(52, 50, 216, 1, C.h3);
  const lines = [['… 침로 이탈 2° → 9°', 0.4], ['… 항로 복구 불가', 1.4], ['… 통제 불능', 2.3], ['목적지 — 상실', 3.0]];
  lines.forEach(([s, t0], i) => { const tt = typed(s, u - t0, 16); T(tt, 52, 62 + i * 18, i === 3 ? C.amber : C.white); });
  if ((u * 2 | 0) % 2 === 0) R(52 + (u > 3.0 ? textW(typed(lines[3][0], u - 3.0, 16), F9) + 2 : 4), 62 + 3 * 18 + 8, 5, 2, C.amber);
} });

// 7. 대기권
const PIECES = Array.from({ length: 7 }, (_, i) => ({ vx: -22 + i * 11 + hash(i) * 6, vy: 18 + hash(i * 3) * 14, w: 22 + hash(i * 2) * 26, h: 6 + hash(i * 5) * 9, dx: -10 + i * 6, dy: i % 2 ? 4 : -3, rot: (hash(i * 7) - .5) * .6 }));
function flameTrail(x, y, dxs, dys, n, size) { for (let k = 0; k < n; k++) { const f = k / n, px = x - dxs * f * 26 + (hash(k * 3.1 + x) - .5) * 4, py = y - dys * f * 26 + (hash(k * 5.7 + y) - .5) * 4; const c = f < .2 ? C.fire3 : f < .45 ? C.fire2 : f < .75 ? C.fire1 : C.fire0; R(px, py, size * (1 - f * .6), size * (1 - f * .6), c); } }
add('entry', 50.4, 60, { fin: 0, fout: 0, fn(t, u) {
  const shake = u > 3.1 ? Math.round((Math.sin(u * 61) * 3) * Math.max(0, 1 - (u - 3.1) / 5)) : 0;
  R(0, 0, W, H, C.void); stars(0, u * 3, t, { n: 70, seed: 41, par: 1 });
  const cyc = 330 - u * 4.5, rad = 250;   // 행성 중심(화면 아래), 반지름
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const d = Math.hypot(x - 160, y - cyc); const k = (d - (rad - 70)) / 70;      // 대기의 두께
    if (d <= rad - 70) P(x, y, ramp([C.void, C.pur0, C.deep], clamp((rad - 70 - d) / 120), x, y));
    else if (d <= rad) P(x, y, ramp([C.fire0, C.fire1, C.fire2, C.fire3], k * k, x, y));
  }
  for (let x = 0; x < W; x++) { const y = cyc - Math.sqrt(Math.max(0, rad * rad - (x - 160) * (x - 160))); R(x, y - 1, 1, 2, C.white); }
  g.save(); g.translate(shake, Math.round(shake * .6));
  if (u < 2.7) {
    const hp = seg(u, 0, 2.7), sx = lerp(-40, 150, hp), sy = lerp(10, 66, hp); const sh = shipSide(250);
    g.save(); g.translate(sx, sy); g.rotate(.32); g.scale(.7, .7); g.drawImage(sh, -60, -20); g.restore();
    flameTrail(sx + 6, sy - 4, 1.1, .5, 60, 6);
  } else {
    const k = u - 2.7;
    PIECES.forEach((p, i) => {
      const px = 70 + i * 28 + p.vx * k * .5, py = 24 + (i % 3) * 10 + p.vy * k * .55 + k * k * .9, ang = .32 + p.rot * k;
      g.save(); g.translate(px, py); g.rotate(ang);
      const w = p.w * .9, h = p.h * .9; R(-w / 2, -h / 2, w, h, C.h2); R(-w / 2, -h / 2, w, 2, C.h4); R(-w / 2, h / 2 - 2, w, 2, C.h0); for (let q = 0; q < w / 4 - 1; q++) P(-w / 2 + 2 + q * 3, 0, C.amber);
      if (i % 2) R(-w / 2 - 3, -h / 2 + 1, 4, h - 2, C.red1);
      g.restore(); flameTrail(px - 2, py - 3, -p.vx * .02 + .5, .8, 46, 5);
    });
  }
  g.restore();
} });

// 8. 낙하
add('splash', 60, 68, { fin: 0, fout: .5, fn(t, u) {
  const hz = 104;
  for (let y = 0; y < hz; y++) for (let x = 0; x < W; x++) P(x, y, ramp([C.navy, C.pur0, C.red0, C.amber3, C.amber2], (y / hz) ** 1.4, x, y));
  for (let y = hz; y < H; y++) for (let x = 0; x < W; x++) P(x, y, ramp([C.tea2, C.tea1, C.tea0, C.deep], ((y - hz) / (H - hz)) ** .7, x, y));
  R(0, hz, W, 1, C.amber);
  // 파도 줄무늬
  for (let k = 0; k < 40; k++) { const y = hz + 2 + hash(k) * 70, x = ((hash(k * 2.3) * W + u * (3 + k % 5)) % W); if (bay(x | 0, y | 0) < .6) R(x, y, 4 + (k % 6), 1, C.tea3); }
  // 일곱 번의 충돌
  PIECES.forEach((p, i) => {
    const t0 = .1 + i * .38 + hash(i) * .15, x = 40 + i * 38 + hash(i * 4) * 8, y = hz + 4 + (i % 3) * 3;
    if (u < t0) { const f = (t0 - u); R(x + f * 20, y - f * 110, 2, 8, C.fire3); R(x + f * 20 + 2, y - f * 110 - 6, 2, 10, C.fire1); R(x + f * 20 + 4, y - f * 110 - 14, 2, 10, C.fire0); }
    else {
      const k = u - t0, hmax = 50 * Math.max(0, 1 - k / 3.4), h = hmax * Math.sin(Math.min(1, k / 1.0) * Math.PI / 2);
      for (let r = 0; r < h; r++) { const f = r / Math.max(1, h), w = 3 + (1 - f) * (5 + 3 * Math.min(1, k)) + (hash(r * 3.1 + i) - .5) * 3, c = f > .85 ? C.white : f > .5 ? C.ice : C.white; R(x - w / 2, y - r, w, 1, bay(r, i) < .8 + f * .2 || r < 6 ? c : C.tea3); }
      if (h > 4) for (let q = 0; q < 14; q++) { const a2 = hash(q + i * 9) * Math.PI - Math.PI / 2, rr = k * 18 * hash(q * 1.7 + i), sx2 = x + Math.sin(a2) * rr, sy2 = y - h * .8 + Math.cos(a2) * rr * .3 - rr * .6 + k * k * 8; if (k < 2.6) P(sx2, sy2, C.white); }
      R(x - 10 - k * 4, y - 2, 20 + k * 8, 3, C.white);
      for (let r = 0; r < 3; r++) { const rr = k * (14 + r * 6); if (rr < 70 && bay(r * 3, i) < .7) R(x - rr, y + 2 + r * 2, rr * 2, 1, C.tea3); }
    }
  });
} });

// 9. 아침 + 뗏목
function raftScene(cy, t, u) {
  // 하늘
  for (let y = 0; y < 108; y++) for (let x = 0; x < W; x++) P(x, y - cy, ramp([C.navy, C.pur1, C.mag, C.amber2, C.amber], (y / 108) ** 1.3, x, y));
  // 잔해 실루엣 + 등대
  const sil = (x, w, h, lit) => { R(x, 108 - h - cy, w, h, C.deep); for (let k = 0; k < lit; k++) P(x + 2 + k * 3 % (w - 3), 108 - h + 4 + (k * 5 % Math.max(1, h - 8)) - cy, C.amber); };
  sil(190, 64, 34, 6); sil(262, 40, 22, 3); sil(120, 34, 16, 2); sil(0, 38, 24, 3);
  R(66, 108 - 62 - cy, 6, 62, C.deep); R(64, 108 - 66 - cy, 10, 6, C.deep); R(67, 108 - 72 - cy, 4, 6, C.deep);
  const blink = (u * .5) % 1 < .3; if (blink) { Ci(69, 108 - 69 - cy, 3, C.amber); P(69, 108 - 69 - cy, C.white); for (let a = 0; a < 1; a += .02) for (let r = 4; r < 60; r += 1) { const x = 69 + r, y = 108 - 69 - cy - (r * .12) * (a - .5) * 2; if (bay(x | 0, y | 0) < .25 * (1 - r / 60)) P(x, y, C.amber); } }
  // 바다
  for (let y = 108; y < 300; y++) for (let x = 0; x < W; x++) P(x, y - cy, ramp([C.amber2, C.tea2, C.tea1, C.tea0, C.deep], Math.min(1, (y - 108) / 150), x, y));
  R(0, 108 - cy, W, 1, C.amber);
  for (let k = 0; k < 90; k++) { const y = 112 + hash(k) * 180, x = ((hash(k * 2.3) * W + u * (2 + k % 4)) % W); if (bay(x | 0, y | 0) < .6) R(x, y - cy, 3 + (k % 7), 1, y < 160 ? C.amber2 : C.tea3); }
  // 뗏목: 통나무 + 밧줄 + 널빤지
  const rx = 74, ry = 232 - cy;
  for (let i = 0; i < 4; i++) { R(rx - 4 + (i % 2) * 2, ry + i * 9, 150, 8, C.wood2); R(rx - 4 + (i % 2) * 2, ry + i * 9, 150, 2, C.wood3); R(rx - 4 + (i % 2) * 2, ry + i * 9 + 6, 150, 2, C.wood0); for (let x = 0; x < 150; x += 6) P(rx + x + (i % 2) * 2, ry + i * 9 + 4, C.wood1); Ci(rx - 4 + (i % 2) * 2, ry + i * 9 + 4, 4, C.wood3); Ci(rx - 4 + (i % 2) * 2, ry + i * 9 + 4, 2, C.wood1); }
  for (const x of [rx + 20, rx + 70, rx + 118]) { R(x, ry - 1, 3, 38, C.sand); for (let y = 0; y < 38; y += 3) P(x + 1, ry + y, C.wood2); }
  R(rx + 36, ry + 12, 40, 10, C.wood1); R(rx + 36, ry + 12, 40, 1, C.wood3); T('후프호', rx + 40, ry + 10, C.h5);
  // 랜턴
  const lf = 1 + .06 * Math.sin(u * 13);
  Ci(rx + 128, ry - 6, 8 * lf | 0, C.amber3); R(rx + 126, ry - 8, 5, 8, C.amber2); R(rx + 127, ry - 7, 3, 5, C.amber); P(rx + 128, ry - 5, C.white); R(rx + 125, ry - 10, 7, 2, C.h1);
  for (let a = 0; a < 40; a++) { const rr = 18 + a % 14, an = hash(a) * TAU; if (bay(a, a * 3) < .28) P(rx + 128 + Math.cos(an) * rr, ry - 6 + Math.sin(an) * rr * .5, C.amber3); }
}
function titleText(u, a) {
  const s = '표류 농장', w = textW(s, F11B) * 3, x = Math.floor((W - w) / 2), y = 66;
  const b = tbmp(s, F11B, C.white, 3), ob = tbmp(s, F11B, C.ink, 3), sh = tbmp(s, F11B, C.amber2, 3);
  const c = document.createElement('canvas'); c.width = b.width + 8; c.height = b.height + 8; const cg = c.getContext('2d'); cg.imageSmoothingEnabled = false;
  for (const [dx, dy] of [[-3, 0], [3, 0], [0, -3], [0, 3], [-3, -3], [3, -3], [-3, 3], [3, 3]]) cg.drawImage(ob, 4 + dx, 4 + dy);
  cg.drawImage(b, 4, 4);
  const id = cg.getImageData(0, 0, c.width, c.height); for (let j = 0; j < c.height; j++) for (let i = 0; i < c.width; i++) { if (bay(i, j) > a) id.data[(j * c.width + i) * 4 + 3] = 0; } cg.putImageData(id, 0, 0);
  g.drawImage(c, x - 4, y - 4);
}
add('dawn', 68, 83, { fin: .5, fout: .6, fn(t, u) {
  const cy = 120 * ss(seg(u, 1.6, 5.2));
  raftScene(cy, t, u);
  hoopFront(cy);
  if (u > 4.2 && u < 7.2) { const a = Math.min(1, seg(u, 4.2, 5)) * (1 - seg(u, 6.6, 7.2)); if (a > 0) T('120년 뒤', 14, 160, C.h5, { shadow: C.ink }); }
  if (u > 7.4) { const dk = ss(seg(u, 7.4, 8.4)); if (dk > 0) { for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (bay(x, y) < dk * 1.01) P(x, y, C.ink); } }
  if (u > 8.6) { stars(0, 0, t, { n: 50, seed: 77, appear: 0 }); titleText(u, seg(u, 8.6, 10.2)); }
} });

// —— 사후 처리: 기록 영상 색(64색) → 풀컬러 홍수, 팔레트 단계 페이드 ——
function post(t, sc, u) {
  const id = g.getImageData(0, 0, W, H), D = id.data;
  const memory = t < 71;   // 추락 이전 + 아침 앞부분은 '기록'
  const flood = sc.id === 'dawn' ? seg(u, 3.2, 7.0) : (t < 68 ? 0 : 0);
  const mul = [1, .66, .38, .14, 0];
  let fadeLvl = 0, whiteLvl = 0;
  const fin = sc.fin ?? 0, fout = sc.fout ?? 0;
  if (fin > 0 && t - sc.t0 < fin) fadeLvl = Math.ceil(4 * (1 - (t - sc.t0) / fin));
  if (fout > 0 && sc.t1 - t < fout) fadeLvl = Math.max(fadeLvl, Math.ceil(4 * (1 - (sc.t1 - t) / fout)));
  if (sc.id === 'entry' && u > 8.55) whiteLvl = Math.ceil(4 * (u - 8.55) / 1.05);
  if (sc.id === 'splash' && u < .35) whiteLvl = Math.ceil(4 * (1 - u / .35));
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4; let r = D[i], gg = D[i + 1], b = D[i + 2];
    const isGold = r === GOLD_RGB[0] && gg === GOLD_RGB[1] && b === GOLD_RGB[2];
    if (!isGold) {
      let useMemory = memory;
      if (sc.id === 'dawn') { const sweep = H * (1 - flood) * 1.25 - 8; useMemory = flood < 1 && (y + (bay(x, y) - .5) * 40) < sweep + 0 ? true : (flood <= 0); if (flood >= 1) useMemory = false; }
      if (useMemory) { r = Math.round(r / 255 * 4) * 64; gg = Math.round(gg / 255 * 4) * 64; b = Math.round(b / 255 * 4) * 64; }
    }
    if (fadeLvl) { const m = mul[fadeLvl]; r = r * m + 11 * (1 - m); gg = gg * m + 10 * (1 - m); b = b * m + 20 * (1 - m); }
    if (whiteLvl) { const m = [0, .35, .65, .9, 1][whiteLvl]; r = r + (255 - r) * m; gg = gg + (255 - gg) * m; b = b + (255 - b) * m; }
    D[i] = r; D[i + 1] = gg; D[i + 2] = b;
  }
  g.putImageData(id, 0, 0);
}

// —— 렌더 ——
function sceneAt(t) { for (const s of SC) if (t >= s.t0 && t < s.t1) return s; return SC[SC.length - 1]; }
window.DUR = DUR;
window.render = (t) => {
  const sc = sceneAt(t), u = t - sc.t0;
  g.globalCompositeOperation = 'source-over'; sc.fn(t, u); post(t, sc, u);
  const s = Math.min(Math.floor(out.width / W), Math.floor(out.height / H)) || Math.min(out.width / W, out.height / H);
  og.fillStyle = '#000'; og.fillRect(0, 0, out.width, out.height); og.imageSmoothingEnabled = false;
  const dw = W * s, dh = H * s; og.drawImage(buf, Math.floor((out.width - dw) / 2), Math.floor((out.height - dh) / 2), dw, dh);
};

// —— 소리 이벤트 (mix.py가 읽는다) ——
window.EV = [
  ...SC.map(s => ({ t: s.t0, type: 'sec', id: s.id, t1: s.t1 })),
  ...Array.from({ length: 14 }, (_, i) => ({ t: .6 + hash(i * 1.9) * 4.8, type: 'twinkle', v: .4 + hash(i) * .5 })),
  { t: 7.6, type: 'shuttle' },
  ...[1.7, 2.1, 2.5, 2.9, 3.3, 3.7, 4.1, 4.4].map(x => ({ t: 16 + x, type: 'squeak' })), { t: 21.6, type: 'wipe' },
  { t: 24.0, type: 'blip', f: 900 }, { t: 25.3, type: 'blip', f: 1100 }, { t: 26.6, type: 'blip', f: 1400 }, { t: 26.9, type: 'warn' },
  { t: 32.0, type: 'siren0' }, ...[33, 33.7, 34.5, 35.2].map(x => ({ t: x, type: 'pa' })), ...Array.from({ length: 14 }, (_, i) => ({ t: 32 + i * .28, type: 'foot' })),
  { t: 36.0, type: 'reactor' }, { t: 39.4, type: 'door' },
  ...[[46.4, '… 침로 이탈 2° → 9°'], [47.4, '… 항로 복구 불가'], [48.3, '… 통제 불능'], [49.0, '목적지 — 상실']].flatMap(([t0, s]) => Array.from({ length: s.length }, (_, i) => ({ t: t0 + i / 16, type: 'type' }))),
  { t: 53.1, type: 'break' }, ...PIECES.map((p, i) => ({ t: 53.1 + .1 * i, type: 'crack', v: .5 + hash(i) * .5 })),
  { t: 60.0, type: 'flash' }, ...PIECES.map((p, i) => ({ t: 60.1 + i * .38 + hash(i) * .15 + .1, type: 'splash', v: .5 + hash(i * 3) * .5 })),
  { t: 70.4, type: 'bell' }, { t: 72.4, type: 'bell' }, { t: 74.4, type: 'bell' }, { t: 76.4, type: 'title' },
];
window.TEXTS = (t) => {
  const sc = sceneAt(t), u = t - sc.t0, o = [];
  if (sc.id === 'hull') o.push({ id: 'hull', text: '여명', x0: 0, y0: 0, x1: W, y1: H, pass: true });
  if (sc.id === 'window' && u > 4.4 && u < 5.6) o.push({ id: 'hoop', text: '후프', x0: 150, y0: 38, x1: 175, y1: 60, pass: true });
  if (sc.id === 'gauge') o.push({ id: 'gauge' + (u < 1.3 ? 0 : u < 2.6 ? 1 : 2), text: '침로 이탈 ' + ['0.1°', '0.4°', '2.0°'][u < 1.3 ? 0 : u < 2.6 ? 1 : 2], x0: 170, y0: 36, x1: 294, y1: 124 });
  if (sc.id === 'log') o.push({ id: 'log', text: '항해일지 침로 이탈 항로 복구 불가 통제 불능 목적지 상실', x0: 36, y0: 26, x1: 284, y1: 154, pass: true });
  return o;
};

Promise.all([document.fonts.load(F9, '여명후프'), document.fonts.load(F11, '표류 농장'), document.fonts.load(F11B, '표류 농장 후프 경보')]).then(() => { window.render(0); window.READY = true; });
