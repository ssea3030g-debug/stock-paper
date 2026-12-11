// Drift Farm prototype: endless dusk sea, a lashed log raft you steer, debris to net, islets and lighthouses streamed in chunks.
import * as THREE from 'three';
import { PX, ramp, hex, h2, fbm, texOf, rock, cobbles, woodPlanks, glow, billboard } from './px.js';
import { mat, mesh, box, crate, barrel } from './kit.js';
import { sky, sea, stars, particles, beamCard, flick } from './fx.js';
import { makeCastaway } from './castaway.js';
import { isleAt, buildIsle, prof, groundAt, TYPE_LABEL, getMats, groundMats, setLit } from './isle.js';
import { W as WRLD, initWorld, loadSave, save, createWall, zoneF, zoneI, zoneParam, lightAt, LIFT, LIGHT_R, gateOpen, nextLH, edgeK, LH_NAME, LH_PART, ZONE_NAME, GATE_NAME } from './world.js';
import { createAtmos } from './atmos.js';
{ const sv = loadSave(new URLSearchParams(location.search).get('seed')); initWorld(sv.seed, sv.lit); save(); }   // the fixed sea of this world
import { createIntro } from './intro.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const $ = id => document.getElementById(id);
const cv = $('c');
const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: false, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.25;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
// 화질: 2 = 최고(기기 해상도·MSAA 계단 제거·부드러운 그림자), 1 = 고화질, 0 = 가볍게
let Q = 2;
try { const q = localStorage.getItem('drift-q'); Q = q === 'low' ? 0 : q === 'high' ? 1 : 2; } catch (e) {}
let HQ = Q > 0;
const camera = new THREE.PerspectiveCamera(50, 1, .3, 900);
let composer = null, bloom = null, INTRO = null;
function resize() {
  const w = innerWidth, h = innerHeight, cine = INTRO && (INTRO.active || INTRO.starting), target = cine || Q === 2 ? 1e9 : Q === 1 ? 960 : 400, pr = Math.max(.4, Math.min(devicePixelRatio, 2, target / w));
  renderer.setPixelRatio(pr); renderer.setSize(w, h, false); camera.aspect = w / h;
  if (composer) { const smp = Q === 2 ? 4 : 0; for (const rt of [composer.renderTarget1, composer.renderTarget2]) if (rt.samples !== smp) { rt.samples = smp; rt.dispose(); }
    composer.setPixelRatio(pr); composer.setSize(w, h); bloom.enabled = HQ; }
  if (INTRO) INTRO.resize(w, h, pr);
  camera.fov = w / h < .8 ? 56 : 42; camera.updateProjectionMatrix();
}
addEventListener('resize', resize);

// —— Scene, light, sea ——
const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2('#3b2f5e', .011);
const SK = sky({ top: '#0f0c26', mid: '#3a2c62', hor: '#c9746a', moonDir: new THREE.Vector3(.5, .22, -1), moonCol: '#ffd0e0', moonI: .55 }); scene.add(SK.mesh);
const key = new THREE.DirectionalLight('#a99be0', 1.0); key.castShadow = true;
key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 3; Object.assign(key.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: 1, far: 90 }); key.shadow.bias = -.0008; key.shadow.normalBias = .03;
const hemi = new THREE.HemisphereLight('#6a5aa0', '#120c20', 1.1);
scene.add(key, key.target, hemi);
const front = new THREE.DirectionalLight('#e8b8d0', .7); scene.add(front, front.target);   // 노을빛 앞쪽 보조광: 카메라 쪽 면(섬의 앞면)이 검게 죽지 않게
// final pass: bloom (high quality only) + tone mapping and sRGB for every material, the sea and sky shaders included
composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 })); composer.addPass(new RenderPass(scene, camera));
bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), .55, .7, .82); composer.addPass(bloom); composer.addPass(new OutputPass());
resize();
const SEA = sea(700, { ppm: 10, deep: '#0d0a26', shallow: '#2b2554', crest: '#8a78b8', foam: '#cfc6ee' }); scene.add(SEA.mesh);
SEA.u.rh.value.set(1.55, 1.55);
const starsM = stars(500, 3); starsM.material.uniforms.k.value = 0; scene.add(starsM);
const ATM = createAtmos({ scene, SK, key, hemi, front, SEA, bloom, renderer, stars: starsM, mats: getMats(), grounds: groundMats, camera }); window.__ATM = ATM; window.__atmosAdopt = m => ATM.adopt(m);

// —— The raft ——
const raft = new THREE.Group(); raft.rotation.order = 'YXZ'; scene.add(raft);
const deckPal = [['#2a2228', '#433a3c', '#5e5450', '#7a6e66', '#958a7c'], ['#2a1c18', '#46302a', '#64483a', '#82624a', '#9c7c5a'], ['#3a2416', '#5c3c22', '#7e5830', '#a27a44', '#c09a5c']];
const deckM = deckPal.map((cols, i) => mat(woodPlanks(24, 24, { seed: 10 + i, pw: 6, cols })));
const RAFT = { w: 3, d: 3 }, deckG = new THREE.Group(); raft.add(deckG);
// tiles: i across (x = −1 + i), j toward the stern (z = 1 − j); the bow edge stays at z = +1.5 as the raft grows
const raftRect = () => ({ cx: -1 + (RAFT.w - 1) / 2, cz: 1 - (RAFT.d - 1) / 2, hw: RAFT.w / 2, hd: RAFT.d / 2 });
const barkP = new PX(48, 24), BR = ramp(['#160e0a', '#2a1a10', '#3e2a18', '#563a22'], .3);
barkP.fill((x, y) => BR(.45 + (h2(x >> 2, y, 9) - .5) * .5 - (y % 6 === 0 ? .2 : 0), x, y));
const logM = new THREE.MeshStandardMaterial({ map: texOf(barkP.done()), roughness: 1 });
const capP = new PX(16, 16), CR = ramp(['#5a3e24', '#8a6638', '#b8925a', '#d8b47c'], .3);
capP.fill((x, y) => { const r = Math.hypot(x - 7.5, y - 7.5); return r > 7.6 ? CR(.05, x, y) : CR(.55 + .3 * Math.sin(r * 1.6), x, y); });
const capM = new THREE.MeshStandardMaterial({ map: texOf(capP.done()), roughness: 1 });
const ropeM = new THREE.MeshStandardMaterial({ color: '#a8875a', roughness: 1 });
function buildDeck() {
  deckG.children.slice().forEach(o => { deckG.remove(o); o.geometry?.dispose(); });
  const first = [0, 1, 1, 2, 1, 0, 1, 2, 1];
  for (let j = 0; j < RAFT.d; j++) for (let i = 0; i < RAFT.w; i++) { const age = i < 3 && j < 3 ? first[j * 3 + i] : Math.floor(h2(i, j, 7) * 3), k = j * 7 + i;
    const tl = mesh(new THREE.BoxGeometry(.94, .12, .94).translate(0, .04 + (h2(k, 3, 1) - .5) * .03, 0), deckM[age]); tl.position.set(-1 + i, 0, 1 - j); tl.rotation.y = (h2(k, 5, 2) - .5) * .04; deckG.add(tl); }
  const rr = raftRect();
  for (let z = 1.35, k = 0; z >= 1.5 - RAFT.d + .1; z -= .9, k++) {
    const len = RAFT.w + .2 + (h2(k, 1, 4) - .5) * .3, off = (h2(k, 2, 4) - .5) * .2;
    const log = new THREE.Mesh(new THREE.CylinderGeometry(.21, .21, len, 10).rotateZ(Math.PI / 2), [logM, capM, capM]); log.position.set(rr.cx + off, -.07, z); log.castShadow = true; deckG.add(log);
    for (const x of [-1, 1]) { const r = new THREE.Mesh(new THREE.TorusGeometry(.215, .028, 4, 10).rotateY(Math.PI / 2), ropeM); r.position.set(rr.cx + x * (RAFT.w / 2 - .25) + off * .3, -.07, z); deckG.add(r); }
  }
  wash.geometry.dispose(); wash.geometry = new THREE.PlaneGeometry(RAFT.w + .1, RAFT.d + .1).rotateX(-Math.PI / 2); wash.position.set(rr.cx, .128, rr.cz); washU.hs.value.set(rr.hw, rr.hd);
  oar.position.set(rr.cx - .35, .2, 1.5 - RAFT.d + .05);
  SEA.u.rh.value.set(rr.hw + .05, rr.hd + .05);
}
const tarpP = new PX(40, 32), TR = ramp(['#16303a', '#24505c', '#357080', '#4c8c9a'], .3), PR = ramp(['#5a3a2a', '#86563a', '#a8744c'], .3);
tarpP.fill((x, y) => { const patch = x > 22 && x < 34 && y > 6 && y < 17, v = .55 + (h2(x >> 3, y >> 3, 3) - .5) * .25 - (y % 8 === 0 ? .15 : 0);
  if (patch && (x === 23 || x === 33 || y === 7 || y === 16) && (x + y) % 2) return hex('#d8d0b8'); return patch ? PR(v, x, y) : TR(v, x, y); });
