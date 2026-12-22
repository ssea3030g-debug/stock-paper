// The fixed sea: a round archipelago with seven lighthouse sectors around the god's land. A world seed moves the lighthouses inside
// their sectors and reshapes the islands and the currents; the structure (start on the southern rim, the god's land in the middle) stays.
// Sail time is the unit: ~1700 m between neighbouring lighthouses is about three minutes under sail.
import * as THREE from 'three';
import { uLk, GLSL_LK } from './look.js';
import { h2 } from './px.js';
import { placeSites } from './sites.js';

export const CH = 80;
const ss = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
const mb = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

export const LH_NAME = ['신호의 등대', '씨앗의 등대', '약손의 등대', '톱니의 등대', '번개의 등대', '키잡이의 등대', '잠든 이의 등대'];
export const LH_PART = ['통신탑', '종자 저장고', '의무실', '기관실', '동력부', '함교', '동면실'];
export const ZONE_NAME = ['잔잔한 바다', '푸른 해초밭', '독빛 해역', '암초 미로', '번개 폭풍', '검은 물길', '깊은 바다', '신의 영토'];
export const GATE_NAME = ['', '신의 영토를 두른 폭풍 벽'];
// per-sea look: multipliers on the sky / water colour, fog thickness, sun, storm (lightning) amount, and how crowded / what kind the islands are
const ZP = [
  { sky: [1, 1, 1], sea: [1, 1, 1], fog: 1, sun: 1, swell: .7, storm: 0, dens: .38, mix: [.25, .5, .8] },
  { sky: [.95, 1.05, 1.06], sea: [.8, 1.12, 1.0], fog: .9, sun: 1.05, swell: .85, storm: 0, dens: .42, mix: [.3, .6, .9] },
  { sky: [.84, 1.12, .76], sea: [.76, 1.14, .66], fog: 1.9, sun: .85, swell: .75, storm: 0, dens: .34, mix: [.15, .3, .85] },
  { sky: [1.04, 1, .94], sea: [.92, 1.0, 1.06], fog: 1.15, sun: .95, swell: .95, storm: 0, dens: .6, mix: [.05, .1, .3], reef: true },
  { sky: [.36, .4, .55], sea: [.5, .62, .85], fog: 2.5, sun: .4, swell: 1.6, storm: 1, dens: .3, mix: [.1, .2, .4] },
  { sky: [.5, .4, .62], sea: [.45, .4, .66], fog: 2.0, sun: .65, swell: 1.15, storm: .25, dens: .36, mix: [.1, .3, .5] },
  { sky: [.66, .8, 1.12], sea: [.5, .72, 1.1], fog: 1.3, sun: .75, swell: 1.3, storm: 0, dens: .26, mix: [.4, .55, .7] },
  { sky: [1.12, 1.08, .98], sea: [1.0, 1.12, 1.1], fog: .6, sun: 1.2, swell: .35, storm: 0, dens: .5, mix: [.1, .45, .95] },
];
const LH_TYPE = ['meadow', 'meadow', 'forest', 'rocky', 'rocky', 'rocky', 'rocky'];
export const LIFT = .7, LIGHT_R = 650;

export const W = { seed: 0, ox: 0, oz: 0, lh: [], goal: null, lm: new Map(), near: new Set(), lit: new Set(), sites: [], sm: new Map(), litT: new Array(7).fill(0), sl: new Set(), godT: 0, C: { x: 0, z: -3000 }, RW: 3300, RB: 850 };
const key = (a, b) => a + ':' + b;
const angD = (a, b) => { let d = Math.abs(a - b) % 6.2832; return d > 3.1416 ? 6.2832 - d : d; };
const rel = (x, z) => { const dx = x - W.C.x, dz = z - W.C.z; return { r: Math.hypot(dx, dz), phi: Math.atan2(dx, dz) }; };   // phi: 0 = south, growing toward the east

