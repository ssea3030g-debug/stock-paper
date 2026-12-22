// 도입부: 여명호가 미지의 자기장에 끌려 바다 행성에 부서져 내리는 과정, 그리고 120년 뒤의 뗏목.
// 게임과 같은 엔진·같은 도트 질감·같은 빛 번짐으로 그린다. 우주 장면은 자체 씬, 바다 장면(60초~)은 게임 본 씬을 그대로 쓴다.
// 글자는 화면 속 물건(창의 김, 계기판, 항해일지)과 마지막 제목뿐. 서술 자막은 없다.
import * as THREE from 'three';
import { PX, ramp, hex, h2, fbm, texOf, billboard, glow, radialTex, bayer } from './px.js';
import { mat, mesh, box } from './kit.js';
import { stars, particles, beamCard } from './fx.js';
import { makeCastaway } from './castaway.js';
// 여명호 모델(3MB)은 첫 화면을 막지 않도록 필요할 때 따로 불러온다
let shipP = null; export const loadShip = () => shipP || (shipP = import('./ship_data.js').then(m => m.default).catch(e => { shipP = null; throw e; }));
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), lerp = (a, b, t) => a + (b - a) * t;
const seg = (t, a, b) => clamp((t - a) / (b - a)), ss = t => { t = clamp(t); return t * t * (3 - 2 * t); };
const eio = t => { t = clamp(t); return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
const V = (x, y, z) => new THREE.Vector3(x, y, z); const _wp = new THREE.Vector3();
const DUR = 83;
// 장면 시각표
const T = { stars: 0, hull: 6, win: 16, con: 24, field: 28, cor: 32, eng: 36, pull: 40, log: 46, entry: 50.4, splash: 60, dawn: 68, title: 76 };
const LOG = [[46.4, '… 침로 이탈 2° → 9°'], [47.4, '… 항로 복구 불가'], [48.3, '… 통제 불능'], [49.0, '목적지 — 상실']];

export function createIntro(ctx) {
  const { renderer, camera, mainScene, getMuted, onEnd, main } = ctx;
  const I = { active: false, t: 0, freeze: null };
  let sc, comp, bloom, built = false, AC = null, master = null, t0 = 0, fallbackT = 0, clockFB = false, stall = 0;
  const $ = id => document.getElementById(id);
  const faceCam = r => { r.root.getWorldPosition(_wp); r.root.rotation.y = Math.atan2(camera.position.x - _wp.x, camera.position.z - _wp.z); };
  const shots = {};   // id → { group, update(u,t), cam(u) }

  // ───────── 씬 구성 (첫 탭 때 한 번) ─────────
  async function build() {
    sc = new THREE.Scene(); sc.background = new THREE.Color('#05040c');
    comp = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 })); comp.addPass(new RenderPass(sc, camera)); bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), .75, .65, .78); comp.addPass(bloom); comp.addPass(new OutputPass());
    I.resize(innerWidth, innerHeight, renderer.getPixelRatio());
    const sk = stars(900, 5, { px: 1.6 }); sc.add(sk); I.stars = sk;

    // ── 여명호: Sculta로 모델링한 일곱 조각 (ship_data.js). 창문 무늬만 게임 쪽에서 입힌다 ──
    // 패널 질감(중성 회색, 이음선·디더) — 모델 색을 곱해 쓴다. 거주 고리에만 작은 창 불빛.
    const panel = (win) => { const p = new PX(48, 48), em = new PX(48, 48), PR = ramp(['#6a6e7c', '#8a8e9c', '#a8acb8', '#c4c8d2', '#dfe2ea'], .3);
      p.fill((x, y) => { const cx = Math.floor(x / 24), cy = Math.floor(y / 24), tone = .5 + (h2(cx, cy, 21) - .5) * .12 + (fbm(x * .08, y * .08, 4, 2) - .5) * .1;   // 큰 판금 패널, 은은한 색조 차이
        let v = tone; if (x % 24 === 0 || y % 24 === 0) v -= .16; else if (x % 24 === 1 || y % 24 === 1) v += .05; return PR(v, x, y); });
      if (win) for (let r = 0; r < 4; r++) for (let c = 0; c < 6; c++) { const k = h2(c, r, 11); if (k < .3) continue; const x = c * 8 + 3, y = r * 12 + 5, col = k > .85 ? '#fff0c0' : '#ffbe60'; p.rect(x, y, 2, 2, hex(col)); em.rect(x, y, 2, 2, hex(col)); }
      return win ? mat(p.done(), { rough: .7, em: em.done(), emCol: '#ffffff', emI: 1.2 }) : mat(p.done(), { rough: .7 }); };
    const pm = new THREE.PMREMGenerator(renderer), shipEnv = pm.fromScene(new RoomEnvironment(), .04).texture; pm.dispose();
    const PM = { hull: panel(false), hab: panel(true) };
    // 금속 선체: 환경 반사 + 가장자리 푸른 림 라이트(행성빛)
    const shipMat = m => { m.metalness = .3; m.roughness = .5; m.envMap = shipEnv; m.envMapIntensity = .3;
      m.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb *= mix(.38, 1., clamp(normalize(vNormal).y * .6 + .5, 0., 1.));').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += vec3(.28, .42, .8) * .35 * pow(1. - clamp(dot(normalize(vNormal), normalize(vViewPosition)), 0., 1.), 3.);'); }; return m; }; PM.hull.userData.tile = 14; PM.hab.userData.tile = 9;
    PM.solar = mat((() => { const p = new PX(16, 16); p.fill((x, y) => x % 8 === 0 || y % 4 === 0 ? hex('#8a90b0') : hex((x + y) % 5 ? '#1a2a6a' : '#2a3e8a')); return p.done(); })(), { rough: .3 }); PM.solar.metalness = .4; PM.solar.userData.tile = 4;
    const LAMP = { lamp: new THREE.MeshBasicMaterial({ color: '#ffe8b8' }), red: new THREE.MeshBasicMaterial({ color: '#ff4a3a' }), green: new THREE.MeshBasicMaterial({ color: '#5aff7a' }) };
    I.lamps = LAMP;
    const SHIP_B64 = await loadShip();
    const bin = atob(SHIP_B64), buf = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
    const gltf = await new Promise((res, rej) => new GLTFLoader().parse(buf.buffer, '', res, rej));
    const ship = new THREE.Group(), mods = [], items = [[], [], [], [], [], [], []];
    const parts = []; gltf.scene.updateMatrixWorld(true); gltf.scene.traverse(o => { if (o.isMesh) parts.push(o); });
    for (const o of parts) { const nm = o.name || (o.parent && o.parent.name) || '', m = /^m(\d)/.exec(nm); if (!m) continue; const kind = nm.split('_').pop(); items[+m[1] - 1].push([o, kind]); }
    const tmp = new THREE.Box3();
    items.forEach((list, i) => {
      const g = new THREE.Group(); tmp.makeEmpty(); for (const [o] of list) tmp.expandByObject(o); const cx = (tmp.min.x + tmp.max.x) / 2; g.position.x = cx; ship.add(g); mods.push(g);
      for (const [o, kind] of list) {
        const geo = o.geometry.clone().applyMatrix4(o.matrixWorld); let me;
        if (kind === 'hull' || kind === 'dark' || kind === 'hab') { const mm = shipMat(PM[kind === 'hab' ? 'hab' : 'hull'].clone()); mm.color.copy(o.material.color); if (kind === 'dark') mm.color.multiplyScalar(.75); me = mesh(geo, mm, { cast: true, recv: true }); }
        else if (kind === 'glass' || (kind === 'glow' && i === 3)) {   // 중앙 구: 유리 외피 + 플라즈마 핵 + 자기 가둠 코일 (핵융합로)
          geo.computeBoundingSphere(); const bs = geo.boundingSphere, fu = I.fusion || (I.fusion = { mats: [], rings: [] });
          if (kind === 'glass') { const gm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.FrontSide,
              vertexShader: 'varying vec3 vN, vV; void main(){ vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position,1.); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
              fragmentShader: 'varying vec3 vN, vV; void main(){ float f = pow(1. - abs(dot(vN, vV)), 2.6); gl_FragColor = vec4(vec3(.25, .6, 1.) * (.05 + f * .9), 1.); }' });
            me = new THREE.Mesh(geo, gm); me.renderOrder = 2; }
          else { const pm = new THREE.ShaderMaterial({ uniforms: { t: { value: 0 } }, side: THREE.FrontSide,
              vertexShader: 'varying vec3 vN, vV, vP; void main(){ vP = position; vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position,1.); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
              fragmentShader: 'varying vec3 vN, vV, vP; uniform float t; float h(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); } float n(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(mix(h(i), h(i+vec3(1,0,0)), f.x), mix(h(i+vec3(0,1,0)), h(i+vec3(1,1,0)), f.x), f.y), mix(mix(h(i+vec3(0,0,1)), h(i+vec3(1,0,1)), f.x), mix(h(i+vec3(0,1,1)), h(i+vec3(1,1,1)), f.x), f.y), f.z); }'
                + ' void main(){ vec3 p = vP * .14; float a = n(p * 2. + vec3(t * .9, 0., t * .5)) * .55 + n(p * 5. - vec3(0., t * 1.4, 0.)) * .3 + n(p * 11. + t) * .15; float e = 1. - abs(dot(vN, vV)); vec3 c = mix(vec3(1., .35, .08), vec3(1., .85, .5), a); c = mix(c, vec3(1., 1., 1.), pow(a, 3.) * .3); c += vec3(.5, .7, 1.) * pow(e, 3.) * .35; gl_FragColor = vec4(c * .7, 1.); }' });
            me = new THREE.Mesh(geo, pm); fu.mats.push(pm);
            for (const [ax, rr, col] of [[0, 1.45, '#9ae8ff'], [1, 1.6, '#ffd890'], [2, 1.75, '#9ae8ff']]) { const rg = new THREE.Mesh(new THREE.TorusGeometry(bs.radius * rr, bs.radius * .05, 8, 64), new THREE.MeshBasicMaterial({ color: col }));
              rg.position.copy(bs.center); rg.userData.ax = ax; rg.userData.cx = cx; rg.position.x -= cx; fu.rings.push(rg); g.add(rg); } }
          if (kind === 'glass') geo.translate(0, 0, 0); }
        else if (kind === 'glow') me = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: '#8ae8ff' }));
        else if (LAMP[kind]) me = new THREE.Mesh(geo, LAMP[kind]);
        else if (kind === 'solar') { const mm = shipMat(PM.solar.clone()); mm.roughness = .25; me = mesh(geo, mm, { cast: true, recv: true }); }
        else { const mm = o.material.clone(); mm.flatShading = true; mm.needsUpdate = true; me = new THREE.Mesh(geo.index ? geo.toNonIndexed() : geo, mm); me.geometry.computeVertexNormals(); }
        me.geometry.translate(-cx, 0, 0); g.add(me);
      }
    });
    I.ship = ship; I.mods = mods; sc.add(ship);
    const lightRig = (g, k = 1, shadow = false) => { const d = new THREE.DirectionalLight('#fff2e0', 2.6 * k); d.position.set(-420, 420, 160);
      if (shadow) { d.castShadow = true; d.shadow.mapSize.set(2048, 2048); Object.assign(d.shadow.camera, { left: -420, right: 420, top: 200, bottom: -200, near: 100, far: 1400 }); d.shadow.bias = -.0004; d.shadow.normalBias = .6; }
      const d2 = new THREE.DirectionalLight('#6a7ad8', .3 * k); d2.position.set(300, -80, 500); g.add(d, d2, new THREE.HemisphereLight('#3a4a88', '#0a0a18', .07 * k)); };
    const spaceG = new THREE.Group(); sc.add(spaceG); lightRig(spaceG, 1, true); spaceG.add(ship);

    // ── 행성들 ──
    const planetTex = (cols, o = {}) => { const p = new PX(128, 64), R2 = ramp(cols, .3); p.fill((x, y) => { const b = o.bands ? Math.sin(y / 64 * o.bands + fbm(x * .05, y * .1, 7, 2) * 2) * .5 + .5 : fbm(x * .08, y * .16, o.seed || 1, 4); let v = b; if (o.clouds && fbm(x * .1 + 5, y * .2, 9, 3) > .56) v = .95; return R2(v, x, y); }); return texOf(p.done()); };
    const bluePlanet = r => { const g = new THREE.Group(); g.add(new THREE.Mesh(new THREE.SphereGeometry(r, 28, 16), new THREE.MeshStandardMaterial({ map: planetTex(['#10245a', '#1f4a9a', '#3a78c8', '#8ac8ee', '#f0f8ff'], { clouds: 1, seed: 2 }), roughness: 1 }))); const a = new THREE.Mesh(new THREE.SphereGeometry(r * 1.05, 24, 12), atmoM('#6aa8ff')); g.add(a); return g; };
    function atmoM(col, k = 1.2) { return new THREE.ShaderMaterial({ uniforms: { c: { value: new THREE.Color(col) }, k: { value: k } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.FrontSide,
      vertexShader: 'varying vec3 vN, vV; void main(){ vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position,1.); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'varying vec3 vN, vV; uniform vec3 c; uniform float k; void main(){ float f = pow(max(0., 1. - abs(dot(vN, vV))), 4.0); gl_FragColor = vec4(c * f * k, 1.); }' }); }

    // 1. 별밭 (장면 자체는 별만)
    shots.stars = { group: new THREE.Group(), update() {}, cam(u) { camera.position.set(0, 0, 0); camera.lookAt(0, .08 * u, -10); } };
    shots.log = { group: new THREE.Group(), update() {}, cam(u) { camera.position.set(0, 0, 0); camera.lookAt(0, 0, -10); } };
    // 2. 선체
    const shuttle = (() => { const g = new THREE.Group(); const b = new THREE.Mesh(new THREE.BoxGeometry(6, 2, 3), new THREE.MeshStandardMaterial({ color: '#8890b8', roughness: .7 })); g.add(b); const l1 = new THREE.Mesh(new THREE.BoxGeometry(.6, .6, .6), new THREE.MeshBasicMaterial({ color: '#ff5040' })); l1.position.set(-2.4, 1.3, 0); g.add(l1); const gl = glow('#9ad8ff', 6, 1); gl.position.set(3.4, 0, 0); g.add(gl); const pl = new THREE.PointLight('#cfe4ff', 80, 40, 1.6); pl.position.set(0, -2, 3); g.add(pl); return g; })();
    spaceG.add(shuttle);
    shots.hull = { group: spaceG, show: () => { spaceG.add(ship); ship.visible = true; ship.position.set(0, 0, 0); ship.scale.setScalar(1); ship.rotation.set(0, 0, 0); shuttle.visible = true; },
      update(u) { shuttle.position.set(-200 - u * 30, 20, 60); },
      cam(u) { const k = ss(u / 10), f = Math.pow(k, 1.6); camera.position.set(lerp(-292, 40, f), lerp(12, 250, f), lerp(92, 980, f)); camera.lookAt(lerp(-256, -10, k), lerp(-2, 0, k), 0); } };
    // 4. 외부: 자기장
    const rings = particles(700, (i, t, o) => { const j = i % 7, k = (i / 7 | 0) % 100, ph = ((t * .22 + j / 7) % 1); const x = 420 - ph * 560 + 0, r = 150 + (1 - ph) * 130 + j * 3, a = k / 100 * 6.283 + j * .7 + t * .3; o.x = x; o.y = Math.sin(a) * r * .8; o.z = Math.cos(a) * r; o.a = Math.sin(ph * 3.14) * (.5 + .5 * Math.sin(a * 5 + t * 2)) * .9; o.s = 2.2; o.r = .55 + .2 * j / 7; o.g = .25; o.b = 1; }, { scale: 1.4 });
    const fieldPlanet = bluePlanet(34); fieldPlanet.position.set(1100, 90, -700);
    const fieldG = new THREE.Group(); fieldG.add(rings, fieldPlanet);
    shots.field = { group: fieldG, spaceToo: true, show() { spaceG.add(ship); ship.visible = true; ship.position.set(0, 0, 0); ship.scale.setScalar(1); },
      update(u, t) { rings.userData.update(t); ship.rotation.y = -.5 * ss(seg(u, 0, 4)); ship.position.y = -8 * u; },
      cam(u) { camera.position.set(lerp(-40, 40, u / 4), lerp(30, 56, u / 4), lerp(380, 450, u / 4)); camera.lookAt(110, -10, 0); } };
    // 8. 끌려 들어감: 가스 행성 + 푸른 위성
    const gasG = new THREE.Group(); lightRig(gasG, .9);
    const gas = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 28), new THREE.MeshStandardMaterial({ map: planetTex(['#5a2e18', '#a8602a', '#d89a58', '#f0d098', '#fff0c8'], { bands: 26 }), roughness: 1 })); gas.position.set(900, 120, -1500); gasG.add(gas);
    const ringGeo = new THREE.RingGeometry(1150, 1650, 96, 1); { const p = ringGeo.attributes.position, uv = ringGeo.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, (Math.hypot(p.getX(i), p.getY(i)) - 1150) / 500, .5); }
    const ringC = document.createElement('canvas'); ringC.width = 128; ringC.height = 2; { const g = ringC.getContext('2d'); for (let x = 0; x < 128; x++) { const a = (Math.sin(x * .6) * .5 + .5) * (Math.sin(x * 1.7 + 1) * .3 + .7) * (x < 6 || x > 120 ? .3 : 1) * (x % 17 < 2 ? 0 : 1); g.fillStyle = `rgba(${200 + x % 40},${160 + x % 30},110,${a})`; g.fillRect(x, 0, 1, 2); } }
    const ringM = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ map: texOf(ringC), transparent: true, side: THREE.DoubleSide, depthWrite: false })); ringM.rotation.x = -1.2; ringM.rotation.y = .15; ringM.position.copy(gas.position); gasG.add(ringM);
    const moon = bluePlanet(120); moon.position.set(-380, 200, -900); gasG.add(moon);
    const pull = particles(400, (i, t, o) => { const k = i / 400, ph = (k + t * .08) % 1; const x = lerp(-120, -380, ph), y = lerp(-30, 200, ph * ph), z = lerp(-500, -900, ph); o.x = x + Math.sin(k * 40 + t) * 16 * (1 - ph); o.y = y + Math.cos(k * 33) * 10 * (1 - ph); o.z = z; o.a = Math.sin(ph * 3.14) * .9; o.s = 2; o.r = .6; o.g = .3; o.b = 1; }, { scale: 1.3 }); gasG.add(pull);
    shots.pull = { group: gasG, show() { gasG.add(ship); ship.visible = true; }, update(u, t) { pull.userData.update(t); const p = eio(u / 6); ship.visible = true; ship.scale.setScalar(lerp(.2, .085, p)); ship.position.set(lerp(-90, -250, p), lerp(-40, 40, p), lerp(-500, -800, p)); ship.rotation.set(0, lerp(.2, -.5, p), lerp(.1, .5, p)); },
      cam(u) { camera.position.set(lerp(-180, -120, u / 6), lerp(20, 60, u / 6), lerp(-250, -140, u / 6)); camera.lookAt(150, 70, -1000); } };
    // 9. 대기권
    const entryG = new THREE.Group(); lightRig(entryG, .5);
    // the sea planet below: a deep ocean under spiralling cloud bands, lit from the sun's side, a thin blue sky at the limb and the warm glow of the burn on top
    const limbM = new THREE.ShaderMaterial({ uniforms: { sunW: { value: V(-420, 420, 160).normalize() } },
      vertexShader: 'varying vec3 vN, vV, vP; void main(){ vP = normalize(position); vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position,1.); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
      fragmentShader: `varying vec3 vN, vV, vP; uniform vec3 sunW;
        float h(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
        float n(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.-2.*f); return mix(mix(mix(h(i), h(i+vec3(1,0,0)), f.x), mix(h(i+vec3(0,1,0)), h(i+vec3(1,1,0)), f.x), f.y), mix(mix(h(i+vec3(0,0,1)), h(i+vec3(1,0,1)), f.x), mix(h(i+vec3(0,1,1)), h(i+vec3(1,1,1)), f.x), f.y), f.z); }
        float fbm(vec3 p){ float a = 0., w = .5; for (int i = 0; i < 6; i++) { a += n(p) * w; p = p * 2.03 + 1.7; w *= .5; } return a; }
        void main(){ vec3 p = vP; float lat = p.y;
          vec3 q = p * 26.; q.xz += vec2(sin(lat * 40.), cos(lat * 34.)) * .8;                 // banded, swirled weather
          float cl = fbm(q + fbm(q * .7) * 1.6); cl = smoothstep(.6, .8, cl) * .9; cl = floor(cl * 5. + .5) / 5.;
          float deep = fbm(p * 60.); vec3 sea = mix(vec3(.012, .05, .13), vec3(.03, .13, .28), deep);
          float L = clamp(dot(normalize(vP), sunW) * 1.4 + .25, 0., 1.);
          vec3 c = mix(sea * (.35 + .65 * L), vec3(.7, .75, .82) * (.2 + .6 * L), cl);
          float sp = pow(max(dot(reflect(-normalize(vV), normalize(vN)), normalize(vec3(-.35, .6, .7))), 0.), 40.) * (1. - cl);   // sun glint on open water
          c += vec3(1., .85, .6) * sp * .5;
          float r = pow(1. - abs(dot(normalize(vN), normalize(vV))), 2.6);
          c = mix(c, vec3(.25, .48, .9), r * .55);                                                  // air at the limb
          c += vec3(1., .42, .12) * pow(r, 5.) * .9;                                                // the burn lights the upper air
          gl_FragColor = vec4(c, 1.); }` });
    const limb = new THREE.Mesh(new THREE.SphereGeometry(5000, 128, 64), limbM); limb.position.set(0, -4940, -500); entryG.add(limb);
    const atmo = new THREE.Mesh(new THREE.SphereGeometry(5090, 96, 48), atmoM('#4a8cff', .5)); atmo.position.copy(limb.position); entryG.add(atmo);
    const atmo2 = new THREE.Mesh(new THREE.SphereGeometry(5200, 96, 48), atmoM('#ffa060', .22)); atmo2.position.copy(limb.position); entryG.add(atmo2);
    const fireL = new THREE.PointLight('#ff8a40', 4000, 900, 1.5); entryG.add(fireL);
    const PIECE = i => ({ v: V(46 + i * 7, -14 - (i % 3) * 8 - i * 2, (i - 3) * 9), w: V((h2(i, 1, 4) - .5) * .5, (h2(i, 2, 4) - .5) * .4, (h2(i, 3, 4) - .5) * .7) });
    const pieces = [0, 1, 2, 3, 4, 5, 6].map(PIECE); const base = [];
    const flame = particles(7 * 70 + 90, (n, t, o) => { const e = I.entryU ?? 0; if (n < 90) { const a = n / 90; const sp = I.entryHead; if (!sp || e >= 2.7) { o.a = 0; return; } const k = (e * 1.0 + a * 3.0); o.x = sp.x - 60 - a * 90 + (h2(n, 1) - .5) * 20; o.y = sp.y + 20 + a * 38 + (h2(n, 2) - .5) * 20; o.z = sp.z + (h2(n, 3) - .5) * 26; o.a = e < 2.7 ? (1 - a) : 0; o.s = 11 * (1 - a * .6); o.r = 1; o.g = .5 - a * .3; o.b = .12; return; }
      const j = n - 90, pi = j / 70 | 0, a = (j % 70) / 70, m = I.mods[pi]; if (e < 2.7 || !m) { o.a = 0; return; } o.x = m.position.x - a * 120 * (.5 + pieces[pi].v.x / 80) + (h2(n, 1, 2) - .5) * 14; o.y = m.position.y + 18 + a * 60 + (h2(n, 2, 2) - .5) * 14; o.z = m.position.z + (h2(n, 3, 2) - .5) * 14; o.a = (1 - a) * .95; o.s = 9 * (1 - a * .5); o.r = 1; o.g = .55 - a * .35; o.b = .1; }, { scale: 3 });
    entryG.add(flame);
    shots.entry = { group: entryG, show() { entryG.add(ship); ship.visible = true; ship.scale.setScalar(1.1); I.mods.forEach((m, i) => { m.userData.p0 = m.position.clone(); }); },
      update(u, t) { I.entryU = u; if (u < 2.7) { const k = u / 2.7; ship.position.set(lerp(-420, -20, k), lerp(330, 160, k), -300); ship.rotation.set(0, 0, -.28); I.entryHead = ship.position.clone().add(V(150, 0, 0)); I.mods.forEach((m, i) => { m.position.copy(m.userData.p0); m.rotation.set(0, 0, 0); }); fireL.position.copy(ship.position).add(V(60, -10, 120)); }
        else { const k = u - 2.7; I.mods.forEach((m, i) => { const p = pieces[i]; m.position.copy(m.userData.p0).addScaledVector(p.v, k * 2.4); m.position.y += -k * k * 6; m.rotation.set(p.w.x * k, p.w.y * k, p.w.z * k); }); fireL.position.copy(ship.position).add(V(60 + k * 80, -k * 40, 160)); }
        flame.userData.update(t); const sh = u > 2.7 ? Math.max(0, 1 - (u - 2.7) / 5) : 0; I.shake = sh; },
      cam(u) { const sh = I.shake || 0; camera.position.set((Math.sin(u * 61) * 3 + Math.sin(u * 37)) * sh * 2.5, 330 + Math.sin(u * 53) * 2 * sh, 520); camera.lookAt(0, 150 + (u > 2.7 ? -u * 3 : 0), -100); } };

    // 3. 창가: 우주선 안
    const winG = new THREE.Group(); winG.position.set(5000, 0, 0); { const d = new THREE.DirectionalLight('#a8c4ff', 1.2); d.position.set(0, 3, -6); winG.add(d, new THREE.HemisphereLight('#4a5a9a', '#0a0818', .7)); }
    const wallM = mat((() => { const p = new PX(32, 32), R3 = ramp(['#10122a', '#1a1e40', '#262c58', '#363e70'], .3); p.fill((x, y) => R3(.35 + .2 * (x % 16 === 0 || y % 16 === 0 ? -1 : 0) + fbm(x * .2, y * .2, 4, 2) * .3, x, y)); return p.done(); })(), { rough: 1 });
    const room = [[10, .3, 8, 0, -.15, 0], [10, 4.4, .3, 0, 2.2, 4.15], [.3, 4.4, 8, -5, 2.2, 0], [.3, 4.4, 8, 5, 2.2, 0], [10, .3, 8, 0, 4.35, 0], [10, 1.0, .3, 0, .5, -4], [10, 1.0, .3, 0, 4.0, -4], [2.4, 3, .3, -3.8, 2.2, -4], [2.4, 3, .3, 3.8, 2.2, -4]];
    wallM.side = THREE.DoubleSide; wallM.userData.tile = 2; for (const [w, h, d, x, y, z] of room) { const b = mesh(new THREE.BoxGeometry(w, h, d), wallM); b.position.set(x, y, z); winG.add(b); }
    { const fm = new THREE.MeshStandardMaterial({ color: '#5a6490', roughness: .6 }); for (const [w, h, d, x, y] of [[5.2, .16, .3, 0, 1.45], [5.2, .16, .3, 0, 3.55], [.16, 2.3, .3, -2.5, 2.5], [.16, 2.3, .3, 2.5, 2.5], [.12, 2.2, .2, 0, 2.5]]) { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), fm); b.position.set(x, y, -3.85); winG.add(b); } }
    const winPlanet = bluePlanet(9); winPlanet.position.set(4.2, 3.2, -70); winG.add(winPlanet);
    const planetKey = new THREE.DirectionalLight('#fff0e0', 2.2); planetKey.position.set(-60, 40, 20); winG.add(planetKey);
    const hw = makeCastaway(); hw.root.position.set(-1.2, 0, -2.6); winG.add(hw.root);
    const tag = new THREE.Mesh(new THREE.PlaneGeometry(.075, .1), new THREE.MeshBasicMaterial({ color: '#ffd25a' })); tag.position.set(-1.12, .98, -2.54); winG.add(tag); const tg = glow('#ffd25a', .5, .9); tg.position.set(-1.12, .98, -2.5); winG.add(tg);
    const fillW = new THREE.PointLight('#9ab4ff', 6, 8, 1.8); fillW.position.set(-1.2, 1.7, -.4); winG.add(fillW);
    shots.win = { group: winG,
      update(u, t) {
        const pose = u > 3.2 && u < 6.2 ? 'follow' : (u % 2.6 < .12 ? 'blink' : (u * .8 | 0) % 2 ? 'idle1' : 'idle0');
        hw.frame(pose); hw.update(.016, Math.PI * .78, t); winPlanet.rotation.y = u * .02; },
      cam(u) { camera.position.set(5000 + .3 - u * .015, 1.6, 2.5 - u * .05); camera.lookAt(5000 - .1, 1.8, -3); } };
    // 5. 계기판
    const conG = new THREE.Group(); conG.position.set(7000, 0, 0); { conG.add(new THREE.HemisphereLight('#3a4a8a', '#0a0818', .8)); }
    const conC = document.createElement('canvas'); conC.width = 200; conC.height = 110; const cg = conC.getContext('2d'), conT = texOf(conC);
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 1.98), new THREE.MeshBasicMaterial({ map: conT })); scr.position.set(0, 1.5, 0); conG.add(scr);
    const frame3 = new THREE.Mesh(new THREE.BoxGeometry(4.1, 2.5, .3), wallM); frame3.position.set(0, 1.5, -.2); conG.add(frame3);
    const desk = new THREE.Mesh(new THREE.BoxGeometry(5, .5, 1.4), wallM); desk.position.set(0, .3, .5); conG.add(desk);
    const warnL = new THREE.PointLight('#ff3a2a', 0, 6, 1.6); warnL.position.set(0, 2.2, 1.2); conG.add(warnL);
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(.2, .2, .2), new THREE.MeshBasicMaterial({ color: '#ff3a2a' })); lamp.position.set(1.7, 2.9, .1); conG.add(lamp);
    shots.con = { group: conG, update(u, t) {
      const stage = u < 1.3 ? 0 : u < 2.6 ? 1 : 2, vals = ['0.1', '0.4', '2.0'], ang = stage === 0 ? .1 : stage === 1 ? lerp(.1, .4, ss(seg(u, 1.3, 1.5))) : lerp(.4, 2.4, ss(seg(u, 2.6, 2.9)));
      cg.imageSmoothingEnabled = false; cg.fillStyle = '#080a1c'; cg.fillRect(0, 0, 200, 110); cg.strokeStyle = '#3a4a8a'; cg.strokeRect(2.5, 2.5, 195, 105);
      cg.fillStyle = '#0e1430'; cg.beginPath(); cg.arc(56, 60, 42, 0, 6.3); cg.fill(); cg.strokeStyle = '#6a7ab8'; cg.lineWidth = 2; cg.stroke();
      for (let i = -6; i <= 6; i++) { const a = -Math.PI / 2 + i * .22, c = Math.cos(a), s = Math.sin(a); cg.strokeStyle = i > 3 ? '#ff5a4a' : '#c0c6e0'; cg.lineWidth = 1; cg.beginPath(); cg.moveTo(56 + c * 34, 60 + s * 34); cg.lineTo(56 + c * 40, 60 + s * 40); cg.stroke(); }
      const a = -Math.PI / 2 + ang * .33 + Math.sin(u * 40) * .015 * (stage + 1); cg.strokeStyle = '#ffc76a'; cg.lineWidth = 2; cg.beginPath(); cg.moveTo(56, 60); cg.lineTo(56 + Math.cos(a) * 34, 60 + Math.sin(a) * 34); cg.stroke();
      cg.font = '11px "Do Hyeon", sans-serif'; cg.fillStyle = '#c0c6e0'; cg.fillText('침로', 116, 22); cg.fillStyle = stage === 2 && (u * 4 | 0) % 2 ? '#ff7a5a' : '#c0c6e0'; cg.fillText('이탈', 146, 22);
      cg.font = '38px "Do Hyeon", sans-serif'; cg.fillStyle = stage === 2 ? '#ff7a5a' : '#ffc76a'; cg.fillText(vals[stage] + '°', 112, 68);
      for (let i = 0; i < 3; i++) { cg.fillStyle = i <= stage ? (i === 2 ? '#d8333a' : '#ffc76a') : '#1a2040'; cg.fillRect(114 + i * 26, 84, 20, 6); }
      conT.needsUpdate = true; const on = stage === 2 && (u * 6 | 0) % 2; warnL.intensity = on ? 22 : 0; lamp.material.color.set(on ? '#ff6a50' : '#4a0e1a'); },
      cam(u) { camera.position.set(7000 + Math.sin(u * 1.3) * .05, 1.7 + Math.sin(u * .9) * .03, 4.6 - u * .15); camera.lookAt(7000, 1.5, 0); } };
    // 6. 복도 (경보)
    const corG = new THREE.Group(); corG.position.set(9000, 0, 0);
    const corM = mat((() => { const p = new PX(32, 32), R4 = ramp(['#3a1a26', '#5a2638', '#7a3448', '#a85468'], .3); p.fill((x, y) => R4(.3 + (x % 16 < 1 || y % 16 < 1 ? -.2 : 0) + fbm(x * .3, y * .3, 8, 2) * .3, x, y)); return p.done(); })(), { rough: .8 }); corM.side = THREE.BackSide;
    corM.userData.tile = 2; const tun = mesh(new THREE.BoxGeometry(4, 3.2, 160), corM); tun.position.set(0, 1.6, -60); corG.add(tun); corG.add(new THREE.AmbientLight('#ff7a6a', .9));
     const corLights = []; for (let i = 0; i < 8; i++) { const l = new THREE.PointLight('#ff3a2a', 0, 12, 2); l.position.set(0, 2.6, -i * 9); corG.add(l); corLights.push(l); const st = new THREE.Mesh(new THREE.BoxGeometry(.6, .08, 2.4), new THREE.MeshBasicMaterial({ color: '#ff7a5a' })); st.position.set(0, 3.15, -i * 9); st.userData.i = i; corG.add(st); }
    for (let i = 0; i < 12; i++) for (const sd of [-1, 1]) { const z = -5 - i * 7; const d = new THREE.Mesh(new THREE.BoxGeometry(.12, 2.4, 1.5), new THREE.MeshStandardMaterial({ color: '#3a4268', roughness: .6 })); d.position.set(sd * 1.93, 1.2, z); corG.add(d); const fr = new THREE.Mesh(new THREE.BoxGeometry(.16, 2.6, .12), new THREE.MeshStandardMaterial({ color: '#8890b8', roughness: .5 })); fr.position.set(sd * 1.92, 1.3, z + .8); corG.add(fr); const fr2 = fr.clone(); fr2.position.z = z - .8; corG.add(fr2); }
    const runners = [0, 1, 2, 3].map(i => { const r = makeCastaway(); r.tint('#030208'); r.root.scale.setScalar(1.12); r.walk = 2; corG.add(r.root); return r; });
    shots.cor = { group: corG, update(u, t) { const pul = .5 + .5 * Math.sin(u * 7); corLights.forEach((l, i) => l.intensity = (pul > .35 ? 14 : 2.5) * (i % 2 ? .8 : 1)); corG.children.forEach(c => { if (c.userData.i !== undefined) c.material.color.set(pul > .35 ? '#ff8a6a' : '#7a1a2a'); });
        runners.forEach((r, i) => { r.root.position.set((i % 2 ? .6 : -.6) * (i > 1 ? 1 : .6), 0, -9.5 - i * 2.1 - u * 5.6 + Math.sin(u * 3 + i) * .1 + 0); r.frame('idle0'); r.update(.03, Math.PI, t + i); }); },
      cam(u) { camera.position.set(9000 + Math.sin(u * 2) * .05, 1.55 + Math.sin(u * 8) * .03, -u * 6.6); camera.lookAt(9000, 1.5, -u * 6.6 - 10); } };
    // 7. 기관실
    const engG = new THREE.Group(); engG.position.set(11000, 0, 0);
    const grate = mat((() => { const p = new PX(32, 32); p.fill((x, y) => (x % 4 < 1 || y % 4 < 1) ? hex('#2a3248') : hex('#0a0e1a')); return p.done(); })(), { rough: .6 });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), grate); floor.rotation.x = -Math.PI / 2; floor.material.map.repeat.set(10, 10); floor.material.map.wrapS = floor.material.map.wrapT = THREE.RepeatWrapping; engG.add(floor);
    const core = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 2.0, 11, 16), new THREE.MeshBasicMaterial({ color: '#1a90b0' })); core.position.set(0, 5.5, -7); engG.add(core);
    for (let i = 0; i < 4; i++) { const r = new THREE.Mesh(new THREE.TorusGeometry(2.7, .35, 6, 18), new THREE.MeshStandardMaterial({ color: '#3a4a6a', roughness: .5, emissive: '#1a8aa0', emissiveIntensity: 1.2 })); r.rotation.x = Math.PI / 2; r.position.set(0, 1.6 + i * 2.8, -7); engG.add(r); }
    const coreG = glow('#4ad0e8', 9, .8); coreG.position.set(0, 5.5, -6); engG.add(coreG); const coreL = new THREE.PointLight('#5ad8f0', 55, 30, 1.6); coreL.position.set(0, 4, -5); engG.add(coreL); engG.add(new THREE.HemisphereLight('#203a5a', '#050810', .5));
    const steam = particles(120, (i, t, o) => { const k = ((t * .3 + h2(i, 1) * 3) % 1); o.x = (h2(i, 2) - .5) * 9; o.y = k * 9; o.z = -7 + (h2(i, 3) - .5) * 5 + 2; o.a = Math.sin(k * 3.14) * .1; o.s = 3; o.r = .5; o.g = .85; o.b = 1; }, { scale: 1.2, soft: 1 }); engG.add(steam);
    const gm = makeCastaway(); gm.tint('#05070c'); gm.root.scale.setScalar(.95); gm.root.position.set(-2.3, 0, -2.2); engG.add(gm.root);
    const lever = new THREE.Mesh(new THREE.BoxGeometry(.12, 2.2, .12), new THREE.MeshStandardMaterial({ color: '#8890b8' })); lever.position.set(-.9, 1.2, -2.3); engG.add(lever); const lt = new THREE.Mesh(new THREE.BoxGeometry(.4, .2, .2), new THREE.MeshBasicMaterial({ color: '#d8333a' })); lt.position.set(-.9, 2.4, -2.3); engG.add(lt);
    const shL = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshBasicMaterial({ color: '#000' })), shR = shL.clone(); camera.add(shL, shR); shL.visible = shR.visible = false;
    shots.eng = { group: engG, update(u, t) { steam.userData.update(t); gm.frame(u * 1.4 % 2 > 1 ? 'follow' : 'idle1'); gm.update(.03, Math.PI * .7, t); lever.rotation.z = Math.sin(u * 8) * .08; coreL.intensity = 52 + Math.sin(u * 11) * 10;
        const sh = seg(u, 3.4, 3.95), w = sh * 20; shL.visible = shR.visible = sh > 0; shL.position.set(-20 - 10 + w, 0, -1.2); shR.position.set(20 + 10 - w, 0, -1.2); },
      hide() { shL.visible = shR.visible = false; },
      cam(u) { camera.position.set(11000 + lerp(3.2, 1.2, u / 4), lerp(1.9, 1.7, u / 4), lerp(10, 5, eio(u / 4))); camera.lookAt(11000 - .6, 2.6, -5); } };
    camera.parent !== sc && sc.add(camera);

    built = true;
  }

  // ───────── 본 씬 장면 (바다): 낙하·물기둥, 120년 뒤의 뗏목 ─────────
  let seaFx = null, wreckG = null, lighthouse = null;
  function buildSea() {
    seaFx = new THREE.Group(); mainScene.add(seaFx);
    const TARGETS = [0, 1, 2, 3, 4, 5, 6].map(i => V(-64 + i * 21 + (h2(i, 1, 6) - .5) * 12, 0, -70 - (i % 3) * 22 - h2(i, 2, 6) * 24));
    const IMP = i => .9 + i * .38 + h2(i, 4, 6) * .15;
    const meteors = particles(7 * 40, (n, t, o) => { const i = n / 40 | 0, a = (n % 40) / 40, ti = IMP(i), u = I.splashU ?? 0, tau = u - a * .28, k = ti - tau; if (k < 0 || k > 1.0) { o.a = 0; return; } const p = TARGETS[i]; o.x = p.x + k * 70 + (h2(n, 1) - .5) * 1.2; o.y = k * 150; o.z = p.z - k * 12; o.a = (1 - a) * .9; o.s = 5.5 * (1 - a * .5); o.r = 1; o.g = .6 - a * .45; o.b = .12; }, { scale: 1.6 });
    const cols = particles(7 * 160, (n, t, o) => { const i = n / 160 | 0, j = n % 160, ti = IMP(i), k = (I.splashU ?? 0) - ti; if (k < 0 || k > 5) { o.a = 0; return; } const p = TARGETS[i], r = h2(j, 1, i), th = h2(j, 2, i) * 6.28, up = Math.min(1, k / .9), h = 26 * up * (1 - Math.min(1, Math.max(0, k - 1.2) / 3.6)) * (.4 + r * .8), sp = (r * 5 + 1) * up; o.x = p.x + Math.cos(th) * sp * (.3 + (1 - r) * .7) * (1 + k * .4); o.y = Math.max(.3, h - Math.max(0, k - 1.6) * Math.max(0, k - 1.6) * r * 3); o.z = p.z + Math.sin(th) * sp * .6 * (1 + k * .4); o.a = (1 - k / 5) * .8; o.s = 3 + r * 4.4 + k * 1.2; const sh = .72 + .28 * Math.min(1, o.y / 20); o.r = .78 * sh; o.g = .84 * sh; o.b = .94 * sh; }, { scale: 1.5, soft: 1, blend: THREE.NormalBlending });
    seaFx.add(meteors, cols); seaFx.userData = { meteors, cols };
    // 잔해와 등대
    wreckG = new THREE.Group(); mainScene.add(wreckG);
    const wm = new THREE.MeshBasicMaterial({ color: '#0e0b20' });
    // the real hull modules of the 여명호, broken off, tilted and half drowned on the horizon; some cabin windows still lit, fires at the waterline, smoke
    const SLOTS = [[-60, -150, 30, 0, .5], [-14, -190, 46, 2, -.4], [34, -170, 26, 4, .7], [86, -210, 54, 1, -.6], [-100, -230, 32, 5, .3], [20, -260, 64, 6, -.2]], tops = [], bb = new THREE.Box3(), cc = new THREE.Vector3(), sz = new THREE.Vector3();
    SLOTS.forEach(([x, z, w, mi, tilt], i) => { const src = I.mods && I.mods[mi]; const pv = new THREE.Group();
      if (src) { const c = src.clone(true); c.position.set(0, 0, 0); c.rotation.set(0, 0, 0); c.scale.setScalar(1); c.updateMatrixWorld(true); bb.setFromObject(c); bb.getCenter(cc); bb.getSize(sz);
        c.traverse(o => { if (!o.isMesh) return; if (o.material && o.material.isMeshStandardMaterial) { const m2 = o.material.clone(); m2.color.multiplyScalar(.42); m2.envMapIntensity = .15; m2.fog = true; o.material = m2; } else if (o.material && o.material.isMeshBasicMaterial) { o.visible = h2(i, o.id, 5) > .5; } else if (o.material && o.material.isShaderMaterial) o.visible = false; o.castShadow = false; });
        c.position.copy(cc).multiplyScalar(-1); pv.add(c); const k = w / Math.max(sz.x, sz.y, sz.z); pv.scale.setScalar(k);
        pv.rotation.set((h2(i, 2, 8) - .5) * .5, h2(i, 3, 8) * 6.28, tilt); pv.position.set(x, -Math.min(sz.y, sz.z) * k * .18, z); tops.push(V(x, Math.max(2, sz.y * k * .3), z)); }
      else { const b = new THREE.Mesh(new THREE.BoxGeometry(w, 14, w * .5), wm); pv.add(b); pv.position.set(x, 5, z); tops.push(V(x, 10, z)); }
      wreckG.add(pv);
      for (let f = 0; f < 3; f++) { const g = glow(f ? '#ff7a2a' : '#ffb050', (f ? 7 : 12) * (.7 + h2(i, f, 4) * .6), f ? 1.2 : 1.6); g.position.set(x + (h2(i, f, 6) - .5) * w * .6, 1 + f * 1.5, z + (h2(i, f, 7) - .5) * 6 + 4); g.userData.ph = h2(i, f, 9) * 9; wreckG.add(g); (wreckG.userData.fires || (wreckG.userData.fires = [])).push(g); } });
    const smoke = particles(6 * 90, (n, t, o) => { const i = n / 90 | 0, j = n % 90, T0 = tops[i]; const age = ((t * .045 + h2(j, i, 3)) % 1); if (!T0 || (I.splashU ?? 0) < IMP(i % 7) + .6) { o.a = 0; return; }
      o.x = T0.x + age * 70 + (h2(j, 1, i) - .5) * (4 + age * 20) + Math.sin(t * .3 + j) * 2; o.y = T0.y + age * 46; o.z = T0.z - age * 10 + (h2(j, 2, i) - .5) * (4 + age * 14);
      o.a = Math.min(1, age * 8) * (1 - age) * (1 - age) * .5; o.s = 3 + age * 15; const g = .09 + .06 * (1 - age); o.r = g * 1.1; o.g = g; o.b = g * 1.25; }, { scale: 1.5, soft: 1, blend: THREE.NormalBlending });
    smoke.renderOrder = 4; wreckG.add(smoke); wreckG.userData.smoke = smoke;
    lighthouse = new THREE.Group(); const tw = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 2.2, 30, 8), wm); tw.position.y = 14; lighthouse.add(tw); const lp = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.6, 2.6), new THREE.MeshBasicMaterial({ color: '#ffd890' })); lp.position.y = 30.5; lighthouse.add(lp); const lg = glow('#ffc070', 22, 1.2); lg.position.y = 30.5; lighthouse.add(lg);
    const bm = beamCard(120, .6, 14, '#ffc070', { k: .9, fall: 1.2 }); lighthouse.add(bm); lighthouse.userData.bm = bm; lighthouse.position.set(-48, -2, -240); wreckG.add(lighthouse);
  }

  // ───────── 소리 (WebAudio 합성; 시간은 오디오 시계를 따른다) ─────────
  function makeAudio() {
    try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); if (AC.resume) AC.resume().catch(() => {}); } catch (e) { AC = null; return; }
    master = AC.createGain(); const cmp = AC.createDynamicsCompressor(); master.connect(cmp); cmp.connect(AC.destination); master.gain.value = 1; t0 = AC.currentTime + .15;
    const nb = AC.createBuffer(1, AC.sampleRate * 2, AC.sampleRate), nd = nb.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    let l = 0; const bb = AC.createBuffer(1, AC.sampleRate * 4, AC.sampleRate), bd = bb.getChannelData(0); for (let i = 0; i < bd.length; i++) { l = (l + .02 * (Math.random() * 2 - 1)) / 1.02; bd[i] = l * 3.5; }
    const at = t => t0 + t;
    const osc = (t, f, d, type = 'sine', v = .2, o = {}) => { const s = AC.createOscillator(), g = AC.createGain(); s.type = type; s.frequency.setValueAtTime(f, at(t)); if (o.f2) s.frequency.exponentialRampToValueAtTime(o.f2, at(t + d)); const a = o.a ?? .01; g.gain.setValueAtTime(0, at(t)); g.gain.linearRampToValueAtTime(v, at(t + a)); g.gain.exponentialRampToValueAtTime(.0001, at(t + d)); let n = s; if (o.lp) { const f2 = AC.createBiquadFilter(); f2.type = 'lowpass'; f2.frequency.value = o.lp; s.connect(f2); n = f2; } n.connect(g).connect(master); s.start(at(t)); s.stop(at(t + d + .05)); };
    const nz = (t, d, lo, hi, v = .3, o = {}) => { const s = AC.createBufferSource(); s.buffer = o.brown ? bb : nb; s.loop = true; const f = AC.createBiquadFilter(); f.type = o.type || 'bandpass'; f.frequency.setValueAtTime(lo, at(t)); if (hi) f.frequency.linearRampToValueAtTime(hi, at(t + d)); f.Q.value = o.q ?? .8; const g = AC.createGain(); g.gain.setValueAtTime(0, at(t)); g.gain.linearRampToValueAtTime(v, at(t + (o.a ?? .01))); g.gain.linearRampToValueAtTime(o.sustain ? v : 0, at(t + d)); if (o.sustain) { g.gain.setValueAtTime(v, at(t + d - (o.r ?? .3))); g.gain.linearRampToValueAtTime(0, at(t + d)); } s.connect(f).connect(g).connect(master); s.start(at(t)); s.stop(at(t + d + .1)); };
    const bed = (t, d, f, type, v, fi = 1, fo = 1, lp) => { const s = AC.createOscillator(), g = AC.createGain(); s.type = type; s.frequency.value = f; g.gain.setValueAtTime(0, at(t)); g.gain.linearRampToValueAtTime(v, at(t + fi)); g.gain.setValueAtTime(v, at(t + d - fo)); g.gain.linearRampToValueAtTime(0, at(t + d)); let n = s; if (lp) { const f2 = AC.createBiquadFilter(); f2.type = 'lowpass'; f2.frequency.value = lp; s.connect(f2); n = f2; } n.connect(g).connect(master); s.start(at(t)); s.stop(at(t + d + .1)); return s; };
    const note = n => 440 * Math.pow(2, (n - 69) / 12), D = 62, A = 69, F = 65, E = 64;
    const bell = (t, f, d = 2.6, v = .12) => [[1, 1], [2.01, .5], [2.76, .3], [4.1, .18]].forEach(([m, a], k) => osc(t, f * m, d / (1 + k * .9), 'sine', v * a, { a: .004 }));
    // 베드
    bed(0, 49.4, 55, 'sine', .22, 1.5, .3); bed(0, 49.4, 110.4, 'sine', .07, 2, .3); bed(0, 49.4, 54.4, 'sine', .12, 2, .3, 200);
    bed(24, 8, 57.5, 'sine', .08, 1, .4); bed(24, 8, 60.2, 'sine', .08, 1, .4); bed(24, 8, 128, 'triangle', .04, 3, .4);
    for (let k = 0; k < 8; k++) osc(32 + k * .45, k % 2 ? 960 : 720, .4, 'square', .045, { lp: 2600, a: .02 });
    bed(36, 4, 88, 'sine', .13, .8, .1); bed(36, 4, 132, 'sine', .07, .8, .1); bed(40, 9.4, 41.2, 'sawtooth', .07, 2, .2, 160); bed(40, 9.4, 61.7, 'sine', .08, 2, .2);
    nz(50.4, 8.6, 300, 900, .5, { brown: true, type: 'lowpass', a: 3, sustain: true, r: .05 }); nz(52, 7, 2000, 3000, .06, { a: 2, sustain: true, r: .05 });
    nz(60, 24, 400, 400, .09, { brown: true, type: 'lowpass', a: .3, sustain: true, r: 1.5 }); nz(66, 17, 700, 700, .035, { a: 3, sustain: true, r: 1.5 });
    // 음악
    [[8, D], [10.5, A - 12], [13, F], [15, E - 12]].forEach(([t, n]) => osc(t, note(n), 2.4, 'square', .05, { lp: 1800 })); bed(8, 8, note(D - 24), 'triangle', .09, 1, 1);
    bell(21.4, note(D + 12), 3.4, .07);
    for (let k = 0; k < 16; k++) osc(28 + k * .25, note(62 + [0, 3, 7, 10][k % 4] + (k >> 1)) * (1 + .004 * k), .2, 'square', .05 * (.6 + .4 * k / 16), { lp: 2600 });
    [[46.4, D - 24], [47.9, A - 24], [49.0, F - 24]].forEach(([t, n]) => osc(t, note(n), 1.6, 'triangle', .16));
    [[69, D + 12], [71.2, A], [73.4, F + 12], [75.6, D + 12]].forEach(([t, n]) => bell(t, note(n), 3.2, .1)); osc(75.6, note(D - 12), 6, 'triangle', .09); osc(75.6, note(A - 24), 6, 'triangle', .06);
    // 폴리
    for (let i = 0; i < 14; i++) osc(.6 + h2(i, 1, 9) * 4.8, 2400 + h2(i, 2, 9) * 1600, .12, 'sine', .015);
    nz(7.6, 1.4, 600, 2000, .06, { a: .6 });
    [[24, 900], [25.3, 1100], [26.6, 1400]].forEach(([t, f]) => osc(t, f, .07, 'square', .07)); osc(26.9, 440, .5, 'square', .08, { f2: 480, lp: 2000 });
    [33, 33.7, 34.5, 35.2].forEach(t => { nz(t, .45, 300, 700, .12, { q: 3 }); osc(t, 520, .35, 'square', .035, { lp: 1800 }); });
    for (let i = 0; i < 14; i++) nz(32 + i * .28, .05, 1800, 1800, .09);
    osc(39.4, 55, .35, 'sine', .45, { f2: 38 }); nz(39.42, .5, 300, 2200, .1);
    LOG.forEach(([t, s]) => { for (let i = 0; i < s.length; i++) osc(t + i / 16, 1500 + (h2(i, t | 0, 1) * 3 | 0) * 400, .03, 'square', .03); });
    osc(53.1, 48, 1.2, 'sine', .55, { f2: 30 }); nz(53.1, 1, 200, 2500, .35); for (let i = 0; i < 7; i++) { nz(53.1 + .1 * i, .25, 800, 300, .25, { q: 2 }); osc(53.1 + .1 * i, 90 + i * 7, .2, 'sine', .18, { f2: 50 }); }
    osc(60, 40, 1.2, 'sine', .6, { f2: 24 }); nz(60, 1.1, 2500, 300, .35, { type: 'lowpass' });
    for (let i = 0; i < 7; i++) { const t = 60.9 + i * .38 + h2(i, 4, 6) * .15; osc(t, 70 + h2(i, 5, 6) * 30, .5, 'sine', .28, { f2: 36 }); nz(t, .9, 3000, 500, .14, { type: 'lowpass', a: .02 }); }
    [70.4, 72.4, 74.4].forEach(t => bell(t, 520, 3.2, .08)); bell(76.4, note(D + 24), 4.5, .08); osc(76.4, 1318, 1.6, 'sine', .08);
    // 침묵: 마스터 게인 자동화
    const mg = master.gain; mg.setValueAtTime(1, at(49.3)); mg.linearRampToValueAtTime(0, at(49.4)); mg.setValueAtTime(0, at(50.38)); mg.linearRampToValueAtTime(1, at(50.4));
    mg.setValueAtTime(1, at(58.9)); mg.linearRampToValueAtTime(0, at(59.0)); mg.setValueAtTime(0, at(59.9)); mg.linearRampToValueAtTime(1, at(60.0));
  }

  // ───────── 진행 ─────────
  const titleEl = () => $('introtitle'), logEl = () => $('introlog'), flashEl = () => $('introflash');
  let cur = null, ended = false;
  function setShot(id) {
    if (cur === id) return; if (cur && shots[cur] && shots[cur].hide) shots[cur].hide(); cur = id;
    const want = new Set(); const s = shots[id]; if (s) { want.add(s.group); if (s.spaceToo) want.add(shots.hull.group); }
    for (const k in shots) { const g = shots[k].group; if (g.parent !== sc) sc.add(g); g.visible = want.has(g); }
    if (s && s.show) s.show();
  }
  function shotAt(t) { return t < T.hull ? 'stars' : t < T.win ? 'hull' : t < T.con ? 'win' : t < T.field ? 'con' : t < T.cor ? 'field' : t < T.eng ? 'cor' : t < T.pull ? 'eng' : t < T.log ? 'pull' : t < T.entry ? 'log' : t < T.splash ? 'entry' : t < T.dawn ? 'splash' : 'dawn'; }
  const E = { stars: [0, 6], hull: [6, 16], win: [16, 24], con: [24, 28], field: [28, 32], cor: [32, 36], eng: [36, 40], pull: [40, 46], log: [46, 50.4], entry: [50.4, 60], splash: [60, 68], dawn: [68, 83] };

  I.preload = () => loadShip().catch(() => {});
  I.start = async function () {
    if (I.active || I.starting) return; I.starting = true;
    // 소리는 누른 순간에 만들어 둔다(폰 웹뷰는 손가락 입력 직후가 아니면 소리를 막고, 그러면 연출 시계가 멈춘다)
    if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); if (AC.resume) AC.resume().catch(() => {}); } catch (e) { AC = null; } }
    try { if (!built) await build(); if (!seaFx) buildSea(); } finally { I.starting = false; }
    makeAudio(); I.active = true; ended = false; fallbackT = 0; clockFB = false; stall = 0; cur = null; document.body.classList.add('intro'); $('intro').classList.add('on');
    if (getMuted() && master) master.gain.value = 0;
  };
  I.skip = function () { finish(); };
  function finish() {
    if (ended) return; ended = true; I.active = false; document.body.classList.remove('intro'); $('intro').classList.remove('on');
    if (AC) { try { master.gain.cancelScheduledValues(0); master.gain.setTargetAtTime(0, AC.currentTime, .12); setTimeout(() => AC.close(), 600); } catch (e) {} }
    if (seaFx) { mainScene.remove(seaFx); mainScene.remove(wreckG); seaFx = wreckG = null; }
    titleEl().style.opacity = 0; logEl().style.opacity = 0; flashEl().style.opacity = 0; camera.fov = innerWidth / innerHeight < .8 ? 56 : 42; camera.far = 900; camera.updateProjectionMatrix();
    for (const k in shots) shots[k].hide && shots[k].hide(); onEnd();
  }
  I.resize = (w, h, pr) => { if (comp) { comp.setPixelRatio(pr); comp.setSize(w, h); } };

  // 매 프레임: 자체 씬이면 직접 그리고 true. 본 씬 장면이면 false(게임이 월드를 갱신한 뒤 post()에서 카메라만 맡는다)
  I.tick = function (dt) {
    // 소리가 막혀 오디오 시계가 멈춰 있으면 화면 시간으로 진행(한 번 넘어가면 끝까지 화면 시간)
    if (AC && !clockFB && AC.state !== 'running') { stall += dt; if (stall > .6) { clockFB = true; fallbackT = Math.max(0, AC.currentTime - t0); } } else stall = 0;
    let t; if (I.freeze != null) t = I.freeze; else if (AC && !clockFB) t = AC.currentTime - t0; else { fallbackT += dt; t = fallbackT; }
    I.t = t; if (t >= DUR) { finish(); return false; }
    if (I.fusion) { for (const m of I.fusion.mats) m.uniforms.t.value = t; I.fusion.rings.forEach((r, k) => { const a = t * (.6 + k * .25); r.rotation.set(r.userData.ax === 0 ? a : 1.1 + k, r.userData.ax === 1 ? a : k * .6, r.userData.ax === 2 ? a : 0); }); }
    if (I.lamps) { const b = Math.sin(t * 5) > .2 ? 1 : .15, g2 = Math.sin(t * 3 + 1) > -.2 ? 1 : .2; I.lamps.red.color.setRGB(1 * b, .29 * b, .23 * b); I.lamps.green.color.setRGB(.35 * g2, 1 * g2, .48 * g2); }
    const id = shotAt(t), u = t - E[id][0]; setShot(id);
    // 연출용 DOM
    const lg = logEl(); lg.style.opacity = id === 'log' ? 1 : 0; if (id === 'log') lg.querySelector('.lines').innerHTML = LOG.map(([t1, s]) => `<div>${s.slice(0, Math.max(0, Math.floor((t - t1) * 16)))}</div>`).join('') + (Math.floor(t * 2) % 2 ? '<i></i>' : '');
    const tl = titleEl(); tl.style.opacity = t > T.title + 1 ? Math.min(1, (t - T.title - 1) / 1.5) * (1 - seg(t, 81.6, 83)) : 0;
    const fl = flashEl(); fl.style.opacity = t >= 60 && t < 60.9 ? 1 - (t - 60) / .9 : (t >= 59.55 && t < 60 ? seg(t, 59.55, 60) * 0 : 0);
    if ((id === 'splash' || id === 'dawn') && camera.far !== 900) { camera.far = 900; camera.updateProjectionMatrix(); }
    if (id === 'splash' || id === 'dawn') { if (id === 'splash') I.splashU = t - T.splash; else I.splashU = 99; return false; }
    // 자체 씬
    if (camera.far !== 9000) { camera.far = 9000; camera.updateProjectionMatrix(); }
    const s = shots[id]; s.update && s.update(u, t); s.cam && s.cam(u);
    I.stars.position.copy(camera.position); I.stars.material.uniforms.t.value = t; I.stars.visible = id !== 'win' && id !== 'con' && id !== 'cor' && id !== 'eng' || id === 'win';
    bloom.strength = id === 'entry' ? 1.1 : id === 'eng' ? .4 : id === 'win' ? .6 : .85; sc.background.set(id === 'log' ? '#000' : '#05040c');
        comp.render(); return true;
  };
  // 본 씬 장면: 게임이 이번 프레임의 월드를 갱신한 직후
  I.post = function (cam, S) {
    const t = I.t; if (!seaFx) return;
    const ud = seaFx.userData; const splash = t >= T.splash && t < T.dawn; seaFx.visible = t < T.dawn + 1; ud.meteors.userData.update(t); ud.cols.userData.update(t); wreckG.visible = t >= T.splash - 1; if (wreckG.userData.smoke) wreckG.userData.smoke.userData.update(t); (wreckG.userData.fires || []).forEach(g => { const k = .75 + .25 * Math.sin(t * 9 + g.userData.ph) * Math.sin(t * 5.3 + g.userData.ph * 2); g.material.opacity = k; });
    const lh = lighthouse, a = t * .55; lh.userData.bm.userData.aim(V(lh.position.x, 32, lh.position.z), V(Math.cos(a), -.02, Math.sin(a)), cam);
    if (t < T.dawn) { cam.position.set(S.x, 2.6, S.z - 6); cam.lookAt(S.x - 10 + (t - T.splash) * .5, 7 + Math.sin(t * .4) * .3, S.z - 160); cam.fov = innerWidth / innerHeight < .8 ? 56 : 42; cam.updateProjectionMatrix(); }
    else { const u = t - T.dawn, k = eio(seg(u, 1.0, 5.2)), blend = ss(seg(u, 5.6, 7.6)); const A = V(S.x, lerp(15, 6, k), S.z + lerp(12, 15, k)), tgtA = V(S.x - 6 * (1 - k), lerp(8, 1.4, k), S.z - lerp(200, 6, k * k));
      const gp = cam.position.clone(), gq = cam.quaternion.clone(); const m = new THREE.Matrix4().lookAt(A, tgtA, V(0, 1, 0)); const q = new THREE.Quaternion().setFromRotationMatrix(m); cam.position.lerpVectors(A, gp, blend); cam.quaternion.copy(q).slerp(gq, blend); }
  };
  I.hideRaftHero = false;
  I.T = T;
  return I;
}
