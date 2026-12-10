// The castaway: pixel sprite drawn per pose (3/4 side view facing right), packed into one atlas.
// Straw hat, the one saturated colour in the set (a red scarf), rolled-sleeve shirt, navy shorts, bare legs.
import * as THREE from 'three';
import { PX, ramp, hex, texOf, billboard, blob } from './px.js';

export const SPX = 1 / 30;
const FW = 34, FH = 50;
const C = {
  hat: ramp(['#5a4220', '#8c6a34', '#c09a52', '#e4c67c'], .22),
  band: ramp(['#3a2a16', '#5a4022'], .22),
  scarf: ramp(['#5c0c12', '#9a1820', '#d42a2a', '#f2524a'], .22),
  shirt: ramp(['#6f6a62', '#a8a196', '#d6cfc0', '#f1ebdc'], .22),
  shorts: ramp(['#141a30', '#232d4e', '#344270', '#4a5a90'], .22),
  skin: ramp(['#8a5236', '#b87a56', '#dea27c', '#f3c49e'], .22),
  hair: ramp(['#1e120e', '#3a2418', '#5a3a26'], .22),
  rope: ramp(['#4a3820', '#7a6038', '#a88a54', '#cdb478'], .22),
};
const INK = hex('#1a1016');

function netBundle(P, x, y) {   // a bunched net held in the hand: rope knots
  for (let j = 0; j < 7; j++) for (let i = 0; i < 7; i++) {
    const dx = i - 3, dy = j - 3; if (dx * dx + dy * dy > 11) continue;
    if ((i + j) % 2 === 0 || j === 0) P.set(x + i, y + j, C.rope(.4 + (3 - j) * .08 + (i % 3 === 0 ? .2 : 0), x + i, y + j));
  }
  P.set(x + 3, y + 7, C.rope(.3, 0, 0)); P.set(x + 2, y + 8, C.rope(.3, 0, 0));
}