// A round archipelago, Zelda style: the start is on the southern rim, the seven lighthouses stand in seven sectors around the middle,
// and in the middle lies the drowned land of the god, which the sea gives up once all seven are lit.
export function initWorld(seed, lit = []) {
  seed = (seed | 0) || 1; W.seed = seed;
  const r = mb(Math.imul(seed, 2654435761) ^ 0x9e3779b9);
  W.ox = Math.floor(r() * 90000) + 7; W.oz = Math.floor(r() * 90000) + 11;
  const sgn = r() < .5 ? -1 : 1, ph0 = sgn * (.12 + r() * .25);
  W.lh = [];
  for (let i = 0; i < 7; i++) { const phi = ph0 + i * 6.2832 / 7 * sgn + (r() - .5) * .3, rad = 1750 + r() * 450;
    W.lh.push({ i, phi, rad, x: W.C.x + Math.sin(phi) * rad, z: W.C.z + Math.cos(phi) * rad, R: 22, type: LH_TYPE[i], name: LH_NAME[i], part: LH_PART[i] }); }
  W.goal = { x: W.C.x, z: W.C.z, R: 60, type: 'forest', name: '신의 영토', goal: true };
  W.lm.clear(); W.near.clear();
  for (const L of [...W.lh, W.goal]) { const a = Math.floor(L.x / CH), b = Math.floor(L.z / CH); W.lm.set(key(a, b), L); for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) if (u || v) W.near.add(key(a + u, b + v)); }
  // small lighthouses (they make the map): exactly 2 in each of the 22 sub-areas = 7 sectors x (inner, middle, outer sea) + the god's land
  W.sl = new Set(); const picks = [], RING = [[900, 1600], [1600, 2450], [2450, 3200], [300, 740]];
  for (let k = 0; k < 8; k++) for (let ring = k === 7 ? 3 : 0; ring < (k === 7 ? 4 : 3); ring++) for (let n = 0; n < 2; n++)
    for (let t = 0; t < 800; t++) { const rr = RING[ring][0] + r() * (RING[ring][1] - RING[ring][0]), an = r() * 6.2832, x = W.C.x + Math.sin(an) * rr, z = W.C.z + Math.cos(an) * rr;
      if (zoneIdx(x, z) !== k) continue; const a = Math.floor(x / CH), b = Math.floor(z / CH), kk = key(a, b); if (W.lm.has(kk) || W.near.has(kk) || (a === 0 && b === 0) || Math.hypot(x, z) < 260) continue;
      if (picks.some(p => Math.hypot(p.x - x, p.z - z) < 420) || W.lh.some(L => Math.hypot(L.x - x, L.z - z) < 520)) continue;
      picks.push({ x, z }); W.sl.add(kk); break; }
  placeSites(W, r, zoneIdx, CH);   // 바깥 장소 25곳 (sites.js)
  W.lit = new Set(lit.filter(i => i >= 0 && i < 7)); W.litT = W.litT.map((_, i) => W.lit.has(i) ? 1 : 0); W.godT = W.lit.size >= 7 ? 1 : 0;
}
export const lmAt = (cx, cz) => W.lm.get(key(cx, cz)) || null;
export const nearLM = (cx, cz) => W.near.has(key(cx, cz)) && !W.lm.has(key(cx, cz));
export const inWorld = (x, z) => rel(x, z).r < W.RW;

// which sea you are in: the sector of the nearest lighthouse by bearing (0…6), or 7 inside the god's wall
export function zoneIdx(x, z) { const { r, phi } = rel(x, z); if (r < W.RB) return 7; let b = 0, bd = 9; for (const L of W.lh) { const d = angD(phi, L.phi); if (d < bd) { bd = d; b = L.i; } } return b; }
const mixP = (a, b, u) => { const m = (p, q) => p + (q - p) * u; return { sky: a.sky.map((v, k) => m(v, b.sky[k])), sea: a.sea.map((v, k) => m(v, b.sea[k])), fog: m(a.fog, b.fog), sun: m(a.sun, b.sun), storm: m(a.storm, b.storm), swell: m(a.swell, b.swell) }; };
export function zoneBlend(x, z) { const { r, phi } = rel(x, z); let a = null, ad = 9, b = null, bd = 9;
  for (const L of W.lh) { const d = angD(phi, L.phi); if (d < ad) { b = a; bd = ad; a = L; ad = d; } else if (d < bd) { b = L; bd = d; } }
  let P = ZP[a.i]; const u = ad / (ad + bd + 1e-6); if (u > .25) P = mixP(ZP[a.i], ZP[b.i], ss(.25, .5, u) * .5);
  return mixP(P, ZP[7], ss(W.RB + 380, W.RB - 120, r)); }
export const zoneOfIsle = (x, z) => ZP[zoneIdx(x, z)];

