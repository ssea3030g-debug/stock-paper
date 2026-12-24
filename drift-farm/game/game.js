// Drift Farm prototype: endless dusk sea, a lashed log raft you steer, debris to net, islets and lighthouses streamed in chunks.
import * as THREE from 'three';
import { PX, ramp, hex, h2, fbm, texOf, rock, cobbles, woodPlanks, glow, billboard } from './px.js';
import { mat, mesh, box, crate, barrel } from './kit.js';
import { stars, particles, beamCard, flick } from './fx.js';
import { uLk, GLSL_LK, lk, setAniso, allPhotos, ready as lookReady } from './look.js';
import { createSky } from './sky.js';
import { createSea } from './sea.js';
import { Post } from './post.js';
import { makeCastaway } from './castaway.js';
import { isleAt, buildIsle, prof, groundAt, TYPE_LABEL, getMats, groundMats, setLit, isleLod } from './isle.js';
import { W as WRLD, initWorld, loadSave, save, createWall, zoneIdx, zoneBlend, lightAt, LIFT, LIGHT_R, gateOpen, nextLH, edgeK, LH_NAME, LH_PART, ZONE_NAME, GATE_NAME } from './world.js';
import { createAtmos } from './atmos.js';
import { createSites, siteIcon } from './sites.js';
import { createShip, ITEMS as SHIP_ITEMS, HULLS } from './ship.js';
import { SM, regrain as shipRegrain, swapIn as shipSwap, fitBox as shipFit, holderOf as shipHolder, only as shipOnly, cloneHeld as shipClone } from './shipmat.js';
{ const sv = loadSave(new URLSearchParams(location.search).get('seed')); initWorld(sv.seed, sv.lit); save(); }   // the fixed sea of this world
import { createIntro, loadShip } from './intro.js';
import { createProg } from './prog.js';
import { createPirates } from './pirates.js';

const $ = id => document.getElementById(id);
const cv = $('c');
const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: false, powerPreference: 'high-performance' });
setAniso(Math.min(16, renderer.capabilities.getMaxAnisotropy()));   // 톤매핑은 post.js가 맡는다
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
// 화질: 2 = 최고(기기 해상도·MSAA 계단 제거·부드러운 그림자), 1 = 고화질, 0 = 가볍게
let Q = 2;
try { const q = localStorage.getItem('drift-q'); Q = q === 'low' ? 0 : q === 'high' ? 1 : 2; } catch (e) {}
let HQ = Q > 0;
const camera = new THREE.PerspectiveCamera(50, 1, .3, 900);
let POST = null, INTRO = null;
function resize() {
  const w = innerWidth, h = innerHeight, cine = INTRO && (INTRO.active || INTRO.starting), target = cine || Q === 2 ? 1e9 : Q === 1 ? 960 : 400, pr = Math.max(.4, Math.min(devicePixelRatio, 2, target / w) * (window.__DR || 1));
  renderer.setPixelRatio(pr); renderer.setSize(w, h, false); camera.aspect = w / h;
  if (POST) { POST.setSize(w, h, pr, HQ ? 4 : 0); SEA.on = HQ; }
  if (INTRO) INTRO.resize(w, h, pr);
  camera.fov = w / h < .8 ? 56 : 42; camera.updateProjectionMatrix();
}
addEventListener('resize', resize);

// —— Scene, light, sea ——
const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2('#3b2f5e', .011);
const key = new THREE.DirectionalLight('#ffffff', 1); key.castShadow = true;
key.shadow.mapSize.set(Q === 2 ? 4096 : 2048, Q === 2 ? 4096 : 2048); key.shadow.radius = 2.2; Object.assign(key.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 150 }); key.shadow.bias = -.0004; key.shadow.normalBias = .035;
const hemi = new THREE.HemisphereLight('#ffffff', '#333333', 0);   // 번개가 칠 때만 켜진다. 평소 간접광은 하늘 환경맵(scene.environment)
scene.add(key, key.target, hemi);
const SKY = createSky(renderer, scene), SEA = createSea(renderer, scene, SKY); POST = new Post(renderer, scene, camera);
resize();
const starsM = stars(1400, 3, { px: 1.7 * Math.min(2, devicePixelRatio) }); starsM.material.uniforms.k.value = 0; scene.add(starsM);
SEA.hide.add(starsM);
const ATM = createAtmos({ scene, SKY, key, hemi, SEA, POST, stars: starsM, camera }); ATM.update(0, true); window.__ATM = ATM; window.__SEA = SEA; window.__SKY = SKY; window.__R = renderer; window.__POST = POST; window.__look = { wait: () => Promise.all([lookReady, POST.ready, allPhotos(), ...Object.values(SKY.tex).map(t => t.p)]) }; window.__atmosAdopt = m => ATM.adopt(m);

// —— The raft ——
const raft = new THREE.Group(); raft.rotation.order = 'YXZ'; scene.add(raft);
const deckM = SM.deck, logM = SM.log, capM = SM.cap, ropeM = SM.rope;   // 배 재질: shipmat.js(사진 질감)
const lampL = new THREE.PointLight('#ffa850', 6, 10, 1.8); scene.add(lampL);
const hero = makeCastaway(); scene.add(hero.root); window.__hero = hero;
// 노를 저을 때 손이 쥘 노 손잡이(월드 자리)와 노가 뻗은 쪽(날 방향)
hero.grips = (sd, p, dir) => { const w = ship.rowOars.find(o => o.userData.sd === sd); if (!w || !w.visible) return false; const g = w.children[0]; g.updateWorldMatrix(true, false); g.localToWorld(p.set(-.95, 0, 0)); g.localToWorld(dir.set(.2, 0, 0)).sub(p).normalize(); return true; };
// water washing over the deck: thin film that creeps in from one side, sometimes all the way to the middle, and leaves wet planks behind
const washU = { t: { value: 0 }, lvl: { value: 0 }, dir: { value: new THREE.Vector2(0, 1) }, lap: { value: .1 }, wet: { value: 0 }, hs: { value: new THREE.Vector2(1.5, 1.5) }, };
// 갑판 위 물
const wash = new THREE.Mesh(new THREE.PlaneGeometry(3.1, 3.1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
  uniforms: { ...washU, uLk, uEnv: { value: SKY.cube.texture }, uKeyC: SEA.u.uKeyC }, transparent: true, depthWrite: false, fog: false, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  vertexShader: `varying vec2 vP; varying vec3 vW; varying mat3 vM; void main(){ vP = position.xz; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; vM = mat3(modelMatrix); gl_Position = projectionMatrix * viewMatrix * w; }`,
  fragmentShader: `varying vec2 vP; varying vec3 vW; varying mat3 vM; uniform float t, lvl, lap, wet; uniform vec2 dir, hs; uniform samplerCube uEnv; uniform vec3 uKeyC; ${GLSL_LK}
    float h(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
    float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
    float hgt(vec2 p){ return n(p * 3.1 + vec2(t * .8, -t * .5)) * .6 + n(p * 7.3 - t * 1.1) * .28 + n(p * 15. + t * 1.7) * .12; }
    void main(){
      // 갑판에 얇게 번지는 물: 하늘을 비추는 투명한 막, 앞자락에는 거품, 물러난 자리는 젖어 어두워진다
      vec2 p = vP; float eS = hs.x * abs(dir.x) + hs.y * abs(dir.y) - dot(p, dir), eA = min(hs.x - abs(p.x), hs.y - abs(p.y));
      float nz = n(p * 2.6 + dir * t * 1.2) - .5, nz2 = n(p * 5. - t * .9) - .5, reach = max(lvl + nz * .55, 0.), edge = lap + nz2 * .1;
      float inS = smoothstep(reach + .03, reach - .06, eS) * step(.02, lvl), inA = smoothstep(edge + .03, edge - .05, eA) * smoothstep(.42, .62, n(p * 3. + t * .5)), water = max(inS, inA);
      float front = smoothstep(reach - .16, reach - .02, eS) * inS, wetM = smoothstep(wet + nz * .5 + .08, wet + nz * .5 - .10, eS) * step(.02, wet);
      vec2 e = vec2(.02, 0.); float h0 = hgt(p); vec2 g = vec2(hgt(p + e) - h0, hgt(p + e.yx) - h0) / .02 * .018 * (.4 + water);
      vec3 N = normalize(vM * vec3(-g.x, 1., -g.y)), V = normalize(cameraPosition - vW), R = reflect(-V, N); R.y = abs(R.y); float cv = max(dot(N, V), 0.), F = .02 + .98 * pow(clamp(1. - cv, 0., 1.), 5.);
      vec3 sky = min(textureLod(uEnv, R, 2.5).rgb, vec3(2.5)), E = textureLod(uEnv, vec3(0., 1., 0.), 6.).rgb; vec3 L = normalize(vec3(uLk[1].x, max(uLk[1].y, .03), uLk[1].z)), H = normalize(L + V); float nh = max(dot(N, H), 0.), sp = 1. / max(1. - nh * nh * .998, .002); vec3 spec = min(uKeyC * F * sp * sp * .0025, vec3(6.));
      float a = water * .30, k = max(water, wetM * .55); vec3 c = E * vec3(.03, .055, .06) * a; a = max(a, wetM * .34); a = clamp(a + F * k, 0., 1.); c += (sky * F + spec) * k;                  // 물빛 + 비친 하늘
      float lace = 1. - min(abs(n(p * 9. + t * .6) * .6 + n(p * 21. - t) * .4 - .5) * 6., 1.), fo = clamp(front * 1.1 * (.35 + lace) + water * lace * .22, 0., .85); vec3 fc = E * .62 + uKeyC * max(uLk[1].y, .08) * .2;
      c = mix(c, fc, fo); a = mix(a, 1., fo); if (a < .004) discard; gl_FragColor = vec4(c, a); }`,
}));
wash.position.y = .128; wash.renderOrder = 2; raft.add(wash); SEA.hide.add(wash);
const W = { lvl: 0, wet: 0, t0: -99, peak: 0, ang: 0, next: 4 };
// —— the ship: hull + deck grid + fittings placed freely (ship.js) ——
const ship = createShip({ raft }); window.__ship = ship; scene.add(ship.spot, ship.spotT);
const raftRect = () => ship.rect(), oar = ship.oar, rowOars = ship.rowOars;
ship.onRebuild = () => { const rr = raftRect(); wash.geometry.dispose(); wash.geometry = new THREE.PlaneGeometry(rr.hw * 2 + .1, rr.hd * 2 + .1).rotateX(-Math.PI / 2); wash.position.set(rr.cx, .128 + ship.deckY(), rr.cz); washU.hs.value.set(rr.hw, rr.hd); };
ship.onRebuild();

// —— Shared props for the stream ——
const proto = {   // 떠다니는 판자·상자·통: 사진 질감 판자와 실사 모델(오기 전에는 단순한 모양)
  plank: shipRegrain(box(1.1, .06, .2, SM.deck[2])),
  crate: shipSwap(shipRegrain(shipHolder(box(.55, .55, .55, SM.deck[0]))), 'wooden_crate_01', m => shipFit(m, .62)),
  barrel: shipSwap(shipRegrain(shipHolder(box(.4, .55, .4, SM.beam))), 'wooden_barrels_01', m => { shipFit(shipOnly(m, 'wooden_barrels_01_barrel02'), 0, { h: .62 }); }),
};
const NAMES = { plank: '판자', crate: '상자', barrel: '통' };
const rockM = mat(rock(64, 64, { seed: 7, cols: ['#120e1c', '#1e1a2c', '#2c263e', '#3c3452', '#4e4466'] }));
const sandM = mat(cobbles(32, 32, { seed: 2, cols: ['#4a3a3a', '#6e5648', '#8e7258', '#ac8e6a'] }));
const palmP = new PX(40, 56), PT = ramp(['#24160e', '#3e2818', '#5a3c22'], .3), PL = ramp(['#0e2418', '#16402a', '#24603a', '#3a8048'], .3);
for (let y = 18; y < 56; y++) { const x = Math.round(20 + Math.sin(y * .09) * 3); palmP.rect(x - 1, y, 3, 1, PT(y % 4 === 0 ? .2 : .6, x, y)); }
for (let a = 0; a < 6; a++) { const an = -Math.PI + a * Math.PI / 5 + .3; for (let r = 0; r < 18; r++) { const x = 20 + Math.cos(an) * r, y = 18 + Math.sin(an) * r * .6 + r * r * .02; palmP.rect(x - 1, y - 1, 3, 2, PL(.75 - r / 30, x | 0, y | 0)); } }
palmP.outline(.3);
const palmT = texOf(palmP.done());
const lhP = new PX(32, 64), Wr = ramp(['#7d7a80', '#a9a5a8', '#d0ccc6', '#ece8de']), Rr = ramp(['#3e1018', '#6a1a22', '#8e2a2c']);
lhP.fill((x, y) => { const band = Math.floor(y / 16) % 2 === 1, v = .55 + (h2(x >> 1, y >> 1, 2) - .5) * .2; return band ? Rr(v, x, y) : Wr(v, x, y); });
const lhM = new THREE.MeshStandardMaterial({ map: texOf(lhP.done()), roughness: .9 });

// —— 주울 것 발광: 바닥·바다의 줍는 물건에 따뜻한 빛 번짐 ——
const GLOWC = { plank: '255,214,130', crate: '255,206,120', barrel: '255,200,115', coconut: '255,232,150', wood: '255,190,110', stone: '190,225,255', fiber: '200,255,170' };
const glowTex = {}, glowMat = {};
function glowSprite(kind, size) {
  const c = GLOWC[kind] || '255,220,140';
  if (!glowMat[c]) { const cv = document.createElement('canvas'); cv.width = cv.height = 128; const x = cv.getContext('2d'), gr = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    for (let k = 0; k <= 12; k++) { const u = k / 12, a = Math.pow(Math.max(0, 1 - u), 3.2); gr.addColorStop(u, 'rgba(' + (k < 2 ? '255,255,255' : c) + ',' + (a * (k < 2 ? 1 : .9)).toFixed(3) + ')'); } x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
    const tx = new THREE.CanvasTexture(cv); if (THREE.SRGBColorSpace) tx.colorSpace = THREE.SRGBColorSpace;
    glowMat[c] = new THREE.SpriteMaterial({ map: tx, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 1 }); }
  const sp = new THREE.Sprite(glowMat[c]); sp.scale.setScalar(size); sp.userData.gs = size; sp.userData.pickGlow = true; sp.renderOrder = 5; sp.raycast = () => {}; return sp; }
function glowPulse(it, t, k) { const sp = it.gl; if (!sp) return; { const d = Math.hypot((it.wx ?? it.m.position.x) - camera.position.x, (it.wz ?? it.m.position.z) - camera.position.z), f = Math.min(1, Math.max(0, (90 - d) / 20)); sp.visible = f > 0; if (!f) return; k *= f; }   // 멀리 있는 빛은 그리지 않는다(빛 하나가 그리기 한 번)
  const p = .8 + .2 * Math.sin(t * 2.6 + (it.ph || it.x * 3.1 + it.z)); sp.scale.setScalar(sp.userData.gs * p * k); }
// —— Chunk streaming ——
const CH = 80, RANGE = 2, chunks = new Map(), picked = new Set(), items = [], islets = [], gathers = [], solids = [], buildQ = [];
function buildChunk(cx, cz) {
  const g = new THREE.Group(), list = [], isl = [], gl = [], sol = [];
  const seed = ((cx + WRLD.ox) * 73856093) ^ ((cz + WRLD.oz) * 19349663);
  const I = isleAt(cx, cz);
  if (I) { const B = buildIsle(I); g.add(B.g); if (B.lh) { g.add(B.lh.bm); if (I.big) setLit(B.lh, WRLD.lit.has(I.big - 1)); } B.g.position.y = I.lift || 0; if (B.lh) B.lh.p.y = B.lh.p0y + (I.lift || 0); isl.push({ x: I.x, z: I.z, r: I.R, lh: B.lh, I, palms: B.palms, g: B.g }); sol.push(...B.solids);
    B.palms.forEach((pl, k) => { if (!felled.has('p' + I.cx + ',' + I.cz + ',' + k)) return; pl.visible = false; const wx = I.x + pl.position.x, wz = I.z + pl.position.z, j = sol.findIndex(o => o.r === .35 && Math.abs(o.x - wx) < .01 && Math.abs(o.z - wz) < .01); if (j >= 0) sol.splice(j, 1); });
    B.gather.forEach((it, k) => { it.id = 'g' + cx + ',' + cz + ',' + k; it.alive = !picked.has(it.id); it.m.visible = it.alive; { const sc = it.m.scale.x || 1; it.gl = glowSprite(it.kind, 1.7 / sc); it.gl.position.set(0, .4 / sc, 0); it.m.add(it.gl); } gl.push(it); }); }
  const n = 4 + Math.floor(h2(cx, cz, 21) * 4), start = cx === 0 && cz === 0;
  const near = [[5.5, -3], [-6, -8], [9, -12], [-3, -16]];
  for (let i = 0; i < n + (start ? near.length : 0); i++) {
    const id = cx + ',' + cz + ',' + i; if (picked.has(id)) continue;
    let x = cx * CH + h2(i, seed, 22) * CH, z = cz * CH + h2(i, seed, 23) * CH;
    if (i >= n) { x = near[i - n][0]; z = near[i - n][1]; }
    if (groundAt(x, z).h > -1.4) continue;
    const r = h2(i, seed, 24), type = r < .55 ? 'plank' : r < .82 ? 'crate' : 'barrel';
    const m = shipClone(proto[type]); m.position.set(x, 0, z); g.add(m);
    const gls = glowSprite(type, type === 'plank' ? 2.8 : 2.3); gls.position.y = .55; m.add(gls);
    list.push({ id, type, m, x, z, ph: h2(i, seed, 25) * 6, alive: true, gl: gls });
  }
  scene.add(g);
  return { g, list, isl, gl, sol };
}
function refreshLists() {
  items.length = islets.length = gathers.length = solids.length = 0;
  for (const c of chunks.values()) { for (const it of c.list) if (it.type && it.alive) items.push(it); islets.push(...c.isl); for (const it of c.gl) if (it.alive) gathers.push(it); solids.push(...c.sol); }
}
// which chunks should exist; new ones are queued and built one per frame (no hitch when an island streams in)
function stream(now) {
  const fx = ctrl === 'foot' ? F.x : S.x, fz = ctrl === 'foot' ? F.z : S.z, ccx = Math.floor(fx / CH), ccz = Math.floor(fz / CH), want = new Set();
  for (let dz = -RANGE; dz <= RANGE; dz++) for (let dx = -RANGE; dx <= RANGE; dx++) { const k = (ccx + dx) + ':' + (ccz + dz); want.add(k);
    if (!chunks.has(k)) { if (now) chunks.set(k, buildChunk(ccx + dx, ccz + dz)); else if (!buildQ.includes(k)) buildQ.push(k); } }
  // nearest first
  buildQ.sort((a, b) => { const [ax, az] = a.split(':').map(Number), [bx, bz] = b.split(':').map(Number); return Math.hypot(ax - ccx, az - ccz) - Math.hypot(bx - ccx, bz - ccz); });
  for (let i = buildQ.length - 1; i >= 0; i--) if (!want.has(buildQ[i])) buildQ.splice(i, 1);
  for (const [k, c] of chunks) if (!want.has(k)) { scene.remove(c.g); c.g.traverse(o => { if (o.geometry && !o.userData.keepGeo && !Object.values(proto).some(p => p.geometry === o.geometry)) o.geometry.dispose(); if (o.material) groundMats.delete(o.material); if (o.material && o.material.map && o.isMesh && o.material.userData.own) o.material.map.dispose(); }); chunks.delete(k); }
  refreshLists();
}

// —— Effects ——
const wake = { x: new Float32Array(80), z: new Float32Array(80), b: new Float32Array(80).fill(-9), i: 0 };
const wakeP = particles(80, (i, t, o) => { const a = t - wake.b[i]; o.x = wake.x[i]; o.z = wake.z[i]; o.y = .03; o.a = a < 1.4 ? (1 - a / 1.4) * .55 : 0; o.s = .05 + a * .05; o.r = .85; o.g = .8; o.b = 1; }, {});
scene.add(wakeP);
const SP = { x: new Float32Array(60), z: new Float32Array(60), b: new Float32Array(60).fill(-9), k: new Float32Array(60), i: 0 };
const sprayP = particles(60, (i, t, o) => { const u = t - SP.b[i]; if (u < 0 || u > .9) { o.a = 0; return; } const a = h2(i, 4, 8) * 6.283, v = (.4 + h2(i, 6, 3)) * SP.k[i], up = (1.6 + h2(i, 2, 9) * 2.2) * SP.k[i];
  o.x = SP.x[i] + Math.cos(a) * v * u; o.z = SP.z[i] + Math.sin(a) * v * u; o.y = Math.max(0, .1 + up * u - 4.9 * u * u); o.a = (1 - u / .9) * .8; o.s = .05; o.r = .85; o.g = .82; o.b = 1; }, {});
