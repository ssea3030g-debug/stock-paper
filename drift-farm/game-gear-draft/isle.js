// Islands as real terrain: a height field (beach → cliffs → hills) shared by the mesh, the walking code and the map,
// painted into a per-island pixel texture (wet sand, sand, grass, rock strata, dirt paths, flowers), dressed with palms,
// broadleaf trees, bushes, grass tufts, boulders, sea stacks, driftwood and things to gather; lighthouses get a brick tower
// with weathering, an iron gallery, a glazed lantern room with a lens, a verdigris dome, a keeper's cottage, a wall and a pier.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { PX, ramp, hex, h2, fbm, texOf, cobbles, glow } from './px.js';
import { worldUV, mat, house } from './kit.js';
import { beamCard } from './fx.js';
import { W, lmAt, nearLM, zoneIdx, zoneOfIsle, inWorld } from './world.js';

export const CH = 80;
const ss = x => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
const NAME_A = ['갈매기', '달빛', '소라', '바람', '고래', '산호', '안개', '모래', '물새', '해초', '노을', '조개', '파도', '별빛', '거북'];
const NAME_B = ['섬', '섬', '섬', '곶', '암초', '언덕'];
const TYPE = {
  atoll: { H: .5, bw: .55, cs: .3 }, meadow: { H: 1.8, bw: .24, cs: .28 },
  forest: { H: 2.6, bw: .2, cs: .25 }, rocky: { H: 3.1, bw: .2, cs: .22 },
};
export const TYPE_LABEL = { atoll: '모래톱', meadow: '풀밭섬', forest: '숲섬', rocky: '바위섬' };
const cache = new Map();
// Deterministic layout, shared by the world, the walking code and the map
export function isleAt(cx, cz) {
  const k = cx + ':' + cz; if (cache.has(k)) return cache.get(k);
  const hs = (a, b, c) => h2(a + W.ox, b + W.oz, c); let I = null; const LM = lmAt(cx, cz), zn = zoneIdx(cx * CH + 40, cz * CH + 40), ZP = zoneOfIsle(cx * CH + 40, cz * CH + 40);
  if (LM || W.sl.has(k) || (!(cx === 0 && cz === 0) && !nearLM(cx, cz) && inWorld(cx * CH + 40, cz * CH + 40) && hs(cx, cz, 11) < ZP.dens)) {
    const lh = LM ? !LM.goal : W.sl.has(k), R = LM ? LM.R : lh ? 12 + hs(cx, cz, 14) * 3 : ZP.reef ? 3 + hs(cx, cz, 14) * 5 : 6 + hs(cx, cz, 14) * 8, tr = hs(cx, cz, 15);
    const type = LM ? LM.type : lh ? 'rocky' : tr < ZP.mix[0] ? 'atoll' : tr < ZP.mix[1] ? 'meadow' : tr < ZP.mix[2] ? 'forest' : 'rocky', P = TYPE[type];
    const nm = NAME_A[Math.floor(hs(cx, cz, 34) * NAME_A.length)];
    I = { cx, cz, x: LM ? LM.x : cx * CH + 18 + hs(cx, cz, 12) * 44, z: LM ? LM.z : cz * CH + 18 + hs(cx, cz, 13) * 44, R, r: R, type, lh, H: P.H * (.8 + R / 20) * (lh ? .62 : 1), bw: P.bw, cs: P.cs,
      hx: (hs(cx, cz, 16) - .5) * R * .5, hz: (hs(cx, cz, 17) - .5) * R * .5, ph: [hs(cx, cz, 31) * 6.283, hs(cx, cz, 32) * 6.283, hs(cx, cz, 33) * 6.283],
      name: LM ? LM.name : lh ? nm + ' 등대섬' : nm + NAME_B[Math.floor(hs(cx, cz, 35) * NAME_B.length)] };
    if (LM) { if (LM.goal) { I.goal = true; I.sunk = true; I.dz = -(I.H * 1.6 + .9); } else I.big = LM.i + 1; I.part = LM.part; }
    if (LM && LM.i === 3) { I.shape = 'gears'; I.R = I.r = 30; I.H = .9; I.gears = gearPile(); }   // 톱니의 등대: 바다에 쌓인 거대한 톱니바퀴 더미
    if (!LM && !lh && hs(cx, cz, 60) < (zn === 7 ? .3 : .16)) { I.sunk = true; I.dz = -(I.H * 1.6 + .9); }   // a drowned islet: it only shows once a lighthouse has pushed the water back
    I.zone = zn; I.lift = 0;
    I.shore = R;
    if (!I.gears) { const eh = heightAt(I, I.hx, I.hz, true); if (eh > 1.1) { let bt = null;
        for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283 + hs(cx, cz, 37), e = R * prof(I, a) * 1.04, sx = Math.cos(a) * e, sz = Math.sin(a) * e, L = Math.hypot(sx - I.hx, sz - I.hz); if (!bt || L > bt.L) bt = { a, sx, sz, L }; }
        const side = hs(cx, cz, 38) > .5 ? 1 : -1, mx = (bt.sx + I.hx) / 2, mz = (bt.sz + I.hz) / 2, dx = I.hx - bt.sx, dz = I.hz - bt.sz, dl = Math.hypot(dx, dz) || 1;
        const pts = [[bt.sx, bt.sz], [mx - dz / dl * side * R * .22, mz + dx / dl * side * R * .22], [I.hx, I.hz]], cum = [0];
        for (let k = 1; k < pts.length; k++) cum.push(cum[k - 1] + Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]));
        I.trail = { pts, cum, L: cum[cum.length - 1], eh }; } }
    if (I.gears) { const T = I.gears.top; I.lp = { x: T.x, z: T.z, h: T.top, a: Math.atan2(T.z, T.x) }; }
    else if (lh) { let best = null; for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283 + hs(cx, cz, 36), x = Math.cos(a) * R * .3, z = Math.sin(a) * R * .3, h = heightAt(I, x, z, true); if (!best || h > best.h) best = { x, z, h, a }; } I.lp = best; }
  }
  cache.set(k, I); return I;
}
// Coastline wobble (the sea shader uses the same formula for the surf)
export const prof = (I, a) => 1 + .12 * Math.sin(3 * a + I.ph[0]) + .08 * Math.sin(5 * a + I.ph[1]) + .05 * Math.sin(9 * a + I.ph[2]);
// Height above sea level at a point in island-local metres
export function heightAt(I, lx, lz, raw, ng) {
  const a = Math.atan2(lz, lx), d = Math.hypot(lx, lz) / (I.R * prof(I, a)), n = fbm(lx * .11 + I.cx * 17.3, lz * .11 + I.cz * 9.1, 5, 3);
  let h;
  if (I.gears) h = -2.4 + (n - .5) * .8;
  else if (d >= 1) h = -(d - 1) * I.R * .3;
  else { const t = 1 - d, beach = Math.min(1, t / I.bw) * .5, rise = ss((t - I.bw * .7) / I.cs), pk = Math.exp(-((lx - I.hx) ** 2 + (lz - I.hz) ** 2) / (I.R * I.R * .16));
    const band = Math.min(1, rise * (1 - rise) * 4), rg = 1 - Math.abs(2 * fbm(lx * .16 + I.cz * 5.7, lz * .16 + I.cx * 3.3, 7, 3) - 1);
    h = beach + rise * I.H * (.4 + .6 * n + .55 * pk + .35 * (rg - .5));
    if (!raw) { h += (fbm(lx * 1.1 + 9, lz * 1.1, 13, 4) - .5) * 2.8 * band * Math.min(1, I.H / 2);       // craggy wall
      const tq = h * 1.7, fl = Math.floor(tq); h += ((fl + ss(tq - fl)) / 1.7 - h) * band * .8 * Math.min(1, I.H / 1.5); } }   // ledges
  if (!I.gears) h += (n - .5) * .16 * Math.max(0, Math.min(1, 1.25 - d));
  if (I.trail && !raw) { const tq = trailQ(I, lx, lz); if (tq.d < 3) { const T = I.trail, u = Math.max(0, Math.min(1, tq.s / T.L)), tg = .3 + (T.eh - .3) * u, wp = 1 - ss((tq.d - 1.0) / 1.5); h += (tg - h) * wp; } }
  if (I.lp && !raw && !I.gears) { const q = Math.hypot(lx - I.lp.x, lz - I.lp.z), w = 1 - ss((q - 5.2) / 2.2); h += (I.lp.h + .05 - h) * w;
    const ux = Math.cos(I.lp.a), uz = Math.sin(I.lp.a), s = (lx - I.lp.x) * ux + (lz - I.lp.z) * uz, pd = Math.abs(-(lx - I.lp.x) * uz + (lz - I.lp.z) * ux);
    const L = I.R * prof(I, I.lp.a) - Math.hypot(I.lp.x, I.lp.z);
    if (s > 0 && s < L + 2) { const tg = I.lp.h + .05 + (.35 - I.lp.h) * Math.max(0, Math.min(1, (s - 4.6) / Math.max(1, L - 4.6))), wp = (1 - ss((pd - 1.2) / 1.4)) * Math.min(1, s / 3); h += (tg - h) * wp; } }
  if (I.gears && !ng) h = Math.max(h, gearTop(I, lx, lz));
  return Math.max(h + (I.dz || 0), -3.5 + (I.dz || 0));
}
// ---- the gear pile (톱니의 등대): flat iron gears stacked off-centre like a collapsed gear train, small gears on axles as a stair,
// and one giant gear standing upright, half sunk. Walking uses the gear tops (gearTop); the meshes are built in buildGears.
function gearR(g, th) {                       // outline radius at world angle th: trapezoid teeth on a rim
  const u = (th - g.ph) * g.N / 6.2832 + .5, f = u - Math.floor(u), t = Math.min(1, Math.max(0, (.27 - Math.abs(f - .5)) / .08));
  return g.ro - g.dp + g.dp * t * t * (3 - 2 * t);
}
function inHole(g, r, th) {                   // between the spokes (lightening holes)
  if (!g.holes || r < g.ro * .34 || r > g.ro * .66) return false;
  const sp = 6.2832 / g.holes, da = th - g.ph2 - Math.round((th - g.ph2) / sp) * sp; return Math.abs(Math.sin(da)) * r > g.ro * .1 && Math.cos(da) > 0;
}
export function gearPile() {
  const G = [], st = [];
  const L0 = { x: -2, z: -1, ro: 17, dp: 1.0, N: 44, ph: .05, top: 1.6, bot: -3.2, kind: 'big' };                             // the sea-level gear everything rests on
  const B = { x: -25.4, z: -9.7, ro: 9, dp: .9, N: 24, ph: .3, top: 1.2, bot: -3.2, holes: 5, ph2: .4, kind: 'big' };            // meshing with it, half awash
  const D = { x: 18.6, z: 6.6, ro: 6, dp: .7, N: 16, ph: .1, top: 1.2, bot: -3.2, kind: 'big' };                                 // the landing gear
  const A = { x: 0, z: 0, ro: 13, dp: .9, N: 34, ph: .1, top: 4.4, bot: 2.8, kind: 'big', shaft: 1.6 };
  const C = { x: 4, z: 3, ro: 8.6, dp: .75, N: 24, ph: .2, top: 7.4, bot: 5.9, kind: 'big', shaft: 4.4 };
  const T = { x: 5.6, z: 4.6, ro: 6.2, dp: .65, N: 18, ph: 0, top: 10.6, bot: 9.1, kind: 'big', shaft: 7.4 };
  G.push(L0, B, D, A, C, T);
  // the stair: small gears on axles, each one 0.45 m above the last, wound around the next tier
  const stair = (cx, cz, r0, r1, a0, da, h0, h1, base) => { const n = Math.max(1, Math.round((h1 - h0) / .45));
    for (let i = 0; i < n; i++) { const u = n > 1 ? i / (n - 1) : 1, rr = r0 + (r1 - r0) * u, a = a0 + da * i;
      st.push({ x: cx + Math.cos(a) * rr, z: cz + Math.sin(a) * rr, ro: 1.45, dp: .28, N: 12, ph: i * .7, top: h0 + (h1 - h0) * (i + 1) / n, kind: 'step', base }); } };
  stair(0, 0, 15.0, 13.6, .55, .11, 1.6, 3.95, 1.6);        // from the sea-level gear up onto the big gear
  stair(C.x, C.z, 10.4, 9.0, 2.55, .15, 4.4, 6.95, 4.4);    // across the big gear, round the second tier
  stair(T.x, T.z, 7.7, 6.6, 3.55, .2, 7.4, 10.15, 7.4);     // round the top tier to the lighthouse
  G.push(...st);
  const V = { x: -9, z: 24, ro: 13.5, dp: 1.2, N: 32, ph: 0, holes: 6, ph2: .25, yc: .6, th: 2.2, ang: Math.atan2(24, -9) + Math.PI / 2 };   // standing upright, half drowned
  return { list: G, top: T, V, part: { x: -1.5, z: -8 } };
}
export function gearTop(I, lx, lz) {
  let h = -99;
  for (const g of I.gears.list) { if (g.top <= h) continue; const dx = lx - g.x, dz = lz - g.z, r = Math.hypot(dx, dz); if (r > g.ro + .15) continue;
    const th = Math.atan2(dz, dx); if (r <= gearR(g, th) + .12 && !inHole(g, r, th)) h = g.top; }
  return h;
}
// nearest point on the trail: distance off it and how far along it is
export function trailQ(I, x, z) { const T = I.trail; let best = { d: 1e9, s: 0 };
  for (let k = 1; k < T.pts.length; k++) { const [ax, az] = T.pts[k - 1], [bx, bz] = T.pts[k], vx = bx - ax, vz = bz - az, l2 = vx * vx + vz * vz, u = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / l2)), d = Math.hypot(x - ax - vx * u, z - az - vz * u);
    if (d < best.d) best = { d, s: T.cum[k - 1] + u * Math.sqrt(l2) }; } return best; }
