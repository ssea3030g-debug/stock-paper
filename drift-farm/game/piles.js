// The seven big lighthouses do not stand on natural islands: each "island" is a pile of wrecked machinery that fits its lighthouse
// (gears, a radar dish, seed silos, a cross of hospital blocks, a copper coil, a ship's wheel, cryo pods). An island is a list of
// pieces; every walkable piece has a top surface, so walking uses pileTop() and the meshes come from buildPile(). Small stair
// pieces rise 0.45 m at a time, so the climb to each lighthouse is a real walk.
import * as THREE from 'three';
import { weathered, photoMat } from './pbr.js';
import { photo } from './look.js';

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
let SC = 1;   // the pile is laid out at scale 1 and grown by SC; stairs are made at full size (0.45 m a step), only their path grows
function arcSteps(L, cx, cz, r0, r1, a0, da, h0, h1, o = {}) {
  cx *= SC; cz *= SC; r0 *= SC; r1 *= SC; da /= SC; h0 *= SC; h1 *= SC; o = { ...o, base: o.base == null ? undefined : o.base * SC };
  const n = Math.max(1, Math.round((h1 - h0) / .45));
  for (let i = 0; i < n; i++) { const u = n > 1 ? i / (n - 1) : 1, rr = r0 + (r1 - r0) * u, a = a0 + da * i, x = cx + Math.cos(a) * rr, z = cz + Math.sin(a) * rr, top = h0 + (h1 - h0) * (i + 1) / n;
    L.push(stepPiece(o, x, z, a + Math.PI / 2, top, i)); }
}
function lineSteps(L, x0, z0, x1, z1, h0, h1, o = {}) {
  x0 *= SC; z0 *= SC; x1 *= SC; z1 *= SC; h0 *= SC; h1 *= SC; o = { ...o, base: o.base == null ? undefined : o.base * SC };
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
export function makePile(i, S = 2) {
  SC = S; const L = [], deco = [], P = { list: L, deco, solids: [], kind: i, S };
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
  } else if (i === 1) {   // 씨앗의 등대: seed silos on a foundation pad, swallowed whole by the garden they were built to keep
    L.push({ t: 'disc', x: 0, z: 0, r: 22, top: 1.4, bot: -3, mat: 'vine', green: true });
    const S3 = { t: 'disc', x: -7.5, z: -3, r: 5, top: 4.6, bot: 1.4, mat: 'vine', green: true, silo: true }, S2 = { t: 'disc', x: 2.5, z: -8.5, r: 5, top: 7.4, bot: 1.4, mat: 'vine', green: true, silo: true };
    const S1 = { t: 'disc', x: 4.5, z: 3, r: 5.8, top: 10.4, bot: 1.4, mat: 'vine', silo: true }, S4 = { t: 'disc', x: -6, z: 9, r: 3.6, top: 6.2, bot: 1.4, mat: 'vine', green: true, silo: true };
    L.push(S3, S2, S1, S4);
    arcSteps(L, S3.x, S3.z, S3.r + .6, S3.r + .6, 2.0, .26, 1.4, 4.6, { kind: 'box', w: 1.6, d: 1.5, radial: true, mat: 'concrete', base: 1.4 });
    arcSteps(L, S2.x, S2.z, S2.r + .6, S2.r + .6, 3.0, -.27, 4.6, 7.4, { kind: 'box', w: 1.6, d: 1.5, radial: true, mat: 'concrete', base: 1.4 });
    arcSteps(L, S1.x, S1.z, S1.r + .6, S1.r + .6, 4.5, .23, 7.4, 10.4, { kind: 'box', w: 1.6, d: 1.5, radial: true, mat: 'concrete', base: 1.4 });
    deco.push({ k: 'dome', x: 10, z: 11, r: 5, y: 1.4, mat: 'glass' }); P.solids.push({ x: 10, z: 11, r: 5 });
    deco.push({ k: 'fallen', x: -21, z: 24, r: 4, len: 16, ang: .5, tilt: .18, y: -.6, mat: 'vine' });
    P.overgrow = true; P.top = S1; P.part = { x: 10, z: -13, ang: Math.atan2(-13, 10) + Math.PI / 2 };
  } else if (i === 2) {   // 약손의 등대: the hospital ship came down here: a cross of white ward blocks, two arms torn off, burnt, leaking its medicine into the sea
    L.push({ t: 'box', x: 0, z: 0, w: 10, d: 10, ang: 0, top: 10.4, bot: -3, mat: 'burnt', med: true });
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2, c = Math.cos(a), s = Math.sin(a);
      if (k === 0 || k === 1) {   // east (the stair) and south (the 조각 building) are still whole
        L.push({ t: 'box', x: c * 8, z: s * 8, w: 6, d: 8, ang: a, top: 7.4, bot: -3, mat: 'paint', med: true });
        L.push({ t: 'box', x: c * 14, z: s * 14, w: 6, d: 8, ang: a, top: 4.4, bot: -3, mat: 'paint', med: true });
        L.push({ t: 'box', x: c * 19.5, z: s * 19.5, w: 5, d: 8, ang: a, top: 1.4, bot: -3, mat: k ? 'paint' : 'burnt', med: true }); }
      else if (k === 2) {         // west: only the stump of the arm is left, the rest lies broken in the water
        L.push({ t: 'box', x: c * 8, z: s * 8, w: 6, d: 8, ang: a, top: 7.4, bot: -3, mat: 'burnt', med: true, dark: true }); }
      else {                      // north: the second tier slumped into a ramp, the tip is gone
        L.push({ t: 'box', x: c * 8, z: s * 8, w: 6, d: 8, ang: a, top: 7.4, bot: -3, mat: 'paint', med: true });
        L.push({ t: 'box', x: c * 14, z: s * 14, w: 6, d: 8, ang: a, top: 4.4, top1: 1.2, bot: -3, mat: 'burnt', med: true, dark: true }); } }
    lineSteps(L, 21.6, 0, 17.4, 0, 1.4, 4.4, { kind: 'box', w: .8, d: 3, mat: 'paint', post: false });
    lineSteps(L, 16.4, 0, 11.4, 0, 4.4, 7.4, { kind: 'box', w: .8, d: 3, mat: 'paint', post: false });
    lineSteps(L, 10.4, 0, 5.4, 0, 7.4, 10.4, { kind: 'box', w: .8, d: 3, mat: 'paint', post: false });
    // the torn-off pieces, tipped and half sunk
    deco.push({ k: 'block', x: -15.5, z: 1.5, w: 6.5, h: 9, d: 8, ang: .25, tilt: .55, y: 1.2, mat: 'burnt' }); P.solids.push({ x: -15.5, z: 1.5, r: 5 });
    deco.push({ k: 'block', x: -23, z: -4, w: 5, h: 7, d: 8, ang: -.5, tilt: -.9, y: -.8, mat: 'paint' }); P.solids.push({ x: -23, z: -4, r: 4.5 });
    deco.push({ k: 'block', x: 3, z: -21, w: 5, h: 6, d: 8, ang: 1.9, tilt: .7, y: -.6, mat: 'burnt' }); P.solids.push({ x: 3, z: -21, r: 4.5 });
    deco.push({ k: 'block', x: -12, z: -22, w: 9, h: 6, d: 7, ang: .5, tilt: .35, y: 0, mat: 'paint' }); P.solids.push({ x: -12, z: -22, r: 5 });
    // girders sticking out of the broken ends
    for (const [x, y, z, dx, dy, dz] of [[-11, 6.4, 2.5, -3.5, .6, .4], [-11, 5, -1.5, -4, -1.2, -.8], [-11, 2.6, 3, -3, 1.6, 1.2], [-1.5, 3.2, -17, .6, .3, -3.5], [2, 1.8, -17, -.4, 1.4, -3], [-11, 7, -3, -2.5, 2, -.5]])
      deco.push({ k: 'strut', a: [x, y, z], b: [x + dx, y + dy, z + dz], r: .16, mat: 'iron' });
    // holes blown through the walls
    for (const b of [{ x: -5, z: 1.5, y: 8.4, w: 3.6, h: 2.4, ang: Math.PI }, { x: 1.5, z: -5, y: 8.7, w: 3, h: 2, ang: -Math.PI / 2 }, { x: -8, z: 4, y: 4.2, w: 3, h: 2.6, ang: Math.PI / 2 }, { x: 4, z: -14, y: 2.4, w: 2, h: 1.8, ang: 0 }, { x: 14, z: -4, y: 2.2, w: 2, h: 1.6, ang: -Math.PI / 2 }])
      deco.push({ k: 'breach', ...b });
    // medicine spilling out: green streams down the walls, pools on the roofs, a slick on the sea, drums of it, a haze over it all
    for (const d of [[-5.05, 1.5, 8, 7.4, Math.PI], [-8, 4.05, 4.5, 0, Math.PI / 2], [1.5, -5.05, 9, 7.4, -Math.PI / 2], [4.05, -14, 2.4, 0, 0], [-11.05, 0, 6.6, 0, Math.PI]]) deco.push({ k: 'drip', x: d[0], z: d[1], y1: d[2], y0: d[3] - .2, w: 1.1, ang: d[4] });
    for (const [x, z, y, r] of [[-8, -1, 7.42, 1.8], [2.5, -3, 10.42, 1.1], [-10.5, 2, 7.42, .9], [19, 2, 1.42, 1.1]]) deco.push({ k: 'pool', x, z, y, r });
    for (const [x, z, r] of [[-22, 2, 9], [-17, -12, 6], [-4, -25, 7.5], [-27, -11, 5], [8, -27, 4.5], [-24, 13, 4], [-30, 4, 4.5]]) deco.push({ k: 'slick', x, z, r, y: .06 });
    for (const [x, z, y, tip, ang] of [[-9.6, -2.6, 7.4, 0, 0], [-9.2, -1.4, 7.4, 1, .6], [-8.4, -3.2, 7.4, 0, 0], [1, -14.5, 2.5, 1, 1.9], [-1.4, -12.8, 3.45, 0, 0], [-19.5, 6, -.2, 1, .4], [-26, -1, -.1, 1, 2.2], [-6, -24, .1, 1, 1], [-14, -16, -.2, 0, 0], [18.6, -2.2, 1.4, 0, 0], [19.4, -2.8, 1.4, 0, 0], [7, -17, .1, 1, 2.6]])
      { deco.push({ k: 'drum', x, z, y, r: .15, h: .45, tip, ang }); if (y > 1) P.solids.push({ x, z, r: .45 }); }
    for (const [x, z, y, r] of [[-22, 2, .8, 4.5], [-17, -12, 1, 3.5], [-4, -25, .8, 4], [-8, -1, 8.4, 1.8], [-12, -3, 3, 3]]) deco.push({ k: 'fume', x, z, y, r });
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
  // grow everything but the stairs
  const LEN = ['x', 'z', 'y', 'r', 'R', 'ro', 'ri', 'w', 'd', 'len', 'rc', 'yc', 'top', 'bot', 'top1', 'h0', 'h1', 'r0', 'r1', 'dp', 'th', 'h', 'y0', 'y1', 'shaft'];
  const grow = o => { for (const k of LEN) if (typeof o[k] === 'number') o[k] *= S; for (const k of ['a', 'b']) if (Array.isArray(o[k])) o[k] = o[k].map(v => v * S); };
  for (const p of L) if (!p.step) { grow(p); if (p.t === 'gear') p.N = Math.round(p.N * 1.4); }
  for (const d of deco) { grow(d); if (d.N) d.N = Math.round(d.N * 1.4); }
  for (const o of P.solids) { o.x *= S; o.z *= S; o.r *= S; }
  P.part.x *= S; P.part.z *= S;
  return P;
}