scene.add(sprayP);
const spray = { burst(x, z, t, k) { for (let j = 0; j < 14; j++) { const i = SP.i++ % 60; SP.x[i] = x + (h2(i, j, 5) - .5) * 1.2; SP.z[i] = z + (h2(j, i, 6) - .5) * 1.2; SP.b[i] = t + j * .01; SP.k[i] = k; } } };
const WN = 12, windGeo = new THREE.BufferGeometry(); windGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(WN * 6), 3));
const windL = new THREE.LineSegments(windGeo, new THREE.LineBasicMaterial({ color: '#d8ccff', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
windL.frustumCulled = false; scene.add(windL);
const splashAt = new THREE.Vector3(); let splashT = -9;
const splash = particles(40, (i, t, o) => { const u = t - splashT, a = h2(i, 3, 7) * 6.283, sp = .5 + h2(i, 9, 2) * 1.4, up = 1.4 + h2(i, 5, 4) * 2;
  if (u < 0 || u > .7) { o.a = 0; return; } o.x = splashAt.x + Math.cos(a) * sp * u; o.z = splashAt.z + Math.sin(a) * sp * u; o.y = Math.max(0, up * u - 4.9 * u * u); o.a = (1 - u / .7) * .9; o.s = .06; o.r = .85; o.g = .82; o.b = 1; }, {});
scene.add(splash);
// —— Cast net: a rope grid that opens in flight, lead weights on the rim, purses shut into a bag when hauled ——
const NRg = 7, NSg = 24, NETR = 1.25;
const netTexP = new PX(96, 28), NRp = ramp(['#5a4428', '#866a40', '#b09060', '#d8bc88'], .25);
netTexP.fill((x, y) => { const rim = y >= 24, vx = x % 4 === 0, hy = y % 4 === 0; if (rim) return NRp(y === 25 || y === 26 ? .85 : .5, x, y); if (vx && hy) return NRp(.95, x, y); if (vx || hy) return NRp(.55 + (h2(x, y, 3) - .5) * .2, x, y); return null; });
const netGeo = new THREE.BufferGeometry(); { const pos = [], uv = [], idx = [];
  for (let i = 0; i <= NRg; i++) for (let j = 0; j <= NSg; j++) { pos.push(0, 0, 0); uv.push(j / NSg, 1 - i / NRg * .98); }
  for (let i = 0; i < NRg; i++) for (let j = 0; j < NSg; j++) { const a = i * (NSg + 1) + j, b = a + NSg + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  netGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); netGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); netGeo.setIndex(idx); }
const net = new THREE.Mesh(netGeo, new THREE.MeshStandardMaterial({ roughness: .95, map: texOf(netTexP.done()), alphaTest: .5, side: THREE.DoubleSide }));
net.frustumCulled = false; net.visible = false; scene.add(net);
const NW = 12, weights = new THREE.InstancedMesh(new THREE.BoxGeometry(.075, .075, .075), new THREE.MeshStandardMaterial({ color: '#3a3a44', roughness: .5, metalness: .4 }), NW);
weights.frustumCulled = false; weights.visible = false; scene.add(weights);
const _m4 = new THREE.Matrix4();
// open: 0 bundled → 1 spread; cone: centre lifted (parachute in flight); purse: rim drawn in and hanging (a bag)
function shapeNet(open, cone, purse, spin, t) {
  const P = netGeo.attributes.position; let k = 0;
  for (let i = 0; i <= NRg; i++) { const rr = i / NRg;
    for (let j = 0; j <= NSg; j++) { const a = j / NSg * 6.283 + spin, rad = NETR * rr * (.12 + .88 * open) * (1 - purse * .78 * rr * rr) + .02;
      const y = cone * (1 - rr * rr) * .7 - purse * rr * rr * .75 + Math.sin(a * 3 + t * 7) * .04 * rr * open;
      P.setXYZ(k++, Math.cos(a) * rad, y, Math.sin(a) * rad); } }
  P.needsUpdate = true; netGeo.computeVertexNormals();
  for (let w = 0; w < NW; w++) { const j = Math.round(w / NW * NSg), v = NRg * (NSg + 1) + j; _v.set(P.getX(v), P.getY(v) - .03, P.getZ(v)).add(net.position);
    weights.setMatrixAt(w, _m4.makeTranslation(_v.x, _v.y, _v.z)); }
  weights.instanceMatrix.needsUpdate = true;
}
const RN = 22, lineGeo = new THREE.BufferGeometry(); lineGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(RN * 3), 3));
const line = new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color: '#cdb478' })); line.frustumCulled = false; line.visible = false; scene.add(line);
// rope from the hand to the net: sags under its own weight, pulled straight when taut
function rope(a, b, sag) { const P = lineGeo.attributes.position; for (let i = 0; i < RN; i++) { const u = i / (RN - 1); P.setXYZ(i, a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u - Math.sin(Math.PI * u) * sag, a.z + (b.z - a.z) * u); } P.needsUpdate = true; }
// where you tapped: a ring on the water (amber in range, red out of range), and the reach of the throw
const retP = new PX(32, 32); retP.fill((x, y) => { const r = Math.hypot(x - 15.5, y - 15.5); return (r > 12.5 && r < 15) || (r < 2.2) || ((Math.abs(x - 15.5) < 1 || Math.abs(y - 15.5) < 1) && r > 6 && r < 10) ? [255, 255, 255] : null; });
const reticle = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.4).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: texOf(retP.done()), transparent: true, alphaTest: .3, depthWrite: false, fog: false }));
reticle.renderOrder = 4; reticle.visible = false; scene.add(reticle); const RET = { t0: -9, bad: false };
const NET_RANGE = 9, netR = () => ship.count('winch') ? 14 : NET_RANGE;
const rangeRing = new THREE.Mesh(new THREE.RingGeometry(NET_RANGE - .07, NET_RANGE + .07, 96).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffd88a', transparent: true, opacity: 0, depthWrite: false, fog: false }));
rangeRing.renderOrder = 3; scene.add(rangeRing); let ringFlash = -9;
const drips = particles(30, (i, t, o) => { const u = ((t * 1.3 + h2(i, 1, 9)) % 1); if (!(N.st === 'pull' && N.lift)) { o.a = 0; return; } o.x = net.position.x + (h2(i, 2, 9) - .5) * .6; o.z = net.position.z + (h2(i, 3, 9) - .5) * .6; o.y = net.position.y - .3 - u * 1.2; o.a = (1 - u) * .7; o.s = .035; o.r = .8; o.g = .82; o.b = 1; }, {});
scene.add(drips);
const mkP = new PX(9, 8); [[0, 0, 9], [1, 1, 7], [2, 2, 5], [3, 3, 3], [4, 4, 1]].forEach(([x, y, w]) => mkP.rect(x, y + 1, w, 1, hex('#ffd25a'))); mkP.outline(.4);
const marker = new THREE.Sprite(new THREE.SpriteMaterial({ map: texOf(mkP.done()), depthTest: false, fog: false })); marker.scale.set(.5, .45, 1); marker.renderOrder = 9; scene.add(marker);

// —— Input ——
const S = { x: 0, z: 0, vx: 0, vz: 0, hd: 0, inX: 0, inZ: 0 }, CT = { x: 0, z: 0 }; window.__raft = S;
// on foot: the castaway walks the deck, wades the shallows and climbs onto islands; the raft waits at anchor
let ctrl = 'raft';
const F = { x: 0, z: 0, y: 0, vx: 0, vz: 0, flip: 1, walk: 0 };
// —— Swipe on the open sea to turn the view around the raft (with a little glide after release) ——
const YAW = { a: 0, v: 0, id: null, lx: 0, lt: 0 };
// 시점: 1인칭 전환, 확대·축소(두 손가락 / 마우스 휠 / +- 키), 1인칭에선 위아래로도 둘러봄
const VIEW = { fp: false, zoom: 1, zt: 1, tp: 0, tpt: 0, pitch: 0, z0: 1, d0: 0 }, PTR = new Map();
const pinchD = () => { const [p, q] = [...PTR.values()]; return Math.hypot(p.x - q.x, p.y - q.y) || 1; };
const setZoom = z => { VIEW.zt = Math.max(VIEW.fp ? .6 : .45, Math.min(VIEW.fp ? 2.6 : 2.4, z)); };   // the target; the frame loop eases VIEW.zoom toward it
const IC_ = {wxcloud: `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8"><circle cx="16.500" cy="7.500" r="3.200" fill="#ffe27a" stroke="#f0b030"/><path d="M7 18h10.5a3.500 3.500 0 0 0 .3-7 5 5 0 0 0-9.600-1.200A4 4 0 0 0 7 18z" fill="#f2f4fa" stroke="#a8b0c8"/></svg>`,wxover: `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8"><path d="M9 13h9a3 3 0 0 0 .2-6 4.300 4.300 0 0 0-8.200-1A3.400 3.400 0 0 0 9 13z" fill="#9aa2b8" stroke="#6a7290"/><path d="M7 19h10.5a3.500 3.500 0 0 0 .3-7 5 5 0 0 0-9.600-1.200A4 4 0 0 0 7 19z" fill="#c8cedc" stroke="#7a849e"/></svg>`,wxrain: `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8"><path d="M7 14h10.5a3.500 3.500 0 0 0 .3-7 5 5 0 0 0-9.600-1.200A4 4 0 0 0 7 14z" fill="#b8c0d4" stroke="#7a849e"/><g stroke="#7ab8ff"><path d="M8 17l-1 3M12 17l-1 3M16 17l-1 3"/></g></svg>`,wxsnow: `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8"><path d="M7 14h10.5a3.500 3.500 0 0 0 .3-7 5 5 0 0 0-9.600-1.200A4 4 0 0 0 7 14z" fill="#e4e8f2" stroke="#9aa4bc"/><g fill="#ffffff" stroke="#b8c8e8" stroke-width="1"><circle cx="8" cy="18.500" r="1.200"/><circle cx="12.500" cy="20" r="1.200"/><circle cx="16.500" cy="18" r="1.200"/></g></svg>`,wxfog: `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8"><g stroke="#c8d0e0"><path d="M4 8h13M7 12h13M4 16h12M9 20h9"/></g></svg>`,spring: `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8"><g stroke="#ff9fbd" fill="#ffc4d6" stroke-width="1.2"><ellipse cx="12" cy="6.2" rx="3" ry="3.8"/><ellipse cx="12" cy="6.2" rx="3" ry="3.8" transform="rotate(72 12 12)"/><ellipse cx="12" cy="6.2" rx="3" ry="3.8" transform="rotate(144 12 12)"/><ellipse cx="12" cy="6.2" rx="3" ry="3.8" transform="rotate(216 12 12)"/><ellipse cx="12" cy="6.2" rx="3" ry="3.8" transform="rotate(288 12 12)"/></g><circle cx="12" cy="12" r="2.2" fill="#ffd870" stroke="#d89a30" stroke-width="1"/></svg>`,summer: `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8"><circle cx="12" cy="10" r="4" fill="#ffd870" stroke="#f0a030"/><g stroke="#ffcf6a"><path d="M12 2.5v2M12 15.5v2M4.5 10h2M17.5 10h2M6.7 4.7l1.4 1.4M15.9 13.9l1.4 1.4M17.3 4.7l-1.4 1.4M8.1 13.9l-1.4 1.4"/></g><path d="M3 20c2-2 4-2 6 0s4 2 6 0 4-2 6 0" stroke="#8ad0e8"/></svg>`,autumn: `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8"><path d="M12 21V11" stroke="#a05a20"/><path d="M12 3c5 3 7 7 5.5 11-1.2 3-3.600 4-5.500 4s-4.300-1-5.500-4C5 10 7 6 12 3z" fill="#e8802e" stroke="#b8501a"/><path d="M12 8v6M12 11l-2.200-1.800M12 13l2.200-1.800" stroke="#ffd29a" stroke-width="1.2"/></svg>`,winter: `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8"><g stroke="#cfeaff"><path d="M12 2.500v19M3.800 7.200l16.400 9.600M3.800 16.800l16.400-9.600"/><path d="M9.800 4.200L12 6.500l2.200-2.300M9.800 19.800L12 17.500l2.200 2.300M5 9.200l3.100.8-.6 3.200M19 14.800l-3.100-.8.600-3.200M5 14.800l3.100-.8-.6-3.200M19 9.200l-3.100.8.600 3.200" stroke-width="1.3"/></g></svg>`,morning: `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8"><path d="M3 17h18" stroke="#c8b8f0"/><path d="M7 17a5 5 0 0 1 10 0" fill="#ffcf7a" stroke="#f0a040"/><g stroke="#ffd98a"><path d="M12 6.500v2M5 10l1.400 1.400M19 10l-1.400 1.400M2.500 14.500h2M19.500 14.500h2"/></g><path d="M7 21h10" stroke="#8ab0e8" stroke-width="1.4"/></svg>`,day: `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8"><circle cx="12" cy="12" r="4.800" fill="#ffe27a" stroke="#f0b030"/><g stroke="#ffd060"><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.900 4.900l2.100 2.100M17 17l2.100 2.100M19.100 4.900L17 7M7 17l-2.100 2.100"/></g></svg>`,evening: `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8"><path d="M3 16h18" stroke="#e8a090"/><path d="M6.500 16a5.500 5.500 0 0 1 11 0z" fill="#ff9a50" stroke="#e8683a"/><g stroke="#ffb878"><path d="M12 5.500v2M4.800 9l1.500 1.300M19.200 9l-1.500 1.300"/></g><path d="M5 19.500h14M8 22h8" stroke="#a890e0" stroke-width="1.4"/></svg>`,night: `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8"><path d="M19 14.500A8 8 0 1 1 9.500 4.200a6.500 6.500 0 0 0 9.500 10.300z" fill="#f4e6b0" stroke="#d8c070"/><path d="M18 3.500v3M16.500 5h3" stroke="#fff0c0" stroke-width="1.4"/></svg>`,dawn: `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8"><path d="M3 17.500h18" stroke="#8a9ad8"/><path d="M16 14a4.500 4.500 0 1 1-5-7 3.800 3.800 0 0 0 5 7z" fill="#cfd8ff" stroke="#9aa8e0"/><path d="M5 11l.6 1.600L7.200 13 5.600 13.600 5 15.200l-.6-1.600L2.800 13l1.600-.4z" fill="#fff0c0" stroke="none"/><path d="M7 21h10" stroke="#e8a090" stroke-width="1.4"/></svg>`,soundon: `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8"><path d="M4 9.500h3.500L12 5.500v13l-4.500-4H4z" fill="#f4ead8" stroke="#f4ead8"/><path d="M15.500 9a4 4 0 0 1 0 6M18 6.500a7.500 7.500 0 0 1 0 11" stroke="#ffcf7a"/></svg>`,soundoff: `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8"><path d="M4 9.500h3.500L12 5.500v13l-4.500-4H4z" fill="#8a7aa8" stroke="#8a7aa8"/><path d="M16 9.500l5 5M21 9.500l-5 5" stroke="#ff8a7a"/></svg>`,q0: `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8"><rect x="3" y="3" width="18" height="13" rx="2" fill="#2a2450" stroke="#f4ead8" stroke-width="1.5"/><path d="M5 14l4.5-5 3 3.2 2.3-2.2L19 14z" fill="#8ad0a0" stroke="none"/><circle cx="16" cy="7" r="1.6" fill="#ffd870" stroke="none"/><circle cx="7" cy="20.5" r="1.6" fill="#ffcf7a" stroke="none"/><circle cx="12" cy="20.5" r="1.6" fill="#5a4a80" stroke="none"/><circle cx="17" cy="20.5" r="1.6" fill="#5a4a80" stroke="none"/></svg>`,q1: `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8"><rect x="3" y="3" width="18" height="13" rx="2" fill="#2a2450" stroke="#f4ead8" stroke-width="1.5"/><path d="M5 14l4.5-5 3 3.2 2.3-2.2L19 14z" fill="#8ad0a0" stroke="none"/><circle cx="16" cy="7" r="1.6" fill="#ffd870" stroke="none"/><circle cx="7" cy="20.5" r="1.6" fill="#ffcf7a" stroke="none"/><circle cx="12" cy="20.5" r="1.6" fill="#ffcf7a" stroke="none"/><circle cx="17" cy="20.5" r="1.6" fill="#5a4a80" stroke="none"/></svg>`,q2: `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8"><rect x="3" y="3" width="18" height="13" rx="2" fill="#2a2450" stroke="#f4ead8" stroke-width="1.5"/><path d="M5 14l4.5-5 3 3.2 2.3-2.2L19 14z" fill="#8ad0a0" stroke="none"/><circle cx="16" cy="7" r="1.6" fill="#ffd870" stroke="none"/><circle cx="7" cy="20.5" r="1.6" fill="#ffcf7a" stroke="none"/><circle cx="12" cy="20.5" r="1.6" fill="#ffcf7a" stroke="none"/><circle cx="17" cy="20.5" r="1.6" fill="#ffcf7a" stroke="none"/></svg>`,eye: `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8"><path d="M2 12s3.800-6.500 10-6.500S22 12 22 12s-3.800 6.500-10 6.500S2 12 2 12z" stroke="#f4ead8"/><circle cx="12" cy="12" r="3.200" fill="#ffcf7a" stroke="#f0a040"/><circle cx="12" cy="12" r="1.200" fill="#2a1408" stroke="none"/></svg>`,person: `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8"><circle cx="12" cy="6" r="3" fill="#f4ead8" stroke="#f4ead8"/><path d="M6 21v-5a6 6 0 0 1 12 0v5" fill="#f4ead8" stroke="#f4ead8"/><path d="M3 4h3M3 4v3M21 4h-3M21 4v3" stroke="#ffcf7a" stroke-width="1.4"/></svg>`,pad: `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8"><path d="M7 7h10a5 5 0 0 1 5 5l-1 5a2.500 2.500 0 0 1-4.300 1.200L15 16.500H9l-1.700 1.700A2.500 2.500 0 0 1 3 17l-1-5a5 5 0 0 1 5-5z" fill="#3a3060" stroke="#f4ead8"/><path d="M7.500 10v4M5.500 12h4" stroke="#f4ead8"/><circle cx="15.500" cy="10.500" r="1" fill="#ffcf7a" stroke="none"/><circle cx="18" cy="13" r="1" fill="#ff9a7a" stroke="none"/></svg>`};
const QI = ['q0', 'q1', 'q2'], SI = { 봄: 'spring', 여름: 'summer', 가을: 'autumn', 겨울: 'winter' }, TI = { 아침: 'morning', 낮: 'day', 저녁: 'evening', 밤: 'night', 새벽: 'dawn' }; const WI = { 구름: 'wxcloud', 흐림: 'wxover', 비: 'wxrain', 눈: 'wxsnow', 안개: 'wxfog' };
function setIc(id, ic, name) { const b = $(id); if (b.dataset.ic !== ic) { b.dataset.ic = ic; b.innerHTML = (IC_[ic] || ic) + ('lab' in b.dataset ? '<span>' + name + '</span>' : ''); } b.title = name; b.setAttribute('aria-label', name); }
function setFP(on) { VIEW.fp = on; VIEW.pitch = 0; setZoom(1); setIc('view', on ? 'person' : 'eye', on ? '3인칭 시점' : '1인칭 시점'); if (on) toast('화면을 밀어 둘러보기 · 두 손가락으로 확대'); }
cv.addEventListener('wheel', e => { e.preventDefault(); setZoom(VIEW.zt * Math.exp(e.deltaY * (VIEW.fp ? -.0012 : .0012))); }, { passive: false });
cv.addEventListener('pointerdown', e => { PTR.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (PTR.size === 2) { VIEW.d0 = pinchD(); VIEW.z0 = VIEW.zt; YAW.moved = 99; YAW.v = 0; return; } if (YAW.id !== null) return; YAW.id = e.pointerId; cv.setPointerCapture(e.pointerId); YAW.lx = YAW.sx = e.clientX; YAW.ly = YAW.sy = e.clientY; YAW.lt = YAW.st = performance.now(); YAW.v = 0; YAW.moved = 0; });
cv.addEventListener('pointermove', e => { if (PTR.has(e.pointerId)) PTR.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (PTR.size >= 2) { const r = VIEW.d0 / pinchD(); setZoom(VIEW.fp ? VIEW.z0 / r : VIEW.z0 * r); return; }
  if (e.pointerId !== YAW.id || BUILD.on) return; const now = performance.now(), dx = e.clientX - YAW.lx, dy = e.clientY - (YAW.ly ?? e.clientY), k = 4.2 / innerWidth;
  YAW.moved = Math.max(YAW.moved, Math.hypot(e.clientX - YAW.sx, e.clientY - YAW.sy)); if (YAW.moved < 5) { YAW.lx = e.clientX; YAW.lt = now; return; }
  const kk = VIEW.fp ? k / VIEW.zoom * .8 : k; YAW.d = (YAW.d || 0) - dx * kk; YAW.v = YAW.v * .5 - dx * kk / Math.max(.016, (now - YAW.lt) / 1000) * .5; if (VIEW.fp) VIEW.pitch = Math.max(-1.25, Math.min(1.25, VIEW.pitch - dy * 2.4 / Math.max(240, innerHeight) / VIEW.zoom)); /* 1인칭: 위아래로 밀면 고개를 든다·숙인다 */ else VIEW.tpt = Math.max(-1.3, Math.min(.5, VIEW.tpt + dy * kk * .9)); YAW.lx = e.clientX; YAW.ly = e.clientY; YAW.lt = now; });
const yawEnd = e => { PTR.delete(e.pointerId); if (e.pointerId !== YAW.id) return; YAW.id = null; if (performance.now() - YAW.lt > 80) YAW.v = 0;
  if (e.type === 'pointerup' && YAW.moved < 6 && performance.now() - YAW.st < 450) tapAt(e.clientX, e.clientY); };   // a tap (not a swipe) throws the net there
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), seaPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), _hit = new THREE.Vector3();
function tapAt(px, py) {
  if (BUILD.on) return buildTap(px, py);
  const r = cv.getBoundingClientRect(); ndc.set((px - r.left) / r.width * 2 - 1, -((py - r.top) / r.height * 2 - 1)); ray.setFromCamera(ndc, camera);
  { const ph = ray.intersectObjects(ship.planters.map(it => it.g), true); if (ph.length) { const it = ship.planters.find(it => { let p = ph[0].object; while (p) { if (p === it.g) return true; p = p.parent; } return false; }); if (it) { TAG.it = it; TAG.ttl = 3; $('tag').classList.add('on'); sfx.burst(.08, 900, 1400, .15); return; } } }   // 텃밭을 누르면 자라는 정도가 뜬다
  const hits = ray.intersectObjects(items.filter(it => it.alive && it !== N.it).map(it => it.m), true);   // tapped right on a floating thing?
  if (hits.length) { let o = hits[0].object; const it = items.find(it => { let p = o; while (p) { if (p === it.m) return true; p = p.parent; } return false; }); if (it) return throwAt(it.m.position.x, it.m.position.z, it); }
  if (ray.ray.intersectPlane(seaPlane, _hit)) throwAt(_hit.x, _hit.z);
}
cv.addEventListener('pointerup', yawEnd); cv.addEventListener('pointercancel', yawEnd);
for (const ev of ['touchstart', 'touchmove']) cv.addEventListener(ev, e => { if (e.cancelable) e.preventDefault(); }, { passive: false });   // 세로로 미는 손짓을 앱·브라우저가 가로채지 않게(1인칭 위아래 시점이 끊기던 원인)
const keys = new Set();
addEventListener('keydown', e => { keys.add(e.key.toLowerCase()); if (e.key === ' ' && ACT && ACT.run) ACT.run(); if (e.key.toLowerCase() === 'f' && !e.repeat && started) setWalk(ctrl === 'raft'); if (e.key.toLowerCase() === 'e' && !e.repeat) toggleSail(); if (e.key.toLowerCase() === 'v' && !e.repeat) setFP(!VIEW.fp); if (e.key.toLowerCase() === 'b' && !e.repeat) setBuild(!BUILD.on); if (e.key === '=' || e.key === '+') setZoom(VIEW.zoom * (VIEW.fp ? 1.15 : .87)); if (e.key === '-') setZoom(VIEW.zoom * (VIEW.fp ? .87 : 1.15)); });
addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
const joy = $('joy'), knob = $('knob'); let jid = null, jc = { x: 0, y: 0 };
joy.addEventListener('pointerdown', e => { jid = e.pointerId; try { joy.setPointerCapture(jid); } catch (er) {} const r = joy.getBoundingClientRect(); jc = { x: r.left + r.width / 2, y: r.top + r.height / 2 }; jmove(e); });
joy.addEventListener('pointermove', e => { if (e.pointerId === jid) jmove(e); });
const jend = e => { if (e.pointerId !== jid) return; jid = null; S.inX = S.inZ = 0; knob.style.transform = ''; };
joy.addEventListener('pointerup', jend); joy.addEventListener('pointercancel', jend);
function jmove(e) { const js = window.__joyS || 1, R = Math.max(30, (joy.offsetWidth || 120) * .4) * js; let dx = e.clientX - jc.x, dy = e.clientY - jc.y; const l = Math.hypot(dx, dy); if (l > R) { dx *= R / l; dy *= R / l; } knob.style.transform = `translate(${dx / js}px,${dy / js}px)`;
  const m = Math.min(1, l / R), dz = .12, k = m < dz ? 0 : (m - dz) / (1 - dz) / (m || 1); S.inX = dx / R * k; S.inZ = dy / R * k; }   // 가장자리까지 밀면 최대, 가운데 살짝 떨림은 무시
const inputReset = () => { jid = null; S.inX = S.inZ = 0; knob.style.transform = ''; keys.clear(); };   // 앱을 벗어나면 스틱·키가 눌린 채로 남지 않게
addEventListener('blur', inputReset); document.addEventListener('visibilitychange', () => { if (document.hidden) { inputReset(); try { ship.save(); } catch (e) {} } });
$('netbtn').addEventListener('pointerdown', e => { e.preventDefault(); if (started && ACT && ACT.run) ACT.run(); });
// —— Modes: 0 = drifting (slow, close view, net), 1 = sailing (sail up, high view, fast) ——
let sailing = false, mode = 0;   // mode eases 0 → 1
function toggleSail() { if (!started || BUILD.on) return; if (ctrl === 'foot') { toast('배에 올라 조종할 때 돛을 올려요'); return; } if (N.st !== 'idle') { toast('그물을 거두는 중이에요 · 잠깐만요'); return; } if (!sailing && !ship.masts.length) { toast('돛대가 없어요 · 배 꾸미기에서 세워요'); return; } sailing = !sailing; $('sailbtn').textContent = sailing ? '돛 내리기' : '돛 올리기'; document.body.classList.toggle('sailing', sailing); toast(sailing ? '항해 모드' : '표류 모드'); sfx.whoosh(); }
$('sailbtn').addEventListener('pointerdown', e => { e.preventDefault(); toggleSail(); });

// —— 배 꾸미기: 위에서 내려다보며 갑판 격자에 설치물을 놓고, 옮기고, 돌리고, 치운다. 폭과 길이도 여기서 ——
const BUILD = { on: false, k: 0, sel: null, pick: null, moving: false };
const buildLamp = new THREE.PointLight('#ffe9c8', 0, 14, 0); buildLamp.position.set(0, 5.5, -1.5); raft.add(buildLamp);   // 늘 켜 두고 세기만 바꾼다(켜고 끄면 셰이더를 다시 짠다)
const MATS = ['plank', 'rope', 'wood', 'stone', 'fiber', 'cloth', 'barrel', 'iron', 'coconut'];
const hasAll = need => Object.entries(need).every(([k, v]) => INV[k] >= v);
const costTxt = need => Object.entries(need).map(([k, v]) => `<i class="${INV[k] >= v ? 'have' : 'miss'}">${INAME[k]} ${v}</i>`).join('');
const nearShore = () => islets.some(it => Math.hypot(it.x - S.x, it.z - S.z) - it.r < 30);   // 선체는 섬 가까이(물가 조선대)에서만 바꾼다
const ARMOR = { iron: 8, plank: 4 }, armorCost = () => ({ iron: ARMOR.iron + Math.max(0, ship.size() - 9), plank: ARMOR.plank });   // 선체 보강: 배가 클수록 쇠가 더 든다
const rowCost = n => ({ plank: n + 1, rope: 2 });   // 한 줄을 더하거나 빼는 값: 그 줄의 칸 수 + 1장
function setBuild(on) {
  if (on) { if (!started || SV || N.st !== 'idle') return;
    if (ctrl === 'foot') { if (!onRaftAt(F.x, F.z)) { toast('배에 올라야 꾸밀 수 있어요'); return; } ctrl = 'raft'; }
    if (sailing) toggleSail(); setMap(false); $('bag').classList.remove('open'); }
  BUILD.on = on; BUILD.sel = null; BUILD.pick = null; BUILD.moving = false; S.inX = S.inZ = 0;
  document.body.classList.toggle('build', on); ship.showGrid(on); ship.highlight(null); if (on) renderBuild(); sfx.whoosh();
}
function buildTap(px, py) {
  const r = cv.getBoundingClientRect(); ndc.set((px - r.left) / r.width * 2 - 1, -((py - r.top) / r.height * 2 - 1)); ray.setFromCamera(ndc, camera);
  raft.updateMatrixWorld(); const inv = raft.matrixWorld.clone().invert(), rl = ray.ray.clone().applyMatrix4(inv);
  if (!rl.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -(ship.deckY() + .12)), _hit)) return;
  const { i, j } = ship.cellOf(_hit.x, _hit.z), SH = ship.SH, inside = i >= 0 && j >= 0 && i < SH.W && j < SH.L;
  if (BUILD.pick) { const t = BUILD.pick, D = SHIP_ITEMS[t];
    if (!inside) { BUILD.pick = null; renderBuild(); return; }
    if (ship.count(t) >= D.max) { toast(D.name + '은(는) ' + D.max + '개까지예요'); return; }
    if (D.lock != null && !WRLD.lit.has(D.lock)) { toast(LH_NAME[D.lock] + '을 밝히면 만들 수 있어요'); return; }
    if (t === 'bench' ? !hasAll(D.cost) : !(STOCK()[t] > 0)) { toast(t === 'bench' ? '판자가 모자라요' : '제작대에서 먼저 만들어요'); return; }
    let it = null, err = null; for (const [di, dj] of [[0, 0], [-1, 0], [0, -1], [-1, -1]]) { const c = { t, i: i + di, j: j + dj, r: 0 }; const e = ship.fits(c); if (!e) { it = c; break; } err = err || e; }
    if (!it) { toast(err); sfx.burst(.15, 300, 200, .3); return; }
    if (t === 'bench') for (const [k, v] of Object.entries(D.cost)) INV[k] -= v; else STOCK()[t]--; ship.add(it); if (!(STOCK()[t] > 0) && t !== 'bench') BUILD.pick = null; BUILD.sel = it; sfx.ding(); toast(D.name + ' 설치'); renderBag(); renderBuild(); return; }
  if (BUILD.moving && BUILD.sel) { const c = { ...BUILD.sel, i, j }; let e = inside ? ship.fits(c, BUILD.sel) : '배 밖이에요';
    if (e) { const [w, d] = ship.dims(BUILD.sel); for (const [di, dj] of [[-(w - 1), 0], [0, -(d - 1)], [-(w - 1), -(d - 1)]]) { const c2 = { ...BUILD.sel, i: i + di, j: j + dj }; if (!ship.fits(c2, BUILD.sel)) { c.i = c2.i; c.j = c2.j; e = null; break; } } }
    if (e) { toast(e); return; } BUILD.sel.i = c.i; BUILD.sel.j = c.j; BUILD.moving = false; ship.changed(); sfx.burst(.2, 400, 900, .3); renderBuild(); return; }
  BUILD.sel = inside ? ship.itemAt(i, j) || null : null; renderBuild();
}
// 꾸미기 목록 묶음: 설치물이 많아 갈래별로 나눠 보여 준다
const BGRP = { '기본': ['mast', 'helm', 'anchor', 'tent', 'lamp', 'barrel', 'chest', 'catcher'], '살림': ['hearth', 'still', 'hammock', 'bench', 'repair', 'medkit', 'cabin', 'bunk', 'shelf', 'pethouse'],
  '먹거리': ['planter', 'bigplot', 'greenhouse', 'compost', 'coop', 'sapling', 'flower', 'hive', 'fishspot', 'trap', 'rack', 'smoker'], '항해': ['searchlight', 'lookout', 'chart', 'bell', 'flare', 'winch', 'crane', 'ladder', 'dinghy', 'engine', 'fuel'], '해역 장비': ['rod', 'cannon', 'harpoon', 'shield'] };