// Ground under any world point (−4 = open sea)
export function groundAt(x, z) {
  const cx = Math.floor(x / CH), cz = Math.floor(z / CH); let best = -4, bi = null;
  for (let a = cx - 1; a <= cx + 1; a++) for (let b = cz - 1; b <= cz + 1; b++) { const I = isleAt(a, b); if (!I) continue; const lx = x - I.x, lz = z - I.z;
    if (lx * lx + lz * lz > (I.R * 1.7) ** 2) continue; const h = heightAt(I, lx, lz) + (I.lift || 0); if (h > best) { best = h; bi = I; } }
  return { h: best, I: bi };
}

export const getMats = () => mats();
export const groundMats = new Set();   // per-island terrain materials, so the season can tint them
let M = null;
function mats() {
  if (M) return M;
  const trunkP = new PX(8, 16), TR = ramp(['#2a1a10', '#46301c', '#64482a', '#806040'], .3);
  trunkP.fill((x, y) => TR(y % 4 === 0 ? .15 : .55 + (x === 2 ? .25 : 0) + (h2(x, y, 5) - .5) * .2, x, y));
  const barkP = new PX(16, 16), BK = ramp(['#1c140e', '#2e2016', '#42301e', '#56402a'], .3);
  barkP.fill((x, y) => BK(.5 + (x % 4 === 0 ? -.3 : 0) + (h2(x, y >> 2, 6) - .5) * .3, x, y));
  const frondP = new PX(40, 10), FR = ramp(['#1a3e2a', '#24583a', '#32784a', '#4c9a54', '#76ba62'], .25);
  frondP.fill((x, y) => { const c = 4.5, w = 4.6 * Math.pow(Math.sin(Math.PI * Math.min(1, (x + 2) / 41)), .7), dy = Math.abs(y - c);
    if (dy < .8) return FR(.25, x, y); if (dy > w) return null; if ((x + Math.round(dy * 1.3)) % 3 === 0) return null; return FR(.85 - dy / 7 - x / 90, x, y); });
  frondP.outline(.35);
  const tuftP = new PX(16, 12), TG = ramp(['#22483a', '#306440', '#428048', '#5c9c52', '#86b862'], .25);
  tuftP.fill((x, y) => { const blade = [1, 3, 4, 6, 8, 9, 11, 13, 14].includes(x), top = 12 - Math.round(4 + h2(x, 0, 7) * 8); return blade && y >= top ? TG(.3 + (12 - y) / 14 + (x % 3) * .08, x, y) : null; });
  const fibP = new PX(16, 20), FG = ramp(['#2a4a24', '#46703a', '#6a9450', '#a8c070', '#e0e0b0'], .25);
  fibP.fill((x, y) => { const blade = x % 2 === 0, top = Math.round(3 + h2(x, 1, 8) * 6); if (!blade || y < top) return null; return FG(y < top + 2 ? .95 : .3 + (20 - y) / 28, x, y); });
  const glassP = new PX(48, 32), glassE = new PX(48, 32);
  glassP.fill((x, y) => { const bar = (x + y) % 12 === 0 || (x - y + 96) % 12 === 0 || y === 0 || y === 31; if (bar) { glassE.set(x, y, [10, 8, 6]); return hex('#1c1a20'); } const c = [255, 226 - (y % 7) * 3, 160]; glassE.set(x, y, c); return c; });
  const towerP = new PX(64, 256), towerE = new PX(64, 256), WT = ramp(['#8a8690', '#aaa6ac', '#cdc8c6', '#e6e0d6', '#f2ece2'], .3), RD = ramp(['#3a1016', '#5e1a20', '#7e2428', '#9a3230'], .3);
  const streak = [...Array(64)].map((_, x) => h2(x, 0, 40) > .72 ? 30 + h2(x, 1, 40) * 90 : 0);
  towerP.fill((x, y) => {
    const red = (y >= 36 && y < 76) || (y >= 128 && y < 168), row = Math.floor(y / 6), mortar = y % 6 === 0 || (x + (row % 2) * 4) % 8 === 0;
    let v = .66 + (h2(x >> 2, row, 3) - .5) * .18 - (mortar ? .14 : 0) - Math.max(0, (y - 200) / 160) - (y < 4 ? .25 : 0);
    if (streak[x] && y < streak[x]) v -= .22 * (1 - y / streak[x]);                              // rust and grime running down from the gallery
    for (const [wx, wy, lit] of [[10, 22, 1], [42, 96, 0], [10, 150, 1], [42, 196, 1]]) if (x >= wx - 1 && x < wx + 6 && y >= wy - 2 && y < wy + 10) {
      if (y < wy) return hex('#cfc8be'); if (x < wx || x >= wx + 5 || y >= wy + 9) return hex('#2a2228');
      if (lit) { const c = ramp(['#c06a20', '#f0a040', '#ffd480'], .3)(.35 + (wy + 9 - y) / 11, x, y); towerE.set(x, y, c); return c; } return hex('#141020'); }
    if (x >= 26 && x < 39 && y >= 226) { const ax = (x - 32.5) / 6.5, arch = 226 + 6 * (1 - Math.sqrt(Math.max(0, 1 - ax * ax)));
      if (y >= arch) return x === 26 || x === 38 || y < arch + 1 ? hex('#cfc8be') : ramp(['#2e1c12', '#4a2e1c', '#5e3c24'])(.5 + (x % 3 === 0 ? -.3 : 0), x, y); }
    return red ? RD(v, x, y) : WT(v, x, y);
  });
  for (let y = 0; y < 256; y++) for (let x = 0; x < 64; x++) if (!towerE.get(x, y)) towerE.set(x, y, [0, 0, 0]);
  M = {
    stone: mat(cobbles(32, 32, { seed: 4, cols: ['#2a2630', '#423c48', '#5c5462', '#787080', '#948c9a'] })),
    wood: mat(cobbles(24, 24, { seed: 8, cols: ['#2a1a12', '#3e2818', '#5a3c22', '#74502e'] })),
    trunk: new THREE.MeshStandardMaterial({ map: texOf(trunkP.done()), roughness: 1 }),
    bark: new THREE.MeshStandardMaterial({ map: texOf(barkP.done()), roughness: 1 }),
    frond: (() => { const t = texOf(frondP.done()); return new THREE.MeshLambertMaterial({ map: t, emissiveMap: t, emissive: new THREE.Color('#ffffff'), emissiveIntensity: .25, alphaTest: .5, side: THREE.DoubleSide }); })(),
    tuft: (() => { const t = texOf(tuftP.done()); return new THREE.MeshLambertMaterial({ map: t, emissiveMap: t, emissive: new THREE.Color('#ffffff'), emissiveIntensity: .25, alphaTest: .5, side: THREE.DoubleSide }); })(),
    fiber: new THREE.MeshLambertMaterial({ map: texOf(fibP.done()), alphaTest: .5, side: THREE.DoubleSide }),
    leafA: detail(new THREE.MeshStandardMaterial({ color: '#3f8048', vertexColors: true, roughness: 1, emissive: '#16301e' }), 'leaf'),
    leafB: new THREE.MeshStandardMaterial({ color: '#2e6440', roughness: 1, flatShading: false, emissive: '#10261a' }),
    leafC: new THREE.MeshStandardMaterial({ color: '#5c9a4e', roughness: 1, flatShading: false, emissive: '#1e3a1e' }),
    boulder: new THREE.MeshStandardMaterial({ color: '#867aa0', roughness: 1, flatShading: true, emissive: '#1e1830' }),
    cliffA: new THREE.MeshStandardMaterial({ color: '#a89cb8', roughness: 1, flatShading: true, emissive: '#221a34' }),
    cliffB: new THREE.MeshStandardMaterial({ color: '#7e7490', roughness: 1, flatShading: true, emissive: '#18122a' }),
    leafHi: new THREE.MeshStandardMaterial({ color: '#86be60', roughness: 1, flatShading: false, emissive: '#2a4220' }),
    pineA: detail(new THREE.MeshStandardMaterial({ color: '#2a6a5a', roughness: 1, emissive: '#0e2a24' }), 'leaf'),
    pineB: detail(new THREE.MeshStandardMaterial({ color: '#3a8468', roughness: 1, emissive: '#12302a' }), 'leaf'),
    flower: (() => { const p = new PX(8, 8); const cols = ['#ff8ab0', '#ffe070', '#f4f0ff', '#b48aff', '#ff9a5a']; for (let k = 0; k < 5; k++) { const x = (k * 3 + 1) % 7, y = (k * 5 + 2) % 6, c = hex(cols[k]); p.set(x, y, c); p.set(x + 1, y, c); p.set(x, y + 1, c); p.set(x, y + 2, hex('#3a7a3a')); p.set(x, y + 3, hex('#3a7a3a')); } const t = texOf(p.done()); return new THREE.MeshLambertMaterial({ map: t, emissiveMap: t, emissive: new THREE.Color('#ffffff'), emissiveIntensity: .35, alphaTest: .5, side: THREE.DoubleSide }); })(),
    foliage: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, emissive: '#0a1410' }),
    rockV: detail(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, emissive: '#0c0a10' }), 'rock'),
    pebble: new THREE.MeshStandardMaterial({ color: '#8a8494', roughness: 1, flatShading: true }),
    coco: new THREE.MeshStandardMaterial({ color: '#4a3418', roughness: .8 }),
    drift: new THREE.MeshStandardMaterial({ color: '#8a7a66', roughness: 1 }),
    tower: new THREE.MeshStandardMaterial({ map: texOf(towerP.done()), emissiveMap: texOf(towerE.done()), emissive: new THREE.Color('#ffffff'), emissiveIntensity: 1.6, roughness: .9 }),
    iron: new THREE.MeshStandardMaterial({ color: '#24222a', roughness: .55, metalness: .35 }),
    copper: new THREE.MeshStandardMaterial({ color: '#4a7a68', roughness: .6, metalness: .2 }),
    glass: new THREE.MeshStandardMaterial({ map: texOf(glassP.done()), emissiveMap: texOf(glassE.done()), emissive: new THREE.Color('#ffffff'), emissiveIntensity: 1.5, roughness: .3 }),
    lens: new THREE.MeshBasicMaterial({ color: '#fff4d0' }),
  };
  M.leafA.userData.smooth = M.rockV.userData.smooth = M.pineA.userData.smooth = M.pineB.userData.smooth = true;
  return M;
}