const tarp = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.15).rotateX(-Math.PI / 2 + .55), new THREE.MeshStandardMaterial({ map: texOf(tarpP.done()), roughness: 1, side: THREE.DoubleSide }));
tarp.position.set(-.8, 1.05, -1.0); tarp.castShadow = true; raft.add(tarp);
for (const [x, z, hgt] of [[-1.45, -1.45, 1.38], [-.15, -1.45, 1.38], [-1.45, -.52, .78], [-.15, -.52, .78]]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(.035, .04, hgt, 5).translate(0, hgt / 2 + .08, 0), logM); p.position.set(x, 0, z); raft.add(p); }
const sack = box(.42, .3, .34, mat(cobbles(16, 16, { seed: 5, cols: ['#4a3e2a', '#6a5a3c', '#8a7a52', '#a8966a'] }))); sack.position.set(-1.05, .1, -1.15); raft.add(sack);
const plot = box(1.0, .24, .8, deckM[2]); plot.position.set(-.95, .1, .9); raft.add(plot);
raft.add(mesh(new THREE.BoxGeometry(.86, .04, .66).translate(-.95, .36, .9), mat(cobbles(24, 24, { seed: 3, cols: ['#1a0e08', '#2c1a10', '#3e2616', '#52331c'] }))));
const sproutP = new PX(10, 12), GR = ramp(['#14361c', '#22562a', '#3a8038', '#6cb04a', '#a6d86a'], .22);
sproutP.line(5, 11, 5, 5, GR(.3, 0, 0)); sproutP.ellipse(3, 5, 2.6, 1.6, (x, y, dx) => GR(.7 - dx * .2, x, y)); sproutP.ellipse(7.2, 3.5, 2.6, 1.6, (x, y, dx) => GR(.85 - dx * .2, x, y)); sproutP.outline(.3);
const sproutT = texOf(sproutP.done()), sprouts = [];
for (let i = 0; i < 6; i++) { const s = billboard(sproutT, .3, .36); s.position.set(-1.22 + (i % 3) * .27, .38, .74 + Math.floor(i / 3) * .3); raft.add(s); sprouts.push(s); }
const bar = barrel(.22, .55); bar.position.set(1.1, .1, 1.0); raft.add(bar);
raft.add(mesh(new THREE.CylinderGeometry(.05, .06, 2.1, 6).translate(1.15, 1.15, -1.15), logM));
raft.add(mesh(new THREE.CylinderGeometry(.035, .035, .55, 5).rotateZ(Math.PI / 2).translate(.92, 2.05, -1.15), logM));
const lampBox = new THREE.Mesh(new THREE.BoxGeometry(.16, .22, .16), new THREE.MeshStandardMaterial({ color: '#2a1c10', emissive: '#ffb050', emissiveIntensity: 5 }));
lampBox.position.set(.7, 1.82, -1.15); raft.add(lampBox);
const lampG = glow('#ffb860', 1.6, 1.3); lampG.position.copy(lampBox.position); raft.add(lampG);
const lampL = new THREE.PointLight('#ffa850', 6, 10, 1.8); scene.add(lampL);
const fill = new THREE.PointLight('#b8a8ff', 1.6, 7, 2); scene.add(fill);
const hero = makeCastaway(); scene.add(hero.root);
// —— Mast and sail (raised only in sailing mode) ——
const rig = new THREE.Group(); raft.add(rig); rig.position.set(.55, 0, -.55);
rig.add(mesh(new THREE.CylinderGeometry(.06, .08, 3.4, 6).translate(0, 1.75, 0), logM));
const yard = mesh(new THREE.CylinderGeometry(.04, .04, 2.0, 5).rotateZ(Math.PI / 2).translate(0, 3.3, .05), logM); rig.add(yard);
const sailP = new PX(36, 40), SC = ramp(['#8a7c68', '#b8a88c', '#dccdb0', '#f2e6cc'], .3), SR = ramp(['#5c1418', '#8e2226', '#b4342e'], .3);
sailP.fill((x, y) => { const stripe = y > 15 && y < 22, patch = x > 4 && x < 13 && y > 26 && y < 35, v = .6 + (h2(x >> 2, y >> 2, 6) - .5) * .25 - (x % 9 === 0 ? .15 : 0);
  if (patch && (x === 5 || x === 12 || y === 27 || y === 34) && (x + y) % 2) return hex('#4a3a2a'); return stripe ? SR(v, x, y) : patch ? SC(v - .25, x, y) : SC(v, x, y); });