function renderBuild() {
  if (!BUILD.on) return; const SH = ship.SH, H = HULLS[SH.hull], sel = BUILD.sel;
  $('btitle').textContent = `${H.name} · ${SH.W}×${SH.L} · 선체 ${Math.round(SH.hp)}%`;
  $('bmat').innerHTML = MATS.map(k => `<span><img src="${icon(k)}" alt="">${INAME[k]} <b>${INV[k]}</b></span>`).join('');
  const sz = (lab, dW, dL) => { const W2 = SH.W + dW, L2 = SH.L + dL, grow = dW + dL > 0, n = dW ? SH.L : SH.W, c = rowCost(n), err = ship.canResize(W2, L2) || (grow && !hasAll(c) ? '재료가 모자라요' : null);
    return `<button data-rs="${dW},${dL}" ${err ? 'disabled' : ''} title="${err || ''}">${lab}</button>`; };
  $('bhull').innerHTML = `<button data-b="hulls"><b>배 개편 ▸</b><em>선체 7가지 · 지금 ${HULLS[SH.hull].name}</em></button>`;
  $('bsize').innerHTML = `<span>폭</span>${sz('−', -1, 0)}${sz('+', 1, 0)}<span>길이</span>${sz('−', 0, -1)}${sz('+', 0, 1)}<small>한 줄: 판자 ${SH.L + 1}·${SH.W + 1}, 밧줄 2</small>` + (SH.armor ? `<button data-b="armor" title="떼면 쇠붙이를 돌려받아요">쇠 덧판 떼기</button>` : `<button data-b="armor" ${hasAll(armorCost()) ? '' : 'disabled'}>쇠 덧판 · 쇠붙이 ${armorCost().iron}·판자 ${armorCost().plank}</button>`);
  if (sel) { const D = SHIP_ITEMS[sel.t];
    $('bsel').innerHTML = `<b>${D.name}</b><small>${D.desc}</small><button data-b="rot" ${D.rot ? '' : 'disabled'}>돌리기</button><button data-b="move" class="${BUILD.moving ? 'on' : ''}">${BUILD.moving ? '갈 곳을 눌러요' : '옮기기'}</button><button data-b="del">치우기</button><button data-b="x">✕</button>`;
    ship.highlight(sel, BUILD.moving ? '#6ab0ff' : '#ffc860'); ship.spots(BUILD.moving ? sel.t : null, sel); }
  else { const nSp = ship.spots(BUILD.pick); $('bsel').innerHTML = BUILD.pick ? `<b>${SHIP_ITEMS[BUILD.pick].name}</b><small>${nSp ? '초록 칸을 눌러 놓아요' : '빈자리가 없어요 · 갑판의 물건을 치우거나 배를 넓혀요'}</small><button data-b="x">✕</button>` : '<small>설치물을 고르거나, 갑판의 물건을 눌러 옮기거나 치워요</small>'; ship.highlight(null); }
  $('bgrp').innerHTML = '';
  const stk = Object.entries(STOCK()).filter(([t, n]) => n > 0 && SHIP_ITEMS[t]), bD = SHIP_ITEMS.bench, bOk = ship.count('bench') < bD.max && hasAll(bD.cost);
  $('bpal').innerHTML = `<button data-pick="bench" class="${BUILD.pick === 'bench' ? 'on' : ''}${bOk ? '' : ' dim'}"><b>제작대</b><em>${ship.count('bench')}/1 · 판자로 짜요</em><span class="need">${costTxt(bD.cost)}</span></button>`
    + stk.map(([t, n]) => `<button data-pick="${t}" class="${BUILD.pick === t ? 'on' : ''}"><b>${SHIP_ITEMS[t].name}</b><em>창고 ${n}</em></button>`).join('')
    + (ship.count('bench') ? `<button data-b="craft" class="go"><b>제작대 열기 ▸</b><em>구조물 만들기</em></button>` : '')
    + (stk.length ? '' : `<small class="hint">${ship.count('bench') ? '제작대에서 만든 구조물이 여기 창고에 쌓여요' : '먼저 판자로 제작대를 짜서 갑판에 놓아요'}</small>`);
}
$('build').addEventListener('click', e => { const b = e.target.closest('button'); if (!b || b.disabled) return; const SH = ship.SH, sel = BUILD.sel;
  if (b.id === 'bdone') return setBuild(false);
  if (b.dataset.grp) BUILD.grp = b.dataset.grp;
  if (b.dataset.pick) { BUILD.pick = BUILD.pick === b.dataset.pick ? null : b.dataset.pick; BUILD.sel = null; BUILD.moving = false; }
  if (b.dataset.rs) { const [dW, dL] = b.dataset.rs.split(',').map(Number), grow = dW + dL > 0, c = rowCost(dW ? SH.L : SH.W);
    if (ship.canResize(SH.W + dW, SH.L + dL)) return; if (grow) { if (!hasAll(c)) return; for (const [k, v] of Object.entries(c)) INV[k] -= v; } else for (const [k, v] of Object.entries(c)) INV[k] += v;
    ship.resize(SH.W + dW, SH.L + dL); ship.showGrid(true); toast(grow ? '배가 커졌어요' : '배를 줄였어요'); sfx.burst(.35, 300, 700, .4); renderBag(); }
  if (b.dataset.hull && b.dataset.hull !== SH.hull) { const H2 = HULLS[b.dataset.hull];
    if (!nearShore()) { toast('섬 가까이에서 바꿀 수 있어요'); return; } if (!hasAll(H2.cost)) { toast('재료가 모자라요'); return; }
    for (const [k, v] of Object.entries(H2.cost)) INV[k] -= v; for (const [k, v] of Object.entries(HULLS[SH.hull].cost)) INV[k] += Math.floor(v / 2);   // 헌 배는 절반을 재료로 돌려받는다
    const back = ship.setHull(b.dataset.hull); for (const it of back) for (const [k, v] of Object.entries(SHIP_ITEMS[it.t].cost)) INV[k] += v;
    BUILD.sel = null; BUILD.pick = null; ship.showGrid(true); toast(H2.name + '을(를) 지었어요' + (back.length ? ' · 자리가 없어 ' + back.length + '개를 치웠어요' : '')); sfx.burst(.6, 200, 900, .5); sfx.ding(); renderBag(); }
  if (b.dataset.b === 'armor') { const c = armorCost(); if (SH.armor) { for (const [k, v] of Object.entries(c)) INV[k] += v; ship.setArmor(false); toast('쇠 덧판을 뗐어요'); } else { if (!hasAll(c)) { toast('재료가 모자라요'); return; } for (const [k, v] of Object.entries(c)) INV[k] -= v; ship.setArmor(true); toast('선체에 쇠 덧판을 댔어요'); sfx.burst(.5, 800, 200, .5); } ship.showGrid(true); renderBag(); }
  if (b.dataset.b === 'hulls') return openRefit();
  if (b.dataset.b === 'craft') { setBuild(false); return openCraft(); }
  if (b.dataset.b === 'x') { BUILD.sel = null; BUILD.pick = null; BUILD.moving = false; }
  if (b.dataset.b === 'move' && sel) BUILD.moving = !BUILD.moving;
  if (b.dataset.b === 'rot' && sel) { const r0 = sel.r; sel.r = (sel.r + 1) % 4; const e = ship.fits(sel, sel); if (e) { sel.r = r0; toast('돌릴 자리가 없어요'); } else ship.changed(); }
  if (b.dataset.b === 'del' && sel) { const D = SHIP_ITEMS[sel.t]; if (sel.t === 'bench') for (const [k, v] of Object.entries(D.cost)) INV[k] += v; else STOCK()[sel.t] = (STOCK()[sel.t] || 0) + 1; ship.remove(sel); BUILD.sel = null; BUILD.moving = false; toast(D.name + (sel.t === 'bench' ? ' 치움 · 판자를 돌려받았어요' : ' 치움 · 창고에 넣었어요')); renderBag(); }
  renderBuild(); });
// —— 미리보기 그리기: 따로 둔 작은 렌더러로 설치물 그림(제작 카드)과 배 모습(배 개편)을 그린다 ——
const PV = { r: null, sc: null, cam: null, cache: {} };
function pvInit() { if (PV.r) return PV;
  PV.r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); PV.r.setPixelRatio(Math.min(2, devicePixelRatio || 1)); PV.r.toneMapping = THREE.ACESFilmicToneMapping; PV.r.toneMappingExposure = 1.1; PV.r.shadowMap.enabled = true;
  PV.sc = new THREE.Scene(); PV.cam = new THREE.PerspectiveCamera(30, 4 / 3, .05, 200);
  PV.sc.add(new THREE.HemisphereLight('#d8e6ff', '#3a2a1c', 1.3)); const k = new THREE.DirectionalLight('#fff0da', 2.6); k.position.set(5, 8, 4); k.castShadow = true; k.shadow.mapSize.set(1024, 1024); Object.assign(k.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8 }); PV.sc.add(k);
  const f = new THREE.DirectionalLight('#9ab8ff', .7); f.position.set(-5, 3, -4); PV.sc.add(f); return PV; }
function pvFrame(obj, w, h, dir = [1.1, .85, 1.35], k = 1.25) { const P = pvInit(); P.r.setSize(w, h, false); P.cam.aspect = w / h; P.cam.updateProjectionMatrix();
  const bx = new THREE.Box3().setFromObject(obj), c = bx.getCenter(new THREE.Vector3()), sz = bx.getSize(new THREE.Vector3()), r = Math.max(sz.x, sz.y * 1.1, sz.z) * k, d = new THREE.Vector3(...dir).normalize();
  P.cam.position.copy(c).addScaledVector(d, r / Math.tan(P.cam.fov * Math.PI / 360) * .62); P.cam.lookAt(c); }
function itemThumb(t) { if (PV.cache[t]) return PV.cache[t]; const P = pvInit(), g = ship.previewItem(t); g.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
  const fl = new THREE.Mesh(new THREE.PlaneGeometry(6, 6).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: .35 })); fl.receiveShadow = true;
  P.sc.add(g, fl); pvFrame(g, 220, 160); P.r.render(P.sc, P.cam); const url = P.r.domElement.toDataURL(); P.sc.remove(g, fl); return (PV.cache[t] = url); }

// —— 제작대: 판자로 짠 제작대를 누르면 열린다. 위에는 갈래 탭, 아래에는 그림·설명·비용 카드가 가로로 늘어선다 ——
const CRAFT = { open: false, grp: '재료' };
const STOCK = () => ship.SH.stock;
function openCraft() { CRAFT.open = true; $('craftui').classList.add('open'); renderCraft(); sfx.whoosh(); }
function closeCraft() { CRAFT.open = false; $('craftui').classList.remove('open'); }
function renderCraft() { if (!CRAFT.open) return; const tabs = ['재료', ...Object.keys(BGRP)], g = CRAFT.grp;
  $('ctabs').innerHTML = tabs.map(k => `<button data-cg="${k}" class="${k === g ? 'on' : ''}">${k}</button>`).join('');
  $('cmat').innerHTML = MATS.map(k => `<span><img src="${icon(k)}" alt="">${INAME[k]} <b>${INV[k]}</b></span>`).join('');
  let html = '';
  if (g === '재료') html = RECIPES.map(r => { const ok = Object.entries(r.need).every(([k, v]) => INV[k] >= v) && (!r.can || r.can()), prod = { rope: 'rope', plank: 'plank', rope2: 'rope', cloth: 'cloth' }[r.id] || 'plank';
    return `<div class="card"><div class="pic icon"><img src="${icon(prod)}" alt=""></div><b>${r.name}</b><small>${typeof r.desc === 'function' ? r.desc() : r.desc}</small><span class="need">${costTxt(r.need)}</span><button data-cm="${r.id}" ${ok ? '' : 'disabled'}>만들기</button></div>`; }).join('');
  else html = (BGRP[g] || []).filter(t => t !== 'bench').map(t => { const D = SHIP_ITEMS[t], have = ship.count(t) + (STOCK()[t] || 0), lk = D.lock != null && !WRLD.lit.has(D.lock), full = have >= D.max, ok = !lk && !full && hasAll(D.cost), st = STOCK()[t] || 0;
    return `<div class="card${ok ? '' : ' dim'}"><div class="pic"><img src="${itemThumb(t)}" alt=""></div><b>${D.name}</b><small>${D.desc}</small><span class="need">${lk ? '<i class="miss">잠김 · ' + LH_NAME[D.lock] + '을 밝혀요</i>' : costTxt(D.cost)}</span>
      <em>배 위 ${ship.count(t)} · 창고 ${st} · 최대 ${D.max}</em><div class="row"><button data-ct="${t}" ${ok ? '' : 'disabled'}>${full ? '다 만들었어요' : '만들기'}</button>${st ? `<button data-cp="${t}" class="go">놓기</button>` : ''}</div></div>`; }).join('');
  $('ccards').innerHTML = html; }
$('craftui').addEventListener('click', e => { const b = e.target.closest('button'); if (e.target.id === 'craftui') return closeCraft(); if (!b || b.disabled) return;
  if (b.id === 'cclose') return closeCraft();
  if (b.id === 'cbuild') { closeCraft(); return setBuild(true); }
  if (b.dataset.cg) { CRAFT.grp = b.dataset.cg; $('ccards').scrollLeft = 0; }
  if (b.dataset.cm) { const r = RECIPES.find(r => r.id === b.dataset.cm); if (!r || (r.can && !r.can()) || !hasAll(r.need)) return; for (const [k, v] of Object.entries(r.need)) INV[k] -= v; r.make(); sfx.ding(); renderBag(); }
  if (b.dataset.ct) { const t = b.dataset.ct, D = SHIP_ITEMS[t]; if (!hasAll(D.cost) || ship.count(t) + (STOCK()[t] || 0) >= D.max) return; for (const [k, v] of Object.entries(D.cost)) INV[k] -= v; STOCK()[t] = (STOCK()[t] || 0) + 1; ship.save(); toast(D.name + ' 완성 · 창고에 넣었어요'); sfx.burst(.3, 500, 1200, .35); sfx.ding(); renderBag(); }
  if (b.dataset.cp) { const t = b.dataset.cp; closeCraft(); setBuild(true); BUILD.pick = t; renderBuild(); toast('놓을 칸을 눌러요'); return; }
  renderCraft(); });

