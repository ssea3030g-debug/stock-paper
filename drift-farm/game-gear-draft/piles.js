// The seven big lighthouses do not stand on natural islands: each "island" is a pile of wrecked machinery that fits its lighthouse
// (gears, a radar dish, seed silos, a cross of hospital blocks, a copper coil, a ship's wheel, cryo pods). An island is a list of
// pieces; every walkable piece has a top surface, so walking uses pileTop() and the meshes come from buildPile(). Small stair
// pieces rise 0.45 m at a time, so the climb to each lighthouse is a real walk.
import * as THREE from 'three';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

// ———————————————————————————— shapes ————————————————————————————
export function gearR(g, th) {                // gear outline radius at world angle th: trapezoid teeth on a rim
  const u = (th - g.ph) * g.N / TAU + .5, f = u - Math.floor(u), t = clamp((.27 - Math.abs(f - .5)) / .08, 0, 1);
  return g.ro - g.dp + g.dp * t * t * (3 - 2 * t);
}
function inHole(g, r, th) {                   // between the spokes (lightening holes)
  if (!g.holes || r < g.ro * .34 || r > g.ro * .66) return false;
  const sp = TAU / g.holes, da = th - g.ph2 - Math.round((th - g.ph2) / sp) * sp; return Math.abs(Math.sin(da)) * r > g.ro * .1 && Math.cos(da) > 0;
}
const spiralR = (p, f) => p.r0 + (p.r1 - p.r0) * f / p.Th;
// height of one piece's walkable top at a local point, or null when the point is off it
function topOf(p, lx, lz) {
  const dx = lx - p.x, dz = lz - p.z;
  switch (p.t) {
    case 'gear': { const r = Math.hypot(dx, dz); if (r > p.ro + .15) return null; const th = Math.atan2(dz, dx); return r <= gearR(p, th) + .12 && !inHole(p, r, th) ? p.top : null; }
    case 'disc': return dx * dx + dz * dz <= p.r * p.r ? p.top : null;
    case 'ring': { const r = Math.hypot(dx, dz); return r >= p.ri && r <= p.ro ? p.top : null; }
    case 'box': { const c = Math.cos(p.ang), s = Math.sin(p.ang), u = dx * c + dz * s, v = -dx * s + dz * c; if (Math.abs(u) > p.w / 2 || Math.abs(v) > p.d / 2) return null;
      return p.top1 == null ? p.top : p.top + (p.top1 - p.top) * (u / p.w + .5); }
    case 'bowl': { const r = Math.hypot(dx, dz); if (r > p.ro + .35) return null; return r > p.ro ? p.top : p.h0 + (p.top - p.h0) * (r / p.ro) ** 2; }
    case 'capsule': { const c = Math.cos(p.ang), s = Math.sin(p.ang), u = dx * c + dz * s, v = -dx * s + dz * c, e = Math.abs(u) - p.len / 2, d = e > 0 ? Math.hypot(e, v) : Math.abs(v);
      return d < p.rc ? p.yc + Math.sqrt(p.rc * p.rc - d * d) : null; }
    case 'spiral': { const r = Math.hypot(dx, dz), th = Math.atan2(dz, dx); let best = null;
      let f = ((th - p.a0) % TAU + TAU) % TAU; for (; f <= p.Th; f += TAU) if (Math.abs(r - spiralR(p, f)) <= p.w / 2) { const h = p.h0 + (p.h1 - p.h0) * f / p.Th; if (best == null || h > best) best = h; }
      return best; }
  }
  return null;
}
// highest walkable surface at a local point (−99 = none) and the piece it belongs to
export function pileAt(P, lx, lz) {
  let h = -99, pc = null;
  for (const p of P.list) { if (p.walk === false) continue; const t = topOf(p, lx, lz); if (t != null && t > h) { h = t; pc = p; } }
  return { h, p: pc };
}
export const pileTop = (P, lx, lz) => pileAt(P, lx, lz).h;

// ———————————————————————————— stairs ————————————————————————————
// small pieces wound along an arc (around a centre) or a straight line, each 0.45 m higher than the last
function arcSteps(L, cx, cz, r0, r1, a0, da, h0, h1, o = {}) {
  const n = Math.max(1, Math.round((h1 - h0) / .45));
  for (let i = 0; i < n; i++) { const u = n > 1 ? i / (n - 1) : 1, rr = r0 + (r1 - r0) * u, a = a0 + da * i, x = cx + Math.cos(a) * rr, z = cz + Math.sin(a) * rr, top = h0 + (h1 - h0) * (i + 1) / n;
    L.push(stepPiece(o, x, z, a + Math.PI / 2, top, i)); }
}
function lineSteps(L, x0, z0, x1, z1, h0, h1, o = {}) {
  const n = Math.max(1, Math.round((h1 - h0) / .45)), a = Math.atan2(z1 - z0, x1 - x0);
  for (let i = 0; i < n; i++) { const u = n > 1 ? i / (n - 1) : 1; L.push(stepPiece(o, x0 + (x1 - x0) * u, z0 + (z1 - z0) * u, a, h0 + (h1 - h0) * (i + 1) / n, i)); }
}
function stepPiece(o, x, z, ang, top, i) {
  const k = o.kind || 'disc', base = { mat: o.mat || 'iron', step: true, base: o.base ?? -2, post: o.post !== false };
  if (k === 'gear') return { ...base, t: 'gear', x, z, ro: o.r || 1.45, dp: .28, N: 12, ph: i * .7, top, bot: top - .4 };
  if (k === 'box') return { ...base, t: 'box', x, z, w: o.w || 1.5, d: o.d || 1.7, ang: o.radial ? ang - Math.PI / 2 : ang, top, bot: top - (o.th || .4) };
  return { ...base, t: 'disc', x, z, r: o.r || 1.1, top, bot: top - (o.th || .35) };
}

