// Islands as real terrain: a height field (beach → cliffs → hills) shared by the mesh, the walking code and the map,
// painted into a per-island pixel texture (wet sand, sand, grass, rock strata, dirt paths, flowers), dressed with palms,
// broadleaf trees, bushes, grass tufts, boulders, sea stacks, driftwood and things to gather; lighthouses get a brick tower
// with weathering, an iron gallery, a glazed lantern room with a lens, a verdigris dome, a keeper's cottage, a wall and a pier.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { PX, ramp, hex, h2, fbm, texOf, cobbles, glow } from './px.js';
import { worldUV, mat, house } from './kit.js';
import { beamCard } from './fx.js';
import { W, lmAt, nearLM, zoneIdx, zoneOfIsle, inWorld, LIGHT_R } from './world.js';
import { makePile, pileAt, pileTop, buildPile, buildTower } from './piles.js';
import { dressSite, seaSite, siteHeight, isClearOf, deckH } from './sites.js';
import * as FL from './flora.js';
import { real } from './look.js';
import { weathered, wmat, photoMat } from './pbr.js';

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
  const SI = W.sm.get(k);   // 바깥 장소
  if (LM || W.sl.has(k) || SI || (!(cx === 0 && cz === 0) && !nearLM(cx, cz) && inWorld(cx * CH + 40, cz * CH + 40) && hs(cx, cz, 11) < ZP.dens)) {
    const lh = LM ? !LM.goal : W.sl.has(k), R = LM ? LM.R : SI ? SI.R : lh ? 12 + hs(cx, cz, 14) * 3 : ZP.reef ? 3 + hs(cx, cz, 14) * 5 : 6 + hs(cx, cz, 14) * 8, tr = hs(cx, cz, 15);
    const type = LM ? LM.type : SI ? (SI.type === 'sea' ? 'atoll' : SI.type) : lh ? 'rocky' : tr < ZP.mix[0] ? 'atoll' : tr < ZP.mix[1] ? 'meadow' : tr < ZP.mix[2] ? 'forest' : 'rocky', P = TYPE[type];
    const nm = NAME_A[Math.floor(hs(cx, cz, 34) * NAME_A.length)];
    I = { cx, cz, x: LM ? LM.x : SI ? SI.x : cx * CH + 18 + hs(cx, cz, 12) * 44, z: LM ? LM.z : SI ? SI.z : cz * CH + 18 + hs(cx, cz, 13) * 44, R, r: R, type, lh, H: P.H * (.8 + R / 20) * (lh ? .62 : 1), bw: P.bw, cs: P.cs,
      hx: (hs(cx, cz, 16) - .5) * R * .5, hz: (hs(cx, cz, 17) - .5) * R * .5, ph: [hs(cx, cz, 31) * 6.283, hs(cx, cz, 32) * 6.283, hs(cx, cz, 33) * 6.283],
      name: LM ? LM.name : SI ? SI.name : lh ? nm + ' 등대섬' : nm + NAME_B[Math.floor(hs(cx, cz, 35) * NAME_B.length)] };
    if (LM) { if (LM.goal) { I.goal = true; I.sunk = true; I.dz = -(I.H * 1.6 + .9); } else I.big = LM.i + 1; I.part = LM.part; }
    if (LM && !LM.goal) { I.pile = makePile(LM.i); I.R = I.r = 30 * I.pile.S; I.H = .9; }   // the big lighthouses stand on piles of wreckage, not on land (piles.js)
    if (SI) { I.site = SI; if (SI.type === 'sea') I.nol = true; if (SI.ghost) I.ghost = true; if (SI.Hk) I.H *= SI.Hk; }
    if (!LM && !lh && !SI && hs(cx, cz, 60) < (zn === 7 ? .3 : .16) && (zn === 7 || W.lh.some(L => Math.hypot(I.x - L.x, I.z - L.z) < LIGHT_R * .5))) {   // 등대 빛이 닿는 곳에만(못 떠오르는 잠긴 섬은 만들지 않는다)
    I.sunk = true; I.dz = -(I.H * 1.6 + .9); }   // a drowned islet: it only shows once a lighthouse has pushed the water back
    I.zone = zn; I.lift = 0;
    I.shore = R;
    if (!I.pile) { const eh = heightAt(I, I.hx, I.hz, true); if (eh > 1.1) { let bt = null;
        for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283 + hs(cx, cz, 37), e = R * prof(I, a) * 1.04, sx = Math.cos(a) * e, sz = Math.sin(a) * e, L = Math.hypot(sx - I.hx, sz - I.hz); if (!bt || L > bt.L) bt = { a, sx, sz, L }; }
        const side = hs(cx, cz, 38) > .5 ? 1 : -1, mx = (bt.sx + I.hx) / 2, mz = (bt.sz + I.hz) / 2, dx = I.hx - bt.sx, dz = I.hz - bt.sz, dl = Math.hypot(dx, dz) || 1;
        const pts = [[bt.sx, bt.sz], [mx - dz / dl * side * R * .22, mz + dx / dl * side * R * .22], [I.hx, I.hz]], cum = [0];
        for (let k = 1; k < pts.length; k++) cum.push(cum[k - 1] + Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]));
        I.trail = { pts, cum, L: cum[cum.length - 1], eh }; } }
    if (I.pile) { const T = I.pile.top; I.lp = { x: T.x, z: T.z, h: T.top, a: Math.atan2(T.z, T.x) }; }
    else if (lh) { let best = null; for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283 + hs(cx, cz, 36), x = Math.cos(a) * R * .3, z = Math.sin(a) * R * .3, h = heightAt(I, x, z, true); if (!best || h > best.h) best = { x, z, h, a }; } I.lp = best; }
  }
  cache.set(k, I); return I;
}
// Coastline wobble (the sea shader uses the same formula for the surf)
export const prof = (I, a) => 1 + .12 * Math.sin(3 * a + I.ph[0]) + .08 * Math.sin(5 * a + I.ph[1]) + .05 * Math.sin(9 * a + I.ph[2]);
// Height above sea level at a point in island-local metres
export function heightAt(I, lx, lz, raw, ng) {
  if (I.nol) return I.site && I.site.deck ? deckH(I, lx, lz) : -4;
  const a = Math.atan2(lz, lx), d = Math.hypot(lx, lz) / (I.R * prof(I, a)), n = fbm(lx * .11 + I.cx * 17.3, lz * .11 + I.cz * 9.1, 5, 3);
  let h;
  if (I.pile) h = -2.4 + (n - .5) * .8;
  else if (d >= 1) h = -(d - 1) * I.R * .3;
  else { const t = 1 - d, beach = Math.min(1, t / I.bw) * .5, rise = ss((t - I.bw * .7) / I.cs), pk = Math.exp(-((lx - I.hx) ** 2 + (lz - I.hz) ** 2) / (I.R * I.R * .16));
    const band = Math.min(1, rise * (1 - rise) * 4), rg = 1 - Math.abs(2 * fbm(lx * .16 + I.cz * 5.7, lz * .16 + I.cx * 3.3, 7, 3) - 1);
    h = beach + rise * I.H * (.4 + .6 * n + .55 * pk + .35 * (rg - .5));
    if (!raw) { h += (fbm(lx * 1.1 + 9, lz * 1.1, 13, 4) - .5) * 2.8 * band * Math.min(1, I.H / 2);       // craggy wall
      const tq = h * 1.7, fl = Math.floor(tq); h += ((fl + ss(tq - fl)) / 1.7 - h) * band * .8 * Math.min(1, I.H / 1.5); } }   // ledges
  if (!I.pile) h += (n - .5) * .16 * Math.max(0, Math.min(1, 1.25 - d));
  if (I.trail && !raw) { const tq = trailQ(I, lx, lz); if (tq.d < 3) { const T = I.trail, u = Math.max(0, Math.min(1, tq.s / T.L)), tg = .3 + (T.eh - .3) * u, wp = 1 - ss((tq.d - 1.0) / 1.5); h += (tg - h) * wp; } }
  if (I.lp && !raw && !I.pile) { const q = Math.hypot(lx - I.lp.x, lz - I.lp.z), w = 1 - ss((q - 5.2) / 2.2); h += (I.lp.h + .05 - h) * w;
    const ux = Math.cos(I.lp.a), uz = Math.sin(I.lp.a), s = (lx - I.lp.x) * ux + (lz - I.lp.z) * uz, pd = Math.abs(-(lx - I.lp.x) * uz + (lz - I.lp.z) * ux);
    const L = I.R * prof(I, I.lp.a) - Math.hypot(I.lp.x, I.lp.z);
    if (s > 0 && s < L + 2) { const tg = I.lp.h + .05 + (.35 - I.lp.h) * Math.max(0, Math.min(1, (s - 4.6) / Math.max(1, L - 4.6))), wp = (1 - ss((pd - 1.2) / 1.4)) * Math.min(1, s / 3); h += (tg - h) * wp; } }
  if (I.pile && !ng) h = Math.max(h, pileTop(I.pile, lx, lz));
  if (I.site) h = siteHeight(I, lx, lz, h);
  return Math.max(h + (I.dz || 0), -3.5 + (I.dz || 0));
}
// vegetation keeps off the wreckage, except where a pile piece is a garden
const pileBlocks = (I, x, z) => { const a = pileAt(I.pile, x, z); return !!a.p && !a.p.green; };
// nearest point on the trail: distance off it and how far along it is
export function trailQ(I, x, z) { const T = I.trail; let best = { d: 1e9, s: 0 };
  for (let k = 1; k < T.pts.length; k++) { const [ax, az] = T.pts[k - 1], [bx, bz] = T.pts[k], vx = bx - ax, vz = bz - az, l2 = vx * vx + vz * vz, u = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / l2)), d = Math.hypot(x - ax - vx * u, z - az - vz * u);
    if (d < best.d) best = { d, s: T.cum[k - 1] + u * Math.sqrt(l2) }; } return best; }