// ———————————————————————————— materials ————————————————————————————
// 구조물 재질은 pbr.js의 weathered(이름): 사진 질감 위에 녹물 줄, 꽃(녹청·서리), 이끼, 물때 띠, 물속 부착물.
let GRAD = null;   // a soft round falloff, white in the middle, for soot, slicks and haze
function grad() { if (GRAD) return GRAD; const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, '#fff'); g.addColorStop(.45, '#ddd'); g.addColorStop(.8, '#555'); g.addColorStop(1, '#000'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return (GRAD = new THREE.CanvasTexture(c)); }
const MATS = {};
export function pileMat(name) {
  if (MATS[name]) return MATS[name];
  let m;
  if (name === 'glass') m = new THREE.MeshPhysicalMaterial({ color: '#7f9e9a', roughness: .06, metalness: 0, transparent: true, opacity: .32, side: THREE.DoubleSide, clearcoat: 1, clearcoatRoughness: .05 });
  else if (name === 'water') m = new THREE.MeshStandardMaterial({ color: '#16282a', roughness: .04, metalness: .1 });
  else if (name === 'ceramic') m = photoMat('p_marble', { a: [.55, .52, .46], rough: .45, m: 6 });
  else if (name === 'void') m = new THREE.MeshStandardMaterial({ color: '#0a0908', roughness: 1 });
  else if (name === 'soot') m = new THREE.MeshStandardMaterial({ color: '#050505', roughness: 1, transparent: true, opacity: .85, alphaMap: grad(), depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  else if (name === 'toxic') m = new THREE.MeshStandardMaterial({ color: '#4f7a1c', emissive: new THREE.Color('#3ab814'), emissiveIntensity: .35, roughness: .08, transparent: true, opacity: .85 });
  else if (name === 'slick') m = new THREE.MeshStandardMaterial({ color: '#1d2a0c', emissive: new THREE.Color('#2a7a10'), emissiveIntensity: .12, roughness: .02, metalness: .3, transparent: true, opacity: .85, alphaMap: grad(), depthWrite: false });
  else if (name === 'fume') m = new THREE.MeshStandardMaterial({ color: '#a6ff70', emissive: new THREE.Color('#5aff3a'), emissiveIntensity: .35, roughness: 1, transparent: true, opacity: .09, depthWrite: false });
  else if (name === 'stain') m = new THREE.MeshStandardMaterial({ color: '#3d4a14', roughness: .6, transparent: true, opacity: .8, alphaMap: grad(), depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 });
  else if (name === 'axle') m = photoMat('p_sheet', { a: [.2, .19, .18], metal: .85, rough: .75, m: 4, ns: .5 });
  else if (name.startsWith('glow')) { const c = name.split(':')[1] || '#8fe6ff'; m = new THREE.MeshStandardMaterial({ color: c, emissive: new THREE.Color(c), emissiveIntensity: 1.2, roughness: .3 }); }
  else m = weathered(name);   // 사진 질감 + 녹물·물때 (pbr.js)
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
      if (p.med && p.top1 == null) { const c = Math.cos(p.ang), s = Math.sin(p.ang);   // a red band under the roof line and a row of windows on every face
        put(new THREE.BoxGeometry(p.w + .06, .45, p.d + .06), 'red', p.x, p.top - .55, p.z, -p.ang);
        for (let y = p.top - 2.1; y > .8; y -= 3) put(new THREE.BoxGeometry(p.w + .04, .7, p.d + .04), p.dark || p.mat === 'burnt' ? 'void' : 'glow:#a8e8c0', p.x, y, p.z, -p.ang); }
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
    else if (d.k === 'breach') {   // a hole blown out of a wall: dark inside, plates peeled outward, soot around it
      const nx = Math.cos(d.ang), nz = Math.sin(d.ang), ry = Math.PI / 2 - d.ang, tx = -nz, tz = nx, R = rng(d.x * 7 + d.z * 13);
      put(new THREE.BoxGeometry(d.w, d.h, .8), 'void', d.x - nx * .3, d.y, d.z - nz * .3, ry);
      put(new THREE.PlaneGeometry(d.w * 2, d.h * 2), 'soot', d.x + nx * .03, d.y + d.h * .2, d.z + nz * .03, ry);
      for (let k = 0; k < 9; k++) { const e = k / 9 * TAU + R() * .3, ce = Math.cos(e), se = Math.sin(e), u = ce * d.w * .5, v = se * d.h * .5, L = d.h * (.3 + R() * .3);
        const pl = new THREE.Mesh(new THREE.BoxGeometry(d.w * (.25 + R() * .2), L, .09).translate(0, L / 2, 0), M('burnt')); pl.castShadow = true;
        const piv = new THREE.Group(); piv.position.set(d.x + tx * u, d.y + v, d.z + tz * u); piv.rotation.y = ry; grp.add(piv); piv.add(pl);
        pl.rotation.set(0, 0, e - Math.PI / 2, 'ZXY'); pl.rotateX(.5 + R() * .7); } }
    else if (d.k === 'drip') { const ry = Math.PI / 2 - d.ang, nx = Math.cos(d.ang), nz = Math.sin(d.ang), tx = -nz, tz = nx;
      for (const [o, w] of [[0, d.w * .5], [-d.w * .35, d.w * .22], [d.w * .4, d.w * .16]]) { const y1 = d.y1 - Math.abs(o) * .8, h = y1 - d.y0;
        put(new THREE.PlaneGeometry(w, h), 'toxic', d.x + tx * o + nx * .06, d.y0 + h / 2, d.z + tz * o + nz * .06, ry);
        put(new THREE.PlaneGeometry(w * 2.4, h), 'stain', d.x + tx * o + nx * .04, d.y0 + h / 2, d.z + tz * o + nz * .04, ry); } }
    else if (d.k === 'pool') { put(blobGeo(d.r * 1.5, d.x * 3 + d.z), 'stain', d.x, d.y + .01, d.z); put(blobGeo(d.r, d.x + d.z * 5), 'toxic', d.x, d.y + .04, d.z); }
    else if (d.k === 'slick') { put(blobGeo(d.r, d.x * 2 + d.z), 'slick', d.x, d.y, d.z); put(blobGeo(d.r * .45, d.x + d.z * 3), 'slick', d.x + d.r * .1, d.y + .02, d.z - d.r * .08); }
    else if (d.k === 'fume') { const R = rng(d.x + d.z * 9), fm = new THREE.SpriteMaterial({ alphaMap: grad(), color: '#b8ff7a', transparent: true, opacity: .16, depthWrite: false, fog: true });
      for (let k = 0; k < 6; k++) { const sp = new THREE.Sprite(fm), sc = d.r * (1.6 + R() * 1.4); sp.position.set(d.x + (R() - .5) * d.r * 1.4, d.y + k * d.r * .45, d.z + (R() - .5) * d.r * 1.4); sp.scale.set(sc, sc * .7, 1); grp.add(sp); } }
    else if (d.k === 'drum') { const g = new THREE.CylinderGeometry(d.r, d.r, d.h, 18);
      const me = put(g, 'drum', d.x, d.y + (d.tip ? d.r : d.h / 2), d.z, d.ang);
      for (const v of [-.32, 0, .32]) { const b = put(new THREE.TorusGeometry(d.r + .01, .025, 4, 18).rotateX(Math.PI / 2), 'iron', 0, v * d.h, 0); grp.remove(b); me.add(b); }
      const lid = put(new THREE.CylinderGeometry(d.r * .7, d.r * .7, .02, 14), 'void', 0, d.h / 2 + .01, 0); grp.remove(lid); me.add(lid);
      if (d.tip) { me.rotation.set(0, d.ang, Math.PI / 2, 'YXZ'); put(blobGeo(d.h * 1.6, d.x * 5 + d.z), 'toxic', d.x + Math.cos(-d.ang) * d.h * 1.3, Math.max(d.y, .1) + .03, d.z + Math.sin(-d.ang) * d.h * 1.3); } }
  }
  if (P.overgrow) overgrow(P, grp);
  else dress(P, grp, solids);
}

// a seeded random stream
function rng(seed) { let a = (Math.floor(Math.abs(seed) * 1000) ^ 0x9e3779b9) >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
// a flat irregular puddle shape lying on y = 0
function blobGeo(r, seed) { const R = rng(seed), ph = [R() * TAU, R() * TAU, R() * TAU], sh = new THREE.Shape(), n = 40;
  for (let i = 0; i < n; i++) { const a = i / n * TAU, rr = r * (1 + .22 * Math.sin(a * 2 + ph[0]) + .14 * Math.sin(a * 3 + ph[1]) + .08 * Math.sin(a * 5 + ph[2])); i ? sh.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : sh.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); }
  const g = new THREE.ShapeGeometry(sh), p = g.attributes.position, uv = g.attributes.uv, k = 1.45 * r;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / k / 2 + .5, p.getY(i) / k / 2 + .5);
  return g.rotateX(-Math.PI / 2); }