// Collects geometry per material, then merges: one draw call per material per island
class Batch {
  constructor() { this.m = new Map(); }
  add(geo, material, x = 0, y = 0, z = 0, ry = 0, s = 1) {
    const smooth = material.userData.smooth, g = smooth ? geo.clone() : geo.index ? geo.toNonIndexed() : geo.clone();
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry), new THREE.Vector3(s, s, s)));
    let out; if (material.userData.tile) out = worldUV(g, material.userData.tile); else { if (!smooth) g.computeVertexNormals(); out = g.attributes.uv ? g : withUV(g); }
    if (!this.m.has(material)) this.m.set(material, []); this.m.get(material).push(out);
  }
  build(group, shadow = true) {
    for (const [material, list] of this.m) { const geo = mergeGeometries(list.map(g => { for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k); return g; }));
      const me = new THREE.Mesh(geo, material); me.castShadow = shadow; me.receiveShadow = true; group.add(me); list.forEach(g => g.dispose()); }
  }
}

// Per-pixel surface relief (shader): rock faces get fracture blocks, cracks and bedding planes that catch the light;
// leaf masses get clumps and gaps. Works with any other onBeforeCompile hook set later (the season's snow).
const NOISE_GLSL = `
float h31(vec3 p){ p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float vn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(mix(h31(i), h31(i + vec3(1,0,0)), f.x), mix(h31(i + vec3(0,1,0)), h31(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h31(i + vec3(0,0,1)), h31(i + vec3(1,0,1)), f.x), mix(h31(i + vec3(0,1,1)), h31(i + vec3(1,1,1)), f.x), f.y), f.z); }
float fb(vec3 p){ float a = 0., w = .5; for (int i = 0; i < 4; i++) { a += w * vn(p); p = p * 2.03 + 17.1; w *= .5; } return a; }
float relief(vec3 p){
#ifdef LEAFY
  return fb(p * 3.2) * .8 + vn(p * 11.) * .25;
#else
  float blk = fb(vec3(p.x * 1.3, p.y * .3, p.z * 1.3));
  float ck = 1. - abs(2. * vn(vec3(p.x * 1.9 + p.z * .4, p.y * .45, p.z * 1.9 - p.x * .3)) - 1.);
  float bed = smoothstep(.8, .97, sin(p.y * 4.2 + blk * 5.));
  return blk - pow(ck, 14.) * .3 - bed * .14 + fb(p * 5.) * .2;
#endif
}`;
function detail(m, kind) {
  let other = null;
  const mine = sh => {
    sh.vertexShader = 'varying vec3 vWP; varying vec3 vWN;\n' + sh.vertexShader.replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n vWP = (modelMatrix * vec4(transformed, 1.)).xyz; vWN = normalize(mat3(modelMatrix) * objectNormal);');
    sh.fragmentShader = (kind === 'leaf' ? '#define LEAFY\n' : '') + 'varying vec3 vWP; varying vec3 vWN;\n' + NOISE_GLSL + '\n' + sh.fragmentShader
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  vec3 wn = normalize(vWN);
  const float DOT = 18.;                                             // tiny world-space pixels (the sea uses 14 per metre)
  vec3 P = (floor(vWP * DOT) + .5) / DOT;
  float rk = ${kind === 'ground' ? 'smoothstep(.3, .55, 1. - wn.y) * smoothstep(.15, .5, vWP.y)' : '1.'};
  float r0 = relief(P); const float E = 1. / DOT;
  vec3 gr = vec3(relief(P + vec3(E,0,0)) - r0, relief(P + vec3(0,E,0)) - r0, relief(P + vec3(0,0,E)) - r0) / E;
  gr -= dot(gr, wn) * wn;
  vec3 pn = normalize(wn - gr * ${kind === 'leaf' ? '.22' : '.3'} * rk);
  normal = normalize(mat3(viewMatrix) * pn);
  float cav = mix(1., ${kind === 'leaf' ? '.35 + 1.1 * smoothstep(.2, .75, r0)' : '.5 + .75 * smoothstep(.1, .7, r0)'}, rk);
  diffuseColor.rgb *= cav;
  ${kind === 'leaf' ? '' : 'diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.62, .9, .5), rk * smoothstep(.55, .85, pn.y) * smoothstep(.35, .6, fb(P * .9)));   // moss on ledges'}
  ${kind === 'ground' ? 'diffuseColor.rgb *= mix(.86 + .28 * fb(P * 2.4) + (h31(P * 7.31) - .5) * .12, 1., rk);' : ''}`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance *= cav;')
      .replace('#include <opaque_fragment>', '#include <opaque_fragment>\n { vec3 q = sqrt(max(gl_FragColor.rgb, 0.)); q = floor(q * 14. + h31(P * 9.17)) / 14.; gl_FragColor.rgb = q * q; }   // each dot one flat colour, dithered');
    other?.(sh);
  };
  Object.defineProperty(m, 'onBeforeCompile', { get: () => mine, set: f => { other = f; }, configurable: true });
  m.customProgramCacheKey = () => 'detail-' + kind;
  return m;
}

// A pine tier: a cone whose rim droops and is ragged, so the tree reads as boughs, not a party hat
const tierCache = new Map();
function pineTier(v) { v %= 8; if (tierCache.has(v)) return tierCache.get(v);
  const g = new THREE.ConeGeometry(1, 1, 24, 4), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), u = .5 - y, rag = 1 + .22 * Math.sin(a * 9 + v * 2) * u + (h2(Math.round(a * 20), v, 61) - .5) * .25 * u;
    p.setXYZ(i, x * rag, y - u * u * .35 * (1 + .5 * Math.sin(a * 7 + v)), z * rag); }
  g.computeVertexNormals(); g.deleteAttribute('uv'); tierCache.set(v, g); return g; }
// Soft, lumpy shapes with baked light and shade in the vertex colours (no pasted-on look): leaf clumps and rock masses
const blobCache = new Map(), clamp01 = v => Math.max(0, Math.min(1, v));
const n3 = (x, y, z, f, s) => (fbm(x * f + s, y * f + z * f * .6, s, 3) + fbm(z * f - s, y * f + x * f * .5, s + 9, 3)) * .5;
function blob(kind, v, o = {}) {
  const key = kind + v + (o.sy || '') + (o.det || ''); if (blobCache.has(key)) return blobCache.get(key);
  let g = new THREE.IcosahedronGeometry(1, o.det ?? (kind === 'rock' ? 3 : 2)); g.deleteAttribute('normal'); g.deleteAttribute('uv'); g = mergeVertices(g);
  const p = g.attributes.position, n = p.count, col = new Float32Array(n * 3), sd = v * 13.7 + 3, sy = o.sy ?? 1, sx = o.sx ?? 1;
  const base = kind === 'rock' ? [[.46, .43, .40], [.56, .53, .49], [.38, .36, .35]] : [[1.0, 1.0, .95], [1.15, 1.12, .9], [.85, .92, .95]], top = kind === 'rock' ? [.36, .44, .26] : [1, 1, 1];
  const U = [], N = [];
  for (let i = 0; i < n; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), q = n3(x, y, z, kind === 'rock' ? 1.7 : 2.1, sd), d = kind === 'rock' ? 1 + (1 - Math.abs(2 * q - 1) - .55) * .55 : 1 + (q - .5) * .75;
    U.push([x, y, z]); N.push(q); p.setXYZ(i, x * d * sx, y * d * sy, z * d * (o.sz ?? sx)); }
  g.computeVertexNormals(); const nm = g.attributes.normal;
  for (let i = 0; i < n; i++) { const [x, y, z] = U[i], ny = nm.getY(i), q = N[i], pick = base[Math.floor(clamp01(q * 1.2 + .1) * 2.99)];
    let k, c = pick;
    if (kind === 'rock') { const strata = Math.sin(p.getY(i) * 7 + q * 4) > .72 ? .72 : 1, moss = clamp01((ny - .55) * 2.4) * (q > .38 ? 1 : .4);
      k = (.42 + .75 * clamp01(ny * .5 + .5)) * strata * (.78 + .5 * q) * (.55 + .45 * clamp01(y * .5 + .75)); c = pick.map((v2, j) => v2 * (1 - moss) + top[j] * moss * .9); }
    else { k = (.35 + 1.0 * clamp01(ny * .55 + .5)) * (.45 + .55 * clamp01(y * .6 + .62)) * (.8 + .4 * q); c = pick.map((v2, j) => j === 0 ? v2 * (.9 + .3 * q) : v2); }
    col[i * 3] = c[0] * k; col[i * 3 + 1] = c[1] * k; col[i * 3 + 2] = c[2] * k; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); blobCache.set(key, g); return g;
}
function withUV(g) { g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); return g; }

// Painted ground: one pixel texture per island from height, slope and noise
function paint(I, ext) {
  const T = Math.max(128, Math.min(448, Math.round(ext * 2 * 12))), mpp = ext * 2 / T, Hg = new Float32Array((T + 2) * (T + 2));
  for (let y = -1; y <= T; y++) for (let x = -1; x <= T; x++) Hg[(y + 1) * (T + 2) + x + 1] = heightAt(I, -ext + (x + .5) * mpp, -ext + (y + .5) * mpp, false, true);
  const hg = (x, y) => Hg[(y + 1) * (T + 2) + x + 1], hc = (x, y) => hg(Math.max(-1, Math.min(T, x)), Math.max(-1, Math.min(T, y)));
  const SAND = ramp(['#7a5a5a', '#9e7868', '#c09a7c', '#dcb894', '#f0d4a8'], .3), WET = ramp(['#4a3a52', '#5e4a5e', '#74606a'], .3);
  const GRASS = ramp(['#1e3a34', '#28503c', '#346a44', '#46844c', '#62a052', '#8cba62'], .3), ROCK = ramp(['#2c2828', '#3e3836', '#524a44', '#686054', '#7e7666', '#9a917e'], .3);
  const DIRT = ramp(['#4a3430', '#64483a', '#7e5e46', '#987654'], .3), UNDER = ramp(['#2a2650', '#34306a', '#3e3a7a'], .3);
  const sandTop = I.type === 'atoll' ? 1.2 : .48;
  // a dirt path from the lighthouse down to the shore
  let path = null; if (I.lp && !I.gears) { const a = Math.atan2(I.lp.z, I.lp.x), e = I.R * prof(I, a) * 1.0; path = [I.lp.x, I.lp.z, Math.cos(a) * e, Math.sin(a) * e]; I.pier = { a, e }; }
  const P = new PX(T, T);
  P.fill((x, y) => {
    const h = hg(x, y), gx = (hg(x + 1, y) - hg(x - 1, y)) / (2 * mpp), gz = (hg(x, y + 1) - hg(x, y - 1)) / (2 * mpp), s = Math.hypot(gx, gz);
    const lx = -ext + (x + .5) * mpp, lz = -ext + (y + .5) * mpp, n = fbm(lx * .35, lz * .35, 9, 3), r = h2(x, y, I.cx * 31 + I.cz), shade = (-gx - gz) * .12, ao = Math.max(-.3, Math.min(.3, (h - (hc(x - 4, y) + hc(x + 4, y) + hc(x, y - 4) + hc(x, y + 4)) / 4) * 1.1));
    if (h < -.08) return UNDER(.5 + (n - .5) * .5, x, y);
    if (h < .1 + (r - .5) * .04) return WET(.5 + (n - .5) * .6 + shade, x, y);
    if (s > 1.05 + (n - .5) * .3) { const strata = Math.sin(h * 7 + n * 3) > .55 ? -.3 : 0; return ROCK(.46 + (n - .5) * .5 + strata + shade * 2.2 + ao * 1.3 - (s > 2 ? .08 : 0), x, y); }
    if (I.trail && h > .12 && trailQ(I, lx, lz).d < .6 + (n - .5) * .3) return DIRT(.52 + (r - .5) * .5, x, y);
    if (path) { const [ax, az, bx, bz] = path, vx = bx - ax, vz = bz - az, u = Math.max(0, Math.min(1, ((lx - ax) * vx + (lz - az) * vz) / (vx * vx + vz * vz))), dd = Math.hypot(lx - ax - vx * u, lz - az - vz * u);
      if (dd < .55 + (n - .5) * .3 && h > .12) return DIRT(.5 + (r - .5) * .5, x, y); }
    if (h < sandTop + (n - .5) * .3 + (r - .5) * .06) { if (r > .988) return hex('#e8dcc8'); if (r > .978) return hex('#5a5260'); return SAND(.55 + (n - .5) * .35 + shade + (Math.sin(lx * 3 + n * 4) > .9 ? -.15 : 0), x, y); }
    if (fbm(lx * .18 + 40, lz * .18, 10, 2) > .68) return DIRT(.45 + (n - .5) * .5 + shade, x, y);
    if (r > .993) return hex(['#e88aa8', '#ecd474', '#f0ece0'][Math.floor(h2(x, y, 3) * 3)]);
    const blade = h2(x, y, 23) > .82 ? .16 : h2(x, y, 24) > .9 ? -.14 : 0, patch = fbm(lx * .9, lz * .9, 21, 2) > .62 ? .1 : 0;
    return GRASS(.42 + (n - .5) * .55 + shade * 1.6 + ao * 1.0 - s * .12 + blade + patch + (h2(x >> 1, y >> 1, 5) > .85 ? .12 : 0), x, y);
  });
  const gtex = texOf(P.done(), { mip: true }); gtex.magFilter = THREE.LinearFilter; gtex.minFilter = THREE.LinearMipmapLinearFilter; gtex.anisotropy = 8; return gtex;
}

function palm(R, s) {
  const g = new THREE.Group(), lean = .1 + R(1) * .35, ang = R(2) * 6.283, H = 3.4 + R(3) * 1.8, segs = 7, MM = mats(), b = [];
  for (let i = 0; i < segs; i++) { const u = (i + .5) / segs, seg = new THREE.CylinderGeometry(.12 - u * .04, .16 - u * .04, H / segs + .03, 7); const off = Math.pow(u, 1.8) * lean * H;
    seg.translate(Math.cos(ang) * off, (i + .5) * H / segs, Math.sin(ang) * off); b.push(seg.toNonIndexed()); }
  const px = Math.cos(ang) * lean * H, pz = Math.sin(ang) * lean * H;
  const trunk = new THREE.Mesh(mergeGeometries(b), MM.trunk); trunk.castShadow = true; g.add(trunk);
  const crown = new THREE.Group(); crown.position.set(px, H, pz); g.add(crown);
  const fronds = [];
  for (let k = 0; k < 9; k++) { const f = new THREE.PlaneGeometry(2.4, .56, 7, 1); f.translate(1.2, 0, 0); f.rotateX(-Math.PI / 2);
    const p = f.attributes.position, droop = 1.1 + R(30 + k) * .5; for (let i = 0; i < p.count; i++) { const x = p.getX(i) / 2.4; p.setY(i, .45 * x - droop * x * x); }
    f.rotateZ((R(10 + k) - .5) * .35); f.rotateY(k / 9 * 6.283 + R(20 + k) * .4); fronds.push(f); }
  const fm = new THREE.Mesh(mergeGeometries(fronds), MM.frond); fm.castShadow = true; crown.add(fm);
  for (let k = 0; k < 3; k++) { const c = new THREE.Mesh(new THREE.SphereGeometry(.11, 6, 4), MM.coco); c.position.set(Math.cos(k * 2.1) * .15, -.14, Math.sin(k * 2.1) * .15); crown.add(c); }
  g.scale.setScalar(s); g.userData.crown = crown; g.userData.ph = R(4) * 6; return g;
}

// a big lighthouse waits dark until it is lit: lens, glow and beam follow the state
// ---- landmark structures: each of the 7 big lighthouses carries a fragment of the wrecked "Dawn", the goal island holds the god's ziggurat
const PAINT = {};
function paint1(c, rough = .8, metal = 0) { const k = c + rough + metal; return PAINT[k] || (PAINT[k] = new THREE.MeshStandardMaterial({ color: c, roughness: rough, metalness: metal, flatShading: true })); }
function glowMat(c, e = 1.4) { return new THREE.MeshStandardMaterial({ color: c, emissive: new THREE.Color(c), emissiveIntensity: e, roughness: .4 }); }
function buildPart(kind, B, g, H, MM, ox, oz, ang, solids, off, noPlinth) {
  const fx = [], cA = Math.cos(ang), sA = Math.sin(ang);
  let gy = -1e9; for (let u = -6; u <= 6; u += 3) for (let v = -6; v <= 6; v += 3) gy = Math.max(gy, H(ox + u * cA - v * sA, oz + u * sA + v * cA));
  gy = Math.max(gy, .7) + .1;
  const W = (u, v) => [ox + u * cA - v * sA, oz + u * sA + v * cA], ry = -ang;
  const add = (geo, m, u, y, v, r = 0, s = 1) => { const [x, z] = W(u, v); B.add(geo, m, x, gy + y, z, ry + r, s); };
  const mesh = (geo, m, u, y, v, rx = 0, rz = 0, r = 0) => { const [x, z] = W(u, v); const me = new THREE.Mesh(geo, m); me.position.set(x, gy + y, z); me.rotation.set(rx, ry + r, rz, 'YXZ'); me.castShadow = me.receiveShadow = true; g.add(me); return me; };
  const white = paint1('#e6e2d8', .7), red = paint1('#b8352c', .7), dark = paint1('#2b2b32', .6, .5), rust = paint1('#7a4a32', .9, .3), steel = paint1('#8b929a', .45, .7), leaf = paint1('#4f8a3c', .9), soil = paint1('#4a3626', 1);
  const foot = (r, h = 1.2) => add(new THREE.CylinderGeometry(r, r * 1.08, h + 1, 14), MM.stone, 0, -.5, 0);
  const sol = (u, v, r) => { const [x, z] = W(u, v); solids.push({ x, z, r }); };
  if (!noPlinth) { const pr = [0, 5, 9, 9, 7.5, 6.5, 8, 10][kind]; add(new THREE.CylinderGeometry(pr, pr + 1.2, 12, 16), MM.stone, 0, -5.9, 0); }   // plinth: no floating on slopes
  if (kind === 1) { // 통신탑
    foot(3.2); const Hh = 22, lamp = glowMat('#ff5a3a', 2); fx.push(lamp);
    for (const [su, sv] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) for (let k = 0; k < 5; k++) { const y0 = k * Hh / 5, t0 = 1.9 * (1 - y0 / Hh * .8), t1 = 1.9 * (1 - (y0 + Hh / 5) / Hh * .8);
      const dx = (t1 - t0) * su, dz = (t1 - t0) * sv, len = Math.hypot(Hh / 5, dx * 1.41); add(new THREE.CylinderGeometry(.09, .09, len, 5), k % 2 ? red : white, su * (t0 + t1) / 2, y0 + Hh / 10, sv * (t0 + t1) / 2); }
    for (let k = 0; k < 8; k++) { const y = 1 + k * 2.6, t = 1.9 * (1 - y / Hh * .8); for (const [a, b, w, d] of [[0, t, 2 * t, .08], [0, -t, 2 * t, .08], [t, 0, .08, 2 * t], [-t, 0, .08, 2 * t]]) add(new THREE.BoxGeometry(w, .08, d), steel, a, y, b); }
    add(new THREE.SphereGeometry(1.6, 12, 6, 0, 6.283, 0, 1.1).rotateX(Math.PI / 2 * .95), white, 0, 17, 1.1, 0);
    add(new THREE.SphereGeometry(1.1, 12, 6, 0, 6.283, 0, 1.1).rotateZ(-Math.PI / 2), white, 1.0, 12, 0, 0);
    add(new THREE.CylinderGeometry(.05, .05, 4, 4), steel, 0, Hh + 2, 0); add(new THREE.SphereGeometry(.28, 8, 6), lamp, 0, Hh + 4.1, 0);
    add(new THREE.BoxGeometry(3.4, 2, 2.4), white, 4, .9, 0); add(new THREE.BoxGeometry(3.6, .25, 2.7), dark, 4, 2, 0); add(new THREE.BoxGeometry(.9, 1.4, .1), dark, 4, .75, 1.25);
    sol(0, 0, 2.4); sol(4, 0, 2.2);
  } else if (kind === 2) { // 종자 저장고
    const gl = glowMat('#9be86a', .9); fx.push(gl);
    for (const [u, v] of [[-3, -2.5], [3, -2.5]]) { add(new THREE.CylinderGeometry(2.1, 2.2, 7, 18), paint1('#c9c3ae', .8), u, 3, v); add(new THREE.SphereGeometry(2.1, 14, 6, 0, 6.283, 0, 1.2), rust, u, 6.5, v); add(new THREE.CylinderGeometry(.1, .1, 2, 4), steel, u, 9.1, v); for (const y of [1.5, 3.5, 5.5]) add(new THREE.TorusGeometry(2.17, .06, 4, 24).rotateX(Math.PI / 2), steel, u, y, v); sol(u, v, 2.2); }
    add(new THREE.BoxGeometry(5, 3.4, 3), MM.stone, 0, 1.4, -2.8 + 0); add(new THREE.BoxGeometry(1.8, 2.4, .2), dark, 0, 1.2, -1.2); add(new THREE.BoxGeometry(5.4, .3, 3.4), dark, 0, 3.2, -2.8);
    for (const u of [-3.4, 3.4]) { const dome = new THREE.Mesh(new THREE.SphereGeometry(3, 16, 8, 0, 6.283, 0, Math.PI / 2), MM.glass); const [x, z] = W(u, 4); dome.position.set(x, gy, z); dome.scale.y = .8; g.add(dome);
      for (let r = -1.8; r <= 1.8; r += .9) { add(new THREE.BoxGeometry(4, .35, .5), soil, u, .15, 4 + r); add(new THREE.BoxGeometry(3.8, .35, .4), leaf, u, .5, 4 + r); }
      add(new THREE.TorusGeometry(3, .05, 4, 24, Math.PI).rotateY(0), steel, u, 0, 4); add(new THREE.TorusGeometry(3, .05, 4, 24, Math.PI).rotateY(Math.PI / 2), steel, u, 0, 4); sol(u, 4, 3); }
    add(new THREE.SphereGeometry(.4, 8, 6), gl, 0, 3.7, -1.2);
  } else if (kind === 3) { // 의무실
    const gl = glowMat('#7dffb0', 1.2); fx.push(gl);
    add(new THREE.BoxGeometry(9, 3.6, 5.5), white, 0, 1.7, 0); add(new THREE.BoxGeometry(9.4, .35, 5.9), steel, 0, 3.6, 0); add(new THREE.BoxGeometry(9.4, .3, 5.9), dark, 0, -.1, 0);
    for (const z of [-2.76, 2.76]) { add(new THREE.BoxGeometry(2.4, .7, .08), red, 0, 2, z); add(new THREE.BoxGeometry(.7, 2.4, .08), red, 0, 2, z); }
    for (const u of [-3, 3]) add(new THREE.BoxGeometry(1.5, .9, .1), gl, u, 2.2, 2.78);
    const dm = new THREE.Mesh(new THREE.SphereGeometry(2, 14, 7, 0, 6.283, 0, Math.PI / 2), MM.glass); const [dx, dz] = W(0, 0); dm.position.set(dx, gy + 3.75, dz); g.add(dm);
    for (const [u, v, c] of [[-6.5, 3, '#d8d0b8'], [6.5, 3.5, '#c9b99a'], [-6.5, -3.5, '#d8d0b8']]) { add(new THREE.ConeGeometry(2.3, 2.2, 4), paint1(c, .95), u, 1.1, v, .78); add(new THREE.BoxGeometry(.5, .5, .06), red, u + 0, 1.2, v + 1.6); sol(u, v, 1.9); }
    add(new THREE.CylinderGeometry(.06, .06, 6, 4), steel, 4.4, 3, -2.2); add(new THREE.BoxGeometry(1.2, .8, .05), white, 4.9, 5.4, -2.2); add(new THREE.BoxGeometry(.35, .1, .06), red, 4.9, 5.4, -2.18); add(new THREE.BoxGeometry(.1, .35, .06), red, 4.9, 5.4, -2.18);
    sol(0, 0, 4.2);
  } else if (kind === 4) { // 기관실
    const st = glowMat('#ff9a3a', 1.2); fx.push(st);
    add(new THREE.BoxGeometry(11, .6, 6), dark, 0, -.1, 0);
    const gear = (u, v, r, tn, ph) => { const m = mesh(new THREE.TorusGeometry(r, .35, 6, 28), rust, u, r + .6, v, 0, 0, 0); m.rotation.set(0, ry, 0, 'YXZ'); m.rotation.y = ry; for (let k = 0; k < tn; k++) { const a = k / tn * 6.283 + ph; add(new THREE.BoxGeometry(.5, .8, .6), rust, u + Math.cos(a) * (r + .45), r + .6 + Math.sin(a) * (r + .45), v, 0); } add(new THREE.CylinderGeometry(.5, .5, .8, 10).rotateX(Math.PI / 2), steel, u, r + .6, v);
      for (let k = 0; k < 6; k++) { const a = k / 6 * 6.283 + ph; add(new THREE.BoxGeometry(r * .9, .2, .3), rust, u + Math.cos(a) * r * .45, r + .6 + Math.sin(a) * r * .45, v, 0); } };
    // vertical gears turn about the Z axis of the local frame: torus lies in local XY plane already
    gear(-2.4, -.6, 2.6, 12, 0); gear(2.2, -.6, 1.7, 8, .3); sol(0, -.6, 4);
    add(new THREE.CylinderGeometry(1.4, 1.4, 6, 14).rotateZ(Math.PI / 2), steel, 0, 2, 2.3); for (const u of [-2.4, 0, 2.4]) add(new THREE.TorusGeometry(1.42, .08, 4, 20).rotateY(Math.PI / 2), dark, u, 2, 2.3);
    add(new THREE.CylinderGeometry(.6, .8, 13, 12), paint1('#4a3a32', .9), 4.4, 6.5, 1.8); add(new THREE.CylinderGeometry(.85, .6, .8, 12), dark, 4.4, 13.2, 1.8); add(new THREE.CylinderGeometry(.5, .5, .15, 10), st, 4.4, 13.6, 1.8);
    add(new THREE.CylinderGeometry(.18, .18, 5, 6).rotateZ(Math.PI / 2), steel, 2, 4.4, 1.8); add(new THREE.CylinderGeometry(.18, .18, 2.6, 6), steel, 0, 3.8, 2.3); add(new THREE.SphereGeometry(.35, 8, 6), st, -3.3, 3.3, 2.3); sol(4.4, 1.8, 1);
  } else if (kind === 5) { // 동력부
    const bl = glowMat('#58b8ff', 1.8); fx.push(bl);
    add(new THREE.CylinderGeometry(4.6, 5, 1, 20), dark, 0, 0, 0); add(new THREE.CylinderGeometry(3.8, 4.2, .4, 20), steel, 0, .6, 0);
    mesh(new THREE.TorusGeometry(3, .45, 8, 32), bl, 0, 4.4, 0, 0, 0, 0).rotation.set(0, ry + Math.PI / 2, 0, 'YXZ'); add(new THREE.SphereGeometry(1.1, 14, 10), bl, 0, 4.4, 0);
    for (const s of [-1, 1]) add(new THREE.BoxGeometry(.5, 4.4, .5), steel, 0, 2.6, s * 3.2);
    for (const [u, v] of [[4.2, 4.2], [-4.2, 4.2], [4.2, -4.2], [-4.2, -4.2]]) { add(new THREE.CylinderGeometry(.08, .22, 19, 6), steel, u, 9.5, v); add(new THREE.ConeGeometry(.2, 1.6, 6), steel, u, 19.7, v); add(new THREE.SphereGeometry(.28, 8, 6), bl, u, 20.8, v); sol(u, v, .4); }
    for (let k = 0; k < 4; k++) { const a = k * 1.57 + .78; add(new THREE.CylinderGeometry(.05, .05, 4.6, 4).rotateZ(Math.PI / 2), steel, Math.cos(a) * 2.2, .9, Math.sin(a) * 2.2, -a); }
    sol(0, 0, 3.4);
  } else if (kind === 6) { // 함교
    const wi = glowMat('#ffc15a', 1.2); fx.push(wi);
    add(new THREE.BoxGeometry(10, 1.8, 5.4), paint1('#3a3f4a', .7, .4), 0, .8, 0); add(new THREE.BoxGeometry(7, 2.6, 4.2), paint1('#454a56', .7, .4), -.5, 3, 0); add(new THREE.BoxGeometry(7.4, .3, 4.6), dark, -.5, 4.4, 0);
    add(new THREE.BoxGeometry(6, .8, .1), wi, -.5, 3.4, 2.12); add(new THREE.BoxGeometry(.1, .8, 3.4), wi, 3.05, 3.4, 0); add(new THREE.BoxGeometry(6, .8, .1), wi, -.5, 3.4, -2.12);
    add(new THREE.BoxGeometry(3, 1.5, 3), paint1('#3a3f4a', .7, .4), -1, 5.4, 0); add(new THREE.BoxGeometry(3.4, .2, 3.4), dark, -1, 6.25, 0);
    add(new THREE.CylinderGeometry(.08, .08, 6, 5), steel, -1, 9.4, 0); add(new THREE.BoxGeometry(2.6, 1.6, .05), paint1('#0d0d10', .9), 0.4, 11.4, 0); add(new THREE.BoxGeometry(.9, .9, .06), paint1('#e8e4d8', .9), .4, 11.4, .04);
    add(new THREE.CylinderGeometry(.06, .06, 1, 4), steel, 1.4, 7.1, 0); add(new THREE.BoxGeometry(2.2, .12, .5), steel, 1.4, 7.6, 0);
    for (const v of [-3.4, 3.4]) { add(new THREE.CylinderGeometry(.9, 1.1, .6, 10), dark, 6, .3, v); add(new THREE.CylinderGeometry(.18, .22, 2.4, 8).rotateZ(Math.PI / 2 - .2), dark, 6.9, 1.2, v); sol(6, v, 1); }
    add(new THREE.CylinderGeometry(.5, .5, 1, 10), dark, -4.4, 1.3, 2.9); sol(-.5, 0, 3.6);
  } else if (kind === 7) { // 동면실
    const cy = glowMat('#8fe6ff', 1.3); fx.push(cy);
    const hull = new THREE.CylinderGeometry(3, 3, 14, 20).rotateZ(Math.PI / 2); add(hull, paint1('#aab3bc', .5, .5), 0, 1.3, 0);
    for (const u of [-6.8, 6.8]) add(new THREE.SphereGeometry(3, 14, 8, 0, 6.283, 0, Math.PI / 2).rotateZ(u < 0 ? Math.PI / 2 : -Math.PI / 2), paint1('#aab3bc', .5, .5), u, 1.3, 0);
    for (const u of [-5, -2.5, 0, 2.5, 5]) { add(new THREE.BoxGeometry(1.3, .9, .12), cy, u, 2.6, 2.52); add(new THREE.BoxGeometry(1.5, 1.1, .08), dark, u, 2.6, 2.46); add(new THREE.BoxGeometry(1.3, .9, .12), cy, u, 2.6, -2.52); }
    for (const u of [-3.7, 1.2, 3.8]) add(new THREE.TorusGeometry(3.05, .1, 4, 24).rotateY(Math.PI / 2), steel, u, 1.3, 0);
    add(new THREE.CylinderGeometry(.5, .6, 1.2, 8), dark, -2, 4.4, 0); add(new THREE.CylinderGeometry(.5, .6, 1.2, 8), dark, 3, 4.3, .5); add(new THREE.BoxGeometry(2, 1, 1.6), dark, 8.2, 0, 1.2);
    for (const [u, v] of [[-9, 2.5], [9.5, -2]]) add(new THREE.DodecahedronGeometry(1.2, 0), MM.stone, u, .2, v);
    sol(0, 0, 3.4); sol(-4.5, 0, 2.6); sol(4.5, 0, 2.6);
  }
  return fx;
}
function buildGoal(B, g, H, MM, solids) {
  const gl = glowMat('#ffd978', 1.6), by = H(0, 0), stone = MM.stone, pale = paint1('#cdbf98', .85), gold = paint1('#d8b24a', .35, .7);
  B.add(new THREE.CylinderGeometry(15, 17, 16, 20), stone, 0, by - 7.5, 0);
  for (let t = 0; t < 4; t++) { const s = 18 - t * 4; B.add(new THREE.BoxGeometry(s, 1.5, s), t % 2 ? pale : stone, 0, by + .2 + t * 1.5, 0); }
  for (let k = 0; k < 4; k++) { const a = k * 1.571; for (let s = 0; s < 4; s++) B.add(new THREE.BoxGeometry(2.4, .6 + s * 0, 1.4), pale, Math.cos(a) * (10.5 - s * 1.5) * 1, by - .1 + s * .45 + .1, Math.sin(a) * (10.5 - s * 1.5), -a); }
  B.add(new THREE.BoxGeometry(2.6, 1, 2.6), gold, 0, by + 6.7, 0); B.add(new THREE.CylinderGeometry(.5, 1.1, 14, 4), pale, 0, by + 14, 0, Math.PI / 4); B.add(new THREE.ConeGeometry(.5, 1.8, 4), gold, 0, by + 22, 0, Math.PI / 4);
  B.add(new THREE.SphereGeometry(.9, 10, 8), gl, 0, by + 24.4, 0);
  for (let k = 0; k < 10; k++) { const a = k / 10 * 6.283, r = 38, x = Math.cos(a) * r, z = Math.sin(a) * r, y = H(x, z); B.add(new THREE.CylinderGeometry(.7, .85, 7.5, 8), pale, x, y + 3.4, z); B.add(new THREE.BoxGeometry(2, .5, 2), stone, x, y + 7.4, z, a); B.add(new THREE.SphereGeometry(.3, 6, 5), gl, x, y + 8.2, z); solids.push({ x, z, r: .9 }); }
  solids.push({ x: 0, z: 0, r: 9 });
  return [gl];
}

// ---- gear meshes: extruded outlines with bevelled edges in weathered iron (rust streaks, verdigris, grime at the waterline, moss on top)
let GM = null;
function gearMats() {
  if (GM) return GM;
  const mk = (tone, key) => { const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .7, metalness: .5 });
    m.onBeforeCompile = sh => {
      sh.vertexShader = 'varying vec3 vWP; varying vec3 vWN;\n' + sh.vertexShader.replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n vWP = (modelMatrix * vec4(transformed, 1.)).xyz; vWN = normalize(mat3(modelMatrix) * objectNormal);');
      sh.fragmentShader = 'varying vec3 vWP; varying vec3 vWN;\n' + NOISE_GLSL + '\n' + sh.fragmentShader
        .replace('#include <color_fragment>', `#include <color_fragment>
  vec3 wn = normalize(vWN); const float DOT = 18.; vec3 P = (floor(vWP * DOT) + .5) / DOT;
  float side = 1. - smoothstep(.5, .9, abs(wn.y));
  float streak = fb(vec3(P.x * 1.6 + P.z * .3, P.y * .18, P.z * 1.6 - P.x * .2));
  float rs = smoothstep(.42, .62, fb(P * .32 + ${tone}.) * .8 + streak * side * .45 + (1. - smoothstep(-.5, 2.5, vWP.y)) * .25);
  vec3 iron = vec3(.17, .17, .18) * (.85 + .3 * fb(P * 2.1));
  vec3 rust = mix(vec3(.36, .15, .07), vec3(.62, .32, .12), fb(P * 1.4 + 7.)) * (.8 + .35 * fb(P * 5.));
  vec3 c = mix(iron, rust, rs);
  c = mix(c, vec3(.27, .45, .38), smoothstep(.64, .78, fb(P * .45 + 11. + ${tone}.)) * .65);                 // verdigris bloom
  float pit = step(.82, h31(floor(P * 6.))) * .25; c *= 1. - pit;                                            // pitting
  c = mix(c, vec3(.16, .22, .1), smoothstep(.75, .95, wn.y) * smoothstep(.5, .72, fb(P * .7 + 3.)) * .8);     // moss and grime on the flats
  c = mix(c, vec3(.82, .8, .74), side * smoothstep(.2, .0, abs(vWP.y - .35 - .4 * fb(P * .6))) * .45);        // salt crust at the tide line
  c *= mix(.42, 1., smoothstep(-1.5, .6, vWP.y));                                                            // wet and dark below the water
  diffuseColor.rgb = c; float RS = rs;`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(.42, .95, RS);')
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor = mix(.8, .2, RS);')
        .replace('#include <opaque_fragment>', '#include <opaque_fragment>\n { vec3 q = sqrt(max(gl_FragColor.rgb, 0.)); q = floor(q * 14. + h31(P * 9.17)) / 14.; gl_FragColor.rgb = q * q; }');
    };
    m.customProgramCacheKey = () => 'gear-' + key; return m; };
  GM = { a: mk(0, 'a'), b: mk(5, 'b'), axle: new THREE.MeshStandardMaterial({ color: '#3a3330', roughness: .5, metalness: .8 }) };
  return GM;
}
function gearGeo(g, depth) {
  const sh = new THREE.Shape(), n = g.N * 14;
  for (let i = 0; i < n; i++) { const th = i / n * 6.2832, r = gearR(g, th); i ? sh.lineTo(r * Math.cos(th), -r * Math.sin(th)) : sh.moveTo(r * Math.cos(th), -r * Math.sin(th)); }
  if (g.holes) { const sp = 6.2832 / g.holes, ri = g.ro * .34, rO = g.ro * .66, w = g.ro * .1;
    for (let k = 0; k < g.holes; k++) { const c = g.ph2 + (k + .5) * sp, hp = new THREE.Path(), pts = [];
      for (let j = 0; j <= 16; j++) { const r = rO, d = sp / 2 - Math.asin(w / r); pts.push([r, c - d + 2 * d * j / 16]); }
      for (let j = 16; j >= 0; j--) { const r = ri + .01, d = Math.max(.02, sp / 2 - Math.asin(Math.min(.99, w / r))); pts.push([r, c - d + 2 * d * j / 16]); }
      pts.forEach(([r, th], j) => { const x = r * Math.cos(th), y = -r * Math.sin(th); j ? hp.lineTo(x, y) : hp.moveTo(x, y); }); sh.holes.push(hp); } }
  const geo = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: true, bevelThickness: .14, bevelSize: .12, bevelSegments: 2, curveSegments: 1 });
  geo.rotateX(-Math.PI / 2); return geo;   // the outline lies flat, extruded upward: shape (x, y) → world (x, −z)
}
function buildGears(I, grp, solids) {
  const M = gearMats(), put = (geo, m, x, y, z) => { const me = new THREE.Mesh(geo, m); me.position.set(x, y, z); me.castShadow = me.receiveShadow = true; grp.add(me); return me; };
  for (const g of I.gears.list) {
    const big = g.kind === 'big', d = g.top - g.bot - .28, m = big ? M.a : M.b;
    if (big) { put(gearGeo(g, d), m, g.x, g.bot + .14, g.z);
      // hub boss and a ring of bolt heads on the top face
      put(new THREE.CylinderGeometry(g.ro * .2, g.ro * .22, .5, 24), m, g.x, g.top + .2, g.z);
      if (g.shaft != null) { const r0 = g.ro * .2; put(new THREE.CylinderGeometry(r0, r0 * 1.05, g.bot - g.shaft + .2, 20), M.axle, g.x, (g.bot + g.shaft) / 2, g.z);
        for (const y of [g.shaft + .3, g.bot - .25]) put(new THREE.CylinderGeometry(r0 * 1.35, r0 * 1.35, .35, 20), m, g.x, y, g.z); }   // the shaft it turns on, with collars
      for (let k = 0; k < 12; k++) { const a = k / 12 * 6.2832; put(new THREE.CylinderGeometry(.16, .16, .14, 6), M.axle, g.x + Math.cos(a) * g.ro * .27, g.top + .05, g.z + Math.sin(a) * g.ro * .27); } }
    else { const bh = heightAt(I, g.x, g.z, false, true), base = Math.max(g.base || -99, bh) - .3;
      put(gearGeo(g, .34), m, g.x, g.top - .62, g.z);
      put(new THREE.CylinderGeometry(.32, .38, g.top - .5 - base, 10), M.axle, g.x, (g.top - .5 + base) / 2, g.z);
      put(new THREE.CylinderGeometry(.42, .42, .12, 10), M.axle, g.x, g.top + .04, g.z); }
  }
  // the giant upright gear, half drowned
  const V = I.gears.V, vg = gearGeo(V, V.th); vg.rotateX(Math.PI / 2); vg.translate(0, 0, -V.th / 2 - .07);   // back to a vertical outline in local XY
  const vm = put(vg, M.b, V.x, V.yc, V.z); vm.rotation.y = -V.ang;
  const hub = put(new THREE.CylinderGeometry(1.6, 1.6, V.th + 1.4, 20).rotateX(Math.PI / 2), M.axle, V.x, V.yc, V.z); hub.rotation.y = -V.ang;
  for (let k = -5; k <= 5; k++) solids.push({ x: V.x + Math.cos(V.ang) * k * 2.2, z: V.z + Math.sin(V.ang) * k * 2.2, r: 1.4 });
}
export function setLit(lh, on) { if (!lh) return; lh.on = on; if (lh.gl) lh.gl.visible = on; lh.bm.visible = on; lh.lens.material.color.set(on ? '#fff4d0' : '#2a2a30'); if (lh.fx) for (const m of lh.fx) m.emissiveIntensity = on ? 1.4 : .04; }
export function buildIsle(I) {
  const MM = mats(), g = new THREE.Group(), B = new Batch(), R = k => h2(I.cx * 7 + k, I.cz * 13 - k, 41), H = (x, z) => heightAt(I, x, z);
  const ext = I.R * 1.55, N = Math.max(60, Math.min(300, Math.round(ext * 2 / .14)));
  // terrain
  const geo = new THREE.PlaneGeometry(ext * 2, ext * 2, N, N).rotateX(-Math.PI / 2), p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, heightAt(I, p.getX(i), p.getZ(i), false, true));
  geo.computeVertexNormals();
  const gt = paint(I, ext), ground = new THREE.Mesh(geo, detail(new THREE.MeshStandardMaterial({ map: gt, emissiveMap: gt, emissive: new THREE.Color('#ffffff'), emissiveIntensity: .22, roughness: 1 }), 'ground')); groundMats.add(ground.material); window.__atmosAdopt?.(ground.material); ground.receiveShadow = true; ground.castShadow = true; if (!I.gears) g.add(ground);   // the gear pile has no land of its own
  const solids = [], gather = [];
  // spot finder: tries random points matching a height / slope band
  const spot = (k, hMin, hMax, sMax, rMax = 1.05) => { for (let tries = 0; tries < 14; tries++) { const a = R(k * 7 + tries) * 6.283, d = Math.sqrt(R(k * 7 + tries + 900)) * I.R * rMax, x = Math.cos(a) * d, z = Math.sin(a) * d, h = H(x, z);
      const s = Math.hypot(H(x + .4, z) - H(x - .4, z), H(x, z + .4) - H(x, z - .4)) / .8; if (h >= hMin && h <= hMax && s <= sMax && !(I.gears && gearTop(I, x, z) > -50) && !(I.lp && Math.hypot(x - I.lp.x, z - I.lp.z) < 6) && !(I.trail && trailQ(I, x, z).d < 1.6)) return { x, z, h }; } return null; };
  const T = I.type, cnt = (a, b) => a + Math.floor(R(a * 13 + b) * (b - a + 1));
  // palms
  const palms = [];
  const np = T === 'atoll' ? cnt(6, 10) : T === 'meadow' ? cnt(2, 5) : T === 'forest' ? cnt(1, 3) : cnt(0, 2);
  for (let i = 0; i < np; i++) { const s = spot(100 + i, .3, 2.2, .7); if (!s) continue; const pl = palm(k => R(300 + i * 17 + k), .85 + R(220 + i) * .4); pl.position.set(s.x, s.h - .05, s.z); g.add(pl); palms.push(pl); solids.push({ x: s.x, z: s.z, r: .35 });
    for (let c = 0; c < 1 + (R(240 + i) > .5 ? 1 : 0); c++) { const a = R(250 + i + c) * 6.283, cx = s.x + Math.cos(a) * 1.1, cz = s.z + Math.sin(a) * 1.1; gather.push({ kind: 'coconut', x: cx, z: cz, y: H(cx, cz) + .08 }); } }
  // broadleaf trees: trunk + clumps of faceted canopy in three greens
  const nt = T === 'forest' ? cnt(12, 18) : T === 'meadow' ? cnt(3, 6) : T === 'rocky' ? cnt(2, 5) : 0;
  for (let i = 0; i < nt; i++) { const s = spot(400 + i, .55, 9, .95); if (!s) continue; const sc = .8 + R(420 + i) * .6, th = 1.8 * sc;
    const pine = (T === 'rocky' || (T === 'forest' && R(410 + i) > .6));
    B.add(new THREE.CylinderGeometry(.09 * sc, .18 * sc, th * (pine ? 1.3 : 1), 6).translate(0, th * (pine ? .65 : .5), 0), MM.bark, s.x, s.h - .05, s.z);
    if (pine) { for (let k = 0; k < 4; k++) { const r0 = (1.05 - k * .22) * sc, hh = (1.1 - k * .12) * sc; B.add(pineTier(k + i * 4).clone().scale(r0, hh, r0), [MM.pineA, MM.pineB][k % 2], s.x, s.h + th * .55 + k * .55 * sc + hh / 2, s.z, R(480 + i + k) * 6); } solids.push({ x: s.x, z: s.z, r: .3 }); continue; }
    for (let b = 0; b < 2; b++) { const a = R(445 + i * 3 + b) * 6.283; B.add(new THREE.CylinderGeometry(.04 * sc, .07 * sc, .9 * sc, 5).translate(0, .45 * sc, 0).rotateZ(.7).rotateY(a), MM.bark, s.x, s.h + th * .7, s.z); }
    for (let k = 0; k < 7; k++) { const cr = (.55 + R(440 + i * 9 + k) * .45) * sc * (k ? .85 : 1.1), a = k * 2.2 + R(460 + i), off = k ? (.5 + R(465 + i + k) * .35) * sc : 0;
      const y = s.h + th + (k ? -.1 + R(470 + i + k) * .55 : .35) * sc, x = s.x + Math.cos(a) * off, z = s.z + Math.sin(a) * off;
      B.add(blob('leaf', (i + k) % 6, { sy: .82 }), MM.leafA, x, y, z, R(475 + k) * 6, cr * 1.15);
    }   // 위쪽 밝은 잎(햇빛 받는 면)
    solids.push({ x: s.x, z: s.z, r: .3 }); }
  // bushes
  const nb = T === 'atoll' ? cnt(6, 10) : cnt(18, 30);
  for (let i = 0; i < nb; i++) { const s = spot(600 + i, .4, 9, 1.1); if (!s) continue; const sc = .3 + R(620 + i) * .35; B.add(blob('leaf', i % 6, { sy: .62 }), MM.leafA, s.x, s.h + sc * .15, s.z, R(630 + i) * 6, sc * 1.5); }
  const fibG = new THREE.PlaneGeometry(.7, .85).translate(0, .42, 0), fibX = mergeGeometries([fibG, fibG.clone().rotateY(Math.PI / 2)]);
  for (let i = 0; i < cnt(4, 8); i++) { const s = spot(700 + i, .35, 6, .8); if (s) gather.push({ kind: 'fiber', x: s.x, z: s.z, y: s.h }); }
  // grass tufts (one instanced draw)
  const tuftG = new THREE.PlaneGeometry(.55, .4).translate(0, .2, 0), tuftX = mergeGeometries([tuftG, tuftG.clone().rotateY(Math.PI / 2)]);
  const ntu = T === 'atoll' ? 90 : T === 'rocky' ? 150 : 340, tufts = new THREE.InstancedMesh(tuftX, MM.tuft, ntu), m4 = new THREE.Matrix4(); let ti = 0;
  for (let i = 0; i < ntu * 2 && ti < ntu; i++) { const a = R(800 + i) * 6.283, d = Math.sqrt(R(1800 + i)) * I.R * .95, x = Math.cos(a) * d, z = Math.sin(a) * d, h = H(x, z);
    if (h < (T === 'atoll' ? .7 : .5) || h > 9 || (I.gears && gearTop(I, x, z) > -50) || Math.hypot(H(x + .4, z) - H(x - .4, z), H(x, z + .4) - H(x, z - .4)) > .55) continue; const sc = .7 + R(2800 + i) * .8; m4.compose(new THREE.Vector3(x, h - .03, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), R(3800 + i) * 3), new THREE.Vector3(sc, sc, sc)); tufts.setMatrixAt(ti++, m4); }
  tufts.count = ti; g.add(tufts);
  // cliff outcrops: rough rocks half-buried in steep slopes so the walls aren't smooth sheets
  { let n = 0; for (let i = 0; i < 900 && n < 0; i++) { const a = R(5000 + i) * 6.283, d = Math.sqrt(R(5900 + i)) * I.R * 1.02, x = Math.cos(a) * d, z = Math.sin(a) * d, h = H(x, z);
      if (h < .25) continue; const sl = Math.hypot(H(x + .4, z) - H(x - .4, z), H(x, z + .4) - H(x, z - .4)) / .8; if (sl < .9) continue; if (I.lp && Math.hypot(x - I.lp.x, z - I.lp.z) < 6) continue;
      const sc = .4 + R(6800 + i) * .5; B.add(blob('rock', i % 6, { sy: .7 + R(6900 + i) * .35, sx: 1.25 }), MM.rockV, x, h - sc * .15, z, R(7000 + i) * 6, sc); n++; } }
  // flowers, pebbles on the beach, rocks in the surf (instanced)
  { const fg = new THREE.PlaneGeometry(.32, .32).translate(0, .16, 0), fx = mergeGeometries([fg, fg.clone().rotateY(Math.PI / 2)]), nf = T === 'atoll' ? 20 : T === 'rocky' ? 30 : 90;
    const fl = new THREE.InstancedMesh(fx, MM.flower, nf); let fi = 0; for (let i = 0; i < nf * 3 && fi < nf; i++) { const a = R(7300 + i) * 6.283, d = Math.sqrt(R(7400 + i)) * I.R * .9, x = Math.cos(a) * d, z = Math.sin(a) * d, h = H(x, z);
      if (h < .6 || h > 9 || (I.gears && gearTop(I, x, z) > -50)) continue; const sc = .7 + R(7500 + i) * .6; m4.compose(new THREE.Vector3(x, h - .02, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), R(7600 + i) * 3), new THREE.Vector3(sc, sc, sc)); fl.setMatrixAt(fi++, m4); }
    fl.count = fi; g.add(fl);
    const pg = new THREE.DodecahedronGeometry(.09, 0), np = 70, pb = new THREE.InstancedMesh(pg, MM.pebble, np); let pi = 0;
    for (let i = 0; i < np * 4 && pi < np; i++) { const a = R(7700 + i) * 6.283, d = I.R * prof(I, a) * (.78 + R(7800 + i) * .26), x = Math.cos(a) * d, z = Math.sin(a) * d, h = H(x, z); if (h < .02 || h > .7) continue;
      const sc = .6 + R(7900 + i) * 1.4; m4.compose(new THREE.Vector3(x, h + .02, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(R(8000 + i), R(8100 + i) * 6, 0)), new THREE.Vector3(sc, sc * .6, sc)); pb.setMatrixAt(pi++, m4); }
    pb.count = pi; g.add(pb);
    for (let i = 0; i < (I.gears ? 0 : T === 'atoll' ? 4 : 12); i++) { const a = R(8200 + i) * 6.283, d = I.R * prof(I, a) * (1.04 + R(8300 + i) * .14), x = Math.cos(a) * d, z = Math.sin(a) * d, sc = .3 + R(8400 + i) * .6;
      B.add(blob('rock', i % 6, { sy: .7 }), MM.rockV, x, -.1, z, R(8500 + i) * 6, sc * .8); } }
  // boulders, sea stacks, driftwood, loose stones and branches
  const nbo = T === 'rocky' ? cnt(8, 14) : cnt(3, 7);
  for (let i = 0; i < nbo; i++) { const s = spot(900 + i, -.4, 9, 9, 1.15); if (!s) continue; const sc = .35 + R(920 + i) * (T === 'rocky' ? .9 : .5);
    B.add(blob('rock', (i + 2) % 6, { sy: .72 }), MM.rockV, s.x, s.h + sc * .1, s.z, R(930 + i) * 6, sc * .85); if (sc > .5) solids.push({ x: s.x, z: s.z, r: sc * .9 }); }
  const keepClear = [I.trail && Math.atan2(I.trail.pts[0][1], I.trail.pts[0][0]), I.pier && I.pier.a].filter(v => v !== undefined && v !== false), angOff = (x, y) => Math.abs(Math.atan2(Math.sin(x - y), Math.cos(x - y)));
  if (T === 'rocky' && !I.gears) for (let i = 0; i < cnt(1, 3); i++) { let a = R(950 + i) * 6.283; for (const c of keepClear) if (angOff(a, c) < .6) a = c + (a > c ? .9 : -.9); const d = I.R * prof(I, a) * (1.12 + R(960 + i) * .2), hh = 2 + R(970 + i) * 3.5, st = new THREE.CylinderGeometry(.5 + R(980 + i) * .4, .9 + R(990 + i) * .5, hh + 2, 8, 3);
    const sp = st.attributes.position; for (let j = 0; j < sp.count; j++) { const k = 1 + (h2(j, i, 77) - .5) * .35; sp.setX(j, sp.getX(j) * k); sp.setZ(j, sp.getZ(j) * k); }
    B.add(blob('rock', i % 6, { sy: 2.1, sx: .8, det: 3 }), MM.rockV, Math.cos(a) * d, hh * .25, Math.sin(a) * d, R(995 + i) * 6, hh * .5 + .6); }
  for (let i = 0; i < 2; i++) { const s = spot(1000 + i, .1, .45, .6, 1.02); if (!s) continue; B.add(new THREE.CylinderGeometry(.09, .12, 1.4 + R(1010 + i), 6).rotateZ(Math.PI / 2), MM.drift, s.x, s.h + .08, s.z, R(1020 + i) * 6); }
  for (let i = 0; i < cnt(3, 6); i++) { const s = spot(1100 + i, .15, 6, 1.4); if (s) gather.push({ kind: 'stone', x: s.x, z: s.z, y: s.h }); }
  for (let i = 0; i < cnt(3, 6); i++) { const s = spot(1200 + i, .2, 6, .9); if (s) gather.push({ kind: 'wood', x: s.x, z: s.z, y: s.h }); }
  // lighthouse
  let lh = null;
  if (I.lp) {
    const { x: lx, z: lz } = I.lp, y0 = H(lx, lz);
    B.add(new THREE.CylinderGeometry(2.1, 2.3, .8, 12), MM.stone, lx, y0 + .3, lz);
    const TH = I.big ? 16 : 11, tw = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.45, TH, 24, 1), MM.tower); tw.position.set(lx, y0 + .7 + TH / 2, lz); tw.rotation.y = -I.lp.a - Math.PI / 2; tw.castShadow = tw.receiveShadow = true; g.add(tw);
    const gy = y0 + .7 + TH;
    B.add(new THREE.CylinderGeometry(1.62, 1.02, .5, 20), MM.iron, lx, gy + .05, lz);                       // corbel ring under the gallery
    B.add(new THREE.CylinderGeometry(1.68, 1.68, .12, 24), MM.iron, lx, gy + .36, lz);
    for (let k = 0; k < 24; k++) { const a = k / 24 * 6.283; B.add(new THREE.BoxGeometry(.045, .7, .045), MM.iron, lx + Math.cos(a) * 1.6, gy + .77, lz + Math.sin(a) * 1.6); }
    for (const yy of [.82, 1.1]) B.add(new THREE.TorusGeometry(1.6, .03, 4, 32).rotateX(Math.PI / 2), MM.iron, lx, gy + yy, lz);
    B.add(new THREE.CylinderGeometry(1.0, 1.05, .6, 16), MM.iron, lx, gy + .72, lz);                       // parapet
    const glass = new THREE.Mesh(new THREE.CylinderGeometry(.96, .96, 1.4, 12, 1, true), MM.glass); glass.position.set(lx, gy + 1.72, lz); g.add(glass);
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(.42, .42, .95, 10), MM.lens); lens.position.set(lx, gy + 1.72, lz); g.add(lens);
    B.add(new THREE.CylinderGeometry(1.06, 1.06, .1, 16), MM.iron, lx, gy + 2.46, lz);
    B.add(new THREE.SphereGeometry(1.04, 16, 6, 0, 6.283, 0, Math.PI / 2), MM.copper, lx, gy + 2.5, lz);
    B.add(new THREE.SphereGeometry(.17, 8, 6), MM.copper, lx, gy + 3.62, lz);
    B.add(new THREE.CylinderGeometry(.02, .02, 1.0, 4), MM.iron, lx, gy + 4.2, lz);
    const vane = new THREE.Mesh(new THREE.BoxGeometry(.7, .14, .02), MM.iron); vane.position.set(lx, gy + 4.45, lz); g.add(vane);
    // keeper's cottage, a low stone wall with a gate, the path's pier
    const ca = I.lp.a + (R(13) > .5 ? 1 : -1) * 1.6, cx = lx + Math.cos(ca) * 3.6, cz = lz + Math.sin(ca) * 3.6;
    const ry = -ca + Math.PI / 2, cr = Math.cos(ry), sr = Math.sin(ry); let hy = H(cx, cz); for (const [u, v] of [[-1.35, -1], [1.35, -1], [-1.35, 1], [1.35, 1], [0, 1.1], [0, -1.1]]) hy = Math.max(hy, H(cx + u * cr + v * sr, cz - u * sr + v * cr));
    B.add(new THREE.BoxGeometry(2.8, 1.6, 2.2), MM.stone, cx, hy - .78, cz, ry);
    const hs = house({ w: 3.2, d: 2.4, h: 1.8, rh: 1.0, x: cx, y: hy, z: cz, ry: -ca + Math.PI / 2, door: .7, windows: [[-.8, 1.05]], roof: 'roof2', wall: 'wall2' }); hs.scale.setScalar(.8); g.add(hs);
    solids.push({ x: lx, z: lz, r: 2.2 }, { x: cx, z: cz, r: 1.5 });
    if (!I.gears) for (let k = 0; k < 28; k++) { const a = k / 28 * 6.283; if (Math.abs(Math.atan2(Math.sin(a - I.lp.a), Math.cos(a - I.lp.a))) < .32) continue; const wx = lx + Math.cos(a) * 5.4, wz = lz + Math.sin(a) * 5.4;
      B.add(new THREE.BoxGeometry(1.25, .5, .32), MM.stone, wx, H(wx, wz) + .2, wz, -a + Math.PI / 2); }
    if (I.pier) { const { a, e } = I.pier, e1 = e + 3.2; for (let d = e - .6; d < e1; d += .42) B.add(new THREE.BoxGeometry(.36, .08, 1.4), MM.wood, Math.cos(a) * d, Math.max(.5, H(Math.cos(a) * d, Math.sin(a) * d) + .08), Math.sin(a) * d, -a);
      for (let d = e + .3; d < e1; d += 1.5) for (const sgn of [-1, 1]) B.add(new THREE.CylinderGeometry(.07, .07, 1.6, 5), MM.wood, Math.cos(a) * d - Math.sin(a) * .62 * sgn, -.25, Math.sin(a) * d + Math.cos(a) * .62 * sgn); }
    const p = new THREE.Vector3(I.x + lx, gy + 1.72, I.z + lz);
    const gl = glow('#fff2c4', 4.5, 1.2); gl.position.set(lx, gy + 1.72, lz); gl.material.depthTest = false; gl.renderOrder = 5; g.add(gl);
    let fxm = null; if (I.big) { lens.material = lens.material.clone(); const ia = I.lp.a + Math.PI + .5; fxm = I.gears ? buildPart(I.big, B, g, H, MM, I.gears.part.x, I.gears.part.z, Math.atan2(I.gears.part.z, I.gears.part.x) + Math.PI / 2, solids, 0, true) : buildPart(I.big, B, g, H, MM, lx + Math.cos(ia) * 10, lz + Math.sin(ia) * 10, ia, solids); }
    lh = { p, bm: I.big ? beamCard(130, 1.1, 18, '#ffe6a8', { k: .6, fall: 1.1 }) : beamCard(75, .9, 13, '#fff0c8', { k: .45, fall: 1.2 }), ph: h2(I.cx, I.cz, 19) * 6, vane, lens, gl, big: !!I.big, on: true, p0y: p.y, fx: fxm };
  }
  if (I.goal) buildGoal(B, g, H, MM, solids);
  if (I.gears) buildGears(I, g, solids);
  B.build(g);
  // gatherables: small separate meshes so they can be picked
  for (const it of gather) { let m;
    if (it.kind === 'coconut') { m = new THREE.Mesh(new THREE.SphereGeometry(.13, 6, 5), MM.coco); m.position.set(it.x, it.y + .05, it.z); }
    else if (it.kind === 'stone') { m = new THREE.Mesh(new THREE.DodecahedronGeometry(.16, 0).scale(1, .6, 1), MM.pebble); m.position.set(it.x, it.y + .05, it.z); }
    else if (it.kind === 'wood') { m = new THREE.Mesh(new THREE.CylinderGeometry(.05, .06, .9, 5).rotateZ(Math.PI / 2), MM.drift); m.position.set(it.x, it.y + .06, it.z); m.rotation.y = it.x * 3; }
    else { m = new THREE.Mesh(fibX, MM.fiber); m.position.set(it.x, it.y - .03, it.z); }
    m.castShadow = true; g.add(m); it.m = m; it.wx = I.x + it.x; it.wz = I.z + it.z; }
  g.position.set(I.x, 0, I.z);
  return { g, palms, lh, solids: solids.map(s => ({ x: I.x + s.x, z: I.z + s.z, r: s.r })), gather };
}