// Ground under any world point (−4 = open sea)
export function groundAt(x, z) {
  const cx = Math.floor(x / CH), cz = Math.floor(z / CH); let best = -4, bi = null;
  for (let a = cx - 1; a <= cx + 1; a++) for (let b = cz - 1; b <= cz + 1; b++) { const I = isleAt(a, b); if (!I || (I.nol && !I.site.deck) || (I.ghost && !I.site.real)) continue; const lx = x - I.x, lz = z - I.z;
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
    stone: real('stone_block', { m: 1.6 }),
    wood: real('planks_grey', { grain: 'z' }),
    trunk: new THREE.MeshStandardMaterial({ map: texOf(trunkP.done(), { repeat: [1, 1] }), roughness: 1 }),
    bark: new THREE.MeshStandardMaterial({ map: texOf(barkP.done()), roughness: 1 }),
    frond: (() => { const t = texOf(frondP.done()); return new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: new THREE.Color('#ffffff'), emissiveIntensity: 0, alphaTest: .5, side: THREE.DoubleSide }); })(),
    tuft: (() => { const t = texOf(tuftP.done()); return new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: new THREE.Color('#ffffff'), emissiveIntensity: 0, alphaTest: .5, side: THREE.DoubleSide }); })(),
    fiber: new THREE.MeshStandardMaterial({ map: texOf(fibP.done()), alphaTest: .5, side: THREE.DoubleSide }),
    leafA: detail(new THREE.MeshStandardMaterial({ color: '#3f8048', vertexColors: true, roughness: 1, emissive: '#16301e' }), 'leaf'),
    leafB: new THREE.MeshStandardMaterial({ color: '#2e6440', roughness: 1, flatShading: false, emissive: '#10261a' }),
    leafC: new THREE.MeshStandardMaterial({ color: '#5c9a4e', roughness: 1, flatShading: false, emissive: '#1e3a1e' }),
    boulder: new THREE.MeshStandardMaterial({ color: '#867aa0', roughness: 1, flatShading: true, emissive: '#1e1830' }),
    cliffA: new THREE.MeshStandardMaterial({ color: '#a89cb8', roughness: 1, flatShading: true, emissive: '#221a34' }),
    cliffB: new THREE.MeshStandardMaterial({ color: '#7e7490', roughness: 1, flatShading: true, emissive: '#18122a' }),
    leafHi: new THREE.MeshStandardMaterial({ color: '#86be60', roughness: 1, flatShading: false, emissive: '#2a4220' }),
    pineA: detail(new THREE.MeshStandardMaterial({ color: '#2a6a5a', roughness: 1, emissive: '#0e2a24' }), 'leaf'),
    pineB: detail(new THREE.MeshStandardMaterial({ color: '#3a8468', roughness: 1, emissive: '#12302a' }), 'leaf'),
    flower: (() => { const p = new PX(8, 8); const cols = ['#ff8ab0', '#ffe070', '#f4f0ff', '#b48aff', '#ff9a5a']; for (let k = 0; k < 5; k++) { const x = (k * 3 + 1) % 7, y = (k * 5 + 2) % 6, c = hex(cols[k]); p.set(x, y, c); p.set(x + 1, y, c); p.set(x, y + 1, c); p.set(x, y + 2, hex('#3a7a3a')); p.set(x, y + 3, hex('#3a7a3a')); } const t = texOf(p.done()); return new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: new THREE.Color('#ffffff'), emissiveIntensity: .35, alphaTest: .5, side: THREE.DoubleSide }); })(),
    foliage: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, emissive: '#0a1410' }),
    rockV: detail(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, emissive: '#0c0a10' }), 'rock'),
    pebble: new THREE.MeshStandardMaterial({ color: '#8a8494', roughness: 1, flatShading: true }),
    coco: new THREE.MeshStandardMaterial({ color: '#4a3418', roughness: .8 }),
    drift: new THREE.MeshStandardMaterial({ color: '#8a7a66', roughness: 1 }),
    tower: new THREE.MeshStandardMaterial({ map: texOf(towerP.done()), emissiveMap: texOf(towerE.done()), emissive: new THREE.Color('#ffffff'), emissiveIntensity: 1.6, roughness: .9 }),
    iron: real('metal', { tint: '#6a6660', metal: .55, m: .8 }),
    copper: real('metal', { tint: '#86c4ac', metal: .35, m: .8 }),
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
  vec3 P = vWP;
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
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance *= cav;');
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