// ———————————————————————————— the seven piles ————————————————————————————
export function makePile(i) {
  const L = [], deco = [], P = { list: L, deco, solids: [] };
  if (i === 0) {          // 신호의 등대: a giant radar dish lying face up, its feed tower holding the lighthouse; a fallen lattice mast is the gangway
    L.push({ t: 'bowl', x: 0, z: 0, ro: 16, h0: .7, top: 3.3, bot: -3, mat: 'paint' });
    L.push({ t: 'disc', x: 0, z: 0, r: 4.6, top: 10.4, bot: 9.6, mat: 'paint' });                 // feed-horn deck
    deco.push({ k: 'column', x: 0, z: 0, r: 1.1, y0: .6, y1: 9.6, mat: 'iron' });
    for (let k = 0; k < 3; k++) { const a = k * TAU / 3 + .5; deco.push({ k: 'strut', a: [Math.cos(a) * 15.6, 3.2, Math.sin(a) * 15.6], b: [Math.cos(a) * 3.6, 9.7, Math.sin(a) * 3.6], r: .35, mat: 'paint' }); P.solids.push({ x: Math.cos(a) * 14.8, z: Math.sin(a) * 14.8, r: .8 }); }
    arcSteps(L, 0, 0, 9.6, 5.5, 3.4, .21, 1.6, 9.95, { kind: 'disc', r: 1.1, mat: 'paint', base: .6 });
    L.push({ t: 'box', x: 21.5, z: 4.4, w: 12, d: 2.6, ang: Math.atan2(4.4, 21.5) + Math.PI, top: 3.3, top1: .7, bot: 2.9, thin: true, mat: 'iron2', truss: true });   // the fallen mast, a ramp from the sea
    L.push({ t: 'box', x: -20.5, z: -5, w: 10.5, d: 8, ang: Math.atan2(-5, -20.5), top: 3.3, bot: 2.5, mat: 'iron', legs: true });           // equipment deck off the rim
    L.push({ t: 'disc', x: 0, z: 0, r: 7.6, top: 1.25, bot: 1.2, mat: 'water', walk: false });                                               // rainwater pooled in the dish
    deco.push({ k: 'dish', x: -12, z: 25, ro: 10, tilt: 1.1, yaw: .4, y: 1, mat: 'paint' });                                                  // a second dish, toppled into the sea
    for (const a of [1.6, 3.9, 5.6]) deco.push({ k: 'mast', x: Math.cos(a) * 16.3, z: Math.sin(a) * 16.3, y: 3.2, h: 9 + (a % 2) * 3, mat: 'paint' });
    P.top = L[1]; P.part = { x: -20.5, z: -5, ang: Math.atan2(-5, -20.5) + Math.PI / 2 };
  } else if (i === 1) {   // 씨앗의 등대: concrete seed silos on a foundation pad, gardens gone wild on their roofs
    L.push({ t: 'disc', x: 0, z: 0, r: 22, top: 1.4, bot: -3, mat: 'concrete', green: true });
    const S3 = { t: 'disc', x: -7.5, z: -3, r: 5, top: 4.6, bot: 1.4, mat: 'concrete', green: true, silo: true }, S2 = { t: 'disc', x: 2.5, z: -8.5, r: 5, top: 7.4, bot: 1.4, mat: 'concrete', green: true, silo: true };
    const S1 = { t: 'disc', x: 4.5, z: 3, r: 5.8, top: 10.4, bot: 1.4, mat: 'concrete', silo: true }, S4 = { t: 'disc', x: -6, z: 9, r: 3.6, top: 6.2, bot: 1.4, mat: 'concrete', green: true, silo: true };
    L.push(S3, S2, S1, S4);
    arcSteps(L, S3.x, S3.z, S3.r + .6, S3.r + .6, 2.0, .26, 1.4, 4.6, { kind: 'box', w: 1.6, d: 1.5, radial: true, mat: 'concrete', base: 1.4 });
    arcSteps(L, S2.x, S2.z, S2.r + .6, S2.r + .6, 3.0, -.27, 4.6, 7.4, { kind: 'box', w: 1.6, d: 1.5, radial: true, mat: 'concrete', base: 1.4 });
    arcSteps(L, S1.x, S1.z, S1.r + .6, S1.r + .6, 4.5, .23, 7.4, 10.4, { kind: 'box', w: 1.6, d: 1.5, radial: true, mat: 'concrete', base: 1.4 });
    deco.push({ k: 'dome', x: 10, z: 11, r: 5, y: 1.4, mat: 'glass' }); P.solids.push({ x: 10, z: 11, r: 5 });
    deco.push({ k: 'fallen', x: -21, z: 24, r: 4, len: 16, ang: .5, tilt: .18, y: -.6, mat: 'concrete' });
    P.top = S1; P.part = { x: 10, z: -13, ang: Math.atan2(-13, 10) + Math.PI / 2 };
  } else if (i === 2) {   // 약손의 등대: a cross of white hospital blocks stepping down to the sea, a red cross from the air
    L.push({ t: 'box', x: 0, z: 0, w: 10, d: 10, ang: 0, top: 10.4, bot: -3, mat: 'paint', med: true });
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2, c = Math.cos(a), s = Math.sin(a);
      L.push({ t: 'box', x: c * 8, z: s * 8, w: 6, d: 8, ang: a, top: 7.4, bot: -3, mat: 'paint', med: true });
      L.push({ t: 'box', x: c * 14, z: s * 14, w: 6, d: 8, ang: a, top: 4.4, bot: -3, mat: 'paint', med: true });
      L.push({ t: 'box', x: c * 19.5, z: s * 19.5, w: 5, d: 8, ang: a, top: 1.4, bot: -3, mat: 'paint', med: true }); }
    // the stair climbs the east arm, one flight per tier
    lineSteps(L, 21.6, 0, 17.4, 0, 1.4, 4.4, { kind: 'box', w: .8, d: 3, mat: 'paint', post: false });
    lineSteps(L, 16.4, 0, 11.4, 0, 4.4, 7.4, { kind: 'box', w: .8, d: 3, mat: 'paint', post: false });
    lineSteps(L, 10.4, 0, 5.4, 0, 7.4, 10.4, { kind: 'box', w: .8, d: 3, mat: 'paint', post: false });
    deco.push({ k: 'block', x: -12, z: -22, w: 9, h: 6, d: 7, ang: .5, tilt: .35, y: 0, mat: 'paint' }); P.solids.push({ x: -12, z: -22, r: 5 });
    P.top = L[0]; P.part = { x: 0, z: 14, ang: Math.PI / 2 };
  } else if (i === 3) {   // 톱니의 등대: flat iron gears stacked off-centre like a collapsed gear train
    const g = (o) => ({ t: 'gear', mat: 'iron', big: true, ...o });
    L.push(g({ x: -2, z: -1, ro: 17, dp: 1.0, N: 44, ph: .05, top: 1.6, bot: -3.2 }), g({ x: -25.4, z: -9.7, ro: 9, dp: .9, N: 24, ph: .3, top: 1.2, bot: -3.2, holes: 5, ph2: .4, mat: 'iron2' }),
      g({ x: 18.6, z: 6.6, ro: 6, dp: .7, N: 16, ph: .1, top: 1.2, bot: -3.2, mat: 'iron2' }), g({ x: 0, z: 0, ro: 13, dp: .9, N: 34, ph: .1, top: 4.4, bot: 2.8, shaft: 1.6 }),
      g({ x: 4, z: 3, ro: 8.6, dp: .75, N: 24, ph: .2, top: 7.4, bot: 5.9, shaft: 4.4 }), g({ x: 5.6, z: 4.6, ro: 6.2, dp: .65, N: 18, ph: 0, top: 10.6, bot: 9.1, shaft: 7.4 }));
    arcSteps(L, 0, 0, 15.0, 13.6, .55, .11, 1.6, 3.95, { kind: 'gear', mat: 'iron2', base: 1.6 });
    arcSteps(L, 4, 3, 10.4, 9.0, 2.55, .15, 4.4, 6.95, { kind: 'gear', mat: 'iron2', base: 4.4 });
    arcSteps(L, 5.6, 4.6, 7.7, 6.6, 3.55, .2, 7.4, 10.15, { kind: 'gear', mat: 'iron2', base: 7.4 });
    deco.push({ k: 'vgear', x: -9, z: 24, ro: 13.5, dp: 1.2, N: 32, ph: 0, holes: 6, ph2: .25, yc: .6, th: 2.2, ang: Math.atan2(24, -9) + Math.PI / 2, mat: 'iron2' });
    P.top = L[5]; P.part = { x: -1.5, z: -8, ang: Math.atan2(-8, -1.5) + Math.PI / 2 };
  } else if (i === 4) {   // 번개의 등대: a copper coil wound up from the sea to the core, on glazed insulators; a toroid crowns the tower
    L.push({ t: 'spiral', x: 0, z: 0, r0: 20, r1: 6.9, Th: TAU * 1.5, a0: .3, w: 3.2, h0: 1.0, h1: 9.95, th: .9, mat: 'copper' });
    L.push({ t: 'disc', x: 0, z: 0, r: 5.6, top: 10.4, bot: 9.4, mat: 'copper' });
    deco.push({ k: 'insul', x: 0, z: 0, r: 2.6, y0: -2, y1: 9.4 });
    L.push({ t: 'disc', x: 20.5 * Math.cos(-.55), z: 20.5 * Math.sin(-.55), r: 6.5, top: 1.0, bot: -3, mat: 'iron' });    // the power station's landing pad
    deco.push({ k: 'torus', x: 0, z: 0, y: 23.5, R: 4.2, r: .9, mat: 'copper' });
    deco.push({ k: 'torus', x: -13, z: 24, y: 2, R: 7, r: 1.6, mat: 'copper', stand: Math.atan2(24, -13) });
    P.top = L[1]; P.part = { x: 20.5 * Math.cos(-.55), z: 20.5 * Math.sin(-.55), ang: -.55 + Math.PI / 2 };
  } else if (i === 5) {   // 키잡이의 등대: a ship's wheel the size of an island lying on the black water; spokes are the roads, handles the piers
    L.push({ t: 'ring', x: 0, z: 0, ri: 12, ro: 18, top: 2.2, bot: -2.5, mat: 'wood' });
    for (let k = 0; k < 8; k++) { const a = k * TAU / 8 + .2, c = Math.cos(a), s = Math.sin(a);
      L.push({ t: 'box', x: c * 9.5, z: s * 9.5, w: 6, d: 2.6, ang: a, top: 4.2, top1: 2.2, bot: -1, mat: 'wood', spoke: true });
      L.push({ t: 'box', x: c * 21.2, z: s * 21.2, w: 6.6, d: 2.0, ang: a, top: 2.0, top1: .8, bot: -1.5, mat: 'wood', handle: true }); }
    L.push({ t: 'disc', x: 0, z: 0, r: 7.2, top: 4.6, bot: -2, mat: 'brass' });
    const hub = { t: 'disc', x: 0, z: 0, r: 4.6, top: 10.4, bot: 4.6, mat: 'wood' }; L.push(hub);
    arcSteps(L, 0, 0, 5.6, 5.6, 2.4, .22, 4.6, 10.4, { kind: 'box', w: 1.4, d: 1.3, radial: true, mat: 'brass', base: 4.6 });
    deco.push({ k: 'rudder', x: -10, z: 26, h: 16, w: 6, ang: .3, tilt: .2, mat: 'wood' }); P.solids.push({ x: -10, z: 26, r: 3.5 });
    P.top = hub; P.part = { x: 15 * Math.cos(.2 + TAU / 16 * 7), z: 15 * Math.sin(.2 + TAU / 16 * 7), ang: .2 + TAU / 16 * 7 + Math.PI / 2 };
  } else if (i === 6) {   // 잠든 이의 등대: cryo pods stacked like logs, frost on their backs, a control deck on top
    for (const z of [-5.2, 0, 5.2]) L.push({ t: 'capsule', x: 0, z, ang: 0, len: 22, rc: 2.6, yc: .3, mat: 'hull', pod: true });
    for (const z of [-2.6, 2.6]) L.push({ t: 'capsule', x: 0, z, ang: 0, len: 20, rc: 2.6, yc: 4.8, mat: 'hull', pod: true });
    L.push({ t: 'box', x: 0, z: 0, w: 12, d: 8, ang: 0, top: 10.4, bot: 6.6, mat: 'hull' });
    lineSteps(L, 23.5, 0, 13.6, 0, 1.0, 7.4, { kind: 'box', w: 1.0, d: 2.4, mat: 'iron', base: -2 });
    lineSteps(L, 11.6, 0, 6.6, 0, 7.4, 10.4, { kind: 'box', w: .8, d: 2.4, mat: 'iron', post: false });
    L.push({ t: 'box', x: 0, z: -15, w: 18, d: 8, ang: 0, top: 1.2, bot: -3, mat: 'iron' });
    deco.push({ k: 'pod', x: -14, z: 22, rc: 3, len: 14, ang: .7, tilt: .9, y: 1.5, mat: 'hull' }); P.solids.push({ x: -14, z: 22, r: 4 });
    P.top = L[5]; P.part = { x: 0, z: -15, ang: 0 };
  }
  P.top = P.top || L[0];
  return P;
}

