// The fixed sea: seven lighthouse waters from the south to the last land in the north. A world seed moves the lighthouses inside their
// bands, reshapes the islands and the currents; the structure (south start, north goal, order and mood of the seven seas) stays.
// Sail time is the unit: ~1150 m between lighthouses is two to three minutes under sail.
import * as THREE from 'three';
import { h2 } from './px.js';

export const CH = 80;
const ss = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
const mb = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

export const LH_NAME = ['신호의 등대', '씨앗의 등대', '약손의 등대', '톱니의 등대', '번개의 등대', '키잡이의 등대', '잠든 이의 등대'];
export const LH_PART = ['통신탑', '종자 저장고', '의무실', '기관실', '동력부', '함교', '동면실'];
export const ZONE_NAME = ['잔잔한 바다', '푸른 해초밭', '독빛 해역', '암초 미로', '번개 폭풍', '검은 물길', '깊은 바다', '마지막 뭍의 바다'];
export const GATE_NAME = ['', '첫 번째 문', '해초밭의 끝', '독안개의 문', '암초의 문', '폭풍의 벽', '검은 물결의 문', '일곱 빛의 벽'];
// per-sea look: multipliers on the sky / water colour, fog thickness, sun, storm (lightning) amount, and how crowded / what kind the islands are
const ZP = [
  { sky: [1, 1, 1], sea: [1, 1, 1], fog: 1, sun: 1, storm: 0, dens: .38, mix: [.25, .5, .8] },
  { sky: [.95, 1.05, 1.06], sea: [.8, 1.12, 1.0], fog: .9, sun: 1.05, storm: 0, dens: .42, mix: [.3, .6, .9] },
  { sky: [.84, 1.12, .76], sea: [.76, 1.14, .66], fog: 1.9, sun: .85, storm: 0, dens: .34, mix: [.15, .3, .85] },
  { sky: [1.04, 1, .94], sea: [.92, 1.0, 1.06], fog: 1.15, sun: .95, storm: 0, dens: .6, mix: [.05, .1, .3], reef: true },
  { sky: [.36, .4, .55], sea: [.5, .62, .85], fog: 2.5, sun: .4, storm: 1, dens: .3, mix: [.1, .2, .4] },
  { sky: [.5, .4, .62], sea: [.45, .4, .66], fog: 2.0, sun: .65, storm: .25, dens: .36, mix: [.1, .3, .5] },
  { sky: [.66, .8, 1.12], sea: [.5, .72, 1.1], fog: 1.3, sun: .75, storm: 0, dens: .26, mix: [.4, .55, .7] },
  { sky: [1.12, 1.08, .98], sea: [1.0, 1.12, 1.1], fog: .6, sun: 1.2, storm: 0, dens: .3, mix: [.2, .5, .9] },
];
const LH_TYPE = ['meadow', 'meadow', 'forest', 'rocky', 'rocky', 'rocky', 'rocky'];
export const LIFT = .7, LIGHT_R = 650;

export const W = { seed: 0, ox: 0, oz: 0, lh: [], goal: null, gz: [], lm: new Map(), near: new Set(), lit: new Set(), litT: new Array(7).fill(0), xMax: 1900, zS: 450, zN: -9500, lastSave: 0 };
const key = (a, b) => a + ':' + b;

export function initWorld(seed, lit = []) {
  seed = (seed | 0) || 1; W.seed = seed;
  const r = mb(Math.imul(seed, 2654435761) ^ 0x9e3779b9);
  W.ox = Math.floor(r() * 90000) + 7; W.oz = Math.floor(r() * 90000) + 11;
  W.lh = []; let px = (r() - .5) * 500;
  for (let i = 0; i < 7; i++) { const dx = (r() - .5) * (i ? 1500 : 700), x = Math.max(-1150, Math.min(1150, px + dx)); px = x;
    W.lh.push({ i, x, z: -(1000 + i * 1150) + (r() - .5) * 140, R: 22, type: LH_TYPE[i], name: LH_NAME[i], part: LH_PART[i] }); }
  W.goal = { x: Math.max(-1000, Math.min(1000, W.lh[6].x + (r() - .5) * 700)), z: -8800 + (r() - .5) * 100, R: 40, type: 'forest', name: '마지막 뭍', goal: true };
  W.gz = [0]; for (let k = 1; k <= 6; k++) W.gz.push((W.lh[k - 1].z + W.lh[k].z) / 2); W.gz.push((W.lh[6].z + W.goal.z) / 2);
  W.lm.clear(); W.near.clear();
  for (const L of [...W.lh, W.goal]) { const a = Math.floor(L.x / CH), b = Math.floor(L.z / CH); W.lm.set(key(a, b), L); for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) if (u || v) W.near.add(key(a + u, b + v)); }
  W.lit = new Set(lit.filter(i => i >= 0 && i < 7)); W.litT = W.litT.map((_, i) => W.lit.has(i) ? 1 : 0);
}
export const lmAt = (cx, cz) => W.lm.get(key(cx, cz)) || null;
export const nearLM = (cx, cz) => W.near.has(key(cx, cz)) && !W.lm.has(key(cx, cz));