// —— 배 개편: 왼쪽에 선체 1~7, 오른쪽에 고른 배의 돌아가는 모습과 특징·필요 기술 Lv·비용·필요 인력 ——
// 기술 Lv = 1 + 밝힌 등대 수(등대마다 옛 기술을 되찾는다). 인력 = 나 1명 + 동료(아직 없음). 인력이 모자라면 한 명마다 8%씩 느려진다(최대 24%).
const techLv = () => 1 + WRLD.lit.size, crewNow = () => 1;
const crewK = () => { const need = HULLS[ship.SH.hull].crew || 1; return Math.max(.76, 1 - .08 * Math.max(0, need - crewNow())); };
const HULL_ORDER = Object.keys(HULLS).sort((a, b) => HULLS[a].lv - HULLS[b].lv || HULLS[a].cost.plank - HULLS[b].cost.plank);
const REFIT = { open: false, sel: null, g: null, t0: 0 };
function openRefit() { REFIT.open = true; REFIT.sel = ship.SH.hull; $('refit').classList.add('open'); const P = pvInit(); $('rview').appendChild(P.r.domElement); renderRefit(); sfx.whoosh(); }
function closeRefit() { REFIT.open = false; $('refit').classList.remove('open'); if (REFIT.g) { PV.sc.remove(REFIT.g); REFIT.g = null; } }
function refitModel() { if (REFIT.g) PV.sc.remove(REFIT.g); const g = ship.previewHull(REFIT.sel, ship.SH.W, ship.SH.L); g.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
  if (!PV.water) { PV.water = new THREE.Mesh(new THREE.CircleGeometry(60, 64).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#1e5a78', roughness: .6, metalness: .1, transparent: true, opacity: .72 })); PV.water.receiveShadow = true; }
  const root = new THREE.Group(); root.add(g, PV.water); REFIT.g = root; REFIT.hull = g; PV.sc.add(root);
  g.updateMatrixWorld(true); const bx = new THREE.Box3().setFromObject(g), sp = bx.getBoundingSphere(new THREE.Sphere()); REFIT.c = sp.center.clone(); REFIT.c.x = REFIT.c.z = 0; REFIT.c.y = Math.max(bx.min.y + (bx.max.y - bx.min.y) * .38, .3);
  REFIT.R = Math.max(Math.hypot(bx.max.x - bx.min.x, bx.max.z - bx.min.z) / 2, (bx.max.y - Math.max(0, bx.min.y)) * .62); }
// 배 미리보기: 돌아도 크기가 출렁이지 않게 처음 잰 둘레로 한 번 맞추고, 좁은 쪽 시야각에 배 전체가 들어오게 한다
function refitFrame(w, h) { const P = pvInit(); P.r.setSize(w, h, false); P.cam.fov = 30; P.cam.aspect = w / h; P.cam.updateProjectionMatrix();
  const vf = P.cam.fov * Math.PI / 360, hf = Math.atan(Math.tan(vf) * P.cam.aspect), d = REFIT.R / Math.sin(Math.min(vf, hf)) * 1.04, dir = new THREE.Vector3(1, .36, 1.25).normalize();
  P.cam.position.copy(REFIT.c).addScaledVector(dir, d); P.cam.lookAt(REFIT.c); }
const bar = v => `<i class="bar"><u style="width:${Math.round(Math.min(1, v) * 100)}%"></u></i>`;
function renderRefit() { if (!REFIT.open) return; const cur = ship.SH.hull, lv = techLv();
  $('rlist').innerHTML = HULL_ORDER.map((k, n) => { const H = HULLS[k], lk = H.lv > lv; return `<button data-rh="${k}" class="${k === REFIT.sel ? 'on' : ''}${lk ? ' dim' : ''}"><span class="no">${n + 1}</span><b>${H.name}</b><em>${k === cur ? '지금 배' : lk ? '기술 Lv ' + H.lv + ' 필요' : 'Lv ' + H.lv}</em></button>`; }).join('');
  const k = REFIT.sel, H = HULLS[k], near = nearShore(), isCur = k === cur, lkd = H.lv > lv, crew = crewNow(), ok = !isCur && !lkd && near && hasAll(H.cost);
  $('rinfo').innerHTML = `<h3>${H.name}</h3><p>${H.desc}</p>
    <div class="stats"><span>빠르기</span>${bar(H.spd / 1.35)}<span>파도에 강함</span>${bar((1.2 - H.wash) / 1)}<span>돌기</span>${bar(H.turn / 1.2)}<span>갑판</span><b>폭 ${H.minW}~${H.maxW} · 길이 ${H.minL}~${H.maxL}칸</b></div>
    <div class="req"><div><span>필요 기술 Lv</span><b class="${lkd ? 'miss' : 'have'}">${H.lv}</b><small>지금 Lv ${lv} · 등대를 밝힐 때마다 1씩 올라요</small></div>
    <div><span>필요 인력</span><b class="${crew < H.crew ? 'miss' : 'have'}">${H.crew}명</b><small>지금 ${crew}명${crew < H.crew ? ' · 모자라면 ' + Math.round((1 - Math.max(.76, 1 - .08 * (H.crew - crew))) * 100) + '% 느려요' : ''}</small></div>
    <div class="cost"><span>비용</span><span class="need">${isCur ? '<i>지금 타는 배예요</i>' : costTxt(H.cost)}</span>${isCur ? '' : '<small>헌 배는 재료의 절반을 돌려받아요</small>'}</div></div>
    <button id="rgo" ${ok ? '' : 'disabled'}>${isCur ? '지금 배' : lkd ? '기술 Lv이 모자라요' : !near ? '섬 가까이에서 바꿀 수 있어요' : !hasAll(H.cost) ? '재료가 모자라요' : '이 배로 개편하기'}</button>`;
  refitModel(); }
function refitTick(t) { if (!REFIT.open || !REFIT.g) return; const el = $('rview'), w = el.clientWidth, h = el.clientHeight; if (w < 10 || h < 10) return;
  REFIT.hull.rotation.y = t * .35; REFIT.hull.position.y = Math.sin(t * 1.3) * .03; REFIT.hull.rotation.z = Math.sin(t * 1.1) * .015;
  refitFrame(w, h); PV.r.render(PV.sc, PV.cam); }
$('refit').addEventListener('click', e => { const b = e.target.closest('button'); if (e.target.id === 'refit') return closeRefit(); if (!b || b.disabled) return;
  if (b.id === 'rclose') return closeRefit();
  if (b.id === 'rbuild') { closeRefit(); return setBuild(true); }
  if (b.dataset.rh) REFIT.sel = b.dataset.rh;
  if (b.id === 'rgo') { const k = REFIT.sel, H2 = HULLS[k], SH = ship.SH; if (k === SH.hull || H2.lv > techLv() || !nearShore() || !hasAll(H2.cost)) return;
    for (const [k2, v] of Object.entries(H2.cost)) INV[k2] -= v; for (const [k2, v] of Object.entries(HULLS[SH.hull].cost)) INV[k2] += Math.floor(v / 2);
    const back = ship.setHull(k); for (const it of back) STOCK()[it.t] = (STOCK()[it.t] || 0) + 1; ship.save();
    BUILD.sel = null; BUILD.pick = null; ship.showGrid(BUILD.on); toast(H2.name + '(으)로 개편했어요' + (back.length ? ' · 자리가 없는 ' + back.length + '개는 창고로' : '')); sfx.burst(.6, 200, 900, .5); sfx.ding(); renderBag(); renderBuild(); }
  renderRefit(); });
$('shipbtn').addEventListener('pointerdown', e => { e.preventDefault(); setBuild(!BUILD.on); });
// 제작대·배 개편은 왼쪽 위 버튼으로도 연다. 제작대는 갑판에 놓여 있어야 열린다
$('craftbtn').addEventListener('pointerdown', e => { e.preventDefault(); if (!started) return; if (!ship.count('bench')) { toast('먼저 판자 6장으로 제작대를 짜서 갑판에 놓아요 · 배 꾸미기에서'); setBuild(true); return; } if (BUILD.on) setBuild(false); openCraft(); });
$('refitbtn').addEventListener('pointerdown', e => { e.preventDefault(); if (!started) return; if (BUILD.on) setBuild(false); openRefit(); });
window.__build = { setBuild, BUILD, get INV() { return INV; }, tapCell(i, j) { raft.updateMatrixWorld(); const p = raft.localToWorld(new THREE.Vector3(ship.cellX(i), .12, ship.cellZ(j))).project(camera), r = cv.getBoundingClientRect(); buildTap(r.left + (p.x + 1) / 2 * r.width, r.top + (1 - p.y) / 2 * r.height); }, sail: toggleSail, cam: camera, pick: () => pickAction(), openCraft, openRefit, get mode() { return mode; } };   // debug / test hook

// —— Net ——
const N = { st: 'idle', t0: 0, from: new THREE.Vector3(), to: new THREE.Vector3(), it: null };

let clock = 0, nearest = null;
function throwNet() {   // the button: aim at the nearest thing in reach, or straight ahead
  if (nearest) throwAt(nearest.m.position.x, nearest.m.position.z, nearest); else throwAt(S.x + Math.sin(S.hd) * 6, S.z + Math.cos(S.hd) * 6);
}
function throwAt(tx, tz, hitItem) {
  if (!started || N.st !== 'idle') return;
  if (sailing || mode > .2) { toast('돛을 내려야 던질 수 있어요'); return; }
  if (ctrl === 'foot' && !onRaftAt(F.x, F.z)) { toast('뗏목 위에서 던질 수 있어요'); return; }
  const O = hero.root.position, dx = tx - O.x, dz = tz - O.z, d = Math.max(.01, Math.hypot(dx, dz));
  const NR = netR(); N.out = d > NR + .5; const k = N.out ? NR / d : 1;
  N.to.set(O.x + dx * k, 0, O.z + dz * k); N.dist = Math.min(d, NR);
  N.it = null;
  if (!N.out) { let best = 1.6; for (const it of items) { if (!it.alive) continue; const e = it === hitItem ? 0 : Math.hypot(it.m.position.x - tx, it.m.position.z - tz); if (e < best) { best = e; N.it = it; } } }
  N.dur = .38 + N.dist * .035; N.st = 'fly'; N.t0 = clock; N.lift = false;
  RET.t0 = clock; RET.bad = N.out; reticle.position.set(tx, .05, tz); reticle.material.color.set(N.out ? '#ff6a5a' : '#ffd25a');
  if (N.out) ringFlash = clock;
  sfx.whoosh();
}
function toast(msg) { const el = $('toast'); el.textContent = msg; el.classList.remove('show'); void el.offsetWidth; el.classList.add('show'); }

// —— Sound (starts on the first tap) ——
let AC = null, seaGain = null, windGain = null;
const sfx = {
  start() { try { AC = new (window.AudioContext || window.webkitAudioContext)(); const b = AC.createBuffer(1, AC.sampleRate * 4, AC.sampleRate), d = b.getChannelData(0); let l = 0; for (let i = 0; i < d.length; i++) { l = (l + .02 * (Math.random() * 2 - 1)) / 1.02; d[i] = l * 3.5; }
    const s = AC.createBufferSource(); s.buffer = b; s.loop = true; const f = AC.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 600; seaGain = AC.createGain(); seaGain.gain.value = .25; s.connect(f).connect(seaGain).connect(AC.destination); s.start();
    const s2 = AC.createBufferSource(); s2.buffer = b; s2.loop = true; s2.playbackRate.value = 1.7; const f2 = AC.createBiquadFilter(); f2.type = 'bandpass'; f2.frequency.value = 900; f2.Q.value = 1.4; windGain = AC.createGain(); windGain.gain.value = 0; s2.connect(f2).connect(windGain).connect(AC.destination); s2.start(); } catch (e) { AC = null; } },
  burst(dur, lo, hi, vol) { if (!AC || muted) return; const n = AC.createBuffer(1, AC.sampleRate * dur, AC.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 2);
    const s = AC.createBufferSource(); s.buffer = n; const f = AC.createBiquadFilter(); f.type = 'bandpass'; f.frequency.setValueAtTime(lo, AC.currentTime); f.frequency.linearRampToValueAtTime(hi, AC.currentTime + dur); const g = AC.createGain(); g.gain.value = vol; s.connect(f).connect(g).connect(AC.destination); s.start(); },
  whoosh() { this.burst(.4, 500, 2500, .5); }, splash() { this.burst(.5, 1800, 400, .8); },
  ding() { if (!AC || muted) return; const o = AC.createOscillator(), g = AC.createGain(); o.frequency.value = 1320; g.gain.setValueAtTime(.12, AC.currentTime); g.gain.exponentialRampToValueAtTime(.001, AC.currentTime + .5); o.connect(g).connect(AC.destination); o.start(); o.stop(AC.currentTime + .5); },
};
let muted = false, started = false;
$('view').addEventListener('click', () => setFP(!VIEW.fp));
$('mute').addEventListener('click', () => { muted = !muted; setIc('mute', muted ? 'soundoff' : 'soundon', muted ? '소리 끔' : '소리 켬'); if (seaGain) seaGain.gain.value = muted ? 0 : .25; });
const QN = ['가볍게', '고화질', '최고'];
$('qual').addEventListener('click', () => { Q = (Q + 2) % 3; HQ = Q > 0; setIc('qual', QI[Q], '화질: ' + QN[Q]); key.castShadow = HQ; try { localStorage.setItem('drift-q', ['low', 'high', 'ultra'][Q]); } catch (e) {} resize(); });
setIc('qual', QI[Q], '화질: ' + QN[Q]); key.castShadow = HQ;
let clkTxt = '', wxTxt = '';
// 계절·시간은 지금 상태만 보여 줘요(누르면 바뀌지 않음)
const beginGame = () => { started = true; sfx.start(); resize(); };
let goBusy = false;
function goStart() {
  if (goBusy || started) return; goBusy = true;
  if (new URLSearchParams(location.search).has('skipintro') || window.__cont) { $('start').classList.add('gone'); return beginGame(); }
  // 도입부를 준비하는 동안(폰에서 몇 초) 첫 화면에 '출항 준비 중'을 띄워 둔다 · 준비가 실패하면 도입부 없이 바로 시작
  $('start').classList.add('prep'); { const ld = document.querySelector('#start .ld'); if (ld) ld.textContent = '출항 준비 중…'; }
  if (!INTRO) { INTRO = createIntro({ renderer, camera, mainScene: scene, sea: SEA, getMuted: () => muted, onEnd: beginGame }); window.__INTRO = INTRO; }
  INTRO.start().then(() => { $('start').classList.add('gone'); resize(); })
    .catch(e => { console.error('intro failed', e); try { INTRO.skip(); } catch (e2) {} INTRO = null; $('start').classList.add('gone'); if (!started) beginGame(); resize(); });
}
$('start').addEventListener('click', goStart);
$('introskip').addEventListener('click', () => INTRO && INTRO.skip());

// —— World helpers ——
const windAngle = t => .8 + 1.1 * Math.sin(t * .011) + .6 * Math.sin(t * .027 + 2);          // direction the wind blows toward
function currentAt(x, z) { const o1 = WRLD.ox * .0137, o2 = WRLD.oz * .0137, a = fbm(x / 260 + o1, z / 260 + o2, 77, 2) * 12.57, m = .1 + .4 * fbm(x / 340 + 9 + o2, z / 340 + o1, 78, 2); return { x: Math.sin(a) * m, z: Math.cos(a) * m }; }
const DIR8 = ['북', '북동', '동', '남동', '남', '남서', '서', '북서'], dirName = a => DIR8[((Math.round(Math.atan2(Math.sin(a), -Math.cos(a)) / (Math.PI / 4)) % 8) + 8) % 8];
function toLocal(x, z) { const dx = x - S.x, dz = z - S.z, c = Math.cos(S.hd), s2 = Math.sin(S.hd); return { x: dx * c - dz * s2, z: dx * s2 + dz * c }; }
function onRaftAt(x, z) { const l = toLocal(x, z), rr = raftRect(); return Math.abs(l.x - rr.cx) < rr.hw - .05 && Math.abs(l.z - rr.cz) < rr.hd - .05; }
function raftLand(x, z) { const rr = raftRect(), c = Math.cos(S.hd), s2 = Math.sin(S.hd); let k = 0;
  for (const [u, v] of [[0, 0], [-1, -1], [1, -1], [-1, 1], [1, 1], [0, 1], [0, -1], [1, 0], [-1, 0]]) { const lx = rr.cx + u * rr.hw, lz = rr.cz + v * rr.hd; k += Math.max(0, groundAt(x + lx * c + lz * s2, z - lx * s2 + lz * c).h + .32); }
  return k; }
const raftHits = (x, z, px, pz) => { const k = raftLand(x, z); return k > 0 && k >= raftLand(px, pz) - 1e-4; };
function slopeAt(x, z) { const e = .3; return Math.hypot(groundAt(x + e, z).h - groundAt(x - e, z).h, groundAt(x, z + e).h - groundAt(x, z - e).h) / (2 * e); }
function canStand(x, z) { if (onRaftAt(x, z)) return true;
  if (!onRaftAt(F.x, F.z)) { const g1 = groundAt(x, z).h, g0 = groundAt(F.x, F.z).h; if (g1 > -.3 && g1 > g0 + .002 && slopeAt(x, z) > 1.1) { F.steep = (F.steep || 0) + 1; return false; } } for (const o of solids) if ((x - o.x) ** 2 + (z - o.z) ** 2 < (o.r + .22) ** 2) return false; return true; }

// —— Survival, bag, crafting, farming ——
const ST = { food: 100, water: 100, hp: 100, sta: 100 };   // sta = 기력: 수영·벌목에 쓰고, 쉬면 찬다
const STA = { low: false, cost: { swimGrab: 20, chop: 12 } }, CHOP = { at: -1e9, face: 0 }, felled = new Set(), FELL = [];
const INV = { plank: 0, rope: 0, fiber: 0, wood: 0, stone: 0, coconut: 0, seed: 1, potato: 0, water: 1, barrel: 0, cloth: 0, baked: 0, iron: 0, egg: 0, honey: 0, fish: 0, dryfish: 0, smoked: 0 };
const INAME = { plank: '판자', rope: '밧줄', fiber: '섬유', wood: '나뭇가지', stone: '돌', coconut: '코코넛', seed: '씨감자', potato: '감자', water: '빗물', barrel: '빈 통', cloth: '돛천', baked: '군감자', iron: '쇠붙이', egg: '달걀', honey: '꿀', fish: '생선', dryfish: '마른 생선', smoked: '훈제 생선' };
const EAT = { fish: { food: 12, water: 3, verb: '먹기' }, dryfish: { food: 30, water: 0, verb: '먹기' }, smoked: { food: 44, water: 0, verb: '먹기' }, egg: { food: 16, water: 2, verb: '먹기' }, honey: { food: 14, water: 6, verb: '먹기' }, baked: { food: 48, water: 0, verb: '먹기' }, coconut: { food: 12, water: 18, verb: '먹기' }, potato: { food: 32, water: 0, verb: '먹기' }, water: { food: 0, water: 35, verb: '마시기' } };
const RECIPES = [
  { id: 'rope', name: '밧줄', need: { fiber: 3 }, desc: '섬유를 꼬아 만든 밧줄', make() { INV.rope++; } },
  { id: 'plank', name: '판자 켜기', need: { wood: 3 }, desc: '나뭇가지를 다듬어 판자로 · 제작대가 있어야 해요', bench: true, can: () => ship.count('bench') > 0, make() { INV.plank++; } },
  { id: 'rope2', name: '굵은 밧줄', need: { fiber: 5 }, desc: '한 번에 밧줄 두 타래 · 제작대가 있어야 해요', bench: true, can: () => ship.count('bench') > 0, make() { INV.rope += 2; } },
  { id: 'cloth', name: '돛천', need: { fiber: 4 }, desc: '섬유를 짜서 만든 천 · 돛대와 천막에 써요', make() { INV.cloth++; } },
];
const GNAME = { coconut: '코코넛', wood: '나뭇가지', stone: '돌', fiber: '섬유' };
function loot(type) {
  const got = [];
  const add = (k, n) => { INV[k] += n; got.push(INAME[k] + ' +' + n); };
  if (type === 'plank') add('plank', 1);
  else if (type === 'crate') { add('plank', 2); if (Math.random() < .55) add('seed', 1); if (Math.random() < .4) add('rope', 1); if (Math.random() < .3) add('iron', 1); }
  else if (type === 'barrel') { add('barrel', 1); add('water', 1); if (Math.random() < .2) add('iron', 1); }
  else if (type === 'fiber') { add('fiber', 2); if (Math.random() < .35) add('seed', 1); }
  else add(type, 1);
  toast(got.join(' · ')); renderBag();
}
function consume(k) { const e = EAT[k]; if (!e || INV[k] < 1) return; INV[k]--; const shK = ship.count('shelf') ? 1.25 : 1; ST.food = Math.min(100, ST.food + e.food * shK); ST.water = Math.min(100, ST.water + e.water); sfx.ding(); toast(INAME[k] + ' ' + e.verb); renderBag(); }
// planter on the raft: plant a seed potato → 3 growth stages → harvest
const GROW = 35, TAG = { it: null, ttl: 0 };
function sleep() {   // 해먹: 화면이 어두워졌다 밝아지면 아침, 체력은 차고 배는 고프다
  const fd = $('fade'); fd.style.transition = 'opacity .6s'; fd.style.opacity = 1; sfx.whoosh();
  setTimeout(() => { const st = ATM.st; if (st.p > .06) st.day++; st.p = .06; ATM.update(0, true); ST.hp = 100; ST.sta = 100; ST.food = Math.max(0, ST.food - 15); ST.water = Math.max(0, ST.water - 20); fd.style.opacity = 0; toast('잘 잤어요 · 아침이에요'); }, 900); }
const cropTxt = it => { const C = it.c, pct = C.st >= 4 ? 100 : C.st ? Math.round(((C.st - 1) * GROW + C.t) / (3 * GROW) * 100) : 0; return `<b>감자</b> ${ship.STAGE[C.st]}${C.st ? ` · ${pct}%` : ' · 씨감자를 심어요'}`; };   // 텃밭·빗물받이는 갑판 설치물(ship.js): 각자 상태(it.c)를 가진다
{ const p0 = ship.planters[0]; if (p0 && !localStorage.getItem('drift-ship')) p0.c.st = 2; }   // 첫 출항: 텃밭에 감자가 자라고 있다
const fitPos = (it, y = .3) => it.g.localToWorld(_w.set(0, y, 0)).clone();
// the one big context button: 그물 / 줍기 / 심기 / 수확 / 물 받기
let ACT = null;
function pickAction() {
  { const pa = PIR.act(clock); if (pa) return pa; }
  { const sa = SITE.act(ctrl === 'foot' ? hero.root.position : S, ctrl === 'foot'); if (sa) return sa; }
  if (ctrl === 'raft') return { label: '그물', sub: '가까운 표류물', ready: !!nearest && N.st === 'idle' && !sailing, run: throwNet };
  const hp = hero.root.position;
  if (!SV) for (const it of islets) { const I = it.I; if (!I.lp) continue; const d = lhDoor(I); if (Math.hypot(d.x - hp.x, d.z - hp.z) < 2.5) {
    const key = I.cx + ':' + I.cz;
    if (I.big) { const i = I.big - 1; if (WRLD.lit.has(i)) return { label: '등대 쉼터', sub: '쉬기 · 빛길 · 기록', ready: true, run: () => PROG.haven(I) };
      if (!charted.has(key)) return { label: '등록', sub: '주변 지도', ready: true, run: () => startSurvey(I) };
      return { label: '점등', sub: PROG.needTxt(i), ready: true, run: () => PROG.offer(I) }; }
    return charted.has(key) ? { label: '등대', sub: '지도 등록됨', ready: false, run: null } : { label: '등록', sub: '주변 지도', ready: true, run: () => startSurvey(I) }; } }
  let best = null, bd = 1.6; for (const it of gathers) { if (!it.alive) continue; const d = Math.hypot(it.wx - hp.x, it.wz - hp.z); if (d < bd) { bd = d; best = it; } }
  if (best) return { label: '줍기', sub: GNAME[best.kind], ready: true, run: () => { best.alive = false; best.m.visible = false; picked.add(best.id); loot(best.kind); sfx.burst(.15, 900, 1600, .3); refreshLists(); } };
  if (!F.swim && !onRaftAt(F.x, F.z)) { let tp = null, td = 1.5;   // 벌목: 섬의 야자나무 곁에서 도끼질 3번이면 쓰러진다
    for (const it of islets) { if (Math.hypot(it.x - hp.x, it.z - hp.z) > it.r + 4) continue; it.palms.forEach((pl, k) => { if (!pl.visible || pl.userData.fall) return; const d = Math.hypot(it.x + pl.position.x - hp.x, it.z + pl.position.z - hp.z); if (d < td) { td = d; tp = { it, pl, k }; } }); }
    if (tp) { const c = STA.cost.chop, n = tp.pl.userData.hits || 0, ok = ST.sta >= c;
      return { label: '나무 베기', sub: ok ? '기력 ' + c + ' · ' + n + '/3' : '기력이 모자라요', ready: ok, run: () => chopPalm(tp) }; } }
  if (onRaftAt(F.x, F.z)) {
    let pl = null, pd = 1.9; for (const it of ship.planters) { const pp = fitPos(it), d = Math.hypot(pp.x - hp.x, pp.z - hp.z) - (it.mult ? .5 : 0); if (d < pd && d < 1.4) { pd = d; pl = it; } }
    if (pl) { const C = pl.c;
      if (C.st === 0) return { label: '심기', sub: INV.seed ? '씨감자 ' + INV.seed : '씨감자 없음', ready: INV.seed > 0, run: () => { if (!INV.seed) return; INV.seed--; C.st = 1; C.t = 0; ship.save(); toast('씨감자를 심었어요'); renderBag(); } };
      if (C.st === 4) return { label: '수확', sub: '감자', ready: true, run: () => { const m = pl.mult || 1; C.st = 0; INV.potato += 2 * m; INV.seed += m; ship.save(); toast('감자 +' + 2 * m + ' · 씨감자 +' + m); sfx.ding(); renderBag(); } };
      return { label: '자라는 중', sub: Math.round(((C.st - 1) * GROW + C.t) / (3 * GROW) * 100) + '%', ready: false, run: null };
    }
    { let best = null, bd = 1.35; for (const it of [...ship.hearths, ...ship.stills, ...ship.items2('hammock'), ...ship.items2('repair'), ...ship.items2('engine'), ...ship.items2('medkit'), ...ship.coops, ...ship.saplings, ...ship.hives, ...ship.racks, ...ship.smokers, ...ship.cabins, ...ship.fishspots, ...ship.traps, ...ship.items2('chart'), ...ship.bells, ...ship.dinghies, ...ship.flares, ...ship.cranes, ...ship.ladders, ...ship.bunks, ...ship.items2('bench')]) { const p = fitPos(it), d = Math.hypot(p.x - hp.x, p.z - hp.z); if (d < bd) { bd = d; best = it; } }
      if (best) { const T = best.t, C = best.c;
        if (T === 'hearth') { if (C.fuel <= 0) return { label: '불 지피기', sub: INV.wood ? '나뭇가지 ' + INV.wood : '나뭇가지 없음', ready: INV.wood > 0, run: () => { if (!INV.wood) return; INV.wood--; C.fuel = 150; sfx.burst(.5, 300, 1200, .35); renderBag(); } };
          if (INV.potato) return { label: '굽기', sub: '감자 ' + INV.potato, ready: true, run: () => { if (!INV.potato) return; INV.potato--; INV.baked++; toast('군감자 +1'); sfx.burst(.3, 900, 500, .25); renderBag(); } };
          return { label: '불 타는 중', sub: '구울 감자가 없어요', ready: false, run: null }; }
        if (T === 'still') { if (C.w > 0) return { label: '물 받기', sub: '식수 ' + C.w + '/3', ready: true, run: () => { INV.water += C.w; toast('식수 +' + C.w); C.w = 0; renderBag(); } };
          return { label: '증류 중', sub: ship.fireLit() ? '물이 모이는 중' : '화덕에 불이 필요해요', ready: false, run: null }; }
        if (T === 'engine') return ship.ENG.on ? { label: '기관 끄기', sub: '나뭇가지 ' + INV.wood, ready: true, run: () => { ship.ENG.on = false; sfx.burst(.4, 300, 80, .4); } } : { label: '기관 켜기', sub: INV.wood ? '나뭇가지 ' + INV.wood : '땔감 없음', ready: INV.wood > 0, run: () => { if (!INV.wood) return; ship.ENG.on = true; ship.ENG.burn = 0; toast('기관이 돌아요'); sfx.burst(.8, 120, 400, .6); } };
        if (T === 'medkit') return { label: '치료', sub: '섬유 2 · 체력 +30', ready: INV.fiber >= 2 && ST.hp < 100, run: () => { if (INV.fiber < 2) return; INV.fiber -= 2; ST.hp = Math.min(100, ST.hp + 30); toast('상처를 돌봤어요'); sfx.ding(); renderBag(); } };
        if (T === 'coop') return C.eggs ? { label: '달걀 줍기', sub: '달걀 ' + C.eggs, ready: true, run: () => { INV.egg += C.eggs; toast('달걀 +' + C.eggs); C.eggs = 0; sfx.ding(); renderBag(); } }
          : C.feed > 0 ? { label: '닭이 먹는 중', sub: '곧 알을 낳아요', ready: false, run: null } : { label: '모이 주기', sub: '섬유 1', ready: INV.fiber > 0, run: () => { if (!INV.fiber) return; INV.fiber--; C.feed = 150; toast('모이를 줬어요'); renderBag(); } };
        if (T === 'sapling') return C.n ? { label: '코코넛 따기', sub: '코코넛 ' + C.n, ready: true, run: () => { INV.coconut += C.n; toast('코코넛 +' + C.n); C.n = 0; sfx.ding(); renderBag(); } } : { label: C.g < 1 ? '자라는 중' : '열매 맺는 중', sub: '야자 ' + Math.round(Math.min(1, C.g) * 100) + '%', ready: false, run: null };
        if (T === 'hive') return C.h ? { label: '꿀 뜨기', sub: '꿀 ' + C.h, ready: true, run: () => { INV.honey += C.h; toast('꿀 +' + C.h); C.h = 0; sfx.ding(); renderBag(); } } : { label: '벌이 일하는 중', sub: ship.count('flower') ? '꽃 ' + ship.count('flower') + '개' : '꽃 화분이 필요해요', ready: false, run: null };
        if (T === 'bench') return { label: '제작대', sub: '구조물 만들기', ready: true, run: openCraft };
        if (T === 'hammock' || T === 'cabin' || T === 'bunk') return { label: '자기', sub: '아침까지', ready: true, run: sleep };
        if (T === 'rack') { if (C.n && C.t >= ship.DRY) return { label: '거두기', sub: '마른 생선 ' + C.n, ready: true, run: () => { INV.dryfish += C.n; toast('마른 생선 +' + C.n); C.n = 0; C.t = 0; ship.save(); sfx.ding(); renderBag(); } };
          if (INV.fish && C.n < 3) return { label: '생선 널기', sub: '생선 ' + INV.fish, ready: true, run: () => { if (!INV.fish) return; INV.fish--; C.n++; C.t = 0; ship.save(); renderBag(); } };
          return { label: C.n ? '마르는 중' : '건조대', sub: C.n ? Math.round(C.t / ship.DRY * 100) + '%' : '생선이 필요해요', ready: false, run: null }; }
        if (T === 'smoker') return { label: '훈제하기', sub: '생선 ' + INV.fish + ' · 나뭇가지 ' + INV.wood, ready: INV.fish > 0 && INV.wood > 0, run: () => { if (!INV.fish || !INV.wood) return; INV.fish--; INV.wood--; INV.smoked++; C.on = 15; toast('훈제 생선 +1'); sfx.burst(.5, 300, 900, .3); renderBag(); } };
        if (T === 'fishspot') { if (C.cast > 0) return { label: '입질 기다리는 중', sub: '찌를 보세요', ready: false, run: null };
          return { label: '낚시', sub: mode > .2 ? '배를 멈춰야 해요' : '생선 ' + INV.fish, ready: mode < .2, run: () => { if (mode > .2) return; C.cast = 4 + Math.random() * 5; sfx.whoosh(); } }; }
        if (T === 'trap') return { label: '통발 걷기', sub: C.n ? '생선 ' + C.n : '아직 비어 있어요', ready: C.n > 0, run: () => { if (!C.n) return; INV.fish += C.n; toast('생선 +' + C.n); C.n = 0; ship.save(); sfx.splash(); renderBag(); } };
        if (T === 'chart') return { label: '해도 펴기', sub: '일곱 등대', ready: true, run: openChart };
        if (T === 'bell') return { label: '종 치기', sub: clock < BELL.until ? '표류물이 모여요' : '표류물을 불러요', ready: clock > BELL.cd, run: () => { if (clock < BELL.cd) return; BELL.until = clock + 25; BELL.cd = clock + 45; C.ring = 3; bellSfx(); toast('종소리가 퍼져요 · 표류물이 다가와요'); } };
        if (T === 'dinghy') { const tg = dinghyTarget(); return { label: '보트로 건너가기', sub: tg ? tg.I.name + ' · ' + Math.round(tg.d) + 'm' : '가까운 섬이 없어요', ready: !!tg && mode < .2, run: () => tg && mode < .2 && rowAcross(tg) }; }
        if (T === 'flare') return { label: '신호탄 쏘기', sub: '섬유 2 · 나뭇가지 1', ready: INV.fiber >= 2 && INV.wood >= 1 && !ship.flareS, run: fireFlare };
        if (T === 'crane') { if (C.dive > 0) return { label: '잠수 중', sub: '바닥을 뒤지는 중', ready: false, run: null };
          return { label: '잠수종 내리기', sub: C.cd > 0 ? '밧줄 감는 중 ' + Math.ceil(C.cd) + '초' : mode > .2 ? '배를 멈춰야 해요' : '바닥의 쇠붙이', ready: C.cd <= 0 && mode < .2, run: () => { if (C.cd > 0 || mode > .2) return; C.dive = 8; sfx.splash(); } }; }
        if (T === 'ladder') return { label: '헤엄쳐 건지기', sub: ST.sta >= STA.cost.swimGrab ? '기력 ' + STA.cost.swimGrab + ' · 가까운 표류물' : '기력이 모자라요', ready: mode < .2 && ST.sta >= STA.cost.swimGrab, run: swimGrab };
        if (T === 'repair') return { label: '수리', sub: '선체 ' + Math.round(ship.SH.hp) + '% · 판자 2', ready: ship.SH.hp < 100 && INV.plank >= 2, run: () => { if (ship.SH.hp >= 100 || INV.plank < 2) return; INV.plank -= 2; ship.SH.hp = Math.min(100, ship.SH.hp + 25); ship.save(); toast('선체를 고쳤어요 · ' + Math.round(ship.SH.hp) + '%'); sfx.burst(.25, 200, 120, .5); renderBag(); } };
      } }
    for (const it of ship.pets) { const cp = it.cat.m.getWorldPosition(_w), C = it.c; if (Math.hypot(cp.x - hp.x, cp.z - hp.z) < 1.2) return { label: '쓰다듬기', sub: '고양이', ready: C.cd <= 0, run: () => { if (C.cd > 0) return; C.cd = 45; ST.hp = Math.min(100, ST.hp + 8); toast('고양이가 골골거려요 · 체력 +8'); sfx.ding(); } }; }
    for (const it of ship.catchers) { const cp = fitPos(it), C = it.c; if (Math.hypot(cp.x - hp.x, cp.z - hp.z) < 1.3) return { label: '물 받기', sub: '빗물 ' + C.w + '/3', ready: C.w > 0, run: () => { if (!C.w) return; INV.water += C.w; toast('빗물 +' + C.w); C.w = 0; renderBag(); } }; }
    return { label: '그물', sub: '가까운 표류물', ready: !!nearest && N.st === 'idle', run: throwNet };
  }
  if (ship.boatOut && ship.count('dinghy')) return { label: '보트로 돌아가기', sub: Math.round(Math.hypot(F.x - S.x, F.z - S.z)) + 'm', ready: true, run: rowBack };
  return { label: '—', sub: '주울 것 가까이', ready: false, run: null };
}
// —— 갑판 설치물의 쓰임: 종, 보조 보트, 신호탄, 해도, 줄사다리 ——
const BELL = { until: -1, cd: -1 };
function bellSfx() { if (!AC || muted) return; for (const [f, v] of [[392, .14], [784, .06], [1176, .03]]) { const o = AC.createOscillator(), g = AC.createGain(); o.frequency.value = f; g.gain.setValueAtTime(v, AC.currentTime); g.gain.exponentialRampToValueAtTime(.001, AC.currentTime + 3); o.connect(g).connect(AC.destination); o.start(); o.stop(AC.currentTime + 3); } }
function fadeDo(fn, msg) { const fd = $('fade'); fd.style.transition = 'opacity .5s'; fd.style.opacity = 1; sfx.whoosh(); setTimeout(() => { fn(); fd.style.opacity = 0; if (msg) toast(msg); }, 700); }
function dinghyTarget() { let best = null; for (const I of islets) { if (I.I.goal && WRLD.godT < 1) continue; const d = Math.hypot(I.x - S.x, I.z - S.z) - I.r; if (d < 110 && (!best || d < best.d)) best = { I: I.I, x: I.x, z: I.z, d: Math.max(0, d) }; } return best; }
function rowAcross(tg) { if (N.st !== 'idle' || sailing) return; const dx = tg.x - S.x, dz = tg.z - S.z, L = Math.hypot(dx, dz); let px = S.x, pz = S.z, ok = false;
  for (let s2 = 0; s2 < L; s2 += .5) { px = S.x + dx / L * s2; pz = S.z + dz / L * s2; if (groundAt(px, pz).h > .08) { ok = true; break; } }
  if (!ok) { toast('물가를 못 찾았어요'); return; } px += dx / L * 1.5; pz += dz / L * 1.5;
  fadeDo(() => { ctrl = 'foot'; F.x = px; F.z = pz; F.vx = F.vz = 0; ship.boatOut = true; }, tg.I.name + '에 닿았어요 · 보조 보트로 돌아올 수 있어요'); }
function rowBack() { fadeDo(() => { const p = ship.seat ? ship.seat() : null; F.x = S.x; F.z = S.z; F.vx = F.vz = 0; F.swim = false; ship.boatOut = false; }, '배로 돌아왔어요'); }
function fireFlare() { if (INV.fiber < 2 || INV.wood < 1 || ship.flareS) return; INV.fiber -= 2; INV.wood--; ship.fireFlare(clock); sfx.burst(1.2, 200, 3000, .7); renderBag();
  const R = 450, a0 = Math.floor((S.x - R) / MAPC), a1 = Math.floor((S.x + R) / MAPC), b0 = Math.floor((S.z - R) / MAPC), b1 = Math.floor((S.z + R) / MAPC);
  for (let a = a0; a <= a1; a++) for (let b = b0; b <= b1; b++) if (Math.hypot((a + .5) * MAPC - S.x, (b + .5) * MAPC - S.z) < R) seen.add(a + ':' + b);
  let n = 0; const cx = Math.floor(S.x / CH), cz = Math.floor(S.z / CH);
  for (let a = cx - 6; a <= cx + 6; a++) for (let b = cz - 6; b <= cz + 6; b++) { const I = isleAt(a, b); if (!I || Math.hypot(I.x - S.x, I.z - S.z) > R) continue; const k = a + ':' + b; if (I.lh) lhSeen.add(k); if (!discovered.has(k)) { discovered.add(k); n++; } }
  setTimeout(() => toast(n ? '신호탄 불빛에 섬 ' + n + '곳이 드러났어요' : '신호탄이 바다를 밝혀요'), 2600); }
function openChart() { for (const L of WRLD.lh) { const a = Math.floor(L.x / CH), b = Math.floor(L.z / CH); lhSeen.add(a + ':' + b);
    for (let u = -4; u <= 4; u++) for (let v = -4; v <= 4; v++) seen.add((Math.floor(L.x / MAPC) + u) + ':' + (Math.floor(L.z / MAPC) + v)); }
  setMap(true); toast('해도에 일곱 등대 자리를 옮겨 그렸어요'); }
function chopPalm({ it, pl, k }) { const c = STA.cost.chop; if (ST.sta < c) { toast('기력이 모자라요 · 조금 쉬었다가 해요'); return; } if (pl.userData.fall || !pl.visible || performance.now() - CHOP.at < 500) return;
  ST.sta -= c; { const hp0 = hero.root.position; CHOP.face = Math.atan2(it.x + pl.position.x - hp0.x, it.z + pl.position.z - hp0.z); CHOP.at = performance.now(); }   // 도끼 모션을 시작하고, 찍는 순간(0.25초 뒤)에 나무가 흔들리며 소리가 난다
  pl.userData.hits = (pl.userData.hits || 0) + 1; setTimeout(() => { pl.userData.shake = .35; sfx.burst(.16, 260, 90, .55); }, 250);
  if (pl.userData.hits < 3) { toast('쿵! 한 번 더 · ' + pl.userData.hits + '/3'); return; }
  setTimeout(() => fellPalm(it, pl, k), 300); }
function fellPalm(it, pl, k) { if (pl.userData.fall) return;
  const id = 'p' + it.I.cx + ',' + it.I.cz + ',' + k, wx = it.x + pl.position.x, wz = it.z + pl.position.z; felled.add(id);
  const hp = hero.root.position, ax = Math.atan2(wx - hp.x, wz - hp.z); pl.userData.fall = { t: 0, ax, rx: pl.rotation.x, rz: pl.rotation.z };   // 사람 반대쪽으로 쓰러진다
  FELL.push(pl); dropPalmSolid(wx, wz); INV.wood += 3; INV.fiber += 1; if (Math.random() < .5) INV.coconut += 1; toast('나무가 쓰러졌어요 · 나뭇가지 +3 · 섬유 +1'); sfx.whoosh(); renderBag(); }
function dropPalmSolid(wx, wz) { for (const arr of [solids, ...[...chunks.values()].map(c => c.sol)]) { const i = arr.findIndex(o => o.r === .35 && Math.abs(o.x - wx) < .01 && Math.abs(o.z - wz) < .01); if (i >= 0) arr.splice(i, 1); } }
function swimGrab() { if (mode > .2) return; if (ST.sta < STA.cost.swimGrab) { toast('기력이 모자라요 · 조금 쉬었다가 해요'); return; } const got = items.filter(it => it.alive && it !== N.it && Math.hypot(it.m.position.x - S.x, it.m.position.z - S.z) < Math.max(ship.SH.W, ship.SH.L) / 2 + 6).slice(0, 2);
  if (!got.length) { toast('헤엄쳐 닿을 표류물이 없어요'); return; } ST.sta -= STA.cost.swimGrab; fadeDo(() => { for (const it of got) { it.alive = false; it.m.visible = false; picked.add(it.id); loot(it.type); } sfx.splash(); }); }
function setWalk(on) {
  if (on) { if (sailing || mode > .2) { toast('돛을 내리고 배가 멈추면 내릴 수 있어요'); return; } if (N.st !== 'idle') { toast('그물을 거두는 중이에요 · 잠깐만요'); return; } ctrl = 'foot'; F.x = hero.root.position.x; F.z = hero.root.position.z; F.vx = F.vz = 0; toast('뗏목에서 내려 걸어요'); }
  else { if (!onRaftAt(F.x, F.z)) { toast('뗏목 위에서 조종할 수 있어요'); return; } ctrl = 'raft'; toast('뗏목 조종'); }
  sfx.whoosh();
}
$('walkbtn').addEventListener('pointerdown', e => { e.preventDefault(); if (!started) return; setWalk(ctrl === 'raft'); });
$('bagbtn').addEventListener('pointerdown', e => { e.preventDefault(); $('bag').classList.add('open'); renderBag(); });
$('bagclose').addEventListener('click', () => $('bag').classList.remove('open'));
$('bag').addEventListener('pointerdown', e => { if (e.target === $('bag')) $('bag').classList.remove('open'); });
function renderBag() {
  const n = Object.values(INV).reduce((a, b) => a + b, 0); $('bagn').textContent = n;
  if (!$('bag').classList.contains('open')) return;
  $('inv').innerHTML = Object.keys(INV).filter(k => INV[k] > 0).map(k => `<div class="it"><img src="${icon(k)}" alt=""><span>${INAME[k]}</span><b>${INV[k]}</b>${EAT[k] ? `<button data-eat="${k}">${EAT[k].verb}</button>` : ''}</div>`).join('') || '<p class="empty">아직 빈 가방이에요</p>';
  SITE.renderJournal(); PROG.renderLogs(); PIR.renderLog();
  $('craft').innerHTML = RECIPES.map(r => { const ok = Object.entries(r.need).every(([k, v]) => INV[k] >= v) && (!r.can || r.can()), done = r.can && !r.can() && !r.bench;
    return `<div class="rc${ok ? ' ok' : ''}"><div><b>${r.name}</b><small>${typeof r.desc === 'function' ? r.desc() : r.desc}</small><span class="need">${Object.entries(r.need).map(([k, v]) => `<i class="${INV[k] >= v ? 'have' : 'miss'}">${INAME[k]} ${INV[k]}/${v}</i>`).join('')}</span></div><button data-make="${r.id}" ${ok ? '' : 'disabled'}>${done ? '완료' : r.bench && !r.can() ? '제작대 필요' : '만들기'}</button></div>`; }).join('');
}
$('bag').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.eat) consume(b.dataset.eat);
  if (b.dataset.make) { const r = RECIPES.find(r => r.id === b.dataset.make); if (!r || (r.can && !r.can()) || !Object.entries(r.need).every(([k, v]) => INV[k] >= v)) return; for (const [k, v] of Object.entries(r.need)) INV[k] -= v; r.make(); sfx.ding(); renderBag(); } });