// Ground blend map: per pixel how much sand / wet sand / dirt / cliff (the rest is grass), from height, slope, paths and noise
function splat(I, ext, G) {   // G: 이미 구한 지형 격자 {Y(위치 배열), N, step}이 있으면 높이를 거기서 읽는다(섬 짓기 끊김 줄이기)
  const T = Math.max(128, Math.min(512, Math.round(ext * 2 * 6))), mpp = ext * 2 / T, Hg = new Float32Array((T + 2) * (T + 2));
  const gH = G && ((lx, lz) => { const W = G.N + 1, fx = Math.min(G.N - 1e-4, Math.max(0, (lx + ext) / G.step)), fz = Math.min(G.N - 1e-4, Math.max(0, (lz + ext) / G.step)), a = fx | 0, b = fz | 0, u = fx - a, v = fz - b, Y = G.Y, i = (b * W + a) * 3 + 1;
    return (Y[i] * (1 - u) + Y[i + 3] * u) * (1 - v) + (Y[i + W * 3] * (1 - u) + Y[i + W * 3 + 3] * u) * v; });
  for (let y = -1; y <= T; y++) for (let x = -1; x <= T; x++) { const lx = -ext + (x + .5) * mpp, lz = -ext + (y + .5) * mpp; Hg[(y + 1) * (T + 2) + x + 1] = gH && Math.abs(lx) < ext && Math.abs(lz) < ext ? gH(lx, lz) : heightAt(I, lx, lz, false, true); }
  const hg = (x, y) => Hg[(y + 1) * (T + 2) + x + 1];
  const sandTop = I.type === 'atoll' ? 1.25 : .55, D = new Uint8Array(T * T * 4), sm = (e0, e1, v) => ss((v - e0) / (e1 - e0));
  let path = null; if (I.lp && !I.pile) { const a = Math.atan2(I.lp.z, I.lp.x), e = I.R * prof(I, a) * 1.0; path = [I.lp.x, I.lp.z, Math.cos(a) * e, Math.sin(a) * e]; I.pier = { a, e }; }
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
    const h = hg(x, y), gx = (hg(x + 1, y) - hg(x - 1, y)) / (2 * mpp), gz = (hg(x, y + 1) - hg(x, y - 1)) / (2 * mpp), s = Math.hypot(gx, gz);
    const lx = -ext + (x + .5) * mpp, lz = -ext + (y + .5) * mpp, n = fbm(lx * .35, lz * .35, 9, 3), n2 = fbm(lx * 1.1 + 5, lz * 1.1, 4, 2);
    let wet = sm(.17, -.01, h + (n - .5) * .14 + (n2 - .5) * .06), rock = sm(1.15, 1.7, s + (n - .5) * .6 + (n2 - .5) * .25) * sm(-.3, .25, h), sand = sm(sandTop + .25, sandTop - .1, h + (n - .5) * .45 + (n2 - .5) * .1), dirt = 0;
    if (I.type === 'rocky') rock = Math.max(rock, sm(.62, .78, fbm(lx * .12 + 3, lz * .12, 17, 3)) * sm(.4, 1.2, h) * .9);
    if (I.trail && h > .1) dirt = Math.max(dirt, sm(1.0, .4, trailQ(I, lx, lz).d + (n2 - .5) * .5));
    if (path && h > .1) { const [ax, az, bx, bz] = path, vx = bx - ax, vz = bz - az, u = Math.max(0, Math.min(1, ((lx - ax) * vx + (lz - az) * vz) / (vx * vx + vz * vz))), dd = Math.hypot(lx - ax - vx * u, lz - az - vz * u); dirt = Math.max(dirt, sm(.95, .35, dd + (n2 - .5) * .4)); }
    dirt = Math.max(dirt, sm(.64, .74, fbm(lx * .18 + 40, lz * .18, 10, 2)) * (1 - sand) * .9);
    if (I.type === 'atoll') { dirt = 0; sand = Math.max(sand, .8 + .2 * sm(.45, .7, n)); }
    if (h < -.05) { wet = 1; sand = 0; }
    // order of precedence: wet over sand, rock over all but wet, dirt over grass
    sand *= 1 - wet; rock *= 1 - wet * .7; const k = 1 - rock; sand *= k; dirt *= k * (1 - sand) * (1 - wet); const wsum = wet + sand + dirt + rock, sc = wsum > 1 ? 1 / wsum : 1;
    const o = (y * T + x) * 4; D[o] = sand * sc * 255; D[o + 1] = wet * sc * 255; D[o + 2] = dirt * sc * 255; D[o + 3] = rock * sc * 255;
  }
  const t = new THREE.DataTexture(D, T, T, THREE.RGBAFormat); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}

const palm = (R, s) => FL.palm(R, s);

// a big lighthouse waits dark until it is lit: lens, glow and beam follow the state
// ---- landmark structures: each of the 7 big lighthouses carries a fragment of the wrecked "Dawn", the goal island holds the god's ziggurat
// 칠한 쇠: 흰 칠에 녹이 핀 사진(rust)을 목표 색으로 물들이고 녹물·물때를 얹는다 (pbr.js). 매끈한 곡면은 Batch가 법선을 지키게 smooth
const PAINT = {};
const lin = c => { const k = new THREE.Color(c); return [k.r, k.g, k.b]; };
function paint1(c, rough = .8, metal = 0) { const k = c + rough + metal; if (PAINT[k]) return PAINT[k];
  const a = lin(c).map(x => x * .82), m = wmat('rust', { a, stain: 'rust_heavy', sa: [.12, .05, .02], metal: [metal * .7, .08], rough: [rough + .1, 1], cov: .58, streak: .65, sm: 2.5, seed: a[0] * 9 });
  m.userData.smooth = true; return (PAINT[k] = m); }