// zone as a fractional index (0 … 7): a smooth step across every gate
export function zoneF(z) { let f = 0; for (let k = 1; k <= 7; k++) f += ss(W.gz[k] + 170, W.gz[k] - 170, z); return f; }
export const zoneI = z => { let f = 0; for (let k = 1; k <= 7; k++) if (z < W.gz[k]) f = k; return f; };
export function zoneParam(f) { const i = Math.min(6, Math.floor(f)), u = f - i, a = ZP[i], b = ZP[i + 1], m = (p, q) => p + (q - p) * u;
  return { sky: a.sky.map((v, k) => m(v, b.sky[k])), sea: a.sea.map((v, k) => m(v, b.sea[k])), fog: m(a.fog, b.fog), sun: m(a.sun, b.sun), storm: m(a.storm, b.storm) }; }
export const zoneOfIsle = z => ZP[zoneI(z)];

// light: how much a lit lighthouse has pushed the dark back around a point
export function lightAt(x, z) { let m = 0; for (let i = 0; i < 7; i++) { const t = W.litT[i]; if (t <= 0) continue; const L = W.lh[i], d = Math.hypot(x - L.x, z - L.z) / LIGHT_R; m = Math.max(m, t * (1 - ss(.55, 1, d))); } return m; }
export const liftAt = (x, z) => LIFT * lightAt(x, z);
export const gateOpen = k => k <= 0 || (k < 7 ? W.lit.has(k - 1) : W.lit.size >= 7);
export const nextLH = () => { for (let i = 0; i < 7; i++) if (!W.lit.has(i)) return i; return -1; };
export function edgeK(x, z) { return Math.max(ss(W.xMax - 260, W.xMax, Math.abs(x)), ss(W.zS - 200, W.zS, z), ss(W.zN + 260, W.zN, z)); }

// —— save / load ——
export function loadSave(urlSeed) {
  let s = null; try { s = JSON.parse(localStorage.getItem('drift-world')); } catch (e) {}
  const q = urlSeed != null && urlSeed !== '' ? parseInt(urlSeed, 10) : NaN;
  if (!isNaN(q)) { if (s && s.seed === q) return s; return { seed: q, lit: [] }; }
  if (s && s.seed) return s;
  return { seed: 1 + Math.floor(Math.random() * 99998), lit: [] };
}
export function save() { try { localStorage.setItem('drift-world', JSON.stringify({ seed: W.seed, lit: [...W.lit] })); } catch (e) {} }

// —— the storm wall: a dark cloud curtain across the whole sea at a closed gate, visible from far away ——
export function createWall(scene) {
  const mk = (sc, off) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(3400, 170, 1, 1).translate(0, 83, 0), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide,
    uniforms: { t: { value: 0 }, flash: { value: 0 }, open: { value: 0 }, cam: { value: new THREE.Vector3() }, sc: { value: sc }, off: { value: off }, tint: { value: new THREE.Color('#ffffff') } },
    vertexShader: 'varying vec2 vUv; varying vec3 vW; void main(){ vUv=uv; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader: `uniform float t,flash,open,sc,off; uniform vec3 cam,tint; varying vec2 vUv; varying vec3 vW;
      float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
      float fbm(vec2 p){float a=0.,w=.5;for(int i=0;i<5;i++){a+=n(p)*w;p*=2.03;w*=.5;}return a;}
      void main(){
        vec2 p=vec2(vW.x*.0045*sc+off+t*.012*sc, vUv.y*2.2*sc);
        float c=fbm(p+vec2(0.,t*.04)), c2=fbm(p*2.4+vec2(t*.05,-t*.035)+3.7);
        float dens=c*.62+c2*.5;
        float prof=smoothstep(0.,.03,vUv.y)*(1.-smoothstep(.62,1.,vUv.y));
        float a=prof*smoothstep(.18,.55,dens+prof*.4);
        float d=abs(vW.z-cam.z), far=1.-smoothstep(700.,2600.,d);
        a*=far*(1.-open)*.97;
        vec3 col=mix(vec3(.012,.015,.035),vec3(.13,.14,.24),smoothstep(.3,.9,dens))*tint;
        col=mix(col,vec3(.30,.34,.46),(1.-smoothstep(0.,.07,vUv.y))*.4);   // sea mist at the foot of the wall
        col+=vec3(.55,.65,1.)*flash*smoothstep(.35,1.,c2)*(.4+.6*vUv.y);
        col+=vec3(.9,.95,1.)*flash*pow(max(0.,1.-abs(fract(vW.x*.0021+off)-.5)*14.),3.)*step(.5,fract(sin(floor(t*.5)+off)*91.7))*(.3+.7*vUv.y)*1.4;
        gl_FragColor=vec4(col,a);
      }` })); m.renderOrder = 3; m.frustumCulled = false; m.visible = false; scene.add(m); return m; };
  const a = mk(1, 0), b = mk(.55, 7.3);
  return { a, b, update(t, cam, z, open, flash, vis) { for (const m of [a, b]) { m.visible = vis && open < .99; if (!m.visible) continue; m.position.set(cam.x, -2, m === a ? z : z - 45); const u = m.material.uniforms; u.t.value = t; u.flash.value = flash; u.open.value = open; u.cam.value.copy(cam); } } };
}