const discovered = new Set();
// 바깥 장소 25곳(sites.js): 발견·해결·재방문·위험·지도·일지
const SITE = createSites({ WRLD, INV, INAME, GNAME, RECIPES, ST, ship, ATM, toast, sfx, renderBag: () => renderBag(), fadeDo, islets: () => islets, S, F, ctrl: () => ctrl, mode: () => mode,
  reveal: (x, z, R) => { for (let a = Math.floor((x - R) / MAPC); a <= Math.floor((x + R) / MAPC); a++) for (let b = Math.floor((z - R) / MAPC); b <= Math.floor((z + R) / MAPC); b++) if (Math.hypot((a + .5) * MAPC - x, (b + .5) * MAPC - z) < R) seen.add(a + ':' + b); } });

// —— Loop ——
// 해적(pirates.js): 해역별 위험도로 나타나 통행료·포격전·따돌리기·승선 약탈, 가라앉히면 노획물
const PIR = createPirates({ scene, camera, S, F, raft, ship, SEA, WRLD, INV, INAME, ST, toast, sfx, spray, wake, fadeDo, renderBag: () => renderBag(), zoneIdx, lightAt, groundAt, windAngle, ATM,
  clock: () => clock, started: () => started, busy: () => BUILD.on || !!SV || REFIT.open || CRAFT.open || (INTRO && INTRO.active), aboard: () => ctrl === 'raft' || onRaftAt(F.x, F.z), heroPos: () => hero.root.position });