function draw(P, p) {
  const by = p.bob || 0, top = 18 + by;
  // Legs (bare) + sandals
  const legs = p.lunge ? [[11, 0], [20, 0]] : [[13, 0], [18, 0]];
  legs.forEach(([lx], i) => {
    for (let y = 37; y < 48; y++) for (let x = lx; x < lx + 3; x++) P.set(x, y, C.skin((i ? .55 : .75) - (x === lx ? .25 : 0) - (y > 44 ? .1 : 0), x, y));
    P.rect(lx - (i ? 0 : 1), 47, 5, 1, C.band(.4, 0, 0));
  });
  // Shorts
  P.poly([[11, 31 + by], [23, 31 + by], [24, 38], [10, 38]], (x, y) => C.shorts(.55 - (x - 10) * .025 + (y === 37 ? -.2 : 0), x, y));
  // Shirt (loose, untucked)
  P.poly([[11, top], [22, top], [24, 33 + by], [10, 33 + by]], (x, y) => {
    const u = (y - top) / 15, s = (x - 10) / 14; let v = .7 - s * .35 + (1 - u) * .1;
    if ((x + (y >> 2)) % 6 === 0 && u > .3) v -= .15; return C.shirt(v, x, y);
  });
  // Red scarf knotted at the neck, tail fluttering behind
  P.rect(12, top - 1, 10, 3, C.scarf(.55, 0, 0)); P.rect(12, top - 1, 10, 1, C.scarf(.85, 0, 0));
  const fl = p.flutter || 0;
  [[11, top + 1], [10, top + 1 + (fl ? 0 : 1)], [9, top + 2], [8, top + 2 + fl], [7, top + 3]].forEach(([x, y], i) => { P.set(x, y, C.scarf(.5 - i * .06, 0, 0)); P.set(x, y + 1, C.scarf(.3, 0, 0)); });
  // Head
  const hx = 17 + (p.look || 0), hy = 12 + by;
  P.ellipse(hx, hy + 1, 4.6, 4.8, (x, y, dx, dy) => C.skin(.62 - dx * .08 - dy * .3 + (dx > .55 ? -.2 : 0), x, y));
  for (let y = hy - 2; y < hy + 3; y++) P.set(hx - 4, y, C.hair(.5, 0, y));   // hair at the nape
  const ey = Math.round(hy + 1);
  if (p.blink) { P.set(hx + 2, ey, C.skin(.2, 0, 0)); P.set(hx - 1, ey, C.skin(.2, 0, 0)); }
  else { P.set(hx + 2, ey, INK); P.set(hx + 2, ey - 1, INK); P.set(hx - 1, ey, INK); P.set(hx - 1, ey - 1, INK); }
  P.set(hx + 3, ey + 2, hex('#d8806a')); P.set(hx + 4, ey + 1, C.skin(.4, 0, 0));
  // Straw hat: wide brim + crown
  for (let x = hx - 8; x <= hx + 8; x++) { const e = Math.abs(x - hx) > 6; P.set(x, hy - 3, C.hat(e ? .55 : .75, x, 0)); P.set(x, hy - 2, C.hat(.35, x, 1)); }
  P.ellipse(hx, hy - 5.5, 5, 3, (x, y, dx, dy) => C.hat(.85 - dy * .25 - dx * .1 + ((x + y) % 3 === 0 ? -.12 : 0), x, y));
  P.rect(hx - 4, hy - 4, 9, 1, C.band(.6, 0, 0));
  // Arms
  const arm = p.arm || 'low';
  const sleeve = pts => pts.forEach(([x, y], i) => { P.set(x, y, i < 2 ? C.shirt(.6, x, y) : C.skin(.62, x, y)); P.set(x, y + 1, i < 2 ? C.shirt(.35, x, y) : C.skin(.38, x, y)); });
  if (arm === 'low') { sleeve([[21, top + 2], [22, top + 3], [22, top + 5], [23, top + 7], [23, top + 9], [23, top + 11]]); P.rect(23, top + 12, 2, 2, C.skin(.6, 0, 0)); }
  if (arm === 'wind') {   // arm swung back, net bundle behind the shoulder
    sleeve([[11, top + 1], [10, top], [9, top - 1], [8, top - 2], [7, top - 3]]); netBundle(P, 1, top - 9);
    P.set(23, top + 8, C.skin(.4, 0, 0));
  }
  if (arm === 'throw') { sleeve([[21, top + 1], [22, top], [24, top - 1], [26, top - 2], [28, top - 3], [30, top - 4]]); P.rect(31, top - 5, 2, 2, C.skin(.65, 0, 0)); }
  if (arm === 'follow') { sleeve([[21, top + 2], [23, top + 3], [25, top + 4], [27, top + 5], [28, top + 6]]); P.rect(29, top + 6, 2, 2, C.skin(.6, 0, 0)); P.line(30, top + 7, 33, top + 9, C.rope(.6, 0, 0)); }
  if (!p.lunge && arm !== 'wind') P.set(10, top + 9, C.skin(.35, 0, 0));
}

const POSES = {
  idle0: { arm: 'low' }, idle1: { arm: 'low', bob: 1, flutter: 1 }, blink: { arm: 'low', blink: 1 },
  wind: { arm: 'wind', lunge: 1, look: 1, flutter: 1 },
  throw: { arm: 'throw', lunge: 1, look: 1 },
  follow: { arm: 'follow', lunge: 1, look: 1, flutter: 1 },
};

export function makeCastaway() {
  const names = Object.keys(POSES), n = names.length, P = new PX(FW * n, FH);
  names.forEach((k, i) => {
    const p1 = new PX(FW, FH); draw(p1, POSES[k]); p1.outline(.3);
    for (let y = 0; y < FH; y++) for (let x = 0; x < FW; x++) { const c = p1.get(x, y); if (c) P.set(i * FW + x, y, c); }
  });
  const tex = texOf(P.done()); tex.repeat.set(1 / n, 1);
  const mesh = billboard(tex, FW * SPX, FH * SPX);
  const root = new THREE.Group(); root.add(mesh); root.userData.char = 'hero';
  const sh = blob(.42, .55); sh.position.y = .015; root.add(sh);
  return {
    root, mesh,
    frame(name) { tex.offset.x = names.indexOf(name) / n; },
    face(cam) { root.rotation.y = Math.atan2(cam.position.x - root.position.x, cam.position.z - root.position.z); },
    hand() {   // the throwing hand in the 'throw' frame, in world space
      const v = new THREE.Vector3((32 - FW / 2) * SPX, (FH - 12) * SPX, .05);
      v.applyAxisAngle(new THREE.Vector3(0, 1, 0), root.rotation.y); return v.add(root.position);
    },
  };
}
