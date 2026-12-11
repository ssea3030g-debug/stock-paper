// Islands as real terrain: a height field (beach → cliffs → hills) shared by the mesh, the walking code and the map,
// painted into a per-island pixel texture (wet sand, sand, grass, rock strata, dirt paths, flowers), dressed with palms,
// broadleaf trees, bushes, grass tufts, boulders, sea stacks, driftwood and things to gather; lighthouses get a brick tower
// with weathering, an iron gallery, a glazed lantern room with a lens, a verdigris dome, a keeper's cottage, a wall and a pier.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { PX, ramp, hex, h2, fbm, texOf, cobbles, glow } from './px.js';
import { worldUV, mat, house } from './kit.js';
import { beamCard } from './fx.js';
import { W, lmAt, nearLM, zoneI, zoneOfIsle, ZONE_NAME } from './world.js';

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
  const hs = (a, b, c) => h2(a + W.ox, b + W.oz, c); let I = null; const LM = lmAt(cx, cz), zn = zoneI(cz * CH + 40), ZP = zoneOfIsle(cz * CH + 40);
  if (LM || (!(cx === 0 && cz === 0) && !nearLM(cx, cz) && Math.abs(cx * CH) < W.xMax && cz * CH < W.zS && cz * CH > W.zN && hs(cx, cz, 11) < ZP.dens)) {
    const lh = LM ? !LM.goal : hs(cx, cz, 18) < (zn === 3 ? .06 : .15), R = LM ? LM.R : lh ? 12 + hs(cx, cz, 14) * 3 : ZP.reef ? 3 + hs(cx, cz, 14) * 5 : 6 + hs(cx, cz, 14) * 8, tr = hs(cx, cz, 15);
    const type = LM ? LM.type : lh ? 'rocky' : tr < ZP.mix[0] ? 'atoll' : tr < ZP.mix[1] ? 'meadow' : tr < ZP.mix[2] ? 'forest' : 'rocky', P = TYPE[type];
    const nm = NAME_A[Math.floor(hs(cx, cz, 34) * NAME_A.length)];
    I = { cx, cz, x: LM ? LM.x : cx * CH + 18 + hs(cx, cz, 12) * 44, z: LM ? LM.z : cz * CH + 18 + hs(cx, cz, 13) * 44, R, r: R, type, lh, H: P.H * (.8 + R / 20) * (lh ? .62 : 1), bw: P.bw, cs: P.cs,
      hx: (hs(cx, cz, 16) - .5) * R * .5, hz: (hs(cx, cz, 17) - .5) * R * .5, ph: [hs(cx, cz, 31) * 6.283, hs(cx, cz, 32) * 6.283, hs(cx, cz, 33) * 6.283],
      name: LM ? LM.name : lh ? nm + ' 등대섬' : nm + NAME_B[Math.floor(hs(cx, cz, 35) * NAME_B.length)] };
    if (LM) { if (LM.goal) I.goal = true; else I.big = LM.i + 1; I.part = LM.part; }
    if (!LM && !lh && hs(cx, cz, 60) < .16) { I.sunk = true; I.dz = -(I.H * 1.6 + .9); }   // a drowned islet: it only shows once a lighthouse has pushed the water back
    I.zone = zn; I.lift = 0;
    I.shore = R;
    { const eh = heightAt(I, I.hx, I.hz, true); if (eh > 1.1) { let bt = null;
        for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283 + hs(cx, cz, 37), e = R * prof(I, a) * 1.04, sx = Math.cos(a) * e, sz = Math.sin(a) * e, L = Math.hypot(sx - I.hx, sz - I.hz); if (!bt || L > bt.L) bt = { a, sx, sz, L }; }
        const side = hs(cx, cz, 38) > .5 ? 1 : -1, mx = (bt.sx + I.hx) / 2, mz = (bt.sz + I.hz) / 2, dx = I.hx - bt.sx, dz = I.hz - bt.sz, dl = Math.hypot(dx, dz) || 1;
        const pts = [[bt.sx, bt.sz], [mx - dz / dl * side * R * .22, mz + dx / dl * side * R * .22], [I.hx, I.hz]], cum = [0];
        for (let k = 1; k < pts.length; k++) cum.push(cum[k - 1] + Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]));
        I.trail = { pts, cum, L: cum[cum.length - 1], eh }; } }
    if (lh) { let best = null; for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283 + hs(cx, cz, 36), x = Math.cos(a) * R * .3, z = Math.sin(a) * R * .3, h = heightAt(I, x, z, true); if (!best || h > best.h) best = { x, z, h, a }; } I.lp = best; }
  }
  cache.set(k, I); return I;
}
// Coastline wobble (the sea shader uses the same formula for the surf)
export const prof = (I, a) => 1 + .12 * Math.sin(3 * a + I.ph[0]) + .08 * Math.sin(5 * a + I.ph[1]) + .05 * Math.sin(9 * a + I.ph[2]);
// Height above sea level at a point in island-local metres
export function heightAt(I, lx, lz, raw) {
  const a = Math.atan2(lz, lx), d = Math.hypot(lx, lz) / (I.R * prof(I, a)), n = fbm(lx * .11 + I.cx * 17.3, lz * .11 + I.cz * 9.1, 5, 3);
  let h;
  if (d >= 1) h = -(d - 1) * I.R * .3;
  else { const t = 1 - d, beach = Math.min(1, t / I.bw) * .5, rise = ss((t - I.bw * .7) / I.cs), pk = Math.exp(-((lx - I.hx) ** 2 + (lz - I.hz) ** 2) / (I.R * I.R * .16));
    const band = Math.min(1, rise * (1 - rise) * 4), rg = 1 - Math.abs(2 * fbm(lx * .16 + I.cz * 5.7, lz * .16 + I.cx * 3.3, 7, 3) - 1);
    h = beach + rise * I.H * (.4 + .6 * n + .55 * pk + .35 * (rg - .5));
    if (!raw) { h += (fbm(lx * 1.1 + 9, lz * 1.1, 13, 4) - .5) * 2.8 * band * Math.min(1, I.H / 2);       // craggy wall
      const tq = h * 1.7, fl = Math.floor(tq); h += ((fl + ss(tq - fl)) / 1.7 - h) * band * .8 * Math.min(1, I.H / 1.5); } }   // ledges
  h += (n - .5) * .16 * Math.max(0, Math.min(1, 1.25 - d));
  if (I.trail && !raw) { const tq = trailQ(I, lx, lz); if (tq.d < 3) { const T = I.trail, u = Math.max(0, Math.min(1, tq.s / T.L)), tg = .3 + (T.eh - .3) * u, wp = 1 - ss((tq.d - 1.0) / 1.5); h += (tg - h) * wp; } }
  if (I.lp && !raw) { const q = Math.hypot(lx - I.lp.x, lz - I.lp.z), w = 1 - ss((q - 5.2) / 2.2); h += (I.lp.h + .05 - h) * w;
    const ux = Math.cos(I.lp.a), uz = Math.sin(I.lp.a), s = (lx - I.lp.x) * ux + (lz - I.lp.z) * uz, pd = Math.abs(-(lx - I.lp.x) * uz + (lz - I.lp.z) * ux);
    const L = I.R * prof(I, I.lp.a) - Math.hypot(I.lp.x, I.lp.z);
    if (s > 0 && s < L + 2) { const tg = I.lp.h + .05 + (.35 - I.lp.h) * Math.max(0, Math.min(1, (s - 4.6) / Math.max(1, L - 4.6))), wp = (1 - ss((pd - 1.2) / 1.4)) * Math.min(1, s / 3); h += (tg - h) * wp; } }
  return Math.max(h + (I.dz || 0), -3.5 + (I.dz || 0));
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
  for (let y = -1; y <= T; y++) for (let x = -1; x <= T; x++) Hg[(y + 1) * (T + 2) + x + 1] = heightAt(I, -ext + (x + .5) * mpp, -ext + (y + .5) * mpp);
  const hg = (x, y) => Hg[(y + 1) * (T + 2) + x + 1], hc = (x, y) => hg(Math.max(-1, Math.min(T, x)), Math.max(-1, Math.min(T, y)));
  const SAND = ramp(['#7a5a5a', '#9e7868', '#c09a7c', '#dcb894', '#f0d4a8'], .3), WET = ramp(['#4a3a52', '#5e4a5e', '#74606a'], .3);
  const GRASS = ramp(['#1e3a34', '#28503c', '#346a44', '#46844c', '#62a052', '#8cba62'], .3), ROCK = ramp(['#2c2828', '#3e3836', '#524a44', '#686054', '#7e7666', '#9a917e'], .3);
  const DIRT = ramp(['#4a3430', '#64483a', '#7e5e46', '#987654'], .3), UNDER = ramp(['#2a2650', '#34306a', '#3e3a7a'], .3);
  const sandTop = I.type === 'atoll' ? 1.2 : .48;
  // a dirt path from the lighthouse down to the shore
  let path = null; if (I.lp) { const a = Math.atan2(I.lp.z, I.lp.x), e = I.R * prof(I, a) * 1.0; path = [I.lp.x, I.lp.z, Math.cos(a) * e, Math.sin(a) * e]; I.pier = { a, e }; }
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
export function setLit(lh, on) { if (!lh) return; lh.on = on; if (lh.gl) lh.gl.visible = on; lh.bm.visible = on; lh.lens.material.color.set(on ? '#fff4d0' : '#2a2a30'); }
export function buildIsle(I) {
  const MM = mats(), g = new THREE.Group(), B = new Batch(), R = k => h2(I.cx * 7 + k, I.cz * 13 - k, 41), H = (x, z) => heightAt(I, x, z);
  const ext = I.R * 1.55, N = Math.max(60, Math.min(300, Math.round(ext * 2 / .14)));
  // terrain
  const geo = new THREE.PlaneGeometry(ext * 2, ext * 2, N, N).rotateX(-Math.PI / 2), p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, H(p.getX(i), p.getZ(i)));
  geo.computeVertexNormals();
  const gt = paint(I, ext), ground = new THREE.Mesh(geo, detail(new THREE.MeshStandardMaterial({ map: gt, emissiveMap: gt, emissive: new THREE.Color('#ffffff'), emissiveIntensity: .22, roughness: 1 }), 'ground')); groundMats.add(ground.material); window.__atmosAdopt?.(ground.material); ground.receiveShadow = true; ground.castShadow = true; g.add(ground);
  const solids = [], gather = [];
  // spot finder: tries random points matching a height / slope band
  const spot = (k, hMin, hMax, sMax, rMax = 1.05) => { for (let tries = 0; tries < 14; tries++) { const a = R(k * 7 + tries) * 6.283, d = Math.sqrt(R(k * 7 + tries + 900)) * I.R * rMax, x = Math.cos(a) * d, z = Math.sin(a) * d, h = H(x, z);
      const s = Math.hypot(H(x + .4, z) - H(x - .4, z), H(x, z + .4) - H(x, z - .4)) / .8; if (h >= hMin && h <= hMax && s <= sMax && !(I.lp && Math.hypot(x - I.lp.x, z - I.lp.z) < 6) && !(I.trail && trailQ(I, x, z).d < 1.6)) return { x, z, h }; } return null; };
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
    if (h < (T === 'atoll' ? .7 : .5) || h > 9 || Math.hypot(H(x + .4, z) - H(x - .4, z), H(x, z + .4) - H(x, z - .4)) > .55) continue; const sc = .7 + R(2800 + i) * .8; m4.compose(new THREE.Vector3(x, h - .03, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), R(3800 + i) * 3), new THREE.Vector3(sc, sc, sc)); tufts.setMatrixAt(ti++, m4); }
  tufts.count = ti; g.add(tufts);
  // cliff outcrops: rough rocks half-buried in steep slopes so the walls aren't smooth sheets
  { let n = 0; for (let i = 0; i < 900 && n < 0; i++) { const a = R(5000 + i) * 6.283, d = Math.sqrt(R(5900 + i)) * I.R * 1.02, x = Math.cos(a) * d, z = Math.sin(a) * d, h = H(x, z);
      if (h < .25) continue; const sl = Math.hypot(H(x + .4, z) - H(x - .4, z), H(x, z + .4) - H(x, z - .4)) / .8; if (sl < .9) continue; if (I.lp && Math.hypot(x - I.lp.x, z - I.lp.z) < 6) continue;
      const sc = .4 + R(6800 + i) * .5; B.add(blob('rock', i % 6, { sy: .7 + R(6900 + i) * .35, sx: 1.25 }), MM.rockV, x, h - sc * .15, z, R(7000 + i) * 6, sc); n++; } }
  // flowers, pebbles on the beach, rocks in the surf (instanced)
  { const fg = new THREE.PlaneGeometry(.32, .32).translate(0, .16, 0), fx = mergeGeometries([fg, fg.clone().rotateY(Math.PI / 2)]), nf = T === 'atoll' ? 20 : T === 'rocky' ? 30 : 90;
    const fl = new THREE.InstancedMesh(fx, MM.flower, nf); let fi = 0; for (let i = 0; i < nf * 3 && fi < nf; i++) { const a = R(7300 + i) * 6.283, d = Math.sqrt(R(7400 + i)) * I.R * .9, x = Math.cos(a) * d, z = Math.sin(a) * d, h = H(x, z);
      if (h < .6 || h > 9) continue; const sc = .7 + R(7500 + i) * .6; m4.compose(new THREE.Vector3(x, h - .02, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), R(7600 + i) * 3), new THREE.Vector3(sc, sc, sc)); fl.setMatrixAt(fi++, m4); }
    fl.count = fi; g.add(fl);
    const pg = new THREE.DodecahedronGeometry(.09, 0), np = 70, pb = new THREE.InstancedMesh(pg, MM.pebble, np); let pi = 0;
    for (let i = 0; i < np * 4 && pi < np; i++) { const a = R(7700 + i) * 6.283, d = I.R * prof(I, a) * (.78 + R(7800 + i) * .26), x = Math.cos(a) * d, z = Math.sin(a) * d, h = H(x, z); if (h < .02 || h > .7) continue;
      const sc = .6 + R(7900 + i) * 1.4; m4.compose(new THREE.Vector3(x, h + .02, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(R(8000 + i), R(8100 + i) * 6, 0)), new THREE.Vector3(sc, sc * .6, sc)); pb.setMatrixAt(pi++, m4); }
    pb.count = pi; g.add(pb);
    for (let i = 0; i < (T === 'atoll' ? 4 : 12); i++) { const a = R(8200 + i) * 6.283, d = I.R * prof(I, a) * (1.04 + R(8300 + i) * .14), x = Math.cos(a) * d, z = Math.sin(a) * d, sc = .3 + R(8400 + i) * .6;
      B.add(blob('rock', i % 6, { sy: .7 }), MM.rockV, x, -.1, z, R(8500 + i) * 6, sc * .8); } }
  // boulders, sea stacks, driftwood, loose stones and branches
  const nbo = T === 'rocky' ? cnt(8, 14) : cnt(3, 7);
  for (let i = 0; i < nbo; i++) { const s = spot(900 + i, -.4, 9, 9, 1.15); if (!s) continue; const sc = .35 + R(920 + i) * (T === 'rocky' ? .9 : .5);
    B.add(blob('rock', (i + 2) % 6, { sy: .72 }), MM.rockV, s.x, s.h + sc * .1, s.z, R(930 + i) * 6, sc * .85); if (sc > .5) solids.push({ x: s.x, z: s.z, r: sc * .9 }); }
  const keepClear = [I.trail && Math.atan2(I.trail.pts[0][1], I.trail.pts[0][0]), I.pier && I.pier.a].filter(v => v !== undefined && v !== false), angOff = (x, y) => Math.abs(Math.atan2(Math.sin(x - y), Math.cos(x - y)));
  if (T === 'rocky') for (let i = 0; i < cnt(1, 3); i++) { let a = R(950 + i) * 6.283; for (const c of keepClear) if (angOff(a, c) < .6) a = c + (a > c ? .9 : -.9); const d = I.R * prof(I, a) * (1.12 + R(960 + i) * .2), hh = 2 + R(970 + i) * 3.5, st = new THREE.CylinderGeometry(.5 + R(980 + i) * .4, .9 + R(990 + i) * .5, hh + 2, 8, 3);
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
    for (let k = 0; k < 28; k++) { const a = k / 28 * 6.283; if (Math.abs(Math.atan2(Math.sin(a - I.lp.a), Math.cos(a - I.lp.a))) < .32) continue; const wx = lx + Math.cos(a) * 5.4, wz = lz + Math.sin(a) * 5.4;
      B.add(new THREE.BoxGeometry(1.25, .5, .32), MM.stone, wx, H(wx, wz) + .2, wz, -a + Math.PI / 2); }
    if (I.pier) { const { a, e } = I.pier, e1 = e + 3.2; for (let d = e - .6; d < e1; d += .42) B.add(new THREE.BoxGeometry(.36, .08, 1.4), MM.wood, Math.cos(a) * d, Math.max(.5, H(Math.cos(a) * d, Math.sin(a) * d) + .08), Math.sin(a) * d, -a);
      for (let d = e + .3; d < e1; d += 1.5) for (const sgn of [-1, 1]) B.add(new THREE.CylinderGeometry(.07, .07, 1.6, 5), MM.wood, Math.cos(a) * d - Math.sin(a) * .62 * sgn, -.25, Math.sin(a) * d + Math.cos(a) * .62 * sgn); }
    const p = new THREE.Vector3(I.x + lx, gy + 1.72, I.z + lz);
    const gl = glow('#fff2c4', 4.5, 1.2); gl.position.set(lx, gy + 1.72, lz); gl.material.depthTest = false; gl.renderOrder = 5; g.add(gl);
    if (I.big) lens.material = lens.material.clone();
    lh = { p, bm: I.big ? beamCard(130, 1.1, 18, '#ffe6a8', { k: .6, fall: 1.1 }) : beamCard(75, .9, 13, '#fff0c8', { k: .45, fall: 1.2 }), ph: h2(I.cx, I.cz, 19) * 6, vane, lens, gl, big: !!I.big, on: true, p0y: p.y };
  }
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