// ———————————————————————————— overgrowth ————————————————————————————
// leaf clumps as instanced, faceted lumps in a spread of greens: walls, roofs, hanging curtains, climbing roots, a few trees
const GREENS = [[.1, .21, .07], [.14, .28, .08], [.2, .35, .1], [.27, .4, .12], [.17, .3, .11], [.33, .42, .14], [.12, .24, .1], [.3, .3, .12]];
// 잎 덩어리: 사진 잎을 겹쳐 그린 카드(tex/p_leaves_d.webp)를 덩어리 둘레에 바깥을 보게 여러 장 꽂는다. 법선은 덩어리 중심에서 뻗게 해 부드럽게 그늘진다.
let LEAFM = null;
function leafMat() {
  if (LEAFM) return LEAFM;
  const m = new THREE.MeshStandardMaterial({ map: photo('p_leaves', 'd'), alphaTest: .45, side: THREE.DoubleSide, roughness: .62, metalness: 0 });
  m.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb *= uLk[4].rgb;'); };   // 계절 잎 색 (look.js)
  m.customProgramCacheKey = () => 'p-leafcard'; return (LEAFM = m);
}
function leafGeo(n, seed) {
  const R = rng(seed), pos = [], nor = [], uv = [], idx = [], v = new THREE.Vector3(), t = new THREE.Vector3(), b = new THREE.Vector3(), q = new THREE.Quaternion();
  for (let k = 0; k < n; k++) {
    const y = 1 - 2 * (k + .5) / n, r = Math.sqrt(1 - y * y), th = k * 2.39996 + R() * .5, d = new THREE.Vector3(Math.cos(th) * r, y, Math.sin(th) * r);
    const c = d.clone().multiplyScalar(.45 + R() * .2), s = .95 + R() * .45, nn = d.clone().add(new THREE.Vector3(R() - .5, R() - .5, R() - .5).multiplyScalar(.9)).normalize();
    t.set(0, 1, 0); if (Math.abs(nn.y) > .9) t.set(1, 0, 0); t.cross(nn).normalize(); q.setFromAxisAngle(nn, R() * TAU); t.applyQuaternion(q); b.crossVectors(nn, t);
    const i0 = pos.length / 3;
    for (const [u, w] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { v.copy(c).addScaledVector(t, (u - .5) * s).addScaledVector(b, (w - .5) * s); pos.push(v.x, v.y, v.z); const sn = v.clone().normalize().lerp(nn, .25).normalize(); nor.push(sn.x, sn.y, sn.z); uv.push(u, w); }
    idx.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
}
export function leafCloud(detail = 1) {
  const geo = leafGeo(detail ? 16 : 9, detail * 7 + 3);
  const items = [], R = rng(detail * 17 + 5);
  return { R,
    add(x, y, z, s, sy = .75, tint = 1) { items.push([x, y, z, s, sy, R() * TAU, tint]); },
    build(grp) { if (!items.length) return null;
      const me = new THREE.InstancedMesh(geo, leafMat(), items.length), o = new THREE.Object3D(), c = new THREE.Color();
      items.forEach(([x, y, z, s, sy, ry, tint], i) => { o.position.set(x, y, z); o.rotation.set(R() * .5, ry, R() * .5); o.scale.set(s, s * Math.max(sy, .6), s * (.8 + R() * .4)); o.updateMatrix(); me.setMatrixAt(i, o.matrix);
        const j = (.7 + R() * .45) * Math.min(1.2, tint); c.setRGB(j * (.92 + R() * .16), j, j * (.8 + R() * .2)); me.setColorAt(i, c); });
      me.castShadow = me.receiveShadow = true; grp.add(me); return me; } };
}
function overgrow(P, grp) {
  const big = leafCloud(1), small = leafCloud(0), R = big.R, S = P.S;
  const above = (x, z, y) => pileAt(P, x, z).h > y + .2;
  const roots = new THREE.MeshStandardMaterial({ color: '#3a3a1e', roughness: 1 });
  for (const p of P.list) {
    if (p.t !== 'disc' || p.step) continue;
    const lo = Math.max(p.bot, -.4), pad = !p.silo;
    // the wall: clumps all over it, thinning a little toward the waterline
    const nW = Math.round(2 * Math.PI * p.r * (p.top - lo) / (pad ? 1.3 : 1.1));
    for (let k = 0; k < nW; k++) { const a = R() * TAU, y = lo + Math.sqrt(R()) * (p.top - lo), x = p.x + Math.cos(a) * (p.r + .1), z = p.z + Math.sin(a) * (p.r + .1);
      if (!pad && above(x, z, y)) continue; if (y < .6 && R() < .5) continue; big.add(x, y, z, .55 + R() * .75, .9); }
    // curtains hanging off the rim
    const nC = Math.round(2 * Math.PI * p.r / .9);
    for (let k = 0; k < nC; k++) { const a = k / nC * TAU + R() * .1, Lh = (p.top - lo) * (.25 + R() * .75); let ph = R() * TAU;
      for (let y = p.top; y > p.top - Lh; y -= .32) { const w = .25 + .2 * Math.sin(y * 1.3 + ph), r = p.r + w, aa = a + Math.sin(y * .7 + ph) * .02;
        small.add(p.x + Math.cos(aa) * r, y, p.z + Math.sin(aa) * r, .22 + R() * .2, 1.2, .9); } }
    // the roof: a thick mat, bushes, a few trees
    const nT = Math.round(Math.PI * p.r * p.r / (pad ? 2.4 : 1.4));
    for (let k = 0; k < nT; k++) { const rr = p.r * Math.sqrt(R()), a = R() * TAU, x = p.x + Math.cos(a) * rr, z = p.z + Math.sin(a) * rr;
      if (above(x, z, p.top)) continue; if (p === P.top && Math.hypot(x - p.x, z - p.z) < 5) continue;
      const s = pad ? .7 + R() * 1.3 : .5 + R() * .8; big.add(x, p.top + s * .25, z, s, .6);
      if (pad && R() < .25) big.add(x + (R() - .5), p.top + s * .9, z + (R() - .5), s * .7, .8); }
    // climbing roots wound around the wall
    for (let k = 0; k < (pad ? 9 : 3); k++) { const pts = [], a0 = R() * TAU, turns = (R() - .5) * 1.4, ph = R() * TAU;
      for (let u = 0; u <= 1; u += .04) { const a = a0 + turns * u + Math.sin(u * 9 + ph) * .04, y = lo - .2 + (p.top + .1 - lo) * u; pts.push(new THREE.Vector3(p.x + Math.cos(a) * (p.r + .12), y, p.z + Math.sin(a) * (p.r + .12))); }
      const me = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, .12 + R() * .14, 6), roots); me.castShadow = true; grp.add(me); }
  }
  // trees on the pad and the low roofs
  const bark = new THREE.MeshStandardMaterial({ color: '#4a3a26', roughness: 1 });
  for (let k = 0; k < 40; k++) { const p = P.list[0], rr = p.r * (.45 + .5 * Math.sqrt(R())), a = R() * TAU, x = Math.cos(a) * rr, z = Math.sin(a) * rr;
    if (above(x, z, p.top)) continue; const H = 4 + R() * 6, lean = (R() - .5) * .3;
    const t = new THREE.Mesh(new THREE.CylinderGeometry(.18, .35, H, 7), bark); t.position.set(x, p.top + H / 2, z); t.rotation.z = lean; t.castShadow = true; grp.add(t);
    for (let j = 0; j < 6; j++) big.add(x - Math.sin(lean) * H + (R() - .5) * 2.4, p.top + H * .85 + (R() - .3) * 1.6, z + (R() - .5) * 2.4, 1.1 + R() * 1.1, .8); }
  // the glass dome: a third of it grown over
  for (const d of P.deco) if (d.k === 'dome') for (let k = 0; k < 260; k++) { const a = R() * TAU, e = R() * Math.PI / 2; if (Math.sin(a * 2) + Math.cos(e * 3) < .3) continue;
    big.add(d.x + Math.cos(a) * Math.cos(e) * d.r, d.y + Math.sin(e) * d.r, d.z + Math.sin(a) * Math.cos(e) * d.r, .4 + R() * .5, .7); }
  // the fallen silo in the water, wrapped too
  for (const d of P.deco) if (d.k === 'fallen') { const m4 = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0, d.ang, d.tilt, 'YXZ')), v = new THREE.Vector3();
    for (let k = 0; k < 420; k++) { const u = (R() - .5) * d.len, a = R() * TAU; v.set(u, Math.cos(a) * (d.r + .1), Math.sin(a) * (d.r + .1)).applyMatrix4(m4); if (d.y + v.y < -.3) continue; big.add(d.x + v.x, d.y + v.y, d.z + v.z, .5 + R() * .7, .8); } }
  // flowers in the mat
  const fl = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.13, 0), new THREE.MeshStandardMaterial({ color: '#fff', roughness: .7 }), 500), o = new THREE.Object3D(), c = new THREE.Color(); let n = 0;
  const FC = ['#f2efe2', '#f6d34a', '#e98fb0', '#c87de0', '#ff8a5a'];
  for (let k = 0; k < 4000 && n < 500; k++) { const p = P.list[Math.floor(R() * 5)]; if (!p || p.step) continue; const rr = p.r * Math.sqrt(R()), a = R() * TAU, x = p.x + Math.cos(a) * rr, z = p.z + Math.sin(a) * rr;
    if (above(x, z, p.top)) continue; o.position.set(x, p.top + .55 + R() * .4, z); o.updateMatrix(); fl.setMatrixAt(n, o.matrix); fl.setColorAt(n, c.set(FC[n % FC.length])); n++; }
  fl.count = n; grp.add(fl);
  // the sea around it: lily pads, floating mats of vine, reed beds, all thinning out toward open water
  const r0 = P.list[0].r, r1 = r0 + 46, o2 = new THREE.Object3D(), c2 = new THREE.Color();
  const padGeo = new THREE.CircleGeometry(1, 14, .3, TAU - .6).rotateX(-Math.PI / 2);
  const lily = new THREE.InstancedMesh(padGeo, new THREE.MeshStandardMaterial({ color: '#fff', roughness: .45, side: THREE.DoubleSide }), 9000); let nl = 0;
  const reedGeo = new THREE.ConeGeometry(.07, 1, 4).translate(0, .5, 0);
  const reed = new THREE.InstancedMesh(reedGeo, new THREE.MeshStandardMaterial({ color: '#fff', roughness: .9 }), 4000); let nr = 0;
  const bloom = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.22, 0), new THREE.MeshStandardMaterial({ color: '#fff', roughness: .6 }), 700); let nb = 0;
  const near = (r) => Math.pow(1 - (r - r0) / (r1 - r0), 1.3);
  for (let k = 0; k < 40000 && nl < 9000; k++) { const r = r0 - 1 + R() * (r1 - r0), a = R() * TAU; if (R() > near(r) + .03) continue;
    const x = Math.cos(a) * r + (R() - .5) * 3, z = Math.sin(a) * r + (R() - .5) * 3, s = .35 + R() * R() * 1.3;
    o2.position.set(x, .18 + R() * .04, z); o2.rotation.set((R() - .5) * .08, R() * TAU, (R() - .5) * .08); o2.scale.set(s, 1, s); o2.updateMatrix(); lily.setMatrixAt(nl, o2.matrix);
    const g = GREENS[Math.floor(R() * 6)], j = .9 + R() * .5; lily.setColorAt(nl, c2.setRGB(g[0] * j, g[1] * j * 1.05, g[2] * j)); nl++;
    if (nb < 700 && R() < .07) { o2.position.y = .32; o2.scale.set(1, .7, 1); o2.updateMatrix(); bloom.setMatrixAt(nb, o2.matrix); bloom.setColorAt(nb, c2.set(['#f6f2ea', '#f3b8cc', '#e88aa8', '#fff3c4'][nb % 4])); nb++; } }
  for (let k = 0; k < 2600; k++) { const r = r0 - 1 + R() * (r1 - r0), a = R() * TAU; if (R() > near(r) * .9) continue;   // floating vine mats
    small.add(Math.cos(a) * r, .2, Math.sin(a) * r, .5 + R() * .9, .3, 1); if (R() < .4) big.add(Math.cos(a) * r + R() - .5, .25, Math.sin(a) * r + R() - .5, .6 + R() * .6, .35); }
  for (let b = 0; b < 70; b++) { const a = R() * TAU, r = r0 + 1 + R() * R() * 22, cx = Math.cos(a) * r, cz = Math.sin(a) * r;   // reed beds
    for (let k = 0; k < 50 && nr < 4000; k++) { const x = cx + (R() - .5) * 5, z = cz + (R() - .5) * 5, h = 1.2 + R() * 2.4;
      o2.position.set(x, -.2, z); o2.rotation.set((R() - .5) * .3, R() * TAU, (R() - .5) * .3); o2.scale.set(1 + R(), h, 1 + R()); o2.updateMatrix(); reed.setMatrixAt(nr, o2.matrix);
      const t = R(); reed.setColorAt(nr, c2.setRGB(.22 + t * .25, .36 + t * .12, .1 + t * .04)); nr++; } }
  lily.count = nl; reed.count = nr; bloom.count = nb; lily.receiveShadow = true; reed.castShadow = true; grp.add(lily, reed, bloom);
  big.build(grp); small.build(grp);
}