// ———————————————————————————— materials ————————————————————————————
// one weathering shader for every pile: a clean colour, a stain colour that grows in streaks down the sides and toward the waterline,
// a bloom (verdigris / moss / frost), pitting, moss on the flats, a salt crust at the tide line, and the island's pixel-dot look.
const NOISE = `
float h31(vec3 p){ p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float vn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(mix(h31(i), h31(i + vec3(1,0,0)), f.x), mix(h31(i + vec3(0,1,0)), h31(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h31(i + vec3(0,0,1)), h31(i + vec3(1,0,1)), f.x), mix(h31(i + vec3(0,1,1)), h31(i + vec3(1,1,1)), f.x), f.y), f.z); }
float fb(vec3 p){ float a = 0., w = .5; for (int i = 0; i < 4; i++) { a += w * vn(p); p = p * 2.03 + 17.1; w *= .5; } return a; }`;
const v3 = a => `vec3(${a.map(x => x.toFixed(3)).join(',')})`;
const KIND = {
  iron:     { c0: [.17, .17, .18], c1: [.5, .24, .1], c2: [.27, .45, .38], m: [.8, .2], r: [.42, .95], cov: .42, bloom: .64 },
  iron2:    { c0: [.2, .19, .19], c1: [.46, .2, .08], c2: [.27, .45, .38], m: [.8, .2], r: [.42, .95], cov: .36, bloom: .7, seed: 5 },
  paint:    { c0: [.8, .8, .77], c1: [.46, .25, .12], c2: [.42, .41, .37], m: [.25, .2], r: [.5, .9], cov: .6, bloom: .58, streak: .7 },
  concrete: { c0: [.56, .55, .51], c1: [.3, .3, .27], c2: [.24, .34, .14], m: [0, 0], r: [.95, 1], cov: .5, bloom: .5, streak: .6, moss: 1.4 },
  copper:   { c0: [.66, .34, .17], c1: [.22, .13, .08], c2: [.3, .62, .52], m: [.9, .3], r: [.3, .7], cov: .58, bloom: .52 },
  wood:     { c0: [.34, .2, .1], c1: [.16, .1, .05], c2: [.46, .43, .38], m: [0, 0], r: [.75, .95], cov: .5, bloom: .62, grain: 1 },
  brass:    { c0: [.72, .55, .24], c1: [.3, .23, .1], c2: [.3, .55, .45], m: [.9, .4], r: [.28, .7], cov: .6, bloom: .6 },
  hull:     { c0: [.72, .75, .78], c1: [.38, .4, .42], c2: [.9, .94, 1], m: [.7, .3], r: [.35, .8], cov: .62, bloom: .45, frost: 1 },
  red:      { c0: [.62, .12, .1], c1: [.3, .1, .07], c2: [.4, .38, .34], m: [.2, .1], r: [.55, .9], cov: .62, bloom: .7 },
};
const MATS = {};
export function pileMat(name) {
  if (MATS[name]) return MATS[name];
  let m;
  if (name === 'glass') m = new THREE.MeshStandardMaterial({ color: '#9fc4c0', roughness: .15, metalness: .1, transparent: true, opacity: .45, side: THREE.DoubleSide });
  else if (name === 'water') m = new THREE.MeshStandardMaterial({ color: '#3d5f62', roughness: .08, metalness: .3 });
  else if (name === 'ceramic') m = new THREE.MeshStandardMaterial({ color: '#d8d0bc', roughness: .25 });
  else if (name === 'axle') m = new THREE.MeshStandardMaterial({ color: '#3a3330', roughness: .5, metalness: .8 });
  else if (name.startsWith('glow')) { const c = name.split(':')[1] || '#8fe6ff'; m = new THREE.MeshStandardMaterial({ color: c, emissive: new THREE.Color(c), emissiveIntensity: 1.2, roughness: .3 }); }
  else { const K = KIND[name]; m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .7, metalness: .5 });
    m.onBeforeCompile = sh => {
      sh.vertexShader = 'varying vec3 vWP; varying vec3 vWN;\n' + sh.vertexShader.replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n vWP = (modelMatrix * vec4(transformed, 1.)).xyz; vWN = normalize(mat3(modelMatrix) * objectNormal);');
      sh.fragmentShader = 'varying vec3 vWP; varying vec3 vWN;\n' + NOISE + '\n' + sh.fragmentShader
        .replace('#include <color_fragment>', `#include <color_fragment>
  vec3 wn = normalize(vWN); const float DOT = 18.; vec3 P = (floor(vWP * DOT) + .5) / DOT; float sd = ${(K.seed || 0).toFixed(1)};
  float side = 1. - smoothstep(.5, .9, abs(wn.y));
  float streak = fb(vec3(P.x * 1.6 + P.z * .3, P.y * .18, P.z * 1.6 - P.x * .2));
  float rs = smoothstep(${K.cov.toFixed(2)}, ${(K.cov + .2).toFixed(2)}, fb(P * .32 + sd) * .8 + streak * side * ${(K.streak || .45).toFixed(2)} + (1. - smoothstep(-.5, 2.5, vWP.y)) * .25);
  vec3 c0 = ${v3(K.c0)} * (.88 + .24 * fb(P * 2.1));
  ${K.grain ? 'c0 *= .8 + .4 * vn(vec3(P.x * 1.2 + P.z * 1.2, P.y * 9., P.z * .4 - P.x * .4) * 2.);   // grain' : ''}
  vec3 c1 = ${v3(K.c1)} * (.8 + .35 * fb(P * 5.)) * (.85 + .3 * fb(P * 1.4 + 7.));
  vec3 c = mix(c0, c1, rs);
  ${K.frost ? `c = mix(c, ${v3(K.c2)}, smoothstep(.35, .8, wn.y) * smoothstep(.35, .6, fb(P * 1.3 + 2.)) * .85);   // frost on the backs`
            : `c = mix(c, ${v3(K.c2)}, smoothstep(${K.bloom.toFixed(2)}, ${(K.bloom + .14).toFixed(2)}, fb(P * .45 + 11. + sd)) * .65);   // bloom`}
  c *= 1. - step(.84, h31(floor(P * 6.))) * .2;                                                                       // pitting
  c = mix(c, vec3(.16, .23, .1), smoothstep(.75, .95, wn.y) * smoothstep(.5, .72, fb(P * .7 + 3.)) * ${(.8 * (K.moss || 1)).toFixed(2)} * (1. - ${K.frost ? '1.' : '0.'}));
  c = mix(c, vec3(.82, .8, .74), side * smoothstep(.2, .0, abs(vWP.y - .35 - .4 * fb(P * .6))) * .45);                 // salt crust at the tide line
  c *= mix(.42, 1., smoothstep(-1.5, .6, vWP.y));                                                                     // wet and dark below the water
  diffuseColor.rgb = c; float RS = rs;`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n roughnessFactor = mix(${K.r[0].toFixed(2)}, ${K.r[1].toFixed(2)}, RS);`)
        .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\n metalnessFactor = mix(${K.m[0].toFixed(2)}, ${K.m[1].toFixed(2)}, RS);`)
        .replace('#include <opaque_fragment>', '#include <opaque_fragment>\n { vec3 q = sqrt(max(gl_FragColor.rgb, 0.)); q = floor(q * 14. + h31(P * 9.17)) / 14.; gl_FragColor.rgb = q * q; }');
    };
    m.customProgramCacheKey = () => 'pile-' + name; }
  return (MATS[name] = m);
}

// ———————————————————————————— geometry ————————————————————————————
export function gearGeo(g, depth) {
  const sh = new THREE.Shape(), n = g.N * 14;
  for (let i = 0; i < n; i++) { const th = i / n * TAU, r = gearR(g, th); i ? sh.lineTo(r * Math.cos(th), -r * Math.sin(th)) : sh.moveTo(r * Math.cos(th), -r * Math.sin(th)); }
  if (g.holes) { const sp = TAU / g.holes, ri = g.ro * .34, rO = g.ro * .66, w = g.ro * .1;
    for (let k = 0; k < g.holes; k++) { const c = g.ph2 + (k + .5) * sp, hp = new THREE.Path(), pts = [];
      for (let j = 0; j <= 16; j++) { const d = sp / 2 - Math.asin(w / rO); pts.push([rO, c - d + 2 * d * j / 16]); }
      for (let j = 16; j >= 0; j--) { const r = ri + .01, d = Math.max(.02, sp / 2 - Math.asin(Math.min(.99, w / r))); pts.push([r, c - d + 2 * d * j / 16]); }
      pts.forEach(([r, th], j) => { const x = r * Math.cos(th), y = -r * Math.sin(th); j ? hp.lineTo(x, y) : hp.moveTo(x, y); }); sh.holes.push(hp); } }
  const geo = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: true, bevelThickness: .14, bevelSize: .12, bevelSegments: 2, curveSegments: 1 });
  geo.rotateX(-Math.PI / 2); return geo;   // the outline lies flat, extruded upward: shape (x, y) → world (x, −z)
}
function spiralGeo(p) {   // a flat-topped band wound along the spiral: top, bottom, inner and outer faces
  const pos = [], n = Math.ceil(p.Th / .04), quad = (a, b, c, d) => pos.push(...a, ...b, ...c, ...a, ...c, ...d);
  const at = (f, dr, dy) => { const r = spiralR(p, f) + dr, a = p.a0 + f, y = p.h0 + (p.h1 - p.h0) * f / p.Th + dy; return [Math.cos(a) * r, y, Math.sin(a) * r]; };
  const w = p.w / 2, th = -p.th;
  for (let i = 0; i < n; i++) { const f0 = i / n * p.Th, f1 = (i + 1) / n * p.Th;
    quad(at(f0, -w, 0), at(f0, w, 0), at(f1, w, 0), at(f1, -w, 0));            // top
    quad(at(f0, w, th), at(f0, -w, th), at(f1, -w, th), at(f1, w, th));        // bottom
    quad(at(f0, w, 0), at(f0, w, th), at(f1, w, th), at(f1, w, 0));            // outer
    quad(at(f0, -w, th), at(f0, -w, 0), at(f1, -w, 0), at(f1, -w, th)); }      // inner
  for (const [f, s] of [[0, 1], [p.Th, -1]]) quad(at(f, -w * s, 0), at(f, -w * s, th), at(f, w * s, th), at(f, w * s, 0));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  // keep every face pointing out (the winding above is by eye): flip any triangle whose normal faces the band's centre line
  const P3 = g.attributes.position, A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), N = new THREE.Vector3(), M = new THREE.Vector3();
  for (let i = 0; i < P3.count; i += 3) { A.fromBufferAttribute(P3, i); B.fromBufferAttribute(P3, i + 1); C.fromBufferAttribute(P3, i + 2); N.subVectors(C, B).cross(M.subVectors(A, B));
    const ctr = new THREE.Vector3().add(A).add(B).add(C).divideScalar(3), r = Math.hypot(ctr.x, ctr.z), a = Math.atan2(ctr.z, ctr.x);
    let f = ((a - p.a0) % TAU + TAU) % TAU, bf = f, bd = 1e9; for (let ff = f; ff <= p.Th + .1; ff += TAU) { const d = Math.abs(r - spiralR(p, ff)); if (d < bd) { bd = d; bf = ff; } }
    const cr = spiralR(p, Math.min(bf, p.Th)), cy = p.h0 + (p.h1 - p.h0) * Math.min(bf, p.Th) / p.Th - p.th / 2, cen = new THREE.Vector3(Math.cos(a) * cr, cy, Math.sin(a) * cr);
    if (N.dot(M.subVectors(ctr, cen)) < 0) { P3.setXYZ(i + 1, C.x, C.y, C.z); P3.setXYZ(i + 2, B.x, B.y, B.z); } }
  g.computeVertexNormals(); return g;
}
function bowlGeo(p) {
  const pts = [], n = 24;
  pts.push(new THREE.Vector2(.01, p.bot + 1.2));
  pts.push(new THREE.Vector2(p.ro * .32, p.bot));
  pts.push(new THREE.Vector2(p.ro + .35, p.top - .5));
  pts.push(new THREE.Vector2(p.ro + .35, p.top));
  for (let i = n; i >= 0; i--) { const r = p.ro * i / n; pts.push(new THREE.Vector2(Math.max(.01, r), p.h0 + (p.top - p.h0) * (r / p.ro) ** 2)); }
  return new THREE.LatheGeometry(pts, 64);
}
function dishGeo(ro, depth) {   // a free-standing dish (concave up in its own frame), shell 0.5 m thick
  const pts = [], n = 20;
  for (let i = 0; i <= n; i++) { const r = ro * i / n; pts.push(new THREE.Vector2(Math.max(.01, r), -.5 + depth * (r / ro) ** 2)); }
  for (let i = n; i >= 0; i--) { const r = ro * i / n; pts.push(new THREE.Vector2(Math.max(.01, r), depth * (r / ro) ** 2)); }
  return new THREE.LatheGeometry(pts, 56);
}
function boxGeo(p) {
  if (p.bot == null) p.bot = Math.min(p.top, p.top1 ?? p.top) - 1;
  const h = p.top - p.bot, g = new THREE.BoxGeometry(p.w, h, p.d, 1, 1, 1);
  if (p.top1 != null) { const a = g.attributes.position; for (let i = 0; i < a.count; i++) if (a.getY(i) > 0 || p.thin) a.setY(i, a.getY(i) + (p.top1 - p.top) * (a.getX(i) / p.w + .5)); g.computeVertexNormals(); }
  g.translate(0, (p.top + p.bot) / 2, 0); return g;
}

// ———————————————————————————— build ————————————————————————————
export function buildPile(P, grp, solids, groundAt) {
  const M = pileMat, put = (geo, m, x = 0, y = 0, z = 0, ry = 0) => { const me = new THREE.Mesh(geo, typeof m === 'string' ? M(m) : m); me.position.set(x, y, z); me.rotation.y = ry; me.castShadow = me.receiveShadow = true; grp.add(me); return me; };
  const post = (p, x, z, top) => { const base = Math.max(p.base ?? -2, groundAt(x, z)) - .3; if (top - base > .2) put(new THREE.CylinderGeometry(.22, .3, top - base, 8), 'axle', x, (top + base) / 2, z); };
  const cyl = (a, b, r, m) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), L = A.distanceTo(B), me = put(new THREE.CylinderGeometry(r, r, L, 10), m);
    me.position.copy(A).add(B).multiplyScalar(.5); me.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize()); return me; };
  solids.push(...P.solids);
  for (const p of P.list) {
    if (p.t === 'gear') {
      if (p.step) { put(gearGeo(p, .12), p.mat, p.x, p.top - .4, p.z); post(p, p.x, p.z, p.top - .4); put(new THREE.CylinderGeometry(.42, .42, .12, 10), 'axle', p.x, p.top + .04, p.z); continue; }
      put(gearGeo(p, p.top - p.bot - .28), p.mat, p.x, p.bot + .14, p.z);
      put(new THREE.CylinderGeometry(p.ro * .2, p.ro * .22, .5, 24), p.mat, p.x, p.top + .2, p.z);
      if (p.shaft != null) { const r0 = p.ro * .2; put(new THREE.CylinderGeometry(r0, r0 * 1.05, p.bot - p.shaft + .2, 20), 'axle', p.x, (p.bot + p.shaft) / 2, p.z);
        for (const y of [p.shaft + .3, p.bot - .25]) put(new THREE.CylinderGeometry(r0 * 1.35, r0 * 1.35, .35, 20), p.mat, p.x, y, p.z); }
      for (let k = 0; k < 12; k++) { const a = k / 12 * TAU; put(new THREE.CylinderGeometry(.16, .16, .14, 6), 'axle', p.x + Math.cos(a) * p.ro * .27, p.top + .05, p.z + Math.sin(a) * p.ro * .27); }
    } else if (p.t === 'disc') {
      put(new THREE.CylinderGeometry(p.r, p.r * (p.silo ? 1.0 : 1.02), p.top - p.bot, p.r > 3 ? 56 : 20), p.mat, p.x, (p.top + p.bot) / 2, p.z);
      if (p.step) { if (p.post) post(p, p.x, p.z, p.bot); continue; }
      if (p.silo) { for (let y = p.bot + 2.2; y < p.top - .5; y += 2.4) put(new THREE.TorusGeometry(p.r + .04, .07, 4, 48).rotateX(Math.PI / 2), 'iron', p.x, y, p.z);
        put(new THREE.TorusGeometry(p.r - .15, .18, 4, 48).rotateX(Math.PI / 2), p.mat, p.x, p.top + .1, p.z);          // parapet lip
        put(new THREE.BoxGeometry(.9, 1.9, .12), 'iron', p.x + p.r * Math.cos(.4), p.bot + 1, p.z + p.r * Math.sin(.4), -.4 - Math.PI / 2); }   // a hatch
      if (p.mat === 'brass') for (let k = 0; k < 16; k++) { const a = k / 16 * TAU; put(new THREE.CylinderGeometry(.18, .18, .16, 6), 'axle', p.x + Math.cos(a) * (p.r - .6), p.top + .06, p.z + Math.sin(a) * (p.r - .6)); }
    } else if (p.t === 'ring') {
      const sh = new THREE.Shape().absarc(0, 0, p.ro, 0, TAU, false), hole = new THREE.Path().absarc(0, 0, p.ri, 0, TAU, true); sh.holes.push(hole);
      const g = new THREE.ExtrudeGeometry(sh, { depth: p.top - p.bot - .3, bevelEnabled: true, bevelThickness: .15, bevelSize: .15, bevelSegments: 2, curveSegments: 64 }).rotateX(-Math.PI / 2);
      put(g, p.mat, p.x, p.bot + .15, p.z);
      for (const r of [p.ri + .05, p.ro - .05]) put(new THREE.TorusGeometry(r, .12, 4, 96).rotateX(Math.PI / 2), 'brass', p.x, p.top + .02, p.z);   // brass bands
    } else if (p.t === 'box') {
      const me = put(boxGeo(p), p.mat, p.x, 0, p.z, -p.ang);
      if (p.step) { if (p.post) post(p, p.x, p.z, p.bot); continue; }
      if (p.med) { const c = Math.cos(p.ang), s = Math.sin(p.ang);   // a red band under the roof line and a row of windows on every face
        put(new THREE.BoxGeometry(p.w + .06, .45, p.d + .06), 'red', p.x, p.top - .55, p.z, -p.ang);
        for (let y = p.top - 2.1; y > .8; y -= 3) put(new THREE.BoxGeometry(p.w + .04, .7, p.d + .04), 'glow:#a8e8c0', p.x, y, p.z, -p.ang).material.emissiveIntensity = .35; }
      if (p.truss) { const c = Math.cos(p.ang), s = Math.sin(p.ang), n2 = [-s, c];   // the lattice under the gangway deck
        for (const sv of [-1, 1]) for (const yv of [.25, 1.6]) { const off = (q) => [p.x + c * q * p.w / 2 + n2[0] * sv * p.d * .42, 0, p.z + s * q * p.w / 2 + n2[1] * sv * p.d * .42];
          const a = off(-1), b = off(1); a[1] = p.top - yv; b[1] = p.top1 - yv; cyl(a, b, .13, 'paint'); }
        for (let k = 0; k <= 8; k++) { const q = k / 8 * 2 - 1, y = p.top + (p.top1 - p.top) * (q * .5 + .5); for (const sv of [-1, 1]) cyl([p.x + c * q * p.w / 2 + n2[0] * sv * p.d * .42, y - .25, p.z + s * q * p.w / 2 + n2[1] * sv * p.d * .42], [p.x + c * (q + .25) * p.w / 2 + n2[0] * sv * p.d * .42, y - 1.6, p.z + s * (q + .25) * p.w / 2 + n2[1] * sv * p.d * .42], .08, 'paint'); } }
      if (p.legs) { const c = Math.cos(p.ang), s = Math.sin(p.ang); for (const [u, v] of [[-.45, -.45], [.45, -.45], [-.45, .45], [.45, .45]]) { const x = p.x + c * u * p.w - s * v * p.d, z = p.z + s * u * p.w + c * v * p.d; put(new THREE.CylinderGeometry(.25, .3, p.bot + 3, 8), 'iron', x, (p.bot - 3) / 2, z); } }
      if (p.handle) { const c = Math.cos(p.ang), s = Math.sin(p.ang);   // the turned grip at the end of the spoke
        const prof = [[.01, 0], [1.05, 0], [1.25, .4], [.95, 1.2], [1.15, 2.4], [1.0, 3.6], [1.25, 4.6], [.8, 5.6], [.01, 5.9]].map(([r, y]) => new THREE.Vector2(r, y));
        const g = new THREE.LatheGeometry(prof, 20).rotateZ(-Math.PI / 2); const me2 = put(g, 'wood', p.x - c * 3.3, (p.top + p.top1) / 2 - 1.05, p.z - s * 3.3, -p.ang); me2.rotation.z = Math.atan2(p.top - p.top1, p.w) * -1; me.visible = false; }
    } else if (p.t === 'bowl') {
      const m = put(bowlGeo(p), p.mat, p.x, 0, p.z); m.material.side = THREE.DoubleSide;
      for (let k = 0; k < 12; k++) { const a = k / 12 * TAU; cyl([p.x + Math.cos(a) * 2, p.h0 + .05, p.z + Math.sin(a) * 2], [p.x + Math.cos(a) * p.ro, p.top + .05, p.z + Math.sin(a) * p.ro], .07, 'iron'); }   // panel seams
    } else if (p.t === 'capsule') {
      const g = new THREE.CapsuleGeometry(p.rc, p.len, 10, 40).rotateZ(Math.PI / 2); put(g, p.mat, p.x, p.yc, p.z, -p.ang);
      if (p.pod) { const c = Math.cos(p.ang), s = Math.sin(p.ang);
        for (let u = -p.len / 2 + 2; u <= p.len / 2 - 2; u += 3.2) { put(new THREE.TorusGeometry(p.rc + .03, .1, 4, 40).rotateY(Math.PI / 2), 'iron', p.x + c * u, p.yc, p.z + s * u, -p.ang);
          for (const sv of [-1, 1]) { const w = put(new THREE.BoxGeometry(1.4, .9, .2), 'glow:#8fe6ff', p.x + c * (u + 1.6) - s * sv * (p.rc - .02) * .87, p.yc + p.rc * .45, p.z + s * (u + 1.6) + c * sv * (p.rc - .02) * .87, -p.ang); w.rotation.x = sv * .5; w.material.emissiveIntensity = .8; } } }
    } else if (p.t === 'spiral') {
      put(spiralGeo(p), p.mat, p.x, 0, p.z);
      for (let f = .6; f < p.Th; f += 1.1) { const r = spiralR(p, f), a = p.a0 + f, x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r, y = p.h0 + (p.h1 - p.h0) * f / p.Th - p.th;   // glazed insulator stacks
        const bottom = Math.max(-2, groundAt(x, z)); for (let yy = bottom; yy < y - .3; yy += .7) put(new THREE.CylinderGeometry(.9, .55, .45, 14), 'ceramic', x, yy + .3, z);
        put(new THREE.CylinderGeometry(.35, .35, Math.max(.1, y - bottom), 8), 'axle', x, (y + bottom) / 2, z); }
      for (const dr of [-p.w / 2 + .2, p.w / 2 - .2]) { const pts = []; for (let f = 0; f <= p.Th; f += .08) { const r = spiralR(p, f) + dr, a = p.a0 + f; pts.push(new THREE.Vector3(p.x + Math.cos(a) * r, p.h0 + (p.h1 - p.h0) * f / p.Th + .12, p.z + Math.sin(a) * r)); }
        put(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 400, .14, 6), 'copper'); }   // the coil's two raised windings
    }
  }
  for (const d of P.deco) {
    if (d.k === 'column') put(new THREE.CylinderGeometry(d.r, d.r * 1.15, d.y1 - d.y0, 20), d.mat, d.x, (d.y0 + d.y1) / 2, d.z);
    else if (d.k === 'strut') cyl(d.a, d.b, d.r, d.mat);
    else if (d.k === 'mast') { for (let k = 0; k < 3; k++) { const a = k * TAU / 3; cyl([d.x + Math.cos(a) * .5, d.y, d.z + Math.sin(a) * .5], [d.x + Math.cos(a) * .12, d.y + d.h, d.z + Math.sin(a) * .12], .06, d.mat); }
      for (let y = d.y + 1; y < d.y + d.h; y += 1.4) put(new THREE.TorusGeometry(.5 - (y - d.y) / d.h * .38, .03, 3, 6).rotateX(Math.PI / 2), 'iron', d.x, y, d.z);
      put(new THREE.SphereGeometry(.18, 8, 6), 'glow:#ff5a3a', d.x, d.y + d.h + .15, d.z); solids.push({ x: d.x, z: d.z, r: .6 }); }
    else if (d.k === 'dish') { const me = put(dishGeo(d.ro, d.ro * .28), d.mat, d.x, d.y, d.z); me.material.side = THREE.DoubleSide; me.rotation.set(d.tilt, d.yaw, 0, 'YXZ');
      for (let k = 0; k < 3; k++) { const a = k * TAU / 3; const tip = new THREE.Vector3(0, d.ro * .6, 0).applyEuler(me.rotation).add(me.position), foot = new THREE.Vector3(Math.cos(a) * d.ro * .95, d.ro * .28, Math.sin(a) * d.ro * .95).applyEuler(me.rotation).add(me.position); cyl(foot.toArray(), tip.toArray(), .2, d.mat); }
      solids.push({ x: d.x, z: d.z, r: d.ro * .6 }); }
    else if (d.k === 'vgear') { const vg = gearGeo(d, d.th); vg.rotateX(Math.PI / 2); vg.translate(0, 0, -d.th / 2 - .07); put(vg, d.mat, d.x, d.yc, d.z, -d.ang);
      put(new THREE.CylinderGeometry(1.6, 1.6, d.th + 1.4, 20).rotateX(Math.PI / 2), 'axle', d.x, d.yc, d.z, -d.ang);
      for (let k = -5; k <= 5; k++) solids.push({ x: d.x + Math.cos(d.ang) * k * 2.2, z: d.z + Math.sin(d.ang) * k * 2.2, r: 1.4 }); }
    else if (d.k === 'dome') { put(new THREE.SphereGeometry(d.r, 24, 12, 0, TAU, 0, Math.PI / 2), d.mat, d.x, d.y, d.z);
      for (let k = 0; k < 8; k++) { const a = k / 8 * TAU; put(new THREE.TorusGeometry(d.r, .07, 4, 32, Math.PI).rotateY(a), 'iron', d.x, d.y, d.z); }
      for (let k = 0; k < 9; k++) { const a = k * 2.4, rr = (k % 3 + 1) * 1.2; put(new THREE.SphereGeometry(.7 + (k % 2) * .4, 8, 6), new THREE.MeshStandardMaterial({ color: k % 2 ? '#3e7a3a' : '#5a8e42', roughness: 1 }), d.x + Math.cos(a) * rr, d.y + .5, d.z + Math.sin(a) * rr); } }
    else if (d.k === 'fallen') { const me = put(new THREE.CylinderGeometry(d.r, d.r, d.len, 40).rotateZ(Math.PI / 2), d.mat, d.x, d.y, d.z); me.rotation.set(0, d.ang, d.tilt, 'YXZ'); solids.push({ x: d.x, z: d.z, r: d.r + 2 }); }
    else if (d.k === 'block') { const me = put(new THREE.BoxGeometry(d.w, d.h, d.d), d.mat, d.x, d.y, d.z); me.rotation.set(d.tilt * .5, d.ang, d.tilt, 'YXZ');
      const band = put(new THREE.BoxGeometry(d.w + .06, .45, d.d + .06), 'red', 0, d.h / 2 - .55, 0); grp.remove(band); me.add(band); }
    else if (d.k === 'insul') { for (let y = d.y0; y < d.y1 - .2; y += .8) put(new THREE.CylinderGeometry(d.r + .9, d.r, .5, 24), 'ceramic', d.x, y + .3, d.z);
      put(new THREE.CylinderGeometry(d.r * .8, d.r * .8, d.y1 - d.y0, 16), 'axle', d.x, (d.y0 + d.y1) / 2, d.z); solids.push({ x: d.x, z: d.z, r: d.r + .5 }); }
    else if (d.k === 'torus') { const me = put(new THREE.TorusGeometry(d.R, d.r, 16, 64), d.mat, d.x, d.y, d.z);
      if (d.stand != null) { me.rotation.set(0, -d.stand, 0); solids.push({ x: d.x, z: d.z, r: d.R }); } else me.rotation.x = Math.PI / 2; }
    else if (d.k === 'rudder') { const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.lineTo(d.w, 0); sh.lineTo(d.w * .8, d.h * .7); sh.lineTo(d.w * .25, d.h); sh.lineTo(0, d.h); sh.lineTo(0, 0);
      const g = new THREE.ExtrudeGeometry(sh, { depth: .9, bevelEnabled: true, bevelThickness: .1, bevelSize: .1, bevelSegments: 1 }); g.translate(-d.w / 2, -d.h * .35, -.45);
      const me = put(g, d.mat, d.x, 0, d.z); me.rotation.set(0, d.ang, d.tilt, 'YXZ');
      for (let k = 0; k < 4; k++) { const b = put(new THREE.BoxGeometry(.5, .35, 1.3), 'iron', -d.w / 2 + .1, -d.h * .35 + 2 + k * 3.4, 0); grp.remove(b); me.add(b); } }
    else if (d.k === 'pod') { const me = put(new THREE.CapsuleGeometry(d.rc, d.len, 10, 40).rotateZ(Math.PI / 2), d.mat, d.x, d.y, d.z); me.rotation.set(0, d.ang, d.tilt, 'YXZ');
      for (let u = -d.len / 2 + 2; u <= d.len / 2 - 2; u += 3.2) { const r = put(new THREE.TorusGeometry(d.rc + .03, .1, 4, 40).rotateY(Math.PI / 2), 'iron', u, 0, 0); grp.remove(r); me.add(r);
        const w = put(new THREE.BoxGeometry(1.4, .9, .2), 'glow:#8fe6ff', u + 1.6, d.rc * .45, d.rc * .87); grp.remove(w); me.add(w); w.rotation.x = .5; } }
  }
}