const part = k => { const m = weathered(k); m.userData.smooth = true; return m; };
function glowMat(c, e = 1.4) { return new THREE.MeshStandardMaterial({ color: c, emissive: new THREE.Color(c), emissiveIntensity: e, roughness: .4 }); }
const STEEL = () => PAINT.steel || (PAINT.steel = Object.assign(photoMat('p_sheet', { a: [.3, .3, .29], metal: .85, rough: .6, m: 4, ns: .5 }), { userData: { smooth: true } }));
const LEAF = () => PAINT.leaf || (PAINT.leaf = new THREE.MeshStandardMaterial({ color: new THREE.Color().setRGB(.045, .09, .03, THREE.LinearSRGBColorSpace), roughness: .7 }));
const SOIL = () => PAINT.soil || (PAINT.soil = photoMat('dirt', { a: [.06, .045, .03] }));
function buildPart(kind, B, g, H, MM, ox, oz, ang, solids, off, noPlinth) {
  const fx = [], cA = Math.cos(ang), sA = Math.sin(ang);
  let gy = -1e9; for (let u = -6; u <= 6; u += 3) for (let v = -6; v <= 6; v += 3) gy = Math.max(gy, H(ox + u * cA - v * sA, oz + u * sA + v * cA));
  gy = Math.max(gy, .7) + .1;
  const W = (u, v) => [ox + u * cA - v * sA, oz + u * sA + v * cA], ry = -ang;
  const add = (geo, m, u, y, v, r = 0, s = 1) => { const [x, z] = W(u, v); B.add(geo.index ? geo.toNonIndexed() : geo, m, x, gy + y, z, ry + r, s); };
  const mesh = (geo, m, u, y, v, rx = 0, rz = 0, r = 0) => { const [x, z] = W(u, v); const me = new THREE.Mesh(geo, m); me.position.set(x, gy + y, z); me.rotation.set(rx, ry + r, rz, 'YXZ'); me.castShadow = me.receiveShadow = true; g.add(me); return me; };
  const white = part('paint'), red = part('red'), dark = part('steel'), rust = part('iron'), steel = STEEL(), leaf = LEAF(), soil = SOIL(), stone = part('concrete');
  const foot = (r, h = 1.2) => add(new THREE.CylinderGeometry(r, r * 1.08, h + 1, 24), stone, 0, -.5, 0);
  const sol = (u, v, r) => { const [x, z] = W(u, v); solids.push({ x, z, r }); };
  if (!noPlinth) { const pr = [0, 5, 9, 9, 7.5, 6.5, 8, 10][kind]; add(new THREE.CylinderGeometry(pr, pr + 1.2, 12, 32), stone, 0, -5.9, 0); }   // plinth: no floating on slopes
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
    add(new THREE.BoxGeometry(5, 3.4, 3), stone, 0, 1.4, -2.8 + 0); add(new THREE.BoxGeometry(1.8, 2.4, .2), dark, 0, 1.2, -1.2); add(new THREE.BoxGeometry(5.4, .3, 3.4), dark, 0, 3.2, -2.8);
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
    for (const [u, v] of [[-9, 2.5], [9.5, -2]]) add(new THREE.DodecahedronGeometry(1.2, 1), stone, u, .2, v);
    sol(0, 0, 3.4); sol(-4.5, 0, 2.6); sol(4.5, 0, 2.6);
  }
  return fx;
}
// 신과의 영토: 일곱 등대를 켜면 바닷물이 빠지며 드러나는 사암 계단 신전. 오래 잠겨 있던 아랫단에는 옛 물때(따개비·해조 자국·소금띠)가 남아 있다.
// 4단 계단 피라미드(사방 계단), 금 머릿돌을 인 오벨리스크, 둘레 38m의 홈 기둥 열 개(셋은 부러져 윗동이 쓰러져 있다), 흩어진 돌덩이.
function buildGoal(B, g, H, MM, solids) {
  const gl = glowMat('#ffd978', 1.6), by = H(0, 0), sm = o => { const m = wmat('stone_block', { a: [.33, .27, .19], stain: 'rock_wet', sa: [.07, .06, .045], cov: .52, streak: .55, moss: .5, m: 3.2, local: 1, tide: by - .6, foul: .9, salt: .7, dry: 1, bc: [.05, .065, .03], bloom: .62, ...o }); m.userData.smooth = true; return m; };
  const stone = sm({}), pale = sm({ base: 'p_marble', a: [.46, .41, .33], m: 2.4, seed: 3 }), dark = sm({ a: [.2, .16, .11], seed: 7 });
  const gold = Object.assign(wmat('p_sheet', { m: 3, ns: .5, a: [.62, .46, .17], stain: 'rust_heavy', sa: [.09, .1, .06], metal: [.9, .2], rough: [.35, 1], cov: .66, bc: [.08, .26, .18], bloom: .55, local: 1, tide: by - .6, dry: 1 }), { userData: { smooth: true } });
  const RB = (w, h, d, r = .08) => new RoundedBoxGeometry(w, h, d, 2, r);
  const R = k => h2(k, 77, 5), BA = (geo, ...r) => B.add(geo.index ? geo.toNonIndexed() : geo, ...r);   // 매끈한 법선을 지키며 한 재질로 합칠 수 있게 모두 비색인으로
  BA(new THREE.CylinderGeometry(15, 17, 16, 48), dark, 0, by - 7.5, 0);
  // 단: 큰 돌을 쌓은 띠로 (단마다 블록 이음이 보이게 한 줄씩 엇갈려 놓는다)
  for (let t = 0; t < 4; t++) { const s = 18 - t * 4, y = by + .2 + t * 1.5, m = t % 2 ? pale : stone;
    BA(RB(s - .3, 1.2, s - .3, .1), m, 0, y - .15, 0);
    const n = Math.max(3, Math.round(s / 2.4)), w = s / n;
    for (let side = 0; side < 4; side++) for (let k = 0; k < n; k++) { const u = -s / 2 + (k + .5 + (t % 2) * .5) * w; if (u > s / 2 - w * .3) continue; const a = side * Math.PI / 2, ca = Math.cos(a), sa = Math.sin(a);
      BA(RB(w * (.96 - R(t * 40 + side * 9 + k) * .05), .34 + R(k + t) * .04, .9, .07), m, ca * u - sa * (s / 2 - .4), y + .5, sa * u + ca * (s / 2 - .4), -a); } }
  // 사방 계단: 바닥에서 꼭대기 단까지 0.38 m씩, 양옆 난간돌
  for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2, ca = Math.cos(a), sa = Math.sin(a), n = 17;
    for (let s = 0; s < n; s++) { const r = 11.2 - s * .44, y = by - .25 + s * .38; BA(RB(2.8, .38, .5, .04), s % 3 ? stone : pale, ca * r, y, sa * r, Math.PI / 2 - a); }
    for (const off of [-1.75, 1.75]) { const r = 7.7, geo = RB(.6, .75, 9.4, .1); geo.rotateX(Math.atan2(6.08, 7.04)); BA(geo, dark, ca * r - sa * off, by + 3.1, sa * r + ca * off, Math.PI / 2 - a); } }
  // 꼭대기: 금 받침, 네모 오벨리스크(띠 장식), 금 머릿돌, 빛구슬
  BA(RB(3.4, .6, 3.4, .1), stone, 0, by + 6.3, 0); BA(RB(2.6, 1, 2.6, .06), gold, 0, by + 6.95, 0);
  BA(new THREE.CylinderGeometry(.62, 1.12, 14, 4, 6), pale, 0, by + 14.4, 0, Math.PI / 4);
  for (const yy of [9.5, 13, 16.5]) { const t = (yy - 7.4) / 14, r = (1.12 - .5 * t) * 1.02; BA(new THREE.CylinderGeometry(r * .98, r, .22, 4), gold, 0, by + yy, 0, Math.PI / 4); }
  BA(new THREE.ConeGeometry(.64, 1.9, 4), gold, 0, by + 22.35, 0, Math.PI / 4);
  BA(new THREE.SphereGeometry(.9, 24, 16), gl, 0, by + 24.4, 0);
  // 기둥 열 개: 홈 판 기둥, 주춧돌과 머리돌. 셋은 부러져 윗동이 바닥에 누워 있다
  const flute = (h, r) => { const geo = new THREE.CylinderGeometry(r * .92, r, h, 40, 6), p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), a = Math.atan2(z, x), rr = Math.hypot(x, z); if (rr > .01) { const k = 1 - .05 * Math.pow(Math.abs(Math.cos(a * 10)), .6); p.setX(i, x * k); p.setZ(i, z * k); } } geo.computeVertexNormals(); return geo; };
  for (let k = 0; k < 10; k++) { const a = k / 10 * 6.283, r = 38, x = Math.cos(a) * r, z = Math.sin(a) * r, y = H(x, z), broken = k === 2 || k === 5 || k === 8, hh = broken ? 2.5 + R(k) * 2.5 : 7.5;
    BA(RB(2.2, .6, 2.2, .06), dark, x, y - .2, z, a); BA(new THREE.CylinderGeometry(1, 1.05, .35, 32), stone, x, y + .25, z);
    BA(flute(hh, .85), pale, x, y + .4 + hh / 2, z, R(k + 3) * 3);
    if (!broken) { BA(new THREE.CylinderGeometry(1.05, .8, .45, 32), stone, x, y + 8.1, z); BA(RB(2.3, .5, 2.3, .06), stone, x, y + 8.55, z, a); BA(new THREE.SphereGeometry(.3, 12, 10), gl, x, y + 9.1, z); }
    else { const L = 7.5 - hh, ta = a + 1.2 + R(k + 9), tx = x + Math.cos(ta) * (L / 2 + 1.4), tz = z + Math.sin(ta) * (L / 2 + 1.4), fg = flute(L, .85); fg.rotateZ(Math.PI / 2); BA(fg, pale, tx, H(tx, tz) + .55, tz, -ta);
      BA(RB(2.3, .5, 2.3, .06), stone, tx + Math.cos(ta) * (L / 2 + 1), H(tx, tz) + .6, tz + Math.sin(ta) * (L / 2 + 1), ta + .4); }
    solids.push({ x, z, r: .9 }); }
  // 흩어진 돌덩이와 떨어져 나온 블록
  for (let k = 0; k < 26; k++) { const a = R(k * 3) * 6.283, r = 12 + R(k * 5) * 22, x = Math.cos(a) * r, z = Math.sin(a) * r, s = .5 + R(k * 7) * 1.1, geo = RB(s * 1.6, s * .8, s, .08); geo.rotateZ((R(k) - .5) * .5); BA(geo, k % 3 ? stone : dark, x, H(x, z) + s * .3, z, R(k * 11) * 6); }
  solids.push({ x: 0, z: 0, r: 9 });
  return [gl];
}
export function setLit(lh, on) { if (!lh) return; lh.on = on; if (lh.gl) lh.gl.visible = on; lh.bm.visible = on; lh.lens.material.color.set(on ? '#fff4d0' : '#2a2a30'); if (lh.fx) for (const m of lh.fx) m.emissiveIntensity = on ? 1.4 : .04; }
let COCO_G = null, COCO_M = null, FIB_G = null, TWR_ = null;
const TWR = new Proxy({}, { get: (_, k) => (TWR_ || (TWR_ = { white: real('plaster', { tint: '#f2ede4', m: 7, vary: .06 }), red: real('plaster', { tint: '#a8302a', m: 7, vary: .06 }), win: new THREE.MeshStandardMaterial({ color: '#2a1c10', emissive: '#ffb050', emissiveIntensity: .9, roughness: .4 }) }))[k] });
const fiberGeo = () => { const GG = FL.grassGeo(6), l = [0, 1, 2].map(k => GG[3 + k].clone().scale(.9, .75, .9)), gm = mergeGeometries(l), n = gm.attributes.position.count, c = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const v = .5 + .5 * Math.min(1, gm.attributes.uv.getY(i) * 1.4); c[i * 3] = c[i * 3 + 1] = c[i * 3 + 2] = v; } gm.setAttribute('color', new THREE.BufferAttribute(c, 3)); return gm; };
// 잠긴 섬(신과의 영토·물에 잠긴 작은 섬)은 물이 빠진 뒤 모습으로 짓고 통째로 내려 둔다: 땅을 젖은 모래로만 칠하거나 식물을 빼먹지 않게
// —— 거리에 따라 줄이기: 화면에서 몇 화소도 안 되는 풀·작은 돌·주울 것은 멀리서 감추고, 지형은 성긴 그물로 바꾼다 ——
const farAt = (d, o) => { if (d) o.userData.far = d; return o; };
function coarse(geo, N, st) {   // 같은 정점·법선·색을 쓰고 st칸마다 잇는 색인만 새로 (끝 줄은 늘 넣어 가장자리가 맞게)
  const L = []; for (let i = 0; i <= N; i += st) L.push(i); if (L[L.length - 1] !== N) L.push(N);
  const n = L.length - 1, ix = new Uint32Array(n * n * 6), W = N + 1; let k = 0;
  for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) { const q = L[b] * W + L[a], r = L[b] * W + L[a + 1], s2 = L[b + 1] * W + L[a], t = L[b + 1] * W + L[a + 1]; ix[k++] = q; ix[k++] = s2; ix[k++] = r; ix[k++] = s2; ix[k++] = t; ix[k++] = r; }
  const g = new THREE.BufferGeometry(); for (const [nm, at] of Object.entries(geo.attributes)) g.setAttribute(nm, at); g.setIndex(new THREE.BufferAttribute(ix, 1)); g.boundingBox = geo.boundingBox; g.boundingSphere = geo.boundingSphere; return g;
}
// 섬 묶음(buildIsle의 g) 하나를 카메라 거리로 정리한다. 섬 가장자리까지의 거리 기준
const _lp = new THREE.Vector3();
export function isleLod(g, cam) {
  const R = g.userData.lodR; if (R === undefined) return; g.getWorldPosition(_lp); const d = Math.max(0, Math.hypot(_lp.x - cam.x, _lp.z - cam.z) - R * .6);
  if (g.userData.lodD !== undefined && Math.abs(g.userData.lodD - d) < 3) return; g.userData.lodD = d;
  if (g.userData.smalls) { const mk = d < 90 ? 1 : 2; for (const o of g.userData.smalls) o.layers.mask = mk; }
  for (const o of g.children) { const u = o.userData; if (u.far === undefined && u.near === undefined) continue; if (u.gone) continue; o.visible = (u.near === undefined || d >= u.near) && (u.far === undefined || d < u.far); }
}
export function buildIsle(I) {
  const dz = I.dz || 0; if (!dz || I.nol) return buildIsle0(I);
  I.dz = 0; let B; try { B = buildIsle0(I); } finally { I.dz = dz; }
  for (const c of B.g.children) c.position.y += dz; for (const q of B.gather) if (q.y !== undefined) q.y += dz; if (B.lh) B.lh.p0y += dz;
  return B;
}
function buildIsle0(I) {
  if (I.nol) return seaSite(I);   // 땅 없는 바깥 장소
  const MM = mats(), g = new THREE.Group(), B = new Batch(), R = k => h2(I.cx * 7 + k, I.cz * 13 - k, 41), H = (x, z) => heightAt(I, x, z);
  const ext = I.R * 1.55, N = Math.max(60, Math.min(300, Math.round(ext * 2 / .14)));
  // terrain: height field mesh, blended photo ground; vertex colours carry crevice shade and the shade under trees
  const geo = new THREE.PlaneGeometry(ext * 2, ext * 2, N, N).rotateX(-Math.PI / 2), p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, heightAt(I, p.getX(i), p.getZ(i), false, true));
  geo.computeVertexNormals();
  const solids = [], gather = [], shade = [];
  // spot finder: tries random points matching a height / slope band
  const slope = (x, z) => Math.hypot(H(x + .4, z) - H(x - .4, z), H(x, z + .4) - H(x, z - .4)) / .8;
  const spot = (k, hMin, hMax, sMax, rMax = 1.05) => { for (let tries = 0; tries < 14; tries++) { const a = R(k * 7 + tries) * 6.283, d = Math.sqrt(R(k * 7 + tries + 900)) * I.R * rMax, x = Math.cos(a) * d, z = Math.sin(a) * d, h = H(x, z);
      if (h >= hMin && h <= hMax && slope(x, z) <= sMax && !(I.pile && pileBlocks(I, x, z)) && !(I.lp && Math.hypot(x - I.lp.x, z - I.lp.z) < 6) && !(I.trail && trailQ(I, x, z).d < 1.6) && isClearOf(I, x, z)) return { x, z, h }; } return null; };
  const T = I.type, cnt = (a, b) => a + Math.floor(R(a * 13 + b) * (b - a + 1)), pick = (k, n) => Math.floor(R(k) * n) % n;
  // palms
  const palms = [];
  const np = T === 'atoll' ? cnt(6, 10) : T === 'meadow' ? cnt(2, 5) : T === 'forest' ? cnt(1, 3) : cnt(0, 2);
  for (let i = 0; i < np; i++) { const s = spot(100 + i, .3, 2.2, .7); if (!s) continue; const sc = .75 + R(220 + i) * .35, pl = palm(k => R(300 + i * 17 + k), sc); pl.position.set(s.x, s.h - .05, s.z); g.add(pl); palms.push(pl); solids.push({ x: s.x, z: s.z, r: .35 }); shade.push([s.x, s.z, 1.6 * sc, .25]);
    for (let c = 0; c < 1 + (R(240 + i) > .5 ? 1 : 0); c++) { const a = R(250 + i + c) * 6.283, cx = s.x + Math.cos(a) * 1.1, cz = s.z + Math.sin(a) * 1.1; gather.push({ kind: 'coconut', x: cx, z: cz, y: H(cx, cz) + .08 }); } }
  // broadleaf trees: scanned trunks with leaf-cluster cards, three kinds
  const nt = T === 'forest' ? cnt(11, 17) : T === 'meadow' ? cnt(3, 6) : T === 'rocky' ? cnt(2, 4) : 0, TL = FL.TREES.map(() => []);
  for (let i = 0; i < nt; i++) { const s = spot(400 + i, .55, 9, .95); if (!s) continue; const k = T === 'rocky' ? 2 : pick(410 + i, 3), sc = (T === 'forest' ? .72 : T === 'rocky' ? .5 : .6) + R(420 + i) * .3;
    TL[k].push([s.x, s.h - .08, s.z, R(430 + i) * 6.283, sc, .9 + R(440 + i) * .2]); solids.push({ x: s.x, z: s.z, r: .3 }); shade.push([s.x, s.z, 2.6 * sc, .5]); }
  TL.forEach((list, k) => { if (list.length) g.add(FL.tree(list, FL.TREES[k])); });
  // shrubs and ferns (scanned plants)
  const nb = T === 'atoll' ? cnt(3, 6) : T === 'rocky' ? cnt(6, 10) : cnt(12, 20), SH = [[], [], [], []];
  for (let i = 0; i < nb; i++) { const s = spot(600 + i, .4, 9, 1.1); if (!s) continue; const sc = .45 + R(620 + i) * .45; SH[pick(610 + i, 4)].push([s.x, s.h - .04, s.z, R(630 + i) * 6.283, sc]); shade.push([s.x, s.z, .9 * sc, .3]); }
  SH.forEach((list, k) => { if (list.length) { const L = FL.leaf('shrub', { radial: false, trans: .4, sway: .5 }); { const m = FL.inst('shrub' + k, L, list, { depth: L.userData.depth }); m.userData.far = 140; g.add(m); } } });
  const nfe = T === 'forest' ? cnt(14, 24) : T === 'meadow' ? cnt(4, 9) : T === 'rocky' ? cnt(2, 5) : 0, FE = [[], [], [], []];
  for (let i = 0; i < nfe; i++) { const s = spot(650 + i, .5, 9, .9); if (!s) continue; FE[pick(660 + i, 4)].push([s.x, s.h - .02, s.z, R(670 + i) * 6.283, 1.1 + R(680 + i) * .9]); }
  FE.forEach((list, k) => { if (list.length) { const L = FL.leaf('fern', { radial: false, trans: .45, sway: 1.2 }); { const m = FL.inst('fern' + k, L, list, { depth: L.userData.depth }); m.userData.far = 120; g.add(m); } } });
  for (let i = 0; i < cnt(4, 8); i++) { const s = spot(700 + i, .35, 6, .8); if (s) gather.push({ kind: 'fiber', x: s.x, z: s.z, y: s.h }); }
  // grass clumps and wild flowers: photographed clumps on three crossed cards, merged into one mesh each
  { const GG = FL.grassGeo(6), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), parts = [], fparts = [];
    const ntu = Math.round((T === 'atoll' ? 140 : T === 'rocky' ? 300 : T === 'forest' ? 1100 : 1500) * Math.min(1.6, I.R / 11));
    for (let i = 0; i < ntu * 2 && parts.length < ntu * 3; i++) { const a = R(800 + i) * 6.283, d = Math.sqrt(R(1800 + i)) * I.R * .98, x = Math.cos(a) * d, z = Math.sin(a) * d, h = H(x, z);
      if (h < (T === 'atoll' ? .75 : .5) || h > 9 || (I.pile && pileBlocks(I, x, z)) || slope(x, z) > .75 || (I.lp && Math.hypot(x - I.lp.x, z - I.lp.z) < 4.5) || !isClearOf(I, x, z)) continue;
      if (I.trail && trailQ(I, x, z).d < .7) continue;
      const t = Math.floor(R(2600 + i) * 6), sc = [.4, .62, .55, .45, .32, .38][t] * (.75 + R(2800 + i) * .5), w = sc * (t === 0 ? 1.4 : 1.1);
      m4.compose(new THREE.Vector3(x, h - .03, z), q.setFromAxisAngle(up, R(3800 + i) * 6.283), new THREE.Vector3(w, sc, w));
      for (let k = 0; k < 3; k++) { const c = GG[t * 3 + k].clone().applyMatrix4(m4); c.deleteAttribute('normal'); parts.push(c); } }
    const nfl = T === 'atoll' ? 12 : T === 'rocky' ? 20 : 70;
    for (let i = 0; i < nfl * 3 && fparts.length < nfl * 3; i++) { const a = R(7300 + i) * 6.283, d = Math.sqrt(R(7400 + i)) * I.R * .9, x = Math.cos(a) * d, z = Math.sin(a) * d, h = H(x, z);
      if (h < .7 || h > 9 || (I.pile && pileBlocks(I, x, z)) || slope(x, z) > .6 || !isClearOf(I, x, z)) continue;
      const t = Math.floor(R(7500 + i) * 6), sc = .3 + R(7550 + i) * .2; m4.compose(new THREE.Vector3(x, h - .02, z), q.setFromAxisAngle(up, R(7600 + i) * 6.283), new THREE.Vector3(sc, sc, sc));
      for (let k = 0; k < 3; k++) { const c = GG[t * 3 + k].clone().applyMatrix4(m4); c.deleteAttribute('normal'); fparts.push(c); } }
    const mk = (list, name, o) => { if (!list.length) return; const gm = mergeGeometries(list), n = gm.attributes.position.count, nr = new Float32Array(n * 3), cl = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { nr[i * 3 + 1] = 1; const y = gm.attributes.uv.getY(i), v = .45 + .55 * Math.min(1, y * 1.4); cl[i * 3] = cl[i * 3 + 1] = cl[i * 3 + 2] = v; }   // 포기 아래쪽은 그늘
      gm.setAttribute('normal', new THREE.BufferAttribute(nr, 3)); gm.setAttribute('color', new THREE.BufferAttribute(cl, 3));
      const L = FL.leaf(name, o), me = new THREE.Mesh(gm, L); me.castShadow = false; me.receiveShadow = true; me.userData.far = 85; me.userData.noRefl = true; g.add(me); list.forEach(c => c.dispose()); };
    mk(parts, 'grass', { trans: .5, sway: 2.2 }); mk(fparts, 'flower', { trans: .45, sway: 2.4 }); }
  // rocks: scanned boulders, mossy stones in the woods, flat outcrops at the shore, pebbles and shells on the beach
  const RK = ['namaqualand_boulder_02', 'namaqualand_boulder_04', 'namaqualand_boulder_05', 'moss0', 'moss1', 'moss2', 'moss3', 'moss4', 'moss5', 'coast_rocks_05', 'stone_01', 'rock_07', 'lambis_shell', 'dead_tree_trunk_02'], RS = RK.map(() => []);
  const rockAt = (k, x, y, z, ry, s, sy, tx, tz) => RS[k].push([x, y, z, ry, s, sy ?? 1, tx || 0, tz || 0]);
  const nbo = T === 'rocky' ? cnt(9, 15) : cnt(3, 7);
  for (let i = 0; i < nbo; i++) { const s = spot(900 + i, -.4, 9, 9, 1.15); if (!s) continue; const forest = T === 'forest' && s.h > .6, k = forest ? 3 + pick(905 + i, 6) : pick(905 + i, 3), sc = (forest ? .45 : .35) + R(920 + i) * (T === 'rocky' ? .75 : .4);
    rockAt(k, s.x, s.h - sc * (k === 1 ? .35 : .18), s.z, R(930 + i) * 6.283, sc, .8 + R(935 + i) * .4, (R(937 + i) - .5) * .3, (R(938 + i) - .5) * .3); if (sc > .5) solids.push({ x: s.x, z: s.z, r: sc * (k === 0 ? 1.1 : .8) }); shade.push([s.x, s.z, sc * 1.3, .35]); }
  for (let i = 0; i < (I.pile ? 0 : T === 'atoll' ? 3 : 8); i++) { const a = R(8200 + i) * 6.283, d = I.R * prof(I, a) * (1.0 + R(8300 + i) * .12), x = Math.cos(a) * d, z = Math.sin(a) * d, sc = .35 + R(8400 + i) * .4;
    rockAt(9, x, H(x, z) - .25 * sc, z, R(8500 + i) * 6.283, sc, .7 + R(8550 + i) * .5); }
  { let n = 0; for (let i = 0; i < 400 && n < (T === 'atoll' ? 18 : 30); i++) { const a = R(7700 + i) * 6.283, d = I.R * prof(I, a) * (.72 + R(7800 + i) * .34), x = Math.cos(a) * d, z = Math.sin(a) * d, h = H(x, z); if (h < -.3 || h > 1.2) continue;
      const k = R(7850 + i) < .7 ? 10 : 11, sc = k === 10 ? .9 + R(7900 + i) * 1.4 : .5 + R(7900 + i) * .7; rockAt(k, x, h - .015 * sc, z, R(8000 + i) * 6.283, sc, 1, (R(8100 + i) - .5) * .6, (R(8150 + i) - .5) * .6); n++; }
    for (let i = 0; i < (T === 'atoll' ? 6 : 3); i++) { const a = R(8700 + i) * 6.283, d = I.R * prof(I, a) * (.86 + R(8750 + i) * .12), x = Math.cos(a) * d, z = Math.sin(a) * d, h = H(x, z); if (h < .02 || h > .9) continue; rockAt(12, x, h + .01, z, R(8800 + i) * 6.283, 1 + R(8850 + i) * .6, 1, 0, (R(8860 + i) - .5) * .8); } }
  const keepClear = [I.trail && Math.atan2(I.trail.pts[0][1], I.trail.pts[0][0]), I.pier && I.pier.a].filter(v => v !== undefined && v !== false), angOff = (x, y) => Math.abs(Math.atan2(Math.sin(x - y), Math.cos(x - y)));
  if (T === 'rocky' && !I.pile) for (let i = 0; i < cnt(1, 3); i++) { let a = R(950 + i) * 6.283; for (const c of keepClear) if (angOff(a, c) < .6) a = c + (a > c ? .9 : -.9); const d = I.R * prof(I, a) * (1.12 + R(960 + i) * .2), hh = 2 + R(970 + i) * 3.5;
    rockAt(1, Math.cos(a) * d, -1.2, Math.sin(a) * d, R(995 + i) * 6.283, (hh + 1.2) / 1.9 * .75, 1.35, (R(996 + i) - .5) * .2, (R(997 + i) - .5) * .2); }   // sea stacks
  for (let i = 0; i < 2; i++) { const s = spot(1000 + i, .1, .45, .6, 1.02); if (!s) continue; rockAt(13, s.x, s.h - .05, s.z, R(1020 + i) * 6.283, .3 + R(1010 + i) * .25, 1, 0, (R(1030 + i) - .5) * .15); }   // driftwood
  RS.forEach((list, k) => { if (list.length) g.add(farAt(k >= 10 ? 70 : k >= 3 ? 130 : 0, FL.inst(RK[k], FL.solid(RK[k].startsWith('moss') ? 'moss' : RK[k], k === 13 ? { tint: '#d8cfc4' } : k === 1 ? { tint: '#b9aa9a' } : k === 10 ? { tint: '#c8bdb0' } : {}), list, { shadow: k < 10 || k === 13 }))); });
  for (let i = 0; i < cnt(3, 6); i++) { const s = spot(1100 + i, .15, 6, 1.4); if (s) gather.push({ kind: 'stone', x: s.x, z: s.z, y: s.h }); }
  for (let i = 0; i < cnt(3, 6); i++) { const s = spot(1200 + i, .2, 6, .9); if (s) gather.push({ kind: 'wood', x: s.x, z: s.z, y: s.h }); }
  // ground: crevices and the shade under trees go into the vertex colours
  // 섬을 지을 때 끊기지 않게: 틈새 그늘은 이미 구한 격자 높이로(1.2m 옆 칸), 나무 그늘은 닿는 칸만 돈다
  { const col = new Float32Array(p.count * 3), step = ext * 2 / N, W = N + 1, kk = Math.max(1, Math.round(1.2 / step)), Y = p.array, ao = new Float32Array(p.count);
    const hy = (a, b) => Y[(Math.min(N, Math.max(0, b)) * W + Math.min(N, Math.max(0, a))) * 3 + 1];
    for (let b = 0; b <= N; b++) for (let a = 0; a <= N; a++) { const i = b * W + a, h = Y[i * 3 + 1], avg = (hy(a - kk, b) + hy(a + kk, b) + hy(a, b - kk) + hy(a, b + kk)) / 4; ao[i] = 1 - Math.min(.35, Math.max(0, avg - h) * .5); }
    for (const [sx, sz, r, k] of shade) { const a0 = Math.max(0, Math.floor((sx - r + ext) / step)), a1 = Math.min(N, Math.ceil((sx + r + ext) / step)), b0 = Math.max(0, Math.floor((sz - r + ext) / step)), b1 = Math.min(N, Math.ceil((sz + r + ext) / step));
      for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) { const i = b * W + a, x = Y[i * 3], z = Y[i * 3 + 2], d2 = ((x - sx) ** 2 + (z - sz) ** 2) / (r * r); if (d2 < 1) ao[i] *= 1 - k * (1 - d2) * (1 - d2); } }
    for (let i = 0; i < p.count; i++) col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = ao[i];
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); }
  const ground = I.pile ? null : new THREE.Mesh(geo, FL.terrainMat(splat(I, ext, { Y: p.array, N, step: ext * 2 / N }), ext)); if (ground) { ground.receiveShadow = true; ground.castShadow = true; g.add(ground); }
  // 멀리서는 같은 정점을 성기게 이은 지형으로 (2칸·4칸 건너): 70m·150m 밖에서 바꾼다
  if (!I.pile) { const lo = [2, 4].map(st => coarse(geo, N, st)); ground.userData.far = 70; const m2 = new THREE.Mesh(lo[0], ground.material), m4 = new THREE.Mesh(lo[1], ground.material);
    for (const [m, a, b] of [[m2, 70, 150], [m4, 150, 0]]) { m.receiveShadow = true; m.castShadow = true; m.userData.near = a; if (b) m.userData.far = b; m.userData.keepGeo = false; m.visible = false; g.add(m); } }
  // lighthouse
  let lh = null;
  if (I.lp) {
    const { x: lx, z: lz } = I.lp, y0 = H(lx, lz);
    let gy, vane;
    if (I.pile) { const T = buildTower(I.pile.kind, g, lx, y0, lz, solids); gy = y0 + T.ly - 1.72; vane = T.vane; }   // each big lighthouse its own tower (piles.js)
    else {
    B.add(new THREE.CylinderGeometry(2.1, 2.3, .8, 12), MM.stone, lx, y0 + .3, lz);
    const TH = I.big ? 16 : 11, rAt = y => 1.45 - .45 * y / TH, tw = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.45, TH, 32, 1), TWR.white); tw.position.set(lx, y0 + .7 + TH / 2, lz); tw.castShadow = tw.receiveShadow = true; g.add(tw);
    for (const [a, b] of [[.18, .3], [.55, .67]]) { const band = new THREE.Mesh(new THREE.CylinderGeometry(rAt(TH * b) + .012, rAt(TH * a) + .012, TH * (b - a), 32, 1, true), TWR.red); band.position.set(lx, y0 + .7 + TH * (a + b) / 2, lz); band.castShadow = band.receiveShadow = true; g.add(band); }
    for (const [f, ao] of [[.12, 0], [.42, 2.2], [.78, 4.1]]) { const yy = TH * f, rr = rAt(yy), a = -I.lp.a + ao, wn = new THREE.Mesh(new THREE.BoxGeometry(.32, .5, .08), TWR.win); wn.position.set(lx + Math.cos(a) * rr, y0 + .7 + yy, lz + Math.sin(a) * rr); wn.rotation.y = -a + Math.PI / 2; g.add(wn); }
    { const a = I.lp.a, dr = new THREE.Mesh(new THREE.BoxGeometry(.75, 1.4, .1), real('planks_dark', { grain: 'y' })); dr.position.set(lx + Math.cos(a) * 1.42, y0 + 1.4, lz + Math.sin(a) * 1.42); dr.rotation.y = -a + Math.PI / 2; g.add(dr); }
    gy = y0 + .7 + TH;
    B.add(new THREE.CylinderGeometry(1.62, 1.02, .5, 20), MM.iron, lx, gy + .05, lz);                       // corbel ring under the gallery
    B.add(new THREE.CylinderGeometry(1.68, 1.68, .12, 24), MM.iron, lx, gy + .36, lz);
    for (let k = 0; k < 24; k++) { const a = k / 24 * 6.283; B.add(new THREE.BoxGeometry(.045, .7, .045), MM.iron, lx + Math.cos(a) * 1.6, gy + .77, lz + Math.sin(a) * 1.6); }
    for (const yy of [.82, 1.1]) B.add(new THREE.TorusGeometry(1.6, .03, 4, 32).rotateX(Math.PI / 2), MM.iron, lx, gy + yy, lz);
    B.add(new THREE.CylinderGeometry(1.0, 1.05, .6, 16), MM.iron, lx, gy + .72, lz);                       // parapet
    const glass = new THREE.Mesh(new THREE.CylinderGeometry(.96, .96, 1.4, 12, 1, true), MM.glass); glass.position.set(lx, gy + 1.72, lz); g.add(glass);
    B.add(new THREE.CylinderGeometry(1.06, 1.06, .1, 16), MM.iron, lx, gy + 2.46, lz);
    B.add(new THREE.SphereGeometry(1.04, 16, 6, 0, 6.283, 0, Math.PI / 2), MM.copper, lx, gy + 2.5, lz);
    B.add(new THREE.SphereGeometry(.17, 8, 6), MM.copper, lx, gy + 3.62, lz);
    B.add(new THREE.CylinderGeometry(.02, .02, 1.0, 4), MM.iron, lx, gy + 4.2, lz);
    vane = new THREE.Mesh(new THREE.BoxGeometry(.7, .14, .02), MM.iron); vane.position.set(lx, gy + 4.45, lz); g.add(vane);
    // keeper's cottage, a low stone wall with a gate, the path's pier
    const ca = I.lp.a + (R(13) > .5 ? 1 : -1) * 1.6, cx = lx + Math.cos(ca) * 3.6, cz = lz + Math.sin(ca) * 3.6;
    const ry = -ca + Math.PI / 2, cr = Math.cos(ry), sr = Math.sin(ry); let hy = H(cx, cz); for (const [u, v] of [[-1.35, -1], [1.35, -1], [-1.35, 1], [1.35, 1], [0, 1.1], [0, -1.1]]) hy = Math.max(hy, H(cx + u * cr + v * sr, cz - u * sr + v * cr));
    B.add(new THREE.BoxGeometry(2.8, 1.6, 2.2), MM.stone, cx, hy - .78, cz, ry);
    const hs = house({ w: 3.2, d: 2.4, h: 1.8, rh: 1.0, x: cx, y: hy, z: cz, ry: -ca + Math.PI / 2, door: .7, windows: [[-.8, 1.05]], roof: 'roof2', wall: 'wall2' }); hs.scale.setScalar(.8); g.add(hs);
    solids.push({ x: lx, z: lz, r: 2.2 }, { x: cx, z: cz, r: 1.5 });
    if (!I.pile) for (let k = 0; k < 28; k++) { const a = k / 28 * 6.283; if (Math.abs(Math.atan2(Math.sin(a - I.lp.a), Math.cos(a - I.lp.a))) < .32) continue; const wx = lx + Math.cos(a) * 5.4, wz = lz + Math.sin(a) * 5.4;
      B.add(new THREE.BoxGeometry(1.25, .5, .32), MM.stone, wx, H(wx, wz) + .2, wz, -a + Math.PI / 2); }
    if (I.pier) { const { a, e } = I.pier, e1 = e + 3.2; for (let d = e - .6; d < e1; d += .42) B.add(new THREE.BoxGeometry(.36, .08, 1.4), MM.wood, Math.cos(a) * d, Math.max(.5, H(Math.cos(a) * d, Math.sin(a) * d) + .08), Math.sin(a) * d, -a);
      for (let d = e + .3; d < e1; d += 1.5) for (const sgn of [-1, 1]) B.add(new THREE.CylinderGeometry(.07, .07, 1.6, 5), MM.wood, Math.cos(a) * d - Math.sin(a) * .62 * sgn, -.25, Math.sin(a) * d + Math.cos(a) * .62 * sgn); }
    }
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(.42, .42, .95, 10), MM.lens); lens.position.set(lx, gy + 1.72, lz); g.add(lens);
    if (I.pile) lens.scale.set(2.4, 2, 2.4);
    const p = new THREE.Vector3(I.x + lx, gy + 1.72, I.z + lz);
    const gl = glow('#fff2c4', I.pile ? 9 : 4.5, 1.2); gl.position.set(lx, gy + 1.72, lz); gl.material.depthTest = false; gl.renderOrder = 5; g.add(gl);
    let fxm = null; if (I.big) { lens.material = lens.material.clone(); const ia = I.lp.a + Math.PI + .5; fxm = I.pile ? buildPart(I.big, B, g, H, MM, I.pile.part.x, I.pile.part.z, I.pile.part.ang, solids, 0, true) : buildPart(I.big, B, g, H, MM, lx + Math.cos(ia) * 10, lz + Math.sin(ia) * 10, ia, solids); }
    lh = { p, bm: I.big ? beamCard(130, 1.1, 18, '#ffe6a8', { k: .6, fall: 1.1 }) : beamCard(75, .9, 13, '#fff0c8', { k: .45, fall: 1.2 }), ph: h2(I.cx, I.cz, 19) * 6, vane, lens, gl, big: !!I.big, on: true, p0y: p.y, fx: fxm };
  }
  if (I.goal) buildGoal(B, g, H, MM, solids);
  if (I.pile) buildPile(I.pile, g, solids, (x, z) => heightAt(I, x, z, false, true));
  if (I.site) dressSite(I, { B, g, H, MM, solids, gather });
  B.build(g);
  // gatherables: small separate meshes so they can be picked
  for (const it of gather) { let m;
    if (it.mesh) { m = it.mesh; m.position.set(it.x, it.y, it.z); }
    else if (it.kind === 'coconut') { m = new THREE.Mesh(COCO_G || (COCO_G = new THREE.SphereGeometry(.13, 12, 10).scale(1, 1.1, 1)), COCO_M || (COCO_M = real('bark_palm', { tint: '#6a4a2a', m: .5 }))); m.position.set(it.x, it.y + .05, it.z); m.rotation.set(it.x, it.z, 0); }
    else if (it.kind === 'stone') { m = new THREE.Mesh(FL.geo('stone_01'), FL.solid('stone_01')); m.scale.setScalar(2.2); m.position.set(it.x, it.y - .01, it.z); m.rotation.y = it.z * 5; }
    else if (it.kind === 'wood') { m = new THREE.Mesh(FL.geo('branch' + (Math.abs(Math.round(it.x * 7)) % 3)), real('bark', { m: .6 })); m.position.set(it.x, it.y + .02, it.z); m.rotation.y = it.x * 3; }
    else { m = new THREE.Mesh(FIB_G || (FIB_G = fiberGeo()), FL.leaf('grass', { tint: '#d8c890', trans: .3, sway: 1.5 })); m.position.set(it.x, it.y - .03, it.z); m.customDepthMaterial = m.material.userData.depth; }
    m.castShadow = true; g.add(m); it.m = m; it.wx = I.x + it.x; it.wz = I.z + it.z; }
  g.position.set(I.x, 0, I.z); g.userData.lodR = I.R;
  { const sm = []; g.traverse(o => { if (o.userData.small) sm.push(o); }); for (const it of gather) sm.push(it.m); g.userData.smalls = sm; }   // 야자 열매·주울 것: 멀리서는 카메라 층에서 뺀다(보이기 값은 게임이 쓰므로 그대로)
  return { g, palms, lh, solids: solids.map(s => ({ x: I.x + s.x, z: I.z + s.z, r: s.r })), gather };
}