sailP.rect(0, 0, 36, 1, hex('#5a4a3a')); sailP.rect(0, 39, 36, 1, hex('#5a4a3a'));
const sailGeo = new THREE.PlaneGeometry(1.9, 2.2, 6, 6); sailGeo.translate(0, -1.1, 0);
const sailBase = Float32Array.from(sailGeo.attributes.position.array);
const sail = new THREE.Mesh(sailGeo, new THREE.MeshStandardMaterial({ map: texOf(sailP.done()), roughness: 1, side: THREE.DoubleSide }));
sail.position.set(0, 3.3, .1); sail.castShadow = true; rig.add(sail);
rig.visible = false;
// rigging: stays from the masthead, a pennant that streams astern, a steering oar at the stern
{ const top = [0, 3.42, 0], pts = [];
  for (const [x, z] of [[-2.0, -1.0], [.9, -1.0], [-.55, 2.0]]) pts.push(...top, x, .12, z);   // rig sits at (.55, -.55): stern-left, stern-right, bow
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  rig.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#6a5436' }))); }
const penP = new PX(16, 4); penP.fill((x, y) => (y === 0 || y === 3) && x > 10 - y ? null : hex(x < 5 ? '#f2e6cc' : '#b4342e'));
const penGeo = new THREE.PlaneGeometry(.7, .16, 6, 1); penGeo.translate(.35, 0, 0); const penBase = Float32Array.from(penGeo.attributes.position.array);
const pennant = new THREE.Mesh(penGeo, new THREE.MeshBasicMaterial({ map: texOf(penP.done()), side: THREE.DoubleSide, transparent: true, alphaTest: .5 }));
pennant.position.set(0, 3.5, 0); rig.add(pennant);
const oar = new THREE.Group(); oar.position.set(-.35, .2, -1.45); raft.add(oar);
oar.add(mesh(new THREE.CylinderGeometry(.035, .035, 2.0, 5).rotateX(Math.PI / 2).translate(0, 0, -1.0), logM));
oar.add(mesh(new THREE.BoxGeometry(.05, .26, .5).translate(0, -.05, -2.0), deckM[1]));
oar.rotation.x = .38; oar.visible = false;
// 표류 중 앉아서 젓는 노 한 쌍: 노걸이(양 옆)에 걸려 손잡이는 후프 손 앞, 날은 바깥 물속으로. 젓는 박자는 후프 팔과 같다(hero.reach)
const rowOars = [-1, 1].map(sd => { const w = new THREE.Group(), g = new THREE.Group(); w.add(g); w.position.set(sd * 1.38, .42, .4); if (sd < 0) g.scale.x = -1;
  g.add(mesh(new THREE.CylinderGeometry(.03, .03, 2.35, 6).rotateZ(Math.PI / 2).translate(.125, 0, 0), logM)); g.add(mesh(new THREE.BoxGeometry(.55, .035, .22).translate(1.05, -.03, 0), deckM[1])); g.add(mesh(new THREE.CylinderGeometry(.045, .045, .2, 6).rotateZ(Math.PI / 2).translate(-.95, 0, 0), deckM[1]));
  const post = mesh(new THREE.CylinderGeometry(.035, .045, .3, 6).translate(sd * 1.38, .27, .4), logM); raft.add(post, w); w.visible = post.visible = false; w.userData.post = post; w.userData.sd = sd; return w; });
// water washing over the deck: thin film that creeps in from one side, sometimes all the way to the middle, and leaves wet planks behind
const washU = { t: { value: 0 }, lvl: { value: 0 }, dir: { value: new THREE.Vector2(0, 1) }, lap: { value: .1 }, wet: { value: 0 }, hs: { value: new THREE.Vector2(1.5, 1.5) },
  wc: { value: new THREE.Color('#2c2868') }, fc: { value: new THREE.Color('#bdb2e6') } };
const wash = new THREE.Mesh(new THREE.PlaneGeometry(3.1, 3.1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
  uniforms: washU, transparent: true, depthWrite: false,
  vertexShader: `varying vec2 vP; void main(){ vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
  fragmentShader: `varying vec2 vP; uniform float t, lvl, lap, wet; uniform vec2 dir, hs; uniform vec3 wc, fc;
    float h(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }   // sin-free hash: phone GPUs lose precision in sin() of big numbers and the noise breaks into squares
    float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
    void main(){
      vec2 p = (floor(vP * 14.) + .5) / 14.;                                   // same chunky pixels as the sea
      float eS = hs.x * abs(dir.x) + hs.y * abs(dir.y) - dot(p, dir), eA = min(hs.x - abs(p.x), hs.y - abs(p.y));       // distance in from the incoming side / from any edge
      float nz = n(p * 2.6 + dir * t * 1.2) - .5, nz2 = n(p * 5. - t * .9) - .5;
      float reach = max(lvl + nz * .55, 0.), edge = lap + nz2 * .1;
      float inS = step(eS, reach) * step(.02, lvl), inA = step(eA, edge);
      float water = max(inS, inA * step(.55, n(p * 3. + t * .5)));   // the edges only lap in here and there
      float front = inS * step(reach - .09, eS);                               // the leading edge of the surge: lighter, frothy
      float wetM = step(eS, wet + nz * .5) * (1. - water);
      float sh = step(.62, n(p * 4. + vec2(t * .7, -t * .4)));                 // little moving highlights in the film
      vec4 c = vec4(wc, .58 * water);                                          // see-through: the planks still show under it
      c.rgb = mix(c.rgb, fc * .6, sh * .3 * water);
      c = mix(c, vec4(fc * .9, .7), front * step(.5, n(p * 7. + t * 2.)));
      c = mix(c, vec4(.03, .02, .07, .38), wetM);
      if (c.a < .01) discard;
      gl_FragColor = c; }`,
}));
wash.position.y = .128; wash.renderOrder = 2; raft.add(wash);
const W = { lvl: 0, wet: 0, t0: -99, peak: 0, ang: 0, next: 4 };
buildDeck();

// —— Shared props for the stream ——
const proto = {
  plank: box(1, .07, .22, deckM[1]),
  crate: crate(.55),
  barrel: barrel(.22, .55),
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

// —— Chunk streaming ——
const CH = 80, RANGE = 2, chunks = new Map(), picked = new Set(), items = [], islets = [], gathers = [], solids = [], buildQ = [];
function buildChunk(cx, cz) {
  const g = new THREE.Group(), list = [], isl = [], gl = [], sol = [];
  const seed = ((cx + WRLD.ox) * 73856093) ^ ((cz + WRLD.oz) * 19349663);
  const I = isleAt(cx, cz);
  if (I) { const B = buildIsle(I); g.add(B.g); if (B.lh) { g.add(B.lh.bm); if (I.big) setLit(B.lh, WRLD.lit.has(I.big - 1)); } B.g.position.y = I.lift || 0; if (B.lh) B.lh.p.y = B.lh.p0y + (I.lift || 0); isl.push({ x: I.x, z: I.z, r: I.R, lh: B.lh, I, palms: B.palms, g: B.g }); sol.push(...B.solids);
    B.gather.forEach((it, k) => { it.id = 'g' + cx + ',' + cz + ',' + k; it.alive = !picked.has(it.id); it.m.visible = it.alive; gl.push(it); }); }
  const n = 4 + Math.floor(h2(cx, cz, 21) * 4), start = cx === 0 && cz === 0;
  const near = [[5.5, -3], [-6, -8], [9, -12], [-3, -16]];
  for (let i = 0; i < n + (start ? near.length : 0); i++) {
    const id = cx + ',' + cz + ',' + i; if (picked.has(id)) continue;
    let x = cx * CH + h2(i, seed, 22) * CH, z = cz * CH + h2(i, seed, 23) * CH;
    if (i >= n) { x = near[i - n][0]; z = near[i - n][1]; }
    if (groundAt(x, z).h > -1.4) continue;
    const r = h2(i, seed, 24), type = r < .55 ? 'plank' : r < .82 ? 'crate' : 'barrel';
    const m = proto[type].clone(); m.position.set(x, 0, z); g.add(m);
    list.push({ id, type, m, x, z, ph: h2(i, seed, 25) * 6, alive: true });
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
  for (const [k, c] of chunks) if (!want.has(k)) { scene.remove(c.g); c.g.traverse(o => { if (o.geometry && !Object.values(proto).some(p => p.geometry === o.geometry)) o.geometry.dispose(); if (o.material) groundMats.delete(o.material); if (o.material && o.material.map && o.isMesh && o.material.userData.own) o.material.map.dispose(); }); chunks.delete(k); }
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
const net = new THREE.Mesh(netGeo, new THREE.MeshLambertMaterial({ map: texOf(netTexP.done()), alphaTest: .5, side: THREE.DoubleSide }));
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
const NET_RANGE = 9;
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
const VIEW = { fp: false, zoom: 1, pitch: 0, z0: 1, d0: 0 }, PTR = new Map();
const pinchD = () => { const [p, q] = [...PTR.values()]; return Math.hypot(p.x - q.x, p.y - q.y) || 1; };
const setZoom = z => { VIEW.zoom = Math.max(VIEW.fp ? .6 : .45, Math.min(VIEW.fp ? 2.6 : 2.4, z)); };
function setFP(on) { VIEW.fp = on; VIEW.pitch = 0; setZoom(1); $('view').textContent = on ? '3인칭' : '1인칭'; if (on) toast('화면을 밀어 둘러보기 · 두 손가락으로 확대'); }
cv.addEventListener('wheel', e => { e.preventDefault(); setZoom(VIEW.zoom * Math.exp(e.deltaY * (VIEW.fp ? -.0012 : .0012))); }, { passive: false });
cv.addEventListener('pointerdown', e => { PTR.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (PTR.size === 2) { VIEW.d0 = pinchD(); VIEW.z0 = VIEW.zoom; YAW.moved = 99; YAW.v = 0; return; } if (YAW.id !== null) return; YAW.id = e.pointerId; cv.setPointerCapture(e.pointerId); YAW.lx = YAW.sx = e.clientX; YAW.ly = YAW.sy = e.clientY; YAW.lt = YAW.st = performance.now(); YAW.v = 0; YAW.moved = 0; });
cv.addEventListener('pointermove', e => { if (PTR.has(e.pointerId)) PTR.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (PTR.size >= 2) { const r = VIEW.d0 / pinchD(); setZoom(VIEW.fp ? VIEW.z0 / r : VIEW.z0 * r); return; }
  if (e.pointerId !== YAW.id) return; const now = performance.now(), dx = e.clientX - YAW.lx, dy = e.clientY - (YAW.ly ?? e.clientY), k = 4.2 / innerWidth;
  YAW.moved = Math.max(YAW.moved, Math.hypot(e.clientX - YAW.sx, e.clientY - YAW.sy)); if (YAW.moved < 10) { YAW.lx = e.clientX; YAW.lt = now; return; }
  const kk = VIEW.fp ? k / VIEW.zoom * .8 : k; YAW.a -= dx * kk; YAW.v = -dx * kk / Math.max(.008, (now - YAW.lt) / 1000); if (VIEW.fp) VIEW.pitch = Math.max(-1.2, Math.min(1.2, VIEW.pitch - dy * kk * .8)); YAW.lx = e.clientX; YAW.ly = e.clientY; YAW.lt = now; });
const yawEnd = e => { PTR.delete(e.pointerId); if (e.pointerId !== YAW.id) return; YAW.id = null; if (performance.now() - YAW.lt > 80) YAW.v = 0;
  if (e.type === 'pointerup' && YAW.moved < 10 && performance.now() - YAW.st < 450) tapAt(e.clientX, e.clientY); };   // a tap (not a swipe) throws the net there
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), seaPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), _hit = new THREE.Vector3();
function tapAt(px, py) {
  const r = cv.getBoundingClientRect(); ndc.set((px - r.left) / r.width * 2 - 1, -((py - r.top) / r.height * 2 - 1)); ray.setFromCamera(ndc, camera);
  const hits = ray.intersectObjects(items.filter(it => it.alive && it !== N.it).map(it => it.m), true);   // tapped right on a floating thing?
  if (hits.length) { let o = hits[0].object; const it = items.find(it => { let p = o; while (p) { if (p === it.m) return true; p = p.parent; } return false; }); if (it) return throwAt(it.m.position.x, it.m.position.z, it); }
  if (ray.ray.intersectPlane(seaPlane, _hit)) throwAt(_hit.x, _hit.z);
}
cv.addEventListener('pointerup', yawEnd); cv.addEventListener('pointercancel', yawEnd);
const keys = new Set();
addEventListener('keydown', e => { keys.add(e.key.toLowerCase()); if (e.key === ' ' && ACT && ACT.run) ACT.run(); if (e.key.toLowerCase() === 'f' && !e.repeat && started) setWalk(ctrl === 'raft'); if (e.key.toLowerCase() === 'e' && !e.repeat) toggleSail(); if (e.key.toLowerCase() === 'v' && !e.repeat) setFP(!VIEW.fp); if (e.key === '=' || e.key === '+') setZoom(VIEW.zoom * (VIEW.fp ? 1.15 : .87)); if (e.key === '-') setZoom(VIEW.zoom * (VIEW.fp ? .87 : 1.15)); });
addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
const joy = $('joy'), knob = $('knob'); let jid = null, jc = { x: 0, y: 0 };
joy.addEventListener('pointerdown', e => { jid = e.pointerId; joy.setPointerCapture(jid); const r = joy.getBoundingClientRect(); jc = { x: r.left + r.width / 2, y: r.top + r.height / 2 }; jmove(e); });
joy.addEventListener('pointermove', e => { if (e.pointerId === jid) jmove(e); });
const jend = e => { if (e.pointerId !== jid) return; jid = null; S.inX = S.inZ = 0; knob.style.transform = ''; };
joy.addEventListener('pointerup', jend); joy.addEventListener('pointercancel', jend);
function jmove(e) { const R = 52; let dx = e.clientX - jc.x, dy = e.clientY - jc.y; const l = Math.hypot(dx, dy); if (l > R) { dx *= R / l; dy *= R / l; } knob.style.transform = `translate(${dx}px,${dy}px)`; S.inX = dx / R; S.inZ = dy / R; }
$('netbtn').addEventListener('pointerdown', e => { e.preventDefault(); if (started && ACT && ACT.run) ACT.run(); });
// —— Modes: 0 = drifting (slow, close view, net), 1 = sailing (sail up, high view, fast) ——
let sailing = false, mode = 0;   // mode eases 0 → 1
function toggleSail() { if (!started || N.st !== 'idle' || ctrl === 'foot') return; sailing = !sailing; $('sailbtn').textContent = sailing ? '돛 내리기' : '돛 올리기'; document.body.classList.toggle('sailing', sailing); toast(sailing ? '항해 모드' : '표류 모드'); sfx.whoosh(); }
$('sailbtn').addEventListener('pointerdown', e => { e.preventDefault(); toggleSail(); });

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
  N.out = d > NET_RANGE + .5; const k = N.out ? NET_RANGE / d : 1;
  N.to.set(O.x + dx * k, 0, O.z + dz * k); N.dist = Math.min(d, NET_RANGE);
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
$('mute').addEventListener('click', () => { muted = !muted; $('mute').textContent = muted ? '소리 끔' : '소리 켬'; if (seaGain) seaGain.gain.value = muted ? 0 : .25; });
const QN = ['가볍게', '고화질', '최고'];
$('qual').addEventListener('click', () => { Q = (Q + 2) % 3; HQ = Q > 0; $('qual').textContent = QN[Q]; key.castShadow = HQ; try { localStorage.setItem('drift-q', ['low', 'high', 'ultra'][Q]); } catch (e) {} resize(); });
$('qual').textContent = QN[Q]; key.castShadow = HQ;
let clkTxt = '';
$('clk').addEventListener('click', () => { if (started) ATM.nextTime(); });
$('ssn').addEventListener('click', () => { if (started) ATM.nextSeason(); });
const beginGame = () => { started = true; sfx.start(); resize(); };
$('start').addEventListener('click', () => {
  $('start').classList.add('gone');
  if (new URLSearchParams(location.search).has('skipintro')) return beginGame();
  INTRO = createIntro({ renderer, camera, mainScene: scene, getMuted: () => muted, onEnd: beginGame }); window.__INTRO = INTRO; INTRO.start().then(resize);
});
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
const ST = { food: 100, water: 100, hp: 100 };
const INV = { plank: 0, rope: 0, fiber: 0, wood: 0, stone: 0, coconut: 0, seed: 1, potato: 0, water: 1, barrel: 0 };
const INAME = { plank: '판자', rope: '밧줄', fiber: '섬유', wood: '나뭇가지', stone: '돌', coconut: '코코넛', seed: '씨감자', potato: '감자', water: '빗물', barrel: '빈 통' };
const EAT = { coconut: { food: 12, water: 18, verb: '먹기' }, potato: { food: 32, water: 0, verb: '먹기' }, water: { food: 0, water: 35, verb: '마시기' } };
const RECIPES = [
  { id: 'rope', name: '밧줄', need: { fiber: 3 }, desc: '섬유를 꼬아 만든 밧줄', make() { INV.rope++; } },
  { id: 'expand', name: '뗏목 넓히기', need: { plank: 4, rope: 2 }, desc: () => `갑판 한 줄 추가 (지금 ${RAFT.w}×${RAFT.d})`, can: () => RAFT.w * RAFT.d < 25,
    make() { if (RAFT.d <= RAFT.w) RAFT.d++; else RAFT.w++; buildDeck(); toast('뗏목이 넓어졌어요'); } },
  { id: 'catcher', name: '빗물받이', need: { barrel: 1, fiber: 2 }, desc: '시간이 지나면 빗물이 고여요', can: () => !CATCH.built, make() { buildCatcher(); toast('빗물받이를 세웠어요'); } },
];
const GNAME = { coconut: '코코넛', wood: '나뭇가지', stone: '돌', fiber: '섬유' };
function loot(type) {
  const got = [];
  const add = (k, n) => { INV[k] += n; got.push(INAME[k] + ' +' + n); };
  if (type === 'plank') add('plank', 1);
  else if (type === 'crate') { add('plank', 2); if (Math.random() < .55) add('seed', 1); if (Math.random() < .4) add('rope', 1); }
  else if (type === 'barrel') { add('barrel', 1); add('water', 1); }
  else if (type === 'fiber') { add('fiber', 2); if (Math.random() < .35) add('seed', 1); }
  else add(type, 1);
  toast(got.join(' · ')); renderBag();
}
function consume(k) { const e = EAT[k]; if (!e || INV[k] < 1) return; INV[k]--; ST.food = Math.min(100, ST.food + e.food); ST.water = Math.min(100, ST.water + e.water); sfx.ding(); toast(INAME[k] + ' ' + e.verb); renderBag(); }
// planter on the raft: plant a seed potato → 3 growth stages → harvest
const CROP = { st: 2, t: 0 }, GROW = 35;
const planterPos = () => raft.localToWorld(_w.set(-.95, .3, .9)).clone();
// rain catcher: a barrel with a cloth funnel, fills slowly
const CATCH = { built: false, water: 0, t: 0, g: null };
function buildCatcher() { CATCH.built = true; const g = new THREE.Group(); const b = barrel(.2, .5); g.add(b);
  const cloth = new THREE.Mesh(new THREE.ConeGeometry(.42, .3, 8, 1, true).rotateX(Math.PI), new THREE.MeshStandardMaterial({ color: '#c8b48a', roughness: 1, side: THREE.DoubleSide })); cloth.position.y = .66; g.add(cloth);
  for (let k = 0; k < 4; k++) { const st = new THREE.Mesh(new THREE.CylinderGeometry(.02, .02, .8, 4), logM); const a = k * Math.PI / 2 + .78; st.position.set(Math.cos(a) * .36, .4, Math.sin(a) * .36); g.add(st); }
  g.position.set(1.05, .1, .05); raft.add(g); CATCH.g = g; }
const catcherPos = () => raft.localToWorld(_w.set(1.05, .3, .05)).clone();
// the one big context button: 그물 / 줍기 / 심기 / 수확 / 물 받기
let ACT = null;
function pickAction() {
  if (ctrl === 'raft') return { label: '그물', sub: '가까운 표류물', ready: !!nearest && N.st === 'idle' && !sailing, run: throwNet };
  const hp = hero.root.position;
  if (!SV) for (const it of islets) { const I = it.I; if (!I.lp) continue; const d = lhDoor(I); if (Math.hypot(d.x - hp.x, d.z - hp.z) < 1.9) {
    const key = I.cx + ':' + I.cz;
    if (I.big) { const i = I.big - 1; if (WRLD.lit.has(i)) return { label: '등대', sub: LH_PART[i] + ' · 불이 켜짐', ready: false, run: null };
      if (!charted.has(key)) return { label: '등록', sub: '주변 지도', ready: true, run: () => startSurvey(I) };
      return { label: '점등', sub: LH_PART[i] + ' 동력로', ready: true, run: () => lightLH(I) }; }
    return charted.has(key) ? { label: '등대', sub: '지도 등록됨', ready: false, run: null } : { label: '등록', sub: '주변 지도', ready: true, run: () => startSurvey(I) }; } }
  let best = null, bd = 1.6; for (const it of gathers) { if (!it.alive) continue; const d = Math.hypot(it.wx - hp.x, it.wz - hp.z); if (d < bd) { bd = d; best = it; } }
  if (best) return { label: '줍기', sub: GNAME[best.kind], ready: true, run: () => { best.alive = false; best.m.visible = false; picked.add(best.id); loot(best.kind); sfx.burst(.15, 900, 1600, .3); refreshLists(); } };
  if (onRaftAt(F.x, F.z)) {
    const pp = planterPos(); if (Math.hypot(pp.x - hp.x, pp.z - hp.z) < 1.4) {
      if (CROP.st === 0) return { label: '심기', sub: INV.seed ? '씨감자 ' + INV.seed : '씨감자 없음', ready: INV.seed > 0, run: () => { if (!INV.seed) return; INV.seed--; CROP.st = 1; CROP.t = 0; toast('씨감자를 심었어요'); renderBag(); } };
      if (CROP.st === 4) return { label: '수확', sub: '감자', ready: true, run: () => { CROP.st = 0; INV.potato += 2; INV.seed += 1; toast('감자 +2 · 씨감자 +1'); sfx.ding(); renderBag(); } };
      return { label: '자라는 중', sub: Math.round(((CROP.st - 1) * GROW + CROP.t) / (3 * GROW) * 100) + '%', ready: false, run: null };
    }
    if (CATCH.built) { const cp = catcherPos(); if (Math.hypot(cp.x - hp.x, cp.z - hp.z) < 1.3) return { label: '물 받기', sub: '빗물 ' + CATCH.water + '/3', ready: CATCH.water > 0, run: () => { if (!CATCH.water) return; INV.water += CATCH.water; toast('빗물 +' + CATCH.water); CATCH.water = 0; renderBag(); } }; }
    return { label: '그물', sub: '가까운 표류물', ready: !!nearest && N.st === 'idle', run: throwNet };
  }
  return { label: '—', sub: '주울 것 가까이', ready: false, run: null };
}
function setWalk(on) {
  if (on) { if (sailing || mode > .2 || N.st !== 'idle') return; ctrl = 'foot'; F.x = hero.root.position.x; F.z = hero.root.position.z; F.vx = F.vz = 0; toast('뗏목에서 내려 걸어요'); }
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
  $('craft').innerHTML = RECIPES.map(r => { const ok = Object.entries(r.need).every(([k, v]) => INV[k] >= v) && (!r.can || r.can()), done = r.can && !r.can();
    return `<div class="rc${ok ? ' ok' : ''}"><div><b>${r.name}</b><small>${typeof r.desc === 'function' ? r.desc() : r.desc}</small><span class="need">${Object.entries(r.need).map(([k, v]) => `<i class="${INV[k] >= v ? 'have' : 'miss'}">${INAME[k]} ${INV[k]}/${v}</i>`).join('')}</span></div><button data-make="${r.id}" ${ok ? '' : 'disabled'}>${done ? '완료' : '만들기'}</button></div>`; }).join('');
}
$('bag').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.eat) consume(b.dataset.eat);
  if (b.dataset.make) { const r = RECIPES.find(r => r.id === b.dataset.make); if (!r || (r.can && !r.can()) || !Object.entries(r.need).every(([k, v]) => INV[k] >= v)) return; for (const [k, v] of Object.entries(r.need)) INV[k] -= v; r.make(); sfx.ding(); renderBag(); } });
const discovered = new Set();

// —— Loop ——
const _v = new THREE.Vector3(), _w = new THREE.Vector3();
const ss01 = x => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
let last = performance.now(), fpsT = 0, fpsN = 0, streamT = 0, hudT = 0;
stream(true);
function frame(now) {
  const dt = Math.min(.05, (now - last) / 1000); last = now; clock += dt; const t = clock;
  if (INTRO && INTRO.active && INTRO.tick(dt)) { requestAnimationFrame(frame); return; }
  if (started) { ATM.update(dt); const lb = ATM.label(); if (lb !== clkTxt) { clkTxt = lb; $('ssn').textContent = ATM.seasonLabel(); $('clk').textContent = ATM.timeLabel(); } }
  fpsN++; fpsT += dt; if (fpsT > .5) { $('fps').textContent = Math.round(fpsN / fpsT) + ' fps'; fpsN = 0; fpsT = 0; }

  // steering: the raft eases toward the stick, with drag and a slow turn
  let ix = S.inX, iz = S.inZ;
  if (keys.has('a') || keys.has('arrowleft')) ix -= 1; if (keys.has('d') || keys.has('arrowright')) ix += 1;
  if (keys.has('w') || keys.has('arrowup')) iz -= 1; if (keys.has('s') || keys.has('arrowdown')) iz += 1;
  if (keys.has('z')) YAW.a += dt * 1.6; if (keys.has('c')) YAW.a -= dt * 1.6;
  if (YAW.id === null) { YAW.a += YAW.v * dt; YAW.v *= Math.exp(-dt * 4); }
  const il = Math.hypot(ix, iz); if (il > 1) { ix /= il; iz /= il; }
  const rawX = ix;
  { const c = Math.cos(YAW.a), s2 = Math.sin(YAW.a), rx = ix * c + iz * s2, rz = -ix * s2 + iz * c; ix = rx; iz = rz; }   // stick is relative to the view
  if (!started || SV) ix = iz = 0;
  mode += ((sailing ? 1 : 0) - mode) * Math.min(1, dt * 1.6);
  // wind (slowly veering) and ocean currents (a smooth field): both push the raft unless it is at anchor
  const wa = windAngle(t), cur = currentAt(S.x, S.z), onFoot = ctrl === 'foot';
  const wf = .35 + .65 * (.5 + .5 * Math.cos(S.hd - wa));                       // running before the wind is fast, beating into it slow
  const MAX = 1.7 + mode * 10.5 * wf, acc = Math.min(1, dt * (.8 - mode * .35)), rix = onFoot ? 0 : ix, riz = onFoot ? 0 : iz;
  S.vx += (rix * MAX - S.vx) * (onFoot ? Math.min(1, dt * 2) : acc); S.vz += (riz * MAX - S.vz) * (onFoot ? Math.min(1, dt * 2) : acc);
  { const px = S.x, pz = S.z, dk = onFoot || !started ? 0 : 1;
    S.x += (S.vx + (cur.x + Math.sin(wa) * .12) * dk) * dt; S.z += (S.vz + (cur.z + Math.cos(wa) * .12) * dk) * dt;
    if (raftHits(S.x, S.z, px, pz)) {                                             // the raft can't climb onto land: slide along the shore
      if (!raftHits(S.x, pz, px, pz)) { S.z = pz; S.vz *= -.15; } else if (!raftHits(px, S.z, px, pz)) { S.x = px; S.vx *= -.15; } else { S.x = px; S.z = pz; S.vx *= -.15; S.vz *= -.15; }
      if (Math.hypot(S.vx, S.vz) > 2.5 && t - (S.bump || 0) > 1.2) { S.bump = t; sfx.burst(.3, 300, 120, .6); toast('쿵! 얕은 바다'); } } }
  if (started && !onFoot) worldLimits(t, dt);
  const sp = Math.hypot(S.vx, S.vz);
  let turn = 0;
  if (sp > .4 && !onFoot) { const want = Math.atan2(S.vx, S.vz); let d = want - S.hd; d = Math.atan2(Math.sin(d), Math.cos(d)); turn = d * Math.min(1, dt * .8); S.hd += turn; }
  // walking: deck, sand, shallows (up to the knees), never deep water or through trees and walls
  if (onFoot) {
    const swim = !onRaftAt(F.x, F.z) && groundAt(F.x, F.z).h < -.7, spd = swim ? 1.5 : 3.1; F.swim = swim; F.vx += (ix * spd - F.vx) * Math.min(1, dt * 9); F.vz += (iz * spd - F.vz) * Math.min(1, dt * 9);
    const nx = F.x + F.vx * dt, nz = F.z + F.vz * dt;
    if (canStand(nx, nz)) { F.x = nx; F.z = nz; } else if (canStand(nx, F.z)) F.x = nx; else if (canStand(F.x, nz)) F.z = nz;
    F.walk = Math.hypot(F.vx, F.vz); if (rawX < -.2) F.flip = -1; else if (rawX > .2) F.flip = 1;
  }
  S.turn = (S.turn || 0) + (turn / Math.max(dt, 1e-3) - (S.turn || 0)) * Math.min(1, dt * 3);
  // a wave washes over the deck now and then: more often, from the bow, and further in when sailing fast
  if (started && t > W.next) {
    const fast = Math.min(1, sp / 10), r1 = h2(Math.floor(t * 10), 7, 31), r2 = h2(Math.floor(t * 10), 9, 32);
    W.t0 = t; W.peak = .35 + r1 * .75 + (r2 > .7 ? .6 : 0) + fast * .5;                  // about 1 in 3 reach the middle of the deck
    W.ang = fast > .3 ? (r2 - .5) * 1.4 : r2 * 6.283;                                     // local angle of the side it comes over
    W.next = t + (fast > .3 ? 2.5 + r1 * 3 : 6 + r1 * 6); W.splashed = false;
  }
  { const u = t - W.t0, rise = .55, hold = .35, fall = 1.8;
    W.lvl = u < 0 ? 0 : u < rise ? W.peak * ss01(u / rise) : u < rise + hold ? W.peak : u < rise + hold + fall ? W.peak * (1 - ss01((u - rise - hold) / fall)) : 0;
    W.wet = Math.max(W.wet - dt * .18, W.lvl);
    if (!W.splashed && u > .1 && u < 1) { W.splashed = true; _v.set(Math.sin(W.ang) * 1.6, 0, Math.cos(W.ang) * 1.6).applyAxisAngle(THREE.Object3D.DEFAULT_UP, S.hd); spray.burst(S.x + _v.x, S.z + _v.z, t, .6 + W.peak * .6); if (W.peak > .7) sfx.burst(.6, 1200, 300, .25 + W.peak * .2); }
    washU.t.value = t; washU.lvl.value = W.lvl; washU.wet.value = W.wet; washU.dir.value.set(Math.sin(W.ang), Math.cos(W.ang)); washU.lap.value = .07 + .05 * Math.sin(t * 1.7) + mode * .04; }
  streamT -= dt; if (streamT < 0) { stream(); streamT = .5; }
  if (buildQ.length) { const k = buildQ.shift(); if (!chunks.has(k)) { const [a, b] = k.split(':').map(Number); chunks.set(k, buildChunk(a, b)); refreshLists(); } }

  if (SV) surveyTick(t, dt);
  const bob = Math.sin(t * 1.7) * .05;
  const fastK = Math.min(1, sp / 11), dip = W.lvl * .045, pitchSea = Math.sin(t * 2.3) * .03 * fastK;
  raft.position.set(S.x, -.06 + bob - dip * .6 + Math.max(0, -Math.sin(t * 2.3)) * .05 * fastK, S.z);
  raft.rotation.set(Math.sin(t * 1.3 + .4) * .018 - fastK * .035 + pitchSea + dip * Math.cos(W.ang), S.hd,
    Math.sin(t * 1.1) * .014 + Math.max(-.09, Math.min(.09, -S.turn * .25 * mode)) - dip * Math.sin(W.ang));
  // bow spray when the raft slams into a swell at speed
  if (fastK > .55 && Math.sin(t * 2.3) < -.97 && t - (S.slam || 0) > 1) { S.slam = t; _v.set(0, 0, 1.8).applyAxisAngle(THREE.Object3D.DEFAULT_UP, S.hd); spray.burst(S.x + _v.x, S.z + _v.z, t, 1.1); }
  // camera: fixed high three-quarter view, trailing the raft a little
  const lead = .35 + mode * .25;
  const fxT = onFoot ? F.x : S.x + S.vx * lead, fzT = onFoot ? F.z : S.z + S.vz * lead;
  CT.x += (fxT - CT.x) * Math.min(1, dt * 3); CT.z += (fzT - CT.z) * Math.min(1, dt * 3); CT.y = (CT.y ?? 0) + ((onFoot ? Math.max(0, F.y) : 0) - (CT.y ?? 0)) * Math.min(1, dt * 3);
  const m = mode * mode * (3 - 2 * mode);
  { if (SV && SV.top) YAW.a += dt * .22; SVZ += ((SV && SV.top ? 1.55 : 1) - SVZ) * Math.min(1, dt * 1.5); const zk = (onFoot ? .82 : 1) * SVZ * (VIEW.fp ? 1 : VIEW.zoom), off = _v.set(2.4 * (1 - m) * zk, (6.2 + m * 13) * zk, (14.5 - m * 4.5) * zk).applyAxisAngle(THREE.Object3D.DEFAULT_UP, YAW.a);
    camera.position.set(CT.x + off.x, off.y + CT.y, CT.z + off.z);
    const look = _v.set(.5 * (1 - m), 1.8 * (1 - m), -3 + m * 1.8).applyAxisAngle(THREE.Object3D.DEFAULT_UP, YAW.a);
    camera.lookAt(CT.x + look.x, look.y + CT.y, CT.z + look.z);
    const fov0 = innerWidth / innerHeight < .8 ? 56 : 42, fov = fov0 + fastK * 5; if (Math.abs(camera.fov - fov) > .05) { camera.fov += (fov - camera.fov) * Math.min(1, dt * 2); camera.updateProjectionMatrix(); } }
  // sail: rises out of the deck, fills and flutters with speed
  rig.visible = mode > .02; rig.scale.set(1, Math.max(.02, ss01(mode)), 1); rig.rotation.y = Math.max(-.5, Math.min(.5, Math.atan2(Math.sin(wa - S.hd), Math.cos(wa - S.hd)) * .3 + S.turn * .6));
  oar.visible = mode > .3; oar.rotation.y = Math.max(-.5, Math.min(.5, S.turn * 1.4)) + Math.sin(t * 1.3) * .04;
  { const P = penGeo.attributes.position, wk = .4 + Math.min(1, sp / 8);
    for (let i = 0; i < P.count; i++) { const x = penBase[i * 3]; P.setZ(i, Math.sin(t * (6 + wk * 6) - x * 9) * .07 * x * wk); } P.needsUpdate = true;
    pennant.rotation.y = wa - S.hd - rig.rotation.y - Math.PI / 2; }
  { const P = sailGeo.attributes.position, fillK = Math.min(1, sp / 8);
    for (let i = 0; i < P.count; i++) { const x = sailBase[i * 3], y = sailBase[i * 3 + 1], u = x / .95, v = -y / 2.2;
      P.setZ(i, (1 - u * u) * (.15 + .4 * fillK) * Math.sin(Math.PI * Math.min(1, v + .1)) + Math.sin(t * 9 + x * 3 + y * 2) * .03 * (1 - fillK * .6)); }
    P.needsUpdate = true; sailGeo.computeVertexNormals(); }
  if (VIEW.fp && !(SV && SV.ph !== 'up')) { const hp = hero.root.position, ey = hp.y + 1.42 - .6 * hero.sit, cp = Math.cos(VIEW.pitch);
    camera.position.set(hp.x, ey, hp.z); camera.lookAt(hp.x - Math.sin(YAW.a) * cp, ey + Math.sin(VIEW.pitch), hp.z - Math.cos(YAW.a) * cp);
    const fv = Math.max(22, Math.min(95, 70 / VIEW.zoom)); if (Math.abs(camera.fov - fv) > .05) { camera.fov = fv; camera.updateProjectionMatrix(); } }
  hero.mesh.visible = !VIEW.fp;
  SK.mesh.position.copy(camera.position);
  { const d = key.userData.dir; if (d) key.position.set(CT.x + d.x * 45, Math.max(d.y * 45, 16), CT.z + d.z * 45); else key.position.set(CT.x - 25, 30, CT.z - 30); } key.target.position.set(CT.x, 0, CT.z);
  { const fx2 = Math.sin(YAW.a), fz2 = Math.cos(YAW.a); front.position.set(CT.x + fx2 * 30 + fz2 * 12, 18, CT.z + fz2 * 30 - fx2 * 12); front.target.position.set(CT.x, 0, CT.z); }

  // sea follows (its pattern is in world space, so it never repeats or slides)
  SEA.mesh.position.set(Math.round(CT.x), 0, Math.round(CT.z));
  starsM.position.copy(camera.position); starsM.material.uniforms.t.value = t;
  SEA.u.t.value = t; SEA.u.camPos.value.copy(camera.position); SEA.u.fogColor.value.copy(scene.fog.color); SEA.u.fogDensity.value = scene.fog.density;
  { const rr = raftRect(); _v.set(rr.cx, 0, rr.cz).applyAxisAngle(THREE.Object3D.DEFAULT_UP, S.hd); SEA.u.rp.value.set(S.x + _v.x, 0, S.z + _v.z); } SEA.u.ra.value = S.hd;
  if (sp > .3) SEA.u.vd.value.set(S.vx / sp, S.vz / sp); SEA.u.spd.value = Math.min(1, Math.max(0, (sp - 2.5) / 6));

  // lantern + hero
  const sw = Math.sin(t * 2.1) * (.04 + fastK * .08) + S.turn * .3 * mode; lampBox.position.set(.7 + sw, 1.82 - Math.abs(sw) * .3, -1.15 + Math.cos(t * 1.7) * .03 + fastK * .08); lampG.position.copy(lampBox.position);
  const fk = flick(t, 2); lampBox.getWorldPosition(_w);
  lampL.position.copy(_w).addScaledVector(_v.copy(camera.position).sub(_w).setY(0).normalize(), .45); lampL.intensity = 6 * fk; lampG.material.opacity = .75 + .25 * fk;
  const om = ss01(mode); _v.set(-.07 * om, .04, .1 - om * .65).applyAxisAngle(THREE.Object3D.DEFAULT_UP, S.hd);   // 표류: 갑판 가운데 앉기 · 항해: 돛대 옆에 서기
  if (onFoot && F.swim && F.walk > .3 && Math.floor(t * 6) !== Math.floor((t - dt) * 6)) { const i = wake.i++ % 80; wake.x[i] = F.x; wake.z[i] = F.z; wake.b[i] = t; }
  if (onFoot) { const onR = onRaftAt(F.x, F.z); F.y = SV && SV.top ? SV.y : onR ? raft.position.y + .08 : F.swim ? -.78 + Math.sin(t * 2.2) * .05 : Math.max(groundAt(F.x, F.z).h, -.62); /* swimming: only head and shoulders above water */ hero.root.position.set(F.x, F.y + (F.walk > .3 ? Math.abs(Math.sin(t * 9)) * .04 : 0), F.z); }
  else { hero.root.position.set(S.x + _v.x, -.06 + bob + .04, S.z + _v.z); F.x = hero.root.position.x; F.z = hero.root.position.z; }
  const nt = clock - N.t0;
  let f = onFoot && F.walk > .3 ? (Math.floor(t * 9) % 2 ? 'idle1' : 'idle0') : sp > 1 ? (Math.floor(t * 4) % 2 ? 'idle1' : 'idle0') : (Math.floor(t * 1.6) % 2 ? 'idle1' : 'idle0');
  if (N.st === 'fly') f = nt < .12 ? 'wind' : nt < .3 ? 'throw' : 'follow'; else if (N.st !== 'idle') f = 'follow';
  const rowing = !onFoot && N.st === 'idle' && mode < .5, sailPose = !onFoot && N.st === 'idle' && mode >= .5;
  if (rowing) f = 'row'; else if (sailPose) f = 'sail';
  hero.frame(f); hero.walk = onFoot ? F.walk : 0; hero.rowT = t;
  { const hp = hero.root.position; let want;   // 3D 후프가 바라볼 방향: 그물 던지는 곳 > 걷는 방향 > 항해 중엔 뱃머리 > 그 밖엔 카메라 쪽 3/4
    if (N.st !== 'idle') want = Math.atan2(N.to.x - hp.x, N.to.z - hp.z);
    else if (onFoot && F.walk > .3) want = Math.atan2(F.vx, F.vz);
    else if (onFoot) want = hero.heading;
    else if (mode > .5 || rowing) want = S.hd;
    else want = YAW.a + .55;
    hero.update(dt, want, t);
    for (const w of rowOars) { const on = rowing && hero.sit > .5; w.visible = w.userData.post.visible = on; if (!on) continue; const rc = hero.reach, sd = w.userData.sd;
      w.rotation.y = sd * (rc - .5) * .23; w.rotation.z = sd * Math.max(0, Math.cos(t * 2.2)) * .1; } }
  fill.position.set(hero.root.position.x + .5, 1.6, hero.root.position.z + 2.2);
  sprouts.forEach((s, i) => { s.rotation.z = Math.sin(t * 2 + i) * .06; });

  // debris bob, nearest in reach, marker
  nearest = null; let nd = 9;
  for (const it of items) {
    if (!it.alive || it === N.it) continue;
    it.m.position.set(it.x + Math.sin(t * .3 + it.ph) * .6, (it.type === 'plank' ? -.02 : it.type === 'crate' ? -.3 : -.28) + Math.sin(t * 2 + it.ph) * .05, it.z + Math.cos(t * .25 + it.ph) * .6);
    it.m.rotation.set(Math.sin(t * 1.3 + it.ph) * .1, it.ph + t * .05, Math.cos(t * 1.7 + it.ph) * .08);
    const d = Math.hypot(it.m.position.x - hero.root.position.x, it.m.position.z - hero.root.position.z); if (d < nd && (!onFoot || onRaftAt(F.x, F.z))) { nd = d; nearest = it; }
  }
  for (const c of chunks.values()) for (const it of c.list) if (it.face) it.face.lookAt(camera.position.x, it.face.position.y, camera.position.z);
  marker.visible = !!nearest && N.st === 'idle';
  if (nearest) marker.position.set(nearest.m.position.x, 1.1 + Math.abs(Math.sin(t * 4)) * .25, nearest.m.position.z);
  $('netbtn').classList.toggle('ready', !!nearest && N.st === 'idle' && !sailing);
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
  rangeRing.position.set(hero.root.position.x, .04, hero.root.position.z); { const f = clock - ringFlash; rangeRing.material.color.set(f < 1.2 ? '#ff7a66' : '#ffd88a'); rangeRing.material.opacity = f < 1.2 ? .5 * (1 - f / 1.2) : (N.st === 'fly' ? .12 : 0); }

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
  const lights = [{ p: _w.copy(lampBox.getWorldPosition(new THREE.Vector3())), c: new THREE.Color('#ffa850'), i: .6 * fk }];
  for (const I of islets) if (I.lh && I.lh.on) { const lt = I.lh.big ? WRLD.litT[I.I.big - 1] : 1, a = t * .6 + I.lh.ph, dir = _v.set(Math.cos(a), -.03, Math.sin(a)); const side = I.lh.bm.userData.aim(I.lh.p, dir, camera); I.lh.bm.material.uniforms.k.value = (I.lh.big ? .6 : .45) * Math.pow(side, 1.5) * lt; I.lh.bm.material.uniforms.t.value = t; I.lh.vane.rotation.y = wa - Math.PI / 2; if (lights.length < 6 && Math.hypot(I.lh.p.x - CT.x, I.lh.p.z - CT.z) > 30) lights.push({ p: I.lh.p, c: new THREE.Color('#fff0c8'), i: .3 * lt }); }
  SEA.setLights(lights);
  { const near4 = islets.map(I => [I, Math.hypot(I.x - CT.x, I.z - CT.z) - I.r]).filter(a => a[1] < 60).sort((a, b) => a[1] - b[1]).slice(0, 4);
    SEA.u.isl.value.forEach((v, i) => { const e = near4[i]; if (!e) return v.set(0, 0, 0, 0); const I = e[0].I; v.set(I.x, I.z, I.R, 0); SEA.u.isp.value[i].set(I.ph[0], I.ph[1], I.ph[2], 0); });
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
    if (ST.food <= 0 || ST.water <= 0) ST.hp = Math.max(0, ST.hp - dt * .8); else if (ST.food > 30 && ST.water > 30) ST.hp = Math.min(100, ST.hp + dt * .3);
    if (ST.hp <= 0) { Object.assign(ST, { food: 50, water: 50, hp: 60 }); ctrl = 'raft'; toast('기절했어요… 뗏목에서 깨어났어요'); } }
  // crop and rain catcher
  if (CROP.st >= 1 && CROP.st < 4) { CROP.t += dt; if (CROP.t >= GROW) { CROP.t = 0; CROP.st++; if (CROP.st === 4) toast('감자가 다 자랐어요'); } }
  { const sc = [0, .45, .72, 1, 1.12][CROP.st]; sprouts.forEach((s2, i) => { s2.visible = CROP.st > 0; s2.scale.setScalar(sc); s2.material.color.set(CROP.st === 4 ? '#ffe6a0' : '#ffffff'); }); }
  if (CATCH.built && CATCH.water < 3) { CATCH.t += dt; if (CATCH.t > 40) { CATCH.t = 0; CATCH.water++; } }
  // context button, walk button, discovery
  hudT -= dt; if (hudT < 0) { hudT = .12;
    ACT = started ? pickAction() : null; const nb = $('netbtn'), lab = ACT ? `${ACT.label}<small>${ACT.sub}</small>` : '그물<small>가까운 표류물</small>';
    if (nb.innerHTML !== lab) nb.innerHTML = lab; nb.classList.toggle('ready', !!(ACT && ACT.ready)); nb.classList.toggle('off', !!(ACT && !ACT.run));
    const wb = $('walkbtn'), wl = ctrl === 'raft' ? '내려서 걷기' : '뗏목 조종', show = ctrl === 'raft' ? mode < .2 : onRaftAt(F.x, F.z);
    if (wb.textContent !== wl) wb.textContent = wl; wb.classList.toggle('hide', !show); $('sailbtn').classList.toggle('hide', ctrl === 'foot');
    for (const k of ['food', 'water', 'hp']) { const el = $('b-' + k); el.style.width = ST[k] + '%'; el.parentNode.classList.toggle('low', ST[k] < 25); }
    for (const I of islets) { const key2 = I.I.cx + ':' + I.I.cz; if (!discovered.has(key2) && Math.hypot(I.x - CT.x, I.z - CT.z) < I.r + 22) { discovered.add(key2); toast('새 섬 발견 · ' + I.I.name); } } }
  mapT -= dt; if (mapT < 0) { reveal(); drawMap(t); mapT = mapBig ? .05 : .15; }
  if (INTRO && INTRO.active) INTRO.post(camera, S);
  composer.render();
  requestAnimationFrame(frame);
}
// —— Map: fog of war in 20 m cells, islands from the same layout as the world, lighthouses spotted from afar ——
const MAPC = 20, seen = new Set(), lhSeen = new Set(), mapEl = $('map'), mctx = mapEl.getContext('2d');
let mapBig = false, mapT = 0;
const setMap = big => { mapBig = big; document.body.classList.toggle('mapbig', big); mapT = 0; };
let mapZ = 0; const MPPS = [3.4, 10, 40];   // the big chart: nearby sea, the region, the whole world
mapEl.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); if (mapBig) mapZ = (mapZ + 1) % 3; else setMap(true); });
$('mapback').addEventListener('pointerdown', e => { e.preventDefault(); setMap(false); });
const focus = () => ctrl === 'foot' ? F : S;
function reveal() {
  const S = focus(), R = 75, a0 = Math.floor((S.x - R) / MAPC), a1 = Math.floor((S.x + R) / MAPC), b0 = Math.floor((S.z - R) / MAPC), b1 = Math.floor((S.z + R) / MAPC);
  for (let a = a0; a <= a1; a++) for (let b = b0; b <= b1; b++) if (Math.hypot((a + .5) * MAPC - S.x, (b + .5) * MAPC - S.z) < R) seen.add(a + ':' + b);
  const cx = Math.floor(S.x / CH), cz = Math.floor(S.z / CH);
  for (let a = cx - 4; a <= cx + 4; a++) for (let b = cz - 4; b <= cz + 4; b++) { const I = isleAt(a, b); if (I && I.lh && Math.hypot(I.x - S.x, I.z - S.z) < (I.big && WRLD.lit.has(I.big - 1) ? 900 : I.big ? 450 : 330)) lhSeen.add(a + ':' + b); }
}
const cellSeen = (x, z) => seen.has(Math.floor(x / MAPC) + ':' + Math.floor(z / MAPC));
function drawMap(t) {
  const S = focus(), W = mapBig ? 240 : 96, mpp = mapBig ? MPPS[mapZ] : 1.5, g = mctx, RS = window.__raft;
  if (mapEl.width !== W) { mapEl.width = mapEl.height = W; }
  const X = x => Math.round((x - S.x) / mpp + W / 2), Y = z => Math.round((z - S.z) / mpp + W / 2), half = W / 2 * mpp;
  g.fillStyle = '#0a0818'; g.fillRect(0, 0, W, W);
  // explored water, a faint checker so it reads as pixel sea
  const a0 = Math.floor((S.x - half) / MAPC), a1 = Math.floor((S.x + half) / MAPC), b0 = Math.floor((S.z - half) / MAPC), b1 = Math.floor((S.z + half) / MAPC);
  const stv = Math.max(1, Math.ceil(2 * mpp / MAPC));
  for (let a = Math.floor(a0 / stv) * stv; a <= a1; a += stv) for (let b = Math.floor(b0 / stv) * stv; b <= b1; b += stv) if (seen.has(a + ':' + b) || (stv > 1 && seen.has((a + 1) + ':' + (b + 1)))) {
    g.fillStyle = (a + b) & 1 ? '#2a2452' : '#2d2758'; const x = X(a * MAPC), y = Y(b * MAPC); g.fillRect(x, y, Math.max(1, X((a + stv) * MAPC) - x), Math.max(1, Y((b + stv) * MAPC) - y)); }
  if (mapZ > 0 && mapBig) { g.strokeStyle = 'rgba(184,120,255,.5)'; g.lineWidth = 1; g.strokeRect(X(-WRLD.xMax) + .5, Y(WRLD.zN) + .5, X(WRLD.xMax) - X(-WRLD.xMax), Y(WRLD.zS) - Y(WRLD.zN)); }   // the edge of the world
  // islands and lighthouses
  const mapLabels = [];
  const c0 = Math.floor((S.x - half) / CH) - 1, c1 = Math.floor((S.x + half) / CH) + 1, d0 = Math.floor((S.z - half) / CH) - 1, d1 = Math.floor((S.z + half) / CH) + 1;
  for (let a = c0; a <= c1; a++) for (let b = d0; b <= d1; b++) { const I = isleAt(a, b); if (!I) continue; const known = cellSeen(I.x, I.z), lhk = I.lh && lhSeen.has(a + ':' + b);
    if (known && mapBig && mpp > 8) { g.fillStyle = I.goal ? '#9ad87a' : I.type === 'rocky' ? '#8a80a0' : I.type === 'atoll' ? '#d8c090' : '#5a9a50'; const x = X(I.x), y = Y(I.z), r = I.goal ? 3 : 1; g.fillRect(x - r, y - r, 2 * r + 1, 2 * r + 1); }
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
  // closed gates show as a storm bar once you have been close enough to see it
  for (let k = 1; k <= 7; k++) { if (gateAmt[k] > .9) continue; const gz = WRLD.gz[k], gy = Y(gz); if (gy < -3 || gy > W + 3) continue; g.fillStyle = 'rgba(184,120,255,.75)';
    for (let x = Math.floor((S.x - half) / MAPC) * MAPC; x < S.x + half; x += MAPC) if (cellSeen(x, gz)) { const px = X(x), pw = Math.max(1, X(x + MAPC) - px); g.fillRect(px, gy - (mapBig ? 1 : 0), pw, mapBig ? 3 : 2); } }
  // ocean currents on the big chart (explored water only)
  if (mapBig && mapZ === 0) { g.strokeStyle = 'rgba(150,200,255,.35)'; g.lineWidth = 1; const st = 60;
    for (let x = Math.floor((S.x - half) / st) * st; x < S.x + half; x += st) for (let z = Math.floor((S.z - half) / st) * st; z < S.z + half; z += st) { if (!cellSeen(x, z)) continue; const c = currentAt(x, z), L = 8 + Math.hypot(c.x, c.z) * 18, a = Math.atan2(c.z, c.x), px = X(x), pz = Y(z);
      g.beginPath(); g.moveTo(px - Math.cos(a) * L / 2, pz - Math.sin(a) * L / 2); g.lineTo(px + Math.cos(a) * L / 2, pz + Math.sin(a) * L / 2); g.lineTo(px + Math.cos(a - 2.6) * 3 + Math.cos(a) * L / 2, pz + Math.sin(a - 2.6) * 3 + Math.sin(a) * L / 2); g.stroke(); } }
  // floating debris you've seen
  const DC = { plank: '#c09a5c', crate: '#8c6034', barrel: '#9a9aa8' };
  for (const it of items) if (it.alive && cellSeen(it.m.position.x, it.m.position.z)) { g.fillStyle = DC[it.type]; g.fillRect(X(it.m.position.x) - 1, Y(it.m.position.z) - 1, 2, 2); }
  // where you started
  { const x = X(0), y = Y(0); if (x > -4 && x < W + 4 && y > -4 && y < W + 4) { g.fillStyle = '#ff6a5a'; for (let i = -2; i <= 2; i++) { g.fillRect(x + i, y + i, 1, 1); g.fillRect(x + i, y - i, 1, 1); } } }
  // what the camera looks at, then the raft as an arrow
  { const fx = -Math.sin(YAW.a), fz = -Math.cos(YAW.a), L = mapBig ? 34 : 20, x = W / 2, y = W / 2; g.fillStyle = 'rgba(255,230,180,.12)'; g.beginPath(); g.moveTo(x, y);
    for (const s2 of [-.5, .5]) { const c = Math.cos(s2), s3 = Math.sin(s2); g.lineTo(x + (fx * c - fz * s3) * L, y + (fx * s3 + fz * c) * L); } g.fill(); }
  if (ctrl === 'foot') { const rx = X(RS.x), ry = Y(RS.z); g.fillStyle = '#2a1408'; g.fillRect(rx - 3, ry - 3, 7, 7); g.fillStyle = '#a27a44'; g.fillRect(rx - 2, ry - 2, 5, 5);
    g.fillStyle = '#2a1408'; g.fillRect(W / 2 - 2, W / 2 - 2, 5, 5); g.fillStyle = '#ffe2a8'; g.fillRect(W / 2 - 1, W / 2 - 1, 3, 3); }
  else { const hx = Math.sin(S.hd), hz = Math.cos(S.hd), x = W / 2, y = W / 2, s2 = mapBig ? 7 : 5;
    g.fillStyle = '#2a1408'; g.beginPath(); g.moveTo(x + hx * (s2 + 1.5), y + hz * (s2 + 1.5)); g.lineTo(x - hx * s2 + hz * (s2 + 1), y - hz * s2 - hx * (s2 + 1)); g.lineTo(x - hx * s2 - hz * (s2 + 1), y - hz * s2 + hx * (s2 + 1)); g.fill();
    g.fillStyle = '#ffb45a'; g.beginPath(); g.moveTo(x + hx * s2, y + hz * s2); g.lineTo(x - hx * (s2 - 1) + hz * (s2 - 1), y - hz * (s2 - 1) - hx * (s2 - 1)); g.lineTo(x - hx * (s2 - 1) - hz * (s2 - 1), y - hz * (s2 - 1) + hx * (s2 - 1)); g.fill(); }
  g.fillStyle = '#f4ead8'; g.font = (mapBig ? 13 : 10) + 'px "Do Hyeon", sans-serif'; g.textAlign = 'center'; g.fillText('N', W - (mapBig ? 12 : 8), mapBig ? 16 : 12);
  { const wa = windAngle(t), cx = mapBig ? 18 : 11, cy = mapBig ? 18 : 11, L = mapBig ? 9 : 6, ux = Math.sin(wa), uz = Math.cos(wa);   // wind arrow, blowing toward
    g.strokeStyle = '#cfe4ff'; g.lineWidth = mapBig ? 2 : 1; g.beginPath(); g.moveTo(cx - ux * L, cy - uz * L); g.lineTo(cx + ux * L, cy + uz * L); g.stroke();
    g.fillStyle = '#cfe4ff'; g.beginPath(); g.moveTo(cx + ux * (L + 2), cy + uz * (L + 2)); g.lineTo(cx + ux * (L - 3) - uz * 3, cy + uz * (L - 3) + ux * 3); g.lineTo(cx + ux * (L - 3) + uz * 3, cy + uz * (L - 3) - ux * 3); g.fill();
    if (mapBig) { g.textAlign = 'left'; g.font = '11px "Do Hyeon", sans-serif'; g.fillText(dirName(wa + Math.PI) + '풍', 32, 22); } }
  if (mapBig) { const L = [100, 300, 1000][mapZ], px = Math.round(L / mpp); g.fillStyle = '#f4ead8'; g.fillRect(10, W - 12, px, 2); g.fillRect(10, W - 16, 1, 6); g.fillRect(10 + px, W - 16, 1, 6); g.textAlign = 'left'; g.font = '11px "Do Hyeon", sans-serif'; g.fillText(L >= 1000 ? '1km' : L + 'm', 14 + px, W - 9); }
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
  if (type === 'water') { dot('#3a5a8a', 4, 3, 8, 11); dot('#7aa8e0', 5, 5, 3, 6); dot('#2a1c10', 5, 1, 6, 2); }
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
const GATE_HINT = k => k < 7 ? LH_NAME[k - 1] + '을 밝혀야 길이 열려요' : '일곱 등대를 모두 밝혀야 길이 열려요';
function lightLH(I) {
  const i = I.big - 1; if (WRLD.lit.has(i)) return; WRLD.lit.add(i); save(); litBurst = 1;
  for (const it of islets) if (it.I === I) setLit(it.lh, true);
  sfx.burst(.9, 160, 900, 1.4); sfx.ding();
  toast(WRLD.lit.size >= 7 ? '일곱 빛이 모두 켜졌어요. 북쪽 바다가 길을 비켜요' : LH_NAME[i] + '이 켜졌어요 · ' + WRLD.lit.size + '/7');
}
window.__light = i => { const L = WRLD.lh[i]; lightLH(isleAt(Math.floor(L.x / CH), Math.floor(L.z / CH))); };   // debug / cheat hook
// the raft meets the gates and the edge of the world
function worldLimits(t, dt) {
  const gk = firstClosed();
  if (gk) { const gz = WRLD.gz[gk], lim = gz + 14, pen = gz + 150 - S.z;
    if (pen > 0) S.z += Math.min(1, pen / 150) ** 2 * 5 * dt;          // the storm leans on the raft before it stops it
    if (S.z < lim) { S.z = lim; if (S.vz < 0) S.vz *= -.25; if (t - (S.gT || 0) > 4) { S.gT = t; toast(GATE_NAME[gk] + ' · ' + GATE_HINT(gk)); sfx.burst(.35, 220, 90, .8); } } }
  const ex = WRLD.xMax; let hit = false;
  if (S.x > ex) { S.x = ex; S.vx = Math.min(0, S.vx); hit = true; } if (S.x < -ex) { S.x = -ex; S.vx = Math.max(0, S.vx); hit = true; }
  if (S.z > WRLD.zS) { S.z = WRLD.zS; S.vz = Math.min(0, S.vz); hit = true; } if (S.z < WRLD.zN) { S.z = WRLD.zN; S.vz = Math.max(0, S.vz); hit = true; }
  if (hit && t - (S.eT || 0) > 5) { S.eT = t; toast('바다의 끝이에요. 더는 갈 수 없어요'); }
}
function worldStep(t, dt) {
  for (let i = 0; i < 7; i++) { const g = WRLD.lit.has(i) ? 1 : 0; WRLD.litT[i] += (g - WRLD.litT[i]) * Math.min(1, dt * .3); if (Math.abs(g - WRLD.litT[i]) < .003) WRLD.litT[i] = g; }
  for (let k = 1; k <= 7; k++) { const o = gateOpen(k) ? 1 : 0; gateAmt[k] += (o - gateAmt[k]) * Math.min(1, dt * .35); if (Math.abs(o - gateAmt[k]) < .003) gateAmt[k] = o; }
  litBurst = Math.max(0, litBurst - dt * .4);
  const f = focus(), z0 = f.z, P = zoneParam(zoneF(z0)), L = lightAt(f.x, f.z), kk = .7 * L, e = edgeK(f.x, f.z), ZN = ATM.zone, ra = Math.min(1, dt * 1.2);
  const mixc = (c, arr) => { c.r += (arr[0] + (1 - arr[0]) * kk - c.r) * ra; c.g += (arr[1] + (1 - arr[1]) * kk - c.g) * ra; c.b += (arr[2] + (1 - arr[2]) * kk - c.b) * ra; };
  mixc(ZN.sky, P.sky); mixc(ZN.sea, P.sea);
  ZN.fog += (P.fog + (1 - P.fog) * kk + e * 1.3 - ZN.fog) * ra; ZN.sun += (P.sun + (1 - P.sun) * kk - e * .35 - ZN.sun) * ra;
  const st = P.storm * (1 - kk), pw = a => { const u = (t * .16 + a) % 1; return Math.pow(Math.max(0, 1 - u * 16), 2); };
  ZN.flash = Math.max(st * (pw(0) + pw(.43) * .7) * (.75 + .25 * Math.sin(t * 70)), litBurst * litBurst * .5);
  // the sea you are in
  const zi = zoneI(z0); if (zi !== zoneNow) { if (zoneNow >= 0 && started) toast('— ' + ZONE_NAME[zi] + ' —'); zoneNow = zi; $('zn').textContent = ZONE_NAME[zi]; }
  // islands rise as the water is pushed back; drowned islets come up
  for (const it of islets) { const I = it.I, lt = lightAt(I.x, I.z); I.lift = LIFT * lt + (I.sunk ? -I.dz * .9 * lt : 0); it.g.position.y = I.lift; if (it.lh) it.lh.p.y = it.lh.p0y + I.lift; }
  // the storm wall at the nearest closed gate
  let vk = 0; for (let k = 1; k <= 7; k++) if (gateAmt[k] < .995) { vk = k; break; }
  wall.update(t, camera.position, vk ? WRLD.gz[vk] : 0, vk ? gateAmt[vk] : 1, ZN.flash * (.4 + st * .6) + (vk ? .08 * Math.pow(Math.max(0, Math.sin(t * .9)), 40) : 0), !!vk && started);
  // compass and progress
  hudW -= dt; if (hudW <= 0) { hudW = .25; const nx = nextLH(), T = nx >= 0 ? WRLD.lh[nx] : WRLD.goal, dx = T.x - f.x, dz = T.z - f.z, d = Math.hypot(dx, dz);
    const fa = Math.atan2(-Math.sin(YAW.a), Math.cos(YAW.a)), ta = Math.atan2(dx, -dz);   // view direction (north = 0, clockwise) and the bearing to the light
    $('arr').style.transform = `rotate(${((ta - fa) * 57.2958).toFixed(0)}deg)`;
    $('nxt').textContent = (nx >= 0 ? LH_NAME[nx] : '마지막 뭍') + ' · ' + (d > 950 ? (d / 1000).toFixed(1) + 'km' : Math.round(d / 50) * 50 + 'm');
    $('dots').innerHTML = WRLD.lh.map((_, i) => `<b class="${WRLD.lit.has(i) ? 'on' : ''}"></b>`).join('') + `<span>${WRLD.lit.size}/7</span>`; }
  if (!ended && WRLD.lit.size >= 7 && Math.hypot(S.x - WRLD.goal.x, S.z - WRLD.goal.z) < WRLD.goal.R + 28) endGame();
}
function endGame() { ended = true; const d = document.createElement('div'); d.id = 'endcard';
  d.innerHTML = '<div><h2>마지막 뭍</h2><p>일곱 빛이 모두 켜지고, 바다가 길을 비켰어요.</p><p>이 배는 마침내 뭍에 닿았어요.</p><button>더 둘러보기</button></div>'; document.body.appendChild(d); d.querySelector('button').onclick = () => d.remove(); sfx.ding(); }

{ $('seedtxt').textContent = '시드 ' + WRLD.seed; const go = sd => { try { localStorage.setItem('drift-world', JSON.stringify({ seed: sd, lit: [] })); } catch (e) {} location.search = '?seed=' + sd + (location.search.includes('skipintro') ? '&skipintro' : ''); };
  $('seedgo').onclick = () => { const v = parseInt($('seedin').value, 10); if (!isNaN(v)) go(v); }; $('seednew').onclick = () => go(1 + Math.floor(Math.random() * 99998)); }
// —— Lighthouse survey (register the surrounding chart): climb to the gallery, a brush paints the map ——
const SURVEY_R = 420, charted = new Set(); let SV = null, SVZ = 1;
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