const _v = new THREE.Vector3(), _w = new THREE.Vector3();
const ss01 = x => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
let dtS = .016, drT = 0, drUp = 0, last = performance.now(), fpsT = 0, fpsN = 0, streamT = 0, hudT = 0, lodT = 0, drBack = 3, drJust = 0;   // drBack: 해상도를 다시 올려 보기 전 기다릴 횟수. 올리자마자 다시 느려지면 두 배로 (오르내릴 때마다 화면 버퍼를 새로 만들어 끊긴다)
stream(true); window.__game = { S, F, YAW, VIEW, CT, camera, scene, raft, islets };
let SEA_T = 0, SEA_DT = .016; POST.before = () => SEA.render(camera, POST, SEA_T, SEA_DT);
function frame(now) {
  const dt = Math.min(.05, (now - last) / 1000); last = now; clock += dt; const t = clock;
  if (INTRO && INTRO.active && INTRO.tick(dt)) { requestAnimationFrame(frame); return; }
  if (started) { ATM.update(dt); const lb = ATM.label(); if (lb !== clkTxt) { clkTxt = lb; { const sl = ATM.seasonLabel(), tl = ATM.timeLabel(); setIc('ssn', SI[sl] || sl, sl); setIc('clk', TI[tl] || tl, tl); } { const wl = ATM.weatherLabel(), we = $('wxc'); if (we) { const on = !!WI[wl]; we.style.display = we.previousElementSibling.style.display = on ? '' : 'none'; if (on) { if (wl !== wxTxt && wxTxt && started) toast(wl === '비' ? '비가 내려요 · 빗물받이가 빨리 차요' : wl === '눈' ? '눈이 펑펑 내려요' : wl === '안개' ? '안개가 끼었어요' : wl === '흐림' ? '하늘이 흐려졌어요' : '구름이 몰려와요'); setIc('wxc', WI[wl], wl); } wxTxt = wl; } } } }
  dtS += (dt - dtS) * .05; drT += dt; if (drT > 1.5) { drT = 0; const dr = window.__DR || 1; if (drJust > 0) drJust--;
    if (dtS > .031 && dr > .61) { window.__DR = Math.max(.6, dr - .12); if (drJust > 0) drBack = Math.min(60, drBack * 2); drJust = 0; drUp = 0; resize(); }
    else if (dtS < .02 && dr < 1 && ++drUp > drBack) { window.__DR = Math.min(1, dr + .12); drUp = 0; drJust = 6; resize(); }
    if (dtS >= .02) drUp = 0; }   // dynamic resolution: drop the render scale when frames get slow
  fpsN++; fpsT += dt; if (fpsT > .5) { $('fps').textContent = Math.round(fpsN / fpsT) + ' fps'; fpsN = 0; fpsT = 0; }

  // steering: the raft eases toward the stick, with drag and a slow turn
  let ix = S.inX, iz = S.inZ;
  if (keys.has('a') || keys.has('arrowleft')) ix -= 1; if (keys.has('d') || keys.has('arrowright')) ix += 1;
  if (keys.has('w') || keys.has('arrowup')) iz -= 1; if (keys.has('s') || keys.has('arrowdown')) iz += 1;
  if (keys.has('z')) YAW.a += dt * 1.6; if (keys.has('c')) YAW.a -= dt * 1.6;
  { const ky = 1 - Math.exp(-dt * 24); if (YAW.d) { const st = YAW.d * ky; YAW.a += st; YAW.d -= st; if (Math.abs(YAW.d) < 1e-4) YAW.d = 0; } if (VIEW.zt !== undefined) VIEW.zoom += (VIEW.zt - VIEW.zoom) * (1 - Math.exp(-dt * 16)); VIEW.tp += (VIEW.tpt - VIEW.tp) * (1 - Math.exp(-dt * 14)); }
  if (YAW.id === null) { YAW.a += YAW.v * dt; YAW.v *= Math.exp(-dt * 4); }
  const il = Math.hypot(ix, iz); if (il > 1) { ix /= il; iz /= il; }
  const rawX = ix;
  { const c = Math.cos(YAW.a), s2 = Math.sin(YAW.a), rx = ix * c + iz * s2, rz = -ix * s2 + iz * c; ix = rx; iz = rz; }   // stick is relative to the view
  if (!started || SV || BUILD.on) ix = iz = 0;
  mode += ((sailing ? 1 : 0) - mode) * Math.min(1, dt * 1.6);
  // wind (slowly veering) and ocean currents (a smooth field): both push the raft unless it is at anchor
  const wa = windAngle(t), cur = currentAt(S.x, S.z), onFoot = ctrl === 'foot';
  const wf = .35 + .65 * (.5 + .5 * Math.cos(S.hd - wa));                       // running before the wind is fast, beating into it slow
  const nm = ship.masts.length, sizeK = Math.max(.78, 1 - .025 * (ship.size() - 9)), sailK = nm ? 1 + .18 * (nm - 1) : 0;   // 돛대가 많을수록 빠르고, 배가 클수록 조금 느리다
  const hpK = .55 + .45 * Math.min(1, ship.SH.hp / 60), engK = ship.ENG.on && ship.engine ? 1 : 0, MAX = (1.7 + engK * (4.3 - mode * 2.3) + mode * 10.5 * wf * sailK) * sizeK * ship.H().spd * hpK * crewK(), acc = Math.min(1, dt * (.8 - mode * .35)), rix = onFoot ? 0 : ix, riz = onFoot ? 0 : iz;
  // 돛을 올리면 배는 뱃머리 쪽으로만 나아간다: 스틱은 가고 싶은 방향, 배는 키로 돌며 그쪽으로 속도를 낸다(옆으로 미끄러지지 않게)
  const sm = onFoot ? 0 : ss01(Math.min(1, mode * 1.4)), fX = Math.sin(S.hd), fZ = Math.cos(S.hd), stk = Math.hypot(rix, riz);
  let tvx = rix * MAX, tvz = riz * MAX;
  if (sm > 0) { const al = stk > .05 ? (rix * fX + riz * fZ) / stk : 0, fw = stk * MAX * Math.max(0, Math.min(1, (al + .25) / 1.1)); tvx += (fX * fw - tvx) * sm; tvz += (fZ * fw - tvz) * sm; }
  S.vx += (tvx - S.vx) * (onFoot ? Math.min(1, dt * 2) : acc); S.vz += (tvz - S.vz) * (onFoot ? Math.min(1, dt * 2) : acc);
  if (sm > 0) { const lat = S.vx * fZ - S.vz * fX, kk = Math.min(1, dt * 2.6 * sm * (ship.SH.hull === 'raft' ? .6 : 1)); S.vx -= fZ * lat * kk; S.vz += fX * lat * kk; }   // 용골이 옆 흐름을 잡는다(뗏목은 덜)
  { const px = S.x, pz = S.z, dk = onFoot || !started || BUILD.on ? 0 : ship.count('anchor') && !sailing && Math.hypot(rix, riz) < .05 ? .15 : 1;   // 닻: 손을 놓으면 덜 떠밀린다
    S.x += (S.vx + (cur.x + Math.sin(wa) * .12) * dk) * dt; S.z += (S.vz + (cur.z + Math.cos(wa) * .12) * dk) * dt;
    if (raftHits(S.x, S.z, px, pz)) {                                             // the raft can't climb onto land: slide along the shore
      if (!raftHits(S.x, pz, px, pz)) { S.z = pz; S.vz *= -.15; } else if (!raftHits(px, S.z, px, pz)) { S.x = px; S.vx *= -.15; } else { S.x = px; S.z = pz; S.vx *= -.15; S.vz *= -.15; }
      if (Math.hypot(S.vx, S.vz) > 2.5 && t - (S.bump || 0) > 1.2) { S.bump = t; sfx.burst(.3, 300, 120, .6); ship.SH.hp = Math.max(0, ship.SH.hp - Math.min(12, Math.hypot(S.vx, S.vz) * 1.2) * (ship.SH.hull === 'raft' ? 1.2 : ship.SH.hull === 'keel' ? .6 : 1)); ship.save(); toast(ship.SH.hp < 30 ? '쿵! 선체가 많이 상했어요' : '쿵! 얕은 바다'); } } }
  if (started && !onFoot) worldLimits(t, dt);
  const sp = Math.hypot(S.vx, S.vz);
  let turn = 0;
  if (!onFoot && (sp > .4 || (sm > .3 && stk > .1))) { const steer = sm > .3 && stk > .1, want = steer ? Math.atan2(rix, riz) : Math.atan2(S.vx, S.vz); let d = want - S.hd; d = Math.atan2(Math.sin(d), Math.cos(d));
    const flow = steer ? .55 + .45 * Math.min(1, sp / 3) : 1, kT = (ship.helm ? 1.7 : .8) * ship.H().turn * flow;   // 키는 물이 흘러야 잘 듣는다
    turn = steer ? Math.sign(d) * Math.min(Math.abs(d) * Math.min(1, dt * kT * 2.5), dt * (.6 + kT * .8)) : d * Math.min(1, dt * kT); S.hd += turn; }
  // walking: deck, sand, shallows (up to the knees), never deep water or through trees and walls
  if (onFoot) {
    const swim = !onRaftAt(F.x, F.z) && groundAt(F.x, F.z).h < -.7, spd = swim ? (ST.sta > 0 ? 1.5 : .8) : 3.1; F.swim = swim; F.vx += (ix * spd - F.vx) * Math.min(1, dt * 9); F.vz += (iz * spd - F.vz) * Math.min(1, dt * 9);
    const nx = F.x + F.vx * dt, nz = F.z + F.vz * dt;
    if (canStand(nx, nz)) { F.x = nx; F.z = nz; } else if (canStand(nx, F.z)) F.x = nx; else if (canStand(F.x, nz)) F.z = nz;
    F.walk = Math.hypot(F.vx, F.vz); if (rawX < -.2) F.flip = -1; else if (rawX > .2) F.flip = 1;
  }
  S.turn = (S.turn || 0) + (turn / Math.max(dt, 1e-3) - (S.turn || 0)) * Math.min(1, dt * 3);
  // a wave washes over the deck now and then: more often, from the bow, and further in when sailing fast
  if (started && t > W.next) {
    const fast = Math.min(1, sp / 10), r1 = h2(Math.floor(t * 10), 7, 31), r2 = h2(Math.floor(t * 10), 9, 32);
    const HW = ship.H().wash; W.t0 = t; W.peak = (.35 + r1 * .75 + (r2 > .7 ? .6 : 0) + fast * .5) * Math.min(1, .3 + HW * .7);                  // about 1 in 3 reach the middle of the deck
    W.ang = fast > .3 ? (r2 - .5) * 1.4 : r2 * 6.283;                                     // local angle of the side it comes over
    W.next = t + (fast > .3 ? 2.5 + r1 * 3 : 6 + r1 * 6) / HW; W.splashed = false;   // 선체가 높을수록 파도가 덜 넘친다
  }
  { const u = t - W.t0, rise = .55, hold = .35, fall = 1.8;
    W.lvl = u < 0 ? 0 : u < rise ? W.peak * ss01(u / rise) : u < rise + hold ? W.peak : u < rise + hold + fall ? W.peak * (1 - ss01((u - rise - hold) / fall)) : 0;
    W.wet = Math.max(W.wet - dt * .18, W.lvl);
    if (!W.splashed && u > .1 && u < 1) { W.splashed = true; _v.set(Math.sin(W.ang) * 1.6, 0, Math.cos(W.ang) * 1.6).applyAxisAngle(THREE.Object3D.DEFAULT_UP, S.hd); spray.burst(S.x + _v.x, S.z + _v.z, t, .6 + W.peak * .6); if (W.peak > .7) sfx.burst(.6, 1200, 300, .25 + W.peak * .2); }
    washU.t.value = t; washU.lvl.value = W.lvl; washU.wet.value = W.wet; washU.dir.value.set(Math.sin(W.ang), Math.cos(W.ang)); washU.lap.value = .07 + .05 * Math.sin(t * 1.7) + mode * .04; }
  streamT -= dt; if (streamT < 0) { stream(); streamT = .5; }
  lodT -= dt; if (lodT < 0) { lodT = .2; for (const c of chunks.values()) for (const o of c.g.children) if (o.userData.lodR !== undefined) isleLod(o, camera.position); }
  if (buildQ.length) { const k = buildQ.shift(); if (!chunks.has(k)) { const [a, b] = k.split(':').map(Number); chunks.set(k, buildChunk(a, b)); refreshLists(); } }

  if (SV) surveyTick(t, dt);
  // the raft rides the swell: heave from the water under its middle, pitch and roll from the water under bow/stern and both sides
  const swF = Math.sin(S.hd), swC = Math.cos(S.hd), sL = 1.5, hC = SEA.heightAt(S.x, S.z, t), hF = SEA.heightAt(S.x + swF * sL, S.z + swC * sL, t), hB = SEA.heightAt(S.x - swF * sL, S.z - swC * sL, t),
    hR = SEA.heightAt(S.x + swC * sL, S.z - swF * sL, t), hL = SEA.heightAt(S.x - swC * sL, S.z + swF * sL, t), hRaft = (hC * 2 + hF + hB + hR + hL) / 6;
  S.wp = (S.wp ?? 0) + (-Math.atan2(hF - hB, sL * 2) - (S.wp ?? 0)) * Math.min(1, dt * 6); S.wr = (S.wr ?? 0) + (Math.atan2(hR - hL, sL * 2) - (S.wr ?? 0)) * Math.min(1, dt * 6);
  const bob = Math.sin(t * 1.7) * .03 + hRaft;
  { const hT = sailing && !onFoot && ship.masts.length ? -Math.sin(wa - S.hd) * (.035 + .02 * Math.min(2, ship.masts.length - 1)) * Math.min(1, sp / 6) * (.5 + .5 * wf) * mode * (ship.SH.hull === 'raft' || ship.SH.hull === 'barge' ? .45 : 1) : 0;
    S.heel = (S.heel || 0) + (hT - (S.heel || 0)) * Math.min(1, dt * 1.2); }   // 옆바람을 받으면 바람 아래쪽으로 기운다
  const fastK = Math.min(1, sp / 11), dip = W.lvl * .045, pitchSea = Math.sin(t * 2.3) * .03 * fastK;
  raft.position.set(S.x, -.06 + bob - dip * .6 + Math.max(0, -Math.sin(t * 2.3)) * .05 * fastK, S.z);
  raft.rotation.set(Math.sin(t * 1.3 + .4) * .012 - fastK * .035 + pitchSea + dip * Math.cos(W.ang) + S.wp, S.hd,
    Math.sin(t * 1.1) * .01 + Math.max(-.09, Math.min(.09, -S.turn * .25 * mode)) - dip * Math.sin(W.ang) + S.wr + S.heel);
  // bow spray when the raft slams into a swell at speed
  if (fastK > .55 && Math.sin(t * 2.3) < -.97 && t - (S.slam || 0) > 1) { S.slam = t; _v.set(0, 0, 1.8).applyAxisAngle(THREE.Object3D.DEFAULT_UP, S.hd); spray.burst(S.x + _v.x, S.z + _v.z, t, 1.1); }
  // camera: fixed high three-quarter view, trailing the raft a little
  const lead = .35 + mode * .25;
  const fxT = onFoot ? F.x : S.x + S.vx * lead, fzT = onFoot ? F.z : S.z + S.vz * lead;
  CT.x += (fxT - CT.x) * Math.min(1, dt * 3); CT.z += (fzT - CT.z) * Math.min(1, dt * 3); CT.y = (CT.y ?? 0) + ((onFoot ? Math.max(0, F.y) : 0) - (CT.y ?? 0)) * Math.min(1, dt * 3);
  const m = mode * mode * (3 - 2 * mode);
  { if (SV && SV.top) YAW.a += dt * .22; SVZ += ((SV && SV.top ? 1.55 : 1) - SVZ) * Math.min(1, dt * 1.5); const zk = (onFoot ? .82 : 1) * SVZ * (VIEW.fp ? 1 : VIEW.zoom), off = (() => { const bx = 2.4 * (1 - m) * zk, by = (6.2 + m * 9.5) * zk, bz = (14.5 - m * 2.5) * zk, hd = Math.hypot(bx, bz), dd = Math.hypot(hd, by), el = VIEW.fp ? 0 : Math.max(.07, Math.min(1.45, Math.atan2(by, hd) + VIEW.tp)), kh = VIEW.fp ? 1 : dd * Math.cos(el) / hd; return VIEW.fp ? _v.set(bx, by, bz) : _v.set(bx * kh, dd * Math.sin(el), bz * kh); })().applyAxisAngle(THREE.Object3D.DEFAULT_UP, YAW.a);
    camera.position.set(CT.x + off.x, off.y + CT.y, CT.z + off.z);
    const look = _v.set(.5 * (1 - m), 1.8 * (1 - m), -3 + m * 1.8).applyAxisAngle(THREE.Object3D.DEFAULT_UP, YAW.a);
    camera.lookAt(CT.x + look.x, look.y + CT.y, CT.z + look.z);
    const fov0 = innerWidth / innerHeight < .8 ? 56 : 42, fov = fov0 + fastK * 5; if (Math.abs(camera.fov - fov) > .05) { camera.fov += (fov - camera.fov) * Math.min(1, dt * 2); camera.updateProjectionMatrix(); } }
  // sail: rises out of the deck, fills and flutters with speed
  { const rigYaw = Math.max(-.5, Math.min(.5, Math.atan2(Math.sin(wa - S.hd), Math.cos(wa - S.hd)) * .3 + S.turn * .6)); ship.updateRigs(t, mode, sp, rigYaw, wa - S.hd); }
  oar.visible = mode > .3 && !ship.helm; oar.rotation.y = Math.max(-.5, Math.min(.5, S.turn * 1.4)) + Math.sin(t * 1.3) * .04;
  if (ship.helm) ship.helm.tiller.rotation.y = Math.max(-.6, Math.min(.6, -S.turn * 1.6)) + Math.sin(t * 1.1) * .03;
  if (VIEW.fp && !(SV && SV.ph !== 'up')) { const hp = hero.root.position, ey = hp.y + 1.62 - .8 * hero.sit, cp = Math.cos(VIEW.pitch);
    camera.position.set(hp.x, ey, hp.z); camera.lookAt(hp.x - Math.sin(YAW.a) * cp, ey + Math.sin(VIEW.pitch), hp.z - Math.cos(YAW.a) * cp);
    const fv = Math.max(22, Math.min(95, 70 / VIEW.zoom)); if (Math.abs(camera.fov - fv) > .05) { camera.fov = fv; camera.updateProjectionMatrix(); } }
  // 꾸미기: 고물 쪽 높은 곳에서 갑판을 내려다본다(이물이 화면 위). 아래 패널에 가리지 않게 화면을 위로 민다
  BUILD.k += ((BUILD.on ? 1 : 0) - BUILD.k) * Math.min(1, dt * 4); if (BUILD.k < .002) BUILD.k = 0;
  if (BUILD.k > 0) { const bk = ss01(BUILD.k), SH = ship.SH, dd = 5 + Math.max(SH.W * 1.4, SH.L + ship.H().bow + ship.H().stern) * 1.3, bx = Math.sin(S.hd), bz = Math.cos(S.hd), port = innerWidth / innerHeight < .8;
    const back = port ? .42 : .64, cx = S.x - bx * dd * back, cy = raft.position.y + dd * (port ? 1.25 : .9), cz = S.z - bz * dd * back;   // 가로 화면은 조금 비스듬히: 설치물의 옆모습이 보이게
    camera.position.lerp(_w.set(cx, cy, cz), bk); const lk = _v.set(S.x + bx * .2, raft.position.y, S.z + bz * .2); camera.lookAt(lk);
    const h = innerHeight, side = innerWidth > innerHeight && innerHeight < 700; camera.setViewOffset(innerWidth, h, side ? innerWidth * .19 * bk : 0, side ? 0 : h * .15 * bk, innerWidth, h); /* 가로 화면은 패널이 오른쪽 */ } else if (camera.view && camera.view.enabled) camera.clearViewOffset();
  buildLamp.intensity = BUILD.k * .9;   // 꾸미기 중엔 위에서 은은한 작업등: 밤에도 갑판이 보이게
  hero.mesh.visible = !VIEW.fp && !BUILD.on;
  // 그림자 상자는 시점 앞쪽을 덮고, 그림자가 떨리지 않게 텍셀 단위로 옮긴다
  { const d = key.userData.dir, tx = 52 / key.shadow.mapSize.x; camera.getWorldDirection(_w).setY(0).normalize(); const kx = CT.x + _w.x * 7, kz = CT.z + _w.z * 7; key.target.position.set(Math.round(kx / tx / 8) * tx * 8, CT.y || 0, Math.round(kz / tx / 8) * tx * 8); key.position.copy(key.target.position).addScaledVector(d, 70); }

  starsM.position.copy(camera.position); starsM.material.uniforms.t.value = t;
  SEA_T = t; SEA_DT = dt; lk.set(0, t); lk.set(5, Math.sin(wa), Math.cos(wa));
  { const rr = ship.waterRect(); _v.set(rr.cx, 0, rr.cz).applyAxisAngle(THREE.Object3D.DEFAULT_UP, S.hd); SEA.setBoat(raft, S.x + _v.x, S.z + _v.z, rr.hw + .05, rr.hd + .05, S.hd, rr.cut ? 1 : 0); }

  // lantern + hero
  const fk = flick(t, 2);
  ship.lamps.forEach((it, k) => { const L = it.L, sw = Math.sin(t * 2.1 + k) * (.04 + fastK * .08) + S.turn * .3 * mode; L.box.position.set(L.base.x + sw, L.base.y - Math.abs(sw) * .3, L.base.z + Math.cos(t * 1.7 + k) * .03 + fastK * .08); L.glow.position.copy(L.box.position); L.glow.material.opacity = .75 + .25 * flick(t, 2 + k); });
  if (ship.lamps.length) { ship.lamps[0].L.box.getWorldPosition(_w); lampL.position.copy(_w).addScaledVector(_v.copy(camera.position).sub(_w).setY(0).normalize(), .45); lampL.intensity = 6 * fk * (1 + .25 * (ship.lamps.length - 1)); } else lampL.intensity = 0;
  const om = ss01(mode), seat = ship.seat(), stand = ship.stand() || seat; _v.set(seat.x + (stand.x - seat.x) * om, .04, seat.z + (stand.z - seat.z) * om).applyAxisAngle(THREE.Object3D.DEFAULT_UP, S.hd);   // 표류: 가운데 빈자리에 앉기 · 항해: 돛대 옆에 서기
  for (const w of rowOars) { w.position.z = w.userData.post.position.z = seat.z + .3; }
  if (onFoot && F.swim && F.walk > .3 && Math.floor(t * 6) !== Math.floor((t - dt) * 6)) { const i = wake.i++ % 80; wake.x[i] = F.x; wake.z[i] = F.z; wake.b[i] = t; }
  if (onFoot) { const onR = onRaftAt(F.x, F.z); F.y = SV && SV.top ? SV.y : onR ? raft.position.y + .08 + ship.deckY() : F.swim ? -.78 + Math.sin(t * 2.2) * .05 + SEA.heightAt(F.x, F.z, t) : Math.max(groundAt(F.x, F.z).h, -.62); /* swimming: only head and shoulders above water */ hero.root.position.set(F.x, F.y, F.z); }
  else { const lz = _v.x * swF + _v.z * swC, lx = _v.x * swC - _v.z * swF; hero.root.position.set(S.x + _v.x, -.06 + bob + .04 + ship.deckY() - lz * Math.tan(S.wp) + lx * Math.tan(S.wr), S.z + _v.z); F.x = hero.root.position.x; F.z = hero.root.position.z; }
  const nt = clock - N.t0;
  let f = onFoot && F.walk > .3 ? (Math.floor(t * 9) % 2 ? 'idle1' : 'idle0') : sp > 1 ? (Math.floor(t * 4) % 2 ? 'idle1' : 'idle0') : (Math.floor(t * 1.6) % 2 ? 'idle1' : 'idle0');
  if (N.st === 'fly') f = nt < .12 ? 'wind' : nt < .3 ? 'throw' : 'follow'; else if (N.st !== 'idle') f = 'follow';
  const rowing = !onFoot && N.st === 'idle' && mode < .5, sailPose = !onFoot && N.st === 'idle' && mode >= .5;
  if (rowing) f = 'row'; else if (sailPose) f = 'sail';
  const chopU = (performance.now() - CHOP.at) / 550; if (onFoot && F.swim && !(SV && SV.top)) f = 'swim'; else if (onFoot && chopU < 1) f = 'chop'; hero.chopU = chopU;   // 수영·벌목 모션
  hero.frame(f); hero.walk = onFoot ? F.walk : 0; hero.rowT = t;
  { const hp = hero.root.position; let want;   // 3D 후프가 바라볼 방향: 그물 던지는 곳 > 걷는 방향 > 항해 중엔 뱃머리 > 그 밖엔 카메라 쪽 3/4
    if (N.st !== 'idle') want = Math.atan2(N.to.x - hp.x, N.to.z - hp.z);
    else if (onFoot && performance.now() - CHOP.at < 650) want = CHOP.face;   // 도끼질하는 동안은 나무를 본다
    else if (onFoot && F.walk > .3) want = Math.atan2(F.vx, F.vz);
    else if (onFoot) want = hero.heading;
    else if (mode > .5 || rowing) want = S.hd;
    else want = YAW.a + .55;
    hero.update(dt, want, t);
    for (const w of rowOars) { const on = rowing && hero.sit > .5; w.visible = w.userData.post.visible = on; if (!on) continue; const rc = hero.reach, sd = w.userData.sd;
      w.rotation.y = sd * (rc - .5) * .23; w.rotation.z = sd * Math.max(0, Math.cos(t * 2.2)) * .1; } }

  // debris bob, nearest in reach, marker
  nearest = null; let nd = netR(); const bellOn = clock < BELL.until;
  for (const it of items) {
    if (!it.alive || it === N.it) continue;
    if (bellOn) { const bx = S.x - it.x, bz = S.z - it.z, bd = Math.hypot(bx, bz); if (bd < 55 && bd > 4) { it.x += bx / bd * dt * 1.6; it.z += bz / bd * dt * 1.6; } }
    it.m.position.set(it.x + Math.sin(t * .3 + it.ph) * .6, (it.type === 'plank' ? -.02 : it.type === 'crate' ? -.3 : -.28) + Math.sin(t * 2 + it.ph) * .03 + SEA.heightAt(it.x, it.z, t), it.z + Math.cos(t * .25 + it.ph) * .6);
    it.m.rotation.set(Math.sin(t * 1.3 + it.ph) * .1, it.ph + t * .05, Math.cos(t * 1.7 + it.ph) * .08);
    const d = Math.hypot(it.m.position.x - hero.root.position.x, it.m.position.z - hero.root.position.z); if (d < nd && (!onFoot || onRaftAt(F.x, F.z))) { nd = d; nearest = it; }
  }
  for (const it of items) if (it.alive) glowPulse(it, t, 1); for (const it of gathers) if (it.alive) glowPulse(it, t, 1);
  for (const c of chunks.values()) for (const it of c.list) if (it.face) it.face.lookAt(camera.position.x, it.face.position.y, camera.position.z);
  marker.visible = !!nearest && N.st === 'idle';
  if (nearest) marker.position.set(nearest.m.position.x, 1.1 + Math.abs(Math.sin(t * 4)) * .25, nearest.m.position.z);
  if (sailing) marker.visible = false;
  { const near6 = items.filter(it => it.alive && it.m.visible).map(it => [it, Math.hypot(it.m.position.x - S.x, it.m.position.z - S.z)]).filter(a => a[1] < 40).sort((a, b) => a[1] - b[1]).slice(0, 6);
    SEA.u.fl.value.forEach((v, i) => { const e = near6[i]; if (!e) return v.set(0, 0, 0, 0); const it = e[0]; v.set(it.m.position.x, it.m.position.z, it.type === 'plank' ? .45 : it.type === 'crate' ? .42 : .3, it.ph); }); }

  // net: fly (opens and spins) → sink → pull (purses into a bag, lifted dripping) | back (empty) ; out of reach: the rope snaps taut and it comes straight back
  const hand = _w.copy(hero.root.position).add(_v.set(0, 1.3, 0)), H = hand.clone();
  let sag = .2;
  if (N.st === 'fly') {
    if (N.it) N.to.set(N.it.m.position.x, 0, N.it.m.position.z);
    const u = Math.min(1, nt / N.dur), e = u * (2 - u) * .35 + u * u * (3 - 2 * u) * .65, peak = 1.1 + N.dist * .13;
    net.visible = line.visible = weights.visible = true;
    net.position.set(H.x + (N.to.x - H.x) * e, H.y + (N.to.y - H.y) * u + Math.sin(Math.PI * u) * peak, H.z + (N.to.z - H.z) * e);
    const open = ss01((u - .12) / .55); shapeNet(open, .35 * Math.sin(Math.PI * Math.min(1, u * 1.1)) * open, 0, u * 4, t); sag = .25 * (1 - u);
    if (N.out && u >= .8) { N.st = 'snap'; N.t0 = clock; N.from.copy(net.position); toast('너무 멀어요'); sfx.burst(.18, 2200, 900, .35); ringFlash = clock; }
    else if (u >= 1) { splashAt.set(N.to.x, 0, N.to.z); splashT = t; sfx.splash(); N.st = 'sink'; N.t0 = clock; }
  } else if (N.st === 'snap') {
    const u = Math.min(1, nt / .4), e = u * u;
    net.position.lerpVectors(N.from, H, e); shapeNet(1 - u, .2 * (1 - u), u * .5, t * 3, t); sag = u < .25 ? 0 : .15 * u;
    if (u >= 1) { net.visible = line.visible = weights.visible = false; N.st = 'idle'; N.it = null; }
  } else if (N.st === 'sink') {
    const u = Math.min(1, nt / .3);
    net.position.set(N.to.x, -.05 * u, N.to.z); shapeNet(1, 0, 0, t * .2, t); sag = .5;
    if (u >= 1) { N.st = N.it ? 'pull' : 'back'; N.t0 = clock; N.from.copy(net.position); }
  } else if (N.st === 'pull' || N.st === 'back') {
    const dur = N.st === 'pull' ? 1.25 : .7, u = Math.min(1, nt / dur), close = ss01(u / .35), mv = ss01((u - .25) / .75);
    const HP = hero.root.position, sideX = HP.x + (N.from.x - HP.x) * .3, sideZ = HP.z + (N.from.z - HP.z) * .3;
    net.position.set(N.from.x + (sideX - N.from.x) * mv, -.05 + Math.pow(mv, 2.2) * 1.4, N.from.z + (sideZ - N.from.z) * mv);
    N.lift = net.position.y > .25;
    shapeNet(1 - close * .35, 0, close, t * .3, t); sag = .35 * (1 - mv);
    if (N.it) { N.it.m.position.set(net.position.x, net.position.y - .25 - close * .35, net.position.z); N.it.m.scale.setScalar(1 - ss01((u - .8) / .2) * .6); }
    if (u >= 1) {
      net.visible = line.visible = weights.visible = false; N.lift = false;
      if (N.it) { N.it.alive = false; N.it.m.visible = false; picked.add(N.it.id); loot(N.it.type); sfx.ding(); }
      else toast('빈 그물');
      N.st = 'idle'; N.it = null;
    }
  }
  if (line.visible) rope(H, _v.copy(net.position).setY(net.position.y + .15), sag);
  drips.userData.update(t);
  { const u = clock - RET.t0; reticle.visible = u < .9; if (reticle.visible) { const sc = 1 + Math.max(0, .35 - u) * 1.6; reticle.scale.set(sc, 1, sc); reticle.material.opacity = 1 - u / .9; } }
  rangeRing.position.set(hero.root.position.x, .04, hero.root.position.z); rangeRing.scale.setScalar(netR() / NET_RANGE); { const f = clock - ringFlash; rangeRing.material.color.set(f < 1.2 ? '#ff7a66' : '#ffd88a'); rangeRing.material.opacity = f < 1.2 ? .5 * (1 - f / 1.2) : (N.st === 'fly' ? .12 : 0); }

  // wake behind the raft
  if (sp > 1.2 && Math.floor(t * 30) !== Math.floor((t - dt) * 30)) for (const sx of [-1.3, 1.3]) {
    const i = wake.i++ % 80; _v.set(sx, 0, -1.7).applyAxisAngle(THREE.Object3D.DEFAULT_UP, Math.atan2(S.vx, S.vz));
    wake.x[i] = S.x + _v.x; wake.z[i] = S.z + _v.z; wake.b[i] = t;
  }
  wakeP.userData.update(t); splash.userData.update(t); sprayP.userData.update(t);
  // wind streaks drifting past while under sail
  windL.material.opacity = .13 * ss01((mode - .4) / .6) * Math.min(1, sp / 6); windL.visible = windL.material.opacity > .01;
  if (windL.visible) { const P = windGeo.attributes.position, ux = Math.sin(wa), uz = Math.cos(wa), L = .6 + sp * .06;
    for (let i = 0; i < WN; i++) { const ph = ((t * (.35 + h2(i, 1, 41) * .3) + h2(i, 2, 41)) % 1), lat = (h2(i, 3, 41) - .5) * 26, along = (.5 - ph) * 40;
      const x = S.x + ux * along + uz * lat, z = S.z + uz * along - ux * lat, y = .3 + h2(i, 4, 41) * 1.6;
      P.setXYZ(i * 2, x, y, z); P.setXYZ(i * 2 + 1, x - ux * L, y, z - uz * L); } P.needsUpdate = true; }

  // lighthouses turn
  const lights = ship.lamps.slice(0, 2).map(it => ({ p: it.L.box.getWorldPosition(new THREE.Vector3()), c: new THREE.Color('#ffa850'), i: .6 * fk }));
  for (const I of islets) if (I.lh && I.lh.on) { const lt = I.lh.big ? WRLD.litT[I.I.big - 1] : 1, a = t * .6 + I.lh.ph, dir = _v.set(Math.cos(a), -.03, Math.sin(a)); const side = I.lh.bm.userData.aim(I.lh.p, dir, camera); I.lh.bm.material.uniforms.k.value = (I.lh.big ? .6 : .45) * Math.pow(side, 1.5) * lt; I.lh.bm.material.uniforms.t.value = t; I.lh.vane.rotation.y = wa - Math.PI / 2; if (lights.length < 6 && Math.hypot(I.lh.p.x - CT.x, I.lh.p.z - CT.z) > 30) lights.push({ p: I.lh.p, c: new THREE.Color('#fff0c8'), i: .3 * lt }); }
  SEA.setLights(lights);
  { const near4 = islets.filter(I => !I.I.nol && !(I.I.ghost && !I.I.site.real)).map(I => [I, Math.hypot(I.x - CT.x, I.z - CT.z) - I.r]).filter(a => a[1] < 60).sort((a, b) => a[1] - b[1]).slice(0, 4);
    SEA.u.isl.value.forEach((v, i) => { const e = near4[i]; if (!e) return v.set(0, 0, 0, 0); const I = e[0].I; v.set(I.x, I.z, I.pile ? 0 : I.R, 0); SEA.u.isp.value[i].set(I.ph[0], I.ph[1], I.ph[2], 0); });
    for (const [I, d] of near4) for (const p of I.palms) { const c = p.userData.crown; c.rotation.z = Math.sin(t * 1.1 + p.userData.ph) * .05; c.rotation.x = Math.cos(t * .9 + p.userData.ph) * .04; } }

  worldStep(t, dt);
  const dist = Math.round(Math.hypot(S.x, S.z));
  let txt = dist < 1 ? '출발점' : '출발점에서 ' + dist + 'm';
  if (mode > .5 && sp > .5) txt += ' · ' + dirName(Math.atan2(S.vx, S.vz)) + '쪽 ' + Math.round(sp * 1.94) + '노트 · ' + (wf > .78 ? '순풍' : wf < .5 ? '역풍' : '옆바람');
  else if (onFoot) { const gI = groundAt(F.x, F.z).I; if (gI && !onRaftAt(F.x, F.z)) txt = gI.name + ' · ' + TYPE_LABEL[gI.type]; }
  if ($('dist').textContent !== txt) $('dist').textContent = txt;
  if (seaGain && !muted) seaGain.gain.value = .22 + Math.min(.15, sp * .03);
  if (windGain) windGain.gain.value = muted ? 0 : mode * Math.min(.5, sp * .05);
  // survival: hunger and thirst tick down; empty means losing health; full health again after a faint
  if (started) { ST.food = Math.max(0, ST.food - dt * (.1 + mode * .05 + (onFoot && F.walk > .3 ? .05 : 0))); ST.water = Math.max(0, ST.water - dt * (.15 + mode * .05));
    if (ST.food <= 0 || ST.water <= 0) ST.hp = Math.max(0, ST.hp - dt * .8); else if (ST.food > 30 && ST.water > 30) ST.hp = Math.min(100, ST.hp + dt * (ship.count('cabin') && mode < .5 && (!onFoot || onRaftAt(F.x, F.z)) ? 1.5 : ship.count('tent') && mode < .5 && (!onFoot || onRaftAt(F.x, F.z)) ? .9 : .3));   // 천막이 있으면 배 위에서 쉬는 동안 더 빨리 낫는다
    { const swimming = onFoot && F.swim, moving = F.walk > .3, hk = ST.food < 25 || ST.water < 25 ? .4 : 1;   // 기력: 헤엄치면 줄고(움직이면 더), 배·뭍에서 쉬면 찬다. 배고프거나 목마르면 더디게 찬다
      if (swimming) ST.sta = Math.max(0, ST.sta - dt * (moving ? 3.5 : 1.2)); else ST.sta = Math.min(100, ST.sta + dt * (!onFoot || !moving ? 9 : 4) * hk);
      if (swimming && ST.sta <= 0) { ST.hp = Math.max(0, ST.hp - dt * 9);   /* 기력이 바닥나면 물을 먹어 체력이 빠르게 깎인다(약 11초면 기절) */ if (!STA.low) { STA.low = true; toast('기력이 바닥났어요 · 얼른 뭍이나 배로 가요'); } } else if (ST.sta > 20) STA.low = false; }
    if (ST.hp <= 0) { Object.assign(ST, { food: 50, water: 50, hp: 60, sta: 100 }); ctrl = 'raft'; F.swim = false; F.vx = F.vz = 0; ship.boatOut = false; STA.low = false; toast('기절했어요… 뗏목에서 깨어났어요'); }
    for (const [k, msg] of [['food', '배가 고파요 · 가방에서 먹을 걸 꺼내요'], ['water', '목이 말라요 · 가방에서 물을 마셔요']]) { const w = STA['w' + k]; if (ST[k] < 25 && !w) { STA['w' + k] = true; toast(msg); } else if (ST[k] > 35 && w) STA['w' + k] = false; } }
  // 벌목: 도끼질에 흔들리고, 다 베면 사람 반대쪽으로 넘어간 뒤 사라진다
  for (const it of islets) for (const pl of it.palms) { const u = pl.userData; if (u.shake > 0 && !u.fall) { u.shake = Math.max(0, u.shake - dt); const a = Math.sin(t * 38) * u.shake * .12; pl.rotation.x = a; pl.rotation.z = a * .6; } }
  for (let i = FELL.length - 1; i >= 0; i--) { const pl = FELL[i], f = pl.userData.fall; f.t += dt; const u = Math.min(1, f.t / 1.1), e = u * u * 1.48; pl.rotation.x = Math.cos(f.ax) * e; pl.rotation.z = -Math.sin(f.ax) * e; if (f.t > 2.4) { pl.visible = false; FELL.splice(i, 1); } }
  // crop and rain catcher
  const compK = ship.count('compost') ? 1.3 : 1; for (const it of ship.planters) { const C = it.c; if (C.st >= 1 && C.st < 4) { C.t += dt * (it.speed || 1) * compK; if (C.t >= GROW) { C.t = 0; C.st++; ship.save(); if (C.st === 4) toast('감자가 다 자랐어요 · 텃밭에서 수확해요'); } } ship.growLook(it, C.t / GROW, t); }
  if (TAG.it) { TAG.ttl -= dt; const el = $('tag'); if (TAG.ttl <= 0 || !TAG.it.g.parent) { TAG.it = null; el.classList.remove('on'); }
    else { const p = TAG.it.g.localToWorld(_w.set(0, .9, 0)).project(camera); el.style.transform = `translate(${(p.x + 1) / 2 * innerWidth}px,${(1 - p.y) / 2 * innerHeight}px) translate(-50%,-100%)`; el.innerHTML = cropTxt(TAG.it); } }
  for (const it of ship.coops) { const C = it.c; if (C.feed > 0) { C.feed -= dt; C.t += dt; if (C.t > 50 && C.eggs < 3) { C.t = 0; C.eggs++; } } }
  for (const it of ship.saplings) { const C = it.c; if (C.g < 1) C.g = Math.min(1, C.g + dt / 180 * compK); else if (C.n < 3) { C.t += dt; if (C.t > 70) { C.t = 0; C.n++; } } }
  for (const it of ship.racks) { const C = it.c; if (C.n && C.t < ship.DRY) C.t += dt; }
  for (const it of ship.traps) { const C = it.c; if (C.n < 3) { C.t += dt; if (C.t > 70) { C.t = 0; C.n++; } } }
  for (const it of ship.fishspots) { const C = it.c; if (C.cast > 0) { C.cast -= dt; if (C.cast <= 0) { C.cast = 0; if (mode > .2) toast('배가 움직여 줄이 풀렸어요'); else if (Math.random() < .75) { INV.fish++; toast('생선을 낚았어요 · 생선 ' + INV.fish); sfx.splash(); renderBag(); } else toast('놓쳤어요'); } } }
  for (const it of ship.cranes) { const C = it.c; if (C.cd > 0) C.cd -= dt; if (C.dive > 0) { C.dive -= dt; if (C.dive <= 0) { C.dive = 0; C.cd = 25; const got = []; const add = (k, n) => { INV[k] += n; got.push(INAME[k] + ' +' + n); };
    add('iron', 1 + (Math.random() < .5 ? 1 : 0)); if (Math.random() < .6) add('stone', 1); if (Math.random() < .3) add('plank', 1); if (Math.random() < .2) add('seed', 1); toast('잠수종이 올라왔어요 · ' + got.join(' · ')); sfx.ding(); renderBag(); } } }
  for (const it of ship.pets) if (it.c.cd > 0) it.c.cd -= dt;
  if (ship.boatOut && ctrl === 'foot' && onRaftAt(F.x, F.z)) ship.boatOut = false;
  { const nf = ship.count('flower'); for (const it of ship.hives) { const C = it.c; if (nf && C.h < 3) { C.t += dt * Math.min(3, nf); if (C.t > 80) { C.t = 0; C.h++; } } } }
  ship.updateFx(t, dt); if (ship.ENG.on) { if (!ship.engine) ship.ENG.on = false; else { ship.ENG.burn -= dt; if (ship.ENG.burn <= 0) { if (INV.wood > 0) { INV.wood--; ship.ENG.burn = ship.count('fuel') ? 40 : 20; renderBag(); } else { ship.ENG.on = false; toast('땔감이 떨어져 기관이 멈췄어요'); } } } } if (ship.fireLit()) for (const it of ship.stills) { const C = it.c; if (C.w < 3) { C.t += dt; if (C.t > 25) { C.t = 0; C.w++; } } }
  for (const it of ship.catchers) { const C = it.c; if (C.w < 3) { C.t += dt * (1 + 3 * (ATM.st.rain || 0)); if (C.t > 40) { C.t = 0; C.w++; } } }
  // context button, walk button, discovery
  hudT -= dt; if (hudT < 0) { hudT = .12;
    ACT = started ? pickAction() : null; const nb = $('netbtn'), lab = ACT ? `${ACT.label}<small>${ACT.sub}</small>` : '그물<small>가까운 표류물</small>';
    if (nb.innerHTML !== lab) nb.innerHTML = lab; nb.classList.toggle('ready', !!(ACT && ACT.ready)); nb.classList.toggle('off', !!(ACT && !ACT.run)); nb.classList.toggle('fire', !!(ACT && ACT.fire));
    const wb = $('walkbtn'), wl = ctrl === 'raft' ? '내려서 걷기' : '뗏목 조종', show = ctrl === 'raft' ? mode < .2 : onRaftAt(F.x, F.z);
    if (wb.textContent !== wl) wb.textContent = wl; wb.classList.toggle('hide', !show); $('sailbtn').classList.toggle('hide', ctrl === 'foot');
    { const el = $('b-hull'); el.style.width = ship.SH.hp + '%'; el.parentNode.parentNode.classList.toggle('low', ship.SH.hp < 30); }
    for (const k of ['food', 'water', 'hp', 'sta']) { const el = $('b-' + k); el.style.width = ST[k] + '%'; el.parentNode.classList.toggle('low', ST[k] < 25); }
    for (const I of islets) { const key2 = I.I.cx + ':' + I.I.cz; if (!I.I.site && !discovered.has(key2) && Math.hypot(I.x - CT.x, I.z - CT.z) < I.r + (ship.count('lookout') ? 70 : 22)) { discovered.add(key2); toast('새 섬 발견 · ' + I.I.name); } } }
  mapT -= dt; if (mapT < 0) { reveal(); drawMap(t); mapT = mapBig ? .05 : .15; }
  if (INTRO && INTRO.active) INTRO.post(camera, S);
  refitTick(t);
  if (window.__camAbs) { camera.position.set(...window.__camAbs.p); camera.lookAt(...window.__camAbs.l); }   // 시험용: 절대 시점
  if (window.__camHold) { const H2 = window.__camHold; raft.updateMatrixWorld(); camera.position.copy(raft.localToWorld(_w.set(...H2.p))); camera.lookAt(raft.localToWorld(_w.set(...H2.l))); }   // 시험용: 배 기준 고정 시점
  POST.render();
  requestAnimationFrame(frame);
}
// —— Map: fog of war in 20 m cells, islands from the same layout as the world, lighthouses spotted from afar ——
const MAPC = 20, seen = new Set(), lhSeen = new Set(), mapEl = $('map'), mctx = mapEl.getContext('2d');
let mapBig = false, mapT = 0;
const setMap = big => { if (big && !mapBig) mapFitAll(); mapBig = big; document.body.classList.toggle('mapbig', big); mapT = 0; };
// the chart: opens on the whole world (only the regions lit by a lighthouse are drawn), pinch / wheel to zoom, drag to pan, double-tap = me / whole world
const MAP_MIN = 2.5, mapMax = () => { const w0 = Math.min(640, innerWidth), h0 = Math.round(w0 * innerHeight / innerWidth); return 7300 / Math.min(w0, h0); }, mapC = { x: 0, z: 0 }; let mapS = 21, mapLast = 0, mapPd = 0, mapMv = 0; const mapPts = new Map();
const mapFitAll = () => { mapC.x = WRLD.C.x; mapC.z = WRLD.C.z; mapS = mapMax(); };
const mapZoom = f => { mapS = Math.max(MAP_MIN, Math.min(mapMax(), mapS * f)); };
mapEl.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); if (!mapBig) { setMap(true); return; } mapEl.setPointerCapture?.(e.pointerId); mapPts.set(e.pointerId, { x: e.clientX, y: e.clientY }); mapMv = 0; if (mapPts.size === 2) { const [a, b] = [...mapPts.values()]; mapPd = Math.hypot(a.x - b.x, a.y - b.y); } });
mapEl.addEventListener('pointermove', e => { const p = mapPts.get(e.pointerId); if (!p || !mapBig) return; e.preventDefault(); const k = mapEl.width / mapEl.getBoundingClientRect().width, dx = e.clientX - p.x, dy = e.clientY - p.y; mapMv += Math.abs(dx) + Math.abs(dy); p.x = e.clientX; p.y = e.clientY;
  if (mapPts.size === 1) { mapC.x -= dx * k * mapS; mapC.z -= dy * k * mapS; } else if (mapPts.size === 2) { const [a, b] = [...mapPts.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (mapPd > 0 && d > 0) mapZoom(mapPd / d); mapPd = d; } });
const mapUp = e => { if (!mapPts.has(e.pointerId)) return; mapPts.delete(e.pointerId); if (mapPts.size === 0 && mapMv < 8) { const now = performance.now(); if (now - mapLast < 380) { if (mapS > 8) { const f = focus(); mapC.x = f.x; mapC.z = f.z; mapS = 4; } else mapFitAll(); mapLast = 0; } else mapLast = now; } };
mapEl.addEventListener('pointerup', mapUp); mapEl.addEventListener('pointercancel', mapUp);
mapEl.addEventListener('wheel', e => { if (!mapBig) return; e.preventDefault(); mapZoom(Math.exp(e.deltaY * .0015)); }, { passive: false });
$('mapclose').addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); setMap(false); });
$('mapback').addEventListener('pointerdown', e => { e.preventDefault(); setMap(false); });
const focus = () => ctrl === 'foot' ? F : S;
function reveal() {
  const S = focus(), LK = ship.count('lookout') > 0, R = LK ? 170 : 75, a0 = Math.floor((S.x - R) / MAPC), a1 = Math.floor((S.x + R) / MAPC), b0 = Math.floor((S.z - R) / MAPC), b1 = Math.floor((S.z + R) / MAPC);
  for (let a = a0; a <= a1; a++) for (let b = b0; b <= b1; b++) if (Math.hypot((a + .5) * MAPC - S.x, (b + .5) * MAPC - S.z) < R) seen.add(a + ':' + b);
  const cx = Math.floor(S.x / CH), cz = Math.floor(S.z / CH);
  for (let a = cx - 4; a <= cx + 4; a++) for (let b = cz - 4; b <= cz + 4; b++) { const I = isleAt(a, b); if (I && I.lh && Math.hypot(I.x - S.x, I.z - S.z) < (I.big && WRLD.lit.has(I.big - 1) ? 900 : I.big ? 450 : 330) * (LK ? 1.6 : 1)) lhSeen.add(a + ':' + b); }
}
const cellSeen = (x, z) => seen.has(Math.floor(x / MAPC) + ':' + Math.floor(z / MAPC));
function drawMap(t) {
  const S = focus(), W = mapBig ? Math.min(640, innerWidth) : 96, HH = mapBig ? Math.round(Math.min(640, innerWidth) * innerHeight / innerWidth) : 96, mpp = mapBig ? mapS : 1.5, g = mctx, RS = window.__raft, CX = mapBig ? mapC.x : S.x, CZ = mapBig ? mapC.z : S.z;
  const vis = (x, z) => { if (!mapBig) return cellSeen(x, z); if (Math.hypot(x - WRLD.C.x, z - WRLD.C.z) > WRLD.RW) return false; const k = zoneIdx(x, z); return (k === 7 ? WRLD.lit.size >= 7 : WRLD.lit.has(k)) || cellSeen(x, z) || Math.hypot(x - S.x, z - S.z) < 160; };
  if (mapEl.width !== W || mapEl.height !== HH) { mapEl.width = W; mapEl.height = HH; }
  const X = x => Math.round((x - CX) / mpp + W / 2), Y = z => Math.round((z - CZ) / mpp + HH / 2), half = Math.max(W, HH) / 2 * mpp;
  g.fillStyle = '#0a0818'; g.fillRect(0, 0, W, HH);
  // explored water, a faint checker so it reads as pixel sea
  const a0 = Math.floor((CX - half) / MAPC), a1 = Math.floor((CX + half) / MAPC), b0 = Math.floor((CZ - half) / MAPC), b1 = Math.floor((CZ + half) / MAPC);
  const stv = Math.max(1, Math.ceil(2 * mpp / MAPC));
  for (let a = Math.floor(a0 / stv) * stv; a <= a1; a += stv) for (let b = Math.floor(b0 / stv) * stv; b <= b1; b += stv) if (mapBig ? vis((a + stv / 2) * MAPC, (b + stv / 2) * MAPC) : (seen.has(a + ':' + b) || (stv > 1 && seen.has((a + 1) + ':' + (b + 1))))) {
    g.fillStyle = (a + b) & 1 ? '#2a2452' : '#2d2758'; const x = X(a * MAPC), y = Y(b * MAPC); g.fillRect(x, y, Math.max(1, X((a + stv) * MAPC) - x), Math.max(1, Y((b + stv) * MAPC) - y)); }
  if (mapBig) { g.strokeStyle = 'rgba(184,120,255,.5)'; g.lineWidth = 1; g.beginPath(); g.arc(X(WRLD.C.x), Y(WRLD.C.z), WRLD.RW / mpp, 0, 6.283); g.stroke(); }   // the edge of the world
  // islands and lighthouses
  const mapLabels = [];
  const c0 = Math.floor((CX - half) / CH) - 1, c1 = Math.floor((CX + half) / CH) + 1, d0 = Math.floor((CZ - half) / CH) - 1, d1 = Math.floor((CZ + half) / CH) + 1;
  for (let a = c0; a <= c1; a++) for (let b = d0; b <= d1; b++) { const I = isleAt(a, b); if (!I || I.nol || (I.ghost && !I.site.real) || (I.sunk && (I.lift || 0) < .3)) continue; const known = vis(I.x, I.z), lhk = I.lh && lhSeen.has(a + ':' + b) && (!mapBig || known || I.big);
    if (known && mapBig && mpp > 8) { g.fillStyle = I.goal ? '#9ad87a' : I.type === 'rocky' ? '#8a80a0' : I.type === 'atoll' ? '#d8c090' : '#5a9a50'; const x = X(I.x), y = Y(I.z), r = I.goal ? 3 : 1; g.fillRect(x - r, y - r, 2 * r + 1, 2 * r + 1); }
    else if (known && I.pile) { for (const [pad, col] of [[2.5, '#3a3a6e'], [0, '#6a5a58']]) { g.fillStyle = col; for (const p of I.pile.list) { if (p.step) continue; const r = (p.ro || p.r || Math.max(p.w || 0, p.d || 0, p.L || 0) / 2 || 3) + pad, x = X(I.x + p.x), y = Y(I.z + p.z), rr = Math.max(1, r / mpp); g.beginPath(); g.arc(x, y, rr, 0, 6.283); g.fill(); } } }   // 등대섬: 구조물 더미 윤곽
    else if (known) { for (const [k, col] of [[I.R * 1.3, '#3a3a6e'], [I.R, '#c8aa82'], [I.R * (1 - I.bw), I.type === 'rocky' ? '#5a5068' : '#3e6e3e'], [I.R * .45, I.type === 'rocky' ? '#6e6480' : '#4e8448']]) { g.fillStyle = col; g.beginPath();
        for (let i = 0; i <= 24; i++) { const an = i / 24 * 6.283, rr = k * prof(I, an); const x = X(I.x + Math.cos(an) * rr), y = Y(I.z + Math.sin(an) * rr); i ? g.lineTo(x, y) : g.moveTo(x, y); } g.fill(); } }
    if (lhk || (known && I.lh)) { const x = X(I.x), y = Y(I.z), pu = .5 + .5 * Math.sin(t * 3), ba = t * .6 + h2(a, b, 19) * 6;
      g.strokeStyle = 'rgba(255,236,180,.35)'; g.lineWidth = mapBig ? 2 : 1; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(ba) * (mapBig ? 22 : 12), y + Math.sin(ba) * (mapBig ? 22 : 12)); g.stroke();
      g.fillStyle = `rgba(255,220,140,${.25 + .25 * pu})`; g.fillRect(x - 3, y - 3, 7, 7); g.fillStyle = '#fff4d0'; g.fillRect(x - 1, y - 1, 3, 3); }
    if (I.big && (lhk || known)) { const x = X(I.x), y = Y(I.z), lit = WRLD.lit.has(I.big - 1), pu = .5 + .5 * Math.sin(t * 2.4);
      if (lit) { g.fillStyle = 'rgba(255,214,130,.10)'; g.beginPath(); g.arc(x, y, LIGHT_R / mpp, 0, 6.283); g.fill(); }
      g.strokeStyle = lit ? `rgba(255,226,140,${.7 + .3 * pu})` : 'rgba(170,150,220,.85)'; g.lineWidth = mapBig ? 2 : 1; g.strokeRect(x - (mapBig ? 7 : 5) + .5, y - (mapBig ? 7 : 5) + .5, mapBig ? 14 : 10, mapBig ? 14 : 10); if (mapBig && mpp > 8) { g.fillStyle = lit ? '#ffe9a8' : '#c8b8f0'; g.fillRect(x - 2, y - 2, 5, 5); }
      if (mapBig) { g.fillStyle = lit ? '#ffe9a8' : '#c8b8f0'; g.font = '11px "Do Hyeon", sans-serif'; g.textAlign = 'center'; g.fillText(String(I.big), x, y - 11); } }
    if (I.goal && known) { const x = X(I.x), y = Y(I.z); g.fillStyle = '#9ad87a'; g.beginPath(); g.moveTo(x, y - 7); g.lineTo(x + 6, y); g.lineTo(x, y + 7); g.lineTo(x - 6, y); g.fill(); }
    if (mapBig && I.lh && charted.has(a + ':' + b)) { g.strokeStyle = 'rgba(255,214,130,.55)'; g.setLineDash([4, 4]); g.lineWidth = 1; g.beginPath(); g.arc(X(I.x + I.lp.x), Y(I.z + I.lp.z), SURVEY_R / mpp, 0, 6.283); g.stroke(); g.setLineDash([]); }
    if (mapBig && discovered.has(a + ':' + b)) { g.font = '11px "Do Hyeon", sans-serif'; g.textAlign = 'center'; const lw = g.measureText(I.name).width + 4, lx = X(I.x), ly = Y(I.z + I.R * 1.3) + 10;
      if (lx < -lw || lx > W + lw || ly < 0 || ly > W + 12 || mapLabels.some(q => Math.abs(q.x - lx) < (q.w + lw) / 2 && Math.abs(q.y - ly) < 12)) continue; mapLabels.push({ x: lx, y: ly, w: lw }); g.fillStyle = '#0a0818'; g.fillText(I.name, X(I.x) + 1, Y(I.z + I.R * 1.3) + 11); g.fillStyle = '#ffe2b8'; g.fillText(I.name, X(I.x), Y(I.z + I.R * 1.3) + 10); } }
  // the storm ring around the god's land shows once you have been close enough to see it
  if (gateAmt[1] < .9) { g.fillStyle = 'rgba(184,120,255,.8)'; for (let k = 0; k < 360; k += 2) { const an = k / 57.2958, wx = WRLD.C.x + Math.sin(an) * WRLD.RB, wz = WRLD.C.z + Math.cos(an) * WRLD.RB; if (cellSeen(wx, wz)) g.fillRect(X(wx), Y(wz), mapBig ? 3 : 2, mapBig ? 3 : 2); } }
  // ocean currents on the big chart (explored water only)
  if (mapBig && mapS < 6) { g.strokeStyle = 'rgba(150,200,255,.35)'; g.lineWidth = 1; const st = 60;
    for (let x = Math.floor((CX - half) / st) * st; x < CX + half; x += st) for (let z = Math.floor((CZ - half) / st) * st; z < CZ + half; z += st) { if (!vis(x, z)) continue; const c = currentAt(x, z), L = 8 + Math.hypot(c.x, c.z) * 18, a = Math.atan2(c.z, c.x), px = X(x), pz = Y(z);
      g.beginPath(); g.moveTo(px - Math.cos(a) * L / 2, pz - Math.sin(a) * L / 2); g.lineTo(px + Math.cos(a) * L / 2, pz + Math.sin(a) * L / 2); g.lineTo(px + Math.cos(a - 2.6) * 3 + Math.cos(a) * L / 2, pz + Math.sin(a - 2.6) * 3 + Math.sin(a) * L / 2); g.stroke(); } }
  // floating debris you've seen
  const DC = { plank: '#c09a5c', crate: '#8c6034', barrel: '#9a9aa8' };
  for (const it of items) if (it.alive && cellSeen(it.m.position.x, it.m.position.z)) { g.fillStyle = DC[it.type]; g.fillRect(X(it.m.position.x) - 1, Y(it.m.position.z) - 1, 2, 2); }
  SITE.drawMap(g, X, Y, mpp, mapBig, t);
  PIR.drawMap(g, X, Y, mpp, mapBig, t);
  // where you started
  { const x = X(0), y = Y(0); if (x > -4 && x < W + 4 && y > -4 && y < W + 4) { g.fillStyle = '#ff6a5a'; for (let i = -2; i <= 2; i++) { g.fillRect(x + i, y + i, 1, 1); g.fillRect(x + i, y - i, 1, 1); } } }
  // what the camera looks at, then the raft as an arrow
  { const fx = -Math.sin(YAW.a), fz = -Math.cos(YAW.a), L = mapBig ? 34 : 20, x = X(S.x), y = Y(S.z); if (mapBig) { g.strokeStyle = 'rgba(255,214,130,.9)'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 11, 0, 6.283); g.stroke(); } g.fillStyle = 'rgba(255,230,180,.12)'; g.beginPath(); g.moveTo(x, y);
    for (const s2 of [-.5, .5]) { const c = Math.cos(s2), s3 = Math.sin(s2); g.lineTo(x + (fx * c - fz * s3) * L, y + (fx * s3 + fz * c) * L); } g.fill(); }
  if (ctrl === 'foot') { const rx = X(RS.x), ry = Y(RS.z); g.fillStyle = '#2a1408'; g.fillRect(rx - 3, ry - 3, 7, 7); g.fillStyle = '#a27a44'; g.fillRect(rx - 2, ry - 2, 5, 5);
    g.fillStyle = '#2a1408'; g.fillRect(X(S.x) - 2, Y(S.z) - 2, 5, 5); g.fillStyle = '#ffe2a8'; g.fillRect(X(S.x) - 1, Y(S.z) - 1, 3, 3); }
  else { const hx = Math.sin(S.hd), hz = Math.cos(S.hd), x = X(S.x), y = Y(S.z), s2 = mapBig ? 7 : 5;
    g.fillStyle = '#2a1408'; g.beginPath(); g.moveTo(x + hx * (s2 + 1.5), y + hz * (s2 + 1.5)); g.lineTo(x - hx * s2 + hz * (s2 + 1), y - hz * s2 - hx * (s2 + 1)); g.lineTo(x - hx * s2 - hz * (s2 + 1), y - hz * s2 + hx * (s2 + 1)); g.fill();
    g.fillStyle = '#ffb45a'; g.beginPath(); g.moveTo(x + hx * s2, y + hz * s2); g.lineTo(x - hx * (s2 - 1) + hz * (s2 - 1), y - hz * (s2 - 1) - hx * (s2 - 1)); g.lineTo(x - hx * (s2 - 1) - hz * (s2 - 1), y - hz * (s2 - 1) + hx * (s2 - 1)); g.fill(); }
  g.fillStyle = '#f4ead8'; g.font = (mapBig ? 13 : 10) + 'px "Do Hyeon", sans-serif'; g.textAlign = 'center'; g.fillText('N', W - (mapBig ? 100 : 8), mapBig ? 16 : 12);
  { const wa = windAngle(t), cx = mapBig ? 18 : 11, cy = mapBig ? 18 : 11, L = mapBig ? 9 : 6, ux = Math.sin(wa), uz = Math.cos(wa);   // wind arrow, blowing toward
    g.strokeStyle = '#cfe4ff'; g.lineWidth = mapBig ? 2 : 1; g.beginPath(); g.moveTo(cx - ux * L, cy - uz * L); g.lineTo(cx + ux * L, cy + uz * L); g.stroke();
    g.fillStyle = '#cfe4ff'; g.beginPath(); g.moveTo(cx + ux * (L + 2), cy + uz * (L + 2)); g.lineTo(cx + ux * (L - 3) - uz * 3, cy + uz * (L - 3) + ux * 3); g.lineTo(cx + ux * (L - 3) + uz * 3, cy + uz * (L - 3) - ux * 3); g.fill();
    if (mapBig) { g.textAlign = 'left'; g.font = '11px "Do Hyeon", sans-serif'; g.fillText(dirName(wa + Math.PI) + '풍', 32, 22); } }
  if (mapBig) { const L = mapS > 12 ? 1000 : mapS > 5 ? 300 : 100, px = Math.round(L / mpp); g.fillStyle = '#f4ead8'; g.fillRect(10, HH - 12, px, 2); g.fillRect(10, HH - 16, 1, 6); g.fillRect(10 + px, HH - 16, 1, 6); g.textAlign = 'left'; g.font = '11px "Do Hyeon", sans-serif'; g.fillText(L >= 1000 ? '1km' : L + 'm', 14 + px, HH - 9); }
}
// HUD icons drawn from the same pixel textures
function icon(type) { const c = document.createElement('canvas'); c.width = 16; c.height = 16; const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
  if (type === 'plank') { g.fillStyle = '#7c5e44'; g.fillRect(1, 6, 14, 4); g.fillStyle = '#9c7c5a'; g.fillRect(1, 6, 14, 1); g.fillStyle = '#2a1c18'; g.fillRect(1, 10, 14, 1); }
  if (type === 'crate') { g.fillStyle = '#6e4826'; g.fillRect(2, 2, 12, 12); g.strokeStyle = '#2a180e'; g.strokeRect(2.5, 2.5, 11, 11); g.beginPath(); g.moveTo(3, 3); g.lineTo(13, 13); g.stroke(); }
  if (type === 'barrel') { g.fillStyle = '#654028'; g.fillRect(4, 2, 8, 12); g.fillStyle = '#3a3a44'; g.fillRect(4, 4, 8, 1); g.fillRect(4, 11, 8, 1); }
  const dot = (c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  if (type === 'rope') { dot('#a8875a', 3, 3, 10, 10); dot('#0000', 0, 0, 0, 0); dot('#6a5436', 5, 5, 6, 6); dot('#a8875a', 6, 6, 4, 4); }
  if (type === 'fiber') { for (let i = 0; i < 5; i++) dot(i % 2 ? '#8ab060' : '#c8d890', 3 + i * 2, 2 + (i % 2) * 2, 1, 12); }
  if (type === 'wood') { dot('#8a7a66', 1, 7, 14, 3); dot('#5a4a36', 1, 9, 14, 1); dot('#8a7a66', 9, 4, 2, 3); }
  if (type === 'stone') { dot('#5a5262', 3, 6, 10, 7); dot('#8a8494', 4, 5, 7, 4); }
  if (type === 'coconut') { dot('#4a3418', 3, 3, 10, 10); dot('#6a4a24', 4, 4, 4, 3); dot('#1a1008', 6, 6, 1, 1); dot('#1a1008', 9, 6, 1, 1); }
  if (type === 'seed') { dot('#8a6a3a', 4, 5, 8, 7); dot('#a8884c', 5, 5, 4, 3); dot('#5aa050', 7, 2, 2, 3); }
  if (type === 'potato') { dot('#9a7444', 2, 5, 12, 7); dot('#b8925a', 3, 5, 7, 3); dot('#5a4020', 6, 8, 1, 1); }
  if (type === 'egg') { dot('#e8dcc4', 5, 3, 6, 10); dot('#fff4e0', 6, 4, 3, 4); dot('#b8a888', 5, 12, 6, 1); }
  if (type === 'honey') { dot('#8a5a1a', 4, 4, 8, 10); dot('#e8a830', 5, 6, 6, 7); dot('#ffd870', 6, 7, 2, 3); dot('#d8c8a8', 3, 2, 10, 2); }
  if (type === 'fish') { dot('#5a6a78', 2, 6, 10, 5); dot('#a8b8c4', 3, 6, 8, 2); dot('#5a6a78', 12, 5, 3, 7); dot('#101418', 4, 7, 1, 1); }
  if (type === 'dryfish') { dot('#5a3a1a', 2, 7, 10, 3); dot('#8a6034', 3, 7, 8, 1); dot('#5a3a1a', 12, 6, 2, 5); dot('#c8a878', 7, 2, 1, 5); }
  if (type === 'smoked') { dot('#3a2010', 2, 6, 10, 5); dot('#8a4a1a', 3, 6, 8, 2); dot('#3a2010', 12, 5, 3, 7); dot('#e0a050', 5, 8, 4, 1); }
  if (type === 'iron') { dot('#3a3a40', 2, 6, 12, 6); dot('#6a6a74', 3, 6, 9, 2); dot('#8a5a3a', 9, 9, 3, 2); dot('#1a1a1e', 2, 11, 12, 1); }
  if (type === 'baked') { dot('#5a3a18', 2, 5, 12, 7); dot('#8a5a28', 3, 5, 8, 3); dot('#2a1808', 5, 8, 2, 1); dot('#2a1808', 9, 9, 2, 1); dot('#e8c070', 6, 4, 3, 1); }
  if (type === 'cloth') { dot('#b8a88c', 2, 3, 12, 10); dot('#dccdb0', 3, 4, 10, 4); dot('#8a7c68', 2, 9, 12, 1); dot('#8a7c68', 7, 3, 1, 10); }
  if (type === 'water') { dot('#3a5a8a', 4, 3, 8, 11); dot('#7aa8e0', 5, 5, 3, 6); dot('#2a1c10', 5, 1, 6, 2); }
  siteIcon(type, dot);
  return c.toDataURL(); }
renderBag();
$('load').remove();
requestAnimationFrame(frame);

// —— The fixed sea: lit lighthouses, gates of storm, the mood of each sea, the compass ——
const gateAmt = new Array(8).fill(0); for (let k = 1; k <= 7; k++) gateAmt[k] = gateOpen(k) ? 1 : 0;
const wall = createWall(scene); window.__wall = wall; let zoneNow = -1, litBurst = 0, ended = false, hudW = 0;
window.__gates = gateAmt;
const gateIsOpen = k => gateAmt[k] > .9;
const firstClosed = () => { for (let k = 1; k <= 7; k++) if (!gateIsOpen(k)) return k; return 0; };
const GATE_HINT = k => '일곱 등대를 모두 밝혀야 바닷물이 물러나요';
function lightLH(I) {
  const i = I.big - 1; if (WRLD.lit.has(i)) return; WRLD.lit.add(i); save(); litBurst = 1;
  for (const it of islets) if (it.I === I) setLit(it.lh, true);
  sfx.burst(.9, 160, 900, 1.4); sfx.ding();
  toast(WRLD.lit.size >= 7 ? '일곱 빛이 모두 켜졌어요. 바닷물이 물러나며 신의 영토가 드러나요' : LH_NAME[i] + '이 켜졌어요 · ' + WRLD.lit.size + '/7');
  PROG.onLit(i);
}
window.__light = i => { const L = WRLD.lh[i]; lightLH(isleAt(Math.floor(L.x / CH), Math.floor(L.z / CH))); };   // debug / cheat hook
// the raft meets the gates and the edge of the world
// —— 해역마다 배에 필요한 장비: 없으면 위험이 배와 사람을 깎고, 물결이 들어온 쪽으로 밀어낸다 ——
// 2 독빛=약품 상자, 3 암초=키, 4 번개=쇠 덧판(피뢰침이 있으면 벼락이 비켜 간다), 5 검은 물길=대포나 작살, 6 깊은 바다=기관
const NEED = { 2: ['medkit', '약품 상자'], 3: ['helm', '키'], 4: ['armor', '쇠 덧판'], 5: ['weapon', '대포나 작살'], 6: ['engine', '기관'] };
const HZ = { safe: { x: 0, z: 0 }, tT: 0, bolt: 0 };
function shipHazards(t, dt) {
  const zi = zoneIdx(S.x, S.z), nd = NEED[zi], G = ship.gear(), bad = nd && !G[nd[0]] && !BUILD.on;
  if (!bad) { HZ.safe.x = S.x; HZ.safe.z = S.z; if (zi === 4 && !G.rod && t > HZ.bolt) { HZ.bolt = t + 9 + Math.random() * 8; if (Math.random() < .35) strike(t, 3); } return; }
  const dx = HZ.safe.x - S.x, dz = HZ.safe.z - S.z, d = Math.hypot(dx, dz) || 1, push = Math.min(6, 1.2 + d * .08);   // 들어온 쪽으로 되밀기
  S.vx += dx / d * push * dt * 3; S.vz += dz / d * push * dt * 3;
  if (zi === 2) ST.hp = Math.max(1, ST.hp - dt * 2.2);
  if (zi === 3 && Math.random() < dt * .5) { ship.SH.hp = Math.max(0, ship.SH.hp - 4); sfx.burst(.3, 300, 120, .6); spray.burst(S.x, S.z, t, .8); }
  if (zi === 4 && t > HZ.bolt) { HZ.bolt = t + 2.5 + Math.random() * 3; strike(t, 9); }
  if (zi === 5 || zi === 6) ship.SH.hp = Math.max(0, ship.SH.hp - dt * .8);
  if (t > HZ.tT) { HZ.tT = t + 4; const msg = { 2: '독안개에 숨이 막혀요', 3: '암초에 배가 긁혀요', 4: '벼락이 배를 때려요', 5: '검은 물결이 배를 밀어내요', 6: '거센 해류가 배를 밀어내요' }[zi]; toast(msg + ' · ' + nd[1] + '이(가) 필요해요'); }
}
function strike(t, dmg) { ship.SH.hp = Math.max(0, ship.SH.hp - dmg); ship.save(); litBurst = Math.max(litBurst, .55); sfx.burst(.9, 2400, 80, 1.1); _v.set(0, 0, 0); spray.burst(S.x, S.z, t, 1.4); }
function worldLimits(t, dt) {
  const C = WRLD.C; let dx = S.x - C.x, dz = S.z - C.z, r = Math.hypot(dx, dz) || 1, hit = false;
  if (firstClosed()) { const lim = WRLD.RB + 14, pen = WRLD.RB + 150 - r;
    if (pen > 0) { const k = Math.min(1, pen / 150) ** 2 * 5 * dt / r; S.x += dx * k; S.z += dz * k; }          // the storm leans on the raft before it stops it
    if (r < lim) { S.x = C.x + dx / r * lim; S.z = C.z + dz / r * lim; const vr = (S.vx * dx + S.vz * dz) / r; if (vr < 0) { S.vx -= dx / r * vr * 1.25; S.vz -= dz / r * vr * 1.25; }
      if (t - (S.gT || 0) > 4) { S.gT = t; toast(GATE_NAME[1] + ' · ' + GATE_HINT(1)); sfx.burst(.35, 220, 90, .8); } } }
  if (r > WRLD.RW) { S.x = C.x + dx / r * WRLD.RW; S.z = C.z + dz / r * WRLD.RW; const vr = (S.vx * dx + S.vz * dz) / r; if (vr > 0) { S.vx -= dx / r * vr * 1.25; S.vz -= dz / r * vr * 1.25; } hit = true; }
  if (hit && t - (S.eT || 0) > 5) { S.eT = t; toast('바다의 끝이에요. 더는 갈 수 없어요'); }
  shipHazards(t, dt);
}
function worldStep(t, dt) {
  for (let i = 0; i < 7; i++) { const g = WRLD.lit.has(i) ? 1 : 0; WRLD.litT[i] += (g - WRLD.litT[i]) * Math.min(1, dt * .3); if (Math.abs(g - WRLD.litT[i]) < .003) WRLD.litT[i] = g; }
  for (let k = 1; k <= 7; k++) { const o = gateOpen(k) ? 1 : 0; gateAmt[k] += (o - gateAmt[k]) * Math.min(1, dt * .35); if (Math.abs(o - gateAmt[k]) < .003) gateAmt[k] = o; }
  { const g = WRLD.lit.size >= 7 ? 1 : 0; WRLD.godT += (g - WRLD.godT) * Math.min(1, dt * .12); if (Math.abs(g - WRLD.godT) < .003) WRLD.godT = g; }
  litBurst = Math.max(0, litBurst - dt * .4);
  const f = focus(), z0 = f.z, P = zoneBlend(f.x, f.z), L = lightAt(f.x, f.z), kk = .7 * L, e = edgeK(f.x, f.z), ZN = ATM.zone, ra = Math.min(1, dt * 1.2);
  const mixc = (c, arr) => { c.r += (arr[0] + (1 - arr[0]) * kk - c.r) * ra; c.g += (arr[1] + (1 - arr[1]) * kk - c.g) * ra; c.b += (arr[2] + (1 - arr[2]) * kk - c.b) * ra; };
  mixc(ZN.sky, P.sky); mixc(ZN.sea, P.sea); SEA.u.sw.value += ((P.swell ?? .6) * (1 - kk * .35) - SEA.u.sw.value) * ra;   // 해역마다 너울 높이 (잔잔한 바다는 완만하게)
  ZN.fog += (P.fog + (1 - P.fog) * kk + e * 1.3 - ZN.fog) * ra; ZN.sun += (P.sun + (1 - P.sun) * kk - e * .35 - ZN.sun) * ra;
  const st = P.storm * (1 - kk), pw = a => { const u = (t * .16 + a) % 1; return Math.pow(Math.max(0, 1 - u * 16), 2); };
  ZN.storm += (st - ZN.storm) * ra; ZN.flash = Math.max(st * (pw(0) + pw(.43) * .7) * (.75 + .25 * Math.sin(t * 70)), litBurst * litBurst * .5);
  // the sea you are in
  const zi = zoneIdx(f.x, f.z); if (zi !== zoneNow) { if (zoneNow >= 0 && started) toast('— ' + ZONE_NAME[zi] + ' —'); zoneNow = zi; $('zn').textContent = ZONE_NAME[zi]; }
  // islands rise as the water is pushed back; drowned islets come up
  for (const it of islets) { const I = it.I, lt = I.zone === 7 ? Math.max(lightAt(I.x, I.z), WRLD.godT) : lightAt(I.x, I.z); I.lift = LIFT * lt + (I.sunk ? -I.dz * .9 * lt : 0); it.g.position.y = I.lift; if (it.lh) it.lh.p.y = it.lh.p0y + I.lift; }
  // the storm wall at the nearest closed gate
  let vk = 0; for (let k = 1; k <= 7; k++) if (gateAmt[k] < .995) { vk = k; break; }
  wall.update(t, camera.position, vk ? gateAmt[vk] : 1, ZN.flash * (.4 + st * .6) + (vk ? .08 * Math.pow(Math.max(0, Math.sin(t * .9)), 40) : 0), !!vk && started);
  // compass and progress
  hudW -= dt; if (hudW <= 0) { hudW = .25; const nx = nextLH(f.x, f.z), T = nx >= 0 ? WRLD.lh[nx] : WRLD.goal, dx = T.x - f.x, dz = T.z - f.z, d = Math.hypot(dx, dz);
    const fa = Math.atan2(-Math.sin(YAW.a), Math.cos(YAW.a)), ta = Math.atan2(dx, -dz);   // view direction (north = 0, clockwise) and the bearing to the light
    $('arr').style.transform = `rotate(${((ta - fa) * 57.2958).toFixed(0)}deg)`;
    $('nxt').textContent = (nx >= 0 ? LH_NAME[nx] : '신의 영토') + ' · ' + (d > 950 ? (d / 1000).toFixed(1) + 'km' : Math.round(d / 50) * 50 + 'm');
    $('dots').innerHTML = WRLD.lh.map((_, i) => `<b class="${WRLD.lit.has(i) ? 'on' : ''}"></b>`).join('') + `<span>${WRLD.lit.size}/7</span>`; }
  SITE.tick(t, dt);
  PIR.tick(t, dt);
  if (!ended && WRLD.lit.size >= 7 && Math.hypot(S.x - WRLD.goal.x, S.z - WRLD.goal.z) < WRLD.goal.R + 28) endGame();
}
function endGame() { ended = true; if (!PROG.seenEnding()) PROG.ending(); }
function endGameOld() { const d = document.createElement('div'); d.id = 'endcard';
  d.innerHTML = '<div><h2>신의 영토</h2><p>일곱 빛이 모두 켜지고, 바닷물이 물러났어요.</p><p>이 배는 마침내 잠들어 있던 땅에 닿았어요.</p><button>더 둘러보기</button></div>'; document.body.appendChild(d); d.querySelector('button').onclick = () => d.remove(); sfx.ding(); }

{ $('seedtxt').textContent = '시드 ' + WRLD.seed; const go = sd => { try { localStorage.setItem('drift-world', JSON.stringify({ seed: sd, lit: [] })); } catch (e) {} location.search = '?seed=' + sd + (location.search.includes('skipintro') ? '&skipintro' : ''); };
  $('seedgo').onclick = () => { const v = parseInt($('seedin').value, 10); if (!isNaN(v)) go(v); }; $('seednew').onclick = () => go(1 + Math.floor(Math.random() * 99998)); }
// —— Lighthouse survey (register the surrounding chart): climb to the gallery, a brush paints the map ——
const SURVEY_R = 420, charted = new Set(); let SV = null, SVZ = 1;
// 진행 흐름(prog.js): 등대 공물·쉼터·빛길·점등 기록·지도 목표·엔딩·이어하기 저장
const PROG = createProg({ INV, INAME, ST, S, F, ship, ATM, toast, sfx, renderBag: () => renderBag(), fadeDo, seen, lhSeen, discovered, charted, MAPC,
  started: () => started, raft: () => S, light: I => lightLH(I), setCam: (x, z) => { CT.x = x; CT.z = z; },
  teleport: (x, z, hd) => { ctrl = 'raft'; S.x = x; S.z = z; S.hd = hd; S.vx = S.vz = 0; F.x = x; F.z = z; F.vx = F.vz = 0; F.swim = false; CT.x = x; CT.z = z; ship.boatOut = false; } });
window.__PROG = PROG;
function lhDoor(I) { const a = I.lp.a, tx = I.x + I.lp.x, tz = I.z + I.lp.z; return { x: tx + Math.cos(a) * 2.75, z: tz + Math.sin(a) * 2.75, tx, tz, a }; }
function startSurvey(I) { if (SV) return; SV = { I, t0: null, top: false, ph: 'up' }; setMap(false); sfx.whoosh(); }
const fadeEl = $('fade'), svEl = $('survey'), svc = $('svc'), svx = svc.getContext('2d'), svcap = $('svcap');
svEl.addEventListener('pointerdown', e => { e.preventDefault(); if (SV && SV.ph === 'done') SV.ph = 'close', SV.tc = null; });
function surveyTick(t, dt) {
  if (SV.t0 === null) SV.t0 = t; const u = t - SV.t0, I = SV.I, D = lhDoor(I);
  if (SV.ph === 'up') {
    fadeEl.style.opacity = u < .4 ? u / .4 : Math.max(0, 1 - (u - .55) / .5);
    if (u > .4 && !SV.top) { const gy = I.lp.h + .05 + .7 + 11; SV.top = true; SV.y = gy + .42; F.x = D.tx + Math.cos(D.a) * 1.33; F.z = D.tz + Math.sin(D.a) * 1.33; F.vx = F.vz = 0; CT.x = F.x; CT.z = F.z; YAW.a = Math.PI / 2 - D.a; toast(I.name + ' 꼭대기'); }
    for (const it of islets) if (it.I === I && it.lh && it.lh.gl) it.lh.gl.visible = !SV.top && it.lh.on;
    if (u > 2.8) { SV.ph = 'draw'; SV.td = t; buildChart(I); svEl.classList.add('on'); svcap.textContent = ''; }
  } else if (SV.ph === 'draw') {
    const k = Math.min(1, (t - SV.td) / 4.2); paintChart(k, t);
    if (Math.floor(t * 5) !== Math.floor((t - dt) * 5)) sfx.burst(.08, 2400, 900, .12);
    if (k >= 1) { SV.ph = 'done'; applySurvey(I); sfx.ding(); svcap.innerHTML = '<b>지도 등록 완료</b><br>' + I.name + ' 일대 · 섬 ' + SV.n + '곳<br><small>화면을 누르면 닫혀요</small>'; }
  } else if (SV.ph === 'done') paintChart(1, t);
  else if (SV.ph === 'close') {
    if (SV.tc === null) { SV.tc = t; svEl.classList.remove('on'); }
    const v = t - SV.tc; fadeEl.style.opacity = v < .35 ? v / .35 : Math.max(0, 1 - (v - .5) / .45);
    if (v > .35 && SV.top) { SV.top = false; for (const it of islets) if (it.I === I && it.lh && it.lh.gl) it.lh.gl.visible = it.lh.on; F.x = D.x; F.z = D.z; CT.x = F.x; CT.z = F.z; }
    if (v > 1) { fadeEl.style.opacity = 0; SV = null; setMap(true); }
  }
}
function applySurvey(I) {
  const cx0 = I.x + I.lp.x, cz0 = I.z + I.lp.z, A0 = Math.floor((cx0 - SURVEY_R) / MAPC), A1 = Math.floor((cx0 + SURVEY_R) / MAPC), B0 = Math.floor((cz0 - SURVEY_R) / MAPC), B1 = Math.floor((cz0 + SURVEY_R) / MAPC);
  for (let a = A0; a <= A1; a++) for (let b = B0; b <= B1; b++) if (Math.hypot((a + .5) * MAPC - cx0, (b + .5) * MAPC - cz0) < SURVEY_R) seen.add(a + ':' + b);
  for (const J of SV.isl) { discovered.add(J.cx + ':' + J.cz); if (J.lh) lhSeen.add(J.cx + ':' + J.cz); }
  charted.add(I.cx + ':' + I.cz);
}
// pre-render: paper, then the ink layer the brush reveals
const CW = 512, paperC = document.createElement('canvas'), inkC = document.createElement('canvas'), maskC = document.createElement('canvas'), tmpC = document.createElement('canvas');
for (const c of [paperC, inkC, maskC, tmpC]) c.width = c.height = CW;
function buildChart(I) {
  const cx0 = I.x + I.lp.x, cz0 = I.z + I.lp.z, mpp = SURVEY_R * 2.12 / CW, X = x => (x - cx0) / mpp + CW / 2, Y = z => (z - cz0) / mpp + CW / 2;
  // paper: warm, blotchy, darker at the edges
  let g = paperC.getContext('2d'); g.fillStyle = '#e6d5a8'; g.fillRect(0, 0, CW, CW);
  for (let y = 0; y < CW; y += 4) for (let x = 0; x < CW; x += 4) { const n = fbm(x * .012, y * .012, 3, 2), r = h2(x, y, 7);
    g.fillStyle = `rgba(${n > .55 ? '150,110,60' : '255,245,220'},${Math.abs(n - .5) * .35 + r * .04})`; g.fillRect(x, y, 4, 4); }
  const vg = g.createRadialGradient(CW / 2, CW / 2, CW * .3, CW / 2, CW / 2, CW * .72); vg.addColorStop(0, 'rgba(90,60,20,0)'); vg.addColorStop(1, 'rgba(90,60,20,.45)'); g.fillStyle = vg; g.fillRect(0, 0, CW, CW);
  // ink
  g = inkC.getContext('2d'); g.clearRect(0, 0, CW, CW); g.lineCap = g.lineJoin = 'round';
  g.strokeStyle = 'rgba(80,60,40,.16)'; g.lineWidth = 1; for (let v = Math.ceil((cx0 - SURVEY_R) / 100) * 100; v < cx0 + SURVEY_R; v += 100) { g.beginPath(); g.moveTo(X(v), 0); g.lineTo(X(v), CW); g.stroke(); }
  for (let v = Math.ceil((cz0 - SURVEY_R) / 100) * 100; v < cz0 + SURVEY_R; v += 100) { g.beginPath(); g.moveTo(0, Y(v)); g.lineTo(CW, Y(v)); g.stroke(); }
  // currents, as faint ink arrows
  g.strokeStyle = 'rgba(60,80,110,.35)'; g.lineWidth = 1.2;
  for (let x = cx0 - SURVEY_R; x < cx0 + SURVEY_R; x += 70) for (let z = cz0 - SURVEY_R; z < cz0 + SURVEY_R; z += 70) { const c = currentAt(x, z), L = 9 + Math.hypot(c.x, c.z) * 22, a = Math.atan2(c.z, c.x), px = X(x), pz = Y(z);
    g.beginPath(); g.moveTo(px - Math.cos(a) * L / 2, pz - Math.sin(a) * L / 2); g.quadraticCurveTo(px + Math.sin(a) * 3, pz - Math.cos(a) * 3, px + Math.cos(a) * L / 2, pz + Math.sin(a) * L / 2);
    g.lineTo(px + Math.cos(a - 2.5) * 4 + Math.cos(a) * L / 2, pz + Math.sin(a - 2.5) * 4 + Math.sin(a) * L / 2); g.stroke(); }
  const shape = (J, k) => { g.beginPath(); for (let i = 0; i <= 40; i++) { const an = i / 40 * 6.283, rr = k * J.R * prof(J, an); const x = X(J.x + Math.cos(an) * rr), y = Y(J.z + Math.sin(an) * rr); i ? g.lineTo(x, y) : g.moveTo(x, y); } };
  SV.isl = []; const c0 = Math.floor((cx0 - SURVEY_R) / CH) - 1, c1 = Math.floor((cx0 + SURVEY_R) / CH) + 1, d0 = Math.floor((cz0 - SURVEY_R) / CH) - 1, d1 = Math.floor((cz0 + SURVEY_R) / CH) + 1;
  for (let a = c0; a <= c1; a++) for (let b = d0; b <= d1; b++) { const J = isleAt(a, b); if (J && Math.hypot(J.x - cx0, J.z - cz0) < SURVEY_R - 4) SV.isl.push(J); }
  SV.n = SV.isl.length; const sc = 1.35, labels = [];   // islands drawn a little larger than life so they read
  for (const J of SV.isl) { const Jd = { ...J, R: J.R * sc };
    g.setLineDash([2, 3]); g.strokeStyle = 'rgba(60,70,90,.45)'; g.lineWidth = 1; shape(Jd, 1.35); g.stroke(); shape(Jd, 1.7); g.stroke(); g.setLineDash([]);
    g.fillStyle = '#d9bf86'; shape(Jd, 1); g.fill(); g.fillStyle = J.type === 'rocky' ? '#9b8f8a' : J.type === 'atoll' ? '#b9c48a' : '#8fa36a'; shape(Jd, 1 - J.bw); g.fill();
    g.strokeStyle = '#3a2814'; g.lineWidth = 1.6; shape(Jd, 1); g.stroke();
    g.strokeStyle = 'rgba(58,40,20,.5)'; g.lineWidth = 1; for (let i = 0; i < 6; i++) { const an = h2(J.cx, J.cz, 50 + i) * 6.283, rr = h2(J.cx, J.cz, 60 + i) * Jd.R * .5, x = X(J.x + Math.cos(an) * rr), y = Y(J.z + Math.sin(an) * rr);
      if (J.type === 'rocky') { g.beginPath(); g.moveTo(x - 3, y + 2); g.lineTo(x, y - 3); g.lineTo(x + 3, y + 2); g.stroke(); } else { g.beginPath(); g.arc(x, y - 1, 2, Math.PI, 0); g.stroke(); g.beginPath(); g.moveTo(x, y + 1); g.lineTo(x, y + 3); g.stroke(); } }
    if (J.lh) { const x = X(J.x + J.lp.x), y = Y(J.z + J.lp.z); g.fillStyle = '#3a2814'; g.beginPath(); g.moveTo(x - 3, y + 6); g.lineTo(x - 2, y - 6); g.lineTo(x + 2, y - 6); g.lineTo(x + 3, y + 6); g.fill(); g.fillStyle = '#c0392b'; g.fillRect(x - 2, y - 2, 4, 2); g.fillStyle = '#f2c14e'; g.fillRect(x - 1.5, y - 9, 3, 3); }
    g.font = '12px "Do Hyeon", sans-serif'; const lw = g.measureText(J.name).width + 4, lx = X(J.x), ly = Y(J.z + Jd.R * 1.3) + 12;   // a name only where it doesn't collide
    if (ly < 70 || !labels.some(q => Math.abs(q.x - lx) < (q.w + lw) / 2 && Math.abs(q.y - ly) < 13)) { if (ly >= 70) { labels.push({ x: lx, y: ly, w: lw }); g.textAlign = 'center'; g.fillStyle = '#2a1c0e'; g.fillText(J.name, lx, ly); } } }
  // you are here, compass, title
  { const x = CW / 2, y = CW / 2; g.strokeStyle = '#b0302a'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 14, 0, 6.283); g.stroke(); }
  { const x = CW - 50, y = CW - 54; g.strokeStyle = '#3a2814'; g.fillStyle = '#3a2814'; g.lineWidth = 1.2; g.beginPath(); g.arc(x, y, 24, 0, 6.283); g.stroke();
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 - Math.PI / 2; g.beginPath(); g.moveTo(x + Math.cos(a) * 30, y + Math.sin(a) * 30); g.lineTo(x + Math.cos(a + 1.3) * 6, y + Math.sin(a + 1.3) * 6); g.lineTo(x + Math.cos(a - 1.3) * 6, y + Math.sin(a - 1.3) * 6); i ? g.stroke() : g.fill(); }
    g.font = '14px "Do Hyeon", sans-serif'; g.textAlign = 'center'; g.fillText('N', x, y - 34); }
  g.fillStyle = '#e9d9ae'; g.strokeStyle = '#3a2814'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(CW / 2 - 110, 12); g.lineTo(CW / 2 + 110, 12); g.lineTo(CW / 2 + 98, 36); g.lineTo(CW / 2 + 110, 60); g.lineTo(CW / 2 - 110, 60); g.lineTo(CW / 2 - 98, 36); g.closePath(); g.fill(); g.stroke();
  g.font = '22px "Do Hyeon", sans-serif'; g.textAlign = 'center'; g.fillStyle = '#2a1c0e'; g.fillText(I.name + ' 일대', CW / 2, 36);
  g.font = '12px "Do Hyeon", sans-serif'; g.fillText('반경 ' + SURVEY_R + 'm · 해류 표시', CW / 2, 53);
  maskC.getContext('2d').clearRect(0, 0, CW, CW); SV.k0 = 0;
}
const spiralAt = k => { const T = 6.283 * 7, th = T * Math.sqrt(k), r = (CW * .52) * th / T; return { x: CW / 2 + Math.cos(th) * r, y: CW / 2 + Math.sin(th) * r, th }; };
function paintChart(k, t) {
  const m = maskC.getContext('2d'); m.fillStyle = '#000';
  for (let s = SV.k0; s <= k; s += .0012) { const p = spiralAt(s); for (let j = 0; j < 3; j++) { const jx = (h2(s * 1e4, j, 3) - .5) * 14, jy = (h2(s * 1e4, j, 4) - .5) * 14; m.beginPath(); m.arc(p.x + jx, p.y + jy, 17 + h2(s * 1e4, j, 5) * 9, 0, 6.283); m.fill(); } }
  SV.k0 = k; if (k >= 1) { m.fillRect(0, 0, CW, CW); }
  const tp = tmpC.getContext('2d'); tp.globalCompositeOperation = 'source-over'; tp.clearRect(0, 0, CW, CW); tp.drawImage(maskC, 0, 0); tp.globalCompositeOperation = 'source-in'; tp.drawImage(inkC, 0, 0); tp.globalCompositeOperation = 'source-over';
  svx.drawImage(paperC, 0, 0); svx.drawImage(tmpC, 0, 0);
  if (k < 1) { const p = spiralAt(k), wob = Math.sin(t * 20) * .12, ang = -.65 + wob; svx.save(); svx.translate(p.x, p.y); svx.rotate(ang);   // the brush: tip at the stroke, handle up and to the right
    svx.fillStyle = 'rgba(0,0,0,.22)'; svx.fillRect(6, -78, 9, 70);
    svx.fillStyle = '#2a1c0e'; svx.beginPath(); svx.moveTo(0, 0); svx.quadraticCurveTo(-7, -12, -5, -22); svx.lineTo(5, -22); svx.quadraticCurveTo(7, -12, 0, 0); svx.fill();
    svx.fillStyle = '#b8b8c0'; svx.fillRect(-5, -30, 10, 9); svx.fillStyle = '#8a8a94'; svx.fillRect(-5, -27, 10, 2);
    svx.fillStyle = '#9a5a2a'; svx.fillRect(-3.5, -86, 7, 57); svx.fillStyle = '#c07a3e'; svx.fillRect(-3.5, -86, 2, 57); svx.fillStyle = '#c0392b'; svx.fillRect(-3.5, -86, 7, 6);
    svx.restore(); }
}

// —— 다 불러왔음: 첫 화면 버튼을 살리고, 불러오는 동안 눌렀다면 이어서 시작 · 도입부 우주선 모델은 미리 받아 둔다 ——
document.body.classList.add('ready'); window.__ready = true;
if (window.__tapStart) goStart();
else if (!window.__cont && !new URLSearchParams(location.search).has('skipintro')) setTimeout(() => loadShip().catch(() => {}), 300);
// 소리가 막혀 있으면 다음 터치에 다시 켠다(도입부가 끝난 뒤 만든 소리는 폰에서 멈춰 있을 수 있음)
addEventListener('pointerdown', () => { try { if (AC && AC.state === 'suspended') AC.resume(); } catch (e) {} }, true);
