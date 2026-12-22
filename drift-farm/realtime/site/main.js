// 표류 농장 · 새벽 뗏목 실시간 장면
import * as THREE from 'three';
import { Waves, height } from './waves.js';
import * as SH from './shaders.js';
import { Hero } from './hero.js';
import { controls } from './controls.js';
const $ = id => document.getElementById(id), canvas = $('c'), Q = new URLSearchParams(location.search), TEST = Q.has('test');
const V3 = (x, y, z) => new THREE.Vector3(x, y, z), clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const fail = m => { $('msg').textContent = m; $('bar').hidden = true; };

// ---------- 불러오기 ----------
let got = 0, total = 16.8e6;
function unb64(t) { const s = atob(t), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a.buffer; }
async function load(url, as) {
  const r = await fetch('./' + url); if (!r.ok) throw Error(url + ' ' + r.status);
  const rd = r.body.getReader(), parts = []; for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; $('bar').firstChild.style.width = Math.min(97, got / total * 100) + '%'; }
  const b = new Blob(parts); return as === 'json' ? JSON.parse(await b.text()) : as === 'b64' ? unb64(await b.text()) : createImageBitmap(b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
}
async function main() {
  const R = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance', depth: false, stencil: false });
  const gl = R.getContext(); if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) return fail('이 기기의 브라우저는 필요한 그래픽 기능을 지원하지 않아요.');
  R.autoClear = false; R.toneMapping = THREE.NoToneMapping; R.outputColorSpace = THREE.LinearSRGBColorSpace; R.info.autoReset = false;
  const names = ['wood', 'soil', 'planter', 'bucket', 'crate', 'weed', 'lantern', 'boulder'], sky = R.capabilities.maxTextureSize >= 8192 ? 'sky' : 'sky4k';
  const tex = {}, jobs = []; for (const n of names) for (const k of 'dnr') jobs.push(`${n}_${k}`); jobs.push(sky, 'lm_sky', 'lm_mix', 'agx');
  const HT = ['cloth_d', 'cloth_n', 'skin_d', 'shoes_d', 'shoes_n', 'eyes_d', 'hair_d', 'brow_d', 'lash_d', 'straw_d', 'straw_n', 'weave_d', 'weave_n'].map(n => 'h_' + n); jobs.push(...HT);
  const [toc, bin, htoc, hbin] = await Promise.all([load('raft.json', 'json'), load('raft.txt', 'b64'), load('hero.json', 'json'), load('hero.txt', 'b64'), ...jobs.map(async n => {
    const im = await load(`tex/${n}.${n === 'agx' ? 'png' : 'webp'}`), t = new THREE.Texture(im); t.flipY = false; t.wrapS = t.wrapT = THREE.RepeatWrapping;
    const flat = n === sky || n === 'agx'; t.generateMipmaps = !flat; t.minFilter = flat ? THREE.LinearFilter : THREE.LinearMipmapLinearFilter; t.colorSpace = n.endsWith('_d') ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = flat || n.startsWith('lm') ? 1 : 8; if (n === sky || n === 'agx') t.wrapT = THREE.ClampToEdgeWrapping; t.needsUpdate = true; tex[n] = t; })]);

  // ---------- 공용 값 ----------
  const U = { uSky: { value: tex[sky] }, uEnv: { value: null }, uSH: { value: toc.sh.map(c => V3(...c)) }, uLampW: { value: V3(1.08, 1, .41) }, uFlick: { value: 1 }, uTime: { value: 0 }, uHero: { value: new THREE.Vector4(0, 0, 0, 0) }, uFeet: { value: [V3(0, 0, 0), V3(0, 0, 0)] } };
  const quad = new THREE.PlaneGeometry(2, 2), qcam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), qs = new THREE.Scene(), qm = new THREE.Mesh(quad); qm.frustumCulled = false; qs.add(qm);
  const mat = (vs, fs, u, o = {}) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: vs, fragmentShader: fs, uniforms: u, ...o });
  const pass = (m, rt, face = 0) => { qm.material = m; R.setRenderTarget(rt, face); R.render(qs, qcam); };
  const HF = { type: THREE.HalfFloatType, format: THREE.RGBAFormat };
  { // 하늘 큐브맵은 처음 한 번만
    const rt = new THREE.WebGLCubeRenderTarget(512, { ...HF, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false }), m = mat(SH.QUAD_VS, SH.CUBE_FS, { ...U, uEnv: { value: null }, uFace: { value: 0 } }, { depthTest: false, depthWrite: false });
    for (let i = 0; i < 6; i++) { m.uniforms.uFace.value = i; pass(m, rt, i); } U.uEnv.value = rt.texture;
  }

  // ---------- 뗏목 ----------
  const scene = new THREE.Scene(), raft = new THREE.Group(), hang = new THREE.Group(), far = new THREE.Group(); scene.add(raft, far); raft.add(hang); scene.matrixWorldAutoUpdate = true;
  const HANG = V3(1.08, 1.31, .41), FL = V3(1.08, 1.005, .41); hang.position.copy(HANG);
  const uClip = { value: -99 }, uRaftInv = { value: new THREE.Matrix3() }, T8 = { uint8: Uint8Array, int8: Int8Array, uint16: Uint16Array, uint32: Uint32Array, float32: Float32Array };
  const view = ([o, n, t]) => new T8[t](bin, o, n), hview = ([o, n, t]) => new T8[t](hbin, o, n), uRaftM = { value: new THREE.Matrix4() };
  const SPEC = {
    wood: ['wood', { WET: 1, DECK: 1 }, [1.05, .93, .8], 1.2], pole: ['wood', { WET: 1 }, [.72, .60, .48], 1.7], soil: ['soil', {}, [.45, .4, .36], 1.5], planter: ['planter', {}], bucket: ['bucket', {}], crate: ['crate', {}],
    weed: ['weed', { LEAF: 1 }], lantern: ['lantern', { METAL: 1 }], rope: [null, { ROPE: 1 }], ropeH: [null, { ROPE: 1 }], boulder: ['boulder', { FAR: 1 }], tower: [null, { TOWER: 1, FAR: 1 }], glass: [null, {}],
  };
  let glass;
  for (const [k, m] of Object.entries(toc.meshes)) {
    const [t, defs, tint = [1, 1, 1], ns = 1] = SPEC[k], g = new THREE.BufferGeometry(), at = (n, a, c) => g.setAttribute(n, new THREE.BufferAttribute(view(a), c, true));
    at('pos', m.pos, 4); at('nor', m.nor, 4); if (m.uv) at('uvq', m.uv, 2); if (m.uv1) at('uv1', m.uv1, 2); else { at('bake', m.bake, 4); at('lampv', m.lamp, 4); }
    g.setIndex(new THREE.BufferAttribute(view(m.idx), 1)); g.boundingSphere = new THREE.Sphere(V3(0, 0, 0), 1e5);
    const swing = k === 'lantern' || k === 'glass' || k === 'ropeH', D = { ...defs }; if (m.uv1) D.UV1 = 1;
    const u = { ...U, uLo: { value: V3(...m.lo) }, uSize: { value: V3(...m.size) }, uUvX: { value: new THREE.Vector4(...(m.uvX || [0, 0, 1, 1])) }, uUv1X: { value: new THREE.Vector4(...(m.uv1X || [0, 0, 1, 1])) }, uNM: { value: new THREE.Matrix3() }, uD: { value: tex[t + '_d'] || null }, uN: { value: tex[t + '_n'] || null }, uR: { value: tex[t + '_r'] || null }, uTint: { value: V3(...tint) }, uNs: { value: ns }, uClip, uRaftInv, uLmSky: { value: tex.lm_sky }, uLmMix: { value: tex.lm_mix }, uLampTint: { value: V3(...toc.lampTint) } };
    const M = k === 'glass' ? mat(SH.OBJ_VS, SH.GLASS_FS, u, { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }) : mat(SH.OBJ_VS, SH.OBJ_FS, u, { defines: D, side: k === 'weed' ? THREE.DoubleSide : THREE.FrontSide });
    const o = new THREE.Mesh(g, M); o.frustumCulled = false; (swing ? hang : k === 'boulder' || k === 'tower' ? far : raft).add(o); if (swing) o.position.copy(HANG).negate();
    o.renderOrder = k === 'glass' ? 10 : { wood: 2, pole: 1 }[k] || 0; o.onBeforeRender = () => { u.uNM.value.setFromMatrix4(o.matrixWorld); M.uniformsNeedUpdate = true; }; if (k === 'glass') glass = o;
  }
  const add1 = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor };
  const glow = (fs, c, s, extra = {}) => { const o = new THREE.Mesh(quad, mat(SH.GLOW_VS, fs, { ...U, uC: { value: c }, uS: { value: new THREE.Vector2(...s) }, ...extra }, add1)); o.frustumCulled = false; return o; };
  // ---------- 주인공과 노 ----------
  const dyn = (t, defs = {}, o = {}) => mat(SH.DYN_VS, SH.DYN_FS, { ...U, uRaftM, uClip, uNM: { value: new THREE.Matrix3() }, uD: { value: tex[t + '_d'] || tex.h_weave_d }, uN: { value: tex[t + '_n'] || null }, uTint: { value: V3(...(o.tint || [1, 1, 1])) }, uNs: { value: o.ns || 1 }, uRough: { value: o.rough || .7 } }, { defines: tex[t + '_n'] ? { ...defs, NMAP: 1 } : defs, side: THREE.DoubleSide, alphaToCoverage: !!defs.CUT });
  const HM = { body: ['h_skin', { SKIN: 1 }, { rough: .52, tint: [.74, .70, .66] }], cloth: ['h_cloth', { CLOTH: 1 }, { rough: .88, ns: 1.2 }], shoes: ['h_shoes', {}, { rough: .55, tint: [.55, .5, .48] }], hair: ['h_hair', { CUT: 1 }, { rough: .55, tint: [.20, .17, .15] }], eyes: ['h_eyes', {}, { rough: .12 }], brow: ['h_brow', { CUT: 1 }, { rough: .8 }], lash: ['h_lash', { CUT: 1 }, { rough: .8 }], hat: ['h_straw', { CLOTH: 1 }, { rough: .72, ns: 1.3 }], band: ['h_weave', {}, { rough: .7, tint: [.05, .032, .022] }], scarf: ['h_weave', { CLOTH: 1 }, { rough: .85, tint: [.52, .022, .018], ns: .6 }] };
  const hero = new Hero(htoc, hview, k => dyn(...HM[k])); raft.add(hero.group);
  // 노: 뒤쪽 말뚝에 걸고 좌우로 저어 나아간다
  const PIN = V3(.70, .50, 1.36), OE = .47, oar = { on: 0, yaw: Math.PI / 2 + .34, push: 0, twist: .10, phase: 0, amp: 0, grab: 0, hand: { l: V3(0, 0, 0), r: V3(0, 0, 0) } };
  function rod(rings, uvs, seg = 14) { const p = [], n = [], u = [], ix = []; rings.forEach(([y, a, b], j) => { for (let i = 0; i <= seg; i++) { const t = i / seg * 6.28318, c = Math.cos(t), s = Math.sin(t); p.push(a * c, y, b * s); const l = Math.hypot(c / a, s / b); n.push(c / a / l, 0, s / b / l, .92); u.push(i / seg * uvs[0], y * uvs[1]); } if (j) for (let i = 0; i < seg; i++) { const q = (j - 1) * (seg + 1) + i, r = q + seg + 1; ix.push(q, r, q + 1, q + 1, r, r + 1); } }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('nor', new THREE.Float32BufferAttribute(n, 4)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(ix); return g; }
  const solid = (g, m, par) => { const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.onBeforeRender = () => { m.uniforms.uNM.value.setFromMatrix4(o.matrixWorld); m.uniformsNeedUpdate = true; }; par.add(o); return o; };
  tex.oar_d = tex.wood_d; tex.oar_n = tex.wood_n; const mOar = () => dyn('oar', { WOODY: 1 }, { rough: .55, tint: [.85, .70, .55], ns: 1.2 });
  const oarM = solid(rod([[-2.06, .002, .002], [-2.055, .05, .009], [-1.97, .068, .012], [-1.6, .066, .013], [-1.2, .052, .015], [-1.02, .028, .022], [-.8, .024, .024], [0, .0245, .0245], [.7, .021, .021], [1.36, .019, .019], [1.40, .021, .021], [1.44, .019, .019], [1.445, .002, .002]], [.12, .55], 16), mOar(), raft); oarM.position.copy(PIN);
  const post = solid(rod([[-.45, .034, .034], [.02, .031, .031], [.065, .026, .026], [.07, .002, .002]], [.15, .6], 12), mOar(), raft); post.position.set(PIN.x + .052, PIN.y - .02, PIN.z);
  const cord = []; for (let i = 0; i <= 90; i++) { const a = i / 90 * 6.283 * 5; cord.push(V3(.026 + .062 * Math.cos(a), (i / 90 - .5) * .05 + .012 * Math.sin(a), .040 * Math.sin(a))); } const cg = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(cord), 200, .0062, 6), cn = cg.attributes.normal, c4 = new Float32Array(cn.count * 4); for (let i = 0; i < cn.count; i++) c4.set([cn.getX(i), cn.getY(i), cn.getZ(i), .7], i * 4); cg.setAttribute('nor', new THREE.BufferAttribute(c4, 4)); solid(cg, dyn('h_weave', { CLOTH: 1 }, { rough: .85, tint: [.36, .27, .16] }), raft).position.copy(PIN);

  // ---------- 물살 ----------
  const RN = 256, RS = 24, ripT = [0, 1].map(() => new THREE.WebGLRenderTarget(RN, RN, { ...HF, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter })), uRip = { value: ripT[0].texture }, uRipX = { value: new THREE.Vector4(0, 0, 1 / RS, RN) };
  const mRip = mat(SH.QUAD_VS, SH.RIP_FS, { tex: { value: null }, uShift: { value: new THREE.Vector2() }, uC: { value: new THREE.Vector4(0, 0, RS, .11) }, uR0: { value: new THREE.Vector4(0, 0, 1, 0) }, uR1: { value: new THREE.Vector4(0, 0, 1, 0) }, uSpl: { value: new THREE.Vector4() }, uN: { value: RN } }, { depthTest: false, depthWrite: false }); let ripAcc = 0;
  for (const r of ripT) { R.setRenderTarget(r); R.setClearColor(0, 0); R.clear(); }
  function ripple(dt) {
    ripAcc = Math.min(ripAcc + dt, .05); const n = Math.floor(ripAcc * 60); ripAcc -= n / 60; if (!n) return; const u = mRip.uniforms, dx = RS / RN, a = u.uR1.value.clone(), b = new THREE.Vector4(boat.x, boat.z, Math.cos(boat.yaw), Math.sin(boat.yaw));
    for (let i = 1; i <= n; i++) { u.uR0.value.copy(u.uR1.value); u.uR1.value.lerpVectors(a, b, i / n); const cx = Math.round(u.uR1.value.x / dx) * dx, cz = Math.round(u.uR1.value.y / dx) * dx; u.uShift.value.set((cx - uRipX.value.x) / RS, (cz - uRipX.value.y) / RS); uRipX.value.x = cx; uRipX.value.y = cz; u.uC.value.set(cx, cz, RS, .11); u.tex.value = ripT[0].texture; pass(mRip, ripT[1]); ripT.reverse(); }
    uRip.value = ripT[0].texture;
  }

  const uBeam = { value: 0 }, flame = glow(SH.FLAME_FS, U.uLampW.value, [.034, .042]); flame.renderOrder = 9; scene.add(flame);
  const BE = V3(-62, 20.9, -207.2), beacon = glow(SH.BEACON_FS, BE, [6, 6], { uBeam }); beacon.renderOrder = 11; scene.add(beacon);

  // ---------- 바다 ----------
  const waves = new Waves(R, 256), NA = 230, NR = 400, R0 = .35, R1 = 4000, grow = (R1 / R0) ** (1 / (NR - 1));
  const uSea = { ...U, uPlane: { value: new THREE.Vector4() }, uRaft: { value: new THREE.Vector4(0, 0, 1, 0) }, uDisp: { value: waves.rt.slice(0, 3).map(r => r.textures[0]) }, uSl: { value: waves.rt.map(r => r.textures[1]) }, uYaw: { value: 0 }, uHalf: { value: 1 }, uGrow: { value: grow - 1 }, uRefl: { value: null }, uReflVP: { value: new THREE.Matrix4() }, uReflLod: { value: 0 }, uBeacon: { value: BE }, uBeaconI: { value: 0 }, uRip, uRipX };
  const sg = new THREE.BufferGeometry(); { const a = new Float32Array(NA * NR * 2), ix = new Uint32Array((NA - 1) * (NR - 1) * 6); let p = 0; for (let j = 0; j < NR; j++) for (let i = 0; i < NA; i++) { a[p++] = i / (NA - 1) * 2 - 1; a[p++] = R0 * grow ** j; } p = 0; for (let j = 0; j < NR - 1; j++) for (let i = 0; i < NA - 1; i++) { const q = j * NA + i; ix.set([q, q + NA, q + 1, q + 1, q + NA, q + NA + 1], p); p += 6; } sg.setAttribute('fan', new THREE.BufferAttribute(a, 2)); sg.setIndex(new THREE.BufferAttribute(ix, 1)); }
  const sea = new THREE.Mesh(sg, mat(SH.SEA_VS, SH.SEA_FS, uSea, { side: THREE.DoubleSide })); sea.frustumCulled = false; sea.renderOrder = 5; scene.add(sea);
  const uInvVP = { value: new THREE.Matrix4() }, skyM = new THREE.Mesh(quad, mat(SH.SKY_VS, SH.SKY_FS, { ...U, uInvVP }, { depthWrite: false, depthFunc: THREE.LessEqualDepth })); skyM.frustumCulled = false; skyM.renderOrder = 6; scene.add(skyM);

  // ---------- 화면 버퍼 ----------
  let main, refl, bl = [], W = 0, H = 0, scale = 1; const MAXPX = 3.4e6;
  function resize() {
    const cw = innerWidth, ch = innerHeight, dpr = Math.min(devicePixelRatio || 1, 3), cap = Math.min(1, Math.sqrt(MAXPX / (cw * ch * dpr * dpr)));
    W = Math.max(2, Math.round(cw * dpr * cap * scale)); H = Math.max(2, Math.round(ch * dpr * cap * scale)); R.setPixelRatio(1); R.setSize(W, H, false);
    [main, refl, ...bl].forEach(t => t && t.dispose()); bl = [];
    main = new THREE.WebGLRenderTarget(W, H, { ...HF, samples: 4, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    refl = new THREE.WebGLRenderTarget(W >> 1, H >> 1, { ...HF, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter }); uSea.uRefl.value = refl.texture;
    for (let i = 0, w = W, h = H; i < 6 && h > 12; i++) { w >>= 1; h >>= 1; bl.push(new THREE.WebGLRenderTarget(w, h, { ...HF, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter })); }
    cam.aspect = cw / ch;
    // 가로는 기준 화면의 화각, 세로는 뗏목이 다 들어오게 넓힌다
    const a = cam.aspect; cam.fov = a >= 1.6 ? 36.1 : 2 * Math.atan(Math.tan(.315) * Math.max(1, Math.min(1.75, 1.6 / a))) * 57.29578; cam.updateProjectionMatrix();
  }
  const cam = new THREE.PerspectiveCamera(36, 1, .08, 6000), vcam = new THREE.PerspectiveCamera(); cam.matrixAutoUpdate = true;
  const none = { depthTest: false, depthWrite: false }, mDown = mat(SH.QUAD_VS, SH.DOWN_FS, { tex: { value: null }, px: { value: new THREE.Vector2() }, first: { value: 0 } }, none), mUp = mat(SH.QUAD_VS, SH.UP_FS, { tex: { value: null }, px: { value: new THREE.Vector2() }, k: { value: 1 } }, { ...none, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }), mFin = mat(SH.QUAD_VS, SH.FINAL_FS, { tex: { value: null }, bloom: { value: null }, lut: { value: tex.agx }, uTime: U.uTime, uAspect: { value: 1 }, uRes: { value: new THREE.Vector2() } }, none);
  resize(); let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(resize, 120); });

  // ---------- 카메라 조작 ----------
  const TG = V3(.12, .62, -.4), tg = TG.clone(), base = V3(-.95, 1.62, 5.7).sub(TG), sp = new THREE.Spherical().setFromVector3(base), cur = { th: sp.theta, ph: sp.phi, r: sp.radius }, to = { ...cur }; let vth = 0, vph = 0, lastTouch = -99, camYaw = 0, follow = 0, moved = false;
  if (innerWidth < innerHeight) cur.r = to.r = sp.radius * 1.4;
  const pts = new Map(); let pinch = 0;
  canvas.addEventListener('pointerdown', e => { try { canvas.setPointerCapture(e.pointerId); } catch {} pts.set(e.pointerId, [e.clientX, e.clientY]); vth = vph = pinch = 0; });
  canvas.addEventListener('pointermove', e => { const p = pts.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; p[0] = e.clientX; p[1] = e.clientY; const k = 2.6 / Math.min(innerWidth, innerHeight);
    if (pts.size === 1) { lastTouch = e.timeStamp; vth = -dx * k; vph = -dy * k * .7; to.th += vth; to.ph += vph; } else { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) to.r *= pinch / d; pinch = d; } });
  const up = e => { if (e.timeStamp - lastTouch > 70) vth = vph = 0; pts.delete(e.pointerId); pinch = 0; }; canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', e => { e.preventDefault(); to.r *= Math.exp(e.deltaY * .001); }, { passive: false }); addEventListener('contextmenu', e => e.preventDefault());

  // ---------- 한 프레임 ----------
  const pose = { h: 0, ax: 0, az: 0, lx: 0, lz: 0, vh: 0, vx: 0, vz: 0, init: false }, sw = { x: 0, z: 0, vx: 0, vz: 0 }, S = []; for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) S.push([i * .7, j * .7]);
  // 몰기와 걷기. mode: walk | row
  const boat = { x: 0, z: 0, yaw: 0, vx: 0, vz: 0, w: 0 }, inp = controls(TEST), want = V3(0, 0, 0), STAND = V3(.40, 0, .30); let mode = 'walk', auto = 0;
  // 부딪히는 것: 원 [x, z, 반지름], 상자 [x, z, 반폭x, 반폭z, 회전]
  const CIR = [[.425, -.615, .19], [-.02, .62, .19], [1.36, .40, .06], [1.08, .41, .10], [.76, 1.36, .06], [.71, .14, .10], [.71, .40, .08]], BOX = [[-.52, -.12, .53, .235, .16], [.98, -.42, .36, .19, -.35], [.70, .78, .03, .60, 0]], RAD = .15;
  const ground = (x, z, w) => { let g = .100; for (const bz of [-.98, 1.02]) g = Math.max(g, .100 + .088 * (1 - clamp((Math.abs(z - bz) - .045) / w, 0, 1))); return g; };
  function solve(p) {
    for (let k = 0; k < 3; k++) {
      for (const [x, z, r] of CIR) { if (mode === 'row' && x === .71) continue; const dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz) || 1e-3, m = r + RAD; if (d < m) { p.x = x + dx / d * m; p.z = z + dz / d * m; } }
      for (const [x, z, hx, hz, a] of BOX) { if (mode === 'row' && z === .78) continue; const c = Math.cos(a), s = Math.sin(a), dx = p.x - x, dz = p.z - z, lx = c * dx - s * dz, lz = s * dx + c * dz, cx = clamp(lx, -hx, hx), cz = clamp(lz, -hz, hz); let ex = lx - cx, ez = lz - cz, d = Math.hypot(ex, ez); if (d >= RAD) continue; if (d < 1e-4) { const px = hx - Math.abs(lx), pz = hz - Math.abs(lz); if (px < pz) { ex = Math.sign(lx) || 1; ez = 0; d = -px; } else { ex = 0; ez = Math.sign(lz) || 1; d = -pz; } } else { ex /= d; ez /= d; } const m = RAD - d, nx = lx + ex * m, nz = lz + ez * m; p.x = x + c * nx + s * nz; p.z = z - s * nx + c * nz; }
      p.x = clamp(p.x, -1.30, 1.30); p.z = clamp(p.z, -1.36, 1.36);
    }
  }
  function toggle() { if (mode === 'walk') { mode = 'row'; auto = 0; to.th = Math.round((to.th) / 6.28318) * 6.28318 - .10; to.ph = 1.41; to.r = innerWidth < innerHeight ? 9.6 : 7.2; } else mode = 'walk'; moved = true; inp.mode(mode); }
  inp.onToggle = toggle;
  function sail(t, dt) {
    const rowing = mode === 'row' && hero.row > .6, jx = rowing ? inp.x : 0, jy = rowing ? inp.y : 0, go = Math.min(1, Math.hypot(jx * .8, jy)); if (go > .05 && !moved) moved = true;
    oar.amp += (go - oar.amp) * damp(go > oar.amp ? 3 : 2, dt); oar.phase += dt * 6.28318 * (.42 + .30 * oar.amp) * (go > .03 || oar.amp > .06 ? 1 : 0);
    const c = Math.cos(boat.yaw), s = Math.sin(boat.yaw), stroke = .55 + .9 * Math.cos(oar.phase) ** 2, thr = (jy > 0 ? jy : jy * .45) * 1.05 * stroke, f = -(boat.vx * s + boat.vz * c), l = boat.vx * c - boat.vz * s;
    const nf = f + (thr - f * .34 - f * Math.abs(f) * .10) * dt, nl = l * Math.exp(-1.5 * dt); boat.vx = -s * nf + c * nl; boat.vz = -c * nf - s * nl; boat.w += ((-jx * (.30 + .12 * clamp(nf, 0, 1)) * (jy < -.2 ? -1 : 1)) * (.6 + .8 * Math.cos(oar.phase) ** 2) - boat.w) * damp(1.3, dt);
    boat.yaw += boat.w * dt; boat.x += boat.vx * dt; boat.z += boat.vz * dt;
    // 등대 바위에는 올라타지 않는다
    { const dx = (boat.x + 61) / 30, dz = (boat.z + 211) / 15, d = Math.hypot(dx, dz); if (d < 1) { boat.x = -61 + dx / d * 30; boat.z = -211 + dz / d * 15; const nx = dx / d, nz = dz / d, vn = boat.vx * nx + boat.vz * nz; if (vn < 0) { boat.vx -= nx * vn; boat.vz -= nz * vn; } } }
  }
  function people(t, dt) {
    const c = Math.cos(cur.th), s = Math.sin(cur.th); let near = false; want.set(0, 0, 0);
    if (mode === 'walk') { const m = Math.hypot(inp.x, inp.y); if (m > .08) { moved = true; const v = Math.min(1, m) * 1.15 / m; want.set((c * inp.x - s * inp.y) * v, 0, (-s * inp.x - c * inp.y) * v); } }
    else { auto += dt; const dx = STAND.x - hero.pos.x, dz = STAND.z - hero.pos.z, d = Math.hypot(dx, dz); near = d < .10; if (!near) { const v = Math.min(1, d * 3.5) / d; want.set(dx * v, 0, dz * v); if (hero.pos.z < -.35 && Math.abs(hero.pos.x) < 1.2) { const side = hero.pos.x < .1 ? -1.28 : .1; want.set(hero.pos.x < .1 ? -1 : (.13 - hero.pos.x) * 3, 0, Math.abs(hero.pos.x - (hero.pos.x < .1 ? -1.25 : .13)) < .1 ? 1 : .15); } if (auto > 3.5) { const k = damp(3, dt); hero.pos.x += dx * k; hero.pos.z += dz * k; want.multiplyScalar(.3); } } }
    oar.on += ((mode === 'row' && near ? 1 : mode === 'row' && oar.on > .5 ? 1 : 0) - oar.on) * 1; if (oar.on > .5 && !near) { hero.pos.x += (STAND.x - hero.pos.x) * damp(6, dt); hero.pos.z += (STAND.z - hero.pos.z) * damp(6, dt); want.set(0, 0, 0); }
    oar.push = Math.sin(oar.phase) * oar.amp; const a = .135 * oar.push + .02 * Math.sin(t * .9) * (1 - oar.amp), ce = Math.cos(OE), se = Math.sin(OE), d = dirO.set(Math.sin(a) * ce, se + .010 * Math.cos(oar.phase * 2) * oar.amp, -Math.cos(a) * ce).normalize();
    oarM.quaternion.setFromUnitVectors(UP, d).multiply(qRoll.setFromAxisAngle(UP, .55 * Math.cos(oar.phase) * oar.amp)); oar.dir = d; oar.hand.l.copy(PIN).addScaledVector(d, 1.33); oar.hand.r.copy(PIN).addScaledVector(d, 1.05);
    hero.look += ((mode === 'row' && oar.on > .5 ? .62 : .32 * Math.sin(t * .31) * Math.sin(t * .17 + 1)) - hero.look) * damp(2.5, dt); 
    // 흔들리는 갑판에서 몸을 반대로 기울여 선다
    const ly = hero.yaw, tx = -Math.atan(pose.lz), tz = Math.atan(pose.lx), hc = Math.cos(ly), hs = Math.sin(ly); hero.lean = { x: -(hc * tx - hs * tz) * .8, z: -(hs * tx + hc * tz) * .8 };
    hero.update(dt, t, want, ground, oar); const bx = hero.pos.x, bz = hero.pos.z; solve(hero.pos); if (Math.hypot(hero.pos.x - bx, hero.pos.z - bz) > 1e-4) { const nx = hero.pos.x - bx, nz = hero.pos.z - bz, l = Math.hypot(nx, nz), v = (hero.vel.x * nx + hero.vel.z * nz) / l; if (v < 0) { hero.vel.x -= nx / l * v; hero.vel.z -= nz / l * v; } }
    U.uHero.value.set(hero.pos.x, hero.pos.z, -hero.yaw, 0); hero.feet.forEach((f, i) => U.uFeet.value[i].set(f.p.x + Math.sin(f.yaw) * .05, f.y, f.p.z + Math.cos(f.yaw) * .05));
  }
  const dirO = V3(0, 1, 0), UP = V3(0, 1, 0), qRoll = new THREE.Quaternion(), qT = new THREE.Quaternion(), damp = (k, dt) => 1 - Math.exp(-k * dt);
  function physics(t, dt) {
    sail(t, dt); const c = Math.cos(boat.yaw), s = Math.sin(boat.yaw);
    let h = 0, lx = 0, lz = 0, q = 0; for (const [x, z] of S) { const y = height(boat.x + c * x + s * z, boat.z - s * x + c * z, t); h += y; lx += y * x; lz += y * z; q += x * x; } h /= S.length; lx /= q; lz /= q;
    lz += clamp((boat.vx * s + boat.vz * c) * .012, -.03, .03);                                 // 나아가면 앞이 살짝 들린다
    if (!pose.init) { Object.assign(pose, { h, lx: lx * .7, lz: lz * .7, init: true }); }
    const n = Math.max(1, Math.ceil(dt / .008)), d = dt / n, pvx = pose.vx, pvz = pose.vz;
    for (let i = 0; i < n; i++) { pose.vh += ((h - pose.h) * 60 - pose.vh * 11) * d; pose.h += pose.vh * d; pose.vx += ((lx * .7 - pose.lx) * 45 - pose.vx * 9) * d; pose.lx += pose.vx * d; pose.vz += ((lz * .7 - pose.lz) * 45 - pose.vz * 9) * d; pose.lz += pose.vz * d;
      sw.vx += (-(sw.x) * 26 - sw.vx * .55 + (pose.vx - pvx) / Math.max(dt, .004) * .9 * .35) * d; sw.vz += (-(sw.z) * 26 - sw.vz * .55 + (pose.vz - pvz) / Math.max(dt, .004) * .9 * .35) * d; sw.x = clamp(sw.x + sw.vx * d, -.35, .35); sw.z = clamp(sw.z + sw.vz * d, -.35, .35); }
    pose.ax = c * pose.lx + s * pose.lz; pose.az = -s * pose.lx + c * pose.lz;
    raft.position.set(boat.x, pose.h - .02, boat.z); raft.quaternion.setFromAxisAngle(UP, boat.yaw).multiply(qT.setFromEuler(eT.set(-Math.atan(pose.lz), 0, Math.atan(pose.lx), 'XYZ')));
    hang.rotation.set(Math.atan(pose.lz) - sw.z + .012 * Math.sin(t * 2.2), 0, -Math.atan(pose.lx) + sw.x + .014 * Math.sin(t * 1.9 + 1));
    people(t, dt); ripple(dt);
  }
  const eT = new THREE.Euler();
  const m4 = new THREE.Matrix4(), fwd = V3(0, 0, 0), look = V3(0, 0, 0), c3 = V3(0, 0, 0);
  function aim(t, dt) {
    if (!pts.size) { to.th += vth; to.ph += vph; const k = Math.exp(-dt * 9); vth *= k; vph *= k; }
    to.ph = clamp(to.ph, .82, 1.50); to.r = clamp(to.r, 2.6, 13); const k = 1 - Math.exp(-dt * 9); cur.th += (to.th - cur.th) * k; cur.ph += (to.ph - cur.ph) * k; cur.r += (to.r - cur.r) * k;
    follow += ((moved ? 1 : 0) - follow) * damp(1.6, dt); camYaw += (boat.yaw - camYaw) * damp(1.8, dt); { const w = mode === 'row' ? .35 : .72, hx = TG.x + (hero.pos.x - TG.x) * w * follow, hz = TG.z + (hero.pos.z - TG.z) * w * follow, hy = TG.y + (1.02 - TG.y) * follow, e = damp(4, dt); tg.x += (hx - tg.x) * e; tg.z += (hz - tg.z) * e; tg.y += (hy - tg.y) * e; }
    { const c = Math.cos(boat.yaw), s = Math.sin(boat.yaw); look.set(boat.x + c * tg.x + s * tg.z, tg.y + .01 * Math.sin(t * 1.3) + pose.h * .35, boat.z - s * tg.x + c * tg.z); }
    cam.position.setFromSphericalCoords(cur.r, cur.ph, cur.th + camYaw).add(look); cam.position.x += .05 * Math.sin(t * .37); cam.position.y += .018 * Math.sin(t * 1.6) - pose.h * .10; cam.position.y = Math.max(cam.position.y, height(cam.position.x, cam.position.z, t) + .3);
    cam.up.set(0, 1, 0); cam.lookAt(look); cam.rotateZ(.006 * Math.sin(t * .9)); cam.updateMatrixWorld(); scene.updateMatrixWorld();
  }
  function frame(t, dt) {
    R.info.reset(); U.uTime.value = t; physics(t, dt); aim(t, dt);
    U.uLampW.value.copy(FL).sub(HANG).applyMatrix4(hang.matrixWorld); U.uFlick.value = 1 + .07 * Math.sin(t * 17) * Math.sin(t * 11.3) + .05 * Math.sin(t * 5.1 + Math.sin(t * 2.3) * 2); m4.copy(raft.matrixWorld).invert(); uRaftInv.value.setFromMatrix4(m4); uRaftM.value.copy(m4);
    const ph = t * .75 % 6.2832, beam = Math.pow(Math.max(0, Math.cos(ph)), 24); uBeam.value = beam; uSea.uBeaconI.value = 60 + 900 * beam;
    uSea.uPlane.value.set(pose.ax, pose.az, pose.h - pose.ax * boat.x - pose.az * boat.z, pose.h); uSea.uRaft.value.set(boat.x, boat.z, Math.cos(boat.yaw), Math.sin(boat.yaw)); { const y0 = PIN.y - pose.h - .02, L = PIN.y / Math.sin(OE), a = -.135 * oar.push, c = Math.cos(boat.yaw), s = Math.sin(boat.yaw), x = PIN.x + Math.sin(a) * L, z = PIN.z + Math.cos(a) * L; mRip.uniforms.uSpl.value.set(boat.x + c * x + s * z, boat.z - s * x + c * z, .0035 * oar.amp * Math.abs(Math.cos(oar.phase)), .035 * oar.amp * Math.abs(Math.cos(oar.phase))); } waves.update(t);
    // 바다 부채꼴이 화면 모서리를 다 덮게 한다
    cam.getWorldDirection(fwd); const yaw = Math.atan2(fwd.x, fwd.z); let half = 0; for (const x of [-1, 1]) for (const y of [-1, 1]) { c3.set(x, y, .5).unproject(cam).sub(cam.position); let a = Math.atan2(c3.x, c3.z) - yaw; a = Math.atan2(Math.sin(a), Math.cos(a)); half = Math.max(half, Math.abs(a)); } uSea.uYaw.value = yaw; uSea.uHalf.value = Math.min(3.1416, half * 1.04 + .10);
    // 1) 물에 비친 뗏목
    const py = pose.h - .0; vcam.projectionMatrix.copy(cam.projectionMatrix); vcam.projectionMatrixInverse.copy(cam.projectionMatrixInverse); vcam.position.set(cam.position.x, 2 * py - cam.position.y, cam.position.z); c3.copy(cam.position).add(fwd); c3.y = 2 * py - c3.y; vcam.up.set(0, -1, 0); vcam.lookAt(c3); vcam.up.set(0, 1, 0); vcam.updateMatrixWorld(); uSea.uReflVP.value.multiplyMatrices(vcam.projectionMatrix, vcam.matrixWorldInverse);
    uClip.value = pose.h - .03; sea.visible = skyM.visible = far.visible = beacon.visible = false; R.setRenderTarget(refl); R.setClearColor(0, 0); R.clear(); R.render(scene, vcam); uClip.value = -99; sea.visible = skyM.visible = far.visible = beacon.visible = true;
    // 2) 본 화면
    uInvVP.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).invert(); R.setRenderTarget(main); R.clear(); R.render(scene, cam);
    // 3) 번짐과 색
    let src = main; bl.forEach((b, i) => { mDown.uniforms.tex.value = src.texture; mDown.uniforms.px.value.set(1 / src.width, 1 / src.height); mDown.uniforms.first.value = i ? 0 : 1; pass(mDown, b); src = b; });
    for (let i = bl.length - 1; i > 0; i--) { mUp.uniforms.tex.value = bl[i].texture; mUp.uniforms.px.value.set(1 / bl[i].width, 1 / bl[i].height); mUp.uniforms.k.value = .8; pass(mUp, bl[i - 1]); }
    mFin.uniforms.tex.value = main.texture; mFin.uniforms.bloom.value = bl[0].texture; mFin.uniforms.uRes.value.set(W, H); pass(mFin, null);
  }
  mFin.fragmentShader = mFin.fragmentShader.replace('+texture(bloom,q).rgb', '+texture(bloom,q).rgb*.085');

  // ---------- 화질과 속도 ----------
  const LV = [['자동', 0], ['최고', 1], ['중간', .72], ['낮음', .5]]; let lv = 0, fpsT = 0, fpsN = 0, slow = 0, warm = 0, fps = 0, ups = 0, stable = 0;
  const label = () => { $('fps').textContent = `${Math.round(fps)} fps · ${W}×${H} · ${LV[lv][0]}`; };
  $('fps').onclick = () => { lv = (lv + 1) % LV.length; scale = LV[lv][1] || 1; slow = warm = stable = ups = 0; resize(); label(); };
  $('full').onclick = async () => { try { if (document.fullscreenElement) await document.exitFullscreen(); else { await document.documentElement.requestFullscreen(); try { await screen.orientation.lock('landscape'); } catch {} } } catch { $('full').hidden = true; } };
  if (!document.fullscreenEnabled) $('full').hidden = true;
  function tune() { // 0.5초마다
    if (++warm < 4 || lv) return;
    if (fps < 45) { slow++; stable = 0; } else { slow = 0; stable++; }
    if (slow >= 2 && scale > .45) { scale = Math.max(.45, scale * clamp(Math.sqrt(fps / 58), .7, .9)); slow = 0; warm = 1; resize(); }
    else if (stable > 24 && scale < 1 && ups < 2 && fps > 57) { ups++; scale = Math.min(1, scale * 1.12); stable = 0; warm = 1; resize(); }
  }
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); $('load').hidden = false; $('load').style.opacity = 1; fail('그래픽 메모리가 부족해 멈췄어요. 새로고침해 주세요.'); });
  if (TEST) { window.dbg = { sim: (t, dt) => { U.uTime.value = t; physics(t, dt); aim(t, dt); }, boat, hero, oar, inp, toggle, pose, frame, cur, to, R, cam, uSea, U, resize, setScale: s => { scale = s; resize(); }, THREE }; $('load').hidden = true; $('hud').hidden = true; window.ready = true; return; }
  frame(0, .016); $('bar').firstChild.style.width = '100%'; $('load').style.opacity = 0; $('load').style.pointerEvents = 'none'; setTimeout(() => { $('load').hidden = true; }, 1500);
  let last = performance.now(), T = 0; R.setAnimationLoop(now => {
    const raw = now - last; last = now; const dt = clamp(raw / 1000, .001, .05); T += dt; frame(T, dt);
    if (raw < 500) { fpsT += raw; fpsN++; } if (fpsT > 500) { fps = fpsN * 1000 / fpsT; fpsT = fpsN = 0; label(); tune(); }
  });
}
main().catch(e => { console.error(e); fail('불러오지 못했어요. 새로고침해 주세요.'); });