// ———————————————————————————— towers ————————————————————————————
// every big lighthouse has a tower of its own kind; the lantern (lens and beam) sits at the returned height ly (local y)
export function buildTower(kind, grp, x, y0, z, solids) {
  const put = (geo, m, px = 0, py = 0, pz = 0, ry = 0) => { const me = new THREE.Mesh(geo, typeof m === 'string' ? pileMat(m) : m); me.position.set(x + px, y0 + py, z + pz); me.rotation.y = ry; me.castShadow = me.receiveShadow = true; grp.add(me); return me; };
  const cyl = (a, b, r, m, seg = 12) => { const A = new THREE.Vector3(x + a[0], y0 + a[1], z + a[2]), B = new THREE.Vector3(x + b[0], y0 + b[1], z + b[2]), me = put(new THREE.CylinderGeometry(r, r, A.distanceTo(B), seg), m);
    me.position.copy(A).add(B).multiplyScalar(.5); me.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize()); return me; };
  // 등명기 방: 유리벽 + 세로 창살 + 위아래·가운데 띠 + 받침 턱
  const glass = (r, h, y, seg = 16) => { put(new THREE.CylinderGeometry(r, r, h, seg * 2, 1, true), 'glass', 0, y, 0);
    for (let k = 0; k < seg; k++) { const a = k / seg * TAU; cyl([Math.cos(a) * r, y - h / 2, Math.sin(a) * r], [Math.cos(a) * r, y + h / 2, Math.sin(a) * r], .045, 'iron2', 6); }
    for (const [yy, t] of [[y - h / 2, .09], [y, .035], [y + h / 2, .09]]) put(new THREE.TorusGeometry(r, t, 6, seg * 4).rotateX(Math.PI / 2), 'iron2', 0, yy, 0);
    put(new THREE.CylinderGeometry(r + .08, r + .12, .45, seg * 2), 'paint', 0, y - h / 2 - .22, 0); };
  // 전망대 난간: 기둥 + 손잡이·중간 두 줄, 바닥 판 테두리
  const gallery = (r, y, n = 28) => { put(new THREE.TorusGeometry(r, .05, 6, 64).rotateX(Math.PI / 2), 'iron2', 0, y + 1.05, 0); put(new THREE.TorusGeometry(r, .03, 6, 64).rotateX(Math.PI / 2), 'iron2', 0, y + .55, 0);
    for (let k = 0; k < n; k++) { const a = k / n * TAU; cyl([Math.cos(a) * r, y, Math.sin(a) * r], [Math.cos(a) * r, y + 1.05, Math.sin(a) * r], .03, 'iron2', 6); }
    put(new THREE.TorusGeometry(r + .02, .09, 4, 64).rotateX(Math.PI / 2), 'iron', 0, y + .02, 0); for (let k = 0; k < n; k += 2) { const a = k / n * TAU; cyl([Math.cos(a) * (r - .9), y - .9, Math.sin(a) * (r - .9)], [Math.cos(a) * r, y - .05, Math.sin(a) * r], .06, 'iron', 6); } };   // 받침 까치발
  // 아랫단 문: 문틀·널문·경첩·문 위 처마, 바깥 쪽(+z)을 본다
  const door = (d, w = 1.1, h = 2.1, ry = 0) => { const c = Math.sin(ry), q = Math.cos(ry), at = (u, yy, v) => [u * q + v * c, yy, -u * c + v * q];
    const fr = put(new THREE.BoxGeometry(w + .3, h + .2, .25), 'iron2', ...at(0, h / 2 + .1, d)); fr.rotation.y = ry;
    const pn = put(new THREE.BoxGeometry(w, h, .12), photoMat('planks_dark', { a: [.06, .045, .035], m: 1.2, grain: 'y' }), ...at(0, h / 2, d + .1)); pn.rotation.y = ry;
    for (const yy of [.35, h - .35]) { const hg = put(new THREE.BoxGeometry(w * .7, .07, .03), 'iron', ...at(-w * .12, yy, d + .17)); hg.rotation.y = ry; }
    const eave = put(new THREE.BoxGeometry(w + .7, .1, .7), 'iron2', ...at(0, h + .35, d + .3)); eave.rotation.y = ry; eave.rotation.x = .12; };
  const vane = put(new THREE.BoxGeometry(.9, .18, .03), 'iron'); let ly = 20, foot = 3;
  if (kind === 0) {        // a red-and-white lattice radio mast, the lamp in a gallery under a white radome
    const Ht = 30, w = u => 3.4 - u * 2.3;
    for (let k = 0; k < 10; k++) { const ya = k * Ht / 10, yb = (k + 1) * Ht / 10, wa = w(ya / Ht), wb = w(yb / Ht), m = k % 2 ? 'red' : 'paint';
      for (const [sx, sz] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) cyl([sx * wa, ya, sz * wa], [sx * wb, yb, sz * wb], .16, m);
      for (const [ax, az, bx, bz] of [[1, 1, -1, 1], [-1, 1, -1, -1], [-1, -1, 1, -1], [1, -1, 1, 1]]) { cyl([ax * wa, ya, az * wa], [bx * wb, yb, bz * wb], .07, m); cyl([bx * wa, ya, bz * wa], [ax * wb, yb, az * wb], .07, m); } }
    put(new THREE.CylinderGeometry(2.8, 2.6, .35, 32), 'iron', 0, Ht + .1, 0); gallery(2.75, Ht + .28);
    for (let y = 1; y < Ht; y += .45) { const ww = w(y / Ht); cyl([ww * .7, y, ww + .05], [ww * .7 + .5, y, ww + .05], .025, 'iron', 6); } cyl([w(0) * .7, 0, w(0) + .05], [w(1) * .7, Ht, w(1) + .05], .04, 'iron', 6); cyl([w(0) * .7 + .5, 0, w(0) + .05], [w(1) * .7 + .5, Ht, w(1) + .05], .04, 'iron', 6);   // 사다리
    put(new THREE.BoxGeometry(2.4, 2.4, 2.4), 'paint', 0, 1.2, 0); door(1.22);
    glass(1.5, 2.4, Ht + 1.6); ly = Ht + 1.6;
    put(new THREE.SphereGeometry(2.2, 40, 24), 'paint', 0, Ht + 4.6, 0); put(new THREE.CylinderGeometry(1.7, 1.7, .25, 32), 'iron2', 0, Ht + 2.95, 0); cyl([0, Ht + 6.6, 0], [0, Ht + 13, 0], .08, 'iron'); put(new THREE.SphereGeometry(.25, 8, 6), 'glow:#ff5a3a', 0, Ht + 13.2, 0);
    for (const [a, h] of [[.3, 18], [2.4, 24], [4.4, 12]]) put(new THREE.CylinderGeometry(1.1, 1.1, .5, 32).rotateZ(Math.PI / 2), 'paint', Math.cos(a) * w(h / Ht), h, Math.sin(a) * w(h / Ht), -a);   // microwave horns
    vane.position.set(x, y0 + Ht + 12, z); foot = 3.6;
  } else if (kind === 1) { // a tapered concrete tower lost under ivy, a greenhouse lantern, a seed for a finial
    const Ht = 24; put(new THREE.CylinderGeometry(2.2, 3.4, Ht, 32), 'vine', 0, Ht / 2, 0);
    const lc = leafCloud(1), lc0 = leafCloud(0), R = lc.R, rad = y => 3.4 - y / Ht * 1.2;
    for (let k = 0; k < 520; k++) { const a = R() * TAU, y = Math.pow(R(), .8) * (Ht + .4), r = rad(y) + .1; lc.add(x + Math.cos(a) * r, y0 + y, z + Math.sin(a) * r, .5 + R() * .6, .9); }
    for (let k = 0; k < 40; k++) { const a = k / 40 * TAU, L = 3 + R() * 9, ph = R() * TAU;   // strands hanging from under the lantern deck
      for (let y = Ht; y > Ht - L; y -= .3) { const r = 3.1 + .15 * Math.sin(y + ph); lc0.add(x + Math.cos(a) * r, y0 + y, z + Math.sin(a) * r, .2 + R() * .16, 1.2, .9); } }
    for (let k = 0; k < 60; k++) { const a = R() * TAU, r = 1 + R() * 1.8; lc.add(x + Math.cos(a) * 2.9, y0 + Ht + .6 + R() * 2.2, z + Math.sin(a) * 2.9, .25 + R() * .3, .9); }   // creeping up the glass
    lc.build(grp); lc0.build(grp);
    for (let y = 2; y < Ht; y += 4) put(new THREE.TorusGeometry(3.4 - y / Ht * 1.2 + .05, .1, 4, 40).rotateX(Math.PI / 2), 'iron', 0, y, 0);
    put(new THREE.CylinderGeometry(3.3, 3, .5, 32), 'iron', 0, Ht + .25, 0); gallery(3.2, Ht + .5, 32); glass(2.6, 3.2, Ht + 2.3, 8); door(3.45); ly = Ht + 2.3;
    put(new THREE.ConeGeometry(2.9, 2.4, 8, 1, true), 'glass', 0, Ht + 5.1, 0); for (let k = 0; k < 8; k++) { const a = k / 8 * TAU; cyl([Math.cos(a) * 2.6, Ht + 3.7, Math.sin(a) * 2.6], [0, Ht + 6.1, 0], .06, 'iron', 4); }
    const seed = put(new THREE.SphereGeometry(.8, 16, 10), 'brass', 0, Ht + 6.9, 0); seed.scale.set(1, 1.6, 1);
    vane.position.set(x, y0 + Ht + 8.6, z); foot = 3.6;
  } else if (kind === 2) { // a square white ward tower in two stages, red crosses on every face, a green-cross beacon on the roof
    const st = [[5.4, 14], [4.4, 12]]; let y = 0;
    for (const [w, h] of st) { put(new THREE.BoxGeometry(w, h, w), 'paint', 0, y + h / 2, 0); put(new THREE.BoxGeometry(w + .3, .45, w + .3), 'red', 0, y + h - .3, 0);
      for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2, c = Math.cos(a), s = Math.sin(a), d = w / 2 + .05;
        put(new THREE.BoxGeometry(.12, w * .5, w * .16), 'red', c * d, y + h * .62, s * d, -a); put(new THREE.BoxGeometry(.12, w * .16, w * .5), 'red', c * d, y + h * .62, s * d, -a);
        for (let yy = y + 1.6; yy < y + h * .4; yy += 2.2) { put(new THREE.BoxGeometry(.1, .8, w * .7), 'glow:#a8e8c0', c * d, yy, s * d, -a).material.emissiveIntensity = .3; put(new THREE.BoxGeometry(.16, .12, w * .74), 'iron2', c * (d + .03), yy - .46, s * (d + .03), -a); put(new THREE.BoxGeometry(.16, .1, w * .74), 'iron2', c * (d + .03), yy + .45, s * (d + .03), -a);
          for (let u = -1; u <= 1; u += .5) put(new THREE.BoxGeometry(.14, .8, .05), 'iron2', c * (d + .02) - s * u * w * .35, yy, s * (d + .02) + c * u * w * .35, -a); } }
      y += h; }
    put(new THREE.BoxGeometry(4.8, .4, 4.8), 'iron', 0, y + .2, 0); door(2.75);
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2, c = Math.cos(a), s2 = Math.sin(a); for (let u = -2.2; u <= 2.21; u += .55) cyl([c * 2.25 - s2 * u, y + .4, s2 * 2.25 + c * u], [c * 2.25 - s2 * u, y + 1.4, s2 * 2.25 + c * u], .025, 'iron2', 6);
      cyl([c * 2.25 - s2 * 2.25, y + 1.4, s2 * 2.25 + c * -2.25], [c * 2.25 + s2 * 2.25, y + 1.4, s2 * 2.25 + c * 2.25], .045, 'iron2', 6); cyl([c * 2.25 - s2 * 2.25, y + .9, s2 * 2.25 + c * -2.25], [c * 2.25 + s2 * 2.25, y + .9, s2 * 2.25 + c * 2.25], .03, 'iron2', 6); }   // 옥상 난간 put(new THREE.BoxGeometry(3.4, 2.8, 3.4), 'glass', 0, y + 1.8, 0); ly = y + 1.8;
    for (const [sx, sz] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) cyl([sx * 1.7, y + .4, sz * 1.7], [sx * 1.7, y + 3.2, sz * 1.7], .1, 'iron');
    put(new THREE.BoxGeometry(4.4, .35, 4.4), 'paint', 0, y + 3.4, 0); put(new THREE.BoxGeometry(2.2, .6, .7), 'glow:#5aff9a', 0, y + 4, 0); put(new THREE.BoxGeometry(.7, .6, 2.2), 'glow:#5aff9a', 0, y + 4, 0);
    vane.position.set(x, y0 + y + 5, z); foot = 3.9;
  } else if (kind === 3) { // a clockwork tower: gears of shrinking size stacked on one iron shaft, a brass lantern cage, a clock face
    const Ht = 26; put(new THREE.CylinderGeometry(.9, 1.1, Ht, 16), 'axle', 0, Ht / 2, 0);
    for (let k = 0; k < 9; k++) { const y = 1 + k * 2.9, ro = 4.6 - k * .33, g = { ro, dp: .45, N: Math.round(ro * 5), ph: k * .37 }; put(gearGeo(g, .45), k % 2 ? 'iron2' : 'iron', 0, y, 0);
      for (let s = 0; s < 4; s++) { const a = s * TAU / 4 + k; cyl([Math.cos(a) * 1, y + .3, Math.sin(a) * 1], [Math.cos(a) * (ro - .6), y + .3, Math.sin(a) * (ro - .6)], .14, 'iron', 6); } }
    put(new THREE.CylinderGeometry(2.6, 2.4, .4, 48), 'brass', 0, Ht + .2, 0); gallery(2.5, Ht + .4); glass(1.7, 2.6, Ht + 1.9, 12); ly = Ht + 1.9;
    for (let k = 0; k < 12; k++) { const a = k / 12 * TAU; cyl([Math.cos(a) * 1.78, Ht + .4, Math.sin(a) * 1.78], [Math.cos(a) * 1.78, Ht + 3.2, Math.sin(a) * 1.78], .05, 'brass', 6); }
    put(new THREE.ConeGeometry(2.4, 3.2, 48), 'copper', 0, Ht + 4.9, 0); put(new THREE.SphereGeometry(.35, 16, 10), 'brass', 0, Ht + 6.6, 0);
    for (let k = 0; k < 12; k++) { const a = k / 12 * TAU, me = put(new THREE.BoxGeometry(.08, .32, .05), 'iron', Math.sin(a) * 1.25, Ht - 2.2 + Math.cos(a) * 1.25, 4.87); me.rotation.z = -a; }   // 시각 눈금 const face = put(new THREE.CylinderGeometry(1.5, 1.5, .2, 32).rotateX(Math.PI / 2), 'paint', 0, Ht - 2.2, 4.75);
    put(new THREE.BoxGeometry(.12, 1.1, .1), 'iron', 0, Ht - 1.8, 4.9); put(new THREE.BoxGeometry(.8, .12, .1), 'iron', .35, Ht - 2.2, 4.9); put(new THREE.CylinderGeometry(1.7, 1.7, .25, 32).rotateX(Math.PI / 2), 'brass', 0, Ht - 2.2, 4.6);
    cyl([0, Ht - 2.2, .9], [0, Ht - 2.2, 4.5], .25, 'axle');
    vane.position.set(x, y0 + Ht + 6.8, z); foot = 4.8;
  } else if (kind === 4) { // a Tesla coil: a stack of glazed insulators wound with copper, the lamp in a glass ball inside a great toroid
    const Ht = 22; for (let y = 0; y < Ht; y += .9) put(new THREE.CylinderGeometry(2.2 - y / Ht * .6, 1.6 - y / Ht * .5, .55, 24), 'ceramic', 0, y + .3, 0);
    put(new THREE.CylinderGeometry(1.2, 1.4, Ht, 24), 'axle', 0, Ht / 2, 0); put(new THREE.CylinderGeometry(2.8, 3.1, 1, 40), 'concrete', 0, .5, 0); door(2.95, 1, 1.9);
    { const pts = []; for (let f = 0; f <= 1; f += .002) { const a = f * TAU * 16, r = 2.35 - f * .6; pts.push(new THREE.Vector3(x + Math.cos(a) * r, y0 + 1 + f * (Ht - 3), z + Math.sin(a) * r)); }
      const me = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 1200, .12, 6), pileMat('copper')); me.castShadow = true; grp.add(me); }
    put(new THREE.SphereGeometry(2, 24, 16), 'glass', 0, Ht + 2.2, 0); ly = Ht + 2.2;
    put(new THREE.TorusGeometry(5.6, 1.3, 20, 64).rotateX(Math.PI / 2), 'copper', 0, Ht + 2.4, 0);
    for (let k = 0; k < 4; k++) { const a = k * TAU / 4; cyl([Math.cos(a) * 1.8, Ht + .3, Math.sin(a) * 1.8], [Math.cos(a) * 4.6, Ht + 2.4, Math.sin(a) * 4.6], .18, 'iron'); }
    cyl([0, Ht + 4.2, 0], [0, Ht + 11, 0], .12, 'brass'); put(new THREE.SphereGeometry(.4, 10, 8), 'glow:#58b8ff', 0, Ht + 11.2, 0);
    vane.position.set(x, y0 + Ht + 9, z); foot = 3;
  } else if (kind === 5) { // a ship's mast: yards with furled sails, rigging, a crow's nest holding the lamp, a black flag at the truck
    const Ht = 32; put(new THREE.CylinderGeometry(.5, .95, Ht, 16), 'wood', 0, Ht / 2, 0);
    const canvas = photoMat('linen', { a: [.42, .36, .27], m: 1.5 });
    for (const [y, L] of [[12, 14], [20, 10]]) { put(new THREE.CylinderGeometry(.3, .3, L, 10).rotateZ(Math.PI / 2), 'wood', 0, y, 0); put(new THREE.CylinderGeometry(.55, .55, L * .9, 10).rotateZ(Math.PI / 2), canvas, 0, y - .7, 0);
      for (const s of [-1, 1]) { cyl([s * L / 2, y, 0], [s * 6.5, 0, 3.5], .03, 'axle', 3); cyl([s * L / 2, y, 0], [s * 6.5, 0, -3.5], .03, 'axle', 3); } }
    put(new THREE.CylinderGeometry(1.9, 1.6, 1.6, 20, 1, true), 'wood', 0, 25.2, 0).material.side = THREE.DoubleSide; put(new THREE.CylinderGeometry(1.9, 1.9, .2, 20), 'wood', 0, 24.4, 0);
    glass(1.0, 1.4, 26.6, 8); ly = 26.6;
    put(new THREE.ConeGeometry(1.3, 1, 12), 'brass', 0, 27.8, 0);
    const flag = put(new THREE.BoxGeometry(3, 1.8, .05), photoMat('linen', { a: [.012, .012, .014], m: 1, side: THREE.DoubleSide }), 1.6, Ht - .9, 0); flag.rotation.y = .2;
    put(new THREE.BoxGeometry(.9, .9, .06), photoMat('linen', { a: [.6, .57, .5], m: 1 }), 1.6, Ht - .9, .05);
    for (const s of [-1, 1]) for (let y = 2; y < 23; y += .55) { const u = y / 24; cyl([s * (6.5 - u * 5.6) - .1, y, 3.5 - u * 3.1], [s * (6.5 - u * 5.6) - .1, y, -(3.5 - u * 3.1)], .015, 'axle', 4); }   // 줄사다리 가로줄
    vane.position.set(x, y0 + Ht + .5, z); foot = 1.4;
  } else if (kind === 6) { // a cryo pod stood on end, frost on its shoulders and windows glowing down its length, a cold lamp in its glass crown
    const Ht = 24, r = 2.8; put(new THREE.CapsuleGeometry(r, Ht - 2 * r, 10, 40), 'hull', 0, Ht / 2, 0);
    for (let y = 2; y < Ht - 3; y += 2.6) { put(new THREE.TorusGeometry(r + .04, .12, 4, 40).rotateX(Math.PI / 2), 'iron', 0, y, 0);
      for (let k = 0; k < 3; k++) { const a = k * TAU / 3 + y * .3, w = put(new THREE.BoxGeometry(.2, 1.4, .9), 'glow:#8fe6ff', Math.cos(a) * (r - .02), y + 1.3, Math.sin(a) * (r - .02), -a); w.material.emissiveIntensity = .9; } }
    for (const a of [.4, 2.5, 4.4]) cyl([Math.cos(a) * 4, 0, Math.sin(a) * 4], [Math.cos(a) * 2.6, Ht * .6, Math.sin(a) * 2.6], .35, 'iron');
    put(new THREE.CylinderGeometry(3.2, 2.6, .5, 48), 'iron', 0, Ht + .1, 0); gallery(3.1, Ht + .35, 32); put(new THREE.SphereGeometry(2, 40, 20, 0, TAU, 0, Math.PI / 2), 'glass', 0, Ht + .3, 0); ly = Ht + 1.2;
    for (let k = 0; k < 8; k++) { const a = k / 8 * TAU; put(new THREE.TorusGeometry(2.02, .045, 6, 40, Math.PI / 2).rotateY(a), 'iron2', 0, Ht + .3, 0); }   // 유리 돔 살
    put(new THREE.BoxGeometry(1.9, 2.7, 2.2), 'hull', 0, 1.35, r - .5); door(r + .62, 1.1, 2.1); put(new THREE.BoxGeometry(1.8, .3, 1.2), 'concrete', 0, .15, r + 1.1);   // 들어가는 문간
    vane.position.set(x, y0 + Ht + 3, z); foot = 4.2;
  }
  solids.push({ x, z, r: foot });
  return { ly, vane };
}