// light: how much a lit lighthouse has pushed the dark back around a point (the god's land answers to all seven)
export function lightAt(x, z) { let m = 0; for (let i = 0; i < 7; i++) { const t = W.litT[i]; if (t <= 0) continue; const L = W.lh[i], d = Math.hypot(x - L.x, z - L.z) / LIGHT_R; m = Math.max(m, t * (1 - ss(.55, 1, d))); }
  if (W.godT > 0) m = Math.max(m, W.godT * (1 - ss(W.RB + 200, W.RB + 700, rel(x, z).r))); return m; }
export const liftAt = (x, z) => LIFT * lightAt(x, z);
export const gateOpen = k => k !== 1 || W.lit.size >= 7;   // the only wall is around the god's land; sector entries wait for ship tiers
export const nextLH = (x, z) => { let b = -1, bd = 1e9; for (let i = 0; i < 7; i++) if (!W.lit.has(i)) { const d = Math.hypot(W.lh[i].x - x, W.lh[i].z - z); if (d < bd) { bd = d; b = i; } } return b; };
export function edgeK(x, z) { return ss(W.RW - 320, W.RW, rel(x, z).r); }

// —— save / load ——
export function loadSave(urlSeed) {
  let s = null; try { s = JSON.parse(localStorage.getItem('drift-world')); } catch (e) {}
  const q = urlSeed != null && urlSeed !== '' ? parseInt(urlSeed, 10) : NaN;
  if (!isNaN(q)) { if (s && s.seed === q) return s; return { seed: q, lit: [] }; }
  if (s && s.seed) return s;
  return { seed: 1 + Math.floor(Math.random() * 99998), lit: [] };
}
export function save() { try { localStorage.setItem('drift-world', JSON.stringify({ seed: W.seed, lit: [...W.lit] })); } catch (e) {} }

// —— the storm wall: a ring of dark cloud around the god's land, visible from far away ——
export function createWall(scene) {
  const mk = (sc, off, rad) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad, 170, 128, 1, true).translate(0, 83, 0), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide,
    uniforms: { uLk, t: { value: 0 }, flash: { value: 0 }, open: { value: 0 }, cam: { value: new THREE.Vector3() }, sc: { value: sc }, off: { value: off }, tint: { value: new THREE.Color('#ffffff') } },
    vertexShader: 'varying vec2 vUv; varying vec3 vW; void main(){ vUv=uv; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader: `${GLSL_LK} uniform float t,flash,open,sc,off; uniform vec3 cam,tint; varying vec2 vUv; varying vec3 vW;
      float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
      float fbm(vec2 p){float a=0.,w=.5;for(int i=0;i<5;i++){a+=n(p)*w;p*=2.03;w*=.5;}return a;}
      void main(){
        float ax=vUv.x*70.;
        vec2 p=vec2(ax*sc+off+t*.012*sc, vUv.y*2.2*sc);
        float c=fbm(p+vec2(0.,t*.04)), c2=fbm(p*2.4+vec2(t*.05,-t*.035)+3.7);
        float dens=c*.62+c2*.5;
        float prof=smoothstep(0.,.03,vUv.y)*(1.-smoothstep(.62,1.,vUv.y));
        float a=prof*smoothstep(.18,.55,dens+prof*.4);
        float d=length(vW.xz-cam.xz), far=1.-smoothstep(900.,3400.,d);
        a*=far*(1.-open)*.97;
        vec3 amb=mix(uLk[3].rgb,vec3(dot(uLk[3].rgb,vec3(.33))),.4); vec3 col=amb*mix(.10,.62,smoothstep(.3,.9,dens))*tint;
        col=mix(col,amb*.9,(1.-smoothstep(0.,.07,vUv.y))*.4);
        col+=vec3(.55,.65,1.)*flash*smoothstep(.35,1.,c2)*(.4+.6*vUv.y);
        col+=vec3(.9,.95,1.)*flash*pow(max(0.,1.-abs(fract(ax*.18+off)-.5)*14.),3.)*step(.5,fract(sin(floor(t*.5)+off)*91.7))*(.3+.7*vUv.y)*1.4;
        gl_FragColor=vec4(col,a);
      }` })); m.renderOrder = 3; m.frustumCulled = false; m.visible = false; scene.add(m); return m; };
  const a = mk(1, 0, W.RB), b = mk(.55, 7.3, W.RB + 45);
  return { a, b, update(t, cam, open, flash, vis) { for (const m of [a, b]) { m.visible = vis && open < .99; if (!m.visible) continue; m.position.set(W.C.x, -2, W.C.z); const u = m.material.uniforms; u.t.value = t; u.flash.value = flash; u.open.value = open; u.cam.value.copy(cam); } } };
}