// ———————————————————————————— dressing ————————————————————————————
// every pile but the seed island gets its concept spread over its tops and out across the sea around it
function inst(geo, mat, max) {
  const me = new THREE.InstancedMesh(geo, typeof mat === 'string' ? pileMat(mat) : mat, max), o = new THREE.Object3D(), c = new THREE.Color(); let n = 0;
  me.castShadow = me.receiveShadow = true;
  return { me, get n() { return n; },
    add(x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx, col) { if (n >= max) return; o.position.set(x, y, z); o.rotation.set(rx, ry, rz, 'YXZ'); o.scale.set(sx, sy, sz); o.updateMatrix(); me.setMatrixAt(n, o.matrix); if (col) me.setColorAt(n, c.set(col)); n++; },
    build(grp) { me.count = n; if (n) grp.add(me); return me; } };
}
function jitterGeo(geo, k, seed) { const p = geo.attributes.position, R = rng(seed), seen = {}; for (let i = 0; i < p.count; i++) { const key = [p.getX(i), p.getY(i), p.getZ(i)].map(v => v.toFixed(3)).join(), f = seen[key] ?? (seen[key] = 1 - k / 2 + R() * k); p.setXYZ(i, p.getX(i) * f, p.getY(i) * f, p.getZ(i) * f); } geo.computeVertexNormals(); return geo; }
function dress(P, grp, solids) {
  const R = rng(P.kind * 31 + 7), TOP = P.top, all = [];
  let r0 = 0; for (let a = 0; a < TAU; a += TAU / 90) for (let r = 90; r > 0; r -= 1) if (pileAt(P, Math.cos(a) * r, Math.sin(a) * r).h > -50) { r0 = Math.max(r0, r); break; }
  const W = 44, r1 = r0 + W;
  // n tries spread over the sea ring, denser near the pile; fn(x, z, weight)
  const sea = (n, fn, pow = 1.2) => { for (let k = 0; k < n; k++) { const r = r0 * .55 + R() * (r1 - r0 * .55), a = R() * TAU, w = Math.pow(clamp(1 - (r - r0) / W, 0, 1), pow); if (R() > w + .02) continue;
    const x = Math.cos(a) * r, z = Math.sin(a) * r; if (pileAt(P, x, z).h > .3) continue; fn(x, z, w); } };
  // n tries over the walkable tops (not the stairs, not round the tower); fn(x, y, z, piece)
  const top = (n, fn) => { for (let k = 0; k < n; k++) { const r = Math.sqrt(R()) * r0, a = R() * TAU, x = Math.cos(a) * r, z = Math.sin(a) * r, q = pileAt(P, x, z);
    if (q.h < .5 || !q.p || q.p.step || q.p.t === 'spiral' && R() < .6) continue; if (q.p === TOP && Math.hypot(x - TOP.x, z - TOP.z) < 6.5) continue;
    if (P.list.some(s => s.step && Math.hypot(s.x - x, s.z - z) < 2.2)) continue; fn(x, q.h, z, q.p); } };
  const edge = (n, fn) => { for (let k = 0; k < n; k++) { const r = Math.sqrt(R()) * r0, a = R() * TAU, x = Math.cos(a) * r, z = Math.sin(a) * r, h = pileAt(P, x, z).h; if (h < 1) continue;
    const b = R() * TAU, ex = x + Math.cos(b) * .9, ez = z + Math.sin(b) * .9, h2 = pileAt(P, ex, ez).h; if (h - h2 > 1.5) fn(ex, h, ez, h - Math.max(h2, 0)); } };
  const tube = (pts, r, m) => { const me = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), pts.length * 4, r, 6), typeof m === 'string' ? pileMat(m) : m); me.castShadow = true; grp.add(me); return me; };
  const solid = (x, z, r) => solids.push({ x, z, r });
  const out = (...a) => all.push(...a);
  const k = P.kind;

  if (k === 0) {   // 신호: a forest of small aerials and dishes, cables everywhere, a sea of buoys and drowned antennas
    const rod = inst(new THREE.CylinderGeometry(.05, .07, 1, 5).translate(0, .5, 0), 'iron', 3000), bar = inst(new THREE.BoxGeometry(1, .05, .05), 'iron', 3000);
    const dish = inst(dishGeo(1, .3), 'paint', 400); dish.me.material.side = THREE.DoubleSide;
    const lamp = inst(new THREE.SphereGeometry(.12, 6, 4), 'glow:#ff4a2a', 600);
    top(1400, (x, y, z) => { const r = R(); if (r < .45) { const h = 2 + R() * 5; rod.add(x, y, z, 0, 0, 0, 1, h, 1); for (let j = 1; j < 4; j++) if (R() < .7) bar.add(x, y + h * j / 4, z, 0, R() * TAU, 0, .8 + R() * 1.4, 1, 1); if (R() < .4) lamp.add(x, y + h + .05, z); }
      else if (r < .6) dish.add(x, y + .9, z, -.6 - R() * .5, R() * TAU, 0, .7 + R() * 1.1); });
    const cab = new THREE.MeshStandardMaterial({ color: '#1a1a1a', roughness: .6 });
    for (let j = 0; j < 70; j++) { const a = R() * TAU, b = a + (R() - .5) * 2, ra = R() * r0, rb = R() * r0, A = [Math.cos(a) * ra, 0, Math.sin(a) * ra], B = [Math.cos(b) * rb, 0, Math.sin(b) * rb];
      A[1] = pileAt(P, A[0], A[2]).h; B[1] = pileAt(P, B[0], B[2]).h; if (A[1] < 0 || B[1] < 0) continue; const pts = [];
      for (let u = 0; u <= 1; u += .1) { const x = A[0] + (B[0] - A[0]) * u, z = A[2] + (B[2] - A[2]) * u, g = Math.max(pileAt(P, x, z).h, -.3); pts.push(new THREE.Vector3(x, Math.max(g + .15, A[1] + (B[1] - A[1]) * u + 3.5 - 14 * u * (1 - u) + 3.5 * 0) , z)); }
      tube(pts, .06 + R() * .07, cab); }
    const buoy = inst(new THREE.SphereGeometry(.6, 12, 8), new THREE.MeshStandardMaterial({ color: '#fff', roughness: .5 }), 500), pole = inst(new THREE.CylinderGeometry(.05, .05, 1.6, 5).translate(0, .8, 0), 'iron', 500);
    sea(2600, (x, z) => { const r = R(); if (r < .3) { buoy.add(x, .15, z, 0, 0, 0, 1, 1, 1, R() < .5 ? '#d8402a' : '#efe9dc'); pole.add(x, .4, z, (R() - .5) * .3, 0, (R() - .5) * .3); lamp.add(x, 2.05, z); }
      else if (r < .38) { dish.add(x, -.2, z, -1 - R() * .8, R() * TAU, 0, 1.5 + R() * 2.5); if (R() < .3) solid(x, z, 1.5); }
      else if (r < .6) { const h = 4 + R() * 9, t = (R() - .5) * 1.2; rod.add(x, -1, z, 0, R() * TAU, t, 1.6, h, 1.6); for (let j = 1; j < 4; j++) bar.add(x - Math.sin(t) * h * j / 4, -1 + Math.cos(t) * h * j / 4, z, 0, R() * TAU, 0, 1.4, 1.5, 1.5); } });
    for (let j = 0; j < 30; j++) { const a = R() * TAU, r = r0 + R() * W * .7, pts = []; for (let u = 0; u < 1; u += .06) { const aa = a + u * (R() * .02 + .25), rr = r + Math.sin(u * 9) * 2; pts.push(new THREE.Vector3(Math.cos(aa) * rr, .12, Math.sin(aa) * rr)); } tube(pts, .1, cab); }
    out(rod, bar, dish, lamp, buoy, pole);
  } else if (k === 2) {   // 약손: debris from the crash strewn far out, crates and vials in the water, the slick spreading
    const crate = inst(new THREE.BoxGeometry(1, 1, 1), 'paint', 600), plate = inst(new THREE.BoxGeometry(1, .08, 1), 'burnt', 900), drum = inst(new THREE.CylinderGeometry(.3, .3, .9, 12), 'drum', 500);
    const vial = inst(new THREE.CapsuleGeometry(.1, .3, 3, 8).rotateZ(Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#fff', roughness: .3 }), 2500);
    const slick = new THREE.InstancedMesh(blobGeo(1, 9), pileMat('slick'), 300); let ns = 0; const o = new THREE.Object3D();
    sea(3200, (x, z, w) => { const r = R(); if (r < .2) crate.add(x, .05, z, (R() - .5) * .5, R() * TAU, (R() - .5) * .5, .7 + R() * .8); else if (r < .45) plate.add(x, .1, z, (R() - .5) * .2, R() * TAU, (R() - .5) * .2, 1 + R() * 3, 1, .6 + R() * 2);
      else if (r < .6) drum.add(x, .1, z, Math.PI / 2, R() * TAU, 0); else if (r < .9) vial.add(x, .14, z, 0, R() * TAU, 0, 1, 1, 1, ['#f2f2ee', '#d83a32', '#7fd8ff', '#f2f2ee', '#ffd23a'][Math.floor(R() * 5)]);
      else if (ns < 300) { o.position.set(x, .1 + R() * .02, z); o.rotation.set(0, R() * TAU, 0); const s = 2 + R() * 6 * w; o.scale.set(s, 1, s); o.updateMatrix(); slick.setMatrixAt(ns++, o.matrix); } });
    slick.count = ns; grp.add(slick);
    top(900, (x, y, z) => { const r = R(); if (r < .3) plate.add(x, y + .05, z, (R() - .5) * .3, R() * TAU, (R() - .5) * .3, .6 + R() * 1.6, 1, .5 + R()); else if (r < .7) vial.add(x, y + .1, z, 0, R() * TAU, 0, 1, 1, 1, ['#f2f2ee', '#d83a32', '#7fd8ff'][Math.floor(R() * 3)]); else if (r < .8) crate.add(x, y + .35, z, 0, R() * TAU, 0, .7); else if (r < .86) drum.add(x, y + .45, z, 0, R() * TAU, 0); });
    out(crate, plate, drum, vial);
  } else if (k === 3) {   // 톱니: the sea is a scrapyard of gears, standing, leaning, lying awash; bolts and nuts over every top
    const G = [6, 9, 14, 20].map((N, i) => inst(gearGeo({ ro: 1, dp: .2, N, ph: 0, holes: i > 1 ? 4 + i : 0, ph2: .2 }, .25).translate(0, -.125, 0), i % 2 ? 'iron2' : 'iron', 400));
    const nut = inst(new THREE.CylinderGeometry(.25, .25, .2, 6), 'iron', 2500), bolt = inst(new THREE.CylinderGeometry(.08, .08, 1, 6).translate(0, .5, 0), 'axle', 1200);
    sea(2400, (x, z, w) => { const g = G[Math.floor(R() * 4)], s = .8 + R() * R() * 3.6 * (.5 + w), r = R();
      if (r < .45) g.add(x, s * (R() * .7 - .1), z, Math.PI / 2 + (R() - .5) * .6, R() * TAU, 0, s);   // standing on edge, partly sunk
      else if (r < .85) g.add(x, .12 + R() * .3, z, (R() - .5) * .15, R() * TAU, (R() - .5) * .15, s); else nut.add(x, .05, z, 0, R() * TAU, 0, 2 + R() * 4, 2 + R() * 3, 2 + R() * 4);
      if (s > 2.5) solid(x, z, s * .6); });
    top(2600, (x, y, z) => { const r = R(); if (r < .45) nut.add(x, y + .1, z, 0, R() * TAU, 0, .8 + R() * .8); else if (r < .65) bolt.add(x, y, z, (R() - .5) * 1.2, R() * TAU, 0, 1, .4 + R(), 1); else if (r < .85) G[Math.floor(R() * 2)].add(x, y + .14, z, 0, R() * TAU, 0, .4 + R() * .9); });
    for (let j = 0; j < 26; j++) { const a = R() * TAU, r = r0 * (.3 + R() * .8), x = Math.cos(a) * r, z = Math.sin(a) * r, y = pileAt(P, x, z).h; if (y < 1) continue; const pts = [];   // chains hanging down the sides into the water
      const b = R() * TAU; for (let u = 0; u <= 1; u += .1) pts.push(new THREE.Vector3(x + Math.cos(b) * u * 6, y - u * u * (y + 1.5), z + Math.sin(b) * u * 6)); tube(pts, .12, 'iron2'); }
    out(...G, nut, bolt);
  } else if (k === 4) {   // 번개: a field of lightning rods and glassy fulgurite spikes, insulator stacks, all humming
    const rod = inst(new THREE.ConeGeometry(.22, 1, 6).translate(0, .5, 0), 'copper', 1400), tip = inst(new THREE.SphereGeometry(.18, 8, 6), 'glow:#bfe8ff', 1400);
    const disc = inst(new THREE.CylinderGeometry(.55, .32, .24, 14), 'ceramic', 3000);
    const glassM = new THREE.MeshStandardMaterial({ color: '#cfe6ff', emissive: new THREE.Color('#5fa8ff'), emissiveIntensity: .35, roughness: .08, metalness: .1, transparent: true, opacity: .75, flatShading: true });
    const shard = inst(jitterGeo(new THREE.ConeGeometry(.35, 1, 5, 2).translate(0, .5, 0), .3, 4), glassM, 3000);
    const stack = (x, y, z, n, s = 1) => { for (let i = 0; i < n; i++) disc.add(x, y + i * .3 * s, z, 0, 0, 0, s); rod.add(x, y + n * .3 * s, z, 0, 0, 0, .7 * s, 1.5 * s, .7 * s); tip.add(x, y + n * .3 * s + 1.5 * s, z, 0, 0, 0, s); };
    sea(2800, (x, z, w) => { const r = R(); if (r < .3) { const h = 3 + R() * 12 * (.4 + w); rod.add(x, -.5, z, (R() - .5) * .1, 0, (R() - .5) * .1, 1 + h * .05, h, 1 + h * .05); tip.add(x, h - .4, z, 0, 0, 0, 1.4); if (h > 8) solid(x, z, .8); }
      else if (r < .75) { const n = 1 + Math.floor(R() * 4); for (let i = 0; i < n; i++) { const s = .8 + R() * 3.5; shard.add(x + (R() - .5) * 2, -.3, z + (R() - .5) * 2, (R() - .5) * .7, R() * TAU, (R() - .5) * .7, s * .7, s, s * .7); } }
      else stack(x, -.4, z, 4 + Math.floor(R() * 8), .9 + R() * .8); });
    top(1300, (x, y, z) => { const r = R(); if (r < .35) shard.add(x, y - .05, z, (R() - .5) * .6, R() * TAU, (R() - .5) * .6, .4 + R() * .7, .6 + R() * 1.4, .4 + R() * .7); else if (r < .5) stack(x, y + .1, z, 2 + Math.floor(R() * 4), .7); else if (r < .62) { rod.add(x, y, z, 0, 0, 0, .5, 2 + R() * 3, .5); } });
    const wire = pileMat('copper');
    for (let j = 0; j < 36; j++) { const a = R() * TAU, r = r0 * (.4 + R() * .55), x = Math.cos(a) * r, z = Math.sin(a) * r, y = pileAt(P, x, z).h; if (y < 1) continue; const pts = [], rr = .6 + R() * .5;   // coiled cable spools lying on the tops
      for (let u = 0; u < 6 * TAU; u += .5) pts.push(new THREE.Vector3(x + Math.cos(u) * rr, y + .15 + u * .012, z + Math.sin(u) * rr)); tube(pts, .07, wire); }
    out(rod, tip, disc, shard);
  } else if (k === 5) {   // 조타륜: a ship graveyard: masts standing out of the water, hull ribs, planks and barrels adrift; rope and cargo on the wheel
    const plank = inst(new THREE.BoxGeometry(2.4, .12, .32), 'wood', 3500), barrel = inst(new THREE.CylinderGeometry(.42, .42, 1.1, 12), 'wood', 900), crate = inst(new THREE.BoxGeometry(1, 1, 1), 'wood', 600);
    const rib = inst(new THREE.TorusGeometry(1, .06, 5, 16, Math.PI * .9), 'wood', 700), coil = inst(new THREE.TorusGeometry(.45, .12, 5, 14).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#8a7350', roughness: 1 }), 700);
    sea(3400, (x, z, w) => { const r = R(); if (r < .5) plank.add(x, .1, z, (R() - .5) * .1, R() * TAU, (R() - .5) * .1, .5 + R() * 1.4, 1, 1 + R());
      else if (r < .68) barrel.add(x, .15, z, Math.PI / 2 * (R() < .6 ? 1 : 0), R() * TAU, 0); else if (r < .78) crate.add(x, .05, z, (R() - .5) * .4, R() * TAU, (R() - .5) * .4, .7 + R() * .6); });
    for (let j = 0; j < 22; j++) { const a = R() * TAU, r = r0 + 6 + R() * W * .8, cx = Math.cos(a) * r, cz = Math.sin(a) * r, ang = R() * TAU, L = 10 + R() * 14, tilt = (R() - .5) * .5;   // a sunken hull: ribs + a mast
      for (let u = -L / 2; u <= L / 2; u += 1.6) { const s = 3.2 * Math.sqrt(1 - (2 * u / L) ** 2) + .4; rib.add(cx + Math.cos(ang) * u, -s * .35, cz + Math.sin(ang) * u, tilt, -ang + Math.PI / 2, Math.PI, s, s, s); }
      const H = 8 + R() * 10, m = new THREE.Mesh(new THREE.CylinderGeometry(.18, .3, H, 8), pileMat('wood')); m.position.set(cx, H / 2 - 2, cz); m.rotation.set((R() - .5) * .6, 0, (R() - .5) * .6); m.castShadow = true; grp.add(m);
      const y = new THREE.Mesh(new THREE.CylinderGeometry(.1, .1, 4 + R() * 3, 6).rotateZ(Math.PI / 2), pileMat('wood')); y.position.set(0, H * .3, 0); y.rotation.y = R() * TAU; y.rotation.z = (R() - .5) * .5; m.add(y); solid(cx, cz, 1.2); solid(cx + Math.cos(ang) * L * .3, cz + Math.sin(ang) * L * .3, 2.5); solid(cx - Math.cos(ang) * L * .3, cz - Math.sin(ang) * L * .3, 2.5); }
    top(1500, (x, y, z) => { const r = R(); if (r < .3) coil.add(x, y + .12, z, 0, R() * TAU, 0, .8 + R() * .7); else if (r < .5) barrel.add(x, y + .55, z, 0, R() * TAU, 0); else if (r < .65) crate.add(x, y + .4, z, 0, R() * TAU, 0, .8); else if (r < .85) plank.add(x, y + .07, z, 0, R() * TAU, 0, .6 + R() * .6); });
    const rope = new THREE.MeshStandardMaterial({ color: '#7d6a4a', roughness: 1 });
    edge(160, (x, y, z, d) => { const pts = []; for (let u = 0; u <= 1; u += .2) pts.push(new THREE.Vector3(x + Math.sin(u * 3) * .2, y - u * d * (.4 + R() * .6), z)); tube(pts, .05, rope); });
    out(plank, barrel, crate, rib, coil);
  } else if (k === 6) {   // 동면: everything frozen: frost on every top, icicles off every edge, a sea of ice floes and bergs with pods locked inside
    const iceM = photoMat('snow', { a: [.5, .6, .68], rough: .35, flatShading: true, m: 3 });   // 바닷물이 언 얼음: 푸른 기, 매끈한 면
    const floe = inst(jitterGeo(new THREE.IcosahedronGeometry(1, 1), .35, 11), iceM, 4000), berg = inst(jitterGeo(new THREE.IcosahedronGeometry(1, 2), .3, 12), iceM, 120);
    const frost = inst(jitterGeo(new THREE.IcosahedronGeometry(1, 0), .3, 13), iceM, 5000), icicle = inst(new THREE.ConeGeometry(.14, 1, 5).rotateX(Math.PI).translate(0, -.5, 0), new THREE.MeshPhysicalMaterial({ color: '#b9d2dc', roughness: .05, transparent: true, opacity: .7, clearcoat: 1 }), 4000);
    const pod = inst(new THREE.CapsuleGeometry(1, 3, 6, 16).rotateZ(Math.PI / 2), 'hull', 60), win = inst(new THREE.BoxGeometry(1.2, .7, .15), 'glow:#8fe6ff', 60);
    const ICE = ['#f4fbff', '#e6f4fb', '#d6ecf7', '#c4e2f2', '#eef8ff'];
    sea(5200, (x, z, w) => { const s = .8 + R() * R() * 6 * (.4 + w); floe.add(x, .05, z, (R() - .5) * .1, R() * TAU, (R() - .5) * .1, s, .18 + R() * .15, s * (.6 + R() * .5), ICE[Math.floor(R() * 5)]); });
    for (let j = 0; j < 46; j++) { const a = R() * TAU, r = r0 + 4 + R() * W, x = Math.cos(a) * r, z = Math.sin(a) * r, s = 2.5 + R() * 6; berg.add(x, s * .15, z, 0, R() * TAU, 0, s, s * (.9 + R() * 1.2), s * (.7 + R() * .5), ICE[Math.floor(R() * 3)]); solid(x, z, s * .9);
      if (j < 30 && R() < .7) { const t = R() * TAU; pod.add(x + Math.cos(t) * s * .6, s * .3, z + Math.sin(t) * s * .6, (R() - .5) * .6, R() * TAU, (R() - .5) * .8, .9); } }
    top(4200, (x, y, z) => { const s = .3 + R() * .7; frost.add(x, y + s * .1, z, 0, R() * TAU, 0, s, s * .35, s, ICE[Math.floor(R() * 5)]); });
    edge(1800, (x, y, z, d) => { const n = 2 + Math.floor(R() * 4); for (let i = 0; i < n; i++) icicle.add(x + (R() - .5) * .8, y - .05, z + (R() - .5) * .8, 0, 0, 0, .6 + R() * .8, Math.min(d * .7, .4 + R() * 2.6), .6 + R() * .8); });
    out(floe, berg, frost, icicle, pod, win);
  }
  for (const a of all) a.build(grp);
}
